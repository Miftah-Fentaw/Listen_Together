-- =============================================================================
-- Listen Together — full database setup (GENERATED, do not edit by hand)
-- Built from supabase/migrations/*.sql with: npm run db:bundle
--
-- Paste into Supabase → SQL Editor → New query, then Run. Safe to run again.
-- =============================================================================

-- >>> 20261201000100_schema.sql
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

-- >>> 20261201000200_functions.sql
-- =============================================================================
-- Listen Together — server functions
-- =============================================================================
-- Naming:
--   app_*      Trusted operations. Not callable by clients; the RPCs in
--              migration 600 call them after deriving the caller's identity
--              from auth.uid() and validating input.
--   others     Client-callable RPCs that derive identity from auth.uid().
--
-- Errors are raised with machine-readable messages (e.g. 'room_full') that the
-- client translates into friendly text.
--
-- Timing constants (kept in one place on purpose):
--   participant counts as active        last_seen_at within 60 seconds
--   host considered disconnected        last_seen_at older than 90 seconds
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utilities
-- -----------------------------------------------------------------------------

create or replace function public.server_time()
returns bigint
language sql
volatile
set search_path = ''
as $$
  select floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

create or replace function public.consume_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits   integer;
begin
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as rl (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = rl.hits + 1
  returning hits into v_hits;

  return v_hits <= p_limit;
end;
$$;

-- Same as consume_rate_limit but returns the hit count, so callers can tell
-- people how many attempts they have left.
create or replace function public.consume_rate_limit_count(p_key text, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits   integer;
begin
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits as rl (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = rl.hits + 1
  returning hits into v_hits;
  return v_hits;
end;
$$;

-- Current count without incrementing (to refuse before doing any work).
create or replace function public.rate_limit_peek(p_key text, p_window_seconds integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select hits from public.rate_limits
    where key = p_key
      and window_start = to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds)
  ), 0);
$$;

create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.participants p
    where p.room_id = p_room_id and p.user_id = (select auth.uid())
  );
$$;

-- Used by Realtime Authorization policies. Topics look like 'room:<uuid>'.
create or replace function public.can_access_room_topic(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_topic is null or p_topic !~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_room_member(substring(p_topic from 6)::uuid);
end;
$$;

-- Broadcast to a room's private Realtime channel. A Realtime hiccup must
-- never roll back the state change that triggered it.
create or replace function public.room_broadcast(p_room_id uuid, p_event text, p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(p_payload, p_event, 'room:' || p_room_id::text, true);
exception when others then
  raise warning 'room_broadcast(%, %) failed: %', p_room_id, p_event, sqlerrm;
end;
$$;

create or replace function public.post_system_message(p_room_id uuid, p_content text, p_meta jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.system_message', 'on', true);
  insert into public.messages (room_id, kind, content, meta)
  values (p_room_id, 'system', left(p_content, 500), coalesce(p_meta, '{}'::jsonb));
  perform set_config('app.system_message', 'off', true);
end;
$$;

create or replace function public.log_room_event(
  p_room_id uuid, p_participant_id uuid, p_event_type text, p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.room_events (room_id, participant_id, event_type, metadata)
  values (p_room_id, p_participant_id, p_event_type, coalesce(p_metadata, '{}'::jsonb));
$$;

create or replace function public.app_get_member(p_room_id uuid, p_user_id uuid)
returns public.participants
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_p public.participants;
begin
  select * into v_p from public.participants
  where room_id = p_room_id and user_id = p_user_id;
  if not found then
    raise exception 'not_a_member';
  end if;
  return v_p;
end;
$$;

-- -----------------------------------------------------------------------------
-- Host management
-- -----------------------------------------------------------------------------

-- Promote the longest-present active participant (excluding one, optionally).
create or replace function public.app_promote_next_host(p_room_id uuid, p_exclude uuid default null)
returns public.participants
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next public.participants;
begin
  select * into v_next from public.participants
  where room_id = p_room_id
    and last_seen_at > now() - interval '60 seconds'
    and (p_exclude is null or id <> p_exclude)
  order by joined_at asc
  limit 1;

  if not found then
    return null;
  end if;

  -- Demote first: participants_one_host_per_room allows only one host.
  update public.participants set role = 'listener'
  where room_id = p_room_id and role = 'host' and id <> v_next.id;

  update public.participants set role = 'host'
  where id = v_next.id
  returning * into v_next;

  perform public.post_system_message(p_room_id, v_next.nickname || ' is now the host',
    jsonb_build_object('type', 'host', 'nickname', v_next.nickname));
  perform public.log_room_event(p_room_id, v_next.id, 'host_assigned', jsonb_build_object('reason', 'failover'));
  return v_next;
end;
$$;

-- Make sure a connected host exists. Cheap when the host is healthy.
create or replace function public.ensure_room_host(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host_seen timestamptz;
begin
  select last_seen_at into v_host_seen from public.participants
  where room_id = p_room_id and role = 'host';

  if found and v_host_seen > now() - interval '90 seconds' then
    return;
  end if;

  -- Serialize failover per room, then re-check under the lock.
  perform 1 from public.rooms where id = p_room_id for update;

  select last_seen_at into v_host_seen from public.participants
  where room_id = p_room_id and role = 'host';

  if found and v_host_seen > now() - interval '90 seconds' then
    return;
  end if;

  perform public.app_promote_next_host(p_room_id, null);
end;
$$;

-- -----------------------------------------------------------------------------
-- Client RPC: heartbeat — keeps membership fresh, drives host failover and
-- doubles as a clock-sync sample.
-- -----------------------------------------------------------------------------
create or replace function public.heartbeat(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_p   public.participants;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  update public.participants set last_seen_at = now()
  where room_id = p_room_id and user_id = v_uid
  returning * into v_p;

  if not found then
    return jsonb_build_object('member', false, 'server_time', public.server_time());
  end if;

  update public.rooms
  set last_activity_at = now(), expires_at = now() + interval '24 hours'
  where id = p_room_id and last_activity_at < now() - interval '30 seconds';

  perform public.ensure_room_host(p_room_id);

  select * into v_p from public.participants where id = v_p.id;

  return jsonb_build_object(
    'member', true,
    'participant', to_jsonb(v_p),
    'server_time', public.server_time()
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Client RPCs: public discovery. Private rooms are never returned.
-- -----------------------------------------------------------------------------
create or replace function public.list_public_rooms(
  p_search text default null,
  p_sort text default 'popular',
  p_active_only boolean default true,
  p_limit integer default 24,
  p_genre text default null
)
returns table (
  id                    uuid,
  slug                  text,
  name                  text,
  description           text,
  genre                 text,
  host_nickname         text,
  host_user_id          uuid,
  listener_preview      jsonb,
  listener_count        integer,
  max_participants      integer,
  playback_status       public.playback_status,
  current_video_id      text,
  current_title         text,
  current_artist        text,
  current_thumbnail_url text,
  created_at            timestamptz,
  last_activity_at      timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pattern text;
begin
  if p_search is not null and btrim(p_search) <> '' then
    v_pattern := '%' || replace(replace(replace(left(btrim(p_search), 60), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  select
    r.id, r.slug, r.name, r.description, r.genre,
    h.nickname,
    h.user_id,
    coalesce(lp.preview, '[]'::jsonb),
    coalesce(c.cnt, 0)::integer,
    r.max_participants,
    r.playback_status,
    r.current_video_id,
    q.title, q.artist, q.thumbnail_url,
    r.created_at, r.last_activity_at
  from public.rooms r
  left join lateral (
    select count(*)::integer as cnt from public.participants p
    where p.room_id = r.id and p.last_seen_at > now() - interval '60 seconds'
  ) c on true
  left join lateral (
    -- A few listeners for the avatar stack on room cards (public rooms only).
    select jsonb_agg(jsonb_build_object('nickname', x.nickname, 'user_id', x.user_id)) as preview
    from (
      select p.nickname, p.user_id from public.participants p
      where p.room_id = r.id and p.last_seen_at > now() - interval '60 seconds'
      order by (p.role = 'host') desc, p.joined_at
      limit 3
    ) x
  ) lp on true
  left join public.participants h on h.room_id = r.id and h.role = 'host'
  left join public.queue_items q on q.id = r.current_item_id
  where r.visibility = 'public'
    and (p_genre is null or r.genre = p_genre)
    and (not coalesce(p_active_only, true) or coalesce(c.cnt, 0) > 0)
    and (v_pattern is null or r.name ilike v_pattern or r.description ilike v_pattern)
  order by
    case when p_sort = 'popular' then coalesce(c.cnt, 0) end desc nulls last,
    case when p_sort = 'newest' then r.created_at end desc nulls last,
    r.last_activity_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60);
end;
$$;

create or replace function public.get_public_room(p_slug text)
returns table (
  id                    uuid,
  slug                  text,
  name                  text,
  description           text,
  genre                 text,
  host_nickname         text,
  listener_count        integer,
  max_participants      integer,
  playback_status       public.playback_status,
  current_title         text,
  current_artist        text,
  current_thumbnail_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, r.slug, r.name, r.description, r.genre, h.nickname,
    (select count(*)::integer from public.participants p
      where p.room_id = r.id and p.last_seen_at > now() - interval '60 seconds'),
    r.max_participants, r.playback_status,
    q.title, q.artist, q.thumbnail_url
  from public.rooms r
  left join public.participants h on h.room_id = r.id and h.role = 'host'
  left join public.queue_items q on q.id = r.current_item_id
  where r.slug = lower(p_slug) and r.visibility = 'public';
$$;

-- -----------------------------------------------------------------------------
-- app_* : trusted operations (service role only)
-- -----------------------------------------------------------------------------

create or replace function public.app_room_preview(p_room_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'slug', r.slug,
    'name', r.name,
    'description', r.description,
    'visibility', r.visibility,
    'host_nickname', (select nickname from public.participants where room_id = r.id and role = 'host'),
    'listener_count', (select count(*) from public.participants p
                        where p.room_id = r.id and p.last_seen_at > now() - interval '60 seconds'),
    'max_participants', r.max_participants,
    'genre', r.genre,
    'current_title', (select title from public.queue_items where id = r.current_item_id)
  )
  from public.rooms r where r.id = p_room_id;
$$;

create or replace function public.app_create_room(
  p_user_id uuid,
  p_slug text,
  p_name text,
  p_description text,
  p_visibility public.room_visibility,
  p_nickname text,
  p_max_participants integer,
  p_invite_hash text default null,
  p_genre text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_p    public.participants;
begin
  if p_visibility = 'private' and p_invite_hash is null then
    raise exception 'invite_required';
  end if;

  insert into public.rooms (slug, name, description, genre, visibility, max_participants, created_by)
  values (p_slug, btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), p_genre, p_visibility,
          coalesce(p_max_participants, 50), p_user_id)
  returning * into v_room;

  insert into public.participants (room_id, user_id, nickname, role)
  values (v_room.id, p_user_id, p_nickname, 'host')
  returning * into v_p;

  if p_visibility = 'private' then
    insert into public.room_invites (room_id, code_hash) values (v_room.id, p_invite_hash);
  end if;

  perform public.log_room_event(v_room.id, v_p.id, 'room_created', jsonb_build_object('visibility', p_visibility));
  perform public.post_system_message(v_room.id, p_nickname || ' started the room',
    jsonb_build_object('type', 'created', 'nickname', p_nickname));

  return jsonb_build_object('room', to_jsonb(v_room), 'participant', to_jsonb(v_p));
end;
$$;

create or replace function public.app_join_room(p_user_id uuid, p_room_id uuid, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room     public.rooms;
  v_p        public.participants;
  v_active   integer;
  v_has_host boolean;
  v_is_new   boolean := false;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  if exists (select 1 from public.room_bans where room_id = p_room_id and user_id = p_user_id) then
    raise exception 'banned';
  end if;

  if exists (
    select 1 from public.participants
    where room_id = p_room_id and lower(nickname) = lower(p_nickname) and user_id <> p_user_id
  ) then
    raise exception 'nickname_taken';
  end if;

  select * into v_p from public.participants where room_id = p_room_id and user_id = p_user_id;

  if found then
    update public.participants
    set nickname = coalesce(p_nickname, nickname), last_seen_at = now()
    where id = v_p.id
    returning * into v_p;
  else
    select count(*) into v_active from public.participants
    where room_id = p_room_id and last_seen_at > now() - interval '60 seconds';

    if v_active >= v_room.max_participants then
      raise exception 'room_full';
    end if;

    select exists (select 1 from public.participants where room_id = p_room_id and role = 'host')
    into v_has_host;

    insert into public.participants (room_id, user_id, nickname, role)
    values (p_room_id, p_user_id, p_nickname,
            (case when v_has_host then 'listener' else 'host' end)::public.participant_role)
    returning * into v_p;

    v_is_new := true;
    perform public.log_room_event(p_room_id, v_p.id, 'participant_joined');
    perform public.post_system_message(p_room_id, p_nickname || ' joined the room',
      jsonb_build_object('type', 'joined', 'nickname', p_nickname));
  end if;

  update public.rooms
  set last_activity_at = now(), expires_at = now() + interval '24 hours'
  where id = p_room_id;

  perform public.ensure_room_host(p_room_id);

  select * into v_room from public.rooms where id = p_room_id;
  select * into v_p from public.participants where id = v_p.id;

  return jsonb_build_object('room', to_jsonb(v_room), 'participant', to_jsonb(v_p), 'is_new', v_is_new);
end;
$$;

-- Applies a new playback state and bumps the version so clients can discard
-- stale updates that arrive out of order.
create or replace function public.app_set_playback(
  p_room_id uuid,
  p_item public.queue_items,
  p_status public.playback_status,
  p_position double precision
)
returns public.rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  update public.rooms
  set current_item_id     = p_item.id,
      current_video_id    = p_item.video_id,
      playback_status     = p_status,
      playback_position   = greatest(0, least(coalesce(p_position, 0), 86400)),
      playback_updated_at = clock_timestamp(),
      playback_version    = playback_version + 1,
      last_activity_at    = now()
  where id = p_room_id
  returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.app_update_playback(
  p_user_id uuid,
  p_room_id uuid,
  p_action text,
  p_position double precision default null,
  p_item_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room     public.rooms;
  v_p        public.participants;
  v_cur      public.queue_items;
  v_target   public.queue_items;
  v_now_pos  double precision;
  v_position double precision;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_p := public.app_get_member(p_room_id, p_user_id);
  -- Play / pause / seek are the host's. Skipping can be shared with listeners.
  if v_p.role <> 'host' and not (
    v_room.allow_guest_skip and p_action in ('next', 'previous', 'play_item', 'ended')
  ) then
    raise exception 'not_allowed';
  end if;

  update public.participants set last_seen_at = now() where id = v_p.id;

  if v_room.current_item_id is not null then
    select * into v_cur from public.queue_items where id = v_room.current_item_id;
  end if;

  -- Where the room is right now, extrapolated from the last authoritative state.
  v_now_pos := v_room.playback_position + case
    when v_room.playback_status = 'playing'
      then greatest(extract(epoch from (clock_timestamp() - v_room.playback_updated_at)), 0)
    else 0 end;

  v_position := case when p_position is null then null else greatest(0, least(p_position, 86400)) end;
  if v_position is not null and v_cur.duration_seconds is not null then
    v_position := least(v_position, v_cur.duration_seconds);
  end if;

  case p_action
    when 'play' then
      if v_room.playback_status = 'idle' or v_cur.id is null then
        select * into v_target from public.queue_items
        where room_id = p_room_id and position > coalesce(v_cur.position, -2147483648)
        order by position limit 1;
        if v_target.id is null then
          v_target := v_cur;
        end if;
        if v_target.id is null then
          raise exception 'queue_empty';
        end if;
        v_room := public.app_set_playback(p_room_id, v_target, 'playing', 0);
      else
        v_room := public.app_set_playback(p_room_id, v_cur, 'playing', coalesce(v_position, v_now_pos));
      end if;

    when 'pause' then
      if v_cur.id is null or v_room.playback_status = 'idle' then
        raise exception 'nothing_playing';
      end if;
      v_room := public.app_set_playback(p_room_id, v_cur, 'paused', coalesce(v_position, v_now_pos));

    when 'seek' then
      if v_cur.id is null or v_room.playback_status = 'idle' then
        raise exception 'nothing_playing';
      end if;
      if v_position is null then
        raise exception 'invalid_position';
      end if;
      v_room := public.app_set_playback(p_room_id, v_cur, v_room.playback_status, v_position);

    when 'next', 'ended' then
      -- 'ended' is idempotent: several clients may report the same track end.
      if p_action = 'ended' and (p_item_id is null or p_item_id is distinct from v_room.current_item_id) then
        return jsonb_build_object('room', to_jsonb(v_room), 'changed', false);
      end if;
      select * into v_target from public.queue_items
      where room_id = p_room_id and position > coalesce(v_cur.position, -2147483648)
      order by position limit 1;
      if v_target.id is not null then
        v_room := public.app_set_playback(p_room_id, v_target, 'playing', 0);
      elsif v_cur.id is not null then
        -- End of the queue: keep the last track as history and go idle.
        v_room := public.app_set_playback(p_room_id, v_cur, 'idle', 0);
      else
        raise exception 'queue_empty';
      end if;

    when 'previous' then
      if v_cur.id is null then
        raise exception 'nothing_playing';
      end if;
      select * into v_target from public.queue_items
      where room_id = p_room_id and position < v_cur.position
      order by position desc limit 1;
      if v_target.id is null or v_now_pos > 5 then
        -- Restart the current track (standard player behaviour).
        v_room := public.app_set_playback(p_room_id, v_cur, 'playing', 0);
      else
        v_room := public.app_set_playback(p_room_id, v_target, 'playing', 0);
      end if;

    when 'play_item' then
      select * into v_target from public.queue_items where id = p_item_id and room_id = p_room_id;
      if v_target.id is null then
        raise exception 'item_not_found';
      end if;
      v_room := public.app_set_playback(p_room_id, v_target, 'playing', 0);

    else
      raise exception 'invalid_action';
  end case;

  return jsonb_build_object('room', to_jsonb(v_room), 'changed', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Queue
-- -----------------------------------------------------------------------------

create or replace function public.app_queue_add(
  p_user_id uuid,
  p_room_id uuid,
  p_video_id text,
  p_title text,
  p_artist text,
  p_thumbnail_url text,
  p_duration_seconds integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  public.rooms;
  v_p     public.participants;
  v_item  public.queue_items;
  v_count integer;
  v_pos   integer;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_p := public.app_get_member(p_room_id, p_user_id);
  if v_p.role <> 'host' and not v_room.allow_guest_queue then
    raise exception 'not_allowed';
  end if;

  select count(*) into v_count from public.queue_items where room_id = p_room_id;
  if v_count >= 300 then
    raise exception 'queue_full';
  end if;

  select coalesce(max(position), 0) + 1 into v_pos from public.queue_items where room_id = p_room_id;

  insert into public.queue_items
    (room_id, video_id, title, artist, thumbnail_url, duration_seconds, added_by, added_by_nickname, position)
  values
    (p_room_id, p_video_id, left(btrim(p_title), 200), nullif(left(btrim(coalesce(p_artist, '')), 120), ''),
     left(p_thumbnail_url, 500), p_duration_seconds, v_p.id, v_p.nickname, v_pos)
  returning * into v_item;

  update public.participants set last_seen_at = now() where id = v_p.id;

  perform public.post_system_message(p_room_id, v_p.nickname || ' added ' || v_item.title || ' to the queue',
    jsonb_build_object('type', 'queue_add', 'nickname', v_p.nickname, 'user_id', v_p.user_id,
                       'item_id', v_item.id, 'video_id', v_item.video_id, 'title', v_item.title,
                       'artist', v_item.artist, 'thumbnail_url', v_item.thumbnail_url));

  -- Nothing playing? Start the new track right away.
  if v_room.current_item_id is null or v_room.playback_status = 'idle' then
    v_room := public.app_set_playback(p_room_id, v_item, 'playing', 0);
  end if;

  return jsonb_build_object('item', to_jsonb(v_item), 'room', to_jsonb(v_room));
end;
$$;

create or replace function public.app_queue_remove(p_user_id uuid, p_room_id uuid, p_item_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_p    public.participants;
  v_item public.queue_items;
  v_next public.queue_items;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_p := public.app_get_member(p_room_id, p_user_id);

  select * into v_item from public.queue_items where id = p_item_id and room_id = p_room_id;
  if not found then
    raise exception 'item_not_found';
  end if;

  if v_p.role <> 'host' and v_item.added_by is distinct from v_p.id then
    raise exception 'not_allowed';
  end if;

  if v_item.id = v_room.current_item_id then
    select * into v_next from public.queue_items
    where room_id = p_room_id and position > v_item.position
    order by position limit 1;

    if v_next.id is not null then
      v_room := public.app_set_playback(p_room_id, v_next, 'playing', 0);
    else
      update public.rooms
      set current_item_id = null, current_video_id = null, playback_status = 'idle',
          playback_position = 0, playback_updated_at = clock_timestamp(),
          playback_version = playback_version + 1, last_activity_at = now()
      where id = p_room_id
      returning * into v_room;
    end if;
  end if;

  delete from public.queue_items where id = v_item.id;

  return jsonb_build_object('room', to_jsonb(v_room));
end;
$$;

-- Reorders the upcoming part of the queue. p_item_ids must contain exactly the
-- current set of upcoming items; otherwise the client is out of date.
create or replace function public.app_queue_reorder(p_user_id uuid, p_room_id uuid, p_item_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room     public.rooms;
  v_p        public.participants;
  v_base     integer;
  v_upcoming uuid[];
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_p := public.app_get_member(p_room_id, p_user_id);
  if v_p.role <> 'host' and not v_room.allow_guest_reorder then
    raise exception 'not_allowed';
  end if;

  select coalesce((select position from public.queue_items where id = v_room.current_item_id), 0)
  into v_base;

  select coalesce(array_agg(id order by position), '{}') into v_upcoming
  from public.queue_items
  where room_id = p_room_id
    and (v_room.current_item_id is null or position > v_base);

  if coalesce(array_length(p_item_ids, 1), 0) <> coalesce(array_length(v_upcoming, 1), 0)
     or exists (select unnest(p_item_ids) except select unnest(v_upcoming))
     or (select count(distinct x) from unnest(p_item_ids) as x) <> coalesce(array_length(p_item_ids, 1), 0)
  then
    raise exception 'queue_changed';
  end if;

  update public.queue_items q
  set position = v_base + o.ord::integer
  from unnest(p_item_ids) with ordinality as o (id, ord)
  where q.id = o.id and q.room_id = p_room_id;

  return jsonb_build_object('ok', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Participants
-- -----------------------------------------------------------------------------

create or replace function public.app_participant_action(
  p_user_id uuid,
  p_room_id uuid,
  p_action text,
  p_target_id uuid default null,
  p_nickname text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     public.participants;
  v_target public.participants;
begin
  perform 1 from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_me := public.app_get_member(p_room_id, p_user_id);

  case p_action
    when 'leave' then
      delete from public.participants where id = v_me.id;
      perform public.log_room_event(p_room_id, null, 'participant_left', jsonb_build_object('nickname', v_me.nickname));
      perform public.post_system_message(p_room_id, v_me.nickname || ' left the room',
        jsonb_build_object('type', 'left', 'nickname', v_me.nickname));
      if v_me.role = 'host' then
        perform public.app_promote_next_host(p_room_id, v_me.id);
      end if;
      update public.rooms set last_activity_at = now() where id = p_room_id;
      return jsonb_build_object('ok', true);

    when 'rename' then
      if p_nickname is null then
        raise exception 'invalid_nickname';
      end if;
      if exists (select 1 from public.participants
                 where room_id = p_room_id and lower(nickname) = lower(p_nickname) and id <> v_me.id) then
        raise exception 'nickname_taken';
      end if;
      update public.participants set nickname = p_nickname where id = v_me.id returning * into v_me;
      return jsonb_build_object('participant', to_jsonb(v_me));

    when 'kick', 'transfer_host', 'mute', 'unmute', 'clear_tracks' then
      if v_me.role <> 'host' then
        raise exception 'not_host';
      end if;
      select * into v_target from public.participants where id = p_target_id and room_id = p_room_id;
      if not found then
        raise exception 'participant_not_found';
      end if;
      if v_target.id = v_me.id then
        raise exception 'invalid_target';
      end if;

      if p_action = 'kick' then
        insert into public.room_bans (room_id, user_id) values (p_room_id, v_target.user_id)
        on conflict do nothing;
        delete from public.participants where id = v_target.id;
        perform public.log_room_event(p_room_id, v_me.id, 'participant_removed',
          jsonb_build_object('nickname', v_target.nickname, 'user_id', v_target.user_id));
        perform public.post_system_message(p_room_id, v_target.nickname || ' was removed from the room',
          jsonb_build_object('type', 'removed', 'nickname', v_target.nickname));
      elsif p_action = 'transfer_host' then
        update public.participants set role = 'listener' where id = v_me.id;
        update public.participants set role = 'host' where id = v_target.id;
        perform public.log_room_event(p_room_id, v_me.id, 'host_transferred',
          jsonb_build_object('to', v_target.id));
        perform public.post_system_message(p_room_id, v_target.nickname || ' is now the host',
          jsonb_build_object('type', 'host', 'nickname', v_target.nickname, 'from', v_me.nickname));
      elsif p_action in ('mute', 'unmute') then
        update public.participants set chat_muted = (p_action = 'mute') where id = v_target.id;
        perform public.log_room_event(p_room_id, v_me.id, 'participant_' || p_action || 'd',
          jsonb_build_object('nickname', v_target.nickname));
      else
        -- Clear the target's upcoming tracks (never the one playing right now).
        delete from public.queue_items q
        using public.rooms r
        where q.room_id = p_room_id and r.id = p_room_id
          and q.added_by = v_target.id
          and q.id is distinct from r.current_item_id
          and q.position > coalesce((select position from public.queue_items where id = r.current_item_id), -2147483648);
        perform public.log_room_event(p_room_id, v_me.id, 'tracks_cleared',
          jsonb_build_object('nickname', v_target.nickname));
      end if;
      return jsonb_build_object('ok', true);

    else
      raise exception 'invalid_action';
  end case;
end;
$$;

-- -----------------------------------------------------------------------------
-- Room settings, invitations, closing
-- -----------------------------------------------------------------------------

create or replace function public.app_update_room(
  p_user_id uuid,
  p_room_id uuid,
  p_patch jsonb,
  p_invite_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_p    public.participants;
  v_vis  public.room_visibility;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_p := public.app_get_member(p_room_id, p_user_id);
  if v_p.role <> 'host' then
    raise exception 'not_host';
  end if;

  v_vis := coalesce((p_patch ->> 'visibility')::public.room_visibility, v_room.visibility);

  if v_vis = 'private' and v_room.visibility = 'public' then
    if p_invite_hash is null then
      raise exception 'invite_required';
    end if;
    insert into public.room_invites (room_id, code_hash) values (p_room_id, p_invite_hash)
    on conflict (room_id) do update set code_hash = excluded.code_hash, created_at = now();
  elsif v_vis = 'public' then
    delete from public.room_invites where room_id = p_room_id;
  end if;

  update public.rooms set
    name                = coalesce(nullif(btrim(p_patch ->> 'name'), ''), name),
    description         = case when p_patch ? 'description'
                            then nullif(btrim(coalesce(p_patch ->> 'description', '')), '')
                            else description end,
    genre               = case when p_patch ? 'genre' then nullif(p_patch ->> 'genre', '') else genre end,
    max_participants    = coalesce((p_patch ->> 'max_participants')::integer, max_participants),
    allow_guest_queue   = coalesce((p_patch ->> 'allow_guest_queue')::boolean, allow_guest_queue),
    allow_guest_reorder = coalesce((p_patch ->> 'allow_guest_reorder')::boolean, allow_guest_reorder),
    allow_guest_skip    = coalesce((p_patch ->> 'allow_guest_skip')::boolean, allow_guest_skip),
    chat_enabled        = coalesce((p_patch ->> 'chat_enabled')::boolean, chat_enabled),
    slow_mode_seconds   = coalesce((p_patch ->> 'slow_mode_seconds')::integer, slow_mode_seconds),
    visibility          = v_vis,
    last_activity_at    = now()
  where id = p_room_id
  returning * into v_room;

  perform public.log_room_event(p_room_id, v_p.id, 'room_updated', p_patch);

  return jsonb_build_object('room', to_jsonb(v_room));
end;
$$;

create or replace function public.app_rotate_invite(p_user_id uuid, p_room_id uuid, p_invite_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_p    public.participants;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_p := public.app_get_member(p_room_id, p_user_id);
  if v_p.role <> 'host' then
    raise exception 'not_host';
  end if;
  if v_room.visibility <> 'private' then
    raise exception 'not_private';
  end if;

  insert into public.room_invites (room_id, code_hash) values (p_room_id, p_invite_hash)
  on conflict (room_id) do update set code_hash = excluded.code_hash, created_at = now();

  perform public.log_room_event(p_room_id, v_p.id, 'invite_rotated');
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.app_close_room(p_user_id uuid, p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.participants;
begin
  perform 1 from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  v_p := public.app_get_member(p_room_id, p_user_id);
  if v_p.role <> 'host' then
    raise exception 'not_host';
  end if;

  perform public.room_broadcast(p_room_id, 'room_closed', jsonb_build_object('reason', 'closed_by_host'));
  delete from public.rooms where id = p_room_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Lifecycle cleanup (pg_cron every few minutes, or the cleanup-rooms function)
-- -----------------------------------------------------------------------------
create or replace function public.cleanup_rooms(
  p_empty_grace interval default interval '15 minutes',
  p_stale_participant interval default interval '10 minutes'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r                    record;
  v_failovers          integer := 0;
  v_rooms_closed       integer := 0;
  v_participants_gone  integer := 0;
begin
  -- 1. Hand the controls to someone still connected when a host vanished.
  for r in
    select p.room_id from public.participants p
    where p.role = 'host' and p.last_seen_at < now() - interval '90 seconds'
  loop
    perform public.ensure_room_host(r.room_id);
    v_failovers := v_failovers + 1;
  end loop;

  -- 2. Forget participants who have been disconnected for a while.
  with gone as (
    delete from public.participants
    where last_seen_at < now() - p_stale_participant
    returning 1
  )
  select count(*) into v_participants_gone from gone;

  -- 3. Close rooms that are empty past the grace period, or have expired.
  for r in
    select rm.id from public.rooms rm
    where rm.expires_at < now()
       or (rm.last_activity_at < now() - p_empty_grace
           and not exists (
             select 1 from public.participants p
             where p.room_id = rm.id and p.last_seen_at > now() - interval '60 seconds'))
  loop
    perform public.room_broadcast(r.id, 'room_closed', jsonb_build_object('reason', 'inactive'));
    delete from public.rooms where id = r.id;
    v_rooms_closed := v_rooms_closed + 1;
  end loop;

  -- 4. Housekeeping.
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.room_events where created_at < now() - interval '14 days';

  return jsonb_build_object(
    'host_failovers', v_failovers,
    'participants_removed', v_participants_gone,
    'rooms_closed', v_rooms_closed
  );
end;
$$;

-- >>> 20261201000300_triggers_realtime.sql
-- =============================================================================
-- Listen Together — triggers and Realtime fan-out
-- =============================================================================
-- Every persistent change is pushed to the room's *private* Realtime channel
-- ('room:<uuid>') straight from the database. Clients never broadcast state
-- themselves, so nobody can forge playback commands or chat messages.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Chat guard: validates and normalises messages before they are stored.
-- -----------------------------------------------------------------------------
create or replace function public.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid;
  v_p    public.participants;
  v_room public.rooms;
begin
  new.created_at := now();

  if new.kind = 'system' then
    if coalesce(current_setting('app.system_message', true), 'off') <> 'on' then
      raise exception 'forbidden';
    end if;
    new.participant_id := null;
    new.user_id := null;
    new.nickname := null;
    return new;
  end if;

  new.meta := '{}'::jsonb;

  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_p from public.participants
  where id = new.participant_id and room_id = new.room_id and user_id = v_uid;
  if not found then
    raise exception 'not_a_member';
  end if;

  select * into v_room from public.rooms where id = new.room_id;
  if v_p.role <> 'host' and not v_room.chat_enabled then
    raise exception 'chat_disabled';
  end if;
  if v_p.chat_muted then
    raise exception 'chat_muted';
  end if;

  new.content := btrim(regexp_replace(new.content, '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  if char_length(new.content) = 0 then
    raise exception 'empty_message';
  end if;
  if char_length(new.content) > 500 then
    raise exception 'message_too_long';
  end if;

  -- 6 messages per 10 seconds, and 60 per 5 minutes, per user.
  if not public.consume_rate_limit('chat:burst:' || v_uid::text, 6, 10)
     or not public.consume_rate_limit('chat:sustained:' || v_uid::text, 60, 300) then
    raise exception 'rate_limited';
  end if;

  -- Slow mode: one message per N seconds for listeners.
  if v_room.slow_mode_seconds > 0 and v_p.role <> 'host'
     and not public.consume_rate_limit('chat:slow:' || new.room_id::text || ':' || v_uid::text, 1, v_room.slow_mode_seconds) then
    raise exception 'slow_mode';
  end if;

  new.user_id := v_uid;
  new.nickname := v_p.nickname;

  update public.participants set last_seen_at = now() where id = v_p.id;
  return new;
end;
$$;

drop trigger if exists messages_before_insert on public.messages;
create trigger messages_before_insert
  before insert on public.messages
  for each row execute function public.messages_before_insert();

-- -----------------------------------------------------------------------------
-- Broadcast: chat messages
-- -----------------------------------------------------------------------------
create or replace function public.broadcast_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.room_broadcast(new.room_id, 'message', to_jsonb(new));
  return null;
end;
$$;

drop trigger if exists messages_broadcast on public.messages;
create trigger messages_broadcast
  after insert on public.messages
  for each row execute function public.broadcast_message();

-- -----------------------------------------------------------------------------
-- Broadcast: room settings and playback state
-- -----------------------------------------------------------------------------
create or replace function public.broadcast_room_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.room_broadcast(new.id, 'room', to_jsonb(new));
  return null;
end;
$$;

drop trigger if exists rooms_broadcast_update on public.rooms;
create trigger rooms_broadcast_update
  after update on public.rooms
  for each row
  when (
    old.playback_version    is distinct from new.playback_version
    or old.name                is distinct from new.name
    or old.description         is distinct from new.description
    or old.visibility          is distinct from new.visibility
    or old.genre               is distinct from new.genre
    or old.max_participants    is distinct from new.max_participants
    or old.allow_guest_queue   is distinct from new.allow_guest_queue
    or old.allow_guest_reorder is distinct from new.allow_guest_reorder
    or old.allow_guest_skip    is distinct from new.allow_guest_skip
    or old.chat_enabled        is distinct from new.chat_enabled
    or old.slow_mode_seconds   is distinct from new.slow_mode_seconds
  )
  execute function public.broadcast_room_update();

-- -----------------------------------------------------------------------------
-- Broadcast: membership (joins, leaves, renames, role changes).
-- Heartbeats only touch last_seen_at and are deliberately not broadcast.
-- -----------------------------------------------------------------------------
create or replace function public.broadcast_participant_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.room_broadcast(old.room_id, 'participant',
      jsonb_build_object('op', 'DELETE', 'participant', to_jsonb(old)));
  else
    perform public.room_broadcast(new.room_id, 'participant',
      jsonb_build_object('op', tg_op, 'participant', to_jsonb(new)));
  end if;
  return null;
end;
$$;

drop trigger if exists participants_broadcast_insert on public.participants;
create trigger participants_broadcast_insert
  after insert on public.participants
  for each row execute function public.broadcast_participant_change();

drop trigger if exists participants_broadcast_update on public.participants;
create trigger participants_broadcast_update
  after update on public.participants
  for each row
  when (old.nickname is distinct from new.nickname or old.role is distinct from new.role
        or old.chat_muted is distinct from new.chat_muted)
  execute function public.broadcast_participant_change();

drop trigger if exists participants_broadcast_delete on public.participants;
create trigger participants_broadcast_delete
  after delete on public.participants
  for each row execute function public.broadcast_participant_change();

-- -----------------------------------------------------------------------------
-- Broadcast: queue. Statement-level so a reorder of 30 tracks sends one event.
-- -----------------------------------------------------------------------------
create or replace function public.broadcast_queue_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if tg_op = 'DELETE' then
    for r in select distinct room_id from old_rows loop
      perform public.room_broadcast(r.room_id, 'queue', jsonb_build_object('room_id', r.room_id, 'op', tg_op));
    end loop;
  else
    for r in select distinct room_id from new_rows loop
      perform public.room_broadcast(r.room_id, 'queue', jsonb_build_object('room_id', r.room_id, 'op', tg_op));
    end loop;
  end if;
  return null;
end;
$$;

drop trigger if exists queue_items_broadcast_insert on public.queue_items;
create trigger queue_items_broadcast_insert
  after insert on public.queue_items
  referencing new table as new_rows
  for each statement execute function public.broadcast_queue_change();

drop trigger if exists queue_items_broadcast_update on public.queue_items;
create trigger queue_items_broadcast_update
  after update on public.queue_items
  referencing new table as new_rows
  for each statement execute function public.broadcast_queue_change();

drop trigger if exists queue_items_broadcast_delete on public.queue_items;
create trigger queue_items_broadcast_delete
  after delete on public.queue_items
  referencing old table as old_rows
  for each statement execute function public.broadcast_queue_change();

-- >>> 20261201000400_security.sql
-- =============================================================================
-- Listen Together — Row Level Security, grants and Realtime Authorization
-- =============================================================================
-- Principles
--   * Clients (anon / authenticated roles) can only READ what they are allowed
--     to see. The only direct write is sending a chat message.
--   * Every other mutation goes through the RPCs (migration 600) → app_* functions.
--   * Private rooms are invisible to non-members: no row, no count, no preview.
-- =============================================================================

alter table public.rooms        enable row level security;
alter table public.room_invites enable row level security;
alter table public.participants enable row level security;
alter table public.room_bans    enable row level security;
alter table public.queue_items  enable row level security;
alter table public.messages     enable row level security;
alter table public.room_events  enable row level security;
alter table public.rate_limits  enable row level security;

-- -----------------------------------------------------------------------------
-- Table privileges (defence in depth on top of RLS)
-- -----------------------------------------------------------------------------
revoke all on public.rooms, public.room_invites, public.participants, public.room_bans,
              public.queue_items, public.messages, public.room_events, public.rate_limits
  from anon, authenticated;

grant select on public.rooms to anon, authenticated;
grant select on public.participants, public.queue_items, public.messages to authenticated;
grant insert (id, room_id, participant_id, content) on public.messages to authenticated;

grant all on public.rooms, public.room_invites, public.participants, public.room_bans,
             public.queue_items, public.messages, public.room_events, public.rate_limits
  to service_role;

-- -----------------------------------------------------------------------------
-- Policies
-- -----------------------------------------------------------------------------
drop policy if exists "Public rooms and own rooms are readable" on public.rooms;
create policy "Public rooms and own rooms are readable"
  on public.rooms for select
  to anon, authenticated
  using (visibility = 'public' or public.is_room_member(id));

drop policy if exists "Members can see participants" on public.participants;
create policy "Members can see participants"
  on public.participants for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "Members can see the queue" on public.queue_items;
create policy "Members can see the queue"
  on public.queue_items for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "Members can read messages" on public.messages;
create policy "Members can read messages"
  on public.messages for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "Members can send messages as themselves" on public.messages;
create policy "Members can send messages as themselves"
  on public.messages for insert
  to authenticated
  with check (
    kind = 'user'
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.participants p
      where p.id = messages.participant_id
        and p.room_id = messages.room_id
        and p.user_id = (select auth.uid())
    )
  );

-- room_invites, room_bans, room_events, rate_limits: RLS on, no policies →
-- unreachable from the browser. Only the service role can touch them.

-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

grant execute on function public.server_time() to anon, authenticated;
grant execute on function public.list_public_rooms(text, text, boolean, integer, text) to anon, authenticated;
grant execute on function public.get_public_room(text) to anon, authenticated;
grant execute on function public.is_room_member(uuid) to anon, authenticated;
grant execute on function public.can_access_room_topic(text) to authenticated;
grant execute on function public.heartbeat(uuid) to authenticated;

-- Functions created later in this schema must be granted explicitly.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Realtime Authorization for private channels 'room:<uuid>'
-- -----------------------------------------------------------------------------
-- Members may receive broadcasts and presence, and may publish presence.
-- Nobody may publish broadcasts from the client: all broadcasts originate from
-- the database triggers above.
drop policy if exists "Room members can receive room events" on realtime.messages;
create policy "Room members can receive room events"
  on realtime.messages for select
  to authenticated
  using (public.can_access_room_topic((select realtime.topic())));

drop policy if exists "Room members can share presence" on realtime.messages;
create policy "Room members can share presence"
  on realtime.messages for insert
  to authenticated
  with check (
    realtime.messages.extension = 'presence'
    and public.can_access_room_topic((select realtime.topic()))
  );

-- >>> 20261201000500_cron.sql
-- =============================================================================
-- Listen Together — scheduled lifecycle cleanup
-- =============================================================================
-- Runs public.cleanup_rooms() every 5 minutes with pg_cron (free on all
-- Supabase plans). If this reports that pg_cron is unavailable, enable it under
-- Database → Extensions and run this file again.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron is not available: enable it under Database → Extensions, then re-run this migration.';
    return;
  end if;

  begin
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('listen-together-cleanup', '*/5 * * * *', 'select public.cleanup_rooms();');
  exception when others then
    raise notice 'Could not schedule cleanup with pg_cron (%). Enable pg_cron, then re-run this migration.', sqlerrm;
  end;
