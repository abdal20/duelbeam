import { native } from './config.js';
import { settings } from './quality.js';

let ctx;
let out;
let noise;
let level = 1;
let vary = 1;
let bus;
let master;
let wet;
let room;
let mood;
let backdrop = null;
const ear = { x: 0, y: 0, z: 0 };

function echo(seconds, dark) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) {
    const data = buffer.getChannelData(c);
    let smooth = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      smooth += ((Math.random() * 2 - 1) - smooth) * (1 - dark * (0.4 + t * 0.55));
      data[i] = smooth * (1 - t) ** 3.2 * (i < ctx.sampleRate * 0.012 ? 0.2 : 1);
    }
  }
  return buffer;
}

export function unlockAudio() {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ctx = new Ctx();
    const limiter = ctx.createDynamicsCompressor();
    master = ctx.createGain();
    master.connect(limiter).connect(ctx.destination);
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(master);
    bus = out;
    wet = ctx.createGain();
    wet.gain.value = 0;
    room = ctx.createConvolver();
    wet.connect(room).connect(out);
    mood = ctx.createGain();
    mood.connect(master);
    setVolume();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  ctx.resume();
  if (backdrop && !backdrop.nodes) ambience(backdrop.id);
}

export function setVolume() {
  if (!ctx) return;
  master.gain.value = (settings.volume / 100) ** 1.5;
  mood.gain.value = (settings.ambience / 100) * 0.5;
}

export function listen(camera) {
  Object.assign(ear, camera.position);
  if (!ctx) return;
  const { listener } = ctx;
  const m = camera.matrixWorld.elements;
  const [f, u, p] = [[-m[8], -m[9], -m[10]], [m[4], m[5], m[6]], [m[12], m[13], m[14]]];
  if (listener.positionX) {
    ['X', 'Y', 'Z'].forEach((axis, i) => {
      listener[`position${axis}`].value = p[i];
      listener[`forward${axis}`].value = f[i];
      listener[`up${axis}`].value = u[i];
    });
  } else {
    listener.setPosition(...p);
    listener.setOrientation(...f, ...u);
  }
}

function placeAt(at) {
  const gain = ctx.createGain();
  if (at === 'room') {
    gain.connect(out);
    gain.connect(wet);
    return gain;
  }
  const far = Math.hypot(at[0] - ear.x, at[1] - ear.y, at[2] - ear.z);
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = Math.max(900, 19000 * Math.exp(-far / 16));
  const panner = ctx.createPanner();
  panner.panningModel = 'HRTF';
  panner.rolloffFactor = 0;
  if (panner.positionX) [panner.positionX.value, panner.positionY.value, panner.positionZ.value] = at;
  else panner.setPosition(...at);
  gain.connect(dull).connect(panner).connect(out);
  const send = ctx.createGain();
  send.gain.value = Math.min(1.6, 0.6 + far / 25);
  dull.connect(send).connect(wet);
  return gain;
}

