"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Gamepad2, Keyboard, RefreshCw, Trophy, User } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import type { LeaderboardEntry } from "@/types/api";

type BoardMode = "time" | "words" | "arcade" | "daily";
type PeriodFilter = "all" | "weekly" | "daily";
type LanguageFilter = "all" | "de" | "en" | "fr";

const SUBMODE_OPTIONS: Record<Exclude<BoardMode, "daily">, string[]> = {
  time: ["all", "15", "30", "60", "120"],
  words: ["all", "10", "25", "50", "100"],
  arcade: ["all", "easy", "normal", "hard"],
};

export default function LeaderboardPage() {
  const { t } = useI18n();
  const [mode, setMode] = useState<BoardMode>("time");
  const [subMode, setSubMode] = useState<string>("all");
  const [language, setLanguage] = useState<LanguageFilter>("all");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [dailyDate, setDailyDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const url =
      mode === "daily"
        ? "/api/daily"
        : (() => {
            const params = new URLSearchParams({ mode, period });
            if (subMode !== "all") params.set("subMode", subMode);
            if (language !== "all") params.set("language", language);
            return `/api/leaderboard?${params.toString()}`;
          })();

    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load leaderboard");
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (mode === "daily") {
          const daily = data as {
            date: string;
            leaderboard: LeaderboardEntry[];
          };
          setDailyDate(daily.date);
          setEntries(daily.leaderboard);
        } else {
          setDailyDate(null);
          setEntries(data as LeaderboardEntry[]);
        }
        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not load leaderboard.");
        setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, subMode, language, period, reloadKey]);

  const handleRefresh = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const handleModeChange = (nextMode: BoardMode) => {
    setLoading(true);
    setMode(nextMode);
    setSubMode("all");
  };

  const modeTabs: { id: BoardMode; label: string; icon: typeof Trophy }[] = [
    { id: "time", label: `Classic ${t("typing.time")}`, icon: Keyboard },
    { id: "words", label: `Classic ${t("typing.words")}`, icon: Keyboard },
    { id: "arcade", label: t("nav.arcade"), icon: Gamepad2 },
    { id: "daily", label: t("leaderboard.daily"), icon: Calendar },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Trophy className="h-7 w-7 text-[var(--accent)]" />
            <span>{t("leaderboard.title")}</span>
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            {t("leaderboard.subtitle")}
            {dailyDate ? ` (${dailyDate} UTC)` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-card-strong)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {modeTabs.map(({ id, label, icon: Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleModeChange(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {mode === "daily" && (
          <Link
            href="/?mode=daily"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
          >
            <Calendar className="h-4 w-4" />
            <span>{t("leaderboard.daily")}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {/* Secondary Filters */}
      {mode !== "daily" && (
        <div
          className="flex flex-wrap items-center gap-4 rounded-2xl border p-3.5 backdrop-blur-md"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-card)",
          }}
        >
          {/* SubMode Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
              {mode === "arcade" ? "Difficulty:" : "Target:"}
            </span>
            {SUBMODE_OPTIONS[mode].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setSubMode(opt)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold uppercase transition-colors cursor-pointer ${
                  subMode === opt
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-card-strong)]"
                }`}
              >
                {opt === "all"
                  ? "All"
                  : mode === "time"
                    ? `${opt}s`
                    : opt}
              </button>
            ))}
          </div>

          {/* Language Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
              Lang:
            </span>
            {(["all", "de", "en", "fr"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold uppercase transition-colors cursor-pointer ${
                  language === lang
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-card-strong)]"
                }`}
              >
                {lang}
              </button>
            ))}
          </div>

          {/* Period Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
              Period:
            </span>
            {(
              [
                { id: "all", label: "All-Time" },
                { id: "weekly", label: "7 Days" },
                { id: "daily", label: "Today" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  period === p.id
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-card-strong)]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results Table */}
      <div
        className="overflow-hidden rounded-3xl border shadow-xl backdrop-blur-xl"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: "var(--border-card)",
        }}
      >
        {loading ? (
          <div
            className="p-12 text-center text-sm"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("leaderboard.loading")}
          </div>
        ) : error ? (
          <div
            className="p-12 text-center text-sm"
            style={{ color: "var(--error)" }}
          >
            {error}
          </div>
        ) : entries.length === 0 ? (
          <div
            className="p-12 text-center text-sm"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("leaderboard.empty")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr
                  className="border-b text-xs uppercase tracking-wider"
                  style={{
                    borderColor: "var(--border-card)",
                    color: "var(--text-muted)",
                  }}
                >
                  <th className="px-4 py-3.5 font-semibold">{t("leaderboard.rank")}</th>
                  <th className="px-4 py-3.5 font-semibold">{t("leaderboard.player")}</th>
                  <th className="px-4 py-3.5 font-semibold">
                    {mode === "arcade" ? "Score" : t("leaderboard.wpm")}
                  </th>
                  <th className="px-4 py-3.5 font-semibold">
                    {mode === "arcade" ? "Wave" : "Raw"}
                  </th>
                  <th className="px-4 py-3.5 font-semibold">{t("leaderboard.accuracy")}</th>
                  <th className="px-4 py-3.5 font-semibold">{t("leaderboard.mode")}</th>
                  <th className="px-4 py-3.5 font-semibold">{t("leaderboard.date")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-card)]">
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="transition-colors hover:bg-[var(--bg-card)]"
                  >
                    <td className="px-4 py-3 font-bold">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                          entry.rank === 1
                            ? "bg-amber-400/20 text-amber-400"
                            : entry.rank === 2
                              ? "bg-slate-300/20 text-slate-300"
                              : entry.rank === 3
                                ? "bg-orange-400/20 text-orange-400"
                                : "text-[var(--text-muted)]"
                        }`}
                      >
                        {entry.rank}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {entry.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={entry.avatarUrl}
                            alt={entry.displayName}
                            className="h-7 w-7 rounded-full object-cover border border-[var(--border-card)]"
                          />
                        ) : (
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                            <User className="h-3.5 w-3.5" />
                          </div>
                        )}
                        <span className="font-medium truncate max-w-[160px]">
                          {entry.displayName}
                        </span>
                      </div>
                    </td>
                    <td
                      className="px-4 py-3 font-bold text-base"
                      style={{ color: "var(--accent)" }}
                    >
                      {mode === "arcade"
                        ? (entry.arcadeScore ?? 0).toLocaleString()
                        : Math.round(entry.wpm)}
                    </td>
                    <td
                      className="px-4 py-3"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {mode === "arcade"
                        ? `Wave ${entry.arcadeWave ?? 1}`
                        : Math.round(entry.rawWpm)}
                    </td>
                    <td
                      className="px-4 py-3 font-medium"
                      style={{ color: "var(--success)" }}
                    >
                      {entry.accuracy}%
                    </td>
                    <td
                      className="px-4 py-3 text-xs uppercase"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {entry.subMode} • {entry.language}
                    </td>
                    <td
                      className="px-4 py-3 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {new Date(entry.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
