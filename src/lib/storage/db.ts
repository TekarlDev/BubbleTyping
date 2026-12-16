import type { ArcadeDifficulty, ArcadeSessionResult } from "@/types/arcade";
import type { ScoreSubmissionPayload } from "@/types/api";
import type {
  CodeLanguage,
  KeyPerformance,
  KeystrokeSample,
  LanguageCode,
  StoredKeyStat,
  TypingMode,
  TypingSessionResult,
  WpmTimelinePoint,
} from "@/types/typing";

const DB_NAME = "bubbletyping-db";
const DB_VERSION = 1;

const STORES = {
  sessions: "sessions",
  arcadeSessions: "arcadeSessions",
  keyStats: "keyStats",
  syncQueue: "syncQueue",
} as const;

export interface SyncQueueItem {
  id: string;
  payload: ScoreSubmissionPayload;
  createdAt: number;
}

// In-memory fallback for SSR or restricted environments (e.g., private browsing, QuotaExceededError)
const memoryFallback = {
  sessions: new Map<string, TypingSessionResult>(),
  arcadeSessions: new Map<string, ArcadeSessionResult>(),
  keyStats: new Map<string, StoredKeyStat>(),
  syncQueue: new Map<string, SyncQueueItem>(),
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDbAvailable(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
  } catch {
    return false;
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORES.sessions)) {
          const store = db.createObjectStore(STORES.sessions, { keyPath: "id" });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.arcadeSessions)) {
          const store = db.createObjectStore(STORES.arcadeSessions, { keyPath: "id" });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.keyStats)) {
          db.createObjectStore(STORES.keyStats, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(STORES.syncQueue)) {
          db.createObjectStore(STORES.syncQueue, { keyPath: "id" });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function runRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveTypingSession(session: TypingSessionResult): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    memoryFallback.sessions.set(session.id, session);
    return;
  }
  try {
    const tx = db.transaction(STORES.sessions, "readwrite");
    tx.objectStore(STORES.sessions).put(session);
    await waitForTransaction(tx);
  } catch {
    memoryFallback.sessions.set(session.id, session);
  }
}

export async function getTypingSessions(limit?: number): Promise<TypingSessionResult[]> {
  const db = await openDatabase();
  let items: TypingSessionResult[];
  if (!db) {
    items = Array.from(memoryFallback.sessions.values());
  } else {
    try {
      const tx = db.transaction(STORES.sessions, "readonly");
      items = await runRequest(tx.objectStore(STORES.sessions).getAll());
    } catch {
      items = Array.from(memoryFallback.sessions.values());
    }
  }
  items.sort((a, b) => b.createdAt - a.createdAt);
  return typeof limit === "number" ? items.slice(0, limit) : items;
}

export async function saveArcadeSession(session: ArcadeSessionResult): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    memoryFallback.arcadeSessions.set(session.id, session);
    return;
  }
  try {
    const tx = db.transaction(STORES.arcadeSessions, "readwrite");
    tx.objectStore(STORES.arcadeSessions).put(session);
    await waitForTransaction(tx);
  } catch {
    memoryFallback.arcadeSessions.set(session.id, session);
  }
}

export async function getArcadeSessions(limit?: number): Promise<ArcadeSessionResult[]> {
  const db = await openDatabase();
  let items: ArcadeSessionResult[];
  if (!db) {
    items = Array.from(memoryFallback.arcadeSessions.values());
  } else {
    try {
      const tx = db.transaction(STORES.arcadeSessions, "readonly");
      items = await runRequest(tx.objectStore(STORES.arcadeSessions).getAll());
    } catch {
      items = Array.from(memoryFallback.arcadeSessions.values());
    }
  }
  items.sort((a, b) => b.createdAt - a.createdAt);
  return typeof limit === "number" ? items.slice(0, limit) : items;
}

