import type {
  LegacySquadStatus,
  Player,
  PlayingTimeEntry,
  SquadStatus,
  SquadStatusSource
} from '../types/game';

/**
 * Squad status (agreed playing time) system — FM/FC style 7 tiers:
 * 明星球员 / 重要球员 / 常规首发 / 轮换 / 替补 / 突破新星 / 青训.
 *
 * A player's status is decided by, in order of authority:
 *   1. contract / transfer-negotiation promise (squadStatusPromise)
 *   2. manual adjustment by the manager (squadStatusSource === 'manual')
 *   3. derivation from CA relative to the squad, age and PA headroom
 *
 * Playing-time satisfaction is NOT "did he play last match". Each matchday is
 * logged as start / sub / bench (unused) / out (not in squad) and weighted per
 * status, producing an involvement share over a rolling window. Only when the
 * share stays below the status floor does discontent accumulate — at a speed,
 * complaint threshold and transfer-desire threshold that also depend on status.
 * A backup who gets occasional substitute appearances (and bench spots) is
 * satisfied; a star who is benched for weeks is not. A breakthrough prospect
 * counts substitute appearances at full weight (growth minutes, not starts).
 *
 * This module is pure state mutation on Player objects; callers turn the
 * returned events into news via the existing addNews mechanism.
 */

export const SQUAD_STATUSES: SquadStatus[] = [
  '明星球员',
  '重要球员',
  '常规首发',
  '轮换',
  '替补',
  '突破新星',
  '青训'
];

export const SQUAD_STATUS_RANK: Record<SquadStatus, number> = {
  明星球员: 6,
  重要球员: 5,
  常规首发: 4,
  轮换: 3,
  替补: 2,
  突破新星: 1,
  青训: 0
};

export const SQUAD_STATUS_EN: Record<SquadStatus, string> = {
  明星球员: 'Star Player',
  重要球员: 'Important Player',
  常规首发: 'Regular Starter',
  轮换: 'Squad Rotation',
  替补: 'Backup',
  突破新星: 'Breakthrough Prospect',
  青训: 'Youth Prospect'
};

const LEGACY_STATUSES: LegacySquadStatus[] = ['核心主力', '重要轮换', '替补球员', '未来新星'];

export function isSquadStatus(value: unknown): value is SquadStatus {
  return typeof value === 'string' && (SQUAD_STATUSES as string[]).includes(value);
}

