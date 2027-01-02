// Continuous match simulation layer (v3 match rebuild).
//
// Replaces the old 3-ticks-per-minute dice-roll live engine for watched
// matches. Fixed-step (20 Hz) physics in "visual seconds": players and the
// ball are continuous entities with velocity/acceleration limits, so nothing
// can teleport. The match clock is compressed (90 match-minutes over ~120
// visual seconds at 1x) while bodies move at real football speeds, the same
// trick broadcast-style manager games use for highlights.
//
// Possession can only change through a recorded legal reason: pass reception,
// interception, tackle, loose-ball pickup, save rebound, or a restart.
// Metrics asserting this (plus max per-step displacement / ball speed) are
// collected in sim.metrics and exercised by matchSim.test.ts.

import { displayClubName, displayPlayerName, t } from '../i18n';
import type {
  Club,
  LiveMatchState,
  MatchEvent,
  MatchPlayerState,
  Player
} from '../types/game';
import { clamp, uid } from './utils';
import { commentaryContextClause } from './commentaryContext';
import {
  celebrationStyle,
  signatureTendency,
  tendencyLabel,
  type SignatureTendency
} from './matchday';

export const SIM_DT = 0.05; // 20 Hz logic
export const MATCH_MIN_PER_VISUAL_SEC = 0.52; // 90' in ~140 visual seconds + restarts
const PITCH_W = 100;
const PITCH_H = 68;
const GOAL_Y0 = 30.34;
const GOAL_Y1 = 37.66;
const GOAL_Z = 2.44;

type Side = 'home' | 'away';
type Vec = { x: number; y: number };

export interface SimPlayer {
  id: string;
  side: Side;
  slot: number;
  role: string;
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number; // radians
  attrs: Record<string, number>;
  decideT: number;
  tackleCd: number;
  touchCd: number;
  diveT: number;
  headerCd: number;
  /** REQ-G4 signature tendency + preferred foot (attribute-derived). */
  foot: 'L' | 'R' | 'Both';
  tendency: SignatureTendency;
  /** REQ-G2 injured in this match: limps until substituted. */
  injured: boolean;
  shieldCd: number;
  cutCd: number;
}

export type BallMode = 'owned' | 'flight' | 'loose' | 'dead';

export interface SimBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  mode: BallMode;
  ownerId: string | null;
  lastTouchId: string | null;
  lastTouchSide: Side | null;
  // flight metadata
  kind: 'pass' | 'shot' | 'cross' | 'clearance' | 'throw' | 'kickoff' | 'dribble' | null;
  passType: string | null;
  shotType: string | null;
  fromX: number;
  fromY: number;
  targetX: number;
  targetY: number;
  receiverId: string | null;
  shooterId: string | null;
  assistId: string | null;
  xg: number;
  flightT: number;
  gkReactT: number;
  offsideId: string | null;
  /** REQ-E4 sidespin: lateral Magnus acceleration (m/s^2, signed). */
  spin: number;
}

export interface SimRestart {
  kind: 'kickoff' | 'throwin' | 'corner' | 'goalkick' | 'freekick' | 'penalty';
  side: Side;
  spotX: number;
  spotY: number;
  takerId: string;
  /** Nearest teammate retrieves the ball while the taker goes to the spot. */
  fetcherId?: string;
  stage: 'fetch' | 'carry' | 'settle';
  settleT: number;
}

export interface SimMetrics {
  steps: number;
  maxPlayerStep: number;
  maxBallSpeed: number;
  teleports: number;
  possessionChanges: number;
  legalChanges: number;
  changeReasons: Record<string, number>;
  passes: number;
  passesComplete: number;
  passTypes: Record<string, number>;
  shotTypes: Record<string, number>;
  tackles: number;
  tacklesWon: number;
  interceptions: number;
  throwIns: number;
  corners: number;
  gkTouches: number;
  gkDistribution: Record<string, number>;
  crosses: number;
  headers: number;
  fouls: number;
  offsides: number;
  blocks: number;
  passesBySide: Record<Side, number>;
  completeBySide: Record<Side, number>;
  ownedTicksBySide: Record<Side, number>;
  /** REQ-E3/E4/G4 procedural-action counters (acceptance evidence). */
  touches: number;
  cutMoves: number;
  standingTackles: number;
  slideTackles: number;
  gkClaims: number;
  gkPunches: number;
  shields: number;
  firstTouchControls: number;
  spinShots: number;
  injuries: number;
  signatureActions: Record<string, number>;
}

/**
 * One 5-minute momentum window, accumulated live from kickoff (never
 * overwritten: window i covers match minutes [5i, 5i+5), the current
 * window keeps growing until the clock leaves it). `home`/`away` are the
 * total threat each side produced in the window — territory-weighted
 * possession time plus shot/xG and corner signals — and `value` is the
 * signed balance (home positive, away negative) the HUD bars render.
 * `homeTerritory`/`awayTerritory` isolate the non-shot part, which is
 * what `state.momentum` encodes for the HUD's per-minute sampling (the
 * HUD adds shot/xG deltas itself, so encoding those too would double
 * count them).
 */
export interface MomentumWindowDatum {
  start: number;
  home: number;
  away: number;
  homeTerritory: number;
  awayTerritory: number;
  value: number;
}

export interface MatchSim {
  rngState: number;
  time: number; // visual seconds
  clockMin: number; // match minutes (float)
  players: SimPlayer[];
  ball: SimBall;
  restart: SimRestart | null;
  celebrateT: number;
  disputeT?: number;
  pendingKickoffSide: Side | null;
  roleT: number;
  presserId: string | null;
  coverId: string | null;
  lockId: string | null;
  lastOwnerId: string | null;
  lastOwnerSide: Side | null;
  shotCd: Record<Side, number>;
  threat: Record<Side, number>;
  /** 5-minute momentum windows from kickoff; optional for old saves. */
  momentumWindows?: MomentumWindowDatum[];
  metrics: SimMetrics;
  buff: Record<Side, { attack: number; defense: number }>;
  /** Mean outfield technical quality per side (REQ-F6 calibration). */
  quality: Record<Side, number>;
  regainT: number;
  pendingAssist: Record<string, string>;
  modeTime: Record<string, number>;
}

const ATTRS = [
  'finishing', 'longShots', 'passing', 'crossing', 'dribbling', 'firstTouch',
  'tackling', 'marking', 'heading', 'vision', 'decisions', 'composure',
  'offTheBall', 'positioning', 'workRate', 'pace', 'acceleration', 'stamina',
  'strength', 'agility', 'jumping', 'reflexes', 'handling'
] as const;