function mergeKeyStatsIntoMemory(
  entries: [string, KeyPerformance][],
  now: number
): void {
  for (const [rawKey, perf] of entries) {
    const key = rawKey.toLowerCase();
    const existing = memoryFallback.keyStats.get(key);
    memoryFallback.keyStats.set(key, {
      key,
      hits: (existing?.hits ?? 0) + perf.hits,
      misses: (existing?.misses ?? 0) + perf.misses,
      totalLatencyMs: (existing?.totalLatencyMs ?? 0) + perf.totalLatencyMs,
      updatedAt: now,
    });
  }
}

export async function mergeKeyStats(
  delta: Record<string, KeyPerformance>
): Promise<void> {
  const entries = Object.entries(delta);
  if (entries.length === 0) return;

  const now = Date.now();
  const db = await openDatabase();

  if (!db) {
    mergeKeyStatsIntoMemory(entries, now);
    return;
  }

  try {
    const tx = db.transaction(STORES.keyStats, "readwrite");
    const store = tx.objectStore(STORES.keyStats);

    for (const [rawKey, perf] of entries) {
      const key = rawKey.toLowerCase();
      const existing = await runRequest<StoredKeyStat | undefined>(store.get(key));
      const merged: StoredKeyStat = {
        key,
        hits: (existing?.hits ?? 0) + perf.hits,
        misses: (existing?.misses ?? 0) + perf.misses,
        totalLatencyMs: (existing?.totalLatencyMs ?? 0) + perf.totalLatencyMs,
        updatedAt: now,
      };
      store.put(merged);
    }

    await waitForTransaction(tx);
  } catch {
    mergeKeyStatsIntoMemory(entries, now);
  }
}

export async function getKeyStats(): Promise<StoredKeyStat[]> {
  const db = await openDatabase();
  if (!db) {
    return Array.from(memoryFallback.keyStats.values());
  }
  try {
    const tx = db.transaction(STORES.keyStats, "readonly");
    return await runRequest(tx.objectStore(STORES.keyStats).getAll());
  } catch {
    return Array.from(memoryFallback.keyStats.values());
  }
}

