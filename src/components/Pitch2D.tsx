import React, { useEffect, useRef, useState } from 'react';
import type { Club, LiveMatchState } from '../types/game';
import { displayClubName, displayPlayerName, tL, useLang } from '../i18n';
import { kitSpecFor, resolveKitClash, type KitSpec } from '../utils/kit';
import {
  captureMatchSnapshot,
  sampleInterpolatedBall,
  sampleInterpolatedPlayer,
  type MatchFrameBuffer
} from '../utils/ballInterpolation';

interface Pitch2DProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  speed?: number;
  frameRef?: React.MutableRefObject<MatchFrameBuffer>;
}

function isLightHex(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 165;
}

function hashClubSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Renders the static stadium + turf + markings layer once onto an offscreen canvas
 * so the 60fps animation loop only blits it and draws dynamic entities/FX.
 */
function buildPitchBackdrop(
  W: number,
  H: number,
  scale: number,
  homeClub: Club,
  awayClub: Club
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.round(W * scale);
  off.height = Math.round(H * scale);
  const ctx = off.getContext('2d')!;
  ctx.scale(scale, scale);

  // Stadium concrete bowl surround
  const rim = ctx.createLinearGradient(0, 0, 0, H);
  rim.addColorStop(0, '#0f172a');
  rim.addColorStop(0.5, '#172334');
  rim.addColorStop(1, '#0b1220');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, W, H);

  // Subtle perimeter LED advertising border tinted with club colors
  const ledYTop = 1.15;
  const ledYBot = H - 1.55;
  ctx.fillStyle = homeClub.primaryColor || '#10b981';
  ctx.fillRect(8, ledYTop, 42, 0.45);
  ctx.fillStyle = awayClub.primaryColor || '#0ea5e9';
  ctx.fillRect(58, ledYTop, 42, 0.45);
  ctx.fillStyle = 'rgba(248,250,252,0.16)';
  ctx.fillRect(50.5, ledYTop, 7, 0.45);
  ctx.fillStyle = homeClub.primaryColor || '#10b981';
  ctx.globalAlpha = 0.72;
  ctx.fillRect(8, ledYBot, 42, 0.42);
  ctx.fillStyle = awayClub.primaryColor || '#0ea5e9';
  ctx.fillRect(58, ledYBot, 42, 0.42);
  ctx.globalAlpha = 1;

  // Dugout benches & technical areas along top touchline
  const drawBench = (x: number, color: string) => {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = 'rgba(148,163,184,0.38)';
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.roundRect(x, 1.9, 9.2, 1.25, 0.25);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(x + 0.5, 2.25, 8.2, 0.38);
    // Technical area dashed box
    ctx.strokeStyle = 'rgba(248,250,252,0.45)';
    ctx.lineWidth = 0.14;
    ctx.setLineDash([0.6, 0.5]);
    ctx.strokeRect(x + 0.8, 3.25, 7.6, 0.65);
    ctx.setLineDash([]);
  };
  drawBench(39.5, homeClub.primaryColor || '#10b981');
  drawBench(59.3, awayClub.primaryColor || '#0ea5e9');
  // Centre tunnel mat
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(52.4, 1.9, 3.2, 1.35);

  // Outer turf apron with rounded corners and recessed contact shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#1f4d20';
  ctx.beginPath();
  ctx.roundRect(1.9, 2.3, 104.2, 71.4, 1.5);
  ctx.fill();
  ctx.restore();

  // Base pitch fill
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(2.1, 2.5, 103.8, 71.0, 1.3);
  ctx.clip();
  ctx.fillStyle = '#2f6b24';
  ctx.fillRect(2.1, 2.5, 103.8, 71.0);

  // Seeded mowing pattern per home stadium (vertical stripes / checkerboard / bands)
  const variant = hashClubSeed(homeClub.id) % 3;
  if (variant === 1) {
    const cols = 16;
    const rows = 10;
    const cw = 100 / cols;
    const ch = 68 / rows;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? '#41852d' : '#357124';
        ctx.fillRect(4 + i * cw, 4 + j * ch, cw + 0.08, ch + 0.08);
      }
    }
  } else if (variant === 2) {
    const bands = 12;
    const bh = 68 / bands;
    for (let j = 0; j < bands; j++) {
      ctx.fillStyle = j % 2 === 0 ? '#41852d' : '#357124';
      ctx.fillRect(4, 4 + j * bh, 100, bh + 0.08);
    }
  } else {
    const stripes = 18;
    const sw = 100 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#41852d' : '#357124';
      ctx.fillRect(4 + i * sw, 4, sw + 0.08, 68);
    }
  }

  // Fine organic grass micro-grain (deterministic LCG so pattern is calm & crisp)
  let seed = hashClubSeed(homeClub.id + '_grain') || 77;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 900; i++) {
    const gx = 3.2 + rnd() * 101.6;
    const gy = 3.2 + rnd() * 69.6;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,230,0.038)' : 'rgba(5,20,5,0.055)';
    ctx.fillRect(gx, gy, 0.35 + rnd() * 0.45, 0.14);
  }

  // Subtle worn touch / goalmouth grass tint
  const drawWear = (cx: number, cy: number, rx: number, ry: number) => {
    const g = ctx.createRadialGradient(cx, cy, 0.3, cx, cy, rx);
    g.addColorStop(0, 'rgba(130,115,65,0.14)');
    g.addColorStop(1, 'rgba(130,115,65,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawWear(5.6, 38, 3.6, 4.4);
  drawWear(102.4, 38, 3.6, 4.4);
  drawWear(54, 38, 2.2, 2.2);

  // Stadium floodlight warmth + subtle broadcast depth vignette
  const flood = ctx.createRadialGradient(54, 35, 6, 54, 38, 60);
  flood.addColorStop(0, 'rgba(255,252,220,0.15)');
  flood.addColorStop(0.55, 'rgba(255,252,220,0.02)');
  flood.addColorStop(1, 'rgba(3,14,8,0.42)');
  ctx.fillStyle = flood;
  ctx.fillRect(2.1, 2.5, 103.8, 71.0);
  ctx.restore();

  // Regulation chalk lines (crisp, realistic thickness)
  ctx.strokeStyle = 'rgba(248,250,252,0.88)';
  ctx.lineWidth = 0.32;
  ctx.strokeRect(4, 4, 100, 68);
  ctx.beginPath();
  ctx.moveTo(54, 4);
  ctx.lineTo(54, 72);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(54, 38, 9.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(54, 38, 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & 6-yard boxes & D-arcs
  ctx.strokeRect(4, 17.8, 16.5, 40.4);
  ctx.strokeRect(4, 28.8, 5.5, 18.4);
  ctx.strokeRect(87.5, 17.8, 16.5, 40.4);
  ctx.strokeRect(98.5, 28.8, 5.5, 18.4);
  ctx.beginPath();
  ctx.arc(15, 38, 9.15, -0.92, 0.92);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(93, 38, 9.15, Math.PI - 0.92, Math.PI + 0.92);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(15, 38, 0.42, 0, Math.PI * 2);
  ctx.arc(93, 38, 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Corner arcs
  const corners: Array<[number, number, number, number]> = [
    [4, 4, 0, Math.PI / 2],
    [104, 4, Math.PI / 2, Math.PI],
    [104, 72, Math.PI, Math.PI * 1.5],
    [4, 72, Math.PI * 1.5, Math.PI * 2]
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 1.35, a0, a1);
    ctx.stroke();
  }

  // Goals with realistic depth shadow + subtle net mesh cross-hatching
  const drawGoal = (gx: number, isLeft: boolean) => {
    const gw = 2.05;
    const gy = 34.2;
    const gh = 7.6;
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(isLeft ? gx - 0.25 : gx + 0.25, gy + 0.25, gw, gh);
    ctx.fillStyle = 'rgba(248,250,252,0.16)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.08;
    for (let x = gx + 0.45; x < gx + gw; x += 0.45) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x, gy + gh);
      ctx.stroke();
    }
    for (let y = gy + 0.55; y < gy + gh; y += 0.55) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + gw, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.34;
    ctx.strokeRect(gx, gy, gw, gh);
    // Goalposts
    ctx.fillStyle = '#f8fafc';
    const postX = isLeft ? gx + gw : gx;
    ctx.beginPath();
    ctx.arc(postX, gy, 0.32, 0, Math.PI * 2);
    ctx.arc(postX, gy + gh, 0.32, 0, Math.PI * 2);
    ctx.fill();
  };
  drawGoal(1.95, true);
  drawGoal(104.0, false);

  return off;
}

export const Pitch2D: React.FC<Pitch2DProps> = ({
  match,
  homeClub,
  awayClub,
  speed = 1,
  frameRef
}) => {
  const lang = useLang();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showOffside, setShowOffside] = useState(false);
  const [showShape, setShowShape] = useState(false);
  const overlaysRef = useRef({ showOffside: false, showShape: false });
  overlaysRef.current = { showOffside, showShape };

  const localFrameRef = useRef<MatchFrameBuffer>({
    prev: null,
    curr: match,
    lastTickAt: performance.now(),
    tickMs: 420
  });
  const clubRef = useRef({ homeClub, awayClub });
  clubRef.current = { homeClub, awayClub };

  useEffect(() => {
    if (!frameRef) {
      const f = localFrameRef.current;
      f.prev = captureMatchSnapshot(f.curr);
      f.curr = match;
      f.lastTickAt = performance.now();
      f.tickMs = speed <= 0.5 ? 750 : speed === 1 ? 420 : speed === 2 ? 210 : 95;
    }
  }, [match, speed, frameRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 108;
    const H = 76;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = 8 * dpr;
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);

    let backdropKey = '';
    let backdropCanvas: HTMLCanvasElement | null = null;
    const ballTrail: Array<{ x: number; y: number; z: number; kind: string; t: number }> = [];
    const lastPosMap = new Map<string, { x: number; y: number; angle: number }>();

    const shortName = (mp: LiveMatchState['homePlayers'][number]) =>
      displayPlayerName({ id: mp.playerId, name: mp.name });

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const elapsed = (now - startTime) / 1000;
      const frame = (frameRef ?? localFrameRef).current;
      const cur = frame.curr;
      const prev = frame.prev;
      const alpha = Math.min(1, Math.max(0, (now - frame.lastTickAt) / Math.max(40, frame.tickMs)));
      const { homeClub: hc, awayClub: ac } = clubRef.current;
      const { showOffside: offsideOn, showShape: shapeOn } = overlaysRef.current;
      const isFlipped = cur.phase === 'second_half';
      const dispX = (x: number) => (isFlipped ? 100 - x : x);
      const dispY = (y: number) => (isFlipped ? 68 - y : y);

      // Rebuild cached backdrop only if club identity changes
      const bk = `${hc.id}|${hc.primaryColor}|${ac.id}|${ac.primaryColor}`;
      if (bk !== backdropKey || !backdropCanvas) {
        backdropKey = bk;
        backdropCanvas = buildPitchBackdrop(W, H, scale, hc, ac);
      }

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(backdropCanvas, 0, 0);
      ctx.scale(scale, scale);

      // Waving corner flags (tiny live touch!)
      const flagWave = Math.sin(elapsed * 4.2) * 0.4;
      for (const [fx, fy] of [
        [4, 4],
        [104, 4],
        [4, 72],
        [104, 72]
      ] as const) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + (fx < 50 ? 1.15 : -1.15), fy + 0.35 + flagWave);
        ctx.lineTo(fx, fy + 0.85);
        ctx.closePath();
        ctx.fill();
      }

      // Compute interpolated player positions once for overlays + tokens
      const computeTeam = (list: LiveMatchState['homePlayers']) =>
        list
          .filter((mp) => !mp.redCard && !mp.subbedOut)
          .map((mp) => {
            const pos = sampleInterpolatedPlayer(prev, mp, alpha);
            const fx = dispX(pos.x);
            const fy = dispY(pos.y);
            const prevRec = lastPosMap.get(mp.playerId);
            let angle = prevRec?.angle ?? (isFlipped ? Math.PI : 0);
            if (prevRec) {
              const dx = fx - prevRec.x;
              const dy = fy - prevRec.y;
              if (Math.hypot(dx, dy) > 0.04) {
                const target = Math.atan2(dy, dx);
                let diff = target - angle;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                angle += diff * 0.25;
              }
            }
            lastPosMap.set(mp.playerId, { x: fx, y: fy, angle });
            return { mp, rawX: pos.x, rawY: pos.y, px: 4 + fx, py: 4 + fy, angle };
          });

      const homeNodes = computeTeam(cur.homePlayers);
      const awayNodes = computeTeam(cur.awayPlayers);

      // Goal/save flash stadium ripple on goalmouth
      const flash = cur.lastEventFlash;
      const flashAge = flash ? (Date.now() - flash.timestamp) / 1000 : 99;
      if (flash && flashAge < 1.8) {
        const tNorm = flashAge / 1.8;
        const attackingHome = flash.clubId === cur.homeClubId;
        const goalRight = attackingHome ? !isFlipped : isFlipped;
        const gx = goalRight ? 104 : 4;
        if (flash.type === 'goal') {
          ctx.strokeStyle = `rgba(52,211,153,${(1 - tNorm) * 0.85})`;
          ctx.lineWidth = 0.65 * (1 - tNorm * 0.5);
          ctx.beginPath();
          ctx.arc(gx, 38, 2 + tNorm * 16, 0, Math.PI * 2);
          ctx.stroke();
        } else if (flash.type === 'save') {
          ctx.strokeStyle = `rgba(56,189,248,${(1 - tNorm) * 0.7})`;
          ctx.lineWidth = 0.45;
          ctx.beginPath();
          ctx.arc(gx, 38, 1.8 + tNorm * 9, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Optional Tactical Shape lines connecting DEF / MID / FWD units
      const drawUnitLines = (nodes: typeof homeNodes, color: string) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.22;
        ctx.setLineDash([0.9, 0.8]);
        for (const role of ['DEF', 'MID', 'FWD'] as const) {
          const line = nodes.filter((n) => n.mp.position === role).sort((a, b) => a.py - b.py);
          if (line.length < 2) continue;
          ctx.beginPath();
          line.forEach((n, i) => (i === 0 ? ctx.moveTo(n.px, n.py) : ctx.lineTo(n.px, n.py)));
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      };
      if (shapeOn) {
        drawUnitLines(homeNodes, 'rgba(248,250,252,0.28)');
        drawUnitLines(awayNodes, 'rgba(250,204,21,0.26)');
      }

      // Optional Offside reference lines (second-last defender X for each side)
      if (offsideOn) {
        const drawOffsideLine = (nodes: typeof homeNodes, defendLeft: boolean, color: string) => {
          const xs = nodes.map((n) => n.px).sort((a, b) => (defendLeft ? a - b : b - a));
          const x = xs[1] ?? xs[0];
          if (x === undefined) return;
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 0.28;
          ctx.setLineDash([1.1, 0.9]);
          ctx.beginPath();
          ctx.moveTo(x, 4);
          ctx.lineTo(x, 72);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        };
        drawOffsideLine(awayNodes, isFlipped, 'rgba(56,189,248,0.6)');
        drawOffsideLine(homeNodes, !isFlipped, 'rgba(244,63,94,0.6)');
      }

      // Pass / cross flight target guide arc
      if (cur.ballFlight) {
        const fx = 4 + dispX(cur.ballFlight.fromX);
        const fy = 4 + dispY(cur.ballFlight.fromY);
        const tx = 4 + dispX(cur.ballFlight.toX);
        const ty = 4 + dispY(cur.ballFlight.toY);
        ctx.save();
        ctx.strokeStyle = cur.ballFlight.isLofted
          ? 'rgba(125,211,252,0.42)'
          : 'rgba(248,250,252,0.34)';
        ctx.lineWidth = 0.24;
        ctx.setLineDash([0.8, 0.7]);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Action cue VFX ring (tackle turf puff / dispute protest circle)
      const cue = cur.matchCue;
      const cueAge = cue ? (Date.now() - cue.startedAt) / 1000 : 99;
      if (cue?.kind === 'tackle' && cueAge < 0.9) {
        const k = cueAge / 0.9;
        const cx = 4 + dispX(cue.x);
        const cy = 4 + dispY(cue.y);
        ctx.strokeStyle = `rgba(217,249,157,${(1 - k) * 0.75})`;
        ctx.lineWidth = 0.36;
        ctx.beginPath();
        ctx.arc(cx, cy, 1.4 + k * 3.8, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (cue?.kind === 'dispute' && cueAge < 3.0) {
        const cx = 4 + dispX(cue.x) + (isFlipped ? -1.4 : 1.4);
        const cy = 4 + dispY(cue.y) + (isFlipped ? -1.2 : 1.2);
        ctx.save();
        ctx.strokeStyle = 'rgba(250,204,21,0.55)';
        ctx.lineWidth = 0.3;
        ctx.setLineDash([0.8, 0.6]);
        ctx.beginPath();
        ctx.arc(cx, cy, 4.4 + Math.sin(elapsed * 7) * 0.35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      const homeKit = kitSpecFor(hc);
      const awayKit = resolveKitClash(homeKit, kitSpecFor(ac));
      const drawKitDisc = (px: number, py: number, r: number, kit: KitSpec) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = kit.body;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
        ctx.fillStyle = kit.accent;
        switch (kit.pattern) {
          case 'stripes':
            for (let i = -2; i < 3; i += 2) ctx.fillRect(px + (i * r) / 3, py - r, r / 3, r * 2);
            break;
          case 'hoops':
            for (let i = -2; i < 3; i += 2) ctx.fillRect(px - r, py + (i * r) / 3, r * 2, r / 3);
            break;
          case 'halves':
            ctx.fillRect(px, py - r, r, r * 2);
            break;
          case 'sash':
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(-0.6);
            ctx.fillRect(-r * 1.5, -r * 0.3, r * 3, r * 0.6);
            ctx.restore();
            break;
          case 'band':
            ctx.fillRect(px - r * 0.32, py - r, r * 0.64, r * 2);
            break;
          case 'sleeves':
            ctx.fillRect(px - r, py - r, r * 0.42, r * 2);
            ctx.fillRect(px + r * 0.58, py - r, r * 0.42, r * 2);
            break;
          default:
            break;
        }
        // Subtle top-rim specular shine for tactile broadcast-token feel
        const sheen = ctx.createRadialGradient(px - r * 0.25, py - r * 0.35, r * 0.1, px, py, r);
        sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
        sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.28)');
        ctx.fillStyle = sheen;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
        ctx.restore();
        ctx.strokeStyle = isLightHex(kit.body) ? '#334155' : 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 0.36;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.stroke();
      };

      let carrierPos: { x: number; y: number } | null = null;
      const drawNodes = (nodes: typeof homeNodes, kit: KitSpec, gkColor: string) => {
        const numberInk = isLightHex(kit.body) ? '#0f172a' : '#ffffff';
        const gkInk = isLightHex(gkColor) ? '#0f172a' : '#ffffff';
        const radius = 2.4;

        for (const { mp, rawX, rawY, px, py, angle } of nodes) {
          const hasBall = cur.ballCarrierId === mp.playerId && !cur.ballFlight;
          if (hasBall) carrierPos = { x: rawX, y: rawY };

          // Ground contact shadow
          ctx.fillStyle = 'rgba(0,0,0,0.38)';
          ctx.beginPath();
          ctx.ellipse(px + 0.18, py + 1.15, radius * 0.92, radius * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();

          // Subtle facing direction chevron
          const dirX = px + Math.cos(angle) * (radius + 0.72);
          const dirY = py + Math.sin(angle) * (radius + 0.72);
          ctx.fillStyle = 'rgba(248,250,252,0.52)';
          ctx.beginPath();
          ctx.arc(dirX, dirY, 0.34, 0, Math.PI * 2);
          ctx.fill();

          const isLabelTarget =
            (cur.ballFlight ? cur.ballFlight.recipientId : cur.ballCarrierId) === mp.playerId;
          if (isLabelTarget) {
            const pulse = 3.55 + Math.sin(elapsed * 8) * 0.25;
            ctx.strokeStyle = cur.ballFlight
              ? 'rgba(186,230,253,0.75)'
              : 'rgba(253,224,71,0.95)';
            ctx.lineWidth = 0.42;
            ctx.beginPath();
            ctx.arc(px, py, pulse, 0, Math.PI * 2);
            ctx.stroke();
          }

          if (mp.position === 'GK') {
            ctx.fillStyle = gkColor;
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 0.44;
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            drawKitDisc(px, py, radius, kit);
          }

          // Shirt number
          ctx.fillStyle = mp.position === 'GK' ? gkInk : numberInk;
          ctx.font = '800 2.05px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(mp.number), px, py + 0.12);
          ctx.textBaseline = 'alphabetic';

          // Yellow card mini-tag
          if (mp.yellowCard) {
            ctx.fillStyle = '#facc15';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 0.14;
            ctx.fillRect(px + 1.55, py - 2.65, 1.05, 1.45);
            ctx.strokeRect(px + 1.55, py - 2.65, 1.05, 1.45);
          }

          // Cue glyph badge on staged player
          if (cue && cue.playerId === mp.playerId && cueAge < 3.2 && cue.kind !== 'sub') {
            const glyph =
              cue.kind === 'celebrate'
                ? '★'
                : cue.kind === 'mistake'
                  ? '✋'
                  : cue.kind === 'dispute'
                    ? '!'
                    : cue.kind === 'injury'
                      ? '+'
                      : cue.kind === 'header'
                        ? '↑'
                        : cue.kind === 'gk_claim' || cue.kind === 'gk_punch'
                          ? '🧤'
                          : cue.kind === 'shield'
                            ? '🛡'
                            : '';
            if (glyph) {
              ctx.font = '800 2.9px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = cue.kind === 'injury' ? '#f87171' : '#fde047';
              ctx.fillText(glyph, px + 3.05, py - 2.35);
            }
          }

          // Carrier / receiver name pill (drawn last for top crispness)
          if (isLabelTarget) {
            const label = shortName(mp);
            ctx.font = '700 2.5px system-ui, sans-serif';
            const tw = ctx.measureText(label).width + 2.6;
            const lx = Math.max(1 + tw / 2, Math.min(W - 1 - tw / 2, px));
            const ly = Math.max(3.6, py - 5.2);
            ctx.globalAlpha = cur.ballFlight ? 0.85 : 1;
            ctx.fillStyle = 'rgba(15,23,42,0.88)';
            ctx.beginPath();
            ctx.roundRect(lx - tw / 2, ly - 1.95, tw, 3.9, 1.95);
            ctx.fill();
            ctx.strokeStyle = kit.body;
            ctx.lineWidth = 0.34;
            ctx.stroke();
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, lx, ly + 0.08);
            ctx.textBaseline = 'alphabetic';
            ctx.globalAlpha = 1;
          }
        }
      };

      drawNodes(homeNodes, homeKit, '#f59e0b');
      drawNodes(awayNodes, awayKit, '#84cc16');

      // Referee
      const ballPxRef = 4 + dispX(cur.ballX);
      const ballPyRef = 4 + dispY(cur.ballY);
      const dispute = cue?.kind === 'dispute' && cueAge < 3.2;
      const refX =
        dispute && cue
          ? 4 + dispX(cue.x) + (isFlipped ? -1.4 : 1.4)
          : Math.max(8, Math.min(100, ballPxRef * 0.9 + 7));
      const refY =
        dispute && cue
          ? 4 + dispY(cue.y) + (isFlipped ? -1.2 : 1.2)
          : Math.max(8, Math.min(68, ballPyRef * 0.82 - 7));
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(refX + 0.1, refY + 0.9, 1.45, 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 0.36;
      ctx.beginPath();
      ctx.arc(refX, refY, 1.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = '800 1.75px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('R', refX, refY + 0.1);
      ctx.textBaseline = 'alphabetic';

      // Physios rushing to injured player
      if (cue?.kind === 'injury' && cueAge < 7) {
        const k = Math.min(1, cueAge / 2.6);
        for (let i = 0; i < 2; i++) {
          const sx = 54 + (i === 0 ? -1.6 : 1.6);
          const sy = 74.2;
          const tx = 4 + dispX(cue.x) + (i === 0 ? 2.2 : -2.2);
          const ty = 4 + dispY(cue.y) + 1.4;
          const px2 = sx + (tx - sx) * k;
          const py2 = sy + (ty - sy) * k;
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 0.42;
          ctx.beginPath();
          ctx.arc(px2, py2, 1.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#dc2626';
          ctx.font = '900 2.2px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('+', px2, py2 + 0.78);
        }
      }

      // Touchline substitution handover board
      if (cue?.kind === 'sub' && cueAge < 5.5) {
        const kit = cue.clubId === cur.awayClubId ? awayKit : homeKit;
        const k = Math.min(1, cueAge / 4.2);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(52.4, 2.0, 3.2, 1.9);
        ctx.fillStyle = '#fde047';
        ctx.font = '800 1.6px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⇄', 54, 3.35);
        const outX = 64 - k * 10;
        const inX = 44 + k * 10;
        drawKitDisc(outX, 3.2, 1.45, kit);
        drawKitDisc(inX, 3.2, 1.45, kit);
      }

      // Weather rain streaks
      const wk = cur.matchday?.weatherKind;
      if (wk === 'light_rain' || wk === 'heavy_rain') {
        ctx.strokeStyle = 'rgba(186,230,253,0.32)';
        ctx.lineWidth = 0.2;
        const drops = wk === 'heavy_rain' ? 85 : 42;
        for (let i = 0; i < drops; i++) {
          const rx = (i * 37.7 + elapsed * 26) % 108;
          const ry = (i * 23.3 + elapsed * 55) % 76;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 0.65, ry + 1.6);
          ctx.stroke();
        }
      }

      // Analytic 60fps ball + dynamic trail
      const ball = sampleInterpolatedBall(prev, cur, alpha, elapsed, carrierPos);
      const bx = 4 + dispX(ball.x);
      const by = 4 + dispY(ball.y);
      const alt = Math.max(0, ball.z);
      const simKind = cur.sim?.ball.kind ?? (cur.ballFlight ? 'pass' : 'dribble');

      ballTrail.push({ x: bx, y: by - alt * 0.52, z: alt, kind: simKind, t: now });
      while (ballTrail.length > 16 || (ballTrail.length > 0 && now - ballTrail[0].t > 520)) {
        ballTrail.shift();
      }
      if (ballTrail.length >= 2) {
        for (let i = 1; i < ballTrail.length; i++) {
          const a = ballTrail[i - 1];
          const b = ballTrail[i];
          if (Math.hypot(b.x - a.x, b.y - a.y) > 9) continue; // skip teleport/kickoff jump
          const frac = i / ballTrail.length;
          const trailColor =
            b.kind === 'shot'
              ? `rgba(251,146,60,${frac * 0.85})`
              : b.kind === 'cross'
                ? `rgba(125,211,252,${frac * 0.7})`
                : b.kind === 'pass'
                  ? `rgba(248,250,252,${frac * 0.55})`
                  : `rgba(248,250,252,${frac * 0.2})`;
          ctx.strokeStyle = trailColor;
          ctx.lineWidth = (b.kind === 'shot' ? 0.95 : 0.6) * frac;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Altitude-offset shadow
      const ballScale = 1 + alt * 0.14;
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0.16, 0.5 - alt * 0.08)})`;
      ctx.beginPath();
      ctx.ellipse(
        bx + 0.26 + alt * 0.44,
        by + 0.34 + alt * 0.5,
        0.95 * (1 + alt * 0.06),
        0.68,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Rotating crisp football
      const drawY = by - alt * 0.52;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.26;
      ctx.beginPath();
      ctx.arc(bx, drawY, 0.95 * ballScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const spinA = elapsed * 5.2;
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(
        bx + Math.cos(spinA) * 0.26 * ballScale,
        drawY + Math.sin(spinA) * 0.26 * ballScale,
        0.28 * ballScale,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.restore();
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [frameRef]);

  const carrier =
    match.homePlayers.find((p) => !p.redCard && !p.subbedOut && p.playerId === match.ballCarrierId) ??
    match.awayPlayers.find((p) => !p.redCard && !p.subbedOut && p.playerId === match.ballCarrierId);

  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-emerald-500/35 shadow-2xl bg-[#0e2a18] landscape:h-full landscape:flex landscape:flex-col">
      <canvas
        ref={canvasRef}
        className="w-full h-auto block select-none landscape:flex-1 landscape:min-h-0 landscape:object-contain"
        aria-label={tL(lang, '2D 比赛球场实时画面', '2D live match pitch')}
      />
      <div className="flex items-center justify-between gap-2 px-2.5 py-1 bg-slate-950/95 text-[10.5px] border-t border-white/10">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border shrink-0"
            style={{ backgroundColor: homeClub.primaryColor, borderColor: homeClub.secondaryColor }}
          />
          <span className="font-bold text-slate-200 truncate">
            {displayClubName(homeClub, true, lang)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowOffside((v) => !v)}
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition ${
              showOffside
                ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {tL(lang, '越位线', 'Offside')}
          </button>
          <button
            type="button"
            onClick={() => setShowShape((v) => !v)}
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition ${
              showShape
                ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {tL(lang, '阵型', 'Shape')}
          </button>
          <span className="text-emerald-300 font-semibold hidden sm:inline truncate max-w-[140px]">
            {carrier
              ? displayPlayerName({ id: carrier.playerId, name: carrier.name }, lang)
              : match.phase === 'second_half'
                ? tL(lang, '下半场已换边 ← | →', '2H ← | →')
                : tL(lang, '主队 → | ← 客队', '→ | ←')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-bold text-slate-200 truncate">
            {displayClubName(awayClub, true, lang)}
          </span>
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border shrink-0"
            style={{ backgroundColor: awayClub.primaryColor, borderColor: awayClub.secondaryColor }}
          />
        </div>
      </div>
    </div>
  );
};
