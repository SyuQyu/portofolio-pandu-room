import Experience from "../Experience.js"
import * as THREE from "three"
import GSAP from 'gsap';

/*
 * The ground the diorama sits on: a modelling grid, the way the room looks in
 * the Blender viewport it was built in. Pastel X (pink) and Z (green) axes run
 * through the room's origin, the grid and a pool of light fade out with
 * distance, and a soft contact shade hugs the room's footprint so it sits on
 * the ground instead of floating in a flat colour.
 *
 * Everything is computed in room space (centre + scale uniforms updated each
 * frame), so the grid scales with the room as the scroll timelines zoom it.
 * One draw call, no textures.
 */
const PALETTE = {
    light: {
        inner: "#c5cfe9",
        outer: "#7c90c2",
        grid: "#5d6f9f",
        axisX: "#e5a1aa",
        axisZ: "#7ad0ac",
        gridStrength: 0.4,
        axisStrength: 0.8,
        contact: 0.16,
    },
    dark: {
        inner: "#2c3770",
        outer: "#11152d",
        grid: "#93a6ee",
        axisX: "#b87c9c",
        axisZ: "#5fa894",
        gridStrength: 0.16,
        axisStrength: 0.35,
        contact: 0.35,
    },
};

export default class Floor {
    constructor() {
        this.experience = new Experience();
        this.scene = this.experience.scene;
        this.theme = this.experience.theme;

        this.setFloor();
        this.setCircles();
    }

