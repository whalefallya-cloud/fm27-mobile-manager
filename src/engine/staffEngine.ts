import type { GameState, StaffAttributes, StaffMember, StaffRole } from '../types/game';
import { clamp, formatMoney, formatWage, pickRandom, randInt, uid } from './utils';
import { displayClubName, isEnglish, t } from '../i18n';

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  director_of_football: '体育/足球总监',
  assistant: '助理教练',
  coach: '一线队教练',
  chief_scout: '首席球探',
  scout: '专职球探',
  fitness_coach: '体能教练',
  gk_coach: '守门员教练',
  youth_head: '青训主管',
  youth_coach: '青训梯队教练',
  head_physio: '首席队医',
  physio: '运动医疗队医',
  analyst: '首席数据分析师'
};

export const STAFF_ROLE_LABELS_EN: Record<StaffRole, string> = {
  director_of_football: 'Director of Football',
  assistant: 'Assistant Manager',
  coach: 'First-Team Coach',
  chief_scout: 'Chief Scout',
  scout: 'Scout',
  fitness_coach: 'Fitness Coach',
  gk_coach: 'Goalkeeper Coach',
  youth_head: 'Head of Youth Development',
  youth_coach: 'Youth Coach',
  head_physio: 'Head Physio',
  physio: 'Physio',
  analyst: 'Chief Analyst'
};

export const STAFF_ROLE_DESC: Record<StaffRole, string> = {
  director_of_football: '统筹转会谈判协助、核心球员续约、委派先期压价磋商与冗员处置建议',
  assistant: '统筹一线队战术理解度、临场激励、替补发布会委托与每日训练效果',
  coach: '协助主导日常技战术与新位置适应性训练，团队人数越多训练提效越稳',
  chief_scout: '制定全欧球探考察网络、每日提交高潜推荐情报并解锁潜力识别上限',
  scout: '补充全球球探考察人力，加快球员考察速度与月度选才发现率',
  fitness_coach: '提升赛后体能恢复速率，缓解双线作战密集赛程疲劳',
  gk_coach: '专项提升门将反应、站位与手控球综合属性',
  youth_head: '统筹青训学院发展路线，直接影响月度发掘与U18/U21新星上限',
  youth_coach: '带队指导 U21/U18 梯队比赛与训练，加速青年队球员CA成长',
  head_physio: '主持球队医学中心、提前预警高疲劳伤病风险并主导理疗康复方案',
  physio: '协助执行运动医学中心日常理疗与康复，显著降低伤停天数',
  analyst: '赛前提交对手弱点情报并支持一键联合助教微调针对性战术'
};

export const STAFF_ROLE_DESC_EN: Record<StaffRole, string> = {
  director_of_football: 'Assists with transfer negotiations, key renewals, preliminary fee bargaining, and surplus player sales.',
  assistant: 'Oversees first-team tactical familiarity, in-game motivation, delegated pressers, and daily training quality.',
  coach: 'Runs daily technical, tactical, and position-retraining sessions. Larger teams boost training efficiency.',
  chief_scout: 'Directs the European scouting network, files daily prospect briefings, and unlocks potential visibility.',
  scout: 'Expands global scouting capacity, accelerating report turnaround and monthly discovery rates.',
  fitness_coach: 'Speeds up post-match fitness recovery and softens fatigue during congested multi-competition schedules.',
  gk_coach: 'Develops goalkeeper reflexes, positioning, and handling attributes.',
  youth_head: 'Shapes academy development and raises the ceiling of monthly intakes and U18/U21 prospects.',
  youth_coach: 'Coaches U21/U18 matches and training to accelerate youth player CA development.',
  head_physio: 'Leads the medical department, flags fatigue injury risks early, and directs rehab plans.',
  physio: 'Supports daily physiotherapy and recovery protocols, cutting injury downtime.',
  analyst: 'Delivers pre-match opponent dossiers and supports targeted tactical adjustments with your assistant.'
};

