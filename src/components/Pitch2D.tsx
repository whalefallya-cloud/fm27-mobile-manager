import React, { useEffect, useRef } from 'react';
import type { Club, LiveMatchState } from '../types/game';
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localFrameRef = useRef<MatchFrameBuffer>({
    prev: null,
    curr: match,
    lastTickAt: performance.now(),
    tickMs: 1100
  });
  const clubRef = useRef({ homeClub, awayClub });
  clubRef.current = { homeClub, awayClub };

  useEffect(() => {
    if (!frameRef) {
      const f = localFrameRef.current;
      f.prev = captureMatchSnapshot(f.curr);
      f.curr = match;
      f.lastTickAt = performance.now();
      f.tickMs = speed <= 0.5 ? 1800 : speed === 1 ? 1100 : speed === 2 ? 550 : 220;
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

    const shortName = (name: string) => {
      const parts = name.split('·');
      return (parts[parts.length - 1] ?? name).slice(0, 4);
    };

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
      const drawTeam = (
        list: LiveMatchState['homePlayers'],
        primary: string,
        secondary: string,
        gkColor: string
      ) => {
        for (const mp of list) {
          if (mp.redCard || mp.subbedOut) continue;
          const pos = sampleInterpolatedPlayer(prev, mp, alpha);
          const px = 4 + pos.x;
          const py = 4 + pos.y;
          const hasBall = cur.ballCarrierId === mp.playerId && !cur.ballFlight;
          if (hasBall) carrierPos = { x: pos.x, y: pos.y };

          // Ground contact shadow
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.beginPath();
          ctx.ellipse(px, py + 1.85, 1.9, 0.72, 0, 0, Math.PI * 2);
          ctx.fill();

          if (hasBall) {
            ctx.fillStyle = 'rgba(253,224,71,0.18)';
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 0.45;
            ctx.beginPath();
            ctx.arc(px, py, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#fef08a';
            ctx.font = '700 2.05px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(shortName(mp.name), px, py + 4.7);
          }

          ctx.fillStyle = mp.position === 'GK' ? gkColor : primary;
          ctx.strokeStyle = secondary || '#f8fafc';
          ctx.lineWidth = 0.42;
          ctx.beginPath();
          ctx.arc(px, py, 2.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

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

      drawTeam(cur.homePlayers, hc.primaryColor, hc.secondaryColor, '#f59e0b');
      drawTeam(cur.awayPlayers, ac.primaryColor, ac.secondaryColor, '#84cc16');

      // Analytic 60fps ball trajectory with dynamic altitude shadow & size scale
      const ball = sampleInterpolatedBall(prev, cur, alpha, elapsed, carrierPos);
      const bx = 4 + ball.x;
      const by = 4 + ball.y;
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
    <div className="relative w-full rounded-xl overflow-hidden border border-emerald-500/35 shadow-2xl bg-[#0e2a18]">
      <canvas
        ref={canvasRef}
        className="w-full h-auto block select-none"
        aria-label="2D 比赛球场实时画面"
      />
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/90 text-[11px] border-t border-white/10">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: homeClub.primaryColor, borderColor: homeClub.secondaryColor }}
          />
          <span className="font-semibold text-slate-200">{homeClub.shortName} (主)</span>
        </div>
        <span className="text-emerald-300 font-medium truncate px-2">
          {carrier ? `控球：${carrier.name}` : `进攻方向：主队 → | ← 客队`}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{awayClub.shortName} (客)</span>
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: awayClub.primaryColor, borderColor: awayClub.secondaryColor }}
          />
        </div>
      </div>
    </div>
  );
};
