import { A, useNavigate } from "@solidjs/router"
import { ArrowRight, Eye, EyeOff, Github, KeyRound } from "lucide-solid"
import { createSignal, Show } from "solid-js"
import { authClient, supportsPasskeys } from "../api/passkeys"
import { useAuthStore } from "../store/authStore"
import EmailCode from "./EmailCode"
import authAPI from "../api/authApi"
import { useLogin } from "../hooks/useLogin"
import { useRegister } from "../hooks/useRegister"
import { Mesh, Wordmark } from "./Brand"
import ThemeToggle from "./ThemeToggle"
import { toast } from "./Toast"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { Separator } from "./ui/separator"
import "./auth.css"

const GoogleLogo = () => (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
        <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.6v2.99h3.87c2.27-2.09 3.57-5.18 3.57-8.62Z"
        />
        <path
            fill="#34A853"
            d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-2.99c-1.07.72-2.44 1.15-4.08 1.15-3.13 0-5.79-2.11-6.74-4.96H1.26v3.09A12 12 0 0 0 12 24Z"
        />
        <path
            fill="#FBBC05"
            d="M5.26 14.29A7.2 7.2 0 0 1 4.88 12c0-.79.14-1.56.38-2.29V6.62H1.26A12 12 0 0 0 0 12c0 1.94.46 3.78 1.26 5.38l4-3.09Z"
        />
        <path
            fill="#EA4335"
            d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.2 15.23 0 12 0A12 12 0 0 0 1.26 6.62l4 3.09c.95-2.85 3.61-4.94 6.74-4.94Z"
        />
    </svg>
)

export default function AuthScreen(props: { register?: boolean }) {
    const emailCode = import.meta.env["VITE_EMAIL_CODE"] === "true"
    const navigate = useNavigate()
    const { refreshSession, unavailable } = useAuthStore()
    async function signedIn() {
        if (!(await refreshSession())) throw new Error("Session unavailable")
        navigate("/dashboard")
    }
    async function signInWithPasskey() {
        setConnecting(true)
        try {
            const result = await authClient.signIn.passkey()
            if (result.error) toast.error(result.error.message || "Passkey sign-in was cancelled.")
            else await signedIn()
        } catch {
            toast.error("Could not sign in with this passkey.")
        } finally {
            setConnecting(false)
        }
    }
    const auth = props.register ? useRegister() : useLogin()
    const [connecting, setConnecting] = createSignal(false)
    const [visible, setVisible] = createSignal(false)
    const busy = () => auth.isPending() || connecting() || unavailable()

    function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
        event.preventDefault()
        if (busy()) return
        const form = new FormData(event.currentTarget)
        const password = String(form.get("password"))
        if (props.register && password !== form.get("confirm-password")) {
            toast.error("Passwords do not match")
            return
        }
        void auth.mutate({
            username: String(form.get("username") ?? ""),
            email: String(form.get("email")),
            password,
        })
    }

    async function connect(provider: "google" | "github") {
        try {
            setConnecting(true)
            await authAPI.signInWithOAuth(provider)
        } catch {
            toast.error(`Failed to redirect to ${provider}`)
            setConnecting(false)
        }
    }

    return (
        <main class="auth-page">
            <header>
                <Wordmark />
                <ThemeToggle />
            </header>
            <section class="auth-art" aria-label="MeshMind">
                <h2 class="font-wordmark">
                    Your notes.
                    <br />
                    Your models.
                    <br />
                    <em>One conversation.</em>
                </h2>
                <Mesh class="auth-wave" />
            </section>
            <section class="auth-panel">
                <div>
                    <h1 class="font-wordmark">
                        {emailCode
                            ? "Sign in to MeshMind"
                            : props.register
                              ? "Create an account"
                              : "Welcome back"}
                    </h1>
                    <Show when={unavailable()}>
                        <p role="status">
                            Sign-in is temporarily unavailable.{" "}
                            <Button
                                variant="link"
                                className="p-0"
                                onClick={() => void refreshSession()}
                            >
                                Try again
                            </Button>
                        </p>
                    </Show>
                    <Show
                        when={!emailCode}
                        fallback={
                            <EmailCode busy={busy()} setBusy={setConnecting} signedIn={signedIn} />
                        }
                    >
                        <p>
                            {props.register ? "Already have an account?" : "New to MeshMind?"}{" "}
                            <A href={props.register ? "/login" : "/register"}>
                                {props.register ? "Sign in" : "Sign up"}
                            </A>
                        </p>
                        <form onSubmit={submit}>
                            <Show when={props.register}>
                                <label>
                                    Username
                                    <Input
                                        name="username"
                                        autoComplete="username"
                                        required
                                        placeholder="Your name"
                                    />
                                </label>
                            </Show>
                            <label>
                                Email address
                                <Input
                                    name="email"
                                    type="email"
                                    autoComplete="email"
                                    required
                                    placeholder="you@example.com"
                                />
                            </label>
                            <div class="relative">
                                <label for="password">Password</label>
                                <Input
                                    id="password"
                                    name="password"
                                    type={visible() ? "text" : "password"}
                                    autoComplete={
                                        props.register ? "new-password" : "current-password"
                                    }
                                    minLength={props.register ? 8 : undefined}
                                    required
                                    placeholder={
                                        props.register
                                            ? "At least 8 characters"
                                            : "Enter your password"
                                    }
                                />
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label={visible() ? "Hide password" : "Show password"}
                                    className="absolute bottom-1 right-1 text-muted-foreground"
                                    onClick={() => setVisible(!visible())}
                                >
                                    {visible() ? <EyeOff /> : <Eye />}
                                </Button>
                            </div>
                            <Show when={props.register}>
                                <label>
                                    Confirm password
                                    <Input
                                        name="confirm-password"
                                        type={visible() ? "text" : "password"}
                                        autoComplete="new-password"
                                        required
                                        placeholder="Repeat your password"
                                    />
                                </label>
                            </Show>
                            <Button type="submit" disabled={busy()}>
                                {props.register
                                    ? auth.isPending()
                                        ? "Creating account…"
                                        : "Sign up with email"
                                    : auth.isPending()
                                      ? "Signing in…"
                                      : "Sign in with email"}
                                <ArrowRight />
                            </Button>
                        </form>
                    </Show>
                    <Show when={!emailCode || supportsPasskeys}>
                        <div class="flex items-center gap-4 my-6 text-xs text-muted-foreground">
                            <Separator className="flex-1" /> Or continue with{" "}
                            <Separator className="flex-1" />
                        </div>
                    </Show>
                    <Show when={supportsPasskeys && (emailCode || !props.register)}>
                        <Button
                            variant="outline"
                            className="mb-3 w-full"
                            disabled={busy()}
                            onClick={signInWithPasskey}
                        >
                            <KeyRound />
                            Sign in with a passkey
                        </Button>
                    </Show>
                    <Show when={!emailCode}>
                        <div class="auth-providers">
                            <Show when={import.meta.env["VITE_GOOGLE_CLIENT_ID"]}>
                                <Button
                                    variant="outline"
                                    disabled={busy()}
                                    onClick={() => connect("google")}
                                >
                                    <GoogleLogo /> Google
                                </Button>
                            </Show>
                            <Button
                                variant="outline"
                                disabled={busy()}
                                onClick={() => connect("github")}
                            >
                                <Github /> GitHub
                            </Button>
                        </div>
                    </Show>
                </div>
            </section>
        </main>
    )
}
