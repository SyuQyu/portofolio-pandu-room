import './style.css'
import renderContent from './data/render.js'
import Experience from './Experience/Experience.js'

renderContent()
const experience = new Experience(document.querySelector(".experience-canvas"))

// Images inside the panels load after ScrollTrigger measures the page.
window.addEventListener("load", () => {
    import("gsap/ScrollTrigger.js").then(({ ScrollTrigger }) => ScrollTrigger.refresh())
})