end $$;

-- >>> 20261201000600_client_rpc.sql
-- =============================================================================
-- Listen Together — client-callable RPCs (no Edge Functions)
-- =============================================================================
-- The browser calls these with supabase.rpc(). Each one:
--   * takes the caller's identity from the session (auth.uid()), never from args
--   * validates and cleans its input
--   * applies rate limits (per anonymous user and per IP address)
--   * delegates the actual state change to the app_* functions, which check
--     permissions under a row lock
--
-- Everything here works on the Supabase free plan: Postgres, Vault (secrets),
-- the http extension (YouTube lookups) and pg_cron (cleanup).
--
-- Errors: raise exception '<code>' for normal failures (the client maps codes
-- to friendly text). Wrong invite codes are returned as {"error": {...}} rather
-- than raised, so the miss counter is committed and guessing stays limited.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Outbound HTTP for YouTube metadata (free on all plans).
do $$
begin
  create extension if not exists http with schema extensions;
exception when others then
  raise notice 'http extension unavailable (%): track titles fall back to the video id.', sqlerrm;
end $$;

-- -----------------------------------------------------------------------------
-- Secrets: Supabase Vault when present, a private table otherwise
-- -----------------------------------------------------------------------------
create table if not exists private.secrets (
  name  text primary key,
  value text not null
);
revoke all on private.secrets from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    if not exists (select 1 from vault.secrets where name = 'invite_code_pepper') then
      perform vault.create_secret(
        encode(extensions.gen_random_bytes(48), 'base64'),
        'invite_code_pepper',
        'HMAC key for private-room invite codes (Listen Together)');
    end if;
  else
    insert into private.secrets (name, value)
    values ('invite_code_pepper', encode(extensions.gen_random_bytes(48), 'base64'))
    on conflict (name) do nothing;
  end if;
