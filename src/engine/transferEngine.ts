import type {
  GameState,
  PendingTransferDeal,
  Player,
  SquadStatus,
  TransferObligation
} from '../types/game';
import {
  addDays,
  calculateFairWage,
  clamp,
  daysBetween,
  formatMoney,
  formatWage,
  positionLabel,
  randInt,
  uid
} from './utils';
import { grantManagerXP } from './managerEngine';
import {
  areArchRivals,
  computeAgentCommissionFee,
  getRecommendedAgentPct
} from './rivalryAndAgentEngine';

export interface TransferBidTerms {
  baseFee: number;
  installmentsFee?: number; // paid over 12 months
  addOnFee: number;
  sellOnPct: number; // 0..30
  round: number;
}

export interface TransferEvalResult {
  outcome: 'accepted' | 'counter' | 'walk_away';
  message: string;
  cooldownBlocked?: boolean;
  counterBaseFee?: number;
  counterInstallmentsFee?: number;
  counterAddOnFee?: number;
  counterSellOnPct?: number;
}

export function getTransferWindowLabel(isoDate: string, fallbackSeason: number): string {
  const [y, m] = isoDate.split('-').map(Number);
  if (!y || !m) return `${fallbackSeason}夏窗`;
  if (m >= 6 && m <= 10) return `${y}夏窗`;
  return `${y}冬窗`;
}

export function isTransferWindowOpen(isoDate: string): boolean {
  const [, m, d] = isoDate.split('-').map(Number);
  if (!m || !d) return false;
  if (m === 7 || m === 8 || (m === 9 && d <= 2)) return true;
  if (m === 1 || (m === 2 && d <= 2)) return true;
  return false;
}

export function getClubOverdraftLimit(club: GameState['clubs'][string]): number {
  return -Math.round(Math.max(15_000_000, club.reputation * 700_000));
}

export function hasPlayerMovedThisWindow(state: GameState, playerId: string): boolean {
  const winLabel = getTransferWindowLabel(state.currentDate, state.season);
  if (
    (state.globalTransfers ?? []).some(
      (t) =>
        t.playerId === playerId &&
        t.season === state.season &&
        t.windowLabel === winLabel &&
        t.kind !== 'free'
    )
  ) {
    return true;
  }
  for (const club of Object.values(state.clubs)) {
    if (
      (club.transferLog ?? []).some(
        (r) =>
          r.playerId === playerId &&
          r.season === state.season &&
          r.windowLabel === winLabel &&
          (r.kind === 'in' || r.kind === 'out')
      )
    ) {
      return true;
    }
  }
  return false;
}

export function getSeasonTransferCount(state: GameState, playerId: string): number {
  const seen = new Set<string>();
  for (const t of state.globalTransfers ?? []) {
    if (t.playerId === playerId && t.season === state.season && t.kind === 'transfer') {
      seen.add(`${t.fromClubId}->${t.toClubId}`);
    }
  }
  return seen.size;
}

export function getTransferCooldownRemaining(
  state: GameState,
  playerId: string
): number {
  const failedAt = state.lastFailedTransferDates?.[playerId];
  if (!failedAt) return 0;
  const elapsed = daysBetween(failedAt, state.currentDate);
  return Math.max(0, 14 - elapsed);
}

export function getClubExpectedValuation(
  state: GameState,
  player: Player
): { expectedFee: number; strategyHint: string } {
  const negDiscount = 1 - Math.max(0, state.manager.attributes.negotiation - 10) * 0.012;
  const potGap = Math.max(0, player.pa - player.ca);
  const contractYearsLeft = Math.max(0, player.contractEndSeason - state.season);

  let mult = 1.08;
  let hint = '当打之年核心定价（接近市场估值）';

  if (player.transferListed) {
    mult = 0.82;
    hint = '挂牌待售球员（存在折价议价空间）';
  } else if (player.age <= 22 && potGap >= 16) {
    mult = 1.28 + Math.min(0.32, potGap * 0.009);
    hint = '高潜新星母队从严要价（往往要求附加二转分成）';
  } else if (player.age >= 30) {
    const ageDrop = clamp((player.age - 29) * 0.06, 0.06, 0.3);
    mult = 0.94 - ageDrop;
    hint = '资深老将合同期折价（实际成交价通常低于账面估值）';
  }

  if (contractYearsLeft <= 1 && !player.transferListed) {
    mult *= 0.88;
    hint += ' · 合同临期折扣';
  }

  const diffMult =
    state.sandbox?.marketDifficulty === 'easy'
      ? 0.85
      : state.sandbox?.marketDifficulty === 'hardcore'
        ? 1.25
        : 1.0;

  let expectedFee = Math.max(
    100_000,
    Math.round((player.marketValue * mult * negDiscount * diffMult) / 50_000) * 50_000
  );
  const pitch = (state.agentPitches ?? []).find((p) => p.playerId === player.id);
  if (pitch && pitch.askingFee < expectedFee) {
    expectedFee = pitch.askingFee;
    hint = `经纪人主动推销折价通道（参考成交价 ${formatMoney(pitch.askingFee)} · 抽成 ${pitch.commissionPct}%）`;
  }
  return { expectedFee, strategyHint: hint };
}

export function checkPlayerWillingness(
  state: GameState,
  player: Player
): { willing: boolean; reason?: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const isTier2 = userLeague?.tier === 2;

  if (player.clubId && areArchRivals(state.clubs, state.userClubId, player.clubId)) {
    const rivalClub = state.clubs[player.clubId];
    return {
      willing: false,
      reason: `【德比死敌禁令】${rivalClub?.name ?? '对方俱乐部'} 与 ${userClub.name} 为同城/百年死敌，董事会及球员本人严词拒绝任何直接转会或租借！`
    };
  }

  if (isTier2 && player.ca >= 145) {
    return {
      willing: false,
      reason: `${player.name}（CA ${player.ca}）认为自身具备顶级联赛实力，拒绝前往次级联赛 ${userClub.name} 踢球。`
    };
  }
  const repGap = player.ca - 85 - userClub.reputation;
  if (player.ca >= 160 && userClub.reputation < 88 && repGap > 12) {
    return {
      willing: false,
      reason: `${player.name} 希望争夺欧冠与最高级别荣誉，认为 ${userClub.name}（声望 ${userClub.reputation}）暂时缺乏足够竞技吸引力，拒绝展开个人谈判。`
    };
  }
  if (player.ca >= 138 && userClub.reputation < 62) {
    return {
      willing: false,
      reason: `${player.name} 的经纪人直接回绝了接触，表示球员现阶段不会考虑低声望俱乐部。`
    };
  }
  return { willing: true };
}

