import * as THREE from "three";
import GSAP from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger.js";
import Experience from "../Experience.js";

// The "3D renders" part of Work has no gallery of its own. As it scrolls in, the Work
// panel turns see-through and the camera moves in on the wall frames; every scroll step
// then hangs the next render in a frame (landscape in the pink one, portrait in the blue
// one) and the camera turns to that frame. Scrolling out gives the panel, the camera and
// the frames' looping videos back. The camera turns to face the frame head-on
// (Controls.applyFocus), and each swap cross-fades to the next picture.
const TEXTURE_WIDTH = 1024; // the frames are a few hundred px on screen
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default class RenderFrames {
    constructor(controls) {
        this.controls = controls;
        this.experience = new Experience();
        // A language change rewrites the caption in place (the figure's data was swapped).
        this.experience.i18n.on("change", () => {
            if (this.focused) {
                const [, title, kind] = this.captionParts;
                title.textContent = this.focused.dataset.title;
                kind.textContent = this.focused.dataset.kind;
                const last = Number(this.focused.dataset.index) === this.figures.length;
                this.hintText.textContent = this.experience.i18n.t(last ? "renders.last" : "renders.next");
            }
        });
        this.renderer = this.experience.renderer.renderer;
        const frames = this.experience.world.room.frames || {};
        this.slots = {};
        ["wide", "tall"].forEach((kind) => {
            const frame = frames[kind];
            if (!frame) return;
            const material = frame.mesh.material;
            this.slots[kind] = { mesh: frame.mesh, material, aspect: frame.aspect, video: material.map, current: material.map, tl: null };
        });
        this.figures = [...document.querySelectorAll(".renders .render")];
        if (!this.figures.length || !Object.keys(this.slots).length) return;

        this.cache = new Map(); // figure -> Promise<Texture>
        this.active = false;
        this.panel = this.figures[0].closest(".section");
        this.setCaption();
        this.setTriggers();
    }

    setCaption() {
        this.caption = document.createElement("div");
        this.caption.className = "render-now";
        this.caption.setAttribute("aria-hidden", "true"); // the figcaptions carry the text
        this.caption.innerHTML = `<span class="render-now-count"></span><span class="render-now-title"></span><span class="render-now-kind"></span>`
            + `<span class="render-now-hint"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 5v13m-6-6 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span></span>`;
        document.body.appendChild(this.caption);
        this.captionParts = [...this.caption.children];
        this.hintText = this.caption.querySelector(".render-now-hint > span");
    }

    // 0 = normal page, 1 = panel see-through and the camera on the frame.
    onFocus() {
        const amount = GSAP.utils.clamp(0, 1, this.controls.focus.inP - this.controls.focus.outP);
        if (amount > 0) {
            // Scrubbed every frame, so no colour transition lagging behind it.
            this.panel.style.transition = "color 0.5s";
            this.panel.style.backgroundColor =
                `color-mix(in srgb, var(--color-background) ${((1 - amount) * 100).toFixed(1)}%, transparent)`;
        } else {
            this.panel.style.backgroundColor = "";
            this.panel.style.transition = "";
        }
        this.caption.classList.toggle("is-visible", amount > 0.85);
        this.controls.applyPose();
    }

    kindOf(figure) {
        return figure.classList.contains("tall") ? "tall" : "wide";
    }

    setTriggers() {
        const scrub = reduceMotion ? true : 1;
        // In: while the steps' top rises from 25% to just above the screen, so the heading
        // above has scrolled away before the panel thins out, and the first render is
        // still the one crossing the middle when the camera arrives. Out: while their bottom rises
        // from just below the screen to 75%, so the next heading arrives over a panel that
        // is solid again. Navigation lands "3D renders" jumps at the end of the In range.
        GSAP.to(this.controls.focus, {
            inP: 1,
            ease: "sine.inOut",
            onUpdate: () => this.onFocus(),
            scrollTrigger: { trigger: ".renders", start: "top 25%", end: "top -5%", scrub },
        });
        GSAP.to(this.controls.focus, {
            outP: 1,
            ease: "sine.inOut",
            onUpdate: () => this.onFocus(),
            scrollTrigger: { trigger: ".renders", start: "bottom 110%", end: "bottom 75%", scrub },
        });
        // The steps as a whole: entering puts the first render of each kind up, leaving
        // (either way) restores the videos.
        ScrollTrigger.create({
            trigger: ".renders",
            start: "top 70%",
            end: "bottom 60%",
            onToggle: (self) => (self.isActive ? this.enter() : this.leave()),
        });
        // Each render takes its frame while it crosses the middle of the screen (one at
        // a time: the steps are taller than the gap between these lines).
        this.figures.forEach((figure) => {
            ScrollTrigger.create({
                trigger: figure,
                start: "top 50%",
                end: "bottom 50%",
                onToggle: (self) => { if (self.isActive) this.show(figure); },
            });
        });
        // Start decoding a screen ahead, so the first swap is not waiting on the network.
        ScrollTrigger.create({
            trigger: ".renders",
            start: "top bottom+=100%",
            once: true,
            onEnter: () => this.figures.slice(0, 4).forEach((f) => this.texture(f)),
        });
    }

    enter() {
        this.active = true;
        // Coming back up from below lands on the last steps, not the first: hang the
        // render of each kind that was last passed, and frame the current one.
        const line = window.innerHeight * 0.5;
        const passed = this.figures.filter((f) => f.getBoundingClientRect().top <= line);
        const current = passed[passed.length - 1] || this.figures[0];
        ["wide", "tall"].forEach((kind) => {
            const ofKind = (list) => list.filter((f) => this.kindOf(f) === kind);
            const f = ofKind(passed).pop() || ofKind(this.figures)[0];
            if (f) this.show(f, false);
        });
        this.focusOn(current);
    }

    leave() {
        this.active = false;
        Object.values(this.slots).forEach((slot) => this.swap(slot, slot.video));
    }

    // Point the camera (and the caption) at this render's frame.
    focusOn(figure) {
        this.focused = figure;
        this.controls.setFocusKind(this.kindOf(figure));
        const [count, title, kind] = this.captionParts;
        count.textContent = `${String(figure.dataset.index).padStart(2, "0")} / ${String(this.figures.length).padStart(2, "0")}`;
        title.textContent = figure.dataset.title;
        kind.textContent = figure.dataset.kind;
        // The page looks finished while the camera is on the wall; say what scrolling does.
        const last = Number(figure.dataset.index) === this.figures.length;
        this.hintText.textContent = this.experience.i18n.t(last ? "renders.last" : "renders.next");
    }

    show(figure, focus = true) {
        if (!this.active) return;
        if (focus) this.focusOn(figure);
        // Decode the next one ahead of time.
        const next = this.figures[this.figures.indexOf(figure) + 1];
        if (next) this.texture(next);
        const slot = this.slots[this.kindOf(figure)];
        if (!slot) return;
        slot.wanted = figure;
        this.texture(figure).then((texture) => {
            // Scrolled on (or out) while it was loading: a later call owns the frame.
            if (!this.active || slot.wanted !== figure || !texture) return;
            this.fit(texture, slot.aspect);
            this.swap(slot, texture);
        });
    }

    // The gallery <img> is already loading or loaded; scale it down onto a canvas once.
    texture(figure) {
        if (this.cache.has(figure)) return this.cache.get(figure);
        const img = figure.querySelector("img");
        img.loading = "eager";
        const promise = (img.complete && img.naturalWidth ? Promise.resolve() : img.decode())
            .then(() => {
                const w = Math.min(TEXTURE_WIDTH, img.naturalWidth);
                const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d");
                ctx.imageSmoothingQuality = "high";
                ctx.drawImage(img, 0, 0, w, h);
                const texture = new THREE.CanvasTexture(canvas);
                texture.colorSpace = THREE.SRGBColorSpace;
                // The frame meshes' UVs come from the GLB (glTF convention: v runs down).
                texture.flipY = false;
                texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
                return texture;
            })
            .catch(() => null);
        this.cache.set(figure, promise);
        return promise;
    }

    // Cover-fit: crop the image to the frame's aspect, centred.
    fit(texture, frameAspect) {
        const { width, height } = texture.image;
        const aspect = width / height;
        texture.repeat.set(1, 1);
        texture.offset.set(0, 0);
        if (aspect > frameAspect) {
            texture.repeat.x = frameAspect / aspect;
            texture.offset.x = (1 - texture.repeat.x) / 2;
        } else {
            texture.repeat.y = aspect / frameAspect;
            texture.offset.y = (1 - texture.repeat.y) / 2;
        }
    }

    // Cross-fade to the new picture: a copy of the picture's plane, drawn just over it,
    // fades in with the new image; then the picture itself takes it and the copy hides.
    swap(slot, texture) {
        if (slot.current === texture) return;
        slot.current = texture;
        const { material } = slot;
        const render = () => this.experience.requestRender();
        const setMap = (mat, tex) => {
            // Video textures decode sRGB in the shader, stills in hardware; the program
            // has to be rebuilt when switching between them or stills come out ~2x dark.
            if (!mat.map || mat.map.isVideoTexture !== tex.isVideoTexture) mat.needsUpdate = true;
            mat.map = tex;
        };
        const play = () => {
            if (!texture.isVideoTexture) return;
            const video = texture.image;
            const playing = video.paused ? video.play() : null;
            if (playing && playing.catch) playing.catch(() => {});
        };
        if (slot.tl) slot.tl.kill();
        if (reduceMotion) {
            setMap(material, texture);
            material.color.setScalar(1);
            play();
            render();
            return;
        }
        if (!slot.over) {
            slot.over = new THREE.Mesh(slot.mesh.geometry, new THREE.MeshBasicMaterial({
                transparent: true,
                opacity: 0,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -2,
                polygonOffsetUnits: -4,
            }));
            slot.over.renderOrder = 1;
            slot.mesh.add(slot.over);
        }
        const over = slot.over;
        setMap(over.material, texture);
        over.material.opacity = 0;
        over.visible = true;
        material.color.setScalar(1);
        play();
        slot.tl = GSAP.to(over.material, {
            opacity: 1,
            duration: 0.5,
            ease: "power2.inOut",
            onUpdate: render,
            onComplete: () => {
                setMap(material, texture);
                over.visible = false;
                over.material.opacity = 0;
                render();
            },
        });
    }
}