    setFloor() {
        const p = PALETTE[this.theme && this.theme.theme === "dark" ? "dark" : "light"];
        this.uniforms = {
            uCenter: { value: new THREE.Vector2() },
            uScale: { value: 1 },
            uRot: { value: 0 },
            uInner: { value: new THREE.Color(p.inner) },
            uOuter: { value: new THREE.Color(p.outer) },
            uGrid: { value: new THREE.Color(p.grid) },
            uAxisX: { value: new THREE.Color(p.axisX) },
            uAxisZ: { value: new THREE.Color(p.axisZ) },
            uGridStrength: { value: p.gridStrength },
            uAxisStrength: { value: p.axisStrength },
            uContact: { value: p.contact },
        };

        this.geometry = new THREE.PlaneGeometry(100, 100);
        this.material = new THREE.MeshStandardMaterial({
            color: "#fbfaf6", // multiplier on the shader ground colour
            roughness: 0.92,
            metalness: 0,
        });
        this.material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, this.uniforms);
            shader.vertexShader = shader.vertexShader
                .replace("#include <common>", "#include <common>\nvarying vec2 vGroundXZ;")
                .replace(
                    "#include <begin_vertex>",
                    "#include <begin_vertex>\nvGroundXZ = (modelMatrix * vec4(transformed, 1.0)).xz;"
                );
            shader.fragmentShader = shader.fragmentShader
                .replace(
                    "#include <common>",
                    `#include <common>
                    varying vec2 vGroundXZ;
                    uniform vec2 uCenter;
                    uniform float uScale;
                    uniform float uRot;
                    uniform vec3 uInner, uOuter, uGrid, uAxisX, uAxisZ;
                    uniform float uGridStrength, uAxisStrength, uContact;

                    float gridLine(vec2 p, float width) {
                        vec2 w = fwidth(p) * width;
                        vec2 g = abs(fract(p - 0.5) - 0.5) / max(w, vec2(1e-4));
                        return 1.0 - min(min(g.x, g.y), 1.0);
                    }
                    float axisLine(float v, float width) {
                        float w = fwidth(v) * width;
                        return 1.0 - min(abs(v) / max(w, 1e-4), 1.0);
                    }`
                )
                .replace(
                    "vec4 diffuseColor = vec4( diffuse, opacity );",
                    `// room space: 1 unit = 1 Blender metre at room scale 1
                    vec2 p = (vGroundXZ - uCenter) / uScale;
                    // follow the room's mouse-parallax turn about Y
                    float cr = cos(uRot), sr = sin(uRot);
                    p = vec2(cr * p.x - sr * p.y, sr * p.x + cr * p.y);
                    float d = length(p * vec2(1.0, 0.85));

                    // pool of light under the diorama, falling off to the edge tone
                    vec3 ground = mix(uInner, uOuter, smoothstep(4.0, 20.0, d));

                    // grid: 1 unit minor, 5 unit major, fading out with distance
                    float fade = 1.0 - smoothstep(6.0, 17.0, d);
                    float minor = gridLine(p, 1.0) * 0.45;
                    float major = gridLine(p / 5.0, 1.4);
                    float grid = max(minor, major) * fade * uGridStrength;
                    ground = mix(ground, uGrid, grid);

                    // X and Z axes through the room's origin
                    float axisFade = 1.0 - smoothstep(5.0, 22.0, d);
                    ground = mix(ground, uAxisX, axisLine(p.y, 1.6) * axisFade * uAxisStrength);
                    ground = mix(ground, uAxisZ, axisLine(p.x, 1.6) * axisFade * uAxisStrength);

                    // contact shade around the footprint (rounded box, ~7 x 7.3)
                    vec2 q = abs(p - vec2(-0.1, 0.0)) - vec2(3.3, 3.4);
                    float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.3;
                    ground *= 1.0 - uContact * (1.0 - smoothstep(0.0, 1.3, box));

                    vec4 diffuseColor = vec4( ground * diffuse, opacity );`
                );
        };

        this.plane = new THREE.Mesh(this.geometry, this.material);
        this.scene.add(this.plane);
        this.plane.rotation.x = -Math.PI / 2;
        this.plane.position.y = -0.5;
        this.plane.receiveShadow = true;
    }

    setCircles() {
        const geometry = new THREE.CircleGeometry(5, 64);
        const material = new THREE.MeshStandardMaterial({ color: 0xB2C8DF });
        const material2 = new THREE.MeshStandardMaterial({ color: 0xe5a1aa });
        const material3 = new THREE.MeshStandardMaterial({ color: 0xBFA2DB });
        const material4 = new THREE.MeshStandardMaterial({ color: 0x7AD0AC });
        this.circleFirst = new THREE.Mesh(geometry, material);
        this.circleSecond = new THREE.Mesh(geometry, material2);
        this.circleThird = new THREE.Mesh(geometry, material3);
        this.circleFourth = new THREE.Mesh(geometry, material4);

        this.circleFirst.position.y = -0.29;
        this.circleSecond.position.y = -0.28;
        this.circleSecond.position.x = 2;
        this.circleThird.position.y = -0.27;
        this.circleFourth.position.y = -0.26;

        this.circleFirst.scale.set(0,0,0);
        this.circleSecond.scale.set(0,0,0);
        this.circleThird.scale.set(0,0,0);
        this.circleFourth.scale.set(0,0,0);
        this.circleFirst.rotation.x = this.circleSecond.rotation.x = this.circleThird.rotation.x = this.circleFourth.rotation.x = -Math.PI / 2;
        this.circleFirst.receiveShadow = this.circleSecond.receiveShadow = this.circleThird.receiveShadow = this.circleFourth.receiveShadow = true;

        this.scene.add(this.circleFirst);
        this.scene.add(this.circleSecond);
        this.scene.add(this.circleThird);
        this.scene.add(this.circleFourth);
    }

    switchTheme(theme) {
        const p = PALETTE[theme === "dark" ? "dark" : "light"];
        const ease = "power2.inOut";
        const duration = 1.2;
        ["inner", "outer", "grid", "axisX", "axisZ"].forEach((key) => {
            const u = this.uniforms["u" + key.charAt(0).toUpperCase() + key.slice(1)];
            const c = new THREE.Color(p[key]);
            GSAP.to(u.value, { r: c.r, g: c.g, b: c.b, duration, ease });
        });
        GSAP.to(this.uniforms.uGridStrength, { value: p.gridStrength, duration, ease });
        GSAP.to(this.uniforms.uAxisStrength, { value: p.axisStrength, duration, ease });
        GSAP.to(this.uniforms.uContact, { value: p.contact, duration, ease });
    }

    resize() {

    }

    update() {
        const room = this.experience.world.room;
        if (room && room.actualRoom) {
            const r = room.actualRoom;
            this.uniforms.uCenter.value.set(r.position.x, r.position.z);
            this.uniforms.uScale.value = Math.max(r.scale.x, 0.05);
            this.uniforms.uRot.value = r.rotation.y;
        }
    }
}
