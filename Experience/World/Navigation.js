import GSAP from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger.js";

// Jump navigation: the section rail, the Work part ticks and the inline Work index.
// Every jump is driven through ASScroll so ScrollTrigger (and the 3D timelines) see one
// continuous scroll, never a teleport.
const SECTIONS = ["home", "about", "experience", "projects", "contact"];
const WORK_PARTS = ["work-selected", "work-roblox", "work-renders", "work-github"];

export default class Navigation {
    constructor(asscroll) {
        this.asscroll = asscroll;
        this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
        this.nav = document.querySelector(".jump-nav");
        this.links = new Map();
        document.querySelectorAll(".jump-nav [data-jump]").forEach((a) => this.links.set(a.dataset.jump, a));
        this.proxy = { y: 0 };
        this.positions = {};
        this.last = { section: null, part: null, y: -1 };

        this.onClick = this.onClick.bind(this);
        this.cancel = this.cancel.bind(this);
        this.measure = this.measure.bind(this);
        this.tick = this.tick.bind(this);

        document.addEventListener("click", this.onClick);

        // Tabbing onto something fixed on screen (the rail, the theme toggle, the
        // buttons over the cat and the owner) must not move the page. ASScroll unfixes
        // its container for a frame on Tab so the browser can scroll focused content
        // into view, and for these fixed elements the browser scrolled the page away.
        // Put the scroll back where it was when Tab was pressed.
        const FIXED = ".jump-nav, .toggle-bar, .poke-target";
        window.addEventListener("keydown", (e) => {
            if (e.key === "Tab") this.tabFrom = this.asscroll.targetPos;
        }, { capture: true });
        document.addEventListener("focusin", (e) => {
            const from = this.tabFrom;
            this.tabFrom = null;
            if (from == null || !e.target.closest || !e.target.closest(FIXED)) return;
            const restore = () => {
                window.scrollTo(0, from);
                this.asscroll.currentPos = from;
            };
            restore();
            requestAnimationFrame(() => requestAnimationFrame(restore));
        });
        // Any manual input wins over a running jump.
        window.addEventListener("wheel", this.cancel, { capture: true, passive: true });
        window.addEventListener("touchstart", this.cancel, { capture: true, passive: true });
        window.addEventListener("keydown", (e) => {
            if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) this.cancel();
        }, { capture: true });

