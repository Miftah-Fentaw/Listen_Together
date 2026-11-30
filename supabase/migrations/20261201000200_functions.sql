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
