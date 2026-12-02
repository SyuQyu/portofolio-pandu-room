import * as THREE from "three";
import { FLOOR_Y, onFloor, toFloor, inFree, nearestFree } from "./FloorPlan.js";

// A laser-pointer dot for the cat to chase.
//
// With a mouse, pointing at the room's open floor puts a red dot there (the system
// cursor hides while it shows); on a touch screen a tap on the floor puts it down for a
// couple of seconds. It only ever lands on floor the cat can reach (FloorPlan.FREE), so
// the chase never runs into the furniture. The cat (Cat.js) reads `active`, `pos` and
// how long the dot has been still.
const DOT_Y = FLOOR_Y + 0.035; // just over the rugs
const TAP_HOLD = 2.6; // s a tapped dot stays

export default class Laser {
    constructor(experience, room) {
        this.room = room;
        this.active = false;
        this.pos = new THREE.Vector3();
        this.still = 0; // s since the dot last moved
        this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR_Y);
        this.hit = new THREE.Vector3();

        const red = new THREE.Color("#ff2b3a");
        this.group = new THREE.Group();
        this.group.name = "laser";
        const core = new THREE.Mesh(
            new THREE.CircleGeometry(0.045, 20),
            new THREE.MeshBasicMaterial({ color: "#fff1f1", toneMapped: false }),
        );
        const glow = new THREE.Mesh(
            new THREE.CircleGeometry(0.1, 24),
            new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
        );
        this.halo = new THREE.Mesh(
            new THREE.CircleGeometry(0.26, 28),
            new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }),
        );
        [this.halo, glow, core].forEach((m, i) => {
            m.rotation.x = -Math.PI / 2;
            m.position.y = i * 0.002;
            m.renderOrder = 2;
            this.group.add(m);
        });
        // Its shaders compile in the background before it joins the room.
        experience.renderer.precompile(this.group).then(() => {
            this.group.visible = false;
            room.actualRoom.add(this.group);
            this.ready = true;
        });
    }

    // Point at the floor along `ray` (in room space). Returns whether the dot shows.
    aim(ray) {
        if (!this.ready || !ray || !ray.intersectPlane(this.plane, this.hit)) return this.hide();
        let [s, t] = toFloor(this.hit.x, this.hit.z);
        if (!inFree(s, t)) {
            // Just off the open floor (the edge of a rug, a table leg): slide it on.
            const n = nearestFree(s, t);
            if (n.d > 0.035) return this.hide();
            s = n.s;
            t = n.t;
        }
        const [x, z] = onFloor(s, t);
        if (!this.active || Math.hypot(x - this.pos.x, z - this.pos.z) > 0.004) this.still = 0;
        this.pos.set(x, DOT_Y, z);
        this.group.position.copy(this.pos);
        this.group.visible = true;
        this.active = true;
        this.until = null;
        return true;
    }

    // Touch: a tap leaves the dot there for a moment.
    tap(ray) {
        const shown = this.aim(ray);
        if (shown) this.until = performance.now() + TAP_HOLD * 1000;
        return shown;
    }

    hide() {
        this.active = false;
        this.group.visible = false;
        return false;
    }

    update(dt, now) {
        if (!this.active) return;
        if (this.until && now > this.until) {
            this.hide();
            return;
        }
        this.still += dt;
        // A slow shimmer, like a real laser's speckle.
        const k = 1 + 0.12 * Math.sin(now * 0.011) + 0.06 * Math.sin(now * 0.029);
        this.halo.scale.setScalar(k);
    }
}
