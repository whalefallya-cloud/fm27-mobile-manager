/**
 * v3.0 world memory & narrative hygiene layer.
 *
 * The core immersion problem diagnosed in the v3.0 PRD: the world does not
 * remember its own past. Templates repeat verbatim, matches leave no trace,
 * and the inbox floods until every narrative system is bulk-marked-read.
 *
 * This module provides:
 *  - REQ-A1: a world event ledger other systems can record into and quote.
 *  - REQ-A2: template dedup/cooldown checks for news generation.
 *  - REQ-B1: inbox tiering (must / notable / background).
 *  - REQ-B2: post-match reaction generation that references concrete events.
 *  - REQ-A3 (pilot): a seeded RNG for reproducible generation.
 */
import type { GameState, NewsItem, WorldEvent, WorldEventType } from '../types/game';
import { displayClubName, displayPlayerName, t } from '../i18n';
import { addDays, clamp, daysBetween, formatMoney, uid } from './utils';

// ---------------------------------------------------------------------------
// REQ-A3 pilot: seeded RNG (mulberry32)
// ---------------------------------------------------------------------------

export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// REQ-A1: world event ledger
// ---------------------------------------------------------------------------

const MAX_LEDGER_EVENTS = 600;

export function recordWorldEvent(
  state: GameState,
  ev: {
    type: WorldEventType;
    clubIds?: string[];
    playerIds?: string[];
    summary: string;
    importance?: 1 | 2 | 3;
    data?: Record<string, string | number | boolean>;
  }
): WorldEvent {
  state.worldEvents ??= [];
  const event: WorldEvent = {
    id: uid('wev'),
    date: state.currentDate,
    season: state.season,
    type: ev.type,
    clubIds: ev.clubIds ?? [],
    playerIds: ev.playerIds ?? [],
    summary: ev.summary,
    importance: ev.importance ?? 1,
    data: ev.data,
    referencedCount: 0
  };
  state.worldEvents.unshift(event);
  if (state.worldEvents.length > MAX_LEDGER_EVENTS) {
    state.worldEvents.length = MAX_LEDGER_EVENTS;
  }
  return event;
}

export function recentWorldEvents(
  state: GameState,
  opts: { type?: WorldEventType; clubId?: string; playerId?: string; limit?: number } = {}
): WorldEvent[] {
  const limit = opts.limit ?? 10;
  const out: WorldEvent[] = [];
  for (const ev of state.worldEvents ?? []) {
    if (opts.type && ev.type !== opts.type) continue;
    if (opts.clubId && !ev.clubIds.includes(opts.clubId)) continue;
    if (opts.playerId && !ev.playerIds.includes(opts.playerId)) continue;
    out.push(ev);
    if (out.length >= limit) break;
  }
  return out;
}

/** Current W/D/L streak for a club from ledger match events (most recent first). */
export function clubResultStreak(
  state: GameState,
  clubId: string
): { kind: 'W' | 'D' | 'L' | null; count: number; unbeaten: number; winless: number } {
  const results: string[] = [];
  for (const ev of state.worldEvents ?? []) {
    if (ev.type !== 'match' || !ev.clubIds.includes(clubId)) continue;
    // Exclude preseason friendlies from official win/loss/unbeaten streaks.
    if (ev.data?.competitionType === 'friendly') continue;
    const r = ev.data?.resultFor?.toString();
    // resultFor is stored per recording club; only count events recorded for this club.
    if (ev.data?.forClubId !== clubId || !r) continue;
    results.push(r);
    if (results.length >= 12) break;
  }
  if (results.length === 0) return { kind: null, count: 0, unbeaten: 0, winless: 0 };
  const kind = results[0] as 'W' | 'D' | 'L';
  let count = 0;
  for (const r of results) {
    if (r === kind) count++;
    else break;
  }
  let unbeaten = 0;
  for (const r of results) {
    if (r !== 'L') unbeaten++;
    else break;
  }
  let winless = 0;
  for (const r of results) {
    if (r !== 'W') winless++;
    else break;
  }
  return { kind, count, unbeaten, winless };
}

// ---------------------------------------------------------------------------
// REQ-B1: inbox tiering
// ---------------------------------------------------------------------------

export type NewsTier = NonNullable<NewsItem['tier']>;

/**
 * Categories that are always worth surfacing in the visible inbox layer:
 * transfer rumours & done deals, loans, injuries, board/deadline business,
 * match reports, awards, draws, records, contracts, press and manager
 * stories. Folding these was the v3-M1 over-interception bug: a 42-day audit
 * found 73% of fresh news (incl. every rumour and most done deals, even a
 * €46m signing) buried in the background digest.
 */
const VALUABLE_CATS = new Set<NewsItem['category']>([
  'match',
  'europe_draw',
  'transfer',
  'loan',
  'rumour',
  'contract',
  'deadline',
  'record',
  'injury',
  'manager',
  'board',
  'award',
  'press'
]);

export function newsTier(item: NewsItem, userClubId?: string): NewsTier {
  void userClubId; // relevance no longer demotes valuable world news
  // A pending decision is always must-read, even if an older build stamped
  // the item 'background' (DoF/scout dispatches were hidden this way).
  const actionRequired = Boolean(
    (item.staffAction && item.staffAction.resolvedIndex === undefined) ||
      (item.pressChoices && item.pressAnsweredIndex === undefined)
  );
  if (actionRequired) return 'must';
  // Pure notices with nothing to decide fold into the digest even
  // though their category is usually valuable: the window having
  // closed, a resolved load alert. (Window opening stays visible —
  // that one opens decisions.)
  if (item.dedupKey === 'transfer-window-closed') return 'background';
  if (item.tier === 'background' && item.dedupKey?.startsWith('physio:')) return 'background';
  if (item.category === 'board' || item.category === 'deadline') return 'must';
  if (item.tier === 'must') return 'must';
  if (item.importance === 'breaking') return 'notable';
  // Valuable categories can never be folded, whatever tier was stamped at
  // creation time — this also un-buries items already sitting in old saves.
  if (VALUABLE_CATS.has(item.category)) return 'notable';
  // Opponent dossiers (scouting tied to a fixture) are opponent intel the
  // manager asked the staff for, not digest filler.
  if (item.category === 'scouting' && item.relatedFixtureId) return 'notable';
  // Player stories: wonderkid features and monthly youth intake both carry
  // a concrete player the manager can act on.
  if (item.category === 'youth') return 'notable';
  // League tables / golden-boot races / monthly reports are league news;
  // only the templated pre-match analyst note (dedupKey analyst:<fixture>,
  // duplicating the opponent dossier) stays in the digest.
  if (item.category === 'analytics' && !item.dedupKey?.startsWith('analyst:')) {
    return 'notable';
  }
  if (item.tier === 'notable') return 'notable';
  // What remains folded is genuinely repetitive low-value templating:
  // training-standout notes, scout-track tips, analyst duplicates, and
  // routine staff/finance chatter with nowhere to act.
  if ((item.category === 'staff' || item.category === 'finance') && item.actionTab) {
    return 'notable';
  }
  return 'background';
}