export function evaluateTransferProposal(
  state: GameState,
  playerId: string,
  terms: TransferBidTerms
): TransferEvalResult {
  const userClub = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player) return { outcome: 'walk_away', message: '未找到该球员。' };

  const cooldownLeft = getTransferCooldownRemaining(state, playerId);
  if (cooldownLeft > 0) {
    return {
      outcome: 'walk_away',
      cooldownBlocked: true,
      message: `上次谈判破裂后对方已拉黑接触，至少需等待 ${cooldownLeft} 天后（满2周）才可再次报价！`
    };
  }

  if (player.clubId && hasPlayerMovedThisWindow(state, playerId)) {
    return {
      outcome: 'walk_away',
      cooldownBlocked: true,
      message: `${player.name} 在本转会窗内已完成过一次转会/租借注册，按足球转会规范同一窗口内无法再次转会！`
    };
  }
  if (player.clubId && getSeasonTransferCount(state, playerId) >= 2) {
    return {
      outcome: 'walk_away',
      cooldownBlocked: true,
      message: `${player.name} 本赛季已达转会注册次数上限（FIFA 规定单季最多效力 2 家新俱乐部），本赛季无法再次转会！`
    };
  }

  const willingness = checkPlayerWillingness(state, player);
  if (!willingness.willing) {
    return {
      outcome: 'walk_away',
      message: willingness.reason!
    };
  }

  const installments = terms.installmentsFee ?? 0;
  const totalCommitment = terms.baseFee + installments;

  // Anti-exploit: block immediate same-season re-buy of recently sold player & zero-cash installment cheesing
  if (
    (userClub.transferLog ?? []).some(
      (r) => r.kind === 'out' && r.playerId === player.id && r.season === state.season
    )
  ) {
    return {
      outcome: 'walk_away',
      message: `${player.name} 本赛季刚刚离开我方阵营，转会规则暂不支持同季直接回购。`
    };
  }
  if (installments > 0 && terms.baseFee < installments * 0.4 && totalCommitment > 2_000_000) {
    const minCash = Math.round((totalCommitment * 0.45) / 50_000) * 50_000;
    return {
      outcome: 'counter',
      message: '对方拒绝空手套白狼式纯分期结构，要求首付现金至少占总报价的 45%。',
      counterBaseFee: minCash,
      counterInstallmentsFee: Math.max(0, totalCommitment - minCash),
      counterAddOnFee: terms.addOnFee,
      counterSellOnPct: terms.sellOnPct
    };
  }

  // Check against authorized transferBudget (do not falsely reject when budget is available even if cash fluctuates)
  if (totalCommitment > userClub.transferBudget) {
    return {
      outcome: 'counter',
      message: `报价首付+分期（${formatMoney(totalCommitment)}）超出可用转会预算（${formatMoney(userClub.transferBudget)}）。`,
      counterBaseFee: Math.min(terms.baseFee, Math.max(50_000, userClub.transferBudget - installments)),
      counterInstallmentsFee: Math.min(installments, Math.round(userClub.transferBudget * 0.4))
    };
  }
  if (userClub.balance - terms.baseFee < getClubOverdraftLimit(userClub)) {
    return {
      outcome: 'counter',
      message: `俱乐部亏损透支已触及财政公平（PSR/FFP）红线（上限 ${formatMoney(Math.abs(getClubOverdraftLimit(userClub)))}），董事会暂无法批复 ${formatMoney(terms.baseFee)} 即期首付。`,
      counterBaseFee: Math.max(50_000, Math.round((userClub.transferBudget * 0.55) / 50_000) * 50_000),
      counterInstallmentsFee: Math.min(installments, Math.round(userClub.transferBudget * 0.45))
    };
  }

  const sellingClub = player.clubId ? state.clubs[player.clubId] : null;
  const { expectedFee } = getClubExpectedValuation(state, player);
  // Realistic clause weighting: cap add-on valuation at 40% of guaranteed fee and prevent sell-on cheesing
  const cappedAddOn = Math.min(Math.max(0, terms.addOnFee), Math.round(totalCommitment * 0.4));
  const safeSellOnPct = clamp(terms.sellOnPct, 0, 25);
  const sellOnWeight = player.age <= 22 ? 0.005 : 0.003;
  const effectiveOffer =
    terms.baseFee +
    installments * 0.88 +
    cappedAddOn * 0.55 +
    player.marketValue * (safeSellOnPct * sellOnWeight);

  if (effectiveOffer >= expectedFee) {
    return {
      outcome: 'accepted',
      message: `${sellingClub?.name ?? '对方'} 接受了总结构 ${formatMoney(
        terms.baseFee + installments + terms.addOnFee
      )}（现金${formatMoney(terms.baseFee)}+分期${formatMoney(installments)}+二转${terms.sellOnPct}%）的报价！`
    };
  }

  if (terms.round >= 4 || effectiveOffer < expectedFee * 0.56) {
    return {
      outcome: 'walk_away',
      message: `${sellingClub?.name ?? '对方'} 认为报价诚意严重不足，已中止谈判桌！未来 14 天内将不再接受关于 ${player.name} 的报价。`
    };
  }

  const gap = expectedFee - effectiveOffer;
  const suggestedBase = Math.max(
    50_000,
    Math.round((terms.baseFee + gap * 0.65) / 50_000) * 50_000
  );
  const suggestedInstallments = Math.max(
    0,
    Math.round((installments + gap * 0.25) / 50_000) * 50_000
  );
  const minSellOn = player.age <= 22 ? 15 : 10;
  return {
    outcome: 'counter',
    message: `${sellingClub?.name ?? '对方'} 提出还价：建议首付 ${formatMoney(
      suggestedBase
    )} + 分期 ${formatMoney(suggestedInstallments)}，或提高浮动/二转条款。`,
    counterBaseFee: suggestedBase,
    counterInstallmentsFee: suggestedInstallments,
    counterAddOnFee: terms.addOnFee,
    counterSellOnPct: Math.min(25, Math.max(terms.sellOnPct, minSellOn))
  };
}

export interface ContractTerms {
  weeklyWage: number;
  signingBonus: number;
  agentFee?: number;
  agentCommissionPct?: number;
  goalBonus?: number;
  years: number;
  squadStatus: SquadStatus;
  round: number;
}

export interface ContractEvalResult {
  outcome: 'accepted' | 'counter' | 'walk_away';
  message: string;
  counterWage?: number;
  counterBonus?: number;
}

export function evaluateContractProposal(
  state: GameState,
  playerId: string,
  terms: ContractTerms
): ContractEvalResult {
  const player = state.players[playerId];
  const userClub = state.clubs[state.userClubId];
  if (!player) return { outcome: 'walk_away', message: '球员已离开谈判桌。' };

  const willingness = checkPlayerWillingness(state, player);
  if (!willingness.willing) {
    return { outcome: 'walk_away', message: willingness.reason! };
  }

  const negFactor = 1 - Math.max(0, state.manager.attributes.negotiation - 10) * 0.012;
  const fairWage = calculateFairWage(player.ca, userClub.leagueId);
  const rolePenalty =
    player.ca >= 155 && terms.squadStatus !== '核心主力'
      ? 1.25
      : player.ca >= 135 && terms.squadStatus === '替补球员'
        ? 1.22
        : terms.squadStatus === '核心主力'
          ? 0.94
          : 1.0;
  const minWage = Math.round((fairWage * negFactor * rolePenalty) / 500) * 500;
  const bonusEquivalent = Math.round(terms.signingBonus / (52 * terms.years));
  const perfBonusEquivalent = Math.round(((terms.goalBonus ?? 0) * 0.25) / 100) * 100;
  const effectiveAgentFee =
    terms.agentFee !== undefined
      ? terms.agentFee
      : terms.agentCommissionPct !== undefined
        ? computeAgentCommissionFee(0, terms.weeklyWage, terms.years, terms.agentCommissionPct)
        : Math.round(terms.signingBonus * 0.25);
  const agentBoost = effectiveAgentFee >= fairWage * 2 ? 0.96 : 1.0;
  const targetEffective = minWage * agentBoost;

  const upfrontCash = terms.signingBonus + effectiveAgentFee;
  if (upfrontCash > Math.max(userClub.balance + 20_000_000, userClub.transferBudget)) {
    return {
      outcome: 'counter',
      message: '签字费与经纪人佣金支出过高，超出俱乐部可承受现金范围。',
      counterWage: minWage,
      counterBonus: Math.min(terms.signingBonus, Math.max(25_000, Math.round(userClub.transferBudget * 0.08)))
    };
  }

  if (terms.weeklyWage + bonusEquivalent + perfBonusEquivalent >= targetEffective) {
    return {
      outcome: 'accepted',
      message: `${player.name} 及其经纪人对「${terms.squadStatus}」定位与 ${formatWage(
        terms.weeklyWage
      )} 的薪资待遇非常满意，同意签字加盟！`
    };
  }

  if (terms.round >= 4 || terms.weeklyWage < minWage * 0.58) {
    return {
      outcome: 'walk_away',
      message: `${player.name} 的经纪人对报价感到失望，个人条款谈判破裂！未来 14 天内将不再重启接触。`
    };
  }

  return {
    outcome: 'counter',
    message: `经纪人回价：若定位为「${terms.squadStatus}」，希望周薪达到 ${formatWage(
      minWage
    )}，签字费 ${formatMoney(Math.max(terms.signingBonus, fairWage * 4))}。`,
    counterWage: minWage,
    counterBonus: Math.max(terms.signingBonus, fairWage * 4)
  };
}

export function stampFailedTransferCooldown(state: GameState, playerId: string): void {
  state.lastFailedTransferDates ??= {};
  state.lastFailedTransferDates[playerId] = state.currentDate;
}