        ScrollTrigger.addEventListener("refresh", this.measure);
        this.measure();
        GSAP.ticker.add(this.tick);
        this.setVeil();
        this.show();
    }

    // Long jumps go through a curtain instead of racing the page (and the 3D room,
    // which trails the scroll by ~1 s) past everything in between.
    setVeil() {
        this.veil = document.createElement("div");
        this.veil.className = "jump-veil";
        this.veil.setAttribute("aria-hidden", "true");
        this.veil.innerHTML = `<span class="jump-veil-num"></span><span class="jump-veil-label"></span>`;
        // Inside .page, next to the rail, so the rail (and the theme toggle) stay above it.
        this.nav.before(this.veil);
        [this.veilNum, this.veilLabel] = this.veil.children;
    }

    show() {
        this.nav.classList.add("is-ready");
        if (this.reduce.matches) return;
        GSAP.from(".jump-list > li", {
            opacity: 0,
            x: -12,
            duration: 0.5,
            stagger: 0.06,
            ease: "power3.out",
            clearProps: "transform,opacity",
        });
    }

    scrollY() {
        return this.asscroll.currentPos;
    }

    docTop(el) {
        return el.getBoundingClientRect().top + this.scrollY();
    }

    maxScroll() {
        const wrapper = document.querySelector("[asscroll]");
        return Math.max(0, wrapper.getBoundingClientRect().height - window.innerHeight);
    }

    // Where each jump lands. Sections land on the panel itself (past its empty top
    // padding), so every 3D move before it has fully played.
    targetFor(key) {
        if (key === "home") return 0;
        const vh = window.innerHeight;
        // 3D renders live on the wall: land where the camera is fully on the frames
        // (the end of RenderFrames' "In" range, steps' top 25% above the screen).
        if (key === "work-renders") {
            const steps = document.querySelector(".renders");
            if (steps) return this.docTop(steps) + vh * 0.3;
        }
        if (WORK_PARTS.includes(key)) {
            const el = document.getElementById(key);
            return el ? this.docTop(el) - vh * 0.14 : null;
        }
        const section = document.getElementById(key);
        if (!section) return null;
        const intro = section.querySelector(".section-intro-wrapper");
        return this.docTop(intro);
    }

    measure() {
        [...SECTIONS, ...WORK_PARTS].forEach((key) => {
            const y = this.targetFor(key);
            if (y !== null) this.positions[key] = y;
        });
        this.last.y = -1;
    }

    onClick(e) {
        const link = e.target.closest("[data-jump]");
        if (!link) return;
        e.preventDefault();
        this.jumpTo(link.dataset.jump);
    }

    setScroll(y) {
        this.asscroll.currentPos = y;
        // Keep the native scroll position in step so keyboard and touch scrolling
        // continue from here instead of snapping back.
        window.scrollTo(0, y);
    }

    cancel() {
        // A curtain is short and must not be left half-drawn over the page.
        if (!this.tween || this.veiling) return;
        this.tween.kill();
        this.tween = null;
    }

    jumpTo(key) {
        const raw = this.targetFor(key);
        if (raw === null) return;
        const y = GSAP.utils.clamp(0, this.maxScroll(), raw);
        const from = this.scrollY();
        const distance = Math.abs(y - from);
        this.cancel();

        const done = () => {
            this.tween = null;
            this.focusTarget(key);
        };

        if (this.reduce.matches || distance < 2) {
            this.setScroll(y);
            ScrollTrigger.update();
            done();
            return;
        }

        if (distance > window.innerHeight * 1.2) {
            this.curtain(key, y, y > from ? 1 : -1, done);
            return;
        }

        // Short hops (the next part of Work, say) still glide.
        const duration = GSAP.utils.clamp(0.7, 1.1, 0.6 + distance / 4000);
        this.proxy.y = from;
        this.tween = GSAP.to(this.proxy, {
            y,
            duration,
            ease: "power3.inOut",
            onUpdate: () => this.setScroll(this.proxy.y),
            onComplete: done,
        });
    }

    // Close the curtain in the direction of travel, land with everything already in
    // place, open it the same way. ~1.3 s in all, and nothing races past underneath.
    curtain(key, y, dir, done) {
        const link = this.links.get(key);
        const label = link.querySelector(".jump-label") || link.querySelector(".jump-tip");
        // Work's parts carry their section's number.
        const num = link.querySelector(".jump-num") || link.closest(".jump-list > li").querySelector(".jump-num");
        this.veilNum.textContent = num ? num.textContent : "";
        this.veilLabel.textContent = label ? label.textContent : "";
        const accent = (link.getAttribute("style") || "").match(/--accent:\s*([^;]+)/) ||
            (link.closest(".jump-sub") && link.closest(".jump-sub").getAttribute("style").match(/--accent:\s*([^;]+)/));
        this.veil.style.setProperty("--accent", accent ? accent[1] : "var(--color-text)");

        const shut = "inset(0% 0% 0% 0%)";
        const below = "inset(100% 0% 0% 0%)";
        const above = "inset(0% 0% 100% 0%)";
        const words = [this.veilNum, this.veilLabel];

        this.veiling = true;
        this.tween = GSAP.timeline({
            onComplete: () => {
                this.veiling = false;
                done();
            },
        })
            .set(this.veil, { visibility: "visible", clipPath: dir > 0 ? below : above })
            .set(words, { opacity: 0, y: 14 * dir })
            .to(this.veil, { clipPath: shut, duration: 0.5, ease: "power3.inOut" })
            .to(words, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out", stagger: 0.05 }, "-=0.22")
            .call(() => this.land(y))
            // Hold for the room to settle and a frame or two to render behind the curtain.
            .to({}, { duration: 0.2 })
            .to(words, { opacity: 0, y: -10 * dir, duration: 0.25, ease: "power2.in" })
            .to(this.veil, { clipPath: dir > 0 ? above : below, duration: 0.6, ease: "power3.inOut" }, "-=0.1")
            .set(this.veil, { visibility: "hidden" });
    }

    // Jump straight there and finish every scrubbed animation, so the room is already in
    // its pose for this spot when the curtain opens instead of catching up after.
    land(y) {
        this.setScroll(y);
        ScrollTrigger.update();
        ScrollTrigger.getAll().forEach((st) => {
            const scrub = st.getTween && st.getTween();
            if (scrub) scrub.progress(1);
        });
    }

    focusTarget(key) {
        let el;
        if (key === "home") el = document.querySelector(".hero-main-title");
        else if (WORK_PARTS.includes(key)) el = document.getElementById(key);
        else el = document.querySelector(`#${key} .section-title`);
        if (el) el.focus({ preventScroll: true });
    }

    tick() {
        const y = this.scrollY();
        if (Math.abs(y - this.last.y) < 1) return;
        this.last.y = y;
        const probe = y + window.innerHeight * 0.5;

        let section = "home";
        SECTIONS.forEach((key) => {
            if (key !== "home" && this.positions[key] !== undefined && probe >= this.positions[key]) section = key;
        });

        let part = null;
        if (section === "projects") {
            WORK_PARTS.forEach((key) => {
                if (this.positions[key] !== undefined && probe >= this.positions[key]) part = key;
            });
            part = part || WORK_PARTS[0];
        }

        if (section !== this.last.section) {
            SECTIONS.forEach((key) => {
                const a = this.links.get(key);
                if (key === section) a.setAttribute("aria-current", "true");
                else a.removeAttribute("aria-current");
            });
            this.nav.dataset.section = section;
            this.last.section = section;
        }
        if (part !== this.last.part) {
            WORK_PARTS.forEach((key) => {
                const a = this.links.get(key);
                if (key === part) a.setAttribute("aria-current", "true");
                else a.removeAttribute("aria-current");
            });
            this.last.part = part;
        }
    }
}
