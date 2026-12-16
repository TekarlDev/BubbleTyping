import { NextResponse } from "next/server";
import { generateCodeVerifier, generateState } from "arctic";
import {
  getGoogleClient,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  oauthCookieOptions,
} from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  const google = getGoogleClient();
  if (!google) {
    return NextResponse.json(
      { error: "Google OAuth is not configured" },
      { status: 503 }
    );
  }

  const state = generateState();
  const codeVerifier = generateCodeVerifier();
  const url = google.createAuthorizationURL(state, codeVerifier, [
    "openid",
    "profile",
  ]);

  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_STATE_COOKIE, state, oauthCookieOptions(600));
  response.cookies.set(
    OAUTH_VERIFIER_COOKIE,
    codeVerifier,
    oauthCookieOptions(600)
  );
  return response;
}
