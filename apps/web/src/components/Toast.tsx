import { CheckCircle2, CircleAlert, Info, X } from "lucide-solid"
import { createSignal, For } from "solid-js"
import { Button } from "./ui/button"

const icons = { success: CheckCircle2, info: Info, error: CircleAlert, warning: CircleAlert }
type Kind = keyof typeof icons
const [messages, setMessages] = createSignal<{ id: number; type: Kind; message: string }[]>([])
let nextId = 0

function dismiss(id: number) {
    setMessages((items) => items.filter((item) => item.id !== id))
}

function notify(type: Kind) {
    return (message: string) => {
        const id = ++nextId
        setMessages((items) => [...items.slice(-2), { id, message, type }])
        window.setTimeout(() => dismiss(id), type === "error" ? 6500 : 3000)
    }
}

export const toast = {
    success: notify("success"),
    info: notify("info"),
    error: notify("error"),
    warning: notify("warning"),
}

export default function Toast() {
    return (
        <div
            class="pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col items-center gap-2"
            aria-live="polite"
        >
            <For each={messages()}>
                {(item) => {
                    const Icon = icons[item.type]
                    return (
                        <div
                            role={item.type === "error" ? "alert" : "status"}
                            class="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border bg-background py-1 pl-4 pr-1 text-sm text-foreground shadow-lg"
                        >
                            <Icon
                                size={18}
                                class="shrink-0"
                                color={
                                    item.type === "error" ? "hsl(var(--destructive))" : "var(--sea)"
                                }
                            />
                            <span class="min-w-0 break-words">{item.message}</span>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Dismiss"
                                className="shrink-0"
                                onClick={() => dismiss(item.id)}
                            >
                                <X />
                            </Button>
                        </div>
                    )
                }}
            </For>
        </div>
    )
}
