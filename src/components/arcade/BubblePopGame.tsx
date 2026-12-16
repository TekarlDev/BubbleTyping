"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bomb,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Sparkles,
  Star,
  Trophy,
  Zap,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  createInitialArcadeState,
  processArcadeChar,
  stepArcadeState,
  unlockArcadeBubble,
} from "@/lib/arcade/engine";
import {
  playBubblePop,
  playCombo,
  playError,
  playFinish,
  playKeyClick,
} from "@/lib/audio/soundEngine";
import { enqueueSync, saveArcadeSession } from "@/lib/storage/db";
import type {
  ArcadeDifficulty,
  ArcadeFloatingText,
  ArcadeGameState,
  ArcadeParticle,
  ArcadeSessionResult,
  BubbleKind,
} from "@/types/arcade";
import type { LanguageCode } from "@/types/typing";

function tr(t: (key: string) => string, key: string, fallback: string): string {
  try {
    const val = t(key);
    return val && val !== key ? val : fallback;
  } catch {
    return fallback;
  }
}

const DIFFICULTIES: { id: ArcadeDifficulty; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "normal", label: "Normal" },
  { id: "hard", label: "Hard" },
];

const LANGUAGES: { id: LanguageCode; label: string }[] = [
  { id: "de", label: "DE" },
  { id: "en", label: "EN" },
  { id: "fr", label: "FR" },
];

function getBubbleVisuals(kind: BubbleKind, isLocked: boolean) {
  const baseRing = isLocked
    ? "ring-4 ring-white/80 shadow-[0_0_25px_rgba(255,255,255,0.45)] scale-105"
    : "";

  switch (kind) {
    case "ice":
      return {
        bg: "linear-gradient(135deg, rgba(56,189,248,0.42), rgba(14,165,233,0.22))",
        border: "rgba(125,211,252,0.85)",
        particle: "#38bdf8",
        ring: baseRing,
      };
    case "gold":
      return {
        bg: "linear-gradient(135deg, rgba(251,191,36,0.45), rgba(245,158,11,0.25))",
        border: "rgba(252,211,77,0.9)",
        particle: "#fbbf24",
        ring: baseRing,
      };
    case "bomb":
      return {
        bg: "linear-gradient(135deg, rgba(244,63,94,0.45), rgba(168,85,247,0.3))",
        border: "rgba(251,113,133,0.9)",
        particle: "#fb7185",
        ring: baseRing,
      };
    default:
      return {
        bg: "linear-gradient(135deg, rgba(0,127,255,0.32), rgba(56,189,248,0.16))",
        border: isLocked ? "var(--accent)" : "rgba(147,197,253,0.65)",
        particle: "#60a5fa",
        ring: baseRing,
      };
  }
}

