import * as THREE from "three";
import { frameSlot } from "../Utils/RenderScheduler.js";

// While the room's owner sits at the desk, the left monitor stops playing its video and
// shows a browser instead: he types a search, it loads, he reads the results, then the
// next search. When he leaves the desk the video comes back.
//
// The page is drawn on a 640x360 canvas (the video's size) and uploaded only when it
// changes (a typed letter, the caret, the loading bar), on the scheduler's 30 Hz slots. The search engine is made up
// ("seek"), so is every result.
const W = 640;
const H = 360;
const QUERIES = [
    "how to center a div",
    "three.js shadow acne fix",
    "blender low poly cat rig",
    "resep nasi goreng kampung",
    "roblox studio lighting tips",
    "gsap scrolltrigger refresh",
    "vite chunk size warning",
    "postgis nearest neighbour query",
    "cara bikin kopi susu gula aren",
    "next.js server actions example",
    "remote frontend jobs asia",
    "jadwal krl bekasi",
];
const DOMAINS = ["devnotes.io", "forum.dev", "docs.example", "blog.build", "qna.site"];
const C = {
    chrome: "#262a33", dot: ["#e5737f", "#e8c26a", "#7ad0ac"], page: "#f3f0e8", url: "#e3ddd1",
    text: "#3a3d46", muted: "#8a8478", link: "#3f63a8", green: "#4f8a68", bar: "#d9d2c4",
    logo: ["#3f63a8", "#e5737f", "#e0b43a", "#6fb99a"], box: "#fbf9f4", line: "#cbc4b6",
};

