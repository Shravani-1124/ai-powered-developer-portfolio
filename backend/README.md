# Portfolio assistant API

This is the Python backend for the portfolio chatbot. `POST /api/chat` embeds the visitor's question, searches the stored portfolio embeddings, and sends only the closest records to the chat model. It does not write embeddings. A separate manual command stores them. This process does not use LangChain or the service-role key. Drafts and admin users are not read.

The Next.js site stays the website and the admin CMS. This process is separate and is the only place the Gemini key lives.

## Run it locally

From the repository root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Open `backend/.env` and set `GEMINI_API_KEY` to a key from Google AI Studio. Leave `GEMINI_CHAT_MODEL` as `gemini-3.5-flash-lite`. Leave `GEMINI_EMBEDDING_MODEL` as `gemini-embedding-001`. The embedding model only turns text into vectors. It does not write chat replies. Ingestion asks it for 1536 numbers, which is the width of the existing `portfolio_embeddings` column.

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the same public values the website uses. The ingestion command uses that publishable key to read published rows. Chat search uses `PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL`, the read-only database role. Ingestion uses `PORTFOLIO_EMBEDDINGS_DATABASE_URL`, the writer role. Chat does not read the writer URL. Do not put the service-role key in this file.

`RETRIEVAL_MATCH_COUNT` defaults to 5. `RETRIEVAL_MIN_SIMILARITY` defaults to `0.57`. Cosine similarity is 1 for the same direction and 0 for an unrelated direction. On the evaluation questions, every correct document scored at least 0.580, and Hit Rate did not change for any cutoff at or below 0.57. The nearest document for an unanswerable question scored from 0.608 to 0.689, which is above some correct answers, so a higher cutoff removes those answers too. If nothing reaches the cutoff, the reply says the portfolio does not contain enough information.

Then start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

Leave `APP_ENV` unset or set it to `development`. Interactive docs stay available, and the per-IP limits stay off. The local command does not read `PORT`.