function rng(sim: MatchSim): number {
  // mulberry32
  sim.rngState = (sim.rngState + 0x6d2b79f5) | 0;
  let z = sim.rngState;
  z = Math.imul(z ^ (z >>> 15), z | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
}
function rand(sim: MatchSim, lo: number, hi: number): number {
  return lo + rng(sim) * (hi - lo);
}
function gauss(sim: MatchSim): number {
  return (rng(sim) + rng(sim) + rng(sim) - 1.5) / 1.5; // ~[-1,1]
}

const dirOf = (side: Side) => (side === 'home' ? 1 : -1);
const goalXOf = (side: Side) => (side === 'home' ? PITCH_W : 0);
const ownGoalXOf = (side: Side) => (side === 'home' ? 0 : PITCH_W);
const dist = (ax: number, ay: number, bx: number, by: number) =>
  Math.hypot(ax - bx, ay - by);
const speedOf = (p: SimPlayer) => Math.hypot(p.vx, p.vy);
function maxSpeed(p: SimPlayer, stamina: number): number {
  const base = (5.9 + p.attrs.pace * 0.24) * (0.82 + 0.18 * clamp(stamina / 100, 0, 1));
  return p.injured ? base * 0.5 : base; // limping until substituted (REQ-G2)
}

export function createMatchSim(
  state: LiveMatchState,
  players: Record<string, Player>,
  seed = 1234567
): MatchSim {
  const mk = (mp: MatchPlayerState, side: Side): SimPlayer => {
    const pl = players[mp.playerId];
    const attrs: Record<string, number> = {};
    for (const k of ATTRS) attrs[k] = pl ? pl.attributes[k] : 10;
    // REQ-G4: leadership/determination feed celebration personality.
    attrs.leadership = pl ? pl.attributes.leadership : 10;
    attrs.determination = pl ? pl.attributes.determination : 10;
    const foot = pl?.preferredFoot ?? 'R';
    return {
      id: mp.playerId,
      side,
      slot: mp.slotIndex,
      role: mp.position,
      anchorX: mp.targetX,
      anchorY: mp.targetY,
      x: mp.x,
      y: mp.y,
      vx: 0,
      vy: 0,
      face: side === 'home' ? 0 : Math.PI,
      attrs,
      decideT: rand0(seed + mp.slotIndex) * 0.6,
      tackleCd: 0,
      touchCd: 0,
      diveT: 0,
      headerCd: 0,
      foot,
      tendency: signatureTendency({
        position: mp.position,
        anchorY: mp.targetY,
        preferredFoot: foot,
        attrs
      }),
      injured: false,
      shieldCd: 0,
      cutCd: 0
    };
  };
  const sim: MatchSim = {
    rngState: seed | 0,
    time: 0,
    clockMin: state.minute,
    players: [
      ...state.homePlayers.map((mp) => mk(mp, 'home')),
      ...state.awayPlayers.map((mp) => mk(mp, 'away'))
    ],
    ball: {
      x: state.ballX, y: state.ballY, z: 0, vx: 0, vy: 0, vz: 0,
      mode: 'owned', ownerId: state.ballCarrierId,
      lastTouchId: state.ballCarrierId,
      lastTouchSide: state.possessionSide,
      kind: null, passType: null, shotType: null,
      fromX: state.ballX, fromY: state.ballY,
      targetX: state.ballX, targetY: state.ballY,
      receiverId: null, shooterId: null, assistId: null,
      xg: 0, flightT: 0, gkReactT: 0, offsideId: null, spin: 0
    },
    restart: null,
    celebrateT: 0,
    disputeT: 0,
    pendingKickoffSide: null,
    roleT: 0,
    presserId: null,
    coverId: null,
    lockId: null,
    lastOwnerId: state.ballCarrierId,
    lastOwnerSide: state.possessionSide,
    shotCd: { home: 2, away: 2 },
    threat: { home: 0, away: 0 },
    momentumWindows: [],
    metrics: {
      steps: 0, maxPlayerStep: 0, maxBallSpeed: 0, teleports: 0,
      possessionChanges: 0, legalChanges: 0, changeReasons: {},
      passes: 0, passesComplete: 0, passTypes: {}, shotTypes: {},
      tackles: 0, tacklesWon: 0, interceptions: 0, throwIns: 0, corners: 0,
      gkTouches: 0, gkDistribution: {}, crosses: 0, headers: 0, fouls: 0,
      offsides: 0, blocks: 0,
      passesBySide: { home: 0, away: 0 }, completeBySide: { home: 0, away: 0 },
      ownedTicksBySide: { home: 0, away: 0 },
      touches: 0, cutMoves: 0, standingTackles: 0, slideTackles: 0,
      gkClaims: 0, gkPunches: 0, shields: 0, firstTouchControls: 0,
      spinShots: 0, injuries: 0, signatureActions: {}
    },
    buff: { home: { attack: 0, defense: 0 }, away: { attack: 0, defense: 0 } },
    quality: { home: 11, away: 11 },
    regainT: -99,
    pendingAssist: {},
    modeTime: {}
  };
  for (const side of ['home', 'away'] as Side[]) {
    const outfield = sim.players.filter((p) => p.side === side && p.role !== 'GK');
    sim.quality[side] =
      outfield.reduce(
        (sum, p) =>
          sum +
          (p.attrs.passing + p.attrs.vision + p.attrs.decisions +
            p.attrs.firstTouch + p.attrs.dribbling) / 5,
        0
      ) / Math.max(1, outfield.length);
  }
  return sim;
}
function rand0(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

/** Refresh entity identity after substitutions / lineup sync, keeping bodies. */
export function syncSimPlayers(
  sim: MatchSim,
  state: LiveMatchState,
  players: Record<string, Player>
): void {
  const all = [
    ...state.homePlayers.map((mp) => ({ mp, side: 'home' as Side })),
    ...state.awayPlayers.map((mp) => ({ mp, side: 'away' as Side }))
  ];
  for (const { mp, side } of all) {
    let sp = sim.players.find((p) => p.side === side && p.slot === mp.slotIndex);
    if (!sp) {
      sp = createMatchSim(state, players).players.find(
        (p) => p.side === side && p.slot === mp.slotIndex
      )!;
      sim.players.push(sp);
    }
    if (sp.id !== mp.playerId) {
      if (sim.ball.ownerId === sp.id) sim.ball.ownerId = mp.playerId;
      if (sim.lastOwnerId === sp.id) sim.lastOwnerId = mp.playerId;
      sp.id = mp.playerId;
      sp.role = mp.position;
      const pl = players[mp.playerId];
      for (const k of ATTRS) sp.attrs[k] = pl ? pl.attributes[k] : 10;
      sp.attrs.leadership = pl ? pl.attributes.leadership : 10;
      sp.attrs.determination = pl ? pl.attributes.determination : 10;
      sp.foot = pl?.preferredFoot ?? 'R';
      sp.tendency = signatureTendency({
        position: mp.position,
        anchorY: mp.targetY,
        preferredFoot: sp.foot,
        attrs: sp.attrs
      });
      sp.injured = false;
      sp.x = mp.x;
      sp.y = mp.y;
    }
    sp.anchorX = mp.targetX;
    sp.anchorY = mp.targetY;
  }
}

interface Ctx {
  state: LiveMatchState;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  sim: MatchSim;
}

function mpOf(ctx: Ctx, sp: SimPlayer): MatchPlayerState | undefined {
  const team = sp.side === 'home' ? ctx.state.homePlayers : ctx.state.awayPlayers;
  return team.find((m) => m.slotIndex === sp.slot);
}
function clubOf(ctx: Ctx, side: Side): Club {
  return ctx.clubs[side === 'home' ? ctx.state.homeClubId : ctx.state.awayClubId];
}
function nameOf(ctx: Ctx, sp: SimPlayer): string {
  const pl = ctx.players[sp.id];
  return pl ? displayPlayerName(pl) : mpOf(ctx, sp)?.name ?? sp.id;
}
function addEvent(ctx: Ctx, e: Omit<MatchEvent, 'id' | 'minute'>) {
  const minute = Math.floor(ctx.sim.clockMin);
  const clause = commentaryContextClause(ctx.state, { ...e, minute });
  ctx.state.events.unshift({
    id: uid('evt'),
    minute,
    ...e,
    text: clause ? `${e.text} ${clause}` : e.text
  });
  if (ctx.state.events.length > 160) ctx.state.events.length = 160;
}
function byId(sim: MatchSim, id: string | null): SimPlayer | undefined {
  return id ? sim.players.find((p) => p.id === id) : undefined;
}

/** REQ-G2/G4/E3: stage a performance cue for the 2D/3D renderers. */
function setCue(
  ctx: Ctx,
  kind: NonNullable<LiveMatchState['matchCue']>['kind'],
  sp: SimPlayer | undefined,
  style?: string
) {
  // Only fire the dispute hold counter on real sim-time (never wall-clock Date.now()!).
  if (kind === 'dispute') {
    ctx.sim.disputeT = 2.0;
  }
  ctx.state.matchCue = {
    kind,
    clubId: sp ? clubOf(ctx, sp.side).id : undefined,
    playerId: sp?.id,
    style,
    x: sp ? sp.x : ctx.sim.ball.x,
    y: sp ? sp.y : ctx.sim.ball.y,
    minute: Math.floor(ctx.sim.clockMin),
    startedAt: Date.now()
  };
}

/** REQ-G2: pre-match weather actually touches the ball physics. */
function wetFactor(ctx: Ctx): number {
  const w = ctx.state.matchday?.weatherKind;
  return w === 'heavy_rain' ? 1 : w === 'light_rain' ? 0.55 : 0;
}
function windDrift(ctx: Ctx): number {
  const md = ctx.state.matchday;
  if (!md || md.weatherKind !== 'windy') return 0;
  return (md.windKph - 20) * 0.012; // lateral accel on lofted balls
}
/** REQ-G2: the named referee's strictness shifts card thresholds. */
function cardShift(ctx: Ctx): number {
  const s = ctx.state.matchday?.refereeStrictness;
  return s === 'strict' ? -0.07 : s === 'lenient' ? 0.07 : 0;
}
function active(ctx: Ctx, sp: SimPlayer): boolean {
  const mp = mpOf(ctx, sp);
  return !!mp && !mp.redCard && !mp.subbedOut;
}
function teamOf(sim: MatchSim, side: Side): SimPlayer[] {
  return sim.players.filter((p) => p.side === side);
}
function recordChange(sim: MatchSim, side: Side, reason: string) {
  if (sim.lastOwnerSide && sim.lastOwnerSide !== side) {
    sim.metrics.possessionChanges += 1;
    sim.metrics.legalChanges += 1;
    sim.metrics.changeReasons[reason] = (sim.metrics.changeReasons[reason] ?? 0) + 1;
  }
  sim.lastOwnerSide = side;
}
function gainPossession(ctx: Ctx, sp: SimPlayer, reason: string) {
  const { sim } = ctx;
  recordChange(sim, sp.side, reason);
  sim.ball.mode = 'owned';
  sim.ball.ownerId = sp.id;
  sim.ball.lastTouchId = sp.id;
  sim.ball.lastTouchSide = sp.side;
  sim.ball.vx = sp.vx;
  sim.ball.vy = sp.vy;
  sim.ball.vz = 0;
  sim.ball.kind = null;
  sim.ball.receiverId = null;
  sim.lastOwnerId = sp.id;
  ctx.state.possessionSide = sp.side;
  sp.touchCd = Math.min(sp.touchCd, 0.12); // first dribble touch comes quickly
  // A beat to control and look up before the next decision, so dribbling
  // touches actually happen between receptions (REQ-E4).
  sp.decideT = Math.min(sp.decideT, rand(sim, 0.25, 0.45));
  if (atkCoord(sp.side, sp.x) > 80) sp.decideT = Math.min(sp.decideT, rand(sim, 0.05, 0.16));
  if (sp.role === 'GK') sim.metrics.gkTouches += 1;
}

// ---------------------------------------------------------------- movement
function steer(
  ctx: Ctx,
  sp: SimPlayer,
  tx: number,
  ty: number,
  urgency: number, // 0..1 fraction of max speed
  dt: number
) {
  const mp = mpOf(ctx, sp);
  const stamina = mp?.stamina ?? 85;
  const dx = tx - sp.x;
  const dy = ty - sp.y;
  const d = Math.hypot(dx, dy);
  const vmax = maxSpeed(sp, stamina) * clamp(urgency, 0.08, 1.3);
  // arrive: slow down inside braking distance
  const desired = d < 0.05 ? 0 : Math.min(vmax, Math.max(0.6, d * 1.6));
  const dvx = (d > 0.05 ? (dx / d) * desired : 0) - sp.vx;
  const dvy = (d > 0.05 ? (dy / d) * desired : 0) - sp.vy;
  const accel = 3.2 + sp.attrs.acceleration * 0.42; // m/s^2
  const dv = Math.hypot(dvx, dvy);
  const maxDv = accel * dt;
  const s = dv > maxDv ? maxDv / dv : 1;
  sp.vx += dvx * s;
  sp.vy += dvy * s;
  const spd = speedOf(sp);
  const cap = maxSpeed(sp, stamina) * (urgency > 1.05 ? 1.28 : 1.02);
  if (spd > cap) {
    sp.vx *= cap / spd;
    sp.vy *= cap / spd;
  }
  if (spd > 0.4) {
    const targetFace = Math.atan2(sp.vy, sp.vx);
    let diff = targetFace - sp.face;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const turnRate = 2.2 + sp.attrs.agility * 0.35; // rad/s
    sp.face += clamp(diff, -turnRate * dt, turnRate * dt);
  }
}

function shapeTarget(ctx: Ctx, sp: SimPlayer): Vec {
  const { sim } = ctx;
  const club = clubOf(ctx, sp.side);
  const tac = club.tactics;
  const dir = dirOf(sp.side);
  const ball = sim.ball;
  const hasBall = sim.lastOwnerSide === sp.side && ball.mode !== 'dead';
  // team block shifts with the ball
  const ballProg = dir === 1 ? ball.x / PITCH_W : 1 - ball.x / PITCH_W; // 0 own goal .. 1 opp goal
  let shift = (ballProg - 0.5) * (hasBall ? 34 : 20);
  const lineAdj =
    tac.defensiveLine === 'high' ? 7 : tac.defensiveLine === 'deep' ? -8 : 0;
  const mentalityAdj =
    tac.mentality === 'attacking' || tac.mentality === 'gegenpress'
      ? 5
      : tac.mentality === 'defensive'
        ? -6
        : 0;
  if (!hasBall) shift += lineAdj + mentalityAdj * 1.1;
  else shift += mentalityAdj;
  // low block: compact deep shape, counter outlet stays high
  const lowBlock = !hasBall && tac.defensiveLine === 'deep' && tac.pressing === 'low';
  if (lowBlock) shift -= 4;
  let x = sp.anchorX + dir * shift;
  // width: wide players hug touchline in possession
  const widthAdj = tac.width === 'wide' ? 1.14 : tac.width === 'narrow' ? 0.84 : 1;
  let y = 34 + (sp.anchorY - 34) * widthAdj;
  y += (ball.y - 34) * (hasBall ? 0.16 : 0.3); // block slides toward ball side
  if (sp.role === 'GK') {
    const gx = ownGoalXOf(sp.side);
    const out = tac.defensiveLine === 'high' ? 9 : tac.defensiveLine === 'deep' ? 3.5 : 6;
    const sweep = hasBall ? 0 : clamp((ballProg - 0.55) * 14, 0, out);
    x = gx + dir * (2.2 + sweep + (hasBall ? 4 : 0));
    y = 34 + (ball.y - 34) * 0.42;
    return { x: clamp(x, 1, 99), y: clamp(y, 24, 44) };
  }
  if (!hasBall && sp.role === 'FWD' && (tac.mentality === 'attacking' || tac.mentality === 'gegenpress')) {
    x += dir * 7;
  }
  if (lowBlock && sp.role === 'FWD' && sp.slot >= 9) {
    // counter-attack outlet
    x = sp.anchorX + dir * 6;
  }
  // forwards run in behind when carrier faces forward in midfield
  if (hasBall && sp.role === 'FWD' && ball.mode === 'owned') {
    const carrier = byId(sim, ball.ownerId);
    if (carrier && carrier.id !== sp.id && ballProg > 0.42 && ballProg < 0.82) {
      // Poachers live on the shoulder of the last defender (REQ-G4).
      const run =
        clamp((sp.attrs.offTheBall - 8) * 1.1, 0, 11) +
        (sp.tendency === 'poacher' ? 2 : 0);
      x += dir * run;
      y += (sp.anchorY < 34 ? -1 : 1) * 2;
    }
  }
  if (sp.role === 'FWD') {
    const line = offsideLine(sim, sp.side) - 1.2;
    if (atkCoord(sp.side, x) > line && line > 52) {
      x = sp.side === 'home' ? line : PITCH_W - line;
    }
  }
  return { x: clamp(x, 2, 98), y: clamp(y, 2.5, 65.5) };
}

// ---------------------------------------------------------------- decisions
function laneRisk(sim: MatchSim, from: Vec, to: Vec, side: Side): number {
  let risk = 0;
  for (const opp of teamOf(sim, side === 'home' ? 'away' : 'home')) {
    if (opp.role === 'GK') continue;
    // distance from opponent to segment
    const abx = to.x - from.x;
    const aby = to.y - from.y;
    const len2 = abx * abx + aby * aby || 1;
    const tt = clamp(((opp.x - from.x) * abx + (opp.y - from.y) * aby) / len2, 0, 1);
    const px = from.x + abx * tt;
    const py = from.y + aby * tt;
    const d = dist(opp.x, opp.y, px, py);
    const along = tt * Math.sqrt(len2);
    if (d < 3.2 && along > 2) risk += (3.2 - d) * 0.55;
  }
  return risk;
}
function nearestOppDist(sim: MatchSim, sp: SimPlayer): number {
  let best = 99;
  for (const opp of teamOf(sim, sp.side === 'home' ? 'away' : 'home')) {
    best = Math.min(best, dist(sp.x, sp.y, opp.x, opp.y));
  }
  return best;
}
function offsideLine(sim: MatchSim, atkSide: Side): number {
  const defs = teamOf(sim, atkSide === 'home' ? 'away' : 'home')
    .filter((p) => p.role !== 'GK')
    .map((p) => (atkSide === 'home' ? p.x : PITCH_W - p.x))
    .sort((a, b) => b - a);
  return defs[1] ?? 50; // second-last defender, in attacking coordinates
}
const atkCoord = (side: Side, x: number) => (side === 'home' ? x : PITCH_W - x);

/**
 * Quality edge of `side` over its opponent, clamped. The raw gap between
 * an elite side and a lower-division one is ~6.5 attribute points; feeding
 * that unclamped into a dozen stacked probability terms (hold time, pass
 * error, tackle win, press line, interception radius, first touch...)
 * multiplied into 91-9 possession and 1-27 fouls. Every quality term in
 * this file goes through this clamp so the edge stays an edge, not a
 * different sport.
 */
const qEdge = (sim: MatchSim, side: Side): number =>
  clamp(sim.quality[side] - sim.quality[side === 'home' ? 'away' : 'home'], -1.9, 1.9);

/**
 * A side's share of possession time so far (0.5 until enough of the
 * match has been played to judge). Used as game-state feedback: a side
 * monopolising the ball plays quicker and more vertically while the
 * starved side presses higher — the self-balancing that keeps real
 * possession shares out of the high 80s even in mismatches.
 */
function possessionShare(ctx: Ctx, side: Side): number {
  const { homePossessionTicks: h, awayPossessionTicks: a } = ctx.state;
  if (h + a < 250) return 0.5;
  return (side === 'home' ? h : a) / (h + a);
}

export const MOMENTUM_WINDOW_MIN = 5;

/** The window covering `clockMin`, creating windows from kickoff as needed. */
function momentumWindowAt(sim: MatchSim, clockMin: number): MomentumWindowDatum {
  const windows = (sim.momentumWindows ??= []);
  const idx = Math.max(0, Math.floor(clockMin / MOMENTUM_WINDOW_MIN));
  while (windows.length <= idx) {
    windows.push({
      start: windows.length * MOMENTUM_WINDOW_MIN,
      home: 0,
      away: 0,
      homeTerritory: 0,
      awayTerritory: 0,
      value: 0
    });
  }
  return windows[idx];
}

/**
 * Accumulate threat into the current 5-minute window. `territory` marks
 * the possession/territory signal (as opposed to shots/corners) so the
 * HUD-facing momentum scalar can encode it without double counting the
 * shot deltas the HUD derives itself.
 */
function addMomentum(sim: MatchSim, side: Side, amount: number, territory = false): void {
  const w = momentumWindowAt(sim, sim.clockMin);
  w[side] += amount;
  if (territory) {
    if (side === 'home') w.homeTerritory += amount;
    else w.awayTerritory += amount;
  }
  w.value = w.home - w.away;
}

/** All momentum windows accumulated so far, kickoff window first. */
export function momentumWindowsOf(sim: MatchSim): MomentumWindowDatum[] {
  momentumWindowAt(sim, sim.clockMin);
  return sim.momentumWindows ?? [];
}

function xgFor(sp: SimPlayer, side: Side): number {
  const gx = goalXOf(side);
  const d = dist(sp.x, sp.y, gx, 34);
  const angle = Math.abs(
    Math.atan2(GOAL_Y1 - sp.y, Math.abs(gx - sp.x)) -
      Math.atan2(GOAL_Y0 - sp.y, Math.abs(gx - sp.x))
  );
  const base = 1 / (1 + Math.exp(-(-1.82 + angle * 4.2 - d * 0.07)));
  return clamp(base, 0.01, 0.85);
}

function kickBall(
  ctx: Ctx,
  sp: SimPlayer,
  tx: number,
  ty: number,
  speed: number,
  vz: number,
  kind: NonNullable<SimBall['kind']>,
  opts: Partial<SimBall> = {}
) {
  const { sim } = ctx;
  const b = sim.ball;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.vz = vz;
  b.mode = 'flight';
  b.ownerId = null;
  b.kind = kind;
  b.fromX = b.x;
  b.fromY = b.y;
  b.targetX = tx;
  b.targetY = ty;
  b.flightT = 0;
  b.lastTouchId = sp.id;
  b.lastTouchSide = sp.side;
  b.receiverId = opts.receiverId ?? null;
  b.shooterId = opts.shooterId ?? null;
  b.assistId = opts.assistId ?? null;
  b.passType = opts.passType ?? null;
  b.shotType = opts.shotType ?? null;
  b.xg = opts.xg ?? 0;
  b.offsideId = opts.offsideId ?? null;
  b.spin = opts.spin ?? 0;
  b.gkReactT = rand(sim, 0.06, 0.16);
  ctx.state.ballFlight = {
    fromX: b.fromX,
    fromY: b.fromY,
    toX: tx,
    toY: ty,
    recipientId: opts.receiverId ?? sp.id,
    isLofted: vz > 1.5,
    progress: 0,
    durationTicks: Math.max(1, Math.round(d / Math.max(4, speed) / SIM_DT))
  };
  ctx.state.ballCarrierId = null;
}

function doPass(ctx: Ctx, sp: SimPlayer, mate: SimPlayer, type: string) {
  const { sim } = ctx;
  const dir = dirOf(sp.side);
  const d = dist(sp.x, sp.y, mate.x, mate.y);
  const pressure = clamp(1 - nearestOppDist(sim, sp) / 6, 0, 1);
  const acc = (20 - sp.attrs.passing) * 0.03 + pressure * 0.4 -
    qEdge(sim, sp.side) * 0.07;
  let lead = clamp(d / 16, 0.2, 1.1);
  if (type === 'through') lead *= 1.7;
  let tx = mate.x + mate.vx * lead + dir * (type === 'through' ? 4.5 : 0);
  let ty = mate.y + mate.vy * lead;
  tx += gauss(sim) * acc * d * 0.13;
  ty += gauss(sim) * acc * d * 0.13;
  tx = clamp(tx, 1, 99);
  ty = clamp(ty, 1, 67);
  const realDist = dist(sim.ball.x, sim.ball.y, tx, ty);
  let speed: number;
  let vz = 0;
  if (type === 'long' || type === 'switch' || type === 'chip') {
    const flightT = clamp(realDist / 20, 0.6, 2);
    speed = realDist / flightT;
    vz = 4.9 * flightT * (type === 'chip' ? 1.25 : 1);
  } else if (type === 'through') {
    speed = clamp(15 + realDist * 0.5, 16, 26);
  } else {
    speed = clamp(14 + realDist * 0.55, 15, 25);
  }
  // offside check at moment of pass
  let offsideId: string | null = null;
  const mateAtk = atkCoord(sp.side, mate.x);
  if (mateAtk > 50 && mateAtk > offsideLine(sim, sp.side) + 0.4 && type !== 'short') {
    offsideId = mate.id;
  }
  sim.metrics.passes += 1;
  sim.metrics.passesBySide[sp.side] = (sim.metrics.passesBySide[sp.side] ?? 0) + 1;
  sim.metrics.passTypes[type] = (sim.metrics.passTypes[type] ?? 0) + 1;
  kickBall(ctx, sp, tx, ty, speed, vz, 'pass', {
    receiverId: mate.id,
    passType: type,
    assistId: sp.id,
    offsideId
  });
}

function doShoot(ctx: Ctx, sp: SimPlayer, type: string) {
  const { sim, state } = ctx;
  const gx = goalXOf(sp.side);
  const d = dist(sp.x, sp.y, gx, 34);
  const pressure = clamp(1 - nearestOppDist(sim, sp) / 5, 0, 1);
  const skill = type === 'long' ? sp.attrs.longShots : sp.attrs.finishing;
  const err = ((20 - skill) * 0.24 + pressure * 1.6 + d * 0.075) *
    (1 - sim.buff[sp.side].attack);
  let ty: number;
  let tz: number;
  let speed: number;
  let vz: number;
  const nearPost = sp.y < 34 ? GOAL_Y0 + 1.15 : GOAL_Y1 - 1.15;
  const farPost = sp.y < 34 ? GOAL_Y1 - 1.15 : GOAL_Y0 + 1.15;
  switch (type) {
    case 'far_corner':
      ty = farPost; tz = rand(sim, 0.4, 1.6); speed = rand(sim, 23, 28); break;
    case 'near_post':
      ty = nearPost; tz = rand(sim, 0.3, 1.2); speed = rand(sim, 21, 27); break;
    case 'chip': {
      ty = 34 + gauss(sim) * 1.6; tz = 1.9; speed = clamp(d * 0.85, 9, 15); break;
    }
    case 'power':
      ty = 34 + gauss(sim) * 2.4; tz = rand(sim, 0.4, 1.9); speed = rand(sim, 29, 34); break;
    case 'long':
      ty = (rng(sim) < 0.5 ? farPost : nearPost) + gauss(sim) * 1.2;
      tz = rand(sim, 0.5, 2.0); speed = rand(sim, 27, 33); break;
    default: // placed
      ty = (rng(sim) < 0.65 ? farPost : nearPost); tz = rand(sim, 0.3, 1.4);
      speed = rand(sim, 22, 27);
  }
  ty += gauss(sim) * err * 2.5;
  tz = clamp(tz + gauss(sim) * err * 0.62, 0, 4.5);
  const flightT = Math.max(0.18, Math.abs(gx - sim.ball.x) / speed);
  vz = (tz - sim.ball.z + 4.9 * flightT * flightT) / flightT;
  if (type === 'chip') vz = Math.max(vz, 4.6);
  const xg = xgFor(sp, sp.side);
  const mp = mpOf(ctx, sp);
  if (mp) {
    mp.shots += 1;
    mp.xg += xg;
  }
  if (sp.side === 'home') {
    state.homeShots += 1;
    state.homeXG += xg;
    if (xg > 0.32) state.homeBigChances = (state.homeBigChances ?? 0) + 1;
  } else {
    state.awayShots += 1;
    state.awayXG += xg;
    if (xg > 0.32) state.awayBigChances = (state.awayBigChances ?? 0) + 1;
  }
  recordShot(ctx, sp.side, sp.id, xg);
  sim.threat[sp.side] += xg * 2.2;
  sim.shotCd[sp.side] = rand(sim, 0.3, 0.65);
  sim.metrics.shotTypes[type] = (sim.metrics.shotTypes[type] ?? 0) + 1;
  // REQ-E4: placed / far-corner finishes curl (Magnus sidespin bending
  // the ball back toward the far post); power shots stay straight.
  let spin = 0;
  if (type === 'far_corner' || type === 'placed') {
    const bendTowardCentre = sp.y < 34 ? 1 : -1;
    spin = bendTowardCentre * (0.55 + sp.attrs.finishing * 0.028) * dirOf(sp.side);
    sim.metrics.spinShots += 1;
  }
  if (sp.tendency === 'cut_inside' && (type === 'far_corner' || type === 'placed')) {
    sim.metrics.signatureActions.cut_inside =
      (sim.metrics.signatureActions.cut_inside ?? 0) + 1;
  }
  kickBall(ctx, sp, gx + dirOf(sp.side) * 1.5, ty, speed, vz, 'shot', {
    shooterId: sp.id,
    shotType: type,
    xg,
    spin,
    assistId: sim.pendingAssist[sp.id] ?? null
  });
  sim.ball.gkReactT = rand(sim, 0.02, 0.09);
  delete sim.pendingAssist[sp.id];
}

function recordShot(ctx: Ctx, side: Side, playerId: string, xg: number) {
  const log = (ctx.state.shotLog ??= []);
  log.push({ minute: Math.round(ctx.sim.clockMin * 100) / 100, side, playerId, xg });
  // Shot/xG threat into the current momentum window (half the HUD's own
  // shot weight: the HUD adds its delta on top of the sampled momentum).
  addMomentum(ctx.sim, side, 0.15 + xg * 1.1);
}

function doCross(ctx: Ctx, sp: SimPlayer) {
  const { sim } = ctx;
  const gx = goalXOf(sp.side);
  const tx = gx - dirOf(sp.side) * rand(sim, 6, 13);
  const ty = 34 + gauss(sim) * 6;
  const d = dist(sim.ball.x, sim.ball.y, tx, ty);
  const flightT = clamp(d / 14, 0.9, 2);
  sim.metrics.crosses += 1;
  sim.metrics.passTypes.cross = (sim.metrics.passTypes.cross ?? 0) + 1;
  // Inswinging cross: sidespin bends the delivery toward goal.
  const inswing = (sp.y < 34 ? 1 : -1) * 0.55 * dirOf(sp.side);
  kickBall(ctx, sp, tx, ty, d / flightT, 4.9 * flightT * 1.05, 'cross', {
    passType: 'cross',
    spin: inswing,
    assistId: sp.id
  });
}

function carrierDecision(ctx: Ctx, sp: SimPlayer) {
  const { sim } = ctx;
  const club = clubOf(ctx, sp.side);
  const tac = club.tactics;
  const dir = dirOf(sp.side);
  const prog = atkCoord(sp.side, sp.x); // 0..100 toward goal
  const pressure = clamp(1 - nearestOppDist(sim, sp) / 5.5, 0, 1);
  const tempoFactor = tac.tempo === 'fast' ? 0.72 : tac.tempo === 'slow' ? 1.3 : 1;
  sp.decideT =
    rand(sim, 0.15, 0.3) * tempoFactor * (1 - pressure * 0.45) *
    clamp(1 + qEdge(sim, sp.side) * 0.07, 0.87, 1.14) *
    // Game-state feedback (see possessionShare): monopolising sides
    // release the ball quicker, starved sides dwell and build.
    clamp(1 - (possessionShare(ctx, sp.side) - 0.5) * 0.8, 0.74, 1.26);

  if (sp.role === 'GK') return gkDistribution(ctx, sp);

  // Clearance ONLY under genuine danger inside own box / defensive third (not mild midfield pressure!)
  if (
    prog < 24 &&
    pressure > 0.6 &&
    rng(sim) < 0.58 - sp.attrs.decisions * 0.018 + Math.max(0, -qEdge(sim, sp.side)) * 0.08
  ) {
    const tx = clamp(sp.x + dir * rand(sim, 22, 36), 4, 96);
    const ty = clamp(sp.y + (sp.y < 34 ? -1 : 1) * rand(sim, 8, 22), 3, 65);
    const d = dist(sim.ball.x, sim.ball.y, tx, ty);
    const flightT = clamp(d / 20, 0.75, 1.85);
    kickBall(ctx, sp, tx, ty, d / flightT, 4.9 * flightT * 0.92, 'clearance', {
      passType: 'clearance'
    });
    return;
  }

  const distGoal = dist(sp.x, sp.y, goalXOf(sp.side), 34);
  const xg = xgFor(sp, sp.side);
  const inBox = prog >= 83.5 && Math.abs(sp.y - 34) <= 20.1;
  const tightWideAngle = prog > 84 && Math.abs(sp.y - 34) > 20;

  if (
    prog > 76 &&
    Math.abs(sp.y - 34) > 16 &&
    rng(sim) < 0.24 + sp.attrs.crossing * 0.008 - Math.max(0, qEdge(sim, sp.side)) * 0.05
  ) {
    return doCross(ctx, sp);
  }

  // Shoot decision — STRICT real-football zones:
  // - Own half (prog < 50): NEVER shoot
  // - Beyond 29m (31m for long_shot specialists): NEVER shoot
  // - Extreme tight wide angle near goal line: cross/cutback instead
  const maxShotDist = sp.tendency === 'long_shot' ? 31 : 29;
  const canShootZone =
    prog >= 50 &&
    distGoal <= maxShotDist &&
    !tightWideAngle &&
    (inBox || Math.abs(sp.y - 34) <= 18);
  if (canShootZone && sim.shotCd[sp.side] <= 0) {
    const qDiff = qEdge(sim, sp.side);
    const signatureShoot =
      sp.tendency === 'cut_inside' && prog > 70 && Math.abs(sp.y - 34) > 5 && Math.abs(sp.y - 34) < 19
        ? 0.35
        : sp.tendency === 'long_shot' && distGoal > 16.5 && distGoal <= 28
          ? 0.45
          : sp.tendency === 'poacher' && inBox
            ? 0.55
            : 0;
    const isLongRange = !inBox && distGoal > 16.5;
    const shootUtility =
      xg * 4.2 +
      signatureShoot +
      (inBox ? 1.35 : 0.4 - (distGoal - 16.5) * 0.08) -
      pressure * (isLongRange ? 0.5 : 0.14) +
      (isLongRange ? (sp.attrs.longShots - 11) * 0.06 : (sp.attrs.finishing - 11) * 0.04) -
      Math.max(0, qDiff) * (isLongRange ? 0.08 : 0.02) +
      sim.buff[sp.side].attack * 0.9;
  const threshold = inBox ? rand(sim, -2.0, -1.0) : rand(sim, -0.85, -0.05);
    if ((!isLongRange || pressure < 0.85) && shootUtility > threshold) {
      const gk = teamOf(sim, sp.side === 'home' ? 'away' : 'home').find((p) => p.role === 'GK');
      const gkOut = gk ? Math.abs(gk.x - goalXOf(sp.side)) : 3;
      let type = 'placed';
      if (isLongRange) {
        type = 'long';
      } else if (
        gkOut >= 7.5 &&
        distGoal <= 17.5 &&
        Math.abs(sp.y - 34) <= 10 &&
        rng(sim) < 0.35
      ) {
        // Chip/lob ONLY in a true 1v1 inside/edge of box against a rushing keeper!
        type = 'chip';
      } else if (sp.tendency === 'cut_inside' && Math.abs(sp.y - 34) > 5) {
        type = 'far_corner';
      } else if (Math.abs(sp.y - 34) > 12) {
        type = rng(sim) < 0.62 ? 'far_corner' : 'near_post';
      } else if (rng(sim) < 0.28) {
        type = 'power';
      } else if (rng(sim) < 0.52) {
        type = 'far_corner';
      }
      return doShoot(ctx, sp, type);
    }
  }

  // Pass options by utility: prioritise crisp ground build-up (short/medium),
  // progressive forward play into the opponent half, and rare switches/long balls.
  const mates = teamOf(sim, sp.side).filter(
    (m) => m.id !== sp.id && m.role !== 'GK' && active(ctx, m)
  );
  let best: { mate: SimPlayer; score: number; type: string } | null = null;
  for (const mate of mates) {
    const d = dist(sp.x, sp.y, mate.x, mate.y);
    if (d < 3.5 || d > 36) continue;
    const mateProg = atkCoord(sp.side, mate.x);
    const progress = (mateProg - prog) / 28;
    const space = clamp(nearestOppDist(sim, mate) / 9, 0, 1.4);
    const risk = laneRisk(sim, sp, mate, sp.side);
    const styleFit =
      tac.passing === 'short'
        ? -Math.max(0, d - 15) * 0.14
        : tac.passing === 'direct'
          ? progress * 0.38 - Math.max(0, d - 28) * 0.06
          : -Math.max(0, d - 22) * 0.08;
    const counterBoost = sim.time - sim.regainT < 4 && progress > 0.1 ? 0.55 : 0;
    const cutback =
      prog > 80 && Math.abs(sp.y - 34) > 11 && Math.abs(mate.y - 34) < 13 && mateProg > 74
        ? 2.2
        : 0;
    // Reward crisp final-third entry passes into the penalty box!
    const boxEntry =
      prog >= 58 && prog < 84 && mateProg >= 83.5 && Math.abs(mate.y - 34) <= 20 && risk < 0.85
        ? 0.95
        : 0;
    const signaturePass =
      sp.tendency === 'playmaker' && progress > 0.2 && mate.role === 'FWD' && d <= 28
        ? 0.5
        : sp.tendency === 'target_man' && progress < 0 && mate.role === 'MID' && d <= 18
          ? 0.35
          : 0;
    // Own-half & midfield build-up: always prefer advancing into the opponent's half
    // rather than aimless sideways/backward circulation! Recycle back only under pressure/block.
    const forwardWeight = prog < 60 ? 1.85 : 1.35;
    const backPenalty =
      progress < -0.1 && pressure < 0.55 && risk < 0.55
        ? -0.45 * (prog < 45 ? 1.4 : 0.8)
        : 0;
    // Realistic penalty for long passes (>24m) so long switches stay rare (~8-14%).
    const longPenalty = d > 24 ? (d - 24) * (tac.passing === 'direct' ? 0.06 : 0.14) : 0;
    const score =
      signaturePass +
      cutback +
      boxEntry +
      progress * forwardWeight +
      backPenalty +
      space * 0.6 -
      risk * 0.95 -
      d * 0.042 -
      longPenalty +
      styleFit +
      counterBoost +
      (sp.attrs.vision - 11) * 0.02 +
      gauss(sim) * clamp(0.72 - sp.attrs.vision * 0.03, 0.22, 0.72);

    const lateral = Math.abs(mate.y - sp.y);
    let type = 'short';
    if (d >= 26 && lateral >= 22 && risk < 0.75) {
      type = 'switch';
    } else if (d >= 26 && progress > 0.45 && risk < 0.7) {
      type = 'long';
    } else if (
      prog > 38 &&
      progress > 0.25 &&
      (mate.role === 'FWD' || mate.role === 'MID') &&
      space > 0.3 &&
      d >= 10 &&
      d <= 28
    ) {
      type = 'through';
    } else if (risk > 1.25 && prog > 48 && d >= 10 && d <= 22 && rng(sim) < 0.12) {
      type = 'chip';
    } else if (lateral > 14 && Math.abs(mateProg - prog) < 8) {
      type = 'lateral';
    }
    if (!best || score > best.score) best = { mate, score, type };
  }
  const dribbleUtility =
    -0.5 + (sp.attrs.dribbling - 11) * 0.045 - pressure * 0.55 +
    (prog > 72 ? 0.5 : prog > 52 ? 0.28 : 0) +
    (sp.tendency === 'speedster' || sp.tendency === 'cut_inside' ? 0.3 : 0);
  if (best && (best.score > dribbleUtility || pressure > 0.55 || rng(sim) < 0.6)) {
    return doPass(ctx, sp, best.mate, best.type);
  }
  // Raise slightly so inside-the-box strikers get crisp first-time shots before defenders close down
  if (prog >= 83.5 && Math.abs(sp.y - 34) <= 20.1) {
    sp.decideT = rand(sim, 0.08, 0.2) * tempoFactor;
  } else {
    sp.decideT = rand(sim, 0.18, 0.34) * tempoFactor;
  }
}

function gkDistribution(ctx: Ctx, sp: SimPlayer) {
  const { sim } = ctx;
  sp.decideT = rand(sim, 0.4, 0.75);
  const mates = teamOf(sim, sp.side).filter((m) => m.role !== 'GK' && active(ctx, m));
  const defStyle = clubOf(ctx, sp.side).tactics.passing;
  const oppMentality = clubOf(ctx, sp.side === 'home' ? 'away' : 'home').tactics.mentality;
  const gkQd = qEdge(sim, sp.side);
  const pressured =
    nearestOppDist(sim, sp) <
    (oppMentality === 'attacking' || oppMentality === 'gegenpress' ? 14 : 11) - gkQd * 1.5;
  const roll = rng(sim);
  let target: SimPlayer | undefined;
  let kind = 'short';

  const shortChance =
    defStyle === 'short' ? 0.68 : defStyle === 'direct' ? 0.34 : 0.52;
  if (!pressured && roll < shortChance) {
    // Ground pass to the most open defender in our defensive third
    const defs = mates.filter((m) => m.role === 'DEF' && atkCoord(sp.side, m.x) < 42);
    target = defs.sort((a, b) => nearestOppDist(sim, b) - nearestOppDist(sim, a))[0] ?? mates[0];
    kind = 'short';
  } else if (roll < Math.min(0.9, shortChance + 0.34)) {
    // Controlled throw to a wide fullback / deep midfielder
    const wide = mates.filter((m) => Math.abs(m.y - 34) > 12 && atkCoord(sp.side, m.x) < 52);
    target = wide[Math.floor(rng(sim) * wide.length)] ?? mates[0];
    kind = 'throw';
  } else {
    // Controlled kick toward midfield (never lobbing straight toward opponent's goal!)
    const mids = mates.filter(
      (m) => (m.role === 'MID' || m.role === 'FWD') && atkCoord(sp.side, m.x) >= 35 && atkCoord(sp.side, m.x) <= 64
    );
    target = mids[Math.floor(rng(sim) * mids.length)] ?? mates.find((m) => m.role === 'MID') ?? mates[0];
    kind = 'long';
  }
  if (!target) return;
  sim.metrics.gkDistribution[kind] = (sim.metrics.gkDistribution[kind] ?? 0) + 1;
  if (kind === 'throw') {
    const d = dist(sim.ball.x, sim.ball.y, target.x, target.y);
    const flightT = clamp(d / 18, 0.55, 1.4);
    sim.metrics.passes += 1;
    sim.metrics.passesBySide[sp.side] = (sim.metrics.passesBySide[sp.side] ?? 0) + 1;
    sim.metrics.passTypes.gk_throw = (sim.metrics.passTypes.gk_throw ?? 0) + 1;
    kickBall(ctx, sp, target.x, target.y, d / flightT, 4.9 * flightT * 0.72, 'throw', {
      receiverId: target.id,
      passType: 'gk_throw',
      assistId: sp.id
    });
  } else {
    doPass(ctx, sp, target, kind === 'long' ? 'long' : 'short');
  }
}

// ---------------------------------------------------------------- restarts
function startRestart(
  ctx: Ctx,
  kind: SimRestart['kind'],
  side: Side,
  spotX: number,
  spotY: number
) {
  const { sim } = ctx;
  const team = teamOf(sim, side).filter((p) => active(ctx, p));
  let taker: SimPlayer | undefined;
  if (kind === 'goalkick')
    taker = team
      .filter((p) => p.role === 'GK' || p.role === 'DEF')
      .sort((a, b) => dist(a.x, a.y, sim.ball.x, sim.ball.y) - dist(b.x, b.y, sim.ball.x, sim.ball.y))[0];
  else if (kind === 'kickoff')
    taker = team
      .filter((p) => p.role === 'FWD' || p.role === 'MID')
      .sort((a, b) => dist(a.x, a.y, sim.ball.x, sim.ball.y) - dist(b.x, b.y, sim.ball.x, sim.ball.y))[0] ?? team[9];
  else if (kind === 'penalty')
    taker = team.filter((p) => p.role !== 'GK').sort((a, b) => b.attrs.finishing - a.attrs.finishing)[0];
  else if (kind === 'corner')
    taker = team
      .filter((p) => p.role !== 'GK')
      .sort(
        (a, b) =>
          b.attrs.crossing - dist(b.x, b.y, spotX, spotY) * 0.35 -
          (a.attrs.crossing - dist(a.x, a.y, spotX, spotY) * 0.35)
      )[0];
  else
    taker = team
      .filter((p) => p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, sim.ball.x, sim.ball.y) - dist(b.x, b.y, sim.ball.x, sim.ball.y))[0];
  if (!taker) return;
  const localSpot = kind === 'goalkick' || kind === 'throwin' || kind === 'freekick';
  const fetcher =
    team
      .filter((p) => kind === 'goalkick' || p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, sim.ball.x, sim.ball.y) - dist(b.x, b.y, sim.ball.x, sim.ball.y))[0] ??
    taker;
  sim.restart = {
    kind,
    side,
    spotX: clamp(localSpot ? sim.ball.x : spotX, 0.8, 99.2),
    spotY: clamp(localSpot ? sim.ball.y : spotY, 0.8, 67.2),
    takerId: taker.id,
    fetcherId: fetcher.id,
    stage: 'fetch',
    settleT: 0
  };
  sim.ball.mode = 'dead';
  sim.ball.ownerId = null;
  sim.ball.vx = 0;
  sim.ball.vy = 0;
  sim.ball.vz = 0;
  sim.ball.z = 0;
  ctx.state.ballCarrierId = null;
  ctx.state.ballFlight = null;
  if (kind === 'throwin') sim.metrics.throwIns += 1;
  if (kind === 'corner') {
    sim.metrics.corners += 1;
    addMomentum(sim, side, 0.18);
    if (side === 'home') ctx.state.homeCorners += 1;
    else ctx.state.awayCorners += 1;
    addEvent(ctx, {
      type: 'corner',
      clubId: clubOf(ctx, side).id,
      text: t(
        `${displayClubName(clubOf(ctx, side), true)} 获得角球机会。`,
        `Corner to ${displayClubName(clubOf(ctx, side), false)}.`
      )
    });
  }
}

