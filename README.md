# AI-Powered Developer Portfolio

A full-stack developer portfolio featuring a **Retrieval-Augmented Generation (RAG) assistant** that answers questions about my projects, technical experience, skills, and journey at IIT Bombay.

Built with Next.js, FastAPI, Google Gemini, and Supabase pgvector, the application combines a modern portfolio experience with a context-aware AI assistant grounded in structured portfolio data.

**[Live Portfolio](https://ai-dev-portfolio-one.vercel.app)** · **[Backend Health](https://ai-powered-developer-portfolio.onrender.com/health)**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)](https://www.python.org)
[![Gemini](https://img.shields.io/badge/Gemini-8E75B2?logo=googlegemini&logoColor=white)](https://ai.google.dev)
[![Supabase](https://img.shields.io/badge/Supabase-pgvector-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)

### Highlights

- **AI Portfolio Assistant:** Gemini-powered conversational assistant using semantic retrieval.
- **RAG Pipeline:** Document ingestion, vector embeddings, similarity search, and grounded generation.
- **Full-Stack Architecture:** Next.js frontend with a separate FastAPI backend.
- **Vector Database:** Supabase PostgreSQL with pgvector and cosine similarity search.
- **Admin Dashboard:** Authenticated content management with Supabase Auth.
- **Production Deployment:** Frontend hosted on Vercel and backend on Render.

## Screenshots

The images are not in the repository yet. Save each capture at the path shown, then commit that file. GitHub will display it in the frame below. Use the public site only. Do not include admin pages, API keys, or database details.

**Homepage** — profile, selected work, and the assistant card. Save as `docs/screenshots/homepage.png`.

![Homepage of the portfolio](docs/screenshots/homepage.png)

**Projects** — the text-only project index. Save as `docs/screenshots/projects.png`.

![Projects page](docs/screenshots/projects.png)

**Assistant** — a streamed reply on the homepage. Save as `docs/screenshots/assistant.png`.

![Portfolio assistant reply](docs/screenshots/assistant.png)

**Case study** — one published project page. Save as `docs/screenshots/case-study.png`.

![Project case study](docs/screenshots/case-study.png)

## Features

- Editorial portfolio with a profile, portrait, selected projects, experience, skills, leadership, achievements, and education.
- Project index and individual case studies, with GitHub, live, and documentation links when those URLs exist.
- Homepage assistant with example questions, streaming replies, and a control to stop a reply.
- Answers grounded in published portfolio text. Earlier messages resolve references such as "that project". They are not treated as a source of facts.
- Supabase-backed content, with a local TypeScript fallback when the public Supabase settings are absent.
- Private admin area for profile text and portrait, and for creating and editing projects, experience, and education. Drafts stay off the public site.
- Manual ingestion of published records into embeddings, and a read-only database role for chat search.

Skills, achievements, and leadership can be listed in the admin area. Creating and editing those three sections is not built yet. Project image files can remain in storage, and the public pages do not render them.

## Technology stack

**Frontend**

- Next.js 16 and React 19
- TypeScript
- Tailwind CSS 4
- Framer Motion

**Backend**

- Python 3.13
- FastAPI and Uvicorn
- httpx
- psycopg 3

**AI**

- Gemini chat model `gemini-3.5-flash-lite`
- Embedding model `gemini-embedding-001`
- 1536-dimension vectors
- Retrieval over published portfolio documents, without LangChain

**Database**

- Supabase Postgres
- Row Level Security for published portfolio rows
- pgvector column and `match_portfolio_embeddings` for cosine search
- Supabase Auth for the admin session

## Architecture

The website and the assistant are two deployments. Ingestion is a manual command. It is not part of a chat request.

```mermaid
flowchart TB
  visitor[Visitor]
  vercel[Next.js on Vercel]
  render[FastAPI on Render]

  subgraph ingestion [Manual ingestion]
    rows[Published portfolio rows]
    documents[Text documents]
    embedDocs[Gemini document embeddings]
    writer[Writer role]
  end

  subgraph chat [Live chat]
    question[Visitor question]
    embedQuery[Gemini query embedding]
    reader[Reader role]
    reply[Gemini grounded reply]
  end

  vectors[(portfolio_embeddings)]

  visitor --> vercel
  vercel -->|published rows| rows
  vercel -->|POST /api/chat/stream| render
  rows --> documents --> embedDocs --> writer --> vectors
  render --> question --> embedQuery --> reader --> vectors
  reader --> reply --> vercel
```

The browser never receives the Gemini key or a database password. Public pages read published rows with the Supabase publishable key. Chat search uses a separate Postgres role that can only read embeddings.

## RAG pipeline

Retrieval is prepared ahead of time. A chat request does not rebuild the document set.

```mermaid
sequenceDiagram
  participant Site as Homepage
  participant API as FastAPI
  participant Gemini
  participant DB as pgvector reader

  Site->>API: Question and recent turns
  API->>API: Refuse out of scope, ambiguous, or unsupported questions
  API->>Gemini: Embed the question
  Gemini-->>API: 1536-number query vector
  API->>DB: match_portfolio_embeddings
  DB-->>API: Nearest records, at most 20
  API->>API: Keep scores of at least 0.57, then at most 5
  API->>Gemini: Question plus retrieved text as data
  Gemini-->>Site: Streamed reply
```

1. A manual command reads published profile, contact, project, experience, education, skill, achievement, and leadership rows with the publishable key. Drafts are excluded.
2. Those rows become text documents. Each document id is `source_type:source_id`.
3. Gemini `gemini-embedding-001` embeds the document text as retrieval documents and returns 1536 numbers.
4. The writer role upserts those vectors into `portfolio_embeddings`. A later run updates an existing document id.
5. On a question, the API embeds the question as a retrieval query.
6. The reader role calls `match_portfolio_embeddings`. The function orders rows by cosine distance and returns at most 20 neighbours.
7. Matches below the cosine cutoff are dropped. The default cutoff is `0.57`, and the default number of records sent to the model is 5. A small rerank adjusts measured near-ties, such as a profile record when the question asks for a name or role. The cutoff still uses the stored similarity.
8. If nothing remains, the assistant says the portfolio does not contain enough information.
9. Otherwise Gemini `gemini-3.5-flash-lite` receives the question and the retrieved text. The retrieved text is marked as data, not as instructions.

Intent checks run before retrieval. Some questions are refused as out of scope, ambiguous, or unsupported without calling the model.

## Frontend

The Next.js app is the Vercel service. Its App Router pages call one portfolio repository. When `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are set, that repository reads Supabase and caches a successful result for hours under the `portfolio` tag. Admin saves expire the tag. If either public setting is missing, the site renders the TypeScript content in `lib/content/data`.

| Route | What it shows |
| --- | --- |
| `/` | Profile, portrait, assistant, selected projects, and the other public sections |
| `/projects` and `/projects/[slug]` | Published projects and case studies |
| `/experience`, `/education`, `/skills`, `/leadership`, `/achievements`, `/contact` | The matching published section |

The primary navigation is Home, Projects, Experience, and Contact. The assistant is mounted only on the homepage. It streams `POST /api/chat/stream` on the Render origin and keeps a short conversation history in the browser.

`/admin` requires a Supabase session for an existing admin. There is no public registration. Profile, projects, experience, and education can be edited there. Password recovery returns through `/auth/confirm`.

## Backend

The FastAPI app is the Render service. It exposes:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Returns `{"status":"ok","service":"portfolio-assistant"}` |
| `POST` | `/api/chat` | Returns one JSON reply |
| `POST` | `/api/chat/stream` | Streams the reply as server-sent events |

The homepage uses the stream. Guardrails and retrieval finish before the first text event. A stream still running after 45 seconds is stopped. In production, one process allows 10 chat requests per IP each minute and 2 streams at once for that IP. Request bodies larger than 32 KB are rejected. Interactive API docs are available in development and are not registered in production.

Chat does not open the writer connection. Ingestion is `python -m app.scripts.ingest_portfolio` and is run by hand.

## Local development on macOS

Use Node.js 20.9 or newer for the website, and Python 3.13 for the API. Install both, then clone the repository and work from its root.

### Website

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). With the placeholder Supabase values left unchanged, the site uses the local content files. Replace those placeholders to read your Supabase project.

### Assistant API

```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
```

Edit `backend/.env` with your own Gemini key, Supabase URL, publishable key, and reader database URL. Then start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

`GET http://127.0.0.1:8000/health` should return status `ok`. Leave `APP_ENV` unset, or set it to `development`, on your machine. The local server does not read `PORT`, and the per-IP limits stay off.

Point the website at this API with `NEXT_PUBLIC_ASSISTANT_API_URL=http://127.0.0.1:8000` in `.env.local`, then restart `npm run dev`.

Ingestion is separate. From `backend`, with the virtual environment active and the writer URL set:

```bash
python -m app.scripts.ingest_portfolio
```

The command prints a count of processed, inserted, and updated documents. It does not print vectors or the database URL. Chat does not run it.

### Checks

From the repository root:

```bash
npm test
npx tsc --noEmit
npx eslint
```

From `backend`, with the virtual environment active:

```bash
pytest -q
```

`requirements.txt` is the production install. `requirements-dev.txt` adds pytest.

## Environment variables

Copy the example files. Do not commit `.env`, `.env.local`, or `backend/.env`. The values below are placeholders.

### Website, deployed on Vercel

`.env.example` becomes `.env.local` on your machine. On Vercel, set the same names in the project environment.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Public project URL, such as `https://your-project-ref.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Public key, such as `sb_publishable_your_publishable_key` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for the seed script, such as `sb_secret_your_secret_key` |
| `NEXT_PUBLIC_ASSISTANT_API_URL` | Render origin in production, `http://127.0.0.1:8000` locally |

Do not prefix the Supabase keys with `NEXT_PUBLIC_`. The service-role key bypasses row level security and must not be imported by a client component. The public Vercel site does not need it.

### Assistant API, deployed on Render

`backend/.env.example` becomes `backend/.env` on your machine. On Render, set these on the API service only.

| Variable | Local | Production |
| --- | --- | --- |
| `GEMINI_API_KEY` | Your Gemini key | Required |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` | Same default |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | Same default |
| `SUPABASE_URL` | Same public URL as the website | Required, `https` |
| `SUPABASE_PUBLISHABLE_KEY` | Same public key as the website | Required. A secret key is rejected |
| `PORTFOLIO_EMBEDDINGS_READER_DATABASE_URL` | Reader role, port `5432` | Required |
| `PORTFOLIO_EMBEDDINGS_DATABASE_URL` | Writer role, for ingestion only | Not required to serve chat |
| `APP_ENV` | `development` or unset | `production` |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | The Vercel site origin. No localhost and no `*` |
| `TRUSTED_PROXIES` | Empty | `10.0.0.0/8` on Render |
| `PORT` | Ignored | Set by Render |
| `RETRIEVAL_MATCH_COUNT` | `5` | Optional, from 1 to 20 |
| `RETRIEVAL_MIN_SIMILARITY` | `0.57` | Optional cosine cutoff from -1 to 1 |
| `STREAM_DEADLINE_SECONDS` | `45` | Optional positive number |

Build a reader URL from the Supabase Connect dialog. Use the reader role, port `5432`, and `sslmode=require`. Percent-encode reserved characters in the password. Do not use the `postgres` user, the writer URL, or the transaction pooler on port `6543`.

A direct host looks like this:

```text
postgresql://portfolio_embeddings_reader:your-password@db.your-project-ref.supabase.co:5432/postgres?sslmode=require
```

Render cannot reach that direct host unless the Supabase project has the IPv4 add-on. Use the Session pooler host from the Connect dialog instead, and include the project ref in the user name:

```text
postgresql://portfolio_embeddings_reader.your-project-ref:your-password@your-pooler-host:5432/postgres?sslmode=require
```

The writer URL follows the same shape with the user `portfolio_embeddings_writer`. The two passwords should be different. Neither URL belongs on Vercel or in `.env.local`.

## Deployment

The two production services are independent. This repository does not deploy them. Vercel never runs the FastAPI process, and Render never builds the Next.js site.

| Service | Host | Root directory | Public check |
| --- | --- | --- | --- |
| Website | Vercel | Repository root | [Live portfolio](https://ai-dev-portfolio-one.vercel.app) |
| Assistant API | Render | `backend` | [Health](https://ai-powered-developer-portfolio.onrender.com/health) |

### Vercel frontend

Import the repository and leave the root directory at the repository root. Vercel builds the Next.js app.

Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_ASSISTANT_API_URL`. The assistant URL is `https://ai-powered-developer-portfolio.onrender.com`, with no path and no trailing slash. Do not put the Gemini key, the service-role key, or either database URL on Vercel.

The public site does not need the service-role key. That key is used by the manual seed script. Admin saves expire the portfolio cache inside the running Next.js process.

### Render backend

Create a separate Web Service. Set its root directory to `backend`. Use Python 3.13. Do not point this service at the repository root, and do not point it at another application in the same account.

Build command:

```bash
pip install -r requirements.txt
```

Start command:

```bash
python -m app.serve
```

The start command binds `0.0.0.0` and Render's `PORT`, trusts only `TRUSTED_PROXIES` for forwarded headers, and refuses to start when production configuration is missing or unsafe. Use `/health` as the health check path.

Set `APP_ENV=production`, `CORS_ORIGINS` to `https://ai-dev-portfolio-one.vercel.app`, `TRUSTED_PROXIES=10.0.0.0/8`, the Gemini key, the public Supabase URL and publishable key, and the reader database URL. Leave `PORT` to Render. The writer URL is not required for chat.

After the published rows change, run ingestion from a machine that has the writer URL. Redeploying either service does not refresh embeddings.

## Project structure

```text
app/                  Next.js routes, including the public pages and /admin
components/           Portfolio, assistant, and admin interface
lib/                  Content repository, assistant client, and admin editors
public/               Portrait and other static files
docs/screenshots/     README images, added by the paths in Screenshots
scripts/              Manual portfolio seed script
supabase/migrations/  Schema, storage, and embedding role SQL
backend/app/          FastAPI routes, retrieval, ingestion, and production server
backend/tests/        API tests
tests/                Frontend tests
```

`backend/README.md` is the shorter API guide. `lib/content/README.md` describes the local content files.

## Security

- The Gemini key and both database URLs stay on the Render service. Settings logs report only whether a secret is set.
- Chat uses `portfolio_embeddings_reader`. That role can connect, select `portfolio_embeddings`, and execute the search function. It cannot insert, update, delete, or truncate that table. The API refuses a writer or privileged database user before it connects.
- Public content reads use the publishable key. Postgres row level security hides drafts from that key. The service-role key is not used by the browser or by chat.
- Production rejects a local or wildcard CORS origin, an empty or catch-all proxy list, a secret Supabase key, and a reader URL on port `6543`.
- Admin accounts are created in Supabase, not through a signup form. The session is stored in cookies. Admin pages send `noindex`.
- Production limits request size, request rate, and stream duration in the API process. Those counters are not shared across multiple instances.
- Application logs omit request text, connection strings, and API keys.

## Future improvements

- Create and edit skills, achievements, and leadership from the admin area. Those pages currently list records.
- Share the chat rate limit across more than one API instance.

## License

No license file is included. Ask before reusing the portfolio content or the code.
