/**
 * REQ-H3 完整财务票价 — tiered ticket pricing, attendance model and
 * matchday settlement (wang: 不简化).
 *
 * Pricing tiers: season ticket (per season), standard, premium main
 * stand, away allocation, hospitality boxes. Attendance demand per tier
 * reacts to opponent appeal, recent form, price elasticity (different
 * per tier), weather, competition importance and stakes level (REQ-G2).
 * Every home match settles into a traceable finance entry whose
 * breakdown lines sum to the amount credited, plus catering/retail.
 * Price changes move fan satisfaction immediately, season-ticket
 * renewals within days, and trigger a fan/board reaction inside a week.
 */
import type {
  Club,
  Fixture,
  GameState,
  MatchdayFinanceRecord,
  TicketPricing
} from '../types/game';
import { addDays, clamp, formatMoney, uid } from './utils';
import { displayClubName, t } from '../i18n';
import { classifyStakes, matchdayConditions } from './matchday';
import { ensureClubCommercial, getFairTicketPrice } from './financeEngine';

export type TicketTier = keyof TicketPricing;
export const TICKET_TIERS: TicketTier[] = [
  'seasonTicket',
  'standard',
  'premium',
  'away',
  'hospitality'
];

/** Capacity share each tier can sell (season-ticket share is dynamic). */
const TIER_SHARE: Record<Exclude<TicketTier, 'seasonTicket' | 'standard'>, number> = {
  premium: 0.12,
  away: 0.05,
  hospitality: 0.025
};
/** Price elasticity of demand per tier (season/away/hospitality stickier). */
const TIER_ELASTICITY: Record<TicketTier, number> = {
  seasonTicket: 0.25,
  standard: 0.85,
  premium: 0.55,
  away: 0.4,
  hospitality: 0.35
};
/** Fair-price multiple per tier relative to the league standard price. */
const TIER_FAIR_MULT: Record<TicketTier, number> = {
  seasonTicket: 14, // per season, ~19 home league games
  standard: 1,
  premium: 1.7,
  away: 0.95,
  hospitality: 6
};
export const TIER_LABEL: Record<TicketTier, [string, string]> = {
  seasonTicket: ['季票（整季）', 'Season Ticket (full season)'],
  standard: ['普通看台', 'Standard Stand'],
  premium: ['主看台优选座', 'Premium Main Stand'],
  away: ['客队看台', 'Away End'],
  hospitality: ['包厢 / 款待套餐', 'Hospitality Box']
};

export function defaultPricing(club: Club): TicketPricing {
  const fair = getFairTicketPrice(club.leagueId);
  const repMult = clamp(0.8 + (club.reputation - 60) * 0.012, 0.65, 1.45);
  const base = fair * repMult;
  return {
    seasonTicket: Math.round(base * TIER_FAIR_MULT.seasonTicket),
    standard: Math.round(base),
    premium: Math.round(base * TIER_FAIR_MULT.premium),
    away: Math.round(base * TIER_FAIR_MULT.away),
    hospitality: Math.round(base * TIER_FAIR_MULT.hospitality)
  };
}

/** Migrate old saves: derive tiers from the legacy single ticket price. */
export function ensurePricing(club: Club): TicketPricing {
  const com = ensureClubCommercial(club);
  if (!com.pricing) {
    const legacy = com.ticketPriceEur || getFairTicketPrice(club.leagueId);
    com.pricing = {
      seasonTicket: Math.round(legacy * TIER_FAIR_MULT.seasonTicket),
      standard: legacy,
      premium: Math.round(legacy * TIER_FAIR_MULT.premium),
      away: Math.round(legacy * TIER_FAIR_MULT.away),
      hospitality: Math.round(legacy * TIER_FAIR_MULT.hospitality)
    };
  }
  if (com.seasonTicketHolders === undefined) {
    com.seasonTicketHolders = Math.round(
      club.stadiumCapacity * clamp(0.3 + (club.reputation - 60) * 0.006, 0.18, 0.55)
    );
  }
  return com.pricing;
}

