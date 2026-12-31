// Little sounds made on the spot, so there are no sound files.
let ctx = null; export const sound = { on: true };
export function wake() { try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); } catch { /* no sound here */ } }
function tone(f, at, len, vol = 0.12, type = 'triangle', to = f) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}
function rustle(len) {
  const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.abs(Math.sin(i / ctx.sampleRate * 34)) * (1 - i / d.length);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = 2400; g.gain.value = 0.22; s.buffer = b; s.connect(f).connect(g).connect(ctx.destination); s.start();
}
const S = {
  rustle: () => rustle(0.5), pop: () => tone(420, 0, 0.12, 0.14, 'sine', 760), flip: () => tone(300, 0, 0.07, 0.06, 'square', 200),
  nice: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.25)), serve: () => [784, 988, 1319].forEach((f, i) => tone(f, i * 0.06, 0.3, 0.1)),
  thump: () => { tone(70, 0, 0.16, 0.4, 'sine', 45); tone(62, 0.2, 0.18, 0.3, 'sine', 40); },
  trouble: () => { tone(330, 0, 0.35, 0.13, 'sawtooth', 160); tone(220, 0.25, 0.6, 0.13, 'sawtooth', 90); },
  end: () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.2, 0.35, 0.14)), win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.35, 0.13)),
};
export function play(n) { if (!sound.on || !ctx) return; try { S[n]?.(); } catch { /* ignore */ } }
