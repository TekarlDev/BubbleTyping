import { beforeEach, describe, expect, it } from "vitest";
import {
  batchScoresSchema,
  sanitizeDisplayName,
  scoreSubmissionSchema,
  shareCreateSchema,
  validateScorePlausibility,
} from "./antiCheat";
import {
  checkRateLimit,
  getClientIp,
  resetRateLimitStore,
} from "./rateLimit";
import type { ScoreSubmissionPayload } from "@/types/api";

function makeHumanTelemetry(count: number, durationMs: number) {
  const samples = [];
  let t = 120;
  const step = Math.max(25, (durationMs - 200) / Math.max(1, count - 1));
  for (let i = 0; i < count; i++) {
    const jitter = (i % 4) * 12 - 15;
    if (i > 0) {
      t = Math.max(samples[i - 1].t + 15, t + step + jitter);
    }
    samples.push({ t: Math.round(t), ok: i % 9 !== 0 });
  }
  return samples;
}

function makeValidTypingScore(
  overrides: Partial<ScoreSubmissionPayload> = {}
): ScoreSubmissionPayload {
  const durationMs = overrides.durationMs ?? 30000;
  const wpm = overrides.wpm ?? 88;
  const expectedCorrect = wpm * 5 * (durationMs / 60000);
  const sampleCount = Math.max(15, Math.ceil(expectedCorrect * 0.6));

  return {
    clientId: "test-1",
    mode: "time",
    subMode: "30",
    language: "en",
    wpm,
    rawWpm: 92,
    accuracy: 96.5,
    consistency: 84,
    durationMs,
    telemetry: makeHumanTelemetry(sampleCount, durationMs),
    ...overrides,
  };
}

describe("validateScorePlausibility", () => {
  it("accepts a plausible typing session", () => {
    const res = validateScorePlausibility(makeValidTypingScore());
    expect(res.ok).toBe(true);
  });

  it("rejects superhuman WPM above 260", () => {
    const res = validateScorePlausibility(makeValidTypingScore({ wpm: 261, rawWpm: 270 }));
    expect(res.ok).toBe(false);
  });

  it("rejects rawWpm above 320", () => {
    const res = validateScorePlausibility(makeValidTypingScore({ wpm: 200, rawWpm: 325 }));
    expect(res.ok).toBe(false);
  });

  it("rejects net WPM exceeding raw WPM by more than 5", () => {
    const res = validateScorePlausibility(makeValidTypingScore({ wpm: 110, rawWpm: 100 }));
    expect(res.ok).toBe(false);
  });

  it("enforces minimum duration of 1500ms for words/10", () => {
    const tooFast = validateScorePlausibility(
      makeValidTypingScore({ mode: "words", subMode: "10", durationMs: 1200 })
    );
    expect(tooFast.ok).toBe(false);

    const ok = validateScorePlausibility(
      makeValidTypingScore({ mode: "words", subMode: "10", durationMs: 1800 })
    );
    expect(ok.ok).toBe(true);
  });

  it("rejects missing or insufficient telemetry for typing scores", () => {
    const missing = validateScorePlausibility(
      makeValidTypingScore({ telemetry: undefined })
    );
    expect(missing.ok).toBe(false);

    const tooShort = validateScorePlausibility(
      makeValidTypingScore({
        wpm: 90,
        durationMs: 30000,
        telemetry: makeHumanTelemetry(5, 30000),
      })
    );
    expect(tooShort.ok).toBe(false);

    const allMissed = validateScorePlausibility(
      makeValidTypingScore({
        wpm: 90,
        durationMs: 30000,
        telemetry: makeHumanTelemetry(120, 30000).map((s) => ({
          ...s,
          ok: false,
        })),
      })
    );
    expect(allMissed.ok).toBe(false);
  });

  it("enforces minimum duration of 1000ms for other typing modes", () => {
    const res = validateScorePlausibility(makeValidTypingScore({ durationMs: 800 }));
    expect(res.ok).toBe(false);
  });

  it("accepts human-like jittered telemetry", () => {
    const telemetry = makeHumanTelemetry(65, 15000);
    const res = validateScorePlausibility(
      makeValidTypingScore({ durationMs: 15000, telemetry })
    );
    expect(res.ok).toBe(true);
  });

  it("rejects non-monotonic telemetry timestamps", () => {
    const telemetry = makeHumanTelemetry(12, 10000);
    telemetry[5].t = telemetry[4].t - 10;
    const res = validateScorePlausibility(
      makeValidTypingScore({ durationMs: 10000, telemetry })
    );
    expect(res.ok).toBe(false);
  });

  it("rejects constant-interval bot telemetry", () => {
    const telemetry = Array.from({ length: 20 }, (_, i) => ({
      t: 100 + i * 50,
      ok: true,
    }));
    const res = validateScorePlausibility(
      makeValidTypingScore({ durationMs: 1200, telemetry })
    );
    expect(res.ok).toBe(false);
  });

  it("validates arcade scores and waves", () => {
    const validArcade = validateScorePlausibility({
      mode: "arcade",
      subMode: "normal",
      language: "en",
      wpm: 0,
      rawWpm: 0,
      accuracy: 92,
      consistency: 100,
      arcadeScore: 12450,
      arcadeWave: 7,
      durationMs: 42000,
    });
    expect(validArcade.ok).toBe(true);

    const badScore = validateScorePlausibility({
      mode: "arcade",
      subMode: "hard",
      language: "en",
      wpm: 0,
      rawWpm: 0,
      accuracy: 100,
      consistency: 100,
      arcadeScore: 999999,
      arcadeWave: 5,
      durationMs: 42000,
    });
    expect(badScore.ok).toBe(false);

    const badWave = validateScorePlausibility({
      mode: "arcade",
      subMode: "easy",
      language: "en",
      wpm: 0,
      rawWpm: 0,
      accuracy: 100,
      consistency: 100,
      arcadeScore: 500,
      arcadeWave: 0,
      durationMs: 4000,
    });
    expect(badWave.ok).toBe(false);

    const tooShortArcade = validateScorePlausibility({
      mode: "arcade",
      subMode: "normal",
      language: "en",
      wpm: 0,
      rawWpm: 0,
      accuracy: 100,
      consistency: 100,
      arcadeScore: 500,
      arcadeWave: 1,
      durationMs: 500,
    });
    expect(tooShortArcade.ok).toBe(false);
  });
});

