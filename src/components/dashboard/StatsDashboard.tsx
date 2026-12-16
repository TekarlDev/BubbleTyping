"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  Flame,
  Hash,
  Target,
  Trash2,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  clearAllLocalData,
  getArcadeSessions,
  getKeyStats,
  getTypingSessions,
} from "@/lib/storage/db";
import type { ArcadeSessionResult } from "@/types/arcade";
import type { StoredKeyStat, TypingSessionResult } from "@/types/typing";

function tr(t: (key: string) => string, key: string, fallback: string): string {
  try {
    const val = t(key);
    return val && val !== key ? val : fallback;
  } catch {
    return fallback;
  }
}

const HEATMAP_ROWS = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "ü"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ö", "ä"],
  ["z", "x", "c", "v", "b", "n", "m", ",", ".", "-"],
];

function computeDailyStreak(sessions: TypingSessionResult[]): number {
  if (sessions.length === 0) return 0;
  const days = new Set(
    sessions.map((s) => new Date(s.createdAt).toISOString().slice(0, 10))
  );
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
  const { t } = useI18n();
  const [sessions, setSessions] = useState<TypingSessionResult[]>([]);
  const [arcadeSessions, setArcadeSessions] = useState<ArcadeSessionResult[]>([]);
  const [keyStats, setKeyStats] = useState<StoredKeyStat[]>([]);
  const [selectedKey, setSelectedKey] = useState<StoredKeyStat | null>(null);
  const [loading, setLoading] = useState(true);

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

  const summary = useMemo(() => {
    const totalTests = sessions.length;
    const bestWpm =
      totalTests > 0 ? Math.max(...sessions.map((s) => s.wpm)) : 0;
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

  const handleClearData = async () => {
    await clearAllLocalData();
    setSessions([]);
    setArcadeSessions([]);
    setKeyStats([]);
    setSelectedKey(null);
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

  if (loading) {
    return (
      <div className="w-full max-w-5xl mx-auto py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Loading local statistics...
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: "var(--text-primary)" }}>
            {tr(t, "dashboard.title", "Typing Dashboard")}
          </h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {tr(t, "dashboard.subtitle", "Offline-first progress & keyboard error heatmap")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/?mode=weak-keys"
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white transition-transform active:scale-95"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <Target className="w-4 h-4" />
            {tr(t, "dashboard.trainWeakKeys", "Train Weak Keys")}
          </Link>

          {sessions.length > 0 && (
            <button
              type="button"
              onClick={handleClearData}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
              style={{
                borderColor: "var(--border-card)",
                backgroundColor: "var(--bg-card)",
                color: "var(--error)",
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Local
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card-strong)", borderColor: "var(--border-card)" }}
        >
          <div className="flex items-center gap-1.5 text-xs uppercase" style={{ color: "var(--text-muted)" }}>
            <Award className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            Personal Best
          </div>
          <div className="text-3xl font-bold mt-1" style={{ color: "var(--accent)" }}>
            {summary.bestWpm} <span className="text-sm font-normal">WPM</span>
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card-strong)", borderColor: "var(--border-card)" }}
        >
          <div className="flex items-center gap-1.5 text-xs uppercase" style={{ color: "var(--text-muted)" }}>
            <Activity className="w-3.5 h-3.5" style={{ color: "var(--success)" }} />
            Average WPM
          </div>
          <div className="text-3xl font-bold mt-1">{summary.avgWpm}</div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card-strong)", borderColor: "var(--border-card)" }}
        >
          <div className="flex items-center gap-1.5 text-xs uppercase" style={{ color: "var(--text-muted)" }}>
            <Hash className="w-3.5 h-3.5" />
            Total Tests
          </div>
          <div className="text-3xl font-bold mt-1">{summary.totalTests}</div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card-strong)", borderColor: "var(--border-card)" }}
        >
          <div className="flex items-center gap-1.5 text-xs uppercase" style={{ color: "var(--text-muted)" }}>
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            Daily Streak
          </div>
          <div className="text-3xl font-bold mt-1">
            {summary.streak} <span className="text-sm font-normal">days</span>
          </div>
        </div>
      </div>

      {/* WPM Progress Chart */}
      <div
        className="rounded-2xl border p-5"
        style={{ backgroundColor: "var(--bg-card-strong)", borderColor: "var(--border-card)" }}
      >
        <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--text-secondary)" }}>
          WPM Progress (Last {progressPoints.length} Tests)
        </h2>
        {progressPoints.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            Complete a typing test to see your WPM progress chart.
          </div>
        ) : (
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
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
                <title>{`${p.wpm} WPM (${p.accuracy}%)`}</title>
              </circle>
            ))}
          </svg>
        )}
      </div>

      {/* Interactive Keyboard Error Heatmap */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{ backgroundColor: "var(--bg-card-strong)", borderColor: "var(--border-card)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              Interactive Keyboard Error Heatmap
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Click any key to inspect accuracy and latency
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs" style={{ color: "var(--text-muted)" }}>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500/70 inline-block" /> &lt;3% err
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-amber-500/80 inline-block" /> 3-10% err
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-rose-500/85 inline-block" /> &gt;10% err
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 items-center">
          {HEATMAP_ROWS.map((row, rIdx) => (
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
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-card)" }}
          >
            <span>
              Key <strong className="font-mono">{selectedKey.key.toUpperCase()}</strong>
            </span>
            <span>Hits: {selectedKey.hits}</span>
            <span>Misses: {selectedKey.misses}</span>
            <span>
              Error Rate:{" "}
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
              Avg Latency:{" "}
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
        style={{ backgroundColor: "var(--bg-card-strong)", borderColor: "var(--border-card)" }}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
            Recent Typing Sessions
          </h2>
          {arcadeSessions.length > 0 && (
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              Arcade runs: {arcadeSessions.length} (Best:{" "}
              {Math.max(...arcadeSessions.map((a) => a.score))} pts)
            </span>
          )}
        </div>

        {sessions.length === 0 ? (
          <div className="py-6 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            No sessions recorded yet.
          </div>
        ) : (
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr style={{ color: "var(--text-muted)" }}>
                <th className="py-2 pr-3">Mode</th>
                <th className="py-2 pr-3">Lang</th>
                <th className="py-2 pr-3">WPM</th>
                <th className="py-2 pr-3">Raw</th>
                <th className="py-2 pr-3">Accuracy</th>
                <th className="py-2 pr-3">Consistency</th>
                <th className="py-2">Date</th>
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
                  <td className="py-2 pr-3 font-bold" style={{ color: "var(--accent)" }}>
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
