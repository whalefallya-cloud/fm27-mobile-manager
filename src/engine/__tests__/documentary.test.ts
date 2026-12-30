import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { recordWorldEvent } from '../worldMemory';
import {
  buildDocumentary,
  computeDramaScore,
  matchDocumentaryArc,
  type ArcInputs
} from '../documentaryEngine';
import { buildShareImageLayout, estimateMeasurer } from '../../components/documentaryShareImage';
import type { Fixture, GameState } from '../../types/game';

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Constructed comeback season: 12 straight defeats, a January signing, an
 * academy promotion, then a climb to mid-table with an 89th-minute winner.
 * Every score/date below is ground truth the documentary must quote exactly.
 */
export function buildComebackState(): { state: GameState; strikerId: string; youthId: string } {
  const state = createNewGameWorld('brighton', 'Test Manager');
  const club = state.clubs[state.userClubId];
  const leagueId = club.leagueId;
  const others = state.leagues[leagueId].clubIds.filter((id) => id !== club.id);
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouth);
  const striker = [...squad].sort((a, b) => b.ca - a.ca)[0];
  const youth = [...squad].sort((a, b) => a.age - b.age)[0];
  const captain = squad.find((p) => p.id === club.tactics.captainId) ?? squad[1];

  const fixtures: Fixture[] = [];
  const userResult = (round: number): [number, number] => {
    if (round <= 12) return round % 3 === 0 ? [1, 3] : [0, 2];
    if (round === 13) return [1, 1];
    if (round === 36) return [2, 1]; // 89' winner
    const pattern: [number, number][] = [[2, 0], [3, 1], [1, 1], [2, 1], [0, 1]];
    return pattern[(round - 14) % pattern.length];
  };

  for (let round = 1; round <= 38; round++) {
    const date = addDays('2026-08-15', (round - 1) * 7);
    const oppId = others[(round - 1) % others.length];
    const [ug, og] = userResult(round);
    const userHome = round % 2 === 1;
    const scorers: NonNullable<Fixture['goalScorers']> = [];
    if (round === 36) {
      scorers.push(
        { playerId: 'opp-scorer', playerName: 'Opp', clubId: oppId, minute: 20 },
        { playerId: youth.id, playerName: youth.name, clubId: club.id, minute: 67 },
        { playerId: striker.id, playerName: striker.name, clubId: club.id, minute: 89 }
      );
    } else {
      for (let g = 0; g < ug; g++) {
        const scorer = round >= 24 && g === 0 ? youth : striker;
        scorers.push({
          playerId: scorer.id,
          playerName: scorer.name,
          clubId: club.id,
          minute: 30 + g * 25
        });
      }
      for (let g = 0; g < og; g++) {
        scorers.push({ playerId: 'opp-scorer', playerName: 'Opp', clubId: oppId, minute: 55 + g * 20 });
      }
    }
    fixtures.push({
      id: `fx-user-${round}`,
      competitionType: 'league',
      competitionId: leagueId,
      competitionName: '联赛',
      round,
      date,
      homeClubId: userHome ? club.id : oppId,
      awayClubId: userHome ? oppId : club.id,
      played: true,
      homeGoals: userHome ? ug : og,
      awayGoals: userHome ? og : ug,
      goalScorers: scorers
    });
    // Other clubs: half draws, half home wins, so the table spreads realistically.
    const rest = others.filter((id) => id !== oppId);
    for (let i = 0; i + 1 < rest.length; i += 2) {
      const decisive = (round + i) % 2 === 0;
      fixtures.push({
        id: `fx-${round}-${i}`,
        competitionType: 'league',
        competitionId: leagueId,
        competitionName: '联赛',
        round,
        date,
        homeClubId: rest[i],
        awayClubId: rest[i + 1],
        played: true,
        homeGoals: decisive ? 2 : 1,
        awayGoals: decisive ? 0 : 1
      });
    }
  }
  state.fixtures = fixtures;

  // Standings consistent with the fixtures.
  const rows: GameState['standings'][string] = {};
  for (const id of state.leagues[leagueId].clubIds) {
    rows[id] = { clubId: id, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, form: [] };
  }
  for (const f of fixtures) {
    const h = rows[f.homeClubId];
    const a = rows[f.awayClubId];
    h.played += 1; a.played += 1;
    h.goalsFor += f.homeGoals!; h.goalsAgainst += f.awayGoals!;
    a.goalsFor += f.awayGoals!; a.goalsAgainst += f.homeGoals!;
    if (f.homeGoals! > f.awayGoals!) { h.won += 1; a.lost += 1; h.points += 3; }
    else if (f.homeGoals! < f.awayGoals!) { a.won += 1; h.lost += 1; a.points += 3; }
    else { h.drawn += 1; a.drawn += 1; h.points += 1; a.points += 1; }
  }
  state.standings[leagueId] = rows;

  // Ledger beats: injury, youth promotion, press stance, January signing.
  state.worldEvents = [];
  state.currentDate = '2026-10-05';
  recordWorldEvent(state, {
    type: 'injury', clubIds: [club.id], playerIds: [captain.id],
    summary: `${captain.name} injured, out ~45 days`, importance: 3, data: { days: 45 }
  });
  state.currentDate = '2026-11-01';
  recordWorldEvent(state, {
    type: 'youth', clubIds: [club.id], playerIds: [youth.id],
    summary: `Academy promotion: ${youth.name} called up`, importance: 2,
    data: { kind: 'promotion', playerName: youth.name }
  });
  state.currentDate = '2026-12-01';
  recordWorldEvent(state, {
    type: 'press', clubIds: [club.id],
    summary: 'Press conference (pre): 我们不会降级，我向球迷保证', importance: 2,
    data: { phase: 'pre', topic: 'relegation' }
  });
  state.currentDate = '2027-01-10';
  recordWorldEvent(state, {
    type: 'transfer', clubIds: [club.id, others[0]], playerIds: [striker.id],
    summary: `${striker.name} joined ${club.shortName}`, importance: 2,
    data: { fee: 28_000_000, direction: 'in', playerName: striker.name }
  });
  // Ledger twin of the round-36 fixture: must dedupe, not double-quote.
  const fx36 = fixtures.find((f) => f.id === 'fx-user-36')!;
  state.currentDate = fx36.date;
  recordWorldEvent(state, {
    type: 'match', clubIds: [fx36.homeClubId, fx36.awayClubId], playerIds: [striker.id],
    summary: `${club.shortName} 2-1 opp (联赛)`, importance: 2,
    data: { forClubId: club.id, resultFor: 'W', userGoals: 2, oppGoals: 1, competitionType: 'league', derby: false }
  });

  striker.seasonStats = { ...striker.seasonStats, appearances: 30, goals: 14, assists: 5, minutesPlayed: 2400 };
  youth.seasonStats = { ...youth.seasonStats, appearances: 16, goals: 4, assists: 2, minutesPlayed: 900 };
  captain.seasonStats = { ...captain.seasonStats, appearances: 28, goals: 2, assists: 3, minutesPlayed: 2300 };
  captain.careerHistory = [2022, 2023, 2024, 2025].map((season) => ({
    season, clubName: club.name, competitionName: '联赛',
    appearances: 30, goals: 3, assists: 4, avgRating: 7.1, marketValue: 20_000_000
  }));
  state.currentDate = '2027-05-30';
  state.seasonEnded = true;
  state.pendingBoardMeeting = null;
  state.pendingCeremonies = [];
  state.pendingPressConferences = [];
  return { state, strikerId: striker.id, youthId: youth.id };
}

