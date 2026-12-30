/**
 * v3.5 — Manager reputation & board politics.
 *
 * Single source of truth for job security: the three board factions
 * (chair / sporting director / finance) each hold a support value and an
 * agenda. `Club.boardConfidence` is ONLY a cached weighted aggregate of the
 * factions — every read through this module first reconciles any legacy
 * direct write to `boardConfidence` (results, press, tickets…) back into the
 * factions, so the two can never drift into contradictory tracks.
 *
 * Reputation tags are derived from real behaviour signals already in the
 * save (youth minutes, net transfer spend in the global ledger, cup results,
 * squad morale/unhappiness, league position vs expectation). Nothing here
 * depends on a dressing-room relationship graph; old-boy followers use
 * minutes played under the manager, squad status, morale and personality.
 */
import type {
  BoardFactionId,
  BoardPoliticsState,
  Club,
  GameState,
  ManagerReputationTagId,
  Player
} from '../types/game';
import { displayClubName, displayPlayerName, t } from '../i18n';
import { clamp, daysBetween, formatMoney, uid } from './utils';
import { pushTemplatedNews, recordWorldEvent } from './worldMemory';
import { SQUAD_STATUS_RANK } from './squadStatusEngine';
import { moraleLabel } from './qualitativeLabels';

export const BOARD_FACTION_WEIGHTS: Record<BoardFactionId, number> = {
  chair: 0.4,
  sporting_director: 0.35,
  finance: 0.25
};

export const BOARD_FACTION_LABELS: Record<BoardFactionId, { zh: string; en: string }> = {
  chair: { zh: '主席派', en: 'Chairman' },
  sporting_director: { zh: '体育总监', en: 'Sporting Director' },
  finance: { zh: '财务派', en: 'Finance Director' }
};

export const REPUTATION_TAG_LABELS: Record<
  ManagerReputationTagId,
  { zh: string; en: string; blurbZh: string; blurbEn: string }
> = {
  youth_developer: {
    zh: '青训伯乐',
    en: 'Youth Developer',
    blurbZh: '敢给年轻人真金白银的出场时间，梯队小将成批冒头。',
    blurbEn: 'Trusts academy players with real minutes; youngsters keep breaking through.'
  },
  dressing_room: {
    zh: '更衣室管理者',
    en: 'Dressing-Room Manager',
    blurbZh: '更衣室服气，核心球员愿意为他卖命，内耗极少。',
    blurbEn: 'Commands the dressing room; senior players run through walls for him.'
  },
  tactician: {
    zh: '战术家',
    en: 'Tactician',
    blurbZh: '以排兵布阵见长，球队战绩长期高于纸面实力。',
    blurbEn: 'Wins the tactical battle; results consistently beat the squad on paper.'
  },
  big_spender: {
    zh: '烧钱者',
    en: 'Big Spender',
    blurbZh: '转会市场出手阔绰，净投入居高不下，财务部门提心吊胆。',
    blurbEn: 'Spends heavily in the market; net outlay keeps the finance team nervous.'
  },
  cup_specialist: {
    zh: '杯赛专家',
    en: 'Cup Specialist',
    blurbZh: '淘汰赛里格外难缠，单场定胜负的本事有口皆碑。',
    blurbEn: 'A nightmare in knockout football; one-off ties are his speciality.'
  },
  survival_expert: {
    zh: '保级专家',
    en: 'Survival Expert',
    blurbZh: '带弱队抢分有一手，保级战里从不手软。',
    blurbEn: 'Knows how to drag a struggling side over the survival line.'
  }
};

export interface ReputationTag {
  id: ManagerReputationTagId;
  /** Internal 0..100 strength; UI presents it only qualitatively. */
  strength: number;
  tier: 'emerging' | 'established' | 'defining';
  evidenceZh: string;
  evidenceEn: string;
}

const tierOf = (strength: number): ReputationTag['tier'] =>
  strength >= 75 ? 'defining' : strength >= 55 ? 'established' : 'emerging';

export function reputationTierLabel(tier: ReputationTag['tier']): { zh: string; en: string } {
  return tier === 'defining'
    ? { zh: '招牌标签', en: 'Defining trait' }
    : tier === 'established'
      ? { zh: '业内公认', en: 'Widely recognised' }
      : { zh: '初露端倪', en: 'Emerging' };
}

// ---------------------------------------------------------------------------
// Board factions: init / reconcile / aggregate (single truth source)
// ---------------------------------------------------------------------------

function defaultAgenda(club: Club): BoardPoliticsState['factions'] {
  const giant = club.reputation >= 85;
  const cashTight = club.balance < 20_000_000;
  return {
    chair: {
      support: 0,
      agenda: giant
        ? { results: 0.45, youth: 0.1, finance: 0.1, star: 0.35 }
        : { results: 0.5, youth: 0.2, finance: 0.1, star: 0.2 }
    },
    sporting_director: {
      support: 0,
      agenda: { results: 0.3, youth: 0.4, finance: 0.1, star: 0.2 }
    },
    finance: {
      support: 0,
      agenda: cashTight
        ? { results: 0.15, youth: 0.15, finance: 0.6, star: 0.1 }
        : { results: 0.2, youth: 0.1, finance: 0.55, star: 0.15 }
    }
  };
}

export function weightedBoardConfidence(politics: BoardPoliticsState): number {
  const sum = (Object.keys(BOARD_FACTION_WEIGHTS) as BoardFactionId[]).reduce(
    (s, id) => s + politics.factions[id].support * BOARD_FACTION_WEIGHTS[id],
    0
  );
  return Math.round(clamp(sum, 0, 100));
}

function syncAggregate(club: Club): void {
  const politics = club.boardPolitics!;
  club.boardConfidence = weightedBoardConfidence(politics);
  politics.lastSyncedConfidence = club.boardConfidence;
}

/**
 * Ensure faction state exists (old-save backfill from boardConfidence) and
 * reconcile any legacy direct write to boardConfidence into the factions.
 * Results-driven writes move chair/SD most, finance least — normalised so
 * the weighted aggregate moves by exactly the external delta.
 */
