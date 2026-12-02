import * as THREE from "three";

// Turns a figure's head toward a point (the cursor, a laser dot), on top of whatever
// its clips are doing.
//
// The clips own the head bone's rotation; the look is an extra turn applied after the
// mixer has posed it. Because a clip may not key the head at all, the bone is put back
// to its un-turned rotation before every mixer update (before()), so the turn never
// accumulates. The turn is worked out in room space: a yaw about the room's up axis
// and a pitch about the figure's own left-right axis, both eased and clamped to what a
// neck can do, then carried into the bone's parent space.
const UP = new THREE.Vector3(0, 1, 0);

export default class HeadLook {
    // forward(heading, out): the figure's facing in room space for its heading.
    constructor(root, room, { bone = "head", yawMax = 1.1, pitchMax = 0.5, rate = 6, forward }) {
        this.root = root;
        this.room = room;
        this.yawMax = yawMax;
        this.pitchMax = pitchMax;
        this.rate = rate;
        this.forward = forward;
        root.traverse((n) => { if (!this.head && n.isBone && n.name === bone) this.head = n; });
        this.base = new THREE.Quaternion();
        this.saved = false;
        this.yaw = 0;
        this.pitch = 0;
        this.weight = 0;
        // Extra nod (rad, + is chin down), e.g. dozing off.
        this.droop = 0;
        this.droopNow = 0;
        // A nod set fresh every update (rad, + is chin down), e.g. on the music's beat.
        this.bob = 0;
        this.tmp = {
            head: new THREE.Vector3(), target: new THREE.Vector3(), dir: new THREE.Vector3(), f: new THREE.Vector3(), axis: new THREE.Vector3(),
            qy: new THREE.Quaternion(), qp: new THREE.Quaternion(), q: new THREE.Quaternion(),
            room: new THREE.Quaternion(), roomInv: new THREE.Quaternion(), parent: new THREE.Quaternion(), parentInv: new THREE.Quaternion(),
            m: new THREE.Matrix4(),
        };
    }

    // Before the mixer runs: give the clips the bone as they left it.
    before() {
        if (this.head && this.saved) this.head.quaternion.copy(this.base);
    }

    // After the mixer: remember the clip's rotation, then turn toward what `aim` picks.
    // aim(head, out): given the head's position in room space, write the point to look
    // at (room space) into `out` and return it, or return null to ease back to the clip.
    // heading: the figure's yaw.
    after(aim, heading, dt) {
        if (!this.head) return;
        const t = this.tmp;
        this.base.copy(this.head.quaternion);
        this.saved = true;

        let wantYaw = 0;
        let wantPitch = 0;
        let wantWeight = 0;
        // Head position in room space.
        this.head.getWorldPosition(t.head);
        this.room.worldToLocal(t.head);
        const target = aim ? aim(t.head, t.target) : null;
        if (target) {
            t.dir.subVectors(target, t.head);
            this.forward(heading, t.f);
            const flat = Math.hypot(t.dir.x, t.dir.z);
            if (flat > 1e-4) {
                const rel = Math.atan2(t.dir.x, t.dir.z) - Math.atan2(t.f.x, t.f.z);
                const yaw = Math.atan2(Math.sin(rel), Math.cos(rel));
                // Far behind the shoulder: let go rather than snap round.
                if (Math.abs(yaw) < this.yawMax + 0.6) {
                    wantYaw = THREE.MathUtils.clamp(yaw, -this.yawMax, this.yawMax);
                    wantPitch = THREE.MathUtils.clamp(Math.atan2(t.dir.y, flat), -this.pitchMax, this.pitchMax);
                    wantWeight = 1;
                }
            }
        }
        const k = Math.min(1, this.rate * dt);
        this.weight += (wantWeight - this.weight) * k;
        // While fading out, hold the last aim instead of swinging through the middle.
        if (wantWeight) {
            this.yaw += (wantYaw - this.yaw) * k;
            this.pitch += (wantPitch - this.pitch) * k;
        }
        this.droopNow += (this.droop - this.droopNow) * Math.min(1, 2 * dt);
        const yaw = this.yaw * this.weight;
        const pitch = this.pitch * this.weight - this.droopNow - this.bob;
        if (Math.abs(yaw) < 1e-4 && Math.abs(pitch) < 1e-4) return;

        // Room-space turn: pitch about the figure's left-right axis, then yaw about up.
        this.forward(heading, t.f);
        t.axis.crossVectors(t.f, UP).normalize();
        t.qp.setFromAxisAngle(t.axis, pitch);
        t.qy.setFromAxisAngle(UP, yaw);
        t.q.multiplyQuaternions(t.qy, t.qp);
        // Into world space, then into the bone's parent space.
        this.room.getWorldQuaternion(t.room);
        t.roomInv.copy(t.room).invert();
        t.q.premultiply(t.room).multiply(t.roomInv);
        this.head.parent.getWorldQuaternion(t.parent);
        t.parentInv.copy(t.parent).invert();
        t.q.premultiply(t.parentInv).multiply(t.parent);
        this.head.quaternion.premultiply(t.q);
    }
}
