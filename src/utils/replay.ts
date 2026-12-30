/**
 * REQ-G3 replay & highlights.
 *
 * The live modal records compact simulation-state snapshots into a ring
 * buffer (positions of ball + 22 players, score, clock). A highlight is
 * a window of those recorded frames — replay re-plays the recorded
 * states with interpolation between consecutive frames, so bodies move
 * exactly as they did live: no re-simulation, no teleporting, and the
 * goal you watch again is the goal that happened.
 */
import type { LiveMatchState } from '../types/game';

export interface ReplayPlayerFrame {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface ReplayFrame {
  /** Simulation visual-seconds clock (monotonic within the match). */
  t: number;
  minute: number;
  homeScore: number;
  awayScore: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballCarrierId: string | null;
  possessionSide: 'home' | 'away';
  players: ReplayPlayerFrame[];
}

export interface Highlight {
  id: string;
  minute: number;
  kind: 'goal' | 'penalty' | 'red' | 'var' | 'woodwork' | 'save' | 'manual';
  label: string;
  frames: ReplayFrame[];
}

/** Capture one compact frame from the live state. */
export function captureReplayFrame(state: LiveMatchState, t: number): ReplayFrame {
  const players: ReplayPlayerFrame[] = [];
  for (const p of state.homePlayers) {
    if (!p.subbedOut && !p.redCard) players.push({ id: p.playerId, x: p.x, y: p.y, z: p.z });
  }
  for (const p of state.awayPlayers) {
    if (!p.subbedOut && !p.redCard) players.push({ id: p.playerId, x: p.x, y: p.y, z: p.z });
  }
  return {
    t,
    minute: state.minute,
    homeScore: state.homeScore,
    awayScore: state.awayScore,
    ballX: state.ballX,
    ballY: state.ballY,
    ballZ: state.ballZ,
    ballCarrierId: state.ballCarrierId,
    possessionSide: state.possessionSide,
    players
  };
}

/**
 * Ring buffer of recent frames. Keeps the last `windowSec` visual
 * seconds so a goal can always rewind its build-up.
 */
export class ReplayBuffer {
  private frames: ReplayFrame[] = [];
  constructor(private windowSec = 16) {}

  push(frame: ReplayFrame): void {
    const last = this.frames[this.frames.length - 1];
    if (last && frame.t <= last.t) return; // clock only moves forward
    this.frames.push(frame);
    const cutoff = frame.t - this.windowSec;
    while (this.frames.length > 2 && this.frames[0].t < cutoff) this.frames.shift();
  }

  get length(): number {
    return this.frames.length;
  }

  get latestT(): number {
    return this.frames.length ? this.frames[this.frames.length - 1].t : 0;
  }

  /** Frames in [fromT, toT], for highlight capture. */
  slice(fromT: number, toT: number): ReplayFrame[] {
    return this.frames.filter((f) => f.t >= fromT && f.t <= toT);
  }

  /** The last `seconds` of play (manual replay trigger). */
  lastSeconds(seconds: number): ReplayFrame[] {
    if (!this.frames.length) return [];
    return this.slice(this.latestT - seconds, this.latestT);
  }

  clear(): void {
    this.frames = [];
  }
}

/**
 * Sample the recorded frames at time t, interpolating between the two
 * neighbouring recorded states. Because consecutive recorded frames are
 * one sim tick apart, interpolated motion is continuous by construction.
 */
export function sampleReplay(frames: ReplayFrame[], t: number): ReplayFrame | null {
  if (!frames.length) return null;
  if (t <= frames[0].t) return frames[0];
  const last = frames[frames.length - 1];
  if (t >= last.t) return last;
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const span = b.t - a.t;
  const k = span > 0 ? (t - a.t) / span : 0;
  const bById = new Map(b.players.map((p) => [p.id, p]));
  return {
    t,
    minute: k < 0.5 ? a.minute : b.minute,
    homeScore: k < 0.5 ? a.homeScore : b.homeScore,
    awayScore: k < 0.5 ? a.awayScore : b.awayScore,
    ballX: a.ballX + (b.ballX - a.ballX) * k,
    ballY: a.ballY + (b.ballY - a.ballY) * k,
    ballZ: a.ballZ + (b.ballZ - a.ballZ) * k,
    ballCarrierId: k < 0.5 ? a.ballCarrierId : b.ballCarrierId,
    possessionSide: k < 0.5 ? a.possessionSide : b.possessionSide,
    players: a.players.map((p) => {
      const q = bById.get(p.id);
      if (!q) return p;
      return {
        id: p.id,
        x: p.x + (q.x - p.x) * k,
        y: p.y + (q.y - p.y) * k,
        z: p.z + (q.z - p.z) * k
      };
    })
  };
}

/** Largest per-frame body displacement in a frame list (teleport guard). */
export function maxFrameStep(frames: ReplayFrame[]): number {
  let max = 0;
  for (let i = 1; i < frames.length; i++) {
    const prev = new Map(frames[i - 1].players.map((p) => [p.id, p]));
    for (const p of frames[i].players) {
      const q = prev.get(p.id);
      if (q) max = Math.max(max, Math.hypot(p.x - q.x, p.y - q.y));
    }
    max = Math.max(
      max,
      Math.hypot(frames[i].ballX - frames[i - 1].ballX, frames[i].ballY - frames[i - 1].ballY)
    );
  }
  return max;
}

/**
 * Build a renderable match state for one replay frame: identity, kits
 * and squads come from the live state; positions, ball, score and clock
 * come from the recording.
 */
export function buildReplayState(
  base: LiveMatchState,
  frame: ReplayFrame
): LiveMatchState {
  const byId = new Map(frame.players.map((p) => [p.id, p]));
  const place = (list: LiveMatchState['homePlayers']) =>
    list.map((mp) => {
      const f = byId.get(mp.playerId);
      return f ? { ...mp, x: f.x, y: f.y, z: f.z } : { ...mp };
    });
  return {
    ...base,
    minute: frame.minute,
    homeScore: frame.homeScore,
    awayScore: frame.awayScore,
    ballX: frame.ballX,
    ballY: frame.ballY,
    ballZ: frame.ballZ,
    ballCarrierId: frame.ballCarrierId,
    ballFlight: null,
    possessionSide: frame.possessionSide,
    homePlayers: place(base.homePlayers),
    awayPlayers: place(base.awayPlayers),
    lastEventFlash: undefined,
    matchCue: undefined
  };
}

/** Replay camera angles, cycled through a highlight (multi-angle). */
export const REPLAY_ANGLES = ['broadcast', 'goal', 'sideline'] as const;
export type ReplayAngle = (typeof REPLAY_ANGLES)[number];

/** Which angle shows at replay progress 0..1 (three cuts per highlight). */
export function replayAngleAt(progress: number): ReplayAngle {
  if (progress < 0.45) return 'broadcast';
  if (progress < 0.78) return 'goal';
  return 'sideline';
}
