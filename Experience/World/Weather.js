import * as THREE from "three";
import GSAP from "gsap";
import { frameSlot } from "../Utils/RenderScheduler.js";
import { toFloor } from "./FloorPlan.js";

// Weather around the room, picked with the cloud button next to the theme toggle
// (remembered on this device): auto, clear, rain or storm.
//
//   auto   the weather in Jakarta right now (Open-Meteo, free and without a key; asked
//          again every 15 minutes while auto is on). The default. If it cannot be
//          reached, it stays clear.
//
//   rain   streaks falling all around the room (never inside it: it has no roof),
//          the sun veiled and the light greyer (Environment), a grey sky in the window
//          (Room), the birds off to shelter (Birds), and the sound of rain with sound
//          effects on (Sound)
//   storm  heavier rain, and now and then lightning: the room lights up for a moment
//          (softly, at most two flickers, at least six seconds apart) and thunder
//          rolls in after it. With reduced motion there is no lightning and the rain
//          stands still.
//
// The rain is one LineSegments mesh: each drop is a short streak whose fall is worked
// out in the vertex shader from a time uniform, so nothing is updated per drop on the
// CPU. Time advances on the scheduler's 30 Hz slots, the frames the videos refresh on.
const STATES = ["auto", "clear", "rain", "storm"];
const KEY = "room-weather";
const LIVE_URL = "https://api.open-meteo.com/v1/forecast?latitude=-6.2088&longitude=106.8456&current=weather_code&timezone=Asia%2FJakarta";
const LIVE_EVERY = 15 * 60 * 1000;
// WMO weather codes: drizzle, rain and showers are rain; thunderstorms are a storm;
// everything else (clear, cloudy, fog) is clear here.
const fromCode = (code) => (code >= 95 ? "storm" : (code >= 51 && code <= 67) || (code >= 80 && code <= 86) || (code >= 71 && code <= 77) ? "rain" : "clear");
const AMOUNT = { clear: 0, rain: 0.55, storm: 1 };
const TOP = 6.5; // room space: where drops start
const BOTTOM = -0.5; // the ground the room stands on
const SPREAD = 7.5; // half-size of the area it rains on

