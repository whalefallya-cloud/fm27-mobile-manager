import type {
  Club,
  ClubTakeoverRecord,
  GameState,
  TakeoverConsortiumType
} from '../types/game';
import { addDays, clamp, formatMoney, pickRandom, randInt, uid } from './utils';

/**
 * Low monthly trigger probability across the football world (< 5%).
 * At 3.2% per month (~10 active months), takeovers remain genuinely rare and eventful.
 */
export const TAKEOVER_MONTHLY_TRIGGER_PROB = 0.032;
export const TAKEOVER_MAX_PER_SEASON = 2;

const CONSORTIUM_PROFILES: {
  type: TakeoverConsortiumType;
  names: string[];
  budgetScale: number;
  repGain: [number, number];
  summaryFlavor: string;
}[] = [
  {
    type: 'middle_east_fund',
    names: ['海湾主权体育投资基金', '阿布扎比绿茵控股财团', '利雅得远景体育资本'],
    budgetScale: 1.45,
    repGain: [3, 5],
    summaryFlavor: '带来丰厚商业赞助资源与一线队引援资金注资'
  },
  {
    type: 'north_american_capital',
    names: ['北美蓝鹰体育合伙基金', '太平洋体育控股集团', '芬威系联合体育财团'],
    budgetScale: 1.15,
    repGain: [2, 4],
    summaryFlavor: '侧重现代数据分析基建升级与可持续商业运营'
  },
  {
    type: 'domestic_industrial',
    names: ['本土百年重工实业财团', '联合航空实业投资集团', '华伦新能源产业财团'],
    budgetScale: 1.0,
    repGain: [1, 3],
    summaryFlavor: '主打本土深耕、训练与青训学院基础设施改造'
  },
  {
    type: 'tech_syndicate',
    names: ['北欧前沿科技联合财团', '欧陆数字传媒投资基金', '阿尔卑斯创新体育基金'],
    budgetScale: 1.22,
    repGain: [2, 4],
    summaryFlavor: '力推全球球探网络扩编与年轻妖人资产配置'
  }
];

const AI_NEW_OWNER_COACHES = [
  '安东尼奥·莫雷蒂',
  '托马斯·克鲁格',
  '迭戈·萨拉查',
  '马蒂亚斯·霍恩',
  '菲利普·劳伦特',
  '佩德罗·阿尔梅达',
  '尼科拉·科瓦奇',
  '亨利克·林德斯特伦',
  '布鲁诺·梅内塞斯',
  '斯特凡·布兰特',
  '洛伦佐·里奇',
  '米格尔·卡斯特罗'
];

export function startClubTakeoverTalks(
  state: GameState,
  clubId: string,
  forcedType?: TakeoverConsortiumType
): { ok: boolean; record?: ClubTakeoverRecord; message: string } {
  const club = state.clubs[clubId];
  if (!club) return { ok: false, message: '未找到目标俱乐部' };

  state.takeoverEvents ??= [];
  if (state.takeoverEvents.some((t) => t.clubId === clubId && t.status === 'rumour_talks')) {
    return { ok: false, message: `${club.name} 已处于财团收购洽谈流程中` };
  }

  const profile =
    (forcedType ? CONSORTIUM_PROFILES.find((p) => p.type === forcedType) : undefined) ??
    pickRandom(CONSORTIUM_PROFILES);
  const consortiumName = pickRandom(profile.names);

  const tierFactor = club.reputation >= 84 ? 1.0 : club.reputation >= 72 ? 0.55 : 0.25;
  const rawInvest = Math.round(
    (randInt(30, 85) * 1_000_000 * tierFactor * profile.budgetScale) / 500_000
  ) * 500_000;
  const investmentAmount = Math.max(4_000_000, rawInvest);
  const transferBoost = Math.max(2_500_000, Math.round((investmentAmount * 0.65) / 250_000) * 250_000);
  const repDelta = randInt(profile.repGain[0], profile.repGain[1]);

  const record: ClubTakeoverRecord = {
    id: uid('takeover'),
    clubId,
    consortiumName,
    consortiumType: profile.type,
    startDate: state.currentDate,
    resolvedDate: addDays(state.currentDate, randInt(4, 7)),
    status: 'rumour_talks',
    investmentAmount,
    transferBoost,
    reputationDelta: repDelta,
    summaryNote: `${consortiumName} 正在对 ${club.name} 展开控股股权尽职调查（${profile.summaryFlavor}）。`
  };

  state.takeoverEvents.unshift(record);
  const isUser = clubId === state.userClubId;
  const league = state.leagues[club.leagueId];

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: isUser
      ? `📰 重大资本传闻：${consortiumName} 拟收购 ${club.name}！`
      : `📰 足坛资本动态：${consortiumName} 接近收购 ${club.shortName}`,
    subtitle: `${league?.name ?? '欧洲足坛'} · 财团收购尽职调查启动`,
    senderName: '欧洲体育财经电讯',
    senderRole: '突发股权快讯',
    body: isUser
      ? `多方权威财经媒体披露，「${consortiumName}」已向我俱乐部大股东递交控股收购意向书！未来数日内将完成财务审查交割。若交易落地，球队有望获得重磅注资与基础设施升级，但也可能迎来新董事会对成绩目标的重新审视。`
      : `据权威金融媒体消息，「${consortiumName}」已正式接触 ${club.name} 董事会商讨股权收购事宜，预计未来数日内见分晓。若顺利交割，${club.shortName} 将获充裕引援资金并在转会窗掀起竞争波澜。`,
    relatedClubIds: [club.id],
    category: 'board',
    importance: isUser ? 'breaking' : 'normal',
    read: false,
    actionTab: isUser ? 'tactics' : undefined,
    actionSubTab: isUser ? 'finance' : undefined,
    actionLabel: isUser ? '查看俱乐部财政与董事状况' : undefined
  });

  return { ok: true, record, message: `${club.name} 已启动财团收购接洽` };
}

