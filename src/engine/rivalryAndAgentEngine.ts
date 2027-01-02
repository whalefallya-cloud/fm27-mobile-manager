import { pushTemplatedNews } from './worldMemory';
import type { AgentPitchOffer, Club, GameState, Player } from '../types/game';
import { displayClubName, displayPlayerName, t } from '../i18n';
import { clamp, formatMoney, positionLabel, randInt, uid } from './utils';
import { displaySquadStatus } from '../i18n/gameLabels';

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
 * Depth layer for recruitment news (DoF proposal / scout track / agent
 * pitch / signing announcement): why this player, for this squad, now.
 * Every sentence is gated on a real fact — position depth, injuries or
 * expiring contracts at that position, the player's own playing-time
 * and contract situation, and the fee's share of the budget. When the
 * data does not support a layer, the layer is simply absent; nothing
 * is padded with generic "would strengthen the squad" filler.
 * Returns 0-4 sentences in the active language.
 */
export function recruitmentContextLines(
  state: GameState,
  player: Player,
  fee?: number
): string[] {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return [];
  const lines: string[] = [];
  const posZh = positionLabel(player.position);
  const posEn =
    player.position === 'GK'
      ? 'goalkeeper'
      : player.position === 'DEF'
        ? 'defender'
        : player.position === 'MID'
          ? 'midfielder'
          : 'forward';

  // --- Squad need: depth / injuries / expiring contracts at his position.
  const peers = Object.values(state.players).filter(
    (x) => x.clubId === userClub.id && x.id !== player.id && !x.isYouth && x.position === player.position
  );
  const injuredPeers = peers.filter((x) => x.injuryDays > 0);
  const expiringPeers = peers
    .filter((x) => x.contractEndSeason <= state.season + 1)
    .sort((a, b) => b.ca - a.ca);
  const thinAt = player.position === 'GK' ? 1 : 2;
  if (peers.length === 0) {
    lines.push(
      t(
        `我队一线队目前没有正牌${posZh}可用，这个位置是实打实的空缺，不是锦上添花。`,
        `We currently have no senior ${posEn} available at all — this would fill a genuine vacancy, not add luxury depth.`
      )
    );
  } else if (injuredPeers.length > 0 && peers.length - injuredPeers.length <= thinAt) {
    const namesZh = injuredPeers.slice(0, 2).map((x) => x.name).join('、');
    const namesEn = injuredPeers.slice(0, 2).map((x) => displayPlayerName(x)).join(', ');
    lines.push(
      t(
        `我队该位置本有 ${peers.length} 人，但 ${namesZh} 正在养伤，能打的只剩 ${peers.length - injuredPeers.length} 人，深度已经被伤病拉薄。`,
        `We have ${peers.length} senior ${posEn}s, but ${namesEn} ${injuredPeers.length > 1 ? 'are' : 'is'} injured, leaving only ${peers.length - injuredPeers.length} fit — injuries have already thinned this position.`
      )
    );
  } else if (peers.length <= thinAt) {
    lines.push(
      t(
        `我队一线队该位置只有 ${peers.length} 名${posZh}，再伤一个就要改阵型凑人，补强是刚需。`,
        `We carry only ${peers.length} senior ${posEn}(s); one more injury there forces a reshuffle, so cover is a need, not a want.`
      )
    );
  } else if (expiringPeers.length > 0) {
    const exp = expiringPeers[0];
    lines.push(
      t(
        `该位置的 ${exp.name} 合同 ${exp.contractEndSeason} 年到期，若不提前布局，明夏这里就会出现空缺。`,
        `${displayPlayerName(exp)}, our current option there, is out of contract in ${exp.contractEndSeason}; without early planning this becomes a vacancy next summer.`
      )
    );
  } else {
    const best = [...peers].sort((a, b) => b.ca - a.ca)[0];
    if (best && player.ca >= best.ca + 6) {
      lines.push(
        t(
          `该位置并非无人可用（${best.name} 坐镇），引进他是冲着上限去的：他明显高出队内现有选择一档。`,
          `This is not about cover — ${displayPlayerName(best)} already holds the spot. He would be a ceiling-raising signing, a clear tier above what we have.`
        )
      );
    } else if (best && player.ca <= best.ca - 8) {
      lines.push(
        t(
          `坦白说，该位置已有 ${best.name}，他现阶段更像轮换与储备，而不是立刻改写首发的引援。`,
          `Honestly, ${displayPlayerName(best)} already owns this spot; for now he profiles as rotation and cover rather than an instant starter.`
        )
      );
    }
  }

  // --- The player's own situation: minutes, status, contract leverage.
  const seller = player.clubId ? state.clubs[player.clubId] : null;
  const sellerPlayed = seller
    ? state.standings[seller.leagueId]?.[seller.id]?.played ?? 0
    : 0;
  const apps = player.seasonStats.appearances;
  const yearsLeft = player.contractEndSeason - state.season;
  if (player.transferListed) {
    lines.push(
      t(
        `${seller ? `${seller.shortName} ` : ''}已把他放进可出售名单，卖方态度明确，谈判主动权在买方一侧。`,
        `${seller ? `${displayClubName(seller, true)} have` : 'His club have'} transfer-listed him, so the leverage in any negotiation sits with the buyer.`
      )
    );
  } else if (seller && sellerPlayed >= 8 && apps <= Math.max(2, sellerPlayed * 0.35) && player.injuryDays === 0) {
    lines.push(
      t(
        `他在${seller.shortName}的处境并不好：球队已踢 ${sellerPlayed} 轮联赛，他各项赛事只出场 ${apps} 次，定位只是「${player.squadStatus}」——寻求出场机会是他愿意谈的真实动机。`,
        `His situation at ${displayClubName(seller, true)} is uncomfortable: only ${apps} appearances in all competitions while the team has played ${sellerPlayed} league games, with a "${displaySquadStatus(player.squadStatus, 'en')}" role — minutes are his real motive to talk.`
      )
    );
  } else if (seller && sellerPlayed >= 8 && apps >= sellerPlayed * 0.8) {
    lines.push(
      t(
        `他是${seller.shortName}的常规主力（本赛季各项赛事出场 ${apps} 次，球队已踢 ${sellerPlayed} 轮联赛），挖人等于动对方的首发框架，要价不会便宜。`,
        `He is a regular starter at ${displayClubName(seller, true)} (${apps} appearances in all competitions while the team has played ${sellerPlayed} league rounds); prising out a starter will not come cheap.`
      )
    );
  }
  if (seller && yearsLeft <= 0) {
    lines.push(
      t(
        `他的合同本季到期，${seller.shortName}再不出售就可能人财两空，这是压价的窗口。`,
        `His contract expires this season; ${displayClubName(seller, true)} risk losing him for nothing, which opens a window to negotiate hard.`
      )
    );
  } else if (seller && yearsLeft === 1 && !player.transferListed) {
    lines.push(
      t(
        `合同只剩一年，${seller.shortName}的议价底气有限，但拖到明夏他就能自由身离队，时间对买方有利。`,
        `With one year left on his deal, ${displayClubName(seller, true)} have limited leverage — wait until next summer and he could leave for free.`
      )
    );
  }
  if (player.unhappiness && !player.transferListed) {
    lines.push(
      t(
        `他近期已对现状表达不满，更衣室里的去意会削弱母队的留人立场。`,
        `He has already voiced unhappiness with his situation, which weakens his club's hand in keeping him.`
      )
    );
  }

  // --- Budget risk: what share of the war chest this one deal eats.
  if (fee !== undefined && fee > 0 && userClub.transferBudget > 0) {
    const pct = Math.round((fee / userClub.transferBudget) * 100);
    if (pct > 100) {
      lines.push(
        t(
          `代价不低：约 ${formatMoney(fee)} 已超出我队现有转会预算（${formatMoney(userClub.transferBudget)}），不先出售回血或改分期结构，这笔交易做不下来。`,
          `The cost is the catch: ~${formatMoney(fee)} exceeds our current transfer budget (${formatMoney(userClub.transferBudget)}); without sales or installments, this deal cannot happen.`
        )
      );
    } else if (pct >= 65) {
      lines.push(
        t(
          `风险在于占用：约 ${formatMoney(fee)} 相当于我队转会预算的 ${pct}%，一笔吃掉大半个窗口，后续再补其他位置就只能靠出售或租借。`,
          `The risk is concentration: ~${formatMoney(fee)} is ${pct}% of our transfer budget — one deal would swallow most of the window and leave other positions dependent on sales or loans.`
        )
      );
    } else if (pct >= 35) {
      lines.push(
        t(
          `约 ${formatMoney(fee)} 占我队转会预算的 ${pct}%，签下他之后，窗口里最多再容得下一笔同量级的补强。`,
          `At ~${formatMoney(fee)} he would take ${pct}% of our transfer budget, leaving room for at most one more signing of similar size this window.`
        )
      )
    } else if (pct <= 20) {
      lines.push(
        t(
          `财务上压力不大：约 ${formatMoney(fee)} 只占我队转会预算的 ${pct}%，不会堵死其他位置的补强。`,
          `Financially it is low-risk: ~${formatMoney(fee)} is only ${pct}% of our transfer budget and would not block business elsewhere.`
        )
      );
    }
  }
  return lines.slice(0, 4);
}

