import * as ort from '/vendor/ort/ort.wasm.min.mjs';
import { download } from './loader.js';

const SIZE = 416;
const LOOK_BINS = 17;
const ANIMALS_AND_TOYS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 77]);

ort.env.wasm.wasmPaths = { mjs: '/vendor/ort/ort-wasm-simd-threaded.mjs' };
ort.env.wasm.numThreads = 1;

const canvas = new OffscreenCanvas(SIZE, SIZE);
const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
const input = new Float32Array(3 * SIZE * SIZE);
const grid = [8, 16, 32].flatMap((stride) => {
  const n = SIZE / stride;
  return Array.from({ length: n * n }, (_, i) => [i % n, Math.floor(i / n), stride]);
});

const open = (model) => ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
const times = [];
let session = null;

async function start() {
  const [wasm, model] = await download(['/vendor/ort/ort-wasm-simd-threaded.wasm', '/models/person-fast.onnx'], (part) => postMessage({ t: 'progress', part }));
  postMessage({ t: 'loaded' });
  ort.env.wasm.wasmBinary = wasm.buffer;
  session = await open(model);
}

async function upgrade() {
  const usual = [...times].sort((a, b) => a - b)[times.length >> 1];
  if (!usual || usual > 45) return;
  try {
    const [model] = await download(['/models/person.onnx']);
    session = await open(model);
    postMessage({ t: 'upgraded' });
  } catch {
    return;
  }
}

const loading = start();
loading.then(
  () => postMessage({ t: 'ready', info: 'fast' }),
  (error) => postMessage({ t: 'failed', error: String(error) }),
);

function look(pixels, box) {
  const bins = new Array(LOOK_BINS).fill(0);
  let count = 0;
  for (let j = 0; j < 14; j += 1) {
    for (let i = 0; i < 14; i += 1) {
      const x = Math.round(box.x - box.w * 0.22 + (box.w * 0.44 * i) / 13);
      const y = Math.round(box.y - box.h * 0.24 + (box.h * 0.3 * j) / 13);
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const k = (y * SIZE + x) * 4;
      const [r, g, b] = [pixels[k], pixels[k + 1], pixels[k + 2]];
      const high = Math.max(r, g, b);
      const range = high - Math.min(r, g, b);
      count += 1;
      if (high < 34) bins[16] += 1;
      else if (range < high * 0.22) bins[12 + Math.min(3, high >> 6)] += 1;
      else {
        const hue = high === r ? ((g - b) / range + 6) % 6 : high === g ? (b - r) / range + 2 : (r - g) / range + 4;
        const slot = hue * 2;
        const low = Math.floor(slot) % 12;
        bins[low] += 1 - (slot % 1);
        bins[(low + 1) % 12] += slot % 1;
      }
    }
  }
  return count > 40 ? bins.map((v) => v / count) : null;
}

function iou(a, b) {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return w > 0 && h > 0 ? (w * h) / (a.w * a.h + b.w * b.h - w * h) : 0;
}

onmessage = async ({ data }) => {
  if (data.t === 'upgrade') {
    upgrade();
    return;
  }
  try {
    await loading;
    const start = performance.now();
    ctx.drawImage(data.bitmap, 0, 0, SIZE, SIZE);
    const pixels = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const area = SIZE * SIZE;
    let light = 0;
    let lit = 0;
    for (let i = 0, k = 0; i < area; i += 1, k += 4) {
      input[i] = pixels[k + 2];
      input[i + area] = pixels[k + 1];
      input[i + area * 2] = pixels[k];
      if (i % 97 === 0 && !(pixels[k] === 114 && pixels[k + 1] === 114 && pixels[k + 2] === 114)) {
        light += (pixels[k] + pixels[k + 1] * 2 + pixels[k + 2]) / 4;
        lit += 1;
      }
    }
    const output = Object.values(await session.run({ images: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) }))[0].data;
    const found = [];
    for (let i = 0; i < grid.length; i += 1) {
      const k = i * 85;
      if (output[k + 4] < 0.25) continue;
      let type = 0;
      for (let c = 1; c < 80; c += 1) if (output[k + 5 + c] > output[k + 5 + type]) type = c;
      const score = output[k + 4] * output[k + 5 + type];
      if (score < 0.3 || (type !== 0 && !ANIMALS_AND_TOYS.has(type))) continue;
      const [gx, gy, stride] = grid[i];
      found.push({ type, score, x: (output[k] + gx) * stride, y: (output[k + 1] + gy) * stride, w: Math.exp(output[k + 2]) * stride, h: Math.exp(output[k + 3]) * stride });
    }
    found.sort((a, b) => b.score - a.score);
    const kept = [];
    for (const box of found) if (!kept.some((other) => iou(box, other) > 0.5)) kept.push(box);
    const people = kept.filter((box) => box.type === 0).map((box) => ({
      x: box.x / SIZE, y: box.y / SIZE, w: box.w / SIZE, h: box.h / SIZE, score: box.score, look: look(pixels, box),
    }));
    if (times.length < 15) times.push(performance.now() - start);
    postMessage({ t: 'result', people, light: lit ? light / lit : 128, ms: performance.now() - start });
  } catch (error) {
    postMessage({ t: 'result', people: null, error: String(error) });
  } finally {
    data.bitmap.close();
  }
};
