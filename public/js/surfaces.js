import * as THREE from 'three';

function maker(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function noise(size, cells, seed) {
  const random = maker(seed);
  const grid = Float32Array.from({ length: cells * cells }, random);
  const out = new Float32Array(size * size);
  const at = new Int32Array(size);
  const ease = new Float32Array(size);
  for (let i = 0; i < size; i += 1) {
    const v = (i / size) * cells;
    at[i] = v | 0;
    const f = v - at[i];
    ease[i] = f * f * (3 - 2 * f);
  }
  for (let y = 0; y < size; y += 1) {
    const top = at[y] * cells;
    const low = ((at[y] + 1) % cells) * cells;
    for (let x = 0; x < size; x += 1) {
      const next = (at[x] + 1) % cells;
      const a = grid[top + at[x]] + (grid[top + next] - grid[top + at[x]]) * ease[x];
      const b = grid[low + at[x]] + (grid[low + next] - grid[low + at[x]]) * ease[x];
      out[y * size + x] = a + (b - a) * ease[y];
    }
  }
  return out;
}

function cloud(size, cells, octaves, seed) {
  const out = new Float32Array(size * size);
  let weight = 0.5;
  let total = 0;
  for (let o = 0; o < octaves && cells << o <= size / 2; o += 1) {
    const layer = noise(size, cells << o, seed + o * 97);
    for (let i = 0; i < out.length; i += 1) out[i] += layer[i] * weight;
    total += weight;
    weight *= 0.5;
  }
  for (let i = 0; i < out.length; i += 1) out[i] /= total;
  return out;
}

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const step = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const near = (v, line, wide) => 1 - step(0, wide, Math.abs(v - line));
const wrap = (v) => Math.min(v, 1 - v);

const RECIPES = {
  slab: ({ big, fine, grit, cuts }) => ({
    bump: 2.2,
    at: (i, u, v) => {
      const joint = Math.max(1 - step(0.002, 0.006, wrap((u * 2) % 1) / 2), 1 - step(0.002, 0.006, wrap((v * 2) % 1) / 2));
      const crack = near(cuts[i], 0.5, 0.006) * step(0.6, 0.68, big[i]);
      const plate = 0.93 + 0.1 * (((Math.floor(u * 2) * 7 + Math.floor(v * 2) * 3) % 4) / 3);
      const pit = step(0.72, 0.85, grit[i]);
      const tone = (0.62 + fine[i] * 0.22 + grit[i] * 0.12) * plate * (1 - joint * 0.55) * (1 - crack * 0.5);
      return { h: 0.5 + fine[i] * 0.07 + grit[i] * 0.05 - joint * 0.35 - crack * 0.3 - pit * 0.06, c: [tone, tone * 0.985, tone * 0.96], r: 0.72 + grit[i] * 0.2 - fine[i] * 0.08, m: 0, a: 1 - joint * 0.6 - crack * 0.4 };
    },
  }),
  block: ({ big, fine, grit, cuts }) => ({
    bump: 3,
    at: (i, u, v) => {
      const row = Math.floor(v * 4);
      const x = (u * 2 + (row % 2) * 0.5) % 1;
      const y = (v * 4) % 1;
      const gap = Math.max(1 - step(0.004, 0.016, wrap(x) / 2), 1 - step(0.004, 0.016, wrap(y) / 4));
      const stone = ((Math.floor(u * 2 + (row % 2) * 0.5) * 5 + row * 3) % 7) / 7;
      const chip = step(0.62, 0.74, fine[i]) * (1 - step(0.02, 0.09, Math.min(wrap(x) / 2, wrap(y) / 4)));
      const vein = near(cuts[i], 0.5, 0.006) * step(0.62, 0.7, big[i]) * 0.45;
      const tone = (0.68 + stone * 0.12 + fine[i] * 0.2 + grit[i] * 0.08) * (1 - gap * 0.5) * (1 - vein);
      return { h: 0.5 + fine[i] * 0.22 + grit[i] * 0.07 + stone * 0.08 - gap * 0.4 - chip * 0.25 - vein * 0.3, c: [tone, tone * 0.97, tone * 0.93], r: 0.82 + grit[i] * 0.14, m: 0, a: 1 - gap * 0.65 - chip * 0.2 };
    },
  }),
  panel: ({ fine, grit, veins, streak }) => ({
    bump: 2.4,
    at: (i, u, v) => {
      const y = (v * 2) % 1;
      const seam = Math.max(1 - step(0.003, 0.009, wrap(u)), 1 - step(0.003, 0.009, wrap(y) / 2));
      const lip = Math.max(near(wrap(u), 0.02, 0.01), near(wrap(y) / 2, 0.02, 0.01)) * 0.35;
      const bx = wrap((u * 4 + 0.5) % 1) / 4;
      const nearSeam = Math.abs(wrap(y) / 2 - 0.045);
      const bolt = 1 - step(0.006, 0.011, Math.hypot(0.125 - bx, nearSeam));
      const scratch = near(veins[i], 0.5, 0.006) * step(0.5, 0.7, grit[i]);
      const worn = step(0.6, 0.72, fine[i]) * (1 - step(0.01, 0.07, Math.min(wrap(u), wrap(y) / 2)));
      const dirt = step(0.45, 0.8, streak[i]) * 0.28;
      const bare = Math.max(worn, scratch * 0.7);
      const tone = (0.8 + fine[i] * 0.12) * (1 - seam * 0.6) * (1 - dirt);
      return { h: 0.5 - seam * 0.45 + lip * 0.3 + bolt * 0.35 - bare * 0.05 + fine[i] * 0.02, c: [tone, tone, tone].map((t) => t * (1 - bare) + 0.62 * bare), r: 0.42 + fine[i] * 0.16 + dirt * 0.9 - bare * 0.1, m: 0.25 + bare * 0.65, a: 1 - seam * 0.6 };
    },
  }),
  container: ({ fine, grit, veins, streak }) => ({
    bump: 5,
    at: (i, u, v) => {
      const p = (u * 8) % 1;
      const rib = step(0.08, 0.22, p) * (1 - step(0.58, 0.72, p));
      const railing = Math.max(1 - step(0.045, 0.06, v), step(0.94, 0.955, v));
      const rust = step(0.6, 0.78, fine[i] + (1 - step(0, 0.22, v)) * 0.16 + railing * 0.05);
      const scratch = near(veins[i], 0.5, 0.007) * step(0.55, 0.7, grit[i]);
      const dirt = step(0.42, 0.85, streak[i]) * 0.34 + (1 - step(0, 0.3, v)) * 0.12;
      const tone = (0.84 + fine[i] * 0.14) * (1 - dirt) * (0.86 + rib * 0.14);
      const h = railing ? Math.max(rib, railing) : rib;
      return { h: h * 0.5 + fine[i] * 0.02 - rust * 0.03 + grit[i] * 0.01, c: [tone * (1 - rust) + 0.36 * rust, tone * (1 - rust) + 0.17 * rust, tone * (1 - rust) + 0.09 * rust].map((t) => t + scratch * 0.12), r: 0.46 + fine[i] * 0.14 + rust * 0.4 + dirt * 0.3, m: 0.15 * (1 - rust), a: 0.72 + h * 0.28, bare: rust };
    },
  }),
  crate: ({ fine, grit, veins, streak }) => ({
    bump: 3.4,
    at: (i, u, v) => {
      const edge = Math.min(wrap(u), wrap(v));
      const frame = 1 - step(0.095, 0.11, edge);
      const brace = 1 - step(0.05, 0.062, Math.abs(u - v) / 1.414);
      const top = Math.max(frame, brace);
      const plank = 1 - step(0.004, 0.012, wrap((v * 6) % 1) / 6);
      const corner = 1 - step(0.1, 0.105, Math.max(wrap(u), wrap(v)));
      const bolt = 1 - step(0.012, 0.018, Math.hypot(wrap(u) - 0.052, wrap(v) - 0.052));
      const grain = 0.82 + streak[i] * 0.2 + fine[i] * 0.1;
      const gap = Math.max(plank * (1 - top), near(edge, 0.102, 0.008) * (1 - brace) * 0.8);
      const wear = step(0.62, 0.75, grit[i] * 0.5 + fine[i] * 0.5);
      const wood = [0.92 * grain, 0.78 * grain, 0.6 * grain].map((t) => t * (1 - gap * 0.7) * (0.82 + top * 0.18) + wear * 0.05);
      const steel = 0.42 + fine[i] * 0.14;
      return { h: 0.2 + top * 0.4 + corner * 0.12 + bolt * 0.12 - gap * 0.2 + (streak[i] - 0.5) * 0.06 + near(veins[i], 0.5, 0.01) * -0.03, c: corner ? wood.map((t) => t * (1 - corner) + steel * corner) : wood, r: 0.74 + grit[i] * 0.14 - corner * 0.34, m: corner * 0.85, a: 1 - gap * 0.6 };
    },
  }),
  snow: ({ big, fine, grit, streak }) => ({
    bump: 2.6,
    at: (i, u, v) => {
      const wave = 0.5 + 0.5 * Math.sin((v * 7 + big[i] * 2.4 + Math.sin(u * Math.PI * 2) * 0.35) * Math.PI * 2);
      const crust = step(0.55, 0.7, fine[i]);
      const h = 0.35 + wave * 0.13 * big[i] + fine[i] * 0.3 + grit[i] * 0.07 + crust * 0.05;
      const tone = 0.88 + fine[i] * 0.09 - grit[i] * 0.03;
      return { h, c: [tone, tone * 1.005, tone * 1.02], r: 0.78 + grit[i] * 0.2, m: 0, a: 0.82 + h * 0.2 + streak[i] * 0.02 };
    },
  }),
  rock: ({ big, fine, grit, cuts, veins }) => ({
    bump: 6.5,
    at: (i, u, v) => {
      const layer = 0.5 + 0.5 * Math.sin((v * 6 + big[i] * 3 + fine[i] * 0.8) * Math.PI * 2);
      const crack = Math.max(near(cuts[i], 0.5, 0.014) * step(0.48, 0.62, big[i]), near(veins[i], 0.5, 0.008) * 0.5);
      const lichen = step(0.6, 0.74, big[i]) * step(0.5, 0.6, fine[i]);
      const tone = (0.34 + fine[i] * 0.3 + grit[i] * 0.13 + layer * 0.06) * (1 - crack * 0.3);
      return { h: 0.25 + fine[i] * 0.45 + layer * 0.12 + grit[i] * 0.07 - crack * 0.3, c: [tone * 0.98 + lichen * 0.05, tone + lichen * 0.05, tone * 1.05 - lichen * 0.03], r: 0.84 + grit[i] * 0.14, m: 0, a: 1 - crack * 0.6 };
    },
  }),
  tiles: ({ big, fine, grit, veins }) => ({
    bump: 1.4,
    at: (i, u, v) => {
      const [x, y] = [(u * 4) % 1, (v * 4) % 1];
      const joint = Math.max(1 - step(0.006, 0.018, wrap(x)), 1 - step(0.006, 0.018, wrap(y)));
      const one = ((Math.floor(u * 4) * 5 + Math.floor(v * 4) * 3) % 7) / 7;
      const scuff = near(veins[i], 0.5, 0.012) * step(0.5, 0.65, big[i]);
      const stain = step(0.56, 0.78, big[i]) * 0.25;
      const tone = (0.72 + one * 0.1 + fine[i] * 0.09) * (1 - joint * 0.6) * (1 - stain) + scuff * 0.06;
      return { h: 0.5 - joint * 0.3 + fine[i] * 0.03, c: [tone, tone, tone * 0.98], r: 0.34 + fine[i] * 0.2 + stain + scuff * 0.2, m: 0, a: 1 - joint * 0.5 };
    },
  }),
  planks: ({ fine, grit, veins, streak }) => ({
    bump: 3.2,
    at: (i, u, v) => {
      const row = Math.floor(v * 6);
      const y = (v * 6) % 1;
      const gap = 1 - step(0.012, 0.05, wrap(y));
      const end = 1 - step(0.003, 0.008, wrap((u + row * 0.37) % 1));
      const one = ((row * 5) % 6) / 6;
      const knot = step(0.7, 0.8, fine[i]) * 0.3;
      const tone = (0.6 + one * 0.16 + streak[i] * 0.34 - knot * 0.5) * (1 - Math.max(gap, end) * 0.75);
      const nail = 1 - step(0.004, 0.008, Math.hypot(wrap((u + row * 0.37) % 1) - 0.02, (wrap(y) - 0.25) / 6));
      return { h: 0.45 + streak[i] * 0.16 - Math.max(gap, end) * 0.4 + near(veins[i], 0.5, 0.014) * -0.05, c: [tone, tone * 0.93, tone * 0.84].map((t) => t * (1 - nail * 0.6)), r: 0.74 + grit[i] * 0.2, m: nail * 0.6, a: 1 - gap * 0.6 };
    },
  }),
  asphalt: ({ big, fine, grit, cuts, veins }) => ({
    bump: 2.6,
    at: (i, u, v) => {
      const seam = 1 - step(0.002, 0.007, wrap(v));
      const crack = Math.max(near(cuts[i], 0.5, 0.007) * step(0.54, 0.62, big[i]), near(veins[i], 0.5, 0.004) * step(0.6, 0.7, fine[i]));
      const patch = step(0.6, 0.63, big[i]);
      const stone = step(0.55, 0.9, grit[i]);
      const tone = (0.3 + fine[i] * 0.16 + stone * 0.17) * (1 - patch * 0.24) * (1 - crack * 0.6) * (1 - seam * 0.4);
      return { h: 0.45 + stone * 0.17 + fine[i] * 0.1 - crack * 0.4 - seam * 0.2 + patch * 0.05, c: [tone, tone * 1.01, tone * 1.04], r: 0.76 + grit[i] * 0.16 - patch * 0.12, m: 0, a: 1 - crack * 0.6 - seam * 0.3 };
    },
  }),
  grate: ({ fine, grit, streak }) => ({
    bump: 5,
    at: (i, u, v) => {
      const [x, y] = [(u * 20) % 1, (v * 5) % 1];
      const bar = 1 - step(0.2, 0.3, Math.abs(x - 0.5));
      const cross = 1 - step(0.05, 0.08, wrap(y));
      const frame = Math.max(1 - step(0.012, 0.018, wrap(u)), 1 - step(0.012, 0.018, wrap(v)));
      const top = Math.max(bar, cross, frame);
      const rust = step(0.6, 0.74, fine[i] * 0.8 + streak[i] * 0.25);
      const tone = 0.05 + top * (0.52 + fine[i] * 0.16 + grit[i] * 0.05);
      return { h: 0.1 + top * 0.6, c: [tone * (1 - rust * 0.3), tone * (1 - rust * 0.52), tone * (1 - rust * 0.68)], r: 0.4 + rust * 0.4 + (1 - top) * 0.3, m: 0.7 * top * (1 - rust), a: 0.3 + top * 0.7 };
    },
  }),
  ice: ({ size, big, fine, grit, cuts, veins }) => {
    const random = maker(51);
    const sites = Array.from({ length: 36 }, () => [random(), random()]);
    const count = 6;
    return {
      bump: 0.7,
      at: (i, u, v) => {
        const [px, py] = [u + (fine[i] - 0.5) * 0.07, v + (big[i] - 0.5) * 0.07];
        const [cx, cy] = [Math.floor(px * count), Math.floor(py * count)];
        let one = 9;
        let two = 9;
        for (let y = cy - 1; y <= cy + 1; y += 1) for (let x = cx - 1; x <= cx + 1; x += 1) {
          const site = sites[(((y + count) % count) * count) + ((x + count) % count)];
          const d = Math.hypot((x + site[0]) / count - px, (y + site[1]) / count - py);
          if (d < one) [one, two] = [d, one];
          else if (d < two) two = d;
        }
        const main = 1 - step(0.0008, 0.0062 + grit[i] * 0.004, two - one);
        const hair = near(cuts[i], 0.5, 0.008) * step(0.44, 0.6, big[i]) + near(veins[i], 0.5, 0.005) * 0.7;
        const bubble = step(0.86, 0.95, grit[i]) * step(0.5, 0.62, fine[i]);
        const crack = Math.min(1, main + hair * 0.7);
        const frost = step(0.45, 0.75, fine[i]);
        return { h: 0.5 - crack * 0.2 + fine[i] * 0.1, c: [crack, frost, bubble], r: 0.06 + frost * 0.22 + crack * 0.35, m: 0, a: 1, size };
      },
    };
  },
  worn: ({ fine, grit, veins, streak }) => ({
    bump: 0.8,
    at: (i) => {
      const scratch = near(veins[i], 0.5, 0.005) * step(0.45, 0.65, grit[i]) + near(streak[i], 0.5, 0.008) * step(0.6, 0.75, fine[i]);
      return { h: 0.5 - scratch * 0.12 + fine[i] * 0.02, c: [1, 1, 1], r: 0.62 + fine[i] * 0.5 + scratch * 0.35, m: 1, a: 1 };
    },
  }),
};

const cache = new Map();
const SEEDS = ['slab', 'block', 'panel', 'container', 'crate', 'worn', 'snow', 'rock', 'tiles', 'planks', 'ice', 'asphalt', 'grate'];

export function surface(name, size, anisotropy) {
  const key = `${name}${size}`;
  if (cache.has(key)) return cache.get(key);
  const seed = 100 + SEEDS.indexOf(name) * 1000;
  const streakBase = noise(size, 64, seed + 7);
  const slow = cloud(size, 4, 3, seed + 8);
  const across = ['crate', 'worn', 'planks'].includes(name);
  const streak = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const line = across ? streakBase[((y) * size) + ((x >> 5) % size)] : streakBase[(((y >> 5) % size) * size) + x];
      streak[y * size + x] = line * 0.55 + slow[y * size + x] * 0.45;
    }
  }
  const layers = { cuts: cloud(size, 7, 6, seed + 5), big: cloud(size, 3, 4, seed + 1), fine: cloud(size, 8, 5, seed + 2), grit: noise(size, size / 2, seed + 3), veins: cloud(size, 5, 4, seed + 4), streak };
  const { bump, at } = RECIPES[name]({ ...layers, size });
  const height = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4);
  const packed = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const p = at(i, (x + 0.5) / size, (y + 0.5) / size);
      height[i] = p.h;
      for (let k = 0; k < 3; k += 1) color[i * 4 + k] = clamp(p.c[k]) * 255;
      color[i * 4 + 3] = clamp(1 - (p.bare ?? 0)) * 255;
      packed[i * 4] = clamp(p.a) * 255;
      packed[i * 4 + 1] = clamp(p.r) * 255;
      packed[i * 4 + 2] = clamp(p.m) * 255;
      packed[i * 4 + 3] = clamp(layers.big[i] * 1.6 - 0.3) * 255;
    }
  }
  const strength = bump * (size / 256);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const dx = (height[y * size + ((x + 1) % size)] - height[y * size + ((x + size - 1) % size)]) * strength;
      const dy = (height[((y + 1) % size) * size + x] - height[((y + size - 1) % size) * size + x]) * strength;
      const length = Math.hypot(dx, dy, 1);
      normal[i * 4] = (0.5 - (dx / length) * 0.5) * 255;
      normal[i * 4 + 1] = (0.5 - (dy / length) * 0.5) * 255;
      normal[i * 4 + 2] = (0.5 + 0.5 / length) * 255;
      normal[i * 4 + 3] = clamp(height[i]) * 255;
    }
  }
  const texture = (data, space = THREE.NoColorSpace) => {
    const map = new THREE.DataTexture(data, size, size);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = anisotropy;
    map.colorSpace = space;
    map.needsUpdate = true;
    return map;
  };
  const made = { color: texture(color, name === 'ice' ? THREE.NoColorSpace : THREE.SRGBColorSpace), packed: texture(packed), normal: texture(normal) };
  cache.set(key, made);
  return made;
}

