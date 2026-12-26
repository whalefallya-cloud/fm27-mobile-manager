import React, { useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Binoculars,
  FileSignature,
  Handshake,
  Heart,
  HeartPulse,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  Users,
  X
} from 'lucide-react';
import type { DetailedRole, GameState, Player, PlayerAttributes } from '../types/game';
import {
  caColorClass,
  calculateFairWage,
  formatCALabel,
  formatMoney,
  formatWage,
  getAttributeDisplay,
  getAvgRating,
  getCADisplay,
  getConditionArrowMeta,
  getDetailedRoleLabel,
  getNewPositionTrainingDailyRate,
  getPADisplay,
  getSquadTier,
  positionColor,
  positionLabel,
  shouldHideCA,
  shouldHidePA,
  starRating
} from '../engine/utils';
import { getClubStaffBonuses } from '../engine/staffEngine';
import { isEnglish } from '../i18n';
import { pushBackHandler } from '../utils/nativeDisplay';
import {
  assignPositionTraining,
  demotePlayerToTier,
  getPlayerSeveranceFee,
  releasePlayerWithSeverance
} from '../engine/seasonEngine';
import { areArchRivals } from '../engine/rivalryAndAgentEngine';
import { PitchPositionMatrix } from './PitchPositionMatrix';
import { PlayerAvatar } from './PlayerAvatar';
import { DualBidControl } from './DualBidControl';
import { TransferNegotiationModal } from './TransferNegotiationModal';
import { getAttrBadgeColorClass } from '../utils/userPreferences';

interface PlayerModalProps {
  player: Player;
  state: GameState;
  onClose: () => void;
  onSelectClub: (clubId: string) => void;
  onToggleFollowPlayer: (playerId: string) => void;
  onScout: (playerId: string) => void;
  onSignFree: (playerId: string, wage: number, years: number) => void;
  onRenewContract: (
    playerId: string,
    wage: number,
    years: number,
    terms?: { signingBonus?: number; promisedStatus?: Player['squadStatus'] }
  ) => { ok: boolean; message: string; counterWage?: number; counterBonus?: number } | void;
  onPromoteYouth: (playerId: string) => void;
  onToggleTransferList: (playerId: string) => void;
  onToggleLoanList: (playerId: string) => void;
  onExerciseBuyout: (playerId: string) => void;
  onTalk: (playerId: string, topic: 'praise' | 'encourage' | 'promise_time') => void;
  onAssignMentor: (mentorId: string, menteeId: string) => void;
  onToggleShortlist?: (playerId: string) => void;
  onComparePlayer?: (player: Player) => void;
  onCommitState: (
    mutator: (draft: GameState) => { ok?: boolean; message?: string } | void,
    toastMsg: string
  ) => void;
}

