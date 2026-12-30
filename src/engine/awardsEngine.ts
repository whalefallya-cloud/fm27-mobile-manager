import type {
  AwardCeremonyPayload,
  AwardNominee,
  GameState,
  Player
} from '../types/game';
import { clamp, createEmptyPeriodStats, positionLabel, uid } from './utils';
import { sortStandings } from './scheduler';
import { grantManagerXP } from './managerEngine';
import { displayClubName, displayPlayerName, getLanguage, t } from '../i18n';
import { displayLeague } from '../i18n/gameLabels';

const TOP5_LEAGUE_IDS = new Set([
  'premier_league',
  'la_liga',
  'serie_a',
  'bundesliga',
  'ligue_1'
]);

function playerDisplayPos(p: Player): string {
  const pos = getLanguage() === 'en' ? p.position : positionLabel(p.position);
  return p.primaryRole ? `${pos}/${p.primaryRole}` : pos;
}

function clubLabel(club: { id?: string; name: string; shortName?: string } | undefined | null, short = false): string {
  if (!club) return '-';
  return displayClubName(club, short);
}

function leagueLabel(league: { id?: string; name: string } | undefined | null): string {
  if (!league) return '';
  return t(league.name, displayLeague(league, 'en'));
}

/**
 * One-line basis for a period award. The ranking is by 评选分 (a
 * composite of average rating, goals, assists, clean sheets and MOTM
 * awards), so the score and every ingredient that fed it are printed
 * next to the name — a ranking whose displayed stats contradict the
 * order (higher average ranked below lower) reads as broken.
 */
function periodStatSummary(
  periodLabelZh: string,
  periodLabelEn: string,
  stats: {
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    motmCount: number;
  },
  avg: number,
  score: number
): string {
  const extrasZh = [
    stats.cleanSheets > 0 ? `零封${stats.cleanSheets}` : '',
    stats.motmCount > 0 ? `全场最佳${stats.motmCount}次` : ''
  ].filter(Boolean);
  const extrasEn = [
    stats.cleanSheets > 0 ? `${stats.cleanSheets} clean sheet(s)` : '',
    stats.motmCount > 0 ? `${stats.motmCount} MOTM` : ''
  ].filter(Boolean);
  return t(
    `${periodLabelZh} ${stats.appearances}场 · 均分 ${avg.toFixed(2)} · ${stats.goals}球${stats.assists}助${extrasZh.length ? ` · ${extrasZh.join(' · ')}` : ''} · 评选分 ${score}`,
    `${periodLabelEn} ${stats.appearances} apps · Avg ${avg.toFixed(2)} · ${stats.goals}G ${stats.assists}A${extrasEn.length ? ` · ${extrasEn.join(' · ')}` : ''} · Score ${score}`
  );
}

function getLeagueRankMap(state: GameState): Record<string, number> {
  const rankMap: Record<string, number> = {};
  for (const [lid, table] of Object.entries(state.standings)) {
    void lid;
    const sorted = sortStandings(Object.values(table));
    sorted.forEach((row, idx) => {
      rankMap[row.clubId] = idx + 1;
    });
  }
  return rankMap;
}

function scoreBallonDor(p: Player, state: GameState, rankMap: Record<string, number>): number {
  const apps = p.seasonStats.appearances;
  const lastSeason = p.careerHistory.find((h) => h.season === state.season - 1);
  if (apps < 6 && !lastSeason && (p.careerTotals?.appearances ?? 0) < 15) return 0;
  const avg =
    p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
  const club = p.clubId ? state.clubs[p.clubId] : null;
  const league = club ? state.leagues[club.leagueId] : null;
  const rank = club ? (rankMap[club.id] ?? 12) : 18;
  const leagueTierMult = league && TOP5_LEAGUE_IDS.has(league.id) ? 1.15 : league?.tier === 1 ? 0.96 : 0.72;
  const teamSuccess = clamp((21 - rank) * 2.2, 0, 44) + ((club?.reputation ?? 65) - 65) * 0.45;
  const gVal = p.seasonStats.goals * 8.5 + (p.careerTotals?.goals ?? 0) * 0.15;
  const aVal = p.seasonStats.assists * 6.5 + (p.careerTotals?.assists ?? 0) * 0.12;
  const gkVal = p.position === 'GK' ? p.seasonStats.cleanSheets * 7.2 : 0;
  const defVal = p.position === 'DEF' ? p.seasonStats.cleanSheets * 3.8 + p.seasonStats.tacklesWon * 0.5 : 0;
  const autumnIndiv =
    (avg - 6.2) * 140 + (gVal + aVal + gkVal + defVal) * leagueTierMult + (p.seasonStats.motmCount ?? 0) * 10;

  let lastSeasonScore = autumnIndiv;
  if (lastSeason && lastSeason.appearances >= 12) {
    const lsGoals = lastSeason.goals * 5.2 + lastSeason.assists * 4.0;
    const lsRate = (lastSeason.avgRating - 6.25) * 115;
    lastSeasonScore = Math.max(0, (lsGoals * leagueTierMult + lsRate) * 1.15);
  }
  // Full calendar year: 55% previous spring run + 45% current autumn run (scaled consistently)
  const calendarScore = lastSeasonScore * 0.55 + autumnIndiv * 0.45 * 1.45;
  const repBase = (p.ca - 135) * 1.4;
  return Math.max(0, Math.round(calendarScore + teamSuccess + repBase));
}

function recordPlayerAward(
  player: Player,
  ceremony: AwardCeremonyPayload,
  rank: number,
  score: number,
  clubName: string,
  detailText: string
): void {
  player.awardsWon ??= [];
  player.awardsWon.unshift({
    id: uid('aw'),
    awardId: ceremony.awardId,
    awardName: ceremony.awardName,
    scope: ceremony.scope,
    season: ceremony.season,
    date: ceremony.date,
    rank,
    score,
    clubName,
    detailText
  });
  player.careerTotals ??= {
    appearances: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    motmCount: 0,
    totwCount: 0,
    potmCount: 0,
    trophies: 0
  };
  if (ceremony.awardId === 'totw') player.careerTotals.totwCount += 1;
  if (ceremony.awardId === 'potm' && rank === 1) player.careerTotals.potmCount += 1;
  if (rank === 1 && (ceremony.scope === 'season' || ceremony.scope === 'global')) {
    player.careerTotals.trophies += 1;
  }
}


/**
 * Competition narrative for an award: how close the race was, what the
 * winner's club is doing, and where the user's club sits in it. Built
 * only from the ranked list, the standings and past ceremonies of the
 * same award — a layer with no supporting fact is omitted, and the
 * 2nd-5th names become a one-line appendix instead of five stat rows.
 */
