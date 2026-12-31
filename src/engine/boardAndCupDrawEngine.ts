import { rng } from './rng';
import { recordWorldEvent } from './worldMemory';
import type {
  BoardMeetingOption,
  BoardMeetingPhase,
  BoardMeetingSession,
  DomesticCupDrawState,
  Fixture,
  GameState
} from '../types/game';
import { cupEntryBracket, getCupStage, sortStandings } from './scheduler';
import { addDays, clamp, daysBetween, formatChineseDate, formatMoney, uid } from './utils';
import { displayClubName, t } from '../i18n';
import { displayLeague } from '../i18n/gameLabels';
import {
  agendaLabel,
  applyFactionDeltas,
  boardFactionView,
  maybeCreateBoardSaleDemand
} from './managerReputationEngine';

const CUP_ROUND_LABELS: Record<number, string> = {
  1: '32强',
  2: '16强',
  3: '8强',
  4: '半决赛',
  5: '决赛'
};

const CUP_ROUND_LABELS_EN: Record<number, string> = {
  1: 'Round of 32',
  2: 'Round of 16',
  3: 'Quarter-Finals',
  4: 'Semi-Finals',
  5: 'Final'
};

function getCupEn(cupId: string, zhName: string): string {
  const mapped = displayLeague(cupId, 'en');
  return mapped !== cupId ? mapped : zhName;
}

function getRoundNameEn(round: number): string {
  return CUP_ROUND_LABELS_EN[round] ?? `Round ${round}`;
}

export function recalibrateWindowTransferBudgets(
  state: GameState,
  windowType: 'summer' | 'winter'
): void {
  for (const club of Object.values(state.clubs)) {
    const league = state.leagues[club.leagueId];
    if (!league) continue;
    const sorted = sortStandings(Object.values(state.standings[league.id] ?? {}));
    const idx = sorted.findIndex((r) => r.clubId === club.id);
    const rank = idx >= 0 ? idx + 1 : Math.round(sorted.length / 2);

    const expectedRank =
      league.tier === 1
        ? clamp(Math.round(18 - ((club.reputation - 70) / 26) * 14), 1, 18)
        : clamp(Math.round(18 - ((club.reputation - 57) / 18) * 14), 1, 20);
    const perfDelta = expectedRank - rank;
    const cashHealth = club.balance >= 80_000_000 ? 1.15 : club.balance >= 25_000_000 ? 1.0 : club.balance >= 0 ? 0.78 : 0.45;
    const perfMult = clamp(1 + perfDelta * 0.032, 0.76, 1.3);

    const leagueMult =
      league.id === 'premier_league'
        ? 1.4
        : league.id === 'championship'
          ? 0.36
          : league.tier === 2
            ? 0.22
            : league.id === 'eredivisie' || league.id === 'primeira_liga'
              ? 0.52
              : league.id === 'saudi_pro_league'
                ? 0.78
                : league.id === 'super_lig' || league.id === 'pro_league'
                  ? 0.44
                  : league.id === 'scottish_prem' || league.id === 'austrian_bl' || league.id === 'swiss_super'
                    ? 0.36
                    : league.id === 'la_liga' || league.id === 'bundesliga'
                ? 0.96
                : league.id === 'serie_a' || league.id === 'ligue_1'
                  ? 0.88
                  : 0.75;

    const statureBase = Math.pow(Math.max(45, club.reputation - 32) / 60, 2.55) * 95_000_000;
    const summerTarget = Math.max(
      1_500_000,
      Math.round(((statureBase * leagueMult + Math.max(0, club.balance) * 0.12) * perfMult * cashHealth) / 250_000) * 250_000
    );

    if (windowType === 'winter') {
      const winterCore = summerTarget * 0.3;
      const rollover = Math.min(club.transferBudget * 0.45, summerTarget * 0.38);
      const adjusted = Math.max(
        1_000_000,
        Math.round((winterCore + rollover) / 100_000) * 100_000
      );
      const diff = adjusted - club.transferBudget;
      club.transferBudget = adjusted;
      if (club.id === state.userClubId) {
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `💼 董事会核定冬窗转会预算：${formatMoney(adjusted)}`,
            `💼 Board sets winter transfer budget: ${formatMoney(adjusted)}`
          ),
          subtitle: t(
            `联赛第 ${rank} 名 · 财务状态 ${club.balance >= 0 ? '稳健' : '偏紧'}`,
            `League #${rank} · Finances ${club.balance >= 0 ? 'healthy' : 'tight'}`
          ),
          senderName: t(`${club.shortName} 董事会主席`, `${displayClubName(club, true)} Chairman`),
          senderRole: t('转会预算评估委员会', 'Transfer Budget Committee'),
          body: t(
            `冬窗开启在即，董事会综合考量球队当前联赛第 ${rank} 名走势（${perfDelta >= 0 ? '高于季前预期' : '低于季前预期'}）与账面现金 ${formatMoney(club.balance)}，正式将冬窗可用转会预算调整为 ${formatMoney(adjusted)}（较此前${diff >= 0 ? `追加 +${formatMoney(diff)}` : `微调 ${formatMoney(diff)}`}）。${diff >= 0 ? '追加的前提是下半程排名继续向目标靠拢。' : '预算收紧意味着冬窗只能做针对性补强，出售收入将成为主要来源。'}`,
            `With the winter window approaching, the board have reviewed the team's current league position (#${rank}, ${perfDelta >= 0 ? 'above pre-season expectation' : 'below pre-season expectation'}) and cash balance (${formatMoney(club.balance)}). The winter transfer budget has been set to ${formatMoney(adjusted)} (${diff >= 0 ? `+${formatMoney(diff)} added` : `adjusted by ${formatMoney(diff)}`}). ${diff >= 0 ? 'The increase assumes the second half keeps closing on the objective.' : 'A tighter budget means targeted January business only, funded mainly by sales.'}`
          ),
          richFacts: [
            { label: t('冬窗新核定预算', 'New Winter Budget'), value: formatMoney(adjusted), tone: 'emerald' },
            { label: t('联赛当前排名', 'League Position'), value: t(`第 ${rank} 名`, `#${rank}`), tone: perfDelta >= 0 ? 'emerald' : 'amber' },
            { label: t('俱乐部账面现金', 'Cash Balance'), value: formatMoney(club.balance), tone: 'sky' },
            { label: t('售出收益留成', 'Sale Proceeds Share'), value: `${club.budgetPools?.transferSharePct ?? 75}%`, tone: 'amber' }
          ],
          relatedClubIds: [club.id],
          category: 'finance',
          importance: 'breaking',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'market',
          actionLabel: t('进入冬窗转会市场', 'Open Winter Transfer Market')
        });
      }
    } else {
      club.transferBudget = summerTarget;
      club.wageBudget = Math.max(
        club.wageBudget,
        Math.round((club.reputation * 28_000 * Math.max(0.65, leagueMult) * cashHealth) / 10_000) * 10_000
      );
      if (club.id === state.userClubId) {
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `💼 董事会公布新季夏窗引援预算：${formatMoney(club.transferBudget)}`,
            `💼 Board announces summer transfer budget: ${formatMoney(club.transferBudget)}`
          ),
          subtitle: t(
            `综合上季战绩、俱乐部体量与现金流核定`,
            `Based on last season, club stature and cash flow`
          ),
          senderName: t(`${club.shortName} 董事会`, `${displayClubName(club, true)} Board`),
          senderRole: t('赛季预算规划部', 'Season Budget Planning'),
          body: t(
            `夏季转会窗前，董事会结合上赛季排名与商业营收情况，正式批复本赛季夏窗初始转会预算 ${formatMoney(club.transferBudget)}，周薪预算池 ${formatMoney(club.wageBudget)}/周，球员出售默认留成 ${club.budgetPools?.transferSharePct ?? 75}%。`,
            `Ahead of the summer window, the board have approved an initial transfer budget of ${formatMoney(club.transferBudget)}, a weekly wage pool of ${formatMoney(club.wageBudget)}, and a default ${club.budgetPools?.transferSharePct ?? 75}% retention of player sale proceeds.`
          ),
          richFacts: [
            { label: t('夏窗转会预算', 'Summer Transfer Budget'), value: formatMoney(club.transferBudget), tone: 'emerald' },
            { label: t('周薪上限额度', 'Wage Budget'), value: formatMoney(club.wageBudget), tone: 'sky' },
            { label: t('出售收益留成', 'Sale Proceeds Share'), value: `${club.budgetPools?.transferSharePct ?? 75}%`, tone: 'amber' }
          ],
          relatedClubIds: [club.id],
          category: 'finance',
          importance: 'breaking',
          read: false,
          actionTab: 'tactics',
          actionSubTab: 'finance',
          actionLabel: t('查看财务与预算分配', 'View Finances & Budget')
        });
      }
    }
  }
}


