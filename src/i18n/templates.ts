import { CLUB_ZH_TO_EN, PLAYER_ZH_TO_EN } from './entities.generated';
import { UI_ZH_TO_EN } from './uiDict';

export const CJK_RE = /[\u4e00-\u9fff]/;

// Unified exact lookup dictionary (UI + clubs + players)
const EXACT_MAP: Record<string, string> = {
  ...CLUB_ZH_TO_EN,
  ...PLAYER_ZH_TO_EN,
  ...UI_ZH_TO_EN,
};

/**
 * Multi-character ONLY phrase replacements (NEVER put 1-char words here to avoid
 * corrupting compounds like 球场, 分析, 续约, 天空体育, 卓越位置, 任意球队!).
 */
const PHRASE_PAIRS: Array<[string, string]> = Object.entries({
  // Full UI & setup sentences
  '先设定主教练背景（教练证等级、球员履历、战术流派与加点），再挑选中意球队上任': 'Set your manager profile (licence, playing background, tactical style & points), then pick your club.',
  '先设定主教练背景 (教练证等级, 球员履历, 战术流派与加点), 再挑选中意球队上任': 'Set your manager profile (licence, playing background, tactical style & points), then pick your club.',
  '读取本地存档 (支持 20 槽位)': 'Load Local Save (20 Slots)',
  '读取本地存档（支持 20 槽位）': 'Load Local Save (20 Slots)',
  '当前为转会截止日，请先选择加入按小时大厅或跳过截止日！': 'Today is Transfer Deadline Day — join the hourly lobby or skip it!',
  '按照职业足球谈判规则，谈判谈崩后需间隔至少两周才可重新重启接触。': 'Per transfer rules, wait at least 2 weeks after a collapsed deal before re-approaching.',
  '请先出席本次俱乐部董事会会议并签署决议！': 'Please attend the board meeting and sign the resolution first!',
  '该俱乐部主帅席位处于空缺状态，董事会将重点考察您的战术哲学与财政配合度。': 'This seat is vacant; the board will evaluate your tactical vision and budget discipline.',
  '目标俱乐部并非空缺状态，你需要以突出的声望、执教胜率与高度契合的理念打动董事局。': 'This club currently has a manager; you need high reputation, strong win rate, and aligned philosophy.',
  '决定卖人转会费实际划入引援预算池的比例（25%~90%，默认 75%）': 'Share of player sale fees credited to transfer budget (25%–90%, default 75%)',
  '自动承担青训球探地区选才并加速 U18 CA 兑现': 'Funds regional youth scouting and speeds up U18 CA growth',
  '减少训练及比赛意外伤病风险，缩短康复周期': 'Reduces training/match injury risk and shortens recovery time',
  '保障多线并行球探报告出炉速度与高阶 PA 勘探': 'Speeds up parallel scout reports and unlocks accurate PA',
  '直接用于求购球员、支付签字费与浮动条款': 'Used for transfer fees, signing bonuses, and add-ons',
  '提高 U18 试训与地区招聘苗子的初始和潜力上限': 'Boosts U18 trialist starting CA and potential ceiling',
  '增加海外考察名额；达到满级后全面掌握球员潜力评估': 'Adds scouting assignments; unlocks full PA at max level',
  '加快球员 CA 成长速度并降低伤病率': 'Accelerates player CA growth and lowers injury rate',
  '可随时自定义修改全库任意球员的 CA/PA、25 项细分属性、年龄、身价周薪、球探探索度、转会归属，以及俱乐部预算声望与主帅档案，保存即刻生效。': 'Edit any player\'s CA/PA, 25 attributes, age, value, wage, scouting progress, club, plus club finances and manager profile in real time.',
  '载入或开启执教存档后，即可在设置中启用实时编辑器。': 'Load or start a career save to unlock the built-in live editor.',
  '暂无符合筛选条件的球员，请尝试放宽条件或重置筛选。': 'No players match these filters. Try widening or resetting them.',
  '暂无符合筛选条件的自由球员。': 'No free agents match your filters.',
  '暂无符合条件的对比球员，请调整筛选范围。': 'No players available to compare with these filters.',
  '关注列表暂无其他候选球员，请先在转会市场或球员详情页点击「关注收藏」。': 'No shortlisted players yet. Shortlist players from the Market or Player profile.',
  '本赛季联赛暂无统计数据，推进赛程后更新': 'No league stats yet. Advance fixtures to populate.',
  '推进比赛日后自动汇总全欧数据': 'European stats update automatically after matchdays.',
  '已按当前阵型与球员状态智能排定最佳阵容': 'Best XI auto-picked by formation and form',
  '本场比赛已速算完毕，进入下一个工作日': 'Match simulated — advancing to next day',
  '若近期战绩持续低迷将触发解雇，请立刻调整战术抢分！': 'Continued poor form will lead to sacking. Adjust tactics and win points!',
  '董事会最后通牒': 'Board Ultimatum',
  '首席球探专线情报：建议重点追踪': 'Chief Scout Brief: Monitor',
  '首席队医负荷预警：': 'Head Physio Alert: ',
  '首席数据分析师赛前情报：拆解': 'Chief Analyst Pre-Match Brief: ',
  '外派球探网络近期留意到效力于': 'Our scouting network spotted a player at',
  '但多名资深球探对其球场意识与跑动覆盖评价极高': 'and senior scouts praise their game intelligence and work rate',
  '本轮身体监测显示，': 'Latest fitness monitoring shows ',
  '且肌肉反复劳损风险偏高': 'with elevated recurring strain risk',
  '建议尽早启动运动康复中心减负理疗，防止连场高强度对抗诱发拉伤。': 'Recommend scheduling light load rehab to prevent fatigue-related strain.',
  '体育总监市场提案：可重点评估': 'DoF Market Proposal: Evaluate',
  '体育总监市场提案: 可重点评估': 'DoF Market Proposal: Evaluate',
  '引援窗口': 'transfer window',
  '结合我队本赛季多线轮换预算': 'With our multi-competition budget',
  '具备较高性价比操作空间': 'offers strong value on the market',
  '可用转会费': 'available transfer budget',
  '体育总监简报：': 'DoF Briefing: ',
  '体育总监简报: ': 'DoF Briefing: ',
  '合同进入关键续约窗口': 'contract entering key renewal window',
  '为避免球员进入合同年身价贬损或遭豪门免签挖角，建议尽早展开续约谈判。': 'Renew early to avoid value depreciation or a free-transfer exit.',
  '下轮我们将对阵': 'Next up we face',
  '需重点限制其锋线核心': 'Key threat to contain:',
  '重点限制其锋线核心': 'Key threat to contain:',
  '赛前球探报告：深度拆解下轮对手': 'Pre-Match Scout Report:',
  '分析部门已整理完对方近期录像与站位数据供您制定战术': 'Analysts compiled video and positioning notes for tactical prep',
  '训练场观察：': 'Training Watch: ',
  '近期训练状态尤为抢眼': 'standing out in training',
  '本周在分组对抗与战术练习中展现出极佳专注度，教练组建议下场比赛给予充足表现时间。': 'showed sharp focus in drills this week; coaches recommend extra minutes.',
  '媒体聚焦新帅建队思路': 'Media Focus on Manager\'s Vision',
  '记者齐聚一堂，围绕新赛季战术风格与夏窗引援计划向您提问': 'Reporters gathered to ask about your tactical identity and summer transfer plans',
  '战略目标会议 已圆满结束': 'Strategic Targets Meeting Completed',
  '战略目标会议': 'Strategic Targets Meeting',
  '董事会赞赏您的雄心！批复额外引援预算': 'The board applauded your ambition! Extra transfer budget approved',
  '但也提高了对成绩底线的要求': 'along with raised performance expectations',
  '夺取': 'Win',
  '并冲击': 'and challenge for',
  '董事会信心度': 'Board Confidence',
  '董事局要求主教练出席，正式核定本赛季核心考评目标。': 'The board requests your attendance to finalize season objectives.',
  '主要议程：核定本赛季': 'Agenda: Confirm season targets for',
  '与杯赛战绩要求；审议夏窗可用预算': 'and cups; review summer budget',
  '与薪资结构；明确主帅首季/新季执教红线与长远青训规划。': 'and wage structure; align expectations & youth plan.',
  '请点击立即出席董事会完成表态！': 'Tap Attend Now to confirm with the board!',
  '正式执掌': 'appointed manager of',
  '教鞭': '',
  '欢迎来到': 'Welcome to',
  '董事会正式任命': 'The board officially appointed',
  '为一线队主教练': 'as First-Team Manager',
  '球探了解度': 'Scouting knowledge',
  '了解度': 'Knowledge',
  '迷雾阶段': 'fog-of-war stage',
  '考察完成后将缩小 PA 评估区间': 'Completing scouting narrows the PA range',
  '待探明，派遣球探跟踪后可逐项解锁': 'unknown — assign a scout to reveal',
  '具体 CA、PA 及 25 项分项属性暂为估算区间或待探明，派遣球探跟踪后可逐项解锁。': 'Exact CA, PA, and 25 attributes are hidden/estimated. Assign a scout to unlock them.',
  '委派首席球探': 'Delegate Chief Scout',
  '立刻派遣专员跟踪': 'to track now',
  '暂不占球探名额': 'no scout slot used',
  '加入关注名单并查看': 'Shortlist & View',
  '委派体育总监': 'Delegate DoF',
  '先行摸底询价并关注': 'to make initial enquiries',
  '主教练亲自查阅球员档案评估': 'Review Player Profile',
  '委派首席队医': 'Delegate Head Physio',
  '执行理疗与保护性减负': 'for rehab & light load',
  '前往医学中心亲自调度伤病名单': 'Open Medical Center',
  '委派分析室': 'Delegate Analysts',
  '与助教落实赛前战术演练': 'to drill tactical prep',
  '进入战术板由主教练亲自调整站位与心态': 'Adjust Tactics Personally',
  '统筹转会谈判协助、核心球员续约、委派先期压价磋商与冗员处置建议': 'Leads transfer & contract talks, early price probing, and squad sales',
  '统筹一线队战术理解度、临场激励、替补发布会委托与每日训练效果': 'Boosts tactical familiarity, team talks, press delegation & daily training',
  '协助主导日常技战术与新位置适应性训练，团队人数越多训练提效越稳': 'Supports daily tactical & position-retraining sessions',
  '高层核心职责简报与委派台': 'Staff Briefings & Delegation',
  '总监谈判 · 球探情报 · 队医预警 · 分析简报': 'DoF Talks · Scout Reports · Physio Alerts · Analytics',
  '教练组与医疗球探综合加成': 'Coaching, Medical & Scouting Bonuses',
  '总监谈判辅助': 'DoF Talk Bonus',
  '筹码': 'leverage',
  '训练成长倍率': 'Training Multiplier',
  '球探考察加速': 'Scouting Speed',
  '队医减伤比例': 'Injury Reduction',
  '青训潜力加成': 'Youth PA Bonus',
  '在任职能团队': 'Current Staff',
  '自由职员市场': 'Free Staff Market',
  '首席球探办公室': 'Chief Scout Office',
  '首席战术数据分析师': 'Chief Tactical Analyst',
  '运动医学中心首席队医': 'Head of Sports Medicine',
  '满级球探网络已完全洞察潜力': 'Max scouting reveals full PA',
  '升至满级全面洞察潜力': 'max level reveals exact PA',
  '评估区间': 'estimated range',
  '市场参考估值': 'Est. market value',
  '体能/肌肉疲劳提示': 'Fatigue / Muscle Load Warning',
  '当前体能为': 'current fitness is',
  '攻防特征': 'Tactical Profile',
  '现场抽签已开启！决定上下半区淘汰对阵': 'Live draw is open! Determine the knockout bracket',
  '现场嘉宾刚刚抽出的签位：': 'Just drawn live:',
  '现场抽签最新播报：': 'Latest draw update:',
  '现场记者邀请您对本次足坛盛典发表主帅致辞：': 'Press invites your reaction to this award ceremony:',
  '盈余资金直接影响青训、康复与引援': 'Surplus directly boosts youth, medical & transfers',
  '出售球员收益留成比例': 'Transfer Revenue Retained',
  '从账面盈利拨付': 'Allocate from Balance',
  '打开内置实时编辑器': 'Open Live Editor',
  '确认首发并开球 (3D直播)': 'Confirm XI & Kick Off (3D)',
  '确认首发并开球': 'Confirm XI & Kick Off',
  '进入 3D 比赛日': 'Enter 3D Matchday',
  '进入 3D Matchday': 'Enter 3D Matchday',
  '速算本场': 'Sim Match',
  '资金与预算': 'Balance & Budget',
  '提示：可在赛事/新闻/转会中点击任意球队并“加关注”以同步切换': 'Tip: Follow any club from Comps, News, or Transfers to pin it here',
  '提示: 可在赛事/新闻/转会中点击任意球队并"加关注"以同步切换': 'Tip: Follow any club from Comps, News, or Transfers to pin it here',
  '基本资料与战绩': 'Overview & Form',
  '近年联赛排名走势': 'Recent League Positions',
  '完整赛程与数据 ›': 'Full Fixtures & Stats ›',
  '参观 3D 球场': '3D Stadium Tour',
  '可容纳': 'Capacity ',
  '米克尔·阿尔特塔': 'Mikel Arteta',
  '乌奈·埃梅里': 'Unai Emery',
  '阿尔塞纳·温格': 'Arsène Wenger',
  '瓜迪奥拉': 'Pep Guardiola',
  '克洛普': 'Jürgen Klopp',
  '阿尔内·斯洛特': 'Arne Slot',
  '马雷斯卡': 'Enzo Maresca',
  '安切洛蒂': 'Carlo Ancelotti',
  '哈维·阿隆索': 'Xabi Alonso',
  '弗里克': 'Hansi Flick',
  '西蒙尼': 'Diego Simeone',
  '因扎吉': 'Simone Inzaghi',
  '图赫尔': 'Thomas Tuchel',
  '恩里克': 'Luis Enrique',
  '周度营收': 'Weekly Revenue',
  '周度支出': 'Weekly Expense',
  '周薪支出与基地维护费': 'Wages & Facility Upkeep',
  '商业赞助与联赛转播分成': 'Sponsorship & TV Revenue',
  '设施与青训维护': 'Facilities & Youth',
  '欧战积分': 'UEFA Pts',
  '账户现金': 'Cash Balance',
  '售出留成': 'Retained',
  '十五区位置熟练度图谱': '15-Zone Positional Familiarity',
  '球员新位置专项改造培养': 'Position Retraining',
  '选择培养目标新位置...': 'Select target position...',
  '卓越位置': 'Natural',
  '胜任位置': 'Accomplished',
  '客串降效': 'Unfamiliar',
  '位置分布图': 'Position Map',
  '死敌禁转': 'Rival Blocked',
  '合同临期': 'Expiring Soon',
  '高潜新星': 'Wonderkids',
  '欧冠区': 'UCL Zone',
  '欧战区': 'UEFA Zone',
  '末3降级': 'Bottom 3 Relegated',
  '主转播机位': 'Main TV Cam',
  '雨战湿滑-拼抢激烈': 'Wet Pitch · Fierce Duels',
  '爆满球迷助威下': 'in front of a packed crowd',
  '今日比赛基调': 'Match Tone',
  '门将超神状态': 'GK in inspired form',
  '前场压迫': 'high pressing',
  '均衡控制': 'balanced control',
  '防守反击': 'counter-attack',
  '体育总监评估': 'DoF Assessment',
  '当打之年核心定价': 'Prime-age core valuation',
  '接近市场估值': 'near market value',
  '预估成交价约': 'Est. deal price',
  '递交正式报价函': 'formal bid submitted',
  '永久转会架构 (分期+浮动)': 'Permanent Deal (Inst. + Add-ons)',
  '租借协议 (含买断)': 'Loan Deal (w/ Option)',
  '第一步：俱乐部转会费用结构': 'Step 1: Club Fee Structure',
  '卖方预期参考价': 'Seller guide price',
  '滑动或手动输入任意数额': 'Slide or enter any exact amount',
  '发送转会报价': 'Submit Transfer Bid',
  '提交续约合同': 'Submit Contract Offer',
  '更衣室一对一谈话': '1-on-1 Player Talk',
  '表扬表现': 'Praise Form',
  '鼓励训练': 'Encourage Training',
  '承诺轮换': 'Promise Rotation',
  '提前解除合同': 'Mutual Termination',
  '需支付违约金': 'Compensation fee',
  '续约与挂牌': 'Contract & Listing',
  '续约/操作': 'Contract',
  '生涯总计成就里程碑档案': 'Career Milestones & Records',
  '个人获奖分类奖杯柜': 'Personal Trophy Cabinet',
  '历史身价走势图': 'Market Value History',
  '生涯历年赛季数据明细': 'Season-by-Season Career Stats',
  '俱乐部简介': 'Club Profile',
  '暂无个人周期/年度评奖入选记录，持续赛场高分即可冲击周最佳、POTM 与金球奖榜单！': 'No individual awards yet. Keep posting high ratings to contend for TOTW, POTM & Ballon d\'Or!',
  '边路推进与高压控球兼具，三前锋持续压迫防线 · 支持拖拽球员卡片至场上或点击互换': 'Wide buildup & high press with a front three. Drag or tap players to swap positions.',
  '正在密切关注': 'is closely monitoring',
  '体育总监': 'Director of Football',
  '助理教练': 'Assistant Manager',
  '首席球探': 'Chief Scout',
  '首席队医': 'Head Physio',
  '球探情报': 'Scout Report',
  '分析报告': 'Analyst Report',
  '全球商业推广': 'Global Marketing',
  '提升影响力解锁顶级赞助': 'Unlock Top Sponsors',
  '解锁顶级赞助': 'Unlock Top Sponsors',
  '提升影响力': 'Boost Power',
  '球探网络': 'Scouting',
  '阵中': 'of',
  '丹尼·布林德': 'Danny Blind',
  '马塞洛·加拉多': 'Marcelo Gallardo',
  '路易斯·梅内塞斯': 'Luís Menezes',
  '周海滨': 'Zhou Haibin',
  '卡洛斯·奎罗斯': 'Carlos Queiroz',
  '亨里克·拉尔森': 'Henrik Larsson',
  '埃里克·拉姆齐': 'Eric Ramsay',
  '训练动态': 'Training',
  '训练观察': 'Training Watch',
  '财务商务': 'Finance',
  '欧战抽签': 'UEFA Draw',
  '联赛战绩': 'League Form',
  '比赛日': 'Matchday',
  '热身赛': 'Friendly',
  '替补席': 'Bench',
  '一线队': 'First Team',
  '球场': 'Stadium',
  '球员': 'Player',
  '球探': 'Scout',
  '市场': 'Market',
  '预算': 'Budget',
  '上限': 'Cap',
  '已签': 'Signed',
  '票价': 'Ticket',
  '球衣': 'Shirt',
  '上座率': 'Attendance',
  '影响力': 'Power',
  '均分': 'Avg',
  '胜率': 'Win Rate',
  '现任': 'Current',
  '现役任期': 'Current Spell',
  '在任时长': 'Tenure',
  '执教胜率': 'Win Rate',
  '建队于': 'Founded',
  '教练': 'Coach',
  '主帅': 'Manager',
  '声望': 'Rep',
  '薪资': 'Wages',
  '门票': 'Tickets',
  '周边': 'Merch',
  '赞助': 'Sponsors',
  '转播': 'TV',
  '总成本': 'Total Cost',
  '周薪': 'Wage',
  '合同': 'Contract',
  '续约': 'Renewal',
  '解约': 'Release',
  '定位': 'Role',
  '熟练': 'Familiar',
  '生疏': 'Unfamiliar',
  '最佳': 'Best',
  '战术': 'Tac',
  '指导': 'Coach',
  '评估': 'Eval',
  '医疗': 'Med',
  '中场': 'MID',
  '后卫': 'DEF',
  '前锋': 'FWD',
  '门将': 'GK',
  '效力于': 'at',
  '对阵': 'vs',
  '迎战': 'vs',
  '惯用': 'prefers',
  '阵型': 'formation',
  '倾向': 'favors',
  '推荐': 'Rec',
  '建议': 'Recommend',
  '认为': 'believes',
  '拒绝展开个人谈判': 'declined personal talks',
  '暂时缺乏足够竞技吸引力': 'lacks sufficient sporting appeal',
  '希望争夺欧冠与最高级别荣誉': 'wants Champions League and top trophies',
  '星期一': 'Mon',
  '星期二': 'Tue',
  '星期三': 'Wed',
  '星期四': 'Thu',
  '星期五': 'Fri',
  '星期六': 'Sat',
  '星期日': 'Sun',
  '星期天': 'Sun',
})
  .filter(([k]) => k.length >= 2)
  .sort((a, b) => b[0].length - a[0].length);

