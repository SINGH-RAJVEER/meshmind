# Vector Embeddings

MeshMind stores semantic embeddings in PostgreSQL using pgvector. There is no secondary document database.

## Storage model

Relational chat data:

- `conversations`
- `messages`

Semantic retrieval data:

- `message_embeddings`

Each `messages` row can have two embedding rows:

- one for the user message
- one for the assistant reply

## Environment

```env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=meshmind
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password

OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_EMBEDDING_MODEL=openai/text-embedding-3-small
OPENROUTER_EMBEDDING_DIMENSIONS=768
```

For local development, keep `POSTGRES_HOST=localhost`.

For local development, keep `OPENROUTER_EMBEDDING_DIMENSIONS=768` unless you also update the `message_embeddings.embedding vector(768)` column.

## Table shape

`message_embeddings` contains:

- `message_id`
- `conversation_id`
- `user_id`
- `content`
- `is_user_message`
- `embedding vector(768)`
- `created_at`

It also has:

- a unique constraint on `message_id + is_user_message`
- lookup indexes for `user_id`, `conversation_id`, and `created_at`
- an HNSW cosine index for vector search

## Query flow

1. Store the chat message in `messages`
2. Generate embeddings for the user and assistant text
3. Upsert both vectors into `message_embeddings`
4. On the next prompt, combine:
   - recent relational message history
   - semantically similar embedding matches

## Behavior

- Embedding writes are asynchronous
- Vector lookup failure falls back to chronological PostgreSQL history
- Deleting a conversation cascades through messages and embeddings

## Useful commands

```bash
bun run --filter=@meshmind/database db:push
```

## Manual verification

```sql
SELECT COUNT(*) FROM message_embeddings;

SELECT conversation_id, is_user_message, created_at
FROM message_embeddings
ORDER BY created_at DESC
LIMIT 10;
```
