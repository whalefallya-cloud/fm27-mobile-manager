import { rng } from './rng';
import {
  adjustFanSatisfaction,
  clubResultStreak,
  fanMoodLabel,
  latestPressTopic,
  mediaVoiceFor,
  playerOutputLine,
  pushTemplatedNews,
  recordWorldEvent,
  type PressTopic
} from './worldMemory';
import type {
  Fixture,
  GameState,
  GlobalTransferRecord,
  LiveMatchState,
  Player,
  Position,
  PressConferenceSession,
  PressQuestionItem
} from '../types/game';
import {
  displayClubName,
  displayPlayerName,
  formatDateLocalized,
  t
} from '../i18n';
import {
  displayCity,
  displayLeague,
  displayStadium,
  MENTALITY_EN,
  POSITION_EN,
  SQUAD_STATUS_EN
} from '../i18n/gameLabels';
import {
  addDays,
  calculateMarketValue,
  clamp,
  formatChineseDate,
  formatMoney,
  formatWage,
  positionLabel,
  randInt,
  uid
} from './utils';
import { sortStandings } from './scheduler';
import { getTransferWindowLabel } from './transferEngine';
import { areArchRivals, refreshAgentPitches } from './rivalryAndAgentEngine';
import { boardFactionView } from './managerReputationEngine';
import {
  abilityGrowthLabel,
  familiarityLabel,
  fitnessLabel,
  moraleLabel
} from './qualitativeLabels';

const INJURY_TYPE_EN: Record<string, string> = {
  '硬伤挫伤': 'bruising / impact knock',
  '轻微疲劳酸痛': 'minor muscle soreness',
  '膝盖表皮擦伤': 'minor knee abrasion',
  '半月板半撕裂': 'partial meniscus tear',
  '内侧副韧带一级损伤': 'grade-1 MCL sprain',
  '跟腱深层劳损': 'deep Achilles strain',
  '大腿股二头肌拉伤': 'hamstring strain',
  '大腿肌肉拉伤': 'thigh muscle strain',
  '脚踝韧带中度扭伤': 'moderate ankle ligament sprain',
  '腹股沟拉伤': 'groin strain',
  '小腿轻微拉伤': 'minor calf strain',
  '脚踝轻度扭伤': 'mild ankle sprain',
  '肌肉僵硬微损': 'minor muscle tightness',
  '肌肉拉伤': 'muscle strain',
  '恢复训练': 'rehab training',
  '恢复中': 'recovering'
};

function injuryEn(raw?: string, fallback = 'recovering'): string {
  if (!raw) return fallback;
  return INJURY_TYPE_EN[raw] || raw;
}

/**
 * Editorial rule: one short paragraph of facts that bear directly on
 * this story — an explicit lead the caller wrote for this story, and/or
 * the player's season output when the story prices or removes it.
 * Standings, last results and streaks are never glued onto transfer,
 * injury or scouting stories. Returns '' when there is nothing relevant
 * to add; callers filter empty paragraphs out (short brief, no padding).
 */
function contextParagraph(
  state: GameState,
  opts: {
    clubId?: string;
    playerId?: string;
    leadZh?: string;
    leadEn?: string;
    labelZh?: string;
    labelEn?: string;
  }
): string {
  void opts.clubId;
  void opts.labelZh;
  void opts.labelEn;
  const zhBits = [
    opts.leadZh,
    opts.playerId ? playerOutputLine(state, opts.playerId, 'zh')?.replace(/。$/, '') : null
  ].filter(Boolean) as string[];
  const enBits = [
    opts.leadEn,
    opts.playerId ? playerOutputLine(state, opts.playerId, 'en')?.replace(/\.$/, '') : null
  ].filter(Boolean) as string[];
  if (zhBits.length === 0 && enBits.length === 0) return '';
  return t(
    zhBits.length ? `${zhBits.join('。')}。` : '',
    enBits.length ? `${enBits.join('. ')}.` : ''
  );
}

function posWordEn(pos: Position): string {
  switch (pos) {
    case 'GK':
      return 'goalkeeper';
    case 'DEF':
      return 'defender';
    case 'MID':
      return 'midfielder';
    case 'FWD':
      return 'forward';
  }
}


// ---------------------------------------------------------------------------
// Press stakes context: every question that can quote the table, the
// form, the objective or the manager's job pressure does so from real
// standings/fixtures. Board support is only ever qualitative — the
// raw confidence number never reaches a question or an answer.
// ---------------------------------------------------------------------------

interface LeagueStakes {
  rank: number;
  points: number;
  played: number;
  leagueSize: number;
  /** Points behind 4th (negative when inside the top four). */
  gapTop4: number | null;
  gapLeader: number | null;
  /** Points above the first relegation place (negative when inside). */
  cushionAboveDrop: number | null;
  inDropZone: boolean;
}

function leagueStakes(state: GameState, clubId: string): LeagueStakes | null {
  const club = state.clubs[clubId];
  if (!club) return null;
  const rows = sortStandings(Object.values(state.standings[club.leagueId] ?? {}));
  const idx = rows.findIndex((r) => r.clubId === clubId);
  if (idx < 0 || rows[idx].played === 0) return null;
  const league = state.leagues[club.leagueId];
  const dropSpots = league?.relegationSpots ?? 3;
  const dropIdx = rows.length - dropSpots;
  return {
    rank: idx + 1,
    points: rows[idx].points,
    played: rows[idx].played,
    leagueSize: rows.length,
    gapTop4: rows.length >= 4 ? rows[3].points - rows[idx].points : null,
    gapLeader: rows[0].points - rows[idx].points,
    cushionAboveDrop:
      dropIdx >= 0 && dropIdx < rows.length ? rows[idx].points - rows[dropIdx].points : null,
    inDropZone: idx >= dropIdx
  };
}

/** The one table fact that matters most for this club right now. */
function stakesSentence(state: GameState, clubId: string): { zh: string; en: string } | null {
  const st = leagueStakes(state, clubId);
  if (!st) return null;
  const club = state.clubs[clubId];
  if (st.inDropZone) {
    return {
      zh: `球队 ${st.played} 轮后排第 ${st.rank} 名、${st.points} 分，正在降级区里`,
      en: `${st.rank}th on ${st.points} points after ${st.played} rounds and inside the relegation zone`
    };
  }
  if (st.cushionAboveDrop !== null && st.cushionAboveDrop <= 4 && st.rank > st.leagueSize / 2) {
    return {
      zh: `球队排第 ${st.rank} 名，只高出降级区 ${st.cushionAboveDrop} 分`,
      en: `${st.rank}th, only ${st.cushionAboveDrop} point(s) above the relegation zone`
    };
  }
  if (st.rank <= 4 && st.gapLeader !== null) {
    return {
      zh: st.gapLeader === 0
        ? st.rank === 1 ? `球队领跑积分榜（${st.points} 分）` : `球队排第 ${st.rank} 名、${st.points} 分，与榜首同分`
        : `球队排第 ${st.rank} 名、${st.points} 分，距榜首 ${st.gapLeader} 分`,
      en: st.gapLeader === 0
        ? st.rank === 1 ? `top of the table on ${st.points} points` : `${st.rank}th on ${st.points} points, level with the leaders`
        : `${st.rank}th on ${st.points} points, ${st.gapLeader} behind the leaders`
    };
  }
  if (st.gapTop4 !== null && st.gapTop4 <= 6 && st.rank <= 8) {
    return {
      zh: `球队排第 ${st.rank} 名，距前四 ${st.gapTop4} 分`,
      en: `${st.rank}th, ${st.gapTop4} point(s) off the top four`
    };
  }
  return {
    zh: `球队 ${st.played} 轮后排第 ${st.rank} 名、${st.points} 分，董事会定的目标是「${club.boardObjective}」`,
    en: `${st.rank}th on ${st.points} points after ${st.played} rounds, against a board objective of "${club.boardObjective}"`
  };
}

function recentForm(
  state: GameState,
  clubId: string,
  n = 5
): { w: number; d: number; l: number; points: number; played: number } {
  const matches = state.fixtures
    .filter(
      (f) =>
        f.played &&
        f.competitionType === 'league' &&
        (f.homeClubId === clubId || f.awayClubId === clubId)
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n);
  const form = { w: 0, d: 0, l: 0, points: 0, played: matches.length };
  for (const f of matches) {
    const gf = f.homeClubId === clubId ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
    const ga = f.homeClubId === clubId ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
    if (gf > ga) { form.w += 1; form.points += 3; }
    else if (gf < ga) form.l += 1;
    else { form.d += 1; form.points += 1; }
  }
  return form;
}

/** Job pressure in words only: weakest faction stance + objective gap. */
function jobPressureSentence(state: GameState): { zh: string; en: string } {
  const club = state.clubs[state.userClubId];
  const factions = boardFactionView(state);
  const weakest = [...factions].sort((a, b) => a.support - b.support)[0];
  const factionZh =
    weakest.id === 'chair' ? '主席派' : weakest.id === 'finance' ? '财务派' : '体育总监';
  const factionEn =
    weakest.id === 'chair' ? 'the chairman' : weakest.id === 'finance' ? 'the finance director' : 'the sporting director';
  const warning = club.boardWarningLevel ?? 0;
  if (warning >= 2) {
    return {
      zh: '董事会已经下过最后通牒，这场比赛的结果可能直接决定帅位',
      en: 'the board have already issued an ultimatum, so this result may decide the manager\u2019s future'
    };
  }
  if (warning >= 1) {
    return {
      zh: `董事会已经发出过警告，${factionZh}的态度是「${weakest.stanceZh}」`,
      en: `the board have already warned the manager, and ${factionEn} is ${weakest.stanceEn.toLowerCase()}`
    };
  }
  return {
    zh: `董事会内部${factionZh}最保留，态度是「${weakest.stanceZh}」`,
    en: `inside the boardroom ${factionEn} is the most reserved (${weakest.stanceEn.toLowerCase()})`
  };
}

// ---------------------------------------------------------------------------
// Depth helpers for ambient stories (rumours / scoring chart / league
// check / milestones / monthly reports). Every clause is gated on real
// squad, fixture or standings data; when the data cannot support a claim
// the sentence is omitted, never padded. Hidden numbers (CA/PA, morale,
// board confidence) never appear — qualitative wording only.
// ---------------------------------------------------------------------------

/** Next unplayed fixture for a club, with the opponent's league rank. */
function nextFixtureContext(
  state: GameState,
  clubId: string
): { oppId: string; oppRank: number | null; date: string; competitionName: string } | null {
  const next = state.fixtures
    .filter(
      (f) =>
        !f.played &&
        f.date >= state.currentDate &&
        (f.homeClubId === clubId || f.awayClubId === clubId)
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) return null;
  const oppId = next.homeClubId === clubId ? next.awayClubId : next.homeClubId;
  const opp = state.clubs[oppId];
  let oppRank: number | null = null;
  if (opp) {
    const rows = sortStandings(Object.values(state.standings[opp.leagueId] ?? {}));
    const idx = rows.findIndex((r) => r.clubId === oppId);
    if (idx >= 0 && rows[idx].played > 0) oppRank = idx + 1;
  }
  return { oppId, oppRank, date: next.date, competitionName: next.competitionName };
}

/** Goals a player scored across his club's last n played fixtures (real scorer records). */
function recentGoals(state: GameState, player: Player, n = 5): { goals: number; matches: number } {
  if (!player.clubId) return { goals: 0, matches: 0 };
  const recent = state.fixtures
    .filter(
      (f) => f.played && (f.homeClubId === player.clubId || f.awayClubId === player.clubId)
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n);
  let goals = 0;
  for (const f of recent) {
    goals += (f.goalScorers ?? []).filter((g) => g.playerId === player.id).length;
  }
  return { goals, matches: recent.length };
}

/** Why a suitor would want this player: depth and injuries at his position. */
function buyerNeedSentence(
  state: GameState,
  suitorId: string,
  target: Player
): { zh: string; en: string } {
  const suitor = state.clubs[suitorId];
  const suitorEn = suitor ? displayClubName(suitor, false, 'en') : '';
  const pool = Object.values(state.players).filter(
    (p) => p.clubId === suitorId && !p.isYouth && p.position === target.position
  );
  const injured = pool.filter((p) => p.injuryDays > 0);
  const thinAt = target.position === 'GK' ? 2 : target.position === 'FWD' ? 3 : 5;
  const posZh = positionLabel(target.position);
  const posEn = posWordEn(target.position);
  if (injured.length > 0) {
    return {
      zh: `这桩传闻并非空穴来风：${suitor?.shortName ?? ''} 的${posZh}位置已有 ${injured.length} 人伤停，补强是实打实的需求`,
      en: `The link has a logic to it: ${suitorEn} have ${injured.length} ${posEn}(s) sidelined, so the need is real`
    };
  }
  if (pool.length <= thinAt) {
    return {
      zh: `${suitor?.shortName ?? ''} 一线队${posZh}位置只有 ${pool.length} 人可用，阵容厚度撑不起多线作战，盯上${target.name}并不意外`,
      en: `${suitorEn} have only ${pool.length} senior ${posEn}(s) available — thin cover for a multi-front season, which is why ${displayPlayerName(target, 'en')} is on the list`
    };
  }
  return {
    zh: `不过${suitor?.shortName ?? ''} 的${posZh}位置并不缺人（${pool.length} 名一线队球员），这更像提前布局而非救火，传闻的紧迫性要打个问号`,
    en: `That said, ${suitorEn} are hardly short at ${posEn} (${pool.length} senior options), so this reads more like succession planning than an emergency — the urgency deserves a question mark`
  };
}

/** The selling club's hand: contract, role and minutes decide the price. */
function sellerStanceSentence(
  state: GameState,
  target: Player
): { zh: string; en: string } {
  const yearsLeft = target.contractEndSeason - state.season;
  const statusZh = target.squadStatus;
  const statusEn = SQUAD_STATUS_EN[target.squadStatus] ?? target.squadStatus;
  const apps = target.seasonStats.appearances;
  const nameEn = displayPlayerName(target, 'en');
  if (target.transferListed) {
    return {
      zh: `${target.name} 已被挂牌出售，卖方态度已经摆在桌面上，剩下的只是价格谈判`,
      en: `${nameEn} is already transfer-listed, so the selling club's stance is on the table — only the price remains to be argued`
    };
  }
  if (yearsLeft <= 1) {
    return {
      zh: `他的合同 ${target.contractEndSeason} 年到期，拖下去只会贬值——这是买方压价的最大筹码，也是卖方必须尽快决断的原因`,
      en: `His contract expires in ${target.contractEndSeason}; every month of delay erodes the fee, which is the buyer's biggest lever and why the seller cannot stall`
    };
  }
  if (
    (target.squadStatus === '明星球员' || target.squadStatus === '重要球员' || target.squadStatus === '常规首发') &&
    apps >= 8
  ) {
    return {
      zh: `他在队内是「${statusZh}」，本赛季已出场 ${apps} 次，合同还剩 ${yearsLeft} 年——卖方没有任何贱卖的理由，要价只会往上走`,
      en: `He is a ${statusEn.toLowerCase()} with ${apps} appearances this season and ${yearsLeft} years left on his deal — the seller has no reason to discount, and the asking price will only climb`
    };
  }
  if (apps <= 3 && target.seasonStats.ratingCount >= 0) {
    return {
      zh: `他在队内定位是「${statusZh}」，本赛季仅出场 ${apps} 次，出场时间正是这类传闻最常见的导火索`,
      en: `His role is ${statusEn.toLowerCase()} and he has played only ${apps} time(s) this season — playing time is the usual spark behind links like this`
    };
  }
  return {
    zh: `他在队内定位是「${statusZh}」，合同到 ${target.contractEndSeason} 年，卖方握有主动权`,
    en: `He is a ${statusEn.toLowerCase()} under contract until ${target.contractEndSeason}, so the selling club hold the cards`
  };
}

/**
 * REQ-B3: the question the press pack would actually lead with, quoted from
 * the world ledger — a losing/winning streak, the captain just sold, a
 * youth promotion, or derby history. Returns null when nothing fresh is
 * on the record, and the generic questions stand.
 */
