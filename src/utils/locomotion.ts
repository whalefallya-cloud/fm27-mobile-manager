/**
 * Render-layer locomotion model (REQ-E1/E2 prototype).
 *
 * The match engine still decides positions on its coarse tick; this module
 * gives each rendered body a velocity, acceleration limits and a turn-rate
 * limit so movement between ticks looks like a person running instead of a
 * magnet sliding. It never feeds back into match results or statistics.
 *
 * Clip interface is deliberately resource-agnostic: when the Mixamo pack
 * arrives, only CLIP_NATURAL_SPEED / clip mapping in Match3D changes.
 */

export interface BodyState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Facing angle (radians, atan2 convention matching THREE rotation.y). */
  heading: number;
  initialized: boolean;
}

export interface BodyAttributes {
  pace: number; // 1..20
  acceleration: number; // 1..20
  agility: number; // 1..20
}

export function createBodyState(): BodyState {
  return { x: 0, z: 0, vx: 0, vz: 0, heading: 0, initialized: false };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Max run speed in world units/sec (pitch is 100x68 units). */
export function maxSpeedFor(attrs: BodyAttributes): number {
  return 3.4 + (clamp(attrs.pace, 1, 20) - 10) * 0.14;
}

/** Acceleration limit in units/sec^2. */
export function accelFor(attrs: BodyAttributes): number {
  return 4.2 + (clamp(attrs.acceleration, 1, 20) - 10) * 0.35;
}

/** Turn-rate limit in rad/sec; slower at sprint speed (turning radius). */
export function turnRateFor(attrs: BodyAttributes, speed: number): number {
  const base = 4.6 + (clamp(attrs.agility, 1, 20) - 10) * 0.22;
  return base / (1 + Math.max(0, speed - 1.6) * 0.38);
}

export interface StepBodyOptions {
  /** Desired facing when nearly stationary (e.g. toward the ball). */
  idleFacing?: number;
  /** Neighbour positions for separation steering. */
  neighbours?: { x: number; z: number }[];
  /** Time scale of the simulation (match speed multiplier). */
  timeScale?: number;
}

/**
 * Advance one body toward a target point for dt seconds.
 * - Arrive steering: desired speed scales down inside the braking radius.
 * - Velocity change is acceleration-limited (no instant starts/stops).
 * - Heading turns at a limited rate; at speed the body faces its velocity,
 *   when slow it faces `idleFacing` (the ball).
 * - Separation: gentle push away from neighbours closer than ~1.1 units.
 * - Teleport guard: targets farther than 16 units snap (kickoff resets).
 */
export function stepBody(
  body: BodyState,
  targetX: number,
  targetZ: number,
  dt: number,
  attrs: BodyAttributes,
  opts: StepBodyOptions = {}
): { speed: number; heading: number } {
  const timeScale = opts.timeScale ?? 1;
  const step = Math.min(dt, 0.05) * timeScale;
  if (!body.initialized || Math.hypot(targetX - body.x, targetZ - body.z) > 16) {
    body.x = targetX;
    body.z = targetZ;
    body.vx = 0;
    body.vz = 0;
    body.initialized = true;
    return { speed: 0, heading: body.heading };
  }
  if (step <= 0) {
    return { speed: Math.hypot(body.vx, body.vz), heading: body.heading };
  }

  const dx = targetX - body.x;
  const dz = targetZ - body.z;
  const dist = Math.hypot(dx, dz);
  const maxSpeed = maxSpeedFor(attrs) * Math.max(1, timeScale * 0.85);
  // Braking radius grows with speed so arrivals decelerate instead of orbiting.
  const curSpeed = Math.hypot(body.vx, body.vz);
  const brakeRadius = 1.2 + curSpeed * 0.55;
  const desiredSpeed = dist < 0.05 ? 0 : maxSpeed * clamp(dist / brakeRadius, 0.12, 1);
  let desiredVx = dist > 0.001 ? (dx / dist) * desiredSpeed : 0;
  let desiredVz = dist > 0.001 ? (dz / dist) * desiredSpeed : 0;

  // Separation steering.
  if (opts.neighbours) {
    for (const n of opts.neighbours) {
      const sx = body.x - n.x;
      const sz = body.z - n.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < 1.15) {
        const push = (1.15 - sd) * 2.4;
        desiredVx += (sx / sd) * push;
        desiredVz += (sz / sd) * push;
      }
    }
  }

  // Acceleration-limited velocity change.
  const accel = accelFor(attrs) * Math.max(1, timeScale);
  const dvx = desiredVx - body.vx;
  const dvz = desiredVz - body.vz;
  const dv = Math.hypot(dvx, dvz);
  const maxDv = accel * step;
  if (dv > maxDv && dv > 0.001) {
    body.vx += (dvx / dv) * maxDv;
    body.vz += (dvz / dv) * maxDv;
  } else {
    body.vx = desiredVx;
    body.vz = desiredVz;
  }

  body.x += body.vx * step;
  body.z += body.vz * step;

  const speed = Math.hypot(body.vx, body.vz);
  const desiredHeading =
    speed > 0.85
      ? Math.atan2(body.vx, body.vz)
      : opts.idleFacing !== undefined
        ? opts.idleFacing
        : body.heading;
  let diff = desiredHeading - body.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = turnRateFor(attrs, speed) * step;
  body.heading += clamp(diff, -maxTurn, maxTurn);

  return { speed, heading: body.heading };
}

