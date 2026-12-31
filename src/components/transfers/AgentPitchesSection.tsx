import React from 'react';
import {
  ArrowLeftRight,
  Briefcase,
  Handshake,
  Star
} from 'lucide-react';
import type { GameState, Player } from '../../types/game';

type AgentPitchItem = NonNullable<GameState['agentPitches']>[number];
import {
  formatMoney,
  formatWage,
  positionColor,
  positionLabel
} from '../../engine/utils';
import { computeAgentCommissionFee } from '../../engine/rivalryAndAgentEngine';
import { ClubBadge } from '../ClubBadge';
import { PlayerAvatar } from '../PlayerAvatar';
import {
  displayClubName,
  displayPlayerName,
  type LanguageCode,
  tL
} from '../../i18n';
import { POSITION_EN } from '../../i18n/gameLabels';
import { displayCAInline } from './transferDisplayHelpers';

interface AgentPitchesSectionProps {
  state: GameState;
  agentPitches: { pitch: AgentPitchItem; player: Player }[];
  sortKey: string;
  sortDir: 'asc' | 'desc';
  onSort: (key: string) => void;
  hideCA: boolean;
  shortlistSet: Set<string>;
  lang: LanguageCode;
  onSelectPlayer: (p: Player) => void;
  onSelectClub: (clubId: string) => void;
  onToggleShortlist?: (playerId: string) => void;
  onComparePlayer?: (p: Player) => void;
  onBidPlayer: (playerId: string) => void;
}