// ---------------------------------------------------------------------------
// Boardroom context: rank against the objective, recent form, faction
// agendas and job pressure — all qualitative where the underlying
// value is internal (support/confidence never printed as a number).
// ---------------------------------------------------------------------------

function boardContextLines(
  state: GameState,
  sorted: ReturnType<typeof sortStandings>,
  currentRank: number | undefined
): { stakesZh: string; stakesEn: string; factionZh: string; factionEn: string; formZh: string; formEn: string } {
  const club = state.clubs[state.userClubId];
  const league = state.leagues[club.leagueId];
  const row = sorted.find((r) => r.clubId === club.id);
  const dropSpots = league?.relegationSpots ?? 3;
  const dropIdx = sorted.length - dropSpots;
  let stakesZh = `目标是「${club.boardObjective}」`;
  let stakesEn = `the objective is "${club.boardObjective}"`;
  if (row && currentRank !== undefined && row.played > 0) {
    if (currentRank > dropIdx) {
      stakesZh = `球队第 ${currentRank} 名、${row.points} 分，正在降级区里，距目标「${club.boardObjective}」已经很远`;
      stakesEn = `${currentRank}th on ${row.points} points and inside the relegation zone, a long way from the objective ("${club.boardObjective}")`;
    } else if (sorted.length >= 4 && currentRank > 4 && sorted[3].points - row.points <= 8) {
      stakesZh = `球队第 ${currentRank} 名、${row.points} 分，距前四 ${sorted[3].points - row.points} 分，目标「${club.boardObjective}」还在射程内`;
      stakesEn = `${currentRank}th on ${row.points} points, ${sorted[3].points - row.points} off the top four, with the objective ("${club.boardObjective}") still in range`;
    } else if (currentRank <= 4) {
      stakesZh = `球队第 ${currentRank} 名、${row.points} 分，距榜首 ${sorted[0].points - row.points} 分，目标「${club.boardObjective}」正在兑现`;
      stakesEn = `${currentRank}th on ${row.points} points, ${sorted[0].points - row.points} behind the leaders, delivering on the objective ("${club.boardObjective}")`;
    } else {
      const cushion = dropIdx >= 0 ? row.points - sorted[dropIdx].points : null;
      stakesZh = `球队第 ${currentRank} 名、${row.points} 分${cushion !== null && cushion <= 5 ? `，只高出降级区 ${cushion} 分` : ''}，对照目标「${club.boardObjective}」${currentRank <= 10 ? '大体在轨道上' : '已经明显落后'}`;
      stakesEn = `${currentRank}th on ${row.points} points${cushion !== null && cushion <= 5 ? `, only ${cushion} above the drop zone` : ''}, ${currentRank <= 10 ? 'broadly on track' : 'clearly behind'} against the objective ("${club.boardObjective}")`;
    }
  }
  const factions = boardFactionView(state);
  const factionNameZh = (id: string) =>
    id === 'chair' ? '主席派' : id === 'finance' ? '财务派' : '体育总监';
  const factionNameEn = (id: string) =>
    id === 'chair' ? 'Chairman' : id === 'finance' ? 'Finance' : 'Sporting director';
  const factionZh = factions
    .map((f) => `${factionNameZh(f.id)}${agendaLabel(f.agenda).zh}，目前${f.stanceZh}`)
    .join('；');
  const factionEn = factions
    .map((f) => `${factionNameEn(f.id)} (${agendaLabel(f.agenda).en.toLowerCase()}): ${f.stanceEn.toLowerCase()}`)
    .join('; ');
  const recent = state.fixtures
    .filter(
      (f) =>
        f.played &&
        f.competitionType === 'league' &&
        (f.homeClubId === club.id || f.awayClubId === club.id)
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  let w = 0;
  let d = 0;
  let l = 0;
  for (const f of recent) {
    const gf = f.homeClubId === club.id ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
    const ga = f.homeClubId === club.id ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
    if (gf > ga) w += 1;
    else if (gf < ga) l += 1;
    else d += 1;
  }
  return {
    stakesZh,
    stakesEn,
    factionZh,
    factionEn,
    formZh: recent.length ? `近 ${recent.length} 场联赛 ${w} 胜 ${d} 平 ${l} 负` : '本季联赛尚未开踢',
    formEn: recent.length
      ? `${w}W ${d}D ${l}L from the last ${recent.length} league matches`
      : 'the league season has not started yet'
  };
}

/**
 * A board meeting produces two news items over its life: the invitation
 * (title = session title, posted by triggerBoardMeeting) and, once the
 * manager attends, the minutes ("会议纪要：<title>" / "Minutes: <title>").
 * The minutes carry the decision, objective and faction fallout, so once
 * they exist the invitation is a same-day duplicate of the same meeting
 * and is dropped. Narrow by construction: only a board item whose title
 * exactly matches a minutes item's stripped title is removed — an
 * invitation to a meeting not yet attended, and every other news item,
 * is untouched.
 */
export function dedupeBoardMeetingNews<T extends { title: string; category?: string }>(
  news: T[]
): T[] {
  const minutedTitles = new Set<string>();
  for (const n of news) {
    if (n.title.startsWith('会议纪要：')) minutedTitles.add(n.title.slice('会议纪要：'.length));
    else if (n.title.startsWith('Minutes: ')) minutedTitles.add(n.title.slice('Minutes: '.length));
  }
  if (minutedTitles.size === 0) return news;
  return news.filter((n) => !(n.category === 'board' && minutedTitles.has(n.title)));
}

export function triggerBoardMeeting(
  state: GameState,
  phase: BoardMeetingPhase
): BoardMeetingSession | null {
  const club = state.clubs[state.userClubId];
  if (!club) return null;
  const key = `${state.season}_${phase}`;
  state.completedBoardMeetings ??= [];
  if (state.completedBoardMeetings.includes(key)) return null;
  if (state.pendingBoardMeeting && state.pendingBoardMeeting.id === key) {
    return state.pendingBoardMeeting;
  }

  const league = state.leagues[club.leagueId];
  const leagueEn = league ? displayLeague(league, 'en') : 'league';
  const clubFullEn = displayClubName(club, false);
  const sorted = league ? sortStandings(Object.values(state.standings[league.id] ?? {})) : [];
  const rankIdx = sorted.findIndex((r) => r.clubId === club.id);
  const currentRank = rankIdx >= 0 ? rankIdx + 1 : undefined;
  const row = rankIdx >= 0 ? sorted[rankIdx] : undefined;
  const ctx = boardContextLines(state, sorted, currentRank);
  const prevSeason = [...state.history].sort((a, b) => b.season - a.season)[0];

  let session: BoardMeetingSession;

  if (phase === 'season_start') {
    const baseTarget = club.boardObjective;
    const isTopClub = club.reputation >= 84;
    const extraBud = Math.max(2_500_000, Math.round((club.transferBudget * 0.14) / 250_000) * 250_000);
    const options: BoardMeetingOption[] = [
      {
        id: 'ambitious',
        label: t(
          isTopClub ? '高调承诺夺冠/冲四强，并申请额外引援支持' : '全力冲击欧战/升级区，请求追加预算',
          isTopClub ? 'Publicly commit to the title / top-4 and request extra funds' : 'Push for European / promotion places and request extra budget'
        ),
        objectiveText: t(
          isTopClub ? `夺取${league?.name ?? '联赛'}冠军并冲击欧冠奖杯` : `力争${league?.name ?? '联赛'}前四 / 升级附加赛资格`,
          isTopClub ? `Win the ${leagueEn} title and challenge for European trophies` : `Target top-4 / playoff qualification in the ${leagueEn}`
        ),
        confidenceDelta: 2,
        budgetDelta: extraBud,
        reputationDelta: 1,
        feedbackText: t(
          `董事会赞赏您的雄心！批复额外引援预算 ${formatMoney(extraBud)}，但也提高了对成绩底线的要求。`,
          `The board applaud your ambition and have approved extra funds of ${formatMoney(extraBud)}, but expectations are now higher.`
        )
      },
      {
        id: 'balanced',
        label: t('稳健确认既定赛季目标，维持阵容与财政均衡', 'Confirm the existing objective and keep squad & finances balanced'),
        objectiveText: baseTarget,
        confidenceDelta: 4,
        budgetDelta: 0,
        feedbackText: t('董事会认为这一目标务实合理，教练组获得稳固支持，董事会颇为满意。', 'The board view this as a realistic target and have given solid support; the board are well pleased.')
      },
      {
        id: 'youth_project',
        label: t('主打青训提拔与长期建队，请求降低短期排位压力', 'Prioritise youth development and long-term building, request lower short-term pressure'),
        objectiveText: t(`确保${league?.name ?? '联赛'}中上游稳固并着力培养年轻球员`, `Secure a solid mid-table finish in the ${leagueEn} while focusing on young players`),
        confidenceDelta: 6,
        budgetDelta: -Math.round(extraBud * 0.4),
        feedbackText: t('董事会认同长远发展策略，容忍度明显提高，部分预算转向青训储备。', 'The board support the long-term vision. Tolerance has clearly increased, with some budget shifted to youth.')
      }
    ];
    session = {
      id: key,
      phase,
      season: state.season,
      title: t(`🏛️ ${state.season}/${String(state.season + 1).slice(-2)} 季前董事会战略目标会议`, `🏛️ ${state.season}/${String(state.season + 1).slice(-2)} Pre-Season Board Meeting`),
      subtitle: t(`${club.name} 董事局要求主教练出席，正式核定本赛季核心考评目标`, `${clubFullEn} board require your presence to confirm this season's key objectives`),
      agendaItems: [
        t(
          `核定本赛季目标：现定「${baseTarget}」${prevSeason ? `（上赛季第 ${prevSeason.position} 名、${prevSeason.points} 分）` : ''}`,
          `Confirm the season objective: "${baseTarget}"${prevSeason ? ` (last season: ${prevSeason.position}th, ${prevSeason.points} points)` : ''}`
        ),
        t(
          `审议夏窗预算 ${formatMoney(club.transferBudget)} 与账面现金 ${formatMoney(club.balance)}：花多少、卖谁补`,
          `Review the ${formatMoney(club.transferBudget)} summer budget against ${formatMoney(club.balance)} cash: what is spent, and who is sold to fund it`
        ),
        t(`派系立场：${ctx.factionZh}`, `Faction positions: ${ctx.factionEn}`)
      ],
      objectiveTarget: baseTarget,
      achievementSummary: t(
        `${prevSeason ? `上赛季第 ${prevSeason.position} 名是这次会议的起点。` : ''}主席派要成绩与声量，体育总监要年龄结构，财务派盯着现金流——您选的目标决定了哪一派先失望。`,
        `${prevSeason ? `Last season's ${prevSeason.position}th place is the starting point. ` : ''}The chairman wants results and profile, the sporting director wants the age curve fixed, finance watches the cash — the target you choose decides who is disappointed first.`
      ),
      options,
      attended: false
    };
  } else if (phase === 'mid_season') {
    const winRate = row && row.played > 0 ? Math.round((row.won / row.played) * 100) : 50;
    const isStrong = (currentRank ?? 10) <= 5 || winRate >= 58;
    const boostAmt = isStrong
      ? Math.max(2_000_000, Math.round((club.transferBudget * 0.18) / 250_000) * 250_000)
      : 0;
    session = {
      id: key,
      phase,
      season: state.season,
      title: t(`🏛️ ${state.season}/${String(state.season + 1).slice(-2)} 季中半程评估董事会`, `🏛️ ${state.season}/${String(state.season + 1).slice(-2)} Mid-Season Board Review`),
      subtitle: t('赛程过半 · 必席会议：汇报半程排名与冬窗抢分对策', 'Halfway point · Mandatory meeting: review position and winter plans'),
      agendaItems: [
        t(`半程复盘：${ctx.stakesZh}，${ctx.formZh}`, `Mid-season review: ${ctx.stakesEn}; ${ctx.formEn}`),
        t(`派系立场：${ctx.factionZh}`, `Faction positions: ${ctx.factionEn}`),
        t(
          `冬窗决策：可用预算 ${formatMoney(club.transferBudget)}、账面现金 ${formatMoney(club.balance)}，补强还是出售回补`,
          `Winter decision: ${formatMoney(club.transferBudget)} budget and ${formatMoney(club.balance)} cash — reinforce, or sell to rebalance`
        )
      ],
      currentRank,
      objectiveTarget: club.boardObjective,
      achievementSummary: isStrong
        ? t(
            `半程${ctx.stakesZh}。主席派想趁势加码，财务派提醒下半程工资与奖金支出会同步上升——加码的代价要当场说清。`,
            `At halfway, ${ctx.stakesEn}. The chairman wants to push on; finance warns wage and bonus costs rise with success — the price of pushing must be stated now.`
          )
        : t(
            `半程${ctx.stakesZh}，${ctx.formZh}。董事会要听的不是解释，而是下半程靠什么把排名拉回目标轨道，以及帅位需要几场胜利来稳住。`,
            `At halfway, ${ctx.stakesEn}, with ${ctx.formEn}. The board do not want explanations; they want what pulls the ranking back on track, and how many wins secure the manager's job.`
          ),
      options: [
        {
          id: 'push_winter',
          label: t(
            isStrong ? '趁热打铁要求冬窗加码冲冠，向董事会表态全取关键分' : '检讨半程失分问题，承诺冬窗重点补强防线与体能轮换',
            isStrong ? 'Push for winter reinforcements and commit to maximum points' : 'Review first-half issues and commit to defensive & fitness reinforcements'
          ),
          confidenceDelta: isStrong ? 5 : 2,
          budgetDelta: boostAmt,
          feedbackText: isStrong
            ? t(`董事会批准追加冬窗冲刺基金 ${formatMoney(boostAmt)}，董事会对您信心十足！`, `Winter boost of ${formatMoney(boostAmt)} approved — the board have full faith in you!`)
            : t('董事会接受了您的整顿方案，要求下半程迅速止跌回稳，对整顿方案表示认可。', 'The board have accepted your plan, expect a quick recovery, and have endorsed your approach.')
        },
        {
          id: 'internal_tactics',
          label: t('依靠现有阵容内部挖潜与战术微调，不盲目高价买人', 'Extract more from the current squad with tactical tweaks instead of big spending'),
          confidenceDelta: isStrong ? 4 : 3,
          budgetDelta: 0,
          feedbackText: t('董事会赞赏教练组理性节流的态度，颇为满意，期望更衣室发挥最大潜能。', 'The board appreciate the prudent approach, are well pleased, and expect maximum from the dressing room.')
        },
        {
          id: 'firm_defense',
          label: t('直言多线作战伤病潮影响轮换，强调需给予教练组耐心', 'Highlight fixture congestion and injuries; ask for patience'),
          confidenceDelta: isStrong ? 1 : -3,
          budgetDelta: 0,
          feedbackText: isStrong
            ? t('董事会认可客观赛程难度，保持现有耐心度。', 'The board acknowledge the fixture difficulty and maintain current patience.')
            : t('部分董事对强调客观理由感到不满，提醒战绩才是硬道理，董事会对您的处境明显保留。', 'Some directors are unimpressed by external excuses. Results remain the priority, and the board remain clearly reserved.')
        }
      ],
      attended: false
    };
  } else {
    const isTopFinish = (currentRank ?? 10) <= 4;
    const isMidFinish = (currentRank ?? 10) <= 10;
    const nextPrepBoost = isTopFinish ? 5_000_000 : isMidFinish ? 2_000_000 : 0;
    session = {
      id: key,
      phase,
      season: state.season,
      title: t(`🏛️ ${state.season}/${String(state.season + 1).slice(-2)} 赛季末总结与问责董事会`, `🏛️ ${state.season}/${String(state.season + 1).slice(-2)} End-of-Season Board Review`),
      subtitle: t('收官复盘 · 必席会议：总评目标达成度并核定来年规划', 'Season review · Mandatory meeting: assess targets and plan next year'),
      agendaItems: [
        t(`赛季总结：${ctx.stakesZh}，${ctx.formZh}`, `Season summary: ${ctx.stakesEn}; ${ctx.formEn}`),
        t(`派系立场：${ctx.factionZh}`, `Faction positions: ${ctx.factionEn}`),
        t(
          `休赛期方向：账面现金 ${formatMoney(club.balance)}、可用预算 ${formatMoney(club.transferBudget)}，续约核心还是换血`,
          `Off-season direction: ${formatMoney(club.balance)} cash and ${formatMoney(club.transferBudget)} budget — renew the core or rebuild`
        )
      ],
      currentRank,
      objectiveTarget: club.boardObjective,
      achievementSummary: isTopFinish
        ? t(
            `${ctx.stakesZh}。主席派已经在谈下赛季的声量与票房，财务派则要求把欧战收入先留一部分做工资储备。`,
            `${ctx.stakesEn}. The chairman is already talking profile and gate receipts; finance wants part of any European income held back as a wage reserve.`
          )
        : isMidFinish
          ? t(
              `${ctx.stakesZh}。没有哪一派完全满意：主席派嫌声量不够，体育总监看年龄结构，财务派看出售收入。`,
              `${ctx.stakesEn}. No faction is fully satisfied: the chairman wants more profile, the sporting director watches the age curve, finance watches sale income.`
            )
          : t(
              `${ctx.stakesZh}。这次会议要回答的是：问题出在引援、战术还是更衣室，以及下赛季还给不给同样的耐心。`,
              `${ctx.stakesEn}. This meeting must answer whether the problem was recruitment, tactics or the dressing room — and whether the same patience is on offer next season.`
            ),
      options: [
        {
          id: 'celebrate_build',
          label: t(
            isTopFinish ? '肯定全队功勋表现，争取更大休赛期预算继续扩张' : '正视赛季得失，向董事会提交夏窗洗牌升级蓝图',
            isTopFinish ? 'Praise the squad and request stronger pre-season budget to continue growth' : 'Acknowledge the season and present a summer rebuild plan'
          ),
          confidenceDelta: isTopFinish ? 8 : isMidFinish ? 3 : -2,
          budgetDelta: nextPrepBoost,
          reputationDelta: isTopFinish ? 2 : 0,
          feedbackText: isTopFinish
            ? t(`董事会授予优异年度评分！拨付休赛期储备金 ${formatMoney(nextPrepBoost)}，您的声望也随之提升！`, `Excellent season review. Extra off-season funds of ${formatMoney(nextPrepBoost)} approved, and your reputation rises with it!`)
            : t('董事会认真审阅了总结蓝图，期待下赛季休赛期实质重塑阵容。', 'The board have reviewed your plan and expect a real squad rebuild in the off-season.')
        },
        {
          id: 'humble_review',
          label: t('感谢幕后团队与球员支持，承诺新赛季从零出发再攀高峰', 'Thank the staff and players and promise to start fresh next season'),
          confidenceDelta: isTopFinish ? 5 : 4,
          budgetDelta: Math.round(nextPrepBoost * 0.5),
          feedbackText: t('谦逊务实的发言赢得管理层普遍好感，董事会颇为满意。', 'Your measured response has been well received; the board are well pleased.')
        }
      ],
      attended: false
    };
  }

  state.pendingBoardMeeting = session;
  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: session.title,
    subtitle: t('董事长召集必席工作会议 · 请主教练亲自参会回应', 'Chairman calls mandatory board meeting · Your attendance is required'),
    senderName: t(`${club.shortName} 董事会主席`, `${displayClubName(club, true)} Chairman`),
    senderRole: t('俱乐部最高决策层', 'Club Leadership'),
    body: t(
      `${session.subtitle}。议程：${session.agendaItems.join('；')}。`,
      `${session.subtitle}. Agenda: ${session.agendaItems.join('; ')}.`
    ),
    relatedClubIds: [club.id],
    category: 'board',
    importance: 'breaking',
    read: false
  });
  return session;
}

