import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS, FINISHES } from './rules.js';
import { Quality, settings } from './quality.js';
import { surface, Shape } from './surfaces.js';
import { coat, setSkin, tickSkins, paintSwatches } from './skins.js';
import { toyBuilders, TOY_STRIPES } from './toys.js';
import { Flyers, sendFlying } from './flyers.js';
import { Post, HAND_DEPTH } from './post.js';
import { Mirror } from './mirror.js';
import { ViewModel } from './viewmodel.js';

const CORAL = 0xff5a47;
const SKY = 0x7fd4ff;
const FOV = 62;

const shell = coat({ shell: 0xf4eee2 });
const trim = coat({ shell: 0x4d3c63, rough: 0.36, metal: 0.8, wear: 1 });
const rubber = coat({ shell: 0x18141d, kind: 'grip', rough: 0.85, metal: 0, wear: 0, bump: 0.0016 });
const steel = coat({ shell: 0xb4bac6, kind: 'brushed', rough: 0.24, metal: 1, wear: 0, bump: 0.0005 });
const black = coat({ shell: 0x2c2934, kind: 'grip', rough: 0.58, metal: 0.1, wear: 0.55, bump: 0.0007 });
const brass = coat({ shell: 0xe2ab46, kind: 'brushed', rough: 0.26, metal: 1, wear: 0, bump: 0.0005 });
const wood = coat({ shell: 0x7a3f1c, b: 0x3a1a0b, kind: 'wood', rough: 0.34, metal: 0, wear: 0, bump: 0.0009 });
const hole = new THREE.MeshBasicMaterial({ color: 0x0a080d });
const glass = new THREE.MeshStandardMaterial({ color: 0x4a2a6a, roughness: 0.04, metalness: 0.9 });
const candies = new Map();
const candy = (color) => {
  if (!candies.has(color)) candies.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.24, metalness: 0 }));
  return candies.get(color);
};
let coarse = false;
const detail = (n) => (coarse ? Math.max(5, Math.round(n * 0.34)) : n);

const light = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
});

const glowMap = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const fill = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, '#fff');
  fill.addColorStop(0.25, '#fff9');
  fill.addColorStop(1, '#fff0');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
})();

export function halo(color, size, opacity = 0.8) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowMap, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  sprite.scale.setScalar(size);
  return sprite;
}

function plate(points, depth, material, bevel = 0.012) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: coarse ? 1 : 3,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.rotateY(Math.PI / 2);
  return new THREE.Mesh(geometry, material);
}

function tube(radius, length, forward, y, material, { x = 0, end = radius, sides = 28 } = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, end, length, detail(sides)), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, -forward);
  return mesh;
}

function hoop(radius, thickness, forward, y, material) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, detail(10), detail(32)), material);
  mesh.position.set(0, y, -forward);
  return mesh;
}

function orb(radius, forward, y, material, x = 0) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, detail(24), detail(18)), material);
  mesh.position.set(x, y, -forward);
  return mesh;
}

const both = (offset, make) => [make(-offset), make(offset)];

const common = () => [...rifleGrip(rubber), ...guard(0.045, 0.015)];

const box = (x0, x1, y0, y1, depth, material, bevel = 0.004) => plate([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], depth, material, bevel);

function rail(from, to, y, depth = 0.034) {
  const group = new THREE.Group();
  group.add(box(from, to, y - 0.012, y, depth, black, 0.002));
  const count = Math.floor((to - from) / 0.024);
  const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(depth + 0.008, 0.01, 0.013), black, count);
  const at = new THREE.Matrix4();
  for (let i = 0; i < count; i += 1) teeth.setMatrixAt(i, at.makeTranslation(0, y + 0.006, -(from + 0.012 + i * 0.024)));
  group.add(teeth);
  return group;
}

const grouped = (...parts) => {
  const group = new THREE.Group();
  group.add(...parts);
  return group;
};
const ribs = (from, count, gap, y0, y1, depth, material, slant = 0.01) => Array.from({ length: count }, (_, i) => {
  const x = from + i * gap;
  return plate([[x, y0], [x + gap * 0.45, y0], [x + gap * 0.45 + slant, y1], [x + slant, y1]], depth, material, 0.001);
});
const guard = (x, y) => [
  plate([[x, y], [x + 0.13, y], [x + 0.125, y - 0.07], [x + 0.1, y - 0.085], [x + 0.01, y - 0.085], [x + 0.012, y - 0.075], [x + 0.095, y - 0.075], [x + 0.115, y - 0.06], [x + 0.118, y - 0.01], [x, y - 0.01]], 0.014, black, 0.002),
  plate([[x + 0.045, y], [x + 0.06, y], [x + 0.045, y - 0.03], [x + 0.052, y - 0.058], [x + 0.036, y - 0.05], [x + 0.032, y - 0.025]], 0.01, trim, 0.002),
];
const rifleGrip = (material = black) => [
  plate([[-0.03, 0.02], [0.065, 0.02], [0.05, -0.05], [0.01, -0.2], [-0.075, -0.19], [-0.05, -0.08]], 0.036, material, 0.009),
  ...ribs(-0.052, 5, 0.018, -0.17, -0.06, 0.056, trim, 0.03),
];
const redDot = (x, y) => [
  box(x - 0.045, x + 0.05, y, y + 0.018, 0.036, black),
  tube(0.036, 0.1, x, y + 0.052, black), tube(0.029, 0.102, x, y + 0.052, glass), hoop(0.036, 0.004, x + 0.05, y + 0.052, trim),
  tube(0.011, 0.02, x + 0.015, y + 0.09, trim), orb(0.004, x - 0.052, y + 0.052, light(0xff3020)),
];
const flashHider = (x, y, r = 0.02) => [
  tube(r, 0.075, x, y, trim), tube(r * 0.55, 0.077, x + 0.001, y, hole),
  ...[-0.02, 0.005].map((d) => box(x + d, x + d + 0.012, y - 0.005, y + 0.005, r * 2.05, hole, 0.001)),
];

const STRIPES = {
  ...TOY_STRIPES,
  sidearm: [0.02, 0.28, 0.108, 0.069], magnum: [0.28, 0.56, 0.12, 0.06], smg: [-0.14, 0.32, 0.118, 0.076], carbine: [-0.08, 0.27, 0.09, 0.07],
  bullpup: [-0.24, 0.28, 0.106, 0.086], heavy: [-0.13, 0.08, 0.1, 0.094], pump: [-0.1, 0.02, 0.1, 0.074], marksman: [0.2, 0.54, 0.075, 0.076],
};
const tagParts = (id, e, muzzle, y) => {
  const [from, to, at, depth] = STRIPES[id];
  return [...(to > from ? [box(from, to, at, at + 0.014, depth, e, 0.001)] : []), tube(0.034, 0.055, muzzle - 0.035, y, light(0xff7a1a)), tube(0.024, 0.058, muzzle - 0.033, y, e)];
};