function awardCompetitionLines(
  state: GameState,
  ceremony: AwardCeremonyPayload
): string[] {
  const lines: string[] = [];
  const [winner, runnerUp] = ceremony.topList;
  if (!winner) return lines;
  const gap = runnerUp ? winner.score - runnerUp.score : undefined;
  const isGoalsRace = ceremony.awardId === 'league_boot' || ceremony.awardId === 'golden_glove';
  if (runnerUp && gap !== undefined) {
    if (isGoalsRace) {
      lines.push(
        gap === 0
          ? t(
              `这场争夺咬到了最后：${runnerUp.name}（${runnerUp.clubName}）与他同数，只是${ceremony.awardId === 'league_boot' ? '助攻数' : '出场与稳定性'}上落了下风。`,
              `It went to the wire: ${runnerUp.name} (${runnerUp.clubName}) matched his tally and lost out only on the tiebreak.`
            )
          : gap <= 2
            ? t(
                `差距并不大：${runnerUp.name}（${runnerUp.clubName}）只落后 ${gap} 个，最后一轮之前悬念一直都在。`,
                `The margin was thin: ${runnerUp.name} (${runnerUp.clubName}) finished just ${gap} behind, so the race stayed alive to the end.`
              )
            : t(
                `这不是险胜：他把第二名 ${runnerUp.name}（${runnerUp.clubName}）甩开了 ${gap} 个，榜首位置早早就没了悬念。`,
                `No photo-finish here: he put ${gap} between himself and runner-up ${runnerUp.name} (${runnerUp.clubName}), and top spot was settled early.`
              )
      );
    } else if (gap <= Math.max(3, winner.score * 0.04)) {
      lines.push(
        t(
          gap === 0 ? `评选咬得很紧：${runnerUp.name}（${runnerUp.clubName}）积分相同，靠胜场与净胜球等 tiebreak 分出高下，换一个比赛周，结果就可能易主。` : `评选咬得很紧：${runnerUp.name}（${runnerUp.clubName}）只差 ${gap} 分，换一个比赛周，结果就可能易主。`,
          `The vote was tight: ${runnerUp.name} (${runnerUp.clubName}) finished only ${gap} point(s) behind — one different matchweek could have flipped it.`
        )
      );
    } else if (gap >= Math.max(25, winner.score * 0.18)) {
      lines.push(
        t(
          `这是一次没有悬念的当选：他领先第二名 ${runnerUp.name}（${runnerUp.clubName}）${gap} 分，竞争者们只能争第二。`,
          `There was no real suspense: he finished ${gap} points clear of runner-up ${runnerUp.name} (${runnerUp.clubName}), leaving the rest to fight for second.`
        )
      );
    } else {
      lines.push(
        t(
          `他压过了 ${runnerUp.name}（${runnerUp.clubName}）等竞争者，领先优势 ${gap} 分。`,
          `He held off ${runnerUp.name} (${runnerUp.clubName}) and the rest of the field by ${gap} points.`
        )
      );
    }
  }
  // Winner's club trajectory: an award inside a title race / relegation
  // fight means something different from one in mid-table drift.
  const winnerClub = winner.clubId ? state.clubs[winner.clubId] : undefined;
  if (winnerClub) {
    const league = state.leagues[winnerClub.leagueId];
    const rows = sortStandings(Object.values(state.standings[winnerClub.leagueId] ?? {}));
    const idx = rows.findIndex((r) => r.clubId === winnerClub.id);
    const row = idx >= 0 ? rows[idx] : undefined;
    if (league && row && row.played >= 5) {
      const rank = idx + 1;
      const form = row.form;
      const unbeaten = form.length >= 3 && form.slice(-3).every((f) => f !== 'L');
      const winless = form.length >= 3 && form.slice(-3).every((f) => f !== 'W');
      const relegLine = rows.length - league.relegationSpots;
      if (rank === 1) {
        lines.push(
          t(
            `他的表现与球队走势是同方向的：${winner.clubName} 正领跑联赛（${row.points} 分），个人荣誉背后是争冠球队的整体压迫感。`,
            `His form runs with his team's: ${winner.clubName} lead the league on ${row.points} points, so the individual honour sits inside a title push.`
          )
        );
      } else if (rank > relegLine && league.relegationSpots > 0) {
        lines.push(
          t(
            `反差在于球队处境：${winner.clubName} 目前排在第 ${rank}，身处降级区，他的个人表现是这支球队还在挣扎求生的主要理由。`,
            `The contrast is his team's plight: ${winner.clubName} sit ${rank}th, inside the relegation zone, and his output is a main reason they are still fighting.`
          )
        );
      } else if (unbeaten) {
        lines.push(
          t(
            `${winner.clubName} 近 ${form.length} 场保持不败、排在第 ${rank}，他的状态正是球队这波走势的缩影。`,
            `${winner.clubName} are unbeaten in ${form.length} and sit ${rank}th; his form mirrors the team's run.`
          )
        );
      } else if (winless) {
        lines.push(
          t(
            `值得注意的是，${winner.clubName} 近 ${form.length} 场未尝胜绩、排在第 ${rank}——他是在球队低迷时把个人表现撑住的那个人。`,
            `Notably, ${winner.clubName} are winless in ${form.length} and sit ${rank}th — he kept his level while the team around him dipped.`
          )
        );
      }
    }
  }
  // History echo: previous winner of the same award, if the ledger has one.
  const previous = (state.awardsHistory ?? []).find(
    (c) => c.awardId === ceremony.awardId && c.id !== ceremony.id && c.topList[0]
  );
  if (previous) {
    const prevWinner = previous.topList[0];
    if (prevWinner.targetId === winner.targetId && winner.targetType === 'player') {
      lines.push(
        t(
          `他是卫冕者：上一期${ceremony.awardName}同样归他所有，连续当选说明这不是一阵风的状态。`,
          `He retains the honour: the previous ${ceremony.awardName} was also his, so this is sustained level, not a hot streak.`
        )
      );
    } else if (prevWinner.clubId && prevWinner.clubId === winner.clubId) {
      lines.push(
        t(
          `上一期得主 ${prevWinner.name} 同样来自${winner.clubName}，这家俱乐部正在批量生产这个奖项的竞争者。`,
          `The previous winner, ${prevWinner.name}, also came from ${winner.clubName} — that club keeps producing contenders for this award.`
        )
      );
    }
  }
  // The user's angle, only when the user club actually features.
  const userEntry = ceremony.topList.find((n) => n.clubId === state.userClubId);
  if (userEntry && userEntry.rank > 1) {
    lines.push(
      t(
        `我队方面，${userEntry.name} 排在第 ${userEntry.rank}，距离榜首还差 ${winner.score - userEntry.score}${isGoalsRace ? ' 个' : ' 分'}。`,
        `For our club, ${userEntry.name} placed #${userEntry.rank}, ${winner.score - userEntry.score} ${isGoalsRace ? 'behind the leader' : 'points off top spot'}.`
      )
    );
  }
  return lines;
}

