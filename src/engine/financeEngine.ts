import type { Club, ClubCommercialState, ClubSponsorshipDeal, GameState } from '../types/game';
import { addDays, clamp, formatMoney, uid } from './utils';
import { displayClubName, getLanguage, t } from '../i18n';
import { displayStadium } from '../i18n/gameLabels';

const SPONSOR_NAME_EN: Record<string, string> = {
  sp_sleeve_local: 'EuroEnergy Battery Partner',
  sp_sleeve_fintech: 'SkyBridge Global Payments',
  sp_sleeve_ai: 'DeepFlow Sports AI',
  sp_stadium_drink: 'Nordic Sport Hydration',
  sp_stadium_auto: 'Vortex Luxury EV',
  sp_stadium_airline: 'Emirates Horizon Airlines',
  sp_shirt_elite: 'Apex Global Principal Partner',
  sp_shirt_legend: 'Titan Sovereign Legend Partner'
};

const CAMPAIGN_NAME_EN: Record<string, string> = {
  digital_media: 'Global Social Media & Player Docuseries',
  youth_brand_doc: 'Academy Star-Making IP Campaign',
  vip_hospitality: 'Matchday VIP Suites & Legends Night',
  legends_match: 'International Legends Charity Match',
  global_ecommerce: 'Global Cross-Border Fan Merch Rollout',
  asian_tour: 'International Commercial Tour Pop-Up'
};

const STADIUM_PLAN_EN: Record<string, string> = {
  small: 'Local Stand Expansion',
  medium: 'Double-Tier New Stand',
  major: 'Flagship Stadium Renovation'
};

const MERCH_TIER_EN: Record<number, string> = {
  1: 'Lv.1 Official Stadium Store',
  2: 'Lv.2 Euro Flagship Retail',
  3: 'Lv.3 Global E-Commerce Empire'
};

const sponsorNameLoc = (zhName: string): string => {
  const tpl = SPONSOR_TEMPLATES.find((s) => s.sponsorName === zhName);
  return tpl ? t(zhName, SPONSOR_NAME_EN[tpl.id] ?? zhName) : zhName;
};

const stadiumPlanLabelLoc = (zhLabel: string): string => {
  const plan = STADIUM_EXPANSION_PLANS.find((p) => p.label === zhLabel);
  return plan ? t(zhLabel, STADIUM_PLAN_EN[plan.id] ?? zhLabel) : zhLabel;
};

export interface AvailableSponsorTemplate {
  id: string;
  slot: ClubSponsorshipDeal['slot'];
  sponsorName: string;
  minInfluence: number;
  baseWeeklyIncome: number;
  winBonus: number;
  years: number;
  desc: string;
}

export const SPONSOR_TEMPLATES: AvailableSponsorTemplate[] = [
  {
    id: 'sp_sleeve_local',
    slot: 'sleeve',
    sponsorName: '欧陆能源电池伙伴',
    minInfluence: 30,
    baseWeeklyIncome: 110_000,
    winBonus: 25_000,
    years: 2,
    desc: '稳健工业品牌衣袖广告合约，门槛低、胜场额外发奖金。'
  },
  {
    id: 'sp_sleeve_fintech',
    slot: 'sleeve',
    sponsorName: 'SkyBridge 全球数字支付',
    minInfluence: 60,
    baseWeeklyIncome: 240_000,
    winBonus: 55_000,
    years: 2,
    desc: '高影响力俱乐部专属金融赞助，极大充盈日常运营基金。'
  },
  {
    id: 'sp_sleeve_ai',
    slot: 'sleeve',
    sponsorName: 'DeepFlow 运动智能科技',
    minInfluence: 78,
    baseWeeklyIncome: 380_000,
    winBonus: 85_000,
    years: 3,
    desc: '顶级豪门高额数字衣袖主赞助，商业影响力 ≥ 78 可谈判签约。'
  },
  {
    id: 'sp_stadium_drink',
    slot: 'stadium',
    sponsorName: 'Nordic Sport 运动饮料',
    minInfluence: 38,
    baseWeeklyIncome: 145_000,
    winBonus: 30_000,
    years: 2,
    desc: '覆盖训练基地饮水与赛场边栏 LED 看板合作。'
  },
  {
    id: 'sp_stadium_auto',
    slot: 'stadium',
    sponsorName: 'Vortex 豪华电动超跑',
    minInfluence: 68,
    baseWeeklyIncome: 310_000,
    winBonus: 70_000,
    years: 3,
    desc: '欧洲汽车巨头球场官方座驾合作伙伴。'
  },
  {
    id: 'sp_stadium_airline',
    slot: 'stadium',
    sponsorName: 'Emirates Horizon 国际航空',
    minInfluence: 84,
    baseWeeklyIncome: 520_000,
    winBonus: 120_000,
    years: 3,
    desc: '全球超级航空旗舰冠名赞助，仅限世界级豪门解锁！'
  },
  {
    id: 'sp_shirt_elite',
    slot: 'shirt',
    sponsorName: 'Apex Global 全球主胸前赞助',
    minInfluence: 74,
    baseWeeklyIncome: 680_000,
    winBonus: 140_000,
    years: 3,
    desc: '替代现有基础胸前广告，跃升商业版图（要求商业影响力 ≥ 74）。'
  },
  {
    id: 'sp_shirt_legend',
    slot: 'shirt',
    sponsorName: 'Titan Sovereign 传奇主赞助',
    minInfluence: 88,
    baseWeeklyIncome: 1_150_000,
    winBonus: 240_000,
    years: 4,
    desc: '足坛最顶级的胸前金主合约（要求影响力 ≥ 88），彻底拉开财政代差！'
  }
];

