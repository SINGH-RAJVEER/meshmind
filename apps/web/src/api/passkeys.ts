import { passkeyClient } from "@better-auth/passkey/client"
import { createAuthClient } from "better-auth/client"
import axiosInstance from "./axiosInstance"

const api = new URL(axiosInstance.defaults.baseURL!, window.location.origin)

export const authClient = createAuthClient({
    baseURL: api.origin,
    basePath: api.pathname.replace(/\/$/, "") + "/auth",
    plugins: [passkeyClient()],
    fetchOptions: { credentials: "include" },
})

export const supportsPasskeys = window.isSecureContext && !!window.PublicKeyCredential
