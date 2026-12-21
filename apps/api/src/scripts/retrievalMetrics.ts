type Passage = { content: string }

export function score(evidence: string[], candidates: Passage[], matches: Passage[]) {
    const hits = (passages: Passage[]) =>
        evidence.map((span) => passages.findIndex((p) => p.content.includes(span)))
    const first = hits(matches.slice(0, 4))
    const discount = (rank: number) => (rank < 0 ? 0 : 1 / Math.log2(rank + 2))
    if (!evidence.length) return { falsePositive: Number(matches.length > 0) }
    // One credit per evidence span, even if overlapping windows repeat it.
    const ideal = evidence.slice(0, 4).reduce((sum, _, index) => sum + discount(index), 0)
    const ranks = [...new Set(first.filter((rank) => rank >= 0))]
    return {
        recall20:
            hits(candidates.slice(0, 20)).filter((rank) => rank >= 0).length / evidence.length,
        ndcg4: ranks.reduce((sum, rank) => sum + discount(rank), 0) / ideal,
        mrr4: ranks.length ? 1 / (1 + Math.min(...ranks)) : 0,
    }
}
