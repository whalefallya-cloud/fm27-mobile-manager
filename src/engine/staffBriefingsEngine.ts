import { rng } from './rng';
import type {
  Club,
  Fixture,
  GameState,
  NewsItem,
  Position,
  StaffActionPrompt,
  StaffMember,
  StaffRole
} from '../types/game';
import { displayClubName, displayPlayerName, isEnglish, t } from '../i18n';
import { POSITION_EN } from '../i18n/gameLabels';
import { addDays, clamp, daysBetween, formatMoney, formatWage, positionLabel, randInt, uid } from './utils';
import { areArchRivals, recruitmentContextLines } from './rivalryAndAgentEngine';
import { evaluatePlayerScoutReport } from './scoutingEngine';
import { getClubStaffBonuses } from './staffEngine';
import { assignScout } from './seasonEngine';
import { NEWS_COOLDOWN_RULES, pushTemplatedNews } from './worldMemory';
import {
  cohesionLabel,
  familiarityLabel,
  fitnessLabel,
  scoutKnowledgeLabel
} from './qualitativeLabels';

const INJURY_TYPE_EN: Record<string, string> = {
  '硬伤挫伤': 'bruising / impact knock',
  '轻微疲劳酸痛': 'minor muscle soreness',
  '膝盖表皮擦伤': 'minor knee abrasion',
  '半月板半撕裂': 'partial meniscus tear',
  '内侧副韧带一级损伤': 'grade-1 MCL sprain',
  '跟腱深层劳损': 'deep Achilles strain',
  '大腿股二头肌拉伤': 'hamstring strain',
  '大腿肌肉拉伤': 'thigh muscle strain',
  '脚踝韧带中度扭伤': 'moderate ankle ligament sprain',
  '腹股沟拉伤': 'groin strain',
  '小腿轻微拉伤': 'minor calf strain',
  '脚踝轻度扭伤': 'mild ankle sprain',
  '肌肉僵硬微损': 'minor muscle tightness',
  '肌肉拉伤': 'muscle strain',
  '恢复训练': 'rehab training',
  '恢复中': 'recovering'
};

function injuryEn(raw?: string, fallback = 'muscle strain'): string {
  if (!raw) return fallback;
  return INJURY_TYPE_EN[raw] || raw;
}

function posWordEn(pos: Position): string {
  switch (pos) {
    case 'GK':
      return 'goalkeeper';
    case 'DEF':
      return 'defender';
    case 'MID':
      return 'midfielder';
    case 'FWD':
      return 'forward';
  }
}

function findStaffByRole(state: GameState, clubId: string, roles: StaffRole[]): StaffMember | undefined {
  for (const r of roles) {
    const found = Object.values(state.staff).find((s) => s.clubId === clubId && s.role === r);
    if (found) return found;
  }
  return undefined;
}

