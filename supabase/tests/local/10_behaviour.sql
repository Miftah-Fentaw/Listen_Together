-- Behaviour tests for permissions, RLS, playback state machine, host failover,
-- moderation and cleanup. Run with: npm run test:db  (needs a local Postgres 15+)

\set ON_ERROR_STOP 1
\set u1 '11111111-1111-1111-1111-111111111111'
\set u2 '22222222-2222-2222-2222-222222222222'
\set u3 '33333333-3333-3333-3333-333333333333'
insert into auth.users(id) values (:'u1'),(:'u2'),(:'u3');

-- helper: expect an error containing text
create or replace function pg_temp.expect_error(p_sql text, p_contains text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'EXPECTED ERROR "%" but statement succeeded: %', p_contains, p_sql;
exception when others then
  if sqlerrm like 'EXPECTED ERROR%' then raise; end if;
  if position(p_contains in sqlerrm) = 0 then raise exception 'expected error containing "%", got "%"', p_contains, sqlerrm; end if;
  raise notice 'ok (expected error): %', sqlerrm;
end $$;
grant execute on function pg_temp.expect_error(text,text) to public;

-- ===== service role creates rooms
set role service_role;
select (public.app_create_room(:'u1', 'chil-7k2q', 'Chill Vibes', 'lofi', 'public', 'Alice', 3, null) -> 'room' ->> 'id') as pub \gset
select (public.app_create_room(:'u1', 'secr-ab12', 'Secret Club', null, 'private', 'Alice', 10, repeat('a',64)) -> 'room' ->> 'id') as priv \gset
select pg_temp.expect_error($$select public.app_create_room('11111111-1111-1111-1111-111111111111', 'xpri-vat3', 'X', null, 'private', 'Alice', 10, null)$$, 'invite_required');
reset role;

-- ===== anon sees only public rooms
set role anon;
select count(*) = 1 as anon_sees_one_room from public.rooms;
select count(*) = 1 as list_public_one from public.list_public_rooms(null, 'popular', true, 24);
select count(*) = 0 as anon_no_private_preview from public.get_public_room('secr-ab12');
select pg_temp.expect_error($$select * from public.participants$$, 'permission denied');
select pg_temp.expect_error($$select * from public.room_invites$$, 'permission denied');
select pg_temp.expect_error($$select public.app_join_room('22222222-2222-2222-2222-222222222222', gen_random_uuid(), 'x')$$, 'permission denied');
reset role;

-- ===== u2 (authenticated, non-member)
set role authenticated; set request.jwt.claim.sub = :'u2';
select count(*) = 1 as u2_sees_only_public from public.rooms;
select count(*) = 0 as u2_no_participants from public.participants;
select pg_temp.expect_error($$select public.app_join_room('22222222-2222-2222-2222-222222222222', (select id from public.rooms limit 1), 'x')$$, 'permission denied');
select pg_temp.expect_error($$update public.rooms set name = 'hacked'$$, 'permission denied');
select pg_temp.expect_error($$insert into public.participants(room_id, user_id, nickname, role) values ((select id from public.rooms limit 1), '22222222-2222-2222-2222-222222222222', 'x', 'host')$$, 'permission denied');
select pg_temp.expect_error($$select * from public.room_invites$$, 'permission denied');
reset role;

-- ===== joins
set role service_role;
select (public.app_join_room(:'u2', :'pub', 'Bob') ->> 'is_new')::boolean as bob_new;
select (public.app_join_room(:'u2', :'pub', 'Bobby') ->> 'is_new')::boolean = false as bob_rejoin_not_new;
select pg_temp.expect_error(format($$select public.app_join_room(%L, %L, 'bobby')$$, :'u3', :'pub'), 'nickname_taken');
select (public.app_join_room(:'u3', :'pub', 'Cara') -> 'participant' ->> 'role') = 'listener' as cara_is_listener;
reset role;
-- capacity: room max 3, add a 4th
insert into auth.users(id) values ('44444444-4444-4444-4444-444444444444');
set role service_role;
select pg_temp.expect_error($$select public.app_join_room('44444444-4444-4444-4444-444444444444', (select id from public.rooms where slug='chil-7k2q'), 'Dan')$$, 'room_full');
reset role;

-- ===== chat as u2
set role authenticated; set request.jwt.claim.sub = :'u2';
select count(*) = 3 as u2_sees_participants from public.participants;
select count(*) = 0 as u2_cannot_see_private from public.rooms where slug = 'secr-ab12';
insert into public.messages(room_id, participant_id, content)
  select :'pub', id, '  hello world  ' from public.participants where user_id = :'u2';
select content = 'hello world' and nickname = 'Bobby' and user_id = :'u2' as msg_normalised from public.messages where kind = 'user' order by created_at desc limit 1;
select pg_temp.expect_error($$insert into public.messages(room_id, participant_id, content, kind) values ((select id from public.rooms where slug='chil-7k2q'), (select id from public.participants where user_id='22222222-2222-2222-2222-222222222222'), 'x', 'system')$$, 'permission denied');
select pg_temp.expect_error($$insert into public.messages(room_id, participant_id, content) values ((select id from public.rooms where slug='chil-7k2q'), (select id from public.participants where user_id='33333333-3333-3333-3333-333333333333'), 'spoof')$$, 'not_a_member');
select pg_temp.expect_error($$insert into public.messages(room_id, participant_id, content) values ((select id from public.rooms where slug='chil-7k2q'), (select id from public.participants where user_id='22222222-2222-2222-2222-222222222222'), '   ')$$, 'empty_message');
insert into public.messages(room_id, participant_id, content) select :'pub', id, 'm' || g from public.participants, generate_series(2,6) g where user_id = :'u2';
select pg_temp.expect_error($$insert into public.messages(room_id, participant_id, content) values ((select id from public.rooms where slug='chil-7k2q'), (select id from public.participants where user_id='22222222-2222-2222-2222-222222222222'), 'seventh')$$, 'rate_limited');
reset role;
set role service_role;
select (public.app_participant_action(:'u1', :'pub', 'mute', (select id from public.participants where user_id=:'u3' and room_id=:'pub')) ->> 'ok')::boolean as mute_ok;
reset role;
set role authenticated; set request.jwt.claim.sub = :'u3';
select pg_temp.expect_error(format($$insert into public.messages(room_id, participant_id, content) values (%L, (select id from public.participants where user_id=%L), 'hi')$$, :'pub', :'u3'), 'chat_muted');
reset role;
set role service_role;
select (public.app_participant_action(:'u1', :'pub', 'unmute', (select id from public.participants where user_id=:'u3' and room_id=:'pub')) ->> 'ok')::boolean as unmute_ok;
select (public.app_update_room(:'u1', :'pub', '{"slow_mode_seconds": 30}') -> 'room' ->> 'slow_mode_seconds') = '30' as slow_mode_on;
reset role;
set role authenticated; set request.jwt.claim.sub = :'u3';
insert into public.messages(room_id, participant_id, content) select :'pub', id, 'first' from public.participants where user_id = :'u3';
select pg_temp.expect_error(format($$insert into public.messages(room_id, participant_id, content) values (%L, (select id from public.participants where user_id=%L), 'second')$$, :'pub', :'u3'), 'slow_mode');
reset role;
set role service_role;
select (public.app_update_room(:'u1', :'pub', '{"slow_mode_seconds": 0, "chat_enabled": false}') -> 'room' ->> 'chat_enabled') = 'false' as chat_off;
reset role;
set role authenticated; set request.jwt.claim.sub = :'u3';
select pg_temp.expect_error(format($$insert into public.messages(room_id, participant_id, content) values (%L, (select id from public.participants where user_id=%L), 'x')$$, :'pub', :'u3'), 'chat_disabled');
reset role;
set role service_role;
select (public.app_update_room(:'u1', :'pub', '{"chat_enabled": true}') -> 'room' ->> 'chat_enabled') = 'true' as chat_on;
reset role;
set role authenticated; set request.jwt.claim.sub = :'u2';
select (public.heartbeat(:'pub') ->> 'member')::boolean as hb_member;
select (public.heartbeat(:'priv') ->> 'member')::boolean = false as hb_not_member_private;
reset role;

-- ===== queue + playback
set role service_role;
select pg_temp.expect_error($$select public.app_update_playback('22222222-2222-2222-2222-222222222222', (select id from public.rooms where slug='chil-7k2q'), 'play')$$, 'not_allowed');
select pg_temp.expect_error($$select public.app_update_playback('11111111-1111-1111-1111-111111111111', (select id from public.rooms where slug='chil-7k2q'), 'play')$$, 'queue_empty');
select (public.app_queue_add(:'u2', :'pub', 'dQw4w9WgXcQ', 'Track A', 'Artist', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg') -> 'item' ->> 'id') as item_a \gset
select playback_status = 'playing' and current_item_id = :'item_a' and playback_version = 1 as autoplay_on_first_add from public.rooms where id = :'pub';
select (public.app_queue_add(:'u3', :'pub', 'aaaaaaaaaaa', 'Track B', null, null) -> 'item' ->> 'id') as item_b \gset
select (public.app_queue_add(:'u2', :'pub', 'bbbbbbbbbbb', 'Track C', null, null) -> 'item' ->> 'id') as item_c \gset
select current_item_id = :'item_a' as still_on_a from public.rooms where id = :'pub';
select (public.app_update_playback(:'u1', :'pub', 'pause', 42.5) -> 'room' ->> 'playback_status') = 'paused' as paused;
select playback_position = 42.5 as pos_saved from public.rooms where id = :'pub';
select (public.app_update_playback(:'u1', :'pub', 'seek', 10) -> 'room' ->> 'playback_position')::float = 10 as seek_ok;
select (public.app_update_playback(:'u1', :'pub', 'next') -> 'room' ->> 'current_item_id') = :'item_b' as next_is_b;
select (public.app_update_playback(:'u1', :'pub', 'ended', null, :'item_a') ->> 'changed')::boolean = false as stale_ended_ignored;
select (public.app_update_playback(:'u1', :'pub', 'previous') -> 'room' ->> 'current_item_id') = :'item_a' as prev_is_a;
-- reorder upcoming (B, C) -> (C, B)
select pg_temp.expect_error($$select public.app_queue_reorder('22222222-2222-2222-2222-222222222222', (select id from public.rooms where slug='chil-7k2q'), array[]::uuid[])$$, 'not_allowed');
select pg_temp.expect_error(format($$select public.app_queue_reorder(%L, %L, array[%L]::uuid[])$$, :'u1', :'pub', :'item_b'), 'queue_changed');
select (public.app_queue_reorder(:'u1', :'pub', array[:'item_c', :'item_b']::uuid[]) ->> 'ok')::boolean as reorder_ok;
select (public.app_update_playback(:'u1', :'pub', 'next') -> 'room' ->> 'current_item_id') = :'item_c' as next_after_reorder_is_c;
select (public.app_update_playback(:'u1', :'pub', 'ended', null, :'item_c') -> 'room' ->> 'current_item_id') = :'item_b' as ended_advances_to_b;
select (public.app_update_playback(:'u1', :'pub', 'ended', null, :'item_b') -> 'room' ->> 'playback_status') = 'idle' as queue_end_idle;
-- adding while idle autostarts
select (public.app_queue_add(:'u3', :'pub', 'ccccccccccc', 'Track D', null, null) -> 'room' ->> 'playback_status') = 'playing' as idle_add_autoplays;
-- removal permissions: u3 cannot remove u2's track, can remove own
select pg_temp.expect_error(format($$select public.app_queue_remove(%L, %L, %L)$$, :'u3', :'pub', :'item_c'), 'not_allowed');
select (public.app_queue_remove(:'u3', :'pub', (select id from public.queue_items where title='Track D')) -> 'room' ->> 'playback_status') = 'idle' as remove_current_last_goes_idle;
-- guest control toggle
select pg_temp.expect_error(format($$select public.app_update_room(%L, %L, '{"allow_guest_skip": true}')$$, :'u2', :'pub'), 'not_host');
select (public.app_update_room(:'u1', :'pub', '{"allow_guest_skip": true, "name": "Renamed", "genre": "lofi"}') -> 'room' ->> 'name') = 'Renamed' as settings_ok;
select pg_temp.expect_error(format($$select public.app_update_playback(%L, %L, 'pause')$$, :'u2', :'pub'), 'not_allowed');
select (public.app_update_playback(:'u1', :'pub', 'play') -> 'room' ->> 'playback_status') = 'playing' as host_play;
select (public.app_queue_add(:'u2', :'pub', 'ddddddddddd', 'Track E', null, null) -> 'room' ->> 'playback_status') = 'playing' as add_e;
select (public.app_update_playback(:'u2', :'pub', 'next') -> 'room' ->> 'playback_status') = 'playing' as guest_skip_works;
select pg_temp.expect_error(format($$select public.app_queue_reorder(%L, %L, array[]::uuid[])$$, :'u2', :'pub'), 'not_allowed');
select count(*) = 1 as genre_filter from public.list_public_rooms(null, 'popular', false, 24, 'lofi');
select (select listener_preview from public.list_public_rooms(null, 'popular', false, 24, null) limit 1) @> '[{"nickname": "Alice"}]' as listener_preview_ok;
select count(*) >= 3 as queue_add_chat_cards from public.messages where room_id = :'pub' and meta ->> 'type' = 'queue_add';
select pg_temp.expect_error(format($$select public.app_rotate_invite(%L, %L, %L)$$, :'u1', :'pub', repeat('b',64)), 'not_private');
reset role;

-- ===== realtime authorization
set role authenticated; set request.jwt.claim.sub = :'u2';
select set_config('realtime.topic', 'room:' || :'pub', false) is not null as t;
select count(*) > 0 as member_receives_broadcasts from realtime.messages where topic = 'room:' || :'pub';
insert into realtime.messages(topic, extension, payload, event) values ('room:' || :'pub', 'presence', '{}', 'presence');
select pg_temp.expect_error(format($$insert into realtime.messages(topic, extension, payload, event) values (%L, 'broadcast', '{}', 'playback')$$, 'room:' || :'pub'), 'row-level security');
select set_config('realtime.topic', 'room:' || :'priv', false) is not null as t;
select count(*) = 0 as non_member_gets_nothing from realtime.messages where topic = 'room:' || :'priv';
select pg_temp.expect_error(format($$insert into realtime.messages(topic, extension, payload, event) values (%L, 'presence', '{}', 'presence')$$, 'room:' || :'priv'), 'row-level security');
reset role;
select count(distinct event) = 5 as all_event_kinds_broadcast from realtime.messages where topic = 'room:' || :'pub';

-- ===== host failover via heartbeat
update public.participants set last_seen_at = now() - interval '5 minutes' where user_id = :'u1' and room_id = :'pub';
set role authenticated; set request.jwt.claim.sub = :'u2';
select public.heartbeat(:'pub') -> 'participant' ->> 'role' = 'host' as failover_to_bob;
reset role;
select string_agg(nickname || ':' || role, ', ' order by joined_at) = 'Alice:listener, Bobby:host, Cara:listener' as roles_after_failover from public.participants where room_id = :'pub';

-- ===== kick / transfer / leave
set role service_role;
select pg_temp.expect_error(format($$select public.app_participant_action(%L, %L, 'kick', (select id from public.participants where user_id=%L and room_id=%L))$$, :'u3', :'pub', :'u2', :'pub'), 'not_host');
select pg_temp.expect_error(format($$select public.app_participant_action(%L, %L, 'clear_tracks', (select id from public.participants where user_id=%L and room_id=%L))$$, :'u3', :'pub', :'u2', :'pub'), 'not_host');
select (public.app_queue_add(:'u3', :'pub', 'eeeeeeeeeee', 'Track F', null, null) -> 'item' ->> 'id') is not null as cara_adds_f;
select (public.app_participant_action(:'u2', :'pub', 'clear_tracks', (select id from public.participants where user_id=:'u3' and room_id=:'pub')) ->> 'ok')::boolean as clear_ok;
select not exists (select 1 from public.queue_items where title = 'Track F') as cara_tracks_cleared;
select (public.app_participant_action(:'u2', :'pub', 'transfer_host', (select id from public.participants where user_id=:'u3' and room_id=:'pub')) ->> 'ok')::boolean as transfer_ok;
select (public.app_participant_action(:'u3', :'pub', 'kick', (select id from public.participants where user_id=:'u1' and room_id=:'pub')) ->> 'ok')::boolean as kick_ok;
select pg_temp.expect_error(format($$select public.app_join_room(%L, %L, 'Alice')$$, :'u1', :'pub'), 'banned');
select (public.app_participant_action(:'u3', :'pub', 'leave') ->> 'ok')::boolean as host_leave_ok;
select string_agg(nickname || ':' || role, ', ') = 'Bobby:host' as roles_after_leave from public.participants where room_id = :'pub';
select count(*) filter (where meta ->> 'type' in ('created','joined','left','removed','host')) = 8 as system_messages_logged from public.messages where room_id = :'pub' and kind = 'system';
reset role;

-- ===== cleanup
update public.participants set last_seen_at = now() - interval '20 minutes';
update public.rooms set last_activity_at = now() - interval '30 minutes';
set role service_role;
select (public.cleanup_rooms() ->> 'rooms_closed')::int = 2 as cleanup_closed_both;
reset role;
select count(*) = 0 as all_rooms_closed from public.rooms;
select count(*) = 2 as room_closed_broadcast from realtime.messages where event = 'room_closed';