export const STAFF_ROLE_CAPS: Record<StaffRole, number> = {
  director_of_football: 1,
  assistant: 1,
  coach: 3,
  chief_scout: 1,
  scout: 3,
  fitness_coach: 2,
  gk_coach: 2,
  youth_head: 1,
  youth_coach: 2,
  head_physio: 1,
  physio: 2,
  analyst: 2
};

export const MAX_CLUB_STAFF = 22;

const STAFF_NAMES_ZH = [
  '卡洛斯·奎罗斯', '米克尔·贝尔纳特', '鲁本·法里亚', '保罗·克莱门特',
  '史蒂夫·霍兰德', '朱塞佩·巴雷西', '马塞尔·布兰兹', '托马斯·格兰尼尔',
  '大卫·韦伯', '埃里克·拉姆齐', '佩普·林德斯', '安德烈·博阿斯',
  '克里斯·戴维斯', '约翰·海廷加', '阿尔伯特·斯图文伯格', '迈克·费兰',
  '加里·奥德里斯科尔', '安东尼奥·平图斯', '伊尼戈·多明格斯', '马尔科·内佩',
  '达维德·安切洛蒂', '胡安·卡洛斯·翁苏埃', '格雷厄姆·琼斯', '彼得·克劳维茨',
  '雷内·马里奇', '马尔科·罗斯纳', '弗朗切斯科·卡尔佐纳', '保罗·萨尔瓦多',
  '若昂·特拉良', '维托尔·布鲁诺', '蒂亚戈·门德斯', '路易斯·梅内塞斯',
  '斯蒂芬·弗里德利希', '克里斯托夫·弗罗因德', '拉尔夫·鲍曼', '海科·布彻',
  '罗伯托·桑佩里', '安东尼奥·加斯佩里', '马西莫·卡雷拉', '吉安卢卡·孔蒂',
  '丹尼尔·法尔克', '克里斯·休顿', '史蒂夫·库珀', '凯文·基恩',
  '亨里克·拉尔森', '托马斯·施密特', '约尔格·施马特克', '迈克尔·汉森',
  '朱利安·沃德', '保罗·米切尔', '蒂姆·施泰德滕', '丹·阿什沃斯',
  '李明哲', '陈志刚', '周海滨', '高洪波', '吴金贵', '徐正源',
  '郑智', '邵佳一', '范志毅', '孙继海', '李霄鹏', '于根伟',
  '让-吕克·瓦瑟', '克洛德·马凯莱莱', '维利·萨尼奥尔', '帕特里克·勒梅尔',
  '弗兰克·德波尔', '丹尼·布林德', '帕特里克·克鲁伊维特', '温特·阿隆',
  '塞尔吉奥·佩利西耶', '菲利波·隆巴多', '詹纳罗·加图索', '迭戈·马丁内斯',
  '哈维尔·阿吉雷', '加布里埃尔·米利托', '埃尔南·克雷斯波', '马塞洛·加拉多',
  '拉斐尔·贝尼特斯', '胡安·马努埃尔·利略', '多梅内克·托伦特', '劳尔·巴尔德斯'
];

