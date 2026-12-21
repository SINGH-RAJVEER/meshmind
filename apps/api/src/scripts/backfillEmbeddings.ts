import { closeConnection, db, documents, messages } from "@meshmind/database"
import { asc, gt } from "drizzle-orm"
import { reindex } from "../services/embeddingsService"

try {
    let completed = 0
    for (const table of [messages, documents]) {
        let cursor: string | undefined
        for (;;) {
            const page = await db
                .select()
                .from(table)
                .where(cursor ? gt(table.id, cursor) : undefined)
                .orderBy(asc(table.id))
                .limit(50)
            if (!page.length) break
            for (const source of page) {
                await reindex(source)
                completed++
                cursor = source.id
            }
            console.log(`Reindexed ${completed} sources`)
        }
    }
} finally {
    await closeConnection()
}
