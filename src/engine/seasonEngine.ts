import { beginRngFromState, commitRngToState, rng } from './rng';
import { displayClubName, displayPlayerName, formatDateLocalized, getLanguage, isEnglish, t } from '../i18n';
import { displayLeague, displaySquadStatus, displayStadium } from '../i18n/gameLabels';
import { autoPickLineup, createPlayer, LEAGUE_CONFIGS } from '../data/worldGenerator';
import type {
  Club,
  ClubFacilities,
  DetailedRole,
  EuropeanCompetition,
  Fixture,
  GameState,
  LiveMatchState,
  MatchReportData,
  Player,
  Position,
  StandingsRow,
  TrainingFocus,
  TrainingIntensity
} from '../types/game';
import { buildMatchReportData, fastSimulateAIMatch, pickMatchMvp } from './matchEngine';
import {
  CUP_CALENDARS,
  createInitialStandings,
  cupEntryBracket,
  generateDomesticCupRound1Fixtures,
  generateLeagueSchedule,
  generateNextDomesticCupRoundFixtures,
  generatePreseasonFriendlies,
  getCupCalendar,
  sortStandings
} from './scheduler';
import {
  createInitialEuropeanCompetitions,
  drawNextEuropeanTeam,
  drawNextEuropeanTie,
  executeEuropeanDraw,
  prepareNextEuropeanDraw,
  resolveEuropeanTieIfComplete
} from './uefaEngine';
import { getClubStaffBonuses } from './staffEngine';
import {
  areArchRivals,
  departureContextLines,
  recruitmentContextLines,
  refreshAgentPitches
} from './rivalryAndAgentEngine';
import {
  checkManagerMilestones,
  evaluateBoardJobSecurity,
  generateWeeklyJobOffers,
  grantManagerXP,
  updateAIClubManagers
} from './managerEngine';
import {
  evaluateEndOfSeasonAwards,
  evaluateGlobalAnnualAwards,
  evaluateMonthlyAwards,
  evaluateWeeklyAwards
} from './awardsEngine';
import {
  createPostMatchPressConference,
  createPreMatchPressConference,
  generateDailyFMInboxNews,
  generateFollowedAndAmbientNews,
  maybeGeneratePreMatchHumanInterestNews,
  runMonthlyAnalyticsAndValuationUpdate
} from './pressAndReportsEngine';
import { cleanupExpiredSponsorships, computeWeeklyCommercialRevenue, resolveStadiumExpansions } from './financeEngine';
import { processPricingReaction, settleMatchdayFinance } from './ticketEngine';
import { pendingDecisions } from './dailyAgenda';
import {
  attendBoardMeeting,
  autoResolvePendingDomesticDraws,
  createDomesticCupDraw,
  cupDrawDate,
  drawNextDomesticCupTeam,
  seedCupPool,
  drawNextDomesticCupTie,
  executeDomesticCupDraw,
  recalibrateWindowTransferBudgets,
  triggerBoardMeeting
} from './boardAndCupDrawEngine';
import { processDailyScoutingSystem } from './scoutingEngine';
import { generateProactiveStaffDispatches } from './staffBriefingsEngine';
import { processDailyTakeoverEvents } from './takeoverEngine';
import { applyBoardDecision } from './managerReputationEngine';
import { talkContext } from './playerPersona';
import { enforceCompetitionLineup } from './registrationEngine';
import {
  applyResultMemory,
  buildPostMatchReaction,
  echoDueDate,
  newsTier,
  processLedgerEchoes,
  recordWorldEvent,
  shouldSuppressNews
} from './worldMemory';
import {
  SQUAD_STATUS_EXPECTATIONS,
  SQUAD_STATUS_RANK,
  applySquadStatusChange,
  deriveSquadStatus,
  evaluatePlayingTime,
  proposeSquadStatusTalk,
  recordPlayingTime
} from './squadStatusEngine';
import type { SquadStatus } from '../types/game';
import {
  checkPlayerWillingness,
  finalizeIncomingSale,
  getBuyerWealthProfile,
  getSeasonTransferCount,
  getTransferWindowLabel,
  hasPlayerMovedThisWindow,
  processPendingTransferDeals
} from './transferEngine';
import {
  addDays,
  calculateCA,
  calculateFairWage,
  calculateMarketValue,
  clamp,
  createEmptyPeriodStats,
  daysBetween,
  formatChineseDate,
  formatMoney,
  formatWage,
  positionLabel,
  getNewPositionTrainingDailyRate,
  getPlayerRoleMap,
  getSquadTier,
  getWeekdayIndex,
  randInt,
  rollPlayerConditionArrow,
  uid
} from './utils';
export {
  auditClubRegistration,
  autoRegisterClubSquad,
  togglePlayerRegistration
} from './registrationEngine';
export {
  cancelPendingTransferDeal,
  submitPendingClubBid,
  submitPendingContractOffer,
  submitPendingLoanBid
} from './transferEngine';
export { delegatePressConferenceToAssistant } from './pressAndReportsEngine';
export {
  attendBoardMeeting,
  drawNextDomesticCupTeam,
  drawNextDomesticCupTie,
  executeDomesticCupDraw
};

export const YOUTH_TIER_MAX_PLAYERS = 20;

function countClubTierPlayers(state: GameState, clubId: string, tier: 'u21' | 'u18'): number {
  return Object.values(state.players).filter(
    (p) => p.clubId === clubId && getSquadTier(p) === tier
  ).length;
}

function rollGradedInjury(
  injuryReduction: number,
  intense = false
): { severity: 'minor' | 'light' | 'moderate' | 'severe'; label: string; labelEn: string; days: number; type: string; typeEn: string } {
  const r = rng();
  let severity: 'minor' | 'light' | 'moderate' | 'severe' = 'minor';
  let rawDays = randInt(1, 3);
  let label = '轻伤碰伤';
  let labelEn = 'Minor Knock';
  let types: [string, string][] = [
    ['硬伤挫伤', 'Dead leg / contusion'],
    ['轻微疲劳酸痛', 'Minor fatigue soreness'],
    ['膝盖表皮擦伤', 'Knee abrasion']
  ];

  if (r >= 0.98) {
    severity = 'severe';
    rawDays = randInt(24, 38);
    label = '重伤休战';
    labelEn = 'Major Injury';
    types = [
      ['半月板半撕裂', 'Partial meniscus tear'],
      ['内侧副韧带一级损伤', 'Grade 1 MCL sprain'],
      ['跟腱深层劳损', 'Deep Achilles strain']
    ];
  } else if (r >= 0.88) {
    severity = 'moderate';
    rawDays = randInt(10, 19);
    label = '中度伤情';
    labelEn = 'Moderate Injury';
    types = [
      ['大腿股二头肌拉伤', 'Hamstring strain'],
      ['脚踝韧带中度扭伤', 'Moderate ankle sprain'],
      ['腹股沟拉伤', 'Groin strain']
    ];
  } else if (r >= 0.62) {
    severity = 'light';
    rawDays = randInt(4, 9);
    label = '轻度拉伤';
    labelEn = 'Light Strain';
    types = [
      ['小腿轻微拉伤', 'Tight calf'],
      ['脚踝轻度扭伤', 'Twisted ankle'],
      ['肌肉僵硬微损', 'Minor muscle strain']
    ];
  }
  if (intense && severity === 'minor' && rng() < 0.35) {
    severity = 'light';
    rawDays = randInt(4, 7);
    label = '轻度拉伤';
    labelEn = 'Light Strain';
  }
  const days = Math.max(1, Math.round(rawDays * (1 - injuryReduction * 0.45)));
  const pick = types[randInt(0, types.length - 1)];
  return {
    severity,
    label,
    labelEn,
    days,
    type: pick[0],
    typeEn: pick[1]
  };
}

export function isTransferWindowOpenOnDate(isoDate: string): boolean {
  const [, m, d] = isoDate.split('-').map(Number);
  if (m === 7 || m === 8 || (m === 9 && d <= 2)) return true; // Summer Window
  if (m === 1 || (m === 2 && d <= 2)) return true; // Winter Window
  return false;
}

export function getFacilityUpgradeCost(currentLevel: number): number {
  const costs: Record<number, number> = {
    1: 4_500_000,
    2: 10_000_000,
    3: 20_000_000,
    4: 36_000_000
  };
  return costs[currentLevel] ?? 99_999_999;
}

export function addNews(
  state: GameState,
  title: string,
  body: string,
  category: GameState['news'][number]['category'],
  extra?: Partial<GameState['news'][number]>
): void {
  // v3.0 REQ-A2: templated news goes through dedup/cooldown so the world
  // never repeats itself verbatim; REQ-B1: stamp inbox tier on creation.
  if (
    shouldSuppressNews(state, {
      dedupKey: extra?.dedupKey,
      title,
      subtitle: extra?.subtitle,
      body,
      category,
      importance: extra?.importance,
      tier: extra?.tier,
      staffAction: extra?.staffAction,
      pressChoices: extra?.pressChoices,
      pressAnsweredIndex: extra?.pressAnsweredIndex
    })
  )
    return;
  const item: GameState['news'][number] = {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    category,
    title,
    senderName: extra?.senderName ?? t('俱乐部新闻官', 'Club Press Officer'),
    senderRole: extra?.senderRole ?? t('内部简报', 'Internal Briefing'),
    body,
    importance: 'normal',
    read: false,
    ...extra
  };
  if (item.paragraphs) item.paragraphs = item.paragraphs.filter((para) => para.trim().length > 0);
  item.tier ??= newsTier(item, state.userClubId);
  state.news.unshift(item);
  if (state.news.length > 220) {
    state.news.length = 220;
  }
}

function updateTableRows(
  table: Record<string, StandingsRow>,
  homeId: string,
  awayId: string,
  homeScore: number,
  awayScore: number,
  report?: MatchReportData
) {
  const homeRow = table[homeId];
  const awayRow = table[awayId];
  if (!homeRow || !awayRow) return;

  homeRow.played += 1;
  awayRow.played += 1;
  homeRow.goalsFor += homeScore;
  homeRow.goalsAgainst += awayScore;
  awayRow.goalsFor += awayScore;
  awayRow.goalsAgainst += homeScore;

  if (report) {
    homeRow.shots = (homeRow.shots ?? 0) + report.homeShots;
    awayRow.shots = (awayRow.shots ?? 0) + report.awayShots;
    homeRow.shotsOnTarget = (homeRow.shotsOnTarget ?? 0) + report.homeShotsOnTarget;
    awayRow.shotsOnTarget = (awayRow.shotsOnTarget ?? 0) + report.awayShotsOnTarget;
    homeRow.yellowCards = (homeRow.yellowCards ?? 0) + report.homeYellows;
    awayRow.yellowCards = (awayRow.yellowCards ?? 0) + report.awayYellows;
    homeRow.redCards = (homeRow.redCards ?? 0) + report.homeReds;
    awayRow.redCards = (awayRow.redCards ?? 0) + report.awayReds;
    homeRow.possessionSum = (homeRow.possessionSum ?? 0) + report.homePoss;
    awayRow.possessionSum = (awayRow.possessionSum ?? 0) + (100 - report.homePoss);
  }

  if (homeScore > awayScore) {
    homeRow.won += 1;
    homeRow.points += 3;
    homeRow.form = [...homeRow.form.slice(-4), 'W'];
    awayRow.lost += 1;
    awayRow.form = [...awayRow.form.slice(-4), 'L'];
  } else if (homeScore < awayScore) {
    awayRow.won += 1;
    awayRow.points += 3;
    awayRow.form = [...awayRow.form.slice(-4), 'W'];
    homeRow.lost += 1;
    homeRow.form = [...homeRow.form.slice(-4), 'L'];
  } else {
    homeRow.drawn += 1;
    homeRow.points += 1;
    homeRow.form = [...homeRow.form.slice(-4), 'D'];
    awayRow.drawn += 1;
    awayRow.points += 1;
    awayRow.form = [...awayRow.form.slice(-4), 'D'];
  }
}


/** League table context for one club: rank, gaps to the lines that matter. */
function leagueStakesLine(state: GameState, clubId: string): string | undefined {
  const club = state.clubs[clubId];
  if (!club) return undefined;
  const league = state.leagues[club.leagueId];
  const rows = sortStandings(Object.values(state.standings[club.leagueId] ?? {}));
  const idx = rows.findIndex((r) => r.clubId === clubId);
  if (!league || idx < 0) return undefined;
  const row = rows[idx];
  if (row.played < 3) return undefined;
  const rank = idx + 1;
  const totalRounds = (rows.length - 1) * 2;
  const remaining = Math.max(0, totalRounds - row.played);
  const leader = rows[0];
  const uclSpots = league.uclSpots ?? 0;
  const relegLine = rows.length - league.relegationSpots;
  const clubShort = displayClubName(club, true);
  if (rank === 1) {
    const gap = row.points - (rows[1]?.points ?? row.points);
    return t(
      `积分榜上，${club.shortName} 以 ${row.points} 分领跑${gap > 0 ? `，领先第二名 ${gap} 分` : '，但与第二名同分，榜首并不稳固'}；联赛还剩 ${remaining} 轮。`,
      `In the table, ${clubShort} lead on ${row.points} points${gap > 0 ? `, ${gap} clear of second` : ', level with second and far from secure'}; ${remaining} rounds remain.`
    );
  }
  if (league.relegationSpots > 0 && rank > relegLine) {
    const safety = rows[relegLine - 1];
    const gap = safety ? safety.points - row.points : 0;
    return t(
      `利害很直接：${club.shortName} 排在第 ${rank}，身处降级区，距安全区 ${gap} 分，联赛还剩 ${remaining} 轮，每一场都是保级战。`,
      `The stakes are plain: ${clubShort} sit ${rank}th, inside the relegation zone, ${gap} point(s) from safety with ${remaining} rounds left. Every match is now a relegation fight.`
    );
  }
  if (league.relegationSpots > 0 && rank >= relegLine - 1) {
    const drop = rows[relegLine];
    const gap = drop ? row.points - drop.points : 0;
    return t(
      `${club.shortName} 排在第 ${rank}，只领先降级区 ${gap} 分；联赛还剩 ${remaining} 轮，保级警报远未解除。`,
      `${clubShort} sit ${rank}th, only ${gap} point(s) above the drop zone with ${remaining} rounds left; relegation danger is far from over.`
    );
  }
  if (uclSpots > 0 && rank <= uclSpots) {
    const chaser = rows[uclSpots];
    const gap = chaser ? row.points - chaser.points : 0;
    return t(
      `${club.shortName} 排在第 ${rank}，处在欧冠区内${gap > 0 ? `，领先区外第一名 ${gap} 分` : '，但与区外球队同分'}；距榜首 ${leader.points - row.points} 分，联赛还剩 ${remaining} 轮。`,
      `${clubShort} sit ${rank}th, inside the Champions League places${gap > 0 ? `, ${gap} point(s) clear of the first team outside` : ', level with the team outside'}; ${leader.points - row.points} points off the top with ${remaining} rounds left.`
    );
  }
  if (uclSpots > 0 && rank <= uclSpots + 3) {
    const target = rows[uclSpots - 1];
    const gap = target ? target.points - row.points : 0;
    if (gap <= 9) {
      return t(
        `${club.shortName} 排在第 ${rank}，距欧冠区 ${gap} 分；联赛还剩 ${remaining} 轮，这条线就是接下来每轮的参照物。`,
        `${clubShort} sit ${rank}th, ${gap} point(s) off the Champions League places with ${remaining} rounds left; that line is the reference point for every week now.`
      );
    }
  }
  if (league.tier === 2 && league.promotionSpots > 0 && rank <= league.promotionSpots + 3) {
    const target = rows[league.promotionSpots - 1];
    const gap = target ? target.points - row.points : 0;
    return t(
      `${club.shortName} 排在第 ${rank}，${rank <= league.promotionSpots ? '处在升级区内' : `距升级区 ${gap} 分`}；联赛还剩 ${remaining} 轮。`,
      `${clubShort} sit ${rank}th, ${rank <= league.promotionSpots ? 'inside the promotion places' : `${gap} point(s) off promotion`} with ${remaining} rounds left.`
    );
  }
  return t(
    `${club.shortName} 目前排在第 ${rank}（${row.points} 分），距榜首 ${leader.points - row.points} 分，联赛还剩 ${remaining} 轮。`,
    `${clubShort} sit ${rank}th on ${row.points} points, ${leader.points - row.points} off the top with ${remaining} rounds left.`
  );
}

