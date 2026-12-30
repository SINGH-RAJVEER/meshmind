import { isAxiosError } from "axios"
import { createContext, createSignal, type JSX, onMount, useContext } from "solid-js"
import authAPI from "../api/authApi"

interface User {
    id: string
    username: string
    email: string
}

interface AuthContextType {
    user: () => User | null
    token: () => string | null
    isReady: () => boolean
    unavailable: () => boolean
    isAuthenticated: () => boolean
    updateAuth: (userData: User | null, authToken: string | null) => void
    refreshSession: () => Promise<boolean>
    logout: () => void
}

const AuthContext = createContext<AuthContextType>()

type SessionResponse = {
    user?: {
        id: string
        email: string
        name?: string | null
        username?: string | null
    } | null
} | null

export function AuthProvider(props: { children: JSX.Element }) {
    const [user, setUser] = createSignal<User | null>(null)
    const [token, setToken] = createSignal<string | null>(
        typeof window !== "undefined" ? localStorage.getItem("auth-token") : null
    )
    const [sessionAuthenticated, setSessionAuthenticated] = createSignal(false)
    const [unavailable, setUnavailable] = createSignal(false)
    const [isReady, setIsReady] = createSignal(false)

    const normalizeUser = (userData: {
        id: string
        email: string
        username?: string | null
        name?: string | null
    }): User => ({
        id: userData.id,
        email: userData.email,
        username:
            userData.username || userData.name || userData.email.split("@")[0] || "MeshMind User",
    })

    const updateAuth = (userData: User | null, authToken: string | null) => {
        setUser(userData)
        setToken(authToken)
        setSessionAuthenticated(Boolean(userData) || Boolean(authToken))

        if (authToken) {
            localStorage.setItem("auth-token", authToken)
        } else {
            localStorage.removeItem("auth-token")
        }
    }

    const clearAuthState = () => {
        setUser(null)
        setToken(null)
        setSessionAuthenticated(false)
        localStorage.removeItem("auth-token")
    }

    const extractSessionUser = (session: SessionResponse) => {
        if (!session || !session.user) {
            return null
        }

        return session.user
    }

    const refreshSession = async () => {
        try {
            const session = (await authAPI.getSession()) as SessionResponse
            setUnavailable(false)
            const sessionUser = extractSessionUser(session)

            if (!sessionUser) {
                clearAuthState()
                return false
            }

            setUser(normalizeUser(sessionUser))
            setSessionAuthenticated(true)
            return true
        } catch (error) {
            setUnavailable(isAxiosError(error) && error.response?.status === 503)
            clearAuthState()
            return false
        } finally {
            setIsReady(true)
        }
    }

    onMount(() => {
        void refreshSession()
    })

    const logout = () => {
        clearAuthState()
    }

    const value: AuthContextType = {
        user,
        token,
        isReady,
        unavailable,
        isAuthenticated: () => sessionAuthenticated() && !!user(),
        updateAuth,
        refreshSession,
        logout,
    }

    return <AuthContext.Provider value={value}>{props.children}</AuthContext.Provider>
}

export function useAuthStore() {
    const context = useContext(AuthContext)
    if (!context) {
        throw new Error("useAuthStore must be used within AuthProvider")
    }
    return context
}
