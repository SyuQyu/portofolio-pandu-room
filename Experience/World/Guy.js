import * as THREE from "three";
import GSAP from "gsap";
import Experience from "../Experience.js";
import { SLOT_MS, frameSlot } from "../Utils/RenderScheduler.js";
import { FLOOR_Y, onFloor, YAW_S, YAW_T } from "./FloorPlan.js";
import WardrobeDoors from "./WardrobeDoors.js";

// The room's owner, as a low-poly figure: short black hair with a side fringe, tan
// skin, white shirt and black tie, after the owner's LinkedIn portrait. Built and
// rigged by script in Blender (806 faces, one rigid part per bone, 82 KB) with five
// clips: idle, walk, sit (typing), lean (back, hands behind the head) and lie.
//
// He spends most of his time at the desk, typing or leaning back (the left monitor
// shows his browser then, see PcScreen.js), and now and then gets up: to stretch his
// legs, or to walk round the low table and lie on the bed for a while. When the theme
// turns to night he wraps up what he is doing, walks to the wardrobe, opens it and
// changes into pyjamas (and back into his shirt in the morning); at night he goes to
// bed more often and stays longer. Getting up, sitting and lying down cross-fade the
// clips while the body slides and turns into place.
//
// Like the cat he steps on the scheduler's 30 Hz clock and stops while off camera.
const SCALE = 1.15; // furniture is oversized; at 1.15 he sits on the chair and fits the bed
const SPEED = 0.6; // room units per second
const STRIDE = 1.0; // ground covered per walk cycle at SCALE
const TURN_MAX = 2.2; // rad/s
const TURN_ACCEL = 5; // rad/s^2
const FADE = { idle: 0.7, walk: 0.3, sit: 0.8, lean: 1.2, lie: 1.2, perch: 0.8 };
const CHAIR_BACK = 0.45; // how far the chair rolls back when he gets up (room units)
// Pyjamas: soft blue top and trousers, no tie, barefoot.
const PYJAMAS = { shirt: "#7d9bd2", collar: "#a7bde4", tie: "#7d9bd2", pants: "#6f8cc4", shoe: "#b5794f" };

const at = (s, t, y = FLOOR_Y) => {
    const [x, z] = onFloor(s, t);
    return new THREE.Vector3(x, y, z);
};
// Resting places: root position (feet, or the seat point under his hips), heading, and
// body pitch (lying is the body turned flat on its back).
const PLACES = {
    seat: { pos: at(0.64, 0.23), yaw: YAW_S, pitch: 0 }, // at the desk
    seatBack: { pos: at(0.54, 0.23), yaw: YAW_S, pitch: 0 }, // chair pushed back
    standDesk: { pos: at(0.64, 0.23), yaw: YAW_S, pitch: 0 }, // standing where his feet were
    byChair: { pos: at(0.6, 0.4), yaw: YAW_S + Math.PI * 0.75, pitch: 0 },
    bedside: { pos: at(0.53, 0.58), yaw: YAW_T, pitch: 0 }, // facing the bed
    bedsideAway: { pos: at(0.53, 0.58), yaw: YAW_T + Math.PI, pitch: 0 },
    // Sitting on the edge of the bed, feet on the floor, facing the room.
    bedEdge: { pos: at(0.53, 0.7, 0.105), yaw: YAW_T + Math.PI, pitch: 0 },
    // Feet toward the foot of the bed, head on the pillow (+s); face up.
    bed: { pos: at(0.375, 0.8, 0.98), yaw: YAW_S + Math.PI, pitch: -Math.PI / 2 },
};
// Walking routes on free floor (behind the low table, between it and the bed, along
// the foot of the bed to the wardrobe).
const P = {
    byChair: at(0.6, 0.4), behindTable: at(0.57, 0.5), bedside: at(0.53, 0.58),
    gap: at(0.45, 0.61), bedFoot: at(0.27, 0.64), wardrobe: at(0.17, 0.79),
    deskEdge: at(0.69, 0.36), standDesk: at(0.64, 0.23),
};
const ROUTES = {
    // Out from the desk past the pushed-back chair, along the edge of the desk.
    "standDesk>byChair": [P.deskEdge, P.byChair],
    "byChair>standDesk": [P.deskEdge, P.standDesk],
    "byChair>bedside": [P.behindTable, P.bedside],
    "bedside>byChair": [P.behindTable, P.byChair],
    "byChair>wardrobe": [P.behindTable, P.gap, P.bedFoot, P.wardrobe],
    "wardrobe>byChair": [P.bedFoot, P.gap, P.behindTable, P.byChair],
    "bedside>wardrobe": [P.gap, P.bedFoot, P.wardrobe],
    "wardrobe>bedside": [P.bedFoot, P.gap, P.bedside],
};

