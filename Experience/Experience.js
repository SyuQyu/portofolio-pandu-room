import * as THREE from "three"

// The room, lights and hand-picked colours were all tuned before three.js had colour
// management: hex values in code are used as-is (as working values), the way they
// were when the scene was lit. Textures still decode from sRGB and the output still
// encodes to sRGB.
THREE.ColorManagement.enabled = false

import Sizes from "./Utils/Sizes.js"
import Time from "./Utils/Time.js"
import Resources from "./Utils/Resources.js"
import RenderScheduler from "./Utils/RenderScheduler.js"
import assets from "./Utils/assets.js"
import Sound from "./Utils/Sound.js"
import { i18n } from "../data/i18n.js"

import Camera from "./Camera.js"
import Theme from "./Theme.js"
import Renderer from "./Renderer.js"
import Preloader from "./Preloader.js"

import World from "./World/World.js"
import Controls from "./World/Controls.js"
import MiniView from "./World/MiniView.js"

export default class Experience {
    static instance
    constructor(canvas) {
        if(Experience.instance){
            return Experience.instance
        }
        Experience.instance = this
        this.canvas = canvas
        this.scene = new THREE.Scene();
        this.time = new Time();
        this.sizes = new Sizes();
        this.camera = new Camera();
        this.renderer = new Renderer();
        this.resources = new Resources(assets);
        this.theme = new Theme();
        // English or Indonesian (data/i18n.js), for the modules that write text.
        this.i18n = i18n;
        // Room sounds (off until the speaker button turns them on).
        this.sound = new Sound();
        this.world = new World();
        this.preloader = new Preloader();
        // `?nosched` (dev only) renders every frame, for A/B measurements.
        const noScheduler = import.meta.env.DEV && new URLSearchParams(location.search).has("nosched");
        if (!noScheduler) this.scheduler = new RenderScheduler({
            scene: this.scene,
            camera: this.camera.orthographicCamera,
            renderer: this.renderer.renderer,
            videos: Object.values(this.resources.video || {}),
        });
        if (this.scheduler) this.scheduler.timeSource = () => this.frameTime;
        this.world.on("worldready", () => this.scheduler && this.scheduler.setVideoMeshes());

        this.preloader.on("enablecontrols", () => {
            this.controls = new Controls();
            // Phones: a corner window onto the room while the panels cover it.
            this.miniView = new MiniView(this.controls);
        })
        this.time.on("update", () => {
            this.update();
        })
        this.sizes.on("resize", () => {
            this.resize();
        })
    }

    resize(){
        this.camera.resize();
        
        //NOTE FOR ANIMATION SETUP
        this.world.resize();

        this.renderer.resize();
        this.requestRender();
    }

    // For anything that changes the image outside transforms, GSAP tweens or videos.
    requestRender(){
        if (this.scheduler) this.scheduler.requestRender();
    }

    update(){
        // One timestamp per frame: the render scheduler and anything on its 30 Hz
        // clock (the cat) must agree on which frames are clock ticks.
        this.frameTime = performance.now();
        this.preloader.update();
        this.camera.update();

        // NOTE FOR ANIMATION SETUP
        this.world.update();

        if (this.miniView) this.miniView.tick();

        // Hold frames while the scene's shaders compile (Renderer.precompile).
        if (this.renderer.compiling) return;

        // Render on demand: skip frames where nothing on screen changed.
        if (!this.scheduler || this.scheduler.shouldRender()) {
            this.renderer.update();
            if (this.scheduler) this.scheduler.afterRender();
            // Copy right after rendering, while the frame is still in the buffer.
            if (this.miniView) this.miniView.draw();
        }
    }
}