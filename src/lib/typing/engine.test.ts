import { describe, expect, it } from "vitest";
import { EN_WORDS } from "@/data/words/en";
import { DE_WORDS } from "@/data/words/de";
import { FR_WORDS } from "@/data/words/fr";
import { EN_QUOTES } from "@/data/quotes/en";
import { DE_QUOTES } from "@/data/quotes/de";
import { FR_QUOTES } from "@/data/quotes/fr";
import { CODE_SNIPPETS } from "@/data/code/snippets";
import { getDailySeed, mulberry32 } from "./prng";
import {
  buildWpmTimeline,
  calculateConsistency,
  calculateMetrics,
  generateCodeLines,
  generateMoreTimeWords,
  generateText,
  sanitizeCustomText,
} from "./engine";
import type { TypingConfig } from "@/types/typing";

const BASE_CONFIG: TypingConfig = {
  mode: "words",
  language: "en",
  timeLimit: 30,
  wordCount: 25,
  punctuation: false,
  numbers: false,
  strictMode: false,
  suddenDeath: false,
};

describe("Corpora integrity", () => {
  it("contains at least 400 distinct words per language", () => {
    expect(new Set(EN_WORDS).size).toBeGreaterThanOrEqual(400);
    expect(new Set(DE_WORDS).size).toBeGreaterThanOrEqual(400);
    expect(new Set(FR_WORDS).size).toBeGreaterThanOrEqual(400);
  });

  it("contains at least 15 quotes per language", () => {
    expect(EN_QUOTES.length).toBeGreaterThanOrEqual(15);
    expect(DE_QUOTES.length).toBeGreaterThanOrEqual(15);
    expect(FR_QUOTES.length).toBeGreaterThanOrEqual(15);
  });

  it("contains at least 5 code snippets per language", () => {
    expect(CODE_SNIPPETS.javascript.length).toBeGreaterThanOrEqual(5);
    expect(CODE_SNIPPETS.python.length).toBeGreaterThanOrEqual(5);
    expect(CODE_SNIPPETS["html-css"].length).toBeGreaterThanOrEqual(5);
    expect(CODE_SNIPPETS.bash.length).toBeGreaterThanOrEqual(5);
  });
});

describe("mulberry32 & getDailySeed", () => {
  it("produces deterministic sequences for the same seed", () => {
    const rngA = mulberry32("bubble-seed-42");
    const rngB = mulberry32("bubble-seed-42");
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    expect(seqA).toEqual(seqB);
    seqA.forEach((n) => {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    });
  });

  it("produces different sequences for different seeds", () => {
    const rngA = mulberry32("seed-one");
    const rngB = mulberry32("seed-two");
    expect(rngA()).not.toBe(rngB());
  });

  it("formats UTC YYYY-MM-DD for getDailySeed", () => {
    const d = new Date(Date.UTC(2026, 11, 5, 23, 59, 59));
    expect(getDailySeed(d)).toBe("2026-12-05");
  });
});

