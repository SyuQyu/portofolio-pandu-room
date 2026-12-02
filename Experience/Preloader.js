import { EventEmitter } from "events";
import Experience from "./Experience.js"
import GSAP from 'gsap';
import convert from "./Utils/convertDivsToSpans.js";
import { homeScale, homeCamY } from "./World/Controls.js";

export default class Preloader extends EventEmitter {
    constructor() {
        super();
        this.experience = new Experience();
        this.scene = this.experience.scene;
        this.sizes = this.experience.sizes;
        this.resources = this.experience.resources;
        this.camera = this.experience.camera;
        this.world = this.experience.world;
        this.device = this.sizes.device;
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.controlsEnabled = false;

        this.sizes.on("switchdevice", (device) => {
            this.device = device;
        })

        this.world.on("worldready", () => {
            this.setAssets();
            this.playIntro();
        })
    }

    // "Skip intro": for visitors in a hurry (a recruiter between tabs). It plays the
    // rest of the intro at four times the speed, so the room still builds itself but
    // the page is ready in about a second.
    makeSkipButton() {
        const i18n = this.experience.i18n;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "skip-intro";
        btn.innerHTML = `<span></span><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m6 6 6 6-6 6M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        const label = () => { btn.firstChild.textContent = i18n.t("intro.skip"); };
        label();
        i18n.on("change", label);
        btn.addEventListener("click", () => this.skip());
        document.querySelector(".page").appendChild(btn);
        this.skipButton = btn;
    }

    skip() {
        this.skipRequested = true;
        this.hideSkip();
        // Still on the welcome line: finish it now, then straight on.
        if (this.timeline && this.timeline.progress() < 1) this.timeline.progress(1);
        if (this.welcomeShown) {
            this.removeEventListeners();
            this.playSecondIntro(true);
        }
    }

    hideSkip() {
        const btn = this.skipButton;
        if (!btn || btn.hidden) return;
        if (document.activeElement === btn) btn.blur();
        GSAP.to(btn, { autoAlpha: 0, duration: 0.25, onComplete: () => { btn.hidden = true; } });
    }

    setAssets() {
        convert(document.querySelector(".intro-text"));
        convert(document.querySelector(".hero-main-title"));
        convert(document.querySelector(".hero-main-description"));
        convert(document.querySelector(".hero-second-subheading"));
        convert(document.querySelector(".second-sub"));
        this.room = this.experience.world.room.actualRoom;
        this.roomChildren = this.experience.world.room.roomChildren;
        this.makeSkipButton();
    }
    firstIntro() {
        return new Promise((resolve, reject) => {
            this.timeline = new GSAP.timeline();
            this.timeline.set(".animatedis", { y: 0, yPercent: 100 });
            this.timeline.to(".preloader", {
                opacity: 0,
                delay: 1,
                onComplete: () => {
                    document.querySelector(".preloader").classList.add("hidden");
                }
            }).to(this.skipButton, { autoAlpha: 1, duration: 0.4 }, "<0.2")
            if (this.device === "desktop") {
                this.timeline.to(this.roomChildren.cube.scale, {
                    x: 1.2,
                    y: 1.2,
                    z: 1.2,
                    ease: "back.out(2.5)",
                    duration: .7
                }).to(this.room.position, {
                    x: -3.5,
                    ease: "power1.out",
                    duration: .7,
                })
            } else {
                this.timeline.to(this.roomChildren.cube.scale, {
                    x: 1.2,
                    y: 1.2,
                    z: 1.2,
                    ease: "back.out(2.5)",
                    duration: .7
                }).to(this.room.position, {
                    z: -3.5,
                    ease: "power1.out",
                    duration: .7,
                })
            }
            this.timeline.to(".intro-text .animatedis", {
                yPercent: 0,
                stagger: 0.07,
                ease: "back.out(1.2)",
            }).to(".arrow-svg-wrapper", {
                opacity: 1,
            }, "samearrow").to(".toggle-bar", {
                opacity: 1,
                onComplete: resolve
            }, "samearrow")

            if (this.reduceMotion) this.timeline.progress(1);
        })
    }

    secondIntro(fast) {
        return new Promise((resolve, reject) => {
            this.secondTimeline = new GSAP.timeline();
            if (fast) this.secondTimeline.timeScale(4);
            this.secondTimeline.to(".intro-text .animatedis", {
                yPercent: 100,
                stagger: 0.05,
                ease: "back.in(1.7)",
            }, "fadeout").to(".arrow-svg-wrapper", {
                opacity: 0,
            }, "fadeout")
                .to(this.room.position, {
                    x: 0,
                    y: 0,
                    z: 0,
                    ease: "power1.out",
                }, "same").to(this.room.scale, {
                    // Land on the scroll controls' home scale (smaller on phones) instead
                    // of snapping to it when they take over.
                    x: () => homeScale(this.device === "desktop", this.sizes),
                    y: () => homeScale(this.device === "desktop", this.sizes),
                    z: () => homeScale(this.device === "desktop", this.sizes),
                    ease: "power1.out",
                }, "same").to(this.roomChildren.cube.rotation, {
                    y: 2 * Math.PI + Math.PI / 20
                }, "same").to(this.roomChildren.cube.scale, {
                    x: 6,
                    y: 6,
                    z: 6,
                }, "same").to(this.camera.orthographicCamera.position, {
                    y: () => homeCamY(this.device === "desktop")
                }, "same").to(this.roomChildren.cube.position, {
                    x: -0.055508,
                    y: 1.79352,
                    z: -0.042768
                }, "same").set(this.roomChildren.body.scale, {
                    x: 1,
                    y: 1,
                    z: 1
                }).to(this.roomChildren.cube.scale, {
                    x: 0,
                    y: 0,
                    z: 0
                }, "sametime").to(".hero-main-title .animatedis", {
                    yPercent: 0,
                    stagger: 0.07,
                    ease: "back.out(1.7)",
                }, "sametime").to(".hero-main-description .animatedis", {
                    yPercent: 0,
                    stagger: 0.07,
                    ease: "back.out(1.7)",
                }, "sametime").to(".first-sub .animatedis", {
                    yPercent: 0,
                    stagger: 0.07,
                    ease: "back.out(1.7)",
                }, "sametime").to(".second-sub .animatedis", {
                    yPercent: 0,
                    stagger: 0.07,
                    ease: "back.out(1.7)",
                }, "sametime")
                // Scrolling unlocks here: the room and camera are already in place, so the
                // visitor can move on while the furniture keeps assembling around them.
                .call(() => this.enableControls(), null, "sametime+=0.2");

            // The furniture pops are the build-up moment. They used to run strictly one
            // after another (~8 s); overlapping them keeps the cascade but halves the wait.
            [
                "bed", "bed_body", "carpet", "clock", "table_pc_and_floor", "floor_table_item",
                "keyboard", "monster_truck_blue", "painting", "pc", "shelf",
                "storage_under_table", "succulent_plant", "wardrobe",
            ].forEach((name, i) => {
                this.secondTimeline.to(this.roomChildren[name].scale, {
                    x: 1,
                    y: 1,
                    z: 1,
                    ease: "back.out(2.2)",
                    duration: 0.4,
                }, i === 0 ? undefined : "-=0.22");
            });

            this.secondTimeline.to(this.roomChildren.pc_chair.scale, {
                x: 1,
                y: 1,
                z: 1,
                ease: "back.out(2.2)",
                duration: 0.4,
            }, "chairSame").to(this.roomChildren.pc_chair.rotation, {
                y: 4 * Math.PI + Math.PI / 9,
                ease: "power2.out",
                duration: 1,
            }).to(".arrow-svg-wrapper", {
                opacity: 1,
                onComplete: resolve
            }).set(this.roomChildren.mini_floor.scale, {
                x: 1,
                y: 1,
                z: 1,
            }, "chairSame")

            if (this.reduceMotion) this.secondTimeline.progress(1);

        })

    }

    onScroll(e) {
        if (e.deltaY > 0) {
            this.removeEventListeners();
            this.playSecondIntro();
        }
    }

    onKey(e) {
        // Keyboard visitors had no way past the intro before.
        if (["ArrowDown", "PageDown", " ", "Enter", "End"].includes(e.key)) {
            e.preventDefault();
            this.removeEventListeners();
            this.playSecondIntro();
        }
    }

    onTouch(e) {
        this.initialY = e.touches[0].clientY;
    }

    onTouchMove(e) {
        let currentY = e.touches[0].clientY;
        let difference = this.initialY - currentY;
        if (difference > 0) {
            this.removeEventListeners();
            this.playSecondIntro();
        }
        this.initialY = null;
    }

    removeEventListeners() {
        window.removeEventListener("wheel", this.scrollOnceEvent);
        window.removeEventListener("touchstart", this.touchStart);
        window.removeEventListener("touchmove", this.touchMove);
        window.removeEventListener("keydown", this.keyEvent);
    }

    async playIntro() {
        await this.firstIntro();
        this.welcomeShown = true;
        // Skip pressed while the welcome line was still coming in.
        if (this.skipRequested) {
            this.resources.startVideos();
            this.playSecondIntro(true);
            return;
        }
        // The room is not on screen yet: now fetch the screen and painting videos.
        this.resources.startVideos();
        this.moveFlag = true;
        this.scrollOnceEvent = this.onScroll.bind(this);
        this.touchStart = this.onTouch.bind(this);
        this.touchMove = this.onTouchMove.bind(this);
        window.addEventListener("wheel", this.scrollOnceEvent);
        window.addEventListener("touchstart", this.touchStart);
        window.addEventListener("touchmove", this.touchMove);
        this.keyEvent = this.onKey.bind(this);
        window.addEventListener("keydown", this.keyEvent);
        // Nobody scrolled within 5 s of the welcome line: open the room anyway.
        this.autoStart = setTimeout(() => {
            this.removeEventListeners();
            this.playSecondIntro();
        }, 5000);
    }

    async playSecondIntro(fast = false) {
        // Scroll, touch, key, skip and the 5 s timer can all ask; only the first one counts.
        if (this.secondStarted) return;
        this.secondStarted = true;
        clearTimeout(this.autoStart);
        this.hideSkip();
        this.moveFlag = false;
        this.scaleFlag = true;
        await this.secondIntro(fast);
        this.scaleFlag = false;
        this.enableControls();
        this.introDone = true;
        this.emit("introdone");
    }

    enableControls() {
        if (this.controlsEnabled) return;
        this.controlsEnabled = true;
        this.emit("enablecontrols");
    }

    move() {
        if (this.device === "desktop") {
            this.room.position.set(-1, 0, 0);
        } else {
            this.room.position.set(0, 0, -1);
        }
    }

    scale() {
        if (this.device === "desktop") {
            this.room.scale.set(.11, .11, .11);
        } else {
            this.room.scale.set(.07, .07, .07);
        }
    }

    update() {
        // if(this.moveFlag) {
        //     this.move();
        // }
        // if(this.scaleFlag) {
        //     this.scale();
        // }
    }
}
