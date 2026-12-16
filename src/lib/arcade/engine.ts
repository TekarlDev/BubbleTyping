import { EN_WORDS } from "@/data/words/en";
import { DE_WORDS } from "@/data/words/de";
import { FR_WORDS } from "@/data/words/fr";
import type {
  ArcadeBubble,
  ArcadeDifficulty,
  ArcadeGameState,
  BubbleKind,
} from "@/types/arcade";
import type { LanguageCode } from "@/types/typing";

const WORD_CORPORA: Record<LanguageCode, string[]> = {
  en: EN_WORDS,
  de: DE_WORDS,
  fr: FR_WORDS,
};

const STARTING_LIVES: Record<ArcadeDifficulty, number> = {
  easy: 5,
  normal: 4,
  hard: 3,
};

const BASE_SPEED: Record<ArcadeDifficulty, number> = {
  easy: 0.055,
  normal: 0.08,
  hard: 0.11,
};

const BASE_SPAWN_MS: Record<ArcadeDifficulty, number> = {
  easy: 2400,
  normal: 1900,
  hard: 1450,
};

const MAX_BUBBLES: Record<ArcadeDifficulty, number> = {
  easy: 6,
  normal: 8,
  hard: 10,
};

let bubbleSeq = 0;

function nextBubbleId(): string {
  bubbleSeq += 1;
  return `b-${Date.now()}-${bubbleSeq}`;
}

export function createInitialArcadeState(
  difficulty: ArcadeDifficulty = "normal",
  language: LanguageCode = "en"
): ArcadeGameState {
  const lives = STARTING_LIVES[difficulty];
  return {
    status: "idle",
    difficulty,
    language,
    wave: 1,
    score: 0,
    combo: 0,
    maxCombo: 0,
    lives,
    maxLives: lives,
    wordsPopped: 0,
    totalKeystrokes: 0,
    correctKeystrokes: 0,
    bubbles: [],
    lockedBubbleId: null,
    slowMoMs: 0,
    doubleScoreMs: 0,
    elapsedMs: 0,
    nextSpawnMs: 250,
    waveWordsRemaining: 10,
  };
}

function getSpawnIntervalMs(difficulty: ArcadeDifficulty, wave: number): number {
  const base = BASE_SPAWN_MS[difficulty];
  return Math.max(650, base - (wave - 1) * 140);
}

function pickBubbleWord(
  language: LanguageCode,
  wave: number,
  existingBubbles: ArcadeBubble[],
  rng: () => number
): string {
  const corpus = WORD_CORPORA[language] ?? EN_WORDS;
  const minLen = wave === 1 ? 2 : 3;
  const maxLen = wave === 1 ? 5 : wave === 2 ? 7 : 10;

  const existingWords = new Set(existingBubbles.map((b) => b.word.toLowerCase()));
  const existingStarts = new Set(
    existingBubbles.map((b) => b.word[0]?.toLowerCase()).filter(Boolean)
  );

  const lengthFiltered = corpus.filter(
    (w) => w.length >= minLen && w.length <= maxLen && !existingWords.has(w.toLowerCase())
  );
  const pool = lengthFiltered.length > 0 ? lengthFiltered : corpus;

  const uniqueStartPool = pool.filter(
    (w) => !existingStarts.has(w[0]?.toLowerCase() ?? "")
  );
  const finalPool = uniqueStartPool.length > 0 ? uniqueStartPool : pool;

  const idx = Math.floor(rng() * finalPool.length);
  return (finalPool[idx] ?? "bubble").normalize("NFC");
}

function pickBubbleKind(rng: () => number): BubbleKind {
  const roll = rng();
  if (roll < 0.06) return "ice";
  if (roll < 0.12) return "gold";
  if (roll < 0.16) return "bomb";
  return "normal";
}

function spawnBubble(
  state: ArcadeGameState,
  existingBubbles: ArcadeBubble[],
  rng: () => number
): ArcadeBubble {
  const word = pickBubbleWord(state.language, state.wave, existingBubbles, rng);
  const kind = pickBubbleKind(rng);
  const waveScale = 1 + (state.wave - 1) * 0.12;
  const speed = BASE_SPEED[state.difficulty] * waveScale * (0.88 + rng() * 0.24);
  const radius = Math.min(48, Math.max(28, 22 + word.length * 3.2));

  const x = Math.min(0.86, Math.max(0.14, 0.14 + rng() * 0.72));

  return {
    id: nextBubbleId(),
    word,
    typedCount: 0,
    x,
    y: 0.03,
    speed,
    kind,
    radius,
    hueOffset: Math.floor(rng() * 360),
  };
}

