import type {
  CoachingStyleId,
  GameState,
  LicenseLevel,
  ManagerAttributes,
  ManagerCreationConfig,
  PlayingExperienceId
} from '../types/game';
import { displayClubName, getLanguage, isEnglish, t } from '../i18n';
import { displayLeague, displayStadium } from '../i18n/gameLabels';
import { addDays, clamp, daysBetween, formatMoney, formatWage, randInt, uid } from './utils';
import { sortStandings } from './scheduler';

const LICENSE_EN: Record<LicenseLevel, string> = {
  '无执教证书': 'No License',
  '国家C级': 'National C License',
  '国家B级': 'National B License',
  '国家A级': 'National A License',
  '欧足联Pro级': 'UEFA Pro License'
};

const MILESTONE_TIER_EN: Record<ManagerMilestone['tier'], string> = {
  '铜徽': 'Bronze',
  '银徽': 'Silver',
  '金徽': 'Gold',
  '传奇': 'Legend'
};

const MILESTONE_CAT_EN: Record<ManagerMilestone['category'], string> = {
  '胜场': 'Wins',
  '冠军': 'Trophies',
  '资历': 'Tenure',
  '名望': 'Reputation',
  '育才': 'Development'
};

const MILESTONE_EN: Record<string, { title: string; desc: string; rewardText: string }> = {
  ms_5wins: { title: 'First Steps', desc: 'Reach 5 official match wins', rewardText: 'Rep +1' },
  ms_15wins: { title: 'Rising Tactician', desc: 'Reach 15 official match wins', rewardText: 'Rep +1' },
  ms_40wins: { title: 'Steady Hand', desc: 'Reach 40 official match wins', rewardText: 'Rep +2 · Skill Point +1' },
  ms_80wins: { title: 'Tactical Specialist', desc: 'Reach 80 official match wins', rewardText: 'Rep +2' },
  ms_150wins: { title: '150-Win Stalwart', desc: 'Reach 150 official match wins', rewardText: 'Rep +3 · Skill Point +1' },
  ms_300wins: { title: '300-Win Immortal', desc: 'Reach 300 official match wins', rewardText: 'Rep +4 · Skill Point +2' },
  ms_50matches: { title: 'Half-Century Boss', desc: 'Manage 50 official matches', rewardText: 'Rep +1' },
  ms_150matches: { title: 'Model of Longevity', desc: 'Manage 150 official matches', rewardText: 'Rep +2 · Skill Point +1' },
  ms_350matches: { title: 'Evergreen Gaffer', desc: 'Manage 350 official matches', rewardText: 'Rep +3 · Skill Point +1' },
  ms_trophy1: { title: 'First Silverware', desc: 'Win your 1st major career trophy', rewardText: 'Rep +3 · Skill Point +1' },
  ms_trophy3: { title: 'Three-Time Champion', desc: 'Win 3 career trophies', rewardText: 'Rep +3 · Skill Point +1' },
  ms_trophy6: { title: 'Dynasty Architect', desc: 'Win 6 career trophies', rewardText: 'Rep +4 · Skill Point +1' },
  ms_trophy12: { title: 'Twelve-Trophy Legend', desc: 'Surpass 12 major career trophies', rewardText: 'Rep +5 · Skill Point +2' },
  ms_lic_b: { title: 'National B Holder', desc: 'Earn a National B license or higher', rewardText: 'Rep +1' },
  ms_lic_a: { title: 'National A Strategist', desc: 'Earn a National A or UEFA Pro license', rewardText: 'Rep +2' },
  ms_pro: { title: 'UEFA Pro Certified', desc: 'Earn the prestigious UEFA Pro license', rewardText: 'Rep +3 · Skill Point +1' },
  ms_award1: { title: 'Award Winner', desc: 'Win your first Manager of the Month/Year award', rewardText: 'Rep +2' },
  ms_award4: { title: 'Tactical Trendsetter', desc: 'Win 4 personal Manager awards', rewardText: 'Rep +3 · Skill Point +1' },
  ms_lv15: { title: 'Established Manager (Lv.15)', desc: 'Reach Manager Level 15', rewardText: 'Rep +2' },
  ms_lv40: { title: 'Veteran Manager (Lv.40)', desc: 'Reach Manager Level 40', rewardText: 'Rep +3 · Skill Point +1' },
  ms_lv75: { title: 'Master Tactician (Lv.75)', desc: 'Reach Manager Level 75', rewardText: 'Rep +4 · Skill Point +1' },
  ms_lv99: { title: 'Max-Level Godfather (Lv.99)', desc: 'Reach the maximum level 99', rewardText: 'Skill Point +3' },
  ms_elite90: { title: 'Hall of Fame Rep 90', desc: 'Surpass 90 personal reputation', rewardText: 'Skill Point +1' },
  ms_wealth20m: { title: 'Wealthy Boss', desc: 'Earn €20M in cumulative career income', rewardText: 'Rep +2' },
  ms_wealth60m: { title: 'Football Tycoon', desc: 'Earn €60M in cumulative career income', rewardText: 'Rep +3 · Skill Point +1' },
  ms_perks6: { title: 'Golden Inner Circle', desc: 'Unlock 6 personal perks & advisors', rewardText: 'Rep +2 · Skill Point +1' }
};

const PERK_NAME_EN: Record<string, string> = {
  tactical_masterclass: 'European Elite Tactical Forum',
  youth_methodology: 'La Masia & Clairefontaine Study Tour',
  sports_psychology: 'Dressing Room Psychology & Leadership',
  sports_science_lab: 'Private Biomechanics & Recovery Lab',
  data_mentorship: 'Private Match Analytics Advisory Group',
  agent_network: 'Elite Football Agent Network',
  global_scout_dossier: 'South America & Africa Scout Dossier',
  media_pr_team: 'International Sports PR & Media Team',
  luxury_watch: 'Limited Edition Patek Philippe Watch',
  supercar_gt: 'Custom Luxury Supercar Collection',
  london_penthouse: 'Hyde Park Luxury Residence',
  como_villa: 'Lake Como Private Holiday Villa',
  private_jet_share: 'European Private Jet Fractional Share',
  charity_foundation: 'Grassroots Youth Football Foundation',
  sportswear_endorsement: 'Global Sportswear Brand Endorsement',
  tactical_bestseller: 'Bestselling Tactical Autobiography',
  youth_academy_equity: 'Satellite Youth Academy Equity Stake',
  club_hospitality_box: 'International Sports Media Fund'
};

function licLabel(level: LicenseLevel): string {
  return isEnglish() ? LICENSE_EN[level] || level : level;
}

export interface ManagerPerk {
  id: string;
  name: string;
  category: '学习进修' | '幕僚人脉' | '豪宅名车' | '慈善与商业';
  cost: number;
  weeklyCost?: number;
  weeklyIncome?: number;
  description: string;
  effectText: string;
  repBonus: number;
  attrBonus?: Partial<ManagerAttributes>;
}

