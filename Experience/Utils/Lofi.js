// The room's lofi radio: lofi hip-hop made live in the browser with Web Audio. Nothing
// is downloaded and there is nothing to license: every track is generated from a chord
// loop, a tempo and a few rules, and the drums, melody and fills vary as it plays, so
// it never repeats exactly.
//
// Signal path:
//   keys (electric-piano chords), bass, melody  -> tonal bus -> tape wobble (a delay
//   line whose time drifts slowly, bending the pitch a touch)
//   drums (kick, snare, hats)                    -> drum bus
//   both -> dusty low-pass -> soft saturation -> compressor -> volume -> out
//   vinyl crackle and hiss                        -> volume -> out
//   keys and melody also feed a small room reverb.
//
// Notes are scheduled a little ahead on the audio clock (the usual look-ahead
// scheduler), so timing does not depend on frame rate; with the tab hidden it looks
// further ahead, since timers there run late.
const TRACKS = [
    {
        title: "Cat Nap", bpm: 74, dial: 0.15,
        chords: [[52, 55, 59, 62], [55, 59, 60, 64], [53, 57, 60, 64], [53, 57, 59, 64]],
        bass: [36, 33, 38, 31], scale: [72, 74, 76, 79, 81, 84, 86],
    },
    {
        title: "Night Shift", bpm: 70, dial: 0.4,
        chords: [[56, 60, 63, 67], [56, 60, 61, 65], [55, 60, 61, 65], [55, 60, 63, 70]],
        bass: [41, 34, 39, 32], scale: [72, 75, 77, 79, 82, 84, 87],
    },
    {
        title: "Window Rain", bpm: 78, dial: 0.65,
        chords: [[54, 57, 61, 64], [54, 57, 61, 62], [55, 59, 62, 66], [55, 61, 66, 71]],
        bass: [38, 35, 40, 33], scale: [74, 76, 78, 81, 83, 86, 88],
    },
    {
        title: "Render Queue", bpm: 82, dial: 0.9,
        chords: [[55, 58, 62, 65], [51, 55, 58, 62], [56, 60, 63, 67], [56, 62, 67, 72]],
        bass: [39, 36, 41, 34], scale: [75, 77, 79, 82, 84, 87, 89],
    },
];
const SWING = 0.34; // off-beat eighths land this fraction of a 16th late
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);
const chance = (p) => Math.random() < p;

export default class Lofi {
    constructor(sound) {
        this.sound = sound;
        this.playing = false;
        this.index = Math.floor(Math.random() * TRACKS.length);
        this.track = TRACKS[this.index];
        this.dial = this.track.dial;
        this.listeners = new Set();
        this.data = null;
    }

    // The track playing, or the one coming up at the next bar.
    get title() {
        return (this.pending || this.track).title;
    }

    onChange(fn) {
        this.listeners.add(fn);
    }

    changed() {
        this.listeners.forEach((fn) => fn(this));
    }

    // ---- the graph ----
    build(ctx) {
        this.ctx = ctx;
        const out = ctx.createGain(); // volume and fades
        out.gain.value = 0;
        out.connect(this.sound.musicOut);
        this.out = out;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 3;
        comp.attack.value = 0.01;
        comp.release.value = 0.2;
        comp.connect(out);

        // Soft saturation, a touch of tape.
        const shaper = ctx.createWaveShaper();
        const curve = new Float32Array(1024);
        for (let i = 0; i < curve.length; i++) {
            const x = (i / (curve.length - 1)) * 2 - 1;
            curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6);
        }
        shaper.curve = curve;
        shaper.connect(comp);

        const dust = ctx.createBiquadFilter();
        dust.type = "lowpass";
        dust.frequency.value = 5200;
        dust.Q.value = 0.4;
        dust.connect(shaper);

        // Tonal bus through the wobbling tape delay.
        this.tonal = ctx.createGain();
        this.tonal.gain.value = 0.9;
        const tape = ctx.createDelay(0.05);
        tape.delayTime.value = 0.012;
        const wow = ctx.createOscillator();
        wow.frequency.value = 0.42;
        const wowDepth = ctx.createGain();
        wowDepth.gain.value = 0.0011;
        wow.connect(wowDepth);
        wowDepth.connect(tape.delayTime);
        wow.start();
        this.tonal.connect(tape);
        tape.connect(dust);

