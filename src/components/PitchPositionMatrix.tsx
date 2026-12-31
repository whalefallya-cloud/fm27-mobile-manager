import React, { useState } from 'react';
import type { DetailedRole, Player, PlayerAttributes } from '../types/game';
import {
  caColorClass,
  formatCALabel,
  getDetailedRoleLabel,
  getPlayerRoleMap,
  positionColor,
  shouldHideCA
} from '../engine/utils';
import { displayPlayerName, tL, useLang } from '../i18n';
import { ROLE_EN } from '../i18n/gameLabels';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayerTable } from './PlayerTable';

export const ROLE_KEY_ATTRIBUTES: Record<
  DetailedRole,
  { key: (keyof PlayerAttributes)[]; important: (keyof PlayerAttributes)[] }
> = {
  GK: {
    key: ['reflexes', 'handling', 'positioning'],
    important: ['decisions', 'composure', 'passing', 'jumping', 'agility']
  },
  CB: {
    key: ['tackling', 'marking', 'heading', 'positioning', 'strength', 'jumping'],
    important: ['composure', 'decisions', 'pace', 'passing', 'leadership', 'determination']
  },
  LB: {
    key: ['tackling', 'marking', 'crossing', 'pace', 'stamina', 'positioning'],
    important: ['acceleration', 'workRate', 'dribbling', 'passing', 'agility']
  },
  RB: {
    key: ['tackling', 'marking', 'crossing', 'pace', 'stamina', 'positioning'],
    important: ['acceleration', 'workRate', 'dribbling', 'passing', 'agility']
  },
  LWB: {
    key: ['crossing', 'pace', 'stamina', 'workRate', 'tackling', 'acceleration'],
    important: ['dribbling', 'passing', 'positioning', 'agility', 'offTheBall']
  },
  RWB: {
    key: ['crossing', 'pace', 'stamina', 'workRate', 'tackling', 'acceleration'],
    important: ['dribbling', 'passing', 'positioning', 'agility', 'offTheBall']
  },
  DM: {
    key: ['tackling', 'marking', 'positioning', 'passing', 'decisions', 'workRate'],
    important: ['stamina', 'strength', 'composure', 'vision', 'firstTouch']
  },
  CM: {
    key: ['passing', 'vision', 'decisions', 'firstTouch', 'stamina', 'workRate'],
    important: ['composure', 'tackling', 'dribbling', 'offTheBall', 'longShots']
  },
  LM: {
    key: ['crossing', 'dribbling', 'pace', 'stamina', 'workRate', 'passing'],
    important: ['acceleration', 'offTheBall', 'firstTouch', 'agility', 'vision']
  },
  RM: {
    key: ['crossing', 'dribbling', 'pace', 'stamina', 'workRate', 'passing'],
    important: ['acceleration', 'offTheBall', 'firstTouch', 'agility', 'vision']
  },
  CAM: {
    key: ['passing', 'vision', 'firstTouch', 'dribbling', 'decisions', 'composure'],
    important: ['offTheBall', 'finishing', 'longShots', 'agility', 'acceleration']
  },
  LW: {
    key: ['dribbling', 'pace', 'acceleration', 'crossing', 'firstTouch', 'agility'],
    important: ['offTheBall', 'finishing', 'composure', 'passing', 'longShots']
  },
  RW: {
    key: ['dribbling', 'pace', 'acceleration', 'crossing', 'firstTouch', 'agility'],
    important: ['offTheBall', 'finishing', 'composure', 'passing', 'longShots']
  },
  CF: {
    key: ['finishing', 'firstTouch', 'passing', 'vision', 'composure', 'offTheBall'],
    important: ['dribbling', 'decisions', 'acceleration', 'longShots', 'agility']
  },
  ST: {
    key: ['finishing', 'offTheBall', 'composure', 'firstTouch', 'pace', 'heading'],
    important: ['acceleration', 'strength', 'jumping', 'decisions', 'dribbling']
  }
};

interface PitchPositionMatrixProps {
  players: Player[];
  primaryColor?: string;
  secondaryColor?: string;
  onSelectPlayer?: (player: Player) => void;
  title?: string;
  compactSinglePlayer?: Player;
  selectedRole?: DetailedRole | null;
  onSelectRole?: (role: DetailedRole) => void;
}

