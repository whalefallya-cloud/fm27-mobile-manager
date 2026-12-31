import { rng } from './rng';
import { pushTemplatedNews } from './worldMemory';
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
import { displayClubName, displayPlayerName, isEnglish, t } from '../i18n';
import { POSITION_EN, ROLE_EN } from '../i18n/gameLabels';
import { areArchRivals, recruitmentContextLines } from './rivalryAndAgentEngine';
import { getClubScoutRegionBonus, getClubStaffBonuses, regionForCountry } from './staffEngine';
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

const ATTR_LABEL_EN: Record<keyof PlayerAttributes, string> = {
  finishing: 'Finishing',
  longShots: 'Long Shots',
  passing: 'Passing',
  dribbling: 'Dribbling',
  firstTouch: 'First Touch',
  tackling: 'Tackling',
  marking: 'Marking',
  heading: 'Heading',
  crossing: 'Crossing',
  vision: 'Vision',
  decisions: 'Decisions',
  composure: 'Composure',
  positioning: 'Positioning',
  offTheBall: 'Off the Ball',
  workRate: 'Work Rate',
  determination: 'Determination',
  leadership: 'Leadership',
  pace: 'Pace',
  acceleration: 'Acceleration',
  stamina: 'Stamina',
  strength: 'Strength',
  jumping: 'Jumping',
  agility: 'Agility',
  reflexes: 'Reflexes',
  handling: 'Handling'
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

export const SCOUT_REGION_LABELS_EN: Record<ScoutDiscoveryRegion, string> = {
  ALL: 'All Europe',
  ENG: 'England (Premier League / Championship)',
  ESP: 'Spain (La Liga / Segunda)',
  ITA: 'Italy (Serie A / Serie B)',
  GER: 'Germany (Bundesliga / 2. Bundesliga)',
  FRA: 'France (Ligue 1 / Ligue 2)',
  NED_POR: 'Netherlands & Portugal (Eredivisie / Primeira Liga)',
  OTHER_EURO: 'Rest of Europe'
};

export const SCOUT_PROFILE_LABELS: Record<ScoutDiscoveryProfile, string> = {
  all: '全能均衡筛选',
  prime: '即战力核心 (22-29岁)',
  wonderkid: '高潜妖人新星 (≤22岁)',
  bargain: '高性价比 / 合同临期',
  loan: '可租借补强目标'
};

export const SCOUT_PROFILE_LABELS_EN: Record<ScoutDiscoveryProfile, string> = {
  all: 'Balanced Search',
  prime: 'First-Team Ready (22–29)',
  wonderkid: 'Wonderkids (≤22)',
  bargain: 'Bargains / Expiring Contracts',
  loan: 'Loan Targets'
};

function scoutRegionLabel(region: ScoutDiscoveryRegion): string {
  return isEnglish() ? SCOUT_REGION_LABELS_EN[region] : SCOUT_REGION_LABELS[region];
}

function scoutProfileLabel(profile: ScoutDiscoveryProfile): string {
  return isEnglish() ? SCOUT_PROFILE_LABELS_EN[profile] : SCOUT_PROFILE_LABELS[profile];
}

function attrLabel(key: keyof PlayerAttributes): string {
  return isEnglish() ? ATTR_LABEL_EN[key] : ATTR_LABEL_ZH[key];
}

function localPosLabel(pos: Position): string {
  return isEnglish() ? POSITION_EN[pos] : positionLabel(pos);
}

function localRoleLabel(role: NonNullable<Player['primaryRole']>): string {
  return isEnglish() ? ROLE_EN[role] : getDetailedRoleLabel(role);
}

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
    const attrsZh = topAttrs.map((a) => `${ATTR_LABEL_ZH[a.key]}(${a.val})`).join('、');
    const attrsEn = topAttrs.map((a) => `${attrLabel(a.key)} (${a.val})`).join(', ');
    strengths.push(
      t(
        `核心技术优势：${attrsZh}，${
          player.primaryRole ? `踢「${getDetailedRoleLabel(player.primaryRole)}」具备较高比赛统治力` : '个人特征鲜明'
        }`,
        `Key strengths: ${attrsEn}. ${
          player.primaryRole ? `Projects strong match impact as a ${localRoleLabel(player.primaryRole)}.` : 'Distinct individual profile.'
        }`
      )
    );
  } else {
    strengths.push(
      t(
        `综合素质较为均衡，突出能力为 ${ATTR_LABEL_ZH[sortedAttrs[0].key]}(${sortedAttrs[0].val})`,
        `Well-rounded profile, led by ${attrLabel(sortedAttrs[0].key)} (${sortedAttrs[0].val}).`
      )
    );
  }

  // 2. Compare directly with best user squad peer at the same position
  let squadComparisonNote = '';
  const bestPeerName = bestPeer ? displayPlayerName(bestPeer) : '';
  if (bestPeer) {
    if (peerDiff >= 8) {
      squadComparisonNote = t(
        `显著强于我队同位置主力 ${bestPeer.name}，到来可直接锁定绝对主力席位`,
        `Clearly ahead of current starter ${bestPeerName}; would walk straight into the starting XI.`
      );
      strengths.push(
        t(
          `阵容上限提升：较队内同位置头号人选 ${bestPeer.name} 明显高出一档`,
          `Squad upgrade: a clear tier above ${bestPeerName} at the same position.`
        )
      );
    } else if (peerDiff >= 0) {
      squadComparisonNote = t(
        `与我队主力 ${bestPeer.name} 实力处于同一水准，可形成高强度良性竞争`,
        `On par with ${bestPeerName}, adding strong competition for the starting spot.`
      );
      strengths.push(
        t(
          `即战力稳定：能够与 ${bestPeer.name} 无缝轮换出战高强度赛事`,
          `Reliable contributor: ready to rotate seamlessly with ${bestPeerName} in big matches.`
        )
      );
    } else if (peerDiff >= -10) {
      squadComparisonNote = t(
        `当前能力略逊于 ${bestPeer.name}，更适合作为重点替补或中长期培养对象`,
        `Currently slightly behind ${bestPeerName}; best suited as a backup or long-term project.`
      );
    } else {
      squadComparisonNote = t(
        `实力与我队一线主力 ${bestPeer.name} 尚有明显差距`,
        `Still well short of first-choice starter ${bestPeerName}.`
      );
      concerns.push(
        t(
          `即战力差距：现阶段难以撼动队内同位置骨干 ${bestPeer.name}`,
          `Ready-now gap: unlikely to displace ${bestPeerName} in the near term.`
        )
      );
    }
  } else {
    squadComparisonNote = t(
      `填补我队「${positionLabel(player.position)}」位置人手短缺`,
      `Fills a depth gap at ${localPosLabel(player.position)}.`
    );
  }

  // 3. Potential headroom, age curve & physical/injury risk checks
  const potGap = Math.max(0, player.pa - player.ca);
  if (player.age <= 22 && potGap >= 16) {
    strengths.push(
      t(
        `高成长空间：年仅 ${player.age} 岁且蕴含显著上限潜力，长远有望成长为顶级核心`,
        `High ceiling: only ${player.age} with substantial upside to develop into a top-class starter.`
      )
    );
  }
  if (player.age >= 31) {
    concerns.push(
      t(
        `年龄与退化提醒：现已 ${player.age} 岁，身体爆发力与转会保值率将逐步下滑`,
        `Age curve warning: at ${player.age}, physical explosiveness and resale value are set to decline.`
      )
    );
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
      t(
        `短板隐患：${weakPhysical.map((w) => `${ATTR_LABEL_ZH[w.key]}(${w.val})`).join('、')} 偏弱，高强度密集赛程下容易暴露短板`,
        `Notable weaknesses: ${weakPhysical.map((w) => `${attrLabel(w.key)} (${w.val})`).join(', ')} may be exposed during congested runs.`
      )
    );
  }
  if ((player.injuryProneness ?? 5) >= 13) {
    concerns.push(
      t(
        '医疗情报提示过往伤病出勤波动偏高，需控制连续首发出场负荷',
        'Medical history flags elevated injury risk; manage consecutive starts carefully.'
      )
    );
  }

  // 4. Contract, market valuation & transfer feasibility
  const { expectedFee } = getClubExpectedValuation(state, player);
  const yearsLeft = Math.max(0, player.contractEndSeason - state.season);
  const isRival = Boolean(player.clubId && areArchRivals(state.clubs, userClub.id, player.clubId));
  const willingness = checkPlayerWillingness(state, player);

  if (player.clubId === null) {
    strengths.push(
      t(
        '自由身免签身份：无需支付俱乐部转会费，可直接推进个人合同谈判',
        'Free agent: no transfer fee required — move straight to contract talks.'
      )
    );
  } else if (yearsLeft <= 1 || player.transferListed) {
    strengths.push(
      player.transferListed
        ? t(
            `母队已将其列入可出售名单，预计 ${formatMoney(expectedFee)} 左右即可展开实质谈判`,
            `Transfer-listed by his club; meaningful talks should start around ${formatMoney(expectedFee)}.`
          )
        : t(
            `合同仅剩 ${yearsLeft} 年进入窗口期，具备极佳的压价谈判筹码`,
            `Only ${yearsLeft} year(s) left on his contract, giving us strong leverage to lower the fee.`
          )
    );
  }

  if (isRival) {
    concerns.push(
      t(
        '德比死敌封锁协议限制：对方俱乐部及球员严词拒绝任何直接转会与租借',
        'Arch-rival blockade: both the club and player flatly rule out any direct transfer or loan.'
      )
    );
  } else if (!willingness.willing) {
    concerns.push(
      t(
        willingness.reason ?? '球员团队当前对我队竞技吸引力或联赛平台有所保留',
        'The player\'s camp currently has reservations about our sporting project or league level.'
      )
    );
  } else if (expectedFee > userClub.transferBudget * 1.15 && player.clubId !== null) {
    concerns.push(
      t(
        `资金压力：预估要价约 ${formatMoney(expectedFee)}，已超出俱乐部现有可支配转会预算`,
        `Budget strain: estimated asking price (~${formatMoney(expectedFee)}) exceeds our available transfer budget.`
      )
    );
  }

  // Squad-need fit & the player's own situation (depth, injuries,
  // expiring cover, minutes, contract clock, budget share) — the
  // "why him, why now" layer, gated on real facts only.
  for (const line of recruitmentContextLines(state, player, expectedFee)) {
    if (/风险|超|坦白说|Honestly|risk|exceeds|concentration/.test(line)) concerns.push(line);
    else strengths.push(line);
  }

  if (concerns.length === 0) {
    concerns.push(
      t(
        '暂无明显战术或纪律短板，报价结构合理即可迅速推进签约',
        'No major tactical or disciplinary red flags; a fair bid should move this deal quickly.'
      )
    );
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
      ? t('强烈推荐（首选引援）· 实力与建队价值俱佳', 'Top Priority · Elite fit and long-term value')
      : grade === 'A'
        ? t('优先关注引进 · 能够有效提升轮换质量', 'Recommended Signing · Clear boost to squad depth')
        : grade === 'B'
          ? t('合格备选目标 · 可视转会窗口与预算相机跟进', 'Solid Alternative · Monitor based on budget and window')
          : grade === 'C'
            ? t('谨慎评估 · 性价比或契合度一般', 'Proceed with Caution · Modest value or fit')
            : isRival || !willingness.willing
              ? t('暂不具备操作可行性 · 建议转寻其他目标', 'Not Feasible Right Now · Focus on other targets')
              : t('不建议引进 · 对当前阵容助力有限', 'Pass · Limited upside for the current squad');

  const headScout =
    Object.values(state.staff).find((s) => s.clubId === userClub.id && s.role === 'chief_scout') ??
    Object.values(state.staff).find((s) => s.clubId === userClub.id && s.role === 'scout');

  return {
    id: uid('srep'),
    playerId: player.id,
    date: state.currentDate,
    scoutName: headScout
      ? displayPlayerName(headScout)
      : t(`${userClub.shortName} 首席球探组`, `${displayClubName(userClub, true)} Chief Scouting Team`),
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
      message: t(
        `当前外出球探挖掘小组已满额（${activeCount}/${maxConcurrent} 组），请待现行任务回报或升级球探网络。`,
        `All scouting teams are currently deployed (${activeCount}/${maxConcurrent}). Wait for a report or upgrade the scouting network.`
      )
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
      message: t(
        `球探专项经费与现金流均不足，无法支付外派考察差旅费 ${formatMoney(tripCost)}。`,
        `Insufficient scouting fund and cash balance to cover the ${formatMoney(tripCost)} travel cost.`
      )
    };
  }

  const bonuses = getClubStaffBonuses(state, userClub.id);
  const regionBonus = getClubScoutRegionBonus(state, userClub.id, opts.region);
  const daysTotal = clamp(
    Math.round(
      7 - userClub.facilities.scoutingLevel * 0.7 - bonuses.scoutingSpeedBonus * 0.04 - (regionBonus.isPrimary ? 2 : regionBonus.matched ? 1 : 0)
    ),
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
    message: t(
      `已派遣球探组前往「${SCOUT_REGION_LABELS[opts.region]}」执行 ${daysTotal} 日专项挖掘！`,
      `Dispatched scouting team to ${scoutRegionLabel(opts.region)} for a ${daysTotal}-day assignment!`
    )
  };
}

