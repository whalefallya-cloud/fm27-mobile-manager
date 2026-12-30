import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { advanceDay, applyMatchResult } from '../seasonEngine';
import { pickMatchMvp, quickSimulateMatch } from '../matchEngine';
import { evaluateMonthlyAwards, evaluateWeeklyAwards } from '../awardsEngine';
import { buildDocumentary } from '../documentaryEngine';
import { buildNewsContextParagraphs, newsTier } from '../worldMemory';
import { createEmptyPeriodStats } from '../utils';

/**
 * Content-consistency regressions from wang's blind review of the v2
 * samples: one fact, one version — MOTM, award rankings, documentary
 * chronology, and no raw internal numbers in narrative copy.
 */

const LEAK_PATTERNS: [string, RegExp][] = [
  ['士气数字', /士气\s*[+-]?\d/],
  ['体能百分比', /体能\s*\d+\s*%/],
  ['熟练度数字', /熟练度\s*[+-]?\d/],
  ['默契度数字', /默契度\s*[+-]?\d/],
  ['了解度', /了解度/],
  ['能力▲', /能力\s*▲/],
  ['信心数字', /董事会信心\s*[+-]\d/],
  ['morale number', /morale\s+(at\s+)?[+-]?\d/i],
  ['fitness percent', /\d+%\s*fitness|fitness\s*(at\s*)?\d+%/i],
  ['scouting knowledge percent', /knowledge\s*(is\s*(at|now)\s*)?\d+%/i]
];