const rand = (a, b) => a + Math.random() * (b - a);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default class PcScreen {
    constructor(experience, mesh) {
        this.experience = experience;
        this.mesh = mesh;
        this.video = mesh.material.map;
        this.canvas = document.createElement("canvas");
        this.canvas.width = W;
        this.canvas.height = H;
        this.ctx = this.canvas.getContext("2d");
        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.colorSpace = THREE.SRGBColorSpace;
        this.texture.flipY = this.video.flipY;
        // The screen's UVs run upside down (the videos are stored turned to match).
        this.texture.center.set(0.5, 0.5);
        this.texture.rotation = Math.PI;
        this.on = false;
        this.queryIndex = Math.floor(Math.random() * QUERIES.length);
    }

    setActive(on) {
        if (on === this.on) return;
        this.on = on;
        const material = this.mesh.material;
        // Video textures decode sRGB in the shader, canvases in hardware: rebuild.
        material.map = on ? this.texture : this.video;
        material.needsUpdate = true;
        if (on) this.start(); // a fresh search each time he sits down
        this.experience.requestRender();
    }

    start() {
        this.phase = "home";
        this.query = QUERIES[this.queryIndex++ % QUERIES.length];
        this.typed = 0;
        this.until = this.now() + rand(0.8, 1.6);
        this.results = DOMAINS.slice().sort(() => Math.random() - 0.5).slice(0, 3).map((d, i) => ({
            domain: d,
            title: [`${cap(this.query)}: a complete guide`, `Solved: ${this.query}`, `${cap(this.query)} (2026)`][i],
            bars: [rand(0.55, 0.95), rand(0.35, 0.8)],
        }));
        this.draw();
    }

    now() {
        return (this.experience.frameTime || performance.now()) / 1000;
    }

    // Clicked (Interact.js): the browser opens the owner's own work list for a while.
    showProjects(titles, seconds = 7) {
        this.showUntil = this.now() + seconds;
        this.projects = titles.slice(0, 4);
        if (!this.on) this.setActive(true);
        this.phase = "projects";
        this.draw();
    }

    // Is the work list up (so the screen stays on even with nobody at the desk)?
    showing() {
        return this.phase === "projects" && this.now() < this.showUntil;
    }

    // reading: he is leaning back, so no typing; the page just stays.
    update(reading) {
        if (!this.on) return;
        if (this.phase === "projects") {
            if (!this.showing()) this.start();
            return;
        }
        // Change the page only on the scheduler's 30 Hz slots, the frames that redraw
        // the videos anyway, so typing costs no renders of its own.
        const slot = frameSlot(this.experience.frameTime || performance.now());
        if (slot === this.slot) return;
        this.slot = slot;
        const t = this.now();
        let dirty = false;
        if (this.phase === "home" && t > this.until && !reading) {
            this.phase = "typing";
            this.until = t;
        }
        if (this.phase === "typing" && t > this.until && !reading) {
            this.typed++;
            this.until = t + rand(0.07, 0.19);
            dirty = true;
            if (this.typed >= this.query.length) {
                this.phase = "loading";
                this.loadStart = t;
                this.until = t + rand(0.5, 0.9);
            }
        }
        if (this.phase === "loading") {
            dirty = true;
            if (t > this.until) {
                this.phase = "results";
                this.until = t + rand(6, 10);
            }
        }
        if (this.phase === "results" && t > this.until && !reading) {
            this.start();
            return;
        }
        // Caret blink while typing or waiting to type.
        const caret = Math.floor(t * 2) % 2 === 0;
        if ((this.phase === "home" || this.phase === "typing") && caret !== this.caret) {
            this.caret = caret;
            dirty = true;
        }
        if (dirty) this.draw();
    }

    draw() {
        const g = this.ctx;
        const t = this.now();
        const q = this.query.slice(0, this.typed);
        g.fillStyle = C.page;
        g.fillRect(0, 0, W, H);
        // Window chrome: dots, a tab, the address bar.
        g.fillStyle = C.chrome;
        g.fillRect(0, 0, W, 36);
        C.dot.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(18 + i * 16, 18, 5, 0, Math.PI * 2); g.fill(); });
        g.fillStyle = C.page;
        this.round(g, 76, 8, 170, 28, 7);
        g.fill();
        g.fillStyle = C.text;
        g.font = "600 13px 'Mona Sans', system-ui, sans-serif";
        g.textBaseline = "middle";
        const tab = this.phase === "projects" ? this.experience.i18n.t("screen.title") : this.phase === "results" || this.phase === "loading" ? this.clip(g, this.query, 150) : "seek";
        g.fillText(tab, 88, 22);
        g.fillStyle = C.url;
        this.round(g, 12, 44, W - 24, 26, 13);
        g.fill();
        g.fillStyle = C.muted;
        g.font = "500 13px 'Mona Sans', system-ui, sans-serif";
        const url = this.phase === "projects" ? `${location.host}/#work-selected`
            : this.phase === "results" || this.phase === "loading" ? `seek.app/search?q=${this.query.replace(/ /g, "+")}` : "seek.app";
        g.fillText(this.clip(g, url, W - 60), 28, 57);
        if (this.phase === "loading") {
            g.fillStyle = C.link;
            const k = Math.min(1, (t - this.loadStart) / 0.8);
            g.fillRect(0, 72, W * (0.15 + 0.85 * k), 3);
        }

        if (this.phase === "projects") {
            this.drawProjects(g);
        } else if (this.phase === "results") {
            this.logo(g, 24, 104, 26);
            this.searchBox(g, 120, 88, 360, 32, this.query, false, 15);
            let y = 150;
            this.results.forEach((r) => {
                g.fillStyle = C.green;
                g.font = "500 12px 'Mona Sans', system-ui, sans-serif";
                g.fillText(r.domain, 120, y);
                g.fillStyle = C.link;
                g.font = "700 17px 'Mona Sans', system-ui, sans-serif";
                g.fillText(this.clip(g, r.title, 470), 120, y + 21);
                g.fillStyle = C.bar;
                g.fillRect(120, y + 36, 470 * r.bars[0], 7);
                g.fillRect(120, y + 48, 470 * r.bars[1], 7);
                y += 72;
            });
        } else {
            this.logo(g, W / 2, 150, 56, true);
            this.searchBox(g, 130, 192, 380, 42, q, this.caret && this.phase !== "loading", 18);
        }
        this.texture.needsUpdate = true;
        this.experience.requestRender();
    }

    // The owner's work list: a heading and a card per project.
    drawProjects(g) {
        g.fillStyle = C.text;
        g.font = "800 24px 'Hubot Sans', 'Mona Sans', system-ui, sans-serif";
        g.fillText(this.experience.i18n.t("screen.title"), 28, 104);
        const accents = ["#e5a1aa", "#7ad0ac", "#8395cd", "#e0b43a"];
        const w = (W - 28 * 2 - 16) / 2;
        this.projects.forEach((title, i) => {
            const x = 28 + (i % 2) * (w + 16);
            const y = 130 + Math.floor(i / 2) * 104;
            g.fillStyle = C.box;
            this.round(g, x, y, w, 88, 12);
            g.fill();
            g.strokeStyle = C.line;
            g.lineWidth = 1.5;
            g.stroke();
            g.fillStyle = accents[i % accents.length];
            this.round(g, x + 14, y + 14, 34, 34, 9);
            g.fill();
            g.fillStyle = C.text;
            g.font = "700 16px 'Mona Sans', system-ui, sans-serif";
            g.fillText(this.clip(g, title, w - 76), x + 60, y + 31);
            g.fillStyle = C.bar;
            g.fillRect(x + 14, y + 62, (w - 28) * 0.8, 6);
            g.fillRect(x + 14, y + 73, (w - 28) * 0.5, 6);
        });
    }

    logo(g, x, y, size, centred) {
        g.font = `800 ${size}px 'Hubot Sans', 'Mona Sans', system-ui, sans-serif`;
        const letters = "seek".split("");
        const widths = letters.map((l) => g.measureText(l).width);
        let cx = centred ? x - widths.reduce((a, b) => a + b, 0) / 2 : x;
        letters.forEach((l, i) => { g.fillStyle = C.logo[i]; g.fillText(l, cx, y); cx += widths[i]; });
    }

    searchBox(g, x, y, w, h, text, caret, size) {
        g.fillStyle = C.box;
        this.round(g, x, y, w, h, h / 2);
        g.fill();
        g.strokeStyle = C.line;
        g.lineWidth = 1.5;
        g.stroke();
        g.fillStyle = C.text;
        g.font = `500 ${size}px 'Mona Sans', system-ui, sans-serif`;
        const shown = this.clip(g, text, w - 40);
        g.fillText(shown, x + 18, y + h / 2 + 1);
        if (caret) {
            const cw = g.measureText(shown).width;
            g.fillRect(x + 20 + cw, y + h / 2 - size * 0.55, 2, size * 1.1);
        }
    }

    clip(g, s, max) {
        if (g.measureText(s).width <= max) return s;
        let out = s;
        while (out.length && g.measureText(out + "…").width > max) out = out.slice(0, -1);
        return out + "…";
    }

    round(g, x, y, w, h, r) {
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
    }
}