/** Weighted price level vs fair (1 = fair). Drives satisfaction/board. */
export function priceIndex(club: Club): number {
  const pricing = ensurePricing(club);
  const fair = getFairTicketPrice(club.leagueId);
  const weights: Record<TicketTier, number> = {
    seasonTicket: 0.35,
    standard: 0.4,
    premium: 0.12,
    away: 0.05,
    hospitality: 0.08
  };
  return TICKET_TIERS.reduce(
    (sum, tier) =>
      sum + weights[tier] * (pricing[tier] / Math.max(1, fair * TIER_FAIR_MULT[tier])),
    0
  );
}

export interface DemandFactors {
  opponentAppeal: number; // ~0.8..1.3
  form: number; // ~0.9..1.12
  priceIndex: number;
  weather: string;
  weatherFactor: number;
  stakesLevel: number;
  competitionFactor: number;
}

export function demandFactors(state: GameState, fixture: Fixture): DemandFactors {
  const home = state.clubs[fixture.homeClubId];
  const away = state.clubs[fixture.awayClubId];
  const stakes = classifyStakes({
    fixture,
    homeClub: home,
    awayClub: away,
    standings: state.standings[fixture.competitionId],
    relegationSpots: state.leagues[fixture.competitionId]?.relegationSpots
  });
  const cond = matchdayConditions(fixture, home);
  const weatherFactor =
    cond.weatherKind === 'heavy_rain'
      ? 0.88
      : cond.weatherKind === 'light_rain'
        ? 0.95
        : cond.weatherKind === 'cold'
          ? 0.94
          : cond.weatherKind === 'windy'
            ? 0.97
            : 1;
  const row = state.standings[home.leagueId]?.[home.id];
  const formPts = (row?.form ?? []).reduce(
    (s, f) => s + (f === 'W' ? 3 : f === 'D' ? 1 : 0),
    0
  );
  const formGames = Math.max(1, (row?.form ?? []).length);
  const competitionFactor =
    fixture.competitionType === 'ucl'
      ? 1.22
      : fixture.competitionType === 'uel' || fixture.competitionType === 'uecl'
        ? 1.1
        : fixture.competitionType === 'cup'
          ? fixture.round >= 90
            ? 1.15
            : 0.92
          : fixture.competitionType === 'friendly'
            ? 0.45
            : 1;
  return {
    opponentAppeal: clamp(0.82 + (away.reputation - 60) * 0.011, 0.72, 1.32),
    form: clamp(0.93 + (formPts / (formGames * 3)) * 0.16, 0.9, 1.12),
    priceIndex: priceIndex(home),
    weather: cond.weatherKind,
    weatherFactor,
    stakesLevel: stakes.level,
    competitionFactor
  };
}

export interface MatchdayProjection {
  attendance: number;
  occupancy: number;
  tiers: MatchdayFinanceRecord['tiers'];
  catering: number;
  retail: number;
  total: number;
  factors: DemandFactors;
}

/**
 * Project (or settle) one home match. Pure given state+fixture, so the
 * UI preview, the elasticity tests and the actual settlement all agree.
 */
