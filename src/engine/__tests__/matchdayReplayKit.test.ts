/**
 * REQ-G2/G3/G4 + E3/E4/E5 acceptance tests (batch E).
 *
 * - G2: stakes classification (derby/final/relegation vs routine),
 *   deterministic referee/weather, briefing from real lineups,
 *   sub handover + injury cues.
 * - G3: replay buffer/sampling replays recorded states with no teleports.
 * - G4: signature tendencies from attributes, celebration personality.
 * - E3/E4: procedural-action metrics over a full simulated match.
 * - E5: kit identity for six sampled clubs + clash resolution.
 */
import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import {
  applyLiveSubstitution,
  createLiveMatch,
  resumeSecondHalf,
  stepLiveMatch
} from '../matchEngine';
import {
  buildMatchdayContext,
  celebrationStyle,
  classifyStakes,
  keyMatchups,
  matchdayConditions,
  mediaWarmup,
  postMatchReaction,
  signatureTendency,
  stakesBanner
} from '../matchday';
import {
  buildReplayState,
  captureReplayFrame,
  maxFrameStep,
  replayAngleAt,
  ReplayBuffer,
  sampleReplay
} from '../../utils/replay';
import { colorDistance, kitSpecFor, resolveKitClash } from '../../utils/kit';
import type { Fixture, StandingsRow } from '../../types/game';

const state = createNewGameWorld('arsenal', '测试教练', undefined, 777); // seeded: unseeded headers count flaked in CI

function fixtureFor(homeId: string, awayId: string, patch: Partial<Fixture> = {}): Fixture {
  const base =
    state.fixtures.find((f) => f.homeClubId === homeId && f.awayClubId === awayId) ??
    state.fixtures[0];
  return {
    ...base,
    id: `test-${homeId}-${awayId}`,
    homeClubId: homeId,
    awayClubId: awayId,
    competitionType: 'league',
    competitionName: '英超',
    ...patch
  };
}

