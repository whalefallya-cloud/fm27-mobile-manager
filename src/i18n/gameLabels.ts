import { loadUserPreferences, type LanguageCode } from '../utils/userPreferences';
import { fictionalLeagueName, registerFictionalTextMapping } from '../utils/fictionalNames';
import type {
  DetailedRole,
  FormationId,
  Mentality,
  Position,
  SquadStatus,
  StaffRole,
  TrainingFocus,
  TrainingIntensity
} from '../types/game';

export const COUNTRY_EN: Record<string, string> = {
  '英格兰': 'England',
  '西班牙': 'Spain',
  '意大利': 'Italy',
  '德国': 'Germany',
  '法国': 'France',
  '荷兰': 'Netherlands',
  '葡萄牙': 'Portugal',
  '巴西': 'Brazil',
  '阿根廷': 'Argentina',
  '中国': 'China',
  '挪威': 'Norway',
  '比利时': 'Belgium',
  '克罗地亚': 'Croatia',
  '乌拉圭': 'Uruguay',
  '哥伦比亚': 'Colombia',
  '埃及': 'Egypt',
  '摩洛哥': 'Morocco',
  '塞内加尔': 'Senegal',
  '尼日利亚': 'Nigeria',
  '科特迪瓦': 'Ivory Coast',
  '加纳': 'Ghana',
  '喀麦隆': 'Cameroon',
  '阿尔及利亚': 'Algeria',
  '日本': 'Japan',
  '韩国': 'South Korea',
  '澳大利亚': 'Australia',
  '美国': 'USA',
  '加拿大': 'Canada',
  '墨西哥': 'Mexico',
  '瑞士': 'Switzerland',
  '奥地利': 'Austria',
  '波兰': 'Poland',
  '丹麦': 'Denmark',
  '瑞典': 'Sweden',
  '苏格兰': 'Scotland',
  '威尔士': 'Wales',
  '爱尔兰': 'Ireland',
  '北爱尔兰': 'Northern Ireland',
  '塞尔维亚': 'Serbia',
  '乌克兰': 'Ukraine',
  '土耳其': 'Turkey',
  '希腊': 'Greece',
  '捷克': 'Czechia',
  '斯洛伐克': 'Slovakia',
  '斯洛文尼亚': 'Slovenia',
  '匈牙利': 'Hungary',
  '罗马尼亚': 'Romania',
  '厄瓜多尔': 'Ecuador',
  '智利': 'Chile',
  '秘鲁': 'Peru',
  '巴拉圭': 'Paraguay',
  '委内瑞拉': 'Venezuela',
  '芬兰': 'Finland',
  '冰岛': 'Iceland',
  '俄罗斯': 'Russia',
  '波黑': 'Bosnia & Herz.',
  '阿尔巴尼亚': 'Albania',
  '北马其顿': 'North Macedonia',
  '格鲁吉亚': 'Georgia',
  '几内亚': 'Guinea',
  '马里': 'Mali',
  '布基纳法索': 'Burkina Faso',
  '伊朗': 'Iran',
  '沙特阿拉伯': 'Saudi Arabia',
  '新西兰': 'New Zealand',
  '乌兹别克斯坦': 'Uzbekistan',
  '安哥拉': 'Angola',
  '突尼斯': 'Tunisia',
  '刚果民主共和国': 'DR Congo',
  '佛得角': 'Cape Verde',
  '牙买加': 'Jamaica',
  '哥斯达黎加': 'Costa Rica',
  '巴拿马': 'Panama',
  '保加利亚': 'Bulgaria',
  '黑山': 'Montenegro',
  '科索沃': 'Kosovo',
  '以色列': 'Israel',
  '亚美尼亚': 'Armenia',
  '阿塞拜疆': 'Azerbaijan',
  '南非': 'South Africa',
  '赞比亚': 'Zambia',
  '莫桑比克': 'Mozambique',
  '多哥': 'Togo',
  '贝宁': 'Benin',
  '加蓬': 'Gabon',
};

