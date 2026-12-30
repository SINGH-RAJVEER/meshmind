import { currentDatabase } from "../database"
import { type db, retrievalChunks } from "@meshmind/database"
import { eq, sql } from "drizzle-orm"
import embeddingsManager from "../utils/embeddingsManager"
import { rerank } from "../utils/rerankManager"
import { chunkText, configuredStrategy } from "./chunking"
import { fuseRanks } from "./ranking"

export type Scope = { userId: string; conversationId: string }
type Source = Scope &
    ({ id: string; userMessage: string; botResponse: string } | { id: string; content: string })
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Chunk = { id: string; content: string }
export type Match = Chunk & { isUserMessage: boolean | null; documentName: string | null }

export const mode = process.env["RETRIEVAL_MODE"] || "hybrid"
if (!["keyword", "vector", "hybrid"].includes(mode)) throw new Error("Invalid RETRIEVAL_MODE")
export const rerankEnabled = process.env["RETRIEVAL_RERANK"] === "true"
const strategy = configuredStrategy()

function sourceRows(source: Source): (typeof retrievalChunks.$inferInsert)[] {
    const { id, userId, conversationId } = source
    const parts =
        "content" in source
            ? [{ documentId: id, text: source.content }]
            : [
                  { messageId: id, isUserMessage: true, text: source.userMessage },
                  { messageId: id, isUserMessage: false, text: source.botResponse },
              ]
    return parts.flatMap(({ text, ...part }) =>
        chunkText(text, strategy).map((content, chunkIndex) => ({
            ...part,
            userId,
            conversationId,
            content,
            chunkIndex,
            strategy,
        }))
    )
}

// New messages and documents are searchable before any provider calls.
export async function indexSource(tx: Transaction, source: Source) {
    const rows = sourceRows(source)
    const chunks: Chunk[] = []
    for (let i = 0; i < rows.length; i += 500) {
        chunks.push(
            ...(await tx
                .insert(retrievalChunks)
                .values(rows.slice(i, i + 500))
                .returning({ id: retrievalChunks.id, content: retrievalChunks.content }))
        )
    }
    return chunks
}

async function* batches<T extends { content: string }>(rows: T[]) {
    for (let i = 0; i < rows.length; i += 16) {
        const batch = rows.slice(i, i + 16)
        const vectors = await embeddingsManager.generateEmbeddings(batch.map((row) => row.content))
        yield batch.map((row, index) => ({
            ...row,
            embedding: vectors[index]!,
            embeddingModel: embeddingsManager.getEmbeddingModel(),
        }))
    }
}

// Prepare replacement vectors before deleting the old index. A failed backfill
// leaves the original chunks intact and holds no locks during network requests.
export async function reindex(source: Source) {
    const rows = sourceRows(source)
    const replacements: typeof rows = []
    if (mode === "keyword") replacements.push(...rows)
    else {
        for await (const batch of batches(rows)) replacements.push(...batch)
    }
    await currentDatabase().transaction(async (tx) => {
        const column = "content" in source ? retrievalChunks.documentId : retrievalChunks.messageId
        await tx.delete(retrievalChunks).where(eq(column, source.id))
        if (replacements.length) await tx.insert(retrievalChunks).values(replacements)
    })
}

// Updating only the newly inserted IDs prevents late responses restoring deleted content.
export async function embedChunks(chunks: Chunk[]) {
    if (mode === "keyword") return true
    try {
        for await (const batch of batches(chunks)) {
            const values = batch.map(
                ({ id, embedding }) => sql`(${id}::uuid, ${JSON.stringify(embedding)}::halfvec)`
            )
            await currentDatabase().execute(sql`
                UPDATE retrieval_chunks AS c
                SET embedding = v.embedding, embedding_model = ${embeddingsManager.getEmbeddingModel()}
                FROM (VALUES ${sql.join(values, sql`, `)}) AS v(id, embedding)
                WHERE c.id = v.id
            `)
        }
        return true
    } catch (error) {
        console.warn(
            "Chunk embedding failed. Text remains searchable.",
            error instanceof Error ? error.message : "Unknown error"
        )
        return false
    }
}

export async function search(
    { userId, conversationId }: Scope,
    query: string,
    recent: string[] = []
) {
    const prompt = query.slice(0, 8000).toWellFormed()
    const queryClient = currentDatabase().$client
    const select = queryClient`
        SELECT c.id, c.content, c.is_user_message AS "isUserMessage", d.name AS "documentName"
        FROM retrieval_chunks c
        LEFT JOIN documents d ON d.id = c.document_id AND d.user_id = c.user_id AND d.conversation_id = c.conversation_id
        WHERE c.user_id = ${userId} AND c.conversation_id = ${conversationId}
          AND (c.document_id IS NOT NULL OR c.message_id <> ALL(${recent}::uuid[]))
    `
    const keyword = async () => queryClient<Match[]>`
        WITH terms AS (
            SELECT string_agg(quote_literal(term), ' | ')::tsquery AS q
            FROM unnest(tsvector_to_array(to_tsvector('english', ${prompt}))) AS term
        )
        ${select} AND c.search @@ (SELECT q FROM terms)
        ORDER BY ts_rank_cd(c.search, (SELECT q FROM terms)) DESC, c.content, c.id LIMIT 30
    `
    let vectorFailed = false
    const vector = async () => {
        try {
            const [embedding] = await embeddingsManager.generateEmbeddings([prompt], 2500)
            if (!embedding) throw new Error("No query embedding")
            return await queryClient<Match[]>`
                ${select} AND c.embedding_model = ${embeddingsManager.getEmbeddingModel()}
                  AND vector_dims(c.embedding) = ${embedding.length}
                ORDER BY c.embedding <=> ${JSON.stringify(embedding)}::halfvec, c.content, c.id LIMIT 30
            `
        } catch (error) {
            vectorFailed = true
            console.warn(
                "Vector retrieval failed.",
                error instanceof Error ? error.message : "Unknown error"
            )
            return []
        }
    }
    const [lexical, semantic] = await Promise.all([
        mode === "vector" ? [] : keyword(),
        mode === "keyword" ? [] : vector(),
    ])
    const candidates = fuseRanks(lexical, semantic).slice(0, 25)
    let ranked = candidates
    let rerankFailed = false
    if (rerankEnabled && candidates.length > 1) {
        try {
            ranked = await rerank(prompt, candidates)
        } catch (error) {
            rerankFailed = true
            console.warn(
                "Reranking failed. Using original order.",
                error instanceof Error ? error.message : "Unknown error"
            )
        }
    }
    return { candidates, matches: ranked.slice(0, 4), vectorFailed, rerankFailed }
}