export const COMMERCIAL_CAMPAIGNS: {
  id: 'asian_tour' | 'digital_media' | 'vip_hospitality' | 'global_ecommerce' | 'youth_brand_doc' | 'legends_match';
  name: string;
  cost: number;
  influenceGain: number;
  repGain: number;
  desc: string;
}[] = [
  {
    id: 'digital_media',
    name: '全球社媒矩阵与球星纪录片营销',
    cost: 600_000,
    influenceGain: 4,
    repGain: 1,
    desc: '花费 €60万打造幕后花絮，稳定提升俱乐部国际影响力 +4。'
  },
  {
    id: 'youth_brand_doc',
    name: '青训造星纪实 IP 联合宣发',
    cost: 850_000,
    influenceGain: 5,
    repGain: 1,
    desc: '打造俱乐部青训文化名片，吸引全球年轻球迷关注并提升影响力 +5。'
  },
  {
    id: 'vip_hospitality',
    name: '主场 VIP 商务包厢与名宿之夜',
    cost: 1_400_000,
    influenceGain: 7,
    repGain: 1,
    desc: '投入 €140万升级包厢招待赞助商，快速拔高商业影响力 +7。'
  },
  {
    id: 'legends_match',
    name: '国际元老传奇慈善邀请赛',
    cost: 1_900_000,
    influenceGain: 8,
    repGain: 1,
    desc: '集结俱乐部历史名宿举办全球转播纪念赛，大幅提振商业声望与球迷凝聚力。'
  },
  {
    id: 'global_ecommerce',
    name: '多语种跨境球迷商城出海计划',
    cost: 2_300_000,
    influenceGain: 10,
    repGain: 1,
    desc: '布局亚洲/北美/拉美直邮球衣渠道，长期夯实俱乐部全球影响力 +10。'
  },
  {
    id: 'asian_tour',
    name: '国际商业巡回品牌快闪活动',
    cost: 2_800_000,
    influenceGain: 12,
    repGain: 2,
    desc: '斥资 €280万开拓海外商业市场，俱乐部影响力暴涨 +12！'
  }
];

export const STADIUM_EXPANSION_PLANS = [
  { id: 'small' as const, label: '看台局部加座扩容', addSeats: 5_000, cost: 18_000_000, days: 45 },
  { id: 'medium' as const, label: '双层新看台扩建工程', addSeats: 10_000, cost: 34_000_000, days: 75 },
  { id: 'major' as const, label: '旗舰级全封闭球场翻新', addSeats: 18_000, cost: 58_000_000, days: 105 }
];

export const MERCHANDISE_TIERS = [
  { tier: 1, label: 'Lv.1 主场实体官方店', cost: 0, mult: 1.0 },
  { tier: 2, label: 'Lv.2 欧陆联名旗舰矩阵', cost: 6_500_000, mult: 1.45 },
  { tier: 3, label: 'Lv.3 全球跨境电商帝国', cost: 15_000_000, mult: 2.0 }
];

