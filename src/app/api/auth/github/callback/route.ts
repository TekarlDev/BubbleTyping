import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getAppUrl,
  getGitHubClient,
  OAUTH_STATE_COOKIE,
  upsertOAuthUser,
} from "@/lib/auth/oauth";
import {
  createSession,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

interface GitHubUserResponse {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
}

export async function GET(request: Request) {
  const github = getGitHubClient();
  if (!github) {
    return NextResponse.json(
      { error: "GitHub OAuth is not configured" },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const cookieStore = await cookies();
  const storedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;

  if (!code || !state || !storedState || state !== storedState) {
    return NextResponse.redirect(`${getAppUrl()}/?authError=invalid_state`);
  }

  try {
    const tokens = await github.validateAuthorizationCode(code);
    const accessToken = tokens.accessToken();

    const ghRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "BubbleTyping-App",
      },
    });

    if (!ghRes.ok) {
      return NextResponse.redirect(`${getAppUrl()}/?authError=github_profile`);
    }

    const ghUser = (await ghRes.json()) as GitHubUserResponse;
    const userId = await upsertOAuthUser({
      provider: "github",
      providerAccountId: String(ghUser.id),
      displayName: ghUser.name || ghUser.login || "GitHub User",
      avatarUrl: ghUser.avatar_url ?? null,
    });

    const session = createSession(userId);
    const response = NextResponse.redirect(`${getAppUrl()}/`);
    response.cookies.set(
      SESSION_COOKIE,
      session.token,
      sessionCookieOptions(session.expiresAt)
    );
    response.cookies.delete(OAUTH_STATE_COOKIE);
    return response;
  } catch {
    return NextResponse.redirect(`${getAppUrl()}/?authError=oauth_failed`);
  }
}
