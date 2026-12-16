const FALLBACK_APP_URL = "https://bubbletyping.tech-karl.dev";

/**
 * Returns a validated URL for `APP_URL`, falling back safely if unset or malformed.
 */
export function getAppUrl(): URL {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return new URL(FALLBACK_APP_URL);
  try {
    return new URL(raw);
  } catch {
    return new URL(FALLBACK_APP_URL);
  }
}
