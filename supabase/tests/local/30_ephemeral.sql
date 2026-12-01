-- Rooms leave nothing behind (migration 700).
\set ON_ERROR_STOP 1
\set a 'aaaaaaaa-0000-0000-0000-000000000001'
\set b 'aaaaaaaa-0000-0000-0000-000000000002'
\set old_anon 'aaaaaaaa-0000-0000-0000-000000000003'
\set old_member 'aaaaaaaa-0000-0000-0000-000000000004'
insert into auth.users(id) values (:'a'), (:'b');
insert into auth.users(id, created_at, last_sign_in_at) values
  (:'old_anon', now() - interval '3 days', now() - interval '3 days'),
  (:'old_member', now() - interval '3 days', now() - interval '3 days');
create or replace function pg_temp.expect_error(p_sql text, p_contains text) returns void language plpgsql as $f$
begin
  execute p_sql;
  raise exception 'EXPECTED ERROR "%" but statement succeeded: %', p_contains, p_sql;
exception when others then
  if sqlerrm like 'EXPECTED ERROR%' then raise; end if;
  if position(p_contains in sqlerrm) = 0 then raise exception 'expected error containing "%", got "%"', p_contains, sqlerrm; end if;
  raise notice 'ok (expected error): %', sqlerrm;
end $f$;
grant execute on function pg_temp.expect_error(text, text) to public;
select set_config('request.headers', '{"x-forwarded-for": "198.51.100.9"}', false) is not null as t;

-- ===== last one out deletes the room
set role authenticated; set request.jwt.claim.sub = :'a';
select r -> 'room' ->> 'id' as solo_id from (select public.create_room('Solo Room', 'public', 'Alice') as r) x \gset
select (public.participant_action(:'solo_id', 'leave') ->> 'room_closed')::boolean as solo_leave_closes_room;
reset role;
select not exists (select 1 from public.rooms where id = :'solo_id')
   and not exists (select 1 from public.messages where room_id = :'solo_id')
   and not exists (select 1 from public.participants where room_id = :'solo_id') as solo_room_fully_gone;

-- ===== someone else still inside: the room stays, host passes on
set role authenticated; set request.jwt.claim.sub = :'a';
select r -> 'room' ->> 'id' as duo_id, r -> 'room' ->> 'slug' as duo_slug from (select public.create_room('Duo Room', 'private', 'Alice') as r) x \gset
reset role;
select code_hash as duo_hash from public.room_invites where room_id = :'duo_id' \gset
set role authenticated; set request.jwt.claim.sub = :'b';
select pg_temp.expect_error(format($$select public.join_room('Bob', %L)$$, :'duo_slug'), 'room_not_found');
reset role;
-- Bob can't join a private room by slug, so add him the way an invite would.
set role service_role;
select (public.app_join_room(:'b', :'duo_id', 'Bob') -> 'participant' ->> 'role') = 'listener' as bob_in_duo;
reset role;
set role authenticated; set request.jwt.claim.sub = :'a';
select (public.update_room(:'duo_id', '{"slowModeSeconds": 30}') -> 'room' ->> 'slow_mode_seconds') = '30' as slow_mode_on;
set request.jwt.claim.sub = :'b';
insert into public.messages(room_id, participant_id, content) select :'duo_id', id, 'hello' from public.participants where user_id = :'b' and room_id = :'duo_id';
set request.jwt.claim.sub = :'a';
select (public.queue_add(:'duo_id', 'dQw4w9WgXcQ') -> 'item' ->> 'title') = 'Stub Title' as track_added;
select coalesce((public.participant_action(:'duo_id', 'leave') ->> 'room_closed')::boolean, false) = false as host_leave_keeps_room;
reset role;
select exists (select 1 from public.participants where room_id = :'duo_id' and user_id = :'b' and role = 'host') as bob_now_host;
select exists (select 1 from public.rate_limits where key like 'chat:slow:' || :'duo_id' || ':%') as slow_counter_exists;
set role authenticated; set request.jwt.claim.sub = :'b';
select (public.participant_action(:'duo_id', 'leave') ->> 'room_closed')::boolean as last_leave_closes_room;
reset role;
select not exists (select 1 from public.rooms where id = :'duo_id')
   and not exists (select 1 from public.participants where room_id = :'duo_id')
   and not exists (select 1 from public.queue_items where room_id = :'duo_id')
   and not exists (select 1 from public.messages where room_id = :'duo_id')
   and not exists (select 1 from public.room_events where room_id = :'duo_id')
   and not exists (select 1 from public.room_invites where room_id = :'duo_id' or code_hash = :'duo_hash')
   and not exists (select 1 from public.rate_limits where key like 'chat:slow:' || :'duo_id' || ':%')
  as every_row_of_room_gone;

-- ===== close_room removes everything too
set role authenticated; set request.jwt.claim.sub = :'a';
select r -> 'room' ->> 'id' as end_id from (select public.create_room('End Room', 'public', 'Alice') as r) x \gset
select (public.queue_add(:'end_id', 'dQw4w9WgXcQ') -> 'item') is not null as t;
select (public.close_room(:'end_id') ->> 'ok')::boolean as closed;
reset role;
select not exists (select 1 from public.rooms where id = :'end_id')
   and not exists (select 1 from public.queue_items where room_id = :'end_id')
   and not exists (select 1 from public.messages where room_id = :'end_id')
   and not exists (select 1 from public.room_events where room_id = :'end_id') as close_removes_everything;

-- ===== cleanup: realtime copies of deleted rooms, stale anonymous users
set role authenticated; set request.jwt.claim.sub = :'a';
select r -> 'room' ->> 'id' as keep_id from (select public.create_room('Kept Room', 'public', 'Alice') as r) x \gset
reset role;
set role service_role;
select (public.app_join_room(:'old_member', :'keep_id', 'Oldie') -> 'participant') is not null as t;
reset role;
select count(*) > 0 as deleted_rooms_have_realtime_copies from realtime.messages
  where topic in ('room:' || :'solo_id', 'room:' || :'duo_id', 'room:' || :'end_id');
update realtime.messages set inserted_at = now() - interval '5 minutes';
set role service_role;
select r ->> 'broadcasts_removed' as removed, r ->> 'anonymous_users_removed' as users_removed from (select public.cleanup_rooms() as r) x \gset
reset role;
select :'removed'::int > 0 as broadcasts_cleaned;
select not exists (select 1 from realtime.messages
  where topic in ('room:' || :'solo_id', 'room:' || :'duo_id', 'room:' || :'end_id')) as no_copies_of_deleted_rooms;
select not exists (select 1 from auth.users where id = :'old_anon') as stale_anonymous_user_removed;
select exists (select 1 from auth.users where id = :'a') as recent_user_kept;
select exists (select 1 from auth.users where id = :'old_member') as stale_user_in_a_room_kept;
select exists (select 1 from public.rooms where id = :'keep_id') as live_room_kept;
