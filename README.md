# Listen Together

Real-time social music listening in the browser. Create a public or private room, share a link, and listen to YouTube tracks in sync with friends, with a shared queue, live chat and presence. **No accounts and no registration.** Visitors pick a nickname and get an anonymous Supabase session.

The UI is a frosted-glass music app: one translucent warm-grey window that fills the screen edge to edge, with a main panel (a near-black hero card and numbered track-style lists), a right-hand column on wide screens ("Now playing", "Live now", or the room's chat), a floating player bar, and a full-width bottom navigation bar on every screen size: five big labelled icons with Home in the middle, where the current page is larger and white and the others are grey. White type, mint-green `#5BD48A` for play / join actions, Inter type. Theme tokens live in `src/styles/globals.css`.

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui (Radix), Lucide, Zustand, React Router, dnd-kit
- **Backend:** Supabase **free plan**, with no Edge Functions or other server code to deploy: Postgres (RLS + RPC functions), Realtime Broadcast/Presence with Realtime Authorization, Anonymous Auth, and the Vault, `http` and `pg_cron` extensions
- **Playback:** YouTube IFrame Player API (privacy-enhanced `youtube-nocookie.com` host)
- **Hosting:** Vercel (static SPA)

---

## Quick start (frontend only)

```bash
npm install
npm run dev
```

The UI runs without a backend and shows a "Backend not connected" notice. To make rooms work, follow **Supabase setup** below and then:

```bash
cp .env.example .env.local   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

## Supabase setup

Everything runs on Supabase's **free plan**. There is no server code to deploy: the backend is entirely the SQL in `supabase/migrations/`.

1. **Enable anonymous sign-ins:** Dashboard → Authentication → Sign In / Providers → *Allow anonymous sign-ins*. For production, also turn on CAPTCHA protection (Turnstile or hCaptcha) for anonymous sign-ins.
2. **Apply the migrations**, either with the CLI (`npx supabase …`, no install needed):
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   or by pasting **`supabase/setup.sql`** (all migrations in one file) into the dashboard: SQL Editor → New query → Run. It's safe to run again. After changing a migration, regenerate it with `npm run db:bundle`.
3. **Add the frontend keys** to `.env.local` (Project Settings → API) and restart `npm run dev`.

The migrations also:
- create the invite-code HMAC key as a Supabase Vault secret (`invite_code_pepper`)
- enable the `http` extension for YouTube title lookups
- schedule room cleanup every 5 minutes with pg_cron

If the cron migration reports that pg_cron is unavailable, enable it under Database → Extensions and run that file again.

### YouTube search

Searching for songs inside a room needs a free YouTube Data API key. Without one, people can still paste links. The key also adds track durations (“7 tracks · 26 min left”).

1. In the [Google Cloud console](https://console.cloud.google.com/apis/library/youtube.googleapis.com), create a project and enable **YouTube Data API v3**.
2. Under Credentials, create an **API key**. Restrict it to *YouTube Data API v3*, but leave “Application restrictions” on *None*: the requests come from your database, not from a website.
3. Store it in the Vault from the Supabase SQL editor. It never reaches the browser.

```sql
select vault.create_secret('<your-youtube-api-key>', 'youtube_api_key');
```

YouTube allows **100 searches a day per Google project**, shared by all your rooms, and the count resets at midnight Pacific time. To make that last, the app searches only when someone submits, reuses results for a week, and gives each person at most 25 new searches a day. You can ask Google for more through its quota form.

### Environment variables

| Where | Variable | Purpose |
| --- | --- | --- |
| Vercel / `.env.local` | `VITE_SUPABASE_URL` | Project URL |
| Vercel / `.env.local` | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`). `VITE_SUPABASE_ANON_KEY` also works. |

Those are public values. No secret key is used anywhere: the browser only ever has the publishable/anon key, and every privileged check happens inside Postgres.

### Free-plan limits worth knowing

- **Realtime:** 200 concurrent connections (one per open room tab) and 2 million messages a month.
- **Paused projects:** free projects pause after a week without activity. Restore them from the dashboard.
- **Database size:** 500 MB. Closed rooms, their chat and their queues are deleted automatically, so usage stays small.

## Deploy to Vercel

Import the repository in Vercel (framework: Vite), add the two `VITE_` variables, and deploy. Vercel’s free Hobby plan is enough. `vercel.json` adds SPA rewrites, immutable caching for hashed assets and basic security headers. Set the Vercel URL as the Site URL under Supabase → Authentication → URL Configuration.

---

## How it works

