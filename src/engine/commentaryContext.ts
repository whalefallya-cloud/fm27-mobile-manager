/**
 * Commentary context, shared by the legacy event engine (matchEngine)
 * and the continuous simulation (matchSim).
 *
 * Depth rule: a clause is appended only when it carries a fact the
 * event line does not already carry, and every fact is grounded in
 * recorded data — the score progression reconstructed from this
 * match's own goal events, the stakes classification fixed at
 * kickoff, the scorer's season tally, his scoring streak across the
 * club's recent played fixtures, a previous goal he scored *for*
 * today's opponent (the only former-club evidence the fixture record
 * holds), or the head-to-head history. No data, no clause: routine
 * events stay clean rather than repeating minute-and-score padding.
 *
 * The kickoff snapshot keeps the persisted shape declared in
 * LiveMatchState (seasonByPlayer + headToHead) and additionally
 * carries optional streak/former-club/form fields. They are optional
 * on read, so saves written before they existed simply produce fewer
 * clauses, never a crash.
 */
import type { Fixture, LiveMatchState, MatchEvent, Player } from '../types/game';
import { t } from '../i18n';

type BaseContext = NonNullable<LiveMatchState['commentaryContext']>;

/** Optional snapshot extensions; absent in old saves. */
export interface CommentaryContextExt extends BaseContext {
  /** Consecutive recent club matches (before today) in which the player scored. */
  scoringStreakByPlayer?: Record<string, number>;
  /** Player ids who previously scored a recorded goal for today's opponent. */
  scoredForOpponent?: Record<string, true>;
  /** Last-five league form (most recent last), e.g. "WWDLW". */
  homeForm?: string;
  awayForm?: string;
}

