create role anon; create role authenticated; create schema auth; create schema extensions;
grant usage on schema auth, extensions, public to anon, authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
create type extensions.http_response as (status int, content text);
create function extensions.http_get(text) returns extensions.http_response language sql as $$ select null::extensions.http_response $$;
create function extensions.http_set_curlopt(text,text) returns boolean language sql as $$ select true $$;
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