export function ambience(id) {
  backdrop?.stop?.();
  backdrop = id ? { id } : null;
  if (!ctx || !id) return;
  const harbor = id === 'harbor';
  const frost = id === 'frost';
  room.buffer = frost ? echo(1.9, 0.5) : harbor ? echo(1.5, 0.55) : echo(0.9, 0.7);
  wet.gain.value = harbor ? 0.5 : 0.3;
  const nodes = [];
  const bed = ctx.createGain();
  bed.gain.setValueAtTime(0, ctx.currentTime);
  bed.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
  bed.connect(mood);
  const shower = ctx.createGain();
  shower.gain.value = 0;
  shower.connect(bed);
  const hiss = (kind, frequency, q, volume, rate, depth, into = bed) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = 0.5 + Math.random() * 0.2;
    const filter = Object.assign(ctx.createBiquadFilter(), { type: kind });
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    const slow = ctx.createOscillator();
    slow.frequency.value = rate;
    const amount = ctx.createGain();
    amount.gain.value = volume * depth;
    slow.connect(amount).connect(gain.gain);
    src.connect(filter).connect(gain).connect(into);
    src.start();
    slow.start();
    nodes.push(src, slow);
  };
  const hum = (frequency, volume) => {
    const osc = ctx.createOscillator();
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    osc.connect(gain).connect(bed);
    osc.start();
    nodes.push(osc);
  };
  if (harbor) {
    hiss('lowpass', 420, 0.4, 0.5, 0.11, 0.6);
    hiss('bandpass', 1500, 0.5, 0.09, 0.17, 0.9);
    hiss('highpass', 2600, 0.3, 0.2, 0.21, 0.2, shower);
    hiss('bandpass', 900, 0.4, 0.26, 0.13, 0.25, shower);
    hum(50, 0.09);
    hum(100.4, 0.035);
  } else if (frost) {
    hiss('bandpass', 300, 0.7, 0.5, 0.06, 0.75);
    hiss('bandpass', 760, 3.2, 0.13, 0.09, 0.95);
    hiss('highpass', 4200, 0.3, 0.025, 0.15, 0.8);
    hiss('bandpass', 520, 1.1, 0.8, 0.17, 0.5, shower);
    hiss('bandpass', 1350, 4, 0.2, 0.11, 0.9, shower);
  } else {
    hiss('bandpass', 360, 0.8, 0.45, 0.07, 0.7);
    hiss('bandpass', 1100, 1.6, 0.07, 0.13, 0.9);
  }
  const far = () => {
    const a = Math.random() * 7;
    const at = [ear.x + Math.cos(a) * 45, 4, ear.z + Math.sin(a) * 45];
    if (ctx.state === 'running') play(harbor ? (Math.random() > 0.4 ? 'bell' : 'horn') : frost && Math.random() > 0.55 ? 'creak' : 'gust', 0.35 * (settings.ambience / 100), at);
  };
  const timer = setInterval(far, 13000);
  backdrop = {
    id, nodes, shower,
    stop: () => {
      clearInterval(timer);
      bed.gain.cancelScheduledValues(ctx.currentTime);
      bed.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      nodes.forEach((node) => node.stop(ctx.currentTime + 1));
    },
  };
}

function tone(type, from, to, time, volume = 0.4, delay = 0) {
  if (!ctx) return;
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from * vary, at);
  osc.frequency.exponentialRampToValueAtTime(to * vary, at + time);
  gain.gain.setValueAtTime(volume * level, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + time);
  osc.connect(gain).connect(bus);
  osc.start(at);
  osc.stop(at + time);
}

function burst(frequency, time, volume = 0.4, delay = 0) {
  if (!ctx) return;
  const at = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency * vary, at);
  filter.frequency.exponentialRampToValueAtTime((frequency * vary) / 4, at + time);
  gain.gain.setValueAtTime(volume * level, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + time);
  src.connect(filter).connect(gain).connect(bus);
  src.start(at, Math.random() * 0.5, time);
}

function zap(from, to, time, volume, type = 'square') {
  tone(type, from, to, time, volume);
  tone('sine', from / 2, to / 2, time * 1.3, volume * 0.8);
  burst(from * 2, time * 0.5, volume * 0.7);
}

