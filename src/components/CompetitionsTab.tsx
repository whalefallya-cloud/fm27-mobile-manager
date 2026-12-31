import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Sparkles,
  Trophy,
  X
} from 'lucide-react';
import type { Fixture, GameState, Player } from '../types/game';
import { LEAGUE_CONFIGS } from '../data/worldGenerator';
import { sortStandings } from '../engine/scheduler';
import { sortSwissStandings } from '../engine/uefaEngine';
import { cupDrawDate, isCupDrawBannerVisible, isCupDrawOpen } from '../engine/boardAndCupDrawEngine';
import { formatMoney, getAvgRating } from '../engine/utils';
import { pushBackHandler } from '../utils/nativeDisplay';
import { ClubBadge, LeagueBadge } from './ClubBadge';
import { MatchReportVisual } from './MatchReportVisual';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayerTable } from './PlayerTable';
import { useLang, tL, displayClubName, displayPlayerName, displayClubString, type LanguageCode } from '../i18n';
import { displayCountry, displayLeague } from '../i18n/gameLabels';

interface CompetitionsTabProps {
  state: GameState;
  deepLinkRoute?: { subTab?: string; nonce: number } | null;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectPlayer: (player: Player) => void;
  onSelectClub: (clubId: string) => void;
  onRunEuroDraw: (compId: 'ucl' | 'uel' | 'uecl') => void;
  onOpenDrawModal?: (compId: 'ucl' | 'uel' | 'uecl') => void;
  onOpenCupDraw?: (cupId: string) => void;
}

const SHORT_COUNTRIES = [
  { country: '英格兰', t1: '英超', t2: '英冠', t1En: 'EPL', t2En: 'Champ' },
  { country: '西班牙', t1: '西甲', t2: '西乙', t1En: 'La Liga', t2En: 'Seg.' },
  { country: '意大利', t1: '意甲', t2: '意乙', t1En: 'Serie A', t2En: 'Serie B' },
  { country: '德国', t1: '德甲', t2: '德乙', t1En: 'Bundes.', t2En: '2. Bund.' },
  { country: '法国', t1: '法甲', t2: '法乙', t1En: 'Ligue 1', t2En: 'Ligue 2' },
  { country: '荷兰', t1: '荷甲', t2: '荷乙', t1En: 'Ered.', t2En: 'Eerste' },
  { country: '葡萄牙', t1: '葡超', t2: '葡甲', t1En: 'Liga PT', t2En: 'PT2' },
  { country: '土耳其', t1: '土超', t2: '', t1En: 'Süper Lig', t2En: '' },
  { country: '比利时', t1: '比甲', t2: '', t1En: 'Pro Lge', t2En: '' },
  { country: '苏格兰', t1: '苏超', t2: '', t1En: 'Scot. Prem', t2En: '' },
  { country: '奥地利', t1: '奥甲', t2: '', t1En: 'AT Bund.', t2En: '' },
  { country: '瑞士', t1: '瑞超', t2: '', t1En: 'Swiss SL', t2En: '' },
  { country: '沙特阿拉伯', t1: '沙特联', t2: '', t1En: 'Saudi PL', t2En: '' }
] as const;

const ROUND_NAME_EN: Record<string, string> = {
  '32强': 'Round of 32',
  '16强': 'Round of 16',
  '1/4决赛': 'Quarter-Finals',
  '半决赛': 'Semi-Finals',
  '决赛': 'Final',
  '第一轮': 'Round 1',
  '第二轮': 'Round 2',
  '第三轮': 'Round 3',
  '第四轮': 'Round 4',
  '第五轮': 'Round 5',
  '第七轮': 'Seventh Round',
  '64强': 'Round of 64',
  '附加赛': 'Play-offs',
};

function displayRoundName(roundName: string, lang: LanguageCode): string {
  if (lang !== 'en') return roundName;
  if (ROUND_NAME_EN[roundName]) return ROUND_NAME_EN[roundName];
  const m = /^第(\d+)轮$/.exec(roundName);
  if (m) return `Round ${m[1]}`;
  return roundName;
}

const AWARD_NAME_EN: Record<string, string> = {
  '金球奖': "Ballon d'Or",
  '欧洲金靴': 'European Golden Boot',
  '雅辛奖': 'Yashin Trophy',
  '赛季最佳球员': 'Player of the Season',
  '赛季最佳年轻球员': 'Young Player of the Season',
  '赛季最佳教练': 'Manager of the Season',
  '最佳主帅': 'Manager of the Season',
  '月度最佳球员': 'Player of the Month',
  '月度最佳教练': 'Manager of the Month',
  '周最佳球员': 'Player of the Week',
};

