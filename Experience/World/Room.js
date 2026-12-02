import Experience from "../Experience.js"
import * as THREE from "three"
import GSAP from 'gsap';
import { frameSlot } from "../Utils/RenderScheduler.js";
export default class Room {
    constructor() {
        this.experience = new Experience();
        this.scene = this.experience.scene;
        this.resources = this.experience.resources;
        //NOTE FOR ANIMATION SETUP
        // this.time = this.experience.time;
        this.room = this.resources.items.room;
        this.actualRoom = this.room.scene;
        this.roomChildren = {};

        this.lerp = {
            current: 0,
            target: 0,
            ease: 0.1
        };

        this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // How rainy it is outside (0..1, Weather.js): greys the window.
        this.rainy = 0;

        this.setModel();
        this.setLamps();
        this.setWindow();
        this.setClock();
        //NOTE FOR ANIMATION SETUP
        // this.setAnimation();
        this.onMouseMove();

    }
    setModel() {
        this.actualRoom.children.forEach((child) => {
            child.castShadow = true;
            child.receiveShadow = true;

            if (child instanceof THREE.Group) {
                child.children.forEach((groupChild) => {
                    groupChild.castShadow = true;
                    groupChild.receiveShadow = true;
                })
            }
            // console.log(child);
            if (child.name === "pc") {
                child.children[2].material = new THREE.MeshBasicMaterial({
                    map: this.resources.items.screen1,
                });
                child.children[3].material = new THREE.MeshBasicMaterial({
                    map: this.resources.items.screen2,
                });
            }
            if (child.name === "mini_floor") {
                child.position.x = -0.442098;
                child.position.z = 2.14666;
            }

            // if (child.name === "mailbox" || child.name === "plant_floor" ||
            //     child.name === "floor_1" || child.name === "floor_2" ||
            //     child.name === "floor_3" || child.name === "plant" ||
            //     child.name === "lamp") {
            //     child.scale.set(0, 0, 0)
            // }
            if (child.name === "painting") {
                // Frames that the 3D renders gallery borrows while it is on screen
                // (see RenderFrames.js): the pink one is landscape (640x360 video), the
                // blue one portrait (640x1138).
                this.frames = {};
                if (child.children[1].material.name === "picture 1") {
                    child.children[1].material = new THREE.MeshBasicMaterial({
                        map: this.resources.items.painting1,
                    });
                    this.frames.wide = { mesh: child.children[1], aspect: 640 / 360 };
                }
                if (child.children[5].material.name === "picture 2") {
                    child.children[5].material = new THREE.MeshBasicMaterial({
                        map: this.resources.items.painting2,
                    });
                    this.frames.tall = { mesh: child.children[5], aspect: 640 / 1138 };
                }
                if (child.children[3].material.name === "picture 3") {
                    child.children[3].material = new THREE.MeshBasicMaterial({
                        map: this.resources.items.painting3,
                    });
                }
            }
            // if (child.name === "screen_2") {
            //     child.material = new THREE.MeshBasicMaterial({
            //         map: this.resources.items.screen2,
            //     });

            // }
            child.scale.set(0, 0, 0)
            if(child.name === "Cube") {
                // child.scale.set(0.5, 0.5, 0.5);
                child.position.set(0, 0, -1.5);
                child.rotation.y = Math.PI / 4;
            }
            this.roomChildren[child.name.toLowerCase()] = child;
        })
        // (The template's RectAreaLight is gone: without RectAreaLightUniformsLib it never
        // lit anything, but it still put area-light code into every material's shader.)
        this.scene.add(this.actualRoom);
    }
    // Night lighting: the garden lantern (child "lamp") and the desk lamp on the
    // headboard (primitives of "bed_body") switch on in dark theme.
    setLamps() {
        const warm = new THREE.Color("#ff9440");
        this.lampGlow = { value: 0 };
        this.glowMaterials = [];

        // Clone before touching: GLB materials can be shared with other meshes.
        // dayLevel: how much of the night glow stays on in light theme (0 = off by day).
        const makeGlow = (mesh, maxIntensity, dayLevel = 0, desk = false) => {
            const material = mesh.material.clone();
            material.emissive = warm.clone();
            material.emissiveMap = null;
            material.emissiveIntensity = 0;
            mesh.material = material;
            this.glowMaterials.push({ material, maxIntensity, dayLevel, desk });
            return material;
        };
        // The desk lamp has a switch (click it, Interact.js): 1 on, 0 off.
        this.deskSwitch = { value: 1 };
        this.deskLampOn = true;

        // Garden lantern: glass pane glows, metal frame ("Material.002") stays as is.
        this.lantern = this.roomChildren["lamp"];
        if (this.lantern) {
            this.lantern.traverse((node) => {
                if (node.isMesh && node.material && node.material.name === "glass") {
                    const glass = makeGlow(node, 1.6);
                    glass.userData.baseOpacity = glass.opacity;
                    this.lanternGlass = glass;
                }
            });
            this.lanternLight = new THREE.PointLight(warm, 0, 0, 2);
            this.lanternLight.position.set(0, 0.19, 0); // centre of the glass box
            this.lanternLight.castShadow = false;
            this.lantern.add(this.lanternLight);
        }

        // Desk lamp on the headboard: part of the bed_body mesh group.
        this.bedBody = this.roomChildren["bed_body"];
        if (this.bedBody) {
            this.bedBody.traverse((node) => {
                if (!node.isMesh || !node.material) return;
                const name = node.material.name;
                // The desk lamp stays on by day too (dimmer): switched off it read as a
                // dead black shape next to the window.
                if (name === "Bulb_LP.001_BAKED") makeGlow(node, 4, 0.75, true);
                if (name === "Lamp_Inside_L.001_BAKED") makeGlow(node, 1.5, 0.6, true);
            });
            this.deskLight = new THREE.PointLight(warm, 0, 0, 2);
            this.deskLight.position.set(0, -0.03, 0); // just under the bulb
            this.deskLight.castShadow = false;
            this.bedBody.add(this.deskLight);
        }

        // Monitor spill: a cool light in front of the two screens, so at night
        // the desk and chair are lit by what's on them.
        this.pc = this.roomChildren["pc"];
        if (this.pc) {
            this.screenLight = new THREE.PointLight("#8aa4ff", 0, 0, 2);
            this.screenLight.position.set(0.25, 0.05, 0.75); // in front of the screens
            this.screenLight.castShadow = false;
            this.pc.add(this.screenLight);
        }

        // Base values at room scale 1; update() compensates for the room scale.
        // The desk lamp is the room's main night practical: it reaches the bed,
        // the headboard wall and the paintings.
        this.lanternLightBase = { intensity: 0.16, distance: 1.8 };
        this.deskLightBase = { intensity: 0.34, distance: 3.4, dayLevel: 0.55 };
        this.screenLightBase = { intensity: 0.22, distance: 2.6 };

        const theme = this.experience.theme;
        if (theme && theme.theme === "dark") {
            this.lampGlow.value = 1;
        }
    }

