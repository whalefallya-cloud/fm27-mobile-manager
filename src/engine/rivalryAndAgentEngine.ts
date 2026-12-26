import type { AgentPitchOffer, Club, GameState, Player } from '../types/game';
import { displayClubName, displayPlayerName, t } from '../i18n';
import { clamp, formatMoney, positionLabel, randInt, uid } from './utils';

/**
 * Historical fierce arch-rivals (pairwise) across the 7 European nations.
 * Direct transfers or loans between true arch-rivals are strictly blocked in realistic mode.
 * Non-rival same-city clubs (e.g. Arsenal <-> Chelsea, Fulham, Brentford) are allowed.
 */
export const ARCH_RIVAL_PAIRS: readonly (readonly [string, string])[] = [
  // England
  ['arsenal', 'tottenham'],
  ['liverpool', 'man_utd'],
  ['liverpool', 'everton'],
  ['man_city', 'man_utd'],
  ['newcastle', 'sunderland'],
  // Spain
  ['real_madrid', 'barcelona'],
  // Italy
  ['inter', 'ac_milan'],
  ['roma', 'lazio'],
  // Germany
  ['bayern', 'dortmund'],
  // France
  ['psg', 'marseille'],
  // Netherlands
  ['ajax', 'feyenoord'],
  ['ajax', 'psv'],
  // Portugal
  ['benfica', 'porto'],
  ['benfica', 'sporting_cp'],
  ['porto', 'sporting_cp']
];

export const ARCH_RIVAL_GROUPS: readonly (readonly string[])[] = ARCH_RIVAL_PAIRS;

export function areArchRivals(
  _clubs: Record<string, Club>,
  clubAId?: string | null,
  clubBId?: string | null
): boolean {
  if (!clubAId || !clubBId || clubAId === clubBId) return false;
  for (const [a, b] of ARCH_RIVAL_PAIRS) {
    if ((clubAId === a && clubBId === b) || (clubAId === b && clubBId === a)) {
      return true;
    }
  }
  return false;
}

const SUPER_AGENTS = [
  { name: 'Jorge Mendes · Gestifute 经纪行', enName: 'Jorge Mendes · Gestifute', defaultPct: 10 },
  { name: 'Rafaela Pimenta · 国际超级经纪团', enName: 'Rafaela Pimenta · Super Agency', defaultPct: 11 },
  { name: 'Pini Zahavi · Gol 体育经纪', enName: 'Pini Zahavi · Gol Sports', defaultPct: 12 },
  { name: 'Volker Struth · Sports360', enName: 'Volker Struth · Sports360', defaultPct: 8 },
  { name: 'Jonathan Barnett · ICM 球星代理', enName: 'Jonathan Barnett · ICM Stellar', defaultPct: 9 }
] as const;

export function getRecommendedAgentPct(player: Player): number {
  if (player.clubId === null) return 12;
  if (player.ca >= 170) return 11;
  if (player.age <= 21 && player.pa >= 165) return 10;
  return 8;
}

export function computeAgentCommissionFee(
  transferFeeTotal: number,
  weeklyWage: number,
  years: number,
  agentPct: number
): number {
  const safePct = clamp(agentPct, 3, 20);
  const transferCut = Math.round(transferFeeTotal * (safePct / 100));
  const contractCut = Math.round(weeklyWage * 52 * Math.max(1, years) * (safePct / 250));
  return Math.max(25_000, Math.round((transferCut + contractCut) / 5_000) * 5_000);
}

/**
 * Generates actionable super-agent transfer pitches offering realistic discounts
 * with transparent brokerage commission cut.
 */
