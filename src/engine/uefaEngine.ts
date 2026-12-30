import { rng } from './rng';
import type {
  EuropeanCompetition,
  EuropeanKnockoutTie,
  Fixture,
  StandingsRow
} from '../types/game';
import { t } from '../i18n';
import { displayLeague } from '../i18n/gameLabels';
import { uid } from './utils';

export function getUclLeagueDates(seasonStartYear: number): string[] {
  return [
    `${seasonStartYear}-09-16`,
    `${seasonStartYear}-09-30`,
    `${seasonStartYear}-10-21`,
    `${seasonStartYear}-11-04`,
    `${seasonStartYear}-11-25`,
    `${seasonStartYear}-12-09`,
    `${seasonStartYear + 1}-01-20`,
    `${seasonStartYear + 1}-01-27`
  ];
}

export function getUeclLeagueDates(seasonStartYear: number): string[] {
  return getUclLeagueDates(seasonStartYear).slice(0, 6);
}

export function getUefaKnockoutDates(seasonStartYear: number) {
  const y2 = seasonStartYear + 1;
  return {
    playoffs: [`${y2}-02-17`, `${y2}-02-24`] as [string, string],
    r16: [`${y2}-03-10`, `${y2}-03-17`] as [string, string],
    qf: [`${y2}-04-07`, `${y2}-04-14`] as [string, string],
    sf: [`${y2}-04-28`, `${y2}-05-05`] as [string, string],
    final: `${y2}-05-29`
  };
}

export function createEuropeanStandings(clubIds: string[]): Record<string, StandingsRow> {
  const rows: Record<string, StandingsRow> = {};
  for (const cid of clubIds) {
    rows[cid] = {
      clubId: cid,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      form: []
    };
  }
  return rows;
}

export function sortSwissStandings(rows: StandingsRow[]): StandingsRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    if (b.won !== a.won) return b.won - a.won;
    return a.clubId.localeCompare(b.clubId);
  });
}

export function generateSwissLeagueFixtures(
  compId: 'ucl' | 'uel' | 'uecl',
  compName: string,
  orderedClubIds: string[],
  seasonStartYear: number,
  clubCountryMap?: Record<string, string>
): Fixture[] {
  orderedClubIds = orderedClubIds.filter(Boolean).slice(0, 36);
  const n = orderedClubIds.length;
  const matchDates =
    compId === 'uecl' ? getUeclLeagueDates(seasonStartYear) : getUclLeagueDates(seasonStartYear);
  const numRounds = matchDates.length;
  const fixtures: Fixture[] = [];

  const pots: string[][] = [
    orderedClubIds.slice(0, 9).sort(() => rng() - 0.5),
    orderedClubIds.slice(9, 18).sort(() => rng() - 0.5),
    orderedClubIds.slice(18, 27).sort(() => rng() - 0.5),
    orderedClubIds.slice(27, 36).sort(() => rng() - 0.5)
  ];

  const teams: string[] = [];
  for (let i = 0; i < 9; i++) {
    teams.push(pots[0][i], pots[3][i], pots[1][i], pots[2][i]);
  }

  const fixed = teams[0];
  const rotating = teams.slice(1);
  const half = n / 2;

  for (let r = 0; r < numRounds; r++) {
    const date = matchDates[r];
    const order = [fixed, ...rotating];
    const pairs: [string, string][] = [];
    for (let m = 0; m < half; m++) {
      pairs.push([order[m], order[n - 1 - m]]);
    }
    // Same-country conflict avoidance swap within the round when country map is available
    if (clubCountryMap) {
      for (let i = 0; i < pairs.length; i++) {
        const [a, b] = pairs[i];
        if (clubCountryMap[a] && clubCountryMap[a] === clubCountryMap[b]) {
          for (let j = 0; j < pairs.length; j++) {
            if (j === i) continue;
            const [c, d] = pairs[j];
            if (
              clubCountryMap[a] !== clubCountryMap[d] &&
              clubCountryMap[c] !== clubCountryMap[b]
            ) {
              pairs[i][1] = d;
              pairs[j][1] = b;
              break;
            }
          }
        }
      }
    }
    for (let m = 0; m < pairs.length; m++) {
      const [t1, t2] = pairs[m];
      const swap = (r + m) % 2 === 1;
      fixtures.push({
        id: uid(compId),
        competitionType: compId,
        competitionId: compId,
        competitionName: t(
          `${compName} 瑞士轮 第${r + 1}轮`,
          `${displayLeague(compId, 'en')} League Phase MD${r + 1}`
        ),
        round: r + 1,
        date,
        homeClubId: swap ? t2 : t1,
        awayClubId: swap ? t1 : t2,
        played: false
      });
    }
    for (let s = 0; s < 3; s++) {
      const last = rotating.pop()!;
      rotating.unshift(last);
    }
  }

  return fixtures;
}

