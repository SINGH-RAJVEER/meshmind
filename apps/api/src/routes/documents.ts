import { currentDatabase, trackWork } from "../database"
import { conversations, documents } from "@meshmind/database"
import { and, desc, eq } from "drizzle-orm"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { embedChunks, indexSource } from "../services/embeddingsService"

const maxBytes = 256 * 1024
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const metadata = {
    id: documents.id,
    name: documents.name,
    conversationId: documents.conversationId,
}
export const documentRouter = new Hono<{ Variables: { user: { id: string } } }>()

documentRouter.get("/:conversationId", async (c) => {
    const id = c.req.param("conversationId")
    if (!uuid.test(id)) return c.json({ detail: "Invalid conversation" }, 400)
    const files = await currentDatabase()
        .select(metadata)
        .from(documents)
        .where(and(eq(documents.userId, c.get("user").id), eq(documents.conversationId, id)))
        .orderBy(desc(documents.createdAt))
    return c.json(files)
})

documentRouter.post("/", bodyLimit({ maxSize: maxBytes + 8192 }), async (c) => {
    const userId = c.get("user").id
    const { file, conversationId } = await c.req.parseBody()
    if (
        !(file instanceof File) ||
        !/\.(md|txt)$/i.test(file.name) ||
        file.name.length > 255 ||
        Array.from(file.name).some((char) => char.charCodeAt(0) < 32)
    ) {
        return c.json({ detail: "Choose a .txt or .md file" }, 400)
    }
    if (file.size > maxBytes) return c.json({ detail: "File exceeds 256 KiB" }, 413)
    let content: string
    try {
        content = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer())
    } catch {
        return c.json({ detail: "Expected UTF-8 text" }, 400)
    }
    if (!content.trim() || content.includes("\0"))
        return c.json({ detail: "Expected nonempty text" }, 400)
    if (
        conversationId !== undefined &&
        (typeof conversationId !== "string" || !uuid.test(conversationId))
    ) {
        return c.json({ detail: "Invalid conversation" }, 400)
    }
    const result = await currentDatabase().transaction(async (tx) => {
        const id = conversationId ?? crypto.randomUUID()
        if (conversationId) {
            const [owned] = await tx
                .update(conversations)
                .set({ updatedAt: new Date() })
                .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
                .returning({ id: conversations.id })
            if (!owned) return
        } else {
            await tx.insert(conversations).values({ userId, id })
        }
        const [doc] = await tx
            .insert(documents)
            .values({ name: file.name, content, userId, conversationId: id })
            .returning(metadata)
        if (!doc) throw new Error("Failed to save document")
        const chunks = await indexSource(tx, { ...doc, userId, content })
        return { doc, chunks }
    })
    if (!result) return c.json({ detail: "Conversation not found" }, 404)
    trackWork(embedChunks(result.chunks))
    return c.json(result.doc, 201)
})

documentRouter.delete("/:id", async (c) => {
    const id = c.req.param("id")
    if (!uuid.test(id)) return c.json({ detail: "Invalid document" }, 400)
    const [deleted] = await currentDatabase()
        .delete(documents)
        .where(and(eq(documents.id, id), eq(documents.userId, c.get("user").id)))
        .returning({ id: documents.id })
    if (!deleted) return c.json({ detail: "Document not found" }, 404)
    return c.body(null, 204)
})
