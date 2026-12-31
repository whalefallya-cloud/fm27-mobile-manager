import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Binoculars,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  EyeOff,
  Globe,
  Handshake,
  Hourglass,
  Inbox,
  Search,
  Sparkles,
  Star,
  UserPlus,
  X
} from 'lucide-react';
import type {
  GameState,
  Player,
  Position,
  ScoutDiscoveryProfile,
  ScoutDiscoveryRegion,
  TransferOffer
} from '../types/game';
import {
  caColorClass,
  formatCALabel,
  formatMoney,
  formatWage,
  getCADisplay,
  getPADisplay,
  positionColor,
  positionLabel,
  shouldHideCA,
  shouldHidePA
} from '../engine/utils';
import { areArchRivals, computeAgentCommissionFee } from '../engine/rivalryAndAgentEngine';
import {
  createScoutDiscoveryTask,
  SCOUT_PROFILE_LABELS,
  SCOUT_REGION_LABELS
} from '../engine/scoutingEngine';
import {
  loadUserPreferences,
  updateUserPreferences,
  type CAPAVisibilityMode
} from '../utils/userPreferences';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayerTable, type PlayerColumn } from './PlayerTable';
import { TransferNegotiationModal } from './TransferNegotiationModal';
import { useLang, tL, displayClubName, displayPlayerName, displayClubString, type LanguageCode } from '../i18n';
import { displayLeague, POSITION_EN } from '../i18n/gameLabels';

const SCOUT_REGION_EN: Record<ScoutDiscoveryRegion, string> = {
  ALL: 'All Europe',
  ENG: 'England (EPL / Champ.)',
  ESP: 'Spain (La Liga / Seg.)',
  ITA: 'Italy (Serie A / B)',
  GER: 'Germany (Bundesliga / 2.)',
  FRA: 'France (Ligue 1 / 2)',
  NED_POR: 'Netherlands & Portugal',
  OTHER_EURO: 'Emerging Euro Leagues'
};

const SCOUT_PROFILE_EN: Record<ScoutDiscoveryProfile, string> = {
  all: 'Balanced Search',
  prime: 'Ready-Made Core (22–29y)',
  wonderkid: 'Wonderkids (≤22y)',
  bargain: 'Value / Expiring Contracts',
  loan: 'Loan Targets'
};

function getVerbalGradeEn(ca: number): string {
  if (ca >= 180) return 'World Class';
  if (ca >= 165) return 'European Elite';
  if (ca >= 150) return 'Top Starter';
  if (ca >= 135) return 'Top-5 League';
  if (ca >= 120) return 'Squad Rotation';
  if (ca >= 100) return 'Backup Depth';
  return 'Youth / Reserve';
}

function displayCAInline(ca: number, lang: LanguageCode, hideCA: boolean): string {
  if (!hideCA) return `CA ${ca}`;
  return lang === 'en' ? getVerbalGradeEn(ca) : formatCALabel(ca, { compact: true });
}

function displayCAShort(
  caDisp: ReturnType<typeof getCADisplay>,
  playerCa: number,
  hideCA: boolean,
  lang: LanguageCode
): string {
  if (lang !== 'en') {
    if (hideCA) return caDisp.unlockedExact ? formatCALabel(playerCa, { compact: true }) : caDisp.shortLabel;
    return caDisp.shortLabel;
  }
  if (!caDisp.unlockedExact) return caDisp.range ? `${caDisp.range[0]}-${caDisp.range[1]}` : 'Unscouted';
  return hideCA ? getVerbalGradeEn(playerCa) : `${caDisp.exact ?? playerCa}`;
}

function displayPALabel(paInfo: ReturnType<typeof getPADisplay>, lang: LanguageCode): string {
  if (lang !== 'en') return paInfo.label;
  if (paInfo.label === 'PA 已隐藏') return 'Hidden';
  if (paInfo.label === '未探明') return 'Unscouted';
  return paInfo.label;
}

interface TransfersTabProps {
  state: GameState;
  deepLinkRoute?: { subTab?: string; nonce: number } | null;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectPlayer: (player: Player) => void;
  onSelectClub: (clubId: string) => void;
  onScout: (playerId: string) => void;
  onRespondOffer: (offerId: string, accept: boolean, kind: 'transfer' | 'loan') => void;
  onCommitState: (
    mutator: (draft: GameState) => { ok?: boolean; message?: string } | void,
    toastMsg: string
  ) => void;
  onDecideDeadlineDay?: (participate: boolean) => void;
  onAdvanceDeadlineHour?: () => void;
  onToggleShortlist?: (playerId: string) => void;
  onComparePlayer?: (player: Player) => void;
  onPreferencesChange?: () => void;
}

