import * as THREE from "three";

// On the bed he is not just staring at the ceiling: each time he lies down he picks up
// his phone or a book and holds it up over his face, both hands on it. The phone's
// screen glows and he thumbs through it now and then; the book turns a page every
// so often. When he dozes off (or gets up) the arms go back to the lying clip and the
// thing he held is put away.
//
// The guy's clips have no "holding something" pose, so the arms are bent by a small
// IK pass after the mixer: each wrist is pulled to its side of the phone / book, which
// hangs above his face, and the result is blended over the clip by `hold`.

const SIZES = {
    phone: { w: 0.17, h: 0.32, d: 0.025 }, // model units (the figure is stylised, so a big phone)
    book: { w: 0.5, h: 0.36, d: 0.06 },
};
// Where the object hangs, from the head: up (away from the face) and toward the feet.
const HANG = { phone: { up: 0.58, feet: 0.34 }, book: { up: 0.62, feet: 0.4 } };
const IK_ROUNDS = 6;

const v = () => new THREE.Vector3();

export default class BedProps {
    constructor(guy, model) {
        this.guy = guy;
        this.model = model;
        this.hold = 0; // 0 = the lying clip, 1 = arms up holding it
        this.kind = null;
        this.time = 0;
        this.bones = {};
        // (The loader drops the dots from names: "upperarm.L" arrives as "upperarmL".)
        model.traverse((n) => { if (n.isBone) this.bones[n.name.replace(/\./g, "")] = n; });
        this.arms = ["L", "R"].map((s) => ({
            side: s,
            upper: this.bones[`upperarm${s}`],
            fore: this.bones[`forearm${s}`],
            hand: this.bones[`hand${s}`],
            clip: { upper: new THREE.Quaternion(), fore: new THREE.Quaternion(), hand: new THREE.Quaternion() },
        }));
        this.ok = this.arms.every((a) => a.upper && a.fore && a.hand) && !!this.bones.head && !!this.bones.hips;
        this.tmp = { a: v(), b: v(), c: v(), d: v(), e: v(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), m: new THREE.Matrix4() };
        this.build();
    }

