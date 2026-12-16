import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { getDb } from "@/db";
import { sharedResults } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import {
  sanitizeDisplayName,
  shareCreateSchema,
} from "@/lib/security/antiCheat";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`share:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = shareCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid share payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.wpm > parsed.data.rawWpm + 5) {
    return NextResponse.json(
      { error: "Net WPM exceeds raw WPM" },
      { status: 400 }
    );
  }

  const user = await getCurrentUser();
  const displayName = parsed.data.displayName
    ? sanitizeDisplayName(parsed.data.displayName)
    : user?.displayName ?? "Anonymous";

  const id = nanoid(10);
  const db = getDb();

  db.insert(sharedResults)
    .values({
      id,
      displayName,
      mode: parsed.data.mode,
      subMode: parsed.data.subMode,
      language: parsed.data.language,
      wpm: parsed.data.wpm,
      rawWpm: parsed.data.rawWpm,
      accuracy: parsed.data.accuracy,
      consistency: parsed.data.consistency,
      arcadeScore: parsed.data.arcadeScore ?? null,
      arcadeWave: parsed.data.arcadeWave ?? null,
      seed: parsed.data.seed ?? null,
      createdAt: Date.now(),
    })
    .run();

  return NextResponse.json({ id, url: `/r/${id}` }, { status: 201 });
}
