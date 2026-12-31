import { describe, expect, it } from 'vitest';
import { seedRng } from '../rng';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  createLiveMatch,
  resumeSecondHalf,
  stepLiveMatch
} from '../matchEngine';
import { momentumWindowsOf } from '../matchSim';
import { momentumWindows, type MatchChartSample } from '../../components/MatchHud';

/**
 * Match data pipeline: 5-minute momentum windows, possession share and
 * foul distribution. Regression context (wang's screenshots): momentum
 * chart blank at 21' and a single bar at full time, possession 91-9,
 * fouls 1 vs 27.
 *
 * Batch size defaults to 36 matches; run the full audit with
 * MATCH_PIPELINE_BATCH=200 npx vitest run src/engine/__tests__/matchDataPipeline.test.ts
 */

seedRng(20261231);
const world = createNewGameWorld('arsenal', '测试教练');
const clubsByRep = Object.values(world.clubs).sort((a, b) => b.reputation - a.reputation);

interface MatchSample extends MatchChartSample {}

function runMatch(homeId: string, awayId: string, tag: string) {
  const fixture = {
    ...world.fixtures[0],
    id: `pipeline-${tag}-${homeId}-${awayId}`,
    homeClubId: homeId,
    awayClubId: awayId
  };
  const match = createLiveMatch(fixture, world.clubs, world.players);
  const samples: MatchSample[] = [];
  let lastMinute = -1;
  let windowsAt21: ReturnType<typeof momentumWindowsOf> = [];
  let guard = 0;
  while (match.phase !== 'fulltime' && guard < 600) {
    guard += 1;
    if (match.phase === 'halftime') resumeSecondHalf(match, world.clubs, world.players);
    stepLiveMatch(match, world.clubs, world.players, fixture, homeId);
    if (match.minute !== lastMinute) {
      lastMinute = match.minute;
      samples.push({
        minute: match.minute,
        momentum: match.momentum ?? 0,
        homeXG: match.homeXG,
        awayXG: match.awayXG,
        homeShots: match.homeShots,
        awayShots: match.awayShots,
        homeScore: match.homeScore,
        awayScore: match.awayScore
      });
      if (match.minute === 21 && match.phase === 'first_half') {
        windowsAt21 = momentumWindowsOf(match.sim!).map((w) => ({ ...w }));
      }
    }
  }
  return { match, samples, windowsAt21 };
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
  return sorted[idx];
}

function summarise(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    p5: round(quantile(sorted, 0.05)),
    p50: round(quantile(sorted, 0.5)),
    p95: round(quantile(sorted, 0.95)),
    max: round(sorted[sorted.length - 1]),
    min: round(sorted[0]),
    mean: round(values.reduce((s, v) => s + v, 0) / values.length)
  };
}

describe('momentum windows', () => {
  it('accumulates a signed value in every 5-minute window from kickoff, live at 21 minutes', () => {
    seedRng(1001);
    const { match, samples, windowsAt21 } = runMatch('man_city', clubsByRep[clubsByRep.length - 1].id, 'mom');
    // By 21' the first four windows are complete and the fifth is live.
    expect(windowsAt21.length).toBeGreaterThanOrEqual(5);
    const firstFive = windowsAt21.slice(0, 5);
    expect(firstFive.map((w) => w.start)).toEqual([0, 5, 10, 15, 20]);
    // Territory signal means even shotless windows carry a real balance.
    expect(firstFive.filter((w) => Math.abs(w.value) > 0.04).length).toBeGreaterThanOrEqual(3);
    expect(firstFive.slice(0, 4).every((w) => w.home + w.away > 0)).toBe(true);

    const windows = momentumWindowsOf(match.sim!);
    expect(windows.length).toBeGreaterThanOrEqual(18);
    const regulation = windows.filter((w) => w.start < 90);
    expect(regulation).toHaveLength(18);
    expect(regulation.filter((w) => Math.abs(w.value) > 0.04).length).toBeGreaterThanOrEqual(13);
    // Windows are append-only: earlier windows never get overwritten by
    // later play (the "only the last bar survives" failure mode).
    for (let i = 0; i < 5; i++) {
      expect(windows[i].home).toBeGreaterThanOrEqual(windowsAt21[i].home);
      expect(windows[i].away).toBeGreaterThanOrEqual(windowsAt21[i].away);
    }

    // HUD alignment: per-minute samples of the fields MatchHud consumes
    // (minute/momentum/xG/shots/score) must yield visible bars in the
    // first half, including windows with no shots.
    const firstHalfSamples = samples.filter((s) => s.minute <= 45);
    const hudWindows = momentumWindows(firstHalfSamples, 45);
    expect(hudWindows).toHaveLength(9);
    expect(hudWindows.filter((w) => Math.abs(w.value) > 0.04).length).toBeGreaterThanOrEqual(7);
  }, 120000);

  it('recreates windows for a sim restored from an old save without them', () => {
    const fixture = {
      ...world.fixtures[0],
      id: 'pipeline-old-save',
      homeClubId: 'arsenal',
      awayClubId: 'chelsea'
    };
    const match = createLiveMatch(fixture, world.clubs, world.players);
    stepLiveMatch(match, world.clubs, world.players, fixture, 'arsenal');
    delete match.sim!.momentumWindows;
    stepLiveMatch(match, world.clubs, world.players, fixture, 'arsenal');
    expect(momentumWindowsOf(match.sim!).length).toBeGreaterThanOrEqual(1);
    expect(match.momentum).toBeTypeOf('number');
  }, 60000);
});

