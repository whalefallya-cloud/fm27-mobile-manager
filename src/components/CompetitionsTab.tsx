import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Trophy,
  X
} from 'lucide-react';
import type { Fixture, GameState, Player } from '../types/game';
import { LEAGUE_CONFIGS } from '../data/worldGenerator';
import { sortStandings } from '../engine/scheduler';
import { sortSwissStandings } from '../engine/uefaEngine';
import { formatMoney, getAvgRating } from '../engine/utils';
import { pushBackHandler } from '../utils/nativeDisplay';
import { ClubBadge, LeagueBadge } from './ClubBadge';
import { MatchReportVisual } from './MatchReportVisual';
import { PlayerAvatar } from './PlayerAvatar';

interface CompetitionsTabProps {
  state: GameState;
  deepLinkRoute?: { subTab?: string; nonce: number } | null;
  onSelectPlayer: (player: Player) => void;
  onSelectClub: (clubId: string) => void;
  onRunEuroDraw: (compId: 'ucl' | 'uel' | 'uecl') => void;
  onOpenDrawModal?: (compId: 'ucl' | 'uel' | 'uecl') => void;
  onOpenCupDraw?: (cupId: string) => void;
}

const SHORT_COUNTRIES = [
  { country: '英格兰', t1: '英超', t2: '英冠' },
  { country: '西班牙', t1: '西甲', t2: '西乙' },
  { country: '意大利', t1: '意甲', t2: '意乙' },
  { country: '德国', t1: '德甲', t2: '德乙' },
  { country: '法国', t1: '法甲', t2: '法乙' },
  { country: '荷兰', t1: '荷甲', t2: '荷乙' },
  { country: '葡萄牙', t1: '葡超', t2: '葡甲' }
] as const;

type PlayerStatMetric =
  | 'goals'
  | 'assists'
  | 'rating'
  | 'xg'
  | 'shots'
  | 'shotsOnTarget'
  | 'keyPasses'
  | 'tackles'
  | 'cleansheets'
  | 'yellows'
  | 'reds';

type TeamStatMetric =
  | 'goalsFor'
  | 'goalsAgainst'
  | 'gd'
  | 'shots'
  | 'shotsOnTarget'
  | 'possession'
  | 'yellows'
  | 'reds'
  | 'clubValue';