export const MANAGER_PERKS: ManagerPerk[] = [
  // 1. 学习进修
  {
    id: 'tactical_masterclass',
    name: '欧洲顶级主帅战术闭门论坛',
    category: '学习进修',
    cost: 450_000,
    description: '自费飞赴日内瓦与欧洲名帅研讨高位逼抢、肋部半空间与三后卫体系。',
    effectText: '战术造诣 +1 · 声望 +1',
    repBonus: 1,
    attrBonus: { tactical: 1 }
  },
  {
    id: 'youth_methodology',
    name: '拉玛西亚 & 克莱枫丹青训研学',
    category: '学习进修',
    cost: 780_000,
    description: '深度考察欧洲顶尖青训学院选材标准，提升识别超新星潜力眼光。',
    effectText: '青训眼光 +2 · 声望 +1',
    repBonus: 1,
    attrBonus: { youthAssessment: 2 }
  },
  {
    id: 'sports_psychology',
    name: '更衣室心理学与领导力研修',
    category: '学习进修',
    cost: 1_100_000,
    description: '专修大牌球星心理疏导与逆境更衣室演讲技巧，关键大战调动士气更稳。',
    effectText: '球员管理 +2 · 媒体公关 +1 · 声望 +2',
    repBonus: 2,
    attrBonus: { manManagement: 2, mediaHandling: 1 }
  },
  {
    id: 'sports_science_lab',
    name: '私人生物力学与康复实验室',
    category: '学习进修',
    cost: 2_800_000,
    weeklyCost: 8_000,
    description: '引入世界前沿运动机能监测与冷疗设备，显著增强体能调控手腕。',
    effectText: '体能训练 +2 · 球员管理 +1 · 声望 +2',
    repBonus: 2,
    attrBonus: { fitnessCoaching: 2, manManagement: 1 }
  },

  // 2. 幕僚人脉
  {
    id: 'data_mentorship',
    name: '私人比赛大数据分析顾问组',
    category: '幕僚人脉',
    cost: 1_350_000,
    weeklyCost: 6_000,
    description: '自掏腰包聘请前英超录像分析师组建个人参谋部，赛前精准拆解对手。',
    effectText: '战术造诣 +2 · 青训眼光 +1 · 声望 +2',
    repBonus: 2,
    attrBonus: { tactical: 2, youthAssessment: 1 }
  },
  {
    id: 'agent_network',
    name: '顶级足球经纪人私人人脉网',
    category: '幕僚人脉',
    cost: 2_200_000,
    description: '与欧洲核心超级经纪人建立深厚互信，大幅降低转会溢价并吸引豪门抛出橄榄枝。',
    effectText: '谈判手腕 +2 · 财务运作 +1 · 声望 +3',
    repBonus: 3,
    attrBonus: { negotiation: 2, financialAcumen: 1 }
  },
  {
    id: 'global_scout_dossier',
    name: '私人南美与非洲球探情报订阅',
    category: '幕僚人脉',
    cost: 2_900_000,
    weeklyCost: 9_000,
    description: '独占式获取南美、西非 U17 青年锦标赛一手内部评估档案。',
    effectText: '青训眼光 +2 · 谈判手腕 +1 · 声望 +2',
    repBonus: 2,
    attrBonus: { youthAssessment: 2, negotiation: 1 }
  },
  {
    id: 'media_pr_team',
    name: '国际顶级体育公关与媒体智囊',
    category: '幕僚人脉',
    cost: 4_200_000,
    weeklyCost: 12_000,
    description: '把控重大发布会舆论导向与欧足联高管交际圈，全面抬升足坛地位。',
    effectText: '媒体公关 +3 · 球员管理 +1 · 声望 +4',
    repBonus: 4,
    attrBonus: { mediaHandling: 3, manManagement: 1 }
  },

  // 3. 豪宅名车与名帅生活品质
  {
    id: 'luxury_watch',
    name: '百达翡丽限量版纪念腕表',
    category: '豪宅名车',
    cost: 680_000,
    description: '出席欧冠抽签与年度颁奖礼的优雅象征，彰显名帅气度。',
    effectText: '声望 +1 · 谈判手腕 +1',
    repBonus: 1,
    attrBonus: { negotiation: 1 }
  },
  {
    id: 'supercar_gt',
    name: '定制豪华超跑车队收藏',
    category: '豪宅名车',
    cost: 1_900_000,
    weeklyCost: 7_500,
    description: '每天驾驶超跑驶入训练基地大门，尽显功勋名帅的时尚风范。',
    effectText: '声望 +2 · 球员亲和 +1',
    repBonus: 2,
    attrBonus: { manManagement: 1 }
  },
  {
    id: 'london_penthouse',
    name: '海德公园顶级景观官邸',
    category: '豪宅名车',
    cost: 6_800_000,
    weeklyCost: 18_000,
    description: '坐落欧洲核心金融与足球中心，顶级俱乐部主席常在私人晚宴与你密谈。',
    effectText: '声望 +4 · 谈判手腕 +1 · 媒体公关 +1',
    repBonus: 4,
    attrBonus: { negotiation: 1, mediaHandling: 1 }
  },
  {
    id: 'como_villa',
    name: '意大利科莫湖度假私人庄园',
    category: '豪宅名车',
    cost: 12_500_000,
    weeklyCost: 26_000,
    description: '休赛期招待顶级巨星与同行名帅的私人胜地，足坛影响力登峰造极。',
    effectText: '声望 +5 · 球员管理 +2',
    repBonus: 5,
    attrBonus: { manManagement: 2 }
  },
  {
    id: 'private_jet_share',
    name: '欧洲私人商务机联合产权',
    category: '豪宅名车',
    cost: 24_000_000,
    weeklyCost: 42_000,
    description: '随时飞赴各国现场考察妖人、出席秘密转会会晤，名帅排面的终极象征。',
    effectText: '谈判手腕 +2 · 青训眼光 +1 · 声望 +6',
    repBonus: 6,
    attrBonus: { negotiation: 2, youthAssessment: 1 }
  },

  // 4. 慈善与商业投资（高门槛长周期被动创收）
  {
    id: 'charity_foundation',
    name: '青少年草根足球公益基金会',
    category: '慈善与商业',
    cost: 2_400_000,
    description: '资助当地社区青训球场建设，大幅提升声望与球迷好感度。',
    effectText: '声望 +3 · 球员管理 +1 · 媒体公关 +1',
    repBonus: 3,
    attrBonus: { manManagement: 1, mediaHandling: 1 }
  },
  {
    id: 'sportswear_endorsement',
    name: '国际一线运动品牌主帅代言',
    category: '慈善与商业',
    cost: 2_800_000,
    weeklyIncome: 6_500,
    description: '签约高端运动西装及腕表品牌形象大使，长周期稳定创收。',
    effectText: '每周被动收入 +€6.5千 · 声望 +2',
    repBonus: 2
  },
  {
    id: 'tactical_bestseller',
    name: '出版《现代足球空间解构》自传',
    category: '慈善与商业',
    cost: 1_900_000,
    weeklyIncome: 4_000,
    description: '分享个人执教哲学成为欧洲畅销体育读物，收获版权收益与同行敬意。',
    effectText: '每周被动收入 +€4千 · 战术 +1 · 声望 +2',
    repBonus: 2,
    attrBonus: { tactical: 1 }
  },
  {
    id: 'youth_academy_equity',
    name: '参股欧洲卫星青训合作学院',
    category: '慈善与商业',
    cost: 14_500_000,
    weeklyIncome: 19_000,
    description: '投资卫星俱乐部的青训学院，持续享有培养分成并磨炼选材与财务功底。',
    effectText: '每周被动收入 +€1.9万 · 青训 +1 · 财务运作 +2 · 声望 +3',
    repBonus: 3,
    attrBonus: { youthAssessment: 1, financialAcumen: 2 }
  },
  {
    id: 'club_hospitality_box',
    name: '国际体育传媒与商业投资基金',
    category: '慈善与商业',
    cost: 26_000_000,
    weeklyIncome: 34_000,
    description: '搭建欧洲足坛顶级资本投资组合，成就名帅兼体育实业家巅峰！',
    effectText: '每周被动收入 +€3.4万 · 财务运作 +2 · 谈判 +1 · 声望 +5',
    repBonus: 5,
    attrBonus: { financialAcumen: 2, negotiation: 1 }
  }
];

export const MAX_MANAGER_LEVEL = 99;

export interface ManagerMilestone {
  id: string;
  tier: '铜徽' | '银徽' | '金徽' | '传奇';
  category: '胜场' | '冠军' | '资历' | '名望' | '育才';
  title: string;
  desc: string;
  rewardText: string;
  repBonus?: number;
  skillPointsBonus?: number;
  check: (state: GameState) => boolean;
}

export const MANAGER_MILESTONES: ManagerMilestone[] = [
  // 1. 胜场与履历阶梯
  { id: 'ms_5wins', tier: '铜徽', category: '胜场', title: '小试牛刀', desc: '正式比赛胜场达到 5 场', rewardText: '声望 +1', repBonus: 1, check: (s) => s.manager.wins >= 5 },
  { id: 'ms_15wins', tier: '铜徽', category: '胜场', title: '初露锋芒', desc: '正式比赛胜场达到 15 场', rewardText: '声望 +1', repBonus: 1, check: (s) => s.manager.wins >= 15 },
  { id: 'ms_40wins', tier: '银徽', category: '胜场', title: '中流砥柱', desc: '正式比赛胜场达到 40 场', rewardText: '声望 +2 · 天赋点 +1', repBonus: 2, skillPointsBonus: 1, check: (s) => s.manager.wins >= 40 },
  { id: 'ms_80wins', tier: '银徽', category: '胜场', title: '战术名家', desc: '正式比赛胜场达到 80 场', rewardText: '声望 +2', repBonus: 2, check: (s) => s.manager.wins >= 80 },
  { id: 'ms_150wins', tier: '金徽', category: '胜场', title: '百五十胜功勋', desc: '正式比赛胜场达到 150 场', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => s.manager.wins >= 150 },
  { id: 'ms_300wins', tier: '传奇', category: '胜场', title: '三百胜不朽丰碑', desc: '正式比赛胜场达到 300 场', rewardText: '声望 +4 · 天赋点 +2', repBonus: 4, skillPointsBonus: 2, check: (s) => s.manager.wins >= 300 },
  { id: 'ms_50matches', tier: '铜徽', category: '资历', title: '半百教头', desc: '执教正式比赛满 50 场', rewardText: '声望 +1', repBonus: 1, check: (s) => s.manager.matchesManaged >= 50 },
  { id: 'ms_150matches', tier: '银徽', category: '资历', title: '长期执教典范', desc: '执教正式比赛满 150 场', rewardText: '声望 +2 · 天赋点 +1', repBonus: 2, skillPointsBonus: 1, check: (s) => s.manager.matchesManaged >= 150 },
  { id: 'ms_350matches', tier: '金徽', category: '资历', title: '足坛常青树', desc: '执教正式比赛满 350 场', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => s.manager.matchesManaged >= 350 },

  // 2. 冠军荣誉殿堂
  { id: 'ms_trophy1', tier: '铜徽', category: '冠军', title: '首座金杯', desc: '率队夺得生涯第 1 座重大冠军奖杯', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => s.manager.trophies >= 1 },
  { id: 'ms_trophy3', tier: '银徽', category: '冠军', title: '三冠名帅', desc: '生涯冠军数达到 3 座', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => s.manager.trophies >= 3 },
  { id: 'ms_trophy6', tier: '金徽', category: '冠军', title: '豪门王朝缔造者', desc: '生涯冠军数达到 6 座', rewardText: '声望 +4 · 天赋点 +1', repBonus: 4, skillPointsBonus: 1, check: (s) => s.manager.trophies >= 6 },
  { id: 'ms_trophy12', tier: '传奇', category: '冠军', title: '十二冠终极传奇', desc: '生涯冠军数突破 12 座大关', rewardText: '声望 +5 · 天赋点 +2', repBonus: 5, skillPointsBonus: 2, check: (s) => s.manager.trophies >= 12 },

  // 3. 资质认证与教练奖项
  { id: 'ms_lic_b', tier: '铜徽', category: '资历', title: '职业教练 B 照', desc: '考取国家 B 级以上执教执照', rewardText: '声望 +1', repBonus: 1, check: (s) => s.manager.licenseLevel !== '无执教证书' && s.manager.licenseLevel !== '国家C级' },
  { id: 'ms_lic_a', tier: '银徽', category: '资历', title: '高级战术 A 照', desc: '考取国家 A 级或 Pro 级执教执照', rewardText: '声望 +2', repBonus: 2, check: (s) => s.manager.licenseLevel === '国家A级' || s.manager.licenseLevel === '欧足联Pro级' },
  { id: 'ms_pro', tier: '金徽', category: '资历', title: '欧足联 Pro 认证', desc: '考取最高级别的欧足联 Pro 级执照', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => s.manager.licenseLevel === '欧足联Pro级' },
  { id: 'ms_award1', tier: '铜徽', category: '名望', title: '最佳主帅提名得主', desc: '首次赢得联赛月度/年度最佳主教练', rewardText: '声望 +2', repBonus: 2, check: (s) => (s.manager.awardsWon?.length ?? 0) >= 1 },
  { id: 'ms_award4', tier: '银徽', category: '名望', title: '战术风向标', desc: '累计赢得 4 次最佳主教练个人荣誉', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => (s.manager.awardsWon?.length ?? 0) >= 4 },

  // 4. 名望、等级与名帅人生
  { id: 'ms_lv15', tier: '铜徽', category: '名望', title: '成熟主帅 (Lv.15)', desc: '主帅执教经验等级升至 Lv.15', rewardText: '声望 +2', repBonus: 2, check: (s) => s.manager.level >= 15 },
  { id: 'ms_lv40', tier: '银徽', category: '名望', title: '资深教头 (Lv.40)', desc: '主帅执教经验等级升至 Lv.40', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => s.manager.level >= 40 },
  { id: 'ms_lv75', tier: '金徽', category: '名望', title: '功勋宗师 (Lv.75)', desc: '主帅执教经验等级升至 Lv.75', rewardText: '声望 +4 · 天赋点 +1', repBonus: 4, skillPointsBonus: 1, check: (s) => s.manager.level >= 75 },
  { id: 'ms_lv99', tier: '传奇', category: '名望', title: '满级传奇教父 (Lv.99)', desc: '修炼至足坛最高 99 级传奇境界', rewardText: '天赋点 +3', skillPointsBonus: 3, check: (s) => s.manager.level >= 99 },
  { id: 'ms_elite90', tier: '传奇', category: '名望', title: '足坛声望 90 殿堂', desc: '个人声望突破 90 大关', rewardText: '天赋点 +1', skillPointsBonus: 1, check: (s) => s.manager.reputation >= 90 },

  // 5. 商业财富与育才
  { id: 'ms_wealth20m', tier: '银徽', category: '名望', title: '名帅实业家', desc: '生涯累计薪酬与投资收益突破 €2000万', rewardText: '声望 +2', repBonus: 2, check: (s) => s.manager.totalCareerEarnings >= 20_000_000 },
  { id: 'ms_wealth60m', tier: '金徽', category: '名望', title: '足球商业大亨', desc: '生涯累计收益突破 €6000万并坐拥豪门资产', rewardText: '声望 +3 · 天赋点 +1', repBonus: 3, skillPointsBonus: 1, check: (s) => s.manager.totalCareerEarnings >= 60_000_000 },
  { id: 'ms_perks6', tier: '银徽', category: '育才', title: '黄金幕僚团', desc: '解锁 6 项个人进修与私人参谋投资', rewardText: '声望 +2 · 天赋点 +1', repBonus: 2, skillPointsBonus: 1, check: (s) => (s.manager.ownedPerks?.length ?? 0) >= 6 }
];