export function attendBoardMeeting(
  state: GameState,
  optionId: string
): { ok: boolean; message: string } {
  const session = state.pendingBoardMeeting;
  if (!session) return { ok: false, message: t('当前没有待召开的董事会会议', 'No pending board meeting') };
  const opt = session.options.find((o) => o.id === optionId) ?? session.options[0];
  if (!opt) return { ok: false, message: t('无效的会议选项', 'Invalid option') };

  const club = state.clubs[state.userClubId];
  if (opt.objectiveText) {
    club.boardObjective = opt.objectiveText;
  }
  // v3.5: meeting outcome moves factions per agenda; confidence is their aggregate.
  const d = opt.confidenceDelta;
  const factionDeltas =
    opt.id === 'youth_project'
      ? { chair: d, sporting_director: d + 3, finance: d - 4 }
      : opt.id === 'ambitious' || opt.id === 'push_winter' || opt.id === 'celebrate_build'
        ? { chair: d + 2, sporting_director: d, finance: d - 3 }
        : opt.id === 'internal_tactics' || opt.id === 'humble_review'
          ? { chair: d, sporting_director: d, finance: d + 2 }
          : { chair: d + 1, sporting_director: d, finance: d - 1 };
  applyFactionDeltas(state, factionDeltas, `董事会会议表态：${opt.id}`, `Board meeting stance: ${opt.id}`);
  maybeCreateBoardSaleDemand(state);
  if (opt.budgetDelta && opt.budgetDelta !== 0) {
    club.transferBudget = Math.max(500_000, club.transferBudget + opt.budgetDelta);
    if (opt.budgetDelta > 0) {
      club.balance += opt.budgetDelta;
      club.financeHistory.unshift({
        id: uid('fin'),
        date: state.currentDate,
        season: state.season,
        category: 'sponsor',
        description: t('董事会追加引援资金拨付', 'Board-approved transfer fund injection'),
        amount: opt.budgetDelta
      });
    }
  }
  recordWorldEvent(state, {
    type: 'board',
    clubIds: [club.id],
    summary: `Board meeting (${session.phase}): ${opt.id}`,
    importance: 2,
    data: {
      phase: session.phase,
      optionId: opt.id,
      decisionText: opt.label,
      outcomeText: opt.feedbackText,
      ...(opt.budgetDelta ? { amount: Math.abs(opt.budgetDelta) } : {})
    }
  });
  if (opt.reputationDelta) {
    state.manager.reputation = clamp(state.manager.reputation + opt.reputationDelta, 10, 99);
  }

  session.attended = true;
  session.chosenOptionId = opt.id;
  session.outcomeMessage = opt.feedbackText;
  state.completedBoardMeetings ??= [];
  if (!state.completedBoardMeetings.includes(session.id)) {
    state.completedBoardMeetings.push(session.id);
  }
  state.pendingBoardMeeting = null;

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(`会议纪要：${session.title}`, `Minutes: ${session.title}`),
    subtitle: t(`主帅表态：「${opt.label}」`, `Manager response: "${opt.label}"`),
    senderName: t(`${club.shortName} 董事会秘书处`, `${displayClubName(club, true)} Board Secretariat`),
    senderRole: t('会议决议存档', 'Meeting Resolution'),
    body: t(
      `${opt.feedbackText} 当前目标：「${club.boardObjective}」。会后派系态度：${boardFactionView(state).map((f) => `${f.id === 'chair' ? '主席派' : f.id === 'finance' ? '财务派' : '体育总监'}${f.stanceZh}`).join('，')}。${club.boardConfidence < 42 ? '帅位压力是真实存在的，接下来几轮的战绩会直接决定董事会耐心。' : club.boardConfidence < 58 ? '董事会仍在观望，下半程/新赛季的开局会决定信任走向。' : '主帅位置暂时稳固，但目标没有因此降低。'}`,
      `${opt.feedbackText} Objective: "${club.boardObjective}". Factions after the meeting: ${boardFactionView(state).map((f) => `${f.id === 'chair' ? 'Chairman' : f.id === 'finance' ? 'Finance' : 'Sporting director'} ${f.stanceEn.toLowerCase()}`).join(', ')}. ${club.boardConfidence < 42 ? 'Job pressure is real; the next few results will decide the board’s patience.' : club.boardConfidence < 58 ? 'The board remain watchful; the coming run will decide which way trust moves.' : 'The manager’s position is secure for now, but the objective has not dropped.'}`
    ),
    relatedClubIds: [club.id],
    category: 'board',
    read: false
  });
  // The minutes supersede the invitation to this same meeting; keeping
  // both showed the season-start meeting twice in the opening inbox.
  state.news = dedupeBoardMeetingNews(state.news);
  return { ok: true, message: opt.feedbackText };
}