describe('v3.5 season documentary', () => {
  it('comeback season: quotes >=8 real events with exact scores and dates', () => {
    const { state } = buildComebackState();
    const t0 = performance.now();
    const doc = buildDocumentary(state, { nameMode: 'real' });
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(2000);
    expect(doc.arc).toBe('comeback');
    expect(doc.degraded).toBe(false);
    expect(doc.chapters.length).toBeGreaterThanOrEqual(3);

    const beats = doc.chapters.flatMap((c) => c.beats);
    expect(beats.length).toBeGreaterThanOrEqual(8);
    expect(doc.referencedEventIds.length).toBeGreaterThanOrEqual(8);

    const fixtureById = new Map(state.fixtures.map((f) => [f.id, f]));
    const ledgerById = new Map((state.worldEvents ?? []).map((e) => [e.id, e]));
    let verifiedMatches = 0;
    for (const beat of beats) {
      if (beat.id.startsWith('fixture:')) {
        const fx = fixtureById.get(beat.id.slice('fixture:'.length))!;
        expect(fx).toBeTruthy();
        expect(beat.date).toBe(fx.date);
        const isHome = fx.homeClubId === state.userClubId;
        const score = `${isHome ? fx.homeGoals : fx.awayGoals}-${isHome ? fx.awayGoals : fx.homeGoals}`;
        expect(beat.scoreText).toBe(score);
        expect(beat.headline.zh).toContain(score);
        expect(beat.headline.en).toContain(score);
        verifiedMatches += 1;
      } else {
        const ev = ledgerById.get(beat.id)!;
        expect(ev).toBeTruthy();
        expect(beat.date).toBe(ev.date);
      }
    }
    expect(verifiedMatches).toBeGreaterThanOrEqual(5);

    // The manager's decisions are quoted; story-sifting found the patterns.
    expect(beats.some((b) => b.isDecision)).toBe(true);
    const threadKinds = doc.threads.map((t) => t.kind);
    expect(threadKinds).toContain('losing_streak');
    expect(threadKinds.some((k) => k === 'signing_payoff' || k === 'youth_first_goal')).toBe(true);
    // Rank trajectory reconstructed: deep valley, then the climb.
    expect(doc.rankTrajectory.length).toBe(38);
    expect(Math.max(...doc.rankTrajectory.map((t) => t.rank))).toBeGreaterThanOrEqual(18);
    // Protagonists include the captain with a cross-season serial.
    expect(doc.protagonists.length).toBeGreaterThanOrEqual(2);
    expect(doc.protagonists.some((p) => p.seasonsAtClub >= 4)).toBe(true);
  });

  it('fictional mode: no real club/player names anywhere, share layout uses fictional shield', () => {
    const { state, strikerId } = buildComebackState();
    const club = state.clubs[state.userClubId];
    const striker = state.players[strikerId];
    const doc = buildDocumentary(state, { nameMode: 'fictional' });
    const json = JSON.stringify(doc);
    expect(json).not.toContain(club.name);
    expect(json).not.toContain(club.shortName);
    expect(json).not.toContain(striker.name);
    expect(doc.clubName.zh).not.toBe(club.name);

    const layout = buildShareImageLayout(doc, 'zh');
    // Fictional mode hides the real badge behind the procedural shield.
    expect(layout.shield.badgeClubId).toBeNull();
    const realLayout = buildShareImageLayout(buildDocumentary(state, { nameMode: 'real' }), 'zh');
    // Real mode (the default) shows the real club badge.
    expect(realLayout.shield.badgeClubId).toBe(state.userClubId);
    expect(layout.height).toBeGreaterThan(1200);
    expect(layout.shield.initials).toBe(doc.clubShortName.zh.slice(0, 2));
    expect(layout.lines.some((l) => l.text.includes(doc.title.zh.slice(0, 4)))).toBe(true);
    expect(layout.trajectory).not.toBeNull();
    for (const line of layout.lines) {
      expect(estimateMeasurer(line.text, line.size, line.weight)).toBeLessThanOrEqual(layout.width);
    }
  });

  it('no material: degrades to a season review without crashing', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.worldEvents = [];
    const doc = buildDocumentary(state);
    expect(doc.arc).toBe('review');
    expect(doc.degraded).toBe(true);
    // Honest degradation: one review chapter, not four padded ones.
    expect(doc.chapters).toHaveLength(1);
    expect(doc.title.zh).toContain('回顾');
    const layout = buildShareImageLayout(doc, 'en');
    expect(layout.height).toBeGreaterThan(400);
  });

  it('past season reads from the ledger after fixtures are recycled', () => {
    const { state } = buildComebackState();
    state.history.push({
      season: state.season - 1,
      leagueId: state.clubs[state.userClubId].leagueId,
      leagueName: '联赛',
      position: 15,
      points: 40,
      championClubName: '冠军队',
      uclWinnerName: '', uelWinnerName: '', ueclWinnerName: '',
      domesticCupWinnerName: '', topScorerName: '', topScorerGoals: 0
    });
    for (let i = 0; i < 6; i++) {
      state.worldEvents!.push({
        id: `past-match-${i}`,
        date: `2025-${String(9 + i).padStart(2, '0')}-15`,
        season: state.season - 1,
        type: 'match',
        clubIds: [state.userClubId, state.leagues[state.clubs[state.userClubId].leagueId].clubIds[1]],
        playerIds: [],
        summary: 'past match',
        importance: 2,
        data: { forClubId: state.userClubId, resultFor: i % 2 ? 'W' : 'L', userGoals: i % 2 ? 2 : 0, oppGoals: 1, competitionType: 'league' },
        referencedCount: 0
      });
    }
    const doc = buildDocumentary(state, { season: state.season - 1 });
    expect(doc.season).toBe(state.season - 1);
    expect(doc.referencedEventIds.some((id) => id.startsWith('past-match-'))).toBe(true);
    expect(doc.chapters.flatMap((c) => c.beats).length).toBeGreaterThanOrEqual(4);
  });

  it('board beats need a concrete decision and consequence', () => {
    const { state } = buildComebackState();
    const clubId = state.userClubId;
    state.currentDate = '2027-02-01';
    recordWorldEvent(state, {
      type: 'board', clubIds: [clubId],
      summary: 'Board meeting (mid_season): push_winter', importance: 2,
      data: { phase: 'mid_season', optionId: 'push_winter' }
    });
    const emptyDoc = buildDocumentary(state, { nameMode: 'real' });
    const emptyHeadlines = emptyDoc.chapters.flatMap((c) => c.beats).map((b) => b.headline.zh);
    expect(emptyHeadlines.some((h) => h.includes('做出了选择'))).toBe(false);
    expect(emptyHeadlines.some((h) => h.includes('董事会会议'))).toBe(false);

    recordWorldEvent(state, {
      type: 'board', clubIds: [clubId],
      summary: 'Board meeting (mid_season): push_winter', importance: 2,
      data: {
        phase: 'mid_season',
        optionId: 'push_winter',
        decisionText: '要求冬窗加码引援',
        outcomeText: '董事会批准追加冬窗基金'
      }
    });
    const doc = buildDocumentary(state, { nameMode: 'real' });
    const headlines = doc.chapters.flatMap((c) => c.beats).map((b) => b.headline.zh);
    expect(headlines.some((h) => h.includes('要求冬窗加码引援'))).toBe(true);
  });

  it('drama score is rarity x stakes x reversal', () => {
    const routine = computeDramaScore({ rarity: 0.7, stakes: 0.8, reversal: 0.8 });
    const lateDerbyWinner = computeDramaScore({ rarity: 2.4, stakes: 2.6, reversal: 2.7 });
    expect(lateDerbyWinner).toBeGreaterThan(routine * 5);
  });
});