export function resolveActiveTakeovers(state: GameState): void {
  state.takeoverEvents ??= [];
  const pending = state.takeoverEvents.filter(
    (t) => t.status === 'rumour_talks' && t.resolvedDate && state.currentDate >= t.resolvedDate
  );

  for (const rec of pending) {
    const club = state.clubs[rec.clubId];
    if (!club) {
      rec.status = 'collapsed';
      continue;
    }

    const isUser = club.id === state.userClubId;
    const collapsed = Math.random() < 0.18;

    if (collapsed) {
      rec.status = 'collapsed';
      rec.summaryNote = `由于估值与长期注资承诺未能达成一致，${rec.consortiumName} 对 ${club.name} 的收购谈判宣告破裂。`;
      (club.takeoverHistory ??= []).unshift({ ...rec });

      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `🚨 财团收购告吹：${rec.consortiumName} 退出 ${club.shortName} 竞购`,
        subtitle: '尽职调查分歧导致股权交割取消',
        senderName: '欧洲体育财经电讯',
        senderRole: '股权交易公告',
        body: `经历多轮闭门谈判后，${rec.consortiumName} 因商业估值及债务结构分歧正式退出收购 ${club.name}，原俱乐部管理层继续掌舵。`,
        relatedClubIds: [club.id],
        category: 'board',
        importance: isUser ? 'breaking' : 'normal',
        read: false
      });
      continue;
    }

    // Complete takeover + apply derivative changes!
    rec.status = 'completed';
    club.balance += rec.investmentAmount;
    club.transferBudget += rec.transferBoost;
    club.wageBudget += Math.round(rec.transferBoost * 0.015);
    club.reputation = clamp(club.reputation + rec.reputationDelta, 20, 99);
    club.influence = clamp((club.influence ?? 65) + randInt(6, 14), 0, 100);
    if (club.budgetPools) {
      const extraBonus = Math.round(rec.investmentAmount * 0.08);
      club.budgetPools.youthFund += extraBonus;
      club.budgetPools.scoutingFund += extraBonus;
    }

    // Facility upgrade derivative (~55% chance)
    let facMsg = '暂维持现有训练基地架构';
    const upgradeCandidate: ('trainingLevel' | 'youthLevel' | 'scoutingLevel')[] = [
      'trainingLevel',
      'youthLevel',
      'scoutingLevel'
    ];
    const pickFac = upgradeCandidate.find((f) => club.facilities[f] < 5);
    if (pickFac && Math.random() < 0.6) {
      club.facilities[pickFac] += 1;
      rec.facilityUpgraded = pickFac;
      const labelMap = {
        trainingLevel: '一线队训练中心',
        youthLevel: '青训学院基地',
        scoutingLevel: '全球球探网络'
      };
      facMsg = `${labelMap[pickFac]} 直接扩建升级至 Lv.${club.facilities[pickFac]}`;
    }

    // Higher Board Objective & Managerial Review Derivative
    const derivativeNotes: string[] = [];
    if (isUser) {
      club.boardObjective =
        club.reputation >= 85
          ? '新财团入主 · 冲击联赛冠军与欧冠巅峰'
          : '新财团注资 · 力争联赛欧战席位与商业跃升';
      if (club.boardConfidence < 58) {
        club.boardConfidence = clamp(club.boardConfidence - 6, 10, 100);
        derivativeNotes.push('新东家对近期成绩保持审慎观察（董事会信心 -6%，进入新帅观察期）');
      } else {
        club.boardConfidence = clamp(club.boardConfidence + 6, 10, 100);
        derivativeNotes.push('新董事会肯定现有带队稳定性并表达公开支持（董事会信心 +6%）');
      }
      club.financeHistory.unshift({
        id: uid('fin'),
        date: state.currentDate,
        season: state.season,
        category: 'sponsor',
        description: `财团收购完成注资（${rec.consortiumName}）`,
        amount: rec.investmentAmount
      });
    } else {
      // AI club derivative: raised ambition + possible coach reshuffle if struggling
      if (
        club.aiManager &&
        club.reputation >= 75 &&
        club.aiManager.matches >= 6 &&
        club.aiManager.wins / Math.max(1, club.aiManager.matches) < 0.42 &&
        Math.random() < 0.4
      ) {
        const coachPool = AI_NEW_OWNER_COACHES.filter((n) => n !== club.aiManager?.name);
        const newCoach = pickRandom(coachPool.length > 0 ? coachPool : AI_NEW_OWNER_COACHES);
        club.aiManager.name = newCoach;
        club.aiManager.reputation = clamp(club.reputation - 2, 65, 92);
        club.aiManager.jobSecurity = 85;
        club.aiManager.hiredDate = state.currentDate;
        club.aiManager.isVacant = false;
        derivativeNotes.push(`新东家果断换帅，正式任命 ${newCoach} 执掌帅印`);
      } else {
        derivativeNotes.push(`${club.shortName} 将以更充裕预算冲击后续转会窗口`);
      }
    }

    rec.summaryNote = `${rec.consortiumName} 正式完成收购！注资 ${formatMoney(
      rec.investmentAmount
    )}（转会预算 +${formatMoney(rec.transferBoost)}），声望 +${rec.reputationDelta}，${facMsg}。${
      derivativeNotes.join('；')
    }`;
    (club.takeoverHistory ??= []).unshift({ ...rec });

    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: isUser
        ? `🏛️ 官宣收购落地：${rec.consortiumName} 正式入主 ${club.name}！`
        : `🏛️ 欧洲资本地震：${rec.consortiumName} 完成对 ${club.shortName} 控股收购`,
      subtitle: `总注资 ${formatMoney(rec.investmentAmount)} · 转会预算追加 ${formatMoney(rec.transferBoost)}`,
      senderName: isUser ? `${club.shortName} 新任董事会` : '欧洲体育财经电讯',
      senderRole: isUser ? '俱乐部新东家公告' : '重磅收购官宣',
      body: rec.summaryNote,
      paragraphs: isUser
        ? [
            `新东家首席代表致函主教练 ${state.manager.name}：财团对俱乐部未来商业开发与战绩上限寄予厚望。`,
            `目前新追加转会预算已实时划入俱乐部账户，您可在「球队 → 财务商务」或「转会/租借」页面统筹调用。请在下方表明您的建队表态！`
          ]
        : [
            `随着 ${rec.consortiumName} 入主，${club.name} 的转会购买力与俱乐部声望得到实质跃升，未来数个转会窗预计将成为球市上的活跃买家。`
          ],
      relatedClubIds: [club.id],
      category: 'board',
      importance: 'breaking',
      read: false,
      actionTab: isUser ? 'transfers' : undefined,
      actionSubTab: isUser ? 'market' : undefined,
      actionLabel: isUser ? '前往查看最新可用预算' : undefined,
      pressChoices: isUser
        ? [
            {
              label: '“感谢新董事会重磅注资！全队将立即锚定更高荣誉，用球场胜利回报这份雄心！”',
              effectText: '全队士气 +5 · 声望 +1 · 董事会信心 +3',
              moraleDelta: 5,
              confidenceDelta: 3,
              reputationDelta: 1
            },
            {
              label: '“资本助力固然可喜，但我们会坚持理性引援与青训并重，确保更衣室稳定。”',
              effectText: '董事会信心 +4 · 全队凝聚力稳固',
              moraleDelta: 2,
              confidenceDelta: 4,
              reputationDelta: 0
            }
          ]
        : undefined
    });
  }
}

