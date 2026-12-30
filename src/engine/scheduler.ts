import { rng } from './rng';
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
    ...Object.values(CUP_CALENDARS).flatMap((cal) =>
      cal.stages.map((st) => cupStageDate(seasonStartYear, st.match))
    ),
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

/**
 * Domestic cup calendars, modelled on the real 2025-26 schedules.
 *
 * The old model gave every cup the same five January-May dates and seeded
 * the user's round-1 draw at season start, so an August save surfaced an
 * FA Cup draw five months before Premier League/Championship clubs even
 * enter (third round, draw in early December). Each cup now has its real
 * entry round, draw dates and match dates:
 *  - a draw only opens on its real draw date, after the previous round;
 *  - tiers enter at their real round (see entryNote per stage);
 *  - August cup football is real only where it is real (DFB-Pokal and
 *    Coppa Italia first rounds, EFL Cup) — never the FA Cup.
 *
 * Game abstraction (documented in the calendar audit): only tier-1/2
 * clubs are simulated, so lower-league/qualifying rounds are not played
 * and the bracket is six stages — the entry stage is contested by the
 * lowest-seeded clubs with the rest receiving a bye into a 32-team
 * second stage, then 16/8/4/2. Stage names/dates/entry tiers follow the
 * real competition; team counts per stage therefore differ from reality
 * where real rounds include lower-league survivors.
 */
export interface CupStageSpec {
  /** Real round name. */
  nameZh: string;
  nameEn: string;
  /** [yearOffset from season start year, MM-DD] of the draw event. */
  draw: [number, string];
  /** [yearOffset, MM-DD] of the match date. */
  match: [number, string];
  /** Which tiers enter at this stage (real calendar). */
  entryZh: string;
  entryEn: string;
}

export interface CupCalendarSpec {
  cupId: string;
  nameZh: string;
  nameEn: string;
  countryZh: string;
  stages: CupStageSpec[];
}

const st = (
  nameZh: string,
  nameEn: string,
  draw: [number, string],
  match: [number, string],
  entryZh = '',
  entryEn = ''
): CupStageSpec => ({ nameZh, nameEn, draw, match, entryZh, entryEn });

