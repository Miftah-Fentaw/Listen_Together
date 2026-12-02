# AGENTS.md — AI Coding Agent Guidelines

This repository hosts **VibeShare — Listen Together** (`https://vibestogether.vercel.app/`), an open-source real-time social music listening platform built with React 19, TypeScript, Vite, Tailwind CSS v4, and Supabase Postgres + Realtime.

Follow these rules and invariants when reading, editing, or verifying code in this repository.

---

## 1. Architecture & Boundaries

- **Zero-server backend:** There are no Edge Functions or Node/Deno backend servers. All privileged logic lives in SQL inside `supabase/migrations/`.
- **Client vs. Postgres authority:**
  - Never trust client-supplied user IDs, roles, or timestamps for authorization or playback authority.
  - Every privileged write goes through `supabase.rpc(...)` into a `SECURITY DEFINER` Postgres function that derives identity from `auth.uid()`, validates input, rate-limits, and acquires row locks.
  - Clients may only `SELECT` (gated by RLS) and `INSERT` chat `messages` (validated and rate-limited by Postgres triggers).
- **App-root media session:** The Supabase Realtime channel, 20 s heartbeat, and single YouTube IFrame DOM node live at the app root (`src/features/session/`) so playback continues across route transitions.

---

## 2. Repository Map

| Path | Purpose |
| :--- | :--- |
| `src/app/` | Router (`router.tsx`), providers, and route pages (`LandingPage`, `ExplorePage`, `CreateRoomPage`, `JoinPage`, `MyRoomsPage`, `RoomReadyPage`, `RoomPage`) |
| `src/components/` | UI primitives (`ui/` shadcn), `layout/`, `common/`, `home/`, `room/`, `join/`, `share/`, `rooms/` |
| `src/features/` | Domain logic (`authentication`, `rooms`, `participants`, `playback`, `queue`, `chat`, `session`) |
| `src/stores/` | Zustand state stores (`session-store`, `identity-store`, `room-store`, `player-store`, `player-runtime`, `shell-store`, `recent-rooms`) |
| `src/lib/` | Constants (`constants.ts`), vibe presets (`vibes.ts`), formatting, Supabase client/RPC wrappers, YouTube helpers |
| `src/styles/globals.css` | Tailwind CSS v4 `@theme inline` tokens and frosted-glass theme styles |
| `supabase/migrations/` | Ordered SQL migrations (schema, `app_*` internal functions, triggers + Realtime, RLS, `pg_cron`, client RPCs) |
| `supabase/setup.sql` | **Generated** all-in-one setup SQL — never edit by hand |
| `supabase/tests/local/` | Local Postgres behavior test suite |
| `scripts/` | `bundle-sql.sh` (`npm run db:bundle`) and `test-db.sh` (`npm run test:db`) |
| `public/` | Static assets (`favicon.svg`, `og-image.png`, `robots.txt`, `sitemap.xml`, `site.webmanifest`) |
| `vercel.json` | Vercel SPA rewrites, immutable asset caching, and security headers |

---

## 3. Non-Negotiable Invariants

1. **Regenerate `supabase/setup.sql` after migration edits:**
   - Never edit `supabase/setup.sql` directly.
   - Whenever you add or modify any file in `supabase/migrations/`, run `npm run db:bundle` and commit the updated `supabase/setup.sql`.
2. **Preserve YouTube IFrame policy compliance:**
   - Never render badges, buttons, overlays, or text on top of the YouTube player frame. Controls, `"Tap to listen in sync"`, and error notices must sit beside or below the video.
   - Never hide the video or shrink it below `200 px` height while playing (no audio-only hiding).
3. **Preserve private room & invite code security:**
   - Never expose `room_invites` or invite code hashes to clients.
   - Unauthorized or nonexistent `/r/:slug` private room lookups must return indistinguishable errors (`room_not_found`) so private rooms cannot be enumerated.
   - Clients must only publish **Presence** on `room:<id>`, never **Broadcast** events.
4. **Keep `vercel.json` rewrites aligned with `public/`:**
   - If you add a new root-level static file in `public/` (e.g., verification files or images), add it to the negative lookahead in `vercel.json`'s `rewrites` rule so Vercel does not rewrite it to `/index.html`.
5. **Respect theme & lint conventions:**
   - Use semantic Tailwind/CSS custom properties from `src/styles/globals.css` (`brand`, `surface`, `raised`, `live`, `info`, `warn`, `error`, etc.) instead of hardcoded ad-hoc colors where tokens exist.
   - Follow `.oxlintrc.json` rules (`react/rules-of-hooks` is an error; avoid introducing new `oxlint` warnings).

---

## 4. Verification Commands

Run the relevant checks after making changes and report exact results:

```bash
npm run typecheck   # TypeScript project build check (tsc -b)
npm run lint        # oxlint static analysis
npm run build       # Full production build (tsc -b && vite build)
```

If you modified SQL in `supabase/migrations/` or `supabase/tests/local/`:

```bash
npm run db:bundle   # Regenerate supabase/setup.sql
npm run test:db     # Requires local Postgres 15+ (initdb, pg_ctl, psql)
```

---

## 5. Git & PR Hygiene

- Keep changes focused and minimal; do not reformat unrelated files.
- Never commit `.env`, `.env.local`, API keys, or Supabase secrets.
- Update `README.md`, `index.html`, or `public/sitemap.xml` when adding user-facing routes or changing environment variables.
