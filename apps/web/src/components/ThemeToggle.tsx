import { Moon, Sun } from "lucide-solid"
import { createSignal } from "solid-js"
import { Button } from "./ui/button"

const getSystemTheme = () =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"

const getInitialTheme = () => {
    if (typeof window === "undefined") return "light"
    const savedTheme = localStorage.getItem("theme")
    return savedTheme === "dark" || savedTheme === "light" ? savedTheme : getSystemTheme()
}

const [theme, setTheme] = createSignal<"dark" | "light">(getInitialTheme())

export function applyTheme() {
    document.documentElement.classList.toggle("dark", theme() === "dark")
}

export default function ThemeToggle() {
    const toggleTheme = () => {
        setTheme(theme() === "dark" ? "light" : "dark")
        applyTheme()
        localStorage.setItem("theme", theme())
    }
    return (
        <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={toggleTheme}>
            {theme() === "dark" ? <Sun /> : <Moon />}
        </Button>
    )
}
