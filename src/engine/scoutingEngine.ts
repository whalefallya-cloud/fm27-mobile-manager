import type {
  GameState,
  Player,
  PlayerAttributes,
  Position,
  ScoutDiscoveryAssignment,
  ScoutDiscoveryProfile,
  ScoutDiscoveryRegion,
  ScoutGrade,
  ScoutReport
} from '../types/game';
import { areArchRivals } from './rivalryAndAgentEngine';
import { getClubStaffBonuses } from './staffEngine';
import { checkPlayerWillingness, getClubExpectedValuation } from './transferEngine';
import { clamp, formatMoney, getDetailedRoleLabel, positionLabel, uid } from './utils';

const ATTR_LABEL_ZH: Record<keyof PlayerAttributes, string> = {
  finishing: '射门终结',
  longShots: '远射威胁',
  passing: '短传组织',
  dribbling: '盘带过人',
  firstTouch: '停球技术',
  tackling: '精准抢断',
  marking: '贴身盯防',
  heading: '头球争顶',
  crossing: '边路传中',
  vision: '球场视野',
  decisions: '临场决断',
  composure: '冷静沉着',
  positioning: '防守站位',
  offTheBall: '无球跑位',
  workRate: '跑动投入',
  determination: '求胜意志',
  leadership: '领袖气质',
  pace: '冲刺速度',
  acceleration: '启动爆发',
  stamina: '体能储备',
  strength: '身体对抗',
  jumping: '弹跳滞空',
  agility: '灵活变向',
  reflexes: '门线反应',
  handling: '手控摘球'
};

export const SCOUT_REGION_LABELS: Record<ScoutDiscoveryRegion, string> = {
  ALL: '全欧洲赛区',
  ENG: '英伦赛区 (英超/英冠)',
  ESP: '西班牙赛区 (西甲/西乙)',
  ITA: '意大利赛区 (意甲/意乙)',
  GER: '德意志赛区 (德甲/德乙)',
  FRA: '法兰西赛区 (法甲/法乙)',
  NED_POR: '荷葡黑马区 (荷甲/葡超)',
  OTHER_EURO: '全欧外围联赛淘金'
};

export const SCOUT_PROFILE_LABELS: Record<ScoutDiscoveryProfile, string> = {
  all: '全能均衡筛选',
  prime: '即战力核心 (22-29岁)',
  wonderkid: '高潜妖人新星 (≤22岁)',
  bargain: '高性价比 / 合同临期',
  loan: '可租借补强目标'
};

function clubMatchesRegion(state: GameState, clubId: string | null, region: ScoutDiscoveryRegion): boolean {
  if (region === 'ALL') return true;
  if (!clubId) return false;
  const club = state.clubs[clubId];
  if (!club) return false;
  switch (region) {
    case 'ENG':
      return club.country === '英格兰';
    case 'ESP':
      return club.country === '西班牙';
    case 'ITA':
      return club.country === '意大利';
    case 'GER':
      return club.country === '德国';
    case 'FRA':
      return club.country === '法国';
    case 'NED_POR':
      return club.country === '荷兰' || club.country === '葡萄牙';
    case 'OTHER_EURO':
      return !['英格兰', '西班牙', '意大利', '德国', '法国', '荷兰', '葡萄牙'].includes(club.country);
  }
}

/**
 * Generates an objective, grounded ScoutReport derived strictly from the player's actual attributes,
 * potential headroom, age curve, contract leverage, willingness, and direct comparison with user club starters.
 */
