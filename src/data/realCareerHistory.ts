import type { PlayerCareerSeason, PlayerValuePoint, Position } from '../types/game';
import { calculateMarketValue, clamp } from '../engine/utils';

export interface RealCareerSeasonSeed {
  season: number; // e.g. 2022 means 2022/23 season
  clubName: string;
  competitionName: string;
  appearances: number;
  goals: number;
  assists: number;
  avgRating?: number;
  marketValue?: number;
}

/**
 * Verified real club career histories keyed by lowercased player englishName.
 * Covers real past clubs, leagues, and all-competition season stats (2022/23–2025/26).
 */
export const REAL_CAREER_HISTORY: Record<string, RealCareerSeasonSeed[]> = {
  // === TOP SUPERSTARS (Batch 1) ===
  'kylian mbappé': [
    { season: 2022, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 43, goals: 41, assists: 9 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 48, goals: 44, assists: 10 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 59, goals: 44, assists: 4 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 44, goals: 42, assists: 6 }
  ],
  'vinícius júnior': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 55, goals: 23, assists: 21 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 39, goals: 24, assists: 11 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 49, goals: 22, assists: 13 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 50, goals: 21, assists: 10 }
  ],
  'jude bellingham': [
    { season: 2022, clubName: '多特蒙德', competitionName: '德甲', appearances: 42, goals: 14, assists: 7 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 42, goals: 23, assists: 13 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 58, goals: 15, assists: 14 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 45, goals: 14, assists: 6 }
  ],
  'rodrygo': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 55, goals: 19, assists: 11 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 51, goals: 17, assists: 9 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 54, goals: 14, assists: 9 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 27, goals: 3, assists: 4 }
  ],
  'federico valverde': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 56, goals: 12, assists: 7 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 54, goals: 3, assists: 8 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 50, goals: 9, assists: 6 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 50, goals: 8, assists: 9 }
  ],
  'thibaut courtois': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 49, goals: 0, assists: 0 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 5, goals: 0, assists: 0 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 44, goals: 0, assists: 0 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 51, goals: 0, assists: 0 }
  ],
  'erling haaland': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 53, goals: 52, assists: 9 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 45, goals: 38, assists: 6 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 46, goals: 34, assists: 5 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 48, goals: 35, assists: 3 }
  ],
  'phil foden': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 48, goals: 15, assists: 8 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 53, goals: 27, assists: 12 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 49, goals: 13, assists: 6 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 51, goals: 16, assists: 9 }
  ],
  'bukayo saka': [
    { season: 2022, clubName: '阿森纳', competitionName: '英超', appearances: 48, goals: 15, assists: 11 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 47, goals: 20, assists: 14 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 42, goals: 17, assists: 13 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 46, goals: 12, assists: 10 }
  ],
  'declan rice': [
    { season: 2022, clubName: '西汉姆联', competitionName: '英超', appearances: 50, goals: 5, assists: 4 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 51, goals: 7, assists: 10 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 51, goals: 8, assists: 9 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 58, goals: 5, assists: 7 }
  ],
  'william saliba': [
    { season: 2022, clubName: '阿森纳', competitionName: '英超', appearances: 33, goals: 3, assists: 1 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 50, goals: 2, assists: 1 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 51, goals: 2, assists: 0 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 50, goals: 1, assists: 1 }
  ],
  'martin ødegaard': [
    { season: 2022, clubName: '阿森纳', competitionName: '英超', appearances: 45, goals: 15, assists: 8 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 48, goals: 11, assists: 11 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 42, goals: 6, assists: 11 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 33, goals: 4, assists: 8 }
  ],
  'viktor gyökeres': [
    { season: 2022, clubName: '考文垂', competitionName: '英冠', appearances: 50, goals: 22, assists: 12 },
    { season: 2023, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 50, goals: 43, assists: 15 },
    { season: 2024, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 52, goals: 54, assists: 13 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 48, goals: 24, assists: 6 }
  ],
  'lamine yamal': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 1, goals: 0, assists: 0 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 50, goals: 7, assists: 7 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 55, goals: 18, assists: 19 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 45, goals: 24, assists: 17 }
  ],
  'pedri': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 35, goals: 7, assists: 1 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 34, goals: 4, assists: 5 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 52, goals: 5, assists: 6 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 46, goals: 4, assists: 10 }
  ],
  'rodri': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 56, goals: 4, assists: 7 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 50, goals: 9, assists: 14 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 4, goals: 0, assists: 0 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 28, goals: 2, assists: 2 }
  ],
  'raphinha': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 50, goals: 10, assists: 12 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 37, goals: 10, assists: 13 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 57, goals: 34, assists: 22 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 36, goals: 21, assists: 16 }
  ],
  'robert lewandowski': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 46, goals: 33, assists: 8 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 49, goals: 26, assists: 9 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 52, goals: 42, assists: 3 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 42, goals: 18, assists: 2 }
  ],
  'harry kane': [
    { season: 2022, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 49, goals: 32, assists: 5 },
    { season: 2023, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 45, goals: 44, assists: 12 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 46, goals: 41, assists: 14 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 51, goals: 61, assists: 7 }
  ],
  'jamal musiala': [
    { season: 2022, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 47, goals: 16, assists: 16 },
    { season: 2023, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 38, goals: 12, assists: 8 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 40, goals: 21, assists: 8 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 28, goals: 8, assists: 6 }
  ],
  'florian wirtz': [
    { season: 2022, clubName: '勒沃库森', competitionName: '德甲', appearances: 25, goals: 4, assists: 8 },
    { season: 2023, clubName: '勒沃库森', competitionName: '德甲', appearances: 49, goals: 18, assists: 19 },
    { season: 2024, clubName: '勒沃库森', competitionName: '德甲', appearances: 45, goals: 22, assists: 19 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 40, goals: 11, assists: 9 }
  ],
  'mohamed salah': [
    { season: 2022, clubName: '利物浦', competitionName: '英超', appearances: 51, goals: 30, assists: 16 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 44, goals: 25, assists: 14 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 52, goals: 35, assists: 26 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 42, goals: 22, assists: 16 }
  ],
  'alexander isak': [
    { season: 2022, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 27, goals: 10, assists: 3 },
    { season: 2023, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 40, goals: 25, assists: 2 },
    { season: 2024, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 42, goals: 27, assists: 6 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 37, goals: 17, assists: 4 }
  ],
  'vitinha': [
    { season: 2022, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 48, goals: 2, assists: 4 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 46, goals: 9, assists: 5 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 52, goals: 7, assists: 7 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 50, goals: 7, assists: 10 }
  ],
  'ousmane dembélé': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 35, goals: 8, assists: 9 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 42, goals: 6, assists: 12 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 53, goals: 30, assists: 14 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 40, goals: 20, assists: 12 }
  ],
  'khvicha kvaratskhelia': [
    { season: 2022, clubName: '那不勒斯', competitionName: '意甲', appearances: 43, goals: 14, assists: 14 },
    { season: 2023, clubName: '那不勒斯', competitionName: '意甲', appearances: 45, goals: 11, assists: 9 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 45, goals: 18, assists: 10 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 57, goals: 24, assists: 10 }
  ],
  'cole palmer': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 25, goals: 1, assists: 1 },
    { season: 2023, clubName: '切尔西', competitionName: '英超', appearances: 45, goals: 25, assists: 15 },
    { season: 2024, clubName: '切尔西', competitionName: '英超', appearances: 48, goals: 18, assists: 12 },
    { season: 2025, clubName: '切尔西', competitionName: '英超', appearances: 35, goals: 12, assists: 7 }
  ],
  'bruno fernandes': [
    { season: 2022, clubName: '曼联', competitionName: '英超', appearances: 59, goals: 14, assists: 15 },
    { season: 2023, clubName: '曼联', competitionName: '英超', appearances: 48, goals: 15, assists: 13 },
    { season: 2024, clubName: '曼联', competitionName: '英超', appearances: 50, goals: 14, assists: 14 },
    { season: 2025, clubName: '曼联', competitionName: '英超', appearances: 48, goals: 12, assists: 25 }
  ],
  'lautaro martínez': [
    { season: 2022, clubName: '国际米兰', competitionName: '意甲', appearances: 57, goals: 28, assists: 11 },
    { season: 2023, clubName: '国际米兰', competitionName: '意甲', appearances: 44, goals: 27, assists: 3 },
    { season: 2024, clubName: '国际米兰', competitionName: '意甲', appearances: 50, goals: 21, assists: 5 },
    { season: 2025, clubName: '国际米兰', competitionName: '意甲', appearances: 49, goals: 24, assists: 8 }
  ],

  // === ARSENAL, MAN CITY, LIVERPOOL, CHELSEA, MAN UTD (Batch 2) ===
  'gabriel magalhães': [
    { season: 2022, clubName: '阿森纳', competitionName: '英超', appearances: 48, goals: 3, assists: 0 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 50, goals: 4, assists: 0 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 42, goals: 5, assists: 1 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 51, goals: 4, assists: 1 }
  ],
  'david raya': [
    { season: 2022, clubName: '布伦特福德', competitionName: '英超', appearances: 39, goals: 0, assists: 0 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 41, goals: 0, assists: 0 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 55, goals: 0, assists: 0 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 51, goals: 0, assists: 0 }
  ],
  'jurriën timber': [
    { season: 2022, clubName: '阿贾克斯', competitionName: '荷甲', appearances: 47, goals: 2, assists: 2 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 2, goals: 0, assists: 0 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 48, goals: 2, assists: 4 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 44, goals: 4, assists: 3 }
  ],
  'kai havertz': [
    { season: 2022, clubName: '切尔西', competitionName: '英超', appearances: 47, goals: 9, assists: 1 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 51, goals: 14, assists: 7 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 40, goals: 17, assists: 5 }
  ],
  'mikel merino': [
    { season: 2022, clubName: '皇家社会', competitionName: '西甲', appearances: 43, goals: 3, assists: 9 },
    { season: 2023, clubName: '皇家社会', competitionName: '西甲', appearances: 45, goals: 8, assists: 5 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 44, goals: 9, assists: 5 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 34, goals: 6, assists: 3 }
  ],
  'joško gvardiol': [
    { season: 2022, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 41, goals: 3, assists: 0 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 42, goals: 5, assists: 2 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 55, goals: 6, assists: 2 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 38, goals: 2, assists: 2 }
  ],
  'rúben dias': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 43, goals: 1, assists: 0 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 45, goals: 0, assists: 1 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 44, goals: 0, assists: 1 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 33, goals: 2, assists: 0 }
  ],
  'bernardo silva': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 55, goals: 7, assists: 8 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 49, goals: 12, assists: 10 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 52, goals: 6, assists: 5 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 53, goals: 3, assists: 5 }
  ],
  'jérémy doku': [
    { season: 2022, clubName: '雷恩', competitionName: '法甲', appearances: 35, goals: 7, assists: 4 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 45, goals: 7, assists: 9 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 41, goals: 8, assists: 9 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 47, goals: 8, assists: 10 }
  ],
  'savinho': [
    { season: 2022, clubName: '埃因霍温', competitionName: '荷甲', appearances: 6, goals: 0, assists: 2 },
    { season: 2023, clubName: '赫罗纳', competitionName: '西甲', appearances: 41, goals: 11, assists: 10 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 48, goals: 3, assists: 11 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 36, goals: 4, assists: 2 }
  ],
  'virgil van dijk': [
    { season: 2022, clubName: '利物浦', competitionName: '英超', appearances: 40, goals: 3, assists: 1 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 41, goals: 2, assists: 2 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 46, goals: 4, assists: 1 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 54, goals: 8, assists: 2 }
  ],
  'alisson becker': [
    { season: 2022, clubName: '利物浦', competitionName: '英超', appearances: 47, goals: 0, assists: 1 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 32, goals: 0, assists: 0 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 35, goals: 0, assists: 0 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 35, goals: 0, assists: 0 }
  ],
  'alexis mac allister': [
    { season: 2022, clubName: '布莱顿', competitionName: '英超', appearances: 40, goals: 12, assists: 3 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 46, goals: 7, assists: 7 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 46, goals: 5, assists: 6 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 37, goals: 2, assists: 5 }
  ],
  'ryan gravenberch': [
    { season: 2022, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 33, goals: 1, assists: 1 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 38, goals: 4, assists: 2 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 48, goals: 0, assists: 4 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 44, goals: 2, assists: 3 }
  ],
  'dominik szoboszlai': [
    { season: 2022, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 46, goals: 10, assists: 13 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 45, goals: 7, assists: 4 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 49, goals: 8, assists: 9 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 52, goals: 13, assists: 8 }
  ],
  'enzo fernández': [
    { season: 2022, clubName: '切尔西', competitionName: '英超', appearances: 18, goals: 0, assists: 2 },
    { season: 2023, clubName: '切尔西', competitionName: '英超', appearances: 36, goals: 7, assists: 3 },
    { season: 2024, clubName: '切尔西', competitionName: '英超', appearances: 36, goals: 6, assists: 7 },
    { season: 2025, clubName: '切尔西', competitionName: '英超', appearances: 36, goals: 10, assists: 4 }
  ],
  'moisés caicedo': [
    { season: 2022, clubName: '布莱顿', competitionName: '英超', appearances: 37, goals: 1, assists: 1 },
    { season: 2023, clubName: '切尔西', competitionName: '英超', appearances: 35, goals: 1, assists: 3 },
    { season: 2024, clubName: '切尔西', competitionName: '英超', appearances: 38, goals: 1, assists: 2 },
    { season: 2025, clubName: '切尔西', competitionName: '英超', appearances: 33, goals: 3, assists: 1 }
  ],
  'nicolas jackson': [
    { season: 2022, clubName: '比利亚雷亚尔', competitionName: '西甲', appearances: 26, goals: 12, assists: 4 },
    { season: 2023, clubName: '切尔西', competitionName: '英超', appearances: 35, goals: 14, assists: 5 },
    { season: 2024, clubName: '切尔西', competitionName: '英超', appearances: 30, goals: 10, assists: 5 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 12, goals: 8, assists: 1 }
  ],
  'marc cucurella': [
    { season: 2022, clubName: '切尔西', competitionName: '英超', appearances: 24, goals: 0, assists: 2 },
    { season: 2023, clubName: '切尔西', competitionName: '英超', appearances: 21, goals: 0, assists: 2 },
    { season: 2024, clubName: '切尔西', competitionName: '英超', appearances: 36, goals: 5, assists: 1 },
    { season: 2025, clubName: '切尔西', competitionName: '英超', appearances: 55, goals: 1, assists: 4 }
  ],
  'reece james': [
    { season: 2022, clubName: '切尔西', competitionName: '英超', appearances: 24, goals: 2, assists: 2 },
    { season: 2023, clubName: '切尔西', competitionName: '英超', appearances: 11, goals: 0, assists: 2 },
    { season: 2024, clubName: '切尔西', competitionName: '英超', appearances: 32, goals: 1, assists: 1 },
    { season: 2025, clubName: '切尔西', competitionName: '英超', appearances: 39, goals: 2, assists: 4 }
  ],
  'matheus cunha': [
    { season: 2022, clubName: '狼队', competitionName: '英超', appearances: 26, goals: 2, assists: 0 },
    { season: 2023, clubName: '狼队', competitionName: '英超', appearances: 35, goals: 14, assists: 7 },
    { season: 2024, clubName: '狼队', competitionName: '英超', appearances: 36, goals: 17, assists: 6 },
    { season: 2025, clubName: '曼联', competitionName: '英超', appearances: 38, goals: 12, assists: 5 }
  ],
  'bryan mbeumo': [
    { season: 2022, clubName: '布伦特福德', competitionName: '英超', appearances: 38, goals: 9, assists: 8 },
    { season: 2023, clubName: '布伦特福德', competitionName: '英超', appearances: 27, goals: 9, assists: 6 },
    { season: 2024, clubName: '布伦特福德', competitionName: '英超', appearances: 42, goals: 21, assists: 8 },
    { season: 2025, clubName: '曼联', competitionName: '英超', appearances: 42, goals: 13, assists: 6 }
  ],
  'amad diallo': [
    { season: 2022, clubName: '桑德兰', competitionName: '英冠', appearances: 37, goals: 13, assists: 3 },
    { season: 2023, clubName: '曼联', competitionName: '英超', appearances: 12, goals: 2, assists: 1 },
    { season: 2024, clubName: '曼联', competitionName: '英超', appearances: 36, goals: 8, assists: 6 },
    { season: 2025, clubName: '曼联', competitionName: '英超', appearances: 31, goals: 5, assists: 4 }
  ],
  'kobbie mainoo': [
    { season: 2022, clubName: '曼联', competitionName: '英超', appearances: 3, goals: 0, assists: 0 },
    { season: 2023, clubName: '曼联', competitionName: '英超', appearances: 32, goals: 5, assists: 1 },
    { season: 2024, clubName: '曼联', competitionName: '英超', appearances: 36, goals: 2, assists: 1 },
    { season: 2025, clubName: '曼联', competitionName: '英超', appearances: 34, goals: 1, assists: 2 }
  ],
  'lisandro martínez': [
    { season: 2022, clubName: '曼联', competitionName: '英超', appearances: 45, goals: 1, assists: 0 },
    { season: 2023, clubName: '曼联', competitionName: '英超', appearances: 14, goals: 0, assists: 1 },
    { season: 2024, clubName: '曼联', competitionName: '英超', appearances: 31, goals: 2, assists: 1 },
    { season: 2025, clubName: '曼联', competitionName: '英超', appearances: 24, goals: 0, assists: 0 }
  ],

  // === REAL MADRID, BARCELONA, ATLETICO, BAYERN, DORTMUND, PSG, INTER, MILAN, JUVE, NAPOLI (Batch 3 & 4) ===
  'eduardo camavinga': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 57, goals: 0, assists: 2 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 43, goals: 0, assists: 4 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 33, goals: 2, assists: 2 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 40, goals: 2, assists: 3 }
  ],
  'aurélien tchouaméni': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 50, goals: 0, assists: 4 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 38, goals: 3, assists: 1 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 42, goals: 0, assists: 2 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 46, goals: 2, assists: 1 }
  ],
  'antonio rüdiger': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 53, goals: 2, assists: 0 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 47, goals: 1, assists: 1 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 50, goals: 3, assists: 0 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 25, goals: 1, assists: 0 }
  ],
  'éder militão': [
    { season: 2022, clubName: '皇家马德里', competitionName: '西甲', appearances: 49, goals: 7, assists: 1 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 15, goals: 0, assists: 0 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 17, goals: 1, assists: 1 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 21, goals: 2, assists: 0 }
  ],
  'arda güler': [
    { season: 2022, clubName: '费内巴切', competitionName: '土超', appearances: 35, goals: 6, assists: 7 },
    { season: 2023, clubName: '皇家马德里', competitionName: '西甲', appearances: 12, goals: 6, assists: 0 },
    { season: 2024, clubName: '皇家马德里', competitionName: '西甲', appearances: 37, goals: 4, assists: 6 }
  ],
  'gavi': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 49, goals: 3, assists: 7 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 15, goals: 2, assists: 1 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 43, goals: 3, assists: 3 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 30, goals: 1, assists: 2 }
  ],
  'frenkie de jong': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 43, goals: 2, assists: 4 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 30, goals: 2, assists: 0 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 40, goals: 2, assists: 2 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 38, goals: 1, assists: 4 }
  ],
  'dani olmo': [
    { season: 2022, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 31, goals: 5, assists: 11 },
    { season: 2023, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 25, goals: 8, assists: 5 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 34, goals: 12, assists: 6 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 43, goals: 8, assists: 7 }
  ],
  'pau cubarsí': [
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 24, goals: 0, assists: 1 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 56, goals: 1, assists: 3 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 48, goals: 1, assists: 2 }
  ],
  'jules koundé': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 40, goals: 1, assists: 6 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 48, goals: 2, assists: 4 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 53, goals: 4, assists: 8 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 47, goals: 3, assists: 5 }
  ],
  'julián álvarez': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 49, goals: 17, assists: 4 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 54, goals: 19, assists: 13 },
    { season: 2024, clubName: '马德里竞技', competitionName: '西甲', appearances: 57, goals: 29, assists: 8 },
    { season: 2025, clubName: '马德里竞技', competitionName: '西甲', appearances: 49, goals: 20, assists: 9 }
  ],
  'antoine griezmann': [
    { season: 2022, clubName: '马德里竞技', competitionName: '西甲', appearances: 48, goals: 16, assists: 17 },
    { season: 2023, clubName: '马德里竞技', competitionName: '西甲', appearances: 48, goals: 24, assists: 8 },
    { season: 2024, clubName: '马德里竞技', competitionName: '西甲', appearances: 48, goals: 14, assists: 9 },
    { season: 2025, clubName: '马德里竞技', competitionName: '西甲', appearances: 49, goals: 9, assists: 7 }
  ],
  'conor gallagher': [
    { season: 2022, clubName: '切尔西', competitionName: '英超', appearances: 45, goals: 3, assists: 1 },
    { season: 2023, clubName: '切尔西', competitionName: '英超', appearances: 50, goals: 7, assists: 9 },
    { season: 2024, clubName: '马德里竞技', competitionName: '西甲', appearances: 40, goals: 3, assists: 2 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 38, goals: 3, assists: 2 }
  ],
  'jan oblak': [
    { season: 2022, clubName: '马德里竞技', competitionName: '西甲', appearances: 38, goals: 0, assists: 0 },
    { season: 2023, clubName: '马德里竞技', competitionName: '西甲', appearances: 52, goals: 0, assists: 0 },
    { season: 2024, clubName: '马德里竞技', competitionName: '西甲', appearances: 48, goals: 0, assists: 0 },
    { season: 2025, clubName: '马德里竞技', competitionName: '西甲', appearances: 46, goals: 0, assists: 0 }
  ],
  'robin le normand': [
    { season: 2022, clubName: '皇家社会', competitionName: '西甲', appearances: 41, goals: 0, assists: 0 },
    { season: 2023, clubName: '皇家社会', competitionName: '西甲', appearances: 43, goals: 2, assists: 0 },
    { season: 2024, clubName: '马德里竞技', competitionName: '西甲', appearances: 40, goals: 1, assists: 1 },
    { season: 2025, clubName: '马德里竞技', competitionName: '西甲', appearances: 46, goals: 3, assists: 1 }
  ],
  'michael olise': [
    { season: 2022, clubName: '水晶宫', competitionName: '英超', appearances: 40, goals: 2, assists: 11 },
    { season: 2023, clubName: '水晶宫', competitionName: '英超', appearances: 19, goals: 10, assists: 6 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 55, goals: 20, assists: 19 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 52, goals: 22, assists: 26 }
  ],
  'joshua kimmich': [
    { season: 2022, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 47, goals: 7, assists: 11 },
    { season: 2023, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 43, goals: 2, assists: 9 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 48, goals: 3, assists: 10 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 46, goals: 2, assists: 11 }
  ],
  'alphonso davies': [
    { season: 2022, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 38, goals: 3, assists: 8 },
    { season: 2023, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 42, goals: 3, assists: 6 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 41, goals: 3, assists: 5 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 35, goals: 1, assists: 6 }
  ],
  'dayot upamecano': [
    { season: 2022, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 41, goals: 1, assists: 2 },
    { season: 2023, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 33, goals: 0, assists: 0 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 38, goals: 1, assists: 0 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 42, goals: 2, assists: 1 }
  ],
  'manuel neuer': [
    { season: 2022, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 16, goals: 0, assists: 0 },
    { season: 2023, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 33, goals: 0, assists: 0 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 35, goals: 0, assists: 0 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 42, goals: 0, assists: 0 }
  ],
  'achraf hakimi': [
    { season: 2022, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 39, goals: 5, assists: 6 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 40, goals: 5, assists: 7 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 55, goals: 11, assists: 13 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 32, goals: 3, assists: 9 }
  ],
  'bradley barcola': [
    { season: 2022, clubName: '里昂', competitionName: '法甲', appearances: 29, goals: 7, assists: 10 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 38, goals: 5, assists: 9 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 51, goals: 17, assists: 10 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 56, goals: 13, assists: 11 }
  ],
  'joão neves': [
    { season: 2022, clubName: '本菲卡', competitionName: '葡超', appearances: 33, goals: 1, assists: 1 },
    { season: 2023, clubName: '本菲卡', competitionName: '葡超', appearances: 55, goals: 3, assists: 1 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 59, goals: 7, assists: 10 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 38, goals: 7, assists: 4 }
  ],
  'désiré doué': [
    { season: 2022, clubName: '雷恩', competitionName: '法甲', appearances: 34, goals: 4, assists: 1 },
    { season: 2023, clubName: '雷恩', competitionName: '法甲', appearances: 42, goals: 4, assists: 4 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 61, goals: 16, assists: 14 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 41, goals: 13, assists: 8 }
  ],
  'marquinhos': [
    { season: 2022, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 44, goals: 2, assists: 0 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 36, goals: 0, assists: 3 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 48, goals: 3, assists: 0 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 32, goals: 2, assists: 0 }
  ],
  'nicolò barella': [
    { season: 2022, clubName: '国际米兰', competitionName: '意甲', appearances: 52, goals: 9, assists: 10 },
    { season: 2023, clubName: '国际米兰', competitionName: '意甲', appearances: 48, goals: 3, assists: 7 },
    { season: 2024, clubName: '国际米兰', competitionName: '意甲', appearances: 47, goals: 6, assists: 8 },
    { season: 2025, clubName: '国际米兰', competitionName: '意甲', appearances: 48, goals: 8, assists: 7 }
  ],
  'alessandro bastoni': [
    { season: 2022, clubName: '国际米兰', competitionName: '意甲', appearances: 48, goals: 0, assists: 6 },
    { season: 2023, clubName: '国际米兰', competitionName: '意甲', appearances: 37, goals: 1, assists: 3 },
    { season: 2024, clubName: '国际米兰', competitionName: '意甲', appearances: 44, goals: 1, assists: 5 },
    { season: 2025, clubName: '国际米兰', competitionName: '意甲', appearances: 45, goals: 2, assists: 4 }
  ],
  'marcus thuram': [
    { season: 2022, clubName: '门兴格拉德巴赫', competitionName: '德甲', appearances: 32, goals: 16, assists: 7 },
    { season: 2023, clubName: '国际米兰', competitionName: '意甲', appearances: 46, goals: 15, assists: 14 },
    { season: 2024, clubName: '国际米兰', competitionName: '意甲', appearances: 45, goals: 16, assists: 9 },
    { season: 2025, clubName: '国际米兰', competitionName: '意甲', appearances: 43, goals: 15, assists: 8 }
  ],
  'hakan çalhanoğlu': [
    { season: 2022, clubName: '国际米兰', competitionName: '意甲', appearances: 49, goals: 4, assists: 8 },
    { season: 2023, clubName: '国际米兰', competitionName: '意甲', appearances: 42, goals: 15, assists: 3 },
    { season: 2024, clubName: '国际米兰', competitionName: '意甲', appearances: 40, goals: 11, assists: 8 },
    { season: 2025, clubName: '国际米兰', competitionName: '意甲', appearances: 44, goals: 13, assists: 6 }
  ],
  'federico dimarco': [
    { season: 2022, clubName: '国际米兰', competitionName: '意甲', appearances: 50, goals: 6, assists: 10 },
    { season: 2023, clubName: '国际米兰', competitionName: '意甲', appearances: 43, goals: 6, assists: 8 },
    { season: 2024, clubName: '国际米兰', competitionName: '意甲', appearances: 46, goals: 5, assists: 9 },
    { season: 2025, clubName: '国际米兰', competitionName: '意甲', appearances: 47, goals: 8, assists: 11 }
  ],
  'rafael leão': [
    { season: 2022, clubName: 'AC米兰', competitionName: '意甲', appearances: 48, goals: 16, assists: 10 },
    { season: 2023, clubName: 'AC米兰', competitionName: '意甲', appearances: 47, goals: 15, assists: 14 },
    { season: 2024, clubName: 'AC米兰', competitionName: '意甲', appearances: 49, goals: 12, assists: 11 },
    { season: 2025, clubName: 'AC米兰', competitionName: '意甲', appearances: 35, goals: 9, assists: 3 }
  ],
  'theo hernández': [
    { season: 2022, clubName: 'AC米兰', competitionName: '意甲', appearances: 43, goals: 4, assists: 5 },
    { season: 2023, clubName: 'AC米兰', competitionName: '意甲', appearances: 46, goals: 5, assists: 11 },
    { season: 2024, clubName: 'AC米兰', competitionName: '意甲', appearances: 49, goals: 5, assists: 6 },
    { season: 2025, clubName: '利雅得新月', competitionName: '沙特联', appearances: 31, goals: 5, assists: 4 }
  ],
  'mike maignan': [
    { season: 2022, clubName: 'AC米兰', competitionName: '意甲', appearances: 29, goals: 0, assists: 0 },
    { season: 2023, clubName: 'AC米兰', competitionName: '意甲', appearances: 42, goals: 0, assists: 0 },
    { season: 2024, clubName: 'AC米兰', competitionName: '意甲', appearances: 48, goals: 0, assists: 0 },
    { season: 2025, clubName: 'AC米兰', competitionName: '意甲', appearances: 45, goals: 0, assists: 0 }
  ],
  'christian pulisic': [
    { season: 2022, clubName: '切尔西', competitionName: '英超', appearances: 30, goals: 1, assists: 2 },
    { season: 2023, clubName: 'AC米兰', competitionName: '意甲', appearances: 50, goals: 15, assists: 11 },
    { season: 2024, clubName: 'AC米兰', competitionName: '意甲', appearances: 51, goals: 17, assists: 10 },
    { season: 2025, clubName: 'AC米兰', competitionName: '意甲', appearances: 38, goals: 8, assists: 6 }
  ],
  'tijjani reijnders': [
    { season: 2022, clubName: '阿尔克马尔', competitionName: '荷甲', appearances: 54, goals: 8, assists: 12 },
    { season: 2023, clubName: 'AC米兰', competitionName: '意甲', appearances: 50, goals: 4, assists: 3 },
    { season: 2024, clubName: 'AC米兰', competitionName: '意甲', appearances: 54, goals: 15, assists: 5 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 34, goals: 5, assists: 2 }
  ],
  'kenan yıldız': [
    { season: 2023, clubName: '尤文图斯', competitionName: '意甲', appearances: 32, goals: 4, assists: 0 },
    { season: 2024, clubName: '尤文图斯', competitionName: '意甲', appearances: 52, goals: 12, assists: 7 },
    { season: 2025, clubName: '尤文图斯', competitionName: '意甲', appearances: 46, goals: 11, assists: 9 }
  ],
  'dušan vlahović': [
    { season: 2022, clubName: '尤文图斯', competitionName: '意甲', appearances: 42, goals: 14, assists: 3 },
    { season: 2023, clubName: '尤文图斯', competitionName: '意甲', appearances: 38, goals: 18, assists: 4 },
    { season: 2024, clubName: '尤文图斯', competitionName: '意甲', appearances: 44, goals: 17, assists: 5 },
    { season: 2025, clubName: '尤文图斯', competitionName: '意甲', appearances: 23, goals: 10, assists: 2 }
  ],
  'bremer': [
    { season: 2022, clubName: '尤文图斯', competitionName: '意甲', appearances: 43, goals: 5, assists: 1 },
    { season: 2023, clubName: '尤文图斯', competitionName: '意甲', appearances: 40, goals: 3, assists: 0 },
    { season: 2024, clubName: '尤文图斯', competitionName: '意甲', appearances: 8, goals: 0, assists: 0 },
    { season: 2025, clubName: '尤文图斯', competitionName: '意甲', appearances: 31, goals: 4, assists: 3 }
  ],
  'teun koopmeiners': [
    { season: 2022, clubName: '亚特兰大', competitionName: '意甲', appearances: 35, goals: 10, assists: 5 },
    { season: 2023, clubName: '亚特兰大', competitionName: '意甲', appearances: 51, goals: 15, assists: 7 },
    { season: 2024, clubName: '尤文图斯', competitionName: '意甲', appearances: 44, goals: 5, assists: 4 },
    { season: 2025, clubName: '尤文图斯', competitionName: '意甲', appearances: 45, goals: 2, assists: 1 }
  ],
  'manuel locatelli': [
    { season: 2022, clubName: '尤文图斯', competitionName: '意甲', appearances: 49, goals: 0, assists: 2 },
    { season: 2023, clubName: '尤文图斯', competitionName: '意甲', appearances: 40, goals: 1, assists: 6 },
    { season: 2024, clubName: '尤文图斯', competitionName: '意甲', appearances: 51, goals: 2, assists: 2 },
    { season: 2025, clubName: '尤文图斯', competitionName: '意甲', appearances: 36, goals: 1, assists: 2 }
  ],
  'scott mctominay': [
    { season: 2022, clubName: '曼联', competitionName: '英超', appearances: 24, goals: 3, assists: 1 },
    { season: 2023, clubName: '曼联', competitionName: '英超', appearances: 43, goals: 10, assists: 3 },
    { season: 2024, clubName: '那不勒斯', competitionName: '意甲', appearances: 51, goals: 16, assists: 5 }
  ],
  'alessandro buongiorno': [
    { season: 2022, clubName: '都灵', competitionName: '意甲', appearances: 38, goals: 1, assists: 1 },
    { season: 2023, clubName: '都灵', competitionName: '意甲', appearances: 31, goals: 3, assists: 0 },
    { season: 2024, clubName: '那不勒斯', competitionName: '意甲', appearances: 32, goals: 1, assists: 0 },
    { season: 2025, clubName: '那不勒斯', competitionName: '意甲', appearances: 41, goals: 0, assists: 1 }
  ],
  'romelu lukaku': [
    { season: 2022, clubName: '国际米兰', competitionName: '意甲', appearances: 25, goals: 10, assists: 6 },
    { season: 2023, clubName: '罗马', competitionName: '意甲', appearances: 47, goals: 21, assists: 4 },
    { season: 2024, clubName: '那不勒斯', competitionName: '意甲', appearances: 45, goals: 17, assists: 11 }
  ],
  'stanislav lobotka': [
    { season: 2022, clubName: '那不勒斯', competitionName: '意甲', appearances: 48, goals: 1, assists: 1 },
    { season: 2023, clubName: '那不勒斯', competitionName: '意甲', appearances: 46, goals: 0, assists: 1 },
    { season: 2024, clubName: '那不勒斯', competitionName: '意甲', appearances: 32, goals: 0, assists: 1 },
    { season: 2025, clubName: '那不勒斯', competitionName: '意甲', appearances: 32, goals: 1, assists: 1 }
  ],
  'frank anguissa': [
    { season: 2022, clubName: '那不勒斯', competitionName: '意甲', appearances: 36, goals: 4, assists: 8 },
    { season: 2023, clubName: '那不勒斯', competitionName: '意甲', appearances: 41, goals: 1, assists: 2 },
    { season: 2024, clubName: '那不勒斯', competitionName: '意甲', appearances: 37, goals: 6, assists: 4 },
    { season: 2025, clubName: '那不勒斯', competitionName: '意甲', appearances: 22, goals: 4, assists: 1 }
  ],
  'serhou guirassy': [
    { season: 2022, clubName: '斯图加特', competitionName: '德甲', appearances: 28, goals: 14, assists: 2 },
    { season: 2023, clubName: '斯图加特', competitionName: '德甲', appearances: 30, goals: 30, assists: 3 }
  ],
  'nico schlotterbeck': [
    { season: 2022, clubName: '多特蒙德', competitionName: '德甲', appearances: 38, goals: 4, assists: 5 }
  ],
  'gregor kobel': [
    { season: 2022, clubName: '多特蒙德', competitionName: '德甲', appearances: 35, goals: 0, assists: 0 },
    { season: 2023, clubName: '多特蒙德', competitionName: '德甲', appearances: 42, goals: 0, assists: 0 },
    { season: 2024, clubName: '多特蒙德', competitionName: '德甲', appearances: 47, goals: 0, assists: 0 },
    { season: 2025, clubName: '多特蒙德', competitionName: '德甲', appearances: 52, goals: 0, assists: 0 }
  ],
  'karim adeyemi': [
    { season: 2022, clubName: '多特蒙德', competitionName: '德甲', appearances: 32, goals: 9, assists: 5 },
    { season: 2023, clubName: '多特蒙德', competitionName: '德甲', appearances: 34, goals: 5, assists: 2 },
    { season: 2024, clubName: '多特蒙德', competitionName: '德甲', appearances: 25, goals: 7, assists: 6 },
    { season: 2025, clubName: '多特蒙德', competitionName: '德甲', appearances: 28, goals: 7, assists: 4 }
  ],
  'julian brandt': [
    { season: 2022, clubName: '多特蒙德', competitionName: '德甲', appearances: 42, goals: 9, assists: 8 },
    { season: 2023, clubName: '多特蒙德', competitionName: '德甲', appearances: 47, goals: 10, assists: 11 },
    { season: 2024, clubName: '多特蒙德', competitionName: '德甲', appearances: 28, goals: 5, assists: 10 },
    { season: 2025, clubName: '多特蒙德', competitionName: '德甲', appearances: 29, goals: 7, assists: 4 }
  ],

  // === REMAINING CA >= 162 STARS (Batch 5) ===
  'gianluigi donnarumma': [
    { season: 2022, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 48, goals: 0, assists: 0 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 42, goals: 0, assists: 0 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 39, goals: 0, assists: 0 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 43, goals: 0, assists: 0 }
  ],
  'bruno guimarães': [
    { season: 2022, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 32, goals: 5, assists: 5 },
    { season: 2023, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 43, goals: 7, assists: 8 },
    { season: 2024, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 38, goals: 5, assists: 6 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 40, goals: 9, assists: 5 }
  ],
  'victor osimhen': [
    { season: 2022, clubName: '那不勒斯', competitionName: '意甲', appearances: 39, goals: 31, assists: 4 },
    { season: 2023, clubName: '那不勒斯', competitionName: '意甲', appearances: 32, goals: 17, assists: 3 },
    { season: 2024, clubName: '加拉塔萨雷', competitionName: '土超', appearances: 40, goals: 30, assists: 6 },
    { season: 2025, clubName: '加拉塔萨雷', competitionName: '土超', appearances: 33, goals: 24, assists: 4 }
  ],
  'nuno mendes': [
    { season: 2022, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 23, goals: 2, assists: 4 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 6, goals: 0, assists: 1 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 24, goals: 1, assists: 4 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 45, goals: 3, assists: 7 }
  ],
  'luis díaz': [
    { season: 2022, clubName: '利物浦', competitionName: '英超', appearances: 17, goals: 4, assists: 2 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 37, goals: 8, assists: 5 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 36, goals: 13, assists: 5 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 32, goals: 15, assists: 7 }
  ],
  'kevin de bruyne': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 42, goals: 10, assists: 24 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 20, goals: 6, assists: 10 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 28, goals: 4, assists: 7 },
    { season: 2025, clubName: '那不勒斯', competitionName: '意甲', appearances: 21, goals: 5, assists: 2 }
  ],
  'trent alexander-arnold': [
    { season: 2022, clubName: '利物浦', competitionName: '英超', appearances: 44, goals: 4, assists: 10 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 33, goals: 3, assists: 9 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 41, goals: 3, assists: 7 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 35, goals: 0, assists: 8 }
  ],
  'martín zubimendi': [
    { season: 2022, clubName: '皇家社会', competitionName: '西甲', appearances: 44, goals: 1, assists: 3 },
    { season: 2023, clubName: '皇家社会', competitionName: '西甲', appearances: 45, goals: 4, assists: 1 },
    { season: 2024, clubName: '皇家社会', competitionName: '西甲', appearances: 56, goals: 2, assists: 2 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 58, goals: 6, assists: 4 }
  ],
  'sandro tonali': [
    { season: 2022, clubName: 'AC米兰', competitionName: '意甲', appearances: 48, goals: 2, assists: 9 },
    { season: 2023, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 12, goals: 1, assists: 1 },
    { season: 2024, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 36, goals: 4, assists: 2 },
    { season: 2025, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 53, goals: 3, assists: 4 }
  ],
  'ibrahima konaté': [
    { season: 2022, clubName: '利物浦', competitionName: '英超', appearances: 24, goals: 0, assists: 0 },
    { season: 2023, clubName: '利物浦', competitionName: '英超', appearances: 37, goals: 0, assists: 1 },
    { season: 2024, clubName: '利物浦', competitionName: '英超', appearances: 42, goals: 1, assists: 2 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 46, goals: 1, assists: 1 }
  ],
  'cristian romero': [
    { season: 2022, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 34, goals: 0, assists: 1 },
    { season: 2023, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 34, goals: 5, assists: 0 },
    { season: 2024, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 26, goals: 1, assists: 1 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 33, goals: 6, assists: 0 }
  ],
  'nico williams': [
    { season: 2022, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 43, goals: 9, assists: 6 },
    { season: 2023, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 36, goals: 8, assists: 16 },
    { season: 2024, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 45, goals: 11, assists: 7 },
    { season: 2025, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 33, goals: 6, assists: 5 }
  ],
  'xavi simons': [
    { season: 2022, clubName: '埃因霍温', competitionName: '荷甲', appearances: 48, goals: 19, assists: 8 },
    { season: 2023, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 43, goals: 10, assists: 13 },
    { season: 2024, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 40, goals: 10, assists: 8 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 44, goals: 7, assists: 6 }
  ],
  'omar marmoush': [
    { season: 2022, clubName: '沃尔夫斯堡', competitionName: '德甲', appearances: 36, goals: 6, assists: 1 },
    { season: 2023, clubName: '法兰克福', competitionName: '德甲', appearances: 41, goals: 17, assists: 6 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 59, goals: 26, assists: 12 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 40, goals: 9, assists: 5 }
  ],
  'willian pacho': [
    { season: 2022, clubName: '安特卫普', competitionName: '比甲', appearances: 44, goals: 0, assists: 1 },
    { season: 2023, clubName: '法兰克福', competitionName: '德甲', appearances: 43, goals: 0, assists: 2 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 49, goals: 0, assists: 1 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 48, goals: 2, assists: 1 }
  ],
  'jonathan tah': [
    { season: 2022, clubName: '勒沃库森', competitionName: '德甲', appearances: 47, goals: 1, assists: 1 },
    { season: 2023, clubName: '勒沃库森', competitionName: '德甲', appearances: 48, goals: 6, assists: 1 },
    { season: 2024, clubName: '勒沃库森', competitionName: '德甲', appearances: 46, goals: 3, assists: 0 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 58, goals: 3, assists: 1 }
  ],
  'diogo costa': [
    { season: 2022, clubName: '波尔图', competitionName: '葡超', appearances: 41, goals: 0, assists: 0 },
    { season: 2023, clubName: '波尔图', competitionName: '葡超', appearances: 41, goals: 0, assists: 0 },
    { season: 2024, clubName: '波尔图', competitionName: '葡超', appearances: 46, goals: 0, assists: 0 },
    { season: 2025, clubName: '波尔图', competitionName: '葡超', appearances: 49, goals: 0, assists: 0 }
  ],
  'álex grimaldo': [
    { season: 2022, clubName: '本菲卡', competitionName: '葡超', appearances: 54, goals: 8, assists: 15 },
    { season: 2023, clubName: '勒沃库森', competitionName: '德甲', appearances: 51, goals: 12, assists: 20 },
    { season: 2024, clubName: '勒沃库森', competitionName: '德甲', appearances: 49, goals: 9, assists: 11 },
    { season: 2025, clubName: '勒沃库森', competitionName: '德甲', appearances: 46, goals: 14, assists: 10 }
  ],
  'eberechi eze': [
    { season: 2022, clubName: '水晶宫', competitionName: '英超', appearances: 38, goals: 10, assists: 4 },
    { season: 2023, clubName: '水晶宫', competitionName: '英超', appearances: 27, goals: 11, assists: 4 },
    { season: 2024, clubName: '水晶宫', competitionName: '英超', appearances: 36, goals: 11, assists: 6 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 33, goals: 11, assists: 5 }
  ],
  'marc guéhi': [
    { season: 2022, clubName: '水晶宫', competitionName: '英超', appearances: 37, goals: 1, assists: 0 },
    { season: 2023, clubName: '水晶宫', competitionName: '英超', appearances: 25, goals: 0, assists: 1 },
    { season: 2024, clubName: '水晶宫', competitionName: '英超', appearances: 38, goals: 0, assists: 1 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 35, goals: 1, assists: 0 }
  ],
  'rayan cherki': [
    { season: 2022, clubName: '里昂', competitionName: '法甲', appearances: 34, goals: 4, assists: 6 },
    { season: 2023, clubName: '里昂', competitionName: '法甲', appearances: 33, goals: 1, assists: 6 },
    { season: 2024, clubName: '里昂', competitionName: '法甲', appearances: 30, goals: 8, assists: 11 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 33, goals: 4, assists: 7 }
  ],
  'jeremie frimpong': [
    { season: 2022, clubName: '勒沃库森', competitionName: '德甲', appearances: 34, goals: 8, assists: 7 },
    { season: 2023, clubName: '勒沃库森', competitionName: '德甲', appearances: 31, goals: 9, assists: 7 },
    { season: 2024, clubName: '勒沃库森', competitionName: '德甲', appearances: 33, goals: 5, assists: 6 },
    { season: 2025, clubName: '利物浦', competitionName: '英超', appearances: 21, goals: 0, assists: 3 }
  ],
  'ronald araújo': [
    { season: 2022, clubName: '巴塞罗那', competitionName: '西甲', appearances: 22, goals: 0, assists: 2 },
    { season: 2023, clubName: '巴塞罗那', competitionName: '西甲', appearances: 25, goals: 1, assists: 2 },
    { season: 2024, clubName: '巴塞罗那', competitionName: '西甲', appearances: 13, goals: 1, assists: 1 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 24, goals: 3, assists: 0 }
  ],
  'joão pedro': [
    { season: 2022, clubName: '沃特福德', competitionName: '英冠', appearances: 41, goals: 10, assists: 4 },
    { season: 2023, clubName: '布莱顿', competitionName: '英超', appearances: 31, goals: 9, assists: 3 },
    { season: 2024, clubName: '布莱顿', competitionName: '英超', appearances: 27, goals: 10, assists: 6 },
    { season: 2025, clubName: '切尔西', competitionName: '英超', appearances: 35, goals: 15, assists: 5 }
  ],
  'morgan rogers': [
    { season: 2022, clubName: '布莱克浦', competitionName: '英冠', appearances: 20, goals: 1, assists: 1 },
    { season: 2023, clubName: '米德尔斯堡', competitionName: '英冠', appearances: 26, goals: 2, assists: 6 },
    { season: 2024, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 50, goals: 8, assists: 10 },
    { season: 2025, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 45, goals: 10, assists: 6 }
  ],
  'micky van de ven': [
    { season: 2022, clubName: '沃尔夫斯堡', competitionName: '德甲', appearances: 33, goals: 1, assists: 2 },
    { season: 2023, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 27, goals: 3, assists: 1 },
    { season: 2024, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 32, goals: 2, assists: 0 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 35, goals: 2, assists: 1 }
  ],
  'lucas chevalier': [
    { season: 2022, clubName: '里尔', competitionName: '法甲', appearances: 32, goals: 0, assists: 0 },
    { season: 2023, clubName: '里尔', competitionName: '法甲', appearances: 43, goals: 0, assists: 0 },
    { season: 2024, clubName: '里尔', competitionName: '法甲', appearances: 44, goals: 0, assists: 0 },
    { season: 2025, clubName: '里尔', competitionName: '法甲', appearances: 40, goals: 0, assists: 0 }
  ],
  'fabián ruiz': [
    { season: 2022, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 37, goals: 3, assists: 2 },
    { season: 2023, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 35, goals: 3, assists: 7 },
    { season: 2024, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 40, goals: 4, assists: 5 },
    { season: 2025, clubName: '巴黎圣日耳曼', competitionName: '法甲', appearances: 38, goals: 5, assists: 4 }
  ],
  'kim min-jae': [
    { season: 2022, clubName: '那不勒斯', competitionName: '意甲', appearances: 45, goals: 2, assists: 2 },
    { season: 2023, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 33, goals: 1, assists: 2 },
    { season: 2024, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 43, goals: 3, assists: 0 },
    { season: 2025, clubName: '拜仁慕尼黑', competitionName: '德甲', appearances: 39, goals: 1, assists: 1 }
  ],
  'manuel akanji': [
    { season: 2022, clubName: '曼城', competitionName: '英超', appearances: 48, goals: 1, assists: 1 },
    { season: 2023, clubName: '曼城', competitionName: '英超', appearances: 48, goals: 4, assists: 2 },
    { season: 2024, clubName: '曼城', competitionName: '英超', appearances: 44, goals: 2, assists: 1 },
    { season: 2025, clubName: '曼城', competitionName: '英超', appearances: 36, goals: 1, assists: 0 }
  ],

  // === CA 160 STARS + ASTON VILLA & TOTTENHAM (Batch 6) ===
  'éderson': [
    { season: 2022, clubName: '亚特兰大', competitionName: '意甲', appearances: 37, goals: 1, assists: 1 },
    { season: 2023, clubName: '亚特兰大', competitionName: '意甲', appearances: 53, goals: 7, assists: 1 },
    { season: 2024, clubName: '亚特兰大', competitionName: '意甲', appearances: 49, goals: 5, assists: 1 },
    { season: 2025, clubName: '亚特兰大', competitionName: '意甲', appearances: 41, goals: 3, assists: 3 }
  ],
  'joan garcía': [
    { season: 2022, clubName: '西班牙人', competitionName: '西甲', appearances: 4, goals: 0, assists: 0 },
    { season: 2023, clubName: '西班牙人', competitionName: '西乙', appearances: 21, goals: 0, assists: 0 },
    { season: 2024, clubName: '西班牙人', competitionName: '西甲', appearances: 38, goals: 0, assists: 0 },
    { season: 2025, clubName: '巴塞罗那', competitionName: '西甲', appearances: 48, goals: 0, assists: 0 }
  ],
  'anthony gordon': [
    { season: 2022, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 32, goals: 4, assists: 2 },
    { season: 2023, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 48, goals: 12, assists: 11 },
    { season: 2024, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 42, goals: 7, assists: 6 },
    { season: 2025, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 47, goals: 17, assists: 2 }
  ],
  'álex baena': [
    { season: 2022, clubName: '比利亚雷亚尔', competitionName: '西甲', appearances: 48, goals: 12, assists: 3 },
    { season: 2023, clubName: '比利亚雷亚尔', competitionName: '西甲', appearances: 45, goals: 5, assists: 17 },
    { season: 2024, clubName: '比利亚雷亚尔', competitionName: '西甲', appearances: 33, goals: 7, assists: 9 },
    { season: 2025, clubName: '马德里竞技', competitionName: '西甲', appearances: 46, goals: 2, assists: 3 }
  ],
  'ademola lookman': [
    { season: 2022, clubName: '亚特兰大', competitionName: '意甲', appearances: 31, goals: 13, assists: 6 },
    { season: 2023, clubName: '亚特兰大', competitionName: '意甲', appearances: 42, goals: 16, assists: 8 },
    { season: 2024, clubName: '亚特兰大', competitionName: '意甲', appearances: 45, goals: 20, assists: 5 },
    { season: 2025, clubName: '马德里竞技', competitionName: '西甲', appearances: 45, goals: 13, assists: 4 }
  ],
  'ben white': [
    { season: 2022, clubName: '阿森纳', competitionName: '英超', appearances: 45, goals: 2, assists: 5 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 47, goals: 4, assists: 4 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 52, goals: 0, assists: 3 }
  ],
  'piero hincapié': [
    { season: 2022, clubName: '勒沃库森', competitionName: '德甲', appearances: 43, goals: 1, assists: 1 },
    { season: 2023, clubName: '勒沃库森', competitionName: '德甲', appearances: 43, goals: 1, assists: 1 },
    { season: 2024, clubName: '勒沃库森', competitionName: '德甲', appearances: 32, goals: 2, assists: 2 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 25, goals: 1, assists: 1 }
  ],
  'gabriel martinelli': [
    { season: 2022, clubName: '阿森纳', competitionName: '英超', appearances: 46, goals: 15, assists: 5 },
    { season: 2023, clubName: '阿森纳', competitionName: '英超', appearances: 44, goals: 8, assists: 4 },
    { season: 2024, clubName: '阿森纳', competitionName: '英超', appearances: 51, goals: 10, assists: 4 },
    { season: 2025, clubName: '阿森纳', competitionName: '英超', appearances: 30, goals: 1, assists: 4 }
  ],
  'elliot anderson': [
    { season: 2022, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 27, goals: 0, assists: 1 },
    { season: 2023, clubName: '纽卡斯尔联', competitionName: '英超', appearances: 26, goals: 0, assists: 2 },
    { season: 2024, clubName: '诺丁汉森林', competitionName: '英超', appearances: 37, goals: 2, assists: 6 },
    { season: 2025, clubName: '诺丁汉森林', competitionName: '英超', appearances: 38, goals: 4, assists: 4 }
  ],
  'ollie watkins': [
    { season: 2022, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 37, goals: 15, assists: 6 },
    { season: 2023, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 37, goals: 19, assists: 13 },
    { season: 2024, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 38, goals: 16, assists: 8 },
    { season: 2025, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 37, goals: 16, assists: 5 }
  ],
  'emiliano martínez': [
    { season: 2022, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 37, goals: 0, assists: 0 },
    { season: 2023, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 47, goals: 0, assists: 0 },
    { season: 2024, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 53, goals: 0, assists: 0 },
    { season: 2025, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 44, goals: 0, assists: 0 }
  ],
  'pau torres': [
    { season: 2022, clubName: '比利亚雷亚尔', competitionName: '西甲', appearances: 39, goals: 1, assists: 0 },
    { season: 2023, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 44, goals: 2, assists: 0 },
    { season: 2024, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 40, goals: 0, assists: 0 },
    { season: 2025, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 36, goals: 0, assists: 0 }
  ],
  'youri tielemans': [
    { season: 2022, clubName: '莱斯特城', competitionName: '英超', appearances: 33, goals: 4, assists: 2 },
    { season: 2023, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 46, goals: 3, assists: 7 },
    { season: 2024, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 53, goals: 5, assists: 10 },
    { season: 2025, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 35, goals: 2, assists: 7 }
  ],
  'john mcginn': [
    { season: 2022, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 36, goals: 1, assists: 3 },
    { season: 2023, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 49, goals: 9, assists: 6 },
    { season: 2024, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 47, goals: 5, assists: 4 },
    { season: 2025, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 45, goals: 6, assists: 8 }
  ],
  'boubacar kamara': [
    { season: 2022, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 26, goals: 0, assists: 1 },
    { season: 2023, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 30, goals: 1, assists: 1 },
    { season: 2024, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 43, goals: 1, assists: 0 },
    { season: 2025, clubName: '阿斯顿维拉', competitionName: '英超', appearances: 26, goals: 1, assists: 4 }
  ],
  'pedro porro': [
    { season: 2022, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 43, goals: 6, assists: 7 },
    { season: 2023, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 37, goals: 4, assists: 7 },
    { season: 2024, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 50, goals: 4, assists: 6 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 43, goals: 2, assists: 5 }
  ],
  'destiny udogie': [
    { season: 2022, clubName: '乌迪内斯', competitionName: '意甲', appearances: 35, goals: 3, assists: 4 },
    { season: 2023, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 30, goals: 2, assists: 3 },
    { season: 2024, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 36, goals: 0, assists: 2 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 35, goals: 0, assists: 3 }
  ],
  'brennan johnson': [
    { season: 2022, clubName: '诺丁汉森林', competitionName: '英超', appearances: 44, goals: 10, assists: 3 },
    { season: 2023, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 37, goals: 5, assists: 10 },
    { season: 2024, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 50, goals: 18, assists: 4 },
    { season: 2025, clubName: '水晶宫', competitionName: '英超', appearances: 48, goals: 2, assists: 3 }
  ],
  'dejan kulusevski': [
    { season: 2022, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 37, goals: 3, assists: 8 },
    { season: 2023, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 39, goals: 8, assists: 3 },
    { season: 2024, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 54, goals: 9, assists: 8 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 45, goals: 6, assists: 6 }
  ],
  'guglielmo vicario': [
    { season: 2022, clubName: '恩波利', competitionName: '意甲', appearances: 32, goals: 0, assists: 0 },
    { season: 2023, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 38, goals: 0, assists: 0 },
    { season: 2024, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 49, goals: 0, assists: 0 },
    { season: 2025, clubName: '托特纳姆热刺', competitionName: '英超', appearances: 41, goals: 0, assists: 0 }
  ],

  // === LA LIGA / SERIE A / LIGUE 1 / EREDIVISIE / PRIMEIRA LIGA / BUNDESLIGA (Batch 7) ===
  'oihan sancet': [
    { season: 2022, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 36, goals: 10, assists: 2 },
    { season: 2023, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 38, goals: 6, assists: 6 },
    { season: 2024, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 36, goals: 17, assists: 3 },
    { season: 2025, clubName: '毕尔巴鄂竞技', competitionName: '西甲', appearances: 28, goals: 4, assists: 2 }
  ],
  'mikel oyarzabal': [
    { season: 2022, clubName: '皇家社会', competitionName: '西甲', appearances: 28, goals: 4, assists: 1 },
    { season: 2023, clubName: '皇家社会', competitionName: '西甲', appearances: 44, goals: 14, assists: 3 },
    { season: 2024, clubName: '皇家社会', competitionName: '西甲', appearances: 53, goals: 18, assists: 6 },
    { season: 2025, clubName: '皇家社会', competitionName: '西甲', appearances: 39, goals: 18, assists: 4 }
  ],
  'takefusa kubo': [
    { season: 2022, clubName: '皇家社会', competitionName: '西甲', appearances: 44, goals: 9, assists: 7 },
    { season: 2023, clubName: '皇家社会', competitionName: '西甲', appearances: 41, goals: 7, assists: 5 },
    { season: 2024, clubName: '皇家社会', competitionName: '西甲', appearances: 36, goals: 5, assists: 4 }
  ],
  'jeremie boga': [
    { season: 2022, clubName: '亚特兰大', competitionName: '意甲', appearances: 25, goals: 2, assists: 5 },
    { season: 2023, clubName: '尼斯', competitionName: '法甲', appearances: 28, goals: 6, assists: 6 },
    { season: 2024, clubName: '尼斯', competitionName: '法甲', appearances: 35, goals: 3, assists: 3 }
  ],
  'samu aghehowa': [
    { season: 2023, clubName: '阿拉维斯', competitionName: '西甲', appearances: 34, goals: 8, assists: 1 }
  ],
  'joey veerman': [
    { season: 2022, clubName: '埃因霍温', competitionName: '荷甲', appearances: 33, goals: 4, assists: 10 },
    { season: 2023, clubName: '埃因霍温', competitionName: '荷甲', appearances: 29, goals: 5, assists: 16 },
    { season: 2024, clubName: '埃因霍温', competitionName: '荷甲', appearances: 27, goals: 1, assists: 8 },
    { season: 2025, clubName: '埃因霍温', competitionName: '荷甲', appearances: 30, goals: 8, assists: 14 }
  ],
  'jerdy schouten': [
    { season: 2022, clubName: '博洛尼亚', competitionName: '意甲', appearances: 31, goals: 0, assists: 0 },
    { season: 2023, clubName: '埃因霍温', competitionName: '荷甲', appearances: 29, goals: 2, assists: 1 },
    { season: 2025, clubName: '埃因霍温', competitionName: '荷甲', appearances: 28, goals: 1, assists: 0 }
  ],
  'malik tillman': [
    { season: 2022, clubName: '流浪者', competitionName: '苏超', appearances: 28, goals: 10, assists: 4 },
    { season: 2023, clubName: '埃因霍温', competitionName: '荷甲', appearances: 24, goals: 9, assists: 10 },
    { season: 2024, clubName: '埃因霍温', competitionName: '荷甲', appearances: 27, goals: 13, assists: 4 },
    { season: 2025, clubName: '勒沃库森', competitionName: '德甲', appearances: 30, goals: 8, assists: 3 }
  ],
  'kenneth taylor': [
    { season: 2022, clubName: '阿贾克斯', competitionName: '荷甲', appearances: 33, goals: 8, assists: 3 },
    { season: 2023, clubName: '阿贾克斯', competitionName: '荷甲', appearances: 34, goals: 5, assists: 3 }
  ],
  'jorrel hato': [
    { season: 2022, clubName: '阿贾克斯', competitionName: '荷甲', appearances: 15, goals: 1, assists: 0 },
    { season: 2023, clubName: '阿贾克斯', competitionName: '荷甲', appearances: 33, goals: 1, assists: 2 },
    { season: 2024, clubName: '阿贾克斯', competitionName: '荷甲', appearances: 30, goals: 2, assists: 6 }
  ],
  'pedro gonçalves': [
    { season: 2022, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 44, goals: 19, assists: 13 },
    { season: 2023, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 41, goals: 14, assists: 15 },
    { season: 2024, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 34, goals: 5, assists: 8 },
    { season: 2025, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 36, goals: 14, assists: 10 }
  ],
  'morten hjulmand': [
    { season: 2022, clubName: '莱切', competitionName: '意甲', appearances: 36, goals: 0, assists: 4 },
    { season: 2023, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 49, goals: 4, assists: 4 },
    { season: 2024, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 57, goals: 4, assists: 2 }
  ],
  'ousmane diomande': [
    { season: 2022, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 17, goals: 1, assists: 0 },
    { season: 2023, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 38, goals: 3, assists: 1 },
    { season: 2024, clubName: '葡萄牙体育', competitionName: '葡超', appearances: 42, goals: 2, assists: 0 }
  ],
  'álvaro carreras': [
    { season: 2022, clubName: '普雷斯顿', competitionName: '英冠', appearances: 42, goals: 0, assists: 4 },
    { season: 2023, clubName: '格拉纳达/本菲卡', competitionName: '葡超', appearances: 30, goals: 1, assists: 1 },
    { season: 2024, clubName: '本菲卡', competitionName: '葡超', appearances: 50, goals: 4, assists: 5 },
    { season: 2025, clubName: '皇家马德里', competitionName: '西甲', appearances: 39, goals: 2, assists: 3 }
  ],
  'vangelis pavlidis': [
    { season: 2022, clubName: '阿尔克马尔', competitionName: '荷甲', appearances: 46, goals: 23, assists: 14 },
    { season: 2023, clubName: '阿尔克马尔', competitionName: '荷甲', appearances: 44, goals: 33, assists: 5 },
    { season: 2024, clubName: '本菲卡', competitionName: '葡超', appearances: 51, goals: 30, assists: 10 }
  ],
  'benjamin šeško': [
    { season: 2022, clubName: '萨尔茨堡红牛', competitionName: '奥超', appearances: 41, goals: 18, assists: 3 },
    { season: 2023, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 42, goals: 18, assists: 2 },
    { season: 2024, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 45, goals: 21, assists: 6 },
    { season: 2025, clubName: '曼联', competitionName: '英超', appearances: 32, goals: 12, assists: 1 }
  ],
  'loïs openda': [
    { season: 2022, clubName: '朗斯', competitionName: '法甲', appearances: 42, goals: 21, assists: 4 },
    { season: 2023, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 45, goals: 28, assists: 7 },
    { season: 2024, clubName: 'RB莱比锡', competitionName: '德甲', appearances: 45, goals: 13, assists: 8 },
    { season: 2025, clubName: '尤文图斯', competitionName: '意甲', appearances: 36, goals: 2, assists: 0 }
  ],
  'exequiel palacios': [
    { season: 2022, clubName: '勒沃库森', competitionName: '德甲', appearances: 34, goals: 4, assists: 2 },
    { season: 2023, clubName: '勒沃库森', competitionName: '德甲', appearances: 36, goals: 6, assists: 5 },
    { season: 2024, clubName: '勒沃库森', competitionName: '德甲', appearances: 32, goals: 1, assists: 2 }
  ],
  'patrik schick': [
    { season: 2022, clubName: '勒沃库森', competitionName: '德甲', appearances: 23, goals: 4, assists: 1 },
    { season: 2023, clubName: '勒沃库森', competitionName: '德甲', appearances: 33, goals: 13, assists: 2 },
    { season: 2024, clubName: '勒沃库森', competitionName: '德甲', appearances: 45, goals: 27, assists: 0 },
    { season: 2025, clubName: '勒沃库森', competitionName: '德甲', appearances: 42, goals: 22, assists: 4 }
  ]
};

