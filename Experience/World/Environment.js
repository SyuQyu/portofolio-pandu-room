import Experience from "../Experience.js"
import * as THREE from "three"
import GSAP from 'gsap';

/*
 * Lighting rig: one key that casts shadows, one sky/ground fill, and a tiny
 * gradient environment for reflections. Day and night are two presets of the
 * same three things, tweened into each other.
 *
 *   day   - low warm sun from the front-left, cool sky fill, warm bounce from
 *           the ground. The warm/cool split is what gives the pastel materials
 *           their depth instead of one flat white wash.
 *   night - cold moonlight from behind the back wall: it reaches the interior
 *           only through the window, so the room is shaped by the desk lamp,
 *           lantern and monitors (Room.js) rather than by a dimmed sun.
 */
const PRESETS = {
    light: {
        key: { color: "#ffe8cc", intensity: 1.85, dir: new THREE.Vector3(-1.6, 7, 3.4) },
        sky: "#c3d2ff",
        ground: "#f0d2b0",
        fill: 0.56,
        env: 0.22,
    },
    dark: {
        key: { color: "#8fa6ff", intensity: 0.85, dir: new THREE.Vector3(1.4, 5.2, -4.2) },
        sky: "#36448a",
        ground: "#1c1733",
        fill: 0.3,
        env: 0.07,
    },
};

// Half-size of the shadow frustum at room scale 1: the room footprint plus the
// shadow it throws onto the ground. It follows the room, so texel density stays
// put while the scroll timelines zoom the room in and out.
const SHADOW_EXTENT = 5.6;

export default class Environment {
    constructor() {
        this.experience = new Experience();
        this.scene = this.experience.scene;
        this.renderer = this.experience.renderer.renderer;
        this.theme = this.experience.theme;

        const start = this.theme && this.theme.theme === "dark" ? PRESETS.dark : PRESETS.light;
        this.keyDir = start.key.dir.clone();
        this.envLevel = { value: start.env };
        this.materials = [];

        this.setKeyLight(start);
        this.setFill(start);
        this.setEnvironmentMap();
    }

    setKeyLight(preset) {
        this.sunLight = new THREE.DirectionalLight(preset.key.color, preset.key.intensity);
        this.sunLight.castShadow = true;
        // Phones: a 1024 shadow map (a quarter of the fill), the room is small on screen.
        const shadowSize = window.innerWidth <= 968 ? 1024 : 2048;
        this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
        this.sunLight.shadow.bias = -0.0004;
        this.sunLight.shadow.normalBias = 0.04;
        this.scene.add(this.sunLight);
        this.scene.add(this.sunLight.target);
        this.shadowScale = -1;
        this.fitShadow(new THREE.Vector3(), 1);
    }

    setFill(preset) {
        // Kept under the old name: a hemisphere light is the sky/ground version
        // of the ambient light it replaces, at the same cost.
        this.ambientLight = new THREE.HemisphereLight(preset.sky, preset.ground, preset.fill);
        this.scene.add(this.ambientLight);
    }

    // A 3-stop sky/horizon/ground gradient, prefiltered once. It gives metal
    // (window frame, shelf, lamp) something to reflect instead of rendering black.
    setEnvironmentMap() {
        const geometry = new THREE.SphereGeometry(10, 32, 16);
        const material = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: {
                top: { value: new THREE.Color("#c9d6f6") },
                horizon: { value: new THREE.Color("#fbf3e6") },
                bottom: { value: new THREE.Color("#b7a99a") },
            },
            vertexShader: `
                varying vec3 vDir;
                void main() {
                    vDir = normalize(position);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom;
                varying vec3 vDir;
                void main() {
                    float h = vDir.y;
                    vec3 c = h > 0.0 ? mix(horizon, top, smoothstep(0.0, 0.7, h))
                                     : mix(horizon, bottom, smoothstep(0.0, 0.35, -h));
                    gl_FragColor = vec4(c, 1.0);
                }`,
        });
        const envScene = new THREE.Scene();
        envScene.add(new THREE.Mesh(geometry, material));

        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.envMap = pmrem.fromScene(envScene, 0.02).texture;
        pmrem.dispose();
        geometry.dispose();
        material.dispose();
        this.scene.environment = this.envMap;
    }

    // Called by World once the room and floor exist.
    collectMaterials(root) {
        root.traverse((node) => {
            if (!node.isMesh) return;
            const list = Array.isArray(node.material) ? node.material : [node.material];
            list.forEach((m) => {
                if (m && "envMapIntensity" in m && !this.materials.includes(m)) {
                    this.materials.push(m);
                }
            });
        });
        this.applyEnvLevel();
    }

    applyEnvLevel() {
        const v = this.envLevel.value;
        // Materials lit by scene.environment take the scene's level (three r163+);
        // the per-material value only counts for a material with its own envMap.
        this.scene.environmentIntensity = v;
        for (let i = 0; i < this.materials.length; i++) {
            this.materials[i].envMapIntensity = v;
        }
    }

    // Light-space frustum sized and centred on the room.
    fitShadow(center, scale) {
        const s = Math.max(scale, 0.05);
        const light = this.sunLight;
        light.target.position.copy(center);
        light.position.copy(this.keyDir).normalize().multiplyScalar(12 * s).add(center);
        if (Math.abs(s - this.shadowScale) < 0.001) return;
        this.shadowScale = s;
        const cam = light.shadow.camera;
        const e = SHADOW_EXTENT * s;
        cam.left = -e;
        cam.right = e;
        cam.top = e;
        cam.bottom = -e;
        cam.near = 0.5 * s;
        cam.far = 26 * s;
        cam.updateProjectionMatrix();
        light.shadow.normalBias = 0.04 * s;
    }

    switchTheme(theme) {
        const p = PRESETS[theme === "dark" ? "dark" : "light"];
        const ease = "power2.inOut";
        const duration = 1.2;
        const key = new THREE.Color(p.key.color);
        const sky = new THREE.Color(p.sky);
        const ground = new THREE.Color(p.ground);

        GSAP.to(this.sunLight.color, { r: key.r, g: key.g, b: key.b, duration, ease });
        GSAP.to(this.sunLight, { intensity: p.key.intensity, duration, ease });
        // The key swings across the sky: sun sets front-left, moon rises behind.
        GSAP.to(this.keyDir, { x: p.key.dir.x, y: p.key.dir.y, z: p.key.dir.z, duration, ease });
        GSAP.to(this.ambientLight.color, { r: sky.r, g: sky.g, b: sky.b, duration, ease });
        GSAP.to(this.ambientLight.groundColor, { r: ground.r, g: ground.g, b: ground.b, duration, ease });
        GSAP.to(this.ambientLight, { intensity: p.fill, duration, ease });
        GSAP.to(this.envLevel, {
            value: p.env, duration, ease,
            onUpdate: () => this.applyEnvLevel(),
        });
    }

    resize() {

    }

    update() {
        const room = this.experience.world.room;
        if (room && room.actualRoom) {
            const r = room.actualRoom;
            this.fitShadow(r.position, r.scale.x);
        }
    }
}
