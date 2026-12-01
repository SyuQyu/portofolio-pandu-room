import * as THREE from "three";
import GSAP from "gsap";
import Experience from "../Experience.js";

// A cat that wanders the open floor of the room.
//
// Model: "Starlit Mooncat" (Meshy AI export supplied by the site owner), reduced from
// 2.7 M to 5 k triangles in Blender, base colour 1024 px / normal 512 px WebP, Draco.
// It has no rig, so the walk is procedural: a step bob, a little sway and smooth turns.
//
// It is loaded after the room (it is not needed for the first frame) and pops in once
// the intro has finished. It walks a small graph of floor spots laid out around the
// furniture, so it never has to path-find: every edge is a straight line on free floor.
// Coordinates are in room space (the room group's local space; the floor top is y 0.22).
const FLOOR_Y = 0.22;
const SCALE = 0.3; // the model is 1.9 units tall; a cat stands about half a bed high
const SPEED = 0.42; // room units per second
const TURN = 5; // turn rate (1/s)
// The floor is a square turned ~35 deg in room space. Spots are given in floor
// coordinates instead: (s, t) from the front corner, s toward the left corner (the desk
// side), t toward the right corner (the wardrobe side), both 0..1. They were picked from a free-floor map built from the furniture's
// geometry: the strip along the open front edges, the gap between the low table and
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

        // body: bob and sway; root: position and heading on the floor.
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
        this.walked = 0;
        this.look = 0;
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
        if (!this.ready || this.reduceMotion) return;
        // Clamp: a background tab returns with a huge delta.
        const dt = Math.min(this.experience.time.delta / 1000, 0.05);

        if (this.state === "idle") {
            this.wait -= dt;
            // Turn to look somewhere once, then hold perfectly still: a still frame is a
            // frame the render scheduler can skip.
            const body = this.body;
            const settle = (value, target) => {
                const next = value + (target - value) * Math.min(1, 6 * dt);
                return Math.abs(next - target) < 0.0005 ? target : next;
            };
            body.rotation.y = settle(body.rotation.y, this.look);
            body.rotation.z = settle(body.rotation.z, 0);
            body.position.y = settle(body.position.y, 0);
            if (this.wait <= 0) this.pickNext();
            return;
        }

        const pos = this.root.position;
        const dx = this.target.x - pos.x;
        const dz = this.target.z - pos.z;
        const dist = Math.hypot(dx, dz);

        // Turn toward the target first, walk once roughly facing it. The idle head turn
        // unwinds as it sets off.
        this.body.rotation.y *= 1 - Math.min(1, 6 * dt);
        const want = Math.atan2(-dz, dx);
        let diff = want - this.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        this.heading += diff * Math.min(1, TURN * dt);
        this.root.rotation.y = this.heading;

        const facing = Math.abs(diff) < 0.6;
        // Turn on the spot first: walking while still turning would cut corners into
        // the furniture the paths go around.
        const step = facing ? Math.min(dist, SPEED * dt * (dist < 0.3 ? 0.5 + dist / 0.6 : 1)) : 0;
        if (dist > 0.0001) {
            pos.x += (dx / dist) * step;
            pos.z += (dz / dist) * step;
        }

        // Procedural gait: a light bob per step and a small side-to-side roll.
        this.walked += step;
        const phase = this.walked * 9;
        this.body.position.y = Math.abs(Math.sin(phase)) * 0.012;
        this.body.rotation.z = Math.sin(phase) * 0.03;

        if (dist < 0.02) {
            this.state = "idle";
            this.wait = 2 + Math.random() * 5;
            this.look = Math.random() < 0.6 ? (Math.random() - 0.5) * 0.8 : 0;
        }
    }
}
