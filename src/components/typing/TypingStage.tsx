"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Flame,
  Ghost,
  Keyboard,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  buildWpmTimeline,
  calculateMetrics,
  generateCodeLines,
  generateMoreTimeWords,
  generateText,
  pickQuote,
} from "@/lib/typing/engine";
import { getDailySeed } from "@/lib/typing/prng";
import {
  playBubblePop,
  playCombo,
  playError,
  playFinish,
  playKeyClick,
} from "@/lib/audio/soundEngine";
import {
  enqueueSync,
  getKeyStats,
  getTypingSessions,
  mergeKeyStats,
  saveTypingSession,
} from "@/lib/storage/db";
import type {
  CodeLanguage,
  KeyPerformance,
  KeystrokeSample,
  LanguageCode,
  TimeOption,
  TypingConfig,
  TypingMode,
  TypingSessionResult,
  WordCountOption,
} from "@/types/typing";
import { VirtualKeyboard } from "./VirtualKeyboard";
import { ResultsView } from "./ResultsView";

function tr(t: (key: string) => string, key: string, fallback: string): string {
  try {
    const val = t(key);
    return val && val !== key ? val : fallback;
  } catch {
    return fallback;
  }
}

const MODES: { id: TypingMode; label: string }[] = [
  { id: "time", label: "Time" },
  { id: "words", label: "Words" },
  { id: "quotes", label: "Quotes" },
  { id: "zen", label: "Zen" },
  { id: "custom", label: "Custom" },
  { id: "code", label: "Code" },
  { id: "weak-keys", label: "Weak Keys" },
  { id: "daily", label: "Daily" },
];

const TIME_OPTIONS: TimeOption[] = [15, 30, 60, 120];
const WORD_OPTIONS: WordCountOption[] = [10, 25, 50, 100];
const LANGUAGES: { id: LanguageCode; label: string }[] = [
  { id: "de", label: "DE" },
  { id: "en", label: "EN" },
  { id: "fr", label: "FR" },
];
const CODE_LANGUAGES: { id: CodeLanguage; label: string }[] = [
  { id: "javascript", label: "JS" },
  { id: "python", label: "Python" },
  { id: "html-css", label: "HTML/CSS" },
  { id: "bash", label: "Bash" },
];

const MODE_I18N_KEY: Record<TypingMode, string> = {
  time: "typing.time",
  words: "typing.words",
  quotes: "typing.quotes",
  zen: "typing.zen",
  custom: "typing.custom",
  code: "typing.code",
  "weak-keys": "typing.weakKeys",
  daily: "typing.daily",
};

interface CodeMeta {
  title: string;
  lines: string[][];
}

function buildSessionContent(cfg: TypingConfig): {
  words: string[];
  codeMeta: CodeMeta | null;
} {
  if (cfg.mode === "code") {
    const meta = generateCodeLines(cfg.codeLanguage ?? "javascript", cfg.seed);
    return { words: meta.lines.flat(), codeMeta: meta };
  }
  return { words: generateText(cfg), codeMeta: null };
}

function getSubModeKey(cfg: TypingConfig): { subMode: string; langKey: string } {
  const subMode =
    cfg.mode === "time"
      ? String(cfg.timeLimit)
      : cfg.mode === "words"
        ? String(cfg.wordCount)
        : cfg.mode === "code"
          ? cfg.codeLanguage ?? "javascript"
          : cfg.mode;
  const langKey =
    cfg.mode === "code" ? cfg.codeLanguage ?? "javascript" : cfg.language;
  return { subMode, langKey };
}