const FM27_ZONE_NODES: {
  role: DetailedRole;
  short: string;
  shortEn: string;
  xPct: number;
  yPct: number;
}[] = [
  { role: 'ST', short: 'ST 突前', shortEn: 'ST', xPct: 50, yPct: 11 },
  { role: 'CF', short: 'CF 影锋', shortEn: 'CF', xPct: 50, yPct: 24 },
  { role: 'LW', short: 'LW 左边锋', shortEn: 'LW', xPct: 16, yPct: 19 },
  { role: 'RW', short: 'RW 右边锋', shortEn: 'RW', xPct: 84, yPct: 19 },
  { role: 'CAM', short: 'CAM 前腰', shortEn: 'CAM', xPct: 50, yPct: 37 },
  { role: 'LM', short: 'LM 左前卫', shortEn: 'LM', xPct: 15, yPct: 43 },
  { role: 'CM', short: 'CM 中前卫', shortEn: 'CM', xPct: 50, yPct: 51 },
  { role: 'RM', short: 'RM 右前卫', shortEn: 'RM', xPct: 85, yPct: 43 },
  { role: 'DM', short: 'DM 后腰', shortEn: 'DM', xPct: 50, yPct: 65 },
  { role: 'LWB', short: 'LWB 左翼卫', shortEn: 'LWB', xPct: 14, yPct: 64 },
  { role: 'RWB', short: 'RWB 右翼卫', shortEn: 'RWB', xPct: 86, yPct: 64 },
  { role: 'LB', short: 'LB 左后卫', shortEn: 'LB', xPct: 16, yPct: 81 },
  { role: 'CB', short: 'CB 中后卫', shortEn: 'CB', xPct: 50, yPct: 81 },
  { role: 'RB', short: 'RB 右后卫', shortEn: 'RB', xPct: 84, yPct: 81 },
  { role: 'GK', short: 'GK 门将', shortEn: 'GK', xPct: 50, yPct: 93 }
];