export function completeTransferSigning(
  state: GameState,
  playerId: string,
  bid: TransferBidTerms,
  contract: ContractTerms
): { ok: boolean; message: string } {
  const userClub = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player) return { ok: false, message: '未找到球员。' };

  const installments = bid.installmentsFee ?? 0;
  const agentPct = contract.agentCommissionPct ?? getRecommendedAgentPct(player);
  const agentFee =
    contract.agentFee !== undefined
      ? contract.agentFee
      : computeAgentCommissionFee(bid.baseFee + installments, contract.weeklyWage, contract.years, agentPct);
  const upfrontCash = bid.baseFee + contract.signingBonus + agentFee;
  const totalBudgetHit = bid.baseFee + installments;

  if (totalBudgetHit > userClub.transferBudget || userClub.balance - upfrontCash < getClubOverdraftLimit(userClub)) {
    return {
      ok: false,
      message: `转会预算或财政公平红线不足：本笔需占用预算 ${formatMoney(totalBudgetHit)}，可用预算 ${formatMoney(userClub.transferBudget)}。`
    };
  }

  const currentWageBill =
    Object.values(state.players)
      .filter((p) => p.clubId === userClub.id)
      .reduce((s, p) => s + p.wage, 0) +
    Object.values(state.staff)
      .filter((st) => st.clubId === userClub.id)
      .reduce((s, st) => s + st.wage, 0) -
    (player.clubId === userClub.id ? player.wage : 0);
  if (currentWageBill + contract.weeklyWage > userClub.wageBudget * 1.15) {
    return {
      ok: false,
      message: `周薪额度超限！签约后周薪总支出（${formatWage(currentWageBill + contract.weeklyWage)}）将超出俱乐部工资帽 115% 警戒线，请先清理冗余高薪或增拨预算。`
    };
  }

  const windowLabel = getTransferWindowLabel(state.currentDate, state.season);
  const totalTransferPrice = bid.baseFee + installments;
  const sellingClub = player.clubId ? state.clubs[player.clubId] : null;
  state.transferObligations ??= [];

  // Settle any existing sell-on clause owed by the selling club on this player
  if (sellingClub && totalTransferPrice > 0) {
    for (const ob of state.transferObligations) {
      if (
        !ob.settled &&
        ob.type === 'sell_on_clause' &&
        ob.playerId === player.id &&
        ob.payerClubId === sellingClub.id &&
        (ob.sellOnPct ?? 0) > 0
      ) {
        const cut = Math.round(totalTransferPrice * ((ob.sellOnPct ?? 0) / 100));
        const beneficiary = state.clubs[ob.payeeClubId];
        if (beneficiary && cut > 0) {
          sellingClub.balance -= cut;
          beneficiary.balance += cut;
          beneficiary.financeHistory.unshift({
            id: uid('fin'),
            date: state.currentDate,
            season: state.season,
            category: 'transfer',
            description: `二次转会分成到账：${player.name} (${ob.sellOnPct}%)`,
            amount: cut
          });
        }
        ob.settled = true;
      }
    }
  }

  if (sellingClub) {
    sellingClub.balance += bid.baseFee;
    const sellShareRatio = clamp((sellingClub.budgetPools?.transferSharePct ?? 75) / 100, 0.4, 0.9);
    sellingClub.transferBudget += Math.round(totalTransferPrice * sellShareRatio);
    sellingClub.tactics.lineup = sellingClub.tactics.lineup.map((id) => (id === player.id ? '' : id));
    sellingClub.tactics.bench = sellingClub.tactics.bench.filter((id) => id !== player.id);
    (sellingClub.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel,
      kind: 'out',
      playerName: player.name,
      playerId: player.id,
      age: player.age,
      posLabel: positionLabel(player.position),
      nationality: player.nationality,
      otherClubName: userClub.name,
      feeText: formatMoney(totalTransferPrice),
      feeAmount: totalTransferPrice
    });

    if (installments > 0) {
      const monthly = Math.max(10_000, Math.round(installments / 12));
      state.transferObligations.push({
        id: uid('ob'),
        type: 'installment',
        playerId: player.id,
        playerName: player.name,
        payerClubId: userClub.id,
        payeeClubId: sellingClub.id,
        totalAmount: installments,
        remainingAmount: installments,
        monthlyAmount: monthly,
        remainingMonths: 12
      });
    }
    if (bid.addOnFee > 0) {
      state.transferObligations.push({
        id: uid('ob'),
        type: 'appearance_addon',
        playerId: player.id,
        playerName: player.name,
        payerClubId: userClub.id,
        payeeClubId: sellingClub.id,
        totalAmount: bid.addOnFee,
        remainingAmount: bid.addOnFee,
        triggerAppearances: (player.careerTotals?.appearances ?? 0) + 25
      });
    }
    if (bid.sellOnPct > 0) {
      state.transferObligations.push({
        id: uid('ob'),
        type: 'sell_on_clause',
        playerId: player.id,
        playerName: player.name,
        payerClubId: userClub.id,
        payeeClubId: sellingClub.id,
        totalAmount: 0,
        remainingAmount: 0,
        sellOnPct: bid.sellOnPct
      });
    }
  }
  if ((contract.goalBonus ?? 0) > 0) {
    state.transferObligations.push({
      id: uid('ob'),
      type: 'goal_bonus',
      playerId: player.id,
      playerName: player.name,
      payerClubId: userClub.id,
      payeeClubId: 'player',
      totalAmount: 0,
      remainingAmount: 0,
      perGoalAmount: contract.goalBonus
    });
  }

  userClub.balance -= upfrontCash;
  userClub.transferBudget -= totalBudgetHit;
  userClub.influence = clamp((userClub.influence ?? userClub.reputation) + (player.ca >= 165 ? 2 : 1), 10, 100);
  (userClub.transferLog ??= []).unshift({
    id: uid('tr'),
    season: state.season,
    windowLabel,
    kind: 'in',
    playerName: player.name,
    playerId: player.id,
    age: player.age,
    posLabel: positionLabel(player.position),
    nationality: player.nationality,
    otherClubName: sellingClub?.name ?? '自由身',
    feeText: formatMoney(totalTransferPrice),
    feeAmount: totalTransferPrice
  });

  player.clubId = userClub.id;
  player.isYouth = false;
  player.squadTier = 'first';
  player.registeredLeague = true;
  player.registeredEurope = true;
  player.transferListed = false;
  player.loanListed = false;
  player.loanFromClubId = undefined;
  player.loanOriginalClubId = undefined;
  player.loanEndSeason = undefined;
  player.loanBuyOptionFee = undefined;
  player.wage = contract.weeklyWage;
  player.squadStatus = contract.squadStatus;
  player.contractEndSeason = state.season + contract.years;
  player.morale = 90;
  state.agentPitches = (state.agentPitches ?? []).filter((p) => p.playerId !== player.id);
  grantManagerXP(state, 30);

  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'transfer',
    description: `转会签下 ${player.name} (首付${formatMoney(bid.baseFee)}+分期${formatMoney(installments)}+签字费${formatMoney(contract.signingBonus)}+经纪抽成${formatMoney(agentFee)})`,
    amount: -upfrontCash
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `Here We Go! ${player.name} 正式加盟 ${userClub.name}`,
    subtitle: `${windowLabel}重磅官宣 · 总包 ${formatMoney(totalTransferPrice + bid.addOnFee)} · 签约 ${contract.years} 年`,
    senderName: 'Fabrizio Romano / 体育转会台',
    senderRole: '权威转会记者',
    body: `历经数周拉锯磋商，${userClub.name} 体育总监终于在今日与 ${sellingClub?.name ?? '球员团队'} 签署全部文件，正式将 ${player.age} 岁的 ${positionLabel(player.position)} ${player.name}（CA ${player.ca}）招致麾下。`,
    paragraphs: [
      `【转会结构拆解】本笔交易基础首付 ${formatMoney(bid.baseFee)}，12个月分期 ${formatMoney(installments)}，另有 ${formatMoney(bid.addOnFee)} 出场表现浮动条款与 ${bid.sellOnPct}% 未来转会分成；经纪人抽成佣金 ${formatMoney(agentFee)}（费率 ${agentPct}%）。`,
      `【更衣室与战术影响】球员将身穿核心战袍出战，签下周薪 ${formatWage(contract.weeklyWage)} 的 ${contract.years} 年长约，签字费 ${formatMoney(contract.signingBonus)}，定位「${contract.squadStatus}」。媒体普遍认为这笔补强将显著提升球队争夺目标的底气！`
    ],
    quote: `“从接到 ${state.manager.name} 的战术邀约电话开始，我就决定要来到${userClub.stadiumName}踢球！”`,
    relatedClubIds: sellingClub ? [userClub.id, sellingClub.id] : [userClub.id],
    relatedPlayerIds: [player.id],
    category: 'transfer',
    importance: 'breaking',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'board',
    actionLabel: '前往战术板安排首秀'
  });

  state.globalTransfers ??= [];
  const targetLeague = state.leagues[userClub.leagueId];
  state.globalTransfers.unshift({
    id: uid('gtr'),
    date: state.currentDate,
    season: state.season,
    windowLabel,
    playerId: player.id,
    playerName: player.name,
    age: player.age,
    posLabel: positionLabel(player.position),
    ca: player.ca,
    fromClubId: sellingClub?.id ?? 'free',
    fromClubName: sellingClub?.name ?? '自由身',
    toClubId: userClub.id,
    toClubName: userClub.name,
    leagueId: userClub.leagueId,
    leagueName: targetLeague?.name ?? userClub.country,
    fee: totalTransferPrice,
    kind: sellingClub ? 'transfer' : 'free',
    storyHeadline: `Here We Go! ${userClub.shortName} ${formatMoney(totalTransferPrice)} 签下 ${player.name}`
  });

  return { ok: true, message: `签约完成！${player.name} 正式穿上 ${userClub.shortName} 战袍！` };
}

/**
 * Handles multi-round AI-to-User counter-offer negotiation for incoming transfer or loan offers!
 */
