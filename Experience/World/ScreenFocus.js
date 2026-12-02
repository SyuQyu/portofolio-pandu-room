import * as THREE from "three";
import GSAP from "gsap";

// "Read the case study" on the big screen: the camera turns to face the left monitor
// head-on and zooms until the screen fills most of the view; the case study (the
// <dialog> in data/cases.js) is then laid exactly over the screen, so it reads as the
// page the monitor is showing. Closing turns the camera back to where the scroll left it.
//
// The orthographic camera keeps its own place in the pose table (Controls.applyPose);
// this only overrides it while a case is open. On the way in, the near plane moves up
// to just in front of the screen, so the owner, his chair and whatever else stands
// between the camera and the monitor drop out of the shot.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const DISTANCE = 10; // camera to screen at the end (orthographic: only for clipping)
const FILL_W = 0.84; // share of the view the screen fills, width or height first
const FILL_H = 0.8;

const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

export default class ScreenFocus {
    constructor(controls) {
        this.controls = controls;
        this.experience = controls.experience;
        this.cam = this.experience.camera.orthographicCamera;
        this.active = false;
        this.e = 0; // 0 = the scroll's pose, 1 = facing the screen
        this.start = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), zoom: 1, near: -50, far: 50 };
        this.v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
        this.m = new THREE.Matrix4();
    }

    get screen() {
        const world = this.experience.world;
        return world && world.pcScreen;
    }

    // Big enough to read on: a landscape window from tablet size up, room built.
    available() {
        const sizes = this.experience.sizes;
        return !!this.screen && !!this.experience.controls && sizes.width >= 760 && sizes.width > sizes.height;
    }

    // The camera as the scroll left it (Controls.applyPose has just set it).
    capture() {
        const cam = this.cam;
        this.start.pos.copy(cam.position);
        this.start.quat.copy(cam.quaternion);
        this.start.zoom = cam.zoom;
        this.start.near = cam.near;
        this.start.far = cam.far;
    }

    // Where the screen is and which way it faces, in world space (room sway held still).
    measure() {
        const room = this.experience.world.room;
        room.focusHold = 1;
        room.actualRoom.rotation.y = 0;
        room.actualRoom.updateMatrixWorld(true);
        // The screen is modelled turned (a plane whose vertices sit at an angle), so its
        // facing comes from the vertex normals and its size from the vertices themselves.
        const mesh = this.screen.mesh;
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
        center.divideScalar(pts.length);
        normal.normalize();
        // Face the side the visitor sees (towards the scroll's camera).
        const back = new THREE.Vector3(0, 0, 1).applyQuaternion(this.start.quat);
        if (normal.dot(back) < 0) normal.negate();
        // Up: world up, laid into the screen's plane; right across it.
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
        // Centre of the screen's face (the middle of its extents, not of its vertices).
        center.addScaledVector(right, (w.lo + w.hi) / 2).addScaledVector(up, (h.lo + h.hi) / 2);
        return { center, normal, up, right, width: w.hi - w.lo, height: h.hi - h.lo, depth: d.hi - d.lo };
    }

    // The end pose: facing the screen, zoomed to fill the view.
    goal(s) {
        const cam = this.cam;
        const eye = s.center.clone().addScaledVector(s.normal, DISTANCE);
        this.m.lookAt(eye, s.center, s.up);
        const quat = new THREE.Quaternion().setFromRotationMatrix(this.m);
        const viewW = cam.right - cam.left;
        const viewH = cam.top - cam.bottom;
        const zoom = Math.min((viewW * FILL_W) / s.width, (viewH * FILL_H) / s.height);
        // Clip just in front of the screen's nearest point (a curved screen bulges).
        const clip = s.depth / 2 + s.width * 0.04;
        return { quat, zoom, clip };
    }

    // Put the camera at progress e between the scroll's pose and the screen.
    apply() {
        if (!this.screen) return;
        const cam = this.cam;
        const e = this.e;
        const s = this.measure();
        const g = this.goal(s);
        const st = this.start;
        // Depth of the screen in the starting view, and the point there the camera
        // looks at, so the move turns about the screen instead of swinging it away.
        const fwd0 = new THREE.Vector3(0, 0, -1).applyQuaternion(st.quat);
        const d0 = this.v[0].copy(s.center).sub(st.pos).dot(fwd0);
        const target0 = this.v[1].copy(st.pos).addScaledVector(fwd0, d0);
        const quat = st.quat.clone().slerp(g.quat, e);
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
        const dist = d0 + (DISTANCE - d0) * e;
        const target = this.v[2].copy(target0).lerp(s.center, e);
        cam.position.copy(target).addScaledVector(fwd, -dist);
        cam.quaternion.copy(quat);
        cam.zoom = Math.exp(Math.log(st.zoom) + (Math.log(g.zoom) - Math.log(st.zoom)) * e);
        // Near plane: as the scroll had it until halfway, then up to the screen.
        const startClip = dist - st.near;
        const k = smooth(0.4, 1, e);
        const clip = Math.exp(Math.log(Math.max(startClip, g.clip + 1e-3)) * (1 - k) + Math.log(g.clip) * k);
        cam.near = e > 0 ? dist - clip : st.near;
        cam.far = e > 0 ? dist + 60 : st.far;
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        this.experience.requestRender();
    }

    // Called from Controls.applyPose (scroll, resize): it has just reset the camera.
    // Only its place and zoom change with the pose; the turn and clipping are ours.
    afterPose() {
        if (!this.active) return;
        this.start.pos.copy(this.cam.position);
        this.start.zoom = this.cam.zoom;
        this.apply();
    }

    enter(onArrive) {
        if (!this.available()) return false;
        if (!this.active) {
            this.active = true;
            this.capture();
        }
        this.screen.showProjects([], 1e6);
        if (this.tween) this.tween.kill();
        this.tween = GSAP.to(this, {
            e: 1,
            duration: reduceMotion ? 0 : 1.1,
            ease: "power2.inOut",
            onUpdate: () => this.apply(),
            onComplete: () => onArrive && onArrive(),
        });
        if (reduceMotion) { this.apply(); if (onArrive) onArrive(); }
        return true;
    }

    leave(onDone) {
        if (!this.active) return;
        if (this.tween) this.tween.kill();
        this.tween = GSAP.to(this, {
            e: 0,
            duration: reduceMotion ? 0 : 0.9,
            ease: "power2.inOut",
            onUpdate: () => this.apply(),
            onComplete: () => {
                this.active = false;
                const cam = this.cam;
                cam.near = this.start.near;
                cam.far = this.start.far;
                cam.quaternion.copy(this.start.quat);
                this.screen.showUntil = 0;
                this.controls.applyPose();
                this.experience.requestRender();
                if (onDone) onDone();
            },
        });
    }

    // The screen's rectangle on the page, in CSS pixels (facing it, it is a rectangle).
    rect() {
        const s = this.measure();
        const right = s.right;
        const front = s.center.clone().addScaledVector(s.normal, s.depth / 2);
        const sizes = this.experience.sizes;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => {
            const p = this.v[i].copy(front).addScaledVector(right, (a * s.width) / 2).addScaledVector(s.up, (b * s.height) / 2).project(this.cam);
            const x = ((p.x + 1) / 2) * sizes.width;
            const y = ((1 - p.y) / 2) * sizes.height;
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        });
        return { left: minX, top: minY, width: maxX - minX, height: maxY - minY };
    }
}
