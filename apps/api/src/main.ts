import embeddingsManager from "./utils/embeddingsManager"
import { healthCheck } from "@meshmind/database"
import { Hono } from "hono"
import { cors } from "hono/cors"
import { logger } from "hono/logger"
import { ALLOWED_FRONTEND_ORIGINS, isAllowedFrontendOrigin } from "./config"
import { getCurrentUser } from "./middleware/auth"
import { authRouter } from "./routes/auth"
import { chatbotRouter } from "./routes/chat"
import { documentRouter } from "./routes/documents"
import { getCatalog } from "./services/modelCatalog"
import { resolveOpenRouterModel } from "./utils/openRouterManager"

const app = new Hono()
const PORT = parseInt(process.env["PORT"] || "8000", 10)
// Compaction and slow first tokens can leave a chat request silent for longer than
// the 10 second default. 255 is the maximum that Bun.serve accepts.
const IDLE_TIMEOUT_SECONDS = 255

app.use(
    "*",
    cors({
        origin: (origin) => {
            if (origin && isAllowedFrontendOrigin(origin)) return origin
            return undefined
        },
        credentials: true,
        allowHeaders: ["Content-Type", "Authorization"],
        allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    })
)
app.use("*", logger())

app.route("/auth", authRouter)
app.route("/chat", chatbotRouter)
app.route("/documents", documentRouter)

app.get("/models", getCurrentUser, async (c) => {
    try {
        return c.json(await getCatalog())
    } catch {
        return c.json({ detail: "OpenRouter catalog unavailable" }, 503)
    }
})

app.get("/", (c) => {
    return c.json({ message: "MeshMind Chat API" })
})

app.get("/health", async (c) => {
    const pgStatus = await healthCheck()

    return c.json(
        {
            status: pgStatus.ok ? "healthy" : "degraded",
            services: {
                postgresql: pgStatus.ok ? "connected" : "disconnected",
                ...(pgStatus.postgresVersion ? { postgresVersion: pgStatus.postgresVersion } : {}),
                ...(pgStatus.vectorVersion ? { pgvectorVersion: pgStatus.vectorVersion } : {}),
            },
            ...(pgStatus.error ? { databaseError: pgStatus.error } : {}),
            timestamp: new Date().toISOString(),
        },
        pgStatus.ok ? 200 : 503
    )
})

const effectiveLlmModel = resolveOpenRouterModel()

const server = Bun.serve({
    fetch: app.fetch,
    port: PORT,
    idleTimeout: IDLE_TIMEOUT_SECONDS,
})

console.log(`API running on port ${server.port}`)
console.log(`Allowed frontend origins: ${ALLOWED_FRONTEND_ORIGINS.join(", ")}`)
console.log(`OpenRouter Model: ${effectiveLlmModel}`)
console.log(`Embedding Model: ${embeddingsManager.getEmbeddingModel()}`)

const pgStatus = await healthCheck()

if (pgStatus.ok) {
    console.log("PostgreSQL with pgvector is ready")
} else {
    console.warn(`${pgStatus.error || "pgvector unavailable"} - embeddings will be disabled`)
}
