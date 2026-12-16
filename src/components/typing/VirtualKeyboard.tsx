"use client";

import React from "react";
import type { LanguageCode } from "@/types/typing";

export type FingerZone =
  | "l-pinky"
  | "l-ring"
  | "l-middle"
  | "l-index"
  | "r-index"
  | "r-middle"
  | "r-ring"
  | "r-pinky"
  | "thumb";

interface KeyDef {
  label: string;
  match?: string[];
  zone: FingerZone;
  width?: string;
}

const ZONE_COLORS: Record<FingerZone, string> = {
  "l-pinky": "border-b-2 border-b-rose-400/70",
  "l-ring": "border-b-2 border-b-amber-400/70",
  "l-middle": "border-b-2 border-b-emerald-400/70",
  "l-index": "border-b-2 border-b-sky-400/70",
  "r-index": "border-b-2 border-b-cyan-400/70",
  "r-middle": "border-b-2 border-b-emerald-400/70",
  "r-ring": "border-b-2 border-b-amber-400/70",
  "r-pinky": "border-b-2 border-b-rose-400/70",
  thumb: "border-b-2 border-b-indigo-400/70",
};

const LAYOUTS: Record<LanguageCode, KeyDef[][]> = {
  en: [
    [
      { label: "1", zone: "l-pinky" },
      { label: "2", zone: "l-ring" },
      { label: "3", zone: "l-middle" },
      { label: "4", zone: "l-index" },
      { label: "5", zone: "l-index" },
      { label: "6", zone: "r-index" },
      { label: "7", zone: "r-index" },
      { label: "8", zone: "r-middle" },
      { label: "9", zone: "r-ring" },
      { label: "0", zone: "r-pinky" },
      { label: "-", zone: "r-pinky" },
      { label: "=", zone: "r-pinky" },
    ],
    [
      { label: "q", zone: "l-pinky" },
      { label: "w", zone: "l-ring" },
      { label: "e", zone: "l-middle" },
      { label: "r", zone: "l-index" },
      { label: "t", zone: "l-index" },
      { label: "y", zone: "r-index" },
      { label: "u", zone: "r-index" },
      { label: "i", zone: "r-middle" },
      { label: "o", zone: "r-ring" },
      { label: "p", zone: "r-pinky" },
      { label: "[", zone: "r-pinky" },
      { label: "]", zone: "r-pinky" },
    ],
    [
      { label: "a", zone: "l-pinky" },
      { label: "s", zone: "l-ring" },
      { label: "d", zone: "l-middle" },
      { label: "f", zone: "l-index" },
      { label: "g", zone: "l-index" },
      { label: "h", zone: "r-index" },
      { label: "j", zone: "r-index" },
      { label: "k", zone: "r-middle" },
      { label: "l", zone: "r-ring" },
      { label: ";", zone: "r-pinky" },
      { label: "'", zone: "r-pinky" },
    ],
    [
      { label: "z", zone: "l-pinky" },
      { label: "x", zone: "l-ring" },
      { label: "c", zone: "l-middle" },
      { label: "v", zone: "l-index" },
      { label: "b", zone: "l-index" },
      { label: "n", zone: "r-index" },
      { label: "m", zone: "r-index" },
      { label: ",", zone: "r-middle" },
      { label: ".", zone: "r-ring" },
      { label: "/", zone: "r-pinky" },
    ],
    [{ label: "Space", match: [" "], zone: "thumb", width: "w-56 sm:w-72" }],
  ],
  de: [
    [
      { label: "1", zone: "l-pinky" },
      { label: "2", zone: "l-ring" },
      { label: "3", zone: "l-middle" },
      { label: "4", zone: "l-index" },
      { label: "5", zone: "l-index" },
      { label: "6", zone: "r-index" },
      { label: "7", zone: "r-index" },
      { label: "8", zone: "r-middle" },
      { label: "9", zone: "r-ring" },
      { label: "0", zone: "r-pinky" },
      { label: "ß", zone: "r-pinky" },
    ],
    [
      { label: "q", zone: "l-pinky" },
      { label: "w", zone: "l-ring" },
      { label: "e", zone: "l-middle" },
      { label: "r", zone: "l-index" },
      { label: "t", zone: "l-index" },
      { label: "z", zone: "r-index" },
      { label: "u", zone: "r-index" },
      { label: "i", zone: "r-middle" },
      { label: "o", zone: "r-ring" },
      { label: "p", zone: "r-pinky" },
      { label: "ü", zone: "r-pinky" },
    ],
    [
      { label: "a", zone: "l-pinky" },
      { label: "s", zone: "l-ring" },
      { label: "d", zone: "l-middle" },
      { label: "f", zone: "l-index" },
      { label: "g", zone: "l-index" },
      { label: "h", zone: "r-index" },
      { label: "j", zone: "r-index" },
      { label: "k", zone: "r-middle" },
      { label: "l", zone: "r-ring" },
      { label: "ö", zone: "r-pinky" },
      { label: "ä", zone: "r-pinky" },
    ],
    [
      { label: "y", zone: "l-pinky" },
      { label: "x", zone: "l-ring" },
      { label: "c", zone: "l-middle" },
      { label: "v", zone: "l-index" },
      { label: "b", zone: "l-index" },
      { label: "n", zone: "r-index" },
      { label: "m", zone: "r-index" },
      { label: ",", zone: "r-middle" },
      { label: ".", zone: "r-ring" },
      { label: "-", zone: "r-pinky" },
    ],
    [{ label: "Leertaste", match: [" "], zone: "thumb", width: "w-56 sm:w-72" }],
  ],
  fr: [
    [
      { label: "1", match: ["1", "&"], zone: "l-pinky" },
      { label: "2", match: ["2", "é"], zone: "l-ring" },
      { label: "3", match: ["3", '"'], zone: "l-middle" },
      { label: "4", match: ["4", "'"], zone: "l-index" },
      { label: "5", match: ["5", "("], zone: "l-index" },
      { label: "6", match: ["6", "-"], zone: "r-index" },
      { label: "7", match: ["7", "è"], zone: "r-index" },
      { label: "8", match: ["8", "_"], zone: "r-middle" },
      { label: "9", match: ["9", "ç"], zone: "r-ring" },
      { label: "0", match: ["0", "à"], zone: "r-pinky" },
    ],
    [
      { label: "a", match: ["a", "à", "â"], zone: "l-pinky" },
      { label: "z", zone: "l-ring" },
      { label: "e", match: ["e", "é", "è", "ê", "ë"], zone: "l-middle" },
      { label: "r", zone: "l-index" },
      { label: "t", zone: "l-index" },
      { label: "y", zone: "r-index" },
      { label: "u", match: ["u", "ù", "û"], zone: "r-index" },
      { label: "i", match: ["i", "î", "ï"], zone: "r-middle" },
      { label: "o", match: ["o", "ô", "œ"], zone: "r-ring" },
      { label: "p", zone: "r-pinky" },
    ],
    [
      { label: "q", zone: "l-pinky" },
      { label: "s", zone: "l-ring" },
      { label: "d", zone: "l-middle" },
      { label: "f", zone: "l-index" },
      { label: "g", zone: "l-index" },
      { label: "h", zone: "r-index" },
      { label: "j", zone: "r-index" },
      { label: "k", zone: "r-middle" },
      { label: "l", zone: "r-ring" },
      { label: "m", zone: "r-pinky" },
      { label: "ù", zone: "r-pinky" },
    ],
    [
      { label: "w", zone: "l-pinky" },
      { label: "x", zone: "l-ring" },
      { label: "c", match: ["c", "ç"], zone: "l-middle" },
      { label: "v", zone: "l-index" },
      { label: "b", zone: "l-index" },
      { label: "n", zone: "r-index" },
      { label: ",", zone: "r-index" },
      { label: ";", zone: "r-middle" },
      { label: ":", zone: "r-ring" },
      { label: "!", zone: "r-pinky" },
    ],
    [{ label: "Espace", match: [" "], zone: "thumb", width: "w-56 sm:w-72" }],
  ],
};