export type SquadNeedStatus = 'urgent' | 'watch' | 'solid';
export type SquadNeedReasonCode = 'thin' | 'expiring' | 'aging' | 'weak' | 'solid';

export interface SquadNeedDiagnosis {
  position: Position;
  count: number;
  idealDepth: number;
  starterCount: number;
  starterAvgCA: number;
  benchmarkCA: number;
  expiringCount: number;
  agingCount: number;
  needScore: number; // 0..100
  status: SquadNeedStatus;
  reasons: SquadNeedReasonCode[];
}

/**
 * Diagnoses first-team squad needs per position based on starter strength vs club stature,
 * depth coverage, expiring contracts (<= 1y), and aging players (>= 30y).
 */
export function diagnoseSquadNeeds(state: GameState, clubId?: string): SquadNeedDiagnosis[] {
  const club = state.clubs[clubId ?? state.userClubId];
  if (!club) return [];

  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouth);
  const spec: { pos: Position; starters: number; idealDepth: number }[] = [
    { pos: 'GK', starters: 1, idealDepth: 2 },
    { pos: 'DEF', starters: 4, idealDepth: 7 },
    { pos: 'MID', starters: 3, idealDepth: 6 },
    { pos: 'FWD', starters: 3, idealDepth: 5 }
  ];
  const benchmarkCA = Math.max(108, Math.round(club.reputation + 56));

  return spec.map(({ pos, starters, idealDepth }) => {
    const group = squad.filter((p) => p.position === pos).sort((a, b) => b.ca - a.ca);
    const core = group.slice(0, idealDepth);
    const xi = group.slice(0, starters);
    const starterAvgCA =
      xi.length > 0 ? Math.round(xi.reduce((acc, p) => acc + p.ca, 0) / xi.length) : 0;
    const expiringCount = core.filter((p) => p.contractEndSeason - state.season <= 1).length;
    const agingCount = core.filter((p) => p.age >= 30).length;

    let score = 15;
    const reasons: SquadNeedReasonCode[] = [];

    if (group.length < idealDepth) {
      const gap = idealDepth - group.length;
      score += Math.min(34, gap * 14);
      reasons.push('thin');
    }
    if (starterAvgCA < benchmarkCA - 3 || xi.length < starters) {
      const deficit = Math.max(4, benchmarkCA - starterAvgCA);
      score += Math.min(30, Math.round(deficit * 1.9));
      reasons.push('weak');
    }
    if (expiringCount > 0) {
      score += Math.min(24, expiringCount * 11);
      reasons.push('expiring');
    }
    if (agingCount >= (pos === 'GK' ? 1 : 2) || (pos !== 'GK' && agingCount >= 1 && agingCount / Math.max(1, core.length) >= 0.35)) {
      score += Math.min(18, agingCount * 8);
      reasons.push('aging');
    }

    const needScore = clamp(Math.round(score), 10, 99);
    const status: SquadNeedStatus =
      needScore >= 58 ? 'urgent' : needScore >= 28 || reasons.length > 0 ? 'watch' : 'solid';
    if (reasons.length === 0) reasons.push('solid');

    return {
      position: pos,
      count: group.length,
      idealDepth,
      starterCount: xi.length,
      starterAvgCA,
      benchmarkCA,
      expiringCount,
      agingCount,
      needScore,
      status,
      reasons
    };
  });
}