const ATTR_GROUPS: { title: string; items: { key: keyof PlayerAttributes; label: string }[] }[] = [
  {
    title: '技术属性',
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
    title: '精神属性',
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

const TRAINABLE_ROLES: { role: DetailedRole; label: string }[] = [
  { role: 'CB', label: '中后卫 CB' },
  { role: 'LB', label: '左边卫 LB' },
  { role: 'RB', label: '右边卫 RB' },
  { role: 'LWB', label: '左翼卫 LWB' },
  { role: 'RWB', label: '右翼卫 RWB' },
  { role: 'DM', label: '后腰 DM' },
  { role: 'CM', label: '中前卫 CM' },
  { role: 'CAM', label: '前腰 CAM' },
  { role: 'LM', label: '左前卫 LM' },
  { role: 'RM', label: '右前卫 RM' },
  { role: 'LW', label: '左边锋 LW' },
  { role: 'RW', label: '右边锋 RW' },
  { role: 'CF', label: '影锋 CF' },
  { role: 'ST', label: '中锋 ST' }
];

function attrColor(val: number): string {
  return getAttrBadgeColorClass(val);
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  player,
  state,
  onClose,
  onSelectClub,
  onToggleFollowPlayer,
  onScout,
  onSignFree,
  onRenewContract,
  onPromoteYouth,
  onToggleTransferList,
  onToggleLoanList,
  onExerciseBuyout,
  onTalk,
  onAssignMentor,
  onToggleShortlist,
  onComparePlayer,
  onCommitState
}) => {
  const [modalTab, setModalTab] = useState<'attrs' | 'history' | 'actions'>('attrs');
  const isShortlisted = (state.shortlistedPlayerIds ?? []).includes(player.id);
  const hideCA = shouldHideCA();
  const hidePA = shouldHidePA();
  const [negModalOpen, setNegModalOpen] = useState<'transfer' | 'loan' | null>(null);
  const [showAwardDetails, setShowAwardDetails] = useState(false);

  React.useEffect(
    () =>
      pushBackHandler(() => {
        if (negModalOpen) {
          setNegModalOpen(null);
          return true;
        }
        onClose();
        return true;
      }),
    [negModalOpen, onClose]
  );

  const userClub = state.clubs[state.userClubId];
  const squadTier = getSquadTier(player);
  const isUserPlayer = player.clubId === state.userClubId;
  const caDisplay = getCADisplay(player, isUserPlayer);
  const isScouted = caDisplay.unlockedExact;
  const isFollowed = (state.followedPlayerIds ?? []).includes(player.id);
  const isRivalClub = Boolean(!isUserPlayer && player.clubId && areArchRivals(state.clubs, state.userClubId, player.clubId));
  const club = player.clubId ? state.clubs[player.clubId] : null;
  const paInfo = getPADisplay(player, userClub.facilities.scoutingLevel, isUserPlayer);
  const condMeta = getConditionArrowMeta(player.conditionArrow);
  const scoutReport = (state.scoutReports ?? []).find((r) => r.playerId === player.id);

  const fairWage = calculateFairWage(player.ca, club?.leagueId);
  const [offerWageStr, setOfferWageStr] = useState<string>(
    String(Math.max(fairWage, player.wage))
  );
  const [signingBonus, setSigningBonus] = useState<number>(0);
  const [promisedStatus, setPromisedStatus] = useState<Player['squadStatus']>(player.squadStatus);
  const [renewCounter, setRenewCounter] = useState<{ wage: number; bonus: number; note: string } | null>(null);
  const parsedOfferWage = parseInt(offerWageStr, 10) || 0;
  const [offerYears, setOfferYears] = useState<number>(3);

  const mentors = isUserPlayer && player.age <= 21
    ? Object.values(state.players).filter(
        (p) => p.clubId === state.userClubId && !p.isYouth && p.age >= 26 && p.id !== player.id
      )
    : [];

  const caStars = caDisplay.exact ? starRating(caDisplay.exact) : caDisplay.range ? starRating((caDisplay.range[0] + caDisplay.range[1]) / 2) : null;
  const paStars = paInfo.exact ? starRating(paInfo.exact) : paInfo.range ? starRating((paInfo.range[0] + paInfo.range[1]) / 2) : null;

  const renderAttrValue = (val: number, attrKey: keyof PlayerAttributes) => {
    const delta = player.attrDeltas?.[attrKey] ?? 0;
    const attrDisp = getAttributeDisplay(val, player.scoutProgress, isUserPlayer, attrKey);
    if (attrDisp.unlockedExact) {
      return (
        <span className="flex items-center gap-1">
          {delta > 0 && (
            <span className="text-[10px] font-black text-emerald-400 flex items-center">
              <ArrowUpRight className="w-3 h-3" />+{delta}
            </span>
          )}
          {delta < 0 && (
            <span className="text-[10px] font-black text-rose-400 flex items-center">
              <ArrowDownRight className="w-3 h-3" />{delta}
            </span>
          )}
          <span className={`px-2 py-0.5 rounded text-xs font-bold border ${attrColor(val)}`}>
            {attrDisp.label}
          </span>
        </span>
      );
    }
    return (
      <span className="px-1.5 py-0.5 rounded text-[11px] font-medium text-slate-400 bg-slate-800/80 border border-slate-700">
        {attrDisp.label}
      </span>
    );
  };

  const radarAxes = [
    { label: '进攻', val: Math.round((player.attributes.finishing + player.attributes.composure) / 2) },
    { label: '组织', val: Math.round((player.attributes.passing + player.attributes.vision) / 2) },
    { label: '技术', val: Math.round((player.attributes.dribbling + player.attributes.firstTouch) / 2) },
    { label: '防守', val: Math.round((player.attributes.tackling + player.attributes.positioning) / 2) },
    { label: '体能', val: Math.round((player.attributes.stamina + player.attributes.strength) / 2) },
    { label: '速度', val: Math.round((player.attributes.pace + player.attributes.agility) / 2) }
  ];

  const displayRadarAxes = isScouted
    ? radarAxes
    : radarAxes.map((ax) => ({
        ...ax,
        val: player.scoutProgress === 0 ? 10 : Math.max(4, Math.min(20, Math.round(ax.val / 4) * 4))
      }));

  const radarPoints = displayRadarAxes
    .map((a, i) => {
      const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
      const r = (a.val / 20) * 38;
      return `${50 + Math.cos(angle) * r},${50 + Math.sin(angle) * r}`;
    })
    .join(' ');

  const values =
    player.valueHistory.length > 0
      ? player.valueHistory
      : [{ label: '当前', value: player.marketValue }];
  const maxVal = Math.max(...values.map((v) => v.value), 100_000);
  const minVal = Math.min(...values.map((v) => v.value)) * 0.85;
  const span = Math.max(1, maxVal - minVal);

  const chartCoords = values.map((pt, idx) => {
    const x = values.length === 1 ? 140 : 24 + (idx / (values.length - 1)) * 232;
    const y = 92 - ((pt.value - minVal) / span) * 68;
    return { x, y, ...pt };
  });
  const polylinePoints = chartCoords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="fixed inset-0 z-[60] bg-[#0b111e] flex flex-col overflow-hidden">
      <div className="w-full max-w-3xl mx-auto h-full flex flex-col overflow-hidden">
        {/* Club-colored Star Card Header with SVG Facepack & Rating Shield */}
        <div
          className="fm-preserve-dark px-4 pb-3.5 safe-modal-top border-b border-white/15 flex items-start justify-between gap-3 shrink-0"
          style={{
            background: `linear-gradient(135deg, ${club?.primaryColor ?? '#0f766e'}bb 0%, #0b111e 68%, #020617 100%)`
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <PlayerAvatar
                avatar={player.avatar}
                primaryColor={club?.primaryColor}
                secondaryColor={club?.secondaryColor}
                size="lg"
              />
              {!hideCA && isScouted && (
                <div className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-slate-950/90 border border-amber-400/70 text-[10px] font-black text-amber-300 shadow-lg">
                  {player.ca}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded border ${positionColor(
                    player.position
                  )}`}
                >
                  {player.primaryRole ? `${getDetailedRoleLabel(player.primaryRole)}(${player.primaryRole})` : positionLabel(player.position)}
                </span>
                <span className={`text-[10px] font-black px-1.5 py-0.5 rounded border ${condMeta.badgeClass}`}>
                  {condMeta.symbol} {condMeta.label}
                </span>
                <span className="text-xs text-slate-400">#{player.squadNumber}</span>
                {squadTier !== 'first' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                    {squadTier === 'u21' ? 'U21 预备队' : 'U18 梯队'}
                  </span>
                )}
                {player.loanFromClubId && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40">
                    租借加盟 ({state.clubs[player.loanFromClubId]?.shortName})
                  </span>
                )}
                {player.injuryDays > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
                    <HeartPulse className="w-3 h-3" /> {player.injuryType ?? '伤停'} {player.injuryDays}天
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-white mt-1 truncate">
                {player.name}
                {player.englishName && !isEnglish() && (
                  <span className="text-xs font-normal text-slate-400 ml-2">
                    {player.englishName}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1 flex-wrap">
                <span>{player.age}岁 · {player.nationality} · {player.squadStatus} ·</span>
                {club ? (
                  <button
                    onClick={() => onSelectClub(club.id)}
                    className="text-emerald-400 hover:underline font-bold"
                  >
                    {club.name} ›
                  </button>
                ) : (
                  <span>自由球员</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onComparePlayer && (
              <button
                onClick={() => onComparePlayer(player)}
                className="px-2.5 py-2 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center gap-1"
                title="双球员对比"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> 对比
              </button>
            )}
            {!isUserPlayer && onToggleShortlist && (
              <button
                onClick={() => onToggleShortlist(player.id)}
                className={`p-2 rounded-lg border text-xs font-bold ${
                  isShortlisted
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
                aria-label="加入转会关注列表"
                title="加入/移出转会关注列表"
              >
                <Star className={`w-4 h-4 ${isShortlisted ? 'fill-amber-400' : ''}`} />
              </button>
            )}
            {!isUserPlayer && (
              <button
                onClick={() => onToggleFollowPlayer(player.id)}
                className={`p-2 rounded-lg border text-xs font-bold ${
                  isFollowed
                    ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
                aria-label="关注新闻动态"
              >
                <Heart className={`w-4 h-4 ${isFollowed ? 'fill-rose-400' : ''}`} />
              </button>
            )}
            <button
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 border border-white/10"
              aria-label="关闭球员详情"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-slate-950/60 px-4 py-2 border-b border-slate-800 shrink-0">
          {(
            [
              ['attrs', '能力与雷达'],
              ['history', '历史数据与身价'],
              ['actions', '谈判与互动']
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setModalTab(k)}
              className={`py-1.5 rounded-lg text-xs font-bold transition ${
                modalTab === k ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 p-4 overflow-y-auto space-y-4">
          {/* KPI Strip (1..200 CA & Fog-of-War Hybrid PA + Delta Arrows) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/60">
              <div className="text-[11px] text-slate-400">
                {hideCA ? '综合战力评估' : '当前能力 CA (满200)'}
              </div>
              <div
                className={`text-base font-black flex items-center gap-1 mt-0.5 flex-wrap ${
                  isScouted ? caColorClass(player.ca) : 'text-slate-300'
                }`}
              >
                {hideCA ? (
                  <span className="text-sm">{isScouted ? formatCALabel(player.ca) : caDisplay.shortLabel}</span>
                ) : (
                  <>
                    {caDisplay.exact ? caDisplay.exact : caDisplay.shortLabel}
                    {(player.caDelta ?? 0) !== 0 && isScouted && (
                      <span className={`text-[11px] ${(player.caDelta ?? 0) > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {(player.caDelta ?? 0) > 0 ? `▲+${player.caDelta}` : `▼${player.caDelta}`}
                      </span>
                    )}
                    {caStars !== null && (
                      <span className="text-[11px] text-amber-400 flex items-center">
                        <Star className="w-3 h-3 fill-amber-400 mr-0.5" />
                        {caStars}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/60">
              <div className="text-[11px] text-slate-400">潜力评估 PA</div>
              <div className="text-sm font-black text-sky-400 flex items-center gap-1 mt-0.5">
                {paInfo.label}
                {!hidePA && paStars && (
                  <span className="text-[11px] text-amber-400 flex items-center">
                    <Sparkles className="w-3 h-3 mr-0.5" />
                    {paStars}
                  </span>
                )}
              </div>
              <div className="text-[9px] text-slate-400 leading-tight mt-0.5">{paInfo.subLabel}</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/60">
              <div className="text-[11px] text-slate-400">市场身价</div>
              <div className="text-sm font-bold text-white mt-0.5 flex items-center gap-1 flex-wrap">
                <span>{formatMoney(player.marketValue)}</span>
                {(player.valueDelta ?? 0) !== 0 && (
                  <span className={`text-[10px] font-bold ${(player.valueDelta ?? 0) > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {(player.valueDelta ?? 0) > 0 ? `▲+${formatMoney(player.valueDelta!)}` : `▼-${formatMoney(Math.abs(player.valueDelta!))}`}
                  </span>
                )}
              </div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/60">
              <div className="text-[11px] text-slate-400">周薪 / 合同</div>
              <div className="text-xs font-semibold text-slate-200 mt-0.5">{formatWage(player.wage)}</div>
              <div className="text-[10px] text-slate-400">至 {player.contractEndSeason} 年底</div>
            </div>
          </div>

          {!isScouted && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-center justify-between gap-3">
              <div className="text-xs text-amber-200">
                球探了解度 <span className="font-bold">{player.scoutProgress}%</span>，考察完成后将缩小 PA 评估区间（球探网络 Lv.5 解锁精确 PA）。
              </div>
              <button
                onClick={() => onScout(player.id)}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs shrink-0 flex items-center gap-1"
              >
                <Binoculars className="w-3.5 h-3.5" /> 考察
              </button>
            </div>
          )}

          {modalTab === 'attrs' && (
            <>
              {/* Prominent Contract & Salary Card */}
              {(() => {
                const yearsLeft = Math.max(0, player.contractEndSeason - state.season);
                const badgeCls =
                  yearsLeft <= 1
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : yearsLeft === 2
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
                return (
                  <div className="rounded-xl p-3 bg-slate-900 border border-slate-700/80 flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
                    <div className="flex items-center gap-3 flex-wrap">
                      <div>
                        <div className="text-[10px] text-slate-400">当前合同到期</div>
                        <div className="text-sm font-black text-white flex items-center gap-1.5">
                          <span>{player.contractEndSeason}年6月</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${badgeCls}`}>
                            {yearsLeft <= 0 ? '即将到期' : `剩 ${yearsLeft} 年`}
                          </span>
                        </div>
                      </div>
                      <div className="h-7 w-px bg-slate-700/80 hidden sm:block" />
                      <div>
                        <div className="text-[10px] text-slate-400">当前周薪</div>
                        <div className="text-sm font-black text-amber-300">{formatWage(player.wage)}</div>
                      </div>
                      <div className="h-7 w-px bg-slate-700/80 hidden sm:block" />
                      <div>
                        <div className="text-[10px] text-slate-400">市场身价</div>
                        <div className="text-sm font-black text-emerald-300">{formatMoney(player.marketValue)}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-slate-300 font-semibold">
                        定位：{player.squadStatus}
                      </span>
                      {isUserPlayer && (
                        <button
                          onClick={() => setModalTab('actions')}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          续约/操作 ›
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="bg-slate-800/40 rounded-xl p-3 border border-slate-800 flex items-center gap-4">
                <svg viewBox="-18 -8 136 116" className="w-32 h-28 shrink-0">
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
                      stroke="rgba(148,163,184,0.22)"
                      strokeWidth="0.8"
                    />
                  ))}
                  <polygon
                    points={radarPoints}
                    fill="rgba(16,185,129,0.28)"
                    stroke="#10b981"
                    strokeWidth="1.5"
                  />
                  {radarAxes.map((ax, i) => {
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
                        fontWeight="600"
                      >
                        {ax.label}
                      </text>
                    );
                  })}
                </svg>

                <div className="flex-1 space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-slate-300 flex items-center gap-1">
                          <Activity className="w-3 h-3 text-emerald-400" />
                          体能
                        </span>
                        <span className="text-emerald-400 font-black">{player.fitness}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${player.fitness}%` }} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-slate-300">士气</span>
                        <span className="text-sky-400 font-black">{player.morale}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
                        <div className="h-full bg-sky-500 rounded-full transition-all" style={{ width: `${player.morale}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    本季：{player.seasonStats.appearances}场 · {player.seasonStats.goals}球{' '}
                    {player.seasonStats.assists}助 · xG {player.seasonStats.xgSum.toFixed(1)} · 均分{' '}
                    {getAvgRating(player)}
                  </div>
                </div>
              </div>

              {!isUserPlayer && !isScouted && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-center justify-between gap-2">
                  <div className="text-xs text-amber-200 leading-relaxed">
                    <span className="font-bold">球探迷雾未解开</span>：当前考察进度 {player.scoutProgress}%，具体 CA、PA 及 25 项分项属性暂为估算区间或待探明，派遣球探跟踪后可逐项解锁。
                  </div>
                  <button
                    onClick={() => onScout(player.id)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shrink-0"
                  >
                    立即考察
                  </button>
                </div>
              )}

              {scoutReport && (
                <div className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                      <Binoculars className="w-3.5 h-3.5" />
                      球探评价报告 · 评级 {scoutReport.grade} (优先级 {scoutReport.priorityScore}分)
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {scoutReport.scoutName} · {scoutReport.date}
                    </span>
                  </div>
                  <div className="text-xs text-white font-bold">{scoutReport.headlineVerdict}</div>
                  <div className="text-[11px] text-slate-300 leading-relaxed">
                    {scoutReport.squadComparisonNote}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2 space-y-0.5">
                      <div className="font-bold text-emerald-300">核心优势</div>
                      {scoutReport.strengths.map((s, i) => (
                        <div key={i} className="text-slate-300">• {s}</div>
                      ))}
                    </div>
                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2 space-y-0.5">
                      <div className="font-bold text-amber-300">潜在隐忧</div>
                      {scoutReport.concerns.map((c, i) => (
                        <div key={i} className="text-slate-300">• {c}</div>
                      ))}
                    </div>
                  </div>
                  <div className="text-[11px] text-sky-300 font-semibold">
                    建议心理价位上限：{formatMoney(scoutReport.recommendedMaxBid)}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {ATTR_GROUPS.map((group) => (
                  <div
                    key={group.title}
                    className="bg-slate-800/40 rounded-xl p-2.5 border border-slate-800 space-y-1.5"
                  >
                    <div className="text-[11px] font-bold text-slate-400 mb-1">{group.title}</div>
                    {group.items.map((item) => (
                      <div key={item.key} className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">{item.label}</span>
                        {renderAttrValue(player.attributes[item.key], item.key)}
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              <PitchPositionMatrix players={[player]} compactSinglePlayer={player} />

              {/* Position Retraining / Conversion System */}
              {isUserPlayer && player.position !== 'GK' && (
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> 球员新位置专项改造培养
                    </span>
                    {player.trainingTargetRole && (
                      <button
                        onClick={() => {
                          let msg = '';
                          onCommitState((d) => {
                            msg = assignPositionTraining(d, player.id, null).message;
                          }, msg || '已取消位置改造计划');
                        }}
                        className="text-[10px] text-rose-400 font-semibold hover:underline"
                      >
                        停止当前改造
                      </button>
                    )}
                  </div>
                  {player.trainingTargetRole && (
                    <div className="bg-slate-950/70 rounded-lg p-2 border border-emerald-500/30 space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-white font-bold">
                          正在改踢：{getDetailedRoleLabel(player.trainingTargetRole)} ({player.trainingTargetRole})
                        </span>
                        <span className="text-emerald-400 font-bold">
                          熟练度 {player.roleProficiency?.[player.trainingTargetRole] ?? 35}% / 88%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${player.roleProficiency?.[player.trainingTargetRole] ?? 35}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400">
                        每日预计进展 +
                        {getNewPositionTrainingDailyRate(
                          player,
                          player.trainingTargetRole,
                          getClubStaffBonuses(state, userClub.id).positionTrainingBonus,
                          userClub.facilities.trainingLevel
                        ).toFixed(2)}
                        %（受年龄、决断/投入与教练团队影响）
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <select
                      value={player.trainingTargetRole ?? ''}
                      onChange={(e) => {
                        const role = e.target.value as DetailedRole;
                        if (!role) return;
                        let res = { ok: false, message: '' };
                        onCommitState((d) => {
                          res = assignPositionTraining(d, player.id, role);
                        }, `已设置 ${player.name} 学习 ${role}`);
                        void res;
                      }}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs outline-none"
                    >
                      <option value="">选择培养目标新位置...</option>
                      {TRAINABLE_ROLES.map((item) => {
                        const prof = player.roleProficiency?.[item.role] ?? 30;
                        return (
                          <option key={item.role} value={item.role} disabled={prof >= 92}>
                            {item.label}（当前熟练 {prof}%{prof >= 92 ? ' · 已精通' : ''}）
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              )}
            </>
          )}

          {modalTab === 'history' && (
            <div className="space-y-4">
              {/* Career Achievement Milestones Summary (Req #9!) */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Trophy className="w-4 h-4" /> 生涯总计成就里程碑档案
                </div>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">生涯总出场</div>
                    <div className="font-black text-white mt-0.5">{player.careerTotals?.appearances ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">生涯总进球</div>
                    <div className="font-black text-emerald-400 mt-0.5">{player.careerTotals?.goals ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">生涯总助攻</div>
                    <div className="font-black text-sky-400 mt-0.5">{player.careerTotals?.assists ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">全场MVP</div>
                    <div className="font-black text-amber-300 mt-0.5">{player.careerTotals?.motmCount ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">入选周最佳阵</div>
                    <div className="font-black text-emerald-300 mt-0.5">{player.careerTotals?.totwCount ?? 0}次</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">月最佳荣誉</div>
                    <div className="font-black text-sky-300 mt-0.5">{player.careerTotals?.potmCount ?? 0}次</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">总零封场次</div>
                    <div className="font-black text-white mt-0.5">{player.careerTotals?.cleanSheets ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">个人重大奖杯</div>
                    <div className="font-black text-amber-400 mt-0.5">{player.careerTotals?.trophies ?? 0}</div>
                  </div>
                </div>
              </div>

              {/* Categorized & Compact Player Awards Showcase */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-400" /> 个人获奖分类奖杯柜 ({player.awardsWon?.length ?? 0})
                  </span>
                  {(player.awardsWon?.length ?? 0) > 0 && (
                    <button
                      onClick={() => setShowAwardDetails((v) => !v)}
                      className="text-[10px] text-sky-400 font-semibold hover:underline"
                    >
                      {showAwardDetails ? '收起流水' : '查看近期流水'}
                    </button>
                  )}
                </div>
                {(player.awardsWon?.length ?? 0) === 0 ? (
                  <div className="text-xs text-slate-500 py-3 text-center">
                    暂无个人周期/年度评奖入选记录，持续赛场高分即可冲击周最佳、POTM 与金球奖榜单！
                  </div>
                ) : (
                  (() => {
                    const buckets: Record<string, { label: string; icon: string; count: number; bestRank: number; color: string }> = {};
                    for (const aw of player.awardsWon!) {
                      let key = aw.awardId;
                      let label = aw.awardName;
                      let icon = '🏅';
                      let color = 'bg-slate-950/70 border-slate-700 text-slate-200';
                      if (aw.awardId === 'ballon_dor') {
                        key = 'ballon_dor';
                        label = aw.rank === 1 ? '金球奖冠军' : '金球奖前三';
                        icon = '🥇';
                        color = 'bg-amber-500/20 border-amber-400/60 text-amber-300';
                      } else if (aw.awardId === 'golden_shoe') {
                        key = 'golden_shoe';
                        label = '欧洲金靴';
                        icon = '⚽';
                        color = 'bg-amber-500/20 border-amber-400/50 text-amber-200';
                      } else if (aw.awardId === 'yashin') {
                        key = 'yashin';
                        label = '雅辛奖';
                        icon = '🧤';
                        color = 'bg-amber-500/15 border-amber-400/40 text-amber-300';
                      } else if (aw.awardId === 'pots') {
                        key = aw.rank === 1 ? 'pots_mvp' : 'tots';
                        label = aw.rank === 1 ? '赛季最佳MVP' : '赛季最佳11人';
                        icon = '🏆';
                        color = 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';
                      } else if (aw.awardId === 'potm') {
                        key = 'potm';
                        label = '月度最佳 (POTM)';
                        icon = '🌟';
                        color = 'bg-sky-500/15 border-sky-500/40 text-sky-300';
                      } else if (aw.awardId === 'totw') {
                        key = aw.rank === 1 ? 'potw' : 'totw';
                        label = aw.rank === 1 ? '周最佳球员' : '周最佳11人';
                        icon = aw.rank === 1 ? '⭐' : '🏅';
                        color = 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200';
                      }
                      if (!buckets[key]) {
                        buckets[key] = { label, icon, count: 0, bestRank: aw.rank, color };
                      }
                      buckets[key].count += 1;
                      buckets[key].bestRank = Math.min(buckets[key].bestRank, aw.rank);
                    }
                    const summaryList = Object.values(buckets);
                    return (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {summaryList.map((b, i) => (
                            <div
                              key={i}
                              className={`p-2 rounded-xl border flex items-center justify-between text-xs ${b.color}`}
                            >
                              <span className="font-bold truncate">
                                {b.icon} {b.label}
                              </span>
                              <span className="font-black text-sm ml-1 shrink-0">×{b.count}</span>
                            </div>
                          ))}
                        </div>
                        {showAwardDetails && (
                          <div className="space-y-1 pt-1 border-t border-slate-800 max-h-40 overflow-y-auto">
                            {player.awardsWon!.slice(0, 8).map((aw) => (
                              <div key={aw.id} className="p-2 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px] flex justify-between gap-2">
                                <span className="text-slate-200 truncate">
                                  {aw.awardName}（第{aw.rank}名 · {aw.score}分）
                                </span>
                                <span className="text-slate-500 shrink-0">{aw.date}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
              <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-emerald-400" /> 历史身价走势图
                  </span>
                  <span className="text-emerald-400 font-bold">当前 {formatMoney(player.marketValue)}</span>
                </div>
                <svg viewBox="0 0 280 115" className="w-full h-36 bg-slate-950/60 rounded-lg">
                  <line x1="20" y1="24" x2="260" y2="24" stroke="rgba(148,163,184,0.15)" strokeDasharray="3 3" />
                  <line x1="20" y1="58" x2="260" y2="58" stroke="rgba(148,163,184,0.15)" strokeDasharray="3 3" />
                  <line x1="20" y1="92" x2="260" y2="92" stroke="rgba(148,163,184,0.25)" />
                  {chartCoords.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={polylinePoints}
                    />
                  )}
                  {chartCoords.map((pt, idx) => (
                    <g key={idx}>
                      <circle cx={pt.x} cy={pt.y} r="3.5" fill="#10b981" stroke="#0f172a" strokeWidth="1.5" />
                      <text x={pt.x} y={pt.y - 7} textAnchor="middle" fontSize="7" fill="currentColor" className="text-emerald-300" fontWeight="bold">
                        {formatMoney(pt.value).replace('€', '')}
                      </text>
                      <text x={pt.x} y="106" textAnchor="middle" fontSize="7.5" fill="currentColor" className="text-slate-400">
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>

              <div className="bg-slate-800/40 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3 py-2.5 border-b border-slate-800 text-xs font-bold text-white flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-sky-400" /> 生涯历年赛季数据明细
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800 bg-slate-950/40">
                        <th className="py-2 pl-3 text-left">赛季</th>
                        <th className="py-2 text-left">俱乐部</th>
                        <th className="py-2 text-center">出场</th>
                        <th className="py-2 text-center">进球</th>
                        <th className="py-2 text-center">助攻</th>
                        <th className="py-2 pr-3 text-right">均分</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      <tr className="bg-emerald-500/10 font-semibold">
                        <td className="py-2 pl-3 text-emerald-300">
                          {state.season}/{String(state.season + 1).slice(-2)}*
                        </td>
                        <td className="py-2 text-white">{club?.shortName ?? '自由'}</td>
                        <td className="py-2 text-center text-slate-200">{player.seasonStats.appearances}</td>
                        <td className="py-2 text-center text-emerald-400">{player.seasonStats.goals}</td>
                        <td className="py-2 text-center text-sky-400">{player.seasonStats.assists}</td>
                        <td className="py-2 pr-3 text-right text-amber-300">{getAvgRating(player)}</td>
                      </tr>
                      {[...player.careerHistory].reverse().map((row, i) => (
                        <tr key={i}>
                          <td className="py-2 pl-3 text-slate-400">
                            {row.season}/{String(row.season + 1).slice(-2)}
                          </td>
                          <td className="py-2 text-slate-300">{row.clubName}</td>
                          <td className="py-2 text-center text-slate-300">{row.appearances}</td>
                          <td className="py-2 text-center text-slate-200">{row.goals}</td>
                          <td className="py-2 text-center text-slate-200">{row.assists}</td>
                          <td className="py-2 pr-3 text-right text-slate-300">{row.avgRating.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {modalTab === 'actions' && (
            <div className="space-y-3">
              {isUserPlayer ? (
                <>
                  {/* 1-on-1 Player Talk (Non-matchday interaction!) */}
                  <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800 space-y-2">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4 text-sky-400" /> 更衣室一对一谈话
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <button
                        onClick={() => onTalk(player.id, 'praise')}
                        className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold"
                      >
                        表扬表现
                      </button>
                      <button
                        onClick={() => onTalk(player.id, 'encourage')}
                        className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold"
                      >
                        鼓励训练
                      </button>
                      <button
                        onClick={() => onTalk(player.id, 'promise_time')}
                        className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold"
                      >
                        承诺轮换
                      </button>
                    </div>
                  </div>

                  {/* Mentoring assignment for young stars */}
                  {mentors.length > 0 && (
                    <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800 space-y-2 text-xs">
                      <div className="font-bold text-purple-300 flex items-center gap-1.5">
                        <Users className="w-4 h-4" /> 老将传帮带（Mentoring）
                      </div>
                      <select
                        value={player.mentoredByPlayerId ?? ''}
                        onChange={(e) => {
                          if (e.target.value) onAssignMentor(e.target.value, player.id);
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white outline-none"
                      >
                        <option value="">选择一位老将导师（≥26岁）指导该新星...</option>
                        {mentors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}（{m.age}岁 · 领导力 {m.attributes.leadership}）
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Loan Buyout Option if currently on loan */}
                  {player.loanFromClubId && player.loanBuyOptionFee && (
                    <button
                      onClick={() => onExerciseBuyout(player.id)}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
                    >
                      激活买断条款：以 {formatMoney(player.loanBuyOptionFee)} 永久签下
                    </button>
                  )}

                  {/* Squad Tier Dispatch: First Team / U21 / U18 */}
                  <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">梯队编排与人员调度</span>
                      <span className="text-[11px] text-purple-300">
                        当前：{squadTier === 'first' ? '一线队' : squadTier === 'u21' ? 'U21 预备队' : 'U18 青年梯队'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {squadTier !== 'first' && (
                        <button
                          onClick={() => onPromoteYouth(player.id)}
                          className="py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center justify-center gap-1"
                        >
                          <Award className="w-3.5 h-3.5" /> 升一线队
                        </button>
                      )}
                      {squadTier !== 'u21' && (
                        <button
                          onClick={() =>
                            onCommitState(
                              (d) => demotePlayerToTier(d, player.id, 'u21'),
                              squadTier === 'u18'
                                ? `已将 ${player.name} 提拔晋升至 U21 预备队`
                                : `已将 ${player.name} 调往 U21 预备队`
                            )
                          }
                          className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-bold"
                        >
                          {squadTier === 'u18' ? '晋升 U21' : '下放 U21'}
                        </button>
                      )}
                      {player.age <= 19 && squadTier !== 'u18' && (
                        <button
                          onClick={() =>
                            onCommitState(
                              (d) => demotePlayerToTier(d, player.id, 'u18'),
                              `已将 ${player.name} 下放至 U18 青年梯队`
                            )
                          }
                          className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-purple-300 font-bold"
                        >
                          下放 U18
                        </button>
                      )}
                    </div>
                    {!player.loanOriginalClubId && (
                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        <div className="text-[11px] text-slate-400">
                          提前解除合同（需支付违约金{' '}
                          <span className="text-rose-300 font-bold">
                            {formatMoney(getPlayerSeveranceFee(state, player))}
                          </span>
                          ）
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            let ok = false;
                            onCommitState(
                              (d) => {
                                const res = releasePlayerWithSeverance(d, player.id);
                                ok = res.ok;
                                return res;
                              },
                              `已与 ${player.name} 解除合同`
                            );
                            if (ok) onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold shrink-0"
                        >
                          解约离队
                        </button>
                      </div>
                    )}
                  </div>

                  {!player.isYouth && (
                    <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
                          <FileSignature className="w-4 h-4 text-emerald-400" /> 续约与挂牌
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => onToggleTransferList(player.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                              player.transferListed
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {player.transferListed ? '已挂牌出售' : '挂牌出售'}
                          </button>
                          <button
                            onClick={() => onToggleLoanList(player.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                              player.loanListed
                                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {player.loanListed ? '已挂牌外租' : '挂牌外租练级'}
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2.5 text-xs">
                        <DualBidControl
                          label="续约周薪报价 (€)"
                          value={parsedOfferWage}
                          onChange={(v) => setOfferWageStr(String(v))}
                          min={2_000}
                          max={Math.max(100_000, Math.round((fairWage * 2.5) / 1_000) * 1_000)}
                          step={1_000}
                          formatDisplay={formatWage}
                          unitHint="€/周"
                          presets={[
                            { label: '最低要求', value: Math.round((fairWage * 0.85) / 1_000) * 1_000 },
                            { label: '公平估值', value: fairWage },
                            { label: '+15%', value: Math.round((fairWage * 1.15) / 1_000) * 1_000 }
                          ]}
                        />
                        <DualBidControl
                          label="续约合同年限"
                          value={offerYears}
                          onChange={setOfferYears}
                          min={1}
                          max={5}
                          step={1}
                          strictMax
                          formatDisplay={(v) => `${v} 年`}
                          unitHint="年"
                          presets={[
                            { label: '2年', value: 2 },
                            { label: '3年', value: 3 },
                            { label: '4年', value: 4 }
                          ]}
                        />
                        <DualBidControl
                          label="续约签字费 (€ · 可有效换取降薪)"
                          value={signingBonus}
                          onChange={(v) => setSigningBonus(v)}
                          min={0}
                          max={Math.max(5_000_000, Math.round(player.marketValue * 0.15 / 100_000) * 100_000)}
                          step={100_000}
                          formatDisplay={formatMoney}
                          unitHint="€"
                          presets={[
                            { label: '无签字费', value: 0 },
                            { label: '€50万', value: 500_000 },
                            { label: '€200万', value: 2_000_000 }
                          ]}
                        />
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-300">承诺队内定位</div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {(['核心主力', '重要轮换', '替补球员', '未来新星'] as Player['squadStatus'][]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setPromisedStatus(st)}
                                className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
                                  promisedStatus === st
                                    ? 'bg-emerald-600/25 border-emerald-400 text-emerald-300'
                                    : 'bg-slate-900 border-slate-700 text-slate-400'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                        {renewCounter && (
                          <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/45 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                            <span className="min-w-0 leading-snug">{renewCounter.note}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setOfferWageStr(String(renewCounter.wage));
                                setSigningBonus(renewCounter.bonus);
                                setRenewCounter(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-amber-500 text-slate-950 font-black shrink-0"
                            >
                              接受还价
                            </button>
                          </div>
                        )}
                      </div>
                      {(() => {
                        const baseFloor = Math.max(fairWage * 0.85, player.wage * 0.9);
                        const bonusOffset = (signingBonus / Math.max(1, offerYears * 52)) * 0.85;
                        const rank: Record<Player['squadStatus'], number> = { 核心主力: 3, 重要轮换: 2, 替补球员: 1, 未来新星: 0 };
                        const rd = (rank[promisedStatus] ?? 1) - (rank[player.squadStatus] ?? 1);
                        const rMult = rd > 0 ? Math.max(0.88, 1 - rd * 0.05) : rd < 0 ? Math.min(1.14, 1 + Math.abs(rd) * 0.05) : 1.0;
                        const yMult = offerYears >= 4 ? 0.95 : offerYears === 1 ? 1.06 : 1.0;
                        const estMin = Math.max(1_500, Math.round(((baseFloor * rMult * yMult) - bonusOffset) / 1_000) * 1_000);
                        return (
                          <button
                            onClick={() => {
                              const res = onRenewContract(player.id, parsedOfferWage, offerYears, {
                                signingBonus,
                                promisedStatus
                              });
                              if (res && !res.ok && res.counterWage) {
                                setRenewCounter({
                                  wage: res.counterWage,
                                  bonus: res.counterBonus ?? signingBonus,
                                  note: `经纪人还价：周薪 ${formatWage(res.counterWage)} · 签字费 ${formatMoney(res.counterBonus ?? signingBonus)}`
                                });
                              } else {
                                setRenewCounter(null);
                              }
                            }}
                            className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                          >
                            提交续约合同（{formatWage(parsedOfferWage)} · 预估底线 {formatWage(estMin)}）
                          </button>
                        );
                      })()}
                    </div>
                  )}
                </>
              ) : player.clubId === null ? (
                <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800 space-y-3">
                  <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> 自由球员免签谈判（免转会费）
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <DualBidControl
                      label="提供周薪报价 (€)"
                      value={parsedOfferWage}
                      onChange={(v) => setOfferWageStr(String(v))}
                      min={2_000}
                      max={Math.max(100_000, Math.round((fairWage * 2.5) / 1_000) * 1_000)}
                      step={1_000}
                      formatDisplay={formatWage}
                      unitHint="€/周"
                      presets={[
                        { label: '0.85x', value: Math.round((fairWage * 0.85) / 1_000) * 1_000 },
                        { label: '公平估值', value: fairWage }
                      ]}
                    />
                    <DualBidControl
                      label="签约年限"
                      value={offerYears}
                      onChange={setOfferYears}
                      min={1}
                      max={4}
                      step={1}
                      strictMax
                      formatDisplay={(v) => `${v} 年`}
                      unitHint="年"
                    />
                  </div>
                  <button
                    onClick={() => onSignFree(player.id, parsedOfferWage, offerYears)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
                  >
                    免费签下 {player.name}（{formatWage(parsedOfferWage)}）
                  </button>
                </div>
              ) : isRivalClub ? (
                <div className="bg-rose-500/15 rounded-xl p-3.5 border border-rose-500/40 space-y-2 text-xs">
                  <div className="font-black text-rose-400">
                    ⛔ 德比死敌封锁协议（禁止直接转会/租借）
                  </div>
                  <div className="text-slate-300 leading-relaxed">
                    {club?.name ?? '对方俱乐部'} 与 {userClub.name} 存在同城/百年死敌恩怨，双方董事会及球员团队均严词拒绝直接转会或租借往来。
                  </div>
                </div>
              ) : (
                <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800 space-y-2.5">
                  <div className="text-xs text-slate-300">
                    向 {club?.name} 开启多轮正式谈判（支持基础转会费、浮动条款、二次分成及租借买断协议）：
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setNegModalOpen('transfer')}
                      className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Handshake className="w-4 h-4" /> 转会谈判
                    </button>
                    <button
                      onClick={() => setNegModalOpen('loan')}
                      className="py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Handshake className="w-4 h-4" /> 租借谈判
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {negModalOpen && (
        <TransferNegotiationModal
          player={player}
          state={state}
          initialMode={negModalOpen}
          onClose={() => setNegModalOpen(null)}
          onCommitState={(mutator, msg) => {
            onCommitState(mutator, msg);
          }}
        />
      )}
    </div>
  );
};
