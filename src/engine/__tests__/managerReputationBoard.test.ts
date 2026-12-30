import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  boardDecisionAttitudes,
  deriveReputationTags,
  ensureBoardPolitics,
  ensureManagerReputation,
  interviewReputationEffect,
  jobSecurity,
  maybeCreateBoardSaleDemand,
  resolveBoardSaleDemand,
  settleSackingReputation,
  triggerOldBoyFollowers,
  weightedBoardConfidence
} from '../managerReputationEngine';
import { buildJobInterviewQuestions, evaluateBoardJobSecurity, switchClubJob } from '../managerEngine';

function youthHeavySeason(state: ReturnType<typeof createNewGameWorld>) {
  const squad = Object.values(state.players).filter((p) => p.clubId === state.userClubId);
  // Seniors get modest minutes; five youngsters are genuine regulars.
  for (const p of squad) p.seasonStats.minutesPlayed = 900;
  const youth = squad.filter((p) => p.age <= 23).slice(0, 5);
  for (const p of youth) {
    p.age = Math.min(p.age, 20);
    p.isYouth = true;
    p.clubTrained = true;
    p.seasonStats.minutesPlayed = 2400;
  }
  state.manager.matchesManaged = 30;
  state.manager.wins = 14;
  return youth;
}

describe('v3.5 manager reputation & board politics', () => {
  it('youth-heavy season earns 青训伯乐 and the interview quotes the tag', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    youthHeavySeason(state);
    const tags = deriveReputationTags(state);
    expect(tags.map((t) => t.id)).toContain('youth_developer');

    const targetId = Object.values(state.clubs).find(
      (c) => c.id !== state.userClubId && c.reputation < 80
    )!.id;
    const questions = buildJobInterviewQuestions(state, targetId);
    const repQ = questions.find((q) => /青训伯乐|Youth Developer/.test(q.question));
    expect(repQ).toBeTruthy();
    // Youth-developer profile helps at a non-giant club.
    expect(interviewReputationEffect(state, targetId).scoreDelta).toBeGreaterThan(0);
  });

  it('refusing a board sale demand: finance drops, chair unchanged, news explains', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const club = state.clubs[state.userClubId];
    club.balance = 5_000_000;
    const star = Object.values(state.players)
      .filter((p) => p.clubId === club.id)
      .sort((a, b) => b.marketValue - a.marketValue)[0];
    star.marketValue = Math.max(star.marketValue, 40_000_000);
    expect(maybeCreateBoardSaleDemand(state)).toBe(true);
    const politics = ensureBoardPolitics(state);
    const chairBefore = politics.factions.chair.support;
    const financeBefore = politics.factions.finance.support;
    const newsBefore = state.news.length;

    const res = resolveBoardSaleDemand(state, false);
    expect(res.ok).toBe(true);
    expect(politics.factions.finance.support).toBeLessThan(financeBefore);
    expect(politics.factions.chair.support).toBe(chairBefore);
    expect(club.boardConfidence).toBe(weightedBoardConfidence(politics));
    const explanation = state.news
      .slice(0, state.news.length - newsBefore)
      .find((n) => /财务派|finance/i.test(n.title + n.body));
    expect(explanation).toBeTruthy();
    expect(explanation!.body).toMatch(/主席派|chairman/i);
  });

  it('boardConfidence is only the faction aggregate (legacy writes reconcile)', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const club = state.clubs[state.userClubId];
    const politics = ensureBoardPolitics(state);
    expect(club.boardConfidence).toBe(weightedBoardConfidence(politics));
    const chairBefore = politics.factions.chair.support;
    const financeBefore = politics.factions.finance.support;
    // Legacy engine writes confidence directly (e.g. a bad result).
    club.boardConfidence -= 12;
    const security = jobSecurity(state);
    expect(club.boardConfidence).toBe(weightedBoardConfidence(politics));
    expect(security.value).toBe(club.boardConfidence);
    // Chair (results agenda) moves more than finance for the same external hit.
    expect(chairBefore - politics.factions.chair.support).toBeGreaterThan(
      financeBefore - politics.factions.finance.support
    );
  });

  it('old save without politics/reputation fields back-derives from history', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    youthHeavySeason(state);
    const club = state.clubs[state.userClubId];
    delete club.boardPolitics;
    state.manager.reputationProfile = undefined;
    club.boardConfidence = 63;
    const politics = ensureBoardPolitics(state);
    expect(club.boardConfidence).toBe(63);
    expect(weightedBoardConfidence(politics)).toBe(63);
    const tags = ensureManagerReputation(state);
    expect(tags.map((t) => t.id)).toContain('youth_developer');
    expect(state.manager.reputationProfile!.tagIds).toContain('youth_developer');
  });

  it('reputation changes interview difficulty by club fit (big spender vs cash-tight)', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.globalTransfers = [
      {
        id: 'g1', date: state.currentDate, season: state.season, windowLabel: '夏窗',
        playerId: 'x', playerName: 'X', age: 25, posLabel: 'ST', ca: 160,
        fromClubId: 'arsenal', fromClubName: 'Arsenal', toClubId: state.userClubId,
        toClubName: state.clubs[state.userClubId].name, leagueId: 'eng', leagueName: 'PL',
        fee: 220_000_000, kind: 'transfer', storyHeadline: ''
      }
    ];
    expect(deriveReputationTags(state).map((t) => t.id)).toContain('big_spender');
    const target = Object.values(state.clubs).find((c) => c.id !== state.userClubId && c.reputation < 82)!;
    target.balance = 2_000_000;
    target.transferBudget = 2_000_000;
    const effect = interviewReputationEffect(state, target.id);
    expect(effect.scoreDelta).toBeLessThan(0);
    expect(effect.requiredDelta).toBeGreaterThan(0);
  });

  it('old-boy followers: at most 2 per window, repeat calls do not spam', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const oldClubId = state.userClubId;
    const squad = Object.values(state.players).filter((p) => p.clubId === oldClubId);
    for (const p of squad.slice(0, 6)) {
      p.seasonStats.minutesPlayed = 2700;
      p.squadStatus = '重要球员';
      p.morale = 92;
      if (p.personality) {
        p.personality.loyalty = 10;
        p.personality.ambition = 16;
      }
    }
    state.currentDate = '2026-07-15';
    const target = Object.values(state.clubs)
      .filter((c) => c.id !== oldClubId)
      .sort((a, b) => b.reputation - a.reputation)[0];
    const res = switchClubJob(state, target.id, 50_000, 3);
    expect(res.ok).toBe(true);
    const granted = state.manager.reputationProfile?.followerPlayerIds ?? [];
    expect(granted.length).toBeGreaterThan(0);
    expect(granted.length).toBeLessThanOrEqual(2);
    const newsCount = state.news.filter((n) => /旧部想跟随|Old Boy/.test(n.title)).length;
    expect(newsCount).toBe(granted.length);
    // Same window again: nobody new, no extra news.
    expect(triggerOldBoyFollowers(state, oldClubId)).toHaveLength(0);
    expect(state.news.filter((n) => /旧部想跟随|Old Boy/.test(n.title)).length).toBe(newsCount);
    // New club factions reset to a fresh appointment aggregate.
    expect(state.clubs[target.id].boardConfidence).toBe(75);
    expect(state.clubs[target.id].boardPolitics).toBeTruthy();
  });

  it('sacking settles reputation from tags and is idempotent', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    youthHeavySeason(state);
    const club = state.clubs[state.userClubId];
    club.boardConfidence = 18;
    delete club.boardPolitics;
    const repBefore = state.manager.reputation;
    evaluateBoardJobSecurity(state);
    expect(state.manager.sacked).toBe(true);
    const settlement = state.manager.reputationProfile?.sackingSettlement;
    expect(settlement?.tagIds).toContain('youth_developer');
    expect(state.manager.reputation).toBe(repBefore + settlement!.reputationDelta);
    const again = settleSackingReputation(state);
    expect(again.reputationDelta).toBe(settlement!.reputationDelta);
    expect(state.manager.reputation).toBe(repBefore + settlement!.reputationDelta);
  });

  it('key-decision attitudes split by faction (expensive signing)', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const target = Object.values(state.players)
      .filter((p) => p.clubId !== state.userClubId)
      .sort((a, b) => b.ca - a.ca)[0];
    const attitudes = boardDecisionAttitudes(state, {
      kind: 'signing',
      player: target,
      amount: 90_000_000
    });
    expect(attitudes).toHaveLength(3);
    expect(attitudes.find((a) => a.factionId === 'finance')!.stance).toBe('oppose');
    expect(attitudes.find((a) => a.factionId === 'chair')!.stance).toBe('support');
  });
});
