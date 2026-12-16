import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { queryLeaderboard } from "@/db/leaderboard";

function createInMemoryDb(): Database.Database {
  const sqlite = new Database(":memory:");
  sqlite.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      avatar_url TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE scores (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      sub_mode TEXT NOT NULL,
      language TEXT NOT NULL,
      wpm REAL NOT NULL,
      raw_wpm REAL NOT NULL,
      accuracy REAL NOT NULL,
      consistency REAL NOT NULL,
      arcade_score INTEGER,
      arcade_wave INTEGER,
      duration_ms INTEGER NOT NULL,
      seed TEXT,
      is_daily INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
  `);
  return sqlite;
}

describe("queryLeaderboard per-user best-score deduplication", () => {
  let sqlite: Database.Database;

  beforeEach(() => {
    sqlite = createInMemoryDb();
    const insertUser = sqlite.prepare(
      "INSERT INTO users (id, display_name, avatar_url, created_at) VALUES (?, ?, ?, ?)"
    );
    insertUser.run("user-1", "Alice", "https://example.com/alice.png", 1000);
    insertUser.run("user-2", "Bob", null, 1000);
    insertUser.run("user-3", "Charlie", null, 1000);
  });

  afterEach(() => {
    sqlite.close();
  });

  function insertScore(overrides: {
    id: string;
    userId: string;
    mode?: string;
    subMode?: string;
    language?: string;
    wpm?: number;
    rawWpm?: number;
    accuracy?: number;
    consistency?: number;
    arcadeScore?: number | null;
    arcadeWave?: number | null;
    isDaily?: number;
    createdAt?: number;
  }) {
    sqlite
      .prepare(
        `INSERT INTO scores (
          id, client_id, user_id, mode, sub_mode, language,
          wpm, raw_wpm, accuracy, consistency,
          arcade_score, arcade_wave, duration_ms, seed, is_daily, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        overrides.id,
        null,
        overrides.userId,
        overrides.mode ?? "time",
        overrides.subMode ?? "30",
        overrides.language ?? "en",
        overrides.wpm ?? 80,
        overrides.rawWpm ?? 84,
        overrides.accuracy ?? 96,
        overrides.consistency ?? 90,
        overrides.arcadeScore ?? null,
        overrides.arcadeWave ?? null,
        30000,
        null,
        overrides.isDaily ?? 0,
        overrides.createdAt ?? 10000
      );
  }

  it("returns only 1 entry per user with their best WPM in typing mode", () => {
    insertScore({ id: "s1", userId: "user-1", wpm: 60, createdAt: 1000 });
    insertScore({ id: "s2", userId: "user-1", wpm: 95, createdAt: 2000 });
    insertScore({ id: "s3", userId: "user-1", wpm: 80, createdAt: 3000 });
    insertScore({ id: "s4", userId: "user-2", wpm: 85, createdAt: 1500 });

    const results = queryLeaderboard({
      mode: "time",
      subMode: "30",
      language: "en",
      period: "all",
      sqlite,
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      id: "s2",
      rank: 1,
      displayName: "Alice",
      wpm: 95,
    });
    expect(results[1]).toMatchObject({
      id: "s4",
      rank: 2,
      displayName: "Bob",
      wpm: 85,
    });
  });

  it("breaks WPM ties by accuracy DESC, then createdAt ASC", () => {
    insertScore({
      id: "a1",
      userId: "user-1",
      wpm: 90,
      accuracy: 94,
      createdAt: 1000,
    });
    insertScore({
      id: "a2",
      userId: "user-1",
      wpm: 90,
      accuracy: 98,
      createdAt: 2000,
    });
    insertScore({
      id: "b1",
      userId: "user-2",
      wpm: 90,
      accuracy: 98,
      createdAt: 1500,
    });

    const results = queryLeaderboard({ mode: "time", sqlite });
    expect(results).toHaveLength(2);
    expect(results[0].id).toBe("b1");
    expect(results[0].rank).toBe(1);
    expect(results[1].id).toBe("a2");
    expect(results[1].rank).toBe(2);
  });

  it("returns only 1 entry per user with their best arcade_score in arcade mode", () => {
    insertScore({
      id: "arc-1",
      userId: "user-1",
      mode: "arcade",
      subMode: "normal",
      arcadeScore: 400,
      arcadeWave: 3,
      wpm: 50,
      createdAt: 1000,
    });
    insertScore({
      id: "arc-2",
      userId: "user-1",
      mode: "arcade",
      subMode: "normal",
      arcadeScore: 1200,
      arcadeWave: 8,
      wpm: 72,
      createdAt: 2000,
    });
    insertScore({
      id: "arc-3",
      userId: "user-2",
      mode: "arcade",
      subMode: "normal",
      arcadeScore: 900,
      arcadeWave: 6,
      wpm: 68,
      createdAt: 1500,
    });

    const results = queryLeaderboard({
      mode: "arcade",
      subMode: "normal",
      sqlite,
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      id: "arc-2",
      rank: 1,
      displayName: "Alice",
      arcadeScore: 1200,
      arcadeWave: 8,
    });
    expect(results[1]).toMatchObject({
      id: "arc-3",
      rank: 2,
      displayName: "Bob",
      arcadeScore: 900,
      arcadeWave: 6,
    });
  });

  it("deduplicates daily leaderboard entries per user and filters to today", () => {
    const startOfUtcDay = Date.UTC(2026, 11, 16, 0, 0, 0);

    // Yesterday's daily score (excluded)
    insertScore({
      id: "d-old",
      userId: "user-1",
      isDaily: 1,
      wpm: 130,
      createdAt: startOfUtcDay - 1000,
    });
    // Today's non-daily score (excluded)
    insertScore({
      id: "non-daily",
      userId: "user-1",
      isDaily: 0,
      wpm: 150,
      createdAt: startOfUtcDay + 500,
    });
    // Today's daily scores for user-1 (70 then 105 -> keep 105)
    insertScore({
      id: "d-1",
      userId: "user-1",
      isDaily: 1,
      wpm: 70,
      createdAt: startOfUtcDay + 1000,
    });
    insertScore({
      id: "d-2",
      userId: "user-1",
      isDaily: 1,
      wpm: 105,
      createdAt: startOfUtcDay + 2000,
    });
    // Today's daily score for user-2
    insertScore({
      id: "d-3",
      userId: "user-2",
      isDaily: 1,
      wpm: 92,
      createdAt: startOfUtcDay + 1500,
    });

    const results = queryLeaderboard({
      daily: true,
      startOfUtcDay,
      sqlite,
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      id: "d-2",
      rank: 1,
      displayName: "Alice",
      wpm: 105,
    });
    expect(results[1]).toMatchObject({
      id: "d-3",
      rank: 2,
      displayName: "Bob",
      wpm: 92,
    });
  });

  it("never exposes userId or unexpected PII fields in returned entries", () => {
    insertScore({ id: "s1", userId: "user-1", wpm: 88 });

    const results = queryLeaderboard({ mode: "time", sqlite });
    expect(results).toHaveLength(1);

    const entry = results[0] as unknown as Record<string, unknown>;
    expect(Object.keys(entry).sort()).toEqual([
      "accuracy",
      "arcadeScore",
      "arcadeWave",
      "avatarUrl",
      "consistency",
      "createdAt",
      "displayName",
      "id",
      "language",
      "mode",
      "rank",
      "rawWpm",
      "subMode",
      "wpm",
    ]);
    expect("userId" in entry).toBe(false);
    expect("user_id" in entry).toBe(false);
    expect("rn" in entry).toBe(false);
  });

  it("safely parameterizes filter inputs against SQL injection", () => {
    insertScore({ id: "s1", userId: "user-1", mode: "time", wpm: 90 });

    const results = queryLeaderboard({
      mode: "time' OR '1'='1",
      subMode: "30; DROP TABLE scores; --",
      language: "en' UNION SELECT * FROM users --",
      sqlite,
    });

    expect(results).toEqual([]);
    const countRow = sqlite
      .prepare("SELECT COUNT(*) AS cnt FROM scores")
      .get() as { cnt: number };
    expect(countRow.cnt).toBe(1);
  });
});