function dispatchAwardCeremony(
  state: GameState,
  ceremony: AwardCeremonyPayload,
  showModalToUser: boolean
): void {
  state.awardsHistory ??= [];
  state.awardsHistory.unshift(ceremony);
  if (state.awardsHistory.length > 80) state.awardsHistory.length = 80;

  if (showModalToUser) {
    state.pendingCeremonies ??= [];
    state.pendingCeremonies.push(ceremony);
  }

  const winner = ceremony.topList[0];
  if (!winner) return;

  const isUserRelated =
    winner.clubId === state.userClubId || Boolean(ceremony.userClubContenderRank);
  const hasTeam = Boolean(ceremony.teamOfPeriod && ceremony.teamOfPeriod.length > 0);
  // XI lines quote the player's actual week (rating/goals/assists),
  // never the internal composite score — an unexplained "50分" next to
  // a name is exactly the opaque-number filler readers reject.
  const teamLines = hasTeam
    ? [
        t(
          `最佳11人阵容（${ceremony.teamOfPeriod!.length}人）：`,
          `Best XI (${ceremony.teamOfPeriod!.length} players):`
        ),
        ...ceremony.teamOfPeriod!.map((m, i) =>
          t(
            `${i + 1}. ${m.positionLabel} · ${m.name}（${m.clubName}，${m.statSummary}）`,
            `${i + 1}. ${m.positionLabel} · ${m.name} (${m.clubName}, ${m.statSummary})`
          )
        )
      ]
    : [];

  state.news.unshift({
    id: uid('news'),
    date: ceremony.date,
    season: ceremony.season,
    title: ceremony.headline,
    subtitle: t(
      `${ceremony.awardName} · ${winner.name}（${winner.clubName}）`,
      `${ceremony.awardName} · ${winner.name} (${winner.clubName})`
    ),
    senderName:
      ceremony.scope === 'global'
        ? t('FIFA & 法国足球评委会', 'FIFA & France Football Jury')
        : t('赛事官方评奖委员会', 'Official Competition Awards Panel'),
    senderRole: t('权威颁奖公告', 'Official Awards Release'),
    body: t(
      `${winner.clubName} 的 ${winner.name} 获得${ceremony.awardName}（${winner.statSummary}）。`,
      `${winner.name} (${winner.clubName}) has won the ${ceremony.awardName} (${winner.statSummary}).`
    ),
    paragraphs: [
      // Depth first: how the race was won and what it sits inside.
      // The 2nd-5th names are a one-line appendix, not five stat rows
      // recited back at the reader; the basis stays as the last line
      // so the ranking can still be checked.
      ...awardCompetitionLines(state, ceremony),
      ...(hasTeam || ceremony.topList.length <= 1
        ? []
        : [
            t(
              `其余名次：${ceremony.topList
                .slice(1, 5)
                .map((n) => `第${n.rank} ${n.name}（${n.clubName}）`)
                .join('、')}。`,
              `Also ranked: ${ceremony.topList
                .slice(1, 5)
                .map((n) => `#${n.rank} ${n.name} (${n.clubName})`)
                .join(', ')}.`
            )
          ]),
      ...teamLines,
      ceremony.formulaDescription
    ].filter(Boolean),
    relatedClubIds: winner.clubId ? [winner.clubId] : undefined,
    relatedPlayerIds: winner.targetType === 'player' ? [winner.targetId] : undefined,
    teamOfPeriod: ceremony.teamOfPeriod,
    category: 'award',
    importance:
      (ceremony.scope === 'season' || ceremony.scope === 'global') &&
      (isUserRelated || ceremony.scope === 'global')
        ? 'breaking'
        : 'normal',
    read: false
  });
}

function pickBestEleven<T extends { p: Player; score: number }>(scored: T[]): T[] {
  // Slot-aware XI: a real team of the week has a left-back, not three
  // centre-backs and a right-back. Fill named slots by primary role
  // first, then by position group, then best remaining.
  const slots: { pos: Player['position']; roles: string[] }[] = [
    { pos: 'GK', roles: ['GK'] },
    { pos: 'DEF', roles: ['LB', 'LWB'] },
    { pos: 'DEF', roles: ['CB'] },
    { pos: 'DEF', roles: ['CB'] },
    { pos: 'DEF', roles: ['RB', 'RWB'] },
    { pos: 'MID', roles: ['DM', 'CM'] },
    { pos: 'MID', roles: ['CM', 'DM'] },
    { pos: 'MID', roles: ['CAM', 'CM', 'LM', 'RM'] },
    { pos: 'FWD', roles: ['LW', 'LM'] },
    { pos: 'FWD', roles: ['ST', 'CF'] },
    { pos: 'FWD', roles: ['RW', 'RM'] }
  ];
  const picked: T[] = [];
  const used = new Set<string>();
  const take = (pred: (x: T) => boolean) => {
    const c = scored.find((x) => !used.has(x.p.id) && pred(x));
    if (c) {
      picked.push(c);
      used.add(c.p.id);
      return true;
    }
    return false;
  };
  for (const slot of slots) {
    if (!take((x) => x.p.position === slot.pos && slot.roles.includes(x.p.primaryRole ?? ''))) {
      take((x) => x.p.position === slot.pos);
    }
  }
  if (picked.length < 11) {
    for (const c of scored) {
      if (picked.length >= 11) break;
      if (!used.has(c.p.id)) {
        picked.push(c);
        used.add(c.p.id);
      }
    }
  }
  return picked;
}

/**
 * Weekly League POTW + 11-Man TOTW
 * Evaluates strictly this week's periodWeekStats (never cumulative seasonStats!), then resets them.
 * Posted strictly to News & player records — NO Ceremony Modal popup for weekly awards.
 */
export function evaluateWeeklyAwards(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const league = state.leagues[userClub.leagueId];
  if (!league) return;

  const pool = Object.values(state.players).filter((p) => {
    const ws = p.periodWeekStats;
    return (
      p.clubId &&
      league.clubIds.includes(p.clubId) &&
      !p.isYouth &&
      ws &&
      ws.appearances > 0 &&
      ws.ratingCount > 0
    );
  });

  if (pool.length >= 11) {
    const scored = pool.map((p) => {
      const ws = p.periodWeekStats!;
      const avg = ws.ratingSum / Math.max(1, ws.ratingCount);
      const score = Math.round(
        (avg - 5.5) * 28 +
          ws.goals * 16 +
          ws.assists * 12 +
          ws.cleanSheets * 10 +
          ws.motmCount * 8
      );
      return { p, score, avg, ws };
    });
    scored.sort((a, b) => b.score - a.score);

    const totw = pickBestEleven(scored);
    if (totw.length >= 11) {
      const lgName = leagueLabel(league);
      const topNominees: AwardNominee[] = scored.slice(0, 5).map((item, idx) => ({
        rank: idx + 1,
        targetType: 'player',
        targetId: item.p.id,
        name: displayPlayerName(item.p),
        clubId: item.p.clubId ?? undefined,
        clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId], true) : '-',
        positionLabel: playerDisplayPos(item.p),
        score: item.score,
        statSummary: periodStatSummary('本周', 'This week:', item.ws, item.avg, item.score)
      }));

      const teamNominees: AwardNominee[] = totw.map((item, idx) => ({
        rank: idx + 1,
        targetType: 'player',
        targetId: item.p.id,
        name: displayPlayerName(item.p),
        clubId: item.p.clubId ?? undefined,
        clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId], true) : '-',
        positionLabel: playerDisplayPos(item.p),
        score: item.score,
        statSummary: periodStatSummary('本周', 'This week:', item.ws, item.avg, item.score)
      }));

      const userRank = topNominees.find((n) => n.clubId === state.userClubId)?.rank;
      const userInTotw = totw.filter((x) => x.p.clubId === state.userClubId);

      const ceremony: AwardCeremonyPayload = {
        id: uid('cer'),
        awardId: 'totw',
        awardName: t(
          `${league.name} 周最佳阵 (11人) & 周最佳球员`,
          `${lgName} Team of the Week & POTW`
        ),
        scope: 'week',
        season: state.season,
        date: state.currentDate,
        headline: t(
          `🏅 ${league.name}周最佳阵：${topNominees[0].name} 领衔本周最佳11人！`,
          `🏅 ${lgName} TOTW: ${topNominees[0].name} Headlines Best XI!`
        ),
        formulaDescription: t(
          '评选依据：只看本周联赛表现，评选分由场均评分、进球、助攻、零封与全场最佳次数综合折算；周最佳球员为全联赛评选分最高者，最佳11人按位置取各位置评选分最高者。',
          'Basis: this week’s league matches only. The score combines average rating, goals, assists, clean sheets and MOTM awards; Player of the Week is the league’s top score, and the XI takes the top score at each position.'
        ),
        userClubContenderRank: userRank,
        userClubWinnerName:
          topNominees[0].clubId === state.userClubId
            ? topNominees[0].name
            : userInTotw[0]
              ? displayPlayerName(userInTotw[0].p)
              : undefined,
        topList: topNominees,
        teamOfPeriod: teamNominees
      };

      totw.forEach((entry) => {
        const cname = entry.p.clubId ? clubLabel(state.clubs[entry.p.clubId]) : '-';
        const isPotw = entry.p.id === scored[0].p.id;
        recordPlayerAward(
          entry.p,
          ceremony,
          isPotw ? 1 : 2,
          entry.score,
          cname,
          isPotw
            ? t(
                `荣膺 ${league.name} 周最佳球员并入选周最佳11人（${entry.ws.goals}球${entry.ws.assists}助）`,
                `Named ${lgName} Player of the Week & TOTW (${entry.ws.goals}G ${entry.ws.assists}A)`
              )
            : t(
                `入选 ${league.name} 周最佳11人阵容（本周均分 ${entry.avg.toFixed(2)}）`,
                `Selected to ${lgName} Team of the Week (Avg ${entry.avg.toFixed(2)})`
              )
        );
      });
      // Ensure overall #1 POTW still receives award record even if position quota excluded them from TOTW
      if (!totw.some((x) => x.p.id === scored[0].p.id)) {
        const p0 = scored[0];
        recordPlayerAward(
          p0.p,
          ceremony,
          1,
          p0.score,
          p0.p.clubId ? clubLabel(state.clubs[p0.p.clubId]) : '-',
          t(
            `荣膺 ${league.name} 周最佳球员（${p0.ws.goals}球${p0.ws.assists}助，均分 ${p0.avg.toFixed(2)}）`,
            `Named ${lgName} Player of the Week (${p0.ws.goals}G ${p0.ws.assists}A, Avg ${p0.avg.toFixed(2)})`
          )
        );
      }

      // Strictly NO ceremony popup for weekly awards
      dispatchAwardCeremony(state, ceremony, false);
    }
  }

  // Always reset weekly period stats across all players so next week starts clean
  for (const p of Object.values(state.players)) {
    p.periodWeekStats = createEmptyPeriodStats();
  }
}

/**
 * Monthly POTM & Manager of the Month (Evaluated 1st of month Sep–May)
 * Evaluates strictly periodMonthStats, then resets them.
 * Posted strictly to News & player records — NO Ceremony Modal popup for monthly awards.
 */
export function evaluateMonthlyAwards(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const league = state.leagues[userClub.leagueId];
  if (!league) return;

  let pool = Object.values(state.players).filter((p) => {
    const ms = p.periodMonthStats;
    return (
      p.clubId &&
      league.clubIds.includes(p.clubId) &&
      !p.isYouth &&
      ms &&
      ms.appearances >= 2 &&
      ms.ratingCount >= 2
    );
  });
  if (pool.length === 0) {
    pool = Object.values(state.players).filter((p) => {
      const ms = p.periodMonthStats;
      return (
        p.clubId &&
        league.clubIds.includes(p.clubId) &&
        !p.isYouth &&
        ms &&
        ms.appearances >= 1 &&
        ms.ratingCount >= 1
      );
    });
  }

  if (pool.length > 0) {
    const scored = pool.map((p) => {
      const ms = p.periodMonthStats!;
      const avg = ms.ratingSum / Math.max(1, ms.ratingCount);
      const score = Math.round(
        (avg - 6.0) * 52 +
          ms.goals * 14 +
          ms.assists * 11 +
          ms.cleanSheets * 9 +
          ms.motmCount * 10
      );
      return { p, score, avg, ms };
    });
    scored.sort((a, b) => b.score - a.score);

    const lgName = leagueLabel(league);
    const topList: AwardNominee[] = scored.slice(0, 5).map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId], true) : '-',
      positionLabel: playerDisplayPos(item.p),
      score: item.score,
      statSummary: periodStatSummary('上月', 'Last month:', item.ms, item.avg, item.score)
    }));

    const userRank = topList.find((n) => n.clubId === state.userClubId)?.rank;
    const potmCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'potm',
      awardName: t(`${league.name} 月度最佳球员 (POTM)`, `${lgName} Player of the Month (POTM)`),
      scope: 'month',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🌟 ${league.name}月度最佳球员：${topList[0].name} 当选本月MVP！`,
        `🌟 ${lgName} POTM: ${topList[0].name} Named Player of the Month!`
      ),
      formulaDescription: t(
        '评选依据：只看上月正式比赛，评选分由当月场均评分、进球、助攻、零封与全场最佳次数综合折算，评选分最高者当选（出场不足2场者不参选）。',
        'Basis: last month’s competitive matches only (minimum two appearances). The score combines average rating, goals, assists, clean sheets and MOTM awards; highest score wins.'
      ),
      userClubContenderRank: userRank,
      userClubWinnerName: topList.find((n) => n.clubId === state.userClubId)?.name,
      topList
    };

    const w = scored[0].p;
    if (w) {
      recordPlayerAward(
        w,
        potmCeremony,
        1,
        scored[0].score,
        w.clubId ? clubLabel(state.clubs[w.clubId]) : '-',
        t(
          `荣膺 ${league.name} 月度最佳球员（单月 ${scored[0].ms.goals}球${scored[0].ms.assists}助）`,
          `Won ${lgName} Player of the Month (${scored[0].ms.goals}G ${scored[0].ms.assists}A)`
        )
      );
    }
    // Strictly NO ceremony popup for monthly awards
    dispatchAwardCeremony(state, potmCeremony, false);

    // Monthly Manager of the Month: ranked on last calendar month's
    // actual league results (from fixtures), not a blend of season
    // PPG and last-5 form whose displayed numbers contradicted the
    // order. Every number in the ranking key is printed next to the
    // name, losses included.
    const [curYear, curMonth] = state.currentDate.split('-').map(Number);
    const prevMonthKey = `${curMonth === 1 ? curYear - 1 : curYear}-${String(curMonth === 1 ? 12 : curMonth - 1).padStart(2, '0')}`;
    const leagueRank = new Map(
      sortStandings(Object.values(state.standings[league.id] ?? {})).map((row, idx) => [
        row.clubId,
        idx + 1
      ])
    );
    const monthRecord = new Map<
      string,
      { played: number; won: number; drawn: number; lost: number; gf: number; ga: number }
    >();
    for (const clubId of league.clubIds) {
      monthRecord.set(clubId, { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 });
    }
    for (const f of state.fixtures) {
      if (
        f.competitionType !== 'league' ||
        f.competitionId !== league.id ||
        !f.played ||
        f.homeGoals === undefined ||
        f.awayGoals === undefined ||
        !f.date.startsWith(prevMonthKey)
      ) {
        continue;
      }
      const home = monthRecord.get(f.homeClubId);
      const away = monthRecord.get(f.awayClubId);
      if (!home || !away) continue;
      home.played += 1;
      away.played += 1;
      home.gf += f.homeGoals;
      home.ga += f.awayGoals;
      away.gf += f.awayGoals;
      away.ga += f.homeGoals;
      if (f.homeGoals > f.awayGoals) {
        home.won += 1;
        away.lost += 1;
      } else if (f.homeGoals < f.awayGoals) {
        away.won += 1;
        home.lost += 1;
      } else {
        home.drawn += 1;
        away.drawn += 1;
      }
    }
    const mgrCandidates = [...monthRecord.entries()]
      .filter(([, r]) => r.played >= 2)
      .map(([clubId, r]) => {
        const c = state.clubs[clubId];
        const points = r.won * 3 + r.drawn;
        const gd = r.gf - r.ga;
        return {
          rank: 0,
          targetType: 'manager' as const,
          targetId: clubId,
          name:
            clubId === state.userClubId
              ? state.manager.name
              : c?.aiManager?.name ??
                t(`${c?.shortName ?? ''}主帅`, `${c ? clubLabel(c, true) : ''} Manager`),
          clubId,
          clubName: c ? clubLabel(c) : '-',
          positionLabel: t(
            `联赛第${leagueRank.get(clubId) ?? '-'}`,
            `League #${leagueRank.get(clubId) ?? '-'}`
          ),
          score: points,
          statSummary: t(
            `上月 ${r.played}场 ${r.won}胜${r.drawn}平${r.lost}负 · 抢${points}分 · 进${r.gf}球 · 净胜球 ${gd >= 0 ? `+${gd}` : gd} · 联赛第${leagueRank.get(clubId) ?? '-'}`,
            `Last month: ${r.played} played, ${r.won}W ${r.drawn}D ${r.lost}L · ${points} pts · ${r.gf} scored · GD ${gd >= 0 ? `+${gd}` : gd} · League #${leagueRank.get(clubId) ?? '-'}`
          ),
          _points: points,
          _won: r.won,
          _gd: gd,
          _gf: r.gf,
          _leagueRank: leagueRank.get(clubId) ?? 99
        };
      })
      .sort(
        (a, b) =>
          b._points - a._points ||
          b._won - a._won ||
          b._gd - a._gd ||
          b._gf - a._gf ||
          a._leagueRank - b._leagueRank
      )
      .slice(0, 5)
      .map(({ _points, _won, _gd, _gf, _leagueRank, ...rest }, i) => ({
        ...rest,
        rank: i + 1
      }));

    if (mgrCandidates.length > 0) {
    const motmUserRank = mgrCandidates.find((n) => n.clubId === state.userClubId)?.rank;
    const motmCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'motm',
      awardName: t(`${league.name} 月度最佳主教练`, `${lgName} Manager of the Month`),
      scope: 'month',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `👔 月度最佳主教练：${mgrCandidates[0].name}（${mgrCandidates[0].clubName}）`,
        `👔 Manager of the Month: ${mgrCandidates[0].name} (${mgrCandidates[0].clubName})`
      ),
      formulaDescription: t(
        '评选依据：只看上月联赛战绩，按抢分排名，同分依次比较胜场、净胜球、进球数与联赛排名（上月联赛不足2场者不参选）。',
        'Basis: last month’s league results only, ranked by points taken, then wins, goal difference and goals scored (minimum two league matches).'
      ),
      userClubContenderRank: motmUserRank,
      userClubWinnerName: motmUserRank === 1 ? state.manager.name : undefined,
      topList: mgrCandidates
    };
    if (mgrCandidates[0].clubId === state.userClubId) {
      state.manager.awardsWon ??= [];
      state.manager.awardsWon.unshift({
        id: uid('awm'),
        awardId: 'motm',
        awardName: motmCeremony.awardName,
        scope: 'month',
        season: state.season,
        date: state.currentDate,
        rank: 1,
        score: mgrCandidates[0].score,
        clubName: clubLabel(userClub),
        detailText: t(
          `当选 ${league.name} 月度最佳主教练`,
          `Named ${lgName} Manager of the Month`
        )
      });
      grantManagerXP(state, 55);
    }
    // Strictly NO ceremony popup for monthly awards
    dispatchAwardCeremony(state, motmCeremony, false);
    }
  }

  // Always reset monthly period stats across all players
  for (const p of Object.values(state.players)) {
    p.periodMonthStats = createEmptyPeriodStats();
  }
}

