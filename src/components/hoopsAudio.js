// Tiny synthesized sound kit for the court. No audio files: everything is built with Web Audio.
// Sound stays off until the visitor turns it on (that click also unlocks the AudioContext).

let ctx = null;
let master = null;
let noise = null;

const ensure = () => {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
};

const env = (gainNode, t, peak, attack, decay) => {
  gainNode.gain.setValueAtTime(0.0001, t);
  gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
};

const noiseBurst = (t, { type = 'bandpass', freq = 1000, to = freq, q = 1, peak = 0.3, attack = 0.005, decay = 0.2 }) => {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
  const g = ctx.createGain();
  env(g, t, peak, attack, decay);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + attack + decay + 0.05);
};

const tone = (t, { freq, to = freq, type = 'sine', peak = 0.2, attack = 0.004, decay = 0.3 }) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
  const g = ctx.createGain();
  env(g, t, peak, attack, decay);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
};

const SOUNDS = {
  // ball on hardwood
  dribble(t) {
    tone(t, { freq: 140, to: 55, peak: 0.5, decay: 0.12 });
    noiseBurst(t, { type: 'lowpass', freq: 900, q: 0.7, peak: 0.12, decay: 0.05 });
  },
  // through the net
  swish(t) {
    noiseBurst(t, { freq: 4200, to: 1400, q: 0.9, peak: 0.35, attack: 0.03, decay: 0.32 });
    noiseBurst(t + 0.06, { type: 'highpass', freq: 3000, to: 5000, q: 0.5, peak: 0.08, attack: 0.02, decay: 0.2 });
  },
  // steel rim: a few inharmonic partials ringing out
  clank(t, hard = false) {
    const base = hard ? 430 : 520;
    [1, 2.43, 3.71, 5.27].forEach((r, i) =>
      tone(t, { freq: base * r * (1 + (Math.random() - 0.5) * 0.02), type: i ? 'sine' : 'triangle', peak: (hard ? 0.2 : 0.14) / (i + 1), decay: 0.6 - i * 0.1 }),
    );
    noiseBurst(t, { type: 'highpass', freq: 2500, q: 0.7, peak: 0.15, decay: 0.03 });
  },
  // two-note confirmation for a green release
  perfect(t) {
    tone(t, { freq: 988, peak: 0.12, decay: 0.16 });
    tone(t + 0.09, { freq: 1480, peak: 0.12, decay: 0.3 });
  },
};

export const hoopsAudio = {
  enabled: false,
  setEnabled(on) {
    this.enabled = on;
    if (on && ensure() && ctx.state === 'suspended') ctx.resume();
  },
  play(name, arg) {
    if (!this.enabled || !ctx || !SOUNDS[name]) return;
    SOUNDS[name](ctx.currentTime + 0.005, arg);
  },
};
