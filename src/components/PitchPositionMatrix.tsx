import React, { useState } from 'react';
import type { DetailedRole, Player } from '../types/game';
import {
  caColorClass,
  formatCALabel,
  getDetailedRoleLabel,
  getPlayerRoleMap,
  positionColor,
  shouldHideCA
} from '../engine/utils';
import { PlayerAvatar } from './PlayerAvatar';

interface PitchPositionMatrixProps {
  players: Player[];
  primaryColor?: string;
  secondaryColor?: string;
  onSelectPlayer?: (player: Player) => void;
  title?: string;
  compactSinglePlayer?: Player;
}

const FM27_ZONE_NODES: {
  role: DetailedRole;
  short: string;
  xPct: number;
  yPct: number;
}[] = [
  { role: 'ST', short: 'ST 突前', xPct: 50, yPct: 11 },
  { role: 'CF', short: 'CF 影锋', xPct: 50, yPct: 24 },
  { role: 'LW', short: 'LW 左边锋', xPct: 16, yPct: 19 },
  { role: 'RW', short: 'RW 右边锋', xPct: 84, yPct: 19 },
  { role: 'CAM', short: 'CAM 前腰', xPct: 50, yPct: 37 },
  { role: 'LM', short: 'LM 左前卫', xPct: 15, yPct: 43 },
  { role: 'CM', short: 'CM 中前卫', xPct: 50, yPct: 51 },
  { role: 'RM', short: 'RM 右前卫', xPct: 85, yPct: 43 },
  { role: 'DM', short: 'DM 后腰', xPct: 50, yPct: 65 },
  { role: 'LWB', short: 'LWB 左翼卫', xPct: 14, yPct: 64 },
  { role: 'RWB', short: 'RWB 右翼卫', xPct: 86, yPct: 64 },
  { role: 'LB', short: 'LB 左后卫', xPct: 16, yPct: 81 },
  { role: 'CB', short: 'CB 中后卫', xPct: 50, yPct: 81 },
  { role: 'RB', short: 'RB 右后卫', xPct: 84, yPct: 81 },
  { role: 'GK', short: 'GK 门将', xPct: 50, yPct: 93 }
];

function heatBadgeColor(score: number): string {
  if (score >= 90) return 'bg-emerald-500 border-emerald-200 text-slate-950 shadow-emerald-500/40';
  if (score >= 70) return 'bg-lime-400 border-lime-200 text-slate-950';
  if (score >= 45) return 'bg-amber-400/80 border-amber-200 text-slate-950';
  return 'bg-slate-800/85 border-slate-600 text-slate-400';
}

