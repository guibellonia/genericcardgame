// Áudio: efeitos gravados em public/sfx/*.mp3 (ElevenLabs) quando existem;
// sem o arquivo, cai no som sintetizado (WebAudio). A música é gerada.
import { state } from './state.js';

let ctx = null;
let master, sfxBus, musicBus, noiseBuf;

export function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.connect(comp);
  musicBus = ctx.createGain();
  musicBus.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolume();
  startMusic();
  loadSamples();
}

export function applyVolume() {
  if (!ctx) return;
  const m = state.settings.muted ? 0 : 1;
  master.gain.setTargetAtTime(m, ctx.currentTime, 0.1);
  sfxBus.gain.value = state.settings.volume;
  musicBus.gain.setTargetAtTime(state.settings.music * 0.5, ctx.currentTime, 0.4);
}

const now = () => ctx.currentTime;

function env(g, t, a, peak, d, end = 0.0001) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + d);
}

function tone({ freq = 440, type = 'sine', dur = 0.2, vol = 0.2, attack = 0.005, to = null, delay = 0, dest = sfxBus, detune = 0 }) {
  if (!ctx) return;
  const t = now() + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.value = detune;
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, attack, vol, dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + attack + dur + 0.05);
}

function noise({ dur = 0.3, vol = 0.2, type = 'bandpass', freq = 1200, to = null, q = 1, attack = 0.005, delay = 0, dest = sfxBus }) {
  if (!ctx) return;
  const t = now() + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t, attack, vol, dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random());
  s.stop(t + attack + dur + 0.05);
}

const synth = {
  click: () => tone({ freq: 880, to: 660, type: 'triangle', dur: 0.06, vol: 0.12 }),
  hover: () => tone({ freq: 1400, type: 'sine', dur: 0.03, vol: 0.04 }),
  open: () => { tone({ freq: 520, to: 780, type: 'sine', dur: 0.15, vol: 0.12 }); tone({ freq: 780, to: 1040, dur: 0.15, vol: 0.08, delay: 0.06 }); },
  close: () => tone({ freq: 700, to: 420, type: 'sine', dur: 0.14, vol: 0.1 }),
  whoosh: (v = 0.25, dur = 0.45) => noise({ dur, vol: v, freq: 400, to: 2600, q: 0.8, attack: dur * 0.4 }),
  swoosh: () => noise({ dur: 0.25, vol: 0.18, freq: 2400, to: 600, q: 1.2, attack: 0.05 }),
  thud: () => { tone({ freq: 140, to: 50, type: 'sine', dur: 0.25, vol: 0.5 }); noise({ dur: 0.12, vol: 0.15, type: 'lowpass', freq: 900 }); },
  tear: (intensity = 1) => {
    for (let i = 0; i < 6; i++) noise({ dur: 0.05 + Math.random() * 0.05, vol: 0.12 * intensity, freq: 2000 + Math.random() * 3000, q: 3, delay: i * 0.03 });
  },
  rip: () => { noise({ dur: 0.35, vol: 0.35, type: 'highpass', freq: 1500, to: 5000, q: 0.7 }); tone({ freq: 300, to: 120, type: 'sawtooth', dur: 0.12, vol: 0.05 }); },
  flip: () => { noise({ dur: 0.12, vol: 0.18, freq: 3000, to: 1200, q: 2 }); tone({ freq: 600, to: 900, dur: 0.08, vol: 0.05, type: 'triangle' }); },
  slide: () => noise({ dur: 0.18, vol: 0.1, freq: 1800, to: 900, q: 1.5, attack: 0.03 }),
  sparkle: (n = 6) => { for (let i = 0; i < n; i++) tone({ freq: 2000 + Math.random() * 2500, type: 'sine', dur: 0.25, vol: 0.05, delay: i * 0.045 }); },
  chime: (base = 660) => [1, 1.5, 2, 3].forEach((m, i) => tone({ freq: base * m, dur: 1.2, vol: 0.12 / (i + 1), delay: i * 0.07 })),
  fanfare: (base = 523) => [0, 4, 7, 12, 16].forEach((s, i) => tone({ freq: base * Math.pow(2, s / 12), type: 'triangle', dur: 0.7, vol: 0.12, delay: i * 0.09 })),
  riser: (dur = 1.6) => { tone({ freq: 110, to: 880, type: 'sawtooth', dur, vol: 0.08, attack: dur * 0.9 }); noise({ dur, vol: 0.2, freq: 300, to: 6000, q: 1, attack: dur * 0.9 }); },
  boom: () => { tone({ freq: 90, to: 30, type: 'sine', dur: 1.2, vol: 0.7 }); noise({ dur: 1.0, vol: 0.4, type: 'lowpass', freq: 2000, to: 200 }); },
  heartbeat: () => { tone({ freq: 70, to: 45, dur: 0.18, vol: 0.5 }); tone({ freq: 70, to: 45, dur: 0.18, vol: 0.4, delay: 0.24 }); },
  coin: () => { tone({ freq: 1320, type: 'square', dur: 0.06, vol: 0.05 }); tone({ freq: 1760, type: 'square', dur: 0.12, vol: 0.05, delay: 0.07 }); },
  error: () => tone({ freq: 200, to: 140, type: 'square', dur: 0.15, vol: 0.06 }),
  notify: () => { tone({ freq: 880, dur: 0.15, vol: 0.08 }); tone({ freq: 1320, dur: 0.25, vol: 0.08, delay: 0.1 }); },
  hit: (power = 1) => { noise({ dur: 0.2 * power, vol: 0.3, type: 'lowpass', freq: 1800, to: 300 }); tone({ freq: 180, to: 60, dur: 0.2 * power, vol: 0.3 }); },
  zap: () => { tone({ freq: 1800, to: 200, type: 'sawtooth', dur: 0.2, vol: 0.08 }); noise({ dur: 0.2, vol: 0.12, type: 'highpass', freq: 3000 }); },
  charge: (dur = 1) => tone({ freq: 200, to: 1200, type: 'triangle', dur, vol: 0.08, attack: dur * 0.8 }),
  magic: () => [0, 3, 7, 10].forEach((s, i) => tone({ freq: 880 * Math.pow(2, s / 12), dur: 0.5, vol: 0.06, delay: i * 0.05 })),
};

