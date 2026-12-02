import * as THREE from "three";
import GSAP from "gsap";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { FLOOR_Y, FREE, onFloor } from "./FloorPlan.js";

// Easter egg: type "meow" (or the Konami code), or tap the cat five times quickly, and
// kittens drop into the room, land, look about, and pop away a few seconds later.
//
// Each kitten is a copy of the cat's own rigged model at half size: it shares the cat's
// geometry and materials (so no new shaders), with its own skeleton and its own
// animation mixer playing one of the cat's clips.
const COUNT = 7;
const STAY = 6.5; // s on the floor
const rand = (a, b) => a + Math.random() * (b - a);

export default class KittenRain {
    constructor(experience, room, cat) {
        this.experience = experience;
        this.room = room;
        this.cat = cat;
        this.kittens = [];
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    // A random point on open floor, away from the ones already taken.
    spot(taken) {
        for (let tries = 0; tries < 30; tries++) {
            // Larger areas get more of the kittens.
            const weights = FREE.map((r) => (r.s[1] - r.s[0]) * (r.t[1] - r.t[0]));
            let pick = Math.random() * weights.reduce((a, b) => a + b, 0);
            const r = FREE.find((_, i) => (pick -= weights[i]) <= 0) || FREE[0];
            const [x, z] = onFloor(rand(r.s[0], r.s[1]), rand(r.t[0], r.t[1]));
            if (taken.every((p) => Math.hypot(p.x - x, p.z - z) > 0.4)) return new THREE.Vector3(x, FLOOR_Y, z);
        }
        return null;
    }

    start() {
        const cat = this.cat;
        if (this.active || !cat || !cat.model || !cat.clips) return false;
        this.active = true;
        const taken = [cat.root.position.clone()];
        const sound = this.experience.sound;
        for (let i = 0; i < COUNT; i++) {
            const at = this.spot(taken);
            if (!at) continue;
            taken.push(at);
            const model = cloneSkinned(cat.model);
            const root = new THREE.Group();
            root.add(model);
            root.position.set(at.x, FLOOR_Y + 3.4, at.z);
            // Face the front of the room, give or take.
            root.rotation.y = -0.6 + rand(-0.9, 0.9);
            const size = rand(0.45, 0.6);
            root.scale.setScalar(size);
            this.room.actualRoom.add(root);
            const mixer = new THREE.AnimationMixer(model);
            const clip = THREE.AnimationClip.findByName(cat.clips, Math.random() < 0.5 ? "sit" : "idle");
            const action = mixer.clipAction(clip);
            action.play();
            action.time = Math.random() * clip.duration;
            const kitten = { root, mixer, size };
            this.kittens.push(kitten);

            const delay = i * 0.14 + rand(0, 0.1);
            if (this.reduceMotion) {
                root.position.y = FLOOR_Y;
            } else {
                // Fall, land with a little hop.
                GSAP.timeline({ delay })
                    .to(root.position, { y: FLOOR_Y, duration: 0.55, ease: "power2.in" })
                    .call(() => { if (sound && i % 2 === 0) sound.play("meow", { pitch: rand(1.15, 1.45) }); })
                    .to(root.position, { y: FLOOR_Y + 0.12 * size, duration: 0.12, ease: "power2.out" })
                    .to(root.position, { y: FLOOR_Y, duration: 0.12, ease: "power2.in" });
            }
            GSAP.to(root.scale, {
                x: 0.001, y: 0.001, z: 0.001,
                delay: STAY + delay, duration: 0.3, ease: "power2.in",
                onComplete: () => this.remove(kitten),
            });
        }
        return true;
    }

    remove(kitten) {
        this.room.actualRoom.remove(kitten.root);
        kitten.mixer.stopAllAction();
        this.kittens = this.kittens.filter((k) => k !== kitten);
        if (!this.kittens.length) this.active = false;
    }

    update(dt) {
        if (!this.kittens.length || this.reduceMotion) return;
        this.kittens.forEach((k) => k.mixer.update(dt));
    }
}
