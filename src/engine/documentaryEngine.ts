/**
 * v3.5 赛季纪录片模式 (season documentary mode).
 *
 * The world ledger already remembers everything; this module is the
 * director. It sifts the season's material (ledger events + played
 * fixtures), scores each beat by rarity x stakes x reversal, detects
 * cross-event story patterns (story-sifting: streaks broken, signings
 * paying off, academy kids scoring, revenge fixtures...), matches one of
 * six narrative arcs from the rank trajectory, and assembles a bilingual
 * four-chapter documentary (valley -> turning point -> climax -> aftermath)
 * that quotes real scores, dates, people and the manager's own decisions.
 *
 * Design constraints honoured here:
 *  - Pure/read-only: never mutates GameState, no new save fields, so old
 *    saves work (material simply starts accumulating from the ledger they
 *    have; too little material degrades to a season review, never a crash).
 *  - Name mode is explicit: 'real' (the default, incl. share images)
 *    uses real names and the real crest; 'fictional' rewrites every
 *    club/player name at generation time, only when the player opts in.
 *  - Deterministic: same state -> same documentary. No RNG, no clock.
 */
import type { Club, Fixture, GameState, Player, WorldEvent } from '../types/game';
import {
  fictionalClubName,
  fictionalPlayerName,
  fictionalizeText,
  registerFictionalTextMapping
} from '../utils/fictionalNames';
import { CLUB_ID_TO_EN, CLUB_ZH_TO_EN, PLAYER_ZH_TO_EN } from '../i18n/entities.generated';
import { formatMoney } from './utils';
import { areArchRivals } from './rivalryAndAgentEngine';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface BiText {
  zh: string;
  en: string;
}

const bi = (zh: string, en: string): BiText => ({ zh, en });

export type DocumentaryArcKind =
  | 'comeback'
  | 'collapse'
  | 'dynasty'
  | 'dark_horse'
  | 'rebuild'
  | 'revenge'
  | 'review';

export type DocumentaryChapterKey = 'valley' | 'turning' | 'climax' | 'aftermath';

export interface DocumentaryBeat {
  /** Ledger event id, or `fixture:<id>` for fixture-derived beats. */
  id: string;
  date: string;
  kind: string;
  headline: BiText;
  detail?: BiText;
  /** e.g. "2-1" from the user club's perspective, when a match. */
  scoreText?: string;
  dramaScore: number;
  /** True when the beat quotes a decision the manager personally made. */
  isDecision?: boolean;
}

export interface DocumentaryChapter {
  key: DocumentaryChapterKey;
  title: BiText;
  paragraphs: BiText[];
  beats: DocumentaryBeat[];
}

export interface DocumentaryThread {
  kind: string;
  title: BiText;
  line: BiText;
  eventIds: string[];
  chapter: DocumentaryChapterKey;
}

export interface DocumentaryPersonArc {
  playerId: string;
  name: BiText;
  stage: BiText;
  /** Career-history seasons spent at this club (0 when unknown). */
  seasonsAtClub: number;
  lines: BiText[];
  /** True when cross-season data was too thin and we degraded gracefully. */
  degraded: boolean;
}

export interface DocumentaryDataCard {
  label: BiText;
  value: BiText;
}

export interface Documentary {
  season: number;
  clubId: string;
  clubName: BiText;
  clubShortName: BiText;
  managerName: string;
  arc: DocumentaryArcKind;
  arcLabel: BiText;
  /** Per-arc match scores, for transparency/debugging. */
  arcScores: Record<DocumentaryArcKind, number>;
  title: BiText;
  subtitle: BiText;
  /** True when material was too thin: this is a season review, not a film. */
  degraded: boolean;
  nameMode: 'real' | 'fictional';
  chapters: DocumentaryChapter[];
  threads: DocumentaryThread[];
  protagonists: DocumentaryPersonArc[];
  dataCards: DocumentaryDataCard[];
  rankTrajectory: { round: number; rank: number; points: number }[];
  /** Every real event/fixture id quoted anywhere in the documentary. */
  referencedEventIds: string[];
  /** Crest rendering inputs for the procedural share shield. */
  crest: {
    primaryColor: string;
    secondaryColor: string;
    crestStyle: Club['crestStyle'];
    crestPattern: Club['crestPattern'];
  };
}

export interface DocumentaryOptions {
  nameMode?: 'real' | 'fictional';
  /** Defaults to the current season. Past seasons read from the ledger. */
  season?: number;
}

export const ARC_LABELS: Record<DocumentaryArcKind, BiText> = {
  comeback: bi('逆袭', 'The Comeback'),
  collapse: bi('崩盘', 'The Collapse'),
  dynasty: bi('王朝', 'The Dynasty'),
  dark_horse: bi('黑马', 'The Dark Horse'),
  rebuild: bi('重建', 'The Rebuild'),
  revenge: bi('复仇', 'The Revenge'),
  review: bi('赛季回顾', 'Season Review')
};

// ---------------------------------------------------------------------------
// Name resolution (explicit mode, independent of global display prefs)
// ---------------------------------------------------------------------------

class Names {
  constructor(
    private state: GameState,
    readonly mode: 'real' | 'fictional'
  ) {
    if (mode === 'fictional') {
      // Seed the free-text registry so quoted ledger text fictionalizes too.
      for (const club of Object.values(state.clubs)) {
        const fic = fictionalClubName(club.id);
        registerFictionalTextMapping(club.name, fic.zh);
        if (club.shortName) registerFictionalTextMapping(club.shortName, fic.shortZh);
      }
      for (const player of Object.values(state.players)) {
        const fic = fictionalPlayerName(player.id, player.nationality);
        registerFictionalTextMapping(player.name, fic.zh);
        if (player.englishName) registerFictionalTextMapping(player.englishName, fic.en);
      }
    }
  }

  club(club: Club | undefined, short = false): BiText {
    if (!club) return bi('对手', 'the opposition');
    if (this.mode === 'fictional') {
      const fic = fictionalClubName(club.id);
      return short ? bi(fic.shortZh, fic.shortEn) : bi(fic.zh, fic.en);
    }
    const zh = short ? club.shortName || club.name : club.name;
    const en =
      (!short && CLUB_ID_TO_EN[club.id]) || CLUB_ZH_TO_EN[zh] || CLUB_ID_TO_EN[club.id] || zh;
    return bi(zh, en);
  }

  clubById(id: string | undefined, short = false): BiText {
    return this.club(id ? this.state.clubs[id] : undefined, short);
  }

  player(player: Player | undefined, fallbackZh?: string, fallbackEn?: string): BiText {
    if (this.mode === 'fictional') {
      const fic = fictionalPlayerName(
        player?.id || fallbackZh || 'unknown',
        player?.nationality
      );
      return bi(fic.zh, fic.en);
    }
    if (player) {
      return bi(
        player.name,
        player.englishName || PLAYER_ZH_TO_EN[player.name] || player.name
      );
    }
    return bi(fallbackZh || '一名球员', fallbackEn || fallbackZh || 'a player');
  }

  playerById(id: string | undefined, fallbackZh?: string, fallbackEn?: string): BiText {
    return this.player(id ? this.state.players[id] : undefined, fallbackZh, fallbackEn);
  }

  /** Club name from a stored string (career history rows). */
  clubString(name: string): BiText {
    if (this.mode === 'fictional') {
      const fic = fictionalClubName(name);
      return bi(fic.zh, fic.en);
    }
    return bi(name, CLUB_ZH_TO_EN[name] || name);
  }

  /** Fictionalize quoted free text (press choices, summaries) when needed. */
  freeText(text: string): string {
    return this.mode === 'fictional' ? fictionalizeText(text) : text;
  }
}

// ---------------------------------------------------------------------------
// Drama scoring: rarity x stakes x reversal
// ---------------------------------------------------------------------------

export interface DramaFactors {
  /** How unusual is this beat? ~0.4 routine .. 3.0 once-a-season. */
  rarity: number;
  /** How much was riding on it? ~0.4 friendly .. 3.0 final/derby/drop. */
  stakes: number;
  /** How sharply did it turn the story? ~0.5 expected .. 3.0 shock. */
  reversal: number;
}

export function computeDramaScore(f: DramaFactors): number {
  return Math.round(f.rarity * f.stakes * f.reversal * 10) / 10;
}

const COMP_LABEL: Record<string, BiText> = {
  league: bi('联赛', 'League'),
  cup: bi('杯赛', 'Cup'),
  ucl: bi('欧冠', 'Champions League'),
  uel: bi('欧联', 'Europa League'),
  uecl: bi('欧协联', 'Conference League'),
  friendly: bi('友谊赛', 'Friendly')
};

function compLabel(type: string | undefined): BiText {
  return COMP_LABEL[type ?? 'league'] ?? bi('比赛', 'Match');
}