export function ensureBoardPolitics(state: GameState, clubId = state.userClubId): BoardPoliticsState {
  const club = state.clubs[clubId];
  if (!club.boardPolitics) {
    const base = clamp(club.boardConfidence ?? 75, 5, 100);
    const factions = defaultAgenda(club);
    // Deterministic spread whose weighted sum is exactly `base`:
    // chair +5, SD 0, finance -8  ->  .4*5 + .25*(-8) = 0.
    factions.chair.support = clamp(base + 5, 0, 100);
    factions.sporting_director.support = base;
    factions.finance.support = clamp(base - 8, 0, 100);
    club.boardPolitics = { factions, lastSyncedConfidence: base, pendingSaleDemand: null, log: [] };
    // Clamping at the edges can shift the aggregate; chair absorbs the residue.
    const drift = base - weightedBoardConfidence(club.boardPolitics);
    if (drift !== 0) {
      factions.chair.support = clamp(factions.chair.support + drift / BOARD_FACTION_WEIGHTS.chair, 0, 100);
    }
    syncAggregate(club);
    return club.boardPolitics;
  }
  const politics = club.boardPolitics;
  const externalDelta = club.boardConfidence - politics.lastSyncedConfidence;
  if (externalDelta !== 0) {
    const factors: Record<BoardFactionId, number> = {
      chair: 1.15,
      sporting_director: 1.05,
      finance: 0.7
    };
    const norm = (Object.keys(factors) as BoardFactionId[]).reduce(
      (s, id) => s + factors[id] * BOARD_FACTION_WEIGHTS[id],
      0
    );
    for (const id of Object.keys(factors) as BoardFactionId[]) {
      politics.factions[id].support = clamp(
        politics.factions[id].support + (externalDelta * factors[id]) / norm,
        0,
        100
      );
    }
    syncAggregate(club);
  }
  return politics;
}

/** Pure view for rendering: never mutates, derives factions if absent. */
export function boardFactionView(
  state: GameState,
  clubId = state.userClubId
): { id: BoardFactionId; support: number; agenda: BoardPoliticsState['factions'][BoardFactionId]['agenda']; stanceZh: string; stanceEn: string }[] {
  const club = state.clubs[clubId];
  const politics =
    club.boardPolitics ??
    (() => {
      const base = clamp(club.boardConfidence ?? 75, 5, 100);
      const factions = defaultAgenda(club);
      factions.chair.support = clamp(base + 5, 0, 100);
      factions.sporting_director.support = base;
      factions.finance.support = clamp(base - 8, 0, 100);
      return { factions, lastSyncedConfidence: base } as BoardPoliticsState;
    })();
  // If legacy code moved boardConfidence since last sync, show the reconciled
  // picture (same maths as ensureBoardPolitics, without writing).
  const externalDelta = club.boardConfidence - politics.lastSyncedConfidence;
  return (Object.keys(BOARD_FACTION_WEIGHTS) as BoardFactionId[]).map((id) => {
    const factors: Record<BoardFactionId, number> = { chair: 1.15, sporting_director: 1.05, finance: 0.7 };
    const norm = 1.15 * 0.4 + 1.05 * 0.35 + 0.7 * 0.25;
    const support = clamp(
      politics.factions[id].support + (externalDelta * factors[id]) / norm,
      0,
      100
    );
    const stance =
      support >= 75
        ? { zh: '坚定支持', en: 'Firmly behind you' }
        : support >= 58
          ? { zh: '基本信任', en: 'Broadly supportive' }
          : support >= 42
            ? { zh: '保持观望', en: 'Watchful' }
            : support >= 28
              ? { zh: '明显不满', en: 'Clearly unhappy' }
              : { zh: '主张换帅', en: 'Wants a change' };
    return { id, support: Math.round(support), agenda: politics.factions[id].agenda, stanceZh: stance.zh, stanceEn: stance.en };
  });
}

export function agendaLabel(agenda: { results: number; youth: number; finance: number; star: number }): {
  zh: string;
  en: string;
} {
  const parts: { zh: string; en: string; w: number }[] = [
    { zh: '成绩', en: 'results', w: agenda.results },
    { zh: '青训', en: 'youth', w: agenda.youth },
    { zh: '财政', en: 'finances', w: agenda.finance },
    { zh: '明星效应', en: 'star power', w: agenda.star }
  ];
  parts.sort((a, b) => b.w - a.w);
  return {
    zh: `最看重${parts[0].zh}，其次${parts[1].zh}`,
    en: `Cares most about ${parts[0].en}, then ${parts[1].en}`
  };
}

/** Job security = faction-weighted support. Qualitative label only. */
export function jobSecurity(state: GameState): { value: number; labelZh: string; labelEn: string } {
  const club = state.clubs[state.userClubId];
  ensureBoardPolitics(state);
  const value = club.boardConfidence;
  const label =
    value >= 75
      ? { zh: '帅位稳固', en: 'Secure' }
      : value >= 58
        ? { zh: '基本稳固', en: 'Fairly secure' }
        : value >= 42
          ? { zh: '需要成绩证明', en: 'Needs results' }
          : value >= 28
            ? { zh: '岌岌可危', en: 'Under serious threat' }
            : { zh: '下课倒计时', en: 'On the brink' };
  return { value, labelZh: label.zh, labelEn: label.en };
}

function logPolitics(state: GameState, club: Club, zh: string, en: string): void {
  const politics = club.boardPolitics!;
  politics.log = [{ date: state.currentDate, zh, en }, ...(politics.log ?? [])].slice(0, 12);
}

/** The only sanctioned way politics moves support: per-faction deltas. */
export function applyFactionDeltas(
  state: GameState,
  deltas: Partial<Record<BoardFactionId, number>>,
  reasonZh: string,
  reasonEn: string
): void {
  const club = state.clubs[state.userClubId];
  const politics = ensureBoardPolitics(state);
  for (const id of Object.keys(deltas) as BoardFactionId[]) {
    politics.factions[id].support = clamp(politics.factions[id].support + (deltas[id] ?? 0), 0, 100);
  }
  syncAggregate(club);
  logPolitics(state, club, reasonZh, reasonEn);
}

/** Reset factions for a fresh appointment (aggregate starts at 75). */
export function resetBoardPoliticsForAppointment(state: GameState, clubId: string): void {
  const club = state.clubs[clubId];
  club.boardConfidence = 75;
  club.boardPolitics = undefined;
  ensureBoardPolitics(state, clubId);
}

// ---------------------------------------------------------------------------
// Reputation tags derived from real behaviour
// ---------------------------------------------------------------------------

function userSquad(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => p.clubId === state.userClubId);
}

