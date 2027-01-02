export type LanguageCode = 'zh' | 'en';
export type ThemeMode = 'dark' | 'light' | 'oled' | 'system';
export type AccentTheme = 'emerald' | 'sky' | 'amber' | 'rose' | 'violet' | 'club';
export type CurrencyCode = 'EUR' | 'GBP' | 'USD';
export type NumberFormatMode = 'cn' | 'intl';
export type FontScaleMode = 'compact' | 'standard' | 'large';
export type DensityMode = 'compact' | 'comfortable';
export type AttrColorMode = 'standard' | 'fm_classic' | 'colorblind';
export type CAPAVisibilityMode = 'show' | 'hide_pa' | 'hide_all';
export type NameMode = 'real' | 'fictional';

export interface PushCategorySettings {
  match: boolean;
  transfer: boolean;
  board: boolean;
  injury: boolean;
  award: boolean;
  rumors: boolean;
}

export interface UserPreferences {
  language: LanguageCode;
  theme: ThemeMode;
  accentTheme: AccentTheme;
  currency: CurrencyCode;
  numberFormat: NumberFormatMode;
  fontScale: FontScaleMode;
  density: DensityMode;
  attrColorMode: AttrColorMode;
  caPaVisibility: CAPAVisibilityMode;
  nameMode: NameMode;
  soundEnabled: boolean;
  soundVolume: number;
  defaultMatchSpeed: 1 | 2;
  autoDelegatePrePress: boolean;
  stopOnMinorNews: boolean;
  fullscreen: boolean;
  matchHighlightMode: 'full' | 'key';
  pushNotifications: boolean;
  browserNotifications: boolean;
  pushCategories: PushCategorySettings;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  language: 'zh',
  theme: 'dark',
  accentTheme: 'emerald',
  currency: 'EUR',
  numberFormat: 'cn',
  fontScale: 'standard',
  density: 'comfortable',
  attrColorMode: 'standard',
  caPaVisibility: 'hide_pa', // REQ-D3 (wang 2026-12-29): PA hidden by default, switchable in settings
  nameMode: 'real', // real names by default; fictional mode is a display-layer rename
  soundEnabled: true,
  soundVolume: 0.5,
  defaultMatchSpeed: 2,
  autoDelegatePrePress: false,
  stopOnMinorNews: false,
  fullscreen: false,
  matchHighlightMode: 'full',
  pushNotifications: false,
  browserNotifications: false,
  pushCategories: {
    match: true,
    transfer: true,
    board: true,
    injury: true,
    award: true,
    rumors: false,
  },
};

const STORAGE_KEY = 'fm27_user_preferences_v2';

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; rate: number; label: string }> = {
  EUR: { symbol: '€', rate: 1, label: '欧元 (€)' },
  GBP: { symbol: '£', rate: 0.85, label: '英镑 (£)' },
  USD: { symbol: '$', rate: 1.09, label: '美元 ($)' },
};

const ACCENT_PALETTES: Record<Exclude<AccentTheme, 'club'>, { primary: string; strong: string; soft: string; contrast: string }> = {
  emerald: { primary: '#10b981', strong: '#059669', soft: 'rgba(16, 185, 129, 0.14)', contrast: '#ffffff' },
  sky: { primary: '#0ea5e9', strong: '#0284c7', soft: 'rgba(14, 165, 233, 0.14)', contrast: '#ffffff' },
  amber: { primary: '#f59e0b', strong: '#d97706', soft: 'rgba(245, 158, 11, 0.16)', contrast: '#0f172a' },
  rose: { primary: '#f43f5e', strong: '#e11d48', soft: 'rgba(244, 63, 94, 0.14)', contrast: '#ffffff' },
  violet: { primary: '#8b5cf6', strong: '#7c3aed', soft: 'rgba(139, 92, 246, 0.14)', contrast: '#ffffff' },
};

let cachedPrefs: UserPreferences | null = null;
const listeners = new Set<(prefs: UserPreferences) => void>();

function safeParseHex(hex?: string): [number, number, number] | null {
  if (!hex) return null;
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

export function getContrastTextColor(hex?: string): string {
  const rgb = safeParseHex(hex);
  if (!rgb) return '#ffffff';
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.42 ? '#0f172a' : '#ffffff';
}

export function resolveEffectiveTheme(mode: ThemeMode): 'dark' | 'light' | 'oled' {
  if (mode !== 'system') return mode;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
  } catch {
    // Fallback in non-DOM test runtimes
  }
  return 'dark';
}

