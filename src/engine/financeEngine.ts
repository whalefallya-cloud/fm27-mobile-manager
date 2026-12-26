import type { Club, ClubCommercialState, ClubSponsorshipDeal, GameState } from '../types/game';
import { addDays, clamp, formatMoney, uid } from './utils';
import { t } from '../i18n';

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
    sponsorName: 'EuroEnergy Battery Partner',
    minInfluence: 30,
    baseWeeklyIncome: 110_000,
    winBonus: 25_000,
    years: 2,
    desc: 'Stable industrial sleeve sponsor. Low threshold, win bonuses.'
  },
  {
    id: 'sp_sleeve_fintech',
    slot: 'sleeve',
    sponsorName: 'SkyBridge Global Payments',
    minInfluence: 60,
    baseWeeklyIncome: 240_000,
    winBonus: 55_000,
    years: 2,
    desc: 'High-influence club fintech sleeve deal.'
  },
  {
    id: 'sp_sleeve_ai',
    slot: 'sleeve',
    sponsorName: 'DeepFlow Sports AI',
    minInfluence: 78,
    baseWeeklyIncome: 380_000,
    winBonus: 85_000,
    years: 3,
    desc: 'Elite digital sleeve sponsor. Requires influence ≥ 78.'
  },
  {
    id: 'sp_stadium_drink',
    slot: 'stadium',
    sponsorName: 'Nordic Sport Drinks',
    minInfluence: 38,
    baseWeeklyIncome: 145_000,
    winBonus: 30_000,
    years: 2,
    desc: 'Training ground and LED board partnership.'
  },
  {
    id: 'sp_stadium_auto',
    slot: 'stadium',
    sponsorName: 'Vortex Luxury EVs',
    minInfluence: 68,
    baseWeeklyIncome: 310_000,
    winBonus: 70_000,
    years: 3,
    desc: 'Official stadium vehicle partner.'
  },
  {
    id: 'sp_stadium_airline',
    slot: 'stadium',
    sponsorName: 'Emirates Horizon Airlines',
    minInfluence: 84,
    baseWeeklyIncome: 520_000,
    winBonus: 120_000,
    years: 3,
    desc: 'Flagship global airline naming rights. Elite clubs only.'
  },
  {
    id: 'sp_shirt_elite',
    slot: 'shirt',
    sponsorName: 'Apex Global Shirt Sponsor',
    minInfluence: 74,
    baseWeeklyIncome: 680_000,
    winBonus: 140_000,
    years: 3,
    desc: 'Upgrade main shirt sponsor. Requires influence ≥ 74.'
  },
  {
    id: 'sp_shirt_legend',
    slot: 'shirt',
    sponsorName: 'Titan Sovereign Legend Sponsor',
    minInfluence: 88,
    baseWeeklyIncome: 1_150_000,
    winBonus: 240_000,
    years: 4,
    desc: 'Top-tier shirt sponsor. Requires influence ≥ 88.'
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
    name: 'Global Social Media & Documentary',
    cost: 600_000,
    influenceGain: 4,
    repGain: 1,
    desc: 'Behind-the-scenes content. +4 influence.'
  },
  {
    id: 'youth_brand_doc',
    name: 'Youth Academy Documentary IP',
    cost: 850_000,
    influenceGain: 5,
    repGain: 1,
    desc: 'Build youth brand. +5 influence.'
  },
  {
    id: 'vip_hospitality',
    name: 'VIP Hospitality & Legends Night',
    cost: 1_400_000,
    influenceGain: 7,
    repGain: 1,
    desc: 'Upgrade corporate boxes. +7 influence.'
  },
  {
    id: 'legends_match',
    name: 'International Legends Charity Match',
    cost: 1_900_000,
    influenceGain: 8,
    repGain: 1,
    desc: 'Global broadcast legends match. Big commercial boost.'
  },
  {
    id: 'global_ecommerce',
    name: 'Global Fan Shop Expansion',
    cost: 2_300_000,
    influenceGain: 10,
    repGain: 1,
    desc: 'Multi-language direct-to-fan shop. +10 influence.'
  },
  {
    id: 'asian_tour',
    name: 'International Commercial Tour',
    cost: 2_800_000,
    influenceGain: 12,
    repGain: 2,
    desc: 'Overseas brand activation. +12 influence.'
  }
];

export const STADIUM_EXPANSION_PLANS = [
  { id: 'small' as const, label: 'Stand Extension', addSeats: 5_000, cost: 18_000_000, days: 45 },
  { id: 'medium' as const, label: 'New Two-Tier Stand', addSeats: 10_000, cost: 34_000_000, days: 75 },
  { id: 'major' as const, label: 'Full Stadium Redevelopment', addSeats: 18_000, cost: 58_000_000, days: 105 }
];

