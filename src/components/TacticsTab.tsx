import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Binoculars,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  Megaphone,
  Move,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trophy,
  UserPlus,
  Users,
  Wand2
} from 'lucide-react';
import { FORMATIONS, FORMATION_DESCRIPTIONS } from '../data/formations';
import type {
  CustomSlotCoord,
  DefensiveLine,
  FormationId,
  GameState,
  IntensityLevel,
  Mentality,
  PassingStyle,
  Player,
  RoleDuty,
  Tactics,
  TeamWidth,
  Tempo,
  TrainingFocus,
  TrainingIntensity
} from '../types/game';
import {
  caColorClass,
  clamp,
  formatCALabel,
  formatMoney,
  formatWage,
  getAvgRating,
  getConditionArrowMeta,
  getDetailedRoleLabel,
  getPADisplay,
  getPositionFitScore,
  positionColor,
  positionLabel,
  shouldHideCA,
  starRating
} from '../engine/utils';
import {
  COMMERCIAL_CAMPAIGNS,
  computeWeeklyCommercialRevenue,
  ensureClubCommercial,
  MERCHANDISE_TIERS,
  SPONSOR_TEMPLATES,
  STADIUM_EXPANSION_PLANS
} from '../engine/financeEngine';
import {
  getClubStaffBonuses,
  getStaffTerminationFee,
  MAX_CLUB_STAFF,
  STAFF_ROLE_CAPS,
  STAFF_ROLE_DESC,
  STAFF_ROLE_LABELS
} from '../engine/staffEngine';
import {
  auditClubRegistration,
  isPlayerHomegrown,
  isPlayerNonEU,
  isPlayerU21Exempt
} from '../engine/registrationEngine';
import { sortStandings } from '../engine/scheduler';
import { YOUTH_SCOUT_REGIONS } from '../engine/seasonEngine';
import { getSquadTier } from '../engine/utils';
import { ClubBadge } from './ClubBadge';
import { PitchPositionMatrix } from './PitchPositionMatrix';
import { PlayerAvatar } from './PlayerAvatar';

interface TacticsTabProps {
  state: GameState;
  deepLinkRoute?: { subTab?: string; nonce: number } | null;
  onUpdateTactics: (patch: Partial<Tactics>) => void;
  onAutoPickLineup: () => void;
  onUpdateTraining: (focus: TrainingFocus, intensity: TrainingIntensity) => void;
  onToggleAutoTraining?: (enabled: boolean) => void;
  onSelectPlayer: (player: Player) => void;
  onHireStaff: (staffId: string) => void;
  onFireStaff: (staffId: string) => void;
  onPromoteYouth: (playerId: string) => void;
  onDemotePlayer: (playerId: string, tier: 'u21' | 'u18') => void;
  onFillReserveAI: (tier: 'u21' | 'u18') => void;
  onToggleRegistration: (playerId: string, comp: 'league' | 'europe') => void;
  onAutoRegister: (comp: 'league' | 'europe') => void;
  onSignYouthCandidate: (candidateId: string) => void;
  onScoutYouthRegion: (regionId: string) => void;
  onSignRecruitedYouth: (candidateId: string) => void;
  onSignSponsor: (templateId: string) => void;
  onRunCampaign: (campaignId: 'asian_tour' | 'digital_media' | 'vip_hospitality' | 'global_ecommerce' | 'youth_brand_doc' | 'legends_match') => void;
  onAllocateBudget: (pool: 'transfer' | 'youth' | 'medical' | 'scouting', amount: number) => void;
  onUpdateTransferSharePct?: (pct: number) => void;
  onSetPricing?: (ticketPriceEur: number, jerseyPriceEur: number) => void;
  onStartStadiumExpansion?: (planId: 'small' | 'medium' | 'major') => void;
  onUpgradeMerchandise?: () => void;
  onComparePlayer?: (player: Player) => void;
  onApplyMedicalCare?: (playerId: string, mode: 'physio_care' | 'rest_rehab') => void;
  onToggleMedicalLightLoad?: (playerId: string) => void;
  onResolveStaffAction?: (newsId: string, choiceIdx: number) => void;
}