function dateLabel(iso: string): BiText {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return bi(iso, iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return bi(
    `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日`,
    `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`
  );
}

// ---------------------------------------------------------------------------
// Material: candidate beats sifted from fixtures + ledger
// ---------------------------------------------------------------------------

interface Material {
  id: string;
  date: string;
  kind: string;
  drama: number;
  beat: DocumentaryBeat;
  result?: 'W' | 'D' | 'L';
  oppId?: string;
  userGoals?: number;
  oppGoals?: number;
  competitionType?: string;
  playerIds: string[];
  tags: Set<string>;
  isHome?: boolean;
  /** -1 painful, 0 neutral, +1 joyful: drives chapter polarity. */
  polarity: -1 | 0 | 1;
  /** Recorded goal sequence (both sides), for scene writing. */
  goalSequence?: { minute: number; scorer: BiText; isUserGoal: boolean }[];
  /** Form the team carried into this match. */
  streakBefore?: { winless: number; unbeaten: number; losing: number; winning: number };
  /** Previous meeting with this opponent this season, if any. */
  prevMeeting?: { date: string; userGoals: number; oppGoals: number };
  round?: number;
}

interface SeasonContext {
  state: GameState;
  names: Names;
  club: Club;
  season: number;
  isCurrentSeason: boolean;
  leagueSize: number;
  relegationSpots: number;
  expectedRank: number;
  finalRank: number | null;
  finalPoints: number | null;
  prevPosition: number | null;
  titlesRecent: number;
  prevChampionClubId: string | null;
  trajectory: { round: number; rank: number; points: number }[];
  worstRank: number | null;
  bestRank: number | null;
  /** League matches the user club has played / will play this season. */
  leaguePlayed: number;
  leagueTotal: number;
  /**
   * True only when the season is actually over. Mid-season films must
   * not use 收官/最终/finished wording — the sample documentary did,
   * in December.
   */
  seasonFinished: boolean;
}

function sortedRows(state: GameState, leagueId: string) {
  const rows = Object.values(state.standings[leagueId] ?? {});
  return [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor ||
      a.clubId.localeCompare(b.clubId)
  );
}

function buildContext(state: GameState, opts: DocumentaryOptions): SeasonContext | null {
  const club = state.clubs[state.userClubId];
  if (!club) return null;
  const season = opts.season ?? state.season;
  const isCurrentSeason = season === state.season;
  const league = state.leagues[club.leagueId];
  const leagueClubIds = league?.clubIds ?? Object.keys(state.standings[club.leagueId] ?? {});
  const leagueSize = Math.max(leagueClubIds.length, 2);
  const byRep = [...leagueClubIds]
    .map((id) => state.clubs[id])
    .filter(Boolean)
    .sort((a, b) => b.reputation - a.reputation);
  const expectedRank = Math.max(1, byRep.findIndex((c) => c.id === club.id) + 1);

  // Rank trajectory reconstructed from played league fixtures (current season).
  const trajectory: SeasonContext['trajectory'] = [];
  if (isCurrentSeason) {
    const leagueFixtures = state.fixtures
      .filter(
        (f) =>
          f.competitionType === 'league' &&
          f.competitionId === club.leagueId &&
          f.played &&
          f.homeGoals !== undefined &&
          f.awayGoals !== undefined
      )
      .sort((a, b) => a.round - b.round || a.date.localeCompare(b.date));
    const table = new Map<string, { pts: number; gf: number; ga: number }>();
    for (const id of leagueClubIds) table.set(id, { pts: 0, gf: 0, ga: 0 });
    let currentRound = -1;
    const flush = (round: number) => {
      const rows = [...table.entries()]
        .map(([clubId, r]) => ({ clubId, ...r }))
        .sort(
          (a, b) =>
            b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.clubId.localeCompare(b.clubId)
        );
      const idx = rows.findIndex((r) => r.clubId === club.id);
      if (idx >= 0) trajectory.push({ round, rank: idx + 1, points: rows[idx].pts });
    };
    for (const f of leagueFixtures) {
      if (currentRound !== -1 && f.round !== currentRound) flush(currentRound);
      currentRound = f.round;
      const home = table.get(f.homeClubId);
      const away = table.get(f.awayClubId);
      if (!home || !away) continue;
      home.gf += f.homeGoals!;
      home.ga += f.awayGoals!;
      away.gf += f.awayGoals!;
      away.ga += f.homeGoals!;
      if (f.homeGoals! > f.awayGoals!) home.pts += 3;
      else if (f.homeGoals! < f.awayGoals!) away.pts += 3;
      else {
        home.pts += 1;
        away.pts += 1;
      }
    }
    if (currentRound !== -1) flush(currentRound);
  }

  const historyEntry = state.history.find((h) => h.season === season);
  const prevEntry = [...state.history]
    .filter((h) => h.season < season)
    .sort((a, b) => b.season - a.season)[0];
  let finalRank: number | null = null;
  let finalPoints: number | null = null;
  if (isCurrentSeason) {
    const rows = sortedRows(state, club.leagueId);
    const idx = rows.findIndex((r) => r.clubId === club.id);
    if (idx >= 0 && rows[idx].played > 0) {
      finalRank = idx + 1;
      finalPoints = rows[idx].points;
    } else if (trajectory.length > 0) {
      finalRank = trajectory[trajectory.length - 1].rank;
      finalPoints = trajectory[trajectory.length - 1].points;
    }
  } else if (historyEntry) {
    finalRank = historyEntry.position;
    finalPoints = historyEntry.points;
  }

  const titlesRecent = state.history.filter(
    (h) => h.season < season && h.season >= season - 3 && h.position === 1
  ).length;
  let prevChampionClubId: string | null = null;
  if (prevEntry?.championClubName) {
    const champ = Object.values(state.clubs).find(
      (c) => c.name === prevEntry.championClubName || c.shortName === prevEntry.championClubName
    );
    prevChampionClubId = champ?.id ?? null;
  }

  const leagueTotal = Math.max(2, (leagueSize - 1) * 2);
  const leaguePlayed = isCurrentSeason
    ? state.fixtures.filter(
        (f) =>
          f.competitionType === 'league' &&
          f.played &&
          (f.homeClubId === club.id || f.awayClubId === club.id)
      ).length
    : leagueTotal;
  const seasonFinished =
    !isCurrentSeason || leaguePlayed >= leagueTotal || Boolean(historyEntry);

  return {
    state,
    names: new Names(state, opts.nameMode ?? 'real'),
    club,
    season,
    isCurrentSeason,
    leagueSize,
    relegationSpots: league?.relegationSpots ?? 3,
    expectedRank,
    finalRank,
    finalPoints,
    prevPosition: prevEntry?.position ?? null,
    titlesRecent,
    prevChampionClubId,
    trajectory,
    worstRank: trajectory.length ? Math.max(...trajectory.map((t) => t.rank)) : null,
    bestRank: trajectory.length ? Math.min(...trajectory.map((t) => t.rank)) : null,
    leaguePlayed,
    leagueTotal,
    seasonFinished
  };
}

// ---------------------------------------------------------------------------
// Match material
// ---------------------------------------------------------------------------

interface MatchFacts {
  date: string;
  oppId: string;
  userGoals: number;
  oppGoals: number;
  competitionType: string;
  competitionName?: string;
  round?: number;
  scorers?: Fixture['goalScorers'];
  isHome?: boolean;
  fixtureId?: string;
  ledgerId?: string;
}

function matchMaterial(
  ctx: SeasonContext,
  f: MatchFacts,
  streakBefore: { winless: number; unbeaten: number; losing: number; winning: number },
  prevMeeting?: Material['prevMeeting']
): Material {
  const { names, club, state } = ctx;
  const opp = state.clubs[f.oppId];
  const result: 'W' | 'D' | 'L' = f.userGoals > f.oppGoals ? 'W' : f.userGoals < f.oppGoals ? 'L' : 'D';
  const margin = Math.abs(f.userGoals - f.oppGoals);
  const totalGoals = f.userGoals + f.oppGoals;
  const derby = areArchRivals(state.clubs, club.id, f.oppId) || (!!opp && opp.city === club.city);
  const tags = new Set<string>();
  if (derby) tags.add('derby');
  if (f.competitionType === 'cup') tags.add('cup');
  if (f.competitionType === 'ucl' || f.competitionType === 'uel' || f.competitionType === 'uecl') tags.add('europe');
  if (f.competitionName && /决赛|Final/.test(f.competitionName) && !/半决赛|Semi|1\/4|Quarter/.test(f.competitionName)) tags.add('final');

  // Goal sequence analysis: late winner, comeback, collapse.
  let lateWinner = false;
  let comeback = false;
  let thrownLead = false;
  let lateEqualiser = false;
  const userScorerNames: { name: BiText; minute: number; playerId: string }[] = [];
  const goalSequence: NonNullable<Material['goalSequence']> = [];
  if (f.scorers && f.scorers.length > 0) {
    const seq = [...f.scorers].sort((a, b) => a.minute - b.minute);
    for (const g of seq) {
      goalSequence.push({
        minute: g.minute,
        scorer: names.playerById(g.playerId, g.playerName),
        isUserGoal: g.clubId === club.id
      });
    }
    let u = 0;
    let o = 0;
    let trailed = false;
    let led = false;
    for (const g of seq) {
      if (g.clubId === club.id) {
        u += 1;
        userScorerNames.push({
          name: names.playerById(g.playerId, g.playerName),
          minute: g.minute,
          playerId: g.playerId
        });
        if (g.minute >= 85 && result === 'W' && u === o + 1) lateWinner = true;
        if (g.minute >= 85 && result === 'D' && u === o) lateEqualiser = true;
      } else {
        o += 1;
      }
      if (u < o) trailed = true;
      if (u > o) led = true;
    }
    comeback = trailed && result === 'W';
    thrownLead = led && result === 'L';
  }
  if (lateWinner) tags.add('late_winner');
  if (lateEqualiser) tags.add('late_equaliser');
  if (comeback) tags.add('comeback_win');
  if (thrownLead) tags.add('thrown_lead');
  if (result === 'W' && streakBefore.losing >= 3) tags.add('streak_breaker');
  if (result === 'W' && streakBefore.winless >= 5) tags.add('streak_breaker');
  if (result === 'L' && streakBefore.unbeaten >= 6) tags.add('run_ended');

  const repDiff = (opp?.reputation ?? 70) - club.reputation;
  const upset = result === 'W' && repDiff >= 8;
  const shockLoss = result === 'L' && repDiff <= -10;
  if (upset) tags.add('upset');
  if (shockLoss) tags.add('shock_loss');
  if (f.oppId === ctx.prevChampionClubId && result === 'W') tags.add('beat_champion');

  // --- drama factors ---
  let rarity = 0.7;
  if (margin >= 4) rarity += 0.9;
  else if (margin === 3) rarity += 0.5;
  if (totalGoals >= 6) rarity += 0.7;
  else if (totalGoals >= 5) rarity += 0.4;
  if (lateWinner || lateEqualiser) rarity += 0.9;
  if (comeback) rarity += 0.8;
  if (tags.has('final')) rarity += 1.0;
  if (result === 'W' && f.oppGoals === 0 && repDiff >= 5) rarity += 0.4;

  let stakes = 0.8;
  if (f.competitionType === 'cup') stakes += 0.5;
  if (tags.has('europe')) stakes += 0.6;
  if (tags.has('final')) stakes += 1.2;
  if (derby) stakes += 0.9;
  if (f.competitionType === 'friendly') stakes = 0.3;
  // Late-season league matches carry the table with them.
  if (f.competitionType === 'league' && f.round !== undefined) {
    const totalRounds = (ctx.leagueSize - 1) * 2;
    if (totalRounds > 0 && f.round / totalRounds >= 0.85) stakes += 0.7;
    else if (totalRounds > 0 && f.round / totalRounds >= 0.7) stakes += 0.35;
  }
  if (f.oppId === ctx.prevChampionClubId) stakes += 0.4;

  let reversal = 0.8;
  if (comeback) reversal += 1.1;
  if (lateWinner) reversal += 0.9;
  if (lateEqualiser) reversal += 0.6;
  if (thrownLead) reversal += 0.9;
  if (upset) reversal += Math.min(1.2, repDiff / 12);
  if (shockLoss) reversal += 0.8;
  if (tags.has('streak_breaker')) reversal += 0.8;
  if (tags.has('run_ended')) reversal += 0.7;
  if (result === 'D' && Math.abs(repDiff) < 5) reversal -= 0.25;

  const drama = computeDramaScore({ rarity, stakes, reversal });
  const us = names.club(club, true);
  const them = names.clubById(f.oppId, true);
  const comp = compLabel(f.competitionType);
  const verb: BiText =
    result === 'W'
      ? lateWinner
        ? bi('绝杀', 'stun')
        : comeback
          ? bi('逆转', 'come from behind to beat')
          : margin >= 4
            ? bi('大胜', 'thrash')
            : bi('击败', 'beat')
      : result === 'L'
        ? margin >= 4
          ? bi('惨败于', 'are thrashed by')
          : bi('不敌', 'lose to')
        : bi('战平', 'draw with');
  const headline = bi(
    `${us.zh} ${f.userGoals}-${f.oppGoals} ${verb.zh}${them.zh}${derby ? '（德比）' : ''}`,
    `${us.en} ${f.userGoals}-${f.oppGoals} — ${verb.en} ${them.en}${derby ? ' (derby)' : ''}`
  );
  const scorerText =
    userScorerNames.length > 0
      ? bi(
          `进球：${userScorerNames.map((s) => `${s.name.zh} ${s.minute}'`).join('、')}`,
          `Goals: ${userScorerNames.map((s) => `${s.name.en} ${s.minute}'`).join(', ')}`
        )
      : undefined;
  const detailParts: BiText[] = [comp];
  if (scorerText) detailParts.push(scorerText);
  if (tags.has('streak_breaker'))
    detailParts.push(
      bi(
        `终结了此前 ${Math.max(streakBefore.losing, streakBefore.winless)} 场不胜`,
        `Ended a run of ${Math.max(streakBefore.losing, streakBefore.winless)} without a win`
      )
    );

  return {
    id: f.ledgerId ?? `fixture:${f.fixtureId}`,
    date: f.date,
    kind: 'match',
    drama,
    beat: {
      id: f.ledgerId ?? `fixture:${f.fixtureId}`,
      date: f.date,
      kind: 'match',
      headline,
      detail: bi(detailParts.map((p) => p.zh).join('；'), detailParts.map((p) => p.en).join('; ')),
      scoreText: `${f.userGoals}-${f.oppGoals}`,
      dramaScore: drama
    },
    result,
    oppId: f.oppId,
    userGoals: f.userGoals,
    oppGoals: f.oppGoals,
    competitionType: f.competitionType,
    playerIds: userScorerNames.map((s) => s.playerId),
    tags,
    isHome: f.isHome,
    polarity: result === 'W' ? 1 : result === 'L' ? -1 : 0,
    goalSequence: goalSequence.length ? goalSequence : undefined,
    streakBefore,
    prevMeeting,
    round: f.round
  };
}

// ---------------------------------------------------------------------------
// Ledger material (non-match beats + matches without a surviving fixture)
// ---------------------------------------------------------------------------

function ledgerMaterial(ctx: SeasonContext, ev: WorldEvent): Material | null {
  const { names, club, state } = ctx;
  const data = ev.data ?? {};
  const playerId = ev.playerIds[0];
  const player = playerId ? state.players[playerId] : undefined;
  const pName = names.playerById(
    playerId,
    typeof data.playerName === 'string' ? data.playerName : undefined,
    typeof data.playerNameEn === 'string' ? data.playerNameEn : undefined
  );
  const fee = typeof data.fee === 'number' ? data.fee : 0;
  const tags = new Set<string>();
  let headline: BiText;
  let detail: BiText | undefined;
  let factors: DramaFactors;
  let polarity: Material['polarity'] = 0;
  let isDecision = false;

  switch (ev.type) {
    case 'transfer': {
      isDecision = true;
      const otherClubId = ev.clubIds.find((id) => id !== club.id);
      const other = names.clubById(otherClubId, true);
      if (data.direction === 'out') {
        const wasCaptain = data.wasCaptain === true;
        if (wasCaptain) tags.add('captain_sold');
        tags.add('sale');
        headline = wasCaptain
          ? bi(`队长 ${pName.zh} 被出售至${other.zh}`, `Captain ${pName.en} sold to ${other.en}`)
          : bi(`${pName.zh} 转会离开，前往${other.zh}`, `${pName.en} departs for ${other.en}`);
        detail = bi(
          `${dateLabel(ev.date).zh}${fee > 0 ? ` · 转会费 ${formatMoney(fee)}` : ''}`,
          `${dateLabel(ev.date).en}${fee > 0 ? ` · fee ${formatMoney(fee)}` : ''}`
        );
        factors = {
          rarity: wasCaptain ? 2.4 : fee >= 40_000_000 ? 1.8 : 1.0,
          stakes: wasCaptain ? 2.2 : 1.2,
          reversal: wasCaptain ? 1.8 : 1.0
        };
        polarity = wasCaptain ? -1 : 0;
      } else if (data.direction === 'in') {
        tags.add('signing');
        headline = bi(`${pName.zh} 加盟${names.club(club, true).zh}`, `${pName.en} signs for ${names.club(club, true).en}`);
        detail = bi(
          `${dateLabel(ev.date).zh}${fee > 0 ? ` · 转会费 ${formatMoney(fee)}` : ''}`,
          `${dateLabel(ev.date).en}${fee > 0 ? ` · fee ${formatMoney(fee)}` : ''}`
        );
        factors = {
          rarity: fee >= 50_000_000 ? 2.0 : fee >= 25_000_000 ? 1.5 : 1.0,
          stakes: 1.4,
          reversal: 1.1
        };
        polarity = 1;
      } else {
        // AI-to-AI deal that merely involves our club in passing: skip unless big.
        if (fee < 40_000_000) return null;
        headline = bi(`转会市场震动：${pName.zh} 以 ${formatMoney(fee)} 成交`, `Market shock: ${pName.en} moves for ${formatMoney(fee)}`);
        factors = { rarity: 1.4, stakes: 0.8, reversal: 1.0 };
      }
      break;
    }
    case 'injury': {
      const days = typeof data.days === 'number' ? data.days : 0;
      if (days < 10 && ev.importance < 2) return null;
      tags.add('injury');
      headline = bi(`${pName.zh} 受伤，预计缺阵 ${days} 天`, `${pName.en} injured, out ~${days} days`);
      detail = bi(dateLabel(ev.date).zh, dateLabel(ev.date).en);
      factors = {
        rarity: days >= 60 ? 2.0 : days >= 28 ? 1.6 : 1.0,
        stakes: player && player.ca >= 150 ? 2.0 : 1.2,
        reversal: 1.4
      };
      polarity = -1;
      break;
    }
    case 'youth': {
      isDecision = true;
      tags.add('youth_promotion');
      headline = bi(`青训提拔：${pName.zh} 升入一线队`, `Academy promotion: ${pName.en} called up`);
      detail = bi(dateLabel(ev.date).zh, dateLabel(ev.date).en);
      factors = { rarity: 1.8, stakes: 1.1, reversal: 1.2 };
      polarity = 1;
      break;
    }
    case 'interaction': {
      const topic = typeof data.topic === 'string' ? data.topic : '';
      const topicLabel: Record<string, BiText> = {
        praise: bi('当面肯定', 'face-to-face praise'),
        encourage: bi('谈心鼓励', 'a heart-to-heart'),
        promise: bi('许下承诺', 'a promise made'),
        criticise: bi('严厉批评', 'a dressing-down'),
        warn: bi('发出警告', 'a warning issued')
      };
      // A routine chat with no recorded subject is not a story beat.
      if (!topicLabel[topic] || ev.importance < 2) return null;
      const tl = topicLabel[topic];
      isDecision = true;
      tags.add('talk');
      headline = bi(`你与 ${pName.zh} 的${tl.zh}`, `Your ${tl.en} with ${pName.en}`);
      detail = bi(dateLabel(ev.date).zh, dateLabel(ev.date).en);
      factors = { rarity: 1.2, stakes: 0.9, reversal: 1.1 };
      break;
    }
    case 'press': {
      isDecision = true;
      tags.add('press');
      const quoted = ev.summary.replace(/^Press conference \([^)]*\):\s*/, '');
      // Only a stance the press actually picked up (topic-tagged) earns
      // a place; routine answers are not documentary material.
      if (ev.importance < 2 || quoted.trim().length < 4) return null;
      headline = bi(`发布会上，你说：「${names.freeText(quoted)}」`, `At the press conference, you said: "${names.freeText(quoted)}"`);
      detail = bi(dateLabel(ev.date).zh, dateLabel(ev.date).en);
      factors = { rarity: 1.1, stakes: ev.importance >= 2 ? 1.3 : 0.8, reversal: 1.0 };
      break;
    }
    case 'board': {
      // A board beat must say what was decided and what followed.
      // Ledger rows without that content (old saves, routine faction
      // bookkeeping) are excluded rather than padded into the film.
      const decision = typeof data.decision === 'string' ? data.decision : '';
      const decisionText = typeof data.decisionText === 'string' ? data.decisionText : '';
      const outcomeText = typeof data.outcomeText === 'string' ? data.outcomeText : '';
      const amount = typeof data.amount === 'number' ? data.amount : 0;
      isDecision = true;
      tags.add('board');
      if (decisionText) {
        headline = bi(
          `董事会会议：你选择「${names.freeText(decisionText)}」`,
          `Board meeting: you chose "${names.freeText(decisionText)}"`
        );
        detail = bi(
          `${dateLabel(ev.date).zh}${outcomeText ? ` · ${names.freeText(outcomeText)}` : ''}`,
          `${dateLabel(ev.date).en}${outcomeText ? ` · ${names.freeText(outcomeText)}` : ''}`
        );
      } else if (decision === 'refuse_sale') {
        headline = bi(
          `你拒绝了董事会出售 ${pName.zh} 的要求`,
          `You refused the board's demand to sell ${pName.en}`
        );
        detail = bi(
          `${dateLabel(ev.date).zh} · 财务派支持下降，主席派态度不变`,
          `${dateLabel(ev.date).en} · finance support fell; the chairman's stance was unchanged`
        );
      } else if (decision === 'accept_sale_demand') {
        headline = bi(
          `董事会施压之下，${pName.zh} 被挂牌出售`,
          `Under board pressure, ${pName.en} was transfer-listed`
        );
        detail = bi(
          `${dateLabel(ev.date).zh}${amount > 0 ? ` · 标价约 ${formatMoney(amount)}` : ''}`,
          `${dateLabel(ev.date).en}${amount > 0 ? ` · listed at around ${formatMoney(amount)}` : ''}`
        );
      } else if (decision === 'sale_demand') {
        headline = bi(
          `董事会财务派要求出售 ${pName.zh} 回补现金流`,
          `The finance faction demanded ${pName.en} be sold to shore up cash`
        );
        detail = bi(dateLabel(ev.date).zh, dateLabel(ev.date).en);
      } else if (decision === 'signing' || decision === 'sale' || decision === 'renewal') {
        headline =
          decision === 'signing'
            ? bi(`董事会为签下 ${pName.zh} 亮了绿灯`, `The board backed the signing of ${pName.en}`)
            : decision === 'sale'
              ? bi(`董事会批准出售 ${pName.zh}`, `The board approved the sale of ${pName.en}`)
              : bi(`董事会批准与 ${pName.zh} 续约`, `The board approved a new contract for ${pName.en}`);
        detail = bi(
          `${dateLabel(ev.date).zh}${amount > 0 ? ` · ${formatMoney(amount)}` : ''}`,
          `${dateLabel(ev.date).en}${amount > 0 ? ` · ${formatMoney(amount)}` : ''}`
        );
      } else {
        return null;
      }
      factors = { rarity: 1.5, stakes: 1.7, reversal: 1.1 };
      break;
    }
    case 'fans': {
      tags.add('fans');
      if (data.kind !== 'captain_sale_echo') return null;
      headline = bi(
        `队长离队一周，看台上仍有 ${pName.zh} 的横幅`,
        `A week after the captain left, banners for ${pName.en} were still in the stands`
      );
      detail = bi(dateLabel(ev.date).zh, dateLabel(ev.date).en);
      factors = { rarity: 1.4, stakes: 1.0, reversal: 1.2 };
      polarity = data.kind === 'captain_sale_echo' ? -1 : 0;
      break;
    }
    case 'milestone':
    case 'contract':
      // No structured content is recorded for these types; quoting the
      // raw ledger summary would put untranslated bookkeeping on screen.
      return null;
    default:
      return null;
  }

  const drama = computeDramaScore(factors) * (0.8 + ev.importance * 0.2);
  const rounded = Math.round(drama * 10) / 10;
  return {
    id: ev.id,
    date: ev.date,
    kind: ev.type,
    drama: rounded,
    beat: {
      id: ev.id,
      date: ev.date,
      kind: ev.type,
      headline,
      detail,
      dramaScore: rounded,
      isDecision
    },
    playerIds: ev.playerIds,
    tags,
    polarity
  };
}

