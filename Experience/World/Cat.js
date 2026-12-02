import * as THREE from "three";
import GSAP from "gsap";
import Experience from "../Experience.js";
import { SLOT_MS, frameSlot } from "../Utils/RenderScheduler.js";
import { FLOOR_Y, onFloor, toFloor, floorRoute } from "./FloorPlan.js";
import HeadLook from "./HeadLook.js";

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
//
// Play: it turns its head to follow the cursor, and when the laser dot (Laser.js) is
// on the floor it stalks it, runs after it (routing round the table and the bed),
// pounces when it stops, and sits over its catch. When the dot goes it trots back to
// the nearest spot and carries on. Left alone for a while it curls up and sleeps, and
// jumps up startled when the visitor comes back (the idle watch in Interact.js).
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
// Chasing the laser: a trot, quick on its feet.
const RUN = 0.95;
const RUN_TURN_MAX = 5;
const RUN_TURN_ACCEL = 16;
const RUN_ACCEL = 3;
const NOTICE = 0.35; // s it stares at a new dot before running
const POUNCE = 0.36; // s in the air
const LOSE = 1.0; // s without a dot before it gives up
const PLAY = ["notice", "chase", "pounce", "caught"];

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
        // Kept for the kittens (KittenRain.js).
        this.model = model;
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
        this.clips = clips;
        this.look = new HeadLook(model, this.room.actualRoom, {
            yawMax: 1.0, pitchMax: 0.45, rate: 7,
            forward: (h, out) => out.set(Math.cos(h), 0, -Math.sin(h)),
        });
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
        this.wake();
        // Petted mid-play: afterwards it heads back to its usual spots.
        if (PLAY.includes(this.state) || this.state === "return") {
            this.state = "rest";
            this.plan = [{ pose: "sit", hold: 3.5 }, { pose: "idle", hold: 0.6 }];
            this.petted = 3.5;
            this.afterPet = true;
            return;
        }
        // Mid-walk, it walks on to the same spot afterwards (a new spot picked from
        // halfway along a path could cut through the furniture).
        if (this.state === "walk") this.resumeWalk = true;
        this.speed = 0;
        this.turnSpeed = 0;
        this.state = "rest";
        this.plan = [{ pose: "sit", hold: 3.5 }, { pose: "idle", hold: 0.6 }];
        this.petted = 3.5;
    }

    // ---- sleep ----
    // Curl up where it is (after the walk in progress, if any).
    sleep() {
        if (!this.ready || this.sleeping || PLAY.includes(this.state)) return;
        this.sleeping = true;
        if (this.state === "rest") this.plan = [{ pose: "sit", hold: 1.2 }, { pose: "lie", hold: Infinity }];
    }

    // Woken: up on its feet with a start. Returns whether it was asleep.
    wake() {
        if (!this.sleeping) return false;
        this.sleeping = false;
        if (this.state === "rest") this.plan = [{ pose: "idle", hold: 1.1 }];
        if (!this.reduceMotion && this.model) {
            GSAP.fromTo(this.model.position, { y: 0 }, { y: 0.09, duration: 0.14, ease: "power2.out", yoyo: true, repeat: 1 });
        }
        return true;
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

    // Where its head turns: the laser dot while playing, else the cursor.
    aim(head, out) {
        if (this.sleeping || this.pose === "lie") return null;
        const laser = this.experience.world.laser;
        if (laser && laser.active) return out.copy(laser.pos);
        const interact = this.experience.world.interact;
        return interact ? interact.lookPoint(head, out) : null;
    }

    // ---- laser play ----
    // Back on the normal walk graph: the nearest spot, by a route round the furniture.
    returnToSpot() {
        const here = toFloor(this.root.position.x, this.root.position.z);
        let best = null;
        Object.entries(SPOTS).forEach(([k, [x, z]]) => {
            const d = Math.hypot(x - this.root.position.x, z - this.root.position.z);
            if (!best || d < best.d) best = { k, d, x, z };
        });
        this.spot = best.k;
        this.lastSpot = null;
        this.route = floorRoute(here, toFloor(best.x, best.z)).map(([s, t]) => {
            const [x, z] = onFloor(s, t);
            return new THREE.Vector3(x, FLOOR_Y, z);
        });
        this.target = this.route.shift();
        this.state = "return";
        this.pose = "walk";
    }

    play(laser, dt) {
        const pos = this.root.position;
        if (!laser || !laser.active) {
            this.lost = (this.lost || 0) + dt;
            if (this.state !== "pounce" && this.lost > LOSE) {
                this.returnToSpot();
                return;
            }
            if (this.state === "chase" || this.state === "notice") this.brake(dt);
            if (this.state !== "pounce") return;
        } else {
            this.lost = 0;
        }
        const dot = laser.pos;
        const dist = Math.hypot(dot.x - pos.x, dot.z - pos.z);
        switch (this.state) {
            case "notice":
                // Freeze and stare (the head follows the dot), then go.
                this.pose = "idle";
                this.faceToward(dot, dt);
                this.noticed += dt;
                if (this.noticed > NOTICE) this.state = "chase";
                break;
            case "chase": {
                const route = floorRoute(toFloor(pos.x, pos.z), toFloor(dot.x, dot.z));
                const [x, z] = onFloor(route[0][0], route[0][1]);
                const near = route.length === 1 && dist < 0.42;
                if (near && laser.still > 0.22) {
                    this.startPounce(dot);
                    break;
                }
                this.pose = "walk";
                this.runTo(x, z, near ? 0.3 : RUN, dt);
                break;
            }
            case "pounce": {
                const p = this.pounce;
                p.t = Math.min(1, p.t + dt / POUNCE);
                const k = THREE.MathUtils.smootherstep(p.t, 0, 1);
                pos.lerpVectors(p.from, p.to, k);
                pos.y = FLOOR_Y + Math.sin(Math.PI * p.t) * 0.16;
                if (p.t >= 1) {
                    pos.y = FLOOR_Y;
                    this.state = "caught";
                    this.caught = 0;
                    this.pose = "sit";
                    const sound = this.experience.sound;
                    if (sound) sound.play("mrrp");
                }
                break;
            }
            case "caught":
                // Sits over its catch; off again once the dot has got away.
                this.caught += dt;
                this.faceToward(dot, dt);
                if (this.caught > 0.7 && dist > 0.3) this.state = "chase";
                break;
        }
    }

    startPounce(dot) {
        const pos = this.root.position;
        const dx = dot.x - pos.x;
        const dz = dot.z - pos.z;
        const d = Math.hypot(dx, dz) || 1;
        // Land with the front paws on the dot.
        const reach = Math.max(0, d - 0.1);
        this.pounce = {
            t: 0,
            from: pos.clone(),
            to: new THREE.Vector3(pos.x + (dx / d) * reach, FLOOR_Y, pos.z + (dz / d) * reach),
        };
        this.heading = Math.atan2(-dz, dx);
        this.root.rotation.y = this.heading;
        this.speed = 0;
        this.turnSpeed = 0;
        this.state = "pounce";
        this.pose = "idle";
    }

    // Turn on the spot toward a point once it is well off to one side (the head turns
    // first, the body follows).
    faceToward(p, dt) {
        const want = Math.atan2(-(p.z - this.root.position.z), p.x - this.root.position.x);
        const diff = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
        if (Math.abs(diff) < 0.6 && !this.facing) return;
        this.facing = Math.abs(diff) > 0.15;
        this.heading += diff * Math.min(1, 5 * dt);
        this.root.rotation.y = this.heading;
    }

    brake(dt) {
        this.speed = Math.max(0, this.speed - RUN_ACCEL * dt);
        if (this.speed < 0.02) this.pose = "idle";
    }

    // Run toward (x, z) at up to `top` speed, turning quickly. Returns the distance left.
    runTo(x, z, top, dt) {
        const pos = this.root.position;
        const dx = x - pos.x;
        const dz = z - pos.z;
        const dist = Math.hypot(dx, dz);
        const want = Math.atan2(-dz, dx);
        const diff = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
        const wantTurn = THREE.MathUtils.clamp(diff * 4, -RUN_TURN_MAX, RUN_TURN_MAX);
        this.turnSpeed += THREE.MathUtils.clamp(wantTurn - this.turnSpeed, -RUN_TURN_ACCEL * dt, RUN_TURN_ACCEL * dt);
        this.heading += this.turnSpeed * dt;
        this.root.rotation.y = this.heading;
        const facing = Math.cos(Math.min(Math.abs(diff) * 1.4, Math.PI / 2));
        const wantSpeed = top * facing * Math.min(1, dist / 0.15);
        this.speed += THREE.MathUtils.clamp(wantSpeed - this.speed, -RUN_ACCEL * dt, RUN_ACCEL * dt);
        const step = Math.min(dist, this.speed * dt);
        if (dist > 1e-4) {
            pos.x += (dx / dist) * step;
            pos.z += (dz / dist) * step;
        }
        const pace = Math.max(this.speed, Math.abs(this.turnSpeed) * 0.1);
        this.actions.walk.timeScale = THREE.MathUtils.clamp(pace / STRIDE, 0.4, 4.2);
        return dist;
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
        const laser = this.experience.world.laser;
        const playing = PLAY.includes(this.state) || this.state === "return";
        // Play runs every frame (it is fast); otherwise step once per 30 Hz slot.
        // Clamp: a background tab returns with a huge gap.
        const slot = frameSlot(this.experience.frameTime);
        let dt;
        if (playing || (laser && laser.active)) {
            dt = Math.min(this.experience.time.delta / 1000, 0.05);
            this.lastSlot = slot;
        } else {
            if (slot === this.lastSlot) return;
            dt = this.lastSlot === undefined ? SLOT_MS / 1000 : Math.min(((slot - this.lastSlot) * SLOT_MS) / 1000, 0.1);
            this.lastSlot = slot;
        }
        if (!this.onScreen()) return;
        if (this.petted > 0) this.petted -= dt;

        // A dot on the floor: drop everything (unless being petted) and stalk it.
        if (laser && laser.active && !playing && !(this.petted > 0)) {
            this.wake();
            this.state = "notice";
            this.noticed = 0;
            this.lost = 0;
            this.speed = 0;
            this.turnSpeed = 0;
        }

        if (PLAY.includes(this.state)) {
            this.play(laser, dt);
        } else if (this.state === "return") {
            if (this.runTo(this.target.x, this.target.z, 0.45, dt) < 0.04) {
                if (this.route.length) this.target = this.route.shift();
                else {
                    this.speed = 0;
                    this.turnSpeed = 0;
                    this.state = "rest";
                    this.plan = [{ pose: "sit", hold: 1.5 }, { pose: "idle", hold: 0.8 }];
                }
            }
        } else if (this.state === "rest") {
            const step = this.plan[0];
            this.pose = step.pose;
            step.hold -= dt;
            if (step.hold <= 0) {
                this.plan.shift();
                if (!this.plan.length) {
                    if (this.afterPet) {
                        this.afterPet = false;
                        this.resumeWalk = false;
                        this.returnToSpot();
                    } else if (this.resumeWalk) {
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
        this.look.before();
        this.mixer.update(dt);
        this.look.after((h, out) => this.aim(h, out), this.heading, dt);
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
            this.plan = this.sleeping ? [{ pose: "sit", hold: 1.2 }, { pose: "lie", hold: Infinity }] : this.restPlan();
        }
    }
}