export function getFairTicketPrice(leagueId: string): number {
  switch (leagueId) {
    case 'premier_league':
      return 65;
    case 'la_liga':
    case 'bundesliga':
    case 'serie_a':
    case 'ligue_1':
      return 48;
    case 'eredivisie':
    case 'primeira_liga':
      return 34;
    case 'saudi_pro_league':
      return 30;
    case 'super_lig':
    case 'pro_league':
    case 'scottish_prem':
    case 'austrian_bl':
    case 'swiss_super':
      return 28;
    default:
      return 24;
  }
}

export function ensureClubCommercial(club: Club): ClubCommercialState {
  club.commercial ??= {
    ticketPriceEur: getFairTicketPrice(club.leagueId),
    jerseyPriceEur: 85,
    fanSatisfaction: clamp(Math.round(62 + (club.reputation - 60) * 0.6), 45, 92),
    merchandiseTier: club.reputation >= 88 ? 2 : 1
  };
  return club.commercial;
}

export function computeAttendanceRate(club: Club): number {
  const com = ensureClubCommercial(club);
  const fair = getFairTicketPrice(club.leagueId);
  const priceRatio = com.ticketPriceEur / Math.max(10, fair);
  // Elasticity: fair price ~1.0 -> normal demand; high price hurts attendance steeply
  const priceImpact = priceRatio <= 1 ? (1 - priceRatio) * 0.22 : -(priceRatio - 1) * 0.48;
  const repBase = clamp(0.68 + (club.reputation - 60) * 0.006, 0.55, 0.96);
  const fanImpact = (com.fanSatisfaction - 70) * 0.004;
  return clamp(repBase + priceImpact + fanImpact, 0.35, 1.0);
}

export function computeWeeklyCommercialRevenue(club: Club): {
  attendanceRate: number;
  ticketIncome: number;
  merchIncome: number;
} {
  const com = ensureClubCommercial(club);
  const attendanceRate = computeAttendanceRate(club);
  // Amortized weekly matchday ticket revenue (~1 home match every 2 weeks)
  const ticketIncome =
    Math.round((club.stadiumCapacity * attendanceRate * com.ticketPriceEur * 0.45) / 1000) * 1000;

  const influence = club.influence ?? club.reputation;
  const jerseyRatio = com.jerseyPriceEur / 85;
  const merchDemand = jerseyRatio <= 1 ? 1 + (1 - jerseyRatio) * 0.35 : Math.max(0.32, 1 - (jerseyRatio - 1) * 0.72);
  const tierInfo = MERCHANDISE_TIERS.find((tier) => tier.tier === com.merchandiseTier) ?? MERCHANDISE_TIERS[0];
  const merchIncome =
    Math.round((influence * 2_200 * merchDemand * tierInfo.mult * jerseyRatio) / 1000) * 1000;

  return { attendanceRate, ticketIncome, merchIncome };
}

export function setClubCommercialPricing(
  state: GameState,
  ticketPriceEur: number,
  jerseyPriceEur: number
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const com = ensureClubCommercial(club);
  const fair = getFairTicketPrice(club.leagueId);
  const prevTicket = com.ticketPriceEur;
  const prevJersey = com.jerseyPriceEur;

  com.ticketPriceEur = clamp(Math.round(ticketPriceEur), 15, 140);
  com.jerseyPriceEur = clamp(Math.round(jerseyPriceEur), 40, 160);

  const deltaSat =
    Math.round(((prevTicket - com.ticketPriceEur) / Math.max(10, fair)) * 10) +
    Math.round(((prevJersey - com.jerseyPriceEur) / 85) * 6);
  if (deltaSat !== 0) {
    com.fanSatisfaction = clamp(com.fanSatisfaction + deltaSat, 20, 100);
  }
  const rev = computeWeeklyCommercialRevenue(club);
  return {
    ok: true,
    message: t(
      `定价已生效：球票 €${com.ticketPriceEur}（预计上座率 ${Math.round(rev.attendanceRate * 100)}%）、球衣 €${com.jerseyPriceEur}，预计周商业门票收入 ${formatMoney(rev.ticketIncome + rev.merchIncome)}。`,
      `Pricing updated: Tickets €${com.ticketPriceEur} (est. attendance ${Math.round(rev.attendanceRate * 100)}%), Jerseys €${com.jerseyPriceEur}. Projected weekly matchday & merch revenue: ${formatMoney(rev.ticketIncome + rev.merchIncome)}.`
    )
  };
}