function getUserNextOfficialFixture(state: GameState): Fixture | undefined {
  return state.fixtures
    .filter(
      (f) =>
        !f.played &&
        f.date >= state.currentDate &&
        f.competitionType !== 'friendly' &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

/**
 * Editorial slot pacing for routine staff reports (how often that desk
 * files), NOT a news cooldown: it never applies to important items
 * (injured-player physio updates, contract-renewal escalations bypass
 * their slot), and within a slot the subject rotates — a different
 * player is never blocked because another player was reported on.
 * Same-subject repeats are governed by NEWS_COOLDOWN_RULES.
 */
function recentlyDispatched(
  state: GameState,
  taskType: StaffActionPrompt['taskType'],
  cooldownDays: number
): boolean {
  const cutoff = addDays(state.currentDate, -cooldownDays);
  return state.news.some(
    (n) => n.staffAction?.taskType === taskType && n.date >= cutoff
  );
}

function buildDofDispatch(state: GameState, club: Club): NewsItem | null {
  const dof = findStaffByRole(state, club.id, ['director_of_football', 'assistant']);
  const clubShortEn = displayClubName(club, true, 'en');
  const dofName = dof?.name ?? t(`${club.shortName} 体育总监`, `${clubShortEn} Director of Football`);
  const halfPhase = Number(state.currentDate.split('-')[1]) >= 7 ? 'H1' : 'H2';
  const notifiedMap = (state.notifiedExpiringContractKeys ??= {});

  const expiring = Object.values(state.players)
    .filter(
      (p) =>
        p.clubId === club.id &&
        !p.isYouth &&
        p.contractEndSeason <= state.season + 1 &&
        !notifiedMap[`${p.id}_${state.season}_${halfPhase}`]
    )
    .sort((a, b) => b.ca - a.ca)[0];

  if (expiring) {
    notifiedMap[`${expiring.id}_${state.season}_${halfPhase}`] = true;
    const expEn = displayPlayerName(expiring, 'en');
    return {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `体育总监简报：${expiring.name} 合同 ${expiring.contractEndSeason} 年到期`,
        `DoF Briefing: ${expEn} Out of Contract in ${expiring.contractEndSeason}`
      ),
      subtitle: t(
        `${dofName} 请求确认：先行委派总监磋商续约，或由主教练亲自定夺`,
        `${dofName} seeks approval: delegate opening talks or handle personally`
      ),
      senderName: dofName,
      senderRole: t('体育/足球总监', 'Director of Football'),
      body: t(
        `${expiring.name}（${expiring.age}岁，当前周薪 ${formatWage(expiring.wage)}）合约将于 ${expiring.contractEndSeason} 年到期。为避免球员进入合同年身价贬损或遭豪门免签挖角，建议尽早展开续约谈判。`,
        `${expEn} (${expiring.age}, currently on ${formatWage(expiring.wage)}) is out of contract in ${expiring.contractEndSeason}. Opening talks early helps protect his valuation and fend off pre-contract approaches.`
      ),
      paragraphs: (() => {
        const peers = Object.values(state.players).filter(
          (x) => x.clubId === club.id && x.id !== expiring.id && !x.isYouth && x.position === expiring.position
        );
        const lines: string[] = [];
        if (expiring.seasonStats.appearances >= 8) {
          lines.push(
            t(
              `他不是可以随手放走的边缘人：本赛季已出场 ${expiring.seasonStats.appearances} 次，定位「${expiring.squadStatus}」。真让他免费走人，同位置引援的市场价大概率高于续约涨薪的成本。`,
              `He is no fringe player to wave goodbye: ${expiring.seasonStats.appearances} appearances this season as a ${expiring.squadStatus}. Replacing him on the market would very likely cost more than a pay rise to keep him.`
            )
          );
        } else if (peers.length >= 3) {
          lines.push(
            t(
              `不过该位置我们已有 ${peers.length} 名一线队球员，他本季只出场 ${expiring.seasonStats.appearances} 次；如果续约要价离谱，放人并把薪资空间让给更急需的位置也是合理选项。`,
              `That said, we already carry ${peers.length} senior players in his position and he has played only ${expiring.seasonStats.appearances} time(s) this season; if his demands are excessive, letting him go and spending the wages elsewhere is a defensible call.`
            )
          );
        }
        if (expiring.contractEndSeason <= state.season) {
          lines.push(
            t(
              `时间已经不站在我们这边：合同本季到期，冬窗起他就能与海外俱乐部谈预合同，拖延只会削弱我们的筹码。`,
              `Time is not on our side: the deal expires this season and from January he can talk pre-contracts abroad, so delay only weakens our hand.`
            )
          );
        }
        return lines;
      })(),
      relatedClubIds: [club.id],
      relatedPlayerIds: [expiring.id],
      category: 'staff',
      dedupKey: `dof-contract:${expiring.id}`,
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'staff',
      actionLabel: t('查看职员与委派台', 'Open Staff & Delegation'),
      staffAction: {
        taskType: 'dof_contract_renewal',
        targetPlayerId: expiring.id,
        assignedStaffId: dof?.id,
        options: [
          {
            id: 'delegate_dof',
            label: t(
              `委派体育总监 ${dofName} 先期推进续约`,
              `Delegate ${dofName} to open renewal talks`
            ),
            kind: 'delegate',
            staffRole: 'director_of_football',
            summaryHint: t(
              '总监按合理薪资方案先行试探；若对方要价过高则升级回主教练亲谈',
              'DoF explores a balanced offer first; escalates to you if demands stall'
            )
          },
          {
            id: 'manager_direct',
            label: t(
              '无需总监试探 · 主教练亲自打开谈判桌',
              'Skip delegation · Negotiate personally'
            ),
            kind: 'manager_direct',
            summaryHint: t(
              '直接跳转至球员档案亲自拟定周薪与合同年限',
              'Jump straight to the player profile to set wages and contract length'
            )
          }
        ]
      }
    };
  }

  // Otherwise suggest scouting/negotiating a transfer reinforcement (diversified, skips already-shortlisted targets)
  const shortlistSet = new Set(state.shortlistedPlayerIds ?? []);
  const targetsPool = Object.values(state.players)
    .filter(
      (p) =>
        p.clubId !== null &&
        p.clubId !== club.id &&
        !p.isYouth &&
        !shortlistSet.has(p.id) &&
        !areArchRivals(state.clubs, club.id, p.clubId) &&
        p.marketValue <= Math.max(club.transferBudget * 1.1, 25_000_000) &&
        p.ca >= 135
    )
    .sort((a, b) => b.ca - a.ca);

  const target = targetsPool[randInt(0, Math.min(7, Math.max(0, targetsPool.length - 1)))];

  if (!target) return null;
  const seller = target.clubId ? state.clubs[target.clubId] : null;
  const targetEn = displayPlayerName(target, 'en');
  const sellerShortEn = seller ? displayClubName(seller, true, 'en') : '';
  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `体育总监提案：评估引进 ${target.name}`,
      `DoF Proposal: Evaluate Signing ${targetEn}`
    ),
    subtitle: t(
      `${seller?.shortName ?? ''} · 估值 ${formatMoney(target.marketValue)} · 我队预算 ${formatMoney(club.transferBudget)}`,
      `${sellerShortEn} · Valued ${formatMoney(target.marketValue)} · Our budget ${formatMoney(club.transferBudget)}`
    ),
    senderName: dofName,
    senderRole: t('体育/足球总监', 'Director of Football'),
    body: t(
      `总监办公室建议评估 ${seller?.name ?? ''} 的 ${target.name}（${target.age}岁，${positionLabel(target.position)}）：本赛季出场 ${target.seasonStats.appearances} 次，${target.seasonStats.goals} 球 ${target.seasonStats.assists} 助攻，估值 ${formatMoney(target.marketValue)}，合同 ${target.contractEndSeason} 年到期。我队可用转会预算 ${formatMoney(club.transferBudget)}。`,
      `The DoF's office recommends assessing ${targetEn} (${target.age}, ${POSITION_EN[target.position]})${sellerShortEn ? ` at ${sellerShortEn}` : ''}: ${target.seasonStats.goals} goal(s) and ${target.seasonStats.assists} assist(s) in ${target.seasonStats.appearances} appearances this season, valued at ${formatMoney(target.marketValue)}, contract to ${target.contractEndSeason}. Our transfer budget is ${formatMoney(club.transferBudget)}.`
    ),
    paragraphs: recruitmentContextLines(state, target, target.marketValue),
    relatedClubIds: seller ? [club.id, seller.id] : [club.id],
    relatedPlayerIds: [target.id],
    category: 'staff',
    dedupKey: `dof-target:${target.id}`,
    read: false,
    actionTab: 'transfers',
    actionSubTab: 'market',
    actionLabel: t('前往转会市场查看', 'Open Transfer Market'),
    staffAction: {
      taskType: 'dof_transfer_target',
      targetPlayerId: target.id,
      targetClubId: seller?.id,
      assignedStaffId: dof?.id,
      options: [
        {
          id: 'delegate_dof_scout',
          label: t(
            `委派体育总监 ${dofName} 先行摸底询价并加关注`,
            `Delegate ${dofName} to enquire & shortlist`
          ),
          kind: 'delegate',
          staffRole: 'director_of_football',
          summaryHint: t(
            '由总监先探明转会意向并加入关注清单；遇阻将提醒主帅介入',
            'DoF tests interest and shortlists the player; alerts you if resistance arises'
          )
        },
        {
          id: 'manager_direct',
          label: t(
            '主教练亲自查阅球员档案评估',
            'Inspect player profile personally'
          ),
          kind: 'manager_direct',
          summaryHint: t(
            '直接打开球员详情，自行决策考察或报价',
            'Open full player details to scout or bid directly'
          )
        }
      ]
    }
  };
}