export function createInitialEuropeanCompetitions(
  uclClubs: string[],
  uelClubs: string[],
  ueclClubs: string[],
  seasonStartYear: number,
  clubCountryMap?: Record<string, string>
): {
  european: Record<'ucl' | 'uel' | 'uecl', EuropeanCompetition>;
  fixtures: Fixture[];
} {
  const ucl: EuropeanCompetition = {
    id: 'ucl',
    name: '欧洲冠军联赛',
    shortName: '欧冠',
    clubIds: uclClubs,
    leaguePhaseMatches: 8,
    stage: 'league_phase',
    standings: createEuropeanStandings(uclClubs),
    ties: []
  };
  const uel: EuropeanCompetition = {
    id: 'uel',
    name: '欧罗巴联赛',
    shortName: '欧联',
    clubIds: uelClubs,
    leaguePhaseMatches: 8,
    stage: 'league_phase',
    standings: createEuropeanStandings(uelClubs),
    ties: []
  };
  const uecl: EuropeanCompetition = {
    id: 'uecl',
    name: '欧洲协会联赛',
    shortName: '欧协联',
    clubIds: ueclClubs,
    leaguePhaseMatches: 6,
    stage: 'league_phase',
    standings: createEuropeanStandings(ueclClubs),
    ties: []
  };

  const fixtures = [
    ...generateSwissLeagueFixtures('ucl', ucl.name, uclClubs, seasonStartYear, clubCountryMap),
    ...generateSwissLeagueFixtures('uel', uel.name, uelClubs, seasonStartYear, clubCountryMap),
    ...generateSwissLeagueFixtures('uecl', uecl.name, ueclClubs, seasonStartYear, clubCountryMap)
  ];

  return {
    european: { ucl, uel, uecl },
    fixtures
  };
}

export function prepareNextEuropeanDraw(
  comp: EuropeanCompetition,
  allFixtures: Fixture[],
  seasonStartYear: number
): boolean {
  if (comp.stage === 'league_phase') {
    const lpFixtures = allFixtures.filter((f) => f.competitionId === comp.id && !f.tieId);
    if (lpFixtures.some((f) => !f.played)) return false;

    const sorted = sortSwissStandings(Object.values(comp.standings));
    comp.stage = 'playoff_draw';
    comp.pendingDrawPairs = {
      seededIds: sorted.slice(8, 16).map((r) => r.clubId),
      unseededIds: sorted.slice(16, 24).map((r) => r.clubId),
      stage: 'playoffs'
    };
    return true;
  }

  if (comp.stage === 'playoffs') {
    const stageTies = comp.ties.filter((t) => t.stage === 'playoffs');
    if (stageTies.some((t) => !t.winnerId)) return false;

    const sorted = sortSwissStandings(Object.values(comp.standings));
    comp.stage = 'r16_draw';
    const upperWinners = stageTies
      .filter((t) => t.bracketHalf !== 'lower')
      .map((t) => t.winnerId!)
      .filter(Boolean);
    const lowerWinners = stageTies
      .filter((t) => t.bracketHalf === 'lower')
      .map((t) => t.winnerId!)
      .filter(Boolean);
    const allPoWinners = [...upperWinners, ...lowerWinners];
    comp.pendingDrawPairs = {
      seededIds: sorted.slice(0, 8).map((r) => r.clubId),
      unseededIds: allPoWinners.length === 8 ? allPoWinners : stageTies.map((t) => t.winnerId!),
      stage: 'r16'
    };
    return true;
  }

  if (comp.stage === 'r16') {
    const stageTies = comp.ties.filter((t) => t.stage === 'r16');
    if (stageTies.some((t) => !t.winnerId)) return false;
    const upperW = stageTies.filter((t) => t.bracketHalf !== 'lower').map((t) => t.winnerId!);
    const lowerW = stageTies.filter((t) => t.bracketHalf === 'lower').map((t) => t.winnerId!);
    const winners = [...upperW, ...lowerW];
    if (winners.length < 8) return false;
    comp.stage = 'qf_draw';
    // Fixed bracket progression: upper quarterfinal pairs & lower quarterfinal pairs
    comp.pendingDrawPairs = {
      seededIds: [winners[0], winners[2], winners[4], winners[6]],
      unseededIds: [winners[1], winners[3], winners[5], winners[7]],
      stage: 'qf'
    };
    return true;
  }

  if (comp.stage === 'qf') {
    const stageTies = comp.ties.filter((t) => t.stage === 'qf');
    if (stageTies.some((t) => !t.winnerId)) return false;
    const upperW = stageTies.filter((t) => t.bracketHalf !== 'lower').map((t) => t.winnerId!);
    const lowerW = stageTies.filter((t) => t.bracketHalf === 'lower').map((t) => t.winnerId!);
    const winners = [...upperW, ...lowerW];
    if (winners.length < 4) return false;
    comp.stage = 'sf_draw';
    comp.pendingDrawPairs = {
      seededIds: [winners[0], winners[2]],
      unseededIds: [winners[1], winners[3]],
      stage: 'sf'
    };
    return true;
  }

  if (comp.stage === 'sf') {
    const stageTies = comp.ties.filter((t) => t.stage === 'sf');
    if (stageTies.some((t) => !t.winnerId)) return false;
    const finalists = stageTies.map((t) => t.winnerId!);
    const koDates = getUefaKnockoutDates(seasonStartYear);
    const tieId = uid(`${comp.id}_final`);
    const finalFix: Fixture = {
      id: uid(comp.id),
      competitionType: comp.id,
      competitionId: comp.id,
      competitionName: t(
        `${comp.shortName} 决赛`,
        `${displayLeague(comp.id, 'en')} Final`
      ),
      round: 99,
      date: koDates.final,
      homeClubId: finalists[0],
      awayClubId: finalists[1],
      played: false,
      tieId,
      leg: 1
    };
    comp.ties.push({
      id: tieId,
      competitionId: comp.id,
      stage: 'final',
      homeClubId: finalists[0],
      awayClubId: finalists[1],
      leg1FixtureId: finalFix.id
    });
    allFixtures.push(finalFix);
    comp.stage = 'final';
    comp.pendingDrawPairs = undefined;
    return true;
  }

  return false;
}

