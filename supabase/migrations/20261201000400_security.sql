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
