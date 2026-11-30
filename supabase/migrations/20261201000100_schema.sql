-- =============================================================================
-- Listen Together — core schema
-- =============================================================================
-- Tables hold persistent room state. Transient events (presence, sync pings)
-- live in Supabase Realtime; everything security-sensitive is mutated only by
-- SECURITY DEFINER functions, reached through the client RPCs in migration 600.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'room_visibility') then
    create type public.room_visibility as enum ('public', 'private');
  end if;
  if not exists (select 1 from pg_type where typname = 'participant_role') then
    create type public.participant_role as enum ('host', 'listener');
  end if;
  if not exists (select 1 from pg_type where typname = 'playback_status') then
    create type public.playback_status as enum ('idle', 'playing', 'paused');
  end if;
  if not exists (select 1 from pg_type where typname = 'message_kind') then
    create type public.message_kind as enum ('user', 'system');
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- rooms
-- -----------------------------------------------------------------------------
-- The host is not stored here: participants.role = 'host' (enforced unique per
-- room) is the single source of truth, which avoids a circular foreign key.
-- Private invitation codes live in room_invites so no client query can ever
-- select them, even by accident.
create table if not exists public.rooms (
  id                  uuid primary key default gen_random_uuid(),
  -- Room code shown as e.g. LOFI-7K2Q: four letters from the name + four random.
  slug                text not null unique check (slug ~ '^[a-z0-9]{4}-[a-z0-9]{4}$'),
  name                text not null check (char_length(btrim(name)) between 1 and 40),
  description         text check (description is null or char_length(description) <= 160),
  genre               text check (genre is null or genre in (
                        'lofi', 'indie', 'jazz', 'hiphop', 'electronic', 'pop', 'rock', 'rnb',
                        'ambient', 'classical', 'afrobeats', 'latin', 'kpop', 'metal', 'other')),
  visibility          public.room_visibility not null default 'public',
  max_participants    integer not null default 50 check (max_participants between 2 and 500),

  -- Permissions the host grants to listeners. Play / pause / seek stay host-only.
  allow_guest_queue   boolean not null default true,
  allow_guest_reorder boolean not null default false,
  allow_guest_skip    boolean not null default false,
  chat_enabled        boolean not null default true,
  slow_mode_seconds   integer not null default 0 check (slow_mode_seconds between 0 and 60),

  -- Authoritative playback state. The position is the track offset (seconds)
  -- at playback_updated_at; clients extrapolate from there while playing.
  current_item_id     uuid,
  current_video_id    text check (current_video_id is null or current_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  playback_status     public.playback_status not null default 'idle',
  playback_position   double precision not null default 0 check (playback_position >= 0),
  playback_updated_at timestamptz not null default now(),
  playback_version    bigint not null default 0,

  created_by          uuid,
  created_at          timestamptz not null default now(),
  last_activity_at    timestamptz not null default now(),
  expires_at          timestamptz not null default (now() + interval '24 hours')
);

create index if not exists rooms_public_activity_idx
  on public.rooms (last_activity_at desc) where visibility = 'public';
create index if not exists rooms_expires_at_idx on public.rooms (expires_at);
create index if not exists rooms_created_by_idx on public.rooms (created_by, created_at desc);
create index if not exists rooms_public_genre_idx on public.rooms (genre) where visibility = 'public';

-- -----------------------------------------------------------------------------
-- room_invites — hashed invitation codes for private rooms (server-only table)
-- -----------------------------------------------------------------------------
create table if not exists public.room_invites (
  room_id    uuid primary key references public.rooms (id) on delete cascade,
  code_hash  text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- participants — room membership for anonymous users
-- -----------------------------------------------------------------------------
create table if not exists public.participants (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  nickname     text not null check (char_length(nickname) between 1 and 32),
  role         public.participant_role not null default 'listener',
  chat_muted   boolean not null default false,
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (room_id, user_id)
);

create unique index if not exists participants_one_host_per_room
  on public.participants (room_id) where role = 'host';
-- Nicknames are unique within a room (case-insensitive).
create unique index if not exists participants_room_nickname_uq
  on public.participants (room_id, lower(nickname));
create index if not exists participants_room_seen_idx
  on public.participants (room_id, last_seen_at desc);
create index if not exists participants_user_idx on public.participants (user_id);
create index if not exists participants_last_seen_idx on public.participants (last_seen_at);

-- -----------------------------------------------------------------------------
-- room_bans — users removed by a host cannot rejoin with the same identity
-- -----------------------------------------------------------------------------
create table if not exists public.room_bans (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- -----------------------------------------------------------------------------
-- queue_items — the shared queue. Items before the current item are history,
-- items after it are "up next".
-- -----------------------------------------------------------------------------
create table if not exists public.queue_items (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references public.rooms (id) on delete cascade,
  video_id          text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title             text not null check (char_length(title) between 1 and 200),
  artist            text check (artist is null or char_length(artist) <= 120),
  thumbnail_url     text check (thumbnail_url is null or char_length(thumbnail_url) <= 500),
  duration_seconds  integer check (duration_seconds is null or duration_seconds > 0),
  added_by          uuid references public.participants (id) on delete set null,
  added_by_nickname text not null check (char_length(added_by_nickname) between 1 and 32),
  position          integer not null,
  created_at        timestamptz not null default now()
);

create index if not exists queue_items_room_position_idx on public.queue_items (room_id, position);
create index if not exists queue_items_added_by_idx on public.queue_items (added_by);

-- -----------------------------------------------------------------------------
-- messages — room chat. System messages (joins, leaves, host changes) have no
-- sender and can only be written by trusted server functions.
-- -----------------------------------------------------------------------------
create table if not exists public.messages (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid not null references public.rooms (id) on delete cascade,
  participant_id uuid references public.participants (id) on delete set null,
  user_id        uuid,
  kind           public.message_kind not null default 'user',
  nickname       text,
  content        text not null check (char_length(content) between 1 and 500),
  -- System messages carry structured details for rich rendering, e.g.
  -- {"type": "queue_add", "title": "...", "thumbnail_url": "..."}.
  meta           jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

create index if not exists messages_room_created_idx on public.messages (room_id, created_at desc);
create index if not exists messages_participant_idx on public.messages (participant_id);

-- -----------------------------------------------------------------------------
-- room_events — audit trail of membership / moderation actions (server-only)
-- -----------------------------------------------------------------------------
create table if not exists public.room_events (
  id             bigint generated always as identity primary key,
  room_id        uuid not null references public.rooms (id) on delete cascade,
  participant_id uuid references public.participants (id) on delete set null,
  event_type     text not null check (char_length(event_type) between 1 and 64),
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

create index if not exists room_events_room_created_idx on public.room_events (room_id, created_at desc);
create index if not exists room_events_participant_idx on public.room_events (participant_id);
create index if not exists room_events_created_idx on public.room_events (created_at);

-- -----------------------------------------------------------------------------
-- rate_limits — fixed-window counters used by the RPCs and chat
-- -----------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         integer not null default 0,
  primary key (key, window_start)
);

create index if not exists rate_limits_window_idx on public.rate_limits (window_start);