export function lookupRealCareerHistory(
  englishName: string | undefined,
  pos: Position,
  ca: number,
  age: number,
  currentValue: number,
  currentSeason: number
): { careerHistory: PlayerCareerSeason[]; valueHistory: PlayerValuePoint[] } | null {
  if (!englishName) return null;
  const rows = REAL_CAREER_HISTORY[englishName.trim().toLowerCase()];
  if (!rows || rows.length === 0) return null;

  const sorted = [...rows].sort((a, b) => a.season - b.season);
  const careerHistory: PlayerCareerSeason[] = [];
  const valueHistory: PlayerValuePoint[] = [];

  for (const r of sorted) {
    const yearsAgo = Math.max(0, currentSeason - r.season);
    const pastAge = Math.max(16, age - yearsAgo);
    const apps = Math.max(0, r.appearances);
    const contribPerApp = apps > 0 ? (r.goals + r.assists) / apps : 0;
    const baseRating =
      pos === 'GK' || pos === 'DEF'
        ? 6.65 + (ca - 135) * 0.012
        : 6.55 + (ca - 135) * 0.01 + contribPerApp * 0.85;
    const avgRating = Number(
      (r.avgRating ?? clamp(baseRating, 6.25, 8.25)).toFixed(2)
    );
    const derivedValue =
      r.marketValue ??
      Math.max(
        200_000,
        Math.round(
          calculateMarketValue(
            clamp(
              age <= 23 ? ca - yearsAgo * 5 : age >= 30 ? ca + Math.min(8, yearsAgo * 2) : ca - yearsAgo,
              70,
              195
            ),
            Math.max(ca, 140),
            pastAge
          ) / 100_000
        ) * 100_000
      );

    careerHistory.push({
      season: r.season,
      clubName: r.clubName,
      competitionName: r.competitionName,
      appearances: apps,
      goals: r.goals,
      assists: r.assists,
      avgRating,
      marketValue: derivedValue
    });
    valueHistory.push({
      label: `${String(r.season).slice(-2)}/${String(r.season + 1).slice(-2)}`,
      value: derivedValue
    });
  }

  valueHistory.push({
    label: `${String(currentSeason).slice(-2)}/${String(currentSeason + 1).slice(-2)}`,
    value: currentValue
  });

  return { careerHistory, valueHistory };
}
