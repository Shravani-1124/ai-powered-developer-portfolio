-- Portfolio embedding storage. This file is not applied by the app.
-- Run it once in the Supabase SQL editor. It does not change existing portfolio
-- tables and it does not insert any vectors.
--
-- Vector length: 1536.
-- OpenAI's embeddings guide says text-embedding-3-small returns 1536 numbers
-- when the request omits the dimensions parameter. The embedding service calls
-- embeddings.create with model and input only, so that default size applies.
-- Choosing another model, or sending a dimensions value, needs a new migration.

create extension if not exists vector with schema extensions;

create table public.portfolio_embeddings (
  id text primary key,
  content text not null,
  source_type text not null,
  source_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  embedding extensions.vector(1536) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portfolio_embeddings_id_matches_source check (id = source_type || ':' || source_id),
  constraint portfolio_embeddings_content_present check (length(trim(content)) > 0),
  constraint portfolio_embeddings_source_present check (
    length(trim(source_type)) > 0
    and length(trim(source_id)) > 0
  ),
  constraint portfolio_embeddings_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint portfolio_embeddings_source_unique unique (source_type, source_id)
);

create index portfolio_embeddings_embedding_cosine_idx
  on public.portfolio_embeddings
  using hnsw (embedding extensions.vector_cosine_ops);

create trigger portfolio_embeddings_set_updated_at
before update on public.portfolio_embeddings
for each row execute function public.set_updated_at();

alter table public.portfolio_embeddings enable row level security;

-- No policies. RLS with zero policies denies anon and authenticated.
-- Grants are removed as well, including from service_role. A later phase can
-- add a role that only reads and writes this table, instead of the service-role key.
revoke all on table public.portfolio_embeddings from public;
revoke all on table public.portfolio_embeddings from anon;
revoke all on table public.portfolio_embeddings from authenticated;
revoke all on table public.portfolio_embeddings from service_role;

create or replace function public.match_portfolio_embeddings(
  query_embedding extensions.vector(1536),
  match_count integer default 5
)
returns table (
  id text,
  content text,
  source_type text,
  source_id text,
  metadata jsonb,
  similarity double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    portfolio_embeddings.id,
    portfolio_embeddings.content,
    portfolio_embeddings.source_type,
    portfolio_embeddings.source_id,
    portfolio_embeddings.metadata,
    1 - (portfolio_embeddings.embedding <=> query_embedding) as similarity
  from public.portfolio_embeddings
  order by portfolio_embeddings.embedding <=> query_embedding
  limit least(greatest(coalesce(match_count, 5), 1), 20);
$$;

revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from public;
revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from anon;
revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from authenticated;
revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from service_role;