export function startStadiumExpansion(
  state: GameState,
  planId: 'small' | 'medium' | 'major'
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const com = ensureClubCommercial(club);
  if (com.stadiumExpansion) {
    return {
      ok: false,
      message: t(
        `球场正在施工扩建中（+${com.stadiumExpansion.addSeats.toLocaleString('zh-CN')} 座，预计 ${com.stadiumExpansion.finishDate} 竣工）。`,
        `Stadium expansion is already underway (+${com.stadiumExpansion.addSeats.toLocaleString('en-US')} seats, est. completion ${com.stadiumExpansion.finishDate}).`
      )
    };
  }
  const plan = STADIUM_EXPANSION_PLANS.find((p) => p.id === planId);
  if (!plan) return { ok: false, message: t('无效扩建方案。', 'Invalid expansion plan.') };
  if (club.balance < plan.cost) {
    return {
      ok: false,
      message: t(
        `俱乐部现金余额不足，需要 ${formatMoney(plan.cost)} 启动扩建。`,
        `Insufficient cash balance. ${formatMoney(plan.cost)} is required to begin expansion.`
      )
    };
  }

  club.balance -= plan.cost;
  const finishDate = addDays(state.currentDate, plan.days);
  const planLabelEn = STADIUM_PLAN_EN[plan.id] ?? plan.label;
  const stadiumEn = displayStadium(club.stadiumName, 'en');
  com.stadiumExpansion = {
    addSeats: plan.addSeats,
    cost: plan.cost,
    finishDate,
    label: plan.label
  };
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'facility',
    description: t(
      `启动球场扩建：${plan.label} (+${plan.addSeats.toLocaleString('zh-CN')}座)`,
      `Stadium expansion started: ${planLabelEn} (+${plan.addSeats.toLocaleString('en-US')} seats)`
    ),
    amount: -plan.cost
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `🏗️ 球场扩建动工：${club.stadiumName} 新增 ${plan.addSeats.toLocaleString('zh-CN')} 座`,
      `🏗️ Expansion Underway: ${stadiumEn} Adding ${plan.addSeats.toLocaleString('en-US')} Seats`
    ),
    subtitle: t(`预计 ${finishDate} 竣工启用`, `Est. completion: ${finishDate}`),
    senderName: t(`${club.shortName} 基础设施委员会`, `${displayClubName(club, true)} Infrastructure Committee`),
    senderRole: t('场馆扩建简报', 'Stadium Expansion Brief'),
    body: t(
      `${club.name} 已斥资 ${formatMoney(plan.cost)} 启动「${plan.label}」工程。竣工后主场容量将永久增至 ${(club.stadiumCapacity + plan.addSeats).toLocaleString('zh-CN')} 人，并显著拉高每轮比赛日门票收入上限！`,
      `${displayClubName(club)} has committed ${formatMoney(plan.cost)} to the "${planLabelEn}" project. Once finished, home capacity will permanently rise to ${(club.stadiumCapacity + plan.addSeats).toLocaleString('en-US')}, boosting matchday ticket revenue potential.`
    ),
    relatedClubIds: [club.id],
    category: 'finance',
    importance: 'breaking',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'finance',
    actionLabel: t('查看球场与商业进度', 'View Stadium & Commercial')
  });

  return {
    ok: true,
    message: t(
      `球场扩建已动工！预计 ${finishDate} 竣工扩容 +${plan.addSeats.toLocaleString('zh-CN')} 座。`,
      `Stadium expansion started! Est. completion ${finishDate} (+${plan.addSeats.toLocaleString('en-US')} seats).`
    )
  };
}

