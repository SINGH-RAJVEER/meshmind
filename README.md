# MeshMind - Universal LLM Chat Interface

MeshMind is an LLM-agnostic AI chat application built as a Bun monorepo. It connects to chat and embedding models through OpenRouter's OpenAI-compatible API, while PostgreSQL, Drizzle, and pgvector handle persistence and semantic retrieval.

## Stack

- API: Hono + Better Auth + Drizzle ORM + OpenAI-compatible LLM routing
- Web: SolidJS + Vite
- Database: PostgreSQL 18 + pgvector
- Tooling: Bun 1.5 for packages, tests, type checking, linting, formatting, and ahead-of-time compilation

## Workspace layout

- `apps/api` - Hono API and auth endpoints
- `apps/web` - SolidJS frontend for authenticated AI chat
- `packages/database` - Drizzle schema, PostgreSQL connection, database utilities
- `packages/types` - shared TypeScript types
- `docs` - setup and architecture notes

The web frontend is implemented with React and Vite.

## Features

- Browse the full [OpenRouter model catalog](docs/OPENROUTER_SETUP.md#model-explorer), compare pricing and context windows, save favorites, and choose a chat model.
- Search recent chats, attach Markdown or text files, and copy streamed replies. On desktop, press Enter to send or Shift+Enter for a new line. On phones, use the send button.
- Use [passkeys](docs/AUTHENTICATION.md) for sign-in. The standalone Bun app retains password and OAuth flows. The [Workers and Pages setup](docs/CLOUDFLARE.md) uses Cloudflare Email Sending on Workers Paid for public email sign-in and connects to external PostgreSQL.
- Search earlier messages and attached text or Markdown files using keyword and vector search with optional reranking.
- Context Compaction: long conversations are condensed into persistent semantic memory while raw messages remain available.
- Local Dev Stack: Nix devenv starts PostgreSQL, applies migrations, and runs the API and web app.

## Database model

PostgreSQL stores server-side application data:

- `users`
- `accounts`
- `sessions`
- `verification`
- `passkeys`
- `auth_rate_limits`
- `conversations`
- `messages`
- `documents`
- `retrieval_chunks`

`retrieval_chunks` stores indexed text and optional pgvector embeddings scoped to a user and conversation.

## Prerequisites

- Bun 1.5 or newer
- Nix devenv for the full local stack
- OpenRouter API key

## Local setup

1. Install dependencies:

    ```bash
    bun install
    ```

2. Copy the environment template and fill in secrets:

    ```bash
    cp .env.example .env
    ```

3. Start the full local dev preview:

    ```bash
    just dev
    ```

    This starts PostgreSQL with pgvector, applies the Drizzle schema, and runs the API and web app.

4. For manual database changes, apply the Drizzle migrations:

    ```bash
    bun run --filter=@meshmind/database db:migrate
    ```

5. Start the apps without the devenv-managed database:

    ```bash
    bun run dev
    ```

## Useful commands

```bash
just install
just dev
just build
just type-check
just lint
just format
just db-migrate
bun test
```

## Environment notes

Important backend variables:

- `POSTGRES_HOST`
- `POSTGRES_PORT`
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `BETTER_AUTH_SECRET`
- `OPENROUTER_API_KEY`
- `OPENROUTER_MODEL`
- `OPENROUTER_COMPACTION_MODEL`
- `OPENROUTER_EMBEDDING_MODEL`
- `OPENROUTER_BASE_URL`
- `CHAT_COMPACTION_THRESHOLD_TOKENS`
- `CHAT_COMPACTION_RETAIN_TOKENS`
- `CHAT_COMPACTION_BATCH_TOKENS`
- `CHAT_MAX_INPUT_TOKENS`

If `OPENROUTER_BASE_URL` is omitted, the API defaults to `https://openrouter.ai/api/v1`.

## Documentation

- [Project Structure](docs/PROJECT_STRUCTURE.md) - Architecture, scripts, and services
- [Bun Toolchain](docs/BUN_TOOLCHAIN.md) - Checks, formatting, and compiled API builds
- [Nix Devenv](docs/NIX_DEVENV.md) - Local development stack
- [OpenRouter Setup](docs/OPENROUTER_SETUP.md) - model provider configuration and environment setup
- [Authentication](docs/AUTHENTICATION.md) - Auth system, OAuth, and API endpoints
- [Hybrid Retrieval](docs/VECTOR_EMBEDDINGS.md) - Chunking, attachments, search and retrieval evaluation
- [Chat Compaction](docs/CHAT_COMPACTION.md) - Rolling semantic memory for long conversations

## License

MeshMind is open-source under the [MIT License](LICENSE).