export const TacticsTab: React.FC<TacticsTabProps> = ({
  state,
  deepLinkRoute,
  onUpdateTactics,
  onAutoPickLineup,
  onUpdateTraining,
  onToggleAutoTraining,
  onSelectPlayer,
  onHireStaff,
  onFireStaff,
  onPromoteYouth,
  onDemotePlayer,
  onFillReserveAI,
  onToggleRegistration,
  onAutoRegister,
  onSignYouthCandidate,
  onScoutYouthRegion,
  onSignRecruitedYouth,
  onSignSponsor,
  onRunCampaign,
  onAllocateBudget,
  onUpdateTransferSharePct,
  onSetPricing,
  onStartStadiumExpansion,
  onUpgradeMerchandise,
  onComparePlayer,
  onApplyMedicalCare,
  onToggleMedicalLightLoad,
  onResolveStaffAction
}) => {
  const hideCA = shouldHideCA();
  // MUST default to 一线队 (squad), NOT 战术板 (board)!
  const [subTab, setSubTab] = useState<
    'squad' | 'board' | 'matrix' | 'training' | 'medical' | 'staff' | 'youth' | 'finance'
  >('squad');
  const [dragMode, setDragMode] = useState<'swap' | 'reposition'>('swap');
  const [staffFilter, setStaffFilter] = useState<'current' | 'market'>('current');
  const [youthSection, setYouthSection] = useState<'u21' | 'u18' | 'recruit' | 'league'>('u21');
  const [squadFilter, setSquadFilter] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD' | 'INJURED' | 'UNREG'>('ALL');
  const [squadSort, setSquadSort] = useState<'ca' | 'value' | 'goals' | 'assists' | 'rating' | 'wage' | 'age'>('ca');
  const [regModeOpen, setRegModeOpen] = useState(false);
  const [regComp, setRegComp] = useState<'league' | 'europe'>('league');
  const [openFinanceSections, setOpenFinanceSections] = useState<Record<string, boolean>>({});
  const toggleFinanceSection = (key: string) =>
    setOpenFinanceSections((prev) => ({ ...prev, [key]: !prev[key] }));

  useEffect(() => {
    if (!deepLinkRoute?.subTab) return;
    const t = deepLinkRoute.subTab;
    if (t === 'youth' || t === 'youth_intake') {
      setSubTab('youth');
      setYouthSection('recruit');
    } else if (
      t === 'squad' ||
      t === 'board' ||
      t === 'matrix' ||
      t === 'training' ||
      t === 'medical' ||
      t === 'staff' ||
      t === 'finance'
    ) {
      setSubTab(t);
    }
  }, [deepLinkRoute]);
  const [selectedSlot, setSelectedSlot] = useState<{
    group: 'lineup' | 'bench' | 'reserve' | 'bench_empty';
    index?: number;
    playerId: string;
  } | null>(null);

  const pitchRef = useRef<HTMLDivElement>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [draggingPlayerPayload, setDraggingPlayerPayload] = useState<{
    group: 'lineup' | 'bench' | 'reserve' | 'bench_empty';
    index?: number;
    playerId: string;
  } | null>(null);

  const club = state.clubs[state.userClubId];
  const slots = FORMATIONS[club.tactics.formation];
  const allClubPlayers = Object.values(state.players).filter((p) => p.clubId === club.id);
  const firstTeamBase = allClubPlayers.filter((p) => getSquadTier(p) === 'first' && !p.isYouth);
  const u21Players = allClubPlayers.filter((p) => getSquadTier(p) === 'u21').sort((a, b) => b.ca - a.ca);
  const u18Players = allClubPlayers.filter((p) => getSquadTier(p) === 'u18').sort((a, b) => b.ca - a.ca);
  const youthPlayers = [...u21Players, ...u18Players].sort((a, b) => b.ca - a.ca);

  const ratingNum = (p: Player) =>
    p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 0;
  const firstTeamPlayers = [...firstTeamBase]
    .filter((p) => {
      if (squadFilter === 'ALL') return true;
      if (squadFilter === 'INJURED') return p.injuryDays > 0 || p.suspendedMatches > 0;
      if (squadFilter === 'UNREG') return !isPlayerU21Exempt(p) && p.registeredLeague === false;
      return p.position === squadFilter;
    })
    .sort((a, b) => {
      switch (squadSort) {
        case 'value':
          return b.marketValue - a.marketValue;
        case 'goals':
          return b.seasonStats.goals - a.seasonStats.goals;
        case 'assists':
          return b.seasonStats.assists - a.seasonStats.assists;
        case 'rating':
          return ratingNum(b) - ratingNum(a);
        case 'wage':
          return b.wage - a.wage;
        case 'age':
          return a.age - b.age;
        default:
          return b.ca - a.ca;
      }
    });
  const regAudit = auditClubRegistration(state, club.id, regComp);

  const clubStaff = Object.values(state.staff).filter((s) => s.clubId === club.id);
  const freeStaff = Object.values(state.staff)
    .filter((s) => s.clubId === null)
    .sort((a, b) => b.reputation - a.reputation);
  const bonuses = getClubStaffBonuses(state, club.id);

  const weeklyWages =
    allClubPlayers.reduce((sum, p) => sum + p.wage, 0) +
    clubStaff.reduce((sum, s) => sum + s.wage, 0) +
    state.manager.weeklySalary;

  const lineupSet = new Set(club.tactics.lineup.filter(Boolean));
  // Sanitize bench so count ALWAYS matches rendered cards (no stale/empty/duplicate/starter IDs)
  const validBenchIds = Array.from(new Set(club.tactics.bench))
    .filter((id) => {
      const pl = id ? state.players[id] : undefined;
      return Boolean(pl && pl.clubId === club.id && !lineupSet.has(id));
    })
    .slice(0, 9);
  const validBenchSet = new Set(validBenchIds);
  const reserves = firstTeamPlayers.filter((p) => !lineupSet.has(p.id) && !validBenchSet.has(p.id));
  const clubInjuredPlayers = allClubPlayers
    .filter((p) => p.injuryDays > 0)
    .sort((a, b) => b.injuryDays - a.injuryDays);
  const medicalRiskPlayers = allClubPlayers
    .filter(
      (p) =>
        p.injuryDays === 0 &&
        !p.isYouth &&
        (p.fitness < 86 ||
          (p.injuryProneness ?? 5) >= 12 ||
          Boolean(p.medicalLightLoadUntil && p.medicalLightLoadUntil >= state.currentDate))
    )
    .sort((a, b) => a.fitness - b.fitness);

  const sanitizeBench = (rawBench: string[], nextLineup: string[]) => {
    const lSet = new Set(nextLineup.filter(Boolean));
    return Array.from(new Set(rawBench))
      .filter((id) => {
        const pl = id ? state.players[id] : undefined;
        return Boolean(pl && pl.clubId === club.id && !lSet.has(id));
      })
      .slice(0, 9);
  };

  const performSwap = (
    a: { group: 'lineup' | 'bench' | 'reserve' | 'bench_empty'; index?: number; playerId: string },
    b: { group: 'lineup' | 'bench' | 'reserve' | 'bench_empty'; index?: number; playerId: string }
  ) => {
    if (a.group === b.group && a.index === b.index && a.playerId === b.playerId) return;
    const newLineup = [...club.tactics.lineup];
    let newBench = [...validBenchIds];

    if (a.group === 'lineup' && b.group === 'lineup') {
      [newLineup[a.index!], newLineup[b.index!]] = [newLineup[b.index!], newLineup[a.index!]];
    } else if (a.group === 'lineup' && b.group === 'bench') {
      const temp = newLineup[a.index!];
      newLineup[a.index!] = newBench[b.index!];
      if (temp) newBench[b.index!] = temp;
      else newBench.splice(b.index!, 1);
    } else if (a.group === 'bench' && b.group === 'lineup') {
      const temp = newLineup[b.index!];
      newLineup[b.index!] = newBench[a.index!];
      if (temp) newBench[a.index!] = temp;
      else newBench.splice(a.index!, 1);
    } else if (a.group === 'lineup' && b.group === 'reserve') {
      newLineup[a.index!] = b.playerId;
    } else if (a.group === 'reserve' && b.group === 'lineup') {
      newLineup[b.index!] = a.playerId;
    } else if (a.group === 'bench' && b.group === 'reserve') {
      newBench[a.index!] = b.playerId;
    } else if (a.group === 'reserve' && b.group === 'bench') {
      newBench[b.index!] = a.playerId;
    } else if (a.group === 'reserve' && b.group === 'bench_empty') {
      if (newBench.length < 9 && !newBench.includes(a.playerId)) {
        newBench.push(a.playerId);
      }
    } else if (a.group === 'bench_empty' && b.group === 'reserve') {
      if (newBench.length < 9 && !newBench.includes(b.playerId)) {
        newBench.push(b.playerId);
      }
    } else if (a.group === 'bench' && b.group === 'bench_empty') {
      // Moving a bench player to an empty spot keeps him in bench
      return;
    }
    newBench = sanitizeBench(newBench, newLineup);
    onUpdateTactics({ lineup: newLineup, bench: newBench });
  };

  const addReserveDirectlyToBench = (playerId: string) => {
    if (validBenchIds.length >= 9 || validBenchSet.has(playerId) || lineupSet.has(playerId)) return;
    onUpdateTactics({ bench: sanitizeBench([...validBenchIds, playerId], club.tactics.lineup) });
  };

  const removeBenchDirectlyToReserves = (playerId: string) => {
    onUpdateTactics({
      bench: sanitizeBench(
        validBenchIds.filter((id) => id !== playerId),
        club.tactics.lineup
      )
    });
  };

  const handleSwapClick = (
    group: 'lineup' | 'bench' | 'reserve' | 'bench_empty',
    playerId: string,
    index?: number
  ) => {
    if (dragMode === 'reposition' && group === 'lineup') return;
    if (!selectedSlot) {
      if (group === 'bench_empty') return;
      setSelectedSlot({ group, index, playerId });
      return;
    }
    if (
      selectedSlot.group === group &&
      selectedSlot.index === index &&
      selectedSlot.playerId === playerId
    ) {
      setSelectedSlot(null);
      return;
    }
    performSwap(selectedSlot, { group, index, playerId });
    setSelectedSlot(null);
  };

  const handlePitchPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragMode !== 'reposition' || draggingIdx === null || !pitchRef.current) return;
    const rect = pitchRef.current.getBoundingClientRect();
    const relX = clamp((e.clientX - rect.left) / rect.width, 0.08, 0.92);
    const relY = clamp((e.clientY - rect.top) / rect.height, 0.08, 0.92);

    const newSlotX = clamp(Math.round(((0.92 - relY) / 0.92) * 100), 6, 90);
    const newSlotY = clamp(Math.round(((relX - 0.08) / 0.84) * 68), 6, 62);

    const baseCoords: CustomSlotCoord[] =
      club.tactics.customPositions && club.tactics.customPositions.length === 11
        ? [...club.tactics.customPositions]
        : slots.map((s) => ({ x: s.x, y: s.y }));

    baseCoords[draggingIdx] =
      draggingIdx === 0
        ? { x: clamp(newSlotX, 5, 16), y: clamp(newSlotY, 24, 44) }
        : { x: newSlotX, y: newSlotY };

    onUpdateTactics({ customPositions: baseCoords });
  };

  const handleResetCustomPositions = () => {
    onUpdateTactics({ customPositions: undefined });
  };

  const activeYouthLeague =
    state.youthLeagues?.[club.country] ?? state.youthLeague;
  const youthStandings = activeYouthLeague
    ? sortStandings(Object.values(activeYouthLeague.standings))
    : [];

  return (
    <div className="space-y-4">
      {/* First Column MUST be 一线队; 2 rows with crisp icons so zero horizontal scroll on mobile */}
      <div className="bg-slate-900 p-1.5 rounded-xl border border-slate-800 space-y-1">
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ['squad', `一线队(${firstTeamPlayers.length})`, Users],
              ['board', '战术板', Move],
              ['matrix', '位置分布', Layers],
              ['training', '训练', Dumbbell]
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setSubTab(key)}
              className={`py-2 px-1 rounded-lg text-[10.5px] font-bold truncate transition flex flex-col items-center justify-center gap-0.5 ${
                subTab === key
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white bg-slate-950/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ['medical', `医学(${clubInjuredPlayers.length})`, HeartPulse],
              ['staff', `职员(${clubStaff.length})`, Briefcase],
              ['youth', `青训(${youthPlayers.length})`, GraduationCap],
              ['finance', '财务商务', Landmark]
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setSubTab(key)}
              className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold truncate transition flex flex-col items-center justify-center gap-0.5 ${
                subTab === key
                  ? 'bg-emerald-600 text-white shadow'
                  : key === 'youth' && state.youthTrial.intakeReady
                    ? 'text-purple-300 bg-purple-500/15'
                    : key === 'medical' && clubInjuredPlayers.length > 0
                      ? 'text-rose-300 bg-rose-500/15'
                      : 'text-slate-400 hover:text-white bg-slate-950/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 1. First Team Squad (with Filter/Sort + 25-man Registration!) */}
      {subTab === 'squad' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400" /> {club.name} · 一线队 ({firstTeamBase.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setRegModeOpen((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    regModeOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : regAudit.valid
                        ? 'bg-slate-800 text-sky-300 border-slate-700'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  }`}
                >
                  参赛注册 ({regAudit.regCount}/25)
                </button>
                <button
                  onClick={() => setSubTab('matrix')}
                  className="text-[11px] text-emerald-400 hover:underline font-semibold flex items-center gap-1"
                >
                  <Layers className="w-3.5 h-3.5" /> 位置分布图
                </button>
                {onComparePlayer && firstTeamPlayers[0] && (
                  <button
                    onClick={() => onComparePlayer(firstTeamPlayers[0])}
                    className="px-2 py-1 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold flex items-center gap-1"
                  >
                    <ArrowLeftRight className="w-3 h-3" /> 双人对比
                  </button>
                )}
              </div>
            </div>

            {/* Unified Squad Contract Overview Strip */}
            {(() => {
              const totalWage = firstTeamBase.reduce((sum, pl) => sum + pl.wage, 0);
              const expiringSoon = firstTeamBase.filter(
                (pl) => pl.contractEndSeason - state.season <= 1
              ).length;
              const avgYears =
                firstTeamBase.length > 0
                  ? (
                      firstTeamBase.reduce(
                        (sum, pl) => sum + Math.max(0, pl.contractEndSeason - state.season),
                        0
                      ) / firstTeamBase.length
                    ).toFixed(1)
                  : '0.0';
              return (
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-400">一线队周薪</span>
                    <span className="font-black text-amber-300">{formatWage(totalWage)}</span>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-400">1年内到期</span>
                    <span className={`font-black ${expiringSoon > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {expiringSoon} 人
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-400">平均合同期</span>
                    <span className="font-black text-sky-300">{avgYears} 年</span>
                  </div>
                </div>
              );
            })()}

            {/* Filter & Sort Controls */}
            <div className="flex flex-wrap gap-1 text-[11px]">
              {(
                [
                  ['ALL', '全部'],
                  ['GK', '门将'],
                  ['DEF', '后卫'],
                  ['MID', '中场'],
                  ['FWD', '前锋'],
                  ['INJURED', '伤停'],
                  ['UNREG', '未注册']
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setSquadFilter(k)}
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    squadFilter === k ? 'bg-emerald-600 text-white' : 'bg-slate-950 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <span className="text-slate-400 mr-1">排序:</span>
              {(
                [
                  ['ca', 'CA'],
                  ['value', '身价'],
                  ['goals', '进球'],
                  ['assists', '助攻'],
                  ['rating', '均分'],
                  ['wage', '周薪'],
                  ['age', '年龄']
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setSquadSort(k)}
                  className={`px-2 py-0.5 rounded border font-semibold ${
                    squadSort === k
                      ? 'bg-sky-600 border-sky-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {regModeOpen && (
              <div className="p-3 rounded-xl bg-slate-950/90 border border-amber-500/30 space-y-2 text-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex gap-1">
                    <button
                      onClick={() => setRegComp('league')}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        regComp === 'league' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      国内联赛名单
                    </button>
                    <button
                      onClick={() => setRegComp('europe')}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        regComp === 'europe' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      欧战 A/B 名单
                    </button>
                  </div>
                  <button
                    onClick={() => onAutoRegister(regComp)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-black text-[11px]"
                  >
                    一键自动合规注册
                  </button>
                </div>
                <div className="text-[11px] text-slate-300">{regAudit.rule.summary}</div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-white">
                    注册人数: <b>{regAudit.regCount}/25</b>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-300">
                    门将: <b>{regAudit.gkCount}/{regAudit.rule.minGK}</b>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-emerald-300">
                    本土青训: <b>{regAudit.hgCount}/{regAudit.rule.minHG}</b>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-sky-300">
                    U21豁免: <b>{regAudit.exemptIds.length}人</b>
                  </span>
                  {regAudit.rule.maxNonEU < 25 && (
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-rose-300">
                      非欧盟: <b>{regAudit.nonEuCount}/{regAudit.rule.maxNonEU}</b>
                    </span>
                  )}
                </div>
                {regAudit.errors.length > 0 && (
                  <div className="text-[11px] text-rose-400 font-semibold">
                    ⚠️ 合规提醒：{regAudit.errors.join('；')}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="divide-y divide-slate-800/80">
            {firstTeamPlayers.map((p) => {
              const roleBadge = lineupSet.has(p.id)
                ? '首发'
                : validBenchSet.has(p.id)
                  ? '替补'
                  : '预备';
              const arrow = getConditionArrowMeta(p.conditionArrow);
              const attrUps = Object.values(p.attrDeltas ?? {}).filter((d) => (d ?? 0) > 0).length;
              const attrDowns = Object.values(p.attrDeltas ?? {}).filter((d) => (d ?? 0) < 0).length;
              const isExempt = isPlayerU21Exempt(p);
              const isReg = regComp === 'europe' ? p.registeredEurope !== false : p.registeredLeague !== false;
              return (
                <div
                  key={p.id}
                  onClick={() => onSelectPlayer(p)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-800/60 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar
                      avatar={p.avatar}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${positionColor(
                            p.position
                          )}`}
                        >
                          {p.primaryRole ? getDetailedRoleLabel(p.primaryRole) : positionLabel(p.position)}
                        </span>
                        <span className="font-bold text-white">{p.name}</span>
                        <span
                          title={arrow.label}
                          className={`text-[10px] font-black px-1 py-0.2 rounded border ${arrow.badgeClass}`}
                        >
                          {arrow.symbol}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 rounded ${
                            roleBadge === '首发'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : roleBadge === '替补'
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {roleBadge}
                        </span>
                        {isPlayerHomegrown(p, club.country) && (
                          <span className="text-[9px] px-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {p.clubTrained ? '本队HG' : '本土'}
                          </span>
                        )}
                        {isPlayerNonEU(p) && club.country === '西班牙' && (
                          <span className="text-[9px] px-1 rounded bg-rose-500/15 text-rose-300">非欧</span>
                        )}
                        {attrUps > 0 && (
                          <span className="text-[10px] text-emerald-400 font-bold">▲{attrUps}项</span>
                        )}
                        {attrDowns > 0 && (
                          <span className="text-[10px] text-rose-400 font-bold">▼{attrDowns}项</span>
                        )}
                        {p.injuryDays > 0 && (
                          <span className="text-[10px] text-rose-400">伤{p.injuryDays}天</span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>#{p.squadNumber} · {p.age}岁</span>
                        <span className="text-amber-300 font-semibold">{formatWage(p.wage)}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${
                            p.contractEndSeason - state.season <= 1
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                              : p.contractEndSeason - state.season === 2
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                : 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          合同至{p.contractEndSeason} ({Math.max(0, p.contractEndSeason - state.season)}年)
                        </span>
                        <span>
                          {p.seasonStats.appearances}场 {p.seasonStats.goals}球 {p.seasonStats.assists}助 · 均分{' '}
                          {getAvgRating(p)} · {formatMoney(p.marketValue)}
                        </span>
                        {typeof p.valueDelta === 'number' && p.valueDelta !== 0 && (
                          <span className={`font-bold ${p.valueDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            ({p.valueDelta > 0 ? '▲' : '▼'})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {regModeOpen && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleRegistration(p.id, regComp);
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                          isExempt
                            ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                            : isReg
                              ? 'bg-emerald-600 border-emerald-400 text-white'
                              : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}
                      >
                        {isExempt ? 'U21免注' : isReg ? '已注册' : '未注册'}
                      </button>
                    )}
                    <div className="text-right">
                      <div className={`text-xs font-black ${caColorClass(p.ca)} flex items-center justify-end gap-1`}>
                        <span>{hideCA ? formatCALabel(p.ca, { compact: true }) : `CA ${p.ca}`}</span>
                        {!hideCA && typeof p.caDelta === 'number' && p.caDelta !== 0 && (
                          <span className={`text-[10px] ${p.caDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {p.caDelta > 0 ? `▲+${p.caDelta}` : `▼${p.caDelta}`}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-sky-400">
                        PA {getPADisplay(p, club.facilities.scoutingLevel, true).label}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Drag & Drop Tactics Board */}
      {subTab === 'board' && (
        <div className="space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(Object.keys(FORMATIONS) as FormationId[]).map((fm) => (
                  <button
                    key={fm}
                    onClick={() => onUpdateTactics({ formation: fm, customPositions: undefined })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      club.tactics.formation === fm
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {fm}
                  </button>
                ))}
              </div>
              <button
                onClick={onAutoPickLineup}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1 shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" /> 智能排兵
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
              <div className="flex gap-1.5">
                <button
                  onClick={() => setDragMode('swap')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    dragMode === 'swap'
                      ? 'bg-sky-600 border-sky-400 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  拖拽 / 点击换人
                </button>
                <button
                  onClick={() => {
                    setSelectedSlot(null);
                    setDragMode('reposition');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                    dragMode === 'reposition'
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <Move className="w-3 h-3" /> 自由拖动站位
                </button>
              </div>
              {club.tactics.customPositions && (
                <button
                  onClick={handleResetCustomPositions}
                  className="text-[11px] text-amber-400 flex items-center gap-1 font-semibold"
                >
                  <RotateCcw className="w-3 h-3" /> 恢复默认站位
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {dragMode === 'reposition'
                ? '按住场上球员圆点即可自由拖动微调场内站位，比赛引擎将实时遵循你的站位布置！'
                : `${FORMATION_DESCRIPTIONS[club.tactics.formation]} · 支持拖拽球员卡片至场上或点击互换`}
            </p>
          </div>

          <div
            ref={pitchRef}
            onPointerMove={handlePitchPointerMove}
            onPointerUp={() => setDraggingIdx(null)}
            onPointerLeave={() => setDraggingIdx(null)}
            className={`fm-preserve-dark relative w-full aspect-[4/5] max-h-[430px] rounded-2xl overflow-hidden border border-emerald-500/35 bg-gradient-to-b from-[#175e32] via-[#134c28] to-[#175e32] shadow-xl select-none ${
              dragMode === 'reposition' ? 'touch-none' : ''
            }`}
          >
            <div className="absolute inset-3 border border-white/30 rounded pointer-events-none">
              <div className="absolute top-1/2 left-0 right-0 border-t border-white/30" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/30" />
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-36 h-14 border-b border-x border-white/30" />
              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-36 h-14 border-t border-x border-white/30" />
            </div>

            {slots.map((slot, idx) => {
              const pid = club.tactics.lineup[idx] ?? '';
              const p = state.players[pid];
              const isSelected = selectedSlot?.group === 'lineup' && selectedSlot.index === idx;
              const fit = p ? getPositionFitScore(p, slot.role) : 0;
              const coord = club.tactics.customPositions?.[idx] ?? { x: slot.x, y: slot.y };

              const topPct = 92 - coord.x * 0.92;
              const leftPct = (coord.y / 68) * 84 + 8;

              return (
                <div
                  key={slot.index}
                  draggable={dragMode === 'swap'}
                  onDragStart={() =>
                    setDraggingPlayerPayload({ group: 'lineup', index: idx, playerId: pid })
                  }
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggingPlayerPayload) {
                      performSwap(draggingPlayerPayload, { group: 'lineup', index: idx, playerId: pid });
                      setDraggingPlayerPayload(null);
                    }
                  }}
                  onPointerDown={() => {
                    if (dragMode === 'reposition') {
                      setDraggingIdx(idx);
                    }
                  }}
                  onClick={() => handleSwapClick('lineup', pid, idx)}
                  style={{ top: `${topPct}%`, left: `${leftPct}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer transition-transform ${
                    isSelected || draggingIdx === idx ? 'scale-110 z-20' : 'z-10'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs border-2 shadow-md ${
                      isSelected || draggingIdx === idx
                        ? 'ring-4 ring-amber-400/70 border-amber-300'
                        : p?.injuryWeeks || p?.suspendedMatches
                          ? 'border-rose-400 bg-rose-900'
                          : fit < 0.75
                            ? 'border-amber-400'
                            : 'border-white/80'
                    }`}
                    style={{
                      backgroundColor: slot.role === 'GK' ? '#d97706' : club.primaryColor
                    }}
                  >
                    {p ? (hideCA ? `${starRating(p.ca).toFixed(0)}★` : p.ca) : '?'}
                  </div>
                  {/* Display FULL player name cleanly without truncating "贝林厄姆 -> 林厄姆"! */}
                  <div className="mt-0.5 px-1.5 py-0.5 rounded bg-slate-950/90 text-[9.5px] font-bold text-white whitespace-nowrap border border-white/15 shadow">
                    <span className="text-emerald-400 mr-0.5">{slot.label}</span>
                    {p ? p.name : '空缺'}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedSlot?.group === 'lineup' && typeof selectedSlot.index === 'number' && (() => {
            const sIdx = selectedSlot.index!;
            const slotObj = slots[sIdx];
            const starter = state.players[club.tactics.lineup[sIdx] ?? ''];
            const currentDuty: RoleDuty = club.tactics.slotDuties?.[sIdx] ?? 'support';
            const setDuty = (d: RoleDuty) => {
              const nextDuties: RoleDuty[] = slots.map((_, i) =>
                i === sIdx ? d : club.tactics.slotDuties?.[i] ?? 'support'
              );
              onUpdateTactics({ slotDuties: nextDuties });
            };
            return (
              <div className="bg-slate-900/90 border border-emerald-500/40 rounded-2xl p-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 truncate">
                  <span className="text-emerald-400 font-bold mr-1">[{slotObj?.label}]</span>
                  <span className="font-bold text-white">{starter?.name ?? '当前位置'}</span>
                  <span className="text-[10px] text-slate-400 ml-1.5">单兵职责：</span>
                </div>
                <div className="flex gap-1 shrink-0">
                  {(
                    [
                      ['defense', '防守'],
                      ['support', '策应'],
                      ['attack', '进攻']
                    ] as [RoleDuty, string][]
                  ).map(([d, lbl]) => (
                    <button
                      key={d}
                      onClick={() => setDuty(d)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        currentDuty === d
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 space-y-3">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (draggingPlayerPayload?.group === 'reserve') {
                  addReserveDirectlyToBench(draggingPlayerPayload.playerId);
                  setDraggingPlayerPayload(null);
                }
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-1.5">
                <span>替补席 ({validBenchIds.length}/9 · 可拖至场上或直接拖入)</span>
                {selectedSlot?.group === 'reserve' && validBenchIds.length < 9 && (
                  <button
                    onClick={() => {
                      addReserveDirectlyToBench(selectedSlot.playerId);
                      setSelectedSlot(null);
                    }}
                    className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold"
                  >
                    + 放入替补席空位
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {validBenchIds.map((pid, bIdx) => {
                  const p = state.players[pid];
                  if (!p) return null;
                  const isSelected = selectedSlot?.group === 'bench' && selectedSlot.index === bIdx;
                  return (
                    <button
                      key={pid}
                      draggable
                      onDragStart={() =>
                        setDraggingPlayerPayload({ group: 'bench', index: bIdx, playerId: pid })
                      }
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.stopPropagation();
                        if (draggingPlayerPayload) {
                          performSwap(draggingPlayerPayload, {
                            group: 'bench',
                            index: bIdx,
                            playerId: pid
                          });
                          setDraggingPlayerPayload(null);
                        }
                      }}
                      onClick={() => handleSwapClick('bench', pid, bIdx)}
                      className={`p-2 rounded-xl border text-left text-xs flex items-center justify-between ${
                        isSelected
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-slate-800/70 border-slate-700/80 text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {p.primaryRole ? getDetailedRoleLabel(p.primaryRole) : positionLabel(p.position)} · 体能 {p.fitness}%
                        </div>
                      </div>
                      <span className="font-black text-emerald-400 ml-1 shrink-0">
                        {hideCA ? `${starRating(p.ca).toFixed(1)}★` : p.ca}
                      </span>
                    </button>
                  );
                })}
                {Array.from({ length: Math.max(0, 9 - validBenchIds.length) }).map((_, emptyIdx) => (
                  <div
                    key={`empty-bench-${emptyIdx}`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.stopPropagation();
                      if (draggingPlayerPayload) {
                        performSwap(draggingPlayerPayload, {
                          group: 'bench_empty',
                          index: validBenchIds.length + emptyIdx,
                          playerId: ''
                        });
                        setDraggingPlayerPayload(null);
                      }
                    }}
                    onClick={() => handleSwapClick('bench_empty', '', validBenchIds.length + emptyIdx)}
                    className={`p-2 rounded-xl border border-dashed text-[11px] flex items-center justify-center gap-1 min-h-[50px] transition ${
                      selectedSlot?.group === 'reserve' || draggingPlayerPayload?.group === 'reserve'
                        ? 'border-emerald-400/70 bg-emerald-500/10 text-emerald-300 cursor-pointer'
                        : 'border-slate-700/70 bg-slate-950/35 text-slate-500'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>空替补位</span>
                  </div>
                ))}
              </div>
            </div>

            {reserves.length > 0 && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggingPlayerPayload?.group === 'bench') {
                    removeBenchDirectlyToReserves(draggingPlayerPayload.playerId);
                    setDraggingPlayerPayload(null);
                  }
                }}
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-400 mb-1.5">
                  <span>未进大名单（可拖入替补空位 / 点击互换）</span>
                  {selectedSlot?.group === 'bench' && (
                    <button
                      onClick={() => {
                        removeBenchDirectlyToReserves(selectedSlot.playerId);
                        setSelectedSlot(null);
                      }}
                      className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold"
                    >
                      移出替补席 ↓
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {reserves.map((p) => {
                    const isSelected =
                      selectedSlot?.group === 'reserve' && selectedSlot.playerId === p.id;
                    return (
                      <div
                        key={p.id}
                        draggable
                        onDragStart={() =>
                          setDraggingPlayerPayload({ group: 'reserve', playerId: p.id })
                        }
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggingPlayerPayload) {
                            performSwap(draggingPlayerPayload, {
                              group: 'reserve',
                              playerId: p.id
                            });
                            setDraggingPlayerPayload(null);
                          }
                        }}
                        className={`px-2 py-1 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-slate-800/50 border-slate-800 text-slate-300'
                        }`}
                        onClick={() => handleSwapClick('reserve', p.id)}
                      >
                        <span
                          className={`text-[10px] px-1 rounded border ${positionColor(p.position)}`}
                        >
                          {p.primaryRole ? getDetailedRoleLabel(p.primaryRole) : positionLabel(p.position)}
                        </span>
                        <span>{p.name}</span>
                        <span className="text-emerald-400 font-bold">
                          {hideCA ? `${starRating(p.ca).toFixed(1)}★` : p.ca}
                        </span>
                        {validBenchIds.length < 9 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addReserveDirectlyToBench(p.id);
                            }}
                            className="ml-0.5 px-1.5 py-0.5 rounded bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold hover:bg-emerald-600/45"
                            title="直接放入替补席空位"
                          >
                            +替补
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-3 text-xs">
            <div className="font-bold text-sm text-white">战术指令面板</div>
            <div>
              <div className="text-slate-400 mb-1.5">比赛心态</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['defensive', '稳守反击'],
                    ['balanced', '攻守平衡'],
                    ['attacking', '全力进攻'],
                    ['gegenpress', '高位逼抢']
                  ] as [Mentality, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => onUpdateTactics({ mentality: val })}
                    className={`py-2 rounded-lg font-semibold border ${
                      club.tactics.mentality === val
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-slate-400 mb-1.5">传球风格</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['short', '短传渗透'],
                      ['mixed', '混合传球'],
                      ['direct', '长传冲吊']
                    ] as [PassingStyle, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => onUpdateTactics({ passing: val })}
                      className={`py-1.5 rounded-lg border font-medium ${
                        club.tactics.passing === val
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1.5">比赛节奏</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['slow', '控制节奏'],
                      ['normal', '标准'],
                      ['fast', '快速推进']
                    ] as [Tempo, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => onUpdateTactics({ tempo: val })}
                      className={`py-1.5 rounded-lg border font-medium ${
                        club.tactics.tempo === val
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1.5">逼抢强度</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['low', '低位回收'],
                      ['medium', '中度逼抢'],
                      ['high', '全场紧逼']
                    ] as [IntensityLevel, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => onUpdateTactics({ pressing: val })}
                      className={`py-1.5 rounded-lg border font-medium ${
                        club.tactics.pressing === val
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1.5">防线高度</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['deep', '低位防线'],
                      ['standard', '标准防线'],
                      ['high', '造越位压上']
                    ] as [DefensiveLine, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => onUpdateTactics({ defensiveLine: val })}
                      className={`py-1.5 rounded-lg border font-medium ${
                        club.tactics.defensiveLine === val
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1.5">进攻展开宽度</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['narrow', '窄幅肋部渗透'],
                      ['balanced', '标准宽度'],
                      ['wide', '拉开边路传中']
                    ] as [TeamWidth, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => onUpdateTactics({ width: val })}
                      className={`py-1.5 rounded-lg border font-medium ${
                        (club.tactics.width ?? 'balanced') === val
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Set-Piece Takers & Opposition Instruction quick panel */}
            <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ['penaltyTakerId', '第一点球手'],
                  ['freeKickTakerId', '直接任意球手'],
                  ['cornerLeftTakerId', '主罚角球手']
                ] as const
              ).map(([field, title]) => {
                const takers = club.tactics.lineup
                  .map((id) => state.players[id])
                  .filter((p): p is Player => Boolean(p && p.position !== 'GK'));
                const val = club.tactics.setPieceTakers?.[field] ?? '';
                return (
                  <label key={field} className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">{title}</span>
                    <select
                      value={val}
                      onChange={(e) =>
                        onUpdateTactics({
                          setPieceTakers: {
                            ...(club.tactics.setPieceTakers ?? {}),
                            [field]: e.target.value || null
                          }
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[11px] font-bold outline-none"
                    >
                      <option value="">自动指派最佳</option>
                      {takers.map((t) => (
                        <option key={t.id} value={t.id}>
                          #{t.squadNumber} {t.name} (射{t.attributes.finishing}/传{t.attributes.crossing})
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Global Specialized Position Matrix */}
      {subTab === 'matrix' && (
        <PitchPositionMatrix
          players={allClubPlayers}
          primaryColor={club.primaryColor}
          secondaryColor={club.secondaryColor}
          onSelectPlayer={onSelectPlayer}
          title={`${club.shortName} · 全队 15 区域位置专精分布`}
        />
      )}

      {/* 4. Team Training Plan */}
      {subTab === 'training' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-emerald-400" /> 球队训练计划与自动托管
            </div>
            <span className="text-xs text-amber-400 font-semibold">
              训练基地 Lv.{club.facilities.trainingLevel}
            </span>
          </div>

          <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">每日自动执行默认训练</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                开启后推进日程时将按当前所选训练主题与强度自动完成每日训练（无需每天手动点选）
              </div>
            </div>
            <button
              onClick={() => onToggleAutoTraining?.(!(state.dailyTraining.autoTraining !== false))}
              className={`px-3 py-1.5 rounded-lg text-xs font-black shrink-0 border transition ${
                state.dailyTraining.autoTraining !== false
                  ? 'bg-emerald-600/25 border-emerald-400 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {state.dailyTraining.autoTraining !== false ? '已开启自动训练' : '已关闭（手动）'}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(
              [
                ['balanced', '均衡发展', '全面提升停球、传球与决断'],
                ['attacking', '进攻终结', '强化射门、盘带与门前镇定'],
                ['defending', '防守稳固', '提升抢断、站位与对抗力量'],
                ['physical', '体能强化', '重点打磨速度、耐力与敏捷'],
                ['tactical', '战术跑位', '加深视野、传球与站位意识'],
                ['recovery', '恢复理疗', '大幅恢复体能，极低受伤风险']
              ] as [TrainingFocus, string, string][]
            ).map(([key, title, desc]) => (
              <button
                key={key}
                onClick={() => onUpdateTraining(key, club.trainingIntensity)}
                className={`p-3 rounded-xl border text-left transition ${
                  club.trainingFocus === key
                    ? 'bg-emerald-600/20 border-emerald-400 text-white'
                    : 'bg-slate-800/60 border-slate-800 text-slate-300'
                }`}
              >
                <div className="font-bold text-xs flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> {title}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{desc}</div>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['light', '轻松恢复', '体能恢复快，成长较慢'],
                ['normal', '标准强度', '成长与体能保持平衡'],
                ['intense', '魔鬼训练', '潜力兑现快，略增伤病率']
              ] as [TrainingIntensity, string, string][]
            ).map(([key, title, desc]) => (
              <button
                key={key}
                onClick={() => onUpdateTraining(club.trainingFocus, key)}
                className={`p-2.5 rounded-xl border text-left ${
                  club.trainingIntensity === key
                    ? 'bg-sky-600/20 border-sky-400 text-white'
                    : 'bg-slate-800/60 border-slate-800 text-slate-300'
                }`}
              >
                <div className="font-bold text-xs">{title}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4.5 Medical Center (Injury Rehab & Workload Prevention) */}
      {subTab === 'medical' && (
        <div className="space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-black text-white flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-rose-400" /> {club.name} · 运动医学与康复中心
              </div>
              <span className="text-xs text-emerald-400 font-bold">
                医疗预算池：{formatMoney(club.budgetPools?.medicalFund ?? 0)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">当前伤病休战</div>
                <div className={`text-base font-black mt-0.5 ${clubInjuredPlayers.length > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {clubInjuredPlayers.length} 人
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">疲劳/易伤红线</div>
                <div className={`text-base font-black mt-0.5 ${medicalRiskPlayers.length > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {medicalRiskPlayers.length} 人
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">医疗组减伤率</div>
                <div className="text-base font-black text-sky-400 mt-0.5">
                  -{Math.round(bonuses.injuryReduction * 100)}%
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">康复周期提速</div>
                <div className="text-base font-black text-emerald-400 mt-0.5">
                  +{Math.round(bonuses.recoverySpeedBonus * 100)}%
                </div>
              </div>
            </div>

            {/* Active Chief Physio & Physio Team Strip */}
            <div className="flex flex-wrap gap-2 pt-1">
              {clubStaff
                .filter((s) => s.role === 'head_physio' || s.role === 'physio' || s.role === 'fitness_coach')
                .map((s) => (
                  <div
                    key={s.id}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-950/75 border border-slate-800 text-[11px] flex items-center gap-1.5"
                  >
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold text-[10px]">
                      {STAFF_ROLE_LABELS[s.role]}
                    </span>
                    <span className="font-bold text-white">{s.name}</span>
                    <span className="text-emerald-400 font-semibold">医疗 {s.attributes.medical}</span>
                  </div>
                ))}
            </div>
          </div>

          {/* Injured Rehab Ward */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-rose-300 flex items-center gap-1.5">
              <HeartPulse className="w-4 h-4" /> 当前伤病康复名单 ({clubInjuredPlayers.length})
            </div>
            {clubInjuredPlayers.length === 0 ? (
              <div className="text-xs text-emerald-400/90 py-5 text-center bg-slate-950/50 rounded-xl border border-slate-800">
                全队目前保持零伤病健康状态，首席队医团队运转良好。
              </div>
            ) : (
              <div className="space-y-2.5">
                {clubInjuredPlayers.map((p) => {
                  const sevMap: Record<NonNullable<Player['injurySeverity']>, { label: string; cls: string }> = {
                    minor: { label: '轻伤碰伤', cls: 'bg-amber-500/20 text-amber-300' },
                    light: { label: '轻度拉伤', cls: 'bg-orange-500/20 text-orange-300' },
                    moderate: { label: '中度伤停', cls: 'bg-rose-500/20 text-rose-300' },
                    severe: { label: '严重伤病', cls: 'bg-rose-600/35 text-rose-200 border border-rose-400/50' }
                  };
                  const sm = sevMap[p.injurySeverity ?? 'light'];
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => onSelectPlayer(p)}
                          className="flex items-center gap-2 text-left min-w-0"
                        >
                          <PlayerAvatar
                            avatar={p.avatar}
                            primaryColor={club.primaryColor}
                            secondaryColor={club.secondaryColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                              <span>{p.name}</span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${sm.cls}`}>
                                {sm.label}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              伤情：{p.injuryType ?? '运动损伤'} · 预计还需缺阵{' '}
                              <span className="text-rose-300 font-bold">{p.injuryDays} 天</span>
                            </div>
                          </div>
                        </button>
                        <span className="text-[11px] font-bold text-slate-300 shrink-0">
                          体能 {p.fitness}%
                        </span>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        {onApplyMedicalCare && (
                          <>
                            <button
                              onClick={() => onApplyMedicalCare(p.id, 'rest_rehab')}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-sky-300 font-bold text-[11px]"
                            >
                              水疗疏导 (€3.5万)
                            </button>
                            <button
                              onClick={() => onApplyMedicalCare(p.id, 'physio_care')}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
                            >
                              委派首席队医强化理疗 (€8万)
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Workload & High Injury-Risk Prevention Radar */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-black text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" /> 高负荷与易伤体质预防预警 ({medicalRiskPlayers.length})
              </span>
              <span className="text-[11px] text-slate-400">开启 7 日减负可降 65% 训练伤病率</span>
            </div>
            {medicalRiskPlayers.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                当前全队体能充沛且无高负荷红线预警。
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-[38vh] overflow-y-auto">
                {medicalRiskPlayers.map((p) => {
                  const lightActive = Boolean(
                    p.medicalLightLoadUntil && p.medicalLightLoadUntil >= state.currentDate
                  );
                  return (
                    <div
                      key={p.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <button
                        onClick={() => onSelectPlayer(p)}
                        className="flex items-center gap-2 text-left min-w-0"
                      >
                        <Activity className="w-4 h-4 text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                            <span>{p.name}</span>
                            {p.fitness < 82 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">
                                疲劳低体能 {p.fitness}%
                              </span>
                            )}
                            {(p.injuryProneness ?? 5) >= 12 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                                易伤体质 ({p.injuryProneness}/20)
                              </span>
                            )}
                            {lightActive && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                                减负保护至 {p.medicalLightLoadUntil?.slice(5)}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.primaryRole ? getDetailedRoleLabel(p.primaryRole) : positionLabel(p.position)} · {p.age}岁 · 士气 {p.morale}%
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        {onToggleMedicalLightLoad && (
                          <button
                            onClick={() => onToggleMedicalLightLoad(p.id)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                              lightActive
                                ? 'bg-emerald-600/25 border-emerald-400 text-emerald-300'
                                : 'bg-slate-800 border-slate-700 text-amber-300'
                            }`}
                          >
                            {lightActive ? '解除减负保护' : '7日训练减负'}
                          </button>
                        )}
                        {onApplyMedicalCare && (
                          <button
                            onClick={() => onApplyMedicalCare(p.id, 'physio_care')}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold"
                          >
                            理疗回血
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Staff System (moved inside 球队!) */}
      {subTab === 'staff' && (
        <div className="space-y-4">
          {/* Executive Delegation Desk */}
          {(() => {
            const staffBriefings = state.news
              .filter((n) => Boolean(n.staffAction))
              .slice(0, 6);
            return (
              <div className="bg-slate-900/90 border border-emerald-500/35 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-black text-emerald-300 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4" /> 高层核心职责简报与委派台
                  </span>
                  <span className="text-[10px] text-slate-400">
                    总监谈约 · 球探情报 · 队医预警 · 分析简报
                  </span>
                </div>
                {staffBriefings.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center">
                    随着赛程推进，体育总监、首席球探、首席队医与分析师将主动提交汇报供您委派或亲理。
                  </div>
                ) : (
                  <div className="space-y-2">
                    {staffBriefings.map((item) => {
                      const act = item.staffAction!;
                      const resolved = act.resolvedIndex !== undefined;
                      return (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white truncate">{item.title}</span>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {item.senderRole} · {item.date.slice(5)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 leading-relaxed">{item.body}</div>
                          {!resolved && onResolveStaffAction ? (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {act.options.map((opt, idx) => (
                                <button
                                  key={opt.id}
                                  onClick={() => onResolveStaffAction(item.id, idx)}
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                                    opt.kind === 'delegate'
                                      ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/35'
                                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/30'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div
                              className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                                act.needsManagerFollowUp
                                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              }`}
                            >
                              {act.outcomeNote}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-400" /> 教练组与医疗球探综合加成
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">总监谈约辅助</span>
                <span className="font-black text-amber-300">+{bonuses.negotiationAssistBonus} 筹码</span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">训练成长倍率</span>
                <span className="font-black text-emerald-400">x{bonuses.trainingBonus.toFixed(2)}</span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">球探考察加速</span>
                <span className="font-black text-sky-400">+{bonuses.scoutingSpeedBonus}%/周</span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">队医减伤比例</span>
                <span className="font-black text-rose-400">-{Math.round(bonuses.injuryReduction * 100)}%</span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">青训潜力加成</span>
                <span className="font-black text-purple-400">+{bonuses.youthPotentialBonus} PA</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setStaffFilter('current')}
              className={`py-1.5 rounded-lg text-xs font-bold ${
                staffFilter === 'current' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              在任职能团队 ({clubStaff.length}/{MAX_CLUB_STAFF})
            </button>
            <button
              onClick={() => setStaffFilter('market')}
              className={`py-1.5 rounded-lg text-xs font-bold ${
                staffFilter === 'market' ? 'bg-sky-600 text-white' : 'text-slate-400'
              }`}
            >
              自由职员市场 ({freeStaff.length})
            </button>
          </div>

          {staffFilter === 'current' ? (
            <div className="space-y-2">
              {clubStaff.map((s) => {
                const sevFee = getStaffTerminationFee(s, state.season);
                const roleCount = clubStaff.filter((x) => x.role === s.role).length;
                const roleCap = STAFF_ROLE_CAPS[s.role] ?? 1;
                return (
                  <div
                    key={s.id}
                    className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px] mr-1.5">
                          {STAFF_ROLE_LABELS[s.role]} ({roleCount}/{roleCap})
                        </span>
                        <span className="font-bold text-white">{s.name}</span>
                        <span className="text-slate-400 ml-1.5">{s.nationality}</span>
                      </div>
                      <button
                        onClick={() => onFireStaff(s.id)}
                        className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-[10px] font-bold shrink-0"
                      >
                        解约 (赔{formatMoney(sevFee)})
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400">{STAFF_ROLE_DESC[s.role]}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>
                        战术 {s.attributes.tactical} · 指导 {s.attributes.coaching} · 评估 {s.attributes.judging} · 医疗{' '}
                        {s.attributes.medical}
                      </span>
                      <span className="text-amber-400 font-semibold">{formatWage(s.wage)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2 max-h-[55vh] overflow-y-auto">
              {freeStaff.map((s) => (
                <div
                  key={s.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold text-[10px]">
                        {STAFF_ROLE_LABELS[s.role]}
                      </span>
                      <span className="font-bold text-white">{s.name}</span>
                      <span className="text-[10px] text-amber-400">声望 {s.reputation}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      战术 {s.attributes.tactical} · 指导 {s.attributes.coaching} · 评估 {s.attributes.judging} · 医疗{' '}
                      {s.attributes.medical} · 周薪 {formatWage(s.wage)}
                    </div>
                  </div>
                  <button
                    onClick={() => onHireStaff(s.id)}
                    className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> 聘请
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. Full U21 & U18 Academy + Monthly Fixed Scouting + Country-Matched Youth League */}
      {subTab === 'youth' && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            {(
              [
                ['u21', `U21 (${u21Players.length}/20)`],
                ['u18', `U18 (${u18Players.length}/20)`],
                ['recruit', '月度选才'],
                ['league', '青年联赛']
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setYouthSection(k)}
                className={`py-2 rounded-lg text-[11px] font-bold transition ${
                  youthSection === k ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {(youthSection === 'u21' || youthSection === 'u18') && (
            <div className="space-y-3">
              {state.youthTrial.intakeReady && state.youthTrial.candidates.length > 0 && (
                <div className="bg-purple-950/30 border border-purple-500/40 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-purple-500/30 flex items-center justify-between">
                    <span className="text-sm font-bold text-purple-200 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" /> 年度青训试训日待签新星
                    </span>
                  </div>
                  <div className="divide-y divide-purple-500/20">
                    {state.youthTrial.candidates.map((c) => {
                      const signed = state.youthTrial.signedIds.includes(c.id);
                      const paInfo = getPADisplay(c, club.facilities.scoutingLevel, true);
                      return (
                        <div key={c.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar avatar={c.avatar} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size="sm" />
                            <div>
                              <div className="font-bold text-white">{c.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {c.primaryRole ? getDetailedRoleLabel(c.primaryRole) : positionLabel(c.position)} · {c.age}岁 · CA {c.ca} · PA {paInfo.label}
                              </div>
                            </div>
                          </div>
                          <button
                            disabled={signed}
                            onClick={() => onSignYouthCandidate(c.id)}
                            className={`px-3 py-1.5 rounded-lg font-bold ${
                              signed ? 'bg-slate-800 text-slate-500' : 'bg-purple-600 hover:bg-purple-500 text-white'
                            }`}
                          >
                            {signed ? '已签约' : '签入青训'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-purple-400" /> {youthSection.toUpperCase()} 梯队阵容
                  </span>
                  <button
                    onClick={() => onFillReserveAI(youthSection)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold"
                  >
                    + 征召补全 {youthSection.toUpperCase()} 梯队
                  </button>
                </div>
                <div className="divide-y divide-slate-800/80">
                  {(youthSection === 'u21' ? u21Players : u18Players).map((p) => {
                    const paInfo = getPADisplay(p, club.facilities.scoutingLevel, true);
                    return (
                      <div key={p.id} className="px-3.5 py-3 flex items-center justify-between gap-2 hover:bg-slate-800/40">
                        <button
                          onClick={() => onSelectPlayer(p)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <PlayerAvatar avatar={p.avatar} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${positionColor(p.position)}`}>
                                {p.primaryRole ? getDetailedRoleLabel(p.primaryRole) : positionLabel(p.position)}
                              </span>
                              <span>{p.name}</span>
                              {(() => {
                                const arr = getConditionArrowMeta(p.conditionArrow);
                                return (
                                  <span className={`text-[10px] font-black px-1 rounded border ${arr.badgeClass}`}>
                                    {arr.symbol}
                                  </span>
                                );
                              })()}
                              {typeof p.caDelta === 'number' && p.caDelta !== 0 && (
                                <span
                                  className={`text-[10px] font-bold ${
                                    p.caDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {p.caDelta > 0 ? `▲+${p.caDelta}` : `▼${p.caDelta}`}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {p.age}岁 · 梯队 {p.seasonStats.appearances}场 {p.seasonStats.goals}球{' '}
                              {p.seasonStats.assists}助 · 均分 {getAvgRating(p)} ·{' '}
                              <span className={caColorClass(p.ca)}>
                                {hideCA ? formatCALabel(p.ca, { compact: true }) : `CA ${p.ca}`}
                              </span> · PA{' '}
                              <span className="text-sky-400 font-bold">{paInfo.label}</span>
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => onPromoteYouth(p.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 text-[11px] font-bold"
                          >
                            升一线队
                          </button>
                          {youthSection === 'u21' && p.age <= 19 && (
                            <button
                              onClick={() => onDemotePlayer(p.id, 'u18')}
                              className="px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold"
                            >
                              调U18
                            </button>
                          )}
                          {youthSection === 'u18' && (
                            <button
                              onClick={() => onDemotePlayer(p.id, 'u21')}
                              className="px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-sky-300 text-[10px] font-bold"
                            >
                              升U21
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {youthSection === 'recruit' && (
            <div className="space-y-4">
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <Binoculars className="w-4 h-4 text-emerald-400" /> 月度青训选才营
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-semibold">
                    {state.youthRecruitment?.lastMonthKey === state.currentDate.slice(0, 7)
                      ? '本月选才已完成（下月1日刷新）'
                      : '本月尚未开展选才'}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  球探团队每月固定发掘一批试训幼苗，其 PA 天花板取决于俱乐部声望（{club.reputation}）、青训设施 Lv.{club.facilities.youthLevel} 及球探/青训职员团队实力（+{bonuses.youthPotentialBonus} PA）。
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {YOUTH_SCOUT_REGIONS.map((reg) => (
                    <div key={reg.id} className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 text-xs space-y-2">
                      <div className="flex items-center justify-between font-bold text-white">
                        <span>{reg.label}</span>
                        <span className="text-amber-300">{formatMoney(reg.cost)}</span>
                      </div>
                      <p className="text-[11px] text-slate-400">{reg.desc}</p>
                      <button
                        onClick={() => onScoutYouthRegion(reg.id)}
                        className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                      >
                        派遣球探团队寻访
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {state.youthRecruitment && state.youthRecruitment.candidates.length > 0 && (
                <div className="bg-slate-900/80 border border-purple-500/40 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-white">
                      当前球探选才营名单（{state.youthRecruitment.lastRegion ?? '地区试训'}）
                    </span>
                    <span className="text-purple-300">点选签入梯队</span>
                  </div>
                  <div className="divide-y divide-slate-800">
                    {state.youthRecruitment.candidates.map((cand) => {
                      const signed = state.youthRecruitment!.recruitedIds.includes(cand.id);
                      const paInfo = getPADisplay(cand, club.facilities.scoutingLevel, true);
                      return (
                        <div key={cand.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerAvatar avatar={cand.avatar} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size="sm" />
                            <div>
                              <div className="font-bold text-white">{cand.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {cand.primaryRole ? getDetailedRoleLabel(cand.primaryRole) : positionLabel(cand.position)} · {cand.age}岁 · {cand.nationality} · CA {cand.ca} · PA {paInfo.label}
                              </div>
                            </div>
                          </div>
                          <button
                            disabled={signed}
                            onClick={() => onSignRecruitedYouth(cand.id)}
                            className={`px-3 py-1.5 rounded-lg font-bold shrink-0 ${
                              signed ? 'bg-slate-800 text-slate-500' : 'bg-purple-600 hover:bg-purple-500 text-white'
                            }`}
                          >
                            {signed ? '已入队' : '签约 U18'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {youthSection === 'league' && activeYouthLeague && (
            <div className="space-y-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" /> {activeYouthLeague.name}
                  </span>
                  <span className="text-xs text-slate-400">第 {activeYouthLeague.nextRound - 1} 轮战罢（每周六开战）</span>
                </div>
                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-slate-400">
                      <tr className="border-b border-slate-800">
                        <th className="py-2 pl-2 text-left">#</th>
                        <th className="py-2 text-left">{club.country}青年梯队</th>
                        <th className="py-2 text-center">赛</th>
                        <th className="py-2 text-center">胜/平/负</th>
                        <th className="py-2 pr-2 text-right">积分</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {youthStandings.map((row, idx) => {
                        const c = state.clubs[row.clubId];
                        if (!c) return null;
                        const isU = c.id === club.id;
                        return (
                          <tr key={row.clubId} className={isU ? 'bg-purple-500/15 font-bold' : ''}>
                            <td className="py-1.5 pl-2 text-slate-400">{idx + 1}</td>
                            <td className="py-1.5 flex items-center gap-1.5">
                              <ClubBadge club={c} size="xs" />
                              <span className={isU ? 'text-purple-300' : 'text-slate-200'}>{c.name} 青年队</span>
                            </td>
                            <td className="py-1.5 text-center text-slate-300">{row.played}</td>
                            <td className="py-1.5 text-center text-slate-400">
                              {row.won}/{row.drawn}/{row.lost}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-black text-white">{row.points}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                <div className="text-xs font-bold text-white">我方青年队近期战报（{activeYouthLeague.name}）</div>
                {activeYouthLeague.recentReports.length === 0 ? (
                  <div className="text-xs text-slate-500 py-3">进入常规赛季后，每周六将自动踢响 {activeYouthLeague.name}！</div>
                ) : (
                  <div className="space-y-1.5">
                    {activeYouthLeague.recentReports.map((rep) => (
                      <div key={rep.id} className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-800 text-xs flex items-center justify-between gap-2">
                        <span className="text-slate-200">{rep.summary}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{rep.date}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. Finance & Commercial Operations Ecosystem */}
      {subTab === 'finance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">俱乐部现金余额</div>
              <div className="text-base font-black text-emerald-400 mt-0.5">{formatMoney(club.balance)}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">周薪支出 / 预算</div>
              <div className="text-xs font-bold text-white mt-1">{formatWage(weeklyWages)}</div>
              <div className="text-[10px] text-slate-400">上限 {formatWage(club.wageBudget)}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">可用转会预算</div>
              <div className="text-base font-black text-sky-400 mt-0.5">{formatMoney(club.transferBudget)}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">商业影响力指数</div>
              <div className="text-base font-black text-amber-400 mt-0.5">
                {club.influence ?? club.reputation} <span className="text-[10px] text-slate-500 font-normal">/ 100</span>
              </div>
            </div>
          </div>

          {/* Budget Pool Allocation (collapsed by default) */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleFinanceSection('budget')}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left"
            >
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-sky-400" /> 俱乐部预算池与专项运营基金调拨
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400">
                  留成 {club.budgetPools?.transferSharePct ?? 75}% · 转会 {formatMoney(club.transferBudget)}
                </span>
                {openFinanceSections.budget ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </button>
            {openFinanceSections.budget && (
              <div className="px-4 pb-4 space-y-3 border-t border-slate-800/70 pt-3">
            <div className="flex items-center justify-between gap-2 bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-slate-200">
                  出售球员收益留成比例：<span className="text-emerald-400">{club.budgetPools?.transferSharePct ?? 75}%</span>
                </div>
                <div className="text-[10px] text-slate-400">决定卖人转会费实际划入引援预算池的比例（25%~90%，默认 75%）</div>
              </div>
              <input
                type="range"
                min={25}
                max={90}
                step={5}
                value={club.budgetPools?.transferSharePct ?? 75}
                onChange={(e) => onUpdateTransferSharePct?.(Number(e.target.value))}
                className="w-28 accent-emerald-500 shrink-0"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  {
                    pool: 'transfer' as const,
                    label: '转会引援预算池',
                    current: club.transferBudget,
                    amount: 5_000_000,
                    desc: '直接用于求购球员、支付签字费与浮动条款',
                    color: 'text-sky-400'
                  },
                  {
                    pool: 'youth' as const,
                    label: '青训专项基金',
                    current: club.budgetPools?.youthFund ?? 1_500_000,
                    amount: 2_000_000,
                    desc: '自动承担青训球探地区选才并加速 U18 CA 兑现',
                    color: 'text-purple-400'
                  },
                  {
                    pool: 'medical' as const,
                    label: '医疗康复经费',
                    current: club.budgetPools?.medicalFund ?? 1_000_000,
                    amount: 1_500_000,
                    desc: '减少训练及比赛意外伤病风险，缩短康复周期',
                    color: 'text-rose-400'
                  },
                  {
                    pool: 'scouting' as const,
                    label: '球探全球考察池',
                    current: club.budgetPools?.scoutingFund ?? 1_200_000,
                    amount: 1_500_000,
                    desc: '保障多线并行球探报告出炉速度与高阶 PA 勘探',
                    color: 'text-amber-400'
                  }
                ]
              ).map((item) => (
                <div
                  key={item.pool}
                  className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200">{item.label}</span>
                      <span className={`font-black ${item.color}`}>{formatMoney(item.current)}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">{item.desc}</p>
                  </div>
                  <button
                    onClick={() => onAllocateBudget(item.pool, item.amount)}
                    className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600/30 border border-slate-700 hover:border-emerald-500/50 text-emerald-300 font-bold text-[11px] transition"
                  >
                    从账面盈利拨付 +{formatMoney(item.amount)}
                  </button>
                </div>
              ))}
            </div>
              </div>
            )}
          </div>

          {/* Stadium Expansion, Ticket Pricing & Jersey Pricing (collapsed by default) */}
          {(() => {
            const com = ensureClubCommercial(club);
            const comRev = computeWeeklyCommercialRevenue(club);
            const curMerch = MERCHANDISE_TIERS.find((t) => t.tier === com.merchandiseTier) ?? MERCHANDISE_TIERS[0];
            const nextMerch = MERCHANDISE_TIERS.find((t) => t.tier === com.merchandiseTier + 1);
            return (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleFinanceSection('stadium')}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left"
                >
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Landmark className="w-4 h-4 text-emerald-400" /> 球场扩建与票价 / 球衣定价
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-slate-400">
                      上座率 {Math.round(comRev.attendanceRate * 100)}% · 票€{com.ticketPriceEur} · 衣€{com.jerseyPriceEur}
                    </span>
                    {openFinanceSections.stadium ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>
                {openFinanceSections.stadium && (
                  <div className="px-4 pb-4 space-y-3 border-t border-slate-800/70 pt-3 text-xs">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400">预计上座率</div>
                        <div className="text-sm font-black text-emerald-400 mt-0.5">
                          {Math.round(comRev.attendanceRate * 100)}%
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{club.stadiumCapacity.toLocaleString('zh-CN')}座</div>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400">周门票 / 周边</div>
                        <div className="text-xs font-black text-sky-400 mt-1">
                          {formatMoney(comRev.ticketIncome + comRev.merchIncome)}
                        </div>
                        <div className="text-[10px] text-slate-500">票 {formatMoney(comRev.ticketIncome)}</div>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400">球迷满意度</div>
                        <div className={`text-sm font-black mt-0.5 ${com.fanSatisfaction >= 70 ? 'text-emerald-400' : com.fanSatisfaction >= 50 ? 'text-amber-400' : 'text-rose-400'}`}>
                          {com.fanSatisfaction}%
                        </div>
                        <div className="text-[10px] text-slate-500">{curMerch.label.split(' ')[0]}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-200">主场球票定价</span>
                          <span className="font-black text-emerald-400">€{com.ticketPriceEur}</span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={140}
                          step={5}
                          value={com.ticketPriceEur}
                          onChange={(e) => onSetPricing?.(Number(e.target.value), com.jerseyPriceEur)}
                          className="w-full accent-emerald-500"
                        />
                        <div className="text-[10px] text-slate-400">
                          低价提升上座率与球迷满意度；高价提高单客收入但压低上座率
                        </div>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-200">官方球衣定价</span>
                          <span className="font-black text-amber-400">€{com.jerseyPriceEur}</span>
                        </div>
                        <input
                          type="range"
                          min={40}
                          max={160}
                          step={5}
                          value={com.jerseyPriceEur}
                          onChange={(e) => onSetPricing?.(com.ticketPriceEur, Number(e.target.value))}
                          className="w-full accent-amber-500"
                        />
                        <div className="text-[10px] text-slate-400">
                          与全球影响力及周边电商等级联动，决定每周球衣销量营收
                        </div>
                      </div>
                    </div>

                    {com.stadiumExpansion ? (
                      <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs">
                        🏗️ 正在施工扩建：{com.stadiumExpansion.label}（+{com.stadiumExpansion.addSeats.toLocaleString('zh-CN')} 座），预计 {com.stadiumExpansion.finishDate} 竣工
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {STADIUM_EXPANSION_PLANS.map((plan) => (
                          <button
                            key={plan.id}
                            onClick={() => onStartStadiumExpansion?.(plan.id)}
                            className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-emerald-600/20 border border-slate-800 hover:border-emerald-500/40 text-left space-y-1 transition"
                          >
                            <div className="font-bold text-white text-[11px]">{plan.label}</div>
                            <div className="text-[10px] text-emerald-400">+{plan.addSeats.toLocaleString('zh-CN')} 座 · {plan.days}天完工</div>
                            <div className="text-[10px] text-amber-300 font-bold">造价 {formatMoney(plan.cost)}</div>
                          </button>
                        ))}
                      </div>
                    )}

                    {nextMerch ? (
                      <button
                        onClick={() => onUpgradeMerchandise?.()}
                        className="w-full py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-200 font-bold text-xs"
                      >
                        升级商业版图：{nextMerch.label}（{formatMoney(nextMerch.cost)} · 周边收入 {nextMerch.mult}x · 影响力 +5）
                      </button>
                    ) : (
                      <div className="text-[11px] text-emerald-400 font-bold text-center py-1">
                        已解锁最高商业版图：{curMerch.label}（{curMerch.mult}x 收益）
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Commercial Campaigns to Grow Influence (collapsed by default) */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleFinanceSection('campaigns')}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left"
            >
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-amber-400" /> 全球商业推广（提升影响力解锁顶级赞助）
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400">
                  影响力 {club.influence ?? club.reputation}/100 · {COMMERCIAL_CAMPAIGNS.length}项
                </span>
                {openFinanceSections.campaigns ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </button>
            {openFinanceSections.campaigns && (
              <div className="px-4 pb-4 border-t border-slate-800/70 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {COMMERCIAL_CAMPAIGNS.map((camp) => (
                <div
                  key={camp.id}
                  className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-white">{camp.name}</div>
                    <div className="text-[10px] text-amber-300 mt-0.5">
                      影响力 +{camp.influenceGain} · 声望 +{camp.repGain}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">{camp.desc}</p>
                  </div>
                  <button
                    onClick={() => onRunCampaign(camp.id)}
                    className="w-full py-1.5 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/40 text-amber-200 font-bold text-[11px]"
                  >
                    投入 {formatMoney(camp.cost)} 推广
                  </button>
                </div>
              ))}
            </div>
              </div>
            )}
          </div>

          {/* Active Sponsors & Available Sponsorship Tenders (collapsed by default) */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleFinanceSection('sponsors')}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left"
            >
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-emerald-400" /> 在执行赞助合约 & 商务招商大厅
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400">
                  已签 {(club.sponsorships ?? []).length} 份 · {formatMoney((club.sponsorships ?? []).reduce((s, d) => s + d.weeklyIncome, 0))}/周
                </span>
                {openFinanceSections.sponsors ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </button>
            {openFinanceSections.sponsors && (
              <div className="px-4 pb-4 space-y-3 border-t border-slate-800/70 pt-3">

            {(club.sponsorships ?? []).length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(club.sponsorships ?? []).map((sp) => (
                  <div
                    key={sp.id}
                    className="bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-2.5 text-xs"
                  >
                    <div className="text-[10px] text-emerald-300 uppercase font-bold">
                      {sp.slot === 'shirt' ? '胸前主赞助' : sp.slot === 'sleeve' ? '衣袖广告' : '球场冠名'}
                    </div>
                    <div className="font-bold text-white truncate">{sp.sponsorName}</div>
                    <div className="text-[10px] text-slate-300 mt-1">
                      {formatMoney(sp.weeklyIncome)}/周 · 赢球奖金 {formatMoney(sp.winBonus)} · 至 {sp.endSeason}赛季
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              {SPONSOR_TEMPLATES.map((tpl) => {
                const influence = club.influence ?? club.reputation;
                const unlocked = influence >= tpl.minInfluence;
                const existing = (club.sponsorships ?? []).find((d) => d.slot === tpl.slot);
                const alreadyHigher = existing && existing.weeklyIncome >= tpl.baseWeeklyIncome;
                return (
                  <div
                    key={tpl.id}
                    className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                          {tpl.slot === 'shirt' ? '胸前' : tpl.slot === 'sleeve' ? '衣袖' : '球场'}
                        </span>
                        <span className="font-bold text-white">{tpl.sponsorName}</span>
                        <span
                          className={`text-[10px] font-bold ${
                            unlocked ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          需影响力 {tpl.minInfluence}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">{tpl.desc}</p>
                      <div className="text-[10px] text-amber-300 mt-0.5">
                        基础周入 {formatMoney(tpl.baseWeeklyIncome)} · 赢球 +{formatMoney(tpl.winBonus)} · 签约 {tpl.years} 年
                      </div>
                    </div>
                    <button
                      disabled={!unlocked || Boolean(alreadyHigher)}
                      onClick={() => onSignSponsor(tpl.id)}
                      className={`px-3 py-2 rounded-lg text-[11px] font-bold shrink-0 ${
                        !unlocked || alreadyHigher
                          ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {alreadyHigher ? '已有更优合约' : unlocked ? '签约升级' : '影响力不足'}
                    </button>
                  </div>
                );
              })}
            </div>
              </div>
            )}
          </div>

          {/* Transfer Obligations & Clauses Ledger */}
          {(state.transferObligations ?? []).some(
            (ob) => !ob.settled && (ob.payerClubId === club.id || ob.payeeClubId === club.id)
          ) && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-800 text-xs font-bold text-amber-300 flex items-center justify-between">
                <span>转会分期账本与附加分成条款</span>
                <span className="text-[10px] text-slate-400">每月1日/触发条件自动兑现</span>
              </div>
              <div className="divide-y divide-slate-800/70 max-h-56 overflow-y-auto">
                {(state.transferObligations ?? [])
                  .filter((ob) => !ob.settled && (ob.payerClubId === club.id || ob.payeeClubId === club.id))
                  .map((ob) => {
                    const isPayable = ob.payerClubId === club.id;
                    const typeLbl =
                      ob.type === 'installment'
                        ? `12月分期（余 ${ob.remainingMonths ?? 0} 期）`
                        : ob.type === 'appearance_addon'
                          ? `满${ob.triggerAppearances ?? 25}场里程碑浮动`
                          : ob.type === 'sell_on_clause'
                            ? `二次转会分成条款 (${ob.sellOnPct ?? 0}%)`
                            : `进球奖励条款 (${formatMoney(ob.perGoalAmount ?? 0)}/球)`;
                    return (
                      <div key={ob.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-200">
                            {ob.playerName} · <span className="text-[11px] font-normal text-slate-400">{typeLbl}</span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {isPayable ? `待支付 -> ${state.clubs[ob.payeeClubId]?.shortName ?? '球员方'}` : `待收取 <- ${state.clubs[ob.payerClubId]?.shortName ?? ''}`}
                          </div>
                        </div>
                        <span className={`font-black ${isPayable ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {ob.type === 'sell_on_clause'
                            ? `${ob.sellOnPct}%`
                            : `${isPayable ? '-' : '+'}${formatMoney(ob.remainingAmount || ob.totalAmount)}`}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 text-sm font-bold text-white flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-400" /> 俱乐部近期收支流水
            </div>
            <div className="divide-y divide-slate-800/80 max-h-80 overflow-y-auto">
              {club.financeHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  每周一与主场比赛日后自动结算门票、赞助分成、医疗青训与薪资账单。
                </div>
              ) : (
                club.financeHistory.map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="text-slate-200 font-medium">{entry.description}</div>
                      <div className="text-[10px] text-slate-500">{entry.date}</div>
                    </div>
                    <span className={`font-bold ${entry.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {entry.amount >= 0 ? '+' : ''}
                      {formatMoney(entry.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
