import type { Fixture, League, StandingsRow } from '../types/game';
import { getLanguage, t } from '../i18n';
import { displayLeague } from '../i18n/gameLabels';
import { addDays, uid } from './utils';

function getCupLabel(cupId: string, zhCupName: string): string {
  if (getLanguage() !== 'en') return zhCupName;
  const mapped = displayLeague(cupId, 'en');
  return mapped !== cupId ? mapped : zhCupName;
}

export const SEASON_START_DATE = '2026-07-15';
export const LEAGUE_KICKOFF_DATE = '2026-08-15'; // Saturday
export const SEASON_END_DATE = '2027-06-05';

/**
 * Generates exact match dates (Saturdays, with occasional midweeks for 42-46 round leagues like Championship/Segunda)
 * between mid-August and late May.
 */
export function getLeagueMatchDates(totalRounds: number, seasonStartYear: number): string[] {
  const start = `${seasonStartYear}-08-15`;
  const y2 = seasonStartYear + 1;
  // Reserve UEFA league/knockout & domestic cup dates so league rounds avoid same-day double-booking
  const reserved = new Set<string>([
    `${seasonStartYear}-09-16`,
    `${seasonStartYear}-09-23`, // EFL / League Cup R2/R3 midweek
    `${seasonStartYear}-09-30`,
    `${seasonStartYear}-10-21`,
    `${seasonStartYear}-10-28`, // EFL / League Cup R4 midweek
    `${seasonStartYear}-11-04`,
    `${seasonStartYear}-11-25`,
    `${seasonStartYear}-12-09`,
    `${seasonStartYear}-12-16`, // EFL / League Cup QF midweek
    `${y2}-01-10`,
    `${y2}-01-20`,
    `${y2}-01-27`,
    `${y2}-02-07`,
    `${y2}-02-17`,
    `${y2}-02-24`,
    `${y2}-03-07`,
    `${y2}-03-10`,
    `${y2}-03-17`,
    `${y2}-04-07`,
    `${y2}-04-14`,
    `${y2}-04-18`,
    `${y2}-04-28`,
    `${y2}-05-05`,
    `${y2}-05-16`
  ]);
  const dates: string[] = [];
  const used = new Set<string>();

  for (let r = 0; r < totalRounds; r++) {
    const dayOffset = Math.round((r / Math.max(1, totalRounds - 1)) * 280);
    let date = addDays(start, dayOffset);
    while (used.has(date) || reserved.has(date)) {
      date = addDays(date, 1);
    }
    used.add(date);
    dates.push(date);
  }
  return dates;
}