function collectMaterial(ctx: SeasonContext): Material[] {
  const { state, club, season } = ctx;
  const ledger = (state.worldEvents ?? []).filter(
    (ev) => ev.season === season && ev.clubIds.includes(club.id)
  );
  const ledgerMatches = ledger.filter((ev) => ev.type === 'match');

  // Fixture-derived match facts (current season only; past seasons' fixtures
  // have been recycled, the ledger carries those matches instead).
  const facts: MatchFacts[] = [];
  const usedLedgerMatchIds = new Set<string>();
  if (ctx.isCurrentSeason) {
    for (const f of state.fixtures) {
      if (!f.played || f.homeGoals === undefined || f.awayGoals === undefined) continue;
      if (f.homeClubId !== club.id && f.awayClubId !== club.id) continue;
      if (f.competitionType === 'friendly') continue;
      const isHome = f.homeClubId === club.id;
      const oppId = isHome ? f.awayClubId : f.homeClubId;
      const ledgerTwin = ledgerMatches.find(
        (ev) => ev.date === f.date && ev.clubIds.includes(oppId) && !usedLedgerMatchIds.has(ev.id)
      );
      if (ledgerTwin) usedLedgerMatchIds.add(ledgerTwin.id);
      facts.push({
        date: f.date,
        oppId,
        userGoals: isHome ? f.homeGoals : f.awayGoals,
        oppGoals: isHome ? f.awayGoals : f.homeGoals,
        competitionType: f.competitionType,
        competitionName: f.competitionName,
        round: f.round,
        scorers: f.goalScorers,
        isHome,
        fixtureId: f.id,
        ledgerId: ledgerTwin?.id
      });
    }
  }
  for (const ev of ledgerMatches) {
    if (usedLedgerMatchIds.has(ev.id)) continue;
    const oppId = ev.clubIds.find((id) => id !== club.id);
    const userGoals = typeof ev.data?.userGoals === 'number' ? ev.data.userGoals : null;
    const oppGoals = typeof ev.data?.oppGoals === 'number' ? ev.data.oppGoals : null;
    if (!oppId || userGoals === null || oppGoals === null) continue;
    if (ev.data?.competitionType === 'friendly') continue;
    facts.push({
      date: ev.date,
      oppId,
      userGoals,
      oppGoals,
      competitionType: typeof ev.data?.competitionType === 'string' ? ev.data.competitionType : 'league',
      ledgerId: ev.id
    });
  }

  facts.sort((a, b) => a.date.localeCompare(b.date));
  const materials: Material[] = [];
  let losing = 0;
  let winless = 0;
  let unbeaten = 0;
  let winning = 0;
  const lastMeetingByOpp = new Map<string, NonNullable<Material['prevMeeting']>>();
  for (const f of facts) {
    const m = matchMaterial(ctx, f, { winless, unbeaten, losing, winning }, lastMeetingByOpp.get(f.oppId));
    materials.push(m);
    lastMeetingByOpp.set(f.oppId, { date: f.date, userGoals: f.userGoals, oppGoals: f.oppGoals });
    if (m.result === 'W') {
      winning += 1;
      unbeaten += 1;
      losing = 0;
      winless = 0;
    } else if (m.result === 'L') {
      losing += 1;
      winless += 1;
      winning = 0;
      unbeaten = 0;
    } else {
      winless += 1;
      unbeaten += 1;
      losing = 0;
      winning = 0;
    }
  }

  for (const ev of ledger) {
    if (ev.type === 'match') continue;
    const m = ledgerMaterial(ctx, ev);
    if (m) materials.push(m);
  }

  return materials.sort((a, b) => a.date.localeCompare(b.date) || b.drama - a.drama);
}

// ---------------------------------------------------------------------------
// Story-sifting: cross-event patterns a single beat cannot tell alone
// ---------------------------------------------------------------------------

function detectThreads(ctx: SeasonContext, materials: Material[]): DocumentaryThread[] {
  const { names, club } = ctx;
  const threads: DocumentaryThread[] = [];
  const matches = materials.filter((m) => m.kind === 'match');
  const us = names.club(club, true);

  // Longest unbeaten / winning run.
  let bestRun: Material[] = [];
  let curRun: Material[] = [];
  for (const m of matches) {
    if (m.result !== 'L') curRun.push(m);
    else curRun = [];
    if (curRun.length > bestRun.length) bestRun = [...curRun];
  }
  if (bestRun.length >= 7) {
    threads.push({
      kind: 'unbeaten_run',
      title: bi('不败之师', 'The Unbeaten Run'),
      line: bi(
        `从 ${dateLabel(bestRun[0].date).zh} 到 ${dateLabel(bestRun[bestRun.length - 1].date).zh}，${us.zh} ${bestRun.length} 场不败（${bestRun.filter((m) => m.result === 'W').length} 胜 ${bestRun.filter((m) => m.result === 'D').length} 平），是本赛季最长的一段不败纪录。`,
        `From ${dateLabel(bestRun[0].date).en} to ${dateLabel(bestRun[bestRun.length - 1].date).en}, ${us.en} went ${bestRun.length} unbeaten (${bestRun.filter((m) => m.result === 'W').length} wins, ${bestRun.filter((m) => m.result === 'D').length} draws), their longest run of the season.`
      ),
      eventIds: bestRun.map((m) => m.id),
      chapter: 'climax'
    });
  }

  // Losing streak and the match that broke it.
  let losing: Material[] = [];
  let worstStreak: Material[] = [];
  let streakBreaker: Material | null = null;
  for (const m of matches) {
    if (m.result === 'L') {
      losing.push(m);
      if (losing.length > worstStreak.length) {
        worstStreak = [...losing];
        streakBreaker = null;
      }
    } else {
      if (m.result === 'W' && losing.length >= 3 && losing.length === worstStreak.length) {
        streakBreaker = m;
      }
      losing = [];
    }
  }
  if (worstStreak.length >= 4) {
    threads.push({
      kind: 'losing_streak',
      title: bi('至暗时刻', 'The Darkest Hour'),
      line: bi(
        `${dateLabel(worstStreak[0].date).zh}起，球队 ${worstStreak.length} 连败，期间只进 ${worstStreak.reduce((sum, m) => sum + (m.userGoals ?? 0), 0)} 球、失 ${worstStreak.reduce((sum, m) => sum + (m.oppGoals ?? 0), 0)} 球，排名一路下滑${streakBreaker ? `，直到 ${dateLabel(streakBreaker.date).zh} ${streakBreaker.beat.headline.zh} 才止住` : ''}。`,
        `${worstStreak.length} straight defeats from ${dateLabel(worstStreak[0].date).en}, scoring ${worstStreak.reduce((sum, m) => sum + (m.userGoals ?? 0), 0)} and conceding ${worstStreak.reduce((sum, m) => sum + (m.oppGoals ?? 0), 0)}, with the league position sliding throughout${streakBreaker ? `, until ${dateLabel(streakBreaker.date).en}: ${streakBreaker.beat.headline.en}` : ''}.`
      ),
      eventIds: [...worstStreak.map((m) => m.id), ...(streakBreaker ? [streakBreaker.id] : [])],
      chapter: 'valley'
    });
  }

  // Revenge fixture / bogey team / derby double, per opponent.
  const byOpp = new Map<string, Material[]>();
  for (const m of matches) {
    if (!m.oppId) continue;
    const arr = byOpp.get(m.oppId) ?? [];
    arr.push(m);
    byOpp.set(m.oppId, arr);
  }
  for (const [oppId, games] of byOpp) {
    if (games.length < 2) continue;
    const them = names.clubById(oppId, true);
    const first = games[0];
    const laterWin = games.slice(1).find((g) => g.result === 'W');
    const isDerby = games.some((g) => g.tags.has('derby'));
    if (first.result === 'L' && laterWin && ((first.oppGoals ?? 0) - (first.userGoals ?? 0) >= 2 || isDerby)) {
      threads.push({
        kind: 'revenge_fixture',
        title: bi('复仇之战', 'Revenge Served'),
        line: bi(
          `首回合 ${first.beat.headline.zh}。${dateLabel(laterWin.date).zh}再遇${them.zh}，${laterWin.beat.headline.zh}，把首回合的账算了回来。`,
          `The first meeting finished ${first.beat.headline.en}. In the rematch on ${dateLabel(laterWin.date).en} it was ${laterWin.beat.headline.en}.`
        ),
        eventIds: [first.id, laterWin.id],
        chapter: 'climax'
      });
    } else if (games.every((g) => g.result === 'L')) {
      threads.push({
        kind: 'bogey_team',
        title: bi('苦主', 'The Bogey Team'),
        line: bi(
          `本赛季两次面对${them.zh}都输了（${games.map((g) => g.beat.scoreText).join('、')}）。`,
          `Both meetings with ${them.en} this season ended in defeat (${games.map((g) => g.beat.scoreText).join(', ')}).`
        ),
        eventIds: games.map((g) => g.id),
        chapter: 'valley'
      });
    } else if (isDerby && games.every((g) => g.result === 'W')) {
      threads.push({
        kind: 'derby_double',
        title: bi('德比双杀', 'Derby Double'),
        line: bi(
          `本赛季德比双杀${them.zh}（${games.map((g) => g.beat.scoreText).join('、')}）。`,
          `A derby double over ${them.en} (${games.map((g) => g.beat.scoreText).join(', ')}).`
        ),
        eventIds: games.map((g) => g.id),
        chapter: 'climax'
      });
    }
  }

  // Signing / academy kid who then scored in a win: the decision pays off.
  for (const m of materials) {
    if (!m.tags.has('signing') && !m.tags.has('youth_promotion')) continue;
    const pid = m.playerIds[0];
    if (!pid) continue;
    const payoff = matches.find(
      (g) => g.date > m.date && g.result === 'W' && g.playerIds.includes(pid)
    );
    if (!payoff) continue;
    const pName = names.playerById(pid);
    const isYouth = m.tags.has('youth_promotion');
    threads.push({
      kind: isYouth ? 'youth_first_goal' : 'signing_payoff',
      title: isYouth ? bi('自家孩子的进球', 'One of Our Own Scores') : bi('引援回报', 'The Signing Pays Off'),
      line: isYouth
        ? bi(
            `${dateLabel(m.date).zh}升入一线队的 ${pName.zh}，在 ${dateLabel(payoff.date).zh} ${payoff.beat.headline.zh} 一战中进球。`,
            `${pName.en}, promoted on ${dateLabel(m.date).en}, scored in the ${payoff.beat.headline.en} win on ${dateLabel(payoff.date).en}.`
          )
        : bi(
            `新援 ${pName.zh} 很快打开进球账户：${dateLabel(payoff.date).zh} ${payoff.beat.headline.zh}，他取得进球。`,
            `New signing ${pName.en} opened his account quickly, scoring in ${payoff.beat.headline.en} on ${dateLabel(payoff.date).en}.`
          ),
      eventIds: [m.id, payoff.id],
      chapter: 'turning'
    });
  }

  // Captain sold: what happened next.
  const captainSale = materials.find((m) => m.tags.has('captain_sold'));
  if (captainSale) {
    const after = matches.filter((g) => g.date > captainSale.date).slice(0, 5);
    if (after.length >= 3) {
      const wins = after.filter((g) => g.result === 'W').length;
      const pName = names.playerById(captainSale.playerIds[0]);
      threads.push({
        kind: 'captain_sold_aftermath',
        title: bi('卖掉队长之后', 'After the Captain Left'),
        line: bi(
          `${dateLabel(captainSale.date).zh}，队长 ${pName.zh} 被出售。此后 ${after.length} 场比赛球队 ${wins} 胜 ${after.filter((g) => g.result === 'D').length} 平 ${after.filter((g) => g.result === 'L').length} 负——袖标换了人，战绩要重新证明。`,
          `Captain ${pName.en} was sold on ${dateLabel(captainSale.date).en}. The next ${after.length} matches brought ${wins} win(s), ${after.filter((g) => g.result === 'D').length} draw(s) and ${after.filter((g) => g.result === 'L').length} defeat(s) — a new armband, and results to prove all over again.`
        ),
        eventIds: [captainSale.id, ...after.map((g) => g.id)],
        chapter: 'turning'
      });
    }
  }

  // Late-goal habit.
  const lateGoals = matches.filter((m) => m.tags.has('late_winner') || m.tags.has('late_equaliser'));
  if (lateGoals.length >= 3) {
    threads.push({
      kind: 'late_goal_habit',
      title: bi('绝杀体质', 'Late, Late Shows'),
      line: bi(
        `本赛季 ${us.zh} 有 ${lateGoals.length} 次在第 85 分钟后进球改写比分。`,
        `${us.en} changed the scoreline with goals after the 85th minute ${lateGoals.length} times this season.`
      ),
      eventIds: lateGoals.map((m) => m.id),
      chapter: 'climax'
    });
  }

  // Home fortress.
  const homeGames = matches.filter((m) => m.isHome === true && m.competitionType === 'league');
  if (homeGames.length >= 8) {
    const homeLosses = homeGames.filter((m) => m.result === 'L').length;
    if (homeLosses <= 1) {
      threads.push({
        kind: 'home_fortress',
        title: bi('主场堡垒', 'The Fortress'),
        line: bi(
          `到目前为止联赛主场 ${homeGames.length} 场仅输 ${homeLosses} 场，主场是球队拿分的主要来源。`,
          `So far just ${homeLosses} home league defeat(s) in ${homeGames.length}; home form has carried the points total.`
        ),
        eventIds: homeGames.map((m) => m.id),
        chapter: 'aftermath'
      });
    }
  }

  // Key injury, team response.
  const bigInjury = materials.find((m) => m.tags.has('injury') && m.drama >= 4);
  if (bigInjury) {
    const after = matches.filter((g) => g.date > bigInjury.date).slice(0, 4);
    if (after.length >= 3 && after.every((g) => g.result !== 'L')) {
      const pName = names.playerById(bigInjury.playerIds[0]);
      threads.push({
        kind: 'injury_response',
        title: bi('没有他，也要赢', 'Winning Without Him'),
        line: bi(
          `${pName.zh} 受伤缺阵期间，球队 ${after.length} 场不败。`,
          `While ${pName.en} was out injured, the team went ${after.length} unbeaten.`
        ),
        eventIds: [bigInjury.id, ...after.map((g) => g.id)],
        chapter: 'turning'
      });
    }
  }

  // Rank by narrative value, not raw event count: a signing paying off
  // (2 events) outranks a bogey team (2 events) and must not be crowded
  // out by a 13-match losing streak.
  const KIND_WEIGHT: Record<string, number> = {
    losing_streak: 10,
    captain_sold_aftermath: 9,
    signing_payoff: 8,
    youth_first_goal: 8,
    revenge_fixture: 8,
    derby_double: 7,
    unbeaten_run: 7,
    injury_response: 6,
    late_goal_habit: 5,
    home_fortress: 4,
    bogey_team: 3
  };
  const KIND_CAP: Record<string, number> = { revenge_fixture: 2, bogey_team: 1 };
  const perKind = new Map<string, number>();
  const diversified = threads.filter((t) => {
    const cap = KIND_CAP[t.kind] ?? 99;
    const seen = perKind.get(t.kind) ?? 0;
    perKind.set(t.kind, seen + 1);
    return seen < cap;
  });
  return diversified
    .sort(
      (a, b) =>
        (KIND_WEIGHT[b.kind] ?? 1) + Math.min(b.eventIds.length, 5) -
        ((KIND_WEIGHT[a.kind] ?? 1) + Math.min(a.eventIds.length, 5))
    )
    .slice(0, 6);
}

