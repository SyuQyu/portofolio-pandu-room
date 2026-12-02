// Small sound effects for the room, made on the fly with Web Audio (no sound files to
// download, nothing to license). Off until the visitor turns it on with the speaker
// button next to the theme toggle; the choice is remembered on this device.
//
//   meow    a cat's "mi-aow": a buzzy voice through two vowel formants, pitch up then down
//   mrrp    the short trill a cat makes on catching something
//   purr    a soft low rumble, pulsing ~25 times a second
//   blip    one syllable of the owner's speech bubble (a soft, pitched tick)
//   click   a light switch
//   chirp   a small bird's alarm call, three quick rising notes
//   flutter wings beating away
//   whoosh  a letter flying out of the mailbox
//   chime   day turning to night (or back)
const KEY = "room-sound";
const VOLUME = 0.32;

export default class Sound {
    constructor() {
        this.enabled = false;
        try { this.enabled = localStorage.getItem(KEY) === "on"; } catch (e) { /* storage blocked */ }
        this.makeButton();
    }

    makeButton() {
        const bar = document.querySelector(".toggle-bar");
        if (!bar) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sound-button";
        btn.setAttribute("aria-label", "Room sounds");
        btn.innerHTML = `
            <svg class="sound-on" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            <svg class="sound-off" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
        btn.addEventListener("click", () => this.toggle());
        bar.prepend(btn);
        this.button = btn;
        this.sync();
    }

    sync() {
        if (!this.button) return;
        this.button.setAttribute("aria-pressed", String(this.enabled));
        this.button.classList.toggle("is-on", this.enabled);
    }

    toggle() {
        this.enabled = !this.enabled;
        try { localStorage.setItem(KEY, this.enabled ? "on" : "off"); } catch (e) { /* storage blocked */ }
        this.sync();
        if (this.enabled) this.play("click");
    }

    // The audio graph is only made once sound is on (and after a click, so the browser
    // lets it start).
    context() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            this.ctx = new AC();
            this.out = this.ctx.createGain();
            this.out.gain.value = VOLUME;
            this.out.connect(this.ctx.destination);
        }
        if (this.ctx.state === "suspended") this.ctx.resume();
        return this.ctx;
    }

    play(name, opts = {}) {
        if (!this.enabled) return;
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
