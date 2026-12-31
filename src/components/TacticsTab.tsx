import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Binoculars,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  Megaphone,
  Move,
  Plus,
  RotateCcw,
  Scale,
  Shield,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trophy,
  UserPlus,
  Users,
  Wand2,
  Zap
} from 'lucide-react';
import { FORMATIONS, FORMATION_DESCRIPTIONS } from '../data/formations';
import { instructionFeedback, tacticalFamiliarityLabel } from '../engine/tacticsFeedback';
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
  TIER_LABEL,
  TICKET_TIERS,
  ensurePricing,
  priceIndex,
  projectMatchday,
  type TicketTier
} from '../engine/ticketEngine';
import type { TicketPricing } from '../types/game';
import {
  ensureScoutRegions,
  getClubStaffBonuses,
  getStaffTerminationFee,
  MAX_CLUB_STAFF,
  STAFF_ROLE_CAPS,
  STAFF_ROLE_DESC,
  STAFF_ROLE_LABELS
} from '../engine/staffEngine';
import {
  SCOUT_REGION_LABELS,
  SCOUT_REGION_LABELS_EN
} from '../engine/scoutingEngine';
import {
  auditClubRegistration,
  isPlayerHomegrown,
  isPlayerNonEU,
  isPlayerU21Exempt
} from '../engine/registrationEngine';
import { sortStandings } from '../engine/scheduler';
import { YOUTH_SCOUT_REGIONS } from '../engine/seasonEngine';
import { getSquadTier } from '../engine/utils';
import { FinanceCharts } from './tactics/FinanceCharts';
import { YouthTrialCards } from './tactics/YouthTrialCards';
import {
  useLang,
  tL,
  displayClubName,
  displayPlayerName,
  formatDateLocalized
} from '../i18n';
import {
  displayCountry,
  displayLeague,
  displayStaffRole,
  ROLE_EN,
  POSITION_EN,
  TRAINING_FOCUS_EN,
  TRAINING_INTENSITY_EN,
  MENTALITY_EN,
  FORMATION_DESC_EN,
  displaySquadStatus
} from '../i18n/gameLabels';
import { SQUAD_STATUSES } from '../engine/squadStatusEngine';
import type { SquadStatus } from '../types/game';
import type { StaffRole } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { PitchPositionMatrix } from './PitchPositionMatrix';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayerTable } from './PlayerTable';

const COND_ARROW_EN: Record<number, string> = {
  5: 'Peak Form',
  4: 'Good Form',
  3: 'Average Form',
  2: 'Poor Form',
  1: 'Terrible Form'
};

const getCAVerbalGradeEn = (ca: number): string => {
  if (ca >= 180) return 'World Class';
  if (ca >= 165) return 'European Elite';
  if (ca >= 150) return 'Top Starter';
  if (ca >= 135) return 'Top-5 League';
  if (ca >= 120) return 'Squad Player';
  if (ca >= 100) return 'Backup Depth';
  return 'Youth / Reserve';
};

const STAFF_ROLE_DESC_EN: Record<StaffRole, string> = {
  director_of_football: 'Leads transfer talks, renewals, pre-negotiations & squad clear-outs',
  assistant: 'Manages tactical familiarity, team talks, press duties & daily training',
  coach: 'Runs technical, tactical & positional retraining sessions',
  chief_scout: 'Oversees scouting network, daily recommendations & PA accuracy',
  scout: 'Expands scouting coverage, report speed & youth discovery rate',
  fitness_coach: 'Speeds post-match recovery & eases congested fixture fatigue',
  gk_coach: 'Develops goalkeeper reflexes, positioning & handling',
  youth_head: 'Directs academy strategy & boosts U18/U21 intake PA ceilings',
  youth_coach: 'Coaches U21/U18 squads & accelerates youth CA growth',
  head_physio: 'Runs medical center, injury-risk warnings & rehab protocols',
  physio: 'Supports daily physio care & reduces injury absence days',
  analyst: 'Delivers opponent weakness briefings & tactical tweaks'
};

const YOUTH_SCOUT_REGION_EN: Record<string, { label: string; desc: string }> = {
  domestic: {
    label: 'Domestic Academies',
    desc: 'Local school & youth talents; technically sound and quick to adapt'
  },
  south_america: {
    label: 'South America Network',
    desc: 'Creative street-football prospects with elite attacking ceilings'
  },
  iberian: {
    label: 'Iberian Possession Camp',
    desc: 'High-vision midfield prospects built for quick combination play'
  },
  west_africa: {
    label: 'West Africa Athletic Camp',
    desc: 'Explosive pace & stamina prospects; ideal wingers & center-backs'
  },
  central_europe: {
    label: 'Nordic & Balkan Camp',
    desc: 'Disciplined, high-decision prospects rich in GKs & box-to-box mids'
  }
};

const SPONSOR_TEMPLATE_EN: Record<string, { sponsorName: string; desc: string }> = {
  sp_sleeve_local: {
    sponsorName: 'EuroPower Battery Partner',
    desc: 'Steady industrial sleeve deal with low threshold and win bonuses.'
  },
  sp_sleeve_fintech: {
    sponsorName: 'SkyBridge Digital Pay',
    desc: 'Fintech sleeve sponsor for high-influence clubs boosting cashflow.'
  },
  sp_sleeve_ai: {
    sponsorName: 'DeepFlow Sports AI',
    desc: 'Elite digital sleeve deal for clubs with Influence ≥ 78.'
  },
  sp_stadium_drink: {
    sponsorName: 'Nordic Sport Drinks',
    desc: 'Training center hydration & pitchside LED signage partnership.'
  },
  sp_stadium_auto: {
    sponsorName: 'Vortex Luxury EV',
    desc: 'Major European automaker official stadium mobility partner.'
  },
  sp_stadium_airline: {
    sponsorName: 'Emirates Horizon Airways',
    desc: 'Flagship global airline stadium naming deal for world elites.'
  },
  sp_shirt_elite: {
    sponsorName: 'Apex Global Front-of-Shirt',
    desc: 'Replaces base shirt sponsor to elevate revenue (Influence ≥ 74).'
  },
  sp_shirt_legend: {
    sponsorName: 'Titan Sovereign Main Deal',
    desc: 'Football’s richest front-of-shirt sponsorship (Influence ≥ 88).'
  }
};

const COMMERCIAL_CAMPAIGN_EN: Record<string, { name: string; desc: string }> = {
  digital_media: {
    name: 'Global Social & Doc Series',
    desc: 'Spend €600K on behind-the-scenes content for steady +4 Influence.'
  },
  youth_brand_doc: {
    name: 'Academy Story IP Campaign',
    desc: 'Showcase club youth culture globally to gain +5 Influence.'
  },
  vip_hospitality: {
    name: 'VIP Boxes & Legends Night',
    desc: 'Invest €1.4M upgrading sponsor hospitality for +7 Influence.'
  },
  legends_match: {
    name: 'Global Legends Charity Match',
    desc: 'Televised alumni showcase boosting commercial prestige & fans.'
  },
  global_ecommerce: {
    name: 'Cross-Border Merch Expansion',
    desc: 'Direct kit shipping to Asia/Americas for +10 Influence.'
  },
  asian_tour: {
    name: 'International Brand Pop-Up Tour',
    desc: 'Invest €2.8M abroad to surge club Influence by +12.'
  }
};

const STADIUM_PLAN_EN: Record<string, string> = {
  small: 'Local Stand Expansion',
  medium: 'Double-Tier New Stand',
  major: 'Flagship Stadium Renovation'
};

const MERCH_TIER_EN: Record<number, string> = {
  1: 'Lv.1 Official Stadium Store',
  2: 'Lv.2 Euro Flagship Retail',
  3: 'Lv.3 Global E-Commerce Empire'
};

