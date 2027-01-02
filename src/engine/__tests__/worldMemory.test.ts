import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { advanceDay, applyMatchResult } from '../seasonEngine';
import { quickSimulateMatch } from '../matchEngine';
import {
  actionableUnreadCount,
  buildPostMatchReaction,
  clubResultStreak,
  hashSeed,
  newsTier,
  pushTemplatedNews,
  recordWorldEvent,
  seededRng,
  shouldSuppressNews
} from '../worldMemory';
import type { NewsItem } from '../../types/game';

function makeNews(state: ReturnType<typeof createNewGameWorld>, patch: Partial<NewsItem>): NewsItem {
  return {
    id: `n_${Math.random().toString(36).slice(2)}`,
    date: state.currentDate,
    season: state.season,
    title: 'Template title',
    senderName: 'Staff',
    senderRole: 'Scout',
    body: 'Template body',
    category: 'scouting',
    read: false,
    ...patch
  };
}

describe('v3.0 world memory ledger (REQ-A1)', () => {
  it('records events and computes streaks from them', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    for (const r of ['W', 'W', 'D', 'W']) {
      recordWorldEvent(state, {
        type: 'match',
        clubIds: ['brighton', 'arsenal'],
        summary: `match ${r}`,
        data: { forClubId: 'brighton', resultFor: r }
      });
    }
    // Most recent first: W (latest), then D breaks the win streak.
    const streak = clubResultStreak(state, 'brighton');
    expect(streak.kind).toBe('W');
    expect(streak.count).toBe(1);
    expect(streak.unbeaten).toBe(4);
    expect(state.worldEvents?.length).toBe(4);
  });

  it('seeded RNG is reproducible (REQ-A3 pilot)', () => {
    const a = seededRng(hashSeed('brighton-2026'));
    const b = seededRng(hashSeed('brighton-2026'));
    const seqA = [a(), a(), a()];
    const seqB = [b(), b(), b()];
    expect(seqA).toEqual(seqB);
    expect(seqA[0]).toBeGreaterThanOrEqual(0);
    expect(seqA[0]).toBeLessThan(1);
  });
});

describe('news cooldown: value/subject rules (no 14-21d one-size)', () => {
  it('same subject+template cools briefly; different subject never blocked', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.news = [];
    const item = makeNews(state, { dedupKey: 'scout-track:p1' });
    expect(pushTemplatedNews(state, item)).toBe(true);
    // Same player, same template, reworded, inside 7d window -> suppressed.
    const again = makeNews(state, {
      dedupKey: 'scout-track:p1',
      title: 'Different title',
      body: 'Different body'
    });
    expect(shouldSuppressNews(state, again)).toBe(true);
    expect(pushTemplatedNews(state, again)).toBe(false);
    // Different player, same template, next day -> NOT blocked (the old
    // cross-subject family cooldown is abolished).
    state.currentDate = '2026-07-16';
    const otherPlayer = makeNews(state, {
      dedupKey: 'scout-track:p2',
      title: 'Another player',
      body: 'Another body'
    });
    expect(pushTemplatedNews(state, otherPlayer)).toBe(true);
    // Same player again after the 7-day same-subject window -> allowed.
    state.currentDate = '2026-07-23';
    expect(pushTemplatedNews(state, { ...again, id: 'n_later' })).toBe(true);
    // Exact verbatim repeat without key -> suppressed.
    const verbatim = makeNews(state, {});
    expect(shouldSuppressNews(state, verbatim)).toBe(true);
  });

  it('important events have zero cooldown; verbatim still suppressed', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.news = [];
    const rumour = (patch: Partial<NewsItem>) =>
      makeNews(state, {
        category: 'rumour',
        dedupKey: 'rumour:p1:arsenal',
        title: 'Rumour p1',
        body: 'Fee 50m',
        ...patch
      });
    expect(pushTemplatedNews(state, rumour({}))).toBe(true);
    state.currentDate = '2026-07-16';
    // Same pair, same numbers, normal importance, inside 4d -> suppressed.
    expect(shouldSuppressNews(state, rumour({ title: 'Rumour p1 update' }))).toBe(true);
    // Same pair but fee moved -> new information, not a repeat.
    expect(
      shouldSuppressNews(state, rumour({ title: 'Rumour p1 update', body: 'Fee 65m' }))
    ).toBe(false);
    // Breaking development, same pair, next day -> zero cooldown.
    expect(
      shouldSuppressNews(
        state,
        rumour({ title: 'BREAKING p1', body: 'Bid accepted', importance: 'breaking' })
      )
    ).toBe(false);
    // Board business never cools down; verbatim board repeat still does.
    const board = makeNews(state, { category: 'board', title: 'Board', body: 'Meet' });
    expect(pushTemplatedNews(state, board)).toBe(true);
    expect(shouldSuppressNews(state, { ...board, id: 'n_board2' })).toBe(true);
    expect(
      shouldSuppressNews(state, { ...board, id: 'n_board3', title: 'Board 2', body: 'New' })
    ).toBe(false);
    // A different suitor is a different story entirely.
    expect(
      shouldSuppressNews(state, rumour({ dedupKey: 'rumour:p1:chelsea', title: 'Other suitor' }))
    ).toBe(false);
  });

  it('identity keys and unresolved decisions dedupe by subject only', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.news = [];
    const dossier = makeNews(state, {
      category: 'scouting',
      dedupKey: 'dossier:fx1',
      title: 'Dossier fx1',
      body: 'Report'
    });
    expect(pushTemplatedNews(state, dossier)).toBe(true);
    state.currentDate = '2026-09-01';
    // Same fixture report a month later is still the same event.
    expect(
      shouldSuppressNews(state, { ...dossier, id: 'n_d2', title: 'Dossier again', body: 'Reworded' })
    ).toBe(true);
    // Next fixture is a new event.
    expect(
      shouldSuppressNews(state, {
        ...dossier,
        id: 'n_d3',
        dedupKey: 'dossier:fx2',
        title: 'Dossier fx2',
        body: 'Report 2'
      })
    ).toBe(false);

    // Physio: same injured player with a pending decision -> duplicate;
    // a different injured player files immediately.
    state.currentDate = '2026-07-15';
    const physio = (pid: string) =>
      makeNews(state, {
        category: 'injury',
        tier: 'notable',
        dedupKey: `physio:${pid}`,
        title: `Physio ${pid}`,
        body: `Rehab ${pid} 20 days`,
        staffAction: {
          taskType: 'physio_injury_risk' as const,
          targetPlayerId: pid,
          options: [{ id: 'delegate', label: 'Delegate', kind: 'delegate' as const, summaryHint: 'x' }]
        }
      });
    expect(pushTemplatedNews(state, physio('p1'))).toBe(true);
    state.currentDate = '2026-07-16';
    expect(pushTemplatedNews(state, { ...physio('p1'), id: 'n_ph1b', body: 'Rehab p1 19 days' })).toBe(false);
    expect(pushTemplatedNews(state, physio('p2'))).toBe(true);
  });
});