export function counterIncomingOffer(
  state: GameState,
  offerId: string,
  askedFee: number,
  askedSellOnPct = 0,
  askedWagePct?: number,
  askedBuyOptionFee?: number
): { ok: boolean; accepted?: boolean; walkedAway?: boolean; message: string } {
  const offer = state.transferOffers.find(
    (o) => o.id === offerId && (o.status === 'pending' || o.status === 'countered')
  );
  if (!offer) return { ok: false, message: '该报价已失效。' };

  const player = state.players[offer.playerId];
  const buyer = state.clubs[offer.fromClubId];
  const userClub = state.clubs[state.userClubId];
  if (!player || !buyer || player.clubId !== userClub.id) {
    offer.status = 'rejected';
    return { ok: false, message: '球员状态变更，报价失效。' };
  }

  const round = (offer.round ?? 1) + 1;
  offer.round = round;
  const negBoost = 1 + Math.max(0, state.manager.attributes.negotiation - 10) * 0.015;

  // Incoming LOAN counter-offer negotiation!
  if (offer.kind === 'loan') {
    const desiredWagePct = clamp(Math.round(askedWagePct ?? offer.wagePct ?? 80), 30, 100);
    const desiredFee = Math.max(0, askedFee);
    const desiredBuyOption = Math.max(0, askedBuyOptionFee ?? offer.buyOptionFee ?? 0);
    const maxLoanFee = Math.min(
      Math.max(1_000_000, buyer.transferBudget),
      Math.round((player.marketValue * 0.14 * negBoost) / 50_000) * 50_000
    );
    const maxWagePct = clamp(Math.round(88 + (state.manager.attributes.negotiation - 10) * 1.2), 75, 100);
    const maxBuyout = Math.round((player.marketValue * 1.45) / 50_000) * 50_000;

    if (desiredFee <= maxLoanFee && desiredWagePct <= maxWagePct && (desiredBuyOption === 0 || desiredBuyOption <= maxBuyout)) {
      offer.fee = desiredFee;
      offer.wagePct = desiredWagePct;
      offer.buyOptionFee = desiredBuyOption > 0 ? desiredBuyOption : undefined;
      acceptOutgoingLoanOffer(state, offer.id, true);
      return {
        ok: true,
        accepted: true,
        message: `${buyer.name} 同意了你的外租条件（租借费 ${formatMoney(desiredFee)} · 承担 ${desiredWagePct}% 周薪${desiredBuyOption > 0 ? ` · 买断条款 ${formatMoney(desiredBuyOption)}` : ''}），外租交易正式达成！`
      };
    }

    if (round >= 4 || desiredFee > maxLoanFee * 1.5) {
      offer.status = 'rejected';
      offer.lastMessage = `${buyer.name} 认为租借费用或周薪承担比例要求过高，放弃本次租借谈判。`;
      return {
        ok: true,
        walkedAway: true,
        message: `${buyer.name} 认为外租条件过于苛刻，正式撤回租借意向。`
      };
    }

    const nextFee = Math.min(maxLoanFee, Math.round(((offer.fee + Math.min(desiredFee, maxLoanFee)) / 2) / 50_000) * 50_000);
    const nextWage = Math.min(maxWagePct, Math.round(((offer.wagePct ?? 70) + desiredWagePct) / 2));
    offer.fee = nextFee;
    offer.wagePct = nextWage;
    if (desiredBuyOption > 0) {
      offer.buyOptionFee = Math.min(maxBuyout, desiredBuyOption);
    }
    offer.status = 'countered';
    offer.lastMessage = `${buyer.name}（第${round}/4轮）：最新让步租借方案为租借费 ${formatMoney(nextFee)}、承担 ${nextWage}% 周薪${offer.buyOptionFee ? `、买断条款 ${formatMoney(offer.buyOptionFee)}` : ''}。`;
    return { ok: true, message: offer.lastMessage };
  }

  const hardCeiling =
    offer.maxAcceptableFee ??
    Math.min(
      buyer.transferBudget,
      Math.round((player.marketValue * (player.age <= 22 ? 1.48 : 1.24) * negBoost) / 50_000) * 50_000
    );
  offer.maxAcceptableFee = hardCeiling;

  const effectiveAsked = askedFee * (1 + askedSellOnPct * 0.004);
  if (effectiveAsked <= hardCeiling && askedFee <= Math.max(buyer.balance + 20_000_000, buyer.transferBudget)) {
    offer.fee = askedFee;
    offer.sellOnPct = askedSellOnPct;
    // Complete sale immediately!
    finalizeIncomingSale(state, offer);
    return {
      ok: true,
      accepted: true,
      message: `${buyer.name} 同意了你的还价 ${formatMoney(askedFee)}（含 ${askedSellOnPct}% 二转）！${player.name} 交易正式敲定！`
    };
  }

  if (round >= 4 || askedFee > hardCeiling * 1.32) {
    offer.status = 'rejected';
    offer.lastMessage = `${buyer.name} 认为要价 ${formatMoney(askedFee)} 超出心理底线，已撤回报价退出谈判。`;
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: `谈判破裂：${buyer.shortName} 放弃求购 ${player.name}`,
      subtitle: '转会要价分歧过大',
      senderName: `${userClub.shortName} 转会总监`,
      senderRole: '转会室战报',
      body: `我方对 ${player.name} 坚持索要 ${formatMoney(askedFee)}，但 ${buyer.name} 最终拒绝继续抬价并正式退出谈判。`,
      relatedClubIds: [userClub.id, buyer.id],
      relatedPlayerIds: [player.id],
      category: 'transfer',
      read: false
    });
    return {
      ok: true,
      walkedAway: true,
      message: `${buyer.name} 认为要价过高，撤回了全部报价退出谈判！`
    };
  }

  // Buyer proposes higher counter offer halfway to ceiling
  const nextOffer = Math.min(
    hardCeiling,
    Math.max(offer.fee + 100_000, Math.round(((offer.fee + Math.min(askedFee, hardCeiling)) / 2) / 50_000) * 50_000)
  );
  offer.fee = nextOffer;
  offer.status = 'countered';
  offer.lastMessage = `${buyer.name}（第${round}/4轮）：无法完全满足 ${formatMoney(askedFee)}，最新让步报价提高至 ${formatMoney(nextOffer)}。`;
  return {
    ok: true,
    message: offer.lastMessage
  };
}

export function finalizeIncomingSale(state: GameState, offer: GameState['transferOffers'][number]): void {
  const player = state.players[offer.playerId];
  const buyer = state.clubs[offer.fromClubId];
  const userClub = state.clubs[state.userClubId];
  if (!player || !buyer || !userClub) return;

  const windowLabel = getTransferWindowLabel(state.currentDate, state.season);
  offer.status = 'accepted';
  buyer.balance -= offer.fee;
  buyer.transferBudget = Math.max(0, buyer.transferBudget - offer.fee);
  userClub.balance += offer.fee;
  const sharePct = clamp(userClub.budgetPools?.transferSharePct ?? 75, 35, 90);
  userClub.transferBudget += Math.round(offer.fee * (sharePct / 100));

  state.transferObligations ??= [];
  // Settle any active sell-on clause owed by userClub on this player
  for (const ob of state.transferObligations) {
    if (
      !ob.settled &&
      ob.type === 'sell_on_clause' &&
      ob.playerId === player.id &&
      ob.payerClubId === userClub.id &&
      (ob.sellOnPct ?? 0) > 0
    ) {
      const cut = Math.round(offer.fee * ((ob.sellOnPct ?? 0) / 100));
      const beneficiary = state.clubs[ob.payeeClubId];
      if (beneficiary && cut > 0) {
        userClub.balance -= cut;
        beneficiary.balance += cut;
        userClub.financeHistory.unshift({
          id: uid('fin'),
          date: state.currentDate,
          season: state.season,
          category: 'transfer',
          description: `履行二转分成条款：支付 ${beneficiary.shortName} (${ob.sellOnPct}%)`,
          amount: -cut
        });
      }
      ob.settled = true;
    }
  }
  if ((offer.sellOnPct ?? 0) > 0) {
    const newSellOn: TransferObligation = {
      id: uid('ob'),
      type: 'sell_on_clause',
      playerId: player.id,
      playerName: player.name,
      payerClubId: buyer.id,
      payeeClubId: userClub.id,
      totalAmount: 0,
      remainingAmount: 0,
      sellOnPct: offer.sellOnPct
    };
    state.transferObligations.push(newSellOn);
  }

  userClub.tactics.lineup = userClub.tactics.lineup.map((id) => (id === player.id ? '' : id));
  userClub.tactics.bench = userClub.tactics.bench.filter((id) => id !== player.id);

  // Cancel any stale pending transfer deals involving this newly sold player
  for (const d of state.pendingTransfers ?? []) {
    if (d.playerId === player.id && d.stage !== 'completed' && d.stage !== 'collapsed') {
      d.stage = 'collapsed';
      d.lastMessage = `${player.name} 已被出售至 ${buyer.shortName}，相关待处理流程自动关闭。`;
    }
  }

  state.globalTransfers ??= [];
  const buyerLeague = state.leagues[buyer.leagueId];
  state.globalTransfers.unshift({
    id: uid('gtr'),
    date: state.currentDate,
    season: state.season,
    windowLabel,
    playerId: player.id,
    playerName: player.name,
    age: player.age,
    posLabel: positionLabel(player.position),
    ca: player.ca,
    fromClubId: userClub.id,
    fromClubName: userClub.name,
    toClubId: buyer.id,
    toClubName: buyer.name,
    leagueId: buyer.leagueId,
    leagueName: buyerLeague?.name ?? buyer.country,
    fee: offer.fee,
    kind: 'transfer',
    storyHeadline: `重磅转出：${buyer.shortName} ${formatMoney(offer.fee)} 签下 ${userClub.shortName} ${player.name}`
  });

  (userClub.transferLog ??= []).unshift({
    id: uid('tr'),
    season: state.season,
    windowLabel,
    kind: 'out',
    playerName: player.name,
    playerId: player.id,
    age: player.age,
    posLabel: positionLabel(player.position),
    nationality: player.nationality,
    otherClubName: buyer.name,
    feeText: formatMoney(offer.fee),
    feeAmount: offer.fee
  });
  (buyer.transferLog ??= []).unshift({
    id: uid('tr'),
    season: state.season,
    windowLabel,
    kind: 'in',
    playerName: player.name,
    playerId: player.id,
    age: player.age,
    posLabel: positionLabel(player.position),
    nationality: player.nationality,
    otherClubName: userClub.name,
    feeText: formatMoney(offer.fee),
    feeAmount: offer.fee
  });

  player.clubId = buyer.id;
  player.transferListed = false;

  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'transfer',
    description: `谈判出售 ${player.name} 至 ${buyer.shortName}`,
    amount: offer.fee
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `重磅转出：${player.name} ${formatMoney(offer.fee)} 转投 ${buyer.shortName}`,
    subtitle: `${windowLabel} · 转会费 +${sharePct}% 已划入引援预算`,
    senderName: `${userClub.shortName} 官方公告`,
    senderRole: '俱乐部董事会',
    body: `经过多轮拉锯议价，${userClub.name} 与 ${buyer.name} 就 ${player.name} 转会达成一致，成交价 ${formatMoney(offer.fee)}！`,
    paragraphs: [
      `此笔转出交易净收入为俱乐部账面增加了 ${formatMoney(offer.fee)} 现金流，其中 ${formatMoney(Math.round(offer.fee * (sharePct / 100)))} 已按照当前 ${sharePct}% 转会留成比例划入主帅引援预算。`,
      `体育总监建议尽早考察替代者人选以维持阵容厚度。`
    ],
    relatedPlayerIds: [player.id],
    relatedClubIds: [userClub.id, buyer.id],
    category: 'transfer',
    importance: 'breaking',
    read: false
  });
}

