import * as THREE from "three"

import { EventEmitter } from "events";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { DRACOLoader, DRACO_GLTF_CONFIG } from "three/addons/loaders/DRACOLoader.js"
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
        // The glTF-only decoder that ships with three (smaller, versioned with the loader,
        // hashed by Vite so it caches long).
        this.loaders.dracoLoader.setDecoderPath(DRACO_GLTF_CONFIG);
        this.loaders.gltfLoader.setDRACOLoader(this.loaders.dracoLoader);
    }
    startLoading() {
        for (const asset of this.assets) {
            if (asset.type === "glbModel") {
                this.loadingModel = true;
                this.loaders.gltfLoader.load(asset.path, (file) => {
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
                this.videoTexture[asset.name].colorSpace = THREE.SRGBColorSpace;

                this.singleAssetLoad(asset, this.videoTexture[asset.name]);
            }
        }

    }

    // The videos (~4.8 MB) only appear once the furniture pops in, so they start
    // downloading when the welcome screen is up (Preloader), not during the first load.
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