end $$;

create or replace function private.get_secret(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v text;
begin
  begin
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using p_name;
  exception when others then
    v := null;
  end;
  if v is null then
    select value into v from private.secrets where name = p_name;
  end if;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Client IP as forwarded by the Supabase API gateway (PostgREST request headers).
create or replace function private.client_ip()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_headers json;
begin
  v_headers := nullif(current_setting('request.headers', true), '')::json;
  return coalesce(
    nullif(btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
    v_headers ->> 'cf-connecting-ip',
    v_headers ->> 'x-real-ip',
    'unknown');
exception when others then
  return 'unknown';
end;
$$;

create or replace function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  return v_uid;
end;
$$;

create or replace function private.rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.consume_rate_limit(p_key, p_limit, p_window_seconds) then
    raise exception 'rate_limited';
  end if;
end;
$$;

-- Uniform random string (rejection sampling over random bytes, no modulo bias).
create or replace function private.random_string(p_alphabet text, p_length integer)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_len   integer := char_length(p_alphabet);
  v_max   integer := (256 / v_len) * v_len;
  v_out   text := '';
  v_bytes bytea;
  v_b     integer;
begin
  while char_length(v_out) < p_length loop
    v_bytes := extensions.gen_random_bytes(p_length * 2);
    for i in 0 .. length(v_bytes) - 1 loop
      v_b := get_byte(v_bytes, i);
      if v_b < v_max then
        v_out := v_out || substr(p_alphabet, (v_b % v_len) + 1, 1);
        exit when char_length(v_out) = p_length;
      end if;
    end loop;
  end loop;
  return v_out;
end;
$$;

-- Strip control / zero-width / bidi characters and collapse whitespace.
create or replace function private.clean_text(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(coalesce(p_value, ''), '[\x01-\x1F\x7F-\x9F​-‏‪-‮⁠-⁯﻿]', '', 'g'),
    '\s+', ' ', 'g'));
$$;

create or replace function private.clean_nickname(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := private.clean_text(p_value);
begin
  if char_length(v) not between 2 and 20 or v ~ '^[._''\- ]' or v ~ '[<>"`\\{}\[\]|]' then
    raise exception 'invalid_nickname';
  end if;
  return v;
end;
$$;

-- Room code from the name, e.g. "Late Night Lo-fi" → "lofi-7k2q".
create or replace function private.new_room_slug(p_name text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alpha  constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_stop   constant text[] := array['the', 'and', 'with', 'for', 'room', 'session', 'night', 'late', 'club', 'music'];
  v_words  text[];
  v_choice text := '';
begin
  v_words := array(
    select w from unnest(string_to_array(regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9 ]', '', 'g'), ' ')) as w
    where char_length(w) >= 3);
  for i in reverse coalesce(array_length(v_words, 1), 0) .. 1 loop
    if not v_words[i] = any (v_stop) then
      v_choice := v_words[i];
      exit;
    end if;
  end loop;
  if v_choice = '' and coalesce(array_length(v_words, 1), 0) > 0 then
    v_choice := v_words[array_length(v_words, 1)];
  end if;
  return left(v_choice || private.random_string(v_alpha, 4), 4) || '-' || private.random_string(v_alpha, 4);
end;
$$;

-- 8 characters from an alphabet without look-alikes, shown as K7Q4-ZP9M.
create or replace function private.new_invite_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select left(c, 4) || '-' || right(c, 4)
  from (select private.random_string('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8) as c) x;
$$;

create or replace function private.normalize_code(p_input text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when char_length(c) = 8 then c end
  from (select regexp_replace(upper(coalesce(p_input, '')), '[^A-Z0-9]', '', 'g') as c) x;
$$;

-- HMAC-SHA256 with a server-only key: a leaked table alone can't be brute-forced.
create or replace function private.hash_invite_code(p_normalized text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pepper text := private.get_secret('invite_code_pepper');
begin
  if v_pepper is null then
    raise exception 'server_misconfigured';
  end if;
  return encode(extensions.hmac(p_normalized, v_pepper, 'sha256'), 'hex');
end;
$$;

-- -----------------------------------------------------------------------------
-- YouTube
-- -----------------------------------------------------------------------------

-- Video id from watch?v=, youtu.be/, /embed/, /shorts/, /live/, music.youtube.com or a bare id.
create or replace function private.youtube_video_id(p_input text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_s    text := btrim(coalesce(p_input, ''));
  v_m    text[];
  v_host text;
begin
  if v_s ~ '^[A-Za-z0-9_-]{11}$' then
    return v_s;
  end if;
  if v_s !~* '^https?://' then
    v_s := 'https://' || v_s;
  end if;
  v_m := regexp_match(v_s, '^https?://([^/?#]+)([^?#]*)(\?[^#]*)?', 'i');
  if v_m is null then
    return null;
  end if;
  v_host := lower(split_part(v_m[1], ':', 1));
  if v_host not in ('youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
                    'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be') then
    return null;
  end if;
  if v_host = 'youtu.be' then
    return (regexp_match(coalesce(v_m[2], ''), '^/([A-Za-z0-9_-]{11})(/|$)'))[1];
  end if;
  return coalesce(
    (regexp_match(coalesce(v_m[3], ''), '[?&]v=([A-Za-z0-9_-]{11})(&|$)'))[1],
    (regexp_match(coalesce(v_m[2], ''), '^/(embed|shorts|live|v|e)/([A-Za-z0-9_-]{11})(/|$)'))[2]);
end;
$$;

create or replace function private.iso_duration_seconds(p_iso text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select nullif(
    coalesce(m[1]::integer, 0) * 86400 + coalesce(m[2]::integer, 0) * 3600
      + coalesce(m[3]::integer, 0) * 60 + coalesce(m[4]::integer, 0), 0)
  from (select regexp_match(coalesce(p_iso, ''), '^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$') as m) x;
$$;

create or replace function private.clean_artist(p_author text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(btrim(regexp_replace(regexp_replace(coalesce(p_author, ''), '\s*-\s*Topic$', '', 'i'), 'VEVO$', '', 'i')), 120), '');
$$;

-- Title / channel / duration for a video. Uses the YouTube Data API when a
-- 'youtube_api_key' secret exists (durations + exact embeddable flag), else the
-- public oEmbed endpoint (401 = embedding disabled, 404 = private or removed).
create or replace function private.youtube_metadata(p_video_id text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_key    text := private.get_secret('youtube_api_key');
  v_status integer;
  v_body   text;
  v_item   jsonb;
begin
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '4000');
  exception when others then
    null;
  end;

  if v_key is not null then
    begin
      select status, content into v_status, v_body
      from extensions.http_get('https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id='
                               || p_video_id || '&key=' || v_key);
      if v_status = 200 then
        v_item := v_body::jsonb -> 'items' -> 0;
        if v_item is null then
          raise exception 'video_unavailable';
        end if;
        if (v_item -> 'status' ->> 'embeddable')::boolean is false then
          raise exception 'embed_disabled';
        end if;
        return jsonb_build_object(
          'title', left(coalesce(v_item -> 'snippet' ->> 'title', 'Untitled video'), 200),
          'artist', private.clean_artist(v_item -> 'snippet' ->> 'channelTitle'),
          'duration', private.iso_duration_seconds(v_item -> 'contentDetails' ->> 'duration'));
      end if;
    exception
      when raise_exception then raise;
      when others then null; -- fall back to oEmbed
    end;
  end if;

  begin
    select status, content into v_status, v_body
    from extensions.http_get('https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D' || p_video_id);
  exception when others then
    -- No outbound HTTP available: still playable, just without a nice title.
    return jsonb_build_object('title', 'YouTube video ' || p_video_id, 'artist', null, 'duration', null);
  end;

  if v_status in (401, 403) then
    raise exception 'embed_disabled';
  elsif v_status in (400, 404) then
    raise exception 'video_unavailable';
  elsif v_status is distinct from 200 then
    raise exception 'youtube_error';
  end if;

  v_item := v_body::jsonb;
  return jsonb_build_object(
    'title', left(coalesce(v_item ->> 'title', 'Untitled video'), 200),
    'artist', private.clean_artist(v_item ->> 'author_name'),
    'duration', null);
end;
$$;

-- -----------------------------------------------------------------------------
-- Resolving a typed code: private invite code first, then a public room code.
-- Misses are counted per user and per IP; once used up, nothing is tested.
-- -----------------------------------------------------------------------------
create or replace function private.resolve_code(p_uid uuid, p_input text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_limit     constant integer := 10;
  v_window    constant integer := 600;
  v_user_key  text := 'code-miss:user:' || p_uid::text;
  v_ip_key    text := 'code-miss:ip:' || private.client_ip();
  v_code      text := private.normalize_code(p_input);
  v_room_id   uuid;
  v_left      integer;
begin
  if public.rate_limit_peek(v_user_key, v_window) >= v_limit
     or public.rate_limit_peek(v_ip_key, v_window) >= v_limit * 3 then
    return jsonb_build_object('error', jsonb_build_object('code', 'rate_limited', 'attemptsLeft', 0));
  end if;

  if v_code is not null then
    select room_id into v_room_id from public.room_invites where code_hash = private.hash_invite_code(v_code);
    if v_room_id is not null then
      return jsonb_build_object('room_id', v_room_id, 'invite_code', left(v_code, 4) || '-' || right(v_code, 4));
    end if;

    select id into v_room_id from public.rooms
    where slug = lower(left(v_code, 4) || '-' || right(v_code, 4)) and visibility = 'public';
    if v_room_id is not null then
      return jsonb_build_object('room_id', v_room_id, 'invite_code', null);
    end if;
  end if;

  v_left := least(
    v_limit - public.consume_rate_limit_count(v_user_key, v_window),
    v_limit * 3 - public.consume_rate_limit_count(v_ip_key, v_window));
  return jsonb_build_object('error', jsonb_build_object('code', 'invalid_invite', 'attemptsLeft', greatest(v_left, 0)));
end;
$$;

-- =============================================================================
-- Public RPCs
-- =============================================================================

create or replace function public.create_room(
  p_name text,
  p_visibility public.room_visibility,
  p_nickname text,
  p_description text default null,
  p_max_participants integer default 50,
  p_genre text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid         uuid := private.require_user();
  v_name        text := private.clean_text(p_name);
  v_description text := nullif(private.clean_text(p_description), '');
  v_nickname    text := private.clean_nickname(p_nickname);
  v_code        text;
  v_result      jsonb;
begin
  perform private.rate_limit('create-room:user:' || v_uid::text, 5, 600);
  perform private.rate_limit('create-room:ip:' || private.client_ip(), 30, 3600);

  if char_length(v_name) not between 1 and 40 then
    raise exception 'invalid_room_name';
  end if;
  if char_length(coalesce(v_description, '')) > 160 then
    raise exception 'invalid_description';
  end if;
  if coalesce(p_max_participants, 50) not between 2 and 500 then
    raise exception 'invalid_capacity';
  end if;
  if p_genre is not null and p_genre not in ('lofi', 'indie', 'jazz', 'hiphop', 'electronic', 'pop', 'rock', 'rnb',
                                             'ambient', 'classical', 'afrobeats', 'latin', 'kpop', 'metal', 'other') then
    raise exception 'invalid_genre';
  end if;

  for attempt in 1 .. 5 loop
    v_code := case when p_visibility = 'private' then private.new_invite_code() end;
    begin
      v_result := public.app_create_room(
        v_uid, private.new_room_slug(v_name), v_name, v_description, p_visibility, v_nickname,
        coalesce(p_max_participants, 50),
        case when v_code is null then null else private.hash_invite_code(private.normalize_code(v_code)) end,
        p_genre);
      return v_result || jsonb_build_object('inviteCode', v_code);
    exception when unique_violation then
      -- A random room code collided (rare). Try another.
      if attempt = 5 then
        raise;
      end if;
    end;
  end loop;
  return null;
end;
$$;

create or replace function public.join_room(
  p_nickname text,
  p_slug text default null,
  p_code text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_user();
  v_nickname text := private.clean_nickname(p_nickname);
  v_room     public.rooms;
  v_room_id  uuid;
  v_invite   text;
  v_resolved jsonb;
begin
  perform private.rate_limit('join:user:' || v_uid::text, 30, 60);
  perform private.rate_limit('join:ip:' || private.client_ip(), 120, 60);

  if nullif(btrim(coalesce(p_code, '')), '') is not null then
    v_resolved := private.resolve_code(v_uid, p_code);
    if v_resolved ? 'error' then
      return v_resolved; -- committed, so the miss counts
    end if;
    v_room_id := (v_resolved ->> 'room_id')::uuid;
    v_invite := v_resolved ->> 'invite_code';
  elsif lower(coalesce(p_slug, '')) ~ '^[a-z0-9]{4}-[a-z0-9]{4}$' then
    select * into v_room from public.rooms where slug = lower(p_slug);
    -- Private rooms only re-admit existing members by slug; otherwise they
    -- look exactly like rooms that don't exist.
    if v_room.visibility = 'public'
       or exists (select 1 from public.participants where room_id = v_room.id and user_id = v_uid) then
      v_room_id := v_room.id;
    end if;
  end if;

  if v_room_id is null then
    raise exception 'room_not_found';
  end if;

  return public.app_join_room(v_uid, v_room_id, v_nickname) || jsonb_build_object('inviteCode', v_invite);
end;
$$;

create or replace function public.preview_invite(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_user();
  v_resolved jsonb := private.resolve_code(v_uid, p_code);
begin
  if v_resolved ? 'error' then
    return v_resolved;
  end if;
  return jsonb_build_object(
    'room', public.app_room_preview((v_resolved ->> 'room_id')::uuid),
    'inviteCode', v_resolved ->> 'invite_code');
end;
$$;

create or replace function public.update_playback(
  p_room_id uuid,
  p_action text,
  p_position double precision default null,
  p_item_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  perform private.rate_limit('playback:user:' || v_uid::text, 90, 60);
  if p_position is not null and (p_position < 0 or p_position > 86400 or p_position = 'NaN'::double precision) then
    raise exception 'invalid_position';
  end if;
  return public.app_update_playback(v_uid, p_room_id, p_action, p_position, p_item_id);
end;
$$;

create or replace function public.queue_add(p_room_id uuid, p_url text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_user();
  v_video_id text := private.youtube_video_id(left(p_url, 500));
  v_meta     jsonb;
begin
  perform private.rate_limit('queue-add:user:' || v_uid::text, 15, 60);
  if v_video_id is null then
    raise exception 'invalid_url';
  end if;
  -- Membership is checked again (with permissions) inside app_queue_add; fail
  -- fast here so outsiders can't use the room to make YouTube requests.
  perform public.app_get_member(p_room_id, v_uid);
  v_meta := private.youtube_metadata(v_video_id);
  return public.app_queue_add(
    v_uid, p_room_id, v_video_id,
    v_meta ->> 'title', v_meta ->> 'artist',
    'https://i.ytimg.com/vi/' || v_video_id || '/hqdefault.jpg',
    (v_meta ->> 'duration')::integer);
end;
$$;

create or replace function public.queue_remove(p_room_id uuid, p_item_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  perform private.rate_limit('queue-edit:user:' || v_uid::text, 60, 60);
  return public.app_queue_remove(v_uid, p_room_id, p_item_id);
end;
$$;

create or replace function public.queue_reorder(p_room_id uuid, p_item_ids uuid[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  perform private.rate_limit('queue-edit:user:' || v_uid::text, 60, 60);
  if coalesce(array_length(p_item_ids, 1), 0) > 300 then
    raise exception 'invalid_input';
  end if;
  return public.app_queue_reorder(v_uid, p_room_id, coalesce(p_item_ids, '{}'));
end;
$$;

create or replace function public.participant_action(
  p_room_id uuid,
  p_action text,
  p_participant_id uuid default null,
  p_nickname text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  perform private.rate_limit('participants:user:' || v_uid::text, 30, 60);
  if p_action not in ('leave', 'rename', 'kick', 'transfer_host', 'mute', 'unmute', 'clear_tracks') then
    raise exception 'invalid_action';
  end if;
  if p_action not in ('leave', 'rename') and p_participant_id is null then
    raise exception 'participant_not_found';
  end if;
  return public.app_participant_action(
    v_uid, p_room_id, p_action,
    case when p_action in ('leave', 'rename') then null else p_participant_id end,
    case when p_action = 'rename' then private.clean_nickname(p_nickname) end);
end;
$$;

create or replace function public.update_room(p_room_id uuid, p_settings jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := private.require_user();
  v_patch   jsonb := '{}'::jsonb;
  v_current public.room_visibility;
  v_code    text;
  v_flag    record;
begin
  perform private.rate_limit('manage-room:user:' || v_uid::text, 30, 60);
  p_settings := coalesce(p_settings, '{}'::jsonb);

  if p_settings ? 'name' then
    if char_length(private.clean_text(p_settings ->> 'name')) not between 1 and 40 then
      raise exception 'invalid_room_name';
    end if;
    v_patch := v_patch || jsonb_build_object('name', private.clean_text(p_settings ->> 'name'));
  end if;
  if p_settings ? 'description' then
    if char_length(private.clean_text(p_settings ->> 'description')) > 160 then
      raise exception 'invalid_description';
    end if;
    v_patch := v_patch || jsonb_build_object('description', nullif(private.clean_text(p_settings ->> 'description'), ''));
  end if;
  if p_settings ? 'genre' then
    if nullif(p_settings ->> 'genre', '') is not null and p_settings ->> 'genre' not in (
      'lofi', 'indie', 'jazz', 'hiphop', 'electronic', 'pop', 'rock', 'rnb',
      'ambient', 'classical', 'afrobeats', 'latin', 'kpop', 'metal', 'other') then
      raise exception 'invalid_genre';
    end if;
    v_patch := v_patch || jsonb_build_object('genre', nullif(p_settings ->> 'genre', ''));
  end if;
  if p_settings ? 'maxParticipants' then
    if (p_settings ->> 'maxParticipants')::integer not between 2 and 500 then
      raise exception 'invalid_capacity';
    end if;
    v_patch := v_patch || jsonb_build_object('max_participants', (p_settings ->> 'maxParticipants')::integer);
  end if;
  if p_settings ? 'slowModeSeconds' then
    if (p_settings ->> 'slowModeSeconds')::integer not between 0 and 60 then
      raise exception 'invalid_input';
    end if;
    v_patch := v_patch || jsonb_build_object('slow_mode_seconds', (p_settings ->> 'slowModeSeconds')::integer);
  end if;
  for v_flag in
    select * from (values ('allowGuestQueue', 'allow_guest_queue'), ('allowGuestReorder', 'allow_guest_reorder'),
                          ('allowGuestSkip', 'allow_guest_skip'), ('chatEnabled', 'chat_enabled')) as f (k, col)
  loop
    if p_settings ? v_flag.k then
      v_patch := v_patch || jsonb_build_object(v_flag.col, (p_settings ->> v_flag.k)::boolean);
    end if;
  end loop;

  if p_settings ? 'visibility' then
    v_patch := v_patch || jsonb_build_object('visibility', (p_settings ->> 'visibility')::public.room_visibility);
    -- Going private needs a brand-new invite code.
    select visibility into v_current from public.rooms where id = p_room_id;
    if p_settings ->> 'visibility' = 'private' and v_current = 'public' then
      v_code := private.new_invite_code();
    end if;
  end if;

  return public.app_update_room(
    v_uid, p_room_id, v_patch,
    case when v_code is null then null else private.hash_invite_code(private.normalize_code(v_code)) end)
    || jsonb_build_object('inviteCode', v_code);
end;
$$;

create or replace function public.rotate_invite(p_room_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_user();
  v_code text := private.new_invite_code();
begin
  perform private.rate_limit('manage-room:user:' || v_uid::text, 30, 60);
  perform public.app_rotate_invite(v_uid, p_room_id, private.hash_invite_code(private.normalize_code(v_code)));
  return jsonb_build_object('inviteCode', v_code);
end;
$$;

create or replace function public.close_room(p_room_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  return public.app_close_room(v_uid, p_room_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges: helpers are private; RPCs are for signed-in (anonymous) users.
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;

revoke execute on function
  public.create_room(text, public.room_visibility, text, text, integer, text),
  public.join_room(text, text, text),
  public.preview_invite(text),
  public.update_playback(uuid, text, double precision, uuid),
  public.queue_add(uuid, text),
  public.queue_remove(uuid, uuid),
  public.queue_reorder(uuid, uuid[]),
  public.participant_action(uuid, text, uuid, text),
  public.update_room(uuid, jsonb),
  public.rotate_invite(uuid),
  public.close_room(uuid)
from public, anon;

grant execute on function
  public.create_room(text, public.room_visibility, text, text, integer, text),
  public.join_room(text, text, text),
  public.preview_invite(text),
  public.update_playback(uuid, text, double precision, uuid),
  public.queue_add(uuid, text),
  public.queue_remove(uuid, uuid),
  public.queue_reorder(uuid, uuid[]),
  public.participant_action(uuid, text, uuid, text),
  public.update_room(uuid, jsonb),
  public.rotate_invite(uuid),
  public.close_room(uuid)
to authenticated;

-- >>> 20261201000700_ephemeral_rooms.sql
-- =============================================================================
-- Listen Together — rooms leave nothing behind
-- =============================================================================
-- * The last person to leave a room deletes it right away (everything cascades:
--   participants, queue, chat, invite code, bans, events).
-- * Empty rooms are cleaned up after 5 minutes instead of 15.
-- * The cleanup job also removes what room deletion can't reach directly:
--   Supabase's stored copies of the room's realtime broadcasts, room-scoped
--   rate-limit counters, and anonymous users who have no rooms and have been
--   inactive for a day.
-- Safe to run more than once.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Leaving: last one out closes the room.
-- -----------------------------------------------------------------------------
create or replace function public.participant_action(
  p_room_id uuid,
  p_action text,
  p_participant_id uuid default null,
  p_nickname text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_user();
  v_result jsonb;
begin
  perform private.rate_limit('participants:user:' || v_uid::text, 30, 60);
  if p_action not in ('leave', 'rename', 'kick', 'transfer_host', 'mute', 'unmute', 'clear_tracks') then
    raise exception 'invalid_action';
  end if;
  if p_action not in ('leave', 'rename') and p_participant_id is null then
    raise exception 'participant_not_found';
  end if;

  v_result := public.app_participant_action(
    v_uid, p_room_id, p_action,
    case when p_action in ('leave', 'rename') then null else p_participant_id end,
    case when p_action = 'rename' then private.clean_nickname(p_nickname) end);

  -- Nobody left in the room: delete it now rather than after the grace period.
  if p_action = 'leave' and not exists (select 1 from public.participants where room_id = p_room_id) then
    perform public.room_broadcast(p_room_id, 'room_closed', jsonb_build_object('reason', 'empty'));
    delete from public.rooms where id = p_room_id;
    v_result := v_result || jsonb_build_object('room_closed', true);
  end if;

  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Room-scoped rate-limit counters go with the room.
-- -----------------------------------------------------------------------------
create or replace function private.forget_room_counters()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rate_limits where key like 'chat:slow:' || old.id::text || ':%';
  return null;
end;
$$;

drop trigger if exists rooms_forget_counters on public.rooms;
create trigger rooms_forget_counters
  after delete on public.rooms
  for each row execute function private.forget_room_counters();

-- -----------------------------------------------------------------------------
-- Cleanup job (pg_cron runs `select public.cleanup_rooms();` every 5 minutes).
-- The signature changes, so the old version is dropped first.
-- -----------------------------------------------------------------------------
drop function if exists public.cleanup_rooms(interval, interval);

create or replace function public.cleanup_rooms(
  p_empty_grace interval default interval '5 minutes',
  p_stale_participant interval default interval '10 minutes',
  p_anonymous_user_retention interval default interval '1 day'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r                    record;
  v_failovers          integer := 0;
  v_rooms_closed       integer := 0;
  v_participants_gone  integer := 0;
  v_broadcasts_gone    integer := 0;
  v_users_gone         integer := 0;
begin
  -- 1. Hand the controls to someone still connected when a host vanished.
  for r in
    select p.room_id from public.participants p
    where p.role = 'host' and p.last_seen_at < now() - interval '90 seconds'
  loop
    perform public.ensure_room_host(r.room_id);
    v_failovers := v_failovers + 1;
  end loop;

  -- 2. Forget participants who have been disconnected for a while.
  with gone as (
    delete from public.participants
    where last_seen_at < now() - p_stale_participant
    returning 1
  )
  select count(*) into v_participants_gone from gone;

  -- 3. Close rooms that are empty past the grace period, or have expired.
  for r in
    select rm.id from public.rooms rm
    where rm.expires_at < now()
       or (rm.last_activity_at < now() - p_empty_grace
           and not exists (
             select 1 from public.participants p
             where p.room_id = rm.id and p.last_seen_at > now() - interval '60 seconds'))
  loop
    perform public.room_broadcast(r.id, 'room_closed', jsonb_build_object('reason', 'inactive'));
    delete from public.rooms where id = r.id;
    v_rooms_closed := v_rooms_closed + 1;
  end loop;

  -- 4. Supabase keeps a copy of every broadcast in realtime.messages. Drop the
  --    ones for rooms that no longer exist (after 2 minutes, so the final
  --    "room closed" broadcast has been delivered).
  begin
    with gone as (
      delete from realtime.messages m
      where m.topic like 'room:%'
        and m.inserted_at < now() - interval '2 minutes'
        and not exists (select 1 from public.rooms rm where 'room:' || rm.id::text = m.topic)
      returning 1
    )
    select count(*) into v_broadcasts_gone from gone;
  exception when others then
    raise notice 'Could not clean realtime.messages: %', sqlerrm;
  end;

  -- 5. Anonymous users who are in no room and haven't signed in for a while.
  --    Their browser simply gets a fresh anonymous session next time.
  begin
    with gone as (
      delete from auth.users u
      where u.is_anonymous
        and coalesce(u.last_sign_in_at, u.created_at) < now() - p_anonymous_user_retention
        and not exists (select 1 from public.participants p where p.user_id = u.id)
      returning 1
    )
    select count(*) into v_users_gone from gone;
  exception when others then
    raise notice 'Could not clean anonymous users: %', sqlerrm;
  end;

  -- 6. Housekeeping.
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.room_events where created_at < now() - interval '14 days';

  return jsonb_build_object(
    'host_failovers', v_failovers,
    'participants_removed', v_participants_gone,
    'rooms_closed', v_rooms_closed,
    'broadcasts_removed', v_broadcasts_gone,
    'anonymous_users_removed', v_users_gone
  );
end;
$$;

revoke execute on function public.cleanup_rooms(interval, interval, interval) from public, anon, authenticated;
grant execute on function public.cleanup_rooms(interval, interval, interval) to service_role;
revoke execute on all functions in schema private from public, anon, authenticated;

-- >>> 20261202000100_youtube_search.sql
-- =============================================================================
-- Listen Together — search YouTube from the queue, and play a result right away
-- =============================================================================
-- * public.search_youtube(room, query): songs to queue, without leaving the room.
-- * public.queue_play_now(room, url): adds a track and starts it, keeping the
--   rest of the queue up next.
-- * Everyone in a room is told when its invite code changes, so their browsers
--   forget the old one.
--
-- Search needs a YouTube Data API key (free). Store it once, from this editor:
--
--   select vault.create_secret('<your-youtube-api-key>', 'youtube_api_key');
--
-- YouTube allows 100 searches a day per project. Results are kept for a week so
-- that repeated searches don't count, and one person can't use them all up.
-- Safe to run more than once.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Recent searches. YouTube wants stored results refreshed or deleted within 30
-- days; these are only used for 7 and then removed.
-- -----------------------------------------------------------------------------
create table if not exists private.youtube_searches (
  query      text primary key,
  results    jsonb not null,
  fetched_at timestamptz not null default now()
);
revoke all on private.youtube_searches from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('listen-together-search-cache', '17 * * * *',
      $job$delete from private.youtube_searches where fetched_at < now() - interval '7 days'$job$);
  end if;
exception when others then
  raise notice 'Could not schedule the search cache cleanup (%). Old results are still removed on new searches.', sqlerrm;
end $$;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Percent-encodes a value for use in a URL query string.
create or replace function private.url_encode(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_agg(
    case when chr(b.code) ~ '^[A-Za-z0-9._~-]$' and b.code < 128 then chr(b.code)
         else '%' || upper(lpad(to_hex(b.code), 2, '0')) end, '' order by b.i), '')
  from (
    select i, get_byte(raw.bytes, i) as code
    from (select convert_to(coalesce(p_value, ''), 'UTF8') as bytes) raw,
         generate_series(0, octet_length(raw.bytes) - 1) as i
  ) b
  where b.code > 0;
$$;

-- What went wrong, from a YouTube Data API answer that isn't 200.
create or replace function private.youtube_api_error(p_status integer, p_body text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_status = 429 or p_body ~* '(quota|dailyLimit|rateLimit|userRateLimit)Exceeded|RESOURCE_EXHAUSTED' then 'search_quota'
    when p_status in (400, 401, 403) then 'search_key_rejected'
    else 'youtube_error'
  end;
$$;

-- Asks YouTube. Returns {"results": [...]} or {"error": "<code>"}.
create or replace function private.youtube_search(p_query text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_api     constant text := 'https://www.googleapis.com/youtube/v3/';
  v_key     text := private.url_encode(regexp_replace(private.get_secret('youtube_api_key'), '\s', '', 'g')); -- pasted keys often end in a line break
  v_status  integer;
  v_body    text;
  v_ids     text[];
  v_results jsonb;
begin
  -- Two requests have to fit in the API's 8 second limit.
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '3000');
  exception when others then
    null;
  end;

  begin
    select status, content into v_status, v_body
    from extensions.http_get(v_api || 'search?part=snippet&type=video&videoEmbeddable=true&videoSyndicated=true'
                             || '&maxResults=20&fields=items(id/videoId)&q=' || private.url_encode(p_query) || '&key=' || v_key);
    if v_status is distinct from 200 then
      raise warning 'YouTube search failed with status %: %', v_status,
        left(coalesce(substring(v_body from '"message":\s*"([^"]*)"'), ''), 300);
      return jsonb_build_object('error', private.youtube_api_error(v_status, v_body));
    end if;

    select array_agg(x.item -> 'id' ->> 'videoId' order by x.ord) into v_ids
    from jsonb_array_elements(coalesce(v_body::jsonb -> 'items', '[]'::jsonb)) with ordinality as x (item, ord)
    where x.item -> 'id' ->> 'videoId' ~ '^[A-Za-z0-9_-]{11}$';
    if v_ids is null then
      return jsonb_build_object('results', '[]'::jsonb);
    end if;

    -- Lengths, and whether each video really plays outside YouTube.
    select status, content into v_status, v_body
    from extensions.http_get(v_api || 'videos?part=snippet,contentDetails,status&maxResults=20&id='
                             || array_to_string(v_ids, ',') || '&key=' || v_key);
    if v_status is distinct from 200 then
      return jsonb_build_object('error', private.youtube_api_error(v_status, v_body));
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
      'videoId', v.item ->> 'id',
      'title', left(coalesce(nullif(btrim(v.item -> 'snippet' ->> 'title'), ''), 'Untitled video'), 200),
      'artist', private.clean_artist(v.item -> 'snippet' ->> 'channelTitle'),
      'durationSeconds', private.iso_duration_seconds(v.item -> 'contentDetails' ->> 'duration')
    ) order by array_position(v_ids, v.item ->> 'id')), '[]'::jsonb) into v_results
    from jsonb_array_elements(coalesce(v_body::jsonb -> 'items', '[]'::jsonb)) as v (item)
    where v.item ->> 'id' = any (v_ids)
      and coalesce((v.item -> 'status' ->> 'embeddable')::boolean, true)
      and coalesce(v.item -> 'status' ->> 'privacyStatus', 'public') <> 'private'
      and coalesce(v.item -> 'snippet' ->> 'liveBroadcastContent', 'none') = 'none'
      and coalesce(v.item -> 'contentDetails' -> 'contentRating' ->> 'ytRating', '') <> 'ytAgeRestricted';
    return jsonb_build_object('results', v_results);
  exception when others then
    -- Timed out, no outbound HTTP, or an answer that isn't JSON.
    return jsonb_build_object('error', 'youtube_error');
  end;
end;
$$;

-- -----------------------------------------------------------------------------
-- Search. Problems come back as {"error": {"code": ...}} instead of being
-- raised, so that the daily counters below are kept.
-- -----------------------------------------------------------------------------
create or replace function public.search_youtube(p_room_id uuid, p_query text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := private.require_user();
  v_query   text := lower(private.clean_text(left(p_query, 300)));
  v_me      public.participants;
  v_found   jsonb;
  v_results jsonb;
begin
  perform private.rate_limit('yt-search:user:' || v_uid::text, 20, 60);
  if char_length(v_query) not between 2 and 100 then
    raise exception 'invalid_search';
  end if;

  -- Only for people who can add what they find.
  v_me := public.app_get_member(p_room_id, v_uid);
  if v_me.role <> 'host' and not exists (
    select 1 from public.rooms where id = p_room_id and allow_guest_queue
  ) then
    raise exception 'not_allowed';
  end if;

  select results into v_results from private.youtube_searches
  where query = v_query and fetched_at > now() - interval '7 days';
  if found then
    return jsonb_build_object('results', v_results);
  end if;

  if coalesce(private.get_secret('youtube_api_key'), '') !~ '\S' then
    return jsonb_build_object('error', jsonb_build_object('code', 'search_not_set_up'));
  end if;

  -- The daily allowance is shared by every room, so nobody gets all of it.
  if not public.consume_rate_limit('yt-search-day:user:' || v_uid::text, 25, 86400)
     or not public.consume_rate_limit('yt-search-day:ip:' || private.client_ip(), 60, 86400) then
    return jsonb_build_object('error', jsonb_build_object('code', 'search_limit'));
  end if;

  v_found := private.youtube_search(v_query);
  if v_found ? 'error' then
    return jsonb_build_object('error', jsonb_build_object('code', v_found ->> 'error'));
  end if;

  delete from private.youtube_searches where fetched_at < now() - interval '7 days';
  insert into private.youtube_searches (query, results) values (v_query, v_found -> 'results')
  on conflict (query) do update set results = excluded.results, fetched_at = now();

  return jsonb_build_object('results', v_found -> 'results');
end;
$$;

-- -----------------------------------------------------------------------------
-- Play now: the track goes right after the current one and starts. What was up
-- next stays up next.
-- -----------------------------------------------------------------------------
create or replace function public.queue_play_now(p_room_id uuid, p_url text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_user();
  v_video_id text := private.youtube_video_id(left(p_url, 500));
  v_meta     jsonb;
  v_me       public.participants;
  v_room     public.rooms;
  v_after    integer;
  v_item     public.queue_items;
begin
  perform private.rate_limit('queue-add:user:' || v_uid::text, 15, 60);
  if v_video_id is null then
    raise exception 'invalid_url';
  end if;
  perform public.app_get_member(p_room_id, v_uid); -- outsiders can't make YouTube requests
  v_meta := private.youtube_metadata(v_video_id);

  -- Checked after the lookup, with the room locked: this interrupts everyone,
  -- so it needs the right to skip as well as to add (app_queue_add checks that).
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'room_not_found';
  end if;
  v_me := public.app_get_member(p_room_id, v_uid);
  if v_me.role <> 'host' and not v_room.allow_guest_skip then
    raise exception 'not_allowed';
  end if;
  select position into v_after from public.queue_items where id = v_room.current_item_id;

  -- Queued it yourself a moment ago? Then it moves up instead of playing twice.
  delete from public.queue_items
  where room_id = p_room_id and added_by = v_me.id and video_id = v_video_id and position > v_after;

  select * into v_item from jsonb_populate_record(null::public.queue_items, public.app_queue_add(
    v_uid, p_room_id, v_video_id,
    v_meta ->> 'title', v_meta ->> 'artist',
    'https://i.ytimg.com/vi/' || v_video_id || '/hqdefault.jpg',
    (v_meta ->> 'duration')::integer) -> 'item');

  if v_after is not null and v_item.position > v_after + 1 then
    update public.queue_items
    set position = case when id = v_item.id then v_after + 1 else position + 1 end
    where room_id = p_room_id and position > v_after;
    select * into v_item from public.queue_items where id = v_item.id;
  end if;

  select * into v_room from public.rooms where id = p_room_id;
  if v_room.current_item_id is distinct from v_item.id then
    v_room := public.app_set_playback(p_room_id, v_item, 'playing', 0);
  end if;

  return jsonb_build_object('item', to_jsonb(v_item), 'room', to_jsonb(v_room));
end;
$$;

-- -----------------------------------------------------------------------------
-- A new invite code makes the old one useless: tell everyone in the room. The
-- code itself is never sent.
-- -----------------------------------------------------------------------------
create or replace function private.broadcast_invite_reset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.room_broadcast(new.room_id, 'invite_reset', jsonb_build_object('room_id', new.room_id));
  return null;
end;
$$;

drop trigger if exists room_invites_broadcast_reset on public.room_invites;
create trigger room_invites_broadcast_reset
  after insert or update of code_hash on public.room_invites
  for each row execute function private.broadcast_invite_reset();

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.search_youtube(uuid, text), public.queue_play_now(uuid, text) from public, anon;
grant execute on function public.search_youtube(uuid, text), public.queue_play_now(uuid, text) to authenticated;