export function evaluatePlayerScoutReport(
  state: GameState,
  player: Player,
  taskId?: string
): ScoutReport {
  const userClub = state.clubs[state.userClubId];
  const userClubPeers = Object.values(state.players)
    .filter((p) => p.clubId === userClub.id && p.position === player.position && !p.isYouth)
    .sort((a, b) => b.ca - a.ca);
  const bestPeer = userClubPeers[0];
  const peerDiff = bestPeer ? player.ca - bestPeer.ca : player.ca - 135;

  const strengths: string[] = [];
  const concerns: string[] = [];

  // 1. Identify real top 2-3 standout attributes (exclude GK attributes for outfielders)
  const relevantKeys = (Object.keys(player.attributes) as (keyof PlayerAttributes)[]).filter((k) =>
    player.position === 'GK'
      ? ['reflexes', 'handling', 'decisions', 'positioning', 'passing', 'composure'].includes(k)
      : k !== 'reflexes' && k !== 'handling'
  );
  const sortedAttrs = relevantKeys
    .map((k) => ({ key: k, val: player.attributes[k] }))
    .sort((a, b) => b.val - a.val);

  const topAttrs = sortedAttrs.filter((a) => a.val >= 14).slice(0, 3);
  if (topAttrs.length > 0) {
    strengths.push(
      `核心技术优势：${topAttrs.map((a) => `${ATTR_LABEL_ZH[a.key]}(${a.val})`).join('、')}，${
        player.primaryRole ? `踢「${getDetailedRoleLabel(player.primaryRole)}」具备较高比赛统治力` : '个人特征鲜明'
      }`
    );
  } else {
    strengths.push(
      `综合素质较为均衡，突出能力为 ${ATTR_LABEL_ZH[sortedAttrs[0].key]}(${sortedAttrs[0].val})`
    );
  }

  // 2. Compare directly with best user squad peer at the same position
  let squadComparisonNote = '';
  if (bestPeer) {
    if (peerDiff >= 8) {
      squadComparisonNote = `显著强于我队同位置主力 ${bestPeer.name}，到来可直接锁定绝对主力席位`;
      strengths.push(`阵容上限提升：较队内同位置头号人选 ${bestPeer.name} 明显高出一档`);
    } else if (peerDiff >= 0) {
      squadComparisonNote = `与我队主力 ${bestPeer.name} 实力处于同一水准，可形成高强度良性竞争`;
      strengths.push(`即战力稳定：能够与 ${bestPeer.name} 无缝轮换出战高强度赛事`);
    } else if (peerDiff >= -10) {
      squadComparisonNote = `当前能力略逊于 ${bestPeer.name}，更适合作为重点替补或中长期培养对象`;
    } else {
      squadComparisonNote = `实力与我队一线主力 ${bestPeer.name} 尚有明显差距`;
      concerns.push(`即战力差距：现阶段难以撼动队内同位置骨干 ${bestPeer.name}`);
    }
  } else {
    squadComparisonNote = `填补我队「${positionLabel(player.position)}」位置人手短缺`;
  }

  // 3. Potential headroom, age curve & physical/injury risk checks
  const potGap = Math.max(0, player.pa - player.ca);
  if (player.age <= 22 && potGap >= 16) {
    strengths.push(
      `高成长空间：年仅 ${player.age} 岁且蕴含显著上限潜力，长远有望成长为顶级核心`
    );
  }
  if (player.age >= 31) {
    concerns.push(`年龄与退化提醒：现已 ${player.age} 岁，身体爆发力与转会保值率将逐步下滑`);
  }
  const weakKeys =
    player.position === 'GK'
      ? ['decisions', 'positioning', 'composure']
      : ['stamina', 'strength', 'pace', 'decisions'];
  const weakPhysical = sortedAttrs
    .filter((a) => weakKeys.includes(a.key) && a.val <= 10)
    .slice(0, 2);
  if (weakPhysical.length > 0) {
    concerns.push(
      `短板隐患：${weakPhysical.map((w) => `${ATTR_LABEL_ZH[w.key]}(${w.val})`).join('、')} 偏弱，高强度密集赛程下容易暴露短板`
    );
  }
  if ((player.injuryProneness ?? 5) >= 13) {
    concerns.push('医疗情报提示过往伤病出勤波动偏高，需控制连续首发出场负荷');
  }

  // 4. Contract, market valuation & transfer feasibility
  const { expectedFee } = getClubExpectedValuation(state, player);
  const yearsLeft = Math.max(0, player.contractEndSeason - state.season);
  const isRival = Boolean(player.clubId && areArchRivals(state.clubs, userClub.id, player.clubId));
  const willingness = checkPlayerWillingness(state, player);

  if (player.clubId === null) {
    strengths.push('自由身免签身份：无需支付俱乐部转会费，可直接推进个人合同谈判');
  } else if (yearsLeft <= 1 || player.transferListed) {
    strengths.push(
      player.transferListed
        ? `母队已将其列入可出售名单，预计 ${formatMoney(expectedFee)} 左右即可展开实质谈判`
        : `合同仅剩 ${yearsLeft} 年进入窗口期，具备极佳的压价谈判筹码`
    );
  }

  if (isRival) {
    concerns.push('德比死敌封锁协议限制：对方俱乐部及球员严词拒绝任何直接转会与租借');
  } else if (!willingness.willing) {
    concerns.push(willingness.reason ?? '球员团队当前对我队竞技吸引力或联赛平台有所保留');
  } else if (expectedFee > userClub.transferBudget * 1.15 && player.clubId !== null) {
    concerns.push(
      `资金压力：预估要价约 ${formatMoney(expectedFee)}，已超出俱乐部现有可支配转会预算`
    );
  }

  if (concerns.length === 0) {
    concerns.push('暂无明显战术或纪律短板，报价结构合理即可迅速推进签约');
  }

  // 5. Subjective Scout Priority Score (1..100) & Grade
  let score = 52;
  score += clamp(peerDiff * 1.6, -24, 24);
  if (player.age <= 22 && potGap >= 20) score += 14;
  else if (player.age <= 24 && potGap >= 12) score += 8;
  else if (player.age >= 32) score -= 12;

  if (player.clubId === null || player.transferListed || yearsLeft <= 1) score += 8;
  if (expectedFee <= userClub.transferBudget) score += 5;
  else if (expectedFee > userClub.transferBudget * 1.3 && player.clubId !== null) score -= 14;
  if ((player.injuryProneness ?? 5) >= 14) score -= 7;
  if (isRival || !willingness.willing) score = Math.min(score, 32);

  const priorityScore = clamp(Math.round(score), 15, 99);
  const grade: ScoutGrade =
    priorityScore >= 84
      ? 'S'
      : priorityScore >= 72
        ? 'A'
        : priorityScore >= 58
          ? 'B'
          : priorityScore >= 42
            ? 'C'
            : 'D';

  const headlineVerdict =
    grade === 'S'
      ? '强烈推荐（首选引援）· 实力与建队价值俱佳'
      : grade === 'A'
        ? '优先关注引进 · 能够有效提升轮换质量'
        : grade === 'B'
          ? '合格备选目标 · 可视转会窗口与预算相机跟进'
          : grade === 'C'
            ? '谨慎评估 · 性价比或契合度一般'
            : isRival || !willingness.willing
              ? '暂不具备操作可行性 · 建议转寻其他目标'
              : '不建议引进 · 对当前阵容助力有限';

  const headScout =
    Object.values(state.staff).find((s) => s.clubId === userClub.id && s.role === 'chief_scout') ??
    Object.values(state.staff).find((s) => s.clubId === userClub.id && s.role === 'scout');

  return {
    id: uid('srep'),
    playerId: player.id,
    date: state.currentDate,
    scoutName: headScout?.name ?? `${userClub.shortName} 首席球探组`,
    grade,
    priorityScore,
    headlineVerdict,
    strengths,
    concerns,
    squadComparisonNote,
    recommendedMaxBid: expectedFee,
    taskId
  };
}