describe('v3.0 inbox tiering (REQ-B1)', () => {
  it('classifies must / notable / background and excludes background from badges', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.news = [
      makeNews(state, { category: 'board' }),
      makeNews(state, { category: 'match', title: 'Report', body: 'x' }),
      makeNews(state, { category: 'scouting', title: 'Tip', body: 'y' }),
      makeNews(state, { category: 'training', title: 'Drills', body: 'z' })
    ];
    expect(newsTier(state.news[0])).toBe('must');
    expect(newsTier(state.news[1])).toBe('notable');
    expect(newsTier(state.news[2])).toBe('background');
    expect(newsTier(state.news[3])).toBe('background');
    expect(actionableUnreadCount(state)).toBe(2);
  });
});

describe('v3.0 post-match reaction chain (REQ-B2)', () => {
  it('reaction references score, MVP and streak', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    for (let i = 0; i < 3; i++) {
      recordWorldEvent(state, {
        type: 'match',
        clubIds: ['brighton'],
        summary: 'win',
        data: { forClubId: 'brighton', resultFor: 'W' }
      });
    }
    const reaction = buildPostMatchReaction(state, {
      userClubName: '布莱顿',
      userClubShort: '布莱顿',
      oppShort: '阿森纳',
      competitionName: '英超',
      userGoals: 2,
      oppGoals: 0,
      result: 'W',
      isFriendly: false,
      isDerby: false,
      isCup: false,
      mvpName: '三笘薰',
      mvpRating: 8.7,
      cleanSheet: true,
      lateWinner: false
    });
    const text = `${reaction.title} ${reaction.body}`;
    expect(text).toContain('2-0');
    expect(text).toContain('三笘薰');
    expect(text).toContain('3 连胜');
  });

  it('applying a user match result leaves report + reaction + ledger trace', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const fixture = state.fixtures
      .filter(
        (f) =>
          !f.played &&
          f.competitionType !== 'friendly' &&
          (f.homeClubId === 'brighton' || f.awayClubId === 'brighton')
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    expect(fixture).toBeTruthy();
    const result = quickSimulateMatch(fixture, state.clubs, state.players);
    applyMatchResult(state, fixture, result);
    const matchNews = state.news.filter((n) => n.relatedFixtureId === fixture.id);
    expect(matchNews.length).toBeGreaterThanOrEqual(2);
    expect(state.worldEvents?.some((e) => e.type === 'match')).toBe(true);
  });

  it('match report names the right outcome for an away draw', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const fixture = state.fixtures
      .filter((f) => !f.played && f.awayClubId === 'brighton')
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    expect(fixture).toBeTruthy();
    const result = quickSimulateMatch(fixture, state.clubs, state.players);
    result.homeScore = 1;
    result.awayScore = 1;
    applyMatchResult(state, fixture, result);
    const report = state.news.find(
      (n) =>
        n.relatedFixtureId === fixture.id &&
        (n.title.startsWith('赛后战报') || n.title.startsWith('Match Report'))
    );
    expect(report).toBeTruthy();
    // Regression: an away draw used to be written up as a home win.
    expect(report!.body).not.toContain('全取胜利');
    expect(report!.body).not.toContain('claim all three points');
    expect(
      report!.body.includes('战平') ||
        report!.body.includes('握手言和') ||
        report!.body.includes('share the spoils') ||
        report!.body.includes('draw')
    ).toBe(true);
  });
});

describe('v3.0 self-consistency (REQ-C1)', () => {
  it('opening balance is in the finance ledger', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const club = state.clubs['brighton'];
    expect(club.financeHistory.length).toBeGreaterThan(0);
    expect(club.financeHistory[0].amount).toBe(club.balance);
  });

  it('mid-table club board objective is not the Champions League zone', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    expect(state.clubs['brighton'].boardObjective).not.toContain('欧冠资格区');
  });

  it('advancing several weeks keeps actionable unread bounded and templates unique', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    for (let i = 0; i < 42; i++) advanceDay(state);
    const titles = state.news.map((n) => `${n.title}|${n.body}`);
    const unique = new Set(titles);
    expect(unique.size).toBe(titles.length);
    // Valuable stories (rumours, done deals, injuries, decisions) now stay
    // in the visible layer instead of being folded, so six unread weeks
    // legitimately accumulate more badge items than the old M1 gate did.
    expect(actionableUnreadCount(state)).toBeLessThanOrEqual(85);
  }, 120_000);
});
