import Experience from "../Experience.js"
import * as THREE from "three"

import Room from "./Room.js"
import Floor from "./Floor.js"
import Controls from "./Controls.js"
import Environment from "./Environment.js"
import { EventEmitter } from "events";

export default class World extends EventEmitter{
    constructor() {
        super();
        this.experience = new Experience();
        this.sizes = this.experience.sizes;
        this.scene = this.experience.scene;
        this.canvas = this.experience.canvas;
        this.camera = this.experience.camera;
        this.resources = this.experience.resources;
        this.theme = this.experience.theme;

        this.resources.on("ready", async () => {
            // Built in steps, each its own task, so the page never freezes for the
            // whole build at once (on a phone it is over a second); frames are held
            // until it is all there.
            const renderer = this.experience.renderer;
            renderer.compiling++;
            const breathe = () => new Promise((r) => setTimeout(r, 0));
            this.environment = new Environment();
            await breathe();
            this.floor = new Floor();
            await breathe();
            this.room = new Room();
            await breathe();
            // Every standard material shares the environment's reflection level.
            this.environment.collectMaterials(this.scene);
            // The room's inhabitants (cat, owner, birds), his browser and the click
            // handling come in once the intro has built the room and the browser is idle:
            // their models, decoding and shaders stay out of the first load.
            const preloader = this.experience.preloader;
            const spawn = () => {
                const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
                idle(() => this.spawnActors(), { timeout: 1500 });
            };
            if (preloader.introDone) spawn();
            else preloader.once("introdone", spawn);
            // Every shader of the room compiles in the background before its first frame,
            // instead of all at once inside that frame.
            await renderer.precompile(this.scene);
            renderer.compiling--;
            this.experience.requestRender();
            this.emit("worldready");
        });

        this.theme.on("switch", (theme) => {
            this.switchTheme(theme);
        })
    }
    async spawnActors() {
        if (this.spawning) return;
        this.spawning = true;
        const { Cat, Guy, Birds, PcScreen, Interact, Laser, Radio, Weather } = await import("./Actors.js");
        this.cat = new Cat();
        this.guy = new Guy();
        this.birds = new Birds();
        // The left monitor turns into his browser while he sits at the desk.
        const screen = this.room.roomChildren.pc && this.room.roomChildren.pc.children[2];
        if (screen) this.pcScreen = new PcScreen(this.experience, screen);
        // A laser dot for the cat, and everything in the room that answers a click.
        this.laser = new Laser(this.experience, this.room);
        // The lofi radio's place in the room, on the low table.
        this.radio = new Radio(this.experience, this.room);
        // Clear, rain or storm (the cloud button by the theme toggle).
        this.weather = new Weather(this.experience, this);
        this.interact = new Interact(this);
    }

    switchTheme(theme) {
        if(this.environment) {
            this.environment.switchTheme(theme);
        }
        if(this.room) {
            this.room.switchTheme(theme);
        }
        if(this.floor) {
            this.floor.switchTheme(theme);
        }
    }

    resize() {

    }
    update() {
        // NOTE FOR ANIMATION SETUP
        if(this.room) {
            this.room.update();
        }
        if (this.cat) {
            this.cat.update();
        }
        if (this.guy) {
            this.guy.update();
        }
        if (this.guy && this.pcScreen) {
            this.pcScreen.setActive(this.guy.atDesk() || this.pcScreen.showing());
            this.pcScreen.update(this.guy.reading());
        }
        if (this.birds) {
            this.birds.update();
        }
        if (this.radio) {
            this.radio.update(this.experience.sound && this.experience.sound.music);
        }
        if (this.weather) {
            this.weather.update();
        }
        if (this.interact) {
            this.interact.tick();
        }
        if(this.floor) {
            this.floor.update();
        }
        if(this.environment) {
            this.environment.update();
        }
        if (this.controls) {
            this.controls.update();
            
        }
    }
}