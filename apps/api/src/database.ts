import { AsyncLocalStorage } from "node:async_hooks"
import { db, connectWorker } from "@meshmind/database"

type RequestScope = { database: typeof db; pending: Promise<unknown>[] }
const scope = new AsyncLocalStorage<RequestScope>()

// Bun shares a pool. Worker TCP connections belong to the request that opened them.
export const currentDatabase = () => scope.getStore()?.database ?? db

export function trackWork(work: Promise<unknown>) {
    scope.getStore()?.pending.push(work)
}

export async function withDatabase(
    url: string,
    waitUntil: (task: Promise<void>) => void,
    handle: () => Promise<void>
) {
    const database = connectWorker(url)
    const pending: Promise<unknown>[] = []
    try {
        await scope.run({ database, pending }, handle)
    } finally {
        waitUntil(
            (async () => {
                // A streaming reply can enqueue embedding work after the handler returns.
                while (pending.length) await Promise.allSettled(pending.splice(0))
                await database.$client.end({ timeout: 2 })
            })()
        )
    }
}
