import { FileText, Loader, Paperclip, X } from "lucide-solid"
import { createResource, For, Show } from "solid-js"
import axiosInstance from "../api/axiosInstance"
import { useChatStore } from "../store/chatStore"
import { toast } from "./Toast"
import { Button } from "./ui/button"

interface Attachment {
    id: string
    conversationId: string
    name: string
}

export default function Attachments(props: {
    busy: boolean
    setBusy: (busy: boolean) => void
    refreshHistory: () => Promise<unknown> | undefined
}) {
    const { selectedConversation, setSelectedConversation, loading } = useChatStore()
    const conversationId = () => selectedConversation()?.id
    let picker: HTMLInputElement | undefined
    const [files, { refetch }] = createResource(conversationId, async (id) => {
        try {
            return (await axiosInstance.get<Attachment[]>(`/documents/${id}`)).data
        } catch {
            toast.error("Could not load attachments")
            return []
        }
    })

    const upload = async (file: File) => {
        if (file.size > 256 * 1024 || !/\.(md|txt)$/i.test(file.name)) {
            toast.error("Choose a .txt or .md file up to 256 KiB")
            return
        }
        const id = conversationId()
        const body = new FormData()
        body.append("file", file)
        if (id) body.append("conversationId", id)
        props.setBusy(true)
        try {
            const { data } = await axiosInstance.post<Attachment>("/documents", body, {
                headers: { "Content-Type": "multipart/form-data" },
            })
            if (!id && !conversationId()) {
                setSelectedConversation({ id: data.conversationId, messages: [] })
                await props.refreshHistory()
            } else if (id === conversationId()) {
                await refetch()
            }
        } catch {
            toast.error("Could not attach file. Check that it contains UTF-8 text.")
        } finally {
            props.setBusy(false)
        }
    }

    const remove = async (file: Attachment) => {
        props.setBusy(true)
        try {
            await axiosInstance.delete(`/documents/${file.id}`)
            await refetch()
        } catch {
            toast.error("Could not remove attachment")
        } finally {
            props.setBusy(false)
        }
    }

    return (
        <>
            <Show when={files()?.some((file) => file.conversationId === conversationId())}>
                <ul
                    className="flex w-full gap-3 overflow-x-auto text-xs text-muted-foreground"
                    aria-label="Files in this conversation"
                >
                    <For each={files()?.filter((file) => file.conversationId === conversationId())}>
                        {(file) => (
                            <li className="flex shrink-0 items-center gap-1">
                                <FileText className="size-4" />
                                <span className="max-w-40 truncate" title={file.name}>
                                    {file.name}
                                </span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    disabled={props.busy || loading()}
                                    aria-label={`Remove ${file.name}`}
                                    onClick={() => void remove(file)}
                                >
                                    <X />
                                </Button>
                            </li>
                        )}
                    </For>
                </ul>
            </Show>
            <input
                type="file"
                hidden
                ref={picker}
                accept=".txt,.md"
                onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    event.currentTarget.value = ""
                    if (file) void upload(file)
                }}
            />
            <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-11 shrink-0 text-muted-foreground"
                aria-label="Attach a text or Markdown file"
                title="Attach .txt or .md up to 256 KiB"
                disabled={props.busy || loading()}
                onClick={() => picker?.click()}
            >
                <Show when={props.busy} fallback={<Paperclip />}>
                    <Loader className="animate-spin" />
                </Show>
            </Button>
        </>
    )
}