export const TransfersTab: React.FC<TransfersTabProps> = ({
  state,
  deepLinkRoute,
  controlledSubTab,
  onSubTabChange,
  onSelectPlayer,
  onSelectClub,
  onScout,
  onRespondOffer,
  onCommitState,
  onDecideDeadlineDay,
  onAdvanceDeadlineHour,
  onToggleShortlist,
  onComparePlayer,
  onPreferencesChange
}) => {
  const lang = useLang();
  const [subTabState, setSubTabState] = useState<'market' | 'shortlist' | 'agent' | 'free' | 'scouting' | 'offers' | 'chronicle'>('market');
  const subTab = (controlledSubTab as typeof subTabState | undefined) ?? subTabState;
  const setSubTab = (v: typeof subTabState) => { setSubTabState(v); onSubTabChange?.(v); };
  const [chronicleLeagueFilter, setChronicleLeagueFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [caPaMode, setCaPaMode] = useState<CAPAVisibilityMode>(() => loadUserPreferences().caPaVisibility ?? 'show');

  useEffect(() => {
    if (!deepLinkRoute?.subTab) return;
    const t = deepLinkRoute.subTab;
    if (
      t === 'market' ||
      t === 'shortlist' ||
      t === 'agent' ||
      t === 'free' ||
      t === 'scouting' ||
      t === 'offers' ||
      t === 'chronicle'
    ) {
      setSubTab(t);
    }
  }, [deepLinkRoute]);
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'listed' | 'expiring' | 'u22' | 'scouted' | 'unscouted'
  >('ALL');
  const [ageBandFilter, setAgeBandFilter] = useState<'ALL' | 'u21' | 'prime' | 'peak' | 'vet'>('ALL');
  const [maxValueFilter, setMaxValueFilter] = useState<number>(0);
  const [sortKey, setSortKey] = useState<'value' | 'ca' | 'goals' | 'assists' | 'rating' | 'wage' | 'age'>('value');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const handleSort = (key: string) => {
    const k = key as typeof sortKey;
    if (k === sortKey) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else { setSortKey(k); setSortDir(k === 'age' ? 'asc' : 'desc'); }
  };
  const [scoutSort, setScoutSort] = useState<'priority' | 'ca' | 'value' | 'age'>('priority');
  const [scoutSortDir, setScoutSortDir] = useState<'asc' | 'desc'>('desc');
  const handleScoutSort = (key: string) => {
    const k = key as typeof scoutSort;
    if (k === scoutSort) setScoutSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else { setScoutSort(k); setScoutSortDir(k === 'age' ? 'asc' : 'desc'); }
  };
  const [negotiatingOffer, setNegotiatingOffer] = useState<TransferOffer | null>(null);
  const [negotiatingPlayerId, setNegotiatingPlayerId] = useState<string | null>(null);

  // Scout Discovery launcher form state
  const [discRegion, setDiscRegion] = useState<ScoutDiscoveryRegion>('ALL');
  const [discPosition, setDiscPosition] = useState<'ALL' | Position>('ALL');
  const [discProfile, setDiscProfile] = useState<ScoutDiscoveryProfile>('wonderkid');
  const [discBudget, setDiscBudget] = useState<number>(30_000_000);
  const [reportGradeFilter, setReportGradeFilter] = useState<'ALL' | 'TOP'>('ALL');
  const [expandedReportIds, setExpandedReportIds] = useState<Set<string>>(() => new Set());
  const toggleReportExpand = (id: string) => {
    setExpandedReportIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const userClub = state.clubs[state.userClubId];
  const pendingOffers = state.transferOffers.filter(
    (o) => o.isIncomingToUser && (o.status === 'pending' || o.status === 'countered')
  );
  const activePendingDeals = (state.pendingTransfers ?? []).filter(
    (d) => d.stage !== 'completed' && d.stage !== 'collapsed'
  );

  const sortPlayers = (list: Player[]) => {
    const ratingOf = (p: Player) =>
      p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 0;
    return [...list].sort((a, b) => {
      const dir = sortDir === 'desc' ? 1 : -1;
      switch (sortKey) {
        case 'ca':
          return dir * (getCADisplay(b, false).sortEstimate - getCADisplay(a, false).sortEstimate);
        case 'goals':
          return dir * (b.seasonStats.goals - a.seasonStats.goals);
        case 'assists':
          return dir * (b.seasonStats.assists - a.seasonStats.assists);
        case 'rating':
          return dir * (ratingOf(b) - ratingOf(a));
        case 'wage':
          return dir * (b.wage - a.wage);
        case 'age':
          return sortDir === 'asc' ? a.age - b.age : b.age - a.age;
        default:
          return dir * (b.marketValue - a.marketValue);
      }
    });
  };

  const matchesAdvancedFilters = (p: Player, isFreeList: boolean) => {
    if (posFilter !== 'ALL' && p.position !== posFilter) return false;
    if (!isFreeList && leagueFilter !== 'ALL') {
      const club = p.clubId ? state.clubs[p.clubId] : null;
      if (!club || club.leagueId !== leagueFilter) return false;
    }
    if (statusFilter === 'listed' && !p.transferListed) return false;
    if (statusFilter === 'expiring' && p.contractEndSeason > state.season + 1) return false;
    if (statusFilter === 'u22' && p.age > 22) return false;
    if (statusFilter === 'scouted' && p.scoutProgress < 100) return false;
    if (statusFilter === 'unscouted' && p.scoutProgress >= 100) return false;
    if (ageBandFilter === 'u21' && p.age > 21) return false;
    if (ageBandFilter === 'prime' && (p.age < 22 || p.age > 25)) return false;
    if (ageBandFilter === 'peak' && (p.age < 26 || p.age > 29)) return false;
    if (ageBandFilter === 'vet' && p.age < 30) return false;
    if (!isFreeList && maxValueFilter > 0 && p.marketValue > maxValueFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const clubName = p.clubId ? (state.clubs[p.clubId]?.name ?? '').toLowerCase() : '';
      if (
        !p.name.toLowerCase().includes(q) &&
        !(p.englishName ?? '').toLowerCase().includes(q) &&
        !clubName.includes(q)
      ) {
        return false;
      }
    }
    return true;
  };

  const marketPlayers = useMemo(() => {
    const filtered = Object.values(state.players).filter((p) => {
      if (p.clubId === null || p.clubId === state.userClubId || p.isYouth) return false;
      return matchesAdvancedFilters(p, false);
    });
    return sortPlayers(filtered).slice(0, 90);
  }, [
    state.players,
    state.clubs,
    state.userClubId,
    state.season,
    posFilter,
    leagueFilter,
    statusFilter,
    ageBandFilter,
    maxValueFilter,
    query,
    sortKey,
    sortDir
  ]);

  const freeAgents = useMemo(() => {
    const filtered = Object.values(state.players).filter((p) => {
      if (p.clubId !== null) return false;
      return matchesAdvancedFilters(p, true);
    });
    return sortPlayers(filtered);
  }, [
    state.players,
    state.season,
    posFilter,
    statusFilter,
    ageBandFilter,
    query,
    sortKey,
    sortDir
  ]);

  const scoutQueue = state.scoutAssignments
    .map((s) => ({ job: s, player: state.players[s.playerId] }))
    .filter((x) => Boolean(x.player));
  const activeDiscoveryTasks = (state.scoutDiscoveryTasks ?? []).filter((t) => t.status === 'active');
  const sortedScoutReports = useMemo(() => {
    const reports = [...(state.scoutReports ?? [])].filter(
      (r) => state.players[r.playerId] && state.players[r.playerId].clubId !== state.userClubId
    );
    const filtered =
      reportGradeFilter === 'TOP'
        ? reports.filter((r) => r.grade === 'S' || r.grade === 'A')
        : reports;
    const dir = scoutSortDir === 'desc' ? 1 : -1;
    return filtered.sort((a, b) => {
      const pa = state.players[a.playerId]; const pb = state.players[b.playerId];
      switch (scoutSort) {
        case 'ca': return dir * (getCADisplay(pb, false).sortEstimate - getCADisplay(pa, false).sortEstimate);
        case 'value': return dir * (pb.marketValue - pa.marketValue);
        case 'age': return scoutSortDir === 'asc' ? pa.age - pb.age : pb.age - pa.age;
        default: return dir * (b.priorityScore - a.priorityScore);
      }
    });
  }, [state.scoutReports, state.players, state.userClubId, reportGradeFilter, scoutSort, scoutSortDir]);

  const shortlistSet = new Set(state.shortlistedPlayerIds ?? []);
  const shortlistPlayers = useMemo(
    () =>
      sortPlayers(
        (state.shortlistedPlayerIds ?? [])
          .map((id) => state.players[id])
          .filter((p): p is Player => Boolean(p))
      ),
    [state.shortlistedPlayerIds, state.players, sortKey, sortDir]
  );

  const agentPitches = useMemo(
    () =>
      sortPlayers((state.agentPitches ?? []).map((x) => state.players[x.playerId]).filter(Boolean) as Player[])
        .map((pl) => (state.agentPitches ?? []).find((x) => x.playerId === pl.id)!)
        .filter(Boolean)
        .map((pitch) => ({ pitch, player: state.players[pitch.playerId] }))
        .filter((x) => Boolean(x.player && x.player.clubId !== state.userClubId)) as typeof agentPitchesRaw,
    [state.agentPitches, state.players, state.userClubId, sortKey, sortDir]
  );
  const agentPitchesRaw = useMemo(
    () =>
      (state.agentPitches ?? [])
        .map((pitch) => ({ pitch, player: state.players[pitch.playerId] }))
        .filter((x): x is { pitch: NonNullable<GameState['agentPitches']>[number]; player: Player } =>
          Boolean(x.player && x.player.clubId !== state.userClubId)
        ),
    [state.agentPitches, state.players, state.userClubId]
  );

  const hideCA = shouldHideCA();
  const hidePA = shouldHidePA();

  const cycleCaPaMode = () => {
    const order: CAPAVisibilityMode[] = ['show', 'hide_pa', 'hide_all'];
    const next = order[(order.indexOf(caPaMode) + 1) % order.length];
    updateUserPreferences({ caPaVisibility: next });
    setCaPaMode(next);
    onPreferencesChange?.();
  };


  const marketColumns: PlayerColumn[] = [
    { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
    { key: 'name', label: tL(lang, '姓名', 'Name') },
    { key: 'club', label: tL(lang, '俱乐部', 'Club') },
    { key: 'age', label: tL(lang, '年龄', 'Age'), align: 'right', sortKey: 'age' },
    { key: 'wage', label: tL(lang, '周薪', 'Wage'), align: 'right', sortKey: 'wage' },
    { key: 'contract', label: tL(lang, '合同', 'Contract'), align: 'center' },
    { key: 'apps', label: tL(lang, '出场', 'Apps'), align: 'right' },
    { key: 'goals', label: tL(lang, '进球', 'Goals'), align: 'right', sortKey: 'goals' },
    { key: 'assists', label: tL(lang, '助攻', 'Ast'), align: 'right', sortKey: 'assists' },
    { key: 'rating', label: tL(lang, '均分', 'Avg'), align: 'right', sortKey: 'rating' },
    { key: 'value', label: tL(lang, '身价', 'Value'), align: 'right', sortKey: 'value' },
    { key: 'ca', label: 'CA', align: 'right', sortKey: 'ca' },
    { key: 'pa', label: 'PA', align: 'right' },
    { key: 'actions', label: tL(lang, '操作', 'Actions'), align: 'right' }
  ];
  const renderMarketTable = (rows: React.ReactNode) => (
    <PlayerTable className="fm-ptable-market" columns={marketColumns} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}>
      {rows}
    </PlayerTable>
  );

  const renderPlayerRow = (p: Player, isFree = false) => {
    const scouted = p.scoutProgress >= 100;
    const isScouting = state.scoutAssignments.some((s) => s.playerId === p.id);
    const club = p.clubId ? state.clubs[p.clubId] : null;
    const paInfo = getPADisplay(p, userClub.facilities.scoutingLevel, false);
    const caDisp = getCADisplay(p, false);
    const isRival = p.clubId ? areArchRivals(state.clubs, userClub.id, p.clubId) : false;
    const inShortlist = shortlistSet.has(p.id);
    const yearsLeft = Math.max(0, p.contractEndSeason - state.season);
    return (
      <tr key={p.id} onClick={() => onSelectPlayer(p)} className="fm-pt-row">
        <td className="fm-col-pos fm-pt-badge">
          <span className={`text-[10px] font-bold px-1 rounded border ${positionColor(p.position)}`}>
            {lang === 'en' ? POSITION_EN[p.position] : positionLabel(p.position)}
          </span>
        </td>
        <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
          <span className="fm-pt-name-inner">
            <span className="fm-pt-avatar"><PlayerAvatar avatar={p.avatar} primaryColor={club?.primaryColor} secondaryColor={club?.secondaryColor} size="sm" /></span>
            <span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span>
            {p.transferListed && <span className="fm-pt-flag text-emerald-300">{tL(lang, '挂牌', 'Listed')}</span>}
            {isRival && <span className="fm-pt-flag text-rose-300">{tL(lang, '死敌', 'Rival')}</span>}
          </span>
        </td>
        <td className="fm-col-club" title={club ? displayClubName(club, false, lang) : tL(lang, '自由身', 'Free Agent')}>
          {club ? (
            <button onClick={(e) => { e.stopPropagation(); onSelectClub(club.id); }} className="text-sky-400 hover:underline font-semibold truncate max-w-full">
              {displayClubName(club, true, lang)}
            </button>
          ) : (
            <span className="text-slate-400">{tL(lang, '自由身', 'Free Agent')}</span>
          )}
        </td>
        <td className="fm-col-age fm-num">{p.age}</td>
        <td className="fm-col-wage fm-num text-amber-300">{formatWage(p.wage).replace('/周', '').replace('/w', '')}</td>
        <td className="fm-col-contract fm-pt-badge">
          <span className={`text-[10px] font-bold px-1 rounded border ${yearsLeft <= 1 ? 'bg-rose-500/15 text-rose-300 border-rose-500/35' : 'bg-slate-800 text-slate-300 border-slate-700'}`}>
            {p.contractEndSeason}·{tL(lang, `${yearsLeft}年`, `${yearsLeft}y`)}
          </span>
        </td>
        <td className="fm-col-apps fm-num">{p.seasonStats.appearances}</td>
        <td className="fm-col-goals fm-num">{p.seasonStats.goals}</td>
        <td className="fm-col-assists fm-num">{p.seasonStats.assists}</td>
        <td className="fm-col-rating fm-num">{p.seasonStats.ratingCount > 0 ? (p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2) : '-'}</td>
        <td className="fm-col-value fm-num font-bold text-emerald-400">{isFree ? tL(lang, '免签', 'Free') : formatMoney(p.marketValue)}</td>
        <td className={`fm-col-ca fm-num font-black ${caDisp.unlockedExact ? caColorClass(p.ca) : 'text-slate-300'}`} title={displayCAInline(p.ca, lang, hideCA)}>
          {displayCAShort(caDisp, p.ca, hideCA, lang)}
        </td>
        <td className="fm-col-pa fm-num text-sky-400" title={!scouted && p.scoutProgress > 0 ? `${p.scoutProgress}%` : undefined}>
          {hidePA ? '-' : displayPALabel(paInfo, lang)}
        </td>
        <td className="fm-col-actions fm-pt-actions" onClick={(e) => e.stopPropagation()}>
          <div>
            {onToggleShortlist && (
              <button onClick={() => onToggleShortlist(p.id)} className={`border ${inShortlist ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'bg-slate-800 border-slate-700 text-slate-400'}`} aria-label={tL(lang, '加入转会关注', 'Toggle shortlist')} title={tL(lang, '加入/移出转会关注列表', 'Add or remove from shortlist')}>
                <Star className={`w-3.5 h-3.5 ${inShortlist ? 'fill-amber-400' : ''}`} />
              </button>
            )}
            {onComparePlayer && (
              <button onClick={() => onComparePlayer(p)} className="fm-pt-compare bg-sky-600/20 border border-sky-500/40 text-sky-300 font-bold" title={tL(lang, '双人对比', 'Compare players')}>
                <ArrowLeftRight className="w-3 h-3 inline" /><span className="fm-pt-action-label"> {tL(lang, '对比', 'Compare')}</span>
              </button>
            )}
            {!scouted && (
              <button disabled={isScouting} onClick={() => onScout(p.id)} className={`font-bold ${isScouting ? 'bg-slate-800 text-slate-400' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                <Binoculars className="w-3 h-3 inline" /><span className="fm-pt-action-label"> {isScouting ? tL(lang, '考察中', 'Scouting') : tL(lang, '考察', 'Scout')}</span>
              </button>
            )}
            {!isRival && (
              <button onClick={() => setNegotiatingPlayerId(p.id)} className="bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 font-bold">
                {isFree ? tL(lang, '免签', 'Sign') : tL(lang, '报价', 'Bid')}
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="fm-transfers space-y-4">
      <div className="fm-transfer-budget bg-slate-900/90 border border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-2 text-xs">
        <div>
          <div className="text-slate-400">{tL(lang, '可用转会预算', 'Transfer Budget')}</div>
          <div className="text-base font-black text-emerald-400">
            {formatMoney(userClub.transferBudget)}
          </div>
          <div className="text-[10px] text-slate-400">
            {tL(
              lang,
              `账户现金：${formatMoney(userClub.balance)} · 售出留成 ${userClub.budgetPools?.transferSharePct ?? 75}%`,
              `Cash: ${formatMoney(userClub.balance)} · Sales retained ${userClub.budgetPools?.transferSharePct ?? 75}%`
            )}
          </div>
        </div>
        <button
          onClick={cycleCaPaMode}
          className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1 shrink-0"
          title={tL(lang, '快速切换 CA / PA 隐藏模式', 'Cycle CA/PA visibility mode')}
        >
          <EyeOff className="w-3.5 h-3.5 text-amber-400" />
          {caPaMode === 'show'
            ? tL(lang, 'CA/PA 正常', 'CA/PA Shown')
            : caPaMode === 'hide_pa'
              ? tL(lang, '已隐藏 PA', 'PA Hidden')
              : tL(lang, '全隐 CA/PA', 'CA/PA Hidden')}
        </button>
        <div className="text-right">
          <div
            className={`font-bold ${
              state.transferWindowOpen ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {state.transferWindowOpen ? tL(lang, '转会窗口开启中', 'Window Open') : tL(lang, '转会窗口已关闭', 'Window Closed')}
          </div>
          <div className="text-[11px] text-slate-400">
            {tL(
              lang,
              `夏窗 7-9/2 · 冬窗 1-2/2（球探 Lv.${userClub.facilities.scoutingLevel}）`,
              `Summer Jul–Sep 2 · Winter Jan–Feb 2 (Scouting Lv.${userClub.facilities.scoutingLevel})`
            )}
          </div>
        </div>
      </div>

      {/* Transfer Deadline Day Live Lounge */}
      {state.deadlineDay && (
        <div className="bg-gradient-to-br from-rose-950/60 via-slate-900 to-amber-950/40 border border-rose-500/45 rounded-2xl p-3.5 space-y-3">
          {state.deadlineDay.promptPending ? (
            <>
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                {tL(
                  lang,
                  `${state.deadlineDay.windowLabel} 已经到来！是否亲自加入压哨按小时推进谈判？`,
                  `${state.deadlineDay.windowLabel} has arrived! Enter the live hourly lounge?`
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onDecideDeadlineDay?.(true)}
                  className="py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
                >
                  {tL(lang, '进入截止日大厅 (09:00起按小时)', 'Enter Lounge (09:00 Hourly)')}
                </button>
                <button
                  onClick={() => onDecideDeadlineDay?.(false)}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700"
                >
                  {tL(lang, '跳过截止日', 'Skip Deadline Day')}
                </button>
              </div>
            </>
          ) : state.deadlineDay.participating && !state.deadlineDay.completed ? (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-rose-300 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {state.deadlineDay.windowLabel} · {String(state.deadlineDay.currentHour).padStart(2, '0')}:00
                </span>
                <button
                  onClick={() => onAdvanceDeadlineHour?.()}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs shadow"
                >
                  {tL(
                    lang,
                    `⚡ 推进 1 小时（至 ${String(Math.min(23, state.deadlineDay.currentHour + 1)).padStart(2, '0')}:00）`,
                    `⚡ Advance 1h (to ${String(Math.min(23, state.deadlineDay.currentHour + 1)).padStart(2, '0')}:00)`
                  )}
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {state.deadlineDay.feed.slice(0, 8).map((ev) => {
                  const feedPlayer = ev.playerId ? state.players[ev.playerId] : null;
                  return (
                    <div
                      key={ev.id}
                      className="p-2 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] space-y-1"
                    >
                      <div className="font-bold text-amber-200 flex items-center justify-between gap-2">
                        <span>{ev.title}</span>
                        {feedPlayer && (
                          <button
                            onClick={() => onSelectPlayer(feedPlayer)}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 shrink-0"
                          >
                            {tL(lang, '考察/报价', 'Scout / Bid')}
                          </button>
                        )}
                      </div>
                      <div className="text-slate-400">{ev.detail}</div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-300 font-semibold">
              {tL(
                lang,
                `✅ ${state.deadlineDay.windowLabel}流程已结束（共记录 ${state.deadlineDay.feed.length} 条压哨转会动态）。`,
                `✅ ${state.deadlineDay.windowLabel} has ended (${state.deadlineDay.feed.length} deadline updates logged).`
              )}
            </div>
          )}
        </div>
      )}

      {/* Ongoing Multi-Stage Staged Transfers Pipeline */}
      {activePendingDeals.length > 0 && (
        <div className="bg-slate-900/90 border border-emerald-500/35 rounded-2xl p-3.5 space-y-2.5">
          <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
            <Hourglass className="w-4 h-4" />{' '}
            {tL(lang, `进行中的多阶段引援/租借流程（${activePendingDeals.length} 笔）`, `Active Transfer & Loan Negotiations (${activePendingDeals.length})`)}
          </div>
          <div className="space-y-2">
            {activePendingDeals.map((deal) => {
              const p = state.players[deal.playerId];
              if (!p) return null;
              const stageMap: Record<typeof deal.stage, { label: string; cls: string }> = {
                board_review: { label: tL(lang, '董事会特批审核中', 'Board Approval Pending'), cls: 'bg-purple-500/20 text-purple-300 border border-purple-500/40' },
                player_decision: { label: tL(lang, '球员婉拒·待说服/放弃', 'Player Hesitating · Persuade or Walk Away'), cls: 'bg-rose-500/20 text-rose-300 border border-rose-500/40' },
                club_review: { label: tL(lang, '俱乐部审核中', 'Club Reviewing'), cls: 'bg-slate-800 text-slate-300' },
                club_counter: { label: tL(lang, '对方已还价·需回应', 'Club Countered'), cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' },
                agent_negotiation: { label: tL(lang, '报价获批·谈个人合同', 'Bid Accepted · Agent Talks'), cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' },
                agent_review: { label: tL(lang, '经纪人评估中', 'Agent Reviewing'), cls: 'bg-sky-500/20 text-sky-300' },
                agent_counter: { label: tL(lang, '经纪人还价·需回应', 'Agent Countered'), cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' },
                medical: { label: tL(lang, '个人签字·体检官宣中', 'Medical & Signing'), cls: 'bg-purple-500/20 text-purple-300 border border-purple-500/40' },
                completed: { label: tL(lang, '已完成', 'Completed'), cls: 'bg-emerald-600 text-white' },
                collapsed: { label: tL(lang, '已破裂', 'Collapsed'), cls: 'bg-rose-600/30 text-rose-300' }
              };
              const stMeta = stageMap[deal.stage];
              return (
                <div
                  key={deal.id}
                  className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-white">{displayPlayerName(p, lang)}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${stMeta.cls}`}>
                        {stMeta.label}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{deal.lastMessage}</div>
                  </div>
                  <button
                    onClick={() => setNegotiatingPlayerId(p.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0"
                  >
                    {tL(lang, '谈判桌 →', 'Negotiate →')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="fm-subnav grid grid-cols-4 sm:grid-cols-7 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
        {(
          [
            ['market', tL(lang, '转会市场', 'Market')],
            ['shortlist', `${tL(lang, '关注', 'Shortlist')}(${shortlistPlayers.length})`],
            ['agent', `${tL(lang, '推销', 'Agents')}(${agentPitches.length})`],
            ['free', `${tL(lang, '自由', 'Free')}(${freeAgents.length})`],
            ['scouting', `${tL(lang, '球探', 'Scouting')}(${sortedScoutReports.length})`],
            ['offers', `${tL(lang, '报价', 'Offers')}(${pendingOffers.length})`],
            ['chronicle', tL(lang, '专栏', 'Deals')]
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setSubTab(key)}
            className={`py-2 px-1 rounded-lg text-[11px] font-bold transition truncate ${
              subTab === key ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'shortlist' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" /> {tL(lang, '我的转会关注列表 (Shortlist)', 'Transfer Shortlist')}
            </span>
            <span className="text-slate-400">{tL(lang, `共收藏 ${shortlistPlayers.length} 名目标`, `${shortlistPlayers.length} targets`)}</span>
          </div>
          {shortlistPlayers.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              {tL(
                lang,
                '关注列表为空。点击市场、球探或球员详情页中的星标 ★，即可将重点心仪目标纳入追踪清单并快速发起对比或报价。',
                'Your shortlist is empty. Tap the star icon ★ in Market, Scouting, or a player profile to track targets and bid quickly.'
              )}
            </div>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto">
              {renderMarketTable(shortlistPlayers.map((p) => renderPlayerRow(p, p.clubId === null)))}
            </div>
          )}
        </div>
      )}

      {subTab === 'agent' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-emerald-400" /> {tL(lang, '超级经纪人主动推销名录', 'Agent Offers')}
            </span>
            <span className="text-[11px] text-slate-400">{tL(lang, '含约定中介佣金 · 死敌球员已自动屏蔽', 'Includes agent commission · Rivals filtered')}</span>
          </div>
          {agentPitches.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              {tL(
                lang,
                '当前暂无经纪人主动推荐报价，随着日程推进或转会窗开启会有更多经纪团队前来接洽。',
                'No agent pitches right now. More players will be offered as the calendar advances or during open transfer windows.'
              )}
            </div>
          ) : (
            <PlayerTable
              className="fm-ptable-agent"
              sortKey={sortKey} sortDir={sortDir} onSort={handleSort}
              columns={[
                { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
                { key: 'name', label: tL(lang, '姓名', 'Name') },
                { key: 'club', label: tL(lang, '俱乐部', 'Club') },
                { key: 'age', label: tL(lang, '年龄', 'Age'), align: 'right', sortKey: 'age' },
                { key: 'wage', label: tL(lang, '周薪', 'Wage'), align: 'right', sortKey: 'wage' },
                { key: 'value', label: tL(lang, '要价', 'Asking'), align: 'right', sortKey: 'value' },
                { key: 'ca', label: 'CA', align: 'right', sortKey: 'ca' },
                { key: 'actions', label: tL(lang, '操作', 'Actions'), align: 'right' }
              ]}
            >
              {agentPitches.map(({ pitch, player: p }) => {
                const seller = p.clubId ? state.clubs[p.clubId] : null;
                const estCut = computeAgentCommissionFee(pitch.askingFee, p.wage, 3, pitch.commissionPct);
                return (
                  <React.Fragment key={pitch.id}>
                    <tr onClick={() => onSelectPlayer(p)} className="fm-pt-row">
                      <td className="fm-col-pos fm-pt-badge"><span className={`text-[10px] font-bold px-1 rounded border ${positionColor(p.position)}`}>{lang === 'en' ? POSITION_EN[p.position] : positionLabel(p.position)}</span></td>
                      <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}><span className="fm-pt-name-inner"><span className="fm-pt-avatar"><PlayerAvatar avatar={p.avatar} primaryColor={seller?.primaryColor} secondaryColor={seller?.secondaryColor} size="sm" /></span><span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span><span className="fm-pt-flag text-emerald-300">{tL(lang, '推销', 'Offered')}</span></span></td>
                      <td className="fm-col-club">{seller ? displayClubName(seller, true, lang) : tL(lang, '自由身', 'Free Agent')}</td>
                      <td className="fm-col-age fm-num">{p.age}</td>
                      <td className="fm-col-wage fm-num text-amber-300">{formatWage(p.wage).replace('/周', '').replace('/w', '')}</td>
                      <td className="fm-col-value fm-num font-black text-emerald-400" title={tL(lang, `估值 ${formatMoney(p.marketValue)}`, `Val ${formatMoney(p.marketValue)}`)}>{formatMoney(pitch.askingFee)}</td>
                      <td className="fm-col-ca fm-num font-black">{displayCAInline(p.ca, lang, hideCA)}</td>
                      <td className="fm-col-actions fm-pt-actions" onClick={(e) => e.stopPropagation()}>
                        <div>
                          {onToggleShortlist && (
                            <button onClick={() => onToggleShortlist(p.id)} className="bg-slate-800 border border-slate-700 text-amber-300 font-bold" title={tL(lang, '加关注', 'Shortlist')}>
                              <Star className={`w-3.5 h-3.5 ${shortlistSet.has(p.id) ? 'fill-amber-400' : ''}`} />
                            </button>
                          )}
                          {onComparePlayer && (
                            <button onClick={() => onComparePlayer(p)} className="fm-pt-compare bg-sky-600/20 border border-sky-500/40 text-sky-300 font-bold" title={tL(lang, '对比', 'Compare')}>
                              <ArrowLeftRight className="w-3 h-3 inline" /><span className="fm-pt-action-label"> {tL(lang, '对比', 'Compare')}</span>
                            </button>
                          )}
                          <button onClick={() => setNegotiatingPlayerId(p.id)} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                            <Handshake className="w-3 h-3 inline" /><span className="fm-pt-action-label"> {tL(lang, '洽谈', 'Talks')}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="fm-pt-detail" colSpan={8}>
                        <div className="fm-pt-detail-inner">
                          <span className="text-[11px] text-slate-300">「{pitch.reason}」</span>{' '}
                          <span className="text-[11px] text-amber-400 font-semibold">
                            {tL(lang, `经纪抽成 ${pitch.commissionPct}%（3年预估 ${formatMoney(estCut)}）· 估值 ${formatMoney(p.marketValue)} · 有效至 ${pitch.expiresOnDate}`, `Agent fee ${pitch.commissionPct}% (est. ${formatMoney(estCut)} on 3y) · Val ${formatMoney(p.marketValue)} · Until ${pitch.expiresOnDate}`)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </PlayerTable>
          )}
        </div>
      )}

      {(subTab === 'market' || subTab === 'free') && (
        <>
          <div className="fm-market-search flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tL(lang, '搜索球员姓名、俱乐部名称...', 'Search player name or club...')}
                className="bg-transparent text-xs text-white outline-none w-full"
              />
            </div>
            <div className="flex gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setPosFilter(pos)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    posFilter === pos
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {pos === 'ALL' ? tL(lang, '全部', 'All') : lang === 'en' ? POSITION_EN[pos] : positionLabel(pos)}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Dimensional FM Screening Filters */}
          <div className="fm-market-filters bg-slate-900/75 border border-slate-800 rounded-xl p-2.5 space-y-2 text-[11px]">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {subTab === 'market' && (
                <select
                  value={leagueFilter}
                  onChange={(e) => setLeagueFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-semibold outline-none"
                >
                  <option value="ALL">{tL(lang, '全部联赛赛区', 'All Leagues')}</option>
                  {Object.values(state.leagues).map((lg) => (
                    <option key={lg.id} value={lg.id}>
                      {displayLeague(lg, lang)}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'ALL' | 'listed' | 'expiring' | 'u22' | 'scouted' | 'unscouted'
                  )
                }
                className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-semibold outline-none"
              >
                <option value="ALL">{tL(lang, '全部球员状态', 'All Statuses')}</option>
                <option value="listed">{tL(lang, '挂牌出售/关注', 'Transfer Listed')}</option>
                <option value="expiring">{tL(lang, '合同临期 (≤1年)', 'Expiring (≤1y)')}</option>
                <option value="u22">{tL(lang, 'U22 高潜新星', 'U22 Prospects')}</option>
                <option value="scouted">{tL(lang, '已彻底探明', 'Fully Scouted')}</option>
                <option value="unscouted">{tL(lang, '待球探考察', 'Unscouted')}</option>
              </select>
              <select
                value={ageBandFilter}
                onChange={(e) =>
                  setAgeBandFilter(e.target.value as 'ALL' | 'u21' | 'prime' | 'peak' | 'vet')
                }
                className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-semibold outline-none"
              >
                <option value="ALL">{tL(lang, '全部年龄段', 'All Ages')}</option>
                <option value="u21">{tL(lang, '≤21岁 (新星)', '≤21y (Wonderkid)')}</option>
                <option value="prime">{tL(lang, '22-25岁 (成长期)', '22–25y (Developing)')}</option>
                <option value="peak">{tL(lang, '26-29岁 (黄金巅峰)', '26–29y (Peak)')}</option>
                <option value="vet">{tL(lang, '≥30岁 (经验老将)', '≥30y (Veteran)')}</option>
              </select>
              {subTab === 'market' && (
                <select
                  value={maxValueFilter}
                  onChange={(e) => setMaxValueFilter(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-semibold outline-none"
                >
                  <option value={0}>{tL(lang, '身价上限：不限', 'Max Value: Any')}</option>
                  <option value={10000000}>{tL(lang, '≤ €1000万', '≤ €10M')}</option>
                  <option value={30000000}>{tL(lang, '≤ €3000万', '≤ €30M')}</option>
                  <option value={60000000}>{tL(lang, '≤ €6000万', '≤ €60M')}</option>
                </select>
              )}
            </div>
            {(leagueFilter !== 'ALL' ||
              statusFilter !== 'ALL' ||
              ageBandFilter !== 'ALL' ||
              maxValueFilter > 0 ||
              posFilter !== 'ALL' ||
              query.trim() !== '') && (
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>
                  {tL(
                    lang,
                    `当前筛选结果：${subTab === 'market' ? marketPlayers.length : freeAgents.length} 名球员`,
                    `Showing ${subTab === 'market' ? marketPlayers.length : freeAgents.length} players`
                  )}
                </span>
                <button
                  onClick={() => {
                    setLeagueFilter('ALL');
                    setStatusFilter('ALL');
                    setAgeBandFilter('ALL');
                    setMaxValueFilter(0);
                    setPosFilter('ALL');
                    setQuery('');
                  }}
                  className="text-amber-300 hover:text-amber-200 font-bold"
                >
                  {tL(lang, '一键重置筛选', 'Reset Filters')}
                </button>
              </div>
            )}
          </div>


          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl max-h-[60vh] overflow-y-auto">
            {subTab === 'market'
              ? marketPlayers.length > 0
                ? renderMarketTable(marketPlayers.map((p) => renderPlayerRow(p, false)))
                : <div className="text-xs text-slate-400 py-8 text-center">{tL(lang, '暂无符合筛选条件的球员，请尝试放宽条件或重置筛选。', 'No players match the current filters. Try loosening or resetting them.')}</div>
              : freeAgents.length > 0
                ? renderMarketTable(freeAgents.map((p) => renderPlayerRow(p, true)))
                : <div className="text-xs text-slate-400 py-8 text-center">{tL(lang, '暂无符合筛选条件的自由球员。', 'No free agents match the current filters.')}</div>}
          </div>
        </>
      )}

      {subTab === 'scouting' && (
        <div className="space-y-4">
          {/* 1. Scout Discovery Assignment Launcher */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-black text-white flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-emerald-400" /> {tL(lang, '派遣球探小组专项挖掘', 'Scout Assignments')}
              </span>
              <span className="text-slate-400">
                {tL(
                  lang,
                  `球探网络 Lv.${userClub.facilities.scoutingLevel}/5 · 经费池 ${formatMoney(userClub.budgetPools?.scoutingFund ?? 0)}`,
                  `Scouting Lv.${userClub.facilities.scoutingLevel}/5 · Fund ${formatMoney(userClub.budgetPools?.scoutingFund ?? 0)}`
                )}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <select
                value={discRegion}
                onChange={(e) => setDiscRegion(e.target.value as ScoutDiscoveryRegion)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white font-semibold outline-none"
              >
                {(Object.keys(SCOUT_REGION_LABELS) as ScoutDiscoveryRegion[]).map((rk) => (
                  <option key={rk} value={rk}>
                    {lang === 'en' ? SCOUT_REGION_EN[rk] : SCOUT_REGION_LABELS[rk]}
                  </option>
                ))}
              </select>
              <select
                value={discPosition}
                onChange={(e) => setDiscPosition(e.target.value as 'ALL' | Position)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white font-semibold outline-none"
              >
                <option value="ALL">{tL(lang, '全部位置', 'All Positions')}</option>
                <option value="GK">{tL(lang, '门将', 'GK')}</option>
                <option value="DEF">{tL(lang, '后卫', 'DEF')}</option>
                <option value="MID">{tL(lang, '中场', 'MID')}</option>
                <option value="FWD">{tL(lang, '前锋', 'FWD')}</option>
              </select>
              <select
                value={discProfile}
                onChange={(e) => setDiscProfile(e.target.value as ScoutDiscoveryProfile)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white font-semibold outline-none"
              >
                {(Object.keys(SCOUT_PROFILE_LABELS) as ScoutDiscoveryProfile[]).map((pk) => (
                  <option key={pk} value={pk}>
                    {lang === 'en' ? SCOUT_PROFILE_EN[pk] : SCOUT_PROFILE_LABELS[pk]}
                  </option>
                ))}
              </select>
              <select
                value={discBudget}
                onChange={(e) => setDiscBudget(Number(e.target.value))}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white font-semibold outline-none"
              >
                <option value={10000000}>{tL(lang, '预算 ≤ €1000万', 'Budget ≤ €10M')}</option>
                <option value={30000000}>{tL(lang, '预算 ≤ €3000万', 'Budget ≤ €30M')}</option>
                <option value={60000000}>{tL(lang, '预算 ≤ €6000万', 'Budget ≤ €60M')}</option>
                <option value={100000000}>{tL(lang, '预算 ≤ €1亿', 'Budget ≤ €100M')}</option>
                <option value={0}>{tL(lang, '不设价格上限', 'No Budget Cap')}</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-400">
                {tL(
                  lang,
                  `外出组数：${activeDiscoveryTasks.length}/${1 + Math.floor(userClub.facilities.scoutingLevel / 2)} · 回报后自动锁定 3 名候选并送达评估简报`,
                  `Active trips: ${activeDiscoveryTasks.length}/${1 + Math.floor(userClub.facilities.scoutingLevel / 2)} · Returns 3 vetted targets with reports`
                )}
              </span>
              <button
                onClick={() =>
                  onCommitState(
                    (draft) =>
                      createScoutDiscoveryTask(draft, {
                        region: discRegion,
                        position: discPosition,
                        profile: discProfile,
                        maxBudget: discBudget
                      }),
                    ''
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0"
              >
                {tL(lang, '+ 派遣挖掘小组', '+ Send Scouts')}
              </button>
            </div>

            {activeDiscoveryTasks.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-slate-800">
                {activeDiscoveryTasks.map((t) => {
                  const pct = Math.min(100, Math.round(((t.daysTotal - t.daysRemaining) / Math.max(1, t.daysTotal)) * 100));
                  return (
                    <div key={t.id} className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-300">
                          🧭 {lang === 'en' ? SCOUT_REGION_EN[t.region] : SCOUT_REGION_LABELS[t.region]} ·{' '}
                          {lang === 'en' ? SCOUT_PROFILE_EN[t.profile] : SCOUT_PROFILE_LABELS[t.profile]}
                        </span>
                        <span className="text-[11px] text-emerald-400 font-bold">
                          {tL(lang, `剩余 ${t.daysRemaining} 天回报`, `${t.daysRemaining}d remaining`)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${Math.max(12, pct)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Single-player active tracking queue */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Binoculars className="w-4 h-4 text-amber-400" /> {tL(lang, `单人跟踪考察队列 (${scoutQueue.length})`, `Individual Scouting Queue (${scoutQueue.length})`)}
              </span>
              <span className="text-slate-400">{tL(lang, '满级球探解锁精准 PA', 'Lv.5 Scouting reveals exact PA')}</span>
            </div>
            {scoutQueue.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                {tL(
                  lang,
                  '暂无单人考察任务。可在转会市场或俱乐部页面点击「考察」派遣专员持续跟踪。',
                  'No active player scouting tasks. Click "Scout" on any player in Market or a club page to begin tracking.'
                )}
              </div>
            ) : (
              <PlayerTable
                className="fm-ptable-queue"
                columns={[
                  { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
                  { key: 'name', label: tL(lang, '姓名', 'Name') },
                  { key: 'age', label: tL(lang, '年龄', 'Age'), align: 'right' },
                  { key: 'progress', label: tL(lang, '进度', 'Progress'), align: 'right' },
                  { key: 'days', label: tL(lang, '剩余', 'Left'), align: 'right' }
                ]}
              >
                {scoutQueue.map(({ job, player }) => (
                  <tr key={job.id} onClick={() => onSelectPlayer(player)} className="fm-pt-row">
                    <td className="fm-col-pos fm-pt-badge"><span className={`text-[10px] font-bold px-1 rounded border ${positionColor(player.position)}`}>{lang === 'en' ? POSITION_EN[player.position] : positionLabel(player.position)}</span></td>
                    <td className="fm-col-name fm-pt-name" title={displayPlayerName(player, lang)}>{displayPlayerName(player, lang)}</td>
                    <td className="fm-col-age fm-num">{player.age}</td>
                    <td className="fm-col-progress fm-num">{player.scoutProgress}%</td>
                    <td className="fm-col-days fm-num text-amber-400 font-semibold">{tL(lang, `${job.daysRemaining}天`, `${job.daysRemaining}d`)}</td>
                  </tr>
                ))}
              </PlayerTable>
            )}
          </div>

          {/* 3. Subjective Priority Scout Reports Hub */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-black text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" /> {tL(lang, `球探重点推荐档案 (${sortedScoutReports.length})`, `Scout Reports (${sortedScoutReports.length})`)}
              </span>
              <div className="flex gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                <button
                  onClick={() => setReportGradeFilter('ALL')}
                  className={`px-2 py-0.5 rounded font-bold ${
                    reportGradeFilter === 'ALL' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {tL(lang, '全部', 'All')}
                </button>
                <button
                  onClick={() => setReportGradeFilter('TOP')}
                  className={`px-2 py-0.5 rounded font-bold ${
                    reportGradeFilter === 'TOP' ? 'bg-amber-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {tL(lang, 'S/A 级优先', 'S/A Priority')}
                </button>
              </div>
            </div>

            {sortedScoutReports.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                {tL(
                  lang,
                  '暂无球探评估报告。点击上方「派遣挖掘小组」或考察目标球员后即可解锁优先推荐与深度分析。',
                  'No scout reports yet. Launch a scouting assignment above or scout individual targets to unlock recommendations.'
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
                        onClick={() => handleScoutSort(key)}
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
                {sortedScoutReports.map((rep) => {
                  const p = state.players[rep.playerId];
                  if (!p) return null;
                  const c = p.clubId ? state.clubs[p.clubId] : null;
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
                  const caDisp = getCADisplay(p, false);
                  const isExpanded = expandedReportIds.has(rep.id);
                  return (
                    <div
                      key={rep.id}
                      className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2.5"
                    >
                      {/* Header: grade + avatar + name/club/age + actions */}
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
                              <span className="truncate">{c ? displayClubName(c, true, lang) : tL(lang, '自由身', 'Free Agent')}</span>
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
                            onClick={() => setNegotiatingPlayerId(p.id)}
                            className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold whitespace-nowrap"
                          >
                            {tL(lang, '报价', 'Bid')}
                          </button>
                        </div>
                      </div>

                      {/* 3-stat strip */}
                      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                        <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg py-1.5 px-2">
                          <div className="text-[10px] text-slate-400">{tL(lang, '估值', 'Value')}</div>
                          <div className="font-bold text-slate-200 tabular-nums">{formatMoney(p.marketValue)}</div>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg py-1.5 px-2">
                          <div className="text-[10px] text-slate-400">CA</div>
                          <div className="font-black text-emerald-400 tabular-nums">{displayCAShort(caDisp, p.ca, hideCA, lang)}</div>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg py-1.5 px-2">
                          <div className="text-[10px] text-slate-400">{tL(lang, '建议上限', 'Max Bid')}</div>
                          <div className="font-bold text-sky-300 tabular-nums">{formatMoney(rep.recommendedMaxBid)}</div>
                        </div>
                      </div>

                      {/* Verdict + collapse toggle */}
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

                      {/* Expandable full report */}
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
      )}

      {subTab === 'offers' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Inbox className="w-4 h-4 text-emerald-400" /> {tL(lang, '收到的转会与租借报价', 'Incoming Transfer & Loan Offers')}
          </div>
          {state.transferOffers.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center flex flex-col items-center gap-2">
              <UserPlus className="w-6 h-6 text-slate-600" />
              {tL(
                lang,
                '暂无其他俱乐部报价。您可以在球员详情页「挂牌出售」或「挂牌外租练级」。',
                'No incoming offers yet. List players for sale or loan from their profile page.'
              )}
            </div>
          ) : (
            <PlayerTable
              className="fm-ptable-offers"
              columns={[
                { key: 'role', label: tL(lang, '类型', 'Kind'), align: 'center' },
                { key: 'name', label: tL(lang, '球员', 'Player') },
                { key: 'club', label: tL(lang, '求购方', 'Buyer') },
                { key: 'value', label: tL(lang, '报价', 'Offer'), align: 'right' },
                { key: 'ca', label: 'CA', align: 'right' },
                { key: 'contract', label: tL(lang, '日期', 'Date'), align: 'center' },
                { key: 'actions', label: tL(lang, '操作', 'Actions'), align: 'right' }
              ]}
            >
              {state.transferOffers.map((offer) => {
                const p = state.players[offer.playerId];
                const buyer = state.clubs[offer.fromClubId];
                if (!p || !buyer) return null;
                return (
                  <React.Fragment key={offer.id}>
                    <tr onClick={() => onSelectPlayer(p)} className="fm-pt-row">
                      <td className="fm-col-role fm-pt-badge"><span className={`px-1 rounded text-[10px] font-bold ${offer.kind === 'loan' ? 'bg-sky-500/20 text-sky-300' : 'bg-emerald-500/20 text-emerald-300'}`}>{offer.kind === 'loan' ? tL(lang, '租借', 'Loan') : tL(lang, '转会', 'Deal')}</span></td>
                      <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>{displayPlayerName(p, lang)}</td>
                      <td className="fm-col-club"><button onClick={(e) => { e.stopPropagation(); onSelectClub(buyer.id); }} className="text-sky-300 hover:underline font-bold truncate max-w-full">{displayClubName(buyer, true, lang)}</button></td>
                      <td className="fm-col-value fm-num font-black text-emerald-400">{offer.kind === 'loan' ? `${offer.wagePct ?? 80}%` : formatMoney(offer.fee)}</td>
                      <td className="fm-col-ca fm-num">{hideCA ? formatCALabel(p.ca, { compact: true }) : p.ca}</td>
                      <td className="fm-col-contract fm-num text-slate-400">{offer.date}</td>
                      <td className="fm-col-actions fm-pt-actions" onClick={(e) => e.stopPropagation()}>
                        {offer.status === 'pending' || offer.status === 'countered' ? (
                          <div>
                            <button onClick={() => onRespondOffer(offer.id, true, offer.kind)} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold" title={tL(lang, '接受', 'Accept')}><Check className="w-3.5 h-3.5 inline" /></button>
                            <button onClick={() => setNegotiatingOffer(offer)} className="bg-amber-600/25 border border-amber-500/50 text-amber-300 font-bold">{offer.kind === 'loan' ? tL(lang, '谈判', 'Negotiate') : tL(lang, '还价', 'Counter')}</button>
                            <button onClick={() => onRespondOffer(offer.id, false, offer.kind)} className="bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold" title={tL(lang, '拒绝', 'Reject')}><X className="w-3.5 h-3.5 inline" /></button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">{offer.status === 'accepted' ? tL(lang, '已成交', 'Accepted') : tL(lang, '已拒绝', 'Rejected')}</span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="fm-pt-detail" colSpan={7}>
                        <div className="fm-pt-detail-inner">
                          <span className="text-[11px] text-slate-400">{tL(lang, `身价 ${formatMoney(p.marketValue)} · 第 ${offer.round ?? 1} 轮${offer.kind === 'loan' ? ` · 承担 ${offer.wagePct ?? 80}% 周薪` : ''}`, `Value ${formatMoney(p.marketValue)} · Round ${offer.round ?? 1}${offer.kind === 'loan' ? ` · ${offer.wagePct ?? 80}% wage share` : ''}`)}</span>
                          {offer.lastMessage && <span className="text-[11px] text-amber-200/90"> · {offer.lastMessage}</span>}
                          {offer.status !== 'pending' && offer.status !== 'countered' && offer.status !== 'accepted' && <span className="text-[11px] text-slate-400"> · {tL(lang, '短期内不再接触', '14d cooldown')}</span>}
                        </div>
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </PlayerTable>
          )}
        </div>
      )}

      {subTab === 'chronicle' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" /> {tL(lang, '足坛转会专栏（全欧洲 14 级联赛实时成交）', 'Completed Deals (All 14 European Leagues)')}
            </div>
            <span className="text-[11px] text-slate-400">
              {tL(lang, `累计 ${(state.globalTransfers ?? []).length} 笔官宣记录`, `${(state.globalTransfers ?? []).length} confirmed deals`)}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <button
              onClick={() => setChronicleLeagueFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg font-bold border ${
                chronicleLeagueFilter === 'ALL'
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              {tL(lang, '全部联赛', 'All Leagues')}
            </button>
            {Object.values(state.leagues)
              .filter((l) => l.tier === 1)
              .map((lg) => (
                <button
                  key={lg.id}
                  onClick={() => setChronicleLeagueFilter(lg.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold border ${
                    chronicleLeagueFilter === lg.id
                      ? 'bg-sky-600 border-sky-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {displayLeague(lg, lang)}
                </button>
              ))}
          </div>

          {(state.globalTransfers ?? []).filter(
            (g) => chronicleLeagueFilter === 'ALL' || g.leagueId === chronicleLeagueFilter
          ).length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              {tL(
                lang,
                '当前筛选联赛尚无官宣转会记录，开启转会窗推进日程后各大联赛将陆续爆出官方交易！',
                'No confirmed transfers for this league yet. Advance the calendar during an open window to see deals roll in.'
              )}
            </div>
          ) : (
            <div className="max-h-[58vh] overflow-y-auto">
              <PlayerTable
                className="fm-ptable-chronicle"
                columns={[
                  { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
                  { key: 'name', label: tL(lang, '球员', 'Player') },
                  { key: 'club', label: tL(lang, '原俱乐部', 'From') },
                  { key: 'club', label: tL(lang, '新俱乐部', 'To') },
                  { key: 'age', label: tL(lang, '年龄', 'Age'), align: 'right' },
                  { key: 'value', label: tL(lang, '转会费', 'Fee'), align: 'right' },
                  { key: 'ca', label: 'CA', align: 'right' },
                  { key: 'contract', label: tL(lang, '日期', 'Date'), align: 'center' }
                ]}
              >
                {(state.globalTransfers ?? [])
                  .filter((g) => chronicleLeagueFilter === 'ALL' || g.leagueId === chronicleLeagueFilter)
                  .map((g) => {
                    const pObj = state.players[g.playerId];
                    const playerName = pObj ? displayPlayerName(pObj, lang) : displayPlayerName({ name: g.playerName }, lang);
                    const fromName = displayClubString(g.fromClubName, lang);
                    const toName = displayClubString(g.toClubName, lang);
                    return (
                      <tr key={g.id} onClick={() => pObj && onSelectPlayer(pObj)} className="fm-pt-row" title={lang === 'en' ? `${playerName}: ${fromName} → ${toName}` : g.storyHeadline}>
                        <td className="fm-col-pos fm-pt-badge"><span className="text-[10px] font-bold px-1 rounded border bg-slate-800 text-slate-300 border-slate-700">{g.posLabel}</span></td>
                        <td className="fm-col-name fm-pt-name" title={playerName}>{playerName}</td>
                        <td className="fm-col-club"><button onClick={(e) => { e.stopPropagation(); g.fromClubId !== 'free' && onSelectClub(g.fromClubId); }} className="text-sky-300 hover:underline font-semibold truncate max-w-full">{fromName}</button></td>
                        <td className="fm-col-club"><button onClick={(e) => { e.stopPropagation(); onSelectClub(g.toClubId); }} className="text-amber-300 hover:underline font-semibold truncate max-w-full">{toName}</button></td>
                        <td className="fm-col-age fm-num">{g.age}</td>
                        <td className="fm-col-value fm-num font-bold text-emerald-400">{g.kind === 'free' ? tL(lang, '免签', 'Free') : g.kind === 'loan' ? tL(lang, '租借', 'Loan') : formatMoney(g.fee)}</td>
                        <td className="fm-col-ca fm-num">{displayCAInline(g.ca, lang, hideCA)}</td>
                        <td className="fm-col-contract fm-num text-slate-400">{g.date}</td>
                      </tr>
                    );
                  })}
              </PlayerTable>
            </div>
          )}
        </div>
      )}

      {negotiatingOffer && state.players[negotiatingOffer.playerId] && (
        <TransferNegotiationModal
          player={state.players[negotiatingOffer.playerId]}
          state={state}
          incomingOffer={
            state.transferOffers.find((o) => o.id === negotiatingOffer.id) ?? negotiatingOffer
          }
          onClose={() => setNegotiatingOffer(null)}
          onCommitState={onCommitState}
        />
      )}

      {negotiatingPlayerId && state.players[negotiatingPlayerId] && (
        <TransferNegotiationModal
          player={state.players[negotiatingPlayerId]}
          state={state}
          onClose={() => setNegotiatingPlayerId(null)}
          onCommitState={onCommitState}
        />
      )}
    </div>
  );
};