describe('REQ-G2 stakes layering', () => {
  it('classifies arch-rival derby above a routine league game', () => {
    const derby = classifyStakes({
      fixture: fixtureFor('arsenal', 'tottenham'),
      homeClub: state.clubs.arsenal,
      awayClub: state.clubs.tottenham
    });
    expect(derby.kind).toBe('derby');
    expect(derby.level).toBe(3);

    const routine = classifyStakes({
      fixture: fixtureFor('arsenal', 'brighton'),
      homeClub: state.clubs.arsenal,
      awayClub: state.clubs.brighton
    });
    // Brighton is not a London club: routine league matchday.
    expect(routine.kind).toBe('league');
    expect(routine.level).toBeLessThan(derby.level);

    const derbyBanner = stakesBanner(
      buildMatchdayContext({
        fixture: fixtureFor('arsenal', 'tottenham'),
        homeClub: state.clubs.arsenal,
        awayClub: state.clubs.tottenham
      }),
      state.clubs.arsenal,
      state.clubs.tottenham
    );
    const routineBanner = stakesBanner(
      buildMatchdayContext({
        fixture: fixtureFor('arsenal', 'brighton'),
        homeClub: state.clubs.arsenal,
        awayClub: state.clubs.brighton
      }),
      state.clubs.arsenal,
      state.clubs.brighton
    );
    expect(derbyBanner.title).not.toBe(routineBanner.title);
    expect(derbyBanner.title).toContain('德比');
  });

  it('detects finals but not semi/quarter finals', () => {
    const final = classifyStakes({
      fixture: fixtureFor('arsenal', 'chelsea', {
        competitionType: 'cup',
        competitionName: '足总杯决赛'
      }),
      homeClub: state.clubs.arsenal,
      awayClub: state.clubs.chelsea
    });
    expect(final).toEqual({ kind: 'final', level: 3 });

    const semi = classifyStakes({
      fixture: fixtureFor('arsenal', 'chelsea', {
        competitionType: 'cup',
        competitionName: '足总杯半决赛'
      }),
      homeClub: state.clubs.arsenal,
      awayClub: state.clubs.chelsea
    });
    expect(semi.kind).not.toBe('final');
  });

  it('detects a late-season relegation battle from the real table', () => {
    const league = Object.values(state.clubs).filter(
      (c) => c.leagueId === state.clubs.arsenal.leagueId
    );
    const standings: Record<string, StandingsRow> = {};
    league.forEach((club, i) => {
      standings[club.id] = {
        clubId: club.id,
        played: 34,
        won: 10,
        drawn: 8,
        lost: 16,
        goalsFor: 40,
        goalsAgainst: 50,
        points: 90 - i * 3,
        form: ['W', 'D', 'L']
      };
    });
    const bottom = league[league.length - 1];
    const secondBottom = league[league.length - 2];
    // Both in the drop zone, within touching distance of safety.
    standings[bottom.id].points = standings[league[league.length - 4].id].points - 2;
    standings[secondBottom.id].points = standings[league[league.length - 4].id].points - 1;
    const stakes = classifyStakes({
      fixture: fixtureFor(bottom.id, secondBottom.id),
      homeClub: bottom,
      awayClub: secondBottom,
      standings,
      relegationSpots: 3
    });
    expect(stakes.kind).toBe('relegation');
    expect(stakes.level).toBeGreaterThanOrEqual(2);

    // Same clubs in August: no relegation stakes yet.
    for (const row of Object.values(standings)) row.played = 2;
    const early = classifyStakes({
      fixture: fixtureFor(bottom.id, secondBottom.id),
      homeClub: bottom,
      awayClub: secondBottom,
      standings,
      relegationSpots: 3
    });
    expect(early.kind).not.toBe('relegation');
  });

  it('referee and weather are deterministic per fixture', () => {
    const fixture = fixtureFor('liverpool', 'man_city');
    const a = matchdayConditions(fixture, state.clubs.liverpool);
    const b = matchdayConditions(fixture, state.clubs.liverpool);
    expect(a).toEqual(b);
    expect(a.refereeName.length).toBeGreaterThan(0);
    expect(a.weatherTempC).toBeGreaterThan(-10);
    expect(a.weatherTempC).toBeLessThan(40);
  });

  it('briefing matchups and media warm-up come from the real lineups', () => {
    const fixture = fixtureFor('arsenal', 'tottenham');
    const match = createLiveMatch(fixture, state.clubs, state.players, true, state.fixtures);
    expect(match.matchday?.stakesKind).toBe('derby');
    const xiIds = new Set([
      ...match.homePlayers.map((p) => p.playerId),
      ...match.awayPlayers.map((p) => p.playerId)
    ]);
    const matchups = keyMatchups(match, state.players);
    expect(matchups.length).toBeGreaterThanOrEqual(2);
    for (const m of matchups) {
      expect(xiIds.has(m.homePlayerId)).toBe(true);
      expect(xiIds.has(m.awayPlayerId)).toBe(true);
    }
    const derbyMedia = mediaWarmup(match.matchday!, state.clubs.arsenal, state.clubs.tottenham, match, state.players);
    expect(derbyMedia.length).toBeGreaterThanOrEqual(2);

    const routineFixture = fixtureFor('arsenal', 'brighton');
    const routineMatch = createLiveMatch(routineFixture, state.clubs, state.players, true, state.fixtures);
    const routineMedia = mediaWarmup(
      routineMatch.matchday!,
      state.clubs.arsenal,
      state.clubs.brighton,
      routineMatch,
      state.players
    );
    expect(routineMedia.length).toBe(1);
    expect(derbyMedia.length).toBeGreaterThan(routineMedia.length);
  });

  it('post-match reaction escalates with the stakes', () => {
    const derbyCtx = buildMatchdayContext({
      fixture: fixtureFor('inter', 'ac_milan'),
      homeClub: state.clubs.inter,
      awayClub: state.clubs.ac_milan
    });
    const derbyLines = postMatchReaction(derbyCtx, state.clubs.inter, state.clubs.ac_milan, 2, 1);
    expect(derbyLines.length).toBeGreaterThanOrEqual(2);
    expect(derbyLines.join('')).toContain('德比');

    const routineCtx = buildMatchdayContext({
      fixture: fixtureFor('arsenal', 'brighton'),
      homeClub: state.clubs.arsenal,
      awayClub: state.clubs.brighton
    });
    expect(postMatchReaction(routineCtx, state.clubs.arsenal, state.clubs.brighton, 2, 1).length).toBe(1);
  });

  it('substitution stages a touchline handover cue', () => {
    const fixture = fixtureFor('arsenal', 'chelsea');
    const match = createLiveMatch(fixture, state.clubs, state.players, true, state.fixtures);
    const outId = match.homePlayers[9].playerId;
    const inId = match.homeBenchIds.find((id) => state.players[id]?.position !== 'GK')!;
    expect(applyLiveSubstitution(match, 'arsenal', outId, inId, state.players)).toBe(true);
    expect(match.matchCue?.kind).toBe('sub');
    expect(match.matchCue?.inPlayerId).toBe(inId);
    expect(match.matchCue?.outPlayerId).toBe(outId);
  });
});