export function processDailyTakeoverEvents(state: GameState): void {
  resolveActiveTakeovers(state);

  const day = Number(state.currentDate.split('-')[2]);
  if (day !== 15) return;

  state.takeoverEvents ??= [];
  const hasOngoing = state.takeoverEvents.some((t) => t.status === 'rumour_talks');
  const seasonStart = `${state.season}-07-01`;
  const nextSeasonStart = `${state.season + 1}-07-01`;
  const seasonCompleted = state.takeoverEvents.filter(
    (t) =>
      t.status === 'completed' &&
      t.startDate >= seasonStart &&
      t.startDate < nextSeasonStart
  ).length;
  if (hasOngoing || seasonCompleted >= TAKEOVER_MAX_PER_SEASON) return;

  // Strictly < 5% monthly trigger chance (3.2%)
  if (Math.random() >= TAKEOVER_MONTHLY_TRIGGER_PROB) return;

  const allClubs = Object.values(state.clubs);
  const eligible = allClubs.filter((c) => !(c.takeoverHistory && c.takeoverHistory.length >= 2));
  if (eligible.length === 0) return;

  const userAlreadyHad = (state.clubs[state.userClubId]?.takeoverHistory?.length ?? 0) > 0;
  const pickUser = !userAlreadyHad && Math.random() < 0.18;
  const targetClub: Club = pickUser
    ? state.clubs[state.userClubId]
    : pickRandom(eligible.filter((c) => c.id !== state.userClubId));

  if (targetClub) {
    startClubTakeoverTalks(state, targetClub.id);
  }
}
