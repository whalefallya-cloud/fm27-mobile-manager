/**
 * Procedural sound engine (REQ-G1, expanded per wang 2026-12-29).
 *
 * Everything is synthesized with WebAudio — no audio files, no downloads:
 * referee whistle, kick thump, post clang, save thump, UI clicks, inbox
 * chime, negotiation/board feedback. (Crowd bed / cheers / booing were
 * removed at wang's request, 2026-12-29.)
 *
 * Browser policy: the AudioContext is only created/resumed after a user
 * gesture via unlockSound(). All entry points are safe no-ops before that.
 */
import { loadUserPreferences } from './userPreferences';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let lastUiClickAt = 0;

function prefs() {
  const p = loadUserPreferences();
  return {
    enabled: p.soundEnabled ?? true,
    volume: Math.max(0, Math.min(1, p.soundVolume ?? 0.5))
  };
}

/** Create/resume the context. Must be called from a user gesture. */
export function unlockSound(): void {
  try {
    if (!prefs().enabled) return;
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = prefs().volume * 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    if (master) master.gain.value = prefs().volume * 0.9;
  } catch {
    // Audio unavailable (SSR/tests/old webview): stay silent.
  }
}

export function refreshSoundVolume(): void {
  try {
    if (ctx && master) {
      master.gain.setTargetAtTime(prefs().enabled ? prefs().volume * 0.9 : 0, ctx.currentTime, 0.05);
    }
  } catch {
    /* noop */
  }
}

function ready(): boolean {
  return Boolean(ctx && master && prefs().enabled && ctx.state === 'running');
}

function noiseBuffer(seconds: number): AudioBuffer | null {
  if (!ctx) return null;
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    // Pinkish noise: integrate white noise lightly for a soft rumble.
    const white = Math.random() * 2 - 1;
    last = last * 0.94 + white * 0.06;
    data[i] = last * 3.2;
  }
  return buf;
}

function burst(opts: {
  dur: number;
  gain: number;
  freq: number;
  q?: number;
  type?: BiquadFilterType;
  attack?: number;
}): void {
  if (!ready() || !ctx || !master) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(opts.dur + 0.1);
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.frequency.value = opts.freq;
  filter.Q.value = opts.q ?? 0.7;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  const attack = opts.attack ?? 0.02;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
  src.connect(filter).connect(g).connect(master);
  src.start();
  src.stop(t + opts.dur + 0.1);
}

function tone(opts: {
  freq: number;
  endFreq?: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
  delay?: number;
}): void {
  if (!ready() || !ctx || !master) return;
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? 'sine';
  const t = ctx.currentTime + (opts.delay ?? 0);
  osc.frequency.setValueAtTime(opts.freq, t);
  if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(opts.endFreq, t + opts.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + opts.dur + 0.05);
}

// ---------------------------------------------------------------------------
// Match events (no crowd sounds: whistle / kick / post / save only)
// ---------------------------------------------------------------------------

export function playWhistle(times = 1): void {
  for (let i = 0; i < times; i++) {
    tone({ freq: 2350, endFreq: 2250, dur: times > 1 ? 0.32 : 0.55, gain: 0.06, type: 'square', delay: i * 0.42 });
    burst({ dur: 0.3, gain: 0.015, freq: 2400, q: 6 });
  }
}

export function playKick(power = 0.5): void {
  tone({ freq: 130, endFreq: 55, dur: 0.14, gain: 0.12 + power * 0.14 });
  burst({ dur: 0.07, gain: 0.05 + power * 0.05, freq: 900, q: 0.8 });
}

export function playPost(): void {
  tone({ freq: 1180, dur: 0.7, gain: 0.07, type: 'triangle' });
  tone({ freq: 1760, dur: 0.45, gain: 0.035, type: 'triangle' });
}

/** Glove-on-ball thump for a save (replaces the old crowd gasp). */
export function playSave(): void {
  tone({ freq: 180, endFreq: 80, dur: 0.16, gain: 0.16 });
  burst({ dur: 0.09, gain: 0.07, freq: 700, q: 0.8 });
}

// ---------------------------------------------------------------------------
// UI / management feedback
// ---------------------------------------------------------------------------

export function playUiClick(): void {
  const now = performance.now();
  if (now - lastUiClickAt < 70) return;
  lastUiClickAt = now;
  tone({ freq: 880, endFreq: 660, dur: 0.05, gain: 0.018, type: 'triangle' });
}

export function playNotify(): void {
  tone({ freq: 784, dur: 0.16, gain: 0.035, type: 'sine' });
  tone({ freq: 1046, dur: 0.22, gain: 0.035, type: 'sine', delay: 0.12 });
}

export function playSuccess(): void {
  tone({ freq: 659, dur: 0.14, gain: 0.04, type: 'triangle' });
  tone({ freq: 880, dur: 0.2, gain: 0.04, type: 'triangle', delay: 0.1 });
  tone({ freq: 1318, dur: 0.3, gain: 0.035, type: 'triangle', delay: 0.2 });
}

export function playError(): void {
  tone({ freq: 220, endFreq: 165, dur: 0.25, gain: 0.045, type: 'sawtooth' });
}

export function playCash(): void {
  tone({ freq: 1568, dur: 0.09, gain: 0.03, type: 'square' });
  tone({ freq: 2093, dur: 0.16, gain: 0.03, type: 'square', delay: 0.07 });
}

export function playBoardAmbience(): void {
  burst({ dur: 1.6, gain: 0.035, freq: 300, q: 0.8, attack: 0.4 });
}

export function playPressShutter(): void {
  burst({ dur: 0.05, gain: 0.06, freq: 3200, q: 1 });
  burst({ dur: 0.05, gain: 0.045, freq: 2600, q: 1 });
}
