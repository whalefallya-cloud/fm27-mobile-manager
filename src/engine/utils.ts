import { getRngSnapshot, rng } from './rng';
import type {
  ConditionArrow,
  DetailedRole,
  Player,
  PlayerAttributes,
  PlayerAvatarConfig,
  PlayerPeriodStats,
  PlayerPersonality,
  PlayerSeasonStats,
  Position
} from '../types/game';
import type { CAPAVisibilityMode } from '../utils/userPreferences';
import { CURRENCY_META, getUserPreferences } from '../utils/userPreferences';
import { t } from '../i18n';

export function getCAPAVisibilityMode(): CAPAVisibilityMode {
  return getUserPreferences().caPaVisibility ?? 'show';
}

export function shouldHideCA(): boolean {
  return getCAPAVisibilityMode() === 'hide_all';
}

export function shouldHidePA(): boolean {
  const mode = getCAPAVisibilityMode();
  return mode === 'hide_pa' || mode === 'hide_all';
}

export function getCAVerbalGrade(ca: number): string {
  if (ca >= 180) return t('世界级巨星', 'World-Class Star');
  if (ca >= 165) return t('欧洲顶级', 'European Elite');
  if (ca >= 150) return t('强队主力', 'Top-Team Starter');
  if (ca >= 135) return t('五大联赛水准', 'Top-5 League Level');
  if (ca >= 120) return t('合格轮换', 'Squad Rotation');
  if (ca >= 100) return t('替补深度', 'Backup Depth');
  return t('青训/储备', 'Youth / Reserve');
}

