import { NextResponse } from "next/server";
import {
  clearedSessionCookieOptions,
  deleteSessionByCookie,
  isSameSiteMutation,
  SESSION_COOKIE,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameSiteMutation(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await deleteSessionByCookie();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", clearedSessionCookieOptions());
  return response;
}