const BLASTERS = {
  sidearm: () => ({
    muzzle: 0.45, y: 0.135, own: true,
    slide: grouped(
      plate([[-0.115, 0.095], [0.4, 0.095], [0.4, 0.155], [0.385, 0.172], [-0.1, 0.172], [-0.115, 0.16]], 0.042, shell, 0.008),
      ...ribs(-0.1, 7, 0.013, 0.1, 0.162, 0.0605, black, 0.006), ...ribs(0.31, 4, 0.013, 0.1, 0.162, 0.0605, black, 0.006),
      box(0.07, 0.17, 0.142, 0.176, 0.032, hole, 0.001).translateX(0.014), box(0.08, 0.16, 0.146, 0.177, 0.022, steel, 0.001).translateX(0.012),
      box(0.36, 0.385, 0.178, 0.194, 0.008, black, 0.001), ...both(0.013, (x) => box(-0.09, -0.07, 0.178, 0.195, 0.007, black, 0.001).translateX(x)),
      orb(0.0035, 0.358, 0.189, light(0x9dff8a)), ...both(0.013, (x) => orb(0.003, -0.095, 0.189, light(0x9dff8a), x)),
    ),
    parts: [
      plate([[-0.1, 0.045], [0.06, 0.04], [0.14, 0.048], [0.39, 0.055], [0.39, 0.09], [-0.12, 0.09], [-0.135, 0.075]], 0.04, black, 0.007),
      rail(0.2, 0.37, 0.05, 0.026).rotateZ(Math.PI).translateY(-0.1),
      plate([[-0.1, 0.05], [0.055, 0.05], [0.045, -0.02], [0.005, -0.215], [-0.125, -0.205], [-0.105, -0.08], [-0.125, 0]], 0.038, black, 0.01),
      ...ribs(-0.115, 6, 0.02, -0.18, -0.03, 0.0605, rubber, 0.028),
      ...guard(0.045, 0.045), tube(0.016, 0.03, 0.42, 0.135, steel), tube(0.0105, 0.032, 0.421, 0.135, hole),
      box(0.02, 0.09, 0.075, 0.086, 0.055, trim, 0.002),
    ],
    mag: grouped(plate([[-0.112, -0.19], [-0.002, -0.2], [-0.006, -0.226], [-0.135, -0.216]], 0.044, trim, 0.006)),
  }),
  magnum: () => ({
    muzzle: 0.62, y: 0.15, own: true, brass: false,
    parts: [
      plate([[-0.1, 0.05], [0.24, 0.045], [0.25, 0.18], [-0.05, 0.185], [-0.11, 0.13]], 0.026, shell, 0.008),
      plate([[0.22, 0.075], [0.58, 0.085], [0.6, 0.1], [0.6, 0.18], [0.22, 0.185]], 0.026, shell, 0.009),
      tube(0.029, 0.4, 0.42, 0.15, steel), tube(0.017, 0.402, 0.421, 0.15, hole), tube(0.02, 0.35, 0.4, 0.1, steel),
      ...ribs(0.27, 9, 0.034, 0.186, 0.196, 0.012, steel, 0), box(0.24, 0.6, 0.196, 0.203, 0.013, steel, 0.002),
      plate([[0.55, 0.203], [0.6, 0.203], [0.59, 0.235], [0.575, 0.235]], 0.006, light(0xff6a2a), 0.001),
      ...both(0.01, (x) => box(-0.05, -0.03, 0.188, 0.205, 0.006, black, 0.001).translateX(x)),
      plate([[-0.115, 0.13], [-0.09, 0.15], [-0.1, 0.19], [-0.15, 0.215], [-0.145, 0.195], [-0.12, 0.18]], 0.012, trim, 0.002),
      plate([[-0.1, 0.1], [-0.01, 0.06], [0.03, 0.04], [0.02, -0.04], [-0.03, -0.12], [-0.05, -0.2], [-0.16, -0.18], [-0.13, -0.06], [-0.13, 0.05]], 0.034, shell, 0.013),
      ...both(0.032, (x) => orb(0.009, 0.07, -0.05, brass, x)), ...guard(0.03, 0.045),
    ],
    spinner: (() => {
      const drum = new THREE.Group();
      drum.add(tube(0.058, 0.135, 0, 0, steel, { sides: 36 }));
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        drum.add(tube(0.014, 0.1, 0.03, Math.sin(a + 0.52) * 0.061, black, { x: Math.cos(a + 0.52) * 0.061, sides: 14 }));
        drum.add(tube(0.012, 0.137, 0, Math.sin(a) * 0.036, brass, { x: Math.cos(a) * 0.036, sides: 14 }));
      }
      drum.position.set(0, 0.118, -0.12);
      return drum;
    })(),
  }),
  smg: () => ({
    muzzle: 0.66, y: 0.12, own: true,
    parts: [
      plate([[-0.18, 0.05], [0.36, 0.05], [0.38, 0.075], [0.38, 0.165], [-0.17, 0.165], [-0.19, 0.14]], 0.05, shell, 0.008),
      box(-0.17, 0.37, 0.085, 0.094, 0.069, trim, 0.001), rail(-0.15, 0.36, 0.182), ...redDot(0.02, 0.192),
      ...rifleGrip(), ...guard(0.05, 0.045), plate([[0.185, 0.06], [0.265, 0.06], [0.26, -0.03], [0.185, -0.03]], 0.042, black, 0.006),
      tube(0.034, 0.22, 0.47, 0.12, trim), ...[0.4, 0.44, 0.48, 0.52].map((f) => box(f, f + 0.02, 0.114, 0.126, 0.0695, hole, 0.001)),
      tube(0.018, 0.08, 0.6, 0.12, steel), tube(0.011, 0.082, 0.602, 0.12, hole),
      box(0.05, 0.14, 0.12, 0.15, 0.014, steel, 0.001).translateX(0.029), box(0.16, 0.18, 0.135, 0.15, 0.09, trim, 0.003),
      plate([[-0.19, 0.13], [-0.42, 0.13], [-0.43, 0.115], [-0.19, 0.115]], 0.012, trim, 0.003), plate([[-0.19, 0.075], [-0.4, 0.045], [-0.41, 0.03], [-0.19, 0.06]], 0.012, trim, 0.003),
      plate([[-0.41, 0.15], [-0.44, 0.15], [-0.45, -0.02], [-0.42, -0.02]], 0.036, rubber, 0.006),
    ],
    mag: grouped(plate([[0.195, 0], [0.252, 0], [0.262, -0.15], [0.285, -0.27], [0.23, -0.28], [0.2, -0.16]], 0.028, trim, 0.004), ...[-0.08, -0.14, -0.2].map((y) => box(0.205, 0.255, y, y + 0.008, 0.038, black, 0.001))),
  }),
  carbine: () => ({
    muzzle: 0.95, y: 0.115, own: true,
    parts: [
      plate([[-0.13, 0.075], [0.3, 0.075], [0.3, 0.16], [-0.1, 0.165], [-0.13, 0.145]], 0.044, trim, 0.007),
      plate([[-0.13, 0.075], [-0.11, 0.03], [0.05, 0.02], [0.17, 0.025], [0.17, -0.02], [0.275, -0.02], [0.285, 0.075]], 0.04, black, 0.007),
      plate([[0.3, 0.075], [0.7, 0.08], [0.7, 0.155], [0.3, 0.16]], 0.044, shell, 0.009),
      ...[0.34, 0.42, 0.5, 0.58].map((x) => box(x, x + 0.05, 0.105, 0.128, 0.0635, hole, 0.002)), rail(-0.1, 0.69, 0.178), ...redDot(0.06, 0.188),
      tube(0.015, 0.24, 0.8, 0.115, trim), ...flashHider(0.91, 0.115), box(0.64, 0.665, 0.18, 0.235, 0.008, black, 0.002),
      box(0.04, 0.15, 0.105, 0.14, 0.012, hole, 0.001).translateX(0.024), box(0.055, 0.135, 0.11, 0.135, 0.012, steel, 0.001).translateX(0.025), box(-0.13, -0.1, 0.15, 0.168, 0.075, black, 0.003),
      ...rifleGrip(), ...guard(0.045, 0.025), tube(0.021, 0.2, -0.22, 0.115, trim),
      plate([[-0.2, 0.15], [-0.44, 0.155], [-0.46, 0.13], [-0.46, -0.03], [-0.42, -0.04], [-0.36, 0.04], [-0.2, 0.08]], 0.036, shell, 0.009), plate([[-0.465, 0.155], [-0.485, 0.15], [-0.485, -0.04], [-0.465, -0.045]], 0.04, rubber, 0.005),
      plate([[0.45, 0.075], [0.52, 0.075], [0.5, -0.07], [0.45, -0.07]], 0.028, shell, 0.007),
    ],
    mag: grouped(plate([[0.185, 0.01], [0.262, 0.01], [0.275, -0.1], [0.315, -0.23], [0.235, -0.25], [0.2, -0.13]], 0.028, black, 0.005), ...ribs(0.215, 3, 0.02, -0.2, -0.04, 0.039, trim, -0.03)),
  }),
  bullpup: () => ({
    muzzle: 0.75, y: 0.12, own: true,
    parts: [
      plate([[-0.44, 0.16], [-0.46, 0.13], [-0.45, -0.05], [-0.36, -0.06], [-0.3, 0.02], [-0.06, 0.03], [0.1, 0.02], [0.36, 0.05], [0.4, 0.09], [0.38, 0.15], [0.1, 0.175], [-0.2, 0.175]], 0.052, shell, 0.011),
      plate([[-0.3, 0.09], [0.32, 0.09], [0.34, 0.12], [-0.28, 0.13]], 0.077, black, 0.002), plate([[-0.46, 0.15], [-0.485, 0.145], [-0.48, -0.06], [-0.455, -0.06]], 0.05, rubber, 0.006),
      plate([[-0.02, 0.17], [0.02, 0.24], [0.26, 0.24], [0.3, 0.17], [0.27, 0.17], [0.245, 0.222], [0.035, 0.222], [0.01, 0.17]], 0.026, black, 0.005), rail(0.03, 0.25, 0.252), ...redDot(0.14, 0.262),
      ...rifleGrip(), plate([[0.05, 0.02], [0.2, 0.03], [0.17, -0.14], [0.02, -0.19], [0.01, -0.175], [0.155, -0.125], [0.18, 0.015], [0.06, 0.008]], 0.018, shell, 0.004),
      plate([[0.075, 0.015], [0.09, 0.015], [0.075, -0.04], [0.063, -0.035]], 0.01, trim, 0.002),
      tube(0.026, 0.12, 0.44, 0.12, black), tube(0.015, 0.24, 0.58, 0.12, trim), ...flashHider(0.71, 0.12), box(-0.24, -0.13, 0.135, 0.162, 0.014, hole, 0.001).translateX(0.034),
    ],
    mag: grouped(plate([[-0.25, 0], [-0.165, 0], [-0.15, -0.11], [-0.125, -0.21], [-0.205, -0.225], [-0.235, -0.12]], 0.03, black, 0.005)),
  }),
  heavy: () => ({
    muzzle: 1.02, y: 0.12, own: true,
    parts: [
      plate([[-0.18, 0.03], [0.32, 0.02], [0.34, 0.06], [0.34, 0.15], [0.3, 0.185], [-0.12, 0.19], [-0.18, 0.16]], 0.066, shell, 0.009), plate([[-0.1, 0.19], [0.28, 0.187], [0.26, 0.215], [-0.08, 0.22]], 0.056, black, 0.006),
      rail(-0.06, 0.24, 0.232), plate([[0.34, 0.05], [0.6, 0.06], [0.6, 0.14], [0.34, 0.15]], 0.056, black, 0.009), ...[0.38, 0.45, 0.52].map((x) => box(x, x + 0.04, 0.085, 0.115, 0.0755, hole, 0.002)),
      tube(0.023, 0.4, 0.79, 0.12, trim), ...[0.64, 0.69, 0.74, 0.79, 0.84].map((f) => hoop(0.024, 0.005, f, 0.12, trim)), ...flashHider(0.98, 0.12, 0.027), tube(0.012, 0.3, 0.74, 0.17, black),
      plate([[0.36, 0.15], [0.39, 0.15], [0.42, 0.25], [0.56, 0.25], [0.56, 0.272], [0.4, 0.272]], 0.022, black, 0.005), box(0.86, 0.88, 0.14, 0.215, 0.009, black, 0.002),
      ...both(0.03, (x) => plate([[0.6, 0.07], [0.62, 0.07], [0.9, 0.035], [0.9, 0.02], [0.6, 0.05]], 0.01, trim, 0.003).translateX(x)),
      ...rifleGrip(), ...guard(0.045, 0.02), plate([[-0.18, 0.15], [-0.42, 0.155], [-0.46, 0.13], [-0.46, -0.05], [-0.4, -0.06], [-0.32, 0.03], [-0.18, 0.05]], 0.044, black, 0.01), plate([[-0.465, 0.15], [-0.485, 0.145], [-0.485, -0.06], [-0.465, -0.06]], 0.048, rubber, 0.005),
    ],
    mag: grouped(plate([[0.1, 0], [0.31, 0], [0.32, -0.2], [0.09, -0.2]], 0.12, shell, 0.01).translateX(-0.02), box(0.12, 0.29, -0.13, -0.05, 0.146, black, 0.002).translateX(-0.02),
      ...Array.from({ length: 5 }, (_, i) => { const round = tube(0.009, 0.11, 0.2, 0.02 + i * 0.026, brass, { x: -0.052 - Math.sin(i * 0.8) * 0.018, sides: 12 }); return round; })),
  }),
  pump: () => ({
    muzzle: 1.0, y: 0.145, own: true,
    parts: [
      plate([[-0.14, 0.05], [0.24, 0.04], [0.25, 0.165], [0.2, 0.18], [-0.1, 0.18], [-0.15, 0.14]], 0.044, trim, 0.01),
      tube(0.024, 0.76, 0.62, 0.145, trim), tube(0.017, 0.762, 0.621, 0.145, hole), tube(0.021, 0.62, 0.55, 0.09, trim), tube(0.024, 0.04, 0.86, 0.09, black), box(0.8, 0.83, 0.075, 0.165, 0.014, black, 0.003), orb(0.007, 0.985, 0.174, brass),
      box(0.04, 0.15, 0.11, 0.15, 0.012, hole, 0.001).translateX(0.027), box(0.05, 0.14, 0.115, 0.145, 0.012, steel, 0.001).translateX(0.028), ...guard(0.045, 0.045),
      ...Array.from({ length: 4 }, (_, i) => grouped(tube(0.012, 0.055, -0.02 + i * 0.03, 0.125, light(0xb3261e), { x: -0.041 }).rotateX(Math.PI / 2), tube(0.0125, 0.018, -0.02 + i * 0.03, 0.09, brass, { x: -0.041 }).rotateX(Math.PI / 2))),
      plate([[-0.13, 0.14], [-0.13, 0.06], [-0.05, 0.05], [0.02, 0.045], [-0.02, 0.01], [-0.1, -0.035], [-0.2, -0.03], [-0.45, -0.1], [-0.47, 0.08], [-0.24, 0.1]], 0.034, shell, 0.013), plate([[-0.475, 0.085], [-0.5, 0.08], [-0.48, -0.105], [-0.455, -0.105]], 0.044, rubber, 0.006),
    ],
    slide: grouped(plate([[0.4, 0.055], [0.62, 0.055], [0.635, 0.075], [0.63, 0.12], [0.39, 0.12], [0.385, 0.075]], 0.05, shell, 0.013), ...ribs(0.41, 9, 0.023, 0.058, 0.108, 0.0775, black, 0)),
    travel: 0.13,
  }),
  marksman: () => ({
    muzzle: 1.12, y: 0.13, own: true,
    parts: [
      plate([[-0.46, 0.13], [-0.47, -0.05], [-0.38, -0.05], [-0.22, 0.02], [-0.1, 0.03], [0.16, 0.02], [0.56, 0.055], [0.58, 0.09], [0.56, 0.105], [-0.12, 0.105], [-0.2, 0.15], [-0.4, 0.165]], 0.042, shell, 0.012),
      plate([[-0.475, 0.13], [-0.5, 0.125], [-0.495, -0.055], [-0.47, -0.055]], 0.046, rubber, 0.006), tube(0.027, 0.34, 0.09, 0.13, trim), tube(0.018, 0.78, 0.65, 0.13, trim), box(1.02, 1.1, 0.112, 0.148, 0.034, trim, 0.006), ...[1.035, 1.065].map((x) => box(x, x + 0.014, 0.12, 0.14, 0.049, hole, 0.001)), tube(0.01, 0.02, 1.106, 0.13, hole),
      rail(-0.06, 0.22, 0.168, 0.026), ...[-0.01, 0.15].map((x) => hoop(0.03, 0.007, x, 0.215, trim)), ...[-0.01, 0.15].map((x) => box(x - 0.012, x + 0.012, 0.172, 0.19, 0.03, trim, 0.002)),
      tube(0.026, 0.36, 0.09, 0.215, black), tube(0.026, 0.07, 0.29, 0.215, black, { end: 0.042 }).rotateX(Math.PI), tube(0.042, 0.09, 0.365, 0.215, black), tube(0.036, 0.092, 0.367, 0.215, glass), tube(0.036, 0.08, -0.11, 0.215, black), tube(0.029, 0.082, -0.112, 0.215, glass), tube(0.014, 0.03, 0.07, 0.25, trim).rotateX(Math.PI / 2),
      ...both(0.02, (x) => plate([[0.52, 0.055], [0.54, 0.055], [0.78, 0.045], [0.78, 0.035], [0.52, 0.04]], 0.008, trim, 0.002).translateX(x)),
      ...rifleGrip(shell), ...guard(0.045, 0.025),
    ],
    slide: grouped(tube(0.012, 0.1, -0.06, 0.13, steel), orb(0.018, -0.05, 0.085, steel, 0.07), box(-0.058, -0.042, 0.09, 0.125, 0.006, steel, 0.003).translateX(0.05)),
    mag: grouped(plate([[0.18, 0.03], [0.29, 0.035], [0.29, -0.06], [0.18, -0.065]], 0.032, black, 0.005)),
    travel: 0.1,
  }),
  arc: (e) => ({
    muzzle: 0.62, y: 0.1,
    parts: [
      plate([[-0.2, 0.02], [-0.22, 0.13], [-0.1, 0.19], [0.18, 0.19], [0.26, 0.1], [0.2, 0], [-0.1, 0]], 0.09, shell), plate([[-0.14, 0.06], [0.14, 0.06], [0.12, 0.14], [-0.1, 0.14]], 0.122, trim, 0.004), ...[-0.08, 0, 0.08].map((x) => orb(0.024, x, 0.1, e, 0.062)),
      tube(0.03, 0.36, 0.42, 0.1, trim), ...Array.from({ length: 9 }, (_, i) => hoop(0.052 - i * 0.002, 0.007, 0.27 + i * 0.03, 0.1, i % 2 ? brass : e)), orb(0.045, 0.59, 0.1, steel), orb(0.022, 0.64, 0.1, e),
      ...both(0.075, (x) => tube(0.012, 0.3, 0.38, 0.15, steel, { x })), ...both(0.075, (x) => orb(0.02, 0.54, 0.15, e, x)),
    ],
  }),
  rail: (e) => ({
    muzzle: 1.05, y: 0.1,
    parts: [
      plate([[-0.38, 0], [-0.36, 0.14], [-0.1, 0.18], [0.26, 0.17], [0.32, 0.1], [0.28, 0], [0, 0], [-0.2, 0.01], [-0.28, -0.08], [-0.38, -0.08]], 0.085, shell), plate([[-0.08, 0.05], [0.22, 0.05], [0.24, 0.1], [0.2, 0.14], [-0.06, 0.14]], 0.116, trim, 0.004), plate([[-0.03, 0.08], [0.19, 0.08], [0.2, 0.1], [0.18, 0.115], [-0.03, 0.115]], 0.128, e, 0.001),
      plate([[0.24, 0.135], [1.0, 0.13], [1.04, 0.145], [0.98, 0.165], [0.26, 0.18]], 0.04, shell, 0.008), plate([[0.24, 0.02], [0.96, 0.045], [1.04, 0.055], [1.0, 0.07], [0.26, 0.065]], 0.04, shell, 0.008), tube(0.009, 0.76, 0.66, 0.1, e),
      ...[0.36, 0.5, 0.64, 0.78, 0.92].map((x) => box(x, x + 0.045, 0.04, 0.165, 0.062, trim, 0.004)), ...[0.36, 0.5, 0.64, 0.78, 0.92].map((x) => box(x + 0.012, x + 0.033, 0.085, 0.115, 0.075, e, 0.001)), tube(0.04, 0.16, -0.02, 0.215, trim), tube(0.032, 0.164, -0.02, 0.215, e),
    ],
  }),
  pulse: (e) => ({
    muzzle: 0.58, y: 0.09,
    parts: [
      plate([[-0.12, 0], [0.42, 0], [0.5, 0.07], [0.46, 0.16], [0.02, 0.18], [-0.14, 0.12]], 0.085, shell),
      plate([[-0.06, 0.066], [0.36, 0.066], [0.385, 0.094], [-0.075, 0.094]], 0.121, e, 0.002),
      plate([[0.02, 0.02], [0.37, 0.02], [0.395, 0.045], [0, 0.045]], 0.114, trim, 0.003),
      ...[0.06, 0.12, 0.18].map((x) => plate([[x, 0.115], [x + 0.03, 0.115], [x + 0.045, 0.15], [x + 0.015, 0.15]], 0.114, trim, 0.003)),
      tube(0.046, 0.13, 0.5, 0.09, trim), hoop(0.046, 0.008, 0.56, 0.09, steel), tube(0.028, 0.14, 0.505, 0.09, e),
      plate([[-0.02, 0.19], [0.05, 0.19], [0.03, 0.23], [0, 0.23]], 0.03, trim, 0.004),
      plate([[0.39, 0.17], [0.42, 0.17], [0.41, 0.2]], 0.012, e, 0.002),
    ],
  }),
  ripper: (e) => ({
    muzzle: 0.8, y: 0.09,
    parts: [
      plate([[-0.34, 0.02], [-0.3, 0.14], [0.02, 0.17], [0.44, 0.15], [0.48, 0.06], [0.3, 0], [-0.12, 0], [-0.2, -0.08], [-0.34, -0.08]], 0.08, trim),
      plate([[0.03, 0.04], [0.42, 0.055], [0.41, 0.14], [0.01, 0.15]], 0.105, shell, 0.006),
      ...[0.1, 0.17, 0.24, 0.31].map((x) => plate([[x, 0.07], [x + 0.03, 0.07], [x + 0.05, 0.125], [x + 0.02, 0.125]], 0.12, e, 0.002)),
      tube(0.075, 0.11, 0.29, -0.05, shell), tube(0.05, 0.125, 0.29, -0.05, trim), hoop(0.062, 0.006, 0.355, -0.05, e),
      ...Array.from({ length: 6 }, (_, i) => tube(0.013, 0.3, 0.62, 0.09 + Math.sin(i * 1.047) * 0.036, steel, { x: Math.cos(i * 1.047) * 0.036, sides: 12 })),
      tube(0.056, 0.035, 0.53, 0.09, trim), tube(0.056, 0.035, 0.7, 0.09, trim), tube(0.016, 0.31, 0.625, 0.09, e),
      plate([[-0.08, 0.18], [0.2, 0.18], [0.17, 0.215], [-0.05, 0.215]], 0.04, shell, 0.006),
    ],
  }),
  longshot: (e) => ({
    muzzle: 1.02, y: 0.09,
    parts: [
      plate([[-0.36, -0.02], [-0.34, 0.13], [0, 0.16], [0.4, 0.14], [0.44, 0.03], [0.1, 0], [-0.16, 0.02], [-0.26, -0.1], [-0.36, -0.1]], 0.075, shell),
      plate([[-0.02, 0.05], [0.4, 0.05], [0.4, 0.09], [0, 0.1]], 0.108, trim, 0.004),
      plate([[0.04, 0.062], [0.36, 0.062], [0.36, 0.076], [0.04, 0.08]], 0.12, e, 0.001),
      plate([[-0.37, -0.1], [-0.345, -0.1], [-0.345, 0.13], [-0.37, 0.12]], 0.08, rubber),
      tube(0.024, 0.58, 0.7, 0.09, steel),
      ...both(0.034, (x) => plate([[0.44, 0.075], [0.94, 0.082], [0.94, 0.098], [0.44, 0.105]], 0.006, trim, 0.003).translateX(x)),
      ...[0.52, 0.61, 0.7, 0.79, 0.88].map((f) => hoop(0.044, 0.009, f, 0.09, e)),
      tube(0.052, 0.1, 0.96, 0.09, shell), tube(0.03, 0.104, 0.965, 0.09, e),
      tube(0.036, 0.26, 0.08, 0.25, trim), tube(0.05, 0.06, 0.2, 0.25, trim), tube(0.046, 0.04, -0.05, 0.25, trim),
      tube(0.042, 0.063, 0.202, 0.25, e), tube(0.03, 0.043, -0.052, 0.25, light(0x3a1512)),
      plate([[0.02, 0.15], [0.14, 0.15], [0.11, 0.22], [0.05, 0.22]], 0.026, trim, 0.004),
    ],
  }),
  scatter: (e) => ({
    muzzle: 0.62, y: 0.09,
    parts: [
      plate([[-0.24, 0], [-0.22, 0.13], [0.04, 0.18], [0.36, 0.18], [0.4, 0.02], [0.1, 0], [-0.1, 0], [-0.16, -0.06], [-0.24, -0.06]], 0.115, shell),
      plate([[0.1, 0.05], [0.34, 0.05], [0.34, 0.14], [0.07, 0.14]], 0.148, trim, 0.004),
      ...[0.12, 0.19, 0.26].map((x) => plate([[x, 0.065], [x + 0.035, 0.065], [x + 0.035, 0.125], [x, 0.125]], 0.16, e, 0.002)),
      ...both(0.036, (x) => tube(0.038, 0.22, 0.49, 0.105, steel, { x })),
      ...both(0.036, (x) => tube(0.026, 0.225, 0.492, 0.105, e, { x })),
      plate([[0.36, 0.03], [0.6, 0.045], [0.6, 0.165], [0.36, 0.175]], 0.022, trim),
      plate([[0.24, -0.06], [0.52, -0.05], [0.52, 0.01], [0.24, 0.01]], 0.08, rubber),
      ...[0.28, 0.35, 0.42].map((x) => plate([[x, -0.055], [x + 0.03, -0.055], [x + 0.03, 0.005], [x, 0.005]], 0.105, trim, 0.003)),
    ],
  }),
  trident: (e) => ({
    muzzle: 0.74, y: 0.1,
    parts: [
      plate([[-0.2, 0.02], [-0.14, 0.17], [0.28, 0.17], [0.4, 0.11], [0.36, 0.01], [0, 0], [-0.12, 0]], 0.08, shell),
      plate([[-0.08, 0.07], [0.24, 0.07], [0.3, 0.1], [0.22, 0.13], [-0.06, 0.13]], 0.112, trim, 0.004),
      plate([[-0.03, 0.09], [0.22, 0.09], [0.24, 0.1], [0.21, 0.112], [-0.03, 0.112]], 0.126, e, 0.001),
      plate([[0.3, 0.15], [0.7, 0.19], [0.74, 0.175], [0.42, 0.125]], 0.026, shell, 0.006),
      ...both(0.075, (x) => {
        const prong = plate([[0.28, 0.02], [0.68, 0.075], [0.74, 0.07], [0.7, 0.045], [0.34, -0.02]], 0.022, shell, 0.006);
        prong.position.x = x;
        return prong;
      }),
      tube(0.014, 0.06, 0.73, 0.18, e), ...both(0.075, (x) => tube(0.014, 0.06, 0.73, 0.065, e, { x })),
      orb(0.045, 0.43, 0.09, e), hoop(0.06, 0.009, 0.43, 0.09, steel),
    ],
  }),
  frost: (e) => ({
    muzzle: 0.66, y: 0.09,
    parts: [
      plate([[-0.16, 0], [-0.18, 0.1], [-0.08, 0.17], [0.16, 0.17], [0.22, 0.04], [0.18, 0]], 0.085, shell),
      plate([[-0.1, 0.05], [0.12, 0.05], [0.1, 0.12], [-0.09, 0.12]], 0.115, trim, 0.004),
      tube(0.062, 0.24, 0.34, 0.09, new THREE.MeshStandardMaterial({ color: 0xbfe9ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45 })),
      tube(0.026, 0.26, 0.34, 0.09, e),
      ...[0.22, 0.34, 0.46].map((f) => hoop(0.065, 0.01, f, 0.09, trim)),
      ...Array.from({ length: 3 }, (_, i) => {
        const fin = plate([[0.48, 0.02], [0.62, 0.035], [0.67, 0.06], [0.5, 0.07]], 0.014, shell, 0.004);
        const group = new THREE.Group();
        fin.position.y = 0;
        group.add(fin);
        group.position.y = 0.09;
        group.rotation.z = (i * Math.PI * 2) / 3;
        return group;
      }),
      new THREE.Mesh(new THREE.OctahedronGeometry(0.036), e).translateZ(-0.57).translateY(0.09),
      tube(0.03, 0.13, 0.02, 0.205, e), tube(0.036, 0.03, 0.09, 0.205, trim), tube(0.036, 0.03, -0.05, 0.205, trim),
    ],
  }),
  leech: (e) => ({
    muzzle: 0.64, y: 0.09,
    parts: [
      plate([[-0.18, 0.04], [-0.1, 0.17], [0.1, 0.19], [0.3, 0.14], [0.36, 0.06], [0.2, 0], [-0.1, 0]], 0.08, trim),
      plate([[-0.14, 0.09], [-0.06, 0.15], [0.08, 0.165], [0.05, 0.12], [-0.05, 0.08]], 0.11, shell, 0.006),
      orb(0.07, 0.17, 0.09, e, 0), hoop(0.082, 0.014, 0.17, 0.09, steel),
      ...both(0.05, (x) => {
        const claw = plate([[0.26, 0.12], [0.44, 0.2], [0.6, 0.17], [0.66, 0.11], [0.56, 0.14], [0.44, 0.15], [0.32, 0.07]], 0.02, shell, 0.007);
        claw.position.x = x;
        return claw;
      }),
      plate([[0.26, 0.05], [0.42, -0.03], [0.58, 0], [0.65, 0.07], [0.55, 0.04], [0.43, 0.03], [0.32, 0.09]], 0.024, shell, 0.007),
      tube(0.018, 0.26, 0.46, 0.09, e), orb(0.03, 0.6, 0.09, e),
      ...[-0.08, -0.02].map((x) => tube(0.022, 0.03, x, 0.19, e)),
    ],
  }),
  nova: (e) => ({
    muzzle: 0.78, y: 0.1,
    parts: [
      plate([[-0.3, 0], [-0.28, 0.16], [-0.1, 0.22], [0.2, 0.22], [0.26, 0], [0, 0], [-0.14, -0.05], [-0.3, -0.05]], 0.12, shell),
      plate([[-0.2, 0.06], [0.16, 0.06], [0.14, 0.17], [-0.16, 0.17]], 0.155, trim, 0.005),
      ...[-0.12, -0.03, 0.06].map((x) => plate([[x, 0.08], [x + 0.045, 0.08], [x + 0.045, 0.15], [x, 0.15]], 0.168, e, 0.002)),
      tube(0.1, 0.05, 0.28, 0.1, trim), tube(0.125, 0.06, 0.72, 0.1, shell, { end: 0.1 }), hoop(0.122, 0.012, 0.75, 0.1, e),
      ...Array.from({ length: 4 }, (_, i) => tube(0.014, 0.42, 0.5, 0.1 + Math.sin(i * 1.571 + 0.785) * 0.098, steel, { x: Math.cos(i * 1.571 + 0.785) * 0.098, sides: 12 })),
      orb(0.075, 0.5, 0.1, e), hoop(0.092, 0.008, 0.42, 0.1, trim), hoop(0.092, 0.008, 0.58, 0.1, trim),
    ],
  }),
};

