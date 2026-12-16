"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, Palette } from "lucide-react";
import type { ThemeId } from "@/types/typing";
import { applyTheme, DEFAULT_THEME, getStoredTheme, THEMES } from "@/lib/themes";
import { useI18n } from "@/lib/i18n/context";

function subscribeTheme(callback: () => void) {
  window.addEventListener("theme:change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("theme:change", callback);
    window.removeEventListener("storage", callback);
  };
}

export function ThemeSwitcher() {
  const { t } = useI18n();
  const activeTheme = useSyncExternalStore(
    subscribeTheme,
    getStoredTheme,
    () => DEFAULT_THEME
  );
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const current = THEMES.find((item) => item.id === activeTheme) ?? THEMES[0];

  const handleSelect = (themeId: ThemeId) => {
    applyTheme(themeId);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("nav.theme")}
        className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium transition-colors border border-[var(--border-card)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-strong)] text-[var(--text-primary)]"
      >
        <Palette className="h-4 w-4 text-[var(--accent)]" />
        <span className="hidden sm:inline max-w-[100px] truncate">{current.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t("nav.theme")}
          className="absolute right-0 mt-2 w-52 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card-strong)] backdrop-blur-xl shadow-xl p-1.5 z-50"
        >
          {THEMES.map((theme) => {
            const isSelected = theme.id === activeTheme;
            return (
              <button
                key={theme.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(theme.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors ${
                  isSelected
                    ? "bg-[var(--accent)]/15 text-[var(--text-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/50 shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${theme.previewColors[0]}, ${theme.previewColors[1]}, ${theme.previewColors[2]})`,
                    }}
                  />
                  <span className="truncate">{theme.label}</span>
                </span>
                {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