// Sort club/player/UI terms longest-first (STRICTLY >= 2 chars!)
const ENTITY_PAIRS: Array<[string, string]> = Object.entries({
  ...UI_ZH_TO_EN,
  ...CLUB_ZH_TO_EN,
  ...PLAYER_ZH_TO_EN,
})
  .filter(([k, v]) => k.length >= 2 && CJK_RE.test(k) && k !== v)
  .sort((a, b) => b[0].length - a[0].length);

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_MAP: Record<string, string> = {
  一: 'Mon', 二: 'Tue', 三: 'Wed', 四: 'Thu', 五: 'Fri', 六: 'Sat', 日: 'Sun', 天: 'Sun',
};

function fmtAmount(numStr: string, unit: string): string {
  const n = parseFloat(numStr.replace(/,/g, ''));
  if (!Number.isFinite(n)) return numStr + unit;
  if (unit === '亿') {
    const m = n * 100;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (n >= 100) {
    const m = n / 100;
    return `${m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
  }
  const k = Math.round(n * 10);
  return `${k}k`;
}

/**
 * Translates a single Chinese UI or dynamic string into natural football English.
 * Returns immediately if input contains zero CJK characters.
 */
export function translateTextToEnglish(input: string): string {
  if (!input || !CJK_RE.test(input)) return input;

  const trimmed = input.trim();
  const leadingWs = input.slice(0, input.length - input.trimStart().length);
  const trailingWs = input.slice(input.trimEnd().length);

  // 1. Exact O(1) dictionary hit (UI, clubs, players)
  const exact = EXACT_MAP[trimmed];
  if (exact) return leadingWs + exact + trailingWs;

  let s = trimmed;

  // 2. Structured numeric/date/counter regexes (safe, never corrupt unrelated words!)
  // Full date: 2026年7月22日 · 星期三
  s = s.replace(/(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*[·•,]\s*星期([一二三四五六日天]))?/g, (_, y, m, d, wd) => {
    const mi = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
    const datePart = `${MONTH_ABBR[mi]} ${parseInt(d, 10)}, ${y}`;
    return wd ? `${datePart} · ${WEEKDAY_MAP[wd] || ''}` : datePart;
  });
  // Year + Month: 2030年6月
  s = s.replace(/(\d{4})年(\d{1,2})月/g, (_, y, m) => {
    const mi = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
    return `${MONTH_ABBR[mi]} ${y}`;
  });
  // Duration: 6年6个月 / 21年7个月
  s = s.replace(/(\d+)年(\d+)个?月/g, '$1y $2m');
  s = s.replace(/至\s*(\d{4})\s*年底/g, 'until $1');
  s = s.replace(/(\d{4})\s*年底/g, 'End of $1');
  s = s.replace(/(\d{4})\/(\d{2})\s*赛季/g, '$1/$2 Season');
  s = s.replace(/第\s*(\d{4})\s*赛季/g, 'Season $1');
  s = s.replace(/保存于\s*/g, 'Saved ');
  s = s.replace(/(\d{4})\s*夏窗转会/g, '$1 Summer Transfer');
  s = s.replace(/(\d{4})\s*冬窗转会/g, '$1 Winter Transfer');
  s = s.replace(/夏窗\s*([\d/-]+)/g, 'Summer $1');
  s = s.replace(/冬窗\s*([\d/-]+)/g, 'Winter $1');
  s = s.replace(/已载入\s*(.+?)\s*存档/g, 'Loaded $1');
  s = s.replace(/季前热身赛\s*#(\d+)/g, 'Pre-Season #$1');

  // Money units
  s = s.replace(/([€£$])?\s*([+-]?[\d,]+(?:\.\d+)?)\s*(亿|万)(\/周)?/g, (_, sym, num, unit, perWk) => {
    return `${sym || ''}${fmtAmount(num, unit)}${perWk ? '/wk' : ''}`;
  });
  s = s.replace(/([€£$])\s*([\d,]+)\s*\/\s*周/g, '$1$2/wk');
  s = s.replace(/赔\s*([€£$][\d.KMk]+)/g, 'Fee $1');
  s = s.replace(/([\d,]+)\s*座/g, '$1 seats');

  // Player cards, tactics, tables, counters
  s = s.replace(/\(射(\d+)\/传(\d+)\)/g, '(Fin $1 / Pas $2)');
  s = s.replace(/第\s*(\d+)\s*名/g, '#$1');
  s = s.replace(/距下场还有\s*(\d+)\s*天/g, '$1d to next match');
  s = s.replace(/(\d+)\s*胜\s*(\d+)\s*平\s*(\d+)\s*负/g, '$1W $2D $3L');
  s = s.replace(/(\d+)\s*场\s*[·•\s]\s*(\d+)\s*球\s*(\d+)\s*助/g, '$1 apps · $2G $3A');
  s = s.replace(/(\d+)\s*场/g, '$1 apps');
  s = s.replace(/(\d+)\s*球/g, '$1G');
  s = s.replace(/(\d+)\s*助/g, '$1A');
  s = s.replace(/(\d+)\s*分(?![钟析布])/g, '$1 pts');
  s = s.replace(/(\d+)\s*岁/g, ' $1 yo');
  s = s.replace(/(\d+)\s*天/g, '$1d');
  s = s.replace(/(\d+)\s*次/g, '$1x');
  s = s.replace(/(\d+)\s*年(?=\)|$|\s)/g, '$1y');
  s = s.replace(/剩\s*(\d+)\s*年/g, '$1y left');
  s = s.replace(/合同至\s*(\d{4})\s*\((\d+)\s*y?\)/g, 'Exp $1 ($2y)');
  s = s.replace(/合同至\s*(\d{4})/g, 'Exp $1');
  s = s.replace(/共\s*(\d+)\s*队/g, '$1 Clubs');
  s = s.replace(/第\s*(\d+)\s*\/\s*(\d+)\s*轮/g, 'Rd $1/$2');
  s = s.replace(/第\s*(\d+)\s*轮/g, 'Round $1');
  s = s.replace(/(\d+)\s*强/g, 'Round of $1');
  s = s.replace(/本季[:：]\s*/g, 'Season: ');
  s = s.replace(/均分\s*([\d.-]+)/g, 'Avg $1');
  s = s.replace(/当前熟练\s*(\d+[%％])/g, 'Current $1');
  s = s.replace(/一线队\s*\((\d+)\)/g, 'First Team ($1)');
  s = s.replace(/替补席\s*\((\d+\/\d+)/g, 'Bench ($1');
  s = s.replace(/职员\s*\((\d+)\)/g, 'Staff ($1)');
  s = s.replace(/青训\s*\((\d+)\)/g, 'Youth ($1)');
  s = s.replace(/医学\s*\((\d+)\)/g, 'Medical ($1)');
  s = s.replace(/收件箱\s*\((\d+)\)/g, 'Inbox ($1)');
  s = s.replace(/足坛资讯\s*\((\d+)\)/g, 'World News ($1)');
  s = s.replace(/全部\s*\((\d+)\)/g, 'All ($1)');
  s = s.replace(/未读\s*\((\d+)\)/g, 'Unread ($1)');
  s = s.replace(/关注\s*\((\d+)\)/g, 'Shortlist ($1)');
  s = s.replace(/推销\s*\((\d+)\)/g, 'Agent Offers ($1)');
  s = s.replace(/自由\s*\((\d+)\)/g, 'Free ($1)');
  s = s.replace(/球探\s*\((\d+)\)/g, 'Scouts ($1)');
  s = s.replace(/报价\s*\((\d+)\)/g, 'Offers ($1)');
  s = s.replace(/换人\s*\((\d+\/\d+)\)/g, 'Subs ($1)');
  s = s.replace(/参赛注册\s*\((\d+\/\d+)\)/g, 'Register ($1)');
  s = s.replace(/Lv\.(\d+)\s*([（(]?满级[）)]?)?/g, 'Lv.$1 ');
  s = s.replace(/(\d+)\s*人(?=$|\s|\))/g, '$1');
  s = s.replace(/(\d+)\s*项/g, '$1 items');
  s = s.replace(/(\d+)\s*份/g, '$1 deals');
  s = s.replace(/\/周/g, '/wk');
  s = s.replace(/(\d{4})年/g, '$1');

  if (!CJK_RE.test(s)) return leadingWs + normalizePunctuation(s) + trailingWs;

  // 3. Re-check exact dictionary after regex normalization
  const exactAfter = EXACT_MAP[s.trim()];
  if (exactAfter) return leadingWs + exactAfter + trailingWs;

  // 4. Multi-character domain phrase pairs (safe!)
  for (const [zh, en] of PHRASE_PAIRS) {
    if (s.includes(zh)) {
      s = s.split(zh).join(en ? ` ${en} ` : ' ');
      if (!CJK_RE.test(s)) return leadingWs + normalizePunctuation(s) + trailingWs;
    }
  }

  // 5. Entity fallback (clubs, players, UI terms >= 2 chars)
  for (const [zh, en] of ENTITY_PAIRS) {
    if (s.includes(zh)) {
      s = s.split(zh).join(` ${en} `);
      if (!CJK_RE.test(s)) return leadingWs + normalizePunctuation(s) + trailingWs;
    }
  }

  return leadingWs + normalizePunctuation(s) + trailingWs;
}

function normalizePunctuation(s: string): string {
  return s
    .replace(/，/g, ', ')
    .replace(/。/g, '. ')
    .replace(/：/g, ': ')
    .replace(/；/g, '; ')
    .replace(/！/g, '! ')
    .replace(/？/g, '? ')
    .replace(/（/g, ' (')
    .replace(/）/g, ') ')
    .replace(/％/g, '%')
    .replace(/「/g, '"')
    .replace(/」/g, '"')
    .replace(/【/g, '[')
    .replace(/】/g, '] ')
    .replace(/、/g, ', ')
    .replace(/《/g, '"')
    .replace(/》/g, '"')
    .replace(/—+/g, ' — ')
    .replace(/Lv\.\s*Lv\./gi, 'Lv.')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?%)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .replace(/(\d)(yo|apps)/g, '$1 $2')
    .replace(/([a-z0-9])(Season)/g, '$1 $2')
    .replace(/([a-z0-9.])(estimated)/g, '$1 $2')
    .trim();
}
