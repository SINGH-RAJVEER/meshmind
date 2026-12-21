export function fuseRanks<T extends { id: string }>(...lists: T[][]): T[] {
    const scores = new Map<string, { item: T; score: number }>()
    for (const list of lists) {
        list.forEach((item, index) => {
            const entry = scores.get(item.id) ?? { item, score: 0 }
            entry.score += 1 / (60 + index + 1)
            scores.set(item.id, entry)
        })
    }
    return [...scores.values()].sort((a, b) => b.score - a.score).map((entry) => entry.item)
}

export function applyRerank<T>(
    items: T[],
    results: { index: number; relevance_score: number }[]
): T[] {
    if (!Array.isArray(results) || results.length !== Math.min(4, items.length))
        throw new Error("Incomplete rerank response")
    const seen = new Set<number>()
    const top = results.map(({ index, relevance_score }) => {
        const item = items[index]
        if (
            !Number.isInteger(index) ||
            item === undefined ||
            seen.has(index) ||
            !Number.isFinite(relevance_score)
        ) {
            throw new Error("Invalid rerank response")
        }
        seen.add(index)
        return item
    })
    return top
}