describe('REQ-G3 replay from recorded snapshots', () => {
  it('samples recorded frames continuously with no teleports', () => {
    const fixture = fixtureFor('arsenal', 'chelsea');
    const match = createLiveMatch(fixture, state.clubs, state.players, false, state.fixtures);
    const buffer = new ReplayBuffer(20);
    // Record exactly like the live modal: one snapshot per 0.05
    // visual-second sim substep.
    let guard = 0;
    while ((match.sim?.time ?? 0) < 42 && guard < 2000) {
      guard += 1;
      if (match.phase === 'halftime') resumeSecondHalf(match, state.clubs, state.players);
      stepLiveMatch(match, state.clubs, state.players, fixture, 'arsenal', undefined, 0.05);
      buffer.push(captureReplayFrame(match, match.sim?.time ?? guard * 0.05));
    }
    const frames = buffer.lastSeconds(9);
    expect(frames.length).toBeGreaterThan(100);
    // Consecutive recorded frames are one tick apart: even a struck
    // shot moves <2m between frames, bodies far less. No teleports.
    expect(maxFrameStep(frames)).toBeLessThan(2.0);
    const mid = sampleReplay(frames, (frames[0].t + frames[frames.length - 1].t) / 2);
    expect(mid).not.toBeNull();
    expect(mid!.players.length).toBeGreaterThanOrEqual(20);
    const replayState = buildReplayState(match, mid!);
    expect(replayState.ballX).toBeCloseTo(mid!.ballX, 5);
    expect(replayState.homeScore).toBe(mid!.homeScore);
    // Multi-angle cuts across the highlight.
    expect(replayAngleAt(0.1)).toBe('broadcast');
    expect(replayAngleAt(0.6)).toBe('goal');
    expect(replayAngleAt(0.9)).toBe('sideline');
  }, 120000);
});

describe('REQ-G4 signature tendencies', () => {
  const base = {
    finishing: 12, longShots: 12, passing: 12, crossing: 12, dribbling: 12,
    firstTouch: 12, tackling: 12, marking: 12, heading: 12, vision: 12,
    decisions: 12, composure: 12, offTheBall: 12, positioning: 12,
    workRate: 12, pace: 12, acceleration: 12, stamina: 12, strength: 12,
    agility: 12, jumping: 12, reflexes: 12, handling: 12,
    leadership: 12, determination: 12
  };

  it('inverted winger cuts inside; same-foot winger does not', () => {
    const inverted = signatureTendency({
      position: 'FWD',
      anchorY: 12, // left flank
      preferredFoot: 'R',
      attrs: { ...base, dribbling: 17, finishing: 16 }
    });
    expect(inverted).toBe('cut_inside');
    const orthodox = signatureTendency({
      position: 'FWD',
      anchorY: 12,
      preferredFoot: 'L',
      attrs: { ...base, dribbling: 17, finishing: 16, pace: 13 }
    });
    expect(orthodox).not.toBe('cut_inside');
  });

  it('classifies speedster, playmaker, target man and poacher', () => {
    expect(
      signatureTendency({ position: 'MID', anchorY: 10, preferredFoot: 'L', attrs: { ...base, pace: 18, dribbling: 15 } })
    ).toBe('speedster');
    expect(
      signatureTendency({ position: 'MID', anchorY: 34, preferredFoot: 'R', attrs: { ...base, vision: 18, passing: 17 } })
    ).toBe('playmaker');
    expect(
      signatureTendency({ position: 'FWD', anchorY: 34, preferredFoot: 'R', attrs: { ...base, strength: 18, heading: 16 } })
    ).toBe('target_man');
    expect(
      signatureTendency({ position: 'FWD', anchorY: 34, preferredFoot: 'R', attrs: { ...base, offTheBall: 18, finishing: 17 } })
    ).toBe('poacher');
  });

  it('celebration style is stable per player', () => {
    const player = { id: 'p-123', age: 24, ca: 170, attrs: { ...base, agility: 18, dribbling: 18 } };
    expect(celebrationStyle(player)).toBe(celebrationStyle(player));
    const veteran = { id: 'p-9', age: 35, ca: 150, attrs: { ...base, leadership: 17 } };
    expect(celebrationStyle(veteran)).toBe('calm');
  });
});

