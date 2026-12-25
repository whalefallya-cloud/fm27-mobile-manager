import type {
  Club,
  Fixture,
  GameState,
  NewsItem,
  StaffActionPrompt,
  StaffMember,
  StaffRole
} from '../types/game';
import { addDays, clamp, formatMoney, formatWage, positionLabel, randInt, uid } from './utils';
import { areArchRivals } from './rivalryAndAgentEngine';
import { evaluatePlayerScoutReport } from './scoutingEngine';
import { getClubStaffBonuses } from './staffEngine';
import { assignScout } from './seasonEngine';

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
  const dofName = dof?.name ?? `${club.shortName} 体育总监`;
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
    return {
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: `💼 体育总监简报：${expiring.name} 合同进入关键续约窗口`,
      subtitle: `${dofName} 请求确认：先行委派总监磋商续约，或由主教练亲自定夺`,
      senderName: dofName,
      senderRole: '体育/足球总监',
      body: `${expiring.name}（${expiring.age}岁，当前周薪 ${formatWage(expiring.wage)}）合约将于 ${expiring.contractEndSeason} 年到期。为避免球员进入合同年身价贬损或遭豪门免签挖角，建议尽早展开续约谈判。`,
      paragraphs: [
        `您可以选择先委派我以俱乐部常规结构尝试压薪续约；若对方经纪团队在薪资或核心定位上态度强硬、超出总监权限范围，我会第一时间向您汇报，再由主教练亲自出面拍板。`
      ],
      relatedClubIds: [club.id],
      relatedPlayerIds: [expiring.id],
      category: 'staff',
      read: false,
      actionTab: 'tactics',
      actionSubTab: 'staff',
      actionLabel: '查看职员与委派台',
      staffAction: {
        taskType: 'dof_contract_renewal',
        targetPlayerId: expiring.id,
        assignedStaffId: dof?.id,
        options: [
          {
            id: 'delegate_dof',
            label: `委派体育总监 ${dofName} 先期推进续约`,
            kind: 'delegate',
            staffRole: 'director_of_football',
            summaryHint: '总监按合理薪资方案先行试探；若对方要价过高则升级回主教练亲谈'
          },
          {
            id: 'manager_direct',
            label: '无需总监试探 · 主教练亲自打开谈判桌',
            kind: 'manager_direct',
            summaryHint: '直接跳转至球员档案亲自拟定周薪与合同年限'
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
  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `💼 体育总监市场提案：可重点评估 ${target.name} 引援窗口`,
    subtitle: `${dofName} 已与对方经纪人建立初步沟通通道`,
    senderName: dofName,
    senderRole: '体育/足球总监',
    body: `结合我队本赛季多线轮换预算（可用转会费 ${formatMoney(club.transferBudget)}），${seller?.shortName ?? ''} 阵中的 ${target.name}（${target.age}岁，${positionLabel(target.position)}，估值 ${formatMoney(target.marketValue)}）具备较高性价比操作空间。`,
    paragraphs: [
      `若您点头授权，我可先行接洽对方体育总监摸底心理底价并将球员锁定至关注清单；若谈判条件棘手，再请主教练您亲自拨通电话拍板。`
    ],
    relatedClubIds: seller ? [club.id, seller.id] : [club.id],
    relatedPlayerIds: [target.id],
    category: 'staff',
    read: false,
    actionTab: 'transfers',
    actionSubTab: 'market',
    actionLabel: '前往转会市场查看',
    staffAction: {
      taskType: 'dof_transfer_target',
      targetPlayerId: target.id,
      targetClubId: seller?.id,
      assignedStaffId: dof?.id,
      options: [
        {
          id: 'delegate_dof_scout',
          label: `委派体育总监 ${dofName} 先行摸底询价并加关注`,
          kind: 'delegate',
          staffRole: 'director_of_football',
          summaryHint: '由总监先探明转会意向并加入关注清单；遇阻将提醒主帅介入'
        },
        {
          id: 'manager_direct',
          label: '主教练亲自查阅球员档案评估',
          kind: 'manager_direct',
          summaryHint: '直接打开球员详情，自行决策考察或报价'
        }
      ]
    }
  };
}

function buildChiefScoutDispatch(state: GameState, club: Club): NewsItem | null {
  const chiefScout = findStaffByRole(state, club.id, ['chief_scout', 'scout']);
  const scoutName = chiefScout?.name ?? `${club.shortName} 首席球探`;

  const alreadyQueued = new Set(state.scoutAssignments.map((s) => s.playerId));
  // Rank by visible CA + age upside + noisy scout-eye heuristic (never leak exact hidden PA!)
  const scoutSkill = chiefScout?.attributes.judging ?? 10;
  const noiseRange = Math.max(6, 26 - scoutSkill);
  const candidates = Object.values(state.players)
    .filter(
      (p) =>
        p.clubId !== club.id &&
        !p.isYouth &&
        p.scoutProgress < 100 &&
        !alreadyQueued.has(p.id) &&
        (!p.clubId || !areArchRivals(state.clubs, club.id, p.clubId)) &&
        p.age <= 25 &&
        p.ca >= 125
    )
    .map((p) => {
      const approxScore =
        p.ca + (25 - p.age) * 3.5 + (Math.random() - 0.5) * noiseRange * 2;
      return { p, approxScore };
    })
    .sort((a, b) => b.approxScore - a.approxScore)
    .map((x) => x.p);

  const pick = candidates[randInt(0, Math.min(11, Math.max(0, candidates.length - 1)))];
  if (!pick) return null;
  const seller = pick.clubId ? state.clubs[pick.clubId] : null;

  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: `🔭 首席球探专线情报：建议重点追踪 ${pick.name}`,
    subtitle: `${scoutName} 发现高潜力年轻考察目标`,
    senderName: scoutName,
    senderRole: '首席球探办公室',
    body: `外派球探网络近期留意到效力于 ${seller?.name ?? '自由身'} 的 ${pick.age} 岁${positionLabel(pick.position)} ${pick.name}（市场参考估值 ${formatMoney(pick.marketValue)}）。目前档案尚处球探迷雾阶段（了解度 ${pick.scoutProgress}%），但多名资深球探对其球场意识与跑动覆盖评价极高。`,
    paragraphs: [
      `主教练，您可委派球探组立即将其列为最高优先级深度跟踪，解锁精准能力/潜力并产出深度推荐评级报告；也可直接先纳入关注列表备用。`
    ],
    relatedClubIds: seller ? [seller.id] : [club.id],
    relatedPlayerIds: [pick.id],
    category: 'scouting',
    read: false,
    actionTab: 'transfers',
    actionSubTab: 'scouting',
    actionLabel: '打开球探推荐中心',
    staffAction: {
      taskType: 'scout_gem_discovery',
      targetPlayerId: pick.id,
      assignedStaffId: chiefScout?.id,
      options: [
        {
          id: 'delegate_scout',
          label: `委派首席球探 ${scoutName} 立刻派遣专员跟踪`,
          kind: 'delegate',
          staffRole: 'chief_scout',
          summaryHint: '自动纳入考察队列并大幅推进初始档案掌握度'
        },
        {
          id: 'manager_shortlist',
          label: '暂不占考察名额 · 加入关注名单并查看',
          kind: 'manager_direct',
          summaryHint: '收入关注名单后由主教练随时调阅'
        }
      ]
    }
  };
}

function buildHeadPhysioDispatch(state: GameState, club: Club): NewsItem | null {
  const headPhysio = findStaffByRole(state, club.id, ['head_physio', 'physio']);
  const physioName = headPhysio?.name ?? `${club.shortName} 首席队医`;

  const squad = Object.values(state.players).filter((p) => p.clubId === club.id && !p.isYouth);
  const injured = squad.filter((p) => p.injuryDays > 0).sort((a, b) => b.injuryDays - a.injuryDays);
  const highRisk = squad
    .filter((p) => p.injuryDays === 0 && (p.fitness < 84 || (p.injuryProneness ?? 5) >= 13))
    .sort((a, b) => a.fitness - b.fitness);

  const focus = injured[0] ?? highRisk[0] ?? [...squad].sort((a, b) => b.ca - a.ca)[0];
  if (!focus) return null;

  const isInjured = focus.injuryDays > 0;
  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: isInjured
      ? `🏥 首席队医伤情简报：${focus.name} 康复疗程评估`
      : `🏥 首席队医负荷预警：${focus.name} 体能/肌肉疲劳提示`,
    subtitle: `${physioName} 提请确认医疗干预与训练减负方案`,
    senderName: physioName,
    senderRole: '运动医学中心首席队医',
    body: isInjured
      ? `${focus.name} 目前因「${focus.injuryType ?? '肌肉拉伤'}」处于恢复期，预计仍需休养 ${focus.injuryDays} 天。目前医疗组已拟定加强物理理疗与低温恢复方案。`
      : `本轮身体监测显示，${focus.name} 当前体能为 ${focus.fitness}%${(focus.injuryProneness ?? 5) >= 13 ? '，且肌肉反复劳损风险偏高' : ''}。建议尽早启动运动康复中心减负理疗，防止连场高强度对抗诱发拉伤。`,
    paragraphs: [
      `若您委派医疗团队全权执行保守理疗与7日训练减负，我们将自动统筹恢复周期；若逢关键硬仗必须带风险出战，建议前往医学中心由您亲自裁夺。`
    ],
    relatedClubIds: [club.id],
    relatedPlayerIds: [focus.id],
    category: 'injury',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'medical',
    actionLabel: '进入球队医学中心',
    staffAction: {
      taskType: 'physio_injury_risk',
      targetPlayerId: focus.id,
      assignedStaffId: headPhysio?.id,
      options: [
        {
          id: 'delegate_physio',
          label: `委派首席队医 ${physioName} 执行理疗与保护性减负`,
          kind: 'delegate',
          staffRole: 'head_physio',
          summaryHint: '由医疗团队落实物理治疗并开启7日低负荷保护'
        },
        {
          id: 'manager_medical',
          label: '前往医学中心亲自调度伤病名单',
          kind: 'manager_direct',
          summaryHint: '进入球队医学中心统筹全部球员伤情与负荷'
        }
      ]
    }
  };
}

