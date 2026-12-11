// Ambience per planet. If a real sound file exists in `public/packs/audio/`, it is
// used; otherwise the same planet gets a synthesised ambience, so every world
// still sounds different.
const AMBIENCE_PRESETS = {
  // noise = wind strength, freq = filter centre, tones = two soft notes in Hz
  lush: { noise: 0.10, freq: 1400, q: 0.7, tones: [196, 294], tone: 0.05, lfo: 0.09 },
  desert: { noise: 0.17, freq: 620, q: 0.5, tones: [110, 165], tone: 0.02, lfo: 0.05 },
  cryo: { noise: 0.12, freq: 2600, q: 1.2, tones: [523.25, 784], tone: 0.04, lfo: 0.03 },
  toxic: { noise: 0.15, freq: 380, q: 1.6, tones: [98, 147], tone: 0.05, lfo: 0.18 },
  volcanic: { noise: 0.21, freq: 140, q: 0.8, tones: [55, 82.4], tone: 0.06, lfo: 0.12 },
  ocean: { noise: 0.23, freq: 520, q: 0.4, tones: [174.6, 261.6], tone: 0.03, lfo: 0.06 },
  crystal: { noise: 0.06, freq: 3200, q: 2.0, tones: [659.25, 987.77], tone: 0.07, lfo: 0.02 },
  dead: { noise: 0.04, freq: 220, q: 0.6, tones: [73.4, 110], tone: 0.02, lfo: 0.01 },
  anomaly: { noise: 0.18, freq: 300, q: 2.4, tones: [61.7, 92.5], tone: 0.08, lfo: 0.35 }
};

