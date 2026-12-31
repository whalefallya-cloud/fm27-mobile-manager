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
import { boardDecisionAttitudes, BOARD_FACTION_LABELS } from '../engine/managerReputationEngine';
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
import { useLang, tL, displayClubName, displayPlayerName, displayClubString, type LanguageCode } from '../i18n';
import { displayCountry, ROLE_EN, POSITION_EN, displaySquadStatus } from '../i18n/gameLabels';
import { pushBackHandler } from '../utils/nativeDisplay';
import {
  assignPositionTraining,
  changePlayerSquadStatus,
  demotePlayerToTier,
  getPlayerSeveranceFee,
  releasePlayerWithSeverance
} from '../engine/seasonEngine';
import { areArchRivals } from '../engine/rivalryAndAgentEngine';
import { playerPersonaLine, talkContext, visibleAttrGroups } from '../engine/playerPersona';
import {
  SQUAD_STATUSES,
  SQUAD_STATUS_EXPECTATIONS,
  SQUAD_STATUS_RANK,
  summarizePlayingTime
} from '../engine/squadStatusEngine';
import { PitchPositionMatrix, ROLE_KEY_ATTRIBUTES } from './PitchPositionMatrix';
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

function getConditionLabelEn(level: number): string {
  switch (level) {
    case 5: return 'Peak Form';
    case 4: return 'Good Form';
    case 2: return 'Poor Form';
    case 1: return 'Slump';
    default: return 'Steady';
  }
}

function getVerbalGradeEn(ca: number): string {
  if (ca >= 180) return 'World Class';
  if (ca >= 165) return 'European Elite';
  if (ca >= 150) return 'Top Starter';
  if (ca >= 135) return 'Top-5 League';
  if (ca >= 120) return 'Squad Rotation';
  if (ca >= 100) return 'Backup Depth';
  return 'Youth / Reserve';
}

function displayCAShortModal(
  caDisp: ReturnType<typeof getCADisplay>,
  playerCa: number,
  hideCA: boolean,
  lang: LanguageCode
): string {
  if (lang !== 'en') {
    if (hideCA) return caDisp.unlockedExact ? formatCALabel(playerCa) : caDisp.shortLabel;
    return caDisp.exact ? String(caDisp.exact) : caDisp.shortLabel;
  }
  if (!caDisp.unlockedExact) return caDisp.range ? `${caDisp.range[0]}-${caDisp.range[1]}` : 'Unscouted';
  return hideCA ? getVerbalGradeEn(playerCa) : String(caDisp.exact ?? playerCa);
}

