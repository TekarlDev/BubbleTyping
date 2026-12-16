import type { LanguageCode } from "./typing";

export type ArcadeDifficulty = "easy" | "normal" | "hard";

export type BubbleKind = "normal" | "ice" | "gold" | "bomb";

export interface ArcadeBubble {
  id: string;
  word: string;
  typedCount: number;
  /** Normalized horizontal position 0..1 */
  x: number;
  /** Normalized vertical position 0 (bottom) .. 1 (top) */
  y: number;
  speed: number;
  kind: BubbleKind;
  radius: number;
  hueOffset: number;
}

export interface ArcadeParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
}

export interface ArcadeFloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
}

export interface ArcadeGameState {
  status: "idle" | "playing" | "paused" | "gameover";
  difficulty: ArcadeDifficulty;
  language: LanguageCode;
  wave: number;
  score: number;
  combo: number;
  maxCombo: number;
  lives: number;
  maxLives: number;
  wordsPopped: number;
  totalKeystrokes: number;
  correctKeystrokes: number;
  bubbles: ArcadeBubble[];
  lockedBubbleId: string | null;
  /** Remaining ms for ice slow-mo effect */
  slowMoMs: number;
  /** Remaining ms for gold 2x score effect */
  doubleScoreMs: number;
  elapsedMs: number;
  nextSpawnMs: number;
  waveWordsRemaining: number;
}

export interface ArcadeSessionResult {
  id: string;
  difficulty: ArcadeDifficulty;
  language: LanguageCode;
  score: number;
  wave: number;
  maxCombo: number;
  wordsPopped: number;
  accuracy: number;
  durationMs: number;
  createdAt: number;
}