// File names looked up in public/packs/audio/: ambience-<biome>.<ext>
const AMBIENCE_EXTS = ['ogg', 'mp3', 'wav', 'm4a'];

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.masterVolume = 0.6;
    this.muted = false;
    this._nodes = null;
    this._currentBiome = null;
    this._anomaly = 0;
    this._weather = 0;
    this._ambFiles = new Map();
    this._ambTrying = new Set();
    this._ambCurrent = null;
  }

  start() {
    if (this.started) {
      this.ctx?.resume?.();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.started = true;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.masterVolume;
    this.master.connect(this.ctx.destination);

    this.music = this.ctx.createGain();
    this.music.gain.value = 0.16;
    this.music.connect(this.master);

    this.sfx = this.ctx.createGain();
    this.sfx.gain.value = 0.5;
    this.sfx.connect(this.master);

    this._buildDrone();
    this._buildEngine();
    this._buildWind();
    this._buildAnomaly();
    this._buildAmbience();
  }

  // One ambience bus per planet: filtered noise for the air, two soft tones for
  // the character, and a slow LFO for gusts and waves.
  _buildAmbience() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.master);

    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(4);
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.9;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(filter).connect(noiseGain).connect(gain);
    noise.start();

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 196;
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 294;
    const toneGain = ctx.createGain();
    toneGain.gain.value = 0;
    oscA.connect(toneGain);
    oscB.connect(toneGain);
    toneGain.connect(gain);
    oscA.start();
    oscB.start();

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 240;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();

    this._nodes.amb = { gain, filter, noiseGain, oscA, oscB, toneGain, lfo };
  }

  _noiseBuffer(seconds = 2) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  // Chooses the ambience of a planet. A real file wins over the synth.
  setAmbience(biome) {
    if (!this.started || !this._nodes?.amb || biome === this._currentBiome) return;
    this._currentBiome = biome;
    const amb = this._nodes.amb;
    const p = AMBIENCE_PRESETS[biome];
    const t = this.ctx.currentTime;
    if (p) {
      amb.filter.frequency.setTargetAtTime(p.freq, t, 1.4);
      amb.filter.Q.setTargetAtTime(p.q, t, 1.4);
      amb.noiseGain.gain.setTargetAtTime(p.noise, t, 1.2);
      amb.toneGain.gain.setTargetAtTime(p.tone, t, 1.2);
      amb.oscA.frequency.setTargetAtTime(p.tones[0], t, 1.6);
      amb.oscB.frequency.setTargetAtTime(p.tones[1], t, 1.6);
      amb.lfo.frequency.setTargetAtTime(p.lfo, t, 1.4);
    } else {
      amb.noiseGain.gain.setTargetAtTime(0, t, 0.8);
      amb.toneGain.gain.setTargetAtTime(0, t, 0.8);
    }
    this._useAmbienceFile(biome);
  }

  // Looks for packs/audio/ambience-<biome>.ogg (then mp3, wav, m4a).
  async _useAmbienceFile(biome) {
    const ctx = this.ctx;
    if (!ctx || !biome) return;
    const stopOthers = () => {
      for (const [key, entry] of this._ambFiles) {
        if (key === biome) continue;
        entry.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      }
      this._ambCurrent = biome;
    };
    const entry = this._ambFiles.get(biome);
    if (entry) {
      stopOthers();
      entry.gain.gain.setTargetAtTime(0.55, ctx.currentTime, 1.0);
      this._nodes.amb.noiseGain.gain.setTargetAtTime(0.02, ctx.currentTime, 1.0);
      this._nodes.amb.toneGain.gain.setTargetAtTime(0.0, ctx.currentTime, 1.0);
      return;
    }
    if (this._ambTrying.has(biome)) return;
    this._ambTrying.add(biome);
    for (const ext of AMBIENCE_EXTS) {
      try {
        const res = await fetch(`/packs/audio/ambience-${biome}.${ext}`);
        if (!res.ok) continue;
        // A missing file comes back as the app page, not as audio: skip it.
        const type = res.headers.get('content-type') || '';
        if (!/audio|octet-stream/i.test(type)) continue;
        const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain).connect(this._nodes.amb.gain);
        source.start();
        this._ambFiles.set(biome, { source, gain });
        if (this._currentBiome === biome) this._useAmbienceFile(biome);
        return;
      } catch {
        // No file for this biome: the synth stays in charge.
      }
    }
  }

  setVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.muted ? 0 : this.masterVolume;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.masterVolume;
  }

  _buildDrone() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    filter.Q.value = 1.2;
    const oscs = [];
    const freqs = [55, 82.4, 110, 164.8];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = f > 100 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      osc.connect(g).connect(filter);
      osc.start();
      oscs.push({ osc, base: f });
    }
    filter.connect(gain).connect(this.music);
    this._nodes = { droneGain: gain, droneFilter: filter, droneOscs: oscs };
  }

  _buildEngine() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 46;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 28;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 6;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(this.sfx);
    osc.start();
    sub.start();
    this._nodes.engine = { osc, sub, filter, gain };
  }

  _buildWind() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.sfx);
    src.start();
    this._nodes.wind = { filter, gain };
  }

  _buildAnomaly() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 31;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 47;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain).connect(this.master);
    osc.start();
    osc2.start();
    this._nodes.anomaly = { osc, osc2, gain, filter };
  }

  // Called every frame with the current context.
  update({ mode, speed = 0, throttle = 0, biome = null, weather = 0, anomaly = 0, shield = 1 }) {
    if (!this.started || !this._nodes) return;
    const t = this.ctx.currentTime;
    const n = this._nodes;
    const inSpace = mode === 'space' || mode === 'galaxy' || mode === 'warp';
    const flying = mode === 'space' || mode === 'atmosphere' || mode === 'landing';

    // Engine hum follows speed.
    const engineTarget = flying ? 0.13 + Math.min(1, speed / 500) * 0.3 : 0.015;
    n.engine.gain.gain.setTargetAtTime(engineTarget, t, 0.15);
    n.engine.filter.frequency.setTargetAtTime(180 + speed * 1.6, t, 0.2);
    n.engine.osc.frequency.setTargetAtTime(38 + throttle * 46, t, 0.2);
    n.engine.sub.frequency.setTargetAtTime(22 + throttle * 20, t, 0.2);

    // Ambient pad.
    const padTarget = inSpace ? 0.35 : 0.55;
    n.droneGain.gain.setTargetAtTime(padTarget * (1 - anomaly * 0.95) * (this.muted ? 0 : 1), t, 0.4);
    // Planet ambience: one character per biome, louder on the ground.
    if (biome) this.setAmbience(biome);
    const ambTarget = inSpace ? 0 : mode === 'surface' ? 0.55 : 0.3;
    if (n.amb) n.amb.gain.gain.setTargetAtTime(ambTarget, t, 1.0);

    // Wind and weather.
    n.wind.gain.gain.setTargetAtTime(inSpace ? 0 : 0.05 + weather * 0.22, t, 0.5);
    n.wind.filter.frequency.setTargetAtTime(500 + weather * 900, t, 0.6);

    // Anomaly drone.
    this._anomaly = anomaly;
    n.anomaly.gain.gain.setTargetAtTime(anomaly * 0.42, t, 0.8);
    n.anomaly.filter.frequency.setTargetAtTime(90 + anomaly * 220, t, 0.8);
    n.anomaly.osc.frequency.setTargetAtTime(29 + anomaly * 10, t, 1.0);

    if (shield < 0.3) {
      n.engine.gain.gain.setTargetAtTime(engineTarget * 0.5, t, 0.1);
    }
  }

  blip(freq = 880, duration = 0.12, type = 'sine', volume = 0.18) {
    if (!this.started) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(this.sfx);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  scanSound() {
    if (!this.started) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.26);
    osc.connect(gain).connect(this.sfx);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  }

  harvestSound() {
    this.blip(320, 0.16, 'triangle', 0.2);
    setTimeout(() => this.blip(640, 0.12, 'sine', 0.12), 70);
  }

  warpSound() {
    if (!this.started) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(4200, ctx.currentTime + 2.4);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(60, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(340, ctx.currentTime + 2.2);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.9);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.8);
    osc.connect(filter).connect(gain).connect(this.sfx);
    osc.start();
    osc.stop(ctx.currentTime + 3);
  }

  landSound() {
    this.blip(180, 0.5, 'triangle', 0.22);
  }

  // Short filtered noise burst + low thump for every hard contact.
  impactSound() {
    if (!this.ctx || !this.sfx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.26);
    const gain = ctx.createGain();
    gain.gain.value = 0.55;
    src.connect(filter).connect(gain).connect(this.sfx);
    src.start(now);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.3);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.5, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(og).connect(this.sfx);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  dispose() {
    this.ctx?.close?.();
    this.ctx = null;
    this.started = false;
  }
}
