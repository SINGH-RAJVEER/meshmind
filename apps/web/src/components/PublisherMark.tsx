import { createSignal, Show } from "solid-js"

const files = import.meta.glob<string>("../assets/providers/*.{svg,png}", {
    eager: true,
    query: "?url",
    import: "default",
})
const icons = new Map(
    Object.entries(files).map(([path, url]) => [path.split("/").pop()!.split(".")[0], url])
)

const sharedIcons = new Map([
    ["bytedance-seed", "bytedance"],
    ["meta-llama", "meta"],
    ...["gryphe", "sao10k", "sentence-transformers", "thenlper", "intfloat", "tngtech"].map(
        (publisher): [string, string] => [publisher, "huggingface"]
    ),
])

export function PublisherMark(props: { provider: string }) {
    const [failed, setFailed] = createSignal<string>()
    const src = () => {
        const name = props.provider
        if (failed() === name) return
        return (
            icons.get(sharedIcons.get(name) ?? name) ??
            (/^[a-z0-9-]+$/.test(name)
                ? `https://openrouter.ai/images/icons/brands/${name}.svg`
                : undefined)
        )
    }
    return (
        <span class="publisher-mark" aria-hidden="true">
            <Show when={src()} fallback={props.provider.slice(0, 2).toUpperCase()}>
                {(url) => (
                    <img
                        src={url()}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setFailed(props.provider)}
                    />
                )}
            </Show>
        </span>
    )
}
