import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Binoculars,
  Briefcase,
  Building2,
  Calendar,
  Heart,
  History,
  TrendingUp,
  Trophy,
  UserCheck,
  X
} from 'lucide-react';
import type { Club, Fixture, GameState, Player, Position } from '../types/game';
import {
  caColorClass,
  formatCALabel,
  formatChineseDate,
  formatMoney,
  formatWage,
  getAvgRating,
  getCADisplay,
  getDetailedRoleLabel,
  getPADisplay,
  positionColor,
  shouldHideCA,
  shouldHidePA
} from '../engine/utils';
import { sortStandings } from '../engine/scheduler';
import { pushBackHandler } from '../utils/nativeDisplay';
import { ClubBadge } from './ClubBadge';
import { MatchReportVisual } from './MatchReportVisual';
import { PlayerAvatar } from './PlayerAvatar';

interface ClubInspectorModalProps {
  club: Club;
  state: GameState;
  onClose: () => void;
  onToggleFollowClub: (clubId: string) => void;
  onSelectPlayer: (player: Player) => void;
  onScoutPlayer: (playerId: string) => void;
  onOpenInterview: (club: Club) => void;
  onOpenNegotiation?: (player: Player, mode?: 'transfer' | 'loan') => void;
}

export const ClubInspectorModal: React.FC<ClubInspectorModalProps> = ({
  club,
  state,
  onClose,
  onToggleFollowClub,
  onSelectPlayer,
  onScoutPlayer,
  onOpenInterview,
  onOpenNegotiation
}) => {
  const [tab, setTab] = useState<'squad' | 'youth' | 'fixtures' | 'analytics' | 'info' | 'transfers'>('squad');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [sortKey, setSortKey] = useState<'ca' | 'value' | 'goals' | 'assists' | 'rating' | 'wage'>('ca');
  const [fixtureMode, setFixtureMode] = useState<'upcoming' | 'played'>('upcoming');
  const [selectedReportFixture, setSelectedReportFixture] = useState<Fixture | null>(null);
  const [transferSeasonFilter, setTransferSeasonFilter] = useState<string>('ALL');
  const [transferWindowFilter, setTransferWindowFilter] = useState<'ALL' | '夏窗' | '冬窗'>('ALL');
  const [transferKind, setTransferKind] = useState<'in' | 'out'>('in');

  useEffect(
    () =>
      pushBackHandler(() => {
        if (selectedReportFixture) {
          setSelectedReportFixture(null);
          return true;
        }
        onClose();
        return true;
      }),
    [selectedReportFixture, onClose]
  );

  const isUserClub = club.id === state.userClubId;
  const userClub = state.clubs[state.userClubId];
  const isFollowed = (state.followedClubIds ?? []).includes(club.id);
  const league = state.leagues[club.leagueId];

  const allClubPlayers = Object.values(state.players).filter((p) => p.clubId === club.id);
  const applyFilterSort = (list: Player[]) => {
    const rOf = (p: Player) =>
      p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 0;
    return [...list]
      .filter((p) => posFilter === 'ALL' || p.position === posFilter)
      .sort((a, b) => {
        switch (sortKey) {
          case 'value':
            return b.marketValue - a.marketValue;
          case 'goals':
            return b.seasonStats.goals - a.seasonStats.goals;
          case 'assists':
            return b.seasonStats.assists - a.seasonStats.assists;
          case 'rating':
            return rOf(b) - rOf(a);
          case 'wage':
            return b.wage - a.wage;
          default:
            return getCADisplay(b, isUserClub).sortEstimate - getCADisplay(a, isUserClub).sortEstimate;
        }
      });
  };
  const firstTeam = useMemo(() => applyFilterSort(allClubPlayers.filter((p) => !p.isYouth)), [allClubPlayers, posFilter, sortKey]);
  const youthTeam = useMemo(() => applyFilterSort(allClubPlayers.filter((p) => p.isYouth)), [allClubPlayers, posFilter, sortKey]);

  const clubFixtures = useMemo(
    () =>
      state.fixtures
        .filter((f) => f.homeClubId === club.id || f.awayClubId === club.id)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [state.fixtures, club.id]
  );
  const playedFixtures = useMemo(() => [...clubFixtures.filter((f) => f.played)].reverse(), [clubFixtures]);
  const upcomingFixtures = useMemo(() => clubFixtures.filter((f) => !f.played), [clubFixtures]);

  // League Standing & Analytics computation
  const leagueTable = league ? state.standings[league.id] ?? {} : {};
  const sortedLeague = sortStandings(Object.values(leagueTable));
  const rankIdx = sortedLeague.findIndex((r) => r.clubId === club.id);
  const clubRank = rankIdx >= 0 ? rankIdx + 1 : 0;
  const row = leagueTable[club.id];
  const playedCnt = row?.played ?? 0;
  const squadTotalGoals = allClubPlayers.reduce((s, p) => s + p.seasonStats.goals, 0);
  const squadTotalAssists = allClubPlayers.reduce((s, p) => s + p.seasonStats.assists, 0);
  const squadTotalShots = allClubPlayers.reduce((s, p) => s + p.seasonStats.shots, 0);
  const squadTotalXG = allClubPlayers.reduce((s, p) => s + p.seasonStats.xgSum, 0);
  const squadTotalKeyPasses = allClubPlayers.reduce((s, p) => s + (p.seasonStats.keyPasses ?? 0), 0);
  const squadTotalTackles = allClubPlayers.reduce((s, p) => s + p.seasonStats.tacklesWon, 0);
  const squadCleanSheets = allClubPlayers.filter((p) => p.position === 'GK').reduce((s, p) => s + p.seasonStats.cleanSheets, 0);
  const squadYellows = allClubPlayers.reduce((s, p) => s + p.seasonStats.yellows, 0);
  const squadReds = allClubPlayers.reduce((s, p) => s + p.seasonStats.reds, 0);
  const avgPoss = playedCnt > 0 && row?.possessionSum ? Math.round(row.possessionSum / playedCnt) : 50;

  const topScorer = [...allClubPlayers].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
  const topAssister = [...allClubPlayers].sort((a, b) => b.seasonStats.assists - a.seasonStats.assists)[0];
  const topRated = [...allClubPlayers]
    .filter((p) => p.seasonStats.ratingCount > 0)
    .sort((a, b) => b.seasonStats.ratingSum / b.seasonStats.ratingCount - a.seasonStats.ratingSum / a.seasonStats.ratingCount)[0];

  const rankHistory = [
    ...(club.pastRankHistory ?? []),
    ...(playedCnt > 0 && clubRank > 0
      ? [{ seasonLabel: `${String(state.season).slice(-2)}/${String(state.season + 1).slice(-2)}*`, rank: clubRank }]
      : [])
  ];
  const rankCurvePts = rankHistory.map((pt, i) => ({
    x: rankHistory.length <= 1 ? 150 : 24 + (i / (rankHistory.length - 1)) * 272,
    y: 16 + ((pt.rank - 1) / 19) * 66,
    ...pt
  }));
  const rankPolyStr = rankCurvePts.map((p) => `${p.x},${p.y}`).join(' ');

  const squadValue = firstTeam.reduce((s, p) => s + p.marketValue, 0);

  const transferLogs = club.transferLog ?? [];
  const availableYears = Array.from(
    new Set(
      transferLogs.map((t) => {
        const m = t.windowLabel.match(/(\d{4})/);
        return m ? m[1] : String(t.season);
      })
    )
  ).sort((a, b) => Number(b) - Number(a));

  const filteredTransfers = transferLogs.filter((t) => {
    const kindOk = transferKind === 'in' ? t.kind === 'in' || t.kind === 'loan_in' : t.kind === 'out';
    const yearMatch = t.windowLabel.match(/(\d{4})/);
    const yr = yearMatch ? yearMatch[1] : String(t.season);
    const yearOk = transferSeasonFilter === 'ALL' || yr === transferSeasonFilter;
    const winOk = transferWindowFilter === 'ALL' || t.windowLabel.includes(transferWindowFilter);
    return kindOk && yearOk && winOk;
  });

  const renderPlayerRow = (p: Player) => {
    const paInfo = getPADisplay(p, userClub.facilities.scoutingLevel, isUserClub);
    const caDisp = getCADisplay(p, isUserClub);
    return (
      <div
        key={p.id}
        onClick={() => onSelectPlayer(p)}
        className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-800/50 cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerAvatar
            avatar={p.avatar}
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${positionColor(
                  p.position
                )}`}
              >
                {getDetailedRoleLabel(p.primaryRole ?? 'CM')}
              </span>
              <span className="text-xs font-bold text-white">{p.name}</span>
              <span className="text-[10px] text-slate-400">#{p.squadNumber}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {p.age}岁 · {p.nationality} · {p.seasonStats.appearances}场 {p.seasonStats.goals}球
              {p.seasonStats.assists}助 · 均分 {getAvgRating(p)} · {formatWage(p.wage)}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="text-right">
            <div className={`text-xs font-black ${caDisp.unlockedExact ? caColorClass(p.ca) : 'text-slate-300'}`}>
              {shouldHideCA()
                ? caDisp.unlockedExact
                  ? formatCALabel(p.ca, { compact: true })
                  : caDisp.shortLabel
                : caDisp.shortLabel}
            </div>
            <div className="text-[10px] text-sky-400">
              {shouldHidePA()
                ? formatMoney(p.marketValue)
                : `${paInfo.range || paInfo.exact ? `PA ${paInfo.label}` : '未探明'} · ${formatMoney(p.marketValue)}`}
            </div>
          </div>
          {!isUserClub && p.scoutProgress < 100 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onScoutPlayer(p.id);
              }}
              className="px-2 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold flex items-center gap-1"
            >
              <Binoculars className="w-3 h-3" /> 考察
            </button>
          )}
          {!isUserClub && onOpenNegotiation && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenNegotiation(p, 'transfer');
              }}
              className="px-2 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold"
            >
              报价
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[55] bg-[#0b111e] flex flex-col overflow-hidden">
      {/* Top Club Header */}
      <div className="bg-slate-950 border-b border-slate-800 px-4 pb-3 safe-modal-top shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ClubBadge club={club} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-white truncate">{club.name}</h2>
                {isUserClub && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                    我执教球队
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {league?.name ?? club.country} · {club.stadiumName} · 声望 {club.reputation} · 总身价{' '}
                {formatMoney(squadValue)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isUserClub && (
              <button
                onClick={() => onToggleFollowClub(club.id)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition ${
                  isFollowed
                    ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-emerald-400'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isFollowed ? 'fill-rose-400' : ''}`} />
                {isFollowed ? '已关注' : '关注'}
              </button>
            )}
            <button
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10"
              aria-label="关闭俱乐部档案"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 6 Clean Subtabs (2 rows of 3) */}
        <div className="max-w-3xl mx-auto grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 mt-3 text-[11px]">
          {(
            [
              ['squad', `一线队 (${firstTeam.length})`],
              ['youth', `梯队 (${youthTeam.length})`],
              ['fixtures', `赛程 (${clubFixtures.length})`],
              ['analytics', '球队数据'],
              ['info', '资料与主帅'],
              ['transfers', '历史转会']
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => {
                setSelectedReportFixture(null);
                setTab(k);
              }}
              className={`py-1.5 rounded-lg font-bold transition ${
                tab === k ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 max-w-3xl w-full mx-auto space-y-4">
        {(tab === 'squad' || tab === 'youth') && (
          <div className="space-y-2.5">
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-1.5 text-[11px]">
              <div className="flex flex-wrap gap-1">
                {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((pos) => (
                  <button
                    key={pos}
                    onClick={() => setPosFilter(pos)}
                    className={`px-2 py-0.5 rounded font-bold ${
                      posFilter === pos ? 'bg-emerald-600 text-white' : 'bg-slate-950 text-slate-400'
                    }`}
                  >
                    {pos === 'ALL' ? '全部位置' : pos === 'GK' ? '门将' : pos === 'DEF' ? '后卫' : pos === 'MID' ? '中场' : '前锋'}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-slate-400 mr-1">排序:</span>
                {(
                  [
                    ['ca', 'CA能力'],
                    ['value', '身价'],
                    ['goals', '进球'],
                    ['assists', '助攻'],
                    ['rating', '均分'],
                    ['wage', '周薪']
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setSortKey(k)}
                    className={`px-2 py-0.5 rounded border font-semibold ${
                      sortKey === k ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl divide-y divide-slate-800/70 overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-950/70 text-[11px] text-slate-400 flex justify-between">
                <span>
                  {tab === 'squad'
                    ? '点击任意球员可查看详情、考察或谈判报价'
                    : `${club.shortName} U21/U18 青年梯队（青训学院 Lv.${club.facilities.youthLevel}）`}
                </span>
                <span className="text-emerald-400 font-bold">预算 {formatMoney(club.transferBudget)}</span>
              </div>
              {tab === 'squad' ? (
                firstTeam.map(renderPlayerRow)
              ) : youthTeam.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">暂无登记梯队球员</div>
              ) : (
                youthTeam.map(renderPlayerRow)
              )}
            </div>
          </div>
        )}

        {/* Fixtures Tab: Historical Results (clickable visual report) & Future Schedule */}
        {tab === 'fixtures' && (
          <div className="space-y-3">
            {selectedReportFixture?.statsSummary ? (
              <div className="space-y-3">
                <button
                  onClick={() => setSelectedReportFixture(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold"
                >
                  ← 返回 {club.shortName} 赛程列表
                </button>
                <MatchReportVisual
                  homeClub={state.clubs[selectedReportFixture.homeClubId]}
                  awayClub={state.clubs[selectedReportFixture.awayClubId]}
                  homeScore={selectedReportFixture.homeGoals ?? 0}
                  awayScore={selectedReportFixture.awayGoals ?? 0}
                  report={selectedReportFixture.statsSummary}
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
                  <button
                    onClick={() => setFixtureMode('upcoming')}
                    className={`py-1.5 rounded-lg font-bold ${
                      fixtureMode === 'upcoming' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    未来赛程 ({upcomingFixtures.length})
                  </button>
                  <button
                    onClick={() => setFixtureMode('played')}
                    className={`py-1.5 rounded-lg font-bold ${
                      fixtureMode === 'played' ? 'bg-sky-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    已完赛战果 ({playedFixtures.length})
                  </button>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl divide-y divide-slate-800/70 overflow-hidden">
                  {(fixtureMode === 'upcoming' ? upcomingFixtures.slice(0, 35) : playedFixtures.slice(0, 35)).length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">暂无对应比赛安排</div>
                  ) : (
                    (fixtureMode === 'upcoming' ? upcomingFixtures.slice(0, 35) : playedFixtures.slice(0, 35)).map((fx) => {
                      const hc = state.clubs[fx.homeClubId];
                      const ac = state.clubs[fx.awayClubId];
                      const isHome = fx.homeClubId === club.id;
                      const myG = isHome ? fx.homeGoals ?? 0 : fx.awayGoals ?? 0;
                      const oppG = isHome ? fx.awayGoals ?? 0 : fx.homeGoals ?? 0;
                      const resBadge = !fx.played
                        ? null
                        : myG > oppG
                          ? { lbl: '胜', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
                          : myG < oppG
                            ? { lbl: '负', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
                            : { lbl: '平', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
                      return (
                        <div
                          key={fx.id}
                          onClick={() => {
                            if (fx.played && fx.statsSummary) setSelectedReportFixture(fx);
                          }}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${
                            fx.played && fx.statsSummary ? 'hover:bg-slate-800/60 cursor-pointer' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                              <Calendar className="w-3 h-3 text-emerald-400" />
                              <span>{formatChineseDate(fx.date)}</span>
                              <span className="px-1.5 py-0.2 rounded bg-slate-800 text-sky-300 font-semibold">
                                {fx.competitionName}
                              </span>
                            </div>
                            <div className="font-bold text-white mt-1 flex items-center gap-1.5 flex-wrap">
                              {hc && <ClubBadge club={hc} size="xs" />}
                              <span className={hc?.id === club.id ? 'text-emerald-300' : ''}>{hc?.shortName ?? fx.homeClubId}</span>
                              <span className="text-amber-300 font-black px-1">
                                {fx.played ? `${fx.homeGoals ?? 0} - ${fx.awayGoals ?? 0}` : 'VS'}
                              </span>
                              {ac && <ClubBadge club={ac} size="xs" />}
                              <span className={ac?.id === club.id ? 'text-emerald-300' : ''}>{ac?.shortName ?? fx.awayClubId}</span>
                            </div>
                          </div>
                          {resBadge ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`px-2 py-0.5 rounded border text-[10px] font-black ${resBadge.cls}`}>
                                {resBadge.lbl}
                              </span>
                              {fx.statsSummary && <span className="text-[10px] text-sky-400">战报›</span>}
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 shrink-0">{isHome ? '主场' : '客场'}</span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Team Data & Analytics Tab */}
        {tab === 'analytics' && (
          <div className="space-y-4">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-emerald-400" /> 本赛季联赛排名与即时走势
                </span>
                <span className="text-xs font-black text-amber-300">
                  {clubRank > 0 ? `第 ${clubRank} 名 · ${row?.points ?? 0}分` : '尚未开赛'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400">联赛战绩</div>
                  <div className="font-bold text-white mt-0.5">
                    {row ? `${row.won}胜${row.drawn}平${row.lost}负` : '0胜0平0负'}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400">进失球/净胜</div>
                  <div className="font-bold text-emerald-300 mt-0.5">
                    {row ? `${row.goalsFor}/${row.goalsAgainst} (${row.goalsFor - row.goalsAgainst >= 0 ? '+' : ''}${row.goalsFor - row.goalsAgainst})` : '0/0'}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400">场均控球</div>
                  <div className="font-bold text-sky-400 mt-0.5">{avgPoss}%</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400">近五场状态</div>
                  <div className="flex items-center justify-center gap-1 mt-1">
                    {(row?.form ?? []).length === 0 ? (
                      <span className="text-[10px] text-slate-500">暂无</span>
                    ) : (
                      row!.form.slice(-5).map((f, idx) => (
                        <span
                          key={idx}
                          className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center ${
                            f === 'W'
                              ? 'bg-emerald-500 text-slate-950'
                              : f === 'D'
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-rose-500 text-white'
                          }`}
                        >
                          {f === 'W' ? '胜' : f === 'D' ? '平' : '负'}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {rankCurvePts.length > 0 && (
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1 mb-1">
                    <TrendingUp className="w-3 h-3 text-emerald-400" /> 历年/当季联赛排名曲线（越高代表名次越靠前）
                  </div>
                  <svg viewBox="0 0 320 105" className="w-full h-28">
                    {[1, 5, 10, 15, 20].map((r) => (
                      <line
                        key={r}
                        x1="14"
                        y1={16 + ((r - 1) / 19) * 66}
                        x2="306"
                        y2={16 + ((r - 1) / 19) * 66}
                        stroke="rgba(148,163,184,0.12)"
                        strokeWidth="0.7"
                      />
                    ))}
                    {rankCurvePts.length > 1 && (
                      <polyline fill="none" stroke="#10b981" strokeWidth="2.2" points={rankPolyStr} />
                    )}
                    {rankCurvePts.map((pt, i) => (
                      <g key={i}>
                        <circle cx={pt.x} cy={pt.y} r="3.2" fill="#10b981" stroke="#fff" strokeWidth="1" />
                        <text x={pt.x} y={pt.y - 6} textAnchor="middle" fontSize="7.5" fill="currentColor" className="text-slate-100" fontWeight="bold">
                          #{pt.rank}
                        </text>
                        <text x={pt.x} y="97" textAnchor="middle" fontSize="6.5" fill="currentColor" className="text-slate-400">
                          {pt.seasonLabel}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              )}
            </div>

            {/* 4-Dimension Technical Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
                <div className="font-bold text-emerald-400 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" /> 进攻端数据表现
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>全队总进球（场均）</span>
                  <span className="font-bold text-white">
                    {squadTotalGoals} 球（{playedCnt > 0 ? (squadTotalGoals / playedCnt).toFixed(2) : '0.00'}）
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>总射门 / 累计 xG</span>
                  <span className="font-bold text-emerald-300">
                    {squadTotalShots} 次 / {squadTotalXG.toFixed(1)} xG
                  </span>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
                <div className="font-bold text-sky-400">组织创造数据表现</div>
                <div className="flex justify-between text-slate-300">
                  <span>全队助攻 / 关键传球</span>
                  <span className="font-bold text-white">
                    {squadTotalAssists} 助 / {squadTotalKeyPasses} 次
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>平均控球掌控率</span>
                  <span className="font-bold text-sky-300">{avgPoss}%</span>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
                <div className="font-bold text-amber-400">防守稳健度数据</div>
                <div className="flex justify-between text-slate-300">
                  <span>联赛失球 / 场均失球</span>
                  <span className="font-bold text-white">
                    {row?.goalsAgainst ?? 0} 球（{playedCnt > 0 && row ? (row.goalsAgainst / playedCnt).toFixed(2) : '0.00'}）
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>成功抢断 / 门将零封</span>
                  <span className="font-bold text-amber-300">
                    {squadTotalTackles} 次 / {squadCleanSheets} 场
                  </span>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
                <div className="font-bold text-rose-400">纪律红黄牌统计</div>
                <div className="flex justify-between text-slate-300">
                  <span>黄牌累计</span>
                  <span className="font-bold text-amber-300">{squadYellows} 张</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>红牌罚下累计</span>
                  <span className="font-bold text-rose-400">{squadReds} 张</span>
                </div>
              </div>
            </div>

            {/* Key Club Leaders */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="font-bold text-white">队内核心关键球员榜单（点击查看档案）</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { title: '队内射手王', pl: topScorer, stat: topScorer ? `${topScorer.seasonStats.goals} 球` : '-' },
                  { title: '队内助攻王', pl: topAssister, stat: topAssister ? `${topAssister.seasonStats.assists} 助` : '-' },
                  { title: '场均评分王', pl: topRated, stat: topRated ? `${getAvgRating(topRated)} 分` : '-' }
                ].map((item, i) => (
                  <button
                    key={i}
                    disabled={!item.pl}
                    onClick={() => item.pl && onSelectPlayer(item.pl)}
                    className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-emerald-400/50 text-left transition disabled:opacity-50"
                  >
                    <div className="text-[10px] text-slate-400">{item.title}</div>
                    <div className="font-bold text-white truncate mt-0.5">{item.pl?.name ?? '暂无'}</div>
                    <div className="text-emerald-400 font-black mt-0.5">{item.stat}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'info' && (
          <div className="space-y-4">
            {/* Current Head Coach Card */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                  <UserCheck className="w-4 h-4" /> 现任主教练与帅位状态
                </div>
                {!isUserClub && (
                  <button
                    onClick={() => onOpenInterview(club)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    {club.aiManager?.isVacant ? '应聘空缺帅位（面试）' : '递交自荐面试申请'}
                  </button>
                )}
              </div>

              {isUserClub ? (
                <div className="text-xs text-slate-200 space-y-1">
                  <div className="font-black text-sm text-white">
                    {state.manager.name}（您亲自执教）
                  </div>
                  <div>
                    声望 {state.manager.reputation} · 执教 {state.manager.matchesManaged} 场{' '}
                    {state.manager.wins} 胜 · 董事会信心 {club.boardConfidence}%
                  </div>
                </div>
              ) : club.aiManager ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">主教练</div>
                    <div className="font-bold text-white mt-0.5">
                      {club.aiManager.isVacant ? '⚠️ 帅位空缺' : club.aiManager.name}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">声望 / 年龄</div>
                    <div className="font-bold text-amber-300 mt-0.5">
                      {club.aiManager.reputation} · {club.aiManager.age}岁
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">本季执教胜率</div>
                    <div className="font-bold text-emerald-400 mt-0.5">
                      {club.aiManager.matches > 0
                        ? `${Math.round((club.aiManager.wins / club.aiManager.matches) * 100)}% (${club.aiManager.wins}胜)`
                        : '待开赛'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">帅位稳固度</div>
                    <div
                      className={`font-bold mt-0.5 ${
                        club.aiManager.jobSecurity < 40 ? 'text-rose-400' : 'text-sky-300'
                      }`}
                    >
                      {club.aiManager.isVacant ? '待定聘任' : `${club.aiManager.jobSecurity}%`}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Club Info & Honors */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="font-bold text-white flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-sky-400" /> 俱乐部档案与建队底蕴
              </div>
              <div className="text-slate-300 leading-relaxed">{club.historySummary}</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                  <div className="text-[10px] text-slate-400">建队年份</div>
                  <div className="font-bold text-white">{club.foundedYear}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                  <div className="text-[10px] text-slate-400">主场容量</div>
                  <div className="font-bold text-white">{club.stadiumCapacity.toLocaleString('zh-CN')}人</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                  <div className="text-[10px] text-slate-400">商业影响力</div>
                  <div className="font-bold text-amber-300">{club.influence ?? club.reputation}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                  <div className="text-[10px] text-slate-400">训练/青训/球探</div>
                  <div className="font-bold text-emerald-400">
                    Lv.{club.facilities.trainingLevel}/{club.facilities.youthLevel}/{club.facilities.scoutingLevel}
                  </div>
                </div>
              </div>
            </div>

            {/* Takeover History (if any) */}
            {(club.takeoverHistory?.length ?? 0) > 0 && (
              <div className="bg-slate-900/90 border border-amber-500/35 rounded-2xl p-4 space-y-2 text-xs">
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" /> 俱乐部股权变动与财团收购档案
                </div>
                {club.takeoverHistory!.map((tk) => (
                  <div key={tk.id} className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>{tk.consortiumName}</span>
                      <span className={tk.status === 'completed' ? 'text-emerald-400' : 'text-rose-400'}>
                        {tk.status === 'completed' ? '收购完成' : '洽谈告吹'} · {tk.startDate}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 leading-relaxed">{tk.summaryNote}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Honors */}
            {(club.trophiesList?.length ?? 0) > 0 && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2">
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Trophy className="w-4 h-4" /> 荣誉室奖杯陈列
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {club.trophiesList!.map((tg) => (
                    <div
                      key={tg.competitionName}
                      className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"
                    >
                      <div className="font-bold text-white">
                        🏆 {tg.competitionName} × {tg.totalCount ?? tg.years.length}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {tg.years.slice(0, 6).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'transfers' && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <History className="w-4 h-4 text-emerald-400" /> 历年转会窗口流水档案
              </span>
              <div className="flex gap-1 text-[11px]">
                <button
                  onClick={() => setTransferKind('in')}
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    transferKind === 'in' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  转入
                </button>
                <button
                  onClick={() => setTransferKind('out')}
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    transferKind === 'out' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  转出
                </button>
              </div>
            </div>

            {/* Year & Summer/Winter Window Filters */}
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                onClick={() => setTransferSeasonFilter('ALL')}
                className={`px-2 py-1 rounded-lg font-bold ${
                  transferSeasonFilter === 'ALL' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                全部年份
              </button>
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  onClick={() => setTransferSeasonFilter(yr)}
                  className={`px-2 py-1 rounded-lg font-bold ${
                    transferSeasonFilter === yr ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {yr}年
                </button>
              ))}
              {(['ALL', '夏窗', '冬窗'] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => setTransferWindowFilter(w)}
                  className={`px-2 py-1 rounded-lg font-bold ${
                    transferWindowFilter === w ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {w === 'ALL' ? '夏+冬窗' : w}
                </button>
              ))}
            </div>

            {filteredTransfers.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">该年份/转会窗暂无记录</div>
            ) : (
              <div className="divide-y divide-slate-800/70">
                {filteredTransfers.map((tr) => (
                  <div key={tr.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-white">
                        {tr.playerName}
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                          {tr.windowLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {tr.age}岁 · {tr.posLabel} · {tr.kind === 'out' ? '前往' : '来自'} {tr.otherClubName}
                      </div>
                    </div>
                    <span
                      className={`font-black ${
                        tr.kind === 'out' ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {tr.feeText}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