export function BubblePopGame() {
  const { locale, t } = useI18n();

  const [difficulty, setDifficulty] = useState<ArcadeDifficulty>("normal");
  const [language, setLanguage] = useState<LanguageCode>(locale || "en");
  const [gameState, setGameState] = useState<ArcadeGameState>(() =>
    createInitialArcadeState("normal", locale || "en")
  );
  const [particles, setParticles] = useState<ArcadeParticle[]>([]);
  const [floatingTexts, setFloatingTexts] = useState<ArcadeFloatingText[]>([]);
  const [mobileInput, setMobileInput] = useState("");

  const stateRef = useRef<ArcadeGameState>(gameState);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const savedGameIdRef = useRef<string | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);
  const lastTabPressAtRef = useRef<number>(0);

  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  const spawnBurst = useCallback(
    (x: number, y: number, color: string, label?: string) => {
      const created: ArcadeParticle[] = Array.from({ length: 10 }, (_, idx) => {
        const angle = (Math.PI * 2 * idx) / 10;
        const speed = 0.14 + Math.random() * 0.18;
        return {
          id: `p-${Date.now()}-${Math.random()}-${idx}`,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          alpha: 1,
          size: 5 + Math.random() * 5,
        };
      });
      setParticles((prev) => [...prev.slice(-40), ...created]);

      if (label) {
        setFloatingTexts((prev) => [
          ...prev.slice(-12),
          {
            id: `ft-${Date.now()}-${Math.random()}`,
            x,
            y,
            text: label,
            color,
            alpha: 1,
          },
        ]);
      }
    },
    []
  );

  const persistGameOver = useCallback((finalState: ArcadeGameState) => {
    if (savedGameIdRef.current !== null) return;

    const id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `arc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    savedGameIdRef.current = id;

    const accuracy =
      finalState.totalKeystrokes > 0
        ? Math.round(
            (finalState.correctKeystrokes / finalState.totalKeystrokes) * 1000
          ) / 10
        : 100;

    const session: ArcadeSessionResult = {
      id,
      difficulty: finalState.difficulty,
      language: finalState.language,
      score: finalState.score,
      wave: finalState.wave,
      maxCombo: finalState.maxCombo,
      wordsPopped: finalState.wordsPopped,
      accuracy,
      durationMs: Math.round(finalState.elapsedMs),
      createdAt: Date.now(),
    };

    saveArcadeSession(session).catch(() => {});
    enqueueSync({
      clientId: id,
      mode: "arcade",
      subMode: finalState.difficulty,
      language: finalState.language,
      wpm: 0,
      rawWpm: 0,
      accuracy,
      consistency: 100,
      arcadeScore: finalState.score,
      arcadeWave: finalState.wave,
      durationMs: Math.round(finalState.elapsedMs),
    }).catch(() => {});
  }, []);

  const startGame = useCallback(
    (nextDiff: ArcadeDifficulty = difficulty, nextLang: LanguageCode = language) => {
      savedGameIdRef.current = null;
      const fresh = {
        ...createInitialArcadeState(nextDiff, nextLang),
        status: "playing" as const,
      };
      stateRef.current = fresh;
      setGameState(fresh);
      setParticles([]);
      setFloatingTexts([]);
      setMobileInput("");
      lastFrameRef.current = null;
    },
    [difficulty, language]
  );

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev.status === "playing") {
        const next: ArcadeGameState = { ...prev, status: "paused" };
        stateRef.current = next;
        return next;
      }
      if (prev.status === "paused") {
        lastFrameRef.current = null;
        const next: ArcadeGameState = { ...prev, status: "playing" };
        stateRef.current = next;
        return next;
      }
      return prev;
    });
  }, []);

  const handleChar = useCallback(
    (rawChar: string) => {
      const current = stateRef.current;
      if (current.status !== "playing") return;

      const res = processArcadeChar(current, rawChar);
      stateRef.current = res.state;
      setGameState(res.state);

      if (!res.matched) {
        playError();
        return;
      }

      if (res.popped.length > 0) {
        playBubblePop();
        if (res.state.combo >= 3) {
          playCombo(res.state.combo);
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("bubble:spawn", {
              detail: { count: res.popped.length },
            })
          );
        }

        res.popped.forEach((b, idx) => {
          const vis = getBubbleVisuals(b.kind, false);
          const label =
            idx === 0
              ? `+${res.pointsEarned}${res.state.combo >= 3 ? ` (${res.state.combo}x)` : ""}`
              : undefined;
          spawnBurst(b.x, b.y, vis.particle, label);
        });
      } else {
        playKeyClick();
      }
    },
    [spawnBurst]
  );

  // Smooth requestAnimationFrame loop
  useEffect(() => {
    if (gameState.status !== "playing") {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      // Clamp dtMs to 50ms so tab switching never teleports bubbles
      const dtMs = Math.min(50, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;

      const prevState = stateRef.current;
      const nextState = stepArcadeState(prevState, dtMs);
      stateRef.current = nextState;
      setGameState(nextState);

      if (prevState.lives > nextState.lives) {
        playError();
      }

      // Animate particles & floating texts
      const dtSec = dtMs / 1000;
      setParticles((prev) =>
        prev.length === 0
          ? prev
          : prev
              .map((p) => ({
                ...p,
                x: p.x + p.vx * dtSec,
                y: p.y + p.vy * dtSec,
                alpha: p.alpha - dtSec * 2.2,
              }))
              .filter((p) => p.alpha > 0)
      );
      setFloatingTexts((prev) =>
        prev.length === 0
          ? prev
          : prev
              .map((ft) => ({
                ...ft,
                y: ft.y + dtSec * 0.12,
                alpha: ft.alpha - dtSec * 1.1,
              }))
              .filter((ft) => ft.alpha > 0)
      );

      if (nextState.status === "gameover") {
        playFinish();
        persistGameOver(nextState);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [gameState.status, persistGameOver]);

  // Desktop global keyboard handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === "Escape") {
        if (stateRef.current.status === "playing") {
          e.preventDefault();
          const unlocked = unlockArcadeBubble(stateRef.current);
          stateRef.current = unlocked;
          setGameState(unlocked);
        }
        return;
      }

      if (e.key === "Tab") {
        const active = document.activeElement;
        const isInteractive =
          active !== null &&
          active !== mobileInputRef.current &&
          (active.tagName === "A" ||
            active.tagName === "BUTTON" ||
            active.tagName === "TEXTAREA" ||
            active.tagName === "SELECT" ||
            active.tagName === "INPUT");
        if (isInteractive) return;
        e.preventDefault();
        lastTabPressAtRef.current = Date.now();
        return;
      }

      if (
        e.key === "Enter" &&
        lastTabPressAtRef.current > 0 &&
        Date.now() - lastTabPressAtRef.current <= 1200
      ) {
        e.preventDefault();
        lastTabPressAtRef.current = 0;
        startGame(stateRef.current.difficulty, stateRef.current.language);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "r") {
        e.preventDefault();
        startGame(stateRef.current.difficulty, stateRef.current.language);
        return;
      }

      if (isInputFocused) return;

      if (e.altKey && e.code === "Space") {
        if (
          stateRef.current.status === "playing" ||
          stateRef.current.status === "paused"
        ) {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (
        e.key === "Enter" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (stateRef.current.status === "idle" ||
          stateRef.current.status === "gameover")
      ) {
        e.preventDefault();
        startGame(stateRef.current.difficulty, stateRef.current.language);
        return;
      }

      if (stateRef.current.status !== "playing") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key.length === 1 && e.key !== " ") {
        e.preventDefault();
        handleChar(e.key);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleChar, startGame, togglePause]);

  // Auto-pause when tab becomes hidden during active play
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && stateRef.current.status === "playing") {
        const paused = { ...stateRef.current, status: "paused" as const };
        stateRef.current = paused;
        setGameState(paused);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const handleMobileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (isComposingRef.current) {
      setMobileInput(val);
      return;
    }
    const normalized = val.normalize("NFC");
    for (const ch of normalized) {
      if (ch.trim()) {
        handleChar(ch);
      }
    }
    setMobileInput("");
  };

  const handleMobileCompositionEnd = (
    e: React.CompositionEvent<HTMLInputElement>
  ) => {
    isComposingRef.current = false;
    const raw = e.currentTarget.value;
    if (!raw) return;
    e.currentTarget.value = "";
    const normalized = raw.normalize("NFC");
    for (const ch of normalized) {
      if (ch.trim()) {
        handleChar(ch);
      }
    }
    setMobileInput("");
  };

  const accuracy =
    gameState.totalKeystrokes > 0
      ? Math.round(
          (gameState.correctKeystrokes / gameState.totalKeystrokes) * 1000
        ) / 10
      : 100;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4">
      {/* Top Controls & HUD */}
      <div
        className="rounded-2xl border p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-card)",
        }}
      >
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div>
            <div className="text-[11px] uppercase" style={{ color: "var(--text-muted)" }}>
              {tr(t, "arcade.score", "Score")}
            </div>
            <div className="text-xl font-bold font-mono" style={{ color: "var(--accent)" }}>
              {gameState.score}
            </div>
          </div>

          <div>
            <div className="text-[11px] uppercase" style={{ color: "var(--text-muted)" }}>
              {tr(t, "arcade.wave", "Wave")}
            </div>
            <div className="text-xl font-bold font-mono">{gameState.wave}</div>
          </div>

          <div>
            <div className="text-[11px] uppercase" style={{ color: "var(--text-muted)" }}>
              {tr(t, "arcade.combo", "Combo")}
            </div>
            <div className="text-xl font-bold font-mono text-amber-400">
              {gameState.combo}x
            </div>
          </div>

          <div
            className="flex items-center gap-1"
            aria-label={`Lives: ${gameState.lives} / ${gameState.maxLives}`}
          >
            {Array.from({ length: gameState.maxLives }).map((_, idx) => (
              <Heart
                key={idx}
                className="w-5 h-5 transition-all"
                fill={idx < gameState.lives ? "#f43f5e" : "transparent"}
                color={idx < gameState.lives ? "#f43f5e" : "var(--text-muted)"}
              />
            ))}
          </div>
        </div>

        {/* Active Power-ups & Settings */}
        <div className="flex flex-wrap items-center gap-2">
          {gameState.slowMoMs > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-500/20 text-sky-300 border border-sky-400/40">
              <Snowflake className="w-3.5 h-3.5" />
              Ice {(gameState.slowMoMs / 1000).toFixed(1)}s
            </span>
          )}
          {gameState.doubleScoreMs > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-400/40">
              <Zap className="w-3.5 h-3.5" />
              2x {(gameState.doubleScoreMs / 1000).toFixed(1)}s
            </span>
          )}

          {gameState.status !== "playing" && gameState.status !== "paused" && (
            <>
              <div className="flex items-center gap-1 rounded-xl border p-0.5" style={{ borderColor: "var(--border-card)" }}>
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setDifficulty(d.id);
                      setGameState(createInitialArcadeState(d.id, language));
                    }}
                    className="px-2 py-1 rounded-lg text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        difficulty === d.id ? "var(--accent)" : "transparent",
                      color:
                        difficulty === d.id ? "#ffffff" : "var(--text-secondary)",
                    }}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-xl border p-0.5" style={{ borderColor: "var(--border-card)" }}>
                {LANGUAGES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setLanguage(l.id);
                      setGameState(createInitialArcadeState(difficulty, l.id));
                    }}
                    className="px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor:
                        language === l.id ? "var(--bg-card-strong)" : "transparent",
                      color:
                        language === l.id ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {(gameState.status === "playing" || gameState.status === "paused") && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePause();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
                style={{
                  borderColor: "var(--border-card)",
                  backgroundColor: "var(--bg-card-strong)",
                }}
              >
                {gameState.status === "paused" ? (
                  <>
                    <Play className="w-3.5 h-3.5" /> {tr(t, "arcade.resume", "Resume")}
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" /> {tr(t, "arcade.pause", "Pause")}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  startGame(gameState.difficulty, gameState.language);
                }}
                title="Alt + R / Tab + Enter"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
                style={{
                  borderColor: "var(--border-card)",
                  backgroundColor: "var(--bg-card-strong)",
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {tr(t, "arcade.restart", "Restart")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Playfield */}
      <div
        onClick={() => mobileInputRef.current?.focus()}
        className="relative w-full h-[min(460px,52dvh)] sm:h-[500px] rounded-3xl border overflow-hidden shadow-xl backdrop-blur-md select-none"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: "var(--border-card)",
        }}
      >
        {/* Top Danger Line */}
        <div
          className="absolute top-0 left-0 right-0 h-1 opacity-70"
          style={{
            background:
              "linear-gradient(90deg, transparent, var(--error), transparent)",
          }}
        />

        {/* Floating Bubbles */}
        {gameState.bubbles.map((bubble) => {
          const isLocked = gameState.lockedBubbleId === bubble.id;
          const visuals = getBubbleVisuals(bubble.kind, isLocked);
          const typed = bubble.word.slice(0, bubble.typedCount);
          const remaining = bubble.word.slice(bubble.typedCount);

          return (
            <div
              key={bubble.id}
              className={`absolute -translate-x-1/2 translate-y-1/2 rounded-full border px-3.5 py-2 flex items-center gap-1.5 backdrop-blur-sm transition-transform duration-75 ${visuals.ring}`}
              style={{
                left: `${bubble.x * 100}%`,
                bottom: `${bubble.y * 100}%`,
                background: visuals.bg,
                borderColor: visuals.border,
              }}
            >
              {bubble.kind === "ice" && (
                <Snowflake className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              )}
              {bubble.kind === "gold" && (
                <Star className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              {bubble.kind === "bomb" && (
                <Bomb className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              )}

              <span className="font-mono text-sm sm:text-base font-bold tracking-wide whitespace-nowrap">
                <span style={{ color: "var(--success)" }}>{typed}</span>
                <span style={{ color: "var(--text-primary)" }}>{remaining}</span>
              </span>
            </div>
          );
        })}

        {/* Particle Bursts */}
        {particles.map((p) => (
          <span
            key={p.id}
            className="absolute rounded-full pointer-events-none"
            style={{
              left: `${p.x * 100}%`,
              bottom: `${p.y * 100}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              opacity: p.alpha,
            }}
          />
        ))}

        {/* Floating Score Popups */}
        {floatingTexts.map((ft) => (
          <span
            key={ft.id}
            className="absolute -translate-x-1/2 font-mono text-sm font-extrabold pointer-events-none"
            style={{
              left: `${ft.x * 100}%`,
              bottom: `${ft.y * 100}%`,
              color: ft.color,
              opacity: ft.alpha,
            }}
          >
            {ft.text}
          </span>
        ))}

        {/* Idle Overlay */}
        {gameState.status === "idle" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/25 backdrop-blur-xs gap-4">
            <Sparkles className="w-10 h-10" style={{ color: "var(--accent)" }} />
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: "var(--text-primary)" }}>
                {tr(t, "arcade.title", "Bubble-Pop Arcade")}
              </h1>
              <p className="text-sm mt-1 max-w-md" style={{ color: "var(--text-secondary)" }}>
                Type words before bubbles reach the top! Press <kbd className="px-1.5 py-0.5 rounded border text-xs" style={{ borderColor: "var(--border-card)" }}>Esc</kbd> to unlock a target.
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startGame();
              }}
              className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <Play className="w-4 h-4" />
              {tr(t, "arcade.start", "Start Game")}
            </button>
          </div>
        )}

        {/* Paused Overlay */}
        {gameState.status === "paused" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-sm gap-4">
            <div className="text-2xl font-bold text-white">Paused</div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePause();
              }}
              className="inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <Play className="w-4 h-4" /> Resume
            </button>
          </div>
        )}

        {/* Game Over Overlay */}
        {gameState.status === "gameover" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-black/55 backdrop-blur-md text-center gap-4">
            <Trophy className="w-10 h-10 text-amber-400" />
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              {tr(t, "arcade.gameOver", "Game Over")}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-lg">
              <div className="rounded-xl p-3 bg-white/10">
                <div className="text-[11px] text-white/70">Score</div>
                <div className="text-xl font-bold text-sky-300">{gameState.score}</div>
              </div>
              <div className="rounded-xl p-3 bg-white/10">
                <div className="text-[11px] text-white/70">Wave</div>
                <div className="text-xl font-bold text-white">{gameState.wave}</div>
              </div>
              <div className="rounded-xl p-3 bg-white/10">
                <div className="text-[11px] text-white/70">Max Combo</div>
                <div className="text-xl font-bold text-amber-300">{gameState.maxCombo}x</div>
              </div>
              <div className="rounded-xl p-3 bg-white/10">
                <div className="text-[11px] text-white/70">Accuracy</div>
                <div className="text-xl font-bold text-emerald-300">{accuracy}%</div>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startGame();
              }}
              className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <RotateCcw className="w-4 h-4" />
              {tr(t, "arcade.playAgain", "Play Again")}
            </button>
          </div>
        )}
      </div>

      {/* Mobile / Touch Keyboard Input Bar */}
      <div className="flex items-center gap-2">
        <input
          ref={mobileInputRef}
          type="text"
          value={mobileInput}
          onChange={handleMobileInputChange}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={handleMobileCompositionEnd}
          onBlur={() => {
            isComposingRef.current = false;
          }}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="Tap here to type on mobile (desktop: type anywhere)..."
          className="w-full rounded-2xl border px-4 py-2.5 text-base outline-none"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-card)",
            color: "var(--text-primary)",
          }}
        />
        {gameState.lockedBubbleId && (
          <button
            type="button"
            onClick={() => {
              const unlocked = unlockArcadeBubble(stateRef.current);
              stateRef.current = unlocked;
              setGameState(unlocked);
            }}
            className="shrink-0 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--bg-card-strong)",
              borderColor: "var(--border-card)",
              color: "var(--text-secondary)",
            }}
          >
            Unlock
          </button>
        )}
      </div>
    </div>
  );
}