    // Window: the GLB glass is a black mirror (metal, no environment). Give it a
    // sky instead - pale daylight by day, a moonlit blue at night.
    setWindow() {
        const body = this.roomChildren["body"];
        if (!body) return;
        this.windowSky = {
            day: { color: new THREE.Color("#d3e3f6"), emissive: new THREE.Color("#c4d8f3"), intensity: 0.7 },
            night: { color: new THREE.Color("#141b44"), emissive: new THREE.Color("#4e66c4"), intensity: 0.38 },
            rain: { color: new THREE.Color("#8792a6"), emissive: new THREE.Color("#7b879c") },
        };
        body.traverse((node) => {
            if (!node.isMesh || !node.material || node.material.name !== "Glass Simple") return;
            node.material = new THREE.MeshStandardMaterial({
                name: "window sky",
                color: this.windowSky.day.color.clone(),
                emissive: this.windowSky.day.emissive.clone(),
                emissiveIntensity: this.windowSky.day.intensity,
                roughness: 0.2,
                metalness: 0,
            });
            // Let the moon through: the pane must not block the key light.
            node.castShadow = false;
            this.windowGlass = node.material;
            this.windowMesh = node;
        });
    }

    // Clock: a working wall clock on WIB. The GLB only has a face with two fixed
    // hands; this adds a dial plate over them, twelve hour marks, and hour, minute and
    // second hands that tick once a second. At night the marks and hands glow faintly.
    setClock() {
        const clock = this.roomChildren["clock"];
        if (!clock) return;

        // The clock leans on the wardrobe at an angle: find the face normal
        // from the centre pin's offset off the disc (both in clock space).
        const centre = (mesh) => {
            mesh.geometry.computeBoundingBox();
            return mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrix);
        };
        let disc = null;
        let pin = null;
        clock.children.forEach((m) => {
            if (!m.isMesh) return;
            m.geometry.computeBoundingBox();
            const size = m.geometry.boundingBox.getSize(new THREE.Vector3()).length();
            if (!disc || size > disc.size) { if (disc) pin = disc; disc = { m, size }; }
            else pin = { m, size };
        });
        const discCentre = disc ? centre(disc.m) : new THREE.Vector3();
        const normal = new THREE.Vector3(-0.55, 0, 0.835);
        if (pin) {
            const offset = centre(pin.m).sub(discCentre).setY(0);
            if (offset.lengthSq() > 1e-6) normal.copy(offset.normalize());
        }