const STAFF_NAMES_EN = [
  'Carlos Queiroz', 'Mikel Arteta', 'Rúben Faria', 'Paul Clement',
  'Steve Holland', 'Giuseppe Baresi', 'Marcel Brands', 'Thomas Grønnemark',
  'David Webb', 'Eric Ramsay', 'Pep Lijnders', 'André Boas',
  'Chris Davies', 'John Heitinga', 'Albert Stuivenberg', 'Mike Phelan',
  "Gary O'Driscoll", 'Antonio Pintus', 'Iñigo Dominguez', 'Marco Neppe',
  'Davide Ancelotti', 'Juan Carlos Unzué', 'Graham Jones', 'Peter Krawietz',
  'René Marić', 'Marco Rossi', 'Francesco Calzona', 'Paolo Salvador',
  'João Tralhão', 'Vítor Bruno', 'Tiago Mendes', 'Luís Menezes',
  'Stephan Freund', 'Christoph Freund', 'Ralph Hasenhüttl', 'Heiko Westermann',
  'Roberto Samperi', 'Antonio Gasperi', 'Massimo Carrera', 'Gianluca Conti',
  'Daniel Farke', 'Chris Hughton', 'Steve Cooper', 'Kevin Keegan',
  'Henrik Larsson', 'Thomas Schmidt', 'Jörg Schmadtke', 'Michael Hansen',
  'Julian Ward', 'Paul Mitchell', 'Tim Steidten', 'Dan Ashworth',
  'Li Mingzhe', 'Chen Zhigang', 'Zhou Haibin', 'Gao Hongbo', 'Wu Jingui', 'Xu Zhengyuan',
  'Zheng Zhi', 'Shao Jiayi', 'Fan Zhiyi', 'Sun Jihai', 'Li Xiaopeng', 'Yu Genwei',
  'Jean-Luc Vasseur', 'Claude Makélélé', 'Willy Sagnol', 'Patrick Le Meur',
  'Frank de Boer', 'Danny Blind', 'Patrick Kluivert', 'Arjen Winter',
  'Sergio Pellissier', 'Filippo Lombardo', 'Gennaro Gattuso', 'Diego Martinez',
  'Javier Aguirre', 'Gabriel Milito', 'Hernán Crespo', 'Marcelo Gallardo',
  'Rafael Benítez', 'Juan Manuel Lillo', 'Domènec Torrent', 'Raúl Valdés'
];

const STAFF_FIRST_EN = ['Alexander', 'Marcus', 'Sebastian', 'Thomas', 'Lucas', 'Lorenzo', 'David', 'Daniel', 'Francisco', 'Roberto', 'Henrik', 'Gabriel', 'Julian', 'Andre', 'Stefan', 'Christian'];
const STAFF_LAST_EN = ['Schneider', 'Hoffmann', 'Ribéry', 'Valdés', 'Capello', 'Sacchi', 'van Basten', 'Deschamps', 'Mendieta', 'Alonso', 'Carvalho', 'Solskjær', 'Pogba', 'Stojković', 'Hiddink', 'Rehhagel'];

const NATIONALITIES = ['英格兰', '西班牙', '德国', '葡萄牙', '荷兰', '意大利', '法国', '巴西', '中国'];

function generateStaffAttrs(role: StaffRole, baseLevel: number): StaffAttributes {
  const mk = (boost: number) => clamp(Math.round(baseLevel + boost + randInt(-2, 2)), 5, 20);
  switch (role) {
    case 'director_of_football':
      return { tactical: mk(1), coaching: mk(-1), judging: mk(4), medical: mk(-3), motivating: mk(4) };
    case 'assistant':
      return { tactical: mk(3), coaching: mk(2), judging: mk(1), medical: mk(-3), motivating: mk(3) };
    case 'coach':
      return { tactical: mk(2), coaching: mk(3), judging: mk(0), medical: mk(-3), motivating: mk(2) };
    case 'chief_scout':
      return { tactical: mk(0), coaching: mk(-3), judging: mk(4), medical: mk(-4), motivating: mk(0) };
    case 'scout':
      return { tactical: mk(0), coaching: mk(-3), judging: mk(3), medical: mk(-4), motivating: mk(-1) };
    case 'fitness_coach':
      return { tactical: mk(-1), coaching: mk(3), judging: mk(-2), medical: mk(2), motivating: mk(2) };
    case 'gk_coach':
      return { tactical: mk(0), coaching: mk(3), judging: mk(1), medical: mk(-3), motivating: mk(1) };
    case 'youth_head':
      return { tactical: mk(1), coaching: mk(2), judging: mk(3), medical: mk(-2), motivating: mk(2) };
    case 'youth_coach':
      return { tactical: mk(1), coaching: mk(3), judging: mk(2), medical: mk(-2), motivating: mk(2) };
    case 'head_physio':
      return { tactical: mk(-3), coaching: mk(-2), judging: mk(0), medical: mk(6), motivating: mk(2) };
    case 'physio':
      return { tactical: mk(-4), coaching: mk(-3), judging: mk(-2), medical: mk(5), motivating: mk(1) };
    case 'analyst':
      return { tactical: mk(4), coaching: mk(1), judging: mk(3), medical: mk(-3), motivating: mk(-1) };
  }
}