// =========================================================================
// Domestic Cup Interactive Draw System (All 7 Countries' Cups!)
// =========================================================================

/**
 * Cup-draw timing follows each cup's real calendar (scheduler
 * CUP_CALENDARS): the draw event opens on its real draw date — after the
 * previous round, at the round where the player's tier actually enters
 * (FA Cup: early December for a January third round; DFB-Pokal: June
 * draw for an August first round). Seeding the draw object at season
 * start for bracket bookkeeping must never imply "draw open": the old
 * code counted every incomplete draw in the App badge and listed it
 * unfiltered in Competitions, which is how an August save showed an FA
 * Cup draw months before Premier League/Championship clubs enter.
 * Banner/badge presentation additionally requires the match within
 * 14 days, so a December FA Cup draw does not nag for a month.
 */
export const CUP_DRAW_BANNER_WINDOW_DAYS = 14;

/** When the draw event opens. Legacy saves derive it from the calendar. */
export function cupDrawDate(draw: DomesticCupDrawState, season?: number): string {
  if (draw.drawDate) return draw.drawDate;
  if (season !== undefined) {
    const stage = getCupStage(draw.cupId, season, draw.round);
    if (stage) return stage.drawDate;
  }
  // Pre-calendar save without season context: later rounds only exist
  // because the previous round finished; round 1 falls back to a
  // fortnight before its stored match date.
  return draw.round <= 1 ? addDays(draw.matchDate, -CUP_DRAW_BANNER_WINDOW_DAYS) : '';
}