export const JOB_SWITCH_COOLDOWN_DAYS = 60;

export const LICENSE_ORDER: {
  level: LicenseLevel;
  cost: number;
  minRep: number;
  boost: number;
  baseAttr: number;
  summary: string;
}[] = [
  { level: '无执教证书', cost: 0, minRep: 0, boost: 0, baseAttr: 7, summary: '草根起家 · 初始声望低但成长潜力自由度极高' },
  { level: '国家C级', cost: 60_000, minRep: 35, boost: 2, baseAttr: 9, summary: '具备职业俱乐部助教与青年队执教资质' },
  { level: '国家B级', cost: 160_000, minRep: 55, boost: 2, baseAttr: 11, summary: '获得一线队战术指挥与次级联赛主帅门槛' },
  { level: '国家A级', cost: 480_000, minRep: 70, boost: 4, baseAttr: 13, summary: '满足主流顶级联赛执教标准，战术与管理更稳健' },
  { level: '欧足联Pro级', cost: 1_200_000, minRep: 82, boost: 6, baseAttr: 15, summary: '欧冠及豪门准入最高认证，执教初始号召力拉满' }
];

export interface PlayingExperiencePreset {
  id: PlayingExperienceId;
  label: string;
  subtitle: string;
  repDelta: number;
  bonusPoints: number;
  attrDeltas: Partial<ManagerAttributes>;
}

export const PLAYING_EXPERIENCE_PRESETS: PlayingExperiencePreset[] = [
  {
    id: 'sunday_league',
    label: '草根业余球员',
    subtitle: '毫无职业履历，一切从零赢得更衣室尊重（难度较高）',
    repDelta: -8,
    bonusPoints: 3,
    attrDeltas: { manManagement: -1, negotiation: -1, mediaHandling: -1 }
  },
  {
    id: 'semi_pro',
    label: '半职业联赛球员',
    subtitle: '地区联赛出身，熟悉底层更衣室文化与草根淘人',
    repDelta: -2,
    bonusPoints: 4,
    attrDeltas: { youthAssessment: 1 }
  },
  {
    id: 'pro_domestic',
    label: '顶级联赛职业球员',
    subtitle: '长期征战职业赛场，具备成熟的更衣室人脉与临场直觉',
    repDelta: 4,
    bonusPoints: 4,
    attrDeltas: { manManagement: 2, negotiation: 1 }
  },
  {
    id: 'international',
    label: '国脚级功勋名宿',
    subtitle: '昔日世界杯/欧冠名将，自带更衣室威望与媒体光环',
    repDelta: 10,
    bonusPoints: 5,
    attrDeltas: { manManagement: 3, negotiation: 2, mediaHandling: 2 }
  }
];

export interface CoachingStylePreset {
  id: CoachingStyleId;
  label: string;
  desc: string;
  attrDeltas: Partial<ManagerAttributes>;
}

export const COACHING_STYLE_PRESETS: CoachingStylePreset[] = [
  {
    id: 'tactician',
    label: '学院派战术大师',
    desc: '注重阵型平衡与比赛微操，执教战术与财商属性突出',
    attrDeltas: { tactical: 3, financialAcumen: 1 }
  },
  {
    id: 'tracksuit',
    label: '魔鬼体能训练师',
    desc: '偏重训练场执行与体能恢复，训练伤病管理与球员体能优异',
    attrDeltas: { fitnessCoaching: 3, tactical: 1 }
  },
  {
    id: 'youth_mentor',
    label: '青训教父与球探伯乐',
    desc: '善于发掘U18/U21超新星并压低年轻才俊转会谈判成本',
    attrDeltas: { youthAssessment: 3, negotiation: 2 }
  },
  {
    id: 'motivator',
    label: '更衣室精神领袖',
    desc: '擅长赛前动员与媒体挡枪，大场面鼓舞全队士气效果显著',
    attrDeltas: { manManagement: 3, mediaHandling: 2 }
  }
];

export function computeInitialManagerProfileStats(
  config: ManagerCreationConfig,
  clubReputation: number
): {
  attributes: ManagerAttributes;
  reputation: number;
  level: number;
} {
  const lic = LICENSE_ORDER.find((l) => l.level === config.licenseLevel) ?? LICENSE_ORDER[2];
  const exp =
    PLAYING_EXPERIENCE_PRESETS.find((e) => e.id === config.playingExperience) ??
    PLAYING_EXPERIENCE_PRESETS[2];
  const style =
    COACHING_STYLE_PRESETS.find((s) => s.id === config.coachingStyle) ??
    COACHING_STYLE_PRESETS[0];

  const baseVal = lic.baseAttr;
  const attrs: ManagerAttributes = {
    tactical: baseVal,
    manManagement: baseVal,
    negotiation: baseVal,
    youthAssessment: baseVal,
    fitnessCoaching: baseVal,
    mediaHandling: baseVal,
    financialAcumen: baseVal
  };

  for (const source of [exp.attrDeltas, style.attrDeltas, config.bonusAttributes ?? {}]) {
    for (const [k, v] of Object.entries(source)) {
      const key = k as keyof ManagerAttributes;
      if (typeof v === 'number') {
        attrs[key] = clamp(attrs[key] + v, 4, 20);
      }
    }
  }

  const licIdx = LICENSE_ORDER.findIndex((l) => l.level === lic.level);
  const startRep = clamp(
    Math.round(clubReputation - 32 + licIdx * 3 + exp.repDelta),
    26,
    86
  );
  const level = clamp(1 + Math.max(0, licIdx - 1) + (exp.id === 'international' ? 1 : 0), 1, 5);
  return { attributes: attrs, reputation: startRep, level };
}

