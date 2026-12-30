/**
 * REQ-F6 数据校准 — headless batch calibration of the continuous match sim.
 *
 * Runs a Premier League double round-robin (380 matches, every pair home and
 * away) through the existing quick-sim path (quickSimulateMatch ->
 * stepLiveMatch -> matchSim, no rendering) and reports aggregate stats
 * against real-world target bands.
 *
 * Usage: npx vite-node scripts/calibrateMatches.ts [--matches N] [--json]
 *   --matches N  stride-sample N of the 380 fixtures (default 380)
 */
import { createNewGameWorld } from '../src/data/worldGenerator';
import { quickSimulateMatch } from '../src/engine/matchEngine';

const args = process.argv.slice(2);
const nArg = args.indexOf('--matches');
const maxMatches = nArg >= 0 ? Number(args[nArg + 1]) : 380;

const SEED = 20261229;
const state = createNewGameWorld('arsenal', '校准教练', undefined, SEED);
const pl = Object.values(state.clubs).filter((c) => c.leagueId === 'premier_league');
const teamCA = (id: string) => {
  const xi = state.clubs[id].tactics.lineup
    .map((pid) => state.players[pid])
    .filter(Boolean);
  return xi.reduce((s, p) => s + p.ca, 0) / Math.max(1, xi.length);
};

const fixtures: { home: string; away: string }[] = [];
for (const h of pl) for (const a of pl) if (h.id !== a.id) fixtures.push({ home: h.id, away: a.id });
const stride = Math.max(1, Math.floor(fixtures.length / maxMatches));
const picked = fixtures.filter((_, i) => i % stride === 0).slice(0, maxMatches);

interface Row {
  caDiff: number; hg: number; ag: number; poss: number; passShare: number; shotShare: number;
}
const rows: Row[] = [];
const agg: Record<string, number> = {};
const add = (k: string, v: number) => { agg[k] = (agg[k] ?? 0) + v; };
const t0 = Date.now();

picked.forEach(({ home, away }, i) => {
  const fixture = {
    ...state.fixtures[0],
    id: `cal-${i}-${home}-${away}`,
    homeClubId: home,
    awayClubId: away,
    competitionType: 'league' as const,
    tieId: undefined,
    round: 1
  };
  const m = quickSimulateMatch(fixture as never, state.clubs, state.players);
  const met = m.sim!.metrics;
  add('goals', m.homeScore + m.awayScore);
  add('homeGoals', m.homeScore);
  add('awayGoals', m.awayScore);
  add('shots', m.homeShots + m.awayShots);
  add('onTarget', m.homeShotsOnTarget + m.awayShotsOnTarget);
  add('xg', m.homeXG + m.awayXG);
  add('fouls', m.homeFouls + m.awayFouls);
  add('corners', m.homeCorners + m.awayCorners);
  add('yellows', [...m.homePlayers, ...m.awayPlayers].filter((p) => p.yellowCard).length);
  add('reds', [...m.homePlayers, ...m.awayPlayers].filter((p) => p.redCard).length);
  add('passes', met.passes);
  add('passesComplete', met.passesComplete);
  add('tackles', met.tackles);
  add('interceptions', met.interceptions);
  add('crosses', met.crosses);
  add('throwIns', met.throwIns);
  add('offsides', met.offsides);
  add('blocks', met.blocks ?? 0);
  add('qDiff', m.sim!.quality.home - m.sim!.quality.away);
  add('qHome', m.sim!.quality.home);
  add('teleports', met.teleports);
  add('legalBad', met.legalChanges === met.possessionChanges ? 0 : 1);
  add('steps', met.steps);
  if (m.homeScore > m.awayScore) add('homeWins', 1);
  else if (m.homeScore === m.awayScore) add('draws', 1);
  else add('awayWins', 1);
  if (m.homeScore + m.awayScore === 0) add('nilNil', 1);
  rows.push({
    caDiff: teamCA(home) - teamCA(away),
    hg: m.homeScore,
    ag: m.awayScore,
    poss: m.homePossessionTicks / Math.max(1, m.homePossessionTicks + m.awayPossessionTicks),
    passShare: (met.passesBySide?.home ?? 0) / Math.max(1, met.passes),
    shotShare: m.homeShots / Math.max(1, m.homeShots + m.awayShots)
  });
});