export function stepArcadeState(
  state: ArcadeGameState,
  dtMs: number,
  rng: () => number = Math.random
): ArcadeGameState {
  if (state.status !== "playing" || dtMs <= 0) {
    return state;
  }

  const slowMoMs = Math.max(0, state.slowMoMs - dtMs);
  const doubleScoreMs = Math.max(0, state.doubleScoreMs - dtMs);
  const slowFactor = state.slowMoMs > 0 ? 0.4 : 1;
  const dtSec = dtMs / 1000;

  let lives = state.lives;
  let combo = state.combo;
  let lockedBubbleId = state.lockedBubbleId;
  const surviving: ArcadeBubble[] = [];

  for (const bubble of state.bubbles) {
    const nextY = bubble.y + bubble.speed * dtSec * slowFactor;
    if (nextY >= 1) {
      lives -= 1;
      combo = 0;
      if (lockedBubbleId === bubble.id) {
        lockedBubbleId = null;
      }
    } else {
      surviving.push({ ...bubble, y: nextY });
    }
  }

  if (lives <= 0) {
    return {
      ...state,
      status: "gameover",
      lives: 0,
      combo: 0,
      lockedBubbleId: null,
      bubbles: surviving,
      slowMoMs,
      doubleScoreMs,
      elapsedMs: state.elapsedMs + dtMs,
    };
  }

  let nextSpawnMs = state.nextSpawnMs - dtMs;
  const maxOnScreen = MAX_BUBBLES[state.difficulty] + Math.min(4, state.wave - 1);
  const interval = getSpawnIntervalMs(state.difficulty, state.wave);

  while (nextSpawnMs <= 0) {
    if (surviving.length < maxOnScreen) {
      surviving.push(spawnBubble(state, surviving, rng));
    }
    nextSpawnMs += interval;
  }

  return {
    ...state,
    lives,
    combo,
    lockedBubbleId,
    bubbles: surviving,
    slowMoMs,
    doubleScoreMs,
    elapsedMs: state.elapsedMs + dtMs,
    nextSpawnMs,
  };
}

export interface ArcadeCharResult {
  state: ArcadeGameState;
  matched: boolean;
  popped: ArcadeBubble[];
  pointsEarned: number;
}

export function processArcadeChar(
  state: ArcadeGameState,
  rawChar: string
): ArcadeCharResult {
  if (state.status !== "playing") {
    return { state, matched: false, popped: [], pointsEarned: 0 };
  }

  const char = rawChar.normalize("NFC").toLowerCase();
  if (!char || char.length !== 1) {
    return { state, matched: false, popped: [], pointsEarned: 0 };
  }

  let target: ArcadeBubble | undefined;

  if (state.lockedBubbleId) {
    target = state.bubbles.find((b) => b.id === state.lockedBubbleId);
  }

  if (!target) {
    // Deterministically lock onto the highest matching bubble (largest y)
    const candidates = state.bubbles.filter(
      (b) => (b.word[0]?.normalize("NFC").toLowerCase() ?? "") === char
    );
    if (candidates.length === 0) {
      return {
        state: {
          ...state,
          combo: 0,
          totalKeystrokes: state.totalKeystrokes + 1,
        },
        matched: false,
        popped: [],
        pointsEarned: 0,
      };
    }
    candidates.sort((a, b) => b.y - a.y);
    target = candidates[0];
  }

  const expectedChar =
    target.word[target.typedCount]?.normalize("NFC").toLowerCase() ?? "";

  if (char !== expectedChar) {
    return {
      state: {
        ...state,
        combo: 0,
        totalKeystrokes: state.totalKeystrokes + 1,
      },
      matched: false,
      popped: [],
      pointsEarned: 0,
    };
  }

  const nextTypedCount = target.typedCount + 1;
  const totalKeystrokes = state.totalKeystrokes + 1;
  const correctKeystrokes = state.correctKeystrokes + 1;

  // Partial word progress
  if (nextTypedCount < target.word.length) {
    const updatedBubbles = state.bubbles.map((b) =>
      b.id === target.id ? { ...b, typedCount: nextTypedCount } : b
    );
    return {
      state: {
        ...state,
        bubbles: updatedBubbles,
        lockedBubbleId: target.id,
        totalKeystrokes,
        correctKeystrokes,
      },
      matched: true,
      popped: [],
      pointsEarned: 0,
    };
  }

  // Bubble popped!
  const nextCombo = state.combo + 1;
  const maxCombo = Math.max(state.maxCombo, nextCombo);
  const comboMultiplier = 1 + Math.floor(nextCombo / 5) * 0.5;
  const doubleFactor = state.doubleScoreMs > 0 ? 2 : 1;

  let pointsEarned = Math.round(
    (target.word.length * 10 + state.wave * 5) * comboMultiplier * doubleFactor
  );
  let slowMoMs = state.slowMoMs;
  let doubleScoreMs = state.doubleScoreMs;
  const popped: ArcadeBubble[] = [target];
  let remainingBubbles = state.bubbles.filter((b) => b.id !== target.id);

  if (target.kind === "ice") {
    slowMoMs = 5000;
  } else if (target.kind === "gold") {
    doubleScoreMs = 6000;
    pointsEarned += 50;
  } else if (target.kind === "bomb") {
    const blasted = remainingBubbles.filter((b) => b.kind !== "bomb");
    remainingBubbles = remainingBubbles.filter((b) => b.kind === "bomb");
    for (const b of blasted) {
      popped.push(b);
      pointsEarned += b.word.length * 10;
    }
  }

  const wordsPopped = state.wordsPopped + popped.length;
  let wave = state.wave;
  let waveWordsRemaining = state.waveWordsRemaining - popped.length;

  if (waveWordsRemaining <= 0) {
    wave += 1;
    waveWordsRemaining = 8 + wave * 3;
  }

  return {
    state: {
      ...state,
      wave,
      waveWordsRemaining,
      score: state.score + pointsEarned,
      combo: nextCombo,
      maxCombo,
      wordsPopped,
      totalKeystrokes,
      correctKeystrokes,
      bubbles: remainingBubbles,
      lockedBubbleId: null,
      slowMoMs,
      doubleScoreMs,
    },
    matched: true,
    popped,
    pointsEarned,
  };
}

export function unlockArcadeBubble(state: ArcadeGameState): ArcadeGameState {
  if (!state.lockedBubbleId) {
    return state;
  }
  return {
    ...state,
    lockedBubbleId: null,
    bubbles: state.bubbles.map((b) =>
      b.id === state.lockedBubbleId ? { ...b, typedCount: 0 } : b
    ),
  };
}
