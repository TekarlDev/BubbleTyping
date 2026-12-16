import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { decodeIdToken } from "arctic";
import {
  getAppUrl,
  getGoogleClient,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  upsertOAuthUser,
} from "@/lib/auth/oauth";
import {
  createSession,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

interface GoogleClaims {
  sub?: string;
  name?: string;
  picture?: string;
}

export async function GET(request: Request) {
  const google = getGoogleClient();
  if (!google) {
    return NextResponse.json(
      { error: "Google OAuth is not configured" },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const cookieStore = await cookies();
  const storedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  const codeVerifier = cookieStore.get(OAUTH_VERIFIER_COOKIE)?.value;

  if (
    !code ||
    !state ||
    !storedState ||
    !codeVerifier ||
    state !== storedState
  ) {
    return NextResponse.redirect(`${getAppUrl()}/?authError=invalid_state`);
  }

  try {
    const tokens = await google.validateAuthorizationCode(code, codeVerifier);
    const claims = decodeIdToken(tokens.idToken()) as GoogleClaims;

    if (!claims.sub) {
      return NextResponse.redirect(`${getAppUrl()}/?authError=google_profile`);
    }

    const userId = await upsertOAuthUser({
      provider: "google",
      providerAccountId: claims.sub,
      displayName: claims.name || "Google User",
      avatarUrl: claims.picture ?? null,
    });

    const session = createSession(userId);
    const response = NextResponse.redirect(`${getAppUrl()}/`);
    response.cookies.set(
      SESSION_COOKIE,
      session.token,
      sessionCookieOptions(session.expiresAt)
    );
    response.cookies.delete(OAUTH_STATE_COOKIE);
    response.cookies.delete(OAUTH_VERIFIER_COOKIE);
    return response;
  } catch {
    return NextResponse.redirect(`${getAppUrl()}/?authError=oauth_failed`);
  }
}