export function generateLeagueSchedule(
  league: League,
  clubIds: string[],
  seasonStartYear: number
): Fixture[] {
  const teams = [...clubIds];
  if (teams.length % 2 !== 0) {
    teams.push('BYE');
  }
  const n = teams.length;
  const halfRounds = n - 1;
  const totalRounds = halfRounds * 2;
  const dates = getLeagueMatchDates(totalRounds, seasonStartYear);
  const matchesPerRound = n / 2;
  const fixtures: Fixture[] = [];

  const rotating = teams.slice(1);
  const fixed = teams[0];

  for (let roundIdx = 0; roundIdx < halfRounds; roundIdx++) {
    const date = dates[roundIdx];
    const roundNum = roundIdx + 1;
    const roundOrder = [fixed, ...rotating];

    for (let m = 0; m < matchesPerRound; m++) {
      const t1 = roundOrder[m];
      const t2 = roundOrder[n - 1 - m];
      if (t1 === 'BYE' || t2 === 'BYE') continue;

      const swapHome = (roundIdx + m) % 2 === 1;
      fixtures.push({
        id: uid('fix'),
        competitionType: 'league',
        competitionId: league.id,
        competitionName: league.name,
        round: roundNum,
        date,
        homeClubId: swapHome ? t2 : t1,
        awayClubId: swapHome ? t1 : t2,
        played: false
      });
    }

    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const firstHalfCount = fixtures.length;
  for (let i = 0; i < firstHalfCount; i++) {
    const f = fixtures[i];
    const secondRound = f.round + halfRounds;
    fixtures.push({
      id: uid('fix'),
      competitionType: 'league',
      competitionId: league.id,
      competitionName: league.name,
      round: secondRound,
      date: dates[secondRound - 1],
      homeClubId: f.awayClubId,
      awayClubId: f.homeClubId,
      played: false
    });
  }

  return fixtures;
}

export function createInitialStandings(clubIds: string[]): Record<string, StandingsRow> {
  const rows: Record<string, StandingsRow> = {};
  for (const clubId of clubIds) {
    rows[clubId] = {
      clubId,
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

export function sortStandings(rows: StandingsRow[]): StandingsRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubId.localeCompare(b.clubId);
  });
}

export function getCupDates(seasonStartYear: number): string[] {
  return [
    `${seasonStartYear + 1}-01-10`,
    `${seasonStartYear + 1}-02-07`,
    `${seasonStartYear + 1}-03-07`,
    `${seasonStartYear + 1}-04-18`,
    `${seasonStartYear + 1}-05-16`
  ];
}

export function generateDomesticCupRound1Fixtures(
  cupId: string,
  cupName: string,
  clubIds: string[],
  seasonStartYear: number
): Fixture[] {
  // Take up to 32 clubs so 5 knockout rounds resolve cleanly to 1 champion
  const pool = [...clubIds].slice(0, 32).sort(() => Math.random() - 0.5);
  const date = getCupDates(seasonStartYear)[0];
  const fixtures: Fixture[] = [];
  for (let i = 0; i + 1 < pool.length; i += 2) {
    fixtures.push({
      id: uid('cup'),
      competitionType: 'cup',
      competitionId: cupId,
      competitionName: t(`${cupName} 32强`, `${getCupLabel(cupId, cupName)} Round of 32`),
      round: 1,
      date,
      homeClubId: pool[i],
      awayClubId: pool[i + 1],
      played: false
    });
  }
  return fixtures;
}

export function generateNextDomesticCupRoundFixtures(
  cupId: string,
  cupName: string,
  advancingClubIds: string[],
  round: number,
  seasonStartYear: number
): Fixture[] {
  const date = getCupDates(seasonStartYear)[round - 1];
  const enCup = getCupLabel(cupId, cupName);
  const roundNames: Record<number, string> = {
    2: t(`${cupName} 16强`, `${enCup} Round of 16`),
    3: t(`${cupName} 8强`, `${enCup} Quarter-Final`),
    4: t(`${cupName} 半决赛`, `${enCup} Semi-Final`),
    5: t(`${cupName} 决赛`, `${enCup} Final`)
  };
  const shuffled = [...advancingClubIds].sort(() => Math.random() - 0.5);
  const fixtures: Fixture[] = [];
  for (let i = 0; i + 1 < shuffled.length; i += 2) {
    fixtures.push({
      id: uid('cup'),
      competitionType: 'cup',
      competitionId: cupId,
      competitionName: roundNames[round] ?? t(`${cupName} 第${round}轮`, `${enCup} Round ${round}`),
      round,
      date,
      homeClubId: shuffled[i],
      awayClubId: shuffled[i + 1],
      played: false
    });
  }
  return fixtures;
}

export function generatePreseasonFriendlies(
  userClubId: string,
  allClubIds: string[],
  seasonStartYear: number
): Fixture[] {
  const dates = [
    `${seasonStartYear}-07-21`,
    `${seasonStartYear}-07-29`,
    `${seasonStartYear}-08-06`
  ];
  const opponents = allClubIds
    .filter((id) => id !== userClubId)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);

  return opponents.map((oppId, idx) => ({
    id: uid('frd'),
    competitionType: 'friendly',
    competitionId: 'friendly',
    competitionName: t(`季前热身赛 #${idx + 1}`, `Pre-Season Friendly #${idx + 1}`),
    round: idx + 1,
    date: dates[idx],
    homeClubId: idx % 2 === 0 ? userClubId : oppId,
    awayClubId: idx % 2 === 0 ? oppId : userClubId,
    played: false
  }));
}
