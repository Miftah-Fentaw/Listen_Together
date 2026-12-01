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