export function checkManagerEligibilityForClub(
  m: GameState['manager'],
  target: GameState['clubs'][string]
): { eligible: boolean; reason?: string } {
  const clubEn = displayClubName(target);
  if (target.reputation >= 85) {
    if (m.licenseLevel !== '欧足联Pro级') {
      return {
        eligible: false,
        reason: t(
          `豪门硬性准入门槛：执教 ${target.name}（声望 ${target.reputation}）必须持有最高级「欧足联Pro级」教练执照（您当前为 ${m.licenseLevel}）。`,
          `Elite club requirement: managing ${clubEn} (Rep ${target.reputation}) requires a UEFA Pro License (current: ${licLabel(m.licenseLevel)}).`
        )
      };
    }
    if (m.reputation < target.reputation) {
      return {
        eligible: false,
        reason: t(
          `豪门声望门槛：${target.name} 要求主教练个人声望至少达到 ${target.reputation}（您当前声望 ${m.reputation}）。`,
          `Reputation requirement: ${clubEn} expects a manager reputation of at least ${target.reputation} (current: ${m.reputation}).`
        )
      };
    }
  } else if (target.reputation >= 76) {
    if (m.licenseLevel !== '国家A级' && m.licenseLevel !== '欧足联Pro级') {
      return {
        eligible: false,
        reason: t(
          `主流顶级联赛准入门槛：执教 ${target.name} 至少需持有「国家A级」及以上教练执照（当前 ${m.licenseLevel}）。`,
          `Top-flight requirement: managing ${clubEn} requires at least a National A License (current: ${licLabel(m.licenseLevel)}).`
        )
      };
    }
    const minRep = target.aiManager?.isVacant ? target.reputation - 2 : target.reputation;
    if (m.reputation < minRep) {
      return {
        eligible: false,
        reason: t(
          `执教 ${target.name} 需要主帅声望至少达到 ${minRep}（当前 ${m.reputation}）。`,
          `Managing ${clubEn} requires a reputation of at least ${minRep} (current: ${m.reputation}).`
        )
      };
    }
  } else if (target.reputation >= 66) {
    if (m.licenseLevel === '无执教证书' || m.licenseLevel === '国家C级') {
      return {
        eligible: false,
        reason: t(
          `执教 ${target.name} 至少需取得「国家B级」教练证书（当前 ${m.licenseLevel}）。`,
          `Managing ${clubEn} requires at least a National B License (current: ${licLabel(m.licenseLevel)}).`
        )
      };
    }
    if (m.reputation < target.reputation - 5) {
      return {
        eligible: false,
        reason: t(
          `声望不足：${target.name} 期望主帅声望不低于 ${target.reputation - 5}（当前 ${m.reputation}）。`,
          `Insufficient reputation: ${clubEn} expects at least ${target.reputation - 5} (current: ${m.reputation}).`
        )
      };
    }
  }
  return { eligible: true };
}

export function getJobSwitchCooldownRemaining(state: GameState): number {
  const m = state.manager;
  if (m.sacked || !m.lastJobSwitchDate) return 0;
  const gap = daysBetween(m.lastJobSwitchDate, state.currentDate);
  return Math.max(0, JOB_SWITCH_COOLDOWN_DAYS - gap);
}

export function checkManagerMilestones(state: GameState): void {
  const m = state.manager;
  m.milestonesUnlocked ??= [];
  state.loggedMilestones ??= [];
  for (const ms of MANAGER_MILESTONES) {
    if (!m.milestonesUnlocked.includes(ms.id) && ms.check(state)) {
      m.milestonesUnlocked.push(ms.id);
      if (ms.skillPointsBonus) m.skillPoints = (m.skillPoints ?? 0) + ms.skillPointsBonus;
      if (ms.repBonus) m.reputation = clamp(m.reputation + ms.repBonus, 1, 99);
      if (!state.loggedMilestones.includes(ms.id)) {
        state.loggedMilestones.push(ms.id);
        const msEn = MILESTONE_EN[ms.id] ?? { title: ms.title, desc: ms.desc, rewardText: ms.rewardText };
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `🏅 里程碑殿堂解锁：【${ms.tier}】${ms.title}`,
            `🏅 Milestone Unlocked: [${MILESTONE_TIER_EN[ms.tier]}] ${msEn.title}`
          ),
          subtitle: t(
            `${ms.category}荣誉 · 奖励：${ms.rewardText}`,
            `${MILESTONE_CAT_EN[ms.category]} Honor · Reward: ${msEn.rewardText}`
          ),
          senderName: t('足坛荣誉档案馆', 'Football Hall of Honors'),
          senderRole: t('执教生涯纪录认证', 'Career Record Verification'),
          body: t(
            `祝贺主教练 ${m.name} 达成里程碑「${ms.title}」（${ms.desc}）！您正式获颁 ${ms.rewardText} 执教生涯认证奖励。`,
            `Congratulations to ${m.name} on unlocking "${msEn.title}" (${msEn.desc})! Career reward granted: ${msEn.rewardText}.`
          ),
          relatedClubIds: [state.userClubId],
          category: 'record',
          importance: ms.tier === '金徽' || ms.tier === '传奇' ? 'breaking' : 'normal',
          read: false,
          actionTab: 'club',
          actionSubTab: 'achievements',
          actionLabel: t('查看名帅终身成就殿堂', 'View Hall of Achievements')
        });
      }
    }
  }
}

export function investManagerSkillPoint(
  state: GameState,
  attrKey: keyof ManagerAttributes
): { ok: boolean; message: string } {
  const m = state.manager;
  if ((m.skillPoints ?? 0) <= 0) {
    return {
      ok: false,
      message: t(
        '暂无可用名帅天赋点，每提升 5 级或达成重大成就殿堂解锁。',
        'No skill points available. Earn one every 5 levels or by unlocking major milestones.'
      )
    };
  }
  if (m.attributes[attrKey] >= 20) {
    return {
      ok: false,
      message: t('该项教练属性已达 20 满级！', 'This coaching attribute is already maxed at 20!')
    };
  }
  m.skillPoints = (m.skillPoints ?? 0) - 1;
  m.attributes[attrKey] = clamp(m.attributes[attrKey] + 1, 1, 20);
  checkManagerMilestones(state);
  return {
    ok: true,
    message: t(`属性提升至 ${m.attributes[attrKey]}！`, `Attribute upgraded to ${m.attributes[attrKey]}!`)
  };
}

export function grantManagerXP(state: GameState, amount: number): void {
  const m = state.manager;
  if (m.level >= MAX_MANAGER_LEVEL) {
    checkManagerMilestones(state);
    return;
  }
  m.xp += amount;
  while (m.xp >= m.xpToNext && m.level < MAX_MANAGER_LEVEL) {
    m.xp -= m.xpToNext;
    m.level += 1;
    m.xpToNext = Math.round(780 + m.level * 175 + Math.pow(m.level, 1.42) * 22);
    m.reputation = clamp(m.reputation + (m.level % 4 === 0 ? 1 : 0), 1, 99);
    const earnedPoint = m.level % 5 === 0 || m.level === MAX_MANAGER_LEVEL;
    if (earnedPoint) {
      m.skillPoints = (m.skillPoints ?? 0) + 1;
    }

    if (earnedPoint || m.level <= 5 || m.level % 10 === 0) {
      const nextPtLv = Math.min(MAX_MANAGER_LEVEL, Math.ceil((m.level + 0.1) / 5) * 5);
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: earnedPoint
          ? t(
              `主帅晋升：升至 Lv.${m.level}/${MAX_MANAGER_LEVEL}（获得 +1 天赋点！）`,
              `Manager Promotion: Reached Lv.${m.level}/${MAX_MANAGER_LEVEL} (+1 Skill Point!)`
            )
          : t(
              `执教里程碑：主帅经验升至 Lv.${m.level}/${MAX_MANAGER_LEVEL}`,
              `Coaching Milestone: Manager Level ${m.level}/${MAX_MANAGER_LEVEL}`
            ),
        senderName: t('教练协会', 'Coaches Association'),
        senderRole: t('职业认证中心', 'Licensing & Development'),
        body: earnedPoint
          ? t(
              `${m.name} 执教造诣迈入新阶段，升级至 Lv.${m.level} 并荣获 1 点稀有天赋点（每5级发放）！`,
              `${m.name} has reached Lv.${m.level} and earned 1 rare Skill Point (awarded every 5 levels)!`
            )
          : t(
              `${m.name} 随着实战积累晋升至 Lv.${m.level}（下一次天赋点发放于 Lv.${nextPtLv}）。`,
              `${m.name} has climbed to Lv.${m.level} through match experience (next Skill Point at Lv.${nextPtLv}).`
            ),
        category: 'manager',
        read: false
      });
    }
  }
  if (m.level >= MAX_MANAGER_LEVEL) m.xp = 0;
  checkManagerMilestones(state);
}

export function upgradeManagerLicense(state: GameState): { ok: boolean; message: string } {
  const m = state.manager;
  const idx = LICENSE_ORDER.findIndex((l) => l.level === m.licenseLevel);
  if (idx === -1 || idx >= LICENSE_ORDER.length - 1) {
    return {
      ok: false,
      message: t(
        '您已拥有最高级别的欧足联 Pro 级教练执照！',
        'You already hold the highest coaching badge: the UEFA Pro License!'
      )
    };
  }
  const next = LICENSE_ORDER[idx + 1];
  if (m.reputation < next.minRep) {
    return {
      ok: false,
      message: t(
        `考取${next.level}需要声望达到 ${next.minRep}（当前 ${m.reputation}）。`,
        `A reputation of ${next.minRep} is required to take the ${licLabel(next.level)} (current: ${m.reputation}).`
      )
    };
  }
  if (m.personalWealth < next.cost) {
    return {
      ok: false,
      message: t(
        `个人存款不足，报名考核费用需 ${formatMoney(next.cost)}。`,
        `Insufficient personal funds. Course fee is ${formatMoney(next.cost)}.`
      )
    };
  }

  m.personalWealth -= next.cost;
  m.licenseLevel = next.level;
  m.reputation = clamp(m.reputation + next.boost, 1, 99);
  m.attributes.tactical = clamp(m.attributes.tactical + 1, 1, 20);
  m.attributes.manManagement = clamp(m.attributes.manManagement + 1, 1, 20);

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(`教练执照晋升：获得 ${next.level}`, `License Upgraded: Earned ${licLabel(next.level)}`),
    senderName: t('欧足联教练培训学院', 'UEFA Coaching Academy'),
    senderRole: t('考核委员会', 'Examination Board'),
    body: t(
      `${m.name} 顺利通过高难度答辩考核，正式取得 ${next.level} 教练资格证书，个人声望提升至 ${m.reputation}！`,
      `${m.name} passed the assessment panel and officially earned the ${licLabel(next.level)}. Personal reputation increased to ${m.reputation}!`
    ),
    category: 'manager',
    read: false
  });
  return {
    ok: true,
    message: t(`恭喜考取 ${next.level} 教练执照！`, `Congratulations on earning the ${licLabel(next.level)}!`)
  };
}

