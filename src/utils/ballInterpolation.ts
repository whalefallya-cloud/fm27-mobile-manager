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
  elapsedSec: number,
  carrierPosOverride?: { x: number; y: number } | null
): { x: number; y: number; z: number } {
  const a = clamp01(alpha);

  // 1. Analytic ball flight (zero stair-stepping on X, Y, or Z altitude!)
  if (curr.ballFlight) {
    const fl = curr.ballFlight;
    const step = 1 / Math.max(1, fl.durationTicks);
    const sameFlight =
      prev?.ballFlight &&
      prev.ballFlight.fromX === fl.fromX &&
      prev.ballFlight.fromY === fl.fromY &&
      prev.ballFlight.recipientId === fl.recipientId;
    const prevProg = sameFlight ? prev!.ballFlight!.progress : Math.max(0, fl.progress - step);
    const t = clamp01(prevProg + (fl.progress - prevProg) * a);

    // Ground passes decelerate naturally under turf friction; lofted balls travel linearly with parabolic arc
    const u = fl.isLofted ? t : 1 - (1 - t) * (1 - t);
    const dist = Math.hypot(fl.toX - fl.fromX, fl.toY - fl.fromY);
    const x = fl.fromX + (fl.toX - fl.fromX) * u;
    const y = fl.fromY + (fl.toY - fl.fromY) * u;
    const z = fl.isLofted ? Math.sin(t * Math.PI) * Math.min(3.4, dist * 0.11) : 0;
    return { x, y, z };
  }

  // 2. Dribble lock: glue ball gently ahead of interpolated carrier feet
  if (curr.ballCarrierId) {
    if (carrierPosOverride) {
      const dir = curr.possessionSide === 'home' ? 1 : -1;
      const bob = Math.sin(elapsedSec * 8.5) * 0.18;
      return {
        x: carrierPosOverride.x + dir * (0.95 + bob),
        y: carrierPosOverride.y + Math.cos(elapsedSec * 5.2) * 0.12,
        z: 0
      };
    }
    const carrier =
      curr.homePlayers.find((p) => p.playerId === curr.ballCarrierId) ??
      curr.awayPlayers.find((p) => p.playerId === curr.ballCarrierId);
    if (carrier) {
      const pos = sampleInterpolatedPlayer(prev, carrier, a);
      const dir = curr.possessionSide === 'home' ? 1 : -1;
      const bob = Math.sin(elapsedSec * 8.5) * 0.18;
      return {
        x: pos.x + dir * (0.95 + bob),
        y: pos.y + Math.cos(elapsedSec * 5.2) * 0.12,
        z: 0
      };
    }
  }

  // 3. Fallback linear interpolation with teleport guard
  if (!prev) return { x: curr.ballX, y: curr.ballY, z: curr.ballZ };
  const dist = Math.hypot(curr.ballX - prev.ballX, curr.ballY - prev.ballY);
  if (dist > 22) return { x: curr.ballX, y: curr.ballY, z: curr.ballZ };
  return {
    x: prev.ballX + (curr.ballX - prev.ballX) * a,
    y: prev.ballY + (curr.ballY - prev.ballY) * a,
    z: prev.ballZ + (curr.ballZ - prev.ballZ) * a
  };
}
