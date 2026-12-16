import { NextResponse } from "next/server";
import { getConfiguredProviders } from "@/lib/auth/oauth";
import { getCurrentUser } from "@/lib/auth/session";
import type { AuthMeResponse } from "@/types/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  const providers = getConfiguredProviders();
  const body: AuthMeResponse = { user, providers };
  return NextResponse.json(body);
}
