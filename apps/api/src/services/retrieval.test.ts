import { describe, expect, test } from "bun:test"
import { score } from "../scripts/retrievalMetrics"
import { chunkText } from "./chunking"
import { applyRerank, fuseRanks } from "./ranking"

describe("chunking", () => {
    test("preserves fenced code and starts a new section at an outside heading", () => {
        const code = "~~~sh\n# not a heading\n  echo ok\n~~~"
        expect(chunkText(`# First\n\n${code}\n\n## Second\ntext`, "markdown")).toEqual([
            `# First\n\n${code}`,
            "## Second\ntext",
        ])
    })

    test("overlaps fixed windows without breaking surrogate pairs or dropping the tail", () => {
        const text = "x".repeat(1599) + "\u{10400}" + "y".repeat(6500) + "last"
        const chunks = chunkText(text, "fixed")
        expect(chunks[0]?.slice(-200)).toEqual(chunks[1]?.slice(0, 200))
        expect(chunks.every((chunk) => chunk.length <= 1600 && chunk.isWellFormed())).toBe(true)
        expect(chunkText(text, "markdown").at(-1)?.endsWith("last")).toBe(true)
        expect(chunkText(text, "whole")).toEqual([text.slice(0, 8000)])
        expect(chunkText("  \n", "markdown")).toEqual([])
    })
})

describe("ranking", () => {
    test("promotes shared hits, deduplicates them and resolves ties in input order", () => {
        const a = { id: "a" },
            b = { id: "b" },
            c = { id: "c" }
        expect(fuseRanks([a, b], [c, b])).toEqual([b, a, c])
    })

    test("maps provider indexes and rejects malformed rankings", () => {
        const first = { index: 1, relevance_score: 0.9 }
        expect(applyRerank(["a", "b"], [first, { index: 0, relevance_score: 0.2 }])).toEqual([
            "b",
            "a",
        ])
        expect(() => applyRerank(["a", "b"], [first, first])).toThrow()
        expect(() => applyRerank(["a"], [first])).toThrow()
        expect(() => applyRerank(["a"], [])).toThrow()
    })
})

test("scores unique evidence spans separately from unanswerable queries", () => {
    const passages = ["noise", "one", "one", "two"].map((content) => ({ content }))
    const result = score(["one", "two"], passages.slice(0, 3), passages)
    expect(result.recall20).toBe(0.5)
    expect(result.mrr4).toBe(0.5)
    expect(result.ndcg4).toBeCloseTo((1 / Math.log2(3) + 1 / Math.log2(5)) / (1 + 1 / Math.log2(3)))
    expect(score([], [], passages)).toEqual({ falsePositive: 1 })
    expect(score([], [], [])).toEqual({ falsePositive: 0 })
})