/** Current run (winning / unbeaten / winless / losing) from real fixtures. */
function streakLine(state: GameState, clubId: string): string | undefined {
  const results = state.fixtures
    .filter(
      (f) =>
        f.played &&
        f.competitionType !== 'friendly' &&
        f.homeGoals !== undefined &&
        f.awayGoals !== undefined &&
        (f.homeClubId === clubId || f.awayClubId === clubId)
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((f) => {
      const gf = f.homeClubId === clubId ? f.homeGoals! : f.awayGoals!;
      const ga = f.homeClubId === clubId ? f.awayGoals! : f.homeGoals!;
      return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
    });
  if (results.length < 3) return undefined;
  const club = state.clubs[clubId];
  const clubShort = club ? displayClubName(club, true) : '';
  const countRun = (pred: (r: string) => boolean) => {
    let n = 0;
    for (const r of results) {
      if (!pred(r)) break;
      n += 1;
    }
    return n;
  };
  const wins = countRun((r) => r === 'W');
  const unbeaten = countRun((r) => r !== 'L');
  const winless = countRun((r) => r !== 'W');
  const losses = countRun((r) => r === 'L');
  if (wins >= 3)
    return t(
      `这是${club?.shortName}的 ${wins} 连胜，势头已经不只是“状态不错”。`,
      `That makes it ${wins} straight wins for ${clubShort} — this is more than a good week.`
    );
  if (losses >= 3)
    return t(
      `${club?.shortName} 已经 ${losses} 连败，问题从单场失利变成了趋势。`,
      `${clubShort} have now lost ${losses} in a row; a bad day has become a trend.`
    );
  if (unbeaten >= 5)
    return t(
      `${club?.shortName} 已经 ${unbeaten} 场不败，稳定性正在变成他们的底气。`,
      `${clubShort} are unbeaten in ${unbeaten}; consistency is becoming their foundation.`
    );
  if (winless >= 5)
    return t(
      `${club?.shortName} 已经 ${winless} 场不胜，急需一场胜利止血。`,
      `${clubShort} are winless in ${winless} and badly need a win to stop the slide.`
    );
  return undefined;
}

/**
 * Post-match report narrative: how the game unfolded, why it ended this
 * way, and what it means — each layer only when the match, the table
 * or the fixture list actually supports it. Data appears as one
 * supporting clause, never as the story itself.
 */
function buildMatchReportParagraphs(
  state: GameState,
  fixture: Fixture,
  match: LiveMatchState,
  report: MatchReportData,
  scorers: NonNullable<Fixture['goalScorers']>,
  mvp: ReturnType<typeof pickMatchMvp>
): string[] {
  const homeClub = state.clubs[fixture.homeClubId];
  const awayClub = state.clubs[fixture.awayClubId];
  const userClub = state.clubs[state.userClubId];
  const paragraphs: string[] = [];
  const sorted = [...scorers].sort((a, b) => a.minute - b.minute);
  const nameOf = (id: string, fallback: string) =>
    state.players[id] ? displayPlayerName(state.players[id]) : fallback;
  const shortOf = (clubId: string) => {
    const c = state.clubs[clubId];
    return c ? displayClubName(c, true) : '';
  };

  // --- Process: goal sequence, turning points, decisive moments.
  const process: string[] = [];
  if (sorted.length === 0) {
    const totalXg = match.homeXG + match.awayXG;
    process.push(
      totalXg < 1.6
        ? t(
            `两队都没能真正撕开对方防线，机会寥寥的一场闷平——问题不在运气，而在进攻端缺少能改变局面的那一下。`,
            `Neither side truly opened the other up. A goalless stalemate short on chances, and the problem was not luck but a lack of anyone able to change the game in attack.`
          )
        : t(
            `互交白卷，但场面并不沉闷：机会摆在那里，只是临门一脚都差了些火候。`,
            `Goalless, but not for want of trying — the chances were there, the finishing was not.`
          )
    );
  } else {
    let h = 0;
    let a = 0;
    let userTrailed = false;
    const isUserHome = fixture.homeClubId === state.userClubId;
    for (const goal of sorted) {
      if (goal.clubId === fixture.homeClubId) h += 1;
      else a += 1;
      const userScore = isUserHome ? h : a;
      const oppScore = isUserHome ? a : h;
      if (userScore < oppScore) userTrailed = true;
    }
    const first = sorted[0];
    process.push(
      t(
        `第 ${first.minute} 分钟，${nameOf(first.playerId, first.playerName)} 为${shortOf(first.clubId)}首开纪录，比赛的平衡先被打破。`,
        `${nameOf(first.playerId, first.playerName)} broke the deadlock for ${shortOf(first.clubId)} in the ${first.minute}th minute, and the game's balance shifted from there.`
      )
    );
    // Equaliser / lead change after the opener.
    h = 0;
    a = 0;
    let equaliser: (typeof sorted)[number] | undefined;
    for (const goal of sorted) {
      const before = h - a;
      if (goal.clubId === fixture.homeClubId) h += 1;
      else a += 1;
      if (before !== 0 && h === a && goal !== first) equaliser = goal;
    }
    if (equaliser) {
      process.push(
        t(
          `${nameOf(equaliser.playerId, equaliser.playerName)} 在第 ${equaliser.minute} 分钟把比分扳平，比赛重新回到原点，先进球的一方没能守住优势。`,
          `${nameOf(equaliser.playerId, equaliser.playerName)} levelled in the ${equaliser.minute}th minute, wiping out the lead the first goal had built.`
        )
      );
    }
    const last = sorted[sorted.length - 1];
    // Track score state right BEFORE the final goal so a 92' goal in a 5-0 rout
    // is never mislabelled a "winner / 绝杀"!
    let lastUserBefore = 0;
    let lastOppBefore = 0;
    let lastUserAfter = 0;
    let lastOppAfter = 0;
    for (const goal of sorted) {
      if (goal === last) {
        lastUserBefore = lastUserAfter;
        lastOppBefore = lastOppAfter;
      }
      if (goal.clubId === state.userClubId) lastUserAfter += 1;
      else lastOppAfter += 1;
    }
    const userWon =
      (isUserHome && match.homeScore > match.awayScore) ||
      (!isUserHome && match.awayScore > match.homeScore);
    const userDrew = match.homeScore === match.awayScore;
    const finalMargin = Math.abs(match.homeScore - match.awayScore);
    const isGenuineLateWinner =
      last.minute >= 85 &&
      last.clubId === state.userClubId &&
      userWon &&
      lastUserBefore <= lastOppBefore &&
      lastUserAfter > lastOppAfter;
    const isGenuineLateEqualiser =
      last.minute >= 85 &&
      last.clubId === state.userClubId &&
      userDrew &&
      lastUserBefore < lastOppBefore &&
      lastUserAfter === lastOppAfter;
    if (isGenuineLateWinner) {
      process.push(
        t(
          `决定性时刻来得很晚：第 ${last.minute} 分钟 ${nameOf(last.playerId, last.playerName)} 的进球绝杀了比赛，替补席和看台在那一刻一起沸腾。`,
          `The decisive moment came late: ${nameOf(last.playerId, last.playerName)} struck in the ${last.minute}th minute to win it at the death.`
        )
      );
    } else if (isGenuineLateEqualiser) {
      process.push(
        t(
          `决定性时刻来得很晚：第 ${last.minute} 分钟 ${nameOf(last.playerId, last.playerName)} 的进球抢回了本已丢掉的一分，替补席和看台在那一刻一起沸腾。`,
          `The decisive moment came late: ${nameOf(last.playerId, last.playerName)} struck in the ${last.minute}th minute to rescue a point that had looked lost.`
        )
      );
    } else if (last.minute >= 85 && last.clubId === state.userClubId && userWon && finalMargin >= 2) {
      process.push(
        t(
          `尾声阶段球队没有松懈，第 ${last.minute} 分钟 ${nameOf(last.playerId, last.playerName)} 再下一城，将比分锁定在 ${match.homeScore}-${match.awayScore}。`,
          `They never took their foot off the gas: ${nameOf(last.playerId, last.playerName)} added another in the ${last.minute}th minute to seal a ${match.homeScore}-${match.awayScore} victory.`
        )
      );
    } else if (userTrailed && userWon) {
      process.push(
        t(
          `${userClub.shortName} 一度落后，最终完成逆转——这场胜利的含金量不在比分，而在落后时没有散。`,
          `${displayClubName(userClub, true)} trailed and still turned it around; the value of this win is less the scoreline than refusing to fold when behind.`
        )
      );
    } else if (userTrailed && userDrew && sorted.length > 1) {
      process.push(
        t(
          `${userClub.shortName} 是追赶的一方，这场平局是抢回来的，不是守下来的。`,
          `${displayClubName(userClub, true)} spent the game chasing; this draw was recovered, not protected.`
        )
      );
    }
    // Brace / hat-trick and substitute impact: deduplicate repeated brace templates.
    const byScorer = new Map<string, typeof sorted>();
    for (const goal of sorted) {
      byScorer.set(goal.playerId, [...(byScorer.get(goal.playerId) ?? []), goal]);
    }
    const braceEntries: { playerId: string; name: string; clubId: string }[] = [];
    for (const [playerId, goals] of byScorer) {
      if (goals.length >= 3) {
        process.push(
          t(
            `${nameOf(playerId, goals[0].playerName)} 上演帽子戏法，一个人决定了这场比赛的走向。`,
            `${nameOf(playerId, goals[0].playerName)} scored a hat-trick and decided this match almost on his own.`
          )
        );
      } else if (goals.length === 2) {
        braceEntries.push({
          playerId,
          name: nameOf(playerId, goals[0].playerName),
          clubId: goals[0].clubId
        });
      }
      const benchIds =
        goals[0].clubId === fixture.homeClubId ? match.homeBenchIds : match.awayBenchIds;
      if (benchIds?.includes(playerId)) {
        process.push(
          t(
            `值得一提的是，${nameOf(playerId, goals[0].playerName)} 是替补登场后取得进球，换人调整收到了直接回报。`,
            `Notably, ${nameOf(playerId, goals[0].playerName)} scored after coming off the bench — the substitution paid off directly.`
          )
        );
      }
    }
    if (braceEntries.length === 1) {
      const b = braceEntries[0];
      process.push(
        t(
          `${b.name} 梅开二度，是${shortOf(b.clubId)}进攻端最可靠的终结点。`,
          `${b.name} scored twice, the reliable end point of ${shortOf(b.clubId)}'s attack.`
        )
      );
    } else if (braceEntries.length >= 2) {
      const sameClub = braceEntries.every((b) => b.clubId === braceEntries[0].clubId);
      const namesZh = braceEntries.map((b) => b.name).join('、');
      const namesEn = braceEntries.map((b) => b.name).join(' and ');
      process.push(
        sameClub
          ? t(
              `${namesZh} 双双梅开二度，联手接管了${shortOf(braceEntries[0].clubId)}的进攻火力。`,
              `${namesEn} both struck twice to power ${shortOf(braceEntries[0].clubId)}'s attack.`
            )
          : t(
              `${namesZh} 各自完成梅开二度，成为本场比赛最抢眼的锋线主角。`,
              `${namesEn} each scored twice, lighting up both ends of the match.`
            )
      );
    }
  }
  const red = match.events.find((e) => e.type === 'red');
  if (red) {
    process.push(
      t(
        `第 ${red.minute} 分钟的红牌改变了人数对比，之后的比赛进程很难再用常态衡量。`,
        `The red card in the ${red.minute}th minute changed the numbers, and everything after it has to be read through that lens.`
      )
    );
  }
  const missedPen = match.events.find((e) => e.type === 'penalty_missed');
  if (missedPen && missedPen.clubId) {
    process.push(
      t(
        `${shortOf(missedPen.clubId)} 还罚丢了一粒点球，那是本可以改写比分的机会。`,
        `${shortOf(missedPen.clubId)} also missed a penalty — a chance that could have rewritten the scoreline.`
      )
    );
  }
  if (process.length) paragraphs.push(process.join(''));

  // --- Why: efficiency / dominance, one data clause, tactical line, MVP.
  const why: string[] = [];
  const winnerClub =
    match.homeScore > match.awayScore ? homeClub : match.awayScore > match.homeScore ? awayClub : null;
  if (winnerClub) {
    const winnerXg = winnerClub === homeClub ? match.homeXG : match.awayXG;
    const loserXg = winnerClub === homeClub ? match.awayXG : match.homeXG;
    if (winnerXg + 0.4 < loserXg) {
      why.push(
        t(
          `${displayClubName(winnerClub, true)} 赢在效率：机会不如对手，却把握住了关键的几次；输球一方的问题是把优势转化成进球的能力。`,
          `${displayClubName(winnerClub, true)} won on efficiency, creating less but taking their moments; the losers' problem was turning superiority into goals.`
        )
      );
    } else if (winnerXg >= loserXg + 1) {
      why.push(
        t(
          `比分背后是机会质量的差距：${displayClubName(winnerClub, true)} 创造的威胁明显高出一档，胜利是场面压制的自然结果。`,
          `Behind the scoreline sits a gap in chance quality: ${displayClubName(winnerClub, true)} created clearly better openings, and the win followed the performance.`
        )
      );
    }
  } else if (sorted.length > 0 && Math.abs(match.homeXG - match.awayXG) >= 0.8) {
    const better = match.homeXG > match.awayXG ? homeClub : awayClub;
    why.push(
      t(
        `${displayClubName(better, true)} 创造的机会更多，却没能把优势变成胜势，平局对他们更像是丢掉的两分。`,
        `${displayClubName(better, true)} created the better chances without turning them into a win; for them this draw feels like two points dropped.`
      )
    );
  }
  why.push(
    t(
      `数据只作注脚：射门 ${match.homeShots}-${match.awayShots}、射正 ${match.homeShotsOnTarget}-${match.awayShotsOnTarget}，预期进球 ${match.homeXG.toFixed(2)} 比 ${match.awayXG.toFixed(2)}。`,
      `The numbers, as a footnote: shots ${match.homeShots}-${match.awayShots} (${match.homeShotsOnTarget}-${match.awayShotsOnTarget} on target), xG ${match.homeXG.toFixed(2)} to ${match.awayXG.toFixed(2)}.`
    )
  );
  if (report.tacticalExecutionLine) why.push(report.tacticalExecutionLine);
  if (mvp) {
    const mvpPlayer = state.players[mvp.playerId];
    const mvpClubId = [...match.homePlayers, ...match.awayPlayers].find(
      (mp) => mp.playerId === mvp.playerId
    )
      ? match.homePlayers.some((mp) => mp.playerId === mvp.playerId)
        ? fixture.homeClubId
        : fixture.awayClubId
      : undefined;
    const onLosingSide =
      winnerClub && mvpClubId && mvpClubId !== winnerClub.id;
    const seasonLine =
      mvpPlayer && mvpPlayer.seasonStats.goals >= 3
        ? t(
            `他本赛季已打进 ${mvpPlayer.seasonStats.goals} 球，这不是偶然的一场爆发。`,
            `He now has ${mvpPlayer.seasonStats.goals} goals this season; this was no one-off.`
          )
        : mvpPlayer && (mvpPlayer.seasonStats.motmCount ?? 0) >= 3
          ? t(
              `这已经是他本赛季第 ${mvpPlayer.seasonStats.motmCount} 次当选全场最佳，稳定性摆在那里。`,
              `This is already his ${mvpPlayer.seasonStats.motmCount}th Player of the Match award this season — the consistency is the story.`
            )
          : mvpPlayer && mvpPlayer.seasonStats.appearances >= 15
            ? t(
                `他本赛季已出场 ${mvpPlayer.seasonStats.appearances} 次，是球队轮换里最稳定的那批人之一。`,
                `With ${mvpPlayer.seasonStats.appearances} appearances this season, he is among the most ever-present players in the side.`
              )
            : '';
    why.push(
      t(
        `${mvpPlayer ? displayPlayerName(mvpPlayer) : mvp.name} 当选全场最佳${mvp.goals > 0 ? `（${mvp.goals} 球）` : ''}${onLosingSide ? '，尽管他所在的球队输了球' : ''}。${seasonLine}`,
        `${mvpPlayer ? displayPlayerName(mvpPlayer) : mvp.name} was Player of the Match${mvp.goals > 0 ? ` (${mvp.goals} goal(s))` : ''}${onLosingSide ? ', even in defeat' : ''}. ${seasonLine}`
      )
    );
  }
  paragraphs.push(why.join(''));

  // --- Meaning: stakes, streak, derby, history, next fixture.
  const meaning: string[] = [];
  const oppClub = fixture.homeClubId === state.userClubId ? awayClub : homeClub;
  if (areArchRivals(state.clubs, state.userClubId, oppClub.id)) {
    meaning.push(
      t(
        `这是德比战，结果的重量超出积分本身：赢的一方拿到的是接下来几周的城市话语权。`,
        `This was a derby, and the result weighs more than the points: the winners own the city's bragging rights for the weeks ahead.`
      )
    );
  }
  if (fixture.competitionType === 'league') {
    const stakes = leagueStakesLine(state, state.userClubId);
    if (stakes) meaning.push(stakes);
  } else if (fixture.competitionType === 'cup') {
    const userWonCup =
      match.penaltiesResult?.winnerId === state.userClubId ||
      (fixture.homeClubId === state.userClubId && match.homeScore > match.awayScore) ||
      (fixture.awayClubId === state.userClubId && match.awayScore > match.homeScore);
    const userLostCup =
      match.penaltiesResult?.winnerId === oppClub.id ||
      (fixture.homeClubId === state.userClubId && match.homeScore < match.awayScore) ||
      (fixture.awayClubId === state.userClubId && match.awayScore < match.homeScore);
    if (userWonCup)
      meaning.push(
        t(
          `杯赛没有回头路：${userClub.shortName} 晋级下一轮，夺冠之路还活着。`,
          `Cup football allows no second chances: ${displayClubName(userClub, true)} advance, and the road to the trophy stays alive.`
        )
      );
    else if (userLostCup)
      meaning.push(
        t(
          `${userClub.shortName} 的${fixture.competitionName}之旅就此结束，接下来只能把全部精力压回联赛。`,
          `${displayClubName(userClub, true)}'s ${fixture.competitionName} run ends here; from now on, everything goes back into the league.`
        )
      );
  } else if (
    fixture.competitionType === 'ucl' ||
    fixture.competitionType === 'uel' ||
    fixture.competitionType === 'uecl'
  ) {
    const comp = state.european[fixture.competitionType];
    if (comp && !fixture.tieId) {
      const rows = sortStandings(Object.values(comp.standings));
      const idx = rows.findIndex((r) => r.clubId === state.userClubId);
      if (idx >= 0) {
        meaning.push(
          t(
            `欧战联赛阶段，${userClub.shortName} 目前排在第 ${idx + 1}（${rows[idx].points} 分），每一分都在为淘汰赛席位与抽签顺位计价。`,
            `In the European league phase, ${displayClubName(userClub, true)} sit ${idx + 1}th on ${rows[idx].points} points; every point prices into knockout qualification and seeding.`
          )
        );
      }
    }
  }
  const streak = streakLine(state, state.userClubId);
  if (streak) meaning.push(streak);
  const previousMeetings = state.fixtures
    .filter(
      (f) =>
        f.played &&
        f.id !== fixture.id &&
        f.homeGoals !== undefined &&
        ((f.homeClubId === fixture.homeClubId && f.awayClubId === fixture.awayClubId) ||
          (f.homeClubId === fixture.awayClubId && f.awayClubId === fixture.homeClubId))
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  if (previousMeetings.length > 0) {
    const last = previousMeetings[0];
    meaning.push(
      t(
        `两队上一次交手是 ${last.date}，${shortOf(last.homeClubId)} ${last.homeGoals}-${last.awayGoals} ${shortOf(last.awayClubId)}；这一次的结果，是对那场账的回应。`,
        `The previous meeting, on ${last.date}, finished ${shortOf(last.homeClubId)} ${last.homeGoals}-${last.awayGoals} ${shortOf(last.awayClubId)}; this result answers that account.`
      )
    );
  }
  const nextFx = state.fixtures
    .filter(
      (f) =>
        !f.played &&
        f.date > fixture.date &&
        f.competitionType !== 'friendly' &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (nextFx) {
    const nextOppId = nextFx.homeClubId === state.userClubId ? nextFx.awayClubId : nextFx.homeClubId;
    meaning.push(
      t(
        `下一场是 ${nextFx.date} 对 ${shortOf(nextOppId)} 的${nextFx.competitionName}，这场暴露的问题和积累的信心，都会被带进那场比赛。`,
        `Next comes ${shortOf(nextOppId)} in the ${nextFx.competitionName} on ${nextFx.date}; whatever this match exposed, and whatever confidence it built, travels into that one.`
      )
    );
  }
  if (meaning.length) paragraphs.push(meaning.join(''));
  return paragraphs.filter((para) => para.trim().length > 0);
}

/** Injury / return context: cover at the position and fixtures affected. */
function injuryContextLines(state: GameState, player: Player, daysOut: number): string[] {
  const lines: string[] = [];
  const cover = Object.values(state.players).filter(
    (x) =>
      x.clubId === state.userClubId &&
      x.id !== player.id &&
      !x.isYouth &&
      x.position === player.position &&
      x.injuryDays === 0
  );
  if (daysOut > 0) {
    const missed = state.fixtures.filter(
      (f) =>
        !f.played &&
        f.competitionType !== 'friendly' &&
        f.date >= state.currentDate &&
        f.date <= addDays(state.currentDate, daysOut) &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    );
    if (missed.length > 0) {
      const first = missed[0];
      const oppId = first.homeClubId === state.userClubId ? first.awayClubId : first.homeClubId;
      const oppShort = state.clubs[oppId] ? displayClubName(state.clubs[oppId], true) : '';
      lines.push(
        t(
          `按这个周期，他将错过接下来 ${missed.length} 场比赛，包括 ${first.date} 对 ${state.clubs[oppId]?.shortName ?? ''} 的${first.competitionName}。`,
          `On that timeline he misses the next ${missed.length} match(es), including ${oppShort} in the ${first.competitionName} on ${first.date}.`
        )
      );
    }
    if (cover.length === 0) {
      lines.push(
        t(
          `棘手的是，该位置暂时没有其他健康的一线队球员顶上，教练组只能改位置或提拔梯队球员。`,
          `The problem is cover: no other fit senior player plays his position, so the staff must reshuffle roles or promote from the academy.`
        )
      );
    } else if (cover.length === 1) {
      lines.push(
        t(
          `该位置只剩 ${cover[0].name} 一名健康的一线队球员，他的负荷需要一并管理。`,
          `Only ${displayPlayerName(cover[0])} remains as fit senior cover there, and his load now needs managing too.`
        )
      );
    }
    if (player.seasonStats.appearances >= 10) {
      lines.push(
        t(
          `他本赛季已出场 ${player.seasonStats.appearances} 次，定位「${player.squadStatus}」，这不是边缘人的缺阵，而是轮换骨架少了一块。`,
          `With ${player.seasonStats.appearances} appearances this season as a ${displaySquadStatus(player.squadStatus, 'en')}, this is not a fringe absence — a piece of the rotation skeleton is missing.`
        )
      );
    }
  } else {
    const nextFx = state.fixtures
      .filter(
        (f) =>
          !f.played &&
          f.date >= state.currentDate &&
          f.competitionType !== 'friendly' &&
          (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (nextFx) {
      const oppId = nextFx.homeClubId === state.userClubId ? nextFx.awayClubId : nextFx.homeClubId;
      lines.push(
        t(
          `他赶得上 ${nextFx.date} 对 ${state.clubs[oppId]?.shortName ?? ''} 的${nextFx.competitionName}，教练组在排兵布阵上多了一个真实选项。`,
          `He is available for ${state.clubs[oppId] ? displayClubName(state.clubs[oppId], true) : ''} in the ${nextFx.competitionName} on ${nextFx.date}, giving the staff a real extra option.`
        )
      );
    }
    if (cover.length >= 2) {
      lines.push(
        t(
          `不过该位置在他缺阵期间已有 ${cover.length} 名球员轮换站稳，首发位置需要重新竞争，而不是自动归还。`,
          `That said, ${cover.length} players have rotated through his position in his absence; the starting spot must be won back, not simply returned.`
        )
      );
    }
  }
  return lines;
}

export function applyMatchResult(
  state: GameState,
  fixture: Fixture,
  match: LiveMatchState
): void {
  if (fixture.played) return;
  fixture.played = true;
  fixture.homeGoals = match.homeScore;
  fixture.awayGoals = match.awayScore;
  if (match.penaltiesResult) {
    fixture.penaltiesWinnerId = match.penaltiesResult.winnerId;
  }

  const report = buildMatchReportData(match, state.clubs, state.players, state.userClubId);
  fixture.statsSummary = report;

  const scorers: NonNullable<Fixture['goalScorers']> = [];
  for (const evt of [...match.events].reverse()) {
    if ((evt.type === 'goal' || evt.type === 'penalty_scored') && evt.playerId && evt.clubId) {
      const p = state.players[evt.playerId];
      scorers.push({
        playerId: evt.playerId,
        playerName: p?.name ?? '球员',
        clubId: evt.clubId,
        minute: evt.minute
      });
    }
  }
  fixture.goalScorers = scorers;

  if (fixture.competitionType === 'league') {
    const table = state.standings[fixture.competitionId];
    if (table) {
      updateTableRows(
        table,
        fixture.homeClubId,
        fixture.awayClubId,
        match.homeScore,
        match.awayScore,
        report
      );
    }
  } else if (
    (fixture.competitionType === 'ucl' ||
      fixture.competitionType === 'uel' ||
      fixture.competitionType === 'uecl') &&
    !fixture.tieId
  ) {
    const comp = state.european[fixture.competitionType];
    if (comp) {
      updateTableRows(
        comp.standings,
        fixture.homeClubId,
        fixture.awayClubId,
        match.homeScore,
        match.awayScore,
        report
      );
      // Real UEFA League Phase match win/draw payouts
      const winCash = comp.id === 'ucl' ? 2_100_000 : comp.id === 'uel' ? 450_000 : 400_000;
      const drawCash = comp.id === 'ucl' ? 700_000 : comp.id === 'uel' ? 150_000 : 133_000;
      const hPay = match.homeScore > match.awayScore ? winCash : match.homeScore === match.awayScore ? drawCash : 0;
      const aPay = match.awayScore > match.homeScore ? winCash : match.awayScore === match.homeScore ? drawCash : 0;
      if (hPay > 0 && state.clubs[fixture.homeClubId]) {
        state.clubs[fixture.homeClubId].balance += hPay;
        if (fixture.homeClubId === state.userClubId) {
          state.clubs[fixture.homeClubId].financeHistory.unshift({
            id: uid('fin'),
            date: state.currentDate,
            season: state.season,
            category: 'prize',
            description: t(`${comp.shortName} 正赛比赛奖金`, `${comp.shortName} league phase match bonus`),
            amount: hPay
          });
        }
      }
      if (aPay > 0 && state.clubs[fixture.awayClubId]) {
        state.clubs[fixture.awayClubId].balance += aPay;
        if (fixture.awayClubId === state.userClubId) {
          state.clubs[fixture.awayClubId].financeHistory.unshift({
            id: uid('fin'),
            date: state.currentDate,
            season: state.season,
            category: 'prize',
            description: t(`${comp.shortName} 正赛比赛奖金`, `${comp.shortName} league phase match bonus`),
            amount: aPay
          });
        }
      }
    }
  }

  if (
    fixture.tieId &&
    (fixture.competitionType === 'ucl' ||
      fixture.competitionType === 'uel' ||
      fixture.competitionType === 'uecl')
  ) {
    const comp = state.european[fixture.competitionType];
    const tieWinner = resolveEuropeanTieIfComplete(comp, fixture, state.fixtures);
    if (tieWinner) {
      const winnerClub = state.clubs[tieWinner];
      if (winnerClub) {
        if (comp.stage === 'finished') {
          const prize = comp.id === 'ucl' ? 28_000_000 : comp.id === 'uel' ? 14_000_000 : 7_000_000;
          winnerClub.balance += prize;
          if (tieWinner === state.userClubId) {
            state.manager.trophies += 1;
            if (state.manager.clubHistory[0]) state.manager.clubHistory[0].trophies += 1;
            grantManagerXP(state, 280);
            winnerClub.financeHistory.unshift({
              id: uid('fin'),
              date: state.currentDate,
              season: state.season,
              category: 'prize',
              description: t(`${comp.name} 冠军奖金`, `${displayLeague(comp, getLanguage())} winners prize`),
              amount: prize
            });
          }
          const compEn = displayLeague(comp, getLanguage());
          const winnerEn = displayClubName(winnerClub);
          addNews(
            state,
            t(`🏆 ${winnerClub.name} 夺得${comp.name}冠军！`, `🏆 ${winnerEn} Win the ${compEn}!`),
            t(
              `${winnerClub.name} 登顶${comp.name}之巅，赢得 ${formatMoney(prize)} 冠军奖金！`,
              `${winnerEn} have lifted the ${compEn} trophy, earning ${formatMoney(prize)} in prize money!`
            ),
            'award',
            {
              subtitle: t(`欧洲之巅荣耀时刻`, `Champions of Europe`),
              senderName: t('欧足联官方赛事组委会', 'UEFA Competitions Office'),
              senderRole: t('赛事总监', 'Competitions Director'),
              importance: 'breaking',
              relatedClubIds: [winnerClub.id]
            }
          );
        } else {
          // Knockout stage progression bonus
          const roundPrize =
            comp.id === 'ucl' ? 11_500_000 : comp.id === 'uel' ? 4_200_000 : 2_500_000;
          winnerClub.balance += roundPrize;
          if (tieWinner === state.userClubId) {
            winnerClub.financeHistory.unshift({
              id: uid('fin'),
              date: state.currentDate,
              season: state.season,
              category: 'prize',
              description: t(`${comp.shortName} 淘汰赛晋级奖金`, `${comp.shortName} knockout progression bonus`),
              amount: roundPrize
            });
          }
        }
      }
    }
  }

  const homeWon =
    match.homeScore > match.awayScore ||
    match.penaltiesResult?.winnerId === fixture.homeClubId;
  const awayWon =
    match.awayScore > match.homeScore ||
    match.penaltiesResult?.winnerId === fixture.awayClubId;

  const isFriendly = fixture.competitionType === 'friendly';

  const updateTeamPlayers = (
    mps: LiveMatchState['homePlayers'],
    conceded: number,
    won: boolean,
    lost: boolean,
    clubId: string
  ) => {
    const club = state.clubs[clubId];
    // One Player of the Match per game, across both teams — the same
    // pick the report and board briefing quote (pickMatchMvp).
    const mvpId = pickMatchMvp(match)?.playerId;
    const bonuses = getClubStaffBonuses(state, clubId);

    for (const mp of mps) {
      const p = state.players[mp.playerId];
      if (!p) continue;
      if (!isFriendly) {
        p.seasonStats.appearances += 1;
        p.seasonStats.goals += mp.goals;
        p.seasonStats.assists += mp.assists;
        p.seasonStats.shots += mp.shots;
        p.seasonStats.shotsOnTarget =
          (p.seasonStats.shotsOnTarget ?? 0) + Math.max(mp.goals, Math.round(mp.shots * 0.4));
        p.seasonStats.keyPasses =
          (p.seasonStats.keyPasses ?? 0) + mp.assists + (mp.position === 'MID' && rng() < 0.45 ? 1 : 0);
        p.seasonStats.xgSum = Number((p.seasonStats.xgSum + mp.xg).toFixed(2));
        p.seasonStats.tacklesWon += mp.tacklesWon;
        p.seasonStats.minutesPlayed += mp.subbedOut ? 65 : 90;
        if (mp.playerId === mvpId) {
          p.seasonStats.motmCount = (p.seasonStats.motmCount ?? 0) + 1;
        }
        if (mp.position === 'GK' && conceded === 0) {
          p.seasonStats.cleanSheets += 1;
        }
        if (mp.yellowCard) {
          p.seasonStats.yellows += 1;
          p.yellowCards += 1;
          if (p.yellowCards >= 5) {
            p.yellowCards = 0;
            p.suspendedMatches += 1;
          }
        }
        if (mp.redCard) {
          p.seasonStats.reds += 1;
          p.suspendedMatches += 1;
        }
        p.seasonStats.ratingSum += Number(mp.rating.toFixed(1));
        p.seasonStats.ratingCount += 1;

        const addToPeriod = (bucket: NonNullable<Player['periodWeekStats']>) => {
          bucket.appearances += 1;
          bucket.goals += mp.goals;
          bucket.assists += mp.assists;
          bucket.tacklesWon += mp.tacklesWon;
          if (mp.playerId === mvpId) bucket.motmCount += 1;
          if (mp.position === 'GK' && conceded === 0) bucket.cleanSheets += 1;
          bucket.ratingSum += Number(mp.rating.toFixed(1));
          bucket.ratingCount += 1;
        };
        p.periodWeekStats ??= createEmptyPeriodStats();
        p.periodMonthStats ??= createEmptyPeriodStats();
        addToPeriod(p.periodWeekStats);
        addToPeriod(p.periodMonthStats);

        p.careerTotals ??= {
          appearances: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          motmCount: 0,
          totwCount: 0,
          potmCount: 0,
          trophies: 0
        };
        p.careerTotals.appearances += 1;
        p.careerTotals.goals += mp.goals;
        p.careerTotals.assists += mp.assists;
        if (mp.position === 'GK' && conceded === 0) p.careerTotals.cleanSheets += 1;
        if (mp.playerId === mvpId) p.careerTotals.motmCount += 1;

        const isStarter = club?.tactics.lineup.includes(p.id) ?? true;
        const minsThisMatch = mp.subbedOut ? 65 : isStarter ? 90 : 25;
        p.recentMatchMinutes = [...(p.recentMatchMinutes ?? []), minsThisMatch].slice(-8);

        // Settle 25-appearance transfer add-on & per-goal contract bonus obligations
        for (const ob of state.transferObligations ?? []) {
          if (ob.settled || ob.playerId !== p.id || ob.payerClubId !== clubId) continue;
          if (ob.type === 'appearance_addon' && (p.careerTotals?.appearances ?? 0) >= (ob.triggerAppearances ?? 25)) {
            const payee = state.clubs[ob.payeeClubId];
            if (club) club.balance -= ob.remainingAmount;
            if (payee) payee.balance += ob.remainingAmount;
            ob.settled = true;
            ob.remainingAmount = 0;
            if (clubId === state.userClubId || ob.payeeClubId === state.userClubId) {
              const userC = state.clubs[state.userClubId];
              userC.financeHistory.unshift({
                id: uid('fin'),
                date: state.currentDate,
                season: state.season,
                category: 'transfer',
                description: t(
                  `出场浮动条款触发：${p.name} 满25场`,
                  `Appearance add-on triggered: ${displayPlayerName(p)} (25 apps)`
                ),
                amount: clubId === state.userClubId ? -ob.totalAmount : ob.totalAmount
              });
              addNews(
                state,
                t(
                  `转会浮动条款触发：${p.name} 达标出场里程碑`,
                  `Transfer Add-On Triggered: ${displayPlayerName(p)} Hits Appearance Milestone`
                ),
                t(
                  `因 ${p.name} 出场达标，按协议向 ${payee?.name ?? '原俱乐部'} 支付浮动条款 ${formatMoney(ob.totalAmount)}。`,
                  `After ${displayPlayerName(p)} hit his appearance clause, ${formatMoney(ob.totalAmount)} was settled with ${payee ? displayClubName(payee) : 'his former club'}.`
                ),
                'finance',
                { relatedClubIds: [clubId, ob.payeeClubId], relatedPlayerIds: [p.id] }
              );
            }
          } else if (ob.type === 'goal_bonus' && mp.goals > 0 && (ob.perGoalAmount ?? 0) > 0) {
            const bonusPay = mp.goals * (ob.perGoalAmount ?? 0);
            if (club) club.balance -= bonusPay;
          }
        }
      }

      if (mp.injuredInMatch && p.injuryDays === 0) {
        const inj = rollGradedInjury(bonuses.injuryReduction, false);
        p.injuryDays = inj.days;
        p.injuryWeeks = Math.ceil(inj.days / 7);
        p.injuryType = inj.type;
        p.injurySeverity = inj.severity;
        if (clubId === state.userClubId) {
          recordWorldEvent(state, {
            type: 'injury',
            clubIds: [clubId],
            playerIds: [p.id],
            summary: `${p.name} injured, out ~${inj.days} days`,
            importance: inj.days >= 28 ? 3 : inj.days >= 10 ? 2 : 1,
            data: { days: inj.days }
          });
        }
        if (clubId === state.userClubId && inj.days >= 3) {
          addNews(
            state,
            t(
              `赛后伤情通告（${inj.label}）：${p.name} 预计缺阵 ${inj.days} 天`,
              `Post-Match Injury (${inj.labelEn}): ${displayPlayerName(p)} Out ~${inj.days} Days`
            ),
            t(
              `医疗团队赛后评估确认 ${p.name} 出现${inj.type}（${inj.label}），将进行针对性理疗康复，预计缺席约 ${inj.days} 天。`,
              `Medical staff confirmed ${displayPlayerName(p)} suffered a ${inj.typeEn} (${inj.labelEn}). He will undergo rehab and is expected to miss around ${inj.days} day(s).`
            ),
            'injury',
            {
              senderName: t('运动医疗中心', 'Medical Department'),
              senderRole: t('医疗团队报告', 'Physio Report'),
              paragraphs: injuryContextLines(state, p, inj.days),
              relatedPlayerIds: [p.id]
            }
          );
        }
      }

      p.fitness = clamp(Math.round(mp.stamina), 40, 100);
      p.sharpness = clamp(p.sharpness + 5, 45, 100);
      p.morale = clamp(p.morale + (won ? 3 : lost ? -3 : 1), 15, 100);
      p.conditionArrow = rollPlayerConditionArrow(p);
    }

    if (club?.aiManager && !isFriendly) {
      club.aiManager.matches += 1;
      if (won) club.aiManager.wins += 1;
    }
  };

  updateTeamPlayers(match.homePlayers, match.awayScore, homeWon, awayWon, fixture.homeClubId);
  updateTeamPlayers(match.awayPlayers, match.homeScore, awayWon, homeWon, fixture.awayClubId);

  if (!isFriendly && (fixture.homeClubId === state.userClubId || fixture.awayClubId === state.userClubId)) {
    // Squad-status playing-time log: start / sub / bench-unused / not-in-squad
    // are weighted differently per status (see squadStatusEngine). Injured or
    // suspended players are not judged and get no entry.
    const userClub = state.clubs[state.userClubId];
    const appeared = new Map(
      [...match.homePlayers, ...match.awayPlayers].map((m) => [m.playerId, m])
    );
    for (const p of Object.values(state.players)) {
      if (p.clubId !== state.userClubId || getSquadTier(p) !== 'first') continue;
      const mp = appeared.get(p.id);
      if (mp) {
        const started = userClub.tactics.lineup.includes(p.id);
        recordPlayingTime(p, {
          kind: started ? 'start' : 'sub',
          minutes: mp.subbedOut ? 65 : started ? 90 : 25
        });
      } else if (p.injuryDays === 0 && p.suspendedMatches === 0) {
        if (!p.isYouth) {
          p.recentMatchMinutes = [...(p.recentMatchMinutes ?? []), 0].slice(-8);
        }
        recordPlayingTime(p, {
          kind: userClub.tactics.bench.includes(p.id) ? 'bench' : 'out',
          minutes: 0
        });
      }
    }
  }

  // Cohesion & Tactical Familiarity grow steadily from matches
  const homeClub = state.clubs[fixture.homeClubId];
  const awayClub = state.clubs[fixture.awayClubId];
  if (homeClub) {
    homeClub.tacticalFamiliarity = clamp(homeClub.tacticalFamiliarity + 0.6, 20, 100);
    homeClub.teamCohesion = clamp(homeClub.teamCohesion + (homeWon ? 0.8 : 0.3), 20, 100);
    if (!isFriendly) {
      // REQ-H3: tiered gate + catering/retail settled per match with a
      // traceable breakdown (replaces the old flat-price estimate).
      settleMatchdayFinance(state, fixture, homeWon, awayWon);
    }
  }
  if (awayClub) {
    awayClub.tacticalFamiliarity = clamp(awayClub.tacticalFamiliarity + 0.6, 20, 100);
    awayClub.teamCohesion = clamp(awayClub.teamCohesion + (awayWon ? 0.8 : 0.3), 20, 100);
  }

  // User club detailed match report in News Center + Sponsor win bonus + Board evaluation
  if (fixture.homeClubId === state.userClubId || fixture.awayClubId === state.userClubId) {
    const userClub = state.clubs[state.userClubId];
    const isUserHome = fixture.homeClubId === state.userClubId;
    const userWon = isUserHome ? homeWon : awayWon;
    const userLost = isUserHome ? awayWon : homeWon;

    if (!isFriendly) {
      state.manager.matchesManaged += 1;
      if (state.manager.clubHistory[0]) state.manager.clubHistory[0].matches += 1;
      if (userWon) {
        state.manager.wins += 1;
        if (state.manager.clubHistory[0]) state.manager.clubHistory[0].wins += 1;
        grantManagerXP(state, fixture.competitionType === 'ucl' ? 42 : 28);
        userClub.influence = clamp((userClub.influence ?? userClub.reputation) + (fixture.competitionType === 'ucl' ? 2 : 1), 10, 100);
        const winSponsorBonus = (userClub.sponsorships ?? []).reduce((s, sp) => s + sp.winBonus, 0);
        if (winSponsorBonus > 0) {
          userClub.balance += winSponsorBonus;
          userClub.financeHistory.unshift({
            id: uid('fin'),
            date: state.currentDate,
            season: state.season,
            category: 'sponsor',
            description: t(`赞助商胜场浮动奖金`, `Sponsor win bonus`),
            amount: winSponsorBonus
          });
        }
      } else if (userLost) {
        state.manager.losses += 1;
        grantManagerXP(state, 6);
        userClub.influence = clamp((userClub.influence ?? userClub.reputation) - 1, 10, 100);
      } else {
        state.manager.draws += 1;
        grantManagerXP(state, 14);
      }
      // REQ-B3: board confidence + fan satisfaction are applied in the
      // ledger block below, once the streak (incl. this result) is known.
    } else {
      grantManagerXP(state, 8);
    }

    const homeShortEn = displayClubName(homeClub, true);
    const awayShortEn = displayClubName(awayClub, true);
    const homeEn = displayClubName(homeClub);
    const awayEn = displayClubName(awayClub);
    const compEn = displayLeague(fixture.competitionName, getLanguage());
    const stadiumEn = displayStadium(homeClub.stadiumName, getLanguage());

    const scorerSummary =
      scorers.length > 0
        ? t(
            `进球球员：${[...scorers].sort((a, b) => a.minute - b.minute).map((s) => `${s.playerName}(${s.minute}')`).join('、')}`,
            `Scorers: ${[...scorers].sort((a, b) => a.minute - b.minute).map((s) => `${displayPlayerName(state.players[s.playerId] ?? { name: s.playerName })} (${s.minute}')`).join(', ')}`
          )
        : t('', '');

    const mvp = pickMatchMvp(match);
    const mvpPlayer = mvp ? state.players[mvp.playerId] : undefined;

    addNews(
      state,
      t(
        `赛后战报：${homeClub.shortName} ${match.homeScore}-${match.awayScore} ${awayClub.shortName}`,
        `Match Report: ${homeShortEn} ${match.homeScore}-${match.awayScore} ${awayShortEn}`
      ),
      t(
        `${fixture.competitionName}，${homeClub.name} ${match.homeScore}-${match.awayScore} ${
          match.homeScore > match.awayScore ? '击败' : match.homeScore < match.awayScore ? '不敌' : '战平'
        }${awayClub.name}（${homeClub.stadiumName}）。${scorerSummary ? `${scorerSummary}。` : ''}`,
        `${compEn} at ${stadiumEn}: ${homeEn} ${
          match.homeScore > match.awayScore
            ? `beat ${awayEn}`
            : match.homeScore < match.awayScore
              ? `lost to ${awayEn}`
              : `drew with ${awayEn}`
        } ${match.homeScore}-${match.awayScore}.${scorerSummary ? ` ${scorerSummary}.` : ''}`
      ),
      'match',
      {
        subtitle: t(
          `${fixture.competitionName} · ${formatChineseDate(state.currentDate)}`,
          `${compEn} · ${formatDateLocalized(state.currentDate, getLanguage())}`
        ),
        senderName: t('BBC Sport 战地记者', 'BBC Sport Correspondent'),
        senderRole: t('赛后技术与战术复盘报告', 'Post-Match Tactical Report'),
        paragraphs: buildMatchReportParagraphs(state, fixture, match, report, scorers, mvp),
        relatedClubIds: [homeClub.id, awayClub.id],
        relatedFixtureId: fixture.id,
        matchReport: report
      }
    );

    // v3.0 REQ-A1/B2: record the match in the world ledger, then publish a
    // stance-bearing reaction that references concrete facts (score, MVP,
    // clean sheet, late winner, streak) so the match leaves a trace.
    {
      const oppClub = isUserHome ? awayClub : homeClub;
      const userGoals = isUserHome ? match.homeScore : match.awayScore;
      const oppGoals = isUserHome ? match.awayScore : match.homeScore;
      const result = userWon ? 'W' : userLost ? 'L' : 'D';
      const isDerby = areArchRivals(state.clubs, userClub.id, oppClub.id);
      recordWorldEvent(state, {
        type: 'match',
        clubIds: [homeClub.id, awayClub.id],
        playerIds: mvp ? [mvp.playerId] : [],
        summary: `${homeClub.shortName} ${match.homeScore}-${match.awayScore} ${awayClub.shortName} (${fixture.competitionName})`,
        importance: isDerby || fixture.competitionType === 'cup' ? 3 : isFriendly ? 1 : 2,
        data: {
          forClubId: userClub.id,
          resultFor: result,
          userGoals,
          oppGoals,
          competitionType: fixture.competitionType,
          derby: isDerby,
          mvpRating: mvp ? Number(mvp.rating.toFixed(1)) : 0
        }
      });
      // REQ-B3: fans and board remember the run, not just the result.
      applyResultMemory(state, { result, isDerby, isFriendly });
      if (!isFriendly) evaluateBoardJobSecurity(state);
      const lateWinner = (() => {
        if (result !== 'W' || scorers.length === 0) return false;
        const ordered = [...scorers].sort((a, b) => a.minute - b.minute);
        let u = 0;
        let o = 0;
        for (const s of ordered) {
          const uBefore = u;
          const oBefore = o;
          if (s.clubId === userClub.id) u += 1;
          else o += 1;
          if (
            s === ordered[ordered.length - 1] &&
            s.clubId === userClub.id &&
            s.minute >= 85 &&
            uBefore <= oBefore &&
            u > o
          ) {
            return true;
          }
        }
        return false;
      })();
      // Keep preseason friendlies to ONE crisp match report (no second media-verdict card).
      if (!isFriendly) {
        const reaction = buildPostMatchReaction(state, {
          userClubName: userClub.name,
          userClubShort: userClub.shortName,
          oppShort: oppClub.shortName,
          competitionName: fixture.competitionName,
          userGoals,
          oppGoals,
          result,
          isFriendly,
          isDerby,
          isCup: fixture.competitionType === 'cup',
          mvpName: mvpPlayer ? displayPlayerName(mvpPlayer) : mvp?.name,
          mvpRating: mvp?.rating,
          cleanSheet: oppGoals === 0,
          lateWinner
        });
        addNews(state, reaction.title, reaction.body, 'match', {
          senderName: reaction.senderName,
          senderRole: reaction.senderRole,
          tier: 'notable',
          dedupKey: `postmatch-reaction:${fixture.id}`,
          relatedClubIds: [homeClub.id, awayClub.id],
          relatedFixtureId: fixture.id
        });
      }
      // Keep report + reaction at the top of the inbox: advancing the day
      // generates routine dispatches that must not bury the match trace.
      const matchNews = state.news.filter((n) => n.relatedFixtureId === fixture.id);
      if (matchNews.length > 0) {
        state.news = [
          ...matchNews,
          ...state.news.filter((n) => n.relatedFixtureId !== fixture.id)
        ];
      }
    }

    // Independent Post-Match Press Conference queued after user match (Req #8!)
    state.pendingPressConferences ??= [];
    state.pendingPressConferences = state.pendingPressConferences.filter(
      (s) => !(s.fixtureId === fixture.id && s.phase === 'pre_match')
    );
    if (
      fixture.competitionType !== 'friendly' &&
      !state.pendingPressConferences.some((s) => s.fixtureId === fixture.id && s.phase === 'post_match')
    ) {
      const postSession = createPostMatchPressConference(state, fixture, match);
      state.pendingPressConferences.unshift(postSession);
    }
  }
  checkManagerMilestones(state);
}

/** Pool of tier-1/2 clubs for a cup (main cups by config, EFL by leagues). */
function cupPoolClubIds(state: GameState, cupId: string): string[] {
  if (cupId === 'cup_eng_lg') {
    return ['premier_league', 'championship'].flatMap(
      (id) => state.leagues[id]?.clubIds ?? []
    );
  }
  return LEAGUE_CONFIGS.filter((l) => l.cupId === cupId).flatMap(
    (l) => state.leagues[l.id]?.clubIds ?? []
  );
}

function isUserCup(state: GameState, cupId: string): boolean {
  const userLeagueId = state.clubs[state.userClubId]?.leagueId;
  const mainCup = LEAGUE_CONFIGS.find((l) => l.id === userLeagueId)?.cupId;
  return cupId === mainCup || (cupId === 'cup_eng_lg' && cupPoolClubIds(state, cupId).includes(state.userClubId));
}

/**
 * Calendar-driven cup progression: when a stage's real match date has
 * been played, the next stage's draw is created with its real draw date
 * (after this round, before the next match). The player's cups get an
 * interactive draw; other cups' fixtures are generated directly so
 * foreign draws never nag. Cups without a calendar (Taça da Liga
 * opening round) do not progress here.
 */
function maybeProgressDomesticCupsOnDate(state: GameState): void {
  for (const cupId of Object.keys(CUP_CALENDARS)) {
    const calendar = getCupCalendar(cupId, state.season);
    if (!calendar) continue;
    const stageIdx = calendar.findIndex((st) => st.matchDate === state.currentDate);
    if (stageIdx === -1) continue;
    const currentRound = stageIdx + 1;
    const roundFixtures = state.fixtures.filter(
      (f) => f.competitionId === cupId && f.round === currentRound && f.date === state.currentDate
    );
    if (roundFixtures.length === 0 || roundFixtures.some((f) => !f.played)) continue;

    const cfg = LEAGUE_CONFIGS.find((l) => l.cupId === cupId);
    const cupName = CUP_CALENDARS[cupId].nameZh;
    const winners = roundFixtures.map((f) => {
      if ((f.homeGoals ?? 0) > (f.awayGoals ?? 0)) return f.homeClubId;
      if ((f.awayGoals ?? 0) > (f.homeGoals ?? 0)) return f.awayClubId;
      return f.penaltiesWinnerId ?? f.homeClubId;
    });

    if (currentRound < calendar.length && winners.length >= 1) {
      // Entry-stage winners are joined by the bye clubs into the
      // 32-team second stage.
      let teams = winners;
      if (currentRound === 1) {
        const prevDraw = state.domesticCupDraws?.[cupId];
        const participants = new Set(
          roundFixtures.flatMap((f) => [f.homeClubId, f.awayClubId])
        );
        const byes =
          prevDraw?.byeTeamIds ??
          cupPoolClubIds(state, cupId).filter((id) => !participants.has(id));
        teams = [...winners, ...byes];
      }
      if (teams.length < 2) continue;
      if (isUserCup(state, cupId)) {
        createDomesticCupDraw(state, {
          cupId,
          cupName,
          country: cfg?.country ?? CUP_CALENDARS[cupId].countryZh,
          round: currentRound + 1,
          teams
        });
      } else {
        state.fixtures.push(
          ...generateNextDomesticCupRoundFixtures(
            cupId,
            cupName,
            teams,
            currentRound + 1,
            state.season
          )
        );
      }
    } else if (currentRound === calendar.length && winners[0]) {
      const champ = state.clubs[winners[0]];
      if (champ) {
        champ.balance += 5_000_000;
        if (champ.id === state.userClubId) {
          state.manager.trophies += 1;
          if (state.manager.clubHistory[0]) state.manager.clubHistory[0].trophies += 1;
          grantManagerXP(state, 180);
        }
        const cupNameEn = displayLeague({ id: cupId, name: cupName }, getLanguage());
        const champEn = displayClubName(champ);
        addNews(
          state,
          t(`🏆 ${champ.name} 夺得${cupName}冠军！`, `🏆 ${champEn} Win the ${cupNameEn}!`),
          t(
            `在激动人心的决赛中，${champ.name} 捧起${cupName}冠军奖杯，获得 €500万 冠军奖金！`,
            `${champEn} have lifted the ${cupNameEn} trophy in a thrilling final, earning €5M in prize money!`
          ),
          'award',
          { importance: 'breaking', relatedClubIds: [champ.id] }
        );
      }
    }
  }
}

/** Announce a cup draw on its real draw date (not before, not at seeding). */
function maybeAnnounceCupDrawDay(state: GameState): void {
  for (const draw of Object.values(state.domesticCupDraws ?? {})) {
    if (draw.completed) continue;
    if (cupDrawDate(draw, state.season) !== state.currentDate) continue;
    const cupNameEn = displayLeague({ id: draw.cupId, name: draw.cupName }, getLanguage());
    const stage = getCupCalendar(draw.cupId, state.season)?.[draw.round - 1];
    const roundEn = stage?.nameEn ?? draw.roundName;
    addNews(
      state,
      t(
        `🎱 ${draw.cupName} ${draw.roundName} 抽签今日进行！`,
        `🎱 ${cupNameEn} ${roundEn} Draw Takes Place Today!`
      ),
      t(
        `${draw.cupName} ${draw.roundName} 抽签仪式今日开启，比赛将于 ${draw.matchDate} 进行。主教练可前往「赛事 → 杯赛/日程」主持现场抽签。`,
        `The ${cupNameEn} ${roundEn} draw is held today, with ties played on ${draw.matchDate}. Head to Competitions → Cups to run the live draw.`
      ),
      'match',
      {
        senderName: t(`${draw.cupName}组委会`, `${cupNameEn} Committee`),
        senderRole: t('杯赛抽签官', 'Draw Official'),
        importance: 'breaking',
        relatedClubIds: [state.userClubId],
        dedupKey: `cup-draw:${draw.cupId}:${draw.round}`,
        actionTab: 'competitions',
        actionSubTab: 'cup',
        actionLabel: t('进入杯赛抽签大厅', 'Open Cup Draw Hall')
      }
    );
  }
}

function maybeProgressEuropeanDraws(state: GameState): void {
  const comps: EuropeanCompetition[] = [
    state.european.ucl,
    state.european.uel,
    state.european.uecl
  ];

  for (const comp of comps) {
    if (comp.pendingDrawPairs) {
      const cutoff =
        comp.pendingDrawPairs.stage === 'playoffs'
          ? `${state.season + 1}-02-15`
          : comp.pendingDrawPairs.stage === 'r16'
            ? `${state.season + 1}-03-08`
            : comp.pendingDrawPairs.stage === 'qf'
              ? `${state.season + 1}-04-05`
              : `${state.season + 1}-04-26`;
      if (state.currentDate >= cutoff) {
        executeEuropeanDraw(comp, state.fixtures, state.season);
      }
    }

    const becameDraw = prepareNextEuropeanDraw(comp, state.fixtures, state.season);
    if (becameDraw && comp.pendingDrawPairs) {
      const userInvolved =
        comp.pendingDrawPairs.seededIds.includes(state.userClubId) ||
        comp.pendingDrawPairs.unseededIds.includes(state.userClubId);
      if (!userInvolved) {
        executeEuropeanDraw(comp, state.fixtures, state.season);
      } else {
        const compEn = displayLeague(comp, getLanguage());
        addNews(
          state,
          t(
            `⚽ ${comp.name} 淘汰赛抽签仪式即将开启！`,
            `⚽ ${compEn} Knockout Draw Ready!`
          ),
          t(
            `我队已进入 ${comp.shortName} 淘汰赛抽签池，点击下方按钮立即前往尼翁抽签大厅主持现场抽签！`,
            `We are in the pot for the ${comp.shortName} knockout draw. Head to the Nyon Draw Hall now to run it live!`
          ),
          'europe_draw',
          {
            subtitle: t(`欧足联总部 · 尼翁`, `UEFA Headquarters · Nyon`),
            senderName: t('欧足联竞赛部', 'UEFA Competitions Dept.'),
            senderRole: t('抽签主持人', 'Draw Host'),
            importance: 'breaking',
            actionTab: 'competitions',
            actionSubTab: 'draw',
            actionLabel: t('前往抽签大厅', 'Go to Draw Hall')
          }
        );
      }
    }
  }
}

function applyDailyClubTrainingAndGrowth(
  state: GameState,
  club: Club,
  clubPlayers: Player[],
  bonuses: ReturnType<typeof getClubStaffBonuses>
): void {
  const isUser = club.id === state.userClubId;
  const focus = isUser ? state.dailyTraining.focus : club.trainingFocus;
  const intensity = isUser ? state.dailyTraining.intensity : club.trainingIntensity;

  // Slower, authentic tactical familiarity & cohesion curve (takes multi-month seasons to master!)
  if (focus === 'tactical') {
    club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 0.32, 20, 100);
  } else if (focus === 'cohesion') {
    club.teamCohesion = clamp(club.teamCohesion + 0.38, 20, 100);
  } else if (focus !== 'recovery') {
    club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 0.1, 20, 100);
  }

  // Daily fitness recovery & calibrated realistic injury risk
  const dailyRecov =
    (focus === 'recovery' ? 5.5 : intensity === 'light' ? 4 : intensity === 'intense' ? 1.6 : 2.8) +
    bonuses.fitnessRecoveryBonus * 0.18;

  const medFund = club.budgetPools?.medicalFund ?? 0;
  const medicalFundBonus = isUser
    ? medFund >= 3_000_000
      ? 0.22
      : medFund >= 1_500_000
        ? 0.16
        : medFund >= 600_000
          ? 0.1
          : 0
    : 0;
  const baseInjuryRisk =
    focus === 'recovery'
      ? 0.00018
      : (intensity === 'intense' ? 0.0022 : intensity === 'light' ? 0.0005 : 0.00105) *
        (1 - clamp(club.facilities.trainingLevel * 0.05 + bonuses.injuryReduction * 0.65 + medicalFundBonus, 0, 0.72));

  const focusAttrMap: Record<TrainingFocus, (keyof Player['attributes'])[]> = {
    balanced: ['passing', 'decisions', 'stamina', 'firstTouch', 'offTheBall'],
    attacking: ['finishing', 'longShots', 'dribbling', 'offTheBall', 'composure'],
    defending: ['tackling', 'marking', 'heading', 'positioning', 'strength'],
    physical: ['pace', 'acceleration', 'stamina', 'jumping', 'strength'],
    tactical: ['vision', 'decisions', 'passing', 'positioning'],
    cohesion: ['leadership', 'workRate', 'decisions', 'composure'],
    recovery: ['stamina', 'composure']
  };

  for (const p of clubPlayers) {
    if (p.injuryDays > 0) {
      const bonusHealChance = bonuses.recoverySpeedBonus + (medicalFundBonus > 0 ? 0.15 : 0);
      const fastHealed = bonusHealChance > 0 && rng() < bonusHealChance;
      const step = fastHealed ? 2 : 1;
      if (isUser && fastHealed && club.budgetPools && club.budgetPools.medicalFund >= 12_000) {
        club.budgetPools.medicalFund = Math.max(0, club.budgetPools.medicalFund - 12_000);
      }
      p.injuryDays = Math.max(0, p.injuryDays - step);
      p.injuryWeeks = Math.ceil(p.injuryDays / 7);
      p.fitness = clamp(p.fitness + 4, 50, 95);
      if (p.injuryDays === 0) {
        p.injuryType = undefined;
        p.injurySeverity = undefined;
        if (isUser) {
          addNews(
            state,
            t(`医疗团队放行：${p.name} 伤愈复出`, `Medical Clearance: ${displayPlayerName(p)} Returns to Training`),
            t(
              `${p.name} 已恢复全面合练，医疗组正式放行。`,
              `${displayPlayerName(p)} has resumed full first-team training and been cleared by the medical staff.`
            ),
            'injury',
            {
              senderName: t('运动医疗中心', 'Medical Department'),
              senderRole: t('医疗中心', 'Physio Team'),
              paragraphs: injuryContextLines(state, p, 0),
              relatedPlayerIds: [p.id]
            }
          );
        }
      }
      continue;
    }

    p.fitness = clamp(Math.round(p.fitness + dailyRecov), 45, 100);

    const playerRisk =
      baseInjuryRisk *
      ((p.injuryProneness ?? 9) / 10) *
      (p.fitness < 70 ? 1.85 : p.fitness < 82 ? 1.3 : 1.0) *
      (p.age >= 32 ? 1.25 : 1.0) *
      (p.medicalLightLoadUntil && p.medicalLightLoadUntil >= state.currentDate ? 0.35 : 1.0);

    if (rng() < Math.max(0.00012, playerRisk)) {
      const inj = rollGradedInjury(bonuses.injuryReduction, intensity === 'intense');
      p.injuryDays = inj.days;
      p.injuryWeeks = Math.ceil(inj.days / 7);
      p.injuryType = inj.type;
      p.injurySeverity = inj.severity;
      if (isUser && inj.days >= 3) {
        addNews(
          state,
          t(
            `训练伤情（${inj.label}）：${p.name} 预计缺阵 ${inj.days} 天`,
            `Training Injury (${inj.labelEn}): ${displayPlayerName(p)} Out ~${inj.days} Days`
          ),
          t(
            `${p.name} 在训练对抗中出现${inj.type}（${inj.label}），医疗组评估需休养约 ${inj.days} 天。`,
            `${displayPlayerName(p)} sustained a ${inj.typeEn} (${inj.labelEn}) in training. Expected absence: ${inj.days} day(s).`
          ),
          'injury',
          {
            senderName: t('运动医疗中心', 'Medical Department'),
            senderRole: t('医疗团队', 'Physio Team'),
            paragraphs: injuryContextLines(state, p, inj.days),
            relatedPlayerIds: [p.id]
          }
        );
      }
      continue;
    }

    // Long-term incremental CA growth (never snaps upward +23 CA! Monthly <=2, Season <=7)
    if (p.ca < p.pa && p.age <= 27) {
      const maxMonthGain = p.age <= 20 ? 2 : 1;
      const maxSeasonGain = p.age <= 19 ? 7 : p.age <= 22 ? 5 : 2;
      const mGain = p.caMonthlyGain ?? 0;
      const sGain = p.caSeasonGain ?? 0;
      if (mGain < maxMonthGain && sGain < maxSeasonGain) {
        const ageCurve = p.age <= 19 ? 1.45 : p.age <= 22 ? 1.15 : 0.65;
        const matchExp =
          p.seasonStats.appearances >= 5
            ? 1.2 + clamp((p.seasonStats.ratingSum / Math.max(1, p.seasonStats.ratingCount) - 6.5) * 0.4, 0, 0.5)
            : p.age <= 19
              ? 0.9
              : 0.48;
        const mentorMult = p.mentoredByPlayerId ? 1.25 : 1.0;
        const dailyXp =
          2.2 *
          ageCurve *
          (0.75 + club.facilities.trainingLevel * 0.12) *
          bonuses.trainingBonus *
          matchExp *
          mentorMult *
          (intensity === 'intense' ? 1.15 : intensity === 'light' ? 0.78 : 1.0);
        const attrs = focusAttrMap[focus];
        const trainableAttrs = attrs.filter((k) => p.attributes[k] < 20);
        if (trainableAttrs.length === 0) continue;
        const chosenAttr = trainableAttrs[randInt(0, trainableAttrs.length - 1)];
        p.attrProgress ??= {};
        const nextProg = (p.attrProgress[chosenAttr] ?? 0) + dailyXp;
        if (nextProg >= 100) {
          p.attrProgress[chosenAttr] = nextProg - 100;
          const prevWeightedCA = calculateCA(p.position, p.attributes);
          p.attributes[chosenAttr] += 1;
          p.attrDeltas ??= {};
          p.attrDeltas[chosenAttr] = (p.attrDeltas[chosenAttr] ?? 0) + 1;
          const newWeightedCA = calculateCA(p.position, p.attributes);
          // CA derives strictly from real weighted attribute growth (no free even-count bonus!)
          if (p.ca < p.pa && newWeightedCA > prevWeightedCA) {
            const caStep = Math.max(1, newWeightedCA - prevWeightedCA);
            const appliedStep = Math.min(caStep, 1, p.pa - p.ca);
            const prevFormula = Math.max(
              1,
              calculateMarketValue(
                p.ca,
                p.pa,
                p.age,
                p.seasonStats,
                p.position,
                Math.max(0, p.contractEndSeason - state.season)
              )
            );
            p.ca = Math.min(p.pa, p.ca + appliedStep);
            p.caDelta = (p.caDelta ?? 0) + appliedStep;
            p.caMonthlyGain = mGain + appliedStep;
            p.caSeasonGain = sGain + appliedStep;
            const nextFormula = calculateMarketValue(
              p.ca,
              p.pa,
              p.age,
              p.seasonStats,
              p.position,
              Math.max(0, p.contractEndSeason - state.season)
            );
            // Relative ratio preserves anchored real Transfermarkt marketValue (never crashes on +1 CA!)
            const growthRatio = Math.max(1.0, nextFormula / prevFormula);
            p.marketValue = Math.min(
              205_000_000,
              Math.round((p.marketValue * growthRatio) / 50_000) * 50_000
            );
          }
        } else {
          p.attrProgress[chosenAttr] = nextProg;
        }
      }
    }

    // New Position Learning Progression
    if (p.trainingTargetRole) {
      const target = p.trainingTargetRole;
      const roleMap = getPlayerRoleMap(p);
      const curProf = roleMap[target] ?? 35;
      if (curProf < 100) {
        const rate = getNewPositionTrainingDailyRate(
          p,
          target,
          bonuses.positionTrainingBonus,
          club.facilities.trainingLevel
        );
        const nextProf = clamp(Math.round((curProf + rate) * 10) / 10, 0, 100);
        p.roleProficiency = { ...roleMap, [target]: Math.round(nextProf) };
        p.positionTrainingProgress = Math.round(nextProf);
        if (nextProf >= 88) {
          if (target === 'CB' || target === 'LB' || target === 'RB' || target === 'LWB' || target === 'RWB') {
            if (p.position !== 'DEF') p.secondaryPosition = 'DEF';
          } else if (target === 'DM' || target === 'CM' || target === 'CAM' || target === 'LM' || target === 'RM') {
            if (p.position !== 'MID') p.secondaryPosition = 'MID';
          } else if (target !== 'GK' && p.position !== 'FWD') {
            p.secondaryPosition = 'FWD';
          }
          p.trainingTargetRole = undefined;
          if (isUser) {
            addNews(
              state,
              t(
                `位置改造完成：${p.name} 已熟练胜任 ${target}！`,
                `Retraining Complete: ${displayPlayerName(p)} Is Now Natural at ${target}!`
              ),
              t(
                `${p.name} 经过教练团队系统性战术站位改造，已掌握 ${target} 位置角色跑位，场上发挥将不再受位置生疏惩罚！`,
                `${displayPlayerName(p)} has mastered tactical positioning at ${target} and will no longer take an unfamiliarity penalty in that role.`
              ),
              'manager',
              { senderName: t('一线队教练组', 'First-Team Coaching Staff'), senderRole: t('战术发展汇报', 'Player Development'), relatedPlayerIds: [p.id] }
            );
          }
        }
      } else {
        p.trainingTargetRole = undefined;
      }
    }

    // Dynamic PA Breakthrough for excelling young stars (age <= 21)
    if (
      isUser &&
      p.age <= 21 &&
      p.pa < 196 &&
      p.seasonStats.appearances >= 10 &&
      p.seasonStats.ratingCount > 0 &&
      p.seasonStats.ratingSum / p.seasonStats.ratingCount >= 7.15 &&
      rng() < 0.004
    ) {
      const boost = randInt(3, 6);
      p.pa = clamp(p.pa + boost, p.ca, 200);
      addNews(
        state,
        t(
          `潜力突破！${p.name} 展现出世界级巨星潜质`,
          `Potential Breakthrough! ${displayPlayerName(p)} Shows World-Class Ceiling`
        ),
        t(
          `教练组一致认为 ${p.name} 近期的惊艳表现突破了此前球探对其上限的评估，他的成长天花板已显著拔高！`,
          `The coaching staff agrees ${displayPlayerName(p)}'s recent form has smashed prior projections — his long-term ceiling is now noticeably higher!`
        ),
        'youth',
        {
          senderName: t('助理教练与青训主管', 'Assistant & Head of Youth Dev'),
          senderRole: t('球员发展报告', 'Development Report'),
          importance: 'breaking',
          relatedPlayerIds: [p.id]
        }
      );
    }
  }
}

function processWeeklyEvents(state: GameState, playersByClub: Record<string, Player[]>, staffWagesByClub: Record<string, number>) {
  // Finances
  for (const club of Object.values(state.clubs)) {
    const clubPlayers = playersByClub[club.id] ?? [];
    const playerWageBill = clubPlayers.reduce((sum, p) => {
      if (p.loanFromClubId && p.loanWagePct) {
        return sum + Math.round((p.wage * p.loanWagePct) / 100);
      }
      return sum + p.wage;
    }, 0);
    const totalWages =
      playerWageBill +
      (staffWagesByClub[club.id] ?? 0) +
      (club.id === state.userClubId ? state.manager.weeklySalary : 0);

    const league = state.leagues[club.leagueId];
    const tvBase =
      league?.id === 'premier_league'
        ? 2_050_000
        : league?.id === 'la_liga' || league?.id === 'bundesliga'
          ? 1_300_000
          : league?.id === 'serie_a' || league?.id === 'ligue_1'
            ? 1_020_000
            : league?.tier === 1
              ? 460_000
              : 175_000;
    const isParachute =
      league?.tier === 2 && club.pastRankHistory?.[club.pastRankHistory.length - 1]?.tier === 1;
    const broadcastIncome =
      Math.round((tvBase + club.reputation * 5_500 + (isParachute ? 650_000 : 0)) / 1000) * 1000;
    // REQ-H4 audit: unscaled sponsor base let every club accumulate
    // ~€50M/yr regardless of league. Scale by league commercial level.
    const sponsorLeagueMult =
      league?.id === 'premier_league'
        ? 1
        : league?.id === 'la_liga' || league?.id === 'bundesliga'
          ? 0.72
          : league?.id === 'serie_a' || league?.id === 'ligue_1'
            ? 0.6
            : league?.tier === 1
              ? 0.34
              : league?.tier === 2
                ? 0.13
                : 0.28;
    const sponsorBase =
      club.sponsorships && club.sponsorships.length > 0
        ? club.sponsorships.reduce((s, d) => s + d.weeklyIncome, 0)
        : Math.round((club.reputation * 12_000 * sponsorLeagueMult) / 1000) * 1000;
    const sponsorIncome = sponsorBase + broadcastIncome;
    const comRev = computeWeeklyCommercialRevenue(club);
    const totalWeeklyIncome = sponsorIncome + comRev.merchIncome; // gate settled per match (REQ-H3)
    const youthMaint =
      league?.tier === 1
        ? club.facilities.youthLevel * club.facilities.youthLevel * 10_000
        : club.facilities.youthLevel * 18_000;
    const maintenanceCost =
      club.facilities.stadiumLevel * 28_000 +
      club.facilities.trainingLevel * 18_000 +
      youthMaint +
      // REQ-H4: matchday/operations overhead scales with the business,
      // so rich clubs cannot compound cash forever.
      Math.round(totalWeeklyIncome * 0.24) +
      Math.round(club.stadiumCapacity * 1.6);
    club.balance += totalWeeklyIncome - totalWages - maintenanceCost;

    if (club.id === state.userClubId) {
      const passive = state.manager.passiveIncome ?? 0;
      const expenses = state.manager.sacked ? 0 : (state.manager.weeklyExpenses ?? 0);
      const salary = state.manager.sacked ? 0 : state.manager.weeklySalary;
      const netPersonal = salary + passive - expenses;
      state.manager.personalWealth = Math.max(0, state.manager.personalWealth + netPersonal);
      state.manager.totalCareerEarnings += Math.max(0, salary + passive);

      // Record weekly P&L breakdown in finance history
      club.financeHistory.unshift({
        id: uid('fin'),
        date: state.currentDate,
        season: state.season,
        category: 'sponsor',
        description: t(
          `周度营收：转播 ${formatMoney(broadcastIncome)} + 赞助 ${formatMoney(sponsorBase)} + 周边 ${formatMoney(comRev.merchIncome)}（门票按比赛日逐场结算）`,
          `Weekly revenue: TV ${formatMoney(broadcastIncome)} + Sponsors ${formatMoney(sponsorBase)} + Merch ${formatMoney(comRev.merchIncome)} (gate settled per match)`
        ),
        amount: totalWeeklyIncome
      });
      club.financeHistory.unshift({
        id: uid('fin'),
        date: state.currentDate,
        season: state.season,
        category: 'wages',
        description: t(
          `周度支出：薪资 ${formatMoney(totalWages)} + 设施与青训维护 ${formatMoney(maintenanceCost)}`,
          `Weekly costs: Wages ${formatMoney(totalWages)} + Facilities & Academy ${formatMoney(maintenanceCost)}`
        ),
        amount: -(totalWages + maintenanceCost)
      });
      if (club.financeHistory.length > 120) {
        club.financeHistory.length = 400;
      }

      // Replenish operational funds proportionally to league commercial scale & facility level
      if (club.budgetPools && club.balance > 2_000_000) {
        const leagueMult =
          league?.id === 'premier_league'
            ? 1.0
            : league?.id === 'la_liga' || league?.id === 'bundesliga'
              ? 0.8
              : league?.id === 'serie_a' || league?.id === 'ligue_1'
                ? 0.68
                : league?.tier === 1
                  ? 0.42
                  : 0.25;
        club.budgetPools.youthFund += Math.round((15_000 + club.facilities.youthLevel * 10_000) * leagueMult);
        club.budgetPools.scoutingFund += Math.round((12_000 + club.facilities.scoutingLevel * 7_000) * leagueMult);
        club.budgetPools.medicalFund += Math.round((12_000 + club.facilities.trainingLevel * 6_000) * leagueMult);
      }

      // Basic FFP / PSR deficit warning & transfer freeze
      if (club.balance < -20_000_000) {
        club.budgetPools ??= {
          transferSharePct: 75,
          wagePool: club.wageBudget,
          youthFund: 1_000_000,
          medicalFund: 800_000,
          scoutingFund: 900_000
        };
        if (club.budgetPools.ffpWarnedSeason !== state.season) {
          club.budgetPools.ffpWarnedSeason = state.season;
          club.boardConfidence = clamp(club.boardConfidence - 6, 5, 100);
          if (club.balance < -40_000_000) {
            club.transferBudget = 0;
          }
          addNews(
            state,
            t(
              `财务危机预警：${club.shortName} 触及财政赤字红线`,
              `Financial Alert: ${displayClubName(club, true)} Breaches Deficit Limit`
            ),
            t(
              `俱乐部当前账面余额已跌至 ${formatMoney(club.balance)}。${
                club.balance < -40_000_000
                  ? '董事会已紧急冻结剩余转会预算，要求立即通过出售球员与压缩薪资回笼现金。'
                  : '董事会已发出财政公平（PSR/FFP）预警，请尽快控制支出并提升商业收入。'
              }`,
              `Club balance has fallen to ${formatMoney(club.balance)}. ${
                club.balance < -40_000_000
                  ? 'The board has frozen the remaining transfer budget and ordered immediate player sales and wage cuts.'
                  : 'The board issued a PSR/FFP warning. Control spending and boost commercial revenue.'
              }`
            ),
            'finance',
            {
              senderName: t(`${club.shortName} 财务总监`, `${displayClubName(club, true)} Finance Director`),
              senderRole: t('财政公平审查', 'PSR / FFP Review'),
              importance: 'breaking',
              actionTab: 'tactics',
              actionSubTab: 'finance',
              actionLabel: t('前往查看财务收支', 'Open Club Finances')
            }
          );
        }
      }

      // Playing-time satisfaction vs squad-status expectation (FM agreed
      // playing time): weighted start/sub/bench/out involvement share over a
      // rolling window; discontent accumulates only below the status floor,
      // so backups/rotation satisfied with occasional minutes do not complain,
      // while a benched star escalates to a transfer request.
      for (const p of clubPlayers) {
        const event = evaluatePlayingTime(p, state.currentDate);
        if (!event) continue;
        void event.share;
        void event.floorShare;
        if (event.type === 'resolved') {
          addNews(
            state,
            t(
              `更衣室缓和：${displayPlayerName(p, 'zh')} 对近期出场安排表示满意`,
              `Dressing Room Settled: ${displayPlayerName(p)} Content With Playing Time`
            ),
            t(
              `随着出场机会回升（近 ${event.summary.matches} 个比赛日首发 ${event.summary.starts} 次、替补出场 ${event.summary.subApps} 次），${displayPlayerName(p, 'zh')} 已撤回此前的不满，专注于球队比赛。定位「${p.squadStatus}」与实际出场重新对上了，这场风波暂时平息。`,
              `With minutes restored (${event.summary.starts} starts and ${event.summary.subApps} substitute appearances in the last ${event.summary.matches} matchdays), ${displayPlayerName(p)} has withdrawn his complaint. His "${displaySquadStatus(p.squadStatus, 'en')}" role and his actual playing time match again, for now.`
            ),
            'staff',
            {
              senderName: t(`${displayClubName(club, true, 'zh')} 更衣室沟通报告`, `${displayClubName(club, true)} Squad Report`),
              senderRole: t('助理教练', 'Assistant Manager'),
              relatedClubIds: [club.id],
              relatedPlayerIds: [p.id],
              dedupKey: `playing-time-resolved:${p.id}`
            }
          );
          continue;
        }
        if (p.unhappiness && !p.unhappiness.reason) {
          p.unhappiness.reason = t(
            `近 ${event.summary.matches} 个比赛日首发 ${event.summary.starts} 次、替补出场 ${event.summary.subApps} 次、未用替补 ${event.summary.benchUnused} 次、未进名单 ${event.summary.notInSquad} 次，与「${p.squadStatus}」定位不符`,
            `In the last ${event.summary.matches} matchdays: ${event.summary.starts} starts, ${event.summary.subApps} sub apps, ${event.summary.benchUnused} unused, ${event.summary.notInSquad} omitted — short of a ${displaySquadStatus(p.squadStatus, 'en')} role.`
          );
        }
        const isTransferRequest = event.type === 'transfer_request';
        addNews(
          state,
          isTransferRequest
            ? t(
                `转会申请：${displayPlayerName(p, 'zh')} 要求离队寻求出场机会`,
                `Transfer Request: ${displayPlayerName(p)} Asks to Leave for Playing Time`
              )
            : t(
                `经纪人来电：${displayPlayerName(p, 'zh')} 对出场时间表达不满`,
                `Agent Call: ${displayPlayerName(p)} Unhappy With Playing Time`
              ),
          t(
            `${displayPlayerName(p, 'zh')} 的经纪团队致电教练组：球员定位为「${p.squadStatus}」，但近 ${event.summary.matches} 个比赛日只首发 ${event.summary.starts} 次、替补出场 ${event.summary.subApps} 次，还有 ${event.summary.benchUnused} 次坐满替补席、${event.summary.notInSquad} 次没进名单。定位写在合同里，出场却没有跟上，这是矛盾的根源。${
              isTransferRequest
                ? '球员已正式提交转会申请并被挂牌，除非出场安排立即改善，否则希望冬窗/夏窗离队。'
                : event.type === 'escalation'
                  ? '不满正在升级，若出场仍无改善，球员可能提出转会申请。'
                  : '若后续出场仍无明显改善，不满将进一步累积。'
            }`,
            `${displayPlayerName(p)}'s agent called the coaching staff: as a ${displaySquadStatus(p.squadStatus, 'en')}, his last ${event.summary.matches} matchdays brought only ${event.summary.starts} starts and ${event.summary.subApps} substitute appearances, with ${event.summary.benchUnused} unused bench days and ${event.summary.notInSquad} omissions. The role is written into his deal; the minutes have not followed. ${
              isTransferRequest
                ? 'He has submitted a transfer request and been listed; only an immediate change in playing time will keep him.'
                : event.type === 'escalation'
                  ? 'Frustration is escalating and may become a transfer request.'
                  : 'Without improvement, discontent will keep building.'
            }`
          ),
          'staff',
          {
            senderName: t(`${displayPlayerName(p, 'zh')} 经纪团队`, `${displayPlayerName(p)}'s Agent`),
            senderRole: t('出场时间沟通', 'Playing-Time Talks'),
            importance: isTransferRequest ? 'breaking' : 'normal',
            relatedClubIds: [club.id],
            relatedPlayerIds: [p.id],
            paragraphs: (() => {
              const lines: string[] = [];
              const rivals = clubPlayers
                .filter((x) => x.id !== p.id && x.position === p.position && !x.isYouth)
                .sort((a, b) => b.seasonStats.appearances - a.seasonStats.appearances);
              if (rivals[0] && rivals[0].seasonStats.appearances > p.seasonStats.appearances) {
                lines.push(
                  t(
                    `挡在他前面的是 ${rivals[0].name}：同位置本季已出场 ${rivals[0].seasonStats.appearances} 次，而他只有 ${p.seasonStats.appearances} 次。给他机会，意味着要从队友那里匀出场时间。`,
                    `Ahead of him is ${displayPlayerName(rivals[0])}: ${rivals[0].seasonStats.appearances} appearances this season in the same position, against his ${p.seasonStats.appearances}. Giving him minutes means taking them from a teammate.`
                  )
                );
              }
              if (p.contractEndSeason <= state.season + 1) {
                lines.push(
                  t(
                    `他的合同 ${p.contractEndSeason} 年到期，出场问题拖得越久，续约和出售的筹码就越少。`,
                    `His contract runs to ${p.contractEndSeason}; the longer the minutes issue drags on, the less leverage remains for a renewal or a sale.`
                  )
                );
              }
              return lines;
            })(),
            actionTab: 'tactics',
            actionSubTab: 'squad',
            actionLabel: t('查看球员状态与沟通', 'Check Squad & Speak to Player'),
            dedupKey: `playing-time:${p.id}:${event.type}:${event.severity}`
          }
        );
      }

      // v3.0 REQ-C1: weekly P&L is already recorded above with full
      // breakdown; do not double-book a second summary pair here or the
      // ledger stops reconciling with the balance.
    }
  }

  // AI Transfer & Loan Offers for User
  if (state.transferWindowOpen) {
    refreshAgentPitches(state);
  }
  if (state.transferWindowOpen && rng() < 0.35) {
    const userPlayers = (playersByClub[state.userClubId] ?? []).filter((p) => !p.isYouth);
    const transferTargets = userPlayers.filter((p) => p.transferListed || p.ca >= 145);
    if (transferTargets.length > 0) {
      const target = transferTargets[randInt(0, transferTargets.length - 1)];
      const buyers = Object.values(state.clubs).filter(
        (c) =>
          c.id !== state.userClubId &&
          !areArchRivals(state.clubs, c.id, state.userClubId) &&
          c.transferBudget >= target.marketValue * 0.9
      );
      if (buyers.length > 0) {
        const buyer = buyers[randInt(0, buyers.length - 1)];
        const wealth = getBuyerWealthProfile(buyer, target);
        const rawFee = target.marketValue * (0.95 + rng() * 0.28) * wealth.feeMult;
        const maxBudgetCap =
          wealth.tier === 'standard'
            ? Math.max(buyer.transferBudget, target.marketValue * 1.15)
            : Math.max(buyer.transferBudget, buyer.balance > 0 ? Math.round(buyer.balance * 0.45) : 0, target.marketValue * wealth.feeMult);
        const fee = Math.round(Math.min(rawFee, maxBudgetCap) / 50_000) * 50_000;
        const ceiling = Math.round(Math.min(target.marketValue * (target.age <= 22 ? 1.48 : 1.24) * wealth.ceilingMult, maxBudgetCap * 1.12) / 50_000) * 50_000;
        const wealthNoteZh = wealth.tier !== 'standard' ? `（${wealth.labelZh}）` : '';
        const wealthNoteEn = wealth.tier !== 'standard' ? ` (${wealth.labelEn})` : '';
        state.transferOffers.unshift({
          id: uid('offer'),
          kind: 'transfer',
          playerId: target.id,
          fromClubId: buyer.id,
          toClubId: state.userClubId,
          fee,
          maxAcceptableFee: Math.max(fee, ceiling),
          date: state.currentDate,
          status: 'pending',
          isIncomingToUser: true
        });
        addNews(
          state,
          t(
            `收到转会报价：${buyer.name} 求购 ${target.name}${wealthNoteZh}`,
            `Transfer Bid Received: ${displayClubName(buyer)} Bids for ${displayPlayerName(target)}${wealthNoteEn}`
          ),
          t(
            `${buyer.name} 正式报价 ${formatMoney(fee)} 希望引进 ${target.name}（估值 ${formatMoney(target.marketValue)}）。`,
            `${displayClubName(buyer)} submitted a formal ${formatMoney(fee)} offer for ${displayPlayerName(target)} (valued at ${formatMoney(target.marketValue)}).`
          ),
          'transfer',
          {
            senderName: t(`${buyer.shortName} 体育总监`, `${displayClubName(buyer, true)} Sporting Director`),
            senderRole: t('正式转会函', 'Formal Offer'),
            paragraphs: [
              ...(wealth.tier !== 'standard'
                ? [
                    t(
                      `市场背景：${buyer.shortName} 具备${wealth.labelZh}特征，在转会费与薪资上的出手空间明显高于欧洲常规报价，可以尝试继续抬价磋商。`,
                      `Market context: ${displayClubName(buyer, true)} carries a ${wealth.labelEn} spending profile, giving them extra headroom on both fee and wages if you choose to counter.`
                    )
                  ]
                : []),
              t(
                fee >= target.marketValue * 1.15
                  ? `报价高于估值约 ${Math.round((fee / Math.max(1, target.marketValue) - 1) * 100)}%，${buyer.shortName} 是带着诚意来的；拒绝的代价是留住一个${target.transferListed ? '已被挂牌' : '被豪门盯上'}的球员，并承担他心态变化的风险。`
                  : fee <= target.marketValue * 0.95
                    ? `报价低于估值，${buyer.shortName} 更像是在试探我们的底线；这个价格放人，等于承认我们急于出售。`
                    : `报价与估值基本持平，谈判的焦点会落在付款结构和附加条款上，而不是总价本身。`,
                fee >= target.marketValue * 1.15
                  ? `The bid sits about ${Math.round((fee / Math.max(1, target.marketValue) - 1) * 100)}% above valuation — ${displayClubName(buyer, true)} mean business. Rejecting means keeping a ${target.transferListed ? 'listed' : 'coveted'} player and managing his mindset.`
                  : fee <= target.marketValue * 0.95
                    ? `The bid is below valuation; ${displayClubName(buyer, true)} are testing our resolve, and accepting would signal we are keen to sell.`
                    : `The bid matches valuation, so talks will turn on payment structure and add-ons rather than the headline fee.`
              ),
              ...departureContextLines(state, target)
            ],
            relatedClubIds: [buyer.id],
            relatedPlayerIds: [target.id],
            actionTab: 'transfers',
            actionSubTab: 'offers',
            actionLabel: t('前往处理报价', 'Respond to Offer')
          }
        );
      }
    }

    // Outgoing loan offer for loan-listed young players
    const loanTargets = userPlayers.filter((p) => p.loanListed || (p.age <= 21 && p.ca < 130));
    if (loanTargets.length > 0 && rng() < 0.5) {
      const target = loanTargets[randInt(0, loanTargets.length - 1)];
      const borrowers = Object.values(state.clubs).filter(
        (c) =>
          c.id !== state.userClubId &&
          !areArchRivals(state.clubs, c.id, state.userClubId) &&
          c.reputation >= 58 &&
          c.reputation <= 76
      );
      if (borrowers.length > 0) {
        const borrower = borrowers[randInt(0, borrowers.length - 1)];
        state.transferOffers.unshift({
          id: uid('loan'),
          kind: 'loan',
          playerId: target.id,
          fromClubId: borrower.id,
          toClubId: state.userClubId,
          fee: 150_000,
          wagePct: 80,
          date: state.currentDate,
          status: 'pending',
          isIncomingToUser: true
        });
        addNews(
          state,
          t(
            `租借申请：${borrower.name} 希望租借 ${target.name}`,
            `Loan Offer: ${displayClubName(borrower)} Wants ${displayPlayerName(target)}`
          ),
          t(
            `${borrower.name} 愿承担 80% 周薪并保证主力轮换位置，希望租借我方年轻球员 ${target.name} 至赛季末练级。`,
            `${displayClubName(borrower)} is offering 80% wage coverage and regular rotation minutes to loan ${displayPlayerName(target)} until the end of the season.`
          ),
          'loan',
          {
            senderName: t(`${borrower.shortName} 主教练`, `${displayClubName(borrower, true)} Manager`),
            senderRole: t('租借问询', 'Loan Inquiry'),
            paragraphs: departureContextLines(state, target),
            relatedPlayerIds: [target.id],
            actionTab: 'transfers',
            actionSubTab: 'offers',
            actionLabel: t('查看租借申请', 'View Loan Offer')
          }
        );
      }
    }
  }

  generateWeeklyJobOffers(state);
  checkManagerMilestones(state);
}

function processDailyScouting(state: GameState): void {
  processDailyScoutingSystem(state);
}

function checkYouthAcademyMilestones(state: GameState): void {
  const [, month, day] = state.currentDate.split('-').map(Number);
  const userClub = state.clubs[state.userClubId];

  // December 15: Youth Intake Preview
  if (month === 12 && day === 15 && !state.youthTrial.previewPublished) {
    state.youthTrial.previewPublished = true;
    const bonusText =
      userClub.facilities.youthLevel >= 4
        ? t(
            '本届梯队涌现出一批技术与潜力极为突出的“黄金一代”苗子！',
            'This year\'s crop looks like a genuine "golden generation" packed with technical flair and high ceilings!'
          )
        : t(
            '本届青训中场与防线位置有不少值得培养的实用型新人。',
            'There are several promising midfield and defensive prospects worth developing this year.'
          );
    addNews(
      state,
      t(`青训学院年度评估预览出炉`, `Annual Youth Intake Preview Released`),
      t(
        `青训主管对明年3月即将参加试训的 U18 新星进行了初步汇报：${bonusText}`,
        `Your Head of Youth Development filed an early look at next March's U18 trialists: ${bonusText}`
      ),
      'youth',
      {
        senderName: t('青训学院主管', 'Head of Youth Development'),
        senderRole: t('青训营报告', 'Academy Report'),
        paragraphs: [
          t(
            `当前青训学院等级：Lv.${userClub.facilities.youthLevel}。提升青训学院与聘请高水平青训主管可进一步拔高新星潜力上限。`,
            `Current Academy Level: Lv.${userClub.facilities.youthLevel}. Upgrading facilities or hiring a better Head of Youth Dev will raise prospect ceilings.`
          )
        ]
      }
    );
  }

  // March 15: Annual Youth Trial Intake Day!
  if (month === 3 && day === 15 && !state.youthTrial.intakeReady) {
    state.youthTrial.intakeReady = true;
    const bonuses = getClubStaffBonuses(state, userClub.id);
    const positions: Position[] = ['GK', 'DEF', 'DEF', 'MID', 'MID', 'FWD'];
    const candidates: Player[] = positions.map((pos, idx) => {
      const yLvl = userClub.facilities.youthLevel;
      const targetCA = clamp(62 + yLvl * 5 + randInt(0, 12), 60, 108);
      // Realistic pyramid PA distribution: mostly squad/prospect tier, rare generational wonderkid (<5%)
      const roll = rng();
      const baseGap =
        roll < 0.045
          ? randInt(62, 82) + Math.round(yLvl * 1.5) // rare wonderkid
          : roll < 0.25
            ? randInt(40, 56) + Math.round(yLvl * 1.8) // promising prospect
            : randInt(24, 42) + Math.round(yLvl * 1.2); // standard academy grad
      const targetPA = clamp(
        targetCA + baseGap + Math.min(6, Math.round(bonuses.youthPotentialBonus * 0.6)),
        112,
        192
      );
      return createPlayer({
        clubId: userClub.id,
        clubName: userClub.name,
        compName: 'U18试训名单',
        pos,
        targetCA,
        targetPA,
        age: randInt(16, 17),
        nationality: userClub.country,
        squadNumber: 70 + idx,
        isYouth: true,
        season: state.season,
        scouted: true
      });
    });
    state.youthTrial.candidates = candidates;
    addNews(
      state,
      t(
        `🌟 青训试训日开启！6名U18新星等待签约`,
        `🌟 Youth Intake Day! 6 U18 Prospects Await Contracts`
      ),
      t(
        `新一届青训学院试训生已集结完毕，请前往「生涯/职员 → 青训」审阅各位小将的潜力评估并签下心仪新星！`,
        `This year's academy trialists have arrived. Head to Club / Staff → Youth to review their reports and sign your favorites!`
      ),
      'youth',
      {
        senderName: t('青训学院主管', 'Head of Youth Development'),
        senderRole: t('青训试训报告', 'Intake Day Report'),
        importance: 'breaking',
        actionTab: 'tactics',
        actionSubTab: 'youth',
        actionLabel: t('前往青训试训营', 'Open Youth Intake')
      }
    );
  }
}

/**
 * Advances the calendar by 1 day, simulating any matches scheduled on currentDate.
 */
export function advanceDay(state: GameState): void {
  beginRngFromState(state);
  try {
    advanceDayInner(state);
  } finally {
    commitRngToState(state);
  }
}

function advanceDayInner(state: GameState): void {
  if (state.seasonEnded) return;

  // Resolve any overdue interactive domestic cup draws before today's kickoff
  autoResolvePendingDomesticDraws(state);

  // Group players once per day before simulating matches
  const playersByClub: Record<string, Player[]> = {};
  for (const p of Object.values(state.players)) {
    if (p.clubId) (playersByClub[p.clubId] ??= []).push(p);
  }

  const todayFixtures = state.fixtures.filter(
    (f) => f.date === state.currentDate && !f.played
  );
  const clubsPlayedToday = new Set<string>();
  const mgrAttrs = {
    tactical: state.manager.attributes.tactical,
    fitnessCoaching: state.manager.attributes.fitnessCoaching
  };
  // REQ-B4 perf: index played fixtures by pairing once per day instead of
  // scanning the whole fixture list for every AI match's commentary context.
  const playedByPair = new Map<string, typeof state.fixtures>();
  for (const pf of state.fixtures) {
    if (!pf.played) continue;
    const key = [pf.homeClubId, pf.awayClubId].sort().join('|');
    const list = playedByPair.get(key);
    if (list) list.push(pf);
    else playedByPair.set(key, [pf]);
  }
  for (const f of todayFixtures) {
    clubsPlayedToday.add(f.homeClubId);
    clubsPlayedToday.add(f.awayClubId);
    if (f.competitionType === 'league' || f.competitionType === 'ucl' || f.competitionType === 'uel' || f.competitionType === 'uecl') {
      const compScope = f.competitionType === 'league' ? 'league' : 'europe';
      enforceCompetitionLineup(state, f.homeClubId, compScope, playersByClub[f.homeClubId]);
      enforceCompetitionLineup(state, f.awayClubId, compScope, playersByClub[f.awayClubId]);
    }
    const pairKey = [f.homeClubId, f.awayClubId].sort().join('|');
    const result = fastSimulateAIMatch(f, state.clubs, state.players, state.userClubId, mgrAttrs, playedByPair.get(pairKey) ?? []);
    applyMatchResult(state, f, result);
  }

  if (clubsPlayedToday.size > 0) {
    for (const cid of clubsPlayedToday) {
      for (const p of playersByClub[cid] ?? []) {
        if (p.suspendedMatches > 0) {
          p.suspendedMatches = Math.max(0, p.suspendedMatches - 1);
        }
      }
    }
  }

  maybeProgressDomesticCupsOnDate(state);
  maybeProgressEuropeanDraws(state);

  // Auto-run daily training silently if autoTraining enabled & not manually trained today (Req #6)
  if (state.dailyTraining.autoTraining !== false && !state.dailyTraining.todayCompleted) {
    const uClub = state.clubs[state.userClubId];
    runDailyTrainingAction(
      state,
      uClub?.trainingFocus ?? state.dailyTraining.focus,
      uClub?.trainingIntensity ?? state.dailyTraining.intensity
    );
  }

  // Group staff once per day
  const staffByClub: Record<string, typeof state.staff[string][]> = {};
  const staffWagesByClub: Record<string, number> = {};
  for (const s of Object.values(state.staff)) {
    if (s.clubId) {
      staffWagesByClub[s.clubId] = (staffWagesByClub[s.clubId] ?? 0) + s.wage;
      (staffByClub[s.clubId] ??= []).push(s);
    }
  }

  for (const club of Object.values(state.clubs)) {
    const clubPlayers = playersByClub[club.id] ?? [];
    const bonuses = getClubStaffBonuses(state, club.id, staffByClub[club.id] ?? []);
    applyDailyClubTrainingAndGrowth(state, club, clubPlayers, bonuses);

    if (club.id !== state.userClubId) {
      const needsRefresh = club.tactics.lineup.some((pid) => {
        const pl = state.players[pid];
        return !pl || pl.injuryDays > 0 || pl.suspendedMatches > 0 || pl.fitness < 74;
      });
      if (needsRefresh) {
        const picked = autoPickLineup(club.tactics.formation, clubPlayers);
        club.tactics.lineup = picked.lineup;
        club.tactics.bench = picked.bench;
        club.tactics.captainId = picked.captainId;
      }
    }
  }

  processDailyScouting(state);
  checkYouthAcademyMilestones(state);

  // Every Saturday during season: run country-matched Youth Elite League matchdays!
  const [, u18Month] = state.currentDate.split('-').map(Number);
  if (getWeekdayIndex(state.currentDate) === 6 && (u18Month >= 8 || u18Month <= 5)) {
    simulateYouthLeagueRound(state, playersByClub);
  }

  // Move to next day
  state.currentDate = addDays(state.currentDate, 1);
  state.dailyTraining.todayCompleted = false;
  // REQ-B3: delayed dressing-room / terrace echoes from the ledger
  // (captain sale, youth promotion) land within a week of the event.
  processLedgerEchoes(state);
  if (state.deadlineDay && state.deadlineDay.date !== state.currentDate) {
    state.deadlineDay = null;
  }

  const wasOpen = state.transferWindowOpen;
  state.transferWindowOpen = isTransferWindowOpenOnDate(state.currentDate);
  if (!wasOpen && state.transferWindowOpen) {
    addNews(
      state,
      t(`转会窗口正式开启！`, `Transfer Window Is Now Open!`),
      t(
        `各国联赛转会窗现已开放。${(() => {
          const uc = state.clubs[state.userClubId];
          const expiring = Object.values(state.players).filter(
            (x) => x.clubId === state.userClubId && !x.isYouth && x.contractEndSeason <= state.season + 1
          ).length;
          const injured = Object.values(state.players).filter(
            (x) => x.clubId === state.userClubId && !x.isYouth && x.injuryDays > 0
          ).length;
          return `我队可用转会预算 ${formatMoney(uc?.transferBudget ?? 0)}${expiring > 0 ? `，队内有 ${expiring} 名球员合同进入最后两年，续约与出售的决策要在这个窗口里排好顺序` : ''}${injured > 0 ? `；另有 ${injured} 名一线队球员在养伤，补强优先级需要结合复出时间判断` : ''}。`;
        })()}`,
        `The transfer window is open across Europe. ${(() => {
          const uc = state.clubs[state.userClubId];
          const expiring = Object.values(state.players).filter(
            (x) => x.clubId === state.userClubId && !x.isYouth && x.contractEndSeason <= state.season + 1
          ).length;
          const injured = Object.values(state.players).filter(
            (x) => x.clubId === state.userClubId && !x.isYouth && x.injuryDays > 0
          ).length;
          return `Our transfer budget is ${formatMoney(uc?.transferBudget ?? 0)}${expiring > 0 ? `, with ${expiring} player(s) inside the last two years of their contracts — renewals and sales need sequencing this window` : ''}${injured > 0 ? `; ${injured} senior player(s) are injured, so recruitment priorities hinge on return dates` : ''}.`;
        })()}`
      ),
      'transfer',
      { importance: 'breaking' }
    );
  } else if (wasOpen && !state.transferWindowOpen) {
    addNews(
      state,
      t(`转会窗口已关闭`, `Transfer Window Closed`),
      t(
        `本阶段转会截止日已过，各队大名单尘埃落定。`,
        `The transfer deadline has passed and squads are now locked until the next window.`
      ),
      'transfer',
      // A pure notice: folds into the background digest (newsTier).
      { dedupKey: 'transfer-window-closed', tier: 'background' }
    );
  }

  // Advance multi-day pending transfers & loans
  processPendingTransferDeals(state);

  const [, monthNow, dayNow] = state.currentDate.split('-').map(Number);

  // Pre-Winter Window Budget Recalibration (Jan 1) & Mid-Season Mandatory Board Meeting (Jan 5)
  if (monthNow === 1 && dayNow === 1) {
    recalibrateWindowTransferBudgets(state, 'winter');
  }
  if (monthNow === 1 && dayNow === 5) {
    triggerBoardMeeting(state, 'mid_season');
  }

  // Trigger Transfer Deadline Day hourly opt-in gameplay on final open day (09-02 Summer / 02-02 Winter)
  if ((monthNow === 9 && dayNow === 2) || (monthNow === 2 && dayNow === 2)) {
    const windowType = monthNow === 9 ? 'summer' : 'winter';
    const windowLabel =
      windowType === 'summer'
        ? t(`${state.season}夏季转会截止日`, `${state.season} Summer Deadline Day`)
        : t(`${state.season + 1}冬季转会截止日`, `${state.season + 1} Winter Deadline Day`);
    state.deadlineDay = {
      date: state.currentDate,
      windowType,
      windowLabel,
      promptPending: true,
      participating: false,
      completed: false,
      currentHour: 9,
      feed: [
        {
          id: uid('ddl'),
          hour: 9,
          kind: 'countdown',
          title: t(
            `09:00 · ${windowLabel}大幕正式开启！`,
            `09:00 · ${windowLabel} Is Underway!`
          ),
          detail: t(
            '转会传真机进入最后 14 小时压哨倒计时（23:00 正式关窗）。您可以选择亲自进入按小时推进的压哨谈判大厅，或跳过今日委托体育总监处理。',
            '14 hours remain until the 23:00 deadline. Join the live hourly Deadline Day hub or delegate the final hours to your Sporting Director.'
          )
        }
      ]
    };
    addNews(
      state,
      t(
        `⏰ 重大日程：今日为${windowLabel}！是否进入按小时推进谈判？`,
        `⏰ Breaking: Today Is ${windowLabel}! Join the Hourly Live Hub?`
      ),
      t(
        `距离 ${windowLabel} 关窗仅剩最后一天！进入截止日大厅后时间将按小时（09:00 → 23:00）精确流转，所有压哨报价与个人合同将在 1 小时内通过热线火速答复！`,
        `The final hours of ${windowLabel} are here! Time advances hour-by-hour (09:00 → 23:00), with clubs and agents responding within the hour.`
      ),
      'deadline',
      {
        importance: 'breaking',
        paragraphs: (() => {
          const uc = state.clubs[state.userClubId];
          const pending = (state.pendingTransfers ?? []).filter(
            (d) => d.stage !== 'completed' && d.stage !== 'collapsed'
          );
          const lines: string[] = [
            t(
              `我队还剩 ${formatMoney(uc?.transferBudget ?? 0)} 转会预算${pending.length > 0 ? `，另有 ${pending.length} 笔谈判尚未落定，截止日正是它们被迫给出答案的时候` : '，目前没有进行中的谈判，今天更适合处理压哨出售或租借补位'}。`,
              `We have ${formatMoney(uc?.transferBudget ?? 0)} of transfer budget left${pending.length > 0 ? ` and ${pending.length} negotiation(s) still unresolved — deadline day forces answers` : ' and no live negotiations, so today suits late sales or loan cover'}.`
            )
          ];
          const thin = (['GK', 'DEF', 'MID', 'FWD'] as Position[]).filter((pos) => {
            const fit = Object.values(state.players).filter(
              (x) => x.clubId === state.userClubId && !x.isYouth && x.position === pos && x.injuryDays === 0
            ).length;
            return fit <= (pos === 'GK' ? 1 : 2);
          });
          if (thin.length > 0) {
            lines.push(
              t(
                `阵容最薄的是${thin.map((pos) => positionLabel(pos)).join('、')}位置；关窗之后再伤人，就只能靠内部挖潜撑到下个窗口。`,
                `Our thinnest area is at ${thin.join('/')} ; once the window shuts, another injury there means internal solutions until the next window.`
              )
            );
          }
          return lines;
        })(),
        actionTab: 'transfers',
        actionLabel: t('前往转会截止日大厅', 'Enter Deadline Day Hub')
      }
    );
  }

  // 1st of every month: Reset monthly CA gain counters, settle monthly transfer installments, run analytics & youth scouting!
  if (dayNow === 1) {
    for (const p of Object.values(state.players)) {
      p.caMonthlyGain = 0;
    }
    for (const ob of state.transferObligations ?? []) {
      if (ob.settled || ob.type !== 'installment' || (ob.remainingMonths ?? 0) <= 0) continue;
      const payAmt = Math.min(
        ob.remainingAmount,
        ob.monthlyAmount ?? Math.round(ob.totalAmount / 12)
      );
      const payer = state.clubs[ob.payerClubId];
      const payee = state.clubs[ob.payeeClubId];
      if (payer) payer.balance -= payAmt;
      if (payee) payee.balance += payAmt;
      ob.remainingAmount = Math.max(0, ob.remainingAmount - payAmt);
      ob.remainingMonths = Math.max(0, (ob.remainingMonths ?? 1) - 1);
      if (ob.remainingMonths === 0 || ob.remainingAmount === 0) ob.settled = true;
      if (ob.payerClubId === state.userClubId || ob.payeeClubId === state.userClubId) {
        const uc = state.clubs[state.userClubId];
        uc.financeHistory.unshift({
          id: uid('fin'),
          date: state.currentDate,
          season: state.season,
          category: 'transfer',
          description: t(
            `转会月度分期结算：${ob.playerName}`,
            `Monthly transfer installment: ${displayPlayerName(state.players[ob.playerId] ?? { name: ob.playerName })}`
          ),
          amount: ob.payerClubId === state.userClubId ? -payAmt : payAmt
        });
      }
    }
    runMonthlyAnalyticsAndValuationUpdate(state);
    runMonthlyYouthIntakeCheck(state);
    if (monthNow === 8 || monthNow === 1) {
      const regNoticeKey = `${state.season}-${monthNow}`;
      state.registrationNoticesSent ??= {};
      if (!state.registrationNoticesSent[regNoticeKey]) {
        state.registrationNoticesSent[regNoticeKey] = true;
        const userClub = state.clubs[state.userClubId];
        addNews(
          state,
          t(
            `一线队注册窗口开放：请确认 ${userClub.shortName} 25人参赛大名单`,
            `Squad Registration Open: Confirm ${displayClubName(userClub, true)}'s 25-Man List`
          ),
          t(
            `${monthNow === 8 ? '夏窗收官前' : '冬窗调整期'}联赛与欧战注册名额核验现已开启（25人上限，U21免注册）。请前往「球队 → 阵容与注册」核对本土/外援与门将名额。`,
            `${monthNow === 8 ? 'End-of-summer' : 'Winter'} league & European registration is now open (25-player cap; U21 exempt). Verify homegrown and goalkeeper quotas under Squad → Registration.`
          ),
          'board',
          {
            importance: 'breaking',
            actionTab: 'tactics',
            actionSubTab: 'squad',
            actionLabel: t('前往一线队注册名单', 'Open Registration')
          }
        );
      }
    }
    if (monthNow >= 9 || monthNow <= 5) {
      evaluateMonthlyAwards(state);
    }
  }

  // Dec 20: Ballon d'Or & FIFA Global Gala!
  if (monthNow === 12 && dayNow === 20) {
    evaluateGlobalAnnualAwards(state);
  }

  // Every Monday: weekly finances, awards (POTW/TOTW), AI coaches, followed news & job offers
  if (getWeekdayIndex(state.currentDate) === 1) {
    processWeeklyEvents(state, playersByClub, staffWagesByClub);
    evaluateWeeklyAwards(state);
    updateAIClubManagers(state);
    generateFollowedAndAmbientNews(state);
  }

  maybeAnnounceCupDrawDay(state);

  // Daily FM27 Inbox ecosystem (T-2 opponent dossiers, rumours, training notes, contract alerts)
  generateDailyFMInboxNews(state);
  generateProactiveStaffDispatches(state);
  processDailyTakeoverEvents(state);
  resolveStadiumExpansions(state);
  processPricingReaction(state);

  // T-3 Derby & Former Player Reunion Narrative
  const plus3Date = addDays(state.currentDate, 3);
  const plus3Match = state.fixtures.find(
    (f) =>
      f.date === plus3Date &&
      !f.played &&
      f.competitionType !== 'friendly' &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );
  if (plus3Match) {
    maybeGeneratePreMatchHumanInterestNews(state, plus3Match);
  }

  // Expire stale Pre-Match / Post-Match press conferences from earlier rounds & keep today's/tomorrow's fresh
  const playedFixtureIds = new Set(state.fixtures.filter((f) => f.played).map((f) => f.id));
  const latestPlayedUserMatchDate = state.fixtures
    .filter(
      (f) =>
        f.played &&
        f.competitionType !== 'friendly' &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    )
    .map((f) => f.date)
    .sort()
    .slice(-1)[0];

  state.pendingPressConferences = (state.pendingPressConferences ?? []).filter((s) => {
    const fx = state.fixtures.find((f) => f.id === s.fixtureId);
    if (s.phase === 'pre_match') {
      return !playedFixtureIds.has(s.fixtureId) && (!fx || fx.date >= state.currentDate);
    }
    // post_match expires after 1 day or once a newer official match has been played
    if (latestPlayedUserMatchDate && fx && fx.date < latestPlayedUserMatchDate) return false;
    return !fx || fx.date >= addDays(state.currentDate, -1);
  });
  for (const n of state.news) {
    if (
      n.category === 'press' &&
      !n.read &&
      ((n.relatedFixtureId && playedFixtureIds.has(n.relatedFixtureId) && n.date < state.currentDate) ||
        n.date < addDays(state.currentDate, -2))
    ) {
      n.read = true;
    }
  }
  const tomorrowDate = addDays(state.currentDate, 1);
  const tomorrowUserMatch = state.fixtures.find(
    (f) =>
      f.date === tomorrowDate &&
      !f.played &&
      f.competitionType !== 'friendly' &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );
  if (
    tomorrowUserMatch &&
    !state.pendingPressConferences.some(
      (s) => s.fixtureId === tomorrowUserMatch.id && s.phase === 'pre_match'
    )
  ) {
    const preSession = createPreMatchPressConference(state, tomorrowUserMatch);
    state.pendingPressConferences.unshift(preSession);
    addNews(
      state,
      t(
        preSession.title,
        preSession.title
      ),
      t(
        `明天的比赛前将举行赛前发布会，共 5 个问题。可以亲自出席，或委托助理教练代为出席。`,
        `The pre-match press conference takes place before tomorrow's match, with five questions. Attend yourself or delegate to your assistant.`
      ),
      'press',
      {
        senderName: t('俱乐部新闻官', 'Club Press Officer'),
        senderRole: t('赛前发布厅通知', 'Pre-Match Presser'),
        relatedFixtureId: tomorrowUserMatch.id,
        importance: 'breaking'
      }
    );
  }

  // Check end of season
  if (state.currentDate >= state.seasonEndDate) {
    state.seasonEnded = true;
    evaluateEndOfSeasonAwards(state);
    const userClub = state.clubs[state.userClubId];
    const userLeague = state.leagues[userClub.leagueId];
    const sorted = userLeague
      ? sortStandings(Object.values(state.standings[userLeague.id] ?? {}))
      : [];
    const rank = sorted.findIndex((r) => r.clubId === userClub.id) + 1;
    addNews(
      state,
      t(
        `${state.season}/${String(state.season + 1).slice(-2)} 赛季正式收官！`,
        `${state.season}/${String(state.season + 1).slice(-2)} Season Concluded!`
      ),
      t(
        `本赛季全部赛程圆满结束！${userClub.name} 最终排名 ${userLeague?.name ?? '联赛'} 第 ${rank || '-'} 名。请出席赛季末董事会评估会议并「开启新赛季」，完成奖金结算、升降级与跨赛季档案归档！`,
        `The campaign is over! ${displayClubName(userClub)} finished #${rank || '-'} in ${displayLeague(userLeague ?? '联赛', getLanguage())}. Attend the end-of-season board review and start the new season to settle prize money, promotions, and archives!`
      ),
      'award',
      {
        importance: 'breaking',
        paragraphs: (() => {
          const lines: string[] = [];
          const row = sorted[rank - 1];
          const champion = sorted[0];
          if (row && champion) {
            lines.push(
              t(
                `最终战绩 ${row.won} 胜 ${row.drawn} 平 ${row.lost} 负、${row.points} 分，进 ${row.goalsFor} 球失 ${row.goalsAgainst} 球${rank > 1 ? `，距冠军 ${state.clubs[champion.clubId]?.shortName ?? ''} ${champion.points - row.points} 分` : '，以冠军身份结束赛季'}。这个名次就是董事会评估与下季预算的起点。`,
                `Final record: ${row.won}W ${row.drawn}D ${row.lost}L, ${row.points} points, ${row.goalsFor} scored and ${row.goalsAgainst} conceded${rank > 1 ? `, ${champion.points - row.points} points behind champions ${champion.clubId ? displayClubName(state.clubs[champion.clubId], true) : ''}` : ' — champions'}. This finish is the starting point for the board review and next season's budget.`
              )
            );
          }
          const topScorer = Object.values(state.players)
            .filter((x) => x.clubId === userClub.id && !x.isYouth)
            .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
          if (topScorer && topScorer.seasonStats.goals > 0) {
            lines.push(
              t(
                `队内进球最多的是 ${topScorer.name}（${topScorer.seasonStats.goals} 球）；他的合同 ${topScorer.contractEndSeason} 年到期，留住核心产出是夏窗的第一道题。`,
                `Our top scorer was ${displayPlayerName(topScorer)} with ${topScorer.seasonStats.goals} goals; his contract runs to ${topScorer.contractEndSeason}, so keeping that output is the summer's first question.`
              )
            );
          }
          const expiring = Object.values(state.players).filter(
            (x) => x.clubId === userClub.id && !x.isYouth && x.contractEndSeason <= state.season + 1
          ).length;
          if (expiring > 0) {
            lines.push(
              t(
                `另有 ${expiring} 名一线队球员合同进入最后一年，夏窗的续约与出售顺序将直接决定下季阵容骨架。`,
                `Another ${expiring} senior player(s) enter the final year of their contracts; the order of renewals and sales this summer will shape next season's core.`
              )
            );
          }
          return lines;
        })()
      }
    );
    triggerBoardMeeting(state, 'season_end');
  }
}

export function decideDeadlineDay(
  state: GameState,
  participate: boolean
): { ok: boolean; message: string } {
  const ddl = state.deadlineDay;
  if (!ddl) return { ok: false, message: t('今天并非转会截止日。', 'Today is not Transfer Deadline Day.') };
  ddl.promptPending = false;
  if (!participate) {
    ddl.participating = false;
    ddl.completed = true;
    ddl.feed.unshift({
      id: uid('ddl'),
      hour: ddl.currentHour,
      kind: 'board',
      title: t('已跳过压哨谈判大厅', 'Skipped Deadline Day Live Hub'),
      detail: t(
        '您选择将截止日收尾事务委托体育总监跟进，日历恢复正常按天推进。',
        'You delegated deadline-day business to your Sporting Director. Calendar advances normally.'
      )
    });
    return {
      ok: true,
      message: t('已跳过转会截止日按小时流转，恢复正常日程。', 'Skipped hourly Deadline Day flow; normal schedule resumed.')
    };
  }

  ddl.participating = true;
  ddl.completed = false;
  ddl.currentHour = 9;
  const candidates = Object.values(state.players)
    .filter(
      (p) =>
        p.clubId &&
        p.clubId !== state.userClubId &&
        !p.isYouth &&
        (p.transferListed || p.loanListed || p.ca >= 145) &&
        p.age <= 29
    )
    .sort((a, b) => b.ca - a.ca)
    .slice(0, 6);
  if (candidates.length > 0) {
    const pick = candidates[randInt(0, candidates.length - 1)];
    const pc = pick.clubId ? state.clubs[pick.clubId] : null;
    ddl.feed.unshift({
      id: uid('ddl'),
      hour: 9,
      kind: 'agent_pitch',
      title: t(
        `09:00 压哨推荐 · ${pick.name} 已被列入压哨可谈名单`,
        `09:00 Agent Pitch · ${displayPlayerName(pick)} Is Available Late`
      ),
      detail: t(
        `来自 ${pc?.shortName ?? ''} 的 ${pick.age}岁 ${pick.position}（参考身价 ${formatMoney(pick.marketValue)}）可在最后几小时加急 1 小时完成俱乐部+个人协议！`,
        `${pick.age}yo ${pick.position} at ${pc ? displayClubName(pc, true) : ''} (est. ${formatMoney(pick.marketValue)}) can be fast-tracked in 1 hour today!`
      ),
      playerId: pick.id,
      clubId: pc?.id
    });
  }
  return {
    ok: true,
    message: t(
      `已正式加入${ddl.windowLabel}！时间进入 09:00 按小时推送模式。`,
      `Joined ${ddl.windowLabel}! Clock is now ticking hourly from 09:00.`
    )
  };
}

export function advanceDeadlineHour(state: GameState): {
  ok: boolean;
  finished: boolean;
  currentHour: number;
  message: string;
} {
  const ddl = state.deadlineDay;
  if (!ddl || !ddl.participating || ddl.completed) {
    return {
      ok: false,
      finished: Boolean(ddl?.completed),
      currentHour: ddl?.currentHour ?? 23,
      message: t('当前未处于截止日按小时谈判阶段。', 'Not currently in hourly Deadline Day mode.')
    };
  }

  ddl.currentHour = Math.min(23, ddl.currentHour + 1);
  const h = ddl.currentHour;
  const hStr = `${String(h).padStart(2, '0')}:00`;
  const userClub = state.clubs[state.userClubId];

  // Process any pending deals scheduled for <= currentHour
  processPendingTransferDeals(state, h);

  // Live hourly Deadline Day drama
  const otherClubs = Object.values(state.clubs).filter((c) => c.id !== userClub.id);
  const activePool = Object.values(state.players).filter(
    (p) =>
      p.clubId &&
      p.clubId !== userClub.id &&
      !p.isYouth &&
      !p.loanFromClubId &&
      p.age <= 30 &&
      p.ca >= 132 &&
      !hasPlayerMovedThisWindow(state, p.id) &&
      getSeasonTransferCount(state, p.id) < 2
  );

  // 1) Rival confirmed buzzer transfer (~45% chance per hour)
  if (otherClubs.length >= 2 && activePool.length > 0 && rng() < 0.45) {
    const buyer = otherClubs[randInt(0, Math.min(40, otherClubs.length - 1))];
    const target = activePool[randInt(0, activePool.length - 1)];
    const sellerSquadCount = target.clubId
      ? Object.values(state.players).filter((p) => p.clubId === target.clubId && !p.isYouth).length
      : 0;
    if (
      target.clubId &&
      target.clubId !== buyer.id &&
      sellerSquadCount > 17 &&
      !areArchRivals(state.clubs, buyer.id, target.clubId) &&
      buyer.transferBudget >= target.marketValue * 0.85 &&
      buyer.balance >= target.marketValue * 0.85
    ) {
      const seller = state.clubs[target.clubId];
      const fee = Math.round((target.marketValue * (0.95 + rng() * 0.2)) / 50_000) * 50_000;
      const winLabel = getTransferWindowLabel(state.currentDate, state.season);
      if (seller) {
        seller.balance += fee;
        const sellShare = clamp((seller.budgetPools?.transferSharePct ?? 75) / 100, 0.4, 0.9);
        seller.transferBudget += Math.round(fee * sellShare);
        seller.tactics.lineup = seller.tactics.lineup.map((id) => (id === target.id ? '' : id));
        seller.tactics.bench = seller.tactics.bench.filter((id) => id !== target.id);
        (seller.transferLog ??= []).unshift({
          id: uid('tr'),
          season: state.season,
          windowLabel: winLabel,
          kind: 'out',
          playerName: target.name,
          playerId: target.id,
          age: target.age,
          posLabel: target.position,
          nationality: target.nationality,
          otherClubName: buyer.shortName,
          feeText: formatMoney(fee),
          feeAmount: fee
        });
      }
      buyer.balance -= fee;
      buyer.transferBudget = Math.max(0, buyer.transferBudget - fee);
      (buyer.transferLog ??= []).unshift({
        id: uid('tr'),
        season: state.season,
        windowLabel: winLabel,
        kind: 'in',
        playerName: target.name,
        playerId: target.id,
        age: target.age,
        posLabel: target.position,
        nationality: target.nationality,
        otherClubName: seller?.shortName ?? '',
        feeText: formatMoney(fee),
        feeAmount: fee
      });
      target.clubId = buyer.id;
      target.transferListed = false;
      target.morale = 88;
      state.globalTransfers ??= [];
      state.globalTransfers.unshift({
        id: uid('gtr'),
        date: state.currentDate,
        season: state.season,
        windowLabel: winLabel,
        playerId: target.id,
        playerName: target.name,
        age: target.age,
        posLabel: target.position,
        ca: target.ca,
        fromClubId: seller?.id ?? 'free',
        fromClubName: seller?.name ?? '',
        toClubId: buyer.id,
        toClubName: buyer.name,
        leagueId: buyer.leagueId,
        leagueName: state.leagues[buyer.leagueId]?.name ?? buyer.country,
        fee,
        kind: 'transfer',
        storyHeadline: t(
          `${hStr} 压哨官宣 · ${buyer.shortName} ${formatMoney(fee)} 签下 ${target.name}`,
          `${hStr} Done Deal · ${displayClubName(buyer, true)} Signs ${displayPlayerName(target)} (${formatMoney(fee)})`
        )
      });
      ddl.feed.unshift({
        id: uid('ddl'),
        hour: h,
        kind: 'deal',
        title: t(
          `${hStr} HWGO压哨官宣 · ${buyer.shortName} ${formatMoney(fee)} 签下 ${target.name}`,
          `${hStr} Here We Go · ${displayClubName(buyer, true)} Signs ${displayPlayerName(target)} for ${formatMoney(fee)}`
        ),
        detail: t(
          `${seller?.name ?? ''} 压哨放人！${buyer.name}赶在关窗前完成注册文件签署。`,
          `${seller ? displayClubName(seller) : ''} sanctioned the late sale! ${displayClubName(buyer)} filed the paperwork before the bell.`
        ),
        playerId: target.id,
        clubId: buyer.id
      });
    }
  }

  // 2) Last-minute panic incoming bid for a user squad player (~25% chance between 13:00-21:00)
  if (h >= 13 && h <= 21 && rng() < 0.25) {
    const userAssets = Object.values(state.players).filter(
      (p) => p.clubId === userClub.id && !p.isYouth && p.ca >= 120
    );
    const buyers = otherClubs.filter(
      (c) =>
        c.transferBudget >= 8_000_000 &&
        !areArchRivals(state.clubs, c.id, userClub.id)
    );
    if (userAssets.length > 0 && buyers.length > 0) {
      const target = userAssets[randInt(0, userAssets.length - 1)];
      const buyer = buyers[randInt(0, buyers.length - 1)];
      const wealth = getBuyerWealthProfile(buyer, target);
      const panicFee = Math.round((target.marketValue * (1.08 + rng() * 0.2) * wealth.feeMult) / 50_000) * 50_000;
      if (buyer.transferBudget >= panicFee * 0.85) {
        state.transferOffers.unshift({
          id: uid('offer'),
          kind: 'transfer',
          playerId: target.id,
          fromClubId: buyer.id,
          toClubId: userClub.id,
          fee: panicFee,
          addOnFee: 0,
          sellOnPct: 0,
          round: 1,
          maxAcceptableFee: Math.round((panicFee * 1.25 * Math.min(1.18, wealth.ceilingMult)) / 50_000) * 50_000,
          date: state.currentDate,
          status: 'pending',
          isIncomingToUser: true,
          lastMessage: t(
            `截止日压哨急购！${buyer.name} 紧急报价 ${formatMoney(panicFee)} 求购 ${target.name}。`,
            `Deadline-day panic bid! ${displayClubName(buyer)} submitted an urgent ${formatMoney(panicFee)} offer for ${displayPlayerName(target)}.`
          )
        });
        ddl.feed.unshift({
          id: uid('ddl'),
          hour: h,
          kind: 'bid',
          title: t(
            `${hStr} 紧急求购传真 · ${buyer.shortName} 报价 ${target.name}`,
            `${hStr} Urgent Bid · ${displayClubName(buyer, true)} Approaches ${displayPlayerName(target)}`
          ),
          detail: t(
            `对方开出 ${formatMoney(panicFee)} 压哨抢购！您可前往「转会报价」接受、拒绝或还价磋商。`,
            `${formatMoney(panicFee)} on the table! Open Transfer Offers to accept, reject, or counter.`
          ),
          playerId: target.id,
          clubId: buyer.id
        });
      }
    }
  } else if (activePool.length > 0 && h < 23 && rng() < 0.55) {
    const p = activePool[randInt(0, activePool.length - 1)];
    const pc = p.clubId ? state.clubs[p.clubId] : null;
    const isPitch = rng() < 0.45;
    ddl.feed.unshift({
      id: uid('ddl'),
      hour: h,
      kind: isPitch ? 'agent_pitch' : 'rumour',
      title: isPitch
        ? t(
            `${hStr} 经纪人压哨推荐 · ${p.name} 愿短时间妥协条件`,
            `${hStr} Agent Pitch · ${displayPlayerName(p)} Open to Fast Terms`
          )
        : t(
            `${hStr} 传真室流言 · 多家俱乐部正争分夺秒接触 ${p.name}`,
            `${hStr} Rumour Mill · Clubs Racing to Sign ${displayPlayerName(p)}`
          ),
      detail: t(
        `${p.age}岁 ${p.position}（${pc?.shortName ?? ''} · 估值 ${formatMoney(p.marketValue)}）当前处于窗口末段开放状态，如需压哨引援可立即发函！`,
        `${p.age}yo ${p.position} (${pc ? displayClubName(pc, true) : ''} · est. ${formatMoney(p.marketValue)}) is open to a late move!`
      ),
      playerId: p.id,
      clubId: pc?.id
    });
  }

  // 3) Key Countdown warnings
  if (h === 18) {
    ddl.feed.unshift({
      id: uid('ddl'),
      hour: 18,
      kind: 'countdown',
      title: t('18:00 · 距离转会窗口关闭仅剩最后 5 小时！', '18:00 · Only 5 Hours Left Until the Window Slams Shut!'),
      detail: t(
        '各大豪门体育总监已进入最终加速签约阶段，压哨转会费与租借费用波动加剧。',
        'Top clubs are rushing final paperwork as late fees and loan terms heat up.'
      )
    });
  } else if (h === 21) {
    ddl.feed.unshift({
      id: uid('ddl'),
      hour: 21,
      kind: 'countdown',
      title: t('21:00 · 最后 2 小时预警！文件递交期限迫在眉睫', '21:00 · Final 2 Hours! Paperwork Deadlines Approaching'),
      detail: t(
        '所有尚未提交合同条款或处于审批中的转会需加紧推进，防止错过电子注册截止！',
        'Wrap up any pending contract talks or approvals before registration closes.'
      )
    });
  } else if (h === 22) {
    ddl.feed.unshift({
      id: uid('ddl'),
      hour: 22,
      kind: 'countdown',
      title: t('22:00 · 压哨最后 1 小时！！传真机全力运转', '22:00 · Final Hour! Fax Machines Running Red Hot'),
      detail: t(
        '最后 60 分钟，已在体检阶段或紧急提交的谈判将迎来生死时刻！',
        'Last 60 minutes for medicals and late deal sheets!'
      )
    });
  } else if (h >= 23) {
    ddl.participating = false;
    ddl.completed = true;
    // Any deals still stalled in club_review/agent_review expire at 23:00 closing bell
    for (const d of state.pendingTransfers ?? []) {
      if (d.stage === 'club_review' || d.stage === 'club_counter' || d.stage === 'agent_negotiation' || d.stage === 'agent_review' || d.stage === 'agent_counter') {
        d.stage = 'collapsed';
        d.lastMessage = t(
          '转会窗 23:00 正式关闭，交易单遗憾超时未能在压哨前完成注册。',
          'The transfer window shut at 23:00 before the deal could be registered.'
        );
        d.history.unshift(`[23:00] ${d.lastMessage}`);
      }
    }
    ddl.feed.unshift({
      id: uid('ddl'),
      hour: 23,
      kind: 'countdown',
      title: t('23:00 · 铛！转会窗口正式关窗！', '23:00 · Bell Rings! The Transfer Window Is Closed!'),
      detail: t(
        `${ddl.windowLabel}全部交易文件递交结束，所有未完成审批的引援流程自动关闭，日历恢复常规按天推进。`,
        `${ddl.windowLabel} has officially closed. Unfinished deals have expired and the calendar resumes normal daily flow.`
      )
    });
    addNews(
      state,
      t(`🔔 关窗总结：${ddl.windowLabel}正式拉上帷幕！`, `🔔 Window Closed: ${ddl.windowLabel} Wraps Up!`),
      t(
        `23:00 关窗哨声响起！${ddl.windowLabel}累计产出 ${ddl.feed.length} 条转会实时动态，各队阵容正式冻结，接下来聚焦赛场较量！`,
        `The 23:00 deadline has passed with ${ddl.feed.length} live updates. Squads are now locked — back to football!`
      ),
      'deadline',
      { importance: 'breaking' }
    );
  }

  return {
    ok: true,
    finished: ddl.completed,
    currentHour: ddl.currentHour,
    message: ddl.completed
      ? t(`23:00 转会窗正式关闭！`, `23:00 Transfer window officially closed!`)
      : t(`时间推进至 ${hStr}`, `Advanced clock to ${hStr}`)
  };
}

/**
 * FM-style Continue: advances day-by-day up to `maxDays` until hitting a user matchday,
 * pending draw, deadline day opt-in/hourly loop, season end, or important news stop.
 */
export function continueCalendar(state: GameState, maxDays = 7): { daysAdvanced: number; stopReason: string } {
  // REQ-H1: never advance past a decision that is already waiting —
  // Continue stops here so nothing expires unseen.
  // Board meetings never expire and already block advancing in the UI;
  // everything else here (press, offers, loans, jobs, draws) can lapse.
  const waiting = pendingDecisions(state).filter(
    (i) =>
      i.blocking && i.kind !== 'matchday' && i.kind !== 'deadline' && i.kind !== 'board'
  );
  if (waiting.length > 0) return { daysAdvanced: 0, stopReason: 'decision_pending' };
  let days = 0;
  while (days < maxDays && !state.seasonEnded) {
    if (
      state.deadlineDay &&
      (state.deadlineDay.promptPending || (state.deadlineDay.participating && !state.deadlineDay.completed))
    ) {
      return { daysAdvanced: days, stopReason: 'deadline_day' };
    }
    const userMatchToday = state.fixtures.some(
      (f) =>
        f.date === state.currentDate &&
        !f.played &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    );
    if (userMatchToday) {
      return { daysAdvanced: days, stopReason: 'matchday' };
    }
    // v3.0 REQ-H1: remember decision queues so we can stop when a NEW
    // decision appears during the advance (press conference, incoming
    // offer, board meeting, loan decision) instead of skipping past it.
    const decisionSnapshot = new Map(
      pendingDecisions(state).map((i) => [i.kind, i.count])
    );
    advanceDay(state);
    days++;
    const newDecision = pendingDecisions(state).some(
      (i) =>
        i.blocking &&
        i.kind !== 'matchday' &&
        i.count > (decisionSnapshot.get(i.kind) ?? 0)
    );
    if (
      state.deadlineDay &&
      (state.deadlineDay.promptPending || (state.deadlineDay.participating && !state.deadlineDay.completed))
    ) {
      return { daysAdvanced: days, stopReason: 'deadline_day' };
    }
    const newMatchToday = state.fixtures.some(
      (f) =>
        f.date === state.currentDate &&
        !f.played &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    );
    if (newMatchToday) {
      return { daysAdvanced: days, stopReason: 'matchday' };
    }
    if (newDecision) {
      return { daysAdvanced: days, stopReason: 'decision' };
    }
    const pendingDraw = (['ucl', 'uel', 'uecl'] as const).some(
      (id) =>
        state.european[id].pendingDrawPairs &&
        (state.european[id].pendingDrawPairs!.seededIds.includes(state.userClubId) ||
          state.european[id].pendingDrawPairs!.unseededIds.includes(state.userClubId))
    );
    if (pendingDraw) {
      return { daysAdvanced: days, stopReason: 'draw' };
    }
    if ((state.pendingCeremonies?.length ?? 0) > 0) {
      return { daysAdvanced: days, stopReason: 'ceremony' };
    }
  }
  return { daysAdvanced: days, stopReason: state.seasonEnded ? 'season_end' : 'days_complete' };
}

export function runDailyTrainingAction(
  state: GameState,
  focus: TrainingFocus,
  intensity: TrainingIntensity
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  state.dailyTraining.focus = focus;
  state.dailyTraining.intensity = intensity;
  club.trainingFocus = focus;
  club.trainingIntensity = intensity;

  if (state.dailyTraining.todayCompleted) {
    return {
      ok: true,
      message: t(
        '已调整明日训练计划，今日训练课已完成。',
        'Updated tomorrow\'s training plan. Today\'s session is already complete.'
      )
    };
  }

  state.dailyTraining.todayCompleted = true;
  if (focus === 'tactical') {
    club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 0.65, 0, 100);
    state.dailyTraining.lastSessionNote = t(
      '今日重点演练阵型站位与攻防转换，战术熟练度稳步 +0.65%（需长期磨合积累）。',
      'Drilled shape and transitions today — tactical familiarity +0.65%.'
    );
  } else if (focus === 'cohesion') {
    club.teamCohesion = clamp(club.teamCohesion + 0.75, 0, 100);
    state.dailyTraining.lastSessionNote = t(
      '今日举办了团队战术复盘与团建，球队凝聚力 +0.75%！',
      'Held tactical review and team bonding — squad cohesion +0.75%!'
    );
  } else if (focus === 'recovery') {
    for (const p of Object.values(state.players)) {
      if (p.clubId === club.id && p.injuryDays === 0) {
        p.fitness = clamp(p.fitness + 5, 45, 100);
        p.conditionArrow = rollPlayerConditionArrow(p);
      }
    }
    state.dailyTraining.lastSessionNote = t(
      '今日开展冷疗按摩与恢复训练，全队体能平均恢复 +5%！',
      'Cryotherapy and light recovery session completed — average squad fitness +5%!'
    );
  } else {
    club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 0.25, 0, 100);
    state.dailyTraining.lastSessionNote = t(
      '今日完成专项技战术对抗训练课，球员状态保持良好。',
      'Focused technical and scrimmage session complete — squad looks sharp.'
    );
  }
  grantManagerXP(state, 5);
  return { ok: true, message: state.dailyTraining.lastSessionNote };
}

export function holdPlayerTalk(
  state: GameState,
  playerId: string,
  topic: 'praise' | 'encourage' | 'promise_time'
): { ok: boolean; message: string } {
  const p = state.players[playerId];
  if (!p || p.clubId !== state.userClubId) return { ok: false, message: t('未找到队内球员。', 'Player not found in squad.') };
  const pEn = displayPlayerName(p);
  if (p.talkedOnDay && daysBetween(p.talkedOnDay, state.currentDate) < 14) {
    return {
      ok: false,
      message: t(
        `近期已与 ${p.name} 谈话过，过些天再找他聊更合适。`,
        `You spoke with ${pEn} recently — give it a few days before the next chat.`
      )
    };
  }

  p.talkedOnDay = state.currentDate;
  const manMgmtBonus = state.manager.attributes.manManagement >= 13 ? 3 : 0;
  const ctxZh = talkContext(state, p, 'zh');
  const ctxEn = talkContext(state, p, 'en');
  // REQ-B5: the interaction and its context enter the ledger, so the
  // player page (and later press/fan stories) can quote it back.
  recordWorldEvent(state, {
    type: 'interaction',
    clubIds: [state.userClubId],
    playerIds: [p.id],
    summary: `Manager one-to-one with ${pEn}: ${topic}`,
    importance: 1,
    data: { topic, playerName: p.name, playerNameEn: pEn }
  });

  if (topic === 'praise') {
    p.morale = clamp(p.morale + 7 + manMgmtBonus, 0, 100);
    return {
      ok: true,
      message: t(
        `您当面肯定了 ${p.name} 的表现（${ctxZh.praiseHint}），他非常开心，士气明显提升！`,
        `You praised ${pEn} face to face (${ctxEn.praiseHint}) — he was delighted and his morale lifted!`
      )
    };
  }
  if (topic === 'encourage') {
    p.morale = clamp(p.morale + 5 + manMgmtBonus, 0, 100);
    p.sharpness = clamp(p.sharpness + 4, 0, 100);
    return {
      ok: true,
      message: t(
        `您和 ${p.name} 聊了聊近况（${ctxZh.encourageHint}），他表示会加倍努力回报主教练的信任！`,
        `You checked in with ${pEn} (${ctxEn.encourageHint}) — he vowed to work even harder to repay your faith!`
      )
    };
  }
  const exp = SQUAD_STATUS_EXPECTATIONS[p.squadStatus];
  p.playingTimePromise = {
    targetMinutesLast8: Math.max(15, Math.round(exp.targetShare * 90)),
    expiresDate: addDays(state.currentDate, 45)
  };
  p.morale = clamp(p.morale + 8 + manMgmtBonus, 0, 100);
  // Soothing selection frustration visibly cools the discontent.
  if (p.unhappiness?.kind === 'playing_time') {
    p.playingTimeDiscontent = Math.max(0, (p.playingTimeDiscontent ?? 0) - 25);
    if (p.playingTimeDiscontent < 30) p.unhappiness = undefined;
  }
  return {
    ok: true,
    message: t(
      `您向 ${p.name} 承诺了符合「${p.squadStatus}」定位的出场机会（${ctxZh.promiseHint}），球员干劲十足！`,
      `You promised ${pEn} minutes befitting a ${displaySquadStatus(p.squadStatus, 'en')} (${ctxEn.promiseHint}) — he is fired up!`
    )
  };
}

/**
 * Manager manually adjusts a player's squad status (player page / contract).
 * Downgrades hurt morale and can trigger an agent call (worse if it breaks a
 * contract/negotiation promise or drops him below his ability-derived level);
 * upgrades please the player. News goes through the existing addNews gate.
 */
export function changePlayerSquadStatus(
  state: GameState,
  playerId: string,
  next: SquadStatus
): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const club = state.clubs[state.userClubId];
  if (!p || p.clubId !== state.userClubId) {
    return { ok: false, message: t('未找到队内球员。', 'Player not found in squad.') };
  }
  if (p.squadStatus === next) {
    return {
      ok: false,
      message: t(`${displayPlayerName(p, 'zh')} 当前定位已是「${next}」。`, `${displayPlayerName(p)} is already a ${displaySquadStatus(next, 'en')}.`)
    };
  }
  const squad = Object.values(state.players).filter((x) => x.clubId === club.id);
  // Role changes go through a 1-on-1 talk: downgrades can be refused, and a
  // refusal keeps the current role (morale/agent fallout only).
  const talk = proposeSquadStatusTalk(p, next, { squad });
  if (!talk.accepted) {
    const pEnR = displayPlayerName(p);
    p.morale = clamp(p.morale - (talk.breaksPromise ? 7 : 4), 15, 100);
    addNews(
      state,
      t(`定位谈判破裂：${displayPlayerName(p, 'zh')} 拒绝接受「${next}」定位`,
        `Role Talks Break Down: ${pEnR} Rejects ${displaySquadStatus(next, 'en')} Role`),
      t(
        `教练组与 ${displayPlayerName(p, 'zh')} 就队内定位进行了当面沟通，希望将其由「${p.squadStatus}」调整为「${next}」，但球员明确拒绝${talk.breaksPromise ? '，并指出这违背合同承诺定位' : ''}。经纪人表示球员将用表现捍卫自己的位置，定位维持不变。`,
        `The coaching staff spoke to ${pEnR} about moving from ${displaySquadStatus(p.squadStatus, 'en')} to ${displaySquadStatus(next, 'en')}, but he refused${talk.breaksPromise ? ', pointing to the role agreed in his contract' : ''}. His agent says he will fight for his place; his role is unchanged.`
      ),
      'staff',
      {
        senderName: t(`${displayPlayerName(p, 'zh')} 经纪团队`, `${pEnR}'s Agent`),
        senderRole: t('定位沟通', 'Squad Role Talks'),
        relatedClubIds: [club.id],
        relatedPlayerIds: [p.id],
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: t('查看球员状态与沟通', 'Check Squad & Speak to Player'),
        dedupKey: `squad-status-talk-refused:${p.id}:${next}:${state.currentDate}`
      }
    );
    return {
      ok: false,
      message: t(
        `${displayPlayerName(p, 'zh')} 拒绝了「${next}」定位，谈判破裂，定位维持「${p.squadStatus}」。`,
        `${pEnR} rejected the ${displaySquadStatus(next, 'en')} role — talks broke down, role unchanged.`
      )
    };
  }
  const reaction = applySquadStatusChange(p, next, {
    date: state.currentDate,
    source: 'manual',
    context: 'manual',
    squad
  });
  const pEn = displayPlayerName(p);
  if (reaction.agentReaction === 'agent_call' || reaction.agentReaction === 'concern') {
    if (p.unhappiness?.kind === 'squad_status' && !p.unhappiness.reason) {
      p.unhappiness.reason = t(
        `队内定位由「${reaction.previous}」下调为「${next}」${reaction.breaksPromise ? '，违背合同承诺定位' : ''}`,
        `Squad role cut from ${displaySquadStatus(reaction.previous, 'en')} to ${displaySquadStatus(next, 'en')}${reaction.breaksPromise ? ', breaking the agreed contract role' : ''}.`
      );
    }
    addNews(
      state,
      reaction.agentReaction === 'agent_call'
        ? t(`经纪人来电：${displayPlayerName(p, 'zh')} 对定位下调强烈不满`, `Agent Call: ${pEn} Protests Role Demotion`)
        : t(`更衣室动向：${displayPlayerName(p, 'zh')} 对定位调整感到失望`, `Dressing Room: ${pEn} Disappointed by Role Change`),
      t(
        `${displayPlayerName(p, 'zh')} 的队内定位由「${reaction.previous}」调整为「${next}」。${
          reaction.breaksPromise
            ? '经纪人指出这违背了合同中承诺的定位，要求俱乐部作出解释，否则将寻求离队方案。'
            : reaction.belowDerived
              ? '经纪人认为以球员的能力理应获得更高定位，已致电教练组表达不满。'
              : '球员对此感到失望，士气受到影响，期待用表现重新赢回定位。'
        }`,
        `${pEn}'s squad role has been cut from ${displaySquadStatus(reaction.previous, 'en')} to ${displaySquadStatus(next, 'en')}. ${
          reaction.breaksPromise
            ? 'His agent says this breaks the role agreed in his contract and wants answers, or an exit route.'
            : reaction.belowDerived
              ? 'His agent argues his ability merits a bigger role and has called the coaching staff to protest.'
              : 'He is disappointed and his morale has dipped; he hopes to win his role back on the pitch.'
        }`
      ),
      'staff',
      {
        senderName: t(`${displayPlayerName(p, 'zh')} 经纪团队`, `${pEn}'s Agent`),
        senderRole: t('定位沟通', 'Squad Role Talks'),
        relatedClubIds: [club.id],
        relatedPlayerIds: [p.id],
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: t('查看球员状态与沟通', 'Check Squad & Speak to Player'),
        dedupKey: `squad-status-change:${p.id}:${next}`
      }
    );
    return {
      ok: true,
      message: t(
        `${displayPlayerName(p, 'zh')} 定位已下调为「${next}」，球员${reaction.agentReaction === 'agent_call' ? '及经纪人强烈不满' : '感到失望'}。`,
        `${pEn} demoted to ${displaySquadStatus(next, 'en')} — ${reaction.agentReaction === 'agent_call' ? 'player and agent are furious' : 'he is disappointed'}.`
      )
    };
  }
  addNews(
    state,
    t(`定位提升：${displayPlayerName(p, 'zh')} 成为「${next}」`, `Role Upgrade: ${pEn} Now a ${displaySquadStatus(next, 'en')}`),
    t(
      `教练组将 ${displayPlayerName(p, 'zh')} 的队内定位由「${reaction.previous}」提升为「${next}」，球员非常满意，干劲十足，并期待出场时间与新定位相匹配。`,
      `The coaching staff raised ${pEn}'s squad role from ${displaySquadStatus(reaction.previous, 'en')} to ${displaySquadStatus(next, 'en')}. He is delighted and expects minutes to match.`
    ),
    'staff',
    {
      senderName: t(`${displayClubName(club, true, 'zh')} 更衣室沟通报告`, `${displayClubName(club, true)} Squad Report`),
      senderRole: t('助理教练', 'Assistant Manager'),
      relatedClubIds: [club.id],
      relatedPlayerIds: [p.id],
      dedupKey: `squad-status-change:${p.id}:${next}`
    }
  );
  return {
    ok: true,
    message: t(
      `${displayPlayerName(p, 'zh')} 定位已提升为「${next}」，球员非常满意！`,
      `${pEn} promoted to ${displaySquadStatus(next, 'en')} — delighted!`
    )
  };
}

export function assignMentoringPair(
  state: GameState,
  mentorId: string,
  menteeId: string
): { ok: boolean; message: string } {
  const mentor = state.players[mentorId];
  const mentee = state.players[menteeId];
  if (!mentor || !mentee || mentor.clubId !== state.userClubId || mentee.clubId !== state.userClubId) {
    return { ok: false, message: t('传帮带双方必须同在本队。', 'Both mentor and mentee must be at your club.') };
  }
  if (mentor.age < 26) {
    return { ok: false, message: t('导师球员年龄需在 26 岁以上。', 'Mentors must be at least 26 years old.') };
  }
  mentee.mentoredByPlayerId = mentor.id;
  mentee.morale = clamp(mentee.morale + 5, 0, 100);
  return {
    ok: true,
    message: t(
      `已安排经验丰富的 ${mentor.name} 结对指导小将 ${mentee.name}！`,
      `Paired veteran ${displayPlayerName(mentor)} to mentor youngster ${displayPlayerName(mentee)}!`
    )
  };
}

export function signYouthCandidate(
  state: GameState,
  candidateId: string
): { ok: boolean; message: string } {
  const idx = state.youthTrial.candidates.findIndex((c) => c.id === candidateId);
  if (idx === -1) return { ok: false, message: t('未找到该试训生。', 'Trialist not found.') };
  const cand = state.youthTrial.candidates[idx];
  if (state.youthTrial.signedIds.includes(candidateId)) {
    return { ok: false, message: t('已签下该试训生。', 'Trialist already signed.') };
  }
  const targetTier: 'u21' | 'u18' = cand.age >= 19 ? 'u21' : 'u18';
  if (countClubTierPlayers(state, state.userClubId, targetTier) >= YOUTH_TIER_MAX_PLAYERS) {
    return {
      ok: false,
      message: t(
        `${targetTier.toUpperCase()} 梯队已达 ${YOUTH_TIER_MAX_PLAYERS} 人上限，请先解约或提拔部分梯队球员后再签入新人！`,
        `${targetTier.toUpperCase()} squad is full (${YOUTH_TIER_MAX_PLAYERS} max). Promote or release players first.`
      )
    };
  }

  const userClub = state.clubs[state.userClubId];
  const signingFee = 25_000 + Math.max(0, cand.ca - 60) * 2_000;
  if ((userClub.budgetPools?.youthFund ?? 0) >= signingFee && userClub.budgetPools) {
    userClub.budgetPools.youthFund -= signingFee;
  } else {
    userClub.balance -= signingFee;
  }
  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'youth_ops',
    description: t(`青训试训签约津贴：${cand.name}`, `Youth trial signing bonus: ${displayPlayerName(cand)}`),
    amount: -signingFee
  });

  cand.isYouth = true;
  cand.squadTier = targetTier;
  cand.clubTrained = true;
  cand.homegrownCountry = true;
  cand.clubId = state.userClubId;
  state.players[cand.id] = cand;
  state.youthTrial.signedIds.push(candidateId);

  return {
    ok: true,
    message: t(
      `已与青训新星 ${cand.name} 正式签下青训学院合同（签约津贴 ${formatMoney(signingFee)}，已标记本队青训资格）！`,
      `Signed academy prospect ${displayPlayerName(cand)} (${formatMoney(signingFee)} bonus, club-trained status granted)!`
    )
  };
}