// ---------------------------------------------------------------------------
// Narrative arc matching
// ---------------------------------------------------------------------------

export interface ArcInputs {
  leagueSize: number;
  finalRank: number | null;
  worstRank: number | null;
  bestRank: number | null;
  earlyRank: number | null;
  lateRank: number | null;
  expectedRank: number;
  prevPosition: number | null;
  titlesRecent: number;
  relegationSpots: number;
  youthPromotions: number;
  soldCaptain: boolean;
  /** Share of squad minutes played by U23s, 0..1 (0 when unknown). */
  u23MinutesShare: number;
  avgAge: number | null;
  beatChampion: boolean;
  /** 0..3 strength of revenge patterns found in the material. */
  revengeSignal: number;
  materialCount: number;
  playedMatches: number;
}

export function matchDocumentaryArc(inputs: ArcInputs): {
  arc: DocumentaryArcKind;
  scores: Record<DocumentaryArcKind, number>;
  degraded: boolean;
} {
  const n = Math.max(inputs.leagueSize, 2);
  const fin = inputs.finalRank ?? inputs.expectedRank;
  const worst = inputs.worstRank ?? fin;
  const best = inputs.bestRank ?? fin;
  const early = inputs.earlyRank ?? fin;
  const late = inputs.lateRank ?? fin;
  const dropLine = n - inputs.relegationSpots;

  let comeback =
    Math.max(0, worst - fin) * 1.2 +
    Math.max(0, early - late) * 0.8 +
    (worst > dropLine ? 6 : 0) +
    (fin <= dropLine ? 3 : -8);
  if (worst - fin < 4) comeback *= 0.3;

  let collapse =
    Math.max(0, fin - best) * 1.2 +
    Math.max(0, late - early) * 0.8 +
    (best <= 4 ? 4 : 0) +
    (fin > dropLine ? 6 : 0);
  if (fin - best < 4) collapse *= 0.3;

  let dynasty = 0;
  if (fin === 1) dynasty = 9 + inputs.titlesRecent * 6 + (inputs.prevPosition === 1 ? 6 : 0);
  else if (fin <= 2 && inputs.titlesRecent >= 2) dynasty = 8;
  // A first title from nowhere is a dark-horse story, not a dynasty.
  if (fin === 1 && inputs.titlesRecent === 0 && inputs.expectedRank >= 6) dynasty *= 0.4;

  let darkHorse =
    Math.max(0, inputs.expectedRank - fin) * 1.4 +
    (fin <= 4 ? 5 : fin <= 6 ? 2 : 0) +
    (inputs.expectedRank > n / 2 ? 3 : 0);
  if (inputs.expectedRank - fin < 4) darkHorse *= 0.3;

  let rebuild =
    inputs.youthPromotions * 2.5 +
    (inputs.soldCaptain ? 3 : 0) +
    inputs.u23MinutesShare * 10 +
    (inputs.avgAge !== null && inputs.avgAge <= 25.5 ? 3 : inputs.avgAge !== null && inputs.avgAge <= 26.5 ? 1 : 0) +
    (inputs.prevPosition !== null && fin < inputs.prevPosition ? 2 : 0);
  if (fin === 1) rebuild *= 0.4;

  const revenge = (inputs.beatChampion ? 7 : 0) + inputs.revengeSignal * 3;

  const scores: Record<DocumentaryArcKind, number> = {
    comeback: Math.round(comeback * 10) / 10,
    collapse: Math.round(collapse * 10) / 10,
    dynasty: Math.round(dynasty * 10) / 10,
    dark_horse: Math.round(darkHorse * 10) / 10,
    rebuild: Math.round(rebuild * 10) / 10,
    revenge: Math.round(revenge * 10) / 10,
    review: 4
  };

  const degraded = inputs.materialCount < 5 || inputs.playedMatches < 5;
  if (degraded) return { arc: 'review', scores, degraded };

  let bestArc: DocumentaryArcKind = 'review';
  let bestScore = scores.review;
  for (const kind of ['comeback', 'collapse', 'dynasty', 'dark_horse', 'rebuild', 'revenge'] as const) {
    if (scores[kind] > bestScore && scores[kind] >= 7) {
      bestScore = scores[kind];
      bestArc = kind;
    }
  }
  return { arc: bestArc, scores, degraded: false };
}

// ---------------------------------------------------------------------------
// Career serial: protagonist person-arcs across seasons
// ---------------------------------------------------------------------------