export const CUP_CALENDARS: Record<string, CupCalendarSpec> = {
  // FA Cup: qualifying Aug-Oct (non-league, not simulated); League One/Two
  // enter R1 in November; Premier League + Championship enter R3 in
  // January, drawn in early December after R2.
  cup_eng: {
    cupId: 'cup_eng', nameZh: '英格兰足总杯', nameEn: 'FA Cup', countryZh: '英格兰',
    stages: [
      st('第三轮', 'Third Round', [0, '12-08'], [1, '01-10'], '英超+英冠加入（8月仅非联赛资格赛）', 'Premier League + Championship enter (August is non-league qualifying only)'),
      st('第四轮', 'Fourth Round', [1, '01-12'], [1, '02-14']),
      st('第五轮', 'Fifth Round', [1, '02-16'], [1, '03-07']),
      st('1/4决赛', 'Quarter-Final', [1, '03-09'], [1, '04-04']),
      st('半决赛', 'Semi-Final', [1, '04-05'], [1, '04-25']),
      st('决赛', 'Final', [1, '04-27'], [1, '05-16'])
    ]
  },
  // EFL Cup: Championship enters R1 in August, Premier League clubs not in
  // Europe enter R2, European Premier League clubs enter R3 in September.
  cup_eng_lg: {
    cupId: 'cup_eng_lg', nameZh: '英格兰联赛杯', nameEn: 'EFL Cup', countryZh: '英格兰',
    stages: [
      st('第一轮', 'First Round', [0, '06-26'], [0, '08-12'], '英冠加入（英超轮空）', 'Championship enter (Premier League bye)'),
      st('第二轮', 'Second Round', [0, '08-13'], [0, '08-26'], '非欧战英超加入', 'Non-European Premier League clubs enter'),
      st('第三轮', 'Third Round', [0, '08-27'], [0, '09-23'], '欧战英超加入', 'European Premier League clubs enter'),
      st('第四轮', 'Fourth Round', [0, '09-24'], [0, '10-28']),
      st('1/4决赛', 'Quarter-Final', [0, '10-29'], [0, '12-16']),
      st('决赛', 'Final', [0, '12-18'], [1, '03-22'], '半决赛为两回合（游戏合并）', 'Semi-finals are two-legged in reality (merged in game)')
    ]
  },
  // Copa del Rey: La Liga (except Supercopa clubs) + Segunda enter R1 in
  // late October; Supercopa clubs enter at the round of 32 in December.
  cup_esp: {
    cupId: 'cup_esp', nameZh: '西班牙国王杯', nameEn: 'Copa del Rey', countryZh: '西班牙',
    stages: [
      st('第一轮', 'First Round', [0, '10-06'], [0, '10-29'], '西甲（除超级杯球队）+西乙加入', 'La Liga (except Supercopa clubs) + Segunda enter'),
      st('第二轮', 'Second Round', [0, '11-11'], [0, '12-03']),
      st('32强', 'Round of 32', [0, '12-09'], [0, '12-17'], '超级杯球队加入', 'Supercopa clubs enter'),
      st('16强', 'Round of 16', [1, '01-07'], [1, '01-14']),
      st('1/4决赛', 'Quarter-Final', [1, '01-19'], [1, '02-04']),
      st('决赛', 'Final', [1, '02-06'], [1, '04-18'], '半决赛为两回合（游戏合并）', 'Semi-finals are two-legged in reality (merged in game)')
    ]
  },
  // Coppa Italia: Serie B + non-seeded Serie A enter in August (preliminary
  // round is lower-league); top-eight seeds enter at R16 in December.
  cup_ita: {
    cupId: 'cup_ita', nameZh: '意大利杯', nameEn: 'Coppa Italia', countryZh: '意大利',
    stages: [
      st('第一轮', 'First Round', [0, '07-01'], [0, '08-16'], '意乙+非种子意甲加入（8月开赛为真实赛历）', 'Serie B + non-seeded Serie A enter (August start is real)'),
      st('第二轮', 'Second Round', [0, '08-19'], [0, '09-24']),
      st('16强', 'Round of 16', [0, '09-26'], [0, '12-03'], '意甲前八种子加入', 'Top-eight Serie A seeds enter'),
      st('1/4决赛', 'Quarter-Final', [0, '12-05'], [1, '02-04']),
      st('半决赛', 'Semi-Final', [1, '02-06'], [1, '04-22'], '半决赛为两回合（游戏取次回合日）', 'Semi-finals are two-legged in reality (second-leg date used)'),
      st('决赛', 'Final', [1, '04-24'], [1, '05-13'])
    ]
  },
  // DFB-Pokal: Bundesliga + 2. Bundesliga enter R1 in mid-August; the draw
  // is held in June, before the season starts. August is correct here.
  cup_ger: {
    cupId: 'cup_ger', nameZh: '德国杯', nameEn: 'DFB-Pokal', countryZh: '德国',
    stages: [
      st('第一轮', 'First Round', [0, '06-15'], [0, '08-15'], '德甲+德乙加入（6月抽签、8月开赛为真实赛历）', 'Bundesliga + 2. Bundesliga enter (June draw, August start is real)'),
      st('第二轮', 'Second Round', [0, '08-31'], [0, '10-28']),
      st('16强', 'Round of 16', [0, '11-02'], [0, '12-02']),
      st('1/4决赛', 'Quarter-Final', [0, '12-07'], [1, '02-03']),
      st('半决赛', 'Semi-Final', [1, '02-22'], [1, '04-22']),
      st('决赛', 'Final', [1, '04-24'], [1, '05-23'])
    ]
  },
  // Coupe de France: Ligue 2 enters at the seventh round in November,
  // Ligue 1 at the round of 64 in December. August rounds are amateur.
  cup_fra: {
    cupId: 'cup_fra', nameZh: '法国杯', nameEn: 'Coupe de France', countryZh: '法国',
    stages: [
      st('第七轮', 'Seventh Round', [0, '10-22'], [0, '11-15'], '法乙加入（8-10月为业余轮次）', 'Ligue 2 enter (Aug-Oct rounds are amateur)'),
      st('64强', 'Round of 64', [0, '12-01'], [0, '12-20'], '法甲加入', 'Ligue 1 enter'),
      st('32强', 'Round of 32', [0, '12-22'], [1, '01-10']),
      st('16强', 'Round of 16', [1, '01-12'], [1, '02-04']),
      st('1/4决赛', 'Quarter-Final', [1, '02-06'], [1, '03-04']),
      st('决赛', 'Final', [1, '03-06'], [1, '05-22'], '半决赛在4月（游戏合并至决赛阶段）', 'Semi-finals in April in reality (merged in game)')
    ]
  },
  // KNVB Cup: preliminary rounds in September (amateur); Eredivisie +
  // Eerste Divisie enter the first round in late October.
  cup_ned: {
    cupId: 'cup_ned', nameZh: '荷兰杯', nameEn: 'KNVB Cup', countryZh: '荷兰',
    stages: [
      st('第一轮', 'First Round', [0, '09-26'], [0, '10-28'], '荷甲+荷乙加入（9月为业余预选轮）', 'Eredivisie + Eerste Divisie enter (September is amateur preliminaries)'),
      st('第二轮', 'Second Round', [0, '10-31'], [0, '12-16']),
      st('16强', 'Round of 16', [0, '12-19'], [1, '01-13']),
      st('1/4决赛', 'Quarter-Final', [1, '01-16'], [1, '02-03']),
      st('半决赛', 'Semi-Final', [1, '02-06'], [1, '03-03']),
      st('决赛', 'Final', [1, '03-05'], [1, '04-19'])
    ]
  },
  // Taça de Portugal: Liga Portugal 2 enters R2 in September, Primeira
  // Liga enters R3 in October. (Real R4 draw is held with R3; the game
  // draws after R3 so a draw never precedes the previous round.)
  cup_por: {
    cupId: 'cup_por', nameZh: '葡萄牙杯', nameEn: 'Taça de Portugal', countryZh: '葡萄牙',
    stages: [
      st('第三轮', 'Third Round', [0, '09-25'], [0, '10-18'], '葡超加入（葡甲已于9月第二轮加入）', 'Primeira Liga enter (Liga Portugal 2 entered in September)'),
      st('第四轮', 'Fourth Round', [0, '10-20'], [0, '11-22']),
      st('第五轮', 'Fifth Round', [0, '11-25'], [0, '12-17']),
      st('1/4决赛', 'Quarter-Final', [0, '12-19'], [1, '01-14']),
      st('半决赛', 'Semi-Final', [1, '01-16'], [1, '04-22'], '半决赛为两回合（游戏取次回合日）', 'Semi-finals are two-legged in reality (second-leg date used)'),
      st('决赛', 'Final', [1, '04-24'], [1, '05-24'])
    ]
  }
};

