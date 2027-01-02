import type { GameState } from '../types/game';
import { displayClubName, t } from '../i18n';
import { createStaffMember } from './staffEngine';
import { lookupRealCareerHistory } from '../data/realCareerHistory';
import { normalizePlayerSquadStatus } from './squadStatusEngine';
import { dedupeBoardMeetingNews } from './boardAndCupDrawEngine';
import { repairFixtureSpacing } from './scheduler';
import { seedRng, getRngSnapshot } from './rng';
import {
  createEmptyPeriodStats,
  defaultPersonalityFromSeed,
  hashString,
  hydratePlayerAttributes,
  scaleDownAttributesV21
} from './utils';

const DB_NAME = 'fm_mobile_v5_db';
const STORE_NAME = 'saves';
const META_INDEX_KEY = 'fm_mobile_v5_meta';
const ACTIVE_SLOT_KEY = 'fm_mobile_v5_active_slot';
export const MAX_SAVE_SLOTS = 20;

export const ALL_SAVE_SLOT_IDS: string[] = Array.from(
  { length: MAX_SAVE_SLOTS },
  (_, i) => `slot${i + 1}`
);

export interface SaveSlotSummary {
  slotId: string;
  clubName: string;
  managerName: string;
  season: number;
  currentDate: string;
  savedAt: number; // ms epoch timestamp (displayed down to exact second!)
}

export function formatSaveTimestamp(ms?: number): string {
  if (!ms) return t('未知时间', 'Unknown');
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
}

function readMetaMap(): Record<string, SaveSlotSummary> {
  try {
    const raw = localStorage.getItem(META_INDEX_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SaveSlotSummary>) : {};
  } catch {
    return {};
  }
}

