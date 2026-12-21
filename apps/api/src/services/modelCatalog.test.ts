import { describe, expect, test } from "bun:test"
import { catalogModel } from "./modelCatalog"

const text = {
    id: "publisher/chat:free",
    architecture: { input_modalities: ["text"], output_modalities: ["text"] },
    endpoints: ["/api/v1/chat/completions"],
    pricing: { prompt: "0", completion: "0" },
}

describe("OpenRouter model catalog", () => {
    test("keeps non-chat and batch-only entries visible even when paid chat is enabled", () => {
        const batch = { ...text, id: "publisher/chat:batch", endpoints: ["/api/v1/batches"] }
        expect(catalogModel(batch, "default", true).chat).toBe("incompatible")
        const embedding = catalogModel(
            {
                id: "publisher/embed",
                architecture: { input_modalities: ["text"], output_modalities: ["embeddings"] },
            },
            "default",
            true
        )
        expect(embedding.outputs).toEqual(["embeddings"])
        expect(embedding.chat).toBe("incompatible")
        expect(embedding.inputPrice).toBeNull()
    })

    test("only allows verified free variants, the server default or explicit paid access", () => {
        expect(catalogModel(text, "default", false).chat).toBe("available")
        const paid = {
            ...text,
            id: "publisher/chat",
            pricing: { prompt: "0.000001", completion: "0.000002" },
        }
        expect(catalogModel(paid, "default", false).chat).toBe("restricted")
        expect(catalogModel(paid, paid.id, false).chat).toBe("available")
        expect(catalogModel(paid, "default", true).chat).toBe("available")
        expect(
            catalogModel(
                { ...text, pricing: { ...text.pricing, request: "0.01" } },
                "default",
                false
            ).free
        ).toBe(false)
        expect(catalogModel({ ...text, id: "publisher/variable" }, "default", false).free).toBe(
            false
        )
        const dynamic = catalogModel(
            { ...text, pricing: { prompt: "-1", completion: "-1" } },
            "default",
            false
        )
        expect(dynamic.chat).toBe("restricted")
        expect(dynamic.inputPrice).toBeNull()
    })
})