function buildChiefScoutDispatch(state: GameState, club: Club): NewsItem | null {
  const chiefScout = findStaffByRole(state, club.id, ['chief_scout', 'scout']);
  const clubShortEn = displayClubName(club, true, 'en');
  const scoutName = chiefScout
    ? (isEnglish() && chiefScout.englishName ? chiefScout.englishName : chiefScout.name)
    : t(`${club.shortName} 首席球探`, `${clubShortEn} Chief Scout`);

  const alreadyQueued = new Set(state.scoutAssignments.map((s) => s.playerId));
  // Realistic budget & stature gate so mid-size clubs are never pitched €100M Premier League superstars
  const affordCap = Math.max(
    club.transferBudget * 1.35,
    club.reputation >= 86 ? 95_000_000 : club.reputation >= 80 ? 35_000_000 : club.reputation >= 74 ? 18_000_000 : 10_000_000
  );
  const maxSellerRep = club.reputation + 10;
  // Rank by visible CA + age upside + noisy scout-eye heuristic (never leak exact hidden PA!)
  const scoutSkill = chiefScout?.attributes.judging ?? 10;
  const noiseRange = Math.max(6, 26 - scoutSkill);
  const candidates = Object.values(state.players)
    .filter((p) => {
      if (p.clubId === club.id || p.isYouth || p.scoutProgress >= 100 || alreadyQueued.has(p.id)) return false;
      if (p.clubId && areArchRivals(state.clubs, club.id, p.clubId)) return false;
      if (p.age > 25 || p.ca < 118) return false;
      // Affordability & stature check (free agents, expiring contracts, or loan-listed remain valid targets)
      const isBargainPath =
        p.clubId === null ||
        Boolean(p.loanListed) ||
        p.contractEndSeason - state.season <= 1;
      if (!isBargainPath && p.marketValue > affordCap) return false;
      if (!isBargainPath && p.clubId && (state.clubs[p.clubId]?.reputation ?? 0) > maxSellerRep) return false;
      // Fit player with zero appearances deep into the season is not a sensible recommendation
      if (
        p.seasonStats.appearances === 0 &&
        p.injuryDays === 0 &&
        (p.clubId
          ? (state.standings[state.clubs[p.clubId]?.leagueId ?? '']?.[p.clubId]?.played ?? 0) >= 8
          : false)
      ) {
        return false;
      }
      // Same player cooldown
      return !state.news.some(
        (n) =>
          n.dedupKey === `scout-track:${p.id}` &&
          n.date >= addDays(state.currentDate, -NEWS_COOLDOWN_RULES['scout-track'].sameSubjectDays)
      );
    })
    .map((p) => {
      const approxScore =
        p.ca + (25 - p.age) * 3.5 + (rng() - 0.5) * noiseRange * 2;
      return { p, approxScore };
    })
    .sort((a, b) => b.approxScore - a.approxScore)
    .map((x) => x.p);

  const pick = candidates[randInt(0, Math.min(11, Math.max(0, candidates.length - 1)))];
  if (!pick) return null;
  const seller = pick.clubId ? state.clubs[pick.clubId] : null;
  const pickEn = displayPlayerName(pick, 'en');
  const sellerEn = seller ? displayClubName(seller, false, 'en') : 'Free Agent';

  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `球探报告：建议追踪 ${pick.name}`,
      `Scout Report: Track ${pickEn}`
    ),
    subtitle: t(
      `${seller?.shortName ?? '自由身'} · ${pick.age}岁${positionLabel(pick.position)} · 估值 ${formatMoney(pick.marketValue)}`,
      `${sellerEn} · ${pick.age}-year-old ${posWordEn(pick.position)} · Valued ${formatMoney(pick.marketValue)}`
    ),
    senderName: scoutName,
    senderRole: t('首席球探办公室', 'Chief Scout Office'),
    body: t(
      pick.injuryDays > 0 && pick.seasonStats.appearances === 0
        ? `${seller?.name ?? '自由身'} 的 ${pick.age} 岁${positionLabel(pick.position)} ${pick.name} 本赛季因伤尚未出场，预计还需休养 ${pick.injuryDays} 天；伤前表现值得跟踪，估值 ${formatMoney(pick.marketValue)}。目前${scoutKnowledgeLabel(pick.scoutProgress)}，复出后再评估他的状态恢复程度。`
        : `${seller?.name ?? '自由身'} 的 ${pick.age} 岁${positionLabel(pick.position)} ${pick.name} 本赛季出场 ${pick.seasonStats.appearances} 次，${pick.seasonStats.goals} 球 ${pick.seasonStats.assists} 助攻，估值 ${formatMoney(pick.marketValue)}。${pick.age <= 21 ? '这个年龄段能在一线队站住脚的球员不多，值得提前跟踪。' : pick.seasonStats.appearances <= 6 ? '本季出场不多，若他寻求更多机会，提前跟踪能占先机。' : '他的出场与产出都稳定，是可以认真评估的目标。'}目前${scoutKnowledgeLabel(pick.scoutProgress)}，需要继续跟踪才能给出完整评估。`,
      pick.injuryDays > 0 && pick.seasonStats.appearances === 0
        ? `${pick.age}-year-old ${posWordEn(pick.position)} ${pickEn} (${sellerEn}) has not played yet this season through injury (about ${pick.injuryDays} more day(s) out); his pre-injury form makes him worth tracking at an estimated ${formatMoney(pick.marketValue)}. So far ${scoutKnowledgeLabel(pick.scoutProgress)}; reassess once he is back.`
        : `${pick.age}-year-old ${posWordEn(pick.position)} ${pickEn} (${sellerEn}) has ${pick.seasonStats.goals} goal(s) and ${pick.seasonStats.assists} assist(s) in ${pick.seasonStats.appearances} appearances this season and is valued at ${formatMoney(pick.marketValue)}. ${pick.age <= 21 ? 'Few players his age hold a first-team place; worth tracking early.' : pick.seasonStats.appearances <= 6 ? 'Minutes have been limited; tracking him now could give us a head start if he looks to move.' : 'Regular minutes and steady output make him a serious target to assess.'} So far ${scoutKnowledgeLabel(pick.scoutProgress)}; more coverage is needed for a full assessment.`
    ),
    paragraphs: recruitmentContextLines(state, pick, pick.marketValue),
    relatedClubIds: seller ? [seller.id] : [club.id],
    relatedPlayerIds: [pick.id],
    category: 'scouting',
    dedupKey: `scout-track:${pick.id}`,
    read: false,
    actionTab: 'transfers',
    actionSubTab: 'scouting',
    actionLabel: t('打开球探推荐中心', 'Open Scouting Centre'),
    staffAction: {
      taskType: 'scout_gem_discovery',
      targetPlayerId: pick.id,
      assignedStaffId: chiefScout?.id,
      options: [
        {
          id: 'delegate_scout',
          label: t(
            `委派首席球探 ${scoutName} 立刻派遣专员跟踪`,
            `Delegate ${scoutName} to assign a scout`
          ),
          kind: 'delegate',
          staffRole: 'chief_scout',
          summaryHint: t(
            '自动纳入考察队列并大幅推进初始档案掌握度',
            'Queues a live assignment and boosts initial scouting knowledge'
          )
        },
        {
          id: 'manager_shortlist',
          label: t(
            '暂不占考察名额 · 加入关注名单并查看',
            'Save scout slot · Shortlist & inspect'
          ),
          kind: 'manager_direct',
          summaryHint: t(
            '收入关注名单后由主教练随时调阅',
            'Adds the player to your shortlist for future review'
          )
        }
      ]
    }
  };
}

