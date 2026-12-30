import { users } from "@meshmind/database"
import { eq } from "drizzle-orm"
import { authDatabase, meshMindPasskeys } from "../authConfig"
import { currentDatabase } from "../database"
import type { SendEmail } from "@cloudflare/workers-types"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { betterAuth } from "better-auth/minimal"
import { emailOTP } from "better-auth/plugins/email-otp"

export interface Bindings {
    DATABASE_URL: string
    EMAIL: SendEmail
    FRONTEND_URL: string
    BETTER_AUTH_SECRET: string
    EMAIL_FROM: string
    OPENROUTER_API_KEY: string
}

// Check before Better Auth replaces a pending code. A rejected resend leaves it usable.
const limitRecipient = createAuthMiddleware(async (ctx) => {
    if (ctx.path !== "/email-otp/send-verification-otp") return
    const email = ctx.body?.email
    if (typeof email !== "string" || !email || email.length > 254)
        throw new APIError("BAD_REQUEST", { message: "Invalid email address" })

    const sql = currentDatabase().$client
    const now = Date.now()
    const cutoff = now - 60_000
    const [accepted] = await sql`
        INSERT INTO auth_rate_limits (key, count, last_request)
        VALUES ('email-otp:' || encode(sha256(convert_to(${email.toLowerCase()}, 'UTF8')), 'hex'), 1, ${now})
        ON CONFLICT (key) DO UPDATE SET
            count = CASE WHEN auth_rate_limits.last_request <= ${cutoff} THEN 1 ELSE auth_rate_limits.count + 1 END,
            last_request = EXCLUDED.last_request
        WHERE auth_rate_limits.last_request <= ${cutoff} OR auth_rate_limits.count < 3
        RETURNING count
    `
    if (!accepted)
        throw new APIError("TOO_MANY_REQUESTS", {
            message: "Please wait a minute before requesting another code.",
        })
})

export function createAuth(env: Bindings) {
    const origin = new URL(env.FRONTEND_URL)
    if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32)
        throw new Error("Configure MeshMind Worker secrets")
    return betterAuth({
        hooks: { before: limitRecipient },
        databaseHooks: {
            session: {
                create: {
                    async before(session) {
                        const [user] = await currentDatabase()
                            .select({ verified: users.emailVerified })
                            .from(users)
                            .where(eq(users.id, session.userId))
                        if (!user?.verified) return false
                    },
                },
            },
        },
        database: authDatabase(currentDatabase()),
        secret: env.BETTER_AUTH_SECRET,
        baseURL: origin.origin,
        basePath: "/api/auth",
        trustedOrigins: [origin.origin],
        advanced: {
            database: { generateId: "uuid" },
            ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
        },
        rateLimit: { enabled: true, storage: "database", window: 60, max: 60 },
        plugins: [
            emailOTP({
                storeOTP: "hashed",
                expiresIn: 300,
                allowedAttempts: 3,
                async sendVerificationOTP({ email, otp, type }) {
                    if (type !== "sign-in") throw new Error("Unsupported email type")
                    await env.EMAIL.send({
                        from: env.EMAIL_FROM,
                        to: email,
                        subject: "Your MeshMind sign-in code",
                        text: `Enter ${otp} in MeshMind to sign in. This code expires in five minutes. If you didn't request it, ignore this email.`,
                    })
                },
            }),
            meshMindPasskeys(origin.origin),
        ],
    })
}