export function deriveReputationTags(state: GameState): ReputationTag[] {
  const club = state.clubs[state.userClubId];
  const m = state.manager;
  const squad = userSquad(state);
  const tags: ReputationTag[] = [];

  // 青训伯乐 — youth minutes share + how many youngsters get real minutes.
  const firstTeam = squad.filter((p) => p.squadTier !== 'u18');
  const totalMinutes = firstTeam.reduce((s, p) => s + (p.seasonStats?.minutesPlayed ?? 0), 0);
  const youth = firstTeam.filter((p) => p.age <= 21 || (p.isYouth && p.age <= 23));
  const youthMinutes = youth.reduce((s, p) => s + (p.seasonStats?.minutesPlayed ?? 0), 0);
  const youthRegulars = youth.filter(
    (p) => (p.seasonStats?.minutesPlayed ?? 0) >= 600 && p.squadTier !== 'u21'
  ).length;
  const youthShare = totalMinutes > 0 ? youthMinutes / totalMinutes : 0;
  if (totalMinutes >= 3000 && (youthShare >= 0.16 || youthRegulars >= 3)) {
    const strength = clamp(40 + youthShare * 160 + youthRegulars * 5, 0, 100);
    const topYouth = [...youth].sort(
      (a, b) => (b.seasonStats?.minutesPlayed ?? 0) - (a.seasonStats?.minutesPlayed ?? 0)
    )[0];
    tags.push({
      id: 'youth_developer',
      strength,
      tier: tierOf(strength),
      evidenceZh: `本季 ${youthRegulars} 名年轻球员出场时间达到轮换水平，占全队出场时间约 ${Math.round(youthShare * 100)}%${topYouth ? `；其中 ${topYouth.name}（${topYouth.age} 岁）已出场 ${topYouth.seasonStats.appearances} 次、${topYouth.seasonStats.goals} 球 ${topYouth.seasonStats.assists} 助攻，不是垃圾时间凑数` : ''}。`,
      evidenceEn: `${youthRegulars} young players have rotation-level minutes this season, about ${Math.round(youthShare * 100)}% of the team's playing time${topYouth ? `; ${displayPlayerName(topYouth, 'en')} (${topYouth.age}) leads them with ${topYouth.seasonStats.appearances} appearances, ${topYouth.seasonStats.goals} goals and ${topYouth.seasonStats.assists} assists — real minutes, not garbage time` : ''}.`
    });
  }

  // 更衣室管理者 — morale + (lack of) unhappiness among senior players.
  const seniors = squad.filter((p) => SQUAD_STATUS_RANK[p.squadStatus] >= SQUAD_STATUS_RANK['常规首发']);
  if (m.matchesManaged >= 10 && seniors.length >= 8) {
    const avgMorale = seniors.reduce((s, p) => s + p.morale, 0) / seniors.length;
    const unhappy = squad.filter((p) => (p.unhappiness?.severity ?? 0) >= 2).length;
    if (avgMorale >= 70 && unhappy <= 1) {
      const strength = clamp(35 + (avgMorale - 60) * 1.6 - unhappy * 6 + (m.attributes.manManagement - 10), 0, 100);
      tags.push({
        id: 'dressing_room',
        strength,
        tier: tierOf(strength),
        evidenceZh: `核心球员整体${moraleLabel(avgMorale)}，队内公开不满的球员只有 ${unhappy} 人；战绩起伏时更衣室没有先散，这是业内看得见的信号。`,
        evidenceEn: `Senior players are broadly ${moraleLabel(avgMorale)} with only ${unhappy} player(s) publicly unhappy; the dressing room has not fractured when results dipped, and the game notices.`
      });
    }
  }

  // 战术家 — win rate vs club standing, sustained.
  if (m.matchesManaged >= 20) {
    const winRate = m.wins / m.matchesManaged;
    const expected = clamp(0.25 + (club.reputation - 60) * 0.008, 0.25, 0.62);
    if (winRate >= expected + 0.08) {
      const strength = clamp(45 + (winRate - expected) * 220 + m.trophies * 3, 0, 100);
      tags.push({
        id: 'tactician',
        strength,
        tier: tierOf(strength),
        evidenceZh: `执教 ${m.matchesManaged} 场 ${m.wins} 胜、胜率约 ${Math.round(winRate * 100)}%，长期高于这套阵容纸面实力对应的水平${m.trophies > 0 ? `，并已拿到 ${m.trophies} 座奖杯` : ''}。`,
        evidenceEn: `${m.wins} wins from ${m.matchesManaged} matches (about ${Math.round(winRate * 100)}%), sustained above what this squad looks like on paper${m.trophies > 0 ? `, with ${m.trophies} trophy/trophies to show for it` : ''}.`
      });
    }
  }

  // 烧钱者 — net spend across the clubs he has managed (global transfer ledger).
  const managedClubIds = new Set([state.userClubId, ...m.clubHistory.map((h) => h.clubId)]);
  let spend = 0;
  let income = 0;
  for (const tr of state.globalTransfers ?? []) {
    if (managedClubIds.has(tr.toClubId)) spend += tr.fee;
    if (managedClubIds.has(tr.fromClubId)) income += tr.fee;
  }
  const netSpend = spend - income;
  if (spend >= 120_000_000 && netSpend >= 60_000_000) {
    const strength = clamp(45 + netSpend / 4_000_000, 0, 100);
    const biggest = [...(state.globalTransfers ?? [])]
      .filter((tr) => managedClubIds.has(tr.toClubId))
      .sort((a, b) => b.fee - a.fee)[0];
    tags.push({
      id: 'big_spender',
      strength,
      tier: tierOf(strength),
      evidenceZh: `执教期间转会支出 ${formatMoney(spend)}、收入 ${formatMoney(income)}，净投入 ${formatMoney(netSpend)}${biggest ? `；最大一笔是 ${formatMoney(biggest.fee)} 引进 ${biggest.playerName}` : ''}。财务部门面试时会先问这个。`,
      evidenceEn: `Transfer spending of ${formatMoney(spend)} against ${formatMoney(income)} in sales — a net spend of ${formatMoney(netSpend)}${biggest ? `, headlined by ${formatMoney(biggest.fee)} for ${biggest.playerName}` : ''}. Finance departments ask about this first.`
    });
  }

  // 杯赛专家 — knockout results for the current club.
  const cupFixtures = state.fixtures.filter(
    (f) =>
      f.played &&
      (f.competitionType === 'cup' || f.competitionType === 'ucl' || f.competitionType === 'uel' || f.competitionType === 'uecl') &&
      (f.homeClubId === club.id || f.awayClubId === club.id)
  );
  if (cupFixtures.length >= 5) {
    const cupWins = cupFixtures.filter((f) => {
      const gf = f.homeClubId === club.id ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
      const ga = f.homeClubId === club.id ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
      return gf > ga || f.penaltiesWinnerId === club.id;
    }).length;
    const cupRate = cupWins / cupFixtures.length;
    if (cupRate >= 0.6) {
      const strength = clamp(40 + cupRate * 60 + m.trophies * 2, 0, 100);
      tags.push({
        id: 'cup_specialist',
        strength,
        tier: tierOf(strength),
        evidenceZh: `本季杯赛/欧战 ${cupFixtures.length} 场赢下 ${cupWins} 场；单场定胜负的比赛里，他的球队很少先崩。`,
        evidenceEn: `${cupWins} wins from ${cupFixtures.length} cup/European ties this season; in one-off matches his teams rarely blink first.`
      });
    }
  }

  // 保级专家 — lower-half club punching at/above the survival line.
  const league = state.leagues[club.leagueId];
  const rows = Object.values(state.standings[club.leagueId] ?? {});
  const row = rows.find((r) => r.clubId === club.id);
  if (league && row && row.played >= 15 && club.reputation <= 76) {
    const sorted = [...rows].sort((a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst));
    const rank = sorted.findIndex((r) => r.clubId === club.id) + 1;
    const survivalLine = sorted.length - (league.relegationSpots ?? 3);
    if (rank > sorted.length / 2 && rank <= survivalLine) {
      const strength = clamp(55 + (survivalLine - rank) * 4, 0, 100);
      tags.push({
        id: 'survival_expert',
        strength,
        tier: tierOf(strength),
        evidenceZh: `球队 ${row.played} 轮后排第 ${rank} 名（${row.points} 分），高出降级区 ${row.points - sorted[survivalLine].points} 分——以这套阵容的体量，保级线之上本身就是成绩。`,
        evidenceEn: `The team sit ${rank}th on ${row.points} points after ${row.played} rounds, ${row.points - sorted[survivalLine].points} clear of the drop zone — with a squad of this size, staying above the line is itself the achievement.`
      });
    }
  }

  return tags.sort((a, b) => b.strength - a.strength);
}

