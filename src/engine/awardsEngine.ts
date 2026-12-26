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
  const teamLines =
    ceremony.teamOfPeriod && ceremony.teamOfPeriod.length > 0
      ? [
          t(
            `【最佳11人阵容 (${ceremony.teamOfPeriod.length}人)】`,
            `[Best XI (${ceremony.teamOfPeriod.length} players)]`
          ),
          ...ceremony.teamOfPeriod.map((m, i) =>
            t(
              `${i + 1}. ${m.positionLabel} · ${m.name}（${m.clubName}，${m.score}分）`,
              `${i + 1}. ${m.positionLabel} · ${m.name} (${m.clubName}, ${m.score} pts)`
            )
          )
        ]
      : [];

  state.news.unshift({
    id: uid('news'),
    date: ceremony.date,
    season: ceremony.season,
    title: ceremony.headline,
    subtitle: `${ceremony.awardName} · ${ceremony.topList
      .slice(0, 3)
      .map((n) => t(`第${n.rank} ${n.name}(${n.score}分)`, `#${n.rank} ${n.name} (${n.score} pts)`))
      .join(' | ')}`,
    senderName:
      ceremony.scope === 'global'
        ? t('FIFA & 法国足球评委会', 'FIFA & France Football Jury')
        : t('赛事官方评奖委员会', 'Official Competition Awards Panel'),
    senderRole: t('权威颁奖公告', 'Official Awards Release'),
    body: t(
      `${ceremony.awardName} 评选结果正式揭晓！${winner.clubName} 的 ${winner.name} 凭借 ${winner.score} 分荣膺桂冠（${winner.statSummary}）。`,
      `${ceremony.awardName} results are official! ${winner.name} (${winner.clubName}) takes top honors with ${winner.score} pts (${winner.statSummary}).`
    ),
    paragraphs: [
      t(`【评选说明】${ceremony.formulaDescription}`, `[Criteria] ${ceremony.formulaDescription}`),
      ...ceremony.topList.slice(0, 5).map((n) =>
        t(
          `第 ${n.rank} 名：${n.name}（${n.clubName}）— 综合评定 ${n.score} 分（${n.statSummary}）`,
          `#${n.rank}: ${n.name} (${n.clubName}) — ${n.score} pts (${n.statSummary})`
        )
      ),
      ...teamLines
    ],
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
  const quotas: { pos: Player['position']; count: number }[] = [
    { pos: 'GK', count: 1 },
    { pos: 'DEF', count: 4 },
    { pos: 'MID', count: 3 },
    { pos: 'FWD', count: 3 }
  ];
  const picked: T[] = [];
  const used = new Set<string>();

  for (const q of quotas) {
    const candidates = scored.filter((x) => x.p.position === q.pos && !used.has(x.p.id)).slice(0, q.count);
    for (const c of candidates) {
      picked.push(c);
      used.add(c.p.id);
    }
  }
  // Fill any remaining slots up to 11 so formation is always a complete 11-man squad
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
        statSummary: t(
          `本周 ${item.ws.appearances}场 · 均分 ${item.avg.toFixed(2)} · ${item.ws.goals}球${item.ws.assists}助`,
          `${item.ws.appearances} apps · Avg ${item.avg.toFixed(2)} · ${item.ws.goals}G ${item.ws.assists}A`
        )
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
        statSummary: t(
          `本周均分 ${item.avg.toFixed(2)} · ${item.ws.goals}球${item.ws.assists}助`,
          `Avg ${item.avg.toFixed(2)} · ${item.ws.goals}G ${item.ws.assists}A`
        )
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
          '严格按本周单周实际联赛出战数据（场均评分、当周进球助攻、零封及MVP表现）独立评选，绝不混入历史总数据。',
          'Judged strictly on this week’s league appearances, match ratings, goals, assists, clean sheets, and MOTM honors.'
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
      statSummary: t(
        `本月 ${item.ms.appearances}场 · 均分 ${item.avg.toFixed(2)} · ${item.ms.goals}球${item.ms.assists}助`,
        `${item.ms.appearances} apps · Avg ${item.avg.toFixed(2)} · ${item.ms.goals}G ${item.ms.assists}A`
      )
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
        '仅统计上月单月正式比赛出场、当月场均评分、当月进球/助攻/零封与全场最佳次数评出。',
        'Based strictly on last month’s competitive appearances, ratings, goals, assists, clean sheets, and MOTM awards.'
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

    // Monthly Manager of the Month
    const sortedClubs = sortStandings(Object.values(state.standings[league.id] ?? {}));
    const mgrCandidates = sortedClubs.slice(0, 6).map((row, idx) => {
      const c = state.clubs[row.clubId];
      const winsForm = row.form.filter((f) => f === 'W').length;
      const drawsForm = row.form.filter((f) => f === 'D').length;
      const ppg = row.played > 0 ? row.points / row.played : 0;
      const score = Math.round(winsForm * 24 + drawsForm * 8 + ppg * 22 + row.points * 0.45);
      return {
        rank: idx + 1,
        targetType: 'manager' as const,
        targetId: c.id,
        name:
          c.id === state.userClubId
            ? state.manager.name
            : c.aiManager?.name ?? t(`${c.shortName}主帅`, `${clubLabel(c, true)} Manager`),
        clubId: c.id,
        clubName: clubLabel(c),
        positionLabel: t(`联赛第${idx + 1}`, `League #${idx + 1}`),
        score,
        statSummary: t(
          `近5场${winsForm}胜${drawsForm}平 · 场均${ppg.toFixed(2)}分`,
          `Last 5: ${winsForm}W ${drawsForm}D · ${ppg.toFixed(2)} PPG`
        )
      };
    }).sort((a, b) => b.score - a.score).slice(0, 5);
    mgrCandidates.forEach((m, i) => (m.rank = i + 1));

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
        '依据联赛月度抢分效率、近五轮走势与净胜球优势综合评定。',
        'Awarded based on points per game, recent five-match form, and goal difference.'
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
      `${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)}`,
      `${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)}`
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
      '严格参照《法国足球》与 FIFA 年度评奖规则：个人决胜表现与场均评分（45%）+ 俱乐部团体战绩与欧冠权重（35%）+ 公平竞赛与领袖影响力（20%），百国记者评审团投出 15-12-10... 积分榜。',
      'Modelled on France Football voting: individual impact & ratings (45%), team honors & European weight (35%), and leadership/consistency (20%).'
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
        `${g.p.seasonStats.cleanSheets}次零封 · 均分 ${g.avg.toFixed(2)}`,
        `${g.p.seasonStats.cleanSheets} CS · Avg ${g.avg.toFixed(2)}`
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
        '由各国国家队主帅、队长、权威媒体及全球球迷投票加权：全年赛事发挥（50%）+ 决定性关键战（30%）+ 球队荣誉与影响力（20%）。',
        'Weighted vote across coaches, captains, media, and fans: all-year form (50%), big-game impact (30%), and honors (20%).'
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
        `${item.p.seasonStats.appearances}场 ${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)}`,
        `${item.p.seasonStats.appearances} apps · ${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)}`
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
        '由《都灵体育报》联合欧洲权威体育媒体评选，面向欧洲顶级俱乐部 21 岁及以下新星，综合高水平赛场表现与 CA/成长势头打分。',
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
        `生涯 ${item.p.careerTotals?.goals ?? 0}球 · 本季均分 ${item.avg.toFixed(2)}`,
        `Career ${item.p.careerTotals?.goals ?? 0}G · Avg ${item.avg.toFixed(2)}`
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
        `${state.leagues[item.club.leagueId]?.name ?? ''} 第${item.rank} · 声望 ${item.club.reputation}`,
        `${leagueLabel(state.leagues[item.club.leagueId])} #${item.rank} · Rep ${item.club.reputation}`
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
        `${item.p.seasonStats.goals}球 × 联赛系数 ${item.coeff.toFixed(1)}`,
        `${item.p.seasonStats.goals}G × ${item.coeff.toFixed(1)} coeff`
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
        `${item.p.seasonStats.appearances}场 ${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)}`,
        `${item.p.seasonStats.appearances} apps · ${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)}`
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
        `${item.p.seasonStats.appearances}场 ${item.p.seasonStats.goals}球${item.p.seasonStats.assists}助 · 均分 ${item.avg.toFixed(2)}`,
        `${item.p.seasonStats.appearances} apps · ${item.p.seasonStats.goals}G ${item.p.seasonStats.assists}A · Avg ${item.avg.toFixed(2)}`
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
        statSummary: t(`均分 ${entry.avg.toFixed(2)}`, `Avg ${entry.avg.toFixed(2)}`)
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
      `主帅在颁奖典礼发表热烈致辞！声望 +${repGain} · 商业影响力 +2 · 全队士气 +${moraleGain}！`,
      `Well-received speech at the gala! Rep +${repGain} · Commercial Influence +2 · Squad Morale +${moraleGain}.`
    )
  };
}

export function dismissAwardCeremony(state: GameState, ceremonyId: string): void {
  const c = state.pendingCeremonies?.find((x) => x.id === ceremonyId);
  if (c) c.congratulated = true;
  state.pendingCeremonies = (state.pendingCeremonies ?? []).filter((x) => x.id !== ceremonyId);
}
