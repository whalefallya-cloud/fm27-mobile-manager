import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Binoculars,
  Briefcase,
  Check,
  Clock,
  EyeOff,
  Globe,
  Handshake,
  Hourglass,
  Inbox,
  Search,
  ShieldAlert,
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
import { TransferNegotiationModal } from './TransferNegotiationModal';

interface TransfersTabProps {
  state: GameState;
  deepLinkRoute?: { subTab?: string; nonce: number } | null;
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
  const [subTab, setSubTab] = useState<'market' | 'shortlist' | 'agent' | 'free' | 'scouting' | 'offers' | 'chronicle'>('market');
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
  const [negotiatingOffer, setNegotiatingOffer] = useState<TransferOffer | null>(null);
  const [negotiatingPlayerId, setNegotiatingPlayerId] = useState<string | null>(null);

  // Scout Discovery launcher form state
  const [discRegion, setDiscRegion] = useState<ScoutDiscoveryRegion>('ALL');
  const [discPosition, setDiscPosition] = useState<'ALL' | Position>('ALL');
  const [discProfile, setDiscProfile] = useState<ScoutDiscoveryProfile>('wonderkid');
  const [discBudget, setDiscBudget] = useState<number>(30_000_000);
  const [reportGradeFilter, setReportGradeFilter] = useState<'ALL' | 'TOP'>('ALL');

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
      switch (sortKey) {
        case 'ca':
          return getCADisplay(b, false).sortEstimate - getCADisplay(a, false).sortEstimate;
        case 'goals':
          return b.seasonStats.goals - a.seasonStats.goals;
        case 'assists':
          return b.seasonStats.assists - a.seasonStats.assists;
        case 'rating':
          return ratingOf(b) - ratingOf(a);
        case 'wage':
          return b.wage - a.wage;
        case 'age':
          return a.age - b.age;
        default:
          return b.marketValue - a.marketValue;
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
    sortKey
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
    sortKey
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
    return filtered.sort((a, b) => b.priorityScore - a.priorityScore);
  }, [state.scoutReports, state.players, state.userClubId, reportGradeFilter]);

  const shortlistSet = new Set(state.shortlistedPlayerIds ?? []);
  const shortlistPlayers = useMemo(
    () =>
      sortPlayers(
        (state.shortlistedPlayerIds ?? [])
          .map((id) => state.players[id])
          .filter((p): p is Player => Boolean(p))
      ),
    [state.shortlistedPlayerIds, state.players, sortKey]
  );

  const agentPitches = useMemo(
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

  const renderPlayerRow = (p: Player, isFree = false) => {
    const scouted = p.scoutProgress >= 100;
    const isScouting = state.scoutAssignments.some((s) => s.playerId === p.id);
    const club = p.clubId ? state.clubs[p.clubId] : null;
    const paInfo = getPADisplay(p, userClub.facilities.scoutingLevel, false);
    const caDisp = getCADisplay(p, false);
    const isRival = p.clubId ? areArchRivals(state.clubs, userClub.id, p.clubId) : false;
    const inShortlist = shortlistSet.has(p.id);

    return (
      <div
        key={p.id}
        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 hover:bg-slate-800/50 transition"
      >
        <div className="flex items-center justify-between gap-2 min-w-0 flex-1">
          <button
            onClick={() => onSelectPlayer(p)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
          >
            <PlayerAvatar
              avatar={p.avatar}
              primaryColor={club?.primaryColor}
              secondaryColor={club?.secondaryColor}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${positionColor(
                    p.position
                  )}`}
                >
                  {positionLabel(p.position)}
                </span>
                <span className="truncate">{p.name}</span>
                {p.transferListed && (
                  <span className="text-[10px] px-1 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                    挂牌
                  </span>
                )}
                {isRival && (
                  <span className="text-[10px] px-1 rounded bg-rose-500/20 border border-rose-500/35 text-rose-300 inline-flex items-center gap-0.5 shrink-0">
                    <ShieldAlert className="w-2.5 h-2.5" /> 死敌禁转
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1 flex-wrap mt-0.5">
                <span>{p.age}岁</span>
                <span>·</span>
                {club ? (
                  <span
                    role="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectClub(club.id);
                    }}
                    className="text-sky-400 hover:underline font-semibold"
                  >
                    {club.shortName}
                  </span>
                ) : (
                  <span>自由球员</span>
                )}
                <span>· {p.nationality} · {formatWage(p.wage)}</span>
              </div>
            </div>
          </button>

          <div className="text-right shrink-0">
            <div className="text-xs font-bold text-emerald-400">
              {isFree ? '免签' : formatMoney(p.marketValue)}
            </div>
            <div className={`text-[10px] ${caDisp.unlockedExact ? caColorClass(p.ca) : 'text-slate-300'}`}>
              {hideCA
                ? `${caDisp.unlockedExact ? formatCALabel(p.ca, { compact: true }) : caDisp.shortLabel}${hidePA ? '' : ` · PA ${paInfo.label}`}`
                : hidePA
                  ? caDisp.shortLabel
                  : `${caDisp.shortLabel} · PA ${paInfo.label}${!scouted && p.scoutProgress > 0 ? ` (${p.scoutProgress}%)` : ''}`}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0">
          {onToggleShortlist && (
            <button
              onClick={() => onToggleShortlist(p.id)}
              className={`p-1.5 rounded-lg border text-[11px] font-bold ${
                inShortlist
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
              aria-label="加入转会关注"
              title="加入/移出转会关注列表"
            >
              <Star className={`w-3.5 h-3.5 ${inShortlist ? 'fill-amber-400' : ''}`} />
            </button>
          )}
          {onComparePlayer && (
            <button
              onClick={() => onComparePlayer(p)}
              className="px-2 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold flex items-center gap-0.5"
              title="双人对比"
            >
              <ArrowLeftRight className="w-3 h-3" /> 对比
            </button>
          )}
          {!scouted && (
            <button
              disabled={isScouting}
              onClick={() => onScout(p.id)}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                isScouting
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              }`}
            >
              <Binoculars className="w-3 h-3" /> {isScouting ? '考察中' : '考察'}
            </button>
          )}
          {!isRival && (
            <button
              onClick={() => setNegotiatingPlayerId(p.id)}
              className="px-2 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold shrink-0"
            >
              {isFree ? '免签' : '报价'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-2 text-xs">
        <div>
          <div className="text-slate-400">可用转会预算</div>
          <div className="text-base font-black text-emerald-400">
            {formatMoney(userClub.transferBudget)}
          </div>
          <div className="text-[10px] text-slate-400">
            账户现金：{formatMoney(userClub.balance)} · 售出留成 {userClub.budgetPools?.transferSharePct ?? 75}%
          </div>
        </div>
        <button
          onClick={cycleCaPaMode}
          className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1 shrink-0"
          title="快速切换 CA / PA 隐藏模式"
        >
          <EyeOff className="w-3.5 h-3.5 text-amber-400" />
          {caPaMode === 'show' ? 'CA/PA 正常' : caPaMode === 'hide_pa' ? '已隐藏 PA' : '全隐 CA/PA'}
        </button>
        <div className="text-right">
          <div
            className={`font-bold ${
              state.transferWindowOpen ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {state.transferWindowOpen ? '转会窗口开启中' : '转会窗口已关闭'}
          </div>
          <div className="text-[11px] text-slate-400">夏窗 7-9/2 · 冬窗 1-2/2（球探 Lv.{userClub.facilities.scoutingLevel}）</div>
        </div>
      </div>

      {/* Transfer Deadline Day Live Lounge */}
      {state.deadlineDay && (
        <div className="bg-gradient-to-br from-rose-950/60 via-slate-900 to-amber-950/40 border border-rose-500/45 rounded-2xl p-3.5 space-y-3">
          {state.deadlineDay.promptPending ? (
            <>
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                {state.deadlineDay.windowLabel} 已经到来！是否亲自加入压哨按小时推进谈判？
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onDecideDeadlineDay?.(true)}
                  className="py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
                >
                  进入截止日大厅 (09:00起按小时)
                </button>
                <button
                  onClick={() => onDecideDeadlineDay?.(false)}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700"
                >
                  跳过截止日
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
                  ⚡ 推进 1 小时（至 {String(Math.min(23, state.deadlineDay.currentHour + 1)).padStart(2, '0')}:00）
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
                            考察/报价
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
              ✅ {state.deadlineDay.windowLabel}流程已结束（共记录 {state.deadlineDay.feed.length} 条压哨转会动态）。
            </div>
          )}
        </div>
      )}

      {/* Ongoing Multi-Stage Staged Transfers Pipeline */}
      {activePendingDeals.length > 0 && (
        <div className="bg-slate-900/90 border border-emerald-500/35 rounded-2xl p-3.5 space-y-2.5">
          <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
            <Hourglass className="w-4 h-4" /> 进行中的多阶段引援/租借流程（{activePendingDeals.length} 笔）
          </div>
          <div className="space-y-2">
            {activePendingDeals.map((deal) => {
              const p = state.players[deal.playerId];
              if (!p) return null;
              const stageMap: Record<typeof deal.stage, { label: string; cls: string }> = {
                club_review: { label: '俱乐部审核中', cls: 'bg-slate-800 text-slate-300' },
                club_counter: { label: '对方已还价·需回应', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' },
                agent_negotiation: { label: '报价获批·谈个人合同', cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' },
                agent_review: { label: '经纪人评估中', cls: 'bg-sky-500/20 text-sky-300' },
                agent_counter: { label: '经纪人还价·需回应', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' },
                medical: { label: '个人签字·体检官宣中', cls: 'bg-purple-500/20 text-purple-300 border border-purple-500/40' },
                completed: { label: '已完成', cls: 'bg-emerald-600 text-white' },
                collapsed: { label: '已破裂', cls: 'bg-rose-600/30 text-rose-300' }
              };
              const stMeta = stageMap[deal.stage];
              return (
                <div
                  key={deal.id}
                  className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-white">{p.name}</span>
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
                    谈判桌 →
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-4 sm:grid-cols-7 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
        {(
          [
            ['market', '转会市场'],
            ['shortlist', `关注(${shortlistPlayers.length})`],
            ['agent', `推销(${agentPitches.length})`],
            ['free', `自由(${freeAgents.length})`],
            ['scouting', `球探(${sortedScoutReports.length})`],
            ['offers', `报价(${pendingOffers.length})`],
            ['chronicle', '专栏']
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
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" /> 我的转会关注列表 (Shortlist)
            </span>
            <span className="text-slate-400">共收藏 {shortlistPlayers.length} 名目标</span>
          </div>
          {shortlistPlayers.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              关注列表为空。点击市场、球探或球员详情页中的星标 ★，即可将重点心仪目标纳入追踪清单并快速发起对比或报价。
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-[60vh] overflow-y-auto">
              {shortlistPlayers.map((p) => renderPlayerRow(p, p.clubId === null))}
            </div>
          )}
        </div>
      )}

      {subTab === 'agent' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-emerald-400" /> 超级经纪人主动推销名录
            </span>
            <span className="text-[11px] text-slate-400">含约定中介佣金 · 死敌球员已自动屏蔽</span>
          </div>
          {agentPitches.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              当前暂无经纪人主动推荐报价，随着日程推进或转会窗开启会有更多经纪团队前来接洽。
            </div>
          ) : (
            <div className="space-y-2.5">
              {agentPitches.map(({ pitch, player: p }) => {
                const seller = p.clubId ? state.clubs[p.clubId] : null;
                const estCut = computeAgentCommissionFee(
                  pitch.askingFee,
                  p.wage,
                  3,
                  pitch.commissionPct
                );
                return (
                  <div
                    key={pitch.id}
                    className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => onSelectPlayer(p)}
                        className="flex items-center gap-2 min-w-0 text-left"
                      >
                        <PlayerAvatar
                          avatar={p.avatar}
                          primaryColor={seller?.primaryColor}
                          secondaryColor={seller?.secondaryColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-white flex items-center gap-1.5 truncate">
                            <span>{p.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                              推销折价参考
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {p.age}岁 · {positionLabel(p.position)} · {seller?.name ?? '自由身'} ·{' '}
                            {formatCALabel(p.ca, { compact: true })}
                          </div>
                        </div>
                      </button>
                      <div className="text-right shrink-0">
                        <div className="text-emerald-400 font-black">{formatMoney(pitch.askingFee)}</div>
                        <div className="text-[10px] text-slate-400">估值 {formatMoney(p.marketValue)}</div>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-300 leading-relaxed bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5">
                      <div>「{pitch.reason}」</div>
                      <div className="text-amber-400 font-semibold mt-0.5">
                        经纪抽成约定：{pitch.commissionPct}%（3年期预估抽成 {formatMoney(estCut)}） · 有效至 {pitch.expiresOnDate}
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {onToggleShortlist && (
                        <button
                          onClick={() => onToggleShortlist(p.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-amber-300 font-bold flex items-center gap-1"
                        >
                          <Star className={`w-3.5 h-3.5 ${shortlistSet.has(p.id) ? 'fill-amber-400' : ''}`} />
                          {shortlistSet.has(p.id) ? '已关注' : '加关注'}
                        </button>
                      )}
                      {onComparePlayer && (
                        <button
                          onClick={() => onComparePlayer(p)}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 font-bold flex items-center gap-1"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" /> 对比
                        </button>
                      )}
                      <button
                        onClick={() => setNegotiatingPlayerId(p.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                      >
                        <Handshake className="w-3.5 h-3.5" /> 立即洽谈
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {(subTab === 'market' || subTab === 'free') && (
        <>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索球员姓名、俱乐部名称..."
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
                  {pos === 'ALL' ? '全部' : positionLabel(pos)}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Dimensional FM Screening Filters */}
          <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-2.5 space-y-2 text-[11px]">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {subTab === 'market' && (
                <select
                  value={leagueFilter}
                  onChange={(e) => setLeagueFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-semibold outline-none"
                >
                  <option value="ALL">全部联赛赛区</option>
                  {Object.values(state.leagues).map((lg) => (
                    <option key={lg.id} value={lg.id}>
                      {lg.name}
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
                <option value="ALL">全部球员状态</option>
                <option value="listed">挂牌出售/关注</option>
                <option value="expiring">合同临期 (≤1年)</option>
                <option value="u22">U22 高潜新星</option>
                <option value="scouted">已彻底探明</option>
                <option value="unscouted">待球探考察</option>
              </select>
              <select
                value={ageBandFilter}
                onChange={(e) =>
                  setAgeBandFilter(e.target.value as 'ALL' | 'u21' | 'prime' | 'peak' | 'vet')
                }
                className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-semibold outline-none"
              >
                <option value="ALL">全部年龄段</option>
                <option value="u21">≤21岁 (新星)</option>
                <option value="prime">22-25岁 (成长期)</option>
                <option value="peak">26-29岁 (黄金巅峰)</option>
                <option value="vet">≥30岁 (经验老将)</option>
              </select>
              {subTab === 'market' && (
                <select
                  value={maxValueFilter}
                  onChange={(e) => setMaxValueFilter(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-semibold outline-none"
                >
                  <option value={0}>身价上限：不限</option>
                  <option value={10000000}>≤ €1000万</option>
                  <option value={30000000}>≤ €3000万</option>
                  <option value={60000000}>≤ €6000万</option>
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
                  当前筛选结果：{subTab === 'market' ? marketPlayers.length : freeAgents.length} 名球员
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
                  一键重置筛选
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="text-slate-400">排序:</span>
            {(
              [
                ['value', '身价'],
                ['ca', '战力'],
                ['goals', '进球'],
                ['assists', '助攻'],
                ['rating', '均分'],
                ['wage', '周薪'],
                ['age', '年龄']
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setSortKey(k)}
                className={`px-2 py-0.5 rounded-md font-semibold border ${
                  sortKey === k
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl divide-y divide-slate-800/80 max-h-[60vh] overflow-y-auto">
            {subTab === 'market'
              ? marketPlayers.length > 0
                ? marketPlayers.map((p) => renderPlayerRow(p, false))
                : <div className="text-xs text-slate-400 py-8 text-center">暂无符合筛选条件的球员，请尝试放宽条件或重置筛选。</div>
              : freeAgents.length > 0
                ? freeAgents.map((p) => renderPlayerRow(p, true))
                : <div className="text-xs text-slate-400 py-8 text-center">暂无符合筛选条件的自由球员。</div>}
          </div>
        </>
      )}

      {subTab === 'scouting' && (
        <div className="space-y-4">
          {/* 1. Scout Discovery Assignment Launcher */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-black text-white flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-emerald-400" /> 派遣球探小组专项挖掘
              </span>
              <span className="text-slate-400">
                球探网络 Lv.{userClub.facilities.scoutingLevel}/5 · 经费池 {formatMoney(userClub.budgetPools?.scoutingFund ?? 0)}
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
                    {SCOUT_REGION_LABELS[rk]}
                  </option>
                ))}
              </select>
              <select
                value={discPosition}
                onChange={(e) => setDiscPosition(e.target.value as 'ALL' | Position)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white font-semibold outline-none"
              >
                <option value="ALL">全部位置</option>
                <option value="GK">门将</option>
                <option value="DEF">后卫</option>
                <option value="MID">中场</option>
                <option value="FWD">前锋</option>
              </select>
              <select
                value={discProfile}
                onChange={(e) => setDiscProfile(e.target.value as ScoutDiscoveryProfile)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white font-semibold outline-none"
              >
                {(Object.keys(SCOUT_PROFILE_LABELS) as ScoutDiscoveryProfile[]).map((pk) => (
                  <option key={pk} value={pk}>
                    {SCOUT_PROFILE_LABELS[pk]}
                  </option>
                ))}
              </select>
              <select
                value={discBudget}
                onChange={(e) => setDiscBudget(Number(e.target.value))}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white font-semibold outline-none"
              >
                <option value={10000000}>预算 ≤ €1000万</option>
                <option value={30000000}>预算 ≤ €3000万</option>
                <option value={60000000}>预算 ≤ €6000万</option>
                <option value={100000000}>预算 ≤ €1亿</option>
                <option value={0}>不设价格上限</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-400">
                外出组数：{activeDiscoveryTasks.length}/{1 + Math.floor(userClub.facilities.scoutingLevel / 2)} · 回报后自动锁定 3 名候选并送达评估简报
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
                + 派遣挖掘小组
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
                          🧭 {SCOUT_REGION_LABELS[t.region]} · {SCOUT_PROFILE_LABELS[t.profile]}
                        </span>
                        <span className="text-[11px] text-emerald-400 font-bold">
                          剩余 {t.daysRemaining} 天回报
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
                <Binoculars className="w-4 h-4 text-amber-400" /> 单人跟踪考察队列 ({scoutQueue.length})
              </span>
              <span className="text-slate-400">满级球探解锁精准 PA</span>
            </div>
            {scoutQueue.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                暂无单人考察任务。可在转会市场或俱乐部页面点击「考察」派遣专员持续跟踪。
              </div>
            ) : (
              <div className="space-y-2">
                {scoutQueue.map(({ job, player }) => (
                  <div
                    key={job.id}
                    onClick={() => onSelectPlayer(player)}
                    className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/70 flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{player.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {positionLabel(player.position)} · {player.age}岁 · 进度 {player.scoutProgress}%
                      </div>
                    </div>
                    <span className="text-xs text-amber-400 font-semibold">
                      预计 {job.daysRemaining} 天完成
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Subjective Priority Scout Reports Hub */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-black text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" /> 球探重点推荐档案 ({sortedScoutReports.length})
              </span>
              <div className="flex gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                <button
                  onClick={() => setReportGradeFilter('ALL')}
                  className={`px-2 py-0.5 rounded font-bold ${
                    reportGradeFilter === 'ALL' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                  }`}
                >
                  全部
                </button>
                <button
                  onClick={() => setReportGradeFilter('TOP')}
                  className={`px-2 py-0.5 rounded font-bold ${
                    reportGradeFilter === 'TOP' ? 'bg-amber-600 text-white' : 'text-slate-400'
                  }`}
                >
                  S/A 级优先
                </button>
              </div>
            </div>

            {sortedScoutReports.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                暂无球探评估报告。点击上方「派遣挖掘小组」或考察目标球员后即可解锁优先推荐与深度分析。
              </div>
            ) : (
              <div className="space-y-3">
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
                  const caDisp = getCADisplay(p, false);
                  return (
                    <div
                      key={rep.id}
                      className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => onSelectPlayer(p)}
                          className="flex items-center gap-2.5 min-w-0 text-left"
                        >
                          <PlayerAvatar
                            avatar={p.avatar}
                            primaryColor={c?.primaryColor}
                            secondaryColor={c?.secondaryColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[10px] font-black px-1.5 py-0.5 rounded border ${gradeBadge}`}>
                                {rep.grade}级 · {rep.priorityScore}分
                              </span>
                              <span className="font-black text-white">{p.name}</span>
                              <span className="text-[10px] text-slate-400">
                                {positionLabel(p.position)} · {p.age}岁 · {c?.shortName ?? '自由身'}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-emerald-300 mt-0.5">
                              {rep.headlineVerdict}
                            </div>
                          </div>
                        </button>
                        <div className="text-right shrink-0">
                          <div className="text-emerald-400 font-black">{caDisp.shortLabel}</div>
                          <div className="text-[10px] text-slate-400">估值 {formatMoney(p.marketValue)}</div>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-300 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5 leading-relaxed">
                        {rep.squadComparisonNote}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2 space-y-0.5">
                          <div className="font-bold text-emerald-300">推荐亮点</div>
                          {rep.strengths.map((s, idx) => (
                            <div key={idx} className="text-slate-300">• {s}</div>
                          ))}
                        </div>
                        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2 space-y-0.5">
                          <div className="font-bold text-amber-300">风险评估</div>
                          {rep.concerns.map((cn, idx) => (
                            <div key={idx} className="text-slate-300">• {cn}</div>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                        <span className="text-[11px] text-sky-300 font-semibold">
                          {rep.scoutName} · 建议报价上限 {formatMoney(rep.recommendedMaxBid)} · {rep.date}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {onToggleShortlist && (
                            <button
                              onClick={() => onToggleShortlist(p.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-amber-300 font-bold text-[11px] flex items-center gap-1"
                            >
                              <Star className={`w-3 h-3 ${shortlistSet.has(p.id) ? 'fill-amber-400' : ''}`} />
                              {shortlistSet.has(p.id) ? '已关注' : '加关注'}
                            </button>
                          )}
                          {onComparePlayer && (
                            <button
                              onClick={() => onComparePlayer(p)}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 font-bold text-[11px]"
                            >
                              双人对比
                            </button>
                          )}
                          <button
                            onClick={() => setNegotiatingPlayerId(p.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]"
                          >
                            发起报价
                          </button>
                        </div>
                      </div>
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
            <Inbox className="w-4 h-4 text-emerald-400" /> 收到的转会与租借报价
          </div>
          {state.transferOffers.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center flex flex-col items-center gap-2">
              <UserPlus className="w-6 h-6 text-slate-600" />
              暂无其他俱乐部报价。您可以在球员详情页「挂牌出售」或「挂牌外租练级」。
            </div>
          ) : (
            <div className="space-y-2.5">
              {state.transferOffers.map((offer) => {
                const p = state.players[offer.playerId];
                const buyer = state.clubs[offer.fromClubId];
                if (!p || !buyer) return null;
                return (
                  <div
                    key={offer.id}
                    className="p-3 rounded-xl bg-slate-800/60 border border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] ${
                            offer.kind === 'loan'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {offer.kind === 'loan' ? '租借' : '转会'}
                        </span>
                        <button
                          onClick={() => onSelectClub(buyer.id)}
                          className="text-sky-300 hover:underline font-bold"
                        >
                          {buyer.name}
                        </button>
                        <span className="text-slate-400 font-normal">求购</span>
                        <button
                          onClick={() => onSelectPlayer(p)}
                          className="text-white hover:text-emerald-300 underline-offset-2 hover:underline font-bold"
                        >
                          {p.name}
                        </button>
                      </span>
                      <span className="font-black text-emerald-400 shrink-0">
                        {offer.kind === 'loan'
                          ? `承担 ${offer.wagePct ?? 80}% 周薪`
                          : formatMoney(offer.fee)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        球员身价 {formatMoney(p.marketValue)} ·{' '}
                        {hideCA ? formatCALabel(p.ca, { compact: true }) : `CA ${p.ca}`} · 第{' '}
                        {offer.round ?? 1} 轮
                      </span>
                      <span>{offer.date}</span>
                    </div>
                    {offer.lastMessage && (
                      <div className="text-[11px] text-amber-200/90 bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-amber-500/20">
                        {offer.lastMessage}
                      </div>
                    )}
                    {offer.status === 'pending' || offer.status === 'countered' ? (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                          onClick={() => onRespondOffer(offer.id, true, offer.kind)}
                          className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> 接受
                        </button>
                        <button
                          onClick={() => setNegotiatingOffer(offer)}
                          className="py-2 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/50 text-amber-300 font-bold text-xs flex items-center justify-center gap-1"
                        >
                          <Handshake className="w-3.5 h-3.5" /> {offer.kind === 'loan' ? '租借谈判' : '还价谈判'}
                        </button>
                        <button
                          onClick={() => onRespondOffer(offer.id, false, offer.kind)}
                          className="py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-xs flex items-center justify-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> 拒绝
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs font-semibold text-slate-400">
                        状态：{offer.status === 'accepted' ? '已接受成交' : '已拒绝并冷却 14 天'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'chronicle' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" /> 足坛转会专栏（全欧洲 14 级联赛实时成交）
            </div>
            <span className="text-[11px] text-slate-400">
              累计 {(state.globalTransfers ?? []).length} 笔官宣记录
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
              全部联赛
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
                  {lg.name}
                </button>
              ))}
          </div>

          {(state.globalTransfers ?? []).filter(
            (g) => chronicleLeagueFilter === 'ALL' || g.leagueId === chronicleLeagueFilter
          ).length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              当前筛选联赛尚无官宣转会记录，开启转会窗推进日程后各大联赛将陆续爆出官方交易！
            </div>
          ) : (
            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
              {(state.globalTransfers ?? [])
                .filter((g) => chronicleLeagueFilter === 'ALL' || g.leagueId === chronicleLeagueFilter)
                .map((g) => {
                  const pObj = state.players[g.playerId];
                  return (
                    <div
                      key={g.id}
                      className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-emerald-300">{g.storyHeadline}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{g.date}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-300 flex-wrap gap-1.5">
                        <span className="flex items-center gap-1 flex-wrap">
                          <button
                            onClick={() => g.fromClubId !== 'free' && onSelectClub(g.fromClubId)}
                            className="text-sky-300 hover:underline font-semibold"
                          >
                            {g.fromClubName}
                          </button>
                          <span className="text-slate-500">→</span>
                          <button
                            onClick={() => onSelectClub(g.toClubId)}
                            className="text-amber-300 hover:underline font-semibold"
                          >
                            {g.toClubName}
                          </button>
                          <span className="text-slate-500">· {g.leagueName}</span>
                        </span>
                        {pObj && (
                          <button
                            onClick={() => onSelectPlayer(pObj)}
                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-white text-[10px] font-bold"
                          >
                            {g.playerName} {hideCA ? `(${formatCALabel(g.ca, { compact: true })})` : `(CA ${g.ca})`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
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