/** Derive + persist the snapshot (old saves back-derive from history/signals). */
export function ensureManagerReputation(state: GameState): ReputationTag[] {
  const tags = deriveReputationTags(state);
  const prev = state.manager.reputationProfile;
  state.manager.reputationProfile = {
    ...prev,
    tagIds: tags.map((tag) => tag.id),
    updatedDate: state.currentDate
  };
  return tags;
}

export function topReputationTag(state: GameState): ReputationTag | null {
  return deriveReputationTags(state)[0] ?? null;
}

// ---------------------------------------------------------------------------
// Key decisions: faction attitudes + consequences
// ---------------------------------------------------------------------------

export type BoardDecisionKind = 'signing' | 'sale' | 'renewal' | 'refuse_sale' | 'accept_sale_demand';

export interface BoardDecision {
  kind: BoardDecisionKind;
  player: Player;
  /** Fee (signing/sale) or new weekly wage (renewal). */
  amount?: number;
}

export interface FactionAttitude {
  factionId: BoardFactionId;
  stance: 'support' | 'neutral' | 'oppose';
  reasonZh: string;
  reasonEn: string;
  /** Support delta if the decision goes ahead. */
  delta: number;
}

const isHomegrownCore = (p: Player) =>
  (p.clubTrained || p.isYouth) && SQUAD_STATUS_RANK[p.squadStatus] >= SQUAD_STATUS_RANK['常规首发'];
const isStar = (p: Player) => p.ca >= 160 || SQUAD_STATUS_RANK[p.squadStatus] >= SQUAD_STATUS_RANK['重要球员'];

