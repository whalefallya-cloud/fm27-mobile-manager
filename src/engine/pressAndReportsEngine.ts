import type {
  Fixture,
  GameState,
  GlobalTransferRecord,
  LiveMatchState,
  PressConferenceSession,
  PressQuestionItem
} from '../types/game';
import {
  addDays,
  calculateMarketValue,
  clamp,
  formatChineseDate,
  formatMoney,
  formatWage,
  positionLabel,
  randInt,
  uid
} from './utils';
import { sortStandings } from './scheduler';
import { getTransferWindowLabel } from './transferEngine';
import { areArchRivals, refreshAgentPitches } from './rivalryAndAgentEngine';

/**
 * Generates an authentic 5-question PRE-MATCH Press Conference strictly grounded in pre-kickoff context.
 */
export function createPreMatchPressConference(
  state: GameState,
  fixture: Fixture
): PressConferenceSession {
  const userClub = state.clubs[state.userClubId];
  const isHome = fixture.homeClubId === userClub.id;
  const oppClub = state.clubs[isHome ? fixture.awayClubId : fixture.homeClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === userClub.id && !p.isYouth);
  const injuredPlayer = squad.find((p) => p.injuryDays > 0);
  const topStar = [...squad].sort((a, b) => b.ca - a.ca)[0];

  const questions: PressQuestionItem[] = [
    {
      reporter: 'Alex Bell',
      outlet: 'BBC Sport',
      question: `主教练先生，本场对阵 ${oppClub.name}（${isHome ? '主场作战' : '客场挑战'}），您对本场强强对话的备战预期如何？`,
      choices: [
        {
          label: '“我们尊重对手，但全队早已做好全取三分的战术准备！”',
          effectText: '全队士气 +3 · 俱乐部影响力 +1',
          moraleDelta: 3,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 1
        },
        {
          label: '“这将是一场艰难的消耗战，保持防守阵型紧凑比一切都重要。”',
          effectText: '董事会信心 +2 · 士气 +1',
          moraleDelta: 1,
          confidenceDelta: 2,
          reputationDelta: 0
        },
        {
          label: '“以我们的阵容实力，只要正常踢出节奏胜利顺理成章。”',
          effectText: '声望 +1 · 士气 +1（媒体热议）',
          moraleDelta: 1,
          confidenceDelta: -1,
          reputationDelta: 1,
          influenceDelta: 2
        }
      ]
    },
    {
      reporter: '马特奥·莫雷托',
      outlet: 'Sky Sports',
      question: injuredPlayer
        ? `队内 ${injuredPlayer.name} 目前因伤缺阵（预计还需 ${injuredPlayer.injuryDays} 天），这会打乱您的首发部署吗？`
        : `目前全队伤病控制良好、大名单几乎全员齐整，这是否让您在排兵布阵上显得格外从容？`,
      choices: injuredPlayer
        ? [
            {
              label: `“${injuredPlayer.name} 的缺席确实是损失，但替补席上的年轻人已准备好挺身而出！”`,
              effectText: '全队士气 +3 · 青训/替补受鼓舞',
              moraleDelta: 3,
              confidenceDelta: 1,
              reputationDelta: 0
            },
            {
              label: '“医疗组和教练组正密切配合，我们具备足够的战术方案填补空缺。”',
              effectText: '董事会信心 +2 · 声望 +1',
              moraleDelta: 1,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
        : [
            {
              label: '“感谢队医与体能团队的辛勤付出，健康的阵容是我们冲刺的底气！”',
              effectText: '全队士气 +2 · 董事会信心 +1',
              moraleDelta: 2,
              confidenceDelta: 1,
              reputationDelta: 0
            },
            {
              label: '“竞争上岗会极其激烈，每位球员都必须在训练中拼尽全力。”',
              effectText: '董事会信心 +2 · 声望 +1',
              moraleDelta: 0,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
    },
    {
      reporter: '张远',
      outlet: '懂球帝驻欧前线',
      question: `外界非常关注 ${topStar?.name ?? '核心攻击手'} 本场的状态表现，您会围绕他设计怎样的赛前针对性战术？`,
      choices: [
        {
          label: `“${topStar?.name ?? '核心球员'} 拥有决定比赛的瞬间天赋，我们会为他拉开肋部空间。”`,
          effectText: '全队士气 +2 · 声望 +1',
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        },
        {
          label: '“足球是 11 个人的整体艺术，我更看重全队攻防一体、不依赖单一球星。”',
          effectText: '全队士气 +2 · 董事会信心 +1',
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: '卢卡·费拉里',
      outlet: '欧陆战术观察报',
      question: `谈谈对手主帅 ${oppClub.aiManager?.name ?? `${oppClub.shortName}教练`} 的体系吧，您认为本场破局的关键在于哪片区域？`,
      choices: [
        {
          label: '“中场争夺与由守转攻的 5 秒反抢将直接决定比赛走势。”',
          effectText: '战术声望 +1 · 董事会信心 +1',
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: '“赛前不方便透露具体针对方案，答案会在开哨后球场上揭晓。”',
          effectText: '媒体热度 +1 · 商业影响力 +1',
          moraleDelta: 1,
          confidenceDelta: 0,
          reputationDelta: 0,
          influenceDelta: 1
        }
      ]
    },
    {
      reporter: '克莱尔·杜波依斯',
      outlet: '队报 / L’Équipe',
      question: isHome
        ? `今晚主场${userClub.stadiumName}将座无虚席，开赛前有什么话想对看台上数万名支持者说？`
        : `客场远征 ${oppClub.stadiumName} 氛围向来狂热，球队将如何应对客场哨声与压力？`,
      choices: [
        {
          label: '“无论主客场，只要球迷始终站在我们身后，球队就会战斗到第 90 分钟最后一秒！”',
          effectText: '全队士气 +2 · 商业影响力 +2',
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 2
        },
        {
          label: '“球迷只需要尽情呐喊，把胜负重担交到我和场上小伙子肩上。”',
          effectText: '声望 +1 · 士气 +2',
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        }
      ]
    }
  ];

  return {
    id: uid('press_pre'),
    fixtureId: fixture.id,
    phase: 'pre_match',
    title: `赛前新闻发布会：${userClub.shortName} VS ${oppClub.shortName}`,
    subtitle: `${fixture.competitionName} · ${formatChineseDate(fixture.date)} · 5题直击`,
    questions,
    completed: false
  };
}

/**
 * Generates an authentic 5-question POST-MATCH Press Conference strictly grounded in what JUST happened.
 */
export function createPostMatchPressConference(
  state: GameState,
  fixture: Fixture,
  match: LiveMatchState
): PressConferenceSession {
  const userClub = state.clubs[state.userClubId];
  const isUserHome = fixture.homeClubId === userClub.id;
  const oppClub = state.clubs[isUserHome ? fixture.awayClubId : fixture.homeClubId];
  const userGoals = isUserHome ? match.homeScore : match.awayScore;
  const oppGoals = isUserHome ? match.awayScore : match.homeScore;
  const won = userGoals > oppGoals || match.penaltiesResult?.winnerId === userClub.id;
  const drew = userGoals === oppGoals && !match.penaltiesResult;

  const userMps = isUserHome ? match.homePlayers : match.awayPlayers;
  const mvp = [...userMps].sort((a, b) => b.rating - a.rating)[0];
  const redCardEvt = match.events.find((e) => e.type === 'red');
  const penEvt = match.events.find((e) => e.type === 'penalty_scored' || e.type === 'penalty_missed');

  const resultScoreText = `${match.homeScore}-${match.awayScore}`;

  const questions: PressQuestionItem[] = [
    {
      reporter: 'Alex Bell',
      outlet: 'BBC Sport',
      question: won
        ? `恭喜拿到 ${resultScoreText} 的胜利！赛后更衣室气氛如何，您觉得球队今天赢在哪里？`
        : drew
          ? `${resultScoreText} 握手言和，您对这 1 分的赛果感到满意，还是觉得本有机会全取三分？`
          : `面对 ${resultScoreText} 的失利结果，您认为球队今天暴露出的最核心短板是什么？`,
      choices: won
        ? [
            {
              label: '“功劳属于场上拼抢的每一位球员，从防线到锋线的整体性做得无可挑剔！”',
              effectText: '全队士气 +4 · 董事会信心 +2',
              moraleDelta: 4,
              confidenceDelta: 2,
              reputationDelta: 0
            },
            {
              label: '“胜利固然开心，但我们下半场还有几处机会处理可以更冷静，回去要复盘。”',
              effectText: '董事会信心 +2 · 主帅声望 +1',
              moraleDelta: 1,
              confidenceDelta: 2,
              reputationDelta: 1
            }
          ]
        : drew
          ? [
              {
                label: '“比赛强度很高，这一分是全队咬牙拼回来的，但我们确实配得上更多机会。”',
                effectText: '全队士气 +2 · 董事会信心 +1',
                moraleDelta: 2,
                confidenceDelta: 1,
                reputationDelta: 0
              },
              {
                label: '“错失了一些门前良机略显遗憾，不过防守纪律和客场韧性值得肯定。”',
                effectText: '董事会信心 +2 · 主帅声望 +1',
                moraleDelta: 1,
                confidenceDelta: 2,
                reputationDelta: 1
              }
            ]
          : [
              {
                label: '“所有战术安排的责任由我个人承担，球员们已经倾其所有，请把批评对着我来。”',
                effectText: '全队士气 +3 · 声望 +1 · 董事会 -1',
                moraleDelta: 3,
                confidenceDelta: -1,
                reputationDelta: 1
              },
              {
                label: '“这场比赛敲响了警钟，我们在门前终结与专注度上必须马上加练修正。”',
                effectText: '董事会信心 +2 · 士气 -1',
                moraleDelta: -1,
                confidenceDelta: 2,
                reputationDelta: 0
              }
            ]
    },
    {
      reporter: '马特奥·莫雷托',
      outlet: 'Sky Sports',
      question: `本场我方最佳球员 ${mvp?.name ?? '核心队员'} 打出了 ${mvp?.rating.toFixed(1) ?? '7.5'} 分的赛后高分，您如何评价他的发挥？`,
      choices: [
        {
          label: `“${mvp?.name ?? '他'} 今天就是世界级水准的体现，在关键时刻带动了全队！”`,
          effectText: '全队士气 +2 · 商业影响力 +1',
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 0,
          influenceDelta: 1
        },
        {
          label: '“个人的耀眼表现离不开身后队友的掩护与支持，我更看重集体的协同。”',
          effectText: '全队士气 +2 · 董事会信心 +1',
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: '大卫·奥恩斯坦',
      outlet: 'The Athletic',
      question: redCardEvt
        ? `场上出现的红牌判罚彻底改变了平衡，您对主裁判今天的尺度有何看法？`
        : penEvt
          ? `比赛中的点球判罚成为左右势头的关键瞬间，赛后如何看待裁判的判罚决定？`
          : `全场比赛两队预期进球对比 ${match.homeXG.toFixed(2)} : ${match.awayXG.toFixed(2)}，您如何解读这个数据体现出的比赛内容？`,
      choices: [
        {
          label: '“足球就是由细节和关键瞬间组成的，我们要学会适应任何突发局势并控制情绪。”',
          effectText: '声望 +1 · 董事会信心 +1',
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: '“有些环节确实值得赛后技术组回看复核，但我绝不找借口，只会向前看。”',
          effectText: '全队士气 +2 · 媒体公关稳健',
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 0
        }
      ]
    },
    {
      reporter: '张远',
      outlet: '懂球帝战地记者',
      question: `今天的临场换人和下半场调整，原本是出于怎样的场上局面考虑？`,
      choices: [
        {
          label: '“我们需要用新鲜体力维持边路冲刺与中场拦截强度，替补登场起到了应有效果。”',
          effectText: '全队士气 +1 · 声望 +1',
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 1
        },
        {
          label: '“对手的变阵速度很快，我们在场边也实时给出了针锋相对的对策。”',
          effectText: '董事会信心 +1 · 影响 +1',
          moraleDelta: 1,
          confidenceDelta: 1,
          reputationDelta: 0,
          influenceDelta: 1
        }
      ]
    },
    {
      reporter: '克莱尔·杜波依斯',
      outlet: '欧洲体育前线',
      question: `这场 ${fixture.competitionName} 对决结束后，接下来一周您的训练重点和轮换思路会是什么？`,
      choices: [
        {
          label: '“首要任务是体能康复恢复，同时有针对性地打磨射门效率与防守落位细节。”',
          effectText: '全队士气 +2 · 董事会信心 +1',
          moraleDelta: 2,
          confidenceDelta: 1,
          reputationDelta: 0
        },
        {
          label: '“我们会立刻把目光锁定在下一轮对手身上，保持饥饿感继续前进！”',
          effectText: '全队士气 +2 · 声望 +1',
          moraleDelta: 2,
          confidenceDelta: 0,
          reputationDelta: 1
        }
      ]
    }
  ];

  return {
    id: uid('press_post'),
    fixtureId: fixture.id,
    phase: 'post_match',
    title: `赛后新闻发布会：${userClub.shortName} ${resultScoreText} ${oppClub.shortName}`,
    subtitle: `${fixture.competitionName} · 赛后 5 题媒体直击`,
    questions,
    completed: false
  };
}

export function answerPressConferenceQuestion(
  state: GameState,
  sessionId: string,
  questionIdx: number,
  choiceIdx: number
): { ok: boolean; allDone: boolean; message: string } {
  const session = (state.pendingPressConferences ?? []).find((s) => s.id === sessionId);
  if (!session) return { ok: false, allDone: false, message: '发布会场次不存在。' };
  const q = session.questions[questionIdx];
  if (!q || q.answeredIndex !== undefined) {
    return { ok: false, allDone: false, message: '该问题已作答。' };
  }
  const choice = q.choices[choiceIdx];
  if (!choice) return { ok: false, allDone: false, message: '无效选项。' };

  q.answeredIndex = choiceIdx;
  const club = state.clubs[state.userClubId];
  const mediaBonus = (state.manager.attributes.mediaHandling ?? 10) >= 13 ? 1 : 0;

  club.boardConfidence = clamp(club.boardConfidence + choice.confidenceDelta, 10, 100);
  club.influence = clamp((club.influence ?? club.reputation) + (choice.influenceDelta ?? 0) + mediaBonus, 10, 100);
  state.manager.reputation = clamp(state.manager.reputation + choice.reputationDelta, 1, 99);
  for (const p of Object.values(state.players)) {
    if (p.clubId === club.id) {
      p.morale = clamp(p.morale + choice.moraleDelta, 15, 100);
    }
  }

  const allDone = session.questions.every((item) => item.answeredIndex !== undefined);
  if (allDone) {
    session.completed = true;
    state.pendingPressConferences = (state.pendingPressConferences ?? []).filter(
      (s) => s.id !== sessionId
    );
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: `媒体纪要：${session.title}`,
      subtitle: `${state.manager.name} 完成全部 5 轮媒体提问`,
      senderName: '跟队媒体联合报道',
      senderRole: session.phase === 'pre_match' ? '赛前发布厅实录' : '赛后新闻发布厅实录',
      body: `${state.manager.name} 在发布厅冷静应对了 5 家权威媒体的连续发问，展现出了成熟名帅的舆论掌控力。`,
      paragraphs: session.questions.map(
        (qq, i) => `Q${i + 1}[${qq.outlet}]：${qq.question} → 回应：${qq.choices[qq.answeredIndex!].label}`
      ),
      relatedClubIds: [club.id],
      relatedFixtureId: session.fixtureId,
      category: 'press',
      read: false
    });
  }

  return { ok: true, allDone, message: choice.effectText };
}

/**
 * Delegates an entire pending Pre-Match or Post-Match Press Conference to the Assistant Manager (Req #8).
 */
export function delegatePressConferenceToAssistant(
  state: GameState,
  sessionId: string
): { ok: boolean; message: string } {
  const session = (state.pendingPressConferences ?? []).find((s) => s.id === sessionId);
  if (!session) return { ok: false, message: '该新闻发布会已结束。' };

  const club = state.clubs[state.userClubId];
  const assistant = Object.values(state.staff).find(
    (s) => s.clubId === club.id && s.role === 'assistant'
  );
  const assistantName = assistant?.name ?? '首席助理教练';
  const qualityBias = assistant ? (assistant.attributes.motivating + assistant.attributes.coaching) / 2 : 11;

  let moraleNet = 0;
  let confNet = 0;
  let repNet = 0;
  const qaLog: string[] = [];

  for (let i = 0; i < session.questions.length; i++) {
    const q = session.questions[i];
    if (q.answeredIndex !== undefined) continue;
    // Assistant picks steady / constructive choice weighted by coaching quality
    const scored = q.choices.map((c, idx) => ({
      idx,
      score: c.moraleDelta * 1.2 + c.confidenceDelta * 1.3 + c.reputationDelta * 1.5
    }));
    scored.sort((a, b) => b.score - a.score);
    const chosenIdx = qualityBias >= 13 || scored.length === 1 ? scored[0].idx : scored[Math.min(1, scored.length - 1)].idx;
    q.answeredIndex = chosenIdx;
    const ch = q.choices[chosenIdx];
    moraleNet += ch.moraleDelta;
    confNet += ch.confidenceDelta;
    repNet += ch.reputationDelta;
    qaLog.push(`Q${i + 1}[${q.outlet}]：${q.question} → 助教回应：${ch.label}`);
  }

  club.boardConfidence = clamp(club.boardConfidence + Math.round(confNet * 0.7), 10, 100);
  state.manager.reputation = clamp(state.manager.reputation + Math.round(repNet * 0.6), 1, 99);
  for (const p of Object.values(state.players)) {
    if (p.clubId === club.id) {
      p.morale = clamp(p.morale + Math.round(moraleNet * 0.7), 15, 100);
    }
  }

  session.completed = true;
  state.pendingPressConferences = (state.pendingPressConferences ?? []).filter(
    (s) => s.id !== sessionId
  );

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `🎙️ 助教代为出席：${session.title}`,
    subtitle: `${assistantName} 替主教练完成 5 题媒体回应`,
    senderName: assistantName,
    senderRole: '助理教练发布会汇报',
    body: `按照您的委托，${assistantName} 今日代表俱乐部出席了本场${
      session.phase === 'pre_match' ? '赛前' : '赛后'
    }新闻发布会，总体基调稳健得体（全队士气 ${moraleNet >= 0 ? `+${Math.round(moraleNet * 0.7)}` : Math.round(moraleNet * 0.7)} · 董事会信心 ${confNet >= 0 ? `+${Math.round(confNet * 0.7)}` : Math.round(confNet * 0.7)}）。`,
    paragraphs: qaLog,
    relatedClubIds: [club.id],
    relatedFixtureId: session.fixtureId,
    category: 'press',
    read: false
  });

  return { ok: true, message: `已委托 ${assistantName} 代为完成本场新闻发布会！` };
}

/**
 * Generates Monthly Club Data Analytics + CA/PA Curve + Player Market Value Fluctuation Reports (1st of every month!)
 */
export function runMonthlyAnalyticsAndValuationUpdate(state: GameState): void {
  const [, month] = state.currentDate.split('-').map(Number);
  const seasonCode = `${String(state.season).slice(-2)}/${String(state.season + 1).slice(-2)}`;
  const monthTag = `${seasonCode}·${month}月`;
  // Bi-monthly valuation adjustment window (Req #7): Sep, Nov, Jan, Mar, May
  const isValuationCycle = month % 2 === 1 && month !== 7;

  const userRisers: { name: string; id: string; delta: number; val: number; note: string }[] = [];
  const userFallers: { name: string; id: string; delta: number; val: number; note: string }[] = [];

  if (isValuationCycle) {
    for (const p of Object.values(state.players)) {
      const prevVal = p.marketValue;
      const formulaVal = calculateMarketValue(
        p.ca,
        p.pa,
        p.age,
        p.seasonStats,
        p.position,
        Math.max(0, p.contractEndSeason - state.season)
      );
      // Smoothly evolve anchored real Transfermarkt market values instead of crashing to formula baseline
      const nextVal = Math.max(
        100_000,
        Math.round((prevVal * 0.75 + formulaVal * 0.25) / 50_000) * 50_000
      );
      const delta = nextVal - prevVal;
      p.valueDelta = delta;
      p.marketValue = nextVal;

      if (p.clubId === state.userClubId || Math.abs(delta) >= 500_000) {
        const last = p.valueHistory[p.valueHistory.length - 1];
        if (last && last.label.startsWith(seasonCode)) {
          if (p.valueHistory.length < 7 && Math.abs(delta) >= 400_000) {
            p.valueHistory.push({ label: monthTag, value: nextVal });
          } else {
            last.value = nextVal;
          }
        } else {
          p.valueHistory.push({ label: monthTag, value: nextVal });
        }
        if (p.valueHistory.length > 8) p.valueHistory.shift();
      }

      if (p.clubId === state.userClubId && !p.isYouth) {
        const avg = p.seasonStats.ratingCount > 0 ? (p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2) : '-';
        if (delta > 0) {
          userRisers.push({ name: p.name, id: p.id, delta, val: nextVal, note: `${p.age}岁 · 均分${avg}` });
        } else if (delta < 0) {
          userFallers.push({ name: p.name, id: p.id, delta, val: nextVal, note: `${p.age}岁 · 均分${avg}` });
        }
      }
    }

    userRisers.sort((a, b) => b.delta - a.delta);
    userFallers.sort((a, b) => a.delta - b.delta);
  }

  const userClub = state.clubs[state.userClubId];
  const league = state.leagues[userClub.leagueId];
  const tableRows = league ? sortStandings(Object.values(state.standings[league.id] ?? {})) : [];
  const rank = tableRows.findIndex((r) => r.clubId === userClub.id) + 1;
  const myRow = tableRows[rank - 1];

  const userSquad = Object.values(state.players).filter((p) => p.clubId === userClub.id);
  const firstTeam = userSquad.filter((p) => !p.isYouth && p.seasonStats.appearances >= 1);
  const bestForm = [...firstTeam]
    .filter((p) => p.seasonStats.ratingCount > 0)
    .sort((a, b) => b.seasonStats.ratingSum / b.seasonStats.ratingCount - a.seasonStats.ratingSum / a.seasonStats.ratingCount)
    .slice(0, 3);
  const lowForm = [...firstTeam]
    .filter((p) => p.seasonStats.ratingCount >= 2)
    .sort((a, b) => a.seasonStats.ratingSum / a.seasonStats.ratingCount - b.seasonStats.ratingSum / b.seasonStats.ratingCount)
    .slice(0, 2);
  const caGrowers = userSquad
    .filter((p) => (p.caDelta ?? 0) > 0)
    .sort((a, b) => (b.caDelta ?? 0) - (a.caDelta ?? 0))
    .slice(0, 4);

  const xgPerMatch =
    myRow && myRow.played > 0
      ? ((myRow.shotsOnTarget ?? myRow.goalsFor * 2.5) / myRow.played).toFixed(1)
      : '-';

  // Monthly Report #1: Team Performance + CA/PA Analytics Report
  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `📊 ${month}月俱乐部数据分析与战术成长月报`,
    subtitle: `${userClub.name} · 联赛第${rank || '-'}名 · 战术熟练度 ${Math.round(userClub.tacticalFamiliarity)}%`,
    senderName: `${userClub.shortName} 数据分析实验室`,
    senderRole: '首席分析师简报',
    body: `本月综合数据出炉：${userClub.name} 目前在 ${league?.name ?? '联赛'} 排名第 ${
      rank || '-'
    } 位${myRow ? `（${myRow.won}胜${myRow.drawn}平${myRow.lost}负，进${myRow.goalsFor}失${myRow.goalsAgainst}）` : ''}，场均射正 ${xgPerMatch} 次。`,
    paragraphs: [
      bestForm.length > 0
        ? `【队内高光榜】表现最佳球员：${bestForm
            .map(
              (p) =>
                `${p.name}(均分 ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)}, ${p.seasonStats.goals}球${p.seasonStats.assists}助)`
            )
            .join('、')}。`
        : `【队内高光榜】赛事刚起步，样本持续积累中。`,
      lowForm.length > 0
        ? `【低迷预警】近期评分偏低需关注：${lowForm
            .map(
              (p) =>
                `${p.name}(均分 ${(p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2)})`
            )
            .join('、')}，建议针对性调整位置或训练负荷。`
        : `【状态监控】全队出战球员整体表现较为稳定。`,
      caGrowers.length > 0
        ? `【CA/PA 成长曲线】近期训练及实战收获提升的新星：${caGrowers
            .map((p) => `${p.name}(CA ${p.ca} ▲+${p.caDelta})`)
            .join('、')}。`
        : `【CA/PA 成长曲线】年轻球员持续打磨中，实战出场时间与导师传帮带将加速成长。`,
      `【教练组建议】当前战术熟练度 ${Math.round(userClub.tacticalFamiliarity)}%，商业影响力 ${
        userClub.influence ?? userClub.reputation
      }。${userClub.tacticalFamiliarity < 70 ? '建议多安排战术演练以减少场上失误。' : '阵型配合日渐纯熟，可酌情针对强敌微调心态！'}`
    ],
    relatedClubIds: [userClub.id],
    relatedPlayerIds: bestForm.map((p) => p.id),
    category: 'analytics',
    importance: 'normal',
    read: false
  });

  // Bi-Monthly Report #2: Squad Valuation Risers & Fallers (Every 2 Months ONLY - Req #7!)
  if (isValuationCycle) {
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: `💹 ${month}月双月队内球员身价评估更新`,
      subtitle: `两个月定期重估 · 升值 ${userRisers.length} 人 · 贬值 ${userFallers.length} 人`,
      senderName: '转会市场估值中心',
      senderRole: 'Transfermarkt 双月评估',
      body: `历经近两个月的赛事出场与表现考核，${userClub.shortName} 最新一期全队球员市场身价完成官方重估！`,
      paragraphs: [
        `【📈 身价上涨榜单】${
          userRisers.length > 0
            ? userRisers
                .slice(0, 4)
                .map((r) => `${r.name} +${formatMoney(r.delta)} → ${formatMoney(r.val)}（${r.note}）`)
                .join('；')
            : '本周期暂无明显涨幅球员。'
        }`,
        `【📉 身价回落榜单】${
          userFallers.length > 0
            ? userFallers
                .slice(0, 4)
                .map((f) => `${f.name} -${formatMoney(Math.abs(f.delta))} → ${formatMoney(f.val)}（${f.note}）`)
                .join('；')
            : '本周期无人身价大幅下跌。'
        }`
      ],
      relatedClubIds: [userClub.id],
      relatedPlayerIds: [...userRisers.slice(0, 2).map((x) => x.id), ...userFallers.slice(0, 2).map((x) => x.id)],
      category: 'analytics',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'squad',
      actionLabel: '查看全队最新身价'
    });
  }
}