/** Unread count that should drive badges: exactly the visible inbox layer. */
export function actionableUnreadCount(state: GameState): number {
  return state.news.filter((n) => !n.read && newsTier(n, state.userClubId) !== 'background').length;
}

// ---------------------------------------------------------------------------
// REQ-A2: template dedup & cooldown
// ---------------------------------------------------------------------------

function daysBetweenDates(a: string, b: string): number {
  const ms = Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.abs(Math.round(ms / 86_400_000)) : 0;
}

/**
 * News cooldown rules — by value and subject, never one-size-fits-all.
 *
 * The old gate applied a flat 14-day (callers passed up to 21/30) same-key
 * cooldown plus a cross-subject *family* cooldown, so a fresh story about
 * a different player/club could be blocked by an unrelated one, and a
 * developing story (new fee, new goal tally) was treated as a repeat.
 *
 * New rules, in order:
 *  1. Verbatim repeat (same title+body this season) -> always suppress.
 *     It carries zero new information, whatever its importance.
 *  2. Identity keys (dedupKey embeds a fixture/round id): the same key is
 *     the same event/report, suppress season-long. A different fixture or
 *     round is a different key and is never blocked.
 *  3. Same subject + same template with a still-unresolved decision
 *     (staffAction / pressChoices) -> suppress: it is the same pending
 *     decision, not a new one. A different subject is never blocked.
 *  4. Important events have ZERO cooldown: breaking news, board/deadline
 *     business and European draws always land (rule 1 still applies).
 *  5. Otherwise only the *same subject + same template* (exact dedupKey)
 *     cools down, for the family-specific window below — and even then,
 *     notable families bypass when the numbers materially changed (new
 *     fee / goal tally / valuation = new information, not a repeat).
 *     Routine templating (training notes, scout tips, agent pitches,
 *     load warnings) cools down regardless of numeric noise.
 *  6. Different subject or different template -> never blocked here.
 *     Volume pacing lives at generation (probabilities, staff-report
 *     slots, the routine AI-deal weekly cap with headline exemption),
 *     not in a cross-subject cooldown.
 */
export type NewsCooldownValue = 'event' | 'important' | 'notable' | 'routine';

export interface NewsCooldownRule {
  value: NewsCooldownValue;
  /** Same-subject + same-template cooldown in days (0 = none). */
  sameSubjectDays: number;
  /** dedupKey embeds an event id; same key = same event all season. */
  identity?: boolean;
}

export const NEWS_COOLDOWN_RULES: Record<string, NewsCooldownRule> = {
  // Event-identity reports: one per fixture/round, zero cooldown beyond that.
  'postmatch-reaction': { value: 'event', sameSubjectDays: 0, identity: true },
  dossier: { value: 'event', sameSubjectDays: 0, identity: true },
  analyst: { value: 'event', sameSubjectDays: 0, identity: true },
  'followed-club': { value: 'event', sameSubjectDays: 0, identity: true },
  'league-check': { value: 'event', sameSubjectDays: 0, identity: true },
  'cup-draw': { value: 'event', sameSubjectDays: 0, identity: true },
  // Done deals are events: a second deal for the same player+buyer with a
  // different fee is new information (verbatim rule still guards repeats).
  'ai-deal': { value: 'event', sameSubjectDays: 0 },
  // Contract-renewal escalation is actionable and subject-guarded upstream
  // (notifiedExpiringContractKeys); never cool it down here.
  'dof-contract': { value: 'important', sameSubjectDays: 0 },
  // Notable developing stories: short same-subject window, numeric-change
  // bypass (a new suitor is a different key and never blocked at all).
  rumour: { value: 'notable', sameSubjectDays: 4 },
  'followed-player': { value: 'notable', sameSubjectDays: 7 },
  'golden-boot': { value: 'notable', sameSubjectDays: 7 },
  wonderkid: { value: 'notable', sameSubjectDays: 10 },
  'squad-mood': { value: 'notable', sameSubjectDays: 7 },
  'locker-room': { value: 'notable', sameSubjectDays: 7 },
  // Routine templating: same subject cools down for a week; a different
  // subject is a fresh item and is not blocked by this table.
  'agent-pitch': { value: 'routine', sameSubjectDays: 7 },
  'training-standout': { value: 'routine', sameSubjectDays: 7 },
  'scout-track': { value: 'routine', sameSubjectDays: 7 },
  'dof-target': { value: 'routine', sameSubjectDays: 7 },
  // Physio: an injured player's update is notable (5d same-subject, and
  // rule 3 covers the unresolved-decision case); a pure load warning is
  // routine background and waits a week for the same player.
  physio: { value: 'notable', sameSubjectDays: 5 }
};

const NUMERIC_BYPASS_FAMILIES = new Set(['rumour', 'golden-boot', 'followed-player']);

/** Unknown keyed templates: brief same-subject window, never 14-21 days. */
const DEFAULT_SAME_SUBJECT_DAYS = 3;

function numericSignature(item: { title: string; subtitle?: string; body: string }): string {
  const nums = `${item.title} ${item.subtitle ?? ''} ${item.body}`.match(/\d+(?:\.\d+)?/g);
  return nums ? [...new Set(nums)].sort().join(',') : '';
}

export interface NewsCooldownCandidate {
  id?: string;
  dedupKey?: string;
  title: string;
  subtitle?: string;
  body: string;
  category?: NewsItem['category'];
  importance?: NewsItem['importance'];
  tier?: NewsItem['tier'];
  staffAction?: NewsItem['staffAction'];
  pressChoices?: NewsItem['pressChoices'];
  pressAnsweredIndex?: number;
}

/**
 * Should a templated news item be suppressed? See NEWS_COOLDOWN_RULES.
 * Only verbatim repeats, same-event identity keys, duplicate unresolved
 * decisions and same-subject routine repeats inside their short window
 * are suppressed; important events and different subjects never are.
 */
