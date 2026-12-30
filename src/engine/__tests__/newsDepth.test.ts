import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { applyMatchResult } from '../seasonEngine';
import { quickSimulateMatch } from '../matchEngine';
import { evaluateMonthlyAwards } from '../awardsEngine';
import { recruitmentContextLines, departureContextLines } from '../rivalryAndAgentEngine';
import { evaluatePlayerScoutReport } from '../scoutingEngine';
import { createEmptyPeriodStats } from '../utils';

/**
 * Depth-layer regressions from wang's blind review ("深度比较浅"):
 * news must answer why it happened and what it means, citing real
 * table / squad / contract facts — and must stay silent on a layer
 * the data does not support instead of padding it.
 */

const COLLAGE = ['【背景】', '【当事人状态】', '【前情】', '[Context]', '[Previously]'];
const META = [
  '这也是这条消息在此刻被放大的原因',
  '把这条消息放回这条时间线里看',
  '下一步动作并不难猜',
  '放大解读',
  '后续影响将在接下来几轮显现'
];
const LEAKS: RegExp[] = [
  /士气\s*[+-]?\d/,
  /体能\s*\d+\s*%/,
  /熟练度\s*[+-]?\d/,
  /了解度/,
  /能力\s*▲/,
  /\bCA\s*\d/,
  /参与度\s*\d+\s*%/,
  /声望\s*\d/
];

function expectClean(text: string) {
  for (const marker of COLLAGE) expect(text).not.toContain(marker);
  for (const phrase of META) expect(text).not.toContain(phrase);
  for (const leak of LEAKS) expect(text).not.toMatch(leak);
  expect(text).not.toMatch(/【[^】]{1,12}】/);
}

