import * as THREE from "three"

import { EventEmitter } from "events";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js"
import Experience from "../Experience";

export default class Resources extends EventEmitter {
    constructor(assets) {
        super();
        this.experience = new Experience();
        this.renderer = this.experience.renderer;

        this.assets = assets;

        this.items = {};
        this.queue = this.assets.length;
        this.loaded = 0;
        this.video = {};
        this.videoTexture = {};

        this.setLoaders();
        this.startLoading();
    }
    setLoaders() {
        this.loaders = {};
        this.loaders.gltfLoader = new GLTFLoader();
        this.loaders.dracoLoader = new DRACOLoader();
        this.loaders.dracoLoader.setDecoderPath("/draco/");
        this.loaders.gltfLoader.setDRACOLoader(this.loaders.dracoLoader);
    }
    startLoading() {
        for (const asset of this.assets) {
            if (asset.type === "glbModel") {
                this.loadingModel = true;
                this.loaders.gltfLoader.load(asset.path, (file) => {
                    this.startVideos();
                    this.singleAssetLoad(asset, file);
                })
            } else if (asset.type === "videoTexture") {
                this.video[asset.name] = document.createElement("video");
                this.video[asset.name].dataset.src = asset.path;
                this.video[asset.name].muted = true;
                this.video[asset.name].playsInline = true;
                this.video[asset.name].autoPlay = true;
                this.video[asset.name].loop = true;

                this.videoTexture[asset.name] = new THREE.VideoTexture(
                    this.video[asset.name]
                );
                this.videoTexture[asset.name].flipY = true;
                this.videoTexture[asset.name].minFilter = THREE.NearestFilter;
                this.videoTexture[asset.name].mageFilter = THREE.NearestFilter;
                this.videoTexture[asset.name].generateMipmaps = false;
                this.videoTexture[asset.name].encoding = THREE.sRGBEncoding;

                this.singleAssetLoad(asset, this.videoTexture[asset.name]);
            }
        }
        if (!this.loadingModel) this.startVideos();
    }

    // The videos (~4.8 MB) only appear once the furniture pops in, so they start
    // downloading after the model instead of splitting its bandwidth.
    startVideos() {
        Object.values(this.video).forEach((video) => {
            if (video.src) return;
            video.src = video.dataset.src;
            // Autoplay can be refused or interrupted (the render scheduler pauses
            // off-screen videos); that is not an error.
            const playing = video.play();
            if (playing && playing.catch) playing.catch(() => {});
        });
    }


    singleAssetLoad(asset, file) {
        this.items[asset.name] = file;
        this.loaded++;

        if (this.loaded === this.queue) {
            this.emit("ready");
        }
    }
}