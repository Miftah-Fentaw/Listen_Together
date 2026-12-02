<div align="center">

# 🎧 VibeShare — Listen Together

**Same song, same second, wherever you are.**

**VibeShare** ([vibestogether.vercel.app](https://vibestogether.vercel.app/)) is an open-source **Listen Together** platform for real-time social music rooms in the browser. Create a public or private room, share a link or 8-character invite code, queue YouTube tracks, and listen in sync with live chat and presence — **no accounts, no passwords, and no backend server to deploy.**

<p>
  <a href="https://vibestogether.vercel.app/"><img src="https://img.shields.io/badge/Live%20Platform-vibestogether.vercel.app-5BD48A?style=for-the-badge&logo=vercel&logoColor=151512" alt="Live Platform" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-f7f6f2?style=for-the-badge" alt="MIT License" /></a>
  <a href="./CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-Welcome-5BD48A?style=for-the-badge" alt="PRs Welcome" /></a>
  <a href="./AGENTS.md"><img src="https://img.shields.io/badge/AI%20Agents-AGENTS.md-2c2b25?style=for-the-badge" alt="AGENTS.md" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8.4-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Realtime-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
</p>

[🚀 Open VibeShare](https://vibestogether.vercel.app/) · [✨ Features](#-features) · [⚡ Quick Start](#-quick-start) · [🏗️ Architecture](#️-how-it-works) · [🤝 Contributing](./CONTRIBUTING.md) · [🤖 AI Agents](./AGENTS.md)

<br />

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://vibestogether.vercel.app/">
        <img src="./image1.png" alt="VibeShare Listen Together home screen showing the hero card, vibe presets, and live rooms sidebar" />
      </a>
      <br />
      <sub><b>Home Hero & Vibe Presets</b> — Start a room in seconds or join with a code, no account required.</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://vibestogether.vercel.app/explore">
        <img src="./image2.png" alt="VibeShare Listen Together genre wall with animated soundbars and live rooms sidebar" />
      </a>
      <br />
      <sub><b>Interactive Genre Wall</b> — Browse Lo-fi, Indie, Jazz, Hip-hop, Electronic, Afrobeats, and more live rooms.</sub>
    </td>
  </tr>
</table>

</div>

---

## 🌐 What is VibeShare?

**VibeShare** ([https://vibestogether.vercel.app/](https://vibestogether.vercel.app/)) is a **Listen Together** web platform designed for effortless shared music sessions. Instead of forcing guests to register accounts, install apps, or link paid streaming subscriptions, VibeShare drops everyone into a shared room with just a **nickname**:

- **Pick a vibe or start fresh:** Choose from curated presets (`src/lib/vibes.ts`), name your room, and pick **Public** (listed on Explore) or **Private** (invite-code only).
- **Listen on the exact same second:** NTP-style server clock offset estimation and monotonically versioned playback state keep every browser aligned on play, pause, seek, and track transitions.
- **Zero-server backend:** Everything runs on Supabase's **free plan** using Postgres Row-Level Security (RLS), `SECURITY DEFINER` RPCs, Realtime Broadcast/Presence with Realtime Authorization, Anonymous Auth, Vault, `http`, and `pg_cron` — no Edge Functions or custom servers required.
- **Ephemeral by design:** Nothing is kept after a room ends. When the host ends the room, the last listener leaves, or a room goes idle, the room, queue, chat history, invite code, and bans are deleted cleanly.

> [!TIP]
> Want to try it right now? Visit **[vibestogether.vercel.app](https://vibestogether.vercel.app/)** — pick a vibe on the home page, send the link or 8-character code to friends, and press play.

---

## ✨ Features

| Area | What VibeShare Provides |
| :--- | :--- |
| **🪪 Zero-Account Access** | Visitors pick a nickname and receive an anonymous Supabase session automatically — no email, password, or OAuth wall. |
| **⏱️ Synced Playback** | Authoritative room state (`playing`, `paused`, `idle`), server-clock offset estimation, drift correction (`> 0.9 s`), and autoplay unlock prompts. |
| **🎶 Shared Queue & Search** | Add YouTube links anytime via oEmbed or search directly inside rooms via YouTube Data API v3, plus drag-and-drop queue reordering (`dnd-kit`). |
| **🔒 Public & Private Rooms** | Public rooms get discoverable codes (`LOFI-7K2Q`) and appear on `/explore`; private rooms use secret HMAC-SHA256 invite codes (`K7Q4-ZP9M`) invisible to non-members. |
| **💬 Live Chat & Presence** | Real-time presence, rate-limited chat with slow mode (`3 s`), system events, and host moderation (transfer host, mute, clear queue, ban). |
| **📻 Persistent Player Bar** | Session state and the YouTube player live at the app root, so music keeps playing in a floating player bar while you browse `/` or `/explore`. |
| **🛡️ Postgres-First Security** | Every privileged mutation flows through `supabase.rpc` using `auth.uid()` under row locks, with per-user & per-IP rate limiting and private Realtime channels. |
| **🧹 Ephemeral Cleanup** | Automated `pg_cron` cleanup every 5 minutes removes inactive rooms, `realtime.messages`, rate-limit counters, and stale anonymous users. |

---

## 🎨 Visual & Design Language

VibeShare's UI is crafted as a **frosted-glass music app**: one translucent warm-grey window filling the screen edge to edge:

- **Main panel:** A near-black hero card, numbered track-style room/queue lists, interactive vibe presets, and an animated genre soundbar wall.
- **Wide-screen right column:** Context-aware panel showing **"Now playing"**, **"Live now"**, or the active room's **live chat**.
- **Navigation & player:** A floating player bar above a full-width bottom navigation bar across every screen size (`Live`, `Create`, `Home` in the center, `Join`, `My rooms`).
- **Tokens & typography:** White text on dark warm-grey surfaces, mint-green `#5BD48A` for play/join actions, and **Inter** (`@fontsource-variable/inter`). All theme tokens live in [`src/styles/globals.css`](src/styles/globals.css).

---

## 🧰 Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui (Radix), Lucide Icons, Zustand, React Router, `@dnd-kit`, `qrcode`, `sonner` |
| **Backend (Zero Server)** | Supabase Free Plan — Postgres (RLS + `SECURITY DEFINER` RPCs), Realtime Broadcast & Presence with Realtime Authorization, Anonymous Auth, Vault, `http`, `pg_cron` |
| **Playback** | YouTube IFrame Player API (`youtube-nocookie.com` privacy-enhanced host) + oEmbed / YouTube Data API v3 |
| **Hosting & SEO** | Vercel (static SPA with `vercel.json` headers/rewrites, Open Graph / Twitter cards, JSON-LD `WebApplication` schema, `robots.txt`, `sitemap.xml`) |
| **Quality & Testing** | `tsc -b`, `oxlint`, and a local throwaway Postgres test suite (`npm run test:db`) |

---

## ⚡ Quick Start

### 1. Frontend only (instant local preview)

```bash
git clone https://github.com/Miftah-Fentaw/Listen_Together.git
cd Listen_Together
npm install
npm run dev
```

The UI runs immediately without a backend and displays a `"Backend not connected"` notice where live rooms would load.

### 2. Full stack (with Supabase)

After completing [Supabase Setup](#-supabase-setup) below:

```bash
cp .env.example .env.local   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

---

## 🗄️ Supabase Setup

Everything runs on Supabase's **free plan**. There is no Edge Function or custom backend server to deploy: the backend is entirely the SQL in [`supabase/migrations/`](supabase/migrations/).

1. **Enable anonymous sign-ins:** Dashboard → Authentication → Sign In / Providers → *Allow anonymous sign-ins*. For production, turn on CAPTCHA protection (Cloudflare Turnstile or hCaptcha) for anonymous sign-ins.
2. **Apply the migrations**, either with the Supabase CLI (`npx supabase …`, no global install needed):
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   or by pasting **[`supabase/setup.sql`](supabase/setup.sql)** (all migrations bundled in one idempotent file) into **Dashboard → SQL Editor → New query → Run**.
   > [!NOTE]
   > Whenever you modify a file inside `supabase/migrations/`, regenerate `supabase/setup.sql` with `npm run db:bundle`.
3. **Add the frontend keys** to `.env.local` (Project Settings → API) and restart `npm run dev`.

The migrations automatically:
- Create the invite-code HMAC key as a Supabase Vault secret (`invite_code_pepper`)
- Enable the `http` extension for YouTube title/metadata lookups
- Schedule automatic room and anonymous-user cleanup every 5 minutes with `pg_cron`

> [!IMPORTANT]
> If the cron migration reports that `pg_cron` is unavailable, enable `pg_cron` under **Database → Extensions** in the Supabase dashboard and re-run the cron migration (`20261201000500_cron.sql`).

### YouTube Search (Optional)

Searching for songs inside a room uses a free YouTube Data API v3 key. Without one, users can still paste any YouTube URL or video ID. Adding the key also enables track durations (e.g. `"7 tracks · 26 min left"`).

1. In the [Google Cloud Console](https://console.cloud.google.com/apis/library/youtube.googleapis.com), create a project and enable **YouTube Data API v3**.
2. Under **Credentials**, create an **API key**. Restrict it to *YouTube Data API v3*, and keep **Application restrictions** set to *None* (requests originate from Postgres, not the browser).
3. Store it in Supabase Vault via the SQL editor so it never reaches the browser:
   ```sql
   select vault.create_secret('<your-youtube-api-key>', 'youtube_api_key');
   ```

YouTube grants **100 searches/day** per Google project by default (resetting at midnight Pacific time). To conserve quota, VibeShare only queries YouTube on explicit search submission, caches results for 7 days, and caps each user at 25 new searches per day.

### Environment Variables

| Where | Variable | Purpose |
| :--- | :--- | :--- |
| Vercel / `.env.local` | `VITE_SUPABASE_URL` | Your Supabase project URL |
| Vercel / `.env.local` | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`). `VITE_SUPABASE_ANON_KEY` also works. |

Both values are public. No secret or service-role key is used anywhere in the client: every privileged check happens inside Postgres.

### Free-Plan Limits Worth Knowing

- **Realtime:** 200 concurrent connections (one per open room tab) and 2 million messages/month.
- **Paused projects:** Free Supabase projects pause after 7 days of inactivity; restore them anytime from the dashboard.
- **Database size:** 500 MB. Because closed rooms, queues, and chat messages are automatically deleted, database footprint stays minimal.

---

## ▲ Deploy to Vercel

Import the repository into Vercel (framework preset: **Vite**), configure the two `VITE_` environment variables, and deploy. Vercel's free Hobby plan is sufficient.

[`vercel.json`](vercel.json) handles SPA rewrites, immutable caching for `/assets/*`, strict security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`), and direct serving for SEO assets (`/robots.txt`, `/sitemap.xml`, `/site.webmanifest`, `/og-image.png`). After deploying, set your Vercel domain (e.g. `https://vibestogether.vercel.app`) as the **Site URL** under **Supabase → Authentication → URL Configuration**.

---

## 🏗️ How It Works

```text
Browser (anonymous session)                       Supabase
────────────────────────────                      ─────────────────────────────────────────────
 reads ──────────── PostgREST + RLS ───────────▶  rooms / participants / queue_items / messages
 chat insert ────── RLS + trigger (rate limit) ─▶ messages
 create / join / playback / queue / moderation
   └──────────────── RPC (supabase.rpc) ───────▶  auth.uid() → validate → rate limit → app_* SQL
                                                   (security definer, row locks, one transaction)
 private channel room:<id> ◀── realtime.send ────  triggers on rooms / participants / queue / messages
 presence (who is online) ◀──▶ Realtime Presence
 heartbeat RPC every 20 s ─────────────────────▶  last_seen_at, host failover, clock sample
```

### Playback Synchronisation

- The `rooms` row holds one **authoritative state**: current track, `playing | paused | idle`, position in seconds at `playback_updated_at` (database clock), and a monotonically increasing `playback_version`.
- Only `update_playback` mutates playback state after verifying host permissions (or listener skip permission). A Postgres trigger broadcasts updates to `room:<id>`, and clients ignore stale versions.
- Clients estimate server clock offset NTP-style via `server_time()` and heartbeat samples (keeping the lowest-latency sample) and extrapolate `position + (now − updated_at)` during playback.
- `usePlaybackSync` loads or cues the YouTube video, plays or pauses, seeks when drift exceeds `0.9 s` (with cooldown protection during buffering), and re-pauses embeds started locally during a paused room state.
- **Late joiners & reconnects** hydrate from the authoritative snapshot and jump straight to the extrapolated position.
- **Autoplay policies:** If a browser blocks unmuted autoplay, the UI surfaces a `"Tap to listen in sync"` button whose click satisfies user-gesture rules.
- **End of track & failover:** Track end reports include the current `item_id` so duplicate end events are idempotent; unplayable videos (removed, private, embedding disabled) skip automatically.

### Routes and Codes

| URL | Screen |
| :--- | :--- |
| `/` | Home: ready-made vibes, live rooms, interactive sync demo, genre wall, room tour, world clocks, nickname roller, invite-code box, FAQ |
| `/explore` | Explore live public rooms (search, genre filter, sort, invite-code card) |
| `/create` | Create a public or private room with live Explore preview (`?vibe=…` pre-fills from `src/lib/vibes.ts`) |
| `/r/:slug/ready` | Private room ready screen (invite code, share link, QR code) |
| `/rooms` | My rooms (active room, rooms visited in the last 24h, nickname editor) |
| `/join`, `/j/:code`, `/join/:code` | Join with an 8-character invite code or direct invite link |
| `/r/:slug` | Live listening room |

Every room gets a **room code** such as `LOFI-7K2Q` (four letters derived from the room name plus four random characters), which serves as its URL (`/r/lofi-7k2q`) and public join code. Private rooms additionally receive a secret 8-character **invite code** such as `K7Q4-ZP9M` required to preview or enter.

### Player Bar, Video & YouTube Policy

- The active room session (Realtime channel, heartbeat, YouTube player) lives at the app root so music continues seamlessly across navigation via the floating player bar (`×` to leave, tap to return).
- A single YouTube player DOM node dynamically positions over the room's hero area, the desktop `"Now playing"` sidebar, or floats just above the player bar on compact screens.
- **YouTube IFrame compliance:** Nothing is overlaid on top of the video frame (badges, `"Tap to listen"`, and unavailable notices sit beside or below it), and the player remains visible at least `200 px` tall while playing.

### Security Model

- **Anonymous identity:** Sessions use Supabase Anonymous Auth. Host authority is stored in `participants.role` and checked server-side under row locks on every privileged action.
- **Private room isolation:** Private rooms are excluded from `list_public_rooms` and hidden by RLS. Joining an unauthorized or nonexistent private slug returns the same `room_not_found` response to prevent enumeration.
- **RPCs, not client trust:** Write RPCs read `auth.uid()` directly from the JWT session, validate inputs, enforce fixed-window per-user and per-IP rate limits, and delegate to internal `app_*` functions clients cannot call directly.
- **HMAC-SHA256 invite codes:** 8-character codes (`~40 bits` of entropy) are stored only as keyed HMAC-SHA256 hashes in `room_invites` (zero client access). Lookups lock out after 10 wrong guesses per 10 minutes per user (30 per IP) before checking hashes. Hosts can rotate codes anytime.
- **Chat & Realtime Authorization:** Clients may only `SELECT` (via RLS) and `INSERT` chat messages (specific columns only); triggers stamp identity/timestamps, strip control chars, cap length at 500 characters, and enforce 6 msgs / 10 s and 60 msgs / 5 min limits. Room channels are private: clients can publish Presence only, never Broadcasts.
- **Moderation:** Hosts can transfer host role, mute listeners in chat, remove queued items, or kick & ban anonymous identities from the room. Nicknames are unique per room.

### Ephemeral Room Lifecycle

- Active participants send a heartbeat every `20 s` (considered active within `60 s`). If a host disconnects for `90 s`, the longest-present active listener is automatically promoted.
- Disconnected participants are released after 10 minutes and rejoin cleanly on return.
- Rooms are permanently deleted (along with participants, queue, chat, invites, bans, and event logs in one transaction) when the host clicks **End room for everyone**, the last participant clicks **Leave**, nobody has been connected for 5 minutes, or 24 hours pass since last activity.
- `pg_cron` runs every 5 minutes to purge residual `realtime.messages`, room rate-limit counters, and inactive roomless anonymous users older than 24 hours.

---

## 📁 Project Structure

```text
.
├── .github/                  # Issue templates, PR template, and CI workflow
├── public/                   # Static assets, favicon, robots.txt, sitemap.xml, manifest, og-image
├── scripts/                  # SQL bundler (bundle-sql.sh) and Postgres test runner (test-db.sh)
├── src/
│   ├── app/                  # Router, providers, and route pages (Landing, Explore, Create, Join, Room)
│   ├── components/           # UI primitives (shadcn), layout, common, home, room, join, share, rooms
│   ├── features/             # Business logic: auth, rooms, participants, playback, queue, chat, session
│   ├── hooks/ lib/           # Custom hooks, Supabase client/RPC helpers, YouTube loader, vibes, constants
│   ├── stores/               # Zustand stores (session, identity, room, player, shell, recent-rooms)
│   └── types/                # Domain and database row TypeScript definitions
├── supabase/
│   ├── migrations/           # Schema, internal functions, triggers + Realtime, RLS, pg_cron, client RPCs
│   ├── tests/local/          # Behavior tests running against a throwaway local Postgres
│   └── setup.sql             # Bundled all-in-one setup SQL (generated via npm run db:bundle)
├── AGENTS.md                 # Instructions & invariants for AI coding agents
├── CODE_OF_CONDUCT.md        # Contributor Covenant Code of Conduct
├── CONTRIBUTING.md           # Developer setup, testing, and PR guidelines
├── LICENSE                   # MIT License
└── SECURITY.md               # Security architecture & vulnerability disclosure policy
```

---

## 🧪 Scripts & Verification

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `5173` |
| `npm run typecheck` | Run TypeScript project type check (`tsc -b`) |
| `npm run lint` | Run `oxlint` across the codebase |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run db:bundle` | Regenerate `supabase/setup.sql` from `supabase/migrations/*.sql` |
| `npm run test:db` | Spin up a throwaway local Postgres (`initdb`/`pg_ctl`/`psql`, Postgres 15+), apply all migrations over Supabase stubs, and verify RLS, RPCs, invite lockouts, playback, failover, moderation, and cleanup |

<details>
<summary><b>Manual multi-browser sync verification checklist</b></summary>

These checks require a configured Supabase project and **two separate browser sessions** (different browsers, or a standard window + private/incognito window) so each receives its own anonymous identity:

1. Create a public room in browser A, search for a song, and choose **Add to queue** — it should start playing. Search again and choose **Play now** — it switches immediately while keeping the rest of the queue intact.
2. Open the room link in browser B and join. Browser B starts at browser A's extrapolated position (click **"Tap to listen"** if autoplay is blocked).
3. In A, pause, seek, skip, and reorder the queue. B follows within a moment with host-only controls disabled.
4. Chat from both windows — messages appear instantly, and the 7th message within 10 s is rejected by the trigger rate limit.
5. Close A's tab. Within ~90 s, B is promoted to host automatically.
6. Create a private room. Verify it does not appear on `/explore`, `/r/<slug>` cannot be opened without the code, and `/j/<invite-code>` works.
7. Toggle B offline and back online in DevTools — verify `"Reconnecting…"` followed by `"Back in sync"`.
8. In B, navigate to Home (`/`) — music keeps playing in the floating player bar, and tapping it returns to the room.

</details>

---

## ⚠️ Known Limitations

- **YouTube Search Quota:** Search is capped at 100 new queries/day app-wide by Google's default quota and requires the `youtube_api_key` Vault secret. Direct YouTube links have no daily quota and work without an API key (via oEmbed, though without track duration metadata).
- **Channel Revocation Window:** A kicked/banned listener stops receiving broadcasts when their client honors the removal or at their next channel re-authorization.
- **Anonymous Identity Reset:** Clearing browser storage generates a new anonymous user; IP-based rate limits and production anonymous-auth CAPTCHA mitigate abuse.

---

## 🤝 Contributing, AI Agents & Open Source

Contributions of all kinds are welcome — bug fixes, UI polish, accessibility improvements, database tests, and documentation!

- Read **[CONTRIBUTING.md](./CONTRIBUTING.md)** for setup instructions, branch/PR workflow, and test requirements.
- Using an AI coding assistant? Point it to **[AGENTS.md](./AGENTS.md)** for repo conventions, architectural boundaries, and strict SQL/YouTube invariants.
- Review our **[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)** and **[SECURITY.md](./SECURITY.md)**.
- Licensed under the **[MIT License](./LICENSE)**.
