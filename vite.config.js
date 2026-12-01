import { defineConfig } from "vite"

export default defineConfig({
    server: {
        // A build rewrites dist/ while the dev server watches it; on Windows the watcher
        // then hits a locked file (EBUSY) and the dev server exits.
        watch: { ignored: ["**/dist/**"] },
    },
    build: {
        // three.js alone is ~590 KB minified (~150 KB gzip) and cannot shrink further
        // without dropping features; it now ships as its own long-cached chunk.
        chunkSizeWarningLimit: 650,
        rollupOptions: {
            output: {
                // Vendor code changes far less often than the app: split it so a content
                // or style deploy does not make returning visitors re-download three/gsap.
                manualChunks(id) {
                    if (id.includes("node_modules/three/")) return "three"
                    if (id.includes("node_modules/gsap/") || id.includes("node_modules/@ashthornton/")) return "gsap"
                },
            },
        },
    },
})
