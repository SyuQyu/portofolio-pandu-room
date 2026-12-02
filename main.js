import './style.css'
import renderContent from './data/render.js'
import Experience from './Experience/Experience.js'

renderContent()
// Let the browser lay out and paint the page (and the welcome screen) first, then set
// up the 3D scene: two shorter tasks instead of one long one on a slow phone.
requestAnimationFrame(() => setTimeout(() => {
    const experience = new Experience(document.querySelector(".experience-canvas"))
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
