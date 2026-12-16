import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { getDb } from "@/db";
import { scores } from "@/db/schema";
import { getCurrentUser, isSameSiteMutation } from "@/lib/auth/session";
import {
  batchScoresSchema,
  scoreSubmissionSchema,
  validateScorePlausibility,
} from "@/lib/security/antiCheat";
import { checkRateLimit } from "@/lib/security/rateLimit";
import type { ScoreSubmissionPayload } from "@/types/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameSiteMutation(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`scores:user:${user.id}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  let items: ScoreSubmissionPayload[];
  if (
    body &&
    typeof body === "object" &&
    "scores" in body &&
    Array.isArray((body as { scores?: unknown }).scores)
  ) {
    const parsedBatch = batchScoresSchema.safeParse(body);
    if (!parsedBatch.success) {
      return NextResponse.json(
        { error: "Invalid score batch", details: parsedBatch.error.flatten() },
        { status: 400 }
      );
    }
    items = parsedBatch.data.scores;
  } else {
    const parsedSingle = scoreSubmissionSchema.safeParse(body);
    if (!parsedSingle.success) {
      return NextResponse.json(
        { error: "Invalid score payload", details: parsedSingle.error.flatten() },
        { status: 400 }
      );
    }
    items = [parsedSingle.data];
  }

  const db = getDb();
  let syncedCount = 0;
  let rejectedCount = 0;

  for (const item of items) {
    const check = validateScorePlausibility(item);
    if (!check.ok) {
      rejectedCount += 1;
      continue;
    }

    const now = Date.now();
    db.insert(scores)
      .values({
        id: nanoid(16),
        clientId: item.clientId ?? null,
        userId: user.id,
        mode: item.mode,
        subMode: item.subMode,
        language: item.language,
        wpm: item.wpm,
        rawWpm: item.rawWpm,
        accuracy: item.accuracy,
        consistency: item.consistency,
        arcadeScore: item.arcadeScore ?? null,
        arcadeWave: item.arcadeWave ?? null,
        durationMs: Math.round(item.durationMs),
        seed: item.seed ?? null,
        isDaily: item.isDaily || item.mode === "daily" ? 1 : 0,
        createdAt: now,
      })
      .onConflictDoNothing()
      .run();

    syncedCount += 1;
  }

  return NextResponse.json({ syncedCount, rejectedCount });
}