function caGradeEn(ca: number): string {
  if (ca >= 180) return 'World-Class';
  if (ca >= 165) return 'Elite';
  if (ca >= 150) return 'Star';
  if (ca >= 135) return 'Top-Flight';
  if (ca >= 120) return 'Squad';
  if (ca >= 100) return 'Backup';
  return 'Prospect';
}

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
  title,
  compactSinglePlayer,
  selectedRole,
  onSelectRole
}) => {
  const lang = useLang();
  const resolvedTitle = title ?? tL(lang, '全队 15 区战术专精分布', '15-Zone Tactical Familiarity');
  const roleLabel = (role: DetailedRole) =>
    lang === 'en' ? ROLE_EN[role] : getDetailedRoleLabel(role);
  const [activeRole, setActiveRole] = useState<DetailedRole>(
    compactSinglePlayer?.primaryRole ?? 'ST'
  );

  if (compactSinglePlayer) {
    const roleMap = getPlayerRoleMap(compactSinglePlayer);
    const activeHighlightRole = selectedRole ?? null;
    return (
      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
          <span className="font-bold text-slate-200 leading-snug">
            {onSelectRole
              ? tL(lang, '十五区位置熟练度图谱（点击位置高亮关键属性）', '15-Zone Familiarity (tap a role to highlight attributes)')
              : tL(lang, '十五区位置熟练度图谱（卓越 / 熟练 / 生疏）', '15-Zone Position Familiarity (Natural / Competent / Unfamiliar)')}
          </span>
          <span className="text-emerald-400 font-bold shrink-0">
            {tL(lang, '最佳：', 'Best: ')}{roleLabel(compactSinglePlayer.primaryRole ?? 'CM')}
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
            const isSelected = activeHighlightRole === z.role;
            if (onSelectRole) {
              return (
                <button
                  key={z.role}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectRole(z.role)}
                  style={{ left: `${z.xPct}%`, top: `${z.yPct}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-transform cursor-pointer ${
                    isSelected ? 'scale-110 z-20' : 'hover:scale-105 z-10'
                  }`}
                >
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-black border shadow whitespace-nowrap ${heatBadgeColor(
                      val
                    )} ${isSelected ? 'ring-2 ring-white ring-offset-1 ring-offset-emerald-950' : ''}`}
                  >
                    {z.role} {val}%
                  </span>
                </button>
              );
            }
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
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> {tL(lang, '卓越位置 (≥90%)', 'Natural (≥90%)')}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-lime-400 inline-block" /> {tL(lang, '胜任位置 (70-89%)', 'Competent (70-89%)')}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 inline-block" /> {tL(lang, '客串降效 (45-69%)', 'Makeshift (45-69%)')}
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
            <div className="text-sm font-black text-white">{resolvedTitle}</div>
            <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
              {tL(
                lang,
                '细化至 15 个场上战术位置（点击球场节点筛选卓越及胜任球员，客串不熟悉位置将影响赛场发挥）',
                '15 tactical zones. Tap any node to view natural and competent players; playing out of position reduces effectiveness.'
              )}
            </div>
          </div>
          <span className="text-xs font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-lg shrink-0">
            {tL(lang, `覆盖 ${players.length} 人`, `${players.length} Players`)}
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
                <div className="text-[10px] font-black leading-none">{lang === 'en' ? z.shortEn : z.short}</div>
                <div className="text-[9px] font-bold mt-0.5 leading-none opacity-90">
                  {tL(
                    lang,
                    `${specialists.length}人 (${naturals.length}卓越)`,
                    `${specialists.length} (${naturals.length} nat.)`
                  )}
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
            {tL(
              lang,
              `「${roleLabel(activeRole)} (${activeRole})」可用人选（${selectedList.length}名）`,
              `${roleLabel(activeRole)} (${activeRole}) — ${selectedList.length} options`
            )}
          </span>
          <span className="text-[11px] text-slate-400">{tL(lang, '熟练度 ≥75%', 'Familiarity ≥75%')}</span>
        </div>

        {selectedList.length === 0 ? (
          <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-center">
            {tL(
              lang,
              '⚠️ 当前阵容在该位置缺乏熟练球员，强行客串将显著降低实战评分，建议引援或青训招才。',
              '⚠️ No natural or competent cover here. Playing out of position hurts match ratings — consider signing or promoting youth.'
            )}
          </div>
        ) : (
          <PlayerTable
            className="fm-ptable-matrix"
            columns={[
              { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
              { key: 'name', label: tL(lang, '姓名', 'Name') },
              { key: 'age', label: tL(lang, '年龄', 'Age'), align: 'right' },
              { key: 'progress', label: tL(lang, '熟练度', 'Familiarity'), align: 'right' },
              { key: 'fitness', label: tL(lang, '体能', 'Cond'), align: 'right' },
              { key: 'ca', label: 'CA', align: 'right' }
            ]}
          >
            {selectedList.map((p) => {
              const prof = getPlayerRoleMap(p)[activeRole] ?? 0;
              return (
                <tr key={p.id} onClick={() => onSelectPlayer?.(p)} className="fm-pt-row">
                  <td className="fm-col-pos fm-pt-badge"><span className={`text-[10px] px-1 rounded border font-bold ${positionColor(p.position)}`}>{roleLabel(p.primaryRole ?? 'CM')}</span></td>
                  <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
                    <span className="fm-pt-name-inner">
                      <span className="fm-pt-avatar"><PlayerAvatar avatar={p.avatar} primaryColor={primaryColor} secondaryColor={secondaryColor} size="sm" playerKey={p.englishName ?? p.name} playerId={p.id} /></span>
                      <span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span>
                      {p.isYouth && <span className="fm-pt-flag text-sky-300">U18</span>}
                    </span>
                  </td>
                  <td className="fm-col-age fm-num">{p.age}</td>
                  <td className="fm-col-progress fm-num" title={p.primaryRole === activeRole || prof >= 95 ? tL(lang, '卓越', 'Natural') : tL(lang, '兼任', 'Accomplished')}>{prof}%</td>
                  <td className="fm-col-fitness fm-num">{p.fitness}%</td>
                  <td className={`fm-col-ca fm-num font-black ${caColorClass(p.ca)}`}>
                    {shouldHideCA() ? (lang === 'en' ? caGradeEn(p.ca) : formatCALabel(p.ca, { compact: true })) : p.ca}
                  </td>
                </tr>
              );
            })}
          </PlayerTable>
        )}
      </div>
    </div>
  );
};