export function formatCALabel(
  ca: number,
  options?: { prefix?: string; compact?: boolean }
): string {
  if (!shouldHideCA()) {
    return `${options?.prefix ?? 'CA '}${ca}`;
  }
  if (options?.compact) {
    return getCAVerbalGrade(ca);
  }
  return `${starRating(ca).toFixed(1)}★ (${getCAVerbalGrade(ca)})`;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function randInt(min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function randFloat(min: number, max: number): number {
  return rng() * (max - min) + min;
}

export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${rng().toString(36).slice(2, 9)}_${getRngSnapshot().draws.toString(36)}`;
}

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function formatMoney(amount: number): string {
  const prefs = getUserPreferences();
  const meta = CURRENCY_META[prefs.currency];
  const converted = Math.abs(amount) * meta.rate;
  const sign = amount < 0 ? '-' : '';
  if (prefs.numberFormat === 'intl') {
    if (converted >= 1_000_000_000) {
      return `${sign}${meta.symbol}${(converted / 1_000_000_000).toFixed(2)}B`;
    }
    if (converted >= 1_000_000) {
      const decimals = converted >= 100_000_000 ? 1 : 2;
      return `${sign}${meta.symbol}${(converted / 1_000_000).toFixed(decimals)}M`;
    }
    if (converted >= 1_000) {
      return `${sign}${meta.symbol}${Math.round(converted / 1_000)}K`;
    }
    return `${sign}${meta.symbol}${Math.round(converted).toLocaleString('en-US')}`;
  }
  if (converted >= 100_000_000) {
    return `${sign}${meta.symbol}${(converted / 100_000_000).toFixed(2)}亿`;
  }
  if (converted >= 10_000) {
    return `${sign}${meta.symbol}${Math.round(converted / 10_000)}万`;
  }
  return `${sign}${meta.symbol}${Math.round(converted).toLocaleString('zh-CN')}`;
}

export function formatWage(weeklyWage: number): string {
  const prefs = getUserPreferences();
  const meta = CURRENCY_META[prefs.currency];
  const converted = Math.max(0, weeklyWage) * meta.rate;
  if (prefs.numberFormat === 'intl') {
    if (converted >= 1_000) {
      return `${meta.symbol}${(converted / 1_000).toFixed(converted >= 100_000 ? 0 : 1)}K/w`;
    }
    return `${meta.symbol}${Math.round(converted)}/w`;
  }
  if (converted >= 10_000) {
    return `${meta.symbol}${(converted / 10_000).toFixed(1)}万/周`;
  }
  return `${meta.symbol}${Math.round(converted).toLocaleString('zh-CN')}/周`;
}

export function defaultPersonalityFromSeed(seedHash: number, age: number, ca: number): PlayerPersonality {
  const h = (offset: number) => ((seedHash >>> offset) % 11) - 5; // -5..+5
  const baseConsistency = clamp(Math.round(9 + ca * 0.03 + age * 0.1 + h(2) * 0.6), 6, 19);
  const baseImportant = clamp(Math.round(8 + ca * 0.035 + age * 0.08 + h(5) * 0.7), 6, 20);
  const baseProf = clamp(Math.round(10 + age * 0.12 + h(8) * 0.8), 6, 20);
  const baseAmbition = clamp(Math.round(12 + (ca >= 155 ? 2 : 0) - Math.max(0, age - 29) * 0.4 + h(11) * 0.7), 5, 20);
  const baseLoyalty = clamp(Math.round(11 + h(14) * 0.8), 4, 20);
  return {
    consistency: baseConsistency,
    importantMatches: baseImportant,
    professionalism: baseProf,
    ambition: baseAmbition,
    loyalty: baseLoyalty,
  };
}

export function createEmptyPeriodStats(): PlayerPeriodStats {
  return {
    appearances: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    ratingSum: 0,
    ratingCount: 0,
    motmCount: 0,
    tacklesWon: 0
  };
}

export function hydratePlayerAttributes(attr: Partial<PlayerAttributes>, pos: Position = 'MID'): PlayerAttributes {
  const fin = attr.finishing ?? 10;
  const pas = attr.passing ?? 10;
  const tac = attr.tackling ?? 10;
  const pace = attr.pace ?? 10;
  const str = attr.strength ?? 10;
  const agi = attr.agility ?? 10;
  const vis = attr.vision ?? 10;
  const posAttr = attr.positioning ?? 10;
  return {
    finishing: fin,
    longShots: attr.longShots ?? clamp(Math.round(fin * 0.65 + pas * 0.35), 2, 20),
    passing: pas,
    crossing: attr.crossing ?? 10,
    dribbling: attr.dribbling ?? 10,
    firstTouch: attr.firstTouch ?? 10,
    tackling: tac,
    marking: attr.marking ?? clamp(Math.round(tac * 0.6 + posAttr * 0.4), 2, 20),
    heading: attr.heading ?? clamp(Math.round(str * 0.55 + (pos === 'DEF' || pos === 'FWD' ? fin * 0.25 + tac * 0.2 : 4)), 2, 20),
    vision: vis,
    decisions: attr.decisions ?? 10,
    composure: attr.composure ?? 10,
    offTheBall: attr.offTheBall ?? clamp(Math.round(vis * 0.45 + fin * 0.3 + pace * 0.25), 2, 20),
    positioning: posAttr,
    workRate: attr.workRate ?? 10,
    leadership: attr.leadership ?? 10,
    determination: attr.determination ?? 10,
    pace,
    acceleration: attr.acceleration ?? clamp(Math.round(pace * 0.65 + agi * 0.35), 2, 20),
    stamina: attr.stamina ?? 10,
    strength: str,
    agility: agi,
    jumping: attr.jumping ?? clamp(Math.round(str * 0.5 + agi * 0.45), 2, 20),
    reflexes: attr.reflexes ?? 10,
    handling: attr.handling ?? 10
  };
}

/**
 * V2.1 attribute calibration: lowers overly inflated starting panel stats while keeping CA, PA,
 * and marketValue unchanged, with future training growth still capped at 20.
 * - >= 15 : -3
 * - 10..14: -2
 * - 5..9  : -1
 * - < 5   : unchanged
 */
export function scaleDownAttributesV21(attrs: PlayerAttributes): PlayerAttributes {
  const scaled = { ...attrs };
  for (const key of Object.keys(scaled) as (keyof PlayerAttributes)[]) {
    const v = scaled[key];
    if (v >= 15) scaled[key] = Math.max(1, v - 3);
    else if (v >= 10) scaled[key] = Math.max(1, v - 2);
    else if (v >= 5) scaled[key] = Math.max(1, v - 1);
  }
  return scaled;
}

export function getSquadTier(p: Player): 'first' | 'u21' | 'u18' {
  if (p.squadTier) return p.squadTier;
  if (!p.isYouth) return 'first';
  return p.age >= 19 ? 'u21' : 'u18';
}

/**
 * Daily/Weekly learning progress for retraining a player to a new DetailedRole.
 * Depends on player age, decisions, workRate, proximity, and coaching staff + facility level.
 */
export function getNewPositionTrainingDailyRate(
  player: Player,
  targetRole: DetailedRole,
  coachingBonus = 1.0,
  trainingLevel = 3
): number {
  const currentProf = getPlayerRoleMap(player)[targetRole] ?? 30;
  if (currentProf >= 92) return 0;
  const ageFactor = player.age <= 20 ? 1.45 : player.age <= 24 ? 1.15 : player.age <= 28 ? 0.82 : 0.45;
  const mentalFactor =
    0.75 +
    ((player.attributes.decisions ?? 10) + (player.attributes.workRate ?? 10) + (player.attributes.determination ?? 10)) /
      60;
  const facilityFactor = 0.8 + trainingLevel * 0.08;
  const difficultyFactor = currentProf >= 65 ? 1.1 : currentProf >= 40 ? 0.85 : 0.6;
  return clamp(0.45 * ageFactor * mentalFactor * coachingBonus * facilityFactor * difficultyFactor, 0.15, 2.2);
}

/**
 * Computes CA on authentic FM 1–200 scale from position-weighted attributes (1..20).
 */
export function calculateCA(pos: Position, attr: PlayerAttributes): number {
  const a = hydratePlayerAttributes(attr, pos);
  let weighted = 0;
  if (pos === 'GK') {
    weighted =
      a.reflexes * 0.27 +
      a.handling * 0.24 +
      a.positioning * 0.16 +
      a.decisions * 0.1 +
      a.composure * 0.09 +
      a.agility * 0.07 +
      a.jumping * 0.03 +
      a.passing * 0.04;
  } else if (pos === 'DEF') {
    weighted =
      a.tackling * 0.19 +
      a.marking * 0.13 +
      a.positioning * 0.16 +
      a.heading * 0.07 +
      a.strength * 0.1 +
      a.jumping * 0.05 +
      a.pace * 0.08 +
      a.acceleration * 0.05 +
      a.decisions * 0.07 +
      a.passing * 0.06 +
      a.composure * 0.04;
  } else if (pos === 'MID') {
    weighted =
      a.passing * 0.18 +
      a.vision * 0.15 +
      a.decisions * 0.11 +
      a.firstTouch * 0.11 +
      a.stamina * 0.09 +
      a.dribbling * 0.09 +
      a.workRate * 0.08 +
      a.offTheBall * 0.06 +
      a.longShots * 0.05 +
      a.tackling * 0.05 +
      a.finishing * 0.03;
  } else {
    weighted =
      a.finishing * 0.2 +
      a.offTheBall * 0.12 +
      a.longShots * 0.06 +
      a.pace * 0.1 +
      a.acceleration * 0.08 +
      a.dribbling * 0.13 +
      a.composure * 0.11 +
      a.firstTouch * 0.09 +
      a.agility * 0.06 +
      a.heading * 0.05;
  }
  const normalized = clamp((weighted - 3) / 16.2, 0.02, 1.0);
  return clamp(Math.round(35 + 165 * Math.pow(normalized, 1.08)), 40, 200);
}

export function getAgeValueMultiplier(age: number): number {
  if (age <= 20) return 1.22;
  if (age <= 24) return 1.12;
  if (age <= 27) return 1.0;
  if (age === 28) return 0.88;
  if (age === 29) return 0.76;
  if (age === 30) return 0.64;
  if (age === 31) return 0.52;
  if (age === 32) return 0.41;
  if (age === 33) return 0.31;
  return Math.max(0.12, 0.23 - (age - 34) * 0.04);
}

/**
 * Calibrated realistic market valuation (1–200 CA/PA + age depreciation + position-weighted season form).
 * Tightly bounded form adjustment (0.78x..1.16x) prevents unnatural half-season inflation.
 */
export function calculateMarketValue(
  ca: number,
  pa: number,
  age: number,
  stats?: PlayerSeasonStats,
  pos?: Position,
  contractYearsLeft = 3
): number {
  const effective = Math.max(1, ca - 60);
  const base = Math.pow(effective, 3.25) * 15.8;
  const ageMult = getAgeValueMultiplier(age);
  const gap = Math.max(0, pa - ca);
  const potBonus =
    age <= 19
      ? Math.min(18_000_000, gap * 210_000)
      : age <= 22
        ? Math.min(13_000_000, gap * 150_000)
        : Math.min(4_000_000, gap * 40_000);

  let formMult = 1.0;
  if (stats && stats.appearances >= 5 && stats.ratingCount > 0) {
    const avgRating = stats.ratingSum / stats.ratingCount;
    const ratingDelta = (avgRating - 6.75) * 0.14;
    let outputDelta = 0;
    const apps = stats.appearances;
    if (pos === 'FWD') {
      const gContrib = (stats.goals * 1.0 + stats.assists * 0.55) / apps;
      outputDelta = clamp((gContrib - 0.36) * 0.12, -0.06, 0.07);
    } else if (pos === 'MID') {
      const mContrib = (stats.goals * 0.65 + stats.assists * 1.0 + (stats.keyPasses ?? 0) * 0.1) / apps;
      outputDelta = clamp((mContrib - 0.30) * 0.11, -0.05, 0.06);
    } else if (pos === 'DEF') {
      const dContrib = (stats.cleanSheets * 0.8 + stats.tacklesWon * 0.12) / apps;
      outputDelta = clamp((dContrib - 0.35) * 0.09, -0.05, 0.05);
    } else if (pos === 'GK') {
      const csRate = stats.cleanSheets / apps;
      outputDelta = clamp((csRate - 0.32) * 0.14, -0.05, 0.05);
    }
    formMult = clamp(1.0 + ratingDelta + outputDelta, 0.78, 1.16);
  }

  const contractMult =
    contractYearsLeft <= 0
      ? 0.68
      : contractYearsLeft === 1
        ? 0.8
        : contractYearsLeft === 2
          ? 0.93
          : contractYearsLeft >= 4
            ? 1.04
            : 1.0;

  const raw = Math.min(205_000_000, (base * ageMult + potBonus) * formMult * contractMult);
  // v3.0 REQ-C2: deterministic individual jitter so market lists do not show
  // rows of identical round values (80M / 75M / 70M...).
  const jitter = 0.96 + ((hashString(`${ca}:${pa}:${age}:${pos ?? ''}`) % 81) / 1000);
  return Math.max(100_000, Math.round((raw * jitter) / 100_000) * 100_000);
}

export function getLeagueWageMultiplier(leagueId?: string): number {
  switch (leagueId) {
    case 'premier_league':
      return 1.12;
    case 'la_liga':
    case 'bundesliga':
      return 0.94;
    case 'serie_a':
    case 'ligue_1':
      return 0.86;
    case 'eredivisie':
    case 'primeira_liga':
      return 0.48;
    case 'saudi_pro_league':
      return 0.92;
    case 'super_lig':
      return 0.46;
    case 'pro_league':
      return 0.42;
    case 'scottish_prem':
    case 'austrian_bl':
    case 'swiss_super':
      return 0.36;
    case 'championship':
      return 0.42;
    case 'segunda':
    case 'serie_b':
    case 'bundesliga_2':
    case 'ligue_2':
    case 'eerste_divisie':
    case 'liga_portugal_2':
      return 0.28;
    default:
      return 1.0;
  }
}

export function calculateFairWage(ca: number, leagueId?: string): number {
  // v3.0 REQ-C2: exponential curve calibrated to real wage levels —
  // CA 190 ≈ €450k/wk, CA 165 ≈ €175k, CA 150 ≈ €100k, CA 135 ≈ €57k,
  // CA 120 ≈ €32k (before league multiplier), with a clear intra-squad
  // gradient instead of a flat €150-240k band for every starter.
  const mult = getLeagueWageMultiplier(leagueId);
  const raw = 356 * Math.exp(0.0376 * ca) * mult;
  return Math.max(1_000, Math.round(raw / 500) * 500);
}

export interface CADisplayResult {
  unlockedExact: boolean;
  exact: number | null;
  range: [number, number] | null;
  label: string;
  shortLabel: string;
  sortEstimate: number;
}

/**
 * Returns fog-of-war aware CA display:
 * - Own squad or 100% scouted (or global superstar icons) reveal exact CA (1..200).
 * - Unscouted players hide exact CA behind realistic scouting ranges / unverified labels.
 * - Also respects global `caPaVisibility === 'hide_all'` setting.
 */
export function getCADisplay(
  player: Player,
  isOwnClub: boolean
): CADisplayResult {
  const estSort =
    isOwnClub || player.scoutProgress >= 100
      ? player.ca
      : clamp(Math.round(92 + Math.log10(Math.max(100_000, player.marketValue)) * 12), 75, 195);

  if (shouldHideCA()) {
    return {
      unlockedExact: false,
      exact: null,
      range: null,
      label: formatCALabel(player.ca),
      shortLabel: getCAVerbalGrade(player.ca),
      sortEstimate: estSort
    };
  }

  if (isOwnClub || player.scoutProgress >= 100) {
    return {
      unlockedExact: true,
      exact: player.ca,
      range: [player.ca, player.ca],
      label: `CA ${player.ca}`,
      shortLabel: String(player.ca),
      sortEstimate: player.ca
    };
  }

  if (player.scoutProgress < 15) {
    return {
      unlockedExact: false,
      exact: null,
      range: null,
      label: t('CA 未探明', 'CA Unknown'),
      shortLabel: t('未探明', 'Unknown'),
      sortEstimate: estSort
    };
  }

  const h = hashString(player.id);
  const bias = (h % 9) - 4;
  const spread = player.scoutProgress >= 50 ? 6 : 14;
  const low = clamp(player.ca - spread + bias, 45, 194);
  const high = clamp(player.ca + spread + bias, low + 4, 200);
  return {
    unlockedExact: false,
    exact: null,
    range: [low, high],
    label: `CA ${low}~${high}`,
    shortLabel: `${low}-${high}`,
    sortEstimate: Math.round((low + high) / 2)
  };
}

export function getAttributeDisplay(
  val: number,
  scoutProgress: number,
  isOwnClub: boolean,
  attrKey = 'a'
): { unlockedExact: boolean; label: string } {
  if (isOwnClub || scoutProgress >= 100) {
    return { unlockedExact: true, label: String(val) };
  }
  if (scoutProgress < 15) {
    return { unlockedExact: false, label: '?' };
  }
  const h = (hashString(attrKey) % 5) - 2;
  const spread = scoutProgress >= 50 ? 2 : 4;
  const low = clamp(val - spread + h, 1, 19);
  const high = clamp(val + spread + h, low + 1, 20);
  return { unlockedExact: false, label: `${low}-${high}` };
}

export interface PADisplayResult {
  unlockedExact: boolean;
  label: string;
  subLabel: string;
  range: [number, number] | null;
  exact: number | null;
}

export function getPADisplay(
  player: Player,
  scoutingLevel: number,
  isOwnClub: boolean
): PADisplayResult {
  if (shouldHidePA()) {
    return {
      unlockedExact: false,
      label: t('PA 已隐藏', 'PA Hidden'),
      subLabel: t('当前设置为隐藏潜力 PA，请结合比赛均分与属性成长评估', 'PA hidden — judge via match ratings & attribute growth'),
      range: null,
      exact: null
    };
  }
  const h = hashString(player.id);
  const bias = (h % 9) - 4;

  if (!isOwnClub && player.scoutProgress < 40) {
    return {
      unlockedExact: false,
      label: t('未探明', 'Unknown'),
      subLabel: t('派遣球探可评估潜力区间', 'Assign a scout to estimate potential'),
      range: null,
      exact: null
    };
  }

  if ((!isOwnClub && player.scoutProgress < 100) || scoutingLevel <= 2) {
    const low = clamp(player.pa - 22 + bias, 45, 195);
    const high = clamp(player.pa + 22 + bias, low + 10, 200);
    return {
      unlockedExact: false,
      label: `${low}–${high}`,
      subLabel:
        scoutingLevel <= 2
          ? t('宽区间评估（升级球探网络可缩小误差）', 'Wide estimate (upgrade scouting to narrow)')
          : t('考察进行中', 'Scouting in progress'),
      range: [low, high],
      exact: null
    };
  }

  if (scoutingLevel === 3 || scoutingLevel === 4) {
    const spread = scoutingLevel === 3 ? 10 : 5;
    const low = clamp(player.pa - spread + Math.round(bias * 0.5), 50, 198);
    const high = clamp(player.pa + spread + Math.round(bias * 0.5), low + 4, 200);
    return {
      unlockedExact: false,
      label: `${low}–${high}`,
      subLabel: t(
        `球探网络 Lv.${scoutingLevel} 评估区间（升至满级全面洞察潜力）`,
        `Scouting Lv.${scoutingLevel} estimate (Lv.5 unlocks exact PA)`
      ),
      range: [low, high],
      exact: null
    };
  }

  const low = clamp(player.pa - 3, 50, 199);
  const high = clamp(player.pa + 3, low, 200);
  return {
    unlockedExact: true,
    label: `${player.pa} (${low}–${high})`,
    subLabel: t('满级球探网络已完全洞察潜力', 'Max scouting reveals full potential'),
    range: [low, high],
    exact: player.pa
  };
}

export function getPositionFitScore(player: Player, slotRole: Position): number {
  if (player.position === slotRole) return 1.0;
  if (player.secondaryPosition === slotRole) return 0.9;
  if (player.position === 'GK' || slotRole === 'GK') return 0.25;
  if (
    (player.position === 'DEF' && slotRole === 'MID') ||
    (player.position === 'MID' && (slotRole === 'DEF' || slotRole === 'FWD')) ||
    (player.position === 'FWD' && slotRole === 'MID')
  ) {
    return 0.72;
  }
  return 0.5;
}

export const ALL_DETAILED_ROLES: DetailedRole[] = [
  'ST',
  'CF',
  'LW',
  'CAM',
  'RW',
  'LM',
  'CM',
  'RM',
  'DM',
  'LWB',
  'RWB',
  'LB',
  'CB',
  'RB',
  'GK'
];

export function getDetailedRoleLabel(role: DetailedRole): string {
  const map: Record<DetailedRole, string> = {
    GK: t('门将', 'Goalkeeper'),
    LB: t('左后卫', 'Left-Back'),
    CB: t('中后卫', 'Center-Back'),
    RB: t('右后卫', 'Right-Back'),
    LWB: t('左翼卫', 'Left Wing-Back'),
    RWB: t('右翼卫', 'Right Wing-Back'),
    DM: t('后腰', 'Defensive Mid'),
    CM: t('中前卫', 'Central Mid'),
    LM: t('左前卫', 'Left Mid'),
    RM: t('右前卫', 'Right Mid'),
    CAM: t('前腰', 'Attacking Mid'),
    LW: t('左边锋', 'Left Winger'),
    RW: t('右边锋', 'Right Winger'),
    ST: t('突前前锋', 'Striker'),
    CF: t('影锋/前锋', 'Second Striker')
  };
  return map[role] ?? role;
}

export function generateRoleProficiency(
  pos: Position,
  foot: 'L' | 'R' | 'Both',
  seedStr: string
): { primaryRole: DetailedRole; roleProficiency: Record<DetailedRole, number> } {
  const h = hashString(seedStr);
  const base: Record<DetailedRole, number> = {
    GK: 5,
    LB: 15,
    CB: 15,
    RB: 15,
    LWB: 12,
    RWB: 12,
    DM: 18,
    CM: 20,
    LM: 15,
    RM: 15,
    CAM: 15,
    LW: 15,
    RW: 15,
    ST: 15,
    CF: 14
  };

  let primaryRole: DetailedRole = 'CM';
  if (pos === 'GK') {
    primaryRole = 'GK';
    base.GK = 100;
  } else if (pos === 'DEF') {
    const pick = h % 12;
    if (foot === 'L' && pick < 6) {
      primaryRole = pick === 5 ? 'LWB' : 'LB';
      base.LB = primaryRole === 'LB' ? 100 : 90;
      base.LWB = primaryRole === 'LWB' ? 100 : 88;
      base.LM = 72;
      base.CB = 72;
      base.LW = 62;
      base.DM = 54;
      base.RB = 42;
    } else if (foot === 'R' && pick < 5) {
      primaryRole = pick === 4 ? 'RWB' : 'RB';
      base.RB = primaryRole === 'RB' ? 100 : 90;
      base.RWB = primaryRole === 'RWB' ? 100 : 88;
      base.RM = 72;
      base.CB = 70;
      base.RW = 64;
      base.DM = 56;
      base.LB = 46;
    } else {
      primaryRole = 'CB';
      base.CB = 100;
      base.DM = 74;
      base.LB = foot === 'L' ? 72 : 52;
      base.RB = foot === 'R' ? 72 : 48;
      base.LWB = foot === 'L' ? 58 : 36;
      base.RWB = foot === 'R' ? 58 : 36;
    }
  } else if (pos === 'MID') {
    const pick = h % 12;
    if (pick < 3) {
      primaryRole = 'DM';
      base.DM = 100;
      base.CM = 88;
      base.CB = 68;
      base.CAM = 60;
    } else if (pick < 7) {
      primaryRole = 'CM';
      base.CM = 100;
      base.DM = 84;
      base.CAM = 82;
      base.LM = foot === 'L' ? 72 : 58;
      base.RM = foot === 'R' ? 72 : 58;
    } else if (pick < 10) {
      primaryRole = 'CAM';
      base.CAM = 100;
      base.CM = 86;
      base.CF = 80;
      base.LW = 74;
      base.RW = 74;
    } else {
      primaryRole = foot === 'L' ? 'LM' : 'RM';
      base[primaryRole] = 100;
      base[primaryRole === 'LM' ? 'LW' : 'RW'] = 88;
      base[primaryRole === 'LM' ? 'LWB' : 'RWB'] = 78;
      base.CM = 80;
      base.CAM = 74;
    }
  } else {
    const pick = h % 12;
    if (pick < 4) {
      primaryRole = 'ST';
      base.ST = 100;
      base.CF = 90;
      base.LW = 76;
      base.RW = 74;
      base.CAM = 62;
    } else if (pick < 6) {
      primaryRole = 'CF';
      base.CF = 100;
      base.ST = 92;
      base.CAM = 86;
      base.LW = 80;
      base.RW = 80;
    } else if (foot === 'L' || pick < 9) {
      primaryRole = 'RW';
      base.RW = 100;
      base.RM = 86;
      base.LW = 82;
      base.CF = 80;
      base.ST = 78;
      base.CAM = 74;
    } else {
      primaryRole = 'LW';
      base.LW = 100;
      base.LM = 86;
      base.RW = 82;
      base.CF = 80;
      base.ST = 78;
      base.CAM = 74;
    }
  }

  return { primaryRole, roleProficiency: base };
}

export function getPlayerRoleMap(player: Player): Record<DetailedRole, number> {
  const generated = generateRoleProficiency(player.position, player.preferredFoot, player.id || player.name)
    .roleProficiency;
  if (!player.roleProficiency) return generated;
  return { ...generated, ...player.roleProficiency };
}

/**
 * Computes exact positional proficiency factor for an assigned DetailedRole slot.
 */
export function getDetailedRoleFit(player: Player | undefined, targetRole?: DetailedRole): number {
  if (!player || !targetRole) return 1.0;
  if (targetRole === 'GK') return player.position === 'GK' ? 1.0 : 0.25;
  if (player.position === 'GK') return 0.25;
  const prof = getPlayerRoleMap(player)[targetRole] ?? 35;
  if (prof >= 90) return 1.0;
  if (prof >= 70) return 0.91;
  if (prof >= 45) return 0.78;
  return 0.64;
}

export interface ConditionArrowMeta {
  level: ConditionArrow;
  symbol: string;
  label: string;
  colorClass: string;
  badgeClass: string;
  perfMult: number;
}

export function getConditionArrowMeta(arrow: ConditionArrow = 3): ConditionArrowMeta {
  switch (arrow) {
    case 5:
      return {
        level: 5,
        symbol: '↑',
        label: t('状态爆棚', 'On Fire'),
        colorClass: 'text-cyan-300',
        badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
        perfMult: 1.08
      };
    case 4:
      return {
        level: 4,
        symbol: '↗',
        label: t('状态良好', 'Good Form'),
        colorClass: 'text-emerald-400',
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
        perfMult: 1.04
      };
    case 2:
      return {
        level: 2,
        symbol: '↘',
        label: t('状态较低', 'Poor Form'),
        colorClass: 'text-orange-400',
        badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
        perfMult: 0.94
      };
    case 1:
      return {
        level: 1,
        symbol: '↓',
        label: t('状态低迷', 'Out of Form'),
        colorClass: 'text-rose-400',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
        perfMult: 0.88
      };
    default:
      return {
        level: 3,
        symbol: '→',
        label: t('状态平稳', 'Steady'),
        colorClass: 'text-amber-300',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
        perfMult: 1.0
      };
  }
}

export function rollPlayerConditionArrow(p: Player): ConditionArrow {
  const avgR = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
  const score =
    (p.sharpness - 75) * 0.022 +
    (p.morale - 72) * 0.02 +
    (p.fitness - 80) * 0.015 +
    (avgR - 6.7) * 0.75 +
    randFloat(-0.85, 0.85);
  if (score >= 1.15) return 5;
  if (score >= 0.38) return 4;
  if (score <= -1.15) return 1;
  if (score <= -0.4) return 2;
  return 3;
}

/* ------------------------------------------------------------------ */
/* Colour contrast (WCAG 2.x) — reusable by any themed UI surface.     */
/* Team colours are chosen for kits, not text: a sky-blue or yellow    */
/* primary is illegible as text on a light panel, and a claret primary */
/* is illegible on a dark one. These helpers adjust a colour toward    */
/* black/white (scaling RGB, which preserves hue) until it meets the   */
/* requested contrast ratio against a known background.                */
/* ------------------------------------------------------------------ */

/** Parse #rgb / #rrggbb / #rrggbbaa into [r, g, b] (0-255), else null. */
export function parseHexColor(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  const part = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** WCAG relative luminance (0 = black, 1 = white); null if unparseable. */
export function relativeLuminance(hex: string): number | null {
  const rgb = parseHexColor(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours (1..21); 1 if unparseable. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) return 1;
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Return `color` adjusted until it reaches `minRatio` contrast against
 * `background` (default WCAG AA body text, 4.5:1). Light backgrounds
 * darken the colour, dark backgrounds lighten it; scaling RGB toward
 * black/white preserves hue, so a sky-blue club stays recognisably
 * sky-blue, just deep enough to read. Already-legible colours and
 * unparseable inputs are returned unchanged.
 */
export function ensureContrastOnBackground(
  color: string,
  background: string,
  minRatio = 4.5
): string {
  const rgb = parseHexColor(color);
  const bgLum = relativeLuminance(background);
  if (!rgb || bgLum === null) return color;
  if (contrastRatio(color, background) >= minRatio) return rgbToHex(rgb);
  // Whichever pole (black/white) contrasts more with the background is
  // the direction that can always reach AA (max ratio >= sqrt(21)).
  const towardBlack = contrastRatio('#000000', background) >= contrastRatio('#ffffff', background);
  let cur: [number, number, number] = [...rgb];
  for (let i = 0; i < 60; i++) {
    cur = towardBlack
      ? [cur[0] * 0.92, cur[1] * 0.92, cur[2] * 0.92]
      : [
          cur[0] + (255 - cur[0]) * 0.12,
          cur[1] + (255 - cur[1]) * 0.12,
          cur[2] + (255 - cur[2]) * 0.12
        ];
    const hex = rgbToHex(cur);
    if (contrastRatio(hex, background) >= minRatio) return hex;
  }
  return towardBlack ? '#000000' : '#ffffff';
}

/** Darken-for-contrast shorthand for text on a light background. */
export function darkenForContrast(color: string, background = '#ffffff', minRatio = 4.5): string {
  return ensureContrastOnBackground(color, background, minRatio);
}

export function positionColor(pos: Position): string {
  switch (pos) {
    case 'GK':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'DEF':
      return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    case 'MID':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    case 'FWD':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  }
}

export function positionLabel(pos: Position): string {
  switch (pos) {
    case 'GK':
      return t('门将', 'GK');
    case 'DEF':
      return t('后卫', 'DEF');
    case 'MID':
      return t('中场', 'MID');
    case 'FWD':
      return t('前锋', 'FWD');
  }
}

export function getAvgRating(player: Player): string {
  if (player.seasonStats.ratingCount === 0) return '-';
  return (player.seasonStats.ratingSum / player.seasonStats.ratingCount).toFixed(2);
}

export function starRating(ability200: number): number {
  const stars = clamp(((ability200 - 70) / 110) * 4 + 1, 1, 5);
  return Math.round(stars * 2) / 2;
}

export function caColorClass(ca: number): string {
  if (ca >= 165) return 'text-amber-300';
  if (ca >= 145) return 'text-emerald-400';
  if (ca >= 120) return 'text-sky-400';
  return 'text-slate-300';
}

export function generateAvatarConfig(nationality: string, seedStr: string): PlayerAvatarConfig {
  const h = hashString(seedStr);
  const darkNations = ['尼日利亚', '喀麦隆', '加纳', '塞内加尔', '科特迪瓦', '马里', '民主刚果', '冈比亚'];
  const tanNations = ['巴西', '哥伦比亚', '厄瓜多尔', '摩洛哥', '阿尔及利亚', '埃及', '牙买加', '墨西哥'];
  const asianNations = ['日本', '韩国', '中国'];

  const lightSkins = ['#f5d0b5', '#f0c0a0', '#e5b293'];
  const tanSkins = ['#c68b59', '#b57845', '#d69f74'];
  const darkSkins = ['#6f442c', '#54321e', '#825236'];
  const asianSkins = ['#f2cbb0', '#eac0a2', '#e2b595'];

  const skinPalette = darkNations.includes(nationality)
    ? darkSkins
    : tanNations.includes(nationality)
      ? tanSkins
      : asianNations.includes(nationality)
        ? asianSkins
        : lightSkins;

  const hairColors =
    darkNations.includes(nationality) || asianNations.includes(nationality)
      ? ['#141414', '#221c18']
      : ['#1f1a17', '#4a3525', '#8c6239', '#c9a66b', '#6d3b27'];

  return {
    skinTone: skinPalette[h % skinPalette.length],
    hairColor: hairColors[(h >> 3) % hairColors.length],
    hairStyle: (h >> 6) % 7,
    beardStyle: (h >> 9) % 4,
    eyeShape: (h >> 12) % 3
  };
}

// --- Calendar Date Utilities (YYYY-MM-DD) ---

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function daysBetween(startIso: string, endIso: string): number {
  const [y1, m1, d1] = startIso.split('-').map(Number);
  const [y2, m2, d2] = endIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function getWeekdayIndex(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getWeekdayLabel(isoDate: string): string {
  const zhNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const enNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const idx = getWeekdayIndex(isoDate);
  return t(zhNames[idx], enNames[idx]);
}

export function formatChineseDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const enMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return t(`${y}年${m}月${d}日`, `${enMonths[Math.max(0, Math.min(11, m - 1))]} ${d}, ${y}`);
}