function executeRestart(ctx: Ctx) {
  const { sim } = ctx;
  const r = sim.restart!;
  const taker = byId(sim, r.takerId)!;
  sim.restart = null;
  gainPossession(ctx, taker, 'restart');
  if (r.kind === 'corner') {
    doCross(ctx, taker);
  } else if (r.kind === 'penalty') {
    sim.shotCd[r.side] = 0;
    doShoot(ctx, taker, rng(sim) < 0.5 ? 'far_corner' : 'power');
  } else if (r.kind === 'throwin') {
    const mates = teamOf(sim, r.side).filter((m) => m.id !== taker.id && m.role !== 'GK');
    const target = mates.sort((a, b) => dist(a.x, a.y, taker.x, taker.y) - dist(b.x, b.y, taker.x, taker.y))[1] ?? mates[0];
    if (target) {
      const d = dist(sim.ball.x, sim.ball.y, target.x, target.y);
      const flightT = clamp(d / 12, 0.5, 1.4);
      sim.metrics.passes += 1;
  sim.metrics.passesBySide[taker.side] = (sim.metrics.passesBySide[taker.side] ?? 0) + 1;
      sim.metrics.passTypes.throwin = (sim.metrics.passTypes.throwin ?? 0) + 1;
      kickBall(ctx, taker, target.x, target.y, d / flightT, 4.9 * flightT * 0.9, 'throw', {
        receiverId: target.id,
        passType: 'throwin',
        assistId: taker.id
      });
    }
  } else if (r.kind === 'goalkick') {
    if (taker.role === 'GK') gkDistribution(ctx, taker);
    else carrierDecision(ctx, taker);
  } else if (r.kind === 'freekick') {
    const prog = atkCoord(r.side, taker.x);
    const distGoal = dist(taker.x, taker.y, goalXOf(r.side), 34);
    const fkShotChance = clamp(0.3 + (taker.attrs.longShots - 10) * 0.04, 0.2, 0.65);
    if (distGoal >= 17 && distGoal <= 28 && Math.abs(taker.y - 34) <= 15 && rng(sim) < fkShotChance) {
      sim.shotCd[r.side] = 0;
      doShoot(ctx, taker, 'long');
    } else if (prog > 64) {
      doCross(ctx, taker);
    } else {
      carrierDecision(ctx, taker);
    }
  } else {
    // kickoff: pass back to a midfielder
    const mates = teamOf(sim, r.side).filter((m) => m.role === 'MID');
    const target = mates.sort((a, b) => dist(a.x, a.y, taker.x, taker.y) - dist(b.x, b.y, taker.x, taker.y))[0];
    if (target) doPass(ctx, taker, target, 'short');
  }
}