export const LEAGUE_EN: Record<string, string> = {
  premier_league: 'Premier League',
  championship: 'EFL Championship',
  la_liga: 'La Liga',
  segunda: 'Segunda División',
  serie_a: 'Serie A',
  serie_b: 'Serie B',
  bundesliga: 'Bundesliga',
  bundesliga_2: '2. Bundesliga',
  ligue_1: 'Ligue 1',
  ligue_2: 'Ligue 2',
  eredivisie: 'Eredivisie',
  eerste_divisie: 'Eerste Divisie',
  primeira_liga: 'Primeira Liga',
  liga_portugal_2: 'Liga Portugal 2',
  super_lig: 'Süper Lig',
  pro_league: 'Jupiler Pro League',
  scottish_prem: 'Scottish Premiership',
  austrian_bl: 'Austrian Bundesliga',
  swiss_super: 'Swiss Super League',
  saudi_pro_league: 'Saudi Pro League',
  ucl: 'UEFA Champions League',
  uel: 'UEFA Europa League',
  uecl: 'UEFA Conference League',
  cup_eng: 'FA Cup',
  cup_eng_lg: 'Carabao Cup',
  cup_esp: 'Copa del Rey',
  cup_ita: 'Coppa Italia',
  cup_ger: 'DFB-Pokal',
  cup_fra: 'Coupe de France',
  cup_ned: 'KNVB Cup',
  cup_por: 'Taça de Portugal',
  cup_por_lg: 'Taça da Liga',
  cup_tur: 'Turkish Cup',
  cup_bel: 'Belgian Cup',
  cup_sco: 'Scottish Cup',
  cup_aut: 'Austrian Cup',
  cup_sui: 'Swiss Cup',
  cup_sau: 'King Cup',
};

export const LEAGUE_ZH_TO_EN: Record<string, string> = {
  '英超': 'Premier League',
  '英冠': 'EFL Championship',
  '西甲': 'La Liga',
  '西乙': 'Segunda División',
  '意甲': 'Serie A',
  '意乙': 'Serie B',
  '德甲': 'Bundesliga',
  '德乙': '2. Bundesliga',
  '法甲': 'Ligue 1',
  '法乙': 'Ligue 2',
  '荷甲': 'Eredivisie',
  '荷乙': 'Eerste Divisie',
  '葡超': 'Primeira Liga',
  '葡甲': 'Liga Portugal 2',
  '土超': 'Süper Lig',
  '比甲': 'Jupiler Pro League',
  '苏超': 'Scottish Premiership',
  '奥甲': 'Austrian Bundesliga',
  '瑞超': 'Swiss Super League',
  '沙特联': 'Saudi Pro League',
  '英格兰超级联赛': 'Premier League',
  '英格兰冠军联赛': 'EFL Championship',
  '西班牙甲级联赛': 'La Liga',
  '西班牙乙级联赛': 'Segunda División',
  '意大利甲级联赛': 'Serie A',
  '意大利乙级联赛': 'Serie B',
  '德国甲级联赛': 'Bundesliga',
  '德国乙级联赛': '2. Bundesliga',
  '法国甲级联赛': 'Ligue 1',
  '法国乙级联赛': 'Ligue 2',
  '荷兰甲级联赛': 'Eredivisie',
  '荷兰乙级联赛': 'Eerste Divisie',
  '葡萄牙超级联赛': 'Primeira Liga',
  '葡萄牙甲级联赛': 'Liga Portugal 2',
  '土耳其超级联赛': 'Süper Lig',
  '比利时甲级联赛': 'Jupiler Pro League',
  '苏格兰超级联赛': 'Scottish Premiership',
  '奥地利超级联赛': 'Austrian Bundesliga',
  '瑞士超级联赛': 'Swiss Super League',
  '沙特职业联赛': 'Saudi Pro League',
  '土耳其杯': 'Turkish Cup',
  '比利时杯': 'Belgian Cup',
  '苏格兰足总杯': 'Scottish Cup',
  '奥地利杯': 'Austrian Cup',
  '瑞士杯': 'Swiss Cup',
  '沙特国王杯': 'King Cup',
  '欧冠': 'Champions League',
  '欧联': 'Europa League',
  '欧联杯': 'Europa League',
  '欧协联': 'Conference League',
  '季前热身赛': 'Pre-Season Friendly',
};

export const POSITION_EN: Record<Position, string> = {
  GK: 'GK',
  DEF: 'DEF',
  MID: 'MID',
  FWD: 'FWD',
};

export const ROLE_EN: Record<DetailedRole, string> = {
  GK: 'Goalkeeper',
  CB: 'Center-Back',
  LB: 'Left-Back',
  RB: 'Right-Back',
  LWB: 'Left Wing-Back',
  RWB: 'Right Wing-Back',
  DM: 'Defensive Mid',
  CM: 'Central Mid',
  CAM: 'Attacking Mid',
  LM: 'Left Mid',
  RM: 'Right Mid',
  LW: 'Left Winger',
  RW: 'Right Winger',
  CF: 'Second Striker',
  ST: 'Striker',
};

