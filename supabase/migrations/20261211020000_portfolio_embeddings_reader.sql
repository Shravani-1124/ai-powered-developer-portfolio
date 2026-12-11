-- Least-privilege login role for chat search.
-- Apply this once in the Supabase SQL editor, after
-- 20261210170000_portfolio_embeddings_search_grant.sql.
--
-- Chat connects as this user, so the role can log in. A NOLOGIN role could
-- not open that session. This file does not set a password and does not change
-- portfolio_embeddings_writer. Set the password yourself with a statement you
-- do not save in git. The backend README lists that statement.
--
-- The role can select portfolio_embeddings and execute the search function.
-- It is not granted insert, update, delete, truncate, the update trigger,
-- auth, admin_users, or the other portfolio tables.

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'portfolio_embeddings_reader') then
    create role portfolio_embeddings_reader
      with login nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit
      connection limit 3;
  else
    alter role portfolio_embeddings_reader
      with login nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit
      connection limit 3;
  end if;
end
$$;

-- A membership would let this role assume another role. Stop instead of
-- changing that grant. The role is also NOINHERIT, so it does not receive
-- another role privileges automatically.
do $$
declare
  memberships text;
begin
  select string_agg(granted_roles.rolname, ', ' order by granted_roles.rolname)
    into memberships
  from pg_catalog.pg_auth_members membership
  join pg_catalog.pg_roles granted_roles on granted_roles.oid = membership.roleid
  where membership.member = (
    select reader.oid
    from pg_catalog.pg_roles reader
    where reader.rolname = 'portfolio_embeddings_reader'
  );

  if memberships is not null then
    raise exception 'portfolio_embeddings_reader must not belong to other roles: %', memberships;
  end if;
end
$$;

alter role portfolio_embeddings_reader set search_path = public, extensions;
alter role portfolio_embeddings_reader set statement_timeout = '60s';

grant connect on database postgres to portfolio_embeddings_reader;
grant usage on schema public to portfolio_embeddings_reader;
-- The vector type lives in the extensions schema. Usage on that schema lets this
-- role cast an embedding. It does not grant access to portfolio or auth tables.
grant usage on schema extensions to portfolio_embeddings_reader;
grant usage on type extensions.vector to portfolio_embeddings_reader;

revoke all on table public.portfolio_embeddings from portfolio_embeddings_reader;
grant select on table public.portfolio_embeddings to portfolio_embeddings_reader;

revoke all on function public.set_updated_at() from portfolio_embeddings_reader;
revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from portfolio_embeddings_reader;

-- Read the existing function only. Do not replace its body.
do $$
declare
  security_definer boolean;
begin
  select p.prosecdef
    into security_definer
  from pg_catalog.pg_proc p
  where p.oid = 'public.match_portfolio_embeddings(extensions.vector, integer)'::regprocedure;

  if security_definer is distinct from false then
    raise exception 'match_portfolio_embeddings(extensions.vector, integer) must be security invoker';
  end if;
end
$$;

grant execute on function public.match_portfolio_embeddings(extensions.vector, integer) to portfolio_embeddings_reader;

alter table public.portfolio_embeddings enable row level security;

drop policy if exists portfolio_embeddings_reader_select on public.portfolio_embeddings;
create policy portfolio_embeddings_reader_select
  on public.portfolio_embeddings
  for select
  to portfolio_embeddings_reader
  using (true);

-- Effective privileges include grants to this role, to PUBLIC, and inherited
-- memberships. A write privilege stops the script and is not revoked here.
do $$
declare
  privilege text;
begin
  foreach privilege in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']
  loop
    if has_table_privilege('portfolio_embeddings_reader', 'public.portfolio_embeddings', privilege) then
      raise exception 'portfolio_embeddings_reader has effective % on public.portfolio_embeddings', privilege;
    end if;
  end loop;
end
$$;
