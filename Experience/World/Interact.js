import * as THREE from "three";
import Letter from "./Letter.js";
import KittenRain from "./KittenRain.js";

// Everything in the room that answers when you touch it.
//
//   the owner    gets up, faces you, waves, and a speech bubble types a hello
//   the cat      sits down, pleased, with a bubble of hearts (and purrs, with sound on)
//   desk lamp    switches off and on
//   window       day turns to night and back (the same as the theme toggle)
//   wall clock   says what time it is where he lives (WIB)
//   monitor      shows his work list, then takes you to it
//   mailbox      sends a letter: the envelope flies out and your mail app opens
//   birds        take fright and fly off, and come back later
//   radio        plays or pauses the lofi radio (music notes rise off it while it plays)
//
// Also here: the laser dot for the cat (Laser.js), the heads that follow the cursor
// (lookPoint, used by Cat.js and Guy.js), everyone dozing off when the visitor has gone
// quiet and waking with a start, small reactions to the section on screen, and an easter
// egg (type "meow").
//
// Clicks are tested against the targets' meshes, or invisible boxes that ride along
// with the moving ones (larger than the models, so they are easy to hit, and far
// cheaper than skinned meshes). Clicks on the page itself (links, buttons, panels, the
// rail) are left alone. Bubbles are HTML pinned over the 3D every frame, so text stays
// crisp. With a mouse, a label next to the cursor says what a click will do.
//
// Keyboard: the targets that do something useful have a real button each, transparent
// and pinned over them, right after the rail in the tab order; Enter or Space does what
// a click does, Esc closes the bubbles. While a target is off screen or under a panel
// its button is hidden, so the tab order never stops on something you cannot see.
// The owner's lines (by mood) and every label come from data/i18n.js.
const HEART = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.1C1.4 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.6 0 5.8 3.5 4.5 6.9-1.8 4.5-9.3 9.1-9.3 9.1z" fill="currentColor"/></svg>';
const EXCLUDE = "a, button, input, .section, .jump-nav, .toggle-bar, .mini-view, .render-now, .speech, .preloader:not(.hidden), .case-dialog, .audio-panel, .skip-intro";
const COVER_CHECK_MS = 250; // how often to test whether a panel covers a target
const SCROLL_HIDE = 160; // px of scrolling after which an open bubble closes
const IDLE_MS = 30000; // quiet this long and the room dozes off
const LOOK_AHEAD = 2.5; // how far in front of the head (toward the viewer) heads look
const TOUCH_LOOK_MS = 2500; // a tap draws the heads' eyes this long
const SECRETS = ["meow", "arrowuparrowuparrowdownarrowdownarrowleftarrowrightarrowleftarrowrightba"];