// ---------------------------------------------------------------- ball flight resolution
function resolveGoal(ctx: Ctx, shooter: SimPlayer) {
  const { sim, state } = ctx;
  const side = shooter.side;
  if (side === 'home') state.homeScore += 1;
  else state.awayScore += 1;
  const mp = mpOf(ctx, shooter);
  if (mp) {
    mp.goals += 1;
    mp.rating = clamp(mp.rating + 0.85, 4, 10);
  }
  const assistId = sim.ball.assistId;
  if (assistId && assistId !== shooter.id) {
    const a = byId(sim, assistId);
    const amp = a ? mpOf(ctx, a) : undefined;
    if (amp) {
      amp.assists += 1;
      amp.rating = clamp(amp.rating + 0.45, 4, 10);
    }
  }
  const shotLog = state.shotLog ?? [];
  for (let i = shotLog.length - 1; i >= 0; i--) {
    if (shotLog[i].playerId === shooter.id && !shotLog[i].goal) { shotLog[i].goal = true; break; }
  }
  state.lastEventFlash = { type: 'goal', timestamp: Date.now(), clubId: clubOf(ctx, side).id };
  sim.threat[side] += 2.5;
  addMomentum(sim, side, 0.9);
  // REQ-G4: scorer's own celebration personality, staged for renderers.
  const scorerPlayer = ctx.players[shooter.id];
  setCue(
    ctx,
    'celebrate',
    shooter,
    celebrationStyle({
      id: shooter.id,
      age: scorerPlayer?.age,
      ca: scorerPlayer?.ca,
      attrs: shooter.attrs
    })
  );
  const signatureNote =
    shooter.tendency === 'cut_inside' &&
    (sim.ball.shotType === 'far_corner' || sim.ball.shotType === 'placed')
      ? t(` 这是他${tendencyLabel('cut_inside')}的招牌好戏！`, ` The ${tendencyLabel('cut_inside')} — his trademark!`)
      : shooter.tendency === 'long_shot' && sim.ball.shotType === 'long'
        ? t(` ${tendencyLabel('long_shot')}，名不虚传！`, ` ${tendencyLabel('long_shot')} — as advertised!`)
        : '';
  addEvent(ctx, {
    type: 'goal',
    clubId: clubOf(ctx, side).id,
    playerId: shooter.id,
    assistPlayerId: assistId ?? undefined,
    text:
      t(
        `⚽ 进球！${nameOf(ctx, shooter)} 为${displayClubName(clubOf(ctx, side), true)}破门，比分 ${state.homeScore} - ${state.awayScore}。`,
        `⚽ GOAL! ${nameOf(ctx, shooter)} scores for ${displayClubName(clubOf(ctx, side), false)}. ${state.homeScore} - ${state.awayScore}.`
      ) + signatureNote,
    isHighlight: true
  });
  sim.celebrateT = 1;
  sim.pendingKickoffSide = side === 'home' ? 'away' : 'home';
  sim.ball.mode = 'dead';
  sim.ball.vx *= 0.25;
  sim.ball.vy *= 0.25;
}

function ballOutOfPlay(ctx: Ctx) {
  const { sim } = ctx;
  const b = sim.ball;
  if (b.y < 0 || b.y > PITCH_H) {
    const side: Side = b.lastTouchSide === 'home' ? 'away' : 'home';
    startRestart(ctx, 'throwin', side, clamp(b.x, 2, 98), b.y < 0 ? 0.8 : 67.2);
    return true;
  }
  if (b.x < 0 || b.x > PITCH_W) {
    const attackingSide: Side = b.x > PITCH_W ? 'home' : 'away';
    const defendingSide: Side = attackingSide === 'home' ? 'away' : 'home';
    if (b.lastTouchSide === defendingSide) {
      const cy = b.y < 34 ? 0.8 : 67.2;
      startRestart(ctx, 'corner', attackingSide, attackingSide === 'home' ? 99.2 : 0.8, cy);
    } else {
      startRestart(ctx, 'goalkick', defendingSide, defendingSide === 'home' ? 5.5 : 94.5, 34);
    }
    return true;
  }
  return false;
}