export function purchaseManagerPerk(
  state: GameState,
  perkId: string
): { ok: boolean; message: string } {
  const m = state.manager;
  const perk = MANAGER_PERKS.find((p) => p.id === perkId);
  if (!perk) return { ok: false, message: t('未找到该项目。', 'Perk not found.') };
  if (m.ownedPerks.includes(perkId)) return { ok: false, message: t('您已拥有此项目。', 'You already own this perk.') };
  if (m.personalWealth < perk.cost) {
    return {
      ok: false,
      message: t(`个人资金不足，需要 ${formatMoney(perk.cost)}。`, `Insufficient personal funds (${formatMoney(perk.cost)} required).`)
    };
  }

  m.personalWealth -= perk.cost;
  m.ownedPerks.push(perkId);
  m.reputation = clamp(m.reputation + perk.repBonus, 1, 99);
  if (perk.weeklyCost) m.weeklyExpenses = (m.weeklyExpenses ?? 0) + perk.weeklyCost;
  if (perk.weeklyIncome) m.passiveIncome = (m.passiveIncome ?? 0) + perk.weeklyIncome;
  if (perk.attrBonus) {
    for (const [k, v] of Object.entries(perk.attrBonus) as [keyof ManagerAttributes, number][]) {
      m.attributes[k] = clamp((m.attributes[k] ?? 10) + v, 1, 20);
    }
  }
  checkManagerMilestones(state);

  return {
    ok: true,
    message: t(`已解锁「${perk.name}」！`, `Unlocked "${PERK_NAME_EN[perk.id] || perk.name}"!`)
  };
}

const AI_REPLACEMENT_NAMES = [
  '马尔科·罗西',
  '托马斯·施密特',
  '迭戈·马丁内斯',
  '安德烈·佩特罗夫',
  '保罗·丰塞卡',
  '马库斯·韦伯',
  '卢卡·莫雷蒂',
  '大卫·卡特',
  '哈维尔·桑切斯',
  '朱利安·勒梅尔',
  '尼科·科瓦奇',
  '塞尔吉奥·孔塞桑',
  '埃里克·林德',
  '弗朗切斯科·阿莱格里',
  '拉法·贝尼特斯',
  '斯蒂芬·皮奥利'
];

function createReplacementAIManager(club: GameState['clubs'][string], currentDate: string, excludeName?: string) {
  const candidates = AI_REPLACEMENT_NAMES.filter((n) => n !== excludeName);
  const name = candidates[randInt(0, candidates.length - 1)] ?? '马库斯·韦伯';
  const styles: GameState['clubs'][string]['tactics']['mentality'][] = [
    'balanced',
    'attacking',
    'defensive',
    'gegenpress'
  ];
  return {
    name,
    age: randInt(41, 58),
    nationality: club.country,
    reputation: clamp(club.reputation - randInt(2, 8), 50, 92),
    tacticsStyle: styles[randInt(0, styles.length - 1)],
    hiredDate: currentDate,
    matches: 0,
    wins: 0,
    jobSecurity: 78,
    isVacant: false,
    vacantSince: undefined
  };
}

export function requestClubPayRaise(state: GameState): { ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const m = state.manager;
  if (m.sacked) {
    return { ok: false, message: t('您当前处于待业状态，无法申请加薪。', 'You are currently unemployed and cannot request a pay raise.') };
  }
  if (m.lastPayRaiseDate) {
    const gap = daysBetween(m.lastPayRaiseDate, state.currentDate);
    if (gap < 180) {
      return {
        ok: false,
        message: t(
          `距离上次加薪谈判未满半年，请等待 ${180 - gap} 天后再提出申请。`,
          `Less than 6 months since your last raise talk. Please wait ${180 - gap} more day(s).`
        )
      };
    }
  }
  if (club.boardConfidence < 78) {
    return {
      ok: false,
      message: t(
        `董事会信任度不足 78%（当前 ${club.boardConfidence}%），拒绝加薪请求。`,
        `Board confidence is below 78% (current: ${club.boardConfidence}%). Your raise request was rejected.`
      )
    };
  }
  const targetSalary = Math.round((club.reputation * 980 + m.level * 1250) / 500) * 500;
  if (targetSalary <= m.weeklySalary) {
    return {
      ok: false,
      message: t(
        '您当前的周薪已处于俱乐部最高主帅薪资水平。',
        'Your current wage is already at the club\'s maximum managerial tier.'
      )
    };
  }
  m.weeklySalary = targetSalary;
  m.lastPayRaiseDate = state.currentDate;
  m.contractEndSeason = Math.max(m.contractEndSeason, state.season + 3);
  club.boardConfidence = clamp(club.boardConfidence - 4, 10, 100);
  return {
    ok: true,
    message: t(
      `加薪谈判成功！您的周薪涨至 ${formatWage(targetSalary)}，合同延至 ${m.contractEndSeason} 年！`,
      `Pay raise approved! New wage: ${formatWage(targetSalary)}, contract extended to ${m.contractEndSeason}.`
    )
  };
}

/**
 * Simulates weekly AI head coach job security across leagues + sacks underperforming AI coaches!
 */
export function updateAIClubManagers(state: GameState): void {
  const rankMap: Record<string, { rank: number; total: number }> = {};
  for (const league of Object.values(state.leagues)) {
    const sorted = sortStandings(Object.values(state.standings[league.id] ?? {}));
    sorted.forEach((r, idx) => {
      rankMap[r.clubId] = { rank: idx + 1, total: sorted.length };
    });
  }

  for (const club of Object.values(state.clubs)) {
    if (club.id === state.userClubId || !club.aiManager) continue;
    const standing = state.standings[club.leagueId]?.[club.id];
    if (!standing || standing.played < 10) continue;

    if (club.aiManager.isVacant) {
      // Vacant clubs hire a brand-new replacement coach after ~28 days unless user applies
      if (club.aiManager.vacantSince && daysBetween(club.aiManager.vacantSince, state.currentDate) >= 28) {
        club.aiManager = createReplacementAIManager(club, state.currentDate, club.aiManager.name);
      }
      continue;
    }

    const rInfo = rankMap[club.id];
    if (!rInfo) continue;
    const expectedRank = clamp(Math.round(rInfo.total * (1 - (club.reputation - 52) / 48)), 1, rInfo.total);
    const rankGap = rInfo.rank - expectedRank; // positive = underperforming!
    if (rankGap >= 5) {
      club.aiManager.jobSecurity = clamp(club.aiManager.jobSecurity - 7, 5, 100);
    } else if (rankGap <= -2) {
      club.aiManager.jobSecurity = clamp(club.aiManager.jobSecurity + 3, 5, 100);
    }

    // Sack AI Coach when jobSecurity <= 24!
    if (club.aiManager.jobSecurity <= 24 && Math.random() < 0.42) {
      const firedName = club.aiManager.name;
      club.aiManager.isVacant = true;
      club.aiManager.vacantSince = state.currentDate;
      const isFollowed = (state.followedClubIds ?? []).includes(club.id);
      if (club.reputation >= 78 || isFollowed) {
        const clubEn = displayClubName(club);
        const clubShortEn = displayClubName(club, true);
        state.news.unshift({
          id: uid('news'),
          date: state.currentDate,
          season: state.season,
          title: t(
            `主帅下课震荡：${club.name} 官宣解雇主帅 ${firedName}！`,
            `Managerial Sacking: ${clubEn} Part Ways with ${firedName}!`
          ),
          subtitle: t(
            `战绩滑坡排名第 ${rInfo.rank} · 帅位正式开放应聘`,
            `Slumped to #${rInfo.rank} · Vacancy now open`
          ),
          senderName: t(`${club.shortName} 官方公告`, `${clubShortEn} Official`),
          senderRole: t('董事会人事变动', 'Board Statement'),
          body: t(
            `鉴于球队近期在联赛持续低迷、跌至第 ${rInfo.rank} 名，${club.name} 董事会决定即刻解除 ${firedName} 的主教练职务，即日启动新帅面试筛选！`,
            `Following a poor run that dropped the club to #${rInfo.rank}, the ${clubEn} board has dismissed ${firedName} with immediate effect and opened interviews for a new head coach.`
          ),
          paragraphs: [
            t(
              `目前该俱乐部主帅席位正处于空缺状态，您可以前往「俱乐部/生涯 → 跳槽存档」向 ${club.shortName} 董事会递交求职面试！`,
              `The job is now vacant. Head to Club / Career → Jobs to apply for an interview with ${clubShortEn}.`
            )
          ],
          relatedClubIds: [club.id],
          category: 'manager',
          importance: isFollowed || club.reputation >= 84 ? 'breaking' : 'normal',
          read: false,
          actionTab: 'club',
          actionSubTab: 'career',
          actionLabel: t('查看空缺帅位', 'View Job Vacancy')
        });
      }
    }
  }
}

/**
 * Generates realistic poaching offers ONLY after sustained performance (18+ official matches, strong win-rate/overachievement).
 * Also expires overdue offers past their 30-day deadline!
 */
