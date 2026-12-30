import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  applyResultMemory,
  buildPostMatchReaction,
  clubResultStreak,
  fanSatisfactionOf,
  latestPressTopic,
  processLedgerEchoes,
  recordWorldEvent
} from '../worldMemory';
import { createPreMatchPressConference, answerPressConferenceQuestion } from '../pressAndReportsEngine';
import { finalizeIncomingSale } from '../transferEngine';
import { holdPlayerTalk, promoteYouthPlayer } from '../seasonEngine';
import { playerPersonaLine, talkContext, visibleAttrGroups } from '../playerPersona';
import { addDays } from '../utils';

function recordLoss(state: ReturnType<typeof createNewGameWorld>, opp: string) {
  recordWorldEvent(state, {
    type: 'match',
    clubIds: [state.userClubId, opp],
    summary: `${state.clubs[state.userClubId].shortName} 0-2 ${state.clubs[opp].shortName}`,
    importance: 2,
    data: { forClubId: state.userClubId, resultFor: 'L', userGoals: 0, oppGoals: 2, derby: false }
  });
  return applyResultMemory(state, { result: 'L', isDerby: false, isFriendly: false });
}

describe('REQ-B3 media & fan long-term memory', () => {
  it('three straight defeats: press question and fan reaction quote the losing run', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const club = state.clubs[state.userClubId];
    const fanBefore = fanSatisfactionOf(state, club.id);
    const boardBefore = club.boardConfidence;
    recordLoss(state, 'arsenal');
    recordLoss(state, 'chelsea');
    const third = recordLoss(state, 'liverpool');
    expect(clubResultStreak(state, club.id)).toMatchObject({ kind: 'L', count: 3 });
    // Streak amplifies both fan and board consequences.
    expect(third.fanDelta).toBeLessThanOrEqual(-6);
    expect(third.boardDelta).toBeLessThanOrEqual(-6);
    expect(fanSatisfactionOf(state, club.id)).toBeLessThan(fanBefore - 10);
    expect(club.boardConfidence).toBeLessThan(boardBefore - 10);

    expect(latestPressTopic(state)).toMatchObject({ kind: 'losing_streak', streakCount: 3 });

    const fixture = state.fixtures.find(
      (f) => !f.played && (f.homeClubId === club.id || f.awayClubId === club.id)
    )!;
    const session = createPreMatchPressConference(state, fixture);
    const topicQ = session.questions.find((q) => q.topic === 'losing_streak');
    expect(topicQ).toBeTruthy();
    expect(topicQ!.question).toMatch(/3 连败|3 straight defeats/);
    // Stance has an observable consequence, effect text carries no numbers.
    const fanMid = fanSatisfactionOf(state, club.id);
    state.pendingPressConferences = [session];
    const idx = session.questions.indexOf(topicQ!);
    const res = answerPressConferenceQuestion(state, session.id, idx, 0);
    expect(res.ok).toBe(true);
    expect(res.message).not.toMatch(/[+-]?\d+\s*(%|点|pts)/);
    expect(fanSatisfactionOf(state, club.id)).not.toBe(fanMid);

    const reaction = buildPostMatchReaction(state, {
      userClubName: club.name,
      userClubShort: club.shortName,
      oppShort: state.clubs['liverpool'].shortName,
      competitionName: '英格兰超级联赛',
      userGoals: 0,
      oppGoals: 2,
      result: 'L',
      isFriendly: false,
      isDerby: false,
      isCup: false,
      cleanSheet: false,
      lateWinner: false
    });
    expect(reaction.senderRole).toMatch(/球迷|Fan/);
    expect(reaction.body).toMatch(/3 连败|3 straight defeats/);
  });

  it('selling the captain echoes in dressing room and terraces within a week', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const club = state.clubs[state.userClubId];
    const captain = state.players[club.tactics.captainId!];
    expect(captain).toBeTruthy();
    const buyer = state.clubs['arsenal'];
    const offer = {
      id: 'offer_captain',
      kind: 'transfer' as const,
      playerId: captain.id,
      fromClubId: buyer.id,
      toClubId: club.id,
      fee: 40_000_000,
      date: state.currentDate,
      status: 'pending' as const,
      isIncomingToUser: true
    };
    state.transferOffers.unshift(offer as never);
    const fanBefore = fanSatisfactionOf(state, club.id);
    finalizeIncomingSale(state, offer as never);
    expect(captain.clubId).toBe(buyer.id);
    expect(club.tactics.captainId).not.toBe(captain.id);
    const ev = (state.worldEvents ?? []).find(
      (e) => e.type === 'transfer' && e.data?.wasCaptain === true
    );
    expect(ev).toBeTruthy();
    expect(latestPressTopic(state)?.kind).toBe('captain_sale');
    expect(fanSatisfactionOf(state, club.id)).toBeLessThan(fanBefore);

    // No echo before it is due; echo lands inside the week, exactly once.
    expect(processLedgerEchoes(state)).toBe(0);
    state.currentDate = addDays(state.currentDate, 3);
    const moraleBefore = Object.values(state.players)
      .filter((p) => p.clubId === club.id && !p.isYouth)
      .reduce((s, p) => s + p.morale, 0);
    expect(processLedgerEchoes(state)).toBe(1);
    const echoNews = state.news.find((n) => n.dedupKey?.startsWith('captain-echo:'));
    expect(echoNews).toBeTruthy();
    expect(echoNews!.title + echoNews!.body).toContain(captain.name);
    const moraleAfter = Object.values(state.players)
      .filter((p) => p.clubId === club.id && !p.isYouth)
      .reduce((s, p) => s + p.morale, 0);
    expect(moraleAfter).toBeLessThan(moraleBefore);
    expect(processLedgerEchoes(state)).toBe(0);
  });

  it('youth promotion enters the ledger, is quoted by press, and echoes to fans', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const youth = Object.values(state.players).find(
      (p) => p.clubId === state.userClubId && p.isYouth
    )!;
    const res = promoteYouthPlayer(state, youth.id);
    expect(res.ok).toBe(true);
    expect(
      (state.worldEvents ?? []).some((e) => e.type === 'youth' && e.playerIds.includes(youth.id))
    ).toBe(true);
    expect(latestPressTopic(state)?.kind).toBe('youth_promotion');
    const fanBefore = fanSatisfactionOf(state, state.userClubId);
    state.currentDate = addDays(state.currentDate, 3);
    expect(processLedgerEchoes(state)).toBe(1);
    expect(fanSatisfactionOf(state, state.userClubId)).toBeGreaterThan(fanBefore);
    expect(state.news.some((n) => n.dedupKey?.startsWith('youth-echo:'))).toBe(true);
  });
});