export const YOUTH_SCOUT_REGIONS: {
  id: string;
  label: string;
  nationality: string;
  cost: number;
  desc: string;
  caBonus: number;
  paBonus: number;
}[] = [
  { id: 'domestic', label: '本国校园与梯队枢纽', nationality: '本国', cost: 250_000, desc: '深耕本国校园精英，技术扎实、即战力适应快', caBonus: 5, paBonus: 4 },
  { id: 'south_america', label: '南美桑巴与潘帕斯球探网', nationality: '巴西', cost: 550_000, desc: '南美街球技术魔术师，进攻天赋与上限极高', caBonus: 2, paBonus: 12 },
  { id: 'iberian', label: '伊比利亚传控青训营', nationality: '西班牙', cost: 500_000, desc: '主打大局观视野与小范围一脚出球中场幼苗', caBonus: 4, paBonus: 10 },
  { id: 'west_africa', label: '西非速度与体能选材营', nationality: '尼日利亚', cost: 420_000, desc: '身体爆发力与耐力天赋出众，极佳边锋/中卫胚子', caBonus: 4, paBonus: 8 },
  { id: 'central_europe', label: '北欧 & 巴尔干现代足球营', nationality: '德国', cost: 400_000, desc: '纪律性强、决断力优异，门将与B2B全能中场富矿', caBonus: 5, paBonus: 7 }
];

