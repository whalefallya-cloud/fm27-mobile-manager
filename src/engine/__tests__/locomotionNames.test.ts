import { describe, expect, it } from 'vitest';
import {
  blendWeights,
  createBodyState,
  kickPulse,
  stepBody,
  strideTimeScale
} from '../../utils/locomotion';
import {
  clearFictionalTextRegistry,
  fictionalClubName,
  fictionalLeagueName,
  fictionalPlayerName,
  fictionalizeText,
  registerFictionalTextMapping
} from '../../utils/fictionalNames';
import { DEFAULT_USER_PREFERENCES } from '../../utils/userPreferences';

const ATTRS = { pace: 14, acceleration: 14, agility: 14 };

describe('REQ-E1 body model', () => {
  it('accelerates gradually instead of teleporting to full speed', () => {
    const body = createBodyState();
    stepBody(body, 0, 0, 0.016, ATTRS); // init at origin
    const first = stepBody(body, 14, 0, 0.016, ATTRS);
    expect(first.speed).toBeGreaterThan(0);
    expect(first.speed).toBeLessThan(1.2); // accel-limited first frame
    let speed = first.speed;
    for (let i = 0; i < 90; i++) speed = stepBody(body, 14, 0, 0.016, ATTRS).speed;
    expect(speed).toBeGreaterThan(3); // reaches sprint
  });

  it('decelerates on arrival and settles near the target', () => {
    const body = createBodyState();
    stepBody(body, 0, 0, 0.016, ATTRS);
    for (let i = 0; i < 600; i++) stepBody(body, 12, 0, 0.016, ATTRS);
    expect(Math.hypot(body.x - 12, body.z)).toBeLessThan(0.6);
    expect(Math.hypot(body.vx, body.vz)).toBeLessThan(0.35);
  });

  it('limits turn rate (no instant 180-degree flips)', () => {
    const body = createBodyState();
    stepBody(body, 0, 0, 0.016, ATTRS);
    body.heading = 0;
    // Sprint north, then target suddenly south: heading must rotate gradually.
    for (let i = 0; i < 60; i++) stepBody(body, 0, 30, 0.016, ATTRS);
    const before = body.heading;
    stepBody(body, body.x, body.z - 30, 0.016, ATTRS);
    expect(Math.abs(body.heading - before)).toBeLessThan(0.2);
  });

  it('snaps on teleport-sized target jumps (kickoff reset)', () => {
    const body = createBodyState();
    stepBody(body, 0, 0, 0.016, ATTRS);
    stepBody(body, 40, 20, 0.016, ATTRS);
    expect(body.x).toBe(40);
    expect(body.z).toBe(20);
  });

  it('separation pushes bodies apart', () => {
    const a = createBodyState();
    const b = createBodyState();
    stepBody(a, 0, 0, 0.016, ATTRS);
    stepBody(b, 0.4, 0, 0.016, ATTRS);
    for (let i = 0; i < 120; i++) {
      stepBody(a, 0, 0, 0.016, ATTRS, { neighbours: [{ x: b.x, z: b.z }] });
      stepBody(b, 0.4, 0, 0.016, ATTRS, { neighbours: [{ x: a.x, z: a.z }] });
    }
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.55);
  });
});

describe('REQ-E2 blend + stride matching', () => {
  it('blend weights always sum to 1 and shift with speed', () => {
    for (const s of [0, 0.5, 1.15, 1.7, 2.15, 3, 3.6, 6]) {
      const w = blendWeights(s);
      expect(w.idle + w.walk + w.jog + w.run).toBeCloseTo(1, 6);
    }
    expect(blendWeights(0).idle).toBe(1);
    expect(blendWeights(1.15).walk).toBeCloseTo(1, 6);
    expect(blendWeights(5).run).toBe(1);
    const mid = blendWeights(1.65);
    expect(mid.walk).toBeGreaterThan(0.2);
    expect(mid.jog).toBeGreaterThan(0.2);
  });

  it('stride timeScale tracks actual/natural speed within clamps', () => {
    expect(strideTimeScale('jog', 2.15)).toBeCloseTo(1, 6);
    expect(strideTimeScale('run', 3.6)).toBeCloseTo(1, 6);
    expect(strideTimeScale('walk', 0.2)).toBeGreaterThanOrEqual(0.55);
    expect(strideTimeScale('run', 9)).toBeLessThanOrEqual(1.9);
  });

  it('kick pulse peaks at the contact frame', () => {
    expect(kickPulse(0).swing).toBe(0);
    expect(kickPulse(0.18).swing).toBeCloseTo(1, 6);
    expect(kickPulse(0.18).contact).toBe(true);
    expect(kickPulse(0.9).swing).toBe(0);
  });
});

describe('fictional name layer', () => {
  it('is deterministic and distinct across clubs', () => {
    const a = fictionalClubName('brighton');
    expect(fictionalClubName('brighton')).toEqual(a);
    const names = new Set<string>();
    for (let i = 0; i < 272; i++) names.add(fictionalClubName(`club_${i}`).zh);
    expect(names.size).toBeGreaterThan(255); // near-unique across a full world
  });

  it('player names are stable, nationality-flavoured and distinct', () => {
    const mitoma = fictionalPlayerName('p_mitoma', '日本');
    expect(fictionalPlayerName('p_mitoma', '日本')).toEqual(mitoma);
    const names = new Set<string>();
    for (let i = 0; i < 500; i++) names.add(fictionalPlayerName(`p_${i}`, '英格兰').zh);
    expect(names.size).toBeGreaterThan(430);
  });

  it('league names map known competitions', () => {
    expect(fictionalLeagueName('premier_league').zh).not.toContain('英超');
    expect(fictionalLeagueName('ucl').en).not.toContain('UEFA');
  });

  it('free-text replacement is longest-first', () => {
    clearFictionalTextRegistry();
    registerFictionalTextMapping('布莱顿', '临港望海联队');
    registerFictionalTextMapping('三笘薰', '翔太·莲·高桥');
    expect(fictionalizeText('三笘薰为布莱顿进球')).toBe('翔太·莲·高桥为临港望海联队进球');
    clearFictionalTextRegistry();
  });
});

describe('REQ-D3 defaults', () => {
  it('PA hidden by default, real names by default', () => {
    expect(DEFAULT_USER_PREFERENCES.caPaVisibility).toBe('hide_pa');
    expect(DEFAULT_USER_PREFERENCES.nameMode).toBe('real');
  });
});