export function projectMatchday(state: GameState, fixture: Fixture): MatchdayProjection {
  const home = state.clubs[fixture.homeClubId];
  const com = ensureClubCommercial(home);
  const pricing = ensurePricing(home);
  const fair = getFairTicketPrice(home.leagueId);
  const factors = demandFactors(state, fixture);
  const capacity = home.stadiumCapacity;

  const baseOccupancy = clamp(0.66 + (home.reputation - 60) * 0.007, 0.5, 0.97);
  const satisfactionFactor = clamp(1 + (com.fanSatisfaction - 70) * 0.0035, 0.85, 1.12);
  const stakesFactor = 1 + factors.stakesLevel * 0.07;
  const demand =
    baseOccupancy *
    factors.opponentAppeal *
    factors.form *
    factors.weatherFactor *
    factors.competitionFactor *
    stakesFactor *
    satisfactionFactor;

  const holders = Math.min(com.seasonTicketHolders ?? 0, Math.round(capacity * 0.65));
  const tierSeats = (tier: TicketTier): number => {
    const priceRatio = pricing[tier] / Math.max(1, fair * TIER_FAIR_MULT[tier]);
    const priceFactor = clamp(
      1 - TIER_ELASTICITY[tier] * (priceRatio - 1),
      0.15,
      1.45
    );
    if (tier === 'seasonTicket') {
      // Holders mostly show up; big games pull nearly everyone in.
      const showRate = clamp(0.86 + factors.stakesLevel * 0.04, 0.8, 0.99) *
        clamp(factors.weatherFactor + 0.06, 0.9, 1);
      return Math.round(holders * showRate * clamp(demand, 0.4, 1.05));
    }
    const share =
      tier === 'standard'
        ? Math.max(0.1, 1 - holders / capacity - TIER_SHARE.premium - TIER_SHARE.away - TIER_SHARE.hospitality)
        : TIER_SHARE[tier];
    const cap = tier === 'away' ? Math.min(capacity * share, 3000) : capacity * share;
    // Away demand follows the visitors' appeal more than home form.
    const tierDemand =
      tier === 'away'
        ? demand * clamp(0.75 + (state.clubs[fixture.awayClubId].reputation - 60) * 0.01, 0.6, 1.3)
        : demand;
    return Math.round(Math.min(cap, cap * clamp(tierDemand, 0.1, 1.15) * priceFactor));
  };

  const perMatchSeason = pricing.seasonTicket / 19;
  const tiers = {} as MatchdayFinanceRecord['tiers'];
  let attendance = 0;
  for (const tier of TICKET_TIERS) {
    const seats = tierSeats(tier);
    attendance += seats;
    const unit = tier === 'seasonTicket' ? perMatchSeason : pricing[tier];
    tiers[tier] = { seats, revenue: Math.round(seats * unit) };
  }
  attendance = Math.min(attendance, capacity);

  // Matchday spend: catering + retail per head, squeezed when tickets
  // already stretch wallets, lifted by hospitality mix and merch tier.
  const spendBase = home.leagueId === 'premier_league' ? 14 : fair * 0.22;
  const walletFactor = clamp(1.15 - factors.priceIndex * 0.18, 0.7, 1.12);
  const catering = Math.round(attendance * spendBase * 0.62 * walletFactor);
  const retail = Math.round(
    attendance * spendBase * 0.38 * walletFactor * (0.8 + com.merchandiseTier * 0.25)
  );
  const total =
    TICKET_TIERS.reduce((s, tier) => s + tiers[tier].revenue, 0) + catering + retail;
  return {
    attendance,
    occupancy: capacity > 0 ? attendance / capacity : 0,
    tiers,
    catering,
    retail,
    total,
    factors
  };
}

/**
 * Settle a played home fixture: credit the home club, write the
 * traceable finance entry + matchday log (user club), move fan
 * satisfaction and, when pricing is clearly hurting or helping, let
 * the board react. Returns the record (null for friendlies' hosts? no —
 * friendlies settle too, at friendly demand).
 */
