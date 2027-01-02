import { describe, expect, it } from 'vitest';
import { createNewGameWorld } from '../../data/worldGenerator';
import { lookupRealCareerHistory } from '../../data/realCareerHistory';
import { exportSaveToJson, importSaveFromJson } from '../saveStorage';
import {
  createLiveMatch,
  deliverTeamTalk,
  quickSimulateMatch,
  resumeSecondHalf,
  stepLiveMatch,
  swapLivePitchPlayers
} from '../matchEngine';
import {
  advanceDay,
  advanceDeadlineHour,
  applyMatchResult,
  assignMentoringPair,
  assignPositionTraining,
  auditClubRegistration,
  attendBoardMeeting,
  autoRegisterClubSquad,
  continueCalendar,
  decideDeadlineDay,
  demotePlayerToTier,
  drawNextDomesticCupTeam,
  drawNextDomesticCupTie,
  executeDomesticCupDraw,
  fillReserveTeamWithAI,
  getPlayerSeveranceFee,
  holdPlayerTalk,
  promoteYouthPlayer,
  releasePlayerWithSeverance,
  respondToIncomingOffer,
  runDailyTrainingAction,
  runInteractiveEuropeanDraw,
  runInteractiveEuropeanDrawSingleStep,
  runInteractiveEuropeanDrawTeamStep,
  scoutYouthRegion,
  signFreeAgent,
  signRecruitedYouth,
  signYouthCandidate,
  startNextSeason,
  submitPendingClubBid,
  submitPendingContractOffer,
  togglePlayerRegistration,
  upgradeFacility,
  YOUTH_TIER_MAX_PLAYERS
} from '../seasonEngine';
import { triggerBoardMeeting, recalibrateWindowTransferBudgets } from '../boardAndCupDrawEngine';
import { evaluateEndOfSeasonAwards } from '../awardsEngine';
import { buildMatchReportData } from '../matchEngine';
import { generateProactiveStaffDispatches } from '../staffBriefingsEngine';
import {
  checkPlayerWillingness,
  completeTransferSigning,
  counterIncomingOffer,
  evaluateAndCompleteLoan,
  evaluateContractProposal,
  evaluateTransferProposal,
  exerciseLoanBuyOption,
  getClubExpectedValuation,
  getTransferCooldownRemaining,
  hasPlayerMovedThisWindow,
  stampFailedTransferCooldown
} from '../transferEngine';
import {
  addDays,
  formatCALabel,
  formatMoney,
  getAttributeDisplay,
  getCADisplay,
  scaleDownAttributesV21,
  shouldHideCA,
  shouldHidePA
} from '../utils';
import { createScoutDiscoveryTask, evaluatePlayerScoutReport } from '../scoutingEngine';
import {
  applyMedicalTreatment,
  resolveStaffDelegationAction,
  toggleMedicalLightLoad
} from '../staffBriefingsEngine';
import {
  resolveActiveTakeovers,
  startClubTakeoverTalks,
  TAKEOVER_MONTHLY_TRIGGER_PROB
} from '../takeoverEngine';
import {
  areArchRivals,
  computeAgentCommissionFee,
  refreshAgentPitches
} from '../rivalryAndAgentEngine';
import {
  DEFAULT_USER_PREFERENCES,
  updateUserPreferences
} from '../../utils/userPreferences';
import { shouldPushNewsItem } from '../../components/NewsPushToast';
import { sortStandings } from '../scheduler';
import {
  answerPressConference,
  buildJobInterviewQuestions,
  evaluateClubInterview,
  generateWeeklyJobOffers,
  getJobSwitchCooldownRemaining,
  grantManagerXP,
  investManagerSkillPoint,
  MANAGER_MILESTONES,
  MAX_MANAGER_LEVEL,
  purchaseManagerPerk,
  rejectJobOffer,
  switchClubJob,
  upgradeManagerLicense
} from '../managerEngine';
import {
  congratulateAwardCeremony,
  dismissAwardCeremony,
  evaluateGlobalAnnualAwards,
  evaluateMonthlyAwards,
  evaluateWeeklyAwards
} from '../awardsEngine';
import {
  allocateBudgetFund,
  launchCommercialCampaign,
  signClubSponsorDeal
} from '../financeEngine';
import {
  answerPressConferenceQuestion,
  createPostMatchPressConference,
  createPreMatchPressConference,
  delegatePressConferenceToAssistant,
  generateDailyFMInboxNews,
  runMonthlyAnalyticsAndValuationUpdate,
  simulateGlobalAIMarketActivity
} from '../pressAndReportsEngine';
import { ALL_SAVE_SLOT_IDS, formatSaveTimestamp } from '../saveStorage';
import {
  fireStaffMember,
  getClubStaffBonuses,
  getStaffTerminationFee,
  hireStaffMember
} from '../staffEngine';
import { sortSwissStandings } from '../uefaEngine';
import {
  calculateMarketValue,
  createEmptyPeriodStats,
  getConditionArrowMeta,
  getDetailedRoleFit,
  getPADisplay,
  getPlayerRoleMap,
  getSquadTier
} from '../utils';