describe("generateText", () => {
  it("generates exact wordCount in words mode", () => {
    const words = generateText({ ...BASE_CONFIG, mode: "words", wordCount: 50 });
    expect(words).toHaveLength(50);
  });

  it("generates sufficient words in time mode", () => {
    const words = generateText({ ...BASE_CONFIG, mode: "time", timeLimit: 60 });
    expect(words.length).toBeGreaterThanOrEqual(80);
  });

  it("generates identical daily text for same seed/date", () => {
    const a = generateText({ ...BASE_CONFIG, mode: "daily", seed: "daily-en-2026-12-16" });
    const b = generateText({ ...BASE_CONFIG, mode: "daily", seed: "daily-en-2026-12-16" });
    expect(a).toEqual(b);
    expect(a.length).toBe(25);
  });

  it("prioritizes weak keys in weak-keys mode", () => {
    const words = generateText({
      ...BASE_CONFIG,
      mode: "weak-keys",
      language: "en",
      wordCount: 50,
      weakKeys: ["z", "q"],
      seed: "weak-test",
    });
    expect(words).toHaveLength(50);
    const matches = words.filter((w) => w.includes("z") || w.includes("q"));
    expect(matches.length).toBeGreaterThan(20);
  });

  it("sanitizes custom text cleanly", () => {
    const tokens = sanitizeCustomText("  hello\t\nworld\u0007   test  ");
    expect(tokens).toEqual(["hello", "world", "test"]);
    const generated = generateText({
      ...BASE_CONFIG,
      mode: "custom",
      customText: "  alpha   beta\ngamma ",
    });
    expect(generated).toEqual(["alpha", "beta", "gamma"]);
  });

  it("returns empty array for zen mode", () => {
    expect(generateText({ ...BASE_CONFIG, mode: "zen" })).toEqual([]);
  });

  it("applies punctuation and numbers modifiers deterministically", () => {
    const words = generateText({
      ...BASE_CONFIG,
      mode: "words",
      wordCount: 50,
      punctuation: true,
      numbers: true,
      seed: "mod-seed",
    });
    expect(words).toHaveLength(50);
    // First word capitalized
    expect(words[0][0]).toBe(words[0][0].toUpperCase());
    // At least one punctuation mark and at least one number token
    expect(words.some((w) => /[.,!?;:]$/.test(w))).toBe(true);
    expect(words.some((w) => /^\d+$/.test(w))).toBe(true);
  });

  it("applies German noun capitalization deterministically", () => {
    const a = generateText({
      ...BASE_CONFIG,
      language: "de",
      mode: "words",
      wordCount: 50,
      capitalization: true,
      seed: "de-cap-seed",
    });
    const b = generateText({
      ...BASE_CONFIG,
      language: "de",
      mode: "words",
      wordCount: 50,
      capitalization: true,
      seed: "de-cap-seed",
    });
    expect(a).toEqual(b);
    expect(a[0][0]).toBe(a[0][0].toLocaleUpperCase("de"));
    expect(a.some((w) => w[0] === w[0].toLocaleUpperCase("de") && w[0] !== w[0].toLowerCase())).toBe(true);
  });

  it("generates additional words for time mode buffer extension", () => {
    const moreDefault = generateMoreTimeWords({ ...BASE_CONFIG, mode: "time" });
    expect(moreDefault).toHaveLength(40);
    const moreCustom = generateMoreTimeWords(
      { ...BASE_CONFIG, mode: "time", language: "fr", punctuation: true },
      15
    );
    expect(moreCustom).toHaveLength(15);
    expect(generateMoreTimeWords(BASE_CONFIG, 0)).toEqual([]);
  });

  it("preserves multi-line code snippet structure and matches flat generateText", () => {
    const { title, lines } = generateCodeLines("javascript", "code-seed-1");
    expect(title.length).toBeGreaterThan(0);
    expect(lines.length).toBeGreaterThanOrEqual(1);
    lines.forEach((line) => {
      expect(line.length).toBeGreaterThan(0);
      line.forEach((token) => expect(token.trim().length).toBeGreaterThan(0));
    });
    const flat = generateText({
      ...BASE_CONFIG,
      mode: "code",
      codeLanguage: "javascript",
      seed: "code-seed-1",
    });
    expect(lines.flat()).toEqual(flat);
  });
});

describe("calculateMetrics & calculateConsistency", () => {
  it("computes Net WPM, Raw WPM, Accuracy, and Consistency accurately", () => {
    // 250 correct chars in 60s => (250/5)/1 = 50 WPM
    // 275 total chars in 60s => (275/5)/1 = 55 Raw WPM
    // Accuracy => 250/275 = 90.9%
    const metrics = calculateMetrics({
      correctChars: 250,
      totalTypedChars: 275,
      durationMs: 60000,
      perSecondWpms: [50, 50, 50, 50],
    });
    expect(metrics.wpm).toBe(50);
    expect(metrics.rawWpm).toBe(55);
    expect(metrics.accuracy).toBe(90.9);
    expect(metrics.consistency).toBe(100);
  });

  it("handles zero duration and zero typed chars safely", () => {
    const metrics = calculateMetrics({
      correctChars: 0,
      totalTypedChars: 0,
      durationMs: 0,
      perSecondWpms: [],
    });
    expect(metrics.wpm).toBe(0);
    expect(metrics.rawWpm).toBe(0);
    expect(metrics.accuracy).toBe(100);
    expect(metrics.consistency).toBe(0);
  });

  it("clamps consistency between 0 and 100", () => {
    expect(calculateConsistency([10, 200, 5, 300])).toBeGreaterThanOrEqual(0);
    expect(calculateConsistency([10, 200, 5, 300])).toBeLessThanOrEqual(100);
    expect(calculateConsistency([60, 62, 58, 60])).toBeGreaterThan(90);
  });

  it("builds WPM timeline buckets from keystroke telemetry", () => {
    const telemetry = [
      { t: 100, ok: true },
      { t: 300, ok: true },
      { t: 500, ok: false },
      { t: 1200, ok: true },
      { t: 1600, ok: true },
    ];
    const timeline = buildWpmTimeline(telemetry, 2000);
    expect(timeline).toHaveLength(2);
    expect(timeline[0].errors).toBe(1);
    expect(timeline[1].errors).toBe(0);
    expect(timeline[1].wpm).toBeGreaterThan(0);
  });
});
