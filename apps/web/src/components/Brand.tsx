import { createUniqueId, For } from "solid-js"

export function Wordmark() {
    return (
        <span class="wordmark font-wordmark">
            <img alt="" src="/mesh.svg" />
            MeshMind
        </span>
    )
}

export function Mesh(props: { class: string }) {
    const id = createUniqueId()
    return (
        <svg
            class={props.class}
            viewBox="0 0 750 130"
            preserveAspectRatio="none"
            aria-hidden="true"
        >
            <defs>
                <linearGradient id={id}>
                    <stop stop-color="#14b8a6" stop-opacity="0" />
                    <stop offset=".32" stop-color="#0dbaa9" />
                    <stop offset=".72" stop-color="#6366f1" />
                    <stop offset="1" stop-color="#937bf3" stop-opacity="0" />
                </linearGradient>
            </defs>
            <g fill="none" stroke={`url(#${id})`} stroke-width=".85">
                <For each={Array.from({ length: 44 }, (_, i) => i)}>
                    {(i) => (
                        <path
                            d={`M0 65 C160 ${160 - i * 3} 225 ${-80 + i * 6} 370 ${70 + i} S555 ${-85 + i * 5} 750 ${55 + i}`}
                        />
                    )}
                </For>
            </g>
        </svg>
    )
}

export function LoadingScreen(props: { message: string }) {
    return (
        <main class="grid min-h-dvh place-content-center justify-items-center gap-4" role="status">
            <Wordmark />
            <Mesh class="h-12 w-56 motion-safe:animate-pulse" />
            <p class="text-sm text-muted-foreground">{props.message}</p>
        </main>
    )
}