function buildChiefAnalystDispatch(state: GameState, club: Club): NewsItem | null {
  const analyst = findStaffByRole(state, club.id, ['analyst', 'assistant']);
  const analystName = analyst?.name ?? `${club.shortName} 首席数据分析师`;

  const nextFx = getUserNextOfficialFixture(state);
  if (nextFx) {
    const oppId = nextFx.homeClubId === club.id ? nextFx.awayClubId : nextFx.homeClubId;
    const opp = state.clubs[oppId];
    if (opp) {
      const oppTop = Object.values(state.players)
        .filter((p) => p.clubId === opp.id && !p.isYouth)
        .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.ca - a.ca)[0];
      return {
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: `📊 首席数据分析师赛前情报：拆解 ${opp.shortName} 攻防特征`,
        subtitle: `${analystName} 提交针对下轮（${nextFx.date}）对手的战术报告`,
        senderName: analystName,
        senderRole: '首席战术数据分析师',
        body: `下轮我们将对阵 ${opp.name}（声望 ${opp.reputation}，惯用 ${opp.tactics.formation} 阵型，倾向「${opp.tactics.mentality === 'gegenpress' ? '高位逼抢' : opp.tactics.mentality === 'attacking' ? '主攻压上' : opp.tactics.mentality === 'defensive' ? '低位反击' : '均衡控制'}」）。${oppTop ? `需重点限制其锋线核心 ${oppTop.name}（本季 ${oppTop.seasonStats.goals} 球）。` : ''}`,
        paragraphs: [
          `分析师团队已整理出压迫触发点与肋部防区微调方案。您可一键委派分析室联合助教提前演练针对性细节，或亲自进入战术板微调阵型站位。`
        ],
        relatedClubIds: [club.id, opp.id],
        relatedFixtureId: nextFx.id,
        category: 'analytics',
        read: false,
        actionTab: 'tactics',
        actionSubTab: 'board',
        actionLabel: '打开战术板查看',
        staffAction: {
          taskType: 'analyst_tactical_prep',
          targetClubId: opp.id,
          assignedStaffId: analyst?.id,
          options: [
            {
              id: 'delegate_analyst',
              label: `委派分析室 ${analystName} 与助教落实赛前战术演练`,
              kind: 'delegate',
              staffRole: 'analyst',
              summaryHint: '提升全队战术熟练度并针对性布置防守细节；若遇超强对手将提醒主帅亲调'
            },
            {
              id: 'manager_tactics',
              label: '进入战术板由主教练亲自调整站位与心态',
              kind: 'manager_direct',
              summaryHint: '跳转至拖拽战术板进行精细化人工布置'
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
    title: `📊 首席数据分析师季前评估：全队体能与战术成熟度报告`,
    subtitle: `${analystName} 汇总季前体能与阵型适应基准`,
    senderName: analystName,
    senderRole: '首席战术数据分析师',
    body: `截至目前，我队整体战术熟练度为 ${club.tacticalFamiliarity}%、团队默契度 ${club.teamCohesion}%。分析组已将这套 ${club.tactics.formation} 体系的跑动分配模型录入门户，随时可展开定向战术微调。`,
    relatedClubIds: [club.id],
    category: 'analytics',
    read: false,
    actionTab: 'tactics',
    actionSubTab: 'board',
    actionLabel: '打开战术板查看',
    staffAction: {
      taskType: 'analyst_tactical_prep',
      assignedStaffId: analyst?.id,
      options: [
        {
          id: 'delegate_analyst',
          label: `委派分析室 ${analystName} 自动校准日常战术模型`,
          kind: 'delegate',
          staffRole: 'analyst',
          summaryHint: '巩固全队战术熟练度与跑位衔接'
        },
        {
          id: 'manager_tactics',
          label: '主教练亲自进入战术板微调',
          kind: 'manager_direct',
          summaryHint: '打开拖拽战术板自行调配首发与心态'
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
    state.news.unshift(item);
  }
}

export function generateProactiveStaffDispatches(state: GameState): void {
  const club = state.clubs[state.userClubId];
  if (!club) return;

  // 1. Pre-match Chief Analyst report within 2 days of official match
  const nextFx = getUserNextOfficialFixture(state);
  if (
    nextFx &&
    nextFx.date <= addDays(state.currentDate, 2) &&
    !recentlyDispatched(state, 'analyst_tactical_prep', 3)
  ) {
    const aItem = buildChiefAnalystDispatch(state, club);
    if (aItem) state.news.unshift(aItem);
  }

  // 2. Head Physio check when players injured or fatigued every ~5 days
  const hasMedicalAlert = Object.values(state.players).some(
    (p) => p.clubId === club.id && !p.isYouth && (p.injuryDays > 0 || p.fitness < 78)
  );
  if (hasMedicalAlert && !recentlyDispatched(state, 'physio_injury_risk', 5)) {
    const pItem = buildHeadPhysioDispatch(state, club);
    if (pItem) state.news.unshift(pItem);
  }

  // 3. Chief Scout weekly proactive target discovery
  if (!recentlyDispatched(state, 'scout_gem_discovery', 6)) {
    const sItem = buildChiefScoutDispatch(state, club);
    if (sItem) state.news.unshift(sItem);
  }

  // 4. Director of Football weekly contract / transfer target report
  if (!recentlyDispatched(state, 'dof_contract_renewal', 7) && !recentlyDispatched(state, 'dof_transfer_target', 7)) {
    const dItem = buildDofDispatch(state, club);
    if (dItem) state.news.unshift(dItem);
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
    return { ok: false, message: '未找到该职员委派事项' };
  }
  const act = item.staffAction;
  if (act.resolvedIndex !== undefined) {
    return { ok: false, message: '该事务已确认处理完毕' };
  }
  const opt = act.options[optionIndex];
  if (!opt) return { ok: false, message: '无效的操作选项' };

  act.resolvedIndex = optionIndex;
  item.read = true;

  const club = state.clubs[state.userClubId];
  const player = act.targetPlayerId ? state.players[act.targetPlayerId] : undefined;
  const staff = act.assignedStaffId ? state.staff[act.assignedStaffId] : undefined;

  if (opt.kind === 'manager_direct') {
    act.outcomeNote = '您已决定跳过前期委派，交由主教练本人直接跟进。';
    if (act.taskType === 'scout_gem_discovery' && player) {
      state.shortlistedPlayerIds ??= [];
      if (!state.shortlistedPlayerIds.includes(player.id)) {
        state.shortlistedPlayerIds.unshift(player.id);
      }
      return {
        ok: true,
        message: `已将 ${player.name} 加入转会关注清单，可直接查看档案`,
        openPlayerId: player.id
      };
    }
    if ((act.taskType === 'dof_contract_renewal' || act.taskType === 'dof_transfer_target') && player) {
      return {
        ok: true,
        message: `正在打开 ${player.name} 个人档案供您亲自谈判`,
        openPlayerId: player.id
      };
    }
    if (act.taskType === 'physio_injury_risk') {
      return {
        ok: true,
        message: '已为您定位至球队医学中心',
        navigateTab: { tab: 'tactics', subTab: 'medical' }
      };
    }
    return {
      ok: true,
      message: '已为您切换至拖拽战术板亲自部署',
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
      act.outcomeNote = `⚠️ 周薪预算告警：按对方要求续约 ${player.name}（预计加薪 +${formatWage(bump)}）将突破俱乐部周薪上限（${formatWage(club.wageBudget)}），请主教练亲自权衡！`;
      return { ok: true, message: act.outcomeNote, openPlayerId: player.id };
    }
    if (Math.random() < successChance) {
      player.wage += bump;
      player.contractEndSeason = Math.max(player.contractEndSeason + 2, state.season + 3);
      player.morale = clamp(player.morale + 6, 0, 100);
      act.outcomeNote = `✅ ${staff?.name ?? '体育总监'} 成功谈妥：${player.name} 已续约至 ${player.contractEndSeason} 年，周薪温和上调至 ${formatWage(player.wage)}。`;
      return { ok: true, message: act.outcomeNote };
    }

    // Deadlock: escalate back to Manager!
    act.needsManagerFollowUp = true;
    act.outcomeNote = `⚠️ 总监洽谈受阻：${player.name} 经纪人认为总监提出的报价诚意不足，要求必须与主教练 ${state.manager.name} 亲自沟通核心战术承诺才肯续约！`;
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: `🚨 委派遇阻：${player.name} 续约须主教练亲自出面`,
      subtitle: `${staff?.name ?? '体育总监'} 上报谈判陷入僵局`,
      senderName: staff?.name ?? `${club.shortName} 体育总监`,
      senderRole: '紧急事务上报',
      body: `按照您的授权，我已与 ${player.name} 的经纪团队进行了两轮沟通，但对方坚决拒绝在原有周薪架构内让步，并明确表示希望主教练亲自承诺其未来核心角色。请您亲自介入谈判！`,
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
      act.outcomeNote = `⚠️ 总监已将 ${player.name} 加关注并推进了解度至 ${player.scoutProgress}% ，但 ${seller.shortName} 要价强硬，后续须由主教练亲自发起正式谈判！`;
      return { ok: true, message: act.outcomeNote, openPlayerId: player.id };
    }
    act.outcomeNote = `✅ ${staff?.name ?? '体育总监'} 已完成初步询价并将 ${player.name} 纳入关注名单（档案了解度提升至 ${player.scoutProgress}%）。`;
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
      act.outcomeNote = `✅ ${staff?.name ?? '首席球探'} 已抽调专员启动全天候追踪，初步档案已提速至 ${player.scoutProgress}%。`;
      return { ok: true, message: act.outcomeNote };
    }
    act.needsManagerFollowUp = true;
    act.outcomeNote = `⚠️ 球探组满员遇阻：${res.message} 请主教练决定先调整考察名额或升级球探网络。`;
    return { ok: false, message: act.outcomeNote };
  }

  if (act.taskType === 'physio_injury_risk' && player) {
    const care = applyMedicalTreatment(state, player.id, 'physio_care');
    const light = toggleMedicalLightLoad(state, player.id, true);
    if (!care.ok && !light.ok) {
      act.needsManagerFollowUp = true;
      act.outcomeNote = `⚠️ 医疗提示：${care.message}，仍存在带伤出战风险，请主教练亲自权衡轮休或用兵。`;
      return { ok: false, message: act.outcomeNote };
    }
    act.outcomeNote = `✅ 医疗团队已为 ${player.name} 落实加强物理理疗与7日训练减负保护。`;
    return { ok: true, message: act.outcomeNote };
  }

  if (act.taskType === 'analyst_tactical_prep') {
    const targetOpp = act.targetClubId ? state.clubs[act.targetClubId] : null;
    if (targetOpp && targetOpp.reputation >= club.reputation + 5) {
      club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 1, 0, 100);
      act.needsManagerFollowUp = true;
      act.outcomeNote = `⚠️ 分析室与助教已微调基础跑位（熟练度 +1%），但面对 ${targetOpp.shortName} 这样顶级的对手，分析室无法替您决定核心阵型博弈，强烈建议主教练亲自进战术板针对部署！`;
      return {
        ok: true,
        message: act.outcomeNote,
        navigateTab: { tab: 'tactics', subTab: 'board' }
      };
    }
    club.tacticalFamiliarity = clamp(club.tacticalFamiliarity + 2, 0, 100);
    club.teamCohesion = clamp(club.teamCohesion + 1, 0, 100);
    act.outcomeNote = `✅ ${staff?.name ?? '首席数据分析师'} 联合助教完成针对性演练（战术熟练度 +2%，团队默契度 +1%）。`;
    return { ok: true, message: act.outcomeNote };
  }

  return { ok: true, message: '职员事务已确认执行' };
}

export function applyMedicalTreatment(
  state: GameState,
  playerId: string,
  mode: 'physio_care' | 'rest_rehab'
): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player || player.clubId !== club.id) {
    return { ok: false, message: '只能对本俱乐部球员执行医疗方案' };
  }
  if (player.lastMedicalCareDate && addDays(player.lastMedicalCareDate, 6) > state.currentDate) {
    return {
      ok: false,
      message: `${player.name} 近7日内已接受过强化理疗，过度干预无额外疗效（上次：${player.lastMedicalCareDate}）。`
    };
  }

  const bonuses = getClubStaffBonuses(state, club.id);
  const cost = mode === 'physio_care' ? 80_000 : 35_000;
  if (club.budgetPools && club.budgetPools.medicalFund >= cost) {
    club.budgetPools.medicalFund -= cost;
  } else if (club.balance >= cost) {
    club.balance -= cost;
  } else {
    return { ok: false, message: '医疗中心经费及现金余额不足以支付本次特需理疗方案' };
  }

  player.lastMedicalCareDate = state.currentDate;
  if (player.injuryDays > 0) {
    const cut = mode === 'physio_care' ? clamp(Math.round(2 + bonuses.recoverySpeedBonus * 6), 2, 5) : 1;
    player.injuryDays = Math.max(1, player.injuryDays - cut);
    player.injuryWeeks = Math.ceil(player.injuryDays / 7);
    player.morale = clamp(player.morale + 5, 0, 100);
    return {
      ok: true,
      message: `医疗团队为 ${player.name} 实施「${mode === 'physio_care' ? '强化物理理疗' : '水疗心理疏导'}」，预计康复周期缩短 ${cut} 天（剩 ${player.injuryDays} 天）。`
    };
  }

  const fitGain = mode === 'physio_care' ? clamp(Math.round(5 + bonuses.fitnessRecoveryBonus), 5, 10) : 4;
  player.fitness = clamp(player.fitness + fitGain, 0, 100);
  player.morale = clamp(player.morale + 4, 0, 100);
  return {
    ok: true,
    message: `已对 ${player.name} 完成赛前疲劳恢复理疗（体能 +${fitGain}%，士气 +4%）。`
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
    return { ok: false, message: '未找到本队对应球员' };
  }
  const active = Boolean(player.medicalLightLoadUntil && player.medicalLightLoadUntil >= state.currentDate);
  const enable = forceEnable !== undefined ? forceEnable : !active;
  if (enable) {
    player.medicalLightLoadUntil = addDays(state.currentDate, 7);
    player.fitness = clamp(player.fitness + 2, 0, 100);
    return {
      ok: true,
      message: `已将 ${player.name} 设为 7 日训练减负保护（至 ${player.medicalLightLoadUntil}），大幅降低训练拉伤风险。`
    };
  }
  player.medicalLightLoadUntil = undefined;
  return {
    ok: true,
    message: `已解除 ${player.name} 的保护性减负，恢复正常全强度合练。`
  };
}