export class Shape {
  constructor() {
    Object.assign(this, { position: [], normal: [], uv: [], color: [], lift: [], index: [] });
    this.tint = new THREE.Color();
  }

  point(x, y, z, nx, ny, nz, u, v, lift = 9) {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.uv.push(u, v);
    this.color.push(this.tint.r, this.tint.g, this.tint.b);
    this.lift.push(lift);
    return this.position.length / 3 - 1;
  }

  box({ x, y, z, w, h, d, bevel = 0.03, tint = 0xffffff, uv = 'world', tile = 2, power = 1, turn = 0 }) {
    this.tint.set(tint).multiplyScalar(power);
    const half = [w / 2, h / 2, d / 2];
    const b = Math.min(bevel, ...half.map((v) => v * 0.45));
    const middle = [x, y + h / 2, z];
    const long = w > d;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const ids = {};
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const signs = [sx, sy, sz];
      ids[signs] = [0, 1, 2].map((axis) => {
        const p = signs.map((s, k) => s * (k === axis ? half[k] : half[k] - b));
        const n = [0, 0, 0];
        n[axis] = signs[axis];
        const world = p.map((v, k) => v + middle[k]);
        let u;
        let v;
        if (uv === 'world') [u, v] = axis === 0 ? [world[2] / tile, world[1] / tile] : axis === 1 ? [world[0] / tile, world[2] / tile] : [world[0] / tile, world[1] / tile];
        else if (uv === 'face') [u, v] = axis === 0 ? [p[2] / d + 0.5, p[1] / h + 0.5] : axis === 1 ? [p[0] / w + 0.5, p[2] / d + 0.5] : [p[0] / w + 0.5, p[1] / h + 0.5];
        else [u, v] = axis === 1 ? (long ? [p[0] / 2, p[2] / d + 0.5] : [p[2] / 2, p[0] / w + 0.5]) : [(axis === 0 ? p[2] : p[0]) / 2, p[1] / h + 0.5];
        return this.point(middle[0] + p[0] * cos + p[2] * sin, world[1], middle[2] - p[0] * sin + p[2] * cos, n[0] * cos + n[2] * sin, n[1], -n[0] * sin + n[2] * cos, u, v, p[1] + half[1] + (y > 0.3 ? 1 : 0));
      });
    }
    const face = (list, out) => {
      const [p, q, r] = list.map((i) => new THREE.Vector3().fromArray(this.position, i * 3));
      const flip = q.clone().sub(p).cross(r.clone().sub(p)).dot(out) < 0;
      const ring = flip ? [...list].reverse() : list;
      for (let i = 1; i < ring.length - 1; i += 1) this.index.push(ring[0], ring[i], ring[i + 1]);
    };
    const facing = (v) => new THREE.Vector3(v[0] * cos + v[2] * sin, v[1], -v[0] * sin + v[2] * cos);
    const S = [-1, 1];
    for (let axis = 0; axis < 3; axis += 1) {
      const [k, l] = [0, 1, 2].filter((v) => v !== axis);
      for (const s of S) {
        const corner = (a, c) => { const g = []; g[axis] = s; g[k] = a; g[l] = c; return ids[g][axis]; };
        const out = [0, 0, 0];
        out[axis] = s;
        face([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], facing(out));
      }
      for (const a of S) for (const c of S) {
        const at = (e) => { const g = []; g[axis] = e; g[k] = a; g[l] = c; return ids[g]; };
        const out = [0, 0, 0];
        out[k] = a;
        out[l] = c;
        face([at(-1)[k], at(1)[k], at(1)[l], at(-1)[l]], facing(out));
      }
    }
    for (const sx of S) for (const sy of S) for (const sz of S) face(ids[[sx, sy, sz]], facing([sx, sy, sz]));
    return this;
  }

  add(source, matrix = new THREE.Matrix4(), tint = 0xffffff, power = 1, lift = 9) {
    this.tint.set(tint).multiplyScalar(power);
    const { position, normal, uv } = source.attributes;
    const turn = new THREE.Matrix3().getNormalMatrix(matrix);
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const base = this.position.length / 3;
    for (let i = 0; i < position.count; i += 1) {
      p.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      this.point(p.x, p.y, p.z, n.x, n.y, n.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, lift);
    }
    const mirrored = matrix.determinant() < 0;
    const count = source.index ? source.index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => base + (source.index ? source.index.getX(i + k) : i + k));
      this.index.push(a, mirrored ? c : b, mirrored ? b : c);
    }
    return this;
  }

  get empty() {
    return !this.index.length;
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    const set = (name, list, size) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    set('position', this.position, 3);
    set('normal', this.normal, 3);
    set('uv', this.uv, 2);
    set('color', this.color, 3);
    set('lift', this.lift, 1);
    geometry.setIndex(this.index);
    return geometry;
  }
}

