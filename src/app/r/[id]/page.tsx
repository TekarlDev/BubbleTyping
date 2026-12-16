import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowRight, Swords, Trophy } from "lucide-react";
import { getDb } from "@/db";
import { sharedResults } from "@/db/schema";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

function getSharedResult(id: string) {
  const db = getDb();
  return db
    .select()
    .from(sharedResults)
    .where(eq(sharedResults.id, id))
    .get();
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const result = getSharedResult(id);

  if (!result) {
    return {
      title: "Result Not Found — BubbleTyping 2.0",
    };
  }

  const isArcade = result.mode === "arcade";
  const headline = isArcade
    ? `${result.displayName} scored ${result.arcadeScore ?? 0} pts (Wave ${result.arcadeWave ?? 1})`
    : `${result.displayName} typed ${Math.round(result.wpm)} WPM (${result.accuracy}% acc)`;

  const title = `${headline} — BubbleTyping 2.0`;
  const description = `Mode: ${result.mode.toUpperCase()} (${result.subMode}) • Language: ${result.language.toUpperCase()} • Consistency: ${result.consistency}%`;
  const ogImage = `/api/og/${id}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function SharedResultPage({ params }: PageProps) {
  const { id } = await params;
  const result = getSharedResult(id);

  if (!result) {
    notFound();
  }

  const isArcade = result.mode === "arcade";
  const challengeHref = isArcade
    ? "/arcade"
    : `/?mode=${encodeURIComponent(result.mode)}&lang=${encodeURIComponent(
        result.language
      )}&challenge=${encodeURIComponent(result.seed || result.id)}`;

  return (
    <div className="mx-auto max-w-2xl py-8">
      <div
        className="rounded-3xl border p-6 sm:p-10 shadow-2xl backdrop-blur-xl space-y-6"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: "var(--border-card)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: "color-mix(in srgb, var(--accent) 16%, transparent)",
                color: "var(--accent)",
              }}
            >
              <Trophy className="h-3.5 w-3.5" />
              {result.mode} • {result.subMode} • {result.language.toUpperCase()}
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
              {result.displayName}
            </h1>
          </div>
          <div
            className="text-xs font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            {new Date(result.createdAt).toLocaleDateString("en-US", {
              year: "numeric",
              month: "short",
              day: "numeric",
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {isArcade ? (
            <>
              <div
                className="rounded-2xl border p-4 col-span-2"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-card)",
                }}
              >
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Arcade Score
                </div>
                <div
                  className="mt-1 text-3xl sm:text-4xl font-bold"
                  style={{ color: "var(--accent)" }}
                >
                  {(result.arcadeScore ?? 0).toLocaleString()}
                </div>
              </div>
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-card)",
                }}
              >
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Wave
                </div>
                <div className="mt-1 text-3xl font-bold">
                  {result.arcadeWave ?? 1}
                </div>
              </div>
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-card)",
                }}
              >
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Accuracy
                </div>
                <div
                  className="mt-1 text-3xl font-bold"
                  style={{ color: "var(--success)" }}
                >
                  {result.accuracy}%
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-card)",
                }}
              >
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  WPM
                </div>
                <div
                  className="mt-1 text-3xl sm:text-4xl font-bold"
                  style={{ color: "var(--accent)" }}
                >
                  {Math.round(result.wpm)}
                </div>
              </div>

              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-card)",
                }}
              >
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Raw WPM
                </div>
                <div className="mt-1 text-3xl sm:text-4xl font-bold">
                  {Math.round(result.rawWpm)}
                </div>
              </div>

              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-card)",
                }}
              >
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Accuracy
                </div>
                <div
                  className="mt-1 text-3xl sm:text-4xl font-bold"
                  style={{ color: "var(--success)" }}
                >
                  {result.accuracy}%
                </div>
              </div>

              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-card)",
                }}
              >
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Consistency
                </div>
                <div className="mt-1 text-3xl sm:text-4xl font-bold">
                  {result.consistency}%
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Link
            href={challengeHref}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-md transition-transform active:scale-95"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <Swords className="h-4 w-4" />
            <span>Challenge this score</span>
            <ArrowRight className="h-4 w-4" />
          </Link>

          <Link
            href="/leaderboard"
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-colors"
            style={{
              borderColor: "var(--border-card)",
              backgroundColor: "var(--bg-card)",
            }}
          >
            <Trophy className="h-4 w-4" />
            <span>View Leaderboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
