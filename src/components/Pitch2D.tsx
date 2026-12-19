import React from 'react';
import type { Club, LiveMatchState } from '../types/game';

interface Pitch2DProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
}

export const Pitch2D: React.FC<Pitch2DProps> = ({ match, homeClub, awayClub }) => {
  const activeHome = match.homePlayers.filter((p) => !p.redCard && !p.subbedOut);
  const activeAway = match.awayPlayers.filter((p) => !p.redCard && !p.subbedOut);

  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-emerald-500/30 shadow-xl bg-[#144726]">
      <svg
        viewBox="0 0 106 74"
        className="w-full h-auto block select-none"
        role="img"
        aria-label="2D 比赛球场实时画面"
      >
        {/* Outer turf */}
        <rect x="0" y="0" width="106" height="74" fill="#134e27" />

        {/* Alternating grass stripes */}
        {Array.from({ length: 10 }).map((_, idx) => (
          <rect
            key={idx}
            x={3 + idx * 10}
            y="3"
            width="10"
            height="68"
            fill={idx % 2 === 0 ? '#185c30' : '#14522a'}
          />
        ))}

        {/* Pitch boundary lines (offset by 3,3 so 0..100 x 0..68 maps cleanly) */}
        <g stroke="rgba(255,255,255,0.55)" strokeWidth="0.45" fill="none">
          <rect x="3" y="3" width="100" height="68" />
          {/* Halfway line */}
          <line x1="53" y1="3" x2="53" y2="71" />
          {/* Center circle */}
          <circle cx="53" cy="37" r="9.15" />
          <circle cx="53" cy="37" r="0.6" fill="rgba(255,255,255,0.7)" />

          {/* Left Penalty Area */}
          <rect x="3" y="16.8" width="16.5" height="40.4" />
          <rect x="3" y="27.8" width="5.5" height="18.4" />
          <path d="M 19.5 29.8 A 9.15 9.15 0 0 1 19.5 44.2" />
          <circle cx="14" cy="37" r="0.45" fill="rgba(255,255,255,0.7)" />

          {/* Right Penalty Area */}
          <rect x="86.5" y="16.8" width="16.5" height="40.4" />
          <rect x="97.5" y="27.8" width="5.5" height="18.4" />
          <path d="M 86.5 29.8 A 9.15 9.15 0 0 0 86.5 44.2" />
          <circle cx="92" cy="37" r="0.45" fill="rgba(255,255,255,0.7)" />

          {/* Goals */}
          <rect x="1.2" y="33.3" width="1.8" height="7.4" stroke="rgba(255,255,255,0.8)" />
          <rect x="103" y="33.3" width="1.8" height="7.4" stroke="rgba(255,255,255,0.8)" />
        </g>

        {/* Home Players */}
        {activeHome.map((mp) => {
          const hasBall = match.ballCarrierId === mp.playerId;
          return (
            <g
              key={mp.playerId}
              style={{
                transform: `translate(${3 + mp.x}px, ${3 + mp.y}px)`,
                transition: 'transform 160ms linear'
              }}
            >
              {hasBall && (
                <circle r="3.4" fill="none" stroke="#fde047" strokeWidth="0.55" opacity="0.9" />
              )}
              <circle
                r="2.25"
                fill={mp.position === 'GK' ? '#f59e0b' : homeClub.primaryColor}
                stroke={homeClub.secondaryColor}
                strokeWidth="0.45"
              />
              <text
                x="0"
                y="0.85"
                textAnchor="middle"
                fontSize="2.2"
                fontWeight="700"
                fill="#ffffff"
              >
                {mp.number}
              </text>
              {mp.yellowCard && (
                <rect x="1.5" y="-2.7" width="1.1" height="1.5" rx="0.2" fill="#facc15" />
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
              style={{
                transform: `translate(${3 + mp.x}px, ${3 + mp.y}px)`,
                transition: 'transform 160ms linear'
              }}
            >
              {hasBall && (
                <circle r="3.4" fill="none" stroke="#fde047" strokeWidth="0.55" opacity="0.9" />
              )}
              <circle
                r="2.25"
                fill={mp.position === 'GK' ? '#84cc16' : awayClub.primaryColor}
                stroke={awayClub.secondaryColor}
                strokeWidth="0.45"
              />
              <text
                x="0"
                y="0.85"
                textAnchor="middle"
                fontSize="2.2"
                fontWeight="700"
                fill="#ffffff"
              >
                {mp.number}
              </text>
              {mp.yellowCard && (
                <rect x="1.5" y="-2.7" width="1.1" height="1.5" rx="0.2" fill="#facc15" />
              )}
            </g>
          );
        })}

        {/* Football */}
        <g
          style={{
            transform: `translate(${3 + match.ballX}px, ${3 + match.ballY}px)`,
            transition: 'transform 120ms linear'
          }}
        >
          <circle cx="0.3" cy="0.4" r="1.25" fill="rgba(0,0,0,0.45)" />
          <circle r="1.15" fill="#ffffff" stroke="#0f172a" strokeWidth="0.35" />
        </g>
      </svg>

      {/* Team legend overlay */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/75 text-[11px] border-t border-white/10">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: homeClub.primaryColor, borderColor: homeClub.secondaryColor }}
          />
          <span className="font-medium text-slate-200">{homeClub.shortName} (主)</span>
        </div>
        <div className="text-slate-400">进攻方向：主队 → | ← 客队</div>
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-slate-200">{awayClub.shortName} (客)</span>
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border"
            style={{ backgroundColor: awayClub.primaryColor, borderColor: awayClub.secondaryColor }}
          />
        </div>
      </div>
    </div>
  );
};
