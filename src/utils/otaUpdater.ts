/**
 * Self-hosted offline OTA hot-update manager powered by @capgo/capacitor-updater (v7).
 * - Zero Capgo cloud dependency: checks a plain JSON manifest hosted on GitHub Pages
 *   (or any user-configured HTTPS mirror / Cloudflare R2 URL).
 * - Keeps the exact WebView origin (`https://localhost` / `capacitor://localhost`),
 *   so existing saves (`fm_mobile_v5_db`) and facepacks (`fm_mobile_facepack_db`) stay intact.
 * - Always calls `notifyAppReady()` on native boot so the plugin's rollback safety net
 *   only reverts genuinely broken bundles.
 */
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater, type BundleInfo } from '@capgo/capacitor-updater';

declare const __APP_VERSION__: string | undefined;

export const DEFAULT_OTA_MANIFEST_URL =
  'https://whalefallya-cloud.github.io/football-manager-mobile/ota-manifest.json';

const MANIFEST_URL_KEY = 'fm27_ota_manifest_url_v1';

export interface OtaManifest {
  version: string;
  url: string;
  sha256?: string;
  minNativeVersion?: string;
  notes?: string;
  notesEn?: string;
  builtAt?: string;
}

export interface OtaStatusInfo {
  isNative: boolean;
  appVersion: string;
  bundleVersion: string;
  nativeVersion: string;
  bundleId: string;
  isUsingBuiltin: boolean;
}

export function getAppVersion(): string {
  try {
    if (typeof __APP_VERSION__ === 'string' && __APP_VERSION__) {
      return __APP_VERSION__;
    }
  } catch {
    // non-Vite runtime (e.g. Vitest)
  }
  return '0.0.0';
}

export function getOtaManifestUrl(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(MANIFEST_URL_KEY)?.trim();
      if (saved) return saved;
    }
  } catch {
    // ignore
  }
  return DEFAULT_OTA_MANIFEST_URL;
}

export function setOtaManifestUrl(url: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const cleaned = url.trim();
      if (!cleaned || cleaned === DEFAULT_OTA_MANIFEST_URL) {
        localStorage.removeItem(MANIFEST_URL_KEY);
      } else {
        localStorage.setItem(MANIFEST_URL_KEY, cleaned);
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Compares two semver strings (ignoring leading `v`).
 * Returns >0 if `a > b`, 0 if equal, <0 if `a < b`.
 */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

export function parseOtaManifest(raw: unknown): OtaManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim().replace(/^v/i, '') : '';
  const url = typeof obj.url === 'string' ? obj.url.trim() : '';
  if (!version || !url || !/^https?:\/\//i.test(url)) return null;
  return {
    version,
    url,
    sha256: typeof obj.sha256 === 'string' && obj.sha256.trim() ? obj.sha256.trim() : undefined,
    minNativeVersion:
      typeof obj.minNativeVersion === 'string' && obj.minNativeVersion.trim()
        ? obj.minNativeVersion.trim()
        : undefined,
    notes: typeof obj.notes === 'string' ? obj.notes : undefined,
    notesEn: typeof obj.notesEn === 'string' ? obj.notesEn : undefined,
    builtAt: typeof obj.builtAt === 'string' ? obj.builtAt : undefined
  };
}

let readySent = false;

export async function notifyOtaAppReady(): Promise<void> {
  if (readySent) return;
  readySent = true;
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Never block startup on updater errors
  }
}

export async function getOtaStatus(): Promise<OtaStatusInfo> {
  const appVersion = getAppVersion();
  if (!Capacitor.isNativePlatform()) {
    return {
      isNative: false,
      appVersion,
      bundleVersion: appVersion,
      nativeVersion: 'web',
      bundleId: 'builtin',
      isUsingBuiltin: true
    };
  }
  try {
    const res = await CapacitorUpdater.current();
    const isBuiltin = res.bundle.id === 'builtin';
    return {
      isNative: true,
      appVersion,
      bundleVersion: isBuiltin ? appVersion : res.bundle.version || appVersion,
      nativeVersion: res.native || appVersion,
      bundleId: res.bundle.id,
      isUsingBuiltin: isBuiltin
    };
  } catch {
    return {
      isNative: true,
      appVersion,
      bundleVersion: appVersion,
      nativeVersion: appVersion,
      bundleId: 'builtin',
      isUsingBuiltin: true
    };
  }
}

export interface OtaCheckResult {
  ok: boolean;
  hasUpdate: boolean;
  requiresNativeUpgrade: boolean;
  currentVersion: string;
  manifest?: OtaManifest;
  error?: string;
}

export async function checkForOtaUpdate(customManifestUrl?: string): Promise<OtaCheckResult> {
  const status = await getOtaStatus();
  const url = (customManifestUrl ?? getOtaManifestUrl()).trim();
  const bust = `${url}${url.includes('?') ? '&' : '?'}_t=${Date.now()}`;
  try {
    const res = await fetch(bust, { cache: 'no-store' });
    if (!res.ok) {
      return {
        ok: false,
        hasUpdate: false,
        requiresNativeUpgrade: false,
        currentVersion: status.bundleVersion,
        error: `HTTP ${res.status}`
      };
    }
    const manifest = parseOtaManifest(await res.json());
    if (!manifest) {
      return {
        ok: false,
        hasUpdate: false,
        requiresNativeUpgrade: false,
        currentVersion: status.bundleVersion,
        error: 'INVALID_MANIFEST'
      };
    }
    const requiresNativeUpgrade =
      status.isNative &&
      Boolean(manifest.minNativeVersion) &&
      compareVersions(manifest.minNativeVersion!, status.nativeVersion) > 0;
    const hasUpdate = compareVersions(manifest.version, status.bundleVersion) > 0;
    return {
      ok: true,
      hasUpdate,
      requiresNativeUpgrade,
      currentVersion: status.bundleVersion,
      manifest
    };
  } catch (err) {
    return {
      ok: false,
      hasUpdate: false,
      requiresNativeUpgrade: false,
      currentVersion: status.bundleVersion,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function downloadAndApplyOtaUpdate(
  manifest: OtaManifest,
  opts: {
    applyNow?: boolean;
    onProgress?: (percent: number) => void;
  } = {}
): Promise<{ ok: boolean; bundle?: BundleInfo; error?: string }> {
  if (!Capacitor.isNativePlatform()) {
    return { ok: false, error: 'WEB_PLATFORM' };
  }
  let handle: { remove: () => Promise<void> } | null = null;
  try {
    handle = await CapacitorUpdater.addListener('download', (info) => {
      if (typeof info.percent === 'number') {
        opts.onProgress?.(Math.min(100, Math.max(0, Math.round(info.percent))));
      }
    });
    const bundle = await CapacitorUpdater.download({
      url: manifest.url,
      version: manifest.version,
      ...(manifest.sha256 ? { checksum: manifest.sha256 } : {})
    });
    opts.onProgress?.(100);
    if (opts.applyNow) {
      await CapacitorUpdater.set({ id: bundle.id });
    } else {
      await CapacitorUpdater.next({ id: bundle.id });
    }
    return { ok: true, bundle };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    if (handle) {
      await handle.remove().catch(() => {});
    }
  }
}

export async function resetOtaToBuiltin(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    await CapacitorUpdater.reset();
    return true;
  } catch {
    return false;
  }
}