export const SQUAD_STATUS_EN: Record<SquadStatus, string> = {
  '明星球员': 'Star Player',
  '重要球员': 'Important Player',
  '常规首发': 'Regular Starter',
  '轮换': 'Squad Rotation',
  '替补': 'Backup',
  '突破新星': 'Breakthrough Prospect',
  '青训': 'Youth Prospect',
};

/** Legacy 4-tier values (old saves, pre-normalization) still display sensibly. */
const LEGACY_SQUAD_STATUS_LABEL: Record<string, { zh: string; en: string }> = {
  '核心主力': { zh: '重要球员', en: 'Important Player' },
  '重要轮换': { zh: '轮换', en: 'Squad Rotation' },
  '替补球员': { zh: '替补', en: 'Backup' },
  '未来新星': { zh: '突破新星', en: 'Breakthrough Prospect' }
};

export const STAFF_ROLE_EN: Record<StaffRole, string> = {
  director_of_football: 'Director of Football',
  assistant: 'Assistant Manager',
  coach: 'First-Team Coach',
  chief_scout: 'Chief Scout',
  scout: 'Scout',
  fitness_coach: 'Fitness Coach',
  gk_coach: 'Goalkeeper Coach',
  youth_head: 'Head of Youth Dev',
  youth_coach: 'Youth Coach',
  head_physio: 'Head Physio',
  physio: 'Physio',
  analyst: 'Chief Analyst',
};

export const TRAINING_FOCUS_EN: Record<TrainingFocus, { label: string; desc: string }> = {
  balanced: { label: 'Balanced', desc: 'Improves First Touch, Passing & Decisions' },
  attacking: { label: 'Attacking', desc: 'Boosts Finishing, Dribbling & Composure' },
  defending: { label: 'Defending', desc: 'Trains Tackling, Positioning & Strength' },
  physical: { label: 'Fitness', desc: 'Focuses on Pace, Stamina & Agility' },
  tactical: { label: 'Tactical', desc: 'Develops Vision, Passing & Positioning' },
  cohesion: { label: 'Team Cohesion', desc: 'Strengthens squad chemistry & tactical unity' },
  recovery: { label: 'Recovery', desc: 'Fastest fitness recovery, minimal injury risk' },
};

export const TRAINING_INTENSITY_EN: Record<TrainingIntensity, { label: string; desc: string }> = {
  light: { label: 'Light', desc: 'Faster recovery, slower growth' },
  normal: { label: 'Standard', desc: 'Balanced growth and fitness' },
  intense: { label: 'Intense', desc: 'Faster growth, slightly higher injury risk' },
};

export const MENTALITY_EN: Record<Mentality, string> = {
  defensive: 'Defensive',
  balanced: 'Balanced',
  attacking: 'Attacking',
  gegenpress: 'Gegenpress',
};

export const FORMATION_DESC_EN: Record<FormationId, string> = {
  '4-3-3': 'Wide buildup & high press with a front three. Drag or tap players to swap.',
  '4-2-3-1': 'Solid double pivot backing a creative No.10 and lone striker.',
  '4-4-2': 'Classic balanced shape with twin strikers and wide wingers.',
  '3-5-2': 'Wing-backs dominate the flanks while two forwards attack the box.',
  '5-3-2': 'Compact low block built for fast transitions and counters.',
  '4-1-4-1': 'Disciplined anchor shielding a five-man midfield wall.',
};

export const displayCountry = (nat: string, lang: LanguageCode): string =>
  lang === 'en' ? COUNTRY_EN[nat] || nat : nat;

export const displayLeague = (
  league: { id?: string; name: string } | string | undefined,
  lang: LanguageCode
): string => {
  if (!league) return '';
  if ((loadUserPreferences().nameMode ?? 'real') === 'fictional') {
    let key = typeof league === 'string' ? league : league.id || league.name;
    if (!(key in LEAGUE_EN)) {
      const en = LEAGUE_ZH_TO_EN[key];
      const byEn = en && Object.entries(LEAGUE_EN).find(([, v]) => v === en);
      if (byEn) key = byEn[0];
    }
    const fic = fictionalLeagueName(key);
    if (typeof league !== 'string') registerFictionalTextMapping(league.name, fic.zh);
    else registerFictionalTextMapping(league, fic.zh);
    return lang === 'en' ? fic.en : fic.zh;
  }
  if (typeof league === 'string') {
    return lang === 'en' ? LEAGUE_EN[league] || LEAGUE_ZH_TO_EN[league] || league : league;
  }
  if (lang !== 'en') return league.name;
  return (league.id && LEAGUE_EN[league.id]) || LEAGUE_ZH_TO_EN[league.name] || league.name;
};

