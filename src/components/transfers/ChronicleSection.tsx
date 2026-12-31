import React, { useMemo } from 'react';
import { ArrowRight, BarChart3, Globe, Trophy } from 'lucide-react';
import type { GameState, Player } from '../../types/game';
import { formatMoney } from '../../engine/utils';
import { ClubBadge } from '../ClubBadge';
import { PlayerAvatar } from '../PlayerAvatar';
import {
  displayClubName,
  displayClubString,
  displayPlayerName,
  type LanguageCode,
  tL
} from '../../i18n';
import { displayLeague } from '../../i18n/gameLabels';
import { displayCAInline } from './transferDisplayHelpers';

interface ChronicleSectionProps {
  state: GameState;
  leagueFilter: string;
  onChangeLeagueFilter: (id: string) => void;
  hideCA: boolean;
  lang: LanguageCode;
  onSelectPlayer: (p: Player) => void;
  onSelectClub: (clubId: string) => void;
}

export const ChronicleSection: React.FC<ChronicleSectionProps> = ({
  state,
  leagueFilter,
  onChangeLeagueFilter,
  hideCA,
  lang,
  onSelectPlayer,
  onSelectClub
}) => {
  const allDeals = state.globalTransfers ?? [];

  const filteredDeals = useMemo(
    () =>
      allDeals.filter((g) => leagueFilter === 'ALL' || g.leagueId === leagueFilter),
    [allDeals, leagueFilter]
  );

  // Top 4 biggest cash deals in current view
  const topDeals = useMemo(
    () =>
      [...filteredDeals]
        .filter((d) => d.kind === 'transfer' && d.fee > 0)
        .sort((a, b) => b.fee - a.fee)
        .slice(0, 4),
    [filteredDeals]
  );

  // League spending distribution (across all deals so the market overview stays informative)
  const leagueSpending = useMemo(() => {
    const map = new Map<string, { leagueId: string; total: number; count: number }>();
    for (const d of allDeals) {
      const cur = map.get(d.leagueId) ?? { leagueId: d.leagueId, total: 0, count: 0 };
      cur.total += d.kind === 'transfer' ? d.fee : 0;
      cur.count += 1;
      map.set(d.leagueId, cur);
    }
    const list = Array.from(map.values()).sort((a, b) => b.total - a.total).slice(0, 6);
    const maxTotal = Math.max(1, ...list.map((x) => x.total));
    return { list, maxTotal };
  }, [allDeals]);

  const tier1Leagues = Object.values(state.leagues).filter((l) => l.tier === 1);

  return (
    <div className="space-y-3">
      {/* Header + Market Overview Stats */}
      <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-400" />
            {tL(
              lang,
              `足坛转会专栏（${tier1Leagues.length} 个顶级联赛）`,
              `Transfer Chronicle (${tier1Leagues.length} Top-Flight Leagues)`
            )}
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {tL(lang, `累计 ${allDeals.length} 笔官宣`, `${allDeals.length} confirmed deals`)}
          </span>
        </div>

        {/* League Spending Distribution Bar Chart */}
        {leagueSpending.list.length > 0 && (
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-sky-400" />
              {tL(lang, '各联赛转会投入分布', 'Spending by League')}
            </div>
            <div className="space-y-1.5">
              {leagueSpending.list.map((row) => {
                const lg = state.leagues[row.leagueId];
                const lgName = lg ? displayLeague(lg, lang) : row.leagueId;
                const pct = Math.max(4, Math.round((row.total / leagueSpending.maxTotal) * 100));
                const active = leagueFilter === row.leagueId;
                return (
                  <button
                    key={row.leagueId}
                    type="button"
                    onClick={() => onChangeLeagueFilter(active ? 'ALL' : row.leagueId)}
                    className="w-full text-left space-y-0.5 group"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`font-semibold truncate ${active ? 'text-sky-300' : 'text-slate-300 group-hover:text-white'}`}>
                        {lgName}
                      </span>
                      <span className="tabular-nums text-slate-400 shrink-0 ml-2">
                        <strong className="text-emerald-400">{formatMoney(row.total)}</strong> · {tL(lang, `${row.count}笔`, `${row.count}`)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${active ? 'bg-sky-400' : 'bg-emerald-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Top Deals Spotlight Cards */}
        {topDeals.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              {tL(lang, '转会窗 TOP 成交', 'Top Deals')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {topDeals.map((g, idx) => {
                const pObj = state.players[g.playerId];
                const fromClub = g.fromClubId !== 'free' ? state.clubs[g.fromClubId] : null;
                const toClub = state.clubs[g.toClubId];
                const pName = pObj ? displayPlayerName(pObj, lang) : displayPlayerName({ name: g.playerName }, lang);
                return (
                  <button
                    key={`top-${g.id}`}
                    type="button"
                    onClick={() => pObj && onSelectPlayer(pObj)}
                    className="bg-slate-950/75 border border-amber-500/35 hover:border-amber-400 rounded-xl p-2.5 text-left space-y-2 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        {pObj && (
                          <PlayerAvatar
                            avatar={pObj.avatar}
                            primaryColor={toClub?.primaryColor}
                            secondaryColor={toClub?.secondaryColor}
                            size="sm"
                            playerKey={pObj.englishName ?? pObj.name}
                            playerId={pObj.id}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">{pName}</div>
                          <div className="text-[10px] text-slate-400">
                            {g.posLabel} · {tL(lang, `${g.age}岁`, `${g.age}y`)}
                          </div>
                        </div>
                      </div>
                      <div className="text-sm font-black text-emerald-400 tabular-nums shrink-0">
                        {formatMoney(g.fee)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 text-[11px] bg-slate-900/70 rounded-lg px-2 py-1 border border-slate-800">
                      <span className="flex items-center gap-1 min-w-0 text-slate-300">
                        {fromClub && <ClubBadge club={fromClub} size="xs" />}
                        <span className="truncate">{fromClub ? displayClubName(fromClub, true, lang) : displayClubString(g.fromClubName, lang)}</span>
                      </span>
                      <ArrowRight className="w-3 h-3 text-amber-400 shrink-0" />
                      <span className="flex items-center gap-1 min-w-0 text-white font-bold">
                        {toClub && <ClubBadge club={toClub} size="xs" />}
                        <span className="truncate">{toClub ? displayClubName(toClub, true, lang) : displayClubString(g.toClubName, lang)}</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* League Filter Chips */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px]">
          <button
            type="button"
            onClick={() => onChangeLeagueFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg font-bold border shrink-0 whitespace-nowrap ${
              leagueFilter === 'ALL'
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
          >
            {tL(lang, '全部联赛', 'All Leagues')}
          </button>
          {tier1Leagues.map((lg) => (
            <button
              key={lg.id}
              type="button"
              onClick={() => onChangeLeagueFilter(lg.id)}
              className={`px-2.5 py-1 rounded-lg font-bold border shrink-0 whitespace-nowrap ${
                leagueFilter === lg.id
                  ? 'bg-sky-600 border-sky-400 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              {displayLeague(lg, lang)}
            </button>
          ))}
        </div>

        {/* All Confirmed Deal Cards */}
        {filteredDeals.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 bg-slate-950/50 rounded-xl border border-slate-800">
            {tL(
              lang,
              '当前筛选联赛尚无官宣转会记录，开启转会窗推进日程后将陆续生成。',
              'No confirmed transfers for this league yet. Advance the calendar during an open window to see deals roll in.'
            )}
          </div>
        ) : (
          <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-0.5">
            {filteredDeals.map((g) => {
              const pObj = state.players[g.playerId];
              const fromClub = g.fromClubId !== 'free' ? state.clubs[g.fromClubId] : null;
              const toClub = state.clubs[g.toClubId];
              const playerName = pObj ? displayPlayerName(pObj, lang) : displayPlayerName({ name: g.playerName }, lang);
              const fromName = fromClub ? displayClubName(fromClub, true, lang) : displayClubString(g.fromClubName, lang);
              const toName = toClub ? displayClubName(toClub, true, lang) : displayClubString(g.toClubName, lang);
              return (
                <div
                  key={g.id}
                  onClick={() => pObj && onSelectPlayer(pObj)}
                  className="bg-slate-950/60 border border-slate-800 hover:border-slate-700 rounded-xl p-2.5 space-y-1.5 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {pObj && (
                        <span className="shrink-0">
                          <PlayerAvatar
                            avatar={pObj.avatar}
                            primaryColor={toClub?.primaryColor}
                            secondaryColor={toClub?.secondaryColor}
                            size="sm"
                            playerKey={pObj.englishName ?? pObj.name}
                            playerId={pObj.id}
                          />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{playerName}</div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span className="px-1 rounded bg-slate-800 border border-slate-700 text-slate-300 font-bold">
                            {g.posLabel}
                          </span>
                          <span className="tabular-nums">{tL(lang, `${g.age}岁`, `${g.age}y`)}</span>
                          <span>·</span>
                          <span className="tabular-nums">{displayCAInline(g.ca, lang, hideCA)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs sm:text-sm font-black tabular-nums ${
                          g.kind === 'free'
                            ? 'text-sky-300'
                            : g.kind === 'loan'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                        }`}
                      >
                        {g.kind === 'free'
                          ? tL(lang, '免签', 'Free')
                          : g.kind === 'loan'
                            ? tL(lang, '租借', 'Loan')
                            : formatMoney(g.fee)}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">{g.date}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (g.fromClubId !== 'free') onSelectClub(g.fromClubId);
                      }}
                      className="inline-flex items-center gap-1 text-sky-300 hover:underline font-semibold"
                    >
                      {fromClub && <ClubBadge club={fromClub} size="xs" />}
                      <span>{fromName}</span>
                    </button>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectClub(g.toClubId);
                      }}
                      className="inline-flex items-center gap-1 text-amber-300 hover:underline font-semibold"
                    >
                      {toClub && <ClubBadge club={toClub} size="xs" />}
                      <span>{toName}</span>
                    </button>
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