function buildProtagonists(ctx: SeasonContext, materials: Material[], teamMatches: number): DocumentaryPersonArc[] {
  const { state, club, names, season } = ctx;
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouth);
  if (squad.length === 0) return [];
  const captainId = club.tactics.captainId;
  const promotedIds = new Set(
    materials.filter((m) => m.tags.has('youth_promotion')).flatMap((m) => m.playerIds)
  );
  const signedIds = new Set(
    materials.filter((m) => m.tags.has('signing')).flatMap((m) => m.playerIds)
  );

  const scored = squad
    .map((p) => {
      const s = p.seasonStats;
      let score = s.appearances * 0.2 + s.goals * 1.2 + s.assists * 0.8;
      if (p.id === captainId) score += 14;
      if (promotedIds.has(p.id)) score += 10;
      if (signedIds.has(p.id) && s.goals >= 3) score += 6;
      if (p.age >= 34 && s.appearances >= 10) score += 6;
      if ((p.careerHistory?.length ?? 0) >= 4) score += 4;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return scored
    .map(({ p }) => {
    const name = names.player(p);
    const history = [...(p.careerHistory ?? [])].sort((a, b) => a.season - b.season);
    const atClub = history.filter(
      (h) => h.clubName === club.name || h.clubName === club.shortName
    );
    const seasonsAtClub = atClub.length;
    const degraded = history.length < 2;
    const s = p.seasonStats;
    const isCaptain = p.id === captainId;

    // Stage is judged against how much of the team's season he has
    // actually played — 17 appearances in a 16-round-old season is a
    // cornerstone, not a "轮换球员" (the old absolute 25-game bar
    // mislabelled exactly that).
    const share = teamMatches > 0 ? s.appearances / teamMatches : 0;
    let stage: BiText;
    if (isCaptain) stage = bi('队长', 'The Captain');
    else if (promotedIds.has(p.id)) stage = bi('青训出道', 'Academy Debut Season');
    else if (p.age >= 34 && share >= 0.4) stage = bi('老将', 'The Veteran');
    else if (s.goals + s.assists >= 8 && share >= 0.5) stage = bi('进攻核心', 'Attacking Cornerstone');
    else if (share >= 0.75 && p.age <= 23) stage = bi('新星主力', 'Breakthrough Starter');
    else if (share >= 0.75) stage = bi('绝对主力', 'Undroppable Starter');
    else if (share >= 0.5) stage = bi('主力球员', 'First-Team Regular');
    else if (share >= 0.3) stage = bi('轮换球员', 'Squad Player');
    else stage = bi('边缘球员', 'Fringe Player');

    // Person-arc, connected: role in this team -> how his season has
    // actually unfolded (goal timing from the match record, share of
    // the team's goals) -> the historical fact that gives it meaning
    // -> the open question (contract/status) only when it is open.
    // Each protagonist is told differently: the captain through
    // presence, the scorer through output, the veteran through years.
    const lines: BiText[] = [];
    const matchMaterials = materials.filter((m) => m.kind === 'match');
    const teamLeagueGoals = matchMaterials
      .filter((m) => m.competitionType === 'league')
      .reduce((sum, m) => sum + (m.userGoals ?? 0), 0);
    const hisGoalMatches = matchMaterials.filter((m) => m.playerIds.includes(p.id));
    const hisLeagueGoals = matchMaterials
      .filter((m) => m.competitionType === 'league')
      .reduce((sum, m) => sum + m.playerIds.filter((id) => id === p.id).length, 0);
    const statusZh = p.squadStatus;
    const statusEn =
      (
        {
          '明星球员': 'star player',
          '重要球员': 'key player',
          '常规首发': 'regular starter',
          '轮换': 'rotation player',
          '替补': 'squad player',
          '突破新星': 'breakthrough talent',
          '青训': 'academy player',
          '核心主力': 'core starter',
          '重要轮换': 'key rotation player',
          '替补球员': 'squad player',
          '未来新星': 'prospect for the future'
        } as Record<string, string>
      )[statusZh] ?? 'squad player';
    if (ctx.isCurrentSeason && s.appearances > 0) {
      if (isCaptain) {
        lines.push(
          bi(
            `${name.zh} 戴着袖标踢了 ${s.appearances} 场（${s.goals} 球 ${s.assists} 助攻），球队起伏的每一段他都在场上。`,
            `${name.en} has worn the armband through ${s.appearances} appearances (${s.goals} goals, ${s.assists} assists), present for every swing of the season.`
          )
        );
      } else if (s.goals + s.assists >= 8) {
        const shareZh =
          teamLeagueGoals > 0 && hisLeagueGoals > 0
            ? `，联赛进球占全队的 ${Math.round((hisLeagueGoals / teamLeagueGoals) * 100)}%`
            : '';
        const shareEn =
          teamLeagueGoals > 0 && hisLeagueGoals > 0
            ? `, ${Math.round((hisLeagueGoals / teamLeagueGoals) * 100)}% of the team's league goals`
            : '';
        lines.push(
          bi(
            `${name.zh} 是进攻端绕不开的人：${s.appearances} 场 ${s.goals} 球 ${s.assists} 助攻${shareZh}，队内定位「${statusZh}」。`,
            `${name.en} is the man the attack runs through: ${s.appearances} apps, ${s.goals} goals, ${s.assists} assists${shareEn}, a ${statusEn} in the squad hierarchy.`
          )
        );
      } else if (p.age >= 34) {
        lines.push(
          bi(
            `${p.age} 岁的${name.zh} 本赛季仍出场 ${s.appearances} 次，队内定位「${statusZh}」——这个年龄还能站稳轮换，本身就是一种答案。`,
            `At ${p.age}, ${name.en} has still made ${s.appearances} appearances as a ${statusEn} — holding a place at that age is its own answer.`
          )
        );
      } else {
        const roleZh =
          share >= 0.85
            ? '几乎场场都在'
            : share >= 0.65
              ? '是首发常客'
              : share >= 0.45
                ? '在轮换中站稳了位置'
                : '出场时间有限';
        const roleEn =
          share >= 0.85
            ? 'has been near ever-present'
            : share >= 0.65
              ? 'is a regular starter'
              : share >= 0.45
                ? 'has held a rotation place'
                : 'has had limited minutes';
        lines.push(
          bi(
            `${name.zh} 本赛季${roleZh}：${s.appearances} 场 ${s.goals} 球 ${s.assists} 助攻，队内定位「${statusZh}」。`,
            `${name.en} ${roleEn} this season: ${s.appearances} apps, ${s.goals} goals, ${s.assists} assists, a ${statusEn}.`
          )
        );
      }
      // Season trajectory from the goal record: when his goals came.
      if (hisGoalMatches.length >= 2 && s.goals >= 3) {
        const first = hisGoalMatches[0];
        const last = hisGoalMatches[hisGoalMatches.length - 1];
        const recent = matchMaterials.slice(-6);
        const recentGoals = recent.reduce(
          (sum, m) => sum + m.playerIds.filter((id) => id === p.id).length,
          0
        );
        if (recentGoals >= 3) {
          lines.push(
            bi(
              `他的进球来得越来越密：最近 ${recent.length} 场比赛打进 ${recentGoals} 球，最近一次是 ${dateLabel(last.date).zh} ${last.beat.headline.zh}。`,
              `His goals are coming thicker now: ${recentGoals} in the last ${recent.length} matches, most recently in ${last.beat.headline.en} on ${dateLabel(last.date).en}.`
            )
          );
        } else {
          lines.push(
            bi(
              `他的赛季进球从 ${dateLabel(first.date).zh} ${first.beat.headline.zh} 开始，最近一次进球是 ${dateLabel(last.date).zh}。`,
              `His scoring this season began in ${first.beat.headline.en} on ${dateLabel(first.date).en}; his latest goal came on ${dateLabel(last.date).en}.`
            )
          );
        }
      }
    }
    const pastSeasons = history.filter((h) => h.season !== season);
    const bestPast = [...pastSeasons].sort((a, b) => b.goals - a.goals)[0];
    if (bestPast && bestPast.goals >= 6 && ctx.isCurrentSeason && s.appearances > 0) {
      if (s.goals === bestPast.goals) {
        lines.push(
          bi(
            `他已经追平了自己此前单季最高的 ${bestPast.goals} 球（${bestPast.season} 赛季），再进一球就是生涯新高。`,
            `He has matched his previous best of ${bestPast.goals} goals in a season (${bestPast.season}); one more sets a career high.`
          )
        );
      } else if (s.goals > bestPast.goals) {
        lines.push(
          bi(
            `他已经超过了自己此前单季最高的 ${bestPast.goals} 球（${bestPast.season} 赛季），这是他进球最多的一个赛季。`,
            `He has already passed his previous best of ${bestPast.goals} goals in a season (${bestPast.season}); this is his most prolific year yet.`
          )
        );
      } else if (bestPast.goals - s.goals <= 5) {
        lines.push(
          bi(
            `他此前进球最多的赛季是 ${bestPast.season} 年的 ${bestPast.goals} 球，本季还差 ${bestPast.goals - s.goals} 球追平。`,
            `His best scoring season was ${bestPast.goals} goals in ${bestPast.season}; he is ${bestPast.goals - s.goals} short of matching it.`
          )
        );
      }
    } else if (seasonsAtClub >= 2) {
      const clubGoals = atClub.reduce((sum, h) => sum + h.goals, 0);
      lines.push(
        bi(
          `这是他在${names.club(club, true).zh}的第 ${seasonsAtClub + (ctx.isCurrentSeason ? 1 : 0)} 个赛季${clubGoals > 0 ? `，此前为球队打进 ${clubGoals} 球` : ''}，看台对他早已熟悉。`,
          `Season ${seasonsAtClub + (ctx.isCurrentSeason ? 1 : 0)} at ${names.club(club, true).en}${clubGoals > 0 ? `, with ${clubGoals} goals for the club before this year` : ''} — the stands know him well.`
        )
      );
    } else if (pastSeasons.length > 0 && seasonsAtClub === 0 && ctx.isCurrentSeason) {
      const last = pastSeasons[pastSeasons.length - 1];
      lines.push(
        bi(
          `上赛季他还在${names.clubString(last.clubName).zh}（${last.appearances} 场 ${last.goals} 球），本季是他在${names.club(club, true).zh}的第一年，适应期和证明期是同一件事。`,
          `Last season he was at ${names.clubString(last.clubName).en} (${last.appearances} apps, ${last.goals} goals); this first year at ${names.club(club, true).en} is both settling-in and audition.`
        )
      );
    }
    if (p.contractEndSeason <= season + 1 && share >= 0.45) {
      lines.push(
        bi(
          p.age >= 34
            ? `他的合同 ${p.contractEndSeason} 年到期；对 ${p.age} 岁的他来说，续约与否几乎等同于职业生涯的去向。`
            : `他的合同 ${p.contractEndSeason} 年到期，以他现在的定位，续约谈判不会拖太久。`,
          p.age >= 34
            ? `His contract runs to ${p.contractEndSeason}; at ${p.age}, renewal is close to a career decision.`
            : `His contract runs to ${p.contractEndSeason}; at his current standing, talks will not wait long.`
        )
      );
    }
    if (lines.length === 0 && pastSeasons.length > 0) {
      const thatSeason = pastSeasons.find((h) => h.season === season) ?? pastSeasons[pastSeasons.length - 1];
      lines.push(
        bi(
          `${thatSeason.season} 赛季他在${names.clubString(thatSeason.clubName).zh}出场 ${thatSeason.appearances} 次，打进 ${thatSeason.goals} 球。`,
          `In ${thatSeason.season} he made ${thatSeason.appearances} appearances and scored ${thatSeason.goals} goals for ${names.clubString(thatSeason.clubName).en}.`
        )
      );
    }
    return { playerId: p.id, name, stage, seasonsAtClub, lines, degraded };
    })
    .filter((person) => person.lines.length > 0);
}

// ---------------------------------------------------------------------------
// Chapter assembly
// ---------------------------------------------------------------------------

const CHAPTER_TITLES: Record<DocumentaryArcKind, Record<DocumentaryChapterKey, BiText>> = {
  comeback: {
    valley: bi('第一章 · 低谷开局', 'Chapter 1 · A Season Starts Badly'),
    turning: bi('第二章 · 止跌回升', 'Chapter 2 · Stopping the Slide'),
    climax: bi('第三章 · 爬坡之路', 'Chapter 3 · The Climb'),
    aftermath: bi('尾声 · 站稳之后', 'Epilogue · Standing Tall Again')
  },
  collapse: {
    valley: bi('第一章 · 高光开局', 'Chapter 1 · The Bright Start'),
    turning: bi('第二章 · 裂痕', 'Chapter 2 · The Cracks'),
    climax: bi('第三章 · 一路下滑', 'Chapter 3 · The Slide'),
    aftermath: bi('尾声 · 废墟与重建', 'Epilogue · Ruins and Rebuilding')
  },
  dynasty: {
    valley: bi('第一章 · 王座之下', 'Chapter 1 · Beneath the Throne'),
    turning: bi('第二章 · 卫冕之路', 'Chapter 2 · The Defence of the Crown'),
    climax: bi('第三章 · 加冕', 'Chapter 3 · The Coronation'),
    aftermath: bi('尾声 · 王朝延续', 'Epilogue · The Dynasty Endures')
  },
  dark_horse: {
    valley: bi('第一章 · 无人看好', 'Chapter 1 · Nobody Believed'),
    turning: bi('第二章 · 黑马成色', 'Chapter 2 · Proving It Real'),
    climax: bi('第三章 · 搅局者', 'Chapter 3 · The Spoilers'),
    aftermath: bi('尾声 · 新的坐标', 'Epilogue · A New Coordinate')
  },
  rebuild: {
    valley: bi('第一章 · 告别旧时代', 'Chapter 1 · Goodbye to the Old Era'),
    turning: bi('第二章 · 年轻人的赛季', 'Chapter 2 · The Young Ones\' Season'),
    climax: bi('第三章 · 成型', 'Chapter 3 · Taking Shape'),
    aftermath: bi('尾声 · 未来已来', 'Epilogue · The Future Is Here')
  },
  revenge: {
    valley: bi('第一章 · 旧账', 'Chapter 1 · The Old Debt'),
    turning: bi('第二章 · 磨刀', 'Chapter 2 · Sharpening the Blade'),
    climax: bi('第三章 · 复仇之夜', 'Chapter 3 · The Night of Revenge'),
    aftermath: bi('尾声 · 恩怨未了', 'Epilogue · Unfinished Business')
  },
  review: {
    valley: bi('第一章 · 赛季开局', 'Chapter 1 · The Season Begins'),
    turning: bi('第二章 · 中段进程', 'Chapter 2 · The Middle Stretch'),
    climax: bi('第三章 · 关键战役', 'Chapter 3 · Key Battles'),
    aftermath: bi('尾声 · 近况与展望', 'Epilogue · Where Things Stand')
  }
};

export interface DocumentaryWindow {
  key: DocumentaryChapterKey;
  /** League-match index range [start, end) this chapter covers. */
  start: number;
  end: number;
  fromDate: string;
  toDate: string;
}

/**
 * Select beats by narrative value, then assign them to chapters
 * STRICTLY by date. Chapters are contiguous time windows over the
 * league season, so a November defeat can never sit in an earlier
 * chapter than a November win that preceded it (the affinity-based
 * assignment did exactly that: "坠落" contained losses from after
 * the "逆袭之夜"). Polarity does not move a beat across time; the
 * paragraphs describe each window as it actually went.
 */
function selectAndAssignBeats(
  materials: Material[],
  chapterCount: 3 | 4
): {
  assigned: Record<DocumentaryChapterKey, Material[]>;
  windows: DocumentaryWindow[];
} {
  const assigned: Record<DocumentaryChapterKey, Material[]> = {
    valley: [],
    turning: [],
    climax: [],
    aftermath: []
  };
  const leagueMatches = materials
    .filter((m) => m.kind === 'match' && m.competitionType === 'league')
    .sort((a, b) => a.date.localeCompare(b.date));
  const allMatches = materials
    .filter((m) => m.kind === 'match')
    .sort((a, b) => a.date.localeCompare(b.date));
  const spine = leagueMatches.length >= 4 ? leagueMatches : allMatches;
  if (materials.length === 0 || spine.length === 0) return { assigned, windows: [] };

  // Editorial selection: a beat earns its place by narrative value.
  // No quota: a thin season produces a short film.
  const MATCH_TAGS = new Set([
    'derby', 'cup', 'europe', 'final', 'late_winner', 'late_equaliser',
    'comeback_win', 'thrown_lead', 'streak_breaker', 'run_ended',
    'upset', 'shock_loss', 'beat_champion'
  ]);
  const KIND_CAP: Record<string, number> = {
    injury: 2, press: 1, interaction: 1, board: 2, youth: 2, fans: 1
  };
  const marginOf = (m: Material) => (m.userGoals ?? 0) - (m.oppGoals ?? 0);
  const worstLoss = [...allMatches].filter((m) => m.result === 'L').sort((a, b) => marginOf(a) - marginOf(b))[0];
  const bestWin = [...allMatches].filter((m) => m.result === 'W').sort((a, b) => marginOf(b) - marginOf(a) || b.drama - a.drama)[0];
  const anchorIds = new Set([worstLoss?.id, bestWin?.id].filter(Boolean) as string[]);

  const eligible = materials.filter((m) => {
    if (m.kind !== 'match') return m.drama >= 1.2;
    if (anchorIds.has(m.id)) return true;
    if ([...m.tags].some((tag) => MATCH_TAGS.has(tag))) return m.drama >= 0.7;
    const margin = Math.abs((m.userGoals ?? 0) - (m.oppGoals ?? 0));
    const total = (m.userGoals ?? 0) + (m.oppGoals ?? 0);
    return margin >= 2 || total >= 5 || m.drama >= 1.2;
  });
  const byDrama = [...eligible].sort((a, b) => b.drama - a.drama);
  const selected = new Map<string, Material>();
  const perKind = new Map<string, number>();
  const perPersonKind = new Set<string>();
  for (const m of byDrama) {
    if (selected.size >= 14) break;
    const cap = m.kind === 'match' ? 10 : (KIND_CAP[m.kind] ?? 99);
    if ((perKind.get(m.kind) ?? 0) >= cap) continue;
    const personKey = m.playerIds[0] ? `${m.kind}:${m.playerIds[0]}` : null;
    if (personKey && m.kind !== 'transfer' && perPersonKind.has(personKey)) continue;
    selected.set(m.id, m);
    perKind.set(m.kind, (perKind.get(m.kind) ?? 0) + 1);
    if (personKey) perPersonKind.add(personKey);
  }
  for (const id of anchorIds) {
    const m = materials.find((x) => x.id === id);
    if (m && !selected.has(id) && selected.size < 14) selected.set(id, m);
  }

  // Contiguous chronological windows over the spine matches.
  const keys: DocumentaryChapterKey[] =
    chapterCount === 4
      ? ['valley', 'turning', 'climax', 'aftermath']
      : ['valley', 'turning', 'aftermath'];
  const windows: DocumentaryWindow[] = keys.map((key, i) => {
    const start = Math.floor((i * spine.length) / chapterCount);
    const end = Math.floor(((i + 1) * spine.length) / chapterCount);
    return {
      key,
      start,
      end: Math.max(end, start),
      fromDate: spine[Math.min(start, spine.length - 1)].date,
      toDate: spine[Math.max(start, Math.min(end, spine.length) - 1)].date
    };
  });
  const keyForDate = (date: string): DocumentaryChapterKey => {
    for (const w of windows) {
      if (date <= w.toDate) return w.key;
    }
    return windows[windows.length - 1].key;
  };
  for (const m of selected.values()) {
    assigned[keyForDate(m.date)].push(m);
  }
  // Cap each chapter's timeline at its five strongest beats (anchors
  // always kept); the paragraph carries the story, the list is evidence.
  for (const key of keys) {
    assigned[key].sort((a, b) => a.date.localeCompare(b.date));
    if (assigned[key].length > 6) {
      const keep = new Set(
        [...assigned[key]]
          .sort(
            (a, b) =>
              Number(anchorIds.has(b.id)) - Number(anchorIds.has(a.id)) || b.drama - a.drama
          )
          .slice(0, 6)
          .map((m) => m.id)
      );
      assigned[key] = assigned[key].filter((m) => keep.has(m.id));
    }
  }
  return { assigned, windows };
}

// ---------------------------------------------------------------------------
// Narrative paragraphs: connective tissue quoting concrete facts
// ---------------------------------------------------------------------------

interface NarrativeFacts {
  record: { w: number; d: number; l: number; gf: number; ga: number };
  topScorer: { name: BiText; goals: number } | null;
  decisions: Material[];
  worstLoss: Material | null;
  bestWin: Material | null;
  lastMatch: Material | null;
  firstMatch: Material | null;
}

function narrativeFacts(ctx: SeasonContext, materials: Material[]): NarrativeFacts {
  const matches = materials.filter((m) => m.kind === 'match' && m.competitionType === 'league');
  const allMatches = materials.filter((m) => m.kind === 'match');
  const record = { w: 0, d: 0, l: 0, gf: 0, ga: 0 };
  for (const m of matches) {
    if (m.result === 'W') record.w += 1;
    else if (m.result === 'D') record.d += 1;
    else record.l += 1;
    record.gf += m.userGoals ?? 0;
    record.ga += m.oppGoals ?? 0;
  }
  let topScorer: NarrativeFacts['topScorer'] = null;
  if (ctx.isCurrentSeason) {
    const squad = Object.values(ctx.state.players).filter(
      (p) => p.clubId === ctx.club.id && !p.isYouth
    );
    const best = [...squad].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
    if (best && best.seasonStats.goals > 0) {
      topScorer = { name: ctx.names.player(best), goals: best.seasonStats.goals };
    }
  }
  const margin = (m: Material) => (m.userGoals ?? 0) - (m.oppGoals ?? 0);
  return {
    record,
    topScorer,
    decisions: materials.filter((m) => m.beat.isDecision),
    worstLoss: [...allMatches].filter((m) => m.result === 'L').sort((a, b) => margin(a) - margin(b))[0] ?? null,
    bestWin: [...allMatches].filter((m) => m.result === 'W').sort((a, b) => margin(b) - margin(a) || b.drama - a.drama || b.date.localeCompare(a.date))[0] ?? null,
    lastMatch: allMatches[allMatches.length - 1] ?? null,
    firstMatch: allMatches[0] ?? null
  };
}


// ---------------------------------------------------------------------------
// Scene writing: a specific match night, told from its recorded facts
// (opponent, venue side, stakes, goal sequence), never from mood words.
// ---------------------------------------------------------------------------

/** Why this match mattered, from tags/streak/previous meeting only. */
function stakesLine(ctx: SeasonContext, m: Material): BiText | null {
  const them = ctx.names.clubById(m.oppId, true);
  if (m.tags.has('final'))
    return bi('这是一场决赛，输赢直接决定奖杯归属', 'a final, with the trophy decided on the night');
  if (m.tags.has('derby'))
    return bi(`这是与${them.zh}的德比，看台的情绪比积分更先到场`, `a derby against ${them.en}, where the stands feel it before the table does`);
  if (m.prevMeeting && m.prevMeeting.oppGoals - m.prevMeeting.userGoals >= 2 && m.result === 'W')
    return bi(
      `首回合曾 ${m.prevMeeting.userGoals}-${m.prevMeeting.oppGoals} 输给${them.zh}，这场是算账的机会`,
      `the first meeting had been lost ${m.prevMeeting.userGoals}-${m.prevMeeting.oppGoals}, so this was the chance to settle the account`
    );
  if (m.tags.has('beat_champion'))
    return bi(`对手是卫冕冠军${them.zh}`, `the opponents were the defending champions, ${them.en}`);
  if (m.tags.has('europe'))
    return bi('这是欧战之夜，容错率比联赛低得多', 'a European night, with far less margin for error than the league');
  if (m.tags.has('cup'))
    return bi('杯赛一场定胜负，没有次回合补救', 'a one-off cup tie with no second leg to repair it');
  const st = m.streakBefore;
  if (st && st.winless >= 5)
    return bi(
      `球队带着 ${st.winless} 场不胜走进这场比赛`,
      `the team walked in ${st.winless} matches without a win`
    );
  if (st && st.unbeaten >= 6)
    return bi(
      `球队带着 ${st.unbeaten} 场不败走进这场比赛`,
      `the team walked in unbeaten in ${st.unbeaten}`
    );
  return null;
}

/**
 * The goal sequence as prose: who scored, when, and what each goal did
 * to the score. Capped at the goals that changed the story (opener,
 * equalisers, go-ahead goals, the last one) so a 4-3 does not become a
 * list. Returns null when no scorer record survives — then the scene
 * quotes only the score, never an invented sequence.
 */
function goalSequenceLine(ctx: SeasonContext, m: Material): BiText | null {
  const seq = m.goalSequence;
  if (!seq || seq.length === 0) return null;
  const us = ctx.names.club(ctx.club, true);
  const them = ctx.names.clubById(m.oppId, true);
  let u = 0;
  let o = 0;
  const parts: { zh: string; en: string; key: boolean }[] = [];
  seq.forEach((g, i) => {
    const wasU = u;
    const wasO = o;
    if (g.isUserGoal) u += 1;
    else o += 1;
    const score = `${u}-${o}`;
    const last = i === seq.length - 1;
    let zh: string;
    let en: string;
    let key = false;
    if (i === 0) {
      key = true;
      zh = `第 ${g.minute} 分钟，${g.scorer.zh} 为${g.isUserGoal ? us.zh : them.zh}先拔头筹`;
      en = `${g.scorer.en} opened the scoring for ${g.isUserGoal ? us.en : them.en} in the ${g.minute}th minute`;
    } else if (u === o) {
      key = true;
      zh = `第 ${g.minute} 分钟，${g.scorer.zh} 把比分扳成 ${score}`;
      en = `${g.scorer.en} levelled it at ${score} in the ${g.minute}th minute`;
    } else if ((g.isUserGoal && u > o && wasU <= wasO) || (!g.isUserGoal && o > u && wasO <= wasU)) {
      key = true;
      zh = `第 ${g.minute} 分钟，${g.scorer.zh} 的进球让${g.isUserGoal ? us.zh : them.zh} ${score} 反超`;
      en = `${g.scorer.en} put ${g.isUserGoal ? us.en : them.en} ${score} in front in the ${g.minute}th minute`;
    } else if (last && Math.abs(u - o) === 1 && g.minute >= 80) {
      key = true;
      zh = `第 ${g.minute} 分钟，${g.scorer.zh} 打进决定胜负的一球，比分定格 ${score}`;
      en = `${g.scorer.en} settled it in the ${g.minute}th minute, ${score}`;
    } else if (Math.abs(u - o) >= 2 && Math.abs(wasU - wasO) < 2) {
      zh = `第 ${g.minute} 分钟，${g.scorer.zh} 将优势扩大到 ${score}`;
      en = `${g.scorer.en} stretched the lead to ${score} in the ${g.minute}th minute`;
    } else {
      zh = `第 ${g.minute} 分钟，${g.scorer.zh} 进球，比分 ${score}`;
      en = `${g.scorer.en} scored in the ${g.minute}th minute to make it ${score}`;
    }
    parts.push({ zh, en, key: key || last });
  });
  const chosen = parts.length <= 4 ? parts : parts.filter((part) => part.key).slice(0, 4);
  const use = chosen.length >= 2 ? chosen : parts.slice(0, 4);
  return bi(`${use.map((x) => x.zh).join('；')}。`, `${use.map((x) => x.en).join('; ')}.`);
}

/** One concrete match night: date, venue side, opponent, stakes, sequence. */
function sceneLine(ctx: SeasonContext, m: Material): BiText {
  const us = ctx.names.club(ctx.club, true);
  const them = ctx.names.clubById(m.oppId, true);
  const comp = compLabel(m.competitionType);
  const venueZh = m.isHome === true ? '主场' : m.isHome === false ? '客场' : '';
  const venueEn = m.isHome === true ? 'at home' : m.isHome === false ? 'away' : '';
  const stakes = stakesLine(ctx, m);
  const sequence = goalSequenceLine(ctx, m);
  const resultZh =
    m.result === 'W'
      ? `${us.zh} ${m.userGoals}-${m.oppGoals} 赢了下来`
      : m.result === 'L'
        ? `${us.zh} ${m.userGoals}-${m.oppGoals} 输掉了这场`
        : `双方 ${m.userGoals}-${m.oppGoals} 战平`;
  const resultEn =
    m.result === 'W'
      ? `${us.en} won it ${m.userGoals}-${m.oppGoals}`
      : m.result === 'L'
        ? `${us.en} lost it ${m.userGoals}-${m.oppGoals}`
        : `it finished ${m.userGoals}-${m.oppGoals}`;
  return bi(
    `${dateLabel(m.date).zh}，${venueZh}对阵${them.zh}（${comp.zh}）${stakes ? `——${stakes.zh}` : ''}。${sequence ? `${sequence.zh}` : ''}${resultZh}。`,
    `${dateLabel(m.date).en}, ${venueEn ? `${venueEn} ` : ''}against ${them.en} (${comp.en})${stakes ? ` — ${stakes.en}` : ''}. ${sequence ? `${sequence.en} ` : ''}${resultEn[0].toUpperCase()}${resultEn.slice(1)}.`
  );
}

/**
 * What observably followed a decision: the next league results, and —
 * when the decision was about a player — what that player then did.
 * Sequence is stated as sequence; causation is claimed only where the
 * player's own output is the link.
 */
function decisionConsequenceLine(
  ctx: SeasonContext,
  decision: Material,
  spine: Material[]
): BiText | null {
  const after = spine.filter((m) => m.date > decision.date).slice(0, 4);
  if (after.length < 3) return null;
  const rec = { w: 0, d: 0, l: 0 };
  for (const m of after) {
    if (m.result === 'W') rec.w += 1;
    else if (m.result === 'D') rec.d += 1;
    else rec.l += 1;
  }
  const pts = rec.w * 3 + rec.d;
  const pid = decision.playerIds[0];
  const pName = pid ? ctx.names.playerById(pid) : null;
  let playerZh = '';
  let playerEn = '';
  if (pid && pName && (decision.tags.has('signing') || decision.tags.has('youth_promotion'))) {
    const goalsAfter = spine
      .filter((m) => m.date > decision.date)
      .reduce((sum, m) => sum + m.playerIds.filter((id) => id === pid).length, 0);
    const firstGoal = spine.find((m) => m.date > decision.date && m.playerIds.includes(pid));
    if (goalsAfter > 0 && firstGoal) {
      playerZh = `${pName.zh} 此后在联赛打进 ${goalsAfter} 球，第一个进球出现在 ${dateLabel(firstGoal.date).zh} ${firstGoal.beat.headline.zh} 一战`;
      playerEn = `${pName.en} has since scored ${goalsAfter} league goal(s), the first in ${firstGoal.beat.headline.en} on ${dateLabel(firstGoal.date).en}`;
    } else {
      playerZh = `${pName.zh} 此后还没在联赛打开进球账户`;
      playerEn = `${pName.en} is still waiting for a first league goal since`;
    }
  } else if (pid && pName && decision.tags.has('captain_sold')) {
    playerZh = `没有${pName.zh}的更衣室要重新找到发声的人`;
    playerEn = `the dressing room had to find a new voice without ${pName.en}`;
  }
  return bi(
    `这个决定之后，球队接下来 ${after.length} 轮联赛 ${rec.w} 胜 ${rec.d} 平 ${rec.l} 负、拿到 ${pts} 分${playerZh ? `；${playerZh}` : ''}。`,
    `After that decision the next ${after.length} league matches brought ${rec.w}W ${rec.d}D ${rec.l}L and ${pts} points${playerEn ? `; ${playerEn}` : ''}.`
  );
}

function buildParagraphs(
  ctx: SeasonContext,
  arc: DocumentaryArcKind,
  degraded: boolean,
  facts: NarrativeFacts,
  threads: DocumentaryThread[],
  materials: Material[],
  windows: DocumentaryWindow[],
  assigned: Record<DocumentaryChapterKey, Material[]>
): Record<DocumentaryChapterKey, BiText[]> {
  const { names, club, season } = ctx;
  const us = names.club(club, true);
  const usFull = names.club(club);
  const fin = ctx.finalRank;
  const worst = ctx.worstRank;
  const best = ctx.bestRank;
  const finished = ctx.seasonFinished;
  const paras: Record<DocumentaryChapterKey, BiText[]> = {
    valley: [],
    turning: [],
    climax: [],
    aftermath: []
  };
  const recordText = bi(
    `联赛 ${facts.record.w} 胜 ${facts.record.d} 平 ${facts.record.l} 负，进 ${facts.record.gf} 球失 ${facts.record.ga} 球`,
    `${facts.record.w}W ${facts.record.d}D ${facts.record.l}L in the league, ${facts.record.gf} scored, ${facts.record.ga} conceded`
  );

  if (degraded) {
    // Honest degradation: not enough happened (or not enough was
    // recorded) to sustain chapters. Data + a short note, nothing else.
    paras.valley.push(
      bi(
        `${usFull.zh} ${season} 赛季回顾：${recordText.zh}${fin !== null ? `，${finished ? '最终' : '目前'}联赛第 ${fin} 名` : ''}。这个赛季记录在案的转折还不够多，下面只列真实发生过的事。`,
        `${usFull.en}, ${season} season review: ${recordText.en}${fin !== null ? `, ${finished ? 'finished' : 'currently'} ${fin}th in the league` : ''}. Not enough turning points are on record yet to sustain a longer film, so what follows is simply what happened.`
      )
    );
    if (facts.topScorer) {
      paras.valley.push(
        bi(
          `队内进球最多的是 ${facts.topScorer.name.zh}，${facts.topScorer.goals} 球。`,
          `${facts.topScorer.name.en} leads the team with ${facts.topScorer.goals} goals.`
        )
      );
    }
    return paras;
  }

  const leagueMatches = materials
    .filter((m) => m.kind === 'match' && m.competitionType === 'league')
    .sort((a, b) => a.date.localeCompare(b.date));
  const spine =
    leagueMatches.length >= 4
      ? leagueMatches
      : materials.filter((m) => m.kind === 'match').sort((a, b) => a.date.localeCompare(b.date));
  const traj = ctx.trajectory;
  const rankAt = (leagueIdx: number): number | null => {
    if (traj.length === 0 || leagueIdx <= 0) return null;
    return traj[Math.min(leagueIdx, traj.length) - 1]?.rank ?? null;
  };

  // Precompute each window's facts so the opener can open on the
  // first window's defining night and later chapters can bridge from
  // exactly where the previous chapter left the team.
  interface WindowData {
    w: DocumentaryWindow;
    slice: Material[];
    rec: { w: number; d: number; l: number };
    points: number;
    rate: number;
    rankBefore: number | null;
    rankAfter: number | null;
    highlight?: Material;
    decision?: Material;
  }
  const windowData: WindowData[] = windows.map((w) => {
    const slice = spine.slice(w.start, w.end);
    const rec = { w: 0, d: 0, l: 0 };
    for (const m of slice) {
      if (m.result === 'W') rec.w += 1;
      else if (m.result === 'D') rec.d += 1;
      else rec.l += 1;
    }
    const points = rec.w * 3 + rec.d;
    const beatsHere = assigned[w.key];
    const matchBeats = beatsHere.filter((m) => m.kind === 'match');
    const leagueHighlight = matchBeats
      .filter((m) => m.competitionType === 'league')
      .sort((a, b) => b.drama - a.drama)[0];
    const anyHighlight = [...matchBeats].sort((a, b) => b.drama - a.drama)[0];
    let highlight =
      anyHighlight && (!leagueHighlight || anyHighlight.drama > leagueHighlight.drama + 2.5)
        ? anyHighlight
        : leagueHighlight;
    const windowRate = slice.length ? points / slice.length : 0;
    if (windowRate >= 1.4 && highlight?.result === 'L') {
      highlight =
        matchBeats.filter((m) => m.result === 'W').sort((a, b) => b.drama - a.drama)[0] ??
        highlight;
    } else if (windowRate <= 0.8 && highlight?.result === 'W') {
      highlight =
        matchBeats.filter((m) => m.result === 'L').sort((a, b) => b.drama - a.drama)[0] ??
        highlight;
    }
    return {
      w,
      slice,
      rec,
      points,
      rate: windowRate,
      rankBefore: rankAt(w.start),
      rankAfter: rankAt(w.end),
      highlight,
      decision: beatsHere.find((m) => m.beat.isDecision)
    };
  });

  // Opening: a concrete night first, then the season frame it belongs
  // to. No template verdicts ("没有惊天逆转") — the scene and the
  // numbers carry the tone. Tense-honest: December says 目前.
  const firstHighlight = windowData[0]?.highlight;
  const frame = ((): BiText => {
    if (arc === 'comeback' && worst !== null && fin !== null && worst > fin) {
      return finished
        ? bi(
            `那是 ${usFull.zh} 跌到第 ${worst} 名的赛季的开端；他们最终以第 ${fin} 名收官，前后几乎是两支球队。`,
            `That was the start of a season in which ${usFull.en} sank to ${worst}th before finishing ${fin}th — almost two different teams.`
          )
        : bi(
            `${usFull.zh} 的排名一度跌到第 ${worst} 名，如今爬回第 ${fin} 名；低谷的样子，就藏在这样的夜晚里。`,
            `${usFull.en} sank as low as ${worst}th and have climbed back to ${fin}th; nights like that are what the valley looked like.`
          );
    }
    if (arc === 'collapse' && best !== null && fin !== null && fin > best) {
      return bi(
        `${usFull.zh} 一度排到第 ${best} 名，${finished ? `最终以第 ${fin} 名收官` : `如今滑到第 ${fin} 名`}。下滑不是某一场比赛的事，是一轮一轮累积的。`,
        `${usFull.en} reached ${best}th, then ${finished ? `finished ${fin}th` : `slid to ${fin}th`}. The fall was not one match; it accumulated round by round.`
      );
    }
    if (arc === 'dark_horse' && fin !== null) {
      return bi(
        `赛季开始前，外界预计 ${usFull.zh} 大约排在第 ${ctx.expectedRank} 名；${finished ? `他们最终以第 ${fin} 名收官` : `他们目前排在第 ${fin} 名`}。`,
        `${usFull.en} were expected to finish around ${ctx.expectedRank}th; ${finished ? `they finished ${fin}th` : `they currently sit ${fin}th`}.`
      );
    }
    const prevZh =
      ctx.prevPosition !== null ? `上赛季他们排在第 ${ctx.prevPosition} 名，` : '';
    const prevEn =
      ctx.prevPosition !== null ? `They had finished ${ctx.prevPosition}th the season before; ` : '';
    return bi(
      `${prevZh}${usFull.zh} ${season} 赛季${finished ? `以第 ${fin ?? '—'} 名收官` : `进行到现在排在第 ${fin ?? '—'} 名`}（${recordText.zh}）。这个赛季的走向，要从这样的夜晚说起。`,
      `${prevEn}${usFull.en} ${finished ? `finished ${fin ?? '—'}th in ${season}` : `currently sit ${fin ?? '—'}th in ${season}`} (${recordText.en}). The shape of the season starts on nights like that.`
    );
  })();
  paras[windows[0]?.key ?? 'valley'].push(
    firstHighlight
      ? bi(
          `${sceneLine(ctx, firstHighlight).zh}${frame.zh}`,
          `${sceneLine(ctx, firstHighlight).en} ${frame.en}`
        )
      : frame
  );

  // One connective passage per chronological window. Each chapter
  // opens from the previous chapter's outcome (rank, points rate, the
  // streak carried in), tells its defining night as a scene, states
  // what followed it, and only then sums the window up.
  windowData.forEach((wd, wi) => {
    const { w, slice, rec, points, rate, rankBefore, rankAfter, highlight, decision } = wd;
    if (slice.length === 0) return;
    const prev = wi > 0 ? windowData[wi - 1] : null;
    const entering = slice[0]?.streakBefore;
    const dropLine = ctx.leagueSize - ctx.relegationSpots;

    let bridgeZh = '';
    let bridgeEn = '';
    if (prev) {
      const prevRankZh =
        prev.rankAfter !== null ? `上一段结束时球队排在第 ${prev.rankAfter} 名` : '上一段的走势摆在那里';
      const prevRankEn =
        prev.rankAfter !== null
          ? `The previous stretch had left them ${prev.rankAfter}th`
          : 'The previous stretch had set the terms';
      if (rate >= prev.rate + 0.5) {
        bridgeZh = `${prevRankZh}，${prev.slice.length} 轮只拿到 ${prev.points} 分；这一段球队把节奏找了回来。`;
        bridgeEn = `${prevRankEn}, with ${prev.points} points from ${prev.slice.length}; this stretch they found their rhythm again.`;
      } else if (rate <= prev.rate - 0.5) {
        bridgeZh = `${prevRankZh}，势头本来不差；这一段却急转直下，问题一轮一轮累积。`;
        bridgeEn = `${prevRankEn} and the momentum had been real; this stretch it fell away, round by round.`;
      } else if (rankBefore !== null && rankBefore > dropLine) {
        bridgeZh = `${prevRankZh}，仍在降级区里；这一段的每一分都直接关系到保级。`;
        bridgeEn = `${prevRankEn}, still in the relegation zone; every point in this stretch bore directly on survival.`;
      } else if (entering && entering.winless >= 4) {
        bridgeZh = `${prevRankZh}，球队带着 ${entering.winless} 场不胜进入这一段，先要解决的是止跌。`;
        bridgeEn = `${prevRankEn}, carrying ${entering.winless} matches without a win into this stretch; stopping the slide came first.`;
      } else {
        bridgeZh = `${prevRankZh}；这一段延续了同样的起伏，没有突然的转折。`;
        bridgeEn = `${prevRankEn}; this stretch continued the same pattern, with no sudden turn.`;
      }
    }

    // The defining night as a scene (the opener already told the
    // first window's; do not tell it twice).
    let sceneZh = '';
    let sceneEn = '';
    if (highlight && !(wi === 0 && firstHighlight && highlight.id === firstHighlight.id)) {
      const scene = sceneLine(ctx, highlight);
      sceneZh = scene.zh;
      sceneEn = scene.en;
    }

    // What followed the defining night — consequence, from results.
    let afterZh = '';
    let afterEn = '';
    if (highlight) {
      const after = spine.filter((m) => m.date > highlight.date).slice(0, 4);
      if (after.length >= 3) {
        const afterPts = after.reduce(
          (sum, m) => sum + (m.result === 'W' ? 3 : m.result === 'D' ? 1 : 0),
          0
        );
        const afterRec = {
          w: after.filter((m) => m.result === 'W').length,
          d: after.filter((m) => m.result === 'D').length,
          l: after.filter((m) => m.result === 'L').length
        };
        if (highlight.result === 'W') {
          afterZh =
            afterPts >= 7
              ? `那场胜利不是孤立的：接下来 ${after.length} 轮 ${afterRec.w} 胜 ${afterRec.d} 平 ${afterRec.l} 负、拿到 ${afterPts} 分，势头是真的接上了。`
              : afterPts <= 2
                ? `但那场胜利没有接上势头：接下来 ${after.length} 轮只拿到 ${afterPts} 分，好状态转瞬即逝。`
                : `那场之后球队接下来 ${after.length} 轮拿到 ${afterPts} 分，起伏还在继续。`;
          afterEn =
            afterPts >= 7
              ? `That win was no one-off: ${afterRec.w}W ${afterRec.d}D ${afterRec.l}L and ${afterPts} points followed in the next ${after.length}.`
              : afterPts <= 2
                ? `But the win led nowhere: only ${afterPts} points from the next ${after.length} league matches.`
                : `In the next ${after.length} league matches they took ${afterPts} points, the ups and downs continuing.`;
        } else if (highlight.result === 'L') {
          afterZh =
            afterPts <= 2
              ? `那场失利之后低谷还在加深：接下来 ${after.length} 轮只拿到 ${afterPts} 分。`
              : afterPts >= 8
                ? `那场失利反而成了分界线：接下来 ${after.length} 轮拿到 ${afterPts} 分，反弹来得很快。`
                : `那场之后球队接下来 ${after.length} 轮拿到 ${afterPts} 分，总算慢慢止住了下滑。`;
          afterEn =
            afterPts <= 2
              ? `The slump deepened after that defeat: ${afterPts} points from the next ${after.length}.`
              : afterPts >= 8
                ? `That defeat became the dividing line: ${afterPts} points from the next ${after.length} as the rebound came quickly.`
                : `They steadied slowly after it, taking ${afterPts} points from the next ${after.length}.`;
        }
      }
    }

    const decisionLine = decision
      ? bi(
          `${dateLabel(decision.date).zh}，${decision.beat.headline.zh}${decision.beat.detail ? `（${decision.beat.detail.zh}）` : ''}。`,
          `On ${dateLabel(decision.date).en}, ${decision.beat.headline.en}${decision.beat.detail ? ` (${decision.beat.detail.en})` : ''}.`
        )
      : null;
    const decisionAfter = decision ? decisionConsequenceLine(ctx, decision, spine) : null;

    const rankZh =
      rankBefore !== null && rankAfter !== null && rankBefore !== rankAfter
        ? `排名从第 ${rankBefore} 名${rankAfter < rankBefore ? '升到' : '跌到'}第 ${rankAfter} 名`
        : rankAfter !== null
          ? `排名停在第 ${rankAfter} 名`
          : '';
    const rankEn =
      rankBefore !== null && rankAfter !== null && rankBefore !== rankAfter
        ? `the position moved from ${rankBefore}th to ${rankAfter}th`
        : rankAfter !== null
          ? `they sat ${rankAfter}th`
          : '';
    // Window summary closes the passage, phrasing rotated so chapters
    // do not read as the same sentence with new numbers.
    const summaryVariantsZh = [
      `这一段 ${slice.length} 轮联赛 ${rec.w} 胜 ${rec.d} 平 ${rec.l} 负、${points} 分${rankZh ? `，${rankZh}` : ''}。`,
      `算总账：${slice.length} 轮拿到 ${points} 分（${rec.w} 胜 ${rec.d} 平 ${rec.l} 负）${rankZh ? `，${rankZh}` : ''}。`,
      `${slice.length} 轮过后是 ${points} 分、${rec.w} 胜 ${rec.d} 平 ${rec.l} 负${rankZh ? `，${rankZh}` : ''}——这就是下一段的起点。`
    ];
    const summaryVariantsEn = [
      `Across the stretch: ${rec.w}W ${rec.d}D ${rec.l}L, ${points} points${rankEn ? `, and ${rankEn}` : ''}.`,
      `The arithmetic: ${points} points from ${slice.length} (${rec.w}W ${rec.d}D ${rec.l}L)${rankEn ? `, ${rankEn}` : ''}.`,
      `${slice.length} rounds later it was ${points} points and ${rec.w}W ${rec.d}D ${rec.l}L${rankEn ? `, ${rankEn}` : ''} — the starting point for what came next.`
    ];
    const summaryZh = summaryVariantsZh[wi % summaryVariantsZh.length];
    const summaryEn = summaryVariantsEn[wi % summaryVariantsEn.length];

    const zhParts = [bridgeZh, sceneZh, afterZh, decisionLine?.zh ?? '', decisionAfter?.zh ?? '', summaryZh].filter(Boolean);
    const enParts = [bridgeEn, sceneEn, afterEn, decisionLine?.en ?? '', decisionAfter?.en ?? '', summaryEn].filter(Boolean);
    paras[w.key].push(bi(zhParts.join(''), enParts.join(' ')));
  });

  // Landing: finished seasons close; running seasons state where
  // things stand and what remains.
  const remaining = Math.max(0, ctx.leagueTotal - ctx.leaguePlayed);
  const landing =
    fin !== null
      ? finished
        ? bi(
            `最终 ${us.zh} 第 ${fin} 名${ctx.finalPoints !== null ? `、${ctx.finalPoints} 分` : ''}收官（${recordText.zh}）。`,
            `${us.en} finished ${fin}th${ctx.finalPoints !== null ? ` on ${ctx.finalPoints} points` : ''} (${recordText.en}).`
          )
        : bi(
            `到目前为止，${us.zh} 第 ${fin} 名${ctx.finalPoints !== null ? `、${ctx.finalPoints} 分` : ''}（${recordText.zh}），联赛还剩 ${remaining} 轮，故事还没写完。`,
            `So far ${us.en} sit ${fin}th${ctx.finalPoints !== null ? ` on ${ctx.finalPoints} points` : ''} (${recordText.en}), with ${remaining} league matches still to play. The story is not finished.`
          )
      : bi(`赛季仍在进行（${recordText.zh}）。`, `The season is still running (${recordText.en}).`);
  paras.aftermath.push(landing);
  if (facts.topScorer && facts.topScorer.goals >= 5) {
    paras.aftermath.push(
      bi(
        finished
          ? `${facts.topScorer.name.zh} 以 ${facts.topScorer.goals} 球成为队内射手王。`
          : `队内进球最多的是 ${facts.topScorer.name.zh}，已经打进 ${facts.topScorer.goals} 球。`,
        finished
          ? `${facts.topScorer.name.en} finished as top scorer with ${facts.topScorer.goals} goals.`
          : `${facts.topScorer.name.en} leads the team scoring with ${facts.topScorer.goals} goals so far.`
      )
    );
  }
  if (!finished && facts.lastMatch) {
    paras.aftermath.push(
      bi(
        `最近一场比赛是 ${dateLabel(facts.lastMatch.date).zh}：${facts.lastMatch.beat.headline.zh}。`,
        `The most recent match, on ${dateLabel(facts.lastMatch.date).en}: ${facts.lastMatch.beat.headline.en}.`
      )
    );
  }

  // Thread lines land in the window containing their last event, so
  // they never narrate the future from an earlier chapter.
  const materialById = new Map(materials.map((m) => [m.id, m]));
  for (const thread of threads) {
    const dates = thread.eventIds
      .map((id) => materialById.get(id)?.date)
      .filter(Boolean)
      .sort() as string[];
    const lastDate = dates[dates.length - 1];
    const win = lastDate
      ? windows.find((w) => lastDate <= w.toDate) ?? windows[windows.length - 1]
      : undefined;
    // A thread that ended before this window began would narrate
    // backwards inside the chapter (an Aug–Oct unbeaten run recited
    // in the December epilogue). It stays in the data cards; the
    // chapter prose only carries threads that conclude in-window.
    if (win && lastDate && lastDate < win.fromDate && !finished) continue;
    paras[win?.key ?? thread.chapter].push(thread.line);
  }
  return paras;
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function buildDocumentary(state: GameState, opts: DocumentaryOptions = {}): Documentary {
  const ctx = buildContext(state, opts);
  if (!ctx) {
    // Defensive: a save without its user club still must not crash the UI.
    const empty: DocumentaryChapter[] = [
      {
        key: 'valley',
        title: bi('赛季回顾', 'Season Review'),
        paragraphs: [bi('本赛季还没有可记录的比赛。', 'No matches on record yet this season.')],
        beats: []
      }
    ];
    return {
      season: opts.season ?? state.season,
      clubId: state.userClubId,
      clubName: bi('球队', 'Club'),
      clubShortName: bi('球队', 'Club'),
      managerName: state.manager?.name ?? '',
      arc: 'review',
      arcLabel: ARC_LABELS.review,
      arcScores: { comeback: 0, collapse: 0, dynasty: 0, dark_horse: 0, rebuild: 0, revenge: 0, review: 4 },
      title: bi('赛季回顾', 'Season Review'),
      subtitle: bi('素材不足', 'Not enough material'),
      degraded: true,
      nameMode: opts.nameMode ?? 'real',
      chapters: empty,
      threads: [],
      protagonists: [],
      dataCards: [],
      rankTrajectory: [],
      referencedEventIds: [],
      crest: { primaryColor: '#334155', secondaryColor: '#e2e8f0', crestStyle: 'shield', crestPattern: 'solid' }
    };
  }

  const materials = collectMaterial(ctx);
  const threads = detectThreads(ctx, materials);
  const matches = materials.filter((m) => m.kind === 'match');
  const leagueMatches = matches.filter((m) => m.competitionType === 'league');

  // Arc inputs.
  const traj = ctx.trajectory;
  const third = Math.max(1, Math.floor(traj.length / 3));
  const avg = (arr: { rank: number }[]) =>
    arr.length ? arr.reduce((s, t) => s + t.rank, 0) / arr.length : null;
  const squad = Object.values(state.players).filter((p) => p.clubId === ctx.club.id && !p.isYouth);
  const totalMinutes = squad.reduce((s, p) => s + p.seasonStats.minutesPlayed, 0);
  const u23Minutes = squad
    .filter((p) => p.age <= 23)
    .reduce((s, p) => s + p.seasonStats.minutesPlayed, 0);
  const { arc, scores, degraded } = matchDocumentaryArc({
    leagueSize: ctx.leagueSize,
    finalRank: ctx.finalRank,
    worstRank: ctx.worstRank,
    bestRank: ctx.bestRank,
    earlyRank: avg(traj.slice(0, third)),
    lateRank: avg(traj.slice(-third)),
    expectedRank: ctx.expectedRank,
    prevPosition: ctx.prevPosition,
    titlesRecent: ctx.titlesRecent,
    relegationSpots: ctx.relegationSpots,
    youthPromotions: materials.filter((m) => m.tags.has('youth_promotion')).length,
    soldCaptain: materials.some((m) => m.tags.has('captain_sold')),
    u23MinutesShare: ctx.isCurrentSeason && totalMinutes > 0 ? u23Minutes / totalMinutes : 0,
    avgAge: squad.length ? squad.reduce((s, p) => s + p.age, 0) / squad.length : null,
    beatChampion: matches.some((m) => m.tags.has('beat_champion')),
    revengeSignal: Math.min(
      3,
      threads.filter((t) => t.kind === 'revenge_fixture' || t.kind === 'derby_double').length +
        (matches.some((m) => m.tags.has('beat_champion') && m.tags.has('derby')) ? 1 : 0)
    ),
    materialCount: materials.length,
    playedMatches: matches.length
  });

  // Narrative threshold: a season less than three-quarters played
  // has not earned an arc verdict （逆袭/崩盘/王朝 are endings, and
  // December is not an ending). It gets an honest three-chapter
  // season-so-far review instead of a padded four-chapter film.
  const midSeasonReview =
    ctx.isCurrentSeason &&
    !ctx.seasonFinished &&
    ctx.leaguePlayed < Math.ceil(ctx.leagueTotal * 0.75);
  const effectiveArc: DocumentaryArcKind = midSeasonReview ? 'review' : arc;
  const chapterCount: 3 | 4 = midSeasonReview ? 3 : 4;

  const facts = narrativeFacts(ctx, materials);
  const { assigned, windows } = selectAndAssignBeats(materials, chapterCount);
  const selectedBeats = (['valley', 'turning', 'climax', 'aftermath'] as const).flatMap(
    (key) => assigned[key]
  );
  // Too little narrative material: one honest review chapter with the
  // data and the few real beats, instead of four padded chapters.
  const thinFilm = degraded || selectedBeats.length < 5 || leagueMatches.length < 6;
  const paragraphs = buildParagraphs(
    ctx,
    effectiveArc,
    thinFilm,
    facts,
    thinFilm ? [] : threads,
    materials,
    windows,
    assigned
  );
  const chapters: DocumentaryChapter[] = thinFilm
    ? [
        {
          key: 'valley' as const,
          title: bi('赛季回顾', 'Season Review'),
          paragraphs: paragraphs.valley,
          beats: [...selectedBeats]
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 6)
            .map((m) => m.beat)
        }
      ]
    : windows
        .map((w) => ({
          key: w.key,
          title:
            w.key === 'aftermath' && ctx.seasonFinished
              ? bi('尾声 · 赛季收官', "Epilogue · Season's End")
              : CHAPTER_TITLES[effectiveArc][w.key],
          paragraphs: paragraphs[w.key],
          beats: assigned[w.key].map((m) => m.beat)
        }))
        // A chapter with neither beats nor anything to say is cut,
        // and the survivors are renumbered so there is no missing
        // chapter in the sequence.
        .filter((ch) => ch.beats.length > 0 || ch.paragraphs.length > 0)
        .map((ch, i, arr) => {
          if (ch.key === 'aftermath') return ch;
          const zhNum = ['一', '二', '三', '四'][i] ?? String(i + 1);
          void arr;
          return {
            ...ch,
            title: bi(
              ch.title.zh.replace(/^第[一二三四]章/, `第${zhNum}章`),
              ch.title.en.replace(/^Chapter \d+/, `Chapter ${i + 1}`)
            )
          };
        });

  const referenced = new Set<string>();
  for (const ch of chapters) for (const b of ch.beats) referenced.add(b.id);
  for (const t of threads) for (const id of t.eventIds) referenced.add(id);

  const us = ctx.names.club(ctx.club, true);
  const usFull = ctx.names.club(ctx.club);
  const titles: Record<DocumentaryArcKind, BiText> = {
    comeback: bi(
      ctx.seasonFinished
        ? `《${us.zh}：从第 ${ctx.worstRank ?? '—'} 名爬回来》`
        : `《${us.zh}：从第 ${ctx.worstRank ?? '—'} 名往回爬》`,
      `${us.en}: The Climb Back from ${ctx.worstRank ?? '—'}th`
    ),
    collapse: bi(`《${us.zh}：一个赛季的坠落》`, `${us.en}: Anatomy of a Collapse`),
    dynasty: bi(`《王朝：${us.zh}的 ${ctx.season}》`, `Dynasty: ${us.en}, ${ctx.season}`),
    dark_horse: bi(`《黑马${us.zh}》`, `Dark Horse: ${us.en}`),
    rebuild: bi(`《重建中的${us.zh}》`, `${us.en}: Under Reconstruction`),
    revenge: bi(`《复仇者${us.zh}》`, `${us.en}: The Revenge Season`),
    review: bi(
      ctx.seasonFinished || thinFilm
        ? `《${us.zh} ${ctx.season} 赛季回顾》`
        : `《${us.zh} ${ctx.season} 赛季至今》`,
      ctx.seasonFinished || thinFilm
        ? `${us.en}: ${ctx.season} Season Review`
        : `${us.en}: ${ctx.season} Season So Far`
    )
  };
  const subtitle = bi(
    `${usFull.zh} · ${ctx.season}/${String(ctx.season + 1).slice(-2)} 赛季${ctx.finalRank !== null ? ` · 联赛第 ${ctx.finalRank} 名` : ''} · 主教练 ${state.manager.name}`,
    `${usFull.en} · ${ctx.season}/${String(ctx.season + 1).slice(-2)} season${ctx.finalRank !== null ? ` · ${ctx.seasonFinished ? 'finished' : 'currently'} ${ctx.finalRank}th` : ''} · manager ${state.manager.name}`
  );

  const dataCards: DocumentaryDataCard[] = [];
  if (ctx.finalRank !== null)
    dataCards.push({
      label: bi(ctx.seasonFinished ? '联赛排名' : '目前排名', ctx.seasonFinished ? 'League Finish' : 'Current Position'),
      value: bi(`#${ctx.finalRank}`, `#${ctx.finalRank}`)
    });
  if (ctx.finalPoints !== null)
    dataCards.push({ label: bi('积分', 'Points'), value: bi(String(ctx.finalPoints), String(ctx.finalPoints)) });
  if (leagueMatches.length > 0) {
    dataCards.push({
      label: bi('联赛战绩', 'League Record'),
      value: bi(`${facts.record.w}胜${facts.record.d}平${facts.record.l}负`, `${facts.record.w}W ${facts.record.d}D ${facts.record.l}L`)
    });
    dataCards.push({
      label: bi('进/失球', 'Goals For/Against'),
      value: bi(`${facts.record.gf}/${facts.record.ga}`, `${facts.record.gf}/${facts.record.ga}`)
    });
  }
  if (facts.topScorer)
    dataCards.push({
      label: bi(ctx.seasonFinished ? '队内射手王' : '队内进球最多', ctx.seasonFinished ? 'Top Scorer' : 'Leading Scorer'),
      value: bi(`${facts.topScorer.name.zh} ${facts.topScorer.goals}球`, `${facts.topScorer.name.en} ${facts.topScorer.goals}`)
    });
  const unbeatenThread = threads.find((t) => t.kind === 'unbeaten_run');
  if (unbeatenThread)
    dataCards.push({ label: bi('最长不败', 'Longest Unbeaten'), value: bi(`${unbeatenThread.eventIds.length}场`, `${unbeatenThread.eventIds.length}`) });
  const lateCount = matches.filter((m) => m.tags.has('late_winner') || m.tags.has('late_equaliser')).length;
  if (lateCount > 0)
    dataCards.push({ label: bi('85分钟后改写比分', 'Late Drama (85+)'), value: bi(`${lateCount}次`, `${lateCount}`) });
  if (ctx.worstRank !== null && ctx.finalRank !== null && ctx.worstRank !== ctx.finalRank)
    dataCards.push({
      label: bi('排名轨迹', 'Rank Journey'),
      value: bi(`#${ctx.worstRank} → #${ctx.finalRank}`, `#${ctx.worstRank} → #${ctx.finalRank}`)
    });

  return {
    season: ctx.season,
    clubId: ctx.club.id,
    clubName: usFull,
    clubShortName: us,
    managerName: state.manager.name,
    arc: effectiveArc,
    arcLabel: ARC_LABELS[effectiveArc],
    arcScores: scores,
    title: titles[effectiveArc],
    subtitle,
    degraded: thinFilm,
    nameMode: ctx.names.mode,
    chapters,
    threads,
    protagonists: buildProtagonists(ctx, materials, matches.length),
    dataCards,
    rankTrajectory: traj,
    referencedEventIds: [...referenced],
    crest: {
      primaryColor: ctx.club.primaryColor,
      secondaryColor: ctx.club.secondaryColor,
      crestStyle: ctx.club.crestStyle,
      crestPattern: ctx.club.crestPattern
    }
  };
}