const rand = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const linear = (hex) => new THREE.Color(hex).convertSRGBToLinear();

export default class Guy {
    constructor() {
        this.experience = new Experience();
        this.room = this.experience.world.room;
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.frustum = new THREE.Frustum();
        this.viewProj = new THREE.Matrix4();
        this.sphere = new THREE.Sphere();
        this.load();
    }

    load() {
        this.experience.resources.loaders.gltfLoader.load("/models/guy.glb", (gltf) => {
            this.setModel(gltf.scene);
            this.setAnimations(gltf.scene, gltf.animations);
            this.doors = new WardrobeDoors(this.room.actualRoom, this.room.roomChildren.wardrobe);
            this.experience.world.environment.collectMaterials(this.doors.group);
            this.experience.theme.on("switch", () => this.onTheme());
            const preloader = this.experience.preloader;
            if (preloader.introDone) this.appear();
            else preloader.once("introdone", () => GSAP.delayedCall(0.15, () => this.appear()));
        });
    }

    setModel(model) {
        // The chair rolls back when he gets up and in again when he sits.
        this.chair = this.room.roomChildren.pc_chair;
        if (this.chair) {
            this.chairBase = this.chair.position.clone();
            const [x0, z0] = onFloor(0, 0);
            const [x1, z1] = onFloor(1, 0);
            this.chairDir = new THREE.Vector3(-(x1 - x0), 0, -(z1 - z0)).normalize(); // -s
        }
        this.chairOut = 0;
        this.mats = {};
        model.traverse((node) => {
            if (!node.isMesh) return;
            node.castShadow = true;
            node.receiveShadow = true;
            node.frustumCulled = false; // the skinned bounds lag behind the poses
            this.mats[node.material.name] = node.material;
        });
        this.dayColors = {};
        Object.keys(PYJAMAS).forEach((k) => { if (this.mats[k]) this.dayColors[k] = this.mats[k].color.clone(); });
        this.nightColors = {};
        Object.entries(PYJAMAS).forEach(([k, hex]) => { this.nightColors[k] = linear(hex); });
        model.scale.setScalar(SCALE);
        // root: position and heading; body: the lying pitch and the changing twirl.
        this.body = new THREE.Group();
        this.body.add(model);
        this.root = new THREE.Group();
        this.root.name = "guy";
        this.root.add(this.body);
        this.root.scale.setScalar(0);
        this.place(PLACES.seat);
        this.room.actualRoom.add(this.root);
        this.room.roomChildren.guy = this.root;
        this.experience.world.environment.collectMaterials(this.root);
        // Dressed for the time of day from the start.
        this.wear(this.wantOutfit());
    }

    setAnimations(model, clips) {
        this.mixer = new THREE.AnimationMixer(model);
        this.actions = {};
        this.weights = {};
        ["idle", "walk", "sit", "lean", "lie", "perch"].forEach((name) => {
            const action = this.mixer.clipAction(THREE.AnimationClip.findByName(clips, name));
            action.play();
            this.actions[name] = action;
            this.weights[name] = name === "sit" ? 1 : 0;
            action.setEffectiveWeight(this.weights[name]);
        });
        this.pose = "sit";
        this.spot = "seat";
        this.plan = this.deskSession();
    }