export function upgradeMerchandiseEmpire(state: GameState): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const com = ensureClubCommercial(club);
  const nextTier = MERCHANDISE_TIERS.find((tier) => tier.tier === com.merchandiseTier + 1);
  if (!nextTier) {
    return {
      ok: false,
      message: t('俱乐部周边电商体系已达最高 Lv.3 满级！', 'Club merchandise & e-commerce network is already at max Lv.3!')
    };
  }
  const nextLabelEn = MERCH_TIER_EN[nextTier.tier] ?? nextTier.label;
  if (club.balance < nextTier.cost) {
    return {
      ok: false,
      message: t(
        `现金余额不足，升级「${nextTier.label}」需 ${formatMoney(nextTier.cost)}。`,
        `Insufficient cash balance. Upgrading to "${nextLabelEn}" costs ${formatMoney(nextTier.cost)}.`
      )
    };
  }

  club.balance -= nextTier.cost;
  com.merchandiseTier = nextTier.tier;
  club.influence = clamp((club.influence ?? club.reputation) + 5, 10, 100);
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'sponsor',
    description: t(`商业版图升级：${nextTier.label}`, `Merchandise upgrade: ${nextLabelEn}`),
    amount: -nextTier.cost
  });
  return {
    ok: true,
    message: t(
      `商业版图已升级至「${nextTier.label}」！球衣周边收入倍率提升至 ${nextTier.mult}x，全球影响力 +5！`,
      `Commercial retail upgraded to "${nextLabelEn}"! Merch revenue multiplier is now ${nextTier.mult}x and Global Influence +5.`
    )
  };
}

export function resolveStadiumExpansions(state: GameState): void {
  for (const club of Object.values(state.clubs)) {
    const exp = club.commercial?.stadiumExpansion;
    if (!exp || state.currentDate < exp.finishDate) continue;
    club.stadiumCapacity += exp.addSeats;
    club.facilities.stadiumLevel = clamp(club.facilities.stadiumLevel + 1, 1, 5);
    club.influence = clamp((club.influence ?? club.reputation) + 3, 10, 100);
    if (club.commercial) {
      club.commercial.fanSatisfaction = clamp(club.commercial.fanSatisfaction + 6, 0, 100);
      club.commercial.stadiumExpansion = undefined;
    }
    if (club.id === state.userClubId) {
      const stadiumEn = displayStadium(club.stadiumName, getLanguage());
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `🎉 主场扩建竣工：${club.stadiumName} 容量突破 ${club.stadiumCapacity.toLocaleString('zh-CN')} 人！`,
          `🎉 Expansion Complete: ${stadiumEn} Reaches ${club.stadiumCapacity.toLocaleString('en-US')} Capacity!`
        ),
        subtitle: t(
          `新增 ${exp.addSeats.toLocaleString('zh-CN')} 个座位 · 全球影响力 +3`,
          `+${exp.addSeats.toLocaleString('en-US')} new seats · Global Influence +3`
        ),
        senderName: t(`${club.shortName} 俱乐部官方`, `${displayClubName(club, true)} Official`),
        senderRole: t('场馆竣工公告', 'Stadium Completion Notice'),
        body: t(
          `历时数周施工，${club.stadiumName} 扩建工程正式交付使用！主场容量现已达 ${club.stadiumCapacity.toLocaleString('zh-CN')} 座，球迷满意度与比赛日票房天花板全面跃升！`,
          `Following weeks of construction, the ${stadiumEn} expansion (${stadiumPlanLabelLoc(exp.label)}) is now open! Capacity stands at ${club.stadiumCapacity.toLocaleString('en-US')}, lifting fan satisfaction and matchday gate revenue.`
        ),
        relatedClubIds: [club.id],
        category: 'finance',
        importance: 'breaking',
        read: false
      });
    }
  }
}

export const CAMPAIGN_COOLDOWN_DAYS = 120;

export function getLeagueCommercialMultiplier(leagueId: string): number {
  switch (leagueId) {
    case 'premier_league':
      return 1.0;
    case 'la_liga':
    case 'bundesliga':
      return 0.78;
    case 'serie_a':
    case 'ligue_1':
      return 0.65;
    case 'eredivisie':
    case 'primeira_liga':
      return 0.38;
    case 'saudi_pro_league':
      return 0.55;
    case 'super_lig':
    case 'pro_league':
      return 0.32;
    case 'scottish_prem':
    case 'austrian_bl':
    case 'swiss_super':
      return 0.26;
    default:
      return 0.24;
  }
}

export function getSeasonalTransferAllocationCap(club: { leagueId: string; reputation: number }): number {
  const mult = getLeagueCommercialMultiplier(club.leagueId);
  const repScale = 0.75 + Math.max(0, club.reputation - 60) * 0.015;
  return Math.round((50_000_000 * mult * repScale) / 500_000) * 500_000;
}

