import type { RouteSectionProps } from "@solidjs/router"
import { Navigate, Route, Router } from "@solidjs/router"
import AuthCallback from "./components/AuthCallback"
import Dashboard from "./components/Dashboard"
import GitHubCallback from "./components/GitHubCallback"
import AuthScreen from "./components/AuthScreen"
import ProtectedRoute from "./components/ProtectedRoute"
import Toast from "./components/Toast"
import { AuthProvider } from "./store/authStore"
import { ChatProvider } from "./store/chatStore"

const AppShell = (props: RouteSectionProps) => (
    <div className="min-h-screen bg-background">{props.children}</div>
)

function App() {
    return (
        <AuthProvider>
            <Router root={AppShell}>
                <Route path="/register" component={() => <AuthScreen register />} />
                <Route path="/login" component={() => <AuthScreen />} />
                <Route path="/auth/callback" component={AuthCallback} />
                <Route path="/auth/github/callback" component={GitHubCallback} />

                <Route component={ProtectedRoute}>
                    <Route
                        path="/dashboard"
                        component={() => (
                            <ChatProvider>
                                <Dashboard />
                            </ChatProvider>
                        )}
                    />
                </Route>

                <Route path="/" component={() => <Navigate href="/login" />} />
            </Router>
            <Toast />
        </AuthProvider>
    )
}

export default App