function simulateYouthLeagueRound(state: GameState, playersByClub: Record<string, Player[]>): void {
  const userClub = state.clubs[state.userClubId];
  const allYouthLeagues = [
    ...(state.youthLeagues && Object.keys(state.youthLeagues).length > 0
      ? Object.values(state.youthLeagues)
      : state.youthLeague
        ? [state.youthLeague]
        : []),
    ...(state.youthLeaguesTier2 ? Object.values(state.youthLeaguesTier2) : [])
  ];

  const sampleP = (l: number) => {
    const L = Math.exp(-l);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rng();
    } while (p > L && k < 5);
    return k - 1;
  };

  for (const yl of allYouthLeagues) {
    const league = yl ? state.leagues[yl.leagueId] : undefined;
    if (!yl || !league || league.clubIds.length < 4) continue;
    const maxRounds = (league.clubIds.length - 1) * 2;
    if (yl.nextRound > maxRounds) continue;

    const clubsPool = [...league.clubIds];
    const offset = yl.nextRound % (clubsPool.length - 1);
    const rot = [clubsPool[0], ...clubsPool.slice(1 + offset), ...clubsPool.slice(1, 1 + offset)];
    const pairs = Math.floor(rot.length / 2);

    for (let i = 0; i < pairs; i++) {
      const homeId = rot[i];
      const awayId = rot[rot.length - 1 - i];
      const hYouth = (playersByClub[homeId] ?? []).filter((p) => getSquadTier(p) !== 'first');
      const aYouth = (playersByClub[awayId] ?? []).filter((p) => getSquadTier(p) !== 'first');

      const hPow =
        hYouth.length > 0
          ? hYouth.reduce((s, p) => s + p.ca, 0) / hYouth.length + (state.clubs[homeId]?.facilities.youthLevel ?? 2) * 3
          : 78;
      const aPow =
        aYouth.length > 0
          ? aYouth.reduce((s, p) => s + p.ca, 0) / aYouth.length + (state.clubs[awayId]?.facilities.youthLevel ?? 2) * 3
          : 78;

      const hExp = clamp(1.25 + (hPow - aPow) * 0.025, 0.4, 2.5);
      const aExp = clamp(1.1 + (aPow - hPow) * 0.025, 0.4, 2.3);
      const hg = sampleP(hExp);
      const ag = sampleP(aExp);
      updateTableRows(yl.standings, homeId, awayId, hg, ag);

      const creditYouth = (list: Player[], goals: number, conceded: number, won: boolean, drew: boolean) => {
        const sortedPool = [...list]
          .filter((p) => p.injuryDays === 0 && p.suspendedMatches === 0)
          .sort((a, b) => b.ca - a.ca);
        // Core top-9 starters + rotating pool so lower-CA U18/U21 players also earn minutes & develop
        let matchSquad: Player[];
        if (sortedPool.length <= 14) {
          matchSquad = sortedPool;
        } else {
          const core = sortedPool.slice(0, 9);
          const rest = sortedPool.slice(9);
          const rotOffset = (yl.nextRound - 1) % rest.length;
          const rotated: Player[] = [];
          for (let r = 0; r < 5 && r < rest.length; r++) {
            rotated.push(rest[(rotOffset + r) % rest.length]);
          }
          matchSquad = [...core, ...rotated];
        }
        if (matchSquad.length === 0) return;

        const starters = matchSquad.slice(0, 11);
        const subs = matchSquad.slice(11);
        const outfieldScorers = matchSquad.filter((p) => p.position !== 'GK');
        const goalCounts = new Map<string, number>();
        const assistCounts = new Map<string, number>();

        for (let g = 0; g < goals; g++) {
          if (outfieldScorers.length === 0) break;
          const weights = outfieldScorers.map((p) =>
            p.position === 'FWD' ? 4.2 : p.position === 'MID' ? 2.1 : 0.45
          );
          const totalW = weights.reduce((s, w) => s + w, 0);
          let roll = rng() * totalW;
          let scorer = outfieldScorers[0];
          for (let i = 0; i < outfieldScorers.length; i++) {
            roll -= weights[i];
            if (roll <= 0) {
              scorer = outfieldScorers[i];
              break;
            }
          }
          goalCounts.set(scorer.id, (goalCounts.get(scorer.id) ?? 0) + 1);

          if (outfieldScorers.length > 1 && rng() < 0.74) {
            const creators = outfieldScorers.filter((p) => p.id !== scorer.id);
            const aWeights = creators.map((p) =>
              p.position === 'MID' ? 3.2 : p.position === 'FWD' ? 2.1 : 1.0
            );
            const totalA = aWeights.reduce((s, w) => s + w, 0);
            let aRoll = rng() * totalA;
            let assister = creators[0];
            for (let i = 0; i < creators.length; i++) {
              aRoll -= aWeights[i];
              if (aRoll <= 0) {
                assister = creators[i];
                break;
              }
            }
            if (assister) {
              assistCounts.set(assister.id, (assistCounts.get(assister.id) ?? 0) + 1);
            }
          }
        }

        matchSquad.forEach((yp, idx) => {
          const isStarter = idx < starters.length;
          const gScored = goalCounts.get(yp.id) ?? 0;
          const aMade = assistCounts.get(yp.id) ?? 0;
          const base = won ? 6.95 : drew ? 6.6 : 6.25;
          const jitter = (rng() - 0.42) * 0.65;
          const rating = Number(clamp(base + jitter + gScored * 0.65 + aMade * 0.4, 5.5, 9.5).toFixed(2));

          yp.seasonStats.appearances += 1;
          yp.seasonStats.minutesPlayed += isStarter ? randInt(75, 90) : randInt(15, 32);
          yp.seasonStats.goals += gScored;
          yp.seasonStats.assists += aMade;
          if (conceded === 0 && (yp.position === 'GK' || yp.position === 'DEF') && isStarter) {
            yp.seasonStats.cleanSheets += 1;
          }
          yp.seasonStats.ratingSum = Number((yp.seasonStats.ratingSum + rating).toFixed(2));
          yp.seasonStats.ratingCount += 1;

          if (yp.careerTotals) {
            yp.careerTotals.appearances += 1;
            yp.careerTotals.goals += gScored;
            yp.careerTotals.assists += aMade;
            if (conceded === 0 && (yp.position === 'GK' || yp.position === 'DEF') && isStarter) {
              yp.careerTotals.cleanSheets += 1;
            }
          }

          // Slow bounded CA growth (+1 step, boosted slightly by great youth match output)
          const growthChance = (won ? 0.14 : 0.07) + gScored * 0.04 + aMade * 0.03;
          if (
            yp.ca < yp.pa &&
            (yp.caMonthlyGain ?? 0) < 2 &&
            (yp.caSeasonGain ?? 0) < 7 &&
            rng() < growthChance
          ) {
            const keys: (keyof Player['attributes'])[] = ['passing', 'dribbling', 'decisions', 'pace', 'stamina'];
            const k = keys[randInt(0, keys.length - 1)];
            yp.attributes[k] = clamp(yp.attributes[k] + 1, 1, 20);
            yp.attrDeltas ??= {};
            yp.attrDeltas[k] = (yp.attrDeltas[k] ?? 0) + 1;
            if (rng() < 0.65 && yp.ca < yp.pa) {
              yp.ca = Math.min(yp.pa, yp.ca + 1);
              yp.caDelta = (yp.caDelta ?? 0) + 1;
              yp.caMonthlyGain = (yp.caMonthlyGain ?? 0) + 1;
              yp.caSeasonGain = (yp.caSeasonGain ?? 0) + 1;
            }
          }
        });
        void subs;
      };
      creditYouth(hYouth, hg, ag, hg > ag, hg === ag);
      creditYouth(aYouth, ag, hg, ag > hg, hg === ag);

      if (homeId === state.userClubId || awayId === state.userClubId) {
        const userYouth = homeId === state.userClubId ? hYouth : aYouth;
        const mvp = [...userYouth].sort((a, b) => b.ca - a.ca)[0];
        yl.recentReports.unshift({
          id: uid('yr'),
          date: state.currentDate,
          homeClubId: homeId,
          awayClubId: awayId,
          homeGoals: hg,
          awayGoals: ag,
          mvpName: mvp ? displayPlayerName(mvp) : t('梯队小将', 'Academy Prospect'),
          summary: t(
            `${state.clubs[homeId].shortName} 梯队 ${hg}-${ag} ${state.clubs[awayId].shortName} 梯队（焦点：${mvp?.name ?? '团队配合'}）`,
            `${displayClubName(state.clubs[homeId], true)} Youth ${hg}-${ag} ${displayClubName(state.clubs[awayId], true)} Youth (Standout: ${mvp ? displayPlayerName(mvp) : 'Team Display'})`
          )
        });
        yl.recentReports = yl.recentReports.slice(0, 12);
      }
    }
    yl.nextRound += 1;
  }

  const userLeagueObj = userClub ? state.leagues[userClub.leagueId] : undefined;
  const userYouthSource =
    userClub && userLeagueObj?.tier === 2
      ? state.youthLeaguesTier2?.[userClub.country] ?? state.youthLeagues?.[userClub.country]
      : userClub
        ? state.youthLeagues?.[userClub.country]
        : undefined;
  if (userYouthSource) {
    state.youthLeague = userYouthSource;
  }
}

