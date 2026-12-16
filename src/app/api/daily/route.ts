import { NextResponse } from "next/server";
import { queryLeaderboard } from "@/db/leaderboard";
import { getDailySeed } from "@/lib/typing/prng";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const date = getDailySeed(now);
  const startOfUtcDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );

  const leaderboard = queryLeaderboard({
    daily: true,
    startOfUtcDay,
  });

  return NextResponse.json({
    date,
    seed: date,
    leaderboard,
  });
}