export const AIR = /* glsl */`
  uniform vec3 airColor;
  uniform vec3 airGlow;
  uniform vec3 sunWay;
  uniform vec3 airShape;
  vec3 throughAir(vec3 color, vec3 spot) {
    vec3 ray = spot - cameraPosition;
    float far = length(ray);
    ray /= max(far, 0.001);
    float thick = exp(-max(0.0, min(spot.y, cameraPosition.y)) * airShape.z);
    float amount = (1.0 - exp(-max(0.0, far - airShape.x) * airShape.y)) * mix(0.55, 1.0, thick);
    float glow = pow(max(0.0, dot(ray, sunWay)), 6.0);
    return mix(color, airColor + airGlow * glow, clamp(amount, 0.0, 1.0));
  }`;

/* Frostbite Outpost only: where it is warm inside, where it is underground, and where snow settles. */
export const COLD = /* glsl */`
  uniform vec4 rooms[4];
  uniform float roomTop[4];
  float indoors(vec3 p) { float v = 0.0; for (int i = 0; i < 4; i++) { vec2 d = rooms[i].zw - abs(p.xz - rooms[i].xy); v = max(v, smoothstep(0.05, 0.3, min(d.x, d.y)) * step(p.y, roomTop[i]) * step(-0.3, p.y)); } return v; }
  float under(vec3 p) { return smoothstep(-0.5, -1.9, p.y); }
  vec3 warmth(vec3 p, float inside, float below) {
    float lit = 0.0;
    for (int i = 0; i < 4; i++) { vec2 at = p.xz - rooms[i].xy; vec2 d = rooms[i].zw - abs(at); if (min(d.x, d.y) < 0.0) continue; vec2 q = mod(at + 2.5, 5.0) - 2.5; float h = roomTop[i] - 0.4 - p.y; lit = 1.0 / (1.0 + dot(q, q) * 0.24 + h * h * 0.1); }
    vec2 q = p.z > -4.05 ? vec2(mod(p.x + 2.5, 7.0) - 3.5, p.z + 2.0) : vec2(p.x < 7.0 ? p.x : p.x - 15.5, mod(p.z + 3.5, 7.0) - 3.5);
    float h = -0.7 - p.y;
    float cave = 1.0 / (1.0 + dot(q, q) * 0.5 + h * h * 0.16);
    return vec3(1.0, 0.71, 0.45) * (inside * (0.1 + lit * 1.1) + below * (0.03 + cave * 1.05));
  }`;