/** Draw hall / execution is open: real draw date reached, not completed. */
export function isCupDrawOpen(
  draw: DomesticCupDrawState,
  currentDate: string,
  season?: number
): boolean {
  return !draw.completed && currentDate >= cupDrawDate(draw, season);
}

/** Banner/badge visibility: draw event happened, match within 14 days. */
export function isCupDrawBannerVisible(
  draw: DomesticCupDrawState,
  currentDate: string,
  season?: number
): boolean {
  if (!isCupDrawOpen(draw, currentDate, season)) return false;
  const daysToMatch = daysBetween(currentDate, draw.matchDate);
  return daysToMatch >= 0 && daysToMatch <= CUP_DRAW_BANNER_WINDOW_DAYS;
}

/** Strongest-first seeding: tier, then reputation. */
export function seedCupPool(state: GameState, clubIds: string[]): string[] {
  return [...clubIds].sort((a, b) => {
    const ca = state.clubs[a];
    const cb = state.clubs[b];
    const tierA = state.leagues[ca?.leagueId ?? '']?.tier ?? 2;
    const tierB = state.leagues[cb?.leagueId ?? '']?.tier ?? 2;
    return tierA - tierB || (cb?.reputation ?? 0) - (ca?.reputation ?? 0);
  });
}

export function createDomesticCupDraw(
  state: GameState,
  opts: {
    cupId: string;
    cupName: string;
    country: string;
    round: number;
    teams: string[];
    matchDate?: string;
    drawDate?: string;
    byeTeamIds?: string[];
  }
): DomesticCupDrawState {
  state.domesticCupDraws ??= {};
  const stage = getCupStage(opts.cupId, state.season, opts.round);
  const roundName = t(
    stage?.nameZh ?? CUP_ROUND_LABELS[opts.round] ?? `第${opts.round}轮`,
    stage?.nameEn ?? getRoundNameEn(opts.round)
  );
  // Entry stage: lowest seeds contest it, the rest bye into the 32-team
  // second stage. Later stages take the advancing clubs as given.
  let participants = [...opts.teams];
  let byeTeamIds = opts.byeTeamIds ?? [];
  if (opts.round === 1 && participants.length > 32 && byeTeamIds.length === 0) {
    const seeded = seedCupPool(state, participants);
    // The user always contests the stage at which their tier really
    // enters; tiers entering later (Ligue 1, Coppa top-eight seeds,
    // Supercopa clubs, Premier League in the EFL Cup) keep their bye.
    const userTier = state.leagues[state.clubs[state.userClubId]?.leagueId ?? '']?.tier ?? 2;
    const userSeedRank = seeded.indexOf(state.userClubId);
    const userEntersLater =
      (opts.cupId === 'cup_fra' && userTier === 1) ||
      (opts.cupId === 'cup_eng_lg' && userTier === 1) ||
      (opts.cupId === 'cup_ita' && userTier === 1 && userSeedRank >= 0 && userSeedRank < 8) ||
      (opts.cupId === 'cup_esp' && userTier === 1 && userSeedRank >= 0 && userSeedRank < 4);
    const bracket = cupEntryBracket(seeded, userEntersLater ? undefined : state.userClubId);
    participants = bracket.participants;
    byeTeamIds = bracket.byes;
  }
  const evenCount = participants.length - (participants.length % 2);
  const shuffled = participants.slice(0, evenCount).sort(() => rng() - 0.5);
  const draw: DomesticCupDrawState = {
    cupId: opts.cupId,
    cupName: opts.cupName,
    country: opts.country,
    round: opts.round,
    roundName,
    matchDate: opts.matchDate ?? stage?.matchDate ?? addDays(state.currentDate, 28),
    drawDate: opts.drawDate ?? stage?.drawDate ?? state.currentDate,
    byeTeamIds,
    remainingTeams: shuffled,
    stagedTeamId: null,
    pairs: [],
    completed: false
  };
  state.domesticCupDraws[opts.cupId] = draw;
  return draw;
}

