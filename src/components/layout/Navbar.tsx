"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Gamepad2,
  HelpCircle,
  Keyboard,
  Menu,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { AuthMeResponse, AuthUser } from "@/types/api";
import type { LanguageCode } from "@/types/typing";
import { useI18n } from "@/lib/i18n/context";
import { THEMES, applyTheme, getStoredTheme } from "@/lib/themes";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { AuthModal } from "@/components/auth/AuthModal";
import { ShortcutsModal } from "@/components/ShortcutsModal";

const AUDIO_STORAGE_KEY = "bt_muted";
const LOCALES: { code: LanguageCode; label: string }[] = [
  { code: "de", label: "DE" },
  { code: "en", label: "EN" },
  { code: "fr", label: "FR" },
];

function subscribeAudio(callback: () => void) {
  window.addEventListener("audio:toggle", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("audio:toggle", callback);
    window.removeEventListener("storage", callback);
  };
}

function getAudioSnapshot(): boolean {
  try {
    return window.localStorage.getItem(AUDIO_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function Navbar() {
  const pathname = usePathname();
  const { locale, setLocale, t } = useI18n();
  const muted = useSyncExternalStore(subscribeAudio, getAudioSnapshot, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [providers, setProviders] = useState({ github: false, google: false });

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AuthMeResponse;
      setAuthUser(data.user);
      setProviders(data.providers);
    } catch {
      // Offline or API unavailable
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AuthMeResponse | null) => {
        if (!active || !data) return;
        setAuthUser(data.user);
        setProviders(data.providers);
      })
      .catch(() => {
        // Offline or API unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleAudio = useCallback(() => {
    const nextMuted = !muted;
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, String(nextMuted));
    } catch {
      // Ignore storage access errors
    }
    window.dispatchEvent(
      new CustomEvent("audio:toggle", { detail: { muted: nextMuted } })
    );
  }, [muted]);

  useEffect(() => {
    const onOpenShortcuts = () => setShortcutsOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === "h") {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (key === "m") {
        e.preventDefault();
        toggleAudio();
      } else if (key === "t") {
        e.preventDefault();
        const current = getStoredTheme();
        const idx = THEMES.findIndex((th) => th.id === current);
        const next = THEMES[(idx + 1) % THEMES.length];
        applyTheme(next.id);
      }
    };
    window.addEventListener("shortcuts:open", onOpenShortcuts);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("shortcuts:open", onOpenShortcuts);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [toggleAudio]);

  const navItems = [
    { href: "/", label: t("nav.typing"), icon: Keyboard },
    { href: "/arcade", label: t("nav.arcade"), icon: Gamepad2 },
    { href: "/dashboard", label: t("nav.dashboard"), icon: BarChart3 },
    { href: "/leaderboard", label: t("nav.leaderboard"), icon: Trophy },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname?.startsWith(href);

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[var(--border-card)] bg-[var(--bg-card)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <Link
          href="/"
          className="flex items-center gap-2.5 font-bold tracking-tight text-[var(--text-primary)] shrink-0"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/60 shadow-sm"
            style={{
              background:
                "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.9), var(--accent))",
            }}
          >
            <span className="h-2 w-2 -translate-x-1 -translate-y-1 rounded-full bg-white/90" />
          </span>
          <span className="text-lg">
            Bubble<span className="text-[var(--accent)]">Typing</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-1 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-1"
        >
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-card-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {/* Language Switcher (Desktop) */}
          <div
            role="group"
            aria-label={t("nav.language")}
            className="hidden sm:flex items-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-0.5 text-xs font-semibold"
          >
            {LOCALES.map(({ code, label }) => (
              <button
                key={code}
                type="button"
                onClick={() => setLocale(code)}
                aria-pressed={locale === code}
                className={`rounded-lg px-2 py-1 transition-colors ${
                  locale === code
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <ThemeSwitcher />

          {/* Shortcuts Help */}
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label={t("shortcuts.title")}
            title={`${t("shortcuts.title")} (Alt + H)`}
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-strong)] hover:text-[var(--text-primary)]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          {/* Audio Mute Toggle */}
          <button
            type="button"
            onClick={toggleAudio}
            aria-label={muted ? t("nav.soundOff") : t("nav.soundOn")}
            title={muted ? t("nav.soundOff") : t("nav.soundOn")}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card-strong)]"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-[var(--text-muted)]" />
            ) : (
              <Volume2 className="h-4 w-4 text-[var(--accent)]" />
            )}
          </button>

          {/* Auth Status */}
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            title={t("auth.accountNote")}
            className="hidden sm:flex items-center gap-1.5 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-strong)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {authUser?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={authUser.avatarUrl}
                alt={authUser.displayName}
                className="h-4 w-4 rounded-full object-cover"
              />
            ) : (
              <User className="h-3.5 w-3.5 text-[var(--accent)]" />
            )}
            <span className="max-w-[110px] truncate">
              {authUser ? authUser.displayName : t("nav.signIn")}
            </span>
          </button>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t("nav.closeMenu") : t("nav.menu")}
            className="flex md:hidden h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card-strong)]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[var(--border-card)] bg-[var(--bg-card-strong)] backdrop-blur-xl px-4 py-3 space-y-3">
          <nav aria-label="Mobile" className="grid grid-cols-2 gap-2">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent)] text-white"
                      : "border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center justify-between pt-1">
            <div
              role="group"
              aria-label={t("nav.language")}
              className="flex items-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-0.5 text-xs font-semibold"
            >
              {LOCALES.map(({ code, label }) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLocale(code)}
                  aria-pressed={locale === code}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    locale === code
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setAuthModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
            >
              {authUser?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={authUser.avatarUrl}
                  alt={authUser.displayName}
                  className="h-4 w-4 rounded-full object-cover"
                />
              ) : (
                <User className="h-3.5 w-3.5 text-[var(--accent)]" />
              )}
              <span className="max-w-[120px] truncate">
                {authUser ? authUser.displayName : t("nav.signIn")}
              </span>
            </button>
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={authUser}
        providers={providers}
        onAuthChange={refreshAuth}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </header>
  );
}