interface VirtualKeyboardProps {
  language: LanguageCode;
  activeKey?: string | null;
  expectedKey?: string | null;
  visible?: boolean;
}

const SHIFTED_SYMBOLS = new Set([
  "!",
  "?",
  ":",
  ";",
  '"',
  "@",
  "#",
  "(",
  ")",
  "_",
  "+",
  "*",
  "&",
  "%",
  "$",
  "=",
  "/",
  "§",
  "°",
  ">",
]);

export function VirtualKeyboard({
  language,
  activeKey,
  expectedKey,
  visible = true,
}: VirtualKeyboardProps) {
  if (!visible) return null;

  const rows = LAYOUTS[language] ?? LAYOUTS.en;
  const normalizedActive = activeKey?.toLowerCase() ?? null;
  const normalizedExpected = expectedKey?.toLowerCase() ?? null;
  const needsShift = Boolean(
    expectedKey &&
      ((expectedKey !== expectedKey.toLowerCase() &&
        expectedKey === expectedKey.toUpperCase()) ||
        SHIFTED_SYMBOLS.has(expectedKey))
  );
  const shiftPressed = activeKey === "Shift";

  const matchesKey = (def: KeyDef, target: string | null) => {
    if (!target) return false;
    if (def.match) {
      return def.match.some((m) => m.toLowerCase() === target);
    }
    return def.label.toLowerCase() === target;
  };

  return (
    <div
      className="w-full max-w-2xl mx-auto rounded-2xl border p-3 sm:p-4 select-none transition-all"
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border-card)",
      }}
      aria-hidden="true"
    >
      <div className="flex flex-col gap-1.5 items-center">
        {rows.map((row, rIdx) => (
          <div key={rIdx} className="flex gap-1 sm:gap-1.5 justify-center w-full">
            {rIdx === rows.length - 1 && (
              <div
                className={[
                  "h-8 sm:h-10 px-2.5 sm:px-3 rounded-lg border flex items-center justify-center text-[11px] font-mono font-semibold transition-all duration-75",
                  ZONE_COLORS["l-pinky"],
                  shiftPressed ? "scale-95 shadow-inner" : "",
                ].join(" ")}
                style={{
                  backgroundColor: shiftPressed
                    ? "var(--accent)"
                    : needsShift
                      ? "var(--bg-card-strong)"
                      : "transparent",
                  borderColor: needsShift ? "var(--accent)" : "var(--border-card)",
                  color: shiftPressed
                    ? "#ffffff"
                    : needsShift
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  boxShadow: needsShift
                    ? "0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent)"
                    : undefined,
                }}
              >
                ⇧ Shift
              </div>
            )}
            {row.map((keyDef, kIdx) => {
              const isPressed = matchesKey(keyDef, normalizedActive);
              const isExpected = matchesKey(keyDef, normalizedExpected);

              return (
                <div
                  key={`${rIdx}-${kIdx}-${keyDef.label}`}
                  className={[
                    "h-8 sm:h-10 rounded-lg border flex items-center justify-center text-xs sm:text-sm font-mono font-medium transition-all duration-75",
                    keyDef.width ?? "w-7 sm:w-9",
                    ZONE_COLORS[keyDef.zone],
                    isPressed ? "scale-95 shadow-inner" : "",
                  ].join(" ")}
                  style={{
                    backgroundColor: isPressed
                      ? "var(--accent)"
                      : isExpected
                        ? "var(--bg-card-strong)"
                        : "transparent",
                    borderColor: isExpected
                      ? "var(--accent)"
                      : "var(--border-card)",
                    color: isPressed
                      ? "#ffffff"
                      : isExpected
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    boxShadow: isExpected
                      ? "0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent)"
                      : undefined,
                  }}
                >
                  {keyDef.label.length === 1
                    ? keyDef.label.toUpperCase()
                    : keyDef.label}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
