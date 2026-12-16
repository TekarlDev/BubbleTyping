import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb } from "@/db";
import { sessions, users } from "@/db/schema";
import type { AuthUser } from "@/types/api";
import { getAppUrl, isSecureCookie } from "./oauth";

export const SESSION_COOKIE = "bt_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SLIDING_REFRESH_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createSession(userId: string): {
  token: string;
  expiresAt: number;
} {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  db.insert(sessions)
    .values({
      id: nanoid(16),
      tokenHash,
      userId,
      expiresAt,
      createdAt: now,
    })
    .run();

  return { token, expiresAt };
}

export function sessionCookieOptions(expiresAt: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isSecureCookie(),
    expires: new Date(expiresAt),
  };
}

export function clearedSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isSecureCookie(),
    maxAge: 0,
  };
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = getDb();
  const tokenHash = hashSessionToken(token);

  const row = db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      userId: users.id,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      createdAt: users.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .get();

  if (!row) return null;

  const now = Date.now();
  if (row.expiresAt <= now) {
    db.delete(sessions).where(eq(sessions.id, row.sessionId)).run();
    return null;
  }

  if (row.expiresAt - now < SLIDING_REFRESH_THRESHOLD_MS) {
    db.update(sessions)
      .set({ expiresAt: now + SESSION_TTL_MS })
      .where(eq(sessions.id, row.sessionId))
      .run();
  }

  return {
    id: row.userId,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    createdAt: row.createdAt,
  };
}

export async function deleteSessionByCookie(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return;

  const db = getDb();
  const tokenHash = hashSessionToken(token);
  db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
}

export function isSameSiteMutation(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin) {
    const appOrigin = new URL(getAppUrl()).origin;
    const host = request.headers.get("host");
    if (origin === appOrigin) return true;
    if (host) {
      try {
        if (new URL(origin).host === host) return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  const referer = request.headers.get("referer");
  if (referer) {
    const host = request.headers.get("host");
    try {
      const refUrl = new URL(referer);
      if (refUrl.origin === new URL(getAppUrl()).origin) return true;
      if (host && refUrl.host === host) return true;
      return false;
    } catch {
      return false;
    }
  }

  return true;
}