describe('possession / fouls batch audit', () => {
  it('keeps possession, fouls, yellows and momentum windows in realistic bands', () => {
    seedRng(20260715);
    const batch = Number(process.env.MATCH_PIPELINE_BATCH ?? 36);
    const pool = clubsByRep.filter((_, i) => i % 3 === 0);
    const possession: number[] = [];
    const teamFouls: number[] = [];
    const totalFouls: number[] = [];
    const yellows: number[] = [];
    const windowCounts: number[] = [];
    const windowNonEmptyRate: number[] = [];

    for (let i = 0; i < batch; i++) {
      let homeId: string;
      let awayId: string;
      if (i % 10 === 9) {
        // Extreme mismatch stress case (elite vs weakest), alternating venue.
        const elite = clubsByRep[i % 5].id;
        const weakest = clubsByRep[clubsByRep.length - 1 - (i % 5)].id;
        [homeId, awayId] = i % 20 === 9 ? [elite, weakest] : [weakest, elite];
      } else {
        const homeIdx = (i * 29) % pool.length;
        const awayIdx = (homeIdx + 1 + (i % 7) * 9) % pool.length;
        homeId = pool[homeIdx].id;
        awayId = pool[awayIdx === homeIdx ? (awayIdx + 1) % pool.length : awayIdx].id;
      }
      const { match } = runMatch(homeId, awayId, `batch-${i}`);
      const possTotal = match.homePossessionTicks + match.awayPossessionTicks;
      const homePoss = (match.homePossessionTicks / possTotal) * 100;
      possession.push(homePoss);
      if (homePoss > 78 || homePoss < 22) {
        // eslint-disable-next-line no-console
        console.log('POSSESSION_OUTLIER', JSON.stringify({
          pair: `${homeId} v ${awayId}`,
          homePoss: Math.round(homePoss * 10) / 10,
          score: `${match.homeScore}-${match.awayScore}`,
          fouls: `${match.homeFouls}-${match.awayFouls}`,
          reds: [...match.homePlayers, ...match.awayPlayers].filter((pl) => pl.redCard).length,
          quality: match.sim!.quality
        }));
      }
      teamFouls.push(match.homeFouls, match.awayFouls);
      totalFouls.push(match.homeFouls + match.awayFouls);
      yellows.push(
        [...match.homePlayers, ...match.awayPlayers].filter((p) => p.yellowCard).length
      );
      const regulation = momentumWindowsOf(match.sim!).filter((w) => w.start < 90);
      windowCounts.push(regulation.length);
      windowNonEmptyRate.push(
        regulation.filter((w) => Math.abs(w.value) > 0.04).length / Math.max(1, regulation.length)
      );
    }

    const report = {
      matches: batch,
      homePossessionPct: summarise(possession),
      teamFouls: summarise(teamFouls),
      totalFouls: summarise(totalFouls),
      yellows: summarise(yellows),
      momentumWindowsPerMatch: summarise(windowCounts),
      momentumNonEmptyRate: summarise(windowNonEmptyRate)
    };
    // eslint-disable-next-line no-console
    console.log('MATCH_PIPELINE_AUDIT', JSON.stringify(report));

    // Possession: rarely above 75, never anywhere near 91.
    expect(report.homePossessionPct.p95).toBeLessThanOrEqual(78);
    expect(report.homePossessionPct.max).toBeLessThanOrEqual(84);
    expect(report.homePossessionPct.min).toBeGreaterThanOrEqual(16);
    // Fouls: total in the 20-26 calibration band at the median, single
    // teams roughly 6-18 (tails allowed, 1 vs 27 is not).
    expect(report.totalFouls.p50).toBeGreaterThanOrEqual(18);
    expect(report.totalFouls.p50).toBeLessThanOrEqual(27);
    expect(report.totalFouls.p95).toBeLessThanOrEqual(31);
    expect(report.teamFouls.p50).toBeGreaterThanOrEqual(7);
    expect(report.teamFouls.p50).toBeLessThanOrEqual(14);
    expect(report.teamFouls.p95).toBeLessThanOrEqual(19);
    expect(report.teamFouls.max).toBeLessThanOrEqual(21);
    expect(report.teamFouls.p5).toBeGreaterThanOrEqual(2);
    // Yellows 3-5 band at the median.
    expect(report.yellows.p50).toBeGreaterThanOrEqual(2);
    expect(report.yellows.p50).toBeLessThanOrEqual(6);
    expect(report.yellows.p95).toBeLessThanOrEqual(8);
    // Momentum: 18 regulation windows, essentially all non-empty.
    expect(report.momentumWindowsPerMatch.min).toBe(18);
    expect(report.momentumNonEmptyRate.p5).toBeGreaterThanOrEqual(0.8);
  }, 300000);
});