export interface LoanTerms {
  loanFee: number;
  wagePct: number;
  buyOptionFee: number;
  squadStatus: SquadStatus;
}

export function evaluateAndCompleteLoan(
  state: GameState,
  playerId: string,
  terms: LoanTerms
): { ok: boolean; message: string } {
  const userClub = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player || !player.clubId) {
    return { ok: false, message: '自由球员无法租借，请直接免签。' };
  }
  if (player.clubId === userClub.id || player.loanFromClubId) {
    return { ok: false, message: '该球员当前不可被租借。' };
  }
  const cooldown = getTransferCooldownRemaining(state, playerId);
  if (cooldown > 0) {
    return { ok: false, message: `谈判冷却期尚余 ${cooldown} 天（需满2周后重谈）。` };
  }
  if (!isTransferWindowOpen(state.currentDate)) {
    return { ok: false, message: '当前转会窗口已关闭，暂无法完成租借注册！请在夏窗或冬窗开启后操作。' };
  }
  if (hasPlayerMovedThisWindow(state, playerId)) {
    return { ok: false, message: `${player.name} 本转会窗已完成过转会/租借，同一窗口内无法再次租借转投。` };
  }
  const willing = checkPlayerWillingness(state, player);
  if (!willing.willing) return { ok: false, message: willing.reason! };

  if (terms.loanFee > userClub.transferBudget || terms.loanFee > userClub.balance - getClubOverdraftLimit(userClub)) {
    return { ok: false, message: `可用转会预算（${formatMoney(userClub.transferBudget)}）或现金余额不足以支付租借费。` };
  }

  const parentClub = state.clubs[player.clubId];
  if (!player.loanListed && !player.transferListed && player.ca >= 158 && player.age >= 23) {
    return {
      ok: false,
      message: `${parentClub?.name ?? '对方'} 拒绝外租核心主力 ${player.name}，仅考虑永久转会报价。`
    };
  }

  const minWagePct = player.loanListed ? 40 : 60;
  const minLoanFee = player.loanListed ? 0 : Math.round((player.marketValue * 0.05) / 50_000) * 50_000;
  if (terms.wagePct < minWagePct || terms.loanFee < minLoanFee) {
    return {
      ok: false,
      message: `${parentClub?.name ?? '对方'} 拒绝了租借条件：要求至少承担 ${minWagePct}% 周薪及 ${formatMoney(
        minLoanFee
      )} 租借费。`
    };
  }

  if (terms.buyOptionFee > 0 && terms.buyOptionFee < player.marketValue * 0.9) {
    return {
      ok: false,
      message: `${parentClub?.name ?? '对方'} 认为买断条款过低，要求买断金额至少 ${formatMoney(
        Math.round((player.marketValue * 0.95) / 50_000) * 50_000
      )}。`
    };
  }

  const windowLabel = getTransferWindowLabel(state.currentDate, state.season);
  if (parentClub) {
    parentClub.balance += terms.loanFee;
    const parentShare = clamp((parentClub.budgetPools?.transferSharePct ?? 75) / 100, 0.4, 0.9);
    parentClub.transferBudget += Math.round(terms.loanFee * parentShare);
    parentClub.tactics.lineup = parentClub.tactics.lineup.map((id) => (id === player.id ? '' : id));
    parentClub.tactics.bench = parentClub.tactics.bench.filter((id) => id !== player.id);
    (parentClub.transferLog ??= []).unshift({
      id: uid('tr'),
      season: state.season,
      windowLabel,
      kind: 'out',
      playerName: player.name,
      playerId: player.id,
      age: player.age,
      posLabel: positionLabel(player.position),
      nationality: player.nationality,
      otherClubName: `${userClub.shortName} (外租)`,
      feeText: terms.loanFee > 0 ? `租借 ${formatMoney(terms.loanFee)}` : '纯外租',
      feeAmount: terms.loanFee
    });
  }
  (userClub.transferLog ??= []).unshift({
    id: uid('tr'),
    season: state.season,
    windowLabel,
    kind: 'loan_in',
    playerName: player.name,
    playerId: player.id,
    age: player.age,
    posLabel: positionLabel(player.position),
    nationality: player.nationality,
    otherClubName: parentClub?.name ?? '租借加盟',
    feeText: terms.loanFee > 0 ? `租借 ${formatMoney(terms.loanFee)}` : '纯租借',
    feeAmount: terms.loanFee
  });
  userClub.balance -= terms.loanFee;
  userClub.transferBudget = Math.max(0, userClub.transferBudget - terms.loanFee);
  state.globalTransfers ??= [];
  state.globalTransfers.unshift({
    id: uid('gtr'),
    date: state.currentDate,
    season: state.season,
    windowLabel,
    playerId: player.id,
    playerName: player.name,
    age: player.age,
    posLabel: positionLabel(player.position),
    ca: player.ca,
    fromClubId: parentClub?.id ?? 'free',
    fromClubName: parentClub?.name ?? '租借',
    toClubId: userClub.id,
    toClubName: userClub.name,
    leagueId: userClub.leagueId,
    leagueName: state.leagues[userClub.leagueId]?.name ?? userClub.country,
    fee: terms.loanFee,
    kind: 'loan',
    storyHeadline: `租借官宣：${userClub.shortName} 租借引进 ${player.name}`
  });
  player.loanOriginalClubId = player.clubId;
  player.loanFromClubId = player.clubId;
  player.clubId = userClub.id;
  player.isYouth = false;
  player.squadTier = 'first';
  player.registeredLeague = true;
  player.registeredEurope = true;
  player.loanEndSeason = state.season;
  player.loanWagePct = terms.wagePct;
  player.loanBuyOptionFee = terms.buyOptionFee > 0 ? terms.buyOptionFee : undefined;
  player.squadStatus = terms.squadStatus;
  player.morale = clamp(player.morale + 8, 50, 100);

  if (terms.loanFee > 0) {
    userClub.financeHistory.unshift({
      id: uid('fin'),
      date: state.currentDate,
      season: state.season,
      category: 'loan',
      description: `租借引进 ${player.name}`,
      amount: -terms.loanFee
    });
  }

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `租借官宣：${player.name} 租借加盟 ${userClub.shortName}`,
    subtitle: `${windowLabel} · 赛季末到期${terms.buyOptionFee > 0 ? ` · 含 ${formatMoney(terms.buyOptionFee)} 选择买断` : ''}`,
    senderName: `${userClub.shortName} 转会部门`,
    senderRole: '体育总监',
    body: `${userClub.name} 与 ${parentClub?.name} 达成租借协议，${player.name} 将租借效力至本赛季末，我方承担 ${terms.wagePct}% 周薪。`,
    paragraphs: [
      `此笔纯练级/补强性质租借极大缓解了当季阵容轮换压力，若表现优异赛季末前可直接触发买断选项。`
    ],
    relatedPlayerIds: [player.id],
    relatedClubIds: parentClub ? [userClub.id, parentClub.id] : [userClub.id],
    category: 'loan',
    read: false
  });

  return { ok: true, message: `租借成功！${player.name} 已报到入队！` };
}

