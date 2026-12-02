import Experience from "../Experience.js"
import * as THREE from "three"

import Room from "./Room.js"
import Cat from "./Cat.js"
import Guy from "./Guy.js"
import Birds from "./Birds.js"
import PcScreen from "./PcScreen.js"
import Interact from "./Interact.js"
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

        this.resources.on("ready", () => {
            this.environment = new Environment();
            this.floor = new Floor();
            this.room = new Room();
            // Every standard material shares the environment's reflection level.
            this.environment.collectMaterials(this.scene);
            // Loads on its own after the room, so it does not hold up the preloader.
            this.cat = new Cat();
            this.guy = new Guy();
            this.birds = new Birds();
            // The left monitor turns into his browser while he sits at the desk.
            const screen = this.room.roomChildren.pc && this.room.roomChildren.pc.children[2];
            if (screen) this.pcScreen = new PcScreen(this.experience, screen);
            // Click the cat or the owner.
            this.interact = new Interact(this);
            // this.controls = new Controls();
            this.emit("worldready");
        });

        this.theme.on("switch", (theme) => {
            this.switchTheme(theme);
        })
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
            this.pcScreen.setActive(this.guy.atDesk());
            this.pcScreen.update(this.guy.reading());
        }
        if (this.birds) {
            this.birds.update();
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