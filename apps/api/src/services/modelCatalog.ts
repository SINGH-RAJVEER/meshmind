import type { CatalogModel, ModelCatalog } from "@meshmind/types"
import { resolveOpenRouterBaseUrl, resolveOpenRouterModel } from "../utils/openRouterManager"

interface OpenRouterModel {
    id: string
    name?: string
    description?: string
    created?: number
    context_length?: number
    architecture?: { input_modalities?: string[]; output_modalities?: string[] }
    supported_parameters?: string[]
    endpoints?: string[]
    pricing?: { prompt?: string; completion?: string; request?: string }
}

const price = (rate?: string) =>
    rate?.trim() && Number.isFinite(Number(rate)) && Number(rate) >= 0 ? Number(rate) : null

export function catalogModel(
    row: OpenRouterModel,
    defaultModel: string,
    allowPaid: boolean
): CatalogModel {
    const inputs = row.architecture?.input_modalities ?? []
    const outputs = row.architecture?.output_modalities ?? []
    const chat =
        inputs.includes("text") &&
        outputs.includes("text") &&
        (!row.endpoints || row.endpoints.some((path) => path.endsWith("/chat/completions")))
    const free =
        (row.id.endsWith(":free") || row.id === "openrouter/free") &&
        price(row.pricing?.prompt) === 0 &&
        price(row.pricing?.completion) === 0 &&
        Object.values(row.pricing ?? {}).every((value) => Number(value) === 0)
    const [provider] = row.id.replace(/^~/, "").split("/")
    return {
        id: row.id,
        name: row.name || row.id,
        provider: provider || row.id,
        description: row.description ?? "",
        created: row.created ?? 0,
        context: row.context_length ?? 0,
        inputs,
        outputs,
        parameters: row.supported_parameters ?? [],
        inputPrice: price(row.pricing?.prompt),
        outputPrice: price(row.pricing?.completion),
        requestPrice: price(row.pricing?.request),
        free,
        chat: !chat
            ? "incompatible"
            : free || allowPaid || row.id === defaultModel
              ? "available"
              : "restricted",
    }
}

const ttl = 5 * 60_000
let cache: ModelCatalog | undefined
let pending: Promise<ModelCatalog> | undefined

async function loadCatalog(): Promise<ModelCatalog> {
    const response = await fetch(`${resolveOpenRouterBaseUrl()}/models?output_modalities=all`, {
        signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`OpenRouter catalog returned ${response.status}`)
    const { data } = (await response.json()) as { data: OpenRouterModel[] }
    if (!Array.isArray(data) || !data.length) throw new Error("Empty OpenRouter catalog")
    const defaultModel = resolveOpenRouterModel()
    const allowPaid = process.env["OPENROUTER_ALLOW_PAID_MODELS"] === "true"
    const models = data.map((row) => catalogModel(row, defaultModel, allowPaid))
    cache = { models, defaultModel, fetchedAt: Date.now(), stale: false }
    return cache
}

export function getCatalog(): Promise<ModelCatalog> {
    if (cache && Date.now() - cache.fetchedAt < ttl) return Promise.resolve(cache)
    pending ??= loadCatalog()
        .catch((error) => {
            console.warn("OpenRouter catalog unavailable", error)
            if (cache) return { ...cache, stale: true }
            throw error
        })
        .finally(() => {
            pending = undefined
        })
    return pending
}
