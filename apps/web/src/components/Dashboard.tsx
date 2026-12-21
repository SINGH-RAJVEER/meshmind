import type { CatalogModel } from "@meshmind/types"
import {
    ArrowUp,
    ChevronDown,
    Copy,
    FileText,
    Lightbulb,
    LoaderCircle,
    Menu,
    PenLine,
    Plus,
} from "lucide-solid"
import { createEffect, createSignal, For, onCleanup, Show } from "solid-js"
import { useFetchChatHistory, useSendMessageStream } from "../hooks/useChat"
import { useAuthStore } from "../store/authStore"
import { useChatStore } from "../store/chatStore"
import Attachments from "./Attachments"
import { Mesh } from "./Brand"
import ChatNavigation from "./ChatNavigation"
import MarkdownContent from "./MarkdownContent"
import { label } from "./ModelDetails"
import ModelExplorer from "./ModelExplorer"
import { PublisherMark } from "./PublisherMark"
import ThemeToggle from "./ThemeToggle"
import { toast } from "./Toast"
import { Button } from "./ui/button"
import "./dashboard.css"

const suggestions = [
    {
        icon: FileText,
        title: "Summarize notes",
        prompt: "Summarize my notes and highlight the key decisions.",
    },
    { icon: Lightbulb, title: "Explore an idea", prompt: "Help me think through this idea: " },
    { icon: PenLine, title: "Draft a message", prompt: "Draft a short message about " },
]

async function copyMessage(text: string) {
    try {
        await navigator.clipboard.writeText(text)
        toast.success("Response copied")
    } catch {
        toast.error("Select the text to copy it manually.")
    }
}

