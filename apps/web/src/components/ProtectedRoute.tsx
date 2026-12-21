import type { RouteSectionProps } from "@solidjs/router"
import { Navigate } from "@solidjs/router"
import { LoadingScreen } from "./Brand"
import { Show } from "solid-js"
import { useAuthStore } from "../store/authStore"

const ProtectedRoute = (props: RouteSectionProps) => {
    const { isAuthenticated, isReady } = useAuthStore()

    return (
        <Show when={isReady()} fallback={<LoadingScreen message="Opening your workspace…" />}>
            <Show when={isAuthenticated()} fallback={<Navigate href="/login" />}>
                {props.children}
            </Show>
        </Show>
    )
}

export default ProtectedRoute