export function isLegacySquadStatus(value: unknown): value is LegacySquadStatus {
  return typeof value === 'string' && (LEGACY_STATUSES as string[]).includes(value);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function squadTierOf(p: Player): 'first' | 'u21' | 'u18' {
  if (p.squadTier) return p.squadTier;
  if (!p.isYouth) return 'first';
  return p.age >= 19 ? 'u21' : 'u18';
}

function isYoungProspect(p: Player): boolean {
  return p.age <= 21 && p.pa - p.ca >= 16 && p.pa >= 125;
}

/**
 * Derive the status a player *should* hold at a club, from CA relative to the
 * first-team squad (rank + gap to median), age and PA headroom. `squad` is the
 * club's players (any tier); omit for a free agent (absolute CA thresholds).
 */
export function deriveSquadStatus(player: Player, squad?: Player[]): SquadStatus {
  const tier = squadTierOf(player);
  if (tier !== 'first' || player.isYouth) {
    // Exceptional U21s on the verge of the first team are breakthrough prospects.
    if (tier === 'u21' && player.age <= 21 && player.pa >= 140 && player.pa - player.ca >= 18) {
      return '突破新星';
    }
    return '青训';
  }

  const seniors = (squad ?? []).filter(
    (p) => p.id !== player.id && squadTierOf(p) === 'first' && !p.isYouth
  );
  let status: SquadStatus;
  if (seniors.length >= 8) {
    const cas = [...seniors.map((p) => p.ca), player.ca].sort((a, b) => b - a);
    const rankIdx = cas.indexOf(player.ca); // 0 = best CA in squad
    const median = cas[Math.floor(cas.length / 2)];
    const aboveMedian = player.ca - median;
    if ((rankIdx === 0 && aboveMedian >= 10) || (rankIdx <= 2 && aboveMedian >= 16)) {
      status = '明星球员';
    } else if ((rankIdx <= 4 && aboveMedian >= 6) || (rankIdx <= 6 && aboveMedian >= 10)) {
      status = '重要球员';
    } else if (rankIdx <= 10 && aboveMedian >= -2) {
      status = '常规首发';
    } else if (rankIdx <= 16 && aboveMedian >= -12) {
      status = '轮换';
    } else {
      status = '替补';
    }
    // Fringe youngsters with real headroom are breakthrough prospects, not backups:
    // their expectation is growth minutes (sub appearances count fully).
    if (isYoungProspect(player) && SQUAD_STATUS_RANK[status] <= SQUAD_STATUS_RANK['轮换']) {
      status = '突破新星';
    }
  } else {
    // No squad context (free agent / tiny squad): absolute CA bands.
    if (player.ca >= 165) status = '明星球员';
    else if (player.ca >= 152) status = '重要球员';
    else if (player.ca >= 140) status = '常规首发';
    else if (player.ca >= 128) status = '轮换';
    else if (isYoungProspect(player)) status = '突破新星';
    else status = '替补';
  }

  // Age caps: veterans keep respect, but a 36-year-old is no longer promised
  // star minutes unless he is still literally one of the best at the club.
  if (player.age >= 36 && SQUAD_STATUS_RANK[status] > SQUAD_STATUS_RANK['轮换']) {
    status = '轮换';
  } else if (player.age >= 34 && status === '明星球员') {
    status = '重要球员';
  }
  return status;
}

/** Map a pre-v3 4-tier status onto the 7-tier scale, refined by relative CA. */
export function normalizeLegacySquadStatus(
  legacy: LegacySquadStatus,
  player: Player,
  squad?: Player[]
): SquadStatus {
  const derived = deriveSquadStatus(player, squad);
  switch (legacy) {
    case '核心主力':
      return SQUAD_STATUS_RANK[derived] >= SQUAD_STATUS_RANK['常规首发'] ? derived : '重要球员';
    case '重要轮换':
      return SQUAD_STATUS_RANK[derived] >= SQUAD_STATUS_RANK['轮换'] &&
        SQUAD_STATUS_RANK[derived] <= SQUAD_STATUS_RANK['重要球员']
        ? derived
        : '轮换';
    case '替补球员':
      return derived === '突破新星' ? derived : '替补';
    case '未来新星':
      return squadTierOf(player) === 'first' && !player.isYouth && player.age <= 23
        ? '突破新星'
        : '青训';
  }
}

/**
 * Bring one player onto the 7-tier scale (old-save migration) and initialise
 * the optional playing-time fields. Valid current statuses are kept as-is, so
 * manual/contract choices survive reloads.
 */
export function normalizePlayerSquadStatus(player: Player, squad?: Player[]): void {
  const raw: unknown = player.squadStatus;
  if (!isSquadStatus(raw)) {
    player.squadStatus = isLegacySquadStatus(raw)
      ? normalizeLegacySquadStatus(raw, player, squad)
      : deriveSquadStatus(player, squad);
    player.squadStatusSource ??= 'derived';
  }
  if (player.squadStatusPromise && !isSquadStatus(player.squadStatusPromise.status)) {
    const legacy = player.squadStatusPromise.status as unknown;
    player.squadStatusPromise.status = isLegacySquadStatus(legacy)
      ? normalizeLegacySquadStatus(legacy, player, squad)
      : player.squadStatus;
  }
  player.playingTimeLog ??= [];
  player.playingTimeDiscontent ??= 0;
}

/** Assign derived statuses to a whole club squad (world generation). */
export function assignDerivedSquadStatuses(squad: Player[]): void {
  for (const p of squad) {
    p.squadStatus = deriveSquadStatus(p, squad);
    p.squadStatusSource = 'derived';
    p.playingTimeLog ??= [];
    p.playingTimeDiscontent ??= 0;
  }
}

// ---------------------------------------------------------------------------
// Playing-time expectations per status
// ---------------------------------------------------------------------------

export interface SquadStatusExpectation {
  /** Involvement share the player expects over the rolling window. */
  targetShare: number;
  /** Below this share discontent accumulates. */
  floorShare: number;
  /** Matchdays needed before any judgement (star benched once = fine). */
  minSample: number;
  /** Rolling window length in matchdays. */
  window: number;
  /** Discontent points per week at a 1.0 share deficit (scaled by deficit). */
  accumulationRate: number;
  /** Discontent at which he formally complains (severity 1). */
  complaintThreshold: number;
  /** Discontent at which he wants out (severity 3, transfer request). */
  transferThreshold: number;
  /** Involvement weight of each matchday kind for this status. */
  weights: Record<PlayingTimeEntry['kind'], number>;
}

export const SQUAD_STATUS_EXPECTATIONS: Record<SquadStatus, SquadStatusExpectation> = {
  明星球员: {
    targetShare: 0.85, floorShare: 0.62, minSample: 6, window: 12,
    accumulationRate: 55, complaintThreshold: 45, transferThreshold: 78,
    weights: { start: 1, sub: 0.45, bench: 0.05, out: 0 }
  },
  重要球员: {
    targetShare: 0.72, floorShare: 0.48, minSample: 6, window: 12,
    accumulationRate: 48, complaintThreshold: 48, transferThreshold: 80,
    weights: { start: 1, sub: 0.5, bench: 0.08, out: 0 }
  },
  常规首发: {
    targetShare: 0.6, floorShare: 0.38, minSample: 6, window: 12,
    accumulationRate: 42, complaintThreshold: 50, transferThreshold: 82,
    weights: { start: 1, sub: 0.55, bench: 0.1, out: 0 }
  },
  轮换: {
    targetShare: 0.38, floorShare: 0.2, minSample: 8, window: 14,
    accumulationRate: 34, complaintThreshold: 52, transferThreshold: 84,
    weights: { start: 1, sub: 0.7, bench: 0.25, out: 0 }
  },
  替补: {
    // Occasional sub appearances / bench spots satisfy a backup; only being
    // frozen out of the matchday squad for most of a season moves the needle.
    targetShare: 0.18, floorShare: 0.06, minSample: 10, window: 16,
    accumulationRate: 26, complaintThreshold: 55, transferThreshold: 86,
    weights: { start: 1, sub: 0.85, bench: 0.4, out: 0 }
  },
  突破新星: {
    // Growth minutes: substitute appearances count at full weight.
    targetShare: 0.25, floorShare: 0.12, minSample: 8, window: 14,
    accumulationRate: 38, complaintThreshold: 50, transferThreshold: 82,
    weights: { start: 1, sub: 1, bench: 0.3, out: 0 }
  },
  青训: {
    // Youth prospects play youth football; first-team minutes are a bonus.
    targetShare: 0.05, floorShare: 0, minSample: 12, window: 16,
    accumulationRate: 0, complaintThreshold: 101, transferThreshold: 101,
    weights: { start: 1, sub: 1, bench: 0.5, out: 0 }
  }
};

export function entryWeight(status: SquadStatus, entry: PlayingTimeEntry): number {
  const base = SQUAD_STATUS_EXPECTATIONS[status].weights[entry.kind];
  if (entry.kind === 'sub') {
    // A 5-minute cameo is worth less than a half-hour, but never nothing —
    // least of all for a breakthrough prospect collecting growth minutes.
    return base * clamp(0.65 + entry.minutes / 60, 0.7, 1.1);
  }
  if (entry.kind === 'start' && entry.minutes > 0 && entry.minutes < 45) {
    return base * 0.8;
  }
  return base;
}

export interface PlayingTimeSummary {
  matches: number;
  starts: number;
  subApps: number;
  benchUnused: number;
  notInSquad: number;
  /** Weighted involvement share 0..1 over the status window. */
  share: number;
  startShare: number;
  appearanceShare: number;
}

export function summarizePlayingTime(player: Player): PlayingTimeSummary {
  const exp = SQUAD_STATUS_EXPECTATIONS[player.squadStatus];
  const log = (player.playingTimeLog ?? []).slice(-exp.window);
  const count = (kind: PlayingTimeEntry['kind']) => log.filter((e) => e.kind === kind).length;
  const starts = count('start');
  const subApps = count('sub');
  const weighted = log.reduce((s, e) => s + entryWeight(player.squadStatus, e), 0);
  return {
    matches: log.length,
    starts,
    subApps,
    benchUnused: count('bench'),
    notInSquad: count('out'),
    share: log.length ? weighted / log.length : 0,
    startShare: log.length ? starts / log.length : 0,
    appearanceShare: log.length ? (starts + subApps) / log.length : 0
  };
}

export function recordPlayingTime(player: Player, entry: PlayingTimeEntry): void {
  player.playingTimeLog = [...(player.playingTimeLog ?? []), entry].slice(-40);
}

function personalityFactor(player: Player): number {
  const pers = player.personality;
  if (!pers) return 1;
  const f =
    0.78 +
    pers.ambition / 45 -
    Math.max(0, pers.professionalism - 10) * 0.015 -
    Math.max(0, pers.loyalty - 10) * 0.01;
  return clamp(f, 0.6, 1.4);
}

export function transferDesireFor(status: SquadStatus, discontent: number): number {
  const exp = SQUAD_STATUS_EXPECTATIONS[status];
  if (discontent < exp.complaintThreshold) return 0;
  return Math.round(
    clamp(((discontent - exp.complaintThreshold) / Math.max(1, 100 - exp.complaintThreshold)) * 100, 0, 100)
  );
}

export interface PlayingTimeEvent {
  type: 'complaint' | 'escalation' | 'transfer_request' | 'resolved';
  severity: number;
  share: number;
  floorShare: number;
  discontent: number;
  transferDesire: number;
  summary: PlayingTimeSummary;
}

/**
 * Weekly playing-time evaluation for one player. Mutates discontent, morale
 * and unhappiness; returns an event when the caller should surface news
 * (first complaint, escalation, transfer request, or resolution).
 * Youth-tier players and the injured are not judged on first-team minutes.
 */
export function evaluatePlayingTime(player: Player, currentDate: string): PlayingTimeEvent | null {
  if (squadTierOf(player) !== 'first' || player.isYouth) return null;
  if (player.injuryDays > 0 || player.suspendedMatches > 0) return null;

  const exp = SQUAD_STATUS_EXPECTATIONS[player.squadStatus];
  const summary = summarizePlayingTime(player);
  if (summary.matches < exp.minSample) return null;

  let discontent = clamp(player.playingTimeDiscontent ?? 0, 0, 100);

  // An explicit minutes promise (1-on-1 talk) tightens the expectation.
  let promiseBroken = false;
  if (player.playingTimePromise) {
    if (player.playingTimePromise.expiresDate < currentDate) {
      player.playingTimePromise = undefined;
    } else {
      const mins = (player.recentMatchMinutes ?? []).slice(-8);
      const avg = mins.length ? mins.reduce((a, b) => a + b, 0) / mins.length : 0;
      promiseBroken = mins.length >= 4 && avg < player.playingTimePromise.targetMinutesLast8;
      if (!promiseBroken && summary.share >= exp.floorShare) {
        player.playingTimePromise = undefined; // promise kept
      }
    }
  }

  const deficit = exp.floorShare - summary.share;
  if (deficit > 0 || promiseBroken) {
    let gain = Math.max(0, deficit) * exp.accumulationRate * personalityFactor(player);
    // A status promised in contract/negotiation bites harder when unmet.
    if (
      player.squadStatusPromise &&
      SQUAD_STATUS_RANK[player.squadStatusPromise.status] >= SQUAD_STATUS_RANK[player.squadStatus]
    ) {
      gain *= 1.35;
    }
    if (promiseBroken) gain = Math.max(gain, 6) * 1.5;
    discontent = clamp(discontent + gain, 0, 100);
    const moraleHit = gain >= 8 ? 3 : gain >= 4 ? 2 : gain >= 1.5 ? 1 : 0;
    if (moraleHit) player.morale = clamp(player.morale - moraleHit, 15, 100);
  } else {
    const decay = summary.share >= exp.targetShare ? 14 : 8;
    if (discontent > 0) {
      discontent = clamp(discontent - decay, 0, 100);
      player.morale = clamp(player.morale + 1, 15, 100);
    }
  }
  player.playingTimeDiscontent = Math.round(discontent * 10) / 10;

  const severity =
    discontent >= exp.transferThreshold ? 3 : discontent >= exp.complaintThreshold + 22 ? 2 : discontent >= exp.complaintThreshold ? 1 : 0;
  const desire = transferDesireFor(player.squadStatus, discontent);
  const existing = player.unhappiness;
  const ours = existing && (existing.kind === 'playing_time' || existing.kind === undefined);

  if (severity === 0) {
    if (ours && discontent < 15) {
      if (existing.transferRequested) player.transferListed = false;
      player.unhappiness = undefined;
      player.playingTimePromise = undefined;
      player.morale = clamp(player.morale + 5, 15, 100);
      return {
        type: 'resolved', severity: 0, share: summary.share, floorShare: exp.floorShare,
        discontent, transferDesire: 0, summary
      };
    }
    if (ours) {
      existing.discontent = Math.round(discontent);
      existing.transferDesire = desire;
    }
    return null;
  }

  const prevSeverity = ours ? existing.severity : 0;
  const transferRequested = severity >= 3 || (ours ? Boolean(existing.transferRequested) : false);
  player.unhappiness = {
    reason: existing && ours ? existing.reason : '',
    sinceDate: existing && ours ? existing.sinceDate : currentDate,
    severity,
    kind: 'playing_time',
    discontent: Math.round(discontent),
    transferDesire: desire,
    transferRequested
  };
  if (severity >= 3) player.transferListed = true;

  if (severity > prevSeverity) {
    player.morale = clamp(player.morale - (severity >= 3 ? 6 : 4), 15, 100);
    return {
      type: severity >= 3 ? 'transfer_request' : prevSeverity === 0 ? 'complaint' : 'escalation',
      severity, share: summary.share, floorShare: exp.floorShare,
      discontent, transferDesire: desire, summary
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Changing a player's status (manual / contract / negotiation)
// ---------------------------------------------------------------------------

export interface SquadStatusChangeReaction {
  previous: SquadStatus;
  next: SquadStatus;
  rankDelta: number;
  moraleDelta: number;
  /** pleased = upgrade, concern = quiet downgrade, agent_call = formal protest */
  agentReaction: 'none' | 'pleased' | 'concern' | 'agent_call';
  breaksPromise: boolean;
  belowDerived: boolean;
}

export function applySquadStatusChange(
  player: Player,
  next: SquadStatus,
  opts: {
    date: string;
    source: SquadStatusSource;
    squad?: Player[];
    /** contract/negotiation changes are cushioned by wages/signing-on terms */
    context?: 'manual' | 'contract' | 'negotiation';
  }
): SquadStatusChangeReaction {
  const previous = player.squadStatus;
  const rankDelta = SQUAD_STATUS_RANK[next] - SQUAD_STATUS_RANK[previous];
  const derived = deriveSquadStatus(player, opts.squad);
  const belowDerived = SQUAD_STATUS_RANK[next] < SQUAD_STATUS_RANK[derived];
  const breaksPromise = Boolean(
    player.squadStatusPromise &&
      SQUAD_STATUS_RANK[next] < SQUAD_STATUS_RANK[player.squadStatusPromise.status]
  );

  let moraleDelta = 0;
  let agentReaction: SquadStatusChangeReaction['agentReaction'] = 'none';
  if (rankDelta > 0) {
    moraleDelta = Math.min(9, 3 + rankDelta * 2);
    agentReaction = 'pleased';
  } else if (rankDelta < 0) {
    moraleDelta = -(4 + Math.abs(rankDelta) * 3);
    if (belowDerived) moraleDelta -= (SQUAD_STATUS_RANK[derived] - SQUAD_STATUS_RANK[next]) * 2;
    if (breaksPromise) moraleDelta -= 6;
    const ambition = player.personality?.ambition ?? 12;
    moraleDelta = Math.round(moraleDelta * clamp(0.8 + ambition / 50, 0.85, 1.25));
    agentReaction =
      rankDelta <= -2 || breaksPromise || previous === '明星球员' || previous === '重要球员'
        ? 'agent_call'
        : 'concern';
  }
  if (opts.context === 'contract' || opts.context === 'negotiation') {
    moraleDelta = Math.round(moraleDelta * 0.5);
    if (agentReaction === 'agent_call' && !breaksPromise) agentReaction = 'concern';
  }

  player.squadStatus = next;
  player.squadStatusSource = opts.source;
  player.squadStatusChangedDate = opts.date;
  player.morale = clamp(player.morale + moraleDelta, 15, 100);

  if (opts.context === 'contract' || opts.context === 'negotiation') {
    player.squadStatusPromise = {
      status: next,
      source: opts.context,
      sinceDate: opts.date
    };
    // Fresh start at the (re)negotiated status: old minutes no longer judge him.
    player.playingTimeLog = [];
    player.playingTimeDiscontent = 0;
    if (player.unhappiness?.kind === 'squad_status') player.unhappiness = undefined;
  } else {
    // Manual change: keep only the last few matchdays as the new baseline so
    // an upgrade is not instantly judged on minutes earned under the old role,
    // and a downgrade immediately lowers the expectation he is judged against.
    player.playingTimeLog = (player.playingTimeLog ?? []).slice(-3);
    if (rankDelta < 0) {
      player.playingTimeDiscontent = Math.round((player.playingTimeDiscontent ?? 0) * 0.5);
    }
    if (!breaksPromise && player.squadStatusPromise && rankDelta > 0) {
      player.squadStatusPromise = undefined; // superseded by the higher role
    }
    if (agentReaction === 'agent_call' && !player.unhappiness) {
      player.unhappiness = {
        reason: '',
        sinceDate: opts.date,
        severity: rankDelta <= -3 || breaksPromise ? 2 : 1,
        kind: 'squad_status',
        discontent: Math.round(player.playingTimeDiscontent ?? 0),
        transferDesire: breaksPromise ? 35 : 20
      };
    }
    if (rankDelta > 0 && player.unhappiness?.kind === 'squad_status') {
      player.unhappiness = undefined;
    }
  }

  return { previous, next, rankDelta, moraleDelta, agentReaction, breaksPromise, belowDerived };
}

/**
 * Wage multiplier an agent demands for an offered status vs the status the
 * player's ability would command in the buying squad. Offering a star a
 * backup role costs real money; offering above his level buys a discount.
 */
export function squadStatusWageMultiplier(offered: SquadStatus, expected: SquadStatus): number {
  const diff = SQUAD_STATUS_RANK[expected] - SQUAD_STATUS_RANK[offered];
  if (diff > 0) return Math.min(1.3, 1 + diff * 0.07);
  if (diff < 0) return Math.max(0.9, 1 + diff * 0.03);
  return 1;
}

/**
 * 1-on-1 talk: propose a new squad role. Upgrades are always accepted.
 * Downgrades are a negotiation — acceptance depends on the size of the drop,
 * how far below his ability-derived level it lands, whether it breaks a
 * contract promise, and personality (ambition resists, professionalism and
 * loyalty soften). A refusal keeps the current role; the caller applies the
 * morale/agent fallout. `roll` is injectable for deterministic tests.
 */
export interface SquadStatusTalkResult {
  accepted: boolean;
  /** 0..1 acceptance probability the roll was judged against. */
  acceptanceChance: number;
  rankDelta: number;
  breaksPromise: boolean;
  belowDerived: boolean;
}

export function proposeSquadStatusTalk(
  player: Player,
  next: SquadStatus,
  opts: { squad?: Player[]; roll?: number }
): SquadStatusTalkResult {
  const rankDelta = SQUAD_STATUS_RANK[next] - SQUAD_STATUS_RANK[player.squadStatus];
  const derived = deriveSquadStatus(player, opts.squad);
  const belowDerived = SQUAD_STATUS_RANK[next] < SQUAD_STATUS_RANK[derived];
  const breaksPromise = Boolean(
    player.squadStatusPromise &&
      SQUAD_STATUS_RANK[next] < SQUAD_STATUS_RANK[player.squadStatusPromise.status]
  );
  if (rankDelta >= 0) {
    return { accepted: true, acceptanceChance: 1, rankDelta, breaksPromise, belowDerived };
  }
  const pers = player.personality;
  let chance = 0.72 + rankDelta * 0.22; // -1 tier: .50, -2: .28, -3: .06
  if (belowDerived) chance -= (SQUAD_STATUS_RANK[derived] - SQUAD_STATUS_RANK[next]) * 0.12;
  if (breaksPromise) chance -= 0.3;
  if (player.age >= 33) chance += 0.15; // veterans accept a reduced role sooner
  if (pers) {
    chance -= Math.max(0, pers.ambition - 12) * 0.02;
    chance += Math.max(0, pers.professionalism - 12) * 0.015;
    chance += Math.max(0, pers.loyalty - 12) * 0.015;
  }
  chance += clamp((player.morale - 60) / 400, -0.08, 0.08);
  chance = clamp(chance, 0.03, 0.92);
  const roll = opts.roll ?? Math.random();
  return { accepted: roll < chance, acceptanceChance: chance, rankDelta, breaksPromise, belowDerived };
}