export async function enqueueSync(payload: ScoreSubmissionPayload): Promise<string> {
  const id =
    payload.clientId ||
    `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item: SyncQueueItem = {
    id,
    payload,
    createdAt: Date.now(),
  };

  const db = await openDatabase();
  if (!db) {
    memoryFallback.syncQueue.set(id, item);
    return id;
  }

  try {
    const tx = db.transaction(STORES.syncQueue, "readwrite");
    tx.objectStore(STORES.syncQueue).put(item);
    await waitForTransaction(tx);
  } catch {
    memoryFallback.syncQueue.set(id, item);
  }
  return id;
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const db = await openDatabase();
  let items: SyncQueueItem[];
  if (!db) {
    items = Array.from(memoryFallback.syncQueue.values());
  } else {
    try {
      const tx = db.transaction(STORES.syncQueue, "readonly");
      items = await runRequest(tx.objectStore(STORES.syncQueue).getAll());
    } catch {
      items = Array.from(memoryFallback.syncQueue.values());
    }
  }
  items.sort((a, b) => a.createdAt - b.createdAt);
  return items;
}

export async function clearSyncItem(id: string): Promise<void> {
  memoryFallback.syncQueue.delete(id);
  const db = await openDatabase();
  if (!db) return;

  try {
    const tx = db.transaction(STORES.syncQueue, "readwrite");
    tx.objectStore(STORES.syncQueue).delete(id);
    await waitForTransaction(tx);
  } catch {
    // Already cleared from memoryFallback
  }
}

export async function clearAllLocalData(): Promise<void> {
  memoryFallback.sessions.clear();
  memoryFallback.arcadeSessions.clear();
  memoryFallback.keyStats.clear();
  memoryFallback.syncQueue.clear();

  const db = await openDatabase();
  if (!db) return;

  try {
    const storeNames = [
      STORES.sessions,
      STORES.arcadeSessions,
      STORES.keyStats,
      STORES.syncQueue,
    ];
    const tx = db.transaction(storeNames, "readwrite");
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }
    await waitForTransaction(tx);
  } catch {
    // Ignore errors during clear
  }
}

export interface LocalBackupPayload {
  version: 1;
  exportedAt: number;
  sessions: TypingSessionResult[];
  arcadeSessions: ArcadeSessionResult[];
  keyStats: StoredKeyStat[];
}

export interface ImportLocalDataResult {
  sessionsImported: number;
  arcadeImported: number;
  keyStatsImported: number;
}

const MAX_IMPORT_SESSIONS = 5000;
const MAX_IMPORT_ARCADE = 5000;
const MAX_IMPORT_KEYSTATS = 500;
const MAX_TIMESTAMP_MS = 8_640_000_000_000_000;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const VALID_TYPING_MODES = new Set<TypingMode>([
  "time",
  "words",
  "quotes",
  "zen",
  "custom",
  "code",
  "weak-keys",
  "daily",
]);

const VALID_LANG_CODES = new Set<LanguageCode>(["de", "en", "fr"]);
const VALID_CODE_LANGS = new Set<CodeLanguage>([
  "javascript",
  "python",
  "html-css",
  "bash",
]);
const VALID_ARCADE_DIFF = new Set<ArcadeDifficulty>(["easy", "normal", "hard"]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isValidTimestamp(value: unknown): value is number {
  return isFiniteNonNeg(value) && value <= MAX_TIMESTAMP_MS;
}

function isNonEmptyString(value: unknown, maxLen = 128): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLen;
}

function sanitizeKeyStatsRecord(
  raw: unknown
): Record<string, KeyPerformance> {
  const out: Record<string, KeyPerformance> = {};
  if (!isPlainRecord(raw)) return out;
  const entries = Object.entries(raw).slice(0, MAX_IMPORT_KEYSTATS);
  for (const [k, v] of entries) {
    if (FORBIDDEN_KEYS.has(k) || !isNonEmptyString(k, 16) || !isPlainRecord(v)) {
      continue;
    }
    if (
      isFiniteNonNeg(v.hits) &&
      isFiniteNonNeg(v.misses) &&
      isFiniteNonNeg(v.totalLatencyMs)
    ) {
      out[k] = {
        hits: Math.round(v.hits),
        misses: Math.round(v.misses),
        totalLatencyMs: v.totalLatencyMs,
      };
    }
  }
  return out;
}

function sanitizeTimeline(raw: unknown): WpmTimelinePoint[] {
  if (!Array.isArray(raw)) return [];
  const out: WpmTimelinePoint[] = [];
  for (const item of raw.slice(0, 3600)) {
    if (!isPlainRecord(item)) continue;
    if (
      isFiniteNonNeg(item.second) &&
      isFiniteNonNeg(item.wpm) &&
      isFiniteNonNeg(item.rawWpm) &&
      isFiniteNonNeg(item.errors)
    ) {
      out.push({
        second: item.second,
        wpm: item.wpm,
        rawWpm: item.rawWpm,
        errors: item.errors,
      });
    }
  }
  return out;
}

function sanitizeTelemetry(raw: unknown): KeystrokeSample[] {
  if (!Array.isArray(raw)) return [];
  const out: KeystrokeSample[] = [];
  for (const item of raw.slice(0, 50000)) {
    if (!isPlainRecord(item)) continue;
    if (isFiniteNonNeg(item.t) && typeof item.ok === "boolean") {
      out.push({ t: item.t, ok: item.ok });
    }
  }
  return out;
}

function validateTypingSession(raw: unknown): TypingSessionResult | null {
  if (!isPlainRecord(raw)) return null;
  if (!isNonEmptyString(raw.id)) return null;
  if (typeof raw.mode !== "string" || !VALID_TYPING_MODES.has(raw.mode as TypingMode)) {
    return null;
  }
  if (typeof raw.subMode !== "string" || raw.subMode.length > 64) return null;
  if (
    typeof raw.language !== "string" ||
    (!VALID_LANG_CODES.has(raw.language as LanguageCode) &&
      !VALID_CODE_LANGS.has(raw.language as CodeLanguage))
  ) {
    return null;
  }
  if (
    !isFiniteNonNeg(raw.wpm) ||
    !isFiniteNonNeg(raw.rawWpm) ||
    !isFiniteNonNeg(raw.accuracy) ||
    raw.accuracy > 100 ||
    !isFiniteNonNeg(raw.consistency) ||
    raw.consistency > 100 ||
    !isFiniteNonNeg(raw.correctChars) ||
    !isFiniteNonNeg(raw.incorrectChars) ||
    !isFiniteNonNeg(raw.extraChars) ||
    !isFiniteNonNeg(raw.missedChars) ||
    !isFiniteNonNeg(raw.durationMs) ||
    !isValidTimestamp(raw.createdAt)
  ) {
    return null;
  }

  const clean: TypingSessionResult = {
    id: raw.id,
    mode: raw.mode as TypingMode,
    subMode: raw.subMode,
    language: raw.language as LanguageCode | CodeLanguage,
    wpm: raw.wpm,
    rawWpm: raw.rawWpm,
    accuracy: raw.accuracy,
    consistency: raw.consistency,
    correctChars: Math.round(raw.correctChars),
    incorrectChars: Math.round(raw.incorrectChars),
    extraChars: Math.round(raw.extraChars),
    missedChars: Math.round(raw.missedChars),
    durationMs: raw.durationMs,
    timeline: sanitizeTimeline(raw.timeline),
    keyStats: sanitizeKeyStatsRecord(raw.keyStats),
    telemetry: sanitizeTelemetry(raw.telemetry),
    createdAt: raw.createdAt,
  };

  if (typeof raw.seed === "string" && raw.seed.length <= 128) {
    clean.seed = raw.seed;
  }
  if (typeof raw.isDaily === "boolean") {
    clean.isDaily = raw.isDaily;
  }
  if (typeof raw.failedSuddenDeath === "boolean") {
    clean.failedSuddenDeath = raw.failedSuddenDeath;
  }

  return clean;
}

function validateArcadeSession(raw: unknown): ArcadeSessionResult | null {
  if (!isPlainRecord(raw)) return null;
  if (!isNonEmptyString(raw.id)) return null;
  if (
    typeof raw.difficulty !== "string" ||
    !VALID_ARCADE_DIFF.has(raw.difficulty as ArcadeDifficulty)
  ) {
    return null;
  }
  if (
    typeof raw.language !== "string" ||
    !VALID_LANG_CODES.has(raw.language as LanguageCode)
  ) {
    return null;
  }
  if (
    !isFiniteNonNeg(raw.score) ||
    !isFiniteNonNeg(raw.wave) ||
    !isFiniteNonNeg(raw.maxCombo) ||
    !isFiniteNonNeg(raw.wordsPopped) ||
    !isFiniteNonNeg(raw.accuracy) ||
    raw.accuracy > 100 ||
    !isFiniteNonNeg(raw.durationMs) ||
    !isValidTimestamp(raw.createdAt)
  ) {
    return null;
  }

  return {
    id: raw.id,
    difficulty: raw.difficulty as ArcadeDifficulty,
    language: raw.language as LanguageCode,
    score: Math.round(raw.score),
    wave: Math.round(raw.wave),
    maxCombo: Math.round(raw.maxCombo),
    wordsPopped: Math.round(raw.wordsPopped),
    accuracy: raw.accuracy,
    durationMs: raw.durationMs,
    createdAt: raw.createdAt,
  };
}

function validateStoredKeyStat(raw: unknown): StoredKeyStat | null {
  if (!isPlainRecord(raw)) return null;
  if (!isNonEmptyString(raw.key, 16) || FORBIDDEN_KEYS.has(raw.key.toLowerCase())) {
    return null;
  }
  if (
    !isFiniteNonNeg(raw.hits) ||
    !isFiniteNonNeg(raw.misses) ||
    !isFiniteNonNeg(raw.totalLatencyMs) ||
    !isValidTimestamp(raw.updatedAt)
  ) {
    return null;
  }
  return {
    key: raw.key.toLowerCase(),
    hits: Math.round(raw.hits),
    misses: Math.round(raw.misses),
    totalLatencyMs: raw.totalLatencyMs,
    updatedAt: raw.updatedAt,
  };
}

export async function exportAllLocalData(): Promise<LocalBackupPayload> {
  const [sessions, arcadeSessions, keyStats] = await Promise.all([
    getTypingSessions(),
    getArcadeSessions(),
    getKeyStats(),
  ]);
  return {
    version: 1,
    exportedAt: Date.now(),
    sessions,
    arcadeSessions,
    keyStats,
  };
}

export async function importLocalData(
  rawJson: unknown
): Promise<ImportLocalDataResult> {
  if (!isPlainRecord(rawJson)) {
    throw new Error("Invalid backup payload");
  }
  if (rawJson.version !== 1) {
    throw new Error("Unsupported backup version");
  }
  if (
    !Array.isArray(rawJson.sessions) ||
    !Array.isArray(rawJson.arcadeSessions) ||
    !Array.isArray(rawJson.keyStats)
  ) {
    throw new Error("Invalid backup structure");
  }
  if (
    rawJson.sessions.length > MAX_IMPORT_SESSIONS ||
    rawJson.arcadeSessions.length > MAX_IMPORT_ARCADE ||
    rawJson.keyStats.length > MAX_IMPORT_KEYSTATS
  ) {
    throw new Error("Backup exceeds maximum allowed entries");
  }

  const sessions: TypingSessionResult[] = [];
  for (const item of rawJson.sessions) {
    const valid = validateTypingSession(item);
    if (!valid) throw new Error("Invalid typing session entry");
    sessions.push(valid);
  }

  const arcadeSessions: ArcadeSessionResult[] = [];
  for (const item of rawJson.arcadeSessions) {
    const valid = validateArcadeSession(item);
    if (!valid) throw new Error("Invalid arcade session entry");
    arcadeSessions.push(valid);
  }

  const keyStats: StoredKeyStat[] = [];
  for (const item of rawJson.keyStats) {
    const valid = validateStoredKeyStat(item);
    if (!valid) throw new Error("Invalid key stat entry");
    keyStats.push(valid);
  }

  for (const s of sessions) {
    memoryFallback.sessions.set(s.id, s);
  }
  for (const a of arcadeSessions) {
    memoryFallback.arcadeSessions.set(a.id, a);
  }
  for (const k of keyStats) {
    const existing = memoryFallback.keyStats.get(k.key);
    if (!existing || k.updatedAt >= existing.updatedAt) {
      memoryFallback.keyStats.set(k.key, k);
    }
  }

  const db = await openDatabase();
  if (db) {
    const tx = db.transaction(
      [STORES.sessions, STORES.arcadeSessions, STORES.keyStats],
      "readwrite"
    );
    const sessionStore = tx.objectStore(STORES.sessions);
    const arcadeStore = tx.objectStore(STORES.arcadeSessions);
    const keyStatStore = tx.objectStore(STORES.keyStats);

    for (const s of sessions) {
      sessionStore.put(s);
    }
    for (const a of arcadeSessions) {
      arcadeStore.put(a);
    }
    for (const k of keyStats) {
      const existing = await runRequest<StoredKeyStat | undefined>(
        keyStatStore.get(k.key)
      );
      if (!existing || k.updatedAt >= existing.updatedAt) {
        keyStatStore.put(k);
      }
    }

    await waitForTransaction(tx);
  }

  return {
    sessionsImported: sessions.length,
    arcadeImported: arcadeSessions.length,
    keyStatsImported: keyStats.length,
  };
}
