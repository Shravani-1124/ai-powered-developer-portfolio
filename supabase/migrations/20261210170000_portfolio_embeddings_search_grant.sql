-- Let the embeddings writer run similarity search.
-- Apply this once in the Supabase SQL editor, after
-- 20261210160000_portfolio_embeddings_writer.sql.
--
-- The function stays security invoker, so row level security still applies.
-- The writer can already select portfolio_embeddings and use the extensions
-- schema. This file only grants execute on the search function.
-- It does not grant that function to visitors, and it does not set a password.

revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from public;
revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from anon;
revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from authenticated;
revoke all on function public.match_portfolio_embeddings(extensions.vector, integer) from service_role;

grant execute on function public.match_portfolio_embeddings(extensions.vector, integer) to portfolio_embeddings_writer;
