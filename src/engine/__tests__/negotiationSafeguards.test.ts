import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  abandonPlayerPursuit,
  boardApprovalEligibility,
  checkPlayerWillingness,
  persuadePlayer,
  processPendingTransferDeals,
  submitPendingClubBid
} from '../transferEngine';
import { addDays } from '../utils';

/** Put the world in a summer-window date with a mid-table user club. */
function windowState(clubId = 'brighton') {
  const state = createNewGameWorld(clubId, 'Test Manager');
  state.currentDate = '2026-08-01';
  return state;
}

describe('REQ-C4 negotiation safeguards', () => {
  it('mid-table budget bidding for a top star is intercepted or goes to board approval', () => {
    const state = windowState('brighton');
    const club = state.clubs[state.userClubId];
    club.transferBudget = 30_000_000;
    club.balance = 80_000_000;
    club.boardConfidence = 75;
    const star = Object.values(state.players)
      .filter((p) => p.clubId && p.clubId !== club.id && !p.isYouth)
      .sort((a, b) => b.ca - a.ca)[0];
    // Make him willing so the budget gate is what decides.
    star.ca = 150;
    const res = submitPendingClubBid(state, star.id, {
      baseFee: 38_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 10,
      round: 1
    });
    expect(res.ok).toBe(true);
    expect(res.deal?.stage).toBe('board_review');
    expect(state.news.some((n) => /特批申请|Board Approval Sought/.test(n.title))).toBe(true);

    // Board approves next day: budget topped up, bid proceeds, card lands.
    state.currentDate = addDays(state.currentDate, 1);
    processPendingTransferDeals(state);
    expect(res.deal?.stage).toBe('club_review');
    expect(club.transferBudget).toBeGreaterThanOrEqual(38_000_000);
    expect(state.news.some((n) => /特批通过|Approval Granted/.test(n.title))).toBe(true);
  });

  it('wildly over-budget bid is intercepted with an explanation and a card', () => {
    const state = windowState('brighton');
    const club = state.clubs[state.userClubId];
    club.transferBudget = 20_000_000;
    const target = Object.values(state.players).find(
      (p) => p.clubId && p.clubId !== club.id && !p.isYouth && p.ca < 150
    )!;
    const elig = boardApprovalEligibility(state, 90_000_000, 90_000_000);
    expect(elig.eligible).toBe(false);
    const res = submitPendingClubBid(state, target.id, {
      baseFee: 90_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/超出|over budget/);
    expect(res.deal?.stage).toBe('collapsed');
    expect(state.news.some((n) => /董事会拦截|Board Blocks/.test(n.title))).toBe(true);
  });

  it('board refuses special approval when trust is low — no contradictory state', () => {
    const state = windowState('brighton');
    const club = state.clubs[state.userClubId];
    club.transferBudget = 30_000_000;
    club.balance = 90_000_000;
    club.boardConfidence = 50; // eligible to apply, not enough to approve a big overage
    const target = Object.values(state.players).find(
      (p) => p.clubId && p.clubId !== club.id && !p.isYouth && p.ca >= 140 && p.ca < 155
    )!;
    const res = submitPendingClubBid(state, target.id, {
      baseFee: 39_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(res.deal?.stage).toBe('board_review');
    state.currentDate = addDays(state.currentDate, 1);
    processPendingTransferDeals(state);
    expect(res.deal?.stage).toBe('collapsed');
    expect(res.deal?.boardApproval).toBeUndefined();
    expect(state.news.some((n) => /拒绝特批|Refuses Special Approval/.test(n.title))).toBe(true);
  });

  it('player refusal enters persuade/abandon; persuasion can reopen the bid', () => {
    const state = windowState('brighton');
    const club = state.clubs[state.userClubId];
    club.reputation = 72;
    club.transferBudget = 120_000_000;
    club.balance = 150_000_000;
    state.manager.attributes.manManagement = 16;
    state.manager.attributes.negotiation = 16;
    const star = Object.values(state.players).find(
      (p) => p.clubId === 'man_city' && !p.isYouth
    )!;
    star.ca = 172; // wants Champions League football
    const willing = checkPlayerWillingness(state, star);
    expect(willing.willing).toBe(false);
    expect(willing.reason).not.toMatch(/CA \d|声望 \d/);

    const res = submitPendingClubBid(state, star.id, {
      baseFee: 60_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 5,
      round: 1
    });
    expect(res.ok).toBe(true);
    expect(res.deal?.stage).toBe('player_decision');
    expect(state.news.some((n) => /说服还是放弃|Persuade/.test(n.title))).toBe(true);

    const persuaded = persuadePlayer(state, res.deal!.id, 'project');
    expect(persuaded.ok).toBe(true);
    expect(['club_review', 'board_review']).toContain(res.deal?.stage);
    expect(res.deal?.persuasion).toBeUndefined();
  });

  it('abandoning a pursuit is clean: collapsed, card, no cooldown', () => {
    const state = windowState('brighton');
    const club = state.clubs[state.userClubId];
    club.reputation = 70;
    club.transferBudget = 120_000_000;
    const star = Object.values(state.players).find(
      (p) => p.clubId === 'real_madrid' && !p.isYouth
    )!;
    star.ca = 170;
    const res = submitPendingClubBid(state, star.id, {
      baseFee: 70_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(res.deal?.stage).toBe('player_decision');
    const out = abandonPlayerPursuit(state, res.deal!.id);
    expect(out.ok).toBe(true);
    expect(res.deal?.stage).toBe('collapsed');
    expect(state.lastFailedTransferDates?.[star.id]).toBeUndefined();
    expect(state.news.some((n) => /放弃求购|Pursuit Abandoned/.test(n.title))).toBe(true);
  });

  it('normal bid lands a submitted notification card', () => {
    const state = windowState('brighton');
    const club = state.clubs[state.userClubId];
    club.transferBudget = 80_000_000;
    const target = Object.values(state.players).find(
      (p) => p.clubId && p.clubId !== club.id && !p.isYouth && p.ca >= 135 && p.ca < 150
    )!;
    const res = submitPendingClubBid(state, target.id, {
      baseFee: 15_000_000,
      installmentsFee: 5_000_000,
      addOnFee: 0,
      sellOnPct: 10,
      round: 1
    });
    expect(res.ok).toBe(true);
    expect(res.deal?.stage).toBe('club_review');
    expect(state.news.some((n) => /报价已递交|Bid Submitted/.test(n.title))).toBe(true);
  });

  it('no mechanism-exposed copy in refusal / safeguard messages', () => {
    const state = windowState('brighton');
    const club = state.clubs[state.userClubId];
    club.reputation = 65;
    const star = Object.values(state.players).find(
      (p) => p.clubId === 'psg' && !p.isYouth
    )!;
    star.ca = 172;
    const res = submitPendingClubBid(state, star.id, {
      baseFee: 80_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    const texts = [res.message, ...state.news.map((n) => `${n.title} ${n.body}`)].join('\n');
    expect(texts).not.toMatch(/秒过|冷却|拉黑|空手套|CA \d+|声望 \d+/);
  });
});
