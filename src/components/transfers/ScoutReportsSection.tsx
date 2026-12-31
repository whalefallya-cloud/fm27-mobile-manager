import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Star
} from 'lucide-react';
import type { GameState, Player, Position } from '../../types/game';
import {
  formatMoney,
  getCADisplay,
  positionColor,
  positionLabel
} from '../../engine/utils';
import {
  diagnoseSquadNeeds,
  type SquadNeedReasonCode
} from '../../engine/scoutingEngine';
import { PlayerAvatar } from '../PlayerAvatar';
import { displayClubName, displayPlayerName, type LanguageCode, tL } from '../../i18n';
import { POSITION_EN } from '../../i18n/gameLabels';
import { displayCAShort } from './transferDisplayHelpers';

type ScoutReportItem = NonNullable<GameState['scoutReports']>[number];

interface ScoutReportsSectionProps {
  state: GameState;
  reports: ScoutReportItem[];
  reportGradeFilter: 'REC' | 'ALL' | 'TOP';
  onChangeGradeFilter: (v: 'REC' | 'ALL' | 'TOP') => void;
  scoutSort: 'priority' | 'ca' | 'value' | 'age';
  scoutSortDir: 'asc' | 'desc';
  onSort: (key: string) => void;
  hideCA: boolean;
  shortlistSet: Set<string>;
  lang: LanguageCode;
  onSelectPlayer: (p: Player) => void;
  onToggleShortlist?: (playerId: string) => void;
  onComparePlayer?: (p: Player) => void;
  onBidPlayer: (playerId: string) => void;
}

function needReasonLabel(code: SquadNeedReasonCode, lang: LanguageCode): string {
  switch (code) {
    case 'thin':
      return tL(lang, '人手偏薄', 'Thin depth');
    case 'expiring':
      return tL(lang, '合同临期', 'Expiring');
    case 'aging':
      return tL(lang, '年龄偏大', 'Aging');
    case 'weak':
      return tL(lang, '战力短板', 'Below par');
    default:
      return tL(lang, '配置稳固', 'Solid');
  }
}

