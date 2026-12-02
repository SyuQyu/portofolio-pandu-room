import * as THREE from "three";
import GSAP from "gsap";
import Experience from "../Experience.js";
import { SLOT_MS, frameSlot } from "../Utils/RenderScheduler.js";
import { onFloor, WALL_TOP_Y } from "./FloorPlan.js";

// Two small low-poly birds on top of the walls (built here from a few faceted shapes,
// no model file). They glance about, peck, flick their tails and hop along the wall
// top, and every so often fly to another spot on the walls. At night they sleep: head
// down, no hopping or flying.
//
// Clicked (Interact.js), a bird takes fright and flies off out of the room, then comes
// back a few seconds later to a new spot.
//
// Like the cat they step on the scheduler's 30 Hz clock and stop while off camera.
// The idle moves are short and far apart, so a perched bird costs a few renders a
// second at most.

// Wall tops: the walls stand along s = 1 and t = 1 (see FloorPlan.js).
const WALLS = [
    { from: [1.02, 0.1], to: [1.02, 0.9] },
    { from: [0.1, 1.02], to: [0.9, 1.02] },
];
const perchPoint = (wall, u) => {
    const s = wall.from[0] + (wall.to[0] - wall.from[0]) * u;
    const t = wall.from[1] + (wall.to[1] - wall.from[1]) * u;
    const [x, z] = onFloor(s, t);
    return new THREE.Vector3(x, WALL_TOP_Y, z);
};
// Colours are a little deep: the sun and sky light wash small bright shapes out.
const KINDS = [
    { body: "#6b4a33", belly: "#c9a77e", head: "#4a3527", beak: "#2b2622", wing: "#57392a" }, // sparrow
    { body: "#3f63a8", belly: "#e0b43a", head: "#1f2840", beak: "#2b2622", wing: "#34528f" }, // blue tit
];
const SIZE = 1.35; // readable at the home view's scale
const FOLD = 1.5; // wing angle when folded (rad)
const rand = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function makeBird(colors) {
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true });
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const shape = (geo, color, pos, scale) => {
        const m = new THREE.Mesh(geo, mat(color));
        m.position.set(...pos);
        if (scale) m.scale.set(...scale);
        m.castShadow = true;
        body.add(m);
        return m;
    };
    shape(new THREE.IcosahedronGeometry(0.07, 0), colors.body, [0, 0.075, 0], [1, 0.85, 1.4]);
    shape(new THREE.IcosahedronGeometry(0.055, 0), colors.belly, [0, 0.06, 0.03], [0.95, 0.8, 1.15]);
    const tail = shape(new THREE.BoxGeometry(0.05, 0.01, 0.075), colors.wing, [0, 0.09, -0.11]);
    tail.rotation.x = -0.35;
    const head = new THREE.Group();
    head.position.set(0, 0.13, 0.065);
    body.add(head);
    const headMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.048, 0), mat(colors.head));
    headMesh.castShadow = true;
    head.add(headMesh);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.045, 4), mat(colors.beak));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.005, 0.058);
    head.add(beak);
    [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), mat("#1b1715"));
        eye.position.set(0.04 * side, 0.01, 0.025);
        head.add(eye);
    });
    const wings = [-1, 1].map((side) => {
        const pivot = new THREE.Group();
        pivot.position.set(0.055 * side, 0.12, 0.02);
        // Span along x from the shoulder; folded it hangs down the body's side.
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.01, 0.12), mat(colors.wing));
        wing.position.set(0.04 * side, 0, -0.025);
        wing.castShadow = true;
        pivot.add(wing);
        pivot.rotation.z = side * -FOLD; // folded against the body
        pivot.rotation.y = side * 0.28; // tips meet behind, over the tail
        body.add(pivot);
        return { pivot, side };
    });
    [-1, 1].forEach((side) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.03, 0.01), mat("#3b332d"));
        leg.position.set(0.025 * side, 0.015, 0.01);
        body.add(leg);
    });
    return { root, body, head, tail, wings };
}

