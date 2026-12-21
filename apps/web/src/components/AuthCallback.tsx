import { useNavigate, useSearchParams } from "@solidjs/router"
import { LoadingScreen } from "./Brand"
import { onMount } from "solid-js"
import { useAuthStore } from "../store/authStore"
import { toast } from "./Toast"

const delay = (ms: number) =>
    new Promise((resolve) => {
        window.setTimeout(resolve, ms)
    })

function AuthCallback() {
    const navigate = useNavigate()
    const { isAuthenticated, refreshSession } = useAuthStore()
    const [searchParams] = useSearchParams()

    onMount(() => {
        const handleCallback = async () => {
            if (searchParams["error"]) {
                toast.error(`Authentication failed: ${searchParams["error"]}`)
                navigate("/login")
                return
            }

            for (let attempt = 0; attempt < 3; attempt += 1) {
                const sessionResolved = await refreshSession()

                if (sessionResolved && isAuthenticated()) {
                    toast.success("Authentication successful")
                    navigate("/dashboard")
                    return
                }

                if (attempt < 2) {
                    await delay(400)
                }
            }

            toast.error("Unable to complete authentication")
            navigate("/login")
        }

        void handleCallback()
    })

    return <LoadingScreen message="Signing you in…" />
}

export default AuthCallback
