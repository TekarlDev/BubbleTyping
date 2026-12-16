"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { LanguageCode } from "@/types/typing";
import { de } from "./de";
import { en, type TranslationDict } from "./en";
import { fr } from "./fr";

export const LOCALE_STORAGE_KEY = "bt_locale";

const DICTIONARIES: Record<LanguageCode, TranslationDict> = {
  de,
  en,
  fr,
};

function isValidLocale(value: unknown): value is LanguageCode {
  return value === "de" || value === "en" || value === "fr";
}

function detectBrowserLocale(): LanguageCode {
  if (typeof navigator === "undefined") return "en";
  const lang = (navigator.language || "").toLowerCase();
  if (lang.startsWith("de")) return "de";
  if (lang.startsWith("fr")) return "fr";
  return "en";
}

function getLocaleSnapshot(): LanguageCode {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isValidLocale(stored)) return stored;
    const detected = detectBrowserLocale();
    window.localStorage.setItem(LOCALE_STORAGE_KEY, detected);
    return detected;
  } catch {
    return detectBrowserLocale();
  }
}

function subscribeLocale(callback: () => void) {
  window.addEventListener("locale:change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("locale:change", callback);
    window.removeEventListener("storage", callback);
  };
}

function lookupKey(dict: TranslationDict, key: string): string | undefined {
  const parts = key.split(".");
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" ? current : undefined;
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    return key in params ? String(params[key]) : match;
  });
}

export interface I18nContextValue {
  locale: LanguageCode;
  setLocale: (locale: LanguageCode) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore<LanguageCode>(
    subscribeLocale,
    getLocaleSnapshot as () => LanguageCode,
    () => "en"
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((nextLocale: LanguageCode) => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
    } catch {
      // Ignore storage access errors
    }
    window.dispatchEvent(new CustomEvent("locale:change"));
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>): string => {
      const primary = lookupKey(DICTIONARIES[locale], key);
      const fallback = primary ?? lookupKey(DICTIONARIES.en, key);
      if (fallback === undefined) return key;
      return interpolate(fallback, params);
    },
    [locale]
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return ctx;
}