export function generateWeeklyJobOffers(state: GameState): void {
  // First expire any offers past their 30-day deadline
  for (const offer of state.jobOffers) {
    if (offer.status === 'pending' && offer.expiresOnDate && state.currentDate > offer.expiresOnDate) {
      offer.status = 'expired';
      const offerClub = state.clubs[offer.clubId];
      const offerClubEn = offerClub ? displayClubName(offerClub) : offer.clubName;
      state.news.unshift({
        id: uid('news'),
        date: state.currentDate,
        season: state.season,
        title: t(
          `邀约过期：${offer.clubName} 撤回执教邀请`,
          `Offer Expired: ${offerClubEn} Withdrew Interview Invite`
        ),
        subtitle: t(`30天答复期限已满未作回应`, `30-day response window lapsed`),
        senderName: t(`${offer.clubName} 董事会`, `${offerClubEn} Board`),
        senderRole: t('人事办公室', 'Executive Office'),
        body: t(
          `由于您在规定一个月期限内未回应 ${offer.clubName} 的执教问询，该邀请已自动作废。`,
          `Because you did not respond within the 30-day window, ${offerClubEn}'s managerial approach has automatically expired.`
        ),
        relatedClubIds: [offer.clubId],
        category: 'manager',
        read: false
      });
    }
  }

  const m = state.manager;
  // Don't flood player with poaching offers during 60-day job-switch cooldown
  if (!m.sacked && getJobSwitchCooldownRemaining(state) > 0) return;
  // Require real body of work (at least 18 official matches unless sacked & desperate recovery)
  const minMatchesNeeded = m.sacked ? 0 : 18;
  if (m.matchesManaged < minMatchesNeeded) return;
  if (Math.random() > 0.2) return;
  if (state.jobOffers.filter((o) => o.status === 'pending').length >= 3) return;

  const winRate = m.matchesManaged > 0 ? m.wins / m.matchesManaged : 0;
  if (!m.sacked && winRate < 0.48 && m.trophies === 0) return;

  const currentClub = state.clubs[state.userClubId];
  const candidates = Object.values(state.clubs).filter((c) => {
    if (c.id === state.userClubId || !state.leagues[c.leagueId]) return false;
    if (m.sacked) {
      return c.reputation <= Math.max(68, m.reputation - 4) && c.reputation < 85;
    }
    const elig = checkManagerEligibilityForClub(m, c);
    if (!elig.eligible) return false;
    return c.reputation >= currentClub.reputation - 1;
  });

  if (candidates.length === 0) return;
  const target = candidates[randInt(0, candidates.length - 1)];
  if (state.jobOffers.some((o) => o.clubId === target.id && o.status === 'pending')) return;

  const salary = Math.round((target.reputation * 1050 + m.level * 1350) / 500) * 500;
  const leagueName = state.leagues[target.leagueId]?.name ?? `${target.country}顶级联赛`;
  const leagueEn = displayLeague(state.leagues[target.leagueId] ?? leagueName, getLanguage());
  const targetEn = displayClubName(target);
  const expiresOnDate = addDays(state.currentDate, 30);

  state.jobOffers.unshift({
    id: uid('job'),
    clubId: target.id,
    clubName: target.name,
    leagueName,
    offeredSalary: Math.max(salary, m.sacked ? 12_000 : m.weeklySalary + 3_000),
    transferBudget: target.transferBudget,
    contractYears: 3,
    date: state.currentDate,
    expiresOnDate,
    isVacancy: target.aiManager?.isVacant,
    reason: target.aiManager?.isVacant
      ? t(
          `${target.name} 帅位空缺，董事会诚邀您参加正式上任面试！`,
          `${targetEn} has a managerial vacancy and invites you for a formal interview!`
        )
      : t(
          `${target.name} 高度认可您的带队胜率（${Math.round(winRate * 100)}%），向您抛出橄榄枝（需于1个月内面试答复）！`,
          `${targetEn} is impressed by your ${Math.round(winRate * 100)}% win rate and has sent an interview invitation (valid for 30 days)!`
        ),
    status: 'pending'
  });

  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `帅位邀约：${target.name} 邀请您参加执教面试`,
      `Job Offer: ${targetEn} Invites You to Interview`
    ),
    subtitle: t(
      `有效期至 ${expiresOnDate}（逾期作废）`,
      `Valid until ${expiresOnDate}`
    ),
    senderName: t(`${target.name} 董事会`, `${targetEn} Board`),
    senderRole: t('俱乐部主席', 'Club Chairman'),
    body: t(
      `${target.name}（${leagueName}）对您的执教履历十分欣赏，正式发出周薪约 ${formatWage(
        salary
      )} 的执教面试邀请。请注意：该邀请仅保留 30 天（${expiresOnDate} 截止）！`,
      `${targetEn} (${leagueEn}) admires your track record and has invited you to interview for a contract worth roughly ${formatWage(
        salary
      )}. Note: this invitation expires in 30 days (${expiresOnDate}).`
    ),
    paragraphs: [
      t(
        `前往「俱乐部/生涯 → 跳槽存档」可开启正式董事会面试，答对俱乐部核心诉求方可通过面试完成签约！`,
        `Go to Club / Career → Jobs to attend the board interview and address the club's core priorities.`
      )
    ],
    relatedClubIds: [target.id],
    category: 'manager',
    importance: 'breaking',
    read: false,
    actionTab: 'club',
    actionSubTab: 'career',
    actionLabel: t('前往参加面试', 'Attend Interview')
  });
}

export interface JobInterviewQuestion {
  topic: string;
  question: string;
  options: { label: string; scoreDelta: number; feedback: string }[];
}

export function buildJobInterviewQuestions(state: GameState, targetClubId: string): JobInterviewQuestion[] {
  const target = state.clubs[targetClubId];
  const lg = state.leagues[target.leagueId];
  const sorted = lg ? sortStandings(Object.values(state.standings[lg.id] ?? {})) : [];
  const targetRank = Math.max(1, sorted.findIndex((r) => r.clubId === target.id) + 1);
  const isGiant = target.reputation >= 85;
  const isCashTight = target.balance < 15_000_000 || target.transferBudget < 15_000_000;
  const underperforming = targetRank >= (isGiant ? 5 : 12);

  // Deterministic per-club option permutation so the "right answer" isn't always Option 0
  const seedNum = target.name.split('').reduce((s, ch) => s + ch.charCodeAt(0), 0) + state.season;
  const orderFor = <T,>(arr: T[], offset: number): T[] => {
    if (arr.length <= 1) return arr;
    const shift = (seedNum + offset) % arr.length;
    return [...arr.slice(shift), ...arr.slice(0, shift)];
  };

  const targetEn = displayClubName(target);
  const lgEn = displayLeague(lg ?? '联赛', getLanguage());

  const q1Options = orderFor(
    [
      {
        label: isGiant
          ? t(
              '“豪门每季只看重冠军奖杯！我承诺立刻重塑压迫节奏，在联赛与欧冠同时亮剑。”',
              '"Top clubs demand trophies every season. I will sharpen our pressing and challenge on both league and European fronts immediately."'
            )
          : underperforming
            ? t(
                '“当前排名未达预期，当务之急是重塑防守站位与更衣室自信，稳住积分走势。”',
                '"Our position is below expectations. First priority is restoring defensive shape and dressing-room belief to stabilize results."'
              )
            : t(
                '“依托既有核心阵容稳步提升技战术细节，将目标锁定在欧战/前四集团。”',
                '"Build on our core squad with sharper tactical detail and push for European qualification / the top four."'
              ),
        scoreDelta: 15,
        feedback: t(
          '精准切中俱乐部当前排位处境与股东诉求，主席团频频颔首！',
          'Directly hits the club\'s current situation and board expectations. The chairman nods in approval!'
        )
      },
      {
        label: t(
          '“把重心放在大面积出售老将、全部推倒重建成U21青年军。”',
          '"Sell off the senior players and completely rebuild around a U21 squad."'
        ),
        scoreDelta: isGiant ? -14 : 6,
        feedback: isGiant
          ? t(
              '豪门股东不愿为了漫长重建牺牲即战力与下季欧冠席位。',
              'The board won\'t sacrifice immediate competitiveness and Champions League qualification for a lengthy rebuild.'
            )
          : t(
              '对中下游球队具有一定长期逻辑，但过渡阵痛风险仍存。',
              'Reasonable long-term logic for a mid-table side, though transitional risk remains.'
            )
      },
      {
        label: isGiant
          ? t(
              '“球队目前需要几年温和过渡，先确保不掉出前八就行。”',
              '"The squad needs a few calm transition years—just staying in the top eight is fine for now."'
            )
          : t(
              '“短期内先看夏窗给多少引援资金，有大牌球星再谈战绩指标。”',
              '"Let\'s wait and see how much transfer budget we get this summer before setting targets."'
            ),
        scoreDelta: -15,
        feedback: t(
          '董事会认为这种表态缺乏豪门/强队主帅应有的担当与进取心。',
          'The board feels this answer lacks the ambition and accountability expected of a head coach.'
        )
      }
    ],
    1
  );

  const q2Options = orderFor(
    [
      {
        label: t(
          '“全面分析现有骨干的技术特长，在保持传控/反击平衡中逐步推进微调。”',
          '"Assess our key players\' strengths and gradually refine our balance between possession and transitions."'
        ),
        scoreDelta: 13,
        feedback: t(
          '因材施教、稳中求变的务实态度获得技术总监高度评价。',
          'A pragmatic, tailored approach—the sporting director is clearly impressed.'
        )
      },
      {
        label: t(
          '“更衣室若有核心球员不适应我的固定打法，我支持将其立即清洗离队。”',
          '"If any star player doesn\'t fit my rigid system, I would move them on immediately."'
        ),
        scoreDelta: -13,
        feedback: t(
          '管理层担忧刚上任就激化队内大牌矛盾，带来不必要的更衣室失控风险。',
          'Management worries that alienating senior players on day one risks losing the dressing room.'
        )
      },
      {
        label: t(
          '“着重提升训练强度与定位球得分效率，利用现有青训小将激活竞争氛围。”',
          '"Raise training intensity, sharpen set pieces, and use academy prospects to spark competition."'
        ),
        scoreDelta: 11,
        feedback: t(
          '训练精细化与内部良性竞争理念符合现代管理标准。',
          'Detailed training standards and healthy internal competition align well with modern management.'
        )
      }
    ],
    2
  );

  const q3Options = orderFor(
    [
      {
        label: isCashTight
          ? t(
              '“理解俱乐部现阶段财政审慎立场，我将依托球探网络主攻高性价比免签与租借。”',
              '"I respect the club\'s financial prudence and will use scouting to target smart free transfers and loans."'
            )
          : t(
              '“在既定预算框架内精准补强关键短板位置，绝不盲目制造高薪长约负担。”',
              '"Make targeted additions within the agreed budget without saddling the club with bloated contracts."'
            ),
        scoreDelta: 14,
        feedback: isCashTight
          ? t(
              '雪中送炭的财务自律表态令财政主管深感安心！',
              'A welcome show of fiscal discipline—the finance director looks visibly relieved!'
            )
          : t(
              '财务健康与引援精准并重的理念通过审核。',
              'Balanced focus on financial health and smart recruitment earns board approval.'
            )
      },
      {
        label: t(
          '“至少需要追加 50% 转会预算并打破顶薪限制，否则很难应对多线竞争。”',
          '"We need at least 50% more transfer budget and a higher wage ceiling to compete on all fronts."'
        ),
        scoreDelta: isCashTight ? -20 : -11,
        feedback: isCashTight
          ? t(
              '在账面资金吃紧时强行要求巨额预算，直接触碰了董事会财政红线！',
              'Demanding massive spending when cash is tight crosses the board\'s red line!'
            )
          : t(
              '要求额外破格支出令董事会对成本把控存疑。',
              'Asking for extra unbudgeted funds raises doubts about cost control.'
            )
      },
      {
        label: t(
          '“转会大权可与体育总监共享评估清单，高溢价目标由董事会共同拍板。”',
          '"Share recruitment shortlists with the Sporting Director and sign off on premium targets jointly with the board."'
        ),
        scoreDelta: 9,
        feedback: t(
          '开放透明的团队协作意愿得到了管理层加分。',
          'Openness to collaborative decision-making earns solid marks from the board.'
        )
      }
    ],
    3
  );

  return [
    {
      topic: t('竞技处境与赛季定位', 'Sporting Position & Ambition'),
      question: t(
        `${target.name} 主席直面发问：“目前球队暂居 ${lg?.name ?? '联赛'} 第 ${targetRank} 名，若由您执掌教鞭，如何破局定调？”`,
        `The ${targetEn} chairman asks directly: "We currently sit #${targetRank} in ${lgEn}. How would you set the tone if appointed?"`
      ),
      options: q1Options
    },
    {
      topic: t('技战术哲学与更衣室权威', 'Tactics & Dressing Room Authority'),
      question: t(
        `体育总监追问：“接手一支拥有多名鲜明个性球员的更衣室，您会如何平衡成绩与更衣室秩序？”`,
        `The sporting director follows up: "Inheriting a dressing room full of big personalities, how do you balance results with harmony?"`
      ),
      options: q2Options
    },
    {
      topic: t('财政红线与引援操盘', 'Financial Discipline & Transfers'),
      question: t(
        `财务总监最后核实：“当前俱乐部可批复引援预算约 ${formatMoney(target.transferBudget)}，您对预算红线持何态度？”`,
        `The finance director confirms: "Our transfer budget stands around ${formatMoney(target.transferBudget)}. What is your stance on spending limits?"`
      ),
      options: q3Options
    }
  ];
}

