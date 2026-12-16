import { NextResponse } from "next/server";
import { generateState } from "arctic";
import {
  getGitHubClient,
  OAUTH_STATE_COOKIE,
  oauthCookieOptions,
} from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  const github = getGitHubClient();
  if (!github) {
    return NextResponse.json(
      { error: "GitHub OAuth is not configured" },
      { status: 503 }
    );
  }

  const state = generateState();
  const url = github.createAuthorizationURL(state, ["read:user"]);

  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_STATE_COOKIE, state, oauthCookieOptions(600));
  return response;
}
