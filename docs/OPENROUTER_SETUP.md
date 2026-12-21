# OpenRouter Setup Guide

MeshMind routes chat and embedding requests through OpenRouter's OpenAI-compatible API.

This guide matches the variables defined in [.env.example](../.env.example).

## Variables used by the API

Chat requests use:

```env
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free
OPENROUTER_ALLOW_PAID_MODELS=false
OPENROUTER_COMPACTION_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free
OPENROUTER_SITE_URL=http://localhost:5173
OPENROUTER_APP_TITLE=MeshMind
```

The default chat model is `nvidia/nemotron-3-ultra-550b-a55b:free`. It was selected from OpenRouter's live model catalog because it is a free text model with a 1M token context window and the strongest listed intelligence benchmark among the current free text-chat candidates that expose benchmark metadata.

Embedding requests use:

```env
OPENROUTER_EMBEDDING_MODEL=nvidia/nemotron-3.5-embed-1b:free
OPENROUTER_EMBEDDING_DIMENSIONS=
```

Leave dimensions empty to use the provider output size. MeshMind stores variable-width `halfvec` embeddings and compares only vectors with the same model and dimensions.

Run the [retrieval backfill](VECTOR_EMBEDDINGS.md) when changing the model or dimensions. That guide also covers optional reranking and offline evaluation.

Compaction limits use:

```env
CHAT_COMPACTION_THRESHOLD_TOKENS=6000
CHAT_COMPACTION_RETAIN_TOKENS=2000
CHAT_COMPACTION_BATCH_TOKENS=12000
CHAT_MAX_INPUT_TOKENS=12000
```

Database and server variables remain:

```env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=meshmind
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_secure_postgres_password
PORT=8000
BACKEND_URL=http://localhost:8000
FRONTEND_URL=http://localhost:5173
```

## Model explorer

Publisher marks come from the [OpenRouter catalog](https://openrouter.ai/models) and its publisher pages, including the favicons those pages use. The web build serves the SVG and PNG files in `apps/web/src/assets/providers` locally. A few publishers share the same mark, including Meta and Meta Llama. For a new publisher the browser tries OpenRouter’s brand SVG using the publisher slug and falls back to initials. To bundle a new icon, add a matching lowercase `slug.svg` or `slug.png` to that directory. Shared marks are mapped in `PublisherMark.tsx`.

Open **Model explorer** from the dashboard sidebar or the model selector in the composer. Search by name, model ID, input type, or supported parameter. Filter by provider and output, or choose **Available for chat**. Starred models are stored in this browser for your signed-in account. The detail view shows the exact ID, listed token prices in USD, context window, and inputs and outputs. A dash means the catalog lacks a usable rate or limit. Check OpenRouter for additional charges such as media pricing.

**Use in chat** selects a model for subsequent messages across conversations in the current dashboard. **Use default** or reloading returns to `OPENROUTER_MODEL`. Embeddings, reranking, and compaction keep their own server settings.

The authenticated `GET /models` route requests `/models?output_modalities=all` from OpenRouter without sending a key. The API caches results for five minutes. During an outage it can display the last successful result. Chat with the configured default continues without a catalog lookup. Other `POST /chat` requests must supply a `model` ID allowed by the current catalog. A listing does not guarantee provider uptime or account access.

By default the API accepts the configured model and free OpenRouter chat variants with zero listed rates. Set `OPENROUTER_ALLOW_PAID_MODELS=true` only if all signed-in users may charge paid and variable-rate text chat to the server key. Restart the API after changing this setting.

## How MeshMind uses OpenRouter

- [apps/api/src/utils/openRouterManager.ts](../apps/api/src/utils/openRouterManager.ts) sends chat completion requests to OpenRouter.
- [apps/api/src/utils/embeddingsManager.ts](../apps/api/src/utils/embeddingsManager.ts) sends embedding requests to OpenRouter.
- The OpenAI SDK points at `https://openrouter.ai/api/v1` by default.
- `HTTP-Referer` and `X-OpenRouter-Title` are sent when `OPENROUTER_SITE_URL` and `OPENROUTER_APP_TITLE` are configured.
- The `/chat` route streams chunks to the browser as they arrive.

## Streaming verification

Verify chat streaming:

```bash
curl -N https://openrouter.ai/api/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \
  -H "HTTP-Referer: ${OPENROUTER_SITE_URL:-http://localhost:5173}" \
  -H "X-OpenRouter-Title: ${OPENROUTER_APP_TITLE:-MeshMind}" \
  -d '{
    "model": "nvidia/nemotron-3-ultra-550b-a55b:free",
    "messages": [
      {"role": "system", "content": "Be concise."},
      {"role": "user", "content": "Say hello in one sentence."}
    ],
    "stream": true
  }'
```

Verify embeddings:

```bash
curl -X POST https://openrouter.ai/api/v1/embeddings \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \
  -d '{
    "model": "nvidia/nemotron-3.5-embed-1b:free",
    "input": "test",
    "encoding_format": "float"
  }'
```

## Running the app

```bash
bun install
just dev
```

## Notes

- Only variable names from [.env.example](../.env.example) are referenced here.
- If embeddings fail, chat continues with keyword matches in hybrid mode, the persisted summary and recent turns.
- OpenRouter free model availability and limits can change. Check OpenRouter's model catalog before changing the default model.
