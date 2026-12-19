import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Search,
  Sparkles,
  Star,
  Users,
  X
} from 'lucide-react';
import type { GameState, Player, PlayerAttributes } from '../types/game';
import {
  formatCALabel,
  formatMoney,
  formatWage,
  getAttributeDisplay,
  getAvgRating,
  getCADisplay,
  getDetailedRoleLabel,
  getPADisplay,
  positionColor,
  shouldHideCA,
  shouldHidePA
} from '../engine/utils';
import { pushBackHandler } from '../utils/nativeDisplay';
import { getAttrBadgeColorClass } from '../utils/userPreferences';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayerComparisonModalProps {
  playerA: Player;
  initialPlayerBId?: string;
  state: GameState;
  onClose: () => void;
  onSelectClub?: (clubId: string) => void;
}

const COMPARE_GROUPS: {
  id: 'tech' | 'mental' | 'phys';
  title: string;
  items: { key: keyof PlayerAttributes; label: string }[];
}[] = [
  {
    id: 'tech',
    title: '技术能力',
    items: [
      { key: 'finishing', label: '射门' },
      { key: 'longShots', label: '远射' },
      { key: 'passing', label: '传球' },
      { key: 'dribbling', label: '盘带' },
      { key: 'firstTouch', label: '停球' },
      { key: 'tackling', label: '抢断' },
      { key: 'marking', label: '盯人' },
      { key: 'heading', label: '头球' },
      { key: 'crossing', label: '传中' }
    ]
  },
  {
    id: 'mental',
    title: '精神意识',
    items: [
      { key: 'vision', label: '视野' },
      { key: 'decisions', label: '决断' },
      { key: 'composure', label: '镇定' },
      { key: 'positioning', label: '站位' },
      { key: 'offTheBall', label: '跑位' },
      { key: 'workRate', label: '投入' },
      { key: 'determination', label: '意志' },
      { key: 'leadership', label: '领导' }
    ]
  },
  {
    id: 'phys',
    title: '身体与门将',
    items: [
      { key: 'pace', label: '速度' },
      { key: 'acceleration', label: '爆发' },
      { key: 'stamina', label: '耐力' },
      { key: 'strength', label: '强壮' },
      { key: 'jumping', label: '弹跳' },
      { key: 'agility', label: '敏捷' },
      { key: 'reflexes', label: '反应' },
      { key: 'handling', label: '手控' }
    ]
  }
];

function computeRadarAxes(p: Player) {
  return [
    { label: '进攻', val: Math.round((p.attributes.finishing + p.attributes.composure) / 2) },
    { label: '组织', val: Math.round((p.attributes.passing + p.attributes.vision) / 2) },
    { label: '技术', val: Math.round((p.attributes.dribbling + p.attributes.firstTouch) / 2) },
    { label: '防守', val: Math.round((p.attributes.tackling + p.attributes.positioning) / 2) },
    { label: '体能', val: Math.round((p.attributes.stamina + p.attributes.strength) / 2) },
    { label: '速度', val: Math.round((p.attributes.pace + p.attributes.agility) / 2) }
  ];
}

