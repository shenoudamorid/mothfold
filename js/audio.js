// Every sound is synthesised here with the Web Audio API. There are no audio files.

const SCALE = [0, 2, 4, 7, 9]; // major pentatonic
const ROOT = 174.61; // F3
const CHORDS = [
  [0, 4, 7, 11], // F maj7
  [-3, 0, 4, 7], // D min7
  [-7, -3, 0, 4], // Bb maj7
  [-5, -1, 2, 9], // C 6
];
const hz = (semi) => ROOT * 2 ** (semi / 12);
const step = (i) => SCALE[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);

export class Sound {
  constructor() {
    this.ac = null;
    this.musicVol = 0.7;
    this.sfxVol = 0.9;
    this.playing = false;
    this.intensity = 0;
    this.danger = false;
    this.beat = 0;
    this.next = 0;
  }

  /** Must be called from a touch: iOS keeps audio locked until then. */
  unlock() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        // Mix with the player's own music and respect the silent switch.
        if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      } catch { /* older Safari */ }
      this.ac = new AC();
      this.build();
    }
    if (this.ac.state !== 'running' && !document.hidden) this.ac.resume().catch(() => {});
  }

  build() {
    const { ac } = this;
    this.master = ac.createDynamicsCompressor();
    this.master.threshold.value = -16;
    this.master.ratio.value = 5;
    this.master.connect(ac.destination);
    this.music = ac.createGain();
    this.music.gain.value = this.musicVol * 0.5;
    this.music.connect(this.master);
    this.sfx = ac.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(this.master);

    const len = Math.floor(ac.sampleRate * 1.9);
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    this.verb = ac.createConvolver();
    this.verb.buffer = ir;
    const wet = ac.createGain();
    wet.gain.value = 0.32;
    this.verb.connect(wet);
    wet.connect(this.master);

    const n = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const nd = n.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = n;
  }

  setVolumes(music, sfx) {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this.music.gain.setTargetAtTime(music * 0.5, t, 0.05);
    this.sfx.gain.setTargetAtTime(sfx, t, 0.02);
  }

  /** Silence everything while the app is in the background. */
  sleep(on) {
    if (!this.ac) return;
    if (on) this.ac.suspend().catch(() => {});
    else this.ac.resume().catch(() => {});
  }

  /* ---------- voices ---------- */

  tone(freq, at, dur, { type = 'sine', vol = 0.2, to = null, out = this.sfx, wet = true, attack = 0.005 } = {}) {
    const { ac } = this;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(out);
    if (wet && this.verb) g.connect(this.verbFor(out));
    o.start(at);
    o.stop(at + dur + 0.05);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }

  /** Reverb sends, scaled by the same volume as the dry signal. */
  verbFor(out) {
    if (!this.sends) this.sends = new Map();
    let s = this.sends.get(out);
    if (!s) {
      s = this.ac.createGain();
      s.connect(this.verb);
      this.sends.set(out, s);
    }
    s.gain.value = out === this.music ? this.musicVol * 0.5 : this.sfxVol;
    return s;
  }

  noise(at, dur, { from = 800, to = 800, q = 1, vol = 0.2, type = 'bandpass', out = this.sfx } = {}) {
    const { ac } = this;
    const s = ac.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(at, Math.random() * 0.8);
    s.stop(at + dur + 0.05);
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  }

  box(semi, at, vol, out = this.sfx) {
    this.tone(hz(semi + 12), at, 1.3, { vol, out });
    this.tone(hz(semi + 24) * 1.003, at, 0.5, { vol: vol * 0.3, out });
    this.tone(hz(semi + 43), at, 0.16, { vol: vol * 0.14, out });
  }

  /* ---------- effects ---------- */

  play(name, a = 0, b = 0) {
    if (!this.ac || this.ac.state !== 'running' || this.sfxVol <= 0) return;
    const t = this.ac.currentTime + 0.005;
    switch (name) {
      case 'tap': this.tone(620, t, 0.07, { vol: 0.09, to: 480, wet: false }); break;
      case 'grab': this.noise(t, 0.1, { from: 1800, to: 2600, q: 0.8, vol: 0.06 }); break;
      case 'align': this.tone(hz(step(5 + a) + 12), t, 0.12, { vol: 0.05 }); break;
      case 'lift': this.noise(t, 0.36, { from: 500, to: 2200, q: 0.7, vol: 0.2 }); break;
      case 'press':
        this.tone(130, t, 0.2, { vol: 0.42, to: 48, wet: false });
        this.noise(t, 0.12, { from: 900, to: 300, q: 0.6, vol: 0.22 });
        break;
      case 'moths': // a = how many, b = thread length
        for (let i = 0; i < Math.min(a, 8); i++) this.box(step(Math.min(b, 9) + i * 2), t + i * 0.075, 0.24);
        if (a >= 3) this.tone(hz(step(Math.min(b, 9)) - 12), t, 1.2, { type: 'triangle', vol: 0.2 });
        break;
      case 'perfect': this.box(step(12 + a), t + 0.1, 0.12); this.box(step(14 + a), t + 0.17, 0.1); break;
      case 'miss': this.tone(150, t, 0.32, { vol: 0.22, to: 72 }); this.tone(97, t + 0.05, 0.3, { type: 'triangle', vol: 0.12, to: 60 }); break;
      case 'hush': this.noise(t, 0.5, { from: 3200, to: 700, q: 0.5, vol: 0.09 }); this.tone(hz(7), t, 0.5, { vol: 0.08 }); break;
      case 'home': this.box(step(10 + Math.floor(Math.random() * 6)), t, 0.07); break;
      case 'drop': this.tone(520 + a * 60, t, 0.12, { vol: 0.09, to: 260 + a * 30 }); break;
      case 'burst': this.noise(t, 0.4, { from: 1400, to: 160, q: 0.6, vol: 0.24 }); this.tone(180, t, 0.35, { type: 'sawtooth', vol: 0.09, to: 55 }); break;
      case 'nothing': this.tone(240, t, 0.1, { vol: 0.09, to: 190, wet: false }); break;
      case 'undo': this.noise(t, 0.24, { from: 2200, to: 500, q: 0.7, vol: 0.14 }); this.tone(hz(7), t, 0.2, { vol: 0.08, to: hz(0) }); break;
      case 'cat': this.meow(t); break;
      case 'pat': this.tone(95, t, 0.18, { vol: 0.4, to: 50, wet: false }); break;
      case 'owl': this.hoot(t); this.hoot(t + 0.34); break;
      case 'wind': this.noise(t, 1.1, { from: 300, to: 1100, q: 1.6, vol: 0.18 }); break;
      case 'wish': for (let i = 0; i < 6; i++) this.box(step(18 - i), t + i * 0.055, 0.07); break;
      case 'eclipse': this.tone(hz(12), t, 0.9, { type: 'triangle', vol: 0.13, to: hz(-7) }); break;
      case 'beam': for (let i = 0; i < 4; i++) this.tone(hz(CHORDS[0][i] + 12), t + i * 0.09, 1.3, { vol: 0.07, attack: 0.2 }); break;
      case 'soaked': this.tone(82, t, 0.8, { type: 'triangle', vol: 0.32, to: 58 }); this.tone(87, t, 0.8, { type: 'triangle', vol: 0.22, to: 62 }); break;
      case 'saved': [0, 4, 7, 12].forEach((s, i) => this.box(s, t + i * 0.08, 0.2)); break;
      case 'night': [0, 4, 7, 11, 12, 16, 19].forEach((s, i) => this.box(s, t + i * 0.1, 0.2)); break;
      case 'over': [12, 9, 7, 4, 2, 0].forEach((s, i) => this.box(s - 12, t + i * 0.2, 0.2 - i * 0.015)); break;
      case 'star': this.box(step(6 + a), t, 0.08); break;
      case 'badge': [7, 12, 16].forEach((s, i) => this.box(s, t + i * 0.09, 0.16)); break;
      case 'keep': this.box(0, t, 0.2); this.box(7, t + 0.09, 0.2); this.box(16, t + 0.18, 0.18); break;
      case 'tick': this.tone(1100, t, 0.04, { vol: 0.07, wet: false }); break;
      default:
    }
  }

  meow(t) {
    const { ac } = this;
    const o = ac.createOscillator();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    const trill = ac.createOscillator();
    const depth = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(330, t);
    o.frequency.linearRampToValueAtTime(610, t + 0.22);
    o.frequency.linearRampToValueAtTime(480, t + 0.36);
    trill.frequency.value = 26;
    depth.gain.setValueAtTime(26, t);
    depth.gain.linearRampToValueAtTime(4, t + 0.2);
    trill.connect(depth); depth.connect(o.frequency);
    f.type = 'bandpass'; f.Q.value = 2.2;
    f.frequency.setValueAtTime(800, t);
    f.frequency.linearRampToValueAtTime(1700, t + 0.2);
    f.frequency.linearRampToValueAtTime(900, t + 0.38);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.26, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.verbFor(this.sfx));
    o.start(t); trill.start(t); o.stop(t + 0.45); trill.stop(t + 0.45);
    o.onended = () => { [o, f, g, trill, depth].forEach((n) => n.disconnect()); };
  }

  hoot(t) {
    this.tone(350, t, 0.3, { vol: 0.2, to: 318, attack: 0.06 });
    this.tone(700, t, 0.24, { vol: 0.03, to: 640, attack: 0.06 });
  }

  /* ---------- music: a slow, never-repeating lullaby ---------- */

  startMusic() {
    if (this.playing) return;
    this.playing = true;
    this.beat = 0;
    this.next = 0;
    this.timer = setInterval(() => this.schedule(), 180);
  }

  stopMusic() {
    this.playing = false;
    clearInterval(this.timer);
  }

  schedule() {
    const { ac } = this;
    if (!ac || ac.state !== 'running') return;
    if (this.musicVol <= 0) { this.next = 0; return; }
    if (this.next < ac.currentTime) this.next = ac.currentTime + 0.08;
    while (this.next < ac.currentTime + 0.5) {
      this.playBeat(this.beat, this.next);
      this.beat += 1;
      this.next += 0.44 - 0.05 * this.intensity;
    }
  }

  playBeat(n, t) {
    const chord = CHORDS[Math.floor(n / 8) % 4];
    const at = n % 8;
    const out = this.music;
    if (at === 0) {
      chord.forEach((s, i) => {
        this.tone(hz(s), t, 4.2, { type: 'triangle', vol: 0.05, attack: 0.9, out });
        this.tone(hz(s) * 1.004, t, 4.2, { vol: 0.045, attack: 1.1 + i * 0.1, out });
      });
      this.tone(hz(chord[0] - 12), t, 2.6, { vol: 0.18, attack: 0.03, out });
    }
    if (at === 5 && this.intensity > 0.25) this.tone(hz(chord[2] - 12), t, 1.4, { vol: 0.1, attack: 0.03, out });
    const chance = [0.85, 0.2, 0.55, 0.3, 0.7, 0.35, 0.5, 0.25][at] + this.intensity * 0.3;
    if (Math.random() < chance) {
      this.melody = (this.melody ?? 5) + Math.floor(Math.random() * 5) - 2;
      this.melody = Math.max(2, Math.min(11, this.melody));
      const s = at % 4 === 0 ? chord[Math.floor(Math.random() * 4)] + 12 : step(this.melody);
      this.box(s, t + Math.random() * 0.015, 0.1 + 0.05 * this.intensity, out);
      if (this.intensity > 0.5 && Math.random() < 0.4) this.box(s + 7, t + 0.21, 0.05, out);
    }
    if (this.danger && at % 4 === 0) {
      this.tone(58, t, 0.2, { vol: 0.34, to: 42, wet: false, out });
      this.tone(58, t + 0.19, 0.2, { vol: 0.24, to: 42, wet: false, out });
    }
  }
}

export function buzz(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* not supported */ }
}
