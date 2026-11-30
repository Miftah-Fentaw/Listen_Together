-- Tests for the client-callable RPCs (migration 600), called as anonymous users.
\set ON_ERROR_STOP 1
\set a '55555555-5555-5555-5555-555555555555'
\set b '66666666-6666-6666-6666-666666666666'
\set c '77777777-7777-7777-7777-777777777777'
\set d '88888888-8888-8888-8888-888888888888'
\set e '99999999-9999-9999-9999-999999999999'
insert into auth.users(id) values (:'a'), (:'b'), (:'c'), (:'d'), (:'e');

create or replace function pg_temp.expect_error(p_sql text, p_contains text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'EXPECTED ERROR "%" but statement succeeded: %', p_contains, p_sql;
exception when others then
  if sqlerrm like 'EXPECTED ERROR%' then raise; end if;
  if position(p_contains in sqlerrm) = 0 then raise exception 'expected error containing "%", got "%"', p_contains, sqlerrm; end if;
  raise notice 'ok (expected error): %', sqlerrm;
end $$;
grant execute on function pg_temp.expect_error(text, text) to public;

-- ===== helpers (as owner)
select private.youtube_video_id(x) = 'dQw4w9WgXcQ' as yt_ok from unnest(array[
  'dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube.com/watch?list=PL1&v=dQw4w9WgXcQ&t=42',
  'https://youtu.be/dQw4w9WgXcQ?si=abc', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://www.youtube.com/live/dQw4w9WgXcQ'
]) as x;
select private.youtube_video_id(x) is null as yt_rejects from unnest(array[
  'https://vimeo.com/123', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'hello world', 'https://youtube.com/watch?v=short', ''
]) as x;
select private.new_room_slug('Late Night Lo-fi') ~ '^lofi-[a-z2-9]{4}$' as slug_from_name;
select private.new_room_slug('Synthwave Highway') like 'high-%' as slug_last_word;
select private.new_room_slug(x) ~ '^[a-z0-9]{4}-[a-z2-9]{4}$' as slug_always_valid from unnest(array['A', '日本の音楽', '!!!', 'Jazz']) as x;
select count(distinct private.new_invite_code()) = 500 as codes_unique from generate_series(1, 500);
select private.clean_text(E'  Al​ice‮ \n Bob ') = 'Alice Bob' as clean_text_ok;
select private.iso_duration_seconds('PT3M41S') = 221 and private.iso_duration_seconds('PT1H2M3S') = 3723 as iso_ok;
select set_config('request.headers', '{"x-forwarded-for": "203.0.113.7, 10.0.0.1"}', false) is not null as t;
select private.client_ip() = '203.0.113.7' as client_ip_ok;

-- ===== anon cannot call RPCs; authenticated cannot reach private helpers
set role anon;
select pg_temp.expect_error($$select public.create_room('x', 'public', 'alice')$$, 'permission denied');
reset role;
set role authenticated; set request.jwt.claim.sub = :'a';
select pg_temp.expect_error($$select private.get_secret('invite_code_pepper')$$, 'permission denied');
select pg_temp.expect_error($$select * from private.secrets$$, 'permission denied');

-- ===== create_room
select pg_temp.expect_error($$select public.create_room('   ', 'public', 'Alice')$$, 'invalid_room_name');
select pg_temp.expect_error($$select public.create_room('Room', 'public', 'A')$$, 'invalid_nickname');
select pg_temp.expect_error($$select public.create_room('Room', 'public', 'Alice', null, 9999)$$, 'invalid_capacity');
select pg_temp.expect_error($$select public.create_room('Room', 'public', 'Alice', null, 25, 'polka')$$, 'invalid_genre');
select r -> 'room' ->> 'id' as pub_id, r -> 'room' ->> 'slug' as pub_slug
from (select public.create_room('Late Night Lo-fi', 'public', E'  Ali​ce  ', 'chill beats', 25, 'lofi') as r) x \gset
select :'pub_slug' ~ '^lofi-[a-z2-9]{4}$' as created_public_with_room_code;
select r -> 'room' ->> 'id' as priv_id, r -> 'room' ->> 'slug' as priv_slug, r ->> 'inviteCode' as priv_code
from (select public.create_room('Secret Club', 'private', 'Alice') as r) x \gset
select :'priv_code' ~ '^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$' as invite_code_format;
reset role;
select nickname = 'Alice' as nickname_cleaned from public.participants where room_id = :'pub_id' and role = 'host';
select code_hash = encode(extensions.hmac(replace(:'priv_code', '-', ''), (select value from private.secrets where name = 'invite_code_pepper'), 'sha256'), 'hex')
  as invite_stored_as_hmac from public.room_invites where room_id = :'priv_id';

-- ===== join_room
set role authenticated; set request.jwt.claim.sub = :'b';
select (public.join_room('Bob', :'pub_slug') -> 'participant' ->> 'role') = 'listener' as bob_joins_by_slug;
select pg_temp.expect_error(format($$select public.join_room('alice', %L)$$, :'pub_slug'), 'nickname_taken');
select pg_temp.expect_error(format($$select public.join_room('Bob', %L)$$, :'priv_slug'), 'room_not_found');
set request.jwt.claim.sub = :'c';
select (public.join_room('Cara', null, lower(:'priv_code')) ->> 'inviteCode') = :'priv_code' as cara_joins_private_by_code;
select (public.preview_invite(:'priv_code') -> 'room' ->> 'name') = 'Secret Club' as preview_works;
set request.jwt.claim.sub = :'d';
select (public.join_room('Dan', null, upper(replace(:'pub_slug', '-', ''))) ->> 'inviteCode') is null as public_room_code_joins;
select (public.join_room('Dan', null, 'ZZZZ-ZZZZ') -> 'error' ->> 'attemptsLeft')::int = 9 as first_miss_9_left;
select count(*) = 9 from (select public.join_room('Dan', null, 'ZZZZ-ZZZ' || g) as r from generate_series(2, 9) g
  union all select public.join_room('Dan', null, 'YYYY-YYYY')) x;
select (public.join_room('Dan', null, 'XXXX-XXXX') -> 'error' ->> 'code') = 'rate_limited' as locked_after_10_misses;
select (public.join_room('Dan', null, :'priv_code') -> 'error' ->> 'code') = 'rate_limited' as correct_code_refused_when_locked;
reset role;
select not exists (select 1 from public.participants where room_id = :'priv_id' and user_id = :'d') as dan_not_in_private;

-- ===== queue_add (stubbed YouTube lookups)
set role authenticated; set request.jwt.claim.sub = :'a';
select r -> 'item' ->> 'title' = 'Stub Title' and r -> 'item' ->> 'artist' = 'Stub Artist' and r -> 'room' ->> 'playback_status' = 'playing'
  as queue_add_looks_up_and_autoplays from (select public.queue_add(:'pub_id', 'https://youtu.be/dQw4w9WgXcQ?si=x') as r) x;
select pg_temp.expect_error(format($$select public.queue_add(%L, 'https://www.youtube.com/watch?v=EMBEDOFF000')$$, :'pub_id'), 'embed_disabled');
select pg_temp.expect_error(format($$select public.queue_add(%L, 'https://www.youtube.com/watch?v=GONEGONE000')$$, :'pub_id'), 'video_unavailable');
select pg_temp.expect_error(format($$select public.queue_add(%L, 'https://vimeo.com/1')$$, :'pub_id'), 'invalid_url');
set request.jwt.claim.sub = :'e';
select pg_temp.expect_error(format($$select public.queue_add(%L, 'dQw4w9WgXcQ')$$, :'pub_id'), 'not_a_member');

-- ===== playback, participants, settings
set request.jwt.claim.sub = :'b';
select pg_temp.expect_error(format($$select public.update_playback(%L, 'pause')$$, :'pub_id'), 'not_allowed');
set request.jwt.claim.sub = :'a';
select (public.update_playback(:'pub_id', 'pause', 12.5) -> 'room' ->> 'playback_status') = 'paused' as host_pauses;
reset role;
select id as bob_pid from public.participants where room_id = :'pub_id' and user_id = :'b' \gset
set role authenticated; set request.jwt.claim.sub = :'a';
select (public.participant_action(:'pub_id', 'mute', :'bob_pid') ->> 'ok')::boolean as host_mutes_bob;
select pg_temp.expect_error(format($$select public.participant_action(%L, 'explode', %L)$$, :'pub_id', :'bob_pid'), 'invalid_action');
select r ->> 'inviteCode' as new_code from (select public.update_room(:'pub_id', '{"visibility": "private", "slowModeSeconds": 3}') as r) x \gset
select :'new_code' ~ '^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$' as going_private_issues_code;
select public.rotate_invite(:'pub_id') ->> 'inviteCode' as rotated_code \gset
set request.jwt.claim.sub = :'e';
select (public.join_room('Eve', null, :'new_code') -> 'error' ->> 'code') = 'invalid_invite' as old_code_dead_after_reset;
select (public.join_room('Eve', null, :'rotated_code') -> 'participant' ->> 'nickname') = 'Eve' as rotated_code_works;
select pg_temp.expect_error(format($$select public.close_room(%L)$$, :'pub_id'), 'not_host');
set request.jwt.claim.sub = :'a';
select (public.close_room(:'pub_id') ->> 'ok')::boolean as host_closes;
reset role;
select not exists (select 1 from public.rooms where id = :'pub_id') as room_gone;