function generateMonthlyAcademyBatch(
  state: GameState,
  regionId: string,
  silentNews = false
): Player[] {
  const club = state.clubs[state.userClubId];
  const reg = YOUTH_SCOUT_REGIONS.find((r) => r.id === regionId) ?? YOUTH_SCOUT_REGIONS[0];
  const bonuses = getClubStaffBonuses(state, club.id);
  const nat = regionId === 'domestic' ? club.country : reg.nationality;

  const roleOptions: { pos: Position; role: DetailedRole; foot?: 'L' | 'R' }[] = [
    { pos: 'GK', role: 'GK' },
    { pos: 'DEF', role: 'LB', foot: 'L' },
    { pos: 'DEF', role: 'CB' },
    { pos: 'DEF', role: 'RB' },
    { pos: 'MID', role: 'DM' },
    { pos: 'MID', role: 'CM' },
    { pos: 'FWD', role: 'LW', foot: 'L' },
    { pos: 'FWD', role: 'RW' },
    { pos: 'FWD', role: 'ST' }
  ];

  // Realistic PA scale based on club strength, academy facility, scouting/youth staff dept & manager youthAssessment!
  const repFactor = Math.round((club.reputation - 60) * 0.45);
  const mgrYouthBonus = Math.round(((state.manager.attributes.youthAssessment ?? 10) - 10) * 0.9);
  const basePACeil = clamp(
    114 + club.facilities.youthLevel * 5 + repFactor + bonuses.youthPotentialBonus + mgrYouthBonus + Math.round(reg.paBonus * 0.45),
    114,
    162
  );

  const batch: Player[] = Array.from({ length: 3 }, (_, idx) => {
    const pick = roleOptions[randInt(0, roleOptions.length - 1)];
    const targetCA = clamp(58 + club.facilities.youthLevel * 4 + reg.caBonus + randInt(-5, 6), 54, 98);
    // Rare ~10% club-wide breakout gem, otherwise grounded realistic PA
    const isRareGem = rng() < 0.08 + club.facilities.youthLevel * 0.015;
    const gemBoost = isRareGem ? randInt(10, 18) : 0;
    const minPA = clamp(basePACeil - 22, 102, 145);
    const maxPA = clamp(basePACeil + gemBoost, minPA + 8, 184);
    const targetPA = randInt(minPA, maxPA);

    return createPlayer({
      clubId: null,
      clubName: reg.label,
      compName: `${nat} U17青训选拔营`,
      pos: pick.pos,
      primaryRole: pick.role,
      preferredFoot: pick.foot,
      age: randInt(15, 17),
      targetCA,
      targetPA,
      nationality: nat,
      squadNumber: 80 + idx,
      isYouth: true,
      squadTier: 'u18',
      clubTrained: true,
      homegrownCountry: true,
      season: state.season,
      scouted: true
    });
  });

  state.youthRecruitment ??= { candidates: [], recruitedIds: [] };
  state.youthRecruitment.lastRegion = reg.label;
  state.youthRecruitment.lastRecruitDate = state.currentDate;
  state.youthRecruitment.lastMonthKey = state.currentDate.slice(0, 7);
  state.youthRecruitment.candidates = batch;
  state.youthRecruitment.recruitedIds = [];

  if (!silentNews) {
    const regEnMap: Record<string, string> = {
      domestic: 'Domestic Academy Hub',
      south_america: 'South America Network',
      iberian: 'Iberian Passing Camp',
      west_africa: 'West Africa Athletic Camp',
      central_europe: 'Nordic & Balkan Camp'
    };
    addNews(
      state,
      t(`月度青训选才报告：球探团队发掘 3 名试训小将`, `Monthly Youth Intake: 3 New Trialists Scouted`),
      t(
        `青训团队本月从「${reg.label}」选出 3 名试训学员：${batch
          .map((kid) => `${kid.name}（${kid.age}岁${positionLabel(kid.position)}，${kid.nationality}）`)
          .join('、')}。三人将随梯队试训，考察后决定是否签约。`,
        `The academy staff have picked out 3 trialists from ${regEnMap[reg.id] || reg.label} this month: ${batch
          .map((kid) => `${displayPlayerName(kid, 'en')} (${kid.age}, ${kid.position}, ${kid.nationality})`)
          .join(', ')}. They will train with the academy before a signing decision.`
      ),
      'youth',
      {
        senderName: t('青训主管与球探团队', 'Youth & Scouting Dept.'),
        senderRole: t('月度选材固定汇报', 'Monthly Intake Report'),
        paragraphs: (() => {
          const lines: string[] = [];
          for (const kid of batch) {
            const seniorFit = Object.values(state.players).filter(
              (x) => x.clubId === club.id && !x.isYouth && x.position === kid.position && x.injuryDays === 0
            ).length;
            if (seniorFit <= (kid.position === 'GK' ? 1 : 2)) {
              lines.push(
                t(
                  `其中 ${kid.name} 的${positionLabel(kid.position)}位置正是我们一线队最薄的环节之一；哪怕他离一线队还有距离，这个位置的梯队储备也值得提前押注。`,
                  `${displayPlayerName(kid, 'en')} plays ${kid.position}, one of our thinnest senior areas; even if he is years from the first team, academy cover there is worth backing early.`
                )
              );
              break;
            }
          }
          const oldest = [...batch].sort((a, b) => b.age - a.age)[0];
          if (oldest && oldest.age >= 17) {
            lines.push(
              t(
                `${oldest.name} 已经 ${oldest.age} 岁，试训结论不能拖太久：签或不签，都会影响他下个赛季的去向。`,
                `${displayPlayerName(oldest, 'en')} is already ${oldest.age}; the trial verdict cannot drift, as it shapes where he plays next season.`
              )
            );
          }
          return lines;
        })(),
        actionTab: 'tactics',
        actionSubTab: 'youth',
        actionLabel: t('前往青训选才查看', 'Review Youth Trialists')
      }
    );
  }
  return batch;
}