describe('REQ-B5 player persona layer', () => {
  it('10 sampled players all have a first-screen persona line (trait + recent event)', () => {
    const state = createNewGameWorld('arsenal', 'Test Manager');
    const sample = Object.values(state.players)
      .filter((p) => p.clubId === state.userClubId && !p.isYouth)
      .slice(0, 10);
    expect(sample.length).toBe(10);
    for (const p of sample) {
      const zh = playerPersonaLine(state, p, 'zh');
      const en = playerPersonaLine(state, p, 'en');
      expect(zh.length).toBeGreaterThan(8);
      expect(zh).toContain('；');
      expect(en).toContain(';');
      expect(en).not.toMatch(/CA|PA \d/);
    }
  });

  it('interaction carries context, lands in the ledger, and is quoted back within a week', () => {
    const state = createNewGameWorld('arsenal', 'Test Manager');
    const p = Object.values(state.players).find(
      (x) => x.clubId === state.userClubId && !x.isYouth && x.position === 'FWD'
    )!;
    p.seasonStats.goals = 8;
    p.seasonStats.appearances = 12;
    const tc = talkContext(state, p, 'zh');
    expect(tc.praiseHint).toContain('8');
    const moraleBefore = p.morale;
    const res = holdPlayerTalk(state, p.id, 'praise');
    expect(res.ok).toBe(true);
    expect(res.message).toContain('8');
    expect(p.morale).toBeGreaterThan(moraleBefore);
    expect(
      (state.worldEvents ?? []).some(
        (e) => e.type === 'interaction' && e.playerIds.includes(p.id)
      )
    ).toBe(true);
    expect(playerPersonaLine(state, p, 'zh')).toMatch(/谈过/);
  });

  it('unhappy player gets soothing context and discontent cools', () => {
    const state = createNewGameWorld('arsenal', 'Test Manager');
    const p = Object.values(state.players).find(
      (x) => x.clubId === state.userClubId && !x.isYouth
    )!;
    p.unhappiness = { reason: 'minutes', sinceDate: state.currentDate, severity: 2, kind: 'playing_time' };
    p.playingTimeDiscontent = 60;
    const tc = talkContext(state, p, 'zh');
    expect(tc.promiseLabel).toMatch(/安抚/);
    expect(playerPersonaLine(state, p, 'zh')).toMatch(/不满/);
    expect(holdPlayerTalk(state, p.id, 'promise_time').ok).toBe(true);
    expect(p.playingTimeDiscontent).toBeLessThan(60);
    expect(p.playingTimePromise).toBeTruthy();
  });

  it('irrelevant attributes are hidden by position', () => {
    const outfieldKeys = visibleAttrGroups('FWD').flatMap((g) => g.items.map((i) => i.key));
    expect(outfieldKeys).not.toContain('reflexes');
    expect(outfieldKeys).not.toContain('handling');
    const gkKeys = visibleAttrGroups('GK').flatMap((g) => g.items.map((i) => i.key));
    expect(gkKeys).toContain('reflexes');
    expect(gkKeys).not.toContain('finishing');
    expect(gkKeys).not.toContain('crossing');
  });
});