export const PlayerComparisonModal: React.FC<PlayerComparisonModalProps> = ({
  playerA: initialPlayerA,
  initialPlayerBId,
  state,
  onClose,
  onSelectClub
}) => {
  useEffect(() => pushBackHandler(() => { onClose(); return true; }), [onClose]);

  const userClub = state.clubs[state.userClubId];
  const hideCA = shouldHideCA();
  const hidePA = shouldHidePA();
  const shortlistIds = state.shortlistedPlayerIds ?? [];

  const [playerAId, setPlayerAId] = useState<string>(initialPlayerA.id);
  const [searchQuery, setSearchQuery] = useState('');
  const [pickerSource, setPickerSource] = useState<'same_pos' | 'shortlist' | 'all'>('same_pos');
  const [attrGroupFilter, setAttrGroupFilter] = useState<'all' | 'tech' | 'mental' | 'phys'>('all');

  const playerA = state.players[playerAId] ?? initialPlayerA;

  const defaultBId = useMemo(() => {
    if (initialPlayerBId && state.players[initialPlayerBId] && initialPlayerBId !== playerA.id) {
      return initialPlayerBId;
    }
    const shortlistedPeer = shortlistIds.find((id) => id !== playerA.id && state.players[id]);
    if (shortlistedPeer) return shortlistedPeer;
    const peers = Object.values(state.players)
      .filter((p) => p.id !== playerA.id && p.position === playerA.position && !p.isYouth)
      .sort((a, b) => Math.abs(b.ca - playerA.ca) < Math.abs(a.ca - playerA.ca) ? 0 : b.ca - a.ca);
    return (
      peers.find((p) => Math.abs(p.ca - playerA.ca) <= 12)?.id ??
      peers[0]?.id ??
      Object.values(state.players).find((p) => p.id !== playerA.id)?.id ??
      playerA.id
    );
  }, [initialPlayerBId, playerA.id, playerA.position, playerA.ca, shortlistIds, state.players]);

  const [playerBId, setPlayerBId] = useState<string>(defaultBId);
  const playerB = state.players[playerBId] ?? playerA;

  const clubA = playerA.clubId ? state.clubs[playerA.clubId] : null;
  const clubB = playerB.clubId ? state.clubs[playerB.clubId] : null;

  const candidatePool = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = Object.values(state.players).filter((p) => p.id !== playerA.id);
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.englishName ?? '').toLowerCase().includes(q) ||
          (p.clubId ? state.clubs[p.clubId]?.name ?? '' : '').toLowerCase().includes(q)
      );
      return list.sort((a, b) => b.marketValue - a.marketValue).slice(0, 24);
    }
    if (pickerSource === 'shortlist') {
      list = list.filter((p) => shortlistIds.includes(p.id));
    } else if (pickerSource === 'same_pos') {
      list = list.filter((p) => p.position === playerA.position && !p.isYouth);
    } else {
      list = list.filter((p) => !p.isYouth);
    }
    return list
      .sort((a, b) => Math.abs(a.ca - playerA.ca) - Math.abs(b.ca - playerA.ca))
      .slice(0, 24);
  }, [playerA.id, playerA.position, playerA.ca, pickerSource, searchQuery, shortlistIds, state.players, state.clubs]);

  const axesA = computeRadarAxes(playerA);
  const axesB = computeRadarAxes(playerB);
  const toPolygon = (axes: { label: string; val: number }[]) =>
    axes
      .map((a, i) => {
        const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        const r = (a.val / 20) * 38;
        return `${50 + Math.cos(angle) * r},${50 + Math.sin(angle) * r}`;
      })
      .join(' ');

  const caDispA = getCADisplay(playerA, playerA.clubId === userClub.id);
  const caDispB = getCADisplay(playerB, playerB.clubId === userClub.id);
  const paA = getPADisplay(playerA, userClub.facilities.scoutingLevel, playerA.clubId === userClub.id);
  const paB = getPADisplay(playerB, userClub.facilities.scoutingLevel, playerB.clubId === userClub.id);

  const swapSides = () => {
    setPlayerAId(playerB.id);
    setPlayerBId(playerA.id);
  };

  const renderMetricRow = (
    label: string,
    valA: string | number,
    valB: string | number,
    winner?: 'A' | 'B' | 'tie'
  ) => (
    <div
      key={label}
      className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-2 px-3 text-xs border-b border-slate-800/70 last:border-b-0"
    >
      <div
        className={`text-left font-bold ${
          winner === 'A' ? 'text-emerald-400' : 'text-slate-200'
        }`}
      >
        {valA}
      </div>
      <div className="text-[11px] font-semibold text-slate-400 px-2">{label}</div>
      <div
        className={`text-right font-bold ${
          winner === 'B' ? 'text-sky-400' : 'text-slate-200'
        }`}
      >
        {valB}
      </div>
    </div>
  );

  const caLabelA = hideCA
    ? caDispA.unlockedExact
      ? formatCALabel(playerA.ca)
      : caDispA.shortLabel
    : caDispA.label;
  const caLabelB = hideCA
    ? caDispB.unlockedExact
      ? formatCALabel(playerB.ca)
      : caDispB.shortLabel
    : caDispB.label;
  const avgA = Number(getAvgRating(playerA)) || 0;
  const avgB = Number(getAvgRating(playerB)) || 0;

  return (
    <div className="fixed inset-0 z-[72] bg-[#0b111e] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="safe-modal-top px-4 pb-3 border-b border-slate-800 bg-slate-900/95 shrink-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-white truncate">
              双球员全维度对比分析
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              雷达战力叠加 · 身价数据对比 · 25项核心属性逐一差值对照
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={swapSides}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> 互换
          </button>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700"
            aria-label="关闭球员对比"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        {/* Player B Picker & Quick Switch */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center gap-2 flex-wrap justify-between">
            <span className="text-xs font-bold text-sky-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> 挑选对比球员（右侧）
            </span>
            <div className="flex gap-1 text-[11px]">
              {(
                [
                  ['same_pos', '同位置'],
                  ['shortlist', `关注列表(${shortlistIds.length})`],
                  ['all', '全欧球星']
                ] as const
              ).map(([src, lbl]) => (
                <button
                  key={src}
                  onClick={() => setPickerSource(src)}
                  className={`px-2 py-1 rounded-lg font-bold border ${
                    pickerSource === src
                      ? 'bg-sky-600 border-sky-400 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入中英文姓名或俱乐部搜索对比对象..."
              className="bg-transparent text-xs text-white outline-none w-full"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {candidatePool.length === 0 ? (
              <span className="text-[11px] text-slate-400 py-1">
                {pickerSource === 'shortlist'
                  ? '关注列表暂无其他候选球员，请先在转会市场或球员详情页点击「关注收藏」。'
                  : '暂无符合条件的对比球员，请调整筛选范围。'}
              </span>
            ) : (
              candidatePool.map((cand) => {
                const selected = cand.id === playerB.id;
                const cc = cand.clubId ? state.clubs[cand.clubId] : null;
                return (
                  <button
                    key={cand.id}
                    onClick={() => setPlayerBId(cand.id)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-left transition flex items-center gap-1.5 ${
                      selected
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300'
                    }`}
                  >
                    <PlayerAvatar
                      avatar={cand.avatar}
                      primaryColor={cc?.primaryColor}
                      secondaryColor={cc?.secondaryColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold whitespace-nowrap">{cand.name}</div>
                      <div className="text-[9px] opacity-80 whitespace-nowrap">
                        {cc?.shortName ?? '自由身'} · {formatMoney(cand.marketValue)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Face-Off Banner + Radar Overlay */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { p: playerA, c: clubA, side: 'A', color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' },
              { p: playerB, c: clubB, side: 'B', color: 'border-sky-500/40 bg-sky-500/10 text-sky-400' }
            ].map(({ p, c, side, color }) => (
              <div key={side} className={`rounded-xl p-3 border ${color} flex items-center gap-2.5`}>
                <PlayerAvatar
                  avatar={p.avatar}
                  primaryColor={c?.primaryColor}
                  secondaryColor={c?.secondaryColor}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border ${positionColor(p.position)}`}>
                      {getDetailedRoleLabel(p.primaryRole ?? 'CM')}
                    </span>
                    <span className="text-[10px] font-bold opacity-80">{side} 方</span>
                  </div>
                  <div className="text-sm font-black text-white truncate mt-0.5">{p.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {p.age}岁 ·{' '}
                    {c && onSelectClub ? (
                      <button
                        onClick={() => onSelectClub(c.id)}
                        className="underline font-bold"
                      >
                        {c.shortName}
                      </button>
                    ) : (
                      c?.shortName ?? '自由球员'
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Dual Polygon SVG Radar */}
          <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-800/40 rounded-xl p-3 border border-slate-800">
            <svg viewBox="0 0 100 100" className="w-40 h-40 shrink-0">
              {[14, 26, 38].map((r) => (
                <polygon
                  key={r}
                  points={[0, 1, 2, 3, 4, 5]
                    .map((i) => {
                      const a = (Math.PI * 2 * i) / 6 - Math.PI / 2;
                      return `${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="rgba(148,163,184,0.28)"
                  strokeWidth="0.8"
                />
              ))}
              <polygon
                points={toPolygon(axesA)}
                fill="rgba(16,185,129,0.28)"
                stroke="#10b981"
                strokeWidth="1.6"
              />
              <polygon
                points={toPolygon(axesB)}
                fill="rgba(56,189,248,0.24)"
                stroke="#38bdf8"
                strokeWidth="1.6"
                strokeDasharray="2 1"
              />
              {axesA.map((ax, i) => {
                const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
                const x = 50 + Math.cos(angle) * 45;
                const y = 50 + Math.sin(angle) * 45;
                return (
                  <text
                    key={ax.label}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="6"
                    fill="currentColor"
                    className="text-slate-200 font-semibold"
                  >
                    {ax.label}
                  </text>
                );
              })}
            </svg>

            <div className="flex-1 w-full space-y-2 text-xs">
              <div className="flex items-center gap-4 text-[11px] font-bold">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <span className="w-3 h-3 rounded bg-emerald-500/40 border border-emerald-400 inline-block" />
                  {playerA.name}
                </span>
                <span className="flex items-center gap-1.5 text-sky-400">
                  <span className="w-3 h-3 rounded bg-sky-500/40 border border-sky-400 inline-block" />
                  {playerB.name}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {axesA.map((axA, idx) => {
                  const axB = axesB[idx];
                  const diff = axA.val - axB.val;
                  return (
                    <div
                      key={axA.label}
                      className="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="text-slate-400">{axA.label}</span>
                      <span className="font-black">
                        <span className="text-emerald-400">{axA.val}</span>
                        <span className="text-slate-500 mx-1">:</span>
                        <span className="text-sky-400">{axB.val}</span>
                        {diff !== 0 && (
                          <span
                            className={`ml-1 text-[10px] ${
                              diff > 0 ? 'text-emerald-400' : 'text-sky-400'
                            }`}
                          >
                            ({diff > 0 ? `+${diff}` : diff})
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Key KPI Comparison Card */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 text-xs font-bold text-white flex items-center justify-between">
            <span>综合评估与赛季表现对比</span>
            {hideCA || hidePA ? (
              <span className="text-[10px] text-amber-400 flex items-center gap-1">
                <Star className="w-3 h-3" /> 当前按保密隐藏设置展示
              </span>
            ) : null}
          </div>
          {renderMetricRow(
            hideCA ? '综合战力评级' : '当前能力 CA',
            caLabelA,
            caLabelB,
            hideCA || !caDispA.unlockedExact || !caDispB.unlockedExact
              ? 'tie'
              : playerA.ca > playerB.ca
                ? 'A'
                : playerA.ca < playerB.ca
                  ? 'B'
                  : 'tie'
          )}
          {renderMetricRow(
            '潜力评估 PA',
            hidePA ? 'PA 已隐藏' : paA.label,
            hidePA ? 'PA 已隐藏' : paB.label,
            'tie'
          )}
          {renderMetricRow(
            '市场估值',
            formatMoney(playerA.marketValue),
            formatMoney(playerB.marketValue),
            playerA.marketValue > playerB.marketValue
              ? 'A'
              : playerA.marketValue < playerB.marketValue
                ? 'B'
                : 'tie'
          )}
          {renderMetricRow(
            '当前周薪',
            formatWage(playerA.wage),
            formatWage(playerB.wage),
            playerA.wage < playerB.wage ? 'A' : playerA.wage > playerB.wage ? 'B' : 'tie'
          )}
          {renderMetricRow(
            '年龄 / 合同期',
            `${playerA.age}岁 (至${playerA.contractEndSeason})`,
            `${playerB.age}岁 (至${playerB.contractEndSeason})`,
            playerA.age < playerB.age ? 'A' : playerA.age > playerB.age ? 'B' : 'tie'
          )}
          {renderMetricRow(
            '本季出场 / 进助',
            `${playerA.seasonStats.appearances}场 ${playerA.seasonStats.goals}球${playerA.seasonStats.assists}助`,
            `${playerB.seasonStats.appearances}场 ${playerB.seasonStats.goals}球${playerB.seasonStats.assists}助`,
            playerA.seasonStats.goals + playerA.seasonStats.assists >
            playerB.seasonStats.goals + playerB.seasonStats.assists
              ? 'A'
              : playerA.seasonStats.goals + playerA.seasonStats.assists <
                  playerB.seasonStats.goals + playerB.seasonStats.assists
                ? 'B'
                : 'tie'
          )}
          {renderMetricRow(
            '赛季均分',
            getAvgRating(playerA),
            getAvgRating(playerB),
            avgA > avgB ? 'A' : avgA < avgB ? 'B' : 'tie'
          )}
        </div>

        {/* 25-Attribute Detailed Table */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-white">25 项细腻属性逐项差异</span>
            <div className="flex gap-1 text-[11px]">
              {(
                [
                  ['all', '全部'],
                  ['tech', '技术'],
                  ['mental', '精神'],
                  ['phys', '身体/门将']
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setAttrGroupFilter(k)}
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    attrGroupFilter === k
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-800/70">
            {COMPARE_GROUPS.filter(
              (g) => attrGroupFilter === 'all' || attrGroupFilter === g.id
            ).map((group) => (
              <div key={group.id} className="p-3 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-400">{group.title}</div>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const valA = playerA.attributes[item.key];
                    const valB = playerB.attributes[item.key];
                    const dispA = getAttributeDisplay(valA, playerA.scoutProgress, playerA.clubId === userClub.id, item.key);
                    const dispB = getAttributeDisplay(valB, playerB.scoutProgress, playerB.clubId === userClub.id, item.key);
                    const diff = dispA.unlockedExact && dispB.unlockedExact ? valA - valB : null;
                    return (
                      <div
                        key={item.key}
                        className="grid grid-cols-[1fr_76px_1fr] items-center gap-2 text-xs py-0.5"
                      >
                        <div className="flex items-center justify-start gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded border text-xs font-bold ${
                              dispA.unlockedExact
                                ? getAttrBadgeColorClass(valA)
                                : 'bg-slate-800/80 border-slate-700 text-slate-400'
                            }`}
                          >
                            {dispA.label}
                          </span>
                          {diff !== null && diff > 0 && (
                            <span className="text-[10px] font-black text-emerald-400">
                              +{diff}
                            </span>
                          )}
                        </div>
                        <div className="text-center text-[11px] text-slate-300 font-medium">
                          {item.label}
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          {diff !== null && diff < 0 && (
                            <span className="text-[10px] font-black text-sky-400">
                              +{Math.abs(diff)}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded border text-xs font-bold ${
                              dispB.unlockedExact
                                ? getAttrBadgeColorClass(valB)
                                : 'bg-slate-800/80 border-slate-700 text-slate-400'
                            }`}
                          >
                            {dispB.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
