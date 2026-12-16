"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

export default function ImpressumPage() {
  const { t } = useI18n();

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] backdrop-blur-md transition-colors hover:bg-[var(--bg-card-strong)]"
      >
        <ArrowLeft className="h-4 w-4 text-[var(--accent)]" />
        <span>{t("legal.backHome")}</span>
      </Link>

      <section className="glass-card-strong rounded-3xl p-6 sm:p-8 shadow-lg space-y-6">
        <header className="space-y-2 border-b border-[var(--border-card)] pb-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
            <ShieldCheck className="h-4 w-4" />
            <span>bubbletyping.tech-karl.dev</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {t("legal.impressum")}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {t("legal.lastUpdated", { date: "2026-12-16" })}
          </p>
        </header>

        <div className="space-y-5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Angaben gemäß § 5 DDG (Information pursuant to § 5 DDG)
            </h2>
            <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4 space-y-1">
              <p className="font-semibold text-[var(--text-primary)]">
                [Placeholder / Operator: tech-karl.dev]
              </p>
              <p>[Name / Responsible Person — Replace before public commercial use]</p>
              <p>[Street &amp; House Number, Postal Code, City, Germany]</p>
              <p>
                E-Mail:{" "}
                <span className="font-mono text-[var(--text-primary)]">
                  contact@tech-karl.dev
                </span>
              </p>
              <p>
                Website:{" "}
                <span className="font-mono text-[var(--text-primary)]">
                  https://bubbletyping.tech-karl.dev
                </span>
              </p>
            </div>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Verantwortlich für den Inhalt (§ 18 Abs. 2 MStV)
            </h2>
            <p>
              [Placeholder / Operator: tech-karl.dev] — Anschrift wie oben angegeben.
              Dieses Projekt ist eine nicht-kommerzielle, datensparsame Webanwendung
              zum Training der Schreibgeschwindigkeit.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Haftung für Inhalte &amp; Links / Liability Notice
            </h2>
            <p>
              All contents of BubbleTyping 2.0 are created with great care. However, no
              guarantee can be given for the completeness, accuracy, or permanent
              availability of the service. External links (such as optional OAuth
              providers) are the responsibility of their respective operators.
            </p>
          </section>
        </div>
      </section>
    </article>
  );
}