function Dashboard() {
    const { selectedConversation, setSelectedConversation, loading } = useChatStore()
    const { user } = useAuthStore()
    const [prompt, setPrompt] = createSignal("")
    const [exploring, setExploring] = createSignal(false)
    const [model, setModel] = createSignal<CatalogModel>()
    const [attachmentBusy, setAttachmentBusy] = createSignal(false)
    const [collapsed, setCollapsed] = createSignal(false)
    const [pending, setPending] = createSignal("")
    const [stream, setStream] = createSignal("")
    const { mutate: sendMessage } = useSendMessageStream()
    const { data, refetch } = useFetchChatHistory()
    const busy = () => attachmentBusy() || loading()
    const modelId = () => model()?.id || (!data.error && data()?.defaultModel) || ""
    const publisher = () => modelId().replace(/^~/, "").split("/")[0] || "openrouter"
    const modelName = () => {
        const chosen = model()
        if (chosen) return label(chosen)
        return (
            modelId()
                .split("/")
                .pop()
                ?.replace(/:free$/, "")
                .replaceAll("-", " ")
                .replace(/\b[a-z]/g, (c) => c.toUpperCase()) || "Default model"
        )
    }
    const messages = () => selectedConversation()?.messages ?? []
    const empty = () => !messages().length && !pending()
    const narrow = window.matchMedia("(max-width: 767px)")
    const [mobile, setMobile] = createSignal(narrow.matches)
    let drawer: HTMLDialogElement | undefined
    let input!: HTMLTextAreaElement
    let thread: HTMLDivElement | undefined
    const resize = () => setMobile(narrow.matches)
    narrow.addEventListener("change", resize)
    onCleanup(() => narrow.removeEventListener("change", resize))

    createEffect(() => {
        prompt()
        input.style.height = "auto"
        input.style.height = input.scrollHeight + "px"
    })
    createEffect(() => {
        messages()
        pending()
        stream()
        if (thread) thread.scrollTop = thread.scrollHeight
    })

    const submit = async (event: Event) => {
        event.preventDefault()
        const message = prompt().trim()
        if (!message || busy()) return
        setPending(message)
        setPrompt("")
        try {
            await sendMessage({
                message,
                model: model()?.id,
                conversationId: selectedConversation()?.id,
                onChunk: (chunk) => setStream((prev) => prev + chunk),
            })
        } catch {
            setPrompt(message)
            return
        } finally {
            setPending("")
            setStream("")
            if (!mobile()) input.focus()
        }
        await refetch()
    }

    function start() {
        setSelectedConversation(null)
        setPrompt("")
        input.focus()
    }

    const navigation = () => (
        <ChatNavigation
            collapsed={!mobile() && collapsed()}
            busy={busy()}
            mobile={mobile()}
            toggle={() => (mobile() ? drawer?.close() : setCollapsed((prev) => !prev))}
            start={start}
            openModels={() => setExploring(true)}
        />
    )

    return (
        <div class="chat-shell">
            <Show when={mobile()} fallback={navigation()}>
                <dialog
                    class="chat-drawer"
                    aria-label="Chat navigation"
                    ref={drawer}
                    onClick={(e) => {
                        if (e.target === drawer) drawer?.close()
                    }}
                >
                    {navigation()}
                </dialog>
            </Show>
            <main class="chat-main" classList={{ "empty-chat": empty() }}>
                <header class="chat-header">
                    <Show when={mobile()}>
                        <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Open navigation"
                            onClick={() => drawer?.showModal()}
                        >
                            <Menu />
                        </Button>
                    </Show>
                    <h1 class="truncate font-medium">
                        {messages()[0]?.user_message || "New conversation"}
                    </h1>
                    <Show when={mobile()}>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="New chat"
                            disabled={busy()}
                            onClick={start}
                        >
                            <Plus />
                        </Button>
                    </Show>
                    <ThemeToggle />
                </header>
                <Show
                    when={!empty()}
                    fallback={
                        <div class="chat-welcome">
                            <Mesh class="welcome-wave" />
                            <h2 class="font-wordmark">What’s on your mind?</h2>
                            <p>Ask a question or bring your own notes.</p>
                        </div>
                    }
                >
                    <div class="thread" ref={thread}>
                        <div class="chat-column">
                            <For each={messages()}>
                                {(message) => (
                                    <>
                                        <Show when={message.user_message}>
                                            {(text) => <p class="question">{text()}</p>}
                                        </Show>
                                        <Show when={message.bot_response}>
                                            {(text) => (
                                                <article class="answer">
                                                    <header>
                                                        <img src="/mesh.svg" alt="" />
                                                        MeshMind
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label="Copy response"
                                                            onClick={() => copyMessage(text())}
                                                        >
                                                            <Copy />
                                                        </Button>
                                                    </header>
                                                    <MarkdownContent content={text()} />
                                                </article>
                                            )}
                                        </Show>
                                    </>
                                )}
                            </For>
                            <Show when={pending()}>
                                <p class="question">{pending()}</p>
                                <article class="answer" aria-live="polite">
                                    <header>
                                        <img src="/mesh.svg" alt="" />
                                        MeshMind
                                    </header>
                                    <Show
                                        when={stream()}
                                        fallback={
                                            <span class="text-muted-foreground" role="status">
                                                Thinking…
                                            </span>
                                        }
                                    >
                                        <MarkdownContent content={stream()} />
                                    </Show>
                                </article>
                            </Show>
                        </div>
                    </div>
                </Show>
                <div class="chat-column compose-area">
                    <form class="composer" onSubmit={submit}>
                        <textarea
                            ref={input}
                            rows={1}
                            value={prompt()}
                            placeholder="Message MeshMind"
                            aria-label="Message MeshMind"
                            disabled={loading()}
                            onInput={(e) => setPrompt(e.currentTarget.value)}
                            onKeyDown={(e) => {
                                if (
                                    e.key === "Enter" &&
                                    !e.shiftKey &&
                                    !e.isComposing &&
                                    !mobile()
                                ) {
                                    e.preventDefault()
                                    e.currentTarget.form?.requestSubmit()
                                }
                            }}
                        />
                        <Attachments
                            busy={attachmentBusy()}
                            setBusy={setAttachmentBusy}
                            refreshHistory={async () => refetch()}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            className="model-picker"
                            aria-label="Choose chat model"
                            title={modelId()}
                            onClick={() => setExploring(true)}
                        >
                            <PublisherMark provider={publisher()} />
                            <span class="truncate">{modelName()}</span>
                            <ChevronDown />
                        </Button>
                        <Button
                            size="icon"
                            type="submit"
                            aria-label="Send message"
                            disabled={busy() || !prompt().trim()}
                        >
                            {loading() ? <LoaderCircle class="animate-spin" /> : <ArrowUp />}
                        </Button>
                    </form>
                    <Show when={empty()}>
                        <div class="starters">
                            <For each={suggestions}>
                                {(item) => (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setPrompt((prev) =>
                                                prev ? prev + "\n" + item.prompt : item.prompt
                                            )
                                            input.focus()
                                            input.setSelectionRange(
                                                input.value.length,
                                                input.value.length
                                            )
                                        }}
                                    >
                                        <item.icon />
                                        {item.title}
                                    </Button>
                                )}
                            </For>
                        </div>
                    </Show>
                </div>
            </main>
            <Show when={exploring()}>
                <ModelExplorer
                    userId={user()!.id}
                    current={model()}
                    choose={setModel}
                    close={() => setExploring(false)}
                />
            </Show>
        </div>
    )
}
export default Dashboard