export function createScoutDiscoveryTask(
  state: GameState,
  opts: {
    region: ScoutDiscoveryRegion;
    position: 'ALL' | Position;
    profile: ScoutDiscoveryProfile;
    maxBudget: number;
  }
): { ok: boolean; task?: ScoutDiscoveryAssignment; message: string } {
  const userClub = state.clubs[state.userClubId];
  state.scoutDiscoveryTasks ??= [];
  const activeCount = state.scoutDiscoveryTasks.filter((t) => t.status === 'active').length;
  const maxConcurrent = 1 + Math.floor(userClub.facilities.scoutingLevel / 2);
  if (activeCount >= maxConcurrent) {
    return {
      ok: false,
      message: `当前外出球探挖掘小组已满额（${activeCount}/${maxConcurrent} 组），请待现行任务回报或升级球探网络。`
    };
  }

  const tripCost = 120_000;
  if (userClub.budgetPools && userClub.budgetPools.scoutingFund >= tripCost) {
    userClub.budgetPools.scoutingFund -= tripCost;
  } else if (userClub.balance >= tripCost) {
    userClub.balance -= tripCost;
  } else {
    return {
      ok: false,
      message: `球探专项经费与现金流均不足，无法支付外派考察差旅费 ${formatMoney(tripCost)}。`
    };
  }

  const bonuses = getClubStaffBonuses(state, userClub.id);
  const daysTotal = clamp(
    Math.round(7 - userClub.facilities.scoutingLevel * 0.7 - bonuses.scoutingSpeedBonus * 0.04),
    2,
    6
  );

  const task: ScoutDiscoveryAssignment = {
    id: uid('stask'),
    region: opts.region,
    position: opts.position,
    profile: opts.profile,
    maxBudget: opts.maxBudget,
    daysTotal,
    daysRemaining: daysTotal,
    createdDate: state.currentDate,
    status: 'active',
    recommendedPlayerIds: []
  };
  state.scoutDiscoveryTasks.unshift(task);
  return {
    ok: true,
    task,
    message: `已派遣球探组前往「${SCOUT_REGION_LABELS[opts.region]}」执行 ${daysTotal} 日专项挖掘！`
  };
}