export function exerciseLoanBuyOption(
  state: GameState,
  playerId: string
): { ok: boolean; message: string } {
  const userClub = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player || player.clubId !== userClub.id || !player.loanBuyOptionFee || !player.loanFromClubId) {
    return { ok: false, message: '该球员没有可激活的租借买断条款。' };
  }
  const fee = player.loanBuyOptionFee;
  if (userClub.transferBudget < fee || userClub.balance < fee) {
    return { ok: false, message: `预算或余额不足，买断需要 ${formatMoney(fee)}。` };
  }

  const parentClub = state.clubs[player.loanFromClubId];
  if (parentClub) {
    parentClub.balance += fee;
    parentClub.transferBudget += Math.round(fee * 0.7);
  }
  userClub.balance -= fee;
  userClub.transferBudget -= fee;

  player.loanFromClubId = undefined;
  player.loanOriginalClubId = undefined;
  player.loanEndSeason = undefined;
  player.loanWagePct = undefined;
  player.loanBuyOptionFee = undefined;
  player.contractEndSeason = state.season + 3;

  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'transfer',
    description: `激活买断条款永久签下 ${player.name}`,
    amount: -fee
  });

  return { ok: true, message: `买断成功！${player.name} 正式永久加盟 ${userClub.shortName}！` };
}

export function acceptOutgoingLoanOffer(
  state: GameState,
  offerId: string,
  accept: boolean
): { ok: boolean; message: string } {
  const offer = state.transferOffers.find(
    (o) => o.id === offerId && o.kind === 'loan' && (o.status === 'pending' || o.status === 'countered')
  );
  if (!offer) return { ok: false, message: '租借报价已失效。' };

  const player = state.players[offer.playerId];
  const borrower = state.clubs[offer.fromClubId];
  const userClub = state.clubs[state.userClubId];

  if (!player || !borrower || player.clubId !== userClub.id) {
    offer.status = 'rejected';
    return { ok: false, message: '球员状态变更，报价失效。' };
  }

  if (!accept) {
    offer.status = 'rejected';
    return { ok: true, message: `已拒绝 ${borrower.name} 对 ${player.name} 的租借申请。` };
  }

  if (areArchRivals(state.clubs, userClub.id, borrower.id)) {
    offer.status = 'rejected';
    return { ok: false, message: `【死敌禁令】不可将球员直接外租至死敌 ${borrower.name}。` };
  }

  const windowLabel = getTransferWindowLabel(state.currentDate, state.season);
  offer.status = 'accepted';
  userClub.balance += offer.fee;
  borrower.balance -= offer.fee;

  userClub.tactics.lineup = userClub.tactics.lineup.map((id) => (id === player.id ? '' : id));
  userClub.tactics.bench = userClub.tactics.bench.filter((id) => id !== player.id);

  (userClub.transferLog ??= []).unshift({
    id: uid('tr'),
    season: state.season,
    windowLabel,
    kind: 'out',
    playerName: player.name,
    playerId: player.id,
    age: player.age,
    posLabel: positionLabel(player.position),
    nationality: player.nationality,
    otherClubName: `${borrower.shortName} (外租)`,
    feeText: offer.fee > 0 ? `租借 ${formatMoney(offer.fee)}` : '纯外租',
    feeAmount: offer.fee
  });

  player.loanFromClubId = userClub.id;
  player.loanOriginalClubId = userClub.id;
  player.clubId = borrower.id;
  player.isYouth = false;
  player.registeredLeague = false;
  player.registeredEurope = false;
  player.loanListed = false;
  player.loanEndSeason = state.season;
  player.loanWagePct = offer.wagePct ?? 80;
  player.loanBuyOptionFee = offer.buyOptionFee;

  state.globalTransfers ??= [];
  state.globalTransfers.unshift({
    id: uid('gtr'),
    date: state.currentDate,
    season: state.season,
    windowLabel,
    playerId: player.id,
    playerName: player.name,
    age: player.age,
    posLabel: positionLabel(player.position),
    ca: player.ca,
    fromClubId: userClub.id,
    fromClubName: userClub.name,
    toClubId: borrower.id,
    toClubName: borrower.name,
    leagueId: borrower.leagueId,
    leagueName: state.leagues[borrower.leagueId]?.name ?? borrower.country,
    fee: offer.fee,
    kind: 'loan',
    storyHeadline: `外租锻炼：${userClub.shortName} 将 ${player.name} 外租至 ${borrower.shortName}`
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `外租锻炼：${player.name} 租借前往 ${borrower.shortName}`,
    senderName: `${userClub.shortName} 青训与租借主管`,
    senderRole: '租借事务官',
    body: `${player.name} 已正式外租至 ${borrower.name} 效力至赛季末，对方承担 ${player.loanWagePct}% 薪水，助力球员获取稳定一线队实战经验。`,
    relatedPlayerIds: [player.id],
    relatedClubIds: [userClub.id, borrower.id],
    category: 'loan',
    read: false
  });

  return { ok: true, message: `已批准将 ${player.name} 外租至 ${borrower.name} 锻炼！` };
}

export function getActivePendingDealForPlayer(
  state: GameState,
  playerId: string
): PendingTransferDeal | undefined {
  return (state.pendingTransfers ?? []).find(
    (d) =>
      d.playerId === playerId &&
      d.stage !== 'completed' &&
      d.stage !== 'collapsed'
  );
}

/**
 * Initiates or revises a multi-day staged club transfer proposal (Req #4: realistic multi-day pacing).
 * During active Deadline Day hourly flow, resolves in 1 hour via club hotline!
 */
export function submitPendingClubBid(
  state: GameState,
  playerId: string,
  terms: TransferBidTerms,
  dealId?: string
): { ok: boolean; deal?: PendingTransferDeal; message: string } {
  const player = state.players[playerId];
  const userClub = state.clubs[state.userClubId];
  if (!player) return { ok: false, message: '未找到目标球员。' };
  if (!isTransferWindowOpen(state.currentDate)) {
    return { ok: false, message: '当前转会窗口已关闭，暂无法提交正式转会报价！请等待夏窗或冬窗开启。' };
  }
  const willing = checkPlayerWillingness(state, player);
  if (!willing.willing) {
    return { ok: false, message: willing.reason! };
  }

  const cd = getTransferCooldownRemaining(state, playerId);
  if (cd > 0) {
    return {
      ok: false,
      message: `${player.name} 仍处于转会谈判破裂冷却期内（尚余 ${cd} 天）。`
    };
  }
  if (player.clubId && hasPlayerMovedThisWindow(state, playerId)) {
    return {
      ok: false,
      message: `${player.name} 本转会窗已完成过转会/租借，同一窗口内无法再次求购！`
    };
  }

  const totalCost = terms.baseFee + (terms.installmentsFee ?? 0);
  if (totalCost > userClub.transferBudget) {
    return {
      ok: false,
      message: `首付 + 分期合计 ${formatMoney(totalCost)} 超出当前可用转会预算（${formatMoney(userClub.transferBudget)}）。`
    };
  }
  if (userClub.balance - terms.baseFee < getClubOverdraftLimit(userClub)) {
    return {
      ok: false,
      message: `俱乐部现金流已触及财政公平（PSR/FFP）红线，暂无法批复 ${formatMoney(terms.baseFee)} 首付。`
    };
  }

  state.pendingTransfers ??= [];
  const existing = dealId
    ? state.pendingTransfers.find((d) => d.id === dealId)
    : getActivePendingDealForPlayer(state, playerId);

  const isDeadlineFast = Boolean(state.deadlineDay?.participating && !state.deadlineDay.completed);
  const respondOnDate = isDeadlineFast
    ? state.currentDate
    : addDays(state.currentDate, terms.round > 1 ? 1 : randInt(1, 2));
  const fastHour = isDeadlineFast
    ? Math.min(23, (state.deadlineDay?.currentHour ?? 9) + 1)
    : undefined;
  const sellingClub = player.clubId ? state.clubs[player.clubId] : null;
  const logLine = isDeadlineFast
    ? `[${state.deadlineDay?.currentHour ?? 9}:00 截止日热线] 向 ${sellingClub?.shortName ?? '对方'} 发出报价：首付 ${formatMoney(terms.baseFee)} + 分期 ${formatMoney(terms.installmentsFee ?? 0)}，预计 1 小时内获回复。`
    : `[${state.currentDate}] 已正式致函 ${sellingClub?.shortName ?? '对方'} 求购 ${player.name}（首付 ${formatMoney(terms.baseFee)} + 分期 ${formatMoney(terms.installmentsFee ?? 0)}），预计 ${respondOnDate} 答复。`;

  if (existing && existing.stage !== 'completed' && existing.stage !== 'collapsed') {
    existing.mode = 'transfer';
    existing.bid = {
      baseFee: terms.baseFee,
      installmentsFee: terms.installmentsFee,
      addOnFee: terms.addOnFee,
      sellOnPct: terms.sellOnPct,
      round: terms.round
    };
    existing.stage = 'club_review';
    existing.submittedDate = state.currentDate;
    existing.respondOnDate = respondOnDate;
    existing.deadlineFastTrackHour = fastHour;
    existing.lastMessage = logLine;
    existing.history.unshift(logLine);
    return { ok: true, deal: existing, message: logLine };
  }

  const deal: PendingTransferDeal = {
    id: uid('deal'),
    mode: 'transfer',
    playerId,
    fromClubId: player.clubId,
    toClubId: userClub.id,
    bid: {
      baseFee: terms.baseFee,
      installmentsFee: terms.installmentsFee,
      addOnFee: terms.addOnFee,
      sellOnPct: terms.sellOnPct,
      round: terms.round
    },
    stage: 'club_review',
    submittedDate: state.currentDate,
    respondOnDate,
    deadlineFastTrackHour: fastHour,
    lastMessage: logLine,
    history: [logLine]
  };
  state.pendingTransfers.unshift(deal);
  return { ok: true, deal, message: logLine };
}