export function shouldSuppressNews(state: GameState, candidate: NewsCooldownCandidate): boolean {
  const family = candidate.dedupKey?.split(':')[0];
  const rule = family ? NEWS_COOLDOWN_RULES[family] : undefined;
  const isImportant =
    candidate.importance === 'breaking' ||
    candidate.category === 'board' ||
    candidate.category === 'deadline' ||
    candidate.category === 'europe_draw' ||
    rule?.value === 'important' ||
    rule?.value === 'event';

  for (const n of state.news) {
    if (n.season !== state.season) continue;
    // 1. Verbatim repeat: no new information, always suppress.
    if (n.title === candidate.title && n.body === candidate.body) return true;
    if (!candidate.dedupKey || n.dedupKey !== candidate.dedupKey) continue;
    // Same subject + same template from here on. Other subjects/templates
    // were skipped above and can never block this item.
    // 2. Identity key: same fixture/round report.
    if (rule?.identity) return true;
    // 3. Same pending decision still unresolved.
    if (
      (n.staffAction && n.staffAction.resolvedIndex === undefined) ||
      (n.pressChoices && n.pressAnsweredIndex === undefined)
    ) {
      return true;
    }
    // 4. Important events: zero cooldown.
    if (isImportant) continue;
    // 5. Same-subject window, with new-information bypass for notable
    //    stories whose numbers materially changed.
    let days = rule?.sameSubjectDays ?? DEFAULT_SAME_SUBJECT_DAYS;
    if (family === 'physio' && candidate.tier === 'background') days = 7;
    if (days <= 0) continue;
    if (daysBetweenDates(state.currentDate, n.date) > days) continue;
    // Material numeric change = new information for developing stories
    // (rumour fee range, golden-boot tally, tracked player's output).
    // A physio countdown or morale wobble is predictable noise, not news.
    if (
      family !== undefined &&
      NUMERIC_BYPASS_FAMILIES.has(family) &&
      numericSignature(candidate) !== numericSignature(n)
    ) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * Central gate for templated news: applies the value/subject cooldown
 * rules and stamps tier. The stamp is normalized through newsTier so a
 * caller asking for 'background' on a valuable category cannot bury the
 * item. Returns true if the item was added.
 */
export function pushTemplatedNews(state: GameState, item: NewsItem): boolean {
  // Editorial hygiene: empty padding paragraphs never reach the reader.
  if (item.paragraphs) item.paragraphs = item.paragraphs.filter((para) => para.trim().length > 0);
  if (shouldSuppressNews(state, item)) return false;
  item.tier = newsTier(item, state.userClubId);
  state.news.unshift(item);
  if (state.news.length > 220) state.news.length = 220;
  return true;
}

// ---------------------------------------------------------------------------
// News content: media voices + ledger-grounded context paragraphs
// ---------------------------------------------------------------------------

export type MediaVoiceKind = 'tabloid' | 'broadsheet' | 'fan_media';

export interface MediaVoice {
  kind: MediaVoiceKind;
  outletZh: string;
  outletEn: string;
  roleZh: string;
  roleEn: string;
}

const MEDIA_VOICES: MediaVoice[] = [
  { kind: 'tabloid', outletZh: '《绿茵小报》', outletEn: 'The Daily Boot', roleZh: '小报转会版', roleEn: 'Tabloid Transfer Pages' },
  { kind: 'broadsheet', outletZh: '《足球纪事报》', outletEn: 'The Football Chronicle', roleZh: '严肃媒体专栏', roleEn: 'Broadsheet Column' },
  { kind: 'fan_media', outletZh: '看台自媒体联盟', outletEn: 'Terrace Media Collective', roleZh: '球迷自媒体', roleEn: 'Fan Media' }
];

/** Deterministic outlet rotation so the same story keeps its voice. */
export function mediaVoiceFor(seed: string): MediaVoice {
  return MEDIA_VOICES[hashSeed(seed) % MEDIA_VOICES.length];
}

type Lang = 'zh' | 'en';
const pick = (lang: Lang, zh: string, en: string) => (lang === 'en' ? en : zh);

/** "currently 3rd (21 pts, WWD)" style line from the real standings. */
export function clubStandingLine(state: GameState, clubId: string, lang: Lang): string | null {
  const club = state.clubs[clubId];
  if (!club) return null;
  const rows = Object.values(state.standings[club.leagueId] ?? {});
  const row = rows.find((r) => r.clubId === clubId);
  if (!row || row.played === 0) return null;
  const sorted = [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor
  );
  const rank = sorted.findIndex((r) => r.clubId === clubId) + 1;
  const form = (row.form ?? []).slice(-5).join('');
  const name = displayClubName(club, true, lang);
  return pick(
    lang,
    `${name} 目前排在联赛第 ${rank} 位（${row.played} 场 ${row.points} 分${form ? `，近况 ${form}` : ''}）`,
    `${name} sit #${rank} in the league (${row.points} pts from ${row.played}${form ? `, form ${form}` : ''})`
  );
}

/** Most recent played fixture for a club, as a factual scoreline clause. */
export function clubLastResultLine(state: GameState, clubId: string, lang: Lang): string | null {
  const last = state.fixtures
    .filter((f) => f.played && (f.homeClubId === clubId || f.awayClubId === clubId))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return null;
  const home = state.clubs[last.homeClubId];
  const away = state.clubs[last.awayClubId];
  if (!home || !away) return null;
  return pick(
    lang,
    `上一场 ${home.shortName} ${last.homeGoals}-${last.awayGoals} ${away.shortName}（${last.competitionName}）`,
    `last time out it finished ${displayClubName(home, true, 'en')} ${last.homeGoals}-${last.awayGoals} ${displayClubName(away, true, 'en')}`
  );
}

/** Season output + status clause for a player (never leaks hidden PA). */
export function playerFormLine(state: GameState, playerId: string, lang: Lang): string | null {
  const p = state.players[playerId];
  if (!p) return null;
  const s = p.seasonStats;
  const avg = s.ratingCount > 0 ? (s.ratingSum / s.ratingCount).toFixed(2) : null;
  const name = displayPlayerName(p, lang);
  const bitsZh = [
    `本季 ${s.appearances} 场 ${s.goals} 球 ${s.assists} 助攻`,
    avg ? `场均评分 ${avg}` : null,
    `估值 ${formatMoney(p.marketValue)}`,
    p.injuryDays > 0 ? `目前伤缺约 ${p.injuryDays} 天` : null,
    p.contractEndSeason <= state.season + 1 ? `合同 ${p.contractEndSeason} 年到期` : null
  ].filter(Boolean);
  const bitsEn = [
    `${s.appearances} apps, ${s.goals}G ${s.assists}A this season`,
    avg ? `avg rating ${avg}` : null,
    `valued at ${formatMoney(p.marketValue)}`,
    p.injuryDays > 0 ? `currently out for ~${p.injuryDays} day(s)` : null,
    p.contractEndSeason <= state.season + 1 ? `contract runs to ${p.contractEndSeason}` : null
  ].filter(Boolean);
  return `${name}（${pick(lang, bitsZh.join('，'), bitsEn.join(', '))}）`;
}

/**
 * Season output only — the one player fact that is directly relevant to a
 * transfer / injury / award story. No valuation, no contract, no injury
 * status stuffed in when the story is not about them. Returns null when
 * the player has not played yet: no material, no sentence.
 */
export function playerOutputLine(state: GameState, playerId: string, lang: Lang): string | null {
  const p = state.players[playerId];
  if (!p) return null;
  const st = p.seasonStats;
  if (st.appearances === 0) return null;
  const name = displayPlayerName(p, lang);
  const avg = st.ratingCount > 0 ? (st.ratingSum / st.ratingCount).toFixed(2) : null;
  return pick(
    lang,
    `${name} 本赛季出场 ${st.appearances} 次，${st.goals} 球 ${st.assists} 助攻${avg ? `，场均评分 ${avg}` : ''}。`,
    `${name} has ${st.goals} goal(s) and ${st.assists} assist(s) in ${st.appearances} appearances this season${avg ? `, averaging ${avg}` : ''}.`
  );
}

/**
 * Editorial rule (content quality): a story carries only facts that bear
 * directly on the story itself. No standings / last-result / streak
 * collage glued onto transfer bids, no media-voice closer, no meta
 * narration about why the story matters. When there is no directly
 * relevant fact to add, this returns [] and the item stands as a short
 * brief — short and true beats padded.
 *
 * Used by the reader for items stored without paragraphs (direct-unshift
 * generators and old saves). Stored names are real names; the display
 * layer fictionalizes them in fictional mode.
 */
export function buildNewsContextParagraphs(
  state: GameState,
  item: NewsItem,
  lang: Lang
): string[] {
  const paragraphs: string[] = [];
  const clubIds = (item.relatedClubIds ?? []).filter((id) => state.clubs[id]);
  const playerIds = (item.relatedPlayerIds ?? []).filter((id) => state.players[id]);

  // Categories where the player's season output is part of the story:
  // a bid/rumour prices that output, an injury removes it, an award
  // rewards it. Everywhere else (match reports, board, press, fans)
  // the body already says what happened.
  const OUTPUT_CATS = new Set<NewsItem['category']>([
    'transfer', 'loan', 'rumour', 'award', 'record', 'contract'
  ]);
  if (OUTPUT_CATS.has(item.category) && playerIds[0]) {
    const line = playerOutputLine(state, playerIds[0], lang);
    // Skip when the body already quotes the same output figures.
    if (line && !/本赛季[^。]*出场|appearances this season/.test(item.body)) {
      paragraphs.push(line);
    }
  }

  // The one piece of history that belongs in a transfer story: the same
  // player's previous move. Unrelated club business stays out.
  if (
    (item.category === 'transfer' || item.category === 'loan' || item.category === 'rumour') &&
    playerIds[0]
  ) {
    const prev = (state.globalTransfers ?? []).find(
      (d) => d.playerId === playerIds[0] && d.date < item.date
    );
    if (prev) {
      paragraphs.push(
        pick(
          lang,
          `${prev.playerName} 上一次转会是 ${prev.date}，以 ${formatMoney(prev.fee)} 从 ${prev.fromClubName} 加盟 ${prev.toClubName}。`,
          `${prev.playerName}'s previous move was on ${prev.date}, joining ${prev.toClubName} from ${prev.fromClubName} for ${formatMoney(prev.fee)}.`
        )
      );
    }
  }

  // League-table stories are the one place the table itself is the news.
  if (item.category === 'analytics' && clubIds[0] && !item.paragraphs?.length) {
    const standing = clubStandingLine(state, clubIds[0], lang);
    if (standing && !item.body.includes('排名') && !/sit #/.test(item.body)) {
      paragraphs.push(`${standing}。`.replace('。。', '。'));
    }
  }
  return paragraphs;
}

// ---------------------------------------------------------------------------
// REQ-B2: post-match reaction chain
// ---------------------------------------------------------------------------

export interface PostMatchReactionContext {
  userClubName: string;
  userClubShort: string;
  oppShort: string;
  competitionName: string;
  userGoals: number;
  oppGoals: number;
  result: 'W' | 'D' | 'L';
  isFriendly: boolean;
  isDerby: boolean;
  isCup: boolean;
  mvpName?: string;
  mvpRating?: number;
  cleanSheet: boolean;
  lateWinner: boolean;
}

interface ReactionTableContext {
  rank: number;
  points: number;
  played: number;
  leagueSize: number;
  gapLeader: number;
  gapTop4: number | null;
  cushionAboveDrop: number | null;
  inDropZone: boolean;
  formLine: string;
  nextOppShort: string | null;
  nextOppShortEn: string | null;
  nextOppRank: number | null;
  nextDate: string | null;
}

/** Real table + next-fixture context for the user club, or null pre-season. */
function reactionTableContext(state: GameState): ReactionTableContext | null {
  const club = state.clubs[state.userClubId];
  if (!club) return null;
  const rows = Object.values(state.standings[club.leagueId] ?? {}).sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor
  );
  const idx = rows.findIndex((r) => r.clubId === club.id);
  const next = state.fixtures
    .filter(
      (f) =>
        !f.played &&
        f.date >= state.currentDate &&
        (f.homeClubId === club.id || f.awayClubId === club.id)
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextOppId = next
    ? next.homeClubId === club.id
      ? next.awayClubId
      : next.homeClubId
    : null;
  const nextOpp = nextOppId ? state.clubs[nextOppId] : undefined;
  const nextOppIdx = nextOppId ? rows.findIndex((r) => r.clubId === nextOppId) : -1;
  const base = {
    nextOppShort: nextOpp?.shortName ?? null,
    nextOppShortEn: nextOpp ? displayClubName(nextOpp, true, 'en') : null,
    nextOppRank: nextOppIdx >= 0 && rows[nextOppIdx].played > 0 ? nextOppIdx + 1 : null,
    nextDate: next?.date ?? null
  };
  if (idx < 0 || rows[idx].played === 0) return null;
  const league = state.leagues[club.leagueId];
  const dropIdx = rows.length - (league?.relegationSpots ?? 3);
  return {
    rank: idx + 1,
    points: rows[idx].points,
    played: rows[idx].played,
    leagueSize: rows.length,
    gapLeader: rows[0].points - rows[idx].points,
    gapTop4: rows.length >= 4 ? rows[3].points - rows[idx].points : null,
    cushionAboveDrop:
      dropIdx >= 0 && dropIdx < rows.length ? rows[idx].points - rows[dropIdx].points : null,
    inDropZone: idx >= dropIdx,
    formLine: (rows[idx].form ?? []).slice(-5).join(''),
    ...base
  };
}

/** The one gap that actually matters for this club's season, in words. */
function reactionStakesLine(
  tc: ReactionTableContext,
  voice: 'fans' | 'media' | 'board'
): { zh: string; en: string } {
  if (tc.inDropZone) {
    return {
      zh:
        voice === 'board'
          ? `球队 ${tc.played} 轮后排第 ${tc.rank} 名、${tc.points} 分，正在降级区里——这已经不是状态问题，而是保级形势本身`
          : `球队排第 ${tc.rank} 名、${tc.points} 分，还陷在降级区里，每一分都算数`,
      en:
        voice === 'board'
          ? `${tc.rank}th on ${tc.points} points after ${tc.played} rounds and inside the relegation zone — this is no longer about form, it is about survival`
          : `${tc.rank}th on ${tc.points} points and still in the relegation zone, where every point counts`
    };
  }
  if (tc.cushionAboveDrop !== null && tc.cushionAboveDrop <= 4 && tc.rank > tc.leagueSize / 2) {
    return {
      zh: `球队排第 ${tc.rank} 名，只高出降级区 ${tc.cushionAboveDrop} 分，容错空间薄得像纸`,
      en: `${tc.rank}th, only ${tc.cushionAboveDrop} point(s) above the relegation zone — the margin for error is paper-thin`
    };
  }
  if (tc.rank === 1) {
    return {
      zh: `球队以 ${tc.points} 分领跑积分榜，接下来每一场都是守擂`,
      en: `top of the table on ${tc.points} points, with every match now a defence of first place`
    };
  }
  if (tc.rank <= 4) {
    return {
      zh: `球队排第 ${tc.rank} 名、${tc.points} 分，距榜首 ${tc.gapLeader} 分，欧冠区的位置还要一场一场守`,
      en: `${tc.rank}th on ${tc.points} points, ${tc.gapLeader} behind the leaders, with a Champions League place to defend week by week`
    };
  }
  if (tc.gapTop4 !== null && tc.gapTop4 <= 6 && tc.rank <= 8) {
    return {
      zh: `球队排第 ${tc.rank} 名，距前四只有 ${tc.gapTop4} 分——一轮好结果就能改写欧战格局`,
      en: `${tc.rank}th, only ${tc.gapTop4} point(s) off the top four — one good weekend rewrites the European picture`
    };
  }
  return {
    zh: `球队 ${tc.played} 轮后排第 ${tc.rank} 名、${tc.points} 分，距前四 ${tc.gapTop4 ?? '—'} 分`,
    en: `${tc.rank}th on ${tc.points} points after ${tc.played} rounds, ${tc.gapTop4 ?? '—'} off the top four`
  };
}

/**
 * Build one stance-bearing reaction (fans / media / board, rotating by how
 * many match events the ledger already holds). The three voices are not the
 * same paragraph in different letterheads: fans get mood, streak and the
 * next away day; media get the table arithmetic and form; the board get
 * distance-to-objective and qualitative job pressure. Every clause is
 * gated on real standings/fixtures/ledger data — no table yet, no table
 * talk; a friendly carries no stakes at all.
 */
export function buildPostMatchReaction(
  state: GameState,
  ctx: PostMatchReactionContext
): { title: string; body: string; senderName: string; senderRole: string } {
  const streak = clubResultStreak(state, state.userClubId);
  const matchCount = (state.worldEvents ?? []).filter((e) => e.type === 'match').length;
  // REQ-B3: a 3+ streak is a terrace story first — fans quote the run
  // explicitly instead of the reaction rotating away to media/board.
  const streakStory =
    !ctx.isFriendly &&
    ((streak.kind === 'W' || streak.kind === 'L') && streak.count >= 3);
  const voice =
    ctx.isDerby || ctx.isCup || streakStory
      ? 'fans'
      : (['fans', 'media', 'board'] as const)[matchCount % 3];

  const club = state.clubs[state.userClubId];
  const tc = ctx.isFriendly ? null : reactionTableContext(state);
  const scoreLine = `${ctx.userClubShort} ${ctx.userGoals}-${ctx.oppGoals} ${ctx.oppShort}`;
  const derbyZh = ctx.isDerby ? '德比战' : ctx.isCup ? '杯赛' : ctx.isFriendly ? '热身赛' : '联赛';
  const derbyEn = ctx.isDerby ? 'derby' : ctx.isCup ? 'cup tie' : ctx.isFriendly ? 'friendly' : 'league match';

  const streakZh =
    !ctx.isFriendly && streak.kind === 'W' && streak.count >= 3
      ? `这是球队的 ${streak.count} 连胜。`
      : !ctx.isFriendly && streak.kind === 'L' && streak.count >= 3
        ? `球队已经 ${streak.count} 连败。`
        : !ctx.isFriendly && streak.unbeaten >= 5 && ctx.result !== 'L'
          ? `球队已 ${streak.unbeaten} 场不败。`
          : !ctx.isFriendly && streak.winless >= 5 && ctx.result !== 'W'
            ? `球队已经 ${streak.winless} 场不胜。`
            : '';
  const streakEn =
    !ctx.isFriendly && streak.kind === 'W' && streak.count >= 3
      ? `That is ${streak.count} straight wins.`
      : !ctx.isFriendly && streak.kind === 'L' && streak.count >= 3
        ? `That is ${streak.count} straight defeats.`
        : !ctx.isFriendly && streak.unbeaten >= 5 && ctx.result !== 'L'
          ? `The unbeaten run is now ${streak.unbeaten}.`
          : !ctx.isFriendly && streak.winless >= 5 && ctx.result !== 'W'
            ? `The winless run is now ${streak.winless}.`
            : '';
  const mvpZh = ctx.mvpName
    ? `${ctx.mvpName} 当选全场最佳${ctx.mvpRating ? `（评分 ${ctx.mvpRating.toFixed(1)}）` : ''}。`
    : '';
  const mvpEn = ctx.mvpName
    ? `${ctx.mvpName} was named Player of the Match${ctx.mvpRating ? ` (${ctx.mvpRating.toFixed(1)})` : ''}.`
    : '';
  const nextZh =
    tc?.nextOppShort && !ctx.isFriendly
      ? `下一场对阵${tc.nextOppShort}${tc.nextOppRank ? `（暂列第 ${tc.nextOppRank} 名）` : ''}`
      : '';
  const nextEn =
    tc?.nextOppShortEn && !ctx.isFriendly
      ? `next up are ${tc.nextOppShortEn}${tc.nextOppRank ? ` (#${tc.nextOppRank})` : ''}`
      : '';

  if (voice === 'fans') {
    const moodZh = ctx.isFriendly ? '' : `${fanMoodLabel(state, state.userClubId)}。`;
    const moodEn = ctx.isFriendly ? '' : `${fanMoodLabel(state, state.userClubId)}. `;
    const stakes = tc ? reactionStakesLine(tc, 'fans') : null;
    return {
      title: t(
        ctx.result === 'W'
          ? `球迷反应：${scoreLine}，${derbyZh}取胜`
          : ctx.result === 'L'
            ? `球迷反应：${scoreLine}，${derbyZh}落败`
            : `球迷反应：${scoreLine}，${derbyZh}战平`,
        ctx.result === 'W'
          ? `Fan Reaction: ${scoreLine} — ${derbyEn} won`
          : ctx.result === 'L'
            ? `Fan Reaction: ${scoreLine} — ${derbyEn} lost`
            : `Fan Reaction: ${scoreLine} — ${derbyEn} drawn`
      ),
      body: t(
        `${ctx.userClubName} 在这场${derbyZh}中 ${ctx.userGoals}-${ctx.oppGoals} ${
          ctx.result === 'W' ? '击败' : ctx.result === 'L' ? '不敌' : '战平'
        }${ctx.oppShort}。${mvpZh}${ctx.cleanSheet && ctx.result !== 'L' ? '球队完成零封。' : ''}${ctx.lateWinner ? '制胜球在比赛最后阶段打进，看台彻底沸腾。' : ''}${streakZh}${moodZh}${stakes ? `${stakes.zh}。` : ''}${
          ctx.result === 'L' && streak.kind === 'L' && streak.count >= 3
            ? '终场哨响时，看台上响起了嘘声——球迷要的不是解释，是下一场拿出回应。'
            : ctx.result === 'W' && (ctx.isDerby || ctx.lateWinner)
              ? '终场后球员走向看台，与球迷一起庆祝。'
              : ''
        }${nextZh ? `${nextZh}，${ctx.result === 'L' ? '那会是止血的机会' : '势头能不能延续就看那一场'}。` : ''}`,
        `${ctx.userClubName} ${
          ctx.result === 'W' ? 'beat' : ctx.result === 'L' ? 'lost to' : 'drew with'
        } ${ctx.oppShort} ${ctx.userGoals}-${ctx.oppGoals} in the ${derbyEn}. ${mvpEn}${ctx.cleanSheet && ctx.result !== 'L' ? ' A clean sheet, too.' : ''}${ctx.lateWinner ? ' The winner came late on and the stands erupted.' : ''}${streakEn ? ` ${streakEn}` : ''} ${moodEn}${stakes ? `${stakes.en[0].toUpperCase()}${stakes.en.slice(1)}. ` : ''}${
          ctx.result === 'L' && streak.kind === 'L' && streak.count >= 3
            ? 'There were boos at full-time — the fans want a response next time out, not explanations. '
            : ctx.result === 'W' && (ctx.isDerby || ctx.lateWinner)
              ? 'The players went to the stands to celebrate at full-time. '
              : ''
        }${nextEn ? `${nextEn[0].toUpperCase()}${nextEn.slice(1)} — ${ctx.result === 'L' ? 'a chance to stop the bleeding' : 'where the momentum gets tested'}.` : ''}`
      ),
      senderName: t('球迷看台', 'From the Stands'),
      senderRole: t('球迷反应', 'Fan Reaction')
    };
  }
  if (voice === 'media') {
    const stakes = tc ? reactionStakesLine(tc, 'media') : null;
    const formZh = tc?.formLine ? `近五场走势 ${tc.formLine}，` : '';
    const formEn = tc?.formLine ? `Form over the last five reads ${tc.formLine}. ` : '';
    // Why it matters beyond tonight: the run and the table, not the score.
    const verdictZh =
      ctx.result === 'W' && streak.kind === 'W' && streak.count >= 3
        ? '这已经不是偶然的好状态，而是一支正在成型的球队。'
        : ctx.result === 'L' && streak.kind === 'L' && streak.count >= 3
          ? '问题早已超出单场比赛：攻防两端都在重复同样的错误。'
          : ctx.result === 'L' && streak.winless >= 5
            ? '不胜的场次越拉越长，赛后发布会的问题只会越来越尖锐。'
            : '';
    const verdictEn =
      ctx.result === 'W' && streak.kind === 'W' && streak.count >= 3
        ? 'This is no longer a hot streak; it looks like a team taking shape.'
        : ctx.result === 'L' && streak.kind === 'L' && streak.count >= 3
          ? 'The problems now run deeper than one match: the same errors keep repeating at both ends.'
          : ctx.result === 'L' && streak.winless >= 5
            ? 'The longer the winless run stretches, the sharper the press-conference questions will get.'
            : '';
    return {
      title: t(`媒体点评：${scoreLine}`, `Media Verdict: ${scoreLine}`),
      body: t(
        `${ctx.competitionName}，${ctx.userClubName} ${ctx.userGoals}-${ctx.oppGoals} ${
          ctx.result === 'W' ? '取胜' : ctx.result === 'L' ? '落败' : '战平'
        }。${mvpZh}${ctx.cleanSheet && ctx.result !== 'L' ? '球队完成零封。' : ''}${ctx.lateWinner ? '制胜球在比赛最后阶段打进。' : ''}${streakZh}${formZh}${stakes ? `${stakes.zh}。` : ''}${verdictZh}${nextZh ? `${nextZh}，那将是检验这场${ctx.result === 'W' ? '胜利成色' : ctx.result === 'L' ? '失利代价' : '平局价值'}的真正标尺。` : ''}`,
        `${ctx.userClubName} ${
          ctx.result === 'W' ? 'won' : ctx.result === 'L' ? 'lost' : 'drew'
        } ${ctx.userGoals}-${ctx.oppGoals} in the ${ctx.competitionName}. ${mvpEn}${ctx.cleanSheet && ctx.result !== 'L' ? ' A clean sheet, too.' : ''}${ctx.lateWinner ? ' The winner came late on.' : ''}${streakEn ? ` ${streakEn}` : ''} ${formEn}${stakes ? `${stakes.en[0].toUpperCase()}${stakes.en.slice(1)}. ` : ''}${verdictEn}${nextEn ? ` ${nextEn[0].toUpperCase()}${nextEn.slice(1)}, the real measure of what this ${ctx.result === 'W' ? 'win' : 'result'} was worth.` : ''}`
      ),
      senderName: t('跟队记者', 'Club Correspondent'),
      senderRole: t('媒体点评', 'Media Verdict')
    };
  }
  // Board: no MVP, no colour — objective distance and job pressure only.
  const warning = club?.boardWarningLevel ?? 0;
  const confidence = club?.boardConfidence ?? 60;
  const pressureZh = ctx.isFriendly
    ? '热身赛不计入赛季目标评估，董事会只看体能与伤病情况。'
    : warning >= 2
      ? '董事会已经下过最后通牒，帅位压力处于最高档——接下来每一场都可能成为决定去留的那一场。'
      : warning >= 1
        ? '董事会此前已经发出警告，这场结果会被放进那次谈话的语境里重新审视。'
        : confidence >= 70
          ? '董事会内部对主帅的支持目前稳固，这场结果不会动摇既定计划。'
          : confidence >= 50
            ? '董事会支持尚在，但已经谈不上宽裕，容错空间在收窄。'
            : '董事会内部的耐心明显承压，再来几场这样的结果，讨论就会从战术转向人事。';
  const pressureEn = ctx.isFriendly
    ? 'A friendly does not count toward the season objective; the board are watching fitness and injuries only.'
    : warning >= 2
      ? 'The board have already issued an ultimatum and job pressure is at its highest — any of the next matches could be the one that decides the manager\u2019s future.'
      : warning >= 1
        ? 'The board have already warned the manager, and this result will be read back through that conversation.'
        : confidence >= 70
          ? 'Boardroom support for the manager is currently solid, and this result does not disturb the plan.'
          : confidence >= 50
            ? 'Board support remains, but it is no longer comfortable and the margin for error is narrowing.'
            : 'Patience in the boardroom is visibly strained; a few more results like this and the conversation turns from tactics to personnel.';
  const stakes = tc ? reactionStakesLine(tc, 'board') : null;
  const objectiveZh =
    club?.boardObjective && !ctx.isFriendly
      ? `对照赛季目标「${club.boardObjective}」，${stakes ? stakes.zh : '积分榜形势尚待成型'}。`
      : stakes
        ? `${stakes.zh}。`
        : '';
  const objectiveEn =
    club?.boardObjective && !ctx.isFriendly
      ? `Against the season objective ("${club.boardObjective}"), ${stakes ? stakes.en : 'the table has yet to take shape'}.`
      : stakes
        ? `${stakes.en[0].toUpperCase()}${stakes.en.slice(1)}.`
        : '';
  return {
    title: t(
      `董事会简报：${scoreLine} 赛后评估`,
      `Board Briefing: Post-Match Assessment (${scoreLine})`
    ),
    body: t(
      `董事会收到这场${derbyZh}的赛后简报：${ctx.userClubName} ${ctx.userGoals}-${ctx.oppGoals} ${ctx.oppShort}。${streakZh}${objectiveZh}${pressureZh}${nextZh ? `${nextZh}，董事会会把那一场视为下一个评估节点。` : ''}`,
      `The board have the post-match briefing: ${ctx.userClubName} ${ctx.userGoals}-${ctx.oppGoals} ${ctx.oppShort} in the ${derbyEn}. ${streakEn ? `${streakEn} ` : ''}${objectiveEn} ${pressureEn}${nextEn ? ` ${nextEn[0].toUpperCase()}${nextEn.slice(1)}, which the board will treat as the next checkpoint.` : ''}`
    ),
    senderName: t('董事会办公室', 'Board Office'),
    senderRole: t('董事会简报', 'Board Briefing')
  };
}

// ---------------------------------------------------------------------------
// REQ-B3: media & fan long-term memory
//
// Streaks, captain sales, youth promotions and derby results are written to
// the ledger by their owning systems; this section is where later systems
// (press conferences, fan satisfaction, board confidence) read them back.
// Consequences are qualitative in every player-facing string — numbers stay
// inside the simulation.
// ---------------------------------------------------------------------------

/** Fan satisfaction lives on the commercial state; create it lazily. */
export function fanSatisfactionOf(state: GameState, clubId: string): number {
  const club = state.clubs[clubId];
  if (!club) return 65;
  club.commercial ??= {
    ticketPriceEur: 45,
    jerseyPriceEur: 85,
    fanSatisfaction: clamp(Math.round(62 + (club.reputation - 60) * 0.6), 45, 92),
    merchandiseTier: club.reputation >= 88 ? 2 : 1
  };
  return club.commercial.fanSatisfaction;
}

export function adjustFanSatisfaction(state: GameState, clubId: string, delta: number): number {
  const club = state.clubs[clubId];
  if (!club || delta === 0) return fanSatisfactionOf(state, clubId);
  fanSatisfactionOf(state, clubId); // ensure commercial state exists
  club.commercial!.fanSatisfaction = clamp(club.commercial!.fanSatisfaction + delta, 15, 100);
  return club.commercial!.fanSatisfaction;
}

/** Qualitative terrace mood — the only fan-facing form of the number. */
export function fanMoodLabel(state: GameState, clubId: string): string {
  const v = fanSatisfactionOf(state, clubId);
  return t(
    v >= 82 ? '看台情绪高涨' : v >= 68 ? '球迷总体满意' : v >= 52 ? '球迷耐心正在消耗' : v >= 38 ? '看台怨气明显' : '球迷怒火中烧',
    v >= 82
      ? 'The terraces are buzzing'
      : v >= 68
        ? 'Supporters are broadly content'
        : v >= 52
          ? 'Terrace patience is wearing thin'
          : v >= 38
            ? 'Frustration is audible in the stands'
            : 'The fans are furious'
  );
}

/**
 * Apply the remembered consequence of a user-club result: fan satisfaction
 * and board confidence move with the result, amplified by the streak the
 * ledger already holds (call AFTER recording the match event) and by
 * derby stakes. Returns the deltas for reporting/tests.
 */
export function applyResultMemory(
  state: GameState,
  ctx: { result: 'W' | 'D' | 'L'; isDerby: boolean; isFriendly: boolean }
): { fanDelta: number; boardDelta: number; streakKind: 'W' | 'D' | 'L' | null; streakCount: number } {
  const club = state.clubs[state.userClubId];
  const streak = clubResultStreak(state, state.userClubId);
  if (!club || ctx.isFriendly) {
    return { fanDelta: 0, boardDelta: 0, streakKind: streak.kind, streakCount: streak.count };
  }
  let fanDelta = ctx.result === 'W' ? 3 : ctx.result === 'L' ? -4 : 0;
  let boardDelta = ctx.result === 'W' ? 3 : ctx.result === 'L' ? -4 : 0;
  if (streak.kind === 'W' && streak.count >= 3) {
    fanDelta += 2;
    boardDelta += 1;
  } else if (streak.kind === 'L' && streak.count >= 3) {
    fanDelta -= 3;
    boardDelta -= 2;
  } else if (streak.winless >= 5 && ctx.result !== 'W') {
    fanDelta -= 2;
    boardDelta -= 1;
  } else if (streak.unbeaten >= 5 && ctx.result !== 'L') {
    fanDelta += 1;
  }
  if (ctx.isDerby) {
    fanDelta = Math.round(fanDelta * 1.6);
    boardDelta += ctx.result === 'W' ? 1 : ctx.result === 'L' ? -1 : 0;
  }
  adjustFanSatisfaction(state, club.id, fanDelta);
  club.boardConfidence = clamp(club.boardConfidence + boardDelta, 10, 100);
  return { fanDelta, boardDelta, streakKind: streak.kind, streakCount: streak.count };
}

export type PressTopicKind =
  | 'losing_streak'
  | 'winning_streak'
  | 'captain_sale'
  | 'youth_promotion'
  | 'derby'
  | 'star_injury'
  | 'recent_interaction';

export interface PressTopic {
  kind: PressTopicKind;
  /** Ledger event this topic quotes, when one exists. */
  event?: WorldEvent;
  playerId?: string;
  streakCount?: number;
}

/**
 * The freshest story the press pack would actually ask about, read from the
 * ledger: a 3+ streak beats everything, then a captain sale / youth
 * promotion inside the last fortnight, then derby context.
 */
export function latestPressTopic(
  state: GameState,
  opts: { derbyOpponentId?: string } = {}
): PressTopic | null {
  const clubId = state.userClubId;
  const streak = clubResultStreak(state, clubId);
  if (streak.kind === 'L' && streak.count >= 3) {
    return { kind: 'losing_streak', streakCount: streak.count };
  }
  if (streak.kind === 'W' && streak.count >= 3) {
    return { kind: 'winning_streak', streakCount: streak.count };
  }
  for (const ev of state.worldEvents ?? []) {
    if (!ev.clubIds.includes(clubId)) continue;
    const age = daysBetween(ev.date, state.currentDate);
    if (age < 0 || age > 14) continue;
    if (ev.type === 'transfer' && ev.data?.wasCaptain === true && ev.data?.direction === 'out') {
      return { kind: 'captain_sale', event: ev, playerId: ev.playerIds[0] };
    }
    if (ev.type === 'youth' && ev.data?.kind === 'promotion') {
      return { kind: 'youth_promotion', event: ev, playerId: ev.playerIds[0] };
    }
  }
  if (opts.derbyOpponentId) {
    const lastDerby = (state.worldEvents ?? []).find(
      (ev) =>
        ev.type === 'match' &&
        ev.data?.derby === true &&
        ev.clubIds.includes(clubId) &&
        ev.clubIds.includes(opts.derbyOpponentId!)
    );
    return { kind: 'derby', event: lastDerby };
  }
  return null;
}

/**
 * Delayed echoes: ledger events that promised a follow-up (selling the
 * captain unsettles the dressing room and the terraces a few days later;
 * a youth promotion gets its fan-media moment). Called once per day from
 * advanceDay. Each echo fires exactly once (data.echoed) and lands within
 * a week of the original event.
 */
export function processLedgerEchoes(state: GameState): number {
  const club = state.clubs[state.userClubId];
  if (!club) return 0;
  let fired = 0;
  for (const ev of state.worldEvents ?? []) {
    if (!ev.clubIds.includes(club.id)) continue;
    const due = typeof ev.data?.echoDue === 'string' ? ev.data.echoDue : null;
    if (!due || ev.data?.echoed === true || state.currentDate < due) continue;
    ev.data = { ...ev.data, echoed: true };
    ev.referencedCount += 1;
    fired += 1;
    const player = ev.playerIds[0] ? state.players[ev.playerIds[0]] : undefined;
    const pZh = player?.name ?? String(ev.data?.playerName ?? '队长');
    const pEn = player ? displayPlayerName(player, 'en') : String(ev.data?.playerNameEn ?? pZh);
    if (ev.type === 'transfer' && ev.data?.wasCaptain === true) {
      // Dressing room + terraces react to losing their captain.
      for (const p of Object.values(state.players)) {
        if (p.clubId === club.id && !p.isYouth) p.morale = clamp(p.morale - 3, 15, 100);
      }
      adjustFanSatisfaction(state, club.id, -4);
      club.boardConfidence = clamp(club.boardConfidence - 1, 10, 100);
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `更衣室回响：队长 ${pZh} 离队后的第一周`,
          `Dressing-Room Echo: The First Week Without Captain ${pEn}`
        ),
        subtitle: t('球迷看台与更衣室的双重反应', 'Reaction from the terraces and the dressing room'),
        senderName: t('球迷看台', 'From the Stands'),
        senderRole: t('球迷反应', 'Fan Reaction'),
        body: t(
          `队长 ${pZh} 离队一周，袖标已经易主，但看台上仍有球迷举着写着他名字的横幅。${fanMoodLabel(state, club.id)}。`,
          `A week on from captain ${pEn}'s departure, the armband has changed hands but banners bearing his name are still in the stands. ${fanMoodLabel(state, club.id)}.`
        ),
        relatedClubIds: [club.id],
        relatedPlayerIds: ev.playerIds,
        category: 'press',
        tier: 'notable',
        dedupKey: `captain-echo:${ev.id}`,
        read: false
      });
      recordWorldEvent(state, {
        type: 'fans',
        clubIds: [club.id],
        playerIds: ev.playerIds,
        summary: `Fans and dressing room react to captain ${pEn} leaving`,
        importance: 2,
        data: { kind: 'captain_sale_echo', sourceEventId: ev.id }
      });
    } else if (ev.type === 'youth' && ev.data?.kind === 'promotion') {
      adjustFanSatisfaction(state, club.id, 2);
      if (player && player.clubId === club.id) {
        player.morale = clamp(player.morale + 4, 15, 100);
      }
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `青训之光：球迷为 ${pZh} 的一线队之路打 call`,
          `Academy Pride: Fans Rally Behind ${pEn}'s First-Team Rise`
        ),
        subtitle: t('自家孩子升入一线队，看台格外买账', 'A homegrown promotion the terraces love'),
        senderName: t('看台自媒体联盟', 'Terrace Media Collective'),
        senderRole: t('球迷自媒体', 'Fan Media'),
        body: t(
          `青训出品的 ${pZh} 升入一线队，球迷社媒刷起了他在梯队的集锦。自家孩子登场时，看台的掌声总是格外响。`,
          `Academy product ${pEn} has stepped up to the first team, and fan channels are sharing his youth highlights. One of their own always gets the loudest applause.`
        ),
        relatedClubIds: [club.id],
        relatedPlayerIds: ev.playerIds,
        category: 'youth',
        tier: 'notable',
        dedupKey: `youth-echo:${ev.id}`,
        read: false
      });
    }
  }
  return fired;
}

/** Schedule helper: echo lands 3 days after the event (inside one week). */
export function echoDueDate(state: GameState): string {
  return addDays(state.currentDate, 3);
}
