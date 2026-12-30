import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { quickSimulateMatch } from '../matchEngine';
import { advanceDay, continueCalendar } from '../seasonEngine';
import { exportDebugBundle, restoreRng, seedRng, withSeed } from '../rng';
import {
  ensurePricing,
  priceIndex,
  processPricingReaction,
  projectMatchday,
  setTicketPricing,
  settleMatchdayFinance
} from '../ticketEngine';
import { pendingDecisions } from '../dailyAgenda';

const stripVolatile = (v: unknown) =>
  JSON.stringify(v, (k, val) =>
    k === 'timestamp' || k === 'startedAt' || k === 'lastSavedAt' ? 0 : val
  );

/** Compact world fingerprint (full-state JSON is too large to diff). */
const fingerprint = (state: ReturnType<typeof createNewGameWorld>) =>
  JSON.stringify({
    rng: state.rng,
    date: state.currentDate,
    balances: Object.values(state.clubs).map((c) => [c.id, c.balance, c.boardConfidence]),
    players: Object.values(state.players)
      .slice(0, 400)
      .map((p) => [p.id, p.ca, p.pa, p.wage, p.morale, p.fitness]),
    playerCount: Object.keys(state.players).length,
    news: state.news.slice(0, 60).map((n) => n.title),
    fixtures: state.fixtures.slice(0, 200).map((f) => [f.id, f.date, f.homeGoals, f.awayGoals]),
    events: (state.worldEvents ?? []).length
  });

describe('REQ-A3 seeded RNG', () => {
  it('same world seed generates the identical world', () => {
    const a = createNewGameWorld('brighton', '种子教练', undefined, 424242);
    const b = createNewGameWorld('brighton', '种子教练', undefined, 424242);
    expect(a.rng?.seed).toBe(424242);
    expect(fingerprint(a)).toBe(fingerprint(b));
    const c = createNewGameWorld('brighton', '种子教练', undefined, 424243);
    expect(fingerprint(c)).not.toBe(fingerprint(a));
  }, 120000);

  it('same seed replays the same match item-for-item', () => {
    const state = createNewGameWorld('arsenal', '种子教练', undefined, 777);
    const fixture = {
      ...state.fixtures[0],
      id: 'replay-ars-che',
      homeClubId: 'arsenal',
      awayClubId: 'chelsea'
    };
    const run = () =>
      withSeed(20261229, () =>
        quickSimulateMatch(fixture as never, state.clubs, state.players)
      );
    const m1 = run();
    const m2 = run();
    expect(m1.simSeed).toBe(m2.simSeed);
    expect(stripVolatile(m1)).toBe(stripVolatile(m2));
    expect(m1.homeScore + m1.awayScore).toBeGreaterThanOrEqual(0);
  }, 120000);

  it('same seed replays the same week of advancement', () => {
    const base = createNewGameWorld('brighton', '种子教练', undefined, 31337);
    const runWeek = () => {
      const state = structuredClone(base);
      restoreRng(state.rng);
      for (let i = 0; i < 7; i++) advanceDay(state);
      return state;
    };
    const w1 = runWeek();
    const w2 = runWeek();
    expect(w1.currentDate).toBe(w2.currentDate);
    expect(fingerprint(w1)).toBe(fingerprint(w2));
    expect(w1.rng!.draws).toBeGreaterThan(base.rng!.draws);
  }, 120000);

  it('debug bundle exports seed and event log', () => {
    const state = createNewGameWorld('brighton', '种子教练', undefined, 99);
    const bundle = JSON.parse(exportDebugBundle(state));
    expect(bundle.seed).toBe(99);
    expect(bundle.rngDraws).toBe(state.rng!.draws);
    expect(Array.isArray(bundle.worldEvents)).toBe(true);
  }, 120000);
});

