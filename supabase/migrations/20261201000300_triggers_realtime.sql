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
