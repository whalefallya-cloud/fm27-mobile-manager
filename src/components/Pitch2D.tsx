import React from 'react';
import type { Club, LiveMatchState } from '../types/game';

interface Pitch2DProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  speed?: number;
}

export const Pitch2D: React.FC<Pitch2DProps> = ({ match, homeClub, awayClub, speed = 1 }) => {
  const activeHome = match.homePlayers.filter((p) => !p.redCard && !p.subbedOut);
  const activeAway = match.awayPlayers.filter((p) => !p.redCard && !p.subbedOut);
  const transitionMs = speed <= 0.5 ? 420 : speed === 1 ? 240 : speed === 2 ? 120 : 50;

  const carrier =
    activeHome.find((p) => p.playerId === match.ballCarrierId) ??
    activeAway.find((p) => p.playerId === match.ballCarrierId);
  const passDist = Math.hypot(match.ballTargetX - match.ballX, match.ballTargetY - match.ballY);

  const shortName = (name: string) => {
    const parts = name.split('·');
    return (parts[parts.length - 1] ?? name).slice(0, 4);
  };

  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-emerald-500/35 shadow-2xl bg-[#0e2a18]">
      <svg
        viewBox="0 0 108 76"
        className="w-full h-auto block select-none"
        role="img"
        aria-label="2D 比赛球场实时画面"
      >
        <defs>
          <radialGradient id="pitchLight2D" cx="50%" cy="46%" r="62%">
            <stop offset="0%" stopColor="rgba(255,255,235,0.14)" />
            <stop offset="65%" stopColor="rgba(0,0,0,0.0)" />
            <stop offset="100%" stopColor="rgba(4,16,9,0.42)" />
          </radialGradient>
          <filter id="playerShadow2D" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="0.45" stdDeviation="0.38" floodColor="#000000" floodOpacity="0.55" />
          </filter>
          <linearGradient id="stadiumFrame2D" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        {/* Stadium rim surround */}
        <rect x="0" y="0" width="108" height="76" fill="url(#stadiumFrame2D)" />
        {/* Outer turf apron */}
        <rect x="1.8" y="1.8" width="104.4" height="72.4" rx="1.6" fill="#2c5e25" />

        {/* 16 crisp warm floodlit mowed grass stripes */}
        {Array.from({ length: 16 }).map((_, idx) => (
          <rect
            key={idx}
            x={4 + idx * 6.25}
            y="4"
            width="6.28"
            height="68"
            fill={idx % 2 === 0 ? '#48882f' : '#3d7927'}
          />
        ))}

        {/* Broadcast lighting vignette */}
        <rect x="1.8" y="1.8" width="104.4" height="72.4" rx="1.6" fill="url(#pitchLight2D)" />

        {/* Regulation white markings */}
        <g stroke="rgba(248,250,252,0.82)" strokeWidth="0.36" fill="none">
          <rect x="4" y="4" width="100" height="68" />
          <line x1="54" y1="4" x2="54" y2="72" />
          <circle cx="54" cy="38" r="9.15" />
          <circle cx="54" cy="38" r="0.52" fill="#f8fafc" stroke="none" />

          {/* Left Box */}
          <rect x="4" y="17.8" width="16.5" height="40.4" />
          <rect x="4" y="28.8" width="5.5" height="18.4" />
          <path d="M 20.5 30.7 A 9.15 9.15 0 0 1 20.5 45.3" />
          <circle cx="15" cy="38" r="0.4" fill="#f8fafc" stroke="none" />

          {/* Right Box */}
          <rect x="87.5" y="17.8" width="16.5" height="40.4" />
          <rect x="98.5" y="28.8" width="5.5" height="18.4" />
          <path d="M 87.5 30.7 A 9.15 9.15 0 0 0 87.5 45.3" />
          <circle cx="93" cy="38" r="0.4" fill="#f8fafc" stroke="none" />

          {/* Goals with subtle net pattern */}
          <rect x="2.0" y="34.2" width="2.0" height="7.6" fill="rgba(255,255,255,0.12)" stroke="#f8fafc" strokeWidth="0.4" />
          <rect x="104" y="34.2" width="2.0" height="7.6" fill="rgba(255,255,255,0.12)" stroke="#f8fafc" strokeWidth="0.4" />

          {/* Corner arcs */}
          <path d="M 5.4 4 A 1.4 1.4 0 0 1 4 5.4" />
          <path d="M 102.6 4 A 1.4 1.4 0 0 0 104 5.4" />
          <path d="M 5.4 72 A 1.4 1.4 0 0 0 4 70.6" />
          <path d="M 102.6 72 A 1.4 1.4 0 0 1 104 70.6" />
        </g>

        {/* Subtle passing lane arrow when ball is traveling */}
        {passDist > 4 && (
          <line
            x1={4 + match.ballX}
            y1={4 + match.ballY}
            x2={4 + match.ballTargetX}
            y2={4 + match.ballTargetY}
            stroke="#fde047"
            strokeWidth="0.38"
            strokeDasharray="1.4 1.0"
            opacity="0.72"
          />
        )}

        {/* Home Players */}
        {activeHome.map((mp) => {
          const hasBall = match.ballCarrierId === mp.playerId;
          return (
            <g
              key={mp.playerId}
              filter="url(#playerShadow2D)"
              style={{
                transform: `translate(${4 + mp.x}px, ${4 + mp.y}px)`,
                transition: `transform ${transitionMs}ms linear`
              }}
            >
              {hasBall && (
                <>
                  <circle r="3.6" fill="rgba(253,224,71,0.16)" stroke="#fde047" strokeWidth="0.45" />
                  <text
                    x="0"
                    y="4.6"
                    textAnchor="middle"
                    fontSize="2.1"
                    fontWeight="700"
                    fill="#fef08a"
                  >
                    {shortName(mp.name)}
                  </text>
                </>
              )}
              <circle
                r="2.15"
                fill={mp.position === 'GK' ? '#f59e0b' : homeClub.primaryColor}
                stroke={homeClub.secondaryColor || '#f8fafc'}
                strokeWidth="0.42"
              />
              <text x="0" y="0.78" textAnchor="middle" fontSize="2.0" fontWeight="800" fill="#ffffff">
                {mp.number}
              </text>
              {mp.yellowCard && (
                <rect x="1.5" y="-2.6" width="1.0" height="1.4" rx="0.2" fill="#facc15" />
              )}
            </g>
          );
        })}

        {/* Away Players */}
        {activeAway.map((mp) => {
          const hasBall = match.ballCarrierId === mp.playerId;
          return (
            <g
              key={mp.playerId}
              filter="url(#playerShadow2D)"
              style={{
                transform: `translate(${4 + mp.x}px, ${4 + mp.y}px)`,
                transition: `transform ${transitionMs}ms linear`
              }}
            >
              {hasBall && (
                <>
                  <circle r="3.6" fill="rgba(253,224,71,0.16)" stroke="#fde047" strokeWidth="0.45" />
                  <text
                    x="0"
                    y="4.6"
                    textAnchor="middle"
                    fontSize="2.1"
                    fontWeight="700"
                    fill="#fef08a"
                  >
                    {shortName(mp.name)}
                  </text>
                </>
              )}
              <circle
                r="2.15"
                fill={mp.position === 'GK' ? '#84cc16' : awayClub.primaryColor}
                stroke={awayClub.secondaryColor || '#0f172a'}
                strokeWidth="0.42"
              />
              <text x="0" y="0.78" textAnchor="middle" fontSize="2.0" fontWeight="800" fill="#ffffff">
                {mp.number}
              </text>
              {mp.yellowCard && (
                <rect x="1.5" y="-2.6" width="1.0" height="1.4" rx="0.2" fill="#facc15" />
              )}
            </g>
          );
        })}

        {/* Football */}
        <g
          style={{
            transform: `translate(${4 + match.ballX}px, ${4 + match.ballY}px)`,
            transition: `transform ${Math.max(40, Math.round(transitionMs * 0.72))}ms linear`
          }}
        >
          <circle cx="0.25" cy="0.35" r="1.05" fill="rgba(0,0,0,0.48)" />
          <circle r="0.92" fill="#ffffff" stroke="#0f172a" strokeWidth="0.3" />
          <circle cx="-0.2" cy="-0.2" r="0.28" fill="#1e293b" />
        </g>
      </svg>

      {/* Broadcast Footer Bar */}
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