describe('REQ-H3 tiered ticket pricing', () => {
  const setup = () => {
    seedRng(555);
    const state = createNewGameWorld('brighton', '票价教练', undefined, 555);
    const fixture = {
      ...state.fixtures[0],
      id: 'ticket-test-1',
      homeClubId: 'brighton',
      awayClubId: 'arsenal',
      competitionType: 'league' as const,
      date: state.currentDate
    };
    return { state, fixture };
  };

  it('migrates legacy pricing and projects a sane gate', () => {
    const { state, fixture } = setup();
    const pricing = ensurePricing(state.clubs.brighton);
    expect(pricing.standard).toBeGreaterThan(0);
    expect(pricing.hospitality).toBeGreaterThan(pricing.premium);
    const proj = projectMatchday(state, fixture as never);
    expect(proj.attendance).toBeGreaterThan(0);
    expect(proj.attendance).toBeLessThanOrEqual(state.clubs.brighton.stadiumCapacity);
    expect(proj.total).toBeGreaterThan(0);
    expect(proj.catering).toBeGreaterThan(0);
    expect(proj.retail).toBeGreaterThan(0);
  }, 120000);

  it('elasticity: raising prices cuts attendance, cutting prices fills seats', () => {
    const { state, fixture } = setup();
    const base = projectMatchday(state, fixture as never);
    const pricing = ensurePricing(state.clubs.brighton);
    setTicketPricing(state, {
      seasonTicket: pricing.seasonTicket * 1.6,
      standard: pricing.standard * 1.8,
      premium: pricing.premium * 1.8,
      away: pricing.away * 1.5,
      hospitality: pricing.hospitality * 1.6
    });
    const expensive = projectMatchday(state, fixture as never);
    expect(expensive.attendance).toBeLessThan(base.attendance);
    expect(priceIndex(state.clubs.brighton)).toBeGreaterThan(1.3);

    const cheap = setup();
    const p2 = ensurePricing(cheap.state.clubs.brighton);
    setTicketPricing(cheap.state, {
      seasonTicket: p2.seasonTicket * 0.6,
      standard: p2.standard * 0.55,
      premium: p2.premium * 0.6,
      away: p2.away * 0.7,
      hospitality: p2.hospitality * 0.7
    });
    const cheapProj = projectMatchday(cheap.state, cheap.fixture as never);
    expect(cheapProj.attendance).toBeGreaterThan(base.attendance);
  }, 120000);

  it('opponent appeal and stakes lift demand', () => {
    const { state, fixture } = setup();
    const big = projectMatchday(state, fixture as never);
    const small = projectMatchday(state, {
      ...fixture,
      id: 'ticket-test-2',
      awayClubId: 'hull'
    } as never);
    expect(big.factors.opponentAppeal).toBeGreaterThan(small.factors.opponentAppeal);
    expect(big.attendance).toBeGreaterThanOrEqual(small.attendance);
    const friendly = projectMatchday(state, {
      ...fixture,
      id: 'ticket-test-3',
      competitionType: 'friendly'
    } as never);
    expect(friendly.attendance).toBeLessThan(big.attendance);
  }, 120000);

  it('settlement is traceable: breakdown sums to the credited amount', () => {
    const { state, fixture } = setup();
    const club = state.clubs.brighton;
    const before = club.balance;
    const record = settleMatchdayFinance(state, fixture as never, true, false);
    expect(club.balance - before).toBe(record.total);
    const entry = club.financeHistory.find((e) => e.refId === fixture.id);
    expect(entry).toBeTruthy();
    expect(entry!.amount).toBe(record.total);
    const sum = entry!.breakdown!.reduce((s, l) => s + l.amount, 0);
    expect(sum).toBe(entry!.amount);
    expect(entry!.breakdown!.length).toBe(7);
    expect(club.commercial!.matchdayLog![0].fixtureId).toBe(fixture.id);
  }, 120000);

  it('price change chain reaction lands within a week', () => {
    const { state } = setup();
    const pricing = ensurePricing(state.clubs.brighton);
    const satBefore = state.clubs.brighton.commercial!.fanSatisfaction;
    const holdersBefore = state.clubs.brighton.commercial!.seasonTicketHolders!;
    setTicketPricing(state, { ...pricing, standard: pricing.standard * 1.5, seasonTicket: pricing.seasonTicket * 1.4 });
    const com = state.clubs.brighton.commercial!;
    expect(com.fanSatisfaction).toBeLessThan(satBefore);
    expect(com.seasonTicketHolders!).toBeLessThan(holdersBefore);
    expect(com.pendingPricingReaction).toBeTruthy();
    state.currentDate = com.pendingPricingReaction!.date;
    processPricingReaction(state);
    expect(com.pendingPricingReaction).toBeUndefined();
    expect(state.news.some((n) => n.category === 'finance' && n.title.includes('球迷'))).toBe(true);
  }, 120000);
});

describe('REQ-H1 continue stops at decisions', () => {
  it('does not advance past a waiting decision', () => {
    const state = createNewGameWorld('brighton', '节奏教练', undefined, 8080);
    // Force a waiting incoming offer.
    state.transferOffers.push({
      id: 'offer-test',
      isIncomingToUser: true,
      status: 'pending'
    } as never);
    expect(pendingDecisions(state).some((i) => i.kind === 'offer' && i.blocking)).toBe(true);
    const before = state.currentDate;
    const res = continueCalendar(state, 7);
    expect(res.stopReason).toBe('decision_pending');
    expect(res.daysAdvanced).toBe(0);
    expect(state.currentDate).toBe(before);
  }, 120000);
});