/**
 * Initiates a multi-day staged loan bid (resolves on respondOnDate or 1h on Deadline Day).
 */
export function submitPendingLoanBid(
  state: GameState,
  playerId: string,
  loanTerms: {
    loanFee: number;
    wagePct: number;
    buyOptionFee: number;
    squadStatus: SquadStatus;
  }
): { ok: boolean; deal?: PendingTransferDeal; message: string } {
  const player = state.players[playerId];
  const userClub = state.clubs[state.userClubId];
  if (!player) return { ok: false, message: '未找到目标球员。' };
  if (!isTransferWindowOpen(state.currentDate)) {
    return { ok: false, message: '当前转会窗口已关闭，暂无法提交租借报价！' };
  }
  const willing = checkPlayerWillingness(state, player);
  if (!willing.willing) {
    return { ok: false, message: willing.reason! };
  }

  const cd = getTransferCooldownRemaining(state, playerId);
  if (cd > 0) {
    return { ok: false, message: `转会冷却期中（尚余 ${cd} 天）。` };
  }
  if (hasPlayerMovedThisWindow(state, playerId)) {
    return { ok: false, message: `${player.name} 本转会窗已完成过转会/租借，同一窗口内无法再次租借！` };
  }
  if (loanTerms.loanFee > userClub.transferBudget && loanTerms.loanFee > userClub.balance) {
    return { ok: false, message: `可用转会预算（${formatMoney(userClub.transferBudget)}）不足以支付租借费。` };
  }

  state.pendingTransfers ??= [];
  const existing = getActivePendingDealForPlayer(state, playerId);
  if (existing) {
    return { ok: false, message: `已存在针对 ${player.name} 的待处理谈判流程。` };
  }

  const isDeadlineFast = Boolean(state.deadlineDay?.participating && !state.deadlineDay.completed);
  const respondOnDate = isDeadlineFast ? state.currentDate : addDays(state.currentDate, 1);
  const fastHour = isDeadlineFast
    ? Math.min(23, (state.deadlineDay?.currentHour ?? 9) + 1)
    : undefined;
  const sellingClub = player.clubId ? state.clubs[player.clubId] : null;
  const logLine = isDeadlineFast
    ? `[${state.deadlineDay?.currentHour ?? 9}:00 截止日热线] 向 ${sellingClub?.shortName ?? '对方'} 提交租借 ${player.name} 协议（承担 ${loanTerms.wagePct}% 周薪），1 小时内等待回音。`
    : `[${state.currentDate}] 已递交租借 ${player.name} 方案（租借费 ${formatMoney(loanTerms.loanFee)} · ${loanTerms.wagePct}% 周薪），等待 ${respondOnDate} 答复。`;

  const deal: PendingTransferDeal = {
    id: uid('deal'),
    mode: 'loan',
    playerId,
    fromClubId: player.clubId,
    toClubId: userClub.id,
    bid: {
      baseFee: loanTerms.loanFee,
      addOnFee: 0,
      sellOnPct: 0,
      wagePct: loanTerms.wagePct,
      includeBuyOption: loanTerms.buyOptionFee > 0,
      buyOptionFee: loanTerms.buyOptionFee,
      round: 1
    },
    contract: {
      weeklyWage: Math.round((player.wage * loanTerms.wagePct) / 100),
      years: 1,
      signingBonus: 0,
      squadStatus: loanTerms.squadStatus,
      round: 1
    },
    stage: 'club_review',
    submittedDate: state.currentDate,
    respondOnDate,
    deadlineFastTrackHour: fastHour,
    lastMessage: logLine,
    history: [logLine]
  };
  state.pendingTransfers.unshift(deal);
  return { ok: true, deal, message: logLine };
}

/**
 * Submits personal contract terms for an approved deal; requires 1 day (or 1h on Deadline Day) before medical/signing!
 */
export function submitPendingContractOffer(
  state: GameState,
  dealId: string,
  terms: ContractTerms
): { ok: boolean; deal?: PendingTransferDeal; message: string } {
  const deal = (state.pendingTransfers ?? []).find((d) => d.id === dealId);
  if (!deal) return { ok: false, message: '未找到该转会进行流程。' };
  const player = state.players[deal.playerId];
  if (!player) return { ok: false, message: '目标球员不存在。' };

  const isDeadlineFast = Boolean(state.deadlineDay?.participating && !state.deadlineDay.completed);
  const respondOnDate = isDeadlineFast ? state.currentDate : addDays(state.currentDate, 1);
  const fastHour = isDeadlineFast
    ? Math.min(23, (state.deadlineDay?.currentHour ?? 9) + 1)
    : undefined;

  const logLine = isDeadlineFast
    ? `[${state.deadlineDay?.currentHour ?? 9}:00 截止日合同] 已向 ${player.name} 经纪人报出周薪 ${formatWage(terms.weeklyWage)} / ${terms.years} 年合同，预计 1 小时内批复。`
    : `[${state.currentDate}] 已向 ${player.name} 经纪人送达个人合同（周薪 ${formatWage(terms.weeklyWage)} · ${terms.years}年 · 签字费 ${formatMoney(terms.signingBonus)}），等待明日答复。`;

  deal.contract = { ...terms };
  deal.stage = 'agent_review';
  deal.submittedDate = state.currentDate;
  deal.respondOnDate = respondOnDate;
  deal.deadlineFastTrackHour = fastHour;
  deal.lastMessage = logLine;
  deal.history.unshift(logLine);
  return { ok: true, deal, message: logLine };
}

export function cancelPendingTransferDeal(
  state: GameState,
  dealId: string
): { ok: boolean; message: string } {
  const deal = (state.pendingTransfers ?? []).find((d) => d.id === dealId);
  if (!deal) return { ok: false, message: '未找到流程。' };
  deal.stage = 'collapsed';
  const p = state.players[deal.playerId];
  deal.lastMessage = `我方主动撤回了关于 ${p?.name ?? '球员'} 的转会接触。`;
  deal.history.unshift(`[${state.currentDate}] ${deal.lastMessage}`);
  return { ok: true, message: deal.lastMessage };
}

/**
 * Advances due staged transfer deals by one stage per day (or per hour during Deadline Day).
 */