/**
 * Global Mid-Winter FIFA / Ballon d'Or Annual Gala (Dec 20)
 */
export function evaluateGlobalAnnualAwards(state: GameState): void {
  const rankMap = getLeagueRankMap(state);
  const allActive = Object.values(state.players).filter(
    (p) => p.clubId && !p.isYouth && p.seasonStats.appearances >= 5
  );
  if (allActive.length < 15) return;

  // 1. Ballon d'Or / FIFA The Best Global Top 10
  const bdScored = allActive
    .map((p) => ({
      p,
      score: scoreBallonDor(p, state, rankMap),
      avg: p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.8
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const bdNominees: AwardNominee[] = bdScored.map((item, idx) => ({
    rank: idx + 1,
    targetType: 'player',
    targetId: item.p.id,
    name: displayPlayerName(item.p),
    clubId: item.p.clubId ?? undefined,
    clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId]) : '-',
    positionLabel: playerDisplayPos(item.p),
    score: item.score,
    statSummary: t(
      `${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)} · 评选分 ${item.score}`,
      `${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)} · Score ${item.score}`
    )
  }));

  const bdUserRank = bdNominees.find((n) => n.clubId === state.userClubId)?.rank;
  const ballonCeremony: AwardCeremonyPayload = {
    id: uid('cer'),
    awardId: 'ballon_dor',
    awardName: t('金球奖 & FIFA 年度最佳球员盛典', "Ballon d'Or Gala"),
    scope: 'global',
    season: state.season,
    date: state.currentDate,
    headline: t(
      `🏆 全球金球奖揭晓：${bdNominees[0].name}（${bdNominees[0].clubName}）荣膺世界最佳！`,
      `🏆 Ballon d'Or Winner: ${bdNominees[0].name} (${bdNominees[0].clubName})!`
    ),
    formulaDescription: t(
      '评选依据：综合本自然年个人表现（进球、助攻、场均评分、全场最佳）与所在球队的联赛成绩、联赛强度折算，评选分最高者当选。',
      'Basis: calendar-year individual output (goals, assists, average rating, MOTM awards) combined with team league finish and league strength; highest score wins.'
    ),
    userClubContenderRank: bdUserRank,
    userClubWinnerName: bdNominees.find((n) => n.clubId === state.userClubId)?.name,
    topList: bdNominees
  };

  bdScored.slice(0, 3).forEach((item, idx) => {
    const cname = item.p.clubId ? clubLabel(state.clubs[item.p.clubId]) : '-';
    recordPlayerAward(
      item.p,
      ballonCeremony,
      idx + 1,
      item.score,
      cname,
      t(
        `金球奖全球票选第 ${idx + 1} 名（${item.score}分，${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助）`,
        `Ballon d'Or #${idx + 1} (${item.score} pts, ${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A)`
      )
    );
  });
  dispatchAwardCeremony(state, ballonCeremony, true);

  // 2. Yashin Trophy (Best GK)
  const gks = allActive
    .filter((p) => p.position === 'GK')
    .map((p) => {
      const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
      const score = Math.round(p.seasonStats.cleanSheets * 16 + (avg - 6.0) * 120 + (p.ca - 140) * 1.5);
      return { p, score, avg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (gks.length > 0) {
    const gkNominees: AwardNominee[] = gks.map((g, i) => ({
      rank: i + 1,
      targetType: 'player',
      targetId: g.p.id,
      name: displayPlayerName(g.p),
      clubId: g.p.clubId ?? undefined,
      clubName: g.p.clubId ? clubLabel(state.clubs[g.p.clubId]) : '-',
      positionLabel: t('门将/GK', 'GK'),
      score: g.score,
      statSummary: t(
        `${g.p.seasonStats.cleanSheets}次零封 · 均分 ${g.avg.toFixed(2)} · 评选分 ${g.score}`,
        `${g.p.seasonStats.cleanSheets} CS · Avg ${g.avg.toFixed(2)} · Score ${g.score}`
      )
    }));
    const yashinCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'yashin',
      awardName: t('雅辛奖（全球年度最佳门将）', 'Yashin Trophy (Best Goalkeeper)'),
      scope: 'global',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🧤 雅辛奖得主：${gkNominees[0].name} 加冕世界第一门神！`,
        `🧤 Yashin Trophy: ${gkNominees[0].name} Crowned World's Best Keeper!`
      ),
      formulaDescription: t(
        '依据五大联赛/欧战零封场次、关键扑救表现评分与防线统帅权重评出前五名。',
        'Judged on clean sheets, match ratings, and shot-stopping consistency across top leagues and Europe.'
      ),
      userClubContenderRank: gkNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: gkNominees[0].clubId === state.userClubId ? gkNominees[0].name : undefined,
      topList: gkNominees
    };
    recordPlayerAward(
      gks[0].p,
      yashinCeremony,
      1,
      gks[0].score,
      gkNominees[0].clubName,
      t(
        `荣获雅辛奖全球最佳门将（${gks[0].p.seasonStats.cleanSheets}场零封）`,
        `Won Yashin Trophy (${gks[0].p.seasonStats.cleanSheets} clean sheets)`
      )
    );
    dispatchAwardCeremony(state, yashinCeremony, Boolean(yashinCeremony.userClubContenderRank));
  }

  // 3. FIFA The Best Men's Player (世界足球先生)
  const fifaBestScored = allActive
    .map((p) => {
      const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
      const club = p.clubId ? state.clubs[p.clubId] : null;
      const rank = club ? (rankMap[club.id] ?? 12) : 18;
      const bigGameScore =
        scoreBallonDor(p, state, rankMap) * 0.72 +
        (avg - 6.2) * 95 +
        (p.seasonStats.motmCount ?? 0) * 14 +
        clamp(22 - rank, 0, 20) * 2.5;
      return { p, score: Math.max(0, Math.round(bigGameScore)), avg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (fifaBestScored.length > 0) {
    const fbNominees: AwardNominee[] = fifaBestScored.map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId]) : '-',
      positionLabel: playerDisplayPos(item.p),
      score: item.score,
      statSummary: t(
        `${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)}`,
        `${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)}`
      )
    }));
    const fbCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'fifa_best',
      awardName: t('国际足联世界足球先生 (FIFA The Best)', "FIFA The Best Men's Player"),
      scope: 'global',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `👑 世界足球先生：${fbNominees[0].name}（${fbNominees[0].clubName}）加冕国际足联年度最佳！`,
        `👑 FIFA The Best: ${fbNominees[0].name} (${fbNominees[0].clubName}) Wins!`
      ),
      formulaDescription: t(
        '评选依据：综合全年个人表现、关键比赛影响力与所在球队成绩折算，评选分最高者当选。',
        'Basis: all-year individual output, big-game impact and team results combined; highest score wins.'
      ),
      userClubContenderRank: fbNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: fbNominees[0].clubId === state.userClubId ? fbNominees[0].name : undefined,
      topList: fbNominees
    };
    recordPlayerAward(
      fifaBestScored[0].p,
      fbCeremony,
      1,
      fifaBestScored[0].score,
      fbNominees[0].clubName,
      t(
        `荣膺 FIFA 世界足球先生（年度综合 ${fifaBestScored[0].score} 分）`,
        `Won FIFA The Best Men's Player (${fifaBestScored[0].score} pts)`
      )
    );
    dispatchAwardCeremony(state, fbCeremony, Boolean(fbCeremony.userClubContenderRank));
  }

  // 4. FIFPRO World XI (年度世界最佳11人)
  const worldScored = allActive
    .map((p) => {
      const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
      return { p, score: scoreBallonDor(p, state, rankMap), avg };
    })
    .sort((a, b) => b.score - a.score);
  const worldXI = pickBestEleven(worldScored);
  if (worldXI.length >= 11) {
    const xiNominees: AwardNominee[] = worldXI.map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId], true) : '-',
      positionLabel: playerDisplayPos(item.p),
      score: item.score,
      statSummary: t(
        `${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)}`,
        `${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)}`
      )
    }));
    const xiCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'world_xi',
      awardName: t('FIFPRO 世界足坛年度最佳11人 (World XI)', 'FIFPRO World XI'),
      scope: 'global',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🌍 FIFPRO 世界最佳11人揭晓：${xiNominees[0].name} 领衔全球梦幻阵容！`,
        `🌍 FIFPRO World XI Revealed: ${xiNominees[0].name} Leads Global Best XI!`
      ),
      formulaDescription: t(
        '由国际职业球员工会全球职业球员票选产生，按照 1门将+4后卫+3中场+3前锋 评选当年世界最佳11人。',
        'Voted by professional players worldwide in a 1 GK / 4 DEF / 3 MID / 3 FWD formation.'
      ),
      userClubContenderRank: xiNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: xiNominees.find((n) => n.clubId === state.userClubId)?.name,
      topList: xiNominees.slice(0, 5),
      teamOfPeriod: xiNominees
    };
    worldXI.forEach((entry, idx) => {
      const cname = entry.p.clubId ? clubLabel(state.clubs[entry.p.clubId]) : '-';
      recordPlayerAward(
        entry.p,
        xiCeremony,
        idx + 1,
        entry.score,
        cname,
        t(
          `入选 ${state.season} 年度 FIFPRO 世界足坛最佳11人阵容`,
          `Selected to the ${state.season} FIFPRO World XI`
        )
      );
    });
    dispatchAwardCeremony(state, xiCeremony, true);
  }

  // 5. Golden Boy (欧洲金童奖 · U21)
  const u21Pool = allActive
    .filter((p) => p.age <= 21)
    .map((p) => {
      const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.6;
      const club = p.clubId ? state.clubs[p.clubId] : null;
      const lg = club ? state.leagues[club.leagueId] : null;
      const tierMult = lg && TOP5_LEAGUE_IDS.has(lg.id) ? 1.18 : 0.9;
      const score = Math.round(
        ((avg - 6.1) * 115 + p.seasonStats.goals * 8 + p.seasonStats.assists * 6 + p.seasonStats.cleanSheets * 5) *
          tierMult +
          (p.ca - 120) * 1.6
      );
      return { p, score, avg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (u21Pool.length > 0) {
    const gbNominees: AwardNominee[] = u21Pool.map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId]) : '-',
      positionLabel: t(
        `${playerDisplayPos(item.p)} · ${item.p.age}岁`,
        `${playerDisplayPos(item.p)} · Age ${item.p.age}`
      ),
      score: item.score,
      statSummary: t(
        `${item.p.seasonStats.appearances}场 ${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)} · 评选分 ${item.score}`,
        `${item.p.seasonStats.appearances} apps · ${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)} · Score ${item.score}`
      )
    }));
    const gbCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'golden_boy',
      awardName: t('欧洲金童奖 (Golden Boy · 21岁以下最佳)', 'Golden Boy (Best U21 Player)'),
      scope: 'global',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🌟 欧洲金童奖得主：${gbNominees[0].name}（${gbNominees[0].clubName}）荣膺最强U21超新星！`,
        `🌟 Golden Boy: ${gbNominees[0].name} (${gbNominees[0].clubName}) Wins Best U21!`
      ),
      formulaDescription: t(
        '由《都灵体育报》联合欧洲权威体育媒体评选，面向欧洲顶级俱乐部 21 岁及以下新星，综合高水平赛场表现与成长势头打分。',
        'Awarded to Europe’s standout U21 talent based on competitive performances and developmental trajectory.'
      ),
      userClubContenderRank: gbNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: gbNominees[0].clubId === state.userClubId ? gbNominees[0].name : undefined,
      topList: gbNominees
    };
    recordPlayerAward(
      u21Pool[0].p,
      gbCeremony,
      1,
      u21Pool[0].score,
      gbNominees[0].clubName,
      t(
        `荣膺欧洲金童奖 U21 年度最佳新星（${u21Pool[0].p.seasonStats.goals}球${u21Pool[0].p.seasonStats.assists}助）`,
        `Won Golden Boy U21 Award (${u21Pool[0].p.seasonStats.goals}G ${u21Pool[0].p.seasonStats.assists}A)`
      )
    );
    dispatchAwardCeremony(state, gbCeremony, Boolean(gbCeremony.userClubContenderRank));
  }

  // 6. Golden Foot (金足奖 · 年满28岁现役传奇)
  const vetPool = allActive
    .filter((p) => p.age >= 28)
    .map((p) => {
      const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
      const totGoals = p.careerTotals?.goals ?? 0;
      const totApps = p.careerTotals?.appearances ?? p.seasonStats.appearances;
      const score = Math.round(
        (p.ca - 130) * 2.2 +
          totGoals * 0.45 +
          totApps * 0.12 +
          (p.careerTotals?.trophies ?? 0) * 28 +
          (avg - 6.3) * 85
      );
      return { p, score, avg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (vetPool.length > 0) {
    const gfNominees: AwardNominee[] = vetPool.map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId]) : '-',
      positionLabel: t(
        `${playerDisplayPos(item.p)} · ${item.p.age}岁`,
        `${playerDisplayPos(item.p)} · Age ${item.p.age}`
      ),
      score: item.score,
      statSummary: t(
        `生涯 ${item.p.careerTotals?.goals ?? 0}球 · 本季均分 ${item.avg.toFixed(2)} · 评选分 ${item.score}`,
        `Career ${item.p.careerTotals?.goals ?? 0}G · Avg ${item.avg.toFixed(2)} · Score ${item.score}`
      )
    }));
    const gfCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'golden_foot',
      awardName: t('摩纳哥金足奖 (Golden Foot · 年满28岁传奇)', 'Golden Foot (Age 28+ Career Honor)'),
      scope: 'global',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🦶 金足奖传奇：${gfNominees[0].name} 在冠军大道留下足印！`,
        `🦶 Golden Foot: ${gfNominees[0].name} Honored on the Champions Promenade!`
      ),
      formulaDescription: t(
        '面向年满 28 岁以上的现役足坛常青树，结合职业生涯总数据、重大冠军底蕴与本年度竞技水准评选。',
        'Honors active icons aged 28+ based on career achievements, trophies, and current-season quality.'
      ),
      userClubContenderRank: gfNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: gfNominees[0].clubId === state.userClubId ? gfNominees[0].name : undefined,
      topList: gfNominees
    };
    recordPlayerAward(
      vetPool[0].p,
      gfCeremony,
      1,
      vetPool[0].score,
      gfNominees[0].clubName,
      t(
        `荣获国际金足奖（28岁以上现役传奇贡献奖）`,
        'Won the Golden Foot Award (28+ career honor)'
      )
    );
    dispatchAwardCeremony(state, gfCeremony, Boolean(gfCeremony.userClubContenderRank));
  }

  // 7. World Best Coach (世界年度最佳教练)
  const coachPool = Object.values(state.clubs)
    .filter((c) => state.leagues[c.leagueId]?.tier === 1)
    .map((c) => {
      const rank = rankMap[c.id] ?? 10;
      const isUser = c.id === state.userClubId;
      const row = state.standings[c.leagueId]?.[c.id];
      const winRate =
        row && row.played > 0
          ? row.won / row.played
          : isUser && state.manager.matchesManaged > 0
            ? state.manager.wins / state.manager.matchesManaged
            : 0.45;
      const winRateBonus = winRate * 80;
      const trophyBonus = isUser ? Math.min(36, state.manager.trophies * 12) : Math.max(0, c.reputation - 80) * 2.5;
      const coachScore = Math.round(clamp(22 - rank, 1, 22) * 9 + (c.reputation - 60) * 1.3 + winRateBonus + trophyBonus);
      return {
        club: c,
        name: isUser
          ? state.manager.name
          : c.aiManager?.name ?? t(`${c.shortName}主帅`, `${clubLabel(c, true)} Manager`),
        score: coachScore,
        rank
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (coachPool.length > 0) {
    const wcNominees: AwardNominee[] = coachPool.map((item, idx) => ({
      rank: idx + 1,
      targetType: 'manager',
      targetId: item.club.id,
      name: item.name,
      clubId: item.club.id,
      clubName: clubLabel(item.club),
      positionLabel: t(`联赛第${item.rank}`, `League #${item.rank}`),
      score: item.score,
      statSummary: t(
        `${state.leagues[item.club.leagueId]?.name ?? ''} 第${item.rank} · 评选分 ${item.score}`,
        `${leagueLabel(state.leagues[item.club.leagueId])} #${item.rank} · Score ${item.score}`
      )
    }));
    const wcCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'fifa_best_coach',
      awardName: t('FIFA 年度世界最佳主教练', "FIFA The Best Men's Coach"),
      scope: 'global',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `👔 世界最佳教练：${wcNominees[0].name}（${wcNominees[0].clubName}）荣获国际足联年度最佳主帅！`,
        `👔 World's Best Coach: ${wcNominees[0].name} (${wcNominees[0].clubName}) Wins FIFA Honor!`
      ),
      formulaDescription: t(
        '依据五大及顶级联赛积分榜统治力、胜率表现、战术声望提升与冠军荣誉综合评出。',
        'Judged on league standing, win rate, reputation growth, and silverware across top-flight divisions.'
      ),
      userClubContenderRank: wcNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: wcNominees[0].clubId === state.userClubId ? state.manager.name : undefined,
      topList: wcNominees
    };
    if (wcNominees[0].clubId === state.userClubId) {
      state.manager.awardsWon ??= [];
      state.manager.awardsWon.unshift({
        id: uid('awm'),
        awardId: 'fifa_best_coach',
        awardName: wcCeremony.awardName,
        scope: 'global',
        season: state.season,
        date: state.currentDate,
        rank: 1,
        score: wcNominees[0].score,
        clubName: clubLabel(state.clubs[state.userClubId]),
        detailText: t('荣膺 FIFA 世界年度最佳主教练！', "Won FIFA The Best Men's Coach!")
      });
      grantManagerXP(state, 120);
    }
    dispatchAwardCeremony(state, wcCeremony, Boolean(wcCeremony.userClubContenderRank));
  }
}

