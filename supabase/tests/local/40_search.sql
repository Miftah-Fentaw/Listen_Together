-- Searching YouTube, playing a result right away, and invite resets (migration 20261202000100).
\set ON_ERROR_STOP 1
\set a 'bbbbbbbb-0000-0000-0000-000000000001'
\set b 'bbbbbbbb-0000-0000-0000-000000000002'
\set c 'bbbbbbbb-0000-0000-0000-000000000003'
insert into auth.users(id) values (:'a'), (:'b'), (:'c');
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
-- The queue of a room from first to last, as "video*" for the current track.
create or replace function pg_temp.queue_of(p_room uuid) returns text language sql security definer as $f$
  select string_agg(q.video_id || case when q.id = r.current_item_id then '*' else '' end, ' ' order by q.position)
  from public.queue_items q join public.rooms r on r.id = q.room_id where q.room_id = p_room
$f$;
grant execute on function pg_temp.queue_of(uuid) to public;
select set_config('request.headers', '{"x-forwarded-for": "198.51.100.40"}', false) is not null as t;

-- ===== helpers
select private.url_encode('AC/DC & más 100%') = 'AC%2FDC%20%26%20m%C3%A1s%20100%25' as url_encode_ok;
select private.url_encode('夜に駆ける') = '%E5%A4%9C%E3%81%AB%E9%A7%86%E3%81%91%E3%82%8B' as url_encode_unicode;
select private.url_encode('') = '' and private.url_encode(null) = '' as url_encode_empty;

-- ===== who may call it
set role anon;
select pg_temp.expect_error($$select public.search_youtube(gen_random_uuid(), 'jazz')$$, 'permission denied');
select pg_temp.expect_error($$select public.queue_play_now(gen_random_uuid(), 'dQw4w9WgXcQ')$$, 'permission denied');
reset role;
set role authenticated; set request.jwt.claim.sub = :'a';
select pg_temp.expect_error($$select private.youtube_search('jazz')$$, 'permission denied');
select pg_temp.expect_error($$select * from private.youtube_searches$$, 'permission denied');
select r -> 'room' ->> 'id' as room_id, r -> 'room' ->> 'slug' as slug from (select public.create_room('Search Room', 'public', 'Alice') as r) x \gset
set request.jwt.claim.sub = :'b';
select public.join_room('Bob', :'slug') is not null as bob_joined;
set request.jwt.claim.sub = :'c';
select pg_temp.expect_error(format($$select public.search_youtube(%L, 'jazz')$$, :'room_id'), 'not_a_member');
select pg_temp.expect_error(format($$select public.queue_play_now(%L, 'dQw4w9WgXcQ')$$, :'room_id'), 'not_a_member');

-- ===== no key yet, then a wrong one: says so, and doesn't cache anything
set request.jwt.claim.sub = :'a';
select public.search_youtube(:'room_id', 'jazz') -> 'error' ->> 'code' = 'search_not_set_up' as no_key;
reset role;
insert into private.secrets (name, value) values ('youtube_api_key', 'wrong');
set role authenticated;
select public.search_youtube(:'room_id', 'jazz') -> 'error' ->> 'code' = 'search_key_rejected' as bad_key;
reset role;
update private.secrets set value = E' test-key\n' where name = 'youtube_api_key';
select count(*) = 0 as failures_not_cached from private.youtube_searches;

-- ===== results: search order kept, unplayable videos dropped
set role authenticated;
select public.search_youtube(:'room_id', '  Late   NIGHT jazz ') as found \gset
select jsonb_array_length(:'found'::jsonb -> 'results') = 2 as only_playable;
select :'found'::jsonb -> 'results' -> 0 = '{"videoId":"SONG_B_0002","title":"Song B & Friends","artist":"BandB","durationSeconds":3723}'::jsonb as first_result;
select :'found'::jsonb -> 'results' -> 1 = '{"videoId":"SONG_A_0001","title":"Song A","artist":"Band A","durationSeconds":221}'::jsonb as second_result;
reset role;
select uri like '%&q=late%20night%20jazz&key=test-key' as query_cleaned_and_encoded from extensions.http_log where uri like '%/search?%' order by id desc limit 1;

-- ===== the same search again comes from the cache, for anyone
select count(*) as calls_before from extensions.http_log \gset
set role authenticated; set request.jwt.claim.sub = :'b';
select public.search_youtube(:'room_id', 'late night JAZZ') = :'found'::jsonb as cached_for_everyone;
reset role;
select count(*) = :calls_before as cache_made_no_request from extensions.http_log;
select not exists (select 1 from public.rate_limits where key = 'yt-search-day:user:' || :'b') as cache_is_free;
update private.youtube_searches set fetched_at = now() - interval '8 days';
set role authenticated;
select jsonb_array_length(public.search_youtube(:'room_id', 'late night jazz') -> 'results') = 2 as stale_refetched;
reset role;
select count(*) > :calls_before as stale_made_a_request from extensions.http_log;
select bool_and(fetched_at > now() - interval '1 minute') as stale_replaced from private.youtube_searches;

-- ===== problems
set role authenticated; set request.jwt.claim.sub = :'a';
select public.search_youtube(:'room_id', 'nothing') = '{"results": []}'::jsonb as no_results;
select public.search_youtube(:'room_id', 'over quota') -> 'error' ->> 'code' = 'search_quota' as out_of_quota;
select public.search_youtube(:'room_id', 'broken') -> 'error' ->> 'code' = 'youtube_error' as bad_answer;
select pg_temp.expect_error(format($$select public.search_youtube(%L, ' a ')$$, :'room_id'), 'invalid_search');
select pg_temp.expect_error(format($$select public.search_youtube(%L, repeat('x', 101))$$, :'room_id'), 'invalid_search');
select pg_temp.expect_error(format($$select public.search_youtube(%L, null)$$, :'room_id'), 'invalid_search');

