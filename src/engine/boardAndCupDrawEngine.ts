import type {
  BoardMeetingOption,
  BoardMeetingPhase,
  BoardMeetingSession,
  DomesticCupDrawState,
  Fixture,
  GameState
} from '../types/game';
import { getCupDates, sortStandings } from './scheduler';
import { clamp, formatChineseDate, formatMoney, uid } from './utils';
import { displayClubName, t } from '../i18n';
import { displayLeague } from '../i18n/gameLabels';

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
            `冬窗开启在即，董事会综合考量球队当前联赛第 ${rank} 名走势、账面现金 ${formatMoney(club.balance)} 及俱乐部声望（${club.reputation}），正式将冬窗可用转会预算调整为 ${formatMoney(adjusted)}（较此前${diff >= 0 ? `追加 +${formatMoney(diff)}` : `微调 ${formatMoney(diff)}`}）。`,
            `With the winter window approaching, the board have reviewed the team's current league position (#${rank}), cash balance (${formatMoney(club.balance)}) and club reputation (${club.reputation}). The winter transfer budget has been set to ${formatMoney(adjusted)} (${diff >= 0 ? `+${formatMoney(diff)} added` : `adjusted by ${formatMoney(diff)}`}).`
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
            `综合上季战绩、声望 ${club.reputation} 与现金流核定`,
            `Based on last season, reputation ${club.reputation} and cash flow`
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
          `董事会赞赏您的雄心！批复额外引援预算 +${formatMoney(extraBud)}，但也提高了对成绩底线的要求。`,
          `The board applaud your ambition and have approved extra funds of +${formatMoney(extraBud)}, but expectations are now higher.`
        )
      },
      {
        id: 'balanced',
        label: t('稳健确认既定赛季目标，维持阵容与财政均衡', 'Confirm the existing objective and keep squad & finances balanced'),
        objectiveText: baseTarget,
        confidenceDelta: 4,
        budgetDelta: 0,
        feedbackText: t('董事会认为这一目标务实合理，教练组获得稳固支持（董事会信心 +4%）。', 'The board view this as a realistic target and have given solid support (+4% confidence).')
      },
      {
        id: 'youth_project',
        label: t('主打青训提拔与长期建队，请求降低短期排位压力', 'Prioritise youth development and long-term building, request lower short-term pressure'),
        objectiveText: t(`确保${league?.name ?? '联赛'}中上游稳固并着力培养年轻球员`, `Secure a solid mid-table finish in the ${leagueEn} while focusing on young players`),
        confidenceDelta: 6,
        budgetDelta: -Math.round(extraBud * 0.4),
        feedbackText: t('董事会认同长远发展策略，容忍度提高（信心 +6%），部分预算转向青训储备。', 'The board support the long-term vision. Tolerance increased (+6%) with some budget shifted to youth.')
      }
    ];
    session = {
      id: key,
      phase,
      season: state.season,
      title: t(`🏛️ ${state.season}/${String(state.season + 1).slice(-2)} 季前董事会战略目标会议`, `🏛️ ${state.season}/${String(state.season + 1).slice(-2)} Pre-Season Board Meeting`),
      subtitle: t(`${club.name} 董事局要求主教练出席，正式核定本赛季核心考评目标`, `${clubFullEn} board require your presence to confirm this season's key objectives`),
      agendaItems: [
        t(`核定本赛季「${league?.name ?? '联赛'}」与杯赛战绩要求`, `Set ${leagueEn} and cup targets for the season`),
        t(`审议夏窗可用预算（${formatMoney(club.transferBudget)}）与薪资结构`, `Review summer budget (${formatMoney(club.transferBudget)}) and wage structure`),
        t('明确主教练首季/新季执教红线与长远青训规划', 'Define first-season red lines and long-term youth plan')
      ],
      objectiveTarget: baseTarget,
      achievementSummary: t(`当前球队声望 ${club.reputation}，董事会期望主教练稳步兑现纸面战力。`, `Club reputation is ${club.reputation}. The board expect you to deliver on paper strength.`),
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
        t(`半程战绩复盘：目前位列 ${league?.name ?? '联赛'} 第 ${currentRank ?? '-'} 名（胜率 ${winRate}%）`, `Mid-season review: currently #${currentRank ?? '-'} in the ${leagueEn} (${winRate}% win rate)`),
        t(`原定核心目标对照：「${club.boardObjective}」`, `Progress against original objective: "${club.boardObjective}"`),
        t('核定下半程冬窗补强方向与教练组支持度', 'Agree winter window plans and coaching support level')
      ],
      currentRank,
      objectiveTarget: club.boardObjective,
      achievementSummary: isStrong
        ? t('球队半程表现超出预期，董事会对现阶段竞争态势感到欣慰！', 'Strong first half. The board are pleased with the competitive position.')
        : t('球队半程排名距目标尚有差距，董事会希望了解教练组的冬窗调整方案。', 'Results are behind target. The board want to hear your winter plan.'),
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
            ? t(`董事会批准追加冬窗冲刺基金 +${formatMoney(boostAmt)}（信心 +5%）！`, `Winter boost of +${formatMoney(boostAmt)} approved (+5% confidence)!`)
            : t('董事会接受了您的整顿方案，要求下半程迅速止跌回稳（信心 +2%）。', 'The board have accepted your plan and expect a quick recovery (+2% confidence).')
        },
        {
          id: 'internal_tactics',
          label: t('依靠现有阵容内部挖潜与战术微调，不盲目高价买人', 'Extract more from the current squad with tactical tweaks instead of big spending'),
          confidenceDelta: isStrong ? 4 : 3,
          budgetDelta: 0,
          feedbackText: t('董事会赞赏教练组理性节流的态度（信心 +3%～4%），期望更衣室发挥最大潜能。', 'The board appreciate the prudent approach and expect maximum from the dressing room.')
        },
        {
          id: 'firm_defense',
          label: t('直言多线作战伤病潮影响轮换，强调需给予教练组耐心', 'Highlight fixture congestion and injuries; ask for patience'),
          confidenceDelta: isStrong ? 1 : -3,
          budgetDelta: 0,
          feedbackText: isStrong
            ? t('董事会认可客观赛程难度，保持现有耐心度。', 'The board acknowledge the fixture difficulty and maintain current patience.')
            : t('部分董事对强调客观理由感到不满，提醒战绩才是硬道理（信心 -3%）。', 'Some directors are unimpressed by external excuses. Results remain the priority (-3% confidence).')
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
        t(`最终排名总结：${league?.name ?? '联赛'} 第 ${currentRank ?? '-'} 名（${row?.points ?? 0} 分）`, `Final ranking: #${currentRank ?? '-'} in the ${leagueEn} (${row?.points ?? 0} pts)`),
        t(`对照既定目标「${club.boardObjective}」评定达标等级`, `Assess achievement against the objective "${club.boardObjective}"`),
        t('拍板主教练留任信心度与休赛期筹备方向', 'Decide manager confidence and off-season direction')
      ],
      currentRank,
      objectiveTarget: club.boardObjective,
      achievementSummary: isTopFinish
        ? t('本赛季圆满交卷！董事会对主帅带队跻身前列予以高度表彰。', 'Excellent season. The board highly commend the results.')
        : isMidFinish
          ? t('本赛季总体表现中规中矩，仍有局部提升空间。', 'Solid season overall with room for improvement in certain areas.')
          : t('本赛季最终成绩未达俱乐部心理预期，董事会要求深刻总结。', 'Final position is below expectations. A thorough review is required.'),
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
            ? t(`董事会授予优异年度评分！拨付休赛期储备金 +${formatMoney(nextPrepBoost)}，声望 +2！`, `Excellent season review. Extra off-season funds of +${formatMoney(nextPrepBoost)} approved, reputation +2!`)
            : t('董事会认真审阅了总结蓝图，期待下赛季休赛期实质重塑阵容。', 'The board have reviewed your plan and expect a real squad rebuild in the off-season.')
        },
        {
          id: 'humble_review',
          label: t('感谢幕后团队与球员支持，承诺新赛季从零出发再攀高峰', 'Thank the staff and players and promise to start fresh next season'),
          confidenceDelta: isTopFinish ? 5 : 4,
          budgetDelta: Math.round(nextPrepBoost * 0.5),
          feedbackText: t('谦逊务实的发言赢得管理层普遍好感（董事会信心 +4%～5%）。', 'Your measured response has been well received by the board (+4–5% confidence).')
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
      `${session.subtitle}。主要议程：${session.agendaItems.join('；')}。请点击立即出席董事会完成表态！`,
      `${session.subtitle}. Agenda: ${session.agendaItems.join('; ')}. Please attend immediately to respond.`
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
  club.boardConfidence = clamp(club.boardConfidence + opt.confidenceDelta, 10, 100);
  if (opt.budgetDelta && opt.budgetDelta !== 0) {
    club.transferBudget = Math.max(500_000, club.transferBudget + opt.budgetDelta);
    if (opt.budgetDelta > 0) club.balance += opt.budgetDelta;
  }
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
    title: t(`📝 会议纪要：${session.title} 已圆满结束`, `📝 Minutes: ${session.title} concluded`),
    subtitle: t(`主帅表态：「${opt.label}」`, `Manager response: "${opt.label}"`),
    senderName: t(`${club.shortName} 董事会秘书处`, `${displayClubName(club, true)} Board Secretariat`),
    senderRole: t('会议决议存档', 'Meeting Resolution'),
    body: t(
      `${opt.feedbackText} 当前最新目标：「${club.boardObjective}」，董事会信心度 ${club.boardConfidence}%。`,
      `${opt.feedbackText} Updated objective: "${club.boardObjective}". Board confidence: ${club.boardConfidence}%.`
    ),
    relatedClubIds: [club.id],
    category: 'board',
    read: false
  });
  return { ok: true, message: opt.feedbackText };
}