function buildHeadPhysioDispatch(state: GameState, club: Club): NewsItem | null {
  const headPhysio = findStaffByRole(state, club.id, ['head_physio', 'physio']);
  const clubShortEn = displayClubName(club, true, 'en');
  const physioName = headPhysio?.name ?? t(`${club.shortName} 首席队医`, `${clubShortEn} Head Physio`);

  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouth);
  // Subject rotation: a player whose physio update is still pending, or
  // who was reported inside the same-subject window, yields to the next
  // player instead of blocking a different player's update.
  const physioDays = NEWS_COOLDOWN_RULES.physio.sameSubjectDays;
  const alreadyReported = new Set(
    state.news
      .filter(
        (n) =>
          n.dedupKey?.startsWith('physio:') &&
          (n.date >= addDays(state.currentDate, -physioDays) ||
            (n.staffAction && n.staffAction.resolvedIndex === undefined))
      )
      .map((n) => n.dedupKey!.slice('physio:'.length))
  );
  const injured = squad
    .filter((p) => p.injuryDays > 0 && !alreadyReported.has(p.id))
    .sort((a, b) => b.injuryDays - a.injuryDays);
  const highRisk = squad
    .filter(
      (p) =>
        p.injuryDays === 0 &&
        !alreadyReported.has(p.id) &&
        (p.fitness < 84 || ((p.injuryProneness ?? 5) >= 13 && p.fitness < 90))
    )
    .sort((a, b) => a.fitness - b.fitness);

  // No injured or high-risk player, no dispatch: a load alert about a
  // healthy player is filler, not medical news.
  const focus = injured[0] ?? highRisk[0];
  if (!focus) return null;

  const isInjured = focus.injuryDays > 0;
  const focusEn = displayPlayerName(focus, 'en');
  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: isInjured
      ? t(
          `队医简报：${focus.name} 预计还需休养 ${focus.injuryDays} 天`,
          `Medical Briefing: ${focusEn} Out for ~${focus.injuryDays} More Day(s)`
        )
      : focus.fitness < 84
        ? t(
            `队医预警：${focus.name} ${fitnessLabel(focus.fitness)}`,
            `Load Alert: ${focusEn} ${fitnessLabel(focus.fitness)}`
          )
        : t(
            `队医提醒：${focus.name} 需注意肌肉负荷`,
            `Medical Note: ${focusEn}'s Muscle Load Needs Watching`
          ),
    subtitle: t(
      `${physioName} 提请确认医疗干预与训练减负方案`,
      `${physioName} requests sign-off on treatment & light load`
    ),
    senderName: physioName,
    senderRole: t('运动医学中心首席队医', 'Head of Sports Medicine'),
    body: isInjured
      ? t(
          `${focus.name} 目前因「${focus.injuryType ?? '肌肉拉伤'}」处于恢复期，预计仍需休养 ${focus.injuryDays} 天。目前医疗组已拟定加强物理理疗与低温恢复方案。`,
          `${focusEn} is currently recovering from a ${injuryEn(focus.injuryType)} and is expected to miss another ${focus.injuryDays} day(s). Our medical staff have prepared an intensive physio and cryotherapy schedule.`
        )
      : t(
          focus.fitness < 84
            ? `本轮身体监测显示，${focus.name} ${fitnessLabel(focus.fitness)}${(focus.injuryProneness ?? 5) >= 13 ? '，且肌肉反复劳损风险偏高' : ''}。建议尽早启动运动康复中心减负理疗，防止连场高强度对抗诱发拉伤。`
            : `${focus.name} 目前${fitnessLabel(focus.fitness)}，但他的肌肉反复劳损风险偏高，连场高强度对抗时需要控制负荷。建议提前安排减负理疗，把风险压在伤病发生之前。`,
          focus.fitness < 84
            ? `Latest monitoring shows ${focusEn} is ${fitnessLabel(focus.fitness)}${(focus.injuryProneness ?? 5) >= 13 ? ' with elevated recurring strain risk' : ''}. We recommend early recovery physio and a lighter workload to prevent soft-tissue injury.`
            : `${focusEn} is currently ${fitnessLabel(focus.fitness)}, but his recurring strain risk is elevated and his load needs managing through congested weeks. We recommend preventive physio before it becomes an injury.`
        ),
    paragraphs: (() => {
      const lines: string[] = [];
      const cover = Object.values(state.players).filter(
        (x) => x.clubId === club.id && x.id !== focus.id && !x.isYouth && x.position === focus.position && x.injuryDays === 0
      );
      const nextFx = getUserNextOfficialFixture(state);
      if (isInjured && nextFx) {
        const daysToFx = daysBetween(state.currentDate, nextFx.date);
        const oppId = nextFx.homeClubId === club.id ? nextFx.awayClubId : nextFx.homeClubId;
        const opp = state.clubs[oppId];
        if (opp && focus.injuryDays > daysToFx) {
          lines.push(
            t(
              `按目前进度，他赶不上 ${nextFx.date} 对 ${opp.shortName} 的${nextFx.competitionName}，教练组需要提前按没有他的阵容备战。`,
              `On the current timeline he will miss the ${nextFx.competitionName} against ${displayClubName(opp, true)} on ${nextFx.date}; plan the side without him.`
            )
          );
        } else if (opp && focus.injuryDays > 0) {
          lines.push(
            t(
              `若恢复顺利，他有机会赶上 ${nextFx.date} 对 ${opp.shortName} 的比赛，但医疗组不建议为这一场压缩康复周期。`,
              `If recovery stays on track he could make the ${displayClubName(opp, true)} match on ${nextFx.date}, but we advise against compressing rehab for one game.`
            )
          );
        }
      }
      if (isInjured && cover.length === 0) {
        lines.push(
          t(
            `更棘手的是深度：该位置暂时没有其他健康的一线队球员顶上，排兵布阵只能靠改位置或提拔梯队。`,
            `Depth makes it worse: no other fit senior player covers his position, so selection means reshuffling roles or promoting from the academy.`
          )
        );
      } else if (isInjured && cover.length === 1) {
        lines.push(
          t(
            `该位置只剩 ${cover[0].name} 一名健康的一线队球员顶替，他的负荷也需要一并监控。`,
            `Only ${displayPlayerName(cover[0])} remains as fit senior cover there, so his load needs monitoring too.`
          )
        );
      }
      if (!isInjured && focus.seasonStats.appearances >= 10) {
        lines.push(
          t(
            `他本赛季已出场 ${focus.seasonStats.appearances} 次，是轮换里很难替代的一环；现在减负，是为了避免在更关键的比赛前真正倒下。`,
            `He has already played ${focus.seasonStats.appearances} times this season and is hard to replace in the rotation; easing his load now is about not losing him before a bigger match.`
          )
        );
      }
      return lines;
    })(),
    relatedClubIds: [club.id],
    relatedPlayerIds: [focus.id],
    category: 'injury',
    tier: isInjured ? 'notable' : 'background',
    dedupKey: `physio:${focus.id}`,
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'medical',
    actionLabel: t('进入球队医学中心', 'Open Medical Centre'),
    staffAction: {
      taskType: 'physio_injury_risk',
      targetPlayerId: focus.id,
      assignedStaffId: headPhysio?.id,
      options: [
        {
          id: 'delegate_physio',
          label: t(
            `委派首席队医 ${physioName} 执行理疗与保护性减负`,
            `Delegate ${physioName} for physio & light load`
          ),
          kind: 'delegate',
          staffRole: 'head_physio',
          summaryHint: t(
            '由医疗团队落实物理治疗并开启7日低负荷保护',
            'Runs physio treatment and enables 7-day light training protection'
          )
        },
        {
          id: 'manager_medical',
          label: t(
            '前往医学中心亲自调度伤病名单',
            'Manage injury list in Medical Centre'
          ),
          kind: 'manager_direct',
          summaryHint: t(
            '进入球队医学中心统筹全部球员伤情与负荷',
            'Open Medical Centre to oversee all player fitness and rehab'
          )
        }
      ]
    }
  };
}

