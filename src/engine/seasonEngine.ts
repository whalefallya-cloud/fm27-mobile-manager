import { displayClubName, displayPlayerName, formatDateLocalized, getLanguage, isEnglish, t } from '../i18n';
import { displayLeague, displayStadium } from '../i18n/gameLabels';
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
import { buildMatchReportData, fastSimulateAIMatch } from './matchEngine';
import {
  createInitialStandings,
  generateDomesticCupRound1Fixtures,
  generateLeagueSchedule,
  generatePreseasonFriendlies,
  getCupDates,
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
import { areArchRivals, refreshAgentPitches } from './rivalryAndAgentEngine';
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
import {
  attendBoardMeeting,
  autoResolvePendingDomesticDraws,
  createDomesticCupDraw,
  drawNextDomesticCupTeam,
  drawNextDomesticCupTie,
  executeDomesticCupDraw,
  recalibrateWindowTransferBudgets,
  triggerBoardMeeting
} from './boardAndCupDrawEngine';
import { processDailyScoutingSystem } from './scoutingEngine';
import { generateProactiveStaffDispatches } from './staffBriefingsEngine';
import { processDailyTakeoverEvents } from './takeoverEngine';
import { enforceCompetitionLineup } from './registrationEngine';
import {
  checkPlayerWillingness,
  finalizeIncomingSale,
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
  const r = Math.random();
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
  if (intense && severity === 'minor' && Math.random() < 0.35) {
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
  state.news.unshift({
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
  });
  if (state.news.length > 160) {
    state.news.length = 160;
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

  const report = buildMatchReportData(match, state.clubs, state.players);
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
    const mvpId = [...mps].sort((a, b) => b.rating - a.rating)[0]?.playerId;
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
          (p.seasonStats.keyPasses ?? 0) + mp.assists + (mp.position === 'MID' && Math.random() < 0.45 ? 1 : 0);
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

        const minsThisMatch = mp.subbedOut ? 65 : 90;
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
            { senderName: t('运动医疗中心', 'Medical Department'), senderRole: t('医疗团队报告', 'Physio Report'), relatedPlayerIds: [p.id] }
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
    const appearedIds = new Set([...match.homePlayers, ...match.awayPlayers].map((m) => m.playerId));
    for (const p of Object.values(state.players)) {
      if (p.clubId === state.userClubId && !p.isYouth && p.injuryDays === 0 && !appearedIds.has(p.id)) {
        p.recentMatchMinutes = [...(p.recentMatchMinutes ?? []), 0].slice(-8);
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
      const leagueRow = state.standings[homeClub.leagueId]?.[homeClub.id];
      const recentWins = (leagueRow?.form ?? []).filter((f) => f === 'W').length;
      const attendanceRate = clamp(
        0.65 +
          (homeClub.reputation - 55) * 0.005 +
          (awayClub.reputation - 60) * 0.003 +
          recentWins * 0.025 +
          (fixture.competitionType === 'ucl' ? 0.12 : 0),
        0.65,
        1.0
      );
      const ticketPrice = state.leagues[homeClub.leagueId]?.tier === 1 ? 38 : 22;
      const capFactor = Math.max(10_000, Math.round(homeClub.stadiumCapacity * attendanceRate)) * ticketPrice;
      const mult =
        fixture.competitionType === 'ucl'
          ? 1.55
          : fixture.competitionType === 'uel'
            ? 1.25
            : fixture.competitionType === 'cup'
              ? 1.15
              : 1.0;
      const ticketIncome =
        Math.round(((capFactor + homeClub.facilities.stadiumLevel * 220_000) * mult) / 10_000) *
        10_000;
      homeClub.balance += ticketIncome;
      if (homeClub.id === state.userClubId) {
        const attRaw = Math.round(homeClub.stadiumCapacity * attendanceRate);
        const attCount = attRaw.toLocaleString(isEnglish() ? 'en-US' : 'zh-CN');
        homeClub.financeHistory.unshift({
          id: uid('fin'),
          date: state.currentDate,
          season: state.season,
          category: 'matchday',
          description: t(
            `${homeClub.stadiumName} 主场门票 (${awayClub.shortName} · 上座 ${attCount}人)`,
            `Gate receipts: ${displayStadium(homeClub.stadiumName, getLanguage())} vs ${displayClubName(awayClub, true)} (${attCount} att.)`
          ),
          amount: ticketIncome
        });
        homeClub.financeHistory = homeClub.financeHistory.slice(0, 60);
      }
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
      userClub.boardConfidence = clamp(userClub.boardConfidence + (userWon ? 3 : userLost ? -4 : 0), 10, 100);
      evaluateBoardJobSecurity(state);
    } else {
      grantManagerXP(state, 8);
    }

    const homeShortEn = displayClubName(homeClub, true);
    const awayShortEn = displayClubName(awayClub, true);
    const homeEn = displayClubName(homeClub);
    const compEn = displayLeague(fixture.competitionName, getLanguage());
    const stadiumEn = displayStadium(homeClub.stadiumName, getLanguage());

    const scorerSummary =
      scorers.length > 0
        ? t(
            `进球球员：${scorers.map((s) => `${s.playerName}(${s.minute}')`).join('、')}`,
            `Scorers: ${scorers.map((s) => `${displayPlayerName(state.players[s.playerId] ?? { name: s.playerName })} (${s.minute}')`).join(', ')}`
          )
        : t(
            '本场比赛双方门将表现出色，均未能攻破十指关。',
            'Both goalkeepers stood tall as neither side could break the deadlock.'
          );

    const mvp = [...(isUserHome ? match.homePlayers : match.awayPlayers)].sort(
      (a, b) => b.rating - a.rating
    )[0];
    const mvpPlayer = mvp ? state.players[mvp.playerId] : undefined;

    addNews(
      state,
      t(
        `赛后战报：${homeClub.shortName} ${match.homeScore}-${match.awayScore} ${awayClub.shortName}`,
        `Match Report: ${homeShortEn} ${match.homeScore}-${match.awayScore} ${awayShortEn}`
      ),
      t(
        `${fixture.competitionName} 在${homeClub.stadiumName}落下帷幕，${homeClub.name} ${
          userWon === isUserHome ? '全取胜利' : userLost === isUserHome ? '遗憾告负' : '握手言和'
        }。`,
        `${compEn} full-time at ${stadiumEn}: ${homeEn} ${
          userWon === isUserHome ? 'claim all three points' : userLost === isUserHome ? 'suffer a defeat' : 'share the spoils'
        }.`
      ),
      'match',
      {
        subtitle: t(
          `${fixture.competitionName} · ${formatChineseDate(state.currentDate)} · ${report.matchToneLabel ?? ''}`,
          `${compEn} · ${formatDateLocalized(state.currentDate, getLanguage())}`
        ),
        senderName: t('BBC Sport 战地记者', 'BBC Sport Correspondent'),
        senderRole: t('赛后技术与战术复盘报告', 'Post-Match Tactical Report'),
        paragraphs: [
          scorerSummary,
          ...(isEnglish() ? [] : report.narrativeSummary),
          mvp
            ? t(
                `我方全场最佳球员：${mvp.name}（赛后评分 ${mvp.rating.toFixed(1)}）。`,
                `Our Player of the Match: ${mvpPlayer ? displayPlayerName(mvpPlayer) : mvp.name} (rating ${mvp.rating.toFixed(1)}).`
              )
            : ''
        ].filter(Boolean),
        quote: userWon
          ? t(
              `“这是属于团队战术纪律的胜利，我们的战术熟练度正稳步攀升！”`,
              `"This win belongs to our tactical discipline—our understanding of the system is growing every week!"`
            )
          : t(
              `“我们需要从比赛中总结防守站位与攻防转换细节，在接下来的训练日迅速调整。”`,
              `"We need to review our defensive shape and transitions and respond sharply on the training pitch."`
            ),
        relatedClubIds: [homeClub.id, awayClub.id],
        relatedFixtureId: fixture.id,
        matchReport: report
      }
    );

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

function maybeProgressDomesticCupsOnDate(state: GameState): void {
  const cupDates = getCupDates(state.season);
  const roundIdx = cupDates.indexOf(state.currentDate);
  if (roundIdx === -1) return;

  const currentRound = roundIdx + 1;
  const cupIds = new Set(
    state.fixtures
      .filter((f) => f.competitionType === 'cup' && f.round === currentRound)
      .map((f) => f.competitionId)
  );

  for (const cupId of cupIds) {
    const roundFixtures = state.fixtures.filter(
      (f) => f.competitionId === cupId && f.round === currentRound
    );
    if (roundFixtures.length === 0 || roundFixtures.some((f) => !f.played)) continue;

    const cfg = LEAGUE_CONFIGS.find((l) => l.cupId === cupId);
    const cupName = cfg?.cupName ?? '国内杯赛';
    const winners = roundFixtures.map((f) => {
      if ((f.homeGoals ?? 0) > (f.awayGoals ?? 0)) return f.homeClubId;
      if ((f.awayGoals ?? 0) > (f.homeGoals ?? 0)) return f.awayClubId;
      return f.penaltiesWinnerId ?? f.homeClubId;
    });

    if (currentRound < 5 && winners.length >= 2) {
      const nextRound = currentRound + 1;
      const nextMatchDate = getCupDates(state.season)[currentRound] ?? addDays(state.currentDate, 28);
      const draw = createDomesticCupDraw(state, {
        cupId,
        cupName,
        country: cfg?.country ?? '欧洲',
        round: nextRound,
        teams: winners,
        matchDate: nextMatchDate
      });
      const userLeagueCup = LEAGUE_CONFIGS.find((l) => l.id === state.clubs[state.userClubId]?.leagueId)?.cupId;
      if (winners.includes(state.userClubId) || cupId === userLeagueCup) {
        const cupNameEn = displayLeague({ id: cupId, name: cupName }, getLanguage());
        addNews(
          state,
          t(
            `🎱 ${cupName} ${draw.roundName} 抽签仪式开启！`,
            `🎱 ${cupNameEn} Round ${nextRound} Draw Is Live!`
          ),
          t(
            `${cupName} 上轮战罢，${winners.length} 支晋级球队已进入抽签池。主教练可立即前往「赛事 → 国内杯赛」主持现场抽签，决定 ${draw.roundName} 上下半区对阵！`,
            `${winners.length} advancing clubs are in the pot for the next round of the ${cupNameEn}. Head to Competitions → Domestic Cup to run the live draw!`
          ),
          'match',
          {
            senderName: t(`${cupName}组委会`, `${cupNameEn} Committee`),
            senderRole: t('杯赛抽签官', 'Draw Official'),
            importance: 'breaking',
            relatedClubIds: winners.includes(state.userClubId) ? [state.userClubId] : [],
            actionTab: 'competitions',
            actionSubTab: 'cup',
            actionLabel: t('进入杯赛抽签大厅', 'Open Cup Draw Hall')
          }
        );
      }
    } else if (currentRound === 5 && winners[0]) {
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
      const fastHealed = bonusHealChance > 0 && Math.random() < bonusHealChance;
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
            t(`${p.name} 已恢复全面合练。`, `${displayPlayerName(p)} has resumed full first-team training.`),
            'injury',
            {
              senderName: t('运动医疗中心', 'Medical Department'),
              senderRole: t('医疗中心', 'Physio Team'),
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

    if (Math.random() < Math.max(0.00012, playerRisk)) {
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
      Math.random() < 0.004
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
    const sponsorBase =
      club.sponsorships && club.sponsorships.length > 0
        ? club.sponsorships.reduce((s, d) => s + d.weeklyIncome, 0)
        : Math.round((club.reputation * 12_000) / 1000) * 1000;
    const sponsorIncome = sponsorBase + broadcastIncome;
    const comRev = computeWeeklyCommercialRevenue(club);
    const totalWeeklyIncome = sponsorIncome + comRev.ticketIncome + comRev.merchIncome;
    const youthMaint =
      league?.tier === 1
        ? club.facilities.youthLevel * club.facilities.youthLevel * 10_000
        : club.facilities.youthLevel * 18_000;
    const maintenanceCost =
      club.facilities.stadiumLevel * 28_000 +
      club.facilities.trainingLevel * 18_000 +
      youthMaint;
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
          `周度营收：转播 ${formatMoney(broadcastIncome)} + 赞助 ${formatMoney(sponsorBase)} + 门票 ${formatMoney(comRev.ticketIncome)} + 周边 ${formatMoney(comRev.merchIncome)}`,
          `Weekly revenue: TV ${formatMoney(broadcastIncome)} + Sponsors ${formatMoney(sponsorBase)} + Tickets ${formatMoney(comRev.ticketIncome)} + Merch ${formatMoney(comRev.merchIncome)}`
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
        club.financeHistory.length = 120;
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

      // Playing-time unhappiness & promise resolution
      for (const p of clubPlayers) {
        if (p.isYouth || p.injuryDays > 0) continue;
        const minsList = p.recentMatchMinutes ?? [];
        if (minsList.length >= 6) {
          const avgMins = minsList.reduce((a, b) => a + b, 0) / minsList.length;
          const wantsMore =
            (p.squadStatus === '核心主力' && avgMins < 45) ||
            (p.squadStatus === '重要轮换' && avgMins < 25);
          if (wantsMore && !p.unhappiness) {
            p.unhappiness = {
              reason: t(
                `近几轮平均仅出战 ${Math.round(avgMins)} 分钟，与「${p.squadStatus}」定位严重不符`,
                `Averaging only ${Math.round(avgMins)} mins/match recently, below expected squad role.`
              ),
              sinceDate: state.currentDate,
              severity: 1
            };
            p.morale = clamp(p.morale - 6, 15, 100);
            addNews(
              state,
              t(
                `更衣室不满预警：${p.name} 对出场时间表达失望`,
                `Squad Concern: ${displayPlayerName(p)} Unhappy With Playing Time`
              ),
              t(
                `${p.name} 的经纪团队向教练组反映近期出场率过低，若后续仍无明显改善，球员可能提出转会离队申请。`,
                `${displayPlayerName(p)}'s agent raised concerns about his lack of minutes. Without improvement, he may submit a transfer request.`
              ),
              'staff',
              {
                senderName: t(`${club.shortName} 更衣室沟通报告`, `${displayClubName(club, true)} Squad Report`),
                senderRole: t('助理教练', 'Assistant Manager'),
                relatedClubIds: [club.id],
                relatedPlayerIds: [p.id],
                actionTab: 'tactics',
                actionSubTab: 'squad',
                actionLabel: t('查看球员状态与沟通', 'Check Squad & Speak to Player')
              }
            );
          } else if (!wantsMore && avgMins >= 58 && p.unhappiness) {
            p.unhappiness = undefined;
            p.playingTimePromise = undefined;
            p.morale = clamp(p.morale + 7, 15, 100);
          }
        }
      }

      club.financeHistory.unshift(
        {
          id: uid('fin'),
          date: state.currentDate,
          season: state.season,
          category: 'sponsor',
          description: t(
            `商业赞助与联赛转播分成${isParachute ? '(含降级保护)' : ''}`,
            `Sponsorship & TV broadcast share${isParachute ? ' (incl. parachute)' : ''}`
          ),
          amount: sponsorIncome
        },
        {
          id: uid('fin'),
          date: state.currentDate,
          season: state.season,
          category: 'wages',
          description: t(`周薪支出与基地维护费`, `Weekly wages & facility upkeep`),
          amount: -(totalWages + maintenanceCost)
        }
      );
      club.financeHistory = club.financeHistory.slice(0, 60);
    }
  }

  // AI Transfer & Loan Offers for User
  if (state.transferWindowOpen) {
    refreshAgentPitches(state);
  }
  if (state.transferWindowOpen && Math.random() < 0.35) {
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
        const fee = Math.round((target.marketValue * (0.95 + Math.random() * 0.3)) / 50_000) * 50_000;
        state.transferOffers.unshift({
          id: uid('offer'),
          kind: 'transfer',
          playerId: target.id,
          fromClubId: buyer.id,
          toClubId: state.userClubId,
          fee,
          date: state.currentDate,
          status: 'pending',
          isIncomingToUser: true
        });
        addNews(
          state,
          t(
            `收到转会报价：${buyer.name} 求购 ${target.name}`,
            `Transfer Bid Received: ${displayClubName(buyer)} Bids for ${displayPlayerName(target)}`
          ),
          t(
            `${buyer.name} 正式报价 ${formatMoney(fee)} 希望引进 ${target.name}（估值 ${formatMoney(target.marketValue)}）。`,
            `${displayClubName(buyer)} submitted a formal ${formatMoney(fee)} offer for ${displayPlayerName(target)} (valued at ${formatMoney(target.marketValue)}).`
          ),
          'transfer',
          {
            senderName: t(`${buyer.shortName} 体育总监`, `${displayClubName(buyer, true)} Sporting Director`),
            senderRole: t('正式转会函', 'Formal Offer'),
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
    if (loanTargets.length > 0 && Math.random() < 0.5) {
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
      const roll = Math.random();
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
  for (const f of todayFixtures) {
    clubsPlayedToday.add(f.homeClubId);
    clubsPlayedToday.add(f.awayClubId);
    if (f.competitionType === 'league' || f.competitionType === 'ucl' || f.competitionType === 'uel' || f.competitionType === 'uecl') {
      const compScope = f.competitionType === 'league' ? 'league' : 'europe';
      enforceCompetitionLineup(state, f.homeClubId, compScope, playersByClub[f.homeClubId]);
      enforceCompetitionLineup(state, f.awayClubId, compScope, playersByClub[f.awayClubId]);
    }
    const result = fastSimulateAIMatch(f, state.clubs, state.players, state.userClubId, mgrAttrs);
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
        `各国联赛转会窗现已开放，您可以展开转会与租借谈判。`,
        `The transfer window is open across Europe. You may now begin transfer and loan negotiations.`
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
      'transfer'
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

  // Daily FM27 Inbox ecosystem (T-2 opponent dossiers, rumours, training notes, contract alerts)
  generateDailyFMInboxNews(state);
  generateProactiveStaffDispatches(state);
  processDailyTakeoverEvents(state);
  resolveStadiumExpansions(state);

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
        `🎙️ 赛前发布会就绪：${preSession.title}`,
        `🎙️ Pre-Match Press Conference Ready`
      ),
      t(
        `距离明日焦点战还剩 24 小时，跟队记者已齐聚发布厅！您可选择亲自出席应对 5 轮提问，或委托助理教练代为出席。`,
        `Kickoff is 24 hours away and journalists have gathered. Attend the 5-question presser yourself or delegate it to your assistant manager.`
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
      { importance: 'breaking' }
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
  if (otherClubs.length >= 2 && activePool.length > 0 && Math.random() < 0.45) {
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
      const fee = Math.round((target.marketValue * (0.95 + Math.random() * 0.2)) / 50_000) * 50_000;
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
  if (h >= 13 && h <= 21 && Math.random() < 0.25) {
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
      const panicFee = Math.round((target.marketValue * (1.08 + Math.random() * 0.2)) / 50_000) * 50_000;
      if (buyer.transferBudget >= panicFee) {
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
          maxAcceptableFee: Math.round((panicFee * 1.25) / 50_000) * 50_000,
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
  } else if (activePool.length > 0 && h < 23 && Math.random() < 0.55) {
    const p = activePool[randInt(0, activePool.length - 1)];
    const pc = p.clubId ? state.clubs[p.clubId] : null;
    const isPitch = Math.random() < 0.45;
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
    advanceDay(state);
    days++;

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
        `近期已与 ${p.name} 谈话过（需间隔14天以上）。`,
        `You spoke with ${pEn} recently (wait at least 14 days).`
      )
    };
  }

  p.talkedOnDay = state.currentDate;
  const manMgmtBonus = state.manager.attributes.manManagement >= 13 ? 3 : 0;

  if (topic === 'praise') {
    p.morale = clamp(p.morale + 7 + manMgmtBonus, 0, 100);
    return {
      ok: true,
      message: t(`${p.name} 非常开心收到主帅的肯定，士气大幅提升！`, `${pEn} was delighted with your praise — morale boosted!`)
    };
  }
  if (topic === 'encourage') {
    p.morale = clamp(p.morale + 5 + manMgmtBonus, 0, 100);
    p.sharpness = clamp(p.sharpness + 4, 0, 100);
    return {
      ok: true,
      message: t(
        `${p.name} 表示会在训练中加倍努力回报主教练的信任！`,
        `${pEn} vowed to work even harder in training to repay your faith!`
      )
    };
  }
  p.squadStatus = '重要轮换';
  p.morale = clamp(p.morale + 8 + manMgmtBonus, 0, 100);
  return {
    ok: true,
    message: t(
      `您向 ${p.name} 承诺了更多出场机会，球员干劲十足！`,
      `You promised ${pEn} more playing time — he is fired up!`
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
      p *= Math.random();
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
          let roll = Math.random() * totalW;
          let scorer = outfieldScorers[0];
          for (let i = 0; i < outfieldScorers.length; i++) {
            roll -= weights[i];
            if (roll <= 0) {
              scorer = outfieldScorers[i];
              break;
            }
          }
          goalCounts.set(scorer.id, (goalCounts.get(scorer.id) ?? 0) + 1);

          if (outfieldScorers.length > 1 && Math.random() < 0.74) {
            const creators = outfieldScorers.filter((p) => p.id !== scorer.id);
            const aWeights = creators.map((p) =>
              p.position === 'MID' ? 3.2 : p.position === 'FWD' ? 2.1 : 1.0
            );
            const totalA = aWeights.reduce((s, w) => s + w, 0);
            let aRoll = Math.random() * totalA;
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
          const jitter = (Math.random() - 0.42) * 0.65;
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
            Math.random() < growthChance
          ) {
            const keys: (keyof Player['attributes'])[] = ['passing', 'dribbling', 'decisions', 'pace', 'stamina'];
            const k = keys[randInt(0, keys.length - 1)];
            yp.attributes[k] = clamp(yp.attributes[k] + 1, 1, 20);
            yp.attrDeltas ??= {};
            yp.attrDeltas[k] = (yp.attrDeltas[k] ?? 0) + 1;
            if (Math.random() < 0.65 && yp.ca < yp.pa) {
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
    const isRareGem = Math.random() < 0.08 + club.facilities.youthLevel * 0.015;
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
        `结合俱乐部声望（${club.reputation}）、青训学院 Lv.${club.facilities.youthLevel} 与球探/青训团队综合评估，本月已于「${reg.label}」筛选出 3 名试训学员供您考察签约。`,
        `Based on club reputation (${club.reputation}), Academy Lv.${club.facilities.youthLevel}, and youth staff evaluations, 3 prospects were scouted from ${regEnMap[reg.id] || reg.label}.`
      ),
      'youth',
      {
        senderName: t('青训主管与球探团队', 'Youth & Scouting Dept.'),
        senderRole: t('月度选材固定汇报', 'Monthly Intake Report'),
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
    (f) => f.competitionId === (userCupCfg?.cupId ?? 'cup_eng') && f.round === 5 && f.played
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
      (f) => f.competitionId === cfg.cupId && f.round === 5 && f.played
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
    p.caMonthlyGain = 0;
    p.caSeasonGain = 0;

    if (p.age >= 31) {
      const oldCA = p.ca;
      const paceDrop = p.age >= 33 ? 1 : Math.random() < 0.65 ? 1 : 0;
      const stamDrop = p.age >= 33 ? 1 : Math.random() < 0.6 ? 1 : 0;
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

    if (p.age >= 37 && Math.random() < 0.65) {
      delete state.players[p.id];
      continue;
    }
    if (p.contractEndSeason < newSeason) {
      if (p.clubId && p.clubId !== state.userClubId) {
        if (Math.random() < 0.78) {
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
        teams: cupInfo.clubIds.slice(0, 32),
        matchDate: getCupDates(newSeason)[0]
      });
    } else {
      newFixtures.push(...generateDomesticCupRound1Fixtures(cupId, cupInfo.name, cupInfo.clubIds, newSeason));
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
  const uclList = takeUnique([...newEuroUCL, ...otherEuro], 36);
  const uelList = takeUnique([...newEuroUEL, ...otherEuro], 36);
  const ueclList = takeUnique([...newEuroUECL, ...otherEuro], 36);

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
      `${userClub.name} 免费签下自由球员 ${player.name}（CA ${player.ca}），周薪 €${wage}，合同 ${years} 年。`,
      `${displayClubName(userClub)} signed free agent ${pEn} (CA ${player.ca}) on ${formatWage(wage)} for ${years} year(s).`
    ),
    'transfer',
    { relatedPlayerIds: [player.id] }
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
  const roleRank: Record<Player['squadStatus'], number> = {
    核心主力: 3,
    重要轮换: 2,
    替补球员: 1,
    未来新星: 0
  };
  const roleDelta = (roleRank[promisedStatus] ?? 1) - (roleRank[player.squadStatus] ?? 1);
  const roleMult = roleDelta > 0 ? Math.max(0.88, 1 - roleDelta * 0.05) : roleDelta < 0 ? Math.min(1.14, 1 + Math.abs(roleDelta) * 0.05) : 1.0;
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
  player.squadStatus = promisedStatus;
  player.contractEndSeason = state.season + years;
  player.morale = clamp(player.morale + 10, 0, 100);
  return {
    ok: true,
    message: t(
      `续约达成！${player.name} 签约 ${years} 年（周薪 ${formatWage(newWage)}${signingBonus > 0 ? `，签字费 ${formatMoney(signingBonus)}` : ''}，定位：${promisedStatus}）！`,
      `Contract renewed! ${pEn} signed for ${years} year(s) (${formatWage(newWage)}${signingBonus > 0 ? `, bonus ${formatMoney(signingBonus)}` : ''}).`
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
  p.morale = clamp(p.morale + 12, 0, 100);
  const firstCount = Object.values(state.players).filter(
    (x) => x.clubId === club.id && getSquadTier(x) === 'first' && x.registeredLeague !== false
  ).length;
  p.registeredLeague = firstCount < 25 || p.age <= 21;
  p.registeredEurope = firstCount < 25 || p.age <= 21;
  addNews(
    state,
    t(`青训提拔：${p.name} 升入一线队`, `Academy Promotion: ${pEn} Called Up to First Team`),
    t(
      `梯队新星 ${p.name}（${p.age}岁，CA ${p.ca}）获正式提拔进入一线队大名单！`,
      `Academy prospect ${pEn} (${p.age}yo, CA ${p.ca}) has been promoted to the senior squad!`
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
        `${p.name} 对 ${targetRole} 已处于卓越胜任状态（熟练度 ${currentProf}%），无需额外改造！`,
        `${pEn} is already natural at ${targetRole} (${currentProf}% proficiency).`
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
  const pairText = `【${halfLbl}】${hName} vs ${aName}`;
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
            `${tItem.bracketHalf === 'lower' ? '[下半区]' : '[上半区]'} ${state.clubs[tItem.homeClubId]?.name ?? tItem.homeClubId} vs ${state.clubs[tItem.awayClubId]?.name ?? tItem.awayClubId}`,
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
  const pairText = `【${halfLbl}】${displayClubName(state.clubs[tie.homeClubId])} vs ${displayClubName(state.clubs[tie.awayClubId])}`;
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
            `${tItem.bracketHalf === 'lower' ? '[下半区]' : '[上半区]'} ${state.clubs[tItem.homeClubId].shortName} vs ${state.clubs[tItem.awayClubId].shortName}`,
            `${tItem.bracketHalf === 'lower' ? '[Lower]' : '[Upper]'} ${displayClubName(state.clubs[tItem.homeClubId], true)} vs ${displayClubName(state.clubs[tItem.awayClubId], true)}`
          )
        )
      }
    );
  }
  return { ok: true, pairText, remaining, completed };
}