function writeMetaMap(map: Record<string, SaveSlotSummary>): void {
  localStorage.setItem(META_INDEX_KEY, JSON.stringify(map));
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function hydrateSavedState(raw: GameState | null): GameState | null {
  if (!raw || !raw.clubs || !raw.manager) return null;
  if (raw.version !== 4 && raw.version !== 5 && raw.version !== 6 && raw.version !== 7 && raw.version !== 8) return null;
  const s: GameState = {
    ...raw,
    version: 8,
    lastFailedTransferDates: raw.lastFailedTransferDates ?? {},
    lastFailedJobDates: raw.lastFailedJobDates ?? {},
    followedClubIds: raw.followedClubIds ?? [],
    followedPlayerIds: raw.followedPlayerIds ?? [],
    shortlistedPlayerIds: raw.shortlistedPlayerIds ?? [],
    agentPitches: raw.agentPitches ?? [],
    scoutReports: raw.scoutReports ?? [],
    scoutDiscoveryTasks: raw.scoutDiscoveryTasks ?? [],
    awardsHistory: raw.awardsHistory ?? [],
    pendingCeremonies: raw.pendingCeremonies ?? [],
    pendingPressConferences: raw.pendingPressConferences ?? [],
    pendingTransfers: raw.pendingTransfers ?? [],
    transferObligations: raw.transferObligations ?? [],
    globalTransfers: raw.globalTransfers ?? [],
    deadlineDay: raw.deadlineDay ?? null,
    loggedMilestones: raw.loggedMilestones ?? [],
    pendingLoanDecisions: raw.pendingLoanDecisions ?? [],
    domesticCupDraws: raw.domesticCupDraws ?? {},
    pendingBoardMeeting: raw.pendingBoardMeeting ?? null,
    completedBoardMeetings: raw.completedBoardMeetings ?? [],
    notifiedExpiringContractKeys: raw.notifiedExpiringContractKeys ?? {},
    takeoverEvents: raw.takeoverEvents ?? [],
    attrsCalibratedV21: raw.attrsCalibratedV21 ?? false,
    realCareerBackfilledV23: raw.realCareerBackfilledV23 ?? false,
    youthLeaguesTier2: raw.youthLeaguesTier2 ?? {},
    sandbox: raw.sandbox ?? {},
    // REQ-A3: pre-v3 saves get a deterministic seed from their identity,
    // so from the first load onward the stream is recorded and replayable.
    rng: raw.rng
  };
  if (!s.rng) {
    seedRng(hashString(`legacy:${s.userClubId}:${s.currentDate}:${s.season}`) || 1);
    s.rng = getRngSnapshot();
  }
  if (s.dailyTraining && s.dailyTraining.autoTraining === undefined) {
    s.dailyTraining.autoTraining = true;
  }
  if (s.manager.attributes.mediaHandling === undefined) {
    s.manager.attributes.mediaHandling = 11;
  }
  if (s.manager.attributes.financialAcumen === undefined) {
    s.manager.attributes.financialAcumen = 11;
  }
  for (const club of Object.values(s.clubs ?? {})) {
    club.tactics.width ??= 'balanced';
    club.tactics.slotDuties ??= [];
    club.tactics.oppositionMarks ??= [];
  }
  const shouldScaleV21 = !s.attrsCalibratedV21;
  for (const p of Object.values(s.players ?? {})) {
    p.attributes = hydratePlayerAttributes(p.attributes, p.position);
    if (shouldScaleV21) {
      p.attributes = scaleDownAttributesV21(p.attributes);
    }
    p.squadTier ??= p.isYouth ? (p.age >= 19 ? 'u21' : 'u18') : 'first';
    p.periodWeekStats ??= createEmptyPeriodStats();
    p.periodMonthStats ??= createEmptyPeriodStats();
    p.personality ??= defaultPersonalityFromSeed(hashString(p.id), p.age, p.ca);
    p.recentMatchMinutes ??= [];
    const club = p.clubId ? s.clubs[p.clubId] : null;
    if (p.registeredLeague === undefined && !p.isYouth) p.registeredLeague = true;
    if (p.registeredEurope === undefined && !p.isYouth) p.registeredEurope = true;
    if (p.homegrownCountry === undefined && club) {
      p.homegrownCountry = p.nationality === club.country || p.age <= 21;
    }
    if (p.clubTrained === undefined) {
      p.clubTrained = p.isYouth || p.squadTier !== 'first';
    }
  }
  // Squad status migration: old saves carry the 4-tier scale; normalize onto
  // the 7-tier FM scale using CA relative to each club's squad. Current
  // manual/contract statuses are preserved by normalizePlayerSquadStatus.
  {
    const byClub = new Map<string, typeof s.players[string][]>();
    for (const p of Object.values(s.players ?? {})) {
      const key = p.clubId ?? '__free__';
      byClub.set(key, [...(byClub.get(key) ?? []), p]);
    }
    for (const squad of byClub.values()) {
      for (const p of squad) normalizePlayerSquadStatus(p, squad);
    }
    for (const deal of s.pendingTransfers ?? []) {
      const target = s.players[deal.playerId];
      if (deal.contract && target) {
        const holder = { ...target, squadStatus: deal.contract.squadStatus };
        normalizePlayerSquadStatus(holder, byClub.get(target.clubId ?? '__free__'));
        deal.contract.squadStatus = holder.squadStatus;
      }
    }
  }
  if (!s.youthLeagues && s.youthLeague) {
    const c = s.clubs[s.userClubId];
    if (c) s.youthLeagues = { [c.country]: { ...s.youthLeague, country: c.country } };
  }
  // Ensure existing saves have Sporting Director (DoF) & Head Physio on user's club
  const uc = s.clubs[s.userClubId];
  if (uc) {
    const userStaff = Object.values(s.staff ?? {}).filter((st) => st.clubId === uc.id);
    const usedStaffNames = new Set<string>();
    for (const st of Object.values(s.staff ?? {})) {
      usedStaffNames.add(st.name);
      if (st.englishName) usedStaffNames.add(st.englishName);
    }
    if (!userStaff.some((st) => st.role === 'director_of_football')) {
      const dof = createStaffMember('director_of_football', uc.id, uc.reputation - 4, s.season, usedStaffNames, {
        nationality: uc.country
      });
      s.staff[dof.id] = dof;
    }
    if (!userStaff.some((st) => st.role === 'head_physio')) {
      const hp = createStaffMember('head_physio', uc.id, uc.reputation - 4, s.season, usedStaffNames, {
        nationality: uc.country
      });
      s.staff[hp.id] = hp;
    }
  }
  if (!s.realCareerBackfilledV23) {
    for (const p of Object.values(s.players ?? {})) {
      if (!p.englishName) continue;
      const real = lookupRealCareerHistory(
        p.englishName,
        p.position,
        p.ca,
        p.age,
        p.marketValue,
        s.season
      );
      if (!real) continue;
      const inGameSeasons = (p.careerHistory ?? []).filter((c) => c.season >= 2026);
      p.careerHistory = [...real.careerHistory, ...inGameSeasons];
      const inGameValues = (p.valueHistory ?? []).filter(
        (v) =>
          !v.label.startsWith('19/') &&
          !v.label.startsWith('20/') &&
          !v.label.startsWith('21/') &&
          !v.label.startsWith('22/') &&
          !v.label.startsWith('23/') &&
          !v.label.startsWith('24/') &&
          !v.label.startsWith('25/')
      );
      p.valueHistory = [
        ...real.valueHistory.slice(0, -1),
        ...(inGameValues.length > 0 ? inGameValues : real.valueHistory.slice(-1))
      ];
      p.careerTotals = {
        appearances: p.careerHistory.reduce((acc, c) => acc + c.appearances, 0),
        goals: p.careerHistory.reduce((acc, c) => acc + c.goals, 0),
        assists: p.careerHistory.reduce((acc, c) => acc + c.assists, 0),
        cleanSheets: p.careerTotals?.cleanSheets ?? 0,
        motmCount: p.careerTotals?.motmCount ?? 0,
        totwCount: p.careerTotals?.totwCount ?? 0,
        potmCount: p.careerTotals?.potmCount ?? 0,
        trophies: p.careerTotals?.trophies ?? 0
      };
    }
    s.realCareerBackfilledV23 = true;
  }
  // Saves made before the board-news dedupe carry both the meeting
  // invitation and its minutes; drop the superseded invitation on load.
  if (Array.isArray(s.news)) s.news = dedupeBoardMeetingNews(s.news);
  if (Array.isArray(s.fixtures)) {
    repairFixtureSpacing(s.fixtures, s.season, s.currentDate);
  }
  s.attrsCalibratedV21 = true;
  return s;
}

const saveWarningListeners = new Set<(msg: string) => void>();
export function onSaveStorageWarning(cb: (msg: string) => void): () => void {
  saveWarningListeners.add(cb);
  return () => saveWarningListeners.delete(cb);
}

let pendingSaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSaveArgs: { slotId: string; state: GameState } | null = null;

export function scheduleGameSave(slotId: string, state: GameState, delayMs = 1500): void {
  pendingSaveArgs = { slotId, state };
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
  }
  pendingSaveTimer = setTimeout(() => {
    const args = pendingSaveArgs;
    pendingSaveTimer = null;
    pendingSaveArgs = null;
    if (args) {
      void saveGameToSlot(args.slotId, args.state);
    }
  }, delayMs);
}

