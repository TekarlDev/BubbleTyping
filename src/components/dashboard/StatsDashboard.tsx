"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  Download,
  Flame,
  Hash,
  Target,
  Trash2,
  Upload,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  clearAllLocalData,
  exportAllLocalData,
  getArcadeSessions,
  getKeyStats,
  getTypingSessions,
  importLocalData,
} from "@/lib/storage/db";
import type { ArcadeSessionResult } from "@/types/arcade";
import type {
  LanguageCode,
  StoredKeyStat,
  TypingSessionResult,
} from "@/types/typing";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const HEATMAP_LAYOUTS: Record<LanguageCode, string[][]> = {
  de: [
    ["q", "w", "e", "r", "t", "z", "u", "i", "o", "p", "ü"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ö", "ä"],
    ["y", "x", "c", "v", "b", "n", "m", ",", ".", "-"],
  ],
  en: [
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l", ";", "'"],
    ["z", "x", "c", "v", "b", "n", "m", ",", ".", "/"],
  ],
  fr: [
    ["a", "z", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["q", "s", "d", "f", "g", "h", "j", "k", "l", "m", "ù"],
    ["w", "x", "c", "v", "b", "n", ",", ";", ":", "!"],
  ],
};

function computeDailyStreak(sessions: TypingSessionResult[]): number {
  if (sessions.length === 0) return 0;
  const days = new Set<string>();
  for (const s of sessions) {
    const d = new Date(s.createdAt);
    if (!Number.isNaN(d.getTime())) {
      days.add(d.toISOString().slice(0, 10));
    }
  }
  const today = new Date();
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i)
    )
      .toISOString()
      .slice(0, 10);
    if (days.has(d)) {
      streak += 1;
    } else if (i === 0) {
      // Allow streak to continue if user hasn't played yet today
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function StatsDashboard() {
  const { t, locale } = useI18n();
  const [sessions, setSessions] = useState<TypingSessionResult[]>([]);
  const [arcadeSessions, setArcadeSessions] = useState<ArcadeSessionResult[]>([]);
  const [keyStats, setKeyStats] = useState<StoredKeyStat[]>([]);
  const [selectedKey, setSelectedKey] = useState<StoredKeyStat | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [heatmapLayoutOverride, setHeatmapLayoutOverride] =
    useState<LanguageCode | null>(null);
  const heatmapLayout = heatmapLayoutOverride ?? locale;
  const [importStatus, setImportStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAllData = useCallback(async () => {
    const [s, a, k] = await Promise.all([
      getTypingSessions(),
      getArcadeSessions(),
      getKeyStats(),
    ]);
    setSessions(s);
    setArcadeSessions(a);
    setKeyStats(k);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getTypingSessions(), getArcadeSessions(), getKeyStats()])
      .then(([s, a, k]) => {
        if (cancelled) return;
        setSessions(s);
        setArcadeSessions(a);
        setKeyStats(k);
      })
      .catch(() => {
        // Ignore storage errors and show empty state
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!confirmingClear) return;
    const timer = window.setTimeout(() => {
      setConfirmingClear(false);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [confirmingClear]);

  useEffect(() => {
    if (!importStatus) return;
    const timer = window.setTimeout(() => {
      setImportStatus(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [importStatus]);

  const summary = useMemo(() => {
    const totalTests = sessions.length;
    const bestWpm = sessions.reduce(
      (max, s) => (s.wpm > max ? s.wpm : max),
      0
    );
    const avgWpm =
      totalTests > 0
        ? Math.round(
            sessions.reduce((acc, s) => acc + s.wpm, 0) / totalTests
          )
        : 0;
    const streak = computeDailyStreak(sessions);
    return { totalTests, bestWpm, avgWpm, streak };
  }, [sessions]);

  const keyStatMap = useMemo(() => {
    const map = new Map<string, StoredKeyStat>();
    for (const item of keyStats) {
      map.set(item.key.toLowerCase(), item);
    }
    return map;
  }, [keyStats]);

  const progressPoints = useMemo(() => {
    return [...sessions].slice(0, 20).reverse();
  }, [sessions]);

  const handleConfirmClear = async () => {
    await clearAllLocalData();
    setSessions([]);
    setArcadeSessions([]);
    setKeyStats([]);
    setSelectedKey(null);
    setConfirmingClear(false);
  };

  const handleExportJson = async () => {
    const payload = await exportAllLocalData();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bubbletyping-backup-${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      setImportStatus({ type: "error", message: t("dashboard.importError") });
      return;
    }

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      await importLocalData(parsed);
      await loadAllData();
      setSelectedKey(null);
      setImportStatus({
        type: "success",
        message: t("dashboard.importSuccess"),
      });
    } catch {
      setImportStatus({ type: "error", message: t("dashboard.importError") });
    }
  };

  // SVG progress chart geometry
  const width = 640;
  const height = 180;
  const padX = 36;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const maxWpm = Math.max(50, ...progressPoints.map((p) => p.wpm));

  const getX = (idx: number) =>
    progressPoints.length <= 1
      ? padX + innerW / 2
      : padX + (idx / (progressPoints.length - 1)) * innerW;
  const getY = (wpm: number) =>
    padY + innerH - (Math.min(wpm, maxWpm) / maxWpm) * innerH;

  const progressPath = progressPoints
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(p.wpm).toFixed(1)}`
    )
    .join(" ");

  const heatmapRows = HEATMAP_LAYOUTS[heatmapLayout];
  const hasAnyLocalData =
    sessions.length > 0 || arcadeSessions.length > 0 || keyStats.length > 0;

  if (loading) {
    return (
      <div
        className="w-full max-w-5xl mx-auto py-12 text-center text-sm"
        style={{ color: "var(--text-muted)" }}
      >
        {t("dashboard.loading")}
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold"
            style={{ color: "var(--text-primary)" }}
          >
            {t("dashboard.title")}
          </h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {t("dashboard.subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/?mode=weak-keys"
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white transition-transform active:scale-95"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <Target className="w-4 h-4" />
            {t("dashboard.trainWeakKeys")}
          </Link>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--border-card)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-primary)",
            }}
          >
            <Download className="w-3.5 h-3.5" />
            {t("dashboard.exportJson")}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--border-card)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-primary)",
            }}
          >
            <Upload className="w-3.5 h-3.5" />
            {t("dashboard.importJson")}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
            aria-label={t("dashboard.importJson")}
          />

          {hasAnyLocalData && !confirmingClear && (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
              style={{
                borderColor: "var(--border-card)",
                backgroundColor: "var(--bg-card)",
                color: "var(--error)",
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t("dashboard.clearHistory")}
            </button>
          )}

          {hasAnyLocalData && confirmingClear && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleConfirmClear}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--error)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t("dashboard.confirmClear")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="inline-flex items-center rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
                style={{
                  borderColor: "var(--border-card)",
                  backgroundColor: "var(--bg-card)",
                  color: "var(--text-secondary)",
                }}
              >
                {t("typing.cancel")}
              </button>
            </div>
          )}
        </div>
      </div>

      {importStatus && (
        <div
          role="status"
          className="rounded-xl border px-4 py-2.5 text-sm font-medium"
          style={{
            borderColor:
              importStatus.type === "success"
                ? "var(--success)"
                : "var(--error)",
            backgroundColor: "var(--bg-card-strong)",
            color:
              importStatus.type === "success"
                ? "var(--success)"
                : "var(--error)",
          }}
        >
          {importStatus.message}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--bg-card-strong)",
            borderColor: "var(--border-card)",
          }}
        >
          <div
            className="flex items-center gap-1.5 text-xs uppercase"
            style={{ color: "var(--text-muted)" }}
          >
            <Award className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            {t("dashboard.bestWpm")}
          </div>
          <div
            className="text-3xl font-bold mt-1"
            style={{ color: "var(--accent)" }}
          >
            {summary.bestWpm}{" "}
            <span className="text-sm font-normal">{t("dashboard.wpm")}</span>
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--bg-card-strong)",
            borderColor: "var(--border-card)",
          }}
        >
          <div
            className="flex items-center gap-1.5 text-xs uppercase"
            style={{ color: "var(--text-muted)" }}
          >
            <Activity
              className="w-3.5 h-3.5"
              style={{ color: "var(--success)" }}
            />
            {t("dashboard.avgWpm")}
          </div>
          <div className="text-3xl font-bold mt-1">{summary.avgWpm}</div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--bg-card-strong)",
            borderColor: "var(--border-card)",
          }}
        >
          <div
            className="flex items-center gap-1.5 text-xs uppercase"
            style={{ color: "var(--text-muted)" }}
          >
            <Hash className="w-3.5 h-3.5" />
            {t("dashboard.testsCompleted")}
          </div>
          <div className="text-3xl font-bold mt-1">{summary.totalTests}</div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--bg-card-strong)",
            borderColor: "var(--border-card)",
          }}
        >
          <div
            className="flex items-center gap-1.5 text-xs uppercase"
            style={{ color: "var(--text-muted)" }}
          >
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            {t("dashboard.streak")}
          </div>
          <div className="text-3xl font-bold mt-1">
            {t("dashboard.days", { count: summary.streak })}
          </div>
        </div>
      </div>

      {/* WPM Progress Chart */}
      <div
        className="rounded-2xl border p-5"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: "var(--border-card)",
        }}
      >
        <h2
          className="text-sm font-semibold mb-3"
          style={{ color: "var(--text-secondary)" }}
        >
          {t("dashboard.progressTitle", { count: progressPoints.length })}
        </h2>
        {progressPoints.length === 0 ? (
          <div
            className="py-10 text-center text-sm"
            style={{ color: "var(--text-muted)" }}
          >
            {t("dashboard.progressEmpty")}
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-44 overflow-visible"
          >
            {[0, 0.5, 1].map((r) => {
              const y = padY + innerH * (1 - r);
              return (
                <g key={r}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="var(--border-card)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--text-muted)"
                  >
                    {Math.round(maxWpm * r)}
                  </text>
                </g>
              );
            })}
            <path
              d={progressPath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {progressPoints.map((p, i) => (
              <circle
                key={p.id}
                cx={getX(i)}
                cy={getY(p.wpm)}
                r="4"
                fill="var(--accent)"
              >
                <title>{`${p.wpm} ${t("dashboard.wpm")} (${p.accuracy}%)`}</title>
              </circle>
            ))}
          </svg>
        )}
      </div>

      {/* Interactive Keyboard Error Heatmap */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: "var(--border-card)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              {t("dashboard.heatmap")}
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t("dashboard.heatmapHint")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex rounded-lg border p-0.5 text-xs font-semibold"
              style={{
                borderColor: "var(--border-card)",
                backgroundColor: "var(--bg-card)",
              }}
            >
              {(["de", "en", "fr"] as const).map((layout) => (
                <button
                  key={layout}
                  type="button"
                  onClick={() => setHeatmapLayoutOverride(layout)}
                  className="rounded-md px-2 py-0.5 uppercase cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      heatmapLayout === layout
                        ? "var(--accent)"
                        : "transparent",
                    color:
                      heatmapLayout === layout
                        ? "#ffffff"
                        : "var(--text-secondary)",
                  }}
                >
                  {layout}
                </button>
              ))}
            </div>
            <div
              className="flex items-center gap-3 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500/70 inline-block" />{" "}
                {t("dashboard.errLow")}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-amber-500/80 inline-block" />{" "}
                {t("dashboard.errMed")}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-rose-500/85 inline-block" />{" "}
                {t("dashboard.errHigh")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 items-center">
          {heatmapRows.map((row, rIdx) => (
            <div key={rIdx} className="flex gap-1.5 justify-center">
              {row.map((k) => {
                const stat = keyStatMap.get(k);
                const total = stat ? stat.hits + stat.misses : 0;
                const errRate = total > 0 && stat ? stat.misses / total : 0;

                let bg = "var(--bg-card)";
                let text = "var(--text-muted)";
                if (total > 0) {
                  text = "#ffffff";
                  if (errRate > 0.1) bg = "rgba(239, 68, 68, 0.85)";
                  else if (errRate > 0.03) bg = "rgba(245, 158, 11, 0.85)";
                  else bg = "rgba(16, 185, 129, 0.75)";
                }

                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      setSelectedKey(
                        stat ?? {
                          key: k,
                          hits: 0,
                          misses: 0,
                          totalLatencyMs: 0,
                          updatedAt: 0,
                        }
                      )
                    }
                    className="w-8 h-9 sm:w-10 sm:h-10 rounded-lg border font-mono text-xs sm:text-sm font-semibold transition-transform hover:scale-105 cursor-pointer"
                    style={{
                      backgroundColor: bg,
                      borderColor:
                        selectedKey?.key === k
                          ? "var(--accent)"
                          : "var(--border-card)",
                      color: text,
                    }}
                  >
                    {k.toUpperCase()}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {selectedKey && (
          <div
            className="rounded-xl border px-4 py-2.5 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-card)",
            }}
          >
            <span>
              {t("dashboard.keyLabel")}{" "}
              <strong className="font-mono">
                {selectedKey.key.toUpperCase()}
              </strong>
            </span>
            <span>
              {t("dashboard.hits")}: {selectedKey.hits}
            </span>
            <span>
              {t("dashboard.misses")}: {selectedKey.misses}
            </span>
            <span>
              {t("dashboard.errorRate")}:{" "}
              {selectedKey.hits + selectedKey.misses > 0
                ? (
                    (selectedKey.misses /
                      (selectedKey.hits + selectedKey.misses)) *
                    100
                  ).toFixed(1)
                : "0.0"}
              %
            </span>
            <span>
              {t("dashboard.avgLatency")}:{" "}
              {selectedKey.hits + selectedKey.misses > 0
                ? Math.round(
                    selectedKey.totalLatencyMs /
                      (selectedKey.hits + selectedKey.misses)
                  )
                : 0}
              ms
            </span>
          </div>
        )}
      </div>

      {/* Recent Sessions Table */}
      <div
        className="rounded-2xl border p-5 overflow-x-auto"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: "var(--border-card)",
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <h2
            className="text-sm font-semibold"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("dashboard.history")}
          </h2>
          {arcadeSessions.length > 0 && (
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t("dashboard.arcadeSummary", {
                count: arcadeSessions.length,
                best: arcadeSessions.reduce(
                  (max, a) => (a.score > max ? a.score : max),
                  0
                ),
              })}
            </span>
          )}
        </div>

        {sessions.length === 0 ? (
          <div
            className="py-6 text-center text-sm"
            style={{ color: "var(--text-muted)" }}
          >
            {t("dashboard.noData")}
          </div>
        ) : (
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr style={{ color: "var(--text-muted)" }}>
                <th className="py-2 pr-3">{t("dashboard.mode")}</th>
                <th className="py-2 pr-3">{t("dashboard.lang")}</th>
                <th className="py-2 pr-3">{t("dashboard.wpm")}</th>
                <th className="py-2 pr-3">{t("results.rawWpm")}</th>
                <th className="py-2 pr-3">{t("dashboard.accuracy")}</th>
                <th className="py-2 pr-3">{t("results.consistency")}</th>
                <th className="py-2">{t("dashboard.date")}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.slice(0, 15).map((s) => (
                <tr
                  key={s.id}
                  className="border-t"
                  style={{ borderColor: "var(--border-card)" }}
                >
                  <td className="py-2 pr-3 font-medium">
                    {s.mode} ({s.subMode})
                  </td>
                  <td className="py-2 pr-3 uppercase">{s.language}</td>
                  <td
                    className="py-2 pr-3 font-bold"
                    style={{ color: "var(--accent)" }}
                  >
                    {s.wpm}
                  </td>
                  <td className="py-2 pr-3">{s.rawWpm}</td>
                  <td className="py-2 pr-3">{s.accuracy}%</td>
                  <td className="py-2 pr-3">{s.consistency}%</td>
                  <td className="py-2" style={{ color: "var(--text-muted)" }}>
                    {new Date(s.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