    appear() {
        if (!this.root) return;
        GSAP.to(this.root.scale, { x: 1, y: 1, z: 1, duration: 0.45, ease: "back.out(1.8)" });
        this.ready = true;
    }

    place(p) {
        this.root.position.copy(p.pos);
        this.heading = p.yaw;
        this.root.rotation.y = p.yaw;
        this.body.rotation.x = p.pitch;
    }

    night() {
        const theme = this.experience.theme;
        return !!theme && theme.theme === "dark";
    }

    wantOutfit() {
        return this.night() ? "pyjamas" : "day";
    }

    wear(outfit) {
        const colors = outfit === "pyjamas" ? this.nightColors : this.dayColors;
        Object.entries(colors).forEach(([k, c]) => { if (this.mats[k]) this.mats[k].color.copy(c); });
        this.outfit = outfit;
        this.experience.requestRender();
    }

    // The theme changed: cut the current rest short, so he heads off to change.
    onTheme() {
        if (!this.plan) return;
        const s = this.plan[0];
        if (!s || s.hold === undefined || !s.cut) return;
        s.hold = Math.min(s.hold, 1.2);
        // Drop the rest of this sitting (leaning back, more typing) too.
        this.plan = [s, ...this.plan.slice(1).filter((x) => !(x.hold !== undefined && x.cut))];
    }

    // Is he sitting at the desk (for the monitor)? reading: leaning back.
    atDesk() {
        if (!this.ready || this.spot !== "seat" || !this.plan) return false;
        const s = this.plan[0];
        return !!s && s.hold !== undefined;
    }

    reading() {
        return this.pose === "lean";
    }

    // ---- plans: lists of steps run in order ----
    // { pose, hold, cut } rests (cut: may be cut short by a theme change);
    // { move: [points] } walks; { turn: yaw } turns on the spot; { go, to, dur } slides
    // between two places while the pose fades; { call } runs once; { spot } records
    // where he now is; { next } plans what comes after.
    deskSession() {
        const steps = [{ pose: "sit", hold: rand(14, 28), cut: true }];
        if (Math.random() < 0.5) steps.push({ pose: "lean", hold: rand(5, 9), cut: true }, { pose: "sit", hold: rand(8, 16), cut: true });
        steps.push({ next: true });
        return steps;
    }

    walkTo(from, to, endYaw) {
        return [
            { move: ROUTES[`${from}>${to}`], pose: "walk" },
            { turn: endYaw, pose: "idle" },
            { spot: to },
        ];
    }

    // From beside the chair: round to the front of the desk, sit on the pulled-back
    // chair, roll in.
    sitDown() {
        return [
            { move: ROUTES["byChair>standDesk"], pose: "walk" },
            { turn: YAW_S, pose: "idle" },
            { go: PLACES.standDesk, to: PLACES.seatBack, pose: "sit", dur: 0.9 },
            { go: PLACES.seatBack, to: PLACES.seat, chair: [1, 0], pose: "sit", dur: 0.7 },
            { spot: "seat" },
            ...this.deskSession(),
        ];
    }

    // Push back from the desk with the chair, stand up, step out past it.
    getUp() {
        return [
            { go: PLACES.seat, to: PLACES.seatBack, chair: [0, 1], pose: "sit", dur: 0.7 },
            { go: PLACES.seatBack, to: PLACES.standDesk, pose: "idle", dur: 0.9 },
            { move: ROUTES["standDesk>byChair"], pose: "walk" },
            { turn: PLACES.byChair.yaw, pose: "idle" },
            { spot: "byChair" },
        ];
    }

