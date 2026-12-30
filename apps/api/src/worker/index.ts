import { currentDatabase, withDatabase } from "../database"
import { protectedRoutes } from "../routes/protected"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { createAuth, type Bindings } from "./auth"

const authPaths = new Set([
    "get-session",
    "sign-out",
    "passkey/generate-register-options",
    "passkey/verify-registration",
    "passkey/generate-authenticate-options",
    "passkey/verify-authentication",
    "passkey/list-user-passkeys",
    "passkey/delete-passkey",
])

const app = new Hono<{ Bindings: Bindings }>().basePath("/api")
app.use("*", async (c, next) => {
    const origin = c.env.FRONTEND_URL
    if (
        new URL(c.req.url).origin !== origin ||
        (c.req.method !== "GET" && c.req.header("Origin") !== origin)
    )
        return c.body(null, 403)
    c.header("Cache-Control", "no-store")
    if (!c.env.DATABASE_URL) return c.json({ ok: false, code: "DATABASE_NOT_CONFIGURED" }, 503)
    if (!c.env.BETTER_AUTH_SECRET || c.env.BETTER_AUTH_SECRET.length < 32)
        return c.json({ ok: false, code: "AUTH_NOT_CONFIGURED" }, 503)
    await withDatabase(c.env.DATABASE_URL, (task) => c.executionCtx.waitUntil(task), next)
})
app.get("/health", async (c) => {
    const sql = currentDatabase().$client
    const [status] = await sql<{ ok: boolean }[]>`
        SELECT to_regclass('passkeys') IS NOT NULL
            AND to_regclass('auth_rate_limits') IS NOT NULL
            AND EXISTS (SELECT 1 FROM pg_extension WHERE extname='vector') AS ok
    `
    return c.json({ ok: status?.ok === true }, status?.ok ? 200 : 503)
})
app.use("/auth/*", bodyLimit({ maxSize: 32768 }))
app.all("/auth/*", async (c) => {
    const path = c.req.path.slice("/api/auth/".length)
    if (path === "email-otp/send-verification-otp" || path === "sign-in/email-otp") {
        if (
            c.req.method !== "POST" ||
            !c.req.header("Content-Type")?.startsWith("application/json")
        )
            return c.body(null, 400)
        if (path === "email-otp/send-verification-otp") {
            if (!c.env.EMAIL || !c.env.EMAIL_FROM) return c.body(null, 503)
            const data = (await c.req.raw
                .clone()
                .json()
                .catch(() => null)) as { email?: unknown; type?: unknown } | null
            if (typeof data?.email !== "string" || data.type !== "sign-in") return c.body(null, 400)
        }
    } else if (!authPaths.has(path)) return c.body(null, 404)
    return createAuth(c.env).handler(c.req.raw)
})
app.route(
    "/",
    protectedRoutes(async (c, next) => {
        const env = c.env as Bindings
        const session = await createAuth(env).api.getSession({ headers: c.req.raw.headers })
        if (!session?.user.emailVerified) return c.body(null, 401)
        c.set("user", { id: session.user.id })
        await next()
    })
)
export default app