export default class Interact {
    constructor(world) {
        this.world = world;
        this.experience = world.experience;
        this.room = world.room;
        this.camera = this.experience.camera.orthographicCamera;
        this.raycaster = new THREE.Raycaster();
        this.ndc = new THREE.Vector2();
        this.tmp = new THREE.Vector3();
        this.ray = new THREE.Ray();
        this.roomInv = new THREE.Matrix4();
        this.camDir = new THREE.Vector3();
        this.plane = new THREE.Plane();
        this.page = document.querySelector(".page");
        this.lineIndex = {};
        this.hoverDevice = window.matchMedia("(hover: hover)").matches;
        this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        this.letter = new Letter(this.experience, this.room);
        this.kittens = new KittenRain(this.experience, this.room, world.cat);

        this.guyBubble = this.bubble("speech speech-talk", 0.42);
        this.catBubble = this.bubble("speech speech-emote", 0.22);
        this.catBubble.innerHTML = `<span class="emote-heart">${HEART}</span><span class="emote-heart">${HEART}</span><span class="emote-heart">${HEART}</span>`;
        this.infoBubble = this.bubble("speech speech-talk", 0.1);
        this.guyZzz = this.bubble("speech speech-zzz", 0.36);
        this.catZzz = this.bubble("speech speech-zzz", 0.2);
        [this.guyZzz, this.catZzz].forEach((el) => {
            el.innerHTML = "<span>z</span><span>z</span><span>Z</span>";
            el.removeAttribute("role");
            el.setAttribute("aria-hidden", "true");
        });
        this.notes = this.bubble("speech speech-notes", 0);
        this.notes.innerHTML = "<span>♪</span><span>♫</span><span>♪</span>";
        this.notes.removeAttribute("role");
        this.notes.setAttribute("aria-hidden", "true");
        this.guyAlert = this.bubble("speech speech-alert", 0.38);
        this.catAlert = this.bubble("speech speech-alert", 0.2);
        [this.guyAlert, this.catAlert].forEach((el) => { el.textContent = "!"; el.setAttribute("aria-hidden", "true"); });

        this.tag = document.createElement("div");
        this.tag.className = "hover-tag";
        this.tag.setAttribute("aria-hidden", "true");
        this.page.appendChild(this.tag);

        this.setTargets();

        window.addEventListener("keydown", (e) => this.onKey(e));
        window.addEventListener("pointerdown", (e) => { this.pointerType = e.pointerType; }, { capture: true, passive: true });
        window.addEventListener("click", (e) => this.onClick(e));
        if (this.hoverDevice) {
            window.addEventListener("pointermove", (e) => {
                if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
                this.pointer = { clientX: e.clientX, clientY: e.clientY, target: e.target };
                this.queueHover();
            }, { passive: true });
            document.documentElement.addEventListener("pointerleave", () => {
                this.pointer = null;
                this.queueHover();
            });
        }
        this.watchIdle();
    }

    // ---- what can be clicked ----
    setTargets() {
        const w = this.world;
        const room = this.room;
        const pc = room.roomChildren.pc;
        const screens = pc ? [pc.children[2], pc.children[3]].filter(Boolean) : [];
        const night = () => this.experience.theme.theme === "dark";
        const t = (key) => this.experience.i18n.t(key);
        this.targets = [
            {
                id: "guy", key: true,
                label: () => t(w.guy && w.guy.dozing() ? "target.guyWake" : "target.guy"),
                meshes: () => [this.guyBox], ready: () => w.guy && w.guy.ready,
                action: () => this.pokeGuy(),
            },
            {
                id: "cat", key: true,
                label: () => t(w.cat && w.cat.sleeping ? "target.catWake" : "target.cat"),
                meshes: () => [this.catBox], ready: () => w.cat && w.cat.ready,
                action: () => this.pokeCat(),
            },
            {
                id: "lamp", key: true,
                label: () => t(room.deskLampOn ? "target.lampOff" : "target.lampOn"),
                meshes: () => [this.lampBox], ready: () => this.built(room.bedBody),
                action: () => this.toggleLamp(),
            },
            {
                id: "radio", key: true,
                label: () => t(this.experience.sound.music && this.experience.sound.music.playing ? "target.radioPause" : "target.radioPlay"),
                meshes: () => [w.radio && w.radio.body], ready: () => w.radio && w.radio.ready,
                action: () => this.toggleRadio(),
            },
            {
                id: "window", key: false,
                label: () => t(night() ? "target.morning" : "target.night"),
                meshes: () => [room.windowMesh], ready: () => this.built(room.roomChildren.body),
                action: () => this.switchSky(),
            },
            {
                id: "clock", key: true,
                label: () => t("target.clock"),
                meshes: () => [room.clockFace], ready: () => this.built(room.roomChildren.clock),
                action: () => this.tellTime(),
            },
            {
                id: "screen", key: true,
                label: () => t("target.screen"),
                meshes: () => screens, ready: () => this.built(pc) && !!w.pcScreen,
                action: () => this.openProjects(),
            },
            {
                // The wall frames: the 3D renders gallery hangs its pictures in them.
                id: "frames", key: true,
                label: () => t("target.frames"),
                meshes: () => (room.roomChildren.painting ? room.roomChildren.painting.children.filter((m) => m.isMesh) : []),
                ready: () => this.built(room.roomChildren.painting),
                action: () => this.openRenders(),
            },
            {
                id: "mailbox", key: true,
                label: () => t("target.mailbox"),
                meshes: () => [this.mailBox], ready: () => this.built(room.roomChildren.mailbox) && this.letter.ready,
                action: () => this.sendLetter(),
            },
            {
                id: "bird", key: false,
                label: () => t("target.bird"),
                meshes: () => this.birdBoxes || [],
                ready: () => w.birds && w.birds.ready,
                action: (mesh) => this.shoo(mesh),
            },
        ];
        this.targets.forEach((t) => {
            if (t.key) t.button = this.keyButton(t.label(), () => t.action(t.meshes()[0]));
        });
    }