export function settleMatchdayFinance(
  state: GameState,
  fixture: Fixture,
  homeWon: boolean,
  homeLost: boolean
): MatchdayFinanceRecord {
  const home = state.clubs[fixture.homeClubId];
  const away = state.clubs[fixture.awayClubId];
  const com = ensureClubCommercial(home);
  const proj = projectMatchday(state, fixture);
  const record: MatchdayFinanceRecord = {
    fixtureId: fixture.id,
    date: fixture.date,
    opponentId: away.id,
    competitionType: fixture.competitionType,
    attendance: proj.attendance,
    capacity: home.stadiumCapacity,
    occupancy: proj.occupancy,
    tiers: proj.tiers,
    catering: proj.catering,
    retail: proj.retail,
    total: proj.total,
    factors: {
      opponentAppeal: proj.factors.opponentAppeal,
      form: proj.factors.form,
      priceIndex: proj.factors.priceIndex,
      weather: proj.factors.weather,
      stakesLevel: proj.factors.stakesLevel
    }
  };
  home.balance += proj.total;

  // Fan satisfaction: full house + fair prices + a win delights;
  // empty seats at premium prices with a defeat sour the mood.
  const satDelta =
    (proj.occupancy - 0.78) * 6 -
    Math.max(0, proj.factors.priceIndex - 1.05) * 7 +
    (homeWon ? 1.6 : homeLost ? -1.4 : 0.2);
  com.fanSatisfaction = clamp(Math.round(com.fanSatisfaction + satDelta), 15, 100);

  if (home.id === state.userClubId) {
    const breakdown = [
      ...TICKET_TIERS.map((tier) => ({
        label: t(
          `${TIER_LABEL[tier][0]} ×${proj.tiers[tier].seats.toLocaleString('zh-CN')}`,
          `${TIER_LABEL[tier][1]} ×${proj.tiers[tier].seats.toLocaleString('en-US')}`
        ),
        amount: proj.tiers[tier].revenue
      })),
      { label: t('餐饮小吃', 'Catering'), amount: proj.catering },
      { label: t('官方商店零售', 'Club Store Retail'), amount: proj.retail }
    ];
    home.financeHistory.unshift({
      id: uid('fin'),
      date: state.currentDate,
      season: state.season,
      category: 'matchday',
      description: t(
        `比赛日收入 vs ${away.shortName}（上座 ${proj.attendance.toLocaleString('zh-CN')}/${home.stadiumCapacity.toLocaleString('zh-CN')}，${Math.round(proj.occupancy * 100)}%）`,
        `Matchday revenue vs ${displayClubName(away, true)} (${proj.attendance.toLocaleString('en-US')}/${home.stadiumCapacity.toLocaleString('en-US')}, ${Math.round(proj.occupancy * 100)}%)`
      ),
      amount: proj.total,
      refId: fixture.id,
      breakdown
    });
    com.matchdayLog = [record, ...(com.matchdayLog ?? [])].slice(0, 40);
    boardFinanceReaction(state, home, record);
  }
  return record;
}