export function createStaffMember(
  role: StaffRole,
  clubId: string | null,
  reputation: number,
  season = 2026,
  usedNames?: Set<string>
): StaffMember {
  const baseLevel = clamp(Math.round((reputation - 45) / 3.2) + 8, 7, 18);
  const attributes = generateStaffAttrs(role, baseLevel);
  const avg =
    (attributes.tactical +
      attributes.coaching +
      attributes.judging +
      attributes.medical +
      attributes.motivating) /
    5;
  const isChief =
    role === 'director_of_football' ||
    role === 'assistant' ||
    role === 'chief_scout' ||
    role === 'youth_head' ||
    role === 'head_physio';
  const roleScale = isChief ? 38 : 26;
  const wage = Math.max(1_200, Math.round((avg * avg * roleScale) / 500) * 500);

  let pickedNameZh = '';
  let pickedNameEn = '';
  for (let i = 0; i < 20; i++) {
    const candZh = i < 10 ? pickRandom(STAFF_NAMES_ZH) : `${pickRandom(['亚历山大', '马库斯', '托马斯', '卢卡斯', '大卫'])}·${pickRandom(['施耐德', '霍夫曼', '巴尔德斯', '阿隆索'])}`;
    const candEn = i < 10 ? pickRandom(STAFF_NAMES_EN) : `${pickRandom(STAFF_FIRST_EN)} ${pickRandom(STAFF_LAST_EN)}`;
    if (!usedNames || !usedNames.has(candZh)) {
      pickedNameZh = candZh;
      pickedNameEn = candEn;
      usedNames?.add(candZh);
      break;
    }
  }
  if (!pickedNameZh) {
    pickedNameZh = `${pickRandom(['亚历山大', '托马斯'])}·${pickRandom(['施耐德', '霍夫曼'])}`;
    pickedNameEn = `${pickRandom(STAFF_FIRST_EN)} ${pickRandom(STAFF_LAST_EN)}`;
    usedNames?.add(pickedNameZh);
  }

  return {
    id: uid('stf'),
    name: pickedNameZh,
    englishName: pickedNameEn,
    age: randInt(29, 62),
    nationality: pickRandom(NATIONALITIES),
    role,
    clubId,
    wage,
    contractEndSeason: season + randInt(1, 3),
    reputation: clamp(reputation + randInt(-5, 5), 45, 95),
    attributes
  };
}

export function createFreeAgentStaffPool(count = 44, season = 2026, usedNames?: Set<string>): Record<string, StaffMember> {
  const used = usedNames ?? new Set<string>();
  const roles: StaffRole[] = [
    'director_of_football',
    'assistant',
    'coach',
    'coach',
    'chief_scout',
    'scout',
    'scout',
    'fitness_coach',
    'gk_coach',
    'youth_head',
    'youth_coach',
    'head_physio',
    'physio',
    'analyst'
  ];
  const pool: Record<string, StaffMember> = {};
  for (let i = 0; i < count; i++) {
    const role = roles[i % roles.length];
    const stf = createStaffMember(role, null, randInt(58, 92), season, used);
    pool[stf.id] = stf;
  }
  return pool;
}

export interface StaffBonuses {
  trainingBonus: number;
  positionTrainingBonus: number;
  scoutingSpeedBonus: number;
  fitnessRecoveryBonus: number;
  injuryReduction: number;
  recoverySpeedBonus: number;
  youthPotentialBonus: number;
  tacticalMatchBonus: number;
  negotiationAssistBonus: number;
  coachCount: number;
  scoutCount: number;
  medicalCount: number;
  youthStaffCount: number;
}

