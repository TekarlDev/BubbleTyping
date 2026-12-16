"use client";

import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

export function DatenschutzClient({ contactEmail }: { contactEmail: string }) {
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
            <Lock className="h-4 w-4" />
            <span>DSGVO / GDPR</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {t("legal.datenschutz")}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {t("legal.lastUpdated", { date: "2026-12-16" })}
          </p>
        </header>

        <div className="space-y-5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              1. Local-First Speicherung (IndexedDB &amp; localStorage)
            </h2>
            <p>
              BubbleTyping 2.0 ist nach dem Prinzip <strong>Privacy by Design</strong>{" "}
              entwickelt. Ihre Tipp-Ergebnisse, WPM-Statistiken, Tasten-Heatmaps und
              Arcade-Highscores werden primär lokal in der <code>IndexedDB</code> Ihres
              Browsers gespeichert. Einstellungen wie Theme (<code>bt_theme</code>),
              Sprache (<code>bt_locale</code>) und Audio-Stummschaltung (
              <code>bt_muted</code>) verbleiben in <code>localStorage</code> auf Ihrem
              Endgerät.
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              English: Typing sessions, WPM stats, keystroke heatmaps, and preferences
              are stored locally in your browser&apos;s IndexedDB and localStorage and
              never leave your device unless you explicitly choose to sign in.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              2. Keine Tracking-Cookies &amp; Keine externen Fonts
            </h2>
            <p>
              Diese Anwendung verwendet <strong>keine</strong> Werbe-, Analyse- oder
              Tracking-Cookies und lädt keine externen Schriftarten (z. B. Google Fonts)
              oder Drittanbieter-Tracker. Ein Cookie-Banner ist mangels einwilligungs­pflichtiger
              Cookies nicht erforderlich.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              3. Optionale Anmeldung (GitHub / Google OAuth)
            </h2>
            <p>
              Sie können BubbleTyping vollständig im Gast-Modus nutzen. Wenn Sie sich
              optional über GitHub oder Google OAuth anmelden, um Scores auf der
              Bestenliste zu veröffentlichen, verarbeiten wir ausschließlich Ihre
              Basis-Profildaten (Anzeigename, Avatar-URL, Provider-ID) sowie Ihre
              eingereichten Spielstände (Art. 6 Abs. 1 lit. b DSGVO). Ein notwendiges
              HTTP-Only Session-Cookie dient ausschließlich der Authentifizierung.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              4. Infrastruktur &amp; Cloudflare Proxy
            </h2>
            <p>
              Die Auslieferung von <code>bubbletyping.tech-karl.dev</code> erfolgt über
              einen vorgeschalteten Cloudflare-Proxy zum Schutz vor DDoS-Angriffen und
              zur TLS-Verschlüsselung. Dabei werden technisch notwendige Verbindungsdaten
              (z. B. IP-Adresse, Zeitstempel, HTTP-Status) temporär in Sicherheits-Logs
              verarbeitet (Art. 6 Abs. 1 lit. f DSGVO).
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              5. Ihre Rechte (Auskunft &amp; Löschung)
            </h2>
            <p>
              Lokal gespeicherte Daten können Sie jederzeit direkt im Dashboard oder über
              die Browser-Einstellungen löschen. Bei Fragen zur Datenverarbeitung oder
              zur Löschung eines optionalen Cloud-Kontos wenden Sie sich bitte an{" "}
              <span className="font-mono text-[var(--text-primary)]">
                {contactEmail}
              </span>
              .
            </p>
          </section>
        </div>
      </section>
    </article>
  );
}