Object.assign(BLASTERS, toyBuilders({ plate, tube, hoop, orb, box, rail, ribs, guard, rifleGrip, both, grouped, flashHider, shell, trim, black, rubber, steel, brass, glass, hole, wood, candy, coat, light, detail }));

function assemble(id, energy) {
  const made = BLASTERS[id](energy);
  const group = new THREE.Group();
  const moving = [made.slide, made.mag, made.spinner].filter(Boolean);
  group.add(...(made.own ? tagParts(id, energy, made.muzzle, made.y) : common()), ...made.parts, ...moving);
  if (made.tip) group.add(hoop(made.tip, 0.012, made.muzzle - 0.012, made.y, light(0xff7a1a)));
  return { ...made, group, moving };
}

const carried = new Map();
export function carriedShape(id) {
  if (carried.has(id)) return carried.get(id);
  coarse = true;
  const energy = light(WEAPONS[id].color);
  const { group, muzzle, y } = assemble(id, energy);
  coarse = false;
  const shape = new Shape();
  const parts = [];
  const each = new THREE.Matrix4();
  const known = new Map([[shell, 0], [trim, 1], [black, 2], [rubber, 2], [hole, 2]]);
  group.updateMatrixWorld(true);
  group.traverse((node) => {
    if (!node.isMesh) return;
    const { material, geometry } = node;
    const color = material.userData.skin?.skinA.value ?? material.color;
    const part = known.get(material) ?? (material.isMeshBasicMaterial ? 7 : (material.userData.skin?.skinLook.value.y ?? material.metalness) > 0.6 ? 5 : 6);
    const before = shape.position.length;
    if (node.isInstancedMesh) {
      for (let i = 0; i < node.count; i += 2) {
        node.getMatrixAt(i, each);
        shape.add(geometry, each.premultiply(node.matrixWorld), color);
      }
    } else shape.add(geometry, node.matrixWorld, color);
    for (let i = before; i < shape.position.length; i += 3) parts.push(part);
    geometry.dispose();
  });
  const built = shape.build();
  built.setAttribute('tone', built.attributes.color);
  built.setAttribute('part', new THREE.Float32BufferAttribute(parts, 1));
  for (const name of ['color', 'lift', 'uv']) built.deleteAttribute(name);
  const result = { geometry: built, muzzle, y };
  carried.set(id, result);
  return result;
}

