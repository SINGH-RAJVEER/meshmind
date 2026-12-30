import { passkey } from "@better-auth/passkey"
import {
    verification,
    users,
    accounts,
    sessions,
    passkeys,
    rateLimits,
    type db,
} from "@meshmind/database"
import { drizzleAdapter } from "better-auth/adapters/drizzle"

export function authDatabase(database: typeof db) {
    return drizzleAdapter(database, {
        provider: "pg",
        usePlural: true,
        schema: { users, accounts, sessions, passkeys, rateLimits, verifications: verification },
    })
}

export function meshMindPasskeys(origin: string) {
    return passkey({
        rpID: new URL(origin).hostname,
        rpName: "MeshMind",
        origin,
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
    })
}
