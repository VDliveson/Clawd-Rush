// Claude Rush audio: every sound, the music and the ambience are synthesized live with Web Audio.
// (Anthropic publishes no official Claude/Clawd sounds, so nothing here claims to be one.)

const BPM = 112, STEP16 = 60 / BPM / 4;
// A minor progression: Am F C G (root Hz, chord tones as semitone offsets from the root)
const CHORDS = [[110, [0, 3, 7, 12]], [87.31, [0, 4, 7, 12]], [130.81, [0, 4, 7, 12]], [98, [0, 4, 7, 12]]];
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];
const semi = (f, s) => f * Math.pow(2, s / 12);

export class GameAudio {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.mode = 'menu';      // menu | play | pause | over
    this.intensity = 0;      // 0..1, drives how many music layers play
    this.night = 0;
    this.amb = { wind: 0.3, rain: 0, birds: 0, crickets: 0, chimes: 0 };
    this.step = 0;
  }

  // Must run from a user gesture (browser autoplay rules)
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iOS: play even with the silent switch on (WebKit's default 'ambient' is muted by it)
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.musicFilter = ctx.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 9000;
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.musicFilter).connect(this.master);
    this.ambBus = ctx.createGain(); this.ambBus.connect(this.master);
    this.applyVolumes();

    // 2s of white noise, reused by every noisy sound
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Continuous beds: wind (band-passed noise), rain (high-passed noise), crickets (pulsed sine)
    const loopNoise = () => { const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(); return s; };
    const windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 380; windF.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    loopNoise().connect(windF).connect(this.windGain).connect(this.ambBus);
    this.windF = windF;
    // rain bed: a soft low-mid wash (real rain is mostly 300 Hz-3 kHz); the old 1.4-9 kHz hiss sat right on top of every sound effect.
    // The drops themselves are the random patter in tick()
    const rainHP = ctx.createBiquadFilter(); rainHP.type = 'highpass'; rainHP.frequency.value = 350;
    const rainLP = ctx.createBiquadFilter(); rainLP.type = 'lowpass'; rainLP.frequency.value = 2800;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
    loopNoise().connect(rainHP).connect(rainLP).connect(this.rainGain).connect(this.ambBus);
    const cr = ctx.createOscillator(); cr.frequency.value = 4300;
    const crPulse = ctx.createGain(); crPulse.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 13;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.5;
    lfo.connect(lfoAmt).connect(crPulse.gain);
    this.cricketGain = ctx.createGain(); this.cricketGain.gain.value = 0;
    cr.connect(crPulse).connect(this.cricketGain).connect(this.ambBus);
    cr.start(); lfo.start();

    this.nextTime = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 25);
  }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * 0.8, t, 0.1);
    this.ambBus.gain.setTargetAtTime(s.sfx * 0.9, t, 0.1);
  }

  setMusic(mode, intensity, night) {
    this.mode = mode; this.intensity = intensity; this.night = night;
    if (!this.ctx) return;
    const cut = mode === 'pause' ? 900 : mode === 'over' ? 1600 : 9000 - night * 5500;
    this.musicFilter.frequency.setTargetAtTime(cut, this.ctx.currentTime, 0.4);
  }

  setAmbience(a) {
    Object.assign(this.amb, a);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(this.amb.wind * 0.22, t, 0.8);
    this.windF.frequency.setTargetAtTime(300 + this.amb.wind * 300, t, 1);
    this.rainGain.gain.setTargetAtTime(this.amb.rain * 0.06, t, 0.8);
    this.cricketGain.gain.setTargetAtTime(this.amb.crickets * 0.012, t, 1.5);
  }

  // --- building blocks ---
  tone({ f1, f2 = f1, dur, type = 'square', vol = 0.1, at = 0, bus = this.sfxBus, attack = 0.004, cutoff = 0 }) {
    const ctx = this.ctx; if (!ctx) return;
    const t = (at || ctx.currentTime) + 0.0, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(f2, 1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o.connect(g);
    if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; node = g.connect(f); }
    node.connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise({ dur, vol = 0.1, at = 0, type = 'bandpass', f1 = 1000, f2 = f1, q = 1, bus = this.sfxBus }) {
    const ctx = this.ctx; if (!ctx) return;
    const t = at || ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // --- sound effects ---
  // Briefly dip the music so a gameplay sound cuts through the kick drum
  duckMusic(depth = 0.45, hold = 0.12) {
    if (!this.ctx) return;
    const g = this.musicBus.gain, t = this.ctx.currentTime, full = this.settings.music * 0.8;
    g.cancelScheduledValues(t); g.setTargetAtTime(full * depth, t, 0.01); g.setTargetAtTime(full, t + hold, 0.12);
  }
  jump() { // springy upward "boing": was 0.07 and got buried under the music
    this.tone({ f1: 300, f2: 900, dur: 0.14, vol: 0.17, cutoff: 3800 });
    this.tone({ f1: 600, f2: 1500, dur: 0.1, type: 'triangle', vol: 0.09 });
    this.noise({ dur: 0.1, vol: 0.06, f1: 1200, f2: 3200, q: 0.8 });
    this.duckMusic();
  }
  land(impact) {
    this.tone({ f1: 140, f2: 50, dur: 0.12, type: 'sine', vol: 0.12 + impact * 0.2 });
    this.noise({ dur: 0.09, vol: 0.04 + impact * 0.08, type: 'lowpass', f1: 900, f2: 300 });
  }
  slide() { this.noise({ dur: 0.35, vol: 0.09, f1: 2200, f2: 600, q: 0.7 }); }
  gem(combo) {
    // coin "ka-ching": short note then a ringing fourth above; combo raises the pitch
    const f = semi(988, PENTA[Math.min(combo, PENTA.length - 1)] + 12 * Math.floor(combo / PENTA.length) % 24), t = this.ctx?.currentTime ?? 0;
    this.tone({ f1: f, dur: 0.07, type: 'square', vol: 0.07, cutoff: 5000 });
    this.tone({ f1: f * 4 / 3, dur: 0.32, type: 'square', vol: 0.07, at: t + 0.065, cutoff: 5000 });
    this.tone({ f1: f * 8 / 3, dur: 0.22, type: 'sine', vol: 0.05, at: t + 0.065 });
    this.duckMusic(0.7, 0.08);
  }
  power() {
    const t = this.ctx?.currentTime ?? 0;
    [0, 4, 7, 12, 16].forEach((s, i) => this.tone({ f1: semi(523, s), dur: 0.16, type: 'square', vol: 0.05, at: t + i * 0.05, cutoff: 4000 }));
  }
  shieldBreak() {
    this.noise({ dur: 0.4, vol: 0.14, type: 'highpass', f1: 3000, f2: 6000 });
    const t = this.ctx?.currentTime ?? 0;
    [2637, 3136, 2093].forEach((f, i) => this.tone({ f1: f, dur: 0.25, type: 'sine', vol: 0.05, at: t + i * 0.03 }));
  }
  impact(k = 1) { // collision: body thump + sharp crack + a cartoon "bonk"; k scales it (smash < shield < crash)
    this.tone({ f1: 170, f2: 38, dur: 0.22, type: 'sine', vol: 0.45 * k, attack: 0.002 });
    this.noise({ dur: 0.09, vol: 0.3 * k, f1: 2600, f2: 900, q: 0.9 });
    this.tone({ f1: 520, f2: 260, dur: 0.12, type: 'square', vol: 0.06 * k, cutoff: 2200 });
    this.duckMusic(0.25, 0.25);
  }
  hit() {
    this.impact(1.2);
    this.noise({ dur: 0.5, vol: 0.22, type: 'lowpass', f1: 1600, f2: 120 });
    this.tone({ f1: 220, f2: 55, dur: 0.6, type: 'sawtooth', vol: 0.08, cutoff: 1200 });
  }
  milestone() { const t = this.ctx?.currentTime ?? 0; this.tone({ f1: 660, dur: 0.1, vol: 0.06, at: t }); this.tone({ f1: 990, dur: 0.16, vol: 0.06, at: t + 0.09 }); }
  achievement() {
    const t = this.ctx?.currentTime ?? 0;
    [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.32]].forEach(([f, d]) => this.tone({ f1: f, dur: 0.3, type: 'triangle', vol: 0.08, at: t + d }));
  }
  click() { this.tone({ f1: 1200, dur: 0.04, type: 'square', vol: 0.03, cutoff: 3000 }); }
  hover() { this.tone({ f1: 1800, dur: 0.025, type: 'sine', vol: 0.012 }); }
  swoosh() { this.noise({ dur: 0.24, vol: 0.035, f1: 700, f2: 2600, q: 0.9 }); } // UI screen change
  // near miss: time slows, a falling whoosh and the music dips under it
  slowmo() {
    this.tone({ f1: 420, f2: 90, dur: 0.7, type: 'sine', vol: 0.08 });
    this.noise({ dur: 0.6, vol: 0.08, f1: 2200, f2: 260, q: 1.2 });
    this.duckMusic(0.3, 0.45);
  }
  // the Rogue King: a far-off rumble, a roar, earth-shaking stomps, things crumbling, and a fanfare when you get away
  rumble(dur = 1.2) { this.noise({ dur, vol: 0.22, type: 'lowpass', f1: 220, f2: 60 }); }
  roar() {
    this.tone({ f1: 95, f2: 52, dur: 1.5, type: 'sawtooth', vol: 0.16, cutoff: 700, attack: 0.08 });
    this.tone({ f1: 71, f2: 41, dur: 1.6, type: 'sawtooth', vol: 0.12, cutoff: 500, attack: 0.1 });
    this.noise({ dur: 1.4, vol: 0.24, type: 'lowpass', f1: 900, f2: 140 });
    this.duckMusic(0.35, 0.9);
  }
  stomp() {
    this.tone({ f1: 75, f2: 30, dur: 0.4, type: 'sine', vol: 0.34 });
    this.noise({ dur: 0.32, vol: 0.22, type: 'lowpass', f1: 450, f2: 80 });
    this.duckMusic(0.55, 0.08);
  }
  crumble() {
    const t = this.ctx?.currentTime ?? 0;
    for (let i = 0; i < 5; i++) this.noise({ dur: 0.12, vol: 0.06, f1: 500 + i * 220, f2: 250, q: 2, at: t + i * 0.06 + Math.random() * 0.03 });
  }
  breath() { // dragon fire: a roaring rush of flame
    this.noise({ dur: 0.8, vol: 0.2, type: 'bandpass', f1: 700, f2: 250, q: 0.6 });
    this.noise({ dur: 0.6, vol: 0.08, type: 'highpass', f1: 3000, f2: 1500 });
    this.tone({ f1: 90, f2: 60, dur: 0.7, type: 'sawtooth', vol: 0.05, cutoff: 500 });
  }
  zap() { // shadow teleport: a dark warble swallowed in a flash
    this.tone({ f1: 900, f2: 120, dur: 0.3, type: 'sawtooth', vol: 0.06, cutoff: 2500 });
    this.tone({ f1: 180, f2: 1400, dur: 0.22, type: 'sine', vol: 0.06 });
    this.noise({ dur: 0.25, vol: 0.06, f1: 1800, f2: 400, q: 3 });
  }
  rev(on) { // bike: electric whine rising on pickup, falling when the charge runs out
    const [a, b] = on ? [90, 520] : [420, 70];
    this.tone({ f1: a, f2: b, dur: 0.7, type: 'sawtooth', vol: 0.06, cutoff: 1800 });
    this.tone({ f1: a * 2, f2: b * 2, dur: 0.6, type: 'square', vol: 0.025, cutoff: 2600 });
    if (on) this.noise({ dur: 0.4, vol: 0.05, f1: 3000, f2: 800, q: 0.8 });
  }
  escape() {
    const t = this.ctx?.currentTime ?? 0;
    [[523, 0], [659, 0.08], [784, 0.16], [1047, 0.26], [1319, 0.36]].forEach(([f, d]) => this.tone({ f1: f, dur: 0.32, type: 'triangle', vol: 0.08, at: t + d }));
    [1047, 1319, 1568].forEach(f => this.tone({ f1: f, dur: 0.8, type: 'sine', vol: 0.04, at: t + 0.46 }));
  }
  closeCall() { this.noise({ dur: 0.25, vol: 0.1, f1: 400, f2: 3000, q: 1.5 }); }
  thunder(at = 0) {
    const t = (this.ctx?.currentTime ?? 0) + at;
    this.noise({ dur: 2.6, vol: 0.35, type: 'lowpass', f1: 500, f2: 60, at: t, bus: this.ambBus });
    this.noise({ dur: 0.3, vol: 0.2, type: 'lowpass', f1: 2500, f2: 400, at: t, bus: this.ambBus });
  }

  // --- music + ambient events, scheduled slightly ahead of time ---
  tick() {
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.scheduleStep(this.step, this.nextTime);
      this.nextTime += STEP16;
      this.step++;
    }
    // Ambient one-shots (roughly per 25ms tick)
    if (this.amb.birds > 0 && Math.random() < 0.012 * this.amb.birds) {
      const t = ctx.currentTime, f = 2200 + Math.random() * 1400;
      for (let i = 0; i < 3; i++) this.tone({ f1: f, f2: f * 1.35, dur: 0.07, type: 'sine', vol: 0.02, at: t + i * 0.09, bus: this.ambBus });
    }
    if (this.amb.rain > 0) for (let i = 0; i < 3; i++) if (Math.random() < this.amb.rain * 0.55) { // drops: tiny random-pitch ticks on leaves and puddles
      const f = 1600 + Math.random() * 3800, at = ctx.currentTime + Math.random() * 0.025;
      if (Math.random() < 0.8) this.tone({ f1: f, f2: f * 0.55, dur: 0.012 + Math.random() * 0.02, type: 'sine', vol: 0.004 + Math.random() * 0.01, at, bus: this.ambBus, attack: 0.001 });
      else this.noise({ dur: 0.04, vol: 0.02 + Math.random() * 0.02, f1: 900 + Math.random() * 1500, q: 2.5, at, bus: this.ambBus }); // a fatter plop
    }
    if (this.amb.chimes > 0 && Math.random() < 0.01 * this.amb.chimes) {
      this.tone({ f1: semi(1046, PENTA[Math.floor(Math.random() * PENTA.length)]), dur: 1.6, type: 'sine', vol: 0.025, bus: this.ambBus, attack: 0.01 });
    }
  }

  scheduleStep(step, t) {
    const s = step % 16, bar = Math.floor(step / 16) % 4, [root, tones] = CHORDS[bar];
    const m = this.musicBus, I = this.intensity;
    if (this.mode !== 'play') {
      // Calm pad: one soft detuned chord per bar
      if (s === 0) tones.slice(0, 3).forEach(st => [-6, 6].forEach(det =>
        this.tone({ f1: semi(root * 2, st + det / 100), dur: STEP16 * 16, type: 'sawtooth', vol: 0.018, at: t, bus: m, attack: 0.6, cutoff: 1400 })));
      if (s % 4 === 2 && this.mode === 'menu') this.tone({ f1: semi(root * 4, tones[(step / 4 | 0) % 4]), dur: 0.5, type: 'triangle', vol: 0.02, at: t, bus: m });
      return;
    }
    // Drums
    if (s % 4 === 0) { this.tone({ f1: 150, f2: 42, dur: 0.16, type: 'sine', vol: 0.32, at: t, bus: m }); }
    if (I > 0.25 && (s === 4 || s === 12)) this.noise({ dur: 0.13, vol: 0.09, f1: 1900, q: 0.9, at: t, bus: m });
    if (I > 0.1 && s % 2 === 0) this.noise({ dur: 0.03, vol: 0.03 + I * 0.02, type: 'highpass', f1: 7500, at: t, bus: m });
    if (I > 0.7 && s % 2 === 1) this.noise({ dur: 0.02, vol: 0.02, type: 'highpass', f1: 9000, at: t, bus: m });
    if (this.boss) { // Rogue King chase: war drums + low brass stabs over the groove
      if ([0, 3, 6, 10, 12, 14].includes(s)) this.tone({ f1: 95, f2: 50, dur: 0.24, type: 'sine', vol: 0.3, at: t, bus: m });
      if (s === 0 || s === 8) [-9, 9].forEach(det => this.tone({ f1: semi(root, det / 100), dur: STEP16 * 6, type: 'sawtooth', vol: 0.05, at: t, bus: m, attack: 0.03, cutoff: 900 }));
    }
    // Bass
    if ([0, 3, 6, 8, 11, 14].includes(s)) this.tone({ f1: s === 14 ? root * 1.5 : root, dur: STEP16 * 1.6, type: 'triangle', vol: 0.12, at: t, bus: m });
    // Arpeggio
    if (s % (I > 0.5 ? 1 : 2) === 0) {
      const note = semi(root * 4, tones[(step >> (I > 0.5 ? 0 : 1)) % tones.length]);
      this.tone({ f1: note, dur: STEP16 * 0.9, type: 'square', vol: 0.022, at: t, bus: m, cutoff: 2600 + I * 3000 });
    }
    // Lead hook every other bar once things get going
    if (I > 0.45 && bar % 2 === 1 && [0, 6, 10].includes(s)) {
      this.tone({ f1: semi(root * 4, PENTA[(s + bar) % PENTA.length]), dur: STEP16 * 3, type: 'triangle', vol: 0.035, at: t, bus: m });
    }
  }
}