export function boardDecisionAttitudes(state: GameState, decision: BoardDecision): FactionAttitude[] {
  const club = state.clubs[state.userClubId];
  const p = decision.player;
  const fee = decision.amount ?? p.marketValue;
  const expensive = fee >= Math.max(30_000_000, club.transferBudget * 0.5);
  const young = p.age <= 23;
  const budgetShare = club.transferBudget > 0 ? Math.round((fee / club.transferBudget) * 100) : 0;
  const outputZh = `本季 ${p.seasonStats.appearances} 场 ${p.seasonStats.goals} 球 ${p.seasonStats.assists} 助攻`;
  const outputEn = `${p.seasonStats.appearances} apps, ${p.seasonStats.goals} goals, ${p.seasonStats.assists} assists this season`;
  const contractZh = `合同 ${p.contractEndSeason} 年到期`;
  const contractEn = `contract to ${p.contractEndSeason}`;
  const out: FactionAttitude[] = [];
  const push = (
    factionId: BoardFactionId,
    stance: FactionAttitude['stance'],
    delta: number,
    reasonZh: string,
    reasonEn: string
  ) => out.push({ factionId, stance, delta, reasonZh, reasonEn });

  if (decision.kind === 'signing') {
    push(
      'chair',
      isStar(p) ? 'support' : 'neutral',
      isStar(p) ? 3 : 0,
      isStar(p)
        ? `主席乐见 ${p.name} 这样的明星加盟：声量、票房和更衣室号召力一起进来。`
        : `主席对引进 ${p.name} 不置可否——${p.age} 岁、${outputZh}，声量上帮不了俱乐部，先看表现。`,
      isStar(p)
        ? `The chairman welcomes a star like ${displayPlayerName(p, 'en')}: profile, gate receipts and dressing-room pull in one signing.`
        : `The chairman reserves judgement on ${displayPlayerName(p, 'en')} — ${p.age} years old, ${outputEn}; he adds no profile, so results must speak.`
    );
    push(
      'sporting_director',
      young || p.pa - p.ca >= 15 ? 'support' : 'neutral',
      young || p.pa - p.ca >= 15 ? 3 : 1,
      young || p.pa - p.ca >= 15
        ? `体育总监认可 ${p.age} 岁的年龄结构：${outputZh}，还有升值与再出售空间。`
        : `体育总监认为 ${p.name} 是即战力补强（${outputZh}），认可但提醒别指望转售回收。`,
      young || p.pa - p.ca >= 15
        ? `The sporting director likes the age profile at ${p.age}: ${outputEn}, with development and resale upside.`
        : `The sporting director sees ${displayPlayerName(p, 'en')} as a win-now addition (${outputEn}) and warns not to expect resale value back.`
    );
    push(
      'finance',
      expensive ? 'oppose' : 'neutral',
      expensive ? -4 : 0,
      expensive
        ? `财务派反对：${formatMoney(fee)} 占可用预算约 ${budgetShare}%，账面现金 ${formatMoney(club.balance)}，这笔投入会挤压现金流与工资结构。`
        : `财务派认为 ${formatMoney(fee)}（占预算约 ${budgetShare}%）在可控范围内，前提是工资不失控。`,
      expensive
        ? `Finance opposes: ${formatMoney(fee)} is about ${budgetShare}% of the available budget against ${formatMoney(club.balance)} cash — it strains cash flow and the wage structure.`
        : `Finance considers ${formatMoney(fee)} (about ${budgetShare}% of budget) manageable, provided wages stay controlled.`
    );
  } else if (decision.kind === 'sale' || decision.kind === 'accept_sale_demand') {
    push(
      'chair',
      isHomegrownCore(p) || isStar(p) ? 'oppose' : 'neutral',
      isHomegrownCore(p) || isStar(p) ? -3 : 0,
      isHomegrownCore(p)
        ? `主席不愿放走自家青训核心 ${p.name}（${outputZh}）：卖掉他，球迷会把账算到董事会头上。`
        : isStar(p)
          ? `主席担心出售 ${p.name} 削弱球队号召力——${outputZh}，这种产出卖掉容易、补回来难。`
          : `主席对出售 ${p.name} 没有意见：${outputZh}，定位「${p.squadStatus}」，不在核心计划里。`,
      isHomegrownCore(p)
        ? `The chairman hates losing homegrown core player ${displayPlayerName(p, 'en')} (${outputEn}); supporters will bill the board for it.`
        : isStar(p)
          ? `The chairman fears selling ${displayPlayerName(p, 'en')} weakens the club’s pull — ${outputEn} is easy to sell and hard to replace.`
          : `The chairman has no objection to moving on ${displayPlayerName(p, 'en')}: ${outputEn}, and outside the core plan.`
    );
    push(
      'sporting_director',
      isHomegrownCore(p) ? 'oppose' : young ? 'neutral' : 'support',
      isHomegrownCore(p) ? -3 : young ? -1 : 2,
      isHomegrownCore(p)
        ? `体育总监认为 ${p.name} 是长期建队基石，${contractZh}，现在卖等于把基石换成现金。`
        : young
          ? `体育总监提醒：${p.name} 才 ${p.age} 岁，${outputZh}，卖早了大概率卖亏。`
          : `体育总监支持出售 ${p.age} 岁的 ${p.name} 为阵容换血腾位置，${contractZh}，再拖价值只会往下走。`,
      isHomegrownCore(p)
        ? `The sporting director sees ${displayPlayerName(p, 'en')} as a long-term foundation piece (${contractEn}); selling now trades the foundation for cash.`
        : young
          ? `The sporting director warns ${displayPlayerName(p, 'en')} is only ${p.age} (${outputEn}) — selling early usually means selling cheap.`
          : `The sporting director backs selling the ${p.age}-year-old to refresh the squad (${contractEn}); waiting only erodes his value.`
    );
    push(
      'finance',
      'support',
      fee >= 25_000_000 ? 5 : 3,
      `财务派乐见约 ${formatMoney(fee)} 收入回补账面（现金 ${formatMoney(club.balance)}），并缓解工资压力。`,
      `Finance welcomes roughly ${formatMoney(fee)} bolstering the books (${formatMoney(club.balance)} cash) and easing wage pressure.`
    );
  } else if (decision.kind === 'renewal') {
    const wage = decision.amount ?? p.wage;
    const richDeal = wage >= 200_000;
    push(
      'chair',
      isStar(p) || isHomegrownCore(p) ? 'support' : 'neutral',
      isStar(p) || isHomegrownCore(p) ? 2 : 0,
      isStar(p) || isHomegrownCore(p)
        ? `主席乐见 ${p.name} 留队：${outputZh}，续约消息本身就能稳定军心与球迷预期。`
        : `主席对与 ${p.name} 续约没有特别意见——定位「${p.squadStatus}」，留不留都不影响声量。`,
      isStar(p) || isHomegrownCore(p)
        ? `The chairman is pleased to keep ${displayPlayerName(p, 'en')} (${outputEn}); the announcement alone steadies the dressing room and the stands.`
        : `The chairman has no strong view on renewing ${displayPlayerName(p, 'en')} — it does not move the club’s profile either way.`
    );
    push(
      'sporting_director',
      p.age <= 29 ? 'support' : 'neutral',
      p.age <= 29 ? 2 : 0,
      p.age <= 29
        ? `体育总监认可锁定 ${p.age} 岁当打之年的资产，${contractZh}，拖下去只会更贵。`
        : `体育总监提醒：${p.name} 已 ${p.age} 岁，长约的后半段很可能为出场时间买单。`,
      p.age <= 29
        ? `The sporting director backs locking down a prime-age asset at ${p.age} (${contractEn}); waiting only makes it dearer.`
        : `The sporting director flags the risk: at ${p.age}, the back half of a long deal may pay for minutes he no longer plays.`
    );
    push(
      'finance',
      richDeal ? 'oppose' : 'neutral',
      richDeal ? -3 : 0,
      richDeal
        ? `财务派担心这份高薪长约锁死未来工资空间——账面现金 ${formatMoney(club.balance)}，续约潮一来就没有腾挪余地。`
        : `财务派认为薪资在结构可承受范围内，前提是其他核心的续约别同时涨价。`,
      richDeal
        ? `Finance fears this rich long deal locks up future wage room — with ${formatMoney(club.balance)} cash, a round of renewals leaves no slack.`
        : `Finance finds the wage sustainable, provided other core renewals do not all rise at once.`
    );
  } else {
    // refuse_sale: finance takes the hit, chair explicitly unchanged.
    push(
      'chair',
      'neutral',
      0,
      `主席私下理解保住 ${p.name} 的决定——卖核心的骂名董事会也要分担，他的态度不变。`,
      `The chairman privately understands protecting ${displayPlayerName(p, 'en')} — the board would share the blame for selling the core, and his stance is unchanged.`
    );
    push(
      'sporting_director',
      'support',
      1,
      `体育总监乐见 ${p.name} 被保住：${outputZh}，建队计划不用推倒重来。`,
      `The sporting director is glad ${displayPlayerName(p, 'en')} stays (${outputEn}); the build does not restart from zero.`
    );
    push(
      'finance',
      'oppose',
      -8,
      `财务派认为错失了约 ${formatMoney(p.marketValue)} 回补现金流的窗口（账面现金 ${formatMoney(club.balance)}），对主帅明显不满，下一次预算会议会把这笔账摆上桌。`,
      `Finance believes a window to recover roughly ${formatMoney(p.marketValue)} was missed (${formatMoney(club.balance)} cash) and is openly unhappy; this will be on the table at the next budget meeting.`
    );
  }
  return out;
}