        // Local frame: -x is the face normal (out of the clock), +y is 12 o'clock,
        // +z is 3 o'clock. The pivot sits 0.04 in front of the disc centre.
        const pivot = new THREE.Group();
        pivot.position.copy(discCentre).addScaledVector(normal, 0.04);
        pivot.quaternion.setFromUnitVectors(new THREE.Vector3(-1, 0, 0), normal);
        clock.add(pivot);

        // A fresh dial plate. The GLB face carries two fixed, face-coloured hands
        // (they stand 0.014-0.026 off a recessed face, inside a rim at 0.035): the
        // plate at 0.028 covers them, inside the rim.
        const plateMaterial = disc ? disc.m.material.clone() : new THREE.MeshStandardMaterial({ color: "#273b78" });
        const plateGeometry = new THREE.CircleGeometry(0.305, 48);
        plateGeometry.rotateY(-Math.PI / 2); // face -x, out of the clock
        const plate = new THREE.Mesh(plateGeometry, plateMaterial);
        plate.position.x = 0.012; // 0.028 off the disc centre
        plate.receiveShadow = true;
        pivot.add(plate);
        this.clockFace = plate;

        // Hands and hour marks in a warm cream that reads against the blue face (and
        // glows faintly at night, like luminous paint); the second hand in the
        // site's pink.
        this.clockMaterial = new THREE.MeshStandardMaterial({
            color: "#efe4cc",
            emissive: new THREE.Color("#f6e7c4"),
            emissiveIntensity: 0,
            roughness: 0.5,
        });
        this.secondMaterial = new THREE.MeshStandardMaterial({
            color: "#e07a86",
            emissive: new THREE.Color("#e07a86"),
            emissiveIntensity: 0,
            roughness: 0.5,
        });

        // Twelve marks, the quarters longer and wider.
        for (let i = 0; i < 12; i++) {
            const major = i % 3 === 0;
            const length = major ? 0.06 : 0.035;
            const mark = new THREE.Mesh(new THREE.BoxGeometry(0.004, length, major ? 0.02 : 0.012), this.clockMaterial);
            const a = (i / 12) * Math.PI * 2;
            const r = 0.27 - length / 2;
            mark.position.set(0.008, Math.cos(a) * r, Math.sin(a) * r);
            mark.rotation.x = a;
            pivot.add(mark);
        }

