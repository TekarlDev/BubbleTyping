import { NextResponse } from "next/server";
import { queryLeaderboard } from "@/db/leaderboard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "time";
  const subMode = searchParams.get("subMode");
  const language = searchParams.get("language");
  const period = searchParams.get("period") || "all";

  const leaderboard = queryLeaderboard({
    mode,
    subMode,
    language,
    period,
  });

  return NextResponse.json(leaderboard);
}
