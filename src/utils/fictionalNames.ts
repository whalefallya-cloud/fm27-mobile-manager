/**
 * Fictional-name display layer (v3.0, wang request 2026-12-29).
 *
 * Deterministic, display-only renaming: real club / league / player names are
 * mapped to stable invented names so the game can be shown/shared without real
 * trademarks and likenesses. The underlying data is untouched; switching back
 * to "real" mode restores every name exactly.
 *
 * NOTE: this is a display layer only. It does not remove real data from the
 * shipped bundle; splitting the real dataset out of the package is a separate
 * follow-up (see report).
 */

export type NameMode = 'real' | 'fictional';

/** FNV-1a hash -> unsigned 32-bit. Stable across sessions and saves. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Clubs: invented place + suffix, zh and en variants derived from the same seed
// so a club keeps a consistent identity across languages.
// ---------------------------------------------------------------------------

const CLUB_PLACE_ZH = [
  '临港', '望海', '云岭', '星桥', '枫原', '澜江', '栖凤', '听涛', '望舒', '青岚',
  '白鹭', '金沙', '银杏', '沧澜', '远山', '近水', '长风', '明湖', '归雁', '逐浪',
  '听松', '望岳', '临渊', '栖霞', '云汀', '星野', '枫桥', '澜沧', '青冥', '白沙',
  '金陵', '银川', '沧海', '远帆', '长乐', '明州', '归朴', '逐光', '听雨', '望京',
  '临川', '栖梧', '云麓', '星汉', '枫林', '澜庭', '青屿', '白塔', '金泽', '银滩'
] as const;

const CLUB_PLACE_EN = [
  'Harborview', 'Kingsmere', 'Alderford', 'Stonebridge', 'Ravenwood', 'Millbrook',
  'Ashford', 'Brookfield', 'Cliffhaven', 'Dunmore', 'Eastvale', 'Fairhaven',
  'Grantham', 'Halloway', 'Ironbridge', 'Kestrel', 'Larkspur', 'Marlowe',
  'Northgate', 'Oakenshield', 'Portside', 'Queensferry', 'Rothbury', 'Silverton',
  'Thornbury', 'Umberton', 'Valebridge', 'Westmere', 'Yarlington', 'Zephyr Town',
  'Amberley', 'Blackmoor', 'Cedarholm', 'Driftwood', 'Eldergrove', 'Falkirk Vale',
  'Glenmore', 'Highmarsh', 'Inverness Vale', 'Juniper', 'Kirkdale', 'Longshore',
  'Mistral', 'Nightingale', 'Osprey', 'Pemberton', 'Quarrybank', 'Ridgeway',
  'Saltmarsh', 'Tarnmoor'
] as const;

const CLUB_SUFFIX_ZH = ['联队', '竞技', '城', '流浪者', '竞技队', '足球俱乐部', '青年军', '港'] as const;
const CLUB_SUFFIX_EN = ['United', 'City', 'Rovers', 'Athletic', 'FC', 'Wanderers', 'Town', 'Harbour'] as const;

export interface FictionalClubName {
  zh: string;
  en: string;
  shortZh: string;
  shortEn: string;
}

export function fictionalClubName(clubKey: string): FictionalClubName {
  const seed = hashString(`club:${clubKey}`);
  const placeIdx = seed % CLUB_PLACE_ZH.length;
  const place2Idx = (seed >>> 6) % CLUB_PLACE_ZH.length;
  const suffixIdx = (seed >>> 12) % CLUB_SUFFIX_ZH.length;
  // Compound place keeps 272 clubs collision-free in practice (50x50x8 combos).
  const zh = `${CLUB_PLACE_ZH[placeIdx]}${CLUB_PLACE_ZH[place2Idx]}${CLUB_SUFFIX_ZH[suffixIdx]}`;
  const en = `${CLUB_PLACE_EN[placeIdx]} ${CLUB_PLACE_EN[place2Idx]} ${CLUB_SUFFIX_EN[suffixIdx]}`;
  const shortEn = CLUB_PLACE_EN[placeIdx].replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
  return { zh, en, shortZh: CLUB_PLACE_ZH[placeIdx], shortEn };
}

// ---------------------------------------------------------------------------
// Leagues / competitions
// ---------------------------------------------------------------------------

const LEAGUE_FICTIONAL: Record<string, { zh: string; en: string }> = {
  premier_league: { zh: '皇家顶级联赛', en: 'Royal Premier Division' },
  championship: { zh: '皇家次级联赛', en: 'Royal Second Division' },
  la_liga: { zh: '伊比利亚甲级联赛', en: 'Iberian First Division' },
  segunda: { zh: '伊比利亚乙级联赛', en: 'Iberian Second Division' },
  serie_a: { zh: '亚平宁甲级联赛', en: 'Apennine First Division' },
  serie_b: { zh: '亚平宁乙级联赛', en: 'Apennine Second Division' },
  bundesliga: { zh: '莱茵甲级联赛', en: 'Rhine First Division' },
  bundesliga_2: { zh: '莱茵乙级联赛', en: 'Rhine Second Division' },
  ligue_1: { zh: '高卢甲级联赛', en: 'Gaul First Division' },
  ligue_2: { zh: '高卢乙级联赛', en: 'Gaul Second Division' },
  eredivisie: { zh: '低地甲级联赛', en: 'Lowlands First Division' },
  eerste_divisie: { zh: '低地乙级联赛', en: 'Lowlands Second Division' },
  primeira_liga: { zh: '卢西塔尼亚甲级联赛', en: 'Lusitanian First Division' },
  liga_portugal_2: { zh: '卢西塔尼亚乙级联赛', en: 'Lusitanian Second Division' },
  super_lig: { zh: '安纳托利亚超级联赛', en: 'Anatolian Premier League' },
  pro_league: { zh: '佛兰德斯甲级联赛', en: 'Flanders First Division' },
  scottish_prem: { zh: '高地超级联赛', en: 'Highland Premiership' },
  austrian_bl: { zh: '阿尔卑斯超级联赛', en: 'Alpine Bundesliga' },
  swiss_super: { zh: '海尔维第超级联赛', en: 'Helvetic Super League' },
  saudi_pro_league: { zh: '海湾职业联赛', en: 'Gulf Pro League' },
  ucl: { zh: '欧陆冠军杯', en: 'Continental Champions Cup' },
  uel: { zh: '欧陆联盟杯', en: 'Continental Union Cup' },
  uecl: { zh: '欧陆协作杯', en: 'Continental Conference Trophy' },
  cup_eng: { zh: '皇家杯', en: 'Royal Cup' },
  cup_eng_lg: { zh: '皇家联赛杯', en: 'Royal League Cup' },
  cup_esp: { zh: '伊比利亚杯', en: 'Iberian Cup' },
  cup_ita: { zh: '亚平宁杯', en: 'Apennine Cup' },
  cup_ger: { zh: '莱茵杯', en: 'Rhine Cup' },
  cup_fra: { zh: '高卢杯', en: 'Gaul Cup' },
  cup_ned: { zh: '低地杯', en: 'Lowlands Cup' },
  cup_por: { zh: '卢西塔尼亚杯', en: 'Lusitanian Cup' },
  cup_por_lg: { zh: '卢西塔尼亚联赛杯', en: 'Lusitanian League Cup' },
  cup_tur: { zh: '安纳托利亚杯', en: 'Anatolian Cup' },
  cup_bel: { zh: '佛兰德斯杯', en: 'Flanders Cup' },
  cup_sco: { zh: '高地足总杯', en: 'Highland Cup' },
  cup_aut: { zh: '阿尔卑斯杯', en: 'Alpine Cup' },
  cup_sui: { zh: '海尔维第杯', en: 'Helvetic Cup' },
  cup_sau: { zh: '海湾国王杯', en: 'Gulf Cup' }
};

export function fictionalLeagueName(leagueKey: string): { zh: string; en: string } {
  const known = LEAGUE_FICTIONAL[leagueKey];
  if (known) return known;
  const seed = hashString(`league:${leagueKey}`);
  const place = CLUB_PLACE_ZH[seed % CLUB_PLACE_ZH.length];
  const placeEn = CLUB_PLACE_EN[seed % CLUB_PLACE_EN.length];
  return { zh: `${place}联赛`, en: `${placeEn} League` };
}

// ---------------------------------------------------------------------------
// Players: name pools grouped by broad nationality/language region so a
// fictional squad still "sounds" like where its players come from.
// ---------------------------------------------------------------------------

interface NamePool {
  firstZh: readonly string[];
  lastZh: readonly string[];
  firstEn: readonly string[];
  lastEn: readonly string[];
}

const POOLS: Record<string, NamePool> = {
  british: {
    firstZh: ['杰克', '哈里', '奥利弗', '乔治', '阿尔菲', '查理', '弗雷迪', '阿奇', '西奥', '卢卡斯'],
    lastZh: ['哈特利', '温特斯', '布莱克伍德', '霍桑', '梅里克', '阿什福德', '科尔比', '邓洛普', '法尔科纳', '格伦维尔'],
    firstEn: ['Jack', 'Harry', 'Oliver', 'George', 'Alfie', 'Charlie', 'Freddie', 'Archie', 'Theo', 'Lucas'],
    lastEn: ['Hartley', 'Winters', 'Blackwood', 'Hawthorne', 'Merrick', 'Ashford', 'Colby', 'Dunlop', 'Falconer', 'Grenville']
  },
  iberian: {
    firstZh: ['迭戈', '马特奥', '圣地亚哥', '亚历杭德罗', '费尔南多', '罗德里戈', '伊万', '阿尔瓦罗', '乌戈', '马科斯'],
    lastZh: ['贝拉斯克斯', '蒙特罗', '萨拉查', '卡瓦略', '门多萨', '费雷拉', '奥尔特加', '巴雷托', '科尔德罗', '皮涅罗'],
    firstEn: ['Diego', 'Mateo', 'Santiago', 'Alejandro', 'Fernando', 'Rodrigo', 'Ivan', 'Alvaro', 'Hugo', 'Marcos'],
    lastEn: ['Velazquez', 'Montero', 'Salazar', 'Carvalho', 'Mendoza', 'Ferreira', 'Ortega', 'Barreto', 'Cordero', 'Pinheiro']
  },
  germanic: {
    firstZh: ['卢卡斯', '菲利克斯', '约纳斯', '马克西米利安', '蒂姆', '尼克拉斯', '弗洛里安', '莱昂', '马蒂斯', '约书亚'],
    lastZh: ['温特哈尔特', '布兰特纳', '霍夫曼斯', '克鲁格尔', '塞德尔', '瓦格纳特', '林德纳', '奥斯特曼', '费希特尔', '布劳纳'],
    firstEn: ['Lukas', 'Felix', 'Jonas', 'Maximilian', 'Tim', 'Niklas', 'Florian', 'Leon', 'Mathis', 'Joshua'],
    lastEn: ['Winterhalter', 'Brandtner', 'Hoffmans', 'Kruger', 'Seidel', 'Wagnert', 'Lindner', 'Ostermann', 'Fichtel', 'Brauner']
  },
  french: {
    firstZh: ['卢卡', '于戈', '路易', '加布里埃尔', '拉斐尔', '朱尔', '马埃尔', '诺亚', '埃唐', '保罗'],
    lastZh: ['博蒙', '拉罗什', '梅西耶', '杜瓦尔', '沙尔庞捷', '勒费弗尔', '莫罗', '吉拉尔', '方丹', '鲁索'],
    firstEn: ['Lucas', 'Hugo', 'Louis', 'Gabriel', 'Raphael', 'Jules', 'Mael', 'Noah', 'Ethan', 'Paul'],
    lastEn: ['Beaumont', 'Laroche', 'Mercier', 'Duval', 'Charpentier', 'Lefevre', 'Moreau', 'Girard', 'Fontaine', 'Rousseau']
  },
  italian: {
    firstZh: ['洛伦佐', '马特奥', '亚历山德罗', '弗朗切斯科', '莱昂纳多', '加布里埃莱', '里卡尔多', '西蒙尼', '安德烈亚', '费德里科'],
    lastZh: ['贝利尼', '马尔凯蒂', '圣托罗', '里奇', '格雷科', '马里诺', '莫雷蒂', '康蒂', '菲奥雷', '塞拉'],
    firstEn: ['Lorenzo', 'Matteo', 'Alessandro', 'Francesco', 'Leonardo', 'Gabriele', 'Riccardo', 'Simone', 'Andrea', 'Federico'],
    lastEn: ['Bellini', 'Marchetti', 'Santoro', 'Ricci', 'Greco', 'Marino', 'Moretti', 'Conti', 'Fiore', 'Serra']
  },
  dutch: {
    firstZh: ['卢克', '达安', '布拉姆', '塞姆', '芬恩', '米兰', '杰西', '蒂斯', '鲁本', '约斯特'],
    lastZh: ['范德梅尔', '德弗里斯曼', '范登贝尔格', '巴克尔', '扬森斯', '维瑟尔', '斯米特', '梅耶尔', '德波尔', '范戴克曼'],
    firstEn: ['Luuk', 'Daan', 'Bram', 'Sem', 'Finn', 'Milan', 'Jesse', 'Thijs', 'Ruben', 'Joost'],
    lastEn: ['van der Meer', 'de Vriesman', 'van den Bergh', 'Bakker', 'Janssens', 'Visser', 'Smit', 'Meijer', 'de Boer', 'van Dijkman']
  },
  scandi: {
    firstZh: ['诺亚', '威廉', '奥利弗', '埃利亚斯', '卢卡斯', '利亚姆', '诺埃尔', '亚当', '菲利克斯', '奥斯卡'],
    lastZh: ['林德奎斯特', '哈根', '索尔贝里', '维克伦德', '埃克伦德', '布兰特', '霍尔姆', '斯特兰德', '尼尔森德', '阿斯普伦德'],
    firstEn: ['Noah', 'William', 'Oliver', 'Elias', 'Lucas', 'Liam', 'Noel', 'Adam', 'Felix', 'Oscar'],
    lastEn: ['Lindqvist', 'Hagen', 'Solberg', 'Viklund', 'Eklund', 'Brandt', 'Holm', 'Strand', 'Nilsonde', 'Asplund']
  },
  slavic: {
    firstZh: ['卢卡', '马尔科', '伊万', '斯特凡', '尼古拉', '德扬', '米洛什', '安德烈', '托马什', '扬'],
    lastZh: ['科瓦切维奇', '彼得罗维奇', '约万诺维奇', '诺瓦克', '霍瓦特', '巴比奇', '克拉利', '杜达', '扎伊茨', '梅德韦杰夫'],
    firstEn: ['Luka', 'Marko', 'Ivan', 'Stefan', 'Nikola', 'Dejan', 'Milos', 'Andrej', 'Tomas', 'Jan'],
    lastEn: ['Kovacevic', 'Petrovic', 'Jovanovic', 'Novak', 'Horvat', 'Babic', 'Kralj', 'Duda', 'Zajc', 'Medvedev']
  },
  african: {
    firstZh: ['夸梅', '阿马杜', '塞库', '穆萨', '伊布拉希马', '奥卢瓦塞贡', '奇内杜', '坦代', '卡马拉', '尤素福'],
    lastZh: ['恩迪亚耶', '特拉奥雷', '巴卡约科', '迪亚洛', '萨尔', '恩戈马', '奥卡福', '阿德耶米', '门萨', '迪奥普'],
    firstEn: ['Kwame', 'Amadou', 'Sekou', 'Moussa', 'Ibrahima', 'Oluwasegun', 'Chinedu', 'Tendai', 'Kamara', 'Youssouf'],
    lastEn: ["N'Diaye", 'Traore', 'Bakayoko', 'Diallo', 'Sarr', 'Ngoma', 'Okafor', 'Adeyemi', 'Mensah', 'Diop']
  },
  asian: {
    firstZh: ['翔太', '莲', '悠真', '大翔', '颯', '湊', '阳翔', '树', '苍', '律'],
    lastZh: ['高桥', '田中', '渡边', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐佐木'],
    firstEn: ['Shota', 'Ren', 'Yuma', 'Hiroto', 'Sora', 'Minato', 'Haruto', 'Itsuki', 'Ao', 'Ritsu'],
    lastEn: ['Takahashi', 'Tanaka', 'Watanabe', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Yamada', 'Sasaki']
  },
  generic: {
    firstZh: ['亚历克斯', '丹尼尔', '大卫', '迈克尔', '詹姆斯', '罗伯特', '托马斯', '克里斯', '安德鲁', '马修'],
    lastZh: ['卡特', '里德', '摩根', '贝利', '凯利', '巴恩斯', '罗斯', '亨德森', '科尔曼', '西蒙斯'],
    firstEn: ['Alex', 'Daniel', 'David', 'Michael', 'James', 'Robert', 'Thomas', 'Chris', 'Andrew', 'Matthew'],
    lastEn: ['Carter', 'Reed', 'Morgan', 'Bailey', 'Kelly', 'Barnes', 'Ross', 'Henderson', 'Coleman', 'Simmons']
  }
};

const NATIONALITY_POOL: Record<string, string> = {
  英格兰: 'british', 苏格兰: 'british', 威尔士: 'british', 北爱尔兰: 'british', 爱尔兰: 'british',
  England: 'british', Scotland: 'british', Wales: 'british', Ireland: 'british',
  西班牙: 'iberian', 葡萄牙: 'iberian', 阿根廷: 'iberian', 巴西: 'iberian', 乌拉圭: 'iberian',
  哥伦比亚: 'iberian', 墨西哥: 'iberian', 智利: 'iberian', 秘鲁: 'iberian',
  Spain: 'iberian', Portugal: 'iberian', Argentina: 'iberian', Brazil: 'iberian',
  德国: 'germanic', 奥地利: 'germanic', 瑞士: 'germanic', Germany: 'germanic', Austria: 'germanic',
  法国: 'french', 比利时: 'french', France: 'french', Belgium: 'french',
  意大利: 'italian', Italy: 'italian',
  荷兰: 'dutch', Netherlands: 'dutch', Holland: 'dutch',
  丹麦: 'scandi', 瑞典: 'scandi', 挪威: 'scandi', 芬兰: 'scandi', 冰岛: 'scandi',
  Denmark: 'scandi', Sweden: 'scandi', Norway: 'scandi',
  克罗地亚: 'slavic', 塞尔维亚: 'slavic', 波兰: 'slavic', 捷克: 'slavic', 乌克兰: 'slavic',
  俄罗斯: 'slavic', 斯洛伐克: 'slavic', 斯洛文尼亚: 'slavic', 波黑: 'slavic',
  Croatia: 'slavic', Serbia: 'slavic', Poland: 'slavic',
  塞内加尔: 'african', 尼日利亚: 'african', 喀麦隆: 'african', 加纳: 'african', 马里: 'african',
  科特迪瓦: 'african', 摩洛哥: 'african', 阿尔及利亚: 'african', 埃及: 'african', 南非: 'african',
  Senegal: 'african', Nigeria: 'african', Ghana: 'african', Morocco: 'african',
  日本: 'asian', 韩国: 'asian', 中国: 'asian', Japan: 'asian', 'South Korea': 'asian', Korea: 'asian'
};

export function fictionalPlayerName(
  playerKey: string,
  nationality?: string
): { zh: string; en: string } {
  const pool = POOLS[(nationality && NATIONALITY_POOL[nationality]) || 'generic'];
  const seed = hashString(`player:${playerKey}`);
  const firstIdx = seed % pool.firstZh.length;
  const midIdx = (seed >>> 5) % pool.firstZh.length;
  const lastIdx = (seed >>> 10) % pool.lastZh.length;
  const last2Idx = (seed >>> 15) % pool.lastZh.length;
  // Disambiguator: two different real players can hash to the same pool combo;
  // fold extra hash bits into a middle initial in en and keep zh stable.
  const initial = String.fromCharCode(65 + ((seed >>> 20) % 26));
  return {
    zh: `${pool.firstZh[firstIdx]}·${pool.firstZh[midIdx]}·${pool.lastZh[lastIdx]}-${pool.lastZh[last2Idx]}`,
    en: `${pool.firstEn[firstIdx]} ${initial}. ${pool.lastEn[lastIdx]}-${pool.lastEn[last2Idx]}`
  };
}

// ---------------------------------------------------------------------------
// Free-text replacement (news bodies, commentary, historical strings).
// Callers register real->fictional pairs for the entities in the current save;
// replacement is longest-first so full names win over short names.
// ---------------------------------------------------------------------------

const textRegistry = new Map<string, string>();

export function registerFictionalTextMapping(real: string, fictional: string): void {
  if (real && fictional && real !== fictional) textRegistry.set(real, fictional);
}

export function fictionalizeText(text: string): string {
  if (!text || textRegistry.size === 0) return text;
  const keys = [...textRegistry.keys()].sort((a, b) => b.length - a.length);
  let out = text;
  for (const k of keys) {
    if (out.includes(k)) out = out.split(k).join(textRegistry.get(k)!);
  }
  return out;
}

export function clearFictionalTextRegistry(): void {
  textRegistry.clear();
}
