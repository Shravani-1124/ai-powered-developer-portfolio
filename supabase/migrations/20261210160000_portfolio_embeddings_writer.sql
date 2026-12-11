-- Least-privilege login role for portfolio_embeddings.
-- Apply this once in the Supabase SQL editor, after
-- 20261210143000_portfolio_embeddings.sql.
--
-- This file does not set a password and does not change other portfolio tables.
-- Set the password yourself with a statement you do not save in git.
-- The backend README lists that statement and the connection-string steps.
-- Do not use the postgres user or the service-role key for ingestion.

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'portfolio_embeddings_writer') then
    create role portfolio_embeddings_writer
      with login nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit
      connection limit 3;
  else
    alter role portfolio_embeddings_writer
      with login nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit
      connection limit 3;
  end if;
end
$$;

alter role portfolio_embeddings_writer set search_path = public, extensions;
alter role portfolio_embeddings_writer set statement_timeout = '60s';

grant connect on database postgres to portfolio_embeddings_writer;
grant usage on schema public to portfolio_embeddings_writer;
-- The vector type lives in the extensions schema. Usage on that schema lets this
-- role cast an embedding. It does not grant access to portfolio or auth tables.
grant usage on schema extensions to portfolio_embeddings_writer;
grant usage on type extensions.vector to portfolio_embeddings_writer;

revoke all on table public.portfolio_embeddings from portfolio_embeddings_writer;
grant select, insert, update on table public.portfolio_embeddings to portfolio_embeddings_writer;

-- UPDATE fires public.set_updated_at(). Execute on that trigger function does
-- not grant access to any other table.
grant execute on function public.set_updated_at() to portfolio_embeddings_writer;

revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from portfolio_embeddings_writer;

drop policy if exists portfolio_embeddings_writer_select on public.portfolio_embeddings;
create policy portfolio_embeddings_writer_select
  on public.portfolio_embeddings
  for select
  to portfolio_embeddings_writer
  using (true);

drop policy if exists portfolio_embeddings_writer_insert on public.portfolio_embeddings;
create policy portfolio_embeddings_writer_insert
  on public.portfolio_embeddings
  for insert
  to portfolio_embeddings_writer
  with check (true);

drop policy if exists portfolio_embeddings_writer_update on public.portfolio_embeddings;
create policy portfolio_embeddings_writer_update
  on public.portfolio_embeddings
  for update
  to portfolio_embeddings_writer
  using (true)
  with check (true);
