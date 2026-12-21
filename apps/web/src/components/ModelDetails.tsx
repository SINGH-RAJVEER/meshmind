import { PublisherMark } from "./PublisherMark"
import type { CatalogModel } from "@meshmind/types"
import {
    ArrowLeft,
    ArrowUpRight,
    Check,
    Copy,
    MessageSquareText,
    Star,
    Text,
    Image,
    AudioLines,
    Video,
    FileText,
    Network,
    Mic,
    Speech,
    Split,
    ListOrdered,
    Box,
} from "lucide-solid"
import { createSignal, For, Show } from "solid-js"
import { Button } from "./ui/button"

export const label = (model: CatalogModel) =>
    model.name.replace(/^[^:]+: /, "").replace(/ \((?:free|batch)\)$/i, "")
export const tokenCount = (count: number) => (count ? compact.format(count) : "—")
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
})

export function tokenRate(model: CatalogModel, rate: number | null) {
    if (rate === null || (!model.free && !model.inputPrice && !model.outputPrice)) return "—"
    return currency.format(rate * 1_000_000)
}

export function ModelDetails(props: {
    model: CatalogModel
    saved: boolean
    active: boolean
    stale: boolean
    toggle: () => void
    choose: () => void
    back: () => void
}) {
    const model = props.model
    const [copyState, setCopyState] = createSignal("Copy model ID")
    async function copy() {
        try {
            await navigator.clipboard.writeText(model.id)
            setCopyState("Copied")
        } catch {
            setCopyState("Select the ID to copy it manually")
        }
    }

    return (
        <section class="model-details" aria-label="Model details">
            <div class="flex items-center justify-between">
                <Button className="detail-back" size="sm" variant="ghost" onClick={props.back}>
                    <ArrowLeft /> All results
                </Button>
                <div class="flex items-center gap-3 font-medium">
                    <PublisherMark provider={model.provider} />
                    {model.provider}
                </div>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Save model"
                    aria-pressed={props.saved}
                    onClick={props.toggle}
                >
                    <Star class={props.saved ? "fill-amber-400 text-amber-500" : ""} />
                </Button>
            </div>
            <h2 class="font-wordmark">{label(model)}</h2>
            <div class="flex items-center gap-1 text-xs text-muted-foreground">
                <code class="select-all">{model.id}</code>
                <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    aria-label="Copy model ID"
                    title={copyState()}
                    onClick={copy}
                >
                    {copyState() === "Copied" ? <Check /> : <Copy />}
                </Button>
            </div>
            <Show when={copyState() !== "Copy model ID"}>
                <p role="status" class="text-xs">
                    {copyState()}
                </p>
            </Show>
            <div class="my-5">
                <Show
                    when={props.active || (model.chat === "available" && !props.stale)}
                    fallback={
                        <p class="text-sm font-medium text-muted-foreground">
                            {model.chat === "incompatible"
                                ? "This model doesn’t support streaming text chat."
                                : model.chat === "restricted"
                                  ? "Paid or variable-rate chat is disabled on this server."
                                  : "Chat selection needs a fresh catalog."}
                        </p>
                    }
                >
                    <Button className="w-full" onClick={props.choose}>
                        {props.active ? (
                            <>
                                <Check /> Current chat model
                            </>
                        ) : (
                            <>
                                <MessageSquareText /> Use in chat
                            </>
                        )}
                    </Button>
                </Show>
            </div>
            <dl class="model-specs">
                <dt>Context window</dt>
                <dd>{model.context ? model.context.toLocaleString("en-US") + " tokens" : "—"}</dd>
                <dt>Input / 1M tokens</dt>
                <dd>{model.free ? "Free" : tokenRate(model, model.inputPrice)}</dd>
                <dt>Output / 1M tokens</dt>
                <dd>{model.free ? "Free" : tokenRate(model, model.outputPrice)}</dd>
                <Show when={model.requestPrice}>
                    <dt>Per request</dt>
                    <dd>{currency.format(model.requestPrice!)}</dd>
                </Show>
                <dt>Input</dt>
                <dd class="flex flex-wrap justify-end gap-2">
                    <Modalities types={model.inputs} />
                </dd>
                <dt>Output</dt>
                <dd class="flex flex-wrap justify-end gap-2">
                    <Modalities types={model.outputs} />
                </dd>
                <Show when={model.created}>
                    <dt>Added</dt>
                    <dd>
                        {new Date(model.created * 1000).toLocaleDateString("en-US", {
                            dateStyle: "medium",
                        })}
                    </dd>
                </Show>
            </dl>
            <Show when={model.description}>
                <h3>About this model</h3>
                <p class="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                    {model.description}
                </p>
            </Show>
            <Show when={model.parameters.length}>
                <h3>Supported parameters</h3>
                <div class="flex flex-wrap gap-1.5">
                    <For each={model.parameters}>
                        {(item) => <code class="rounded bg-muted px-2 py-1 text-xs">{item}</code>}
                    </For>
                </div>
            </Show>
            <a
                href={`https://openrouter.ai/${model.id}`}
                target="_blank"
                rel="noopener noreferrer"
                class="mt-6 inline-flex items-center gap-1 text-sm font-medium hover:underline"
            >
                View on OpenRouter <ArrowUpRight size={16} />
            </a>
        </section>
    )
}

const modalityIcons = new Map([
    ["text", Text],
    ["image", Image],
    ["audio", AudioLines],
    ["video", Video],
    ["file", FileText],
    ["embeddings", Network],
    ["transcription", Mic],
    ["speech", Speech],
    ["decisions", Split],
    ["rerank", ListOrdered],
])

export function Modalities(props: { types: string[] }) {
    return (
        <For each={props.types} fallback="—">
            {(type) => {
                const Icon = modalityIcons.get(type) ?? Box
                return (
                    <span class="inline-flex items-center gap-1 capitalize">
                        <Icon size={14} aria-hidden="true" />
                        {type}
                    </span>
                )
            }}
        </For>
    )
}