function diffDaysUTC(fromIso: string, toIso: string): number {
  const a = Date.parse(fromIso);
  const b = Date.parse(toIso);
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.floor((b - a) / 86_400_000);
}

export function signClubSponsorDeal(
  state: GameState,
  templateId: string
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const tpl = SPONSOR_TEMPLATES.find((s) => s.id === templateId);
  if (!tpl) return { ok: false, message: t('未找到该赞助合约模板。', 'Sponsorship deal template not found.') };
  const spNameEn = SPONSOR_NAME_EN[tpl.id] ?? tpl.sponsorName;

  const influence = club.influence ?? club.reputation;
  if (influence < tpl.minInfluence) {
    return {
      ok: false,
      message: t(
        `${tpl.sponsorName} 要求俱乐部商业影响力达到 ${tpl.minInfluence}（当前 ${influence}），请通过赢球或商业推广提升！`,
        `${spNameEn} requires Commercial Influence ${tpl.minInfluence} (currently ${influence}). Win matches or run commercial campaigns to raise it.`
      )
    };
  }

  const leagueMult = getLeagueCommercialMultiplier(club.leagueId);
  const finBonus = 1 + Math.max(0, (state.manager.attributes.financialAcumen ?? 10) - 10) * 0.03;
  const finalWeekly = Math.max(
    15_000,
    Math.round((tpl.baseWeeklyIncome * leagueMult * finBonus) / 5000) * 5000
  );
  const finalWinBonus = Math.max(
    5_000,
    Math.round((tpl.winBonus * leagueMult) / 5000) * 5000
  );

  club.sponsorships ??= [];
  const existingIdx = club.sponsorships.findIndex((d) => d.slot === tpl.slot);
  if (existingIdx !== -1 && club.sponsorships[existingIdx].weeklyIncome >= finalWeekly) {
    return {
      ok: false,
      message: t(
        '当前同位置赞助商回报已高于或等于该报价。',
        'Your current sponsor for this slot already pays at least as much.'
      )
    };
  }

  const deal: ClubSponsorshipDeal = {
    id: uid('sp'),
    slot: tpl.slot,
    sponsorName: tpl.sponsorName,
    weeklyIncome: finalWeekly,
    winBonus: finalWinBonus,
    minInfluence: tpl.minInfluence,
    endSeason: state.season + tpl.years
  };
  if (existingIdx !== -1) club.sponsorships[existingIdx] = deal;
  else club.sponsorships.push(deal);

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `商业签约：${club.shortName} 与 ${tpl.sponsorName} 达成合作`,
      `Commercial Deal: ${displayClubName(club, true)} Signs ${spNameEn}`
    ),
    subtitle: t(
      `每周保底商业赞助 ${formatMoney(finalWeekly)} · 赢球奖金 ${formatMoney(finalWinBonus)}`,
      `Weekly base ${formatMoney(finalWeekly)} · Win bonus ${formatMoney(finalWinBonus)}`
    ),
    senderName: t(`${club.shortName} 商务总监`, `${displayClubName(club, true)} Commercial Director`),
    senderRole: t('商务开发部', 'Commercial Department'),
    body: t(
      `${club.name} 正式宣布与 ${tpl.sponsorName} 签署为期 ${tpl.years} 年的赞助合约，每年将为球队注入超过 ${formatMoney(
        finalWeekly * 52
      )} 的稳健现金流！`,
      `${displayClubName(club)} has signed a ${tpl.years}-year sponsorship agreement with ${spNameEn}, adding more than ${formatMoney(
        finalWeekly * 52
      )} per year in guaranteed commercial revenue.`
    ),
    paragraphs: [
      t(
        `这笔商业收入可在「球队 → 财务运营」界面分配至转会预算池、一线队薪资或青训/医疗/球探专项基金。`,
        `Allocate this revenue in Squad → Finance to your transfer budget, wage pool, or youth, medical, and scouting funds.`
      )
    ],
    relatedClubIds: [club.id],
    category: 'finance',
    importance: 'breaking',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'finance',
    actionLabel: t('前往分配预算资金', 'Allocate Budget Funds')
  });

  return {
    ok: true,
    message: t(
      `签约成功！每周赞助入账提升至 ${formatMoney(finalWeekly)}！`,
      `Deal signed! Weekly sponsorship income raised to ${formatMoney(finalWeekly)}.`
    )
  };
}