export class Sparks {
  constructor(parent, count, size) {
    this.count = count;
    this.next = 0;
    this.life = new Float32Array(count);
    this.velocity = new Float32Array(count * 3);
    this.tint = new Float32Array(count * 3);
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.color = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', this.color);
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({
      size, map: glowMap, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.points.frustumCulled = false;
    parent.add(this.points);
  }

  emit(origin, amount, color, speed, direction = null, spread = 1) {
    const c = new THREE.Color(color);
    const v = new THREE.Vector3();
    for (let i = 0; i < amount; i += 1) {
      const n = this.next;
      this.next = (n + 1) % this.count;
      v.randomDirection().multiplyScalar(speed * spread * (0.3 + Math.random()));
      if (direction) v.addScaledVector(direction, speed * (0.4 + Math.random()));
      this.position.setXYZ(n, origin.x, origin.y, origin.z);
      v.toArray(this.velocity, n * 3);
      c.toArray(this.tint, n * 3);
      this.life[n] = 0.6 + Math.random() * 0.4;
    }
  }

  update(dt) {
    const p = this.position.array;
    for (let n = 0; n < this.count; n += 1) {
      this.life[n] = Math.max(0, this.life[n] - dt * 1.7);
      this.velocity[n * 3 + 1] -= dt * 1.6;
      for (let k = 0; k < 3; k += 1) {
        p[n * 3 + k] += this.velocity[n * 3 + k] * dt;
        this.color.array[n * 4 + k] = this.tint[n * 3 + k];
      }
      this.color.array[n * 4 + 3] = this.life[n];
      if (!this.life[n]) p[n * 3 + 2] = 999;
    }
    this.position.needsUpdate = true;
    this.color.needsUpdate = true;
  }
}

function fuse(group, keep = []) {
  const shapes = new Map();
  const local = new THREE.Matrix4();
  const each = new THREE.Matrix4();
  group.updateMatrixWorld(true);
  const home = group.matrixWorld.clone().invert();
  const gather = (node) => {
    if (keep.includes(node) || node.isSprite) return;
    if (node.isMesh) {
      if (!shapes.has(node.material)) shapes.set(node.material, new Shape());
      const shape = shapes.get(node.material);
      local.multiplyMatrices(home, node.matrixWorld);
      if (node.isInstancedMesh) {
        for (let i = 0; i < node.count; i += 1) {
          node.getMatrixAt(i, each);
          shape.add(node.geometry, each.premultiply(local), 0xffffff, 1, 0);
        }
        node.dispose();
      } else shape.add(node.geometry, local, 0xffffff, 1, node.geometry.type === 'ExtrudeGeometry' ? 1 : 0);
      node.geometry.dispose();
    }
    node.children.forEach(gather);
  };
  group.children.forEach(gather);
  [...group.children].forEach((child) => { if (!keep.includes(child) && !child.isSprite) child.removeFromParent(); });
  for (const [material, shape] of shapes) {
    const geometry = shape.build();
    geometry.setAttribute('edge', geometry.attributes.lift);
    geometry.deleteAttribute('color');
    geometry.deleteAttribute('lift');
    group.add(new THREE.Mesh(geometry, material));
  }
}

export class Scene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.quality = new Quality(this.renderer.getContext());
    this.sway = { x: 0, y: 0, yaw: 0, pitch: 0, roll: 0 };
    this.lights = [];
    this.mirror = null;
    this.world = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
    this.camera.layers.enable(1);
    this.hand = new THREE.Scene();
    this.handCamera = new THREE.PerspectiveCamera(50, 1, 0.01, 60);
    const maker = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const environment = maker.fromScene(room, 0.03).texture;
    this.studio = environment;
    maker.dispose();
    for (const scene of [this.world, this.hand]) {
      scene.environment = environment;
      scene.environmentIntensity = 0.6;
      const key = new THREE.DirectionalLight(0xfff0d6, 2);
      key.position.set(-2, 4, 3);
      const rim = new THREE.DirectionalLight(0x9fb8ff, 1.6);
      rim.position.set(3, 1, -2);
      scene.add(key, rim);
      this.lights.push({ scene, key, rim });
    }

    const worn = surface('worn', 256, 4);
    for (const map of [worn.packed, worn.normal]) map.repeat.setScalar(2);
    for (const material of [shell, trim, steel, black, brass]) {
      material.roughnessMap = worn.packed;
      material.normalMap = worn.normal;
      material.normalScale.setScalar(0.12);
    }
    this.view = new ViewModel(this.hand);
    this.gun = this.view.gun;
    this.blasters = {};
    this.flyers = new Flyers(this.hand, 14);
    this.muzzle = new THREE.Object3D();
    this.gun.add(this.muzzle);
    this.flare = halo(0xffffff, 0.4, 0);
    this.star = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.055), additive(0xffffff, 0));
    this.star.material.map = glowMap;
    this.star2 = this.star.clone();
    this.star2.rotation.z = Math.PI / 2;
    this.muzzle.add(this.flare, this.star, this.star2);

    this.beams = Array.from({ length: 7 }, () => {
      const mesh = new THREE.Group();
      mesh.add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 1, 8), additive(0xffffff)),
        new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1, 10), additive(0xffffff, 0.5)),
      );
      mesh.visible = false;
      this.hand.add(mesh);
      return { mesh, life: 0 };
    });
    this.nextBeam = 0;
    this.sinceShot = 9;
    this.arc = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3)), new THREE.LineBasicMaterial({ color: WEAPONS.arc.color, transparent: true, toneMapped: false }));
    this.arc2 = new THREE.Line(this.arc.geometry.clone(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false }));
    for (const line of [this.arc, this.arc2]) {
      line.frustumCulled = false;
      line.visible = false;
      this.hand.add(line);
    }
    this.ball = halo(0xffffff, 0.5, 1);
    this.ball.visible = false;
    this.hand.add(this.ball);
    this.handSparks = new Sparks(this.hand, 160, 0.035);
    this.worldSparks = new Sparks(this.world, 260, 0.14);

    const paint = (draw, w, h) => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      draw(c.getContext('2d'));
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      return map;
    };
    this.backdrop = paint((ctx) => {
      const fill = ctx.createRadialGradient(256, 210, 0, 256, 210, 420);
      fill.addColorStop(0, '#3b4752');
      fill.addColorStop(0.45, '#1c232a');
      fill.addColorStop(1, '#0b0e11');
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#ffffff09';
      for (let i = -512; i < 512; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 512);
        ctx.lineTo(i + 512, 0);
        ctx.stroke();
      }
    }, 512, 512);
    this.street = this.backdrop;
    new THREE.TextureLoader().load('/img/lobby.jpg', (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      this.street = map;
    });
    this.stage = this.makeStage();
    this.hand.add(this.stage);
    Object.assign(this, { close: 1, wantClose: 1, flourish: 0, heat: 0, yaw: 0, pitch: 0, spin: 0, mode: 'home', zoom: 1, aspect: 1, sight: 0, push: 0, pushed: 0, width: 1, height: 1 });
    this.outfit = 'astro';
    this.setFinish('bone');
    this.setWeapon('pulse');
    this.listenForMotion(canvas.ownerDocument);
  }

  makeStage() {
    const stage = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.06, 48), trim);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.05, 48), trim);
    base.position.y = -0.07;
    this.rings = [0.51, 0.68, 0.95].map((radius, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, i === 2 ? 0.003 : 0.008, 8, 72), light(0xffffff));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = [0.03, -0.045, -0.09][i];
      return ring;
    });
    this.cone = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 0.9, 48, 1, true), additive(0xffffff, 0.05));
    this.cone.position.y = 0.48;
    this.pool = halo(0xffffff, 2.6, 0.22);
    this.pool.position.set(0, 0.3, -0.7);
    this.base = [top, base];
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: glowMap, color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false }));
    this.shade.rotation.x = -Math.PI / 2;
    this.shade.position.y = -0.03;
    stage.add(top, base, ...this.rings, this.cone, this.pool, this.shade);
    const drops = 170;
    const lines = new Float32Array(drops * 6);
    for (let i = 0; i < drops; i += 1) {
      const [x, y, z] = [(Math.random() - 0.5) * 7, Math.random() * 4.4, (Math.random() - 0.7) * 4];
      lines.set([x, y, z, x + 0.012, y + 0.16 + Math.random() * 0.1, z], i * 6);
    }
    this.shower = [0, 1].map(() => new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.24, depthWrite: false })));
    this.shower.forEach((line) => { line.frustumCulled = false; });
    stage.add(...this.shower);
    const spots = new Float32Array(150).map(() => (Math.random() - 0.5) * 3);
    const dust = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3));
    this.dust = new THREE.Points(dust, new THREE.PointsMaterial({
      size: 0.016, map: glowMap, color: 0xd8f4ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    stage.add(this.dust);
    return stage;
  }

  listenForMotion(doc) {
    const zee = new THREE.Vector3(0, 0, 1);
    const euler = new THREE.Euler();
    const tilt = new THREE.Quaternion();
    const held = new THREE.Quaternion();
    const flip = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha === null || e.beta === null) return;
      this.hasGyro = true;
      const rad = THREE.MathUtils.degToRad;
      const turn = screen.orientation?.angle ?? window.orientation ?? 0;
      euler.set(rad(e.beta), rad(e.alpha), -rad(e.gamma), 'YXZ');
      const aim = this.pilot ? held : this.camera.quaternion;
      aim.setFromEuler(euler).multiply(flip).multiply(tilt.setFromAxisAngle(zee, -rad(turn)));
      this.pilot?.tilt(aim);
    });
    doc.addEventListener('pointermove', (e) => {
      if (!e.buttons || e.target.closest?.('button, input, .panel, .scroll, .shelf, .sheet')) return;
      if (this.pinching) return;
      if (this.mode !== 'play') {
        this.spin += e.movementX * 0.012;
        return;
      }
      if (this.hasGyro || this.pilot) return;
      this.yaw -= e.movementX * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.005, -1.3, 1.3);
      this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    });
  }

  /* Fills the screen with the picture without stretching it, and lets it drift a little. */
  frameBackdrop(map, time) {
    const wide = map.image.width / map.image.height;
    const zoom = 1.04;
    const [x, y] = this.aspect > wide ? [1, wide / this.aspect] : [this.aspect / wide, 1];
    map.repeat.set(x / zoom, y / zoom);
    const middle = this.aspect > 0.95 ? 0.5 : 0.46;
    const drift = settings.calm ? 0 : Math.sin(time * 0.13) * 0.008 + this.spin * 0.004;
    map.offset.set(Math.max(0, Math.min(1 - map.repeat.x, middle - map.repeat.x / 2 + drift)), (1 - map.repeat.y) / 2);
    map.updateMatrix();
  }

  resize(width = this.width, height = this.height) {
    Object.assign(this, { width, height });
    const { preset, scale } = this.quality;
    const ratio = Math.min(window.devicePixelRatio, this.pilot ? preset.pixels : 1.75);
    const post = this.pilot && preset.post;
    this.renderer.setPixelRatio(post || !this.pilot ? ratio : ratio * scale);
    this.renderer.setSize(width, height, false);
    this.aspect = width / height;
    if (post) {
      if (this.post?.key !== Post.keyOf(preset)) {
        this.post?.dispose();
        this.post = new Post(this.renderer, preset);
      }
      this.post.size(Math.round(width * ratio * scale), Math.round(height * ratio * scale));
    } else {
      this.post?.dispose();
      this.post = null;
    }
    const reflect = post && this.built?.reflects ? preset.mirror : 0;
    if (this.mirror && (!reflect || this.mirror.shared !== this.built.shared)) {
      this.mirror.shared.mirrorOn.value = 0;
      this.mirror.dispose();
      this.mirror = null;
    }
    if (reflect) {
      this.mirror ??= new Mirror(this.built.shared);
      this.mirror.shared.mirrorOn.value = 1;
      this.mirror.size(Math.round(width * ratio * scale * reflect), Math.round(height * ratio * scale * reflect));
    }
    this.tall = Math.round(height * ratio * (this.pilot ? scale : 1));
    this.setZoom(this.zoom);
    this.handCamera.aspect = this.aspect;
    this.handCamera.updateProjectionMatrix();
  }

  setMood(built) {
    this.built = built;
    this.fresh = 3;
    for (const { scene, key, rim } of this.lights) {
      const world = scene === this.world;
      scene.environment = built?.environment ?? this.studio;
      scene.environmentIntensity = built ? built.theme.ambient * (world ? 1 : 1.25) : 0.6;
      key.visible = rim.visible = !built || !world;
      key.color.setHex(built?.theme.sunColor ?? 0xfff0d6);
      key.intensity = built ? Math.min(3.4, built.theme.sunPower * 0.9) : 2;
    }
    this.renderer.toneMappingExposure = built ? built.theme.exposure : 1.15;
    this.resize();
  }

  /* Makes the hands and weapon darker inside buildings and tunnels. */
  dim(shade) {
    const { scene, key } = this.lights.find((l) => l.scene !== this.world);
    scene.environmentIntensity = this.built.theme.ambient * 1.25 * (1 - shade * 0.62);
    key.intensity = Math.min(3.4, this.built.theme.sunPower * 0.9) * (1 - shade * 0.85);
  }

  warm() {
    this.renderer.setRenderTarget(this.post?.main ?? null);
    this.renderer.compile(this.world, this.camera);
    this.renderer.compile(this.hand, this.handCamera);
    this.renderer.setRenderTarget(null);
  }

  /* Compiles shaders in the background where the browser can do that. */
  async warmSlowly() {
    if (!this.renderer.extensions.has('KHR_parallel_shader_compile')) {
      this.warm();
      return;
    }
    const all = [[this.world, this.camera], [this.hand, this.handCamera]];
    this.renderer.setRenderTarget(this.post?.main ?? null);
    const jobs = all.map(([scene, camera]) => this.renderer.compileAsync(scene, camera));
    this.renderer.setRenderTarget(null);
    await Promise.race([Promise.all(jobs), new Promise((done) => { setTimeout(done, 6000); })]);
  }

  takeOver(pilot) {
    this.pilot = pilot;
    this.sight = 0;
    this.push = 0;
    this.resize();
  }

  release() {
    this.pilot = null;
    this.running = 0;
    this.sight = 0;
    Object.assign(this.sway, { x: 0, y: 0, yaw: 0, pitch: 0, roll: 0 });
    this.camera.position.set(0, 0, 0);
    this.camera.quaternion.identity();
    this.resize();
  }

  setZoom(zoom) {
    this.zoom = zoom;
    this.camera.aspect = this.aspect;
    this.focus(this.pilot ? 1 + this.sight * (this.deep ?? 1) : zoom);
  }

  focus(zoom) {
    const usual = this.pilot ? settings.fov * (this.aspect < 1 ? 1 : 0.8) + (this.push ?? 0) : FOV;
    this.camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(usual / 2)) / zoom));
    this.camera.updateProjectionMatrix();
  }

  setFinish(id) {
    setSkin(shell.userData.skin, FINISHES[id]);
    trim.userData.skin.skinA.value.setHex(FINISHES[id].trim);
    this.finish = id;
    this.view.wear(this.outfit, id);
  }

  setOutfit(id) {
    this.outfit = id;
    this.view.wear(id, this.finish);
  }

  swatches() {
    this.samples ??= paintSwatches(this.renderer, this.studio, FINISHES);
    return this.samples;
  }

  blaster(id) {
    if (this.blasters[id]) return this.blasters[id];
    const energy = light(WEAPONS[id].color);
    const { group, moving, muzzle, y, slide, mag, spinner, travel = 0.075, manual, pace = 5.2, always } = assemble(id, energy);
    moving.forEach((part) => fuse(part));
    fuse(group, moving);
    const bloom = halo(WEAPONS[id].color, 0.2, 0.2);
    bloom.position.set(0, y, -muzzle);
    group.add(bloom);
    const size = new THREE.Box3();
    group.children.forEach((child) => { if (child !== bloom) size.expandByObject(child); });
    this.gun.add(group);
    const [from, to] = [size.min.z, size.max.z];
    this.blasters[id] = { group, muzzle, y, energy, bloom, slide, mag, spinner, travel, manual, pace, always, speed: 0, middle: (from + to) / 2 + 0.05, length: to - from };
    return this.blasters[id];
  }

  setWeapon(id) {
    this.weapon = id;
    const color = WEAPONS[id].color;
    this.blaster(id);
    for (const [key, b] of Object.entries(this.blasters)) b.group.visible = key === id;
    this.muzzle.position.set(0, this.blasters[id].y, -this.blasters[id].muzzle);
    for (const part of [this.flare, this.star, this.ball, this.cone, this.pool, ...this.rings]) part.material.color.setHex(color);
    this.view.hold(id, this.blasters[id], this.mode !== 'play');
  }

  shoot(hit, reach = 14) {
    const { kick, flat, falloff, fx } = WEAPONS[this.weapon];
    let { color } = WEAPONS[this.weapon];
    if (fx === 'rainbow') color = new THREE.Color().setHSL((performance.now() / 700) % 1, 1, 0.6).getHex();
    this.sinceShot = 0;
    this.view.fire(kick);
    this.heat = 1;
    this.muzzle.rotation.z = Math.random() * 3;
    this.gun.updateMatrixWorld(true);
    const from = this.muzzle.getWorldPosition(new THREE.Vector3());
    const ahead = new THREE.Vector3(0, 0, -1);
    if (this.weapon === 'arc') {
      this.strike(from);
      return;
    }
    this.handSparks.emit(from, 8 + kick * 8, color, 0.9, ahead, 0.7);
    if (hit) this.handSparks.emit(new THREE.Vector3(0, 0, -2.4), 16, color, 1.1);
    if (sendFlying(this.flyers, fx, from, new THREE.Vector3(0, 0, -Math.max(2.5, Math.min(16, reach))))) return;
    if (flat) {
      this.ballFrom = from;
      this.ballTime = 0;
      return;
    }
    for (let i = 0; i < (falloff && !WEAPONS[this.weapon].auto ? 6 : 1); i += 1) {
      const to = new THREE.Vector3(0, 0, -30);
      if (falloff && !WEAPONS[this.weapon].auto) to.add(new THREE.Vector3(Math.cos(i * 1.05), Math.sin(i * 1.05), 0).multiplyScalar(1.6 + Math.random()));
      const beam = this.beams[this.nextBeam];
      this.nextBeam = (this.nextBeam + 1) % this.beams.length;
      beam.life = 1;
      beam.mesh.children[1].material.color.setHex(color);
      beam.mesh.position.copy(from).lerp(to, 0.5);
      const thick = 1 + kick;
      beam.mesh.scale.set(thick, from.distanceTo(to), thick);
      beam.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    }
  }

  strike(from) {
    this.arcLife = 1;
    const to = new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, -5);
    for (const line of [this.arc, this.arc2]) {
      const { position } = line.geometry.attributes;
      for (let i = 0; i < 16; i += 1) {
        const t = i / 15;
        const wild = Math.sin(t * Math.PI) * 0.22;
        position.setXYZ(i, from.x + (to.x - from.x) * t + (Math.random() - 0.5) * wild, from.y + (to.y - from.y) * t + (Math.random() - 0.5) * wild, from.z + (to.z - from.z) * t);
      }
      position.needsUpdate = true;
    }
    this.handSparks.emit(from, 5, WEAPONS.arc.color, 0.8);
  }

  moveParts(blaster, dt) {
    this.sinceShot += dt;
    this.arcLife = Math.max(0, (this.arcLife ?? 0) - dt * 9);
    this.arc.visible = this.arc2.visible = this.arcLife > 0;
    this.arc.material.opacity = this.arc2.material.opacity = this.arcLife;
    const manual = blaster.manual || this.weapon === 'pump';
    const cycle = manual ? THREE.MathUtils.clamp((this.sinceShot - 0.22) / 0.42, 0, 1) : THREE.MathUtils.clamp(this.sinceShot / 0.11, 0, 1);
    if (blaster.slide && this.weapon !== 'marksman') blaster.slide.position.z = Math.sin(cycle * Math.PI) * blaster.travel;
    if (blaster.spinner) {
      const wanted = blaster.always ? 0.5 + this.heat * 2 : (this.sinceShot < 0.2 ? 1 : 0) + 0;
      blaster.speed += (wanted - blaster.speed) * Math.min(1, dt * (blaster.pace > 20 ? 5 : 30));
      blaster.spinner.rotation.z += blaster.speed * dt * blaster.pace;
    }
  }

  render(time, dt, reloading, over) {
    const { mode } = this;
    const blaster = this.blasters[this.weapon];
    const staged = mode === 'home' || mode === 'armory';
    this.heat = Math.max(0, this.heat - dt * 11);
    this.flare.material.opacity = this.heat;
    this.flare.scale.setScalar(0.2 + this.heat * 0.5);
    this.star.material.opacity = this.heat;
    this.star.scale.x = this.star2.scale.x = 0.6 + this.heat;
    for (const beam of this.beams) {
      beam.life = Math.max(0, beam.life - dt * 9);
      beam.mesh.visible = beam.life > 0;
      beam.mesh.children[0].material.opacity = beam.life;
      beam.mesh.children[1].material.opacity = beam.life * 0.55;
    }
    if (this.ballFrom) {
      this.ballTime += dt / 0.28;
      this.ball.visible = this.ballTime < 1;
      this.ball.position.copy(this.ballFrom).lerp(new THREE.Vector3(0, 0, -6), Math.min(1, this.ballTime));
      this.ball.scale.setScalar(0.5 + this.ballTime * 0.9);
      if (this.ballTime >= 1) {
        this.handSparks.emit(new THREE.Vector3(0, 0, -2.6), 34, WEAPONS.nova.color, 1.7);
        this.ballFrom = null;
      }
    }
    this.moveParts(blaster, dt);
    this.flyers.update(dt);
    tickSkins(time % 600);
    const pulse = 0.82 + Math.sin(time * (over ? 22 : 4)) * 0.18;
    blaster.energy.color.setHex(over ? 0xffffff : WEAPONS[this.weapon].color).multiplyScalar((pulse + this.heat * 0.6) * (staged ? 1 : this.view.energy));
    blaster.bloom.material.opacity = (over ? 0.9 : 0.4) * pulse * (staged ? 1 : this.view.energy);

    if (this.guest) this.guest.visible = staged && this.showGuest;
    this.gun.visible = mode !== 'off' && !this.guest?.visible;
    this.view.armsVisible = !staged && mode !== 'off';
    if (staged && !this.wasStaged) this.view.settleParts();
    this.wasStaged = staged;
    this.stage.visible = staged;
    if (staged) {
      const wide = this.aspect > 0.95;
      const home = mode === 'home';
      this.close += (this.wantClose - this.close) * Math.min(1, dt * 10);
      this.flourish = Math.max(0, this.flourish - dt / 1.5);
      const f = this.flourish;
      const turn = f > 0 ? (1 - (1 - f) ** 3) * Math.PI * 2 : 0;
      this.stage.scale.setScalar(1);
      this.stage.rotation.x = 0;
      for (const part of [...this.base, this.cone, this.dust]) part.visible = !home;
      for (const part of [...this.shower, this.shade]) part.visible = home;
      this.rings.forEach((ring, i) => { ring.visible = !home || i > 0; });
      if (home) {
        const depth = wide ? -3.2 : -3.35;
        const x = wide ? this.aspect * 0.52 : 0.12;
        const feet = wide ? -1.12 : -0.52;
        const size = wide ? 1.16 : 0.86;
        this.stage.position.set(x + Math.sin(time * 0.21) * 0.02, feet, depth);
        this.rings.forEach((ring, i) => { ring.scale.setScalar(0.72 + Math.sin(time * 1.6 - i) * 0.01); ring.position.y = 0; });
        this.shower.forEach((line, i) => { line.position.y = -(((time * 5.6) / 4.4 + i * 0.5) % 1) * 4.4 * 2 + 4.4 + (i ? 0 : 0); });
        if (this.guest) {
          this.guest.position.copy(this.stage.position);
          this.guest.scale.setScalar(size);
          this.guest.rotation.y = (wide ? -0.32 : -0.12) + this.spin + Math.sin(time * 0.4) * 0.12;
        }
      } else {
        const depth = wide ? -2.5 : -2.3;
        const size = Math.min(0.9, (wide ? 1.5 : 0.8) / blaster.length) * this.close;
        const x = wide ? -this.aspect * 0.52 : 0;
        const y = wide ? 0.08 : 0.34;
        const angle = -1.25 + this.spin + Math.sin(time * 0.45) * 0.3 + turn;
        const shift = blaster.middle * size;
        this.gun.scale.setScalar(size);
        this.gun.rotation.set(Math.sin(turn / 2) * 0.35, angle, Math.sin(turn / 2) * 0.5, 'XYZ');
        this.gun.position.set(x - Math.sin(angle) * shift, y + Math.sin(time * 1.3) * 0.015 + Math.sin(turn / 2) * 0.12, depth - Math.cos(angle) * shift);
        this.stage.position.set(x, y - 0.42, depth);
        this.stage.scale.setScalar(wide ? 0.95 : 0.62);
        this.stage.rotation.x = 0.12;
        this.rings.forEach((ring, i) => { ring.scale.setScalar(1 + Math.sin(time * 1.6 - i) * 0.012); ring.position.y = [0.03, -0.045, -0.09][i]; });
        if (this.guest) {
          const tall = (wide ? 0.74 : 0.52) * this.close;
          this.guest.position.set(x + (wide ? 0.12 : 0.24), (wide ? -0.72 : -0.14) - (this.close - 1) * (wide ? 0.85 : 0.62), depth);
          this.guest.scale.setScalar(tall);
          this.guest.rotation.y = 0.3 + this.spin + Math.sin(time * 0.5) * 0.2 + turn;
          if (this.guest.visible) {
            this.stage.position.copy(this.guest.position).y -= 0.03 * this.close;
            this.stage.scale.setScalar(tall * 0.72);
          }
        }
        this.cone.material.opacity = 0.045 + Math.sin(time * 2) * 0.012;
        this.dust.rotation.y = time * 0.03;
      }
    } else {
      this.view.update(dt, time, { progress: reloading, sway: this.sway, sight: this.sight, aspect: this.aspect, moving: this.running ?? 0 });
    }
    this.handSparks.update(dt);
    this.worldSparks.update(dt);
    this.hand.background = staged ? (mode === 'home' ? this.street : this.backdrop) : null;
    if (staged) this.frameBackdrop(this.hand.background, time);
    const { renderer } = this;
    if (this.pilot && !staged && this.built) {
      if (this.quality.tick(dt * 1000)) {
        this.fresh = 3;
        this.resize();
      }
      this.sight += ((this.zoom > 1 ? 1 : 0) - this.sight) * (1 - Math.exp(-dt * 13));
      this.pushed += (this.push - this.pushed) * (1 - Math.exp(-dt * 6));
      const push = this.push;
      this.push = this.pushed;
      this.focus(1 + this.sight);
      this.push = push;
      this.frames = (this.frames ?? 0) + 1;
      if (this.fresh > 0) this.fresh -= 1;
      renderer.shadowMap.needsUpdate = this.fresh > 0 || (this.quality.preset.live && this.frames % 2 === 0);
      this.mirror?.render(renderer, this.world, this.camera);
      renderer.setRenderTarget(this.post?.main ?? null);
      renderer.clear();
      renderer.render(this.world, this.camera);
      if (this.post) this.post.range(0, HAND_DEPTH);
      else renderer.clearDepth();
      renderer.render(this.hand, this.handCamera);
      if (this.post) this.post.draw(time, dt, this.camera, { ...this.built.theme, sunWay: this.built.sunWay }, 0.35 + (1 - this.quality.scale) * 1.2);
      if (this.post?.broken) {
        this.quality.plain = true;
        this.resize();
      }
      return;
    }
    renderer.clear();
    if (!staged) renderer.render(this.world, this.camera);
    renderer.clearDepth();
    renderer.render(this.hand, this.handCamera);
  }
}

