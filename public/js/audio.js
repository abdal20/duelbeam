import { native } from './config.js';

let ctx;
let out;
let noise;
let level = 1;

export function unlockAudio() {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ctx = new Ctx();
    const limiter = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(limiter).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  ctx.resume();
}

function tone(type, from, to, time, volume = 0.4, delay = 0) {
  if (!ctx) return;
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + time);
  gain.gain.setValueAtTime(volume * level, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + time);
  osc.connect(gain).connect(out);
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
  filter.frequency.setValueAtTime(frequency, at);
  filter.frequency.exponentialRampToValueAtTime(frequency / 4, at + time);
  gain.gain.setValueAtTime(volume * level, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + time);
  src.connect(filter).connect(gain).connect(out);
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
  over: () => { tone('sawtooth', 180, 1400, 0.45, 0.3); tone('square', 700, 1400, 0.3, 0.15, 0.15); },
  chill: () => tone('sine', 3000, 1200, 0.35, 0.25),
  throw: () => { burst(1400, 0.14, 0.35); tone('sine', 420, 760, 0.12, 0.2); },
  blast: () => { burst(700, 0.7, 1.3); burst(240, 0.9, 1); tone('sine', 150, 26, 0.7, 1.1); tone('sawtooth', 420, 40, 0.3, 0.35); },
  jump: () => tone('sine', 260, 520, 0.14, 0.3),
  launch: () => { tone('sine', 180, 1300, 0.45, 0.5); burst(900, 0.3, 0.35); },
  land: () => { tone('sine', 130, 50, 0.12, 0.5); burst(500, 0.08, 0.3); },
  warp: () => { tone('sine', 1500, 200, 0.4, 0.35); tone('triangle', 300, 1900, 0.4, 0.3, 0.1); },
  mega: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, 0.18, 0.22, i * 0.07)),
  pickup: () => [660, 880, 1320].forEach((f, i) => tone('triangle', f, f, 0.12, 0.35, i * 0.06)),
  hit: () => tone('triangle', 1500, 2100, 0.07, 0.5),
  head: () => { tone('triangle', 1700, 2600, 0.08, 0.6); tone('triangle', 2600, 3400, 0.1, 0.4, 0.06); },
  hurt: () => { tone('sine', 190, 55, 0.25, 0.8); burst(700, 0.15, 0.5); },
  miss: () => burst(5200, 0.12, 0.15),
  empty: () => burst(2500, 0.03, 0.3),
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

export function play(name, loud = 1) {
  level = loud;
  SOUNDS[name]?.();
  level = 1;
}
export function buzz(ms) {
  if (native) window.Capacitor.nativePromise?.('Haptics', 'impact', { style: ms > 60 ? 'HEAVY' : ms > 20 ? 'MEDIUM' : 'LIGHT' })?.catch?.(() => {});
  else navigator.vibrate?.(ms);
}
