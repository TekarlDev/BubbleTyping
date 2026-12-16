"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Command, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const items: { keys: string[]; altKeys?: string[]; label: string }[] = [
    { keys: ["Tab", "Enter"], label: t("shortcuts.restart") },
    { keys: ["Shift", "Enter"], label: t("shortcuts.zenFinish") },
    { keys: ["Esc"], label: t("shortcuts.focusInput") },
    { keys: ["Alt", "C"], label: t("shortcuts.toggleCap") },
    { keys: ["Alt", "P"], label: t("shortcuts.togglePunctuation") },
    { keys: ["Alt", "N"], label: t("shortcuts.toggleNumbers") },
    { keys: ["Alt", "K"], label: t("shortcuts.toggleKeyboard") },
    { keys: ["Alt", "G"], label: t("shortcuts.toggleGhost") },
    { keys: ["Alt", "M"], label: t("shortcuts.toggleAudio") },
    { keys: ["Alt", "T"], label: t("shortcuts.cycleTheme") },
    { keys: ["Alt", "H"], label: t("shortcuts.openHelp") },
    { keys: ["Enter"], label: t("shortcuts.arcadeStart") },
    { keys: ["Alt", "R"], altKeys: ["Tab", "Enter"], label: t("shortcuts.arcadeRestart") },
    { keys: ["Esc"], label: t("shortcuts.arcadeUnlock") },
    { keys: ["Alt", "Space"], label: t("shortcuts.arcadePause") },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t("shortcuts.title")}
      onClick={onClose}
    >
      <div
        className="glass-card-strong my-auto w-full max-w-lg rounded-3xl p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-card)] pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[var(--accent)]">
              <Command className="h-4 w-4" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                {t("shortcuts.title")}
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {t("shortcuts.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="divide-y divide-[var(--border-card)]">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-center justify-between gap-3 py-2 text-sm"
            >
              <span className="text-[var(--text-secondary)]">{item.label}</span>
              <span className="flex items-center gap-1 shrink-0">
                {item.keys.map((k, kIdx) => (
                  <span key={kIdx} className="inline-flex items-center gap-1">
                    {kIdx > 0 && (
                      <span className="text-xs text-[var(--text-muted)]">+</span>
                    )}
                    <kbd className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--text-primary)] shadow-xs">
                      {k}
                    </kbd>
                  </span>
                ))}
                {item.altKeys && (
                  <>
                    <span className="text-xs text-[var(--text-muted)] mx-0.5">/</span>
                    {item.altKeys.map((k, kIdx) => (
                      <span key={`alt-${kIdx}`} className="inline-flex items-center gap-1">
                        {kIdx > 0 && (
                          <span className="text-xs text-[var(--text-muted)]">+</span>
                        )}
                        <kbd className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--text-primary)] shadow-xs">
                          {k}
                        </kbd>
                      </span>
                    ))}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body
  );
}
