import React, { useEffect, useRef } from 'react';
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

export const Pitch2D: React.FC<Pitch2DProps> = ({
  match,
  homeClub,
  awayClub,
  speed = 1,
  frameRef
}) => {
  const lang = useLang();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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

    const shortName = (mp: LiveMatchState['homePlayers'][number]) =>
      displayPlayerName({ id: mp.playerId, name: mp.name });

    let rafId = 0;
    let startTime = performance.now();

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const elapsed = (now - startTime) / 1000;
      const frame = (frameRef ?? localFrameRef).current;
      const cur = frame.curr;
      const prev = frame.prev;
      const alpha = Math.min(1, Math.max(0, (now - frame.lastTickAt) / Math.max(40, frame.tickMs)));
      const { homeClub: hc, awayClub: ac } = clubRef.current;

      ctx.save();
      ctx.scale(scale, scale);

      // Stadium rim
      const rim = ctx.createLinearGradient(0, 0, 0, H);
      rim.addColorStop(0, '#1e293b');
      rim.addColorStop(1, '#0f172a');
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, W, H);

      // Outer turf apron
      ctx.fillStyle = '#2c5e25';
      ctx.beginPath();
      ctx.roundRect(1.8, 1.8, 104.4, 72.4, 1.6);
      ctx.fill();

      // 16 crisp warm floodlit mowed grass stripes
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#48882f' : '#3d7927';
        ctx.fillRect(4 + i * 6.25, 4, 6.28, 68);
      }

      // Broadcast light vignette
      const vig = ctx.createRadialGradient(54, 35, 8, 54, 38, 62);
      vig.addColorStop(0, 'rgba(255,255,235,0.14)');
      vig.addColorStop(0.65, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(4,16,9,0.42)');
      ctx.fillStyle = vig;
      ctx.fillRect(1.8, 1.8, 104.4, 72.4);

      // Regulation white pitch markings
      ctx.strokeStyle = 'rgba(248,250,252,0.82)';
      ctx.lineWidth = 0.36;
      ctx.strokeRect(4, 4, 100, 68);
      ctx.beginPath();
      ctx.moveTo(54, 4);
      ctx.lineTo(54, 72);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(54, 38, 9.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(54, 38, 0.52, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes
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
      ctx.beginPath();
      ctx.arc(15, 38, 0.4, 0, Math.PI * 2);
      ctx.arc(93, 38, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Goals
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(2.0, 34.2, 2.0, 7.6);
      ctx.strokeRect(2.0, 34.2, 2.0, 7.6);
      ctx.fillRect(104, 34.2, 2.0, 7.6);
      ctx.strokeRect(104, 34.2, 2.0, 7.6);

      // Draw players using snapshot interpolation (zero stutter!)
      let carrierPos: { x: number; y: number } | null = null;
      const homeKit = kitSpecFor(hc);
      const awayKit = resolveKitClash(homeKit, kitSpecFor(ac));
      const drawKitDot = (px: number, py: number, r: number, kit: KitSpec) => {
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
            ctx.fillRect(-r * 1.5, -r * 0.28, r * 3, r * 0.56);
            ctx.restore();
            break;
          case 'band':
            ctx.fillRect(px - r * 0.3, py - r, r * 0.6, r * 2);
            break;
          case 'sleeves':
            ctx.fillRect(px - r, py - r, r * 0.42, r * 2);
            ctx.fillRect(px + r * 0.58, py - r, r * 0.42, r * 2);
            break;
          default:
            break;
        }
        ctx.restore();
        ctx.strokeStyle = kit.accent;
        ctx.lineWidth = 0.42;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.stroke();
      };
      const drawTeam = (
        list: LiveMatchState['homePlayers'],
        kit: KitSpec,
        gkColor: string
      ) => {
        const primary = kit.body;
        const isFlipped = cur.phase === 'second_half';
        for (const mp of list) {
          if (mp.redCard || mp.subbedOut) continue;
          const pos = sampleInterpolatedPlayer(prev, mp, alpha);
          const fx = isFlipped ? 100 - pos.x : pos.x;
          const fy = isFlipped ? 68 - pos.y : pos.y;
          const px = 4 + fx;
          const py = 4 + fy;
          const hasBall = cur.ballCarrierId === mp.playerId && !cur.ballFlight;
          if (hasBall) carrierPos = { x: pos.x, y: pos.y };

          // Ground contact shadow
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.beginPath();
          ctx.ellipse(px, py + 1.85, 1.9, 0.72, 0, 0, Math.PI * 2);
          ctx.fill();

          const isLabelTarget =
            (cur.ballFlight ? cur.ballFlight.recipientId : cur.ballCarrierId) === mp.playerId;
          if (isLabelTarget) {
            ctx.strokeStyle = 'rgba(248,250,252,0.95)';
            ctx.lineWidth = 0.45;
            ctx.beginPath();
            ctx.arc(px, py, 3.4, 0, Math.PI * 2);
            ctx.stroke();
            // Name pill above the carrier / receiver
            const label = shortName(mp);
            ctx.font = '700 2.6px system-ui, sans-serif';
            const tw = ctx.measureText(label).width + 2.4;
            const lx = Math.max(1 + tw / 2, Math.min(W - 1 - tw / 2, px));
            const ly = Math.max(3.2, py - 5.6);
            ctx.globalAlpha = cur.ballFlight ? 0.8 : 1;
            ctx.fillStyle = primary;
            ctx.beginPath();
            ctx.roundRect(lx - tw / 2, ly - 2.1, tw, 4.2, 2.1);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 0.3;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, lx, ly + 0.1);
            ctx.textBaseline = 'alphabetic';
            ctx.globalAlpha = 1;
          }

          if (mp.position === 'GK') {
            ctx.fillStyle = gkColor;
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 0.42;
            ctx.beginPath();
            ctx.arc(px, py, 2.15, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            drawKitDot(px, py, 2.15, kit);
          }
          // REQ-G4/E3 cue ring + glyph on the staged player.
          const cue = cur.matchCue;
          if (
            cue &&
            cue.playerId === mp.playerId &&
            Date.now() - cue.startedAt < 3200 &&
            cue.kind !== 'sub'
          ) {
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
              ctx.font = '700 3px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = cue.kind === 'injury' ? '#f87171' : '#fde047';
              ctx.fillText(glyph, px + 2.9, py - 2.4);
            }
            ctx.strokeStyle = 'rgba(253,224,71,0.85)';
            ctx.lineWidth = 0.4;
            ctx.beginPath();
            ctx.arc(px, py, 3.1 + Math.sin(elapsed * 8) * 0.25, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = '#ffffff';
          ctx.font = '800 1.95px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(mp.number), px, py + 0.08);
          ctx.textBaseline = 'alphabetic';

          if (mp.yellowCard) {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(px + 1.5, py - 2.6, 1.0, 1.4);
          }
        }
      };

      drawTeam(cur.homePlayers, homeKit, '#f59e0b');
      drawTeam(cur.awayPlayers, awayKit, '#84cc16');

      // ---- REQ-G2 touchline cast in 2D: referee shadow, physios to the
      // injured player, substitution handover at halfway.
      {
        const cue = cur.matchCue;
        const cueAge = cue ? (Date.now() - cue.startedAt) / 1000 : 99;
        const isFlipped = cur.phase === 'second_half';
        const dispX = (x: number) => (isFlipped ? 100 - x : x);
        const dispY = (y: number) => (isFlipped ? 68 - y : y);
        const ballPx = 4 + dispX(cur.ballX);
        const ballPy = 4 + dispY(cur.ballY);
        const dispute = cue?.kind === 'dispute' && cueAge < 3.2;
        const refX = dispute && cue ? 4 + dispX(cue.x) + (isFlipped ? -2.2 : 2.2) : Math.max(8, Math.min(100, ballPx * 0.9 + 9));
        const refY = dispute && cue ? 4 + dispY(cue.y) + (isFlipped ? -1.8 : 1.8) : Math.max(8, Math.min(68, ballPy * 0.8 - 8));
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 0.4;
        ctx.beginPath();
        ctx.arc(refX, refY, 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.font = '800 1.9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('裁', refX, refY + 0.1);
        ctx.textBaseline = 'alphabetic';

        if (cue?.kind === 'injury' && cueAge < 7) {
          const k = Math.min(1, cueAge / 2.6);
          for (let i = 0; i < 2; i++) {
            const sx = 54 + (i === 0 ? -1.6 : 1.6);
            const sy = 74.5;
            const tx = 4 + dispX(cue.x) + (i === 0 ? 2.2 : -2.2);
            const ty = 4 + dispY(cue.y) + 1.4;
            const px2 = sx + (tx - sx) * k;
            const py2 = sy + (ty - sy) * k;
            ctx.fillStyle = '#f8fafc';
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 0.45;
            ctx.beginPath();
            ctx.arc(px2, py2, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#dc2626';
            ctx.font = '900 2.4px system-ui, sans-serif';
            ctx.fillText('+', px2, py2 + 0.85);
          }
        }
        if (cue?.kind === 'sub' && cueAge < 5.5) {
          const kit = cue.clubId === cur.awayClubId ? awayKit : homeKit;
          const k = Math.min(1, cueAge / 4.2);
          // Fourth official with the board at halfway.
          ctx.fillStyle = '#111827';
          ctx.fillRect(52.6, 71.2, 2.8, 2.2);
          ctx.fillStyle = '#fde047';
          ctx.font = '800 1.7px system-ui, sans-serif';
          ctx.fillText('⇄', 54, 72.9);
          const outX = 68 - k * 15;
          const inX = 53 + k * 13;
          drawKitDot(outX, 70.6 - k * 1.2, 2.0, kit);
          ctx.fillStyle = '#f87171';
          ctx.font = '900 2.6px system-ui, sans-serif';
          ctx.fillText('↓', outX, 66.8 - k * 1.2);
          drawKitDot(inX, 72.4 - k * 3.6, 2.0, kit);
          ctx.fillStyle = '#4ade80';
          ctx.fillText('↑', inX, 68.6 - k * 3.6);
          if (Math.abs(outX - inX) < 3) {
            ctx.fillStyle = '#fde047';
            ctx.fillText('✋', (outX + inX) / 2, 67.4);
          }
        }
        // Rain streaks in 2D too when the forecast says so.
        const wk = cur.matchday?.weatherKind;
        if (wk === 'light_rain' || wk === 'heavy_rain') {
          ctx.strokeStyle = 'rgba(186,230,253,0.35)';
          ctx.lineWidth = 0.22;
          const drops = wk === 'heavy_rain' ? 90 : 45;
          for (let i = 0; i < drops; i++) {
            const rx = ((i * 37.7 + elapsed * 26) % 108);
            const ry = ((i * 23.3 + elapsed * 55) % 76);
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx - 0.7, ry + 1.7);
            ctx.stroke();
          }
        }
      }

      // Analytic 60fps ball trajectory with dynamic altitude shadow & size scale
      const isFlippedBall = cur.phase === 'second_half';
      const ball = sampleInterpolatedBall(prev, cur, alpha, elapsed, carrierPos);
      const bx = 4 + (isFlippedBall ? 100 - ball.x : ball.x);
      const by = 4 + (isFlippedBall ? 68 - ball.y : ball.y);
      const alt = Math.max(0, ball.z);
      const ballScale = 1 + alt * 0.14;

      // Altitude-offset shadow
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0.18, 0.48 - alt * 0.07)})`;
      ctx.beginPath();
      ctx.ellipse(bx + 0.28 + alt * 0.42, by + 0.36 + alt * 0.48, 0.98 * (1 + alt * 0.05), 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Football
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.28;
      ctx.beginPath();
      ctx.arc(bx, by - alt * 0.55, 0.92 * ballScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(bx - 0.2 * ballScale, by - alt * 0.55 - 0.2 * ballScale, 0.27 * ballScale, 0, Math.PI * 2);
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
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/90 text-[11px] border-t border-white/10">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border shrink-0"
            style={{ backgroundColor: homeClub.primaryColor, borderColor: homeClub.secondaryColor }}
          />
          <span className="font-semibold text-slate-200 truncate">
            {displayClubName(homeClub, true, lang)} {tL(lang, '(主)', '(H)')}
          </span>
        </div>
        <span className="text-emerald-300 font-medium truncate px-2">
          {carrier
            ? `${tL(lang, '控球', 'Ball')}: ${displayPlayerName({ id: carrier.playerId, name: carrier.name }, lang)}`
            : match.phase === 'second_half'
              ? tL(lang, '下半场已换边：主队 ← | → 客队', '2H ends swapped: Home ← | → Away')
              : tL(lang, '进攻方向：主队 → | ← 客队', 'Attacking: Home → | ← Away')}
        </span>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold text-slate-200 truncate">
            {displayClubName(awayClub, true, lang)} {tL(lang, '(客)', '(A)')}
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