function runMonthlyYouthIntakeCheck(state: GameState): void {
  const monthKey = state.currentDate.slice(0, 7);
  if (state.youthRecruitment?.lastMonthKey === monthKey) return;
  generateMonthlyAcademyBatch(state, 'domestic', false);
}

export function scoutYouthRegion(
  state: GameState,
  regionId: string
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const reg = YOUTH_SCOUT_REGIONS.find((r) => r.id === regionId) ?? YOUTH_SCOUT_REGIONS[0];
  state.youthRecruitment ??= { candidates: [], recruitedIds: [] };
  const currentMonth = state.currentDate.slice(0, 7);

  if (state.youthRecruitment.lastMonthKey === currentMonth) {
    return {
      ok: false,
      message: t(
        `本月青训球探团队已完成固定选才批次（每月仅限发掘 1 批，请下月1日后再派遣）。`,
        `This month's youth scouting batch is already done (1 batch per month; available again on the 1st).`
      )
    };
  }
  const useYouthFund = (club.budgetPools?.youthFund ?? 0) >= reg.cost;
  if (!useYouthFund && club.balance < reg.cost) {
    return {
      ok: false,
      message: t(
        `青训专项基金与现金流均不足，开展专项青训寻访需要 ${formatMoney(reg.cost)}。`,
        `Insufficient youth fund and cash balance (${formatMoney(reg.cost)} required).`
      )
    };
  }

  const regEnMap: Record<string, string> = {
    domestic: 'Domestic Academy Hub',
    south_america: 'South America Network',
    iberian: 'Iberian Passing Camp',
    west_africa: 'West Africa Athletic Camp',
    central_europe: 'Nordic & Balkan Camp'
  };
  if (useYouthFund && club.budgetPools) {
    club.budgetPools.youthFund -= reg.cost;
  } else {
    club.balance -= reg.cost;
  }
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'youth_ops',
    description: t(`月度青训选才：${reg.label}`, `Monthly youth scouting: ${regEnMap[reg.id] || reg.label}`),
    amount: -reg.cost
  });

  generateMonthlyAcademyBatch(state, regionId, true);
  return {
    ok: true,
    message: t(
      `本月球探团队于「${reg.label}」完成选才（3名候选试训生已入库）！`,
      `Scouted 3 new youth trialists from ${regEnMap[reg.id] || reg.label}!`
    )
  };
}

export function signRecruitedYouth(
  state: GameState,
  candidateId: string
): { ok: boolean; message: string } {
  const rec = state.youthRecruitment;
  if (!rec) return { ok: false, message: t('暂无待签青训试训名单。', 'No pending youth trialists available.') };
  const cand = rec.candidates.find((c) => c.id === candidateId);
  if (!cand) return { ok: false, message: t('未找到该青训候选人。', 'Youth candidate not found.') };
  if (rec.recruitedIds.includes(candidateId)) return { ok: false, message: t('已签下该球员。', 'Already signed this player.') };

  const userClub = state.clubs[state.userClubId];
  const recruitTier: 'u21' | 'u18' = cand.age >= 19 ? 'u21' : 'u18';
  if (countClubTierPlayers(state, userClub.id, recruitTier) >= YOUTH_TIER_MAX_PLAYERS) {
    return {
      ok: false,
      message: t(
        `${recruitTier.toUpperCase()} 梯队人数已满 ${YOUTH_TIER_MAX_PLAYERS} 人上限，请先整理梯队编制后再签入！`,
        `${recruitTier.toUpperCase()} squad is full (${YOUTH_TIER_MAX_PLAYERS} max). Clear space before signing.`
      )
    };
  }
  const recruitFee = 25_000 + Math.max(0, cand.ca - 60) * 2_000;
  if ((userClub.budgetPools?.youthFund ?? 0) >= recruitFee && userClub.budgetPools) {
    userClub.budgetPools.youthFund -= recruitFee;
  } else {
    userClub.balance -= recruitFee;
  }
  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'youth_ops',
    description: t(`月度青训签约津贴：${cand.name}`, `Youth signing bonus: ${displayPlayerName(cand)}`),
    amount: -recruitFee
  });

  cand.isYouth = true;
  cand.squadTier = recruitTier;
  cand.clubTrained = true;
  cand.homegrownCountry = true;
  cand.clubId = userClub.id;
  state.players[cand.id] = cand;
  rec.recruitedIds.push(candidateId);

  const candEn = displayPlayerName(cand);
  addNews(
    state,
    t(
      `青训签约：${cand.age}岁新星 ${cand.name} 加入 ${recruitTier.toUpperCase()} 梯队`,
      `Youth Signing: ${cand.age}yo ${candEn} Joins ${recruitTier.toUpperCase()}`
    ),
    t(
      `${userClub.name} 正式签下来自「${rec.lastRegion ?? '地区选拔营'}」的 ${cand.age}岁小将 ${cand.name}（CA ${cand.ca}，签约津贴 ${formatMoney(recruitFee)}）。`,
      `${displayClubName(userClub)} signed ${cand.age}yo prospect ${candEn} (CA ${cand.ca}, bonus ${formatMoney(recruitFee)}).`
    ),
    'youth',
    { relatedPlayerIds: [cand.id] }
  );
  return {
    ok: true,
    message: t(
      `已将 ${cand.name} 正式签入 ${userClub.shortName} ${cand.squadTier === 'u21' ? 'U21' : 'U18'} 梯队（津贴 ${formatMoney(recruitFee)}）！`,
      `Signed ${candEn} to ${displayClubName(userClub, true)} ${cand.squadTier === 'u21' ? 'U21' : 'U18'} (${formatMoney(recruitFee)} bonus)!`
    )
  };
}