/**
 * Generates ambient headlines & followed-club/player stories during the week (Req #20, #25, #29).
 */
export function generateFollowedAndAmbientNews(state: GameState): void {
  // 1. Followed Clubs updates
  for (const cid of (state.followedClubIds ?? []).slice(0, 3)) {
    const club = state.clubs[cid];
    if (!club || cid === state.userClubId) continue;
    const recent = state.fixtures
      .filter((f) => f.played && (f.homeClubId === cid || f.awayClubId === cid))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (recent && Math.random() < 0.45) {
      const oppId = recent.homeClubId === cid ? recent.awayClubId : recent.homeClubId;
      const opp = state.clubs[oppId];
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `★ 关注动态：${club.shortName} ${recent.homeGoals}-${recent.awayGoals} ${opp?.shortName ?? ''}`,
        subtitle: `主帅 ${club.aiManager?.name ?? '教练组'} · 帅位稳固度 ${club.aiManager?.jobSecurity ?? 75}%`,
        senderName: '关注动态雷达',
        senderRole: '特别追踪报道',
        body: `您关注的 ${club.name} 在最近一场 ${recent.competitionName} 中以 ${recent.homeGoals}:${recent.awayGoals} 完赛。目前主教练 ${club.aiManager?.name ?? '-'} 执教稳固度为 ${club.aiManager?.jobSecurity ?? 75}%。`,
        relatedClubIds: [cid, oppId],
        relatedFixtureId: recent.id,
        category: 'match',
        read: false
      });
    }
  }

  // 2. Followed Players updates
  for (const pid of (state.followedPlayerIds ?? []).slice(0, 3)) {
    const p = state.players[pid];
    if (!p || !p.clubId) continue;
    if (Math.random() < 0.4) {
      const c = state.clubs[p.clubId];
      const avg = p.seasonStats.ratingCount > 0 ? (p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2) : '-';
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `★ 关注球员近况：${p.name}（${c?.shortName ?? ''}）`,
        subtitle: `本季 ${p.seasonStats.appearances}场 ${p.seasonStats.goals}球${p.seasonStats.assists}助 · 均分 ${avg}`,
        senderName: '球探追踪组',
        senderRole: '重点目标档案',
        body: `您重点关注的 ${p.name} 目前市场估值 ${formatMoney(p.marketValue)}，本赛季已出场 ${p.seasonStats.appearances} 次（${p.seasonStats.goals} 球 ${p.seasonStats.assists} 助攻），状态箭头处于 ${p.conditionArrow ?? 3}/5 水平。`,
        relatedClubIds: p.clubId ? [p.clubId] : undefined,
        relatedPlayerIds: [p.id],
        category: 'transfer',
        read: false
      });
    }
  }

  // 3. European Footy Gossip / Golden Boot / Wonderkid Headlines (~25% weekly)
  if (Math.random() < 0.35) {
    const scorers = Object.values(state.players)
      .filter((p) => p.clubId && !p.isYouth && p.seasonStats.goals > 0)
      .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals);
    const leader = scorers[0];
    if (leader && leader.clubId) {
      const lc = state.clubs[leader.clubId];
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `欧洲射手风云：${leader.name} 领跑五大联赛火力榜`,
        subtitle: `${lc?.name ?? ''} 锋霸轰入 ${leader.seasonStats.goals} 球`,
        senderName: '欧洲体育新闻社',
        senderRole: '数据专栏',
        body: `凭借近期连续破门，效力于 ${lc?.name ?? ''} 的 ${leader.name} 已在各项正式赛事斩获 ${leader.seasonStats.goals} 球 ${leader.seasonStats.assists} 助攻，成为欧洲金靴奖与金球奖早期热门竞争者！`,
        relatedClubIds: [leader.clubId],
        relatedPlayerIds: [leader.id],
        category: 'analytics',
        read: false
      });
    }
  } else if (Math.random() < 0.3) {
    const youthGems = Object.values(state.players).filter((p) => p.age <= 19 && p.pa >= 168 && p.clubId);
    if (youthGems.length > 0) {
      const gem = youthGems[randInt(0, youthGems.length - 1)];
      const gc = gem.clubId ? state.clubs[gem.clubId] : null;
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `球探专栏：${gc?.shortName ?? '欧洲'} ${gem.age}岁新星 ${gem.name} 引多队垂涎`,
        subtitle: `欧洲未来之星观察 · 估值 ${formatMoney(gem.marketValue)}`,
        senderName: '《442》球探观察网',
        senderRole: '星探专栏作家',
        body: `年仅 ${gem.age} 岁的 ${gem.name} 在梯队及轮换舞台展现了超出同龄人的成熟决策能力，多家欧洲俱乐部球探已在看台现身考察其动态。`,
        relatedClubIds: gc ? [gc.id] : undefined,
        relatedPlayerIds: [gem.id],
        category: 'youth',
        read: false
      });
    }
  }
}

