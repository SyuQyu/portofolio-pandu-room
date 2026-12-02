import { EventEmitter } from "events";

export default class Sizes extends EventEmitter {
    constructor() {
        super();
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.aspect = this.width / this.height;
        this.pixelRatio = Math.min(window.devicePixelRatio, this.width <= 968 ? 1.5 : 2); // phones: 1.5 is plenty for a 3D scene and far cheaper to fill

        this.frustrum = 8;
        //NOTE DEFAULT VALUE
        // this.frustrum = 5;
        // Same breakpoint as the stylesheet and Controls: (max-width: 968px) is mobile.
        if(this.width <= 968) {
            this.device = "mobile";
        } else {
            this.device = "desktop";
        }

        window.addEventListener("resize", () => {
            this.width = window.innerWidth;
            this.height = window.innerHeight;
            this.aspect = this.width / this.height;
            this.pixelRatio = Math.min(window.devicePixelRatio, this.width <= 968 ? 1.5 : 2); // phones: 1.5 is plenty for a 3D scene and far cheaper to fill
            this.emit("resize");

            if(this.width <= 968 && this.device !=="mobile") {
                this.device = "mobile";
                this.emit("switchdevice", this.device);
            } else if(this.width > 968 && this.device !=="desktop") {
                this.device = "desktop";
                this.emit("switchdevice", this.device);
            }
        })
    }
}