function buildChiefAnalystDispatch(state: GameState, club: Club): NewsItem | null {
  const analyst = findStaffByRole(state, club.id, ['analyst', 'assistant']);
  const clubShortEn = displayClubName(club, true, 'en');
  const analystName = analyst?.name ?? t(`${club.shortName} 首席数据分析师`, `${clubShortEn} Chief Analyst`);

  const nextFx = getUserNextOfficialFixture(state);
  // v3.0 REQ-C1: only break down an opponent when the match is actually near;
  // a report about a fixture weeks away reads as the wrong opponent.
  if (nextFx && nextFx.date <= addDays(state.currentDate, 10)) {
    const oppId = nextFx.homeClubId === club.id ? nextFx.awayClubId : nextFx.homeClubId;
    const opp = state.clubs[oppId];
    if (opp) {
      const oppTop = Object.values(state.players)
        .filter((p) => p.clubId === opp.id && !p.isYouth)
        .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.ca - a.ca)[0];
      const oppEn = displayClubName(opp, false, 'en');
      const oppShortEn = displayClubName(opp, true, 'en');
      const oppTopEn = oppTop ? displayPlayerName(oppTop, 'en') : '';
      const mentZh =
        opp.tactics.mentality === 'gegenpress'
          ? '高位逼抢'
          : opp.tactics.mentality === 'attacking'
            ? '主攻压上'
            : opp.tactics.mentality === 'defensive'
              ? '低位反击'
              : '均衡控制';
      const mentEn =
        opp.tactics.mentality === 'gegenpress'
          ? 'Gegenpress'
          : opp.tactics.mentality === 'attacking'
            ? 'Attacking'
            : opp.tactics.mentality === 'defensive'
              ? 'Low-Block Counter'
              : 'Balanced Control';
      return {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `📊 首席数据分析师赛前情报：拆解 ${opp.shortName} 攻防特征`,
          `📊 Pre-Match Analysis: Breaking Down ${oppShortEn}`
        ),
        subtitle: t(
          `${analystName} 提交针对下轮（${nextFx.date}）对手的战术报告`,
          `${analystName} submitted tactical notes for ${nextFx.date}`
        ),
        senderName: analystName,
        senderRole: t('首席战术数据分析师', 'Chief Tactical Analyst'),
        body: t(
          `下轮我们将对阵 ${opp.name}（惯用 ${opp.tactics.formation} 阵型，倾向「${mentZh}」）。${oppTop && oppTop.seasonStats.goals > 0 ? `他们的进球主要来自 ${oppTop.name}（本季 ${oppTop.seasonStats.goals} 球），限制他的接球区域是防守的第一优先级。` : ''}`,
          `Next up is ${oppEn} (favoured ${opp.tactics.formation} shape, leaning toward ${mentEn}).${oppTop && oppTop.seasonStats.goals > 0 ? ` Their goals run through ${oppTopEn} (${oppTop.seasonStats.goals} this season); denying him receiving zones is the first defensive priority.` : ''}`
        ),
        paragraphs: (() => {
          const lines: string[] = [];
          const oppRow = state.standings[opp.leagueId]?.[opp.id];
          const ourRow = state.standings[club.leagueId]?.[club.id];
          const rankOf = (leagueId: string, clubId: string) => {
            const rows = Object.values(state.standings[leagueId] ?? {}).sort(
              (a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst)
            );
            const idx = rows.findIndex((r) => r.clubId === clubId);
            return idx >= 0 ? idx + 1 : undefined;
          };
          if (oppRow && oppRow.played >= 3) {
            const formZh = oppRow.form.map((f) => (f === 'W' ? '胜' : f === 'D' ? '平' : '负')).join('');
            const oppRank = rankOf(opp.leagueId, opp.id);
            const unbeaten = oppRow.form.length >= 3 && oppRow.form.slice(-3).every((f) => f !== 'L');
            const winless = oppRow.form.length >= 3 && oppRow.form.slice(-3).every((f) => f !== 'W');
            lines.push(
              t(
                `${opp.shortName} 目前${oppRank ? `排在联赛第 ${oppRank}，` : ''}近 ${oppRow.form.length} 场${formZh}${unbeaten ? '，势头正盛，开局阶段顶住他们的压迫很关键' : winless ? '，状态低迷，先进球的一方很可能掌控比赛' : ''}。他们 ${oppRow.played} 场进 ${oppRow.goalsFor} 球、失 ${oppRow.goalsAgainst} 球。`,
                `${oppShortEn} sit ${oppRank ? `${oppRank}th in their league, ` : ''}with recent form ${oppRow.form.join('')}${unbeaten ? ' — momentum is with them, so surviving their early pressure matters' : winless ? ' — short on confidence, so the first goal may decide the mood of the game' : ''}. They have scored ${oppRow.goalsFor} and conceded ${oppRow.goalsAgainst} in ${oppRow.played} games.`
              )
            );
          }
          const lastMeeting = state.fixtures
            .filter(
              (f) =>
                f.played &&
                f.id !== nextFx.id &&
                ((f.homeClubId === club.id && f.awayClubId === opp.id) ||
                  (f.homeClubId === opp.id && f.awayClubId === club.id))
            )
            .sort((a, b) => b.date.localeCompare(a.date))[0];
          if (lastMeeting && lastMeeting.homeGoals !== undefined) {
            const homeShort = state.clubs[lastMeeting.homeClubId]?.shortName ?? '';
            const awayShort = state.clubs[lastMeeting.awayClubId]?.shortName ?? '';
            lines.push(
              t(
                `两队本季上一次交手是 ${lastMeeting.date}，${homeShort} ${lastMeeting.homeGoals}-${lastMeeting.awayGoals} ${awayShort}；那场暴露的问题，这次大概率还会被对方针对。`,
                `The last meeting this season finished ${homeShort} ${lastMeeting.homeGoals}-${lastMeeting.awayGoals} ${awayShort} on ${lastMeeting.date}; whatever hurt us then, expect them to target it again.`
              )
            );
          }
          if (areArchRivals(state.clubs, club.id, opp.id)) {
            lines.push(
              t(
                `这是德比：积分之外还有球迷情绪与更衣室信心，输掉的代价会被放大，赢下的收益也一样。`,
                `This is a derby: beyond the points, fan mood and dressing-room belief swing harder on this result than on a routine fixture.`
              )
            );
          } else if (ourRow && oppRow && club.leagueId === opp.leagueId && Math.abs(ourRow.points - oppRow.points) <= 3 && ourRow.played >= 5) {
            lines.push(
              t(
                `两队积分只差 ${Math.abs(ourRow.points - oppRow.points)} 分，这是一场直接的排名对话：赢下来不只是拿 3 分，还把对手压在身后。`,
                `Only ${Math.abs(ourRow.points - oppRow.points)} point(s) separate the sides — a direct table duel where winning also keeps a rival behind us.`
              )
            );
          }
          const ourInjured = Object.values(state.players).filter(
            (x) => x.clubId === club.id && !x.isYouth && x.injuryDays > 0 && x.seasonStats.appearances >= 5
          );
          if (ourInjured.length > 0) {
            lines.push(
              t(
                `我方备战的变量在伤停：${ourInjured.slice(0, 3).map((x) => x.name).join('、')} 还在养伤，首发需要在现有人员里重新平衡攻守。`,
                `Our own preparation has a caveat: ${ourInjured.slice(0, 3).map((x) => displayPlayerName(x)).join(', ')} ${ourInjured.length > 1 ? 'are' : 'is'} still out, so the XI needs rebalancing with who is available.`
              )
            );
          }
          return lines;
        })(),
        relatedClubIds: [club.id, opp.id],
        relatedFixtureId: nextFx.id,
        category: 'analytics',
            dedupKey: `analyst:${nextFx.id}`,
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'board',
        actionLabel: t('打开战术板查看', 'Open Tactics Board'),
        staffAction: {
          taskType: 'analyst_tactical_prep',
          targetClubId: opp.id,
          assignedStaffId: analyst?.id,
          options: [
            {
              id: 'delegate_analyst',
              label: t(
                `委派分析室 ${analystName} 与助教落实赛前战术演练`,
                `Delegate ${analystName} to run tactical prep`
              ),
              kind: 'delegate',
              staffRole: 'analyst',
              summaryHint: t(
                '提升全队战术熟练度并针对性布置防守细节；若遇超强对手将提醒主帅亲调',
                'Boosts familiarity with targeted prep; flags elite opponents for manual review'
              )
            },
            {
              id: 'manager_tactics',
              label: t(
                '进入战术板由主教练亲自调整站位与心态',
                'Adjust shape & mentality manually'
              ),
              kind: 'manager_direct',
              summaryHint: t(
                '跳转至拖拽战术板进行精细化人工布置',
                'Jump to the drag-and-drop tactics board for custom setup'
              )
            }
          ]
        }
      };
    }
  }

  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `📊 首席数据分析师季前评估：全队体能与战术成熟度报告`,
      `📊 Pre-Season Analysis: Squad Fitness & Tactical Readiness`
    ),
    subtitle: t(
      `${analystName} 汇总季前体能与阵型适应基准`,
      `${analystName} compiled pre-season conditioning and shape baselines`
    ),
    senderName: analystName,
    senderRole: t('首席战术数据分析师', 'Chief Tactical Analyst'),
    body: t(
      `截至目前，我队这套 ${club.tactics.formation} 体系${familiarityLabel(club.tacticalFamiliarity)}，${cohesionLabel(club.teamCohesion)}。分析组已将跑动分配模型录入门户，随时可展开定向战术微调。`,
      `The ${club.tactics.formation} system is currently ${familiarityLabel(club.tacticalFamiliarity)}, with ${cohesionLabel(club.teamCohesion)}. Our running-load models are ready for targeted fine-tuning.`
    ),
    relatedClubIds: [club.id],
    category: 'analytics',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'board',
    actionLabel: t('打开战术板查看', 'Open Tactics Board'),
    staffAction: {
      taskType: 'analyst_tactical_prep',
      assignedStaffId: analyst?.id,
      options: [
        {
          id: 'delegate_analyst',
          label: t(
            `委派分析室 ${analystName} 自动校准日常战术模型`,
            `Delegate ${analystName} to calibrate tactical drills`
          ),
          kind: 'delegate',
          staffRole: 'analyst',
          summaryHint: t(
            '巩固全队战术熟练度与跑位衔接',
            'Consolidates tactical familiarity and passing patterns'
          )
        },
        {
          id: 'manager_tactics',
          label: t(
            '主教练亲自进入战术板微调',
            'Fine-tune tactics board personally'
          ),
          kind: 'manager_direct',
          summaryHint: t(
            '打开拖拽战术板自行调配首发与心态',
            'Open tactics board to tweak lineup and mentality'
          )
        }
      ]
    }
  };
}

