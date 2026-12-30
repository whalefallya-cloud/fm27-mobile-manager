import { describe, expect, it } from 'vitest';
import { momentumWindows, resolveChartColors, xgRacePoints, xgStepPoints, type MatchChartSample } from '../MatchHud';
import type { Club, ShotLogEntry } from '../../types/game';

const sample = (minute: number, patch: Partial<MatchChartSample> = {}): MatchChartSample => ({
  minute, momentum: 0, homeXG: 0, awayXG: 0, homeShots: 0, awayShots: 0,
  homeScore: 0, awayScore: 0, ...patch
});

describe('momentumWindows', () => {
  it('attributes xG/shot deltas to their 5-minute window with readable magnitude', () => {
    const samples = [
      sample(0),
      sample(7, { homeXG: 0.3, homeShots: 2 }),          // home threat in 5-10'
      sample(22, { homeXG: 0.3, homeShots: 2, awayXG: 0.8, awayShots: 3, awayScore: 1 })
    ];
    const w = momentumWindows(samples, 90);
    expect(w).toHaveLength(18);
    expect(w[0].value).toBeCloseTo(0);
    expect(w[1].value).toBeGreaterThan(1);               // 0.3*2.2 + 2*0.3 = 1.26
    expect(w[4].value).toBeLessThan(-2);                 // away big chance window
    expect(w[10].value).toBeCloseTo(0);                  // quiet future window
  });

  it('uses the first sample as baseline when mounted mid-match', () => {
    const samples = [sample(60, { homeXG: 1.2, homeShots: 9 }), sample(63, { homeXG: 1.35, homeShots: 10 })];
    const w = momentumWindows(samples, 90);
    expect(w.slice(0, 12).every((win) => Math.abs(win.value) < 0.5)).toBe(true);
    expect(w[12].value).toBeGreaterThan(0.5);
  });
});

describe('xgStepPoints', () => {
  it('builds horizontal-then-vertical steps and extends to current minute', () => {
    const samples = [sample(0), sample(12, { homeXG: 0.4 }), sample(30, { homeXG: 0.4 }), sample(31, { homeXG: 1.1, homeScore: 1 })];
    expect(xgStepPoints(samples, 'home', 45)).toEqual([
      { minute: 0, value: 0 },
      { minute: 12, value: 0 }, { minute: 12, value: 0.4 },
      { minute: 31, value: 0.4 }, { minute: 31, value: 1.1 },
      { minute: 45, value: 1.1 }
    ]);
    expect(xgStepPoints([], 'away', 10)).toEqual([
      { minute: 0, value: 0 }, { minute: 10, value: 0 }
    ]);
  });
});

describe('xgRacePoints', () => {
  const shot = (minute: number, side: 'home' | 'away', xg: number, goal = false): ShotLogEntry =>
    ({ minute, side, playerId: 'p', xg, goal });
  it('steps up by exactly each shot xG at the shot minute, flat elsewhere', () => {
    const shots = [shot(10, 'home', 0.2), shot(23.5, 'away', 0.5, true), shot(23.5, 'home', 0.1), shot(60, 'home', 0.75, true)];
    expect(xgRacePoints(shots, 'home', 90)).toEqual([
      { minute: 0, value: 0 },
      { minute: 10, value: 0 }, { minute: 10, value: 0.2 },
      { minute: 23.5, value: 0.2 }, { minute: 23.5, value: 0.30000000000000004 },
      { minute: 60, value: 0.30000000000000004 }, { minute: 60, value: 1.05 },
      { minute: 90, value: 1.05 }
    ]);
    expect(xgRacePoints(shots, 'away', 45)).toEqual([
      { minute: 0, value: 0 },
      { minute: 23.5, value: 0 }, { minute: 23.5, value: 0.5 },
      { minute: 45, value: 0.5 }
    ]);
    expect(xgRacePoints([], 'home', 30)).toEqual([
      { minute: 0, value: 0 }, { minute: 30, value: 0 }
    ]);
  });
});

describe('resolveChartColors', () => {
  const club = (primaryColor: string, secondaryColor: string) =>
    ({ primaryColor, secondaryColor } as Club);
  it('keeps primaries when distinct', () => {
    expect(resolveChartColors(club('#670e36', '#95bfe5'), club('#ef0107', '#ffffff')))
      .toEqual({ homeColor: '#670e36', awayColor: '#ef0107' });
  });
  it('falls back to away secondary on clash', () => {
    const r = resolveChartColors(club('#ef0107', '#ffffff'), club('#e30613', '#ffd700'));
    expect(r.homeColor).toBe('#ef0107');
    expect(r.awayColor).toBe('#ffd700');
  });
});