function finalizeDomesticCupDraw(state: GameState, draw: DomesticCupDrawState): void {
  draw.completed = true;
  const cupEn = getCupEn(draw.cupId, draw.cupName);
  const roundEn = getCupStage(draw.cupId, state.season, draw.round)?.nameEn ?? getRoundNameEn(draw.round);
  const newFixtures: Fixture[] = draw.pairs.map((p) => ({
    id: uid('cup'),
    competitionType: 'cup',
    competitionId: draw.cupId,
    competitionName: t(`${draw.cupName} ${draw.roundName}`, `${cupEn} ${roundEn}`),
    round: draw.round,
    date: draw.matchDate,
    homeClubId: p.homeClubId,
    awayClubId: p.awayClubId,
    played: false
  }));
  state.fixtures.push(...newFixtures);

  const userFx = newFixtures.find(
    (f) => f.homeClubId === state.userClubId || f.awayClubId === state.userClubId
  );
  if (userFx) {
    const oppId = userFx.homeClubId === state.userClubId ? userFx.awayClubId : userFx.homeClubId;
    const opp = state.clubs[oppId];
    const userClub = state.clubs[state.userClubId];
    const oppShortEn = opp ? displayClubName(opp, true) : '';
    const oppFullEn = opp ? displayClubName(opp, false) : 'opponent';
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `🏆 ${draw.cupName} ${draw.roundName} 抽签揭晓：迎战 ${opp?.shortName ?? ''}`,
        `🏆 ${cupEn} ${roundEn} draw: vs ${oppShortEn}`
      ),
      subtitle: t(`${formatChineseDate(draw.matchDate)} 开战`, `Kick-off ${formatChineseDate(draw.matchDate)}`),
      senderName: t(`${draw.cupName} 竞赛组委会`, `${cupEn} Competition Committee`),
      senderRole: t('杯赛官方抽签台', 'Official Cup Draw'),
      body: t(
        `${draw.cupName} ${draw.roundName} 现场抽签全部完成！${userClub?.name} 将于 ${formatChineseDate(draw.matchDate)} 对阵 ${opp?.name ?? '对手'}（${userFx.homeClubId === state.userClubId ? '主场作战' : '客场挑战'}）。`,
        `${cupEn} ${roundEn} draw complete! ${displayClubName(userClub, false)} will face ${oppFullEn} on ${formatChineseDate(draw.matchDate)} (${userFx.homeClubId === state.userClubId ? 'home' : 'away'}).`
      ),
      relatedClubIds: opp ? [state.userClubId, opp.id] : [state.userClubId],
      category: 'match',
      importance: 'breaking',
      read: false,
      actionTab: 'competitions',
      actionSubTab: 'cup',
      actionLabel: t('查看国内杯赛签表', 'View Cup Draw')
    });
  }
}

