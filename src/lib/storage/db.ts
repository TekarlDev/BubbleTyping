import type { ArcadeSessionResult } from "@/types/arcade";
import type { ScoreSubmissionPayload } from "@/types/api";
import type {
  KeyPerformance,
  StoredKeyStat,
  TypingSessionResult,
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
