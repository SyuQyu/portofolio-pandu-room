import GSAP from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger.js";

// Two motion patterns only, so nothing reads as the default "fade up everything":
//  1. Each panel's skewed title assembles once as the panel arrives (the loud moment).
//  2. Groups (facts, chips, entries, cards, tiles, renders, repos) settle in as one set
//     with a short stagger; imagery inside them settles from a slight zoom.
// Body paragraphs stay still. Nothing runs under prefers-reduced-motion.
const EASE = "power3.out";

export default class Reveals {
    constructor() {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        this.triggers = [];
        document.querySelectorAll(".section").forEach((section) => this.panel(section));
        this.groups();
    }

    // Fire once, whichever way the trigger is crossed (fast jumps can skip straight past it).
    once(trigger, start, play) {
        let played = false;
        const run = () => {
            if (played) return;
            played = true;
            play();
            st.kill();
        };
        const st = ScrollTrigger.create({ trigger, start, onEnter: run, onLeave: run, onEnterBack: run });
        this.triggers.push(st);
    }

    panel(section) {
        const intro = section.querySelector(".section-intro-wrapper");
        const title = intro.querySelector(".section-title-text");
        const decorations = intro.querySelectorAll(".section-title-decoration");
        const number = intro.querySelector(".section-number");
        // The title text is skewed with a CSS transform, so animate its wrapper box
        // (the h2) and let the decorations arrive by opacity alone.
        const h2 = intro.querySelector(".section-title");
        GSAP.set(h2, { y: 48 });
        GSAP.set([title, ...decorations, number].filter(Boolean), { opacity: 0 });

        this.once(intro, "top 80%", () => {
            GSAP.timeline({ defaults: { ease: EASE } })
                .to(h2, { y: 0, duration: 0.9 }, 0)
                .to(decorations, { opacity: 1, duration: 0.45, stagger: 0.09 }, 0)
                .to(title, { opacity: 1, duration: 0.6 }, 0.12)
                .to(number, { opacity: 1, duration: 0.5 }, 0.35);
        });
    }

    groups() {
        const groups = [
            [".section-lead, .cta, .work-index", null],
            [".facts", "> div"],
            [".chips", "> li"],
            [".entry", "> .entry-head, > .section-heading, > .position, > .position-role, > .section-text"],
            [".sub-title", null],
            [".cards", "> .card"],
            [".tiles", "> .tile"],
            [".renders", "> .render"],
            [".repos", "> li"],
        ];

        groups.forEach(([selector, children]) => {
            document.querySelectorAll(selector).forEach((group) => {
                if (!children) {
                    GSAP.set(group, { opacity: 0, y: 20 });
                    this.once(group, "top 88%", () =>
                        GSAP.to(group, { opacity: 1, y: 0, duration: 0.6, ease: EASE, clearProps: "transform" })
                    );
                    return;
                }
                // Cards, tiles and renders are tall: trigger each item on its own so the
                // ones lower down are not already finished by the time they scroll in.
                const items = group.querySelectorAll(children.split(",").map((c) => `:scope ${c.trim()}`).join(", "));
                if (!items.length) return;
                const tall = [".cards", ".tiles", ".renders"].includes(selector);
                const imgs = (list) => [...list].map((i) => i.querySelector("img")).filter(Boolean);

                GSAP.set(items, { opacity: 0, y: tall ? 32 : 14 });
                const pics = imgs(items);
                if (pics.length) GSAP.set(pics, { scale: 1.06 });

                const play = (list) => {
                    const tl = GSAP.timeline();
                    tl.to(list, {
                        opacity: 1,
                        y: 0,
                        duration: tall ? 0.8 : 0.5,
                        ease: EASE,
                        stagger: tall ? 0.1 : 0.035,
                        clearProps: "transform",
                    }, 0);
                    const pics = imgs(list);
                    if (pics.length) {
                        tl.to(pics, { scale: 1, duration: 1.2, ease: "power2.out", stagger: 0.1, clearProps: "transform" }, 0);
                    }
                };

                if (tall) {
                    items.forEach((item) => this.once(item, "top 90%", () => play([item])));
                } else {
                    this.once(group, "top 88%", () => play(items));
                }
            });
        });
    }
}