export function getClubStaffBonuses(
  state: GameState,
  clubId: string,
  prefilteredStaff?: StaffMember[]
): StaffBonuses {
  const clubStaff =
    prefilteredStaff ?? Object.values(state.staff).filter((s) => s.clubId === clubId);
  const byRole = (role: StaffRole) => clubStaff.filter((s) => s.role === role);
  const avgAttr = (list: StaffMember[], key: keyof StaffAttributes, fallback = 10) => {
    if (list.length === 0) return fallback;
    const mean = list.reduce((sum, s) => sum + s.attributes[key], 0) / list.length;
    const peak = Math.max(...list.map((s) => s.attributes[key]));
    return peak * 0.65 + mean * 0.35;
  };

  const dofs = byRole('director_of_football');
  const assistants = byRole('assistant');
  const coaches = byRole('coach');
  const chiefScouts = byRole('chief_scout');
  const scouts = byRole('scout');
  const fitnessCoaches = byRole('fitness_coach');
  const gkCoaches = byRole('gk_coach');
  const youthHeads = byRole('youth_head');
  const youthCoaches = byRole('youth_coach');
  const headPhysios = byRole('head_physio');
  const physios = byRole('physio');
  const medicalTeam = [...headPhysios, ...physios];
  const analysts = byRole('analyst');

  const coachingTeam = [...assistants, ...coaches, ...gkCoaches];
  const coachingQuality = avgAttr(coachingTeam, 'coaching', 9);
  const coachDepthBonus = Math.min(0.14, coaches.length * 0.045);

  const scoutingTeam = [...chiefScouts, ...scouts];
  const scoutJudging = avgAttr(scoutingTeam, 'judging', 9);

  const medicalQuality = avgAttr(medicalTeam, 'medical', 9);
  const medicalDepth = Math.min(0.18, medicalTeam.length * 0.052);

  const youthTeam = [...youthHeads, ...youthCoaches];
  const youthJudging = avgAttr(youthTeam, 'judging', 9);

  const fitnessQuality = avgAttr(fitnessCoaches, 'coaching', 9);
  const analystTac = avgAttr(analysts, 'tactical', 9);
  const dofJudging = avgAttr(dofs, 'judging', 9);

  return {
    trainingBonus: clamp(1 + (coachingQuality - 10) * 0.025 + coachDepthBonus, 0.85, 1.42),
    positionTrainingBonus: clamp(
      1 + ((avgAttr(coachingTeam, 'tactical', 10) - 10) * 0.025 + coaches.length * 0.05),
      0.85,
      1.4
    ),
    scoutingSpeedBonus: Math.max(0, Math.round((scoutJudging - 8) * 2.5 + scouts.length * 4)),
    fitnessRecoveryBonus: Math.max(0, (fitnessQuality - 9) * 0.7 + fitnessCoaches.length * 1.2),
    injuryReduction: clamp((medicalQuality - 8) * 0.032 + medicalDepth, 0, 0.58),
    recoverySpeedBonus: clamp((medicalQuality - 9) * 0.025 + medicalTeam.length * 0.05, 0, 0.38),
    youthPotentialBonus: clamp(
      Math.round((youthJudging - 9) * 0.55 + youthCoaches.length * 1.5 + scouts.length * 0.6),
      0,
      9
    ),
    tacticalMatchBonus: clamp(
      (analystTac - 10) * 0.003 + analysts.length * 0.006,
      0,
      0.045
    ),
    negotiationAssistBonus: dofs.length > 0 ? clamp(Math.round((dofJudging - 8) * 0.35), 1, 4) : 0,
    coachCount: coachingTeam.length,
    scoutCount: scoutingTeam.length,
    medicalCount: medicalTeam.length,
    youthStaffCount: youthTeam.length
  };
}

export function getStaffTerminationFee(member: StaffMember, currentSeason: number): number {
  const seasonsLeft = Math.max(1, (member.contractEndSeason ?? currentSeason + 1) - currentSeason);
  const weeksPenalty = clamp(seasonsLeft * 10, 6, 28);
  return Math.max(member.wage * 6, Math.round((member.wage * weeksPenalty) / 1000) * 1000);
}

function displayStaffName(member: StaffMember): string {
  return isEnglish() ? (member.englishName || member.name) : member.name;
}

