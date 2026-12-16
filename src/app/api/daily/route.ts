import { NextResponse } from "next/server";
import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { scores, users } from "@/db/schema";
import { getDailySeed } from "@/lib/typing/prng";
import type { LeaderboardEntry } from "@/types/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const date = getDailySeed(now);
  const startOfUtcDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );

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
    .where(and(eq(scores.isDaily, 1), gte(scores.createdAt, startOfUtcDay)))
    .orderBy(desc(scores.wpm), desc(scores.accuracy))
    .limit(50)
    .all();

  const leaderboard: LeaderboardEntry[] = rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));

  return NextResponse.json({
    date,
    seed: date,
    leaderboard,
  });
}