function boardFinanceReaction(state: GameState, club: Club, record: MatchdayFinanceRecord) {
  const com = ensureClubCommercial(club);
  const last = com.lastBoardFinanceNote;
  if (last && state.currentDate < addDays(last, 21)) return;
  const idx = record.factors.priceIndex;
  if (idx > 1.28 && record.occupancy < 0.72) {
    com.lastBoardFinanceNote = state.currentDate;
    club.boardConfidence = clamp(club.boardConfidence - 2, 0, 100);
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t('董事会提醒：票价正在赶走球迷', 'Board Warning: Ticket Prices Are Driving Fans Away'),
      subtitle: t(
        `上座率仅 ${Math.round(record.occupancy * 100)}%，球迷满意度 ${com.fanSatisfaction}%`,
        `Only ${Math.round(record.occupancy * 100)}% full, fan satisfaction ${com.fanSatisfaction}%`
      ),
      senderName: t(`${club.shortName} 董事会`, `${displayClubName(club, true)} Board`),
      senderRole: t('财务与球迷关系', 'Finance & Fan Relations'),
      body: t(
        `本场定价水平约为联赛合理价的 ${idx.toFixed(2)} 倍，看台明显空了下来。董事会要求商务部门复核分档票价——短期票房不该以长期球迷基础为代价。`,
        `Prices ran at ${idx.toFixed(2)}x the league fair level and the stands visibly emptied. The board wants the tiered pricing reviewed — short-term gate money must not cost the long-term fanbase.`
      ),
      relatedClubIds: [club.id],
      category: 'finance',
      importance: 'breaking',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'finance',
      actionLabel: t('调整票价', 'Review Ticket Pricing')
    });
  } else if (record.occupancy > 0.93 && com.fanSatisfaction >= 78 && idx <= 1.12) {
    com.lastBoardFinanceNote = state.currentDate;
    club.boardConfidence = clamp(club.boardConfidence + 2, 0, 100);
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t('董事会表扬：球场氛围与票房双丰收', 'Board Praise: Full House and Healthy Gate'),
      subtitle: t(
        `上座率 ${Math.round(record.occupancy * 100)}% · 比赛日收入 ${formatMoney(record.total)}`,
        `${Math.round(record.occupancy * 100)}% full · matchday revenue ${formatMoney(record.total)}`
      ),
      senderName: t(`${club.shortName} 董事会`, `${displayClubName(club, true)} Board`),
      senderRole: t('财务与球迷关系', 'Finance & Fan Relations'),
      body: t(
        `分档定价拿捏得当：看台坐满、球迷满意，比赛日收入 ${formatMoney(record.total)} 逐笔可在财务流水中核对。董事会对此表示肯定。`,
        `The tiered pricing is well judged: a full house, happy fans, and ${formatMoney(record.total)} of matchday revenue itemised in the finance ledger. The board is pleased.`
      ),
      relatedClubIds: [club.id],
      category: 'finance',
      importance: 'normal',
      read: false
    });
  }
}

/**
 * Player adjusts tiered pricing. Satisfaction reacts at once, season
 * ticket renewals drift toward the new equilibrium, and a fan reaction
 * lands in the inbox within days (REQ-H3 一周内连锁反应）.
 */
export function setTicketPricing(
  state: GameState,
  next: TicketPricing
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const com = ensureClubCommercial(club);
  const prev = ensurePricing(club);
  const fair = getFairTicketPrice(club.leagueId);
  const clamped: TicketPricing = {
    seasonTicket: clamp(Math.round(next.seasonTicket), fair * 5, fair * 34),
    standard: clamp(Math.round(next.standard), 10, 220),
    premium: clamp(Math.round(next.premium), 15, 380),
    away: clamp(Math.round(next.away), 10, 220),
    hospitality: clamp(Math.round(next.hospitality), 60, 1500)
  };
  const prevIndex = priceIndex(club);
  com.pricing = clamped;
  com.ticketPriceEur = clamped.standard;
  const nextIndex = priceIndex(club);
  const deltaPct = (nextIndex / Math.max(0.2, prevIndex) - 1) * 100;

  if (Math.abs(deltaPct) < 0.5) {
    return { ok: true, message: t('票价基本未变。', 'Ticket prices essentially unchanged.') };
  }
  com.fanSatisfaction = clamp(
    Math.round(com.fanSatisfaction - deltaPct * 0.55),
    15,
    100
  );
  // Season-ticket renewals move toward the new equilibrium (elasticity).
  const seasonRatio = clamped.seasonTicket / Math.max(1, prev.seasonTicket);
  const holderTarget = (com.seasonTicketHolders ?? 0) *
    clamp(1 - TIER_ELASTICITY.seasonTicket * 2.2 * (seasonRatio - 1), 0.6, 1.35);
  com.seasonTicketHolders = Math.round(
    clamp(holderTarget, club.stadiumCapacity * 0.05, club.stadiumCapacity * 0.65)
  );

  const nextHome = state.fixtures
    .filter((f) => !f.played && f.homeClubId === club.id && f.date >= state.currentDate)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const projectedOccupancy = nextHome ? projectMatchday(state, nextHome).occupancy : 0;
  com.pendingPricingReaction = {
    date: addDays(state.currentDate, 2),
    deltaPct,
    projectedOccupancy
  };
  return {
    ok: true,
    message: t(
      `分档票价已生效（整体${deltaPct > 0 ? '上调' : '下调'} ${Math.abs(deltaPct).toFixed(0)}%）：季票 ${formatMoney(clamped.seasonTicket)} · 普通 €${clamped.standard} · 主看台 €${clamped.premium} · 客队 €${clamped.away} · 包厢 €${clamped.hospitality}。${nextHome ? `下一主场预计上座率 ${Math.round(projectedOccupancy * 100)}%。` : ''}球迷反应将在数日内送达。`,
      `Tiered pricing live (${deltaPct > 0 ? 'up' : 'down'} ${Math.abs(deltaPct).toFixed(0)}% overall): Season ${formatMoney(clamped.seasonTicket)} · Standard €${clamped.standard} · Premium €${clamped.premium} · Away €${clamped.away} · Hospitality €${clamped.hospitality}.${nextHome ? ` Next home game projected ${Math.round(projectedOccupancy * 100)}% full.` : ''} Fan reaction will land within days.`
    )
  };
}

