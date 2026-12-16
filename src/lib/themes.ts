import type { ThemeId } from "@/types/typing";

export const THEME_STORAGE_KEY = "bt_theme";
export const DEFAULT_THEME: ThemeId = "bubble-pastel";

export interface ThemeDefinition {
  id: ThemeId;
  label: string;
  isDark: boolean;
  previewColors: [string, string, string];
  accent: string;
}

export const THEMES: ThemeDefinition[] = [
  {
    id: "bubble-pastel",
    label: "Bubble Pastel",
    isDark: false,
    previewColors: ["#5ea9f0", "#b8b8ff", "#f6c8e8"],
    accent: "#007fff",
  },
  {
    id: "deep-ocean",
    label: "Deep Ocean",
    isDark: true,
    previewColors: ["#061326", "#0d2544", "#38bdf8"],
    accent: "#38bdf8",
  },
  {
    id: "sunset-bubbles",
    label: "Sunset Bubbles",
    isDark: false,
    previewColors: ["#fdbb84", "#fb7185", "#a855f7"],
    accent: "#f97316",
  },
  {
    id: "minimal-light",
    label: "Minimal Light",
    isDark: false,
    previewColors: ["#f8fafc", "#e2e8f0", "#0284c7"],
    accent: "#0284c7",
  },
  {
    id: "high-contrast",
    label: "High Contrast",
    isDark: true,
    previewColors: ["#000000", "#141417", "#00e5ff"],
    accent: "#00e5ff",
  },
];

const THEME_IDS = new Set<string>(THEMES.map((t) => t.id));

export function isValidTheme(value: unknown): value is ThemeId {
  return typeof value === "string" && THEME_IDS.has(value);
}

export function getStoredTheme(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidTheme(stored)) return stored;
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return DEFAULT_THEME;
}

export function applyTheme(theme: ThemeId): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", theme);
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
    window.dispatchEvent(new CustomEvent("theme:change", { detail: { theme } }));
  }
}