export const displaySquadStatus = (status: string, lang: LanguageCode): string => {
  const legacy = LEGACY_SQUAD_STATUS_LABEL[status];
  if (legacy) return lang === 'en' ? legacy.en : legacy.zh;
  return lang === 'en' ? SQUAD_STATUS_EN[status as SquadStatus] || status : status;
};

export const displayStaffRole = (role: StaffRole, zhLabel: string, lang: LanguageCode): string =>
  lang === 'en' ? STAFF_ROLE_EN[role] || zhLabel : zhLabel;

export const displayCity = (city: string, lang: LanguageCode): string => {
  if (lang !== 'en') return city;
  const CITY_EN: Record<string, string> = {
    '伦敦': 'London', '曼彻斯特': 'Manchester', '利物浦': 'Liverpool', '伯明翰': 'Birmingham',
    '纽卡斯尔': 'Newcastle', '布莱顿': 'Brighton', '布伦特福德': 'Brentford', '伯恩茅斯': 'Bournemouth',
    '诺丁汉': 'Nottingham', '莱斯特': 'Leicester', '南安普顿': 'Southampton', '伊普斯维奇': 'Ipswich',
    '狼队': 'Wolverhampton', '伍尔弗汉普顿': 'Wolverhampton', '利兹': 'Leeds', '谢菲尔德': 'Sheffield',
    '桑德兰': 'Sunderland', '伯恩利': 'Burnley', '马德里': 'Madrid', '巴塞罗那': 'Barcelona',
    '塞维利亚': 'Seville', '瓦伦西亚': 'Valencia', '毕尔巴鄂': 'Bilbao', '圣塞巴斯蒂安': 'San Sebastián',
    '比利亚雷亚尔': 'Villarreal', '赫罗纳': 'Girona', '米兰': 'Milan', '都灵': 'Turin',
    '罗马': 'Rome', '那不勒斯': 'Naples', '佛罗伦萨': 'Florence', '贝加莫': 'Bergamo',
    '博洛尼亚': 'Bologna', '热那亚': 'Genoa', '科莫': 'Como', '威尼斯': 'Venice',
    '帕尔马': 'Parma', '慕尼黑': 'Munich', '多特蒙德': 'Dortmund', '勒沃库森': 'Leverkusen',
    '莱比锡': 'Leipzig', '法兰克福': 'Frankfurt', '斯图加特': 'Stuttgart', '沃尔夫斯堡': 'Wolfsburg',
    '门兴格拉德巴赫': 'Mönchengladbach', '柏林': 'Berlin', '不莱梅': 'Bremen', '弗赖堡': 'Freiburg',
    '汉堡': 'Hamburg', '科隆': 'Cologne', '巴黎': 'Paris', '马赛': 'Marseille',
    '里昂': 'Lyon', '里尔': 'Lille', '摩纳哥': 'Monaco', '尼斯': 'Nice', '朗斯': 'Lens',
    '雷恩': 'Rennes', '阿姆斯特丹': 'Amsterdam', '鹿特丹': 'Rotterdam', '埃因霍温': 'Eindhoven',
    '里斯本': 'Lisbon', '波尔图': 'Porto', '布拉加': 'Braga', '乌得勒支': 'Utrecht',
  };
  return CITY_EN[city] || city;
};

/** Extract clean English stadium name from "酋长球场 (Emirates Stadium)" when available. */
export const displayStadium = (stadiumName: string, lang: LanguageCode): string => {
  if ((loadUserPreferences().nameMode ?? 'real') === 'fictional') {
    return lang === 'en' ? 'Home Stadium' : '主场球场';
  }
  if (lang !== 'en') return stadiumName;
  const STADIUM_EN: Record<string, string> = {
    '托特纳姆热刺球场': 'Tottenham Hotspur Stadium',
    'Gtech 社区球场': 'Gtech Community Stadium',
    '考文垂建筑协会竞技场': 'Coventry Building Society Arena',
  };
  if (STADIUM_EN[stadiumName.trim()]) return STADIUM_EN[stadiumName.trim()];
  const m = /\(([^)]+)\)/.exec(stadiumName);
  if (m && !/[\u4e00-\u9fff]/.test(m[1])) return m[1].trim();
  return stadiumName;
};
