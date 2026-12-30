import { KeyRound, Trash2, X } from "lucide-solid"
import { createSignal, For, Show } from "solid-js"
import { Portal } from "solid-js/web"
import axiosInstance from "../api/axiosInstance"
import { authClient, supportsPasskeys } from "../api/passkeys"
import { Button } from "./ui/button"
import { Input } from "./ui/input"

interface Credential {
    id: string
    name?: string
    createdAt: string
}

export default function Passkeys(props: { collapsed: boolean }) {
    let dialog!: HTMLDialogElement
    const [keys, setKeys] = createSignal<Credential[]>([])
    const [busy, setBusy] = createSignal(false)
    const [error, setError] = createSignal("")
    async function refresh(action?: () => Promise<void>) {
        setBusy(true)
        setError("")
        try {
            await action?.()
            const { data } = await axiosInstance.get<Credential[]>(
                "/auth/passkey/list-user-passkeys"
            )
            setKeys(data)
        } catch {
            setError("Could not update passkeys. Sign in again and retry.")
        } finally {
            setBusy(false)
        }
    }
    function add(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
        event.preventDefault()
        const form = event.currentTarget
        const name = String(new FormData(form).get("name")).trim()
        if (!name || busy()) return
        void refresh(async () => {
            const result = await authClient.passkey.addPasskey({ name })
            if (result.error) setError(result.error.message || "Passkey setup was cancelled.")
            else form.reset()
        })
    }
    return (
        <>
            <Button
                variant="ghost"
                aria-label="Passkeys"
                title="Passkeys"
                onClick={() => {
                    dialog.showModal()
                    void refresh()
                }}
            >
                <KeyRound />
                <Show when={!props.collapsed}>Passkeys</Show>
            </Button>
            <Portal>
                <dialog
                    ref={dialog}
                    aria-labelledby="passkey-title"
                    class="m-auto w-[min(92vw,420px)] rounded-xl bg-background p-6 text-foreground shadow-xl backdrop:bg-black/50"
                >
                    <header class="flex items-center justify-between">
                        <h2 id="passkey-title" class="text-xl font-semibold">
                            Passkeys
                        </h2>
                        <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Close passkeys"
                            onClick={() => dialog.close()}
                        >
                            <X />
                        </Button>
                    </header>
                    <p class="my-4 text-sm text-muted-foreground">
                        Sign in with your fingerprint, face, device PIN or security key.
                    </p>
                    <For each={keys()}>
                        {(key) => (
                            <div class="flex items-center justify-between gap-3 border-b py-2 text-sm">
                                <span class="truncate">
                                    {key.name || "Passkey"} ·{" "}
                                    {new Date(key.createdAt).toLocaleDateString()}
                                </span>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    disabled={busy()}
                                    aria-label={`Remove ${key.name || "passkey"}`}
                                    onClick={() => {
                                        if (window.confirm("Remove this passkey from MeshMind?"))
                                            void refresh(async () => {
                                                await axiosInstance.post(
                                                    "/auth/passkey/delete-passkey",
                                                    { id: key.id }
                                                )
                                            })
                                    }}
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                        )}
                    </For>
                    <Show when={error()}>
                        <p role="alert" class="mt-3 text-sm text-destructive">
                            {error()}
                        </p>
                    </Show>
                    <Show
                        when={supportsPasskeys}
                        fallback={<p>This browser cannot create passkeys.</p>}
                    >
                        <form onSubmit={add} class="mt-5 grid gap-3">
                            <label class="text-sm">
                                Passkey name
                                <Input
                                    className="mt-2"
                                    name="name"
                                    placeholder="My laptop"
                                    maxlength={64}
                                    required
                                />
                            </label>
                            <Button type="submit" disabled={busy()}>
                                Add passkey
                            </Button>
                        </form>
                    </Show>
                </dialog>
            </Portal>
        </>
    )
}
