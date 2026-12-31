/**
 * Local offline Facepack engine.
 * - Zero copyrighted images bundled in the repository or app builds.
 * - Separate IndexedDB database (`fm_mobile_facepack_db`) so game saves (`fm_mobile_v5_db`) stay untouched.
 * - Pure TypeScript ZIP reader supporting STORED (method 0, fastest on iOS/mobile)
 *   and DEFLATE (method 8, via native DecompressionStream when supported).
 * - Matches players by normalized English/Latin name slug (or player ID), so existing saves work seamlessly.
 */
import { useEffect, useState } from 'react';
import { getUserPreferences, subscribeUserPreferences } from './userPreferences';

const DB_NAME = 'fm_mobile_facepack_db';
const DB_VERSION = 1;
const STORE_NAME = 'faces';
const ENABLED_KEY = 'fm27_facepack_enabled_v1';
const META_KEY = 'fm27_facepack_meta_v1';

export interface FacepackMeta {
  count: number;
  totalBytes: number;
  updatedAt: string;
}

export interface FacepackProgress {
  done: number;
  total: number;
  stage: 'reading' | 'saving';
}

const listeners = new Set<() => void>();
let version = 0;

// In-memory index of available keys + lazy ObjectURL cache
const availableKeys = new Set<string>();
const blobCache = new Map<string, string>(); // key -> objectUrl
let idbPromise: Promise<IDBDatabase> | null = null;
let initialized = false;
let initPromise: Promise<void> | null = null;

function notify(): void {
  version += 1;
  for (const fn of listeners) fn();
}

export function normalizeFaceKey(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isFacepackEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(ENABLED_KEY);
    return raw !== '0';
  } catch {
    return true;
  }
}

export function setFacepackEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0');
    }
  } catch {
    // ignore
  }
  notify();
}

export function getFacepackMeta(): FacepackMeta {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<FacepackMeta>;
        return {
          count: Number(parsed.count) || 0,
          totalBytes: Number(parsed.totalBytes) || 0,
          updatedAt: String(parsed.updatedAt || '')
        };
      }
    }
  } catch {
    // ignore
  }
  return { count: availableKeys.size, totalBytes: 0, updatedAt: '' };
}

function saveFacepackMeta(meta: FacepackMeta): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(META_KEY, JSON.stringify(meta));
    }
  } catch {
    // ignore
  }
}

function openDB(): Promise<IDBDatabase> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open facepack DB'));
  });
  return idbPromise;
}

/**
 * Loads all stored face keys + object URLs into memory once so PlayerAvatar renders synchronously with zero flicker.
 */
export async function ensureFacepackLoaded(): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        let totalBytes = 0;
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            if (availableKeys.size > 0) {
              const prev = getFacepackMeta();
              if (prev.count !== availableKeys.size || prev.totalBytes === 0) {
                saveFacepackMeta({
                  count: availableKeys.size,
                  totalBytes: totalBytes || prev.totalBytes,
                  updatedAt: prev.updatedAt || new Date().toISOString()
                });
              }
            }
            resolve();
            return;
          }
          const rec = cursor.value as { key: string; blob: Blob };
          if (rec?.key && rec?.blob) {
            availableKeys.add(rec.key);
            totalBytes += rec.blob.size;
            if (!blobCache.has(rec.key)) {
              blobCache.set(rec.key, URL.createObjectURL(rec.blob));
            }
          }
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      });
      initialized = true;
      if (availableKeys.size > 0) notify();
    } catch {
      initialized = true;
    } finally {
      initPromise = null;
    }
  })();
  return initPromise;
}

/**
 * Synchronous lookup for a player's cached portrait URL.
 * Returns null if disabled, fictional mode is active, or no portrait is cached.
 */
export function getFacepackUrl(playerKey?: string | null, playerId?: string | null): string | null {
  if (!isFacepackEnabled()) return null;
  if ((getUserPreferences().nameMode ?? 'real') === 'fictional') return null;

  if (!initialized && !initPromise) {
    void ensureFacepackLoaded();
    return null;
  }

  if (playerKey) {
    const k = normalizeFaceKey(playerKey);
    const hit = k ? blobCache.get(k) : undefined;
    if (hit) return hit;
  }
  if (playerId) {
    const hit = blobCache.get(playerId) ?? blobCache.get(normalizeFaceKey(playerId));
    if (hit) return hit;
  }
  return null;
}