// ---- efeitos gravados ----
const SAMPLE_NAMES = ['click', 'open', 'close', 'whoosh', 'swoosh', 'thud', 'tear', 'rip', 'flip', 'slide', 'sparkle', 'chime',
  'fanfare', 'riser', 'boom', 'heartbeat', 'coin', 'error', 'notify', 'hit', 'zap', 'charge', 'magic'];
const samples = new Map();
let lastTear = 0;

// alguns sons do ElevenLabs vieram muito baixos (o thud com pico em -36 dB): sobe o pico até -6 dB, sem nunca abaixar
function normalize(buf) {
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  const gain = peak > 0 ? Math.min(40, 0.5 / peak) : 1;
  if (gain > 1.05)
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] *= gain;
    }
  return buf;
}

function loadSamples() {
  for (const name of SAMPLE_NAMES) {
    fetch(`sfx/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => ctx.decodeAudioData(b))
      .then((buf) => samples.set(name, normalize(buf)))
      .catch(() => {});
  }
}

// toca um efeito gravado; devolve false se ele não existir (aí usa o sintetizado)
function play(name, { vol = 1, rate = 1, offset = 0, dur = null, jitter = 0.04 } = {}) {
  const buf = ctx && samples.get(name);
  if (!buf) return false;
  const t = now();
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(g).connect(sfxBus);
  const len = dur ?? (buf.duration - offset) / src.playbackRate.value;
  if (dur) {
    g.gain.setValueAtTime(vol, t + Math.max(0, len - 0.06));
    g.gain.linearRampToValueAtTime(0.0001, t + len);
  }
  src.start(t, offset);
  src.stop(t + len + 0.02);
  return true;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fit = (name, dur) => clamp((samples.get(name)?.duration ?? dur) / dur, 0.6, 2.2);

export const sfx = {
  ...synth,
  click: () => play('click', { vol: 0.7 }) || synth.click(),
  open: () => play('open', { vol: 0.7 }) || synth.open(),
  close: () => play('close', { vol: 0.7 }) || synth.close(),
  whoosh: (v = 0.25, dur = 0.45) => play('whoosh', { vol: clamp(v * 3.2, 0.2, 1.2), rate: fit('whoosh', dur) }) || synth.whoosh(v, dur),
  swoosh: () => play('swoosh', { vol: 0.8 }) || synth.swoosh(),
  thud: () => play('thud', { vol: 1 }) || synth.thud(),
  tear: (intensity = 1) => {
    const buf = samples.get('tear');
    if (!buf) return synth.tear(intensity);
    const t = performance.now();
    if (t - lastTear < 90) return;
    lastTear = t;
    play('tear', { vol: 0.5 + 0.5 * clamp(intensity, 0, 1.5), offset: Math.random() * Math.max(0, buf.duration - 0.2), dur: 0.16, jitter: 0.1 });
  },
  rip: () => play('rip', { vol: 1 }) || synth.rip(),
  flip: () => play('flip', { vol: 0.8, jitter: 0.08 }) || synth.flip(),
  slide: () => play('slide', { vol: 0.7, jitter: 0.08 }) || synth.slide(),
  sparkle: (n = 6) => play('sparkle', { vol: clamp(0.4 + n * 0.06, 0.4, 1) }) || synth.sparkle(n),
  chime: (base = 660) => play('chime', { vol: 0.8, rate: clamp(base / 660, 0.7, 1.6), jitter: 0 }) || synth.chime(base),
  fanfare: (base = 523) => play('fanfare', { vol: 0.9, rate: clamp(base / 523, 0.8, 1.3), jitter: 0 }) || synth.fanfare(base),
  riser: (dur = 1.6) => play('riser', { vol: 0.8, rate: fit('riser', dur), dur, jitter: 0 }) || synth.riser(dur),
  boom: () => play('boom', { vol: 1 }) || synth.boom(),
  heartbeat: () => play('heartbeat', { vol: 1, jitter: 0 }) || synth.heartbeat(),
  coin: () => play('coin', { vol: 0.7, jitter: 0.06 }) || synth.coin(),
  error: () => play('error', { vol: 0.7 }) || synth.error(),
  notify: () => play('notify', { vol: 0.7, jitter: 0 }) || synth.notify(),
  hit: (power = 1) => play('hit', { vol: clamp(0.6 * power, 0.3, 1.2), rate: clamp(1.15 - power * 0.15, 0.8, 1.2) }) || synth.hit(power),
  zap: () => play('zap', { vol: 0.8 }) || synth.zap(),
  charge: (dur = 1) => play('charge', { vol: 0.8, rate: fit('charge', dur), dur, jitter: 0 }) || synth.charge(dur),
  magic: () => play('magic', { vol: 0.8 }) || synth.magic(),
};

// Música ambiente lo-fi gerada (acordes suaves + chiado de vinil).
let musicTimer = null;
function startMusic() {
  if (musicTimer) return;
  const chords = [
    [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62],
    [50, 53, 57, 60], [55, 58, 62, 65], [48, 52, 55, 59], [52, 56, 59, 62],
  ];
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // vinil
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 3000;
  f.Q.value = 0.5;
  const g = ctx.createGain();
  g.gain.value = 0.012;
  s.connect(f).connect(g).connect(musicBus);
  s.start();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1100;
  lp.connect(musicBus);
  let i = 0;
  const play = () => {
    const ch = chords[i % chords.length];
    const t = now();
    ch.forEach((m, k) => {
      const o = ctx.createOscillator();
      const gg = ctx.createGain();
      o.type = k === 0 ? 'sine' : 'triangle';
      o.frequency.value = mtof(k === 0 ? m - 12 : m);
      o.detune.value = (Math.random() - 0.5) * 10;
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.exponentialRampToValueAtTime(k === 0 ? 0.09 : 0.035, t + 0.8);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 3.9);
      o.connect(gg).connect(lp);
      o.start(t + k * 0.04);
      o.stop(t + 4.1);
    });
    // melodia ocasional
    if (Math.random() < 0.7) {
      for (let n = 0; n < 3; n++) {
        if (Math.random() < 0.5) continue;
        const m = ch[Math.floor(Math.random() * ch.length)] + 12;
        tone({ freq: mtof(m), type: 'sine', dur: 0.9, vol: 0.025, delay: 0.5 + n * 1.1, dest: lp });
      }
    }
    i++;
  };
  play();
  musicTimer = setInterval(play, 4000);
}

let duck = null;
export function duckMusic(amount = 0.15, dur = 3) {
  if (!ctx) return;
  clearTimeout(duck);
  musicBus.gain.setTargetAtTime(state.settings.music * 0.5 * amount, now(), 0.2);
  duck = setTimeout(() => applyVolume(), dur * 1000);
}