    // Has a piece of the room been built in by the intro (its scale grown in)?
    built(object) {
        return !!object && object.scale.x > 0.5;
    }

    // Invisible hit boxes, made once their owners exist.
    proxies() {
        const hidden = this.hiddenMaterial || (this.hiddenMaterial = new THREE.MeshBasicMaterial({ visible: false }));
        const box = (w, h, d) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hidden);
        const { cat, guy, birds } = this.world;
        const room = this.room;
        if (cat && cat.root && !this.catBox) {
            this.catBox = box(0.7, 0.6, 0.36);
            this.catBox.position.y = 0.3;
            cat.root.add(this.catBox);
        }
        if (guy && guy.body && !this.guyBox) {
            this.guyBox = box(0.75, 2.4, 0.65);
            this.guyBox.position.y = 1.2;
            guy.body.add(this.guyBox);
        }
        // The lamp and the mailbox stand still in the room: a box at each, in room space.
        if (!this.lampBox && room.deskLight && this.built(room.bedBody)) {
            this.lampBox = box(0.5, 0.55, 0.5);
            room.deskLampPosition(this.lampBox.position);
            room.actualRoom.worldToLocal(this.lampBox.position);
            room.actualRoom.add(this.lampBox);
        }
        const mailbox = room.roomChildren.mailbox;
        if (!this.mailBox && mailbox && this.built(mailbox)) {
            this.mailBox = box(0.75, 1.0, 0.75);
            mailbox.getWorldPosition(this.mailBox.position);
            room.actualRoom.worldToLocal(this.mailBox.position);
            this.mailBox.position.y += 0.45;
            room.actualRoom.add(this.mailBox);
        }
        if (birds && birds.birds && !this.birdBoxes) {
            this.birdBoxes = birds.birds.map((b) => {
                const m = box(0.3, 0.26, 0.36);
                m.position.y = 0.1;
                m.userData.bird = b;
                b.root.add(m);
                return m;
            });
        }
    }

    // ---- pointer ----
    // Aim the raycaster through a screen point. The orthographic camera draws from
    // `near` (negative: the room comes forward past the camera when it zooms in), but a
    // camera ray starts at the camera itself: start it at the near plane instead.
    aimRay(clientX, clientY) {
        this.ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        const ray = this.raycaster.ray;
        ray.origin.addScaledVector(ray.direction, Math.min(0, this.camera.near));
    }

    // The pointer's ray, in the room's own space.
    roomRay(clientX, clientY, out) {
        this.aimRay(clientX, clientY);
        this.roomInv.copy(this.room.actualRoom.matrixWorld).invert();
        return out.copy(this.raycaster.ray).applyMatrix4(this.roomInv);
    }

    // Which target is under the pointer: { target, mesh } or null.
    hit(e) {
        if (e.target && e.target.closest && e.target.closest(EXCLUDE)) return null;
        this.proxies();
        const meshes = [];
        const owner = new Map();
        this.targets.forEach((t) => {
            if (!t.ready()) return;
            t.meshes().forEach((m) => {
                if (!m || !this.visibleInScene(m)) return;
                meshes.push(m);
                owner.set(m, t);
            });
        });
        if (!meshes.length) return null;
        // A box made just now has no world matrix yet.
        meshes.forEach((m) => m.updateWorldMatrix(true, false));
        this.aimRay(e.clientX, e.clientY);
        const hits = this.raycaster.intersectObjects(meshes, false);
        if (!hits.length) return null;
        return { target: owner.get(hits[0].object), mesh: hits[0].object };
    }

    visibleInScene(m) {
        for (let o = m; o; o = o.parent) if (!o.visible) return false;
        return true;
    }

    queueHover() {
        if (this.hoverQueued) return;
        this.hoverQueued = true;
        requestAnimationFrame(() => this.onHover());
    }

    onHover() {
        this.hoverQueued = false;
        const p = this.pointer;
        const found = p ? this.hit(p) : null;
        document.body.style.cursor = found ? "pointer" : "";
        // The label next to the cursor.
        if (found) {
            this.tag.textContent = found.target.label();
            this.tag.style.transform = `translate(${(p.clientX + 16).toFixed(0)}px, ${(p.clientY + 18).toFixed(0)}px)`;
            this.tag.classList.add("is-visible");
        } else {
            this.tag.classList.remove("is-visible");
        }
        // Over open floor (and nothing to click): the laser dot.
        const laser = this.world.laser;
        if (!laser) return;
        const free = p && !found && this.playable() && !(p.target && p.target.closest && p.target.closest(EXCLUDE));
        const shown = free ? laser.aim(this.roomRay(p.clientX, p.clientY, this.ray)) : laser.hide();
        document.body.classList.toggle("laser-on", shown);
        this.experience.requestRender();
    }

    // The room is out and settled (not mid-intro).
    playable() {
        return !!(this.experience.preloader.introDone && this.experience.controls);
    }

    // Where a head at `head` (room space) should look: out toward the viewer, on the
    // line through the cursor. Null when there is nothing to look at.
    lookPoint(head, out) {
        let x, y;
        if (this.pointer) {
            ({ clientX: x, clientY: y } = this.pointer);
        } else if (this.tapAt && performance.now() - this.tapAt.time < TOUCH_LOOK_MS) {
            ({ x, y } = this.tapAt);
        } else return null;
        if (this.pointer && this.pointer.target && this.pointer.target.closest && this.pointer.target.closest(".section")) return null;
        const ray = this.roomRay(x, y, this.ray);
        // The plane through the head, facing the camera.
        this.camDir.copy(ray.direction);
        this.plane.setFromNormalAndCoplanarPoint(this.camDir, head);
        if (!ray.intersectPlane(this.plane, out)) return null;
        return out.addScaledVector(this.camDir, -LOOK_AHEAD);
    }

    onClick(e) {
        const found = this.hit(e);
        if (found) {
            found.target.action(found.mesh);
            this.queueHover();
            return;
        }
        // Touch: a tap on the floor puts the laser dot down, and draws the heads' eyes.
        if (this.pointerType === "touch" && this.playable() && !(e.target.closest && e.target.closest(EXCLUDE))) {
            this.tapAt = { x: e.clientX, y: e.clientY, time: performance.now() };
            const laser = this.world.laser;
            if (laser) laser.tap(this.roomRay(e.clientX, e.clientY, this.ray));
            this.experience.requestRender();
        }
    }

    onKey(e) {
        if (e.key === "Escape") this.closeBubbles();
        // The easter egg listens to keys typed outside form fields.
        if (e.target && e.target.closest && e.target.closest("input, textarea, [contenteditable]")) return;
        if (e.key.length > 12) return;
        this.typed = ((this.typed || "") + e.key.toLowerCase()).slice(-80);
        if (SECRETS.some((s) => this.typed.endsWith(s))) {
            this.typed = "";
            this.rain();
        }
    }

    // ---- keyboard buttons ----
    // A transparent button over a target, for keyboard and screen reader users. Mouse
    // and touch go through it to the canvas click test (pointer-events: none).
    keyButton(label, action) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "poke-target";
        btn.setAttribute("aria-label", label);
        btn.hidden = true;
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            action();
        });
        // After the rail in the tab order (in the order the targets are listed).
        const after = this.lastKey || document.querySelector(".jump-nav");
        if (after && after.parentNode === this.page) after.after(btn);
        else this.page.appendChild(btn);
        this.lastKey = btn;
        return btn;
    }

    closeBubbles() {
        clearInterval(this.typing);
        [this.guyBubble, this.catBubble, this.infoBubble].forEach((el) => el.classList.remove("is-visible"));
    }

    // Size and place each button over its target on screen; hide it when the target is
    // off screen or a panel covers it.
    updateKeys() {
        this.proxies();
        const now = performance.now();
        const checkCover = !this.lastCover || now - this.lastCover > COVER_CHECK_MS;
        if (checkCover) this.lastCover = now;
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.targets.forEach((t) => {
            const btn = t.button;
            if (!btn) return;
            const mesh = t.meshes()[0];
            if (!t.ready() || !mesh || !this.visibleInScene(mesh)) {
                if (!btn.hidden) btn.hidden = true;
                return;
            }
            mesh.updateWorldMatrix(true, false);
            const rect = this.screenRect(mesh);
            const onScreen = rect && rect.x1 > 0 && rect.y1 > 0 && rect.x0 < w && rect.y0 < h;
            if (checkCover) {
                let visible = onScreen;
                if (visible) {
                    const cx = THREE.MathUtils.clamp((rect.x0 + rect.x1) / 2, 1, w - 1);
                    const cy = THREE.MathUtils.clamp((rect.y0 + rect.y1) / 2, 1, h - 1);
                    const el = document.elementFromPoint(cx, cy);
                    visible = !(el && el.closest && el.closest(".section, .preloader:not(.hidden)"));
                }
                if (btn.hidden === visible) {
                    if (!visible && document.activeElement === btn) btn.blur();
                    btn.hidden = !visible;
                }
                const label = t.label();
                if (btn.getAttribute("aria-label") !== label) btn.setAttribute("aria-label", label);
            }
            if (!btn.hidden && rect) {
                const pad = 6;
                btn.style.transform = `translate(${(rect.x0 - pad).toFixed(1)}px, ${(rect.y0 - pad).toFixed(1)}px)`;
                btn.style.width = `${(rect.x1 - rect.x0 + pad * 2).toFixed(1)}px`;
                btn.style.height = `${(rect.y1 - rect.y0 + pad * 2).toFixed(1)}px`;
            }
        });
    }

    // Screen-space bounds of a mesh.
    screenRect(mesh) {
        const g = mesh.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const { min, max } = g.boundingBox;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < 8; i++) {
            this.tmp.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)
                .applyMatrix4(mesh.matrixWorld).project(this.camera);
            const x = (this.tmp.x + 1) / 2 * window.innerWidth;
            const y = (1 - this.tmp.y) / 2 * window.innerHeight;
            x0 = Math.min(x0, x); x1 = Math.max(x1, x);
            y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        return { x0, y0, x1, y1 };
    }

    // ---- bubbles ----
    bubble(className, lift) {
        const el = document.createElement("div");
        el.className = className;
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        el.lift = lift;
        this.page.appendChild(el);
        return el;
    }

    // Type a line out a letter at a time, into a talk bubble (with a soft blip per
    // syllable when sound is on).
    type(text, el = this.guyBubble, name = "Pandu") {
        clearInterval(el === this.guyBubble ? this.typing : this.typingInfo);
        el.innerHTML = '<span class="speech-name"></span><span class="speech-text"></span>';
        el.querySelector(".speech-name").textContent = name;
        const out = el.querySelector(".speech-text");
        const chars = Array.from(text);
        if (this.reduce) {
            out.textContent = text;
            this.hideLater(el, 6500);
            return;
        }
        const sound = this.experience.sound;
        let n = 0;
        const timer = setInterval(() => {
            n++;
            out.textContent = chars.slice(0, n).join("");
            if (sound && n % 3 === 1 && /[a-z]/i.test(chars[n - 1] || "")) sound.play("blip", { pitch: name === "Pandu" ? 1 : 1.3 });
            if (n >= chars.length) {
                clearInterval(timer);
                this.hideLater(el, 5500);
            }
        }, 26);
        if (el === this.guyBubble) this.typing = timer;
        else this.typingInfo = timer;
    }

    // anchor: anything with headPosition(target) (world space).
    show(el, anchor, hideAfter) {
        el.owner = anchor;
        el.shownAt = this.scrollY();
        el.classList.add("is-visible");
        this.place(el);
        if (hideAfter) this.hideLater(el, hideAfter);
        else clearTimeout(el.hideTimer);
    }

    hideLater(el, ms) {
        clearTimeout(el.hideTimer);
        el.hideTimer = setTimeout(() => el.classList.remove("is-visible"), ms);
    }

    alert(el, anchor) {
        el.classList.remove("is-popping");
        void el.offsetWidth;
        el.classList.add("is-popping");
        this.show(el, anchor, 1300);
    }

    place(el) {
        const owner = el.owner;
        if (!owner || !owner.headPosition) return;
        const p = owner.headPosition(this.tmp);
        p.y += (el.lift || 0) * this.room.actualRoom.scale.x;
        p.project(this.camera);
        const x = (p.x + 1) / 2 * window.innerWidth;
        const y = (1 - p.y) / 2 * window.innerHeight;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }

    // A fixed point in the room as a bubble anchor.
    anchorAt(getWorld) {
        return { headPosition: (target) => getWorld(target) };
    }

    scrollY() {
        const c = this.experience.controls;
        return c && c.scroll ? c.scroll.y : window.scrollY;
    }

    // ---- actions ----
    pokeCat() {
        const cat = this.world.cat;
        if (!cat || !cat.ready) return;
        const sound = this.experience.sound;
        if (cat.wake()) {
            this.alert(this.catAlert, cat);
            if (sound) sound.play("mrrp");
            return;
        }
        cat.poke();
        this.show(this.catBubble, cat, 2600);
        // Restart the hearts' float.
        this.catBubble.classList.remove("is-popping");
        void this.catBubble.offsetWidth;
        this.catBubble.classList.add("is-popping");
        if (sound) {
            sound.play("purr");
            sound.play("meow", { delay: 0.25 });
        }
        // Five pets in quick succession: the easter egg.
        const now = performance.now();
        this.pets = (this.pets || []).filter((t) => now - t < 3500);
        this.pets.push(now);
        if (this.pets.length >= 5) {
            this.pets = [];
            this.rain();
        }
    }

    pokeGuy() {
        const guy = this.world.guy;
        if (!guy || !guy.ready) return;
        const mood = guy.poke();
        if (mood === "woken") {
            this.alert(this.guyAlert, guy);
            this.say("woken");
            return;
        }
        const night = guy.night && guy.night();
        this.say(mood === "lying" ? "lying" : mood === "busy" ? "busy" : night ? "night" : "here");
    }

    say(key) {
        const lines = this.experience.i18n.lines(key);
        const i = this.lineIndex[key] || 0;
        this.lineIndex[key] = i + 1;
        this.type(lines[i % lines.length]);
        this.show(this.guyBubble, this.world.guy, 0);
    }

    toggleLamp() {
        this.room.toggleDeskLamp();
        const sound = this.experience.sound;
        if (sound) sound.play("click");
        this.experience.requestRender();
    }

    toggleRadio() {
        const sound = this.experience.sound;
        sound.toggleMusic();
        this.room.wobble(this.world.radio.group);
    }

    switchSky() {
        this.experience.theme.toggleButton.click();
        const sound = this.experience.sound;
        if (sound) sound.play("chime");
    }

    tellTime() {
        const room = this.room;
        const wib = new Date(Date.now() + 7 * 3600 * 1000).getUTCHours();
        const i18n = this.experience.i18n;
        const doing = i18n.t(wib < 6 ? "clock.asleep" : wib < 9 ? "clock.breakfast" : wib < 18 ? "clock.work" : wib < 22 ? "clock.side" : "clock.blender");
        this.type(i18n.t("clock.line", { time: room.clockTime(), doing }), this.infoBubble, i18n.t("name.clock"));
        this.show(this.infoBubble, this.anchorAt((t) => room.clockFace.getWorldPosition(t)), 0);
        const sound = this.experience.sound;
        if (sound) sound.play("click");
    }

    openProjects() {
        const screen = this.world.pcScreen;
        if (!screen) return;
        // Big landscape screen: fly in and show the work list on the monitor itself
        // (data/cases.js). It cancels the event when it does.
        const onMonitor = new CustomEvent("room:work-on-screen", { cancelable: true });
        if (!window.dispatchEvent(onMonitor)) {
            this.closeBubbles();
            const sound = this.experience.sound;
            if (sound) { sound.play("click"); sound.play("whoosh", { delay: 0.15 }); }
            return;
        }
        const titles = [...document.querySelectorAll("#projects .card-title")].map((el) => el.textContent.trim()).filter(Boolean);
        screen.showProjects(titles.length ? titles : ["Selected work"], 6);
        const sound = this.experience.sound;
        if (sound) sound.play("click");
        const mesh = screen.mesh;
        this.type(this.experience.i18n.lines("projects")[0], this.infoBubble, "Pandu");
        this.show(this.infoBubble, this.anchorAt((t) => mesh.getWorldPosition(t)), 0);
        clearTimeout(this.projectJump);
        this.projectJump = setTimeout(() => {
            const nav = this.experience.controls && this.experience.controls.navigation;
            if (nav) nav.jumpTo("work-selected");
        }, 1900);
    }

    // Off to "3D renders": the camera moves in on the frames and scrolling hangs each
    // render in them (RenderFrames.js). Already there: nothing to do.
    openRenders() {
        const controls = this.experience.controls;
        if (!controls || (controls.renderFrames && controls.renderFrames.active)) return;
        this.closeBubbles();
        const sound = this.experience.sound;
        if (sound) sound.play("click");
        if (controls.navigation) controls.navigation.jumpTo("work-renders");
    }

    sendLetter() {
        this.room.wobble(this.room.roomChildren.mailbox);
        this.letter.send();
        const sound = this.experience.sound;
        if (sound) sound.play("whoosh", { delay: 0.1 });
    }

    shoo(mesh) {
        const bird = mesh && mesh.userData.bird;
        if (!bird || !this.world.birds.shoo(bird)) return;
        const sound = this.experience.sound;
        if (sound) {
            sound.play("chirp");
            sound.play("flutter", { delay: 0.05 });
        }
    }

    rain() {
        const cat = this.world.cat;
        if (!cat || !cat.ready || !this.kittens.start()) return;
        cat.poke();
        this.type(this.experience.i18n.t("meow"), this.infoBubble, this.experience.i18n.t("name.cat"));
        this.show(this.infoBubble, this.anchorAt((t) => cat.headPosition(t).setY(t.y + 0.25 * this.room.actualRoom.scale.x)), 0);
    }

    // ---- dozing off ----
    watchIdle() {
        this.lastInput = performance.now();
        const poke = () => {
            this.lastInput = performance.now();
            if (this.asleep) this.wakeAll();
        };
        ["pointermove", "pointerdown", "wheel", "keydown", "touchstart", "scroll"].forEach((type) => {
            window.addEventListener(type, poke, { passive: true, capture: true });
        });
    }

    sleepAll() {
        const { guy, cat } = this.world;
        if (!guy || !cat || !guy.ready || !cat.ready) return;
        this.asleep = true;
        guy.sleep();
        cat.sleep();
        this.closeBubbles();
    }

    wakeAll() {
        this.asleep = false;
        const { guy, cat } = this.world;
        const sound = this.experience.sound;
        if (guy && guy.wake()) this.alert(this.guyAlert, guy);
        if (cat && cat.wake()) {
            this.alert(this.catAlert, cat);
            if (sound) sound.play("mrrp");
        }
    }

    // ---- the section on screen ----
    onSection(section) {
        const { guy } = this.world;
        if (section === "about" && !this.greeted && guy && guy.ready && guy.onScreen() && !guy.sleeping) {
            this.greeted = true;
            // A wave hello, the first time the About panel comes up.
            setTimeout(() => {
                if (guy.poke() !== "woken") this.say("about");
            }, 700);
        }
        if (section === "experience" && guy) guy.toDesk();
        if (section === "contact") {
            clearTimeout(this.peekTimer);
            this.peekTimer = setTimeout(() => {
                this.room.wobble(this.room.roomChildren.mailbox);
                this.letter.peek();
            }, 1400);
        }
    }

    // Every frame, from World.update.
    tick() {
        const now = performance.now();
        const dt = Math.min(this.experience.time.delta / 1000, 0.05);
        this.updateKeys();
        const laser = this.world.laser;
        if (laser) laser.update(dt, now);
        this.kittens.update(dt);

        // The room moves under a still cursor when the page scrolls.
        const y = this.scrollY();
        if (this.pointer && y !== this.lastScroll) this.queueHover();
        this.lastScroll = y;

        const nav = this.experience.controls && this.experience.controls.navigation;
        const section = nav && nav.last.section;
        if (section && section !== this.section) {
            this.section = section;
            this.onSection(section);
        }

        if (!this.asleep && now - this.lastInput > IDLE_MS && document.visibilityState === "visible") this.sleepAll();

        const { guy, cat, radio } = this.world;
        const music = this.experience.sound && this.experience.sound.music;
        this.toggle(this.notes, radio && radio.ready && music && music.playing && this.coverFree(radio), radio);
        this.toggle(this.guyZzz, guy && guy.dozing(), guy);
        this.toggle(this.catZzz, cat && cat.sleeping && cat.pose === "lie" && cat.weights && cat.weights.lie > 0.8, cat);

        [this.guyBubble, this.catBubble, this.infoBubble, this.guyAlert, this.catAlert].forEach((el) => {
            if (!el.classList.contains("is-visible")) return;
            if (Math.abs(y - el.shownAt) > SCROLL_HIDE) {
                el.classList.remove("is-visible");
                return;
            }
            this.place(el);
        });
        [this.guyZzz, this.catZzz, this.notes].forEach((el) => {
            if (el.classList.contains("is-visible")) this.place(el);
        });
    }

    // Is a target's spot on screen and not under a panel? (Checked a few times a second.)
    coverFree(owner) {
        const now = performance.now();
        if (owner._coverAt && now - owner._coverAt < COVER_CHECK_MS) return owner._cover;
        owner._coverAt = now;
        const p = owner.headPosition(this.tmp).project(this.camera);
        const x = (p.x + 1) / 2 * window.innerWidth;
        const y = (1 - p.y) / 2 * window.innerHeight;
        let free = x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight;
        if (free) {
            const el = document.elementFromPoint(x, y);
            free = !(el && el.closest && el.closest(".section, .preloader:not(.hidden)"));
        }
        owner._cover = free;
        return free;
    }

    toggle(el, on, owner) {
        if (!!on === el.classList.contains("is-visible")) return;
        if (on) {
            el.owner = owner;
            el.classList.add("is-visible");
        } else el.classList.remove("is-visible");
    }
}