export function launchCommercialCampaign(
  state: GameState,
  campaignId: 'asian_tour' | 'digital_media' | 'vip_hospitality' | 'global_ecommerce' | 'youth_brand_doc' | 'legends_match'
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const camp = COMMERCIAL_CAMPAIGNS.find((c) => c.id === campaignId);
  if (!camp) return { ok: false, message: t('无效商业活动。', 'Invalid commercial campaign.') };
  const campNameEn = CAMPAIGN_NAME_EN[camp.id] ?? camp.name;

  club.budgetPools ??= {
    transferSharePct: 75,
    wagePool: club.wageBudget,
    youthFund: 1_000_000,
    medicalFund: 800_000,
    scoutingFund: 900_000
  };
  club.budgetPools.campaignCooldowns ??= {};
  const lastDate = club.budgetPools.campaignCooldowns[campaignId];
  if (lastDate) {
    const elapsed = diffDaysUTC(lastDate, state.currentDate);
    if (elapsed < CAMPAIGN_COOLDOWN_DAYS) {
      return {
        ok: false,
        message: t(
          `「${camp.name}」仍在冷却期中，需等待 ${CAMPAIGN_COOLDOWN_DAYS - elapsed} 天后才可再次筹办。`,
          `"${campNameEn}" is still on cooldown. Available again in ${CAMPAIGN_COOLDOWN_DAYS - elapsed} days.`
        )
      };
    }
  }

  const leagueMult = getLeagueCommercialMultiplier(club.leagueId);
  const scaledCost = Math.max(200_000, Math.round((camp.cost * Math.max(0.45, leagueMult)) / 50_000) * 50_000);
  if (club.balance < scaledCost) {
    return {
      ok: false,
      message: t(
        `俱乐部现金流不足，需 ${formatMoney(scaledCost)}。`,
        `Insufficient cash balance. Requires ${formatMoney(scaledCost)}.`
      )
    };
  }

  club.balance -= scaledCost;
  club.budgetPools.campaignCooldowns[campaignId] = state.currentDate;
  club.influence = clamp((club.influence ?? club.reputation) + camp.influenceGain, 10, 100);
  const repGain = campaignId === 'asian_tour' && club.reputation < 85 ? 1 : 0;
  club.reputation = clamp(club.reputation + repGain, 35, 99);
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'sponsor',
    description: t(`商业品牌推广：${camp.name}`, `Commercial campaign: ${campNameEn}`),
    amount: -scaledCost
  });

  return {
    ok: true,
    message: t(
      `推广活动落地！花费 ${formatMoney(scaledCost)}，商业影响力 +${camp.influenceGain}（当前 ${club.influence}），该活动进入 ${CAMPAIGN_COOLDOWN_DAYS} 天冷却期。`,
      `Campaign launched! Spent ${formatMoney(scaledCost)} for +${camp.influenceGain} Commercial Influence (now ${club.influence}). Cooldown: ${CAMPAIGN_COOLDOWN_DAYS} days.`
    )
  };
}