export function subscribeFacepack(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * React hook returning a monotonic version whenever facepack state or nameMode changes.
 */
export function useFacepackVersion(): number {
  const [v, setV] = useState(version);
  useEffect(() => {
    void ensureFacepackLoaded();
    const bump = () => setV((x) => x + 1);
    const unsub1 = subscribeFacepack(bump);
    const unsub2 = subscribeUserPreferences(bump);
    return () => {
      unsub1();
      unsub2();
    };
  }, []);
  return v;
}

function guessMime(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function isImageFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    !lower.startsWith('__macosx/') &&
    (lower.endsWith('.webp') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png'))
  );
}

interface ZipEntry {
  name: string;
  method: number;
  compSize: number;
  uncompSize: number;
  localHeaderOffset: number;
}

function findEocdOffset(view: DataView): number {
  const minOffset = Math.max(0, view.byteLength - 65557);
  for (let i = view.byteLength - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) return i;
  }
  return -1;
}

function parseZipEntries(buffer: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buffer);
  const eocd = findEocdOffset(view);
  if (eocd < 0) {
    throw new Error('Invalid ZIP file (end-of-central-directory not found)');
  }
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntry[] = [];
  let pos = cdOffset;
  const end = Math.min(view.byteLength, cdOffset + cdSize);

  while (pos + 46 <= end && view.getUint32(pos, true) === 0x02014b50) {
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const uncompSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);
    const name = decoder.decode(new Uint8Array(buffer, pos + 46, nameLen));
    entries.push({ name, method, compSize, uncompSize, localHeaderOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function extractZipEntryBytes(buffer: ArrayBuffer, entry: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(buffer);
  const off = entry.localHeaderOffset;
  if (off + 30 > view.byteLength || view.getUint32(off, true) !== 0x04034b50) {
    throw new Error(`Corrupt ZIP entry: ${entry.name}`);
  }
  const nameLen = view.getUint16(off + 26, true);
  const extraLen = view.getUint16(off + 28, true);
  const dataStart = off + 30 + nameLen + extraLen;
  const raw = new Uint8Array(buffer, dataStart, entry.compSize);

  if (entry.method === 0) {
    return raw.slice();
  }
  if (entry.method === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This device does not support DEFLATE decompression; repack ZIP as STORED.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([raw]).stream().pipeThrough(ds);
    const out = await new Response(stream).arrayBuffer();
    return new Uint8Array(out);
  }
  throw new Error(`Unsupported ZIP compression method: ${entry.method}`);
}

export async function importFacepackZip(
  source: Blob | File,
  onProgress?: (p: FacepackProgress) => void
): Promise<{ ok: boolean; count: number; totalBytes: number; error?: string }> {
  try {
    onProgress?.({ done: 0, total: 1, stage: 'reading' });
    const buffer = await source.arrayBuffer();
    const entries = parseZipEntries(buffer).filter((e) => isImageFilename(e.name));
    if (entries.length === 0) {
      return { ok: false, count: 0, totalBytes: 0, error: 'NO_IMAGES' };
    }

    const db = await openDB();
    let totalBytes = 0;
    const BATCH = 60;

    for (let i = 0; i < entries.length; i += BATCH) {
      const slice = entries.slice(i, i + BATCH);
      const records: { key: string; blob: Blob }[] = [];
      for (const entry of slice) {
        const bytes = await extractZipEntryBytes(buffer, entry);
        const base = entry.name.split('/').pop() ?? entry.name;
        const stem = base.replace(/\.(webp|jpe?g|png)$/i, '');
        const key = normalizeFaceKey(stem);
        if (!key) continue;
        const blob = new Blob([bytes as unknown as BlobPart], { type: guessMime(base) });
        totalBytes += blob.size;
        records.push({ key, blob });
      }

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const rec of records) {
          store.put(rec);
          const oldUrl = blobCache.get(rec.key);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          availableKeys.add(rec.key);
          blobCache.set(rec.key, URL.createObjectURL(rec.blob));
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      onProgress?.({
        done: Math.min(entries.length, i + slice.length),
        total: entries.length,
        stage: 'saving'
      });
    }

    initialized = true;
    setFacepackEnabled(true);
    saveFacepackMeta({
      count: availableKeys.size,
      totalBytes,
      updatedAt: new Date().toISOString()
    });
    notify();
    return { ok: true, count: entries.length, totalBytes };
  } catch (err) {
    return {
      ok: false,
      count: 0,
      totalBytes: 0,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function importFacepackFromUrl(
  url: string,
  onProgress?: (p: FacepackProgress) => void
): Promise<{ ok: boolean; count: number; totalBytes: number; error?: string }> {
  try {
    onProgress?.({ done: 0, total: 1, stage: 'reading' });
    const res = await fetch(url.trim());
    if (!res.ok) {
      return { ok: false, count: 0, totalBytes: 0, error: `HTTP ${res.status}` };
    }
    const blob = await res.blob();
    return await importFacepackZip(blob, onProgress);
  } catch (err) {
    return {
      ok: false,
      count: 0,
      totalBytes: 0,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function clearFacepack(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  for (const url of blobCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobCache.clear();
  availableKeys.clear();
  saveFacepackMeta({ count: 0, totalBytes: 0, updatedAt: '' });
  notify();
}