/* Neon Harbor only: inside buildings, the ship's hold and the tunnels it is dark except for the lamps there. */
export const HALLS = /* glsl */`
  uniform vec4 halls[8];
  uniform vec4 hallSpan[8];
  vec3 hallLight;
  uniform highp sampler2D hallMap;
  uniform float hallWide;
  float indoors(vec3 p) {
    hallLight = vec3(0.0);
    /* A small picture of the map says which room is here, so there is nothing to search through. */
    int i = int(textureLod(hallMap, p.xz / hallWide + 0.5, 0.0).r + 0.5) - 1;
    if (i < 0) return 0.0;
    if (i == 5 && p.y > 5.25) i = 4;
    vec2 at = p.xz - halls[i].xy; vec2 d = halls[i].zw - abs(at);
    float here = smoothstep(0.02, 0.2, min(d.x, d.y)) * step(hallSpan[i].x, p.y) * step(p.y, hallSpan[i].y);
    vec2 q = mod(at + 2.5, 5.0) - 2.5; float h = hallSpan[i].y - 0.45 - p.y;
    float lit = 1.0 / (1.0 + dot(q, q) * 0.2 + h * h * 0.09);
    hallLight = (hallSpan[i].z > 0.5 ? vec3(1.0, 0.72, 0.44) : vec3(0.62, 0.9, 1.0)) * (0.09 + lit * hallSpan[i].w) * here;
    return here;
  }
  float under(vec3 p) { return smoothstep(-0.35, -1.3, p.y) * smoothstep(17.0, 13.0, p.z); }
  vec3 warmth(vec3 p, float inside, float below) {
    float line = p.x < -13.0 ? -17.3 : p.x > 20.0 ? 24.3 : p.z < -13.8 ? -6.5 : -0.3;
    vec2 q = abs(p.z + 12.1) < 1.95 ? vec2(mod(p.x + 3.0, 6.0) - 3.0, p.z + 12.1) : vec2(p.x - line, mod(p.z + 2.4, 6.0) - 3.0);
    float h = -0.75 - p.y; float cave = 1.0 / (1.0 + dot(q, q) * 0.45 + h * h * 0.18);
    vec3 lamp = mix(vec3(1.0, 0.36, 0.2), vec3(0.45, 1.0, 0.72), step(0.5, fract(p.x * 0.0833 + p.z * 0.0833 + 0.3)));
    return hallLight * inside + mix(vec3(1.0, 0.74, 0.46), lamp, 0.3) * below * (0.05 + cave * 1.5);
  }`;

