import { THREE } from './scene.js';
import { WEAPONS } from './rules.js';
import { Shape } from './surfaces.js';
import { floorAt, wallAt } from './world-map.js';
import { arm, dropFighter, makeFighter, poseFighter } from './fighter.js';

const TAU = Math.PI * 2;
const soft = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hop = (t, rate) => Math.abs(Math.sin(t * Math.PI * rate));
/* Where a weapon goes during a move: x, y, z from the chest, then how it is tilted. */
const UP = [0.3, 0.42, -0.1, 1.35, 0.1, -0.1];
const LOW = [0.26, -0.2, -0.2, -0.75, 0.25, 0];
const SIDE = [0.3, -0.12, -0.16, 0.95, -0.3, -0.35];

/* Every move is worked out from its age in seconds. hip, turn, chest and head are added to how someone stands.
   hand is where the free left hand goes, feet where the feet go, face is what the face does. */
export const MOVES = {
  dance: (t) => { const s = Math.sin(t * TAU); return { up: hop(t, 2) * 0.05, hip: [s * 0.09, -0.05 - hop(t, 2) * 0.03, 0], turn: [0, s * 0.35, s * 0.1], chest: [0.05, -s * 0.5, -s * 0.12], head: [0.05, s * 0.3, s * 0.12], hand: [-0.34 + s * 0.08, 0.42 + Math.sin(t * TAU * 2) * 0.16, -0.24], gun: [0.32, 0.12 - Math.sin(t * TAU * 2) * 0.12, -0.16, 1.1, 0.1, -0.2], feet: [[-0.2 + Math.min(0, s) * 0.1, Math.max(0, s) * 0.1, 0.02], [0.2 + Math.max(0, s) * 0.1, Math.max(0, -s) * 0.1, 0]], face: 'wave' }; },
  pose: (t) => { const k = soft(0.1, 0.45, t); return { hip: [0.05 * k, -0.02 * k, 0], turn: [0, 0.35 * k, 0.05 * k], chest: [0.1 * k, -0.15 * k, 0], head: [0.1 * k, -0.2 * k, 0], hand: [-0.24, 0.06, -0.06], gun: UP, blend: k, feet: [[-0.24, 0, -0.08], [0.2, 0, 0.1]], face: 'flex' }; },
  jump: (t) => { const p = (t * 1.15) % 1; const h = Math.max(0, Math.sin(p * Math.PI)); return { up: h * 0.55, hip: [0, -0.12 * (1 - h), 0], turn: [0, t > 1.8 ? soft(0.15, 0.85, p) * TAU * (Math.floor(t * 1.15) % 2) : 0, 0], chest: [0.12 * h, 0, 0], head: [0.16 * h, 0, 0], hand: [-0.34 + h * 0.06, 0.3 + h * 0.5, -0.16], gun: [0.3, 0.05 + h * 0.4, -0.12, 1.2, 0, -0.1], feet: [[-0.16, h * 0.2, 0.12 * h], [0.16, h * 0.1, -0.1 * h]], face: 'hop' }; },
  pump: (t) => { const b = Math.abs(Math.sin(t * Math.PI * 1.6)); return { up: b * 0.03, hip: [0, -0.06 + b * 0.03, 0], turn: [0, -0.25, 0], chest: [0.08 * b, 0.3, 0.05], head: [0.12 * b, 0.1, 0], hand: [-0.3, 0.42 + b * 0.4, -0.14], gun: LOW, feet: [[-0.22, 0, -0.1], [0.2, 0, 0.12]], face: 'flex' }; },
  wave: (t) => { const s = Math.sin(t * 9); return { hip: [0, -0.01, 0], turn: [0, 0.1, 0], chest: [0, 0, 0.03 * s], head: [0.03, 0, 0.09 * s], hand: [-0.34 + s * 0.11, 0.66, -0.15], gun: SIDE, face: 'wave' }; },
  clap: (t) => { const c = Math.abs(Math.sin(t * 7)); return { hip: [0, -0.02 + c * 0.015, 0], turn: [0, 0, 0], chest: [-0.04, 0, 0], head: [-0.03 + c * 0.05, 0, 0], hand: [-0.05 - c * 0.2, 0.26 + c * 0.04, -0.34], gun: [0.12 + c * 0.08, -0.1, -0.3, 0.5, 0.5, 0], face: 'wave' }; },
  /* Gnash: his hand is the fin on his head while he swims from side to side, then he snaps. */
  shark: (t) => { const s = Math.sin(t * TAU * 0.9); const bite = hop(t, 3.6); return { up: hop(t, 1.8) * 0.06, hip: [s * 0.17, -0.1, 0], turn: [0.1, s * 0.75, -s * 0.14], chest: [-0.16, -s * 0.35, s * 0.2], head: [-0.05 + bite * 0.14, s * 0.35, 0], hand: [-0.03 + s * 0.05, 1.0, 0.04], palm: [Math.PI, 1.5, 0], gun: [0.34, 0.04 + s * 0.08, -0.12, 0.9, -0.4, -0.7], feet: [[-0.22 + s * 0.05, Math.max(0, s) * 0.16, 0], [0.22 + s * 0.05, Math.max(0, -s) * 0.16, 0]], face: 'roar' }; },
  /* Bamboo: stands on one leg like a crane, then strikes and bows. */
  crane: (t) => { const p = t % 3.4; const a = soft(0.1, 0.6, p) * (1 - soft(1.5, 1.75, p)); const b = soft(1.55, 1.8, p) * (1 - soft(2.5, 2.8, p)); const c = soft(2.6, 2.85, p) * (1 - soft(3.2, 3.4, p)); return { up: a * 0.03, hip: [a * 0.07 - b * 0.04, -0.04 - b * 0.22, -b * 0.08], turn: [0, a * 0.3 - b * 0.5, a * 0.06], chest: [-c * 0.55 - b * 0.08, b * 0.35, -a * 0.06], head: [-c * 0.3 + 0.03, b * 0.25 - a * 0.2, 0], hand: [-0.34 + b * 0.2 + c * 0.28, 0.34 + a * 0.42 - b * 0.12, -0.16 - b * 0.42 - c * 0.12], palm: [a > 0.5 ? 0.6 : 2.6, 0, 0], gun: [0.32 - c * 0.2, 0.2 * a - 0.1 * c - b * 0.16, -0.12 + b * 0.16, 1.2 - b * 0.9, 0.2, -0.4 * a], feet: [[-0.13 - b * 0.22, a * 0.52, -0.16 * a - b * 0.24], [0.14 + b * 0.16, 0, 0.06 + b * 0.22]], face: 'chew' }; },
  /* Glitch: moves like a machine, one jerk at a time, while his screen changes its mind. */
  robot: (t) => { const n = Math.floor(t * 4); const k = Math.min(1, ((t * 4) % 1) * 4); const at = (m) => [Math.sin(m * 2.4), Math.cos(m * 1.7), Math.sin(m * 3.9 + 1)]; const [a, b] = [at(n - 1), at(n)]; const [x, y, z] = a.map((v, i) => v + (b[i] - v) * k); return { up: Math.max(0, z) * 0.03, hip: [x * 0.05, -0.03, 0], turn: [0, x * 0.4, 0], chest: [y * 0.08, z * 0.45, x * 0.1], head: [y * 0.12, x * 0.55, z * 0.2], hand: [-0.36 + z * 0.06, 0.36 + y * 0.3, -0.22 - z * 0.08], gun: [0.32, 0.1 - y * 0.2, -0.16, 0.9 - y * 0.6, 0.1, -0.1], face: 'glitch', mood: [1, 6, 4, 1, 6, 1, 4, 5][Math.floor(t * 1.7) % 8] }; },
  /* Cat: leans back, checks his paw and knows exactly how good he is. */
  smug: (t) => { const k = soft(0, 0.5, t); const s = Math.sin(t * 2.2); return { hip: [0.07 * k, -0.02, 0.03 * k], turn: [0, 0.5 * k, 0.07 * k], chest: [0.16 * k, -0.2 * k, 0.03 * s], head: [0.14 * k + Math.max(0, s) * 0.05, -0.5 * k + s * 0.08, 0.16 * k], hand: [-0.14, 0.55 + s * 0.02, -0.26], palm: [Math.PI, 1.2, 0], gun: SIDE, feet: [[-0.1, 0, -0.14], [0.2, 0, 0.06]], blend: k, face: 'sly' }; },
  /* Dino: stamps his feet and roars far too loudly for his size. */
  roar: (t) => { const s = Math.sin(t * TAU * 0.8); const r = soft(0.7, 1, t % 2.1) * (1 - soft(1.7, 2, t % 2.1)); const shiver = Math.sin(t * 46) * 0.03 * r; return { up: hop(t, 1.6) * 0.05 * (1 - r), hip: [s * 0.08 * (1 - r), -0.05 - r * 0.06, 0], turn: [0, s * 0.2, 0], chest: [0.2 * r + shiver, 0, s * 0.08], head: [0.42 * r + shiver, shiver * 2, 0], hand: [-0.42 + shiver, 0.5 + r * 0.14, -0.22], palm: [Math.PI, -1.4, 0], gun: [0.36, 0.22 + r * 0.1, -0.1, 1.1, 0, -0.5], feet: [[-0.25, Math.max(0, s) * 0.18 * (1 - r), 0], [0.25, Math.max(0, -s) * 0.18 * (1 - r), 0]], face: 'roar' }; },
  /* Astronaut: his own gravity is off. */
  float: (t) => { const k = soft(0.1, 1.1, t); const s = Math.sin(t * 1.7); return { up: k * (0.42 + s * 0.09), hip: [0, 0, 0], turn: [-0.18 * k + s * 0.08, Math.sin(t * 0.9) * 0.55 * k, s * 0.16 * k], chest: [0.1 * k, 0, 0], head: [0.1, 0, s * 0.06], hand: [-0.42 + Math.sin(t * 5) * 0.07, 0.62, -0.1], gun: [0.4, 0.12 + s * 0.05, 0.02, 0.8, 0.2, -0.5], feet: [[-0.2, 0.2 * k + s * 0.05 * k, 0.24 * k], [0.18, 0.08 * k - s * 0.05 * k, -0.1 * k]], face: 'wave', free: true }; },
  bow: (t) => { const p = t % 2.6; const k = soft(0.2, 0.7, p) * (1 - soft(1.5, 2, p)); return { hip: [0, -0.05 * k, 0.06 * k], turn: [-0.15 * k, 0.2, 0], chest: [-0.5 * k, 0, 0], head: [-0.2 * k + 0.05, 0.2 * (1 - k), 0.06], hand: [-0.36 * (1 - k) - 0.02 * k, 0.4 - k * 0.14, -0.2 - k * 0.06], gun: [0.42 * k + 0.28 * (1 - k), -0.05, 0.08 * k - 0.14, 0.7, -0.8 * k, -0.5], feet: [[-0.13, 0, -0.16 * k], [0.18, 0, 0.18 * k]], face: 'sly' }; },
  waddle: (t) => { const s = Math.sin(t * TAU * 1.1); return { up: Math.abs(s) * 0.04, hip: [s * 0.06, -0.03, 0], turn: [0, s * 0.2, s * 0.2], chest: [0.06, 0, -s * 0.06], head: [-0.1, s * 0.12, -s * 0.12], hand: [-0.42, 0.16 + s * 0.12, -0.02], palm: [0.6, -0.4, 0], gun: [0.4, -0.08 - s * 0.1, -0.06, 0.2, -0.5, -0.4], feet: [[-0.17, Math.max(0, s) * 0.13, 0], [0.17, Math.max(0, -s) * 0.13, 0]], face: 'shades' }; },
  stomp: (t) => { const p = (t * 1.2) % 1; const up = soft(0, 0.45, p) * (1 - soft(0.5, 0.62, p)); return { up: up * 0.2, hip: [0, -0.1 + up * 0.08, 0], turn: [0, 0, 0], chest: [0.18 * up - 0.12 * (1 - up), 0, 0], head: [0.24 * up, 0, 0], hand: [-0.46, 0.22 + up * 0.54, -0.16], gun: [0.42, up * 0.46 - 0.06, -0.12, 1.2 * up + 0.2, 0, -0.35], feet: [[-0.27, up * 0.12, 0], [0.27, up * 0.12, 0]], face: 'snow' }; },
  blaze: (t) => { const k = soft(0, 0.9, t); const s = Math.sin(t * 30) * 0.012 * k; return { up: k * 0.1 + Math.sin(t * 3) * 0.02 * k, hip: [s, 0.02, 0], turn: [0, 0, 0], chest: [0.26 * k + s, 0, s], head: [0.42 * k, s * 3, 0], hand: [-0.52, 0.3 + k * 0.34, -0.06], palm: [2.8, 0, 0], gun: [0.42, 0.1 + k * 0.3, -0.05, 1.25, 0, -0.5], feet: [[-0.24, 0, 0], [0.24, 0, 0]], face: 'erupt', free: true }; },
};
/* What each character does when it wins. One of these is picked for every match, the same for everyone who watches. */
const OWN = { astro: ['float', 'float', 'wave'], cat: ['smug', 'smug', 'dance'], dino: ['roar', 'roar', 'jump'], gnash: ['shark', 'shark', 'pump'], bamboo: ['crane', 'crane', 'jump'], glitch: ['robot', 'robot', 'dance'], foxy: ['bow', 'dance', 'pose'], penguin: ['waddle', 'waddle', 'pose'], yeti: ['stomp', 'stomp', 'jump'], inferno: ['blaze', 'blaze', 'pump'] };
export const moveFor = (outfit, seed) => { const list = OWN[outfit] ?? ['dance', 'pose', 'jump', 'pump']; return list[seed % list.length]; };
const BESIDE = [['clap', 'wave'], ['wave', 'clap']];

