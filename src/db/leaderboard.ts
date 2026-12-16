import type Database from "better-sqlite3";
import { getSqlite } from "@/db";
import type { LeaderboardEntry } from "@/types/api";

export interface LeaderboardQueryOptions {
  mode?: string;
  subMode?: string | null;
  language?: string | null;
  period?: string | null;
  daily?: boolean;
  startOfUtcDay?: number;
  nowMs?: number;
  sqlite?: Database.Database;
}

type LeaderboardRow = Omit<LeaderboardEntry, "rank">;

function getStartOfUtcDay(nowMs: number): number {
  const now = new Date(nowMs);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

/**
 * Queries the leaderboard with per-user best-score deduplication via ROW_NUMBER().
 * Uses strictly parameterized SQLite queries and strips all PII / userId fields.
 */
export function queryLeaderboard(
  options: LeaderboardQueryOptions = {}
): LeaderboardEntry[] {
  const nowMs = options.nowMs ?? Date.now();
  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  let isArcade = false;

  if (options.daily) {
    whereClauses.push("s.is_daily = 1");
    const dayStart = options.startOfUtcDay ?? getStartOfUtcDay(nowMs);
    whereClauses.push("s.created_at >= ?");
    params.push(dayStart);
  } else {
    const mode = options.mode || "time";
    isArcade = mode === "arcade";
    whereClauses.push("s.mode = ?");
    params.push(mode);

    if (options.subMode && options.subMode !== "all") {
      whereClauses.push("s.sub_mode = ?");
      params.push(options.subMode);
    }

    if (options.language && options.language !== "all") {
      whereClauses.push("s.language = ?");
      params.push(options.language);
    }

    if (options.period === "daily") {
      whereClauses.push("s.created_at >= ?");
      params.push(options.startOfUtcDay ?? getStartOfUtcDay(nowMs));
    } else if (options.period === "weekly") {
      const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
      whereClauses.push("s.created_at >= ?");
      params.push(sevenDaysAgo);
    }
  }

  const innerOrderBy = isArcade
    ? "s.arcade_score DESC, s.arcade_wave DESC, s.created_at ASC"
    : "s.wpm DESC, s.accuracy DESC, s.created_at ASC";

  const outerOrderBy = isArcade
    ? "arcadeScore DESC, arcadeWave DESC, createdAt ASC"
    : "wpm DESC, accuracy DESC, createdAt ASC";

  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const sql = `
    WITH ranked AS (
      SELECT
        s.id AS id,
        u.display_name AS displayName,
        u.avatar_url AS avatarUrl,
        s.mode AS mode,
        s.sub_mode AS subMode,
        s.language AS language,
        s.wpm AS wpm,
        s.raw_wpm AS rawWpm,
        s.accuracy AS accuracy,
        s.consistency AS consistency,
        s.arcade_score AS arcadeScore,
        s.arcade_wave AS arcadeWave,
        s.created_at AS createdAt,
        ROW_NUMBER() OVER (
          PARTITION BY s.user_id
          ORDER BY ${innerOrderBy}
        ) AS rn
      FROM scores s
      INNER JOIN users u ON s.user_id = u.id
      ${whereSql}
    )
    SELECT
      id,
      displayName,
      avatarUrl,
      mode,
      subMode,
      language,
      wpm,
      rawWpm,
      accuracy,
      consistency,
      arcadeScore,
      arcadeWave,
      createdAt
    FROM ranked
    WHERE rn = 1
    ORDER BY ${outerOrderBy}
    LIMIT 50
  `;

  const sqlite = options.sqlite ?? getSqlite();
  const rows = sqlite.prepare(sql).all(...params) as LeaderboardRow[];

  return rows.map((row, idx) => ({
    id: row.id,
    rank: idx + 1,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    mode: row.mode,
    subMode: row.subMode,
    language: row.language,
    wpm: row.wpm,
    rawWpm: row.rawWpm,
    accuracy: row.accuracy,
    consistency: row.consistency,
    arcadeScore: row.arcadeScore,
    arcadeWave: row.arcadeWave,
    createdAt: row.createdAt,
  }));
}