/** Apply a key decision's faction consequences + ledger trace. */
export function applyBoardDecision(state: GameState, decision: BoardDecision): FactionAttitude[] {
  const attitudes = boardDecisionAttitudes(state, decision);
  const deltas: Partial<Record<BoardFactionId, number>> = {};
  for (const a of attitudes) deltas[a.factionId] = a.delta;
  const pName = displayPlayerName(decision.player);
  applyFactionDeltas(
    state,
    deltas,
    `关键决策（${decision.kind}）：${decision.player.name}`,
    `Key decision (${decision.kind}): ${pName}`
  );
  recordWorldEvent(state, {
    type: 'board',
    clubIds: [state.userClubId],
    playerIds: [decision.player.id],
    summary: `Board factions reacted to ${decision.kind} decision on ${pName}`,
    importance: 2,
    data: { decision: decision.kind, ...(decision.amount ? { amount: decision.amount } : {}) }
  });
  return attitudes;
}

// ---------------------------------------------------------------------------
// Board sale demand (finance faction pressure) + refusal
// ---------------------------------------------------------------------------

export function maybeCreateBoardSaleDemand(state: GameState): boolean {
  const club = state.clubs[state.userClubId];
  const politics = ensureBoardPolitics(state);
  if (politics.pendingSaleDemand) return false;
  if (politics.lastSaleDemandDate && daysBetween(politics.lastSaleDemandDate, state.currentDate) < 90) return false;
  const cashPressure = club.balance < 25_000_000 || politics.factions.finance.support < 45;
  if (!cashPressure) return false;
  const candidate = userSquad(state)
    .filter((p) => p.marketValue >= 20_000_000 && p.age <= 29 && !p.transferListed)
    .sort((a, b) => b.marketValue - a.marketValue)[0];
  if (!candidate) return false;
  politics.pendingSaleDemand = {
    playerId: candidate.id,
    date: state.currentDate,
    reason: club.balance < 10_000_000 ? 'cash' : 'value_peak'
  };
  politics.lastSaleDemandDate = state.currentDate;
  const pName = displayPlayerName(candidate);
  pushTemplatedNews(state, {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `董事会财务派施压：希望出售 ${candidate.name} 回补现金流`,
      `Finance Faction Pressure: Board Wants ${pName} Sold to Shore Up Cash`
    ),
    subtitle: t('主席派与体育总监尚未公开表态', 'Chairman and sporting director yet to comment publicly'),
    senderName: t('俱乐部财务总监', 'Finance Director'),
    senderRole: t('董事会内部分歧', 'Boardroom Split'),
    body: t(
      `据悉，${club.name} 董事会财务派认为账面现金 ${formatMoney(club.balance)} 需要一笔可观收入，已正式要求出售 ${candidate.name}（${candidate.age} 岁，本季 ${candidate.seasonStats.appearances} 场 ${candidate.seasonStats.goals} 球 ${candidate.seasonStats.assists} 助攻，估值约 ${formatMoney(candidate.marketValue)}）。主席派私下更倾向于保住核心，体育总监担心卖掉当打之年的资产后补强更贵。最终决定权在主帅手中——拒绝将激怒财务派并影响下一次预算，接受则可能伤及更衣室与球迷感情，战绩也要重新证明。`,
      `The finance faction at ${displayClubName(club)} believes ${formatMoney(club.balance)} cash needs a major sale and has formally asked the manager to sell ${pName} (${candidate.age}, ${candidate.seasonStats.appearances} apps, ${candidate.seasonStats.goals} goals, ${candidate.seasonStats.assists} assists this season, valued around ${formatMoney(candidate.marketValue)}). The chairman privately prefers keeping the core; the sporting director warns replacing a prime-age asset costs more. Refusing will anger finance and colour the next budget; accepting may hurt the dressing room, the supporters and results.`
    ),
    relatedClubIds: [club.id],
    relatedPlayerIds: [candidate.id],
    category: 'board',
    importance: 'breaking',
    read: false,
    actionTab: 'club',
    actionSubTab: 'manager',
    actionLabel: t('前往董事会页处理', 'Open Board Page')
  });
  recordWorldEvent(state, {
    type: 'board',
    clubIds: [club.id],
    playerIds: [candidate.id],
    summary: `Finance faction demanded sale of ${pName}`,
    importance: 2,
    data: { decision: 'sale_demand' }
  });
  return true;
}