// =========================================================================
// Domestic Cup Interactive Draw System (All 7 Countries' Cups!)
// =========================================================================

export function createDomesticCupDraw(
  state: GameState,
  opts: {
    cupId: string;
    cupName: string;
    country: string;
    round: number;
    teams: string[];
    matchDate: string;
  }
): DomesticCupDrawState {
  state.domesticCupDraws ??= {};
  const roundName = t(
    CUP_ROUND_LABELS[opts.round] ?? `第${opts.round}轮`,
    getRoundNameEn(opts.round)
  );
  const raw = [...opts.teams].slice(0, opts.round === 1 ? 32 : opts.teams.length);
  const evenCount = raw.length - (raw.length % 2);
  const shuffled = raw.slice(0, evenCount).sort(() => Math.random() - 0.5);
  const draw: DomesticCupDrawState = {
    cupId: opts.cupId,
    cupName: opts.cupName,
    country: opts.country,
    round: opts.round,
    roundName,
    matchDate: opts.matchDate,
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
  const roundEn = getRoundNameEn(draw.round);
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
  if (!draw || draw.completed) {
    return { ok: false, message: t('当前杯赛无需抽签。', 'No draw needed.'), remaining: 0, completed: true };
  }
  if (!draw.stagedTeamId) {
    if (draw.remainingTeams.length < 2) {
      draw.completed = true;
      return { ok: false, message: t('抽签池不足', 'Not enough teams'), remaining: 0, completed: true };
    }
    const idx = Math.floor(Math.random() * draw.remainingTeams.length);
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
  const idx = Math.floor(Math.random() * draw.remainingTeams.length);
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
  if (!draw || draw.completed || draw.remainingTeams.length < 2) {
    return { ok: false, remaining: 0, completed: true };
  }
  if (draw.stagedTeamId) {
    const r = drawNextDomesticCupTeam(state, cupId);
    return { ok: r.ok, pairText: r.message, remaining: r.remaining, completed: r.completed };
  }
  const hIdx = Math.floor(Math.random() * draw.remainingTeams.length);
  const homeId = draw.remainingTeams.splice(hIdx, 1)[0];
  const aIdx = Math.floor(Math.random() * draw.remainingTeams.length);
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
  if (!draw || draw.completed) return;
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

export function maybeGetNextCupDrawDateLabel(season: number, round: number): string {
  return getCupDates(season)[round - 1] ?? `${season + 1}-05-15`;
}
