import * as THREE from "three";
import GSAP from "gsap";
import { onFloor } from "./FloorPlan.js";

// The wardrobe's doors are part of its single mesh, so they cannot swing. To open it,
// two door panels the size of the real doors appear over them and swing out, uncovering
// a dark interior with clothes on a rail; closing swings them back and hides it all
// again, leaving the model's own doors.
//
// Measured from the model (floor coordinates, see FloorPlan.js): front face at
// t = 0.875; doors s 0.045-0.159 and 0.16-0.275, y 0.54-2.44.
const FRONT_T = 0.875;
const S0 = 0.045;
const S1 = 0.275;
const Y0 = 0.54;
const Y1 = 2.44;
const UNITS_PER_S = 4.45; // length of the floor's s edge in room units
const OPEN = THREE.MathUtils.degToRad(105);

export default class WardrobeDoors {
    constructor(room, wardrobe) {
        // Frame on the front face: x runs toward -s, y up, z out of the wardrobe (-t).
        const [ox, oz] = onFloor((S0 + S1) / 2, FRONT_T);
        const [sx, sz] = onFloor((S0 + S1) / 2 + 1, FRONT_T);
        const [tx, tz] = onFloor((S0 + S1) / 2, FRONT_T + 1);
        const xAxis = new THREE.Vector3(-(sx - ox), 0, -(sz - oz)).normalize();
        const zAxis = new THREE.Vector3(-(tx - ox), 0, -(tz - oz)).normalize();
        const yAxis = new THREE.Vector3(0, 1, 0);
        this.group = new THREE.Group();
        this.group.position.set(ox, Y0, oz);
        this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
        this.group.visible = false;
        room.add(this.group);

        const width = (S1 - S0) * UNITS_PER_S; // both doors
        const height = Y1 - Y0;
        const doorW = width / 2;

        // Wood from the wardrobe itself, so the panels match the doors they cover.
        let wood = null;
        wardrobe.traverse((n) => { if (!wood && n.isMesh && n.material.name === "table color") wood = n.material; });
        const doorMat = wood ? wood.clone() : new THREE.MeshStandardMaterial({ color: "#c9a27a" });
        const lineMat = new THREE.MeshStandardMaterial({ color: "#1d1a18", roughness: 0.6 });

        // Interior: dark back, a rail, and a few shirts and the pyjamas on hangers.
        this.inside = new THREE.Group();
        this.group.add(this.inside);
        const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ color: "#2b211b", roughness: 0.9 }));
        back.position.set(0, height / 2, 0.006);
        this.inside.add(back);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, 0.025, 0.025), lineMat);
        rail.position.set(0, height * 0.86, 0.05);
        this.inside.add(rail);
        ["#f1ede4", "#7d9bd2", "#6fb99a", "#2c303d", "#e5a1aa", "#f1ede4"].forEach((c, i, all) => {
            const shirt = new THREE.Mesh(new THREE.BoxGeometry(width / (all.length + 1), height * 0.42, 0.06), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
            shirt.position.set(-width / 2 + (width / all.length) * (i + 0.5), height * 0.86 - height * 0.21 - 0.03, 0.06);
            shirt.rotation.y = (i % 2 ? 1 : -1) * 0.15;
            this.inside.add(shirt);
        });

        // Doors hinge on their outer edges and swing out.
        const door = (side) => {
            const pivot = new THREE.Group();
            pivot.position.set(side * width / 2, 0, 0);
            const panel = new THREE.Mesh(new THREE.BoxGeometry(doorW, height, 0.04), doorMat);
            panel.position.set(-side * doorW / 2, height / 2, 0.02);
            panel.castShadow = true;
            pivot.add(panel);
            const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.03), lineMat);
            handle.position.set(-side * (doorW - 0.07), height * 0.45, 0.05);
            pivot.add(handle);
            this.group.add(pivot);
            return { pivot, side };
        };
        this.doors = [door(1), door(-1)];
    }

    // Swing open (or shut). Returns the tween's duration.
    open(on, materialsToCollect) {
        if (materialsToCollect) materialsToCollect(this.group);
        GSAP.killTweensOf(this.doors.map((d) => d.pivot.rotation));
        if (on) this.group.visible = true;
        this.doors.forEach(({ pivot, side }) => {
            GSAP.to(pivot.rotation, {
                y: on ? side * OPEN : 0,
                duration: 0.7,
                ease: on ? "power2.out" : "power2.inOut",
                onComplete: () => { if (!on) this.group.visible = false; },
            });
        });
        return 0.7;
    }
}