export const PitchPositionMatrix: React.FC<PitchPositionMatrixProps> = ({
  players,
  primaryColor = '#10b981',
  secondaryColor = '#ffffff',
  onSelectPlayer,
  title = '全队 15 区战术专精分布',
  compactSinglePlayer
}) => {
  const [activeRole, setActiveRole] = useState<DetailedRole>(
    compactSinglePlayer?.primaryRole ?? 'ST'
  );

  if (compactSinglePlayer) {
    const roleMap = getPlayerRoleMap(compactSinglePlayer);
    return (
      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
          <span className="font-bold text-slate-200 leading-snug">
            十五区位置熟练度图谱（卓越 / 熟练 / 生疏）
          </span>
          <span className="text-emerald-400 font-bold shrink-0">
            最佳：{getDetailedRoleLabel(compactSinglePlayer.primaryRole ?? 'CM')}
          </span>
        </div>
        <div className="fm-preserve-dark relative h-64 rounded-xl overflow-hidden border border-emerald-500/30 bg-gradient-to-b from-emerald-950 via-emerald-900/75 to-emerald-950">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full opacity-25">
            <rect x="4" y="4" width="92" height="92" fill="none" stroke="#ffffff" strokeWidth="0.7" />
            <line x1="4" y1="50" x2="96" y2="50" stroke="#ffffff" strokeWidth="0.6" />
            <circle cx="50" cy="50" r="10" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            <rect x="26" y="4" width="48" height="16" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            <rect x="26" y="80" width="48" height="16" fill="none" stroke="#ffffff" strokeWidth="0.6" />
          </svg>
          {FM27_ZONE_NODES.map((z) => {
            const val = roleMap[z.role] ?? 15;
            return (
              <div
                key={z.role}
                style={{ left: `${z.xPct}%`, top: `${z.yPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <div
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-black border shadow ${heatBadgeColor(
                    val
                  )}`}
                >
                  {z.role} {val}%
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-center gap-3 text-[10px] text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> 卓越位置 (≥90%)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-lime-400 inline-block" /> 胜任位置 (70-89%)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 inline-block" /> 客串降效 (45-69%)
          </span>
        </div>
      </div>
    );
  }

  const byRole = (role: DetailedRole) => {
    const specialists = players
      .filter((p) => (getPlayerRoleMap(p)[role] ?? 0) >= 75)
      .sort((a, b) => b.ca - a.ca);
    const naturals = players.filter((p) => p.primaryRole === role);
    return { specialists, naturals };
  };

  const selectedList = byRole(activeRole).specialists;

  return (
    <div className="space-y-3">
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-black text-white">{title}</div>
            <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
              细化至 15 个场上战术位置（点击球场节点筛选卓越及胜任球员，客串不熟悉位置将影响赛场发挥）
            </div>
          </div>
          <span className="text-xs font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-lg shrink-0">
            覆盖 {players.length} 人
          </span>
        </div>

        <div className="fm-preserve-dark relative h-80 rounded-2xl overflow-hidden border border-emerald-500/30 bg-gradient-to-b from-[#0a3622] via-[#0e4a2f] to-[#0a3622] shadow-inner">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full opacity-25">
            <rect x="4" y="4" width="92" height="92" fill="none" stroke="#ffffff" strokeWidth="0.7" />
            <line x1="4" y1="50" x2="96" y2="50" stroke="#ffffff" strokeWidth="0.6" />
            <circle cx="50" cy="50" r="10" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            <rect x="24" y="4" width="52" height="15" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            <rect x="24" y="81" width="52" height="15" fill="none" stroke="#ffffff" strokeWidth="0.6" />
          </svg>

          {FM27_ZONE_NODES.map((z) => {
            const { specialists, naturals } = byRole(z.role);
            const active = activeRole === z.role;
            const depthColor =
              specialists.length === 0
                ? 'bg-rose-500/25 border-rose-400/70 text-rose-200'
                : specialists.length === 1
                  ? 'bg-amber-500/25 border-amber-400/70 text-amber-200'
                  : 'bg-emerald-500/30 border-emerald-400/80 text-emerald-100';

            return (
              <button
                key={z.role}
                onClick={() => setActiveRole(z.role)}
                style={{ left: `${z.xPct}%`, top: `${z.yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded-lg border text-center transition min-w-[66px] ${
                  active
                    ? 'bg-emerald-500 text-slate-950 border-white shadow-lg scale-110 z-10'
                    : `${depthColor} hover:scale-105`
                }`}
              >
                <div className="text-[10px] font-black leading-none">{z.short}</div>
                <div className="text-[9px] font-bold mt-0.5 leading-none opacity-90">
                  {specialists.length}人 ({naturals.length}卓越)
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Specialists List for Selected Role */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between text-xs px-1">
          <span className="font-bold text-white">
            「{getDetailedRoleLabel(activeRole)} ({activeRole})」可用人选（{selectedList.length}名）
          </span>
          <span className="text-[11px] text-slate-400">熟练度 ≥75%</span>
        </div>

        {selectedList.length === 0 ? (
          <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-center">
            ⚠️ 当前阵容在该位置缺乏熟练球员，强行客串将显著降低实战评分，建议引援或青训招才。
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {selectedList.map((p) => {
              const prof = getPlayerRoleMap(p)[activeRole] ?? 0;
              return (
                <div
                  key={p.id}
                  onClick={() => onSelectPlayer?.(p)}
                  className="py-2 px-2 flex items-center justify-between hover:bg-slate-800/40 rounded-lg cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar
                      avatar={p.avatar}
                      primaryColor={primaryColor}
                      secondaryColor={secondaryColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${positionColor(
                            p.position
                          )}`}
                        >
                          {getDetailedRoleLabel(p.primaryRole ?? 'CM')}
                        </span>
                        <span className="text-xs font-bold text-white truncate">{p.name}</span>
                        {p.isYouth && (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                            U18
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {p.age}岁 · 位置熟练度 {prof}% {p.primaryRole === activeRole ? '(卓越)' : prof >= 95 ? '(卓越)' : '(兼任)'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-xs font-black ${caColorClass(p.ca)}`}>
                      {shouldHideCA() ? formatCALabel(p.ca, { compact: true }) : `CA ${p.ca}`}
                    </div>
                    <div className="text-[10px] text-slate-400">体能 {p.fitness}%</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