function stepBall(ctx: Ctx, dt: number) {
  const { sim, state } = ctx;
  const b = sim.ball;
  const prevX = b.x;
  if (b.mode === 'owned') {
    const owner = byId(sim, b.ownerId);
    if (!owner) {
      b.mode = 'loose';
      return;
    }
    if (sim.restart && sim.restart.stage !== 'fetch') {
      // taker carries the ball in hand to the restart spot (continuous)
      const hx = owner.x + Math.cos(owner.face) * 0.55;
      const hy = owner.y + Math.sin(owner.face) * 0.55;
      const k = Math.min(1, dt * 6);
      b.x += (hx - b.x) * k;
      b.y += (hy - b.y) * k;
      b.z = 0.55;
      b.vx = owner.vx;
      b.vy = owner.vy;
      return;
    }
    // REQ-E4 dribble touches: knock-ahead distance and touch rhythm
    // scale with running speed — close control at a jog, long strides
    // at a sprint, speedsters knock it further and chase (REQ-G4).
    owner.touchCd -= dt;
    owner.cutCd = Math.max(0, owner.cutCd - dt);
    owner.shieldCd = Math.max(0, owner.shieldCd - dt);
    const dOwner = dist(b.x, b.y, owner.x, owner.y);
    const ownerSpd = speedOf(owner);
    // REQ-E3 shield / turn-and-protect: a strong carrier with a defender
    // on his back puts his body between man and ball; the ball sits on
    // the far side and progress stalls until he can roll away.
    const presser = teamOf(sim, owner.side === 'home' ? 'away' : 'home')
      .filter((p) => p.role !== 'GK' && active(ctx, p))
      .sort((a, c) => dist(a.x, a.y, owner.x, owner.y) - dist(c.x, c.y, owner.x, owner.y))[0];
    const presserDist = presser ? dist(presser.x, presser.y, owner.x, owner.y) : 99;
    const shielding =
      !sim.restart &&
      presser !== undefined &&
      presserDist < 1.9 &&
      ownerSpd < 3.4 &&
      (owner.attrs.strength >= 13 || owner.tendency === 'target_man');
    if (shielding && presser) {
      const awayX = (owner.x - presser.x) / (presserDist || 1);
      const awayY = (owner.y - presser.y) / (presserDist || 1);
      const holdX = owner.x + awayX * 0.95;
      const holdY = owner.y + awayY * 0.95;
      const k = Math.min(1, dt * 7);
      b.x += (holdX - b.x) * k;
      b.y += (holdY - b.y) * k;
      b.vx = owner.vx;
      b.vy = owner.vy;
      b.z = 0;
      owner.vx *= 1 - dt * 1.6; // pinned: he can hold, not advance
      owner.vy *= 1 - dt * 1.6;
      if (owner.shieldCd <= 0) {
        owner.shieldCd = 2.4;
        sim.metrics.shields += 1;
        setCue(ctx, 'shield', owner);
      }
      return;
    }
    // REQ-E4 change-of-direction cut （扣球）: when the carrier's velocity
    // swings sharply across his run, the ball is chopped inside and his
    // speed dips before the burst away.
    if (
      !sim.restart &&
      owner.cutCd <= 0 &&
      ownerSpd > 3.2 &&
      dOwner < 1.6 &&
      owner.attrs.agility >= 12
    ) {
      const velAng = Math.atan2(owner.vy, owner.vx);
      let faceDiff = velAng - owner.face;
      while (faceDiff > Math.PI) faceDiff -= 2 * Math.PI;
      while (faceDiff < -Math.PI) faceDiff += 2 * Math.PI;
      if (Math.abs(faceDiff) > 0.85) {
        owner.cutCd = 1.6;
        sim.metrics.cutMoves += 1;
        const cutAng = velAng + (faceDiff > 0 ? -0.5 : 0.5);
        b.vx = Math.cos(cutAng) * (ownerSpd * 0.72 + 1.4);
        b.vy = Math.sin(cutAng) * (ownerSpd * 0.72 + 1.4);
        b.vz = 0;
        owner.vx *= 0.78;
        owner.vy *= 0.78;
        owner.touchCd = Math.max(owner.touchCd, 0.3);
      }
    }
    if (dOwner < 2.0 && owner.touchCd <= 0) {
      const spd = ownerSpd;
      const sprint = spd > 6.2;
      const dirx = spd > 0.5 ? owner.vx / spd : Math.cos(owner.face);
      const diry = spd > 0.5 ? owner.vy / spd : Math.sin(owner.face);
      // Knock-ahead distance grows with speed; close dribblers keep it
      // shorter, speedsters deliberately knock it into space.
      const control = clamp((owner.attrs.dribbling - 8) * 0.09, 0, 1.1);
      const touchDist = sim.restart
        ? 1.6
        : clamp(0.7 + spd * 0.44 - control, 0.7, 4.9) *
          (owner.tendency === 'speedster' && sprint ? 1.35 : 1);
      const push = Math.max(2.0, spd + touchDist * 0.95);
      const jitter = gauss(sim) * Math.max(0, 14 - owner.attrs.dribbling) * 0.022;
      const cosJ = Math.cos(jitter);
      const sinJ = Math.sin(jitter);
      b.vx = (dirx * cosJ - diry * sinJ) * push;
      b.vy = (dirx * sinJ + diry * cosJ) * push;
      b.vz = 0;
      b.spin = 0;
      // Touch rhythm: time to cover the knock-ahead at current speed.
      owner.touchCd = clamp(touchDist / Math.max(2.6, spd + 1.4), 0.26, 0.7);
      b.kind = 'dribble';
      sim.metrics.touches += 1;
    }
    // ball friction
    const bs = Math.hypot(b.vx, b.vy);
    if (bs > 0) {
      const dec = Math.min(bs, 4.2 * dt);
      b.vx -= (b.vx / bs) * dec;
      b.vy -= (b.vy / bs) * dec;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z = 0;
    // heavy touch: ball escapes -> loose contest
    if (dOwner > 3.4 && Math.hypot(b.vx, b.vy) > 3) {
      b.mode = 'loose';
      b.ownerId = null;
      state.ballCarrierId = null;
    }
    if (b.mode === 'owned' && !sim.restart) ballOutOfPlay(ctx);
    return;
  }
  if (b.mode === 'dead') {
    // ball rests (or settles in the net); taker fetch handled by restart logic
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= 0.8;
    b.vy *= 0.8;
    b.x = clamp(b.x, -0.8, PITCH_W + 0.8);
    b.y = clamp(b.y, -0.8, PITCH_H + 0.8);
    return;
  }
  // flight / loose: ballistic + friction + spin curve + wind (REQ-E4)
  b.flightT += dt;
  const wet = wetFactor(ctx);
  if (b.z > 0 || b.vz > 0) {
    b.vz -= 9.8 * dt;
    b.z += b.vz * dt;
    // Magnus sidespin bends the trajectory; wind drifts lofted balls.
    const bs0 = Math.hypot(b.vx, b.vy);
    if (bs0 > 1 && b.spin !== 0) {
      const px = -b.vy / bs0;
      const py = b.vx / bs0;
      b.vx += px * b.spin * dt;
      b.vy += py * b.spin * dt;
      b.spin *= Math.exp(-0.55 * dt);
    }
    const drift = windDrift(ctx);
    if (drift !== 0) b.vy += drift * dt;
    if (b.z <= 0) {
      // Landing bounce: restitution + horizontal scrub, livelier when wet;
      // remaining spin kicks the bounce sideways, then dies.
      b.z = 0;
      b.vz = Math.abs(b.vz) > 2.2 ? -b.vz * (0.42 + wet * 0.1) : 0;
      const retain = 0.78 + wet * 0.08;
      b.vx *= retain;
      b.vy *= retain;
      if (b.spin !== 0 && bs0 > 1) {
        b.vx += (-b.vy / bs0) * b.spin * 0.22;
        b.vy += (b.vx / bs0) * b.spin * 0.22;
        b.spin = 0;
      }
    }
    const drag = Math.exp(-0.12 * dt);
    b.vx *= drag;
    b.vy *= drag;
  } else {
    // Rolling decay: a wet surface lets the ball skid on further.
    const bs = Math.hypot(b.vx, b.vy);
    if (bs > 0) {
      const baseDec = b.kind === 'pass' || b.kind === 'throw' ? 3 : 5.2;
      const dec = Math.min(bs, baseDec * (1 - wet * 0.3) * dt);
      b.vx -= (b.vx / bs) * dec;
      b.vy -= (b.vy / bs) * dec;
    }
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;

  // goal-line crossing
  const crossedHome = prevX <= PITCH_W && b.x > PITCH_W;
  const crossedAway = prevX >= 0 && b.x < 0;
  if ((crossedHome || crossedAway) && b.kind === 'shot') {
    const shooter = byId(sim, b.shooterId);
    if (shooter) {
      const onTarget = b.y > GOAL_Y0 && b.y < GOAL_Y1 && b.z < GOAL_Z;
      const nearPost =
        Math.abs(b.y - GOAL_Y0) < 0.55 || Math.abs(b.y - GOAL_Y1) < 0.55 || Math.abs(b.z - GOAL_Z) < 0.4;
      if (onTarget) {
        if (shooter.side === 'home') state.homeShotsOnTarget += 1;
        else state.awayShotsOnTarget += 1;
        resolveGoal(ctx, shooter);
        return;
      }
      if (nearPost && rng(sim) < 0.75) {
        state.lastEventFlash = { type: 'woodwork', timestamp: Date.now(), clubId: clubOf(ctx, shooter.side).id };
        setCue(ctx, 'mistake', shooter, 'hands_on_head');
        addEvent(ctx, {
          type: 'woodwork',
          clubId: clubOf(ctx, shooter.side).id,
          playerId: shooter.id,
          text: t(
            `${nameOf(ctx, shooter)} 的射门击中门框弹出！`,
            `${nameOf(ctx, shooter)} rattles the woodwork!`
          ),
          isHighlight: true
        });
        b.vx = -b.vx * 0.45;
        b.vy = (b.y < 34 ? -1 : 1) * rand(sim, 2, 6);
        b.x = clamp(b.x, 1, 99);
        b.mode = 'loose';
        b.kind = null;
        return;
      }
      setCue(ctx, 'mistake', shooter, 'hands_on_head');
      addEvent(ctx, {
        type: 'shot_wide',
        clubId: clubOf(ctx, shooter.side).id,
        playerId: shooter.id,
        text: t(
          `${nameOf(ctx, shooter)} 的射门偏出球门。`,
          `${nameOf(ctx, shooter)} drags the shot wide.`
        )
      });
    }
  }
  if (!sim.restart && ballOutOfPlay(ctx)) return;

  // defender blocks a shot in the lane (deflection: loose or behind)
  if (b.kind === 'shot' && b.z < 1.9 && b.flightT > 0.08) {
    const defSide: Side = b.lastTouchSide === 'home' ? 'away' : 'home';
    for (const def of teamOf(sim, defSide)) {
      if (def.role === 'GK' || !active(ctx, def)) continue;
      if (dist(def.x, def.y, b.x, b.y) < 1.3 && rng(sim) < 0.65) {
        sim.metrics.blocks = (sim.metrics.blocks ?? 0) + 1;
        const behind = rng(sim) < 0.65;
        b.vx = behind
          ? -dirOf(defSide) * rand(sim, 8, 14)
          : dirOf(defSide) * rand(sim, 3, 9);
        b.vy = (b.y < 34 ? -1 : 1) * rand(sim, 3, 10);
        b.vz = rand(sim, 0.5, 3);
        b.mode = 'loose';
        b.kind = null;
        b.lastTouchId = def.id;
        b.lastTouchSide = defSide;
        recordChange(sim, defSide, 'block');
        const dmp = mpOf(ctx, def);
        if (dmp) dmp.rating = clamp(dmp.rating + 0.12, 4, 10);
        return;
      }
    }
  }

  // defender deflects a cross (often behind -> corner); not at source
  if (b.kind === 'cross' && b.z < 2 && b.flightT > 0.45) {
    const defSide: Side = b.lastTouchSide === 'home' ? 'away' : 'home';
    for (const def of teamOf(sim, defSide)) {
      if (def.role === 'GK' || !active(ctx, def)) continue;
      if (dist(def.x, def.y, b.x, b.y) < 1.1 && rng(sim) < 0.5) {
        const behind = rng(sim) < 0.65;
        b.vx = behind ? -dirOf(defSide) * rand(sim, 8, 14) : dirOf(defSide) * rand(sim, 4, 10);
        b.vy = (b.y < 34 ? -1 : 1) * rand(sim, 3, 10);
        b.vz = rand(sim, 0.5, 3);
        b.mode = 'loose';
        b.kind = null;
        b.lastTouchId = def.id;
        b.lastTouchSide = defSide;
        recordChange(sim, defSide, 'cross_block');
        return;
      }
    }
  }

  // GK save / claim during shot & cross flight
  if (b.kind === 'shot' || b.kind === 'cross') {
    const defSide: Side = b.lastTouchSide === 'home' ? 'away' : 'home';
    const gk = teamOf(sim, defSide).find((p) => p.role === 'GK');
    if (gk && b.gkReactT <= 0) {
      const d = dist(b.x, b.y, gk.x, gk.y);
      // Keeper comes off his line to claim crosses (REQ-E3 摘球）.
      const reach = b.kind === 'shot' ? 2.15 : 3.6;
      if (d < reach && b.z < (b.kind === 'cross' ? 3.1 : 2.6)) {
        const ballSpeed = Math.hypot(b.vx, b.vy);
        // REQ-E3: crowded cross -> punch clear instead of claiming.
        if (b.kind === 'cross') {
          const crowded = teamOf(sim, defSide === 'home' ? 'away' : 'home').some(
            (p) => p.role !== 'GK' && dist(p.x, p.y, gk.x, gk.y) < 3.2
          );
          if (crowded && rng(sim) < 0.35) {
            sim.metrics.gkPunches += 1;
            setCue(ctx, 'gk_punch', gk);
            b.vx = dirOf(defSide) * rand(sim, 13, 20);
            b.vy = (b.y < 34 ? -1 : 1) * rand(sim, 5, 12);
            b.vz = rand(sim, 2.5, 5);
            b.mode = 'loose';
            b.kind = null;
            b.spin = 0;
            b.lastTouchId = gk.id;
            b.lastTouchSide = defSide;
            recordChange(sim, defSide, 'gk_punch');
            return;
          }
        }
        const catchP =
          b.kind === 'cross'
            ? 0.5 + gk.attrs.handling * 0.02
            : clamp(0.83 - ballSpeed * 0.016 + gk.attrs.handling * 0.018, 0.2, 0.9);
        if (rng(sim) < catchP) {
          if (b.kind === 'shot') {
            if (defSide === 'away') state.homeShotsOnTarget += 1;
            else state.awayShotsOnTarget += 1;
            state.lastEventFlash = { type: 'save', timestamp: Date.now(), clubId: clubOf(ctx, defSide).id };
            const shooter = byId(sim, b.shooterId);
            addEvent(ctx, {
              type: 'shot_saved',
              clubId: clubOf(ctx, defSide).id,
              playerId: gk.id,
              text: t(
                `${nameOf(ctx, gk)} 扑出了${shooter ? nameOf(ctx, shooter) : ''}的射门！`,
                `${nameOf(ctx, gk)} saves from ${shooter ? nameOf(ctx, shooter) : 'the striker'}!`
              ),
              isHighlight: true
            });
            const gmp = mpOf(ctx, gk);
            if (gmp) gmp.rating = clamp(gmp.rating + 0.25, 4, 10);
            const shooterP = byId(sim, b.shooterId);
            if (shooterP) setCue(ctx, 'mistake', shooterP, 'hands_on_head');
          } else {
            // Cross claimed cleanly out of the air (REQ-E3 摘球）.
            sim.metrics.gkClaims += 1;
            setCue(ctx, 'gk_claim', gk);
          }
          gainPossession(ctx, gk, 'save');
          return;
        }
        // parry: deflect wide / over
        if (b.kind === 'shot') {
          if (defSide === 'away') state.homeShotsOnTarget += 1;
          else state.awayShotsOnTarget += 1;
          state.lastEventFlash = { type: 'save', timestamp: Date.now(), clubId: clubOf(ctx, defSide).id };
          addEvent(ctx, {
            type: 'shot_saved',
            clubId: clubOf(ctx, defSide).id,
            playerId: gk.id,
            text: t(
              `${nameOf(ctx, gk)} 飞身将球托出危险区域！`,
              `${nameOf(ctx, gk)} flies across to parry it away!`
            ),
            isHighlight: true
          });
        }
        if (rng(sim) < 0.5) {
          // parried behind / wide of the post -> corner
          b.vx = -dirOf(defSide) * rand(sim, 8, 14);
          b.vy = (b.y < 34 ? -1 : 1) * rand(sim, 5, 12);
        } else {
          b.vx = dirOf(defSide) * rand(sim, 6, 13);
          b.vy = (b.y < 34 ? -1 : 1) * rand(sim, 4, 11);
        }
        b.vz = rand(sim, 1.5, 4);
        b.mode = 'loose';
        b.kind = null;
        b.lastTouchId = gk.id;
        b.lastTouchSide = defSide;
        recordChange(sim, defSide, 'save_parry');
        return;
      }
    }
  }

  // Header duel on crosses into the box: only once the delivery has
  // travelled (never the crosser himself at the touchline), and only
  // near the landing zone (REQ-E3 头球）.
  if (
    b.kind === 'cross' &&
    b.z > 1.1 &&
    b.z < 2.7 &&
    b.flightT > 0.55 &&
    dist(b.x, b.y, b.targetX, b.targetY) < 8
  ) {
    const near = sim.players
      .filter(
        (p) =>
          p.role !== 'GK' &&
          p.id !== b.lastTouchId &&
          active(ctx, p) &&
          p.headerCd <= 0
      )
      .sort(
        (a, c) =>
          dist(a.x, a.y, b.x, b.y) * (a.side === b.lastTouchSide ? 0.82 : 1) -
          dist(c.x, c.y, b.x, b.y) * (c.side === b.lastTouchSide ? 0.82 : 1)
      )[0];
    if (near && dist(near.x, near.y, b.x, b.y) < 2.3) {
      near.headerCd = 2;
      sim.metrics.headers += 1;
      setCue(ctx, 'header', near, near.side === b.lastTouchSide ? 'attacking' : 'defensive');
      const atkSide = b.lastTouchSide!;
      if (near.side === atkSide) {
        // attacking header at goal
        const gx = goalXOf(atkSide);
        const ty = 34 + gauss(sim) * (5.2 - near.attrs.heading * 0.11);
        const d = Math.abs(gx - b.x);
        const speed = rand(sim, 12, 17);
        const flightT = Math.max(0.2, d / speed);
        const tz = clamp(1.1 + gauss(sim) * 1.15, 0, 3.8);
        const xg = clamp(xgFor(near, atkSide) * 0.65, 0.03, 0.5);
        const mp = mpOf(ctx, near);
        if (mp) {
          mp.shots += 1;
          mp.xg += xg;
          const amp = mpOf(ctx, byId(sim, b.assistId) ?? near);
          if (amp && b.assistId !== near.id) amp.rating = clamp(amp.rating + 0.1, 4, 10);
        }
        if (atkSide === 'home') {
          state.homeShots += 1;
          state.homeXG += xg;
          state.homeAerialWon = (state.homeAerialWon ?? 0) + 1;
        } else {
          state.awayShots += 1;
          state.awayXG += xg;
          state.awayAerialWon = (state.awayAerialWon ?? 0) + 1;
        }
        recordShot(ctx, atkSide, near.id, xg);
        sim.metrics.shotTypes.header = (sim.metrics.shotTypes.header ?? 0) + 1;
        kickBall(ctx, near, gx + dirOf(atkSide) * 1.5, ty, speed,
          (tz - b.z + 4.9 * flightT * flightT) / flightT, 'shot', {
            shooterId: near.id, shotType: 'header', xg, assistId: b.assistId
          });
      } else {
        // defensive header clearance
        if (near.side === 'home') state.homeAerialWon = (state.homeAerialWon ?? 0) + 1;
        else state.awayAerialWon = (state.awayAerialWon ?? 0) + 1;
        const behind = rng(sim) < 0.5;
        const tx = behind
          ? (near.side === 'home' ? -3 : PITCH_W + 3)
          : near.x + dirOf(near.side) * rand(sim, 16, 30);
        const ty = clamp(near.y + gauss(sim) * 18, 2, 66);
        const d = dist(b.x, b.y, tx, ty);
        const flightT = clamp(d / 15, 0.8, 2);
        kickBall(ctx, near, clamp(tx, 2, 98), ty, d / flightT, 4.9 * flightT, 'clearance', {
          passType: 'header_clearance'
        });
      }
      return;
    }
  }

  // interception & reception on passes
  if (b.kind === 'pass' || b.kind === 'throw' || b.kind === 'clearance') {
    const receiver = byId(sim, b.receiverId);
    // opponents step in
    if (b.z < 1.7) {
      for (const opp of teamOf(sim, b.lastTouchSide === 'home' ? 'away' : 'home')) {
        if (opp.role === 'GK' || !active(ctx, opp)) continue;
        const d = dist(opp.x, opp.y, b.x, b.y);
        const ballSpeed = Math.hypot(b.vx, b.vy);
        const qEdgeI = qEdge(sim, opp.side);
        if (d < 1.2 + qEdgeI * 0.26 && ballSpeed < 26) {
          const p = clamp(0.02 + opp.attrs.positioning * 0.026 - ballSpeed * 0.008 + qEdgeI * 0.065, 0.03, 0.55);
          if (rng(sim) < p) {
            sim.metrics.interceptions += 1;
            const mp = mpOf(ctx, opp);
            if (mp) mp.rating = clamp(mp.rating + 0.12, 4, 10);
            gainPossession(ctx, opp, 'interception');
            sim.regainT = sim.time;
            return;
          }
        }
      }
    }
    if (receiver && active(ctx, receiver)) {
      const d = dist(receiver.x, receiver.y, b.x, b.y);
      const ballSpeed = Math.hypot(b.vx, b.vy);
      const arrived =
        dist(b.x, b.y, b.targetX, b.targetY) < 3 || ballSpeed < 3.5;
      if (d < 1.8 && b.z < 2.2 && (arrived || d < 1.1)) {
        // offside flag on reception
        if (b.offsideId === receiver.id) {
          sim.metrics.offsides += 1;
          addEvent(ctx, {
            type: 'offside',
            clubId: clubOf(ctx, receiver.side).id,
            playerId: receiver.id,
            text: t(
              `${nameOf(ctx, receiver)} 越位在先，进攻被吹停。`,
              `Offside against ${nameOf(ctx, receiver)}.`
            )
          });
          const defSide: Side = receiver.side === 'home' ? 'away' : 'home';
          startRestart(ctx, 'freekick', defSide, clamp(b.x, 4, 96), clamp(b.y, 4, 64));
          return;
        }
        const controlP = clamp(
          0.74 + receiver.attrs.firstTouch * 0.022 +
            qEdge(sim, receiver.side) * 0.07 -
            Math.max(0, ballSpeed - 16) * 0.014 -
            (b.z > 1.2 ? 0.15 : 0) -
            wetFactor(ctx) * 0.02,
          0.45,
          0.985
        );
        if (rng(sim) < controlP) {
          if (b.kind === 'pass' || b.kind === 'throw') {
          sim.metrics.passesComplete += 1;
          sim.metrics.completeBySide[receiver.side] =
            (sim.metrics.completeBySide[receiver.side] ?? 0) + 1;
        }
          if (b.assistId && b.assistId !== receiver.id) sim.pendingAssist[receiver.id] = b.assistId;
          const wasLoftedOrFast = b.z > 0.7 || ballSpeed > 15;
          gainPossession(ctx, receiver, 'pass');
          // REQ-E3 first touch: cushion the ball into space away from
          // the nearest opponent instead of killing it dead at his feet.
          const nearestOpp = teamOf(sim, receiver.side === 'home' ? 'away' : 'home')
            .filter((p) => p.role !== 'GK')
            .sort((a, c) => dist(a.x, a.y, receiver.x, receiver.y) - dist(c.x, c.y, receiver.x, receiver.y))[0];
          const cushion = clamp((receiver.attrs.firstTouch - 8) * 0.13, 0.15, 1.6);
          if (nearestOpp && dist(nearestOpp.x, nearestOpp.y, receiver.x, receiver.y) < 7) {
            const ax = (receiver.x - nearestOpp.x) || dirOf(receiver.side);
            const ay = receiver.y - nearestOpp.y;
            const al = Math.hypot(ax, ay) || 1;
            b.vx = receiver.vx + (ax / al) * cushion;
            b.vy = receiver.vy + (ay / al) * cushion;
          } else {
            b.vx = receiver.vx + Math.cos(receiver.face) * cushion * 0.7;
            b.vy = receiver.vy + Math.sin(receiver.face) * cushion * 0.7;
          }
          b.spin = 0;
          receiver.touchCd = Math.max(receiver.touchCd, 0.16);
          sim.metrics.firstTouchControls += 1;
          if (wasLoftedOrFast) setCue(ctx, 'first_touch', receiver);
          return;
        }
        // heavy first touch -> loose
        b.vx = receiver.vx + gauss(sim) * 5;
        b.vy = receiver.vy + gauss(sim) * 5;
        b.mode = 'loose';
        b.kind = null;
        b.lastTouchId = receiver.id;
        b.lastTouchSide = receiver.side;
        return;
      }
    }
    // flight ball runs dead -> loose ball (crosses, clearances, passes)
    if (Math.hypot(b.vx, b.vy) < 2.2 && b.z === 0 && b.flightT > 0.6) {
      b.mode = 'loose';
      b.kind = null;
    }
  }

  // shot rebound / rolling shot becomes a loose ball to contest
  if (b.mode === 'flight' && b.kind === 'shot' && b.z === 0 && b.flightT > 0.5 &&
      Math.hypot(b.vx, b.vy) < 8) {
    b.mode = 'loose';
    b.kind = null;
  }

  // loose / dead-flight ball pickup
  if (
    (b.mode === 'loose' ||
      (b.mode === 'flight' && (b.kind === 'cross' || b.kind === 'clearance') && Math.hypot(b.vx, b.vy) < 9)) &&
    b.z < 1.6
  ) {
    const near = sim.players
      .filter((p) => active(ctx, p))
      .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))[0];
    if (near && dist(near.x, near.y, b.x, b.y) < (Math.hypot(b.vx, b.vy) < 9 ? 1.25 : 0.6)) {
      gainPossession(ctx, near, 'loose_ball');
      sim.regainT = sim.time;
    }
  }
}