/* Finds an open spot under the sky with room for a camera and a good view behind it. */
export function stageOn(map) {
  let best = null;
  const flat = (x, z, y) => [[2.3, 0], [-2.3, 0], [0, 2.3], [0, -2.3], [1.7, 1.7], [-1.7, -1.7]].every(([a, b]) => Math.abs(floorAt(map, x + a, z + b) - y) < 0.35);
  for (let x = -map.half + 6; x <= map.half - 6; x += 3) for (let z = -map.half + 6; z <= map.half - 6; z += 3) {
    const y = floorAt(map, x, z);
    if (y < -0.7 || !flat(x, z, y) || wallAt(map, [x, y + 1, z], [0, 1, 0], 14) < 13) continue;
    if (map.lanes.some((l) => Math.abs(x - l.x) < l.w / 2 + 2.6 && Math.abs(z - l.z) < l.d / 2 + 2.6)) continue;
    if (map.boxes.some((b) => b.y < y + 3.4 && b.y + b.h > y + 0.12 && Math.abs(b.x - x) < b.w / 2 + 2.3 && Math.abs(b.z - z) < b.d / 2 + 2.3)) continue;
    for (let k = 0; k < 12; k += 1) {
      const a = (k / 12) * TAU;
      const way = [Math.sin(a), 0, Math.cos(a)];
      const room = Math.min(...[-0.3, 0, 0.3].map((o) => wallAt(map, [x, y + 1.7, z], [Math.sin(a + o), 0.02, Math.cos(a + o)], 9)));
      if (room < 7.4 || floorAt(map, x + way[0] * 5, z + way[2] * 5) > y + 0.4) continue;
      const behind = wallAt(map, [x, y + 2.2, z], [-way[0], 0.03, -way[2]], 40);
      const value = Math.min(26, behind) - Math.hypot(x, z) * 0.12 - Math.abs(behind - 16) * 0.2;
      if (!best || value > best.value) best = { x, y, z, a, value };
    }
  }
  return best ?? { x: 0, y: floorAt(map, 0, 0), z: 0, a: 0 };
}