export function startNextSeason(state: GameState): void {
  if (!state.seasonEnded) return;

  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const userTable = userLeague
    ? sortStandings(Object.values(state.standings[userLeague.id] ?? {}))
    : [];
  const userPos = Math.max(1, userTable.findIndex((r) => r.clubId === userClub.id) + 1);
  const userPoints = userTable[userPos - 1]?.points ?? 0;

  const plSorted = sortStandings(Object.values(state.standings['premier_league'] ?? {}));
  if (plSorted[0]?.clubId === userClub.id) {
    state.manager.trophies += 1;
    if (state.manager.clubHistory[0]) state.manager.clubHistory[0].trophies += 1;
    grantManagerXP(state, 300);
  }

  const topScorer = Object.values(state.players).sort(
    (a, b) => b.seasonStats.goals - a.seasonStats.goals
  )[0];

  const userCupCfg = LEAGUE_CONFIGS.find((l) => l.id === userClub.leagueId);
  const domCupFinal = state.fixtures.find(
    (f) => f.competitionId === (userCupCfg?.cupId ?? 'cup_eng') && f.round === (getCupCalendar(userCupCfg?.cupId ?? 'cup_eng', state.season)?.length ?? 6) && f.played
  );
  const domCupWinnerId =
    domCupFinal?.penaltiesWinnerId ??
    ((domCupFinal?.homeGoals ?? 0) > (domCupFinal?.awayGoals ?? 0)
      ? domCupFinal?.homeClubId
      : domCupFinal?.awayClubId);

  // Capture complete full-world Season Archive (14 leagues, scorers, assisters, ratings, cups, awards)
  const archivedLeagueTables: Record<string, StandingsRow[]> = {};
  for (const lg of Object.values(state.leagues)) {
    archivedLeagueTables[lg.id] = sortStandings(Object.values(state.standings[lg.id] ?? {})).map(
      (r) => ({ ...r, form: [...r.form] })
    );
  }
  // REQ-H4 audit: reputation range and mentality distribution were
  // frozen for 5 seasons. Drift both from actual league performance.
  for (const table of Object.values(archivedLeagueTables)) {
    const n = table.length;
    if (n < 8) continue;
    table.forEach((row, idx) => {
      const club = state.clubs[row.clubId];
      if (!club) return;
      const expected = clamp(
        Math.round(n * (1 - (club.reputation - 55) / 55)),
        1,
        n
      );
      const delta = clamp(Math.round((expected - (idx + 1)) * 0.22), -3, 3);
      club.reputation = clamp(club.reputation + delta, 42, 97);
      if (club.id !== state.userClubId && rng() < 0.16) {
        if (idx < 4 && club.tactics.mentality === 'balanced') {
          club.tactics.mentality = 'attacking';
          club.tactics.pressing = 'high';
        } else if (idx >= n - 4 && club.tactics.mentality !== 'defensive') {
          club.tactics.mentality = 'defensive';
          club.tactics.pressing = 'low';
          club.tactics.defensiveLine = 'deep';
        } else if (idx >= 4 && idx < n - 4 && club.tactics.mentality === 'defensive') {
          club.tactics.mentality = 'balanced';
          club.tactics.pressing = 'medium';
          club.tactics.defensiveLine = 'standard';
        }
      }
    });
  }
  const playedSeasonPlayers = Object.values(state.players).filter(
    (p) => !p.isYouth && p.seasonStats.appearances > 0
  );
  const archivedScorers = [...playedSeasonPlayers]
    .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)
    .slice(0, 10)
    .map((p) => {
      const c = state.clubs[p.clubId ?? ''];
      return {
        playerId: p.id,
        playerName: p.name,
        clubShort: c?.shortName ?? '自由球员',
        leagueName: c ? state.leagues[c.leagueId]?.name ?? '未知联赛' : '自由市场',
        goals: p.seasonStats.goals
      };
    });
  const archivedAssisters = [...playedSeasonPlayers]
    .sort((a, b) => b.seasonStats.assists - a.seasonStats.assists)
    .slice(0, 10)
    .map((p) => {
      const c = state.clubs[p.clubId ?? ''];
      return {
        playerId: p.id,
        playerName: p.name,
        clubShort: c?.shortName ?? '自由球员',
        leagueName: c ? state.leagues[c.leagueId]?.name ?? '未知联赛' : '自由市场',
        assists: p.seasonStats.assists
      };
    });
  const archivedTopRated = [...playedSeasonPlayers]
    .filter((p) => p.seasonStats.appearances >= 8 && p.seasonStats.ratingCount > 0)
    .sort(
      (a, b) =>
        b.seasonStats.ratingSum / b.seasonStats.ratingCount -
        a.seasonStats.ratingSum / a.seasonStats.ratingCount
    )
    .slice(0, 10)
    .map((p) => {
      const c = state.clubs[p.clubId ?? ''];
      return {
        playerId: p.id,
        playerName: p.name,
        clubShort: c?.shortName ?? '自由球员',
        leagueName: c ? state.leagues[c.leagueId]?.name ?? '未知联赛' : '自由市场',
        avgRating: Number((p.seasonStats.ratingSum / Math.max(1, p.seasonStats.ratingCount)).toFixed(2))
      };
    });
  const seenCupIds = new Set<string>();
  const archivedCupWinners: { cupName: string; winnerId: string; winnerName: string }[] = [];
  for (const cfg of LEAGUE_CONFIGS) {
    if (seenCupIds.has(cfg.cupId)) continue;
    seenCupIds.add(cfg.cupId);
    const fin = state.fixtures.find(
      (f) => f.competitionId === cfg.cupId && f.round === (getCupCalendar(cfg.cupId, state.season)?.length ?? 6) && f.played
    );
    const wid =
      fin?.penaltiesWinnerId ??
      ((fin?.homeGoals ?? 0) > (fin?.awayGoals ?? 0) ? fin?.homeClubId : fin?.awayClubId) ??
      '';
    archivedCupWinners.push({
      cupName: cfg.cupName,
      winnerId: wid,
      winnerName: state.clubs[wid]?.name ?? '-'
    });
  }
  const seasonAwardsList = (state.awardsHistory ?? [])
    .filter((a) => a.season === state.season)
    .slice(0, 16)
    .map((a) => ({
      awardName: a.awardName,
      winnerName: a.topList[0]?.name ?? '-',
      clubName: a.topList[0]?.clubName ?? '-',
      detail: a.topList[0]?.statSummary ?? a.headline
    }));

  state.history.unshift({
    season: state.season,
    leagueId: userClub.leagueId,
    leagueName: userLeague?.name ?? '欧洲联赛',
    position: userPos,
    points: userPoints,
    championClubName: state.clubs[plSorted[0]?.clubId ?? '']?.name ?? '-',
    uclWinnerName: state.clubs[state.european.ucl.championId ?? '']?.name ?? '-',
    uelWinnerName: state.clubs[state.european.uel.championId ?? '']?.name ?? '-',
    ueclWinnerName: state.clubs[state.european.uecl.championId ?? '']?.name ?? '-',
    domesticCupWinnerName: state.clubs[domCupWinnerId ?? '']?.name ?? '-',
    topScorerName: topScorer?.name ?? '-',
    topScorerGoals: topScorer?.seasonStats.goals ?? 0,
    leagueTables: archivedLeagueTables,
    topScorers: archivedScorers,
    topAssisters: archivedAssisters,
    topRated: archivedTopRated,
    cupWinners: archivedCupWinners,
    awards: seasonAwardsList
  });

  // Distribute league prizes + handle Promotion & Relegation across ALL 7 Countries!
  const newEnglishUCL: string[] = [];
  const newEuroUCL: string[] = [];
  const newEuroUEL: string[] = [];
  const newEuroUECL: string[] = [];

  for (const cfg of LEAGUE_CONFIGS) {
    if (cfg.tier !== 1) continue;
    const t1 = state.leagues[cfg.id];
    const t2Cfg = LEAGUE_CONFIGS.find((l) => l.country === cfg.country && l.tier === 2);
    const t2 = t2Cfg ? state.leagues[t2Cfg.id] : undefined;

    const s1 = sortStandings(Object.values(state.standings[t1.id] ?? {}));
    const s2 = t2 ? sortStandings(Object.values(state.standings[t2.id] ?? {})) : [];

    // Prizes
    s1.forEach((row, idx) => {
      const c = state.clubs[row.clubId];
      if (!c) return;
      (c.pastRankHistory ??= []).push({
        seasonLabel: `${String(state.season).slice(-2)}/${String(state.season + 1).slice(-2)}`,
        rank: idx + 1,
        tier: 1
      });
      if (c.pastRankHistory.length > 12) c.pastRankHistory.shift();
      if (idx === 0) {
        c.trophiesList ??= [];
        const lgGroup = c.trophiesList.find((g) => g.category === 'league');
        const yrLabel = `${state.season}/${String(state.season + 1).slice(-2)}`;
        if (lgGroup) lgGroup.years.unshift(yrLabel);
        else c.trophiesList.unshift({ competitionName: `${t1.name}冠军`, category: 'league', years: [yrLabel] });
      }
      const prize = Math.round((t1.championPrize * Math.max(0.2, 1 - idx * 0.04)) / 100_000) * 100_000;
      c.balance += prize;
      c.transferBudget += Math.round(prize * 0.45);
      if (c.id === state.userClubId) {
        c.financeHistory.unshift({
          id: uid('fin'),
          date: state.currentDate,
          season: state.season,
          category: 'prize',
          description: t(
            `${t1.name} 第${idx + 1}名赛季奖金`,
            `${displayLeague(t1, getLanguage())} #${idx + 1} season prize`
          ),
          amount: prize
        });
      }
    });

    // European qualification from final table
    const uclN = t1.uclSpots ?? 2;
    const uelN = t1.uelSpots ?? 2;
    const ueclN = t1.ueclSpots ?? 1;
    const qUCL = s1.slice(0, uclN).map((r) => r.clubId);
    const qUEL = s1.slice(uclN, uclN + uelN).map((r) => r.clubId);
    const qUECL = s1.slice(uclN + uelN, uclN + uelN + ueclN).map((r) => r.clubId);
    if (cfg.country === '英格兰') newEnglishUCL.push(...qUCL);
    newEuroUCL.push(...qUCL);
    newEuroUEL.push(...qUEL);
    newEuroUECL.push(...qUECL);

    // Promo & Relegation
    if (t2 && t1.relegationSpots > 0) {
      const rel = s1.slice(-t1.relegationSpots).map((r) => r.clubId);
      const pro = s2.slice(0, t2.promotionSpots).map((r) => r.clubId);
      t1.clubIds = t1.clubIds.filter((id) => !rel.includes(id)).concat(pro);
      t2.clubIds = t2.clubIds.filter((id) => !pro.includes(id)).concat(rel);
      for (const id of t1.clubIds) state.clubs[id].leagueId = t1.id;
      for (const id of t2.clubIds) state.clubs[id].leagueId = t2.id;
    }
  }
  void newEnglishUCL;

  const newSeason = state.season + 1;
  state.season = newSeason;
  state.currentDate = `${newSeason}-07-15`;
  state.seasonStartDate = `${newSeason}-07-15`;
  state.seasonEndDate = `${newSeason + 1}-06-05`;
  state.seasonEnded = false;
  state.transferWindowOpen = true;
  state.transferOffers = [];
  state.jobOffers = [];
  state.youthTrial = {
    season: newSeason,
    previewPublished: false,
    intakeReady: false,
    signedIds: [],
    candidates: []
  };
  cleanupExpiredSponsorships(state);

  const nextYouthLeagues: GameState['youthLeagues'] = {};
  const nextYouthLeaguesTier2: GameState['youthLeaguesTier2'] = {};
  for (const cfg of LEAGUE_CONFIGS) {
    const lg = state.leagues[cfg.id];
    if (!lg) continue;
    if (cfg.tier === 1) {
      nextYouthLeagues[cfg.country] = {
        name: `${cfg.country} U18/U21 青年精英联赛`,
        country: cfg.country,
        leagueId: lg.id,
        standings: createInitialStandings(lg.clubIds),
        nextRound: 1,
        recentReports: []
      };
    } else if (cfg.tier === 2) {
      nextYouthLeaguesTier2[cfg.country] = {
        name: `${cfg.country} 乙级梯队发展联赛`,
        country: cfg.country,
        leagueId: lg.id,
        standings: createInitialStandings(lg.clubIds),
        nextRound: 1,
        recentReports: []
      };
    }
  }
  state.youthLeagues = nextYouthLeagues;
  state.youthLeaguesTier2 = nextYouthLeaguesTier2;
  const userCountryNow = state.clubs[state.userClubId]?.country ?? '英格兰';
  const userLeagueNow = state.leagues[state.clubs[state.userClubId].leagueId];
  state.youthLeague =
    (userLeagueNow?.tier === 2
      ? nextYouthLeaguesTier2[userCountryNow]
      : nextYouthLeagues[userCountryNow]) ??
    nextYouthLeagues[userCountryNow] ??
    (userLeagueNow
      ? {
          name: `${userLeagueNow.country} U18/U21 青年精英联赛`,
          country: userCountryNow,
          leagueId: userLeagueNow.id,
          standings: createInitialStandings(userLeagueNow.clubIds),
          nextRound: 1,
          recentReports: []
        }
      : state.youthLeague);
  state.registrationNoticesSent = {};
  state.pendingLoanDecisions ??= [];

  // Queue interactive end-of-season loan buyout decisions OR return loaned players
  for (const p of Object.values(state.players)) {
    if (p.loanOriginalClubId) {
      if (
        p.clubId === state.userClubId &&
        (p.loanBuyOptionFee ?? 0) > 0 &&
        !state.pendingLoanDecisions.some((d) => d.playerId === p.id)
      ) {
        const avgR =
          p.seasonStats.ratingCount > 0
            ? Number((p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2))
            : 6.8;
        state.pendingLoanDecisions.push({
          loanDealId: uid('loandec'),
          playerId: p.id,
          playerName: p.name,
          fromClubId: p.loanOriginalClubId,
          toClubId: state.userClubId,
          buyOptionFee: p.loanBuyOptionFee!,
          currentMarketValue: p.marketValue,
          playerCA: p.ca,
          seasonGoals: p.seasonStats.goals,
          seasonApps: p.seasonStats.appearances,
          avgRating: avgR
        });
      } else {
        p.clubId = p.loanOriginalClubId;
        p.loanOriginalClubId = undefined;
        p.loanFromClubId = undefined;
        p.loanEndSeason = undefined;
        p.loanWagePct = undefined;
        p.loanBuyOptionFee = undefined;
      }
    }

    if (!p.isYouth && p.seasonStats.appearances > 0) {
      const c = p.clubId ? state.clubs[p.clubId] : null;
      const lName = c ? state.leagues[c.leagueId]?.name ?? `${c.country}联赛` : '自由球员';
      const avg =
        p.seasonStats.ratingCount > 0
          ? Number((p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2))
          : 6.5;
      p.careerHistory.push({
        season: newSeason - 1,
        clubName: c?.name ?? '自由身',
        competitionName: lName,
        appearances: p.seasonStats.appearances,
        goals: p.seasonStats.goals,
        assists: p.seasonStats.assists,
        avgRating: avg,
        marketValue: p.marketValue
      });
    }

    p.age += 1;
    p.yellowCards = 0;
    p.suspendedMatches = 0;
    p.injuryWeeks = 0;
    p.injuryDays = 0;
    p.fitness = 96;
    p.sharpness = 80;
    p.seasonStats = {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellows: 0,
      reds: 0,
      ratingSum: 0,
      ratingCount: 0,
      shots: 0,
      shotsOnTarget: 0,
      keyPasses: 0,
      penaltiesScored: 0,
      xgSum: 0,
      tacklesWon: 0,
      minutesPlayed: 0,
      motmCount: 0
    };
    p.periodWeekStats = createEmptyPeriodStats();
    p.periodMonthStats = createEmptyPeriodStats();
    // New season, clean playing-time slate (status & contract promise remain)
    p.playingTimeLog = [];
    p.playingTimeDiscontent = 0;
    p.recentMatchMinutes = [];
    if (p.unhappiness?.kind === 'playing_time') p.unhappiness = undefined;
    p.caMonthlyGain = 0;
    p.caSeasonGain = 0;

    if (p.age >= 31) {
      const oldCA = p.ca;
      const paceDrop = p.age >= 33 ? 1 : rng() < 0.65 ? 1 : 0;
      const stamDrop = p.age >= 33 ? 1 : rng() < 0.6 ? 1 : 0;
      p.attributes.pace = clamp(p.attributes.pace - paceDrop, 3, 20);
      p.attributes.stamina = clamp(p.attributes.stamina - stamDrop, 3, 20);
      p.attrDeltas ??= {};
      if (paceDrop > 0) p.attrDeltas.pace = -paceDrop;
      if (stamDrop > 0) p.attrDeltas.stamina = -stamDrop;
      const caDrop = p.age >= 35 ? randInt(2, 4) : p.age >= 33 ? randInt(1, 2) : paceDrop + stamDrop > 0 ? 1 : 0;
      p.ca = Math.max(60, oldCA - caDrop);
      p.caDelta = p.ca - oldCA;
    } else {
      p.caDelta = 0;
      p.attrDeltas = {};
    }
    const prevMarketVal = p.marketValue;
    const contractYearsLeft = Math.max(0, p.contractEndSeason - newSeason);
    const formulaVal = calculateMarketValue(
      p.ca,
      p.pa,
      p.age,
      p.seasonStats,
      p.position,
      contractYearsLeft
    );
    // Smooth blend preserves real anchored Transfermarkt market values while reflecting age/form/contract
    const ageDecay = p.age >= 31 ? 0.86 : p.age >= 29 ? 0.94 : 1.0;
    p.marketValue = Math.max(
      100_000,
      Math.min(
        205_000_000,
        Math.round(((prevMarketVal * ageDecay) * 0.68 + formulaVal * 0.32) / 50_000) * 50_000
      )
    );
    p.valueDelta = p.marketValue - prevMarketVal;
    p.valueHistory.push({
      label: `${String(newSeason).slice(-2)}/${String(newSeason + 1).slice(-2)}`,
      value: p.marketValue
    });
    if (p.valueHistory.length > 10) p.valueHistory.shift();

    // REQ-H4 audit: mean age climbed 24.0 -> 27.9 in 5 seasons with
    // 952 players aged 35+ (mostly unsigned free agents never leaving).
    const retireP =
      p.age >= 39 ? 1 : p.age >= 37 ? 0.78 : p.age >= 35 ? 0.38 : !p.clubId && p.age >= 33 ? 0.45 : 0;
    if (retireP > 0 && rng() < retireP) {
      delete state.players[p.id];
      continue;
    }
    if (p.contractEndSeason < newSeason) {
      if (p.clubId && p.clubId !== state.userClubId) {
        if (rng() < 0.78) {
          p.contractEndSeason = newSeason + randInt(1, 3);
        } else {
          p.clubId = null;
        }
      } else if (p.clubId === state.userClubId) {
        p.clubId = null;
        addNews(
          state,
          t(`合同到期离队：${p.name}`, `Contract Expired: ${displayPlayerName(p)} Departs`),
          t(`${p.name} 合同到期成为自由球员。`, `${displayPlayerName(p)}'s contract expired and he is now a free agent.`),
          'transfer'
        );
      }
    }
  }

  // Promote aging-out youth players (age >= 22) to first team so U21/U18 rosters stay healthy
  for (const p of Object.values(state.players)) {
    if (p.clubId && (p.isYouth || p.squadTier === 'u21' || p.squadTier === 'u18') && p.age >= 22) {
      p.isYouth = false;
      p.squadTier = 'first';
      if (p.clubId === state.userClubId) {
        addNews(
          state,
          t(
            `青训超龄毕业：${p.name} 自动升入一线队`,
            `Academy Graduation: ${displayPlayerName(p)} Promoted to First Team`
          ),
          t(
            `${p.age}岁的 ${p.name} 已达到梯队年龄上限，现已正式从 U21 梯队毕业并转入一线队编制，请评估其留队或外租/出售计划。`,
            `At ${p.age}, ${displayPlayerName(p)} has graduated from the U21s into the senior squad. Decide whether to keep, loan, or sell him.`
          ),
          'youth',
          { relatedPlayerIds: [p.id] }
        );
      }
    }
  }

  // Reset seasonal transfer allocation cap for all clubs
  for (const c of Object.values(state.clubs)) {
    if (c.budgetPools) {
      c.budgetPools.transferAllocatedThisSeason = 0;
    }
  }

  // REQ-H4 audit: AI clubs had no youth intake at all — the player
  // pool only shrank and aged (mean age 24.0 -> 27.9 in 5 seasons).
  // Every AI club now brings through 2-3 academy players per season,
  // and contracted wages index upward so cash cannot compound forever.
  for (const p of Object.values(state.players)) {
    if (p.clubId) p.wage = Math.round(p.wage * 1.06);
  }
  {
    const positions = ['GK', 'DEF', 'DEF', 'MID', 'MID', 'FWD'] as const;
    for (const club of Object.values(state.clubs)) {
      if (club.id === state.userClubId) continue;
      const intake = 2 + (rng() < 0.5 ? 1 : 0);
      for (let i = 0; i < intake; i++) {
        const pos = positions[Math.floor(rng() * positions.length)];
        const targetCA = clamp(
          Math.round(club.reputation * 0.78 + club.facilities.youthLevel * 2 + randInt(-6, 8)),
          52,
          96
        );
        const youth = createPlayer({
          clubId: club.id,
          clubName: club.name,
          compName: `${club.country} U18梯队`,
          pos,
          targetCA,
          targetPA: clamp(targetCA + randInt(12, 42), targetCA, 168),
          age: randInt(16, 18),
          nationality: club.country,
          squadNumber: 60 + i,
          isYouth: true,
          squadTier: 'u18',
          season: newSeason,
          scouted: false
        });
        state.players[youth.id] = youth;
      }
    }
  }

  // REQ-H4 audit: free agents piled up (1,264 by season 5) while AI
  // squads thinned. Thin AI squads sign the best available free agents.
  {
    const freeAgents = Object.values(state.players)
      .filter((p) => !p.clubId && !p.isYouth && p.age <= 34)
      .sort((a, b) => b.ca - a.ca);
    const squadCount = new Map<string, number>();
    for (const p of Object.values(state.players)) {
      if (p.clubId && !p.isYouth) squadCount.set(p.clubId, (squadCount.get(p.clubId) ?? 0) + 1);
    }
    for (const club of Object.values(state.clubs)) {
      if (club.id === state.userClubId) continue;
      let count = squadCount.get(club.id) ?? 0;
      while (count < 21 && freeAgents.length > 0) {
        const idx = freeAgents.findIndex((p) => p.ca <= club.reputation + 55);
        if (idx < 0) break;
        const [signed] = freeAgents.splice(idx, 1);
        signed.clubId = club.id;
        signed.contractEndSeason = newSeason + randInt(1, 3);
        count++;
      }
    }
  }

  // Group players by club & refresh lineups
  const playersByClub: Record<string, Player[]> = {};
  for (const p of Object.values(state.players)) {
    if (p.clubId) (playersByClub[p.clubId] ??= []).push(p);
  }
  for (const club of Object.values(state.clubs)) {
    const clubPlayers = playersByClub[club.id] ?? [];
    const picked = autoPickLineup(club.tactics.formation, clubPlayers);
    club.tactics.lineup = picked.lineup;
    club.tactics.bench = picked.bench;
    club.tactics.captainId = picked.captainId;
  }

  // Rebuild all 14 League schedules, 7 Domestic Cups, and UEFA Competitions
  const newFixtures: Fixture[] = [];
  const cupPools: Record<string, { name: string; clubIds: string[] }> = {};
  for (const cfg of LEAGUE_CONFIGS) {
    const league = state.leagues[cfg.id];
    state.standings[cfg.id] = createInitialStandings(league.clubIds);
    newFixtures.push(...generateLeagueSchedule(league, league.clubIds, newSeason));
    if (!cupPools[cfg.cupId]) cupPools[cfg.cupId] = { name: cfg.cupName, clubIds: [] };
    cupPools[cfg.cupId].clubIds.push(...league.clubIds);
  }
  state.domesticCupDraws = {};
  state.notifiedExpiringContractKeys = {};
  const userCupIdNow = LEAGUE_CONFIGS.find((l) => l.id === state.clubs[state.userClubId]?.leagueId)?.cupId;
  for (const [cupId, cupInfo] of Object.entries(cupPools)) {
    if (cupId === userCupIdNow) {
      createDomesticCupDraw(state, {
        cupId,
        cupName: cupInfo.name,
        country: userCountryNow,
        round: 1,
        teams: cupInfo.clubIds
      });
    } else {
      const { participants } = cupEntryBracket(seedCupPool(state, cupInfo.clubIds));
      newFixtures.push(
        ...generateDomesticCupRound1Fixtures(cupId, cupInfo.name, participants, newSeason)
      );
    }
  }
  // EFL Cup follows its own calendar; Taça da Liga opening round fixture-only.
  {
    const englandPool = cupPoolClubIds(state, 'cup_eng_lg');
    if (englandPool.includes(state.userClubId)) {
      createDomesticCupDraw(state, {
        cupId: 'cup_eng_lg',
        cupName: '英格兰联赛杯',
        country: '英格兰',
        round: 1,
        teams: englandPool
      });
    } else {
      const { participants } = cupEntryBracket(seedCupPool(state, englandPool));
      newFixtures.push(
        ...generateDomesticCupRound1Fixtures('cup_eng_lg', '英格兰联赛杯', participants, newSeason)
      );
    }
    const porPool = ['primeira_liga', 'liga_portugal_2'].flatMap(
      (id) => state.leagues[id]?.clubIds ?? []
    );
    const r1Entrants = [...porPool].sort(() => rng() - 0.5).slice(0, 16);
    if (porPool.includes(state.userClubId) && !r1Entrants.includes(state.userClubId)) {
      r1Entrants[r1Entrants.length - 1] = state.userClubId;
    }
    for (let i = 0; i + 1 < r1Entrants.length; i += 2) {
      newFixtures.push({
        id: uid('lgc'),
        competitionType: 'cup',
        competitionId: 'cup_por_lg',
        competitionName: '葡萄牙联赛杯 (Taça da Liga) 第1轮（欧战球队轮空）',
        round: 1,
        date: `${newSeason}-09-23`,
        homeClubId: r1Entrants[i],
        awayClubId: r1Entrants[i + 1],
        played: false
      });
    }
  }

  // Fill remaining UEFA spots up to 36 from non-top-7 clubs
  const otherEuro = Object.values(state.clubs)
    .filter((c) => !state.leagues[c.leagueId])
    .sort((a, b) => b.reputation - a.reputation)
    .map((c) => c.id);

  const usedEuro = new Set<string>();
  const takeUnique = (list: string[], count: number) => {
    const res: string[] = [];
    for (const id of list) {
      if (!usedEuro.has(id) && res.length < count) {
        usedEuro.add(id);
        res.push(id);
      }
    }
    return res;
  };
  // REQ-H4 audit fix: the non-top-7 pool runs dry by the UECL list in
  // later seasons, which produced fixtures with undefined clubs and
  // crashed season 2. Fall back to the strongest unused clubs overall.
  const anyClubByRep = Object.values(state.clubs)
    .filter((c) => c.country !== '沙特阿拉伯' && c.leagueId !== 'saudi_pro_league')
    .sort((a, b) => b.reputation - a.reputation)
    .map((c) => c.id);
  const uclList = takeUnique([...newEuroUCL, ...otherEuro, ...anyClubByRep], 36);
  const uelList = takeUnique([...newEuroUEL, ...otherEuro, ...anyClubByRep], 36);
  const ueclList = takeUnique([...newEuroUECL, ...otherEuro, ...anyClubByRep], 36);

  const clubCountryMap: Record<string, string> = {};
  for (const c of Object.values(state.clubs)) {
    clubCountryMap[c.id] = c.country;
  }
  const { european, fixtures: uefaFixtures } = createInitialEuropeanCompetitions(
    uclList,
    uelList,
    ueclList,
    newSeason,
    clubCountryMap
  );
  state.european = european;
  newFixtures.push(...uefaFixtures);
  newFixtures.push(
    ...generatePreseasonFriendlies(state.userClubId, Object.keys(state.clubs).slice(0, 40), newSeason)
  );
  state.fixtures = newFixtures;
  recalibrateWindowTransferBudgets(state, 'summer');
  triggerBoardMeeting(state, 'season_start');

  addNews(
    state,
    t(
      `${newSeason}/${String(newSeason + 1).slice(-2)} 新赛季正式启航！`,
      `${newSeason}/${String(newSeason + 1).slice(-2)} Season Officially Begins!`
    ),
    t(
      `新赛季7大联赛一二级赛程与欧冠/欧联/欧协联36强瑞士轮赛程已全部生成，季前热身赛将于7月下旬打响！`,
      `All 14 league schedules and the 36-team UCL/UEL/UECL league phases are set. Pre-season friendlies kick off in late July!`
    ),
    'award',
    { importance: 'breaking' }
  );
}

export function upgradeFacility(
  state: GameState,
  facilityKey: keyof ClubFacilities
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const current = club.facilities[facilityKey];
  if (current >= 5) {
    return { ok: false, message: t('该设施已达到最高等级（5级）。', 'This facility is already at maximum level (Lv.5).') };
  }
  const cost = getFacilityUpgradeCost(current);
  if (club.balance < cost) {
    return { ok: false, message: t(`俱乐部资金不足，需要 ${formatMoney(cost)}。`, `Insufficient club funds (${formatMoney(cost)} required).`) };
  }

  club.balance -= cost;
  club.facilities[facilityKey] = current + 1;
  if (facilityKey === 'stadiumLevel') {
    club.stadiumCapacity = Math.round(club.stadiumCapacity * 1.15);
  }

  const labels: Record<keyof ClubFacilities, string> = {
    stadiumLevel: '主场球场',
    trainingLevel: '训练基地',
    youthLevel: '青训学院',
    scoutingLevel: '球探网络'
  };
  const labelsEn: Record<keyof ClubFacilities, string> = {
    stadiumLevel: 'Stadium',
    trainingLevel: 'Training Facilities',
    youthLevel: 'Youth Academy',
    scoutingLevel: 'Scouting Network'
  };
  const lbl = t(labels[facilityKey], labelsEn[facilityKey]);

  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'facility',
    description: t(`扩建${labels[facilityKey]}至 Lv.${current + 1}`, `Upgraded ${labelsEn[facilityKey]} to Lv.${current + 1}`),
    amount: -cost
  });

  const capStr = club.stadiumCapacity.toLocaleString(isEnglish() ? 'en-US' : 'zh-CN');
  addNews(
    state,
    t(`${labels[facilityKey]}扩建完工：升级至 Lv.${current + 1}`, `${labelsEn[facilityKey]} Upgraded to Lv.${current + 1}`),
    t(
      `${club.name} 投入 ${formatMoney(cost)} 完成${labels[facilityKey]}升级！${
        facilityKey === 'scoutingLevel' && current + 1 === 5
          ? '球探网络已达满级，全面考察球员后将直接透视精准 PA 数值！'
          : facilityKey === 'stadiumLevel'
            ? `球场容量扩建至 ${capStr} 人，3D 球场看台与顶棚同步升级！`
            : ''
      }`,
      `${displayClubName(club)} invested ${formatMoney(cost)} to upgrade its ${labelsEn[facilityKey]}!${
        facilityKey === 'scoutingLevel' && current + 1 === 5
          ? ' Max level reached — fully scouted players now reveal exact PA!'
          : facilityKey === 'stadiumLevel'
            ? ` Capacity expanded to ${capStr} seats!`
            : ''
      }`
    ),
    'board',
    { importance: 'breaking' }
  );
  return { ok: true, message: t(`${labels[facilityKey]}已升级至 Lv.${current + 1}！`, `${lbl} upgraded to Lv.${current + 1}!`) };
}

export function signFreeAgent(
  state: GameState,
  playerId: string,
  wage: number,
  years: number
): { ok: boolean; message: string } {
  const userClub = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player || player.clubId !== null) {
    return { ok: false, message: t('该球员不是自由球员。', 'This player is not a free agent.') };
  }
  const pEn = displayPlayerName(player);
  const willing = checkPlayerWillingness(state, player);
  if (!willing.willing) {
    return { ok: false, message: t(willing.reason ?? `${player.name} 拒绝加盟。`, `${pEn} turned down the move.`) };
  }
  const fairWage = calculateFairWage(player.ca, userClub.leagueId);
  if (wage < fairWage * 0.82) {
    return {
      ok: false,
      message: t(
        `${player.name} 拒绝了合同，希望周薪不低于 €${Math.round(fairWage * 0.82)}。`,
        `${pEn} rejected the offer — expects at least ${formatWage(Math.round(fairWage * 0.82))}.`
      )
    };
  }
  const currentWageBill =
    Object.values(state.players)
      .filter((p) => p.clubId === userClub.id)
      .reduce((s, p) => s + p.wage, 0) +
    Object.values(state.staff)
      .filter((st) => st.clubId === userClub.id)
      .reduce((s, st) => s + st.wage, 0);
  if (currentWageBill + wage > userClub.wageBudget * 1.15) {
    return {
      ok: false,
      message: t(
        `周薪额度超限！免签后周薪总支出将超出俱乐部工资帽 115% 警戒线。`,
        `Wage budget exceeded! Signing this player pushes total wages past 115% of the club cap.`
      )
    };
  }

  const windowLabel = getTransferWindowLabel(state.currentDate, state.season);
  player.clubId = userClub.id;
  player.wage = wage;
  player.contractEndSeason = state.season + years;
  player.scoutProgress = 100;
  player.morale = 85;
  player.isYouth = false;
  player.squadTier = 'first';
  player.registeredLeague = true;
  player.registeredEurope = true;
  {
    const squad = Object.values(state.players).filter((x) => x.clubId === userClub.id);
    applySquadStatusChange(player, deriveSquadStatus(player, squad), {
      date: state.currentDate,
      source: 'contract',
      context: 'contract',
      squad
    });
  }

  (userClub.transferLog ??= []).unshift({
    id: uid('tr'),
    season: state.season,
    windowLabel,
    kind: 'in',
    playerName: player.name,
    playerId: player.id,
    age: player.age,
    posLabel: positionLabel(player.position),
    nationality: player.nationality,
    otherClubName: '自由身',
    feeText: '免签',
    feeAmount: 0
  });
  state.globalTransfers ??= [];
  state.globalTransfers.unshift({
    id: uid('gtr'),
    date: state.currentDate,
    season: state.season,
    windowLabel,
    playerId: player.id,
    playerName: player.name,
    age: player.age,
    posLabel: positionLabel(player.position),
    ca: player.ca,
    fromClubId: 'free',
    fromClubName: '自由身',
    toClubId: userClub.id,
    toClubName: userClub.name,
    leagueId: userClub.leagueId,
    leagueName: state.leagues[userClub.leagueId]?.name ?? userClub.country,
    fee: 0,
    kind: 'free',
    storyHeadline: t(
      `免签官宣：${userClub.shortName} 免费签下 ${player.name}`,
      `Free Transfer: ${displayClubName(userClub, true)} Signs ${pEn}`
    )
  });

  addNews(
    state,
    t(`免签成功：${player.name} 加盟`, `Free Transfer Completed: ${pEn} Joins`),
    t(
      `${userClub.name} 免签自由球员 ${player.name}（${player.age}岁${positionLabel(player.position)}），周薪 ${formatWage(wage)}，合同 ${years} 年。没有转会费，成本全在薪资结构里，这笔签约的成败取决于他能否真正进入轮换。`,
      `${displayClubName(userClub)} signed free agent ${pEn} (${player.age}, ${player.position}) on ${formatWage(wage)} for ${years} year(s). With no transfer fee, the cost sits entirely in the wage bill — the deal works only if he genuinely enters the rotation.`
    ),
    'transfer',
    { relatedPlayerIds: [player.id], paragraphs: recruitmentContextLines(state, player) }
  );

  return { ok: true, message: t(`签约成功！${player.name} 已加入一线队。`, `Signed! ${pEn} has joined the first team.`) };
}

