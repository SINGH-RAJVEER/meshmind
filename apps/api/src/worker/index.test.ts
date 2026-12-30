import { describe, expect, test } from "bun:test"
import app from "./index"
import type { Bindings } from "./auth"

const origin = "http://localhost:8788"

const secret = crypto.randomUUID() + crypto.randomUUID()
const network = crypto.getRandomValues(new Uint8Array(2)).join(".")
let client = 0

function fixture() {
    const address = `10.${network}.${++client}`
    const messages: { to: unknown; text: string }[] = []
    const env: Bindings = {
        FRONTEND_URL: origin,
        BETTER_AUTH_SECRET: secret,
        EMAIL_FROM: "login@example.invalid",
        EMAIL: {
            async send(message) {
                if ("text" in message) messages.push({ to: message.to, text: message.text ?? "" })
                return { messageId: crypto.randomUUID() }
            },
        },
        OPENROUTER_API_KEY: "",
        DATABASE_URL: "postgresql://localhost:1/unused",
    }
    async function request(path: string, data?: object, source = origin, cookie = "") {
        const tasks: Promise<unknown>[] = []
        const response = await app.request(
            origin + "/api/" + path,
            {
                method: data ? "POST" : "GET",
                headers: {
                    Origin: source,
                    Cookie: cookie,
                    "Content-Type": "application/json",
                    "cf-connecting-ip": address,
                },
                body: data ? JSON.stringify(data) : undefined,
            },
            env,
            { waitUntil: (task) => tasks.push(task), props: {}, passThroughOnException() {} }
        )
        await Promise.all(tasks)
        return response
    }
    return { env, request, messages }
}

const send = "auth/email-otp/send-verification-otp"
const verify = "auth/sign-in/email-otp"

describe("Worker sign-in", () => {
    test("rejects foreign origins and disabled auth flows before sending", async () => {
        const { request, messages } = fixture()
        const email = "owner@example.invalid"
        expect(
            (await request(send, { type: "sign-in", email }, "https://elsewhere.invalid")).status
        ).toBe(403)
        expect((await request(send, { type: "forget-password", email })).status).toBe(400)
        expect((await request("auth/sign-up/email", { email })).status).toBe(404)
        expect(messages).toHaveLength(0)
    })
    test("fails closed when the sender is missing", async () => {
        const { env, request, messages } = fixture()
        env.EMAIL_FROM = ""
        expect(
            (await request(send, { type: "sign-in", email: "other@example.invalid" })).status
        ).toBe(503)
        expect(messages).toHaveLength(0)
    })
    test("fails closed without a configured database", async () => {
        const { env, request } = fixture()
        env.DATABASE_URL = ""
        for (const path of ["health", "auth/get-session", "chat/history"]) {
            const response = await request(path)
            expect(response.status).toBe(503)
            expect(response.headers.get("Cache-Control")).toBe("no-store")
            expect(await response.json()).toEqual({ ok: false, code: "DATABASE_NOT_CONFIGURED" })
        }
    })
    const url = process.env["MESHMIND_TEST_DATABASE_URL"]
    test.skipIf(!url)("one-time code establishes a session that can enroll a passkey", async () => {
        const { env, request, messages } = fixture()
        env.DATABASE_URL = url!
        // Both the OTP identifier and the serialized passkey challenge can exceed 255 characters.
        const email =
            crypto.randomUUID() +
            "@" +
            ("x".repeat(60) + ".").repeat(3) +
            "long-example-domain.invalid"
        expect((await request(send, { type: "sign-in", email })).status).toBe(200)
        expect(messages[0]?.to).toBe(email)
        const otp = messages[0]?.text.match(/\b[0-9]{6}\b/)?.[0]
        expect(otp).toBeDefined()
        const login = await request(verify, { email, otp })
        expect(login.status).toBe(200)
        const cookie = login.headers.get("set-cookie")?.split(";")[0]
        expect(cookie).toBeTruthy()
        const options = await request(
            "auth/passkey/generate-register-options",
            undefined,
            origin,
            cookie
        )
        expect(options.status).toBe(200)
        expect(await options.json()).toMatchObject({
            rp: { id: "localhost" },
            authenticatorSelection: { userVerification: "required" },
        })
        expect((await request(verify, { email, otp })).status).toBe(400)
        expect((await request("auth/sign-out", {}, origin, cookie)).status).toBe(200)
        expect((await request("chat/history", undefined, origin, cookie)).status).toBe(401)
    })

    test.skipIf(!url)(
        "different inboxes create distinct accounts and cannot exchange codes",
        async () => {
            const first = fixture()
            const second = fixture()
            first.env.DATABASE_URL = second.env.DATABASE_URL = url!
            const a = crypto.randomUUID() + "@example.invalid"
            const b = crypto.randomUUID() + "@example.invalid"
            expect((await first.request(send, { email: a, type: "sign-in" })).status).toBe(200)
            const codeA = first.messages[0]?.text.match(/\b[0-9]{6}\b/)?.[0]
            expect(codeA).toBeDefined()
            expect((await second.request(verify, { email: b, otp: codeA })).status).toBe(400)
            expect((await second.request(send, { email: b, type: "sign-in" })).status).toBe(200)
            expect(second.messages[0]?.to).toBe(b)
            const codeB = second.messages[0]?.text.match(/\b[0-9]{6}\b/)?.[0]
            const loginA = await first.request(verify, { email: a, otp: codeA })
            const loginB = await second.request(verify, { email: b, otp: codeB })
            expect(loginA.status).toBe(200)
            expect(loginB.status).toBe(200)
            const userA = ((await loginA.json()) as { user: { id: string } }).user
            const userB = ((await loginB.json()) as { user: { id: string } }).user
            expect(userA).toMatchObject({ email: a, emailVerified: true })
            expect(userB).toMatchObject({ email: b, emailVerified: true })
            expect(userA.id).not.toBe(userB.id)
        }
    )

    test.skipIf(!url)("recipient limit preserves the last code across client IPs", async () => {
        const first = fixture()
        const other = fixture()
        first.env.DATABASE_URL = other.env.DATABASE_URL = url!
        const email = crypto.randomUUID() + "@example.invalid"
        for (let i = 0; i < 3; i++)
            expect((await first.request(send, { email, type: "sign-in" })).status).toBe(200)
        const blocked = await other.request(send, { email: email.toUpperCase(), type: "sign-in" })
        expect(blocked.status).toBe(429)
        expect(other.messages).toHaveLength(0)
        const otp = first.messages.at(-1)?.text.match(/\b[0-9]{6}\b/)?.[0]
        expect((await first.request(verify, { email, otp })).status).toBe(200)
    })
})