export default class Birds {
    constructor() {
        this.experience = new Experience();
        this.room = this.experience.world.room;
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.frustum = new THREE.Frustum();
        this.viewProj = new THREE.Matrix4();
        this.birds = KINDS.map((colors, i) => {
            const b = makeBird(colors);
            b.wall = WALLS[i % WALLS.length];
            b.u = i === 0 ? 0.3 : 0.62;
            b.root.position.copy(perchPoint(b.wall, b.u));
            b.yaw = rand(-Math.PI, Math.PI);
            b.root.rotation.y = b.yaw;
            b.state = "perch";
            b.next = rand(0.5, 2); // until the next small move
            b.leave = rand(10, 25); // until it flies off
            b.move = null; // the move in progress
            b.root.scale.setScalar(0);
            b.size = SIZE;
            return b;
        });
        // Shaders compile in the background before they join the room.
        const flock = new THREE.Group();
        this.birds.forEach((b) => flock.add(b.root));
        this.experience.renderer.precompile(flock).then(() => {
            this.birds.forEach((b) => this.room.actualRoom.add(b.root));
        });
        // Same reflection level as the rest of the room (otherwise they glare).
        this.birds.forEach((b) => this.experience.world.environment.collectMaterials(b.root));
        // Land on the walls once the intro has built the room.
        const appear = () => {
            this.birds.forEach((b, i) => {
                // Raining already: they are out of sight, under cover.
                if (this.sheltering) {
                    b.root.scale.setScalar(SIZE);
                    b.root.visible = false;
                    b.state = "gone";
                    b.back = 2;
                    return;
                }
                GSAP.to(b.root.scale, { x: SIZE, y: SIZE, z: SIZE, duration: 0.4, delay: 0.5 + i * 0.25, ease: "back.out(2)" });
            });
            this.ready = true;
        };
        const preloader = this.experience.preloader;
        if (preloader.introDone) appear();
        else preloader.once("introdone", appear);
    }

    night() {
        const theme = this.experience.theme;
        return theme && theme.theme === "dark";
    }

    anyOnScreen() {
        const cam = this.experience.camera.orthographicCamera;
        this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        this.frustum.setFromProjectionMatrix(this.viewProj);
        const p = new THREE.Vector3();
        return this.birds.some((b) => this.frustum.containsPoint(b.root.getWorldPosition(p)));
    }

    // Startled: off over the walls and away, back in a few seconds.
    shoo(b) {
        if (!this.ready || b.state === "gone" || (b.flight && b.flight.away)) return false;
        const from = b.root.position.clone();
        // Out over the nearest wall, up and away from the room.
        const out = from.clone().setY(0).normalize();
        const to = from.clone().addScaledVector(out, 6).setY(WALL_TOP_Y + 4);
        const mid = from.clone().lerp(to, 0.4);
        mid.y += 0.8;
        b.move = null;
        b.head.rotation.set(0, 0, 0);
        b.flight = { from, to, mid, t: 0, dur: 1.1, phase: 0, away: true };
        b.state = "fly";
        if (this.reduceMotion) {
            b.root.visible = false;
            b.state = "gone";
            b.back = rand(3, 5);
        }
        return true;
    }

    // Rain: every bird off to shelter (and back, one by one, once it stops).
    setSheltering(on) {
        this.sheltering = on;
        if (on && this.ready) this.birds.forEach((b, i) => setTimeout(() => this.shoo(b), i * 400));
        else this.birds.forEach((b) => { if (b.state === "gone") b.back = rand(1.5, 5); });
    }

    // Back from wherever it went, to a free spot on a wall.
    comeBack(b) {
        const wall = WALLS[Math.floor(Math.random() * WALLS.length)];
        const u = rand(0.12, 0.88);
        const to = perchPoint(wall, u);
        const from = to.clone().setY(0).normalize().multiplyScalar(6).add(to).setY(WALL_TOP_Y + 4);
        const mid = from.clone().lerp(to, 0.6);
        mid.y += 0.6;
        b.root.position.copy(from);
        b.root.visible = true;
        b.flight = { from, to, mid, t: 0, dur: 1.4, wall, u, phase: 0 };
        b.state = "fly";
        if (this.reduceMotion) {
            b.root.position.copy(to);
            b.wall = wall;
            b.u = u;
            b.state = "perch";
        }
    }

    update() {
        if (!this.ready) return;
        const slot = frameSlot(this.experience.frameTime);
        if (slot === this.lastSlot) return;
        const dt = this.lastSlot === undefined ? SLOT_MS / 1000 : Math.min(((slot - this.lastSlot) * SLOT_MS) / 1000, 0.1);
        this.lastSlot = slot;
        // Away birds come back even while the walls are off screen.
        this.birds.forEach((b) => {
            if (b.state !== "gone") return;
            b.back -= dt;
            // While it rains they stay under cover.
            if (b.back <= 0 && !this.sheltering) this.comeBack(b);
        });
        if (this.reduceMotion) return;
        if (!this.anyOnScreen()) return;
        const asleep = this.night();
        this.birds.forEach((b) => {
            if (b.state === "gone") return;
            if (b.state === "fly") this.fly(b, dt);
            else this.perch(b, dt, asleep);
        });
    }

    // ---- perched ----
    perch(b, dt, asleep) {
        if (asleep) {
            // Head tucked down, settle once and stay still.
            b.head.rotation.x += (0.55 - b.head.rotation.x) * Math.min(1, 4 * dt);
            b.head.rotation.y *= 1 - Math.min(1, 4 * dt);
            b.body.position.y *= 1 - Math.min(1, 6 * dt);
            if (Math.abs(b.head.rotation.x - 0.55) < 0.002) b.head.rotation.x = 0.55;
            return;
        }
        if (b.move) {
            b.move.t += dt / b.move.dur;
            const k = Math.min(b.move.t, 1);
            b.move.apply(k);
            if (k >= 1) b.move = null;
            return;
        }
        b.next -= dt;
        b.leave -= dt;
        if (b.leave <= 0) return this.takeOff(b);
        if (b.next > 0) return;
        b.next = rand(0.5, 2.2);
        const r = Math.random();
        if (r < 0.4) this.glance(b);
        else if (r < 0.62) this.peck(b);
        else if (r < 0.8) this.hop(b);
        else if (r < 0.9) this.flick(b);
        else this.turnAround(b);
    }