const SOUNDS = {
  sidearm: () => zap(1600, 240, 0.12, 0.3),
  magnum: () => zap(700, 60, 0.32, 0.5, 'sawtooth'),
  smg: () => zap(2100, 700, 0.06, 0.2),
  carbine: () => zap(1250, 260, 0.1, 0.28, 'sawtooth'),
  bullpup: () => zap(1800, 500, 0.08, 0.26, 'triangle'),
  heavy: () => zap(900, 180, 0.1, 0.3, 'sawtooth'),
  pump: () => { zap(520, 45, 0.35, 0.55, 'sawtooth'); burst(2400, 0.05, 0.3, 0.32); burst(3000, 0.05, 0.35, 0.5); },
  marksman: () => { zap(2600, 90, 0.5, 0.45, 'sawtooth'); burst(3200, 0.04, 0.3, 0.4); },
  arc: () => { burst(5200, 0.09, 0.5); tone('sawtooth', 90 + Math.random() * 60, 60, 0.1, 0.3); },
  rail: () => { tone('sawtooth', 3200, 70, 0.4, 0.4); burst(2600, 0.3, 0.7); },
  pulse: () => { tone('square', 1300, 180, 0.13, 0.25); burst(3000, 0.07, 0.4); },
  ripper: () => { tone('sawtooth', 1700, 420, 0.07, 0.18); burst(4200, 0.04, 0.3); },
  longshot: () => { tone('sawtooth', 900, 50, 0.45, 0.45); burst(1600, 0.35, 0.7); },
  scatter: () => { burst(1100, 0.28, 0.9); tone('square', 320, 60, 0.2, 0.35); },
  trident: () => { tone('triangle', 2100, 700, 0.08, 0.4); burst(5000, 0.04, 0.2); },
  frost: () => { tone('sine', 2400, 900, 0.16, 0.35); burst(7000, 0.14, 0.25); },
  leech: () => { tone('sawtooth', 240, 620, 0.16, 0.25); tone('sine', 900, 300, 0.14, 0.3); },
  nova: () => { tone('sine', 160, 700, 0.22, 0.6); tone('sawtooth', 500, 40, 0.5, 0.35, 0.2); burst(800, 0.4, 0.6, 0.22); },
  scout: () => zap(1900, 150, 0.2, 0.36, 'sawtooth'),
  wrangler: () => { zap(980, 70, 0.3, 0.48, 'sawtooth'); burst(2600, 0.05, 0.35, 0.24); burst(1900, 0.06, 0.4, 0.38); },
  stomper: () => zap(560, 50, 0.24, 0.5, 'sawtooth'),
  whirl: () => { zap(1500, 520, 0.05, 0.17, 'sawtooth'); tone('triangle', 210, 200, 0.09, 0.12); },
  inferno: () => { burst(520, 0.2, 0.75); burst(1500, 0.12, 0.25); },
  starbow: () => { tone('triangle', 520, 130, 0.16, 0.5); [1568, 2093, 2637].forEach((f, i) => tone('sine', f, f, 0.22, 0.16, 0.04 + i * 0.05)); },
  kraken: () => { tone('sine', 330, 720, 0.09, 0.4); burst(900, 0.05, 0.35); },
  saturn: () => { tone('sine', 90, 340, 0.45, 0.6); tone('triangle', 660, 990, 0.35, 0.16, 0.06); burst(500, 0.35, 0.45); },
  coin: () => { tone('square', 988, 988, 0.07, 0.16); tone('square', 1319, 1319, 0.22, 0.16, 0.07); },
  prism: () => { tone('sine', 1250, 1230, 0.1, 0.16); tone('sawtooth', 2500, 2440, 0.08, 0.05); },
  vortex: () => { tone('sine', 70, 420, 0.4, 0.6); tone('triangle', 900, 120, 0.5, 0.25); burst(600, 0.5, 0.5, 0.05); },
  bubbler: () => { const f = 500 + Math.random() * 500; tone('sine', f, f * 2.2, 0.08, 0.35); tone('sine', f * 1.4, f * 2.9, 0.06, 0.2, 0.05); },
  party: () => { burst(1700, 0.22, 1); tone('square', 300, 900, 0.16, 0.2); [784, 988, 1175].forEach((f, i) => tone('triangle', f, f, 0.1, 0.22, 0.08 + i * 0.06)); },
  quacker: () => { tone('sawtooth', 560, 330, 0.1, 0.34); tone('square', 610, 300, 0.12, 0.2, 0.02); burst(1300, 0.09, 0.35); },
  banana: () => { tone('triangle', 900, 260, 0.09, 0.45); burst(1000, 0.06, 0.35); },
  boombox: () => { tone('sine', 130, 42, 0.2, 0.95); tone('square', 65, 48, 0.12, 0.25); burst(3500, 0.03, 0.2); },
  disco: () => { const f = [523, 659, 784, 988, 1047][Math.floor(Math.random() * 5)]; tone('square', f, f, 0.08, 0.17); tone('sawtooth', f * 2, f, 0.07, 0.1); },
  over: () => { tone('sawtooth', 180, 1400, 0.45, 0.3); tone('square', 700, 1400, 0.3, 0.15, 0.15); },
  chill: () => tone('sine', 3000, 1200, 0.35, 0.25),
  throw: () => { burst(1400, 0.14, 0.35); tone('sine', 420, 760, 0.12, 0.2); },
  blast: () => { burst(700, 0.7, 1.3); burst(240, 0.9, 1); tone('sine', 150, 26, 0.7, 1.1); tone('sawtooth', 420, 40, 0.3, 0.35); },
  'step-stone': () => { burst(420, 0.07, 0.5); burst(2600, 0.03, 0.1, 0.012); },
  'step-metal': () => { burst(700, 0.06, 0.4); tone('triangle', 340, 210, 0.09, 0.16); tone('sine', 910, 860, 0.12, 0.05); },
  'step-wood': () => { burst(300, 0.07, 0.5); tone('sine', 170, 95, 0.07, 0.35); },
  'step-snow': () => { burst(1500, 0.1, 0.3); burst(3400, 0.08, 0.16, 0.03); burst(620, 0.12, 0.34, 0.015); },
  'step-ice': () => { burst(2900, 0.035, 0.26); tone('sine', 1250, 900, 0.05, 0.1); burst(520, 0.05, 0.26); },
  'hit-snow': () => { burst(900, 0.12, 0.55); burst(2600, 0.1, 0.2, 0.02); },
  'hit-ice': () => { burst(4600, 0.05, 0.5); tone('sine', 2700, 2300, 0.14, 0.2); tone('triangle', 3900, 3500, 0.1, 0.1, 0.02); },
  'ice-break': () => { burst(3600, 0.3, 0.9); burst(1200, 0.35, 0.8, 0.03); [2900, 3700, 2300, 4300, 3100].forEach((f, i) => tone('sine', f, f * 0.86, 0.22, 0.17, 0.03 + i * 0.055)); tone('sine', 160, 60, 0.25, 0.6); },
  door: () => { tone('sawtooth', 70, 118, 0.55, 0.16); burst(340, 0.55, 0.3); burst(1900, 0.05, 0.4, 0.5); tone('sine', 90, 50, 0.12, 0.5, 0.5); },
  splash: () => { burst(1100, 0.35, 0.7); burst(2600, 0.28, 0.4, 0.05); tone('sine', 320, 90, 0.18, 0.3); },
  wade: () => { burst(900, 0.16, 0.4); burst(1800, 0.12, 0.2, 0.05); },
  creak: () => { tone('sawtooth', 96, 74, 1.4, 0.12); tone('sine', 310, 220, 1.1, 0.1, 0.2); },
  'hit-stone': () => { burst(1500, 0.07, 0.6); burst(4200, 0.05, 0.25, 0.02); },
  'hit-metal': () => { burst(3600, 0.04, 0.5); tone('triangle', 1900, 1750, 0.22, 0.22); tone('sine', 3130, 3000, 0.3, 0.1); },
  'hit-wood': () => { burst(800, 0.06, 0.7); tone('sine', 260, 120, 0.07, 0.4); },
  smash: () => { burst(1100, 0.12, 0.9); burst(420, 0.2, 0.7, 0.02); tone('triangle', 330, 110, 0.12, 0.4); burst(2600, 0.06, 0.3, 0.09); },
  knock: () => { burst(900, 0.05, 0.6); tone('sine', 230, 130, 0.07, 0.5); },
  down: () => { tone('sawtooth', 620, 45, 0.7, 0.35); burst(1800, 0.25, 0.6); burst(500, 0.4, 0.5, 0.12); },
  bell: () => { tone('sine', 523, 520, 2.4, 0.4); tone('sine', 1409, 1400, 1.4, 0.14); },
  horn: () => { tone('sawtooth', 87, 86, 2.2, 0.35); tone('triangle', 130, 129, 2.2, 0.4); },
  gust: () => burst(500, 2.5, 0.5),
  jump: () => tone('sine', 260, 520, 0.14, 0.3),
  launch: () => { tone('sine', 180, 1300, 0.45, 0.5); burst(900, 0.3, 0.35); },
  land: () => { tone('sine', 130, 50, 0.12, 0.5); burst(500, 0.08, 0.3); },
  warp: () => { tone('sine', 1500, 200, 0.4, 0.35); tone('triangle', 300, 1900, 0.4, 0.3, 0.1); },
  'power-dash': () => { burst(3200, 0.22, 0.7); tone('sawtooth', 300, 2200, 0.16, 0.3); tone('square', 1800, 500, 0.1, 0.12, 0.08); },
  'power-guard': () => { tone('sine', 220, 520, 0.4, 0.45); tone('triangle', 660, 880, 0.5, 0.2, 0.08); burst(1800, 0.25, 0.2); },
  'power-ghost': () => { tone('sine', 900, 300, 0.7, 0.3); tone('triangle', 1350, 450, 0.7, 0.14, 0.05); burst(700, 0.6, 0.2); },
  'power-leap': () => { [300, 450, 675].forEach((f, i) => tone('sine', f, f * 2, 0.2, 0.3, i * 0.07)); },
  'power-frost': () => { burst(4200, 0.5, 0.7); burst(1400, 0.4, 0.5, 0.05); [2600, 3300, 3900].forEach((f, i) => tone('sine', f, f * 0.7, 0.3, 0.14, i * 0.05)); tone('sine', 140, 50, 0.4, 0.6); },
  'power-pull': () => { tone('sine', 70, 34, 1.4, 0.8); tone('sawtooth', 240, 60, 1.2, 0.18); burst(300, 1.1, 0.5); },
  'power-second': () => { [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.4, 0.22, i * 0.09)); },
  'power-drive': () => { tone('sawtooth', 90, 420, 0.5, 0.34); burst(900, 0.4, 0.4); tone('square', 420, 640, 0.2, 0.1, 0.3); },
  'power-got': () => { [587, 880, 1175, 1760].forEach((f, i) => tone('square', f, f, 0.12, 0.16, i * 0.05)); },
  'power-over': () => tone('triangle', 700, 260, 0.25, 0.25),
  second: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f * 1.01, 0.5, 0.3, i * 0.06)); burst(3000, 0.6, 0.3); },
  victory: () => { [392, 523, 659, 784].forEach((f, i) => { tone('square', f, f, 0.16, 0.16, i * 0.12); tone('triangle', f / 2, f / 2, 0.2, 0.3, i * 0.12); }); [523, 659, 784, 1047].forEach((f) => { tone('sawtooth', f, f, 0.95, 0.07, 0.52); tone('triangle', f, f, 1.1, 0.14, 0.52); }); tone('sine', 98, 98, 0.9, 0.5, 0.52); burst(5200, 0.5, 0.16, 0.52); },
  cheer: () => { burst(1300, 1.7, 0.3, 0.1); burst(2200, 1.3, 0.2, 0.3); [0.25, 0.5, 0.9].forEach((d) => tone('sine', 1500, 2300, 0.18, 0.05, d)); },
  firework: () => { tone('sine', 420, 1500, 0.22, 0.12); burst(600, 0.4, 0.6, 0.22); burst(4200, 0.5, 0.25, 0.26); tone('sine', 120, 40, 0.3, 0.6, 0.22); },
  tick2: () => tone('triangle', 1240, 1500, 0.05, 0.22),
  mega: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, 0.18, 0.22, i * 0.07)),
  pickup: () => [660, 880, 1320].forEach((f, i) => tone('triangle', f, f, 0.12, 0.35, i * 0.06)),
  hit: () => tone('triangle', 1500, 2100, 0.07, 0.5),
  head: () => { tone('triangle', 1700, 2600, 0.08, 0.6); tone('triangle', 2600, 3400, 0.1, 0.4, 0.06); },
  hurt: () => { tone('sine', 190, 55, 0.25, 0.8); burst(700, 0.15, 0.5); },
  miss: () => burst(5200, 0.12, 0.15),
  empty: () => burst(2500, 0.03, 0.3),
  'mag-out': () => { burst(2300, 0.04, 0.45); burst(900, 0.07, 0.35, 0.03); },
  'mag-in': () => { burst(1300, 0.05, 0.6); burst(3100, 0.03, 0.45, 0.035); tone('triangle', 260, 140, 0.06, 0.3); },
  rack: () => { burst(2700, 0.05, 0.5); burst(1500, 0.06, 0.6, 0.09); tone('triangle', 420, 240, 0.05, 0.18, 0.09); },
  latch: () => { burst(3400, 0.03, 0.4); tone('triangle', 900, 620, 0.04, 0.15); },
  'shells-drop': () => [0.12, 0.17, 0.23, 0.31, 0.36, 0.46].forEach((d) => tone('triangle', 2300 + Math.random() * 1200, 2100, 0.07, 0.09, d)),
  'shell-in': () => { burst(1700, 0.045, 0.5); burst(700, 0.05, 0.4, 0.03); },
  slap: () => { burst(800, 0.06, 0.8); burst(2400, 0.03, 0.3); },
  'cell-out': () => { burst(5200, 0.16, 0.35); tone('sine', 900, 240, 0.18, 0.25); burst(1900, 0.04, 0.4); },
  'cell-in': () => { burst(1500, 0.05, 0.55); tone('sine', 180, 420, 0.12, 0.3); },
  'power-up': () => { tone('sine', 300, 1250, 0.32, 0.26); tone('triangle', 600, 2500, 0.3, 0.07, 0.04); },
  vent: () => { burst(6400, 0.4, 0.4); burst(3000, 0.25, 0.25, 0.05); },
  crank: () => { burst(2100, 0.035, 0.4); tone('triangle', 520, 700, 0.07, 0.16); burst(2600, 0.03, 0.3, 0.07); },
  cork: () => { tone('sine', 420, 1300, 0.06, 0.5); burst(1200, 0.04, 0.4); },
  gulp: () => { tone('sine', 330, 130, 0.11, 0.6); tone('sine', 260, 110, 0.12, 0.5, 0.14); },
  chime: () => [1568, 2349, 3136].forEach((f, i) => tone('sine', f, f, 0.35, 0.13, i * 0.05)),
  draw: () => { for (let i = 0; i < 6; i += 1) burst(1100 + i * 160, 0.025, 0.25, i * 0.035); },
  squeak: () => { tone('sine', 900, 1700, 0.08, 0.3); tone('sine', 1600, 1000, 0.07, 0.2, 0.08); },
  quack: () => { tone('sawtooth', 520, 300, 0.12, 0.3); burst(1300, 0.09, 0.3); },
  peel: () => burst(3600, 0.1, 0.4),
  cloth: () => { burst(700, 0.16, 0.22); burst(1500, 0.1, 0.12, 0.06); },
  tap: () => { burst(3200, 0.018, 0.28); tone('triangle', 1250, 980, 0.035, 0.12); },
  joined: () => { tone('triangle', 660, 660, 0.08, 0.25); tone('triangle', 990, 990, 0.14, 0.25, 0.08); },
  medal: () => [784, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.14, 0.28, i * 0.05)),
  level: () => [523, 784, 1047, 1568].forEach((f, i) => tone('square', f, f, 0.2, 0.16, i * 0.08)),
  low: () => tone('sine', 95, 60, 0.13, 0.5),
  reload: () => { burst(1800, 0.05, 0.4); burst(2600, 0.06, 0.5, 0.18); },
  loaded: () => tone('square', 500, 900, 0.07, 0.15),
  swap: () => burst(2200, 0.05, 0.35),
  shield: () => tone('sine', 280, 900, 0.4, 0.4),
  flash: () => { burst(6000, 0.5, 0.7); tone('sine', 3200, 2800, 1, 0.12); },
  tick: () => tone('square', 660, 640, 0.08, 0.2),
  go: () => tone('square', 990, 1320, 0.3, 0.3),
  boom: () => { burst(900, 0.45, 0.9); tone('sine', 240, 35, 0.4, 0.7); },
  charge: () => tone('sine', 420, 1100, 0.5, 0.12),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.22, 0.2, i * 0.11)),
  lose: () => [440, 370, 294].forEach((f, i) => tone('square', f, f * 0.95, 0.3, 0.2, i * 0.17)),
};

export function setRain(amount) {
  backdrop?.shower?.gain.setTargetAtTime(amount, ctx.currentTime, 0.8);
}

export function play(name, loud = 1, at = null) {
  if (!ctx || !SOUNDS[name] || loud < 0.005) return;
  level = loud;
  vary = at ? 0.94 + Math.random() * 0.12 : 1;
  bus = at ? placeAt(at) : out;
  SOUNDS[name]();
  bus = out;
  level = vary = 1;
}
export function buzz(ms) {
  if (!settings.haptics) return;
  if (native) window.Capacitor.nativePromise?.('Haptics', 'impact', { style: ms > 60 ? 'HEAVY' : ms > 20 ? 'MEDIUM' : 'LIGHT' })?.catch?.(() => {});
  else navigator.vibrate?.(ms);
}