export function loadUserPreferences(): UserPreferences {
  if (cachedPrefs) return cachedPrefs;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserPreferences>;
        cachedPrefs = {
          ...DEFAULT_USER_PREFERENCES,
          ...parsed,
          pushCategories: {
            ...DEFAULT_USER_PREFERENCES.pushCategories,
            ...(parsed.pushCategories ?? {}),
          },
        };
        return cachedPrefs;
      }
    }
  } catch {
    // Ignore storage parse failure
  }
  cachedPrefs = {
    ...DEFAULT_USER_PREFERENCES,
    language: 'zh',
    pushCategories: { ...DEFAULT_USER_PREFERENCES.pushCategories },
  };
  return cachedPrefs;
}

export function getUserPreferences(): UserPreferences {
  return loadUserPreferences();
}

export function subscribeUserPreferences(listener: (prefs: UserPreferences) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function applyPreferencesToDocument(
  prefs: UserPreferences,
  clubColors?: { primary?: string; secondary?: string }
): 'dark' | 'light' | 'oled' {
  const effective = resolveEffectiveTheme(prefs.theme);
  try {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.dataset.theme = effective;
      root.dataset.accent = prefs.accentTheme;
      root.dataset.fontScale = prefs.fontScale;
      root.dataset.density = prefs.density;

      let palette = ACCENT_PALETTES[prefs.accentTheme === 'club' ? 'emerald' : prefs.accentTheme];
      if (prefs.accentTheme === 'club' && clubColors?.primary) {
        const rgb = safeParseHex(clubColors.primary);
        if (rgb) {
          const [r, g, b] = rgb;
          // Ensure readable brightness on dark and light surfaces
          const dr = Math.max(0, Math.round(r * 0.84));
          const dg = Math.max(0, Math.round(g * 0.84));
          const db = Math.max(0, Math.round(b * 0.84));
          palette = {
            primary: clubColors.primary,
            strong: `rgb(${dr}, ${dg}, ${db})`,
            soft: `rgba(${r}, ${g}, ${b}, 0.15)`,
            contrast: getContrastTextColor(clubColors.primary),
          };
        }
      }
      root.style.setProperty('--fm-accent', palette.primary);
      root.style.setProperty('--fm-accent-strong', palette.strong);
      root.style.setProperty('--fm-accent-soft', palette.soft);
      root.style.setProperty('--fm-accent-contrast', palette.contrast);
    }
  } catch {
    // Ignore in SSR/test
  }
  return effective;
}

export function updateUserPreferences(
  patch: Partial<UserPreferences>,
  clubColors?: { primary?: string; secondary?: string }
): UserPreferences {
  const prev = loadUserPreferences();
  const next: UserPreferences = {
    ...prev,
    ...patch,
    pushCategories: {
      ...prev.pushCategories,
      ...(patch.pushCategories ?? {}),
    },
  };
  cachedPrefs = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota failure
  }
  applyPreferencesToDocument(next, clubColors);
  listeners.forEach((cb) => cb(next));
  return next;
}

export function getAttrBadgeColorClass(value: number, mode: AttrColorMode = loadUserPreferences().attrColorMode): string {
  if (mode === 'colorblind') {
    if (value >= 16) return 'text-sky-400 bg-sky-500/15 border-sky-500/35';
    if (value >= 12) return 'text-amber-400 bg-amber-500/15 border-amber-500/35';
    if (value >= 8) return 'text-slate-300 bg-slate-500/10 border-slate-500/30';
    return 'text-orange-400 bg-orange-500/15 border-orange-500/30';
  }
  if (mode === 'fm_classic') {
    if (value >= 16) return 'text-emerald-400 bg-emerald-500/15 border-emerald-500/35';
    if (value >= 12) return 'text-cyan-400 bg-cyan-500/15 border-cyan-500/35';
    if (value >= 8) return 'text-amber-300 bg-amber-500/10 border-amber-500/25';
    return 'text-rose-400 bg-rose-500/12 border-rose-500/30';
  }
  if (value >= 16) return 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30';
  if (value >= 13) return 'text-sky-400 bg-sky-500/15 border-sky-500/30';
  if (value >= 9) return 'text-slate-200 bg-slate-500/10 border-slate-500/25';
  return 'text-slate-400 bg-slate-500/10 border-slate-600/25';
}