const ICONS = {
    clear: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7.5 18.5h9a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.6 9.1 4.75 4.75 0 0 0 7.5 18.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    rain: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7.5 14.5h9a3.75 3.75 0 0 0 .55-7.46A5.2 5.2 0 0 0 6.9 5.7 4.4 4.4 0 0 0 7.5 14.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m8.5 17-1 2.5m4.5-2.5-1 2.5m4.5-2.5-1 2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    storm: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7.5 14.5h9a3.75 3.75 0 0 0 .55-7.46A5.2 5.2 0 0 0 6.9 5.7 4.4 4.4 0 0 0 7.5 14.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m12.5 15.5-2 3.5h3l-1.5 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const rand = (a, b) => a + Math.random() * (b - a);

export default class Weather {
    constructor(experience, world) {
        this.experience = experience;
        this.world = world;
        this.room = world.room;
        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.phone = window.innerWidth <= 968;
        this.uniforms = {
            uTime: { value: 0 },
            uAmount: { value: 0 },
            uColor: { value: new THREE.Color("#dfe7f5") },
            uOpacity: { value: 0.5 },
        };
        this.state = "auto";
        this.live = "clear";
        try {
            const saved = localStorage.getItem(KEY);
            if (STATES.includes(saved)) this.state = saved;
        } catch (e) { /* storage blocked */ }
        this.makeRain();
        this.makeButton();
        experience.i18n.on("change", () => this.sync());
        this.ready = false;
        experience.renderer.precompile(this.rain).then(() => {
            this.room.actualRoom.add(this.rain);
            this.ready = true;
            this.set(this.state, true);
        });
    }

    // What it is doing in the room: the chosen weather, or Jakarta's under auto.
    effective() {
        return this.state === "auto" ? this.live : this.state;
    }

    // Ask Open-Meteo for Jakarta's weather now; again every 15 minutes while auto.
    async fetchLive() {
        clearTimeout(this.liveTimer);
        if (this.state !== "auto") return;
        try {
            const res = await fetch(LIVE_URL, { cache: "no-store" });
            const data = await res.json();
            const code = data && data.current && data.current.weather_code;
            if (typeof code === "number" && this.state === "auto") {
                const live = fromCode(code);
                const changed = live !== this.live;
                this.live = live;
                if (changed) this.apply(false);
                else this.sync();
            }
        } catch (e) {
            // Offline or blocked: stay as it is.
        }
        if (this.state === "auto") this.liveTimer = setTimeout(() => this.fetchLive(), LIVE_EVERY);
    }

    makeRain() {
        const count = this.phone ? 900 : 1800;
        const positions = new Float32Array(count * 2 * 3);
        const tails = new Float32Array(count * 2);
        const seeds = new Float32Array(count * 2);
        let n = 0;
        while (n < count) {
            const x = rand(-SPREAD, SPREAD);
            const z = rand(-SPREAD, SPREAD);
            // Not inside the room (its floor and walls, with a margin), and not just in
            // front of it either: from the camera's angle those streaks cross the room
            // and it looks as if it rained indoors.
            const [s, t] = toFloor(x, z);
            if (s > -0.4 && s < 1.08 && t > -0.4 && t < 1.08) continue;
            const y = rand(BOTTOM, TOP);
            const seed = Math.random();
            for (let k = 0; k < 2; k++) {
                const i = n * 2 + k;
                positions.set([x, y, z], i * 3);
                tails[i] = k;
                seeds[i] = seed;
            }
            n++;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("aTail", new THREE.BufferAttribute(tails, 1));
        geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
        const material = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            transparent: true,
            depthWrite: false,
            vertexShader: `
                attribute float aTail;
                attribute float aSeed;
                uniform float uTime;
                uniform float uAmount;
                varying float vAlpha;
                void main() {
                    float speed = mix(6.0, 9.0, aSeed);
                    float h = ${(TOP - BOTTOM).toFixed(2)};
                    float y = ${BOTTOM.toFixed(2)} + mod(position.y - ${BOTTOM.toFixed(2)} - uTime * speed, h);
                    // A slight slant, as if a breeze came from the back of the room.
                    vec3 dir = normalize(vec3(0.12, -1.0, 0.18));
                    vec3 p = vec3(position.x, y, position.z) - dir * aTail * mix(0.28, 0.45, aSeed);
                    // Fade in at the top and out at the ground; only as many drops as the
                    // weather calls for.
                    float edge = smoothstep(0.0, 0.6, y - ${BOTTOM.toFixed(2)}) * (1.0 - smoothstep(h - 1.2, h, y - ${BOTTOM.toFixed(2)}));
                    vAlpha = step(aSeed, uAmount) * edge * (1.0 - 0.85 * aTail);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                }`,
            fragmentShader: `
                uniform vec3 uColor;
                uniform float uOpacity;
                varying float vAlpha;
                void main() {
                    if (vAlpha < 0.01) discard;
                    gl_FragColor = vec4(uColor, uOpacity * vAlpha);
                }`,
        });
        this.rain = new THREE.LineSegments(geometry, material);
        this.rain.name = "rain";
        this.rain.frustumCulled = false;
        this.rain.renderOrder = 3;
    }

    makeButton() {
        const bar = document.querySelector(".toggle-bar");
        if (!bar) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sound-button weather-button";
        btn.addEventListener("click", () => {
            const next = STATES[(STATES.indexOf(this.state) + 1) % STATES.length];
            this.set(next);
        });
        const sound = bar.querySelector(".sound-button");
        if (sound) sound.after(btn);
        else bar.prepend(btn);
        this.button = btn;
        this.sync();
    }

    label(state) {
        return this.experience.i18n.t(`weather.${state}`);
    }

    sync() {
        if (!this.button) return;
        const next = STATES[(STATES.indexOf(this.state) + 1) % STATES.length];
        const auto = this.state === "auto";
        // Under auto: the live weather's icon, with a small "A".
        this.button.innerHTML = ICONS[this.effective()] + (auto ? '<span class="weather-auto" aria-hidden="true">A</span>' : "");
        const i18n = this.experience.i18n;
        const text = auto
            ? i18n.t("weather.buttonAuto", { live: this.label(this.live), next: this.label(next) })
            : i18n.t("weather.button", { now: this.label(this.state), next: this.label(next) });
        this.button.setAttribute("aria-label", text);
        this.button.title = text;
    }

    set(state, immediate = false) {
        this.state = state;
        try { localStorage.setItem(KEY, state); } catch (e) { /* storage blocked */ }
        this.sync();
        if (!this.ready) return;
        if (state === "auto") this.fetchLive();
        else clearTimeout(this.liveTimer);
        this.apply(immediate);
    }

    // Bring the room to the effective weather.
    apply(immediate = false) {
        this.sync();
        if (!this.ready) return;
        const state = this.effective();
        const amount = AMOUNT[state];
        const duration = immediate ? 0 : 1.6;
        const env = this.world.environment;
        GSAP.to(this.uniforms.uAmount, { value: amount, duration, ease: "power1.inOut" });
        GSAP.to(env.weather, { value: Math.min(1, amount * 1.2), duration, ease: "power1.inOut" });
        GSAP.to(this.room, { rainy: amount > 0 ? 1 : 0, duration, ease: "power1.inOut" });
        if (this.world.birds) this.world.birds.setSheltering(amount > 0);
        const sound = this.experience.sound;
        if (sound) sound.setRain(amount);
        this.nextFlash = state === "storm" && !this.reduceMotion ? rand(2, 5) : null;
        this.experience.requestRender();
    }

    // A lightning strike: one or two quick flickers, thunder a moment later.
    strike() {
        const env = this.world.environment;
        const flash = env.flash;
        const double = Math.random() < 0.6;
        const tl = GSAP.timeline();
        tl.to(flash, { value: 1, duration: 0.05, ease: "power2.out" })
            .to(flash, { value: 0.15, duration: 0.12, ease: "power2.in" });
        if (double) {
            tl.to(flash, { value: 0.8, duration: 0.05, ease: "power2.out" }, "+=0.08")
                .to(flash, { value: 0, duration: 0.5, ease: "power2.in" });
        } else tl.to(flash, { value: 0, duration: 0.5, ease: "power2.in" });
        const sound = this.experience.sound;
        if (sound) sound.play("thunder", { delay: rand(0.6, 1.8) });
    }

    update() {
        if (!this.ready) return;
        const amount = this.uniforms.uAmount.value;
        if (amount <= 0.001 || this.reduceMotion) return;
        const now = this.experience.frameTime || performance.now();
        const slot = frameSlot(now);
        if (slot === this.slot) return;
        const dt = this.slot === undefined ? 1 / 30 : Math.min((slot - this.slot) / 30, 0.1);
        this.slot = slot;
        this.uniforms.uTime.value = (this.uniforms.uTime.value + dt) % 1000;
        // The look of the rain follows the theme: pale by day, a little brighter at night.
        const night = this.experience.theme.theme === "dark";
        this.uniforms.uOpacity.value = night ? 0.42 : 0.5;
        this.uniforms.uColor.value.set(night ? "#b9c6ea" : "#e3ebf7");
        this.experience.requestRender();
        if (this.nextFlash != null) {
            this.nextFlash -= dt;
            if (this.nextFlash <= 0) {
                this.strike();
                this.nextFlash = rand(6, 14);
            }
        }
    }
}
