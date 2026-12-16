import { EN_WORDS } from "@/data/words/en";
import { DE_NOUNS, DE_WORDS } from "@/data/words/de";
import { FR_WORDS } from "@/data/words/fr";
import { EN_QUOTES, type QuoteEntry } from "@/data/quotes/en";
import { DE_QUOTES } from "@/data/quotes/de";
import { FR_QUOTES } from "@/data/quotes/fr";
import { CODE_SNIPPETS, type CodeSnippet } from "@/data/code/snippets";
import { getDailySeed, mulberry32 } from "./prng";
import type {
  CodeLanguage,
  KeystrokeSample,
  LanguageCode,
  TypingConfig,
  WpmTimelinePoint,
} from "@/types/typing";

const WORD_CORPORA: Record<LanguageCode, string[]> = {
  en: EN_WORDS,
  de: DE_WORDS,
  fr: FR_WORDS,
};

const QUOTE_CORPORA: Record<LanguageCode, QuoteEntry[]> = {
  en: EN_QUOTES,
  de: DE_QUOTES,
  fr: FR_QUOTES,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function createRng(seed?: string): () => number {
  if (seed !== undefined && seed.length > 0) {
    return mulberry32(seed);
  }
  return Math.random;
}

/**
 * Sanitizes custom user text into clean, printable plain-text word tokens.
 */
export function sanitizeCustomText(raw: string): string[] {
  const cleaned = raw
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];
  return cleaned.split(" ").filter(Boolean);
}

/**
 * Selects a quote deterministically (if seed provided) or randomly.
 */
export function pickQuote(language: LanguageCode, seed?: string): QuoteEntry {
  const list = QUOTE_CORPORA[language] ?? EN_QUOTES;
  const rng = createRng(seed);
  const idx = Math.floor(rng() * list.length);
  return list[idx] ?? list[0];
}

/**
 * Selects a code snippet deterministically (if seed provided) or randomly.
 */
export function pickCodeSnippet(
  codeLanguage: CodeLanguage = "javascript",
  seed?: string
): CodeSnippet {
  const list = CODE_SNIPPETS[codeLanguage] ?? CODE_SNIPPETS.javascript;
  const rng = createRng(seed);
  const idx = Math.floor(rng() * list.length);
  return list[idx] ?? list[0];
}

/**
 * Generates multi-line tokenized code snippet metadata while preserving line boundaries.
 */
export function generateCodeLines(
  codeLanguage: CodeLanguage = "javascript",
  seed?: string
): { title: string; lines: string[][] } {
  const snippet = pickCodeSnippet(codeLanguage, seed);
  const lines = snippet.code
    .split(/\r?\n/)
    .map((line) => line.split(/\s+/).filter(Boolean))
    .filter((tokens) => tokens.length > 0);
  return { title: snippet.title, lines };
}

/**
 * Generates additional words to dynamically extend an active Time mode buffer.
 */
export function generateMoreTimeWords(
  config: TypingConfig,
  count = 40
): string[] {
  if (count <= 0) return [];
  const corpus = WORD_CORPORA[config.language] ?? EN_WORDS;
  const rng = Math.random;
  const raw = sampleWords(corpus, count, rng);
  return applyModifiers(
    raw,
    {
      punctuation: config.punctuation,
      numbers: config.numbers,
      capitalization: Boolean(config.capitalization),
      language: config.language,
    },
    rng
  );
}

const PUNCTUATION_MARKS = [",", ",", ".", ".", "!", "?", ";", ":"];

function capitalizeWord(word: string, language: LanguageCode): string {
  if (!word) return word;
  return word.charAt(0).toLocaleUpperCase(language) + word.slice(1);
}

