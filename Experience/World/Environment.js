import Experience from "../Experience.js"
import * as THREE from "three"
import GSAP from 'gsap';

/*
 * Lighting rig: one key that casts shadows, one sky/ground fill, and the soft
 * glow of a sky gradient (a second hemisphere light, see setEnvironmentLight).
 * Day and night are two presets of the same three things, tweened into each other.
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
        // Theme levels (tweened by switchTheme) and the weather on top of them: 0 clear,
        // 1 heavy rain (Weather.js), and lightning flashes. apply() combines them.
        this.level = { key: start.key.intensity, fill: start.fill };
        this.keyColor = new THREE.Color(start.key.color);
        this.weather = { value: 0 };
        this.flash = { value: 0 };
        this.overcast = new THREE.Color("#aab4c8");

        this.setKeyLight(start);
        this.setFill(start);
        this.setEnvironmentLight();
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

    // The sky/horizon/ground glow that fills the room's shadows. It used to be a
    // gradient environment map (PMREM), but making one costs several shader compiles
    // and cube renders on the first load (over a second on a phone). Its contribution
    // was almost all diffuse light, which a second hemisphere light reproduces: sky and
    // ground are the gradient's cosine-weighted averages over the upper and lower half
    // (top #c9d6f6, horizon #fbf3e6, bottom #b7a99a), and image-based light is pi times
    // its level, so the light's intensity is pi x the old map level.
    setEnvironmentLight() {
        this.envLight = new THREE.HemisphereLight("#d0daf4", "#b9ac9d", Math.PI * this.envLevel.value);
        this.scene.add(this.envLight);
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

        GSAP.to(this.keyColor, { r: key.r, g: key.g, b: key.b, duration, ease });
        GSAP.to(this.level, { key: p.key.intensity, fill: p.fill, duration, ease });
        // The key swings across the sky: sun sets front-left, moon rises behind.
        GSAP.to(this.keyDir, { x: p.key.dir.x, y: p.key.dir.y, z: p.key.dir.z, duration, ease });
        GSAP.to(this.ambientLight.color, { r: sky.r, g: sky.g, b: sky.b, duration, ease });
        GSAP.to(this.ambientLight.groundColor, { r: ground.r, g: ground.g, b: ground.b, duration, ease });
        GSAP.to(this.envLevel, {
            value: p.env, duration, ease,
            onUpdate: () => this.applyEnvLevel(),
        });
    }

    resize() {

    }

    // Theme levels, weather and lightning into the lights. Under rain the sun is
    // veiled (weaker, greyer) and the sky light carries the room.
    apply() {
        const w = this.weather.value;
        const f = this.flash.value;
        this.sunLight.intensity = this.level.key * (1 - 0.6 * w) + f * 1.2;
        this.sunLight.color.copy(this.keyColor).lerp(this.overcast, 0.55 * w);
        this.ambientLight.intensity = this.level.fill * (1 - 0.1 * w) + f * 1.4;
        if (this.envLight) this.envLight.intensity = Math.PI * this.envLevel.value * (1 - 0.15 * w);
    }

    update() {
        this.apply();
        const room = this.experience.world.room;
        if (room && room.actualRoom) {
            const r = room.actualRoom;
            this.fitShadow(r.position, r.scale.x);
        }
    }
}
