import type { ClubSponsorshipDeal, GameState } from '../types/game';
import { clamp, formatMoney, uid } from './utils';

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
  id: 'asian_tour' | 'digital_media' | 'vip_hospitality';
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
    id: 'vip_hospitality',
    name: '主场 VIP 商务包厢与名宿之夜',
    cost: 1_400_000,
    influenceGain: 7,
    repGain: 1,
    desc: '投入 €140万升级包厢招待赞助商，快速拔高商业影响力 +7。'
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
    case 'liga_portugal':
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
  if (!tpl) return { ok: false, message: '未找到该赞助合约模板。' };

  const influence = club.influence ?? club.reputation;
  if (influence < tpl.minInfluence) {
    return {
      ok: false,
      message: `${tpl.sponsorName} 要求俱乐部商业影响力达到 ${tpl.minInfluence}（当前 ${influence}），请通过赢球或商业推广提升！`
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
    return { ok: false, message: '当前同位置赞助商回报已高于或等于该报价。' };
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
    title: `商业签约：${club.shortName} 与 ${tpl.sponsorName} 达成合作`,
    subtitle: `每周保底商业赞助 ${formatMoney(finalWeekly)} · 赢球奖金 ${formatMoney(finalWinBonus)}`,
    senderName: `${club.shortName} 商务总监`,
    senderRole: '商务开发部',
    body: `${club.name} 正式宣布与 ${tpl.sponsorName} 签署为期 ${tpl.years} 年的赞助合约，每年将为球队注入超过 ${formatMoney(
      finalWeekly * 52
    )} 的稳健现金流！`,
    paragraphs: [
      `这笔商业收入可在「球队 → 财务运营」界面分配至转会预算池、一线队薪资或青训/医疗/球探专项基金。`
    ],
    relatedClubIds: [club.id],
    category: 'finance',
    importance: 'breaking',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'finance',
    actionLabel: '前往分配预算资金'
  });

  return { ok: true, message: `签约成功！每周赞助入账提升至 ${formatMoney(finalWeekly)}！` };
}

export function launchCommercialCampaign(
  state: GameState,
  campaignId: 'asian_tour' | 'digital_media' | 'vip_hospitality'
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const camp = COMMERCIAL_CAMPAIGNS.find((c) => c.id === campaignId);
  if (!camp) return { ok: false, message: '无效商业活动。' };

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
        message: `「${camp.name}」仍在冷却期中，需等待 ${CAMPAIGN_COOLDOWN_DAYS - elapsed} 天后才可再次筹办。`
      };
    }
  }

  const leagueMult = getLeagueCommercialMultiplier(club.leagueId);
  const scaledCost = Math.max(200_000, Math.round((camp.cost * Math.max(0.45, leagueMult)) / 50_000) * 50_000);
  if (club.balance < scaledCost) {
    return { ok: false, message: `俱乐部现金流不足，需 ${formatMoney(scaledCost)}。` };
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
    description: `商业品牌推广：${camp.name}`,
    amount: -scaledCost
  });

  return {
    ok: true,
    message: `推广活动落地！花费 ${formatMoney(scaledCost)}，商业影响力 +${camp.influenceGain}（当前 ${club.influence}），该活动进入 ${CAMPAIGN_COOLDOWN_DAYS} 天冷却期。`
  };
}

export function allocateBudgetFund(
  state: GameState,
  targetPool: 'transfer' | 'youth' | 'medical' | 'scouting',
  amount: number
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  if (amount <= 0) return { ok: false, message: '调拨金额需大于 0。' };
  if (club.balance < 0) {
    return { ok: false, message: `俱乐部当前处于赤字状态（${formatMoney(club.balance)}），董事会已冻结额外预算调拨！` };
  }
  if (club.balance < amount * 1.15) {
    return { ok: false, message: `现金流安全储备不足！划拨 ${formatMoney(amount)} 预算要求账面余额不少于 ${formatMoney(Math.round(amount * 1.15))}。` };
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
        message: `超出本赛季董事会允许的额外转会预算调拨上限（${formatMoney(cap)}），本赛季剩余可调拨额度：${formatMoney(remaining)}。`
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
  club.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: targetPool === 'youth' ? 'youth_ops' : targetPool === 'medical' ? 'medical_ops' : 'transfer',
    description: `预算调拨：划入${labelMap[targetPool]}`,
    amount: -amount
  });

  return { ok: true, message: `已从账面盈利拨付 ${formatMoney(amount)} 至「${labelMap[targetPool]}」！` };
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
  return { ok: true, message: `转会出售收益留成已调整为 ${clamped}%。` };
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
        title: `赞助合约到期提醒：${expired.map((e) => e.sponsorName).join('、')}`,
        senderName: `${club.shortName} 商务开发部`,
        senderRole: '商业营收简报',
        body: `部分商业赞助合约（${expired.map((e) => e.sponsorName).join('、')}）已在本赛季正式期满，请及时前往「球队 → 财务」洽谈新周期高额赞助！`,
        relatedClubIds: [club.id],
        category: 'finance',
        importance: 'normal',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'finance',
        actionLabel: '续签新商业赞助'
      });
    }
  }
}
