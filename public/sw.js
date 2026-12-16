const CACHE_NAME = "bubbletyping-v2";
const STATIC_SHELL = [
  "/",
  "/dashboard",
  "/arcade",
  "/leaderboard",
  "/manifest.webmanifest",
  "/icons/icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_SHELL))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // NEVER cache non-GET requests
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // NEVER cache cross-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // NEVER cache any /api/* endpoints
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Skip caching Next.js RSC requests
  if (url.searchParams.has("_rsc")) {
    return;
  }

  // Cache-first for static assets
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => Response.error());
      })
    );
    return;
  }

  // Network-first with cache fallback for pages
  if (request.mode === "navigate" || url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === "navigate") {
              return caches.match("/").then((fallback) => fallback ?? Response.error());
            }
            return Response.error();
          })
        )
    );
  }
});