export const MERCHANDISE_TIERS = [
  { tier: 1, label: 'Lv.1 Official Store', cost: 0, mult: 1.0 },
  { tier: 2, label: 'Lv.2 European Flagship Network', cost: 6_500_000, mult: 1.45 },
  { tier: 3, label: 'Lv.3 Global E-commerce Empire', cost: 15_000_000, mult: 2.0 }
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
  const ticketIncome =
    Math.round((club.stadiumCapacity * attendanceRate * com.ticketPriceEur * 0.45) / 1000) * 1000;

  const influence = club.influence ?? club.reputation;
  const jerseyRatio = com.jerseyPriceEur / 85;
  const merchDemand = jerseyRatio <= 1 ? 1 + (1 - jerseyRatio) * 0.35 : Math.max(0.32, 1 - (jerseyRatio - 1) * 0.72);
  const tierInfo = MERCHANDISE_TIERS.find((tt) => tt.tier === com.merchandiseTier) ?? MERCHANDISE_TIERS[0];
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
      `Pricing updated: tickets €${com.ticketPriceEur} (est. attendance ${Math.round(rev.attendanceRate * 100)}%), jerseys €${com.jerseyPriceEur}. Est. weekly commercial income ${formatMoney(rev.ticketIncome + rev.merchIncome)}.`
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
        `球场正在施工扩建中（+${com.stadiumExpansion.addSeats.toLocaleString()} 座，预计 ${com.stadiumExpansion.finishDate} 竣工）。`,
        `Stadium expansion already in progress (+${com.stadiumExpansion.addSeats.toLocaleString()} seats, finish ${com.stadiumExpansion.finishDate}).`
      )
    };
  }
  const plan = STADIUM_EXPANSION_PLANS.find((p) => p.id === planId);
  if (!plan) return { ok: false, message: t('无效扩建方案。', 'Invalid expansion plan.') };
  if (club.balance < plan.cost) {
    return { ok: false, message: t(`俱乐部现金余额不足，需要 ${formatMoney(plan.cost)} 启动扩建。`, `Insufficient funds. ${formatMoney(plan.cost)} required to start expansion.`) };
  }

  club.balance -= plan.cost;
  const finishDate = addDays(state.currentDate, plan.days);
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
    description: t(`启动球场扩建：${plan.label} (+${plan.addSeats.toLocaleString()}座)`, `Stadium expansion started: ${plan.label} (+${plan.addSeats.toLocaleString()} seats)`),
    amount: -plan.cost
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(`🏗️ 球场扩建动工：${club.stadiumName} 新增 ${plan.addSeats.toLocaleString()} 座`, `🏗️ Stadium expansion started: ${club.stadiumName} +${plan.addSeats.toLocaleString()} seats`),
    subtitle: t(`预计 ${finishDate} 竣工启用`, `Expected completion ${finishDate}`),
    senderName: t(`${club.shortName} 基础设施委员会`, `${club.shortName} Infrastructure`),
    senderRole: t('场馆扩建简报', 'Stadium Expansion Brief'),
    body: t(
      `${club.name} 已斥资 ${formatMoney(plan.cost)} 启动「${plan.label}」工程。竣工后主场容量将永久增至 ${(club.stadiumCapacity + plan.addSeats).toLocaleString()} 人。`,
      `${club.name} have invested ${formatMoney(plan.cost)} in the "${plan.label}" project. Capacity will permanently rise to ${(club.stadiumCapacity + plan.addSeats).toLocaleString()}.`
    ),
    relatedClubIds: [club.id],
    category: 'finance',
    importance: 'breaking',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'finance',
    actionLabel: t('查看球场与商业进度', 'View Stadium & Commercial')
  });

  return { ok: true, message: t(`球场扩建已动工！预计 ${finishDate} 竣工扩容 +${plan.addSeats.toLocaleString()} 座。`, `Expansion started. Expected completion ${finishDate} (+${plan.addSeats.toLocaleString()} seats).`) };
}

