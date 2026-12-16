import { and, eq } from "drizzle-orm";
import { GitHub, Google } from "arctic";
import { nanoid } from "nanoid";
import { getDb } from "@/db";
import { oauthAccounts, users } from "@/db/schema";
import { sanitizeDisplayName } from "@/lib/security/antiCheat";

export const OAUTH_STATE_COOKIE = "bt_oauth_state";
export const OAUTH_VERIFIER_COOKIE = "bt_oauth_verifier";

export function getAppUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function isSecureCookie(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    getAppUrl().startsWith("https://")
  );
}

export function getConfiguredProviders(): { github: boolean; google: boolean } {
  return {
    github: Boolean(
      process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
    ),
    google: Boolean(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ),
  };
}

export function getGitHubClient(): GitHub | null {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return new GitHub(
    clientId,
    clientSecret,
    `${getAppUrl()}/api/auth/github/callback`
  );
}

export function getGoogleClient(): Google | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return new Google(
    clientId,
    clientSecret,
    `${getAppUrl()}/api/auth/google/callback`
  );
}

export function oauthCookieOptions(maxAgeSeconds = 600) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
    secure: isSecureCookie(),
  };
}

export async function upsertOAuthUser(input: {
  provider: "github" | "google";
  providerAccountId: string;
  displayName: string;
  avatarUrl: string | null;
}): Promise<string> {
  const db = getDb();
  const safeName = sanitizeDisplayName(input.displayName);
  const safeAvatarUrl =
    input.avatarUrl && input.avatarUrl.startsWith("https://")
      ? input.avatarUrl
      : null;

  const existing = db
    .select()
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, input.provider),
        eq(oauthAccounts.providerAccountId, input.providerAccountId)
      )
    )
    .get();

  if (existing) {
    db.update(users)
      .set({
        displayName: safeName,
        avatarUrl: safeAvatarUrl,
      })
      .where(eq(users.id, existing.userId))
      .run();
    return existing.userId;
  }

  const userId = nanoid(16);
  const accountId = nanoid(16);
  const now = Date.now();

  db.insert(users)
    .values({
      id: userId,
      displayName: safeName,
      avatarUrl: safeAvatarUrl,
      createdAt: now,
    })
    .run();

  db.insert(oauthAccounts)
    .values({
      id: accountId,
      provider: input.provider,
      providerAccountId: input.providerAccountId,
      userId,
    })
    .run();

  return userId;
}
