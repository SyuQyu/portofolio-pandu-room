import { i18n } from "../../data/i18n.js";
// The room's audio: a lofi radio (Lofi.js) and small sound effects, all made on the fly
// with Web Audio (no sound files to download, nothing to license).
//
// The speaker button next to the theme toggle opens a small panel: play or pause the
// radio and skip to the next track, a volume slider, mute, and a switch for the room's
// sound effects. The radio in the room (Radio.js) plays and pauses it too. Effects
// are on by default but only sound once the visitor has clicked, tapped or pressed a
// key on the page (browsers block audio before that); the music only plays when asked
// for. Volume, mute and the effects switch are remembered on this device.
//
// Effects:
//   meow    a cat's "mi-aow": a buzzy voice through two vowel formants, pitch up then down
//   mrrp    the short trill a cat makes on catching something
//   purr    a soft low rumble, pulsing ~25 times a second
//   blip    one syllable of the owner's speech bubble (a soft, pitched tick)
//   click   a light switch
//   chirp   a small bird's alarm call, three quick rising notes
//   flutter wings beating away
//   whoosh  a letter flying out of the mailbox
//   chime   day turning to night (or back)
//   thunder a low roll after a lightning flash (Weather.js)
// and a rain loop while it rains (setRain), at the effects' level.
const KEY = "room-sound";
const VOLUME_KEY = "room-volume";
const MUTE_KEY = "room-mute";
const SFX_LEVEL = 0.32;
const MUSIC_LEVEL = 0.55;

const ICONS = {
    speaker: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    muted: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6v12l8.5-6L6 6Zm9.5 0H18v12h-2.5z" fill="currentColor"/></svg>',
};

export default class Sound {
    constructor() {
        this.enabled = true; // sound effects: on unless turned off
        this.volume = 0.7;
        this.muted = false;
        try {
            this.enabled = localStorage.getItem(KEY) !== "off";
            const v = parseFloat(localStorage.getItem(VOLUME_KEY));
            if (!Number.isNaN(v)) this.volume = Math.min(1, Math.max(0, v));
            this.muted = localStorage.getItem(MUTE_KEY) === "1";
        } catch (e) { /* storage blocked */ }
        // The music engine loads the first time it is wanted (Lofi.js).
        this.music = null;
        this.makePanel();
        i18n.on("change", () => this.relabel());
    }

    t(key) {
        return i18n.t(key);
    }

    store(key, value) {
        try { localStorage.setItem(key, value); } catch (e) { /* storage blocked */ }
    }

