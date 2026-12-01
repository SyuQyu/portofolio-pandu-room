import * as THREE from "three";
import GSAP from "gsap";
import Experience from "../Experience.js";
import { SLOT_MS, frameSlot } from "../Utils/RenderScheduler.js";

// A cat that wanders the open floor of the room.
//
// Model: "Starlit Mooncat" (Meshy AI export supplied by the site owner), reduced from
// 2.7 M to 5 k triangles in Blender, base colour 1024 px / normal 512 px WebP, Draco.
// Rigged in Blender (spine, neck, head, 4 tail bones, 3 per leg) with two clips:
// "walk" (1 s lateral-sequence walk: left hind, left fore, right hind, right fore) and
// "idle" (3 s of breathing and a swaying tail).
//
// It is loaded after the room (it is not needed for the first frame) and pops in once
// the intro has finished. It walks a small graph of floor spots laid out around the
// furniture, so it never has to path-find: every edge is a straight line on free floor.
// Coordinates are in room space (the room group's local space; the floor top is y 0.22).
//
// Cost: the cat steps on the render scheduler's 30 Hz clock (the same frame slots the
// wall/PC videos refresh on), so in views that show the videos it adds no renders of
// its own; and it stops entirely while it is outside the camera's view.
const FLOOR_Y = 0.22;
const SCALE = 0.3; // the model is 1.9 units tall; a cat stands about half a bed high
const SPEED = 0.26; // room units per second
// Ground covered by one walk cycle at SCALE (paw travel during stance), so the clip is
// played at the speed that keeps the paws from sliding.
const STRIDE = 0.154;
const TURN = 5; // turn rate (1/s)
// The floor is a square turned ~35 deg in room space. Spots are given in floor
// coordinates instead: (s, t) from the front corner, s toward the left corner (the desk
// side), t toward the right corner (the wardrobe side), both 0..1. They were picked
// from a free-floor map built from the furniture's geometry: the strip along the open front edges, the gap between the low table and
// the bed, the space behind the table, and the spot in front of the wardrobe.
const FLOOR = { front: [0.18, 3.56], toLeft: [-3.63, -2.57], toRight: [3.13, -4.41] };
const onFloor = (s, t) => [
    FLOOR.front[0] + FLOOR.toLeft[0] * s + FLOOR.toRight[0] * t,
    FLOOR.front[1] + FLOOR.toLeft[1] * s + FLOOR.toRight[1] * t,
];
const SPOTS = {
    corner: onFloor(0.12, 0.14), // front corner, by the pink mat
    desk: onFloor(0.38, 0.12), // in front of the desk
    front: onFloor(0.08, 0.4), // in front of the low table
    right: onFloor(0.12, 0.72), // front right
    wardrobe: onFloor(0.24, 0.76), // at the wardrobe's feet
    lane: onFloor(0.18, 0.6), // into the gap between the table and the bed
    gap: onFloor(0.42, 0.6),
    back: onFloor(0.62, 0.46), // behind the table, between the chair and the bed
};
const PATHS = [
    ["corner", "desk"], ["corner", "front"], ["front", "lane"], ["front", "right"],
    ["right", "wardrobe"], ["right", "lane"], ["lane", "gap"], ["gap", "back"],
];
// The model's nose points along +Z in its own space; turn it to face +X at yaw 0.
const MODEL_YAW = Math.PI / 2;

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
        loader.load("/models/cat.glb", (gltf) => {
            this.setModel(gltf.scene);
            this.setAnimations(gltf.scene, gltf.animations);
            // Pop in after the furniture has, as the last piece of the room.
            const preloader = this.experience.preloader;
            if (preloader.introDone) this.appear();
            else preloader.once("introdone", () => GSAP.delayedCall(0.3, () => this.appear()));
        });
    }

    setModel(model) {
        model.traverse((node) => {
            if (!node.isMesh) return;
            node.castShadow = true;
            node.receiveShadow = true;
        });
        model.rotation.y = MODEL_YAW;
        model.scale.setScalar(SCALE);

        // body: the idle head turn; root: position and heading on the floor.
        this.body = new THREE.Group();
        this.body.add(model);
        this.root = new THREE.Group();
        this.root.name = "cat";
        this.root.add(this.body);
        this.root.scale.setScalar(0);

        this.spot = "front";
        const [x, z] = SPOTS[this.spot];
        this.root.position.set(x, FLOOR_Y, z);
        this.heading = Math.PI * 0.75;
        this.root.rotation.y = this.heading;

        this.room.actualRoom.add(this.root);
        this.room.roomChildren.cat = this.root;
        this.experience.world.environment.collectMaterials(this.root);

        this.state = "idle";
        this.wait = 1.5;
        this.look = 0;
        this.frustum = new THREE.Frustum();
        this.viewProj = new THREE.Matrix4();
        this.sphere = new THREE.Sphere();
    }

    setAnimations(model, clips) {
        this.mixer = new THREE.AnimationMixer(model);
        const clip = (name) => THREE.AnimationClip.findByName(clips, name);
        this.walk = this.mixer.clipAction(clip("walk"));
        this.idle = this.mixer.clipAction(clip("idle"));
        this.walk.play();
        this.idle.play();
        this.walk.setEffectiveWeight(0);
        this.idle.setEffectiveWeight(1);
        // Start the idle loop somewhere random, so the tail is not mid-swing in sync
        // with every reload.
        this.idle.time = Math.random() * clip("idle").duration;
        this.gait = 0; // 0 idle .. 1 walking, eased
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

    appear() {
        if (!this.root) return;
        GSAP.to(this.root.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: "back.out(2)" });
        this.ready = true;
    }

    pickNext() {
        const options = this.neighbours[this.spot].filter((k) => k !== this.lastSpot);
        const list = options.length ? options : this.neighbours[this.spot];
        this.lastSpot = this.spot;
        this.spot = list[Math.floor(Math.random() * list.length)];
        const [x, z] = SPOTS[this.spot];
        this.target = new THREE.Vector3(x, FLOOR_Y, z);
        this.state = "walk";
    }

    update() {
        if (!this.ready || this.reduceMotion || !this.mixer) return;
        // Step once per 30 Hz slot. Clamp: a background tab returns with a huge gap.
        const slot = frameSlot(this.experience.frameTime);
        if (slot === this.lastSlot) return;
        const dt = this.lastSlot === undefined ? SLOT_MS / 1000 : Math.min(((slot - this.lastSlot) * SLOT_MS) / 1000, 0.1);
        this.lastSlot = slot;
        if (!this.onScreen()) return;

        let speed = 0;
        if (this.state === "idle") {
            this.wait -= dt;
            this.body.rotation.y += (this.look - this.body.rotation.y) * Math.min(1, 4 * dt);
            if (this.wait <= 0) this.pickNext();
        } else {
            const pos = this.root.position;
            const dx = this.target.x - pos.x;
            const dz = this.target.z - pos.z;
            const dist = Math.hypot(dx, dz);

            // Turn toward the target first, walk once roughly facing it. The idle head
            // turn unwinds as it sets off.
            this.body.rotation.y *= 1 - Math.min(1, 6 * dt);
            const want = Math.atan2(-dz, dx);
            let diff = want - this.heading;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            this.heading += diff * Math.min(1, TURN * dt);
            this.root.rotation.y = this.heading;

            // Turn on the spot first: walking while still turning would cut corners into
            // the furniture the paths go around. Slow down over the last bit.
            const facing = Math.abs(diff) < 0.6;
            speed = facing ? SPEED * (dist < 0.3 ? 0.4 + (0.6 * dist) / 0.3 : 1) : 0;
            const step = Math.min(dist, speed * dt);
            if (dist > 0.0001) {
                pos.x += (dx / dist) * step;
                pos.z += (dz / dist) * step;
            }
            if (dist < 0.02) {
                this.state = "idle";
                this.wait = 2 + Math.random() * 5;
                this.look = Math.random() < 0.6 ? (Math.random() - 0.5) * 0.8 : 0;
            }
            // Turning on the spot still steps (slowly), as cats do.
            if (!facing) speed = SPEED * 0.45;
        }

        // Blend between the clips and play the walk at the pace of the ground covered.
        const walking = this.state === "walk" ? 1 : 0;
        this.gait += (walking - this.gait) * Math.min(1, 5 * dt);
        this.walk.setEffectiveWeight(this.gait);
        this.idle.setEffectiveWeight(1 - this.gait);
        this.walk.timeScale = Math.max(0.3, speed / STRIDE);
        this.mixer.update(dt);
    }
}