export function evaluateClubInterview(
  state: GameState,
  targetClubId: string,
  answerIndices: number[],
  questions: JobInterviewQuestion[],
  offerId?: string
): { passed: boolean; score: number; message: string; salary: number } {
  const target = state.clubs[targetClubId];
  const m = state.manager;
  if (!target) return { passed: false, score: 0, message: t('未找到目标俱乐部。', 'Target club not found.'), salary: 0 };
  const targetEn = displayClubName(target);

  const switchCooldown = getJobSwitchCooldownRemaining(state);
  if (switchCooldown > 0) {
    return {
      passed: false,
      score: 0,
      salary: 0,
      message: t(
        `跳槽冷却期限制：您刚履新不久，职业合约条款要求至少执教满 ${JOB_SWITCH_COOLDOWN_DAYS} 天方可再度换队（尚余 ${switchCooldown} 天）。`,
        `Job-switch cooldown: contract terms require at least ${JOB_SWITCH_COOLDOWN_DAYS} days in your current role before moving again (${switchCooldown} day(s) left).`
      )
    };
  }

  const elig = checkManagerEligibilityForClub(m, target);
  if (!elig.eligible) {
    state.lastFailedJobDates ??= {};
    state.lastFailedJobDates[targetClubId] = state.currentDate;
    if (offerId) {
      const o = state.jobOffers.find((j) => j.id === offerId);
      if (o) o.status = 'rejected';
    }
    return {
      passed: false,
      score: 0,
      salary: 0,
      message: elig.reason ?? t('执教资质或个人声望尚未达到该俱乐部准入标准。', 'Your coaching credentials or reputation do not yet meet this club\'s requirements.')
    };
  }

  if (state.lastFailedJobDates?.[targetClubId]) {
    const gap = daysBetween(state.lastFailedJobDates[targetClubId], state.currentDate);
    if (gap < 60) {
      return {
        passed: false,
        score: 0,
        salary: 0,
        message: t(
          `${target.name} 董事会短期内拒绝再次面试，需等待 ${60 - gap} 天后方可重新申请。`,
          `The ${targetEn} board declined another interview for now. Please wait ${60 - gap} day(s) to reapply.`
        )
      };
    }
  }

  const winRate = m.matchesManaged > 0 ? m.wins / m.matchesManaged : 0.45;
  let score =
    55 +
    (m.reputation - target.reputation) * 1.45 +
    (m.attributes.mediaHandling ?? 10) * 1.1 +
    m.attributes.negotiation * 0.8 +
    (winRate - 0.5) * 35 +
    m.trophies * 5 +
    (target.aiManager?.isVacant ? 12 : 0) +
    (offerId ? 14 : 0);

  questions.forEach((q, idx) => {
    const opt = q.options[answerIndices[idx] ?? 0];
    if (opt) score += opt.scoreDelta;
  });

  const requiredScore = target.reputation >= 85 ? 84 : target.reputation >= 76 ? 72 : 60;
  const passed =
    score >= requiredScore &&
    (target.reputation >= 85
      ? m.reputation >= target.reputation && m.licenseLevel === '欧足联Pro级'
      : m.reputation >= target.reputation - (offerId ? 4 : 6));
  const salary = Math.round((target.reputation * 980 + m.level * 1250) / 500) * 500;

  if (!passed) {
    state.lastFailedJobDates ??= {};
    state.lastFailedJobDates[targetClubId] = state.currentDate;
    if (offerId) {
      const o = state.jobOffers.find((j) => j.id === offerId);
      if (o) o.status = 'rejected';
    }
    return {
      passed: false,
      score: Math.round(score),
      salary: 0,
      message: t(
        `面试未通过（综合评分 ${Math.round(score)}/${requiredScore}）！${target.name} 认为你当前声望（${m.reputation}）或执教理念尚不足以驾驭该队，60天内不再受理申请。`,
        `Interview unsuccessful (score ${Math.round(score)}/${requiredScore}). ${targetEn} feels your reputation (${m.reputation}) or philosophy is not yet the right fit. You may reapply in 60 days.`
      )
    };
  }

  if (!m.sacked && !offerId && m.clubHistory.length === 1 && m.matchesManaged < 3 && daysBetween(state.seasonStartDate, state.currentDate) < 30) {
    const curClub = state.clubs[state.userClubId];
    return {
      passed: false,
      score: Math.round(score),
      salary: 0,
      message: t(
        `刚签约 ${curClub?.shortName ?? '本队'} 不满 30 天且尚未率队出战3场正式比赛，对方董事会对短期忠诚度心存顾虑，暂缓发出一纸邀约。`,
        `Having been at ${curClub ? displayClubName(curClub, true) : 'your club'} for under 30 days with fewer than 3 official matches, the board questioned your commitment and paused the offer.`
      )
    };
  }

  const res = switchClubJob(state, targetClubId, Math.max(salary, 14_000), 3);
  if (!res.ok) {
    return { passed: false, score: Math.round(score), salary: 0, message: res.message };
  }
  return {
    passed: true,
    score: Math.round(score),
    salary: Math.max(salary, 14_000),
    message: t(
      `面试高分通过（${Math.round(score)}分）！${res.message}`,
      `Interview passed (${Math.round(score)} pts)! ${res.message}`
    )
  };
}

