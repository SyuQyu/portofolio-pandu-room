import Experience from "../Experience.js"
import * as THREE from "three"
import GSAP from 'gsap';
import { ScrollTrigger } from "gsap/ScrollTrigger.js";
import Lenis from "lenis"
import Navigation from "./Navigation.js"
import Reveals from "./Reveals.js"
import RenderFrames from "./RenderFrames.js"
import ScreenFocus from "./ScreenFocus.js"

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
        // Framing a wall picture (the 3D renders part of Work): inP/outP are scrubbed by
        // RenderFrames on the way in and out, mix blends the pink (0) and blue (1) frame.
        this.focus = { inP: 0, outP: 0, mix: 0 };
        this.frames = this.experience.world.room.frames;
        this.baseCamZ = this.camera.orthographicCamera.position.z;
        this.box = new THREE.Box3();
        this.corner = new THREE.Vector3();
        GSAP.registerPlugin(ScrollTrigger);

        this.setSmoothScroll();
        this.setScrollTrigger();
        this.reveals = new Reveals();
        this.navigation = new Navigation(this.scroll);
        this.renderFrames = new RenderFrames(this);
        // "Read the case study": the camera turns to the monitor (data/cases.js).
        this.screenFocus = new ScreenFocus(this);

        this.applyPose = this.applyPose.bind(this);
        this.sizes.on("resize", this.applyPose);
        this.desktopQuery.addEventListener("change", this.applyPose);
        this.applyPose();
    }

    // Smooth wheel scrolling over the page's own (native) scroll, so the browser still
    // owns keyboard, touch, focus and find-in-page scrolling, and ScrollTrigger reads the
    // window directly: no scroller proxy. Lenis drops the smoothing itself when the
    // visitor asks for reduced motion.
    setSmoothScroll() {
        const page = document.querySelector(".page");
        page.style.overflow = "visible";
        page.style.height = "auto";

        const lenis = new Lenis({
            // 0.1 glides without feeling detached from the wheel.
            lerp: 0.1,
            autoRaf: false,
        });
        lenis.on("scroll", ScrollTrigger.update);
        // One clock for the scroll, the scrubs and the room.
        GSAP.ticker.add((time) => lenis.raf(time * 1000));
        GSAP.ticker.lagSmoothing(0);
        ScrollTrigger.addEventListener("refresh", () => lenis.resize());
        this.lenis = lenis;

        // What the rest of the page reads and drives.
        this.scroll = {
            // Where the page is drawn right now.
            get y() { return lenis.animatedScroll; },
            // Where it is heading.
            get target() { return lenis.targetScroll; },
            get max() { return lenis.limit; },
            // Jump without easing (jump navigation runs its own tweens and curtains).
            set(y) { lenis.scrollTo(y, { immediate: true, force: true }); },
        };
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
        this.applyFocus();
        if (this.rectLight) {
            this.rectLight.width = rect[0];
            this.rectLight.height = rect[1];
        }
        this.circles.forEach((circle, i) => circle.scale.setScalar(CIRCLE_SCALE[i] * this.progress[i]));
        if (this.screenFocus) this.screenFocus.afterPose();
    }

    // Pan the camera in its own plane so the frame sits in the middle of the screen, and
    // zoom (orthographic, so it scales about the centre) until it fills most of it.
    applyFocus() {
        const cam = this.camera.orthographicCamera;
        cam.position.z = this.baseCamZ;
        const amount = GSAP.utils.clamp(0, 1, this.focus.inP - this.focus.outP);
        this.experience.world.room.focusHold = amount;
        if (!amount || !this.frames || !this.frames.wide || !this.frames.tall) {
            if (cam.zoom !== 1) {
                cam.zoom = 1;
                cam.updateProjectionMatrix();
            }
            return;
        }
        cam.zoom = 1;
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        const a = this.frameShot(this.frames.wide.mesh);
        const b = this.frameShot(this.frames.tall.mesh);
        const m = this.focus.mix;
        const pan = a.pan.lerp(b.pan, m);
        const zoom = a.zoom + (b.zoom - a.zoom) * m;
        cam.position.addScaledVector(pan, amount);
        cam.zoom = 1 + (zoom - 1) * amount;
        cam.updateProjectionMatrix();
    }

    // Where the camera has to go (from the current pose, at zoom 1) to frame this mesh.
    // Measured with the room's mouse sway at rest, which applyFocus holds still.
    frameShot(mesh) {
        const cam = this.camera.orthographicCamera;
        const sway = this.room.rotation.y;
        this.room.rotation.y = 0;
        this.room.updateMatrixWorld(true);
        this.box.setFromObject(mesh);
        this.room.rotation.y = sway;
        this.room.updateMatrixWorld(true);

        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < 8; i++) {
            this.corner.set(
                i & 1 ? this.box.max.x : this.box.min.x,
                i & 2 ? this.box.max.y : this.box.min.y,
                i & 4 ? this.box.max.z : this.box.min.z
            ).project(cam);
            minX = Math.min(minX, this.corner.x); maxX = Math.max(maxX, this.corner.x);
            minY = Math.min(minY, this.corner.y); maxY = Math.max(maxY, this.corner.y);
        }
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        // Fill ~72% of the height, or ~62% of the width (76% on a portrait phone, where
        // width is the limit; more would run under the nav rail), whichever comes first.
        const portrait = this.sizes.width < this.sizes.height;
        const widthFill = portrait ? 0.76 : 0.62;
        const heightFill = portrait ? 0.64 : 0.72;
        const zoom = Math.min((heightFill * 2) / (maxY - minY), (widthFill * 2) / (maxX - minX));
        // On a phone the caption takes the bottom of the screen: hold the frame a little
        // above the middle (target in NDC after zooming, so divide by the zoom).
        const lift = portrait ? 0.14 : 0;
        const pan = new THREE.Vector3(cx * (cam.right - cam.left) / 2, (cy - lift / zoom) * (cam.top - cam.bottom) / 2, 0)
            .applyQuaternion(cam.quaternion);
        return { pan, zoom };
    }

    setFocusKind(kind) {
        GSAP.to(this.focus, {
            mix: kind === "tall" ? 1 : 0,
            duration: reduceMotion ? 0 : 1,
            ease: "power2.inOut",
            overwrite: "auto", // only the running mix tween; inP/outP share the target
            onUpdate: this.applyPose,
        });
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