describe('news depth layers', () => {
  it('match report narrates process, cause and stakes instead of listing stats', () => {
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
    // Give the table a real shape so the stakes layer has facts to cite.
    const leagueId = state.clubs.brighton.leagueId;
    Object.values(state.standings[leagueId]).forEach((row, i) => {
      row.played = 12;
      row.won = Math.max(0, 9 - Math.floor(i / 3));
      row.drawn = 2;
      row.lost = Math.max(0, 12 - row.won - row.drawn);
      row.points = row.won * 3 + row.drawn;
      row.goalsFor = 20 - i;
      row.goalsAgainst = 8 + i;
      row.form = ['W', 'D', 'W', 'L', 'W'];
    });
    const result = quickSimulateMatch(fixture, state.clubs, state.players);
    applyMatchResult(state, fixture, result);
    const report = state.news.find(
      (n) => n.relatedFixtureId === fixture.id && n.title.startsWith('赛后战报')
    );
    expect(report).toBeTruthy();
    const paras = report!.paragraphs ?? [];
    expect(paras.length).toBeGreaterThanOrEqual(2);
    const text = paras.join('\n');
    // Data is a footnote, not the story.
    expect(text).toContain('数据只作注脚');
    // Stakes layer cites the table and remaining rounds.
    expect(text).toMatch(/积分榜|排在第|领跑|降级区|欧冠区/);
    expect(text).toMatch(/还剩 \d+ 轮/);
    // Next-fixture layer: what to watch next.
    expect(text).toContain('下一场是');
    expectClean([report!.body, text].join('\n'));
  });

  it('recruitment context cites need, player situation and budget risk', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const userClub = state.clubs[state.userClubId];
    userClub.transferBudget = 40_000_000;
    // Make the user squad thin and injured at FWD.
    const fwds = Object.values(state.players).filter(
      (p) => p.clubId === userClub.id && !p.isYouth && p.position === 'FWD'
    );
    fwds.slice(2).forEach((p) => {
      p.position = 'MID';
    });
    if (fwds[0]) fwds[0].injuryDays = 20;
    if (fwds[1]) fwds[1].injuryDays = 14;
    // Target: listed, final contract year, at another club.
    const target = Object.values(state.players).find(
      (p) => p.clubId && p.clubId !== userClub.id && !p.isYouth && p.position === 'FWD'
    )!;
    target.transferListed = true;
    target.contractEndSeason = state.season;
    const lines = recruitmentContextLines(state, target, 30_000_000);
    const text = lines.join('\n');
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(text).toMatch(/养伤|深度|空缺|只有/);
    expect(text).toMatch(/可出售名单|合同本季到期/);
    expect(text).toContain('75%');
    expectClean(text);
  });

  it('recruitment context stays silent when no fact supports a layer', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const userClub = state.clubs[state.userClubId];
    userClub.transferBudget = 100_000_000;
    // Deep, healthy, long-contract cover at MID with a peer of equal level.
    const mids = Object.values(state.players).filter(
      (p) => p.clubId === userClub.id && !p.isYouth && p.position === 'MID'
    );
    mids.forEach((p) => {
      p.injuryDays = 0;
      p.contractEndSeason = state.season + 4;
    });
    const target = Object.values(state.players).find(
      (p) => p.clubId && p.clubId !== userClub.id && !p.isYouth && p.position === 'MID'
    )!;
    const bestPeer = [...mids].sort((a, b) => b.ca - a.ca)[0];
    target.ca = bestPeer.ca;
    target.transferListed = false;
    target.unhappiness = undefined;
    target.contractEndSeason = state.season + 4;
    target.injuryDays = 0;
    // Seller has played no league games yet: no minutes story to tell.
    const seller = state.clubs[target.clubId!];
    const row = state.standings[seller.leagueId]?.[seller.id];
    if (row) row.played = 0;
    // Fee in the unremarkable middle band: no budget-risk sentence.
    const lines = recruitmentContextLines(state, target, 28_000_000);
    expect(lines).toEqual([]);
  });

  it('departure context names the hole a sale leaves', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const userClub = state.clubs[state.userClubId];
    const gks = Object.values(state.players).filter(
      (p) => p.clubId === userClub.id && !p.isYouth && p.position === 'GK'
    );
    const leaving = gks[0];
    gks.slice(1).forEach((p) => {
      p.injuryDays = 30;
    });
    leaving.seasonStats.appearances = 15;
    leaving.contractEndSeason = state.season + 1;
    const text = departureContextLines(state, leaving).join('\n');
    expect(text).toMatch(/没有能打|只剩/);
    expect(text).toContain('15');
    expectClean(text);
  });

  it('award news tells the competition story, list as one-line appendix', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    state.currentDate = '2026-12-01';
    const league = state.leagues[state.clubs.brighton.leagueId];
    const pool = Object.values(state.players).filter(
      (p) => p.clubId && league.clubIds.includes(p.clubId) && !p.isYouth
    );
    pool.forEach((p, i) => {
      p.periodMonthStats = createEmptyPeriodStats();
      if (i < 6) {
        p.periodMonthStats.appearances = 4;
        p.periodMonthStats.ratingCount = 4;
        p.periodMonthStats.ratingSum = 4 * (7.4 - i * 0.15);
        p.periodMonthStats.goals = Math.max(0, 5 - i);
        p.periodMonthStats.assists = 1;
        p.periodMonthStats.motmCount = i === 0 ? 2 : 0;
      }
    });
    evaluateMonthlyAwards(state);
    const award = state.news.find((n) => n.category === 'award' && n.title.includes('月度最佳球员'));
    expect(award).toBeTruthy();
    const text = (award!.paragraphs ?? []).join('\n');
    // Competition narrative: gap to the runner-up is stated.
    expect(text).toMatch(/咬得很紧|没有悬念|压过了/);
    // Appendix is one line; no five stat rows recited.
    expect(text).toContain('其余名次：');
    expect(text).not.toMatch(/第 2 名：/);
    expect(text).not.toMatch(/第 5 名：/);
    // Basis still stated so the ranking can be checked.
    expect(text).toContain('评选依据');
    expectClean([award!.body, text].join('\n'));
  });

  it('scout report verdict carries squad-need fit', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const userClub = state.clubs[state.userClubId];
    const gks = Object.values(state.players).filter(
      (p) => p.clubId === userClub.id && !p.isYouth && p.position === 'GK'
    );
    gks.slice(1).forEach((p) => {
      p.position = 'DEF';
    });
    const target = Object.values(state.players).find(
      (p) => p.clubId && p.clubId !== userClub.id && !p.isYouth && p.position === 'GK'
    )!;
    const rep = evaluatePlayerScoutReport(state, target);
    const text = [...rep.strengths, ...rep.concerns].join('\n');
    expect(text).toMatch(/只有 1 名|空缺|刚需|深度/);
    expectClean(text);
  });
});