/**
 * Depth layer for a departure (sale / loan out): what his exit does to
 * the squad he leaves — remaining cover at his position, his role and
 * output this season, and the contract clock that framed the decision.
 * Same rule as above: no supporting fact, no sentence.
 */
export function departureContextLines(state: GameState, player: Player): string[] {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return [];
  const lines: string[] = [];
  const peers = Object.values(state.players).filter(
    (x) => x.clubId === userClub.id && x.id !== player.id && !x.isYouth && x.position === player.position
  );
  const fitPeers = peers.filter((x) => x.injuryDays === 0);
  const posZh = positionLabel(player.position);
  if (fitPeers.length === 0) {
    lines.push(
      t(
        `他走之后，我队一线队暂时没有能打${posZh}的健康球员，这个位置必须在窗口内补上，否则只能改阵型。`,
        `His exit leaves us with no fit senior option at his position; it must be addressed this window or the shape has to change.`
      )
    );
  } else if (fitPeers.length === 1) {
    lines.push(
      t(
        `他走之后，该位置只剩 ${fitPeers[0].name} 一名健康的一线队球员，深度经不起再一次伤病。`,
        `After his exit only ${displayPlayerName(fitPeers[0])} remains as a fit senior option there — depth that cannot absorb another injury.`
      )
    );
  }
  const apps = player.seasonStats.appearances;
  if (apps >= 10) {
    lines.push(
      t(
        `这不是清理边缘人：他本赛季已出场 ${apps} 次（${player.seasonStats.goals} 球 ${player.seasonStats.assists} 助攻），定位是「${player.squadStatus}」，他的出场时间需要有人接住。`,
        `This is no fringe departure: ${apps} appearances this season (${player.seasonStats.goals} goals, ${player.seasonStats.assists} assists) as a ${displaySquadStatus(player.squadStatus, 'en')} — someone has to absorb those minutes.`
      )
    );
  } else if (apps <= 3 && player.age <= 23) {
    lines.push(
      t(
        `他在我队本季只出场 ${apps} 次，这个年龄段最缺的正是稳定比赛时间。`,
        `He has played only ${apps} time(s) for us this season; at his age, regular minutes are exactly what he is missing.`
      )
    );
  }
  const yearsLeft = player.contractEndSeason - state.season;
  if (yearsLeft <= 1) {
    lines.push(
      t(
        `他的合同 ${player.contractEndSeason} 年到期，现在出手至少换回了转会费，而不是明夏免费放人。`,
        `His contract ran to ${player.contractEndSeason}; selling now at least banks a fee instead of losing him for free.`
      )
    );
  }
  return lines.slice(0, 3);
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
  if (state.agentPitches.length >= 3) return;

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
  const sellerPlayed = seller ? state.standings[seller.leagueId]?.[seller.id]?.played ?? 0 : 0;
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
      : pick.unhappiness
        ? t(
            '球员已对现状表达不满，经纪人提前为他探路',
            'The player has voiced unhappiness with his situation and his agent is sounding out options early'
          )
        : sellerPlayed >= 8 && pick.seasonStats.appearances <= Math.max(2, sellerPlayed * 0.35)
          ? t(
              `他在${sellerZh}出场机会有限（球队 ${sellerPlayed} 轮联赛只踢了 ${pick.seasonStats.appearances} 场），经纪人想为他找一个能踢上球的地方`,
              `Minutes have been scarce at ${sellerEn} (${pick.seasonStats.appearances} appearances in ${sellerPlayed} league rounds); his agent wants a club where he actually plays`
            )
          : t(
              '经纪人主动试探市场，看看有没有俱乐部愿意为他出价',
              'His agent is testing the market to see whether a club will bid'
            );

  const expiresDate = (() => {
    const d = new Date(`${state.currentDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 21);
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

  // Consolidate agent outreach into ONE weekly digest (never spam 3-4 separate pitch cards in a week!)
  const sevenDaysAgoMs = Date.parse(`${state.currentDate}T00:00:00Z`) - 7 * 86_400_000;
  const hasRecentAgentDigest = state.news.some(
    (n) =>
      n.dedupKey === 'agent-pitch-digest' &&
      Date.parse(`${n.date}T00:00:00Z`) >= sevenDaysAgoMs
  );
  if (hasRecentAgentDigest) return;

  const activePitches = state.agentPitches.slice(0, 4);
  const summaryLines = activePitches.map((ap) => {
    const pl = state.players[ap.playerId];
    if (!pl) return '';
    const cl = pl.clubId ? state.clubs[pl.clubId] : null;
    const lo = Math.round((ap.askingFee * 0.9) / 50_000) * 50_000;
    const hi = Math.round((ap.askingFee * 1.1) / 50_000) * 50_000;
    return t(
      `• ${pl.name}（${cl?.shortName ?? '自由身'} · ${pl.age}岁${positionLabel(pl.position)} · 估价区间 ${formatMoney(lo)}–${formatMoney(hi)} · 中介 ${ap.agentName}，抽成 ${ap.commissionPct}% · ${ap.expiresOnDate} 截止）`,
      `• ${displayPlayerName(pl)} (${cl ? displayClubName(cl, true) : 'Free'} · ${pl.age}yo ${positionLabel(pl.position)} · guide ${formatMoney(lo)}–${formatMoney(hi)} · ${ap.agentName}, ${ap.commissionPct}% fee · expires ${ap.expiresOnDate})`
    );
  }).filter(Boolean);

  pushTemplatedNews(state, {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title:
      activePitches.length > 1
        ? t(
            `💼 经纪人推荐汇总：近期 ${activePitches.length} 名球员待评估`,
            `💼 Agent Pitches Digest: ${activePitches.length} Players Offered`
          )
        : t(
            `💼 经纪人推销：${pick.name}（约 ${formatMoney(Math.round((askingFee * 0.9) / 50_000) * 50_000)}–${formatMoney(Math.round((askingFee * 1.1) / 50_000) * 50_000)}）`,
            `💼 Agent Pitch: ${pickEn} (~${formatMoney(Math.round((askingFee * 0.9) / 50_000) * 50_000)}–${formatMoney(Math.round((askingFee * 1.1) / 50_000) * 50_000)})`
          ),
    subtitle: t(
      `体育总监办公室汇总本周主动接洽的经纪人推荐名单`,
      `DoF office summary of active agent approaches this week`
    ),
    senderName: t('体育总监办公室（经纪对接）', 'DoF Office (Agent Desk)'),
    senderRole: t('经纪人推荐周报', 'Weekly Agent Digest'),
    body:
      activePitches.length > 1
        ? t(
            `本周共有 ${activePitches.length} 名球员通过经纪人主动接洽 ${userClub.name}（含 ${activePitches.map((ap) => state.players[ap.playerId]?.name).filter(Boolean).slice(0, 3).join('、')}），已为您合并为一份简报，方便集中比对报价与佣金。`,
            `${activePitches.length} players have been offered to ${userClubEn} through licensed agents this week. Consolidated here so you can compare fees and commissions in one place.`
          )
        : t(
            `${agent.name} 正式致函 ${userClub.name} 体育总监：${reason}。若我方以 ${formatMoney(askingFee)} 报价并支付 ${commissionPct}% 中介抽成佣金，球员方面愿意立刻进入实质签约。`,
            `${agent.enName} has contacted ${userClubEn}'s Director of Football: ${reason}. At ${formatMoney(askingFee)} plus ${commissionPct}% commission, the player is open to immediate talks.`
          ),
    paragraphs: summaryLines,
    relatedClubIds: seller ? [seller.id, userClub.id] : [userClub.id],
    relatedPlayerIds: activePitches.map((ap) => ap.playerId),
    category: 'transfer',
    dedupKey: 'agent-pitch-digest',
    importance: 'normal',
    read: false,
    actionTab: 'transfers',
    actionSubTab: 'agent',
    actionLabel: t('前往经纪推销大厅查看', 'Open Agent Offers')
  });
}