export function seedInitialStaffBriefings(state: GameState): void {
  const club = state.clubs[state.userClubId];
  if (!club) return;
  const items = [
    buildDofDispatch(state, club),
    buildChiefScoutDispatch(state, club),
    buildHeadPhysioDispatch(state, club),
    buildChiefAnalystDispatch(state, club)
  ].filter((x): x is NewsItem => Boolean(x));

  for (const item of items) {
    pushTemplatedNews(state, item);
  }
}

export function generateProactiveStaffDispatches(state: GameState): void {
  const club = state.clubs[state.userClubId];
  if (!club) return;

  // 1. Pre-match Chief Analyst report within 2 days of official match.
  //    Per-fixture identity key: a different fixture is never blocked by
  //    the previous fixture's report (no task-type cooldown).
  const nextFx = getUserNextOfficialFixture(state);
  if (
    nextFx &&
    nextFx.date <= addDays(state.currentDate, 2) &&
    // The T-2 opponent dossier already covers this fixture; a second
    // analyst breakdown of the same opponent is duplicate templating.
    !state.news.some((n) => n.dedupKey === `dossier:${nextFx.id}`)
  ) {
    const aItem = buildChiefAnalystDispatch(state, club);
    if (aItem) pushTemplatedNews(state, aItem);
  }

  // 2. Head Physio: an injured player's update is important and files
  //    immediately (subject rotation inside the builder means a different
  //    injured player is never blocked by the previous report). Only the
  //    routine load-warning variant keeps an editorial slot.
  const hasMedicalAlert = Object.values(state.players).some(
    (p) => p.clubId === club.id && !p.isYouth && (p.injuryDays > 0 || p.fitness < 78)
  );
  if (hasMedicalAlert) {
    const pItem = buildHeadPhysioDispatch(state, club);
    if (pItem && (pItem.tier === 'notable' || !recentlyDispatched(state, 'physio_injury_risk', 5))) {
      pushTemplatedNews(state, pItem);
    }
  }

  // 3. Chief Scout target discovery: routine desk, 4-day editorial slot;
  //    the subject rotates and same-player repeats use the rule table.
  if (!recentlyDispatched(state, 'scout_gem_discovery', 6)) {
    const sItem = buildChiefScoutDispatch(state, club);
    if (sItem) pushTemplatedNews(state, sItem);
  }

  // 4. Director of Football: contract-renewal escalations are important
  //    and bypass the slot; routine market proposals file every ~5 days.
  const dItem = buildDofDispatch(state, club);
  if (
    dItem &&
    (dItem.staffAction?.taskType === 'dof_contract_renewal' ||
      (!recentlyDispatched(state, 'dof_contract_renewal', 7) &&
        !recentlyDispatched(state, 'dof_transfer_target', 7)))
  ) {
    pushTemplatedNews(state, dItem);
  }
}

