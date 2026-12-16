import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  clearedSessionCookieOptions,
  getCurrentUser,
  isSameSiteMutation,
  SESSION_COOKIE,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  if (!isSameSiteMutation(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  db.delete(users).where(eq(users.id, user.id)).run();

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", clearedSessionCookieOptions());
  return response;
}