export function buildCommentaryContext(
  fixture: Fixture,
  players: Record<string, Player>,
  historyFixtures?: Fixture[],
  squadPlayerIds?: string[]
): BaseContext {
  const seasonByPlayer: BaseContext['seasonByPlayer'] = {};
  // Perf: AI fast-sim runs thousands of matches; only snapshot the two
  // squads (lineup+bench ids when provided) instead of scanning everyone.
  const candidates = squadPlayerIds
    ? squadPlayerIds.map((id) => players[id]).filter(Boolean)
    : Object.values(players).filter(
        (p) => p.clubId === fixture.homeClubId || p.clubId === fixture.awayClubId
      );
  for (const p of candidates) {
    seasonByPlayer[p.id] = {
      goals: p.seasonStats.goals,
      assists: p.seasonStats.assists,
      appearances: p.seasonStats.appearances
    };
  }

  const ext: CommentaryContextExt = { seasonByPlayer };
  if (historyFixtures) {
    const played = historyFixtures
      .filter((f) => f.played && f.id !== fixture.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    const meetings = played.filter(
      (f) =>
        (f.homeClubId === fixture.homeClubId && f.awayClubId === fixture.awayClubId) ||
        (f.homeClubId === fixture.awayClubId && f.awayClubId === fixture.homeClubId)
    );
    if (meetings.length > 0) {
      let homeWins = 0;
      let draws = 0;
      let awayWins = 0;
      for (const m of meetings) {
        const hg = m.homeClubId === fixture.homeClubId ? (m.homeGoals ?? 0) : (m.awayGoals ?? 0);
        const ag = m.homeClubId === fixture.homeClubId ? (m.awayGoals ?? 0) : (m.homeGoals ?? 0);
        if (hg > ag) homeWins++;
        else if (hg < ag) awayWins++;
        else draws++;
      }
      const last = meetings[0];
      ext.headToHead = {
        meetings: meetings.length,
        homeWins,
        draws,
        awayWins,
        lastScore: `${last.homeGoals ?? 0}-${last.awayGoals ?? 0}`
      };
    }

    // Scoring streak + former-club evidence + team form, all read off
    // the recorded fixture list. Only fixtures with scorer records can
    // prove a streak or a goal for the opponent; where the record is
    // silent we say nothing.
    const candidateIds = new Set(candidates.map((p) => p.id));
    const streak: Record<string, number> = {};
    const scoredForOpponent: Record<string, true> = {};
    for (const side of ['home', 'away'] as const) {
      const clubId = side === 'home' ? fixture.homeClubId : fixture.awayClubId;
      const oppId = side === 'home' ? fixture.awayClubId : fixture.homeClubId;
      const clubMatches = played.filter(
        (f) => f.homeClubId === clubId || f.awayClubId === clubId
      );
      const form = clubMatches
        .slice(0, 5)
        .map((f) => {
          const gf = f.homeClubId === clubId ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
          const ga = f.homeClubId === clubId ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
          return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        })
        .reverse()
        .join('');
      if (form.length >= 3) {
        if (side === 'home') ext.homeForm = form;
        else ext.awayForm = form;
      }
      for (const p of candidates) {
        if (p.clubId !== clubId) continue;
        let run = 0;
        for (const f of clubMatches.slice(0, 6)) {
          if (!f.goalScorers) break;
          if (f.goalScorers.some((g) => g.playerId === p.id && g.clubId === clubId)) run++;
          else break;
        }
        if (run >= 2) streak[p.id] = run;
      }
      for (const f of played) {
        for (const g of f.goalScorers ?? []) {
          if (g.clubId === oppId && candidateIds.has(g.playerId)) {
            const scorer = players[g.playerId];
            if (scorer && scorer.clubId === clubId) scoredForOpponent[g.playerId] = true;
          }
        }
      }
    }
    if (Object.keys(streak).length > 0) ext.scoringStreakByPlayer = streak;
    if (Object.keys(scoredForOpponent).length > 0) ext.scoredForOpponent = scoredForOpponent;
  }
  return ext;
}

const ordinal = (n: number) =>
  n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;

interface ScoreState {
  home: number;
  away: number;
  /** Goal events already on record before the current event. */
  priorGoals: { minute: number; clubId?: string }[];
}

/**
 * Score progression from the match's own goal events. The event being
 * annotated is not yet in state.events (both engines append after
 * asking for the clause), so prior goals + this event = the score now.
 */
function scoreBefore(state: LiveMatchState): ScoreState {
  const priorGoals = state.events
    .filter((e) => e.type === 'goal' || e.type === 'penalty_scored')
    .map((e) => ({ minute: e.minute, clubId: e.clubId }))
    .sort((a, b) => a.minute - b.minute);
  return {
    home: priorGoals.filter((g) => g.clubId === state.homeClubId).length,
    away: priorGoals.filter((g) => g.clubId === state.awayClubId).length,
    priorGoals
  };
}

function stakesClause(state: LiveMatchState, leading: 'home' | 'away' | 'level'): string | null {
  const kind = state.matchday?.stakesKind;
  if (!kind || kind === 'league' || kind === 'friendly') return null;
  if (kind === 'derby') {
    return leading === 'level'
      ? t('德比战的看台不会接受这个比分。', 'Neither end of this derby will settle for that scoreline.')
      : t('德比战里，这一球的分量远不止比分。', 'In a derby, that goal weighs far more than the scoreline.');
  }
  if (kind === 'final') {
    return leading === 'level'
      ? t('决赛的天平又回到了原点。', 'The final is back on a knife edge.')
      : t('奖杯此刻离领先的一方更近了一步。', 'The trophy just moved a step closer to the side in front.');
  }
  if (kind === 'relegation') {
    return t(
      '保级战里，每一分都可能决定赛季的去向。',
      'In a relegation fight, every point can decide where the season ends.'
    );
  }
  if (kind === 'cup') {
    return t('淘汰赛没有次回合的余地，比分就是全部。', 'Knockout football offers no second leg — the score is everything.');
  }
  if (kind === 'europe') {
    return t('欧战之夜，这样的比分足够让客队球迷安静下来。', 'On a European night, a scoreline like this silences an away end.');
  }
  return null;
}

export function commentaryContextClause(
  state: LiveMatchState,
  event: Omit<MatchEvent, 'id'>
): string | null {
  const ctx = state.commentaryContext as CommentaryContextExt | undefined;
  const mp = event.playerId
    ? [...state.homePlayers, ...state.awayPlayers].find((m) => m.playerId === event.playerId)
    : undefined;
  const season = event.playerId ? ctx?.seasonByPlayer[event.playerId] : undefined;

  switch (event.type) {
    case 'goal':
    case 'penalty_scored': {
      const before = scoreBefore(state);
      const isHome = event.clubId === state.homeClubId;
      const home = before.home + (isHome ? 1 : 0);
      const away = before.away + (isHome ? 0 : 1);
      const mine = isHome ? home : away;
      const theirs = isHome ? away : home;
      const wasMine = isHome ? before.home : before.away;
      const wasTheirs = isHome ? before.away : before.home;
      const minute = event.minute;
      const facts: string[] = [];

      // 1) What the goal did to the match — the score progression.
      if (mine === theirs && wasMine < wasTheirs) {
        facts.push(
          minute >= 85
            ? t(
                `第 ${minute} 分钟扳平，比分来到 ${home}-${away}，到手的三分就这样飞了。`,
                `Level at ${home}-${away} in the ${minute}th minute — three points snatched away at the death.`
              )
            : t(
                `比分扳成 ${home}-${away}，落后的局面被抹平了。`,
                `That levels it at ${home}-${away} and wipes out the deficit.`
              )
        );
      } else if (mine === theirs + 1 && wasMine <= wasTheirs) {
        const trailed = wasMine < wasTheirs || before.priorGoals.some((g) => g.clubId !== event.clubId);
        facts.push(
          minute >= 85
            ? t(
                `第 ${minute} 分钟的进球把比分改写成 ${home}-${away}，留给对手的时间不多了。`,
                `A ${minute}th-minute goal makes it ${home}-${away}, with almost no time left to answer.`
              )
            : trailed && before.priorGoals.length > 0
              ? t(
                  `从落后到反超，比分现在是 ${home}-${away}。`,
                  `From behind to in front — it is ${home}-${away} now.`
                )
              : t(
                  `僵局被打破，比分 ${home}-${away}。`,
                  `The deadlock is broken: ${home}-${away}.`
                )
        );
      } else if (mine === theirs + 2) {
        facts.push(
          t(
            `两球的优势了，比分 ${home}-${away}，比赛的主动权彻底易手。`,
            `A two-goal cushion at ${home}-${away}; control of this match has changed hands.`
          )
        );
      } else if (mine < theirs) {
        facts.push(
          t(
            `比分追成 ${home}-${away}，还差一球，悬念回来了。`,
            `Back to ${home}-${away} — one more and this is alive again.`
          )
        );
      } else if (mine >= theirs + 3) {
        facts.push(
          t(
            `比分已经是 ${home}-${away}，这场比赛基本失去悬念。`,
            `At ${home}-${away}, this contest is effectively settled.`
          )
        );
      }

      // 2) The scorer's own story: old club, streak, season tally.
      if (event.playerId && ctx?.scoredForOpponent?.[event.playerId]) {
        facts.push(
          t(
            '面对曾经效力过的球队进球，他没有庆祝。',
            'Against his former club, he does not celebrate.'
          )
        );
      } else if (event.playerId && (ctx?.scoringStreakByPlayer?.[event.playerId] ?? 0) >= 2) {
        const run = (ctx!.scoringStreakByPlayer![event.playerId] ?? 0) + 1;
        facts.push(
          t(
            `他已经连续 ${run} 场比赛取得进球。`,
            `He has now scored in ${run} straight matches.`
          )
        );
      } else if (mp && season) {
        const tally = season.goals + mp.goals;
        if (mp.goals >= 2) {
          facts.push(
            t(
              `这是他本场第 ${mp.goals} 球，本赛季第 ${tally} 球。`,
              `His ${ordinal(mp.goals)} of the match and ${ordinal(tally)} of the season.`
            )
          );
        } else if (tally === 1 || tally % 5 === 0) {
          facts.push(
            t(
              tally === 1
                ? '这是他本赛季的第一个进球。'
                : `这是他本赛季第 ${tally} 球。`,
              tally === 1
                ? 'His first goal of the season.'
                : `That is his ${ordinal(tally)} goal of the season.`
            )
          );
        }
      }

      // 3) Stakes, only on the goals that swing the match late or level.
      if (facts.length < 2 && (minute >= 75 || mine === theirs)) {
        const stakes = stakesClause(state, mine > theirs ? (isHome ? 'home' : 'away') : 'level');
        if (stakes) facts.push(stakes);
      }
      return facts.length ? facts.slice(0, 2).join(' ') : null;
    }
    case 'penalty_missed': {
      const before = scoreBefore(state);
      const isHome = event.clubId === state.homeClubId;
      const mine = isHome ? before.home : before.away;
      const theirs = isHome ? before.away : before.home;
      if (mine === theirs) {
        return t(
          `点球没进，比分还是 ${before.home}-${before.away}，领先的机会被放走了。`,
          `The penalty is missed and it stays ${before.home}-${before.away} — the chance to lead is gone.`
        );
      }
      if (mine === theirs - 1) {
        return t(
          '这是扳平比分的点球，却被浪费了。',
          'That was the penalty to level the match, wasted.'
        );
      }
      return null;
    }
    case 'shot_saved': {
      const isHome = event.clubId !== state.awayClubId;
      const saves =
        (isHome ? state.awayShotsOnTarget : state.homeShotsOnTarget) -
        (isHome ? state.awayScore : state.homeScore);
      if (saves >= 2) {
        const before = scoreBefore(state);
        const level = before.home === before.away;
        return t(
          `这是他本场第 ${saves} 次扑救${level ? '，比分能保持均势，他功不可没' : ''}。`,
          `His ${ordinal(saves)} save of the match${level ? ' — he is a big reason the scores are level' : ''}.`
        );
      }
      if (mp && mp.shots >= 2) {
        return t(
          `这是他本场第 ${mp.shots} 次射门${mp.goals === 0 ? '，还没有进球' : ''}。`,
          `His ${ordinal(mp.shots)} attempt of the match${mp.goals === 0 ? ', still without a goal' : ''}.`
        );
      }
      return null;
    }
    case 'corner': {
      const corners =
        event.clubId === state.awayClubId ? state.awayCorners : state.homeCorners;
      if (corners >= 2) {
        return t(
          corners >= 5
            ? `这是本队本场第 ${corners} 个角球，定位球的压力在累积。`
            : `这是本队本场第 ${corners} 个角球。`,
          corners >= 5
            ? `Their ${ordinal(corners)} corner of the match — the set-piece pressure is building.`
            : `Their ${ordinal(corners)} corner of the match.`
        );
      }
      return null;
    }
    case 'shot_wide':
    case 'woodwork': {
      // Attempt count from the event record itself, so repeat
      // attempts by the same player never read verbatim-identical.
      const priorAttempts = state.events.filter(
        (e) =>
          e.playerId === event.playerId &&
          (e.type === 'shot_wide' || e.type === 'woodwork' || e.type === 'shot_saved')
      ).length;
      const attempts = Math.max(priorAttempts + 1, mp?.shots ?? 0);
      if (attempts >= 2) {
        const scored = (mp?.goals ?? 0) > 0;
        return t(
          scored
            ? `这是他本场第 ${attempts} 次射门，此前已经取得进球。`
            : `这是他本场第 ${attempts} 次射门，还没有进球。`,
          scored
            ? `His ${ordinal(attempts)} attempt of the match, having already scored.`
            : `His ${ordinal(attempts)} attempt of the match, still without a goal.`
        );
      }
      return null;
    }
    case 'tackle': {
      const fouls = event.clubId === state.awayClubId ? state.awayFouls : state.homeFouls;
      if (fouls < 2) return null;
      return t(
        fouls >= 10
          ? `这是本队本场第 ${fouls} 次犯规，裁判的容忍度快到头了。`
          : `这是本队本场第 ${fouls} 次犯规。`,
        fouls >= 10
          ? `His team's ${ordinal(fouls)} foul of the match; the referee's patience is wearing thin.`
          : `His team's ${ordinal(fouls)} foul of the match.`
      );
    }
    case 'offside': {
      const prior = state.events.filter(
        (e) => e.type === 'offside' && e.clubId === event.clubId
      ).length;
      return prior >= 1
        ? t(
            prior >= 3
              ? `这是本队本场第 ${prior + 1} 次越位，反越位防线把他们吃得死死的。`
              : `这是本队本场第 ${prior + 1} 次越位。`,
            prior >= 3
              ? `Their ${ordinal(prior + 1)} offside of the match — the offside trap has them figured out.`
              : `Their ${ordinal(prior + 1)} offside of the match.`
          )
        : null;
    }
    case 'yellow': {
      const priorYellows = state.events.filter(
        (e) => e.type === 'yellow' && e.playerId && e.playerId === event.playerId
      ).length;
      if (priorYellows >= 1) {
        return t('他身上已经有一张黄牌了，再犯规就要离场。', 'He is already on a booking — one more foul and he walks.');
      }
      const teamYellows = state.events.filter(
        (e) => e.type === 'yellow' && e.clubId === event.clubId
      ).length;
      return teamYellows >= 3
        ? t(
            `这是本队本场第 ${teamYellows + 1} 张黄牌，防线接下来要收着踢了。`,
            `Their ${ordinal(teamYellows + 1)} booking of the match; the back line must tread carefully now.`
          )
        : null;
    }
    case 'red': {
      const before = scoreBefore(state);
      const isHome = event.clubId === state.homeClubId;
      const mine = isHome ? before.home : before.away;
      const theirs = isHome ? before.away : before.home;
      const left = Math.max(0, 90 - event.minute);
      const situation =
        mine > theirs
          ? t(
              `领先的一方少打一人，剩下的 ${left} 分钟只能守了。`,
              `The side in front is down to ten and must defend the lead for ${left} minutes.`
            )
          : mine < theirs
            ? t(
                `本就落后又少打一人，翻盘的路几乎被堵死了。`,
                `Behind and now down to ten — the comeback route is almost shut.`
              )
            : t(
                `均势被打破，接下来 ${left} 分钟将是十人应战。`,
                `The balance is broken: ${left} minutes with ten men ahead.`
              );
      return t(
        `第 ${event.minute} 分钟的红牌，比分还是 ${before.home}-${before.away}。${situation}`,
        `A red card in the ${event.minute}th minute with the score at ${before.home}-${before.away}. ${situation}`
      );
    }
    case 'sub': {
      const before = scoreBefore(state);
      const isHome = event.clubId === state.homeClubId;
      const mine = isHome ? before.home : before.away;
      const theirs = isHome ? before.away : before.home;
      if (event.minute >= 60 && mine < theirs) {
        return t(
          `比分 ${before.home}-${before.away} 落后，这次换人是冲着改写比分来的。`,
          `Trailing at ${before.home}-${before.away}, this change is made to chase the game.`
        );
      }
      if (event.minute >= 75 && mine > theirs) {
        return t(
          `领先时换人，意图很明确：把 ${before.home}-${before.away} 的比分守到终场。`,
          `A change while in front, with one job: protect the ${before.home}-${before.away} lead.`
        );
      }
      if (season && season.goals >= 8) {
        return t(
          `他本赛季已有 ${season.goals} 球入账，替补登场自带威胁。`,
          `He arrives with ${season.goals} goals this season — a genuine threat off the bench.`
        );
      }
      return null;
    }
    case 'injury': {
      if (season && season.appearances >= 10) {
        return t(
          `他本赛季已出场 ${season.appearances} 次，这次伤退会打乱球队的轮换。`,
          `He has made ${season.appearances} appearances this season; losing him disrupts the rotation.`
        );
      }
      return null;
    }
    case 'halftime': {
      const before = scoreBefore(state);
      const scorers = before.priorGoals
        .map((g) => `${g.minute}'`)
        .join('、');
      const totalShots = state.homeShots + state.awayShots;
      const lead =
        before.home === before.away
          ? before.home === 0
            ? t('上半场互交白卷', 'Goalless at the break')
            : t(`上半场战成 ${before.home}-${before.away}`, `Level at ${before.home}-${before.away} at the break`)
          : t(
              `上半场比分 ${before.home}-${before.away}，进球出现在 ${scorers}`,
              `Half-time: ${before.home}-${before.away}, the goal(s) coming in the ${scorers.replace(/、/g, ', ')} minute(s)`
            );
      return t(
        `${lead}。双方合计 ${totalShots} 次射门，射正 ${state.homeShotsOnTarget}-${state.awayShotsOnTarget}。`,
        `${lead}. ${totalShots} shots between the sides, ${state.homeShotsOnTarget}-${state.awayShotsOnTarget} on target.`
      );
    }
    case 'fulltime': {
      const before = scoreBefore(state);
      const home = Math.max(before.home, state.homeScore);
      const away = Math.max(before.away, state.awayScore);
      const lateWinner = before.priorGoals.some(
        (g) => g.minute >= 85 && Math.abs(home - away) === 1
      );
      const parts: string[] = [];
      if (lateWinner) {
        parts.push(
          t(
            `胜负直到最后时刻才分出，最终比分 ${home}-${away}。`,
            `Decided at the very end: ${home}-${away}.`
          )
        );
      }
      const stakes = stakesClause(state, home > away ? 'home' : home < away ? 'away' : 'level');
      if (stakes && state.matchday && state.matchday.stakesLevel >= 2) parts.push(stakes);
      const h2h = ctx?.headToHead;
      if (h2h) {
        parts.push(
          t(
            `两队近 ${h2h.meetings + 1} 次交手，主队 ${h2h.homeWins + (home > away ? 1 : 0)} 胜 ${h2h.draws + (home === away ? 1 : 0)} 平 ${h2h.awayWins + (home < away ? 1 : 0)} 负。`,
            `Across the last ${h2h.meetings + 1} meetings it is now ${h2h.homeWins + (home > away ? 1 : 0)} home wins, ${h2h.draws + (home === away ? 1 : 0)} draws, ${h2h.awayWins + (home < away ? 1 : 0)} away wins.`
          )
        );
      } else if (parts.length === 0) {
        parts.push(
          t(
            `全场射门 ${state.homeShots}-${state.awayShots}，预期进球 ${state.homeXG.toFixed(2)}-${state.awayXG.toFixed(2)}。`,
            `Shots finished ${state.homeShots}-${state.awayShots}, xG ${state.homeXG.toFixed(2)}-${state.awayXG.toFixed(2)}.`
          )
        );
      }
      return parts.join(' ');
    }
    case 'kickoff': {
      const parts: string[] = [];
      const h2h = ctx?.headToHead;
      if (h2h?.lastScore) {
        parts.push(
          t(
            `两队上一次交手战成 ${h2h.lastScore}，近 ${h2h.meetings} 次碰面主队 ${h2h.homeWins} 胜 ${h2h.draws} 平 ${h2h.awayWins} 负。`,
            `The last meeting finished ${h2h.lastScore}; across the last ${h2h.meetings} the hosts have ${h2h.homeWins} wins to ${h2h.awayWins}, with ${h2h.draws} draws.`
          )
        );
      }
      if (ctx?.homeForm && ctx?.awayForm) {
        const formZh = (f: string) =>
          f.split('').map((c) => (c === 'W' ? '胜' : c === 'D' ? '平' : '负')).join('');
        parts.push(
          t(
            `近况方面，主队近 ${ctx.homeForm.length} 场${formZh(ctx.homeForm)}，客队${formZh(ctx.awayForm)}。`,
            `Form guide: hosts ${ctx.homeForm}, visitors ${ctx.awayForm} over their last ${ctx.homeForm.length}.`
          )
        );
      }
      return parts.length ? parts.join(' ') : null;
    }
    default:
      return null;
  }
}