describe('narrative arc matching (six arcs + review)', () => {
  const base: ArcInputs = {
    leagueSize: 20, finalRank: 10, worstRank: 12, bestRank: 8,
    earlyRank: 10, lateRank: 10, expectedRank: 10, prevPosition: 10,
    titlesRecent: 0, relegationSpots: 3, youthPromotions: 0,
    soldCaptain: false, u23MinutesShare: 0.1, avgAge: 27,
    beatChampion: false, revengeSignal: 0, materialCount: 40, playedMatches: 38
  };
  const arcOf = (patch: Partial<ArcInputs>) => matchDocumentaryArc({ ...base, ...patch }).arc;

  it('matches each arc from trajectory + key events', () => {
    expect(arcOf({ finalRank: 9, worstRank: 20, bestRank: 9, earlyRank: 19, lateRank: 10 })).toBe('comeback');
    expect(arcOf({ finalRank: 16, worstRank: 16, bestRank: 2, earlyRank: 3, lateRank: 15, expectedRank: 6 })).toBe('collapse');
    expect(arcOf({ finalRank: 1, worstRank: 3, bestRank: 1, earlyRank: 2, lateRank: 1, expectedRank: 1, prevPosition: 1, titlesRecent: 2 })).toBe('dynasty');
    expect(arcOf({ finalRank: 3, worstRank: 9, bestRank: 3, earlyRank: 8, lateRank: 4, expectedRank: 16, prevPosition: 14 })).toBe('dark_horse');
    expect(arcOf({ finalRank: 11, worstRank: 14, bestRank: 9, earlyRank: 12, lateRank: 11, youthPromotions: 3, soldCaptain: true, u23MinutesShare: 0.35, avgAge: 25, prevPosition: 13 })).toBe('rebuild');
    expect(arcOf({ finalRank: 6, worstRank: 8, bestRank: 5, earlyRank: 7, lateRank: 6, expectedRank: 7, beatChampion: true, revengeSignal: 2 })).toBe('revenge');
    expect(arcOf({})).toBe('review');
  });

  it('thin material always degrades, whatever the trajectory', () => {
    const res = matchDocumentaryArc({
      ...base, finalRank: 9, worstRank: 20, earlyRank: 19, lateRank: 10,
      materialCount: 2, playedMatches: 1
    });
    expect(res.arc).toBe('review');
    expect(res.degraded).toBe(true);
  });
});
