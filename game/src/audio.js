// Procedural sound: lantern chimes, spark zaps, wave noise and husk thuds, all
// synthesized with WebAudio so the game ships no audio files and plays offline.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  const ac = ensure();
  if (!ac || muted) return;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.value = freq;
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(); osc.stop(ac.currentTime + dur);
}

function noise(dur, gain = 0.1, lowpass = 900) {
  const ac = ensure();
  if (!ac || muted) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = lowpass;
  const g = ac.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
}

export const sfx = {
  select: () => tone(880, 0.08, 'sine', 0.06),
  move: () => noise(0.12, 0.05, 600),
  hit: () => { tone(180, 0.15, 'square', 0.1, 70); noise(0.1, 0.08, 1200); },
  miss: () => tone(600, 0.16, 'sine', 0.05, 300),
  spark: () => tone(1400, 0.18, 'sawtooth', 0.06, 2400),
  wave: () => noise(0.45, 0.14, 500),
  flare: () => { tone(660, 0.3, 'sine', 0.1, 1320); tone(990, 0.3, 'sine', 0.06, 1980); },
  fire: () => noise(0.5, 0.12, 1800),
  heal: () => { tone(523, 0.18, 'sine', 0.08); setTimeout(() => tone(784, 0.24, 'sine', 0.08), 110); },
  death: () => tone(320, 0.4, 'triangle', 0.1, 60),
  tide: () => noise(0.8, 0.1, 400),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.1), i * 140)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.1), i * 170)),
  toggleMute: () => { muted = !muted; return muted; },
};