    build() {
        const std = (hex, rough = 0.6) => new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).convertSRGBToLinear(), roughness: rough, metalness: 0 });
        // Phone: a dark slab with a lit screen on the side facing him (+z).
        const p = SIZES.phone;
        this.phone = new THREE.Group();
        const slab = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), std("#23263a", 0.4));
        this.screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#9fd8ff").convertSRGBToLinear(), toneMapped: false });
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(p.w * 0.86, p.h * 0.9), this.screenMat);
        screen.position.z = p.d / 2 + 0.002;
        this.phone.add(slab, screen);
        // Book: two covers open in a shallow V, a block of pages on each, and one page
        // that turns from right to left.
        const b = SIZES.book;
        this.book = new THREE.Group();
        const coverMat = std("#c4553f", 0.7);
        const pageMat = std("#f3ecd8", 0.9);
        const half = b.w / 2;
        const tilt = 0.22; // each half folds toward him a little
        [-1, 1].forEach((s) => {
            const halfGroup = new THREE.Group();
            halfGroup.rotation.y = s * tilt;
            const cover = new THREE.Mesh(new THREE.BoxGeometry(half, b.h, 0.012), coverMat);
            cover.position.set((s * half) / 2, 0, -0.006);
            const pages = new THREE.Mesh(new THREE.BoxGeometry(half * 0.94, b.h * 0.94, b.d * 0.5), pageMat);
            pages.position.set((s * half * 0.94) / 2, 0, b.d * 0.25);
            halfGroup.add(cover, pages);
            this.book.add(halfGroup);
        });
        this.leaf = new THREE.Group(); // hinged on the spine
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(half * 0.92, b.h * 0.92), new THREE.MeshStandardMaterial({ color: pageMat.color, roughness: 0.9, side: THREE.DoubleSide }));
        leaf.position.x = (half * 0.92) / 2;
        this.leaf.position.z = b.d * 0.52;
        this.leaf.add(leaf);
        this.leaf.visible = false;
        this.book.add(this.leaf);
        [this.phone, this.book].forEach((g) => {
            g.visible = false;
            g.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.frustumCulled = false; } });
            this.model.add(g);
        });
    }

    // He is lying awake on the bed, resting (not getting on or off it).
    wanted() {
        const g = this.guy;
        const s = g.plan && g.plan[0];
        return g.pose === "lie" && !g.sleeping && !g.waving && !!s && s.hold !== undefined && !s.go && !s.wasLie && (g.weights.lie || 0) > 0.98;
    }

    // Before the mixer: put the arms back as the clip had them. The mixer only writes a
    // bone when its clip value changes, so a held (still) pose would otherwise keep the
    // bend from the last frame, and letting go would never show.
    before() {
        if (!this.ok || !this.bent) return;
        this.arms.forEach((arm) => {
            arm.upper.quaternion.copy(arm.clip.upper);
            arm.fore.quaternion.copy(arm.clip.fore);
        });
        this.bent = false;
    }

    update(dt) {
        if (!this.ok) return;
        const want = this.wanted();
        if (want && !this.kind) {
            // A new lie-down: phone or book (at night the phone more often).
            this.kind = Math.random() < (this.guy.night() ? 0.6 : 0.45) ? "phone" : "book";
            this.time = 0;
            this.nextFlip = 4 + Math.random() * 4;
        }
        const rate = dt / (want ? 0.9 : 0.6);
        this.hold = THREE.MathUtils.clamp(this.hold + (want ? rate : -rate), 0, 1);
        if (this.hold === 0) {
            if (this.kind) {
                this.phone.visible = this.book.visible = false;
                this.kind = null;
            }
            return;
        }
        this.time += dt;
        const k = THREE.MathUtils.smootherstep(this.hold, 0, 1);
        this.pose(k);
    }

    pose(k) {
        const { a, b, c, d, e, q, m } = this.tmp;
        const kind = this.kind;
        const obj = kind === "phone" ? this.phone : this.book;
        const other = kind === "phone" ? this.book : this.phone;
        other.visible = false;
        this.model.updateMatrixWorld(true);
        // Body axes in world space, from the bones themselves: toward his feet (head to
        // hips), across him (shoulder to shoulder) and up out of his face (lying on his
        // back, that is the side facing the sky).
        const head = this.bones.head.getWorldPosition(d);
        const feet = b.copy(this.bones.hips.getWorldPosition(new THREE.Vector3())).sub(head).normalize();
        const acrossBody = this.arms[0].upper.getWorldPosition(new THREE.Vector3()).sub(this.arms[1].upper.getWorldPosition(new THREE.Vector3())).normalize();
        const up = a.crossVectors(acrossBody, feet).normalize();
        const roomUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.guy.root.parent.getWorldQuaternion(q));
        if (up.dot(roomUp) < 0) up.negate();
        const scale = this.model.getWorldScale(c).x;
        const hang = HANG[kind];
        // Small life: the phone bobs as he scrolls, the book sways as he reads.
        const t = this.time;
        const bob = kind === "phone" ? Math.sin(t * 1.7) * 0.012 + Math.sin(t * 5.3) * 0.004 : Math.sin(t * 0.9) * 0.015;
        const center = e.copy(head).addScaledVector(up, (hang.up + bob) * scale).addScaledVector(feet, hang.feet * scale);
        // Hang it: screen / pages facing his face, its top toward his head.
        const look = new THREE.Vector3().copy(head).addScaledVector(feet, -0.1 * scale);
        // (Matrix4.lookAt(eye, target) turns +z from the target toward the eye.)
        m.lookAt(look, center, b.clone().negate());
        const worldQ = new THREE.Quaternion().setFromRotationMatrix(m);
        const parentQ = this.model.getWorldQuaternion(new THREE.Quaternion()).invert();
        obj.quaternion.copy(parentQ.multiply(worldQ));
        obj.position.copy(this.model.worldToLocal(center.clone()));
        obj.scale.setScalar(Math.max(0.001, k));
        obj.visible = true;
        // Hands on its sides (the phone a little lower, held with both thumbs).
        const across = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQ);
        const along = new THREE.Vector3(0, 1, 0).applyQuaternion(worldQ);
        const size = SIZES[kind];
        const grip = kind === "phone" ? { x: size.w * 0.62, y: -size.h * 0.18 } : { x: size.w * 0.5, y: -size.h * 0.05 };
        this.arms.forEach((arm) => {
            // The clip's pose, to blend back to.
            arm.clip.upper.copy(arm.upper.quaternion);
            arm.clip.fore.copy(arm.fore.quaternion);
            const s = arm.side === "L" ? 1 : -1;
            // Which side of the object this hand is on: the one nearer the hand's shoulder.
            const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
            const sideSign = Math.sign(new THREE.Vector3().subVectors(shoulder, center).dot(across)) || s;
            const target = center.clone()
                .addScaledVector(across, sideSign * grip.x * scale)
                .addScaledVector(along, grip.y * scale)
                .addScaledVector(up, -0.04 * scale);
            this.reach(arm, target);
            // (slerpQuaternions copies its first argument in first, so not in place.)
            const ikUpper = arm.upper.quaternion.clone();
            const ikFore = arm.fore.quaternion.clone();
            arm.upper.quaternion.slerpQuaternions(arm.clip.upper, ikUpper, k);
            arm.fore.quaternion.slerpQuaternions(arm.clip.fore, ikFore, k);
            arm.upper.updateMatrixWorld(true);
        });
        this.bent = true;
        // The phone's screen shifts colour now and then (another app, another video);
        // the book turns a page.
        if (kind === "phone") {
            const hue = 0.55 + 0.08 * Math.sin(t * 0.37) + (Math.floor(t / 6) % 3) * 0.05;
            this.screenMat.color.setHSL(hue, 0.55, 0.72).convertSRGBToLinear();
        } else {
            this.flip(t);
        }
    }

    flip(t) {
        if (t < this.nextFlip) {
            this.leaf.visible = false;
            return;
        }
        const p = (t - this.nextFlip) / 0.7;
        if (p >= 1) {
            this.leaf.visible = false;
            this.nextFlip = t + 5 + Math.random() * 5;
            return;
        }
        this.leaf.visible = true;
        // From lying on the right half (0) over to the left (PI), lifting in between.
        this.leaf.rotation.y = -0.22 - (Math.PI - 0.44) * THREE.MathUtils.smootherstep(p, 0, 1);
    }

    // Cyclic coordinate descent on two bones: turn the forearm, then the upper arm, so
    // the wrist moves to the target; a few rounds are plenty for a two-bone chain.
    reach(arm, target) {
        const bonePos = new THREE.Vector3();
        const wrist = new THREE.Vector3();
        const toWrist = new THREE.Vector3();
        const toTarget = new THREE.Vector3();
        const rot = new THREE.Quaternion();
        const boneWorld = new THREE.Quaternion();
        const parentWorld = new THREE.Quaternion();
        for (let i = 0; i < IK_ROUNDS; i++) {
            [arm.fore, arm.upper].forEach((bone) => {
                bone.getWorldPosition(bonePos);
                arm.hand.getWorldPosition(wrist);
                toWrist.subVectors(wrist, bonePos).normalize();
                toTarget.subVectors(target, bonePos).normalize();
                rot.setFromUnitVectors(toWrist, toTarget);
                bone.getWorldQuaternion(boneWorld);
                bone.parent.getWorldQuaternion(parentWorld);
                // new world = rot * old world; local = parent^-1 * new world
                bone.quaternion.copy(parentWorld.invert().multiply(rot.multiply(boneWorld)));
                bone.updateMatrixWorld(true);
            });
        }
    }
}
