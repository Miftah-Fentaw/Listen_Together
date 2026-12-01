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

-- Stand-in for the `http` extension: canned YouTube oEmbed answers.
create type extensions.http_response as (status integer, content_type text, headers text[], content text);
create function extensions.http_set_curlopt(curlopt text, value text) returns boolean language sql as $$ select true $$;
create function extensions.http_get(uri text) returns extensions.http_response language sql as $$
  select case
    when uri like '%EMBEDOFF000%' then row(401, 'text/html', null, 'Unauthorized')::extensions.http_response
    when uri like '%GONEGONE000%' then row(404, 'text/html', null, 'Not Found')::extensions.http_response
    else row(200, 'application/json', null, '{"title":"Stub Title","author_name":"Stub Artist - Topic"}')::extensions.http_response
  end
$$;