Production uses a different command. See [Deploy on Render](#deploy-on-render). `APP_ENV=production` rejects a missing or local `CORS_ORIGINS`, a missing `TRUSTED_PROXIES`, and a proxy list of `*` or `0.0.0.0/0`. The site's `NEXT_PUBLIC_ASSISTANT_API_URL` must be the public API address. When that variable is set, the browser uses it unchanged. `http://127.0.0.1:8000` is used only when the variable is empty, which is the local fallback.

Production allows 10 chat or stream requests per minute for each client IP, and 2 streams at once for that IP. The counters live in this process, so they are correct for one instance. A second instance would allow another full set of requests. Sharing the limit across instances needs a store they can all read, such as Redis, with the same 10-per-minute and 2-stream rules. A request over the limit gets the same unavailable notice as any other chat failure. A body larger than 32 KB is rejected before it is parsed. A stream still running after 45 seconds is stopped. `/docs`, `/redoc`, and `/openapi.json` are not registered in production.

Open `http://127.0.0.1:8000/health`.

`GET /health` returns:

```json
{"status":"ok","service":"portfolio-assistant"}
```

`POST /api/chat` accepts:

```json
{"message":"What did you study?","conversation_id":"visit-1"}
```

`conversation_id` can be omitted. A successful response looks like:

```json
{
  "status": "answered",
  "reply": "The portfolio lists a B.Tech. in Engineering Physics at IIT Bombay.",
  "received_message": "What did you study?",
  "conversation_id": "visit-1",
  "notice": ""
}
```

If the Gemini key is missing, Gemini cannot be reached, the request times out, the request is rate limited, the model returns no text, or the embedding search cannot run, the same fields come back with `status` set to `unavailable`, `reply` set to `null`, and a short `notice`. The notice does not include the exception or any key. A question that finds no record above the similarity cutoff still returns `status: "answered"` and says the portfolio does not contain enough information.

Interactive request docs are at `http://127.0.0.1:8000/docs`.

## Tests

With the virtual environment active, from `backend`:

```bash
pip install -r requirements-dev.txt
pytest
```

The tests use a fake Gemini client and a fake Supabase reader. They do not call Gemini or Supabase, and they do not need a real API key.

## Environment

`backend/.env` is gitignored. The example file lists `GEMINI_API_KEY`, `GEMINI_CHAT_MODEL`, `GEMINI_EMBEDDING_MODEL`, `APP_ENV`, `PORT`, `CORS_ORIGINS`, `STREAM_DEADLINE_SECONDS`, `TRUSTED_PROXIES`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL`, and `PORTFOLIO_EMBEDDINGS_DATABASE_URL`. The Gemini key, the Supabase key, and both database URLs are read inside the Python process and are not returned by any route. Do not copy the Gemini key or either database URL into the Next.js `.env.local`, and do not prefix them with `NEXT_PUBLIC_`. The Supabase values used to read published rows are the public project URL and publishable key. Chat search uses the reader URL. That search is a parameterized read. Ingestion uses the writer URL, and that role can insert and update embeddings. The running chat service does not need the writer URL.

`CORS_ORIGINS` lists the browser addresses allowed to call this API. The Next.js dev server is `http://localhost:3000`. The chat window calls this API directly using `NEXT_PUBLIC_ASSISTANT_API_URL`, which is only the address, not a secret.

## Layout

- `app/main.py` builds the FastAPI application and attaches CORS.
- `app/serve.py` is the production process. It binds Uvicorn to `0.0.0.0` and `PORT`.
- `app/config.py` reads environment variables and stops production startup when a required value is missing or unsafe.
- `app/api/chat.py` is the HTTP route. It validates the question and asks the chat service for a response.
- `app/schemas/chat.py` describes the JSON each route accepts and returns.
- `app/services/chat.py` loads published documents, then turns a model reply or a failure into that JSON.
- `app/services/knowledge.py` reads published rows from Supabase with the publishable key.
- `app/services/documents.py` turns those rows into text documents with stable ids and source metadata.
- `app/services/gemini_client.py` builds the Gemini client from `GEMINI_API_KEY`.
- `app/services/llm.py` calls `gemini-3.5-flash-lite` with the portfolio instructions and the visitor's question.
- `app/services/embeddings.py` turns document text into 1536-number vectors with `gemini-embedding-001`. Document ingestion uses the `RETRIEVAL_DOCUMENT` task. Questions use `RETRIEVAL_QUERY`.
- `app/services/retrieval.py` searches `portfolio_embeddings` with the reader role and returns the closest records.
- `app/services/embedding_store.py` upserts those vectors into `portfolio_embeddings`.
- `app/scripts/ingest_portfolio.py` is the manual command that runs that save. It is not an HTTP route.

## Embedding table

`supabase/migrations/20261210143000_portfolio_embeddings.sql` creates `portfolio_embeddings` and `match_portfolio_embeddings`. The embedding column is `extensions.vector(1536)`. Gemini is asked for that same width with `output_dimensionality=1536`. Changing the embedding model, or requesting a different width, needs a new migration before storing vectors. The app does not run that file.

`supabase/migrations/20261210160000_portfolio_embeddings_writer.sql` creates the login role `portfolio_embeddings_writer`. The role can select, insert, and update only `portfolio_embeddings`. It cannot delete, it cannot bypass row level security, and it is not granted the other portfolio tables. The SQL file does not contain the password. Ingestion uses this role.

`supabase/migrations/20261210170000_portfolio_embeddings_search_grant.sql` grants that writer permission to execute `match_portfolio_embeddings`. The function stays security invoker. Visitors still cannot call it.

`supabase/migrations/20261211020000_portfolio_embeddings_reader.sql` creates the login role `portfolio_embeddings_reader`. Chat search uses this role. It can select `portfolio_embeddings` and execute `match_portfolio_embeddings`. It enables row level security on that table before adding the reader policy. The script stops if the role belongs to another role, if the search function is not security invoker, or if the role has effective insert, update, delete, or truncate through its own grants, `PUBLIC`, or a membership. It does not replace the function or change the writer role. Its connection limit is 3. The SQL file does not contain the password.

### Configure the writer

1. Open the Supabase dashboard and go to the SQL editor.
2. If the embeddings table migration is not applied yet, paste `supabase/migrations/20261210143000_portfolio_embeddings.sql` and run it once.
3. Paste `supabase/migrations/20261210160000_portfolio_embeddings_writer.sql` and run it once. This creates the role without a password.
4. In the SQL editor, run the next statement yourself. Do not add it to a file in the repository:

```sql
alter role portfolio_embeddings_writer password 'replace-with-a-long-random-password';
```

5. Open Project Settings, then Database, and copy the session connection details. Use port `5432`. Do not use the transaction pooler on port `6543`, and do not keep the user `postgres`.
6. Build one of these URLs, replacing the password and the project host from the dashboard. If the password contains characters such as `@` or `:`, percent-encode them. Include `sslmode=require`.

Direct connection:

```text
postgresql://portfolio_embeddings_writer:PASSWORD@db.PROJECT_REF.supabase.co:5432/postgres?sslmode=require
```

Session pooler, when the direct host is not reachable:

```text
postgresql://portfolio_embeddings_writer.PROJECT_REF:PASSWORD@POOLER_HOST:5432/postgres?sslmode=require
```

7. Put that URL in `backend/.env` as `PORTFOLIO_EMBEDDINGS_DATABASE_URL`. Do not put it in `.env.local` or in a `NEXT_PUBLIC_` variable. Do not paste the service-role key or the `postgres` connection string here. The command refuses those users before it connects. Chat does not read this variable.

### Configure the reader

Chat search needs its own credential. Apply the reader migration only after you have reviewed it.

1. Paste `supabase/migrations/20261211020000_portfolio_embeddings_reader.sql` into the Supabase SQL editor and run it once. This creates the role without a password.
2. In the SQL editor, run the next statement yourself. Do not add it to a file in the repository:

```sql
alter role portfolio_embeddings_reader password 'replace-with-a-different-long-random-password';
```

3. Build the session URL the same way as the writer URL, with this user and port `5432`. Do not use port `6543`.

Direct connection:

```text
postgresql://portfolio_embeddings_reader:PASSWORD@db.PROJECT_REF.supabase.co:5432/postgres?sslmode=require
```

Session pooler, when the direct host is not reachable:

```text
postgresql://portfolio_embeddings_reader.PROJECT_REF:PASSWORD@POOLER_HOST:5432/postgres?sslmode=require
```

4. Put that URL in `backend/.env` as `PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL`. Keep the writer URL in `PORTFOLIO_EMBEDDINGS_DATABASE_URL` for ingestion. The two passwords should be different. Do not put either URL in `.env.local` or in a `NEXT_PUBLIC_` variable. If the reader URL is missing in development, chat cannot search and returns the unavailable notice. It does not connect with the writer credential instead. In production the process refuses to start until the reader URL is set. The writer URL is not required for that process.

### Check the reader

Run this in the SQL editor after the reader migration. `allowed` is true for `SELECT` and false for `INSERT`, `UPDATE`, `DELETE`, and `TRUNCATE`. Those results include privileges granted to `PUBLIC` and privileges inherited through role memberships.

```sql
select privilege,
       has_table_privilege('portfolio_embeddings_reader', 'public.portfolio_embeddings', privilege) as allowed
from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) as checked(privilege);
```

`security_definer` is false. That means `match_portfolio_embeddings(extensions.vector, integer)` is security invoker.

```sql
select p.prosecdef as security_definer
from pg_catalog.pg_proc p
where p.oid = 'public.match_portfolio_embeddings(extensions.vector, integer)'::regprocedure;
```

### Run ingestion

From `backend`, with the virtual environment active:

```bash
python -m app.scripts.ingest_portfolio
```

The command reads published documents, embeds them, and upserts `portfolio_embeddings`. A later run updates a document when its id already exists. It prints one line such as `processed 12, inserted 12, updated 0`. It does not print vectors or the database URL. `/api/chat` does not run this command.

## Deploy on Render

Create a Render Web Service for this API only. Do not change the existing StockLens deployment or its backend. Set the service root directory to `backend`. Render should use Python 3.13.

Build command:

```bash
pip install -r requirements.txt
```

Start command:

```bash
python -m app.serve
```

That command checks production settings, then starts one Uvicorn process bound to `0.0.0.0` and Render's `PORT`. It turns proxy headers on and passes `TRUSTED_PROXIES` as the only addresses allowed to set them. It does not pass `*`, and it ignores `FORWARDED_ALLOW_IPS`, so a client cannot choose an address by sending `X-Forwarded-For` unless the socket peer is in that list. On Render, set `TRUSTED_PROXIES` to `10.0.0.0/8`. That is the private range the platform proxy uses to connect to the service. Do not set `0.0.0.0/0`.

Use `/health` as the health check path. A production process does not register `/docs`, `/redoc`, or `/openapi.json`.

The build installs `requirements.txt` only. Pytest stays in `requirements-dev.txt` and is not installed on the service. The rate limit lives in this one process. A second Render instance would allow another full set of requests.

Set these environment variables on the service. Do not paste the values into the repository.

| Variable | Required to serve chat | What to set |
| --- | --- | --- |
| `APP_ENV` | Yes | `production` |
| `PORT` | Yes | Leave this to Render. The start command reads it. |
| `CORS_ORIGINS` | Yes | The public site origin, such as `https://example.com`. No localhost and no `*`. |
| `TRUSTED_PROXIES` | Yes | `10.0.0.0/8` for Render's proxy. |
| `GEMINI_API_KEY` | Yes | The Gemini key. The browser never receives it. |
| `SUPABASE_URL` | Yes | The public `https` project URL. |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | The public key. A service-role key is rejected. |
| `PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL` | Yes | The reader role on port `5432`. |
| `PORTFOLIO_EMBEDDINGS_DATABASE_URL` | No | Writer role, used only by manual ingestion. |

On the Next.js service, set `NEXT_PUBLIC_ASSISTANT_API_URL` to this API's public `https` origin. A configured value is not replaced with `http://127.0.0.1:8000`. That localhost address is used only when the variable is empty.

A missing required variable, a local or wildcard CORS origin, an empty or catch-all proxy list, a transaction-pooler reader URL, or a reader URL for any role other than `portfolio_embeddings_reader` stops the process before it listens. The error names the variable and does not include the value.