function contextualPressQuestion(
  state: GameState,
  phase: 'pre_match' | 'post_match',
  oppClubId: string
): PressQuestionItem | null {
  const userClub = state.clubs[state.userClubId];
  const oppClub = state.clubs[oppClubId];
  const isDerby = oppClub ? areArchRivals(state.clubs, userClub.id, oppClub.id) : false;
  const topic: PressTopic | null = latestPressTopic(state, {
    derbyOpponentId: isDerby ? oppClubId : undefined
  });
  if (!topic) return null;
  if (topic.event) topic.event.referencedCount += 1;
  const player = topic.playerId ? state.players[topic.playerId] : undefined;
  const pZh = player?.name ?? String(topic.event?.data?.playerName ?? '他');
  const pEn = player
    ? displayPlayerName(player, 'en')
    : String(topic.event?.data?.playerNameEn ?? pZh);
  const oppZh = oppClub?.shortName ?? '对手';
  const oppEn = oppClub ? displayClubName(oppClub, true, 'en') : 'the opposition';
  const streak = topic.streakCount ?? clubResultStreak(state, userClub.id).count;
  const stakes = stakesSentence(state, userClub.id);
  const pressure = jobPressureSentence(state);
  const newCaptain = userClub.tactics.captainId
    ? state.players[userClub.tactics.captainId]
    : undefined;

  switch (topic.kind) {
    case 'losing_streak':
      return {
        reporter: t('大卫·奥恩斯坦', 'David Ornstein'),
        outlet: 'The Athletic',
        topic: topic.kind,
        question: t(
          `球队已经 ${streak} 连败，${fanMoodLabel(state, userClub.id)}${stakes ? `；${stakes.zh}` : ''}，${pressure.zh}。${phase === 'pre_match' ? `对阵 ${oppZh} 之前` : '这场之后'}，您拿什么说服球迷和董事会相信颓势能被扭转——是战术调整，还是您自己的帅位先要保住？`,
          `That is ${streak} straight defeats, and ${fanMoodLabel(state, userClub.id).toLowerCase()}${stakes ? `; you are ${stakes.en}` : ''}, and ${pressure.en}. ${phase === 'pre_match' ? `Before facing ${oppEn}` : 'After this one'}, what convinces supporters and the board this can turn — a tactical fix, or is your own job now the first thing to save?`
        ),
        choices: [
          {
            label: t(
              `“${streak} 连败的责任在我。球员们没有躲，我也不会躲——下一场我们会用表现回答。”`,
              `"The ${streak} defeats are on me. The players are not hiding and neither am I — we will answer with our performance."`
            ),
            effectText: t('更衣室士气回暖 · 球迷怒气稍缓 · 董事会略有保留', 'Dressing room steadied · Terrace anger cools slightly · Board reserved'),
            moraleDelta: 3,
            confidenceDelta: -1,
            reputationDelta: 1
          },
          {
            label: t(
              '“连败里有运气成分，但问题是真实的。我们已经在训练里针对性修正，细节不便公开。”',
              '"There is luck in this run, but the problems are real. We are fixing them in training; the details stay in-house."'
            ),
            effectText: t('董事会态度缓和 · 更衣室气氛平稳', 'Board reassured · Dressing room steady'),
            moraleDelta: 1,
            confidenceDelta: 2,
            reputationDelta: 0
          },
          {
            label: t(
              '“外界的噪音我不关心。球队内部很团结，成绩会自己说话。”',
              '"I do not listen to outside noise. The group is united and results will speak for themselves."'
            ),
            effectText: t('媒体热议 · 球迷更加不满 · 更衣室士气回暖', 'Media talking point · Fans more frustrated · Squad rallies'),
            moraleDelta: 2,
            confidenceDelta: -2,
            reputationDelta: 0,
            influenceDelta: 1
          }
        ]
      };
    case 'winning_streak':
      return {
        reporter: 'Alex Bell',
        outlet: 'BBC Sport',
        topic: topic.kind,
        question: t(
          `球队已经 ${streak} 连胜，${fanMoodLabel(state, userClub.id)}${stakes ? `；${stakes.zh}` : ''}。董事会定的目标是「${userClub.boardObjective}」——这波势头之后，目标是不是该往上调了？`,
          `${streak} straight wins and ${fanMoodLabel(state, userClub.id).toLowerCase()}${stakes ? `; you are ${stakes.en}` : ''}. The board objective was "${userClub.boardObjective}" — after this run, should the target move up?`
        ),
        choices: [
          {
            label: t(
              `“${streak} 连胜是全队拼出来的，但每一场都是新的考试。我们享受势头，也敬畏下一场。”`,
              `"${streak} wins were earned together, but every match is a new exam. We enjoy the momentum and respect what comes next."`
            ),
            effectText: t('更衣室士气大振 · 球迷情绪高涨 · 董事会颇为满意', 'Dressing room buzzing · Terraces delighted · Board well pleased'),
            moraleDelta: 3,
            confidenceDelta: 2,
            reputationDelta: 1
          },
          {
            label: t(
              '“连胜说明我们的体系在运转。目标不变，一场一场来。”',
              '"The run shows our system works. The target does not change — one match at a time."'
            ),
            effectText: t('董事会颇为满意 · 全队士气回暖', 'Board well pleased · Squad morale lifts'),
            moraleDelta: 2,
            confidenceDelta: 2,
            reputationDelta: 0
          }
        ]
      };
    case 'captain_sale':
      return {
        reporter: t('马特奥·莫雷托', 'Matteo Moretto'),
        outlet: 'Sky Sports',
        topic: topic.kind,
        question: t(
          `队长 ${pZh} 刚刚离队，更衣室和看台的情绪都还没平复${newCaptain && newCaptain.id !== topic.playerId ? `，袖标交给了 ${newCaptain.name}` : ''}。逆境里喊话的那个人走了，${stakes ? `${stakes.zh}，` : ''}这支球队靠什么稳住？`,
          `Captain ${pEn} has just left and neither the dressing room nor the terraces have settled${newCaptain && newCaptain.id !== topic.playerId ? `, with the armband passing to ${displayPlayerName(newCaptain, 'en')}` : ''}. The voice in adversity is gone${stakes ? ` and you are ${stakes.en}` : ''} — what holds this team together now?`
        ),
        choices: [
          {
            label: t(
              `“${pZh} 为俱乐部付出了一切，我们祝他好运。袖标会交给同样能扛起球队的人，更衣室不会散。”`,
              `"${pEn} gave everything for this club and we wish him well. The armband goes to someone who can carry this team — the dressing room will not fracture."`
            ),
            effectText: t('更衣室气氛回暖 · 球迷情绪稍缓', 'Dressing room steadied · Terrace mood softens'),
            moraleDelta: 3,
            confidenceDelta: 1,
            reputationDelta: 1
          },
          {
            label: t(
              '“这是俱乐部层面的决定，着眼于球队的长期结构。我的工作是让现有阵容踢出最高水平。”',
              '"This was a club decision made for the long-term structure. My job is to get the most from the squad I have."'
            ),
            effectText: t('董事会态度缓和 · 更衣室气氛略受影响', 'Board reassured · Dressing room slightly deflated'),
            moraleDelta: -1,
            confidenceDelta: 2,
            reputationDelta: 0
          }
        ]
      };
    case 'youth_promotion':
      return {
        reporter: t('张远', 'Zhang Yuan'),
        outlet: t('懂球帝驻欧前线', 'Dongqiudi Europe Desk'),
        topic: topic.kind,
        question: t(
          `青训小将 ${pZh}${player ? `（${player.age} 岁，${positionLabel(player.position)}）` : ''}刚升入一线队，球迷对自家孩子格外期待${stakes ? `，但${stakes.zh}` : ''}。成绩压力之下，您真敢给他首发分钟，还是只让他坐在替补席上？`,
          `Academy youngster ${pEn}${player ? ` (${player.age}, ${posWordEn(player.position)})` : ''} has just stepped up and supporters are especially invested in one of their own${stakes ? `, but you are ${stakes.en}` : ''}. Under that pressure, will he really start matches — or just sit on the bench?`
        ),
        choices: [
          {
            label: t(
              `“${pZh} 升上来不是做样子的。他会在合适的比赛里得到分钟，球迷会亲眼看到他成长。”`,
              `"${pEn} is not here for show. He will get minutes in the right matches and the fans will watch him grow."`
            ),
            effectText: t('球迷情绪高涨 · 青训梯队受鼓舞 · 董事会态度缓和', 'Terraces delighted · Academy inspired · Board reassured'),
            moraleDelta: 2,
            confidenceDelta: 1,
            reputationDelta: 1,
            influenceDelta: 1
          },
          {
            label: t(
              '“年轻球员需要保护。我们会控制他的出场节奏，先从训练和杯赛开始。”',
              '"Young players need protecting. We will manage his minutes carefully, starting with training and cup ties."'
            ),
            effectText: t('董事会颇为满意 · 球迷略感失望', 'Board well pleased · Fans slightly deflated'),
            moraleDelta: 1,
            confidenceDelta: 2,
            reputationDelta: 0
          }
        ]
      };
    case 'derby': {
      const last = topic.event;
      const lastZh = last
        ? `两队上一次交手是 ${last.summary}。`
        : '这是本赛季两队第一次碰面。';
      const lastEn = last
        ? `The last meeting finished ${last.summary}.`
        : 'This is the first meeting between the sides this season.';
      const oppStakes = oppClub ? leagueStakes(state, oppClub.id) : null;
      return {
        reporter: t('克莱尔·杜波依斯', 'Claire Dubois'),
        outlet: t('队报 / L’Équipe', 'L’Équipe'),
        topic: topic.kind,
        question: t(
          `死敌交手从来不只是三分。${lastZh}${stakes ? `${stakes.zh}` : ''}${oppStakes ? `，${oppZh}排第 ${oppStakes.rank} 名` : ''}。输掉德比，球迷和董事会哪边的反应更让您担心？`,
          `A derby is never just three points. ${lastEn}${stakes ? ` You are ${stakes.en}` : ''}${oppStakes ? ` and ${oppEn} sit ${oppStakes.rank}th` : ''}. Lose this one, and whose reaction worries you more — the terraces or the boardroom?`
        ),
        choices: [
          {
            label: t(
              '“我们清楚这场比赛在看台心里的分量。球员会带着球迷的情绪上场，但头脑必须冷静。”',
              '"We know what this match means in the stands. The players will carry that emotion onto the pitch — with cool heads."'
            ),
            effectText: t('球迷情绪高涨 · 更衣室士气大振', 'Terraces roaring · Dressing room buzzing'),
            moraleDelta: 3,
            confidenceDelta: 1,
            reputationDelta: 1,
            influenceDelta: 1
          },
          {
            label: t(
              '“德比也好，普通联赛也罢，准备方式都一样。情绪过热只会送给对手机会。”',
              '"Derby or not, preparation stays the same. Overheating only hands chances to the opposition."'
            ),
            effectText: t('董事会颇为满意 · 球迷略感扫兴', 'Board well pleased · Fans a little deflated'),
            moraleDelta: 1,
            confidenceDelta: 2,
            reputationDelta: 0
          }
        ]
      };
    }
    default:
      return null;
  }
}

/**
 * Generates an authentic 5-question PRE-MATCH Press Conference strictly grounded in pre-kickoff context.
 */
