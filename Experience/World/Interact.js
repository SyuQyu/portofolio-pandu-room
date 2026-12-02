import * as THREE from "three";

// Clicking the cat or the room's owner.
//
// The cat sits down on the spot, pleased, and a little bubble of hearts pops up over
// its head. The owner waves (seated or standing) and a speech bubble types out a hello;
// clicking him again moves on to the next line.
//
// Clicks are tested against invisible boxes that ride along with each of them (larger
// than the models, so they are easy to hit, and far cheaper to test than skinned
// meshes). Clicks on the page itself (links, buttons, the panels, the rail) are left
// alone. The bubbles are HTML pinned over the heads every frame, so the text is crisp.
const LINES = {
    here: [
        "Hi, I'm Pandu! 👋 Thanks for stopping by my portfolio. Scroll down to see what I've been building.",
        "I build web apps by day and 3D worlds in Blender and Roblox by night.",
        "The cat runs this room. I just work here. 🐈",
        "Like what you see? My contact details are at the bottom. Let's build something!",
    ],
    night: [
        "Hi, I'm Pandu! 👋 Still up, as you can see. Thanks for visiting my portfolio!",
        "Night is when the 3D renders happen. Scroll down to see a few.",
        "Okay, okay, I'll go to bed soon. 😄",
    ],
    lying: [
        "Oh, hi! 😴 Just resting my eyes. Thanks for visiting. Have a look around!",
        "Five more minutes... the portfolio is all yours. 💤",
    ],
    busy: [
        "Hi! 👋 Thanks for dropping by my portfolio!",
        "Busy busy. Scroll on, there's more below!",
    ],
};
const HEART = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.1C1.4 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.6 0 5.8 3.5 4.5 6.9-1.8 4.5-9.3 9.1-9.3 9.1z" fill="currentColor"/></svg>';
const EXCLUDE = "a, button, input, .section, .jump-nav, .toggle-bar, .mini-view, .render-now, .speech";
const SCROLL_HIDE = 160; // px of scrolling after which an open bubble closes

export default class Interact {
    constructor(world) {
        this.world = world;
        this.experience = world.experience;
        this.camera = this.experience.camera.orthographicCamera;
        this.raycaster = new THREE.Raycaster();
        this.ndc = new THREE.Vector2();
        this.tmp = new THREE.Vector3();
        this.page = document.querySelector(".page");
        this.lineIndex = {};

        this.guyBubble = this.bubble("speech speech-talk");
        this.catBubble = this.bubble("speech speech-emote");
        this.catBubble.innerHTML = `<span class="emote-heart">${HEART}</span><span class="emote-heart">${HEART}</span><span class="emote-heart">${HEART}</span>`;

        window.addEventListener("click", (e) => this.onClick(e));
        if (window.matchMedia("(hover: hover)").matches) {
            window.addEventListener("pointermove", (e) => {
                this.pointer = e;
                if (!this.hoverQueued) {
                    this.hoverQueued = true;
                    requestAnimationFrame(() => this.onHover());
                }
            }, { passive: true });
        }
    }

    bubble(className) {
        const el = document.createElement("div");
        el.className = className;
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        this.page.appendChild(el);
        return el;
    }

    // Invisible hit boxes, made once the models have loaded.
    proxies() {
        const hidden = new THREE.MeshBasicMaterial({ visible: false });
        const cat = this.world.cat;
        const guy = this.world.guy;
        if (cat && cat.root && !this.catBox) {
            this.catBox = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.36), hidden);
            this.catBox.position.y = 0.3;
            cat.root.add(this.catBox);
        }
        if (guy && guy.body && !this.guyBox) {
            this.guyBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 0.65), hidden);
            this.guyBox.position.y = 1.2;
            guy.body.add(this.guyBox);
        }
        return [this.catBox, this.guyBox].filter(Boolean);
    }

    hit(e) {
        if (e.target && e.target.closest && e.target.closest(EXCLUDE)) return null;
        const boxes = this.proxies();
        if (!boxes.length) return null;
        // A box made just now has no world matrix yet.
        boxes.forEach((b) => b.updateWorldMatrix(true, false));
        this.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        const hits = this.raycaster.intersectObjects(boxes, false);
        if (!hits.length) return null;
        return hits[0].object === this.catBox ? "cat" : "guy";
    }

    onHover() {
        this.hoverQueued = false;
        const who = this.pointer ? this.hit(this.pointer) : null;
        const cursor = who ? "pointer" : "";
        if (document.body.style.cursor !== cursor) document.body.style.cursor = cursor;
    }

    onClick(e) {
        const who = this.hit(e);
        if (who === "cat") this.pokeCat();
        else if (who === "guy") this.pokeGuy();
    }

    scrollY() {
        const c = this.experience.controls;
        return c && c.asscroll ? c.asscroll.currentPos : window.scrollY;
    }

    pokeCat() {
        const cat = this.world.cat;
        if (!cat || !cat.ready) return;
        cat.poke();
        this.show(this.catBubble, cat, 2600);
        // Restart the hearts' float.
        this.catBubble.classList.remove("is-popping");
        void this.catBubble.offsetWidth;
        this.catBubble.classList.add("is-popping");
    }

    pokeGuy() {
        const guy = this.world.guy;
        if (!guy || !guy.ready) return;
        const mood = guy.poke();
        const night = guy.night && guy.night();
        const key = mood === "lying" ? "lying" : mood === "busy" ? "busy" : night ? "night" : "here";
        const lines = LINES[key];
        const i = this.lineIndex[key] || 0;
        this.lineIndex[key] = i + 1;
        this.type(lines[i % lines.length]);
        this.show(this.guyBubble, guy, 0);
    }

    // Type the line out a letter at a time.
    type(text) {
        clearInterval(this.typing);
        const el = this.guyBubble;
        el.innerHTML = '<span class="speech-name">Pandu</span><span class="speech-text"></span>';
        const out = el.querySelector(".speech-text");
        const chars = Array.from(text);
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) {
            out.textContent = text;
            this.hideLater(this.guyBubble, 6500);
            return;
        }
        let n = 0;
        this.typing = setInterval(() => {
            n++;
            out.textContent = chars.slice(0, n).join("");
            if (n >= chars.length) {
                clearInterval(this.typing);
                this.hideLater(this.guyBubble, 5500);
            }
        }, 26);
    }

    show(el, owner, hideAfter) {
        el.owner = owner;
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

    // Pin the open bubbles over the heads (every frame, from Experience.update).
    tick() {
        [this.guyBubble, this.catBubble].forEach((el) => {
            if (!el.classList.contains("is-visible")) return;
            if (Math.abs(this.scrollY() - el.shownAt) > SCROLL_HIDE) {
                el.classList.remove("is-visible");
                return;
            }
            this.place(el);
        });
    }

    place(el) {
        const owner = el.owner;
        if (!owner || !owner.headPosition) return;
        const p = owner.headPosition(this.tmp);
        const lift = (owner === this.world.guy ? 0.42 : 0.22) * this.world.room.actualRoom.scale.x;
        p.y += lift;
        p.project(this.camera);
        const x = (p.x + 1) / 2 * window.innerWidth;
        const y = (1 - p.y) / 2 * window.innerHeight;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
}
