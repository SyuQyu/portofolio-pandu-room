import Experience from "./Experience.js"
import * as THREE from "three"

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

    // Compile every shader `object` needs, with `scene`'s lights, without blocking the
    // page: the driver compiles in parallel (KHR_parallel_shader_compile) and this
    // resolves once all of them are ready, so the first frame that draws them is cheap.
    // Pass `hold` to keep frames from drawing meanwhile (the whole scene, before the
    // intro); objects compiled before they are added to the scene need no hold.
    async precompile(object = this.scene, { hold = false } = {}) {
        if (hold) this.compiling++;
        try {
            await this.renderer.compileAsync(object, this.camera.orthographicCamera, this.scene);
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