export function respondToIncomingOffer(
  state: GameState,
  offerId: string,
  accept: boolean
): { ok: boolean; message: string } {
  const offer = state.transferOffers.find(
    (o) => o.id === offerId && o.kind === 'transfer' && (o.status === 'pending' || o.status === 'countered')
  );
  if (!offer) return { ok: false, message: t('报价已失效。', 'Offer is no longer valid.') };

  const player = state.players[offer.playerId];
  const buyer = state.clubs[offer.fromClubId];
  const userClub = state.clubs[state.userClubId];

  if (!player || !buyer || player.clubId !== userClub.id) {
    offer.status = 'rejected';
    return { ok: false, message: t('球员状态已变更，报价作废。', 'Player status changed; offer voided.') };
  }

  if (!accept) {
    offer.status = 'rejected';
    return {
      ok: true,
      message: t(
        `已拒绝 ${buyer.name} 对 ${player.name} 的报价。`,
        `Rejected ${displayClubName(buyer)}'s offer for ${displayPlayerName(player)}.`
      )
    };
  }

  finalizeIncomingSale(state, offer);
  return {
    ok: true,
    message: t(
      `已出售 ${player.name}，进账 ${formatMoney(offer.fee)}！`,
      `Sold ${displayPlayerName(player)} for ${formatMoney(offer.fee)}!`
    )
  };
}

export function renewPlayerContract(
  state: GameState,
  playerId: string,
  newWage: number,
  years: number,
  terms?: { signingBonus?: number; promisedStatus?: Player['squadStatus'] }
): { ok: boolean; message: string; counterWage?: number; counterBonus?: number } {
  const player = state.players[playerId];
  const userClub = state.clubs[state.userClubId];
  if (!player || player.clubId !== state.userClubId) {
    return { ok: false, message: t('未找到队内球员。', 'Player not found in squad.') };
  }
  const pEn = displayPlayerName(player);
  const fair = calculateFairWage(player.ca, userClub.leagueId);
  const signingBonus = Math.max(0, Math.round(terms?.signingBonus ?? 0));
  const promisedStatus = terms?.promisedStatus ?? player.squadStatus;

  // FM27-style negotiation levers:
  // 1) Base floor respects both league-tiered fair wage & player's current wage
  const baseFloor = Math.max(fair * 0.85, player.wage * 0.9);
  // 2) Signing bonus amortizes across contract length to legitimately lower weekly wage ask
  const bonusWeeklyOffset = (signingBonus / Math.max(1, years * 52)) * 0.85;
  // 3) Squad role commitment & contract length discount/premium
  const roleDelta = SQUAD_STATUS_RANK[promisedStatus] - SQUAD_STATUS_RANK[player.squadStatus];
  const roleMult = roleDelta > 0 ? Math.max(0.85, 1 - roleDelta * 0.04) : roleDelta < 0 ? Math.min(1.2, 1 + Math.abs(roleDelta) * 0.06) : 1.0;
  const yearMult = years >= 4 ? 0.95 : years === 1 ? 1.06 : 1.0;

  const requiredWage = Math.max(
    1_500,
    Math.round(((baseFloor * roleMult * yearMult) - bonusWeeklyOffset) / 1_000) * 1_000
  );

  if (newWage < requiredWage) {
    const gapPct = (requiredWage - newWage) / Math.max(1, requiredWage);
    const counterWage = Math.round(((requiredWage + newWage) * 0.5 + requiredWage * 0.08) / 1_000) * 1_000;
    const counterBonus = Math.max(
      signingBonus,
      Math.round(((requiredWage - newWage) * years * 40) / 100_000) * 100_000
    );
    return {
      ok: false,
      counterWage: Math.min(Math.round(requiredWage * 1.02 / 1_000) * 1_000, counterWage),
      counterBonus,
      message:
        gapPct <= 0.16
          ? t(
              `${player.name} 经纪人提出还价：周薪 ${formatWage(requiredWage)}（或加签字费至 ${formatMoney(counterBonus)}）即可当场落笔！`,
              `${pEn}'s agent countered: ${formatWage(requiredWage)} (or ${formatMoney(counterBonus)} signing bonus) gets it done today!`
            )
          : t(
              `${player.name} 认为报价诚意不足，期望周薪至少 ${formatWage(requiredWage)}（可提高签字费或承诺更高队内定位换取降薪）。`,
              `${pEn} wants at least ${formatWage(requiredWage)} (raise the signing bonus or offer a bigger squad role to lower wages).`
            )
    };
  }
  if (signingBonus > 0 && userClub.balance < signingBonus) {
    return {
      ok: false,
      message: t(
        `俱乐部账面现金不足以支付签字费 ${formatMoney(signingBonus)}。`,
        `Insufficient club balance to cover the ${formatMoney(signingBonus)} signing bonus.`
      )
    };
  }
  const wageBillWithoutPlayer =
    Object.values(state.players)
      .filter((p) => p.clubId === userClub.id && p.id !== player.id)
      .reduce((s, p) => s + p.wage, 0) +
    Object.values(state.staff)
      .filter((st) => st.clubId === userClub.id)
      .reduce((s, st) => s + st.wage, 0);
  if (wageBillWithoutPlayer + newWage > userClub.wageBudget * 1.15) {
    return {
      ok: false,
      message: t(
        `周薪额度超限！续约后总周薪将超出俱乐部工资帽 115% 警戒线。`,
        `Wage budget exceeded! Renewal pushes total wages past 115% of the club cap.`
      )
    };
  }
  if (signingBonus > 0) {
    userClub.balance -= signingBonus;
    userClub.financeHistory.unshift({
      id: uid('fin'),
      date: state.currentDate,
      season: state.season,
      category: 'wages',
      description: t(
        `续约签字费：${player.name} (${years}年合同)`,
        `Renewal signing bonus: ${pEn} (${years}yr)`
      ),
      amount: -signingBonus
    });
  }
  player.wage = newWage;
  const squad = Object.values(state.players).filter((x) => x.clubId === userClub.id);
  const reaction = applySquadStatusChange(player, promisedStatus, {
    date: state.currentDate,
    source: 'contract',
    context: 'contract',
    squad
  });
  player.contractEndSeason = state.season + years;
  player.morale = clamp(player.morale + 10, 0, 100);
  applyBoardDecision(state, { kind: 'renewal', player, amount: newWage });
  return {
    ok: true,
    message: t(
      `续约达成！${player.name} 签约 ${years} 年（周薪 ${formatWage(newWage)}${signingBonus > 0 ? `，签字费 ${formatMoney(signingBonus)}` : ''}，合同承诺定位：${promisedStatus}${reaction.rankDelta < 0 ? '，球员对定位下调略有微词，经纪人表示将密切关注出场兑现' : reaction.rankDelta > 0 ? '，球员对定位提升非常满意' : ''}）！`,
      `Contract renewed! ${pEn} signed for ${years} year(s) (${formatWage(newWage)}${signingBonus > 0 ? `, bonus ${formatMoney(signingBonus)}` : ''}, agreed role: ${displaySquadStatus(promisedStatus, 'en')}${reaction.rankDelta < 0 ? '; his agent will watch that minutes match the deal' : reaction.rankDelta > 0 ? '; delighted with the bigger role' : ''}).`
    )
  };
}

export function promoteYouthPlayer(
  state: GameState,
  playerId: string
): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const club = state.clubs[state.userClubId];
  if (!p || p.clubId !== state.userClubId || (getSquadTier(p) === 'first' && !p.isYouth)) {
    return { ok: false, message: t('无法提拔该球员或该球员已在一线队。', 'Cannot promote this player (already in the first team).') };
  }
  const pEn = displayPlayerName(p);
  p.isYouth = false;
  p.squadTier = 'first';
  if (SQUAD_STATUS_RANK[p.squadStatus] < SQUAD_STATUS_RANK['突破新星']) {
    p.squadStatus = '突破新星';
    p.squadStatusSource = 'derived';
    p.squadStatusChangedDate = state.currentDate;
    p.playingTimeLog = [];
    p.playingTimeDiscontent = 0;
  }
  p.morale = clamp(p.morale + 12, 0, 100);
  const firstCount = Object.values(state.players).filter(
    (x) => x.clubId === club.id && getSquadTier(x) === 'first' && x.registeredLeague !== false
  ).length;
  p.registeredLeague = firstCount < 25 || p.age <= 21;
  p.registeredEurope = firstCount < 25 || p.age <= 21;
  // REQ-B3: the promotion enters the ledger; press and fans quote it back
  // over the following days (echo fires within the week).
  recordWorldEvent(state, {
    type: 'youth',
    clubIds: [club.id],
    playerIds: [p.id],
    summary: `Academy promotion: ${pEn} called up to the first team`,
    importance: 2,
    data: { kind: 'promotion', echoDue: echoDueDate(state), playerName: p.name, playerNameEn: pEn }
  });
  addNews(
    state,
    t(`青训提拔：${p.name} 升入一线队`, `Academy Promotion: ${pEn} Called Up to First Team`),
    t(
      `梯队新星 ${p.name}（${p.age}岁）获正式提拔进入一线队大名单，自家青训的孩子走到了聚光灯下！`,
      `Academy prospect ${pEn} (${p.age}yo) has been promoted to the senior squad — one of our own steps into the spotlight!`
    ),
    'youth',
    { relatedPlayerIds: [p.id] }
  );
  return { ok: true, message: t(`${p.name} 已正式升入一线队！`, `${pEn} has been promoted to the first team!`) };
}

export function demotePlayerToTier(
  state: GameState,
  playerId: string,
  targetTier: 'u21' | 'u18'
): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const club = state.clubs[state.userClubId];
  if (!p || p.clubId !== club.id) return { ok: false, message: t('未找到本队球员。', 'Player not found in squad.') };
  const pEn = displayPlayerName(p);
  const prevTier = getSquadTier(p);
  if (targetTier === 'u18' && p.age > 19) {
    return {
      ok: false,
      message: t(
        `${p.name} 已年满 ${p.age} 岁，超出 U18 年龄限制，仅可调往 U21 预备队。`,
        `${pEn} is ${p.age} and over the U18 age limit — move him to the U21s instead.`
      )
    };
  }
  if (prevTier === targetTier) {
    return { ok: false, message: t(`${p.name} 已在 ${targetTier.toUpperCase()} 梯队中。`, `${pEn} is already in the ${targetTier.toUpperCase()} squad.`) };
  }
  if (countClubTierPlayers(state, club.id, targetTier) >= YOUTH_TIER_MAX_PLAYERS) {
    return {
      ok: false,
      message: t(
        `${targetTier.toUpperCase()} 梯队已达 ${YOUTH_TIER_MAX_PLAYERS} 人编制限额，请先整理梯队名单。`,
        `${targetTier.toUpperCase()} squad is full (${YOUTH_TIER_MAX_PLAYERS} max). Clear space first.`
      )
    };
  }

  p.squadTier = targetTier;
  p.isYouth = true;
  p.squadStatus = deriveSquadStatus(p);
  p.squadStatusSource = 'derived';
  p.squadStatusChangedDate = state.currentDate;
  p.playingTimeDiscontent = 0;
  if (p.unhappiness?.kind === 'playing_time') p.unhappiness = undefined;
  p.registeredLeague = false;
  p.registeredEurope = false;
  const isPromotionFromU18 = prevTier === 'u18' && targetTier === 'u21';
  p.morale = clamp(p.morale + (isPromotionFromU18 ? 6 : -4), 15, 100);

  // Remove from first-team starting XI or bench if currently slotted
  const li = club.tactics.lineup.indexOf(p.id);
  const replacement = Object.values(state.players).find(
    (cand) =>
      cand.clubId === club.id &&
      getSquadTier(cand) === 'first' &&
      !cand.isYouth &&
      cand.id !== p.id &&
      !club.tactics.lineup.includes(cand.id)
  );
  if (li !== -1) {
    club.tactics.lineup[li] = replacement?.id ?? '';
  }
  club.tactics.bench = club.tactics.bench.filter((bid) => bid !== p.id);
  if (club.tactics.captainId === p.id) {
    club.tactics.captainId = club.tactics.lineup.find((id) => Boolean(id)) ?? null;
  }

  if (isPromotionFromU18) {
    addNews(
      state,
      t(`梯队晋升：${p.name} 升入 U21 预备队`, `Youth Promotion: ${pEn} Moves Up to U21s`),
      t(
        `表现突出的青年才俊 ${p.name}（${p.age}岁）正式从 U18 青年队提拔晋升至 U21 预备队，随队参与更高强度的预备队联赛历练！`,
        `${pEn} (${p.age}yo) has impressed enough to step up from the U18s to the U21 reserve squad!`
      ),
      'youth',
      { relatedPlayerIds: [p.id] }
    );
    return { ok: true, message: t(`已将 ${p.name} 从 U18 提拔晋升至 U21 预备队！`, `Promoted ${pEn} from U18 to U21!`) };
  }

  addNews(
    state,
    t(`梯队调整：${p.name} 下放至 ${targetTier.toUpperCase()} 梯队`, `Squad Move: ${pEn} Assigned to ${targetTier.toUpperCase()}`),
    t(
      `主教练将 ${p.name} 调往 ${targetTier.toUpperCase()} 梯队参赛保持状态，同时腾出了一线队注册与薪资空间。`,
      `${pEn} was moved to the ${targetTier.toUpperCase()} squad to maintain match fitness and free senior registration space.`
    ),
    'youth',
    { relatedPlayerIds: [p.id] }
  );
  return { ok: true, message: t(`已将 ${p.name} 调往 ${targetTier.toUpperCase()} 梯队（出战梯队联赛）。`, `Moved ${pEn} to the ${targetTier.toUpperCase()} squad.`) };
}

export function getPlayerSeveranceFee(state: GameState, player: Player): number {
  const remainingSeasons = Math.max(1, player.contractEndSeason - state.season + 1);
  const totalContractWages = player.wage * 52 * remainingSeasons;
  const ageFactor = player.age >= 31 ? 0.42 : player.age <= 21 ? 0.38 : 0.55;
  const rawFee = totalContractWages * ageFactor + player.marketValue * (player.isYouth ? 0.012 : 0.025);
  const floor = player.isYouth ? 10_000 : 50_000;
  return Math.max(floor, Math.round(rawFee / 10_000) * 10_000);
}

export function releasePlayerWithSeverance(
  state: GameState,
  playerId: string
): { ok: boolean; severance: number; message: string } {
  const club = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!club || !player || player.clubId !== club.id) {
    return { ok: false, severance: 0, message: t('未找到本队所属球员。', 'Player not found in squad.') };
  }
  const pEn = displayPlayerName(player);
  const tier = getSquadTier(player);
  const tierPlayers = Object.values(state.players).filter(
    (x) => x.clubId === club.id && getSquadTier(x) === tier
  );
  if (tier === 'first' && tierPlayers.length <= 14) {
    return {
      ok: false,
      severance: 0,
      message: t('一线队至少需保留 14 名球员以满足基本比赛大名单！', 'You must keep at least 14 senior players!')
    };
  }
  if (player.loanOriginalClubId) {
    return {
      ok: false,
      severance: 0,
      message: t('租借效力中的球员无法直接单方面解约。', 'Loaned-in players cannot be released unilaterally.')
    };
  }

  const severance = getPlayerSeveranceFee(state, player);
  if (club.balance - severance < -40_000_000) {
    return {
      ok: false,
      severance,
      message: t(
        `解约违约金需 ${formatMoney(severance)}，超出俱乐部当前财政红线！`,
        `Severance fee (${formatMoney(severance)}) breaches the club's financial limit!`
      )
    };
  }

  club.balance -= severance;
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'wages',
    description: t(`解除合同违约金：${player.name}（${tier.toUpperCase()}）`, `Contract termination: ${pEn} (${tier.toUpperCase()})`),
    amount: -severance
  });

  // Cleanly strip player from matchday XI/bench & return to free-agent pool
  const li = club.tactics.lineup.indexOf(player.id);
  if (li !== -1) {
    const repl = Object.values(state.players).find(
      (cand) =>
        cand.clubId === club.id &&
        cand.id !== player.id &&
        getSquadTier(cand) === 'first' &&
        !cand.isYouth &&
        !club.tactics.lineup.includes(cand.id)
    );
    club.tactics.lineup[li] = repl?.id ?? '';
  }
  club.tactics.bench = club.tactics.bench.filter((bid) => bid !== player.id);
  if (club.tactics.captainId === player.id) {
    club.tactics.captainId = club.tactics.lineup.find((id) => Boolean(id)) ?? null;
  }

  player.clubId = null;
  player.isYouth = false;
  player.squadTier = 'first';
  player.registeredLeague = false;
  player.registeredEurope = false;
  player.morale = clamp(player.morale - 15, 20, 100);

  addNews(
    state,
    t(`合同解约公告：${player.name} 正式离队`, `Contract Terminated: ${pEn} Released`),
    t(
      `${club.name} 与 ${player.name} 协商达成解约协议，俱乐部支付解约违约金 ${formatMoney(
        severance
      )}，同时释放周薪 ${formatMoney(player.wage)} 空间，球员成为自由身。`,
      `${displayClubName(club)} mutually agreed to release ${pEn} with a ${formatMoney(
        severance
      )} severance, freeing ${formatWage(player.wage)} on the wage bill.`
    ),
    'transfer',
    {
      relatedClubIds: [club.id],
      relatedPlayerIds: [player.id],
      richFacts: [
        { label: t('解约违约金', 'Severance'), value: formatMoney(severance), tone: 'rose' },
        { label: t('释放周薪空间', 'Wages Freed'), value: t(`${formatMoney(player.wage)}/周`, formatWage(player.wage)), tone: 'emerald' },
        { label: t('原属梯队', 'Former Squad'), value: tier.toUpperCase(), tone: 'sky' }
      ]
    }
  );

  return {
    ok: true,
    severance,
    message: t(
      `已与 ${player.name} 正式解约，支付违约金 ${formatMoney(severance)}！`,
      `Released ${pEn}. Severance paid: ${formatMoney(severance)}.`
    )
  };
}

export function fillReserveTeamWithAI(
  state: GameState,
  targetTier: 'u21' | 'u18'
): { ok: boolean; added: number; message: string } {
  const club = state.clubs[state.userClubId];
  const existing = Object.values(state.players).filter(
    (p) => p.clubId === club.id && getSquadTier(p) === targetTier
  );
  const minTarget = Math.min(YOUTH_TIER_MAX_PLAYERS, targetTier === 'u21' ? 14 : 15);
  const remainingCap = Math.max(0, YOUTH_TIER_MAX_PLAYERS - existing.length);
  const need = Math.min(remainingCap, Math.max(0, minTarget - existing.length));
  if (need === 0) {
    return {
      ok: false,
      added: 0,
      message:
        existing.length >= YOUTH_TIER_MAX_PLAYERS
          ? t(`${targetTier.toUpperCase()} 梯队已达 ${YOUTH_TIER_MAX_PLAYERS} 人上限。`, `${targetTier.toUpperCase()} squad is already full (${YOUTH_TIER_MAX_PLAYERS} max).`)
          : t(`${targetTier.toUpperCase()} 梯队当前已有 ${existing.length} 名球员，编制已完整。`, `${targetTier.toUpperCase()} squad already has ${existing.length} players.`)
    };
  }

  const posNeed: { pos: Position; role: DetailedRole; foot?: 'L' | 'R' }[] = [
    { pos: 'GK', role: 'GK' },
    { pos: 'GK', role: 'GK' },
    { pos: 'DEF', role: 'CB' },
    { pos: 'DEF', role: 'LB', foot: 'L' },
    { pos: 'DEF', role: 'RB' },
    { pos: 'MID', role: 'DM' },
    { pos: 'MID', role: 'CM' },
    { pos: 'MID', role: 'CAM' },
    { pos: 'FWD', role: 'LW', foot: 'L' },
    { pos: 'FWD', role: 'RW' },
    { pos: 'FWD', role: 'ST' }
  ];

  const baseCA = targetTier === 'u21' ? clamp(Math.round(club.reputation * 1.15), 76, 118) : clamp(Math.round(club.reputation * 0.92), 58, 96);
  const maxPA = clamp(106 + club.facilities.youthLevel * 7 + Math.round((club.reputation - 60) * 0.4), 108, 152);

  for (let i = 0; i < need; i++) {
    const slot = posNeed[(existing.length + i) % posNeed.length];
    const np = createPlayer({
      clubId: club.id,
      clubName: club.name,
      compName: `${club.country} ${targetTier.toUpperCase()} 梯队联赛`,
      pos: slot.pos,
      primaryRole: slot.role,
      preferredFoot: slot.foot,
      age: targetTier === 'u21' ? randInt(19, 21) : randInt(15, 18),
      targetCA: clamp(baseCA + randInt(-6, 8), 54, 122),
      targetPA: clamp(maxPA + randInt(-14, 4), 100, maxPA),
      nationality: club.country,
      squadNumber: (targetTier === 'u21' ? 40 : 70) + existing.length + i,
      isYouth: true,
      squadTier: targetTier,
      clubTrained: true,
      homegrownCountry: true,
      season: state.season,
      scouted: true
    });
    state.players[np.id] = np;
  }

  return {
    ok: true,
    added: need,
    message: t(
      `已为 ${club.shortName} ${targetTier.toUpperCase()} 梯队征召补全 ${need} 名本土 AI 梯队球员（当前共 ${existing.length + need} 人）！`,
      `Called up ${need} youth players to ${displayClubName(club, true)} ${targetTier.toUpperCase()} (${existing.length + need} total)!`
    )
  };
}

export function assignPositionTraining(
  state: GameState,
  playerId: string,
  targetRole: DetailedRole | null
): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const club = state.clubs[state.userClubId];
  if (!p || p.clubId !== club.id) return { ok: false, message: t('未找到本队球员。', 'Player not found in squad.') };
  const pEn = displayPlayerName(p);

  if (!targetRole) {
    p.trainingTargetRole = undefined;
    return { ok: true, message: t(`已取消 ${p.name} 的位置改造训练计划。`, `Cancelled position retraining for ${pEn}.`) };
  }
  if (p.position === 'GK' || targetRole === 'GK') {
    return { ok: false, message: t('门将无法与外场球员互转专项位置。', 'Goalkeepers cannot retrain into outfield positions (or vice versa).') };
  }
  const currentProf = p.roleProficiency?.[targetRole] ?? 30;
  if (currentProf >= 92) {
    return {
      ok: false,
      message: t(
        `${p.name} 对 ${targetRole} 已处于卓越胜任状态，无需额外改造！`,
        `${pEn} is already natural at ${targetRole}.`
      )
    };
  }

  p.trainingTargetRole = targetRole;
  p.positionTrainingProgress = currentProf;
  const bonuses = getClubStaffBonuses(state, club.id);
  const dailyRate = getNewPositionTrainingDailyRate(p, targetRole, bonuses.positionTrainingBonus, club.facilities.trainingLevel);
  const estDays = Math.max(5, Math.ceil((88 - currentProf) / Math.max(0.25, dailyRate)));

  return {
    ok: true,
    message: t(
      `已安排 ${p.name} 进行 ${targetRole} 专项位置培养（当前熟练 ${currentProf}% · 预计约 ${estDays} 个训练日彻底掌握）！`,
      `Assigned ${pEn} to train as a ${targetRole} (${currentProf}% → ~${estDays} training days to master).`
    )
  };
}

export function assignScout(state: GameState, playerId: string): { ok: boolean; message: string } {
  const p = state.players[playerId];
  if (!p) return { ok: false, message: t('未找到球员。', 'Player not found.') };
  const pEn = displayPlayerName(p);
  if (p.scoutProgress >= 100) return { ok: false, message: t('该球员已完成全面球探考察。', 'Player is already fully scouted.') };
  if (state.scoutAssignments.some((s) => s.playerId === playerId)) {
    return { ok: false, message: t('球探正在考察该球员中。', 'Scout is already monitoring this player.') };
  }
  const userClub = state.clubs[state.userClubId];
  const scoutFund = userClub.budgetPools?.scoutingFund ?? 0;
  const extraSlots = scoutFund >= 1_000_000 ? 2 : scoutFund >= 400_000 ? 1 : 0;
  const maxSlots = 3 + userClub.facilities.scoutingLevel + extraSlots;
  if (state.scoutAssignments.length >= maxSlots) {
    return {
      ok: false,
      message: t(
        `球探名额已满（${maxSlots}）！请在财务增拨球探基金或升级球探网络。`,
        `Scout slots full (${maxSlots}). Boost the scouting fund or upgrade the scouting network.`
      )
    };
  }
  const dispatchFee = 80_000;
  if (userClub.budgetPools && userClub.budgetPools.scoutingFund >= dispatchFee) {
    userClub.budgetPools.scoutingFund -= dispatchFee;
  }
  state.scoutAssignments.push({
    id: uid('scout'),
    playerId,
    daysRemaining: Math.max(2, 10 - userClub.facilities.scoutingLevel - extraSlots)
  });
  return {
    ok: true,
    message: t(
      `已派遣球探重点考察 ${p.name}（${scoutFund >= 1_000_000 ? '专项经费加速中' : '标准考察周期'}）。`,
      `Scout dispatched to evaluate ${pEn} (${scoutFund >= 1_000_000 ? 'expedited' : 'standard pace'}).`
    )
  };
}

export function runInteractiveEuropeanDraw(
  state: GameState,
  compId: 'ucl' | 'uel' | 'uecl'
): { ok: boolean; message: string; pairsText: string[] } {
  const comp = state.european[compId];
  if (!comp || !comp.pendingDrawPairs) {
    return { ok: false, message: t('当前暂无待抽取的欧战对阵。', 'No pending European draw right now.'), pairsText: [] };
  }
  const ties = executeEuropeanDraw(comp, state.fixtures, state.season);
  const pairsText = ties.map((tie) =>
    t(
      `[${tie.bracketHalf === 'lower' ? '下半区' : '上半区'}] ${state.clubs[tie.homeClubId].shortName} vs ${state.clubs[tie.awayClubId].shortName}`,
      `[${tie.bracketHalf === 'lower' ? 'Lower' : 'Upper'}] ${displayClubName(state.clubs[tie.homeClubId], true)} vs ${displayClubName(state.clubs[tie.awayClubId], true)}`
    )
  );
  addNews(
    state,
    t(`🎉 ${comp.name} 淘汰赛抽签揭晓！`, `🎉 ${displayLeague(comp, getLanguage())} Knockout Draw Complete!`),
    t(`尼翁总部抽签完毕！上下半区对阵落位表正式出炉。`, `The draw in Nyon is complete. Full knockout pairings are now set.`),
    'europe_draw',
    {
      senderName: t('欧足联竞赛部', 'UEFA Competitions Dept.'),
      senderRole: t('官方抽签公告', 'Official Draw Announcement'),
      importance: 'breaking',
      paragraphs: pairsText
    }
  );
  return { ok: true, message: t(`${comp.shortName} 抽签完成！`, `${comp.shortName} draw complete!`), pairsText };
}

export function runInteractiveEuropeanDrawTeamStep(
  state: GameState,
  compId: 'ucl' | 'uel' | 'uecl'
): {
  ok: boolean;
  step?: 'club_picked' | 'tie_completed';
  message: string;
  remaining: number;
  completed: boolean;
} {
  const comp = state.european[compId];
  if (!comp || !comp.pendingDrawPairs) {
    return { ok: false, message: t('当前暂无待抽取对阵', 'No pending draw fixtures'), remaining: 0, completed: true };
  }
  const out = drawNextEuropeanTeam(comp, state.fixtures, state.season);
  if (!out) {
    return { ok: false, message: t('抽签池已空', 'Draw pot is empty'), remaining: 0, completed: true };
  }
  const remaining = comp.pendingDrawPairs ? comp.pendingDrawPairs.unseededIds.length : 0;
  const completed = remaining === 0;

  if (out.step === 'club_picked') {
    const pickedClub = state.clubs[out.clubId];
    return {
      ok: true,
      step: 'club_picked',
      message: t(
        `🎯 嘉宾抽出种子球队：${pickedClub?.name ?? out.clubId}！请继续抽取它的对手`,
        `🎯 Seeded team drawn: ${pickedClub ? displayClubName(pickedClub) : out.clubId}! Now draw their opponent.`
      ),
      remaining,
      completed: false
    };
  }

  const tie = out.tie!;
  const halfLbl = t(tie.bracketHalf === 'lower' ? '蓝色下半区' : '银色上半区', tie.bracketHalf === 'lower' ? 'Blue Lower' : 'Silver Upper');
  const hName = state.clubs[tie.homeClubId] ? displayClubName(state.clubs[tie.homeClubId]) : tie.homeClubId;
  const aName = state.clubs[tie.awayClubId] ? displayClubName(state.clubs[tie.awayClubId]) : tie.awayClubId;
  const pairText = `${halfLbl}：${hName} vs ${aName}`;
  if (completed) {
    const stageTies = comp.ties.filter((tItem) => tItem.stage === tie.stage);
    addNews(
      state,
      t(`🎉 ${comp.name} 抽签仪式落幕！`, `🎉 ${displayLeague(comp, getLanguage())} Draw Concluded!`),
      t(`瑞士尼翁欧足联抽签全部揭晓，各组上下半区淘汰赛对阵已落位。`, `All knockout ties have been confirmed in Nyon.`),
      'europe_draw',
      {
        importance: 'breaking',
        paragraphs: stageTies.map((tItem) =>
          t(
            `${tItem.bracketHalf === 'lower' ? '下半区' : '上半区'}：${state.clubs[tItem.homeClubId]?.name ?? tItem.homeClubId} vs ${state.clubs[tItem.awayClubId]?.name ?? tItem.awayClubId}`,
            `${tItem.bracketHalf === 'lower' ? '[Lower]' : '[Upper]'} ${state.clubs[tItem.homeClubId] ? displayClubName(state.clubs[tItem.homeClubId]) : tItem.homeClubId} vs ${state.clubs[tItem.awayClubId] ? displayClubName(state.clubs[tItem.awayClubId]) : tItem.awayClubId}`
          )
        )
      }
    );
  }
  return {
    ok: true,
    step: 'tie_completed',
    message: pairText,
    remaining,
    completed
  };
}

export function runInteractiveEuropeanDrawSingleStep(
  state: GameState,
  compId: 'ucl' | 'uel' | 'uecl'
): { ok: boolean; pairText?: string; remaining: number; completed: boolean } {
  const comp = state.european[compId];
  if (!comp || !comp.pendingDrawPairs) {
    return { ok: false, remaining: 0, completed: true };
  }
  const tie = drawNextEuropeanTie(comp, state.fixtures, state.season);
  if (!tie) return { ok: false, remaining: 0, completed: true };
  const halfLbl = t(tie.bracketHalf === 'lower' ? '蓝色下半区' : '银色上半区', tie.bracketHalf === 'lower' ? 'Blue Lower' : 'Silver Upper');
  const pairText = `${halfLbl}：${displayClubName(state.clubs[tie.homeClubId])} vs ${displayClubName(state.clubs[tie.awayClubId])}`;
  const remaining = comp.pendingDrawPairs ? comp.pendingDrawPairs.seededIds.length : 0;
  const completed = remaining === 0;
  if (completed) {
    const stageTies = comp.ties.filter((tItem) => tItem.stage === tie.stage);
    addNews(
      state,
      t(`🎉 ${comp.name} 抽签仪式落幕！`, `🎉 ${displayLeague(comp, getLanguage())} Draw Concluded!`),
      t(`尼翁欧足联总部完成全部对阵抽取，上下半区晋级之路已明确。`, `All ties have been drawn in Nyon and the road to the final is set.`),
      'europe_draw',
      {
        senderName: t('欧足联竞赛部', 'UEFA Competitions Dept.'),
        senderRole: t('抽签仪式官方公报', 'Official Draw Bulletin'),
        importance: 'breaking',
        paragraphs: stageTies.map((tItem) =>
          t(
            `${tItem.bracketHalf === 'lower' ? '下半区' : '上半区'}：${state.clubs[tItem.homeClubId].shortName} vs ${state.clubs[tItem.awayClubId].shortName}`,
            `${tItem.bracketHalf === 'lower' ? '[Lower]' : '[Upper]'} ${displayClubName(state.clubs[tItem.homeClubId], true)} vs ${displayClubName(state.clubs[tItem.awayClubId], true)}`
          )
        )
      }
    );
  }
  return { ok: true, pairText, remaining, completed };
}