const RIPPLES = /* glsl */`
  vec2 dropRing(vec2 at, float seed) { vec2 cell = floor(at); vec2 p = fract(at) - 0.5; float k = fract(sin(dot(cell + seed, vec2(41.3, 289.1))) * 43758.55); float t = fract(airTime * 0.85 + k); p -= (vec2(k, fract(k * 17.3)) - 0.5) * 0.5; float d = length(p); float ring = sin((d - t * 0.42) * 60.0) * smoothstep(0.06, 0.0, abs(d - t * 0.42)) * (1.0 - t); return p / max(d, 0.01) * ring; }
  vec2 rainRings(vec2 p) { return dropRing(p * 2.6, 1.0) + dropRing(p * 3.7 + 0.37, 7.0) + dropRing(p * 5.3 + 0.71, 13.0) * 0.7; }`;

export function dress(material, shared, { ground = false, wet = 0, lights = true, deep = 0, steps = 0, cold = 0, halls = false } = {}) {
  const roofed = cold || halls;
  const sunk = deep > 0 && steps > 0;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.uniforms.wetness = { value: wet };
    shader.uniforms.sinkDepth = { value: deep };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lift;\nvarying float vLift;\nvarying vec3 vSpot;\nvarying vec3 vFace;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vLift = lift;
        vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vFace = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D bakedLight;
        uniform sampler2D bakedShade;
        uniform float bakedSize;
        uniform float wetness;
        uniform float rainNow;
        uniform float airTime;
        uniform float sinkDepth;
        uniform sampler2D mirrorMap;
        uniform mat4 mirrorMatrix;
        uniform float mirrorOn;
        varying float vLift;
        varying vec3 vSpot;
        varying vec3 vFace;
        float puddle = 0.0;
        vec2 deepUv;
        ${AIR}
        ${cold ? `${COLD}
        float inRoom; float below; float flakes = 0.0;` : halls ? `${HALLS}
        float inRoom; float below;` : ''}
        ${ground && wet ? RIPPLES : ''}`)
      .replace('#include <map_fragment>', `
        deepUv = vMapUv;
        ${halls ? 'inRoom = indoors(vSpot); below = under(vSpot); float openAir = 1.0 - max(inRoom, below);' : ''}
        ${sunk ? `
        float sinkFar = distance(vSpot, cameraPosition);
        if (sinkFar < 15.0) {
          vec3 sideX = dFdx(vSpot); vec3 sideY = dFdy(vSpot); vec2 gridX = dFdx(vMapUv); vec2 gridY = dFdy(vMapUv); vec3 out_ = normalize(vFace);
          vec3 r1 = cross(sideY, out_); vec3 r2 = cross(out_, sideX); float size = dot(sideX, r1);
          if (abs(size) > 1e-9) {
            vec3 alongU = (r1 * gridX.x + r2 * gridY.x) / size; vec3 alongV = (r1 * gridX.y + r2 * gridY.y) / size;
            vec3 ray = (vSpot - cameraPosition) / sinkFar; float into = max(0.22, -dot(ray, out_));
            vec3 slide = (ray / into + out_) * sinkDepth * smoothstep(15.0, 9.0, sinkFar); vec2 total = vec2(dot(alongU, slide), dot(alongV, slide));
            float layer = 0.0; float high = 1.0 - textureGrad(normalMap, deepUv, gridX, gridY).a; float before = high; vec2 hop = total / ${steps}.0;
            for (int i = 0; i < ${steps}; i++) { if (layer >= high) break; before = high - layer; deepUv += hop; layer += 1.0 / ${steps}.0; high = 1.0 - textureGrad(normalMap, deepUv, gridX, gridY).a; }
            float past = layer - high; deepUv -= hop * clamp(past / max(0.0001, past + before), 0.0, 1.0);
          }
        }` : ''}
        vec4 paint = texture2D(map, deepUv);
        float macro = texture2D(roughnessMap, vSpot.xz * 0.037 + vSpot.y * 0.021).a;
        float patches = texture2D(roughnessMap, vSpot.zx * 0.113 + 0.37).a;
        ${ground ? `
        vec3 again = texture2D(map, vMapUv * 0.37 + 0.21).rgb;
        paint.rgb = mix(paint.rgb, paint.rgb * again * 1.55, 0.6);
        float ways = smoothstep(0.69 - rainNow * 0.13, 0.8 - rainNow * 0.11, macro * 0.72 + patches * 0.42 - texture2D(normalMap, deepUv).a * 0.12 + 0.06);
        puddle = ways * wetness${halls ? ' * openAir' : ''};
        paint.rgb *= mix(1.0, 0.45, puddle) * mix(1.0, 0.78 - rainNow * 0.14, wetness * 0.6);` : ''}
        diffuseColor.rgb *= paint.rgb * mix(0.74, 1.16, macro) * mix(0.92, 1.06, patches);`)
      .replace('#include <color_fragment>', `diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, clamp(paint.a, 0.0, 1.0));${cold ? `
        inRoom = indoors(vSpot); below = under(vSpot);
        { float bumpy = texture2D(normalMap, deepUv).a; float open = (1.0 - inRoom) * (1.0 - smoothstep(-0.05, -0.5, vSpot.y));
          float lying = smoothstep(0.45, 0.8, vFace.y + (bumpy - 0.5) * 0.5 + (patches - 0.5) * 0.35);
          float blown = smoothstep(0.5, 0.05, vLift + (macro - 0.5) * 0.7 + bumpy * 0.2) * 0.85 + smoothstep(0.66, 0.92, patches * 0.6 + macro * 0.42 + bumpy * 0.12) * 0.4;
          flakes = clamp(max(lying, blown * step(-0.2, vFace.y)), 0.0, 1.0) * open * ${cold.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92) * (0.9 + patches * 0.14), flakes); }` : ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        ${cold ? 'metalnessFactor *= 1.0 - flakes; roughnessFactor = mix(roughnessFactor, 0.86, flakes);' : ''}`)
      .replace('#include <roughnessmap_fragment>', `
        vec4 packedMap = texture2D(roughnessMap, deepUv);
        float roughnessFactor = clamp(roughness * packedMap.g * mix(0.86, 1.12, patches), 0.05, 1.0);
        roughnessFactor *= 1.0 - rainNow * ${halls ? 'openAir * ' : ''}${ground ? '0.42' : '0.3 * smoothstep(-0.3, 0.6, vFace.y + 0.35)'};
        roughnessFactor = mix(roughnessFactor, 0.05, puddle);`)
      .replace('#include <normal_fragment_maps>', `${THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', 'deepUv')}
        normal = normalize(mix(normal, normalize(vNormal), puddle * 0.96));
        ${cold ? 'normal = normalize(mix(normal, normalize(vNormal), flakes * 0.65));' : ''}
        ${ground && wet ? `if (rainNow > 0.02) { vec2 rings = rainRings(vSpot.xz) * rainNow * smoothstep(17.0, 4.0, distance(vSpot, cameraPosition))${halls ? ' * openAir' : ''}; normal = normalize(normal + (viewMatrix * vec4(rings.x, 0.0, rings.y, 0.0)).xyz * mix(0.05, 0.2, puddle)); }` : ''}`)
      .replace('#include <aomap_fragment>', `
        vec2 floorAt = vSpot.xz / bakedSize + 0.5;
        float shade = packedMap.r;
        ${ground ? 'shade *= texture2D(bakedShade, floorAt).r;' : 'shade *= mix(0.5, 1.0, smoothstep(-0.05, 0.85, vLift));'}
        ${ground && wet ? `
        if (mirrorOn > 0.0) {
          vec4 seen = mirrorMatrix * vec4(vSpot, 1.0); vec2 bent = (normal - normalize(vNormal)).xy;
          float facing = saturate(dot(normal, normalize(vViewPosition))); float strong = (0.035 + 0.965 * pow(1.0 - facing, 5.0)) * mix(1.0, 0.3, smoothstep(0.1, 0.75, roughnessFactor));
          reflectedLight.indirectSpecular = min(textureLod(mirrorMap, seen.xy / seen.w + bent * 0.09, roughnessFactor * 6.5).rgb, vec3(8.0)) * strong * 1.8;
        }` : ''}
        ${roofed ? `shade *= mix(1.0, ${halls ? '0.13' : '0.2'}, inRoom) * mix(1.0, 0.07, below);` : ''}
        reflectedLight.indirectDiffuse *= shade;
        reflectedLight.indirectSpecular *= mix(shade, 1.0, 0.3);
        reflectedLight.directDiffuse *= mix(1.0, shade, 0.35);
        ${lights ? `
        vec3 spill = texture2D(bakedLight, ${ground ? 'floorAt' : '(vSpot.xz + vFace.xz * 0.9) / bakedSize + 0.5'}).rgb;
        spill *= spill * ${ground ? '3.2' : '2.6 * exp(-max(0.0, vSpot.y) * 0.55) * (0.65 + 0.35 * max(0.0, -vFace.y + 0.4))'};
        ${roofed ? 'spill *= (1.0 - below) * (1.0 - inRoom); if (inRoom + below > 0.004) spill += warmth(vSpot, inRoom, below) * 1.25 * packedMap.r;' : ''}
        reflectedLight.indirectDiffuse += spill * diffuseColor.rgb;` : ''}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir(gl_FragColor.rgb, vSpot);');
  };
  material.customProgramCacheKey = () => `dress${ground}${lights}${wet > 0}${sunk ? steps : 0}${cold}${halls}`;
  return material;
}