function executeDiscoveryResults(state: GameState, task: ScoutDiscoveryAssignment): Player[] {
  const userClub = state.clubs[state.userClubId];
  const budgetCap = task.maxBudget > 0 ? task.maxBudget : Number.MAX_SAFE_INTEGER;

  const pool = Object.values(state.players).filter((p) => {
    if (p.clubId === userClub.id) return false;
    if (p.clubId && areArchRivals(state.clubs, userClub.id, p.clubId)) return false;
    if (task.position !== 'ALL' && p.position !== task.position) return false;
    if (p.clubId && !clubMatchesRegion(state, p.clubId, task.region)) return false;
    if (!p.clubId && task.region !== 'ALL' && task.profile !== 'bargain') return false;
    if (p.marketValue > budgetCap * 1.15) return false;

    if (task.profile === 'prime') {
      if (p.isYouth || p.age < 22 || p.age > 29) return false;
    } else if (task.profile === 'wonderkid') {
      if (p.age > 22) return false;
    } else if (task.profile === 'bargain') {
      const yearsLeft = p.contractEndSeason - state.season;
      if (p.clubId !== null && !p.transferListed && yearsLeft > 1) return false;
    } else if (task.profile === 'loan') {
      if (!p.clubId || p.age > 25 || (!p.loanListed && p.ca >= 162)) return false;
    }
    return p.ca >= Math.max(105, userClub.reputation + 28);
  });

  // Sample across the whole pool (shuffle) so later leagues (Bundesliga/Ligue 1/NL/PT/Tier-2) are represented fairly
  const shuffledPool = [...pool];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shuffledPool[i];
    shuffledPool[i] = shuffledPool[j];
    shuffledPool[j] = tmp;
  }
  const scored = shuffledPool
    .slice(0, 180)
    .map((p) => {
      const rep = evaluatePlayerScoutReport(state, p, task.id);
      return { p, rep };
    })
    .sort((a, b) => b.rep.priorityScore - a.rep.priorityScore)
    .slice(0, 5);

  state.scoutReports ??= [];
  for (const { p, rep } of scored) {
    p.scoutProgress = 100;
    state.scoutReports = [rep, ...state.scoutReports.filter((r) => r.playerId !== p.id)].slice(0, 80);
  }
  task.recommendedPlayerIds = scored.map((s) => s.p.id);
  return scored.map((s) => s.p);
}

/**
 * Advances single-player scouting assignments AND regional scouting discovery tasks daily.
 */