export const AgentPitchesSection: React.FC<AgentPitchesSectionProps> = ({
  state,
  agentPitches,
  sortKey,
  sortDir,
  onSort,
  hideCA,
  shortlistSet,
  lang,
  onSelectPlayer,
  onSelectClub,
  onToggleShortlist,
  onComparePlayer,
  onBidPlayer
}) => {
  return (
    <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-sm font-bold text-white flex items-center gap-1.5">
          <Briefcase className="w-4 h-4 text-emerald-400" />
          {tL(lang, '经纪人主动推销', 'Agent Offers')}
        </span>
        <span className="text-[11px] text-slate-400">
          {tL(lang, '含约定中介佣金 · 已过滤死敌球员', 'Incl. agent commission · Rivals filtered')}
        </span>
      </div>

      {agentPitches.length === 0 ? (
        <div className="text-xs text-slate-400 py-6 text-center bg-slate-950/50 rounded-xl border border-slate-800">
          {tL(
            lang,
            '当前暂无经纪人主动推荐报价，推进日程或开启转会窗后会有更多接洽。',
            'No agent pitches right now. More players will be offered as the calendar advances or during open windows.'
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Sort chips */}
          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="text-slate-400">{tL(lang, '排序', 'Sort')}:</span>
            {(
              [
                ['value', tL(lang, '要价', 'Asking')],
                ['ca', 'CA'],
                ['age', tL(lang, '年龄', 'Age')],
                ['wage', tL(lang, '周薪', 'Wage')]
              ] as const
            ).map(([key, label]) => {
              const active = sortKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSort(key)}
                  className={`px-2 py-0.5 rounded-lg border font-bold inline-flex items-center gap-1 ${
                    active
                      ? 'bg-sky-600/20 border-sky-500/50 text-sky-300'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                  {active && <span className="text-[9px]">{sortDir === 'asc' ? '▲' : '▼'}</span>}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {agentPitches.map(({ pitch, player: p }) => {
              const seller = p.clubId ? state.clubs[p.clubId] : null;
              const estCut = computeAgentCommissionFee(pitch.askingFee, p.wage, 3, pitch.commissionPct);
              const valDiffPct =
                p.marketValue > 0
                  ? Math.round(((pitch.askingFee - p.marketValue) / p.marketValue) * 100)
                  : 0;
              return (
                <div
                  key={pitch.id}
                  className="bg-slate-950/65 border border-slate-800 rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectPlayer(p)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span className="shrink-0">
                        <PlayerAvatar
                          avatar={p.avatar}
                          primaryColor={seller?.primaryColor}
                          secondaryColor={seller?.secondaryColor}
                          size="sm"
                          playerKey={p.englishName ?? p.name}
                          playerId={p.id}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-black text-white truncate">
                          {displayPlayerName(p, lang)}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] font-bold px-1 rounded border ${positionColor(p.position)}`}>
                            {lang === 'en' ? POSITION_EN[p.position] : positionLabel(p.position)}
                          </span>
                          {seller ? (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectClub(seller.id);
                              }}
                              className="inline-flex items-center gap-1 text-sky-300 hover:underline cursor-pointer"
                            >
                              <ClubBadge club={seller} size="xs" />
                              <span className="truncate">{displayClubName(seller, true, lang)}</span>
                            </span>
                          ) : (
                            <span>{tL(lang, '自由身', 'Free Agent')}</span>
                          )}
                          <span className="tabular-nums">{tL(lang, `${p.age}岁`, `${p.age}y`)}</span>
                        </div>
                      </div>
                    </button>

                    <div className="text-right shrink-0">
                      <div className="text-base font-black text-emerald-400 tabular-nums leading-tight">
                        {formatMoney(pitch.askingFee)}
                      </div>
                      <div className="text-[10px] tabular-nums mt-0.5 flex items-center justify-end gap-1">
                        <span className="text-slate-400">{tL(lang, `估值 ${formatMoney(p.marketValue)}`, `Val ${formatMoney(p.marketValue)}`)}</span>
                        <span className={`font-bold ${valDiffPct <= 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                          {valDiffPct > 0 ? `+${valDiffPct}%` : `${valDiffPct}%`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Compact KPI strip */}
                  <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                    <div className="bg-slate-900/80 border border-slate-800 rounded-lg py-1 px-2">
                      <div className="text-[10px] text-slate-400">{tL(lang, '能力', 'Ability')}</div>
                      <div className="font-black text-white tabular-nums">
                        {displayCAInline(p.ca, lang, hideCA)}
                      </div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800 rounded-lg py-1 px-2">
                      <div className="text-[10px] text-slate-400">{tL(lang, '周薪', 'Wage')}</div>
                      <div className="font-bold text-amber-300 tabular-nums truncate">
                        {formatWage(p.wage).replace('/周', '').replace('/w', '')}
                      </div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800 rounded-lg py-1 px-2">
                      <div className="text-[10px] text-slate-400">{tL(lang, '佣金', 'Fee')}</div>
                      <div className="font-bold text-sky-300 tabular-nums truncate">
                        {pitch.commissionPct}% · {formatMoney(estCut)}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-300 leading-snug bg-slate-900/60 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
                    <span>{pitch.reason}</span>
                    <span className="text-slate-400 ml-1.5 whitespace-nowrap">
                      · {tL(lang, `截止 ${pitch.expiresOnDate}`, `Until ${pitch.expiresOnDate}`)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onToggleShortlist && (
                      <button
                        type="button"
                        onClick={() => onToggleShortlist(p.id)}
                        className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center shrink-0 ${
                          shortlistSet.has(p.id)
                            ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                            : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}
                        title={tL(lang, '加关注', 'Shortlist')}
                      >
                        <Star className={`w-3.5 h-3.5 ${shortlistSet.has(p.id) ? 'fill-amber-400' : ''}`} />
                      </button>
                    )}
                    {onComparePlayer && (
                      <button
                        type="button"
                        onClick={() => onComparePlayer(p)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center justify-center gap-1 shrink-0"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                        <span>{tL(lang, '对比', 'Compare')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onBidPlayer(p.id)}
                      className="min-h-[34px] flex-1 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Handshake className="w-3.5 h-3.5 shrink-0" />
                      <span>{tL(lang, '立即洽谈', 'Start Talks')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
