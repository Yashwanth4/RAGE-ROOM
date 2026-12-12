// Rage Room — synthesized sound effects (Web Audio, no audio files needed)
const Sound = (() => {
  let ctx = null, master = null, comp = null, noiseBuf = null;
  let muted = false;
  let calmNodes = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master = ctx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  const rnd = (a, b) => a + Math.random() * (b - a);
  const now = () => ctx.currentTime;

  function noise(dur, { type = 'bandpass', freq = 1000, q = 1, gain = 1, attack = 0.002, t = 0, freqEnd = null } = {}) {
    const t0 = now() + t;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = rnd(0.9, 1.1);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }

  function tone(dur, { type = 'sine', f0 = 440, f1 = null, gain = 0.5, attack = 0.003, t = 0, vibrato = 0, vibRate = 30, filter = null } = {}) {
    const t0 = now() + t;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    if (vibrato) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = vibRate;
      const lg = ctx.createGain(); lg.gain.value = vibrato;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t0); lfo.stop(t0 + dur + 0.05);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let last = o;
    if (filter) {
      const fl = ctx.createBiquadFilter(); fl.type = filter.type || 'lowpass';
      fl.frequency.value = filter.freq; fl.Q.value = filter.q || 1;
      o.connect(fl); last = fl;
    }
    last.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  const fx = {
    slap() {
      noise(0.09, { type: 'highpass', freq: rnd(1800, 2600), q: 0.7, gain: 1.4, attack: 0.001 });
      noise(0.05, { type: 'bandpass', freq: rnd(3500, 5000), q: 2, gain: 0.8, attack: 0.001 });
      tone(0.06, { type: 'triangle', f0: rnd(220, 300), f1: 90, gain: 0.5 });
      noise(0.25, { type: 'bandpass', freq: 3000, q: 0.5, gain: 0.06, t: 0.02 }); // room tail
    },
    punch() {
      tone(0.22, { type: 'sine', f0: rnd(140, 180), f1: 40, gain: 1.2 });
      noise(0.12, { type: 'lowpass', freq: 1400, q: 0.8, gain: 1.0, attack: 0.001 });
      noise(0.04, { type: 'highpass', freq: 3000, gain: 0.4, attack: 0.001 });
    },
    bonk() {
      tone(0.12, { type: 'square', f0: 900, f1: 300, gain: 0.25, filter: { freq: 2200 } });
      tone(0.6, { type: 'sine', f0: 140, f1: 420, gain: 0.5, vibrato: 40, vibRate: 18, t: 0.03 }); // boing
      noise(0.08, { type: 'lowpass', freq: 900, gain: 0.8 });
    },
    squeak() {
      const p = rnd(0.85, 1.25);
      tone(0.32, { type: 'sawtooth', f0: 800 * p, f1: 1600 * p, gain: 0.22, vibrato: 60, vibRate: 25, filter: { type: 'bandpass', freq: 1400, q: 3 } });
      tone(0.2, { type: 'square', f0: 1500 * p, f1: 600 * p, gain: 0.12, t: 0.28, filter: { type: 'bandpass', freq: 1200, q: 3 } });
      noise(0.07, { type: 'bandpass', freq: 1200, gain: 0.5 });
    },
    splat() {
      noise(0.35, { type: 'lowpass', freq: 900, freqEnd: 200, q: 2, gain: 1.2, attack: 0.002 });
      for (let i = 0; i < 4; i++) noise(0.03, { type: 'bandpass', freq: rnd(600, 2200), q: 6, gain: 0.5, t: 0.04 + i * rnd(0.03, 0.06) });
      tone(0.12, { type: 'sine', f0: 300, f1: 80, gain: 0.4 });
    },
    whoosh() {
      noise(0.25, { type: 'bandpass', freq: 400, freqEnd: 2400, q: 1.5, gain: 0.35, attack: 0.08 });
    },
    thud(intensity = 1) {
      tone(0.18, { type: 'sine', f0: 110, f1: 40, gain: Math.min(1, 0.4 * intensity) });
      noise(0.1, { type: 'lowpass', freq: 500, gain: Math.min(0.8, 0.3 * intensity) });
    },
    oof() {
      // cartoony grunt: buzzy source through two formants
      const t0 = now();
      const base = rnd(120, 190);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 1.3, t0);
      o.frequency.exponentialRampToValueAtTime(base * 0.75, t0 + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
      [[650, 8], [1100, 10]].forEach(([fq, q]) => {
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq * rnd(0.9, 1.1); f.Q.value = q;
        o.connect(f); f.connect(g);
      });
      g.connect(master);
      o.start(t0); o.stop(t0 + 0.3);
    },
    combo(n) {
      const f = 440 * Math.pow(2, Math.min(n, 24) / 12);
      tone(0.15, { type: 'triangle', f0: f, gain: 0.18 });
      tone(0.15, { type: 'sine', f0: f * 1.5, gain: 0.08, t: 0.05 });
    },
    pop() { tone(0.08, { type: 'sine', f0: 600, f1: 1400, gain: 0.25 }); },
    click() { tone(0.04, { type: 'triangle', f0: 1200, f1: 800, gain: 0.15 }); },
    stretch() { tone(0.3, { type: 'triangle', f0: 200, f1: 500, gain: 0.12, vibrato: 10, vibRate: 12 }); },
    cheer() {
      // fanfare
      [523, 659, 784, 1047].forEach((f, i) => {
        tone(0.5, { type: 'triangle', f0: f, gain: 0.25, t: i * 0.12 });
        tone(0.5, { type: 'square', f0: f, gain: 0.05, t: i * 0.12, filter: { freq: 2000 } });
      });
      tone(1.2, { type: 'triangle', f0: 1047, gain: 0.25, t: 0.5, vibrato: 6, vibRate: 6 });
      // crowd
      for (let i = 0; i < 6; i++) noise(1.8, { type: 'bandpass', freq: rnd(500, 1800), q: 1.2, gain: 0.25, attack: 0.3, t: rnd(0, 0.3) });
    },
    chime() {
      [880, 1318.5, 1760, 2637].forEach((f, i) => tone(2.2, { type: 'sine', f0: f, gain: 0.12, attack: 0.01, t: i * 0.09 }));
    },
    shatter() {
      for (let i = 0; i < 14; i++) tone(0.5, { type: 'sine', f0: rnd(1500, 5000), gain: 0.05, t: rnd(0, 0.6) });
      noise(1.2, { type: 'highpass', freq: 4000, gain: 0.15, attack: 0.05 });
    },
  };

  function play(name, ...args) {
    if (muted || !ctx || !fx[name]) return;
    try { fx[name](...args); } catch (e) { /* ignore */ }
  }

  // Soft evolving pad for the cool-down screen
  function startCalm() {
    if (!ctx || calmNodes) return;
    const out = ctx.createGain(); out.gain.value = 0.0001;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    out.connect(lp); lp.connect(master);
    const chord = [130.81, 196.0, 246.94, 329.63, 392.0]; // Cmaj9-ish
    const oscs = [];
    chord.forEach((f) => {
      [-6, 6].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = det;
        const g = ctx.createGain(); g.gain.value = 0.06;
        o.connect(g); g.connect(out); o.start(); oscs.push(o);
      });
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = ctx.createGain(); lg.gain.value = 400; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); oscs.push(lfo);
    out.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 0.5, now() + 3);
    calmNodes = { out, oscs };
  }
  function stopCalm() {
    if (!calmNodes) return;
    const { out, oscs } = calmNodes; calmNodes = null;
    out.gain.cancelScheduledValues(now());
    out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), now());
    out.gain.exponentialRampToValueAtTime(0.0001, now() + 1.5);
    oscs.forEach((o) => o.stop(now() + 1.6));
  }
  // Breath swell: louder pad on inhale, softer on exhale
  function breath(level, secs) {
    if (!calmNodes || muted) return;
    const g = calmNodes.out.gain;
    g.cancelScheduledValues(now());
    g.setValueAtTime(Math.max(g.value, 0.0001), now());
    g.linearRampToValueAtTime(level, now() + secs);
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.8;
  }

  return { init, play, startCalm, stopCalm, breath, setMuted, get muted() { return muted; }, get ctx() { return ctx; } };
})();