/**
 * End-of-Season League & European Golden Shoe Ceremony
 */
export function evaluateEndOfSeasonAwards(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const league = state.leagues[userClub.leagueId];
  if (!league) return;
  const lgName = leagueLabel(league);

  // 1. European Golden Shoe (ESM 2.0 / 1.5 / 1.0 coefficient)
  const goldenShoePool = Object.values(state.players)
    .filter((p) => p.clubId && !p.isYouth && p.seasonStats.goals > 0)
    .map((p) => {
      const c = state.clubs[p.clubId!];
      const lg = c ? state.leagues[c.leagueId] : null;
      const coeff = lg && TOP5_LEAGUE_IDS.has(lg.id) ? 2.0 : lg?.tier === 1 ? 1.5 : 1.0;
      const esmScore = Math.round(p.seasonStats.goals * coeff);
      return { p, esmScore, coeff };
    })
    .sort((a, b) => b.esmScore - a.esmScore)
    .slice(0, 5);

  if (goldenShoePool.length > 0) {
    const gsNominees: AwardNominee[] = goldenShoePool.map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId]) : '-',
      positionLabel: playerDisplayPos(item.p),
      score: item.esmScore,
      statSummary: t(
        `${item.p.seasonStats.goals}球 × 联赛系数 ${item.coeff.toFixed(1)} = ${item.esmScore}分`,
        `${item.p.seasonStats.goals}G × ${item.coeff.toFixed(1)} coeff = ${item.esmScore} pts`
      )
    }));
    const gsCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'golden_shoe',
      awardName: t('欧洲金靴奖 (European Golden Shoe)', 'European Golden Shoe'),
      scope: 'global',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `⚽ 欧洲金靴奖：${gsNominees[0].name} 以 ${gsNominees[0].score} 分加冕欧洲射手王！`,
        `⚽ European Golden Shoe: ${gsNominees[0].name} Wins With ${gsNominees[0].score} pts!`
      ),
      formulaDescription: t(
        '采用欧足联真实 ESM 积分体系：五大联赛进球 ×2.0 分，荷甲/葡超 ×1.5 分，次级联赛 ×1.0 分。',
        'Uses the ESM weighting system: Top-5 leagues ×2.0, Tier-1 ×1.5, Tier-2 ×1.0 per goal.'
      ),
      userClubContenderRank: gsNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: gsNominees.find((n) => n.clubId === state.userClubId)?.name,
      topList: gsNominees
    };
    goldenShoePool.slice(0, 3).forEach((item, idx) => {
      const rankLabel = idx === 0 ? '欧洲金靴奖' : idx === 1 ? '欧洲银靴奖' : '欧洲铜靴奖';
      const rankLabelEn = idx === 0 ? 'Golden Shoe' : idx === 1 ? 'Silver Shoe' : 'Bronze Shoe';
      recordPlayerAward(
        item.p,
        gsCeremony,
        idx + 1,
        item.esmScore,
        gsNominees[idx].clubName,
        t(
          `${rankLabel}（第${idx + 1}名 · ${item.p.seasonStats.goals}球 · ${item.esmScore} ESM分）`,
          `European ${rankLabelEn} (#${idx + 1} · ${item.p.seasonStats.goals}G · ${item.esmScore} pts)`
        )
      );
    });
    dispatchAwardCeremony(state, gsCeremony, Boolean(gsCeremony.userClubContenderRank));
  }

  // 1b. Domestic League Golden & Silver Boot (联赛金靴 / 银靴)
  const leagueScorers = Object.values(state.players)
    .filter((p) => p.clubId && league.clubIds.includes(p.clubId) && !p.isYouth && p.seasonStats.goals > 0)
    .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.seasonStats.assists - a.seasonStats.assists)
    .slice(0, 5);
  if (leagueScorers.length >= 2) {
    const bootNominees: AwardNominee[] = leagueScorers.map((p, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: p.id,
      name: displayPlayerName(p),
      clubId: p.clubId ?? undefined,
      clubName: p.clubId ? clubLabel(state.clubs[p.clubId]) : '-',
      positionLabel: playerDisplayPos(p),
      score: p.seasonStats.goals,
      statSummary: t(
        `第${idx + 1}名(${idx === 0 ? '金靴' : idx === 1 ? '银靴' : '射手榜'}) · ${p.seasonStats.goals}球 ${p.seasonStats.assists}助`,
        `#${idx + 1} (${idx === 0 ? 'Golden Boot' : idx === 1 ? 'Silver Boot' : 'Top Scorers'}) · ${p.seasonStats.goals}G ${p.seasonStats.assists}A`
      )
    }));
    const bootCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'league_boot',
      awardName: t(`${league.name} 赛季金靴 & 银靴奖`, `${lgName} Golden & Silver Boot`),
      scope: 'season',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `⚽ ${league.name} 射手榜终局：${bootNominees[0].name} 摘得金靴（${bootNominees[1].name} 银靴）`,
        `⚽ ${lgName} Golden Boot: ${bootNominees[0].name} (${bootNominees[1].name} Silver)`
      ),
      formulaDescription: t(
        '依据本赛季各项正式赛事总进球数（同分对比助攻数）直接授予第一名金靴奖、第二名银靴奖。',
        'Awarded by total competitive goals this season (assists as tiebreaker): 1st Golden Boot, 2nd Silver Boot.'
      ),
      userClubContenderRank: bootNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: bootNominees.find((n) => n.clubId === state.userClubId)?.name,
      topList: bootNominees
    };
    recordPlayerAward(
      leagueScorers[0],
      bootCeremony,
      1,
      leagueScorers[0].seasonStats.goals,
      bootNominees[0].clubName,
      t(
        `荣膺 ${league.name} 赛季金靴奖（${leagueScorers[0].seasonStats.goals}球）`,
        `Won ${lgName} Golden Boot (${leagueScorers[0].seasonStats.goals} goals)`
      )
    );
    recordPlayerAward(
      leagueScorers[1],
      bootCeremony,
      2,
      leagueScorers[1].seasonStats.goals,
      bootNominees[1].clubName,
      t(
        `荣膺 ${league.name} 赛季银靴奖（${leagueScorers[1].seasonStats.goals}球）`,
        `Won ${lgName} Silver Boot (${leagueScorers[1].seasonStats.goals} goals)`
      )
    );
    dispatchAwardCeremony(state, bootCeremony, false);
  }

  // 1c. League Golden Glove (联赛金手套)
  const leagueGks = Object.values(state.players)
    .filter((p) => p.clubId && league.clubIds.includes(p.clubId) && !p.isYouth && p.position === 'GK' && p.seasonStats.appearances >= 10)
    .sort((a, b) => b.seasonStats.cleanSheets - a.seasonStats.cleanSheets || b.ca - a.ca)
    .slice(0, 5);
  if (leagueGks.length > 0) {
    const gloveNominees: AwardNominee[] = leagueGks.map((p, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: p.id,
      name: displayPlayerName(p),
      clubId: p.clubId ?? undefined,
      clubName: p.clubId ? clubLabel(state.clubs[p.clubId]) : '-',
      positionLabel: t('门将/GK', 'GK'),
      score: p.seasonStats.cleanSheets,
      statSummary: t(
        `${p.seasonStats.cleanSheets}次零封 · 出战 ${p.seasonStats.appearances}场`,
        `${p.seasonStats.cleanSheets} CS · ${p.seasonStats.appearances} apps`
      )
    }));
    const gloveCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'golden_glove',
      awardName: t(`${league.name} 赛季金手套奖`, `${lgName} Golden Glove`),
      scope: 'season',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🧤 ${league.name} 金手套：${gloveNominees[0].name} 以 ${gloveNominees[0].score} 次零封守住荣耀！`,
        `🧤 ${lgName} Golden Glove: ${gloveNominees[0].name} (${gloveNominees[0].score} Clean Sheets)!`
      ),
      formulaDescription: t(
        '依据联赛门将整季零封对手场次排名授予第一名金手套奖杯。',
        'Awarded to the goalkeeper with the most clean sheets across the league campaign.'
      ),
      userClubContenderRank: gloveNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: gloveNominees[0].clubId === state.userClubId ? gloveNominees[0].name : undefined,
      topList: gloveNominees
    };
    recordPlayerAward(
      leagueGks[0],
      gloveCeremony,
      1,
      leagueGks[0].seasonStats.cleanSheets,
      gloveNominees[0].clubName,
      t(
        `荣膺 ${league.name} 赛季金手套奖（${leagueGks[0].seasonStats.cleanSheets}场零封）`,
        `Won ${lgName} Golden Glove (${leagueGks[0].seasonStats.cleanSheets} clean sheets)`
      )
    );
    dispatchAwardCeremony(state, gloveCeremony, gloveNominees[0].clubId === state.userClubId);
  }

  // 1d. League Season Best Young Player (最佳新秀 U21)
  const ypotsPool = Object.values(state.players)
    .filter((p) => p.clubId && league.clubIds.includes(p.clubId) && !p.isYouth && p.age <= 21 && p.seasonStats.appearances >= 8 && p.seasonStats.ratingCount >= 8)
    .map((p) => {
      const avg = p.seasonStats.ratingSum / p.seasonStats.ratingCount;
      const score = Math.round((avg - 6.0) * 70 + p.seasonStats.goals * 4.5 + p.seasonStats.assists * 4);
      return { p, score, avg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (ypotsPool.length > 0) {
    const ypNominees: AwardNominee[] = ypotsPool.map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId]) : '-',
      positionLabel: t(
        `${playerDisplayPos(item.p)} · ${item.p.age}岁`,
        `${playerDisplayPos(item.p)} · Age ${item.p.age}`
      ),
      score: item.score,
      statSummary: t(
        `${item.p.seasonStats.appearances}场 ${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)} · 评选分 ${item.score}`,
        `${item.p.seasonStats.appearances} apps · ${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)} · Score ${item.score}`
      )
    }));
    const ypCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'ypots',
      awardName: t(`${league.name} 赛季最佳年轻球员 (最佳新秀)`, `${lgName} Young Player of the Season`),
      scope: 'season',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🌱 ${league.name} 最佳新秀：${ypNominees[0].name} 当选赛季最强年轻力量！`,
        `🌱 ${lgName} Young Player of the Season: ${ypNominees[0].name}!`
      ),
      formulaDescription: t(
        '评选面向本联赛 21 岁及以下年轻球员，按整季出场稳定度、评分、进球助攻贡献评选。',
        'Open to U21 players in the division, judged on consistency, ratings, goals, and assists.'
      ),
      userClubContenderRank: ypNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: ypNominees[0].clubId === state.userClubId ? ypNominees[0].name : undefined,
      topList: ypNominees
    };
    recordPlayerAward(
      ypotsPool[0].p,
      ypCeremony,
      1,
      ypotsPool[0].score,
      ypNominees[0].clubName,
      t(
        `荣膺 ${league.name} 赛季最佳年轻球员（均分 ${ypotsPool[0].avg.toFixed(2)}）`,
        `Won ${lgName} Young Player of the Season (Avg ${ypotsPool[0].avg.toFixed(2)})`
      )
    );
    dispatchAwardCeremony(state, ypCeremony, Boolean(ypCeremony.userClubContenderRank));
  }

  // 1e. League Season Best Manager (赛季最佳教练)
  const finalSorted = sortStandings(Object.values(state.standings[league.id] ?? {}));
  if (finalSorted.length >= 3) {
    const mgrSeasonList = finalSorted.slice(0, 5).map((row, idx) => {
      const c = state.clubs[row.clubId];
      const gd = row.goalsFor - row.goalsAgainst;
      const expectedRank =
        league.tier === 1
          ? clamp(Math.round(18 - ((c.reputation - 70) / 26) * 14), 1, 18)
          : clamp(Math.round(18 - ((c.reputation - 57) / 18) * 14), 1, 20);
      const overperformBonus = clamp((expectedRank - (idx + 1)) * 4, -8, 28);
      const score = Math.round(row.points * 2.4 + gd * 0.6 + overperformBonus);
      return {
        rank: 0,
        targetType: 'manager' as const,
        targetId: c.id,
        name:
          c.id === state.userClubId
            ? state.manager.name
            : c.aiManager?.name ?? t(`${c.shortName}主帅`, `${clubLabel(c, true)} Manager`),
        clubId: c.id,
        clubName: clubLabel(c),
        positionLabel: t(`第${idx + 1}名`, `#${idx + 1}`),
        score,
        statSummary: t(
          `${row.points}分 · ${row.won}胜${row.drawn}平${row.lost}负 (净胜${gd >= 0 ? `+${gd}` : gd})`,
          `${row.points} pts · ${row.won}W ${row.drawn}D ${row.lost}L (GD ${gd >= 0 ? `+${gd}` : gd})`
        )
      };
    }).sort((a, b) => b.score - a.score);
    mgrSeasonList.forEach((m, idx) => (m.rank = idx + 1));
    const motyCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'moty',
      awardName: t(`${league.name} 赛季最佳主教练`, `${lgName} Manager of the Season`),
      scope: 'season',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `👔 ${league.name} 赛季最佳主教练：${mgrSeasonList[0].name}（${mgrSeasonList[0].clubName}）`,
        `👔 ${lgName} Manager of the Season: ${mgrSeasonList[0].name} (${mgrSeasonList[0].clubName})`
      ),
      formulaDescription: t(
        '结合联赛最终积分、净胜球表现及相对于球队赛前纸面声望的「超额完成目标加分」评出。',
        'Judged on points, goal difference, and overachievement relative to pre-season club expectations.'
      ),
      userClubContenderRank: mgrSeasonList.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: mgrSeasonList[0].clubId === state.userClubId ? state.manager.name : undefined,
      topList: mgrSeasonList
    };
    if (mgrSeasonList[0].clubId === state.userClubId) {
      state.manager.awardsWon ??= [];
      state.manager.awardsWon.unshift({
        id: uid('awm'),
        awardId: 'moty',
        awardName: motyCeremony.awardName,
        scope: 'season',
        season: state.season,
        date: state.currentDate,
        rank: 1,
        score: mgrSeasonList[0].score,
        clubName: clubLabel(userClub),
        detailText: t(
          `荣膺 ${league.name} 赛季最佳主教练！`,
          `Won ${lgName} Manager of the Season!`
        )
      });
      grantManagerXP(state, 100);
    }
    dispatchAwardCeremony(state, motyCeremony, mgrSeasonList[0].clubId === state.userClubId);
  }

  // 2. League Season Best Player & Best XI (TOTS)
  const leaguePlayers = Object.values(state.players).filter(
    (p) =>
      p.clubId &&
      league.clubIds.includes(p.clubId) &&
      !p.isYouth &&
      p.seasonStats.appearances >= 12 &&
      p.seasonStats.ratingCount >= 12
  );
  if (leaguePlayers.length >= 11) {
    const scored = leaguePlayers
      .map((p) => {
        const avg = p.seasonStats.ratingSum / p.seasonStats.ratingCount;
        const score = Math.round((avg - 6.0) * 65 + p.seasonStats.goals * 4 + p.seasonStats.assists * 3.5 + p.seasonStats.cleanSheets * 3);
        return { p, score, avg };
      })
      .sort((a, b) => b.score - a.score);

    const tots = pickBestEleven(scored);
    const topNominees: AwardNominee[] = scored.slice(0, 5).map((item, idx) => ({
      rank: idx + 1,
      targetType: 'player',
      targetId: item.p.id,
      name: displayPlayerName(item.p),
      clubId: item.p.clubId ?? undefined,
      clubName: item.p.clubId ? clubLabel(state.clubs[item.p.clubId], true) : '-',
      positionLabel: playerDisplayPos(item.p),
      score: item.score,
      statSummary: t(
        `${item.p.seasonStats.appearances}场 ${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)} · 评选分 ${item.score}`,
        `${item.p.seasonStats.appearances} apps · ${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)} · Score ${item.score}`
      )
    }));

    const potsCeremony: AwardCeremonyPayload = {
      id: uid('cer'),
      awardId: 'pots',
      awardName: t(
        `${league.name} 赛季最佳球员 & 赛季最佳11人`,
        `${lgName} Player of the Season & Team of the Season`
      ),
      scope: 'season',
      season: state.season,
      date: state.currentDate,
      headline: t(
        `🏆 ${league.name} 赛季颁奖盛典：${topNominees[0].name} 荣膺赛季MVP！`,
        `🏆 ${lgName} Awards: ${topNominees[0].name} Named Player of the Season!`
      ),
      formulaDescription: t(
        '综合整季出勤率、场均评分、进攻/防守决定性数据与球队联赛最终排名加权评出。',
        'Weighted by appearances, average rating, attacking/defensive output, and final league finish.'
      ),
      userClubContenderRank: topNominees.find((n) => n.clubId === state.userClubId)?.rank,
      userClubWinnerName: topNominees.find((n) => n.clubId === state.userClubId)?.name,
      topList: topNominees,
      teamOfPeriod: tots.map((entry, i) => ({
        rank: i + 1,
        targetType: 'player',
        targetId: entry.p.id,
        name: displayPlayerName(entry.p),
        clubId: entry.p.clubId ?? undefined,
        clubName: entry.p.clubId ? clubLabel(state.clubs[entry.p.clubId], true) : '-',
        positionLabel: playerDisplayPos(entry.p),
        score: entry.score,
        statSummary: t(`本季 ${entry.p.seasonStats.appearances}场 · 均分 ${entry.avg.toFixed(2)} · ${entry.p.seasonStats.goals}球${entry.p.seasonStats.assists}助 · 评选分 ${entry.score}`, `${entry.p.seasonStats.appearances} apps · Avg ${entry.avg.toFixed(2)} · ${entry.p.seasonStats.goals}G ${entry.p.seasonStats.assists}A · Score ${entry.score}`)
      }))
    };

    const mvpId = scored[0].p.id;
    tots.forEach((entry) => {
      const cname = entry.p.clubId ? clubLabel(state.clubs[entry.p.clubId]) : '-';
      const isMvp = entry.p.id === mvpId;
      recordPlayerAward(
        entry.p,
        potsCeremony,
        isMvp ? 1 : 2,
        entry.score,
        cname,
        isMvp
          ? t(
              `荣膺 ${league.name} 赛季最佳球员 (MVP) 并入选最佳11人`,
              `Named ${lgName} Player of the Season & TOTS`
            )
          : t(
              `入选 ${league.name} 赛季最佳11人阵容`,
              `Selected to ${lgName} Team of the Season`
            )
      );
    });
    if (!tots.some((x) => x.p.id === mvpId)) {
      const m = scored[0];
      recordPlayerAward(
        m.p,
        potsCeremony,
        1,
        m.score,
        m.p.clubId ? clubLabel(state.clubs[m.p.clubId]) : '-',
        t(
          `荣膺 ${league.name} 赛季最佳球员 (MVP，均分 ${m.avg.toFixed(2)})`,
          `Named ${lgName} Player of the Season (Avg ${m.avg.toFixed(2)})`
        )
      );
    }
    dispatchAwardCeremony(state, potsCeremony, true);
  }
}

