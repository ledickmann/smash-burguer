-- O mínimo do Supabase para as migrações e os testes rodarem num Postgres comum.
-- Rode como superusuário; as migrações e os testes rodam depois, como postgres.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
-- No Supabase, o postgres não é superusuário. Com um superusuário aqui, passaria o que lá é recusado.
create role postgres login createrole createdb bypassrls;
grant anon, authenticated, service_role to postgres;
alter role postgres set search_path = public, extensions;

create schema extensions;
grant usage on schema extensions to postgres, anon, authenticated, service_role;
create extension pgtap with schema extensions;

grant create on database postgres to postgres;
grant usage, create on schema public to postgres;
grant usage on schema public to anon, authenticated, service_role;

-- O pior caso: projetos antigos dão tudo a todos. A migração precisa retirar.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant execute on functions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to postgres, anon, authenticated, service_role;

create table auth.users (
  id                 uuid primary key,
  is_anonymous       boolean not null default false,
  created_at         timestamptz,
  raw_user_meta_data jsonb
);
create table auth.sessions (
  id         uuid primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  ip         inet,
  user_agent text
);
grant all on auth.users, auth.sessions to postgres;

create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

-- O postgres não pode criar esta extensão: no Supabase, quem cria por ele é a plataforma, com estas permissões
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension pg_cron;
    grant usage on schema cron to postgres;
    grant all on all tables in schema cron to postgres;
  end if;
end;
$$;
