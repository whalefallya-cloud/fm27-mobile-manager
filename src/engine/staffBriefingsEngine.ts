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
import { displayClubName, displayPlayerName, t } from '../i18n';
import { POSITION_EN } from '../i18n/gameLabels';
import { addDays, clamp, formatMoney, formatWage, positionLabel, randInt, uid } from './utils';
import { areArchRivals } from './rivalryAndAgentEngine';
import { evaluatePlayerScoutReport } from './scoutingEngine';
import { getClubStaffBonuses } from './staffEngine';
import { assignScout } from './seasonEngine';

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
        `💼 体育总监简报：${expiring.name} 合同进入关键续约窗口`,
        `💼 DoF Briefing: ${expEn} Enters Crucial Renewal Window`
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
      paragraphs: [
        t(
          `您可以选择先委派我以俱乐部常规结构尝试压薪续约；若对方经纪团队在薪资或核心定位上态度强硬、超出总监权限范围，我会第一时间向您汇报，再由主教练亲自出面拍板。`,
          `You can delegate me to test the waters within our standard wage structure. If his camp pushes too hard on salary or squad status, I will escalate straight back to you to step in.`
        )
      ],
      relatedClubIds: [club.id],
      relatedPlayerIds: [expiring.id],
      category: 'staff',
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
      `💼 体育总监市场提案：可重点评估 ${target.name} 引援窗口`,
      `💼 DoF Market Proposal: Evaluate ${targetEn} Move`
    ),
    subtitle: t(
      `${dofName} 已与对方经纪人建立初步沟通通道`,
      `${dofName} has opened initial contact with the player's agent`
    ),
    senderName: dofName,
    senderRole: t('体育/足球总监', 'Director of Football'),
    body: t(
      `结合我队本赛季多线轮换预算（可用转会费 ${formatMoney(club.transferBudget)}），${seller?.shortName ?? ''} 阵中的 ${target.name}（${target.age}岁，${positionLabel(target.position)}，估值 ${formatMoney(target.marketValue)}）具备较高性价比操作空间。`,
      `With our current transfer budget of ${formatMoney(club.transferBudget)}, ${targetEn} (${target.age}, ${POSITION_EN[target.position]}, valued at ${formatMoney(target.marketValue)})${sellerShortEn ? ` at ${sellerShortEn}` : ''} looks like a strong value target to deepen our rotation.`
    ),
    paragraphs: [
      t(
        `若您点头授权，我可先行接洽对方体育总监摸底心理底价并将球员锁定至关注清单；若谈判条件棘手，再请主教练您亲自拨通电话拍板。`,
        `With your go-ahead, I can sound out their director on an asking price and add him to our shortlist. If terms get tough, I will bring it back to you.`
      )
    ],
    relatedClubIds: seller ? [club.id, seller.id] : [club.id],
    relatedPlayerIds: [target.id],
    category: 'staff',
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
  const scoutName = chiefScout?.name ?? t(`${club.shortName} 首席球探`, `${clubShortEn} Chief Scout`);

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
  const pickEn = displayPlayerName(pick, 'en');
  const sellerEn = seller ? displayClubName(seller, false, 'en') : 'Free Agent';

  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `🔭 首席球探专线情报：建议重点追踪 ${pick.name}`,
      `🔭 Chief Scout Tip: Priority Tracking on ${pickEn}`
    ),
    subtitle: t(
      `${scoutName} 发现高潜力年轻考察目标`,
      `${scoutName} flagged a high-upside young target`
    ),
    senderName: scoutName,
    senderRole: t('首席球探办公室', 'Chief Scout Office'),
    body: t(
      `外派球探网络近期留意到效力于 ${seller?.name ?? '自由身'} 的 ${pick.age} 岁${positionLabel(pick.position)} ${pick.name}（市场参考估值 ${formatMoney(pick.marketValue)}）。目前档案尚处球探迷雾阶段（了解度 ${pick.scoutProgress}%），但多名资深球探对其球场意识与跑动覆盖评价极高。`,
      `Our scouting network recently flagged ${pick.age}-year-old ${posWordEn(pick.position)} ${pickEn} (${sellerEn}, estimated value ${formatMoney(pick.marketValue)}). Knowledge is currently at ${pick.scoutProgress}%, but several senior scouts rate his awareness and work rate very highly.`
    ),
    paragraphs: [
      t(
        `主教练，您可委派球探组立即将其列为最高优先级深度跟踪，解锁精准能力/潜力并产出深度推荐评级报告；也可直接先纳入关注列表备用。`,
        `Boss, you can assign a scout immediately for priority coverage to reveal full attributes and a graded report, or simply add him to your shortlist for later.`
      )
    ],
    relatedClubIds: seller ? [seller.id] : [club.id],
    relatedPlayerIds: [pick.id],
    category: 'scouting',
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
  const injured = squad.filter((p) => p.injuryDays > 0).sort((a, b) => b.injuryDays - a.injuryDays);
  const highRisk = squad
    .filter((p) => p.injuryDays === 0 && (p.fitness < 84 || (p.injuryProneness ?? 5) >= 13))
    .sort((a, b) => a.fitness - b.fitness);

  const focus = injured[0] ?? highRisk[0] ?? [...squad].sort((a, b) => b.ca - a.ca)[0];
  if (!focus) return null;

  const isInjured = focus.injuryDays > 0;
  const focusEn = displayPlayerName(focus, 'en');
  return {
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: isInjured
      ? t(
          `🏥 首席队医伤情简报：${focus.name} 康复疗程评估`,
          `🏥 Medical Briefing: ${focusEn} Rehab Assessment`
        )
      : t(
          `🏥 首席队医负荷预警：${focus.name} 体能/肌肉疲劳提示`,
          `🏥 Load Alert: ${focusEn} Fatigue & Injury Risk`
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
          `本轮身体监测显示，${focus.name} 当前体能为 ${focus.fitness}%${(focus.injuryProneness ?? 5) >= 13 ? '，且肌肉反复劳损风险偏高' : ''}。建议尽早启动运动康复中心减负理疗，防止连场高强度对抗诱发拉伤。`,
          `Latest monitoring shows ${focusEn} is at ${focus.fitness}% fitness${(focus.injuryProneness ?? 5) >= 13 ? ' with elevated recurring strain risk' : ''}. We recommend early recovery physio and a lighter workload to prevent soft-tissue injury.`
        ),
    paragraphs: [
      t(
        `若您委派医疗团队全权执行保守理疗与7日训练减负，我们将自动统筹恢复周期；若逢关键硬仗必须带风险出战，建议前往医学中心由您亲自裁夺。`,
        `Delegate us to run intensive physio and a 7-day light-load plan automatically, or step into the Medical Centre yourself if a must-win fixture calls for a tougher decision.`
      )
    ],
    relatedClubIds: [club.id],
    relatedPlayerIds: [focus.id],
    category: 'injury',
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
  if (nextFx) {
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
          `下轮我们将对阵 ${opp.name}（声望 ${opp.reputation}，惯用 ${opp.tactics.formation} 阵型，倾向「${mentZh}」）。${oppTop ? `需重点限制其锋线核心 ${oppTop.name}（本季 ${oppTop.seasonStats.goals} 球）。` : ''}`,
          `Next up is ${oppEn} (reputation ${opp.reputation}, favoured ${opp.tactics.formation} shape, leaning toward ${mentEn}).${oppTop ? ` Watch out for key threat ${oppTopEn} (${oppTop.seasonStats.goals} goal(s) this season).` : ''}`
        ),
        paragraphs: [
          t(
            `分析师团队已整理出压迫触发点与肋部防区微调方案。您可一键委派分析室联合助教提前演练针对性细节，或亲自进入战术板微调阵型站位。`,
            `Our team has mapped pressing triggers and half-space adjustments. Delegate us to run focused drills with the assistant, or tweak the shape yourself on the tactics board.`
          )
        ],
        relatedClubIds: [club.id, opp.id],
        relatedFixtureId: nextFx.id,
        category: 'analytics',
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
      `截至目前，我队整体战术熟练度为 ${club.tacticalFamiliarity}%、团队默契度 ${club.teamCohesion}%。分析组已将这套 ${club.tactics.formation} 体系的跑动分配模型录入门户，随时可展开定向战术微调。`,
      `Tactical familiarity currently stands at ${club.tacticalFamiliarity}% with team cohesion at ${club.teamCohesion}%. Our running-load models for the ${club.tactics.formation} setup are ready for targeted fine-tuning.`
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
    if (Math.random() < successChance) {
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
    state.news.unshift({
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
        `⚠️ 总监已将 ${player.name} 加关注并推进了解度至 ${player.scoutProgress}% ，但 ${seller.shortName} 要价强硬，后续须由主教练亲自发起正式谈判！`,
        `⚠️ ${playerEn} has been shortlisted (knowledge ${player.scoutProgress}%), but ${displayClubName(seller, true, 'en')} are holding firm. Direct manager talks will be needed.`
      );
      return { ok: true, message: act.outcomeNote, openPlayerId: player.id };
    }
    act.outcomeNote = t(
      `✅ ${staff?.name ?? '体育总监'} 已完成初步询价并将 ${player.name} 纳入关注名单（档案了解度提升至 ${player.scoutProgress}%）。`,
      `✅ ${staff?.name ?? 'Director of Football'} completed an initial enquiry and shortlisted ${playerEn} (knowledge ${player.scoutProgress}%).`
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
        `✅ ${staff?.name ?? '首席球探'} 已抽调专员启动全天候追踪，初步档案已提速至 ${player.scoutProgress}%。`,
        `✅ ${staff?.name ?? 'Chief Scout'} dispatched a scout for priority tracking. Knowledge is now ${player.scoutProgress}%.`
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
        `⚠️ 分析室与助教已微调基础跑位（熟练度 +1%），但面对 ${targetOpp.shortName} 这样顶级的对手，分析室无法替您决定核心阵型博弈，强烈建议主教练亲自进战术板针对部署！`,
        `⚠️ Basic movement drills completed (familiarity +1%), but against an elite side like ${displayClubName(targetOpp, true, 'en')}, please open the tactics board to set your match plan personally.`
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
      `✅ ${staff?.name ?? '首席数据分析师'} 联合助教完成针对性演练（战术熟练度 +2%，团队默契度 +1%）。`,
      `✅ ${staff?.name ?? 'Chief Analyst'} completed targeted prep with the assistant (familiarity +2%, cohesion +1%).`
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
      `已对 ${player.name} 完成赛前疲劳恢复理疗（体能 +${fitGain}%，士气 +4%）。`,
      `Completed pre-match recovery treatment for ${playerEn} (fitness +${fitGain}%, morale +4%).`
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
