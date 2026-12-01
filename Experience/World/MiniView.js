import * as THREE from "three";
import Experience from "../Experience.js";

// Phones: the reading panels cover the whole 3D canvas, so the room disappears while
// you read. A small window in the bottom-right corner keeps it in view.
//
// It is not a second render: the canvas keeps drawing the room behind the panels
// anyway, so after every frame the scheduler renders, the part of it worth showing is
// copied into the corner (one drawImage of a small rectangle). What is shown follows
// the story: the whole room for About, the desk for Experience, the wall art for Work
// and the little garden for Contact, sliding between them as the camera moves.
const SIZE = 112; // css px
const QUERY = "(max-width: 968px)";

export default class MiniView {
    constructor(controls) {
        this.experience = new Experience();
        this.controls = controls;
        this.source = this.experience.canvas;
        this.camera = this.experience.camera.orthographicCamera;
        this.room = this.experience.world.room;
        this.query = window.matchMedia(QUERY);
        this.box = new THREE.Box3();
        this.v = new THREE.Vector3();
        this.visible = false;

        this.el = document.createElement("div");
        this.el.className = "mini-view";
        this.el.setAttribute("aria-hidden", "true");
        this.canvas = document.createElement("canvas");
        this.el.appendChild(this.canvas);
        document.querySelector(".page").appendChild(this.el);
        this.ctx = this.canvas.getContext("2d");
        this.sections = [...document.querySelectorAll(".section")];
        this.resize();
        window.addEventListener("resize", () => this.resize());
    }

    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.round(SIZE * dpr);
        this.canvas.height = Math.round(SIZE * dpr);
    }

    // Shown on phones while a panel covers the lower half of the screen, and not while
    // the 3D renders part makes the panel see-through (the room is on screen then).
    shouldShow() {
        if (!this.query.matches) return false;
        if (this.controls.focus.inP - this.controls.focus.outP > 0.05) return false;
        const h = window.innerHeight;
        return this.sections.some((s) => {
            const r = s.getBoundingClientRect();
            return r.top < h * 0.45 && r.bottom > h * 0.9;
        });
    }

    // Per-frame: toggle visibility (cheap rect reads), called whether or not the scene
    // re-renders this frame.
    tick() {
        const show = this.shouldShow();
        if (show === this.visible) return;
        this.visible = show;
        this.el.classList.toggle("is-visible", show);
        // Fill it straight away instead of waiting for the next change in the scene.
        if (show) this.experience.requestRender();
    }

    // Screen-space square (canvas css px) around a set of world points.
    squareAround(points, pad, minSize) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        const w = window.innerWidth, h = window.innerHeight;
        points.forEach((p) => {
            this.v.copy(p).project(this.camera);
            const x = (this.v.x + 1) / 2 * w;
            const y = (1 - this.v.y) / 2 * h;
            x0 = Math.min(x0, x); x1 = Math.max(x1, x);
            y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        });
        const size = Math.max(minSize, Math.max(x1 - x0, y1 - y0) * pad);
        return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size };
    }

    corners(object) {
        this.box.setFromObject(object);
        const { min, max } = this.box;
        const out = [];
        for (let i = 0; i < 8; i++) {
            out.push(new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z));
        }
        return out;
    }

    // The crop for each camera stop, blended by how far the scroll is between them.
    crop() {
        const w = window.innerWidth, h = window.innerHeight;
        const close = Math.min(w, h) * 0.9;
        const rc = this.room.roomChildren;
        const whole = rc.body ? this.squareAround(this.corners(rc.body), 1.12, 40) : { cx: w / 2, cy: h / 2, size: close };
        const focus = (child) => {
            if (!child) return whole;
            const c = this.squareAround(this.corners(child), 1, 0);
            return { cx: c.cx, cy: c.cy, size: close };
        };
        const stops = [whole, whole, focus(rc.pc), focus(rc.painting), focus(rc.mini_floor)];
        let out = { ...stops[0] };
        this.controls.progress.forEach((p, i) => {
            const b = stops[i + 1];
            out = { cx: out.cx + (b.cx - out.cx) * p, cy: out.cy + (b.cy - out.cy) * p, size: out.size + (b.size - out.size) * p };
        });
        return out;
    }

    // After a rendered frame: copy the crop into the corner window.
    draw() {
        if (!this.visible) return;
        const { cx, cy, size } = this.crop();
        const scale = this.source.width / this.source.clientWidth;
        const s = Math.min(size, this.source.clientWidth, this.source.clientHeight);
        const x = THREE.MathUtils.clamp(cx - s / 2, 0, this.source.clientWidth - s);
        const y = THREE.MathUtils.clamp(cy - s / 2, 0, this.source.clientHeight - s);
        this.ctx.drawImage(this.source, x * scale, y * scale, s * scale, s * scale, 0, 0, this.canvas.width, this.canvas.height);
    }
}