export function createPreMatchPressConference(
  state: GameState,
  fixture: Fixture
): PressConferenceSession {
  const userClub = state.clubs[state.userClubId];
  const isHome = fixture.homeClubId === userClub.id;
  const oppClub = state.clubs[isHome ? fixture.awayClubId : fixture.homeClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === userClub.id && !p.isYouth);
  const injuredPlayer = squad.find((p) => p.injuryDays > 0);
  const topStar = [...squad].sort((a, b) => b.ca - a.ca)[0];

  const userShortEn = displayClubName(userClub, true, 'en');
  const oppEn = displayClubName(oppClub, false, 'en');
  const oppShortEn = displayClubName(oppClub, true, 'en');
  const compEn = displayLeague(fixture.competitionName, 'en');
  const injEn = injuredPlayer ? displayPlayerName(injuredPlayer, 'en') : '';
  const starEn = topStar ? displayPlayerName(topStar, 'en') : 'your star forward';
  const userStadEn = displayStadium(userClub.stadiumName, 'en');
  const oppStadEn = displayStadium(oppClub.stadiumName, 'en');
  const oppMgrNameEn = oppClub.aiManager?.name ?? `${oppShortEn} boss`;
  const stakes = stakesSentence(state, userClub.id);
  const pressure = jobPressureSentence(state);
  const form = recentForm(state, userClub.id);
  const oppForm = recentForm(state, oppClub.id);
  const oppStakes = leagueStakes(state, oppClub.id);
  const lastMeeting = state.fixtures
    .filter(
      (f) =>
        f.played &&
        ((f.homeClubId === userClub.id && f.awayClubId === oppClub.id) ||
          (f.homeClubId === oppClub.id && f.awayClubId === userClub.id))
    )
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const lastMeetingZh = lastMeeting
    ? `两队上次交手 ${lastMeeting.homeGoals}-${lastMeeting.awayGoals}（${formatChineseDate(lastMeeting.date)}）`
    : '两队本赛季还没交过手';
  const lastMeetingEn = lastMeeting
    ? `the last meeting finished ${lastMeeting.homeGoals}-${lastMeeting.awayGoals}`
    : 'the sides have not met yet this season';
  const starRecentGoals = topStar
    ? state.fixtures
        .filter((f) => f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5)
        .reduce(
          (sum, f) => sum + (f.goalScorers ?? []).filter((g) => g.playerId === topStar.id).length,
          0
        )
    : 0;
  const coverCount = injuredPlayer
    ? squad.filter(
        (pl) => pl.position === injuredPlayer.position && pl.injuryDays === 0 && pl.id !== injuredPlayer.id
      ).length
    : 0;

  const questions: PressQuestionItem[] = [
    {
      reporter: 'Alex Bell',
      outlet: 'BBC Sport',
      question: t(
        `主教练先生，${stakes ? `${stakes.zh}，` : ''}近 ${form.played} 场联赛 ${form.w} 胜 ${form.d} 平 ${form.l} 负。本场${isHome ? '主场' : '客场'}对阵 ${oppClub.name}${oppStakes ? `（第 ${oppStakes.rank} 名）` : ''}，${lastMeetingZh}。这场的结果对董事会目标「${userClub.boardObjective}」意味着什么？`,
        `Boss, ${stakes ? `you are ${stakes.en}, ` : ''}with ${form.w}W ${form.d}D ${form.l}L from the last ${form.played} league matches. ${isHome ? 'At home to' : 'Away at'} ${oppEn}${oppStakes ? ` (${oppStakes.rank}th)` : ''}, and ${lastMeetingEn}. What does this result mean for the board objective — "${userClub.boardObjective}"?`
      ),
      choices: [
        {
          label: t(
            '“我们尊重对手，但全队早已做好全取三分的战术准备！”',
            '"We respect them, but the squad is fully prepared to take all three points!"'
          ),
          effectText: t(
            '更衣室士气明显提振 · 俱乐部影响力有所提升',
            'Dressing room clearly lifted · Club influence grows'
          ),
          moraleDelta: 3,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 1
        },
        {
          label: t(
            '“这将是一场艰难的消耗战，保持防守阵型紧凑比一切都重要。”',
            '"It will be a tough battle. Staying compact defensively matters more than anything."'
          ),
          effectText: t(
            '董事会颇为满意 · 更衣室气氛回暖',
            'Board well pleased · Mood in camp improves'
          ),
          moraleDelta: 1,
          confidenceDelta: 2,
          reputationDelta: 0
        },
        {
          label: t(
            '“以我们的阵容实力，只要正常踢出节奏胜利顺理成章。”',
            '"With the quality in this squad, if we play our natural game the result will follow."'
          ),
          effectText: t(
            '声望有所提升 · 士气回暖（媒体热议）',
            'Reputation grows · Morale lifts (Talking point)'
          ),
          moraleDelta: 1,
          confidenceDelta: -1,
          reputationDelta: 1,
          influenceDelta: 2
        }
      ]
    },
    {
      reporter: t('马特奥·莫雷托', 'Matteo Moretto'),
      outlet: 'Sky Sports',
      question: injuredPlayer
        ? t(
            `${injuredPlayer.name} 本赛季已出场 ${injuredPlayer.seasonStats.appearances} 次、${injuredPlayer.seasonStats.goals} 球 ${injuredPlayer.seasonStats.assists} 助攻，如今因伤缺阵（预计还需 ${injuredPlayer.injuryDays} 天），同位置只剩 ${coverCount} 名健康球员。首发部署被打乱到什么程度？`,
            `${injEn} has ${injuredPlayer.seasonStats.appearances} appearances, ${injuredPlayer.seasonStats.goals} goals and ${injuredPlayer.seasonStats.assists} assists this season, but is out injured (around ${injuredPlayer.injuryDays} day(s) left) with only ${coverCount} fit player(s) in his position. How badly does that disrupt your XI?`
          )
        : t(
            `全队几乎全员齐整，近 ${form.played} 场拿了 ${form.points} 分。阵容完整的时候，输球是不是就没有借口了？`,
            `A near-full squad and ${form.points} points from the last ${form.played}. With everyone fit, is there any excuse left for a defeat?`
          ),
      choices: injuredPlayer
        ? [
            {
              label: t(
                `“${injuredPlayer.name} 的缺席确实是损失，但替补席上的年轻人已准备好挺身而出！”`,
                `"Missing ${injEn} is a blow, but the players waiting on the bench are ready to step up!"`
              ),
              effectText: t(
                '全队士气明显提振 · 青训/替补受鼓舞',
                'Squad clearly lifted · Fringe players inspired'
              ),
              moraleDelta: 3,
              confidenceDelta: 1,
              reputationDelta: 0
            },
            {
              label: t(
                '“医疗组和教练组正密切配合，我们具备足够的战术方案填补空缺。”',
                '"Our medical and coaching staff are aligned, and we have enough tactical solutions to cover."'
              ),
              effectText: t(
                '董事会颇为满意 · 声望有所提升',
                'Board well pleased · Reputation grows'
              ),
              moraleDelta: 1,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
        : [
            {
              label: t(
                '“感谢队医与体能团队的辛勤付出，健康的阵容是我们冲刺的底气！”',
                '"Credit to our physios and sports scientists — a healthy squad gives us real momentum!"'
              ),
              effectText: t(
                '全队士气回暖 · 董事会态度缓和',
                'Squad morale lifts · Board reassured'
              ),
              moraleDelta: 2,
              confidenceDelta: 1,
              reputationDelta: 0
            },
            {
              label: t(
                '“竞争上岗会极其激烈，每位球员都必须在训练中拼尽全力。”',
                '"Competition for places is fierce. Every player has to earn their shirt in training."'
              ),
              effectText: t(
                '董事会颇为满意 · 声望有所提升',
                'Board well pleased · Reputation grows'
              ),
              moraleDelta: 0,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
    },
    {
      reporter: t('张远', 'Zhang Yuan'),
      outlet: t('懂球帝驻欧前线', 'Dongqiudi Europe Desk'),
      question: t(
        `${topStar?.name ?? '核心攻击手'} 本赛季 ${topStar?.seasonStats.appearances ?? 0} 场 ${topStar?.seasonStats.goals ?? 0} 球 ${topStar?.seasonStats.assists ?? 0} 助攻，近 5 场打进 ${starRecentGoals} 球${topStar && topStar.contractEndSeason <= state.season + 1 ? `，合同 ${topStar.contractEndSeason} 年到期，续约还没谈妥` : ''}。球队的进攻是不是太依赖他一个人了？`,
        `${starEn} has ${topStar?.seasonStats.goals ?? 0} goals and ${topStar?.seasonStats.assists ?? 0} assists in ${topStar?.seasonStats.appearances ?? 0} appearances, ${starRecentGoals} goals in his last five${topStar && topStar.contractEndSeason <= state.season + 1 ? `, and a contract running to ${topStar.contractEndSeason} still unsigned` : ''}. Is this attack too dependent on one man?`
      ),
      choices: [
        {
          label: t(
            `“${topStar?.name ?? '核心球员'} 拥有决定比赛的瞬间天赋，我们会为他拉开肋部空间。”`,
            `"${starEn} has match-winning quality, and we'll look to open up the half-spaces for him."`
          ),
          effectText: t(
            '全队士气回暖 · 声望有所提升',
            'Squad morale lifts · Reputation grows'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        },
        {
          label: t(
            '“足球是 11 个人的整体艺术，我更看重全队攻防一体、不依赖单一球星。”',
            '"Football is a team game of eleven. We defend and attack as a unit without relying on one star."'
          ),
          effectText: t(
            '全队士气回暖 · 董事会态度缓和',
            'Squad morale lifts · Board reassured'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: t('卢卡·费拉里', 'Luca Ferrari'),
      outlet: t('欧陆战术观察报', 'European Tactical Observer'),
      question: t(
        `${oppClub.shortName} 主帅 ${oppClub.aiManager?.name ?? ''} 的球队近 ${oppForm.played} 场 ${oppForm.w} 胜 ${oppForm.d} 平 ${oppForm.l} 负${oppStakes ? `、排第 ${oppStakes.rank} 名` : ''}。您研究过他们哪一段比赛？破局的关键在哪片区域——还是说，您更担心自己的防线？`,
        `${oppMgrNameEn}'s side are ${oppForm.w}W ${oppForm.d}D ${oppForm.l}L from their last ${oppForm.played}${oppStakes ? ` and sit ${oppStakes.rank}th` : ''}. Which of their matches did you study, and where is this game decided — or are you more worried about your own defence?`
      ),
      choices: [
        {
          label: t(
            '“中场争夺与由守转攻的 5 秒反抢将直接决定比赛走势。”',
            '"The midfield duel and the five-second counter-press in transition will swing this game."'
          ),
          effectText: t(
            '战术声望有所提升 · 董事会态度缓和',
            'Tactical reputation grows · Board reassured'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: t(
            '“赛前不方便透露具体针对方案，答案会在开哨后球场上揭晓。”',
            '"I won\'t give away our exact plan before kick-off — you\'ll see it once the whistle blows."'
          ),
          effectText: t(
            '媒体热度上升 · 商业影响力有所提升',
            'Media buzz grows · Club influence grows'
          ),
          moraleDelta: 1,
          confidenceDelta: 0,
          reputationDelta: 0,
          influenceDelta: 1
        }
      ]
    },
    {
      reporter: t('克莱尔·杜波依斯', 'Claire Dubois'),
      outlet: t('队报 / L’Équipe', 'L’Équipe'),
      question: isHome
        ? t(
            `主场${userClub.stadiumName}的看台最近${fanMoodLabel(state, userClub.id)}，${pressure.zh}。开赛前您有什么话想对支持者说——承诺，还是只谈过程？`,
            `The ${userStadEn} crowd is ${fanMoodLabel(state, userClub.id).toLowerCase()} and ${pressure.en}. Before kick-off, what do you say to the supporters — a promise, or only process?`
          )
        : t(
            `客场远征 ${oppClub.stadiumName}，随队球迷要跑很远，${pressure.zh}。如果先丢球，您拿什么稳住球队和看台？`,
            `A long away trip to ${oppStadEn} for the travelling fans, and ${pressure.en}. Concede first, and what steadies the team — and the away end?`
          ),
      choices: [
        {
          label: t(
            '“无论主客场，只要球迷始终站在我们身后，球队就会战斗到第 90 分钟最后一秒！”',
            '"Home or away, when the fans stay behind us, this team will fight until the final whistle!"'
          ),
          effectText: t(
            '全队士气回暖 · 商业影响力明显提升',
            'Squad morale lifts · Club influence grows notably'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 2
        },
        {
          label: t(
            '“球迷只需要尽情呐喊，把胜负重担交到我和场上小伙子肩上。”',
            '"The supporters just need to bring the noise — leave the pressure to me and the lads."'
          ),
          effectText: t(
            '声望有所提升 · 全队士气回暖',
            'Reputation grows · Squad morale lifts'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        }
      ]
    }
  ];

  // REQ-B3: lead with the freshest ledger story when there is one.
  const topicQ = contextualPressQuestion(state, 'pre_match', oppClub.id);
  if (topicQ) questions[0] = topicQ;

  return {
    id: uid('press_pre'),
    fixtureId: fixture.id,
    phase: 'pre_match',
    title: t(
      `赛前新闻发布会：${userClub.shortName} VS ${oppClub.shortName}`,
      `Pre-Match Press Conference: ${userShortEn} vs ${oppShortEn}`
    ),
    subtitle: t(
      `${fixture.competitionName} · ${formatChineseDate(fixture.date)} · 5题直击`,
      `${compEn} · ${formatDateLocalized(fixture.date, 'en')} · 5 Questions`
    ),
    questions,
    completed: false
  };
}

/**
 * Generates an authentic 5-question POST-MATCH Press Conference strictly grounded in what JUST happened.
 */
export function createPostMatchPressConference(
  state: GameState,
  fixture: Fixture,
  match: LiveMatchState
): PressConferenceSession {
  const userClub = state.clubs[state.userClubId];
  const isUserHome = fixture.homeClubId === userClub.id;
  const oppClub = state.clubs[isUserHome ? fixture.awayClubId : fixture.homeClubId];
  const userGoals = isUserHome ? match.homeScore : match.awayScore;
  const oppGoals = isUserHome ? match.awayScore : match.homeScore;
  const won = userGoals > oppGoals || match.penaltiesResult?.winnerId === userClub.id;
  const drew = userGoals === oppGoals && !match.penaltiesResult;

  const userMps = isUserHome ? match.homePlayers : match.awayPlayers;
  const mvp = [...userMps].sort((a, b) => b.rating - a.rating)[0];
  const redCardEvt = match.events.find((e) => e.type === 'red');
  const penEvt = match.events.find((e) => e.type === 'penalty_scored' || e.type === 'penalty_missed');

  const resultScoreText = `${match.homeScore}-${match.awayScore}`;
  const userShortEn = displayClubName(userClub, true, 'en');
  const oppShortEn = displayClubName(oppClub, true, 'en');
  const compEn = displayLeague(fixture.competitionName, 'en');
  const mvpPlayerObj = mvp ? state.players[mvp.playerId] : undefined;
  const mvpEn = mvpPlayerObj ? displayPlayerName(mvpPlayerObj, 'en') : mvp?.name ?? 'your standout performer';
  const stakes = stakesSentence(state, userClub.id);
  const pressure = jobPressureSentence(state);
  // Score progression from the match's own goal events: who led, when
  // it turned, whether the decisive goal came late.
  const goalEvents = match.events
    .filter((e) => e.type === 'goal' || e.type === 'penalty_scored')
    .sort((a, b) => a.minute - b.minute);
  const firstGoal = goalEvents[0];
  const lastGoal = goalEvents[goalEvents.length - 1];
  const userLedFirst = firstGoal ? firstGoal.clubId === userClub.id : null;
  const lateDecisive =
    lastGoal && lastGoal.minute >= 85 && Math.abs(userGoals - oppGoals) === 1
      ? lastGoal
      : null;
  const progressionZh =
    goalEvents.length === 0
      ? '全场没有进球'
      : `${userLedFirst ? '你们先取得领先' : '你们先丢球'}（第 ${firstGoal.minute} 分钟）${lateDecisive ? `，胜负直到第 ${lateDecisive.minute} 分钟才分出` : ''}`;
  const progressionEn =
    goalEvents.length === 0
      ? 'a goalless match'
      : `you ${userLedFirst ? 'scored first' : 'conceded first'} in the ${firstGoal.minute}th minute${lateDecisive ? ` and the result was only settled in the ${lateDecisive.minute}th` : ''}`;
  const subsUsed = isUserHome ? match.homeSubsUsed : match.awaySubsUsed;
  const subScorer = match.events.find(
    (e) =>
      (e.type === 'goal' || e.type === 'penalty_scored') &&
      e.playerId &&
      match.events.some((sub) => sub.type === 'sub' && sub.playerId === e.playerId && sub.minute < e.minute)
  );
  const nextFixture = state.fixtures
    .filter(
      (f) => !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextOpp = nextFixture
    ? state.clubs[nextFixture.homeClubId === userClub.id ? nextFixture.awayClubId : nextFixture.homeClubId]
    : undefined;
  const redMinute = redCardEvt?.minute;
  const penMinute = penEvt?.minute;

  const questions: PressQuestionItem[] = [
    {
      reporter: 'Alex Bell',
      outlet: 'BBC Sport',
      question: won
        ? t(
            `${resultScoreText} 赢下 ${oppClub.shortName}，${progressionZh}。${stakes ? `${stakes.zh}。` : ''}这场胜利改变了什么——是排名、信心，还是董事会看您的眼光？`,
            `A ${resultScoreText} win over ${oppShortEn}, and ${progressionEn}. ${stakes ? `You are ${stakes.en}. ` : ''}What does this win actually change — the table, the belief, or how the board sees you?`
          )
        : drew
          ? t(
              `${resultScoreText} 战平 ${oppClub.shortName}，${progressionZh}。${stakes ? `${stakes.zh}，` : ''}这 1 分是赚了还是亏了？`,
              `${resultScoreText} with ${oppShortEn}, and ${progressionEn}. ${stakes ? `You are ${stakes.en} — ` : ''}is this point gained or two dropped?`
            )
          : t(
              `${resultScoreText} 输给 ${oppClub.shortName}，${progressionZh}。${stakes ? `${stakes.zh}，` : ''}${pressure.zh}。问题出在排兵布阵，还是球员执行？`,
              `A ${resultScoreText} defeat to ${oppShortEn}, and ${progressionEn}. ${stakes ? `You are ${stakes.en}, and ` : ''}${pressure.en}. Was this the setup, or the execution?`
            ),
      choices: won
        ? [
            {
              label: t(
                '“功劳属于场上拼抢的每一位球员，从防线到锋线的整体性做得无可挑剔！”',
                '"All credit goes to every player on the pitch — from back to front our teamwork was spotless!"'
              ),
              effectText: t(
                '更衣室士气大振 · 董事会颇为满意',
                'Dressing room buzzing · Board well pleased'
              ),
              moraleDelta: 4,
              confidenceDelta: 2,
              reputationDelta: 0
            },
            {
              label: t(
                '“胜利固然开心，但我们下半场还有几处机会处理可以更冷静，回去要复盘。”',
                '"Happy with the win, though we can be calmer in the final third after the break. We\'ll review it."'
              ),
              effectText: t(
                '董事会颇为满意 · 主帅声望有所提升',
                'Board well pleased · Reputation grows'
              ),
              moraleDelta: 1,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
        : drew
          ? [
              {
                label: t(
                  '“比赛强度很高，这一分是全队咬牙拼回来的，但我们确实配得上更多机会。”',
                  '"High intensity out there. The lads fought hard for that point, though we probably deserved more."'
                ),
                effectText: t(
                  '全队士气回暖 · 董事会态度缓和',
                  'Squad morale lifts · Board reassured'
                ),
                moraleDelta: 2,
                confidenceDelta: 1,
                reputationDelta: 0
              },
              {
                label: t(
                  '“错失了一些门前良机略显遗憾，不过防守纪律和客场韧性值得肯定。”',
                  '"Frustrating to miss a few big chances, but our defensive discipline and grit deserve credit."'
                ),
                effectText: t(
                  '董事会颇为满意 · 主帅声望有所提升',
                  'Board well pleased · Reputation grows'
                ),
                moraleDelta: 1,
                confidenceDelta: 2,
                reputationDelta: 1
              }
            ]
          : [
              {
                label: t(
                  '“所有战术安排的责任由我个人承担，球员们已经倾其所有，请把批评对着我来。”',
                  '"I take full responsibility for the setup. The players gave everything — aim the criticism at me."'
                ),
                effectText: t(
                  '全队士气明显提振 · 声望有所提升 · 董事会略有保留',
                  'Squad clearly lifted · Reputation grows · Board slightly reserved'
                ),
                moraleDelta: 3,
                confidenceDelta: -1,
                reputationDelta: 1
              },
              {
                label: t(
                  '“这场比赛敲响了警钟，我们在门前终结与专注度上必须马上加练修正。”',
                  '"That\'s a wake-up call. We have to sharpen our finishing and concentration right away on the training pitch."'
                ),
                effectText: t(
                  '董事会颇为满意 · 更衣室气氛略受影响',
                  'Board well pleased · Dressing room slightly deflated'
                ),
                moraleDelta: -1,
                confidenceDelta: 2,
                reputationDelta: 0
              }
            ]
    },
    {
      reporter: t('马特奥·莫雷托', 'Matteo Moretto'),
      outlet: 'Sky Sports',
      question: t(
        `${mvp?.name ?? '核心队员'} 本场 ${mvp?.goals ?? 0} 球 ${mvp?.assists ?? 0} 助攻、评分 ${mvp?.rating.toFixed(1) ?? '7.5'}，本赛季累计 ${mvpPlayerObj?.seasonStats.goals ?? 0} 球 ${mvpPlayerObj?.seasonStats.assists ?? 0} 助攻${mvpPlayerObj && mvpPlayerObj.contractEndSeason <= state.season + 1 ? `，合同 ${mvpPlayerObj.contractEndSeason} 年到期` : ''}。这样的表现之后，续约/留人是不是更难谈了？`,
        `${mvpEn} finished with ${mvp?.goals ?? 0} goal(s), ${mvp?.assists ?? 0} assist(s) and a ${mvp?.rating.toFixed(1) ?? '7.5'} rating, taking him to ${mvpPlayerObj?.seasonStats.goals ?? 0} goals and ${mvpPlayerObj?.seasonStats.assists ?? 0} assists this season${mvpPlayerObj && mvpPlayerObj.contractEndSeason <= state.season + 1 ? `, with a contract running to ${mvpPlayerObj.contractEndSeason}` : ''}. After a display like that, does keeping him get harder?`
      ),
      choices: [
        {
          label: t(
            `“${mvp?.name ?? '他'} 今天就是世界级水准的体现，在关键时刻带动了全队！”`,
            `"${mvpEn} delivered a world-class performance today and lifted the whole team in key moments!"`
          ),
          effectText: t(
            '全队士气回暖 · 商业影响力有所提升',
            'Squad morale lifts · Club influence grows'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 0,
          influenceDelta: 1
        },
        {
          label: t(
            '“个人的耀眼表现离不开身后队友的掩护与支持，我更看重集体的协同。”',
            '"Individual brilliance only happens with teammates doing the hard yards behind him. Collective work comes first."'
          ),
          effectText: t(
            '全队士气回暖 · 董事会态度缓和',
            'Squad morale lifts · Board reassured'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: t('大卫·奥恩斯坦', 'David Ornstein'),
      outlet: 'The Athletic',
      question: redCardEvt
        ? t(
            `第 ${redMinute} 分钟的红牌（${redCardEvt.clubId === userClub.id ? '你们少打一人' : '对手少打一人'}）改变了平衡，最终 ${resultScoreText}。您对判罚有意见，还是对球队十人应战的应对更不满意？`,
            `The red card in the ${redMinute}th minute (${redCardEvt.clubId === userClub.id ? 'your side down to ten' : 'the opposition down to ten'}) swung the balance of a ${resultScoreText} finish. Is your complaint the decision, or how the ten men coped?`
          )
        : penEvt
          ? t(
              `第 ${penMinute} 分钟的点球${penEvt.type === 'penalty_scored' ? '罚进' : '罚丢'}，最终 ${resultScoreText}。那个瞬间之后，比赛是不是就此定调了？`,
              `The penalty in the ${penMinute}th minute was ${penEvt.type === 'penalty_scored' ? 'scored' : 'missed'} in a ${resultScoreText} finish. Did the match turn on that moment?`
            )
          : t(
              `预期进球 ${match.homeXG.toFixed(2)} : ${match.awayXG.toFixed(2)}，射门 ${match.homeShots}-${match.awayShots}，比分 ${resultScoreText}。数据和比分对得上吗，还是你们${won ? '赢得侥幸' : drew ? '本该赢下' : '输得冤枉'}？`,
              `Expected goals ${match.homeXG.toFixed(2)} to ${match.awayXG.toFixed(2)}, shots ${match.homeShots}-${match.awayShots}, and a ${resultScoreText} scoreline. Did the performance match the result, or did you ${won ? 'get away with one' : drew ? 'leave a win out there' : 'lose a game you should not have'}?`
            ),
      choices: [
        {
          label: t(
            '“足球就是由细节和关键瞬间组成的，我们要学会适应任何突发局势并控制情绪。”',
            '"Football is decided by fine margins and big moments. We have to adapt and stay composed."'
          ),
          effectText: t(
            '声望有所提升 · 董事会态度缓和',
            'Reputation grows · Board reassured'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: t(
            '“有些环节确实值得赛后技术组回看复核，但我绝不找借口，只会向前看。”',
            '"A few calls are worth reviewing with the video team, but I don\'t make excuses — we move forward."'
          ),
          effectText: t(
            '全队士气回暖 · 媒体公关稳健',
            'Squad morale lifts · Measured PR'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: t('张远', 'Zhang Yuan'),
      outlet: t('懂球帝战地记者', 'Dongqiudi Pitchside'),
      question: t(
        `您今天用了 ${subsUsed} 个换人名额${subScorer ? '，替补登场的球员还取得了进球' : ''}。${progressionZh}——换人是提前计划好的，还是被比分逼出来的？`,
        `You used ${subsUsed} substitute(s)${subScorer ? ', and a substitute scored' : ''}. With ${progressionEn}, were those changes planned, or forced on you by the scoreline?`
      ),
      choices: [
        {
          label: t(
            '“我们需要用新鲜体力维持边路冲刺与中场拦截强度，替补登场起到了应有效果。”',
            '"We needed fresh legs to keep our wide runs and midfield pressing sharp, and the subs delivered."'
          ),
          effectText: t(
            '更衣室气氛回暖 · 声望有所提升',
            'Mood in camp improves · Reputation grows'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: t(
            '“对手的变阵速度很快，我们在场边也实时给出了针锋相对的对策。”',
            '"The opposition adjusted quickly, so we countered from the touchline in real time."'
          ),
          effectText: t(
            '董事会态度缓和 · 影响力有所提升',
            'Board reassured · Influence grows'
          ),
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 1
        }
      ]
    },
    {
      reporter: t('克莱尔·杜波依斯', 'Claire Dubois'),
      outlet: t('欧洲体育前线', 'Eurosport Frontline'),
      question: t(
        nextFixture && nextOpp
          ? `下一场是 ${formatChineseDate(nextFixture.date)} 对阵 ${nextOpp.shortName}（${nextFixture.competitionName}）。${stakes ? `${stakes.zh}。` : ''}这周训练先补哪一块——${won ? '守住势头' : '止血'}，还是为下一场留力轮换？`
          : `这场 ${fixture.competitionName} 之后，接下来一周您的训练重点和轮换思路会是什么？`,
        nextFixture && nextOpp
          ? `Next up is ${displayClubName(nextOpp, true, 'en')} on ${formatDateLocalized(nextFixture.date, 'en')} (${compEn}). ${stakes ? `You are ${stakes.en}. ` : ''}What comes first this week — ${won ? 'protecting the momentum' : 'stopping the bleeding'}, or rotation for what is next?`
          : `With this ${compEn} fixture in the books, what are your training priorities and rotation plans for the week ahead?`
      ),
      choices: [
        {
          label: t(
            '“首要任务是体能康复恢复，同时有针对性地打磨射门效率与防守落位细节。”',
            '"Recovery comes first, then targeted work on finishing efficiency and defensive spacing."'
          ),
          effectText: t(
            '全队士气回暖 · 董事会态度缓和',
            'Squad morale lifts · Board reassured'
          ),
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        },
        {
          label: t(
            '“我们会立刻把目光锁定在下一轮对手身上，保持饥饿感继续前进！”',
            '"Our eyes are straight onto the next opponent. Stay hungry and keep pushing forward!"'
          ),
          effectText: t(
            '全队士气回暖 · 声望有所提升',
            'Squad morale lifts · Reputation grows'
          ),
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        }
      ]
    }
  ];

  // REQ-B3: swap the generic substitutions question for the ledger story
  // (streak / captain sale / youth promotion / derby) when one is fresh.
  const topicQ = contextualPressQuestion(state, 'post_match', oppClub.id);
  if (topicQ) questions[3] = topicQ;

  return {
    id: uid('press_post'),
    fixtureId: fixture.id,
    phase: 'post_match',
    title: t(
      `赛后新闻发布会：${userClub.shortName} ${resultScoreText} ${oppClub.shortName}`,
      `Post-Match Press Conference: ${userShortEn} ${resultScoreText} ${oppShortEn}`
    ),
    subtitle: t(
      `${fixture.competitionName} · 赛后 5 题媒体直击`,
      `${compEn} · 5 Post-Match Questions`
    ),
    questions,
    completed: false
  };
}

export function answerPressConferenceQuestion(
  state: GameState,
  sessionId: string,
  questionIdx: number,
  choiceIdx: number
): { ok: boolean; allDone: boolean; message: string } {
  const session = (state.pendingPressConferences ?? []).find((s) => s.id === sessionId);
  if (!session) {
    return { ok: false, allDone: false, message: t('发布会场次不存在。', 'Press conference session not found.') };
  }
  const q = session.questions[questionIdx];
  if (!q || q.answeredIndex !== undefined) {
    return { ok: false, allDone: false, message: t('该问题已作答。', 'This question has already been answered.') };
  }
  const choice = q.choices[choiceIdx];
  if (!choice) return { ok: false, allDone: false, message: t('无效选项。', 'Invalid choice.') };

  q.answeredIndex = choiceIdx;
  const club = state.clubs[state.userClubId];
  recordWorldEvent(state, {
    type: 'press',
    clubIds: [club.id],
    summary: `Press conference (${session.phase}): ${choice.label}`,
    importance: q.topic ? 2 : 1,
    data: { phase: session.phase, ...(q.topic ? { topic: q.topic } : {}) }
  });
  const mediaBonus = (state.manager.attributes.mediaHandling ?? 10) >= 13 ? 1 : 0;

  club.boardConfidence = clamp(club.boardConfidence + choice.confidenceDelta, 10, 100);
  // REQ-B3: the stance lands on the terraces too — observable through fan
  // mood and the transcript, never as a printed number.
  adjustFanSatisfaction(
    state,
    club.id,
    Math.round(choice.moraleDelta / 2) + (choice.influenceDelta ?? 0)
  );
  club.influence = clamp((club.influence ?? club.reputation) + (choice.influenceDelta ?? 0) + mediaBonus, 10, 100);
  state.manager.reputation = clamp(state.manager.reputation + choice.reputationDelta, 1, 99);
  for (const p of Object.values(state.players)) {
    if (p.clubId === club.id) {
      p.morale = clamp(p.morale + choice.moraleDelta, 15, 100);
    }
  }

  const allDone = session.questions.every((item) => item.answeredIndex !== undefined);
  if (allDone) {
    session.completed = true;
    state.pendingPressConferences = (state.pendingPressConferences ?? []).filter(
      (s) => s.id !== sessionId
    );
    // Drop the superseded invitation notice so the inbox doesn't show both invitation + transcript.
    state.news = state.news.filter(
      (n) => !(n.category === 'press' && n.title === session.title)
    );
    pushTemplatedNews(state, {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(`媒体纪要：${session.title}`, `Press Transcript: ${session.title}`),
      subtitle: t(
        `${state.manager.name} 完成全部 5 轮媒体提问`,
        `${state.manager.name} fielded all 5 media questions`
      ),
      senderName: t('跟队媒体联合报道', 'Press Pack Pool Report'),
      senderRole:
        session.phase === 'pre_match'
          ? t('赛前发布厅实录', 'Pre-Match Press Room')
          : t('赛后新闻发布厅实录', 'Post-Match Press Room'),
      body: t(
        `${state.manager.name} 回答了发布会上的 5 个问题，要点如下。`,
        `${state.manager.name} answered five questions at the press conference. The key exchanges:`
      ),
      paragraphs: session.questions.map((qq, i) =>
        t(
          `Q${i + 1}[${qq.outlet}]：${qq.question} → 回应：${qq.choices[qq.answeredIndex!].label}`,
          `Q${i + 1} [${qq.outlet}]: ${qq.question} → Reply: ${qq.choices[qq.answeredIndex!].label}`
        )
      ),
      relatedClubIds: [club.id],
      relatedFixtureId: session.fixtureId,
      category: 'press',
      read: false
    });
  }

  return { ok: true, allDone, message: choice.effectText };
}

/**
 * Delegates an entire pending Pre-Match or Post-Match Press Conference to the Assistant Manager (Req #8).
 */
export function delegatePressConferenceToAssistant(
  state: GameState,
  sessionId: string
): { ok: boolean; message: string } {
  const session = (state.pendingPressConferences ?? []).find((s) => s.id === sessionId);
  if (!session) return { ok: false, message: t('该新闻发布会已结束。', 'This press conference has already ended.') };

  const club = state.clubs[state.userClubId];
  const assistant = Object.values(state.staff).find(
    (s) => s.clubId === club.id && s.role === 'assistant'
  );
  const assistantName = assistant?.name ?? t('首席助理教练', 'Assistant Manager');
  const qualityBias = assistant ? (assistant.attributes.motivating + assistant.attributes.coaching) / 2 : 11;

  let moraleNet = 0;
  let confNet = 0;
  let repNet = 0;
  const qaLog: string[] = [];

  for (let i = 0; i < session.questions.length; i++) {
    const q = session.questions[i];
    if (q.answeredIndex !== undefined) continue;
    // Assistant picks steady / constructive choice weighted by coaching quality
    const scored = q.choices.map((c, idx) => ({
      idx,
      score: c.moraleDelta * 1.2 + c.confidenceDelta * 1.3 + c.reputationDelta * 1.5
    }));
    scored.sort((a, b) => b.score - a.score);
    const chosenIdx = qualityBias >= 13 || scored.length === 1 ? scored[0].idx : scored[Math.min(1, scored.length - 1)].idx;
    q.answeredIndex = chosenIdx;
    const ch = q.choices[chosenIdx];
    moraleNet += ch.moraleDelta;
    confNet += ch.confidenceDelta;
    repNet += ch.reputationDelta;
    qaLog.push(
      t(
        `Q${i + 1}[${q.outlet}]：${q.question} → 助教回应：${ch.label}`,
        `Q${i + 1} [${q.outlet}]: ${q.question} → Assistant Reply: ${ch.label}`
      )
    );
  }

  const moraleApplied = Math.round(moraleNet * 0.7);
  const confApplied = Math.round(confNet * 0.7);
  club.boardConfidence = clamp(club.boardConfidence + confApplied, 10, 100);
  state.manager.reputation = clamp(state.manager.reputation + Math.round(repNet * 0.6), 1, 99);
  for (const p of Object.values(state.players)) {
    if (p.clubId === club.id) {
      p.morale = clamp(p.morale + moraleApplied, 15, 100);
    }
  }

  session.completed = true;
  state.pendingPressConferences = (state.pendingPressConferences ?? []).filter(
    (s) => s.id !== sessionId
  );
  // Drop the superseded invitation notice so the inbox doesn't show both invitation + assistant summary.
  state.news = state.news.filter(
    (n) => !(n.category === 'press' && n.title === session.title)
  );

  const moraleMood = t(
    moraleApplied >= 3
      ? '更衣室士气明显提振'
      : moraleApplied >= 1
        ? '全队士气有所回暖'
        : moraleApplied === 0
          ? '更衣室气氛基本平稳'
          : '更衣室气氛略有波动',
    moraleApplied >= 3
      ? 'the dressing room is clearly lifted'
      : moraleApplied >= 1
        ? 'squad morale has improved'
        : moraleApplied === 0
          ? 'the dressing room mood is steady'
          : 'the dressing room mood has dipped slightly'
  );
  const confMood = t(
    confApplied >= 3
      ? '董事会颇为满意'
      : confApplied >= 1
        ? '董事会态度有所缓和'
        : confApplied === 0
          ? '董事会未置可否'
          : '董事会略显保留',
    confApplied >= 3
      ? 'the board are well pleased'
      : confApplied >= 1
        ? 'the board have softened'
        : confApplied === 0
          ? 'the board remain non-committal'
          : 'the board remain slightly reserved'
  );
  pushTemplatedNews(state, {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(`🎙️ 助教代为出席：${session.title}`, `🎙️ Assistant Covered: ${session.title}`),
    subtitle: t(
      `${assistantName} 替主教练完成 5 题媒体回应`,
      `${assistantName} handled all 5 questions for the manager`
    ),
    senderName: assistantName,
    senderRole: t('助理教练发布会汇报', 'Assistant Press Summary'),
    body: t(
      `${assistantName} 代替主教练出席了本场${
        session.phase === 'pre_match' ? '赛前' : '赛后'
      }新闻发布会（${moraleMood}，${confMood}）。`,
      `${assistantName} stood in for the manager at today's ${
        session.phase === 'pre_match' ? 'pre-match' : 'post-match'
      } press conference (${moraleMood}; ${confMood}).`
    ),
    paragraphs: qaLog,
    relatedClubIds: [club.id],
    relatedFixtureId: session.fixtureId,
    category: 'press',
    read: false
  });

  return {
    ok: true,
    message: t(
      `已委托 ${assistantName} 代为完成本场新闻发布会！`,
      `Delegated the press conference to ${assistantName}!`
    )
  };
}

/**
 * Generates Monthly Club Data Analytics + CA/PA Curve + Player Market Value Fluctuation Reports (1st of every month!)
 */
export function runMonthlyAnalyticsAndValuationUpdate(state: GameState): void {
  const [, month] = state.currentDate.split('-').map(Number);
  const seasonCode = `${String(state.season).slice(-2)}/${String(state.season + 1).slice(-2)}`;
  const monthTag = `${seasonCode}·${month}月`;
  // Bi-monthly valuation adjustment window (Req #7): Sep, Nov, Jan, Mar, May
  const isValuationCycle = month % 2 === 1 && month !== 7;

  const userRisers: { name: string; nameEn: string; id: string; delta: number; val: number; note: string; noteEn: string }[] = [];
  const userFallers: { name: string; nameEn: string; id: string; delta: number; val: number; note: string; noteEn: string }[] = [];

  if (isValuationCycle) {
    // Track how many official matches each club has played so early-season
    // reports never accuse starters of "lacking appearances" after 2-3 games.
    const teamOfficialPlayed = new Map<string, number>();
    for (const f of state.fixtures) {
      if (!f.played || f.competitionType === 'friendly') continue;
      teamOfficialPlayed.set(f.homeClubId, (teamOfficialPlayed.get(f.homeClubId) ?? 0) + 1);
      teamOfficialPlayed.set(f.awayClubId, (teamOfficialPlayed.get(f.awayClubId) ?? 0) + 1);
    }

    for (const p of Object.values(state.players)) {
      const prevVal = p.marketValue;
      const clubPlayed = p.clubId ? (teamOfficialPlayed.get(p.clubId) ?? 0) : 0;
      const formulaVal = calculateMarketValue(
        p.ca,
        p.pa,
        p.age,
        p.seasonStats,
        p.position,
        Math.max(0, p.contractEndSeason - state.season)
      );
      // Smoothly evolve anchored real Transfermarkt market values instead of crashing
      // to formula baseline; damp early-season movement when sample size is tiny (< 8 games).
      const blendWeight = clubPlayed < 8 ? 0.08 : 0.25;
      const nextVal = Math.max(
        100_000,
        Math.round((prevVal * (1 - blendWeight) + formulaVal * blendWeight) / 50_000) * 50_000
      );
      const delta = nextVal - prevVal;
      p.valueDelta = delta;
      p.marketValue = nextVal;

      if (p.clubId === state.userClubId || Math.abs(delta) >= 500_000) {
        const last = p.valueHistory[p.valueHistory.length - 1];
        if (last && last.label.startsWith(seasonCode)) {
          if (p.valueHistory.length < 7 && Math.abs(delta) >= 400_000) {
            p.valueHistory.push({ label: monthTag, value: nextVal });
          } else {
            last.value = nextVal;
          }
        } else {
          p.valueHistory.push({ label: monthTag, value: nextVal });
        }
        if (p.valueHistory.length > 8) p.valueHistory.shift();
      }

      if (p.clubId === state.userClubId && !p.isYouth) {
        // Why the number moved, from real output/age/contract — a bare
        // age-and-average tag explains nothing a manager can act on.
        const avgNum =
          p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : null;
        const output = p.seasonStats.goals + p.seasonStats.assists;
        const yearsLeft = p.contractEndSeason - state.season;
        const lacksMinutes =
          clubPlayed >= 8 && p.seasonStats.appearances < Math.max(3, Math.floor(clubPlayed * 0.45));
        const riseReason =
          p.age <= 23 && p.seasonStats.appearances >= Math.min(8, Math.max(3, Math.floor(clubPlayed * 0.7))) && clubPlayed >= 5
            ? { zh: `${p.age} 岁已站稳一线队（${p.seasonStats.appearances} 次出场），年龄曲线还在上升段`, en: `${p.age} and already a first-team regular (${p.seasonStats.appearances} apps) — the age curve is still climbing` }
            : output >= 8
              ? { zh: `本赛季 ${p.seasonStats.goals} 球 ${p.seasonStats.assists} 助攻，产出直接推高了估值`, en: `${p.seasonStats.goals} goals and ${p.seasonStats.assists} assists this season — output is driving the valuation` }
              : avgNum !== null && avgNum >= 7.2 && p.seasonStats.ratingCount >= 3
                ? { zh: `场均评分 ${avgNum.toFixed(2)}，稳定性被市场定价`, en: `Averaging ${avgNum.toFixed(2)} — consistency is being priced in` }
                : yearsLeft >= 3
                  ? { zh: `合同还剩 ${yearsLeft} 年，卖方议价权完整`, en: `${yearsLeft} years left on his contract, so the seller's leverage is intact` }
                  : { zh: `${p.age} 岁 · 本赛季已踢 ${p.seasonStats.appearances}/${clubPlayed} 场`, en: `Age ${p.age} · ${p.seasonStats.appearances}/${clubPlayed} official apps this season` };
        const fallReason =
          p.injuryDays > 0
            ? { zh: `正在养伤（${p.injuryType ?? '伤病'}），出勤风险压低了估值`, en: `Currently injured (${injuryEn(p.injuryType)}); availability risk is dragging the value down` }
            : yearsLeft <= 1
              ? { zh: `合同 ${p.contractEndSeason} 年到期，不续约就只能眼看估值继续缩水`, en: `Contract expires in ${p.contractEndSeason} — without a renewal the value will keep shrinking` }
              : p.age >= 31
                ? { zh: `${p.age} 岁，年龄曲线进入下行段，转售价值自然回落`, en: `At ${p.age} the age curve is bending down and resale value follows` }
                : lacksMinutes
                  ? { zh: `球队已踢 ${clubPlayed} 场正式比赛，仅出场 ${p.seasonStats.appearances} 次，缺少出场证明`, en: `Played ${p.seasonStats.appearances} of ${clubPlayed} official matches — value rarely survives without minutes` }
                  : avgNum !== null && avgNum < 6.6 && p.seasonStats.ratingCount >= 4
                    ? { zh: `场均评分 ${avgNum.toFixed(2)}，状态低迷被市场如实反映`, en: `Averaging ${avgNum.toFixed(2)}; the market is marking down poor form` }
                    : clubPlayed < 8
                      ? { zh: `赛季初期市场估值周期微调（已出场 ${p.seasonStats.appearances}/${clubPlayed} 场）`, en: `Routine early-season market recalibration (${p.seasonStats.appearances}/${clubPlayed} apps)` }
                      : { zh: `${p.age} 岁 · 本赛季出场 ${p.seasonStats.appearances}/${clubPlayed} 场`, en: `Age ${p.age} · ${p.seasonStats.appearances}/${clubPlayed} official apps` };
        const entry = {
          name: p.name,
          nameEn: displayPlayerName(p, 'en'),
          id: p.id,
          delta,
          val: nextVal,
          note: delta > 0 ? riseReason.zh : fallReason.zh,
          noteEn: delta > 0 ? riseReason.en : fallReason.en
        };
        if (delta > 0) userRisers.push(entry);
        else if (delta < 0) userFallers.push(entry);
      }
    }

    userRisers.sort((a, b) => b.delta - a.delta);
    userFallers.sort((a, b) => a.delta - b.delta);
  }

  const userClub = state.clubs[state.userClubId];
  const userClubEn = displayClubName(userClub, false, 'en');
  const userShortEn = displayClubName(userClub, true, 'en');
  const league = state.leagues[userClub.leagueId];
  const leagueEn = displayLeague(league, 'en') || 'league';
  const monthNamesEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthEn = monthNamesEn[Math.max(0, Math.min(11, month - 1))];
  const tableRows = league ? sortStandings(Object.values(state.standings[league.id] ?? {})) : [];
  const rank = tableRows.findIndex((r) => r.clubId === userClub.id) + 1;
  const myRow = tableRows[rank - 1];

  const userSquad = Object.values(state.players).filter((p) => p.clubId === userClub.id);
  const firstTeam = userSquad.filter((p) => !p.isYouth && p.seasonStats.appearances >= 1);
  const bestForm = [...firstTeam]
    .filter((p) => p.seasonStats.ratingCount > 0)
    .sort(
      (a, b) =>
        b.seasonStats.ratingSum / b.seasonStats.ratingCount -
          a.seasonStats.ratingSum / a.seasonStats.ratingCount ||
        b.seasonStats.goals + b.seasonStats.assists - (a.seasonStats.goals + a.seasonStats.assists)
    )
    .slice(0, 3);
  const lowForm = [...firstTeam]
    .filter((p) => p.seasonStats.ratingCount >= 2)
    .sort((a, b) => a.seasonStats.ratingSum / a.seasonStats.ratingCount - b.seasonStats.ratingSum / b.seasonStats.ratingCount)
    .slice(0, 2);
  const caGrowers = userSquad
    .filter((p) => (p.caDelta ?? 0) > 0)
    .sort((a, b) => (b.caDelta ?? 0) - (a.caDelta ?? 0))
    .slice(0, 4);

  const xgPerMatch =
    myRow && myRow.played > 0
      ? ((myRow.shotsOnTarget ?? myRow.goalsFor * 2.5) / myRow.played).toFixed(1)
      : '-';

  // Diagnosis, not a stat dump: where attack/defence rank in the league,
  // whether shots become goals, how concentrated the scoring is, and
  // what next month actually looks like. Each line gated on its data.
  const played = myRow?.played ?? 0;
  const attackRank =
    played > 0
      ? [...tableRows].sort((a, b) => b.goalsFor - a.goalsFor).findIndex((r) => r.clubId === userClub.id) + 1
      : null;
  const defenceRank =
    played > 0
      ? [...tableRows].sort((a, b) => a.goalsAgainst - b.goalsAgainst).findIndex((r) => r.clubId === userClub.id) + 1
      : null;
  const conversion =
    myRow && (myRow.shotsOnTarget ?? 0) >= 20
      ? myRow.goalsFor / (myRow.shotsOnTarget ?? 1)
      : null;
  const squadGoals = firstTeam.reduce((sum, p) => sum + p.seasonStats.goals, 0);
  const topScorer = [...firstTeam].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
  const topShare =
    topScorer && squadGoals >= 10 ? topScorer.seasonStats.goals / squadGoals : null;
  const injuredNow = userSquad.filter((p) => !p.isYouth && p.injuryDays > 0);
  const upcoming = state.fixtures
    .filter(
      (f) =>
        !f.played &&
        f.date >= state.currentDate &&
        (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4)
    .map((f) => {
      const oppId = f.homeClubId === userClub.id ? f.awayClubId : f.homeClubId;
      const opp = state.clubs[oppId];
      const oppIdx = tableRows.findIndex((r) => r.clubId === oppId);
      return {
        opp,
        oppRank: oppIdx >= 0 && tableRows[oppIdx].played > 0 ? oppIdx + 1 : null,
        date: f.date
      };
    })
    .filter((u) => u.opp);
  const stakes = stakesSentence(state, userClub.id);
  const diagnosisZh =
    played > 0 && attackRank && defenceRank
      ? `攻防诊断：进球数排联赛第 ${attackRank}，失球数排第 ${defenceRank}——${
          attackRank <= 6 && defenceRank >= tableRows.length - 5
            ? '问题不在进攻端，防线才是排名的上限'
            : defenceRank <= 6 && attackRank >= tableRows.length - 5
              ? '防线撑得住，进攻端制造的机会太少，排名被进球数拖住'
              : attackRank <= 6 && defenceRank <= 6
                ? '攻防两端都在联赛前列，排名与表现基本相符'
                : attackRank > tableRows.length / 2 && defenceRank > tableRows.length / 2
                  ? '攻防都在联赛后半段，这不是运气问题，是体系问题'
                  : '攻防一端在线、一端掉队，短板决定了球队的天花板'
        }。${conversion !== null ? `射正转化率约 ${Math.round(conversion * 100)}%${conversion < 0.22 ? '，机会不少、终结太差，射门选择和禁区内人数都值得检讨' : conversion > 0.38 ? '，终结效率出色，但要警惕这种转化率很难整季维持' : '，处于正常区间'}。` : ''}`
      : '';
  const diagnosisEn =
    played > 0 && attackRank && defenceRank
      ? `Diagnosis: ${attackRank}th for goals scored, ${defenceRank}th for goals conceded — ${
          attackRank <= 6 && defenceRank >= tableRows.length - 5
            ? 'the attack is not the problem; the defence is capping the league position'
            : defenceRank <= 6 && attackRank >= tableRows.length - 5
              ? 'the defence holds up, but too few chances are being created and goals are dragging the position down'
              : attackRank <= 6 && defenceRank <= 6
                ? 'both ends rank among the league\u2019s best, so the position broadly matches the performances'
                : attackRank > tableRows.length / 2 && defenceRank > tableRows.length / 2
                  ? 'both ends sit in the bottom half — that is a system problem, not bad luck'
                  : 'one end is functioning and the other is not; the weak side sets the ceiling'
        }.${conversion !== null ? ` Shots-on-target conversion is about ${Math.round(conversion * 100)}%${conversion < 0.22 ? ' — chances are coming but finishing is wasteful; shot selection and bodies in the box need work' : conversion > 0.38 ? ' — elite finishing, though that rate rarely survives a full season' : ', within the normal range'}.` : ''}`
      : '';
  const dependencyZh =
    topScorer && topShare !== null && topShare >= 0.3
      ? `进球依赖度警告：${topScorer.name} 一人包办全队各项赛事 ${Math.round(topShare * 100)}% 的进球（${topScorer.seasonStats.goals}/${squadGoals}），他一停赛或低迷，整条进攻线都要重新找答案——第二得分点是下个窗口的刚需。`
      : topScorer && topShare !== null
        ? `进球分布健康：头号射手 ${topScorer.name} 占全队进球 ${Math.round(topShare * 100)}%，火力没有压在一个人身上。`
        : '';
  const dependencyEn =
    topScorer && topShare !== null && topShare >= 0.3
      ? `Dependency warning: ${displayPlayerName(topScorer, 'en')} accounts for ${Math.round(topShare * 100)}% of the team's goals (${topScorer.seasonStats.goals}/${squadGoals}). One suspension or slump and the whole attack needs a new answer — a second scorer is a window priority.`
      : topScorer && topShare !== null
        ? `Goals are well spread: top scorer ${displayPlayerName(topScorer, 'en')} accounts for ${Math.round(topShare * 100)}% of the total, so the attack does not live or die with one man.`
        : '';
  const outlookZh =
    upcoming.length > 0
      ? `接下来赛程：${upcoming.map((u) => `${u.opp!.shortName}${u.oppRank ? `（第 ${u.oppRank} 名）` : ''}`).join('、')}。${injuredNow.length > 0 ? `当前 ${injuredNow.length} 人伤停（${injuredNow.slice(0, 3).map((p) => p.name).join('、')}），轮换深度会被这段赛程直接检验。` : '目前没有一线队伤停，排兵布阵的变量主要来自对手强度。'}`
      : '';
  const outlookEn =
    upcoming.length > 0
      ? `Coming up: ${upcoming.map((u) => `${displayClubName(u.opp!, true, 'en')}${u.oppRank ? ` (#${u.oppRank})` : ''}`).join(', ')}. ${injuredNow.length > 0 ? `${injuredNow.length} senior player(s) are currently sidelined (${injuredNow.slice(0, 3).map((p) => displayPlayerName(p, 'en')).join(', ')}), so squad depth is about to be tested directly.` : 'No senior injuries at present, so the main variable is opponent strength.'}`
      : '';

  // Monthly Report #1: Team Performance + CA/PA Analytics Report
  pushTemplatedNews(state, {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `📊 ${month}月俱乐部数据分析与战术成长月报`,
      `📊 ${monthEn} Monthly Analytics & Development Report`
    ),
    subtitle: t(
      `${userClub.name} · ${(myRow?.played ?? 0) > 0 ? `联赛第${rank}名` : '赛季未开始'} · 战术体系${familiarityLabel(userClub.tacticalFamiliarity)}`,
      `${userClubEn} · ${(myRow?.played ?? 0) > 0 ? `#${rank} in league` : 'season not started'} · Tactical system ${familiarityLabel(userClub.tacticalFamiliarity)}`
    ),
    senderName: t(`${userClub.shortName} 数据分析实验室`, `${userShortEn} Analytics Lab`),
    senderRole: t('首席分析师简报', 'Chief Analyst Briefing'),
    body: t(
      (myRow?.played ?? 0) > 0
        ? `${userClub.name} 目前在 ${league?.name ?? '联赛'} 排名第 ${rank} 位（${myRow!.won}胜${myRow!.drawn}平${myRow!.lost}负，进${myRow!.goalsFor}失${myRow!.goalsAgainst}），场均射正 ${xgPerMatch} 次。`
        : `新赛季尚未开打，${userClub.name} 还没有比赛数据。`,
      (myRow?.played ?? 0) > 0
        ? `${userClubEn} sit #${rank} in the ${leagueEn} (${myRow!.won}W-${myRow!.drawn}D-${myRow!.lost}L, GF ${myRow!.goalsFor} / GA ${myRow!.goalsAgainst}), averaging ${xgPerMatch} shots on target per match.`
        : `The season has not kicked off yet, so ${userClubEn} have no match data.`
    ),
    paragraphs: [
      stakes && played > 0
        ? t(
            `形势：${stakes.zh}。这个月的位置${rank <= 4 ? '守得住就是达标' : '还谈不上安稳'}。`,
            `Situation: ${stakes.en}. This month's position ${rank <= 4 ? 'meets the brief if held' : 'is not yet comfortable'}.`
          )
        : '',
      diagnosisZh || diagnosisEn ? t(diagnosisZh, diagnosisEn) : '',
      dependencyZh || dependencyEn ? t(dependencyZh, dependencyEn) : '',
      outlookZh || outlookEn ? t(outlookZh, outlookEn) : '',
      bestForm.length > 0
        ? t(
            `本赛季至今表现最佳：${bestForm
              .map(
                (p) =>
                  `${p.name}(均分 ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)}, ${p.seasonStats.goals}球${p.seasonStats.assists}助)`
              )
              .join('、')}。`,
            `Best performers so far this season: ${bestForm
              .map(
                (p) =>
                  `${displayPlayerName(p, 'en')} (avg ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)}, ${p.seasonStats.goals}G ${p.seasonStats.assists}A)`
              )
              .join(', ')}.`
          )
        : '',
      lowForm.length > 0
        ? t(
            `本赛季评分偏低：${lowForm
              .map(
                (p) =>
                  `${p.name}(均分 ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)})`
              )
              .join('、')}，建议针对性调整位置或训练负荷。`,
            `Lowest ratings this season: ${lowForm
              .map(
                (p) =>
                  `${displayPlayerName(p, 'en')} (avg ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)})`
              )
              .join(', ')}. Consider tweaking their role or training load.`
          )
        : '',
      caGrowers.length > 0
        ? t(
            `训练中进步最明显的是 ${caGrowers[0].name}（${abilityGrowthLabel(caGrowers[0].caDelta ?? 0)}）${caGrowers.length > 1 ? `，${caGrowers.slice(1).map((p) => p.name).join('、')} 也在稳步提升` : ''}。`,
            `The clearest strides in training have come from ${displayPlayerName(caGrowers[0], 'en')} (${abilityGrowthLabel(caGrowers[0].caDelta ?? 0)})${caGrowers.length > 1 ? `, with ${caGrowers.slice(1).map((p) => displayPlayerName(p, 'en')).join(', ')} also improving steadily` : ''}.`
          )
        : ''
    ],
    relatedClubIds: [userClub.id],
    relatedPlayerIds: bestForm.map((p) => p.id),
    category: 'analytics',
    importance: 'normal',
    read: false
  });

  // Bi-Monthly Report #2: Squad Valuation Risers & Fallers (Every 2 Months ONLY - Req #7!)
  if (isValuationCycle) {
    pushTemplatedNews(state, {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `💹 ${month}月双月队内球员身价评估更新`,
        `💹 ${monthEn} Bi-Monthly Squad Valuation Update`
      ),
      subtitle: t(
        `两个月定期重估 · 升值 ${userRisers.length} 人 · 贬值 ${userFallers.length} 人`,
        `Scheduled bi-monthly review · ${userRisers.length} risers · ${userFallers.length} fallers`
      ),
      senderName: t('转会市场估值中心', 'Market Valuation Centre'),
      senderRole: t('Transfermarkt 双月评估', 'Transfermarkt Bi-Monthly Update'),
      body: t(
        `${userClub.shortName} 全队球员市场估值完成本期重估：${userRisers.length} 人上涨，${userFallers.length} 人回落。${userRisers[0] ? `涨幅最大的是 ${userRisers[0].name}——${userRisers[0].note}。` : ''}${userFallers[0] ? `回落最明显的是 ${userFallers[0].name}——${userFallers[0].note}。` : ''}`,
        `${userShortEn}'s squad valuations have been updated: ${userRisers.length} risers, ${userFallers.length} fallers.${userRisers[0] ? ` The biggest riser is ${userRisers[0].nameEn} — ${userRisers[0].noteEn}.` : ''}${userFallers[0] ? ` The sharpest faller is ${userFallers[0].nameEn} — ${userFallers[0].noteEn}.` : ''}`
      ),
      paragraphs: [
        t(
          `身价上涨：${
            userRisers.length > 0
              ? userRisers
                  .slice(0, 4)
                  .map((r) => `${r.name} +${formatMoney(r.delta)} → ${formatMoney(r.val)}（${r.note}）`)
                  .join('；')
              : '本周期无明显涨幅。'
          }`,
          `Risers: ${
            userRisers.length > 0
              ? userRisers
                  .slice(0, 4)
                  .map((r) => `${r.nameEn} +${formatMoney(r.delta)} → ${formatMoney(r.val)} (${r.noteEn})`)
                  .join('; ')
              : 'none this cycle.'
          }`
        ),
        t(
          `身价回落：${
            userFallers.length > 0
              ? userFallers
                  .slice(0, 4)
                  .map((f) => `${f.name} -${formatMoney(Math.abs(f.delta))} → ${formatMoney(f.val)}（${f.note}）`)
                  .join('；')
              : '本周期无明显回落。'
          }`,
          `Fallers: ${
            userFallers.length > 0
              ? userFallers
                  .slice(0, 4)
                  .map((f) => `${f.nameEn} -${formatMoney(Math.abs(f.delta))} → ${formatMoney(f.val)} (${f.noteEn})`)
                  .join('; ')
              : 'none this cycle.'
          }`
        ),
        (() => {
          const expiring = userSquad.filter(
            (p) => !p.isYouth && p.contractEndSeason <= state.season + 1 && p.marketValue >= 5_000_000
          );
          if (expiring.length === 0) return '';
          const names = expiring.slice(0, 3);
          return t(
            `合同风险：${names.map((p) => `${p.name}（估值 ${formatMoney(p.marketValue)}，合同 ${p.contractEndSeason} 年到期）`).join('、')}——再拖一个窗口，估值再高也换不回议价权，续约或出售必须二选一。`,
            `Contract risk: ${names.map((p) => `${displayPlayerName(p, 'en')} (valued ${formatMoney(p.marketValue)}, deal to ${p.contractEndSeason})`).join(', ')} — wait another window and no valuation restores the leverage; renew or sell, one of the two.`
          );
        })()
      ],
      relatedClubIds: [userClub.id],
      relatedPlayerIds: [...userRisers.slice(0, 2).map((x) => x.id), ...userFallers.slice(0, 2).map((x) => x.id)],
      category: 'analytics',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'squad',
      actionLabel: t('查看全队最新身价', 'View Updated Squad Values')
    });
  }
}

/**
 * Generates ambient headlines & followed-club/player stories during the week (Req #20, #25, #29).
 */
export function generateFollowedAndAmbientNews(state: GameState): void {
  // 1. Followed Clubs updates
  for (const cid of (state.followedClubIds ?? []).slice(0, 3)) {
    const club = state.clubs[cid];
    if (!club || cid === state.userClubId) continue;
    const recent = state.fixtures
      .filter((f) => f.played && (f.homeClubId === cid || f.awayClubId === cid))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (recent && rng() < 0.45) {
      const oppId = recent.homeClubId === cid ? recent.awayClubId : recent.homeClubId;
      const clubShortEn = displayClubName(club, true, 'en');
      const compEn = displayLeague(recent.competitionName, 'en');
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `★ 关注动态：${state.clubs[recent.homeClubId]?.shortName ?? ''} ${recent.homeGoals}-${recent.awayGoals} ${state.clubs[recent.awayClubId]?.shortName ?? ''}`,
          `★ Watchlist: ${displayClubName(state.clubs[recent.homeClubId] ?? club, true, 'en')} ${recent.homeGoals}-${recent.awayGoals} ${displayClubName(state.clubs[recent.awayClubId] ?? club, true, 'en')}`
        ),
        subtitle: t(
          `${recent.competitionName} · ${recent.date}`,
          `${compEn} · ${recent.date}`
        ),
        senderName: t('关注动态雷达', 'Watchlist Radar'),
        senderRole: t('特别追踪报道', 'Followed Club Brief'),
        body: t(
          `${state.clubs[recent.homeClubId]?.name ?? ''} ${recent.homeGoals}-${recent.awayGoals} ${state.clubs[recent.awayClubId]?.name ?? ''}（${recent.competitionName}，${recent.date}）。${(club.aiManager?.jobSecurity ?? 75) < 45 ? `${club.shortName} 主帅 ${club.aiManager?.name ?? ''} 帅位不稳。` : ''}`,
          `${displayClubName(state.clubs[recent.homeClubId] ?? club, false, 'en')} ${recent.homeGoals}-${recent.awayGoals} ${displayClubName(state.clubs[recent.awayClubId] ?? club, false, 'en')} (${compEn}, ${recent.date}).${(club.aiManager?.jobSecurity ?? 75) < 45 ? ` ${clubShortEn} manager ${club.aiManager?.name ?? ''} is under pressure.` : ''}`
        ),
        paragraphs: [],
        relatedClubIds: [cid, oppId],
        relatedFixtureId: recent.id,
        category: 'match',
        dedupKey: `followed-club:${cid}:${recent.id}`,
        read: false
      });
    }
  }

  // 2. Followed Players updates
  for (const pid of (state.followedPlayerIds ?? []).slice(0, 3)) {
    const p = state.players[pid];
    if (!p || !p.clubId) continue;
    if (rng() < 0.4) {
      const c = state.clubs[p.clubId];
      const avg = p.seasonStats.ratingCount > 0 ? (p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2) : '-';
      const pEn = displayPlayerName(p, 'en');
      const cShortEn = c ? displayClubName(c, true, 'en') : '';
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `★ 关注球员近况：${p.name}（${c?.shortName ?? ''}）`,
          `★ Player Watch: ${pEn}${cShortEn ? ` (${cShortEn})` : ''}`
        ),
        subtitle: t(
          `本季 ${p.seasonStats.appearances}场 ${p.seasonStats.goals}球${p.seasonStats.assists}助 · 均分 ${avg}`,
          `Season: ${p.seasonStats.appearances} apps, ${p.seasonStats.goals}G ${p.seasonStats.assists}A · Avg ${avg}`
        ),
        senderName: t('球探追踪组', 'Scout Tracking Desk'),
        senderRole: t('重点目标档案', 'Priority Target Watch'),
        body: t(
          `${p.name}（${c?.name ?? ''}）本赛季出场 ${p.seasonStats.appearances} 次，${p.seasonStats.goals} 球 ${p.seasonStats.assists} 助攻，估值 ${formatMoney(p.marketValue)}。`,
          `${pEn} has ${p.seasonStats.appearances} appearances, ${p.seasonStats.goals} goals and ${p.seasonStats.assists} assists this season; valued at ${formatMoney(p.marketValue)}.`
        ),
        paragraphs:
          p.contractEndSeason <= state.season + 1
            ? [
                t(
                  `他的合同 ${p.contractEndSeason} 年到期。`,
                  `His contract expires in ${p.contractEndSeason}.`
                )
              ]
            : [],
        relatedClubIds: p.clubId ? [p.clubId] : undefined,
        relatedPlayerIds: [p.id],
        category: 'transfer',
        dedupKey: `followed-player:${p.id}`,
        read: false
      });
    }
  }

  // 3. League scoring chart / Wonderkid headlines. The chart is
  // scoped to the user's league and says so; a cross-league "射手榜"
  // mixing Mbappé and Kvaratskhelia with no stated basis, headlined
  // as a sole leader while the body admitted a tie, is exactly the
  // kind of self-contradiction readers spot instantly.
  if (rng() < 0.35) {
    const userLeague = state.leagues[state.clubs[state.userClubId]?.leagueId ?? ''];
    const leagueClubIds = new Set(userLeague?.clubIds ?? []);
    const scorers = Object.values(state.players)
      .filter(
        (p) =>
          p.clubId &&
          leagueClubIds.has(p.clubId) &&
          !p.isYouth &&
          p.seasonStats.goals >= 4
      )
      .sort(
        (a, b) =>
          b.seasonStats.goals - a.seasonStats.goals ||
          b.seasonStats.assists - a.seasonStats.assists ||
          a.name.localeCompare(b.name)
      );
    const leader = scorers[0];
    if (leader && leader.clubId && userLeague) {
      const tied = scorers.filter((p) => p.seasonStats.goals === leader.seasonStats.goals);
      const runnerUp = scorers.find((p) => p.seasonStats.goals < leader.seasonStats.goals);
      const lc = state.clubs[leader.clubId];
      const leaderEn = displayPlayerName(leader, 'en');
      const lcEn = lc ? displayClubName(lc, false, 'en') : '';
      const leagueEn = displayLeague(userLeague, 'en');
      const tiedNamesZh = tied.map((p) => p.name).join('、');
      const tiedNamesEn = tied.map((p) => displayPlayerName(p, 'en')).join(', ');
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title:
          tied.length > 1
            ? t(
                `${userLeague.name}射手榜：${tiedNamesZh} 同以 ${leader.seasonStats.goals} 球并列榜首`,
                `${leagueEn} Scoring Chart: ${tiedNamesEn} Level on ${leader.seasonStats.goals} Goals`
              )
            : t(
                `${userLeague.name}射手榜：${leader.name} 以 ${leader.seasonStats.goals} 球独自领跑`,
                `${leagueEn} Scoring Chart: ${leaderEn} Leads Outright on ${leader.seasonStats.goals} Goals`
              ),
        subtitle: t(
          `${userLeague.name} · 本赛季各项赛事进球`,
          `${leagueEn} · Goals in all competitions this season`
        ),
        senderName: t('联赛数据专栏', 'League Data Desk'),
        senderRole: t('数据专栏', 'Data Column'),
        body:
          tied.length > 1
            ? t(
                `${userLeague.name}射手榜榜首目前由 ${tied.length} 人共享：${tied
                  .map(
                    (p) =>
                      `${state.clubs[p.clubId!]?.shortName ?? ''} 的 ${p.name}（${p.seasonStats.goals} 球 ${p.seasonStats.assists} 助攻）`
                  )
                  .join('、')}。`,
                `The ${leagueEn} scoring chart is shared by ${tied.length} players: ${tied
                  .map(
                    (p) =>
                      `${displayPlayerName(p, 'en')} (${state.clubs[p.clubId!] ? displayClubName(state.clubs[p.clubId!], true, 'en') : ''}, ${p.seasonStats.goals}G ${p.seasonStats.assists}A)`
                  )
                  .join(', ')}.`
              )
            : t(
                `${lc?.name ?? ''} 的 ${leader.name} 本赛季各项赛事打进 ${leader.seasonStats.goals} 球、${leader.seasonStats.assists} 次助攻，暂列${userLeague.name}射手榜首位。`,
                `${leaderEn}${lcEn ? ` of ${lcEn}` : ''} leads the ${leagueEn} scoring chart with ${leader.seasonStats.goals} goals and ${leader.seasonStats.assists} assists in all competitions this season.`
              ),
        paragraphs: (() => {
          // A race, not a list: margin, chaser's recent form from real
          // scorer records, what the leader means to his club's season,
          // and a title defence only when the honours list proves it.
          const paras: string[] = [];
          const margin = runnerUp ? leader.seasonStats.goals - runnerUp.seasonStats.goals : null;
          if (runnerUp && margin !== null) {
            const chase = recentGoals(state, runnerUp);
            const leadForm = recentGoals(state, leader);
            paras.push(
              t(
                `紧随其后的是 ${state.clubs[runnerUp.clubId!]?.shortName ?? ''} 的 ${runnerUp.name}（${runnerUp.seasonStats.goals} 球），落后 ${margin} 球——${margin <= 1 ? '一场球的差距，榜首随时可能易主' : margin <= 3 ? '差距不大，一次帽子戏法就能改写格局' : '领先优势已经拉开，追赶者需要连续爆发才有机会'}。${chase.matches >= 3 ? `${runnerUp.name} 近 ${chase.matches} 场打进 ${chase.goals} 球${chase.goals >= 3 ? '，追赶的势头是真实的' : chase.goals === 0 ? '，脚风正凉，差距只会越拉越大' : ''}；${leader.name} 同期 ${leadForm.goals} 球。` : ''}`,
                `Next is ${displayPlayerName(runnerUp, 'en')} on ${runnerUp.seasonStats.goals}, ${margin} behind — ${margin <= 1 ? 'a single match could change the leader' : margin <= 3 ? 'close enough that one hat-trick rewrites the race' : 'a cushion that will take a sustained burst to close'}.${chase.matches >= 3 ? ` ${displayPlayerName(runnerUp, 'en')} has ${chase.goals} goal(s) in his last ${chase.matches}${chase.goals >= 3 ? ' — the chase is real' : chase.goals === 0 ? ' and is running cold, so the gap may only grow' : ''}; ${leaderEn} has ${leadForm.goals} over the same span.` : ''}`
              )
            );
          }
          const clubGoals = Object.values(state.players)
            .filter((p) => p.clubId === leader.clubId && !p.isYouth)
            .reduce((sum, p) => sum + p.seasonStats.goals, 0);
          const share = clubGoals >= 10 ? leader.seasonStats.goals / clubGoals : null;
          const clubStakes = leader.clubId ? stakesSentence(state, leader.clubId) : null;
          if (share !== null && share >= 0.3) {
            paras.push(
              t(
                `${leader.name} 一人包办${lc?.shortName ?? '球队'}全队 ${Math.round(share * 100)}% 的进球——射手榜之争的背后，是${lc?.shortName ?? '球队'}把整个赛季的进攻都押在了一个人身上。${clubStakes ? `而${clubStakes.zh}，他的每一球都直接连着球队的排名。` : ''}`,
                `${leaderEn} accounts for ${Math.round(share * 100)}% of ${lc ? displayClubName(lc, true, 'en') : 'his club'}'s goals — behind the scoring race is a club that has staked its whole attack on one man.${clubStakes ? ` And with the club ${clubStakes.en}, every one of his goals moves the table.` : ''}`
              )
            );
          } else if (clubStakes) {
            paras.push(
              t(
                `对${lc?.shortName ?? '球队'}而言这不只是个人荣誉：${clubStakes.zh}，${leader.name} 的进球正是球队位置的根基。`,
                `For ${lc ? displayClubName(lc, true, 'en') : 'his club'} this is more than a personal honour: ${clubStakes.en}, and ${leaderEn}'s goals are the foundation of that position.`
              )
            );
          }
          const defence = (leader.awardsWon ?? []).some(
            (a) =>
              a.rank === 1 &&
              a.season === state.season - 1 &&
              (a.awardName.includes('金靴') || /golden (boot|shoe)/i.test(a.awardName))
          );
          if (defence) {
            paras.push(
              t(
                `值得一提的是，${leader.name} 上赛季就拿下了金靴——他现在守的是自己的王座，追赶者要掀翻的是卫冕者。`,
                `Notably, ${leaderEn} won the Golden Boot last season too — he is defending his own throne, and the chasers must dethrone the holder.`
              )
            );
          }
          const nextForLeader = leader.clubId ? nextFixtureContext(state, leader.clubId) : null;
          if (nextForLeader && state.clubs[nextForLeader.oppId]) {
            const opp = state.clubs[nextForLeader.oppId];
            paras.push(
              t(
                `下一场${lc?.shortName ?? '球队'}对阵${opp.shortName}${nextForLeader.oppRank ? `（暂列第 ${nextForLeader.oppRank} 名）` : ''}，${leader.name} 能否继续扩大领先，就看这一场。`,
                `Next, ${lc ? displayClubName(lc, true, 'en') : 'his club'} face ${displayClubName(opp, true, 'en')}${nextForLeader.oppRank ? ` (#${nextForLeader.oppRank})` : ''} — whether ${leaderEn} stretches the lead will be settled there.`
              )
            );
          }
          return paras;
        })(),
        relatedClubIds: tied.map((p) => p.clubId!).filter(Boolean),
        relatedPlayerIds: tied.map((p) => p.id),
        category: 'analytics',
        dedupKey: `golden-boot:${userLeague.id}:${tied.map((p) => p.id).join('-')}:${leader.seasonStats.goals}`,
        read: false
      });
    }
  } else if (rng() < 0.3) {
    const youthGems = Object.values(state.players).filter((p) => p.age <= 19 && p.pa >= 168 && p.clubId);
    if (youthGems.length > 0) {
      const gem = youthGems[randInt(0, youthGems.length - 1)];
      const gc = gem.clubId ? state.clubs[gem.clubId] : null;
      const gemEn = displayPlayerName(gem, 'en');
      const gcShortEn = gc ? displayClubName(gc, true, 'en') : 'European';
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `新星观察：${gc?.shortName ?? ''} ${gem.age} 岁${positionLabel(gem.position)} ${gem.name}`,
          `Prospect Watch: ${gcShortEn} ${gem.age}-year-old ${gemEn}`
        ),
        subtitle: t(
          `欧洲未来之星观察 · 估值 ${formatMoney(gem.marketValue)}`,
          `Next-Gen Spotlight · Valued at ${formatMoney(gem.marketValue)}`
        ),
        senderName: t('《442》球探观察网', 'FourFourTwo Scout Network'),
        senderRole: t('星探专栏作家', 'Youth Scouting Column'),
        body: t(
          `${gc?.name ?? ''} 的 ${gem.age} 岁${positionLabel(gem.position)} ${gem.name} 本赛季出场 ${gem.seasonStats.appearances} 次，${gem.seasonStats.goals} 球 ${gem.seasonStats.assists} 助攻${gem.seasonStats.ratingCount > 0 ? `，场均评分 ${(gem.seasonStats.ratingSum / gem.seasonStats.ratingCount).toFixed(2)}` : ''}，估值 ${formatMoney(gem.marketValue)}。这个年龄能有这样的出场量，本身就说明问题。`,
          `${gemEn}, ${gem.age}, has made ${gem.seasonStats.appearances} appearances this season with ${gem.seasonStats.goals} goals and ${gem.seasonStats.assists} assists${gem.seasonStats.ratingCount > 0 ? ` (avg ${(gem.seasonStats.ratingSum / gem.seasonStats.ratingCount).toFixed(2)})` : ''}, valued at ${formatMoney(gem.marketValue)}. That volume of minutes at his age says plenty.`
        ),
        paragraphs: [],
        relatedClubIds: gc ? [gc.id] : undefined,
        relatedPlayerIds: [gem.id],
        category: 'youth',
        dedupKey: `wonderkid:${gem.id}`,
        read: false
      });
    }
  }
}

/**
 * Generates authentic FM27 PC-style daily inbox dispatches:
 * pre-match opponent dossiers (T-2 days), contract expiry warnings, transfer rumours,
 * agent pitches, training progress highlights, and milestone records.
 */
export function hasRecentNewsWithKey(
  state: GameState,
  titleSnippet: string,
  withinDays = 7
): boolean {
  const curMs = Date.parse(`${state.currentDate}T00:00:00Z`);
  return state.news.some((n) => {
    if (!n.title.includes(titleSnippet)) return false;
    const nMs = Date.parse(`${n.date}T00:00:00Z`);
    if (!Number.isFinite(curMs) || !Number.isFinite(nMs)) return true;
    return Math.abs(curMs - nMs) <= withinDays * 86_400_000;
  });
}

export function generateDailyFMInboxNews(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const userClubEn = displayClubName(userClub, false, 'en');
  const userShortEn = displayClubName(userClub, true, 'en');
  const userStadEn = displayStadium(userClub.stadiumName, 'en');
  const userPlayers = Object.values(state.players).filter((p) => p.clubId === userClub.id);
  const [, month, day] = state.currentDate.split('-').map(Number);

  // 0. Locker room player voice / comeback pulse (deduped over 7 days!)
  const lowMoralePlayer = userPlayers.find(
    (p) => !p.isYouth && p.injuryDays === 0 && p.morale < 66 && p.ca >= 130
  );
  if (
    lowMoralePlayer &&
    rng() < 0.14 &&
    !hasRecentNewsWithKey(
      state,
      t(`更衣室心声：${lowMoralePlayer.name}`, `Locker Room: ${displayPlayerName(lowMoralePlayer, 'en')}`),
      7
    )
  ) {
    const lmpEn = displayPlayerName(lowMoralePlayer, 'en');
    pushTemplatedNews(state, {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `更衣室心声：${lowMoralePlayer.name} 期待获得更多上场机会`,
        `Locker Room: ${lmpEn} Hoping for More Minutes`
      ),
      subtitle: t('球员私下沟通 · 士气偏低', 'Private chat · Low morale'),
      senderName: t(lowMoralePlayer.name, lmpEn),
      senderRole: t(
        `${positionLabel(lowMoralePlayer.position)} · 一线队成员`,
        `${POSITION_EN[lowMoralePlayer.position]} · First-Team Squad`
      ),
      body: t(
        `${lowMoralePlayer.name} 本赛季出场 ${lowMoralePlayer.seasonStats.appearances} 次，${lowMoralePlayer.seasonStats.goals} 球 ${lowMoralePlayer.seasonStats.assists} 助攻。他希望获得更多出场时间。`,
        `${lmpEn} has made ${lowMoralePlayer.seasonStats.appearances} appearances this season (${lowMoralePlayer.seasonStats.goals} goals, ${lowMoralePlayer.seasonStats.assists} assists) and wants more minutes.`
      ),
      paragraphs: [],
      relatedPlayerIds: [lowMoralePlayer.id],
      relatedClubIds: [userClub.id],
      category: 'manager',
      dedupKey: `locker-room:${lowMoralePlayer.id}`,
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'squad',
      actionLabel: t('前往一线队查看球员状态', 'Check First-Team Squad Morale')
    });
  }

  // 1. Pre-match Opposition Scout Dossier (exactly 2 days before user match)
  const dossierTargetDate = addDays(state.currentDate, 2);
  const upcomingMatch = state.fixtures.find(
    (f) =>
      f.date === dossierTargetDate &&
      !f.played &&
      (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );
  if (upcomingMatch) {
    const oppId =
      upcomingMatch.homeClubId === userClub.id
        ? upcomingMatch.awayClubId
        : upcomingMatch.homeClubId;
    const opp = state.clubs[oppId];
    if (opp) {
      const oppPlayers = Object.values(state.players)
        .filter((p) => p.clubId === opp.id && !p.isYouth)
        .sort((a, b) => b.ca - a.ca);
      const stars = oppPlayers.slice(0, 2);
      const isHome = upcomingMatch.homeClubId === userClub.id;
      const oppLeague = state.leagues[opp.leagueId];
      const oppSorted = oppLeague
        ? sortStandings(Object.values(state.standings[oppLeague.id] ?? {}))
        : [];
      const oppRow = oppSorted.find((r) => r.clubId === opp.id);
      const oppRank = oppRow && oppRow.played > 0 ? oppSorted.findIndex((r) => r.clubId === opp.id) + 1 : 0;
      const oppEn = displayClubName(opp, false, 'en');
      const oppShortEn = displayClubName(opp, true, 'en');
      const compEn = displayLeague(upcomingMatch.competitionName, 'en');
      const oppStadEn = displayStadium(opp.stadiumName, 'en');
      const oppMentEn = MENTALITY_EN[opp.tactics.mentality] || opp.tactics.mentality;

      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `赛前球探报告：深度拆解下轮对手 ${opp.shortName}`,
          `Opposition Dossier: Scouting ${oppShortEn}`
        ),
        subtitle: t(
          `${upcomingMatch.competitionName} · 两天后${isHome ? '主场迎战' : '客场挑战'}`,
          `${compEn} · ${isHome ? 'Home' : 'Away'} in 2 days`
        ),
        senderName: t(`${userClub.shortName} 对手分析组`, `${userShortEn} Opposition Analysts`),
        senderRole: t('首席战术分析师', 'Chief Tactical Analyst'),
        body: t(
          `两天后${isHome ? '主场迎战' : '客场挑战'} ${opp.name}${oppRank > 0 ? `（目前排名第 ${oppRank}）` : ''}。对方惯用 ${opp.tactics.formation} 阵型，心态「${opp.tactics.mentality}」，压迫强度「${opp.tactics.pressing}」。`,
          `${isHome ? 'Home to' : 'Away at'} ${oppEn}${oppRank > 0 ? ` (currently #${oppRank})` : ''} in two days. They favour ${opp.tactics.formation}, a ${oppMentEn} mentality and ${opp.tactics.pressing} pressing.`
        ),
        paragraphs: [
          t(
            `对方主要球员：${stars
              .map((s) => `${s.name}（${positionLabel(s.position)}，本季 ${s.seasonStats.goals} 球 ${s.seasonStats.assists} 助攻）`)
              .join('；')}。`,
            `Key players: ${stars
              .map((s) => `${displayPlayerName(s, 'en')} (${POSITION_EN[s.position]}, ${s.seasonStats.goals}G ${s.seasonStats.assists}A)`)
              .join('; ')}.`
          ),
          ...((opp.aiManager?.jobSecurity ?? 75) < 45
            ? [
                t(
                  `对方主帅 ${opp.aiManager?.name ?? ''} 帅位不稳。`,
                  `Opposition manager ${opp.aiManager?.name ?? ''} is under pressure.`
                )
              ]
            : [])
        ],
        richFacts: [
          { label: t('对手惯用阵型', 'Opponent Shape'), value: opp.tactics.formation, tone: 'sky' },
          {
            label: t('联赛实时排名', 'League Position'),
            value: oppRank > 0 ? t(`第 ${oppRank} 名`, `#${oppRank}`) : t('赛季未开始', 'Not started'),
            tone: 'amber'
          },
          {
            label: t('比赛场地', 'Venue'),
            value: isHome ? t(userClub.stadiumName, userStadEn) : t(opp.stadiumName, oppStadEn),
            tone: 'emerald'
          },
          {
            label: t('战术心态', 'Mentality / Press'),
            value: t(
              `${opp.tactics.mentality} / ${opp.tactics.pressing}`,
              `${oppMentEn} / ${opp.tactics.pressing}`
            ),
            tone: 'rose'
          }
        ],
        relatedClubIds: [opp.id],
        relatedPlayerIds: stars.map((s) => s.id),
        category: 'scouting',
        dedupKey: `dossier:${upcomingMatch.id}`,
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'board',
        actionLabel: t('前往战术板针对布阵', 'Adjust Tactics for Match')
      });
    }
  }

  // 2. Contract Expiry Alert (once per half-season on 15th of Sep / Jan / Apr — no nagging repeats!)
  if (day === 15 && (month === 9 || month === 1 || month === 4)) {
    const halfPhase = month >= 7 ? 'H1' : 'H2';
    const notifiedMap = (state.notifiedExpiringContractKeys ??= {});
    const expiring = userPlayers
      .filter(
        (p) =>
          !p.isYouth &&
          p.contractEndSeason <= state.season &&
          !notifiedMap[`expAlert_${p.id}_${state.season}_${halfPhase}`]
      )
      .sort((a, b) => b.ca - a.ca);
    if (expiring.length > 0) {
      expiring.forEach((p) => {
        notifiedMap[`expAlert_${p.id}_${state.season}_${halfPhase}`] = true;
      });
      const topExpEn = displayPlayerName(expiring[0], 'en');
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `⏳ 合同到期预警：${expiring[0].name} 等 ${expiring.length} 名一线队合同进入最后一年`,
          `⏳ Contract Alert: ${topExpEn} & ${expiring.length - 1 > 0 ? `${expiring.length - 1} Other(s)` : 'Squad'} Entering Final Year`
        ),
        subtitle: t(
          `半程专项续约排查 · 防范自由转会流失`,
          `Half-season contract review · Prevent free departures`
        ),
        senderName: t(`${userClub.shortName} 足球总监办公室`, `${userShortEn} DoF Office`),
        senderRole: t('法务与合约主管', 'Contracts & Legal Lead'),
        body: t(
          `目前队内共有 ${expiring.length} 名一线队成员合同将于本赛季结束时到期，其中核心资产包括 ${expiring
            .slice(0, 3)
            .map((p) => `${p.name}(身价 ${formatMoney(p.marketValue)})`)
            .join('、')}。`,
          `${expiring.length} first-team player(s) have contracts expiring at the end of this season, led by ${expiring
            .slice(0, 3)
            .map((p) => `${displayPlayerName(p, 'en')} (${formatMoney(p.marketValue)})`)
            .join(', ')}.`
        ),
        paragraphs: [],
        richFacts: [
          {
            label: t('待处理人数', 'Expiring Count'),
            value: t(`${expiring.length} 名球员`, `${expiring.length} player(s)`),
            tone: 'amber'
          },
          {
            label: t('最高身价资产', 'Highest Value'),
            value: t(
              `${expiring[0].name} (${formatMoney(expiring[0].marketValue)})`,
              `${topExpEn} (${formatMoney(expiring[0].marketValue)})`
            ),
            tone: 'rose'
          },
          { label: t('当前周薪', 'Current Wage'), value: `${formatWage(expiring[0].wage)}`, tone: 'sky' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: expiring.slice(0, 4).map((p) => p.id),
        category: 'contract',
        importance: expiring[0].ca >= 150 ? 'breaking' : 'normal',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: t('查看一线队合约状态', 'Review Squad Contracts')
      });
    }
  }

  // 3. Global Multi-League AI Transfer Activity (Req #2: all 14 leagues make real AI transfers!)
  if (state.transferWindowOpen) {
    simulateGlobalAIMarketActivity(state);
  }

  // 4. FM Transfer Rumours & Agent Pitches across ALL 14 leagues (Req #1: never stuck on one club!)
  const rumourChance = state.transferWindowOpen ? 0.26 : 0.14;
  if (rng() < rumourChance) {
    // ~30% of rumours are a rival circling one of the user's own players —
    // the story a manager most needs to see, previously impossible here.
    const userTargets = userPlayers.filter(
      (p) => !p.isYouth && p.ca >= 132 && p.age <= 31 && p.injuryDays === 0
    );
    const targetIsUser = userTargets.length > 0 && rng() < 0.3;
    const elitePool = targetIsUser
      ? userTargets
      : Object.values(state.players).filter(
          (p) => p.clubId && p.clubId !== userClub.id && !p.isYouth && p.ca >= 132 && p.age <= 30
        );
    const allClubs = Object.values(state.clubs).filter((c) => c.id !== userClub.id);
    if (elitePool.length > 0 && allClubs.length >= 2) {
      const target = elitePool[randInt(0, elitePool.length - 1)];
      const curClub = target.clubId ? state.clubs[target.clubId] : null;
      const targetEn = displayPlayerName(target, 'en');
      const curClubEn = curClub ? displayClubName(curClub, false, 'en') : '';
      const curShortEn = curClub ? displayClubName(curClub, true, 'en') : '';
      // Pick a plausible suitor: reputation and budget scaled to the
      // player's value (a second-tier club does not chase a €32m defender),
      // across ANY league, never arch-rivals.
      const minSuitorRep =
        target.marketValue >= 50_000_000
          ? 80
          : target.marketValue >= 30_000_000
            ? 76
            : target.marketValue >= 15_000_000
              ? 70
              : target.ca >= 165
                ? 81
                : target.ca >= 145
                  ? 73
                  : 64;
      const suitorCandidates = allClubs.filter(
        (c) =>
          c.id !== target.clubId &&
          c.reputation >= minSuitorRep &&
          c.transferBudget >= target.marketValue * 0.6 &&
          !areArchRivals(state.clubs, c.id, target.clubId)
      );
      const suitorPool =
        suitorCandidates.length > 0
          ? suitorCandidates
          : allClubs.filter((c) => c.id !== target.clubId && !areArchRivals(state.clubs, c.id, target.clubId));
      const suitor = suitorPool.length > 0 ? suitorPool[randInt(0, suitorPool.length - 1)] : undefined;

      if (
        !targetIsUser &&
        state.transferWindowOpen &&
        !areArchRivals(state.clubs, userClub.id, target.clubId) &&
        rng() < 0.3
      ) {
        if ((state.agentPitches ?? []).length < 3 || rng() < 0.25) {
          refreshAgentPitches(state);
        }
        const askEst = Math.round((target.marketValue * 1.1) / 50_000) * 50_000;
        pushTemplatedNews(state, {
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `💼 经纪人推荐：${target.name}（${curClub?.shortName ?? ''}）愿考虑加盟我队`,
            `💼 Agent Pitch: ${targetEn}${curShortEn ? ` (${curShortEn})` : ''} Open to Joining`
          ),
          subtitle: t(
            `转会中介主动接洽 · 参考要价 ${formatMoney(askEst)}`,
            `Intermediary outreach · Est. fee ${formatMoney(askEst)}`
          ),
          senderName: t('知名体育经纪团队', 'Football Agency Group'),
          senderRole: t('国际经纪人来信', 'Licensed Agent Inquiry'),
          body: t(
            `经纪人推荐 ${curClub?.name ?? ''} 的 ${target.age} 岁${positionLabel(target.position)} ${target.name}：参考要价约 ${formatMoney(askEst)}，周薪 ${formatWage(target.wage)}。`,
            `An agent has offered ${target.age}-year-old ${posWordEn(target.position)} ${targetEn}${curClubEn ? ` (${curClubEn})` : ''} at around ${formatMoney(askEst)}, on ${formatWage(target.wage)} a week.`
          ),
          paragraphs: [
            contextParagraph(state, { clubId: curClub?.id, playerId: target.id }),
            t(
              `要价约占我队转会预算（${formatMoney(userClub.transferBudget)}）的 ${userClub.transferBudget > 0 ? Math.round((askEst / userClub.transferBudget) * 100) : 0}%。`,
              `The fee would take roughly ${userClub.transferBudget > 0 ? Math.round((askEst / userClub.transferBudget) * 100) : 0}% of our ${formatMoney(userClub.transferBudget)} transfer budget.`
            )
          ],
          relatedClubIds: curClub ? [curClub.id, userClub.id] : [userClub.id],
          relatedPlayerIds: [target.id],
          category: 'transfer',
          dedupKey: `agent-pitch:${target.id}`,
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'agent',
          actionLabel: t('前往经纪人推销栏查看', 'View Agent Offers')
        });
      } else if (suitor) {
        const suitorLeague = state.leagues[suitor.leagueId]?.name ?? suitor.country;
        const curLeague = curClub ? (state.leagues[curClub.leagueId]?.name ?? curClub.country) : '欧洲联赛';
        const suitorEn = displayClubName(suitor, false, 'en');
        const suitorLeagueEn = displayLeague(state.leagues[suitor.leagueId] ?? suitor.country, 'en');
        const curLeagueEn = curClub
          ? displayLeague(state.leagues[curClub.leagueId] ?? curClub.country, 'en')
          : 'Europe';
        const crossLeagueNote =
          curClub && suitor.leagueId === curClub.leagueId
            ? t(
                `${suitorLeague}内部重磅挖角传闻`,
                `${suitorLeagueEn} intra-league transfer rumour`
              )
            : t(
                `跨联赛转会追踪（${curLeague} → ${suitorLeague}）`,
                `Cross-league rumour (${curLeagueEn} → ${suitorLeagueEn})`
              );
        const voice = mediaVoiceFor(`rumour:${target.id}:${suitor.id}:${state.currentDate}`);
        const feeLow = Math.round((target.marketValue * 1.05) / 500_000) * 500_000;
        const feeHigh = Math.round((target.marketValue * 1.35) / 500_000) * 500_000;
        pushTemplatedNews(state, {
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            targetIsUser
              ? `📰 挖角传闻：${suitor.name} 盯上我队 ${target.name}`
              : `📰 转会传闻：${suitor.name} 正在密切关注 ${curClub?.shortName ?? ''} 的 ${target.name}`,
            targetIsUser
              ? `📰 Raid Alert: ${suitorEn} Circling Your ${targetEn}`
              : `📰 Transfer Rumour: ${suitorEn} Monitoring ${curShortEn ? `${curShortEn}'s ` : ''}${targetEn}`
          ),
          subtitle: t(
            `${crossLeagueNote} · 估值 ${formatMoney(target.marketValue)} · 预计要价 ${formatMoney(feeLow)}–${formatMoney(feeHigh)}`,
            `${crossLeagueNote} · Valued ${formatMoney(target.marketValue)} · Asking price est. ${formatMoney(feeLow)}–${formatMoney(feeHigh)}`
          ),
          senderName: t(voice.outletZh, voice.outletEn),
          senderRole: t(voice.roleZh, voice.roleEn),
          body: t(
            `${voice.outletZh}称，${suitor.name} 正在关注 ${target.name}；目前没有正式报价的消息。${target.name} 今年 ${target.age} 岁，司职${positionLabel(target.position)}，效力于 ${curClub?.name ?? ''}，市场估值 ${formatMoney(target.marketValue)}，预计要价 ${formatMoney(feeLow)}–${formatMoney(feeHigh)}。`,
            `${voice.outletEn} report that ${suitorEn} are monitoring ${targetEn}; there is no word of a formal bid. The ${target.age}-year-old ${posWordEn(target.position)}${curClubEn ? ` (${curClubEn})` : ''} is valued at ${formatMoney(target.marketValue)}, with an asking price estimated at ${formatMoney(feeLow)}–${formatMoney(feeHigh)}.`
          ),
          paragraphs: (() => {
            // Tabloid heat, factual spine: buyer need, seller's hand and
            // what the move would do to the table — each from real data.
            const need = buyerNeedSentence(state, suitor.id, target);
            const seller = sellerStanceSentence(state, target);
            const suitorStakes = stakesSentence(state, suitor.id);
            const sellerStakes = curClub ? stakesSentence(state, curClub.id) : null;
            const sameLeague = curClub && suitor.leagueId === curClub.leagueId;
            const outputZh =
              target.seasonStats.appearances > 0
                ? `${target.name} 本赛季出场 ${target.seasonStats.appearances} 次，${target.seasonStats.goals} 球 ${target.seasonStats.assists} 助攻——${target.seasonStats.goals + target.seasonStats.assists >= 8 ? '这正是他被盯上的原因' : '数据并不耀眼，买方看中的是体系适配而非集锦'}。`
                : '';
            const outputEn =
              target.seasonStats.appearances > 0
                ? `${targetEn} has ${target.seasonStats.appearances} appearances, ${target.seasonStats.goals} goals and ${target.seasonStats.assists} assists this season — ${target.seasonStats.goals + target.seasonStats.assists >= 8 ? 'exactly why he is being watched' : 'hardly headline numbers, so the interest is about fit rather than highlights'}.`
                : '';
            return [
              t(`${need.zh}。${outputZh}`, `${need.en}. ${outputEn}`),
              t(`${seller.zh}。`, `${seller.en}.`),
              suitorStakes || sellerStakes
                ? t(
                    `${sameLeague ? '同联赛挖角从来不只是补强，还是直接削弱对手：' : ''}${suitorStakes ? `${suitor.shortName}${suitorStakes.zh.replace(/^球队/, '')}` : ''}${suitorStakes && sellerStakes ? '；' : ''}${sellerStakes ? `${curClub?.shortName ?? ''}${sellerStakes.zh.replace(/^球队/, '')}` : ''}。这笔交易若成行，改变的不只是一份阵容名单。再次强调：目前没有正式报价，一切停留在关注阶段。`,
                    `${sameLeague ? 'An intra-league raid is never just recruitment; it weakens a rival directly. ' : ''}${suitorStakes ? `${suitorEn} are ${suitorStakes.en}` : ''}${suitorStakes && sellerStakes ? '; ' : ''}${sellerStakes ? `${curClubEn} are ${sellerStakes.en}` : ''}. If it happens, it changes more than a squad list. To repeat: there is no formal bid — this remains monitoring only.`
                  )
                : t(
                    `再次强调：目前没有正式报价，一切停留在关注阶段，${voice.outletZh}的说法尚待任何一方证实。`,
                    `To repeat: there is no formal bid, this remains monitoring only, and ${voice.outletEn}'s account awaits confirmation from either club.`
                  )
            ];
          })(),
          relatedClubIds: curClub ? [suitor.id, curClub.id] : [suitor.id],
          relatedPlayerIds: [target.id],
          category: 'rumour',
          importance:
            target.ca >= 162 || target.marketValue >= 70_000_000 || (targetIsUser && target.ca >= 150)
              ? 'breaking'
              : 'normal',
          dedupKey: `rumour:${target.id}:${suitor.id}`,
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'chronicle',
          actionLabel: t('查看转会专栏动态', 'Open Transfer Chronicle')
        });
      }
    }
  }

  // 4. Training Standout & Form Surge Update (~18% daily, rotate among top 5 so it's not always the same player)
  if (rng() < 0.18) {
    const topTrainers = userPlayers
      .filter((p) => !p.isYouth && p.injuryDays === 0)
      .sort((a, b) => (b.conditionArrow ?? 3) * 10 + b.morale - ((a.conditionArrow ?? 3) * 10 + a.morale))
      .slice(0, 5);
    const standoutCandidate =
      topTrainers.length > 0 ? topTrainers[randInt(0, topTrainers.length - 1)] : undefined;
    // A daily "fitness NN%" note about a healthy player is filler.
    // Publish only when there is a story: peak condition, or a
    // positional retrain nearing completion.
    const standout =
      standoutCandidate &&
      ((standoutCandidate.conditionArrow ?? 3) >= 4 ||
        (standoutCandidate.trainingTargetRole &&
          (standoutCandidate.positionTrainingProgress ?? 0) >= 70))
        ? standoutCandidate
        : undefined;
    if (standout) {
      const stEn = displayPlayerName(standout, 'en');
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `训练简报：${standout.name} 状态正佳`,
          `Training Brief: ${stEn} Looking Sharp`
        ),
        subtitle: t(
          `教练组训练评估 · ${fitnessLabel(standout.fitness)} · ${moraleLabel(standout.morale)}`,
          `Staff assessment · ${fitnessLabel(standout.fitness)} · ${moraleLabel(standout.morale)}`
        ),
        senderName: t(`${userClub.shortName} 教练组`, `${userShortEn} Coaching Staff`),
        senderRole: t('首席助教日报', 'Assistant Daily Brief'),
        body: t(
          `${standout.name} 近期训练状态出色，${fitnessLabel(standout.fitness)}，${moraleLabel(standout.morale)}${standout.trainingTargetRole ? `；改练「${standout.trainingTargetRole}」位置也已接近完成` : ''}。本赛季他出场 ${standout.seasonStats.appearances} 次。`,
          `${stEn} has trained sharply this week — ${fitnessLabel(standout.fitness)} and ${moraleLabel(standout.morale)}${standout.trainingTargetRole ? `; his retraining as a ${standout.trainingTargetRole} is also nearing completion` : ''}. He has made ${standout.seasonStats.appearances} appearances this season.`
        ),
        richFacts: [
          { label: t('身体状态', 'Condition'), value: fitnessLabel(standout.fitness), tone: 'emerald' },
          { label: t('情绪状态', 'Mood'), value: moraleLabel(standout.morale), tone: 'sky' },
          {
            label: t('本季出场', 'Appearances'),
            value: t(`${standout.seasonStats.appearances} 场`, `${standout.seasonStats.appearances}`),
            tone: 'amber'
          }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [standout.id],
        category: 'training',
        dedupKey: `training-standout:${standout.id}`,
        read: false
      });
    }
  }

  // 4b. Rich FM Daily Storylines: Dressing room morale, Medical rehab progress, Title/Rank trend, Club pulse
  const storyRoll = rng();
  if (storyRoll < 0.12) {
    const captain = state.players[userClub.tactics.captainId ?? ''] ?? userPlayers.find((p) => !p.isYouth);
    const teamPlayed =
      state.standings[userClub.leagueId]?.[userClub.id]?.played ?? 0;
    const unhappySub = [...userPlayers]
      .filter(
        (p) =>
          !p.isYouth &&
          !userClub.tactics.lineup.includes(p.id) &&
          p.injuryDays === 0 &&
          p.morale < 62 &&
          p.ca >= 120 &&
          // A playing-time complaint needs a season to complain about:
          // before five league matches, or with regular minutes, the
          // story does not hold up.
          teamPlayed >= 5 &&
          p.seasonStats.appearances <= Math.max(2, teamPlayed * 0.45)
      )
      .sort((a, b) => a.morale - b.morale)[0];
    if (unhappySub) {
      const uhEn = displayPlayerName(unhappySub, 'en');
      const capEn = captain ? displayPlayerName(captain, 'en') : '';
      const statusEn = SQUAD_STATUS_EN[unhappySub.squadStatus] || unhappySub.squadStatus;
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `${unhappySub.name} 希望获得更多首发机会`,
          `${uhEn} wants more starts`
        ),
        subtitle: t(
          `更衣室沟通提醒 · 队内定位「${unhappySub.squadStatus}」`,
          `Dressing-room check · Squad role: ${statusEn}`
        ),
        senderName: t(
          captain?.name ?? `${userClub.shortName} 助教团队`,
          capEn || `${userShortEn} Assistant Staff`
        ),
        senderRole: t('更衣室情绪联络官', 'Squad Liaison'),
        body: t(
          unhappySub.seasonStats.appearances === 0
            ? `${unhappySub.name} 自赛季开始还没得到过出场机会（球队已踢 ${teamPlayed} 轮联赛），队内定位是「${unhappySub.squadStatus}」，情绪${moraleLabel(unhappySub.morale)}。他已向教练组表达希望获得首发机会的意愿。`
            : `${unhappySub.name} 本赛季只出场 ${unhappySub.seasonStats.appearances} 次（球队已踢 ${teamPlayed} 轮联赛），与他「${unhappySub.squadStatus}」的队内定位不符，情绪${moraleLabel(unhappySub.morale)}。他已向教练组表达希望获得更多首发机会的意愿。`,
          unhappySub.seasonStats.appearances === 0
            ? `${uhEn} has not played a minute yet this season (${teamPlayed} league matches in) despite a squad role of ${statusEn}, and is ${moraleLabel(unhappySub.morale)}. He has told the staff he wants a chance to start.`
            : `${uhEn} has made only ${unhappySub.seasonStats.appearances} appearances this season (${teamPlayed} league matches in), short of what his ${statusEn} role promises, and is ${moraleLabel(unhappySub.morale)}. He has told the staff he wants more starts.`
        ),
        paragraphs: [],
        richFacts: [
          { label: t('情绪状态', 'Mood'), value: moraleLabel(unhappySub.morale), tone: 'rose' },
          {
            label: t('本季出场', 'Appearances'),
            value: t(`${unhappySub.seasonStats.appearances} 场`, `${unhappySub.seasonStats.appearances}`),
            tone: 'amber'
          },
          { label: t('队内定位', 'Squad Role'), value: t(unhappySub.squadStatus, statusEn), tone: 'sky' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [unhappySub.id],
        category: 'manager',
        dedupKey: `squad-mood:${unhappySub.id}`,
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: t('前往更衣室阵容协调', 'Manage Squad Morale')
      });
    }
  } else if (storyRoll < 0.21) {
    const recovering = userPlayers.find((p) => p.injuryDays > 0 && p.injuryDays <= 4);
    if (recovering) {
      const recEn = displayPlayerName(recovering, 'en');
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `${recovering.name} 预计 ${recovering.injuryDays} 天后复出`,
          `${recEn} expected back in ${recovering.injuryDays} day(s)`
        ),
        subtitle: t(
          `${recovering.injuryType ?? '恢复训练'} · 预计剩余 ${recovering.injuryDays} 天`,
          `${injuryEn(recovering.injuryType, 'rehab training')} · Est. ${recovering.injuryDays} day(s) left`
        ),
        senderName: t(`${userClub.shortName} 首席队医`, `${userShortEn} Head Physio`),
        senderRole: t('俱乐部医疗中心', 'Club Medical Centre'),
        body: t(
          `${recovering.name}（${recovering.injuryType ?? '伤病'}）预计还需 ${recovering.injuryDays} 天恢复，之后可重新进入大名单。`,
          `${recEn} (${injuryEn(recovering.injuryType)}) is expected to need ${recovering.injuryDays} more day(s) before returning to matchday selection.`
        ),
        richFacts: [
          {
            label: t('伤情诊断', 'Diagnosis'),
            value: t(recovering.injuryType ?? '恢复中', injuryEn(recovering.injuryType)),
            tone: 'amber'
          },
          {
            label: t('预计复出', 'Est. Return'),
            value: t(`${recovering.injuryDays} 天后`, `${recovering.injuryDays} day(s)`),
            tone: 'emerald'
          },
          {
            label: t('训练与康复设施', 'Facilities'),
            value: `Lv.${userClub.facilities.trainingLevel}`,
            tone: 'sky'
          }
        ],
        paragraphs: [contextParagraph(state, { clubId: userClub.id, playerId: recovering.id })],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [recovering.id],
        category: 'injury',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'medical',
        actionLabel: t('查看医疗中心详情', 'Open Medical Centre')
      });
    }
  } else if (day % 8 === 0) {
    const lg = state.leagues[userClub.leagueId];
    const sorted = lg ? sortStandings(Object.values(state.standings[lg.id] ?? {})) : [];
    const idx = sorted.findIndex((r) => r.clubId === userClub.id);
    if (lg && idx >= 0 && sorted[idx].played >= 3) {
      const rank = idx + 1;
      const leaderPts = sorted[0]?.points ?? 0;
      const myPts = sorted[idx].points;
      const gap = leaderPts - myPts;
      const fourthPts = sorted[Math.min(3, sorted.length - 1)]?.points ?? myPts;
      const lgEn = displayLeague(lg, 'en');
      const gd = sorted[idx].goalsFor - sorted[idx].goalsAgainst;
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `📊 联赛风向标：${userClub.shortName} 暂列第 ${rank} 名（${myPts}分）`,
          `📊 League Check: ${userShortEn} Sit #${rank} (${myPts} pts)`
        ),
        subtitle: t(
          `${lg.name} 积分走势简报 · 距榜首 ${gap === 0 ? '领跑中' : `${gap} 分`}`,
          `${lgEn} form snapshot · ${gap === 0 ? 'Leading the table' : `${gap} pt(s) off the top`}`
        ),
        senderName: t(`${lg.name} 专栏编辑部`, `${lgEn} Editorial Desk`),
        senderRole: t('积分与数据深评', 'Standings & Data Desk'),
        body: (() => {
          const stakes = stakesSentence(state, userClub.id);
          const form = recentForm(state, userClub.id, 5);
          const formZh =
            form.played >= 3
              ? `近 ${form.played} 场联赛 ${form.w}胜${form.d}平${form.l}负、拿到 ${form.points} 分——${
                  form.points >= 11
                    ? '这波走势是排名往上走的真正原因'
                    : form.points <= 4
                      ? '排名下滑不是偶然，这段拿分效率撑不起任何目标'
                      : '走势不温不火，排名基本靠之前的积累在撑'
                }。`
              : '';
          const formEn =
            form.played >= 3
              ? `Over the last ${form.played} league matches: ${form.w}W-${form.d}D-${form.l}L for ${form.points} points — ${
                  form.points >= 11
                    ? 'that run is the real reason the position is climbing'
                    : form.points <= 4
                      ? 'the slide is no accident; that return sustains no objective'
                      : 'neither hot nor cold, with the position propped up by earlier accumulation'
                }. `
              : '';
          return t(
            `${lg.name} 战罢 ${sorted[idx].played} 轮，${userClub.name} 取得 ${sorted[idx].won}胜${sorted[idx].drawn}平${sorted[idx].lost}负（净胜球 ${gd}）。${stakes ? `${stakes.zh}。` : rank === 1 ? '目前领跑积分榜。' : rank <= 4 ? `距榜首 ${gap} 分。` : `距前四 ${Math.max(0, fourthPts - myPts)} 分。`}${formZh}${rank <= 4 ? '当前位置守得住就是交差。' : '留给追赶的时间正在变少。'}`,
            `After ${sorted[idx].played} matches in the ${lgEn}, ${userClubEn} hold a ${sorted[idx].won}W-${sorted[idx].drawn}D-${sorted[idx].lost}L record (GD ${gd >= 0 ? `+${gd}` : gd}). ${stakes ? `${stakes.en[0].toUpperCase()}${stakes.en.slice(1)}. ` : rank === 1 ? 'They lead the table. ' : rank <= 4 ? `${gap} point(s) off the top. ` : `${Math.max(0, fourthPts - myPts)} point(s) adrift of the top four. `}${formEn}${rank <= 4 ? 'Holding this position delivers the brief.' : 'The time left to chase is shrinking.'}`
          );
        })(),
        richFacts: [
          {
            label: t('当前排名', 'Position'),
            value: t(`第 ${rank} 名`, `#${rank}`),
            tone: rank <= 4 ? 'emerald' : 'amber'
          },
          {
            label: t('联赛积分', 'Points'),
            value: t(`${myPts} 分`, `${myPts} pts`),
            tone: 'sky'
          },
          {
            label: t('距榜首分差', 'Gap to Top'),
            value: gap === 0 ? t('积分榜领跑', 'Table Leader') : t(`-${gap} 分`, `-${gap} pts`),
            tone: gap <= 4 ? 'emerald' : 'rose'
          }
        ],
        paragraphs: (() => {
          const paras: string[] = [];
          if (sorted[0] && sorted[0].clubId !== userClub.id) {
            paras.push(
              t(
                `榜首是 ${state.clubs[sorted[0].clubId]?.name ?? ''}（${leaderPts} 分），领先${userClub.shortName} ${gap} 分——${gap <= 3 ? '一轮球就能改写榜首归属' : gap <= 8 ? '追赶需要自己连胜的同时等对方犯错' : '这个差距已经不是一两轮能填平的，现实目标应该放在身前最近的那条线上'}。`,
                `${state.clubs[sorted[0].clubId] ? displayClubName(state.clubs[sorted[0].clubId], false, 'en') : ''} lead the table on ${leaderPts} points, ${gap} ahead — ${gap <= 3 ? 'one weekend could change the leaders' : gap <= 8 ? 'closing it needs a winning run and help from above' : 'too far to close in a round or two; the realistic target is the nearest line ahead'}.`
              )
            );
          }
          const upcoming = state.fixtures
            .filter(
              (f) =>
                !f.played &&
                f.competitionType === 'league' &&
                f.date >= state.currentDate &&
                (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
            )
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 3)
            .map((f) => {
              const oppId = f.homeClubId === userClub.id ? f.awayClubId : f.homeClubId;
              const oppIdx = sorted.findIndex((r) => r.clubId === oppId);
              return {
                opp: state.clubs[oppId],
                oppRank: oppIdx >= 0 && sorted[oppIdx].played > 0 ? oppIdx + 1 : null
              };
            })
            .filter((u) => u.opp);
          if (upcoming.length > 0) {
            const hard = upcoming.filter((u) => u.oppRank !== null && u.oppRank <= 6).length;
            const soft = upcoming.filter(
              (u) => u.oppRank !== null && u.oppRank > sorted.length - 6
            ).length;
            paras.push(
              t(
                `接下来 ${upcoming.length} 轮联赛对手：${upcoming.map((u) => `${u.opp!.shortName}${u.oppRank ? `（第 ${u.oppRank} 名）` : ''}`).join('、')}——${hard >= 2 ? '这是魔鬼赛程，拿分预期要主动调低，少输当赢的场次会出现' : soft >= 2 ? '这是抢分的窗口期，对手排名靠后，错过这段赛程就没有借口了' : '赛程难度中规中矩，排名升降主要看自己的发挥'}。`,
                `The next ${upcoming.length} league opponents: ${upcoming.map((u) => `${displayClubName(u.opp!, true, 'en')}${u.oppRank ? ` (#${u.oppRank})` : ''}`).join(', ')} — ${hard >= 2 ? 'a brutal stretch; points expectations should be lowered and some weeks a draw is a win' : soft >= 2 ? 'a points window against lower-ranked sides; waste it and there are no excuses left' : 'a middling run where the position will move mainly on their own performances'}.`
              )
            );
          }
          return paras;
        })(),
        relatedClubIds: sorted[0] ? [userClub.id, sorted[0].clubId] : [userClub.id],
        category: 'analytics',
        dedupKey: `league-check:${sorted[idx].played}`,
        read: false,
        actionTab: 'competitions',
        actionSubTab: 'league',
        actionLabel: t('查看完整联赛积分榜', 'View Full Standings')
      });
    }
  }

  // 5. Milestone / Record Check
  if (day % 10 === 0) {
    const milestonePlayer = userPlayers.find((p) => {
      const apps = p.careerTotals?.appearances ?? 0;
      return apps > 0 && (apps === 50 || apps === 100 || apps === 200);
    });
    if (
      milestonePlayer &&
      milestonePlayer.careerTotals &&
      !hasRecentNewsWithKey(
        state,
        t(
          `${milestonePlayer.name} 迎来职业生涯第 ${milestonePlayer.careerTotals.appearances} 场`,
          `${displayPlayerName(milestonePlayer, 'en')} Reaches ${milestonePlayer.careerTotals.appearances} Career Appearances`
        ),
        365
      )
    ) {
      const mpEn = displayPlayerName(milestonePlayer, 'en');
      const apps = milestonePlayer.careerTotals.appearances;
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `${milestonePlayer.name} 职业生涯出场达到 ${apps} 场`,
          `${mpEn} reaches ${apps} career appearances`
        ),
        subtitle: t(
          `累计 ${milestonePlayer.careerTotals.goals} 球 · ${milestonePlayer.careerTotals.assists} 助攻`,
          `Career tally: ${milestonePlayer.careerTotals.goals} goals · ${milestonePlayer.careerTotals.assists} assists`
        ),
        senderName: t(`${userClub.shortName} 官方统计室`, `${userShortEn} Club Statistician`),
        senderRole: t('俱乐部档案官', 'Official Club Archivist'),
        body: (() => {
          // Club context from real career history: seasons at this club,
          // output here vs elsewhere, contract horizon, next milestone.
          const history = milestonePlayer.careerHistory ?? [];
          const atClub = history.filter(
            (h) => h.clubName === userClub.name || h.clubName === userClub.shortName
          );
          const clubApps = atClub.reduce((sum, h) => sum + h.appearances, 0);
          const clubGoals = atClub.reduce((sum, h) => sum + h.goals, 0);
          const seasonsAtClub = new Set(atClub.map((h) => h.season)).size;
          const roleZh =
            milestonePlayer.squadStatus === '明星球员' || milestonePlayer.squadStatus === '重要球员'
              ? `他现在仍是队内「${milestonePlayer.squadStatus}」，这 ${apps} 场不是熬出来的，是打出来的`
              : milestonePlayer.seasonStats.appearances >= 10
                ? `本赛季他已出场 ${milestonePlayer.seasonStats.appearances} 次，依然是轮换里靠得住的一员`
                : `本赛季他出场 ${milestonePlayer.seasonStats.appearances} 次，角色在变小，但更衣室的分量没有变`;
          const roleEn =
            milestonePlayer.squadStatus === '明星球员' || milestonePlayer.squadStatus === '重要球员'
              ? `He remains a ${(SQUAD_STATUS_EN[milestonePlayer.squadStatus] ?? '').toLowerCase()} — these ${apps} appearances were earned, not accumulated`
              : milestonePlayer.seasonStats.appearances >= 10
                ? `With ${milestonePlayer.seasonStats.appearances} appearances this season he is still a trusted part of the rotation`
                : `His role is shrinking (${milestonePlayer.seasonStats.appearances} appearances this season), but his dressing-room weight has not`;
          return t(
            `${milestonePlayer.name} 职业生涯出场达到 ${apps} 场，累计 ${milestonePlayer.careerTotals!.goals} 球 ${milestonePlayer.careerTotals!.assists} 助攻。${seasonsAtClub > 0 ? `其中在${userClub.shortName}效力 ${seasonsAtClub} 个赛季、出场 ${clubApps} 次、打进 ${clubGoals} 球——这个里程碑有一大半是在这里写下的。` : ''}${roleZh}。`,
            `${mpEn} has reached ${apps} career appearances, with ${milestonePlayer.careerTotals!.goals} goals and ${milestonePlayer.careerTotals!.assists} assists.${seasonsAtClub > 0 ? ` ${clubApps} of those appearances and ${clubGoals} of the goals came across ${seasonsAtClub} season(s) at ${userShortEn} — most of this milestone was written here.` : ''} ${roleEn}.`
          );
        })(),
        paragraphs: (() => {
          const nextMilestone = apps < 100 ? 100 : apps < 200 ? 200 : apps < 300 ? 300 : apps < 400 ? 400 : 500;
          const yearsLeft = milestonePlayer.contractEndSeason - state.season;
          const pace = Math.max(milestonePlayer.seasonStats.appearances, 0);
          return [
            t(
              `下一个里程碑是 ${nextMilestone} 场，还差 ${nextMilestone - apps} 场。${pace >= 15 ? `按本赛季的出场节奏，大约 ${Math.max(1, Math.ceil((nextMilestone - apps) / pace))} 个赛季可以抵达` : '以目前的出场节奏，那会是一段不短的路'}${yearsLeft <= 1 ? `——但他的合同 ${milestonePlayer.contractEndSeason} 年到期，能不能在这里完成，要看续约谈判` : `，而他的合同到 ${milestonePlayer.contractEndSeason} 年，时间上足够`}${milestonePlayer.age >= 32 ? `。${milestonePlayer.age} 岁的他，每多踢一场都是在和年龄赛跑` : ''}。`,
              `The next milestone is ${nextMilestone} appearances, ${nextMilestone - apps} away. ${pace >= 15 ? `At this season's pace that is roughly ${Math.max(1, Math.ceil((nextMilestone - apps) / pace))} season(s)` : 'At his current pace it is a long road'}${yearsLeft <= 1 ? ` — but his contract expires in ${milestonePlayer.contractEndSeason}, so whether it happens here depends on renewal talks` : `, and with a contract to ${milestonePlayer.contractEndSeason} there is time`}${milestonePlayer.age >= 32 ? `. At ${milestonePlayer.age}, every further appearance is a race against age` : ''}.`
            )
          ];
        })(),
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [milestonePlayer.id],
        category: 'record',
        read: false
      });
    }
  }

  if (state.news.length > 220) {
    state.news = state.news.slice(0, 220);
  }
}