/**
 * Generates authentic FM27 PC-style daily inbox dispatches:
 * pre-match opponent dossiers (T-2 days), contract expiry warnings, transfer rumours,
 * agent pitches, training progress highlights, and milestone records.
 */
export function hasRecentNewsWithKey(
  state: GameState,
  titleSnippet: string,
  withinDays = 7
): boolean {
  const curMs = Date.parse(`${state.currentDate}T00:00:00Z`);
  return state.news.some((n) => {
    if (!n.title.includes(titleSnippet)) return false;
    const nMs = Date.parse(`${n.date}T00:00:00Z`);
    if (!Number.isFinite(curMs) || !Number.isFinite(nMs)) return true;
    return Math.abs(curMs - nMs) <= withinDays * 86_400_000;
  });
}

export function generateDailyFMInboxNews(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const userPlayers = Object.values(state.players).filter((p) => p.clubId === userClub.id);
  const [, month, day] = state.currentDate.split('-').map(Number);

  // 0. Locker room player voice / comeback pulse (deduped over 7 days!)
  const lowMoralePlayer = userPlayers.find(
    (p) => !p.isYouth && p.injuryDays === 0 && p.morale < 66 && p.ca >= 130
  );
  if (lowMoralePlayer && Math.random() < 0.14 && !hasRecentNewsWithKey(state, `更衣室心声：${lowMoralePlayer.name}`, 7)) {
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: `更衣室心声：${lowMoralePlayer.name} 期待获得更多上场机会`,
      subtitle: '球员私下沟通 · 士气偏低',
      senderName: lowMoralePlayer.name,
      senderRole: `${positionLabel(lowMoralePlayer.position)} · 一线队成员`,
      body: `教练，我觉得自己最近训练状态保持得不错，希望能在接下来的赛程里争取到更多出场时间，帮球队一起冲击赛季目标！`,
      quote: `“我愿意竞争首发位置，只需要一个证明自己的舞台。”`,
      paragraphs: [
        `【球迷社媒反应】@北看台老铁：“他确实有实力，轮换给他半场试试看。” ｜ @理性战术党：“最近中前场踢得很稳，还是看训练状态说话。” ｜ @俱乐部跟队：“更衣室目前整体团结，主帅安抚好就行。”`
      ],
      relatedPlayerIds: [lowMoralePlayer.id],
      relatedClubIds: [userClub.id],
      category: 'manager',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'squad',
      actionLabel: '前往一线队查看球员状态'
    });
  }

  // 1. Pre-match Opposition Scout Dossier (exactly 2 days before user match)
  const dossierTargetDate = addDays(state.currentDate, 2);
  const upcomingMatch = state.fixtures.find(
    (f) =>
      f.date === dossierTargetDate &&
      !f.played &&
      (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );
  if (upcomingMatch) {
    const oppId =
      upcomingMatch.homeClubId === userClub.id
        ? upcomingMatch.awayClubId
        : upcomingMatch.homeClubId;
    const opp = state.clubs[oppId];
    if (opp) {
      const oppPlayers = Object.values(state.players)
        .filter((p) => p.clubId === opp.id && !p.isYouth)
        .sort((a, b) => b.ca - a.ca);
      const stars = oppPlayers.slice(0, 2);
      const isHome = upcomingMatch.homeClubId === userClub.id;
      const oppLeague = state.leagues[opp.leagueId];
      const oppSorted = oppLeague
        ? sortStandings(Object.values(state.standings[oppLeague.id] ?? {}))
        : [];
      const oppRank = oppSorted.findIndex((r) => r.clubId === opp.id) + 1;

      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `赛前球探报告：深度拆解下轮对手 ${opp.shortName}`,
        subtitle: `${upcomingMatch.competitionName} · 两天后${isHome ? '主场迎战' : '客场挑战'}`,
        senderName: `${userClub.shortName} 对手分析组`,
        senderRole: '首席战术分析师',
        body: `距对阵 ${opp.name}（目前排名${oppRank > 0 ? `第 ${oppRank}` : '联赛中游'}）还有 48 小时，分析部门已整理完对方近期录像与站位数据供您制定战术：`,
        paragraphs: [
          `【常见阵型与风格】${opp.name} 惯用 ${opp.tactics.formation} 阵型，比赛中倾向于「${opp.tactics.mentality}」基调与「${opp.tactics.pressing}」压迫强度。`,
          `【重点盯防球员】${stars
            .map((s) => `${s.name}（CA ${s.ca} · ${positionLabel(s.position)} · 本季 ${s.seasonStats.goals}球${s.seasonStats.assists}助）`)
            .join('；')}。建议在战术板加强重点区域包夹与肋部保护。`
        ],
        richFacts: [
          { label: '对手惯用阵型', value: opp.tactics.formation, tone: 'sky' },
          { label: '联赛实时排名', value: oppRank > 0 ? `第 ${oppRank} 名` : '中游集团', tone: 'amber' },
          { label: '比赛场地', value: isHome ? userClub.stadiumName : opp.stadiumName, tone: 'emerald' },
          { label: '战术心态', value: `${opp.tactics.mentality} / ${opp.tactics.pressing}`, tone: 'rose' }
        ],
        relatedClubIds: [opp.id],
        relatedPlayerIds: stars.map((s) => s.id),
        category: 'scouting',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'board',
        actionLabel: '前往战术板针对布阵'
      });
    }
  }

  // 2. Contract Expiry Alert (once per half-season on 15th of Sep / Jan / Apr — no nagging repeats!)
  if (day === 15 && (month === 9 || month === 1 || month === 4)) {
    const halfPhase = month >= 7 ? 'H1' : 'H2';
    const notifiedMap = (state.notifiedExpiringContractKeys ??= {});
    const expiring = userPlayers
      .filter(
        (p) =>
          !p.isYouth &&
          p.contractEndSeason <= state.season &&
          !notifiedMap[`expAlert_${p.id}_${state.season}_${halfPhase}`]
      )
      .sort((a, b) => b.ca - a.ca);
    if (expiring.length > 0) {
      expiring.forEach((p) => {
        notifiedMap[`expAlert_${p.id}_${state.season}_${halfPhase}`] = true;
      });
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `⏳ 合同到期预警：${expiring[0].name} 等 ${expiring.length} 名一线队合同进入最后一年`,
        subtitle: `半程专项续约排查 · 防范自由转会流失`,
        senderName: `${userClub.shortName} 足球总监办公室`,
        senderRole: '法务与合约主管',
        body: `目前队内共有 ${expiring.length} 名一线队成员合同将于本赛季结束时到期，其中核心资产包括 ${expiring
          .slice(0, 3)
          .map((p) => `${p.name}(身价 ${formatMoney(p.marketValue)})`)
          .join('、')}。建议尽早评估续约或挂牌出售方案。`,
        paragraphs: [
          `根据博斯曼法案规则，合同年最后 6 个月未续约的球员将有权与其他海外俱乐部直接商签预备合同。请主教练结合阵容规划一次性统筹处理。`
        ],
        richFacts: [
          { label: '待处理人数', value: `${expiring.length} 名球员`, tone: 'amber' },
          { label: '最高身价资产', value: `${expiring[0].name} (${formatMoney(expiring[0].marketValue)})`, tone: 'rose' },
          { label: '当前周薪', value: `${formatWage(expiring[0].wage)}`, tone: 'sky' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: expiring.slice(0, 4).map((p) => p.id),
        category: 'contract',
        importance: expiring[0].ca >= 150 ? 'breaking' : 'normal',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: '查看一线队合约状态'
      });
    }
  }

  // 3. Global Multi-League AI Transfer Activity (Req #2: all 14 leagues make real AI transfers!)
  if (state.transferWindowOpen) {
    simulateGlobalAIMarketActivity(state);
  }

  // 4. FM Transfer Rumours & Agent Pitches across ALL 14 leagues (Req #1: never stuck on one club!)
  const rumourChance = state.transferWindowOpen ? 0.36 : 0.16;
  if (Math.random() < rumourChance) {
    const elitePool = Object.values(state.players).filter(
      (p) => p.clubId && p.clubId !== userClub.id && !p.isYouth && p.ca >= 132 && p.age <= 30
    );
    const allClubs = Object.values(state.clubs).filter((c) => c.id !== userClub.id);
    if (elitePool.length > 0 && allClubs.length >= 2) {
      const target = elitePool[randInt(0, elitePool.length - 1)];
      const curClub = target.clubId ? state.clubs[target.clubId] : null;
      // Pick diverse suitor: strong reputation proportional to target CA across ANY league (never arch-rivals!)
      const minSuitorRep = target.ca >= 165 ? 81 : target.ca >= 145 ? 73 : 62;
      const suitorCandidates = allClubs.filter(
        (c) =>
          c.id !== target.clubId &&
          c.reputation >= minSuitorRep &&
          !areArchRivals(state.clubs, c.id, target.clubId)
      );
      const suitorPool =
        suitorCandidates.length > 0
          ? suitorCandidates
          : allClubs.filter((c) => c.id !== target.clubId && !areArchRivals(state.clubs, c.id, target.clubId));
      const suitor = suitorPool.length > 0 ? suitorPool[randInt(0, suitorPool.length - 1)] : undefined;

      if (
        state.transferWindowOpen &&
        !areArchRivals(state.clubs, userClub.id, target.clubId) &&
        Math.random() < 0.35
      ) {
        if ((state.agentPitches ?? []).length < 4 || Math.random() < 0.25) {
          refreshAgentPitches(state);
        }
        const askEst = Math.round((target.marketValue * 1.1) / 50_000) * 50_000;
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `💼 经纪人推荐：${target.name}（${curClub?.shortName ?? ''}）愿考虑加盟我队`,
          subtitle: `转会中介主动接洽 · 参考要价 ${formatMoney(askEst)}`,
          senderName: '知名体育经纪团队',
          senderRole: '国际经纪人来信',
          body: `主教练您好，我方代理的 ${target.age} 岁 ${positionLabel(target.position)} ${target.name}（周薪 ${formatWage(target.wage)}）目前正在评估新的职业规划。若 ${userClub.shortName} 开出约 ${formatMoney(askEst)} 左右诚意方案，球员对登陆${userClub.stadiumName}持积极态度。`,
          relatedClubIds: curClub ? [curClub.id] : undefined,
          relatedPlayerIds: [target.id],
          category: 'transfer',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'agent',
          actionLabel: '前往经纪人推销栏查看'
        });
      } else if (suitor) {
        const suitorLeague = state.leagues[suitor.leagueId]?.name ?? suitor.country;
        const curLeague = curClub ? (state.leagues[curClub.leagueId]?.name ?? curClub.country) : '欧洲联赛';
        const crossLeagueNote =
          curClub && suitor.leagueId === curClub.leagueId
            ? `${suitorLeague}内部重磅挖角传闻`
            : `跨联赛转会追踪（${curLeague} → ${suitorLeague}）`;
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `📰 欧洲足坛流言：${suitor.name} 正在密切关注 ${curClub?.shortName ?? ''} 的 ${target.name}`,
          subtitle: `${crossLeagueNote} · 估值 ${formatMoney(target.marketValue)}`,
          senderName: '《转会市场前线》',
          senderRole: '流言追踪栏',
          body: `据《The Athletic》与欧洲多国体育媒体交叉报道，来自${suitorLeague}的 ${suitor.name} 球探主管近期多次现场考察了 ${curClub?.name ?? ''} 阵中的 ${target.name}（${target.age}岁 ${positionLabel(target.position)}），双方团队已展开初步试探接触。`,
          relatedClubIds: curClub ? [suitor.id, curClub.id] : [suitor.id],
          relatedPlayerIds: [target.id],
          category: 'rumour',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'chronicle',
          actionLabel: '查看转会专栏动态'
        });
      }
    }
  }

  // 4. Training Standout & Form Surge Update (~18% daily, rotate among top 5 so it's not always the same player)
  if (Math.random() < 0.18) {
    const topTrainers = userPlayers
      .filter((p) => !p.isYouth && p.injuryDays === 0)
      .sort((a, b) => (b.conditionArrow ?? 3) * 10 + b.morale - ((a.conditionArrow ?? 3) * 10 + a.morale))
      .slice(0, 5);
    const standout =
      topTrainers.length > 0 ? topTrainers[randInt(0, topTrainers.length - 1)] : undefined;
    if (standout) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `🏋️ 训练场观察：${standout.name} 近期训练状态尤为抢眼`,
        subtitle: `教练组训练评估 · 体能 ${standout.fitness}% · 士气 ${standout.morale}`,
        senderName: `${userClub.shortName} 教练组`,
        senderRole: '首席助教日报',
        body: `${standout.name} 本周在分组对抗与战术跑位练习中展现出极佳专注度${standout.trainingTargetRole ? `，目前正在专攻新位置「${standout.trainingTargetRole}」(${Math.round(standout.positionTrainingProgress ?? 0)}%)` : ''}，教练组建议下场比赛给予充足表现时间。`,
        richFacts: [
          { label: '当前体能', value: `${standout.fitness}%`, tone: 'emerald' },
          { label: '竞技士气', value: `${standout.morale}/100`, tone: 'sky' },
          { label: '赛前状态箭头', value: `${standout.conditionArrow ?? 3} / 5`, tone: 'amber' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [standout.id],
        category: 'training',
        read: false
      });
    }
  }

  // 4b. Rich FM Daily Storylines: Dressing room morale, Medical rehab progress, Title/Rank trend, Club pulse
  const storyRoll = Math.random();
  if (storyRoll < 0.12) {
    const captain = state.players[userClub.tactics.captainId ?? ''] ?? userPlayers.find((p) => !p.isYouth);
    const unhappySub = userPlayers.find(
      (p) => !p.isYouth && !userClub.tactics.lineup.includes(p.id) && p.morale < 62 && p.ca >= 120
    );
    if (unhappySub) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `🗣️ 更衣室动向：${unhappySub.name} 渴望获得更多首发登场机会`,
        subtitle: `更衣室沟通提醒 · 当前士气 ${unhappySub.morale}`,
        senderName: captain?.name ?? `${userClub.shortName} 助教团队`,
        senderRole: '更衣室情绪联络官',
        body: `近几轮担任替补的 ${unhappySub.name} 在训练后私下向教练组表达了渴望出战的诉求。若连续轮空，球员士气恐进一步滑落。`,
        paragraphs: [
          `主教练可在球员详情页点击「更衣室私聊」进行沟通安抚，或在未来杯赛/联赛适时轮换首发予以回应。`
        ],
        richFacts: [
          { label: '球员士气', value: `${unhappySub.morale}/100`, tone: 'rose' },
          { label: '本季出场', value: `${unhappySub.seasonStats.appearances} 场`, tone: 'amber' },
          { label: '队内定位', value: unhappySub.squadStatus, tone: 'sky' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [unhappySub.id],
        category: 'manager',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'squad',
        actionLabel: '前往更衣室阵容协调'
      });
    } else if (captain && userClub.tacticalFamiliarity >= 65) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `🤝 更衣室凝聚力报告：${captain.name} 领衔全队氛围昂扬`,
        subtitle: `战术熟练度 ${Math.round(userClub.tacticalFamiliarity)}% · 团队和谐度良好`,
        senderName: `${userClub.shortName} 首席助教`,
        senderRole: '一线队更衣室观察',
        body: `队长 ${captain.name} 在队内日常训练中起到了极佳的表率作用，核心主力与年轻梯队球员之间关系融洽，全队战术磨合已步入正轨。`,
        richFacts: [
          { label: '战术熟练度', value: `${Math.round(userClub.tacticalFamiliarity)}%`, tone: 'emerald' },
          { label: '团队凝聚力', value: `${Math.round(userClub.teamCohesion ?? 72)}%`, tone: 'sky' },
          { label: '董事会信心', value: `${userClub.boardConfidence}%`, tone: 'amber' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [captain.id],
        category: 'manager',
        read: false
      });
    }
  } else if (storyRoll < 0.21) {
    const recovering = userPlayers.find((p) => p.injuryDays > 0 && p.injuryDays <= 4);
    if (recovering) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `🏥 医疗室康复利好：${recovering.name} 进入恢复冲刺阶段`,
        subtitle: `${recovering.injuryType ?? '恢复训练'} · 预计剩余 ${recovering.injuryDays} 天`,
        senderName: `${userClub.shortName} 首席队医`,
        senderRole: '俱乐部医疗中心',
        body: `${recovering.name} 今日已获准参加恢复性跑动与有球适应训练，只要未来 ${recovering.injuryDays} 天无反复反应，即可重新进入大名单备战。`,
        richFacts: [
          { label: '伤情诊断', value: recovering.injuryType ?? '恢复中', tone: 'amber' },
          { label: '预计复出', value: `${recovering.injuryDays} 天后`, tone: 'emerald' },
          { label: '训练与康复设施', value: `Lv.${userClub.facilities.trainingLevel}`, tone: 'sky' }
        ],
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [recovering.id],
        category: 'injury',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'medical',
        actionLabel: '查看医疗中心详情'
      });
    }
  } else if (day % 8 === 0) {
    const lg = state.leagues[userClub.leagueId];
    const sorted = lg ? sortStandings(Object.values(state.standings[lg.id] ?? {})) : [];
    const idx = sorted.findIndex((r) => r.clubId === userClub.id);
    if (lg && idx >= 0 && sorted[idx].played >= 3) {
      const rank = idx + 1;
      const leaderPts = sorted[0]?.points ?? 0;
      const myPts = sorted[idx].points;
      const gap = leaderPts - myPts;
      const fourthPts = sorted[Math.min(3, sorted.length - 1)]?.points ?? myPts;
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `📊 联赛风向标：${userClub.shortName} 暂列第 ${rank} 名（${myPts}分）`,
        subtitle: `${lg.name} 积分走势简报 · 距榜首 ${gap === 0 ? '领跑中' : `${gap} 分`}`,
        senderName: `${lg.name} 专栏编辑部`,
        senderRole: '积分与数据深评',
        body: `${lg.name} 战罢 ${sorted[idx].played} 轮，${userClub.name} 取得 ${sorted[idx].won}胜${sorted[idx].drawn}平${sorted[idx].lost}负（净胜球 ${sorted[idx].goalsFor - sorted[idx].goalsAgainst}）。${
          rank <= 4 ? '目前占据欧战/冲超有利卡位，需稳住主客场拿分效率！' : `距离欧冠/前四门槛相差 ${Math.max(0, fourthPts - myPts)} 分，后续直接对话尤为关键。`
        }`,
        richFacts: [
          { label: '当前排名', value: `第 ${rank} 名`, tone: rank <= 4 ? 'emerald' : 'amber' },
          { label: '联赛积分', value: `${myPts} 分`, tone: 'sky' },
          { label: '距榜首分差', value: gap === 0 ? '积分榜领跑' : `-${gap} 分`, tone: gap <= 4 ? 'emerald' : 'rose' }
        ],
        relatedClubIds: sorted[0] ? [userClub.id, sorted[0].clubId] : [userClub.id],
        category: 'analytics',
        read: false,
        actionTab: 'competitions',
        actionSubTab: 'league',
        actionLabel: '查看完整联赛积分榜'
      });
    }
  }

  // 5. Milestone / Record Check
  if (day % 10 === 0) {
    const milestonePlayer = userPlayers.find((p) => {
      const apps = p.careerTotals?.appearances ?? 0;
      return apps > 0 && (apps === 50 || apps === 100 || apps === 200);
    });
    if (
      milestonePlayer &&
      milestonePlayer.careerTotals &&
      !hasRecentNewsWithKey(
        state,
        `${milestonePlayer.name} 迎来职业生涯第 ${milestonePlayer.careerTotals.appearances} 场`,
        365
      )
    ) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `🎖️ 俱乐部里程碑之夜：${milestonePlayer.name} 迎来职业生涯第 ${milestonePlayer.careerTotals.appearances} 场`,
        subtitle: `累计 ${milestonePlayer.careerTotals.goals} 球 · ${milestonePlayer.careerTotals.assists} 助攻`,
        senderName: `${userClub.shortName} 官方统计室`,
        senderRole: '俱乐部档案官',
        body: `恭喜 ${milestonePlayer.name} 达成职业生涯重要出场里程碑！球迷协会赛前将为其制作纪念横幅，这也将进一步稳固更衣室凝聚力。`,
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [milestonePlayer.id],
        category: 'record',
        read: false
      });
    }
  }

  if (state.news.length > 220) {
    state.news = state.news.slice(0, 220);
  }
}