function displayAwardName(name: string, lang: LanguageCode): string {
  if (lang !== 'en') return name;
  return AWARD_NAME_EN[name] || name;
}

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
  controlledSubTab,
  onSubTabChange,
  onSelectPlayer,
  onSelectClub,
  onRunEuroDraw,
  onOpenDrawModal,
  onOpenCupDraw
}) => {
  const lang = useLang();
  const userClub = state.clubs[state.userClubId];
  const userLeagueCfg = LEAGUE_CONFIGS.find((l) => l.id === userClub.leagueId);

  const [subTabState, setSubTabState] = useState<'leagues' | 'europe' | 'draw' | 'cup' | 'leaders'>('leagues');
  const subTab = (controlledSubTab as typeof subTabState | undefined) ?? subTabState;
  const setSubTab = (v: typeof subTabState) => { setSubTabState(v); onSubTabChange?.(v); };

  useEffect(() => {
    if (!deepLinkRoute?.subTab) return;
    const t = deepLinkRoute.subTab;
    if (t === 'leagues' || t === 'europe' || t === 'draw' || t === 'cup' || t === 'leaders') {
      setSubTab(t);
    }
  }, [deepLinkRoute]);
  const [selectedCountry, setSelectedCountry] = useState<string>(userLeagueCfg?.country ?? '英格兰');
  const [selectedTier, setSelectedTier] = useState<1 | 2>(userLeagueCfg?.tier ?? 1);
  const [leaguePickerOpen, setLeaguePickerOpen] = useState(false);
  const [leagueView, setLeagueView] = useState<'table' | 'playerStats' | 'teamStats' | 'fixtures' | 'history'>('table');
  const [playerMetric, setPlayerMetric] = useState<PlayerStatMetric>('goals');
  const [teamMetric, setTeamMetric] = useState<TeamStatMetric>('goalsFor');
  const [euroComp, setEuroComp] = useState<'ucl' | 'uel' | 'uecl'>('ucl');
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [inspectFixture, setInspectFixture] = useState<Fixture | null>(null);
  const [historySeasonYear, setHistorySeasonYear] = useState<number | null>(null);
  const [selectedCupCountry, setSelectedCupCountry] = useState<string>(userLeagueCfg?.country ?? '英格兰');
  const [cupPickerOpen, setCupPickerOpen] = useState(false);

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
  // Draw hall lists draws whose event has actually opened; badges/banners
  // additionally require the match to be within 14 days, so a seeded
  // round-1 draw never surfaces at a July/August season start.
  const pendingCupDraws = Object.values(state.domesticCupDraws ?? {}).filter((d) =>
    isCupDrawOpen(d, state.currentDate, state.season)
  );
  const bannerCupDraws = pendingCupDraws.filter((d) =>
    isCupDrawBannerVisible(d, state.currentDate, state.season)
  );
  const totalDrawBadges = pendingDraws.length + bannerCupDraws.length;

  const activeLeagueCfg =
    LEAGUE_CONFIGS.find((l) => l.country === selectedCountry && l.tier === selectedTier) ??
    LEAGUE_CONFIGS.find((l) => l.country === selectedCountry) ??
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
            <span className="text-slate-400 font-bold shrink-0">{tL(lang, '赛季切换:', 'Season:')}</span>
            <button
              onClick={() => setHistorySeasonYear(null)}
              className={`px-2 py-0.5 rounded-md font-bold shrink-0 ${
                historySeasonYear === null
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {tL(lang, `本季 ${state.season}/${String(state.season + 1).slice(-2)}`, `Current ${state.season}/${String(state.season + 1).slice(-2)}`)}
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
            <LeagueBadge leagueId={activeLeague.id} name={displayLeague(activeLeague, lang)} size="xs" />
            <span>
              {displayLeague(activeLeague, lang)}{' '}
              {activeArchive
                ? tL(
                    lang,
                    `(${activeArchive.season}/${String(activeArchive.season + 1).slice(-2)}历史积分榜)`,
                    `(${activeArchive.season}/${String(activeArchive.season + 1).slice(-2)} Archive)`
                  )
                : tL(lang, '积分榜', 'Standings')}
            </span>
          </span>
          <span className="text-slate-400">
            {activeLeague.tier === 1
              ? (() => {
                  const parts: string[] = [];
                  if (uclEnd > 0) parts.push(tL(lang, `1-${uclEnd}欧冠区`, `Top ${uclEnd} UCL`));
                  if (uelEnd > uclEnd) parts.push(tL(lang, `${uclEnd + 1}-${uelEnd}欧战区`, `${uclEnd + 1}-${uelEnd} Europe`));
                  if (activeLeague.relegationSpots > 0) parts.push(tL(lang, `末${activeLeague.relegationSpots}降级`, `Bottom ${activeLeague.relegationSpots} Rel.`));
                  return parts.length > 0 ? parts.join(' · ') : tL(lang, '顶级单级别联赛', 'Top-Flight League');
                })()
              : tL(
                  lang,
                  `前${activeLeague.promotionSpots}名升级`,
                  `Top ${activeLeague.promotionSpots} Promoted`
                )}
          </span>
        </div>
        <div className="fm-standings-full overflow-x-auto">
          <table className="fm-table w-full text-xs">
            <colgroup><col style={{width:30}}/><col/><col style={{width:34}}/><col style={{width:34}}/><col style={{width:34}}/><col style={{width:34}}/><col style={{width:52}}/><col style={{width:44}}/></colgroup>
            <thead>
              <tr className="text-slate-400 border-b border-slate-800 bg-slate-950/70">
                <th className="py-2 pl-3 text-left">#</th>
                <th className="py-2 text-left">{tL(lang, '球队', 'Club')}</th>
                <th className="py-2 text-center">{tL(lang, '赛', 'P')}</th>
                <th className="py-2 text-center">{tL(lang, '胜', 'W')}</th>
                <th className="py-2 text-center">{tL(lang, '平', 'D')}</th>
                <th className="py-2 text-center">{tL(lang, '负', 'L')}</th>
                <th className="py-2 text-center">{tL(lang, '进/失', 'GF/GA')}</th>
                <th className="py-2 pr-3 text-right">{tL(lang, '积分', 'Pts')}</th>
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
                          {displayClubName(c, false, lang)}
                        </span>
                        {idx === 0 && isUCL && (
                          <span className="text-[9px] px-1 rounded bg-emerald-500/30 text-emerald-200 hidden sm:inline">
                            {tL(lang, '欧冠区', 'UCL')}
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
        <div className="fm-standings-dense">
          {[rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))].map((half, hi) => (
            <div key={hi} className="fm-standings-col">
              <div className="fm-standings-row fm-standings-head">
                <span>#</span><span>{tL(lang, '球队', 'Club')}</span>
                <span>{tL(lang, '赛', 'P')}</span><span>{tL(lang, '胜', 'W')}</span>
                <span>{tL(lang, '平', 'D')}</span><span>{tL(lang, '负', 'L')}</span>
                <span>{tL(lang, '进/失', 'GF/GA')}</span><span>{tL(lang, '分', 'Pts')}</span>
              </div>
              {half.map((row, i) => {
                const idx = hi * Math.ceil(rows.length / 2) + i;
                const c = state.clubs[row.clubId];
                const isUser = c.id === state.userClubId;
                const zone = activeLeague.tier === 1 && idx < uclEnd ? 'ucl'
                  : activeLeague.tier === 1 && idx < uelEnd ? 'uel'
                  : activeLeague.tier === 2 && idx < activeLeague.promotionSpots ? 'ucl'
                  : activeLeague.tier === 1 && idx >= rows.length - activeLeague.relegationSpots ? 'rel' : '';
                return (
                  <button key={row.clubId} type="button" onClick={() => onSelectClub(c.id)}
                    className={`fm-standings-row fm-zone-${zone}${isUser ? ' fm-standings-user' : ''}`}>
                    <span>{idx + 1}</span>
                    <span className="fm-standings-club"><ClubBadge club={c} size="xs" />{displayClubName(c, false, lang)}</span>
                    <span>{row.played}</span><span>{row.won}</span><span>{row.drawn}</span><span>{row.lost}</span>
                    <span>{row.goalsFor}/{row.goalsAgainst}</span><b>{row.points}</b>
                  </button>
                );
              })}
            </div>
          ))}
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
      { key: 'goals', label: tL(lang, '射手榜', 'Goals'), colTitle: tL(lang, '进球(点球)', 'Goals (Pen)') },
      { key: 'assists', label: tL(lang, '助攻榜', 'Assists'), colTitle: tL(lang, '助攻', 'Assists') },
      { key: 'rating', label: tL(lang, '评分榜', 'Rating'), colTitle: tL(lang, '场均评分', 'Avg Rating') },
      { key: 'xg', label: tL(lang, '预期进球', 'xG'), colTitle: 'xG' },
      { key: 'shots', label: tL(lang, '射门', 'Shots'), colTitle: tL(lang, '射门数', 'Shots') },
      { key: 'shotsOnTarget', label: tL(lang, '射正', 'On Target'), colTitle: tL(lang, '射正数', 'Shots OT') },
      { key: 'keyPasses', label: tL(lang, '关键传球', 'Key Pass'), colTitle: tL(lang, '关键传球', 'Key Passes') },
      { key: 'tackles', label: tL(lang, '抢断', 'Tackles'), colTitle: tL(lang, '抢断数', 'Tackles') },
      { key: 'cleansheets', label: tL(lang, '门将零封', 'Clean Sht'), colTitle: tL(lang, '零封场次', 'Clean Sheets') },
      { key: 'yellows', label: tL(lang, '黄牌', 'Yellows'), colTitle: tL(lang, '黄牌', 'Yellows') },
      { key: 'reds', label: tL(lang, '红牌', 'Reds'), colTitle: tL(lang, '红牌', 'Reds') }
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
        <div className="flex-1 min-w-0">
          {sorted.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {tL(lang, '本赛季联赛暂无统计数据，推进赛程后更新', 'No league player stats recorded yet. Advance fixtures to populate.')}
            </div>
          ) : (
            <PlayerTable
              className="fm-ptable-leaders"
              columns={[
                { key: 'rank', label: '#', align: 'right' },
                { key: 'name', label: tL(lang, '球员', 'Player') },
                { key: 'club', label: tL(lang, '球队', 'Club') },
                { key: 'apps', label: tL(lang, '出场', 'Apps'), align: 'right' },
                { key: 'metric', label: activeMeta.colTitle, align: 'right' }
              ]}
            >
              {sorted.map((p, idx) => {
                const c = p.clubId ? state.clubs[p.clubId] : null;
                const display =
                  playerMetric === 'goals'
                    ? p.seasonStats.penaltiesScored ? `${p.seasonStats.goals}(${p.seasonStats.penaltiesScored})` : `${p.seasonStats.goals}`
                    : playerMetric === 'rating' ? getAvgRating(p)
                    : playerMetric === 'xg' ? p.seasonStats.xgSum.toFixed(2)
                    : `${getVal(p)}`;
                return (
                  <tr key={p.id} onClick={() => onSelectPlayer(p)} className="fm-pt-row">
                    <td className={`fm-col-rank fm-num font-bold ${idx < 3 ? 'text-emerald-400' : 'text-slate-500'}`}>{idx + 1}</td>
                    <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
                      <span className="fm-pt-name-inner"><span className="fm-pt-avatar"><PlayerAvatar avatar={p.avatar} primaryColor={c?.primaryColor} secondaryColor={c?.secondaryColor} size="sm" playerKey={p.englishName ?? p.name} playerId={p.id} /></span><span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span></span>
                    </td>
                    <td className="fm-col-club">{displayClubName(c, false, lang)}</td>
                    <td className="fm-col-apps fm-num">{p.seasonStats.appearances}</td>
                    <td className="fm-col-metric fm-num font-black text-white">{display}</td>
                  </tr>
                );
              })}
            </PlayerTable>
          )}
        </div>
      </div>
    );
  };

  // Screenshot 10 style: Left vertical team metrics sidebar + Right club leaderboard
  const renderLeagueTeamStats = () => {
    const tableRows = Object.values(state.standings[activeLeagueCfg.id] ?? {});
    const metrics: { key: TeamStatMetric; label: string; colTitle: string; asc?: boolean }[] = [
      { key: 'goalsFor', label: tL(lang, '进球', 'Goals For'), colTitle: tL(lang, '进球数', 'GF') },
      { key: 'goalsAgainst', label: tL(lang, '失球(少)', 'Fewest GA'), colTitle: tL(lang, '失球数', 'GA'), asc: true },
      { key: 'gd', label: tL(lang, '净胜球', 'Goal Diff'), colTitle: tL(lang, '净胜球', 'GD') },
      { key: 'shots', label: tL(lang, '射门', 'Shots'), colTitle: tL(lang, '总射门', 'Shots') },
      { key: 'shotsOnTarget', label: tL(lang, '射正', 'On Target'), colTitle: tL(lang, '射正数', 'Shots OT') },
      { key: 'possession', label: tL(lang, '场均控球', 'Possession'), colTitle: tL(lang, '控球率', 'Poss. %') },
      { key: 'yellows', label: tL(lang, '黄牌', 'Yellows'), colTitle: tL(lang, '黄牌数', 'Yellows') },
      { key: 'reds', label: tL(lang, '红牌', 'Reds'), colTitle: tL(lang, '红牌数', 'Reds') },
      { key: 'clubValue', label: tL(lang, '全队身价', 'Squad Val'), colTitle: tL(lang, '总身价', 'Total Value') }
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
            <span>{tL(lang, '球队', 'Club')}</span>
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
                    <span className="font-semibold text-white truncate hover:text-sky-300 hover:underline">{displayClubName(c, false, lang)}</span>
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
            <ChevronLeft className="w-4 h-4" /> {tL(lang, '上一轮', 'Prev')}
          </button>
          <span className="text-emerald-300">
            {tL(lang, `第 ${activeRound} 轮 / 共 ${maxRound} 轮`, `MD ${activeRound} / ${maxRound}`)}
          </span>
          <button
            disabled={activeRound >= maxRound}
            onClick={() => setSelectedRound(Math.min(maxRound, activeRound + 1))}
            className="flex items-center gap-1 text-slate-300 hover:text-white disabled:opacity-40"
          >
            {tL(lang, '下一轮', 'Next')} <ChevronRight className="w-4 h-4" />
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
                className={`fm-fixture-row w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-left ${
                  clickable ? 'hover:bg-slate-800/60 cursor-pointer' : 'cursor-default'
                }`}
              >
                <span className="text-[10px] text-slate-400 w-20 shrink-0">{f.date.slice(5)}</span>
                <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
                  <span className={`truncate ${h.id === userClub.id ? 'text-amber-300 font-bold' : 'text-white'}`}>
                    {displayClubName(h, false, lang)}
                  </span>
                  <ClubBadge club={h} size="xs" />
                </div>
                <div className="px-2.5 py-1 rounded bg-slate-950 border border-slate-800 font-black text-white shrink-0 min-w-[54px] text-center">
                  {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                </div>
                <div className="flex-1 flex items-center gap-1.5 min-w-0">
                  <ClubBadge club={a} size="xs" />
                  <span className={`truncate ${a.id === userClub.id ? 'text-amber-300 font-bold' : 'text-white'}`}>
                    {displayClubName(a, false, lang)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="px-3 py-2 text-[10px] text-slate-500 border-t border-slate-800 text-center">
          {tL(lang, '点击任意已完赛赛果即可查看该场技术统计与进程战报', 'Tap any completed match to view full stats and timeline report.')}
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
            <Trophy className="w-4 h-4 text-amber-400" /> {tL(lang, '历届赛季全维度数据档案', 'All-Time Season Archive')}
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
            {tL(
              lang,
              `当前为执教首个赛季（${state.season}/${String(state.season + 1).slice(-2)}），完赛跨季后将永久归档全部 ${Object.keys(state.leagues).length} 级联赛完整积分榜、射手/助攻榜、国内杯与个人大奖！`,
              `This is your debut season (${state.season}/${String(state.season + 1).slice(-2)}). Full standings for all ${Object.keys(state.leagues).length} leagues, scoring/assist charts, domestic cups, and awards will be archived after season end.`
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-amber-300">
                {tL(
                  lang,
                  `${selectedArchive.season}/${String(selectedArchive.season + 1).slice(-2)} 赛季 · 执教战绩：${selectedArchive.leagueName} 第${selectedArchive.position}名（${selectedArchive.points}分）`,
                  `${selectedArchive.season}/${String(selectedArchive.season + 1).slice(-2)} · Manager Record: ${displayLeague(selectedArchive.leagueName, lang)} #${selectedArchive.position} (${selectedArchive.points} pts)`
                )}
              </div>
              <div className="text-slate-300">
                {tL(
                  lang,
                  `欧冠：${selectedArchive.uclWinnerName} · 欧联：${selectedArchive.uelWinnerName} · 欧协：${selectedArchive.ueclWinnerName} · 本国杯：${selectedArchive.domesticCupWinnerName}`,
                  `UCL: ${displayClubString(selectedArchive.uclWinnerName, lang)} · UEL: ${displayClubString(selectedArchive.uelWinnerName, lang)} · UECL: ${displayClubString(selectedArchive.ueclWinnerName, lang)} · Cup: ${displayClubString(selectedArchive.domesticCupWinnerName, lang)}`
                )}
              </div>
              <div className="text-slate-400">
                {tL(
                  lang,
                  `全欧射手王：${selectedArchive.topScorerName} (${selectedArchive.topScorerGoals}球)`,
                  `European Golden Boot: ${displayPlayerName({ name: selectedArchive.topScorerName }, lang)} (${selectedArchive.topScorerGoals} goals)`
                )}
              </div>
            </div>

            {archivedRows && archivedRows.length > 0 && activeLeague && (
              <div className="rounded-xl border border-slate-800 overflow-hidden bg-slate-950/60">
                <div className="px-3 py-2 border-b border-slate-800 text-[11px] font-bold text-emerald-300">
                  {tL(
                    lang,
                    `${activeLeague.name} · ${selectedArchive.season}/${String(selectedArchive.season + 1).slice(-2)} 最终排名（上方切换国家/级别可查全部 ${Object.keys(state.leagues).length} 级联赛）`,
                    `${displayLeague(activeLeague, lang)} · ${selectedArchive.season}/${String(selectedArchive.season + 1).slice(-2)} Final Standings (switch country/tier above for all ${Object.keys(state.leagues).length} leagues)`
                  )}
                </div>
                <table className="fm-table w-full text-[11px]">
                  <colgroup><col style={{width:38}}/><col/><col style={{width:66}}/><col style={{width:52}}/><col style={{width:48}}/></colgroup>
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-1.5 pl-2.5 text-left">#</th>
                      <th className="py-1.5 text-left">{tL(lang, '球队', 'Club')}</th>
                      <th className="py-1.5 text-center">{tL(lang, '胜/平/负', 'W/D/L')}</th>
                      <th className="py-1.5 text-center">{tL(lang, '净胜球', 'GD')}</th>
                      <th className="py-1.5 pr-2.5 text-right">{tL(lang, '积分', 'Pts')}</th>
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
                              {c ? displayClubName(c, false, lang) : r.clubId}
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
                  <div className="font-bold text-amber-300">{tL(lang, '当季欧洲金靴榜 Top 5', 'Top 5 Goalscorers')}</div>
                  {selectedArchive.topScorers.slice(0, 5).map((s, idx) => (
                    <div key={s.playerId} className="flex justify-between text-[11px]">
                      <span className="text-slate-200">
                        {idx + 1}. {displayPlayerName({ name: s.playerName }, lang)} ({displayClubString(s.clubShort, lang)})
                      </span>
                      <span className="font-bold text-emerald-400">{s.goals}{tL(lang, '球', ' gls')}</span>
                    </div>
                  ))}
                </div>
              )}
              {selectedArchive.topAssisters && selectedArchive.topAssisters.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-sky-300">{tL(lang, '当季助攻王榜单 Top 5', 'Top 5 Playmakers')}</div>
                  {selectedArchive.topAssisters.slice(0, 5).map((s, idx) => (
                    <div key={s.playerId} className="flex justify-between text-[11px]">
                      <span className="text-slate-200">
                        {idx + 1}. {displayPlayerName({ name: s.playerName }, lang)} ({displayClubString(s.clubShort, lang)})
                      </span>
                      <span className="font-bold text-sky-400">{s.assists}{tL(lang, '助', ' ast')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedArchive.awards && selectedArchive.awards.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5 text-xs">
                <div className="font-bold text-purple-300">{tL(lang, '当季重大个人与教练奖项归档', 'Major Individual & Manager Awards')}</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {selectedArchive.awards.map((a, idx) => (
                    <div key={idx} className="text-[11px] text-slate-300 truncate">
                      🏆 <span className="text-white font-bold">{displayAwardName(a.awardName, lang)}</span>: {displayPlayerName({ name: a.winnerName }, lang)} ({displayClubString(a.clubName, lang)})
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
      league_phase: tL(lang, `瑞士轮联赛阶段（${comp.leaguePhaseMatches}轮）`, `League Phase (${comp.leaguePhaseMatches} rounds)`),
      playoff_draw: tL(lang, '淘汰赛附加赛抽签待进行', 'Knockout Play-off Draw Pending'),
      playoffs: tL(lang, '淘汰赛附加赛（9-24名）', 'Knockout Play-offs (9th–24th)'),
      r16_draw: tL(lang, '16强抽签待进行', 'Round of 16 Draw Pending'),
      r16: tL(lang, '16强淘汰赛', 'Round of 16'),
      qf_draw: tL(lang, '1/4决赛抽签待进行', 'Quarter-Final Draw Pending'),
      qf: tL(lang, '1/4决赛', 'Quarter-Finals'),
      sf_draw: tL(lang, '半决赛抽签待进行', 'Semi-Final Draw Pending'),
      sf: tL(lang, '半决赛', 'Semi-Finals'),
      final: tL(lang, '决赛', 'Final'),
      finished: tL(lang, '本届赛事已结束', 'Competition Completed')
    };

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {(
            [
              ['ucl', tL(lang, '欧冠 (36队)', 'UCL (36)')],
              ['uel', tL(lang, '欧联 (36队)', 'UEL (36)')],
              ['uecl', tL(lang, '欧协联 (36队)', 'UECL (36)')]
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
              <LeagueBadge leagueId={euroComp} name={displayLeague({ id: euroComp, name: comp.name }, lang)} size="sm" />
              <span>{displayLeague({ id: euroComp, name: comp.name }, lang)}</span>
            </div>
            <div className="text-[11px] text-indigo-300 mt-0.5">{stageLabels[comp.stage]}</div>
          </div>
          {comp.championId && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-300 font-bold">
              🏆 {displayClubName(state.clubs[comp.championId], false, lang)}
            </span>
          )}
        </div>

        {comp.ties.length > 0 && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-white">{tL(lang, '淘汰赛上下半区对阵图', 'Knockout Bracket')}</div>
              <span className="text-[10px] text-slate-400">{tL(lang, '2024-27 欧足联对称半区赛制', '2024–27 UEFA Paired Bracket Format')}</span>
            </div>
            {(
              [
                ['upper', tL(lang, '🥈 银色上半区 (Upper Path)', '🥈 Upper Path (Silver)'), 'border-slate-500/40 bg-slate-800/35'],
                ['lower', tL(lang, '💠 蓝色下半区 (Lower Path)', '💠 Lower Path (Blue)'), 'border-sky-500/40 bg-sky-950/20'],
                ['final', tL(lang, '🏆 决赛殿堂 (Final)', '🏆 Final'), 'border-amber-500/40 bg-amber-950/20']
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
                            {displayClubName(h, false, lang)}
                          </button>
                          <span className="px-2 py-0.5 rounded bg-slate-950 text-white font-black">
                            {aggH !== null ? `${aggH} - ${aggA}` : 'VS'}
                          </span>
                          <button
                            onClick={() => onSelectClub(a.id)}
                            className={`hover:underline ${t.winnerId === a.id ? 'text-emerald-300 font-bold' : 'text-slate-200'}`}
                          >
                            {displayClubName(a, false, lang)}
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
            <span className="font-bold text-white text-xs">{tL(lang, '36强瑞士轮积分榜', '36-Team League Phase Table')}</span>
            <span>{tL(lang, '1-8直通16强 · 9-24附加赛 · 25-36出局', '1–8 R16 · 9–24 Play-offs · 25–36 Eliminated')}</span>
          </div>
          <div className="overflow-x-auto max-h-[55vh] overflow-y-auto">
            <table className="fm-table w-full text-xs">
              <colgroup><col style={{width:38}}/><col/><col style={{width:36}}/><col style={{width:62}}/><col style={{width:46}}/><col style={{width:48}}/></colgroup>
              <thead className="sticky top-0 bg-slate-950">
                <tr className="text-slate-400 border-b border-slate-800">
                  <th className="py-2 pl-3 text-left">#</th>
                  <th className="py-2 text-left">{tL(lang, '俱乐部', 'Club')}</th>
                  <th className="py-2 text-center">{tL(lang, '赛', 'P')}</th>
                  <th className="py-2 text-center">{tL(lang, '胜/平/负', 'W/D/L')}</th>
                  <th className="py-2 text-center">{tL(lang, '净胜', 'GD')}</th>
                  <th className="py-2 pr-3 text-right">{tL(lang, '积分', 'Pts')}</th>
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
                          <span className={isUser ? 'text-indigo-300 hover:underline' : 'text-slate-200 hover:text-sky-300 hover:underline'}>{displayClubName(c, false, lang)}</span>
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
          <Sparkles className="w-4 h-4 text-amber-400" /> {tL(lang, '欧足联尼翁总部 · 现场抽签仪式大厅', 'UEFA Nyon HQ · Live Draw Hall')}
        </div>
        <p className="text-xs text-slate-300">
          {tL(
            lang,
            '严格遵循真实欧战瑞士轮后上下半区落位法则（第1/2名分落不同半区、第9-16名种子队对第17-24名非种子队），支持现场逐组揭晓对阵！',
            'Follows the real UEFA Swiss-to-knockout paired bracket rules (1st & 2nd seeded into opposite halves; 9th–16th seeded vs 17th–24th unseeded). Reveal pairings live one by one!'
          )}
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
                <div className="font-bold text-sm text-white">
                  {displayLeague({ id, name: comp.name }, lang)} · {tL(lang, '淘汰赛抽签仪式', 'Knockout Draw')}
                </div>
                <div className="text-[11px] text-indigo-300 mt-0.5">
                  {tL(
                    lang,
                    `剩余待抽：${pending.seededIds.length} 对 · 进入现场仪式逐对抽取银/蓝半区对阵`,
                    `${pending.seededIds.length} ties left to draw · Open the live ceremony to pair each tie.`
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onOpenDrawModal && (
                  <button
                    onClick={() => onOpenDrawModal(id)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-lg"
                  >
                    {tL(lang, '🏆 进入现场抽签仪式', '🏆 Open Live Draw')}
                  </button>
                )}
                <button
                  onClick={() => onRunEuroDraw(id)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                >
                  {tL(lang, '全部自动抽出', 'Auto-Draw All')}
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
              {displayLeague({ id: cd.cupId, name: cd.cupName }, lang)} · {displayRoundName(cd.roundName, lang)} {tL(lang, '淘汰赛抽签', 'Draw')}
            </div>
            <div className="text-[11px] text-amber-300 mt-0.5">
              {tL(
                lang,
                `剩余待抽取球队：${cd.remainingTeams.length} 支（${cd.country} · 开战日 ${cd.matchDate}）`,
                `${cd.remainingTeams.length} teams remaining (${displayCountry(cd.country, lang)} · Matchday ${cd.matchDate})`
              )}
            </div>
          </div>
          {onOpenCupDraw && (
            <button
              onClick={() => onOpenCupDraw(cd.cupId)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-lg"
            >
              {tL(lang, '🎱 进入杯赛抽签仪式', '🎱 Open Cup Draw')}
            </button>
          )}
        </div>
      ))}
      {pendingDraws.length === 0 && pendingCupDraws.length === 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
          {tL(
            lang,
            '当前日期暂无待抽取的淘汰赛签位。各轮杯赛完赛后或1月底欧战瑞士轮收官时开启现场抽签！',
            'No draws pending right now. Live draws open after cup rounds conclude and when the UEFA League Phase ends in late January.'
          )}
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
              ['goals', tL(lang, '全欧射手王', 'Top Scorers')],
              ['assists', tL(lang, '全欧助攻王', 'Top Assists')],
              ['rating', tL(lang, '综合评分榜', 'Avg Rating')],
              ['xg', tL(lang, '预期进球 xG', 'Expected Goals')],
              ['cleansheets', tL(lang, '金手套零封', 'Clean Sheets')],
              ['clubvalue', tL(lang, '全欧身价榜', 'Club Value')]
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
            <BarChart3 className="w-4 h-4 text-emerald-400" /> {tL(lang, '全欧跨联赛综合风云榜', 'All-Europe Cross-League Leaders')}
          </div>
          {globalLeaderTab === 'clubvalue' ? (
            <PlayerTable
              className="fm-ptable-clubvalue"
              columns={[
                { key: 'rank', label: '#', align: 'right' },
                { key: 'name', label: tL(lang, '俱乐部', 'Club') },
                { key: 'value', label: tL(lang, '总身价', 'Total Value'), align: 'right' }
              ]}
            >
              {clubValues.map((item, idx) => (
                <tr key={item.club.id} onClick={() => onSelectClub(item.club.id)} className="fm-pt-row">
                  <td className="fm-col-rank fm-num text-slate-400 font-bold">{idx + 1}</td>
                  <td className="fm-col-name fm-pt-name" title={displayClubName(item.club, false, lang)}>
                    <span className="fm-pt-name-inner"><ClubBadge club={item.club} size="xs" /><span className="fm-pt-name-text">{displayClubName(item.club, false, lang)}</span></span>
                  </td>
                  <td className="fm-col-value fm-num font-black text-emerald-400">{formatMoney(item.totalValue)}</td>
                </tr>
              ))}
            </PlayerTable>
          ) : list.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              {tL(lang, '推进比赛日后自动汇总全欧数据', 'Advance matchdays to compile Europe-wide stats.')}
            </div>
          ) : (
            <PlayerTable
              className="fm-ptable-leaders"
              columns={[
                { key: 'rank', label: '#', align: 'right' },
                { key: 'name', label: tL(lang, '球员', 'Player') },
                { key: 'club', label: tL(lang, '球队', 'Club') },
                { key: 'apps', label: tL(lang, '出场', 'Apps'), align: 'right' },
                { key: 'metric', label: globalLeaderTab === 'goals' ? tL(lang, '进球', 'Goals') : globalLeaderTab === 'assists' ? tL(lang, '助攻', 'Assists') : globalLeaderTab === 'rating' ? tL(lang, '均分', 'Avg') : globalLeaderTab === 'xg' ? 'xG' : tL(lang, '零封', 'Clean Sheets'), align: 'right' }
              ]}
            >
              {list.map((p, idx) => {
                const pc = p.clubId ? state.clubs[p.clubId] : null;
                return (
                  <tr key={p.id} onClick={() => onSelectPlayer(p)} className="fm-pt-row">
                    <td className="fm-col-rank fm-num text-slate-400 font-bold">{idx + 1}</td>
                    <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
                      <span className="fm-pt-name-inner"><span className="fm-pt-avatar"><PlayerAvatar avatar={p.avatar} primaryColor={pc?.primaryColor} secondaryColor={pc?.secondaryColor} size="sm" playerKey={p.englishName ?? p.name} playerId={p.id} /></span><span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span></span>
                    </td>
                    <td className="fm-col-club">{displayClubName(pc, false, lang)}</td>
                    <td className="fm-col-apps fm-num">{p.seasonStats.appearances}</td>
                    <td className="fm-col-metric fm-num font-black text-emerald-400">
                      {globalLeaderTab === 'goals' ? p.seasonStats.goals : globalLeaderTab === 'assists' ? p.seasonStats.assists : globalLeaderTab === 'rating' ? getAvgRating(p) : globalLeaderTab === 'xg' ? p.seasonStats.xgSum.toFixed(2) : p.seasonStats.cleanSheets}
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
      <div className="fm-subnav grid grid-cols-5 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
        {(
          [
            ['leagues', tL(lang, '联赛', 'Leagues')],
            ['europe', tL(lang, '欧冠/欧联', 'Europe')],
            ['draw', `${tL(lang, '抽签', 'Draws')}${totalDrawBadges > 0 ? `(${totalDrawBadges})` : ''}`],
            ['cup', tL(lang, '杯赛/日程', 'Cups')],
            ['leaders', tL(lang, '全欧榜', 'Leaders')]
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
          {/* League Switcher: collapsible drawer on portrait phones, horizontal bar on landscape/desktop */}
          {(() => {
            const visibleCountries = SHORT_COUNTRIES.filter((item) => selectedTier === 1 || Boolean(item.t2));
            const currentItem = visibleCountries.find((i) => i.country === selectedCountry) ?? visibleCountries[0];
            const currentLeague = currentItem
              ? LEAGUE_CONFIGS.find((l) => l.country === currentItem.country && l.tier === selectedTier)
              : undefined;
            const currentLabel = currentItem
              ? selectedTier === 1
                ? tL(lang, currentItem.t1, currentItem.t1En)
                : tL(lang, currentItem.t2, currentItem.t2En)
              : '';
            const toggleTier = () => {
              const nextTier: 1 | 2 = selectedTier === 1 ? 2 : 1;
              setSelectedTier(nextTier);
              setSelectedRound(null);
              if (nextTier === 2) {
                const hasT2 = SHORT_COUNTRIES.find((i) => i.country === selectedCountry && Boolean(i.t2));
                if (!hasT2) setSelectedCountry('英格兰');
              }
            };
            return (
              <>
                {/* Portrait (< 700px): compact collapsible picker */}
                <div className="fm-league-picker-mobile space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLeaguePickerOpen((v) => !v)}
                      aria-expanded={leaguePickerOpen}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-white flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <LeagueBadge leagueId={currentLeague?.id} size="xs" />
                        <span className="truncate">{currentLabel}</span>
                        <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                          {selectedTier === 1 ? tL(lang, '顶级', 'Tier 1') : tL(lang, '二级', 'Tier 2')}
                        </span>
                      </span>
                      <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400">
                        {leaguePickerOpen ? tL(lang, '收起', 'Hide') : tL(lang, '切换', 'Switch')}
                        {leaguePickerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleTier}
                      className="px-2.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 shrink-0"
                    >
                      {selectedTier === 1 ? tL(lang, '切二级', 'Tier 2') : tL(lang, '切顶级', 'Tier 1')}
                    </button>
                  </div>
                  {leaguePickerOpen && (
                    <div className="grid grid-cols-3 gap-1.5 bg-slate-900/90 border border-slate-800 rounded-xl p-2">
                      {visibleCountries.map((item) => {
                        const active = selectedCountry === item.country;
                        const matchedLeague = LEAGUE_CONFIGS.find(
                          (l) => l.country === item.country && l.tier === selectedTier
                        );
                        return (
                          <button
                            key={item.country}
                            type="button"
                            onClick={() => {
                              setSelectedCountry(item.country);
                              setSelectedRound(null);
                              setLeaguePickerOpen(false);
                            }}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition flex items-center justify-center gap-1 min-w-0 ${
                              active
                                ? 'bg-emerald-600 border-emerald-400 text-white shadow'
                                : 'bg-slate-950/70 border-slate-800 text-slate-300'
                            }`}
                          >
                            <LeagueBadge leagueId={matchedLeague?.id} size="xs" />
                            <span className="truncate">
                              {selectedTier === 1 ? tL(lang, item.t1, item.t1En) : tL(lang, item.t2, item.t2En)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Landscape / Desktop (>= 700px): always-visible horizontal bar */}
                <div className="fm-league-picker-wide items-center justify-between gap-2">
                  <div className="flex gap-1.5 overflow-x-auto pb-1 flex-1">
                    {visibleCountries.map((item) => {
                      const active = selectedCountry === item.country;
                      const matchedLeague = LEAGUE_CONFIGS.find(
                        (l) => l.country === item.country && l.tier === selectedTier
                      );
                      return (
                        <button
                          key={item.country}
                          type="button"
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
                          <span>{selectedTier === 1 ? tL(lang, item.t1, item.t1En) : tL(lang, item.t2, item.t2En)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={toggleTier}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 shrink-0"
                  >
                    {selectedTier === 1 ? tL(lang, '切二级', 'Tier 2') : tL(lang, '切顶级', 'Tier 1')}
                  </button>
                </div>
              </>
            );
          })()}

          {/* Exact懂球帝 5-View Strip: 积分 | 球员榜 | 球队榜 | 赛程 | 历史 */}
          <div className="grid grid-cols-5 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            {(
              [
                ['table', tL(lang, '积分', 'Table')],
                ['playerStats', tL(lang, '球员榜', 'Players')],
                ['teamStats', tL(lang, '球队榜', 'Teams')],
                ['fixtures', tL(lang, '赛程', 'Fixtures')],
                ['history', tL(lang, '历史', 'History')]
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
          {(() => {
            const curCfg = LEAGUE_CONFIGS.find((l) => l.country === selectedCupCountry && l.tier === 1);
            const curDraw = curCfg ? state.domesticCupDraws?.[curCfg.cupId] : undefined;
            const curHasDraw = Boolean(curDraw && isCupDrawBannerVisible(curDraw, state.currentDate, state.season));
            const curLabel = curCfg ? displayLeague({ id: curCfg.cupId, name: curCfg.cupName }, lang) : displayCountry(selectedCupCountry, lang);
            return (
              <>
                <div className="fm-league-picker-mobile space-y-2">
                  <button
                    type="button"
                    onClick={() => setCupPickerOpen((v) => !v)}
                    aria-expanded={cupPickerOpen}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-white flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{curLabel}{curHasDraw ? ' ●' : ''}</span>
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400">
                      {cupPickerOpen ? tL(lang, '收起', 'Hide') : tL(lang, '切换杯赛', 'Switch')}
                      {cupPickerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                  {cupPickerOpen && (
                    <div className="grid grid-cols-3 gap-1.5 bg-slate-900/90 border border-slate-800 rounded-xl p-2">
                      {SHORT_COUNTRIES.map((item) => {
                        const cfg = LEAGUE_CONFIGS.find((l) => l.country === item.country && l.tier === 1);
                        const act = selectedCupCountry === item.country;
                        const cfgDraw = cfg ? state.domesticCupDraws?.[cfg.cupId] : undefined;
                        const hasDraw = Boolean(cfgDraw && isCupDrawBannerVisible(cfgDraw, state.currentDate, state.season));
                        const cupLabel = cfg ? displayLeague({ id: cfg.cupId, name: cfg.cupName }, lang) : displayCountry(item.country, lang);
                        return (
                          <button
                            key={item.country}
                            type="button"
                            onClick={() => {
                              setSelectedCupCountry(item.country);
                              setCupPickerOpen(false);
                            }}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border truncate ${
                              act
                                ? 'bg-amber-500 border-amber-400 text-slate-950'
                                : 'bg-slate-950/70 border-slate-800 text-slate-300'
                            }`}
                          >
                            {cupLabel}{hasDraw ? ' ●' : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="fm-league-picker-wide gap-1.5 overflow-x-auto pb-1">
                  {SHORT_COUNTRIES.map((item) => {
                    const cfg = LEAGUE_CONFIGS.find((l) => l.country === item.country && l.tier === 1);
                    const act = selectedCupCountry === item.country;
                    const cfgDraw = cfg ? state.domesticCupDraws?.[cfg.cupId] : undefined;
                    const hasDraw = Boolean(cfgDraw && isCupDrawBannerVisible(cfgDraw, state.currentDate, state.season));
                    const cupLabel = cfg ? displayLeague({ id: cfg.cupId, name: cfg.cupName }, lang) : displayCountry(item.country, lang);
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
                        {cupLabel}{hasDraw ? ' ●' : ''}
                      </button>
                    );
                  })}
                </div>
              </>
            );
          })()}

          {activeCupDraw && isCupDrawBannerVisible(activeCupDraw, state.currentDate, state.season) && onOpenCupDraw && (
            <button
              onClick={() => onOpenCupDraw(activeCupDraw.cupId)}
              className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-400/60 flex items-center justify-between text-left"
            >
              <div>
                <div className="text-xs font-black text-amber-300">
                  {tL(
                    lang,
                    `🎱 ${activeCupDraw.cupName} · ${activeCupDraw.roundName} 现场抽签等待主持！`,
                    `🎱 ${displayLeague({ id: activeCupDraw.cupId, name: activeCupDraw.cupName }, lang)} · ${displayRoundName(activeCupDraw.roundName, lang)} Live Draw Ready!`
                  )}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {tL(
                    lang,
                    `剩余 ${activeCupDraw.remainingTeams.length} 支晋级队待配对 · 支持逐队/逐组抽取与上下半区签表`,
                    `${activeCupDraw.remainingTeams.length} teams awaiting draw · Reveal live tie by tie.`
                  )}
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black shrink-0">
                {tL(lang, '立即抽签', 'Start Draw')}
              </span>
            </button>
          )}

          {activeCupDraw && !activeCupDraw.completed && !isCupDrawBannerVisible(activeCupDraw, state.currentDate, state.season) && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 text-[11px] text-slate-400">
              {tL(
                lang,
                `🎱 ${activeCupDraw.cupName} ${activeCupDraw.roundName} 抽签将于 ${cupDrawDate(activeCupDraw, state.season)} 进行，比赛日 ${activeCupDraw.matchDate}（按真实赛历，抽签前无对阵）`,
                `🎱 ${displayLeague({ id: activeCupDraw.cupId, name: activeCupDraw.cupName }, lang)} ${displayRoundName(activeCupDraw.roundName, lang)} draw takes place on ${cupDrawDate(activeCupDraw, state.season)}; ties are played on ${activeCupDraw.matchDate}.`
              )}
            </div>
          )}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" /> {displayLeague({ id: selectedCupCfg.cupId, name: selectedCupCfg.cupName }, lang)} {tL(lang, '淘汰赛', 'Ties')}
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
                      <span className={h.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{displayClubName(h, false, lang)}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 text-white font-black">
                        {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                      </span>
                      <span className={a.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{displayClubName(a, false, lang)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-emerald-400" /> {tL(lang, '本队全赛季赛程', 'Club Season Schedule')}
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
                      <div className="text-[10px] text-slate-500 truncate">{displayLeague({ id: f.competitionId, name: f.competitionName }, lang)}</div>
                    </div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className={h.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{displayClubName(h, true, lang)}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 text-white font-black">
                        {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                      </span>
                      <span className={a.id === userClub.id ? 'text-emerald-300' : 'text-slate-200'}>{displayClubName(a, true, lang)}</span>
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
              {displayLeague({ id: inspectFixture.competitionId, name: inspectFixture.competitionName }, lang)} · {inspectFixture.date}
            </div>
            <button
              onClick={() => setInspectFixture(null)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:text-white border border-white/10"
              aria-label={tL(lang, '关闭赛报', 'Close match report')}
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