/**
 * Simulates real AI-to-AI transfers across ALL 14 European leagues during open windows (Req #2).
 * Updates club rosters, finances, club transferLogs, globalTransfers chronicle, and publishes headlines!
 */
export function simulateGlobalAIMarketActivity(state: GameState): void {
  if (!state.transferWindowOpen) return;
  const userClub = state.clubs[state.userClubId];
  const aiClubs = Object.values(state.clubs).filter((c) => c.id !== userClub.id && c.transferBudget >= 2_500_000);
  if (aiClubs.length < 4) return;

  // Run 1-2 AI market moves ~55% of open-window days across varied leagues
  if (rng() > 0.58) return;
  state.globalTransfers ??= [];
  const dealsToTry = rng() < 0.35 ? 2 : 1;
  const winLabel = getTransferWindowLabel(state.currentDate, state.season);

  const pendingDealIds = new Set(
    (state.pendingTransfers ?? [])
      .filter((d) => d.stage !== 'completed' && d.stage !== 'collapsed')
      .map((d) => d.playerId)
  );
  const movedThisWindowIds = new Set<string>();
  const seasonMoveCounts = new Map<string, Set<string>>();
  for (const t of state.globalTransfers ?? []) {
    if (t.season === state.season) {
      if (t.windowLabel === winLabel && t.kind !== 'free') movedThisWindowIds.add(t.playerId);
      if (t.kind === 'transfer') {
        let s = seasonMoveCounts.get(t.playerId);
        if (!s) {
          s = new Set();
          seasonMoveCounts.set(t.playerId, s);
        }
        s.add(`${t.fromClubId}->${t.toClubId}`);
      }
    }
  }
  for (const club of Object.values(state.clubs)) {
    for (const r of club.transferLog ?? []) {
      if (r.season === state.season && r.windowLabel === winLabel && (r.kind === 'in' || r.kind === 'out') && r.playerId) {
        movedThisWindowIds.add(r.playerId);
      }
    }
  }
  const candidates = Object.values(state.players).filter(
    (p) =>
      p.clubId &&
      p.clubId !== userClub.id &&
      !p.isYouth &&
      !p.loanFromClubId &&
      p.age <= 31 &&
      p.ca >= 115 &&
      p.marketValue >= 1_200_000 &&
      !pendingDealIds.has(p.id) &&
      !movedThisWindowIds.has(p.id) &&
      (seasonMoveCounts.get(p.id)?.size ?? 0) < 2
  );
  if (candidates.length === 0) return;

  for (let i = 0; i < dealsToTry; i++) {
    const target = candidates[randInt(0, candidates.length - 1)];
    if (!target.clubId || movedThisWindowIds.has(target.id)) continue;
    const seller = state.clubs[target.clubId];
    if (!seller) continue;

    // Require buyer club to have enough budget, appropriate reputation, and NEVER arch-rival direct deal
    const eligibleBuyers = aiClubs.filter(
      (b) =>
        b.id !== seller.id &&
        !areArchRivals(state.clubs, seller.id, b.id) &&
        b.transferBudget >= target.marketValue * 1.05 &&
        b.balance >= target.marketValue * 0.9 &&
        b.reputation >= seller.reputation - 8
    );
    if (eligibleBuyers.length === 0) continue;

    const buyer = eligibleBuyers[randInt(0, eligibleBuyers.length - 1)];
    const fee = Math.round((target.marketValue * (0.94 + rng() * 0.24)) / 50_000) * 50_000;
    if (fee <= 0 || buyer.transferBudget < fee) continue;

    // Ensure seller still keeps >= 17 players after sale
    const sellerSquadCount = Object.values(state.players).filter((p) => p.clubId === seller.id && !p.isYouth).length;
    if (sellerSquadCount <= 17) continue;

    seller.balance += fee;
    seller.transferBudget += Math.round(fee * 0.75);
    buyer.balance -= fee;
    buyer.transferBudget -= fee;

    // Clean seller lineup cleanly using an eligible healthy club replacement
    const replacement = Object.values(state.players)
      .filter(
        (p) =>
          p.clubId === seller.id &&
          p.id !== target.id &&
          !p.isYouth &&
          p.injuryDays === 0 &&
          p.suspendedMatches === 0 &&
          p.position === target.position &&
          !seller.tactics.lineup.includes(p.id)
      )
      .sort((a, b) => b.ca - a.ca)[0];
    seller.tactics.lineup = seller.tactics.lineup.map((id) =>
      id === target.id ? replacement?.id ?? '' : id
    );
    seller.tactics.bench = seller.tactics.bench.filter((id) => id !== target.id && id !== replacement?.id);
    if (seller.tactics.captainId === target.id) {
      seller.tactics.captainId = seller.tactics.lineup.find(Boolean) ?? null;
    }
    if (seller.tactics.setPieceTakers) {
      const sp = seller.tactics.setPieceTakers;
      if (sp.penaltyTakerId === target.id) sp.penaltyTakerId = null;
      if (sp.freeKickTakerId === target.id) sp.freeKickTakerId = null;
      if (sp.cornerLeftTakerId === target.id) sp.cornerLeftTakerId = null;
      if (sp.cornerRightTakerId === target.id) sp.cornerRightTakerId = null;
    }

    const buyerLeague = state.leagues[buyer.leagueId];
    const sellerLeague = state.leagues[seller.leagueId];
    const posStr = positionLabel(target.position);

    (seller.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel: winLabel,
      kind: 'out',
      playerName: target.name,
      playerId: target.id,
      age: target.age,
      posLabel: posStr,
      nationality: target.nationality,
      otherClubName: buyer.shortName,
      feeText: formatMoney(fee),
      feeAmount: fee
    });
    (buyer.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel: winLabel,
      kind: 'in',
      playerName: target.name,
      playerId: target.id,
      age: target.age,
      posLabel: posStr,
      nationality: target.nationality,
      otherClubName: seller.shortName,
      feeText: formatMoney(fee),
      feeAmount: fee
    });

    target.clubId = buyer.id;
    target.transferListed = false;
    target.morale = 86;
    movedThisWindowIds.add(target.id);

    const buyerEn = displayClubName(buyer, false, 'en');
    const buyerShortEn = displayClubName(buyer, true, 'en');
    const sellerEn = displayClubName(seller, false, 'en');
    const sellerShortEn = displayClubName(seller, true, 'en');
    const targetEn = displayPlayerName(target, 'en');
    const buyerLeagueEn = displayLeague(buyerLeague ?? buyer.country, 'en');
    const sellerLeagueEn = displayLeague(sellerLeague ?? seller.country, 'en');

    const storyHeadline =
      fee >= 45_000_000
        ? t(
            `${buyer.name} 以 ${formatMoney(fee)} 从 ${seller.shortName} 签下 ${target.name}`,
            `${buyerEn} sign ${targetEn} from ${sellerShortEn} for ${formatMoney(fee)}`
          )
        : t(
            `转会速递：${buyer.shortName} ${formatMoney(fee)} 引进 ${seller.shortName} ${posStr} ${target.name}`,
            `Transfer News: ${buyerShortEn} Sign ${POSITION_EN[target.position]} ${targetEn} from ${sellerShortEn} (${formatMoney(fee)})`
          );

    const record: GlobalTransferRecord = {
      id: uid('gtr'),
      date: state.currentDate,
      season: state.season,
      windowLabel: winLabel,
      playerId: target.id,
      playerName: target.name,
      age: target.age,
      posLabel: posStr,
      ca: target.ca,
      fromClubId: seller.id,
      fromClubName: seller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      leagueId: buyer.leagueId,
      leagueName: buyerLeague?.name ?? buyer.country,
      fee,
      kind: 'transfer',
      storyHeadline
    };
    state.globalTransfers.unshift(record);
    if (state.globalTransfers.length > 250) {
      state.globalTransfers = state.globalTransfers.slice(0, 250);
    }

    // Every AI deal enters the world ledger so later stories can cite it,
    // whether or not it makes the inbox.
    recordWorldEvent(state, {
      type: 'transfer',
      clubIds: [buyer.id, seller.id],
      playerIds: [target.id],
      summary: `${target.name} ${seller.shortName} -> ${buyer.shortName}`,
      importance: fee >= 40_000_000 ? 3 : fee >= 15_000_000 ? 2 : 1,
      data: { fee }
    });

    // Publish done deals to the visible inbox: big fees, anything in the
    // user's league, followed clubs/players, and moves by/away from elite
    // clubs. (Previously: non-user deals under €50m were folded away even
    // when published, and sub-€25m foreign deals never appeared at all.)
    const isFollowed =
      (state.followedClubIds ?? []).includes(buyer.id) ||
      (state.followedClubIds ?? []).includes(seller.id) ||
      (state.followedPlayerIds ?? []).includes(target.id);
    // Value-based volume cap at generation (not a cooldown): at most ~2
    // routine AI-deal stories a week, however busy the market is. Headline
    // deals (big fee / elite / followed) have zero cap and always land;
    // every deal still enters the ledger and transfer chronicle above.
    const recentDealStories = state.news.filter(
      (n) => n.dedupKey?.startsWith('ai-deal:') && n.date >= addDays(state.currentDate, -7)
    ).length;
    const userLeagueDeal =
      buyer.leagueId === userClub.leagueId || seller.leagueId === userClub.leagueId;
    const headlineDeal = fee >= 50_000_000 || target.ca >= 165 || isFollowed;
    if (
      headlineDeal ||
      (recentDealStories < 2 &&
        (fee >= 25_000_000 ||
          (userLeagueDeal && fee >= 10_000_000) ||
          (buyer.reputation >= 86 && fee >= 20_000_000) ||
          target.ca >= 155))
    ) {
      const voice = mediaVoiceFor(`ai-deal:${target.id}:${buyer.id}`);
      const buyerWindowSpend = (state.globalTransfers ?? [])
        .filter((d) => d.season === state.season && d.toClubId === buyer.id)
        .reduce((sum, d) => sum + d.fee, 0);
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `✍️ ${storyHeadline}`,
        subtitle: t(
          `${sellerLeague?.name ?? seller.country} → ${buyerLeague?.name ?? buyer.country} · ${target.age}岁${posStr} · 转会费 ${formatMoney(fee)}`,
          `${sellerLeagueEn} → ${buyerLeagueEn} · ${target.age}-year-old ${posWordEn(target.position)} · Fee ${formatMoney(fee)}`
        ),
        senderName: t(voice.outletZh, voice.outletEn),
        senderRole: t('转会市场官宣速递', 'Official Transfer Wire'),
        body: t(
          `${buyer.name} 官方宣布以 ${formatMoney(fee)} 从 ${seller.name} 签下 ${target.age} 岁${posStr} ${target.name}。这是 ${buyer.shortName} 本窗累计 ${formatMoney(buyerWindowSpend)} 投入的一部分。`,
          `${buyerEn} have announced the ${formatMoney(fee)} signing of ${target.age}-year-old ${posWordEn(target.position)} ${targetEn} from ${sellerEn}, taking their window spend to ${formatMoney(buyerWindowSpend)}.`
        ),
        paragraphs: [contextParagraph(state, { clubId: buyer.id, playerId: target.id })],
        relatedClubIds: [buyer.id, seller.id],
        relatedPlayerIds: [target.id],
        category: 'transfer',
        importance: fee >= 40_000_000 || target.ca >= 160 ? 'breaking' : 'normal',
        dedupKey: `ai-deal:${target.id}:${buyer.id}`,
        read: false,
        actionTab: 'transfers',
        actionSubTab: 'chronicle',
        actionLabel: t('进入足坛转会专栏', 'Open Transfer Chronicle')
      });
    }
  }
}