export function TypingStage() {
  const { locale, t } = useI18n();
  const searchParams = useSearchParams();

  const rawMode = searchParams.get("mode") as TypingMode | null;
  const initialMode: TypingMode =
    rawMode && MODES.some((m) => m.id === rawMode) ? rawMode : "time";

  const rawLang = searchParams.get("lang") as LanguageCode | null;
  const initialLang: LanguageCode =
    rawLang && ["de", "en", "fr"].includes(rawLang)
      ? rawLang
      : locale || "en";

  const rawSub = searchParams.get("sub");
  const parsedSubNum = rawSub ? Number(rawSub) : NaN;
  const initialTimeLimit: TimeOption =
    initialMode === "time" && TIME_OPTIONS.includes(parsedSubNum as TimeOption)
      ? (parsedSubNum as TimeOption)
      : 30;
  const initialWordCount: WordCountOption =
    (initialMode === "words" || initialMode === "weak-keys" || initialMode === "daily") &&
    WORD_OPTIONS.includes(parsedSubNum as WordCountOption)
      ? (parsedSubNum as WordCountOption)
      : 25;
  const initialCodeLang: CodeLanguage =
    initialMode === "code" && rawSub && CODE_LANGUAGES.some((c) => c.id === rawSub)
      ? (rawSub as CodeLanguage)
      : initialMode === "code" && rawLang && CODE_LANGUAGES.some((c) => c.id === (rawLang as string))
        ? (rawLang as unknown as CodeLanguage)
        : "javascript";

  const rawChallenge = searchParams.get("challenge");
  const challengeSeed =
    rawChallenge && rawChallenge.length <= 64 ? rawChallenge : undefined;

  const [config, setConfig] = useState<TypingConfig>(() => ({
    mode: initialMode,
    language: initialLang,
    codeLanguage: initialCodeLang,
    timeLimit: initialTimeLimit,
    wordCount: initialWordCount,
    punctuation: searchParams.get("p") === "1",
    numbers: searchParams.get("n") === "1",
    capitalization: searchParams.get("cap") === "1",
    strictMode: searchParams.get("strict") === "1",
    suddenDeath: searchParams.get("sd") === "1",
    customText: "Practice makes progress. Keep your rhythm smooth and steady.",
    weakKeys: [],
    seed: challengeSeed,
  }));

  const [showKeyboard, setShowKeyboard] = useState(false);
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const [customDraft, setCustomDraft] = useState(
    config.customText ?? "Practice makes progress. Keep your rhythm smooth and steady."
  );
  const [weakKeyDetails, setWeakKeyDetails] = useState<
    { key: string; errorPct: number }[]
  >([]);
  const [ghostPbWpm, setGhostPbWpm] = useState<number | null>(null);
  const [ghostMode, setGhostMode] = useState<"off" | "pb" | "custom">("off");
  const [ghostCustomWpm, setGhostCustomWpm] = useState<number>(60);
  const [ghostWpmDraft, setGhostWpmDraft] = useState<string>("60");
  const lastActiveGhostModeRef = useRef<"pb" | "custom">("pb");

  // Typing session state
  const initialContent = useMemo(() => buildSessionContent(config), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [words, setWords] = useState<string[]>(initialContent.words);
  const [codeMeta, setCodeMeta] = useState<CodeMeta | null>(initialContent.codeMeta);
  const [wordIndex, setWordIndex] = useState(0);
  const [committedWords, setCommittedWords] = useState<string[]>([]);
  const [currentInput, setCurrentInput] = useState("");
  const [zenWords, setZenWords] = useState<string[]>([]);

  const [status, setStatus] = useState<"idle" | "running" | "finished">("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [liveWpm, setLiveWpm] = useState(0);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [result, setResult] = useState<TypingSessionResult | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);
  const committedInputRef = useRef("");
  const lastTabPressAtRef = useRef<number>(0);
  const startTimeRef = useRef<number | null>(null);
  const lastKeystrokeAtRef = useRef<number | null>(null);
  const telemetryRef = useRef<KeystrokeSample[]>([]);
  const keyStatsRef = useRef<Record<string, KeyPerformance>>({});
  const streakRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const committedWordsRef = useRef(committedWords);
  const currentInputRef = useRef(currentInput);
  const zenWordsRef = useRef(zenWords);

  const quoteAuthor = useMemo(() => {
    if (config.mode !== "quotes") return null;
    return pickQuote(config.language, config.seed).author;
  }, [config.mode, config.language, config.seed]);

  const resetSession = useCallback(
    (nextConfig: TypingConfig = config, preserveWords = false) => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (!preserveWords) {
        const content = buildSessionContent(nextConfig);
        setWords(content.words);
        setCodeMeta(content.codeMeta);
      }
      setWordIndex(0);
      setCommittedWords([]);
      setCurrentInput("");
      setZenWords([]);
      setStatus("idle");
      setElapsedMs(0);
      setLiveWpm(0);
      setResult(null);
      committedInputRef.current = "";
      isComposingRef.current = false;
      startTimeRef.current = null;
      lastKeystrokeAtRef.current = null;
      telemetryRef.current = [];
      keyStatsRef.current = {};
      streakRef.current = 0;
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }

      setTimeout(() => {
        inputRef.current?.focus({ preventScroll: true });
      }, 20);
    },
    [config]
  );

  // Restore saved Ghost preferences on client (default remains "off")
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const savedMode = window.localStorage.getItem("bt_ghost_mode");
        const savedWpm = Number(window.localStorage.getItem("bt_ghost_wpm"));
        if (Number.isFinite(savedWpm) && savedWpm >= 10 && savedWpm <= 250) {
          const clamped = Math.round(savedWpm);
          setGhostCustomWpm(clamped);
          setGhostWpmDraft(String(clamped));
        }
        if (savedMode === "pb" || savedMode === "custom") {
          lastActiveGhostModeRef.current = savedMode;
          setGhostMode(savedMode);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateGhostMode = useCallback((next: "off" | "pb" | "custom") => {
    setGhostMode(next);
    if (next === "pb" || next === "custom") {
      lastActiveGhostModeRef.current = next;
    }
    try {
      window.localStorage.setItem("bt_ghost_mode", next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const commitGhostCustomWpm = useCallback((raw: string) => {
    const parsed = Number(raw);
    const clamped = Number.isFinite(parsed)
      ? Math.max(10, Math.min(250, Math.round(parsed)))
      : 60;
    setGhostCustomWpm(clamped);
    setGhostWpmDraft(String(clamped));
    try {
      window.localStorage.setItem("bt_ghost_wpm", String(clamped));
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Load Ghost PB WPM only when Ghost PB mode is enabled
  useEffect(() => {
    if (config.mode === "zen" || ghostMode !== "pb") return;
    let cancelled = false;
    const { subMode, langKey } = getSubModeKey(config);
    getTypingSessions()
      .then((sessions) => {
        if (cancelled) return;
        let best = 0;
        for (const s of sessions) {
          if (
            s.mode === config.mode &&
            s.subMode === subMode &&
            String(s.language) === String(langKey) &&
            s.wpm > best
          ) {
            best = s.wpm;
          }
        }
        setGhostPbWpm(best > 0 ? best : null);
      })
      .catch(() => {
        if (!cancelled) setGhostPbWpm(null);
      });
    return () => {
      cancelled = true;
    };
  }, [config, result, ghostMode]);

  // Load weak keys from IndexedDB when switching to weak-keys mode
  useEffect(() => {
    if (config.mode !== "weak-keys") return;
    let cancelled = false;
    getKeyStats()
      .then((stats) => {
        if (cancelled) return;
        const sortedStats = [...stats]
          .filter((s) => s.hits + s.misses >= 3 && s.misses > 0)
          .sort(
            (a, b) =>
              b.misses / (b.hits + b.misses) - a.misses / (a.hits + a.misses)
          )
          .slice(0, 5);

        const details = sortedStats.map((s) => ({
          key: s.key,
          errorPct: Math.round((s.misses / (s.hits + s.misses)) * 100),
        }));
        setWeakKeyDetails(details);

        const sorted = sortedStats.map((s) => s.key);
        setConfig((prev) => {
          const nextConfig: TypingConfig = {
            ...prev,
            weakKeys: sorted,
          };
          queueMicrotask(() => {
            if (!cancelled) {
              setWords(generateText(nextConfig));
            }
          });
          return nextConfig;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [config.mode]);

  const updateConfig = useCallback(
    (patch: Partial<TypingConfig>) => {
      const nextConfig: TypingConfig = {
        ...config,
        ...patch,
        seed: patch.seed !== undefined ? patch.seed : undefined,
      };
      setConfig(nextConfig);
      if (
        patch.mode !== undefined ||
        patch.language !== undefined ||
        patch.codeLanguage !== undefined ||
        patch.timeLimit !== undefined ||
        patch.wordCount !== undefined ||
        patch.punctuation !== undefined ||
        patch.numbers !== undefined ||
        patch.capitalization !== undefined ||
        patch.customText !== undefined ||
        patch.seed !== undefined
      ) {
        resetSession(nextConfig);
      }
    },
    [config, resetSession]
  );

  const finishSession = useCallback(
    (
      finalCommitted: string[],
      finalCurrent: string,
      finalZen: string[],
      failedSuddenDeath = false
    ) => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }

      const now = performance.now();
      const durationMs =
        startTimeRef.current !== null
          ? Math.max(200, Math.round(now - startTimeRef.current))
          : 1000;

      let correctChars = 0;
      let incorrectChars = 0;
      let extraChars = 0;
      let missedChars = 0;

      if (config.mode === "zen") {
        const allZen = [...finalZen, ...(finalCurrent ? [finalCurrent] : [])];
        const joined = allZen.join(" ");
        correctChars = joined.length;
      } else {
        const allTyped = [...finalCommitted];
        if (finalCurrent.length > 0 || allTyped.length <= wordIndex) {
          allTyped[wordIndex] = finalCurrent;
        }

        allTyped.forEach((typed, idx) => {
          const target = words[idx];
          if (target === undefined) return;
          const minLen = Math.min(typed.length, target.length);
          for (let i = 0; i < minLen; i++) {
            if (typed[i] === target[i]) {
              correctChars += 1;
            } else {
              incorrectChars += 1;
            }
          }
          if (typed.length > target.length) {
            extraChars += typed.length - target.length;
          } else if (idx < allTyped.length - 1 && typed.length < target.length) {
            missedChars += target.length - typed.length;
          }
          // Count space between words as 1 correct char if not the last word
          if (idx < finalCommitted.length && idx < words.length - 1) {
            correctChars += 1;
          }
        });
      }

      const totalTypedChars = correctChars + incorrectChars + extraChars;
      const timeline = buildWpmTimeline(telemetryRef.current, durationMs);
      const perSecondWpms = timeline.map((pt) => pt.wpm);
      const metrics = calculateMetrics({
        correctChars,
        totalTypedChars,
        durationMs,
        perSecondWpms,
      });

      const subMode =
        config.mode === "time"
          ? String(config.timeLimit)
          : config.mode === "words"
            ? String(config.wordCount)
            : config.mode === "code"
              ? config.codeLanguage ?? "javascript"
              : config.mode;

      const sessionResult: TypingSessionResult = {
        id:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `bt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        mode: config.mode,
        subMode,
        language:
          config.mode === "code"
            ? config.codeLanguage ?? "javascript"
            : config.language,
        wpm: metrics.wpm,
        rawWpm: metrics.rawWpm,
        accuracy: metrics.accuracy,
        consistency: metrics.consistency,
        correctChars,
        incorrectChars,
        extraChars,
        missedChars,
        durationMs,
        timeline,
        keyStats: { ...keyStatsRef.current },
        telemetry: [...telemetryRef.current],
        seed:
          config.seed ??
          (config.mode === "daily"
            ? `daily-${config.language}-${getDailySeed()}`
            : undefined),
        isDaily: config.mode === "daily",
        failedSuddenDeath,
        createdAt: Date.now(),
      };

      setStatus("finished");
      setResult(sessionResult);
      playFinish();

      saveTypingSession(sessionResult).catch(() => {});
      mergeKeyStats(keyStatsRef.current).catch(() => {});
      enqueueSync({
        clientId: sessionResult.id,
        mode: sessionResult.mode,
        subMode: sessionResult.subMode,
        language: sessionResult.language,
        wpm: sessionResult.wpm,
        rawWpm: sessionResult.rawWpm,
        accuracy: sessionResult.accuracy,
        consistency: sessionResult.consistency,
        durationMs: sessionResult.durationMs,
        seed: sessionResult.seed,
        isDaily: sessionResult.isDaily,
        telemetry: sessionResult.telemetry,
      })
        .then(() => {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("sync:queued"));
          }
        })
        .catch(() => {});
    },
    [config, wordIndex, words]
  );

  const finishSessionRef = useRef(finishSession);
  const resetSessionRef = useRef(resetSession);
  const configRef = useRef(config);
  const updateConfigRef = useRef(updateConfig);
  const statusRef = useRef(status);
  const showCustomEditorRef = useRef(showCustomEditor);

  useEffect(() => {
    committedWordsRef.current = committedWords;
    currentInputRef.current = currentInput;
    zenWordsRef.current = zenWords;
    finishSessionRef.current = finishSession;
    resetSessionRef.current = resetSession;
    configRef.current = config;
    updateConfigRef.current = updateConfig;
    statusRef.current = status;
    showCustomEditorRef.current = showCustomEditor;
  }, [
    committedWords,
    currentInput,
    zenWords,
    finishSession,
    resetSession,
    config,
    updateConfig,
    status,
    showCustomEditor,
  ]);

  // Auto-focus typing input immediately on initial page load
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (!document.querySelector('[role="dialog"]')) {
        inputRef.current?.focus({ preventScroll: true });
      }
    }, 30);
    return () => window.clearTimeout(id);
  }, []);

  // Global Tab + Enter quick restart, Alt+key shortcuts & type-to-focus
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (typeof e.getModifierState === "function") {
        setCapsLockOn(e.getModifierState("CapsLock"));
      }

      if (e.key === "Tab") {
        const active = document.activeElement;
        const isInteractiveNonTyping =
          active !== null &&
          active !== inputRef.current &&
          (active.tagName === "A" ||
            active.tagName === "BUTTON" ||
            active.tagName === "TEXTAREA" ||
            active.tagName === "SELECT" ||
            active.tagName === "INPUT");
        if (
          document.querySelector('[role="dialog"]') ||
          showCustomEditorRef.current ||
          isInteractiveNonTyping
        ) {
          return;
        }
        if (
          active === inputRef.current ||
          active === document.body ||
          statusRef.current === "finished"
        ) {
          e.preventDefault();
          lastTabPressAtRef.current = Date.now();
        }
        return;
      }
      if (
        e.key === "Enter" &&
        lastTabPressAtRef.current > 0 &&
        Date.now() - lastTabPressAtRef.current <= 1200
      ) {
        e.preventDefault();
        lastTabPressAtRef.current = 0;
        resetSessionRef.current();
        return;
      }
      if (e.key === "Escape") {
        if (!document.querySelector('[role="dialog"]')) {
          inputRef.current?.focus({ preventScroll: true });
        }
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "c") {
          e.preventDefault();
          updateConfigRef.current({
            capitalization: !configRef.current.capitalization,
          });
        } else if (key === "p") {
          e.preventDefault();
          updateConfigRef.current({
            punctuation: !configRef.current.punctuation,
          });
        } else if (key === "n") {
          e.preventDefault();
          updateConfigRef.current({
            numbers: !configRef.current.numbers,
          });
        } else if (key === "k") {
          e.preventDefault();
          setShowKeyboard((prev) => !prev);
        } else if (key === "g") {
          e.preventDefault();
          setGhostMode((prev) => {
            const next = prev === "off" ? lastActiveGhostModeRef.current : "off";
            try {
              window.localStorage.setItem("bt_ghost_mode", next);
            } catch {
              // Ignore storage errors
            }
            return next;
          });
        }
        return;
      }

      // Type-to-focus: if user starts typing anywhere outside inputs/modals, focus typing box
      if (
        statusRef.current !== "finished" &&
        !showCustomEditorRef.current &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !document.querySelector('[role="dialog"]') &&
        (e.key.length === 1 || e.key === "Backspace")
      ) {
        const active = document.activeElement as HTMLElement | null;
        const isEditable =
          active?.tagName === "INPUT" ||
          active?.tagName === "TEXTAREA" ||
          active?.tagName === "SELECT" ||
          active?.isContentEditable;
        if (!isEditable && inputRef.current && active !== inputRef.current) {
          inputRef.current.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, []);

  // Timer interval for running session
  useEffect(() => {
    if (status !== "running") return;

    timerRef.current = window.setInterval(() => {
      if (startTimeRef.current === null) return;
      const now = performance.now();
      const elapsed = now - startTimeRef.current;
      setElapsedMs(elapsed);

      const okCount = telemetryRef.current.filter((s) => s.ok).length;
      const mins = Math.max(0.01, elapsed / 60000);
      setLiveWpm(Math.round(okCount / 5 / mins));

      if (config.mode === "time" && elapsed >= config.timeLimit * 1000) {
        finishSessionRef.current(
          committedWordsRef.current,
          currentInputRef.current,
          zenWordsRef.current,
          false
        );
      }
    }, 100);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [status, config.mode, config.timeLimit]);

  // Keep active line scrolled smoothly inside the typing viewport only
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (config.mode === "zen") {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
      return;
    }

    if (wordIndex === 0) {
      container.scrollTop = 0;
      return;
    }

    const activeEl = activeWordRef.current;
    if (!activeEl) return;

    const containerRect = container.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    const relativeTop = activeRect.top - containerRect.top + container.scrollTop;
    const targetTop = Math.max(0, relativeTop - 52);

    container.scrollTo({
      top: targetTop,
      behavior: "smooth",
    });
  }, [wordIndex, zenWords.length, config.mode]);

  const recordKeystroke = (expectedChar: string | undefined, typedChar: string) => {
    const now = performance.now();
    if (startTimeRef.current === null) {
      startTimeRef.current = now;
      setStatus("running");
    }

    const tOffset = Math.max(0, Math.round(now - startTimeRef.current));
    const latency =
      lastKeystrokeAtRef.current !== null
        ? Math.min(2000, Math.round(now - lastKeystrokeAtRef.current))
        : 0;
    lastKeystrokeAtRef.current = now;

    const ok = expectedChar !== undefined ? typedChar === expectedChar : true;
    telemetryRef.current.push({ t: tOffset, ok });

    const statKey = (expectedChar ?? typedChar).toLowerCase();
    if (statKey) {
      const prev = keyStatsRef.current[statKey] ?? {
        hits: 0,
        misses: 0,
        totalLatencyMs: 0,
      };
      keyStatsRef.current[statKey] = {
        hits: prev.hits + (ok ? 1 : 0),
        misses: prev.misses + (ok ? 0 : 1),
        totalLatencyMs: prev.totalLatencyMs + latency,
      };
    }

    if (ok) {
      streakRef.current += 1;
      playKeyClick();
      if (streakRef.current > 0 && streakRef.current % 25 === 0) {
        playCombo(Math.floor(streakRef.current / 25));
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("bubble:spawn", { detail: { count: 1 } })
        );
      }
    } else {
      streakRef.current = 0;
      playError();
    }

    return ok;
  };

  const processInputValue = (rawVal: string) => {
    if (status === "finished") return;

    const nextVal = rawVal.normalize("NFC");
    const prevCommitted = committedInputRef.current;

    let commonPrefix = 0;
    const maxPrefix = Math.min(prevCommitted.length, nextVal.length);
    while (
      commonPrefix < maxPrefix &&
      prevCommitted[commonPrefix] === nextVal[commonPrefix]
    ) {
      commonPrefix += 1;
    }

    // Zen mode: free typing
    if (config.mode === "zen") {
      if (nextVal.endsWith(" ")) {
        const addedBeforeSpace = nextVal.slice(commonPrefix, -1);
        for (const ch of addedBeforeSpace) {
          recordKeystroke(undefined, ch);
        }
        const word = nextVal.trim();
        if (word.length > 0) {
          recordKeystroke(" ", " ");
          setZenWords((prev) => [...prev, word]);
          playBubblePop();
        }
        committedInputRef.current = "";
        setCurrentInput("");
        return;
      }
      const added = nextVal.slice(commonPrefix);
      for (const ch of added) {
        recordKeystroke(undefined, ch);
      }
      committedInputRef.current = nextVal;
      setCurrentInput(nextVal);
      return;
    }

    const targetWord = words[wordIndex] ?? "";

    // Space commits current word
    if (nextVal.endsWith(" ")) {
      const wordTyped = nextVal.slice(0, -1);
      if (wordTyped.length === 0) {
        committedInputRef.current = "";
        setCurrentInput("");
        return;
      }

      if (config.strictMode && wordTyped !== targetWord) {
        playError();
        return;
      }

      const addedBeforeSpace = wordTyped.slice(commonPrefix);
      for (let i = 0; i < addedBeforeSpace.length; i++) {
        const charIdx = commonPrefix + i;
        const expected = targetWord[charIdx];
        const ok = recordKeystroke(expected, addedBeforeSpace[i]);
        if (!ok && config.suddenDeath) {
          committedInputRef.current = wordTyped;
          finishSession(committedWords, wordTyped, zenWords, true);
          return;
        }
      }

      const okSpace = recordKeystroke(" ", " ");
      if (!okSpace && config.suddenDeath) {
        committedInputRef.current = wordTyped;
        finishSession(committedWords, wordTyped, zenWords, true);
        return;
      }

      if (wordTyped === targetWord) {
        playBubblePop();
      }

      const nextCommitted = [...committedWords];
      nextCommitted[wordIndex] = wordTyped;
      setCommittedWords(nextCommitted);
      committedInputRef.current = "";
      setCurrentInput("");

      if (wordIndex + 1 >= words.length) {
        finishSession(nextCommitted, "", zenWords, false);
      } else {
        const nextIdx = wordIndex + 1;
        setWordIndex(nextIdx);
        if (config.mode === "time" && nextIdx >= words.length - 20) {
          setWords((prev) => [...prev, ...generateMoreTimeWords(config, 40)]);
        }
      }
      return;
    }

    // Newly composed/introduced characters
    const added = nextVal.slice(commonPrefix);
    if (added.length > 0) {
      for (let i = 0; i < added.length; i++) {
        const charIdx = commonPrefix + i;
        const expected = targetWord[charIdx];
        const ok = recordKeystroke(expected, added[i]);
        if (!ok && config.suddenDeath) {
          committedInputRef.current = nextVal;
          finishSession(committedWords, nextVal, zenWords, true);
          return;
        }
      }

      // Auto-finish on last word when exact match is reached
      if (
        wordIndex === words.length - 1 &&
        nextVal === targetWord
      ) {
        const nextCommitted = [...committedWords];
        nextCommitted[wordIndex] = nextVal;
        playBubblePop();
        committedInputRef.current = "";
        finishSession(nextCommitted, "", zenWords, false);
        return;
      }
    }

    committedInputRef.current = nextVal;
    setCurrentInput(nextVal);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (isComposingRef.current) {
      setCurrentInput(val);
      return;
    }
    processInputValue(val);
  };

  const handleCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleCompositionEnd = (
    e: React.CompositionEvent<HTMLInputElement>
  ) => {
    isComposingRef.current = false;
    processInputValue(e.currentTarget.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setActiveKey(e.key);
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }

    // Zen mode: Shift + Enter finishes session
    if (config.mode === "zen" && e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      finishSession(committedWords, currentInput, zenWords, false);
      return;
    }

    // Zen mode: Backspace steps back into previous zenWords when currentInput is empty
    if (
      config.mode === "zen" &&
      e.key === "Backspace" &&
      currentInput.length === 0 &&
      zenWords.length > 0
    ) {
      e.preventDefault();
      const prevWord = (zenWords[zenWords.length - 1] ?? "").normalize("NFC");
      setZenWords((prev) => prev.slice(0, -1));
      committedInputRef.current = prevWord;
      setCurrentInput(prevWord);
      return;
    }

    // Allow stepping back to previous word with Backspace when current input is empty
    if (
      e.key === "Backspace" &&
      currentInput.length === 0 &&
      wordIndex > 0 &&
      !config.strictMode &&
      config.mode !== "zen"
    ) {
      e.preventDefault();
      const prevIdx = wordIndex - 1;
      const prevWord = (committedWords[prevIdx] ?? "").normalize("NFC");
      setWordIndex(prevIdx);
      committedInputRef.current = prevWord;
      setCurrentInput(prevWord);
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setActiveKey(null);
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const expectedKey = useMemo(() => {
    if (config.mode === "zen") return null;
    const targetWord = words[wordIndex] ?? "";
    if (currentInput.length < targetWord.length) {
      return targetWord[currentInput.length];
    }
    return " ";
  }, [config.mode, words, wordIndex, currentInput]);

  const activeGhostWpm =
    config.mode === "zen" || ghostMode === "off"
      ? null
      : ghostMode === "pb"
        ? ghostPbWpm
        : ghostCustomWpm;
  const activeWeakKeyDetails = config.mode === "weak-keys" ? weakKeyDetails : [];

  const ghostPosition = (() => {
    if (status !== "running" || !activeGhostWpm || config.mode === "zen" || words.length === 0) {
      return null;
    }
    let remaining = Math.floor((activeGhostWpm * 5 * elapsedMs) / 60000);
    for (let wIdx = 0; wIdx < words.length; wIdx++) {
      const len = words[wIdx].length;
      if (remaining <= len) {
        return { wordIdx: wIdx, charIdx: remaining };
      }
      remaining -= len + 1;
    }
    const lastIdx = words.length - 1;
    return { wordIdx: lastIdx, charIdx: words[lastIdx].length };
  })();

  const timeRemaining = Math.max(
    0,
    Math.ceil((config.timeLimit * 1000 - elapsedMs) / 1000)
  );

  if (status === "finished" && result) {
    return (
      <ResultsView
        result={result}
        challengeModifiers={{
          punctuation: config.punctuation,
          numbers: config.numbers,
          capitalization: config.capitalization,
          strictMode: config.strictMode,
          suddenDeath: config.suddenDeath,
        }}
        onRestart={() => resetSession(config, false)}
        onRetrySame={() => resetSession(config, true)}
      />
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5">
      {/* Mode & Settings Bar */}
      <div
        className="rounded-2xl border p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2 backdrop-blur-md"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-card)",
        }}
      >
        {/* Mode Pills */}
        <div className="flex flex-wrap items-center gap-1">
          {MODES.map((m) => {
            const active = config.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updateConfig({ mode: m.id })}
                className="px-2.5 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent)" : "transparent",
                  color: active ? "#ffffff" : "var(--text-secondary)",
                }}
              >
                {tr(t, MODE_I18N_KEY[m.id], m.label)}
              </button>
            );
          })}
        </div>

        {/* Sub-options & Language */}
        <div className="flex flex-wrap items-center gap-1.5">
          {config.mode === "time" &&
            TIME_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => updateConfig({ timeLimit: sec })}
                className="px-2 py-1 rounded-lg text-xs font-mono cursor-pointer"
                style={{
                  backgroundColor:
                    config.timeLimit === sec
                      ? "var(--bg-card-strong)"
                      : "transparent",
                  color:
                    config.timeLimit === sec
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              >
                {sec}s
              </button>
            ))}

          {(config.mode === "words" ||
            config.mode === "daily" ||
            config.mode === "weak-keys") &&
            WORD_OPTIONS.map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => updateConfig({ wordCount: cnt })}
                className="px-2 py-1 rounded-lg text-xs font-mono cursor-pointer"
                style={{
                  backgroundColor:
                    config.wordCount === cnt
                      ? "var(--bg-card-strong)"
                      : "transparent",
                  color:
                    config.wordCount === cnt
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              >
                {cnt}
              </button>
            ))}

          <span className="h-4 w-px mx-1" style={{ backgroundColor: "var(--border-card)" }} />

          {config.mode === "code"
            ? CODE_LANGUAGES.map((cl) => (
                <button
                  key={cl.id}
                  type="button"
                  onClick={() => updateConfig({ codeLanguage: cl.id })}
                  className="px-2 py-1 rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor:
                      config.codeLanguage === cl.id
                        ? "var(--bg-card-strong)"
                        : "transparent",
                    color:
                      config.codeLanguage === cl.id
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  {cl.label}
                </button>
              ))
            : LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => updateConfig({ language: l.id })}
                  className="px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      config.language === l.id
                        ? "var(--bg-card-strong)"
                        : "transparent",
                    color:
                      config.language === l.id
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  {l.label}
                </button>
              ))}
        </div>
      </div>

      {/* Modifier Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {["time", "words", "weak-keys", "daily"].includes(config.mode) && (
            <>
              <button
                type="button"
                onClick={() =>
                  updateConfig({ punctuation: !config.punctuation })
                }
                className="px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
                style={{
                  borderColor: config.punctuation
                    ? "var(--accent)"
                    : "var(--border-card)",
                  color: config.punctuation
                    ? "var(--accent)"
                    : "var(--text-muted)",
                  backgroundColor: "var(--bg-card)",
                }}
              >
                @ {tr(t, "typing.punctuation", "Punctuation")}
              </button>
              <button
                type="button"
                onClick={() => updateConfig({ numbers: !config.numbers })}
                title="Alt + N"
                className="px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
                style={{
                  borderColor: config.numbers
                    ? "var(--accent)"
                    : "var(--border-card)",
                  color: config.numbers
                    ? "var(--accent)"
                    : "var(--text-muted)",
                  backgroundColor: "var(--bg-card)",
                }}
              >
                # {t("typing.numbers")}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateConfig({ capitalization: !config.capitalization })
                }
                title="Alt + C"
                className="px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
                style={{
                  borderColor: config.capitalization
                    ? "var(--accent)"
                    : "var(--border-card)",
                  color: config.capitalization
                    ? "var(--accent)"
                    : "var(--text-muted)",
                  backgroundColor: "var(--bg-card)",
                }}
              >
                Aa {t("typing.capitalization")}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => updateConfig({ strictMode: !config.strictMode })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
            style={{
              borderColor: config.strictMode
                ? "var(--accent)"
                : "var(--border-card)",
              color: config.strictMode ? "var(--accent)" : "var(--text-muted)",
              backgroundColor: "var(--bg-card)",
            }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {tr(t, "typing.strict", "Strict")}
          </button>

          <button
            type="button"
            onClick={() => updateConfig({ suddenDeath: !config.suddenDeath })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
            style={{
              borderColor: config.suddenDeath
                ? "var(--error)"
                : "var(--border-card)",
              color: config.suddenDeath ? "var(--error)" : "var(--text-muted)",
              backgroundColor: "var(--bg-card)",
            }}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {tr(t, "typing.suddenDeath", "Sudden Death")}
          </button>

          {config.mode === "custom" && (
            <button
              type="button"
              onClick={() => setShowCustomEditor((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                borderColor: "var(--accent)",
                color: "var(--accent)",
                backgroundColor: "var(--bg-card)",
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {tr(t, "typing.editCustom", "Edit Custom Text")}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {config.mode !== "zen" &&
            (ghostMode === "off" ? (
              <button
                type="button"
                onClick={() => updateGhostMode(lastActiveGhostModeRef.current)}
                aria-pressed={false}
                title="Alt + G"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors"
                style={{
                  borderColor: "var(--border-card)",
                  color: "var(--text-muted)",
                  backgroundColor: "var(--bg-card)",
                }}
              >
                <Ghost className="w-3.5 h-3.5" />
                {tr(t, "typing.ghostOff", "Ghost")}
              </button>
            ) : (
              <div
                className="inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-xs"
                style={{
                  borderColor: "var(--accent)",
                  backgroundColor: "var(--bg-card)",
                  color: "var(--text-primary)",
                }}
              >
                <Ghost className="w-3.5 h-3.5 ml-1" style={{ color: "var(--accent)" }} />
                <button
                  type="button"
                  onClick={() => updateGhostMode("pb")}
                  aria-pressed={ghostMode === "pb"}
                  className="px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      ghostMode === "pb" ? "var(--accent)" : "transparent",
                    color: ghostMode === "pb" ? "#fff" : "var(--text-muted)",
                  }}
                >
                  {tr(t, "typing.ghostPb", "PB")}
                </button>
                <button
                  type="button"
                  onClick={() => updateGhostMode("custom")}
                  aria-pressed={ghostMode === "custom"}
                  className="px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      ghostMode === "custom" ? "var(--accent)" : "transparent",
                    color: ghostMode === "custom" ? "#fff" : "var(--text-muted)",
                  }}
                >
                  {tr(t, "typing.ghostCustom", "Target")}
                </button>
                {ghostMode === "custom" && (
                  <label className="inline-flex items-center gap-1 pl-1">
                    <input
                      type="number"
                      min={10}
                      max={250}
                      value={ghostWpmDraft}
                      onChange={(e) => {
                        setGhostWpmDraft(e.target.value);
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val >= 10 && val <= 250) {
                          setGhostCustomWpm(Math.round(val));
                        }
                      }}
                      onBlur={() => commitGhostCustomWpm(ghostWpmDraft)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitGhostCustomWpm(ghostWpmDraft);
                          inputRef.current?.focus({ preventScroll: true });
                        }
                      }}
                      aria-label={tr(t, "typing.ghostCustom", "Target WPM")}
                      className="w-12 rounded border px-1 py-0.5 text-center font-mono text-xs outline-none"
                      style={{
                        borderColor: "var(--border-card)",
                        backgroundColor: "var(--bg-card-strong)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      WPM
                    </span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => updateGhostMode("off")}
                  aria-label="Disable Ghost"
                  title="Alt + G"
                  className="ml-0.5 rounded p-0.5 cursor-pointer hover:opacity-80"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

          <button
            type="button"
            onClick={() => setShowKeyboard((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
            style={{
              borderColor: showKeyboard ? "var(--accent)" : "var(--border-card)",
              color: showKeyboard ? "var(--accent)" : "var(--text-muted)",
              backgroundColor: "var(--bg-card)",
            }}
          >
            <Keyboard className="w-3.5 h-3.5" />
            {tr(t, "typing.virtualKeyboard", "Keyboard")}
          </button>
        </div>
      </div>

      {/* Custom Text Editor */}
      {config.mode === "custom" && showCustomEditor && (
        <div
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setCustomDraft(config.customText ?? "");
              setShowCustomEditor(false);
              inputRef.current?.focus({ preventScroll: true });
            }
          }}
          className="rounded-2xl border p-4 space-y-3"
          style={{
            backgroundColor: "var(--bg-card-strong)",
            borderColor: "var(--border-card)",
          }}
        >
          <textarea
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            rows={3}
            className="w-full rounded-xl border p-3 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-card)",
              color: "var(--text-primary)",
            }}
            placeholder={tr(
              t,
              "typing.customTextPlaceholder",
              "Paste or type your custom practice text..."
            )}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCustomDraft(config.customText ?? "");
                setShowCustomEditor(false);
                inputRef.current?.focus({ preventScroll: true });
              }}
              className="px-3.5 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
              style={{
                borderColor: "var(--border-card)",
                color: "var(--text-secondary)",
                backgroundColor: "var(--bg-card)",
              }}
            >
              {tr(t, "typing.cancel", "Cancel")}
            </button>
            <button
              type="button"
              onClick={() => {
                updateConfig({ customText: customDraft });
                setShowCustomEditor(false);
              }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {tr(t, "typing.applyCustomText", "Apply Text")}
            </button>
          </div>
        </div>
      )}

      {/* Weak-Keys Banner */}
      {config.mode === "weak-keys" && (
        <div
          className="rounded-2xl border px-3.5 py-2 flex flex-wrap items-center gap-2 text-xs"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-card)",
            color: "var(--text-secondary)",
          }}
        >
          {activeWeakKeyDetails.length > 0 ? (
            <>
              <span>
                {tr(t, "typing.weakKeysBanner", "Practicing weak keys: {keys}").replace(
                  "{keys}",
                  ""
                ).trim()}
              </span>
              {activeWeakKeyDetails.map((item) => (
                <span
                  key={item.key}
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono font-semibold"
                  style={{
                    borderColor: "var(--accent)",
                    color: "var(--accent)",
                    backgroundColor: "var(--bg-card-strong)",
                  }}
                >
                  {item.key === " " ? "Space" : item.key}
                  <span style={{ color: "var(--text-muted)" }}>
                    {item.errorPct}%
                  </span>
                </span>
              ))}
            </>
          ) : config.weakKeys && config.weakKeys.length > 0 ? (
            <span>
              {tr(t, "typing.weakKeysBanner", "Practicing weak keys: {keys}").replace(
                "{keys}",
                config.weakKeys.join(", ")
              )}
            </span>
          ) : (
            <span>
              {tr(
                t,
                "typing.weakKeysEmpty",
                "No weak keys recorded yet — practicing general words"
              )}
            </span>
          )}
        </div>
      )}

      {/* Live HUD */}
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-4 text-sm font-mono">
          {config.mode === "time" ? (
            <span className="text-xl font-bold" style={{ color: "var(--accent)" }}>
              {timeRemaining}s
            </span>
          ) : config.mode === "zen" ? (
            <span className="text-xl font-bold" style={{ color: "var(--accent)" }}>
              {zenWords.length} words
            </span>
          ) : (
            <span className="text-xl font-bold" style={{ color: "var(--accent)" }}>
              {wordIndex}/{words.length}
            </span>
          )}

          <span style={{ color: "var(--text-secondary)" }}>
            <Flame className="w-4 h-4 inline mr-1" style={{ color: "var(--accent)" }} />
            {liveWpm} WPM
          </span>

          {status === "running" && activeGhostWpm !== null && (
            <span
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border"
              style={{
                borderColor:
                  liveWpm >= activeGhostWpm ? "var(--success)" : "var(--border-card)",
                color:
                  liveWpm >= activeGhostWpm ? "var(--success)" : "var(--text-secondary)",
                backgroundColor: "var(--bg-card)",
              }}
            >
              {ghostMode === "custom"
                ? tr(t, "typing.ghostTargetLabel", "Target {wpm} WPM").replace(
                    "{wpm}",
                    String(activeGhostWpm)
                  )
                : tr(t, "typing.ghostLabel", "Ghost PB")}
              :{" "}
              {liveWpm - activeGhostWpm >= 0
                ? `+${liveWpm - activeGhostWpm}`
                : liveWpm - activeGhostWpm}{" "}
              WPM
            </span>
          )}

          {capsLockOn && (
            <span
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border"
              style={{
                borderColor: "#f59e0b",
                color: "#f59e0b",
                backgroundColor: "rgba(245, 158, 11, 0.12)",
              }}
            >
              ⇪ Caps Lock
            </span>
          )}

          {config.mode === "daily" && (
            <span
              className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border"
              style={{ borderColor: "var(--border-card)", color: "var(--text-secondary)" }}
            >
              <Trophy className="w-3 h-3" style={{ color: "var(--accent)" }} />
              {getDailySeed()}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {config.mode === "zen" && status === "running" && (
            <button
              type="button"
              onClick={() =>
                finishSession(committedWords, currentInput, zenWords, false)
              }
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--success)" }}
            >
              {tr(t, "typing.finishZen", "Finish Zen")}
            </button>
          )}
          <button
            type="button"
            onClick={() => resetSession()}
            title="Restart (Tab + Enter)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
            style={{
              borderColor: "var(--border-card)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-secondary)",
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {tr(t, "typing.restart", "Restart")}
          </button>
        </div>
      </div>

      {/* Main Typing Box */}
      <div
        onClick={() => inputRef.current?.focus({ preventScroll: true })}
        className="relative rounded-3xl border shadow-lg backdrop-blur-md cursor-text transition-all overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: isFocused ? "var(--accent)" : "var(--border-card)",
          boxShadow: isFocused
            ? "0 0 0 2px color-mix(in srgb, var(--accent) 18%, transparent)"
            : undefined,
        }}
      >
        {!isFocused && (
          <div
            className="pointer-events-none absolute top-3 right-4 z-20 rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm"
            style={{
              borderColor: "var(--border-card)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-muted)",
            }}
          >
            {t("typing.focusHint")}
          </div>
        )}
        {/* Mobile-friendly hidden input isolated outside the scroll container */}
        <input
          ref={inputRef}
          type="text"
          value={currentInput}
          onChange={handleInputChange}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          aria-label="Typing input"
          className="pointer-events-none absolute top-0 left-0 w-px h-px opacity-0 text-base"
        />
        <div
          ref={scrollContainerRef}
          className="p-6 sm:p-8 pb-14 min-h-[190px] max-h-[260px] overflow-y-auto"
        >

        {config.mode === "zen" ? (
          <div className="font-mono text-xl sm:text-2xl leading-relaxed flex flex-wrap gap-x-3 gap-y-2">
            {zenWords.length === 0 && currentInput.length === 0 && (
              <span style={{ color: "var(--text-muted)" }}>
                Start typing freely in Zen mode...
              </span>
            )}
            {zenWords.map((w, i) => (
              <span key={i} style={{ color: "var(--text-primary)" }}>
                {w}
              </span>
            ))}
            <span className="relative" style={{ color: "var(--accent)" }}>
              {currentInput}
              <span
                className="inline-block w-0.5 h-6 align-middle ml-0.5 animate-pulse"
                style={{ backgroundColor: "var(--caret)" }}
              />
            </span>
          </div>
        ) : words.length === 0 ? (
          <div className="text-base" style={{ color: "var(--text-muted)" }}>
            No text available. Enter custom text above to begin.
          </div>
        ) : (() => {
          const renderWordToken = (word: string, wIdx: number) => {
            const isCurrent = wIdx === wordIndex;
            const typed = isCurrent
              ? currentInput
              : wIdx < wordIndex
                ? committedWords[wIdx] ?? ""
                : "";

            const extraSlice =
              typed.length > word.length ? typed.slice(word.length) : "";

            const isGhostWord = ghostPosition?.wordIdx === wIdx;

            return (
              <span
                key={`${wIdx}-${word}`}
                ref={isCurrent ? activeWordRef : null}
                className="relative inline-flex items-baseline"
              >
                {word.split("").map((char, cIdx) => {
                  let color = "var(--text-muted)";
                  if (cIdx < typed.length) {
                    color =
                      typed[cIdx] === char
                        ? "var(--success)"
                        : "var(--error)";
                  } else if (isCurrent) {
                    color = "var(--text-primary)";
                  }

                  const showCaretBefore = isCurrent && cIdx === typed.length;
                  const showGhostBefore =
                    isGhostWord && ghostPosition?.charIdx === cIdx;

                  return (
                    <span
                      key={cIdx}
                      className="relative"
                      style={{
                        color,
                        textDecoration:
                          cIdx < typed.length && typed[cIdx] !== char
                            ? "underline"
                            : undefined,
                      }}
                    >
                      {showGhostBefore && (
                        <span
                          className="absolute -left-[1px] top-1 bottom-1 w-[2px] rounded-full opacity-75 pointer-events-none"
                          style={{ backgroundColor: "#f59e0b" }}
                        />
                      )}
                      {showCaretBefore && (
                        <span
                          className="absolute -left-[1px] top-1 bottom-1 w-[2px] rounded-full animate-pulse"
                          style={{ backgroundColor: "var(--caret)" }}
                        />
                      )}
                      {char}
                    </span>
                  );
                })}

                {extraSlice.split("").map((extraChar, eIdx) => (
                  <span
                    key={`extra-${eIdx}`}
                    style={{ color: "var(--error)", opacity: 0.75 }}
                  >
                    {extraChar}
                  </span>
                ))}

                {isGhostWord &&
                  (ghostPosition?.charIdx ?? -1) >= word.length && (
                    <span
                      className="inline-block w-[2px] h-6 align-middle ml-[1px] opacity-75 pointer-events-none"
                      style={{ backgroundColor: "#f59e0b" }}
                    />
                  )}

                {isCurrent && typed.length >= word.length && (
                  <span
                    className="inline-block w-[2px] h-6 align-middle ml-[1px] animate-pulse"
                    style={{ backgroundColor: "var(--caret)" }}
                  />
                )}
              </span>
            );
          };

          if (config.mode === "code" && codeMeta) {
            let flatIdx = 0;
            return (
              <div className="font-mono text-lg sm:text-xl leading-relaxed flex flex-col gap-1.5 select-none">
                {codeMeta.lines.map((lineTokens, lIdx) => (
                  <div key={lIdx} className="flex flex-wrap gap-x-3 gap-y-1">
                    {lineTokens.map((token) => {
                      const tokenIdx = flatIdx;
                      flatIdx += 1;
                      return renderWordToken(token, tokenIdx);
                    })}
                  </div>
                ))}
              </div>
            );
          }

          return (
            <div className="font-mono text-xl sm:text-2xl leading-relaxed flex flex-wrap gap-x-3 gap-y-2 select-none">
              {words.map((word, wIdx) => renderWordToken(word, wIdx))}
            </div>
          );
        })()}
        </div>
      </div>

      {quoteAuthor && (
        <div className="text-right text-xs italic px-2" style={{ color: "var(--text-muted)" }}>
          — {quoteAuthor}
        </div>
      )}

      {codeMeta && (
        <div className="text-right text-xs italic px-2" style={{ color: "var(--text-muted)" }}>
          — {codeMeta.title}
        </div>
      )}

      <div
        className="hidden sm:flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs"
        style={{ color: "var(--text-muted)" }}
      >
        <span>
          <kbd className="px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border-card)" }}>Tab</kbd>
          {" + "}
          <kbd className="px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border-card)" }}>Enter</kbd>
          {" "}{t("typing.restart")}
        </span>
        <span>·</span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border-card)" }}>Alt</kbd>
          {" + "}
          <kbd className="px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border-card)" }}>C</kbd>
          {" "}Aa
        </span>
        <span>·</span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border-card)" }}>Alt</kbd>
          {" + "}
          <kbd className="px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border-card)" }}>K</kbd>
          {" "}{t("typing.virtualKeyboard")}
        </span>
        <span>·</span>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("shortcuts:open"))}
          className="hover:underline cursor-pointer"
          style={{ color: "var(--accent)" }}
        >
          <kbd className="px-1.5 py-0.5 rounded border mr-1" style={{ borderColor: "var(--border-card)", color: "var(--text-muted)" }}>Alt + H</kbd>
          {t("shortcuts.hintBar")}
        </button>
      </div>

      <VirtualKeyboard
        language={config.language}
        activeKey={activeKey}
        expectedKey={expectedKey}
        visible={showKeyboard}
      />
    </div>
  );
}
