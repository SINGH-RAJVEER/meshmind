# Conversation and document retrieval

MeshMind searches older chat turns and files attached to the active conversation. PostgreSQL 18 stores the source text, a full-text index and optional pgvector embeddings. Every search filters by the authenticated user and conversation before ranking.

## Attach files

Use the paperclip beside the message field to attach a nonempty UTF-8 `.txt` or `.md` file up to 256 KiB. Attaching the first file in a blank chat creates a conversation. Use the remove button next to a filename to delete the original and its chunks. Deleting a conversation removes its files too. Previous chat replies and summaries can still contain text quoted from a removed file.

The authenticated API accepts multipart `POST /documents` with a `file` and an optional `conversationId`. Use `GET /documents/:conversationId` to list file metadata and `DELETE /documents/:id` to remove a file.

In hybrid and vector modes, indexing sends text to the configured embedding provider. Reranking, when enabled, sends the query and candidate text to the reranker. Chat requests can include selected excerpts in all modes. Attach only files you want processed this way.

## Configure the index

```env
RETRIEVAL_STRATEGY=markdown
RETRIEVAL_MODE=hybrid
RETRIEVAL_RERANK=false
OPENROUTER_EMBEDDING_MODEL=nvidia/nemotron-3.5-embed-1b:free
OPENROUTER_EMBEDDING_DIMENSIONS=
OPENROUTER_RERANK_MODEL=nvidia/nemotron-3.5-rerank-8b:free
```

- `markdown` splits on headings and groups paragraphs and fenced code blocks up to 1,600 UTF-16 code units, approximately 400 tokens. Oversized blocks use overlapping windows. Excessively fragmented files fall back to windows to bound provider requests.
- `fixed` uses 1,600-unit windows with 200 units of overlap.
- `whole` keeps only the first 8,000 units of each file or message side for baseline comparisons.

Each turn has separate user and assistant chunks. A document has its own ordered chunks. Text and its source commit together. Background embedding requests use batches of up to 16 chunks. If generation fails or the server stops, text remains available for keyword search. Empty dimensions select the provider's native output size. Set a positive dimension only for providers that support it.

## Search and fallback

1. Reserve space for the summary, current question and recent complete turns. Skip retrieval when all turns fit and there are no documents. Exclude those recent turns in both SQL queries.
2. In `hybrid` mode, run both searches concurrently. The keyword query joins English search terms with OR and ranks up to 30 matches using a GIN-indexed `tsvector`. The vector query ranks up to 30 compatible embeddings by exact cosine distance within the conversation. It filters by model and dimensions. The variable-width `halfvec` column permits model changes without rebuilding the schema. Exact search cost grows with conversation size.
3. Merge ranks using reciprocal rank fusion with k = 60. A failed query embedding or 2.5-second timeout leaves the keyword list. Set `RETRIEVAL_MODE=keyword` to skip embeddings or `vector` for vector-only comparisons.
4. With `RETRIEVAL_RERANK=true`, send up to 25 candidates to [OpenRouter rerank](https://openrouter.ai/docs/api/api-reference/rerank/create-rerank). Keep the fused order on timeout after 1.5 seconds, invalid output or provider error. Reranking is off by default.
5. Include up to four matching excerpts that fit the remaining token estimate. The system prompt treats these as untrusted history. There is no calibrated relevance cutoff. Unanswerable questions may retrieve unrelated passages.

## Migration and backfill

```bash
just db-migrate
bun run --filter=@meshmind/api embeddings:backfill
```

Migration `0003` replaces `message_embeddings` with `retrieval_chunks`, copies existing vectors and adds text for missing message sides. It preserves the full transcript. Use migrations for existing databases so the data copy runs. Backfill reprocesses all messages and documents after a model, dimension or strategy change. It can incur provider charges. Each source is replaced atomically after its embeddings are prepared. An error stops the run and leaves the failing source unchanged. In keyword mode the replacement contains text only and removes previous vectors.

```sql
SELECT strategy, embedding_model, vector_dims(embedding), count(*)
FROM retrieval_chunks
GROUP BY 1, 2, 3;
```

## Evaluate retrieval

Create a separate database on your development PostgreSQL server. Use the same connection settings as the API.

```bash
createdb -h localhost -U postgres meshmind_eval
POSTGRES_DB=meshmind_eval bun run --filter=@meshmind/database db:migrate
bun run retrieval:eval
RETRIEVAL_STRATEGY=fixed bun run retrieval:eval
RETRIEVAL_STRATEGY=whole bun run retrieval:eval
```

The default evaluation uses only local keyword search. The runner verifies the database name, inserts 36 synthetic documents in a new conversation, runs 60 queries and removes its temporary user and data. Eighteen questions each cover exact terms, paraphrases and two-part requests. Six have no answer. Evidence labels are text spans shared across strategies.

To test provider-backed retrieval, supply a working key and opt in explicitly. These runs send synthetic text to the provider and may consume credits or hit rate limits. A failed provider call invalidates the run.

```bash
RETRIEVAL_MODE=vector bun run retrieval:eval --live
RETRIEVAL_MODE=hybrid bun run retrieval:eval --live
RETRIEVAL_MODE=hybrid RETRIEVAL_RERANK=true bun run retrieval:eval --live
```

The JSON report includes candidate recall@20, final nDCG@4 and MRR@4 for answerable questions, the share of unanswerable questions returning any result, p95 search latency in milliseconds and the mean estimated tokens in returned excerpts before chat budgeting. Compare the same corpus and model settings before enabling reranking. The synthetic results do not predict production quality.