/**
 * Simulates real AI-to-AI transfers across ALL 14 European leagues during open windows (Req #2).
 * Updates club rosters, finances, club transferLogs, globalTransfers chronicle, and publishes headlines!
 */
export function simulateGlobalAIMarketActivity(state: GameState): void {
  if (!state.transferWindowOpen) return;
  const userClub = state.clubs[state.userClubId];
  const aiClubs = Object.values(state.clubs).filter((c) => c.id !== userClub.id && c.transferBudget >= 2_500_000);
  if (aiClubs.length < 4) return;

  // Run 1-2 AI market moves ~55% of open-window days across varied leagues
  if (Math.random() > 0.58) return;
  state.globalTransfers ??= [];
  const dealsToTry = Math.random() < 0.35 ? 2 : 1;
  const winLabel = getTransferWindowLabel(state.currentDate, state.season);

  const pendingDealIds = new Set(
    (state.pendingTransfers ?? [])
      .filter((d) => d.stage !== 'completed' && d.stage !== 'collapsed')
      .map((d) => d.playerId)
  );
  const movedThisWindowIds = new Set<string>();
  const seasonMoveCounts = new Map<string, Set<string>>();
  for (const t of state.globalTransfers ?? []) {
    if (t.season === state.season) {
      if (t.windowLabel === winLabel && t.kind !== 'free') movedThisWindowIds.add(t.playerId);
      if (t.kind === 'transfer') {
        let s = seasonMoveCounts.get(t.playerId);
        if (!s) {
          s = new Set();
          seasonMoveCounts.set(t.playerId, s);
        }
        s.add(`${t.fromClubId}->${t.toClubId}`);
      }
    }
  }
  for (const club of Object.values(state.clubs)) {
    for (const r of club.transferLog ?? []) {
      if (r.season === state.season && r.windowLabel === winLabel && (r.kind === 'in' || r.kind === 'out') && r.playerId) {
        movedThisWindowIds.add(r.playerId);
      }
    }
  }
  const candidates = Object.values(state.players).filter(
    (p) =>
      p.clubId &&
      p.clubId !== userClub.id &&
      !p.isYouth &&
      !p.loanFromClubId &&
      p.age <= 31 &&
      p.ca >= 115 &&
      p.marketValue >= 1_200_000 &&
      !pendingDealIds.has(p.id) &&
      !movedThisWindowIds.has(p.id) &&
      (seasonMoveCounts.get(p.id)?.size ?? 0) < 2
  );
  if (candidates.length === 0) return;

  for (let i = 0; i < dealsToTry; i++) {
    const target = candidates[randInt(0, candidates.length - 1)];
    if (!target.clubId || movedThisWindowIds.has(target.id)) continue;
    const seller = state.clubs[target.clubId];
    if (!seller) continue;

    // Require buyer club to have enough budget, appropriate reputation, and NEVER arch-rival direct deal
    const eligibleBuyers = aiClubs.filter(
      (b) =>
        b.id !== seller.id &&
        !areArchRivals(state.clubs, seller.id, b.id) &&
        b.transferBudget >= target.marketValue * 1.05 &&
        b.balance >= target.marketValue * 0.9 &&
        b.reputation >= seller.reputation - 8
    );
    if (eligibleBuyers.length === 0) continue;

    const buyer = eligibleBuyers[randInt(0, eligibleBuyers.length - 1)];
    const fee = Math.round((target.marketValue * (0.94 + Math.random() * 0.24)) / 50_000) * 50_000;
    if (fee <= 0 || buyer.transferBudget < fee) continue;

    // Ensure seller still keeps >= 17 players after sale
    const sellerSquadCount = Object.values(state.players).filter((p) => p.clubId === seller.id && !p.isYouth).length;
    if (sellerSquadCount <= 17) continue;

    seller.balance += fee;
    seller.transferBudget += Math.round(fee * 0.75);
    buyer.balance -= fee;
    buyer.transferBudget -= fee;

    // Clean seller lineup cleanly using an eligible healthy club replacement
    const replacement = Object.values(state.players)
      .filter(
        (p) =>
          p.clubId === seller.id &&
          p.id !== target.id &&
          !p.isYouth &&
          p.injuryDays === 0 &&
          p.suspendedMatches === 0 &&
          p.position === target.position &&
          !seller.tactics.lineup.includes(p.id)
      )
      .sort((a, b) => b.ca - a.ca)[0];
    seller.tactics.lineup = seller.tactics.lineup.map((id) =>
      id === target.id ? replacement?.id ?? '' : id
    );
    seller.tactics.bench = seller.tactics.bench.filter((id) => id !== target.id && id !== replacement?.id);
    if (seller.tactics.captainId === target.id) {
      seller.tactics.captainId = seller.tactics.lineup.find(Boolean) ?? null;
    }
    if (seller.tactics.setPieceTakers) {
      const sp = seller.tactics.setPieceTakers;
      if (sp.penaltyTakerId === target.id) sp.penaltyTakerId = null;
      if (sp.freeKickTakerId === target.id) sp.freeKickTakerId = null;
      if (sp.cornerLeftTakerId === target.id) sp.cornerLeftTakerId = null;
      if (sp.cornerRightTakerId === target.id) sp.cornerRightTakerId = null;
    }

    const buyerLeague = state.leagues[buyer.leagueId];
    const sellerLeague = state.leagues[seller.leagueId];
    const posStr = positionLabel(target.position);

    (seller.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel: winLabel,
      kind: 'out',
      playerName: target.name,
      playerId: target.id,
      age: target.age,
      posLabel: posStr,
      nationality: target.nationality,
      otherClubName: buyer.shortName,
      feeText: formatMoney(fee),
      feeAmount: fee
    });
    (buyer.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel: winLabel,
      kind: 'in',
      playerName: target.name,
      playerId: target.id,
      age: target.age,
      posLabel: posStr,
      nationality: target.nationality,
      otherClubName: seller.shortName,
      feeText: formatMoney(fee),
      feeAmount: fee
    });

    target.clubId = buyer.id;
    target.transferListed = false;
    target.morale = 86;
    movedThisWindowIds.add(target.id);

    const storyHeadline =
      fee >= 45_000_000
        ? `官宣！${buyer.name} 豪掷 ${formatMoney(fee)} 从 ${seller.shortName} 签下 ${target.name}`
        : `转会速递：${buyer.shortName} ${formatMoney(fee)} 引进 ${seller.shortName} ${posStr} ${target.name}`;

    const record: GlobalTransferRecord = {
      id: uid('gtr'),
      date: state.currentDate,
      season: state.season,
      windowLabel: winLabel,
      playerId: target.id,
      playerName: target.name,
      age: target.age,
      posLabel: posStr,
      ca: target.ca,
      fromClubId: seller.id,
      fromClubName: seller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      leagueId: buyer.leagueId,
      leagueName: buyerLeague?.name ?? buyer.country,
      fee,
      kind: 'transfer',
      storyHeadline
    };
    state.globalTransfers.unshift(record);
    if (state.globalTransfers.length > 250) {
      state.globalTransfers = state.globalTransfers.slice(0, 250);
    }

    // Publish major/user-league/followed AI deals to News Inbox!
    const isFollowed =
      (state.followedClubIds ?? []).includes(buyer.id) ||
      (state.followedClubIds ?? []).includes(seller.id) ||
      (state.followedPlayerIds ?? []).includes(target.id);
    if (fee >= 25_000_000 || buyer.leagueId === userClub.leagueId || seller.leagueId === userClub.leagueId || isFollowed) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `✍️ ${storyHeadline}`,
        subtitle: `${sellerLeague?.name ?? seller.country} → ${buyerLeague?.name ?? buyer.country} · CA ${target.ca}`,
        senderName: '全球转会专栏社',
        senderRole: '转会市场官宣速递',
        body: `今日国际足坛迎来重磅交易：${buyerLeague?.name ?? ''} 劲旅 ${buyer.name} 正式以 ${formatMoney(fee)} 转会费从 ${seller.name} 签下 ${target.age} 岁${posStr} ${target.name}。球员预计将在新东家扮演重要战术角色！`,
        relatedClubIds: [buyer.id, seller.id],
        relatedPlayerIds: [target.id],
        category: 'transfer',
        importance: fee >= 50_000_000 ? 'breaking' : 'normal',
        read: false,
        actionTab: 'transfers',
        actionSubTab: 'chronicle',
        actionLabel: '进入足坛转会专栏'
      });
    }
  }
}

