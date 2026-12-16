import { NextResponse } from "next/server";
import { getSqlite } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sqlite = getSqlite();
    sqlite.prepare("SELECT 1").get();
    return NextResponse.json({ ok: true, db: "ok" });
  } catch {
    return NextResponse.json(
      { ok: false, db: "error" },
      { status: 500 }
    );
  }
}