export function congratulateAwardCeremony(
  state: GameState,
  ceremonyId: string,
  speechStyle: 'humble' | 'proud' | 'ambitious'
): { ok: boolean; message: string } {
  const c = state.pendingCeremonies?.find((x) => x.id === ceremonyId);
  if (!c) return { ok: false, message: t('颁奖礼已关闭。', 'Ceremony has been dismissed.') };

  c.congratulated = true;
  state.pendingCeremonies = (state.pendingCeremonies ?? []).filter((x) => x.id !== ceremonyId);

  const userClub = state.clubs[state.userClubId];
  const repGain = speechStyle === 'ambitious' ? 2 : 1;
  const moraleGain = speechStyle === 'humble' ? 6 : 4;
  state.manager.reputation = clamp(state.manager.reputation + repGain, 1, 99);
  userClub.influence = clamp((userClub.influence ?? userClub.reputation) + 2, 10, 100);
  for (const p of Object.values(state.players)) {
    if (p.clubId === userClub.id) {
      p.morale = clamp(p.morale + moraleGain, 15, 100);
    }
  }
  grantManagerXP(state, 35);

  return {
    ok: true,
    message: t(
      `主帅在颁奖典礼发表热烈致辞，声望与商业影响力随之提升，更衣室士气大振！`,
      `Well-received speech at the gala! Reputation and commercial influence grow, and the dressing room is buzzing.`
    )
  };
}

export function dismissAwardCeremony(state: GameState, ceremonyId: string): void {
  const c = state.pendingCeremonies?.find((x) => x.id === ceremonyId);
  if (c) c.congratulated = true;
  state.pendingCeremonies = (state.pendingCeremonies ?? []).filter((x) => x.id !== ceremonyId);
}
