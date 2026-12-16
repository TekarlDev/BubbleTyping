import { describe, expect, it } from "vitest";
import {
  createInitialArcadeState,
  processArcadeChar,
  stepArcadeState,
  unlockArcadeBubble,
} from "./engine";
import type { ArcadeBubble, ArcadeGameState } from "@/types/arcade";

function makeBubble(
  id: string,
  word: string,
  y: number,
  kind: ArcadeBubble["kind"] = "normal"
): ArcadeBubble {
  return {
    id,
    word,
    typedCount: 0,
    x: 0.5,
    y,
    speed: 0.2,
    kind,
    radius: 34,
    hueOffset: 180,
  };
}

function playingState(overrides: Partial<ArcadeGameState> = {}): ArcadeGameState {
  return {
    ...createInitialArcadeState("normal", "en"),
    status: "playing",
    nextSpawnMs: 999999,
    ...overrides,
  };
}

describe("createInitialArcadeState", () => {
  it("sets starting lives per difficulty", () => {
    expect(createInitialArcadeState("easy", "en").lives).toBe(5);
    expect(createInitialArcadeState("normal", "de").lives).toBe(4);
    expect(createInitialArcadeState("hard", "fr").lives).toBe(3);
  });
});

describe("stepArcadeState", () => {
  it("advances bubbles upward and applies slow-mo scaling", () => {
    const b1 = makeBubble("b1", "sky", 0.2);
    const normal = playingState({ bubbles: [b1] });
    const afterNormal = stepArcadeState(normal, 1000);
    expect(afterNormal.bubbles[0].y).toBeCloseTo(0.4, 5);

    const slow = playingState({ bubbles: [b1], slowMoMs: 3000 });
    const afterSlow = stepArcadeState(slow, 1000);
    expect(afterSlow.bubbles[0].y).toBeCloseTo(0.28, 5);
    expect(afterSlow.slowMoMs).toBe(2000);
  });

  it("decrements lives, clears lock, and triggers gameover when bubbles escape", () => {
    const b1 = makeBubble("b1", "top", 0.95);
    const state = playingState({
      lives: 1,
      combo: 4,
      lockedBubbleId: "b1",
      bubbles: [b1],
    });
    const next = stepArcadeState(state, 500);
    expect(next.lives).toBe(0);
    expect(next.combo).toBe(0);
    expect(next.lockedBubbleId).toBeNull();
    expect(next.status).toBe("gameover");
  });

  it("spawns new bubbles when nextSpawnMs reaches 0", () => {
    const state = playingState({ nextSpawnMs: 100 });
    const next = stepArcadeState(state, 200, () => 0.5);
    expect(next.bubbles.length).toBe(1);
  });

  it("clamps spawned bubble x position within [0.14, 0.86]", () => {
    const state = playingState({ nextSpawnMs: 50 });
    const leftEdge = stepArcadeState(state, 100, () => 0);
    const rightEdge = stepArcadeState(state, 100, () => 0.999999);
    expect(leftEdge.bubbles[0].x).toBeGreaterThanOrEqual(0.14);
    expect(leftEdge.bubbles[0].x).toBeLessThanOrEqual(0.86);
    expect(rightEdge.bubbles[0].x).toBeGreaterThanOrEqual(0.14);
    expect(rightEdge.bubbles[0].x).toBeLessThanOrEqual(0.86);
  });
});