export function hireStaffMember(
  state: GameState,
  staffId: string
): { ok: boolean; message: string } {
  const userClub = state.clubs[state.userClubId];
  const candidate = state.staff[staffId];
  if (!candidate) return { ok: false, message: t('未找到该职员。', 'Staff member not found.') };
  if (candidate.clubId === userClub.id) return { ok: false, message: t('该职员已在您麾下工作。', 'This staff member already works for you.') };
  if (candidate.reputation > userClub.reputation + 18 && userClub.reputation < 82) {
    return {
      ok: false,
      message: t(
        `${candidate.name}（声望 ${candidate.reputation}）认为我队当前平台吸引力不足，暂不考虑加盟。`,
        `${displayStaffName(candidate)} (Rep ${candidate.reputation}) feels our current platform is not attractive enough.`
      )
    };
  }

  const currentClubStaff = Object.values(state.staff).filter((s) => s.clubId === userClub.id);
  const sameRoleStaff = currentClubStaff.filter((s) => s.role === candidate.role);
  const cap = STAFF_ROLE_CAPS[candidate.role] ?? 1;

  if (cap > 1 && currentClubStaff.length >= MAX_CLUB_STAFF) {
    return {
      ok: false,
      message: t(
        `俱乐部职员编制已满（上限 ${MAX_CLUB_STAFF} 人），请先解约冗余人员。`,
        `Staff limit reached (max ${MAX_CLUB_STAFF}). Please release someone first.`
      )
    };
  }
  if (cap > 1 && sameRoleStaff.length >= cap) {
    return {
      ok: false,
      message: t(
        `「${STAFF_ROLE_LABELS[candidate.role]}」岗位已满编（上限 ${cap} 人），请先解约其中一位再引援。`,
        `The ${STAFF_ROLE_LABELS_EN[candidate.role]} role is full (max ${cap}). Release one first.`
      )
    };
  }

  const replacingChief = cap === 1 && sameRoleStaff[0] ? sameRoleStaff[0] : null;
  const severanceFee = replacingChief ? getStaffTerminationFee(replacingChief, state.season) : 0;
  const signingFee = candidate.wage * 6;
  const totalCost = signingFee + severanceFee;

  if (userClub.balance < totalCost) {
    return {
      ok: false,
      message: t(
        `俱乐部可用资金不足（需签约费 ${formatMoney(signingFee)}${severanceFee > 0 ? ` + 原主官解约金 ${formatMoney(severanceFee)}` : ''}）。`,
        `Insufficient funds (signing fee ${formatMoney(signingFee)}${severanceFee > 0 ? ` + severance ${formatMoney(severanceFee)}` : ''}).`
      )
    };
  }

  if (replacingChief) {
    replacingChief.clubId = null;
  }

  userClub.balance -= totalCost;
  candidate.clubId = userClub.id;
  candidate.contractEndSeason = state.season + 3;
  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'staff',
    description: t(
      replacingChief
        ? `聘请${STAFF_ROLE_LABELS[candidate.role]} ${candidate.name}（含解约原职员违约金）`
        : `聘请${STAFF_ROLE_LABELS[candidate.role]} ${candidate.name}`,
      replacingChief
        ? `Hired ${STAFF_ROLE_LABELS_EN[candidate.role]} ${displayStaffName(candidate)} (incl. severance)`
        : `Hired ${STAFF_ROLE_LABELS_EN[candidate.role]} ${displayStaffName(candidate)}`
    ),
    amount: -totalCost
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(`教练与职能团队补强：${candidate.name} 上任`, `Backroom addition: ${displayStaffName(candidate)} appointed`),
    subtitle: t(`${STAFF_ROLE_LABELS[candidate.role]}岗位完成签约`, `${STAFF_ROLE_LABELS_EN[candidate.role]} role filled`),
    senderName: t(`${userClub.shortName} 人力资源部`, `${displayClubName(userClub, true)} HR`),
    senderRole: t('俱乐部总监', 'Club Director'),
    body: t(
      `${userClub.name} 正式聘请 ${candidate.name} 出任${STAFF_ROLE_LABELS[candidate.role]}（周薪 ${formatWage(candidate.wage)}，签字费 ${formatMoney(signingFee)}）。${replacingChief ? `原${STAFF_ROLE_LABELS[candidate.role]} ${replacingChief.name} 已领取 ${formatMoney(severanceFee)} 解约金离任。` : ''}`,
      `${displayClubName(userClub)} have appointed ${displayStaffName(candidate)} as ${STAFF_ROLE_LABELS_EN[candidate.role]} (wage ${formatWage(candidate.wage)}/wk, signing fee ${formatMoney(signingFee)}).${replacingChief ? ` Former ${STAFF_ROLE_LABELS_EN[candidate.role]} ${displayStaffName(replacingChief)} has departed with a ${formatMoney(severanceFee)} severance package.` : ''}`
    ),
    paragraphs: [t(STAFF_ROLE_DESC[candidate.role], STAFF_ROLE_DESC_EN[candidate.role])],
    category: 'staff',
    read: false
  });

  return {
    ok: true,
    message: t(
      `已签约 ${candidate.name} 出任${STAFF_ROLE_LABELS[candidate.role]}${severanceFee > 0 ? `（并支付解约补偿 ${formatMoney(severanceFee)}）` : ''}！`,
      `Signed ${displayStaffName(candidate)} as ${STAFF_ROLE_LABELS_EN[candidate.role]}${severanceFee > 0 ? ` (severance ${formatMoney(severanceFee)} paid)` : ''}!`
    )
  };
}

