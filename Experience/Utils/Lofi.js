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
// Each track has its own feel, not just its own chords:
//   tone     how open the dusty low-pass is (darker below ~3 kHz)
//   swing    how late the off-beat eighths land (0 straight, 0.5 heavy shuffle)
//   keys     electric-piano voice: "warm" (round), "dark" (soft, slow), "bright" (bell tines)
//   drums    "boom" (classic boom-bap), "lazy" (sparse, laid back), "brush" (soft, 16th
//            hats), "punch" (busier kick, harder snare)
//   bass     "root" (roots and pushes), "long" (held notes), "walk" (walking line),
//            "eighths" (driving eighths with octave jumps)
//   lead     melody voice: "soft" (triangle), "muted" (filtered square), "bell", "pluck"
//   crackle  vinyl level; rain: a rain bed under the track
const TRACKS = [
    {
        title: "Cat Nap", bpm: 74, dial: 0.15, tone: 5200, swing: 0.34, crackle: 0.11,
        keys: "warm", drums: "boom", bass: "root", lead: "soft", density: 1,
        chords: [[52, 55, 59, 62], [55, 59, 60, 64], [53, 57, 60, 64], [53, 57, 59, 64]],
        roots: [36, 33, 38, 31], scale: [72, 74, 76, 79, 81, 84, 86],
    },
    {
        title: "Night Shift", bpm: 66, dial: 0.4, tone: 2400, swing: 0.5, crackle: 0.2,
        keys: "dark", drums: "lazy", bass: "long", lead: "muted", density: 0.7,
        chords: [[56, 60, 63, 67], [56, 60, 61, 65], [55, 60, 61, 65], [55, 60, 63, 70]],
        roots: [41, 34, 39, 32], scale: [72, 75, 77, 79, 82, 84, 87],
    },
    {
        title: "Window Rain", bpm: 80, dial: 0.65, tone: 6500, swing: 0.22, crackle: 0.05, rain: true,
        keys: "bright", drums: "brush", bass: "walk", lead: "bell", density: 1.2,
        chords: [[54, 57, 61, 64], [54, 57, 61, 62], [55, 59, 62, 66], [55, 61, 66, 71]],
        roots: [38, 35, 40, 33], scale: [74, 76, 78, 81, 83, 86, 88],
    },
    {
        title: "Render Queue", bpm: 90, dial: 0.9, tone: 7800, swing: 0.14, crackle: 0.05,
        keys: "warm", drums: "punch", bass: "eighths", lead: "pluck", density: 1.3,
        chords: [[55, 58, 62, 65], [51, 55, 58, 62], [56, 60, 63, 67], [56, 62, 67, 72]],
        roots: [39, 36, 41, 34], scale: [75, 77, 79, 82, 84, 87, 89],
    },
];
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

    get title() {
        return this.track.title;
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
        dust.frequency.value = this.track.tone;
        dust.Q.value = 0.4;
        dust.connect(shaper);
        this.dust = dust;

        // Vinyl crackle and the rain bed, at each track's level.
        this.crackleGain = ctx.createGain();
        this.crackleGain.gain.value = this.track.crackle;
        this.crackleGain.connect(out);
        this.rainGain = ctx.createGain();
        this.rainGain.gain.value = 0;
        this.rainGain.connect(out);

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
        this.rainBuffer = this.rain(ctx, 5);
        this.applyTrack();
    }

    // Rain on a window: a soft wash of filtered noise with drops ticking through it.
    rain(ctx, seconds) {
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
        const d = buf.getChannelData(0);
        let lo = 0;
        let hi = 0;
        for (let i = 0; i < d.length; i++) {
            const n = Math.random() * 2 - 1;
            lo = lo * 0.985 + n * 0.015;
            hi = n - lo;
            d[i] = lo * 1.6 + hi * 0.05;
            if (Math.random() < 60 / ctx.sampleRate) {
                const amp = rand(0.08, 0.3);
                const len = Math.floor(rand(30, 120));
                for (let j = 0; j < len && i + j < d.length; j++) d[i + j] += amp * Math.sin(j * 0.9) * Math.exp(-j / (len * 0.25));
            }
        }
        return buf;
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

    // Tempo, tone, crackle and the rain bed for the current track.
    applyTrack() {
        const tr = this.track;
        this.beat = 60 / tr.bpm;
        this.step16 = this.beat / 4;
        this.echo.delayTime.value = this.beat * 0.75;
        const now = this.ctx.currentTime;
        this.dust.frequency.setTargetAtTime(tr.tone, now, 0.05);
        this.crackleGain.gain.setTargetAtTime(tr.crackle, now, 0.05);
        this.rainGain.gain.setTargetAtTime(tr.rain ? 0.32 : 0, now, 0.3);
        this.melodyIndex = null;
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
        this.applyTrack();
        this.startBeds();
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
        const beds = this.beds || [];
        this.beds = null;
        setTimeout(() => beds.forEach((b) => b.stop()), 450);
        this.changed();
    }

    toggle() {
        if (this.playing) this.pause();
        else this.play();
        return this.playing;
    }

    // The next track, straight away: a quick dip, the new track from its first bar.
    next() {
        this.index = (this.index + 1) % TRACKS.length;
        this.track = TRACKS[this.index];
        this.dial = this.track.dial;
        if (this.out) {
            if (this.playing) {
                const now = this.ctx.currentTime;
                const g = this.out.gain;
                g.cancelScheduledValues(now);
                g.setValueAtTime(g.value, now);
                g.linearRampToValueAtTime(0, now + 0.18);
                g.linearRampToValueAtTime(1, now + 0.9);
                // Notes already queued play out under the dip.
                this.step = 0;
                this.nextTime = now + 0.22;
                this.anchor = this.nextTime;
            }
            this.applyTrack();
        }
        this.changed();
    }

    // Looping beds under the music: vinyl crackle and rain (silent unless the track
    // has rain).
    startBeds() {
        this.beds = [[this.crackleBuffer, this.crackleGain], [this.rainBuffer, this.rainGain]].map(([buffer, dest]) => {
            const src = this.ctx.createBufferSource();
            src.buffer = buffer;
            src.loop = true;
            src.connect(dest);
            src.start();
            return src;
        });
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
        const tr = this.track;
        // Swing the off-beat eighths (and, lightly, the odd sixteenths).
        const at = pos % 4 === 2 ? t + tr.swing * this.step16 : pos % 2 === 1 ? t + tr.swing * 0.3 * this.step16 : t;

        if (!this.breakBar) this.drumStep(tr.drums, pos, bar, at);

        const chord = tr.chords[bar % 4];
        const root = tr.roots[bar % 4];
        const nextRoot = tr.roots[(bar + 1) % 4];
        // Chords: struck on the one, sometimes again on the and of three.
        if (pos === 0) this.chord(chord, at, this.beat * (this.restrike ? 2.4 : 3.9), 1);
        if (pos === 10 && this.restrike) this.chord(chord, at, this.beat * 1.5, 0.7);
        this.bassStep(tr.bass, pos, root, nextRoot, at);
        // Melody: a few notes, mostly on eighths, more in the second half of a phrase.
        if (pos % 2 === 0 && !this.breakBar && chance(this.density * tr.density)) this.melody(at);
    }

    drumStep(style, pos, bar, at) {
        const kicks = style === "punch" ? [0, 3, 8, 10] : style === "lazy" ? [0, 7] : this.kicks;
        if (kicks.includes(pos)) this.kick(at, pos === 0 ? 1 : 0.8, style === "punch" ? 1.15 : 1);
        if (style === "lazy") {
            // Snare only on three, hats on the quarters.
            if (pos === 8) this.snare(at, 0.85, 0.7);
            if (pos % 4 === 0) this.hat(at, 0.5, false);
            if (pos === 14 && chance(0.3)) this.hat(at, 0.4, true);
            return;
        }
        if (pos === 4 || pos === 12) this.snare(at, style === "punch" ? 1.2 : style === "brush" ? 0.6 : 1, style === "brush" ? 1.6 : 1);
        if (pos === 15 && chance(0.25)) this.snare(at, 0.28);
        if (style === "brush") {
            // Soft sixteenth hats, accent on the beat.
            this.hat(at, pos % 4 === 0 ? 0.6 : rand(0.25, 0.45), false);
            return;
        }
        if (pos % 2 === 0) {
            const open = pos === 14 && bar % 4 === 3;
            this.hat(at, open ? 0.7 : pos % 4 === 0 ? 0.75 : rand(0.4, 0.6), open);
        } else if (chance(style === "punch" ? 0.3 : 0.12)) this.hat(at, 0.3, false);
    }

    bassStep(style, pos, root, nextRoot, at) {
        if (style === "long") {
            if (pos === 0) this.bass(root, at, this.beat * 3.6, 1);
            return;
        }
        if (style === "walk") {
            // A note a beat, walking toward the next bar's root.
            const line = [root, root + 4, root + 7, nextRoot - 1];
            if (pos % 4 === 0) this.bass(line[pos / 4], at, this.beat * 0.9, pos === 0 ? 1 : 0.75);
            return;
        }
        if (style === "eighths") {
            if (pos % 2 === 0) this.bass(pos % 8 === 6 ? root + 12 : root, at, this.beat * 0.42, pos % 4 === 0 ? 1 : 0.7);
            return;
        }
        // Root on the one, a push on the and of three, sometimes a step up into the next.
        if (pos === 0) this.bass(root, at, this.beat * 1.6, 1);
        if (pos === 10) this.bass(chance(0.3) ? root + 7 : root, at, this.beat * 1.1, 0.8);
        if (pos === 14 && chance(0.35)) this.bass(nextRoot - 1, at, this.beat * 0.4, 0.6);
    }

    newBar(bar, t) {
        this.bar = bar;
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
        const voice = this.track.keys;
        const attack = voice === "dark" ? 0.035 : 0.008;
        const body = voice === "dark" ? 0.6 : 0.25; // triangle under the sine
        const tineLevel = voice === "bright" ? 0.05 : voice === "dark" ? 0.006 : 0.02;
        notes.forEach((n, i) => {
            const at = t + i * rand(0.006, voice === "dark" ? 0.04 : 0.018);
            const end = at + length;
            const v = vel * rand(0.75, 1);
            const g = this.env(at, attack, 0.075 * v, 1.1, 0.4, end);
            g.connect(this.keys);
            const detune = rand(-5, 5);
            this.osc("sine", hz(n), at, end, g, detune);
            const soft = this.ctx.createGain();
            soft.gain.value = body;
            soft.connect(g);
            this.osc("triangle", hz(n), at, end, soft, detune);
            const tine = this.env(at, 0.004, tineLevel * v, 0.35, 0.05, at + 0.4);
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
        const voice = this.track.lead;
        const length = this.beat * (voice === "pluck" ? 0.25 : chance(0.3) ? 1 : 0.5);
        const end = t + length;
        const v = rand(0.7, 1);
        if (voice === "bell") {
            // Bell: sine partials that ring on after the note.
            const g = this.env(t, 0.004, 0.06 * v, 1.2, 0.05, end + 0.6);
            g.connect(this.lead);
            [[1, 1], [2.76, 0.35], [5.4, 0.12]].forEach(([ratio, level]) => {
                const k = this.ctx.createGain();
                k.gain.value = level;
                k.connect(g);
                this.osc("sine", hz(note + 12) * ratio, t, end + 0.6, k);
            });
            return;
        }
        if (voice === "muted" || voice === "pluck") {
            // Muted: a square through a low filter. Pluck: a saw with a filter that snaps shut.
            const f = this.ctx.createBiquadFilter();
            f.type = "lowpass";
            f.Q.value = voice === "pluck" ? 4 : 0.7;
            f.frequency.setValueAtTime(voice === "pluck" ? 3200 : 900, t);
            f.frequency.exponentialRampToValueAtTime(voice === "pluck" ? 400 : 700, t + 0.2);
            const g = this.env(t, 0.006, (voice === "pluck" ? 0.05 : 0.045) * v, 0.3, 0.3, end);
            f.connect(g);
            g.connect(this.lead);
            this.osc(voice === "pluck" ? "sawtooth" : "square", hz(note), t, end, f);
            return;
        }
        const g = this.env(t, 0.01, 0.07 * v, 0.4, 0.3, end);
        g.connect(this.lead);
        this.osc("triangle", hz(note), t, end, g);
        const sine = this.ctx.createGain();
        sine.gain.value = 0.6;
        sine.connect(g);
        this.osc("sine", hz(note) * 2, t, end, sine);
    }

    kick(t, vel, punch = 1) {
        const o = this.ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(130 * punch, t);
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

    // ring: 1 a tight snare, higher a longer, brushier tail.
    snare(t, vel, ring = 1) {
        this.noiseHit(t, "bandpass", ring > 1 ? 2600 : 1800, ring > 1 ? 0.5 : 0.7, 0.42 * vel, 0.2 * ring);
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