describe("processArcadeChar & unlockArcadeBubble", () => {
  it("locks onto the highest bubble (largest y) when two share a prefix", () => {
    const low = makeBubble("low", "cat", 0.2);
    const high = makeBubble("high", "car", 0.75);
    const state = playingState({ bubbles: [low, high] });

    const res = processArcadeChar(state, "c");
    expect(res.matched).toBe(true);
    expect(res.state.lockedBubbleId).toBe("high");
    expect(res.state.bubbles.find((b) => b.id === "high")?.typedCount).toBe(1);
    expect(res.state.bubbles.find((b) => b.id === "low")?.typedCount).toBe(0);
  });

  it("unlocks and resets typedCount on Escape", () => {
    const b = { ...makeBubble("b1", "wave", 0.4), typedCount: 2 };
    const state = playingState({ bubbles: [b], lockedBubbleId: "b1" });

    const unlocked = unlockArcadeBubble(state);
    expect(unlocked.lockedBubbleId).toBeNull();
    expect(unlocked.bubbles[0].typedCount).toBe(0);
  });

  it("resets combo on wrong keystroke", () => {
    const b = makeBubble("b1", "fox", 0.5);
    const state = playingState({ bubbles: [b], combo: 5 });

    const res = processArcadeChar(state, "z");
    expect(res.matched).toBe(false);
    expect(res.state.combo).toBe(0);
    expect(res.state.totalKeystrokes).toBe(1);
  });

  it("activates ice, gold, and bomb special bubble effects", () => {
    // Ice bubble
    let s = playingState({ bubbles: [makeBubble("ice1", "a", 0.5, "ice")] });
    let r = processArcadeChar(s, "a");
    expect(r.state.slowMoMs).toBe(5000);

    // Gold bubble
    s = playingState({ bubbles: [makeBubble("gold1", "b", 0.5, "gold")] });
    r = processArcadeChar(s, "b");
    expect(r.state.doubleScoreMs).toBe(6000);
    expect(r.pointsEarned).toBeGreaterThan(50);

    // Bomb bubble clears other non-bomb bubbles
    s = playingState({
      bubbles: [
        makeBubble("bomb1", "x", 0.5, "bomb"),
        makeBubble("n1", "word", 0.3, "normal"),
        makeBubble("n2", "play", 0.4, "normal"),
      ],
    });
    r = processArcadeChar(s, "x");
    expect(r.popped).toHaveLength(3);
    expect(r.state.bubbles).toHaveLength(0);
    expect(r.state.wordsPopped).toBe(3);
  });

  it("advances wave when waveWordsRemaining reaches 0", () => {
    const state = playingState({
      wave: 1,
      waveWordsRemaining: 1,
      bubbles: [makeBubble("b1", "go", 0.4)],
    });
    let res = processArcadeChar(state, "g");
    res = processArcadeChar(res.state, "o");
    expect(res.state.wave).toBe(2);
    expect(res.state.waveWordsRemaining).toBe(14);
  });

  it("normalizes NFD input to NFC to match accented characters", () => {
    const state = playingState({
      bubbles: [makeBubble("fr1", "élan", 0.5)],
    });
    const res = processArcadeChar(state, "e\u0301");
    expect(res.matched).toBe(true);
    expect(res.state.lockedBubbleId).toBe("fr1");
    expect(res.state.bubbles[0].typedCount).toBe(1);
  });

  it("preserves other bomb bubbles when a bomb bubble pops", () => {
    const state = playingState({
      bubbles: [
        makeBubble("bomb1", "x", 0.5, "bomb"),
        makeBubble("bomb2", "y", 0.4, "bomb"),
        makeBubble("n1", "sun", 0.3, "normal"),
      ],
    });
    const res = processArcadeChar(state, "x");
    expect(res.popped.map((b) => b.id)).toEqual(["bomb1", "n1"]);
    expect(res.state.bubbles.map((b) => b.id)).toEqual(["bomb2"]);
  });

  it("treats stepArcadeState as no-op when not playing or dtMs <= 0", () => {
    const idle = createInitialArcadeState("normal", "en");
    expect(stepArcadeState(idle, 1000)).toBe(idle);

    const playing = playingState({ bubbles: [makeBubble("b1", "top", 0.5)] });
    expect(stepArcadeState(playing, 0)).toBe(playing);
    expect(stepArcadeState(playing, -100)).toBe(playing);
  });
});