export const CompetitionsTab: React.FC<CompetitionsTabProps> = ({
  state,
  deepLinkRoute,
  onSelectPlayer,
  onSelectClub,
  onRunEuroDraw,
  onOpenDrawModal,
  onOpenCupDraw
}) => {
  const userClub = state.clubs[state.userClubId];
  const userLeagueCfg = LEAGUE_CONFIGS.find((l) => l.id === userClub.leagueId);

  const [subTab, setSubTab] = useState<'leagues' | 'europe' | 'draw' | 'cup' | 'leaders'>('leagues');

  useEffect(() => {
    if (!deepLinkRoute?.subTab) return;
    const t = deepLinkRoute.subTab;
    if (t === 'leagues' || t === 'europe' || t === 'draw' || t === 'cup' || t === 'leaders') {
      setSubTab(t);
    }
  }, [deepLinkRoute]);
  const [selectedCountry, setSelectedCountry] = useState<string>(userLeagueCfg?.country ?? '英格兰');
  const [selectedTier, setSelectedTier] = useState<1 | 2>(userLeagueCfg?.tier ?? 1);
  const [leagueView, setLeagueView] = useState<'table' | 'playerStats' | 'teamStats' | 'fixtures' | 'history'>('table');
  const [playerMetric, setPlayerMetric] = useState<PlayerStatMetric>('goals');
  const [teamMetric, setTeamMetric] = useState<TeamStatMetric>('goalsFor');
  const [euroComp, setEuroComp] = useState<'ucl' | 'uel' | 'uecl'>('ucl');
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [inspectFixture, setInspectFixture] = useState<Fixture | null>(null);
  const [historySeasonYear, setHistorySeasonYear] = useState<number | null>(null);
  const [selectedCupCountry, setSelectedCupCountry] = useState<string>(userLeagueCfg?.country ?? '英格兰');

  useEffect(() => {
    if (!inspectFixture) return;
    return pushBackHandler(() => {
      setInspectFixture(null);
      return true;
    });
  }, [inspectFixture]);
  const [globalLeaderTab, setGlobalLeaderTab] = useState<
    'goals' | 'assists' | 'rating' | 'xg' | 'cleansheets' | 'clubvalue'
  >('goals');

  const pendingDraws = (['ucl', 'uel', 'uecl'] as const).filter((id) =>
    Boolean(state.european[id]?.pendingDrawPairs)
  );
  const pendingCupDraws = Object.values(state.domesticCupDraws ?? {}).filter((d) => !d.completed);
  const totalDrawBadges = pendingDraws.length + pendingCupDraws.length;

  const activeLeagueCfg =
    LEAGUE_CONFIGS.find((l) => l.country === selectedCountry && l.tier === selectedTier) ??
    LEAGUE_CONFIGS[0];
  const activeLeague = state.leagues[activeLeagueCfg.id];

  const leagueFixtures = useMemo(
    () =>
      state.fixtures
        .filter((f) => f.competitionId === activeLeagueCfg.id)
        .sort((a, b) => a.round - b.round || a.date.localeCompare(b.date)),
    [state.fixtures, activeLeagueCfg.id]
  );

  const maxRound = useMemo(
    () => Math.max(1, ...leagueFixtures.map((f) => f.round)),
    [leagueFixtures]
  );
  const latestPlayedRound = useMemo(() => {
    const played = leagueFixtures.filter((f) => f.played);
    return played.length > 0 ? Math.max(...played.map((f) => f.round)) : 1;
  }, [leagueFixtures]);

  const activeRound = selectedRound !== null && selectedRound <= maxRound ? selectedRound : latestPlayedRound;

  const renderLeagueStandings = () => {
    if (!activeLeague) return null;
    const activeArchive =
      historySeasonYear !== null
        ? state.history.find((h) => h.season === historySeasonYear)
        : undefined;
    const rows =
      activeArchive?.leagueTables?.[activeLeague.id] ??
      sortStandings(Object.values(state.standings[activeLeague.id] ?? {}));
    const uclEnd = activeLeague.uclSpots ?? 0;
    const uelEnd = uclEnd + (activeLeague.uelSpots ?? 0) + (activeLeague.ueclSpots ?? 0);

    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        {state.history.length > 0 && (
          <div className="px-3.5 py-2 border-b border-slate-800 bg-slate-950/60 flex items-center gap-1.5 overflow-x-auto text-[11px]">
            <span className="text-slate-400 font-bold shrink-0">赛季切换:</span>
            <button
              onClick={() => setHistorySeasonYear(null)}
              className={`px-2 py-0.5 rounded-md font-bold shrink-0 ${
                historySeasonYear === null
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              本季 {state.season}/{String(state.season + 1).slice(-2)}
            </button>
            {state.history.map((h) => (
              <button
                key={h.season}
                onClick={() => setHistorySeasonYear(h.season)}
                className={`px-2 py-0.5 rounded-md font-bold shrink-0 ${
                  historySeasonYear === h.season
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {h.season}/{String(h.season + 1).slice(-2)}
              </button>
            ))}
          </div>
        )}
        <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between text-[11px]">
          <span className="font-bold text-slate-200 flex items-center gap-1.5">
            <LeagueBadge leagueId={activeLeague.id} name={activeLeague.name} size="xs" />
            <span>
              {activeLeague.name}{' '}
              {activeArchive ? `(${activeArchive.season}/${String(activeArchive.season + 1).slice(-2)}历史积分榜)` : '积分榜'}
            </span>
          </span>
          <span className="text-slate-400">
            {activeLeague.tier === 1
              ? `1-${uclEnd}欧冠区 · ${uclEnd + 1}-${uelEnd}欧战区 · 末${activeLeague.relegationSpots}降级`
              : `前${activeLeague.promotionSpots}名升级`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-400 border-b border-slate-800 bg-slate-950/70">
                <th className="py-2 pl-3 text-left">#</th>
                <th className="py-2 text-left">球队</th>
                <th className="py-2 text-center">赛</th>
                <th className="py-2 text-center">胜</th>
                <th className="py-2 text-center">平</th>
                <th className="py-2 text-center">负</th>
                <th className="py-2 text-center">进/失</th>
                <th className="py-2 pr-3 text-right">积分</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {rows.map((row, idx) => {
                const c = state.clubs[row.clubId];
                const isUser = c.id === state.userClubId;
                const isUCL = activeLeague.tier === 1 && idx < uclEnd;
                const isUEL = activeLeague.tier === 1 && idx >= uclEnd && idx < uelEnd;
                const isPromo = activeLeague.tier === 2 && idx < activeLeague.promotionSpots;
                const isRel =
                  activeLeague.tier === 1 && idx >= rows.length - activeLeague.relegationSpots;

                const rowBg = isUser
                  ? 'bg-amber-500/15 font-bold'
                  : isUCL || isPromo
                    ? 'bg-emerald-700/25 hover:bg-emerald-700/35'
                    : isUEL
                      ? 'bg-emerald-900/20 hover:bg-emerald-900/30'
                      : isRel
                        ? 'bg-rose-950/25 hover:bg-rose-950/35'
                        : 'hover:bg-slate-800/40';

                return (
                  <tr key={row.clubId} className={rowBg}>
                    <td className="py-2 pl-3 font-bold text-slate-300 w-7">{idx + 1}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => onSelectClub(c.id)}
                        className="flex items-center gap-2 text-left hover:opacity-85 transition"
                      >
                        <ClubBadge club={c} size="xs" />
                        <span className={isUser ? 'text-amber-300 font-black hover:underline' : 'text-white font-medium hover:text-sky-300 hover:underline'}>
                          {c.name}
                        </span>
                        {idx === 0 && isUCL && (
                          <span className="text-[9px] px-1 rounded bg-emerald-500/30 text-emerald-200 hidden sm:inline">
                            欧冠区
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2 text-center text-slate-300">{row.played}</td>
                    <td className="py-2 text-center text-slate-300">{row.won}</td>
                    <td className="py-2 text-center text-slate-400">{row.drawn}</td>
                    <td className="py-2 text-center text-slate-400">{row.lost}</td>
                    <td className="py-2 text-center text-slate-300">
                      {row.goalsFor}/{row.goalsAgainst}
                    </td>
                    <td className="py-2 pr-3 text-right font-black text-white">{row.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Screenshot 9 style: Left vertical metrics sidebar + Right player stats ranking
  const renderLeaguePlayerStats = () => {
    const clubSet = new Set(activeLeague?.clubIds ?? []);
    const leaguePlayers = Object.values(state.players).filter(
      (p) => !p.isYouth && p.clubId && clubSet.has(p.clubId)
    );

    const metrics: { key: PlayerStatMetric; label: string; colTitle: string }[] = [
      { key: 'goals', label: '射手榜', colTitle: '进球(点球)' },
      { key: 'assists', label: '助攻榜', colTitle: '助攻' },
      { key: 'rating', label: '评分榜', colTitle: '场均评分' },
      { key: 'xg', label: '预期进球', colTitle: 'xG' },
      { key: 'shots', label: '射门', colTitle: '射门数' },
      { key: 'shotsOnTarget', label: '射正', colTitle: '射正数' },
      { key: 'keyPasses', label: '关键传球', colTitle: '关键传球' },
      { key: 'tackles', label: '抢断', colTitle: '抢断数' },
      { key: 'cleansheets', label: '门将零封', colTitle: '零封场次' },
      { key: 'yellows', label: '黄牌', colTitle: '黄牌' },
      { key: 'reds', label: '红牌', colTitle: '红牌' }
    ];

    const getVal = (p: Player): number => {
      switch (playerMetric) {
        case 'goals':
          return p.seasonStats.goals;
        case 'assists':
          return p.seasonStats.assists;
        case 'rating':
          return p.seasonStats.ratingCount >= 1
            ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
            : 0;
        case 'xg':
          return p.seasonStats.xgSum;
        case 'shots':
          return p.seasonStats.shots;
        case 'shotsOnTarget':
          return p.seasonStats.shotsOnTarget ?? 0;
        case 'keyPasses':
          return p.seasonStats.keyPasses ?? 0;
        case 'tackles':
          return p.seasonStats.tacklesWon;
        case 'cleansheets':
          return p.position === 'GK' ? p.seasonStats.cleanSheets : 0;
        case 'yellows':
          return p.seasonStats.yellows;
        case 'reds':
          return p.seasonStats.reds;
      }
    };

    const sorted = [...leaguePlayers]
      .filter((p) => getVal(p) > 0)
      .sort((a, b) => getVal(b) - getVal(a))
      .slice(0, 20);
    const activeMeta = metrics.find((m) => m.key === playerMetric)!;

    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden flex min-h-[380px]">
        {/* Left Vertical Sidebar */}
        <div className="w-24 sm:w-28 bg-slate-950/80 border-r border-slate-800 flex flex-col shrink-0">
          {metrics.map((m) => (
            <button
              key={m.key}
              onClick={() => setPlayerMetric(m.key)}
              className={`px-2.5 py-2.5 text-left text-xs font-bold transition border-l-2 ${
                playerMetric === m.key
                  ? 'bg-emerald-600 text-white border-emerald-300'
                  : 'text-slate-400 hover:text-white border-transparent'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Right Ranked Player Table */}
        <div className="flex-1 overflow-x-auto">
          <div className="px-3 py-2 bg-slate-950/50 border-b border-slate-800 flex justify-between text-[11px] font-bold text-slate-400">
            <span>球员 / 球队</span>
            <span>{activeMeta.colTitle}</span>
          </div>
          {sorted.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">本赛季联赛暂无统计数据，推进赛程后更新</div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {sorted.map((p, idx) => {
                const c = p.clubId ? state.clubs[p.clubId] : null;
                const display =
                  playerMetric === 'goals'
                    ? p.seasonStats.penaltiesScored
                      ? `${p.seasonStats.goals}(${p.seasonStats.penaltiesScored})`
                      : `${p.seasonStats.goals}`
                    : playerMetric === 'rating'
                      ? getAvgRating(p)
                      : playerMetric === 'xg'
                        ? p.seasonStats.xgSum.toFixed(2)
                        : `${getVal(p)}`;
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelectPlayer(p)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-800/50 text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-5 font-bold ${idx < 3 ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {idx + 1}
                      </span>
                      <PlayerAvatar
                        avatar={p.avatar}
                        primaryColor={c?.primaryColor}
                        secondaryColor={c?.secondaryColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{c?.name}</div>
                      </div>
                    </div>
                    <span className="font-black text-white shrink-0">{display}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Screenshot 10 style: Left vertical team metrics sidebar + Right club leaderboard
  const renderLeagueTeamStats = () => {
    const tableRows = Object.values(state.standings[activeLeagueCfg.id] ?? {});
    const metrics: { key: TeamStatMetric; label: string; colTitle: string; asc?: boolean }[] = [
      { key: 'goalsFor', label: '进球', colTitle: '进球数' },
      { key: 'goalsAgainst', label: '失球(少)', colTitle: '失球数', asc: true },
      { key: 'gd', label: '净胜球', colTitle: '净胜球' },
      { key: 'shots', label: '射门', colTitle: '总射门' },
      { key: 'shotsOnTarget', label: '射正', colTitle: '射正数' },
      { key: 'possession', label: '场均控球', colTitle: '控球率' },
      { key: 'yellows', label: '黄牌', colTitle: '黄牌数' },
      { key: 'reds', label: '红牌', colTitle: '红牌数' },
      { key: 'clubValue', label: '全队身价', colTitle: '总身价' }
    ];

    const clubValuesMap: Record<string, number> = {};
    if (teamMetric === 'clubValue') {
      for (const p of Object.values(state.players)) {
        if (p.clubId) clubValuesMap[p.clubId] = (clubValuesMap[p.clubId] ?? 0) + p.marketValue;
      }
    }

    const getTeamVal = (r: typeof tableRows[number]) => {
      switch (teamMetric) {
        case 'goalsFor':
          return r.goalsFor;
        case 'goalsAgainst':
          return r.goalsAgainst;
        case 'gd':
          return r.goalsFor - r.goalsAgainst;
        case 'shots':
          return r.shots ?? 0;
        case 'shotsOnTarget':
          return r.shotsOnTarget ?? 0;
        case 'possession':
          return r.played > 0 ? Math.round((r.possessionSum ?? r.played * 50) / r.played) : 50;
        case 'yellows':
          return r.yellowCards ?? 0;
        case 'reds':
          return r.redCards ?? 0;
        case 'clubValue':
          return clubValuesMap[r.clubId] ?? 0;
      }
    };

    const meta = metrics.find((m) => m.key === teamMetric)!;
    const sorted = [...tableRows].sort((a, b) =>
      meta.asc ? getTeamVal(a) - getTeamVal(b) : getTeamVal(b) - getTeamVal(a)
    );

    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden flex min-h-[360px]">
        <div className="w-24 sm:w-28 bg-slate-950/80 border-r border-slate-800 flex flex-col shrink-0">
          {metrics.map((m) => (
            <button
              key={m.key}
              onClick={() => setTeamMetric(m.key)}
              className={`px-2.5 py-2.5 text-left text-xs font-bold transition border-l-2 ${
                teamMetric === m.key
                  ? 'bg-emerald-600 text-white border-emerald-300'
                  : 'text-slate-400 hover:text-white border-transparent'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-x-auto">
          <div className="px-3 py-2 bg-slate-950/50 border-b border-slate-800 flex justify-between text-[11px] font-bold text-slate-400">
            <span>球队</span>
            <span>{meta.colTitle}</span>
          </div>
          <div className="divide-y divide-slate-800/60">
            {sorted.map((row, idx) => {
              const c = state.clubs[row.clubId];
              const v = getTeamVal(row);
              const valStr =
                teamMetric === 'clubValue'
                  ? formatMoney(v)
                  : teamMetric === 'possession'
                    ? `${v}%`
                    : `${v}`;
              return (
                <div
                  key={row.clubId}
                  className={`px-3 py-2.5 flex items-center justify-between text-xs ${
                    c.id === state.userClubId ? 'bg-amber-500/10 font-bold' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectClub(c.id)}
                    className="flex items-center gap-2 min-w-0 text-left hover:opacity-85"
                  >
                    <span className={`w-5 font-bold ${idx < 3 ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {idx + 1}
                    </span>
                    <ClubBadge club={c} size="xs" />
                    <span className="font-semibold text-white truncate hover:text-sky-300 hover:underline">{c.name}</span>
                  </button>
                  <span className="font-black text-emerald-300 shrink-0">{valStr}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Screenshot 11 style: Round-by-round fixture viewer (click played fixture for visual match report!)
  const renderLeagueFixtures = () => {
    const roundList = leagueFixtures.filter((f) => f.round === activeRound);
    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60 text-xs font-bold">
          <button
            disabled={activeRound <= 1}
            onClick={() => setSelectedRound(Math.max(1, activeRound - 1))}
            className="flex items-center gap-1 text-slate-300 hover:text-white disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" /> 上一轮
          </button>
          <span className="text-emerald-300">第 {activeRound} 轮 / 共 {maxRound} 轮</span>
          <button
            disabled={activeRound >= maxRound}
            onClick={() => setSelectedRound(Math.min(maxRound, activeRound + 1))}
            className="flex items-center gap-1 text-slate-300 hover:text-white disabled:opacity-40"
          >
            下一轮 <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-800/60">
          {roundList.map((f) => {
            const h = state.clubs[f.homeClubId];
            const a = state.clubs[f.awayClubId];
            const clickable = f.played && Boolean(f.statsSummary);
            return (
              <button
                key={f.id}
                disabled={!clickable}
                onClick={() => clickable && setInspectFixture(f)}
                className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-left ${
                  clickable ? 'hover:bg-slate-800/60 cursor-pointer' : 'cursor-default'
                }`}
              >
                <span className="text-[10px] text-slate-400 w-20 shrink-0">{f.date.slice(5)}</span>
                <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
                  <span className={`truncate ${h.id === userClub.id ? 'text-amber-300 font-bold' : 'text-white'}`}>
                    {h.name}
                  </span>
                  <ClubBadge club={h} size="xs" />
                </div>
                <div className="px-2.5 py-1 rounded bg-slate-950 border border-slate-800 font-black text-white shrink-0 min-w-[54px] text-center">
                  {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                </div>
                <div className="flex-1 flex items-center gap-1.5 min-w-0">
                  <ClubBadge club={a} size="xs" />
                  <span className={`truncate ${a.id === userClub.id ? 'text-amber-300 font-bold' : 'text-white'}`}>
                    {a.name}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="px-3 py-2 text-[10px] text-slate-500 border-t border-slate-800 text-center">
          点击任意已完赛赛果即可查看该场技术统计与进程战报
        </div>
      </div>
    );
  };

  const renderLeagueHistory = () => {
    const selectedArchive =
      state.history.find((h) => h.season === (historySeasonYear ?? state.history[0]?.season)) ?? state.history[0];
    const archivedRows =
      selectedArchive && activeLeague ? selectedArchive.leagueTables?.[activeLeague.id] : undefined;

    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" /> 历届赛季全维度数据档案
          </div>
          {state.history.length > 0 && (
            <div className="flex gap-1 overflow-x-auto">
              {state.history.map((h) => {
                const act = selectedArchive?.season === h.season;
                return (
                  <button
                    key={h.season}
                    onClick={() => setHistorySeasonYear(h.season)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      act ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {h.season}/{String(h.season + 1).slice(-2)}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!selectedArchive ? (
          <div className="text-xs text-slate-400 py-4 text-center">
            当前为执教首个赛季（{state.season}/{String(state.season + 1).slice(-2)}），完赛跨季后将永久归档14国联赛完整积分榜、射手/助攻榜、国内杯与个人大奖！
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-amber-300">
                {selectedArchive.season}/{String(selectedArchive.season + 1).slice(-2)} 赛季 · 执教战绩：{selectedArchive.leagueName} 第{selectedArchive.position}名（{selectedArchive.points}分）
              </div>
              <div className="text-slate-300">
                欧冠：{selectedArchive.uclWinnerName} · 欧联：{selectedArchive.uelWinnerName} · 欧协：{selectedArchive.ueclWinnerName} · 本国杯：{selectedArchive.domesticCupWinnerName}
              </div>
              <div className="text-slate-400">
                全欧射手王：{selectedArchive.topScorerName} ({selectedArchive.topScorerGoals}球)
              </div>
            </div>

            {archivedRows && archivedRows.length > 0 && activeLeague && (
              <div className="rounded-xl border border-slate-800 overflow-hidden bg-slate-950/60">
                <div className="px-3 py-2 border-b border-slate-800 text-[11px] font-bold text-emerald-300">
                  {activeLeague.name} · {selectedArchive.season}/{String(selectedArchive.season + 1).slice(-2)} 最终排名（上方切换国家/级别可查全部14级联赛）
                </div>
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-1.5 pl-2.5 text-left">#</th>
                      <th className="py-1.5 text-left">球队</th>
                      <th className="py-1.5 text-center">胜/平/负</th>
                      <th className="py-1.5 text-center">净胜球</th>
                      <th className="py-1.5 pr-2.5 text-right">积分</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {archivedRows.map((r, i) => {
                      const c = state.clubs[r.clubId];
                      return (
                        <tr key={r.clubId} className={r.clubId === state.userClubId ? 'bg-amber-500/15 font-bold' : ''}>
                          <td className="py-1.5 pl-2.5 text-slate-400">{i + 1}</td>
                          <td className="py-1.5 text-white flex items-center gap-1.5">
                            {c && <ClubBadge club={c} size="xs" />}
                            <button onClick={() => c && onSelectClub(c.id)} className="hover:underline truncate">
                              {c?.name ?? r.clubId}
                            </button>
                          </td>
                          <td className="py-1.5 text-center text-slate-300">{r.won}/{r.drawn}/{r.lost}</td>
                          <td className="py-1.5 text-center text-slate-300">{r.goalsFor - r.goalsAgainst}</td>
                          <td className="py-1.5 pr-2.5 text-right font-black text-white">{r.points}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {selectedArchive.topScorers && selectedArchive.topScorers.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-amber-300">当季欧洲金靴榜 Top 5</div>
                  {selectedArchive.topScorers.slice(0, 5).map((s, idx) => (
                    <div key={s.playerId} className="flex justify-between text-[11px]">
                      <span className="text-slate-200">{idx + 1}. {s.playerName}（{s.clubShort}）</span>
                      <span className="font-bold text-emerald-400">{s.goals}球</span>
                    </div>
                  ))}
                </div>
              )}
              {selectedArchive.topAssisters && selectedArchive.topAssisters.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-sky-300">当季助攻王榜单 Top 5</div>
                  {selectedArchive.topAssisters.slice(0, 5).map((s, idx) => (
                    <div key={s.playerId} className="flex justify-between text-[11px]">
                      <span className="text-slate-200">{idx + 1}. {s.playerName}（{s.clubShort}）</span>
                      <span className="font-bold text-sky-400">{s.assists}助</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedArchive.awards && selectedArchive.awards.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5 text-xs">
                <div className="font-bold text-purple-300">当季重大个人与教练奖项归档</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {selectedArchive.awards.map((a, idx) => (
                    <div key={idx} className="text-[11px] text-slate-300 truncate">
                      🏆 <span className="text-white font-bold">{a.awardName}</span>：{a.winnerName}（{a.clubName}）
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderEuropean = () => {
    const comp = state.european[euroComp];
    const rows = sortSwissStandings(Object.values(comp.standings));

    const stageLabels: Record<string, string> = {
      league_phase: `瑞士轮联赛阶段（${comp.leaguePhaseMatches}轮）`,
      playoff_draw: '淘汰赛附加赛抽签待进行',
      playoffs: '淘汰赛附加赛（9-24名）',
      r16_draw: '16强抽签待进行',
      r16: '16强淘汰赛',
      qf_draw: '1/4决赛抽签待进行',
      qf: '1/4决赛',
      sf_draw: '半决赛抽签待进行',
      sf: '半决赛',
      final: '决赛',
      finished: '本届赛事已结束'
    };

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {(
            [
              ['ucl', '欧冠 (36队)'],
              ['uel', '欧联 (36队)'],
              ['uecl', '欧协联 (36队)']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setEuroComp(id)}
              className={`py-2 rounded-lg text-xs font-bold ${
                euroComp === id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex items-center justify-between text-xs">
          <div>
            <div className="font-bold text-white flex items-center gap-2">
              <LeagueBadge leagueId={euroComp} name={comp.name} size="sm" />
              <span>{comp.name}</span>
            </div>
            <div className="text-[11px] text-indigo-300 mt-0.5">{stageLabels[comp.stage]}</div>
          </div>
          {comp.championId && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-300 font-bold">
              🏆 {state.clubs[comp.championId]?.name}
            </span>
          )}
        </div>

        {comp.ties.length > 0 && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-white">淘汰赛上下半区对阵图</div>
              <span className="text-[10px] text-slate-400">2024-27 欧足联对称半区赛制</span>
            </div>
            {(
              [
                ['upper', '🥈 银色上半区 (Upper Path)', 'border-slate-500/40 bg-slate-800/35'],
                ['lower', '💠 蓝色下半区 (Lower Path)', 'border-sky-500/40 bg-sky-950/20'],
                ['final', '🏆 决赛殿堂 (Final)', 'border-amber-500/40 bg-amber-950/20']
              ] as const
            ).map(([halfKey, title, boxCls]) => {
              const halfTies =
                halfKey === 'final'
                  ? comp.ties.filter((t) => t.stage === 'final')
                  : comp.ties.filter(
                      (t) => t.stage !== 'final' && (t.bracketHalf ?? (comp.ties.indexOf(t) % 2 === 0 ? 'upper' : 'lower')) === halfKey
                    );
              if (halfTies.length === 0) return null;
              return (
                <div key={halfKey} className={`rounded-xl border p-2.5 space-y-1.5 ${boxCls}`}>
                  <div className="text-[11px] font-bold text-slate-200">{title}</div>
                  {[...halfTies].reverse().map((t) => {
                    const h = state.clubs[t.homeClubId];
                    const a = state.clubs[t.awayClubId];
                    const l1 = state.fixtures.find((f) => f.id === t.leg1FixtureId);
                    const l2 = state.fixtures.find((f) => f.id === t.leg2FixtureId);
                    const aggH = l1?.played ? (l1.homeGoals ?? 0) + (l2?.played ? l2.awayGoals ?? 0 : 0) : null;
                    const aggA = l1?.played ? (l1.awayGoals ?? 0) + (l2?.played ? l2.homeGoals ?? 0 : 0) : null;
                    return (
                      <div key={t.id} className="p-2 rounded-lg border bg-slate-900/70 border-slate-800 text-xs flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-400 uppercase w-14 shrink-0">
                          {t.stage}{t.bracketSlot ? `#${t.bracketSlot}` : ''}
                        </span>
                        <div className="flex-1 flex items-center justify-center gap-2 font-semibold">
                          <button
                            onClick={() => onSelectClub(h.id)}
                            className={`hover:underline ${t.winnerId === h.id ? 'text-emerald-300 font-bold' : 'text-slate-200'}`}
                          >
                            {h.name}
                          </button>
                          <span className="px-2 py-0.5 rounded bg-slate-950 text-white font-black">
                            {aggH !== null ? `${aggH} - ${aggA}` : 'VS'}
                          </span>
                          <button
                            onClick={() => onSelectClub(a.id)}
                            className={`hover:underline ${t.winnerId === a.id ? 'text-emerald-300 font-bold' : 'text-slate-200'}`}
                          >
                            {a.name}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-bold text-white text-xs">36强瑞士轮积分榜</span>
            <span>1-8直通16强 · 9-24附加赛 · 25-36出局</span>
          </div>
          <div className="overflow-x-auto max-h-[55vh] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-950">
                <tr className="text-slate-400 border-b border-slate-800">
                  <th className="py-2 pl-3 text-left">#</th>
                  <th className="py-2 text-left">俱乐部</th>
                  <th className="py-2 text-center">赛</th>
                  <th className="py-2 text-center">胜/平/负</th>
                  <th className="py-2 text-center">净胜</th>
                  <th className="py-2 pr-3 text-right">积分</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {rows.map((row, idx) => {
                  const c = state.clubs[row.clubId];
                  const isUser = c.id === state.userClubId;
                  const zoneCls =
                    idx < 8
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : idx < 16
                        ? 'bg-sky-500/20 text-sky-300'
                        : idx < 24
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'text-slate-500';
                  const gd = row.goalsFor - row.goalsAgainst;
                  return (
                    <tr key={row.clubId} className={isUser ? 'bg-indigo-500/20 font-bold' : ''}>
                      <td className="py-2 pl-3">
                        <span className={`inline-block w-5 text-center rounded text-[11px] font-bold ${zoneCls}`}>
                          {idx + 1}
                        </span>
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => onSelectClub(c.id)}
                          className="flex items-center gap-2 text-left hover:opacity-85"
                        >
                          <ClubBadge club={c} size="xs" />
                          <span className={isUser ? 'text-indigo-300 hover:underline' : 'text-slate-200 hover:text-sky-300 hover:underline'}>{c.name}</span>
                        </button>
                      </td>
                      <td className="py-2 text-center text-slate-300">{row.played}</td>
                      <td className="py-2 text-center text-slate-400">{row.won}/{row.drawn}/{row.lost}</td>
                      <td className="py-2 text-center text-slate-300">{gd > 0 ? `+${gd}` : gd}</td>
                      <td className="py-2 pr-3 text-right font-black text-white">{row.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderDrawHall = () => (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 border border-indigo-500/40 rounded-2xl p-4 space-y-2">
        <div className="text-sm font-bold text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" /> 欧足联尼翁总部 · 现场抽签仪式大厅
        </div>
        <p className="text-xs text-slate-300">
          严格遵循真实欧战瑞士轮后上下半区落位法则（第1/2名分落不同半区、第9-16名种子队对第17-24名非种子队），支持现场逐组揭晓对阵！
        </p>
      </div>
      {(['ucl', 'uel', 'uecl'] as const).map((id) => {
        const comp = state.european[id];
        const pending = comp.pendingDrawPairs;
        if (!pending) return null;
        return (
          <div key={id} className="bg-slate-900/90 border border-indigo-500/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="font-bold text-sm text-white">{comp.name} · 淘汰赛抽签仪式</div>
                <div className="text-[11px] text-indigo-300 mt-0.5">
                  剩余待抽：{pending.seededIds.length} 对 · 进入现场仪式逐对抽取银/蓝半区对阵
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onOpenDrawModal && (
                  <button
                    onClick={() => onOpenDrawModal(id)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-lg"
                  >
                    🏆 进入现场抽签仪式
                  </button>
                )}
                <button
                  onClick={() => onRunEuroDraw(id)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                >
                  全部自动抽出
                </button>
              </div>
            </div>
          </div>
        );
      })}
      {pendingCupDraws.map((cd) => (
        <div key={cd.cupId} className="bg-slate-900/90 border border-amber-500/40 rounded-2xl p-4 flex items-center justify-between gap-2 flex-wrap">
          <div>
            <div className="font-bold text-sm text-white">
              {cd.cupName} · {cd.roundName} 淘汰赛抽签
            </div>
            <div className="text-[11px] text-amber-300 mt-0.5">
              剩余待抽取球队：{cd.remainingTeams.length} 支（{cd.country} · 开战日 {cd.matchDate}）
            </div>
          </div>
          {onOpenCupDraw && (
            <button
              onClick={() => onOpenCupDraw(cd.cupId)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-lg"
            >
              🎱 进入杯赛抽签仪式
            </button>
          )}
        </div>
      ))}
      {pendingDraws.length === 0 && pendingCupDraws.length === 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
          当前日期暂无待抽取的淘汰赛签位。各轮杯赛完赛后或1月底欧战瑞士轮收官时开启现场抽签！
        </div>
      )}
    </div>
  );

  const renderGlobalLeaders = () => {
    const allPlayers = Object.values(state.players).filter((p) => !p.isYouth);
    const list =
      globalLeaderTab === 'goals'
        ? [...allPlayers].filter((p) => p.seasonStats.goals > 0).sort((a, b) => b.seasonStats.goals - a.seasonStats.goals).slice(0, 20)
        : globalLeaderTab === 'assists'
          ? [...allPlayers].filter((p) => p.seasonStats.assists > 0).sort((a, b) => b.seasonStats.assists - a.seasonStats.assists).slice(0, 20)
          : globalLeaderTab === 'rating'
            ? [...allPlayers].filter((p) => p.seasonStats.ratingCount >= 2).sort((a, b) => b.seasonStats.ratingSum / b.seasonStats.ratingCount - a.seasonStats.ratingSum / a.seasonStats.ratingCount).slice(0, 20)
            : globalLeaderTab === 'xg'
              ? [...allPlayers].filter((p) => p.seasonStats.xgSum > 0).sort((a, b) => b.seasonStats.xgSum - a.seasonStats.xgSum).slice(0, 20)
              : [...allPlayers].filter((p) => p.position === 'GK' && p.seasonStats.cleanSheets > 0).sort((a, b) => b.seasonStats.cleanSheets - a.seasonStats.cleanSheets).slice(0, 15);

    const clubValues = Object.values(state.clubs)
      .map((c) => ({
        club: c,
        totalValue: Object.values(state.players).filter((p) => p.clubId === c.id).reduce((sum, p) => sum + p.marketValue, 0)
      }))
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, 25);

    return (
      <div className="space-y-3">
        <div className="flex gap-1.5 overflow-x-auto bg-slate-900 p-1.5 rounded-xl border border-slate-800">
          {(
            [
              ['goals', '全欧射手王'],
              ['assists', '全欧助攻王'],
              ['rating', '综合评分榜'],
              ['xg', '预期进球 xG'],
              ['cleansheets', '金手套零封'],
              ['clubvalue', '全欧身价榜']
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setGlobalLeaderTab(k)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 ${
                globalLeaderTab === k ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" /> 全欧跨联赛综合风云榜
          </div>
          {globalLeaderTab === 'clubvalue' ? (
            <div className="divide-y divide-slate-800/80">
              {clubValues.map((item, idx) => (
                <button
                  type="button"
                  key={item.club.id}
                  onClick={() => onSelectClub(item.club.id)}
                  className="w-full py-2 flex items-center justify-between text-xs hover:bg-slate-800/40 px-1 rounded text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 text-slate-400 font-bold">{idx + 1}</span>
                    <ClubBadge club={item.club} size="xs" />
                    <span className="font-semibold text-white hover:text-sky-300">{item.club.name}</span>
                  </div>
                  <span className="font-black text-emerald-400">{formatMoney(item.totalValue)}</span>
                </button>
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">推进比赛日后自动汇总全欧数据</div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {list.map((p, idx) => {
                const pc = p.clubId ? state.clubs[p.clubId] : null;
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelectPlayer(p)}
                    className="w-full py-2 flex items-center justify-between text-xs hover:bg-slate-800/40 px-1 rounded"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 text-slate-400 font-bold">{idx + 1}</span>
                      <PlayerAvatar avatar={p.avatar} primaryColor={pc?.primaryColor} secondaryColor={pc?.secondaryColor} size="sm" />
                      <span className="font-semibold text-white truncate">{p.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{pc?.name}</span>
                    </div>
                    <span className="font-black text-emerald-400 shrink-0">
                      {globalLeaderTab === 'goals'
                        ? `${p.seasonStats.goals}球`
                        : globalLeaderTab === 'assists'
                          ? `${p.seasonStats.assists}助`
                          : globalLeaderTab === 'rating'
                            ? getAvgRating(p)
                            : globalLeaderTab === 'xg'
                              ? `${p.seasonStats.xgSum.toFixed(2)} xG`
                              : `${p.seasonStats.cleanSheets}零封`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const selectedCupCfg =
    LEAGUE_CONFIGS.find((l) => l.country === selectedCupCountry && l.tier === 1) ?? userLeagueCfg ?? LEAGUE_CONFIGS[0];
  const userCupId = selectedCupCfg.cupId;
  const activeCupDraw = state.domesticCupDraws?.[userCupId];
  const cupFixtures = state.fixtures.filter((f) => f.competitionId === userCupId).sort((a, b) => b.round - a.round);
  const userSchedule = state.fixtures
    .filter((f) => f.homeClubId === userClub.id || f.awayClubId === userClub.id)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-4">
      {/* Top 5 Navigation inside 赛事 (First Tab directly renamed to "联赛"!) */}
      <div className="grid grid-cols-5 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
        {(
          [
            ['leagues', '联赛'],
            ['europe', '欧冠/欧联'],
            ['draw', `抽签${totalDrawBadges > 0 ? `(${totalDrawBadges})` : ''}`],
            ['cup', '杯赛/日程'],
            ['leaders', '全欧榜']
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setSubTab(key)}
            className={`py-2 rounded-lg text-[11px] font-bold ${
              subTab === key
                ? 'bg-emerald-600 text-white'
                : key === 'draw' && totalDrawBadges > 0
                  ? 'text-amber-300 bg-amber-500/15'
                  : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'leagues' && (
        <div className="space-y-3">
          {/* Screenshot 8-style Horizontal League Tabs + Tier Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto pb-1 flex-1">
              {SHORT_COUNTRIES.map((item) => {
                const active = selectedCountry === item.country;
                const matchedLeague = LEAGUE_CONFIGS.find(
                  (l) => l.country === item.country && l.tier === selectedTier
                );
                return (
                  <button
                    key={item.country}
                    onClick={() => {
                      setSelectedCountry(item.country);
                      setSelectedRound(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition flex items-center gap-1.5 ${
                      active
                        ? 'bg-emerald-600 border-emerald-400 text-white shadow'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <LeagueBadge leagueId={matchedLeague?.id} size="xs" />
                    <span>{selectedTier === 1 ? item.t1 : item.t2}</span>
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => {
                setSelectedTier((t) => (t === 1 ? 2 : 1));
                setSelectedRound(null);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 shrink-0"
            >
              {selectedTier === 1 ? '切二级' : '切顶级'}
            </button>
          </div>

          {/* Exact懂球帝 5-View Strip: 积分 | 球员榜 | 球队榜 | 赛程 | 历史 */}
          <div className="grid grid-cols-5 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            {(
              [
                ['table', '积分'],
                ['playerStats', '球员榜'],
                ['teamStats', '球队榜'],
                ['fixtures', '赛程'],
                ['history', '历史']
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setLeagueView(k)}
                className={`py-1.5 rounded-lg font-bold transition ${
                  leagueView === k ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {leagueView === 'table' && renderLeagueStandings()}
          {leagueView === 'playerStats' && renderLeaguePlayerStats()}
          {leagueView === 'teamStats' && renderLeagueTeamStats()}
          {leagueView === 'fixtures' && renderLeagueFixtures()}
          {leagueView === 'history' && renderLeagueHistory()}
        </div>
      )}

      {subTab === 'europe' && renderEuropean()}
      {subTab === 'draw' && renderDrawHall()}
      {subTab === 'leaders' && renderGlobalLeaders()}

      {subTab === 'cup' && (
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {SHORT_COUNTRIES.map((item) => {
              const cfg = LEAGUE_CONFIGS.find((l) => l.country === item.country && l.tier === 1);
              const act = selectedCupCountry === item.country;
              const hasDraw = Boolean(cfg && state.domesticCupDraws?.[cfg.cupId] && !state.domesticCupDraws[cfg.cupId].completed);
              return (
                <button
                  key={item.country}
                  onClick={() => setSelectedCupCountry(item.country)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 border ${
                    act
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {cfg?.cupName ?? item.country}{hasDraw ? ' ●' : ''}
                </button>
              );
            })}
          </div>

          {activeCupDraw && !activeCupDraw.completed && onOpenCupDraw && (
            <button
              onClick={() => onOpenCupDraw(activeCupDraw.cupId)}
              className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-400/60 flex items-center justify-between text-left"
            >
              <div>
                <div className="text-xs font-black text-amber-300">
                  🎱 {activeCupDraw.cupName} · {activeCupDraw.roundName} 现场抽签等待主持！
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  剩余 {activeCupDraw.remainingTeams.length} 支晋级队待配对 · 支持逐队/逐组抽取与上下半区签表
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black shrink-0">
                立即抽签
              </span>
            </button>
          )}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" /> {selectedCupCfg.cupName} 淘汰赛
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {cupFixtures.map((f) => {
                const h = state.clubs[f.homeClubId];
                const a = state.clubs[f.awayClubId];
                return (
                  <button
                    key={f.id}
                    disabled={!f.played || !f.statsSummary}
                    onClick={() => f.played && f.statsSummary && setInspectFixture(f)}
                    className="w-full p-2.5 rounded-xl border bg-slate-800/50 border-slate-800 text-xs flex items-center justify-between text-left"
                  >
                    <span className="text-[10px] text-slate-400 w-24 shrink-0">{f.date}</span>
                    <div className="flex items-center gap-2 flex-1 justify-center font-semibold">
                      <span className={h.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{h.name}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 text-white font-black">
                        {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                      </span>
                      <span className={a.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{a.name}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-emerald-400" /> 本队全赛季赛程
            </div>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {userSchedule.map((f) => {
                const h = state.clubs[f.homeClubId];
                const a = state.clubs[f.awayClubId];
                return (
                  <button
                    key={f.id}
                    disabled={!f.played || !f.statsSummary}
                    onClick={() => f.played && f.statsSummary && setInspectFixture(f)}
                    className="w-full px-3 py-2 rounded-xl border bg-slate-800/50 border-slate-800 text-xs flex items-center justify-between text-left"
                  >
                    <div className="w-36 shrink-0">
                      <div className="font-bold text-slate-300">{f.date}</div>
                      <div className="text-[10px] text-slate-500 truncate">{f.competitionName}</div>
                    </div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className={h.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{h.shortName}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 text-white font-black">
                        {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                      </span>
                      <span className={a.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{a.shortName}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fixture Visual Match Report Modal (Full Screen!) */}
      {inspectFixture && inspectFixture.statsSummary && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col overflow-hidden">
          <div className="px-4 pb-3 safe-modal-top border-b border-slate-800 bg-slate-900/95 flex items-center justify-between shrink-0">
            <div className="text-xs font-bold text-emerald-400">
              {inspectFixture.competitionName} · {inspectFixture.date}
            </div>
            <button
              onClick={() => setInspectFixture(null)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:text-white border border-white/10"
              aria-label="关闭赛报"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 max-w-2xl w-full mx-auto">
            <MatchReportVisual
              homeClub={state.clubs[inspectFixture.homeClubId]}
              awayClub={state.clubs[inspectFixture.awayClubId]}
              homeScore={inspectFixture.homeGoals ?? 0}
              awayScore={inspectFixture.awayGoals ?? 0}
              report={inspectFixture.statsSummary}
            />
          </div>
        </div>
      )}
    </div>
  );
};
