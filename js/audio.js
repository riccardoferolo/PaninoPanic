let ctx = null;
let master = null;
let musicGain = null;
let musicOn = true;
let musicTimer = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.12;
  musicGain.connect(master);
  try { musicOn = localStorage.getItem('pp_music') !== '0'; } catch { /* storage unavailable */ }
  startMusic();
}

function tone(freq, dur, type = 'sine', vol = 0.3, when = 0, slide = 0, dest = master) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur, vol = 0.2, filterFreq = 2000, when = 0, type = 'lowpass') {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

const SOUNDS = {
  pick: (v) => tone(660, 0.08, 'triangle', 0.25 * v, 0, 1.5),
  place: (v) => tone(330, 0.09, 'triangle', 0.25 * v, 0, 0.7),
  ding: (v) => { tone(1320, 0.25, 'sine', 0.22 * v); tone(1760, 0.3, 'sine', 0.18 * v, 0.08); },
  warn: (v) => tone(880, 0.06, 'square', 0.08 * v),
  cash: (v) => { noise(0.08, 0.25 * v, 4000, 0, 'highpass'); tone(2093, 0.35, 'sine', 0.2 * v, 0.05); tone(2637, 0.4, 'sine', 0.18 * v, 0.12); },
  angry: (v) => { tone(160, 0.35, 'sawtooth', 0.18 * v, 0, 0.6); },
  order: (v) => { tone(988, 0.1, 'square', 0.12 * v); tone(1319, 0.12, 'square', 0.12 * v, 0.1); },
  door: (v) => { tone(784, 0.35, 'sine', 0.2 * v); tone(622, 0.5, 'sine', 0.2 * v, 0.3); },
  fire: (v) => { for (let i = 0; i < 4; i++) { tone(880, 0.18, 'square', 0.15 * v, i * 0.4); tone(660, 0.18, 'square', 0.15 * v, i * 0.4 + 0.2); } },
  fireOut: (v) => noise(0.9, 0.35 * v, 1200),
  slip: (v) => tone(900, 0.6, 'sine', 0.25 * v, 0, 0.25),
  throw: (v) => noise(0.18, 0.15 * v, 3000, 0, 'bandpass'),
  catch: (v) => { tone(523, 0.1, 'triangle', 0.2 * v); tone(784, 0.15, 'triangle', 0.2 * v, 0.08); },
  swish: (v) => { tone(523, 0.1, 'triangle', 0.2 * v); tone(659, 0.1, 'triangle', 0.2 * v, 0.08); tone(1047, 0.2, 'triangle', 0.2 * v, 0.16); },
  splash: (v) => noise(0.4, 0.3 * v, 900),
  thud: (v) => tone(120, 0.12, 'sine', 0.3 * v, 0, 0.5),
  error: (v) => tone(200, 0.15, 'square', 0.1 * v),
  chop: (v) => { tone(1400, 0.03, 'square', 0.08 * v); noise(0.04, 0.12 * v, 5000, 0, 'highpass'); },
  wash: (v) => { noise(0.25, 0.08 * v, 1800, 0, 'bandpass'); },
  scrub: (v) => noise(0.12, 0.06 * v, 2500, 0, 'bandpass'),
  spray: (v) => noise(0.22, 0.12 * v, 3500, 0, 'highpass'),
  clean: (v) => { tone(1568, 0.1, 'sine', 0.15 * v); tone(2093, 0.15, 'sine', 0.15 * v, 0.07); },
  day: (v) => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.2 * v, i * 0.12)); },
  dayEnd: (v) => { [784, 659, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2 * v, i * 0.13)); },
  gameover: (v) => { [392, 370, 349, 330].forEach((f, i) => tone(f, i === 3 ? 0.9 : 0.35, 'sawtooth', 0.12 * v, i * 0.38, i === 3 ? 0.8 : 1)); },
  buy: (v) => { tone(1047, 0.1, 'square', 0.12 * v); tone(1568, 0.2, 'square', 0.12 * v, 0.08); },
  unlock: (v) => { [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.2, 'sine', 0.18 * v, i * 0.08)); },
  switch: (v) => tone(1800, 0.03, 'square', 0.12 * v),
  restock: (v) => { tone(300, 0.08, 'triangle', 0.2 * v); tone(450, 0.12, 'triangle', 0.2 * v, 0.07); },
  burnt: (v) => noise(0.5, 0.15 * v, 2500),
  open: (v) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, 'square', 0.1 * v, i * 0.09)); },
  chairs: (v) => { tone(220, 0.08, 'triangle', 0.25 * v); tone(180, 0.1, 'triangle', 0.2 * v, 0.07); },
  trash: (v) => noise(0.2, 0.2 * v, 800),
};

export function play(name, vol = 1) {
  if (!ctx || !SOUNDS[name]) return;
  SOUNDS[name](Math.max(0, Math.min(1, vol)));
}

const PROG = [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]];
const MELODY = [523, 0, 659, 587, 523, 0, 440, 0, 523, 587, 659, 0, 784, 659, 587, 0];

function startMusic() {
  if (musicTimer || !ctx) return;
  let step = 0;
  const stepDur = 0.18;
  musicTimer = setInterval(() => {
    if (!musicOn || ctx.state !== 'running') { step++; return; }
    const bar = Math.floor(step / 16) % PROG.length;
    const s = step % 16;
    const chord = PROG[bar];
    if (s % 4 === 0) tone(chord[0] / 2, stepDur * 3, 'triangle', 0.5, 0, 1, musicGain);
    if (s % 4 === 2) chord.forEach((f) => tone(f, stepDur * 1.2, 'square', 0.08, 0, 1, musicGain));
    const m = MELODY[(s + bar * 3) % MELODY.length];
    if (m && step % 32 >= 16) tone(m, stepDur * 0.9, 'triangle', 0.18, 0, 1, musicGain);
    if (s % 2 === 1) noise(0.04, 0.05, 7000, 0, 'highpass');
    step++;
  }, stepDur * 1000);
}

export function toggleMusic() {
  musicOn = !musicOn;
  try { localStorage.setItem('pp_music', musicOn ? '1' : '0'); } catch { /* storage unavailable */ }
  return musicOn;
}

export function isMusicOn() {
  return musicOn;
}