export function refreshAgentPitches(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return;

  state.agentPitches = (state.agentPitches ?? []).filter(
    (p) => p.expiresOnDate >= state.currentDate && state.players[p.playerId]?.clubId !== userClub.id
  );
  if (state.agentPitches.length >= 4) return;

  const existingPlayerIds = new Set(state.agentPitches.map((p) => p.playerId));
  const pendingPlayerIds = new Set(
    (state.pendingTransfers ?? [])
      .filter((d) => d.stage !== 'completed' && d.stage !== 'collapsed')
      .map((d) => d.playerId)
  );
  const currentMonth = Number((state.currentDate.split('-')[1] ?? '0'));
  const currentYear = Number((state.currentDate.split('-')[0] ?? String(state.season)));
  const currentWinLabel =
    currentMonth >= 6 && currentMonth <= 10 ? `${currentYear}夏窗` : `${currentYear}冬窗`;
  const movedThisWindowIds = new Set(
    (state.globalTransfers ?? [])
      .filter((t) => t.season === state.season && t.windowLabel === currentWinLabel)
      .map((t) => t.playerId)
  );

  const candidates = Object.values(state.players).filter((p) => {
    if (!p.clubId || p.clubId === userClub.id || p.isYouth || p.loanFromClubId) return false;
    if (existingPlayerIds.has(p.id) || pendingPlayerIds.has(p.id) || movedThisWindowIds.has(p.id)) {
      return false;
    }
    if (state.lastFailedTransferDates?.[p.id]) {
      const elapsedMs =
        Date.parse(`${state.currentDate}T00:00:00Z`) -
        Date.parse(`${state.lastFailedTransferDates[p.id]}T00:00:00Z`);
      if (Number.isFinite(elapsedMs) && elapsedMs < 14 * 86_400_000) return false;
    }
    if (areArchRivals(state.clubs, userClub.id, p.clubId)) return false;
    if (p.ca < Math.max(115, userClub.reputation + 40)) return false;
    if (p.marketValue > Math.max(45_000_000, userClub.transferBudget * 1.4)) return false;
    return p.contractEndSeason <= state.season + 1 || p.transferListed || Boolean(p.unhappiness) || p.age <= 24;
  });

  if (candidates.length === 0) return;
  const pick = candidates[randInt(0, candidates.length - 1)];
  const seller = state.clubs[pick.clubId!];
  const agent = SUPER_AGENTS[randInt(0, SUPER_AGENTS.length - 1)];
  const discountRatio = pick.transferListed ? 0.84 : pick.contractEndSeason <= state.season + 1 ? 0.88 : 0.94;
  const askingFee = Math.max(200_000, Math.round((pick.marketValue * discountRatio) / 50_000) * 50_000);
  const commissionPct = clamp(agent.defaultPct + (pick.ca >= 165 ? 2 : 0), 6, 15);
  const agentName = t(agent.name, agent.enName);
  const sellerZh = seller?.shortName ?? '母队';
  const sellerEn = seller ? displayClubName(seller, true) : 'Parent club';
  const pickEn = displayPlayerName(pick);
  const userClubEn = displayClubName(userClub, false);
  const reason = pick.transferListed
    ? t(
        `${sellerZh} 已将其放入可出售名单，经纪人主动寻求下家`,
        `${sellerEn} have transfer-listed the player and the agent is actively seeking a buyer`
      )
    : pick.contractEndSeason <= state.season + 1
      ? t(
          '合同进入最后一年，经纪人争取低价转会窗口套现佣金',
          'Entering the final year of his contract; agent is pushing for a cut-price move'
        )
      : t(
          '客户希望转投更具竞争力的欧战平台',
          'Client is eager to move to a more competitive European club'
        );

  const expiresDate = (() => {
    const d = new Date(`${state.currentDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 14);
    return d.toISOString().slice(0, 10);
  })();

  const pitch: AgentPitchOffer = {
    id: uid('pitch'),
    playerId: pick.id,
    fromClubId: pick.clubId,
    agentName,
    askingFee,
    commissionPct,
    reason,
    createdDate: state.currentDate,
    expiresOnDate: expiresDate
  };
  state.agentPitches.unshift(pitch);

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `💼 超级经纪人推销：${pick.name}（代理报价 ${formatMoney(askingFee)} · 抽成 ${commissionPct}%）`,
      `💼 Agent Pitch: ${pickEn} (${formatMoney(askingFee)} · ${commissionPct}% fee)`
    ),
    subtitle: t(
      `${agent.name} · ${seller?.shortName ?? '海外联赛'} ${positionLabel(pick.position)}`,
      `${agent.enName} · ${seller ? displayClubName(seller, true) : 'Overseas'} ${positionLabel(pick.position)}`
    ),
    senderName: agentName,
    senderRole: t('超级经纪人直推', 'Super-Agent Direct Pitch'),
    body: t(
      `${agent.name} 正式致函 ${userClub.name} 体育总监：${reason}。若我方以 ${formatMoney(askingFee)} 报价并支付 ${commissionPct}% 中介抽成佣金，球员方面愿意立刻跳过繁琐试探进入实质签约。`,
      `${agent.enName} has contacted ${userClubEn}'s Director of Football: ${reason}. If you bid ${formatMoney(askingFee)} with a ${commissionPct}% agent commission, the player is ready to bypass preliminary talks and negotiate personal terms immediately.`
    ),
    relatedClubIds: seller ? [seller.id, userClub.id] : [userClub.id],
    relatedPlayerIds: [pick.id],
    category: 'transfer',
    importance: pick.ca >= 158 ? 'breaking' : 'normal',
    read: false,
    actionTab: 'transfers',
    actionSubTab: 'agent',
    actionLabel: t('前往经纪推销大厅查看', 'Open Agent Offers')
  });
}