describe("Zod schemas and sanitization", () => {
  it("validates batch score limits (max 25)", () => {
    const valid = scoreSubmissionSchema.safeParse(makeValidTypingScore());
    expect(valid.success).toBe(true);

    const tooMany = batchScoresSchema.safeParse({
      scores: Array.from({ length: 26 }, () => makeValidTypingScore()),
    });
    expect(tooMany.success).toBe(false);
  });

  it("validates share creation payload and sanitizes displayName", () => {
    const parsed = shareCreateSchema.safeParse({
      displayName: "  <script>Karl</script>  ",
      mode: "time",
      subMode: "60",
      language: "de",
      wpm: 95,
      rawWpm: 100,
      accuracy: 97,
      consistency: 88,
    });
    expect(parsed.success).toBe(true);
    expect(sanitizeDisplayName("  <Karl>\n\tDev  ")).toBe("KarlDev");
    expect(sanitizeDisplayName("   ")).toBe("Anonymous");
  });
});

describe("checkRateLimit & getClientIp", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("allows up to limit requests and blocks thereafter until window slides", () => {
    const now = 1_000_000;
    const r1 = checkRateLimit("ip:1", 2, 10_000, now);
    const r2 = checkRateLimit("ip:1", 2, 10_000, now + 100);
    const r3 = checkRateLimit("ip:1", 2, 10_000, now + 200);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);

    // After window slides past first request
    const r4 = checkRateLimit("ip:1", 2, 10_000, now + 10_001);
    expect(r4.allowed).toBe(true);
  });

  it("extracts IP from CF-Connecting-IP or first X-Forwarded-For", () => {
    const cfReq = new Request("https://example.com", {
      headers: {
        "cf-connecting-ip": "203.0.113.9",
        "x-forwarded-for": "198.51.100.1, 10.0.0.1",
      },
    });
    expect(getClientIp(cfReq)).toBe("203.0.113.9");

    const xffReq = new Request("https://example.com", {
      headers: {
        "x-forwarded-for": "198.51.100.2, 10.0.0.1",
      },
    });
    expect(getClientIp(xffReq)).toBe("198.51.100.2");
  });
});