    makePanel() {
        const bar = document.querySelector(".toggle-bar");
        if (!bar) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sound-button";
        btn.setAttribute("aria-label", this.t("sound.button"));
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-controls", "audio-panel");
        btn.innerHTML = `<span class="sound-icon">${ICONS.speaker}</span><span class="sound-eq" aria-hidden="true"><i></i><i></i><i></i></span>`;
        bar.prepend(btn);
        this.button = btn;

        const panel = document.createElement("div");
        panel.className = "audio-panel";
        panel.id = "audio-panel";
        panel.setAttribute("role", "group");
        panel.setAttribute("aria-label", this.t("sound.group"));
        panel.hidden = true;
        panel.innerHTML = `
            <div class="audio-now">
                <span class="audio-kicker"></span>
                <span class="audio-title" aria-live="polite"></span>
            </div>
            <div class="audio-row">
                <button type="button" class="audio-btn audio-play"></button>
                <button type="button" class="audio-btn audio-next">${ICONS.next}</button>
                <button type="button" class="audio-btn audio-mute"></button>
                <input class="audio-volume" type="range" min="0" max="100" step="1">
            </div>
            <label class="audio-sfx"><input type="checkbox"> <span class="audio-sfx-text"></span></label>`;
        bar.after(panel);
        this.panel = panel;
        this.ui = {
            title: panel.querySelector(".audio-title"),
            play: panel.querySelector(".audio-play"),
            next: panel.querySelector(".audio-next"),
            mute: panel.querySelector(".audio-mute"),
            volume: panel.querySelector(".audio-volume"),
            sfx: panel.querySelector(".audio-sfx input"),
            kicker: panel.querySelector(".audio-kicker"),
            sfxText: panel.querySelector(".audio-sfx-text"),
        };
        this.relabel();

        btn.addEventListener("click", () => {
            this.openPanel(panel.hidden);
            this.loadMusic();
        });
        this.ui.play.addEventListener("click", () => this.toggleMusic());
        this.ui.next.addEventListener("click", async () => {
            const music = await this.loadMusic();
            music.next();
            if (!music.playing) this.toggleMusic();
        });
        this.ui.mute.addEventListener("click", () => this.setMuted(!this.muted));
        this.ui.volume.addEventListener("input", () => {
            this.setVolume(this.ui.volume.value / 100);
            if (this.muted && this.volume > 0) this.setMuted(false);
        });
        this.ui.sfx.addEventListener("change", () => {
            this.enabled = this.ui.sfx.checked;
            this.store(KEY, this.enabled ? "on" : "off");
            if (this.enabled) this.play("click");
            this.updateRain();
        });
        // Close on Esc (back to the button) and on a click elsewhere.
        panel.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                this.openPanel(false);
                btn.focus();
            }
        });
        document.addEventListener("pointerdown", (e) => {
            if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) this.openPanel(false);
        });
        this.sync();
    }

    // Play or pause the radio (the panel's button, the radio in the room). Playing
    // unmutes: nobody presses play to hear nothing. Returns whether it now plays.
    async toggleMusic() {
        // The click that asked for it starts the audio (browsers want a gesture).
        this.context();
        const music = await this.loadMusic();
        if (!music.playing && this.muted) this.setMuted(false);
        return music.toggle();
    }

    loadMusic() {
        if (!this.musicLoading) {
            this.musicLoading = import("./Lofi.js").then(({ default: Lofi }) => {
                this.music = new Lofi(this);
                this.music.onChange(() => this.sync());
                this.sync();
                return this.music;
            });
        }
        return this.musicLoading;
    }

    // Labels that do not change with the state, in the current language.
    relabel() {
        if (!this.panel) return;
        this.button.setAttribute("aria-label", this.t("sound.button"));
        this.panel.setAttribute("aria-label", this.t("sound.group"));
        this.ui.kicker.textContent = this.t("sound.kicker");
        this.ui.next.setAttribute("aria-label", this.t("sound.next"));
        this.ui.volume.setAttribute("aria-label", this.t("sound.volume"));
        this.ui.sfxText.textContent = this.t("sound.sfx");
        this.sync();
    }

    openPanel(open) {
        this.panel.hidden = !open;
        this.button.setAttribute("aria-expanded", String(open));
    }

    sync() {
        if (!this.button) return;
        const playing = !!(this.music && this.music.playing);
        this.button.classList.toggle("is-playing", playing && !this.muted);
        this.button.querySelector(".sound-icon").innerHTML = this.muted ? ICONS.muted : ICONS.speaker;
        this.ui.title.textContent = this.music ? this.music.title : this.t("sound.press");
        this.ui.play.innerHTML = playing ? ICONS.pause : ICONS.play;
        this.ui.play.setAttribute("aria-label", this.t(playing ? "sound.pause" : "sound.play"));
        this.ui.mute.innerHTML = this.muted ? ICONS.muted : ICONS.speaker;
        this.ui.mute.setAttribute("aria-label", this.t(this.muted ? "sound.unmute" : "sound.mute"));
        this.ui.mute.setAttribute("aria-pressed", String(this.muted));
        this.ui.volume.value = String(Math.round(this.volume * 100));
        this.ui.volume.style.setProperty("--fill", `${Math.round(this.volume * 100)}%`);
        this.ui.sfx.checked = this.enabled;
    }

    setVolume(v) {
        this.volume = v;
        this.store(VOLUME_KEY, String(v));
        this.applyLevels();
        this.sync();
    }

    setMuted(m) {
        this.muted = m;
        this.store(MUTE_KEY, m ? "1" : "0");
        this.applyLevels();
        this.sync();
    }

    applyLevels() {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        this.master.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.03);
        this.musicOut.gain.setTargetAtTime(MUSIC_LEVEL * this.volume * this.volume, now, 0.03);
        this.out.gain.setTargetAtTime(SFX_LEVEL * Math.max(this.volume, 0.25), now, 0.03);
    }

    // The audio graph is only made on the first sound asked for (after a click, so the
    // browser lets it start).
    context() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            this.ctx = new AC();
            this.master = this.ctx.createGain();
            this.master.connect(this.ctx.destination);
            this.out = this.ctx.createGain(); // effects
            this.out.connect(this.master);
            this.musicOut = this.ctx.createGain();
            this.musicOut.connect(this.master);
            this.master.gain.value = this.muted ? 0 : 1;
            this.musicOut.gain.value = MUSIC_LEVEL * this.volume * this.volume;
            this.out.gain.value = SFX_LEVEL * Math.max(this.volume, 0.25);
        }
        if (this.ctx.state === "suspended") this.ctx.resume();
        return this.ctx;
    }

    // ---- rain ----
    // How hard it rains (0 none, 1 storm). The loop runs while effects are on; before
    // the visitor's first click or key it waits for one (browsers block audio before).
    setRain(level) {
        this.rainLevel = level;
        this.updateRain();
    }

    updateRain() {
        const level = this.enabled ? this.rainLevel || 0 : 0;
        if (!this.ctx) {
            if (level <= 0) return;
            const activation = navigator.userActivation;
            if (activation && !activation.hasBeenActive) {
                if (!this.rainWaiting) {
                    this.rainWaiting = true;
                    const go = () => {
                        this.rainWaiting = false;
                        window.removeEventListener("pointerdown", go, true);
                        window.removeEventListener("keydown", go, true);
                        this.updateRain();
                    };
                    window.addEventListener("pointerdown", go, true);
                    window.addEventListener("keydown", go, true);
                }
                return;
            }
        }
        const ctx = this.context();
        if (!ctx) return;
        if (!this.rainGain) {
            this.rainGain = ctx.createGain();
            this.rainGain.gain.value = 0;
            this.rainGain.connect(this.out);
        }
        if (level > 0 && !this.rainSource) {
            const src = ctx.createBufferSource();
            src.buffer = this.rainBuffer || (this.rainBuffer = this.rainNoise(ctx, 6));
            src.loop = true;
            src.connect(this.rainGain);
            src.start();
            this.rainSource = src;
        }
        this.rainGain.gain.setTargetAtTime(level * 0.9, ctx.currentTime, 0.6);
        if (level <= 0 && this.rainSource) {
            const src = this.rainSource;
            this.rainSource = null;
            setTimeout(() => src.stop(), 2500);
        }
    }

    // Rain: a soft wash of filtered noise with drops ticking through it.
    rainNoise(ctx, seconds) {
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
        const d = buf.getChannelData(0);
        let lo = 0;
        for (let i = 0; i < d.length; i++) {
            const n = Math.random() * 2 - 1;
            lo = lo * 0.97 + n * 0.03;
            d[i] = lo * 1.2 + (n - lo) * 0.06;
            if (Math.random() < 90 / ctx.sampleRate) {
                const amp = 0.05 + Math.random() * 0.2;
                const len = 30 + Math.floor(Math.random() * 90);
                for (let j = 0; j < len && i + j < d.length; j++) d[i + j] += amp * Math.sin(j * 0.9) * Math.exp(-j / (len * 0.25));
            }
        }
        return buf;
    }

    play(name, opts = {}) {
        if (!this.enabled || this.muted) return;
        // Before the visitor's first click, tap or key press the browser will not start
        // audio (a hover can wake the cat): stay quiet rather than warn.
        const activation = navigator.userActivation;
        if (!this.ctx && activation && !activation.hasBeenActive) return;
        const ctx = this.context();
        if (!ctx || !this[`_${name}`]) return;
        this[`_${name}`](ctx, ctx.currentTime + (opts.delay || 0), opts);
    }

    // ---- building blocks ----
    env(ctx, t, attack, hold, release, peak = 1) {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + attack);
        g.gain.setValueAtTime(peak, t + attack + hold);
        g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
        g.connect(this.out);
        return g;
    }

    noise(ctx, seconds) {
        const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        return src;
    }

    // ---- sounds ----
    _meow(ctx, t, { pitch = 1 } = {}) {
        const dur = 0.62;
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        const f = 520 * pitch;
        osc.frequency.setValueAtTime(f * 0.85, t);
        osc.frequency.linearRampToValueAtTime(f * 1.35, t + dur * 0.35);
        osc.frequency.linearRampToValueAtTime(f * 0.8, t + dur);
        const out = this.env(ctx, t, 0.06, dur * 0.5, dur * 0.45, 0.5);
        // "mi" opens to "aow": the formants slide down and apart.
        [[1900, 900, 9], [3000, 1400, 7]].forEach(([from, to, q]) => {
            const bp = ctx.createBiquadFilter();
            bp.type = "bandpass";
            bp.Q.value = q;
            bp.frequency.setValueAtTime(from, t);
            bp.frequency.exponentialRampToValueAtTime(to, t + dur);
            osc.connect(bp);
            bp.connect(out);
        });
        osc.start(t);
        osc.stop(t + dur + 0.05);
    }

    _mrrp(ctx, t) {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(340, t);
        osc.frequency.exponentialRampToValueAtTime(620, t + 0.16);
        const trill = ctx.createGain();
        trill.gain.value = 0.5;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 32;
        const depth = ctx.createGain();
        depth.gain.value = 0.5;
        lfo.connect(depth);
        depth.connect(trill.gain);
        const out = this.env(ctx, t, 0.02, 0.1, 0.12, 0.45);
        osc.connect(trill);
        trill.connect(out);
        osc.start(t);
        lfo.start(t);
        osc.stop(t + 0.3);
        lfo.stop(t + 0.3);
    }

    _purr(ctx, t) {
        const dur = 1.8;
        const src = this.noise(ctx, dur);
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 260;
        const am = ctx.createGain();
        am.gain.value = 0.5;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 24;
        const depth = ctx.createGain();
        depth.gain.value = 0.5;
        lfo.connect(depth);
        depth.connect(am.gain);
        const out = this.env(ctx, t, 0.25, dur - 0.7, 0.45, 0.9);
        src.connect(lp);
        lp.connect(am);
        am.connect(out);
        src.start(t);
        lfo.start(t);
        lfo.stop(t + dur);
    }

    _blip(ctx, t, { pitch = 1 } = {}) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(330 * pitch * (0.9 + Math.random() * 0.25), t);
        const out = this.env(ctx, t, 0.005, 0.02, 0.05, 0.22);
        osc.connect(out);
        osc.start(t);
        osc.stop(t + 0.1);
    }

    _click(ctx, t) {
        const src = this.noise(ctx, 0.04);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 2500;
        const out = this.env(ctx, t, 0.002, 0.004, 0.03, 0.7);
        src.connect(hp);
        hp.connect(out);
        src.start(t);
    }

    _chirp(ctx, t) {
        for (let i = 0; i < 3; i++) {
            const s = t + i * 0.09;
            const osc = ctx.createOscillator();
            osc.type = "sine";
            osc.frequency.setValueAtTime(2900 + i * 200, s);
            osc.frequency.exponentialRampToValueAtTime(4300 + i * 250, s + 0.06);
            const out = this.env(ctx, s, 0.005, 0.03, 0.04, 0.25);
            osc.connect(out);
            osc.start(s);
            osc.stop(s + 0.1);
        }
    }

    _flutter(ctx, t) {
        const dur = 0.7;
        const src = this.noise(ctx, dur);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 900;
        bp.Q.value = 0.8;
        const am = ctx.createGain();
        am.gain.value = 0.5;
        const lfo = ctx.createOscillator();
        lfo.frequency.setValueAtTime(18, t);
        lfo.frequency.linearRampToValueAtTime(11, t + dur);
        const depth = ctx.createGain();
        depth.gain.value = 0.5;
        lfo.connect(depth);
        depth.connect(am.gain);
        const out = this.env(ctx, t, 0.02, dur - 0.3, 0.28, 0.5);
        src.connect(bp);
        bp.connect(am);
        am.connect(out);
        src.start(t);
        lfo.start(t);
        lfo.stop(t + dur);
    }

    _whoosh(ctx, t) {
        const dur = 0.8;
        const src = this.noise(ctx, dur);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.Q.value = 1.2;
        bp.frequency.setValueAtTime(400, t);
        bp.frequency.exponentialRampToValueAtTime(2400, t + dur * 0.6);
        bp.frequency.exponentialRampToValueAtTime(900, t + dur);
        const out = this.env(ctx, t, 0.12, 0.2, 0.45, 0.55);
        src.connect(bp);
        bp.connect(out);
        src.start(t);
    }

    _thunder(ctx, t) {
        const dur = 3.2;
        const src = this.noise(ctx, dur);
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(420, t);
        lp.frequency.exponentialRampToValueAtTime(90, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.9, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.5, t + 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(lp);
        lp.connect(g);
        g.connect(this.out);
        src.start(t);
    }

    _chime(ctx, t) {
        [659.25, 987.77].forEach((f, i) => {
            const s = t + i * 0.12;
            const osc = ctx.createOscillator();
            osc.type = "sine";
            osc.frequency.value = f;
            const out = this.env(ctx, s, 0.01, 0.05, 1.1, 0.28);
            osc.connect(out);
            osc.start(s);
            osc.stop(s + 1.3);
        });
    }
}
