import { Hono, type MiddlewareHandler } from "hono"
import { chatbotRouter } from "./chat"
import { documentRouter } from "./documents"
import { getCatalog } from "../services/modelCatalog"

export function protectedRoutes(authenticate: MiddlewareHandler) {
    const routes = new Hono()
    routes.use("*", authenticate)
    routes.route("/chat", chatbotRouter)
    routes.route("/documents", documentRouter)

    routes.get("/models", async (c) => {
        try {
            return c.json(await getCatalog())
        } catch {
            return c.json({ detail: "OpenRouter catalog unavailable" }, 503)
        }
    })

    return routes
}
