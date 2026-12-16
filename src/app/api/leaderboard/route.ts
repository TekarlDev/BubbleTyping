import { NextResponse } from "next/server";
import { and, desc, eq, gte, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { scores, users } from "@/db/schema";
import type { LeaderboardEntry } from "@/types/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "time";
  const subMode = searchParams.get("subMode");
  const language = searchParams.get("language");
  const period = searchParams.get("period") || "all";

  const conditions: SQL[] = [eq(scores.mode, mode)];

  if (subMode && subMode !== "all") {
    conditions.push(eq(scores.subMode, subMode));
  }
  if (language && language !== "all") {
    conditions.push(eq(scores.language, language));
  }

  const now = new Date();
  if (period === "daily") {
    const startOfUtcDay = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate()
    );
    conditions.push(gte(scores.createdAt, startOfUtcDay));
  } else if (period === "weekly") {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    conditions.push(gte(scores.createdAt, sevenDaysAgo));
  }

  const db = getDb();
  const rows = db
    .select({
      id: scores.id,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      mode: scores.mode,
      subMode: scores.subMode,
      language: scores.language,
      wpm: scores.wpm,
      rawWpm: scores.rawWpm,
      accuracy: scores.accuracy,
      consistency: scores.consistency,
      arcadeScore: scores.arcadeScore,
      arcadeWave: scores.arcadeWave,
      createdAt: scores.createdAt,
    })
    .from(scores)
    .innerJoin(users, eq(scores.userId, users.id))
    .where(and(...conditions))
    .orderBy(
      ...(mode === "arcade"
        ? [desc(scores.arcadeScore), desc(scores.arcadeWave)]
        : [desc(scores.wpm), desc(scores.accuracy)])
    )
    .limit(50)
    .all();

  const leaderboard: LeaderboardEntry[] = rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));

  return NextResponse.json(leaderboard);
}
