-- Minimal stand-ins for the Supabase-managed schemas (auth, realtime) and roles,
-- so the migrations and behaviour tests can run on a plain local Postgres.

create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema realtime; create schema extensions;
create table auth.users (id uuid primary key, is_anonymous boolean default true, created_at timestamptz default now(), last_sign_in_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table realtime.messages (id bigserial primary key, topic text not null, extension text not null, payload jsonb, event text, private boolean, inserted_at timestamptz default now());
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql security definer as $$ insert into realtime.messages(topic, extension, payload, event, private) values (topic, 'broadcast', payload, event, private) $$;
alter table realtime.messages enable row level security;
grant usage on schema public, auth, realtime, extensions to anon, authenticated, service_role;
grant select, insert on realtime.messages to anon, authenticated;
grant usage on sequence realtime.messages_id_seq to anon, authenticated;
grant execute on all functions in schema auth, realtime to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- Stand-in for the `http` extension: canned YouTube oEmbed and Data API answers.
-- Every request is logged so tests can tell a cached search from a real one.
create type extensions.http_response as (status integer, content_type text, headers text[], content text);
create function extensions.http_set_curlopt(curlopt text, value text) returns boolean language sql as $$ select true $$;
create table extensions.http_log (id serial primary key, uri text);
create function extensions.http_get(uri text) returns extensions.http_response language plpgsql security definer as $$
begin
  insert into extensions.http_log (uri) values ($1);
  return case
    when uri like '%/youtube/v3/%' and uri not like '%key=test-key%' then
      row(400, 'application/json', null, '{"error":{"code":400,"message":"API key not valid. Please pass a valid API key."}}')::extensions.http_response
    when uri like '%/youtube/v3/search?%q=over%20quota&%' then
      row(403, 'application/json', null, '{"error":{"code":403,"errors":[{"reason":"quotaExceeded"}],"message":"The request cannot be completed"}}')::extensions.http_response
    when uri like '%/youtube/v3/search?%q=broken&%' then row(200, 'text/html', null, '<html>')::extensions.http_response
    when uri like '%/youtube/v3/search?%q=nothing&%' then row(200, 'application/json', null, '{}')::extensions.http_response
    when uri like '%/youtube/v3/search?%' then
      row(200, 'application/json', null, '{"items":[{"id":{"videoId":"SONG_B_0002"}},{"id":{"videoId":"LIVE_STREAM"}},{"id":{"videoId":"AGE_LIMITED"}},{"id":{"videoId":"NO_EMBED_00"}},{"id":{"videoId":"SONG_A_0001"}}]}')::extensions.http_response
    when uri like '%/youtube/v3/videos?%id=SONG_B_0002,LIVE_STREAM,AGE_LIMITED,NO_EMBED_00,SONG_A_0001&%' then
      -- Deliberately in another order than the search.
      row(200, 'application/json', null, '{"items":[
        {"id":"SONG_A_0001","snippet":{"title":"Song A","channelTitle":"Band A - Topic","liveBroadcastContent":"none"},"contentDetails":{"duration":"PT3M41S"},"status":{"embeddable":true,"privacyStatus":"public"}},
        {"id":"SONG_B_0002","snippet":{"title":"Song B & Friends","channelTitle":"BandBVEVO","liveBroadcastContent":"none"},"contentDetails":{"duration":"PT1H2M3S"},"status":{"embeddable":true,"privacyStatus":"public"}},
        {"id":"LIVE_STREAM","snippet":{"title":"Radio","channelTitle":"X","liveBroadcastContent":"live"},"contentDetails":{"duration":"P0D"},"status":{"embeddable":true,"privacyStatus":"public"}},
        {"id":"AGE_LIMITED","snippet":{"title":"18+","channelTitle":"X","liveBroadcastContent":"none"},"contentDetails":{"duration":"PT1M","contentRating":{"ytRating":"ytAgeRestricted"}},"status":{"embeddable":true,"privacyStatus":"public"}},
        {"id":"NO_EMBED_00","snippet":{"title":"Blocked","channelTitle":"X","liveBroadcastContent":"none"},"contentDetails":{"duration":"PT1M"},"status":{"embeddable":false,"privacyStatus":"public"}}]}')::extensions.http_response
    when uri like '%/youtube/v3/videos?%' then
      row(200, 'application/json', null, '{"items":[{"snippet":{"title":"Stub Title","channelTitle":"Stub Artist - Topic"},"contentDetails":{"duration":"PT2M"},"status":{"embeddable":true}}]}')::extensions.http_response
    when uri like '%EMBEDOFF000%' then row(401, 'text/html', null, 'Unauthorized')::extensions.http_response
    when uri like '%GONEGONE000%' then row(404, 'text/html', null, 'Not Found')::extensions.http_response
    else row(200, 'application/json', null, '{"title":"Stub Title","author_name":"Stub Artist - Topic"}')::extensions.http_response
  end;
end
$$;