function applyModifiers(
  words: string[],
  options: {
    punctuation: boolean;
    numbers: boolean;
    capitalization: boolean;
    language: LanguageCode;
  },
  rng: () => number
): string[] {
  if (!options.punctuation && !options.numbers && !options.capitalization) {
    return words;
  }

  let capitalizeNext = options.punctuation || options.capitalization;

  return words.map((word, index) => {
    // Optionally replace/inject a number token (skip the very first word)
    if (options.numbers && index > 0 && rng() < 0.14) {
      const digits = Math.floor(rng() * 3) + 1;
      const maxVal = Math.pow(10, digits);
      const minVal = digits === 1 ? 0 : Math.pow(10, digits - 1);
      const num = Math.floor(rng() * (maxVal - minVal)) + minVal;
      capitalizeNext = false;
      return String(num);
    }

    let nextWord = word;

    const shouldCapitalize =
      capitalizeNext ||
      (options.capitalization &&
        (options.language === "de"
          ? DE_NOUNS.has(nextWord.toLowerCase()) || rng() < 0.15
          : rng() < 0.35));

    if (shouldCapitalize && nextWord.length > 0) {
      nextWord = capitalizeWord(nextWord, options.language);
      capitalizeNext = false;
    }

    if (options.punctuation) {
      if (index === words.length - 1) {
        if (!/[.!?]$/.test(nextWord)) {
          nextWord += ".";
        }
      } else if (rng() < 0.22) {
        const mark = PUNCTUATION_MARKS[Math.floor(rng() * PUNCTUATION_MARKS.length)];
        nextWord += mark;
        if (mark === "." || mark === "!" || mark === "?") {
          capitalizeNext = true;
        }
      }
    }

    return nextWord;
  });
}

function sampleWords(
  pool: string[],
  count: number,
  rng: () => number
): string[] {
  const result: string[] = [];
  let prev = "";
  for (let i = 0; i < count; i++) {
    let pick = pool[Math.floor(rng() * pool.length)];
    if (pool.length > 1 && pick === prev) {
      pick = pool[(pool.indexOf(pick) + 1 + Math.floor(rng() * (pool.length - 1))) % pool.length];
    }
    result.push(pick);
    prev = pick;
  }
  return result;
}

/**
 * Generates an array of target words/tokens for the given TypingConfig.
 */
export function generateText(config: TypingConfig): string[] {
  const corpus = WORD_CORPORA[config.language] ?? EN_WORDS;

  if (config.mode === "zen") {
    return [];
  }

  if (config.mode === "custom") {
    return sanitizeCustomText(config.customText ?? "");
  }

  if (config.mode === "quotes") {
    const quote = pickQuote(config.language, config.seed);
    return quote.text.split(/\s+/).filter(Boolean);
  }

  if (config.mode === "code") {
    return generateCodeLines(config.codeLanguage ?? "javascript", config.seed).lines.flat();
  }

  if (config.mode === "daily") {
    const dailySeed = config.seed ?? `daily-${config.language}-${getDailySeed()}`;
    const rng = mulberry32(dailySeed);
    const count = config.wordCount || 50;
    const raw = sampleWords(corpus, count, rng);
    return applyModifiers(
      raw,
      {
        punctuation: config.punctuation,
        numbers: config.numbers,
        capitalization: Boolean(config.capitalization),
        language: config.language,
      },
      rng
    );
  }

  const rng = createRng(config.seed);

  if (config.mode === "weak-keys") {
    const weakSet = new Set(
      (config.weakKeys ?? []).map((k) => k.toLowerCase()).filter(Boolean)
    );
    const count = config.wordCount || 25;

    if (weakSet.size > 0) {
      const matching = corpus.filter((w) => {
        const lower = w.toLowerCase();
        for (const key of weakSet) {
          if (lower.includes(key)) return true;
        }
        return false;
      });

      if (matching.length > 0) {
        // 80% weak-key words, 20% general corpus for natural flow
        const words: string[] = [];
        for (let i = 0; i < count; i++) {
          const useWeak = rng() < 0.8;
          const pool = useWeak ? matching : corpus;
          words.push(pool[Math.floor(rng() * pool.length)]);
        }
        return applyModifiers(
          words,
          {
            punctuation: config.punctuation,
            numbers: config.numbers,
            capitalization: Boolean(config.capitalization),
            language: config.language,
          },
          rng
        );
      }
    }

    const fallback = sampleWords(corpus, count, rng);
    return applyModifiers(
      fallback,
      {
        punctuation: config.punctuation,
        numbers: config.numbers,
        capitalization: Boolean(config.capitalization),
        language: config.language,
      },
      rng
    );
  }

  // "time" or "words"
  const count =
    config.mode === "time"
      ? Math.max(80, Math.ceil((config.timeLimit / 60) * 180))
      : config.wordCount || 25;

  const raw = sampleWords(corpus, count, rng);
  return applyModifiers(
    raw,
    {
      punctuation: config.punctuation,
      numbers: config.numbers,
      capitalization: Boolean(config.capitalization),
      language: config.language,
    },
    rng
  );
}