export function drawNextDomesticCupTeam(
  state: GameState,
  cupId: string
): { ok: boolean; step?: 'club_picked' | 'tie_completed'; message: string; remaining: number; completed: boolean } {
  const draw = state.domesticCupDraws?.[cupId];
  if (!draw || draw.completed || !isCupDrawOpen(draw, state.currentDate)) {
    return { ok: false, message: t('当前杯赛无需抽签。', 'No draw needed.'), remaining: 0, completed: true };
  }
  if (!draw.stagedTeamId) {
    if (draw.remainingTeams.length < 2) {
      draw.completed = true;
      return { ok: false, message: t('抽签池不足', 'Not enough teams'), remaining: 0, completed: true };
    }
    const idx = Math.floor(rng() * draw.remainingTeams.length);
    const homeId = draw.remainingTeams.splice(idx, 1)[0];
    draw.stagedTeamId = homeId;
    const club = state.clubs[homeId];
    return {
      ok: true,
      step: 'club_picked',
      message: t(
        `抽出主队签球：${club?.shortName ?? homeId}`,
        `Home team drawn: ${club ? displayClubName(club, true) : homeId}`
      ),
      remaining: draw.remainingTeams.length,
      completed: false
    };
  }

  const homeId = draw.stagedTeamId;
  const idx = Math.floor(rng() * draw.remainingTeams.length);
  const awayId = draw.remainingTeams.splice(idx, 1)[0];
  draw.stagedTeamId = null;

  const half: 'upper' | 'lower' = draw.pairs.length % 2 === 0 ? 'upper' : 'lower';
  draw.pairs.push({
    id: uid('cpair'),
    homeClubId: homeId,
    awayClubId: awayId,
    bracketHalf: half
  });
  const done = draw.remainingTeams.length < 2;
  if (done) finalizeDomesticCupDraw(state, draw);
  const hc = state.clubs[homeId];
  const ac = state.clubs[awayId];
  return {
    ok: true,
    step: 'tie_completed',
    message: t(
      `配对完成 [${half === 'upper' ? '上半区' : '下半区'}]：${hc?.shortName ?? homeId} vs ${ac?.shortName ?? awayId}`,
      `Tie drawn [${half === 'upper' ? 'upper' : 'lower'}]: ${hc ? displayClubName(hc, true) : homeId} vs ${ac ? displayClubName(ac, true) : awayId}`
    ),
    remaining: Math.floor(draw.remainingTeams.length / 2),
    completed: done
  };
}