const sparkle = (count, vertex, uniforms) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: vertex,
    fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * pow(max(0.0, 1.0 - d), 1.8), 1.0); }',
  }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  return points;
};

/* The show after a match: the best three on a podium, with confetti, spotlights and fireworks. Who is on it comes from the server. */
export class Party {
  constructor(world, msg, { calm = false } = {}) {
    Object.assign(this, { world, calm, t: 0 });
    const { map, scene } = world;
    this.stage = stageOn(map);
    const { x, y, z, a } = this.stage;
    this.group = new THREE.Group();
    this.group.position.set(x, y, z);
    this.group.rotation.y = a;
    scene.world.add(this.group);
    const rich = scene.quality.preset.detail > 0.5;
    const top = msg.list.slice(0, 3).filter((p, i) => i === 0 || p.tags > 0);
    /* The one who won stands on top, also when a rule other than the order of the list decided it. */
    top.sort((p, q) => (q.id === msg.by) - (p.id === msg.by));
    const [side, floor] = [new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), y];
    const blocks = new Shape();
    const lights = new Shape();
    const tints = [0xffc83d, 0xc4d0d8, 0xd08a4e];
    this.people = top.map((p, i) => {
      const off = [0, -1.32, 1.32][i];
      const high = [0.62, 0.36, 0.22][i];
      const back = i ? -0.75 : 0;
      blocks.box({ x: off, y: -0.3, z: back, w: 1.24, h: high + 0.3, d: 1.2, tint: 0x27323a, bevel: 0.05 }).box({ x: off, y: high - 0.05, z: back, w: 1.28, h: 0.06, d: 1.24, tint: tints[i], bevel: 0.02 });
      lights.box({ x: off, y: high - 0.14, z: back + 0.62, w: 1.1, h: 0.035, d: 0.02, tint: tints[i], power: 1.4 });
      for (let n = 0; n <= i; n += 1) lights.box({ x: off + (n - i / 2) * 0.15, y: high * 0.32, z: back + 0.62, w: 0.07, h: high * 0.32, d: 0.02, tint: tints[i], power: 1.2 });
      const model = makeFighter(p.finish ?? 'bone', p.outfit ?? 'astro');
      arm(model, WEAPONS[p.gun] ? p.gun : 'pulse');
      for (const part of ['ring', 'bubble', 'tag']) model[part].visible = false;
      model.uniforms.rise.value = i ? 0.2 : 0.35;
      scene.world.add(model.group);
      const move = i ? BESIDE[i - 1][(msg.seed ?? 0) % 2] : moveFor(p.outfit, msg.seed ?? 0);
      return { model, move, id: p.id, x: x + side.x * off + Math.sin(a) * back, z: z + side.z * off + Math.cos(a) * back, y: floor + high, late: i * 0.12 };
    });
    this.podium = new THREE.Mesh(blocks.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.5 }));
    this.podium.castShadow = this.podium.receiveShadow = true;
    this.shine = new THREE.Mesh(lights.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.group.add(this.podium, this.shine);

    /* Paper that rains down. The graphics chip moves every piece. */
    const paper = new THREE.InstancedBufferGeometry();
    paper.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1.6, 0, 1, -1.6, 0, 1, 1.6, 0, -1, 1.6, 0], 3));
    paper.setIndex([0, 1, 2, 0, 2, 3]);
    paper.instanceCount = calm ? 40 : rich ? 260 : 130;
    paper.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: paper.instanceCount * 4 }, Math.random), 4));
    this.clock = { value: 0 };
    this.confetti = new THREE.Mesh(paper, new THREE.ShaderMaterial({
      uniforms: { t: this.clock }, side: THREE.DoubleSide, transparent: true,
      vertexShader: `attribute vec4 seed; uniform float t; varying vec3 vC;
        void main() { float age = t - seed.w * 1.5; float shot = step(0.45, seed.x); float s = seed.y < 0.5 ? -1.0 : 1.0;
          vec3 p; if (shot > 0.5) { float k = 1.0 - exp(-age * 2.1); p = vec3(s * 2.6 - s * k * (1.0 + seed.z * 3.2), 0.2 + k * (2.6 + seed.x * 2.6), -0.3 + k * (seed.z - 0.4) * 2.6); p.y -= max(0.0, age - 0.5) * (0.65 + seed.w * 0.35); }
          else { p = vec3((seed.y - 0.5) * 7.0, 5.4 - age * (0.8 + seed.z * 0.5), (seed.z - 0.5) * 4.0); }
          p.x += sin(t * 2.0 + seed.w * 30.0) * 0.16; p.y = max(p.y, 0.02);
          float on = step(0.0, age) * step(0.03, p.y); float a = t * (3.0 + seed.x * 6.0) + seed.y * 40.0; float b = t * (2.0 + seed.z * 5.0);
          vec3 q = vec3(position.x * cos(a), position.y * cos(b), position.x * sin(a) + position.y * sin(b)) * (0.022 + seed.z * 0.016) * on;
          vec3 hue = seed.x < 0.3 ? vec3(0.85, 1.0, 0.24) : seed.x < 0.55 ? vec3(1.0, 0.44, 0.71) : seed.x < 0.78 ? vec3(0.3, 0.8, 1.0) : vec3(1.0, 0.72, 0.2); vC = hue * (0.55 + 0.45 * abs(sin(a + b)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p + q, 1.0); }`,
      fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
    }));
    this.confetti.frustumCulled = false;
    this.group.add(this.confetti);
    /* Fireworks behind the podium, one after another */
    this.fire = sparkle(calm ? 60 : rich ? 620 : 300, `attribute vec4 seed; uniform float t; uniform float tall; varying vec3 vC;
      void main() { float n = floor(seed.w * 6.0); float cycle = 3.4; float start = 0.35 + n * 0.55; float age = mod(t - start, cycle); float on = step(start, t);
        vec3 from = vec3((fract(n * 0.618 + 0.2) - 0.5) * 11.0, 5.2 + fract(n * 0.37) * 2.6, -5.0 - fract(n * 0.71) * 4.0);
        float u = seed.x * 6.2832; float v = seed.y * 2.0 - 1.0; vec3 d = vec3(sqrt(1.0 - v * v) * vec2(cos(u), sin(u)), v); float k = 1.0 - exp(-age * 2.6);
        vec3 p = from + d * k * (1.7 + seed.z * 0.7) - vec3(0.0, age * age * 0.5, 0.0); float fade = max(0.0, 1.0 - age / 1.7);
        vec3 hue = n < 1.0 ? vec3(0.4, 0.9, 1.0) : n < 2.0 ? vec3(1.0, 0.45, 0.8) : n < 3.0 ? vec3(0.8, 1.0, 0.3) : n < 4.0 ? vec3(1.0, 0.65, 0.2) : n < 5.0 ? vec3(0.6, 0.5, 1.0) : vec3(0.35, 1.0, 0.6);
        vC = hue * fade * fade * 2.4 * (0.6 + 0.4 * sin(age * 40.0 + seed.x * 60.0)); vec4 e = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = on * fade * clamp(tall * 0.11 / max(0.5, -e.z), 1.0, 26.0); }`, { t: this.clock, tall: { value: 800 } });
    this.group.add(this.fire);
    /* Spotlights that find the winner */
    const cone = new THREE.CylinderGeometry(0.1, 1.15, 7, 24, 1, true).translate(0, -3.5, 0);
    const beam = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { tint: { value: new THREE.Color() } },
      vertexShader: 'varying float vY; varying float vSide; void main() { vY = uv.y; vec4 e = modelViewMatrix * vec4(position, 1.0); vSide = abs(dot(normalize(normalMatrix * normal), normalize(-e.xyz))); gl_Position = projectionMatrix * e; }',
      fragmentShader: 'uniform vec3 tint; varying float vY; varying float vSide; void main() { gl_FragColor = vec4(tint * vSide * vSide * (0.04 + vY * vY * 0.18), 1.0); }' });
    this.beams = [[-3.2, 0xd8ff3e], [0, 0xffffff], [3.2, 0x5ac8ff]].map(([bx, tint]) => { const m = new THREE.Mesh(cone, beam()); m.material.uniforms.tint.value.set(tint); m.position.set(bx, 6.6, -1.6); m.renderOrder = 5; this.group.add(m); return m; });
    this.key = new THREE.PointLight(0xfff0d8, 0, 12, 1.4);
    this.key.position.set(1.6, 3.4, 3.2);
    this.group.add(this.key);
    this.booms = [0.35, 0.9, 1.45, 2, 2.55, 3.1];
  }

  /* Stands everyone in their place and moves the camera. short: how much of the show is over, 0 to 1. */
  update(time, dt, camera, wide, over) {
    this.t += dt;
    const { t, stage, world } = this;
    this.clock.value = t;
    this.fire.material.uniforms.tall.value = world.scene.tall;
    this.confetti.visible = t < 9;
    this.fire.visible = t < 6;
    while (this.booms.length && t > this.booms[0]) { this.booms.shift(); world.events.heard('firework', 0.5, [stage.x, stage.y + 6, stage.z]); }
    for (const p of this.people) {
      const at = Math.max(0, t - p.late);
      const move = MOVES[p.move](at);
      p.model.party = move;
      const ground = { boxes: [], land: () => p.y };
      poseFighter(p.model, ground, { x: p.x, y: p.y + (move.up ?? 0) * soft(0, 0.3, at), z: p.z, yaw: stage.a + Math.PI, pitch: 0 }, time, Math.max(dt, 1 / 240), 1, null);
    }
    this.beams.forEach((m, i) => { m.lookAt(this.group.localToWorld(new THREE.Vector3(Math.sin(t * 1.3 + i * 2.1) * 1.6 * (1 - soft(0.6, 1.4, t)), 0.9, 0))); m.rotateX(-Math.PI / 2); m.visible = t > 0.15 + i * 0.12; });
    this.key.intensity = 34 * soft(0.1, 0.8, t);
    /* From high and wide to right in front of the winner, then a slow curve around the podium. */
    const e = this.calm ? 1 : soft(0, 1.15, t);
    const later = soft(0, 1, over);
    const swing = Math.sin(t * 0.42) * 0.3;
    const a = stage.a + (1 - e) * 1.05 + (this.calm ? 0.12 : swing * e);
    const near = wide ? 3.7 : Math.max(3.8, Math.min(6.8, 1.75 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)));
    const gap = near + (1 - e) * 4.2 + later * (wide ? 0.8 : 0.6) - (this.calm ? 0 : Math.sin(Math.min(t, 4) * 0.8) * 0.45 * e);
    const eye = [stage.x + Math.sin(a) * gap, stage.y + 1.5 + (1 - e) * 2.6, stage.z + Math.cos(a) * gap];
    const { map } = world;
    const from = [stage.x, stage.y + 1.7, stage.z];
    const way = eye.map((v, i) => v - from[i]);
    const far = Math.hypot(...way);
    const free = wallAt(map, from, way.map((v) => v / far), far + 0.4) - 0.35;
    const k = Math.min(1, free / far);
    camera.position.set(from[0] + way[0] * k, from[1] + way[1] * k, from[2] + way[2] * k);
    /* On a wide screen the name stands on the left, so the podium moves a little to the right. */
    const slide = wide ? -0.95 * (1 - later) : 0;
    camera.lookAt(stage.x + Math.cos(a) * slide, stage.y + (wide ? 1.42 : 1.42 - later * 1.5), stage.z - Math.sin(a) * slide);
  }

  dispose() {
    this.people.forEach(({ model }) => dropFighter(model));
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.group.removeFromParent();
  }
}
