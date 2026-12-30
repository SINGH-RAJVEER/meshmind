import Passkeys from "./Passkeys"
import {
    Compass,
    LogOut,
    MessageSquare,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    Search,
    Trash2,
    X,
} from "lucide-solid"
import { createMemo, createSignal, For, Show } from "solid-js"
import { useDeleteChat } from "../hooks/useChat"
import { useLogout } from "../hooks/useLogout"
import { useAuthStore } from "../store/authStore"
import { useChatStore } from "../store/chatStore"
import { Wordmark } from "./Brand"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { Sidebar } from "./ui/sidebar"

export default function ChatNavigation(props: {
    collapsed: boolean
    mobile: boolean
    busy: boolean
    toggle: () => void
    openModels: () => void
    start: () => void
}) {
    const { chatHistory, selectedConversation, setSelectedConversation } = useChatStore()
    const { user } = useAuthStore()
    const { mutate: logout } = useLogout()
    const { mutate: remove } = useDeleteChat()
    const [query, setQuery] = createSignal("")
    const results = createMemo(() => {
        const term = query().trim().toLowerCase()
        return chatHistory().filter(
            (chat) =>
                !term ||
                chat.messages.some((message) =>
                    [message.user_message, message.bot_response].some((text) =>
                        text?.toLowerCase().includes(term)
                    )
                )
        )
    })

    function closeDrawer() {
        if (props.mobile) props.toggle()
    }

    return (
        <Sidebar class="chat-sidebar" collapsed={props.collapsed}>
            <header>
                <Show when={!props.collapsed}>
                    <Wordmark />
                </Show>
                <Button
                    size="icon"
                    variant="ghost"
                    onClick={props.toggle}
                    aria-label={props.collapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                    {props.mobile ? (
                        <X />
                    ) : props.collapsed ? (
                        <PanelLeftOpen />
                    ) : (
                        <PanelLeftClose />
                    )}
                </Button>
            </header>
            <nav aria-label="Chat">
                <Button
                    onClick={() => {
                        setQuery("")
                        closeDrawer()
                        props.start()
                    }}
                    disabled={props.busy}
                    aria-label="New chat"
                    title="New chat"
                >
                    <Plus />
                    <Show when={!props.collapsed}>New chat</Show>
                </Button>
                <Button
                    variant="ghost"
                    aria-label="Model explorer"
                    title="Model explorer"
                    onClick={() => {
                        closeDrawer()
                        props.openModels()
                    }}
                >
                    <Compass />
                    <Show when={!props.collapsed}>Model explorer</Show>
                </Button>
                <Passkeys collapsed={props.collapsed} />
            </nav>
            <Show when={!props.collapsed}>
                <div class="relative mx-4 mt-3">
                    <Search size={15} class="absolute left-3 top-3 text-muted-foreground" />
                    <Input
                        type="search"
                        aria-label="Search recent chats"
                        placeholder="Search recent chats"
                        value={query()}
                        onInput={(e) => setQuery(e.currentTarget.value)}
                    />
                </div>
                <h2 class="recent-label">Recent chats</h2>
                <div class="chat-history">
                    <For
                        each={results()}
                        fallback={
                            <p class="px-3 text-sm text-muted-foreground">
                                {query()
                                    ? "No matching chats"
                                    : "Your conversations will appear here."}
                            </p>
                        }
                    >
                        {(chat) => (
                            <div
                                class="history-entry"
                                classList={{ active: selectedConversation()?.id === chat.id }}
                            >
                                <Button
                                    variant="ghost"
                                    disabled={props.busy}
                                    onClick={() => {
                                        setSelectedConversation(chat)
                                        closeDrawer()
                                    }}
                                >
                                    <MessageSquare />
                                    <span class="min-w-0 text-left">
                                        <span class="block truncate">
                                            {chat.messages[0]?.user_message || "New conversation"}
                                        </span>
                                        <Show when={chat.summary}>
                                            <span class="block truncate text-xs text-muted-foreground">
                                                {chat.summary}
                                            </span>
                                        </Show>
                                    </span>
                                </Button>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Delete conversation"
                                    disabled={props.busy}
                                    onClick={() => {
                                        if (
                                            window.confirm(
                                                "Delete this conversation and its attachments?"
                                            )
                                        )
                                            void remove(chat.id)
                                    }}
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                        )}
                    </For>
                </div>
            </Show>
            <footer>
                <Show when={!props.collapsed}>
                    <span class="avatar">{user()?.username.slice(0, 2).toUpperCase()}</span>
                    <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-semibold">{user()?.username}</p>
                        <p class="truncate text-xs text-muted-foreground">{user()?.email}</p>
                    </div>
                </Show>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Log out"
                    title="Log out"
                    disabled={props.busy}
                    onClick={() => logout()}
                >
                    <LogOut />
                </Button>
            </footer>
        </Sidebar>
    )
}