// ---------------------------------------------------------------- tackles
function stepTackles(ctx: Ctx) {
  const { sim, state } = ctx;
  const b = sim.ball;
  if (b.mode !== 'owned' || sim.restart) return;
  const owner = byId(sim, b.ownerId);
  if (!owner || owner.role === 'GK') return;
  for (const def of teamOf(sim, owner.side === 'home' ? 'away' : 'home')) {
    if (def.role === 'GK' || !active(ctx, def) || def.tackleCd > 0) continue;
    const d = dist(def.x, def.y, owner.x, owner.y);
    const ballD = dist(def.x, def.y, b.x, b.y);
    if (d > 3.7 || ballD > 4.1) continue;
    def.tackleCd = rand(sim, 0.55, 0.95);
    sim.metrics.tackles += 1;
    // REQ-E3: standing tackle when set and close, slide when lunging in.
    const standing = speedOf(def) < 4.6 && d < 2.4;
    if (standing) sim.metrics.standingTackles += 1;
    else sim.metrics.slideTackles += 1;
    setCue(ctx, 'tackle', def, standing ? 'standing' : 'slide');
    const winP = clamp(
      0.34 +
        (def.attrs.tackling - owner.attrs.dribbling) * 0.032 +
        (def.attrs.strength - owner.attrs.strength) * 0.014 +
        sim.buff[def.side].defense +
        qEdge(sim, def.side) * 0.08 -
        (speedOf(owner) > 6.5 ? 0.12 : 0),
      0.16,
      0.72
    );
    const roll = rng(sim);
    if (roll < winP) {
      sim.metrics.tacklesWon += 1;
      const mp = mpOf(ctx, def);
      if (mp) {
        mp.tacklesWon += 1;
        mp.rating = clamp(mp.rating + 0.14, 4, 10);
      }
      if (rng(sim) < 0.55) {
        gainPossession(ctx, def, 'tackle');
      } else {
        b.mode = 'loose';
        b.ownerId = null;
        b.vx = def.vx + gauss(sim) * 6;
        b.vy = def.vy + gauss(sim) * 6;
        b.lastTouchId = def.id;
        b.lastTouchSide = def.side;
        recordChange(sim, def.side, 'tackle_loose');
        state.ballCarrierId = null;
      }
      sim.regainT = sim.time;
      return;
    }
    // Foul probability given the challenge did not win the ball. The old
    // band (foul whenever roll > winP + 0.14) made fouls the *default*
    // outcome of a weak side's challenges (~65% per attempt) while the
    // dominant side barely tackled at all: 1 vs 27. Now the rate is set
    // by challenge type and pressing intensity, then mean-reverted
    // against the team's foul pace (~11.5 per team per match, total
    // 20-26) with a hard decay once a team passes 16 fouls — referees
    // and captains both rein a team in long before 27.
    const defTac = clubOf(ctx, def.side).tactics;
    const pressFactor =
      defTac.pressing === 'high' || defTac.mentality === 'gegenpress'
        ? 1.16
        : defTac.pressing === 'low' || defTac.mentality === 'defensive'
          ? 0.86
          : 1;
    const teamFouls = def.side === 'home' ? state.homeFouls : state.awayFouls;
    const foulPace = 11.5 * clamp(sim.clockMin, 0, 95) / 90;
    const meanReversion = clamp(1 - (teamFouls - foulPace) * 0.09, 0.32, 1.6);
    const capFactor = teamFouls >= 18 ? 0.2 : teamFouls >= 16 ? 0.5 : 1;
    const foulP = clamp(
      (0.74 +
        (11 - def.attrs.tackling) * 0.014 +
        (standing ? -0.1 : 0.07) +
        (speedOf(owner) > 6.5 ? 0.05 : 0)) *
        pressFactor *
        meanReversion *
        capFactor,
      0.03,
      0.9
    );
    if (roll < winP + (1 - winP) * foulP) {
      // foul — late / clumsy challenge (regular duel outcome, ~real foul rate)
      sim.metrics.fouls += 1;
      if (def.side === 'home') state.homeFouls += 1;
      else state.awayFouls += 1;
      const inBox =
        atkCoord(owner.side, owner.x) > 84 && Math.abs(owner.y - 34) < 20;
      const cardRoll = rng(sim) + cardShift(ctx);
      const mp = mpOf(ctx, def);
      // REQ-G2 injury: a heavy foul can leave the carrier down; physios
      // come on (cue) and he limps until substituted.
      const ownerMp = mpOf(ctx, owner);
      if (!owner.injured && ownerMp && rng(sim) < 0.016) {
        owner.injured = true;
        ownerMp.injuredInMatch = true;
        ownerMp.stamina = clamp(ownerMp.stamina - 18, 10, 100);
        sim.metrics.injuries += 1;
        setCue(ctx, 'injury', owner);
        addEvent(ctx, {
          type: 'injury',
          clubId: clubOf(ctx, owner.side).id,
          playerId: owner.id,
          text: t(
            `🚑 ${nameOf(ctx, owner)} 倒地不起，队医提着医疗箱冲进场内——他还能坚持吗？`,
            `🚑 ${nameOf(ctx, owner)} stays down and the physios sprint on — can he continue?`
          ),
          isHighlight: true
        });
      }
      if (cardRoll > 0.815 && mp && !mp.yellowCard) {
        mp.yellowCard = true;
        state.lastEventFlash = { type: 'card', timestamp: Date.now(), clubId: clubOf(ctx, def.side).id };
        if (!owner.injured && rng(sim) < 0.45) setCue(ctx, 'dispute', def, 'yellow');
        addEvent(ctx, {
          type: 'yellow',
          clubId: clubOf(ctx, def.side).id,
          playerId: def.id,
          text: t(
            `${nameOf(ctx, def)} 犯规吃到黄牌。`,
            `${nameOf(ctx, def)} is booked for the foul.`
          )
        });
      } else if (cardRoll > 0.968 && mp) {
        mp.redCard = true;
        state.lastEventFlash = { type: 'card', timestamp: Date.now(), clubId: clubOf(ctx, def.side).id };
        setCue(ctx, 'dispute', def, 'red');
        addEvent(ctx, {
          type: 'red',
          clubId: clubOf(ctx, def.side).id,
          playerId: def.id,
          text: t(
            `${nameOf(ctx, def)} 被红牌罚下！`,
            `${nameOf(ctx, def)} is sent off!`
          ),
          isHighlight: true
        });
      } else {
        addEvent(ctx, {
          type: 'tackle',
          clubId: clubOf(ctx, def.side).id,
          playerId: def.id,
          text: t(
            `${nameOf(ctx, def)} 放倒了${nameOf(ctx, owner)}，裁判鸣哨。`,
            `${nameOf(ctx, def)} brings down ${nameOf(ctx, owner)}. Free kick.`
          )
        });
      }
      if (inBox) {
        // Controversial call: defenders surround the referee (REQ-G4).
        if (!owner.injured) setCue(ctx, 'dispute', def, 'penalty');
        addEvent(ctx, {
          type: 'tackle',
          clubId: clubOf(ctx, owner.side).id,
          text: t('禁区内犯规！点球！', 'Penalty! Foul inside the box!'),
          isHighlight: true
        });
        startRestart(ctx, 'penalty', owner.side, owner.side === 'home' ? 89 : 11, 34);
      } else {
        startRestart(ctx, 'freekick', owner.side, clamp(b.x, 3, 97), clamp(b.y, 3, 65));
      }
      return;
    }
    // beaten: defender stumbles, owner escapes
    def.vx *= 0.35;
    def.vy *= 0.35;
  }
}