export function drawNextDomesticCupTie(
  state: GameState,
  cupId: string
): { ok: boolean; pairText?: string; remaining: number; completed: boolean } {
  const draw = state.domesticCupDraws?.[cupId];
  if (!draw || draw.completed || !isCupDrawOpen(draw, state.currentDate) || draw.remainingTeams.length < 2) {
    return { ok: false, remaining: 0, completed: true };
  }
  if (draw.stagedTeamId) {
    const r = drawNextDomesticCupTeam(state, cupId);
    return { ok: r.ok, pairText: r.message, remaining: r.remaining, completed: r.completed };
  }
  const hIdx = Math.floor(rng() * draw.remainingTeams.length);
  const homeId = draw.remainingTeams.splice(hIdx, 1)[0];
  const aIdx = Math.floor(rng() * draw.remainingTeams.length);
  const awayId = draw.remainingTeams.splice(aIdx, 1)[0];
  const half: 'upper' | 'lower' = draw.pairs.length % 2 === 0 ? 'upper' : 'lower';
  draw.pairs.push({
    id: uid('cpair'),
    homeClubId: homeId,
    awayClubId: awayId,
    bracketHalf: half
  });
  const done = draw.remainingTeams.length < 2;
  if (done) finalizeDomesticCupDraw(state, draw);
  const hc = state.clubs[homeId];
  const ac = state.clubs[awayId];
  return {
    ok: true,
    pairText: t(
      `配对完成 [${half === 'upper' ? '上半区' : '下半区'}]：${hc?.shortName ?? homeId} vs ${ac?.shortName ?? awayId}`,
      `Tie drawn [${half === 'upper' ? 'upper' : 'lower'}]: ${hc ? displayClubName(hc, true) : homeId} vs ${ac ? displayClubName(ac, true) : awayId}`
    ),
    remaining: Math.floor(draw.remainingTeams.length / 2),
    completed: done
  };
}

export function executeDomesticCupDraw(state: GameState, cupId: string): void {
  const draw = state.domesticCupDraws?.[cupId];
  if (!draw || draw.completed || !isCupDrawOpen(draw, state.currentDate)) return;
  while (!draw.completed && (draw.remainingTeams.length >= 2 || draw.stagedTeamId)) {
    const res = drawNextDomesticCupTie(state, cupId);
    if (!res.ok) break;
  }
}

export function autoResolvePendingDomesticDraws(state: GameState): void {
  for (const draw of Object.values(state.domesticCupDraws ?? {})) {
    if (!draw.completed && state.currentDate >= draw.matchDate) {
      executeDomesticCupDraw(state, draw.cupId);
    }
  }
}

export function maybeGetNextCupDrawDateLabel(cupId: string, season: number, round: number): string {
  return getCupStage(cupId, season, round)?.matchDate ?? `${season + 1}-05-15`;
}
