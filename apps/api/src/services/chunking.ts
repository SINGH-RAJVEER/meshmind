export type Strategy = "whole" | "fixed" | "markdown"

export function configuredStrategy(): Strategy {
    const value = process.env["RETRIEVAL_STRATEGY"] || "markdown"
    if (value === "whole" || value === "fixed" || value === "markdown") return value
    throw new Error("RETRIEVAL_STRATEGY must be whole, fixed or markdown")
}

const size = 1600
const overlap = 200

// Avoid splitting a UTF-16 surrogate pair at a window boundary.
function boundary(text: string, offset: number) {
    const code = text.charCodeAt(offset)
    return code >= 0xdc00 && code <= 0xdfff ? offset - 1 : offset
}

function windows(text: string) {
    const chunks: string[] = []
    for (let start = 0; start < text.length;) {
        const end = boundary(text, Math.min(text.length, start + size))
        chunks.push(text.slice(start, end))
        if (end === text.length) break
        start = boundary(text, end - overlap)
    }
    return chunks
}

export function chunkText(text: string, strategy: Strategy): string[] {
    if (!text.trim()) return []
    if (strategy === "whole") return [text.slice(0, boundary(text, 8000))]
    if (strategy === "fixed") return windows(text)

    const chunks: string[] = []
    let current = ""
    let block = ""
    let fence = ""
    const flush = () => {
        if (current.trim()) chunks.push(current.trimEnd())
        current = ""
    }
    const append = () => {
        if (current.length + block.length > size) flush()
        if (block.length > size) chunks.push(...windows(block))
        else current += block
        block = ""
    }

    for (const line of text.split(/(?<=\n)/)) {
        // Bound provider batches even for files made entirely of tiny headings.
        if (chunks.length >= 256) return windows(text)
        const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
        if (fence) {
            block += line
            if (marker?.startsWith(fence) && line.trim() === marker) {
                fence = ""
                append()
            }
        } else if (marker) {
            append()
            fence = marker
            block = line
        } else if (/^ {0,3}#{1,6}\s/.test(line)) {
            append()
            flush()
            current = line.length <= size ? line : ""
            if (!current) chunks.push(...windows(line))
        } else {
            block += line
            if (!line.trim()) append()
        }
    }
    append()
    flush()
    return chunks.filter((chunk) => chunk.trim())
}