/** Daily hook: deliver the scheduled fan reaction to a price change. */
export function processPricingReaction(state: GameState): void {
  const club = state.clubs[state.userClubId];
  const com = club?.commercial;
  const pending = com?.pendingPricingReaction;
  if (!club || !com || !pending || state.currentDate < pending.date) return;
  com.pendingPricingReaction = undefined;
  const up = pending.deltaPct > 0;
  const holders = com.seasonTicketHolders ?? 0;
  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: up
      ? t('球迷团体对涨价作出回应', 'Fan Groups Respond to Price Rise')
      : t('降价赢得球迷好评', 'Price Cut Wins Fan Approval'),
    subtitle: t(
      `季票持有者 ${holders.toLocaleString('zh-CN')} 人 · 球迷满意度 ${com.fanSatisfaction}%`,
      `${holders.toLocaleString('en-US')} season-ticket holders · fan satisfaction ${com.fanSatisfaction}%`
    ),
    senderName: t('球迷信托基金会', 'Supporters Trust'),
    senderRole: t('球迷关系', 'Fan Relations'),
    body: up
      ? t(
          `票价整体上调 ${pending.deltaPct.toFixed(0)}% 后，部分季票持有者选择不再续订，现有持有者 ${holders.toLocaleString('zh-CN')} 人。${pending.projectedOccupancy ? `下一主场预计上座率 ${Math.round(pending.projectedOccupancy * 100)}%，` : ''}商务部门提醒：上座下滑会连带压低餐饮与商店收入。`,
          `After the ${pending.deltaPct.toFixed(0)}% rise some holders declined to renew; ${holders.toLocaleString('en-US')} remain. ${pending.projectedOccupancy ? `Next home game is projected ${Math.round(pending.projectedOccupancy * 100)}% full, ` : ''}and thinner crowds also squeeze catering and store takings.`
        )
      : t(
          `票价整体下调 ${Math.abs(pending.deltaPct).toFixed(0)}% 后，季票续订回暖，持有者增至 ${holders.toLocaleString('zh-CN')} 人。${pending.projectedOccupancy ? `下一主场预计上座率 ${Math.round(pending.projectedOccupancy * 100)}%，` : ''}更满的看台也将带动餐饮与商店消费。`,
          `After the ${Math.abs(pending.deltaPct).toFixed(0)}% cut, renewals recovered to ${holders.toLocaleString('en-US')} holders. ${pending.projectedOccupancy ? `Next home game is projected ${Math.round(pending.projectedOccupancy * 100)}% full, ` : ''}and fuller stands lift catering and store spend too.`
        ),
    relatedClubIds: [club.id],
    category: 'finance',
    importance: 'breaking',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'finance',
    actionLabel: t('查看财务', 'View Finance')
  });
}