export async function flushPendingGameSave(): Promise<number | null> {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  if (!pendingSaveArgs) return null;
  const args = pendingSaveArgs;
  pendingSaveArgs = null;
  return saveGameToSlot(args.slotId, args.state);
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore unsupported environments
  }
  return false;
}

export async function rebuildSaveMetaIndex(): Promise<SaveSlotSummary[]> {
  try {
    const db = await openDB();
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result ?? []);
      req.onerror = () => reject(req.error);
    });
    const meta = readMetaMap();
    let changed = false;
    for (const k of keys) {
      const slotId = String(k);
      if (!ALL_SAVE_SLOT_IDS.includes(slotId) || meta[slotId]) continue;
      const state = await new Promise<GameState | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(slotId);
        req.onsuccess = () => resolve((req.result as GameState) ?? null);
        req.onerror = () => resolve(null);
      });
      if (state?.clubs && state?.manager) {
        meta[slotId] = {
          slotId,
          clubName: state.clubs[state.userClubId]?.name ?? t('未知俱乐部', 'Unknown Club'),
          managerName: state.manager.name,
          season: state.season,
          currentDate: state.currentDate,
          savedAt: state.lastSavedAt ?? Date.now()
        };
        changed = true;
      }
    }
    if (changed) writeMetaMap(meta);
    return ALL_SAVE_SLOT_IDS.map((id) => meta[id])
      .filter((s): s is SaveSlotSummary => Boolean(s))
      .sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return listSaveSlots();
  }
}