export function resolveStaffDelegationAction(
  state: GameState,
  newsId: string,
  optionIndex: number
): {
  ok: boolean;
  message: string;
  openPlayerId?: string;
  navigateTab?: { tab: 'tactics' | 'competitions' | 'transfers' | 'club'; subTab?: string };
} {
  const item = state.news.find((n) => n.id === newsId);
  if (!item?.staffAction) {
    return { ok: false, message: t('未找到该职员委派事项', 'Staff delegation item not found.') };
  }
  const act = item.staffAction;
  if (act.resolvedIndex !== undefined) {
    return { ok: false, message: t('该事务已确认处理完毕', 'This item has already been handled.') };
  }
  const opt = act.options[optionIndex];
  if (!opt) return { ok: false, message: t('无效的操作选项', 'Invalid option.') };

  act.resolvedIndex = optionIndex;
  item.read = true;

  const club = state.clubs[state.userClubId];
  const clubShortEn = displayClubName(club, true, 'en');
  const player = act.targetPlayerId ? state.players[act.targetPlayerId] : undefined;
  const playerEn = player ? displayPlayerName(player, 'en') : '';
  const staff = act.assignedStaffId ? state.staff[act.assignedStaffId] : undefined;

  if (opt.kind === 'manager_direct') {
    act.outcomeNote = t(
      '您已决定跳过前期委派，交由主教练本人直接跟进。',
      'You chose to skip delegation and handle this directly.'
    );
    if (act.taskType === 'scout_gem_discovery' && player) {
      state.shortlistedPlayerIds ??= [];
      if (!state.shortlistedPlayerIds.includes(player.id)) {
        state.shortlistedPlayerIds.unshift(player.id);
      }
      return {
        ok: true,
        message: t(
          `已将 ${player.name} 加入转会关注清单，可直接查看档案`,
          `Added ${playerEn} to your transfer shortlist.`
        ),
        openPlayerId: player.id
      };
    }
    if ((act.taskType === 'dof_contract_renewal' || act.taskType === 'dof_transfer_target') && player) {
      return {
        ok: true,
        message: t(
          `正在打开 ${player.name} 个人档案供您亲自谈判`,
          `Opening ${playerEn}'s profile for direct negotiation.`
        ),
        openPlayerId: player.id
      };
    }
    if (act.taskType === 'physio_injury_risk') {
      return {
        ok: true,
        message: t('已为您定位至球队医学中心', 'Navigating to the Medical Centre.'),
        navigateTab: { tab: 'tactics', subTab: 'medical' }
      };
    }
    return {
      ok: true,
      message: t('已为您切换至拖拽战术板亲自部署', 'Switching to the tactics board.'),
      navigateTab: { tab: 'tactics', subTab: 'board' }
    };
  }

  // Handle Delegate actions with realistic Staff capability vs Deadlock Escalation!
  if (act.taskType === 'dof_contract_renewal' && player) {
    const dofScore = staff ? staff.attributes.judging + staff.attributes.motivating : 24;
    const successChance = clamp(0.45 + (dofScore - 20) * 0.025 + (club.reputation - 75) * 0.008, 0.38, 0.85);
    const bump = Math.max(5_000, Math.round((player.wage * 0.12) / 1000) * 1000);
    const clubWageBill = Object.values(state.players)
      .filter((p) => p.clubId === club.id)
      .reduce((sum, p) => sum + p.wage, 0);
    if (clubWageBill + bump > club.wageBudget) {
      act.needsManagerFollowUp = true;
      act.outcomeNote = t(
        `⚠️ 周薪预算告警：按对方要求续约 ${player.name}（预计加薪 +${formatWage(bump)}）将突破俱乐部周薪上限（${formatWage(club.wageBudget)}），请主教练亲自权衡！`,
        `⚠️ Wage Budget Alert: Renewing ${playerEn} (+${formatWage(bump)}) would breach the wage cap (${formatWage(club.wageBudget)}). Manager review required.`
      );
      return { ok: true, message: act.outcomeNote, openPlayerId: player.id };
    }
    if (rng() < successChance) {
      player.wage += bump;
      player.contractEndSeason = Math.max(player.contractEndSeason + 2, state.season + 3);
      player.morale = clamp(player.morale + 6, 0, 100);
      act.outcomeNote = t(
        `✅ ${staff?.name ?? '体育总监'} 成功谈妥：${player.name} 已续约至 ${player.contractEndSeason} 年，周薪温和上调至 ${formatWage(player.wage)}。`,
        `✅ ${staff?.name ?? 'Director of Football'} closed the deal: ${playerEn} renewed until ${player.contractEndSeason} on ${formatWage(player.wage)}.`
      );
      return { ok: true, message: act.outcomeNote };
    }

    // Deadlock: escalate back to Manager!
    act.needsManagerFollowUp = true;
    act.outcomeNote = t(
      `⚠️ 总监洽谈受阻：${player.name} 经纪人认为总监提出的报价诚意不足，要求必须与主教练 ${state.manager.name} 亲自沟通核心战术承诺才肯续约！`,
      `⚠️ Talks stalled: ${playerEn}'s agent rejected the DoF's terms and requested a direct conversation with ${state.manager.name} about his role before signing.`
    );
    pushTemplatedNews(state, {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `🚨 委派遇阻：${player.name} 续约须主教练亲自出面`,
        `🚨 Escalation: ${playerEn} Renewal Needs Manager Intervention`
      ),
      subtitle: t(
        `${staff?.name ?? '体育总监'} 上报谈判陷入僵局`,
        `${staff?.name ?? 'Director of Football'} reports talks hit a deadlock`
      ),
      senderName: staff?.name ?? t(`${club.shortName} 体育总监`, `${clubShortEn} Director of Football`),
      senderRole: t('紧急事务上报', 'Urgent Escalation'),
      body: t(
        `按照您的授权，我已与 ${player.name} 的经纪团队进行了两轮沟通，但对方坚决拒绝在原有周薪架构内让步，并明确表示希望主教练亲自承诺其未来核心角色。请您亲自介入谈判！`,
        `I held two rounds of talks with ${playerEn}'s representatives, but they refused to compromise within our current wage band and want direct assurances from you regarding his future role. Please step in.`
      ),
      relatedClubIds: [club.id],
      relatedPlayerIds: [player.id],
      category: 'contract',
      importance: 'breaking',
      read: false
    });
    return { ok: true, message: act.outcomeNote, openPlayerId: player.id };
  }

  if (act.taskType === 'dof_transfer_target' && player) {
    state.shortlistedPlayerIds ??= [];
    if (!state.shortlistedPlayerIds.includes(player.id)) {
      state.shortlistedPlayerIds.unshift(player.id);
    }
    const scoutBonus = staff ? clamp(Math.round((staff.attributes.judging + staff.attributes.motivating) * 1.4), 22, 48) : 28;
    player.scoutProgress = clamp(player.scoutProgress + scoutBonus, 0, 100);
    if (player.scoutProgress >= 100) {
      state.scoutReports ??= [];
      const rep = evaluatePlayerScoutReport(state, player);
      state.scoutReports = [rep, ...state.scoutReports.filter((r) => r.playerId !== player.id)].slice(0, 80);
    }
    const seller = player.clubId ? state.clubs[player.clubId] : null;
    if (seller && seller.reputation >= club.reputation + 4) {
      act.needsManagerFollowUp = true;
      act.outcomeNote = t(
        `⚠️ 总监已将 ${player.name} 加入关注名单（${scoutKnowledgeLabel(player.scoutProgress)}），但 ${seller.shortName} 要价强硬，后续须由主教练亲自发起正式谈判！`,
        `⚠️ ${playerEn} has been shortlisted (${scoutKnowledgeLabel(player.scoutProgress)}), but ${displayClubName(seller, true, 'en')} are holding firm. Direct manager talks will be needed.`
      );
      return { ok: true, message: act.outcomeNote, openPlayerId: player.id };
    }
    act.outcomeNote = t(
      `✅ ${staff?.name ?? '体育总监'} 已完成初步询价并将 ${player.name} 纳入关注名单（${scoutKnowledgeLabel(player.scoutProgress)}）。`,
      `✅ ${staff?.name ?? 'Director of Football'} completed an initial enquiry and shortlisted ${playerEn} (${scoutKnowledgeLabel(player.scoutProgress)}).`
    );
    return { ok: true, message: act.outcomeNote };
  }

  if (act.taskType === 'scout_gem_discovery' && player) {
    const res = assignScout(state, player.id);
    if (res.ok) {
      player.scoutProgress = clamp(player.scoutProgress + 25, 0, 100);
      if (player.scoutProgress >= 100) {
        state.scoutReports ??= [];
        const rep = evaluatePlayerScoutReport(state, player);
        state.scoutReports = [rep, ...state.scoutReports.filter((r) => r.playerId !== player.id)].slice(0, 80);
      }
      act.outcomeNote = t(
        `✅ ${staff?.name ?? '首席球探'} 已抽调专员启动全天候追踪，${scoutKnowledgeLabel(player.scoutProgress)}。`,
        `✅ ${staff?.name ?? 'Chief Scout'} dispatched a scout for priority tracking; ${scoutKnowledgeLabel(player.scoutProgress)}.`
      );
      return { ok: true, message: act.outcomeNote };
    }
    act.needsManagerFollowUp = true;
    act.outcomeNote = t(
      `⚠️ 球探组满员遇阻：${res.message} 请主教练决定先调整考察名额或升级球探网络。`,
      `⚠️ Scouting slots full: ${res.message} Please adjust active assignments or upgrade your scouting network.`
    );
    return { ok: false, message: act.outcomeNote };
  }

  if (act.taskType === 'physio_injury_risk' && player) {
    const care = applyMedicalTreatment(state, player.id, 'physio_care');
    const light = toggleMedicalLightLoad(state, player.id, true);
    if (!care.ok && !light.ok) {
      act.needsManagerFollowUp = true;
      act.outcomeNote = t(
        `⚠️ 医疗提示：${care.message}，仍存在带伤出战风险，请主教练亲自权衡轮休或用兵。`,
        `⚠️ Medical Note: ${care.message} Injury risk remains — please decide whether to rest or select him.`
      );
      return { ok: false, message: act.outcomeNote };
    }
    act.outcomeNote = t(
      `✅ 医疗团队已为 ${player.name} 落实加强物理理疗与7日训练减负保护。`,
      `✅ Medical staff arranged intensive physio and a 7-day light-load plan for ${playerEn}.`
    );
    return { ok: true, message: act.outcomeNote };
  }

  if (act.taskType === 'analyst_tactical_prep') {
    const targetOpp = act.targetClubId ? state.clubs[act.targetClubId] : null;
    if (targetOpp && targetOpp.reputation >= club.reputation + 5) {
      club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 1, 0, 100);
      act.needsManagerFollowUp = true;
      act.outcomeNote = t(
        `⚠️ 分析室与助教已微调基础跑位，但面对 ${targetOpp.shortName} 这样顶级的对手，分析室无法替您决定核心阵型博弈，强烈建议主教练亲自进战术板针对部署！`,
        `⚠️ Basic movement drills completed, but against an elite side like ${displayClubName(targetOpp, true, 'en')}, please open the tactics board to set your match plan personally.`
      );
      return {
        ok: true,
        message: act.outcomeNote,
        navigateTab: { tab: 'tactics', subTab: 'board' }
      };
    }
    club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 2, 0, 100);
    club.teamCohesion = clamp(club.teamCohesion + 1, 0, 100);
    act.outcomeNote = t(
      `✅ ${staff?.name ?? '首席数据分析师'} 联合助教完成针对性演练，球队体系${familiarityLabel(club.tacticalFamiliarity)}。`,
      `✅ ${staff?.name ?? 'Chief Analyst'} completed targeted prep with the assistant; the system is ${familiarityLabel(club.tacticalFamiliarity)}.`
    );
    return { ok: true, message: act.outcomeNote };
  }

  return { ok: true, message: t('职员事务已确认执行', 'Staff action completed.') };
}