export function maybeGeneratePreMatchHumanInterestNews(
  state: GameState,
  upcomingFixture: Fixture
): void {
  const userClub = state.clubs[state.userClubId];
  const oppId =
    upcomingFixture.homeClubId === userClub.id
      ? upcomingFixture.awayClubId
      : upcomingFixture.homeClubId;
  const oppClub = state.clubs[oppId];
  if (!oppClub) return;

  // Derby or high-stakes city rivalry story
  const isDerby =
    userClub.country === oppClub.country &&
    (userClub.city === oppClub.city ||
      (userClub.leagueId === oppClub.leagueId && Math.abs(userClub.reputation - oppClub.reputation) <= 4 && userClub.reputation >= 84));
  const derbyKey = `derby_${upcomingFixture.id}`;
  if (isDerby && !state.news.some((n) => n.id === derbyKey)) {
    state.news.unshift({
      id: derbyKey,
      date: state.currentDate,
      season: state.season,
      title: `🔥 焦点战预热：${userClub.city === oppClub.city ? `${userClub.city}德比` : '强强对话'}倒计时！${oppClub.shortName} 主帅隔空喊话`,
      subtitle: `${upcomingFixture.competitionName} · 赛前 72 小时舆论造势`,
      senderName: 'FourFourTwo 特约前方记者',
      senderRole: '赛前德比专访',
      body: `距离 ${userClub.name} 对阵 ${oppClub.name} 仅剩 3 天！对方主帅在今日公开采访中直言「我们非常熟悉对手的攻防节奏，已准备好在客场或主场掀翻他们」，本场火药味持续升温。`,
      quote: `“德比大战没有平局概念，细节纪律和核心球员关键时刻的决断将决定三分归属。”`,
      relatedClubIds: [userClub.id, oppClub.id],
      category: 'press',
      importance: 'breaking',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'tactics',
      actionLabel: '调整针对性战术与盯防'
    });
  }

  // Former player reunion narrative
  const formerStar = Object.values(state.players).find(
    (p) =>
      p.clubId === userClub.id &&
      !p.isYouth &&
      p.careerHistory.some((h) => h.clubName === oppClub.name)
  ) ??
  Object.values(state.players).find(
    (p) =>
      p.clubId === oppClub.id &&
      !p.isYouth &&
      p.careerHistory.some((h) => h.clubName === userClub.name)
  );
  const reunionKey = `reunion_${upcomingFixture.id}`;
  if (formerStar && !state.news.some((n) => n.id === reunionKey)) {
    state.news.unshift({
      id: reunionKey,
      date: state.currentDate,
      season: state.season,
      title: `🤝 昔日重逢：${formerStar.name} 将在三天后反戈老东家`,
      subtitle: `${userClub.shortName} vs ${oppClub.shortName} · 故事线聚焦`,
      senderName: 'Sky Sports 故事线专栏',
      senderRole: '情感专题编辑',
      body: `赛前最大看点落在 ${formerStar.name} 身上——他曾长期效力于本场对手，如今各为其主。媒体普遍关注他登场后会收到主场球迷的掌声还是嘘声，以及主教练是否会在关键时刻安排他首发冲阵。`,
      relatedClubIds: [userClub.id, oppClub.id],
      relatedPlayerIds: [formerStar.id],
      category: 'press',
      importance: 'normal',
      read: false
    });
  }
}
