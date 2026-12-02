import * as THREE from "three";
import { frameSlot } from "../Utils/RenderScheduler.js";
import { onFloor, YAW_T } from "./FloorPlan.js";

// A small retro radio on the low table: the lofi radio's place in the room.
//
// Click it (Interact.js) to start or stop the music (Utils/Lofi.js). While it plays the
// tuning window glows warm and the speaker cone thumps with the music's level, read
// from the music's analyser on the scheduler's 30 Hz slots (so it adds no renders of
// its own beyond those slots, and none at all while it is off or off screen).
//
// Built from boxes and cylinders in plain standard materials (no textures), compiled
// before it joins the room.
const TABLE_TOP = 0.53; // the low table's top (measured), room space
const W = 0.5;
const H = 0.3;
const D = 0.17;

export default class Radio {
    constructor(experience, room) {
        this.experience = experience;
        this.room = room;
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.level = 0;
        this.glow = 0;

        const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
        const body = mat("#d98893");
        const panel = mat("#f3ead8", { roughness: 0.75 });
        const dark = mat("#3a3d46", { roughness: 0.9 });
        const metal = mat("#c9c4ba", { roughness: 0.35, metalness: 0.6 });
        this.dialMaterial = mat("#f1dfb6", { emissive: new THREE.Color("#ffb35c"), emissiveIntensity: 0 });

        const g = new THREE.Group();
        g.name = "radio";
        const add = (geometry, material, x, y, z) => {
            const m = new THREE.Mesh(geometry, material);
            m.position.set(x, y, z);
            m.castShadow = true;
            m.receiveShadow = true;
            g.add(m);
            return m;
        };
        // Case and front panel.
        this.body = add(new THREE.BoxGeometry(W, H, D), body, 0, H / 2 + 0.012, 0);
        add(new THREE.BoxGeometry(W - 0.04, H - 0.06, 0.01), panel, 0, H / 2 + 0.012, D / 2 + 0.004);
        // Speaker: a dark grille ring and a cone that thumps.
        const face = (geometry) => geometry.rotateX(Math.PI / 2);
        add(face(new THREE.CylinderGeometry(0.088, 0.088, 0.012, 32)), dark, -0.1, H / 2 + 0.012, D / 2 + 0.01);
        this.cone = add(face(new THREE.CylinderGeometry(0.062, 0.05, 0.016, 28)), metal, -0.1, H / 2 + 0.012, D / 2 + 0.012);
        add(face(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16)), dark, -0.1, H / 2 + 0.012, D / 2 + 0.022);
        // Tuning window with its needle, and two knobs.
        add(new THREE.BoxGeometry(0.17, 0.055, 0.012), this.dialMaterial, 0.11, H / 2 + 0.07, D / 2 + 0.01);
        this.needle = add(new THREE.BoxGeometry(0.006, 0.045, 0.006), mat("#e0525f"), 0.08, H / 2 + 0.07, D / 2 + 0.018);
        [0.07, 0.15].forEach((x) => add(face(new THREE.CylinderGeometry(0.024, 0.026, 0.03, 20)), dark, x, H / 2 - 0.04, D / 2 + 0.02));
        // Carry handle and aerial.
        [-0.17, 0.17].forEach((x) => add(new THREE.BoxGeometry(0.02, 0.06, 0.03), dark, x, H + 0.04, 0));
        add(new THREE.BoxGeometry(0.38, 0.022, 0.032), dark, 0, H + 0.07, 0);
        const aerial = add(new THREE.CylinderGeometry(0.005, 0.007, 0.42, 8), metal, 0, 0, 0);
        aerial.position.set(0.2 + Math.sin(0.5) * 0.21, H + 0.012 + Math.cos(0.5) * 0.21, -0.04);
        aerial.rotation.z = -0.5;
        // Feet.
        [-0.19, 0.19].forEach((x) => add(new THREE.BoxGeometry(0.05, 0.012, 0.12), dark, x, 0.006, 0));

        // On the low table, square to the room, facing the open front.
        const [x, z] = onFloor(0.29, 0.39);
        g.position.set(x, TABLE_TOP, z);
        g.rotation.y = YAW_T + Math.PI;
        g.scale.setScalar(1.15);
        this.group = g;

        experience.renderer.precompile(g).then(() => {
            room.actualRoom.add(g);
            this.ready = true;
            experience.requestRender();
        });
    }

    // For the music notes over it (Interact.js): just above the handle, world space.
    headPosition(target) {
        target.set(0, H + 0.12, 0);
        return this.group.localToWorld(target);
    }

    update(music) {
        if (!this.ready) return;
        const playing = !!(music && music.playing);
        // Nothing moves while it is off and settled.
        if (!playing && this.glow < 0.001 && this.level < 0.001) return;
        const slot = frameSlot(this.experience.frameTime);
        if (slot === this.slot) return;
        this.slot = slot;
        // Thump on the hits: how far the level jumps above its running average.
        const now = playing ? music.level() : 0;
        this.avg = (this.avg || 0) + (now - (this.avg || 0)) * 0.06;
        const target = THREE.MathUtils.clamp((now - this.avg * 0.85) * 3, 0, 0.3);
        this.level += (target - this.level) * 0.7;
        this.glow += ((playing ? 1 : 0) - this.glow) * 0.15;
        if (this.glow < 0.001) this.glow = 0;
        if (this.level < 0.001) this.level = 0;
        this.dialMaterial.emissiveIntensity = this.glow * (1.1 + this.level * 1.5);
        if (!this.reduceMotion) {
            const k = 1 + this.level;
            // The cone's axis points out of the front (z).
            this.cone.scale.set(k, k, 1 + (k - 1) * 3);
            // The needle drifts across the dial as stations change.
            this.needle.position.x += ((music && music.dial !== undefined ? 0.04 + music.dial * 0.13 : 0.08) - this.needle.position.x) * 0.2;
        }
    }
}
