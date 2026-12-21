import { Mesh, Wordmark } from "./Brand"
import { PublisherMark } from "./PublisherMark"
import type { CatalogModel, ModelCatalog } from "@meshmind/types"
import { ArrowLeft, ArrowUpDown, Check, LoaderCircle, Search, Star, X } from "lucide-solid"
import {
    createEffect,
    createMemo,
    createResource,
    createSignal,
    For,
    onMount,
    Show,
} from "solid-js"
import axiosInstance from "../api/axiosInstance"
import { label, ModelDetails, Modalities, tokenCount, tokenRate } from "./ModelDetails"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import "./modelExplorer.css"

function readSaved(key: string): string[] {
    try {
        const ids = JSON.parse(localStorage.getItem(key) || "[]")
        return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []
    } catch {
        return []
    }
}

export default function ModelExplorer(props: {
    userId: string
    current?: CatalogModel
    choose: (model?: CatalogModel) => void
    close: () => void
}) {
    let dialog!: HTMLDialogElement
    let list: HTMLDivElement | undefined
    let previousRow: HTMLButtonElement | undefined
    const savedKey = "meshmind.saved-models." + props.userId
    const [saved, setSaved] = createSignal(readSaved(savedKey))
    const [search, setSearch] = createSignal("")
    const [output, setOutput] = createSignal("")
    const [provider, setProvider] = createSignal("")
    const [free, setFree] = createSignal(false)
    const [onlySaved, setOnlySaved] = createSignal(false)
    const [sort, setSort] = createSignal("featured")
    const [selected, setSelected] = createSignal<string>()
    const [details, setDetails] = createSignal(false)
    const [catalog, { refetch }] = createResource(
        async () => (await axiosInstance.get<ModelCatalog>("/models")).data
    )
    onMount(() => dialog.showModal())

    const choose = (model?: CatalogModel) => {
        props.choose(model && model.id !== catalog()?.defaultModel ? model : undefined)
        dialog.close()
    }
    const toggle = (id: string) => {
        const next = saved().includes(id)
            ? saved().filter((value) => value !== id)
            : [...saved(), id]
        setSaved(next)
        try {
            localStorage.setItem(savedKey, JSON.stringify(next))
        } catch {
            // Favorites remain usable for this visit when browser storage is disabled.
        }
    }
    const clear = () => {
        setSearch("")
        setOutput("")
        setProvider("")
        setOnlySaved(false)
        setFree(false)
    }
    const models = () => (catalog.error ? [] : (catalog()?.models ?? []))
    const current = () => props.current?.id ?? (catalog.error ? undefined : catalog()?.defaultModel)
    const providers = createMemo(() => [...new Set(models().map((m) => m.provider))].sort())
    const outputs = createMemo(() => [...new Set(models().flatMap((m) => m.outputs))].sort())
    const filtered = createMemo(() => {
        const words = search().trim().toLowerCase().split(/\s+/)
        const result = models().filter((m) => {
            if (provider() && provider() !== m.provider) return false
            if (
                output() === "chat"
                    ? m.chat !== "available"
                    : output() && !m.outputs.includes(output())
            )
                return false
            if (free() && !m.free) return false
            if (onlySaved() && !saved().includes(m.id)) return false
            const text = [m.name, m.id, ...m.parameters, ...m.inputs, ...m.outputs]
                .join(" ")
                .toLowerCase()
            return words.every((word) => text.includes(word))
        })
        if (sort() === "context") return result.sort((a, b) => b.context - a.context)
        if (sort() === "name") return result.sort((a, b) => a.name.localeCompare(b.name))
        return result.sort((a, b) => {
            if (sort() === "featured") {
                const rank = (m: CatalogModel) =>
                    m.id === current() ? 2 : Number(m.chat === "available")
                const diff = rank(b) - rank(a)
                if (diff) return diff
            }
            return b.created - a.created
        })
    })
    const focused = createMemo(() => filtered().find((m) => m.id === selected()) || filtered()[0])
    function navigate(event: KeyboardEvent, index: number) {
        const last = filtered().length - 1
        const keys: Record<string, number> = {
            ArrowDown: Math.min(index + 1, last),
            ArrowUp: Math.max(index - 1, 0),
            Home: 0,
            End: last,
        }
        const next = keys[event.key]
        if (next === undefined) return
        event.preventDefault()
        setSelected(filtered()[next]?.id)
        list?.children[next]?.querySelector<HTMLButtonElement>(".model-grid")?.focus()
    }
    createEffect(() => {
        filtered()
        list?.scrollTo(0, 0)
        setDetails(false)
    })

    return (
        <dialog
            ref={dialog}
            aria-labelledby="catalog-title"
            onClose={props.close}
            class="model-explorer"
            classList={{ "show-details": details() }}
        >
            <header class="catalog-bar">
                <Button variant="ghost" size="sm" onClick={() => dialog.close()}>
                    <ArrowLeft /> Back to chat
                </Button>
                <Wordmark />
                <Show when={props.current}>
                    <Button variant="ghost" size="sm" onClick={() => choose()}>
                        Use default
                    </Button>
                </Show>
            </header>
            <div class="catalog-intro">
                <Mesh class="catalog-mesh" />
                <div class="relative">
                    <p class="catalog-kicker flex items-center gap-2">
                        <PublisherMark provider="openrouter" />
                        OpenRouter
                    </p>
                    <h1 id="catalog-title" class="font-wordmark">
                        Model explorer
                    </h1>
                </div>
            </div>
            <Show
                when={!catalog.loading}
                fallback={
                    <div class="catalog-state" role="status">
                        <LoaderCircle class="animate-spin" /> Loading models…
                    </div>
                }
            >
                <Show
                    when={!catalog.error}
                    fallback={
                        <div class="catalog-state" role="alert">
                            Couldn’t load the OpenRouter catalog.
                            <Button variant="outline" onClick={() => refetch()}>
                                Try again
                            </Button>
                        </div>
                    }
                >
                    <Show when={catalog()?.stale}>
                        <p class="px-5 text-center text-sm" role="status">
                            Showing saved catalog from{" "}
                            {new Date(catalog()!.fetchedAt).toLocaleString()}.{" "}
                            <button class="underline" onClick={() => refetch()}>
                                Retry
                            </button>
                        </p>
                    </Show>
                    <div class="catalog-tools">
                        <div class="catalog-search">
                            <Search size={17} />
                            <Input
                                type="search"
                                aria-label="Search models"
                                placeholder="Search models or capabilities"
                                value={search()}
                                onInput={(e) => setSearch(e.currentTarget.value)}
                            />
                        </div>
                        <select
                            aria-label="Provider"
                            value={provider()}
                            onChange={(e) => setProvider(e.currentTarget.value)}
                        >
                            <option value="">All providers</option>
                            <For each={providers()}>{(p) => <option value={p}>{p}</option>}</For>
                        </select>
                        <select
                            aria-label="Output type"
                            value={output()}
                            onChange={(e) => setOutput(e.currentTarget.value)}
                        >
                            <option value="">All outputs</option>
                            <option value="chat">Available for chat</option>
                            <For each={outputs()}>
                                {(o) => (
                                    <option value={o}>
                                        {o.charAt(0).toUpperCase() + o.slice(1)}
                                    </option>
                                )}
                            </For>
                        </select>
                        <Button
                            variant="outline"
                            aria-pressed={free()}
                            onClick={() => setFree(!free())}
                        >
                            Free
                        </Button>
                        <Button
                            variant="outline"
                            aria-pressed={onlySaved()}
                            onClick={() => setOnlySaved(!onlySaved())}
                        >
                            <Star /> Saved
                        </Button>
                    </div>
                    <div class="catalog-body">
                        <div class="catalog-browser">
                            <div class="catalog-summary">
                                <span aria-live="polite">
                                    {filtered().length === models().length
                                        ? models().length
                                        : filtered().length + " of " + models().length}{" "}
                                    models
                                </span>
                                <Show
                                    when={
                                        search() || output() || provider() || onlySaved() || free()
                                    }
                                >
                                    <button
                                        class="flex items-center gap-1 hover:underline"
                                        onClick={clear}
                                    >
                                        <X size={13} /> Clear
                                    </button>
                                </Show>
                                <label class="ml-auto flex items-center gap-1">
                                    <ArrowUpDown size={14} />
                                    <select
                                        aria-label="Sort models"
                                        value={sort()}
                                        onChange={(e) => setSort(e.currentTarget.value)}
                                    >
                                        <option value="featured">Chat first</option>
                                        <option value="newest">Newest</option>
                                        <option value="context">Context</option>
                                        <option value="name">Name</option>
                                    </select>
                                </label>
                            </div>
                            <div class="model-grid catalog-columns" aria-hidden="true">
                                <span>Model</span>
                                <span>Output</span>
                                <span>Context</span>
                                <span>Input / 1M</span>
                            </div>
                            <div ref={list} class="catalog-list" aria-label="Models" role="list">
                                <For
                                    each={filtered()}
                                    fallback={
                                        <div class="catalog-state">
                                            {onlySaved() && !saved().length
                                                ? "Star a model to save it here."
                                                : "No matching models."}
                                            <Button variant="outline" onClick={clear}>
                                                Show all models
                                            </Button>
                                        </div>
                                    }
                                >
                                    {(m, index) => (
                                        <div
                                            role="listitem"
                                            class="model-row"
                                            classList={{ selected: focused() === m }}
                                        >
                                            <button
                                                class="model-grid"
                                                tabIndex={focused() === m ? 0 : -1}
                                                onKeyDown={(event) => navigate(event, index())}
                                                aria-pressed={focused() === m}
                                                onClick={(e) => {
                                                    previousRow = e.currentTarget
                                                    setSelected(m.id)
                                                    setDetails(true)
                                                    if (
                                                        window.matchMedia("(max-width: 900px)")
                                                            .matches
                                                    ) {
                                                        dialog
                                                            .querySelector<HTMLButtonElement>(
                                                                ".detail-back"
                                                            )
                                                            ?.focus()
                                                    }
                                                }}
                                            >
                                                <span class="flex min-w-0 items-center gap-3">
                                                    <PublisherMark provider={m.provider} />
                                                    <span class="min-w-0">
                                                        <span class="flex items-center gap-1.5">
                                                            <span
                                                                class="truncate font-medium"
                                                                title={m.name}
                                                            >
                                                                {label(m)}
                                                            </span>
                                                            <Show when={m.id === current()}>
                                                                <Check
                                                                    size={15}
                                                                    class="shrink-0 text-teal-600"
                                                                    aria-label="Current model"
                                                                />
                                                            </Show>
                                                        </span>
                                                        <span class="model-sub">
                                                            {m.provider}
                                                            <Show when={m.id.endsWith(":batch")}>
                                                                {" "}
                                                                · Batch
                                                            </Show>
                                                            <Show when={m.free}>
                                                                <b>Free</b>
                                                            </Show>
                                                        </span>
                                                    </span>
                                                </span>
                                                <span class="output-types">
                                                    <Modalities types={m.outputs} />
                                                </span>
                                                <span>{tokenCount(m.context)}</span>
                                                <span>
                                                    {m.free ? "Free" : tokenRate(m, m.inputPrice)}
                                                </span>
                                            </button>
                                            <button
                                                aria-label={"Save " + m.name}
                                                tabIndex={focused() === m ? 0 : -1}
                                                aria-pressed={saved().includes(m.id)}
                                                class="row-star"
                                                onClick={() => toggle(m.id)}
                                            >
                                                <Star size={16} />
                                            </button>
                                        </div>
                                    )}
                                </For>
                            </div>
                        </div>
                        <Show when={focused()} keyed>
                            {(m) => (
                                <ModelDetails
                                    model={m}
                                    saved={saved().includes(m.id)}
                                    active={current() === m.id}
                                    stale={!!catalog()?.stale}
                                    toggle={() => toggle(m.id)}
                                    choose={() => choose(m)}
                                    back={() => {
                                        setDetails(false)
                                        previousRow?.focus()
                                    }}
                                />
                            )}
                        </Show>
                    </div>
                </Show>
            </Show>
        </dialog>
    )
}