export interface CalculateMetricsInput {
  correctChars: number;
  totalTypedChars: number;
  durationMs: number;
  perSecondWpms?: number[];
}

export interface CalculatedMetrics {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
}

/**
 * Computes Net WPM, Raw WPM, Accuracy %, and Consistency % (0..100).
 */
export function calculateMetrics(input: CalculateMetricsInput): CalculatedMetrics {
  const { correctChars, totalTypedChars, durationMs, perSecondWpms = [] } = input;

  if (durationMs <= 0) {
    return {
      wpm: 0,
      rawWpm: 0,
      accuracy: totalTypedChars === 0 ? 100 : clamp(Math.round((correctChars / totalTypedChars) * 100), 0, 100),
      consistency: 0,
    };
  }

  const minutes = durationMs / 60000;
  const wpm = Math.max(0, Math.round(correctChars / 5 / minutes));
  const rawWpm = Math.max(0, Math.round(totalTypedChars / 5 / minutes));
  const accuracy =
    totalTypedChars <= 0
      ? 100
      : clamp(Math.round((correctChars / totalTypedChars) * 1000) / 10, 0, 100);

  const consistency = calculateConsistency(perSecondWpms);

  return { wpm, rawWpm, accuracy, consistency };
}

/**
 * Computes consistency % from per-second WPM standard deviation, clamped 0..100.
 */
export function calculateConsistency(perSecondWpms: number[]): number {
  const valid = perSecondWpms.filter((v) => Number.isFinite(v) && v >= 0);
  if (valid.length === 0) return 0;
  if (valid.length === 1) return valid[0] > 0 ? 100 : 0;

  const mean = valid.reduce((sum, v) => sum + v, 0) / valid.length;
  if (mean <= 0) return 0;

  const variance =
    valid.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / valid.length;
  const stdDev = Math.sqrt(variance);
  const cv = stdDev / mean;

  return clamp(Math.round((1 - cv) * 100), 0, 100);
}

/**
 * Aggregates keystroke telemetry into 1-second WPM timeline buckets.
 */
export function buildWpmTimeline(
  telemetry: KeystrokeSample[],
  durationMs: number
): WpmTimelinePoint[] {
  const totalSeconds = Math.max(1, Math.ceil(durationMs / 1000));
  const buckets = Array.from({ length: totalSeconds }, () => ({
    ok: 0,
    total: 0,
    errors: 0,
  }));

  for (const sample of telemetry) {
    const secIdx = clamp(Math.floor(sample.t / 1000), 0, totalSeconds - 1);
    buckets[secIdx].total += 1;
    if (sample.ok) {
      buckets[secIdx].ok += 1;
    } else {
      buckets[secIdx].errors += 1;
    }
  }

  let cumulativeOk = 0;
  let cumulativeTotal = 0;

  return buckets.map((bucket, idx) => {
    const second = idx + 1;
    cumulativeOk += bucket.ok;
    cumulativeTotal += bucket.total;
    const minutesElapsed = second / 60;
    return {
      second,
      wpm: Math.round(cumulativeOk / 5 / minutesElapsed),
      rawWpm: Math.round(cumulativeTotal / 5 / minutesElapsed),
      errors: bucket.errors,
    };
  });
}
