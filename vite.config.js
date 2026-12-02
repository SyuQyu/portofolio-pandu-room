import { defineConfig } from "vite"

export default defineConfig({
    server: {
        // A build rewrites dist/ while the dev server watches it; on Windows the watcher
        // then hits a locked file (EBUSY) and the dev server exits.
        watch: { ignored: ["**/dist/**"] },
    },
    build: {
        // three.js alone is ~600 KB minified (~150 KB gzip) and cannot shrink further
        // without dropping features; it ships as its own long-cached chunk.
        chunkSizeWarningLimit: 700,
        rolldownOptions: {
            output: {
                // Vendor code changes far less often than the app: split it so a content
                // or style deploy does not make returning visitors re-download three/gsap.
                codeSplitting: {
                    groups: [
                        { name: "three", test: /node_modules[\/]three[\/]/ },
                        { name: "gsap", test: /node_modules[\/](gsap|lenis)[\/]/ },
                    ],
                },
            },
        },
    },
})
