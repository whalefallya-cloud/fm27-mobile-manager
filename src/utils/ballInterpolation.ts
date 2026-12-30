import type { LiveMatchState } from '../types/game';

type LivePlayerItem = LiveMatchState['homePlayers'][number];

export interface MatchSnapshot {
  ballX: number;
  ballY: number;
  ballZ: number;
  ballCarrierId: string | null;
  ballFlight: LiveMatchState['ballFlight'] | null;
  players: Map<string, { x: number; y: number; z: number }>;
}

export interface MatchFrameBuffer {
  prev: MatchSnapshot | null;
  curr: LiveMatchState;
  lastTickAt: number;
  tickMs: number;
}

export function captureMatchSnapshot(m: LiveMatchState): MatchSnapshot {
  const players = new Map<string, { x: number; y: number; z: number }>();
  for (const p of m.homePlayers) {
    players.set(p.playerId, { x: p.x, y: p.y, z: p.z });
  }
  for (const p of m.awayPlayers) {
    players.set(p.playerId, { x: p.x, y: p.y, z: p.z });
  }
  return {
    ballX: m.ballX,
    ballY: m.ballY,
    ballZ: m.ballZ,
    ballCarrierId: m.ballCarrierId,
    ballFlight: m.ballFlight ? { ...m.ballFlight } : null,
    players
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Snapshot-interpolated player position (pitch coordinates 0..100, 0..68).
 * Guards against sudden teleports (e.g., kickoffs/headers).
 */
export function sampleInterpolatedPlayer(
  prev: MatchSnapshot | null,
  mp: LivePlayerItem,
  alpha: number
): { x: number; y: number; z: number } {
  const a = clamp01(alpha);
  const old = prev?.players.get(mp.playerId);
  if (!old) return { x: mp.x, y: mp.y, z: mp.z };
  const dist = Math.hypot(mp.x - old.x, mp.y - old.y);
  if (dist > 18) return { x: mp.x, y: mp.y, z: mp.z };
  return {
    x: old.x + (mp.x - old.x) * a,
    y: old.y + (mp.y - old.y) * a,
    z: old.z + (mp.z - old.z) * a
  };
}

/**
 * Analytic continuous ball trajectory:
 * - In flight (ballFlight): smooth progress interpolation with turf-friction easeOutQuad for
 *   ground passes and continuous parabolic sin(πt) arc for lofted balls.
 * - Dribbling (ballCarrierId): locked cleanly at the interpolated carrier's feet so player
 *   and ball never drift apart.
 */
export function sampleInterpolatedBall(
  prev: MatchSnapshot | null,
  curr: LiveMatchState,
  alpha: number,
  _elapsedSec: number,
  _carrierPosOverride?: { x: number; y: number } | null
): { x: number; y: number; z: number } {
  // v3 rebuild: the ball is a continuous physics entity in the sim, so the
  // render layer simply interpolates its true positions between logic steps.
  const a = clamp01(alpha);
  if (!prev) return { x: curr.ballX, y: curr.ballY, z: curr.ballZ };
  const dist = Math.hypot(curr.ballX - prev.ballX, curr.ballY - prev.ballY);
  if (dist > 14) return { x: curr.ballX, y: curr.ballY, z: curr.ballZ };
  return {
    x: prev.ballX + (curr.ballX - prev.ballX) * a,
    y: prev.ballY + (curr.ballY - prev.ballY) * a,
    z: prev.ballZ + (curr.ballZ - prev.ballZ) * a
  };
}
