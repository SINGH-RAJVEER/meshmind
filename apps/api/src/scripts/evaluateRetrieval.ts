import {
    closeConnection,
    conversations,
    db,
    documents,
    queryClient,
    users,
} from "@meshmind/database"
import { eq } from "drizzle-orm"
import { configuredStrategy } from "../services/chunking"
import embeddingsManager from "../utils/embeddingsManager"
import { rerankModel } from "../utils/rerankManager"
import { corpus, questions } from "./retrievalFixtures"
import { score } from "./retrievalMetrics"

if (!process.argv.includes("--live")) {
    process.env["RETRIEVAL_MODE"] = "keyword"
    process.env["RETRIEVAL_RERANK"] = "false"
}
const { embedChunks, indexSource, mode, rerankEnabled, search } =
    await import("../services/embeddingsService")
const userId = crypto.randomUUID()
const conversationId = crypto.randomUUID()
const scope = { userId, conversationId }
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
let seeded = false
try {
    const [row] = await queryClient`SELECT current_database() AS name`
    if (row?.["name"] !== "meshmind_eval") throw new Error("Evaluation requires meshmind_eval")
    const chunks = await db.transaction(async (tx) => {
        await tx.insert(users).values({ id: userId, email: `${userId}@example.invalid` })
        await tx.insert(conversations).values({ id: conversationId, userId })
        const rows = await tx
            .insert(documents)
            .values(corpus.map((content, i) => ({ ...scope, content, name: `fixture-${i}.md` })))
            .returning()
        const results = []
        for (const doc of rows) results.push(...(await indexSource(tx, doc)))
        return results
    })
    seeded = true
    if (!(await embedChunks(chunks))) throw new Error("Evaluation requires complete indexing")
    const samples = []
    for (const { query, evidence, kind } of questions) {
        const start = performance.now()
        const { candidates, matches, vectorFailed, rerankFailed } = await search(scope, query)
        const ms = performance.now() - start
        if (vectorFailed || rerankFailed)
            throw new Error("Provider fallback would invalidate evaluation")
        const tokens = matches.reduce((sum, m) => sum + Math.ceil(m.content.length / 4), 0)
        samples.push({ kind, ms, tokens, ...score(evidence, candidates, matches) })
    }
    const latency = samples.map((s) => s.ms).sort((a, b) => a - b)
    const answered = samples.filter((s) => s.recall20 !== undefined)
    const metrics = (group: typeof answered) => ({
        recall20: mean(group.map((s) => s.recall20!)),
        ndcg4: mean(group.map((s) => s.ndcg4!)),
        mrr4: mean(group.map((s) => s.mrr4!)),
    })
    console.log(
        JSON.stringify(
            {
                strategy: configuredStrategy(),
                mode,
                rerankEnabled,
                embeddingModel: mode === "keyword" ? null : embeddingsManager.getEmbeddingModel(),
                rerankModel: rerankEnabled ? rerankModel : null,
                queries: samples.length,
                chunks: chunks.length,
                ...metrics(answered),
                byKind: Object.fromEntries(
                    ["exact", "paraphrase", "multi"].map((kind) => [
                        kind,
                        metrics(answered.filter((s) => s.kind === kind)),
                    ])
                ),
                absentFalsePositiveRate: mean(
                    samples.flatMap((s) => (s.falsePositive === undefined ? [] : [s.falsePositive]))
                ),
                p95Ms: latency[Math.ceil(latency.length * 0.95) - 1],
                meanExcerptTokens: mean(samples.map((s) => s.tokens)),
            },
            null,
            4
        )
    )
} finally {
    try {
        if (seeded) await db.delete(users).where(eq(users.id, userId))
    } finally {
        await closeConnection()
    }
}