    changeClothes() {
        const twirl = () => {
            GSAP.to(this.body.rotation, {
                y: Math.PI * 2, duration: 0.7, ease: "power2.inOut",
                onComplete: () => { this.body.rotation.y = 0; },
            });
            GSAP.delayedCall(0.35, () => this.wear(this.wantOutfit()));
        };
        return [
            { call: () => this.doors.open(true) },
            { pose: "idle", hold: 1.0 },
            { call: twirl },
            { pose: "idle", hold: 1.1 },
            { call: () => this.doors.open(false) },
            { pose: "idle", hold: 0.6 },
        ];
    }

    nextPlan() {
        const mismatch = this.outfit !== this.wantOutfit();
        const night = this.night();
        switch (this.spot) {
            case "seat":
                return [...this.getUp(), { next: true }];
            case "byChair":
                if (mismatch) return [...this.walkTo("byChair", "wardrobe", YAW_T), { next: true }];
                if (Math.random() < (night ? 0.75 : 0.45)) return [...this.walkTo("byChair", "bedside", YAW_T), { spot: "bedsideIn" }, { next: true }];
                // A short break: stretch the legs by the chair, then back to work.
                return [{ pose: "idle", hold: rand(3, 6), cut: true }, ...this.sitDown()];
            case "bedsideIn":
                // Turn round, sit on the edge, then swing the legs up and lie back.
                return [
                    { turn: PLACES.bedsideAway.yaw, pose: "idle" },
                    { go: PLACES.bedsideAway, to: PLACES.bedEdge, pose: "perch", dur: 0.9 },
                    { pose: "perch", hold: rand(0.6, 1.4) },
                    { go: PLACES.bedEdge, to: PLACES.bed, pose: "lie", dur: 1.4 },
                    { pose: "lie", hold: night ? rand(40, 70) : rand(18, 34), cut: true },
                    { go: PLACES.bed, to: PLACES.bedEdge, pose: "perch", dur: 1.3 },
                    { pose: "perch", hold: rand(0.8, 1.6) },
                    { go: PLACES.bedEdge, to: PLACES.bedsideAway, pose: "idle", dur: 0.9 },
                    { spot: "bedsideOut" },
                    { next: true },
                ];
            case "bedsideOut":
                if (mismatch) return [...this.walkTo("bedside", "wardrobe", YAW_T), { next: true }];
                return [...this.walkTo("bedside", "byChair", PLACES.byChair.yaw), ...this.sitDown()];
            case "wardrobe":
            default:
                if (mismatch) return [...this.changeClothes(), { next: true }];
                if (night) return [...this.walkTo("wardrobe", "bedside", YAW_T), { spot: "bedsideIn" }, { next: true }];
                return [...this.walkTo("wardrobe", "byChair", PLACES.byChair.yaw), ...this.sitDown()];
        }
    }

    // ---- per frame ----
    onScreen() {
        const cam = this.experience.camera.orthographicCamera;
        this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        this.frustum.setFromProjectionMatrix(this.viewProj);
        this.root.getWorldPosition(this.sphere.center);
        this.sphere.radius = 1.6 * this.room.actualRoom.scale.x;
        return this.frustum.intersectsSphere(this.sphere);
    }

    blend(dt) {
        const rate = dt / FADE[this.pose];
        Object.entries(this.actions).forEach(([name, action]) => {
            const want = name === this.pose ? 1 : 0;
            const w = this.weights[name];
            const next = w + Math.sign(want - w) * Math.min(Math.abs(want - w), rate);
            this.weights[name] = next;
            action.setEffectiveWeight(next);
        });
    }

    // Moving (walking, turning, sitting down, a pose still fading in) runs every frame,
    // so it is smooth; resting (typing, lying) steps on the 30 Hz clock like the videos.
    moving() {
        const s = this.plan && this.plan[0];
        if (s && (s.go || s.move || s.turn !== undefined)) return true;
        return Object.values(this.weights).some((w) => w > 0.001 && w < 0.999);
    }

