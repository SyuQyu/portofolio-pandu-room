import Experience from "./Experience.js"
import * as THREE from "three"

// Let the page breathe (input, paint) before the next piece of work.
const yieldTask = () =>
    globalThis.scheduler && globalThis.scheduler.yield ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0));

const MAP_SLOTS = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap", "alphaMap", "bumpMap", "lightMap"];
// Still textures used by an object's materials (videos and canvases upload per frame).
function texturesOf(object) {
    const out = new Set();
    object.traverse((o) => {
        if (!o.material) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            MAP_SLOTS.forEach((slot) => {
                const t = m[slot];
                if (t && t.isTexture && !t.isVideoTexture && !t.isCanvasTexture && t.image) out.add(t);
            });
        });
    });
    return out;
}

export default class Renderer {
    constructor() {
        this.experience = new Experience();
        this.sizes = this.experience.sizes;
        this.scene = this.experience.scene;
        this.canvas = this.experience.canvas;
        this.camera = this.experience.camera;

        // console.log(this.camera, this.camera.perspectiveCamera)

        // While shaders compile in the background, frames are held (see Experience):
        // drawing with a program that is still linking would block the page until it is.
        this.compiling = 0;

        this.setRenderer();
    }

    // Get `object` ready to draw (shaders compiled with `scene`'s lights, textures on
    // the GPU) without blocking the page, so the first frame that draws it is cheap.
    //
    // Where the driver compiles in parallel (KHR_parallel_shader_compile) everything is
    // handed over at once and this waits until it is ready. Where it cannot (many
    // phones, software GL), compiling is synchronous: then it goes one material at a
    // time, and one texture upload at a time, yielding to the page in between, so the
    // work is spread over many short tasks instead of one long freeze.
    //
    // Pass `hold` to keep frames from drawing meanwhile (the whole scene, before the
    // intro); objects compiled before they are added to the scene need no hold.
    async precompile(object = this.scene, { hold = false } = {}) {
        if (hold) this.compiling++;
        const camera = this.camera.orthographicCamera;
        try {
            // Building each program's shader source is real work on the main thread
            // too, so even with parallel compiling it goes a few materials at a time.
            const parallel = this.renderer.extensions.has("KHR_parallel_shader_compile");
            const seen = new Set();
            const meshes = [];
            object.traverseVisible((o) => { if (o.material) meshes.push(o); });
            let budget = performance.now();
            for (const mesh of meshes) {
                const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                if (materials.every((m) => seen.has(m))) continue;
                materials.forEach((m) => seen.add(m));
                this.renderer.compile(mesh, camera, this.scene);
                if (!parallel || performance.now() - budget > 12) {
                    await yieldTask();
                    budget = performance.now();
                }
            }
            // Wait until every program has linked (immediate where it was synchronous).
            if (parallel) await this.renderer.compileAsync(object, camera, this.scene);
            // Upload the textures, one per task.
            for (const texture of texturesOf(object)) {
                this.renderer.initTexture(texture);
                await yieldTask();
            }
        } catch (e) {
            // Worst case the first frame compiles them, as it always used to.
            console.warn(e);
        } finally {
            if (hold) this.compiling--;
        }
    }

    setRenderer() {
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
        });
        // Physically based light units are the default since r155.
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        // Linear, like Blender's "Standard" view: the model's pastel albedos
        // come through clean. The light rig (Environment.js) is balanced so a
        // white wall in full sun lands just under 1.0 instead of being tone
        // mapped down; ACES/Cineon both greyed the pastels and Cineon at 1.75
        // burned the walls and bedding out.
        this.renderer.toneMapping = THREE.LinearToneMapping;
        this.renderer.toneMappingExposure = 1;
        // Matches the ground's far tone, for any frame before the floor draws.
        this.renderer.setClearColor("#aebbd6", 1);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.setSize(this.sizes.width, this.sizes.height);
        this.renderer.setPixelRatio(this.sizes.pixelRatio);
    }
    resize() {
        this.renderer.setSize(this.sizes.width, this.sizes.height);
        this.renderer.setPixelRatio(this.sizes.pixelRatio);
    }
    update() {
        // this.renderer.setViewport(0, 0, this.sizes.width, this.sizes.height);
        this.renderer.render(this.scene, this.camera.orthographicCamera);

        //NOTE second screen
        // this.renderer.setScissorTest(true);

        // this.renderer.setViewport(
        //     this.sizes.width - this.sizes.width / 3,
        //     this.sizes.height - this.sizes.height / 3,
        //     this.sizes.width / 3,
        //     this.sizes.height / 3
        // );

        // this.renderer.setScissor(
        //     this.sizes.width - this.sizes.width / 3,
        //     this.sizes.height - this.sizes.height / 3,
        //     this.sizes.width / 3,
        //     this.sizes.height / 3
        // );
        // this.renderer.render(this.scene, this.camera.perspectiveCamera);
        // this.renderer.setScissorTest(false);
    }
}