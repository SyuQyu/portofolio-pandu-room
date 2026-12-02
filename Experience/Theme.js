import { EventEmitter } from "events";

// Day or night. By default it follows the time in Jakarta (WIB, UTC+7), the same time as
// the clock on the room's wall: night from 18:00 to 06:00, and it turns over by itself
// when the hour comes while the page is open. The toggle (or the room's window) still
// switches it by hand; a hand-picked theme holds for the rest of the visit (this tab),
// and the next visit follows the clock again.
const KEY = "theme-manual";
const nightInWib = () => {
    const h = new Date(Date.now() + 7 * 3600 * 1000).getUTCHours();
    return h < 6 || h >= 18;
};

export default class Themes extends EventEmitter {
    constructor() {
        super();

        this.theme = "light";
        this.toggleButton = document.querySelector(".toggle-button");
        this.toggleCircle = document.querySelector(".toggle-circle");

        try {
            const saved = sessionStorage.getItem(KEY);
            if (saved === "light" || saved === "dark") this.manual = saved;
        } catch (e) { /* storage blocked */ }
        // Set before the scene is built, so it starts in the right light (no switch).
        if ((this.manual || (nightInWib() ? "dark" : "light")) === "dark") this.paint("dark");

        this.setEventListener();
        // The clock turned over while the page was open.
        setInterval(() => {
            if (this.manual) return;
            const want = nightInWib() ? "dark" : "light";
            if (want !== this.theme) this.set(want);
        }, 60 * 1000);
    }

    // The page's part: body classes and the toggle's knob.
    paint(theme) {
        this.theme = theme;
        this.toggleCircle.classList.toggle("slide", theme === "dark");
        document.body.classList.toggle("dark-theme", theme === "dark");
        document.body.classList.toggle("light-theme", theme !== "dark");
    }

    set(theme, manual = false) {
        if (manual) {
            this.manual = theme;
            try { sessionStorage.setItem(KEY, theme); } catch (e) { /* storage blocked */ }
        }
        if (theme === this.theme) return;
        this.paint(theme);
        this.emit("switch", this.theme);
    }

    setEventListener() {
        this.toggleButton.addEventListener("click", () => {
            this.set(this.theme === "light" ? "dark" : "light", true);
        });
    }
}
