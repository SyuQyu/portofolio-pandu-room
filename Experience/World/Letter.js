import * as THREE from "three";
import GSAP from "gsap";

// The mailbox on the Contact platform sends a letter: an envelope pops out, flies up
// toward the visitor turning over once, and is gone; then the visitor's mail app opens
// on the address in the Contact panel (the page's own mailto link, nothing hard-coded).
//
// Built from three boxes in materials the room already uses (standard, no textures),
// compiled up front so the first letter does not stall.
export default class Letter {
    constructor(experience, room) {
        this.experience = experience;
        this.room = room;
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const paper = new THREE.MeshStandardMaterial({ color: "#f6efe0", roughness: 0.8 });
        const ink = new THREE.MeshStandardMaterial({ color: "#c9a77e", roughness: 0.8 });
        const stamp = new THREE.MeshStandardMaterial({ color: "#e5a1aa", roughness: 0.7 });
        this.group = new THREE.Group();
        this.group.name = "letter";
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.012), paper);
        this.group.add(body);
        // The flap's two edges, a shallow V.
        [-1, 1].forEach((side) => {
            const edge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.004), ink);
            edge.position.set(side * 0.082, 0.05, 0.008);
            edge.rotation.z = side * -0.55;
            this.group.add(edge);
        });
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.004), stamp);
        st.position.set(0.12, 0.06, 0.008);
        this.group.add(st);
        this.group.traverse((n) => { if (n.isMesh) n.castShadow = true; });
        experience.renderer.precompile(this.group).then(() => {
            this.group.visible = false;
            room.actualRoom.add(this.group);
            this.ready = true;
        });
        this.tmp = new THREE.Vector3();
    }

    // Where the mailbox's slot is, in room space.
    slot(out) {
        const box = this.room.roomChildren.mailbox;
        box.getWorldPosition(out);
        this.room.actualRoom.worldToLocal(out);
        out.y += 0.45;
        return out;
    }

    // Peek out of the slot and back in: "there is mail to send".
    peek() {
        if (!this.ready || this.flying || this.reduceMotion) return;
        const g = this.group;
        this.slot(g.position);
        g.rotation.set(0, Math.random() * 0.4 - 0.2, 0);
        g.scale.setScalar(0.001);
        g.visible = true;
        GSAP.timeline({ onComplete: () => { if (!this.flying) g.visible = false; } })
            .to(g.scale, { x: 0.8, y: 0.8, z: 0.8, duration: 0.25, ease: "power2.out" })
            .to(g.position, { y: "+=0.12", duration: 0.25, ease: "power2.out" }, 0)
            .to(g.position, { y: "-=0.12", duration: 0.3, ease: "power2.in" }, 0.9)
            .to(g.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.2, ease: "power2.in" }, 1.0);
    }

    // Send it, then open the mail app.
    send() {
        if (!this.ready || this.flying) return;
        const link = document.querySelector('.cta[href^="mailto:"], a[href^="mailto:"]');
        const open = () => { if (link) window.location.href = link.href; };
        if (this.reduceMotion) {
            open();
            return;
        }
        this.flying = true;
        const g = this.group;
        GSAP.killTweensOf([g.position, g.scale, g.rotation]);
        const from = this.slot(new THREE.Vector3());
        // Up, and out toward the camera.
        const cam = this.experience.camera.orthographicCamera;
        const toward = new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion);
        toward.transformDirection(this.room.actualRoom.matrixWorld.clone().invert());
        const to = from.clone().addScaledVector(toward, 1.6);
        to.y += 1.7;
        g.position.copy(from);
        g.scale.setScalar(0.001);
        g.rotation.set(0, 0, 0);
        g.visible = true;
        const p = { k: 0 };
        GSAP.timeline({
            onComplete: () => {
                g.visible = false;
                this.flying = false;
                open();
            },
        })
            .to(g.scale, { x: 1, y: 1, z: 1, duration: 0.2, ease: "power2.out" })
            .to(p, {
                k: 1, duration: 1.0, ease: "power2.inOut",
                onUpdate: () => {
                    g.position.lerpVectors(from, to, p.k);
                    g.position.y += Math.sin(Math.PI * p.k) * 0.35;
                },
            }, 0.1)
            .to(g.rotation, { y: Math.PI * 2, x: -0.5, duration: 1.0, ease: "power1.inOut" }, 0.1)
            .to(g.scale, { x: 1.6, y: 1.6, z: 1.6, duration: 0.7, ease: "power1.in" }, 0.35)
            .to(g.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.18, ease: "power2.in" }, 1.05);
    }

    // For the speech bubble and the hit test: the mailbox's position (world space).
    headPosition(target) {
        const box = this.room.roomChildren.mailbox;
        box.getWorldPosition(target);
        target.y += 0.5 * this.room.actualRoom.scale.x;
        return target;
    }
}