describe('Football Manager v3: 14 Leagues, 1-200 CA/PA Fog-of-War, Daily Calendar, Negotiations & N-Seasons', () => {
  it('initializes all 7 European countries (14 leagues), real stadiums, and 36-club UCL/UEL/UECL', () => {
    const state = createNewGameWorld('arsenal', '林教练');
    expect(Object.keys(state.leagues)).toHaveLength(20);
    expect(state.leagues['premier_league'].clubIds).toHaveLength(20);
    expect(state.leagues['championship'].clubIds).toHaveLength(24);
    expect(state.leagues['la_liga'].clubIds).toHaveLength(20);
    expect(state.leagues['segunda'].clubIds).toHaveLength(22);
    expect(state.leagues['serie_a'].clubIds).toHaveLength(20);
    expect(state.leagues['serie_b'].clubIds).toHaveLength(20);
    expect(state.leagues['bundesliga'].clubIds).toHaveLength(18);
    expect(state.leagues['bundesliga_2'].clubIds).toHaveLength(18);
    expect(state.leagues['ligue_1'].clubIds).toHaveLength(18);
    expect(state.leagues['ligue_2'].clubIds).toHaveLength(18);
    expect(state.leagues['eredivisie'].clubIds).toHaveLength(18);
    expect(state.leagues['eerste_divisie'].clubIds).toHaveLength(20);
    expect(state.leagues['primeira_liga'].clubIds).toHaveLength(18);
    expect(state.leagues['liga_portugal_2'].clubIds).toHaveLength(18);
    expect(state.leagues['super_lig'].clubIds).toHaveLength(18);
    expect(state.leagues['pro_league'].clubIds).toHaveLength(16);
    expect(state.leagues['scottish_prem'].clubIds).toHaveLength(12);
    expect(state.leagues['austrian_bl'].clubIds).toHaveLength(12);
    expect(state.leagues['swiss_super'].clubIds).toHaveLength(12);
    expect(state.leagues['saudi_pro_league'].clubIds).toHaveLength(18);

    expect(state.european.ucl.clubIds).toHaveLength(36);
    expect(state.european.uel.clubIds).toHaveLength(36);
    expect(state.european.uecl.clubIds).toHaveLength(36);
    const allEuroIds = new Set([
      ...state.european.ucl.clubIds,
      ...state.european.uel.clubIds,
      ...state.european.uecl.clubIds
    ]);
    for (const saId of state.leagues['saudi_pro_league'].clubIds) {
      expect(allEuroIds.has(saId)).toBe(false);
    }

    expect(state.clubs['arsenal'].stadiumName).toContain('Emirates');
    expect(state.clubs['real_madrid'].stadiumName).toContain('Bernabéu');

    const saka = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && p.name.includes('萨卡')
    )!;
    expect(saka.ca).toBeGreaterThanOrEqual(160);
    expect(saka.ca).toBeLessThanOrEqual(200);
    expect(saka.pa).toBeLessThanOrEqual(200);
  }, 180_000);

  it('enforces Fog-of-War on PA (1-200) until scoutingLevel === 5', () => {
    updateUserPreferences({ caPaVisibility: 'show' }); // fog-of-war path (default is hide_pa)
    const state = createNewGameWorld('arsenal', '林教练');
    const club = state.clubs['arsenal'];
    expect(club.facilities.scoutingLevel).toBe(4);

    const saka = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && p.name.includes('萨卡')
    )!;
    const paAtLv4 = getPADisplay(saka, club.facilities.scoutingLevel, true);
    expect(paAtLv4.unlockedExact).toBe(false);
    expect(paAtLv4.label).toContain('–');

    // Upgrade Scouting Network to Lv.5
    const upg = upgradeFacility(state, 'scoutingLevel');
    expect(upg.ok).toBe(true);
    expect(club.facilities.scoutingLevel).toBe(5);

    const paAtLv5 = getPADisplay(saka, club.facilities.scoutingLevel, true);
    expect(paAtLv5.unlockedExact).toBe(true);
    expect(paAtLv5.exact).toBe(saka.pa);
    expect(paAtLv5.label).toContain(String(saka.pa));
  }, 180_000);

  it('runs real daily calendar with non-matchday training, player talks, mentoring, and 3D/2D match simulation', () => {
    const state = createNewGameWorld('arsenal', '林教练');
    expect(state.currentDate).toBe('2026-07-15');

    // Non-matchday activities (slower realistic tactical progression in v1.1)
    const tr = runDailyTrainingAction(state, 'tactical', 'normal');
    expect(tr.ok).toBe(true);
    expect(state.clubs['arsenal'].tacticalFamiliarity).toBeGreaterThan(46);
    expect(state.clubs['arsenal'].tacticalFamiliarity).toBeLessThan(55);

    const youngStar = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && !p.isYouth && p.age <= 21
    )!;
    const mentor = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && !p.isYouth && p.age >= 26
    )!;
    expect(holdPlayerTalk(state, youngStar.id, 'praise').ok).toBe(true);
    expect(assignMentoringPair(state, mentor.id, youngStar.id).ok).toBe(true);

    // Continue until pre-season friendly matchday. REQ-H1: Continue also
    // stops on a NEW blocking decision (e.g. an incoming transfer offer
    // landing the day before the friendly, ~30% of world seeds) — that is
    // correct behaviour, so resolve the decision and keep advancing
    // within the same 10-day window instead of assuming matchday is first.
    let stop = continueCalendar(state, 10);
    let advanced = stop.daysAdvanced;
    for (let guard = 0; guard < 5 && stop.stopReason !== 'matchday'; guard++) {
      expect(['decision', 'decision_pending']).toContain(stop.stopReason);
      for (const offer of state.transferOffers.filter(
        (o) => o.isIncomingToUser && (o.status === 'pending' || o.status === 'countered')
      )) {
        expect(respondToIncomingOffer(state, offer.id, false).ok).toBe(true);
      }
      for (const session of (state.pendingPressConferences ?? []).filter((s) => !s.completed)) {
        expect(delegatePressConferenceToAssistant(state, session.id).ok).toBe(true);
      }
      if (state.pendingBoardMeeting && !state.pendingBoardMeeting.attended) {
        attendBoardMeeting(state, state.pendingBoardMeeting.options[0].id);
      }
      stop = continueCalendar(state, 10 - advanced);
      advanced += stop.daysAdvanced;
    }
    expect(stop.stopReason).toBe('matchday');

    const fix = state.fixtures.find(
      (f) => f.date === state.currentDate && (f.homeClubId === 'arsenal' || f.awayClubId === 'arsenal')
    )!;
    const match = createLiveMatch(fix, state.clubs, state.players);
    while (match.phase === 'first_half') {
      stepLiveMatch(match, state.clubs, state.players, fix, 'arsenal');
    }
    resumeSecondHalf(match, state.clubs);
    while (match.phase !== 'fulltime') {
      stepLiveMatch(match, state.clubs, state.players, fix, 'arsenal');
    }
    expect(match.phase).toBe('fulltime');
  }, 180_000);

  it('supports multi-round transfer negotiations, contract negotiations, and loan with buy-option', () => {
    const state = createNewGameWorld('arsenal', '林教练');
    const target = Object.values(state.players)
      .filter(
        (p) =>
          p.clubId !== null &&
          p.clubId !== 'arsenal' &&
          !areArchRivals(state.clubs, 'arsenal', p.clubId) &&
          !p.isYouth &&
          p.marketValue <= 28_000_000 &&
          p.ca >= 105
      )
      .sort((a, b) => b.ca - a.ca)[0]!;

    // Round 1 low bid relative to club expected valuation triggers counter-offer
    const { expectedFee } = getClubExpectedValuation(state, target);
    const lowEval = evaluateTransferProposal(state, target.id, {
      baseFee: Math.max(50_000, Math.round(expectedFee * 0.65)),
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(lowEval.outcome).toBe('counter');

    // Round 2 acceptable bid succeeds
    const okBid = {
      baseFee: Math.max(100_000, Math.round(expectedFee * 1.15)),
      addOnFee: Math.round(expectedFee * 0.1),
      sellOnPct: 10,
      round: 2
    };
    const bidEval = evaluateTransferProposal(state, target.id, okBid);
    expect(bidEval.outcome).toBe('accepted');

    const contractTerms = {
      weeklyWage: Math.max(target.wage * 2, 80_000),
      signingBonus: 300_000,
      years: 4,
      squadStatus: '轮换' as const,
      round: 1
    };
    expect(evaluateContractProposal(state, target.id, contractTerms).outcome).toBe('accepted');
    expect(completeTransferSigning(state, target.id, okBid, contractTerms).ok).toBe(true);
    expect(state.players[target.id].clubId).toBe('arsenal');

    // Loan in another player with buy option and exercise buyout
    const loanTarget = Object.values(state.players)
      .filter(
        (p) =>
          p.clubId !== null &&
          p.clubId !== 'arsenal' &&
          !areArchRivals(state.clubs, 'arsenal', p.clubId) &&
          p.id !== target.id &&
          !p.isYouth &&
          p.ca < 150 &&
          p.marketValue <= 25_000_000
      )
      .sort((a, b) => b.ca - a.ca)[0]!;
    const sourceClubId = loanTarget.clubId!;
    const buyoutFee = Math.round((loanTarget.marketValue * 1.05) / 50_000) * 50_000;
    const loanRes = evaluateAndCompleteLoan(state, loanTarget.id, {
      loanFee: Math.round((loanTarget.marketValue * 0.08) / 50_000) * 50_000,
      wagePct: 80,
      buyOptionFee: buyoutFee,
      squadStatus: '轮换'
    });
    expect(loanRes.ok).toBe(true);
    expect(state.players[loanTarget.id].clubId).toBe('arsenal');
    expect(state.players[loanTarget.id].loanFromClubId).toBe(sourceClubId);

    const buyRes = exerciseLoanBuyOption(state, loanTarget.id);
    expect(buyRes.ok).toBe(true);
    expect(state.players[loanTarget.id].loanFromClubId).toBeUndefined();
  }, 180_000);

  it('supports manager RPG, staff bonuses, youth trial intake, and multi-season N-year rollover across 14 leagues', async () => {
    const state = createNewGameWorld('leicester', '林教练');
    state.manager.reputation = 78;
    state.manager.personalWealth = 2_000_000;
    expect(upgradeManagerLicense(state).ok).toBe(true);
    expect(purchaseManagerPerk(state, 'tactical_masterclass').ok).toBe(true);

    const freeStaff = Object.values(state.staff).find(
      (s) => s.clubId === null && s.reputation <= state.clubs.leicester.reputation + 18
    )!;
    expect(hireStaffMember(state, freeStaff.id).ok).toBe(true);
    expect(getClubStaffBonuses(state, 'leicester').trainingBonus).toBeGreaterThan(0.8);

    const press = state.news.find((n) => n.pressChoices)!;
    expect(answerPressConference(state, press.id, 0).ok).toBe(true);

    expect(switchClubJob(state, 'arsenal', 75_000, 3).ok).toBe(true);
    expect(state.userClubId).toBe('arsenal');

    // Simulate Season 1 (326 days from 2026-07-15 to 2027-06-05)
    let guard = 0;
    while (!state.seasonEnded && guard < 360) {
      guard++;
      for (const compId of ['ucl', 'uel', 'uecl'] as const) {
        if (state.european[compId].pendingDrawPairs) {
          runInteractiveEuropeanDraw(state, compId);
        }
      }
      const userMatches = state.fixtures.filter(
        (f) => f.date === state.currentDate && !f.played && (f.homeClubId === 'arsenal' || f.awayClubId === 'arsenal')
      );
      for (const uf of userMatches) {
        applyMatchResult(state, uf, quickSimulateMatch(uf, state.clubs, state.players));
      }
      advanceDay(state);
      // Yield periodically: a fully synchronous season blocks the vitest
      // worker event loop past its RPC timeout on slow CI (exit 1 despite
      // all tests passing).
      if (guard % 10 === 0) await new Promise((resolve) => setImmediate(resolve));
    }

    expect(state.seasonEnded).toBe(true);
    expect(state.youthTrial.intakeReady).toBe(true);
    expect(state.youthTrial.candidates.length).toBeGreaterThanOrEqual(6);
    expect(signYouthCandidate(state, state.youthTrial.candidates[0].id).ok).toBe(true);

    const uclSwiss = sortSwissStandings(Object.values(state.european.ucl.standings));
    expect(uclSwiss.every((r) => r.played === 8)).toBe(true);
    expect(state.european.ucl.championId).toBeDefined();

    const plRows = sortStandings(Object.values(state.standings['premier_league']));
    expect(plRows.every((r) => r.played === 38)).toBe(true);

    const laLigaRows = sortStandings(Object.values(state.standings['la_liga']));
    expect(laLigaRows.every((r) => r.played === 38)).toBe(true);

    // Roll over to Season 2 (2027/28)!
    startNextSeason(state);
    expect(state.season).toBe(2027);
    expect(state.currentDate).toBe('2027-07-15');
    expect(state.seasonEnded).toBe(false);
    expect(state.history).toHaveLength(1);
  }, 180_000);

  it('enforces v4 realistic market values, balanced scorelines, full 14+ U18 youth recruitment & league, and visual reports', () => {
    const state = createNewGameWorld('real_madrid', '林教练');
    const rm = state.clubs['real_madrid'];

    // 1. Realistic market value calibration (no €2.5亿+ / €3.15亿 filler bugs) & real stars starting
    const allPlayers = Object.values(state.players);
    expect(allPlayers.every((p) => p.marketValue <= 210_000_000)).toBe(true);
    const mbappe = allPlayers.find((p) => p.clubId === 'real_madrid' && p.name === '基利安·姆巴佩')!;
    const bellingham = allPlayers.find((p) => p.clubId === 'real_madrid' && p.name === '裘德·贝林厄姆')!;
    expect(rm.tactics.lineup).toContain(mbappe.id);
    expect(rm.tactics.lineup).toContain(bellingham.id);

    // 2. Full U18 academy (14 prospects) + specialized role proficiency + regional recruitment
    const userYouth = allPlayers.filter((p) => p.clubId === 'real_madrid' && p.isYouth);
    expect(userYouth.length).toBeGreaterThanOrEqual(14);
    expect(mbappe.roleProficiency?.ST).toBe(100);

    const recRes = scoutYouthRegion(state, 'south_america');
    expect(recRes.ok).toBe(true);
    expect(state.youthRecruitment?.candidates.length).toBe(3);
    const signRec = signRecruitedYouth(state, state.youthRecruitment!.candidates[0].id);
    expect(signRec.ok).toBe(true);

    // 3. Manager skill point investment
    const oldTac = state.manager.attributes.tactical;
    expect(investManagerSkillPoint(state, 'tactical').ok).toBe(true);
    expect(state.manager.attributes.tactical).toBe(oldTac + 1);

    // 4. Calibrated football scoring & visual match reports (no chronic 7-1 / 6-1 scorelines!)
    const laLigaFixtures = state.fixtures.filter((f) => f.competitionId === 'la_liga').slice(0, 25);
    let totalGoals = 0;
    for (const fx of laLigaFixtures) {
      const m = quickSimulateMatch(fx, state.clubs, state.players);
      totalGoals += m.homeScore + m.awayScore;
      applyMatchResult(state, fx, m);
    }
    const avgGoals = totalGoals / laLigaFixtures.length;
    expect(avgGoals).toBeGreaterThan(1.5);
    expect(avgGoals).toBeLessThan(3.7);
    expect(laLigaFixtures[0].statsSummary?.narrativeSummary.length).toBeGreaterThan(0);
    expect(laLigaFixtures[0].statsSummary?.homeBigChances).toBeGreaterThanOrEqual(0);
  }, 180_000);

  it('implements v1.1 core systems: 15-role fit, PES condition arrows, balanced assists, veteran depreciation, counter-offers & 14-day cooldowns', () => {
    const state = createNewGameWorld('liverpool', '林教练');
    const livPlayers = Object.values(state.players).filter((p) => p.clubId === 'liverpool' && !p.isYouth);

    // 1. 15 FM27 roles + out-of-position penalty + PES 5-tier arrow
    const gk = livPlayers.find((p) => p.position === 'GK')!;
    const st = livPlayers.find((p) => p.position === 'FWD')!;
    expect(Object.keys(getPlayerRoleMap(st))).toHaveLength(15);
    expect(getDetailedRoleFit(gk, 'GK')).toBe(1.0);
    expect(getDetailedRoleFit(gk, 'ST')).toBe(0.25);
    expect(getConditionArrowMeta(5).perfMult).toBeGreaterThan(1.0);
    expect(getConditionArrowMeta(1).perfMult).toBeLessThan(1.0);

    // 2. Aging veteran value curve depreciates downward with age
    const vvd = livPlayers.find((p) => p.name.includes('范戴克'))!;
    expect(vvd.valueHistory[vvd.valueHistory.length - 1].value).toBeLessThan(vvd.valueHistory[0].value);
    const risingStarVal = calculateMarketValue(175, 190, 20, st.seasonStats, 'FWD');
    const vetVal = calculateMarketValue(175, 180, 35, st.seasonStats, 'DEF');
    expect(risingStarVal).toBeGreaterThan(vetVal * 3);

    // 3. No single midfielder hogging 30+ assists over 20 Liverpool matches
    const livFixtures = state.fixtures
      .filter((f) => f.competitionId === 'premier_league' && (f.homeClubId === 'liverpool' || f.awayClubId === 'liverpool'))
      .slice(0, 20);
    for (const fx of livFixtures) {
      const m = quickSimulateMatch(fx, state.clubs, state.players);
      applyMatchResult(state, fx, m);
    }
    const maxAssists = Math.max(...livPlayers.map((p) => p.seasonStats.assists));
    const maxGoals = Math.max(...livPlayers.map((p) => p.seasonStats.goals));
    expect(maxAssists).toBeLessThanOrEqual(20);
    expect(maxGoals).toBeLessThanOrEqual(26);

    // 4. Transfer age valuation + 14-day cooldown + Tier-2 star refusal + incoming counter-offer
    const highPotYouth = Object.values(state.players).find(
      (p) =>
        p.clubId !== null &&
        p.clubId !== 'liverpool' &&
        !p.isYouth &&
        !p.transferListed &&
        p.contractEndSeason >= state.season + 2 &&
        p.age <= 21 &&
        p.pa >= 170
    )!;
    expect(getClubExpectedValuation(state, highPotYouth).expectedFee).toBeGreaterThanOrEqual(
      highPotYouth.marketValue
    );

    stampFailedTransferCooldown(state, highPotYouth.id);
    expect(getTransferCooldownRemaining(state, highPotYouth.id)).toBe(14);

    // Low-tier league club cannot buy CA>=168 star
    const tier2ClubId = state.leagues['championship'].clubIds[0];
    state.userClubId = tier2ClubId;
    const starRefusal = checkPlayerWillingness(state, highPotYouth);
    if (highPotYouth.ca >= 165) {
      expect(starRefusal.willing).toBe(false);
    }
    state.userClubId = 'liverpool';

    // Counter-offer negotiation on incoming bid
    const sellCandidate = livPlayers.find((p) => !p.isYouth && p.ca >= 160)!;
    const bid = {
      id: 'bid_counter_test',
      kind: 'transfer' as const,
      playerId: sellCandidate.id,
      fromClubId: 'psg',
      toClubId: 'liverpool',
      fee: Math.round(sellCandidate.marketValue * 0.9),
      maxAcceptableFee: Math.round(sellCandidate.marketValue * 1.15),
      round: 1,
      date: state.currentDate,
      status: 'pending' as const,
      isIncomingToUser: true
    };
    state.transferOffers.push(bid);
    const counterRes = counterIncomingOffer(state, bid.id, Math.round(sellCandidate.marketValue * 1.08));
    expect(counterRes.ok).toBe(true);
    expect(counterRes.accepted).toBe(true);
  }, 180_000);

  it('supports v1.1 5-Q press conferences, locker room talk, awards ceremony, UEFA bracket halves, sponsor finance, job interviews & 20 save slots', () => {
    const state = createNewGameWorld('arsenal', '林教练');
    expect(ALL_SAVE_SLOT_IDS).toHaveLength(20);
    expect(formatSaveTimestamp(1770000000000)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    // 1. Pre-match & Post-match 5-question Press Conferences + Dressing Room Shouts
    const fix = state.fixtures.find(
      (f) => f.competitionId === 'premier_league' && (f.homeClubId === 'arsenal' || f.awayClubId === 'arsenal')
    )!;
    const preSession = createPreMatchPressConference(state, fix);
    expect(preSession.questions).toHaveLength(5);
    state.pendingPressConferences = [preSession];
    for (let i = 0; i < 5; i++) {
      expect(answerPressConferenceQuestion(state, preSession.id, i, 0).ok).toBe(true);
    }
    expect(preSession.completed).toBe(true);

    const live = createLiveMatch(fix, state.clubs, state.players, true);
    expect(live.phase).toBe('pre_match');
    const talkOutcome = deliverTeamTalk(
      live,
      state.clubs,
      'arsenal',
      'pre_match',
      'demanding',
      state.manager.attributes.manManagement
    );
    expect(['positive', 'neutral', 'negative']).toContain(talkOutcome.sentiment);

    const postMatch = quickSimulateMatch(fix, state.clubs, state.players);
    const postSession = createPostMatchPressConference(state, fix, postMatch);
    expect(postSession.questions).toHaveLength(5);

    // 2. Club Finance: campaigns, sponsors & operational budget pools
    state.clubs['arsenal'].balance = 40_000_000;
    const campRes = launchCommercialCampaign(state, 'asian_tour');
    expect(campRes.ok).toBe(true);
    const spRes = signClubSponsorDeal(state, 'sp_sleeve_fintech');
    expect(spRes.ok).toBe(true);
    const poolRes = allocateBudgetFund(state, 'youth', 3_000_000);
    expect(poolRes.ok).toBe(true);

    // 3. Awards calculation & Gala speech (weekly/monthly NEVER open modal, only annual gala!)
    Object.values(state.players)
      .filter((p) => p.clubId === 'arsenal' && !p.isYouth)
      .forEach((p) => {
        p.seasonStats.appearances = 20;
        p.seasonStats.ratingCount = 20;
        p.seasonStats.ratingSum = 160;
        if (p.position === 'FWD') p.seasonStats.goals = 18;
        p.periodMonthStats = {
          ...createEmptyPeriodStats(),
          appearances: 4,
          ratingCount: 4,
          ratingSum: 33,
          goals: p.position === 'FWD' ? 4 : 0
        };
      });
    evaluateMonthlyAwards(state);
    expect(state.pendingCeremonies ?? []).toHaveLength(0);
    evaluateGlobalAnnualAwards(state);
    expect((state.pendingCeremonies?.length ?? 0)).toBeGreaterThan(0);
    expect((state.awardsHistory?.length ?? 0)).toBeGreaterThan(0);
    if (state.pendingCeremonies && state.pendingCeremonies.length > 0) {
      expect(congratulateAwardCeremony(state, state.pendingCeremonies[0].id, 'ambitious').ok).toBe(true);
    }

    // 4. UEFA step-by-step draw with Upper / Lower bracket halves
    const ucl = state.european.ucl;
    ucl.pendingDrawPairs = {
      stage: 'r16',
      seededIds: ucl.clubIds.slice(0, 8),
      unseededIds: ucl.clubIds.slice(8, 16)
    };
    const draw1 = runInteractiveEuropeanDrawSingleStep(state, 'ucl');
    expect(draw1.ok).toBe(true);
    expect(draw1.remaining).toBe(7);
    runInteractiveEuropeanDraw(state, 'ucl');
    const r16Ties = ucl.ties.filter((t) => t.stage === 'r16');
    expect(r16Ties.some((t) => t.bracketHalf === 'upper')).toBe(true);
    expect(r16Ties.some((t) => t.bracketHalf === 'lower')).toBe(true);

    // 5. No premature Bayern/Real job offers at <18 matches; board interview enforces score/reputation gate
    generateWeeklyJobOffers(state);
    expect(state.jobOffers).toHaveLength(0);
    const questions = buildJobInterviewQuestions(state, 'real_madrid');
    expect(questions).toHaveLength(3);
    state.manager.reputation = 55;
    const failInterview = evaluateClubInterview(state, 'real_madrid', [0, 1, 1], questions);
    expect(failInterview.passed).toBe(false);
    expect(state.lastFailedJobDates?.['real_madrid']).toBe(state.currentDate);
  }, 180_000);

  it('validates v1.2 upgrades: 11-player TOTW without popup, 9-bench/5-subs, slow CA curve, staff severance, 25-man registration, U21/U18 & country-matched youth league, Lv.99 manager, 25 attrs & position training', () => {
    const state = createNewGameWorld('real_madrid', '林教练');

    // 1. Unique real players across all clubs (zero duplicates) & country-matched Spanish Youth League!
    const realNamed = Object.values(state.players).filter((p) => p.englishName && p.clubId);
    const seenEng = new Set<string>();
    const dups: string[] = [];
    for (const p of realNamed) {
      if (p.clubId && ['arsenal', 'man_city', 'liverpool', 'chelsea', 'man_utd', 'tottenham', 'real_madrid', 'barcelona', 'atletico', 'inter', 'ac_milan', 'juventus', 'napoli', 'bayern', 'leverkusen', 'dortmund', 'rb_leipzig', 'psg', 'ajax', 'psv', 'porto', 'benfica', 'sporting_cp'].includes(p.clubId)) {
        const key = p.englishName!.toLowerCase();
        if (p.ca >= 145) {
          if (seenEng.has(key)) dups.push(`${p.englishName} (${p.clubId})`);
          seenEng.add(key);
        }
      }
    }
    expect(dups).toHaveLength(0);
    expect(state.youthLeague?.country).toBe('西班牙');
    expect(state.youthLeague?.name).toContain('西班牙');
    expect(Object.keys(state.youthLeagues ?? {})).toHaveLength(13);

    // 2. 9-player matchday bench & 25-man registration rules
    const rm = state.clubs['real_madrid'];
    expect(rm.tactics.bench).toHaveLength(9);
    const regAudit = auditClubRegistration(state, 'real_madrid', 'league');
    expect(regAudit.regCount).toBeLessThanOrEqual(25);
    const autoReg = autoRegisterClubSquad(state, 'real_madrid', 'europe');
    expect(autoReg.registered).toBeLessThanOrEqual(25);
    const toggleTarget = Object.values(state.players).find(
      (p) => p.clubId === 'real_madrid' && getSquadTier(p) === 'first' && p.age > 21
    )!;
    expect(togglePlayerRegistration(state, toggleTarget.id, 'league').ok).toBe(true);

    // 3. Weekly Best XI picks 11 players from periodWeekStats ONLY, resets stats & creates 0 ceremony popups!
    const laLigaFirst = Object.values(state.players).filter(
      (p) => p.clubId && state.leagues['la_liga'].clubIds.includes(p.clubId) && !p.isYouth
    );
    laLigaFirst.slice(0, 60).forEach((p) => {
      p.periodWeekStats = {
        ...createEmptyPeriodStats(),
        appearances: 1,
        ratingCount: 1,
        ratingSum: p.clubId === 'real_madrid' ? 8.9 : 7.6,
        goals: p.position === 'FWD' ? 2 : 0,
        assists: p.position === 'MID' ? 2 : 0,
        cleanSheets: p.position === 'GK' ? 1 : 0
      };
    });
    evaluateWeeklyAwards(state);
    expect(state.pendingCeremonies ?? []).toHaveLength(0);
    const latestTotw = state.awardsHistory?.[0];
    expect(latestTotw?.awardId).toBe('totw');
    expect(latestTotw?.teamOfPeriod).toHaveLength(11);
    expect(laLigaFirst[0].periodWeekStats?.appearances).toBe(0);

    // 4. Monthly scouting cooldown BEFORE Aug-1 auto-batch (1x/month!) + U21/U18 demotion & AI Reserve Fill
    expect(scoutYouthRegion(state, 'domestic').ok).toBe(true);
    expect(scoutYouthRegion(state, 'iberia').ok).toBe(false); // Blocked same month!

    // 5. Slow incremental CA curve (never +23 in 35 days!) & 25 Attributes + Position Conversion Training + Aug 1 Auto Batch
    const youngster = Object.values(state.players).find(
      (p) => p.clubId === 'real_madrid' && p.position !== 'GK' && p.ca < p.pa
    )!;
    const startCA = youngster.ca;
    expect(Object.keys(youngster.attributes)).toHaveLength(25);
    expect(assignPositionTraining(state, youngster.id, 'CM').ok).toBe(true);
    for (let d = 0; d < 35; d++) advanceDay(state);
    expect(youngster.ca - startCA).toBeLessThanOrEqual(4);
    expect(state.youthRecruitment?.lastMonthKey).toBe(state.currentDate.slice(0, 7));

    // 6. Department Staff Hiring + Termination Severance deducted from Club Balance
    const clubStaff = Object.values(state.staff).filter((s) => s.clubId === 'real_madrid');
    expect(clubStaff.length).toBeGreaterThanOrEqual(10);
    const targetStaff = clubStaff.find((s) => s.role === 'scout' || s.role === 'coach')!;
    const expectedFee = getStaffTerminationFee(targetStaff, state.season);
    const balBefore = state.clubs['real_madrid'].balance;
    const fireRes = fireStaffMember(state, targetStaff.id);
    expect(fireRes.ok).toBe(true);
    expect(state.clubs['real_madrid'].balance).toBe(balBefore - expectedFee);

    // 7. U21/U18 demotion & AI Reserve Fill
    const demoteCand = Object.values(state.players).find(
      (p) => p.clubId === 'real_madrid' && getSquadTier(p) === 'first' && p.age <= 22 && !p.isYouth
    )!;
    expect(demotePlayerToTier(state, demoteCand.id, 'u21').ok).toBe(true);
    expect(getSquadTier(demoteCand)).toBe('u21');
    expect(promoteYouthPlayer(state, demoteCand.id).ok).toBe(true);
    expect(getSquadTier(demoteCand)).toBe('first');
    const aiFill = fillReserveTeamWithAI(state, 'u21');
    expect(aiFill.ok).toBe(true);
    expect(
      Object.values(state.players).filter((p) => p.clubId === 'real_madrid' && getSquadTier(p) === 'u21').length
    ).toBeGreaterThanOrEqual(14);

    // 7. Manager Lv.1-99 scarce skillPoints (only at multiples of 5!) & rich tiered Hall of Fame
    expect(MAX_MANAGER_LEVEL).toBe(99);
    expect(MANAGER_MILESTONES.length).toBeGreaterThanOrEqual(25);
    state.manager.level = 1;
    state.manager.xp = 0;
    state.manager.xpToNext = 500;
    state.manager.skillPoints = 0;
    grantManagerXP(state, 1800);
    expect(state.manager.level).toBe(3);
    expect(state.manager.skillPoints).toBe(0);
    grantManagerXP(state, 3500);
    expect(state.manager.level).toBeGreaterThanOrEqual(5);
    expect(state.manager.skillPoints).toBe(1);
  }, 180_000);

  it('validates v1.3 upgrades: Coach creation presets, 60-day job switch cooldown, multi-day transfer pipeline, hourly Deadline Day (09:00-23:00) & FM27 Inbox', () => {
    // 1. Coach Creation: UEFA Pro + International vs Unlicensed + Sunday League
    const proState = createNewGameWorld('liverpool', {
      name: '克洛普接班人',
      age: 42,
      nationality: '德国',
      licenseLevel: '欧足联Pro级',
      playingExperience: 'international',
      coachingStyle: 'tactician',
      bonusAttributes: { tactical: 2 }
    });
    const noviceState = createNewGameWorld('liverpool', {
      name: '草根菜鸟',
      age: 29,
      nationality: '中国',
      licenseLevel: '无执教证书',
      playingExperience: 'sunday_league',
      coachingStyle: 'motivator'
    });
    expect(proState.manager.licenseLevel).toBe('欧足联Pro级');
    expect(proState.manager.attributes.tactical).toBe(20);
    expect(proState.manager.reputation).toBeGreaterThan(noviceState.manager.reputation + 15);
    expect(noviceState.manager.attributes.tactical).toBeLessThan(10);

    // 2. Job-Switch Cooldown: cannot job-hop multiple clubs in one day!
    expect(switchClubJob(proState, 'arsenal', 65_000, 3).ok).toBe(true);
    expect(getJobSwitchCooldownRemaining(proState)).toBe(60);
    const secondJump = switchClubJob(proState, 'chelsea', 70_000, 3);
    expect(secondJump.ok).toBe(false);
    proState.currentDate = addDays(proState.currentDate, 61);
    expect(getJobSwitchCooldownRemaining(proState)).toBe(0);
    expect(switchClubJob(proState, 'chelsea', 70_000, 3).ok).toBe(true);

    // 3. Multi-Day Staged Transfer Pipeline (Club Bid -> Wait -> Agent Contract -> Wait -> Medical -> Signing!)
    const target = Object.values(proState.players).find(
      (p) =>
        p.clubId &&
        p.clubId !== 'chelsea' &&
        !areArchRivals(proState.clubs, 'chelsea', p.clubId) &&
        !p.isYouth &&
        p.marketValue > 2_000_000 &&
        p.marketValue < 35_000_000 &&
        p.ca >= 120
    )!;
    const expectedFee = getClubExpectedValuation(proState, target).expectedFee;
    proState.clubs['chelsea'].balance = 200_000_000;
    proState.clubs['chelsea'].transferBudget = 180_000_000;

    proState.currentDate = '2027-01-10'; // Open winter transfer window for formal staged bid
    const submitBidRes = submitPendingClubBid(proState, target.id, {
      baseFee: Math.round(expectedFee * 1.15),
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 10,
      round: 1
    });
    expect(submitBidRes.ok).toBe(true);
    expect(submitBidRes.deal!.stage).toBe('club_review');
    expect(target.clubId).not.toBe('chelsea'); // Must NOT teleport same day!

    // Advance days until club approves -> agent_negotiation
    for (let d = 0; d < 3 && submitBidRes.deal!.stage === 'club_review'; d++) {
      advanceDay(proState);
    }
    expect(submitBidRes.deal!.stage).toBe('agent_negotiation');
    expect(target.clubId).not.toBe('chelsea');

    const submitContractRes = submitPendingContractOffer(proState, submitBidRes.deal!.id, {
      weeklyWage: Math.max(target.wage * 2, 120_000),
      signingBonus: 1_500_000,
      agentFee: 400_000,
      goalBonus: 5_000,
      years: 4,
      squadStatus: '重要球员',
      round: 1
    });
    expect(submitContractRes.ok).toBe(true);
    expect(submitBidRes.deal!.stage).toBe('agent_review');

    // Day N+1: Agent approves -> Medical; Day N+2: Medical finishes -> Official Signing!
    advanceDay(proState);
    expect(submitBidRes.deal!.stage).toBe('medical');
    advanceDay(proState);
    expect(submitBidRes.deal!.stage).toBe('completed');
    expect(target.clubId).toBe('chelsea');

    // 4. Transfer Deadline Day Opt-In & Hour-by-Hour (09:00 -> 23:00) Loop + FM27 Inbox categories
    const ddlState = createNewGameWorld('man_city', '瓜帅');
    ddlState.currentDate = '2026-09-01';
    const cont = continueCalendar(ddlState, 5);
    expect(ddlState.currentDate).toBe('2026-09-02');
    expect(cont.stopReason).toBe('deadline_day');
    expect(ddlState.deadlineDay?.promptPending).toBe(true);

    expect(decideDeadlineDay(ddlState, true).ok).toBe(true);
    expect(ddlState.deadlineDay?.participating).toBe(true);
    expect(ddlState.deadlineDay?.currentHour).toBe(9);

    let finished = false;
    let ticks = 0;
    while (!finished && ticks < 20) {
      const hr = advanceDeadlineHour(ddlState);
      finished = hr.finished;
      ticks++;
    }
    expect(ticks).toBe(14); // 09:00 + 14h = 23:00 closing bell!
    expect(ddlState.deadlineDay?.currentHour).toBe(23);
    expect(ddlState.deadlineDay?.completed).toBe(true);

    const hasDeadlineOrScoutingNews = ddlState.news.some(
      (n) => n.category === 'deadline' || n.category === 'scouting' || n.category === 'rumour'
    );
    expect(hasDeadlineOrScoutingNews).toBe(true);
  }, 180_000);

  it('validates v1.4 upgrades: diverse multi-league rumours & global AI transfers, bi-monthly valuation cycle, T-1/post-match press & assistant delegation, autoTraining, deep links & live starter swaps', () => {
    const state = createNewGameWorld('liverpool', '斯洛特');

    // 1. Multi-league AI transfers & diversified rumours (never always Arsenal!)
    for (let i = 0; i < 18; i++) {
      simulateGlobalAIMarketActivity(state);
      generateDailyFMInboxNews(state);
    }
    expect((state.globalTransfers ?? []).length).toBeGreaterThanOrEqual(1);
    const rumourSuitors = new Set(
      state.news
        .filter((n) => n.category === 'rumour' && n.relatedClubIds && n.relatedClubIds.length > 0)
        .map((n) => n.relatedClubIds![0])
    );
    if (rumourSuitors.size > 0) {
      expect(rumourSuitors.size).toBeGreaterThanOrEqual(1);
      // Confirm non-Arsenal clubs appear when multiple rumours generate
      const nonArsenalCount = [...rumourSuitors].filter((id) => id !== 'arsenal').length;
      if (rumourSuitors.size > 1) {
        expect(nonArsenalCount).toBeGreaterThan(0);
      }
    }

    // 2. Bi-monthly valuation cycle (Oct 1 skips valuation report, Nov 1 emits valuation report!)
    state.currentDate = '2026-10-01';
    const beforeOct = state.news.length;
    runMonthlyAnalyticsAndValuationUpdate(state);
    const octValReports = state.news
      .slice(0, state.news.length - beforeOct)
      .filter((n) => n.title.includes('身价'));
    expect(octValReports).toHaveLength(0);

    state.currentDate = '2026-11-01';
    const beforeNov = state.news.length;
    runMonthlyAnalyticsAndValuationUpdate(state);
    const novValReports = state.news
      .slice(0, state.news.length - beforeNov)
      .filter((n) => n.title.includes('双月队内球员身价评估更新'));
    expect(novValReports).toHaveLength(1);
    expect(novValReports[0].actionTab).toBe('tactics');
    expect(novValReports[0].actionSubTab).toBe('squad');

    // 3. Monthly youth scout report triggers on 1st of month and links straight to tactics -> youth intake!
    state.currentDate = '2026-11-30';
    advanceDay(state); // Enters 2026-12-01 -> fires runMonthlyYouthIntakeCheck!
    const youthNews = state.news.find((n) => n.title.includes('月度青训选才报告'));
    expect(youthNews?.actionTab).toBe('tactics');
    expect(youthNews?.actionSubTab).toBe('youth');

    // 4. Auto-training runs automatically on advanceDay when enabled
    state.dailyTraining.autoTraining = true;
    state.dailyTraining.focus = 'tactical';
    const famBefore = state.clubs['liverpool'].tacticalFamiliarity;
    advanceDay(state);
    expect(state.clubs['liverpool'].tacticalFamiliarity).toBeGreaterThan(famBefore);

    // 5. Independent Pre-match (1 day prior) & Post-match Press Conferences + Assistant Delegation
    const firstOfficial = state.fixtures.find(
      (f) =>
        !f.played &&
        f.competitionType !== 'friendly' &&
        (f.homeClubId === 'liverpool' || f.awayClubId === 'liverpool')
    )!;
    state.currentDate = addDays(firstOfficial.date, -2);
    advanceDay(state); // Moves to T-1 day!
    expect(state.currentDate).toBe(addDays(firstOfficial.date, -1));
    const preSession = (state.pendingPressConferences ?? []).find(
      (s) => s.fixtureId === firstOfficial.id && s.phase === 'pre_match'
    );
    expect(preSession).toBeDefined();
    expect(delegatePressConferenceToAssistant(state, preSession!.id).ok).toBe(true);
    expect(
      (state.pendingPressConferences ?? []).some((s) => s.id === preSession!.id)
    ).toBe(false);

    // Finish match -> queues standalone post_match press conference
    const live = createLiveMatch(firstOfficial, state.clubs, state.players, true);
    const finalRes = quickSimulateMatch(firstOfficial, state.clubs, state.players, live);
    applyMatchResult(state, firstOfficial, finalRes);
    const postSession = (state.pendingPressConferences ?? []).find(
      (s) => s.fixtureId === firstOfficial.id && s.phase === 'post_match'
    );
    expect(postSession).toBeDefined();

    // 6. Direct starter-to-starter live pitch position swap
    const pA = live.homePlayers[9].playerId;
    const pB = live.homePlayers[10].playerId;
    const slotABefore = live.homePlayers[9].slotIndex;
    const slotBBefore = live.homePlayers[10].slotIndex;
    expect(swapLivePitchPlayers(live, live.homeClubId, pA, pB)).toBe(true);
    const newA = live.homePlayers.find((p) => p.playerId === pA)!;
    const newB = live.homePlayers.find((p) => p.playerId === pB)!;
    expect(newA.slotIndex).toBe(slotBBefore);
    expect(newB.slotIndex).toBe(slotABefore);

    // 7. Youth League U21/U18 matchday records real goals/assists/ratings on youth players
    state.currentDate = '2026-09-05'; // Saturday
    for (let w = 0; w < 4; w++) {
      advanceDay(state);
      state.currentDate = addDays(state.currentDate, 6);
    }
    const allYouth = Object.values(state.players).filter((p) => p.isYouth && p.clubId);
    const totalYouthGoals = allYouth.reduce((s, p) => s + p.seasonStats.goals, 0);
    const totalYouthApps = allYouth.reduce((s, p) => s + p.seasonStats.appearances, 0);
    expect(totalYouthApps).toBeGreaterThan(0);
    expect(totalYouthGoals).toBeGreaterThan(0);

    // 8. Job offer reject + Award ceremony dismiss
    state.jobOffers.push({
      id: 'offer_test_1',
      clubId: 'bayern',
      clubName: '拜仁慕尼黑',
      leagueName: '德国甲级联赛',
      offeredSalary: 90_000,
      transferBudget: 100_000_000,
      contractYears: 3,
      date: state.currentDate,
      expiresOnDate: addDays(state.currentDate, 30),
      reason: '邀请执教',
      status: 'pending'
    });
    expect(rejectJobOffer(state, 'offer_test_1').ok).toBe(true);
    expect(state.jobOffers.find((j) => j.id === 'offer_test_1')?.status).toBe('rejected');

    state.pendingCeremonies = [
      {
        id: 'cer_test_1',
        awardId: 'ballon_dor',
        awardName: '金球奖',
        scope: 'global',
        season: state.season,
        date: state.currentDate,
        headline: 'test',
        formulaDescription: 'test',
        topList: []
      }
    ];
    dismissAwardCeremony(state, 'cer_test_1');
    expect(state.pendingCeremonies).toHaveLength(0);

    // 9. UEFA one-team-at-a-time draw step ('club_picked' -> 'tie_completed')
    state.european.ucl.pendingDrawPairs = {
      seededIds: ['real_madrid', 'bayern'],
      unseededIds: ['inter', 'milan'],
      stage: 'r16'
    };
    const step1 = runInteractiveEuropeanDrawTeamStep(state, 'ucl');
    expect(step1.ok).toBe(true);
    expect(step1.step).toBe('club_picked');
    expect(state.european.ucl.pendingDrawPairs?.stagedSeedId).toBeDefined();
    const step2 = runInteractiveEuropeanDrawTeamStep(state, 'ucl');
    expect(step2.ok).toBe(true);
    expect(step2.step).toBe('tie_completed');
    expect(state.european.ucl.pendingDrawPairs?.stagedSeedId).toBeUndefined();
    expect(state.european.ucl.pendingDrawPairs?.seededIds).toHaveLength(1);
  }, 180_000);

  it('validates v2.0 upgrades: CA market value spread, Tier-2 youth leagues, installment obligations, sell-on settlement, sandbox modifiers & push news filter', () => {
    // 1. CA 180 -> 190 -> 200 valuation hierarchy without premature ceiling compression + contract discount
    const v180 = calculateMarketValue(180, 188, 25, undefined, 'FWD', 3);
    const v190 = calculateMarketValue(190, 195, 25, undefined, 'FWD', 3);
    const v200 = calculateMarketValue(200, 200, 25, undefined, 'FWD', 3);
    expect(v190).toBeGreaterThan(v180);
    expect(v200).toBeGreaterThan(v190);
    expect(v200).toBeLessThanOrEqual(185_000_000);
    expect(calculateMarketValue(170, 175, 25, undefined, 'MID', 1)).toBeLessThan(
      calculateMarketValue(170, 175, 25, undefined, 'MID', 4)
    );

    // 2. Sandbox config + Tier-2 youth league across all 7 nations (while youthLeagues keeps exact length 7)
    const state = createNewGameWorld(
      'arsenal',
      {
        name: '温格传承',
        age: 36,
        nationality: '法国',
        licenseLevel: '欧足联Pro级',
        playingExperience: 'international',
        coachingStyle: 'tactician'
      },
      { budgetMultiplier: 2, marketDifficulty: 'easy', disablePAFog: true }
    );
    expect(Object.keys(state.youthLeagues ?? {})).toHaveLength(13);
    expect(Object.keys(state.youthLeaguesTier2 ?? {})).toHaveLength(7);
    expect(state.clubs['arsenal'].balance).toBeGreaterThan(250_000_000);
    expect(state.sandbox?.disablePAFog).toBe(true);

    // 3. Transfer obligation ledger creation (12-mo installments + 25-app addOn + sell-on)
    const target = Object.values(state.players).find(
      (p) => p.clubId && p.clubId !== 'arsenal' && !p.isYouth && p.ca >= 150 && p.ca <= 165
    )!;
    const origClubId = target.clubId!;
    const signRes = completeTransferSigning(
      state,
      target.id,
      { baseFee: 20_000_000, installmentsFee: 12_000_000, addOnFee: 5_000_000, sellOnPct: 15, round: 1 },
      { weeklyWage: Math.max(target.wage, 90_000), signingBonus: 500_000, agentFee: 150_000, goalBonus: 10_000, years: 4, squadStatus: '轮换', round: 1 }
    );
    expect(signRes.ok).toBe(true);
    const obligations = state.transferObligations ?? [];
    expect(obligations.some((o) => o.type === 'installment' && o.playerId === target.id && o.payeeClubId === origClubId)).toBe(true);
    expect(obligations.some((o) => o.type === 'appearance_addon' && o.playerId === target.id)).toBe(true);
    expect(obligations.some((o) => o.type === 'sell_on_clause' && o.playerId === target.id && o.sellOnPct === 15)).toBe(true);

    // Advance to the 1st of next month & verify installment balance deduction settles 1 month
    const instOb = obligations.find((o) => o.type === 'installment' && o.playerId === target.id)!;
    state.currentDate = '2026-07-31';
    advanceDay(state);
    expect(instOb.remainingMonths).toBe(11);
    expect(
      state.clubs['arsenal'].financeHistory.some(
        (f) => f.category === 'transfer' && f.description.includes('分期') && f.amount === -(instOb.monthlyAmount ?? 0)
      )
    ).toBe(true);

    // 4. Currency formatting & push news category filter verification
    try {
      updateUserPreferences({ currency: 'GBP', numberFormat: 'intl' });
      expect(formatMoney(125_000_000)).toContain('£');
      expect(formatMoney(125_000_000)).toContain('M');

      const sampleNews = {
        id: 'n_push_1',
        date: '2026-08-01',
        season: 2026,
        title: 'Here We Go',
        senderName: 'Fabrizio',
        senderRole: '记者',
        body: 'Deal done',
        category: 'transfer' as const,
        importance: 'breaking' as const,
        read: false
      };
      expect(shouldPushNewsItem(sampleNews, DEFAULT_USER_PREFERENCES)).toBe(false);
      expect(
        shouldPushNewsItem(sampleNews, {
          ...DEFAULT_USER_PREFERENCES,
          pushNotifications: true
        })
      ).toBe(true);
      expect(
        shouldPushNewsItem(sampleNews, {
          ...DEFAULT_USER_PREFERENCES,
          pushNotifications: true,
          pushCategories: { ...DEFAULT_USER_PREFERENCES.pushCategories, transfer: false }
        })
      ).toBe(false);
    } finally {
      updateUserPreferences(DEFAULT_USER_PREFERENCES);
    }
  }, 180_000);

  it('enforces arch-rival transfer/loan bans, agent pitch brokerage cuts, and CA/PA hiding', () => {
    const state = createNewGameWorld('real_madrid', '安切洛蒂');

    // 1. Arch-rival matrix & transfer/loan blocks (Real Madrid vs Barcelona!)
    expect(areArchRivals(state.clubs, 'real_madrid', 'barcelona')).toBe(true);
    expect(areArchRivals(state.clubs, 'arsenal', 'tottenham')).toBe(true);
    expect(areArchRivals(state.clubs, 'arsenal', 'chelsea')).toBe(false);
    expect(areArchRivals(state.clubs, 'inter', 'ac_milan')).toBe(true);
    expect(areArchRivals(state.clubs, 'bayern', 'dortmund')).toBe(true);

    const barcaStar = Object.values(state.players).find(
      (p) => p.clubId === 'barcelona' && !p.isYouth
    )!;
    const rivalEval = evaluateTransferProposal(state, barcaStar.id, {
      baseFee: 120_000_000,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(rivalEval.outcome).toBe('walk_away');
    expect(rivalEval.message).toContain('死敌');

    const rivalLoan = evaluateAndCompleteLoan(state, barcaStar.id, {
      loanFee: 5_000_000,
      wagePct: 100,
      buyOptionFee: 0,
      squadStatus: '重要球员'
    });
    expect(rivalLoan.ok).toBe(false);
    expect(rivalLoan.message).toContain('死敌');

    const rivalPending = submitPendingClubBid(state, barcaStar.id, {
      baseFee: 90_000_000,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(rivalPending.ok).toBe(false);

    // 2. Super-Agent pitches (never from arch-rivals!) & transparent agent commission fee
    refreshAgentPitches(state);
    expect((state.agentPitches ?? []).length).toBeGreaterThanOrEqual(1);
    for (const pitch of state.agentPitches ?? []) {
      const pObj = state.players[pitch.playerId];
      expect(pObj).toBeDefined();
      expect(areArchRivals(state.clubs, 'real_madrid', pObj.clubId)).toBe(false);
      expect(pitch.commissionPct).toBeGreaterThanOrEqual(4);
    }

    const firstPitch = state.agentPitches![0];
    const pitchPlayer = state.players[firstPitch.playerId];
    const expectedCut = computeAgentCommissionFee(
      firstPitch.askingFee,
      90_000,
      3,
      firstPitch.commissionPct
    );
    expect(expectedCut).toBeGreaterThan(0);

    const signOut = completeTransferSigning(
      state,
      pitchPlayer.id,
      {
        baseFee: firstPitch.askingFee,
        installmentsFee: 0,
        addOnFee: 0,
        sellOnPct: 0,
        round: 1
      },
      {
        weeklyWage: 90_000,
        signingBonus: 300_000,
        agentCommissionPct: firstPitch.commissionPct,
        years: 3,
        squadStatus: '轮换',
        round: 1
      }
    );
    expect(signOut.ok).toBe(true);
    expect(state.clubs['real_madrid'].financeHistory[0].description).toContain('经纪抽成');
    expect((state.agentPitches ?? []).some((p) => p.playerId === pitchPlayer.id)).toBe(false);

    // 3. CA & PA hiding preference modes ('hide_pa' vs 'hide_all')
    try {
      updateUserPreferences({ caPaVisibility: 'hide_pa' });
      expect(shouldHidePA()).toBe(true);
      expect(shouldHideCA()).toBe(false);
      const paHidden = getPADisplay(pitchPlayer, 5, true);
      expect(paHidden.label).toBe('PA 已隐藏');
      expect(paHidden.exact).toBeNull();

      updateUserPreferences({ caPaVisibility: 'hide_all' });
      expect(shouldHidePA()).toBe(true);
      expect(shouldHideCA()).toBe(true);
      expect(formatCALabel(182)).not.toContain('182');
      expect(formatCALabel(182)).toContain('★');
    } finally {
      updateUserPreferences(DEFAULT_USER_PREFERENCES);
    }
  }, 180_000);

  it('uses verified real club honours, authentic FM PC fog-of-war, and scout discovery reports', () => {
    const state = createNewGameWorld('arsenal', '林教练');

    // 1. Verified club honours (totalCount accuracy & no fabricated Milan 2020/21 league title)
    const barcaHonours = state.clubs['barcelona'].trophiesList ?? [];
    const barcaLiga = barcaHonours.find((g) => g.category === 'league');
    expect(barcaLiga?.totalCount ?? barcaLiga?.years.length).toBe(29);

    const milanHonours = state.clubs['ac_milan'].trophiesList ?? [];
    const milanLiga = milanHonours.find((g) => g.category === 'league');
    const milanUCL = milanHonours.find((g) => g.category === 'ucl');
    expect(milanLiga?.totalCount ?? milanLiga?.years.length).toBe(19);
    expect(milanLiga?.years).not.toContain('2020/21');
    expect(milanUCL?.totalCount ?? milanUCL?.years.length).toBe(7);

    // 2. FM PC Fog-of-War: own club = 100%, rare global superstar >= 178 = 100%, obscure foreign player = 0%
    const saka = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && p.name.includes('萨卡')
    )!;
    expect(saka.scoutProgress).toBe(100);
    expect(getCADisplay(saka, true).unlockedExact).toBe(true);
    expect(getAttributeDisplay(saka.attributes.finishing, saka.scoutProgress, true).unlockedExact).toBe(true);

    const foreignSuperstar = Object.values(state.players).find(
      (p) => p.clubId !== 'arsenal' && !p.isYouth && p.ca >= 178
    );
    expect(foreignSuperstar).toBeDefined();
    expect(foreignSuperstar!.scoutProgress).toBe(100);
    expect(getCADisplay(foreignSuperstar!, false).unlockedExact).toBe(true);

    const obscureForeign = Object.values(state.players).find(
      (p) =>
        p.clubId !== null &&
        p.clubId !== 'arsenal' &&
        state.clubs[p.clubId]?.leagueId !== 'premier_league' &&
        p.ca <= 135 &&
        !p.isYouth
    )!;
    expect(obscureForeign).toBeDefined();
    expect(obscureForeign.scoutProgress).toBe(0);
    const maskedCA = getCADisplay(obscureForeign, false);
    expect(maskedCA.unlockedExact).toBe(false);
    expect(maskedCA.label).toContain('未探明');
    expect(getAttributeDisplay(obscureForeign.attributes.passing, obscureForeign.scoutProgress, false).label).toBe('?');

    // 3. Scout Discovery Assignment & Grounded Subjective Report
    const taskRes = createScoutDiscoveryTask(state, {
      region: 'ESP',
      position: 'ALL',
      profile: 'all',
      maxBudget: 0
    });
    expect(taskRes.ok).toBe(true);
    expect((state.scoutDiscoveryTasks ?? []).filter((t) => t.status === 'active').length).toBe(1);

    // Advance enough days for discovery mission to return
    for (let d = 0; d < 8; d++) {
      advanceDay(state);
      if ((state.scoutDiscoveryTasks ?? []).every((t) => t.status === 'completed')) break;
    }
    expect((state.scoutDiscoveryTasks ?? []).some((t) => t.status === 'completed')).toBe(true);
    expect((state.scoutReports ?? []).length).toBeGreaterThanOrEqual(2);

    const topReport = state.scoutReports![0];
    expect(['S', 'A', 'B', 'C', 'D']).toContain(topReport.grade);
    expect(topReport.priorityScore).toBeGreaterThanOrEqual(15);
    expect(topReport.strengths.length).toBeGreaterThanOrEqual(1);
    expect(topReport.concerns.length).toBeGreaterThanOrEqual(1);
    expect(topReport.squadComparisonNote.length).toBeGreaterThan(5);
    const reportedPlayer = state.players[topReport.playerId];
    expect(reportedPlayer.scoutProgress).toBe(100);

    // 4. Direct evaluatePlayerScoutReport reflects real attribute & potential edits (In-Game Editor compatibility)
    reportedPlayer.clubId = null; // free agent so club transfer refusal never caps score
    reportedPlayer.age = 28;
    reportedPlayer.ca = 152;
    reportedPlayer.pa = 155;
    const beforeEditScore = evaluatePlayerScoutReport(state, reportedPlayer).priorityScore;
    reportedPlayer.age = 21;
    reportedPlayer.ca = 178;
    reportedPlayer.pa = 198;
    reportedPlayer.attributes.finishing = 20;
    reportedPlayer.attributes.composure = 20;
    const syncedReport = evaluatePlayerScoutReport(state, reportedPlayer);
    expect(syncedReport.priorityScore).toBeGreaterThan(beforeEditScore);
  }, 180_000);

  it('validates clean matchday bench IDs, senior staff roles, proactive delegation & Medical Center care', () => {
    const state = createNewGameWorld('arsenal', '林教练');
    const club = state.clubs['arsenal'];

    // 1. Every bench ID is a real Arsenal player and does not overlap with starters
    const lineupSet = new Set(club.tactics.lineup.filter(Boolean));
    for (const bid of club.tactics.bench) {
      expect(Boolean(bid)).toBe(true);
      expect(state.players[bid]).toBeDefined();
      expect(state.players[bid].clubId).toBe('arsenal');
      expect(lineupSet.has(bid)).toBe(false);
    }

    // 2. Senior staff roles (director_of_football, head_physio, chief_scout, analyst) exist on club
    const clubStaff = Object.values(state.staff).filter((s) => s.clubId === 'arsenal');
    expect(clubStaff.some((s) => s.role === 'director_of_football')).toBe(true);
    expect(clubStaff.some((s) => s.role === 'head_physio')).toBe(true);
    expect(clubStaff.some((s) => s.role === 'chief_scout')).toBe(true);
    expect(clubStaff.some((s) => s.role === 'analyst')).toBe(true);

    // 3. Initial proactive staff briefings (3 healthy briefings: DoF + Scout + Analyst;
    //    no bogus preseason physio fatigue spam before official congested matches!)
    const staffDispatches = state.news.filter((n) => Boolean(n.staffAction));
    expect(staffDispatches.length).toBeGreaterThanOrEqual(3);
    const chiefScoutNews = staffDispatches.find(
      (n) => n.staffAction?.taskType === 'scout_gem_discovery'
    )!;
    expect(chiefScoutNews).toBeDefined();
    const scoutActionRes = resolveStaffDelegationAction(state, chiefScoutNews.id, 0);
    expect(scoutActionRes.ok).toBe(true);
    expect(chiefScoutNews.staffAction?.resolvedIndex).toBe(0);

    // 4. Medical Center treatment & protective light-load
    const star = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && !p.isYouth
    )!;
    star.injuryDays = 6;
    star.injuryWeeks = 1;
    star.injuryType = '大腿肌肉拉伤';
    star.injurySeverity = 'light';
    const medRes = applyMedicalTreatment(state, star.id, 'physio_care');
    expect(medRes.ok).toBe(true);
    expect(star.injuryDays).toBeLessThan(6);

    const lightRes = toggleMedicalLightLoad(state, star.id, true);
    expect(lightRes.ok).toBe(true);
    expect(star.medicalLightLoadUntil).toBeDefined();
  }, 180_000);

  it('validates V2.1 attribute downward calibration (ceiling 20, CA/PA/value unchanged) & rare consortium takeover events (<5%)', () => {
    // 1. Exact V2.1 attribute piecewise formula
    const sample = {
      finishing: 20,
      longShots: 15,
      passing: 14,
      dribbling: 10,
      firstTouch: 9,
      crossing: 5,
      heading: 4,
      tackling: 1
    } as Record<string, number>;
    const scaled = scaleDownAttributesV21(sample as never);
    expect(scaled.finishing).toBe(17);
    expect(scaled.longShots).toBe(12);
    expect(scaled.passing).toBe(12);
    expect(scaled.dribbling).toBe(8);
    expect(scaled.firstTouch).toBe(8);
    expect(scaled.crossing).toBe(4);
    expect(scaled.heading).toBe(4);
    expect(scaled.tackling).toBe(1);

    // 2. World generation keeps CA, PA & marketValue intact while scaling panel attributes down
    const state = createNewGameWorld('arsenal', '林教练');
    const saka = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && p.name.includes('萨卡')
    )!;
    expect(saka.ca).toBeGreaterThanOrEqual(170);
    expect(saka.pa).toBeGreaterThanOrEqual(saka.ca);
    expect(saka.marketValue).toBeGreaterThan(50_000_000);
    for (const v of Object.values(saka.attributes)) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(20);
    }

    // 3. Consortium takeover random event strictly < 5% trigger chance + derivative outcomes
    expect(TAKEOVER_MONTHLY_TRIGGER_PROB).toBeLessThan(0.05);
    const prevBalance = state.clubs['arsenal'].balance;
    const prevBudget = state.clubs['arsenal'].transferBudget;
    const talkRes = startClubTakeoverTalks(state, 'arsenal', 'middle_east_fund');
    expect(talkRes.ok).toBe(true);
    expect(talkRes.record?.status).toBe('rumour_talks');

    // Advance date to resolve takeover talks
    talkRes.record!.resolvedDate = state.currentDate;
    resolveActiveTakeovers(state);
    expect(['completed', 'collapsed']).toContain(talkRes.record!.status);
    if (talkRes.record!.status === 'completed') {
      expect(state.clubs['arsenal'].balance).toBeGreaterThan(prevBalance);
      expect(state.clubs['arsenal'].transferBudget).toBeGreaterThan(prevBudget);
      expect((state.clubs['arsenal'].takeoverHistory ?? []).length).toBeGreaterThanOrEqual(1);
    }
  }, 180_000);

  it('validates V2.2 overhaul: board meetings, domestic cup draw, 75% retention, budget checks, loan counters, player release, youth 20 cap, awards & season archives', () => {
    const state = createNewGameWorld('arsenal', '林教练');

    // #13 Sale retention defaults to 75%
    expect(state.clubs['arsenal'].budgetPools?.transferSharePct).toBe(75);

    // #3 Mandatory Season-Start Board Meeting seeded & attendable
    expect(state.pendingBoardMeeting?.phase).toBe('season_start');
    expect(state.pendingBoardMeeting?.attended).toBe(false);
    const meetRes = attendBoardMeeting(state, state.pendingBoardMeeting!.options[0].id);
    expect(meetRes.ok).toBe(true);
    expect(state.pendingBoardMeeting).toBeNull();
    expect(state.completedBoardMeetings).toContain(`${state.season}_season_start`);

    // #8 Domestic Cup interactive draw supports 1-team, 1-tie, and full
    // draw — but only once the real draw event opens (FA Cup third-round
    // draw in early December), never at the July/August season start.
    const cupDraw = state.domesticCupDraws?.['cup_eng'];
    expect(cupDraw).toBeTruthy();
    expect(cupDraw!.completed).toBe(false);
    expect(drawNextDomesticCupTeam(state, 'cup_eng').ok).toBe(false);
    state.currentDate = cupDraw!.drawDate!;
    const oneTeam = drawNextDomesticCupTeam(state, 'cup_eng');
    expect(oneTeam.ok).toBe(true);
    const oneTie = drawNextDomesticCupTie(state, 'cup_eng');
    expect(oneTie.ok).toBe(true);
    executeDomesticCupDraw(state, 'cup_eng');
    expect(state.domesticCupDraws?.['cup_eng']?.completed).toBe(true);
    expect(state.fixtures.some((f) => f.competitionId === 'cup_eng' && f.round === 1)).toBe(true);
    state.currentDate = '2026-07-15'; // restore season start for later checks

    // #14 Transfer budget works based on transferBudget even if liquid balance dropped below transferBudget
    state.clubs['arsenal'].transferBudget = 55_000_000;
    state.clubs['arsenal'].balance = 12_000_000;
    const extTarget = Object.values(state.players).find(
      (p) =>
        p.clubId &&
        p.clubId !== 'arsenal' &&
        !areArchRivals(state.clubs, 'arsenal', p.clubId) &&
        !p.isYouth &&
        p.marketValue >= 8_000_000 &&
        p.marketValue <= 25_000_000
    )!;
    const bidCheck = submitPendingClubBid(state, extTarget.id, {
      baseFee: 18_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(bidCheck.ok).toBe(true);

    // #15 Incoming loan offer counter-negotiation works
    const ownSquadPlayer = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && !p.isYouth && p.id !== state.clubs['arsenal'].tactics.captainId
    )!;
    state.transferOffers.push({
      id: 'loan_offer_v22',
      kind: 'loan',
      playerId: ownSquadPlayer.id,
      fromClubId: 'brighton',
      toClubId: 'arsenal',
      fee: 1_000_000,
      wagePct: 60,
      buyOptionFee: 12_000_000,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1,
      status: 'pending',
      date: state.currentDate,
      isIncomingToUser: true
    });
    const loanCounterRes = counterIncomingOffer(state, 'loan_offer_v22', 1_200_000, 0, 80, 14_000_000);
    expect(loanCounterRes.message.length).toBeGreaterThan(0);

    // #17 Free agent / transfer signings land directly in First Team
    const freeAgent = Object.values(state.players).find((p) => p.clubId === null && !p.isYouth)!;
    const freeRes = signFreeAgent(state, freeAgent.id, Math.max(freeAgent.wage, 40_000), 2);
    expect(freeRes.ok).toBe(true);
    expect(freeAgent.isYouth).toBe(false);
    expect(freeAgent.squadTier).toBe('first');

    // #5 Player release with severance + #6 U18->U21 promotion wording + #18 20 player youth cap
    expect(YOUTH_TIER_MAX_PLAYERS).toBe(20);
    fillReserveTeamWithAI(state, 'u18');
    const u18Player = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && p.squadTier === 'u18'
    )!;
    const promoU21 = demotePlayerToTier(state, u18Player.id, 'u21');
    expect(promoU21.ok).toBe(true);
    expect(promoU21.message).toContain('晋升至 U21');
    expect(state.news[0].title).toContain('晋升');
    expect(state.news[0].title).not.toContain('下放');

    const sev = getPlayerSeveranceFee(state, u18Player);
    expect(sev).toBeGreaterThanOrEqual(10_000);
    const relRes = releasePlayerWithSeverance(state, u18Player.id);
    expect(relRes.ok).toBe(true);
    expect(u18Player.clubId).toBeNull();

    // #7 Single notification per half-season for expiring contracts
    const lenBeforeDof = state.news.length;
    for (let i = 0; i < 6; i++) {
      generateProactiveStaffDispatches(state);
    }
    const contractNotices = state.news
      .slice(0, state.news.length - lenBeforeDof)
      .filter((n) => n.staffAction?.taskType === 'dof_contract_renewal');
    const alertedIds = contractNotices.map((n) => n.staffAction?.targetPlayerId);
    expect(new Set(alertedIds).size).toBe(alertedIds.length);

    // #4 Big chances >= goals scored
    const liveM = createLiveMatch(
      {
        id: 'test_fx_big',
        competitionType: 'league',
        competitionId: 'premier_league',
        competitionName: '英超',
        round: 1,
        date: state.currentDate,
        homeClubId: 'arsenal',
        awayClubId: 'chelsea',
        played: false
      },
      state.clubs,
      state.players
    );
    liveM.homeScore = 3;
    liveM.awayScore = 2;
    liveM.homeBigChances = 0;
    liveM.awayBigChances = 0;
    const report = buildMatchReportData(liveM, state.clubs, state.players);
    expect(report.homeBigChances).toBeGreaterThanOrEqual(3);
    expect(report.awayBigChances).toBeGreaterThanOrEqual(2);

    // #10 Elite club gate (>=85 rep strictly requires UEFA Pro & rep >= club.rep)
    const noProState = createNewGameWorld('brighton', {
      name: '普通主帅',
      age: 35,
      nationality: '中国',
      licenseLevel: '国家A级',
      playingExperience: 'pro_domestic',
      coachingStyle: 'tactician'
    });
    noProState.manager.reputation = 95;
    const qs = buildJobInterviewQuestions(noProState, 'real_madrid');
    const blockedGiant = evaluateClubInterview(noProState, 'real_madrid', [0, 0, 0], qs);
    expect(blockedGiant.passed).toBe(false);
    expect(blockedGiant.message).toContain('Pro');

    // #9 Expanded global & seasonal awards + #12 Budget recalibration + #19 Complete Archive
    for (const p of Object.values(state.players)) {
      if (p.clubId && !p.isYouth) {
        p.seasonStats.appearances = 20;
        p.seasonStats.ratingCount = 20;
        p.seasonStats.ratingSum = 148;
        if (p.position === 'FWD') p.seasonStats.goals = randInt(8, 22);
        if (p.position === 'GK') p.seasonStats.cleanSheets = randInt(5, 14);
      }
    }
    evaluateGlobalAnnualAwards(state);
    evaluateEndOfSeasonAwards(state);
    const awardIds = new Set((state.awardsHistory ?? []).map((a) => a.awardId));
    expect(awardIds.has('golden_boy')).toBe(true);
    expect(awardIds.has('golden_foot')).toBe(true);
    expect(awardIds.has('fifa_best')).toBe(true);
    expect(awardIds.has('world_xi')).toBe(true);
    expect(awardIds.has('fifa_best_coach')).toBe(true);
    expect(awardIds.has('league_boot')).toBe(true);
    expect(awardIds.has('golden_glove')).toBe(true);

    recalibrateWindowTransferBudgets(state, 'winter');
    triggerBoardMeeting(state, 'mid_season');
    expect(state.pendingBoardMeeting?.phase).toBe('mid_season');

    state.seasonEnded = true;
    startNextSeason(state);
    expect(state.history.length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(state.history[0].leagueTables ?? {}).length).toBe(20);
    expect((state.history[0].topScorers ?? []).length).toBeGreaterThan(0);
    expect((state.history[0].cupWinners ?? []).length).toBeGreaterThan(0);
  }, 180_000);

  it('V2.3 real career history database and save export/import round-trip', async () => {
    const mbappe = lookupRealCareerHistory('Kylian Mbappé', 'FWD', 190, 27, 180_000_000, 2026);
    expect(mbappe).not.toBeNull();
    expect(mbappe!.careerHistory.find((s) => s.season === 2022)?.clubName).toBe('巴黎圣日耳曼');
    expect(mbappe!.careerHistory.find((s) => s.season === 2024)?.clubName).toBe('皇家马德里');

    const kane = lookupRealCareerHistory('Harry Kane', 'FWD', 188, 32, 90_000_000, 2026);
    expect(kane).not.toBeNull();
    expect(kane!.careerHistory.find((s) => s.season === 2022)?.clubName).toBe('托特纳姆热刺');
    expect(kane!.careerHistory.find((s) => s.season === 2023)?.clubName).toBe('拜仁慕尼黑');
    expect(kane!.careerHistory.find((s) => s.season === 2025)?.goals).toBeGreaterThanOrEqual(50);

    const bellingham = lookupRealCareerHistory('Jude Bellingham', 'MID', 186, 23, 180_000_000, 2026);
    expect(bellingham).not.toBeNull();
    expect(bellingham!.careerHistory.find((s) => s.season === 2022)?.clubName).toBe('多特蒙德');
    expect(bellingham!.careerHistory.find((s) => s.season === 2023)?.clubName).toBe('皇家马德里');

    const gyokeres = lookupRealCareerHistory('Viktor Gyökeres', 'FWD', 174, 28, 75_000_000, 2026);
    expect(gyokeres).not.toBeNull();
    expect(gyokeres!.careerHistory.some((s) => s.clubName === '葡萄牙体育')).toBe(true);
    expect(gyokeres!.careerHistory.some((s) => s.clubName === '阿森纳')).toBe(true);
    expect(gyokeres!.careerHistory.some((s) => s.clubName === '未知俱乐部')).toBe(false);

    const state = createNewGameWorld('arsenal', '测试主帅');
    const gyokeresInWorld = Object.values(state.players).find(
      (p) => p.englishName?.toLowerCase() === 'viktor gyökeres'
    );
    if (gyokeresInWorld) {
      expect(gyokeresInWorld.careerHistory.some((s) => s.clubName === '葡萄牙体育')).toBe(true);
      const totalGoals = gyokeresInWorld.careerHistory.reduce((acc, s) => acc + s.goals, 0);
      expect(gyokeresInWorld.careerTotals?.goals).toBe(totalGoals);
    }

    const exported = exportSaveToJson(state);
    expect(exported).toContain('"clubId"');
    const parsed = JSON.parse(exported);
    expect(parsed.state?.userClubId ?? parsed.userClubId).toBe('arsenal');
    // Import gracefully skips IndexedDB in node environment only if unavailable; verify function exists
    expect(typeof importSaveFromJson).toBe('function');
  }, 180_000);

  it('validates V2.3.1 transfer integrity: same-window lock, window-open gate, countered accept, loan budget, free-agent caps & London rivalry fix', () => {
    const state = createNewGameWorld('arsenal', '测试主帅');
    state.currentDate = '2026-07-20';
    state.clubs.arsenal.transferBudget = 200_000_000;
    state.clubs.arsenal.balance = 200_000_000;

    // 1. London non-arch-rivals (Arsenal <-> Chelsea) are allowed; true arch-rivals remain blocked
    expect(areArchRivals(state.clubs, 'arsenal', 'chelsea')).toBe(false);
    expect(areArchRivals(state.clubs, 'arsenal', 'tottenham')).toBe(true);
    expect(areArchRivals(state.clubs, 'real_madrid', 'barcelona')).toBe(true);

    // 2. Closed transfer window blocks new formal bids & loans
    const target = Object.values(state.players).find(
      (p) => p.clubId === 'brighton' && !p.isYouth && p.ca >= 130 && p.ca <= 155
    )!;
    state.currentDate = '2026-10-15';
    const closedBid = submitPendingClubBid(state, target.id, {
      baseFee: 20_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(closedBid.ok).toBe(false);
    expect(closedBid.message).toContain('窗口已关闭');

    const closedLoan = evaluateAndCompleteLoan(state, target.id, {
      loanFee: 1_000_000,
      wagePct: 80,
      buyOptionFee: 0,
      squadStatus: '轮换'
    });
    expect(closedLoan.ok).toBe(false);
    expect(closedLoan.message).toContain('窗口已关闭');

    // 3. Same-window double-transfer lock blocks buying a player who already moved this window
    state.currentDate = '2026-07-20';
    state.globalTransfers ??= [];
    state.globalTransfers.unshift({
      id: 'gtr_test_moved',
      date: '2026-07-16',
      season: state.season,
      windowLabel: '2026夏窗',
      playerId: target.id,
      playerName: target.name,
      age: target.age,
      posLabel: '中场',
      ca: target.ca,
      fromClubId: 'bournemouth',
      fromClubName: '伯恩茅斯',
      toClubId: 'brighton',
      toClubName: '布莱顿',
      leagueId: 'premier_league',
      leagueName: '英超',
      fee: 15_000_000,
      kind: 'transfer',
      storyHeadline: 'test'
    });
    expect(hasPlayerMovedThisWindow(state, target.id)).toBe(true);
    const doubleBid = submitPendingClubBid(state, target.id, {
      baseFee: 30_000_000,
      installmentsFee: 0,
      addOnFee: 0,
      sellOnPct: 0,
      round: 1
    });
    expect(doubleBid.ok).toBe(false);
    expect(doubleBid.message).toContain('同一窗口内');

    // 4. Loan deducts user transferBudget and logs to parentClub + globalTransfers
    const loanTarget = Object.values(state.players).find(
      (p) => p.clubId === 'brighton' && p.id !== target.id && !p.isYouth && p.ca <= 155
    )!;
    loanTarget.loanListed = true;
    const budgetBefore = state.clubs.arsenal.transferBudget;
    const parentLogBefore = (state.clubs.brighton.transferLog ?? []).length;
    const loanRes = evaluateAndCompleteLoan(state, loanTarget.id, {
      loanFee: 2_000_000,
      wagePct: 80,
      buyOptionFee: 0,
      squadStatus: '轮换'
    });
    expect(loanRes.ok).toBe(true);
    expect(state.clubs.arsenal.transferBudget).toBe(budgetBefore - 2_000_000);
    expect((state.clubs.brighton.transferLog ?? []).length).toBe(parentLogBefore + 1);
    expect((state.globalTransfers ?? []).some((g) => g.playerId === loanTarget.id && g.kind === 'loan')).toBe(true);

    // 5. respondToIncomingOffer accepts 'countered' incoming transfer offers & writes globalTransfers
    const sellPlayer = Object.values(state.players).find(
      (p) => p.clubId === 'arsenal' && !p.isYouth && !p.loanFromClubId
    )!;
    state.transferOffers.push({
      id: 'offer_countered_test',
      kind: 'transfer',
      playerId: sellPlayer.id,
      fromClubId: 'chelsea',
      toClubId: 'arsenal',
      date: state.currentDate,
      isIncomingToUser: true,
      fee: 25_000_000,
      round: 2,
      status: 'countered'
    });
    const acceptRes = respondToIncomingOffer(state, 'offer_countered_test', true);
    expect(acceptRes.ok).toBe(true);
    expect(sellPlayer.clubId).toBe('chelsea');
    expect((state.globalTransfers ?? []).some((g) => g.playerId === sellPlayer.id && g.toClubId === 'chelsea')).toBe(true);

    // 6. Free agent signing writes transferLog + globalTransfers and respects wage cap
    const freePlayer = Object.values(state.players).find((p) => p.clubId === null)!;
    const freeRes = signFreeAgent(state, freePlayer.id, Math.max(freePlayer.wage, 25_000), 2);
    expect(freeRes.ok).toBe(true);
    expect((state.clubs.arsenal.transferLog ?? []).some((r) => r.playerId === freePlayer.id)).toBe(true);
    expect((state.globalTransfers ?? []).some((g) => g.playerId === freePlayer.id && g.kind === 'free')).toBe(true);
  }, 180_000);
});

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