    glance(b) {
        const from = b.head.rotation.y;
        const to = rand(-1.1, 1.1);
        b.move = { t: 0, dur: 0.1, apply: (k) => { b.head.rotation.y = from + (to - from) * k; } };
    }

    peck(b) {
        const base = b.head.rotation.x;
        b.move = { t: 0, dur: 0.35, apply: (k) => { b.head.rotation.x = base + Math.sin(Math.PI * k) * 0.9; } };
    }

    flick(b) {
        b.move = { t: 0, dur: 0.25, apply: (k) => { b.tail.rotation.x = -0.35 - Math.sin(Math.PI * k) * 0.5; } };
    }

    turnAround(b) {
        const from = b.yaw;
        const to = b.yaw + Math.PI * (Math.random() < 0.5 ? 1 : -1);
        b.move = {
            t: 0, dur: 0.22,
            apply: (k) => {
                b.yaw = from + (to - from) * k;
                b.root.rotation.y = b.yaw;
                b.body.position.y = Math.sin(Math.PI * k) * 0.04;
            },
        };
    }

    hop(b) {
        // A short hop along the wall top, toward whichever way it faces along it.
        const du = rand(0.03, 0.07) * (Math.random() < 0.5 ? -1 : 1);
        const u1 = THREE.MathUtils.clamp(b.u + du, 0.02, 0.98);
        const a = perchPoint(b.wall, b.u);
        const c = perchPoint(b.wall, u1);
        const yaw = Math.atan2(c.x - a.x, c.z - a.z);
        b.yaw = yaw;
        b.root.rotation.y = yaw;
        b.u = u1;
        b.move = {
            t: 0, dur: 0.2,
            apply: (k) => {
                b.root.position.lerpVectors(a, c, k);
                b.body.position.y = Math.sin(Math.PI * k) * 0.06;
            },
        };
    }

    // ---- flying to another spot ----
    takeOff(b) {
        b.leave = rand(12, 30);
        const wall = WALLS[Math.floor(Math.random() * WALLS.length)];
        let u = rand(0.08, 0.92);
        if (wall === b.wall && Math.abs(u - b.u) < 0.25) u = b.u < 0.5 ? rand(0.6, 0.92) : rand(0.08, 0.4);
        const from = b.root.position.clone();
        const to = perchPoint(wall, u);
        const mid = from.clone().lerp(to, 0.5);
        mid.y += 0.6 + from.distanceTo(to) * 0.15;
        b.flight = { from, to, mid, t: 0, dur: 0.8 + from.distanceTo(to) / 2.2, wall, u, phase: 0 };
        b.state = "fly";
        b.head.rotation.set(0, 0, 0);
    }

    fly(b, dt) {
        const f = b.flight;
        f.t += dt / f.dur;
        const k = Math.min(f.t, 1);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        // Quadratic Bezier through a raised midpoint.
        const p = new THREE.Vector3()
            .copy(f.from).multiplyScalar((1 - e) * (1 - e))
            .addScaledVector(f.mid, 2 * (1 - e) * e)
            .addScaledVector(f.to, e * e);
        const dx = f.to.x - f.from.x;
        const dz = f.to.z - f.from.z;
        const want = Math.atan2(dx, dz);
        b.yaw += wrap(want - b.yaw) * Math.min(1, 8 * dt);
        b.root.rotation.y = b.yaw;
        b.root.position.copy(p);
        // Flap (fast at take-off and landing, gliding in the middle).
        f.phase += dt * (k < 0.25 || k > 0.75 ? 9 : 5) * Math.PI * 2;
        const open = Math.sin(Math.PI * Math.min(1, k * 1.15));
        b.wings.forEach(({ pivot, side }) => {
            pivot.rotation.z = side * (-FOLD * (1 - open) + open * 0.55 * Math.sin(f.phase));
        });
        b.body.rotation.x = -0.25 * open;
        if (k >= 1 && f.away) {
            b.root.visible = false;
            b.state = "gone";
            b.back = rand(3.5, 6);
            b.flight = null;
            return;
        }
        if (k >= 1) {
            b.state = "perch";
            b.wall = f.wall;
            b.u = f.u;
            b.body.rotation.x = 0;
            b.wings.forEach(({ pivot, side }) => { pivot.rotation.z = side * -FOLD; });
            b.next = rand(0.3, 1.2);
        }
    }
}
