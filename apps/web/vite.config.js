import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vite"
import solidPlugin from "vite-plugin-solid"

export default defineConfig({
    envDir: fileURLToPath(new URL("../..", import.meta.url)),
    plugins: [solidPlugin()],
    // Serve publisher icons as cacheable files only when their rows become visible.
    build: { assetsInlineLimit: 0 },
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
    optimizeDeps: {
        esbuildOptions: {
            target: "esnext",
        },
    },
})
