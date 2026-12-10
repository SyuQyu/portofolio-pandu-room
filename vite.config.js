import { defineConfig, runnerImport } from "vite"

const SITE = "https://ndu-porto.vercel.app"

// Search and link previews. The panels (About, Experience, Work, Contact) are built by
// script in the browser, so a crawler that does not run scripts would find four empty
// sections. At build time this writes the English panels into index.html (the browser
// renders them again in the visitor's language), and emits sitemap.xml next to it.
function seo() {
    return {
        name: "seo-prerender",
        apply: "build",
        async transformIndexHtml(html) {
            const { module } = await runnerImport("/data/render.js")
            return html.replace(
                /(<div class="section-detail-wrapper" data-render="(\w+)">)(<\/div>)/g,
                (m, open, name, close) => open + module.panelHtml(name, "en") + close,
            )
        },
        async generateBundle() {
            const today = new Date().toISOString().slice(0, 10)
            // The same portfolio as Markdown, for AI assistants (data/llms.js).
            const { module: llms } = await runnerImport("/data/llms.js")
            this.emitFile({ type: "asset", fileName: "llms.txt", source: llms.llmsTxt() })
            this.emitFile({
                type: "asset",
                fileName: "sitemap.xml",
                source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc><lastmod>${today}</lastmod></url>
</urlset>
`,
            })
        },
    }
}

export default defineConfig({
    plugins: [seo()],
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