export function cupStageDate(seasonStartYear: number, spec: [number, string]): string {
  return `${seasonStartYear + spec[0]}-${spec[1]}`;
}

export interface CupStageDates {
  round: number;
  nameZh: string;
  nameEn: string;
  drawDate: string;
  matchDate: string;
  entryZh: string;
  entryEn: string;
}

/** Resolved calendar for one cup in one season (undefined if unsimulated). */
export function getCupCalendar(cupId: string, seasonStartYear: number): CupStageDates[] | undefined {
  const cal = CUP_CALENDARS[cupId];
  if (!cal) return undefined;
  return cal.stages.map((s, i) => ({
    round: i + 1,
    nameZh: s.nameZh,
    nameEn: s.nameEn,
    drawDate: cupStageDate(seasonStartYear, s.draw),
    matchDate: cupStageDate(seasonStartYear, s.match),
    entryZh: s.entryZh,
    entryEn: s.entryEn
  }));
}

export function getCupStage(cupId: string, seasonStartYear: number, round: number): CupStageDates | undefined {
  return getCupCalendar(cupId, seasonStartYear)?.[round - 1];
}

/**
 * Entry-stage bracket: lowest-seeded clubs contest the entry stage, the
 * rest receive a bye into a 32-team second stage. `seededIds` must be
 * ordered strongest-first. The user's club always contests the entry
 * stage of its main cup (never silently bye'd past its entry round).
 */
export function cupEntryBracket(
  seededIds: string[],
  userClubId?: string
): { participants: string[]; byes: string[] } {
  const n = seededIds.length;
  if (n <= 32) return { participants: [...seededIds], byes: [] };
  const participantCount = 2 * (n - 32);
  let byes = seededIds.slice(0, n - participantCount);
  let participants = seededIds.slice(n - participantCount);
  if (userClubId && byes.includes(userClubId) && participants.length > 0) {
    const swapOut = participants[participants.length - 1];
    byes = byes.map((id) => (id === userClubId ? swapOut : id));
    participants = participants.map((id) => (id === swapOut ? userClubId : id));
  }
  return { participants, byes };
}

export function generateDomesticCupRound1Fixtures(
  cupId: string,
  cupName: string,
  participantIds: string[],
  seasonStartYear: number
): Fixture[] {
  const stage = getCupStage(cupId, seasonStartYear, 1);
  const pool = [...participantIds].sort(() => rng() - 0.5);
  const date = stage?.matchDate ?? `${seasonStartYear + 1}-01-10`;
  const fixtures: Fixture[] = [];
  for (let i = 0; i + 1 < pool.length; i += 2) {
    fixtures.push({
      id: uid('cup'),
      competitionType: 'cup',
      competitionId: cupId,
      competitionName: t(
        `${cupName} ${stage?.nameZh ?? '第一轮'}`,
        `${getCupLabel(cupId, cupName)} ${stage?.nameEn ?? 'First Round'}`
      ),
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
  const stage = getCupStage(cupId, seasonStartYear, round);
  const date = stage?.matchDate ?? addDays(`${seasonStartYear + 1}-05-15`, (round - 6) * 28);
  const enCup = getCupLabel(cupId, cupName);
  const shuffled = [...advancingClubIds].sort(() => rng() - 0.5);
  const fixtures: Fixture[] = [];
  for (let i = 0; i + 1 < shuffled.length; i += 2) {
    fixtures.push({
      id: uid('cup'),
      competitionType: 'cup',
      competitionId: cupId,
      competitionName: t(
        `${cupName} ${stage?.nameZh ?? `第${round}轮`}`,
        `${enCup} ${stage?.nameEn ?? `Round ${round}`}`
      ),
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
    .sort(() => rng() - 0.5)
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