export function switchClubJob(
  state: GameState,
  targetClubId: string,
  salary: number,
  years = 3
): { ok: boolean; message: string } {
  const newClub = state.clubs[targetClubId];
  if (!newClub) return { ok: false, message: t('未找到目标俱乐部。', 'Target club not found.') };
  if (targetClubId === state.userClubId) return { ok: false, message: t('您已在执教该俱乐部。', 'You already manage this club.') };

  const switchCooldown = getJobSwitchCooldownRemaining(state);
  if (switchCooldown > 0) {
    return {
      ok: false,
      message: t(
        `跳槽冷却期中：刚完成换帅履新不久，需间隔 ${JOB_SWITCH_COOLDOWN_DAYS} 天才可再次跳槽（尚余 ${switchCooldown} 天）。`,
        `Job-switch cooldown active: you must wait ${JOB_SWITCH_COOLDOWN_DAYS} days between moves (${switchCooldown} day(s) remaining).`
      )
    };
  }

  const m = state.manager;
  const oldClub = state.clubs[state.userClubId];

  if (m.clubHistory.length > 0) {
    m.clubHistory[0].toSeason = state.season;
  }

  m.clubHistory.unshift({
    clubId: newClub.id,
    clubName: newClub.name,
    fromSeason: state.season,
    matches: 0,
    wins: 0,
    trophies: 0
  });

  m.weeklySalary = salary;
  m.contractEndSeason = state.season + years;
  m.sacked = false;
  m.lastJobSwitchDate = state.currentDate;
  newClub.boardConfidence = 75;
  newClub.boardWarningLevel = 0;
  if (newClub.aiManager) {
    newClub.aiManager.isVacant = false;
    newClub.aiManager.vacantSince = undefined;
  }
  if (oldClub && oldClub.id !== newClub.id && !oldClub.aiManager) {
    oldClub.aiManager = createReplacementAIManager(oldClub, state.currentDate);
  }
  state.pendingBoardMeeting = null;
  state.userClubId = newClub.id;
  // Sync Youth League & Academy scouting region cleanly to the new club's nation!
  if (state.youthLeagues && state.youthLeagues[newClub.country]) {
    state.youthLeague = state.youthLeagues[newClub.country];
  }
  if (state.youthRecruitment) {
    state.youthRecruitment.lastRegion = '本国校园与梯队枢纽';
  }

  for (const p of Object.values(state.players)) {
    if (p.clubId === newClub.id) {
      p.scoutProgress = 100;
    }
  }

  for (const offer of state.jobOffers) {
    if (offer.clubId === targetClubId) offer.status = 'accepted';
    else if (offer.status === 'pending') offer.status = 'rejected';
  }

  const newClubEn = displayClubName(newClub);
  const newClubShortEn = displayClubName(newClub, true);
  const oldClubEn = oldClub ? displayClubName(oldClub) : '';
  state.news.unshift({
    id: uid('news'),
    date: state.currentDate,
    season: state.season,
    title: t(
      `官宣履新：${m.name} 通过面试正式接手 ${newClub.name}！`,
      `Official Appointment: ${m.name} Takes Over at ${newClubEn}!`
    ),
    subtitle: t(
      `${newClub.city} · ${newClub.stadiumName}`,
      `${displayStadium(newClub.stadiumName, getLanguage())}`
    ),
    senderName: t(`${newClub.shortName} 官方新闻官`, `${newClubShortEn} Press Office`),
    senderRole: t('官方公告', 'Official Announcement'),
    body: t(
      `离开 ${oldClub.name} 后，${m.name} 通过董事会严格面试，正式签约成为 ${newClub.name} 主教练，周薪 ${formatWage(salary)}，转会预算 ${formatMoney(newClub.transferBudget)}！`,
      `After leaving ${oldClubEn}, ${m.name} has passed the board interview and signed as head coach of ${newClubEn} on ${formatWage(salary)} with a ${formatMoney(newClub.transferBudget)} transfer budget!`
    ),
    relatedClubIds: [newClub.id, oldClub.id],
    category: 'manager',
    importance: 'breaking',
    read: false
  });

  return {
    ok: true,
    message: t(`签约成功！欢迎来到 ${newClub.name}！`, `Contract signed! Welcome to ${newClubEn}!`)
  };
}

export function applyForClubVacancy(
  state: GameState,
  targetClubId: string
): { ok: boolean; message: string } {
  // Fallback direct path for programmatic checks; UI opens full JobInterviewModal!
  const target = state.clubs[targetClubId];
  if (!target) return { ok: false, message: t('未找到目标俱乐部。', 'Target club not found.') };
  const qs = buildJobInterviewQuestions(state, targetClubId);
  const bestAnswers = qs.map((q) => {
    let bestIdx = 0;
    for (let i = 1; i < q.options.length; i++) {
      if (q.options[i].scoreDelta > q.options[bestIdx].scoreDelta) bestIdx = i;
    }
    return bestIdx;
  });
  const res = evaluateClubInterview(state, targetClubId, bestAnswers, qs);
  return { ok: res.passed, message: res.message };
}

export function rejectJobOffer(
  state: GameState,
  offerId: string
): { ok: boolean; message: string } {
  const offer = state.jobOffers.find((j) => j.id === offerId && j.status === 'pending');
  if (!offer) return { ok: false, message: t('该执教邀请已失效或不存在。', 'This job offer is no longer valid.') };
  offer.status = 'rejected';
  const offerClub = state.clubs[offer.clubId];
  return {
    ok: true,
    message: t(
      `已礼貌婉拒 ${offer.clubName} 的执教面试邀请。`,
      `Politely declined the interview invitation from ${offerClub ? displayClubName(offerClub) : offer.clubName}.`
    )
  };
}

/**
 * Evaluates Board Confidence warning / ultimatum / sacking after poor runs (Req #23).
 */
export function evaluateBoardJobSecurity(state: GameState): void {
  const userClub = state.clubs[state.userClubId];
  const m = state.manager;
  if (m.sacked || m.matchesManaged < 8) return;
  const clubEn = displayClubName(userClub);
  const clubShortEn = displayClubName(userClub, true);

  if (userClub.boardConfidence <= 22) {
    m.sacked = true;
    m.weeklySalary = 0;
    userClub.boardWarningLevel = 3;
    userClub.aiManager = {
      name: '代理看守主帅',
      age: 48,
      nationality: userClub.country,
      reputation: 65,
      tacticsStyle: 'balanced',
      hiredDate: state.currentDate,
      matches: 0,
      wins: 0,
      jobSecurity: 70
    };
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `🚨 官方解雇声明：${userClub.name} 解除 ${m.name} 主帅职务！`,
        `🚨 Official Statement: ${clubEn} Sack Manager ${m.name}!`
      ),
      subtitle: t(
        `董事会信任度跌破底线 (${userClub.boardConfidence}%)`,
        `Board confidence collapsed (${userClub.boardConfidence}%)`
      ),
      senderName: t(`${userClub.shortName} 俱乐部董事会`, `${clubShortEn} Board`),
      senderRole: t('俱乐部主席', 'Club Chairman'),
      body: t(
        `鉴于球队近期战绩持续低迷且未能实现既定赛程目标，董事会痛苦地决定终止与 ${m.name} 的执教合同。`,
        `Following a prolonged slump and failure to meet agreed objectives, the board has regrettably terminated ${m.name}'s contract.`
      ),
      paragraphs: [
        t(
          `请前往「俱乐部/生涯 → 跳槽存档」向空缺帅位或次级/中游俱乐部递交求职，重新开启东山再起之路！`,
          `Visit Club / Career → Jobs to apply for open vacancies and rebuild your managerial career.`
        )
      ],
      relatedClubIds: [userClub.id],
      category: 'board',
      importance: 'breaking',
      read: false,
      actionTab: 'club',
      actionSubTab: 'career',
      actionLabel: t('重新应聘新东家', 'Apply for a New Club')
    });
    return;
  }

  const prevWarn = userClub.boardWarningLevel ?? 0;
  if (userClub.boardConfidence <= 38 && prevWarn < 2) {
    userClub.boardWarningLevel = 2;
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `⚠️ 董事会最后通牒：${userClub.shortName} 主帅席位岌岌可危！`,
        `⚠️ Board Ultimatum: Your Job at ${clubShortEn} Is on the Line!`
      ),
      subtitle: t(
        `信任度 ${userClub.boardConfidence}% · 急需用胜利扭转颓势`,
        `Confidence ${userClub.boardConfidence}% · Urgent wins needed`
      ),
      senderName: t(`${userClub.shortName} 董事会主席`, `${clubShortEn} Chairman`),
      senderRole: t('高层通牒', 'Board Ultimatum'),
      body: t(
        `主席已公开表态要求球队在未来数轮必须迅速抢分，否则将不得不启动换帅预案！请立即调整战术与更衣室士气。`,
        `The chairman has publicly demanded an immediate upturn in results over the coming fixtures or a managerial change will follow. Adjust tactics and lift morale now.`
      ),
      relatedClubIds: [userClub.id],
      category: 'board',
      importance: 'breaking',
      read: false
    });
  } else if (userClub.boardConfidence <= 52 && prevWarn === 0) {
    userClub.boardWarningLevel = 1;
    state.news.unshift({
      id: uid('news'),
      date: state.currentDate,
      season: state.season,
      title: t(
        `董事会内部警示：管理层对近期走势表达关切`,
        `Board Warning: Concerns Raised Over Recent Form`
      ),
      subtitle: t(
        `信任度滑落至 ${userClub.boardConfidence}%`,
        `Confidence dropped to ${userClub.boardConfidence}%`
      ),
      senderName: t(`${userClub.shortName} 体育总监`, `${clubShortEn} Sporting Director`),
      senderRole: t('高层沟通', 'Board Check-In'),
      body: t(
        `俱乐部高层近期开会评估了「${userClub.boardObjective}」完成进度，提醒您留意球员体能伤病与关键场次拿分效率。`,
        `Senior leadership reviewed progress toward our season objective and urged sharper fitness management and results in key fixtures.`
      ),
      relatedClubIds: [userClub.id],
      category: 'board',
      read: false
    });
  } else if (userClub.boardConfidence >= 65 && prevWarn > 0) {
    userClub.boardWarningLevel = 0;
  }
}

export function answerPressConference(
  state: GameState,
  newsId: string,
  choiceIndex: number
): { ok: boolean; message: string } {
  const item = state.news.find((n) => n.id === newsId);
  if (!item || !item.pressChoices || item.pressAnsweredIndex !== undefined) {
    return { ok: false, message: t('该采访已结束。', 'This press conference has already ended.') };
  }
  const choice = item.pressChoices[choiceIndex];
  if (!choice) return { ok: false, message: t('无效选项。', 'Invalid choice.') };

  item.pressAnsweredIndex = choiceIndex;
  item.read = true;

  const club = state.clubs[state.userClubId];
  club.boardConfidence = clamp(club.boardConfidence + choice.confidenceDelta, 10, 100);
  club.influence = clamp((club.influence ?? club.reputation) + (choice.influenceDelta ?? 1), 10, 100);
  state.manager.reputation = clamp(state.manager.reputation + choice.reputationDelta, 1, 99);

  for (const p of Object.values(state.players)) {
    if (p.clubId === club.id) {
      p.morale = clamp(p.morale + choice.moraleDelta, 15, 100);
    }
  }

  return {
    ok: true,
    message: t(`发布会回应已发布：${choice.effectText}`, `Press response delivered: ${choice.effectText}`)
  };
}