export function maybeGeneratePreMatchHumanInterestNews(
  state: GameState,
  upcomingFixture: Fixture
): void {
  const userClub = state.clubs[state.userClubId];
  const oppId =
    upcomingFixture.homeClubId === userClub.id
      ? upcomingFixture.awayClubId
      : upcomingFixture.homeClubId;
  const oppClub = state.clubs[oppId];
  if (!oppClub) return;

  const userClubEn = displayClubName(userClub, false, 'en');
  const userShortEn = displayClubName(userClub, true, 'en');
  const oppClubEn = displayClubName(oppClub, false, 'en');
  const oppShortEn = displayClubName(oppClub, true, 'en');
  const compEn = displayLeague(upcomingFixture.competitionName, 'en');
  const cityEn = displayCity(userClub.city, 'en');

  // Derby or high-stakes city rivalry story
  const isDerby =
    userClub.country === oppClub.country &&
    (userClub.city === oppClub.city ||
      (userClub.leagueId === oppClub.leagueId && Math.abs(userClub.reputation - oppClub.reputation) <= 4 && userClub.reputation >= 84));
  const derbyKey = `derby_${upcomingFixture.id}`;
  if (isDerby && !state.news.some((n) => n.id === derbyKey)) {
    pushTemplatedNews(state, {
      id: derbyKey,
      date: state.currentDate,
      season: state.season,
      title: t(
        `${userClub.city === oppClub.city ? `${userClub.city}德比` : '强强对话'}：${userClub.shortName} 三天后迎战 ${oppClub.shortName}`,
        `${userClub.city === oppClub.city ? `${cityEn} Derby` : 'Top-of-the-Table Clash'}: ${userShortEn} face ${oppShortEn} in three days`
      ),
      subtitle: t(
        `${upcomingFixture.competitionName} · ${upcomingFixture.date}`,
        `${compEn} · ${upcomingFixture.date}`
      ),
      senderName: t('FourFourTwo 特约前方记者', 'FourFourTwo Matchday Correspondent'),
      senderRole: t('赛前前瞻', 'Match Preview'),
      body: t(
        `${userClub.name} 将在 ${upcomingFixture.date} 的${upcomingFixture.competitionName}中对阵 ${oppClub.name}。`,
        `${userClubEn} play ${oppClubEn} in the ${compEn} on ${upcomingFixture.date}.`
      ),
      relatedClubIds: [userClub.id, oppClub.id],
      category: 'press',
      importance: 'breaking',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'tactics',
      actionLabel: t('调整针对性战术与盯防', 'Fine-Tune Match Tactics')
    });
  }

  // Former player reunion narrative
  const formerStar = Object.values(state.players).find(
    (p) =>
      p.clubId === userClub.id &&
      !p.isYouth &&
      p.careerHistory.some((h) => h.clubName === oppClub.name)
  ) ??
  Object.values(state.players).find(
    (p) =>
      p.clubId === oppClub.id &&
      !p.isYouth &&
      p.careerHistory.some((h) => h.clubName === userClub.name)
  );
  const reunionKey = `reunion_${upcomingFixture.id}`;
  if (formerStar && !state.news.some((n) => n.id === reunionKey)) {
    const fsEn = displayPlayerName(formerStar, 'en');
    pushTemplatedNews(state, {
      id: reunionKey,
      date: state.currentDate,
      season: state.season,
      title: t(
        `${formerStar.name} 三天后面对老东家`,
        `${fsEn} faces his former club in three days`
      ),
      subtitle: t(
        `${userClub.shortName} vs ${oppClub.shortName} · 故事线聚焦`,
        `${userShortEn} vs ${oppShortEn} · Matchday Storyline`
      ),
      senderName: t('Sky Sports 故事线专栏', 'Sky Sports Features'),
      senderRole: t('情感专题编辑', 'Feature Desk'),
      body: t(
        `${formerStar.name} 将面对老东家。他此前效力 ${formerStar.clubId === userClub.id ? oppClub.name : userClub.name} 期间出场 ${formerStar.careerHistory.filter((h) => h.clubName === (formerStar.clubId === userClub.id ? oppClub.name : userClub.name)).reduce((sum, h) => sum + h.appearances, 0)} 次，打进 ${formerStar.careerHistory.filter((h) => h.clubName === (formerStar.clubId === userClub.id ? oppClub.name : userClub.name)).reduce((sum, h) => sum + h.goals, 0)} 球。`,
        `${fsEn} faces his former club. He made ${formerStar.careerHistory.filter((h) => h.clubName === (formerStar.clubId === userClub.id ? oppClub.name : userClub.name)).reduce((sum, h) => sum + h.appearances, 0)} appearances and scored ${formerStar.careerHistory.filter((h) => h.clubName === (formerStar.clubId === userClub.id ? oppClub.name : userClub.name)).reduce((sum, h) => sum + h.goals, 0)} goals for them.`
      ),
      relatedClubIds: [userClub.id, oppClub.id],
      relatedPlayerIds: [formerStar.id],
      category: 'press',
      importance: 'normal',
      read: false
    });
  }
}