// ---------------------------------------------------------------- main step
function computeRoles(ctx: Ctx) {
  const { sim } = ctx;
  const b = sim.ball;
  const owner = byId(sim, b.ownerId);
  if (!owner || b.mode !== 'owned') {
    sim.presserId = null;
    sim.coverId = null;
    sim.lockId = null;
    return;
  }
  const defSide: Side = owner.side === 'home' ? 'away' : 'home';
  const club = clubOf(ctx, defSide);
  const tac = club.tactics;
  const ownerProg = atkCoord(owner.side, owner.x);
  // pressing trigger: high press engages in opp half; low block only own third
  const engageLine =
    tac.pressing === 'high' || tac.mentality === 'gegenpress'
      ? 4
      : tac.mentality === 'attacking'
        ? 6
        : tac.pressing === 'medium'
          ? 14
          : 34;
  // A side starved of the ball steps its press up; a side hogging it
  // drops off a touch (game-state feedback, see possessionShare).
  const engage =
    ownerProg >
    engageLine - qEdge(sim, defSide) * 3.2 + (possessionShare(ctx, defSide) - 0.5) * 36;
  const defs = teamOf(sim, defSide)
    .filter((p) => p.role !== 'GK' && active(ctx, p))
    .sort((a, c) => dist(a.x, a.y, owner.x, owner.y) - dist(c.x, c.y, owner.x, owner.y));
  sim.presserId = engage ? defs[0]?.id ?? null : null;
  sim.coverId = engage ? defs[1]?.id ?? null : null;
  // third man locks onto the carrier's nearest defensive outlet in build-up
  sim.lockId = engage && ownerProg < 45 ? defs[2]?.id ?? null : null;
}

function playerTarget(ctx: Ctx, sp: SimPlayer): { x: number; y: number; urgency: number } {
  const { sim } = ctx;
  const b = sim.ball;
  const shape = shapeTarget(ctx, sp);

  if (sim.celebrateT > 0) {
    return { ...shape, urgency: 0.35 };
  }
  // When players are disputing a call with the referee, actually gather the
  // closest 2 players from each side around the foul/referee spot so the visual
  // matches the "球员围住裁判讨说法" caption (driven strictly by sim.disputeT!).
  const activeCue = ctx.state.matchCue;
  const inDisputeWindow =
    (sim.disputeT ?? 0) > 0 &&
    activeCue?.kind === 'dispute' &&
    sp.role !== 'GK';
  if (inDisputeWindow && activeCue) {
    const nearTeam = teamOf(sim, sp.side)
      .filter((p) => p.role !== 'GK' && active(ctx, p))
      .sort(
        (a, c) =>
          dist(a.x, a.y, activeCue.x, activeCue.y) -
          dist(c.x, c.y, activeCue.x, activeCue.y)
      );
    const rank = nearTeam.findIndex((p) => p.id === sp.id);
    if (rank >= 0 && rank < 2) {
      const refX = clamp(activeCue.x + 2.2, 3, 97);
      const refY = clamp(activeCue.y + 1.8, 3, 65);
      const angle = (sp.side === 'home' ? 0 : Math.PI) + (rank === 0 ? -0.55 : 0.55);
      return {
        x: clamp(refX + Math.cos(angle) * 2.7, 2, 98),
        y: clamp(refY + Math.sin(angle) * 2.7, 2, 66),
        urgency: 0.95
      };
    }
  }
  if (sim.restart) {
    const r = sim.restart;
    if (sp.id === (r.fetcherId ?? r.takerId) && r.stage !== 'settle') {
      if (r.stage === 'fetch' || dist(sp.x, sp.y, b.x, b.y) > 2.4)
        return { x: clamp(b.x, 0.4, 99.6), y: clamp(b.y, 0.4, 67.6), urgency: 1.3 };
      return { x: r.spotX, y: r.spotY, urgency: 1.3 };
    }
    if (sp.id === r.takerId) {
      return { x: r.spotX, y: r.spotY, urgency: 1.15 };
    }

    // 1. KICKOFF: EVERY player strictly inside their own half; defenders outside 9.15m circle!
    if (r.kind === 'kickoff') {
      const isHome = sp.side === 'home';
      const isKickingTeam = sp.side === r.side;
      if (sp.role === 'GK') {
        return { x: isHome ? 5.2 : 94.8, y: 34, urgency: 1.05 };
      }
      const ownNorm = clamp((atkCoord(sp.side, sp.anchorX) - 16) / 68, 0, 1);
      let kx = isHome ? 16 + ownNorm * 31.5 : 84 - ownNorm * 31.5;
      let ky = clamp(sp.anchorY, 7, 61);
      const dC = Math.hypot(kx - 50, ky - 34);
      if (dC < 10.6) {
        if (!isKickingTeam) {
          const push = Math.sqrt(Math.max(0, 10.6 * 10.6 - (ky - 34) * (ky - 34)));
          kx = isHome ? Math.min(kx, 50 - push) : Math.max(kx, 50 + push);
        } else {
          kx = isHome ? Math.min(kx, 47.6) : Math.max(kx, 52.4);
        }
      }
      return { x: clamp(kx, 4, 96), y: clamp(ky, 5, 63), urgency: 1.05 };
    }

    // 2. PENALTY: Taker on spot, opposing GK on goal line, ALL other 20 players strictly outside box & D-arc!
    if (r.kind === 'penalty') {
      const atkHome = r.side === 'home';
      if (sp.side !== r.side && sp.role === 'GK') {
        return { x: atkHome ? 99.0 : 1.0, y: 34, urgency: 1.0 };
      }
      if (sp.side === r.side && sp.role === 'GK') {
        return { x: atkHome ? 6.0 : 94.0, y: 34, urgency: 0.7 };
      }
      const edgeX = atkHome ? 80.2 : 19.8;
      const spreadIdx = (sp.slot % 10) - 4.5;
      const isAtk = sp.side === r.side;
      // Keep every outfielder outside the penalty box & D-arc (radius 9.15m from spot!)
      const py = clamp(34 + spreadIdx * 4.4, 10, 58);
      const dyArc = Math.abs(py - 34);
      const minArc = dyArc < 9.5 ? Math.sqrt(Math.max(0, 10.2 * 10.2 - dyArc * dyArc)) : 0;
      const px = atkHome
        ? Math.min(edgeX - (isAtk ? 0 : 2.1), 89 - minArc)
        : Math.max(edgeX + (isAtk ? 0 : 2.1), 11 + minArc);
      return { x: clamp(px, 6, 94), y: py, urgency: 0.82 };
    }

    // 3. CORNER: Staggered box targets (near post, 6yd, far post, D-edge) + counter cover!
    if (r.kind === 'corner') {
      const gx = goalXOf(r.side);
      const dir = dirOf(r.side);
      const cornerTop = r.spotY < 34;
      if (sp.side === r.side) {
        if (sp.role === 'GK') return { x: ownGoalXOf(r.side) + dir * 7, y: 34, urgency: 0.6 };
        // Hold 2 defenders near halfway for counter protection
        if (sp.role === 'DEF' && sp.slot <= 2) {
          return { x: clamp(50 - dir * (4 + sp.slot * 2), 20, 80), y: sp.slot === 1 ? 26 : 42, urgency: 0.75 };
        }
        // Edge of box for cleared rebound
        if (sp.role === 'MID' && sp.slot <= 5) {
          return { x: gx - dir * 18.5, y: 34 + (sp.slot % 2 === 0 ? -7 : 7), urgency: 0.78 };
        }
        // Staggered attacking box runs (near post, central, far post)
        const lanes = [
          { dx: 6.2, y: cornerTop ? 27 : 41 },
          { dx: 7.4, y: 34 },
          { dx: 8.8, y: cornerTop ? 40 : 28 },
          { dx: 11.2, y: cornerTop ? 31 : 37 },
          { dx: 12.2, y: cornerTop ? 42 : 26 }
        ];
        const lane = lanes[sp.slot % lanes.length];
        return { x: clamp(gx - dir * lane.dx, 3, 97), y: lane.y, urgency: 0.86 };
      } else {
        if (sp.role === 'GK') return { x: gx - dir * 1.8, y: 34, urgency: 0.9 };
        // 1 defender guarding near post
        if (sp.slot === 1) {
          return { x: clamp(gx - dir * 1.4, 2, 98), y: cornerTop ? 29.8 : 38.2, urgency: 0.88 };
        }
        // Leave 1 outlet forward up the pitch
        if (sp.role === 'FWD' && sp.slot >= 10) {
          return { x: clamp(50 - dir * 10, 22, 78), y: 34, urgency: 0.72 };
        }
        const defSlots = [
          { dx: 4.5, y: 29 },
          { dx: 5.0, y: 34 },
          { dx: 4.8, y: 39 },
          { dx: 7.6, y: 27 },
          { dx: 7.9, y: 34 },
          { dx: 7.6, y: 41 },
          { dx: 10.8, y: 30 },
          { dx: 11.2, y: 38 }
        ];
        const ds = defSlots[sp.slot % defSlots.length];
        return { x: clamp(gx - dir * ds.dx, 3, 97), y: ds.y, urgency: 0.85 };
      }
    }

    // 4. FREE KICK: 2-3 player wall at 9.15m for dangerous FKs; other opponents >= 9.15m away!
    if (r.kind === 'freekick') {
      const gx = goalXOf(r.side);
      const dir = dirOf(r.side);
      const fkDist = dist(r.spotX, r.spotY, gx, 34);
      if (sp.side !== r.side && sp.role !== 'GK') {
        const oppList = teamOf(sim, sp.side)
          .filter((p) => p.role !== 'GK' && active(ctx, p))
          .sort((a, c) => dist(a.x, a.y, r.spotX, r.spotY) - dist(c.x, c.y, r.spotX, r.spotY));
        const rank = oppList.findIndex((p) => p.id === sp.id);
        const wallCount = fkDist <= 30 && Math.abs(r.spotY - 34) <= 18 ? 3 : fkDist <= 38 ? 2 : 1;
        if (rank >= 0 && rank < wallCount) {
          const ux = (gx - r.spotX) / Math.max(1, fkDist);
          const uy = (34 - r.spotY) / Math.max(1, fkDist);
          const px = -uy;
          const py = ux;
          const spread = (rank - (wallCount - 1) / 2) * 1.15;
          return {
            x: clamp(r.spotX + ux * 9.3 + px * spread, 2, 98),
            y: clamp(r.spotY + uy * 9.3 + py * spread, 2, 66),
            urgency: 0.92
          };
        }
        // Keep all other defending outfielders >= 9.15m away from the ball
        if (atkCoord(r.side, r.spotX) > 60) {
          const bx = clamp(gx - dir * (6 + (sp.slot % 4) * 2.4), 3, 97);
          const by = clamp(34 + ((sp.slot % 5) - 2) * 4.5, 6, 62);
          if (dist(bx, by, r.spotX, r.spotY) >= 9.5) return { x: bx, y: by, urgency: 0.8 };
        }
      } else if (sp.side === r.side && sp.role !== 'GK' && atkCoord(r.side, r.spotX) > 60) {
        if (sp.role === 'FWD' || sp.slot >= 7) {
          return {
            x: clamp(gx - dir * (7 + (sp.slot % 4) * 2.5), 3, 97),
            y: clamp(34 + ((sp.slot % 5) - 2) * 4.2, 6, 62),
            urgency: 0.8
          };
        }
      }
      return { ...shape, urgency: 0.65 };
    }

    // 5. GOAL KICK: Defending CBs/FBs split wide; opposing players strictly outside penalty box!
    if (r.kind === 'goalkick') {
      const ownX = ownGoalXOf(r.side);
      const dir = dirOf(r.side);
      if (sp.side === r.side && sp.role === 'DEF') {
        const wideY = sp.slot % 2 === 0 ? 18 : 50;
        const dx = sp.slot <= 2 ? 12.5 : 17.5;
        return { x: clamp(ownX + dir * dx, 4, 96), y: clamp(wideY + (sp.slot - 2) * 2.2, 7, 61), urgency: 0.78 };
      }
      if (sp.side !== r.side && sp.role !== 'GK') {
        const minOut = 18.8;
        const curAtk = atkCoord(r.side, sp.x);
        if (curAtk < minOut) {
          return { x: clamp(ownX + dir * minOut, 4, 96), y: clamp(sp.anchorY, 8, 60), urgency: 0.82 };
        }
      }
      return { ...shape, urgency: 0.65 };
    }

    return { ...shape, urgency: 0.62 };
  }

  const owner = byId(sim, b.ownerId);
  if (b.mode === 'owned' && owner) {
    if (sp.id === owner.id) {
      if (dist(sp.x, sp.y, b.x, b.y) > 1.7) {
        return { x: b.x, y: b.y, urgency: 0.97 }; // collect a heavy touch first
      }
      // dribble toward goal, veering away from nearest defender / touchline
      const dir = dirOf(sp.side);
      let ty = sp.y + (34 - sp.y) * 0.25;
      const near = teamOf(sim, sp.side === 'home' ? 'away' : 'home')
        .filter((p) => p.role !== 'GK')
        .sort((a, c) => dist(a.x, a.y, sp.x, sp.y) - dist(c.x, c.y, sp.x, sp.y))[0];
      if (near && dist(near.x, near.y, sp.x, sp.y) < 7) {
        ty += sp.y < near.y ? -6 : 6;
      }
      const wideCarrier = Math.abs(sp.y - 34) > 22 && atkCoord(sp.side, sp.x) > 62;
      const tx = sp.x + dir * 16;
      // REQ-G4: inverted winger arcs inside onto his strong foot;
      // speedster stays wide and knocks it past his man.
      if (sp.tendency === 'cut_inside' && atkCoord(sp.side, sp.x) > 55 && Math.abs(sp.y - 34) > 7) {
        return {
          x: clamp(sp.x + dir * 13, 2, 98),
          y: clamp(34 + (sp.y < 34 ? -9.5 : 9.5), 3, 65),
          urgency: 1.02
        };
      }
      if (sp.tendency === 'speedster' && Math.abs(sp.y - 34) > 16) {
        return {
          x: clamp(tx, 2, 98),
          y: clamp(sp.y, 3, 65),
          urgency: 1.1
        };
      }
      return {
        x: clamp(tx, 2, 98),
        y: clamp(wideCarrier ? sp.y : ty, 3, 65),
        urgency: sp.role === 'GK' ? 0.4 : 1
      };
    }
    if (sp.id === sim.presserId) {
      // close down with anticipation of the carrier's run
      return { x: owner.x + owner.vx * 0.45, y: owner.y + owner.vy * 0.45, urgency: 1.12 };
    }
    if (sp.id === sim.lockId) {
      const outlet = teamOf(sim, owner.side)
        .filter((m) => m.id !== owner.id && m.role === 'DEF')
        .sort((a, c) => dist(a.x, a.y, owner.x, owner.y) - dist(c.x, c.y, owner.x, owner.y))[0];
      if (outlet) return { x: outlet.x, y: outlet.y, urgency: 0.95 };
    }
    if (sp.id === sim.coverId && (qEdge(sim, sp.side) > 1.6 || possessionShare(ctx, sp.side) < 0.32)) {
      // stronger / ball-starved side double-teams the carrier instead of screening
      return { x: owner.x - owner.vx * 0.3, y: owner.y - owner.vy * 0.3, urgency: 1.08 };
    }
    if (sp.id === sim.coverId) {
      // screen the forward passing lane
      const dir = dirOf(owner.side);
      return {
        x: clamp(owner.x + dir * 4.5, 2, 98),
        y: owner.y + (34 - owner.y) * 0.18,
        urgency: 0.92
      };
    }
    const urgency = sim.lastOwnerSide === sp.side ? 0.75 : 0.68;
    return { ...shape, urgency };
  }

  if (b.mode === 'flight' || b.mode === 'loose') {
    // REQ-E4 receiver comes to meet the ball （迎球）: predict where the
    // rolling/lofted ball will be when he can reach it and step toward
    // it, rather than waiting on the pass target for a defender to nip in.
    if (b.receiverId === sp.id) {
      const ballSpeed = Math.hypot(b.vx, b.vy);
      const distToBall = dist(sp.x, sp.y, b.x, b.y);
      const meetT = clamp(distToBall / 9, 0.1, 0.9);
      // Ball decelerates as it rolls; meeting point is short of target.
      const travel = Math.max(0, ballSpeed * meetT - 1.6 * meetT * meetT);
      const ux = ballSpeed > 0.5 ? b.vx / ballSpeed : 0;
      const uy = ballSpeed > 0.5 ? b.vy / ballSpeed : 0;
      const meetX = b.x + ux * travel;
      const meetY = b.y + uy * travel;
      const underHit = dist(b.x, b.y, b.targetX, b.targetY) > 6 && ballSpeed < 9;
      return {
        x: clamp(underHit ? meetX : (meetX + b.targetX) / 2, 1, 99),
        y: clamp(underHit ? meetY : (meetY + b.targetY) / 2, 1, 67),
        urgency: 0.99
      };
    }
    // defenders anticipate the pass: nearest two close the receiver down
    if (b.kind === 'pass' && b.receiverId && sp.side !== b.lastTouchSide && sp.role !== 'GK') {
      const mates = teamOf(sim, sp.side)
        .filter((p) => p.role !== 'GK' && active(ctx, p))
        .sort((a, c) => dist(a.x, a.y, b.targetX, b.targetY) - dist(c.x, c.y, b.targetX, b.targetY));
      if (mates[0]?.id === sp.id) {
        return { x: clamp(b.targetX, 1, 99), y: clamp(b.targetY, 1, 67), urgency: 1.05 };
      }
      if (mates[1]?.id === sp.id) {
        return {
          x: clamp(b.targetX + dirOf(b.lastTouchSide!) * 5, 1, 99),
          y: clamp(b.targetY + (34 - b.targetY) * 0.25, 1, 67),
          urgency: 0.95
        };
      }
    }
    // GK dive / claim
    if (sp.role === 'GK' && b.lastTouchSide !== sp.side) {
      if (b.kind === 'shot' && b.gkReactT <= 0) {
        const gx = ownGoalXOf(sp.side);
        const tCross = Math.abs(b.vx) > 1 ? Math.abs((gx - b.x) / b.vx) : 0.4;
        const crossY = clamp(b.y + b.vy * Math.min(tCross, 1), GOAL_Y0 - 1, GOAL_Y1 + 1);
        sp.diveT = 0.55;
        return { x: gx + dirOf(sp.side) * 1.6, y: crossY, urgency: 1 };
      }
      if (b.kind === 'cross') {
        sp.diveT = Math.max(sp.diveT, 0.4); // committed claim burst
        return { x: b.targetX, y: b.targetY, urgency: 1.15 };
      }
      return { ...shape, urgency: 0.7 };
    }
    // nearest two per side chase loose / clearance balls
    if (b.mode === 'loose' || b.kind === 'clearance' || (b.kind === 'cross' && b.z < 1.1)) {
      const mates = teamOf(sim, sp.side)
        .filter((p) => active(ctx, p))
        .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
      if (mates[0]?.id === sp.id || mates[1]?.id === sp.id) {
        return { x: b.x + b.vx * 0.35, y: b.y + b.vy * 0.35, urgency: 0.97 + qEdge(sim, sp.side) * 0.035 };
      }
    }
    // cross: attack / defend the landing zone
    if (b.kind === 'cross' && sp.role !== 'GK') {
      const inBox = Math.abs(b.targetX - goalXOf(b.lastTouchSide!)) < 20;
      if (inBox && (sp.role === 'FWD' || sp.role === 'DEF' || sp.slot >= 7)) {
        return {
          x: b.targetX + ((sp.slot % 3) - 1) * 2.4,
          y: b.targetY + ((sp.slot % 4) - 1.5) * 2.6,
          urgency: 0.92
        };
      }
    }
    return { ...shape, urgency: 0.62 };
  }
  return { ...shape, urgency: 0.55 };
}

