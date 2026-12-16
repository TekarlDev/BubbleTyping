"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Repeat,
  RotateCcw,
  Share2,
  Swords,
  Trophy,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { getTypingSessions } from "@/lib/storage/db";
import type { TypingSessionResult } from "@/types/typing";
import type { ShareCreatePayload } from "@/types/api";

interface ChallengeModifiers {
  punctuation?: boolean;
  numbers?: boolean;
  capitalization?: boolean;
  strictMode?: boolean;
  suddenDeath?: boolean;
}

interface ResultsViewProps {
  result: TypingSessionResult;
  challengeModifiers?: ChallengeModifiers;
  onRestart: () => void;
  onRetrySame?: () => void;
}

function tr(t: (key: string) => string, key: string, fallback: string): string {
  try {
    const val = t(key);
    return val && val !== key ? val : fallback;
  } catch {
    return fallback;
  }
}

export function ResultsView({
  result,
  challengeModifiers,
  onRestart,
  onRetrySame,
}: ResultsViewProps) {
  const { t } = useI18n();
  const [copiedChallenge, setCopiedChallenge] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [pngStatus, setPngStatus] = useState<"idle" | "copied" | "downloaded">("idle");
  const [isPersonalBest, setIsPersonalBest] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getTypingSessions()
      .then((sessions) => {
        if (cancelled) return;
        let maxPrior = 0;
        for (const s of sessions) {
          if (
            s.id !== result.id &&
            s.mode === result.mode &&
            s.subMode === result.subMode &&
            String(s.language) === String(result.language)
          ) {
            if (s.wpm > maxPrior) maxPrior = s.wpm;
          }
        }
        setIsPersonalBest(result.wpm > 0 && result.wpm > maxPrior);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [result]);

  const telemetrySummary = useMemo(() => {
    const totalKeystrokes = result.telemetry.length;
    let avgIntervalMs = 0;
    if (totalKeystrokes >= 2) {
      const firstT = result.telemetry[0].t;
      const lastT = result.telemetry[totalKeystrokes - 1].t;
      avgIntervalMs = Math.max(0, Math.round((lastT - firstT) / (totalKeystrokes - 1)));
    }
    const keyEntries = Object.entries(result.keyStats ?? {})
      .map(([key, perf]) => {
        const total = perf.hits + perf.misses;
        const avgLatency = total > 0 ? Math.round(perf.totalLatencyMs / total) : 0;
        const errorRate = total > 0 ? Math.round((perf.misses / total) * 100) : 0;
        return { key, hits: perf.hits, misses: perf.misses, total, avgLatency, errorRate };
      })
      .filter((k) => k.total > 0)
      .sort((a, b) => (b.misses * 250 + b.avgLatency) - (a.misses * 250 + a.avgLatency))
      .slice(0, 6);

    return { totalKeystrokes, avgIntervalMs, keyEntries };
  }, [result.telemetry, result.keyStats]);

  const chartData = useMemo(() => {
    const pts = result.timeline.length > 0
      ? result.timeline
      : [{ second: 1, wpm: result.wpm, rawWpm: result.rawWpm, errors: result.incorrectChars }];
    const maxWpm = Math.max(
      40,
      ...pts.map((p) => Math.max(p.wpm, p.rawWpm))
    );
    return { pts, maxWpm };
  }, [result]);

  const buildChallengeUrl = useCallback(() => {
    if (typeof window === "undefined") return "";
    const url = new URL(window.location.origin + "/");
    url.searchParams.set("mode", result.mode);
    url.searchParams.set("lang", String(result.language));
    if (result.subMode && result.subMode !== result.mode) {
      url.searchParams.set("sub", result.subMode);
    }
    if (challengeModifiers?.punctuation) url.searchParams.set("p", "1");
    if (challengeModifiers?.numbers) url.searchParams.set("n", "1");
    if (challengeModifiers?.capitalization) url.searchParams.set("cap", "1");
    if (challengeModifiers?.strictMode) url.searchParams.set("strict", "1");
    if (challengeModifiers?.suddenDeath) url.searchParams.set("sd", "1");
    if (result.seed) {
      url.searchParams.set("challenge", result.seed);
    } else {
      url.searchParams.set("challenge", `bt-${result.id.slice(0, 8)}`);
    }
    return url.toString();
  }, [result, challengeModifiers]);

  const handleCopyChallenge = async (): Promise<boolean> => {
    const url = buildChallengeUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedChallenge(true);
      setTimeout(() => setCopiedChallenge(false), 2000);
      return true;
    } catch {
      return false;
    }
  };

  const handleServerShare = async () => {
    setShareLoading(true);
    try {
      const payload: ShareCreatePayload = {
        mode: result.mode,
        subMode: result.subMode,
        language: String(result.language),
        wpm: result.wpm,
        rawWpm: result.rawWpm,
        accuracy: result.accuracy,
        consistency: result.consistency,
        seed: result.seed,
      };
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Share API unavailable");
      const data = (await res.json()) as { id?: string; url?: string };
      const shareUrl = data.url
        ? new URL(data.url, window.location.origin).toString()
        : data.id
          ? `${window.location.origin}/r/${data.id}`
          : buildChallengeUrl();
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      // Graceful offline fallback: copy challenge link only if clipboard succeeds
      const ok = await handleCopyChallenge();
      if (ok) {
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2500);
      }
    } finally {
      setShareLoading(false);
    }
  };

  const renderShareCanvas = useCallback((): HTMLCanvasElement => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 500;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 960, 500);
    grad.addColorStop(0, "#0b192c");
    grad.addColorStop(1, "#003566");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 500);

    // Decorative bubbles
    ctx.fillStyle = "rgba(0, 127, 255, 0.16)";
    ctx.beginPath();
    ctx.arc(820, 110, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(140, 420, 75, 0, Math.PI * 2);
    ctx.fill();

    // Header
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 34px system-ui, -apple-system, sans-serif";
    ctx.fillText("BubbleTyping 2.0", 56, 72);

    ctx.fillStyle = "#93c5fd";
    ctx.font = "20px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      `${result.mode.toUpperCase()} • ${result.subMode} • ${String(result.language).toUpperCase()}`,
      56,
      108
    );

    // Primary WPM
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 112px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${result.wpm}`, 56, 250);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "24px system-ui, -apple-system, sans-serif";
    ctx.fillText("WPM", 60, 286);

    // Secondary stats
    const stats = [
      { label: "RAW WPM", value: `${result.rawWpm}` },
      { label: "ACCURACY", value: `${result.accuracy}%` },
      { label: "CONSISTENCY", value: `${result.consistency}%` },
    ];
    stats.forEach((item, idx) => {
      const x = 360 + idx * 195;
      ctx.fillStyle = "#94a3b8";
      ctx.font = "18px system-ui, -apple-system, sans-serif";
      ctx.fillText(item.label, x, 190);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 46px system-ui, -apple-system, sans-serif";
      ctx.fillText(item.value, x, 245);
    });

    // Footer
    ctx.fillStyle = "#64748b";
    ctx.font = "18px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      `bubbletyping.tech-karl.dev  •  ${new Date(result.createdAt).toLocaleDateString()}`,
      56,
      446
    );

    return canvas;
  }, [result]);

  const handleDownloadPng = () => {
    const canvas = renderShareCanvas();
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `bubbletyping-${result.wpm}wpm.png`;
    a.click();
    setPngStatus("downloaded");
    setTimeout(() => setPngStatus("idle"), 2000);
  };

  const handleCopyPng = async () => {
    const canvas = renderShareCanvas();
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
      handleDownloadPng();
      return;
    }
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
        setPngStatus("copied");
        setTimeout(() => setPngStatus("idle"), 2000);
      } catch {
        handleDownloadPng();
      }
    }, "image/png");
  };

  // SVG Chart dimensions
  const width = 640;
  const height = 180;
  const padX = 36;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const { pts, maxWpm } = chartData;

  const getX = (idx: number) =>
    pts.length <= 1 ? padX + innerW / 2 : padX + (idx / (pts.length - 1)) * innerW;
  const getY = (val: number) =>
    padY + innerH - (Math.min(val, maxWpm) / maxWpm) * innerH;

  const wpmPath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(p.wpm).toFixed(1)}`)
    .join(" ");
  const rawPath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(p.rawWpm).toFixed(1)}`)
    .join(" ");

  return (
    <div
      className="w-full max-w-4xl mx-auto rounded-3xl border p-6 sm:p-8 shadow-xl backdrop-blur-md space-y-6"
      style={{
        backgroundColor: "var(--bg-card-strong)",
        borderColor: "var(--border-card)",
        color: "var(--text-primary)",
      }}
    >
      {isPersonalBest && (
        <div
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold border"
          style={{
            borderColor: "#f59e0b",
            color: "#f59e0b",
            backgroundColor: "rgba(245, 158, 11, 0.12)",
          }}
        >
          <Trophy className="w-3.5 h-3.5" />
          {tr(t, "results.personalBest", "New Personal Best!")}
        </div>
      )}

      {result.failedSuddenDeath && (
        <div
          className="rounded-xl px-4 py-2.5 text-sm font-medium border"
          style={{
            borderColor: "var(--error)",
            color: "var(--error)",
            backgroundColor: "color-mix(in srgb, var(--error) 10%, transparent)",
          }}
        >
          {tr(t, "results.failedSuddenDeath", "Sudden Death — First mistake ended the run!")}
        </div>
      )}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-card)" }}
        >
          <div className="text-xs uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            {tr(t, "results.wpm", "WPM")}
          </div>
          <div className="text-3xl sm:text-4xl font-bold mt-1" style={{ color: "var(--accent)" }}>
            {result.wpm}
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-card)" }}
        >
          <div className="text-xs uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            {tr(t, "results.rawWpm", "Raw WPM")}
          </div>
          <div className="text-3xl sm:text-4xl font-bold mt-1">{result.rawWpm}</div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-card)" }}
        >
          <div className="text-xs uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            {tr(t, "results.accuracy", "Accuracy")}
          </div>
          <div className="text-3xl sm:text-4xl font-bold mt-1" style={{ color: "var(--success)" }}>
            {result.accuracy}%
          </div>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-card)" }}
        >
          <div className="text-xs uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            {tr(t, "results.consistency", "Consistency")}
          </div>
          <div className="text-3xl sm:text-4xl font-bold mt-1">{result.consistency}%</div>
        </div>
      </div>

      {/* WPM Timeline SVG Chart */}
      <div
        className="rounded-2xl border p-4"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-card)" }}
      >
        <div className="flex items-center justify-between text-xs mb-2" style={{ color: "var(--text-secondary)" }}>
          <span>{tr(t, "results.timeline", "WPM Over Time")}</span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: "var(--accent)" }} />
              WPM
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 inline-block border-t border-dashed" style={{ borderColor: "var(--text-muted)" }} />
              Raw
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: "var(--error)" }} />
              Errors
            </span>
          </div>
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40 overflow-visible">
          {[0, 0.5, 1].map((ratio) => {
            const y = padY + innerH * (1 - ratio);
            const val = Math.round(maxWpm * ratio);
            return (
              <g key={ratio}>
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
                  {val}
                </text>
              </g>
            );
          })}

          <path
            d={rawPath}
            fill="none"
            stroke="var(--text-muted)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <path
            d={wpmPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {pts.map((p, i) =>
            p.errors > 0 ? (
              <circle
                key={i}
                cx={getX(i)}
                cy={getY(p.wpm)}
                r="4"
                fill="var(--error)"
              >
                <title>{`${p.second}s: ${p.errors} error(s)`}</title>
              </circle>
            ) : null
          )}
        </svg>
      </div>

      {/* Character Breakdown */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm px-1"
        style={{ color: "var(--text-secondary)" }}
      >
        <span>
          Chars:{" "}
          <strong style={{ color: "var(--success)" }}>{result.correctChars}</strong> /{" "}
          <strong style={{ color: "var(--error)" }}>{result.incorrectChars}</strong> /{" "}
          <span>{result.extraChars} extra</span> /{" "}
          <span>{result.missedChars} missed</span>
        </span>
        <span>
          {result.mode.toUpperCase()} ({result.subMode}) • {String(result.language).toUpperCase()} •{" "}
          {(result.durationMs / 1000).toFixed(1)}s
        </span>
      </div>

      {/* Collapsible Telemetry & Latency Inspector */}
      <div
        className="rounded-2xl border overflow-hidden"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-card)" }}
      >
        <button
          type="button"
          onClick={() => setShowTelemetry((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-xs sm:text-sm font-medium cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
        >
          <span className="inline-flex items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: "var(--accent)" }} />
            {tr(t, "results.telemetryInspector", "Telemetry & Latency Inspector")}
          </span>
          {showTelemetry ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showTelemetry && (
          <div
            className="px-4 pb-4 pt-2 border-t space-y-3 text-xs"
            style={{ borderColor: "var(--border-card)" }}
          >
            <div className="flex flex-wrap gap-6">
              <div>
                <span style={{ color: "var(--text-muted)" }}>
                  {tr(t, "results.totalKeystrokes", "Total Keystrokes")}:{" "}
                </span>
                <strong className="font-mono">{telemetrySummary.totalKeystrokes}</strong>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>
                  {tr(t, "results.avgInterval", "Avg Interval")}:{" "}
                </span>
                <strong className="font-mono">{telemetrySummary.avgIntervalMs} ms</strong>
              </div>
            </div>

            {telemetrySummary.keyEntries.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-medium" style={{ color: "var(--text-muted)" }}>
                  {tr(t, "results.slowestKeys", "Slowest & Error-Prone Keys")}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {telemetrySummary.keyEntries.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between rounded-xl border px-3 py-1.5 font-mono"
                      style={{
                        borderColor: "var(--border-card)",
                        backgroundColor: "var(--bg-card-strong)",
                      }}
                    >
                      <span className="font-bold">
                        {item.key === " " ? "Space" : item.key}
                      </span>
                      <span style={{ color: "var(--text-secondary)" }}>
                        {item.avgLatency}ms
                        {item.misses > 0 && (
                          <span className="ml-1.5" style={{ color: "var(--error)" }}>
                            ({item.errorRate}%)
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-transform active:scale-95 cursor-pointer"
          style={{ backgroundColor: "var(--accent)" }}
        >
          <RotateCcw className="w-4 h-4" />
          {tr(t, "results.playAgain", "Play Again")}
        </button>

        {onRetrySame && (
          <button
            type="button"
            onClick={onRetrySame}
            className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
            style={{ borderColor: "var(--border-card)", backgroundColor: "var(--bg-card)" }}
          >
            <Repeat className="w-4 h-4" />
            {tr(t, "typing.retrySame", "Retry Same")}
          </button>
        )}

        <button
          type="button"
          onClick={handleCopyChallenge}
          className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
          style={{ borderColor: "var(--border-card)", backgroundColor: "var(--bg-card)" }}
        >
          {copiedChallenge ? <Check className="w-4 h-4" /> : <Swords className="w-4 h-4" />}
          {copiedChallenge
            ? tr(t, "results.copied", "Copied!")
            : tr(t, "results.challengeFriend", "Challenge a Friend")}
        </button>

        <button
          type="button"
          onClick={handleServerShare}
          disabled={shareLoading}
          className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
          style={{ borderColor: "var(--border-card)", backgroundColor: "var(--bg-card)" }}
        >
          {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          {copiedShare
            ? tr(t, "results.copied", "Copied!")
            : tr(t, "results.shareLink", "Copy Link")}
        </button>

        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
          style={{ borderColor: "var(--border-card)", backgroundColor: "var(--bg-card)" }}
        >
          <Download className="w-4 h-4" />
          {pngStatus === "downloaded"
            ? tr(t, "results.copied", "Saved!")
            : tr(t, "results.pngCard", "PNG Card")}
        </button>

        <button
          type="button"
          onClick={handleCopyPng}
          className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
          style={{ borderColor: "var(--border-card)", backgroundColor: "var(--bg-card)" }}
        >
          {pngStatus === "copied" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {pngStatus === "copied"
            ? tr(t, "results.copied", "Copied!")
            : tr(t, "results.copyPng", "Copy PNG")}
        </button>
      </div>
    </div>
  );
}