export function upgradeMerchandiseEmpire(state: GameState): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const com = ensureClubCommercial(club);
  const nextTier = MERCHANDISE_TIERS.find((tt) => tt.tier === com.merchandiseTier + 1);
  if (!nextTier) return { ok: false, message: t('俱乐部周边电商体系已达最高 Lv.3 满级！', 'Merchandise system is already at max Lv.3!') };
  if (club.balance < nextTier.cost) {
    return { ok: false, message: t(`现金余额不足，升级「${nextTier.label}」需 ${formatMoney(nextTier.cost)}。`, `Insufficient funds. Upgrading to "${nextTier.label}" requires ${formatMoney(nextTier.cost)}.`) };
  }

  club.balance -= nextTier.cost;
  com.merchandiseTier = nextTier.tier;
  club.influence = clamp((club.influence ?? club.reputation) + 5, 10, 100);
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'sponsor',
    description: t(`商业版图升级：${nextTier.label}`, `Commercial upgrade: ${nextTier.label}`),
    amount: -nextTier.cost
  });
  return {
    ok: true,
    message: t(`商业版图已升级至「${nextTier.label}」！球衣周边收入倍率提升至 ${nextTier.mult}x，全球影响力 +5！`, `Commercial empire upgraded to "${nextTier.label}"! Merch multiplier now ${nextTier.mult}x, influence +5!`)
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
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(`🎉 主场扩建竣工：${club.stadiumName} 容量突破 ${club.stadiumCapacity.toLocaleString()} 人！`, `🎉 Stadium expansion complete: ${club.stadiumName} now ${club.stadiumCapacity.toLocaleString()} capacity!`),
        subtitle: t(`新增 ${exp.addSeats.toLocaleString()} 个座位 · 全球影响力 +3`, `+${exp.addSeats.toLocaleString()} seats · Influence +3`),
        senderName: t(`${club.shortName} 俱乐部官方`, `${club.shortName} Official`),
        senderRole: t('场馆竣工公告', 'Stadium Completion Notice'),
        body: t(
          `历时数周施工，${club.stadiumName} 扩建工程正式交付使用！主场容量现已达 ${club.stadiumCapacity.toLocaleString()} 座。`,
          `After weeks of work, the ${club.stadiumName} expansion is complete. Capacity is now ${club.stadiumCapacity.toLocaleString()}.`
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
  if (!tpl) return { ok: false, message: t('未找到该赞助合约模板。', 'Sponsor template not found.') };

  const influence = club.influence ?? club.reputation;
  if (influence < tpl.minInfluence) {
    return {
      ok: false,
      message: t(
        `${tpl.sponsorName} 要求俱乐部商业影响力达到 ${tpl.minInfluence}（当前 ${influence}），请通过赢球或商业推广提升！`,
        `${tpl.sponsorName} requires influence of ${tpl.minInfluence} (current ${influence}). Improve via results or commercial campaigns.`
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
    return { ok: false, message: t('当前同位置赞助商回报已高于或等于该报价。', 'Existing sponsor in this slot already pays equal or more.') };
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
    title: t(`商业签约：${club.shortName} 与 ${tpl.sponsorName} 达成合作`, `Commercial deal: ${club.shortName} partner with ${tpl.sponsorName}`),
    subtitle: t(`每周保底商业赞助 ${formatMoney(finalWeekly)} · 赢球奖金 ${formatMoney(finalWinBonus)}`, `Weekly base ${formatMoney(finalWeekly)} · Win bonus ${formatMoney(finalWinBonus)}`),
    senderName: t(`${club.shortName} 商务总监`, `${club.shortName} Commercial Director`),
    senderRole: t('商务开发部', 'Commercial Department'),
    body: t(
      `${club.name} 正式宣布与 ${tpl.sponsorName} 签署为期 ${tpl.years} 年的赞助合约，每年将为球队注入超过 ${formatMoney(finalWeekly * 52)} 的稳健现金流！`,
      `${club.name} have signed a ${tpl.years}-year deal with ${tpl.sponsorName}, bringing over ${formatMoney(finalWeekly * 52)} per year.`
    ),
    paragraphs: [
      t('这笔商业收入可在「球队 → 财务运营」界面分配至转会预算池、一线队薪资或青训/医疗/球探专项基金。', 'This income can be allocated to transfer, wage, youth, medical or scouting budgets in the Finance screen.')
    ],
    relatedClubIds: [club.id],
    category: 'finance',
    importance: 'breaking',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'finance',
    actionLabel: t('前往分配预算资金', 'Allocate Budget')
  });

  return { ok: true, message: t(`签约成功！每周赞助入账提升至 ${formatMoney(finalWeekly)}！`, `Deal signed! Weekly sponsorship now ${formatMoney(finalWeekly)}.`) };
}

export function launchCommercialCampaign(
  state: GameState,
  campaignId: 'asian_tour' | 'digital_media' | 'vip_hospitality' | 'global_ecommerce' | 'youth_brand_doc' | 'legends_match'
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const camp = COMMERCIAL_CAMPAIGNS.find((c) => c.id === campaignId);
  if (!camp) return { ok: false, message: t('无效商业活动。', 'Invalid campaign.') };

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
          `"${camp.name}" is on cooldown. Wait ${CAMPAIGN_COOLDOWN_DAYS - elapsed} more days.`
        )
      };
    }
  }

  const leagueMult = getLeagueCommercialMultiplier(club.leagueId);
  const scaledCost = Math.max(200_000, Math.round((camp.cost * Math.max(0.45, leagueMult)) / 50_000) * 50_000);
  if (club.balance < scaledCost) {
    return { ok: false, message: t(`俱乐部现金流不足，需 ${formatMoney(scaledCost)}。`, `Insufficient cash. ${formatMoney(scaledCost)} required.`) };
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
    description: t(`商业品牌推广：${camp.name}`, `Commercial campaign: ${camp.name}`),
    amount: -scaledCost
  });

  return {
    ok: true,
    message: t(
      `推广活动落地！花费 ${formatMoney(scaledCost)}，商业影响力 +${camp.influenceGain}（当前 ${club.influence}），该活动进入 ${CAMPAIGN_COOLDOWN_DAYS} 天冷却期。`,
      `Campaign launched! Cost ${formatMoney(scaledCost)}, influence +${camp.influenceGain} (now ${club.influence}). ${CAMPAIGN_COOLDOWN_DAYS}-day cooldown started.`
    )
  };
}