interface TacticsTabProps {
  state: GameState;
  deepLinkRoute?: { subTab?: string; nonce: number } | null;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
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
  onSetTicketPricing?: (pricing: TicketPricing) => void;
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
  controlledSubTab,
  onSubTabChange,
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
  onSetTicketPricing,
  onStartStadiumExpansion,
  onUpgradeMerchandise,
  onComparePlayer,
  onApplyMedicalCare,
  onToggleMedicalLightLoad,
  onResolveStaffAction
}) => {
  const lang = useLang();
  const hideCA = shouldHideCA();
  const roleTag = (p: Player): string =>
    lang === 'en'
      ? p.primaryRole
        ? ROLE_EN[p.primaryRole] ?? p.primaryRole
        : POSITION_EN[p.position]
      : p.primaryRole
        ? getDetailedRoleLabel(p.primaryRole)
        : positionLabel(p.position);
  const staffRoleLabel = (role: StaffRole): string =>
    lang === 'en'
      ? role === 'youth_head'
        ? 'Head of Youth Dev.'
        : displayStaffRole(role, STAFF_ROLE_LABELS[role], lang)
      : STAFF_ROLE_LABELS[role];
  const staffRoleDesc = (role: StaffRole): string =>
    lang === 'en' ? STAFF_ROLE_DESC_EN[role] : STAFF_ROLE_DESC[role];
  const caLabel = (ca: number, compact = false): string => {
    if (!hideCA || lang !== 'en') return formatCALabel(ca, { compact });
    if (compact) return getCAVerbalGradeEn(ca);
    return `${starRating(ca).toFixed(1)}★ (${getCAVerbalGradeEn(ca)})`;
  };
  const paLabel = (p: Player): string => {
    const raw = getPADisplay(p, club.facilities.scoutingLevel, true).label;
    if (lang !== 'en') return raw;
    if (raw === 'PA 已隐藏') return 'Hidden';
    if (raw === '未探明') return 'Unscouted';
    return raw;
  };
  const regSummary = (): string => {
    if (lang !== 'en') return regAudit.rule.summary;
    const { rule } = regAudit;
    if (regComp === 'europe') {
      return `Max ${rule.maxSenior} A-list (min ${rule.minGK} GK, ${rule.minHG} HG incl. ${rule.minClubTrained} club-trained). U21 B-list exempt.`;
    }
    const nonEuPart = rule.maxNonEU < 25 ? ` Max ${rule.maxNonEU} non-EU.` : '';
    const hgPart = rule.minHG > 0 ? ` Min ${rule.minHG} HG.` : '';
    return `Max ${rule.maxSenior} senior players (min ${rule.minGK} GK).${hgPart}${nonEuPart} U21 exempt.`;
  };
  const regErrors = (): string[] => {
    if (lang !== 'en') return regAudit.errors;
    const errs: string[] = [];
    if (regAudit.regCount > regAudit.rule.maxSenior) {
      errs.push(`Too many registered: ${regAudit.regCount}/${regAudit.rule.maxSenior}`);
    }
    if (regAudit.gkCount < regAudit.rule.minGK) {
      errs.push(`Need at least ${regAudit.rule.minGK} GK`);
    }
    if (regAudit.rule.maxNonEU < 25 && regAudit.nonEuCount > regAudit.rule.maxNonEU) {
      errs.push(`Non-EU limit exceeded: ${regAudit.nonEuCount}/${regAudit.rule.maxNonEU}`);
    }
    const maxNonHG = regAudit.rule.maxSenior - regAudit.rule.minHG;
    if (regAudit.rule.minHG > 0 && regAudit.regCount - regAudit.hgCount > maxNonHG) {
      errs.push(`Too many non-HG players: ${regAudit.regCount - regAudit.hgCount}/${maxNonHG}`);
    }
    if (regAudit.rule.minClubTrained > 0 && regAudit.regCount - regAudit.clubTrainedCount > regAudit.rule.maxSenior - regAudit.rule.minClubTrained) {
      errs.push(`Need at least ${regAudit.rule.minClubTrained} club-trained slots`);
    }
    return errs;
  };
  const merchTierLabel = (tier: number, zhLabel: string): string =>
    lang === 'en' ? MERCH_TIER_EN[tier] ?? zhLabel : zhLabel;
  // MUST default to 一线队 (squad), NOT 战术板 (board)!
  const [subTabState, setSubTabState] = useState<
    'squad' | 'board' | 'matrix' | 'training' | 'medical' | 'staff' | 'youth' | 'finance'
  >('squad');
  const subTab = (controlledSubTab as typeof subTabState | undefined) ?? subTabState;
  const setSubTab = (v: typeof subTabState) => { setSubTabState(v); onSubTabChange?.(v); };
  const [dragMode, setDragMode] = useState<'swap' | 'reposition'>('swap');
  const [staffFilter, setStaffFilter] = useState<'current' | 'market'>('current');
  const [staffCategory, setStaffCategory] = useState<'ALL' | 'mgmt' | 'coach' | 'scout' | 'youth' | 'med'>('ALL');
  const [briefingsOpen, setBriefingsOpen] = useState(false);
  const [youthSection, setYouthSection] = useState<'u21' | 'u18' | 'recruit' | 'league'>('u21');
  const [squadFilter, setSquadFilter] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD' | 'INJURED' | 'UNREG'>('ALL');
  const [squadSort, setSquadSort] = useState<'ca' | 'value' | 'goals' | 'assists' | 'rating' | 'wage' | 'age'>('ca');
  const [squadSortDir, setSquadSortDir] = useState<'asc' | 'desc'>('desc');
  const handleSquadSort = (key: string) => {
    const k = key as typeof squadSort;
    if (k === squadSort) setSquadSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else { setSquadSort(k); setSquadSortDir(k === 'age' ? 'asc' : 'desc'); }
  };
  const [statusFilter, setStatusFilter] = useState<'ALL' | SquadStatus>('ALL');
  const [youthSort, setYouthSort] = useState<'ca' | 'age' | 'goals' | 'assists' | 'rating'>('ca');
  const [youthSortDir, setYouthSortDir] = useState<'asc' | 'desc'>('desc');
  const handleYouthSort = (key: string) => {
    const k = key as typeof youthSort;
    if (k === youthSort) setYouthSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else { setYouthSort(k); setYouthSortDir(k === 'age' ? 'asc' : 'desc'); }
  };
  const sortYouth = (list: Player[]) => [...list].sort((a, b) => {
    const dir = youthSortDir === 'desc' ? 1 : -1;
    switch (youthSort) {
      case 'age': return youthSortDir === 'asc' ? a.age - b.age : b.age - a.age;
      case 'goals': return dir * (b.seasonStats.goals - a.seasonStats.goals);
      case 'assists': return dir * (b.seasonStats.assists - a.seasonStats.assists);
      case 'rating': return dir * (ratingNum(b) - ratingNum(a));
      default: return dir * (b.ca - a.ca);
    }
  });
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
    .filter((p) => statusFilter === 'ALL' || p.squadStatus === statusFilter)
    .filter((p) => {
      if (squadFilter === 'ALL') return true;
      if (squadFilter === 'INJURED') return p.injuryDays > 0 || p.suspendedMatches > 0;
      if (squadFilter === 'UNREG') return !isPlayerU21Exempt(p) && p.registeredLeague === false;
      return p.position === squadFilter;
    })
    .sort((a, b) => {
      const dir = squadSortDir === 'desc' ? 1 : -1;
      switch (squadSort) {
        case 'value':
          return dir * (b.marketValue - a.marketValue);
        case 'goals':
          return dir * (b.seasonStats.goals - a.seasonStats.goals);
        case 'assists':
          return dir * (b.seasonStats.assists - a.seasonStats.assists);
        case 'rating':
          return dir * (ratingNum(b) - ratingNum(a));
        case 'wage':
          return dir * (b.wage - a.wage);
        case 'age':
          return squadSortDir === 'asc' ? a.age - b.age : b.age - a.age;
        default:
          return dir * (b.ca - a.ca);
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
      <div className="fm-subnav bg-slate-900 p-1.5 rounded-xl border border-slate-800 space-y-1">
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ['squad', tL(lang, `一线队(${firstTeamPlayers.length})`, `First Team (${firstTeamPlayers.length})`), Users],
              ['board', tL(lang, '战术板', 'Tactics'), Move],
              ['matrix', tL(lang, '位置分布', 'Pos Map'), Layers],
              ['training', tL(lang, '训练', 'Training'), Dumbbell]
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
              ['medical', tL(lang, `医学(${clubInjuredPlayers.length})`, `Medical (${clubInjuredPlayers.length})`), HeartPulse],
              ['staff', tL(lang, `职员(${clubStaff.length})`, `Staff (${clubStaff.length})`), Briefcase],
              ['youth', tL(lang, `青训(${youthPlayers.length})`, `Youth (${youthPlayers.length})`), GraduationCap],
              ['finance', tL(lang, '财务商务', 'Finance'), Landmark]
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
        <div className="fm-squad bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="fm-squad-head px-4 py-3 border-b border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400" /> {displayClubName(club, false, lang)} · {tL(lang, '一线队', 'First Team')} ({firstTeamBase.length})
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
                  {tL(lang, '参赛注册', 'Registration')} ({regAudit.regCount}/25)
                </button>
                <button
                  onClick={() => setSubTab('matrix')}
                  className="fm-hide-portrait text-[11px] text-emerald-400 hover:underline font-semibold flex items-center gap-1"
                >
                  <Layers className="w-3.5 h-3.5" /> {tL(lang, '位置分布图', 'Pos Map')}
                </button>
                {onComparePlayer && firstTeamPlayers[0] && (
                  <button
                    onClick={() => onComparePlayer(firstTeamPlayers[0])}
                    className="fm-hide-portrait px-2 py-1 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold flex items-center gap-1"
                  >
                    <ArrowLeftRight className="w-3 h-3" /> {tL(lang, '双人对比', 'Compare')}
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
                <div className="fm-squad-kpi grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-400">{tL(lang, '一线队周薪', 'Weekly Wages')}</span>
                    <span className="font-black text-amber-300">{formatWage(totalWage)}</span>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-400">{tL(lang, '1年内到期', 'Expiring ≤1y')}</span>
                    <span className={`font-black ${expiringSoon > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {tL(lang, `${expiringSoon} 人`, `${expiringSoon}`)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-400">{tL(lang, '平均合同期', 'Avg Contract')}</span>
                    <span className="font-black text-sky-300">{tL(lang, `${avgYears} 年`, `${avgYears}y`)}</span>
                  </div>
                </div>
              );
            })()}

            {/* Filter & Sort Controls */}
            <div className="fm-chiprow fm-chiprow-pos flex flex-wrap gap-1 text-[11px]">
              {(
                [
                  ['ALL', tL(lang, '全部', 'All')],
                  ['GK', tL(lang, '门将', 'GK')],
                  ['DEF', tL(lang, '后卫', 'DEF')],
                  ['MID', tL(lang, '中场', 'MID')],
                  ['FWD', tL(lang, '前锋', 'FWD')],
                  ['INJURED', tL(lang, '伤停', 'Injured')],
                  ['UNREG', tL(lang, '未注册', 'Unreg.')]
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
            <div className="fm-chiprow fm-chiprow-status flex flex-wrap items-center gap-1 text-[11px]">
              <span className="text-slate-400 mr-1">{tL(lang, '定位:', 'Role:')}</span>
              {(['ALL', ...SQUAD_STATUSES] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setStatusFilter(k)}
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    statusFilter === k ? 'bg-sky-600 text-white' : 'bg-slate-950 text-slate-400'
                  }`}
                >
                  {k === 'ALL' ? tL(lang, '全部定位', 'All Roles') : displaySquadStatus(k, lang)}
                  {k !== 'ALL' && (
                    <span className="opacity-70"> {firstTeamBase.filter((p) => p.squadStatus === k).length}</span>
                  )}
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
                      {tL(lang, '国内联赛名单', 'Domestic League')}
                    </button>
                    <button
                      onClick={() => setRegComp('europe')}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        regComp === 'europe' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {tL(lang, '欧战 A/B 名单', 'UEFA A/B List')}
                    </button>
                  </div>
                  <button
                    onClick={() => onAutoRegister(regComp)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-black text-[11px]"
                  >
                    {tL(lang, '一键自动合规注册', 'Auto-Register')}
                  </button>
                </div>
                <div className="text-[11px] text-slate-300">{regSummary()}</div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-white">
                    {tL(lang, '注册人数', 'Registered')}: <b>{regAudit.regCount}/25</b>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-300">
                    {tL(lang, '门将', 'GK')}: <b>{regAudit.gkCount}/{regAudit.rule.minGK}</b>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-emerald-300">
                    {tL(lang, '本土青训', 'Homegrown')}: <b>{regAudit.hgCount}/{regAudit.rule.minHG}</b>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-sky-300">
                    {tL(lang, 'U21豁免', 'U21 Exempt')}: <b>{tL(lang, `${regAudit.exemptIds.length}人`, `${regAudit.exemptIds.length}`)}</b>
                  </span>
                  {regAudit.rule.maxNonEU < 25 && (
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-rose-300">
                      {tL(lang, '非欧盟', 'Non-EU')}: <b>{regAudit.nonEuCount}/{regAudit.rule.maxNonEU}</b>
                    </span>
                  )}
                </div>
                {regAudit.errors.length > 0 && (
                  <div className="text-[11px] text-rose-400 font-semibold">
                    {tL(lang, '⚠️ 合规提醒：', '⚠️ Compliance: ')}{regErrors().join(tL(lang, '；', '; '))}
                  </div>
                )}
              </div>
            )}
          </div>
          <PlayerTable
            className="fm-ptable-squad"
            sortKey={squadSort}
            sortDir={squadSortDir}
            onSort={handleSquadSort}
            columns={[
              { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
              { key: 'name', label: tL(lang, '姓名', 'Name') },
              { key: 'role', label: tL(lang, '角色', 'Role'), align: 'center' },
              { key: 'status', label: tL(lang, '定位', 'Status'), align: 'center' },
              { key: 'number', label: tL(lang, '号码', 'No.'), align: 'right' },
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
              ...(regModeOpen ? [{ key: 'action', label: tL(lang, '注册', 'Reg.'), align: 'center' as const }] : [])
            ]}
          >
            {firstTeamPlayers.map((p) => {
              const roleBadge = lineupSet.has(p.id) ? 'starter' : validBenchSet.has(p.id) ? 'sub' : 'res';
              const arrow = getConditionArrowMeta(p.conditionArrow);
              const arrowLabel = lang === 'en' ? COND_ARROW_EN[p.conditionArrow ?? 3] ?? arrow.label : arrow.label;
              const attrUps = Object.values(p.attrDeltas ?? {}).filter((d) => (d ?? 0) > 0).length;
              const attrDowns = Object.values(p.attrDeltas ?? {}).filter((d) => (d ?? 0) < 0).length;
              const isExempt = isPlayerU21Exempt(p);
              const isReg = regComp === 'europe' ? p.registeredEurope !== false : p.registeredLeague !== false;
              const yearsLeft = Math.max(0, p.contractEndSeason - state.season);
              return (
                <tr key={p.id} onClick={() => onSelectPlayer(p)} className="fm-pt-row">
                  <td className="fm-col-pos fm-pt-badge">
                    <span className={`text-[10px] font-bold px-1 rounded border ${positionColor(p.position)}`}>{roleTag(p)}</span>
                  </td>
                  <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
                    <span className="fm-pt-name-inner">
                      <span className="fm-pt-avatar"><PlayerAvatar avatar={p.avatar} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size="sm" playerKey={p.englishName ?? p.name} playerId={p.id} /></span>
                      <span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span>
                      <span title={arrowLabel} className={`fm-pt-flag ${arrow.badgeClass}`}>{arrow.symbol}</span>
                      {p.unhappiness && <span className="fm-pt-flag text-rose-300">{tL(lang, '不满', 'Unhappy')}</span>}
                      {isPlayerHomegrown(p, club.country) && <span className="fm-pt-flag text-emerald-300">{p.clubTrained ? tL(lang, '本队HG', 'Club HG') : tL(lang, '本土', 'HG')}</span>}
                      {isPlayerNonEU(p) && club.country === '西班牙' && <span className="fm-pt-flag text-rose-300">{tL(lang, '非欧', 'Non-EU')}</span>}
                      {attrUps > 0 && <span className="fm-pt-flag text-emerald-400">▲{attrUps}</span>}
                      {attrDowns > 0 && <span className="fm-pt-flag text-rose-400">▼{attrDowns}</span>}
                      {p.injuryDays > 0 && <span className="fm-pt-flag text-rose-400">{tL(lang, `伤${p.injuryDays}天`, `Inj ${p.injuryDays}d`)}</span>}
                    </span>
                  </td>
                  <td className="fm-col-role fm-pt-badge">
                    <span className={`text-[10px] font-semibold px-1 rounded ${roleBadge === 'starter' ? 'bg-emerald-500/20 text-emerald-300' : roleBadge === 'sub' ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-400'}`}>
                      {roleBadge === 'starter' ? tL(lang, '首发', 'XI') : roleBadge === 'sub' ? tL(lang, '替补', 'Sub') : tL(lang, '预备', 'Res')}
                    </span>
                  </td>
                  <td className="fm-col-status fm-pt-badge">
                    <span className="text-[10px] font-semibold px-1 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">{displaySquadStatus(p.squadStatus, lang)}</span>
                  </td>
                  <td className="fm-col-number fm-num">#{p.squadNumber}</td>
                  <td className="fm-col-age fm-num">{p.age}</td>
                  <td className="fm-col-wage fm-num text-amber-300">{formatWage(p.wage).replace('/周', '').replace('/w', '')}</td>
                  <td className="fm-col-contract fm-pt-badge">
                    <span className={`text-[10px] font-bold px-1 rounded border ${yearsLeft <= 1 ? 'bg-rose-500/15 text-rose-300 border-rose-500/35' : yearsLeft === 2 ? 'bg-amber-500/15 text-amber-300 border-amber-500/35' : 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'}`}>
                      {p.contractEndSeason}·{tL(lang, `${yearsLeft}年`, `${yearsLeft}y`)}
                    </span>
                  </td>
                  <td className="fm-col-apps fm-num">{p.seasonStats.appearances}</td>
                  <td className="fm-col-goals fm-num">{p.seasonStats.goals}</td>
                  <td className="fm-col-assists fm-num">{p.seasonStats.assists}</td>
                  <td className="fm-col-rating fm-num">{getAvgRating(p)}</td>
                  <td className="fm-col-value fm-num">
                    {formatMoney(p.marketValue)}
                    {typeof p.valueDelta === 'number' && p.valueDelta !== 0 && (
                      <span className={p.valueDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}>{p.valueDelta > 0 ? '▲' : '▼'}</span>
                    )}
                  </td>
                  <td className={`fm-col-ca fm-num font-black ${caColorClass(p.ca)}`}>
                    {hideCA ? caLabel(p.ca, true) : p.ca}
                    {!hideCA && typeof p.caDelta === 'number' && p.caDelta !== 0 && (
                      <span className={`text-[9px] ${p.caDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{p.caDelta > 0 ? `▲${p.caDelta}` : `▼${-p.caDelta}`}</span>
                    )}
                  </td>
                  <td className="fm-col-pa fm-num text-sky-400">{paLabel(p).replace(/^PA\s*/, '')}</td>
                  {regModeOpen && (
                    <td className="fm-col-action fm-pt-badge">
                      <button
                        onClick={(e) => { e.stopPropagation(); onToggleRegistration(p.id, regComp); }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${isExempt ? 'bg-sky-500/15 border-sky-500/40 text-sky-300' : isReg ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'}`}
                      >
                        {isExempt ? tL(lang, 'U21免注', 'U21') : isReg ? tL(lang, '已注册', 'Reg.') : tL(lang, '未注册', 'Unreg.')}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </PlayerTable>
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
                <Wand2 className="w-3.5 h-3.5" /> {tL(lang, '智能排兵', 'Auto Pick')}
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
                  {tL(lang, '拖拽 / 点击换人', 'Drag / Tap Swap')}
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
                  <Move className="w-3 h-3" /> {tL(lang, '自由拖动站位', 'Free Position')}
                </button>
              </div>
              {club.tactics.customPositions && (
                <button
                  onClick={handleResetCustomPositions}
                  className="text-[11px] text-amber-400 flex items-center gap-1 font-semibold"
                >
                  <RotateCcw className="w-3 h-3" /> {tL(lang, '恢复默认站位', 'Reset Positions')}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {dragMode === 'reposition'
                ? tL(
                    lang,
                    '按住场上球员圆点即可自由拖动微调场内站位，比赛引擎将实时遵循你的站位布置！',
                    'Hold & drag player dots to fine-tune positions; the match engine uses them live.'
                  )
                : lang === 'en'
                  ? `${FORMATION_DESC_EN[club.tactics.formation]} · Drag cards onto the pitch or tap to swap.`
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
                    {p ? displayPlayerName(p, lang) : tL(lang, '空缺', 'Empty')}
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
                  <span className="font-bold text-white">{starter ? displayPlayerName(starter, lang) : tL(lang, '当前位置', 'Slot')}</span>
                  <span className="text-[10px] text-slate-400 ml-1.5">{tL(lang, '单兵职责：', 'Duty:')}</span>
                </div>
                <div className="flex gap-1 shrink-0">
                  {(
                    [
                      ['defense', tL(lang, '防守', 'Defend')],
                      ['support', tL(lang, '策应', 'Support')],
                      ['attack', tL(lang, '进攻', 'Attack')]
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
                <span>
                  {tL(
                    lang,
                    `替补席 (${validBenchIds.length}/9 · 可拖至场上或直接拖入)`,
                    `Bench (${validBenchIds.length}/9 · Drag or tap to swap)`
                  )}
                </span>
                {selectedSlot?.group === 'reserve' && validBenchIds.length < 9 && (
                  <button
                    onClick={() => {
                      addReserveDirectlyToBench(selectedSlot.playerId);
                      setSelectedSlot(null);
                    }}
                    className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold"
                  >
                    {tL(lang, '+ 放入替补席空位', '+ Move to Bench')}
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
                        <div className="font-bold truncate">{displayPlayerName(p, lang)}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {roleTag(p)} · {tL(lang, '体能', 'Fit')} {p.fitness}%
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
                    <span>{tL(lang, '空替补位', 'Empty Sub')}</span>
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
                  <span>
                    {tL(
                      lang,
                      '未进大名单（可拖入替补空位 / 点击互换）',
                      'Reserves (Drag to bench / tap to swap)'
                    )}
                  </span>
                  {selectedSlot?.group === 'bench' && (
                    <button
                      onClick={() => {
                        removeBenchDirectlyToReserves(selectedSlot.playerId);
                        setSelectedSlot(null);
                      }}
                      className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold"
                    >
                      {tL(lang, '移出替补席 ↓', 'Send to Reserves ↓')}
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
                          {roleTag(p)}
                        </span>
                        <span>{displayPlayerName(p, lang)}</span>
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
                            title={tL(lang, '直接放入替补席空位', 'Move to open bench slot')}
                          >
                            {tL(lang, '+替补', '+Sub')}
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
            <div className="font-bold text-sm text-white">{tL(lang, '战术指令面板', 'Tactical Instructions')}</div>
            {/* REQ-D4: familiarity + expected effect/risk for every selected instruction */}
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-slate-400 shrink-0">{tL(lang, '战术熟练度', 'Tactical Familiarity')}</span>
                <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{ width: `${Math.round(club.tacticalFamiliarity)}%` }}
                  />
                </div>
                <span className="font-black text-emerald-300 shrink-0">
                  {Math.round(club.tacticalFamiliarity)}% · {tacticalFamiliarityLabel(club.tacticalFamiliarity, lang)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                {(
                  [
                    ['mentality', club.tactics.mentality, tL(lang, '心态', 'Mentality')],
                    ['passing', club.tactics.passing, tL(lang, '传球', 'Passing')],
                    ['tempo', club.tactics.tempo, tL(lang, '节奏', 'Tempo')],
                    ['pressing', club.tactics.pressing, tL(lang, '逼抢', 'Pressing')],
                    ['defensiveLine', club.tactics.defensiveLine, tL(lang, '防线', 'Line')],
                    ['width', club.tactics.width ?? 'balanced', tL(lang, '宽度', 'Width')]
                  ] as const
                ).map(([dim, val, label]) => {
                  const fb = instructionFeedback(dim, val, lang);
                  if (!fb) return null;
                  return (
                    <div key={dim} className="text-[10px] leading-snug">
                      <span className="font-bold text-sky-300">{label}：</span>
                      <span className="text-slate-300">{fb.expected}</span>
                      <span className="text-amber-300/90"> {fb.risk}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-slate-400 mb-1.5">{tL(lang, '比赛心态', 'Mentality')}</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['defensive', tL(lang, '稳守反击', MENTALITY_EN.defensive)],
                    ['balanced', tL(lang, '攻守平衡', MENTALITY_EN.balanced)],
                    ['attacking', tL(lang, '全力进攻', MENTALITY_EN.attacking)],
                    ['gegenpress', tL(lang, '高位逼抢', MENTALITY_EN.gegenpress)]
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
                <div className="text-slate-400 mb-1.5">{tL(lang, '传球风格', 'Passing')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['short', tL(lang, '短传渗透', 'Short')],
                      ['mixed', tL(lang, '混合传球', 'Mixed')],
                      ['direct', tL(lang, '长传冲吊', 'Direct')]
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
                <div className="text-slate-400 mb-1.5">{tL(lang, '比赛节奏', 'Tempo')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['slow', tL(lang, '控制节奏', 'Slow')],
                      ['normal', tL(lang, '标准', 'Standard')],
                      ['fast', tL(lang, '快速推进', 'Fast')]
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
                <div className="text-slate-400 mb-1.5">{tL(lang, '逼抢强度', 'Pressing')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['low', tL(lang, '低位回收', 'Low')],
                      ['medium', tL(lang, '中度逼抢', 'Medium')],
                      ['high', tL(lang, '全场紧逼', 'High')]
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
                <div className="text-slate-400 mb-1.5">{tL(lang, '防线高度', 'Defensive Line')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['deep', tL(lang, '低位防线', 'Deep')],
                      ['standard', tL(lang, '标准防线', 'Standard')],
                      ['high', tL(lang, '造越位压上', 'High')]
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
                <div className="text-slate-400 mb-1.5">{tL(lang, '进攻展开宽度', 'Attacking Width')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['narrow', tL(lang, '窄幅肋部渗透', 'Narrow')],
                      ['balanced', tL(lang, '标准宽度', 'Balanced')],
                      ['wide', tL(lang, '拉开边路传中', 'Wide')]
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
                  ['penaltyTakerId', tL(lang, '第一点球手', 'Penalties')],
                  ['freeKickTakerId', tL(lang, '直接任意球手', 'Free Kicks')],
                  ['cornerLeftTakerId', tL(lang, '主罚角球手', 'Corners')]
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
                      <option value="">{tL(lang, '自动指派最佳', 'Auto (Best)')}</option>
                      {takers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {tL(
                            lang,
                            `#${t.squadNumber} ${displayPlayerName(t, lang)} (射${t.attributes.finishing}/传${t.attributes.crossing})`,
                            `#${t.squadNumber} ${displayPlayerName(t, lang)} (Fin ${t.attributes.finishing}/Cro ${t.attributes.crossing})`
                          )}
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
          title={
            lang === 'en'
              ? `${displayClubName(club, true, lang)} · 15-Zone Position Matrix`
              : `${club.shortName} · 全队 15 区域位置专精分布`
          }
        />
      )}

      {/* 4. Team Training Plan */}
      {subTab === 'training' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-emerald-400" /> {tL(lang, '球队训练计划与自动托管', 'Training Plan & Auto-Schedule')}
            </div>
            <span className="text-xs text-amber-400 font-semibold">
              {tL(lang, `训练基地 Lv.${club.facilities.trainingLevel}`, `Facilities Lv.${club.facilities.trainingLevel}`)}
            </span>
          </div>

          <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">{tL(lang, '每日自动执行默认训练', 'Auto-Run Daily Training')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {tL(
                  lang,
                  '开启后推进日程时将按当前所选训练主题与强度自动完成每日训练（无需每天手动点选）',
                  'When enabled, advancing days runs the selected focus & intensity automatically.'
                )}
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
              {state.dailyTraining.autoTraining !== false
                ? tL(lang, '已开启自动训练', 'Auto-Training ON')
                : tL(lang, '已关闭（手动）', 'OFF (Manual)')}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  key: 'balanced' as TrainingFocus,
                  zhTitle: '均衡发展',
                  zhDesc: '全面提升停球、传球与决断',
                  Icon: Scale,
                  tone: 'text-emerald-400',
                  bars: [
                    { label: tL(lang, '技术', 'Tech'), pct: 70, cls: 'bg-emerald-500' },
                    { label: tL(lang, '体能', 'Phys'), pct: 60, cls: 'bg-sky-400' }
                  ]
                },
                {
                  key: 'attacking' as TrainingFocus,
                  zhTitle: '进攻终结',
                  zhDesc: '强化射门、盘带与门前镇定',
                  Icon: Crosshair,
                  tone: 'text-amber-400',
                  bars: [
                    { label: tL(lang, '进攻', 'Atk'), pct: 95, cls: 'bg-amber-400' },
                    { label: tL(lang, '体力消耗', 'Load'), pct: 68, cls: 'bg-rose-400' }
                  ]
                },
                {
                  key: 'defending' as TrainingFocus,
                  zhTitle: '防守稳固',
                  zhDesc: '提升抢断、站位与对抗力量',
                  Icon: Shield,
                  tone: 'text-sky-400',
                  bars: [
                    { label: tL(lang, '防守', 'Def'), pct: 95, cls: 'bg-sky-400' },
                    { label: tL(lang, '对抗', 'Str'), pct: 72, cls: 'bg-emerald-500' }
                  ]
                },
                {
                  key: 'physical' as TrainingFocus,
                  zhTitle: '体能强化',
                  zhDesc: '重点打磨速度、耐力与敏捷',
                  Icon: Zap,
                  tone: 'text-rose-400',
                  bars: [
                    { label: tL(lang, '爆发', 'Phys'), pct: 95, cls: 'bg-emerald-500' },
                    { label: tL(lang, '伤病风险', 'Risk'), pct: 75, cls: 'bg-rose-500' }
                  ]
                },
                {
                  key: 'tactical' as TrainingFocus,
                  zhTitle: '战术跑位',
                  zhDesc: '加深视野、传球与站位意识',
                  Icon: Compass,
                  tone: 'text-indigo-400',
                  bars: [
                    { label: tL(lang, '默契', 'Tac'), pct: 95, cls: 'bg-indigo-400' },
                    { label: tL(lang, '负荷', 'Load'), pct: 48, cls: 'bg-sky-400' }
                  ]
                },
                {
                  key: 'recovery' as TrainingFocus,
                  zhTitle: '恢复理疗',
                  zhDesc: '大幅恢复体能，极低受伤风险',
                  Icon: HeartPulse,
                  tone: 'text-emerald-400',
                  bars: [
                    { label: tL(lang, '恢复', 'Rec'), pct: 95, cls: 'bg-emerald-500' },
                    { label: tL(lang, '风险', 'Risk'), pct: 18, cls: 'bg-emerald-400' }
                  ]
                }
              ]
            ).map(({ key, zhTitle, zhDesc, Icon, tone, bars }) => {
              const enItem = TRAINING_FOCUS_EN[key];
              const title = lang === 'en' ? enItem?.label ?? zhTitle : zhTitle;
              const desc = lang === 'en' ? enItem?.desc ?? zhDesc : zhDesc;
              const active = club.trainingFocus === key;
              return (
                <button
                  key={key}
                  onClick={() => onUpdateTraining(key, club.trainingIntensity)}
                  className={`p-3 rounded-xl border text-left transition space-y-2 ${
                    active
                      ? 'bg-emerald-600/20 border-emerald-400 text-white'
                      : 'bg-slate-800/60 border-slate-800 text-slate-300'
                  }`}
                >
                  <div>
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${tone}`} />
                      <span className="truncate">{title}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{desc}</div>
                  </div>
                  <div className="space-y-1">
                    {bars.map((b) => (
                      <div key={b.label} className="flex items-center gap-1.5 text-[10px]">
                        <span className="w-10 text-slate-400 shrink-0 truncate">{b.label}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-900 overflow-hidden">
                          <div className={`h-full rounded-full ${b.cls}`} style={{ width: `${b.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['light', '轻松恢复', '体能恢复快，成长较慢', 90, 35, 20],
                ['normal', '标准强度', '成长与体能保持平衡', 65, 65, 45],
                ['intense', '魔鬼训练', '潜力兑现快，略增伤病率', 35, 95, 78]
              ] as [TrainingIntensity, string, string, number, number, number][]
            ).map(([key, zhTitle, zhDesc, recPct, growPct, riskPct]) => {
              const enItem = TRAINING_INTENSITY_EN[key];
              const fallbackEn =
                key === 'light'
                  ? { label: 'Light', desc: 'Faster recovery, slower growth' }
                  : key === 'normal'
                    ? { label: 'Standard', desc: 'Balanced growth and fitness' }
                    : { label: 'Intense', desc: 'Faster growth, slightly higher injury risk' };
              const title = lang === 'en' ? enItem?.label ?? fallbackEn.label : zhTitle;
              const desc = lang === 'en' ? enItem?.desc ?? fallbackEn.desc : zhDesc;
              return (
                <button
                  key={key}
                  onClick={() => onUpdateTraining(club.trainingFocus, key)}
                  className={`p-2.5 rounded-xl border text-left space-y-1.5 ${
                    club.trainingIntensity === key
                      ? 'bg-sky-600/20 border-sky-400 text-white'
                      : 'bg-slate-800/60 border-slate-800 text-slate-300'
                  }`}
                >
                  <div>
                    <div className="font-bold text-xs">{title}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{desc}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-1 pt-0.5">
                    <div className="space-y-0.5">
                      <div className="h-1 rounded-full bg-slate-900 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${recPct}%` }} /></div>
                      <div className="text-[9px] text-slate-400 text-center">{tL(lang, '恢复', 'Rec')}</div>
                    </div>
                    <div className="space-y-0.5">
                      <div className="h-1 rounded-full bg-slate-900 overflow-hidden"><div className="h-full bg-sky-400" style={{ width: `${growPct}%` }} /></div>
                      <div className="text-[9px] text-slate-400 text-center">{tL(lang, '成长', 'Dev')}</div>
                    </div>
                    <div className="space-y-0.5">
                      <div className="h-1 rounded-full bg-slate-900 overflow-hidden"><div className="h-full bg-rose-500" style={{ width: `${riskPct}%` }} /></div>
                      <div className="text-[9px] text-slate-400 text-center">{tL(lang, '风险', 'Risk')}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4.5 Medical Center (Injury Rehab & Workload Prevention) */}
      {subTab === 'medical' && (
        <div className="space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-black text-white flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-rose-400" /> {displayClubName(club, false, lang)} · {tL(lang, '运动医学与康复中心', 'Medical & Rehab Center')}
              </div>
              <span className="text-xs text-emerald-400 font-bold">
                {tL(lang, '医疗预算池：', 'Medical Fund: ')}{formatMoney(club.budgetPools?.medicalFund ?? 0)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">{tL(lang, '当前伤病休战', 'Currently Injured')}</div>
                <div className={`text-base font-black mt-0.5 ${clubInjuredPlayers.length > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {tL(lang, `${clubInjuredPlayers.length} 人`, `${clubInjuredPlayers.length}`)}
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">{tL(lang, '疲劳/易伤红线', 'Injury Risk Watch')}</div>
                <div className={`text-base font-black mt-0.5 ${medicalRiskPlayers.length > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {tL(lang, `${medicalRiskPlayers.length} 人`, `${medicalRiskPlayers.length}`)}
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">{tL(lang, '医疗组减伤率', 'Injury Prevention')}</div>
                <div className="text-base font-black text-sky-400 mt-0.5">
                  -{Math.round(bonuses.injuryReduction * 100)}%
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-400">{tL(lang, '康复周期提速', 'Rehab Speed')}</div>
                <div className="text-base font-black text-emerald-400 mt-0.5">
                  +{Math.round(bonuses.recoverySpeedBonus * 100)}%
                </div>
              </div>
            </div>

            {/* Squad Fitness / Load Risk Distribution Bar Chart */}
            {(() => {
              const firstTeam = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouth);
              const total = Math.max(1, firstTeam.length);
              const highCount = firstTeam.filter((p) => p.injuryDays > 0 || p.fitness < 75).length;
              const midCount = firstTeam.filter(
                (p) => p.injuryDays <= 0 && p.fitness >= 75 && (p.fitness < 86 || (p.injuryProneness ?? 5) >= 13)
              ).length;
              const lowCount = Math.max(0, firstTeam.length - highCount - midCount);
              const rows = [
                { key: 'low', label: tL(lang, '低风险 · 状态充沛', 'Low Risk · Fresh'), count: lowCount, pct: Math.round((lowCount / total) * 100), bar: 'bg-emerald-500', text: 'text-emerald-400' },
                { key: 'mid', label: tL(lang, '中风险 · 疲劳留意', 'Medium Risk · Watch'), count: midCount, pct: Math.round((midCount / total) * 100), bar: 'bg-amber-400', text: 'text-amber-300' },
                { key: 'high', label: tL(lang, '高风险 · 伤停红线', 'High Risk · Alert'), count: highCount, pct: Math.round((highCount / total) * 100), bar: 'bg-rose-500', text: 'text-rose-400' }
              ];
              return (
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
                    <span>{tL(lang, '全队体能 / 负荷风险分布', 'Squad Fitness & Risk Distribution')}</span>
                    <span className="text-slate-400 font-normal tabular-nums">{tL(lang, `一线队 ${firstTeam.length} 人`, `${firstTeam.length} players`)}</span>
                  </div>
                  <div className="space-y-1.5">
                    {rows.map((r) => (
                      <div key={r.key} className="flex items-center gap-2 text-[11px]">
                        <span className="w-28 text-slate-300 shrink-0 truncate">{r.label}</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div className={`h-full rounded-full ${r.bar}`} style={{ width: `${Math.max(r.count > 0 ? 4 : 0, r.pct)}%` }} />
                        </div>
                        <span className={`w-14 text-right font-bold tabular-nums shrink-0 ${r.text}`}>
                          {r.count} ({r.pct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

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
                      {staffRoleLabel(s.role)}
                    </span>
                    <span className="font-bold text-white">{s.name}</span>
                    <span className="text-emerald-400 font-semibold">
                      {tL(lang, '医疗', 'Med')} {s.attributes.medical}
                    </span>
                  </div>
                ))}
            </div>
          </div>

          {/* Injured Rehab Ward */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-rose-300 flex items-center gap-1.5">
              <HeartPulse className="w-4 h-4" /> {tL(lang, '当前伤病康复名单', 'Injured Players')} ({clubInjuredPlayers.length})
            </div>
            {clubInjuredPlayers.length === 0 ? (
              <div className="text-xs text-emerald-400 py-5 text-center bg-slate-950/50 rounded-xl border border-slate-800">
                {tL(
                  lang,
                  '全队目前保持零伤病健康状态，首席队医团队运转良好。',
                  'The entire squad is fit with zero injuries. Your medical team is doing great.'
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {clubInjuredPlayers.map((p) => {
                  const sevMap: Record<NonNullable<Player['injurySeverity']>, { label: string; cls: string; baseDays: number }> = {
                    minor: { label: tL(lang, '轻伤碰伤', 'Minor Knock'), cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40', baseDays: 7 },
                    light: { label: tL(lang, '轻度拉伤', 'Light Strain'), cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40', baseDays: 14 },
                    moderate: { label: tL(lang, '中度伤停', 'Moderate'), cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', baseDays: 35 },
                    severe: { label: tL(lang, '严重伤病', 'Severe'), cls: 'bg-rose-600/30 text-rose-200 border-rose-400/50', baseDays: 90 }
                  };
                  const sm = sevMap[p.injurySeverity ?? 'light'];
                  const rehabPct = clamp(Math.round((1 - p.injuryDays / Math.max(p.injuryDays, sm.baseDays)) * 100), 8, 95);
                  return (
                    <div
                      key={p.id}
                      className="bg-slate-950/65 border border-rose-500/30 rounded-xl p-3 space-y-2.5"
                    >
                      <div
                        className="flex items-start justify-between gap-2 cursor-pointer"
                        onClick={() => onSelectPlayer(p)}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="shrink-0">
                            <PlayerAvatar avatar={p.avatar} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size="sm" playerKey={p.englishName ?? p.name} playerId={p.id} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white truncate">{displayPlayerName(p, lang)}</div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span className={`font-bold px-1 rounded border ${positionColor(p.position)}`}>{roleTag(p)}</span>
                              <span className="truncate">{p.injuryType ?? tL(lang, '运动损伤', 'Sports Injury')}</span>
                            </div>
                          </div>
                        </div>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold shrink-0 ${sm.cls}`}>{sm.label}</span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="text-rose-300 font-bold">
                            {tL(lang, `预计还需 ${p.injuryDays} 天复出`, `Est. ${p.injuryDays}d to return`)}
                          </span>
                          <span className="text-slate-400">{tL(lang, `体能 ${p.fitness}%`, `Fit ${p.fitness}%`)}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${rehabPct}%` }} />
                        </div>
                      </div>

                      {onApplyMedicalCare && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onApplyMedicalCare(p.id, 'rest_rehab')}
                            className="min-h-[32px] px-2 rounded-lg bg-slate-800 border border-slate-700 text-sky-300 text-[11px] font-bold"
                            title={tL(lang, '水疗疏导 (€3.5万)', 'Hydrotherapy (€35K)')}
                          >
                            {tL(lang, '水疗 (€3.5万)', 'Hydro (€35K)')}
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyMedicalCare(p.id, 'physio_care')}
                            className="min-h-[32px] px-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                            title={tL(lang, '委派首席队医强化理疗 (€8万)', 'Head Physio Care (€80K)')}
                          >
                            {tL(lang, '强化理疗 (€8万)', 'Physio (€80K)')}
                          </button>
                        </div>
                      )}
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
                <ShieldAlert className="w-4 h-4" /> {tL(lang, '高负荷与易伤体质预防预警', 'Workload & Injury Risk Watch')} ({medicalRiskPlayers.length})
              </span>
              <span className="text-[11px] text-slate-400">
                {tL(lang, '开启 7 日减负可降 65% 训练伤病率', '7-day light load cuts training risk by 65%')}
              </span>
            </div>
            {medicalRiskPlayers.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                {tL(lang, '当前全队体能充沛且无高负荷红线预警。', 'Squad fitness is strong with no overload warnings.')}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[42vh] overflow-y-auto pr-0.5">
                {medicalRiskPlayers.map((p) => {
                  const lightActive = Boolean(p.medicalLightLoadUntil && p.medicalLightLoadUntil >= state.currentDate);
                  const riskLabel = lightActive
                    ? tL(lang, `减负至 ${p.medicalLightLoadUntil?.slice(5)}`, `Light thru ${p.medicalLightLoadUntil ? formatDateLocalized(p.medicalLightLoadUntil, lang) : ''}`)
                    : p.fitness < 82
                      ? tL(lang, '疲劳预警', 'Fatigue')
                      : tL(lang, `易伤 ${p.injuryProneness}/20`, `Prone ${p.injuryProneness}/20`);
                  return (
                    <div
                      key={p.id}
                      className="bg-slate-950/65 border border-slate-800 rounded-xl p-2.5 space-y-2"
                    >
                      <div
                        className="flex items-center justify-between gap-2 cursor-pointer"
                        onClick={() => onSelectPlayer(p)}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="shrink-0">
                            <PlayerAvatar avatar={p.avatar} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size="sm" playerKey={p.englishName ?? p.name} playerId={p.id} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{displayPlayerName(p, lang)}</div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span className={`font-bold px-1 rounded border ${positionColor(p.position)}`}>{roleTag(p)}</span>
                              <span className="tabular-nums">{tL(lang, `${p.age}岁`, `${p.age}y`)}</span>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border font-bold shrink-0 whitespace-nowrap ${
                            lightActive
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                              : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                          }`}
                        >
                          {riskLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-slate-400 shrink-0">{tL(lang, '体能', 'Fit')}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              p.fitness >= 86 ? 'bg-emerald-500' : p.fitness >= 75 ? 'bg-amber-400' : 'bg-rose-500'
                            }`}
                            style={{ width: `${p.fitness}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-bold text-slate-200 tabular-nums shrink-0">{p.fitness}%</span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {onToggleMedicalLightLoad && (
                          <button
                            type="button"
                            onClick={() => onToggleMedicalLightLoad(p.id)}
                            className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-bold ${
                              lightActive
                                ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                                : 'bg-slate-800 border-slate-700 text-amber-300'
                            }`}
                          >
                            {lightActive ? tL(lang, '解除减负', 'End Light') : tL(lang, '7日减负', '7d Light')}
                          </button>
                        )}
                        {onApplyMedicalCare && (
                          <button
                            type="button"
                            onClick={() => onApplyMedicalCare(p.id, 'physio_care')}
                            className="min-h-[30px] px-2 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold"
                          >
                            {tL(lang, '强化理疗', 'Physio')}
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
          {/* Executive Delegation Desk (collapsible summary strip) */}
          {(() => {
            const staffBriefings = state.news
              .filter((n) => Boolean(n.staffAction))
              .slice(0, 6);
            const pendingCount = staffBriefings.filter((n) => n.staffAction?.resolvedIndex === undefined).length;
            return (
              <div className="bg-slate-900/90 border border-emerald-500/35 rounded-2xl p-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setBriefingsOpen((v) => !v)}
                  aria-expanded={briefingsOpen}
                  className="w-full flex items-center justify-between gap-2 text-xs text-left"
                >
                  <span className="font-black text-emerald-300 flex items-center gap-1.5 min-w-0">
                    <Briefcase className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tL(lang, '高层职责简报与委派台', 'Executive Briefings')}</span>
                    {pendingCount > 0 && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black">
                        {tL(lang, `${pendingCount} 待办`, `${pendingCount} pending`)}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400">
                    {briefingsOpen ? tL(lang, '收起', 'Hide') : tL(lang, '展开', 'Show')}
                    {briefingsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>
                {briefingsOpen && (staffBriefings.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center">
                    {tL(
                      lang,
                      '随着赛程推进，体育总监、首席球探、首席队医与分析师将主动提交汇报供您委派或亲理。',
                      'As the season progresses, your DoF, Chief Scout, Head Physio & Analyst will send briefings here.'
                    )}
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
                              {item.senderRole} · {lang === 'en' ? formatDateLocalized(item.date, lang) : item.date.slice(5)}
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
                ))}
              </div>
            );
          })()}

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-400" /> {tL(lang, '教练组与医疗球探综合加成', 'Combined Staff Bonuses')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '总监谈约辅助', 'DoF Negotiation')}</span>
                <span className="font-black text-amber-300">
                  {tL(lang, `+${bonuses.negotiationAssistBonus} 筹码`, `+${bonuses.negotiationAssistBonus}`)}
                </span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '训练成长倍率', 'Training Growth')}</span>
                <span className="font-black text-emerald-400">x{bonuses.trainingBonus.toFixed(2)}</span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '球探考察加速', 'Scouting Speed')}</span>
                <span className="font-black text-sky-400">
                  {tL(lang, `+${bonuses.scoutingSpeedBonus}%/周`, `+${bonuses.scoutingSpeedBonus}%/wk`)}
                </span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '队医减伤比例', 'Injury Reduction')}</span>
                <span className="font-black text-rose-400">-{Math.round(bonuses.injuryReduction * 100)}%</span>
              </div>
              <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block">{tL(lang, '青训潜力加成', 'Youth PA Bonus')}</span>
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
              {tL(lang, '在任职能团队', 'Current Staff')} ({clubStaff.length}/{MAX_CLUB_STAFF})
            </button>
            <button
              onClick={() => setStaffFilter('market')}
              className={`py-1.5 rounded-lg text-xs font-bold ${
                staffFilter === 'market' ? 'bg-sky-600 text-white' : 'text-slate-400'
              }`}
            >
              {tL(lang, '自由职员市场', 'Staff Market')} ({freeStaff.length})
            </button>
          </div>

          {(() => {
            const roleToCat = (role: string): 'mgmt' | 'coach' | 'scout' | 'youth' | 'med' => {
              if (role === 'director_of_football' || role === 'assistant') return 'mgmt';
              if (role === 'coach' || role === 'fitness_coach' || role === 'gk_coach') return 'coach';
              if (role === 'chief_scout' || role === 'scout') return 'scout';
              if (role === 'youth_head' || role === 'youth_coach') return 'youth';
              return 'med';
            };
            const baseList = staffFilter === 'current' ? clubStaff : freeStaff;
            const catFiltered = staffCategory === 'ALL' ? baseList : baseList.filter((s) => roleToCat(s.role) === staffCategory);
            const cats: Array<['ALL' | 'mgmt' | 'coach' | 'scout' | 'youth' | 'med', string]> = [
              ['ALL', tL(lang, '全部', 'All')],
              ['mgmt', tL(lang, '管理层', 'Board/Mgmt')],
              ['coach', tL(lang, '教练组', 'Coaching')],
              ['scout', tL(lang, '球探组', 'Scouting')],
              ['youth', tL(lang, '青训组', 'Youth')],
              ['med', tL(lang, '医疗分析', 'Medical')]
            ];
            const renderScoutBadge = (s: typeof clubStaff[number]) => {
              if (s.role !== 'chief_scout' && s.role !== 'scout') return null;
              const { primaryRegion, knowledgeRegions } = ensureScoutRegions(s);
              const secondary = knowledgeRegions.find((r) => r !== primaryRegion);
              const rLabel = (r: typeof primaryRegion) =>
                (lang === 'en' ? SCOUT_REGION_LABELS_EN[r] : SCOUT_REGION_LABELS[r]).split(' (')[0];
              return (
                <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 font-bold">
                    {tL(lang, `主专精：${rLabel(primaryRegion)} (+45%)`, `Primary: ${rLabel(primaryRegion)} (+45%)`)}
                  </span>
                  {secondary && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                      {tL(lang, `辅：${rLabel(secondary)} (+20%)`, `Sub: ${rLabel(secondary)} (+20%)`)}
                    </span>
                  )}
                </div>
              );
            };
            const renderAttrBars = (s: typeof clubStaff[number]) => {
              const items: Array<[string, number]> = [
                [tL(lang, '战术', 'Tac'), s.attributes.tactical],
                [tL(lang, '指导', 'Coa'), s.attributes.coaching],
                [tL(lang, '评估', 'Jud'), s.attributes.judging],
                [tL(lang, '医疗', 'Med'), s.attributes.medical]
              ];
              return (
                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {items.map(([label, val]) => {
                    const pct = Math.min(100, Math.round((val / 20) * 100));
                    const barCls =
                      val >= 16 ? 'bg-emerald-500' : val >= 12 ? 'bg-sky-500' : 'bg-slate-500';
                    const txtCls =
                      val >= 16 ? 'text-emerald-400' : val >= 12 ? 'text-sky-400' : 'text-slate-300';
                    return (
                      <div key={label} className="bg-slate-950/60 border border-slate-800/80 rounded-lg px-2 py-1">
                        <div className="flex items-center justify-between text-[10px] leading-tight">
                          <span className="text-slate-400">{label}</span>
                          <span className={`font-black tabular-nums ${txtCls}`}>{val}</span>
                        </div>
                        <div className="h-1 mt-1 rounded-full bg-slate-800 overflow-hidden">
                          <div className={`h-full rounded-full ${barCls}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            };
            return (
              <>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[11px]">
                  {cats.map(([key, label]) => {
                    const cnt = key === 'ALL' ? baseList.length : baseList.filter((s) => roleToCat(s.role) === key).length;
                    const active = staffCategory === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStaffCategory(key)}
                        className={`px-2 py-1.5 rounded-xl border font-bold text-center transition ${
                          active
                            ? 'bg-emerald-600/25 border-emerald-400 text-emerald-300'
                            : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {label} ({cnt})
                      </button>
                    );
                  })}
                </div>

                {staffFilter === 'current' ? (
                  <div className="space-y-2">
                    {catFiltered.length === 0 ? (
                      <div className="text-xs text-slate-400 text-center py-6 bg-slate-900/50 rounded-xl border border-slate-800">
                        {tL(lang, '该分类暂无在任职员，可切换至「自由职员市场」聘请。', 'No staff in this department yet. Hire from the Staff Market.')}
                      </div>
                    ) : catFiltered.map((s) => {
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
                                {staffRoleLabel(s.role)} ({roleCount}/{roleCap})
                              </span>
                              <span className="font-bold text-white">{lang === 'en' && s.englishName ? s.englishName : s.name}</span>
                              <span className="text-slate-400 ml-1.5">{displayCountry(s.nationality, lang)}</span>
                            </div>
                            <button
                              onClick={() => onFireStaff(s.id)}
                              className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-[10px] font-bold shrink-0"
                            >
                              {tL(lang, `解约 (赔${formatMoney(sevFee)})`, `Release (${formatMoney(sevFee)})`)}
                            </button>
                          </div>
                          {renderScoutBadge(s)}
                          {renderAttrBars(s)}
                          <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                            <span className="text-slate-400 truncate">{staffRoleDesc(s.role)}</span>
                            <span className="text-amber-400 font-bold shrink-0 tabular-nums">{formatWage(s.wage)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                    {catFiltered.map((s) => (
                      <div
                        key={s.id}
                        className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold text-[10px]">
                              {staffRoleLabel(s.role)}
                            </span>
                            <span className="font-bold text-white truncate">{lang === 'en' && s.englishName ? s.englishName : s.name}</span>
                            <span className="text-[10px] text-amber-400 font-semibold">
                              {tL(lang, '声望', 'Rep')} {s.reputation}
                            </span>
                            <span className="text-[10px] text-slate-400">{formatWage(s.wage)}</span>
                          </div>
                          <button
                            onClick={() => onHireStaff(s.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 flex items-center gap-1"
                          >
                            <UserPlus className="w-3.5 h-3.5" /> {tL(lang, '聘请', 'Hire')}
                          </button>
                        </div>
                        {renderScoutBadge(s)}
                        {renderAttrBars(s)}
                      </div>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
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
                ['recruit', tL(lang, '月度选才', 'Intake')],
                ['league', tL(lang, '青年联赛', 'Youth League')]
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
                      <Sparkles className="w-4 h-4 text-amber-400" /> {tL(lang, '年度青训试训日待签新星', 'Annual Youth Intake Candidates')}
                    </span>
                  </div>
                  <YouthTrialCards
                    candidates={state.youthTrial.candidates}
                    signedIds={state.youthTrial.signedIds}
                    club={club}
                    lang={lang}
                    roleTag={roleTag}
                    paLabel={paLabel}
                    signLabel={tL(lang, '签入青训', 'Sign')}
                    signedLabel={tL(lang, '已签约', 'Signed')}
                    onSign={onSignYouthCandidate}
                    onSelectPlayer={onSelectPlayer}
                  />
                </div>
              )}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-purple-400" /> {youthSection.toUpperCase()} {tL(lang, '梯队阵容', 'Squad')}
                  </span>
                  <button
                    onClick={() => onFillReserveAI(youthSection)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold"
                  >
                    {tL(lang, `+ 征召补全 ${youthSection.toUpperCase()} 梯队`, `+ Fill ${youthSection.toUpperCase()} Squad`)}
                  </button>
                </div>
                <PlayerTable
                  className="fm-ptable-youth"
                  sortKey={youthSort} sortDir={youthSortDir} onSort={handleYouthSort}
                  columns={[
                    { key: 'pos', label: tL(lang, '位置', 'Pos'), align: 'center' },
                    { key: 'name', label: tL(lang, '姓名', 'Name') },
                    { key: 'age', label: tL(lang, '年龄', 'Age'), align: 'right', sortKey: 'age' },
                    { key: 'apps', label: tL(lang, '出场', 'Apps'), align: 'right' },
                    { key: 'goals', label: tL(lang, '进球', 'Goals'), align: 'right', sortKey: 'goals' },
                    { key: 'assists', label: tL(lang, '助攻', 'Ast'), align: 'right', sortKey: 'assists' },
                    { key: 'rating', label: tL(lang, '均分', 'Avg'), align: 'right', sortKey: 'rating' },
                    { key: 'ca', label: 'CA', align: 'right', sortKey: 'ca' },
                    { key: 'pa', label: 'PA', align: 'right' },
                    { key: 'actions', label: tL(lang, '操作', 'Actions'), align: 'right' }
                  ]}
                >
                  {sortYouth(youthSection === 'u21' ? u21Players : u18Players).map((p) => {
                    const arr = getConditionArrowMeta(p.conditionArrow);
                    return (
                      <tr key={p.id} onClick={() => onSelectPlayer(p)} className="fm-pt-row">
                        <td className="fm-col-pos fm-pt-badge"><span className={`text-[10px] font-bold px-1 rounded border ${positionColor(p.position)}`}>{roleTag(p)}</span></td>
                        <td className="fm-col-name fm-pt-name" title={displayPlayerName(p, lang)}>
                          <span className="fm-pt-name-inner">
                            <span className="fm-pt-avatar"><PlayerAvatar avatar={p.avatar} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size="sm" playerKey={p.englishName ?? p.name} playerId={p.id} /></span>
                            <span className="fm-pt-name-text">{displayPlayerName(p, lang)}</span>
                            <span className={`fm-pt-flag ${arr.badgeClass}`}>{arr.symbol}</span>
                            {typeof p.caDelta === 'number' && p.caDelta !== 0 && <span className={`fm-pt-flag ${p.caDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{p.caDelta > 0 ? `▲+${p.caDelta}` : `▼${p.caDelta}`}</span>}
                          </span>
                        </td>
                        <td className="fm-col-age fm-num">{p.age}</td>
                        <td className="fm-col-apps fm-num">{p.seasonStats.appearances}</td>
                        <td className="fm-col-goals fm-num">{p.seasonStats.goals}</td>
                        <td className="fm-col-assists fm-num">{p.seasonStats.assists}</td>
                        <td className="fm-col-rating fm-num">{getAvgRating(p)}</td>
                        <td className={`fm-col-ca fm-num font-black ${caColorClass(p.ca)}`}>{hideCA ? caLabel(p.ca, true) : p.ca}</td>
                        <td className="fm-col-pa fm-num text-sky-400 font-bold">{paLabel(p).replace(/^PA\s*/, '')}</td>
                        <td className="fm-col-actions fm-pt-actions" onClick={(e) => e.stopPropagation()}>
                          <div>
                            <button onClick={() => onPromoteYouth(p.id)} className="bg-purple-600/25 border border-purple-500/40 text-purple-200 font-bold">{tL(lang, '升一线队', 'Promote')}</button>
                            {youthSection === 'u21' && p.age <= 19 && (
                              <button onClick={() => onDemotePlayer(p.id, 'u18')} className="bg-slate-800 border border-slate-700 text-slate-300 font-bold">{tL(lang, '调U18', 'To U18')}</button>
                            )}
                            {youthSection === 'u18' && (
                              <button onClick={() => onDemotePlayer(p.id, 'u21')} className="bg-slate-800 border border-slate-700 text-sky-300 font-bold">{tL(lang, '升U21', 'To U21')}</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </PlayerTable>
              </div>
            </div>
          )}

          {youthSection === 'recruit' && (
            <div className="space-y-4">
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <Binoculars className="w-4 h-4 text-emerald-400" /> {tL(lang, '月度青训选才营', 'Monthly Youth Scouting')}
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-semibold">
                    {state.youthRecruitment?.lastMonthKey === state.currentDate.slice(0, 7)
                      ? tL(lang, '本月选才已完成（下月1日刷新）', 'Done this month (resets 1st)')
                      : tL(lang, '本月尚未开展选才', 'Available this month')}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {tL(
                    lang,
                    `球探团队每月固定发掘一批试训幼苗，其 PA 天花板取决于俱乐部声望（${club.reputation}）、青训设施 Lv.${club.facilities.youthLevel} 及球探/青训职员团队实力（+${bonuses.youthPotentialBonus} PA）。`,
                    `Scouts uncover a monthly batch of trialists. Their PA ceiling depends on Club Rep (${club.reputation}), Youth Facilities Lv.${club.facilities.youthLevel} and staff (+${bonuses.youthPotentialBonus} PA).`
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {YOUTH_SCOUT_REGIONS.map((reg) => {
                    const regEn = YOUTH_SCOUT_REGION_EN[reg.id];
                    return (
                      <div key={reg.id} className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 text-xs space-y-2">
                        <div className="flex items-center justify-between font-bold text-white">
                          <span>{lang === 'en' ? regEn?.label ?? reg.label : reg.label}</span>
                          <span className="text-amber-300">{formatMoney(reg.cost)}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">{lang === 'en' ? regEn?.desc ?? reg.desc : reg.desc}</p>
                        <button
                          onClick={() => onScoutYouthRegion(reg.id)}
                          className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          {tL(lang, '派遣球探团队寻访', 'Send Scouts')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {state.youthRecruitment && state.youthRecruitment.candidates.length > 0 && (
                <div className="bg-slate-900/80 border border-purple-500/40 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-white">
                      {tL(
                        lang,
                        `当前球探选才营名单（${state.youthRecruitment.lastRegion ?? '地区试训'}）`,
                        `Scouted Trialists (${
                          Object.values(YOUTH_SCOUT_REGION_EN).find((_, i) => YOUTH_SCOUT_REGIONS[i]?.label === state.youthRecruitment?.lastRegion)?.label ??
                          state.youthRecruitment.lastRegion ??
                          'Regional Trial'
                        })`
                      )}
                    </span>
                    <span className="text-purple-300">{tL(lang, '点选签入梯队', 'Tap to sign')}</span>
                  </div>
                  <YouthTrialCards
                    candidates={state.youthRecruitment.candidates}
                    signedIds={state.youthRecruitment.recruitedIds}
                    club={club}
                    lang={lang}
                    roleTag={roleTag}
                    paLabel={paLabel}
                    signLabel={tL(lang, '签约 U18', 'Sign U18')}
                    signedLabel={tL(lang, '已入队', 'Signed')}
                    showNationality
                    onSign={onSignRecruitedYouth}
                    onSelectPlayer={onSelectPlayer}
                  />
                </div>
              )}
            </div>
          )}

          {youthSection === 'league' && activeYouthLeague && (() => {
            const youthLeagueDisplayName =
              lang === 'en'
                ? activeYouthLeague.name.includes('青年精英联赛')
                  ? `${displayCountry(club.country, lang)} U18/U21 Youth Elite League`
                  : displayLeague(activeYouthLeague.name, lang)
                : activeYouthLeague.name;
            return (
              <div className="space-y-4">
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-400" /> {youthLeagueDisplayName}
                    </span>
                    <span className="text-xs text-slate-400">
                      {tL(
                        lang,
                        `第 ${activeYouthLeague.nextRound - 1} 轮战罢（每周六开战）`,
                        `Round ${activeYouthLeague.nextRound - 1} done (Saturdays)`
                      )}
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="fm-table w-full text-xs">
                      <thead className="sticky top-0 bg-slate-950 text-slate-400">
                        <tr className="border-b border-slate-800">
                          <th className="py-2 pl-2 text-left">#</th>
                          <th className="py-2 text-left">
                            {tL(lang, `${club.country}青年梯队`, `${displayCountry(club.country, lang)} Youth`)}
                          </th>
                          <th className="py-2 text-center">{tL(lang, '赛', 'P')}</th>
                          <th className="py-2 text-center">{tL(lang, '胜/平/负', 'W/D/L')}</th>
                          <th className="py-2 pr-2 text-right">{tL(lang, '积分', 'Pts')}</th>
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
                                <span className={isU ? 'text-purple-300' : 'text-slate-200'}>
                                  {displayClubName(c, false, lang)} {tL(lang, '青年队', 'Youth')}
                                </span>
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
                  <div className="text-xs font-bold text-white">
                    {tL(lang, `我方青年队近期战报（${youthLeagueDisplayName}）`, `Recent Youth Reports (${youthLeagueDisplayName})`)}
                  </div>
                  {activeYouthLeague.recentReports.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3">
                      {tL(
                        lang,
                        `进入常规赛季后，每周六将自动踢响 ${youthLeagueDisplayName}！`,
                        `Once the regular season starts, ${youthLeagueDisplayName} plays every Saturday.`
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {activeYouthLeague.recentReports.map((rep) => (
                        <div key={rep.id} className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-800 text-xs flex items-center justify-between gap-2">
                          <span className="text-slate-200">{rep.summary}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {lang === 'en' ? formatDateLocalized(rep.date, lang) : rep.date}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 7. Finance & Commercial Operations Ecosystem */}
      {subTab === 'finance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">{tL(lang, '俱乐部现金余额', 'Cash Balance')}</div>
              <div className="text-base font-black text-emerald-400 mt-0.5">{formatMoney(club.balance)}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">{tL(lang, '周薪支出 / 预算', 'Wages / Budget')}</div>
              <div className="text-xs font-bold text-white mt-1">{formatWage(weeklyWages)}</div>
              <div className="text-[10px] text-slate-400">
                {tL(lang, '上限', 'Cap')} {formatWage(club.wageBudget)}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">{tL(lang, '可用转会预算', 'Transfer Budget')}</div>
              <div className="text-base font-black text-sky-400 mt-0.5">{formatMoney(club.transferBudget)}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">{tL(lang, '商业影响力指数', 'Commercial Influence')}</div>
              <div className="text-base font-black text-amber-400 mt-0.5">
                {club.influence ?? club.reputation} <span className="text-[10px] text-slate-500 font-normal">/ 100</span>
              </div>
            </div>
          </div>

          {/* Revenue Breakdown Stacked Bar & Cash Balance Trend */}
          <FinanceCharts club={club} lang={lang} />

          {/* Budget Pool Allocation (collapsed by default) */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleFinanceSection('budget')}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left"
            >
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-sky-400" /> {tL(lang, '俱乐部预算池与专项运营基金调拨', 'Budget Pools & Fund Allocation')}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400">
                  {tL(
                    lang,
                    `留成 ${club.budgetPools?.transferSharePct ?? 75}% · 转会 ${formatMoney(club.transferBudget)}`,
                    `Retain ${club.budgetPools?.transferSharePct ?? 75}% · Transfer ${formatMoney(club.transferBudget)}`
                  )}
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
                  {tL(lang, '出售球员收益留成比例：', 'Transfer Revenue Retention: ')}
                  <span className="text-emerald-400">{club.budgetPools?.transferSharePct ?? 75}%</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  {tL(
                    lang,
                    '决定卖人转会费实际划入引援预算池的比例（25%~90%，默认 75%）',
                    'Percentage of player sales reinvested into the transfer budget (25%–90%, default 75%)'
                  )}
                </div>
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
                    label: tL(lang, '转会引援预算池', 'Transfer Budget Pool'),
                    current: club.transferBudget,
                    amount: 5_000_000,
                    desc: tL(lang, '直接用于求购球员、支付签字费与浮动条款', 'Funds transfer fees, signing bonuses & add-ons'),
                    color: 'text-sky-400'
                  },
                  {
                    pool: 'youth' as const,
                    label: tL(lang, '青训专项基金', 'Youth Academy Fund'),
                    current: club.budgetPools?.youthFund ?? 1_500_000,
                    amount: 2_000_000,
                    desc: tL(lang, '自动承担青训球探地区选才并加速 U18 CA 兑现', 'Covers regional youth scouting & speeds U18 growth'),
                    color: 'text-purple-400'
                  },
                  {
                    pool: 'medical' as const,
                    label: tL(lang, '医疗康复经费', 'Medical Rehab Fund'),
                    current: club.budgetPools?.medicalFund ?? 1_000_000,
                    amount: 1_500_000,
                    desc: tL(lang, '减少训练及比赛意外伤病风险，缩短康复周期', 'Lowers injury risk & shortens recovery time'),
                    color: 'text-rose-400'
                  },
                  {
                    pool: 'scouting' as const,
                    label: tL(lang, '球探全球考察池', 'Global Scouting Pool'),
                    current: club.budgetPools?.scoutingFund ?? 1_200_000,
                    amount: 1_500_000,
                    desc: tL(lang, '保障多线并行球探报告出炉速度与高阶 PA 勘探', 'Supports parallel scouting reports & PA discovery'),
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
                    {tL(
                      lang,
                      `从账面盈利拨付 +${formatMoney(item.amount)}`,
                      `Allocate +${formatMoney(item.amount)} from Balance`
                    )}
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
                    <Landmark className="w-4 h-4 text-emerald-400" /> {tL(lang, '球场扩建与票价 / 球衣定价', 'Stadium Expansion & Pricing')}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-slate-400">
                      {tL(
                        lang,
                        `上座率 ${Math.round(comRev.attendanceRate * 100)}% · 票€${com.ticketPriceEur} · 衣€${com.jerseyPriceEur}`,
                        `Att. ${Math.round(comRev.attendanceRate * 100)}% · Tkt €${com.ticketPriceEur} · Kit €${com.jerseyPriceEur}`
                      )}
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
                        <div className="text-[10px] text-slate-400">{tL(lang, '预计上座率', 'Est. Attendance')}</div>
                        <div className="text-sm font-black text-emerald-400 mt-0.5">
                          {Math.round(comRev.attendanceRate * 100)}%
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {club.stadiumCapacity.toLocaleString(lang === 'en' ? 'en-US' : 'zh-CN')} {tL(lang, '座', 'seats')}
                        </div>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400">{tL(lang, '周门票 / 周边', 'Weekly Matchday')}</div>
                        <div className="text-xs font-black text-sky-400 mt-1">
                          {formatMoney(comRev.ticketIncome + comRev.merchIncome)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {tL(lang, '票', 'Tkt')} {formatMoney(comRev.ticketIncome)}
                        </div>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400">{tL(lang, '球迷满意度', 'Fan Satisfaction')}</div>
                        <div className={`text-sm font-black mt-0.5 ${com.fanSatisfaction >= 70 ? 'text-emerald-400' : com.fanSatisfaction >= 50 ? 'text-amber-400' : 'text-rose-400'}`}>
                          {com.fanSatisfaction}%
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {lang === 'en' ? `Lv.${curMerch.tier} Merch` : curMerch.label.split(' ')[0]}
                        </div>
                      </div>
                    </div>

                    {(() => {
                      const pricing = ensurePricing(club);
                      const idx = priceIndex(club);
                      const nextHome = state.fixtures
                        .filter((f) => !f.played && f.homeClubId === club.id && f.date >= state.currentDate)
                        .sort((a, b) => a.date.localeCompare(b.date))[0];
                      const proj = nextHome ? projectMatchday(state, nextHome) : null;
                      const ranges: Record<TicketTier, [number, number, number]> = {
                        seasonTicket: [200, 2200, 25],
                        standard: [10, 220, 2],
                        premium: [15, 380, 5],
                        away: [10, 220, 2],
                        hospitality: [60, 1500, 20]
                      };
                      return (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-slate-200">
                              {tL(lang, '分档票价（季票/分区/客队/包厢）', 'Tiered Ticket Pricing')}
                            </span>
                            <span className={idx > 1.25 ? 'text-rose-400 font-bold' : idx < 0.85 ? 'text-sky-400 font-bold' : 'text-emerald-400 font-bold'}>
                              {tL(lang, `定价水平 ${idx.toFixed(2)}× 合理价`, `${idx.toFixed(2)}× fair price`)}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {TICKET_TIERS.map((tier) => (
                              <div key={tier} className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold text-slate-300">{tL(lang, TIER_LABEL[tier][0], TIER_LABEL[tier][1])}</span>
                                  <span className="font-black text-emerald-400 text-xs">€{pricing[tier].toLocaleString(lang === 'en' ? 'en-US' : 'zh-CN')}</span>
                                </div>
                                <input
                                  type="range"
                                  min={ranges[tier][0]}
                                  max={ranges[tier][1]}
                                  step={ranges[tier][2]}
                                  value={pricing[tier]}
                                  onChange={(e) => onSetTicketPricing?.({ ...pricing, [tier]: Number(e.target.value) })}
                                  className="w-full accent-emerald-500"
                                />
                              </div>
                            ))}
                            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-slate-300">{tL(lang, '官方球衣定价', 'Official Jersey Price')}</span>
                                <span className="font-black text-amber-400 text-xs">€{com.jerseyPriceEur}</span>
                              </div>
                              <input
                                type="range" min={40} max={160} step={5}
                                value={com.jerseyPriceEur}
                                onChange={(e) => onSetPricing?.(com.ticketPriceEur, Number(e.target.value))}
                                className="w-full accent-amber-500"
                              />
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-400 leading-relaxed">
                            {tL(
                              lang,
                              `季票持有者 ${(com.seasonTicketHolders ?? 0).toLocaleString('zh-CN')} 人 · 球迷满意度 ${com.fanSatisfaction}%。上座由对手吸引力、近期战绩、票价弹性、天气与赛事利害共同决定；调价数日内可见续订与球迷反应。`,
                              `${(com.seasonTicketHolders ?? 0).toLocaleString('en-US')} season-ticket holders · fan satisfaction ${com.fanSatisfaction}%. Attendance follows opponent appeal, form, price elasticity, weather and stakes; renewals and fan reaction land within days of a price change.`
                            )}
                          </div>
                          {proj && nextHome && (
                            <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-2.5 text-[11px] text-emerald-200">
                              {tL(
                                lang,
                                `下一主场 vs ${state.clubs[nextHome.awayClubId]?.shortName}（${nextHome.date}）：预计上座 ${proj.attendance.toLocaleString('zh-CN')}（${Math.round(proj.occupancy * 100)}%）· 比赛日收入约 ${formatMoney(proj.total)}（含餐饮 ${formatMoney(proj.catering)} + 商店 ${formatMoney(proj.retail)}）`,
                                `Next home vs ${state.clubs[nextHome.awayClubId]?.shortName} (${nextHome.date}): projected ${proj.attendance.toLocaleString('en-US')} (${Math.round(proj.occupancy * 100)}%) · matchday revenue ~${formatMoney(proj.total)} (catering ${formatMoney(proj.catering)} + retail ${formatMoney(proj.retail)})`
                              )}
                            </div>
                          )}
                          {(com.matchdayLog ?? []).length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-bold text-slate-300">{tL(lang, '近期比赛日结算（逐笔可溯源）', 'Recent Matchday Settlements')}</div>
                              {(com.matchdayLog ?? []).slice(0, 5).map((rec) => (
                                <div key={rec.fixtureId} className="flex items-center justify-between text-[11px] bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-1.5">
                                  <span className="text-slate-300">
                                    {rec.date} vs {state.clubs[rec.opponentId]?.shortName} · {Math.round(rec.occupancy * 100)}%
                                  </span>
                                  <span className="font-bold text-emerald-400">{formatMoney(rec.total)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {com.stadiumExpansion ? (
                      <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs">
                        {tL(
                          lang,
                          `🏗️ 正在施工扩建：${com.stadiumExpansion.label}（+${com.stadiumExpansion.addSeats.toLocaleString('zh-CN')} 座），预计 ${com.stadiumExpansion.finishDate} 竣工`,
                          `🏗️ Under construction: ${
                            STADIUM_EXPANSION_PLANS.find((pl) => pl.label === com.stadiumExpansion?.label)
                              ? STADIUM_PLAN_EN[STADIUM_EXPANSION_PLANS.find((pl) => pl.label === com.stadiumExpansion?.label)!.id]
                              : com.stadiumExpansion.label
                          } (+${com.stadiumExpansion.addSeats.toLocaleString('en-US')} seats), est. completion ${formatDateLocalized(com.stadiumExpansion.finishDate, lang)}`
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {STADIUM_EXPANSION_PLANS.map((plan) => (
                          <button
                            key={plan.id}
                            onClick={() => onStartStadiumExpansion?.(plan.id)}
                            className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-emerald-600/20 border border-slate-800 hover:border-emerald-500/40 text-left space-y-1 transition"
                          >
                            <div className="font-bold text-white text-[11px]">
                              {lang === 'en' ? STADIUM_PLAN_EN[plan.id] ?? plan.label : plan.label}
                            </div>
                            <div className="text-[10px] text-emerald-400">
                              +{plan.addSeats.toLocaleString(lang === 'en' ? 'en-US' : 'zh-CN')} {tL(lang, `座 · ${plan.days}天完工`, `seats · ${plan.days}d`)}
                            </div>
                            <div className="text-[10px] text-amber-300 font-bold">
                              {tL(lang, '造价', 'Cost')} {formatMoney(plan.cost)}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {nextMerch ? (
                      <button
                        onClick={() => onUpgradeMerchandise?.()}
                        className="w-full py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-200 font-bold text-xs"
                      >
                        {tL(
                          lang,
                          `升级商业版图：${nextMerch.label}（${formatMoney(nextMerch.cost)} · 周边收入 ${nextMerch.mult}x · 影响力 +5）`,
                          `Upgrade Merch Empire: ${merchTierLabel(nextMerch.tier, nextMerch.label)} (${formatMoney(nextMerch.cost)} · ${nextMerch.mult}x Merch · +5 Inf)`
                        )}
                      </button>
                    ) : (
                      <div className="text-[11px] text-emerald-400 font-bold text-center py-1">
                        {tL(
                          lang,
                          `已解锁最高商业版图：${curMerch.label}（${curMerch.mult}x 收益）`,
                          `Max Merch Tier Unlocked: ${merchTierLabel(curMerch.tier, curMerch.label)} (${curMerch.mult}x)`
                        )}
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
                <Megaphone className="w-4 h-4 text-amber-400" /> {tL(lang, '全球商业推广（提升影响力解锁顶级赞助）', 'Global Marketing Campaigns')}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400">
                  {tL(
                    lang,
                    `影响力 ${club.influence ?? club.reputation}/100 · ${COMMERCIAL_CAMPAIGNS.length}项`,
                    `Inf ${club.influence ?? club.reputation}/100 · ${COMMERCIAL_CAMPAIGNS.length} campaigns`
                  )}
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
              {COMMERCIAL_CAMPAIGNS.map((camp) => {
                const enCamp = COMMERCIAL_CAMPAIGN_EN[camp.id];
                return (
                  <div
                    key={camp.id}
                    className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{lang === 'en' ? enCamp?.name ?? camp.name : camp.name}</div>
                      <div className="text-[10px] text-amber-300 mt-0.5">
                        {tL(
                          lang,
                          camp.influenceGain >= 3 ? '影响力明显提升 · 声望有所提升' : '影响力有所提升',
                          camp.influenceGain >= 3 ? 'Influence rises notably · Reputation grows' : 'Influence grows'
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">{lang === 'en' ? enCamp?.desc ?? camp.desc : camp.desc}</p>
                    </div>
                    <button
                      onClick={() => onRunCampaign(camp.id)}
                      className="w-full py-1.5 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/40 text-amber-200 font-bold text-[11px]"
                    >
                      {tL(lang, `投入 ${formatMoney(camp.cost)} 推广`, `Invest ${formatMoney(camp.cost)}`)}
                    </button>
                  </div>
                );
              })}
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
                <Landmark className="w-4 h-4 text-emerald-400" /> {tL(lang, '在执行赞助合约 & 商务招商大厅', 'Active Sponsors & Offers')}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400">
                  {tL(
                    lang,
                    `已签 ${(club.sponsorships ?? []).length} 份 · ${formatMoney((club.sponsorships ?? []).reduce((s, d) => s + d.weeklyIncome, 0))}/周`,
                    `${(club.sponsorships ?? []).length} active · ${formatMoney((club.sponsorships ?? []).reduce((s, d) => s + d.weeklyIncome, 0))}/wk`
                  )}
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
                      {sp.slot === 'shirt'
                        ? tL(lang, '胸前主赞助', 'Shirt Main')
                        : sp.slot === 'sleeve'
                          ? tL(lang, '衣袖广告', 'Sleeve')
                          : tL(lang, '球场冠名', 'Stadium')}
                    </div>
                    <div className="font-bold text-white truncate">{sp.sponsorName}</div>
                    <div className="text-[10px] text-slate-300 mt-1">
                      {tL(
                        lang,
                        `${formatMoney(sp.weeklyIncome)}/周 · 赢球奖金 ${formatMoney(sp.winBonus)} · 至 ${sp.endSeason}赛季`,
                        `${formatMoney(sp.weeklyIncome)}/wk · Win ${formatMoney(sp.winBonus)} · Thru ${sp.endSeason}`
                      )}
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
                const enTpl = SPONSOR_TEMPLATE_EN[tpl.id];
                return (
                  <div
                    key={tpl.id}
                    className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                          {tpl.slot === 'shirt'
                            ? tL(lang, '胸前', 'Shirt')
                            : tpl.slot === 'sleeve'
                              ? tL(lang, '衣袖', 'Sleeve')
                              : tL(lang, '球场', 'Stadium')}
                        </span>
                        <span className="font-bold text-white">
                          {lang === 'en' ? enTpl?.sponsorName ?? tpl.sponsorName : tpl.sponsorName}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            unlocked ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {tL(lang, `需影响力 ${tpl.minInfluence}`, `Req. Inf ${tpl.minInfluence}`)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {lang === 'en' ? enTpl?.desc ?? tpl.desc : tpl.desc}
                      </p>
                      <div className="text-[10px] text-amber-300 mt-0.5">
                        {tL(
                          lang,
                          `基础周入 ${formatMoney(tpl.baseWeeklyIncome)} · 赢球 +${formatMoney(tpl.winBonus)} · 签约 ${tpl.years} 年`,
                          `Base ${formatMoney(tpl.baseWeeklyIncome)}/wk · Win +${formatMoney(tpl.winBonus)} · ${tpl.years}y`
                        )}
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
                      {alreadyHigher
                        ? tL(lang, '已有更优合约', 'Better Active')
                        : unlocked
                          ? tL(lang, '签约升级', 'Sign Deal')
                          : tL(lang, '影响力不足', 'Low Influence')}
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
                <span>{tL(lang, '转会分期账本与附加分成条款', 'Transfer Installments & Clauses')}</span>
                <span className="text-[10px] text-slate-400">
                  {tL(lang, '每月1日/触发条件自动兑现', 'Auto-settled monthly / on trigger')}
                </span>
              </div>
              <div className="divide-y divide-slate-800/70 max-h-56 overflow-y-auto">
                {(state.transferObligations ?? [])
                  .filter((ob) => !ob.settled && (ob.payerClubId === club.id || ob.payeeClubId === club.id))
                  .map((ob) => {
                    const isPayable = ob.payerClubId === club.id;
                    const typeLbl =
                      ob.type === 'installment'
                        ? tL(lang, `12月分期（余 ${ob.remainingMonths ?? 0} 期）`, `12m Installment (${ob.remainingMonths ?? 0} left)`)
                        : ob.type === 'appearance_addon'
                          ? tL(lang, `满${ob.triggerAppearances ?? 25}场里程碑浮动`, `${ob.triggerAppearances ?? 25} Apps Add-on`)
                          : ob.type === 'sell_on_clause'
                            ? tL(lang, `二次转会分成条款 (${ob.sellOnPct ?? 0}%)`, `Sell-On Clause (${ob.sellOnPct ?? 0}%)`)
                            : tL(lang, `进球奖励条款 (${formatMoney(ob.perGoalAmount ?? 0)}/球)`, `Goal Bonus (${formatMoney(ob.perGoalAmount ?? 0)}/goal)`);
                    const otherClub = state.clubs[isPayable ? ob.payeeClubId : ob.payerClubId];
                    const otherName = otherClub
                      ? displayClubName(otherClub, true, lang)
                      : isPayable
                        ? tL(lang, '球员方', 'Player')
                        : '';
                    return (
                      <div key={ob.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-200">
                            {displayPlayerName({ name: ob.playerName }, lang)} · <span className="text-[11px] font-normal text-slate-400">{typeLbl}</span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {isPayable ? tL(lang, `待支付 -> ${otherName}`, `Payable → ${otherName}`) : tL(lang, `待收取 <- ${otherName}`, `Receivable ← ${otherName}`)}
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
              <Landmark className="w-4 h-4 text-emerald-400" /> {tL(lang, '俱乐部近期收支流水', 'Recent Financial Ledger')}
            </div>
            <div className="divide-y divide-slate-800/80 max-h-80 overflow-y-auto">
              {club.financeHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {tL(
                    lang,
                    '每周一与主场比赛日后自动结算门票、赞助分成、医疗青训与薪资账单。',
                    'Matchday revenue, sponsorship income, medical/youth ops & wages settle automatically every Monday.'
                  )}
                </div>
              ) : (
                club.financeHistory.map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-slate-200 font-medium">{entry.description}</div>
                        <div className="text-[10px] text-slate-500">
                          {lang === 'en' ? formatDateLocalized(entry.date, lang) : entry.date}
                        </div>
                      </div>
                      <span className={`font-bold shrink-0 ${entry.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {entry.amount >= 0 ? '+' : ''}
                        {formatMoney(entry.amount)}
                      </span>
                    </div>
                    {entry.breakdown && entry.breakdown.length > 0 && (
                      <details className="mt-1">
                        <summary className="text-[10px] text-sky-400 cursor-pointer">
                          {tL(lang, '明细（逐笔溯源）', 'Breakdown (itemised)')}
                        </summary>
                        <div className="mt-1 space-y-0.5 pl-2 border-l border-slate-800">
                          {entry.breakdown.map((line, i) => (
                            <div key={i} className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>{line.label}</span>
                              <span>{formatMoney(line.amount)}</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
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
