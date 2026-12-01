import Experience from "../Experience.js"
import GSAP from 'gsap';
import { ScrollTrigger } from "gsap/ScrollTrigger.js";
import ASScroll from '@ashthornton/asscroll'
import Navigation from "./Navigation.js"
import Reveals from "./Reveals.js"

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// Camera/room moves trail the scroll by a little over a second and ease in and out of
// each spacer, so a flick of the wheel never makes the room lurch. Reduced motion: no lag.
const MOVE_SCRUB = reduceMotion ? true : 1.2;
const PANEL_SCRUB = reduceMotion ? true : 0.8;
const MOVE_EASE = "sine.inOut";
const DESKTOP_QUERY = "(min-width: 969px)";

const MOVES = [".first-move", ".second-move", ".third-move", ".fourth-move"];

// Room scale at the home pose. The intro (Preloader) tweens to the same value, so the
// room doesn't jump in size when scrolling unlocks.
// The orthographic frustum is fixed in height, so at scale 1 the room is ~0.98 x the
// viewport height wide. On a portrait phone 0.6 made it wider than the screen (cut off
// left and right, under the nav rail); fit it to 84% of the width instead, which leaves
// the rail's 30px strip clear on both sides.
const ROOM_WIDTH_PER_HEIGHT = 0.98;
const mobileFit = (sizes) => (0.84 * sizes.width) / (ROOM_WIDTH_PER_HEIGHT * sizes.height);
export function homeScale(desktop, sizes) {
    return desktop ? 1 : Math.min(0.6, mobileFit(sizes));
}
// Phones: the smaller room sat low, close to the title. Lower the camera so the whole
// scene (room, floor and its shadow together) rises into the middle of the gap between
// the subheading and the title (1 unit ~ 0.11 x viewport height).
export function homeCamY(desktop) {
    return desktop ? 3 : 2.2;
}

// The 3D composition at each stop: index 0 is the home pose (where the intro leaves the
// room), 1-4 are the poses at the end of each spacer. Functions are read live, so a resize
// moves the room without anything having to be re-recorded.
//
// Why a pose table instead of tweening room/camera from each ScrollTrigger: several
// spacers move the same property (room.position.x in moves 1 and 2, the camera in 3 and 4).
// Scrubbed `.to()` tweens record their start values from whatever the object holds when
// they (re)initialise, and ScrollTrigger.refresh() (any window resize, the late `load`
// refresh in main.js) reverts every trigger to progress 0 in creation order before
// re-initialising them, so a later move's start value (= the previous move's end)
// overwrote the shared property and became the new "start" of the earlier move. Back at
// the top the room then sat at move 1's end x and the camera at move 3's end — the room
// pushed off to the bottom-right. Here each spacer only scrubs its own 0..1 progress and
// the pose is recomputed from all four, so it cannot depend on render order or history.
const POSES = {
    desktop: (sizes) => [
        { room: [0, 0, 0], scale: homeScale(true, sizes), cam: [0, 3], rect: [0.8, 0.7] },
        { room: [sizes.width * 0.0027, 0, 0], scale: 1, cam: [0, 3], rect: [0.8, 0.7] },
        { room: [2, 0.7, sizes.height * 0.0032], scale: 3, cam: [0, 3], rect: [8, 7] },        // desk close-up (Experience)
        { room: [2, 0.7, sizes.height * 0.0032], scale: 3, cam: [0.8, 11], rect: [8, 7] },     // wall art (Work)
        { room: [2, 0.7, sizes.height * 0.0032], scale: 3, cam: [2.5, -4], rect: [8, 7] },     // mini platform (Contact)
    ],
    mobile: (sizes) => [
        { room: [0, 0, 0], scale: homeScale(false, sizes), cam: [0, homeCamY(false)], rect: [0.5, 0.4] },
        { room: [0, 0, 0], scale: homeScale(false, sizes) * (0.5 / 0.6), cam: [0, homeCamY(false)], rect: [0.5, 0.4] },
        { room: [0, 0.7, 0], scale: 1.9, cam: [-4, 3], rect: [0.5, 0.4] },
        { room: [0, 0.7, 0], scale: 1.9, cam: [1.5, 7], rect: [0.5, 0.4] },
        { room: [0, 0.7, 0], scale: 1.9, cam: [-2.5, -2], rect: [0.5, 0.4] },
    ],
};
// Floor circles: one per spacer, grown by that spacer only.
const CIRCLE_SCALE = [3, 3, 3, 5];

export default class Controls {
    constructor() {
        this.experience = new Experience();
        this.scene = this.experience.scene;
        this.sizes = this.experience.sizes;
        this.resources = this.experience.resources;
        this.time = this.experience.time;
        this.camera = this.experience.camera;
        this.room = this.experience.world.room.actualRoom;
        this.room.children.forEach(child => {
            if (child.type === "RectAreaLight") {
                this.rectLight = child;
            }
        });
        const floor = this.experience.world.floor;
        this.circles = [floor.circleFirst, floor.circleSecond, floor.circleThird, floor.circleFourth];
        this.desktopQuery = window.matchMedia(DESKTOP_QUERY);
        this.progress = [0, 0, 0, 0];
        GSAP.registerPlugin(ScrollTrigger);

        document.querySelector(".page").style.overflow = "visible";

        this.setSmoothScroll();
        this.setScrollTrigger();
        this.reveals = new Reveals();
        this.navigation = new Navigation(this.asscroll);

        this.applyPose = this.applyPose.bind(this);
        this.sizes.on("resize", this.applyPose);
        this.desktopQuery.addEventListener("change", this.applyPose);
        this.applyPose();
    }

