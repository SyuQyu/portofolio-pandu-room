import * as THREE from "three";
import GSAP from "gsap";
import Experience from "../Experience.js";
import { SLOT_MS, frameSlot } from "../Utils/RenderScheduler.js";
import { FLOOR_Y, onFloor } from "./FloorPlan.js";

// A cat that wanders the open floor of the room.
//
// Model: "Starlit Mooncat" (Meshy AI export supplied by the site owner), reduced from
// 2.7 M to 5 k triangles in Blender, base colour 1024 px / normal 512 px WebP, Draco.
// Rigged in Blender (spine, neck, head, 4 tail bones, 3 per leg) with four clips:
// "walk" (1 s lateral-sequence walk: left hind, left fore, right hind, right fore),
// "idle" (standing: breathing, swaying tail), "sit" and "lie" (resting poses that
// breathe and flick the tail tip). Changing pose cross-fades between the clips, so the
// cat sits down, lies down and gets up instead of snapping between poses.
//
// It is loaded after the room (it is not needed for the first frame) and pops in once
// the intro has finished. It walks a small graph of floor spots laid out around the
// furniture, so it never has to path-find: every edge is a straight line on free floor.
// Coordinates are in room space (the room group's local space; the floor top is y 0.22).
//
// Cost: the cat steps on the render scheduler's 30 Hz clock (the same frame slots the
// wall/PC videos refresh on), so in views that show the videos it adds no renders of
// its own; and it stops entirely while it is outside the camera's view.
const SCALE = 0.3; // the model is 1.9 units tall; a cat stands about half a bed high
const SPEED = 0.26; // room units per second
// Ground covered by one walk cycle at SCALE (paw travel during stance), so the clip is
// played at the speed that keeps the paws from sliding.
const STRIDE = 0.154;
// Turning: the angular speed eases up and down (no snapping round), capped like a cat
// stepping round on the spot.
const TURN_MAX = 1.7; // rad/s
const TURN_ACCEL = 3.5; // rad/s^2
const ACCEL = 0.5; // change of walking speed, units/s^2
// How long a pose change takes (s), keyed by the pose being entered.
const FADE = { idle: 0.8, walk: 0.35, sit: 1.0, lie: 1.3 };

// Spots in floor coordinates (see FloorPlan.js), picked from a free-floor map built from the
// furniture's geometry: the strip along the open front edges, the gap between the low
// table and the bed, and the spot in front of the wardrobe. The space behind the table
// is left to the room's owner, who walks there between the desk and the bed.
const SPOTS = {
    corner: onFloor(0.12, 0.14), // front corner, by the pink mat
    desk: onFloor(0.38, 0.12), // in front of the desk
    front: onFloor(0.08, 0.4), // in front of the low table
    right: onFloor(0.12, 0.72), // front right
    wardrobe: onFloor(0.24, 0.76), // at the wardrobe's feet
    lane: onFloor(0.18, 0.6), // into the gap between the table and the bed
    gap: onFloor(0.42, 0.6),
};
const PATHS = [
    ["corner", "desk"], ["corner", "front"], ["front", "lane"], ["front", "right"],
    ["right", "wardrobe"], ["right", "lane"], ["lane", "gap"],
];
// The model's nose points along +Z in its own space; turn it to face +X at yaw 0.
const MODEL_YAW = Math.PI / 2;

function castShadows(model) {
    model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
    });
}

export default class Cat {
    constructor() {
        this.experience = new Experience();
        this.room = this.experience.world.room;
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.neighbours = {};
        Object.keys(SPOTS).forEach((k) => { this.neighbours[k] = []; });
        PATHS.forEach(([a, b]) => { this.neighbours[a].push(b); this.neighbours[b].push(a); });

        this.load();
    }

    load() {
        const loader = this.experience.resources.loaders.gltfLoader;
        loader.load("/models/cat.glb", async (gltf) => {
            // Shaders compile in the background before it joins the room.
            castShadows(gltf.scene);
            await this.experience.renderer.precompile(gltf.scene);
            this.setModel(gltf.scene);
            this.setAnimations(gltf.scene, gltf.animations);
            // Pop in after the furniture has, as the last piece of the room.
            const preloader = this.experience.preloader;
            if (preloader.introDone) this.appear();
            else preloader.once("introdone", () => GSAP.delayedCall(0.3, () => this.appear()));
        });
    }

    setModel(model) {
        model.rotation.y = MODEL_YAW;
        model.scale.setScalar(SCALE);

        // root: position and heading on the floor.
        this.root = new THREE.Group();
        this.root.name = "cat";
        this.root.add(model);
        this.root.scale.setScalar(0);

        this.spot = "front";
        const [x, z] = SPOTS[this.spot];
        this.root.position.set(x, FLOOR_Y, z);
        this.heading = Math.PI * 0.75;
        this.root.rotation.y = this.heading;
        this.turnSpeed = 0;
        this.speed = 0;

        this.room.actualRoom.add(this.root);
        this.room.roomChildren.cat = this.root;
        this.experience.world.environment.collectMaterials(this.root);

        this.frustum = new THREE.Frustum();
        this.viewProj = new THREE.Matrix4();
        this.sphere = new THREE.Sphere();
    }

    setAnimations(model, clips) {
        this.mixer = new THREE.AnimationMixer(model);
        this.actions = {};
        this.weights = {};
        ["idle", "walk", "sit", "lie"].forEach((name) => {
            const clip = THREE.AnimationClip.findByName(clips, name);
            const action = this.mixer.clipAction(clip);
            action.play();
            // Start each loop somewhere random, so it is not in step on every reload.
            action.time = Math.random() * clip.duration;
            this.actions[name] = action;
            this.weights[name] = name === "idle" ? 1 : 0;
            action.setEffectiveWeight(this.weights[name]);
        });
        this.pose = "idle";
        this.state = "rest";
        this.plan = [{ pose: "idle", hold: 1.5 }];
    }