export function resolveBoardSaleDemand(
  state: GameState,
  accept: boolean
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const politics = ensureBoardPolitics(state);
  const demand = politics.pendingSaleDemand;
  if (!demand) return { ok: false, message: t('当前没有待处理的董事会出售要求。', 'No pending board sale demand.') };
  const player = state.players[demand.playerId];
  politics.pendingSaleDemand = null;
  if (!player) return { ok: false, message: t('该球员已不在队内。', 'That player is no longer at the club.') };
  const pName = displayPlayerName(player);

  if (!accept) {
    // Finance drops, chair explicitly unchanged (delta 0 in attitudes).
    applyBoardDecision(state, { kind: 'refuse_sale', player });
    pushTemplatedNews(state, {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `主帅拒绝出售 ${player.name}：财务派震怒，主席派保持沉默`,
        `Manager Refuses to Sell ${pName}: Finance Furious, Chairman Silent`
      ),
      subtitle: t('董事会内部分歧公开化', 'Boardroom split goes public'),
      senderName: t('《足球纪事报》董事会观察', 'Boardroom Watch'),
      senderRole: t('严肃媒体专栏', 'Broadsheet Column'),
      body: t(
        `${state.manager.name} 明确拒绝了财务派出售 ${player.name} 的要求。财务总监认为球队错失了约 ${formatMoney(player.marketValue)} 回补现金流的窗口，对主帅的支持明显降温，下一次预算会议会重新提这笔账；主席派私下理解保住核心（本季 ${player.seasonStats.goals} 球 ${player.seasonStats.assists} 助攻）的决定，态度与此前一致。体育总监欢迎保住资产。分歧的后续取决于战绩：赢球，这次拒绝就是魄力；连败，它就是董事会翻旧账的由头。`,
        `${state.manager.name} has rejected the finance faction's demand to sell ${pName}. The finance director believes a window to recover roughly ${formatMoney(player.marketValue)} was missed; his support has cooled sharply and the bill will return at the next budget meeting. The chairman privately understands protecting the core (${player.seasonStats.goals} goals, ${player.seasonStats.assists} assists this season) and his stance is unchanged. Results decide the story: win, and the refusal looks like conviction; lose, and it becomes the board's Exhibit A.`
      ),
      relatedClubIds: [club.id],
      relatedPlayerIds: [player.id],
      category: 'board',
      importance: 'breaking',
      read: false
    });
    return {
      ok: true,
      message: t(
        `已拒绝出售 ${player.name}：财务派支持下降，主席派态度不变。`,
        `Refused to sell ${pName}: finance support falls, chairman unchanged.`
      )
    };
  }

  applyBoardDecision(state, { kind: 'accept_sale_demand', player, amount: player.marketValue });
  player.transferListed = true;
  player.askingPrice = player.marketValue;
  pushTemplatedNews(state, {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `董事会达成一致：${player.name} 被挂牌出售`,
      `Board Agreement: ${pName} Transfer-Listed`
    ),
    subtitle: t('财务派满意，球迷与更衣室心情复杂', 'Finance satisfied; fans and dressing room uneasy'),
    senderName: t(`${club.shortName} 官方公告`, `${displayClubName(club, true)} Official`),
    senderRole: t('俱乐部董事会', 'Club Board'),
    body: t(
      `在财务派的持续施压下，${club.name} 已将 ${player.name} 挂牌，标价约 ${formatMoney(player.marketValue)}。财务派对回补现金流（账面 ${formatMoney(club.balance)}）的前景满意；主席派与球迷则惋惜失去本季 ${player.seasonStats.goals} 球 ${player.seasonStats.assists} 助攻的核心。更衣室在看：下一个被摆上货架的会是谁。`,
      `Under sustained finance-faction pressure, ${displayClubName(club)} have listed ${pName} at around ${formatMoney(player.marketValue)}. Finance is satisfied with the cash outlook (${formatMoney(club.balance)} on hand); the chairman and supporters regret losing a core player with ${player.seasonStats.goals} goals and ${player.seasonStats.assists} assists this season. The dressing room is watching who is next on the shelf.`
    ),
    relatedClubIds: [club.id],
    relatedPlayerIds: [player.id],
    category: 'board',
    importance: 'breaking',
    read: false
  });
  return {
    ok: true,
    message: t(`${player.name} 已挂牌出售，财务派满意。`, `${pName} listed for sale; finance satisfied.`)
  };
}

// ---------------------------------------------------------------------------
// Sacking settlement + interview effect
// ---------------------------------------------------------------------------

/** Reputation settlement on sacking: tags cushion (or fail to cushion) the fall. Idempotent per club/date. */
export function settleSackingReputation(state: GameState): { reputationDelta: number; tagIds: ManagerReputationTagId[] } {
  const tags = ensureManagerReputation(state);
  const prev = state.manager.reputationProfile?.sackingSettlement;
  if (prev && prev.date === state.currentDate && prev.clubId === state.userClubId) {
    return { reputationDelta: prev.reputationDelta, tagIds: prev.tagIds };
  }
  const established = tags.filter((tag) => tag.tier !== 'emerging').length;
  const reputationDelta = clamp(-4 + established * 2 + (state.manager.trophies > 0 ? 1 : 0), -6, 2);
  state.manager.reputation = clamp(state.manager.reputation + reputationDelta, 1, 99);
  state.manager.reputationProfile = {
    ...state.manager.reputationProfile!,
    sackingSettlement: {
      date: state.currentDate,
      clubId: state.userClubId,
      tagIds: tags.map((tag) => tag.id),
      reputationDelta
    }
  };
  recordWorldEvent(state, {
    type: 'board',
    clubIds: [state.userClubId],
    summary: `Manager sacked; reputation settlement ${reputationDelta >= 0 ? '+' : ''}${reputationDelta} (tags: ${tags.map((x) => x.id).join(',') || 'none'})`,
    importance: 3,
    data: { decision: 'sacking_settlement', reputationDelta }
  });
  return { reputationDelta, tagIds: tags.map((tag) => tag.id) };
}

export interface InterviewReputationEffect {
  scoreDelta: number;
  requiredDelta: number;
  lineZh: string;
  lineEn: string;
}

/** How the tag profile changes interview difficulty at a specific club. */
export function interviewReputationEffect(state: GameState, targetClubId: string): InterviewReputationEffect {
  const target = state.clubs[targetClubId];
  const tags = deriveReputationTags(state);
  const has = (id: ManagerReputationTagId) => tags.find((tag) => tag.id === id);
  let scoreDelta = 0;
  const reasonsZh: string[] = [];
  const reasonsEn: string[] = [];
  const cashTight = target.balance < 15_000_000 || target.transferBudget < 15_000_000;
  const giant = target.reputation >= 85;
  const struggling = target.reputation <= 74;

  if (has('big_spender') && cashTight) {
    scoreDelta -= 10;
    reasonsZh.push(`财务拮据的俱乐部忌惮「烧钱者」名声（${has('big_spender')!.evidenceZh}）`);
    reasonsEn.push(`a cash-tight club fears the Big Spender reputation (${has('big_spender')!.evidenceEn})`);
  }
  if (has('big_spender') && giant) {
    scoreDelta += 4;
    reasonsZh.push('豪门不介意为明星买单');
    reasonsEn.push('a giant club does not mind paying for stars');
  }
  if (has('youth_developer') && !giant) {
    scoreDelta += 7;
    reasonsZh.push(`「青训伯乐」正是该队长期建队所需（${has('youth_developer')!.evidenceZh}）`);
    reasonsEn.push(`the Youth Developer profile fits their long-term build (${has('youth_developer')!.evidenceEn})`);
  }
  if (has('survival_expert') && struggling) {
    scoreDelta += 9;
    reasonsZh.push(`「保级专家」是挣扎中的球队最想要的人（${has('survival_expert')!.evidenceZh}）`);
    reasonsEn.push(`a Survival Expert is exactly what a struggling side wants (${has('survival_expert')!.evidenceEn})`);
  }
  if (has('tactician') && giant) {
    scoreDelta += 6;
    reasonsZh.push('「战术家」招牌在豪门面试中很吃香');
    reasonsEn.push('the Tactician tag carries weight with a giant club');
  }
  if (has('cup_specialist')) {
    scoreDelta += 3;
    reasonsZh.push('「杯赛专家」履历被董事会反复提及');
    reasonsEn.push('the Cup Specialist record keeps coming up in the room');
  }
  if (has('dressing_room')) {
    scoreDelta += 4;
    reasonsZh.push('「更衣室管理者」口碑让主席放心');
    reasonsEn.push('the Dressing-Room Manager reputation reassures the chairman');
  }
  if (tags.length === 0) {
    scoreDelta -= 4;
    reasonsZh.push('尚无鲜明执教标签，董事会难以判断其风格');
    reasonsEn.push('no clear managerial identity yet for the board to judge');
  }
  return {
    scoreDelta,
    requiredDelta: scoreDelta >= 8 ? -4 : scoreDelta <= -8 ? 4 : 0,
    lineZh: reasonsZh.join('；'),
    lineEn: reasonsEn.join('; ')
  };
}