export function allocateBudgetFund(
  state: GameState,
  targetPool: 'transfer' | 'youth' | 'medical' | 'scouting',
  amount: number
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  if (!club) return { ok: false, message: t('俱乐部不存在', 'Club not found') };
  club.budgetPools ??= {
    transferSharePct: 75,
    wagePool: club.wageBudget,
    youthFund: 1_000_000,
    medicalFund: 800_000,
    scoutingFund: 900_000
  };
  const amt = Math.max(0, Math.round(amount));
  if (club.balance < amt) return { ok: false, message: t('现金不足', 'Insufficient funds') };
  club.balance -= amt;
  if (targetPool === 'transfer') club.transferBudget += amt;
  else if (targetPool === 'youth') club.budgetPools.youthFund += amt;
  else if (targetPool === 'medical') club.budgetPools.medicalFund += amt;
  else if (targetPool === 'scouting') club.budgetPools.scoutingFund += amt;
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'other',
    description: t(`分配预算到 ${targetPool}`, `Allocated budget to ${targetPool}`),
    amount: -amt
  });
  return { ok: true, message: t(`已分配 ${formatMoney(amt)} 到 ${targetPool} 池`, `Allocated ${formatMoney(amt)} to ${targetPool} pool`) };
}

export function setTransferSharePct(state: GameState, pct: number): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  if (!club) return { ok: false, message: t('俱乐部不存在', 'Club not found') };
  club.budgetPools ??= {
    transferSharePct: 75,
    wagePool: club.wageBudget,
    youthFund: 1_000_000,
    medicalFund: 800_000,
    scoutingFund: 900_000
  };
  const clamped = clamp(Math.round(pct), 40, 95);
  club.budgetPools.transferSharePct = clamped;
  return { ok: true, message: t(`转会出售收益留成已调整为 ${clamped}%。`, `Transfer sale proceeds retention set to ${clamped}%.`) };
}

export function cleanupExpiredSponsorships(state: GameState): void {
  for (const club of Object.values(state.clubs)) {
    if (!club.sponsorships || club.sponsorships.length === 0) continue;
    const beforeCount = club.sponsorships.length;
    const expired = club.sponsorships.filter((s) => s.endSeason < state.season);
    club.sponsorships = club.sponsorships.filter((s) => s.endSeason >= state.season);
    if (club.id === state.userClubId && expired.length > 0 && club.sponsorships.length < beforeCount) {
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(`赞助合约到期提醒：${expired.map((e) => e.sponsorName).join('、')}`, `Sponsorship expired: ${expired.map((e) => e.sponsorName).join(', ')}`),
        senderName: t(`${club.shortName} 商务开发部`, `${club.shortName} Commercial`),
        senderRole: t('商业营收简报', 'Commercial Revenue Brief'),
        body: t(
          `部分商业赞助合约（${expired.map((e) => e.sponsorName).join('、')}）已在本赛季正式期满，请及时前往「球队 → 财务」洽谈新周期高额赞助！`,
          `Some sponsorship deals (${expired.map((e) => e.sponsorName).join(', ')}) have expired this season. Visit Finance to negotiate new ones.`
        ),
        relatedClubIds: [club.id],
        category: 'finance',
        importance: 'normal',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'finance',
        actionLabel: t('续签新商业赞助', 'Renew Sponsorships')
      });
    }
  }
}