function executeDiscoveryResults(state: GameState, task: ScoutDiscoveryAssignment): Player[] {
  const userClub = state.clubs[state.userClubId];
  const needs = diagnoseSquadNeeds(state, userClub.id);
  const needByPos = Object.fromEntries(needs.map((n) => [n.position, n])) as Record<
    Position,
    SquadNeedDiagnosis
  >;

  const realisticClubBudget = Math.max(12_000_000, userClub.transferBudget * 1.15);
  const budgetCap = task.maxBudget > 0 ? task.maxBudget : realisticClubBudget;

  const pool = Object.values(state.players).filter((p) => {
    if (p.clubId === userClub.id) return false;
    if (p.clubId && areArchRivals(state.clubs, userClub.id, p.clubId)) return false;
    if (task.position !== 'ALL' && p.position !== task.position) return false;
    if (p.clubId && !clubMatchesRegion(state, p.clubId, task.region)) return false;
    if (!p.clubId && task.region !== 'ALL' && task.profile !== 'bargain') return false;

    // Never waste scouting slots on players who outright refuse to join our club/tier
    const will = checkPlayerWillingness(state, p);
    if (!will.willing) return false;

    const yearsLeft = Math.max(0, p.contractEndSeason - state.season);
    const isFlexibleDeal =
      p.clubId === null || p.transferListed || yearsLeft <= 1 || task.profile === 'loan';
    const effectiveCap =
      task.maxBudget > 0
        ? budgetCap * 1.15
        : isFlexibleDeal
          ? budgetCap * 1.35
          : budgetCap;
    if (p.clubId !== null && p.marketValue > effectiveCap) return false;

    if (task.profile === 'prime') {
      if (p.isYouth || p.age < 22 || p.age > 29) return false;
    } else if (task.profile === 'wonderkid') {
      if (p.age > 22) return false;
    } else if (task.profile === 'bargain') {
      if (p.clubId !== null && !p.transferListed && yearsLeft > 1) return false;
    } else if (task.profile === 'loan') {
      if (!p.clubId || p.age > 25 || (!p.loanListed && p.ca >= 162)) return false;
    }
    return p.ca >= Math.max(105, userClub.reputation + 28);
  });

  // Shuffle so smaller/newer leagues are represented fairly alongside top-5 clubs
  const shuffledPool = [...pool];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffledPool[i];
    shuffledPool[i] = shuffledPool[j];
    shuffledPool[j] = tmp;
  }

  const ranked = shuffledPool
    .slice(0, 220)
    .map((p) => {
      const rep = evaluatePlayerScoutReport(state, p, task.id);
      const needScore = needByPos[p.position]?.needScore ?? 25;
      const pCountry = p.clubId ? state.clubs[p.clubId]?.country : p.nationality;
      const rBonus = getClubScoutRegionBonus(state, userClub.id, regionForCountry(pCountry));
      const rankScore =
        rep.priorityScore + needScore * 0.22 + (rBonus.isPrimary ? 8 : rBonus.matched ? 4 : 0);
      return { p, rep, rankScore };
    })
    .sort((a, b) => b.rankScore - a.rankScore);

  // Enforce diversity (max 1 per seller club, max 2 per position when searching ALL) and prefer >= C grade
  const pickPass = (allowD: boolean) => {
    const picks: typeof ranked = [];
    const clubCounts = new Map<string, number>();
    const posCounts = new Map<Position, number>();
    for (const item of ranked) {
      if (picks.length >= 5) break;
      if (!allowD && item.rep.grade === 'D') continue;
      if (item.p.clubId) {
        const cc = clubCounts.get(item.p.clubId) ?? 0;
        if (cc >= 1) continue;
      }
      if (task.position === 'ALL') {
        const pc = posCounts.get(item.p.position) ?? 0;
        if (pc >= 2) continue;
      }
      picks.push(item);
      if (item.p.clubId) clubCounts.set(item.p.clubId, (clubCounts.get(item.p.clubId) ?? 0) + 1);
      posCounts.set(item.p.position, (posCounts.get(item.p.position) ?? 0) + 1);
    }
    return picks;
  };

  let scored = pickPass(false);
  if (scored.length < 3) scored = pickPass(true);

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
      const pCountry = p.clubId ? state.clubs[p.clubId]?.country : p.nationality;
      const rBonus = getClubScoutRegionBonus(state, userClub.id, regionForCountry(pCountry));
      const gain = Math.round(dailySpeed * rBonus.speedMult);
      p.scoutProgress = clamp(p.scoutProgress + gain, 0, 100);
      if (p.scoutProgress >= 100) {
        const rep = evaluatePlayerScoutReport(state, p);
        state.scoutReports = [
          rep,
          ...state.scoutReports.filter((r) => r.playerId !== p.id)
        ].slice(0, 80);

        const pClub = p.clubId ? state.clubs[p.clubId] : null;
        const pNameEn = displayPlayerName(p);
        const pClubZh = pClub?.shortName ?? '自由身';
        const pClubEn = pClub ? displayClubName(pClub, true) : 'Free Agent';
        pushTemplatedNews(state, {
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `🔍 球探报告完成 [${rep.grade}级·${rep.priorityScore}分]：${p.name}`,
            `🔍 Scout Report [${rep.grade} · ${rep.priorityScore}]: ${pNameEn}`
          ),
          subtitle: t(
            `${rep.headlineVerdict} · ${pClubZh} · 参考价 ${formatMoney(rep.recommendedMaxBid)}`,
            `${rep.headlineVerdict} · ${pClubEn} · Est. ${formatMoney(rep.recommendedMaxBid)}`
          ),
          senderName: rep.scoutName,
          senderRole: t('首席球探深度评估', 'Chief Scout Dossier'),
          body: t(
            `${p.name}（${p.age}岁 ${positionLabel(p.position)}，估值 ${formatMoney(p.marketValue)}）的球探考察已全面完成。结论先行：${rep.headlineVerdict}。`,
            `Full scouting report on ${pNameEn} (${p.age}yo ${localPosLabel(p.position)}, value ${formatMoney(p.marketValue)}) is complete. Verdict first: ${rep.headlineVerdict}.`
          ),
          paragraphs: [
            t(
              `评估结论：推荐等级 ${rep.grade} 级（优先级 ${rep.priorityScore}/100）—— ${rep.squadComparisonNote}。`,
              `Verdict: Grade ${rep.grade} (Priority ${rep.priorityScore}/100) — ${rep.squadComparisonNote}`
            ),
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
          actionLabel: t('查看完整球探推荐报告', 'View Full Scout Report')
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
      const topSummaryZh = found
        .slice(0, 3)
        .map((fp) => {
          const r = state.scoutReports?.find((sr) => sr.playerId === fp.id);
          return `${fp.name}(${r?.grade ?? 'B'}级)`;
        })
        .join('、');
      const topSummaryEn = found
        .slice(0, 3)
        .map((fp) => {
          const r = state.scoutReports?.find((sr) => sr.playerId === fp.id);
          return `${displayPlayerName(fp)} (${r?.grade ?? 'B'})`;
        })
        .join(', ');
      pushTemplatedNews(state, {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `🧭 球探组挖掘回报：在「${SCOUT_REGION_LABELS[task.region]}」锁定 ${found.length} 名候选`,
          `🧭 Scouting Update: ${found.length} Targets Found in ${scoutRegionLabel(task.region)}`
        ),
        subtitle:
          found.length > 0
            ? t(`重点推荐：${topSummaryZh}`, `Top picks: ${topSummaryEn}`)
            : t('未检索到符合条件的球员', 'No matching players found'),
        senderName: t(`${userClub.shortName} 球探网络`, `${displayClubName(userClub, true)} Scouting Network`),
        senderRole: t('外派球探简报', 'Regional Assignment Briefing'),
        body:
          found.length > 0
            ? t(
                `外派小组已完成「${SCOUT_PROFILE_LABELS[task.profile]}」专项摸排，共筛选并彻底探明 ${found.length} 名推荐人选：${topSummaryZh}，具体推荐理由与对比评分已送达球探报告中心。`,
                `Our scouts have completed the "${scoutProfileLabel(task.profile)}" sweep and fully scouted ${found.length} candidates: ${topSummaryEn}. Full dossiers and squad comparisons are now in the Scouting Center.`
              )
            : t(
                `外派小组在「${SCOUT_REGION_LABELS[task.region]}」未能筛出满足当前预算与条件的目标，建议适当放宽预算或更换考察赛区。`,
                `Our scouts found no players in ${scoutRegionLabel(task.region)} matching your budget and filters. Try widening your budget or selecting another region.`
              ),
        paragraphs:
          found.length > 0
            ? recruitmentContextLines(state, found[0], found[0].marketValue).map((line) =>
                t(`头号推荐 ${found[0].name}：${line}`, `Top pick ${displayPlayerName(found[0])}: ${line}`)
              )
            : undefined,
        relatedPlayerIds: found.map((x) => x.id),
        category: 'scouting',
        read: false,
        actionTab: 'transfers',
        actionSubTab: 'scouting',
        actionLabel: t('查阅球探挖掘名录', 'Open Scouting Shortlist')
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

  const needs = diagnoseSquadNeeds(state, userClub.id).sort((a, b) => b.needScore - a.needScore);
  const topNeedPositions = new Set<Position>(needs.slice(0, 2).map((n) => n.position));
  const affordableCap = Math.max(15_000_000, userClub.transferBudget * 1.15);

  const pool = Object.values(state.players).filter((p) => {
    if (!p.clubId || p.clubId === userClub.id || p.isYouth) return false;
    if (areArchRivals(state.clubs, userClub.id, p.clubId)) return false;
    if (p.marketValue > affordableCap) return false;
    if (p.ca < Math.max(118, userClub.reputation + 40)) return false;
    return checkPlayerWillingness(state, p).willing;
  });

  const prioritized = [
    ...pool.filter((p) => topNeedPositions.has(p.position)),
    ...pool.filter((p) => p.age <= 22 && p.pa - p.ca >= 18)
  ];

  const picks: { p: Player; rep: ScoutReport }[] = [];
  const seenPlayers = new Set<string>();
  const seenClubs = new Set<string>();
  for (const cand of prioritized) {
    if (seenPlayers.has(cand.id)) continue;
    if (cand.clubId && seenClubs.has(cand.clubId)) continue;
    const rep = evaluatePlayerScoutReport(state, cand);
    if (rep.grade === 'D') continue;
    seenPlayers.add(cand.id);
    if (cand.clubId) seenClubs.add(cand.clubId);
    picks.push({ p: cand, rep });
    if (picks.length >= 3) break;
  }

  state.scoutReports ??= [];
  for (const { p, rep } of picks) {
    p.scoutProgress = 100;
    state.scoutReports.push(rep);
  }
}
