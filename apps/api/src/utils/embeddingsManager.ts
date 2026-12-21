import OpenAI from "openai"

const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
const DEFAULT_OPENROUTER_EMBEDDING_MODEL = "nvidia/nemotron-3.5-embed-1b:free"
const EMBEDDING_REQUEST_TIMEOUT_MS = 15_000

const stripTrailingSlash = (value: string) => value.replace(/\/+$/, "")

export const resolveOpenRouterBaseUrl = () => {
    const configuredValue = process.env["OPENROUTER_BASE_URL"]?.trim()

    if (configuredValue) {
        return stripTrailingSlash(configuredValue)
    }

    return DEFAULT_OPENROUTER_BASE_URL
}

const resolveOpenRouterHeaders = () => {
    const siteUrl = process.env["OPENROUTER_SITE_URL"] || process.env["FRONTEND_URL"]
    const appTitle = process.env["OPENROUTER_APP_TITLE"] || "MeshMind"

    return {
        ...(siteUrl ? { "HTTP-Referer": siteUrl } : {}),
        "X-OpenRouter-Title": appTitle,
        "User-Agent": "meshmind-embeddings/1.0",
    }
}

const resolveOpenRouterApiKey = () => {
    return process.env["OPENROUTER_API_KEY"] || "missing-openrouter-api-key"
}

const toErrorMessage = (err: unknown, baseURL: string) => {
    if (err && typeof err === "object" && "status" in err && err.status === 404) {
        return `OpenRouter embedding endpoint returned 404. Check OPENROUTER_BASE_URL (current: ${baseURL}) and confirm the selected embedding model is available.`
    }

    if (err instanceof Error) {
        return err.message
    }

    return "Unknown embeddings error"
}

export const validateEmbeddingBatch = (
    embeddings: number[][],
    expectedCount: number,
    dimensions: number = embeddings[0]?.length ?? 0
): number[][] => {
    if (embeddings.length !== expectedCount) {
        throw new Error(`Expected ${expectedCount} embeddings but received ${embeddings.length}`)
    }

    for (const embedding of embeddings) {
        if (
            !dimensions ||
            embedding.length !== dimensions ||
            embedding.some((value) => !Number.isFinite(value))
        ) {
            throw new Error(`Embedding response must contain ${dimensions} finite values`)
        }
    }

    return embeddings
}

class EmbeddingsManager {
    private client: OpenAI
    private embeddingModel: string
    private dimensions?: number
    private baseURL = resolveOpenRouterBaseUrl()

    constructor() {
        const configured = process.env["OPENROUTER_EMBEDDING_DIMENSIONS"]?.trim()
        if (configured) {
            this.dimensions = Number(configured)
            if (
                !Number.isInteger(this.dimensions) ||
                this.dimensions < 1 ||
                this.dimensions > 16000
            ) {
                throw new Error(
                    "OPENROUTER_EMBEDDING_DIMENSIONS must be an integer between 1 and 16000"
                )
            }
        }
        this.embeddingModel =
            process.env["OPENROUTER_EMBEDDING_MODEL"] || DEFAULT_OPENROUTER_EMBEDDING_MODEL
        this.client = new OpenAI({
            apiKey: resolveOpenRouterApiKey(),
            baseURL: this.baseURL,
            defaultHeaders: resolveOpenRouterHeaders(),
            maxRetries: 0,
            timeout: EMBEDDING_REQUEST_TIMEOUT_MS,
        })
    }

    async generateEmbeddings(
        texts: string[],
        timeout = EMBEDDING_REQUEST_TIMEOUT_MS
    ): Promise<number[][]> {
        if (!process.env["OPENROUTER_API_KEY"]) throw new Error("Missing OpenRouter key")
        try {
            const response = await this.client.embeddings.create(
                {
                    model: this.embeddingModel,
                    input: texts,
                    dimensions: this.dimensions,
                    encoding_format: "float",
                },
                { timeout }
            )
            const embeddings = response.data
                .sort((a, b) => a.index - b.index)
                .map((item, index) => {
                    if (item.index !== index) throw new Error("Invalid embedding index")
                    return item.embedding
                })
            return validateEmbeddingBatch(embeddings, texts.length, this.dimensions)
        } catch (err) {
            throw new Error(toErrorMessage(err, this.baseURL), { cause: err })
        }
    }

    getEmbeddingModel() {
        return this.embeddingModel
    }
}

export default new EmbeddingsManager()