/**
 * Draws ONE single club onto the podium (step 1: seeded club -> step 2: unseeded opponent creating a tie).
 */
export function drawNextEuropeanTeam(
  comp: EuropeanCompetition,
  allFixtures: Fixture[],
  seasonStartYear: number
): { step: 'club_picked' | 'tie_completed'; clubId: string; tie: EuropeanKnockoutTie | null } | null {
  const pending = comp.pendingDrawPairs;
  if (!pending) return null;

  const stage = pending.stage;
  if (!pending.stagedSeedId) {
    if (pending.seededIds.length === 0) return null;
    const seededIdx =
      stage === 'playoffs' || stage === 'r16'
        ? Math.floor(rng() * pending.seededIds.length)
        : 0;
    const pickedSeed = pending.seededIds.splice(seededIdx, 1)[0];
    pending.stagedSeedId = pickedSeed;
    return { step: 'club_picked', clubId: pickedSeed, tie: null };
  }

  if (pending.unseededIds.length === 0) return null;
  const awayClubId = pending.stagedSeedId;
  pending.stagedSeedId = undefined;

  const unseededIdx =
    stage === 'playoffs' || stage === 'r16'
      ? Math.floor(rng() * pending.unseededIds.length)
      : 0;
  const homeClubId = pending.unseededIds.splice(unseededIdx, 1)[0];

  const stageLabels: Record<typeof stage, string> = {
    playoffs: '淘汰赛附加赛',
    r16: '16强淘汰赛',
    qf: '1/4决赛',
    sf: '半决赛',
    final: '决赛'
  };
  const stageLabelsEn: Record<typeof stage, string> = {
    playoffs: 'Play-Offs',
    r16: 'Round of 16',
    qf: 'Quarter-Finals',
    sf: 'Semi-Finals',
    final: 'Final'
  };

  const koDates = getUefaKnockoutDates(seasonStartYear);
  const dates =
    stage === 'playoffs'
      ? koDates.playoffs
      : stage === 'r16'
        ? koDates.r16
        : stage === 'qf'
          ? koDates.qf
          : koDates.sf;

  const totalCount =
    stage === 'playoffs' || stage === 'r16' ? 8 : stage === 'qf' ? 4 : 2;
  const existingCount = comp.ties.filter((t) => t.stage === stage).length;
  const bracketHalf: 'upper' | 'lower' = existingCount % 2 === 0 ? 'upper' : 'lower';
  const bracketSlot = Math.floor(existingCount / 2) + (bracketHalf === 'lower' ? totalCount / 2 : 0);

  const tieId = uid(`${comp.id}_${stage}`);
  const halfLabel = bracketHalf === 'upper' ? '上半区' : '下半区';
  const halfLabelEn = bracketHalf === 'upper' ? 'Upper' : 'Lower';
  const compEn = displayLeague(comp.id, 'en');
  const leg1: Fixture = {
    id: uid(comp.id),
    competitionType: comp.id,
    competitionId: comp.id,
    competitionName: t(
      `${comp.shortName} ${stageLabels[stage]}(${halfLabel}) 首回合`,
      `${compEn} ${stageLabelsEn[stage]} (${halfLabelEn}) 1st Leg`
    ),
    round: stage === 'playoffs' ? 10 : stage === 'r16' ? 11 : stage === 'qf' ? 12 : 13,
    date: dates[0],
    homeClubId,
    awayClubId,
    played: false,
    tieId,
    leg: 1
  };
  const leg2: Fixture = {
    id: uid(comp.id),
    competitionType: comp.id,
    competitionId: comp.id,
    competitionName: t(
      `${comp.shortName} ${stageLabels[stage]}(${halfLabel}) 次回合`,
      `${compEn} ${stageLabelsEn[stage]} (${halfLabelEn}) 2nd Leg`
    ),
    round: stage === 'playoffs' ? 10 : stage === 'r16' ? 11 : stage === 'qf' ? 12 : 13,
    date: dates[1],
    homeClubId: awayClubId,
    awayClubId: homeClubId,
    played: false,
    tieId,
    leg: 2
  };
  allFixtures.push(leg1, leg2);

  const tie: EuropeanKnockoutTie = {
    id: tieId,
    competitionId: comp.id,
    stage,
    bracketHalf,
    bracketSlot,
    homeClubId,
    awayClubId,
    leg1FixtureId: leg1.id,
    leg2FixtureId: leg2.id
  };
  comp.ties.push(tie);

  if ((pending.seededIds.length === 0 && !pending.stagedSeedId) || pending.unseededIds.length === 0) {
    comp.stage = stage;
    comp.pendingDrawPairs = undefined;
  }

  return { step: 'tie_completed', clubId: homeClubId, tie };
}

