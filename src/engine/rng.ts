/**
 * REQ-A3 种子随机数 — single seedable RNG stream for the whole engine.
 *
 * Every engine/data random draw goes through `rng()` (mulberry32). The
 * world seed + stream position (state + draw count) are stored on
 * GameState.rng and restored before any mutation, so the same seed
 * replays the same match / the same week item-for-item.
 *
 * UI-only visual randomness (Match3D crowd/particle jitter, sound.ts
 * noise buffers) is exempt: it never feeds back into game state.
 */

export interface RngSnapshot {
  seed: number;
  state: number;
  draws: number;
  /** Registered auxiliary stream state (e.g. commentary shuffle bags). */
  extras?: Record<string, unknown>;
}

interface StreamStateHook {
  get: () => unknown;
  set: (value: unknown) => void;
}
const streamStateHooks = new Map<string, StreamStateHook>();

/** Register module-level deterministic state into the RNG snapshot. */
export function registerStreamState(name: string, hook: StreamStateHook): void {
  streamStateHooks.set(name, hook);
}

let seedValue = 0x9e3779b9;
let stateValue = 0x9e3779b9;
let drawCount = 0;

export function seedRng(seed: number): void {
  seedValue = seed >>> 0 || 0x9e3779b9;
  stateValue = seedValue;
  drawCount = 0;
  for (const hook of streamStateHooks.values()) hook.set(undefined);
}

/** Drop-in replacement for rng(): uniform in [0, 1). */
export function rng(): number {
  drawCount += 1;
  stateValue = (stateValue + 0x6d2b79f5) >>> 0;
  let t = stateValue;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function getRngSnapshot(): RngSnapshot {
  const extras: Record<string, unknown> = {};
  for (const [name, hook] of streamStateHooks) extras[name] = hook.get();
  return { seed: seedValue, state: stateValue, draws: drawCount, extras };
}

export function restoreRng(snapshot: RngSnapshot | undefined | null): void {
  if (!snapshot || typeof snapshot.state !== 'number') return;
  seedValue = snapshot.seed >>> 0 || 0x9e3779b9;
  stateValue = snapshot.state >>> 0;
  drawCount = snapshot.draws | 0;
  for (const [name, hook] of streamStateHooks) hook.set(snapshot.extras?.[name]);
}

/** Run fn on an isolated stream seeded by `seed`, restoring the outer one. */
export function withSeed<T>(seed: number, fn: () => T): T {
  const outer = getRngSnapshot();
  seedRng(seed);
  try {
    return fn();
  } finally {
    restoreRng(outer);
  }
}

/** Deterministic sub-seed for a labelled stream (e.g. one fixture). */
export function forkSeed(label: string): number {
  let h = seedValue ^ 0x811c9dc5;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0 || 1;
}

/** Fresh entropy for a brand-new world; the value is recorded in the save. */
export function freshWorldSeed(): number {
  try {
    const buf = new Uint32Array(1);
    globalThis.crypto?.getRandomValues(buf);
    if (buf[0]) return buf[0] >>> 0;
  } catch {
    /* fall through */
  }
  return (Date.now() ^ 0x85ebca6b) >>> 0 || 1;
}

/**
 * Sync helpers used at mutation boundaries: restore the stream from the
 * save before mutating, write the advanced position back afterwards.
 */
let syncDepth = 0;

export function beginRngFromState(state: { rng?: RngSnapshot }): void {
  // Nested begins (App mutator -> advanceDay) must not rewind the live
  // stream to the snapshot taken before the outer mutation started.
  if (syncDepth === 0) {
    if (state.rng) restoreRng(state.rng);
    else seedRng(freshWorldSeed());
  }
  syncDepth += 1;
}

export function commitRngToState(state: { rng?: RngSnapshot }): void {
  state.rng = getRngSnapshot();
  syncDepth = Math.max(0, syncDepth - 1);
}

/** Drop sync nesting (loading another save / starting a new world). */
export function resetRngSync(): void {
  syncDepth = 0;
}

/** Debug export (REQ-A3): seed, stream position and the world event log. */
export function exportDebugBundle(state: {
  rng?: RngSnapshot;
  season: number;
  currentDate: string;
  userClubId: string;
  worldEvents?: unknown[];
  news?: { date: string; title: string; category: string }[];
}): string {
  return JSON.stringify(
    {
      exportedFrom: 'football-manager-mobile debug bundle (REQ-A3)',
      seed: state.rng?.seed ?? null,
      rngState: state.rng?.state ?? null,
      rngDraws: state.rng?.draws ?? null,
      season: state.season,
      currentDate: state.currentDate,
      userClubId: state.userClubId,
      worldEvents: state.worldEvents ?? [],
      recentNews: (state.news ?? []).slice(0, 100).map((n) => ({
        date: n.date,
        category: n.category,
        title: n.title
      }))
    },
    null,
    2
  );
}
