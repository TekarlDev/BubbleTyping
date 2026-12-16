# BubbleTyping 2.0

Modern, offline-first typing speed trainer & bubble-pop arcade built with Next.js App Router, TypeScript, Tailwind CSS v4, IndexedDB, and SQLite/Drizzle.

Live target: **`https://bubbletyping.tech-karl.dev`**

## Features

- **Classic Typing Engine**: Time (`15s`–`120s`), Words (`10`–`100`), Quotes, Zen, Custom Text, Code Snippets (`JS`, `Python`, `HTML/CSS`, `Bash`), Weak-Key Trainer, and deterministic **Daily Challenge** (UTC-seeded).
- **Modifiers & Accessibility**: Punctuation, Numbers, Strict Mode, Sudden Death, Live Virtual Keyboard, WebAudio Sound Engine, and 5 Glassmorphism/High-Contrast themes (`Bubble Pastel`, `Deep Ocean`, `Sunset Bubbles`, `Minimal Light`, `High Contrast`).
- **Bubble-Pop Arcade**: Physics-based rising bubble word game with Easy / Normal / Hard difficulties, combos, and wave progression.
- **Offline-First & PWA**: All sessions and per-key latency heatmaps are stored locally in IndexedDB with automatic background sync when signed in and online.
- **Optional OAuth & Leaderboards**: Privacy-friendly GitHub & Google OAuth (PKCE + CSRF state, SHA-256 hashed `HttpOnly` sessions, GDPR one-click account deletion), sliding-window rate limiting, and keystroke-telemetry anti-cheat.
- **Dynamic Share Cards**: Server-rendered OpenGraph PNG cards (`/api/og/[id]`) and challenge links (`/r/[id]`).

## Architecture & Tech Stack

- **Framework**: Next.js 16 (App Router, `output: "standalone"`) + React 19 + TypeScript
- **Styling**: Tailwind CSS v4 + CSS custom property theme engine
- **Local Storage**: IndexedDB (`sessions`, `arcadeSessions`, `keyStats`, `syncQueue`)
- **Backend DB**: SQLite (`better-sqlite3` with WAL mode & foreign keys) + Drizzle ORM
- **Auth**: `arctic` (GitHub & Google OAuth2 with PKCE)
- **Validation & Security**: `zod` schemas, keystroke plausibility & bot-variance checks, sliding-window IP/user rate limiter
- **Testing**: Vitest (`src/lib/typing/engine.test.ts`, `src/lib/arcade/engine.test.ts`, `src/lib/security/antiCheat.test.ts`)

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (optional for guest mode)
cp .env.example .env

# 3. Run dev server
npm run dev
```

Run checks & tests:

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

## Docker & Production Deployment (`bubbletyping.tech-karl.dev`)

BubbleTyping 2.0 ships with a multi-stage, non-root `Dockerfile` (`USER nextjs`, UID `1001`) and a persistent `/data` volume for SQLite. Schema initialization is automatic and idempotent on cold start.

### 1. Docker Compose

```bash
cp .env.example .env
# Set APP_URL=https://bubbletyping.tech-karl.dev and optional OAuth keys in .env
docker compose up -d --build
```

### 2. Coolify / Dokploy + Cloudflare Proxy

1. Connect this repository in **Coolify** or **Dokploy** using the included `Dockerfile`.
2. Mount a persistent volume at **`/data`** (`DATABASE_PATH=/data/bubbletyping.db`).
3. Set environment variables:
   - `APP_URL=https://bubbletyping.tech-karl.dev`
   - `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` (Callback: `https://bubbletyping.tech-karl.dev/api/auth/github/callback`)
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (Callback: `https://bubbletyping.tech-karl.dev/api/auth/google/callback`)
4. Configure the healthcheck endpoint at **`/api/health`** (`GET` -> `200 { ok: true, db: "ok" }`).
5. Behind **Cloudflare Proxy**, enable **Full (strict)** SSL/TLS; rate limiting automatically reads `CF-Connecting-IP`.

## License

MIT — see [LICENSE](./LICENSE).