    appear() {
        if (!this.root) return;
        GSAP.to(this.root.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: "back.out(2)" });
        this.ready = true;
    }

    // Clicked: stop where it is and sit down, pleased (the hearts are drawn by
    // Interact.js), then carry on as before.
    poke() {
        if (!this.ready || !this.mixer) return;
        // Mid-walk, it walks on to the same spot afterwards (a new spot picked from
        // halfway along a path could cut through the furniture).
        if (this.state === "walk") this.resumeWalk = true;
        this.speed = 0;
        this.turnSpeed = 0;
        this.state = "rest";
        this.plan = [{ pose: "sit", hold: 3.5 }, { pose: "idle", hold: 0.6 }];
    }

    headPosition(target) {
        if (!this.headBone) this.root.traverse((n) => { if (n.isBone && n.name === "head") this.headBone = n; });
        return this.headBone ? this.headBone.getWorldPosition(target) : this.root.getWorldPosition(target);
    }

    // Is the cat inside the camera's view? (Off screen it does not need to move.)
    onScreen() {
        const cam = this.experience.camera.orthographicCamera;
        this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        this.frustum.setFromProjectionMatrix(this.viewProj);
        this.root.getWorldPosition(this.sphere.center);
        this.sphere.radius = 0.6 * this.room.actualRoom.scale.x;
        return this.frustum.intersectsSphere(this.sphere);
    }

    // What to do on arriving somewhere: stand and look, sit for a while, or sit and
    // then lie down for longer. Every plan ends standing, ready to walk on.
    restPlan() {
        const r = Math.random();
        const rand = (a, b) => a + Math.random() * (b - a);
        if (r < 0.45) return [{ pose: "idle", hold: rand(2, 5) }];
        if (r < 0.8) return [{ pose: "sit", hold: rand(6, 12) }, { pose: "idle", hold: 1 }];
        return [
            { pose: "sit", hold: 1.8 },
            { pose: "lie", hold: rand(12, 24) },
            { pose: "sit", hold: 1.5 },
            { pose: "idle", hold: 1 },
        ];
    }

    pickNext() {
        const options = this.neighbours[this.spot].filter((k) => k !== this.lastSpot);
        const list = options.length ? options : this.neighbours[this.spot];
        this.lastSpot = this.spot;
        this.spot = list[Math.floor(Math.random() * list.length)];
        const [x, z] = SPOTS[this.spot];
        this.target = new THREE.Vector3(x, FLOOR_Y, z);
        this.state = "walk";
        this.pose = "walk";
    }

    // Fade every clip toward the current pose at that pose's rate.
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

    update() {
        if (!this.ready || this.reduceMotion || !this.mixer) return;
        // Step once per 30 Hz slot. Clamp: a background tab returns with a huge gap.
        const slot = frameSlot(this.experience.frameTime);
        if (slot === this.lastSlot) return;
        const dt = this.lastSlot === undefined ? SLOT_MS / 1000 : Math.min(((slot - this.lastSlot) * SLOT_MS) / 1000, 0.1);
        this.lastSlot = slot;
        if (!this.onScreen()) return;

        if (this.state === "rest") {
            const step = this.plan[0];
            this.pose = step.pose;
            step.hold -= dt;
            if (step.hold <= 0) {
                this.plan.shift();
                if (!this.plan.length) {
                    if (this.resumeWalk) {
                        this.resumeWalk = false;
                        this.state = "walk";
                        this.pose = "walk";
                    } else this.pickNext();
                }
            }
        } else {
            this.walkStep(dt);
        }

        this.blend(dt);
        this.mixer.update(dt);
    }

    walkStep(dt) {
        const pos = this.root.position;
        const dx = this.target.x - pos.x;
        const dz = this.target.z - pos.z;
        const dist = Math.hypot(dx, dz);

        // Turn with an eased angular speed: speed up, cruise, slow into the new heading.
        const want = Math.atan2(-dz, dx);
        let diff = want - this.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const wantTurn = THREE.MathUtils.clamp(diff * 2.2, -TURN_MAX, TURN_MAX);
        this.turnSpeed += THREE.MathUtils.clamp(wantTurn - this.turnSpeed, -TURN_ACCEL * dt, TURN_ACCEL * dt);
        this.heading += this.turnSpeed * dt;
        this.root.rotation.y = this.heading;

        // Walk on only once roughly facing the way (so it never cuts a corner into the
        // furniture), easing in as the turn finishes; slow down over the last bit.
        const facing = Math.cos(Math.min(Math.abs(diff) * 1.8, Math.PI / 2));
        const arrive = dist < 0.3 ? 0.35 + (0.65 * dist) / 0.3 : 1;
        const wantSpeed = SPEED * facing * facing * arrive;
        this.speed += THREE.MathUtils.clamp(wantSpeed - this.speed, -ACCEL * dt, ACCEL * dt);
        const step = Math.min(dist, this.speed * dt);
        if (dist > 0.0001) {
            pos.x += (dx / dist) * step;
            pos.z += (dz / dist) * step;
        }

        // Paws keep pace with the ground covered; turning on the spot still steps.
        const pace = Math.max(this.speed, Math.abs(this.turnSpeed) * 0.12);
        this.actions.walk.timeScale = Math.max(0.25, pace / STRIDE);

        if (dist < 0.03) {
            this.speed = 0;
            this.turnSpeed = 0;
            this.state = "rest";
            this.plan = this.restPlan();
        }
    }
}
