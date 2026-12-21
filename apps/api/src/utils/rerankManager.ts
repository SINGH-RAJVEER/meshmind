import { applyRerank } from "../services/ranking"
import { resolveOpenRouterBaseUrl } from "./embeddingsManager"

export const rerankModel =
    process.env["OPENROUTER_RERANK_MODEL"] || "nvidia/nemotron-3.5-rerank-8b:free"

export async function rerank<T extends { content: string }>(query: string, candidates: T[]) {
    const key = process.env["OPENROUTER_API_KEY"]
    if (!key) throw new Error("Missing OpenRouter key")
    const response = await fetch(`${resolveOpenRouterBaseUrl()}/rerank`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(1500),
        body: JSON.stringify({
            model: rerankModel,
            query,
            documents: candidates.map((item) => item.content),
            top_n: Math.min(4, candidates.length),
        }),
    })
    if (!response.ok) throw new Error(`Rerank returned HTTP ${response.status}`)
    const body = (await response.json()) as {
        results: { index: number; relevance_score: number }[]
    }
    return applyRerank(candidates, body.results)
}