// ---------------------------------------------------------------------------
// Animation blending (REQ-E2)
// ---------------------------------------------------------------------------

export type LocoClip = 'idle' | 'walk' | 'jog' | 'run';

/**
 * Natural (authored) speed of each locomotion clip in world units/sec.
 * Estimated from clip stride/cycle for the current ocx_anims.glb set;
 * re-measure when Mixamo clips replace them. Playback rate = actual/natural.
 */
export const CLIP_NATURAL_SPEED: Record<LocoClip, number> = {
  idle: 0,
  walk: 1.15,
  jog: 2.15,
  run: 3.6
};

/** Speed anchors where each clip reaches full weight. */
const BLEND_ANCHORS: { clip: LocoClip; speed: number }[] = [
  { clip: 'idle', speed: 0 },
  { clip: 'walk', speed: 1.15 },
  { clip: 'jog', speed: 2.15 },
  { clip: 'run', speed: 3.6 }
];

/**
 * Continuous blend weights for a given speed: piecewise-linear between
 * anchors, always summing to 1. Replaces threshold hard-switching.
 */
export function blendWeights(speed: number): Record<LocoClip, number> {
  const w: Record<LocoClip, number> = { idle: 0, walk: 0, jog: 0, run: 0 };
  const s = Math.max(0, speed);
  if (s >= BLEND_ANCHORS[BLEND_ANCHORS.length - 1].speed) {
    w.run = 1;
    return w;
  }
  for (let i = 0; i < BLEND_ANCHORS.length - 1; i++) {
    const a = BLEND_ANCHORS[i];
    const b = BLEND_ANCHORS[i + 1];
    if (s >= a.speed && s <= b.speed) {
      const t = b.speed === a.speed ? 0 : (s - a.speed) / (b.speed - a.speed);
      w[a.clip] = 1 - t;
      w[b.clip] = t;
      return w;
    }
  }
  w.idle = 1;
  return w;
}

/** Playback rate so planted feet match ground speed (stride matching). */
export function strideTimeScale(clip: LocoClip, speed: number, animSpeedMult = 1): number {
  const natural = CLIP_NATURAL_SPEED[clip];
  if (natural <= 0) return 1;
  return clamp((speed / natural) * animSpeedMult, 0.55, 1.9);
}

/**
 * Kick placeholder pulse (Mixamo kick clip pending): 0 at wind-up start,
 * peaks at the contact frame (progress ~0.18 of the flight), decays through
 * follow-through. Returns swing amplitude 0..1 and a phase label.
 */
export function kickPulse(flightProgress: number): { swing: number; contact: boolean } {
  const contactAt = 0.18;
  if (flightProgress < 0 || flightProgress > 0.75) return { swing: 0, contact: false };
  const swing =
    flightProgress <= contactAt
      ? Math.sin((flightProgress / contactAt) * (Math.PI / 2))
      : Math.cos(((flightProgress - contactAt) / 0.57) * (Math.PI / 2));
  return { swing: clamp(swing, 0, 1), contact: Math.abs(flightProgress - contactAt) < 0.06 };
}
