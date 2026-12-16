"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LogOut, ShieldAlert, Trash2, User, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import type { AuthUser } from "@/types/api";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  providers: { github: boolean; google: boolean };
  onAuthChange: () => Promise<void> | void;
}

export function AuthModal({
  open,
  onClose,
  user,
  providers,
  onAuthChange,
}: AuthModalProps) {
  const { t } = useI18n();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleLogout = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error("Logout failed");
      await onAuthChange();
      onClose();
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/account", { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      await onAuthChange();
      setConfirmDelete(false);
      onClose();
    } catch {
      setError("Could not delete account. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-md rounded-3xl border p-6 shadow-2xl backdrop-blur-xl space-y-5"
        style={{
          backgroundColor: "var(--bg-card-strong)",
          borderColor: "var(--border-card)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-lg font-bold">
            {user ? t("auth.profile") : t("auth.signIn")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            className="rounded-xl border px-3 py-2 text-xs font-medium"
            style={{
              borderColor: "var(--error)",
              color: "var(--error)",
              backgroundColor: "color-mix(in srgb, var(--error) 10%, transparent)",
            }}
          >
            {error}
          </div>
        )}

        {user ? (
          <div className="space-y-4">
            <div
              className="flex items-center gap-3 rounded-2xl border p-3.5"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-card)",
              }}
            >
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={user.displayName}
                  className="h-11 w-11 rounded-full object-cover border border-[var(--border-card)]"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                  <User className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{user.displayName}</div>
                <div
                  className="text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t("auth.accountNote")}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-4 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--bg-card-strong)] cursor-pointer disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              <span>{t("auth.signOut")}</span>
            </button>

            <div className="border-t border-[var(--border-card)] pt-4 space-y-2.5">
              {!confirmDelete ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    borderColor: "color-mix(in srgb, var(--error) 40%, transparent)",
                    color: "var(--error)",
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Account &amp; All Cloud Scores (GDPR)</span>
                </button>
              ) : (
                <div
                  className="rounded-2xl border p-3.5 space-y-3"
                  style={{
                    borderColor: "var(--error)",
                    backgroundColor:
                      "color-mix(in srgb, var(--error) 8%, transparent)",
                  }}
                >
                  <div className="flex items-start gap-2 text-xs">
                    <ShieldAlert
                      className="h-4 w-4 shrink-0 mt-0.5"
                      style={{ color: "var(--error)" }}
                    />
                    <span>
                      This permanently deletes your profile, OAuth link,
                      sessions, and all cloud leaderboard scores. Local browser
                      stats remain untouched.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDeleteAccount}
                      className="flex-1 rounded-xl px-3 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: "var(--error)" }}
                    >
                      {busy ? "Deleting..." : "Confirm Delete"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {t("auth.accountNote")}
            </p>

            {providers.github ? (
              <a
                href="/api/auth/github"
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#24292e] px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                <span>{t("auth.signInWithGithub")}</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex w-full items-center justify-between rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-4 py-3 text-sm font-medium opacity-50 cursor-not-allowed"
              >
                <span>{t("auth.signInWithGithub")}</span>
                <span className="text-xs">Unconfigured</span>
              </button>
            )}

            {providers.google ? (
              <a
                href="/api/auth/google"
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-card)] bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-opacity hover:opacity-90"
              >
                <span>{t("auth.signInWithGoogle")}</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex w-full items-center justify-between rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-4 py-3 text-sm font-medium opacity-50 cursor-not-allowed"
              >
                <span>{t("auth.signInWithGoogle")}</span>
                <span className="text-xs">Unconfigured</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
