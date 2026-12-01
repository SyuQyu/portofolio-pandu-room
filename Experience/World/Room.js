import Experience from "../Experience.js"
import * as THREE from "three"
import GSAP from 'gsap';
import { RectAreaLightHelper } from 'three/examples/jsm/helpers/RectAreaLightHelper.js';
export default class Room {
    constructor() {
        this.experience = new Experience();
        this.scene = this.experience.scene;
        this.resources = this.experience.resources;
        //NOTE FOR ANIMATION SETUP
        // this.time = this.experience.time;
        this.room = this.resources.items.room;
        this.actualRoom = this.room.scene;
        this.roomChildren = {};

        this.lerp = {
            current: 0,
            target: 0,
            ease: 0.1
        };

        this.setModel();
        this.setLamps();
        //NOTE FOR ANIMATION SETUP
        // this.setAnimation();
        this.onMouseMove();

    }
    setModel() {
        this.actualRoom.children.forEach((child) => {
            child.castShadow = true;
            child.receiveShadow = true;

            if (child instanceof THREE.Group) {
                child.children.forEach((groupChild) => {
                    groupChild.castShadow = true;
                    groupChild.receiveShadow = true;
                })
            }
            // console.log(child);
            if (child.name === "pc") {
                child.children[2].material = new THREE.MeshBasicMaterial({
                    map: this.resources.items.screen1,
                });
                child.children[3].material = new THREE.MeshBasicMaterial({
                    map: this.resources.items.screen2,
                });
            }
            if (child.name === "mini_floor") {
                child.position.x = -0.442098;
                child.position.z = 2.14666;
            }

            // if (child.name === "mailbox" || child.name === "plant_floor" ||
            //     child.name === "floor_1" || child.name === "floor_2" ||
            //     child.name === "floor_3" || child.name === "plant" ||
            //     child.name === "lamp") {
            //     child.scale.set(0, 0, 0)
            // }
            if (child.name === "painting") {
                if (child.children[1].material.name === "picture 1") {
                    child.children[1].material = new THREE.MeshBasicMaterial({
                        map: this.resources.items.painting1,
                    });
                }
                if (child.children[5].material.name === "picture 2") {
                    child.children[5].material = new THREE.MeshBasicMaterial({
                        map: this.resources.items.painting2,
                    });
                }
                if (child.children[3].material.name === "picture 3") {
                    child.children[3].material = new THREE.MeshBasicMaterial({
                        map: this.resources.items.painting3,
                    });
                }
            }
            // if (child.name === "screen_2") {
            //     child.material = new THREE.MeshBasicMaterial({
            //         map: this.resources.items.screen2,
            //     });

            // }
            child.scale.set(0, 0, 0)
            if(child.name === "Cube") {
                // child.scale.set(0.5, 0.5, 0.5);
                child.position.set(0, 0, -1.5);
                child.rotation.y = Math.PI / 4;
            }
            this.roomChildren[child.name.toLowerCase()] = child;
        })
        const width = .8;
        const height = .7;
        const intensity = 1;
        const rectLight = new THREE.RectAreaLight(0xffffff, intensity, width, height);
        rectLight.position.set(-0.13189, 1.5, -3.01897);
        rectLight.rotation.x = -Math.PI / 1.2;
        this.actualRoom.add(rectLight)

        this.roomChildren["rectLight"] = rectLight;
        // const rectLightHelper = new RectAreaLightHelper(rectLight);
        // rectLight.add(rectLightHelper);

        this.scene.add(this.actualRoom);
    }
    // Night lighting: the garden lantern (child "lamp") and the desk lamp on the
    // headboard (primitives of "bed_body") switch on in dark theme.
    setLamps() {
        const warm = new THREE.Color("#ff9440");
        this.lampGlow = { value: 0 };
        this.glowMaterials = [];

        // Clone before touching: GLB materials can be shared with other meshes.
        const makeGlow = (mesh, maxIntensity) => {
            const material = mesh.material.clone();
            material.emissive = warm.clone();
            material.emissiveMap = null;
            material.emissiveIntensity = 0;
            mesh.material = material;
            this.glowMaterials.push({ material, maxIntensity });
            return material;
        };

        // Garden lantern: glass pane glows, metal frame ("Material.002") stays as is.
        this.lantern = this.roomChildren["lamp"];
        if (this.lantern) {
            this.lantern.traverse((node) => {
                if (node.isMesh && node.material && node.material.name === "glass") {
                    const glass = makeGlow(node, 1.6);
                    glass.userData.baseOpacity = glass.opacity;
                    this.lanternGlass = glass;
                }
            });
            this.lanternLight = new THREE.PointLight(warm, 0, 0, 2);
            this.lanternLight.position.set(0, 0.19, 0); // centre of the glass box
            this.lanternLight.castShadow = false;
            this.lantern.add(this.lanternLight);
        }

        // Desk lamp on the headboard: part of the bed_body mesh group.
        this.bedBody = this.roomChildren["bed_body"];
        if (this.bedBody) {
            this.bedBody.traverse((node) => {
                if (!node.isMesh || !node.material) return;
                const name = node.material.name;
                if (name === "Bulb_LP.001_BAKED") makeGlow(node, 4);
                if (name === "Lamp_Inside_L.001_BAKED") makeGlow(node, 1.5);
            });
            this.deskLight = new THREE.PointLight(warm, 0, 0, 2);
            this.deskLight.position.set(0, -0.03, 0); // just under the bulb
            this.deskLight.castShadow = false;
            this.bedBody.add(this.deskLight);
        }

        // Base values at room scale 1; update() compensates for the room scale.
        this.lanternLightBase = { intensity: 0.09, distance: 1.2 };
        this.deskLightBase = { intensity: 0.06, distance: 1.0 };

        const theme = this.experience.theme;
        if (theme && theme.theme === "dark") {
            this.lampGlow.value = 1;
        }
    }