```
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

### Playback synchronisation

- The room row holds one **authoritative state**: current track, `playing | paused | idle`, position in seconds at `playback_updated_at` (database clock), and a monotonically increasing `playback_version`.
- Only the `update_playback` RPC changes it, after checking that the caller is the host (or, for skips, that the host lets listeners skip). A trigger broadcasts the new row to `room:<id>`. Clients drop any update whose version is older than the one they already have.
- Every client estimates the server clock offset NTP-style (`server_time()` and heartbeat samples, keeping the lowest-latency sample) and extrapolates `position + (now − updated_at)` while the room is playing.
- `usePlaybackSync` keeps the local YouTube player on that timeline. It loads or cues the right video, plays or pauses, and seeks when drift exceeds 0.9 s (with a cooldown so a buffering player isn't hammered). It re-pauses an embed that someone started locally while the room is paused.
- **Late joiners and reconnects** fetch the current row and start at the extrapolated position. After a Realtime reconnect, the client re-reads everything and resyncs its clock.
- **Autoplay policies:** if the browser won't start audio, the player shows a "Tap to listen in sync" button. Calling `play()` inside that click satisfies autoplay rules.
- **End of track:** the host's (or any controller's) player reports `ended` with the item id. The server advances only if that item is still current, so duplicate reports are harmless. Unplayable videos (removed, private, embedding disabled) are skipped automatically.

### Routes and codes

| URL | Screen |
| --- | --- |
| `/` | Home: ready-made rooms, live rooms, a sync demo you can host, genres, a tour of the room, world clocks, nickname roller, invite code, FAQ |
| `/explore` | Explore (search, genres, sort, invite-code card) |
| `/create` | Create a room (live Explore preview). `?vibe=…` fills it in from `src/lib/vibes.ts` |
| `/r/:slug/ready` | “Your private room is ready” (code, link, share, QR) |
| `/rooms` | My rooms (the room you're in, rooms visited in the last day, your nickname) |
| `/join`, `/j/:code` | Join with an invite code or link |
| `/r/:slug` | Listening room |

Every room has a **room code** like `LOFI-7K2Q` (four letters from the name plus four random characters). It is the room’s URL (`/r/lofi-7k2q`), and for public rooms it also works as a join code. Private rooms additionally have a secret **invite code** like `K7Q4-ZP9M`, and only that code gets you in.

### Player bar and video

The session (realtime channel, heartbeat, YouTube player) lives at the app root, so music keeps playing when you leave the room page. While you're in a room, a floating player bar just above the bottom navigation shows the track, the transport controls (for the host, or anyone the host allows) and your own volume; tap it to return, × to leave.

The video is a single DOM node, positioned over whichever video area is on screen: the room's hero card, or the "Now playing" column on wide screens elsewhere in the app. Without one (narrower windows, phones) it floats just above the player bar.

### YouTube policy

- Nothing is drawn over the video: badges, "Tap to listen" and "Video unavailable" messages sit beside or below it.
- Audio-only playback isn't allowed, so the video stays visible while it plays, at least 200 px tall.

### Security model

- **Anonymous identity:** a Supabase anonymous user. A guest identity is never treated as proof of ownership: host rights live in `participants.role` and are checked server-side, under a row lock, on every privileged action.
- **Private rooms** never appear in `list_public_rooms`, and RLS hides their rows from non-members. Joining by slug returns the same `room_not_found` as a room that doesn't exist, so private rooms can't be enumerated.
- **RPCs, not trust:** every write RPC takes the caller’s identity from the session (`auth.uid()`), never from arguments. It validates input, rate-limits per user and per IP, and calls internal `app_*` functions that clients cannot execute directly.
- **Invitation codes** are 8 characters from an unambiguous alphabet (`K7Q4-ZP9M`, about 40 bits). They are stored only as HMAC-SHA256 keyed with a Vault secret, in `room_invites`, a table with no client access at all. Each user gets 10 wrong guesses per 10 minutes (30 per IP); after that, lookups are refused *before* any guess is tested, and the UI shows how many attempts remain. Hosts can reset the code, which invalidates the old one.
- **Writes:** the browser can only `SELECT` (filtered by RLS) and `INSERT` chat messages (specific columns only). A trigger stamps the sender, nickname and timestamp, strips control characters, enforces 500 characters, and rate-limits to 6 messages per 10 s and 60 per 5 min. Clients can't forge system messages.
- **Realtime Authorization:** room channels are private. Only members can receive broadcasts and presence. Clients may publish presence only, never broadcasts, so playback commands can't be forged over the socket.
- **Rate limits** (Postgres fixed windows) apply to room creation, joins, invitation attempts, playback, queue edits, moderation and chat.
- **Host permissions:** play, pause and seek are always host-only. In settings the host chooses who can add tracks (everyone or host only), and whether listeners can reorder or skip. Chat can be turned off or put in slow mode (one message every 3 s). All of this is enforced in SQL.
- **Moderation:** hosts can make someone else host, mute them in chat, clear their queued tracks, or remove them. A removed listener's anonymous identity is banned from that room. Nicknames are unique within a room.

### Room lifecycle

- A participant counts as **active** if seen in the last 60 s (20 s heartbeat). The host counts as disconnected after 90 s, and the longest-present active listener is promoted on the next heartbeat or cleanup run.
- Participants disconnected for 10 minutes are released. If they come back, they rejoin automatically: public rooms through the saved nickname, private rooms through the code saved on that device.
- **Nothing is kept after a room ends.** Deleting a room removes its participants, queue, chat, invite code, bans and event log in the same transaction. A room is deleted when:
  - the host clicks *End room for everyone*
  - the last person in it clicks *Leave*
  - nobody has been connected for 5 minutes (people who just closed the tab), or 24 h have passed since its last activity
- Clients get a `room_closed` broadcast, and listeners on the page see "This room has closed".
- The 5-minute cleanup job also deletes what room deletion can't reach directly: Supabase's stored copies of the room's live messages (`realtime.messages`), room-scoped rate-limit counters, and anonymous users who are in no room and haven't signed in for a day. Their browser simply gets a new anonymous session next time.
- One participant disconnecting never deletes a room while others are still in it.

---

## Project structure

```
src/
  app/            router, providers, route pages (landing, explore, create, join, room)
  components/     ui (shadcn), layout, common (avatar, art, code boxes…), room (listening room),
                  join, share, rooms
  features/       business logic: authentication, rooms, participants, playback, queue, chat,
                  session (app-root room session, player engine, player bar)
  hooks/ lib/     helpers, Supabase client and RPC wrapper, YouTube loader and parser
  stores/         Zustand stores (session, identity, room, player prefs)
  types/          domain and database row types