function displayPADispModal(
  paInfo: ReturnType<typeof getPADisplay>,
  scoutingLevel: number,
  isScouted: boolean,
  lang: LanguageCode
): { label: string; subLabel: string } {
  if (lang !== 'en') return { label: paInfo.label, subLabel: paInfo.subLabel };
  if (paInfo.label === 'PA 已隐藏') {
    return { label: 'Hidden', subLabel: 'PA hidden by setting — judge by ratings & growth' };
  }
  if (paInfo.label === '未探明') {
    return { label: 'Unscouted', subLabel: 'Scout this player to estimate potential range' };
  }
  if (!isScouted || scoutingLevel <= 2) {
    return {
      label: paInfo.label,
      subLabel: scoutingLevel <= 2 ? 'Wide estimate (upgrade scouting to narrow range)' : 'Scouting in progress'
    };
  }
  if (scoutingLevel === 3 || scoutingLevel === 4) {
    return {
      label: paInfo.label,
      subLabel: `Scouting Lv.${scoutingLevel} estimate (Lv.5 unlocks exact PA)`
    };
  }
  return { label: paInfo.label, subLabel: 'Exact PA unlocked by Lv.5 scouting network' };
}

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
  const lang = useLang();
  const [modalTab, setModalTab] = useState<'attrs' | 'history' | 'actions'>('attrs');
  const [highlightedRole, setHighlightedRole] = useState<DetailedRole | null>(
    player.primaryRole ?? null
  );
  React.useEffect(() => {
    setHighlightedRole(player.primaryRole ?? null);
  }, [player.id, player.primaryRole]);
  const highlightedSpec = highlightedRole ? ROLE_KEY_ATTRIBUTES[highlightedRole] : null;
  const keyAttrSet = React.useMemo(
    () => new Set<keyof PlayerAttributes>(highlightedSpec?.key ?? []),
    [highlightedSpec]
  );
  const importantAttrSet = React.useMemo(
    () => new Set<keyof PlayerAttributes>(highlightedSpec?.important ?? []),
    [highlightedSpec]
  );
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
    { label: tL(lang, '进攻', 'Attack'), val: Math.round((player.attributes.finishing + player.attributes.composure) / 2) },
    { label: tL(lang, '组织', 'Playmaking'), val: Math.round((player.attributes.passing + player.attributes.vision) / 2) },
    { label: tL(lang, '技术', 'Technique'), val: Math.round((player.attributes.dribbling + player.attributes.firstTouch) / 2) },
    { label: tL(lang, '防守', 'Defense'), val: Math.round((player.attributes.tackling + player.attributes.positioning) / 2) },
    { label: tL(lang, '体能', 'Fitness'), val: Math.round((player.attributes.stamina + player.attributes.strength) / 2) },
    { label: tL(lang, '速度', 'Pace'), val: Math.round((player.attributes.pace + player.attributes.agility) / 2) }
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

  const rawValues =
    player.valueHistory.length > 0
      ? player.valueHistory
      : [{ label: tL(lang, '当前', 'Now'), value: player.marketValue }];
  const values =
    rawValues[rawValues.length - 1].value === player.marketValue
      ? rawValues
      : [...rawValues, { label: tL(lang, '当前', 'Now'), value: player.marketValue }];
  const paDisplay = displayPADispModal(paInfo, userClub.facilities.scoutingLevel, isScouted, lang);
  const maxVal = Math.max(...values.map((v) => v.value), 100_000);
  const minVal = Math.min(...values.map((v) => v.value)) * 0.85;
  const span = Math.max(1, maxVal - minVal);

  const chartCoords = values.map((pt, idx) => {
    const x = values.length === 1 ? 140 : 24 + (idx / (values.length - 1)) * 232;
    const y = Math.max(18, Math.min(92, 92 - ((pt.value - minVal) / span) * 68));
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
                playerKey={player.englishName ?? player.name}
                playerId={player.id}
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
                  {player.primaryRole
                    ? lang === 'en'
                      ? `${ROLE_EN[player.primaryRole]} (${player.primaryRole})`
                      : `${getDetailedRoleLabel(player.primaryRole)}(${player.primaryRole})`
                    : lang === 'en'
                      ? POSITION_EN[player.position]
                      : positionLabel(player.position)}
                </span>
                <span className={`text-[10px] font-black px-1.5 py-0.5 rounded border ${condMeta.badgeClass}`}>
                  {condMeta.symbol} {lang === 'en' ? getConditionLabelEn(condMeta.level) : condMeta.label}
                </span>
                <span className="text-xs text-slate-400">#{player.squadNumber}</span>
                {squadTier !== 'first' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                    {squadTier === 'u21' ? tL(lang, 'U21 预备队', 'U21 Reserves') : tL(lang, 'U18 梯队', 'U18 Youth')}
                  </span>
                )}
                {player.loanFromClubId && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40">
                    {tL(
                      lang,
                      `租借加盟 (${state.clubs[player.loanFromClubId]?.shortName})`,
                      `On loan (${displayClubName(state.clubs[player.loanFromClubId], true, lang)})`
                    )}
                  </span>
                )}
                {player.injuryDays > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
                    <HeartPulse className="w-3 h-3" /> {tL(lang, `${player.injuryType ?? '伤停'} ${player.injuryDays}天`, `Injured ${player.injuryDays}d`)}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-white mt-1 truncate">
                {displayPlayerName(player, lang)}
                {player.englishName && lang !== 'en' && (
                  <span className="text-xs font-normal text-slate-400 ml-2">
                    {player.englishName}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1 flex-wrap">
                <span>
                  {tL(lang, `${player.age}岁`, `${player.age}y`)} · {displayCountry(player.nationality, lang)} ·{' '}
                  {displaySquadStatus(player.squadStatus, lang)} ·
                </span>
                {club ? (
                  <button
                    onClick={() => onSelectClub(club.id)}
                    className="text-emerald-400 hover:underline font-bold"
                  >
                    {displayClubName(club, false, lang)} ›
                  </button>
                ) : (
                  <span>{tL(lang, '自由球员', 'Free Agent')}</span>
                )}
              </p>
              <p className="text-[11px] text-amber-200/90 mt-1 leading-snug">
                {playerPersonaLine(state, player, lang)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onComparePlayer && (
              <button
                onClick={() => onComparePlayer(player)}
                className="px-2.5 py-2 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center gap-1"
                title={tL(lang, '双球员对比', 'Compare players')}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> {tL(lang, '对比', 'Compare')}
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
                aria-label={tL(lang, '加入转会关注列表', 'Toggle transfer shortlist')}
                title={tL(lang, '加入/移出转会关注列表', 'Add or remove from shortlist')}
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
                aria-label={tL(lang, '关注新闻动态', 'Follow player news')}
              >
                <Heart className={`w-4 h-4 ${isFollowed ? 'fill-rose-400' : ''}`} />
              </button>
            )}
            <button
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 border border-white/10"
              aria-label={tL(lang, '关闭球员详情', 'Close player profile')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-slate-950/60 px-4 py-2 border-b border-slate-800 shrink-0">
          {(
            [
              ['attrs', tL(lang, '能力与雷达', 'Attributes')],
              ['history', tL(lang, '历史数据与身价', 'Career & Value')],
              ['actions', tL(lang, '谈判与互动', 'Actions')]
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
                {hideCA ? tL(lang, '综合战力评估', 'Ability Grade') : tL(lang, '当前能力 CA (满200)', 'Current Ability (CA)')}
              </div>
              <div
                className={`text-base font-black flex items-center gap-1 mt-0.5 flex-wrap ${
                  isScouted ? caColorClass(player.ca) : 'text-slate-300'
                }`}
              >
                {hideCA ? (
                  <span className="text-sm">{displayCAShortModal(caDisplay, player.ca, hideCA, lang)}</span>
                ) : (
                  <>
                    {displayCAShortModal(caDisplay, player.ca, hideCA, lang)}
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
              <div className="text-[11px] text-slate-400">{tL(lang, '潜力评估 PA', 'Potential (PA)')}</div>
              <div className="text-sm font-black text-sky-400 flex items-center gap-1 mt-0.5">
                {paDisplay.label}
                {!hidePA && paStars && (
                  <span className="text-[11px] text-amber-400 flex items-center">
                    <Sparkles className="w-3 h-3 mr-0.5" />
                    {paStars}
                  </span>
                )}
              </div>
              <div className="text-[9px] text-slate-400 leading-tight mt-0.5">{paDisplay.subLabel}</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/60">
              <div className="text-[11px] text-slate-400">{tL(lang, '市场身价', 'Market Value')}</div>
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
              <div className="text-[11px] text-slate-400">{tL(lang, '周薪 / 合同', 'Wage / Contract')}</div>
              <div className="text-xs font-semibold text-slate-200 mt-0.5">{formatWage(player.wage)}</div>
              <div className="text-[10px] text-slate-400">{tL(lang, `至 ${player.contractEndSeason} 年底`, `Until ${player.contractEndSeason}`)}</div>
            </div>
          </div>

          {!isScouted && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-center justify-between gap-3">
              <div className="text-xs text-amber-200">
                {tL(
                  lang,
                  `球探了解度 ${player.scoutProgress}%，考察完成后将缩小 PA 评估区间（球探网络 Lv.5 解锁精确 PA）。`,
                  `Scouting knowledge ${player.scoutProgress}%. Finish scouting to narrow the PA range (Lv.5 unlocks exact PA).`
                )}
              </div>
              <button
                onClick={() => onScout(player.id)}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs shrink-0 flex items-center gap-1"
              >
                <Binoculars className="w-3.5 h-3.5" /> {tL(lang, '考察', 'Scout')}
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
                        <div className="text-[10px] text-slate-400">{tL(lang, '当前合同到期', 'Contract Expires')}</div>
                        <div className="text-sm font-black text-white flex items-center gap-1.5">
                          <span>{tL(lang, `${player.contractEndSeason}年6月`, `Jun ${player.contractEndSeason}`)}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${badgeCls}`}>
                            {yearsLeft <= 0 ? tL(lang, '即将到期', 'Expiring') : tL(lang, `剩 ${yearsLeft} 年`, `${yearsLeft}y left`)}
                          </span>
                        </div>
                      </div>
                      <div className="h-7 w-px bg-slate-700/80 hidden sm:block" />
                      <div>
                        <div className="text-[10px] text-slate-400">{tL(lang, '当前周薪', 'Weekly Wage')}</div>
                        <div className="text-sm font-black text-amber-300">{formatWage(player.wage)}</div>
                      </div>
                      <div className="h-7 w-px bg-slate-700/80 hidden sm:block" />
                      <div>
                        <div className="text-[10px] text-slate-400">{tL(lang, '市场身价', 'Market Value')}</div>
                        <div className="text-sm font-black text-emerald-300">{formatMoney(player.marketValue)}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-slate-300 font-semibold">
                        {tL(lang, `定位：${displaySquadStatus(player.squadStatus, lang)}`, `Role: ${displaySquadStatus(player.squadStatus, lang)}`)}
                      </span>
                      {isUserPlayer && (
                        <button
                          onClick={() => setModalTab('actions')}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          {tL(lang, '续约/操作 ›', 'Contract ›')}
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
                          {tL(lang, '体能', 'Fitness')}
                        </span>
                        <span className="text-emerald-400 font-black">{player.fitness}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${player.fitness}%` }} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-slate-300">{tL(lang, '士气', 'Morale')}</span>
                        <span className="text-sky-400 font-black">{player.morale}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
                        <div className="h-full bg-sky-500 rounded-full transition-all" style={{ width: `${player.morale}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {tL(
                      lang,
                      `本季：${player.seasonStats.appearances}场 · ${player.seasonStats.goals}球 ${player.seasonStats.assists}助 · xG ${player.seasonStats.xgSum.toFixed(1)} · 均分 ${getAvgRating(player)}`,
                      `Season: ${player.seasonStats.appearances} app · ${player.seasonStats.goals}G ${player.seasonStats.assists}A · xG ${player.seasonStats.xgSum.toFixed(1)} · Avg ${getAvgRating(player)}`
                    )}
                  </div>
                </div>
              </div>

              {!isUserPlayer && !isScouted && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-center justify-between gap-2">
                  <div className="text-xs text-amber-200 leading-relaxed">
                    <span className="font-bold">{tL(lang, '球探迷雾未解开', 'Unscouted Fog-of-War')}</span>
                    {tL(
                      lang,
                      `：当前考察进度 ${player.scoutProgress}%，具体 CA、PA 及 25 项分项属性暂为估算区间或待探明，派遣球探跟踪后可逐项解锁。`,
                      `: ${player.scoutProgress}% scouted. Exact CA, PA and 25 attribute ratings are estimated until your scout completes tracking.`
                    )}
                  </div>
                  <button
                    onClick={() => onScout(player.id)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shrink-0"
                  >
                    {tL(lang, '立即考察', 'Scout Now')}
                  </button>
                </div>
              )}

              {scoutReport && (
                <div className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                      <Binoculars className="w-3.5 h-3.5" />
                      {tL(
                        lang,
                        `球探评价报告 · 评级 ${scoutReport.grade} (优先级 ${scoutReport.priorityScore}分)`,
                        `Scout Report · Grade ${scoutReport.grade} (Priority ${scoutReport.priorityScore})`
                      )}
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
                      <div className="font-bold text-emerald-300">{tL(lang, '核心优势', 'Strengths')}</div>
                      {scoutReport.strengths.map((s, i) => (
                        <div key={i} className="text-slate-300">• {s}</div>
                      ))}
                    </div>
                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2 space-y-0.5">
                      <div className="font-bold text-amber-300">{tL(lang, '潜在隐忧', 'Concerns')}</div>
                      {scoutReport.concerns.map((c, i) => (
                        <div key={i} className="text-slate-300">• {c}</div>
                      ))}
                    </div>
                  </div>
                  <div className="text-[11px] text-sky-300 font-semibold">
                    {tL(lang, `建议心理价位上限：${formatMoney(scoutReport.recommendedMaxBid)}`, `Recommended max bid: ${formatMoney(scoutReport.recommendedMaxBid)}`)}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {highlightedRole && (
                  <div className="flex items-center justify-between gap-2 flex-wrap bg-slate-900/75 border border-slate-800 rounded-xl px-3 py-1.5 text-[11px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-200">
                        {tL(
                          lang,
                          `当前高亮：${highlightedRole} ${getDetailedRoleLabel(highlightedRole)}`,
                          `Highlighted: ${highlightedRole} ${ROLE_EN[highlightedRole]}`
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                        {tL(lang, '关键', 'Key')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                        {tL(lang, '重要', 'Important')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHighlightedRole(null)}
                      className="text-slate-400 hover:text-white font-semibold"
                    >
                      {tL(lang, '清除', 'Clear')}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {visibleAttrGroups(player.position).map((group) => (
                    <div
                      key={group.title}
                      className="bg-slate-800/40 rounded-xl p-2.5 border border-slate-800 space-y-1.5"
                    >
                      <div className="text-[11px] font-bold text-slate-400 mb-1">{tL(lang, group.title, group.titleEn)}</div>
                      {group.items.map((item) => {
                        const isKey = keyAttrSet.has(item.key);
                        const isImportant = !isKey && importantAttrSet.has(item.key);
                        return (
                          <div
                            key={item.key}
                            className={`flex items-center justify-between text-xs rounded-md transition-colors ${
                              isKey
                                ? 'bg-emerald-500/15 border border-emerald-500/40 px-1.5 py-0.5 -mx-1.5'
                                : isImportant
                                  ? 'bg-sky-500/10 border border-sky-500/30 px-1.5 py-0.5 -mx-1.5'
                                  : 'px-0.5'
                            }`}
                          >
                            <span
                              className={`flex items-center gap-1.5 ${
                                isKey
                                  ? 'text-emerald-300 font-bold'
                                  : isImportant
                                    ? 'text-sky-300 font-semibold'
                                    : 'text-slate-300'
                              }`}
                            >
                              {(isKey || isImportant) && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isKey ? 'bg-emerald-400' : 'bg-sky-400'
                                  }`}
                                />
                              )}
                              {tL(lang, item.label, item.labelEn)}
                            </span>
                            {renderAttrValue(player.attributes[item.key], item.key)}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <PitchPositionMatrix
                players={[player]}
                compactSinglePlayer={player}
                selectedRole={highlightedRole}
                onSelectRole={(role) =>
                  setHighlightedRole((prev) => (prev === role ? null : role))
                }
              />

              {/* Position Retraining / Conversion System */}
              {isUserPlayer && player.position !== 'GK' && (
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> {tL(lang, '球员新位置专项改造培养', 'Position Retraining')}
                    </span>
                    {player.trainingTargetRole && (
                      <button
                        onClick={() => {
                          let msg = '';
                          onCommitState((d) => {
                            msg = assignPositionTraining(d, player.id, null).message;
                          }, msg || tL(lang, '已取消位置改造计划', 'Position retraining cancelled'));
                        }}
                        className="text-[10px] text-rose-400 font-semibold hover:underline"
                      >
                        {tL(lang, '停止当前改造', 'Stop Retraining')}
                      </button>
                    )}
                  </div>
                  {player.trainingTargetRole && (
                    <div className="bg-slate-950/70 rounded-lg p-2 border border-emerald-500/30 space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-white font-bold">
                          {tL(
                            lang,
                            `正在改踢：${getDetailedRoleLabel(player.trainingTargetRole)} (${player.trainingTargetRole})`,
                            `Training: ${ROLE_EN[player.trainingTargetRole]} (${player.trainingTargetRole})`
                          )}
                        </span>
                        <span className="text-emerald-400 font-bold">
                          {tL(
                            lang,
                            `熟练度 ${player.roleProficiency?.[player.trainingTargetRole] ?? 35}% / 88%`,
                            `Familiarity ${player.roleProficiency?.[player.trainingTargetRole] ?? 35}% / 88%`
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${player.roleProficiency?.[player.trainingTargetRole] ?? 35}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {tL(
                          lang,
                          `每日预计进展 +${getNewPositionTrainingDailyRate(
                            player,
                            player.trainingTargetRole,
                            getClubStaffBonuses(state, userClub.id).positionTrainingBonus,
                            userClub.facilities.trainingLevel
                          ).toFixed(2)}%（受年龄、决断/投入与教练团队影响）`,
                          `Est. +${getNewPositionTrainingDailyRate(
                            player,
                            player.trainingTargetRole,
                            getClubStaffBonuses(state, userClub.id).positionTrainingBonus,
                            userClub.facilities.trainingLevel
                          ).toFixed(2)}%/day (based on age, decisions, work rate & coaches)`
                        )}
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
                        }, tL(lang, `已设置 ${player.name} 学习 ${role}`, `${displayPlayerName(player, lang)} is now training at ${role}`));
                        void res;
                      }}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs outline-none"
                    >
                      <option value="">{tL(lang, '选择培养目标新位置...', 'Select target position...')}</option>
                      {TRAINABLE_ROLES.map((item) => {
                        const prof = player.roleProficiency?.[item.role] ?? 30;
                        return (
                          <option key={item.role} value={item.role} disabled={prof >= 92}>
                            {tL(
                              lang,
                              `${item.label}（当前熟练 ${prof}%${prof >= 92 ? ' · 已精通' : ''}）`,
                              `${ROLE_EN[item.role]} ${item.role} (${prof}%${prof >= 92 ? ' · Natural' : ''})`
                            )}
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
                  <Trophy className="w-4 h-4" /> {tL(lang, '生涯总计成就里程碑档案', 'Career Milestones')}
                </div>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '生涯总出场', 'Apps')}</div>
                    <div className="font-black text-white mt-0.5">{player.careerTotals?.appearances ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '生涯总进球', 'Goals')}</div>
                    <div className="font-black text-emerald-400 mt-0.5">{player.careerTotals?.goals ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '生涯总助攻', 'Assists')}</div>
                    <div className="font-black text-sky-400 mt-0.5">{player.careerTotals?.assists ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '全场MVP', 'MOTM')}</div>
                    <div className="font-black text-amber-300 mt-0.5">{player.careerTotals?.motmCount ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '入选周最佳阵', 'TOTW')}</div>
                    <div className="font-black text-emerald-300 mt-0.5">{player.careerTotals?.totwCount ?? 0}{tL(lang, '次', '')}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '月最佳荣誉', 'POTM')}</div>
                    <div className="font-black text-sky-300 mt-0.5">{player.careerTotals?.potmCount ?? 0}{tL(lang, '次', '')}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '总零封场次', 'Clean Sheets')}</div>
                    <div className="font-black text-white mt-0.5">{player.careerTotals?.cleanSheets ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] text-slate-400">{tL(lang, '个人重大奖杯', 'Trophies')}</div>
                    <div className="font-black text-amber-400 mt-0.5">{player.careerTotals?.trophies ?? 0}</div>
                  </div>
                </div>
              </div>

              {/* Categorized & Compact Player Awards Showcase */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-400" /> {tL(lang, `个人获奖分类奖杯柜 (${player.awardsWon?.length ?? 0})`, `Award Cabinet (${player.awardsWon?.length ?? 0})`)}
                  </span>
                  {(player.awardsWon?.length ?? 0) > 0 && (
                    <button
                      onClick={() => setShowAwardDetails((v) => !v)}
                      className="text-[10px] text-sky-400 font-semibold hover:underline"
                    >
                      {showAwardDetails ? tL(lang, '收起流水', 'Hide Log') : tL(lang, '查看近期流水', 'View Recent')}
                    </button>
                  )}
                </div>
                {(player.awardsWon?.length ?? 0) === 0 ? (
                  <div className="text-xs text-slate-500 py-3 text-center">
                    {tL(
                      lang,
                      '暂无个人周期/年度评奖入选记录，持续赛场高分即可冲击周最佳、POTM 与金球奖榜单！',
                      'No individual awards won yet. Keep delivering strong ratings to contend for TOTW, POTM, and the Ballon d\'Or.'
                    )}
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
                        label = aw.rank === 1 ? tL(lang, '金球奖冠军', "Ballon d'Or Winner") : tL(lang, '金球奖前三', "Ballon d'Or Top 3");
                        icon = '🥇';
                        color = 'bg-amber-500/20 border-amber-400/60 text-amber-300';
                      } else if (aw.awardId === 'golden_shoe') {
                        key = 'golden_shoe';
                        label = tL(lang, '欧洲金靴', 'Golden Boot');
                        icon = '⚽';
                        color = 'bg-amber-500/20 border-amber-400/50 text-amber-200';
                      } else if (aw.awardId === 'yashin') {
                        key = 'yashin';
                        label = tL(lang, '雅辛奖', 'Yashin Trophy');
                        icon = '🧤';
                        color = 'bg-amber-500/15 border-amber-400/40 text-amber-300';
                      } else if (aw.awardId === 'pots') {
                        key = aw.rank === 1 ? 'pots_mvp' : 'tots';
                        label = aw.rank === 1 ? tL(lang, '赛季最佳MVP', 'Player of Season') : tL(lang, '赛季最佳11人', 'Team of Season');
                        icon = '🏆';
                        color = 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';
                      } else if (aw.awardId === 'potm') {
                        key = 'potm';
                        label = tL(lang, '月度最佳 (POTM)', 'POTM');
                        icon = '🌟';
                        color = 'bg-sky-500/15 border-sky-500/40 text-sky-300';
                      } else if (aw.awardId === 'totw') {
                        key = aw.rank === 1 ? 'potw' : 'totw';
                        label = aw.rank === 1 ? tL(lang, '周最佳球员', 'Player of Week') : tL(lang, '周最佳11人', 'Team of Week');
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
                                  {tL(lang, `${aw.awardName}（第${aw.rank}名 · ${aw.score}分）`, `${aw.awardName} (#${aw.rank} · ${aw.score} pts)`)}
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
                    <TrendingUp className="w-4 h-4 text-emerald-400" /> {tL(lang, '历史身价走势图', 'Market Value History')}
                  </span>
                  <span className="text-emerald-400 font-bold">{tL(lang, `当前 ${formatMoney(player.marketValue)}`, `Now ${formatMoney(player.marketValue)}`)}</span>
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
                      <text x={Math.max(22, Math.min(258, pt.x))} y={Math.max(10, pt.y - 7)} textAnchor="middle" fontSize="7" fill="currentColor" className="text-emerald-300" fontWeight="bold">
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
                  <BarChart3 className="w-4 h-4 text-sky-400" /> {tL(lang, '生涯历年赛季数据明细', 'Career Season Stats')}
                </div>
                <div className="overflow-x-auto">
                  <table className="fm-table w-full text-[11px]">
                      <colgroup><col style={{width:74}}/><col/><col style={{width:40}}/><col style={{width:44}}/><col style={{width:44}}/><col style={{width:48}}/></colgroup>
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800 bg-slate-950/40">
                        <th className="py-2 pl-3 text-left">{tL(lang, '赛季', 'Season')}</th>
                        <th className="py-2 text-left">{tL(lang, '俱乐部', 'Club')}</th>
                        <th className="py-2 text-center">{tL(lang, '出场', 'Apps')}</th>
                        <th className="py-2 text-center">{tL(lang, '进球', 'Gls')}</th>
                        <th className="py-2 text-center">{tL(lang, '助攻', 'Ast')}</th>
                        <th className="py-2 pr-3 text-right">{tL(lang, '均分', 'Avg')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      <tr className="bg-emerald-500/10 font-semibold">
                        <td className="py-2 pl-3 text-emerald-300">
                          {state.season}/{String(state.season + 1).slice(-2)}*
                        </td>
                        <td className="py-2 text-white">{club ? displayClubName(club, true, lang) : tL(lang, '自由', 'Free')}</td>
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
                          <td className="py-2 text-slate-300">{displayClubString(row.clubName, lang)}</td>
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
                      <MessageCircle className="w-4 h-4 text-sky-400" /> {tL(lang, '更衣室一对一谈话', '1-on-1 Player Talk')}
                    </div>
                    {(() => {
                      const tc = talkContext(state, player, lang);
                      const btn = (
                        topic: 'praise' | 'encourage' | 'promise_time',
                        label: string,
                        hint: string,
                        cls: string
                      ) => (
                        <button
                          key={topic}
                          onClick={() => onTalk(player.id, topic)}
                          className={`py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold ${cls}`}
                        >
                          <div>{label}</div>
                          <div className="text-[9px] font-normal text-slate-400 leading-tight mt-0.5">{hint}</div>
                        </button>
                      );
                      return (
                        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                          {btn('praise', tc.praiseLabel, tc.praiseHint, 'text-emerald-300')}
                          {btn('encourage', tc.encourageLabel, tc.encourageHint, 'text-sky-300')}
                          {btn('promise_time', tc.promiseLabel, tc.promiseHint, 'text-amber-300')}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Squad status (agreed playing time) */}
                  <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-sky-400" />
                        {tL(lang, '队内定位 · 谈话调整（约定出场时间）', 'Squad Role · Talk to Change (Agreed Playing Time)')}
                      </span>
                      <span className="text-[11px] font-black px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/35">
                        {displaySquadStatus(player.squadStatus, lang)}
                      </span>
                    </div>
                    {(() => {
                      const exp = SQUAD_STATUS_EXPECTATIONS[player.squadStatus];
                      const sum = summarizePlayingTime(player);
                      const discontent = Math.round(player.playingTimeDiscontent ?? 0);
                      return (
                        <div className="text-[11px] text-slate-400 leading-relaxed">
                          {tL(
                            lang,
                            `预期参与度约 ${Math.round(exp.targetShare * 100)}%（下限 ${Math.round(exp.floorShare * 100)}%）· 近 ${sum.matches} 个比赛日：首发 ${sum.starts} · 替补出场 ${sum.subApps} · 未用替补 ${sum.benchUnused} · 未进名单 ${sum.notInSquad} · 参与度 ${Math.round(sum.share * 100)}%${discontent > 0 ? ` · 出场不满累积 ${discontent}` : ''}${player.squadStatusPromise ? ` · 合同承诺定位「${displaySquadStatus(player.squadStatusPromise.status, lang)}」` : ''}`,
                            `Expects ~${Math.round(exp.targetShare * 100)}% involvement (floor ${Math.round(exp.floorShare * 100)}%) · Last ${sum.matches} matchdays: ${sum.starts} starts, ${sum.subApps} sub apps, ${sum.benchUnused} unused, ${sum.notInSquad} omitted · ${Math.round(sum.share * 100)}% involvement${discontent > 0 ? ` · discontent ${discontent}` : ''}${player.squadStatusPromise ? ` · contract role: ${displaySquadStatus(player.squadStatusPromise.status, lang)}` : ''}`
                          )}
                        </div>
                      );
                    })()}
                    <div className="grid grid-cols-4 gap-1.5">
                      {SQUAD_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={st === player.squadStatus}
                          onClick={() =>
                            onCommitState(
                              (d) => changePlayerSquadStatus(d, player.id, st),
                              tL(lang, `定位已调整为「${displaySquadStatus(st, lang)}」`, `Role set to ${displaySquadStatus(st, lang)}`)
                            )
                          }
                          className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
                            st === player.squadStatus
                              ? 'bg-sky-600/25 border-sky-400 text-sky-300'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500'
                          }`}
                        >
                          {displaySquadStatus(st, lang)}
                        </button>
                      ))}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {tL(
                        lang,
                        '点选定位即与球员当面谈判：升级他欣然接受；降级可能被拒绝（落差越大、违背合同承诺越难谈），拒绝则定位不变但士气受损、经纪人介入。签约/续约时也可承诺定位。',
                        'Picking a role opens a face-to-face talk: promotion is welcomed; demotion may be refused (bigger drops and broken contract promises are harder), and a refusal keeps his role but hurts morale and involves his agent. Roles can also be promised when signing or renewing.'
                      )}
                    </div>
                  </div>

                  {/* Mentoring assignment for young stars */}
                  {mentors.length > 0 && (
                    <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800 space-y-2 text-xs">
                      <div className="font-bold text-purple-300 flex items-center gap-1.5">
                        <Users className="w-4 h-4" /> {tL(lang, '老将传帮带（Mentoring）', 'Veteran Mentoring')}
                      </div>
                      <select
                        value={player.mentoredByPlayerId ?? ''}
                        onChange={(e) => {
                          if (e.target.value) onAssignMentor(e.target.value, player.id);
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white outline-none"
                      >
                        <option value="">{tL(lang, '选择一位老将导师（≥26岁）指导该新星...', 'Select a senior mentor (26+)...')}</option>
                        {mentors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {tL(
                              lang,
                              `${m.name}（${m.age}岁 · 领导力 ${m.attributes.leadership}）`,
                              `${displayPlayerName(m, lang)} (${m.age}y · Leadership ${m.attributes.leadership})`
                            )}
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
                      {tL(
                        lang,
                        `激活买断条款：以 ${formatMoney(player.loanBuyOptionFee)} 永久签下`,
                        `Trigger Buy Option: Sign permanently for ${formatMoney(player.loanBuyOptionFee)}`
                      )}
                    </button>
                  )}

                  {/* Squad Tier Dispatch: First Team / U21 / U18 */}
                  <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{tL(lang, '梯队编排与人员调度', 'Squad Assignment')}</span>
                      <span className="text-[11px] text-purple-300">
                        {tL(
                          lang,
                          `当前：${squadTier === 'first' ? '一线队' : squadTier === 'u21' ? 'U21 预备队' : 'U18 青年梯队'}`,
                          `Current: ${squadTier === 'first' ? 'First Team' : squadTier === 'u21' ? 'U21 Reserves' : 'U18 Youth'}`
                        )}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {squadTier !== 'first' && (
                        <button
                          onClick={() => onPromoteYouth(player.id)}
                          className="py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center justify-center gap-1"
                        >
                          <Award className="w-3.5 h-3.5" /> {tL(lang, '升一线队', 'Promote')}
                        </button>
                      )}
                      {squadTier !== 'u21' && (
                        <button
                          onClick={() =>
                            onCommitState(
                              (d) => demotePlayerToTier(d, player.id, 'u21'),
                              squadTier === 'u18'
                                ? tL(lang, `已将 ${player.name} 提拔晋升至 U21 预备队`, `Promoted ${displayPlayerName(player, lang)} to U21 Reserves`)
                                : tL(lang, `已将 ${player.name} 调往 U21 预备队`, `Moved ${displayPlayerName(player, lang)} to U21 Reserves`)
                            )
                          }
                          className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-bold"
                        >
                          {squadTier === 'u18' ? tL(lang, '晋升 U21', 'Promote U21') : tL(lang, '下放 U21', 'Send to U21')}
                        </button>
                      )}
                      {player.age <= 19 && squadTier !== 'u18' && (
                        <button
                          onClick={() =>
                            onCommitState(
                              (d) => demotePlayerToTier(d, player.id, 'u18'),
                              tL(lang, `已将 ${player.name} 下放至 U18 青年梯队`, `Moved ${displayPlayerName(player, lang)} to U18 Youth`)
                            )
                          }
                          className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-purple-300 font-bold"
                        >
                          {tL(lang, '下放 U18', 'Send to U18')}
                        </button>
                      )}
                    </div>
                    {!player.loanOriginalClubId && (
                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        <div className="text-[11px] text-slate-400">
                          {tL(lang, '提前解除合同（需支付违约金 ', 'Terminate contract (severance fee ')}
                          <span className="text-rose-300 font-bold">
                            {formatMoney(getPlayerSeveranceFee(state, player))}
                          </span>
                          {tL(lang, '）', ')')}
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
                              tL(lang, `已与 ${player.name} 解除合同`, `Released ${displayPlayerName(player, lang)}`)
                            );
                            if (ok) onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold shrink-0"
                        >
                          {tL(lang, '解约离队', 'Release')}
                        </button>
                      </div>
                    )}
                  </div>

                  {!player.isYouth && (
                    <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
                          <FileSignature className="w-4 h-4 text-emerald-400" /> {tL(lang, '续约与挂牌', 'Contract & Transfer Status')}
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
                            {player.transferListed ? tL(lang, '已挂牌出售', 'Transfer Listed') : tL(lang, '挂牌出售', 'List for Sale')}
                          </button>
                          <button
                            onClick={() => onToggleLoanList(player.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                              player.loanListed
                                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {player.loanListed ? tL(lang, '已挂牌外租', 'Loan Listed') : tL(lang, '挂牌外租练级', 'List for Loan')}
                          </button>
                        </div>
                      </div>
                      {state && player.clubId === state.userClubId && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-black text-sky-300">
                            {tL(lang, '董事会三方对续约的态度', 'Board factions on this renewal')}
                          </div>
                          {boardDecisionAttitudes(state, { kind: 'renewal', player, amount: parsedOfferWage }).map((a) => (
                            <p key={a.factionId} className="text-[11px] text-slate-400">
                              <span className="font-bold text-slate-200">
                                {lang === 'en' ? BOARD_FACTION_LABELS[a.factionId].en : BOARD_FACTION_LABELS[a.factionId].zh}
                                {a.stance === 'support' ? tL(lang, '（支持）', ' (in favour)') : a.stance === 'oppose' ? tL(lang, '（反对）', ' (against)') : tL(lang, '（中立）', ' (neutral)')}
                              </span>{' '}
                              {lang === 'en' ? a.reasonEn : a.reasonZh}
                            </p>
                          ))}
                        </div>
                      )}
                      <div className="space-y-2.5 text-xs">
                        <DualBidControl
                          label={tL(lang, '续约周薪报价 (€)', 'Weekly Wage Offer (€)')}
                          value={parsedOfferWage}
                          onChange={(v) => setOfferWageStr(String(v))}
                          min={2_000}
                          max={Math.max(100_000, Math.round((fairWage * 2.5) / 1_000) * 1_000)}
                          step={1_000}
                          formatDisplay={formatWage}
                          unitHint={tL(lang, '€/周', '€/wk')}
                          presets={[
                            { label: tL(lang, '最低要求', 'Minimum'), value: Math.round((fairWage * 0.85) / 1_000) * 1_000 },
                            { label: tL(lang, '公平估值', 'Fair Value'), value: fairWage },
                            { label: '+15%', value: Math.round((fairWage * 1.15) / 1_000) * 1_000 }
                          ]}
                        />
                        <DualBidControl
                          label={tL(lang, '续约合同年限', 'Contract Length')}
                          value={offerYears}
                          onChange={setOfferYears}
                          min={1}
                          max={5}
                          step={1}
                          strictMax
                          formatDisplay={(v) => tL(lang, `${v} 年`, `${v} yr`)}
                          unitHint={tL(lang, '年', 'yr')}
                          presets={[
                            { label: tL(lang, '2年', '2y'), value: 2 },
                            { label: tL(lang, '3年', '3y'), value: 3 },
                            { label: tL(lang, '4年', '4y'), value: 4 }
                          ]}
                        />
                        <DualBidControl
                          label={tL(lang, '续约签字费 (€ · 可有效换取降薪)', 'Signing Bonus (€ · lowers wage demand)')}
                          value={signingBonus}
                          onChange={(v) => setSigningBonus(v)}
                          min={0}
                          max={Math.max(5_000_000, Math.round(player.marketValue * 0.15 / 100_000) * 100_000)}
                          step={100_000}
                          formatDisplay={formatMoney}
                          unitHint="€"
                          presets={[
                            { label: tL(lang, '无签字费', 'None'), value: 0 },
                            { label: tL(lang, '€50万', '€500K'), value: 500_000 },
                            { label: tL(lang, '€200万', '€2M'), value: 2_000_000 }
                          ]}
                        />
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-300">{tL(lang, '承诺队内定位', 'Promised Squad Role')}</div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {SQUAD_STATUSES.map((st) => (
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
                                {displaySquadStatus(st, lang)}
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
                              {tL(lang, '接受还价', 'Accept Counter')}
                            </button>
                          </div>
                        )}
                      </div>
                      {(() => {
                        const baseFloor = Math.max(fairWage * 0.85, player.wage * 0.9);
                        const bonusOffset = (signingBonus / Math.max(1, offerYears * 52)) * 0.85;
                        const rd = SQUAD_STATUS_RANK[promisedStatus] - SQUAD_STATUS_RANK[player.squadStatus];
                        const rMult = rd > 0 ? Math.max(0.85, 1 - rd * 0.04) : rd < 0 ? Math.min(1.2, 1 + Math.abs(rd) * 0.06) : 1.0;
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
                                  note: tL(
                                    lang,
                                    `经纪人还价：周薪 ${formatWage(res.counterWage)} · 签字费 ${formatMoney(res.counterBonus ?? signingBonus)}`,
                                    `Agent counter: ${formatWage(res.counterWage)} · Bonus ${formatMoney(res.counterBonus ?? signingBonus)}`
                                  )
                                });
                              } else {
                                setRenewCounter(null);
                              }
                            }}
                            className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                          >
                            {tL(
                              lang,
                              `提交续约合同（${formatWage(parsedOfferWage)} · 经纪人预期区间约 ${formatWage(Math.round(estMin*0.92/1000)*1000)}–${formatWage(Math.round(estMin*1.12/1000)*1000)}）`,
                              `Submit Renewal (${formatWage(parsedOfferWage)} · agent range ~${formatWage(Math.round(estMin*0.92/1000)*1000)}–${formatWage(Math.round(estMin*1.12/1000)*1000)})`
                            )}
                          </button>
                        );
                      })()}
                    </div>
                  )}
                </>
              ) : player.clubId === null ? (
                <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800 space-y-3">
                  <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> {tL(lang, '自由球员免签谈判（免转会费）', 'Free Agent Contract Talks (No Fee)')}
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <DualBidControl
                      label={tL(lang, '提供周薪报价 (€)', 'Weekly Wage Offer (€)')}
                      value={parsedOfferWage}
                      onChange={(v) => setOfferWageStr(String(v))}
                      min={2_000}
                      max={Math.max(100_000, Math.round((fairWage * 2.5) / 1_000) * 1_000)}
                      step={1_000}
                      formatDisplay={formatWage}
                      unitHint={tL(lang, '€/周', '€/wk')}
                      presets={[
                        { label: '0.85x', value: Math.round((fairWage * 0.85) / 1_000) * 1_000 },
                        { label: tL(lang, '公平估值', 'Fair Value'), value: fairWage }
                      ]}
                    />
                    <DualBidControl
                      label={tL(lang, '签约年限', 'Contract Length')}
                      value={offerYears}
                      onChange={setOfferYears}
                      min={1}
                      max={4}
                      step={1}
                      strictMax
                      formatDisplay={(v) => tL(lang, `${v} 年`, `${v} yr`)}
                      unitHint={tL(lang, '年', 'yr')}
                    />
                  </div>
                  <button
                    onClick={() => onSignFree(player.id, parsedOfferWage, offerYears)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
                  >
                    {tL(
                      lang,
                      `免费签下 ${player.name}（${formatWage(parsedOfferWage)}）`,
                      `Sign ${displayPlayerName(player, lang)} Free (${formatWage(parsedOfferWage)})`
                    )}
                  </button>
                </div>
              ) : isRivalClub ? (
                <div className="bg-rose-500/15 rounded-xl p-3.5 border border-rose-500/40 space-y-2 text-xs">
                  <div className="font-black text-rose-400">
                    {tL(lang, '⛔ 德比死敌封锁协议（禁止直接转会/租借）', '⛔ Rival Block (Direct Transfers Prohibited)')}
                  </div>
                  <div className="text-slate-300 leading-relaxed">
                    {tL(
                      lang,
                      `${club?.name ?? '对方俱乐部'} 与 ${userClub.name} 存在同城/百年死敌恩怨，双方董事会及球员团队均严词拒绝直接转会或租借往来。`,
                      `${club ? displayClubName(club, false, lang) : 'This club'} and ${displayClubName(userClub, false, lang)} are fierce rivals — both boards and the player refuse direct deals.`
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800 space-y-2.5">
                  <div className="text-xs text-slate-300">
                    {tL(
                      lang,
                      `向 ${club?.name} 开启多轮正式谈判（支持基础转会费、浮动条款、二次分成及租借买断协议）：`,
                      `Open formal negotiations with ${displayClubName(club, false, lang)} (fee, add-ons, sell-on clause, or loan-to-buy):`
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setNegModalOpen('transfer')}
                      className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Handshake className="w-4 h-4" /> {tL(lang, '转会谈判', 'Transfer Offer')}
                    </button>
                    <button
                      onClick={() => setNegModalOpen('loan')}
                      className="py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Handshake className="w-4 h-4" /> {tL(lang, '租借谈判', 'Loan Offer')}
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