describe('content consistency (v3 blind-review regressions)', () => {
  it('one Player of the Match across report, reaction and bookkeeping', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const fixture = state.fixtures
      .filter(
        (f) =>
          !f.played &&
          (f.homeClubId === 'brighton' || f.awayClubId === 'brighton') &&
          f.competitionType === 'league'
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    expect(fixture).toBeTruthy();
    const result = quickSimulateMatch(fixture, state.clubs, state.players);
    // Force the away side's best to out-rate the user side's best, the
    // exact setup that produced two different winners in the samples.
    const mvp = pickMatchMvp(result)!;
    const userSide =
      fixture.homeClubId === 'brighton' ? result.homePlayers : result.awayPlayers;
    const oppSide =
      fixture.homeClubId === 'brighton' ? result.awayPlayers : result.homePlayers;
    oppSide[0].rating = 9.1;
    for (const mp of userSide) mp.rating = Math.min(mp.rating, 6.8);
    const expected = pickMatchMvp(result)!;
    expect(expected.playerId).toBe(oppSide[0].playerId);
    void mvp;

    const motmBefore = new Map(
      Object.values(state.players).map((p) => [p.id, p.seasonStats.motmCount ?? 0])
    );
    applyMatchResult(state, fixture, result);

    const matchNews = state.news.filter((n) => n.relatedFixtureId === fixture.id);
    const named = matchNews
      .flatMap((n) => [n.body, ...(n.paragraphs ?? [])])
      .map((text) => /([^\s，。：]+) 当选全场最佳/.exec(text)?.[1])
      .filter(Boolean);
    expect(named.length).toBeGreaterThanOrEqual(2);
    // Every surface names the same player, and it is the match MVP.
    expect(new Set(named).size).toBe(1);
    expect(named[0]).toBe(state.players[expected.playerId].name);
    // Bookkeeping credits exactly that one player.
    const credited = Object.values(state.players).filter(
      (p) => (p.seasonStats.motmCount ?? 0) > (motmBefore.get(p.id) ?? 0)
    );
    expect(credited.map((p) => p.id)).toEqual([expected.playerId]);
    // No triple restatement of a draw/result.
    for (const n of matchNews) {
      const text = [n.body, ...(n.paragraphs ?? [])].join('\n');
      expect(text).not.toContain('双方均无进球');
      expect((text.match(/战平/g) ?? []).length).toBeLessThanOrEqual(1);
    }
  });

  it('monthly manager ranking matches its displayed record (losses included)', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.currentDate = '2026-12-01';
    // Fabricate November league results: give the first six league
    // clubs distinct records via played fixtures.
    const league = state.leagues[state.clubs.brighton.leagueId];
    const clubs = league.clubIds.slice(0, 8);
    const novFixtures = state.fixtures.filter(
      (f) => f.competitionType === 'league' && f.competitionId === league.id
    );
    let fi = 0;
    const play = (home: string, away: string, hg: number, ag: number) => {
      const f = novFixtures[fi++];
      f.homeClubId = home;
      f.awayClubId = away;
      f.date = '2026-11-15';
      f.played = true;
      f.homeGoals = hg;
      f.awayGoals = ag;
    };
    // clubs[0]: 3 wins; clubs[1]: 2W1D; clubs[2]: 2W1L; clubs[3]: 1W2D...
    play(clubs[0], clubs[4], 2, 0);
    play(clubs[0], clubs[5], 3, 1);
    play(clubs[6], clubs[0], 0, 1);
    play(clubs[1], clubs[4], 1, 0);
    play(clubs[1], clubs[5], 2, 2);
    play(clubs[7], clubs[1], 0, 2);
    play(clubs[2], clubs[4], 2, 0);
    play(clubs[2], clubs[5], 0, 1);
    play(clubs[6], clubs[2], 1, 3);
    play(clubs[3], clubs[4], 1, 1);
    play(clubs[3], clubs[5], 0, 0);
    play(clubs[7], clubs[3], 1, 2);
    // A couple of month stats so POTM also runs.
    for (const p of Object.values(state.players)) {
      if (p.clubId && league.clubIds.includes(p.clubId) && !p.isYouth) {
        p.periodMonthStats = {
          ...createEmptyPeriodStats(),
          appearances: 3,
          goals: 1,
          assists: 1,
          ratingSum: 21,
          ratingCount: 3
        };
      }
    }
    evaluateMonthlyAwards(state);

    const mgrNews = state.news.find((n) => n.title.includes('月度最佳主教练'));
    expect(mgrNews).toBeTruthy();
    const lines = [mgrNews!.body, ...(mgrNews!.paragraphs ?? [])];
    // Depth standard: the news tells the competition story and lists
    // 2nd-5th as a one-line appendix; the full ranked records live in
    // the ceremony data, where their consistency is checked.
    expect(lines.join('\n')).toContain('其余名次：');
    expect(lines.join('\n')).not.toMatch(/第 2 名：/);
    const ceremony = (state.awardsHistory ?? []).find((c) => c.awardId === 'motm');
    expect(ceremony).toBeTruthy();
    const records = ceremony!.topList
      .map((n) =>
        /上月 (\d+)场 (\d+)胜(\d+)平(\d+)负 · 抢(\d+)分/.exec(n.statSummary)
      )
      .filter(Boolean)
      .map((m) => ({
        played: Number(m![1]),
        won: Number(m![2]),
        drawn: Number(m![3]),
        lost: Number(m![4]),
        points: Number(m![5])
      }));
    expect(records.length).toBeGreaterThanOrEqual(3);
    for (const r of records) {
      expect(r.won + r.drawn + r.lost).toBe(r.played);
      expect(r.won * 3 + r.drawn).toBe(r.points);
    }
    // Ranking order is non-increasing in the displayed points, and the
    // winner is the 9-point club.
    const points = records.map((r) => r.points);
    expect(points).toEqual([...points].sort((a, b) => b - a));
    expect(points[0]).toBe(9);
    expect(mgrNews!.body).toContain(state.clubs[clubs[0]].name.split(' ')[0].slice(0, 2));
    // Basis is stated.
    expect(lines.join('\n')).toContain('评选依据');

    const potmNews = state.news.find((n) => n.title.includes('月度最佳球员'));
    expect(potmNews).toBeTruthy();
    const potmCeremony = (state.awardsHistory ?? []).find((c) => c.awardId === 'potm');
    expect(potmCeremony).toBeTruthy();
    const scores = potmCeremony!.topList.map((n) => n.score);
    expect(scores.length).toBeGreaterThanOrEqual(3);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    // The news states the gap to the runner-up instead of reciting scores.
    expect((potmNews!.paragraphs ?? []).join('\n')).toMatch(/咬得很紧|没有悬念|压过了/);
  });

  it('weekly XI carries no unrelated ranking and no unexplained scores', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const league = state.leagues[state.clubs.brighton.leagueId];
    for (const p of Object.values(state.players)) {
      if (p.clubId && league.clubIds.includes(p.clubId) && !p.isYouth) {
        p.periodWeekStats = {
          ...createEmptyPeriodStats(),
          appearances: 1,
          goals: p.position === 'FWD' ? 1 : 0,
          assists: 0,
          cleanSheets: p.position === 'GK' || p.position === 'DEF' ? 1 : 0,
          ratingSum: 7.2,
          ratingCount: 1,
          motmCount: 0
        };
      }
    }
    evaluateWeeklyAwards(state);
    const totw = state.news.find((n) => n.title.includes('周最佳阵'));
    expect(totw).toBeTruthy();
    const text = [totw!.body, ...(totw!.paragraphs ?? [])].join('\n');
    expect(text).not.toMatch(/第 2 名/);
    // Every XI line shows its basis incl. 评选分; no bare "（俱乐部，60分）".
    expect(text).not.toMatch(/，\d+分）/);
    const xiLines = (totw!.paragraphs ?? []).filter((l) => /^\d+\./.test(l));
    expect(xiLines).toHaveLength(11);
    for (const line of xiLines) expect(line).toContain('评选分');
    expect(text).toContain('评选依据');
  });

  it('documentary chapters are chronological and tense-honest mid-season', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    for (let i = 0; i < 150; i++) advanceDay(state);
    const doc = buildDocumentary(state, { nameMode: 'real' });
    // Beat dates never go backwards across chapters.
    const chapterMax = doc.chapters.map((ch) =>
      ch.beats.length ? ch.beats.map((b) => b.date).sort().slice(-1)[0] : null
    );
    const chapterMin = doc.chapters.map((ch) =>
      ch.beats.length ? ch.beats.map((b) => b.date).sort()[0] : null
    );
    for (let i = 1; i < doc.chapters.length; i++) {
      if (chapterMax[i - 1] && chapterMin[i]) {
        expect(chapterMin[i]! >= chapterMax[i - 1]!).toBe(true);
      }
    }
    const allText = [
      doc.title.zh,
      doc.subtitle.zh,
      ...doc.chapters.flatMap((ch) => [
        ch.title.zh,
        ...ch.paragraphs.map((p) => p.zh)
      ]),
      ...doc.protagonists.flatMap((p) => [p.stage.zh, ...p.lines.map((l) => l.zh)])
    ].join('\n');
    // 150 days in, the season is not over: no closing-time wording.
    expect(allText).not.toContain('收官');
    expect(allText).not.toContain('最终');
    expect(doc.subtitle.en).not.toContain('finished');
    // A near ever-present protagonist is never labelled a squad player.
    const teamMatches = state.fixtures.filter(
      (f) => f.played && (f.homeClubId === 'brighton' || f.awayClubId === 'brighton')
    ).length;
    for (const person of doc.protagonists) {
      const p = state.players[person.playerId];
      if (p && teamMatches > 0 && p.seasonStats.appearances / teamMatches >= 0.5) {
        expect(person.stage.zh).not.toBe('轮换球员');
        expect(person.stage.zh).not.toBe('边缘球员');
      }
    }
  }, 300_000);

  it('visible news carries no raw internal numbers', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    for (let i = 0; i < 150; i++) advanceDay(state);
    const visible = state.news.filter(
      (n) => newsTier(n, state.userClubId) !== 'background'
    );
    expect(visible.length).toBeGreaterThan(20);
    const leaks: string[] = [];
    for (const n of visible) {
      const paras = n.paragraphs?.length
        ? n.paragraphs
        : buildNewsContextParagraphs(state, n, 'zh');
      const text = [
        n.title,
        n.subtitle ?? '',
        n.body,
        ...paras,
        ...(n.richFacts ?? []).map((f) => `${f.label} ${f.value}`)
      ].join('\n');
      for (const [label, pattern] of LEAK_PATTERNS) {
        if (pattern.test(text)) leaks.push(`${label}: ${n.title}`);
      }
      // Scorer chart never contradicts itself.
      if (n.title.includes('独自领跑')) expect(text).not.toContain('并列榜首');
      if (n.title.includes('射手榜')) {
        expect(n.title).toContain(state.leagues[state.clubs.brighton.leagueId].name);
      }
    }
    expect(leaks).toEqual([]);
  }, 300_000);
});
