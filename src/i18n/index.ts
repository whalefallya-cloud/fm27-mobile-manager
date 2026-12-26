import { useSyncExternalStore } from 'react';
import {
  loadUserPreferences,
  subscribeUserPreferences,
  type LanguageCode
} from '../utils/userPreferences';
import { CLUB_ID_TO_EN, CLUB_ZH_TO_EN, PLAYER_ZH_TO_EN } from './entities.generated';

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
  player: { name: string; englishName?: string } | undefined | null,
  lang: LanguageCode = getLanguage()
): string {
  if (!player) return '';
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
  const raw = short ? club.shortName || club.name : club.name;
  if (lang !== 'en') return raw;
  if (!short && club.id && CLUB_ID_TO_EN[club.id]) return CLUB_ID_TO_EN[club.id];
  return CLUB_ZH_TO_EN[raw] || (club.id && CLUB_ID_TO_EN[club.id]) || raw;
}

/** Display club name from a plain string (e.g. historical transfer log or career row). */
export function displayClubString(zhName: string, lang: LanguageCode = getLanguage()): string {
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