export function applyMedicalTreatment(
  state: GameState,
  playerId: string,
  mode: 'physio_care' | 'rest_rehab'
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player || player.clubId !== club.id) {
    return {
      ok: false,
      message: t('只能对本俱乐部球员执行医疗方案', 'Medical treatments can only be applied to your own players.')
    };
  }
  const playerEn = displayPlayerName(player, 'en');
  if (player.lastMedicalCareDate && addDays(player.lastMedicalCareDate, 6) > state.currentDate) {
    return {
      ok: false,
      message: t(
        `${player.name} 近7日内已接受过强化理疗，过度干预无额外疗效（上次：${player.lastMedicalCareDate}）。`,
        `${playerEn} already received intensive treatment within the last 7 days (last: ${player.lastMedicalCareDate}).`
      )
    };
  }

  const bonuses = getClubStaffBonuses(state, club.id);
  const cost = mode === 'physio_care' ? 80_000 : 35_000;
  if (club.budgetPools && club.budgetPools.medicalFund >= cost) {
    club.budgetPools.medicalFund -= cost;
  } else if (club.balance >= cost) {
    club.balance -= cost;
  } else {
    return {
      ok: false,
      message: t(
        '医疗中心经费及现金余额不足以支付本次特需理疗方案',
        'Insufficient medical fund and club balance for this treatment.'
      )
    };
  }

  player.lastMedicalCareDate = state.currentDate;
  if (player.injuryDays > 0) {
    const cut = mode === 'physio_care' ? clamp(Math.round(2 + bonuses.recoverySpeedBonus * 6), 2, 5) : 1;
    player.injuryDays = Math.max(1, player.injuryDays - cut);
    player.injuryWeeks = Math.ceil(player.injuryDays / 7);
    player.morale = clamp(player.morale + 5, 0, 100);
    return {
      ok: true,
      message: t(
        `医疗团队为 ${player.name} 实施「${mode === 'physio_care' ? '强化物理理疗' : '水疗心理疏导'}」，预计康复周期缩短 ${cut} 天（剩 ${player.injuryDays} 天）。`,
        `Medical staff administered ${mode === 'physio_care' ? 'intensive physio' : 'hydrotherapy & rehab'} for ${playerEn}, cutting recovery by ${cut} day(s) (${player.injuryDays} left).`
      )
    };
  }

  const fitGain = mode === 'physio_care' ? clamp(Math.round(5 + bonuses.fitnessRecoveryBonus), 5, 10) : 4;
  player.fitness = clamp(player.fitness + fitGain, 0, 100);
  player.morale = clamp(player.morale + 4, 0, 100);
  return {
    ok: true,
    message: t(
      `已对 ${player.name} 完成赛前疲劳恢复理疗，他现在${fitnessLabel(player.fitness)}。`,
      `Completed pre-match recovery treatment for ${playerEn}; he is now ${fitnessLabel(player.fitness)}.`
    )
  };
}

export function toggleMedicalLightLoad(
  state: GameState,
  playerId: string,
  forceEnable?: boolean
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player || player.clubId !== club.id) {
    return { ok: false, message: t('未找到本队对应球员', 'Player not found in your squad.') };
  }
  const playerEn = displayPlayerName(player, 'en');
  const active = Boolean(player.medicalLightLoadUntil && player.medicalLightLoadUntil >= state.currentDate);
  const enable = forceEnable !== undefined ? forceEnable : !active;
  if (enable) {
    player.medicalLightLoadUntil = addDays(state.currentDate, 7);
    player.fitness = clamp(player.fitness + 2, 0, 100);
    return {
      ok: true,
      message: t(
        `已将 ${player.name} 设为 7 日训练减负保护（至 ${player.medicalLightLoadUntil}），大幅降低训练拉伤风险。`,
        `Set ${playerEn} to 7-day light training load (until ${player.medicalLightLoadUntil}) to sharply lower injury risk.`
      )
    };
  }
  player.medicalLightLoadUntil = undefined;
  return {
    ok: true,
    message: t(
      `已解除 ${player.name} 的保护性减负，恢复正常全强度合练。`,
      `Cleared ${playerEn} from light training load — back to full squad sessions.`
    )
  };
}
