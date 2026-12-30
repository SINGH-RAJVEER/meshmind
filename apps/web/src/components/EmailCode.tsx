import { ArrowRight } from "lucide-solid"
import { createSignal, Show } from "solid-js"
import { isAxiosError } from "axios"
import axiosInstance from "../api/axiosInstance"
import { Button } from "./ui/button"
import { Input } from "./ui/input"

export default function EmailCode(props: {
    busy: boolean
    setBusy: (busy: boolean) => void
    signedIn: () => Promise<void>
}) {
    const [address, setAddress] = createSignal("")
    const [error, setError] = createSignal("")
    async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
        event.preventDefault()
        if (props.busy) return
        const form = new FormData(event.currentTarget)
        props.setBusy(true)
        setError("")
        try {
            if (!address()) {
                const email = String(form.get("email")).trim()
                await axiosInstance.post("/auth/email-otp/send-verification-otp", {
                    email,
                    type: "sign-in",
                })
                setAddress(email)
            } else {
                await axiosInstance.post("/auth/sign-in/email-otp", {
                    email: address(),
                    otp: String(form.get("otp")),
                })
                await props.signedIn()
            }
        } catch (err) {
            setError(
                isAxiosError(err) && err.response?.status === 429
                    ? "Too many attempts. Try again in a minute."
                    : address()
                      ? "Check your code or request a new one."
                      : "Unable to send a code. Try again later."
            )
        } finally {
            props.setBusy(false)
        }
    }
    return (
        <>
            <p aria-live="polite" class="break-words">
                {address()
                    ? `Check ${address()} for your six-digit code. It expires in five minutes.`
                    : "Enter your email to sign in or create an account."}
            </p>
            <form onSubmit={submit}>
                <Show
                    when={address()}
                    fallback={
                        <label>
                            Email address
                            <Input
                                name="email"
                                type="email"
                                autoComplete="email"
                                placeholder="you@example.com"
                                required
                            />
                        </label>
                    }
                >
                    <label>
                        Sign-in code
                        <Input
                            name="otp"
                            inputmode="numeric"
                            pattern="[0-9]{6}"
                            maxlength={6}
                            autoComplete="one-time-code"
                            required
                        />
                    </label>
                </Show>
                <Show when={error()}>
                    <span role="alert" class="text-destructive">
                        {error()}
                    </span>
                </Show>
                <Button type="submit" disabled={props.busy}>
                    {address() ? "Sign in" : "Send code"}
                    <ArrowRight />
                </Button>
                <Show when={address()}>
                    <Button
                        type="button"
                        variant="link"
                        disabled={props.busy}
                        onClick={() => {
                            setAddress("")
                            setError("")
                        }}
                    >
                        Change email or request another code
                    </Button>
                </Show>
            </form>
        </>
    )
}