supabase/
  migrations/     schema, internal functions, triggers + Realtime, RLS + grants, pg_cron,
                  client RPCs (create_room, join_room, preview_invite, update_playback,
                  queue_add/remove/reorder, participant_action, update_room, rotate_invite, close_room)
  tests/local/    behaviour tests that run against a plain local Postgres
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `preview` | Vite dev server, type-checked production build, local preview |
| `npm run typecheck` / `lint` | TypeScript project build check, oxlint |
| `npm run test:db` | Starts a throwaway Postgres, applies all migrations over small Supabase stubs, and tests permissions, RLS, every RPC (invite-code lockout, YouTube lookups, validation), playback, failover, moderation and cleanup. Needs `initdb`/`pg_ctl`/`psql` (Postgres 15+). |

## Testing synchronisation for real

These checks need a configured Supabase project and **separate browser sessions** (different browsers, or a normal window plus a private window). Each gets its own anonymous identity.

1. Create a public room in browser A, search for a song and choose **Add to queue**. It should start playing. Search again and choose **Play now**: it should switch, with the rest of the queue still up next.
2. Open the room link in browser B and join. B should start at A's position; tap "Tap to listen" if the browser blocks autoplay.
3. In A, pause, seek, skip and reorder the queue. B should follow within a moment, with the B controls disabled.
4. Chat from both. Messages appear instantly, and the 7th message within 10 s is rejected.
5. Close A's tab. Within about 90 s, B becomes host.
6. Create a private room. Confirm it is not on Explore, that B can't open `/r/<slug>` without the code, and that the invitation link works.
7. Switch B offline and back online (DevTools). B should show "Reconnecting…", then "Back in sync".
8. In B, tap the chevron (mobile) or go to Home (desktop). Music should keep playing, with the player bar at the bottom, and tapping the bar should return to the room.

## Known limitations

- Search is limited to 100 new searches a day for the whole app (YouTube’s quota) and needs the `youtube_api_key` Vault secret. Pasted links have no such limit and need no key: oEmbed provides the title, channel and thumbnail, but not the duration.
- A removed listener stops receiving events when their client honours the removal, or at their next channel re-authorisation. A modified client could keep listening to broadcasts until then.
- Anonymous users can create new identities by clearing storage. Rate limits apply per IP as well as per identity. Enable CAPTCHA for anonymous sign-ins in production.
