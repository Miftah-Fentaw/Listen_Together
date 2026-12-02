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