        // Hands: a short tail past the centre, each a little further out than the
        // last so they never z-fight.
        const hand = (length, width, depth, x, material, tail = 0.03) => {
            const geometry = new THREE.BoxGeometry(depth, length + tail, width);
            geometry.translate(0, (length - tail) / 2, 0);
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.x = x;
            mesh.castShadow = true;
            pivot.add(mesh);
            return mesh;
        };
        this.hourHand = hand(0.15, 0.03, 0.008, 0.002, this.clockMaterial);
        this.minuteHand = hand(0.235, 0.02, 0.008, -0.006, this.clockMaterial);
        this.secondHand = hand(0.25, 0.008, 0.006, -0.013, this.secondMaterial, 0.06);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 24), this.secondMaterial);
        cap.rotation.z = Math.PI / 2; // axis along x
        cap.position.x = -0.019;
        pivot.add(cap);
        // The GLB's own centre pin sits off our centre and shows behind the cap.
        if (pin) pin.m.visible = false;
        this.clockSecond = -1;
    }

    // The clock keeps Western Indonesia Time (WIB, UTC+7, no daylight saving),
    // whatever the visitor's own time zone: it is the time where the site's owner is.
    updateClock() {
        if (!this.hourHand) return;
        const wib = new Date(Date.now() + 7 * 3600 * 1000);
        const h = wib.getUTCHours();
        const m = wib.getUTCMinutes();
        const s = wib.getUTCSeconds();
        const second = (h * 60 + m) * 60 + s;
        // Ticks once a second (one render a second at most).
        if (second === this.clockSecond) return;
        this.clockSecond = second;
        // Rotation about +x turns +y (12 o'clock) toward +z (3 o'clock).
        const turn = Math.PI * 2;
        this.hourHand.rotation.x = (((h % 12) + m / 60) / 12) * turn;
        this.minuteHand.rotation.x = ((m + s / 60) / 60) * turn;
        this.secondHand.rotation.x = (s / 60) * turn;
    }

    // Click the desk lamp: off with a snap, on with a flicker. Returns whether it is on.
    toggleDeskLamp() {
        this.deskLampOn = !this.deskLampOn;
        GSAP.killTweensOf(this.deskSwitch);
        if (!this.deskLampOn || this.reduceMotion) {
            GSAP.to(this.deskSwitch, { value: this.deskLampOn ? 1 : 0, duration: 0.12, ease: "power2.out" });
        } else {
            GSAP.timeline()
                .to(this.deskSwitch, { value: 0.7, duration: 0.05 })
                .to(this.deskSwitch, { value: 0.1, duration: 0.07 })
                .to(this.deskSwitch, { value: 1, duration: 0.18, ease: "power2.out" });
        }
        return this.deskLampOn;
    }

    // Where the desk lamp's bulb is (world space).
    deskLampPosition(target) {
        return this.deskLight ? this.deskLight.getWorldPosition(target) : this.actualRoom.getWorldPosition(target);
    }

    // The time on the wall clock (WIB), as "14:05".
    clockTime() {
        const wib = new Date(Date.now() + 7 * 3600 * 1000);
        const pad = (n) => String(n).padStart(2, "0");
        return `${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}`;
    }

    // A quick squash and stretch, to say "click me" or "that was me".
    wobble(object) {
        if (!object || this.reduceMotion) return;
        const base = object.userData.baseScale || object.scale.clone();
        if (base.x < 0.5) return; // not built in yet
        object.userData.baseScale = base;
        GSAP.timeline({ overwrite: true })
            .to(object.scale, { x: base.x * 1.08, y: base.y * 0.9, z: base.z * 1.08, duration: 0.12, ease: "power2.out" })
            .to(object.scale, { x: base.x * 0.96, y: base.y * 1.08, z: base.z * 0.96, duration: 0.14, ease: "power2.inOut" })
            .to(object.scale, { x: base.x, y: base.y, z: base.z, duration: 0.2, ease: "power2.out" });
    }

    switchTheme(theme) {
        GSAP.to(this.lampGlow, {
            value: theme === "dark" ? 1 : 0,
            duration: 1.2,
            ease: "power2.inOut",
        });
    }

    updateLamps() {
        if (!this.lampGlow) return;
        const glow = this.lampGlow.value;
        const level = (dayLevel = 0) => dayLevel + (1 - dayLevel) * glow;
        const desk = this.deskSwitch.value;
        this.glowMaterials.forEach(({ material, maxIntensity, dayLevel, desk: onSwitch }) => {
            material.emissiveIntensity = maxIntensity * level(dayLevel) * (onSwitch ? desk : 1);
        });
        if (this.lanternGlass) {
            const base = this.lanternGlass.userData.baseOpacity;
            this.lanternGlass.opacity = base + (1 - base) * 0.4 * glow;
        }
        if (this.clockMaterial) {
            this.clockMaterial.emissiveIntensity = 0.55 * glow;
            this.secondMaterial.emissiveIntensity = 0.4 * glow;
        }
        if (this.windowGlass) {
            const { day, night, rain } = this.windowSky;
            this.windowGlass.color.lerpColors(day.color, night.color, glow);
            this.windowGlass.emissive.lerpColors(day.emissive, night.emissive, glow);
            this.windowGlass.emissiveIntensity = day.intensity + (night.intensity - day.intensity) * glow;
            // Rain greys the sky in the window (Weather.js sets rainy, 0..1).
            const r = this.rainy || 0;
            if (r > 0) {
                this.windowGlass.color.lerp(rain.color, r * (1 - glow * 0.6));
                this.windowGlass.emissive.lerp(rain.emissive, r * (1 - glow * 0.6));
                this.windowGlass.emissiveIntensity *= 1 - 0.45 * r;
            }
        }

        // Light distances/intensities don't inherit the parent scale, so scale
        // them with the room (inverse-square: intensity ~ scale^2), and gate on
        // the lamp's own scale so nothing leaks before it has been revealed.
        const roomScale = this.actualRoom.scale.x;
        const apply = (light, owner, base, k = 1) => {
            if (!light) return;
            const reveal = GSAP.utils.clamp(0, 1, owner.scale.x);
            const s = roomScale * Math.min(owner.scale.x, 1);
            light.intensity = base.intensity * level(base.dayLevel) * reveal * s * s * k;
            light.distance = base.distance * Math.max(s, 0.001);
        };
        apply(this.lanternLight, this.lantern, this.lanternLightBase);
        apply(this.deskLight, this.bedBody, this.deskLightBase, desk);
        apply(this.screenLight, this.pc, this.screenLightBase);

        // A candle-slow breath in the lantern (two detuned sines, +-6%). It steps on the
        // scheduler's 30 Hz clock: changing every frame made every frame a render at night.
        if (this.lanternLight && this.lanternLight.intensity > 0 && !this.reduceMotion) {
            const now = this.experience.frameTime || performance.now();
            const slot = frameSlot(now);
            if (slot !== this.flickerSlot) {
                this.flickerSlot = slot;
                const t = now * 0.001;
                this.flicker = 1 + 0.04 * Math.sin(t * 2.3) + 0.02 * Math.sin(t * 5.1 + 1.7);
            }
            this.lanternLight.intensity *= this.flicker;
        }
    }

    //NOTE FOR ANIMATION SETUP
    // setAnimation() {
    //     this.mixer = new THREE.AnimationMixer(this.actualRoom);
    //     this.swim = this.mixer.clipAction(this.room.setAnimations[0]);
    //     this.swim.play();
    // }

    onMouseMove() {
        window.addEventListener("mousemove", (e => {
            this.rotation = ((e.clientX - window.innerWidth / 2) * 2) / window.innerWidth;
            this.lerp.target = this.rotation * 0.1;
        }))
    }

    resize() {

    }
    update() {
        this.lerp.current = GSAP.utils.interpolate(
            this.lerp.current,
            this.lerp.target,
            this.lerp.ease
        );

        // The mouse sway is held still while the camera frames a picture on the wall.
        this.actualRoom.rotation.y = this.lerp.current * (1 - (this.focusHold || 0));
        this.updateLamps();
        this.updateClock();
        //NOTE FOR ANIMATION SETUP
        // this.mixer.update(this.time.delta * 0.0009);
    }
}