describe('REQ-E5 kit identity', () => {
  it('six sampled clubs are mutually recognisable by pattern + colour', () => {
    const sample = ['arsenal', 'newcastle', 'barcelona', 'celtic', 'dortmund', 'ajax'];
    const specs = sample.map((id) => ({ id, kit: kitSpecFor(state.clubs[id]) }));
    // Patterns cover sleeves/stripes/hoops/solid/band across the sample.
    const patterns = new Set(specs.map((s) => s.kit.pattern));
    expect(patterns.size).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < specs.length; i++) {
      for (let j = i + 1; j < specs.length; j++) {
        const a = specs[i].kit;
        const b = specs[j].kit;
        const distinguishable =
          a.pattern !== b.pattern || colorDistance(a.body, b.body) > 85;
        expect(distinguishable, `${specs[i].id} vs ${specs[j].id}`).toBe(true);
      }
    }
    expect(kitSpecFor(state.clubs.arsenal).pattern).toBe('sleeves');
    expect(kitSpecFor(state.clubs.newcastle).pattern).toBe('stripes');
    expect(kitSpecFor(state.clubs.celtic).pattern).toBe('hoops');
  });

  it('resolves a kit clash by flipping the away shirt', () => {
    const home = kitSpecFor(state.clubs.liverpool);
    const awayRaw = kitSpecFor(state.clubs.arsenal); // both red-bodied
    const away = resolveKitClash(home, awayRaw);
    expect(colorDistance(home.body, away.body)).toBeGreaterThan(60);
    const noClash = resolveKitClash(home, kitSpecFor(state.clubs.chelsea));
    expect(noClash.body).toBe(kitSpecFor(state.clubs.chelsea).body);
  });
});

describe('REQ-E3/E4 procedural actions in a full match', () => {
  it('produces touches, tackles, headers, GK actions and spin', () => {
    // Aggregate three matches so rarer actions (GK claim/punch) are
    // asserted on evidence, not luck.
    const pairs: [string, string][] = [
      ['arsenal', 'chelsea'],
      ['liverpool', 'man_city'],
      ['inter', 'ac_milan']
    ];
    const totals = {
      touches: 0, cutMoves: 0, standingTackles: 0, slideTackles: 0,
      headers: 0, gkClaims: 0, gkPunches: 0, shields: 0,
      firstTouchControls: 0, spinShots: 0, injuries: 0, tackles: 0,
      teleports: 0
    };
    let match = null as ReturnType<typeof createLiveMatch> | null;
    for (const [h, a] of pairs) {
      const fixture = fixtureFor(h, a);
      match = createLiveMatch(fixture, state.clubs, state.players, false, state.fixtures);
      let guard = 0;
      while (match.phase !== 'fulltime' && guard < 400) {
        guard += 1;
        if (match.phase === 'halftime') resumeSecondHalf(match, state.clubs, state.players);
        stepLiveMatch(match, state.clubs, state.players, fixture, h);
      }
      expect(match.phase).toBe('fulltime');
      const mm = match.sim!.metrics;
      for (const k of Object.keys(totals) as (keyof typeof totals)[]) {
        totals[k] += mm[k];
      }
    }
    const m = { ...match!.sim!.metrics, ...totals };
    // eslint-disable-next-line no-console
    console.log('BATCH_E_METRICS', JSON.stringify({
      score: `${match!.homeScore}-${match!.awayScore}`,
      touches: m.touches,
      cutMoves: m.cutMoves,
      standingTackles: m.standingTackles,
      slideTackles: m.slideTackles,
      headers: m.headers,
      gkClaims: m.gkClaims,
      gkPunches: m.gkPunches,
      shields: m.shields,
      firstTouchControls: m.firstTouchControls,
      spinShots: m.spinShots,
      injuries: m.injuries,
      signatureActions: m.signatureActions,
      teleports: m.teleports, passes: m.passes, crosses: m.crosses, gkTouches: m.gkTouches, complete: m.passesComplete, owned: m.ownedTicksBySide, modeTime: match!.sim!.modeTime
    }));
    expect(m.teleports).toBe(0);
    // Dribble touch rhythm across three matches.
    expect(m.touches).toBeGreaterThan(60);
    expect(m.firstTouchControls).toBeGreaterThan(60); // 停球接球
    expect(m.standingTackles + m.slideTackles).toBe(m.tackles);
    expect(m.standingTackles).toBeGreaterThan(0); // 站立抢断
    expect(m.headers).toBeGreaterThan(5); // 头球
    expect(m.gkClaims + m.gkPunches).toBeGreaterThanOrEqual(1); // 门将摘球/击球
    expect(m.spinShots).toBeGreaterThan(0); // 传射弧线旋转
  }, 120000);
});
