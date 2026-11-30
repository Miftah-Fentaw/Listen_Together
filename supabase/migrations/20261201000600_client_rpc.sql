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