export function exportSaveToJson(state: GameState): string {
  return JSON.stringify({
    format: 'fm27_save_backup_v1',
    exportedAt: Date.now(),
    state: { ...state, version: 8 }
  });
}

export async function importSaveFromJson(
  jsonText: string,
  targetSlotId?: string
): Promise<{ ok: boolean; slotId?: string; message: string; state?: GameState }> {
  try {
    const parsed = JSON.parse(jsonText) as { format?: string; state?: GameState } | GameState;
    const rawState =
      parsed && typeof parsed === 'object' && 'state' in parsed && parsed.state
        ? parsed.state
        : (parsed as GameState);
    const hydrated = hydrateSavedState(rawState);
    if (!hydrated) {
      return {
        ok: false,
        message: t(
          '备份文件格式无效或不是有效的 FM27 存档。',
          'Invalid backup file format or not a valid FM27 save.'
        )
      };
    }
    const slotId = targetSlotId && ALL_SAVE_SLOT_IDS.includes(targetSlotId) ? targetSlotId : getActiveSlotId();
    await saveGameToSlot(slotId, hydrated);
    const hydratedClub = hydrated.clubs[hydrated.userClubId];
    return {
      ok: true,
      slotId,
      state: hydrated,
      message: t(
        `已成功恢复存档至 ${slotId.replace('slot', '槽位 ')}（${hydratedClub?.name ?? ''} · ${hydrated.currentDate}）！`,
        `Save restored to ${slotId.replace('slot', 'Slot ')} (${displayClubName(hydratedClub, false)} · ${hydrated.currentDate})!`
      )
    };
  } catch {
    return {
      ok: false,
      message: t(
        '解析备份文件失败，请确认选择的是正确的 .json 存档文件。',
        'Failed to parse backup file. Please select a valid .json save file.'
      )
    };
  }
}

export async function saveGameToSlot(slotId: string, state: GameState): Promise<number> {
  void requestPersistentStorage();
  const savedAt = Date.now();
  const payload: GameState = {
    ...state,
    version: 8,
    lastSavedAt: savedAt
  };
  const club = state.clubs[state.userClubId];
  const meta = readMetaMap();
  meta[slotId] = {
    slotId,
    clubName: club?.name ?? t('未知俱乐部', 'Unknown Club'),
    managerName: state.manager.name,
    season: state.season,
    currentDate: state.currentDate,
    savedAt
  };
  writeMetaMap(meta);
  localStorage.setItem(ACTIVE_SLOT_KEY, slotId);

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, slotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(`fm_v5_fallback_${slotId}`, JSON.stringify(payload));
    } catch {
      saveWarningListeners.forEach((cb) =>
        cb(
          t(
            '浏览器存储空间不足，部分自动存档未能写入本地缓存，请清理多余存档槽位。',
            'Browser storage is full. Some auto-saves could not be written to local cache—please clear unused save slots.'
          )
        )
      );
    }
  }
  return savedAt;
}

export async function loadGameFromSlot(slotId: string): Promise<GameState | null> {
  void requestPersistentStorage();
  try {
    const db = await openDB();
    const res = await new Promise<GameState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(slotId);
      req.onsuccess = () => resolve((req.result as GameState) ?? null);
      req.onerror = () => reject(req.error);
    });
    const hydrated = hydrateSavedState(res);
    if (hydrated) return hydrated;
  } catch {
    // Try fallback
  }
  try {
    const raw =
      localStorage.getItem(`fm_v5_fallback_${slotId}`) ??
      localStorage.getItem(`fm_v4_fallback_${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    return hydrateSavedState(parsed);
  } catch {
    return null;
  }
}

export async function deleteSaveSlot(slotId: string): Promise<void> {
  const meta = readMetaMap();
  delete meta[slotId];
  writeMetaMap(meta);
  localStorage.removeItem(`fm_v5_fallback_${slotId}`);
  localStorage.removeItem(`fm_v4_fallback_${slotId}`);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  const meta = readMetaMap();
  return ALL_SAVE_SLOT_IDS.map((id) => meta[id])
    .filter((s): s is SaveSlotSummary => Boolean(s))
    .sort((a, b) => b.savedAt - a.savedAt);
}

export function getActiveSlotId(): string {
  return localStorage.getItem(ACTIVE_SLOT_KEY) || 'slot1';
}