export function processDailyScoutingSystem(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const bonuses = getClubStaffBonuses(state, userClub.id);
  const scoutFund = userClub.budgetPools?.scoutingFund ?? 0;
  const fundSpeedBoost =
    scoutFund >= 1_000_000 ? 1.25 : scoutFund >= 400_000 ? 1.1 : scoutFund > 0 ? 1.0 : 0.55;
  const dailySpeed = Math.round(
    (8 + userClub.facilities.scoutingLevel * 3 + Math.round(bonuses.scoutingSpeedBonus * 0.25)) *
      fundSpeedBoost
  );

  // 1. Advance single-player scouting assignments
  if (state.scoutAssignments.length > 0) {
    if (userClub.budgetPools && userClub.budgetPools.scoutingFund > 0) {
      userClub.budgetPools.scoutingFund = Math.max(
        0,
        userClub.budgetPools.scoutingFund - state.scoutAssignments.length * 5_000
      );
    }

    const remaining: GameState['scoutAssignments'] = [];
    state.scoutReports ??= [];
    for (const job of state.scoutAssignments) {
      const p = state.players[job.playerId];
      if (!p) continue;
      p.scoutProgress = clamp(p.scoutProgress + dailySpeed, 0, 100);
      if (p.scoutProgress >= 100) {
        const rep = evaluatePlayerScoutReport(state, p);
        state.scoutReports = [
          rep,
          ...state.scoutReports.filter((r) => r.playerId !== p.id)
        ].slice(0, 80);

        const pClub = p.clubId ? state.clubs[p.clubId] : null;
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `🔍 球探报告完成 [${rep.grade}级·${rep.priorityScore}分]：${p.name}`,
          subtitle: `${rep.headlineVerdict} · ${pClub?.shortName ?? '自由身'} · 参考价 ${formatMoney(rep.recommendedMaxBid)}`,
          senderName: rep.scoutName,
          senderRole: '首席球探深度评估',
          body: `${p.name}（${p.age}岁 ${positionLabel(p.position)}，估值 ${formatMoney(p.marketValue)}）的球探考察已全面完成，具体能力属性已全部探明。`,
          paragraphs: [
            `【评估结论】推荐等级 ${rep.grade} 级（优先级 ${rep.priorityScore}/100）—— ${rep.squadComparisonNote}。`,
            ...rep.strengths.map((s) => `✅ ${s}`),
            ...rep.concerns.map((c) => `⚠️ ${c}`)
          ],
          relatedPlayerIds: [p.id],
          relatedClubIds: pClub ? [pClub.id] : undefined,
          category: 'scouting',
          importance: rep.grade === 'S' ? 'breaking' : 'normal',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'scouting',
          actionLabel: '查看完整球探推荐报告'
        });
      } else {
        remaining.push({ ...job, daysRemaining: Math.max(1, job.daysRemaining - 1) });
      }
    }
    state.scoutAssignments = remaining;
  }

  // 2. Advance regional discovery tasks
  state.scoutDiscoveryTasks ??= [];
  for (const task of state.scoutDiscoveryTasks) {
    if (task.status !== 'active') continue;
    task.daysRemaining -= 1;
    if (task.daysRemaining <= 0) {
      task.daysRemaining = 0;
      task.status = 'completed';
      const found = executeDiscoveryResults(state, task);
      const topSummary = found
        .slice(0, 3)
        .map((fp) => {
          const r = state.scoutReports?.find((sr) => sr.playerId === fp.id);
          return `${fp.name}(${r?.grade ?? 'B'}级)`;
        })
        .join('、');
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `🧭 球探组挖掘回报：在「${SCOUT_REGION_LABELS[task.region]}」锁定 ${found.length} 名候选`,
        subtitle: found.length > 0 ? `重点推荐：${topSummary}` : '未检索到符合条件的球员',
        senderName: `${userClub.shortName} 球探网络`,
        senderRole: '外派球探简报',
        body:
          found.length > 0
            ? `外派小组已完成「${SCOUT_PROFILE_LABELS[task.profile]}」专项摸排，共筛选并彻底探明 ${found.length} 名推荐人选：${topSummary}，具体推荐理由与对比评分已送达球探报告中心。`
            : `外派小组在「${SCOUT_REGION_LABELS[task.region]}」未能筛出满足当前预算与条件的目标，建议适当放宽预算或更换考察赛区。`,
        relatedPlayerIds: found.map((x) => x.id),
        category: 'scouting',
        read: false,
        actionTab: 'transfers',
        actionSubTab: 'scouting',
        actionLabel: '查阅球探挖掘名录'
      });
    }
  }
}

/**
 * Seeds 3 realistic initial Chief Scout dossier briefings on Day 1 tailored to the user club's
 * weakest first-team positions and available budget (without revealing the wider database).
 */
export function seedInitialScoutBriefings(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return;

  const userSquad = Object.values(state.players).filter((p) => p.clubId === userClub.id && !p.isYouth);
  const posBestCA = (pos: Position) =>
    Math.max(0, ...userSquad.filter((p) => p.position === pos).map((p) => p.ca));
  const weakestPos: Position = (['GK', 'DEF', 'MID', 'FWD'] as Position[]).sort(
    (a, b) => posBestCA(a) - posBestCA(b)
  )[0];

  const pool = Object.values(state.players).filter(
    (p) =>
      p.clubId &&
      p.clubId !== userClub.id &&
      !p.isYouth &&
      !areArchRivals(state.clubs, userClub.id, p.clubId) &&
      p.marketValue <= Math.max(25_000_000, userClub.transferBudget * 1.15) &&
      p.ca >= Math.max(122, userClub.reputation + 42)
  );
  const prioritized = [
    ...pool.filter((p) => p.position === weakestPos),
    ...pool.filter((p) => p.age <= 22 && p.pa - p.ca >= 18)
  ];

  const picks: Player[] = [];
  const seen = new Set<string>();
  for (const cand of prioritized) {
    if (seen.has(cand.id)) continue;
    seen.add(cand.id);
    picks.push(cand);
    if (picks.length >= 3) break;
  }

  state.scoutReports ??= [];
  for (const pick of picks) {
    pick.scoutProgress = 100;
    state.scoutReports.push(evaluatePlayerScoutReport(state, pick));
  }
}
