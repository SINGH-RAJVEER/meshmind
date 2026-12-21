# Project Structure

MeshMind is organized as an LLM-agnostic chat platform with a web client, an authenticated API, and shared database tooling.

The repository is a Bun workspace. Root `dev`, `build`, `type-check`, and `clean` scripts use `bun run --filter` to run the matching script in each package. Linting, formatting, and tests run once from the root. Workspace packages export their TypeScript source, so they need no build step.

TypeScript compiler defaults live in the root `tsconfig.json`. App and package TypeScript configs extend it and keep only their local JSX, library, and type settings. The shared config owns strictness, bundler-style resolution defaults, and additional safety checks such as unchecked indexed access and side-effect import validation.

Local dev preview is managed by Nix devenv. `just dev` starts PostgreSQL 18 with pgvector, applies versioned Drizzle migrations, and runs the API and web app through the processes defined in `devenv.nix`.

## Applications

### `apps/api`

- `src/main.ts` - Hono server bootstrap and health endpoint
- `src/auth.ts` - Better Auth configuration backed by Drizzle
- `src/routes/auth.ts` - auth route mounting and profile endpoint
- `src/routes/chat.ts` - chat streaming, history, and conversation deletion
- `src/routes/documents.ts` - authenticated attachment upload, listing and removal
- `src/services/modelCatalog.ts` - OpenRouter catalog cache and chat eligibility
- `src/services/chunking.ts` - whole, fixed and Markdown strategies
- `src/services/ranking.ts` - reciprocal rank fusion and provider result validation
- `src/utils/rerankManager.ts` - optional OpenRouter reranking
- `src/scripts/evaluateRetrieval.ts` - isolated retrieval benchmarks
- `src/middleware/auth.ts` - authenticated user middleware
- `src/services/embeddingsService.ts` - hybrid search and source indexing
- `src/services/conversationContextService.ts` - context budgeting, semantic retrieval, and rolling summary compaction
- `src/scripts/backfillEmbeddings.ts` - idempotent embedding regeneration
- `src/utils/openRouterManager.ts` - OpenRouter chat completion streaming helper
- `src/utils/embeddingsManager.ts` - OpenAI-compatible embedding generation helper

### `apps/web`

- `src/components` - UI screens and reusable primitives
- `src/components/AuthScreen.tsx` - shared sign-in and registration forms with password visibility controls
- `src/components/Dashboard.tsx` - responsive chat, suggested prompts, streamed Markdown, copy controls and a multiline composer
- `src/components/ChatNavigation.tsx` - desktop sidebar and mobile drawer with conversation summaries and search across loaded messages
- `src/components/Brand.tsx` - MeshMind wordmark, ribbon and loading state. DM Sans and Fraunces ship with the web build.
- `src/components/ModelExplorer.tsx` and `ModelDetails.tsx` - searchable OpenRouter catalog, browser-local favorites, and chat model selection
- `src/components/PublisherMark.tsx` - local publisher logos, shared aliases and fallback icons for new publishers
- `src/components/Attachments.tsx` - conversation file controls
- `src/components/ui/sidebar.tsx` - collapsible sidebar layout primitive with a rail-mounted expansion control
- `src/hooks` - auth and chat hooks
- `src/store` - client state
- `src/api` - frontend API clients
- frontend UI uses Solid-specific packages, including `@solidjs/router` and `lucide-solid`

## Packages

### `packages/database`

Drizzle owns the PostgreSQL schema and connection layer.

- `src/schema.ts` - Drizzle table definitions for auth, chat, and embeddings
- `src/connection.ts` - shared PostgreSQL client and health helpers
- `src/index.ts` - public exports for the API
- `drizzle.config.ts` - Drizzle Kit configuration

### `packages/types`

- shared prompt and API-related types

## Database tables

MeshMind stores server-side application data in PostgreSQL:

- `users`
- `accounts`
- `sessions`
- `verification`
- `conversations`
- `messages`
- `documents`
- `retrieval_chunks`

## Performance notes

- Drizzle indexes are defined in `packages/database/src/schema.ts`
- `retrieval_chunks` uses a GIN index for English full-text search and exact pgvector cosine ranking within a conversation
- chat context combines persistent summaries, relational recent turns, and ownership-scoped semantic matches

## Code quality

Bun provides the type checker, linter, and formatter. Lint and format options live in the root `bunfig.toml`. See [BUN_TOOLCHAIN.md](./BUN_TOOLCHAIN.md).

```bash
bun run lint
bun run format
bun test
```

Bun tests cover chunking, ranking, retrieval metrics, compaction planning, embedding response validation, system-prompt context isolation, and fragmented SSE parsing.

## Build and development

```bash
bun run dev
bun run build
bun run type-check
bun run lint
bun run format
bun run clean
```

Use `just dev` for the full local preview with PostgreSQL and pgvector managed by devenv.

## Environment variables

Core database variables:

```env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=meshmind
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password
```

Related setup guides:

- [BUN_TOOLCHAIN.md](./BUN_TOOLCHAIN.md)
- [AUTHENTICATION.md](./AUTHENTICATION.md)
- [NIX_DEVENV.md](./NIX_DEVENV.md)
- [VECTOR_EMBEDDINGS.md](./VECTOR_EMBEDDINGS.md)
