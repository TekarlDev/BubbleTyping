"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { BubbleLogo } from "@/components/BubbleLogo";

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="relative z-10 border-t border-[var(--border-card)] bg-[var(--bg-card)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <BubbleLogo size={20} showWordmark={false} />
          <span className="font-semibold text-[var(--text-primary)]">
            bubbletyping.tech-karl.dev
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">
            •
          </span>
          <span>{t("footer.tagline")}</span>
        </div>

        <nav aria-label="Legal" className="flex items-center gap-4">
          <span className="hidden md:inline text-[var(--text-muted)]">
            {t("footer.offlineReady")}
          </span>
          <Link
            href="/impressum"
            className="font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
          >
            {t("footer.impressum")}
          </Link>
          <Link
            href="/datenschutz"
            className="font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
          >
            {t("footer.datenschutz")}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
