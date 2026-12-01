import * as THREE from "three"
import GSAP from "gsap";

// Render on demand.
//
// The scene only changes through (a) object transforms, light and material values,
// (b) GSAP tweens (intro, scroll moves, theme switch uniforms), and (c) video frames.
// Each tick this compares a cheap snapshot of (a), checks whether any GSAP animation is
// running (b) and whether a video delivered a new frame (c). If nothing changed, the
// frame is skipped: the canvas keeps the last image, so nothing visibly changes.
//
// The shadow map only depends on (a) and (b); a frame that only carries a new video
// frame reuses the previous shadow map instead of re-rendering all casters into it.
//
// Anything that animates outside these three paths (e.g. a shader `time` uniform set
// by hand every frame) must call experience.requestRender() each frame it changes.
// Video-only refreshes happen on a shared 30 Hz clock: frame slots of 1/30 s. Other
// low-rate animation (the cat) steps on the same slots, so a frame that refreshes the
// videos also carries its movement instead of each costing a render of its own.
export const SLOT_MS = 1000 / 30;
export const frameSlot = (time) => Math.floor(time / SLOT_MS);

export default class RenderScheduler {
    constructor({ scene, camera, renderer, videos = [] }) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.prev = new Float64Array(0);
        this.next = [];
        this.forced = 2; // render the first frames unconditionally
        this.videoFrame = false;
        this.frustum = new THREE.Frustum();
        this.projScreen = new THREE.Matrix4();
        this.videoMeshes = [];
        this.stats = { rendered: 0, skipped: 0, shadowSkipped: 0 };
        this.lastRender = 0;

        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.shadowMap.needsUpdate = true;

        this.videos = videos;
        this.videos.forEach((video) => this.watchVideo(video));

        document.addEventListener("visibilitychange", () => this.updateVideos());
    }

    watchVideo(video) {
        if (!("requestVideoFrameCallback" in video)) {
            // No frame callback: treat every tick while playing as a new frame.
            video.addEventListener("timeupdate", () => { this.videoFrame = true; });
            this.noFrameCallback = true;
            return;
        }
        const onFrame = () => {
            this.videoFrame = true;
            video.requestVideoFrameCallback(onFrame);
        };
        video.requestVideoFrameCallback(onFrame);
    }

    // Collect the meshes that show a video, once the room exists.
    setVideoMeshes() {
        this.videoMeshes = [];
        this.scene.traverse((o) => {
            if (o.isMesh && o.material && o.material.map && o.material.map.isVideoTexture) {
                this.videoMeshes.push({ mesh: o, video: o.material.map.image });
            }
        });
    }

    requestRender() {
        this.forced = Math.max(this.forced, 1);
    }

    // Snapshot of everything that affects the image apart from uniforms and videos.
    snapshot() {
        const out = this.next;
        out.length = 0;
        const seen = new Set();
        const pushMaterial = (m) => {
            if (!m || seen.has(m)) return;
            seen.add(m);
            if (m.color) out.push(m.color.r, m.color.g, m.color.b);
            if (m.emissive) out.push(m.emissive.r, m.emissive.g, m.emissive.b, m.emissiveIntensity);
            out.push(m.opacity, m.visible ? 1 : 0);
        };
        this.scene.traverse((o) => {
            const p = o.position, q = o.quaternion, s = o.scale;
            out.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z, o.visible ? 1 : 0);
            if (o.isLight) {
                out.push(o.color.r, o.color.g, o.color.b, o.intensity);
                if (o.groundColor) out.push(o.groundColor.r, o.groundColor.g, o.groundColor.b);
                if (o.width !== undefined) out.push(o.width, o.height);
                if (o.distance !== undefined) out.push(o.distance);
            }
            if (o.material) Array.isArray(o.material) ? o.material.forEach(pushMaterial) : pushMaterial(o.material);
        });
        const c = this.camera;
        out.push(c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w,
            c.left, c.right, c.top, c.bottom, c.zoom);
        const bg = this.scene.background;
        if (bg && bg.isColor) out.push(bg.r, bg.g, bg.b);
        return out;
    }

    sceneChanged() {
        const next = this.snapshot();
        const prev = this.prev;
        let changed = next.length !== prev.length;
        if (!changed) {
            for (let i = 0; i < next.length; i++) {
                if (Math.abs(next[i] - prev[i]) > 1e-6) { changed = true; break; }
            }
        }
        if (changed) this.prev = Float64Array.from(next);
        return changed;
    }

    tweening() {
        const children = GSAP.globalTimeline.getChildren(true, true, false);
        for (let i = 0; i < children.length; i++) {
            if (children[i].isActive()) return true;
        }
        return false;
    }

    // Play a video only while its mesh is on screen and the tab is visible.
    updateVideos() {
        if (!this.videoMeshes.length) return;
        const hidden = document.hidden;
        if (!hidden) {
            this.projScreen.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
            this.frustum.setFromProjectionMatrix(this.projScreen);
        }
        const wanted = new Map();
        this.videoMeshes.forEach(({ mesh, video }) => {
            // A frame can borrow its mesh for a still image (RenderFrames.js); its
            // video only plays while it is actually on the mesh.
            const onMesh = mesh.material.map && mesh.material.map.image === video;
            const shown = !hidden && onMesh && mesh.matrixWorld.getMaxScaleOnAxis() > 1e-3 && this.frustum.intersectsObject(mesh);
            wanted.set(video, wanted.get(video) || shown);
        });
        wanted.forEach((shown, video) => {
            if (shown && video.paused) {
                const p = video.play();
                if (p && p.catch) p.catch(() => {});
            } else if (!shown && !video.paused) {
                video.pause();
            }
        });
    }

    // Returns true when this tick must be rendered; sets up the shadow map update.
    shouldRender() {
        const moved = this.sceneChanged() | this.tweening();
        const forced = this.forced > 0;
        const now = this.timeSource ? this.timeSource() : performance.now();
        const slot = frameSlot(now);
        // Five unsynchronised 24-30 fps videos deliver a new frame on almost every 60 Hz
        // tick; when only video changed, refresh at most ~30 times a second.
        const video = (this.videoFrame || (this.noFrameCallback && this.videos.some((v) => !v.paused)))
            && slot !== this.lastSlot;
        if (video) this.videoFrame = false;
        if (forced) this.forced--;

        if (!moved && !forced && !video) {
            this.stats.skipped++;
            return false;
        }
        this.lastRender = now;
        this.lastSlot = slot;
        if (moved || forced) this.renderer.shadowMap.needsUpdate = true;
        else this.stats.shadowSkipped++;
        this.stats.rendered++;
        return true;
    }

    // Call after the frame was rendered, so the frustum test uses fresh matrices.
    afterRender() {
        this.updateVideos();
    }
}
