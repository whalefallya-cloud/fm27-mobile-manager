import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { buildMatchReportData, createLiveMatch, quickSimulateMatch } from '../matchEngine';
import {
  allInstructionFeedback,
  buildTacticalExecutionLine,
  instructionFeedback,
  tacticalFamiliarityLabel
} from '../tacticsFeedback';

const CONTEXT_RE =
  /本赛季第 \d+ 球|本场第 \d+ 次射门|第 \d+ 分钟|比分|交手|本赛季已有 \d+ 球|本赛季已出场|次犯规|合计 \d+ 次射门|全场射门|goal of the season|attempt of the match|last meeting|meetings/;

describe('REQ-B4 commentary context', () => {
  it('context only when it adds information, zero verbatim repeats', () => {
    const state = createNewGameWorld('arsenal', 'Test Manager');
    // Seed season tallies + a previous meeting so season/H2H quotes exist.
    for (const p of Object.values(state.players)) {
      if (p.clubId === 'arsenal' || p.clubId === 'chelsea') {
        p.seasonStats.goals = p.position === 'FWD' ? 9 : 2;
        p.seasonStats.appearances = 14;
      }
    }
    const fixture = state.fixtures.find(
      (f) => f.homeClubId === 'arsenal' && f.awayClubId === 'chelsea'
    ) ?? { ...state.fixtures[0], id: 'b4-fixture', homeClubId: 'arsenal', awayClubId: 'chelsea' };
    const history = [
      {
        ...fixture,
        id: 'b4-history',
        date: '2026-02-01',
        played: true,
        homeClubId: 'chelsea',
        awayClubId: 'arsenal',
        homeGoals: 1,
        awayGoals: 2
      }
    ];
    const match = quickSimulateMatch(
      fixture,
      state.clubs,
      state.players,
      createLiveMatch(fixture, state.clubs, state.players, false, history)
    );
    expect(match.phase).toBe('fulltime');
    const chronological = [...match.events].reverse();
    expect(chronological.length).toBeGreaterThanOrEqual(20);
    const sample = chronological.slice(0, 30);
    const withContext = sample.filter((e) => CONTEXT_RE.test(e.text));
    // eslint-disable-next-line no-console
    console.log(
      `B4_SAMPLE events=${chronological.length} sampled=${sample.length} context=${withContext.length} ratio=${(withContext.length / sample.length).toFixed(2)}`
    );
    // Editorial standard: a context line is added only when it carries a
    // fact worth stating (tally, streak, head-to-head) — routine events
    // stay clean rather than repeating the minute and score.
    expect(withContext.length).toBeGreaterThanOrEqual(3);
    const texts = chronological.map((e) => e.text);
    expect(new Set(texts).size).toBe(texts.length);
    // Kickoff quotes the head-to-head history.
    expect(chronological[0].text).toMatch(/交手|last meeting/);
  }, 120000);
});

describe('REQ-D4 tactical expectation feedback', () => {
  it('every instruction value has an expected effect and a risk (zh + en)', () => {
    for (const lang of ['zh', 'en'] as const) {
      const all = allInstructionFeedback(lang);
      // 4 mentality + 3 each of passing/tempo/pressing/line/width
      expect(all.length).toBe(19);
      for (const { fb } of all) {
        expect(fb.expected.length).toBeGreaterThan(10);
        expect(fb.risk.length).toBeGreaterThan(10);
        expect(fb.expected).not.toBe(fb.risk);
      }
    }
    expect(instructionFeedback('pressing', 'high', 'zh')?.risk).toMatch(/犯规|空当/);
    expect(tacticalFamiliarityLabel(90, 'zh')).toBe('如臂使指');
    expect(tacticalFamiliarityLabel(30, 'en')).toMatch(/Raw/);
  });

  it('post-match analysis quotes this match tactical execution', () => {
    const state = createNewGameWorld('brighton', 'Test Manager');
    const club = state.clubs[state.userClubId];
    club.tactics.pressing = 'high';
    club.tactics.mentality = 'gegenpress';
    const fixture = state.fixtures.find(
      (f) => f.homeClubId === club.id || f.awayClubId === club.id
    )!;
    const match = quickSimulateMatch(fixture, state.clubs, state.players);
    const line = buildTacticalExecutionLine(match, state.clubs, club.id);
    expect(line).not.toMatch(/【|\[Tactical Execution\]/);
    expect(line).toMatch(/\d/); // grounded in this match's numbers
    const report = buildMatchReportData(match, state.clubs, state.players, club.id);
    expect(report.tacticalExecutionLine).toBe(line);
    expect(report.narrativeSummary).toContain(line);
  }, 120000);
});