export function stepSim(ctx: Ctx, dt: number = SIM_DT) {
  const { sim, state } = ctx;
  sim.time += dt;
  const modeKey = sim.restart
    ? `restart:${sim.restart.kind}/${sim.restart.stage}`
    : sim.ball.mode + (sim.ball.kind ? `:${sim.ball.kind}` : '');
  sim.modeTime[modeKey] = (sim.modeTime[modeKey] ?? 0) + dt;
  sim.clockMin += dt * MATCH_MIN_PER_VISUAL_SEC * (sim.restart || sim.celebrateT > 0 ? 0.22 : 1);
  sim.metrics.steps += 1;
  sim.shotCd.home = Math.max(0, sim.shotCd.home - dt);
  sim.shotCd.away = Math.max(0, sim.shotCd.away - dt);
  if (sim.ball.gkReactT > 0) sim.ball.gkReactT -= dt;

  // Decaying shot threat, kept for compatibility; the HUD-facing
  // momentum scalar is derived from the 5-minute windows below.
  sim.threat.home *= Math.exp(-dt * 0.05);
  sim.threat.away *= Math.exp(-dt * 0.05);
  // Possession time = ball owned or a pass/throw in flight. Dead ball,
  // restarts, shots and loose balls belong to nobody (REQ-F6: counting
  // restart/flight time inverted the possession-vs-strength relation).
  // Owned-ball time only: crediting pass flight inverted the relation
  // (weak teams' long slow passes accrued more "possession" than strong
  // teams' short circulation) — verified in REQ-F6 calibration.
  const possSide =
    !sim.restart && sim.ball.mode === 'owned'
      ? sim.lastOwnerSide
      : !sim.restart &&
          sim.ball.mode === 'flight' &&
          (sim.ball.kind === 'pass' || sim.ball.kind === 'throw')
        ? sim.ball.lastTouchSide
        : null;
  if (!sim.restart && sim.ball.mode === 'owned' && sim.lastOwnerSide) {
    sim.metrics.ownedTicksBySide[sim.lastOwnerSide] =
      (sim.metrics.ownedTicksBySide[sim.lastOwnerSide] ?? 0) + 1;
  }
  if (possSide === 'home') state.homePossessionTicks += 1;
  else if (possSide === 'away') state.awayPossessionTicks += 1;

  // Momentum: accumulate territory-weighted possession into the current
  // 5-minute window every step, so every window from kickoff has a real
  // signed value (the old signal only moved on shots/goals, leaving
  // shotless windows — e.g. a card-filled first 21 minutes — blank).
  // Weight grows quadratically toward the opponent's goal: sterile
  // own-third circulation barely registers, final-third pressure does.
  if (possSide) {
    const prog = atkCoord(possSide, sim.ball.x) / PITCH_W;
    const weight = 0.3 + prog * prog * 2.0;
    addMomentum(sim, possSide, weight * dt * MATCH_MIN_PER_VISUAL_SEC * 0.42, true);
  }
  // Encode the current window's territory balance into the scalar the
  // HUD samples once per minute (its bar value adds meanMomentum/40 on
  // top of shot/xG deltas). Samples inside a window see the cumulative
  // balance grow, so the scale compensates for that averaging; the
  // current window is therefore live from its first minute.
  const curWindow = momentumWindowAt(sim, sim.clockMin);
  state.momentum = clamp(
    Math.round((curWindow.homeTerritory - curWindow.awayTerritory) * 34),
    -100,
    100
  );

  sim.roleT -= dt;
  if (sim.roleT <= 0) {
    sim.roleT = 0.25;
    computeRoles(ctx);
  }

  // celebration then kickoff restart (ball fetched, never teleported)
  if (sim.celebrateT > 0) {
    sim.celebrateT -= dt;
    if (sim.celebrateT <= 0 && sim.pendingKickoffSide) {
      const side = sim.pendingKickoffSide;
      sim.pendingKickoffSide = null;
      startRestart(ctx, 'kickoff', side, 50, 34);
    }
  }

  // restart progression (briefly hold during sim-time disputeT so players gather
  // around the referee before the taker runs to the penalty/free-kick spot!)
  if ((sim.disputeT ?? 0) > 0) {
    sim.disputeT = Math.max(0, (sim.disputeT ?? 0) - dt);
  }
  const disputeHold = (sim.disputeT ?? 0) > 0;
  if (sim.restart && !disputeHold) {
    const r = sim.restart;
    const taker = byId(sim, r.takerId);
    const fetcher = byId(sim, r.fetcherId ?? r.takerId) ?? taker;
    if (taker && fetcher) {
      if (r.stage === 'fetch') {
        if (dist(fetcher.x, fetcher.y, sim.ball.x, sim.ball.y) < 3.4) {
          gainPossession(ctx, fetcher, 'restart_fetch');
          sim.ball.mode = 'owned';
          r.stage = 'carry';
        }
      } else if (r.stage === 'carry') {
        if (sim.ball.mode !== 'owned' || sim.ball.ownerId !== fetcher.id) {
          if (dist(fetcher.x, fetcher.y, sim.ball.x, sim.ball.y) < 2.8) {
            gainPossession(ctx, fetcher, 'restart_fetch');
          }
        } else if (
          dist(sim.ball.x, sim.ball.y, r.spotX, r.spotY) < 3.2 &&
          dist(taker.x, taker.y, r.spotX, r.spotY) < 3.4
        ) {
          r.stage = 'settle';
          r.settleT = r.kind === 'corner' || r.kind === 'penalty' ? 0.5 : 0.15;
          taker.vx *= 0.3;
          taker.vy *= 0.3;
        }
      } else {
        r.settleT -= dt;
        // ball placed at spot by taker's feet (continuous: dribbled there)
        if (r.settleT <= 0) executeRestart(ctx);
      }
    }
  }

  // carrier decisions
  const owner = byId(sim, sim.ball.ownerId);
  if (owner && sim.ball.mode === 'owned' && !sim.restart && sim.celebrateT <= 0) {
    owner.decideT -= dt;
    // Can't play a pass/shot until the ball is actually under control.
    if (dist(owner.x, owner.y, sim.ball.x, sim.ball.y) > 2.3) {
      owner.decideT = Math.max(owner.decideT, 0.08);
    } else if (owner.decideT <= 0 && active(ctx, owner)) {
      carrierDecision(ctx, owner);
    }
  }

  stepTackles(ctx);

  // move players
  for (const sp of sim.players) {
    sp.tackleCd = Math.max(0, sp.tackleCd - dt);
    sp.headerCd = Math.max(0, sp.headerCd - dt);
    sp.diveT = Math.max(0, sp.diveT - dt);
    if (!active(ctx, sp)) continue;
    const tgt = playerTarget(ctx, sp);
    const urgency =
      sp.diveT > 0 ? 1.25 : tgt.urgency; // dive burst (still accel-limited)
    steer(ctx, sp, tgt.x, tgt.y, Math.min(urgency, 1.15), dt);
    const px = sp.x;
    const py = sp.y;
    sp.x = clamp(sp.x + sp.vx * dt, 0.4, 99.6);
    sp.y = clamp(sp.y + sp.vy * dt, 0.4, 67.6);
    const step = dist(px, py, sp.x, sp.y);
    if (step > sim.metrics.maxPlayerStep) sim.metrics.maxPlayerStep = step;
    if (step > 0.85) sim.metrics.teleports += 1; // >17 m/s at 20Hz
  }
  // separation (soft, positional nudge within step budget)
  for (let i = 0; i < sim.players.length; i++) {
    for (let j = i + 1; j < sim.players.length; j++) {
      const a = sim.players[i];
      const c = sim.players[j];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 0.85) {
        const push = ((0.85 - d) / 2) * 0.5;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        c.x += (dx / d) * push;
        c.y += (dy / d) * push;
      }
    }
  }

  stepBall(ctx, dt);
  const ballSpeed = Math.hypot(sim.ball.vx, sim.ball.vy, sim.ball.vz);
  if (ballSpeed > sim.metrics.maxBallSpeed) sim.metrics.maxBallSpeed = ballSpeed;

  syncToState(ctx);
}

function syncToState(ctx: Ctx) {
  const { sim, state } = ctx;
  for (const sp of sim.players) {
    const mp = mpOf(ctx, sp);
    if (!mp) continue;
    mp.x = sp.x;
    mp.y = sp.y;
    mp.z = sp.diveT > 0 ? 0.35 : 0;
    mp.targetX = sp.anchorX;
    mp.targetY = sp.anchorY;
  }
  state.ballX = sim.ball.x;
  state.ballY = sim.ball.y;
  state.ballZ = sim.ball.z;
  state.ballTargetX = sim.ball.targetX;
  state.ballTargetY = sim.ball.targetY;
  state.ballCarrierId = sim.ball.mode === 'owned' ? sim.ball.ownerId : null;
  if (sim.ball.mode === 'flight' && state.ballFlight) {
    const total = dist(sim.ball.fromX, sim.ball.fromY, sim.ball.targetX, sim.ball.targetY);
    const done = dist(sim.ball.fromX, sim.ball.fromY, sim.ball.x, sim.ball.y);
    state.ballFlight.progress = total > 0 ? clamp(done / total, 0, 1) : 1;
    state.ballFlight.toX = sim.ball.targetX;
    state.ballFlight.toY = sim.ball.targetY;
  } else if (sim.ball.mode !== 'flight') {
    state.ballFlight = null;
  }
  state.minute = Math.floor(sim.clockMin);
  state.tickInMinute = Math.floor((sim.clockMin % 1) * 3);
}

/** Advance the sim by visual seconds in fixed steps. */
export function advanceSim(ctx: Ctx, visualSeconds: number) {
  const steps = Math.max(1, Math.round(visualSeconds / SIM_DT));
  for (let i = 0; i < steps; i++) stepSim(ctx, SIM_DT);
}

export function beginKickoffRestart(ctx: Ctx, side: Side) {
  startRestart(ctx, 'kickoff', side, 50, 34);
}

export type { Ctx as SimCtx };
