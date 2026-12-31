import { useSyncExternalStore } from 'react';
import {
  loadUserPreferences,
  subscribeUserPreferences,
  type LanguageCode
} from '../utils/userPreferences';
import { CLUB_ID_TO_EN, CLUB_ZH_TO_EN, PLAYER_ZH_TO_EN } from './entities.generated';
import {
  fictionalClubName,
  fictionalLeagueName,
  fictionalPlayerName,
  fictionalizeText,
  registerFictionalTextMapping
} from '../utils/fictionalNames';

let clubKeyByZhName: Map<string, string> | null = null;
/** Canonical club key so name-string lookups match id-based fictional names. */
function resolveClubKey(zhName: string): string {
  if (!clubKeyByZhName) {
    clubKeyByZhName = new Map();
    const idByEn = new Map(Object.entries(CLUB_ID_TO_EN).map(([id, en]) => [en, id]));
    for (const [zh, en] of Object.entries(CLUB_ZH_TO_EN)) {
      const id = idByEn.get(en);
      if (id) clubKeyByZhName.set(zh, id);
    }
  }
  return clubKeyByZhName.get(zhName) ?? zhName;
}

export function getNameMode(): 'real' | 'fictional' {
  return loadUserPreferences().nameMode ?? 'real';
}

export function isFictionalNames(): boolean {
  return getNameMode() === 'fictional';
}

/** Reactive hook for the real/fictional name mode. */
export function useNameMode(): 'real' | 'fictional' {
  return useSyncExternalStore(
    subscribeUserPreferences,
    () => loadUserPreferences().nameMode ?? 'real',
    () => 'real'
  );
}

/** Fictionalize free text (news bodies etc.) when fictional mode is on. */
/**
 * Seed the free-text replacement registry with every club/player in the save
 * so already-generated news/commentary text fictionalizes consistently.
 */
export function registerFictionalEntities(
  clubs: Record<
    string,
    {
      id?: string;
      name: string;
      shortName?: string;
      aiManager?: { name: string; englishName?: string; nationality?: string };
      chairman?: { name: string; englishName?: string; nationality?: string };
    }
  >,
  players: Record<string, { id?: string; name: string; englishName?: string; nationality?: string }>,
  staff?: Record<string, { name: string; englishName?: string; nationality?: string }>
): void {
  for (const club of Object.values(clubs)) {
    const fic = fictionalClubName(club.id || club.name);
    registerFictionalTextMapping(club.name, fic.zh);
    if (club.shortName) registerFictionalTextMapping(club.shortName, fic.shortZh);
  }
  const leagueZh: Record<string, string> = {
    英格兰超级联赛: 'premier_league', 英超: 'premier_league',
    英格兰冠军联赛: 'championship', 英冠: 'championship',
    西甲: 'la_liga', 西乙: 'segunda', 意甲: 'serie_a', 意乙: 'serie_b',
    德甲: 'bundesliga', 德乙: 'bundesliga_2', 法甲: 'ligue_1', 法乙: 'ligue_2',
    荷甲: 'eredivisie', 荷乙: 'eerste_divisie', 葡超: 'primeira_liga', 葡甲: 'liga_portugal_2',
    土超: 'super_lig', 比甲: 'pro_league', 苏超: 'scottish_prem',
    奥甲: 'austrian_bl', 瑞超: 'swiss_super', 沙特联: 'saudi_pro_league',
    欧冠: 'ucl', 欧联: 'uel', 欧协联: 'uecl'
  };
  for (const [zh, id] of Object.entries(leagueZh)) {
    registerFictionalTextMapping(zh, fictionalLeagueName(id).zh);
  }
  for (const player of Object.values(players)) {
    const fic = fictionalPlayerName(player.id || player.name, player.nationality);
    registerFictionalTextMapping(player.name, fic.zh);
    if (player.englishName) registerFictionalTextMapping(player.englishName, fic.en);
  }
  // REQ-C3: chairmen, AI managers and staff fictionalize too.
  const people: Array<{ name: string; englishName?: string; nationality?: string }> = [];
  for (const club of Object.values(clubs)) {
    if (club.aiManager) people.push(club.aiManager);
    if (club.chairman) people.push(club.chairman);
  }
  if (staff) people.push(...Object.values(staff));
  for (const person of people) {
    const fic = fictionalPlayerName(person.name, person.nationality);
    registerFictionalTextMapping(person.name, fic.zh);
    if (person.englishName) registerFictionalTextMapping(person.englishName, fic.en);
  }
}