    setupASScroll() {
        // https://github.com/ashthornton/asscroll
        const asscroll = new ASScroll({
            // 0.3 was close to a raw wheel step; 0.1 glides without feeling detached.
            ease: reduceMotion ? 1 : 0.1,
            disableRaf: true
        });


        GSAP.ticker.add(asscroll.update);

        ScrollTrigger.defaults({
            scroller: asscroll.containerElement
        });


        ScrollTrigger.scrollerProxy(asscroll.containerElement, {
            scrollTop(value) {
                if (arguments.length) {
                    asscroll.currentPos = value;
                    return;
                }
                return asscroll.currentPos;
            },
            getBoundingClientRect() {
                return { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight };
            },
            fixedMarkers: true
        });


        asscroll.on("update", ScrollTrigger.update);
        ScrollTrigger.addEventListener("refresh", asscroll.resize);

        requestAnimationFrame(() => {
            asscroll.enable({
                newScrollElements: document.querySelectorAll(".gsap-marker-start, .gsap-marker-end, [asscroll]")
            });

        });
        return asscroll;
    }

    setSmoothScroll() {
        this.asscroll = this.setupASScroll();
    }

    // Room, camera, rect light and floor circles as a pure function of the four spacer
    // progresses: pose = home + sum of (pose[i] - pose[i-1]) * progress[i].
    applyPose() {
        const poses = this.desktopQuery.matches ? POSES.desktop(this.sizes) : POSES.mobile(this.sizes);
        const room = [...poses[0].room];
        const cam = [...poses[0].cam];
        const rect = [...poses[0].rect];
        let scale = poses[0].scale;
        for (let i = 1; i < poses.length; i++) {
            const p = this.progress[i - 1];
            if (!p) continue;
            const a = poses[i - 1];
            const b = poses[i];
            for (let k = 0; k < 3; k++) room[k] += (b.room[k] - a.room[k]) * p;
            for (let k = 0; k < 2; k++) cam[k] += (b.cam[k] - a.cam[k]) * p;
            for (let k = 0; k < 2; k++) rect[k] += (b.rect[k] - a.rect[k]) * p;
            scale += (b.scale - a.scale) * p;
        }
        this.room.position.set(room[0], room[1], room[2]);
        this.room.scale.setScalar(scale);
        this.camera.orthographicCamera.position.x = cam[0];
        this.camera.orthographicCamera.position.y = cam[1];
        if (this.rectLight) {
            this.rectLight.width = rect[0];
            this.rectLight.height = rect[1];
        }
        this.circles.forEach((circle, i) => circle.scale.setScalar(CIRCLE_SCALE[i] * this.progress[i]));
    }

    setScrollTrigger() {
        //NOTE Room / camera moves: each spacer scrubs only its own progress value.
        this.moveTweens = MOVES.map((trigger, i) => {
            const proxy = { p: 0 };
            return GSAP.to(proxy, {
                p: 1,
                ease: MOVE_EASE,
                onUpdate: () => {
                    this.progress[i] = proxy.p;
                    this.applyPose();
                },
                scrollTrigger: {
                    trigger,
                    start: "top top",
                    end: "bottom bottom",
                    scrub: MOVE_SCRUB,
                }
            });
        });

        //NOTE Panels: corner radii and progress bars
        this.sections = document.querySelectorAll(".section");
        this.sections.forEach((section) => {
            const progressWrapper = section.querySelector(".progress-wrapper");
            const progressBar = section.querySelector(".progress-bar");
            const side = section.classList.contains("right") ? "Left" : "Right";

            GSAP.to(section, {
                [`borderTop${side}Radius`]: 10,
                scrollTrigger: {
                    trigger: section,
                    start: "top bottom",
                    end: "top top",
                    scrub: PANEL_SCRUB
                }
            })
            GSAP.to(section, {
                [`borderBottom${side}Radius`]: 700,
                scrollTrigger: {
                    trigger: section,
                    start: "bottom bottom",
                    end: "bottom top",
                    scrub: PANEL_SCRUB
                }
            })
            GSAP.from(progressBar, {
                scaleY: 0,
                scrollTrigger: {
                    trigger: section,
                    start: "top top",
                    end: "bottom bottom",
                    scrub: reduceMotion ? true : 0.4,
                    pin: progressWrapper,
                    pinSpacing: false
                }
            })
        });

        //NOTE mini platform animation (plays once, the first time Contact comes up)
        this.secondPartTimeline = new GSAP.timeline({
            defaults: { ease: MOVE_EASE },
            scrollTrigger: {
                trigger: ".fourth-move",
                start: "center center",
            }
        })
        const pop = (scale) => ({ x: scale, y: scale, z: scale, ease: "back.out(2)", duration: 0.3 });
        const children = {};
        this.room.children.forEach(child => { children[child.name] = child; });
        const tl = this.secondPartTimeline;
        if (children.mini_floor) tl.to(children.mini_floor.position, { x: -1.21141, z: 3.23304, ease: "power1.out", duration: 0.3 });
        if (children.mailbox) tl.to(children.mailbox.scale, pop(1));
        if (children.plant_floor) tl.to(children.plant_floor.scale, pop(0.8), "-=0.2");
        if (children.floor_1) tl.to(children.floor_1.scale, pop(0.8), "-=0.2");
        if (children.floor_2) tl.to(children.floor_2.scale, pop(0.8), "-=0.2");
        if (children.floor_3) tl.to(children.floor_3.scale, pop(0.8), "-=0.2");
        if (children.plant) tl.to(children.plant.scale, pop(1));
        if (children.lamp) tl.to(children.lamp.scale, pop(1), "-=0.1");
    }

    resize() {

    }
    update() {

    }
}
