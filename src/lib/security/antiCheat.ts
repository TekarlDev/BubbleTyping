import { z } from "zod";
import type { ScoreSubmissionPayload } from "@/types/api";

export const VALID_MODES = [
  "time",
  "words",
  "quotes",
  "zen",
  "custom",
  "code",
  "weak-keys",
  "daily",
  "arcade",
] as const;

export const keystrokeSampleSchema = z.object({
  t: z.number().finite().nonnegative(),
  ok: z.boolean(),
});

export const scoreSubmissionSchema = z.object({
  clientId: z.string().trim().min(1).max(128).optional(),
  mode: z.enum(VALID_MODES),
  subMode: z.string().trim().min(1).max(32),
  language: z.string().trim().min(1).max(32),
  wpm: z.number().finite().min(0).max(500),
  rawWpm: z.number().finite().min(0).max(600),
  accuracy: z.number().finite().min(0).max(100),
  consistency: z.number().finite().min(0).max(100),
  arcadeScore: z.number().int().min(0).max(1_000_000).optional(),
  arcadeWave: z.number().int().min(0).max(1_000).optional(),
  durationMs: z.number().finite().min(0).max(86_400_000),
  seed: z.string().trim().min(1).max(128).optional(),
  isDaily: z.boolean().optional(),
  telemetry: z.array(keystrokeSampleSchema).max(10_000).optional(),
});

export const batchScoresSchema = z.object({
  scores: z.array(scoreSubmissionSchema).min(1).max(25),
});

export const shareCreateSchema = z.object({
  displayName: z.string().trim().max(40).optional(),
  mode: z.enum(VALID_MODES),
  subMode: z.string().trim().min(1).max(32),
  language: z.string().trim().min(1).max(32),
  wpm: z.number().finite().min(0).max(260),
  rawWpm: z.number().finite().min(0).max(320),
  accuracy: z.number().finite().min(0).max(100),
  consistency: z.number().finite().min(0).max(100),
  arcadeScore: z.number().int().min(0).max(500_000).optional(),
  arcadeWave: z.number().int().min(1).max(200).optional(),
  seed: z.string().trim().min(1).max(128).optional(),
});

export function sanitizeDisplayName(name?: string): string {
  if (!name) return "Anonymous";
  const cleaned = name
    .replace(/[\u0000-\u001F\u007F<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 32);
  return cleaned.length > 0 ? cleaned : "Anonymous";
}

export type PlausibilityResult =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * Validates that a submitted typing or arcade score is physically plausible
 * and free of constant-interval bot telemetry.
 */
export function validateScorePlausibility(
  payload: ScoreSubmissionPayload
): PlausibilityResult {
  if (
    !Number.isFinite(payload.accuracy) ||
    payload.accuracy < 0 ||
    payload.accuracy > 100
  ) {
    return { ok: false, reason: "Invalid accuracy range" };
  }
  if (
    !Number.isFinite(payload.consistency) ||
    payload.consistency < 0 ||
    payload.consistency > 100
  ) {
    return { ok: false, reason: "Invalid consistency range" };
  }
  if (!Number.isFinite(payload.durationMs) || payload.durationMs < 0) {
    return { ok: false, reason: "Invalid duration" };
  }

  if (payload.mode === "arcade") {
    if (payload.durationMs < 1000) {
      return { ok: false, reason: "Arcade session duration too short" };
    }
    if (
      typeof payload.arcadeScore !== "number" ||
      !Number.isInteger(payload.arcadeScore) ||
      payload.arcadeScore < 0 ||
      payload.arcadeScore > 500_000
    ) {
      return { ok: false, reason: "Implausible arcade score" };
    }
    if (
      typeof payload.arcadeWave !== "number" ||
      !Number.isInteger(payload.arcadeWave) ||
      payload.arcadeWave < 1 ||
      payload.arcadeWave > 200
    ) {
      return { ok: false, reason: "Implausible arcade wave" };
    }
    return { ok: true };
  }

  // Typing modes
  if (!Number.isFinite(payload.wpm) || payload.wpm < 0 || payload.wpm > 260) {
    return { ok: false, reason: "Implausible WPM" };
  }
  if (
    !Number.isFinite(payload.rawWpm) ||
    payload.rawWpm < 0 ||
    payload.rawWpm > 320
  ) {
    return { ok: false, reason: "Implausible raw WPM" };
  }
  if (payload.wpm > payload.rawWpm + 5) {
    return { ok: false, reason: "Net WPM exceeds raw WPM" };
  }

  const minDurationMs =
    payload.mode === "words" && payload.subMode === "10" ? 1500 : 1000;
  if (payload.durationMs < minDurationMs) {
    return { ok: false, reason: "Session duration too short" };
  }

  if (payload.wpm > 0 && payload.durationMs >= 1000) {
    const expectedCorrect = payload.wpm * 5 * (payload.durationMs / 60_000);
    const minSamples = Math.max(5, Math.floor(expectedCorrect * 0.4));
    if (!payload.telemetry || payload.telemetry.length < minSamples) {
      return { ok: false, reason: "Missing or insufficient keystroke telemetry" };
    }
    const okCount = payload.telemetry.filter((sample) => sample.ok).length;
    if (okCount < Math.floor(expectedCorrect * 0.4)) {
      return {
        ok: false,
        reason: "Keystroke telemetry inconsistent with reported WPM",
      };
    }
  }

  if (payload.telemetry && payload.telemetry.length >= 10) {
    const samples = payload.telemetry;
    for (let i = 1; i < samples.length; i++) {
      if (samples[i].t < samples[i - 1].t) {
        return { ok: false, reason: "Non-monotonic keystroke telemetry" };
      }
    }

    const span = samples[samples.length - 1].t - samples[0].t;
    if (span <= 0 || span > payload.durationMs + 5000 || span < payload.durationMs * 0.2) {
      return { ok: false, reason: "Telemetry span inconsistent with duration" };
    }

    if (samples.length >= 15) {
      const intervals: number[] = [];
      for (let i = 1; i < samples.length; i++) {
        intervals.push(samples[i].t - samples[i - 1].t);
      }
      const mean = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
      const variance =
        intervals.reduce((sum, v) => sum + (v - mean) ** 2, 0) / intervals.length;
      const stddev = Math.sqrt(variance);
      if (stddev < 2) {
        return { ok: false, reason: "Automated constant-interval keystrokes detected" };
      }
    }
  }

  return { ok: true };
}
