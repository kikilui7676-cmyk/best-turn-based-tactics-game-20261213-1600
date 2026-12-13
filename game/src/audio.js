// Tiny WebAudio synth: no audio files, every sound is generated.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.1, delay = 0, freq = 1200) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay, n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}
export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move:   () => { noise(0.12, 0.05, 0, 500); tone(220, 0.1, 'sine', 0.04, 60); },
  sword:  () => { noise(0.16, 0.14, 0, 2600); tone(1400, 0.12, 'sawtooth', 0.03, -900); },
  bow:    () => { noise(0.1, 0.08, 0, 1800); tone(900, 0.14, 'sine', 0.05, -500, 0.03); },
  magic:  () => { tone(520, 0.3, 'sine', 0.09, 700); tone(1040, 0.25, 'triangle', 0.05, 500, 0.05); },
  fire:   () => { noise(0.45, 0.16, 0, 700); tone(120, 0.4, 'sawtooth', 0.06, -60); },
  heal:   () => { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, 0, i * 0.09)); },
  hurt:   () => tone(180, 0.16, 'square', 0.06, -80),
  death:  () => { tone(320, 0.5, 'triangle', 0.1, -240); noise(0.3, 0.06, 0.05, 400); },
  crit:   () => { tone(1560, 0.18, 'square', 0.06, -600); noise(0.2, 0.12, 0, 3200); },
  turn:   () => tone(440, 0.09, 'triangle', 0.05),
  win:    () => { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, 0, i * 0.13)); },
  lose:   () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, 0, i * 0.16)); },
};