export const ScoutReportsSection: React.FC<ScoutReportsSectionProps> = ({
  state,
  reports,
  reportGradeFilter,
  onChangeGradeFilter,
  scoutSort,
  scoutSortDir,
  onSort,
  hideCA,
  shortlistSet,
  lang,
  onSelectPlayer,
  onToggleShortlist,
  onComparePlayer,
  onBidPlayer
}) => {
  const [expandedReportIds, setExpandedReportIds] = useState<Set<string>>(() => new Set());
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');

  const squadNeeds = useMemo(
    () => diagnoseSquadNeeds(state, state.userClubId),
    [state]
  );
  const needByPos = useMemo(
    () => Object.fromEntries(squadNeeds.map((n) => [n.position, n])),
    [squadNeeds]
  );

  const visibleReports = useMemo(
    () =>
      posFilter === 'ALL'
        ? reports
        : reports.filter((r) => state.players[r.playerId]?.position === posFilter),
    [reports, posFilter, state.players]
  );

  const toggleReportExpand = (id: string) => {
    setExpandedReportIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      {/* Compact Visual Squad Needs Diagnosis Card */}
      {squadNeeds.length > 0 && (
        <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-black text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-sky-400" />
              {tL(lang, '阵容短板诊断', 'Squad Needs Diagnosis')}
            </span>
            <span className="text-[11px] text-slate-400">
              {posFilter === 'ALL'
                ? tL(lang, '点击位置筛选对应推荐', 'Tap a line to filter reports')
                : tL(lang, '再次点击恢复全部', 'Tap again to clear')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {squadNeeds.map((n) => {
              const isSelected = posFilter === n.position;
              const statusTone =
                n.status === 'urgent'
                  ? {
                      badge: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
                      bar: 'bg-rose-500',
                      ring: 'border-rose-500/50',
                      label: tL(lang, '急需补强', 'Urgent')
                    }
                  : n.status === 'watch'
                    ? {
                        badge: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
                        bar: 'bg-amber-400',
                        ring: 'border-amber-500/40',
                        label: tL(lang, '值得留意', 'Watch')
                      }
                    : {
                        badge: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
                        bar: 'bg-emerald-500',
                        ring: 'border-slate-800',
                        label: tL(lang, '配置稳固', 'Solid')
                      };
              return (
                <button
                  key={n.position}
                  type="button"
                  onClick={() =>
                    setPosFilter((prev) => (prev === n.position ? 'ALL' : n.position))
                  }
                  className={`text-left rounded-xl p-2.5 border transition-colors bg-slate-950/60 space-y-1.5 ${
                    isSelected
                      ? 'border-sky-400 ring-1 ring-sky-400/60'
                      : `${statusTone.ring} hover:border-slate-600`
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${positionColor(n.position)}`}>
                      {lang === 'en' ? POSITION_EN[n.position] : positionLabel(n.position)}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${statusTone.badge}`}>
                      {statusTone.label}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${statusTone.bar}`}
                      style={{ width: `${Math.min(100, Math.max(10, n.needScore))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                    <span>
                      {tL(lang, `深度 ${n.count}/${n.idealDepth}`, `Depth ${n.count}/${n.idealDepth}`)}
                    </span>
                    <span>
                      {tL(lang, `均值 ${n.starterAvgCA}`, `Avg ${n.starterAvgCA}`)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {n.reasons.slice(0, 2).map((rc) => (
                      <span
                        key={rc}
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
                      >
                        {needReasonLabel(rc, lang)}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
          <span className="font-black text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-400" />{' '}
            {tL(lang, `球探重点推荐档案 (${visibleReports.length})`, `Scout Reports (${visibleReports.length})`)}
          </span>
          <div className="flex gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => onChangeGradeFilter('REC')}
              className={`px-2 py-0.5 rounded font-bold ${
                reportGradeFilter === 'REC' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              {tL(lang, '推荐', 'Fit')}
            </button>
            <button
              onClick={() => onChangeGradeFilter('TOP')}
              className={`px-2 py-0.5 rounded font-bold ${
                reportGradeFilter === 'TOP' ? 'bg-amber-600 text-white' : 'text-slate-400'
              }`}
            >
              {tL(lang, 'S/A 优先', 'S/A')}
            </button>
            <button
              onClick={() => onChangeGradeFilter('ALL')}
              className={`px-2 py-0.5 rounded font-bold ${
                reportGradeFilter === 'ALL' ? 'bg-slate-700 text-white' : 'text-slate-400'
              }`}
            >
              {tL(lang, '全部', 'All')}
            </button>
          </div>
        </div>

        {visibleReports.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            {tL(
              lang,
              '当前筛选下暂无球探评估报告。可切换「全部」或派遣挖掘小组解锁推荐。',
              'No scout reports match the current filter. Switch to "All" or send out scouts above.'
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Compact sort chips */}
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <span className="text-slate-400">{tL(lang, '排序', 'Sort')}:</span>
              {(
                [
                  ['priority', tL(lang, '评级', 'Grade')],
                  ['value', tL(lang, '估值', 'Value')],
                  ['ca', 'CA'],
                  ['age', tL(lang, '年龄', 'Age')]
                ] as const
              ).map(([key, label]) => {
                const active = scoutSort === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSort(key)}
                    className={`px-2 py-0.5 rounded-lg border font-bold inline-flex items-center gap-1 transition-colors ${
                      active
                        ? 'bg-sky-600/20 border-sky-500/50 text-sky-300'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                    {active && <span className="text-[9px]">{scoutSortDir === 'asc' ? '▲' : '▼'}</span>}
                  </button>
                );
              })}
            </div>

            {/* Clean full-width report cards (zero horizontal clipping) */}
            {visibleReports.map((rep) => {
              const p = state.players[rep.playerId];
              if (!p) return null;
              const c = p.clubId ? state.clubs[p.clubId] : null;
              const posNeed = needByPos[p.position];
              const gradeBadge =
                rep.grade === 'S'
                  ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                  : rep.grade === 'A'
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                    : rep.grade === 'B'
                      ? 'bg-sky-500/25 border-sky-400 text-sky-300'
                      : 'bg-slate-800 border-slate-700 text-slate-300';
              const verdictColor =
                rep.grade === 'S' || rep.grade === 'A'
                  ? 'text-emerald-300'
                  : rep.grade === 'B'
                    ? 'text-sky-300'
                    : 'text-slate-300';
              const fitTag =
                posNeed?.status === 'urgent'
                  ? {
                      cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300',
                      label: tL(lang, '补急缺', 'Urgent Fit')
                    }
                  : posNeed?.status === 'watch'
                    ? {
                        cls: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
                        label: tL(lang, '备选补强', 'Need Fit')
                      }
                    : null;
              const caDisp = getCADisplay(p, false);
              const isExpanded = expandedReportIds.has(rep.id);
              return (
                <div
                  key={rep.id}
                  className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
                      onClick={() => onSelectPlayer(p)}
                    >
                      <span className={`shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded border ${gradeBadge}`}>
                        {rep.grade}·{rep.priorityScore}
                      </span>
                      <span className="shrink-0">
                        <PlayerAvatar
                          avatar={p.avatar}
                          primaryColor={c?.primaryColor}
                          secondaryColor={c?.secondaryColor}
                          size="sm"
                          playerKey={p.englishName ?? p.name}
                          playerId={p.id}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white truncate">
                          {displayPlayerName(p, lang)}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] font-bold px-1 rounded border ${positionColor(p.position)}`}>
                            {lang === 'en' ? POSITION_EN[p.position] : positionLabel(p.position)}
                          </span>
                          {fitTag && (
                            <span className={`text-[10px] font-bold px-1 rounded border ${fitTag.cls}`}>
                              {fitTag.label}
                            </span>
                          )}
                          <span className="truncate">
                            {c ? displayClubName(c, true, lang) : tL(lang, '自由身', 'Free Agent')}
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">{tL(lang, `${p.age}岁`, `${p.age}y`)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onToggleShortlist && (
                        <button
                          type="button"
                          onClick={() => onToggleShortlist(p.id)}
                          className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 text-amber-300 flex items-center justify-center"
                          title={tL(lang, '加关注', 'Shortlist')}
                        >
                          <Star className={`w-3.5 h-3.5 ${shortlistSet.has(p.id) ? 'fill-amber-400' : ''}`} />
                        </button>
                      )}
                      {onComparePlayer && (
                        <button
                          type="button"
                          onClick={() => onComparePlayer(p)}
                          className="hidden sm:inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold"
                          title={tL(lang, '对比', 'Compare')}
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          {tL(lang, '对比', 'Compare')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onBidPlayer(p.id)}
                        className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold whitespace-nowrap"
                      >
                        {tL(lang, '报价', 'Bid')}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                    <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg py-1.5 px-2">
                      <div className="text-[10px] text-slate-400">{tL(lang, '估值', 'Value')}</div>
                      <div className="font-bold text-slate-200 tabular-nums">{formatMoney(p.marketValue)}</div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg py-1.5 px-2">
                      <div className="text-[10px] text-slate-400">CA</div>
                      <div className="font-black text-emerald-400 tabular-nums">
                        {displayCAShort(caDisp, p.ca, hideCA, lang)}
                      </div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg py-1.5 px-2">
                      <div className="text-[10px] text-slate-400">{tL(lang, '建议上限', 'Max Bid')}</div>
                      <div className="font-bold text-sky-300 tabular-nums">
                        {formatMoney(rep.recommendedMaxBid)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className={`text-[11px] font-semibold truncate ${verdictColor}`}>
                      {rep.headlineVerdict}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleReportExpand(rep.id)}
                      className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400 hover:text-slate-200 whitespace-nowrap"
                    >
                      {isExpanded ? tL(lang, '收起', 'Hide') : tL(lang, '报告详情', 'Report')}
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-slate-800/80 space-y-2 text-[11px]">
                      <div className="text-slate-300 leading-relaxed">{rep.squadComparisonNote}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2 space-y-0.5">
                          <div className="font-bold text-emerald-300">{tL(lang, '推荐亮点', 'Strengths')}</div>
                          {rep.strengths.map((x, idx) => (
                            <div key={idx} className="text-slate-300 leading-relaxed">• {x}</div>
                          ))}
                        </div>
                        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2 space-y-0.5">
                          <div className="font-bold text-amber-300">{tL(lang, '风险评估', 'Concerns')}</div>
                          {rep.concerns.map((x, idx) => (
                            <div key={idx} className="text-slate-300 leading-relaxed">• {x}</div>
                          ))}
                        </div>
                      </div>
                      <div className="text-sky-300 font-semibold text-right">
                        {rep.scoutName} · {rep.date}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
