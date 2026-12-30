/**
 * REQ-H4 长线世界演化审计 — headless 5-season simulation.
 * Usage: npx vite-node scripts/auditFiveSeasons.ts [--seasons 5] [--seed N]
 * The user club is auto-piloted (quick-sim matches, draws resolved);
 * everything else is the AI world evolving on its own.
 */
import { createNewGameWorld } from '../src/data/worldGenerator';
import { quickSimulateMatch } from '../src/engine/matchEngine';
import {
  advanceDay,
  applyMatchResult,
  runInteractiveEuropeanDraw,
  startNextSeason
} from '../src/engine/seasonEngine';
import { sortStandings } from '../src/engine/scheduler';

const args = process.argv.slice(2);
const seasons = Number(args[args.indexOf('--seasons') + 1] ?? 5) || 5;
const seed = Number(args[args.indexOf('--seed') + 1] ?? 20261229) || 20261229;

const state = createNewGameWorld('brighton', '审计教练', undefined, seed);
const t0 = Date.now();

function snapshot(label: string) {
  const clubs = Object.values(state.clubs);
  const players = Object.values(state.players);
  const pl = sortStandings(Object.values(state.standings['premier_league'] ?? {}));
  const xiAge = (clubId: string) => {
    const xi = state.clubs[clubId].tactics.lineup
      .map((id) => state.players[id])
      .filter(Boolean);
    return xi.reduce((s, p) => s + p.age, 0) / Math.max(1, xi.length);
  };
  const plClubs = clubs.filter((c) => c.leagueId === 'premier_league');
  const balances = clubs.map((c) => c.balance).sort((a, b) => a - b);
  const cas = players.map((p) => p.ca).sort((a, b) => b - a);
  const mentality: Record<string, number> = {};
  for (const c of clubs) mentality[c.tactics.mentality] = (mentality[c.tactics.mentality] ?? 0) + 1;
  const wages = players.reduce((s, p) => s + (p.wage ?? 0), 0);
  return {
    label,
    season: state.season,
    date: state.currentDate,
    plChampion: pl[0] ? state.clubs[pl[0].clubId]?.id : null,
    plTopPoints: pl[0]?.points ?? 0,
    plBottomPoints: pl[pl.length - 1]?.points ?? 0,
    plPointsSpread: (pl[0]?.points ?? 0) - (pl[pl.length - 1]?.points ?? 0),
    userRank: pl.findIndex((r) => r.clubId === state.userClubId) + 1,
    userBalance: state.clubs[state.userClubId].balance,
    clubsNegativeBalance: balances.filter((b) => b < 0).length,
    balanceMedian: balances[Math.floor(balances.length / 2)],
    balanceMax: balances[balances.length - 1],
    balanceMin: balances[0],
    playerCount: players.length,
    freeAgents: players.filter((p) => !p.clubId).length,
    caMean: +(cas.reduce((s, v) => s + v, 0) / cas.length).toFixed(1),
    caTop10Mean: +(cas.slice(0, 10).reduce((s, v) => s + v, 0) / 10).toFixed(1),
    caOver170: cas.filter((v) => v >= 170).length,
    caOver185: cas.filter((v) => v >= 185).length,
    ageMean: +(players.reduce((s, p) => s + p.age, 0) / players.length).toFixed(2),
    plXiAgeMean: +(plClubs.reduce((s, c) => s + xiAge(c.id), 0) / plClubs.length).toFixed(2),
    ageOver35: players.filter((p) => p.age >= 35).length,
    weeklyWageTotal: wages,
    maxWeeklyWage: Math.max(...players.map((p) => p.wage ?? 0)),
    reputationRange: [
      Math.min(...clubs.map((c) => c.reputation)),
      Math.max(...clubs.map((c) => c.reputation))
    ],
    mentality,
    globalTransfers: (state.globalTransfers ?? []).length,
    newsCount: state.news.length,
    worldEvents: (state.worldEvents ?? []).length,
    rngDraws: state.rng?.draws
  };
}

const snapshots = [snapshot('开档')];
for (let s = 0; s < seasons; s++) {
  let guard = 0;
  while (!state.seasonEnded && guard < 400) {
    guard++;
    for (const compId of ['ucl', 'uel', 'uecl'] as const) {
      if (state.european[compId].pendingDrawPairs) {
        runInteractiveEuropeanDraw(state, compId);
      }
    }
    const userMatches = state.fixtures.filter(
      (f) =>
        f.date === state.currentDate &&
        !f.played &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    );
    for (const uf of userMatches) {
      applyMatchResult(state, uf, quickSimulateMatch(uf, state.clubs, state.players));
    }
    const bad = state.fixtures.filter(
      (f) => f.date === state.currentDate && !f.played && (!state.clubs[f.homeClubId] || !state.clubs[f.awayClubId])
    );
    if (bad.length) console.error('BAD FIXTURES', state.currentDate, JSON.stringify(bad.slice(0, 5)));
    advanceDay(state);
  }
  snapshots.push(snapshot(`第${s + 1}赛季结束`));
  console.error(`season ${state.season} done in ${Math.round((Date.now() - t0) / 1000)}s, guard=${guard}`);
  if (s < seasons - 1) startNextSeason(state);
}
console.log(JSON.stringify({ seed, seasons, wallMs: Date.now() - t0, snapshots }, null, 1));