const DRONES = {
  scout: { hull: 0xe8e2d6, eye: CORAL, pods: 3, scale: 1 },
  dart: { hull: 0x3f9f8a, eye: 0xffd23e, pods: 2, scale: 0.72 },
  bruiser: { hull: 0x6d4aa0, eye: 0xff6fb5, pods: 4, scale: 1.3 },
  boss: { hull: 0x8c2338, eye: 0xffb02e, pods: 6, scale: 2 },
};

export function makeDrone(kind) {
  const { hull: hullColor, eye: eyeColor, pods, scale } = DRONES[kind];
  const group = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.3, metalness: 0.6, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x241c2e, roughness: 0.4, metalness: 0.8 });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), hull);
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.1, 24), dark);
  socket.rotation.x = Math.PI / 2;
  socket.position.z = 0.18;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), light(eyeColor));
  lens.position.z = 0.2;
  const shine = halo(eyeColor, 0.6, 0.7);
  shine.position.z = 0.32;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 8, 40), light(eyeColor));
  group.add(core, socket, lens, shine, ring);
  for (let i = 0; i < pods; i += 1) {
    const a = (i / pods) * Math.PI * 2 + (pods === 2 ? 0 : 0.5);
    const x = Math.cos(a) * 0.44;
    const z = Math.sin(a) * 0.44;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.035, 0.05), dark);
    arm.position.set(x * 0.65, 0, z * 0.65);
    arm.rotation.y = -a;
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.09, 14), hull);
    pod.position.set(x, 0, z);
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 10, 1, true), additive(SKY, 0.8));
    jet.position.set(x, -0.14, z);
    jet.rotation.x = Math.PI;
    group.add(arm, pod, jet);
  }
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.045), light(eyeColor));
  bar.position.y = 0.46;
  group.add(bar);
  group.scale.setScalar(scale);
  return { group, core, lens, shine, ring, bar, hull };
}

export function makePickup(kind) {
  const color = { heal: 0x6ef2a0, mega: 0xff6fb5 }[kind] ?? 0xffd23e;
  const group = new THREE.Group();
  const material = light(color);
  if (kind === 'heal') {
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.08), material), new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), material));
  } else {
    group.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.14), material));
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 8, 36), material);
  group.add(ring, halo(color, 0.9, 0.6));
  return group;
}

export function disposeTree(object) {
  object.traverse((o) => {
    if (!o.isSprite) o.geometry?.dispose();
    o.material?.dispose();
  });
  object.removeFromParent();
}

export function makeBolt() {
  const bolt = halo(CORAL, 0.55, 1);
  bolt.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), light(0xffd9d0)));
  return bolt;
}

export { THREE };