-- ===== daily share per person; cached searches still work afterwards
reset role;
update public.rate_limits set hits = 25 where key = 'yt-search-day:user:' || :'a';
set role authenticated;
select public.search_youtube(:'room_id', 'something new') -> 'error' ->> 'code' = 'search_limit' as daily_limit;
select public.search_youtube(:'room_id', 'late night jazz') ? 'results' as cache_after_limit;

-- ===== only people who can add tracks can search
select public.update_room(:'room_id', '{"allowGuestQueue": false}') is not null as adding_off;
set request.jwt.claim.sub = :'b';
select pg_temp.expect_error(format($$select public.search_youtube(%L, 'late night jazz')$$, :'room_id'), 'not_allowed');
set request.jwt.claim.sub = :'a';
select public.search_youtube(:'room_id', 'late night jazz') ? 'results' as host_still_searches;
select public.update_room(:'room_id', '{"allowGuestQueue": true, "allowGuestSkip": false}') is not null as adding_on;

-- ===== play now
select pg_temp.expect_error(format($$select public.queue_play_now(%L, 'https://vimeo.com/1')$$, :'room_id'), 'invalid_url');
-- Empty queue: simply starts.
select public.queue_play_now(:'room_id', 'FIRST000001') -> 'room' ->> 'playback_status' = 'playing' as first_plays;
select pg_temp.queue_of(:'room_id') = 'FIRST000001*' as first_is_current;
select public.queue_add(:'room_id', 'SECOND00002') is not null as t;
select public.queue_add(:'room_id', 'THIRD000003') is not null as t;
select public.queue_play_now(:'room_id', 'URGENT00004') as r \gset
select pg_temp.queue_of(:'room_id') = 'FIRST000001 URGENT00004* SECOND00002 THIRD000003' as rest_stays_up_next;
select (:'r'::jsonb -> 'room' ->> 'current_item_id') = (:'r'::jsonb -> 'item' ->> 'id')
   and (:'r'::jsonb -> 'item' ->> 'position') = '2'
   and (:'r'::jsonb -> 'room' ->> 'playback_position')::numeric = 0 as answer_matches;
-- Last in the queue: nothing to move.
select public.update_playback(:'room_id', 'next') is not null and public.update_playback(:'room_id', 'next') is not null as t;
select public.queue_play_now(:'room_id', 'ENDING00005') is not null as t;
select pg_temp.queue_of(:'room_id') = 'FIRST000001 URGENT00004 SECOND00002 THIRD000003 ENDING00005*' as plays_at_the_end;
-- Going back still finds the track that was interrupted.
select public.update_playback(:'room_id', 'previous') is not null as t;
select pg_temp.queue_of(:'room_id') = 'FIRST000001 URGENT00004 SECOND00002 THIRD000003* ENDING00005' as previous_works;
-- A track you queued yourself moves up instead of playing twice; anyone else's stays.
select public.queue_add(:'room_id', 'MOVEME00007') is not null as t;
set request.jwt.claim.sub = :'b';
select public.queue_add(:'room_id', 'MOVEME00007') is not null as t;
set request.jwt.claim.sub = :'a';
select public.queue_play_now(:'room_id', 'MOVEME00007') is not null as t;
select pg_temp.queue_of(:'room_id') = 'FIRST000001 URGENT00004 SECOND00002 THIRD000003 MOVEME00007* ENDING00005 MOVEME00007' as own_track_moves_up;
-- Positions stay unique.
reset role;
select count(*) = count(distinct position) as positions_unique from public.queue_items where room_id = :'room_id';

-- Listeners need to be allowed to add and to skip.
set role authenticated; set request.jwt.claim.sub = :'b';
select pg_temp.expect_error(format($$select public.queue_play_now(%L, 'BOBS0000006')$$, :'room_id'), 'not_allowed');
set request.jwt.claim.sub = :'a';
select public.update_room(:'room_id', '{"allowGuestQueue": false, "allowGuestSkip": true}') is not null as t;
set request.jwt.claim.sub = :'b';
select pg_temp.expect_error(format($$select public.queue_play_now(%L, 'BOBS0000006')$$, :'room_id'), 'not_allowed');
set request.jwt.claim.sub = :'a';
select public.update_room(:'room_id', '{"allowGuestQueue": true}') is not null as t;
set request.jwt.claim.sub = :'b';
select public.queue_play_now(:'room_id', 'BOBS0000006') -> 'item' ->> 'added_by_nickname' = 'Bob' as listener_plays_now;
select pg_temp.queue_of(:'room_id') = 'FIRST000001 URGENT00004 SECOND00002 THIRD000003 MOVEME00007 BOBS0000006* ENDING00005 MOVEME00007' as bobs_is_current;

-- ===== a new invite code is announced, without the code in it
set request.jwt.claim.sub = :'a';
select r -> 'room' ->> 'id' as priv_id from (select public.create_room('Secret Search', 'private', 'Alice') as r) x \gset
reset role;
select count(*) as resets_before from realtime.messages where topic = 'room:' || :'priv_id' and event = 'invite_reset' \gset
set role authenticated;
select public.rotate_invite(:'priv_id') ->> 'inviteCode' as new_code \gset
reset role;
select count(*) = :resets_before + 1 and bool_and(payload::text not like '%' || :'new_code' || '%' and not payload ? 'code_hash') as reset_announced
from realtime.messages where topic = 'room:' || :'priv_id' and event = 'invite_reset';
delete from private.secrets where name = 'youtube_api_key';
