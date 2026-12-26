import { loadUserPreferences, subscribeUserPreferences, type LanguageCode } from '../utils/userPreferences';
import { CLUB_ID_TO_EN, CLUB_ZH_TO_EN, PLAYER_ZH_TO_EN } from './entities.generated';
import { CJK_RE, translateTextToEnglish } from './templates';
import { UI_ZH_TO_EN } from './uiDict';

export type { LanguageCode };

export function getLanguage(): LanguageCode {
  return loadUserPreferences().language ?? 'zh';
}

export function isEnglish(): boolean {
  return getLanguage() === 'en';
}

/** Explicit translation helper for code/JSX when desired. */
export function tr(zh: string, en?: string): string {
  if (!isEnglish()) return zh;
  if (en) return en;
  return UI_ZH_TO_EN[zh] ?? translateTextToEnglish(zh);
}

/** Display player name: prefers `player.englishName` or generated map in English mode. */
export function displayPlayerName(player: { name: string; englishName?: string } | undefined | null): string {
  if (!player) return '';
  if (!isEnglish()) return player.name;
  return player.englishName || PLAYER_ZH_TO_EN[player.name] || translateTextToEnglish(player.name);
}

/** Display club name in active language. */
export function displayClubName(club: { id?: string; name: string; shortName?: string } | undefined | null, short = false): string {
  if (!club) return '';
  const raw = short ? club.shortName || club.name : club.name;
  if (!isEnglish()) return raw;
  if (!short && club.id && CLUB_ID_TO_EN[club.id]) return CLUB_ID_TO_EN[club.id];
  return CLUB_ZH_TO_EN[raw] || (club.id && CLUB_ID_TO_EN[club.id]) || translateTextToEnglish(raw);
}

// ---------------------------------------------------------------------------
// React-safe, zero-overhead live DOM localization layer
// - Inactive (observer disconnected, 0 cost) when language === 'zh'
// - WeakMap stores exact original Chinese text so switching en -> zh restores cleanly
// - Skips <script>, <style>, <noscript>, <input value>, [data-no-i18n]
// ---------------------------------------------------------------------------

const ATTRS_TO_TRANSLATE = ['placeholder', 'title', 'aria-label', 'alt'] as const;

const origTextMap = new WeakMap<Text, string>();
const translatedTextMap = new WeakMap<Text, string>();
const origAttrMap = new WeakMap<Element, Map<string, string>>();
const translatedAttrMap = new WeakMap<Element, Map<string, string>>();
const touchedTextNodes = new Set<Text>();
const touchedElements = new Set<Element>();

let observer: MutationObserver | null = null;
let isApplying = false;
let initialized = false;

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  const tag = el.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE' || tag === 'PRE') {
    return true;
  }
  if (el.closest('[data-no-i18n="true"]')) return true;
  return false;
}

function translateTextNode(node: Text): void {
  const val = node.nodeValue;
  if (!val) return;
  const parent = node.parentElement;
  if (shouldSkipElement(parent)) return;

  // If React updated the node to a new string, refresh original snapshot
  if (translatedTextMap.get(node) === val) return;
  if (!CJK_RE.test(val)) return;

  origTextMap.set(node, val);
  const en = translateTextToEnglish(val);
  if (en !== val) {
    translatedTextMap.set(node, en);
    touchedTextNodes.add(node);
    node.nodeValue = en;
  }
}

function translateElementAttrs(el: Element): void {
  if (shouldSkipElement(el)) return;
  for (const attr of ATTRS_TO_TRANSLATE) {
    const val = el.getAttribute(attr);
    if (!val || !CJK_RE.test(val)) continue;
    let lastTranslated = translatedAttrMap.get(el);
    if (lastTranslated?.get(attr) === val) continue;

    let orig = origAttrMap.get(el);
    if (!orig) {
      orig = new Map();
      origAttrMap.set(el, orig);
    }
    orig.set(attr, val);

    const en = translateTextToEnglish(val);
    if (en !== val) {
      if (!lastTranslated) {
        lastTranslated = new Map();
        translatedAttrMap.set(el, lastTranslated);
      }
      lastTranslated.set(attr, en);
      touchedElements.add(el);
      el.setAttribute(attr, en);
    }
  }
}

function walkAndTranslate(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as Element;
    if (shouldSkipElement(el)) return;
    translateElementAttrs(el);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.nodeType === Node.TEXT_NODE) {
      translateTextNode(node as Text);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      translateElementAttrs(node as Element);
    }
  }
}

function restoreAllChinese(): void {
  touchedTextNodes.forEach((node) => {
    const orig = origTextMap.get(node);
    if (orig !== undefined && node.isConnected) {
      node.nodeValue = orig;
    }
    translatedTextMap.delete(node);
  });
  touchedTextNodes.clear();

  touchedElements.forEach((el) => {
    const orig = origAttrMap.get(el);
    if (orig && el.isConnected) {
      orig.forEach((val, attr) => el.setAttribute(attr, val));
    }
    translatedAttrMap.delete(el);
  });
  touchedElements.clear();
}

function applyLanguageMeta(lang: LanguageCode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  document.title =
    lang === 'en'
      ? 'Football Manager Mobile 2027'
      : '绿茵传奇足球经理 - Football Manager Mobile';
}

function applyDomLanguage(lang: LanguageCode): void {
  if (typeof document === 'undefined' || !document.body) return;
  applyLanguageMeta(lang);

  if (lang === 'zh') {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    isApplying = true;
    try {
      restoreAllChinese();
    } finally {
      isApplying = false;
    }
    return;
  }

  // English mode
  isApplying = true;
  try {
    walkAndTranslate(document.body);
  } finally {
    isApplying = false;
  }

  if (!observer) {
    observer = new MutationObserver((mutations) => {
      if (isApplying) return;
      isApplying = true;
      try {
        for (const m of mutations) {
          if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
            translateTextNode(m.target as Text);
          } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
            translateElementAttrs(m.target as Element);
          } else if (m.type === 'childList') {
            m.addedNodes.forEach((n) => walkAndTranslate(n));
          }
        }
      } finally {
        isApplying = false;
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRS_TO_TRANSLATE],
    });
  }
}

/** Initialize i18n runtime once at app startup (src/main.tsx). */
export function initI18n(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const initial = loadUserPreferences().language ?? 'zh';
  applyDomLanguage(initial);

  subscribeUserPreferences((prefs) => {
    applyDomLanguage(prefs.language ?? 'zh');
  });
}