    update() {
        if (!this.ready || !this.mixer) return;
        const slot = frameSlot(this.experience.frameTime);
        let dt;
        if (this.moving() && !this.reduceMotion) {
            dt = Math.min(this.experience.time.delta / 1000, 0.05);
            this.lastSlot = slot;
        } else {
            if (slot === this.lastSlot) return;
            dt = this.lastSlot === undefined ? SLOT_MS / 1000 : Math.min(((slot - this.lastSlot) * SLOT_MS) / 1000, 0.1);
            this.lastSlot = slot;
        }
        if (!this.onScreen()) return;
        if (!this.reduceMotion) this.step(dt);
        this.blend(dt);
        this.mixer.update(dt);
    }

    step(dt) {
        // Instant steps run straight through.
        for (let guard = 0; guard < 8; guard++) {
            const s = this.plan[0];
            if (s.next) { this.plan = this.nextPlan(); continue; }
            if (s.spot) { this.spot = s.spot; this.plan.shift(); continue; }
            if (s.call) { s.call(); this.plan.shift(); continue; }
            break;
        }
        const s = this.plan[0];
        if (s.pose) this.pose = s.pose;
        let done = false;
        if (s.go) done = this.slide(s, dt);
        else if (s.move) done = this.walk(s, dt);
        else if (s.turn !== undefined) done = this.turnTo(s.turn, dt) < 0.02 && Math.abs(this.turnSpeed || 0) < 0.05;
        else {
            s.hold -= dt;
            done = s.hold <= 0;
        }
        if (done) this.plan.shift();
    }

    // Slide from one place to another (eased), e.g. sitting down or lying down.
    slide(s, dt) {
        s.t = (s.t || 0) + dt / s.dur;
        const k = THREE.MathUtils.smootherstep(Math.min(s.t, 1), 0, 1);
        this.root.position.lerpVectors(s.go.pos, s.to.pos, k);
        this.heading = s.go.yaw + wrap(s.to.yaw - s.go.yaw) * k;
        this.root.rotation.y = this.heading;
        this.body.rotation.x = s.go.pitch + (s.to.pitch - s.go.pitch) * k;
        if (s.chair && this.chair) {
            this.chairOut = s.chair[0] + (s.chair[1] - s.chair[0]) * k;
            this.chair.position.copy(this.chairBase).addScaledVector(this.chairDir, this.chairOut * CHAIR_BACK);
        }
        if (s.t >= 1) {
            this.turnSpeed = 0;
            return true;
        }
        return false;
    }

    // Eased turn toward a heading; returns the remaining angle.
    turnTo(yaw, dt) {
        const diff = wrap(yaw - this.heading);
        const want = THREE.MathUtils.clamp(diff * 3, -TURN_MAX, TURN_MAX);
        this.turnSpeed = (this.turnSpeed || 0) + THREE.MathUtils.clamp(want - (this.turnSpeed || 0), -TURN_ACCEL * dt, TURN_ACCEL * dt);
        this.heading += this.turnSpeed * dt;
        this.root.rotation.y = this.heading;
        return Math.abs(diff);
    }

    walk(s, dt) {
        if (s.i === undefined) s.i = 0;
        const target = s.move[s.i];
        const pos = this.root.position;
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const dist = Math.hypot(dx, dz);
        const diff = this.turnTo(Math.atan2(dx, dz), dt);
        const facing = Math.cos(Math.min(diff * 1.6, Math.PI / 2));
        const last = s.i === s.move.length - 1;
        const arrive = last && dist < 0.4 ? 0.35 + (0.65 * dist) / 0.4 : 1;
        const want = SPEED * facing * facing * arrive;
        this.speed = (this.speed || 0) + THREE.MathUtils.clamp(want - (this.speed || 0), -1.2 * dt, 1.2 * dt);
        const step = Math.min(dist, this.speed * dt);
        if (dist > 1e-4) {
            pos.x += (dx / dist) * step;
            pos.z += (dz / dist) * step;
        }
        this.actions.walk.timeScale = Math.max(0.4, this.speed / STRIDE);
        if (dist < 0.04) {
            s.i++;
            if (s.i >= s.move.length) {
                this.speed = 0;
                return true;
            }
        }
        return false;
    }
}