/** REQ-C3: display a staff/chairman/manager name, fictionalized when needed. */
export function displayStaffName(
  person: { name: string; englishName?: string; nationality?: string } | undefined | null,
  lang: LanguageCode = getLanguage()
): string {
  if (!person) return '';
  if (isFictionalNames()) {
    const fic = fictionalPlayerName(person.name, person.nationality);
    registerFictionalTextMapping(person.name, fic.zh);
    if (person.englishName) registerFictionalTextMapping(person.englishName, fic.en);
    return lang === 'en' ? fic.en : fic.zh;
  }
  return lang === 'en' ? person.englishName || person.name : person.name;
}

export function displayText(text: string): string {
  return isFictionalNames() ? fictionalizeText(text) : text;
}

export type { LanguageCode };

export function getLanguage(): LanguageCode {
  return loadUserPreferences().language ?? 'zh';
}

export function isEnglish(): boolean {
  return getLanguage() === 'en';
}

/** Reactive React hook returning the active language ('zh' | 'en'). */
export function useLang(): LanguageCode {
  return useSyncExternalStore(
    subscribeUserPreferences,
    () => loadUserPreferences().language ?? 'zh',
    () => 'zh'
  );
}

/** Explicit bilingual selector using current global language. */
export function t(zh: string, en: string): string {
  return isEnglish() ? en : zh;
}

/** Explicit bilingual selector using an explicit lang parameter. */
export function tL(lang: LanguageCode, zh: string, en: string): string {
  return lang === 'en' ? en : zh;
}

/** Display player name: prefers `englishName` or verified entity map in English mode. */
export function displayPlayerName(
  player:
    | { id?: string; name: string; englishName?: string; nationality?: string }
    | undefined
    | null,
  lang: LanguageCode = getLanguage()
): string {
  if (!player) return '';
  if (isFictionalNames()) {
    const fic = fictionalPlayerName(player.id || player.name, player.nationality);
    registerFictionalTextMapping(player.name, fic.zh);
    if (player.englishName) registerFictionalTextMapping(player.englishName, fic.en);
    return lang === 'en' ? fic.en : fic.zh;
  }
  if (lang !== 'en') return player.name;
  return player.englishName || PLAYER_ZH_TO_EN[player.name] || player.name;
}

/** Display club name in the active language using ID lookup first, then alias map. */
export function displayClubName(
  club: { id?: string; name: string; shortName?: string } | undefined | null,
  short = false,
  lang: LanguageCode = getLanguage()
): string {
  if (!club) return '';
  if (isFictionalNames()) {
    const fic = fictionalClubName(club.id || club.name);
    registerFictionalTextMapping(club.name, fic.zh);
    if (club.shortName) registerFictionalTextMapping(club.shortName, fic.shortZh);
    if (lang === 'en') return short ? fic.shortEn : fic.en;
    return short ? fic.shortZh : fic.zh;
  }
  const raw = short ? club.shortName || club.name : club.name;
  if (lang !== 'en') return raw;
  if (!short && club.id && CLUB_ID_TO_EN[club.id]) return CLUB_ID_TO_EN[club.id];
  return CLUB_ZH_TO_EN[raw] || (club.id && CLUB_ID_TO_EN[club.id]) || raw;
}

/** Display club name from a plain string (e.g. historical transfer log or career row). */
export function displayClubString(zhName: string, lang: LanguageCode = getLanguage()): string {
  if (isFictionalNames()) {
    const fic = fictionalClubName(resolveClubKey(zhName));
    registerFictionalTextMapping(zhName, fic.zh);
    return lang === 'en' ? fic.en : fic.zh;
  }
  if (lang !== 'en') return zhName;
  return CLUB_ZH_TO_EN[zhName] || zhName;
}

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

/** Formats an ISO date (YYYY-MM-DD) cleanly in Chinese or English. */
export function formatDateLocalized(isoDate: string, lang: LanguageCode = getLanguage()): string {
  if (!isoDate) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) return isoDate;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (lang === 'en') {
    return `${MONTH_ABBR[Math.max(0, Math.min(11, mo - 1))]} ${d}, ${y} · ${WEEKDAY_EN[dt.getUTCDay()]}`;
  }
  return `${y}年${mo}月${d}日 · ${WEEKDAY_ZH[dt.getUTCDay()]}`;
}

let initialized = false;

function syncDocumentMeta(lang: LanguageCode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  document.title =
    lang === 'en'
      ? 'Football Manager Mobile 2027'
      : '绿茵传奇足球经理 - Football Manager Mobile';
}

/**
 * Initializes document metadata sync (NO MutationObserver / DOM guessing!).
 * All UI strings render directly via React useLang() + t(zh, en).
 */
export function initI18n(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  syncDocumentMeta(getLanguage());
  subscribeUserPreferences((prefs) => {
    syncDocumentMeta(prefs.language ?? 'zh');
  });
}
