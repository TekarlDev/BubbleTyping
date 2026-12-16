export type LanguageCode = "de" | "en" | "fr";

export type TypingMode =
  | "time"
  | "words"
  | "quotes"
  | "zen"
  | "custom"
  | "code"
  | "weak-keys"
  | "daily";

export type CodeLanguage = "javascript" | "python" | "html-css" | "bash";

export type TimeOption = 15 | 30 | 60 | 120;
export type WordCountOption = 10 | 25 | 50 | 100;

export interface TypingConfig {
  mode: TypingMode;
  language: LanguageCode;
  codeLanguage?: CodeLanguage;
  timeLimit: TimeOption;
  wordCount: WordCountOption;
  punctuation: boolean;
  numbers: boolean;
  capitalization?: boolean;
  strictMode: boolean;
  suddenDeath: boolean;
  customText?: string;
  weakKeys?: string[];
  seed?: string;
}

export interface KeystrokeSample {
  /** Milliseconds since session start */
  t: number;
  /** Whether the keystroke matched the expected character */
  ok: boolean;
}

export interface WpmTimelinePoint {
  second: number;
  wpm: number;
  rawWpm: number;
  errors: number;
}

export interface KeyPerformance {
  hits: number;
  misses: number;
  totalLatencyMs: number;
}

export interface TypingSessionResult {
  id: string;
  mode: TypingMode;
  subMode: string;
  language: LanguageCode | CodeLanguage;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  correctChars: number;
  incorrectChars: number;
  extraChars: number;
  missedChars: number;
  durationMs: number;
  timeline: WpmTimelinePoint[];
  keyStats: Record<string, KeyPerformance>;
  telemetry: KeystrokeSample[];
  seed?: string;
  isDaily?: boolean;
  failedSuddenDeath?: boolean;
  createdAt: number;
}

export type ThemeId =
  | "bubble-pastel"
  | "deep-ocean"
  | "sunset-bubbles"
  | "minimal-light"
  | "high-contrast";

export interface StoredKeyStat {
  key: string;
  hits: number;
  misses: number;
  totalLatencyMs: number;
  updatedAt: number;
}
