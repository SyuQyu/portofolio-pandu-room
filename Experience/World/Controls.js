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
// Facing a wall picture, the camera stands this far from it (orthographic: only the
// clipping planes care).
const FACE_DISTANCE = 10;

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
        // The camera's own angle and clipping, which framing a picture turns away from.
        this.baseQuat = this.camera.orthographicCamera.quaternion.clone();
        this.baseNear = this.camera.orthographicCamera.near;
        this.baseFar = this.camera.orthographicCamera.far;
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

    // Turn the camera to face the picture head-on and zoom until it fills most of the
    // screen, the way a visitor steps up to a painting; the near plane moves up to just in
    // front of the wall, so nothing in the room stands in the way. `amount` (scrubbed by
    // the scroll) runs from the scroll's pose to the picture; `mix` slides between the
    // pink (landscape) and the blue (portrait) frame.
    applyFocus() {
        const cam = this.camera.orthographicCamera;
        cam.position.z = this.baseCamZ;
        const amount = GSAP.utils.clamp(0, 1, this.focus.inP - this.focus.outP);
        this.experience.world.room.focusHold = amount;
        const reset = () => {
            cam.zoom = 1;
            cam.quaternion.copy(this.baseQuat);
            cam.near = this.baseNear;
            cam.far = this.baseFar;
            cam.updateProjectionMatrix();
        };
        if (!amount || !this.frames || !this.frames.wide || !this.frames.tall) {
            if (cam.zoom !== 1 || cam.near !== this.baseNear || !cam.quaternion.equals(this.baseQuat)) reset();
            return;
        }
        reset();
        cam.updateMatrixWorld();
        const a = this.faceShot(this.frames.wide.mesh);
        const b = this.faceShot(this.frames.tall.mesh);
        const m = this.focus.mix;
        const center = a.center.lerp(b.center, m);
        const quat = a.quat.slerp(b.quat, m);
        const zoomGoal = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * m);
        const clipGoal = a.clip + (b.clip - a.clip) * m;
        // From the scroll's pose: turn about the picture (the point the camera looks at
        // slides onto it) rather than swinging it out of view.
        const e = amount;
        const fwd0 = new THREE.Vector3(0, 0, -1).applyQuaternion(this.baseQuat);
        const d0 = this.corner.copy(center).sub(cam.position).dot(fwd0);
        const target = cam.position.clone().addScaledVector(fwd0, d0).lerp(center, e);
        const q = this.baseQuat.clone().slerp(quat, e);
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
        const dist = d0 + (FACE_DISTANCE - d0) * e;
        cam.position.copy(target).addScaledVector(fwd, -dist);
        cam.quaternion.copy(q);
        cam.zoom = Math.exp(Math.log(zoomGoal) * e);
        // Near plane: as the scroll had it, then up to just in front of the wall.
        const k = GSAP.utils.clamp(0, 1, (e - 0.35) / 0.65);
        const startClip = Math.max(dist - this.baseNear, clipGoal + 1e-3);
        cam.near = dist - Math.exp(Math.log(startClip) * (1 - k) + Math.log(clipGoal) * k);
        cam.far = dist + 60;
        cam.updateProjectionMatrix();
    }

    // Facing this picture head-on: where it is, how the camera turns to it, the zoom that
    // fills the screen, and how close the near plane may come (world units). Measured
    // with the room's mouse sway at rest, which applyFocus holds still.
    faceShot(mesh) {
        const cam = this.camera.orthographicCamera;
        const sway = this.room.rotation.y;
        this.room.rotation.y = 0;
        this.room.updateMatrixWorld(true);
        const pos = mesh.geometry.attributes.position;
        const nrm = mesh.geometry.attributes.normal;
        const pts = [];
        const center = new THREE.Vector3();
        const normal = new THREE.Vector3();
        const t = new THREE.Vector3();
        const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
        for (let i = 0; i < pos.count; i++) {
            const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
            pts.push(p);
            center.add(p);
            if (nrm) normal.add(t.fromBufferAttribute(nrm, i).applyMatrix3(nm).normalize());
        }
        this.room.rotation.y = sway;
        this.room.updateMatrixWorld(true);
        center.divideScalar(pts.length);
        normal.normalize();
        // The side facing into the room (toward the scroll's camera).
        if (normal.dot(new THREE.Vector3(0, 0, 1).applyQuaternion(this.baseQuat)) < 0) normal.negate();
        const up = new THREE.Vector3(0, 1, 0).addScaledVector(normal, -normal.y).normalize();
        const right = new THREE.Vector3().crossVectors(up, normal).normalize();
        const span = (axis) => {
            let lo = Infinity, hi = -Infinity;
            pts.forEach((p) => { const d = t.copy(p).sub(center).dot(axis); lo = Math.min(lo, d); hi = Math.max(hi, d); });
            return { lo, hi };
        };
        const w = span(right);
        const h = span(up);
        const d = span(normal);
        center.addScaledVector(right, (w.lo + w.hi) / 2).addScaledVector(up, (h.lo + h.hi) / 2);
        const width = w.hi - w.lo;
        const height = h.hi - h.lo;
        // Fill ~70% of the height or ~60% of the width (76% / 62% on a portrait phone,
        // where the caption takes the bottom), whichever comes first.
        const portrait = this.sizes.width < this.sizes.height;
        const widthFill = portrait ? 0.76 : 0.6;
        const heightFill = portrait ? 0.62 : 0.7;
        const viewW = cam.right - cam.left;
        const viewH = cam.top - cam.bottom;
        const zoom = Math.min((viewW * widthFill) / width, (viewH * heightFill) / height);
        // On a phone hold the picture a little above the middle (the caption is below).
        if (portrait) center.addScaledVector(up, -(0.14 * viewH) / 2 / zoom);
        const eye = center.clone().addScaledVector(normal, FACE_DISTANCE);
        const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, center, up));
        // Clip a little in front of the picture: its frame shows, the lamp and the
        // shelves standing in the room do not.
        const clip = (d.hi - d.lo) / 2 + Math.max(width, height) * 0.12;
        return { center, quat, zoom, clip };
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