        // Electric piano tremolo.
        this.keys = ctx.createGain();
        this.keys.gain.value = 0.85;
        const trem = ctx.createOscillator();
        trem.frequency.value = 4.2;
        const tremDepth = ctx.createGain();
        tremDepth.gain.value = 0.12;
        trem.connect(tremDepth);
        tremDepth.connect(this.keys.gain);
        trem.start();
        this.keys.connect(this.tonal);

        this.drums = ctx.createGain();
        this.drums.gain.value = 0.75;
        const drumTone = ctx.createBiquadFilter();
        drumTone.type = "lowpass";
        drumTone.frequency.value = 7000;
        this.drums.connect(drumTone);
        drumTone.connect(dust);

        // A small room for the keys and melody.
        const verb = ctx.createConvolver();
        verb.buffer = this.impulse(ctx, 2.2);
        const wet = ctx.createGain();
        wet.gain.value = 0.22;
        verb.connect(wet);
        wet.connect(dust);
        this.verb = verb;
        this.keys.connect(verb);

        // Melody echo (dotted eighth), into the tonal bus and the room.
        this.lead = ctx.createGain();
        this.lead.gain.value = 0.55;
        this.echo = ctx.createDelay(1.5);
        const feedback = ctx.createGain();
        feedback.gain.value = 0.32;
        const echoTone = ctx.createBiquadFilter();
        echoTone.type = "lowpass";
        echoTone.frequency.value = 2400;
        this.lead.connect(this.tonal);
        this.lead.connect(verb);
        this.lead.connect(this.echo);
        this.echo.connect(echoTone);
        echoTone.connect(feedback);
        feedback.connect(this.echo);
        echoTone.connect(this.tonal);

        // Level meter for the radio's speaker.
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 512;
        comp.connect(this.analyser);
        this.data = new Float32Array(this.analyser.fftSize);

