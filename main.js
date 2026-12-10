import './style.css'
import renderContent, { swapContent } from './data/render.js'
import { i18n } from './data/i18n.js'
import { setupCases } from './data/cases.js'
import Experience from './Experience/Experience.js'
import { inject as injectAnalytics } from '@vercel/analytics'
import { injectSpeedInsights } from '@vercel/speed-insights'

// Vercel Web Analytics (visits, referrers, countries) and Speed Insights (real-visitor
// Core Web Vitals). Both load their script from /_vercel/... on the deployed site only;
// in dev they log to the console instead of sending.
injectAnalytics()
injectSpeedInsights()

// The page's own text first (before the intro splits any of it into letters), then the
// panels, both in the visitor's language.
i18n.applyStatic()
renderContent()
setLanguageButton()
// Let the browser lay out and paint the page (and the welcome screen) first, then set
// up the 3D scene: two shorter tasks instead of one long one on a slow phone.
requestAnimationFrame(() => setTimeout(() => {
    const experience = new Experience(document.querySelector(".experience-canvas"))
    // Case studies; a shared #case-... link opens once the room has built.
    const cases = setupCases({
        lenis: () => experience.controls && experience.controls.lenis,
        // The monitor the case opens on, once the room and its actors are up.
        screen: () => experience.controls && experience.controls.screenFocus,
    })
    experience.preloader.once("introdone", () => {
        cases.openFromHash()
        window.addEventListener("hashchange", () => cases.openFromHash())
    })
    // Test hook only; stripped from production builds.
    if (import.meta.env.DEV) {
        window.__experience = experience
        import("gsap/ScrollTrigger.js").then(({ ScrollTrigger }) => { window.__ScrollTrigger = ScrollTrigger })
    }
}, 0))

// Images inside the panels load after ScrollTrigger measures the page.
window.addEventListener("load", () => {
    import("gsap/ScrollTrigger.js").then(({ ScrollTrigger }) => ScrollTrigger.refresh())
})

// EN / ID, next to the theme toggle. The panels change language in place; the page
// keeps its place, measured on whatever is in view.
function setLanguageButton() {
    const bar = document.querySelector(".toggle-bar")
    if (!bar) return
    const btn = document.createElement("button")
    btn.type = "button"
    btn.className = "sound-button lang-button"
    const sync = () => {
        btn.textContent = i18n.t("lang.short")
        btn.setAttribute("aria-label", i18n.t("lang.button"))
        btn.title = i18n.t("lang.button")
        btn.lang = i18n.lang === "en" ? "id" : "en"
    }
    btn.addEventListener("click", () => switchLanguage(i18n.lang === "en" ? "id" : "en"))
    bar.prepend(btn)
    i18n.on("change", sync)
    sync()
}

async function switchLanguage(lang) {
    const probe = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.35)
    const anchor = probe && probe.closest && probe.closest(".section") ? probe : null
    const before = anchor ? anchor.getBoundingClientRect().top : 0
    i18n.set(lang)
    swapContent(lang)
    const { ScrollTrigger } = await import("gsap/ScrollTrigger.js")
    ScrollTrigger.refresh()
    const controls = new Experience().controls
    if (anchor && anchor.isConnected && controls && controls.scroll) {
        const shift = anchor.getBoundingClientRect().top - before
        if (Math.abs(shift) > 1) controls.scroll.set(controls.scroll.y + shift)
    }
}
