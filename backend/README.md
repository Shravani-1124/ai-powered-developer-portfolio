# Portfolio assistant API

This is the Python backend for the portfolio chatbot. `POST /api/chat` sends the visitor's question to OpenAI and returns the model's reply. It does not use LangChain, embeddings, or a vector database. The portfolio facts in the prompt are a temporary copy of the published site content. A later phase will replace that copy with retrieval from Supabase.

The Next.js site stays the website and the admin CMS. This process is separate and is the only place the OpenAI key lives.

## Run it locally

From the repository root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Open `backend/.env` and set `OPENAI_API_KEY` to a key from the OpenAI dashboard. Leave `OPENAI_MODEL` as `gpt-4o-mini`, or set another chat model. Then start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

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

If the key is missing, OpenAI cannot be reached, the request times out, or the model returns no text, the same fields come back with `status` set to `unavailable`, `reply` set to `null`, and a short `notice`. The notice does not include the exception or the API key.

Interactive request docs are at `http://127.0.0.1:8000/docs`.

## Tests

With the virtual environment active, from `backend`:

```bash
pytest
```

The tests use a fake OpenAI client. They do not call OpenAI and they do not need a real API key.

## Environment

`backend/.env` is gitignored. The example file lists `OPENAI_API_KEY`, `OPENAI_MODEL`, and `CORS_ORIGINS`. The key is read inside the Python process and is not returned by any route. Do not copy it into the Next.js `.env.local`, and do not prefix it with `NEXT_PUBLIC_`.

`CORS_ORIGINS` lists the browser addresses allowed to call this API. The Next.js dev server is `http://localhost:3000`. The chat window calls this API directly using `NEXT_PUBLIC_ASSISTANT_API_URL`, which is only the address, not a secret.

## Layout

- `app/main.py` builds the FastAPI application and attaches CORS.
- `app/config.py` reads environment variables.
- `app/api/chat.py` is the HTTP route. It validates the question and asks the chat service for a response.
- `app/schemas/chat.py` describes the JSON each route accepts and returns.
- `app/services/chat.py` turns a model reply or a failure into that JSON.
- `app/services/llm.py` calls the OpenAI SDK.
- `app/services/portfolio_context.py` holds the temporary portfolio notes the model is allowed to use.