        this.noiseBuffer = this.noise(ctx, 2);
        this.crackleBuffer = this.crackle(ctx, 6);
        this.applyTempo();
    }

    impulse(ctx, seconds) {
        const len = Math.floor(ctx.sampleRate * seconds);
        const buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = buf.getChannelData(c);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
        }
        return buf;
    }

    noise(ctx, seconds) {
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        return buf;
    }

    // Vinyl: sparse clicks and pops over a quiet, warm hiss.
    crackle(ctx, seconds) {
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
        const d = buf.getChannelData(0);
        let hiss = 0;
        for (let i = 0; i < d.length; i++) {
            hiss = hiss * 0.96 + (Math.random() * 2 - 1) * 0.04;
            d[i] = hiss * 0.5;
            if (Math.random() < 22 / ctx.sampleRate) {
                const amp = rand(0.15, 0.6) * (chance(0.5) ? 1 : -1);
                const len = Math.floor(rand(2, 12));
                for (let j = 0; j < len && i + j < d.length; j++) d[i + j] += amp * (1 - j / len);
            }
        }
        return buf;
    }

    applyTempo() {
        this.beat = 60 / this.track.bpm;
        this.step16 = this.beat / 4;
        this.echo.delayTime.value = this.beat * 0.75;
    }

    // ---- transport ----
    play() {
        const ctx = this.sound.context();
        if (!ctx || this.playing) return;
        if (!this.out) this.build(ctx);
        this.playing = true;
        this.step = 0;
        this.nextTime = ctx.currentTime + 0.12;
        this.anchor = this.nextTime;
        this.out.gain.cancelScheduledValues(ctx.currentTime);
        this.out.gain.setValueAtTime(this.out.gain.value, ctx.currentTime);
        this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.8);
        this.startCrackle();
        clearInterval(this.timer);
        this.timer = setInterval(() => this.schedule(), 25);
        this.schedule();
        this.changed();
    }

    pause() {
        if (!this.playing) return;
        const ctx = this.ctx;
        this.playing = false;
        this.out.gain.cancelScheduledValues(ctx.currentTime);
        this.out.gain.setValueAtTime(this.out.gain.value, ctx.currentTime);
        this.out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
        clearInterval(this.timer);
        const crackle = this.crackleSource;
        this.crackleSource = null;
        setTimeout(() => { if (crackle) crackle.stop(); }, 450);
        this.changed();
    }

    toggle() {
        if (this.playing) this.pause();
        else this.play();
        return this.playing;
    }

    // The next track, from the next bar (playing) or straight away (paused).
    next() {
        this.index = (this.index + 1) % TRACKS.length;
        if (this.playing) this.pending = TRACKS[this.index];
        else {
            this.track = TRACKS[this.index];
            if (this.out) this.applyTempo();
        }
        this.dial = TRACKS[this.index].dial;
        this.changed();
    }

    startCrackle() {
        const src = this.ctx.createBufferSource();
        src.buffer = this.crackleBuffer;
        src.loop = true;
        const g = this.ctx.createGain();
        g.gain.value = 0.11;
        src.connect(g);
        g.connect(this.out);
        src.start();
        this.crackleSource = src;
    }

    // ---- scheduling ----
    schedule() {
        const ctx = this.ctx;
        const ahead = document.hidden ? 1.6 : 0.2;
        while (this.nextTime < ctx.currentTime + ahead) {
            this.playStep(this.step, this.nextTime);
            this.nextTime += this.step16;
            this.step++;
        }
    }

    playStep(step, t) {
        const pos = step % 16;
        if (pos === 0) this.newBar(step / 16, t);
        const bar = this.bar;
        // Swing the off-beat eighths.
        const at = pos % 4 === 2 ? t + SWING * this.step16 : t;

        if (!this.breakBar) {
            if (this.kicks.includes(pos)) this.kick(at, pos === 0 ? 1 : 0.8);
            if (pos === 4 || pos === 12) this.snare(at, 1);
            if (pos === 15 && chance(0.25)) this.snare(at, 0.28);
            if (pos % 2 === 0) {
                const open = pos === 14 && bar % 4 === 3;
                this.hat(at, open ? 0.7 : pos % 4 === 0 ? 0.75 : rand(0.4, 0.6), open);
            } else if (chance(0.12)) this.hat(at, 0.25, false);
        }

        const chord = this.track.chords[bar % 4];
        const root = this.track.bass[bar % 4];
        // Chords: struck on the one, sometimes again on the and of three.
        if (pos === 0) this.chord(chord, at, this.beat * (this.restrike ? 2.4 : 3.9), 1);
        if (pos === 10 && this.restrike) this.chord(chord, at, this.beat * 1.5, 0.7);
        // Bass: root on the one, a push on the and of three, sometimes a walk up.
        if (pos === 0) this.bass(root, at, this.beat * 1.6, 1);
        if (pos === 10) this.bass(chance(0.3) ? root + 7 : root, at, this.beat * 1.1, 0.8);
        if (pos === 14 && chance(0.35)) this.bass(this.track.bass[(bar + 1) % 4] - 1, at, this.beat * 0.4, 0.6);
        // Melody: a few notes, mostly on eighths, more in the second half of a phrase.
        if (pos % 2 === 0 && !this.breakBar && chance(this.density)) this.melody(at);
    }

    newBar(bar, t) {
        this.bar = bar;
        // Track change lands on the bar line.
        if (this.pending) {
            this.track = this.pending;
            this.pending = null;
            this.applyTempo();
            this.anchor = t;
            this.melodyIndex = null;
        }
        this.kicks = chance(0.65) ? [0, 10] : chance(0.5) ? [0, 7, 10] : [0, 3, 10];
        this.restrike = chance(0.45);
        // Every sixteen bars, now and then, the drums drop out for a bar.
        this.breakBar = bar % 16 === 15 && chance(0.5);
        this.density = bar % 8 >= 4 ? 0.3 : 0.14;
    }

    // ---- instruments ----
    env(t, attack, peak, decay, sustain, end) {
        const g = this.ctx.createGain();
        const hold = Math.max(peak * sustain, 0.0002);
        // A short note ends before its decay would: cut the decay at the release.
        const decayEnd = Math.max(t + attack + 0.005, Math.min(t + attack + decay, end));
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + attack);
        g.gain.exponentialRampToValueAtTime(hold, decayEnd);
        g.gain.setValueAtTime(hold, Math.max(end, decayEnd));
        g.gain.exponentialRampToValueAtTime(0.0001, Math.max(end, decayEnd) + 0.25);
        return g;
    }

    osc(type, freq, t, end, dest, detune = 0) {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        o.detune.value = detune;
        o.connect(dest);
        o.start(t);
        o.stop(end + 0.3);
        return o;
    }

    // Electric piano: a sine body, a soft triangle, and a bell-like tine that fades
    // fast. Notes are strummed a few ms apart.
    chord(notes, t, length, vel) {
        notes.forEach((n, i) => {
            const at = t + i * rand(0.006, 0.018);
            const end = at + length;
            const v = vel * rand(0.75, 1);
            const g = this.env(at, 0.008, 0.075 * v, 1.1, 0.4, end);
            g.connect(this.keys);
            const detune = rand(-5, 5);
            this.osc("sine", hz(n), at, end, g, detune);
            const soft = this.ctx.createGain();
            soft.gain.value = 0.25;
            soft.connect(g);
            this.osc("triangle", hz(n), at, end, soft, detune);
            const tine = this.env(at, 0.004, 0.02 * v, 0.35, 0.05, at + 0.4);
            tine.connect(this.keys);
            this.osc("sine", hz(n) * 4.01, at, at + 0.4, tine);
        });
    }

    bass(note, t, length, vel) {
        const end = t + length;
        const g = this.env(t, 0.012, 0.32 * vel, 0.25, 0.55, end);
        const lp = this.ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 520;
        g.connect(lp);
        lp.connect(this.tonal);
        this.osc("sine", hz(note), t, end, g);
        const grit = this.ctx.createGain();
        grit.gain.value = 0.18;
        grit.connect(g);
        this.osc("triangle", hz(note) * 2, t, end, grit);
    }

    // A walk around the track's pentatonic scale, a step or two at a time.
    melody(t) {
        const scale = this.track.scale;
        if (this.melodyIndex == null) this.melodyIndex = Math.floor(scale.length / 2);
        const move = [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)];
        this.melodyIndex = Math.min(scale.length - 1, Math.max(0, this.melodyIndex + move));
        const note = scale[this.melodyIndex] - 12;
        const length = this.beat * (chance(0.3) ? 1 : 0.5);
        const end = t + length;
        const g = this.env(t, 0.01, 0.07 * rand(0.7, 1), 0.4, 0.3, end);
        g.connect(this.lead);
        this.osc("triangle", hz(note), t, end, g);
        const sine = this.ctx.createGain();
        sine.gain.value = 0.6;
        sine.connect(g);
        this.osc("sine", hz(note) * 2, t, end, sine);
    }

    kick(t, vel) {
        const o = this.ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(130, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.85 * vel, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        o.connect(g);
        g.connect(this.drums);
        o.start(t);
        o.stop(t + 0.45);
    }

    noiseHit(t, filterType, freq, q, peak, decay) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = filterType;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        src.connect(f);
        f.connect(g);
        g.connect(this.drums);
        src.start(t, rand(0, 1.5));
        src.stop(t + decay + 0.05);
    }

    snare(t, vel) {
        this.noiseHit(t, "bandpass", 1800, 0.7, 0.42 * vel, 0.2);
        const o = this.ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(200, t);
        o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        o.connect(g);
        g.connect(this.drums);
        o.start(t);
        o.stop(t + 0.15);
    }

    hat(t, vel, open) {
        this.noiseHit(t, "highpass", 7600, 0.5, 0.09 * vel, open ? 0.24 : 0.045);
    }

    // ---- for the room ----
    // How loud it is right now (0..~0.5), for the radio's speaker.
    level() {
        if (!this.analyser || !this.playing) return 0;
        this.analyser.getFloatTimeDomainData(this.data);
        let sum = 0;
        for (let i = 0; i < this.data.length; i++) sum += this.data[i] * this.data[i];
        return Math.sqrt(sum / this.data.length);
    }

    // Where in the beat it is (0..1), for heads that nod along.
    beatPhase() {
        if (!this.playing || !this.ctx) return null;
        const t = this.ctx.currentTime - this.anchor;
        if (t < 0) return null;
        return (t / this.beat) % 1;
    }
}