/**
 * Draws a single UEFA knockout tie pair into Upper / Lower half (completing a half-drawn podium if staged).
 */
export function drawNextEuropeanTie(
  comp: EuropeanCompetition,
  allFixtures: Fixture[],
  seasonStartYear: number
): EuropeanKnockoutTie | null {
  const pending = comp.pendingDrawPairs;
  if (!pending) return null;
  if (!pending.stagedSeedId) {
    const first = drawNextEuropeanTeam(comp, allFixtures, seasonStartYear);
    if (!first) return null;
  }
  const second = drawNextEuropeanTeam(comp, allFixtures, seasonStartYear);
  return second?.tie ?? null;
}

export function executeEuropeanDraw(
  comp: EuropeanCompetition,
  allFixtures: Fixture[],
  seasonStartYear: number
): EuropeanKnockoutTie[] {
  const createdTies: EuropeanKnockoutTie[] = [];
  while (
    comp.pendingDrawPairs &&
    (comp.pendingDrawPairs.seededIds.length > 0 || Boolean(comp.pendingDrawPairs.stagedSeedId)) &&
    comp.pendingDrawPairs.unseededIds.length > 0
  ) {
    const t = drawNextEuropeanTie(comp, allFixtures, seasonStartYear);
    if (t) createdTies.push(t);
    else break;
  }
  return createdTies;
}

export function resolveEuropeanTieIfComplete(
  comp: EuropeanCompetition,
  fixture: Fixture,
  allFixtures: Fixture[]
): string | null {
  if (!fixture.tieId) return null;
  const tie = comp.ties.find((t) => t.id === fixture.tieId);
  if (!tie || tie.winnerId) return tie?.winnerId ?? null;

  if (tie.stage === 'final') {
    if (!fixture.played) return null;
    const winner =
      fixture.penaltiesWinnerId ??
      ((fixture.homeGoals ?? 0) > (fixture.awayGoals ?? 0)
        ? fixture.homeClubId
        : fixture.awayClubId);
    tie.winnerId = winner;
    comp.championId = winner;
    comp.stage = 'finished';
    return winner;
  }

  const leg1 = allFixtures.find((f) => f.id === tie.leg1FixtureId);
  const leg2 = allFixtures.find((f) => f.id === tie.leg2FixtureId);
  if (!leg1?.played || !leg2?.played) return null;

  const homeClubAgg = (leg1.homeGoals ?? 0) + (leg2.awayGoals ?? 0);
  const awayClubAgg = (leg1.awayGoals ?? 0) + (leg2.homeGoals ?? 0);

  if (homeClubAgg > awayClubAgg) {
    tie.winnerId = tie.homeClubId;
  } else if (awayClubAgg > homeClubAgg) {
    tie.winnerId = tie.awayClubId;
  } else {
    const winner = rng() < 0.5 ? tie.homeClubId : tie.awayClubId;
    tie.winnerId = winner;
    leg2.penaltiesWinnerId = winner;
  }
  return tie.winnerId;
}