const n = picked.length;
const per = (k: string) => +((agg[k] ?? 0) / n).toFixed(3);
const mx = rows.reduce((s, r) => s + r.caDiff, 0) / n;
const my = rows.reduce((s, r) => s + r.poss, 0) / n;
let num = 0, dx = 0, dy = 0;
for (const r of rows) {
  num += (r.caDiff - mx) * (r.poss - my);
  dx += (r.caDiff - mx) ** 2;
  dy += (r.poss - my) ** 2;
}
const corr = (ys: number[]) => {
  const myy = ys.reduce((s, v) => s + v, 0) / ys.length;
  let n2 = 0, d2 = 0;
  rows.forEach((r, i) => { n2 += (r.caDiff - mx) * (ys[i] - myy); d2 += (ys[i] - myy) ** 2; });
  return n2 / Math.sqrt(dx * d2);
};
const buckets = ([[-99, -10], [-10, -5], [-5, -2], [-2, 2], [2, 5], [5, 10], [10, 99]] as const)
  .map(([lo, hi]) => {
    const b = rows.filter((r) => r.caDiff >= lo && r.caDiff < hi);
    if (!b.length) return null;
    return {
      caDiff: `${lo}..${hi}`,
      n: b.length,
      homeWin: +(b.filter((r) => r.hg > r.ag).length / b.length).toFixed(3),
      draw: +(b.filter((r) => r.hg === r.ag).length / b.length).toFixed(3),
      awayWin: +(b.filter((r) => r.hg < r.ag).length / b.length).toFixed(3),
      homePoss: +(b.reduce((s, r) => s + r.poss, 0) / b.length).toFixed(3),
      goals: +(b.reduce((s, r) => s + r.hg + r.ag, 0) / b.length).toFixed(2)
    };
  })
  .filter(Boolean);

const xiCas = pl.map((c) => ({ club: c.id, xiCA: +teamCA(c.id).toFixed(1) }))
  .sort((a, b) => b.xiCA - a.xiCA);

console.log(JSON.stringify({
  seed: SEED,
  matches: n,
  wallMs: Date.now() - t0,
  visualSecPerMatch: +(((agg.steps ?? 0) / n) * 0.05).toFixed(1),
  goals: per('goals'),
  homeGoals: per('homeGoals'),
  awayGoals: per('awayGoals'),
  shots: per('shots'),
  onTarget: per('onTarget'),
  onTargetPct: +(((agg.onTarget ?? 0) / Math.max(1, agg.shots ?? 1))).toFixed(3),
  xg: per('xg'),
  passes: per('passes'),
  passAcc: +(((agg.passesComplete ?? 0) / Math.max(1, agg.passes ?? 1))).toFixed(4),
  fouls: per('fouls'),
  yellows: per('yellows'),
  reds: per('reds'),
  corners: per('corners'),
  tackles: per('tackles'),
  interceptions: per('interceptions'),
  crosses: per('crosses'),
  throwIns: per('throwIns'),
  offsides: per('offsides'),
  blocks: per('blocks'),
  homeWin: per('homeWins'),
  draw: per('draws'),
  awayWin: per('awayWins'),
  nilNil: per('nilNil'),
  teleports: agg.teleports ?? 0,
  legalBadMatches: agg.legalBad ?? 0,
  corrCaDiffHomePoss: +(num / Math.sqrt(dx * dy)).toFixed(3),
  corrCaDiffHomePassShare: +corr(rows.map((r) => r.passShare)).toFixed(3),
  corrCaDiffHomeShotShare: +corr(rows.map((r) => r.shotShare)).toFixed(3),
  qDiff: per('qDiff'), qHome: per('qHome'),
  buckets,
  xiCas
}, null, 1));
