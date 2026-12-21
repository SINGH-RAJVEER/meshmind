import "@fontsource-variable/dm-sans"
import "@fontsource-variable/fraunces"
import { render } from "solid-js/web"
import "./index.css"
import App from "./App"
import { applyTheme } from "./components/ThemeToggle"

const root = document.getElementById("root")

if (!root) {
    throw new Error("Root element not found. Did you forget to add it to your index.html?")
}

applyTheme()
render(() => <App />, root)