export function processPendingTransferDeals(
  state: GameState,
  fastTrackHour?: number
): void {
  const deals = state.pendingTransfers ?? [];
  if (deals.length === 0) return;

  for (const deal of deals) {
    if (deal.stage === 'completed' || deal.stage === 'collapsed') continue;

    const isDue =
      fastTrackHour !== undefined
        ? (deal.deadlineFastTrackHour !== undefined && deal.deadlineFastTrackHour <= fastTrackHour) ||
          deal.respondOnDate < state.currentDate
        : deal.respondOnDate <= state.currentDate;
    if (!isDue) continue;

    const player = state.players[deal.playerId];
    const sellingClub = deal.fromClubId ? state.clubs[deal.fromClubId] : null;
    const userClub = state.clubs[state.userClubId];
    if (!player) {
      deal.stage = 'collapsed';
      deal.lastMessage = '目标球员状态已变更，转会取消。';
      continue;
    }

    if (deal.stage === 'club_review') {
      if (deal.mode === 'loan') {
        const res = evaluateAndCompleteLoan(state, player.id, {
          loanFee: deal.bid.baseFee,
          wagePct: deal.bid.wagePct ?? 80,
          buyOptionFee: deal.bid.buyOptionFee ?? 0,
          squadStatus: deal.contract?.squadStatus ?? '重要轮换'
        });
        if (res.ok) {
          deal.stage = 'completed';
          deal.lastMessage = res.message;
          deal.history.unshift(`[${state.currentDate}] ${res.message}`);
        } else {
          deal.stage = 'collapsed';
          stampFailedTransferCooldown(state, player.id);
          deal.lastMessage = res.message;
          deal.history.unshift(`[${state.currentDate}] ${res.message}`);
          state.news.unshift({
            id: uid('news'),
            date: state.currentDate,
            season: state.season,
            title: `租借谈判被拒：${player.name}`,
            senderName: `${userClub.shortName} 转会主管`,
            senderRole: '转会进度报告',
            body: res.message,
            relatedPlayerIds: [player.id],
            relatedClubIds: sellingClub ? [userClub.id, sellingClub.id] : [userClub.id],
            category: 'loan',
            read: false
          });
        }
        continue;
      }

      const evalRes = evaluateTransferProposal(state, player.id, deal.bid);
      if (evalRes.outcome === 'accepted') {
        deal.stage = 'agent_negotiation';
        deal.lastMessage = evalRes.message;
        deal.history.unshift(`[${state.currentDate}] ${evalRes.message}`);
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `转会报价获批：请谈判 ${player.name} 个人合同`,
          subtitle: `俱乐部层已达成协议 · 转会下一步`,
          senderName: `${userClub.shortName} 转会总监`,
          senderRole: '转会室通告',
          body: `${evalRes.message} 请前往「转会/租借」进入 ${player.name} 谈判室，提交周薪、签字费与合同年限。`,
          relatedPlayerIds: [player.id],
          relatedClubIds: sellingClub ? [userClub.id, sellingClub.id] : [userClub.id],
          category: 'contract',
          importance: 'breaking',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'offers',
          actionLabel: '推进个人合同谈判'
        });
      } else if (evalRes.outcome === 'counter') {
        deal.stage = 'club_counter';
        deal.bid.baseFee = evalRes.counterBaseFee ?? deal.bid.baseFee;
        deal.bid.installmentsFee = evalRes.counterInstallmentsFee ?? deal.bid.installmentsFee;
        deal.bid.addOnFee = evalRes.counterAddOnFee ?? deal.bid.addOnFee;
        deal.bid.sellOnPct = evalRes.counterSellOnPct ?? deal.bid.sellOnPct;
        deal.bid.round += 1;
        deal.lastMessage = evalRes.message;
        deal.history.unshift(`[${state.currentDate}] ${evalRes.message}`);
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `对方俱乐部反报价：${sellingClub?.shortName ?? ''} 回函求购 ${player.name}`,
          subtitle: `第 ${deal.bid.round}/4 轮磋商`,
          senderName: `${sellingClub?.shortName ?? '转会部门'}`,
          senderRole: '俱乐部传真',
          body: evalRes.message,
          relatedPlayerIds: [player.id],
          relatedClubIds: sellingClub ? [userClub.id, sellingClub.id] : [userClub.id],
          category: 'transfer',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'offers',
          actionLabel: '前往谈判桌还价'
        });
      } else {
        deal.stage = 'collapsed';
        if (evalRes.cooldownBlocked !== true) {
          stampFailedTransferCooldown(state, player.id);
        }
        deal.lastMessage = evalRes.message;
        deal.history.unshift(`[${state.currentDate}] ${evalRes.message}`);
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `求购受挫：${player.name} 俱乐部谈判破裂`,
          senderName: `${userClub.shortName} 转会总监`,
          senderRole: '转会进度报告',
          body: evalRes.message,
          relatedPlayerIds: [player.id],
          relatedClubIds: sellingClub ? [userClub.id, sellingClub.id] : [userClub.id],
          category: 'transfer',
          read: false
        });
      }
      continue;
    }

    if (deal.stage === 'agent_review' && deal.contract) {
      const cRes = evaluateContractProposal(state, player.id, deal.contract);
      if (cRes.outcome === 'accepted') {
        const isFinalHour = fastTrackHour !== undefined && fastTrackHour >= 23;
        if (isFinalHour) {
          const signRes = completeTransferSigning(state, player.id, deal.bid, deal.contract);
          deal.stage = signRes.ok ? 'completed' : 'collapsed';
          deal.lastMessage = signRes.message;
          deal.history.unshift(`[23:00 压哨官宣] ${signRes.message}`);
        } else {
          deal.stage = 'medical';
          deal.respondOnDate = fastTrackHour !== undefined ? state.currentDate : addDays(state.currentDate, 1);
          deal.deadlineFastTrackHour = fastTrackHour !== undefined ? Math.min(23, fastTrackHour + 1) : undefined;
          deal.lastMessage = `个人条款已签字，已安排 ${player.name} 进行加盟前例行体检与注册手续！`;
          deal.history.unshift(`[${state.currentDate}] ${deal.lastMessage}`);
          state.news.unshift({
            id: uid('news'),
            date: state.currentDate,
            season: state.season,
            title: `体检倒计时：${player.name} 个人条款达成一致！`,
            subtitle: `预计${fastTrackHour !== undefined ? '下一小时压哨官宣' : '明日正式完成体检官宣'}`,
            senderName: `${userClub.shortName} 医疗与法务团队`,
            senderRole: '加盟动态',
            body: `${player.name} 及其经纪人已正式签字确认个人合同（周薪 ${formatWage(deal.contract.weeklyWage)} · ${deal.contract.years}年），目前仅剩最终体检与劳工证注册流程。`,
            relatedPlayerIds: [player.id],
            relatedClubIds: [userClub.id],
            category: 'contract',
            read: false
          });
        }
      } else if (cRes.outcome === 'counter') {
        deal.stage = 'agent_counter';
        deal.contract.weeklyWage = cRes.counterWage ?? deal.contract.weeklyWage;
        deal.contract.signingBonus = cRes.counterBonus ?? deal.contract.signingBonus;
        deal.contract.round += 1;
        deal.lastMessage = cRes.message;
        deal.history.unshift(`[${state.currentDate}] ${cRes.message}`);
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `合同还价：${player.name} 经纪人调整薪资诉求`,
          senderName: `经纪人代表`,
          senderRole: '合同协商',
          body: cRes.message,
          relatedPlayerIds: [player.id],
          relatedClubIds: [userClub.id],
          category: 'contract',
          read: false,
          actionTab: 'transfers',
          actionSubTab: 'offers',
          actionLabel: '修改合同报价'
        });
      } else {
        deal.stage = 'collapsed';
        stampFailedTransferCooldown(state, player.id);
        deal.lastMessage = cRes.message;
        deal.history.unshift(`[${state.currentDate}] ${cRes.message}`);
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: `个人条款谈崩：${player.name} 拒绝对方合同`,
          senderName: `${userClub.shortName} 转会部门`,
          senderRole: '合同协商',
          body: cRes.message,
          relatedPlayerIds: [player.id],
          relatedClubIds: [userClub.id],
          category: 'contract',
          read: false
        });
      }
      continue;
    }

    if (deal.stage === 'medical' && deal.contract) {
      const signRes = completeTransferSigning(state, player.id, deal.bid, deal.contract);
      if (!signRes.ok && signRes.message.includes('周薪')) {
        // Don't collapse or blacklist on wage-cap snag; let manager adjust contract or wage budget
        deal.stage = 'agent_counter';
        deal.lastMessage = `${signRes.message}（交易未破裂，请调整工资预算或下调周薪后重新提交）`;
        deal.history.unshift(`[${state.currentDate}] ${deal.lastMessage}`);
      } else {
        deal.stage = signRes.ok ? 'completed' : 'collapsed';
        deal.lastMessage = signRes.message;
        deal.history.unshift(`[${state.currentDate}] ${signRes.message}`);
      }
    }
  }
}

export function resolvePendingLoanDecision(
  state: GameState,
  loanDealId: string,
  exerciseBuyout: boolean
): { ok: boolean; message: string } {
  state.pendingLoanDecisions ??= [];
  const idx = state.pendingLoanDecisions.findIndex((d) => d.loanDealId === loanDealId);
  if (idx === -1) return { ok: false, message: '未找到该到期租借买断决策记录。' };
  const dec = state.pendingLoanDecisions[idx];
  const player = state.players[dec.playerId];
  const userClub = state.clubs[state.userClubId];

  if (!player) {
    state.pendingLoanDecisions.splice(idx, 1);
    return { ok: false, message: '球员档案不存在。' };
  }

  if (exerciseBuyout) {
    if (userClub.transferBudget < dec.buyOptionFee) {
      return { ok: false, message: `可用转会预算不足（${formatMoney(userClub.transferBudget)}），买断需 ${formatMoney(dec.buyOptionFee)}。` };
    }
    const origClub = state.clubs[dec.fromClubId];
    userClub.balance -= dec.buyOptionFee;
    userClub.transferBudget -= dec.buyOptionFee;
    if (origClub) {
      origClub.balance += dec.buyOptionFee;
      const origShare = clamp((origClub.budgetPools?.transferSharePct ?? 75) / 100, 0.4, 0.9);
      origClub.transferBudget += Math.round(dec.buyOptionFee * origShare);
    }
    player.clubId = userClub.id;
    player.isYouth = false;
    player.squadTier = 'first';
    player.loanFromClubId = undefined;
    player.loanOriginalClubId = undefined;
    player.loanEndSeason = undefined;
    player.loanBuyOptionFee = undefined;
    player.loanWagePct = undefined;
    player.contractEndSeason = Math.max(player.contractEndSeason, state.season + 3);
    userClub.financeHistory.unshift({
      id: uid('fin'),
      date: state.currentDate,
      season: state.season,
      category: 'transfer',
      description: `激活买断条款永久签下 ${player.name}`,
      amount: -dec.buyOptionFee
    });
    state.pendingLoanDecisions.splice(idx, 1);
    return { ok: true, message: `已正式激活买断条款，以 ${formatMoney(dec.buyOptionFee)} 签下 ${player.name}！` };
  }

  // Return to parent club
  const parentClub = state.clubs[dec.fromClubId];
  if (parentClub) {
    player.clubId = parentClub.id;
  }
  userClub.tactics.lineup = userClub.tactics.lineup.map((id) => (id === player.id ? '' : id));
  userClub.tactics.bench = userClub.tactics.bench.filter((id) => id !== player.id);
  player.loanFromClubId = undefined;
  player.loanOriginalClubId = undefined;
  player.loanEndSeason = undefined;
  player.loanBuyOptionFee = undefined;
  player.loanWagePct = undefined;
  state.pendingLoanDecisions.splice(idx, 1);
  return { ok: true, message: `${player.name} 租借期满归队 ${parentClub?.name ?? '原东家'}。` };
}
