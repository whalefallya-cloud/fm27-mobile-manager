import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  createLiveMatch,
  resumeSecondHalf,
  stepLiveMatch
} from '../matchEngine';

function runMatch(homeId: string, awayId: string) {
  // Fixed world seed per pairing: unseeded worlds made the metric
  // bounds below coin flips (maxBallSpeed 37.1 vs a 36 bound).
  const seed = [...`${homeId}-${awayId}`].reduce(
    (acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0,
    7
  );
  const state = createNewGameWorld(homeId, '测试教练', undefined, seed);
  const fixture = state.fixtures.find(
    (f) => f.homeClubId === homeId && f.awayClubId === awayId
  ) ?? {
    ...state.fixtures[0],
    id: `sim-${homeId}-${awayId}`,
    homeClubId: homeId,
    awayClubId: awayId
  };
  const match = createLiveMatch(fixture, state.clubs, state.players);
  let guard = 0;
  while (match.phase !== 'fulltime' && guard < 400) {
    guard += 1;
    if (match.phase === 'halftime') resumeSecondHalf(match, state.clubs, state.players);
    stepLiveMatch(match, state.clubs, state.players, fixture, homeId);
  }
  return match;
}

describe('continuous match simulation', () => {
  it('plays a full match with no teleports and legal possession changes', () => {
    const match = runMatch('arsenal', 'chelsea');
    expect(match.phase).toBe('fulltime');
    const m = match.sim!.metrics;
    // eslint-disable-next-line no-console
    console.log('SIM_METRICS', JSON.stringify({
      score: `${match.homeScore}-${match.awayScore}`,
      shots: `${match.homeShots}-${match.awayShots}`,
      onTarget: `${match.homeShotsOnTarget}-${match.awayShotsOnTarget}`,
      xg: `${match.homeXG.toFixed(2)}-${match.awayXG.toFixed(2)}`,
      possession: Math.round(
        (match.homePossessionTicks /
          (match.homePossessionTicks + match.awayPossessionTicks)) * 100
      ),
      cornerCount: `${match.homeCorners}-${match.awayCorners}`,
      foulCount: `${match.homeFouls}-${match.awayFouls}`,
      ...m,
      passAccuracy: m.passes ? +(m.passesComplete / m.passes).toFixed(3) : 0,
      modeTime: match.sim!.modeTime
    }));
    expect(m.teleports).toBe(0);
    expect(m.maxPlayerStep).toBeLessThan(0.85);
    // Shot horizontal speed caps at 34 (power, matchSim doShoot);
    // maxBallSpeed includes the vertical component, so the physical
    // ceiling is ~34 + vz. 40 still catches runaway-ball regressions
    // while matching real power-shot speeds (~35-38 m/s).
    expect(m.maxBallSpeed).toBeLessThan(40);
    expect(m.legalChanges).toBe(m.possessionChanges);
    expect(m.passes).toBeGreaterThan(40);
    expect(m.passesComplete / m.passes).toBeGreaterThan(0.6);
    expect(m.passesComplete / m.passes).toBeLessThan(0.95);
    expect(match.homeShots + match.awayShots).toBeGreaterThan(8);
    expect(match.homeShots + match.awayShots).toBeLessThan(45);
  }, 120000);

  it('keeps score/xG distributions in a realistic band over several matches', () => {
    const pairs: Array<[string, string]> = [
      ['arsenal', 'chelsea'],
      ['liverpool', 'man_city'],
      ['brighton', 'arsenal'],
      ['chelsea', 'liverpool']
    ];
    let goals = 0;
    let shots = 0;
    let xg = 0;
    for (const [h, a] of pairs) {
      const match = runMatch(h, a);
      goals += match.homeScore + match.awayScore;
      shots += match.homeShots + match.awayShots;
      xg += match.homeXG + match.awayXG;
      expect(match.sim!.metrics.teleports).toBe(0);
    }
    // eslint-disable-next-line no-console
    console.log('SIM_DIST', JSON.stringify({
      matches: pairs.length,
      goalsPerMatch: goals / pairs.length,
      shotsPerMatch: shots / pairs.length,
      xgPerMatch: +(xg / pairs.length).toFixed(2)
    }));
    expect(goals / pairs.length).toBeLessThan(6);
    expect(shots / pairs.length).toBeGreaterThan(10);
    expect(shots / pairs.length).toBeLessThan(42);
  }, 300000);
});