export function allocateBudgetFund(
  state: GameState,
  targetPool: 'transfer' | 'youth' | 'medical' | 'scouting',
  amount: number
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  if (amount <= 0) return { ok: false, message: t('调拨金额需大于 0。', 'Allocation amount must be greater than 0.') };
  if (club.balance < 0) {
    return {
      ok: false,
      message: t(
        `俱乐部当前处于赤字状态（${formatMoney(club.balance)}），董事会已冻结额外预算调拨！`,
        `Club is in deficit (${formatMoney(club.balance)}). The board has frozen extra budget allocations!`
      )
    };
  }
  if (club.balance < amount * 1.15) {
    return {
      ok: false,
      message: t(
        `现金流安全储备不足！划拨 ${formatMoney(amount)} 预算要求账面余额不少于 ${formatMoney(Math.round(amount * 1.15))}。`,
        `Insufficient cash safety reserve! Allocating ${formatMoney(amount)} requires a balance of at least ${formatMoney(Math.round(amount * 1.15))}.`
      )
    };
  }
  club.budgetPools ??= {
    transferSharePct: 75,
    wagePool: club.wageBudget,
    youthFund: 1_000_000,
    medicalFund: 800_000,
    scoutingFund: 900_000
  };

  if (targetPool === 'transfer') {
    const cap = getSeasonalTransferAllocationCap(club);
    const used = club.budgetPools.transferAllocatedThisSeason ?? 0;
    if (used + amount > cap) {
      const remaining = Math.max(0, cap - used);
      return {
        ok: false,
        message: t(
          `超出本赛季董事会允许的额外转会预算调拨上限（${formatMoney(cap)}），本赛季剩余可调拨额度：${formatMoney(remaining)}。`,
          `Exceeds the board's seasonal transfer allocation cap (${formatMoney(cap)}). Remaining allowance: ${formatMoney(remaining)}.`
        )
      };
    }
    club.budgetPools.transferAllocatedThisSeason = used + amount;
  }

  club.balance -= amount;
  if (targetPool === 'transfer') {
    club.transferBudget += amount;
  } else if (targetPool === 'youth') {
    club.budgetPools.youthFund += amount;
  } else if (targetPool === 'medical') {
    club.budgetPools.medicalFund += amount;
  } else {
    club.budgetPools.scoutingFund += amount;
  }

  const labelMap = {
    transfer: '转会引援预算',
    youth: '青训专项基金',
    medical: '医疗康复经费',
    scouting: '球探考察专项经费'
  };
  const labelMapEn = {
    transfer: 'Transfer Budget',
    youth: 'Youth Fund',
    medical: 'Medical Fund',
    scouting: 'Scouting Fund'
  };
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: targetPool === 'youth' ? 'youth_ops' : targetPool === 'medical' ? 'medical_ops' : 'transfer',
    description: t(`预算调拨：划入${labelMap[targetPool]}`, `Budget allocation: to ${labelMapEn[targetPool]}`),
    amount: -amount
  });

  return {
    ok: true,
    message: t(
      `已从账面盈利拨付 ${formatMoney(amount)} 至「${labelMap[targetPool]}」！`,
      `Allocated ${formatMoney(amount)} from cash reserves to "${labelMapEn[targetPool]}".`
    )
  };
}

export function updateClubTransferSharePct(
  state: GameState,
  pct: number
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const clamped = Math.max(25, Math.min(90, Math.round(pct)));
  club.budgetPools ??= {
    transferSharePct: clamped,
    wagePool: club.wageBudget,
    youthFund: 1_000_000,
    medicalFund: 800_000,
    scoutingFund: 900_000
  };
  club.budgetPools.transferSharePct = clamped;
  return {
    ok: true,
    message: t(
      `转会出售收益留成已调整为 ${clamped}%。`,
      `Transfer revenue retention adjusted to ${clamped}%.`
    )
  };
}

export function cleanupExpiredSponsorships(state: GameState): void {
  for (const club of Object.values(state.clubs)) {
    if (!club.sponsorships || club.sponsorships.length === 0) continue;
    const beforeCount = club.sponsorships.length;
    const expired = club.sponsorships.filter((s) => s.endSeason < state.season);
    club.sponsorships = club.sponsorships.filter((s) => s.endSeason >= state.season);
    if (club.id === state.userClubId && expired.length > 0 && club.sponsorships.length < beforeCount) {
      const expiredNamesZh = expired.map((e) => e.sponsorName).join('、');
      const expiredNamesEn = expired.map((e) => sponsorNameLoc(e.sponsorName)).join(', ');
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `赞助合约到期提醒：${expiredNamesZh}`,
          `Sponsor Deal Expired: ${expiredNamesEn}`
        ),
        senderName: t(`${club.shortName} 商务开发部`, `${displayClubName(club, true)} Commercial Dept`),
        senderRole: t('商业营收简报', 'Commercial Revenue Brief'),
        body: t(
          `部分商业赞助合约（${expiredNamesZh}）已在本赛季正式期满，请及时前往「球队 → 财务」洽谈新周期高额赞助！`,
          `Sponsorship deal(s) (${expiredNamesEn}) have expired this season. Visit Squad → Finance to negotiate a replacement agreement.`
        ),
        relatedClubIds: [club.id],
        category: 'finance',
        importance: 'normal',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'finance',
        actionLabel: t('续签新商业赞助', 'Sign New Sponsor')
      });
    }
  }
}