// ---------------------------------------------------------------------------
// Old-boy followers (no relationship graph: minutes/status/morale/personality)
// ---------------------------------------------------------------------------

export function followerWindowKey(state: GameState): string {
  const month = Number(state.currentDate.slice(5, 7));
  const window = month >= 6 && month <= 9 ? 'summer' : month === 1 || month === 2 ? 'winter' : 'closed';
  return `${state.season}-${window}`;
}

export function oldBoyFollowerCandidates(
  state: GameState,
  oldClubId: string
): { player: Player; bond: number }[] {
  const newClub = state.clubs[state.userClubId];
  const oldClub = state.clubs[oldClubId];
  if (!newClub || !oldClub) return [];
  const attraction = (newClub.reputation - oldClub.reputation) * 0.8;
  return Object.values(state.players)
    .filter((p) => p.clubId === oldClubId && p.squadTier !== 'u18')
    .map((p) => {
      const minutes = p.seasonStats?.minutesPlayed ?? 0;
      const statusRank = SQUAD_STATUS_RANK[p.squadStatus] ?? 0;
      const loyalty = p.personality?.loyalty ?? 10;
      const ambition = p.personality?.ambition ?? 10;
      // Bond = trusted with minutes + senior status + happy under him.
      // Loyalty to the old club dampens, ambition toward a bigger stage lifts.
      const bond =
        Math.min(40, minutes / 45) +
        statusRank * 5 +
        Math.max(0, p.morale - 55) * 0.5 +
        attraction +
        (ambition - 10) * 1.2 -
        Math.max(0, loyalty - 14) * 2;
      return { player: p, bond };
    })
    .filter((c) => c.bond >= 55 && (c.player.seasonStats?.minutesPlayed ?? 0) >= 600)
    .sort((a, b) => b.bond - a.bond);
}

/**
 * After a job switch, at most 2 old boys per transfer window publicly ask to
 * follow. Repeat calls in the same window grant nobody new (no spam).
 */
export function triggerOldBoyFollowers(state: GameState, oldClubId: string): Player[] {
  if (!oldClubId || oldClubId === state.userClubId) return [];
  const key = followerWindowKey(state);
  const profile = (state.manager.reputationProfile ??= {
    tagIds: deriveReputationTags(state).map((tag) => tag.id),
    updatedDate: state.currentDate
  });
  if (profile.followerWindowKey !== key) {
    profile.followerWindowKey = key;
    profile.followerPlayerIds = [];
  }
  const already = profile.followerPlayerIds ?? [];
  const slots = Math.max(0, 2 - already.length);
  if (slots === 0) return [];
  const granted = oldBoyFollowerCandidates(state, oldClubId)
    .filter((c) => !already.includes(c.player.id))
    .slice(0, slots)
    .map((c) => c.player);
  if (granted.length === 0) return [];
  profile.followerPlayerIds = [...already, ...granted.map((p) => p.id)];
  const newClub = state.clubs[state.userClubId];
  for (const p of granted) {
    p.transferListed = true;
    p.askingPrice = p.marketValue;
    const pName = displayPlayerName(p);
    pushTemplatedNews(state, {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `旧部想跟随：${p.name} 公开表示愿追随 ${state.manager.name} 去 ${newClub.shortName}`,
        `Old Boy Wants to Follow: ${pName} Eyes Reunion with ${state.manager.name} at ${displayClubName(newClub, true)}`
      ),
      subtitle: t('经纪人已向俱乐部递交转会申请', 'Agent has submitted a transfer request'),
      senderName: t('转会市场线人', 'Transfer Insider'),
      senderRole: t('转会传闻', 'Transfer Rumour'),
      body: t(
        `${p.name} 在 ${state.manager.name} 麾下是定位「${p.squadStatus}」的主力（本季 ${p.seasonStats.appearances} 场 ${p.seasonStats.goals} 球 ${p.seasonStats.assists} 助攻），如今公开表示希望跟随恩师转投 ${newClub.name}，并已递交转会申请。旧东家球迷视之为背叛，新东家更衣室则要为他腾位置——是否出手仍取决于约 ${formatMoney(p.marketValue)} 的要价。`,
        `${pName} was a trusted starter under ${state.manager.name} (${p.seasonStats.appearances} apps, ${p.seasonStats.goals} goals, ${p.seasonStats.assists} assists this season) and now wants to follow his old boss to ${displayClubName(newClub)}, having handed in a transfer request. His old supporters call it betrayal; the new dressing room must make room. Any deal still depends on a fee around ${formatMoney(p.marketValue)}.`
      ),
      relatedClubIds: [oldClubId, newClub.id],
      relatedPlayerIds: [p.id],
      category: 'transfer',
      read: false
    });
    recordWorldEvent(state, {
      type: 'transfer',
      clubIds: [oldClubId, newClub.id],
      playerIds: [p.id],
      summary: `${pName} asked to follow manager to ${displayClubName(newClub, true, 'en')}`,
      importance: 2,
      data: { decision: 'old_boy_follower', window: key }
    });
  }
  return granted;
}