    switchTheme(theme) {
        GSAP.to(this.lampGlow, {
            value: theme === "dark" ? 1 : 0,
        });
    }

    updateLamps() {
        if (!this.lampGlow) return;
        const glow = this.lampGlow.value;
        this.glowMaterials.forEach(({ material, maxIntensity }) => {
            material.emissiveIntensity = maxIntensity * glow;
        });
        if (this.lanternGlass) {
            const base = this.lanternGlass.userData.baseOpacity;
            this.lanternGlass.opacity = base + (1 - base) * 0.4 * glow;
        }

        // Light distances/intensities don't inherit the parent scale, so scale
        // them with the room (inverse-square: intensity ~ scale^2), and gate on
        // the lamp's own scale so nothing leaks before it has been revealed.
        const roomScale = this.actualRoom.scale.x;
        const apply = (light, owner, base) => {
            if (!light) return;
            const reveal = GSAP.utils.clamp(0, 1, owner.scale.x);
            const s = roomScale * Math.min(owner.scale.x, 1);
            light.intensity = base.intensity * glow * reveal * s * s;
            light.distance = base.distance * Math.max(s, 0.001);
        };
        apply(this.lanternLight, this.lantern, this.lanternLightBase);
        apply(this.deskLight, this.bedBody, this.deskLightBase);
    }

    //NOTE FOR ANIMATION SETUP
    // setAnimation() {
    //     this.mixer = new THREE.AnimationMixer(this.actualRoom);
    //     this.swim = this.mixer.clipAction(this.room.setAnimations[0]);
    //     this.swim.play();
    // }

    onMouseMove() {
        window.addEventListener("mousemove", (e => {
            this.rotation = ((e.clientX - window.innerWidth / 2) * 2) / window.innerWidth;
            this.lerp.target = this.rotation * 0.1;
        }))
    }

    resize() {

    }
    update() {
        this.lerp.current = GSAP.utils.interpolate(
            this.lerp.current,
            this.lerp.target,
            this.lerp.ease
        );

        this.actualRoom.rotation.y = this.lerp.current;
        this.updateLamps();
        //NOTE FOR ANIMATION SETUP
        // this.mixer.update(this.time.delta * 0.0009);
    }
}