export function fireStaffMember(
  state: GameState,
  staffId: string
): { ok: boolean; message: string; fee?: number } {
  const userClub = state.clubs[state.userClubId];
  const stf = state.staff[staffId];
  if (!stf || stf.clubId !== userClub.id) {
    return { ok: false, message: t('未找到本队在职职员。', 'Staff member not found at your club.') };
  }
  const terminationFee = getStaffTerminationFee(stf, state.season);
  if (userClub.balance < terminationFee) {
    return {
      ok: false,
      message: t(
        `俱乐部资金不足，无法支付 ${stf.name} 的提前解约违约金 ${formatMoney(terminationFee)}！`,
        `Insufficient funds to pay ${displayStaffName(stf)}'s termination fee of ${formatMoney(terminationFee)}.`
      )
    };
  }

  userClub.balance -= terminationFee;
  stf.clubId = null;
  userClub.financeHistory.unshift({
    id: uid('fin'),
    date: state.currentDate,
    season: state.season,
    category: 'staff',
    description: t(
      `解约${STAFF_ROLE_LABELS[stf.role]} ${stf.name} 违约补偿金`,
      `Terminated ${STAFF_ROLE_LABELS_EN[stf.role]} ${displayStaffName(stf)} (severance)`
    ),
    amount: -terminationFee
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(`人事解约通告：${stf.name} 离开${userClub.shortName}`, `Staff departure: ${displayStaffName(stf)} leaves ${displayClubName(userClub, true)}`),
    subtitle: t(`支出解约补偿金 ${formatMoney(terminationFee)}`, `Severance paid: ${formatMoney(terminationFee)}`),
    senderName: t(`${userClub.shortName} 人力资源部`, `${displayClubName(userClub, true)} HR`),
    senderRole: t('俱乐部财务与人事', 'Finance & Personnel'),
    body: t(
      `经双方协商，俱乐部提前解除${STAFF_ROLE_LABELS[stf.role]} ${stf.name} 的工作合同，并依法支付了 ${formatMoney(terminationFee)} 解约金。`,
      `By mutual agreement, ${displayStaffName(stf)} (${STAFF_ROLE_LABELS_EN[stf.role]}) has left the club. A severance of ${formatMoney(terminationFee)} has been paid.`
    ),
    category: 'staff',
    read: false
  });

  return {
    ok: true,
    fee: terminationFee,
    message: t(
      `已解约 ${stf.name}，俱乐部扣除违约赔偿金 ${formatMoney(terminationFee)}。`,
      `Terminated ${displayStaffName(stf)}. Severance of ${formatMoney(terminationFee)} deducted.`
    )
  };
}
