import * as THREE from 'three';
import { HAND } from './hand-mesh.js';
import { SKIN, skinUniforms, setSkin } from './skins.js';

export const FORE = 0.27;
export const UPPER = 0.29;
const [ELBOW, SHOULDER] = [25, 26];
export const FINGERS = { thumb: [1, 2, 3, 4], index: [6, 7, 8, 9], middle: [11, 12, 13, 14], ring: [16, 17, 18, 19], pinky: [21, 22, 23, 24] };
const PARENT = Array.from({ length: 25 }, (_, i) => (i === 0 ? -1 : [1, 5, 10, 15, 20].includes(i) ? 0 : i - 1));
const KIND = { shell: 0, trim: 1, dark: 2, light: 3, metal: 5, plastic: 6, glow: 7, cloth: 8, glove: 9, palm: 10, fur: 11, lava: 12 };

export const SLEEVES = {
  astro: { glove: 0x23305a, palm: 0x4a5374, sleeve: 0xf3f1ea, plates: 'plastic', plate: 0xf3f1ea, rings: 0xff7a1f, puffy: true },
  cat: { glove: 0xfff0d8, palm: 0xf08d93, sleeve: 0xf3e6cb, plates: 'fur', plate: 0xee8a35, fur: true, cuff: 0xc4313f, claws: 0xfff6e6 },
  dino: { glove: 0x46a96c, palm: 0xf6e6a8, sleeve: 0xffc21f, plates: 'plastic', plate: 0x7fcf6a, spikes: 0xff7a2e, claws: 0xfff3d6, cuff: 0xf3f5f5 },
  gnash: { glove: 0x23262d, palm: 0x14161b, sleeve: 0x3f6f8f, plates: 'cloth', plate: 0x3b404b, stripes: 0xff6a2b },
  bamboo: { glove: 0x24222a, palm: 0x8a6a70, sleeve: 0x3f8a56, plates: 'fur', plate: 0x34313b, fur: true, claws: 0x4a4048 },
  glitch: { glove: 0x1b1b24, palm: 0x101017, sleeve: 0x6a4bd8, plates: 'plastic', plate: 0xf0f0f7, puffy: true, rings: 0xff3f94 },
  foxy: { glove: 0x3b2527, palm: 0x8a5a5c, strap: 0x2a1a1c, sleeve: 0x23252f, plates: 'fur', plate: 0x2a1a1c, fur: true, cloth: true, puffy: true, cuff: 0xc8f23c, claws: 0x1a1012, bands: [[0.2, 0xe8f0f6]] },
  penguin: { glove: 0xfbfaf6, palm: 0xe6e8ee, sleeve: 0x2a3045, plates: 'cloth', plate: 0xfbfaf6, dress: true, cuff: 0xf7f5ee, buttons: 0xe9b248, watch: 0xe9b248 },
  yeti: { glove: 0xd9412c, palm: 0xc2372a, sleeve: 0xc3d6ee, plates: 'fur', plate: 0xc3d6ee, fur: true, knit: true, cuff: 0x24365e, tips: 0x5b93c9, shaggy: 0x86aede, puffy: true },
  inferno: { glove: 0x211d26, palm: 0x2a2430, sleeve: 0x211d26, plates: 'metal', plate: 0x3d3b45, lava: true, trims: 0xb87633, claws: 0x3a3440 },
};

const unpack = (text, Type) => new Type(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
const raw = { position: unpack(HAND.position, Int16Array), normal: unpack(HAND.normal, Int8Array), joint: unpack(HAND.skinIndex, Uint8Array), weight: unpack(HAND.skinWeight, Uint8Array), index: unpack(HAND.index, Uint16Array) };
const bind = HAND.joints.map((j) => new THREE.Matrix4().compose(new THREE.Vector3(...j), new THREE.Quaternion(j[3], j[4], j[5], j[6]).normalize(), new THREE.Vector3(1, 1, 1)));
const flipX = new THREE.Matrix4().makeScale(-1, 1, 1);

function restBones(side) {
  const world = bind.map((m) => (side < 0 ? flipX.clone().multiply(m).multiply(flipX) : m.clone()));
  world.push(new THREE.Matrix4(), new THREE.Matrix4());
  return world;
}

const pillow = (w, h, d, hard = 0.42) => {
  const g = new THREE.SphereGeometry(1, 18, 12);
  const p = g.attributes.position;
  const curve = (v) => Math.sign(v) * Math.abs(v) ** hard;
  for (let i = 0; i < p.count; i += 1) p.setXYZ(i, (curve(p.getX(i)) * w) / 2, (curve(p.getY(i)) * h) / 2, (curve(p.getZ(i)) * d) / 2);
  g.computeVertexNormals();
  return g;
};
const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
const lathe = (points, sides = 26) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);

function buildArm(side, outfit) {
  const look = SLEEVES[outfit] ?? SLEEVES.astro;
  const out = { position: [], normal: [], joint: [], weight: [], part: [], tone: [], seam: [], index: [] };
  const tone = new THREE.Color();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const add = (joint, part, geometry, matrix, color = 0, bend = null) => {
    const base = out.position.length / 3;
    const { position, normal } = geometry.attributes;
    const spin = new THREE.Matrix3().getNormalMatrix(matrix);
    tone.set(color);
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normal, i).applyMatrix3(spin).normalize();
      out.position.push(v.x * side, v.y, v.z);
      out.normal.push(n.x * side, n.y, n.z);
      const [other, share] = bend?.(v) ?? [0, 0];
      out.joint.push(joint, other, 0, 0);
      out.weight.push(1 - share, share, 0, 0);
      out.part.push(KIND[part]);
      out.tone.push(tone.r, tone.g, tone.b);
      out.seam.push(1, 1);
    }
    const index = geometry.index ? [...geometry.index.array] : [...Array(position.count).keys()];
    for (let i = 0; i < index.length; i += 3) out.index.push(base + index[i], base + index[i + (side > 0 ? 1 : 2)], base + index[i + (side > 0 ? 2 : 1)]);
    geometry.dispose();
  };

  const thick = look.puffy ? 0.0042 : look.fur ? 0.0032 : 0.0016;
  const roots = Object.values(FINGERS).map(([first]) => first);
  const undo = roots.map((j) => bind[j].clone().invert());
  const count = raw.position.length / 3;
  const map = new Int32Array(count).fill(-1);
  for (let i = 0; i < count; i += 1) {
    v.set(raw.position[i * 3], raw.position[i * 3 + 1], raw.position[i * 3 + 2]).multiplyScalar(HAND.scale);
    if (v.z > 0.055) continue;
    map[i] = out.position.length / 3;
    n.set(raw.normal[i * 3], raw.normal[i * 3 + 1], raw.normal[i * 3 + 2]).normalize();
    let main = 0;
    for (let k = 1; k < 4; k += 1) if (raw.weight[i * 4 + k] > raw.weight[i * 4 + main]) main = k;
    const joint = raw.joint[i * 4 + main];
    const finger = Math.floor((joint - 1) / 5 - (joint > 4 ? -0.2 : 0));
    const which = joint === 0 ? -1 : joint < 5 ? 0 : Math.floor((joint - 5) / 5) + 1;
    const start = which < 0 ? -1 : FINGERS[Object.keys(FINGERS)[which]][0];
    let across = 1;
    let along = 1;
    if (which >= 0 && finger >= 0 && joint >= start) {
      const local = v.clone().applyMatrix4(undo[which]);
      across = local.y;
      along = local.z;
    }
    v.addScaledVector(n, thick);
    out.position.push(v.x * side, v.y, v.z);
    out.normal.push(n.x * side, n.y, n.z);
    for (let k = 0; k < 4; k += 1) {
      out.joint.push(raw.joint[i * 4 + k]);
      out.weight.push(raw.weight[i * 4 + k] / 255);
    }
    const inside = n.y < -0.35 && !(joint >= 1 && joint <= 4);
    /* Mittens without fingertips: everything past the first knuckle is bare. */
    const bare = look.tips && which >= 0 && joint > start;
    out.part.push(look.lava ? KIND.lava : inside || bare ? KIND.palm : look.knit ? KIND.cloth : look.fur ? KIND.fur : KIND.glove);
    tone.set(bare ? look.tips : inside ? look.palm : look.glove).toArray(out.tone, out.tone.length);
    out.seam.push(across, along);
  }
  for (let i = 0; i < raw.index.length; i += 3) {
    const [a, b, c] = [map[raw.index[i]], map[raw.index[i + 1]], map[raw.index[i + 2]]];
    if (a >= 0 && b >= 0 && c >= 0) out.index.push(a, side > 0 ? b : c, side > 0 ? c : b);
  }

  const on = (joint, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => bind[joint].clone().multiply(place(x, y, z, rx, ry, rz, s));
  const plate = look.plate ?? 0;
  const lift = thick - 0.0016;
  if (look.dress) for (const [x, turn] of [[-0.011, 0.07], [0.004, 0], [0.019, -0.07]]) add(0, 'glove', pillow(0.0032, 0.0036, 0.038, 0.5), place(x, 0.0142 + lift, -0.045, 0.05, turn, 0), 0xc9ced9);
  if (!look.fur && !look.spikes && !look.dress) {
    [[6, 0.0215], [11, 0.0215], [16, 0.0205], [21, 0.0185]].forEach(([joint, w]) => add(joint, look.plates, pillow(w, 0.0095, 0.021, 0.5), on(joint, 0, 0.0112 + lift, 0.001, -0.08), plate));
    [[6, 0.0148, 0.026], [11, 0.0152, 0.027], [16, 0.0142, 0.025], [21, 0.0126, 0.019]].forEach(([joint, w, d]) => add(joint, look.plates, pillow(w, 0.0062, d, 0.45), on(joint, 0, 0.0098 + lift, -0.0245, 0.05), plate));
    [[7, 0.0134, 0.0155], [12, 0.0138, 0.018], [17, 0.013, 0.0165], [22, 0.0116, 0.012]].forEach(([joint, w, d]) => add(joint, look.plates, pillow(w, 0.0056, d, 0.45), on(joint, 0, 0.0083 + lift, -0.013, 0.08), plate));
    add(2, look.plates, pillow(0.0165, 0.0072, 0.022, 0.45), on(2, 0, 0.0108 + lift, -0.012, 0.05), plate);
    add(0, look.plates, pillow(0.056, 0.0105, 0.041, 0.4), place(0.004, 0.0162 + lift, -0.052, 0.05, 0, -0.05), plate);
    add(0, look.lava ? 'metal' : 'trim', pillow(0.036, 0.006, 0.022, 0.4), place(0.004, 0.0212 + lift, -0.053, 0.05, 0, -0.05), look.trims ?? 0);
    if (look.band === 'light') add(0, 'light', pillow(0.02, 0.0035, 0.0045, 0.5), place(0.004, 0.0238 + lift, -0.053, 0.05, 0, -0.05));
    if (look.band === 'glow') add(0, 'glow', pillow(0.022, 0.0035, 0.006, 0.5), place(0.004, 0.0238 + lift, -0.053, 0.05, 0, -0.05), look.glow);
  }
  if (look.claws) for (const [joint, d] of [[4, 0.018], [9, 0.016], [14, 0.017], [19, 0.016], [24, 0.013]]) add(joint, 'plastic', new THREE.ConeGeometry(0.0036, d, 10), on(joint, 0, 0.0035, -0.004, -HALF - 0.35), look.claws);
  if (look.spikes) [-0.075, -0.035, 0.01].forEach((z, i) => add(0, 'plastic', new THREE.ConeGeometry(0.009, 0.022, 4), place(0.004, 0.022 - i * 0.001, z, 0.25, 0.785), look.spikes));

  const r = look.puffy ? 1.16 : 1;
  const flat = (geometry) => {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setXYZ(i, p.getX(i) * 1.18, p.getY(i), p.getZ(i) * 0.86);
    geometry.computeVertexNormals();
    return geometry;
  };
  const tubeZ = place(0, -0.004, 0, HALF);
  const cuffTone = look.cuff ?? look.glove;
  add(0, 'glove', flat(lathe([[0.0275 * r, 0.004], [0.0305 * r, 0.012], [0.0318 * r, 0.03], [0.031 * r, 0.05], [0.027 * r, 0.066]])), tubeZ, look.glove);
  add(0, 'dark', pillow(0.03, 0.008, 0.015, 0.4), place(-0.004, 0.0275 * r, 0.026));
  add(0, look.buckle ? 'metal' : 'trim', pillow(0.013, 0.0085, 0.0185, 0.35), place(0.012, 0.0285 * r, 0.026), look.buckle ?? 0);
  add(0, 'palm', flat(lathe([[0.0325 * r, 0.018], [0.0342 * r, 0.02], [0.0342 * r, 0.032], [0.0325 * r, 0.034]])), tubeZ, look.strap ?? look.palm);

  const wide = look.wide ? 1.42 : 1;
  const profile = Array.from({ length: 22 }, (_, i) => {
    const t = i / 21;
    const fold = look.plates === 'metal' && !look.chain ? 0 : (Math.sin(t * 33) * 0.0011 + Math.sin(t * 71 + 1.3) * 0.0006) * (look.puffy ? 2.6 : 1);
    return [(0.0355 + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * 0.0125 + fold) * r * (1 + (wide - 1) * (1 - t) ** 2), 0.047 + t * (FORE - 0.02)];
  });
  const sleeve = flat(lathe(profile, 30));
  const soft = sleeve.attributes.position;
  for (let i = 0; i < soft.count; i += 1) {
    const a = Math.atan2(soft.getZ(i), soft.getX(i));
    const s = 1 + Math.sin(a * 3 + soft.getY(i) * 60) * 0.012;
    soft.setXYZ(i, soft.getX(i) * s, soft.getY(i), soft.getZ(i) * s);
  }
  sleeve.computeVertexNormals();
  const give = (at) => [0, 0.55 * (1 - Math.min(1, Math.max(0, (at.z - 0.04) / 0.075))) ** 1.4];
  add(ELBOW, look.lava ? 'lava' : look.fur && !look.cloth ? 'fur' : look.chain ? 'metal' : 'cloth', sleeve, tubeZ, look.sleeve, give);
  add(ELBOW, 'dark', flat(lathe([[0.03, 0.04], [0.033, 0.05], [0.036, 0.09]])), tubeZ, 0, give);
  add(ELBOW, look.cuff ? 'cloth' : 'dark', flat(lathe([[0.037 * r * wide, 0.043], [0.0405 * r * wide, 0.045], [0.041 * r * wide, 0.056], [0.0385 * r * wide, 0.06]])), tubeZ, cuffTone, give);
  if (look.trims) add(ELBOW, 'metal', flat(lathe([[0.0395 * r * wide, 0.06], [0.0415 * r * wide, 0.0615], [0.0415 * r * wide, 0.0655], [0.0395 * r * wide, 0.067]])), tubeZ, look.trims, give);
  if (look.bands) for (const [z, color] of look.bands) add(ELBOW, 'cloth', flat(lathe([[0.0555, z], [0.0572, z + 0.002], [0.0572, z + 0.013], [0.0555, z + 0.015]])), tubeZ, color);
  if (look.buttons) for (let i = 0; i < 3; i += 1) add(ELBOW, 'metal', pillow(0.0095, 0.005, 0.0095, 0.6), place(0.03, 0.026, 0.078 + i * 0.017, 0, 0, -0.75), look.buttons);
  if (look.watch && side < 0) {
    add(ELBOW, 'metal', flat(lathe([[0.0375, 0.026], [0.0405, 0.0275], [0.0405, 0.0385], [0.0375, 0.04]])), tubeZ, look.watch);
    add(ELBOW, 'metal', new THREE.CylinderGeometry(0.0165, 0.0175, 0.008, 28), place(0.002, 0.0335, 0.033, 0, 0, -0.05), look.watch);
    add(ELBOW, 'plastic', new THREE.CylinderGeometry(0.0135, 0.0135, 0.0016, 28), place(0.002, 0.038, 0.033, 0, 0, -0.05), 0x12304a);
    for (const [w, d, spin] of [[0.0015, 0.0095, 0.6], [0.0018, 0.007, -1.1]]) add(ELBOW, 'plastic', pillow(w, 0.001, d, 0.4), place(0.002 + Math.sin(spin) * d * 0.45, 0.0393, 0.033 + Math.cos(spin) * d * 0.45, 0, spin, 0), 0xf3f8ff);
  }
  /* Long fur: rows of locks that point towards the hand. */
  if (look.shaggy) for (let row = 0; row < 10; row += 1) {
    for (let i = 0; i < 12; i += 1) {
      const a = ((i + (row % 2) * 0.5) / 12) * Math.PI * 2 + Math.sin(row * 5 + i * 9) * 0.09;
      const long = 0.05 + 0.013 * Math.sin(row * 7 + i * 3);
      const lock = lathe([[0.003, -0.2], [0.0098, 0.05], [0.0098, 0.25], [0.0068, 0.52], [0.0032, 0.78], [0, 1]].map(([w, y]) => [w, y * long]), 8);
      const p = lock.attributes.position;
      for (let k = 0; k < p.count; k += 1) p.setXYZ(k, p.getX(k) * 0.75 + (Math.max(0, p.getY(k)) / long) ** 2 * 0.004, p.getY(k), p.getZ(k) * 1.1);
      lock.computeVertexNormals();
      const wide = 0.9 + 0.1 * Math.sin(row * 0.3);
      add(ELBOW, 'fur', lock, place(Math.cos(a) * 0.0615 * wide, -0.004 + Math.sin(a) * 0.0445 * wide, 0.088 + row * 0.0205).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeRotationX(-HALF)).multiply(new THREE.Matrix4().makeRotationZ(-0.24)), (row * 5 + i * 3) % 4 ? look.sleeve : look.shaggy);
    }
  }
  if (look.rings) for (const z of [0.07, 0.19]) add(ELBOW, 'plastic', flat(lathe([[0.049, z], [0.0535, z + 0.002], [0.0535, z + 0.01], [0.049, z + 0.012]])), tubeZ, look.rings);
  if (look.stripes) for (const z of [0.075, 0.088, 0.101]) add(ELBOW, 'metal', flat(lathe([[0.041 + z * 0.06, z], [0.0425 + z * 0.06, z + 0.001], [0.0425 + z * 0.06, z + 0.005], [0.041 + z * 0.06, z + 0.006]])), tubeZ, look.stripes);
  if (!look.fur && !look.spikes && !look.wraps && !look.slats && !look.dress) {
    for (const z of [0.098, 0.186]) {
      const size = (0.0365 + Math.sin(Math.min(1, ((z - 0.047) / (FORE - 0.02)) * 1.25) * Math.PI * 0.62) * 0.0125) * r * (1 + (wide - 1) * (1 - z / FORE) ** 2);
      add(ELBOW, 'dark', flat(lathe([[size - 0.002, z], [size + 0.0018, z + 0.0012], [size + 0.0018, z + 0.0125], [size - 0.002, z + 0.014]])), tubeZ);
      add(ELBOW, look.buckle || look.trims ? 'metal' : 'trim', pillow(0.02, 0.007, 0.019, 0.35), place(0.004, -0.004 - size * 0.86, z + 0.007), look.buckle ?? look.trims ?? 0);
    }
    add(ELBOW, look.band === 'light' ? 'light' : 'dark', pillow(0.006, 0.004, 0.066, 0.35), place(0.004, -0.045 * r, 0.149, 0.03));
  }
  if (look.wraps) for (let i = 0; i < 7; i += 1) add(ELBOW, 'cloth', flat(lathe([[0.041, 0], [0.0435, 0.003], [0.0435, 0.011], [0.041, 0.014]])), place(0, -0.004, 0.06 + i * 0.022, HALF + (i % 2 ? 0.1 : -0.1)), look.wraps);
  if (look.fringe) for (let i = 0; i < 12; i += 1) add(ELBOW, 'cloth', pillow(0.0035, 0.03, 0.006, 0.4), place(0.052 + Math.sin(i * 2) * 0.001, -0.02, 0.07 + i * 0.0145, 0, 0, 0.35 + Math.sin(i * 3.1) * 0.12), look.fringe);
  if (look.spikes) for (let i = 0; i < 5; i += 1) add(ELBOW, 'plastic', new THREE.ConeGeometry(0.012, 0.03, 4), place(0, 0.05, 0.07 + i * 0.04, 0.2, 0.785), look.spikes);
  if (look.slats) for (let i = 0; i < 6; i += 1) add(ELBOW, 'metal', pillow(0.074, 0.009, 0.03, 0.35), place(0, 0.044 + i * 0.0011, 0.076 + i * 0.026, -0.14), i % 2 ? plate : 0x2b2024);
  else if (!look.fur && !look.spikes && !look.wide && !look.puffy && !look.wraps && !look.dress) {
    add(ELBOW, look.plates, pillow(0.074, 0.019, 0.125, 0.38), place(0, 0.044, 0.142, -0.03), plate);
    add(ELBOW, look.lava ? 'metal' : 'trim', pillow(0.05, 0.007, 0.082, 0.34), place(0, 0.0535, 0.14, -0.03), look.trims ?? 0);
    if (look.band === 'light') for (const x of [-0.014, 0.014]) add(ELBOW, 'light', pillow(0.0045, 0.004, 0.06, 0.4), place(x, 0.0567, 0.14, -0.03));
    if (look.band === 'glow') add(ELBOW, 'glow', pillow(0.03, 0.004, 0.012, 0.4), place(0, 0.0567, 0.14, -0.03), look.glow);
  }
  add(SHOULDER, look.lava ? 'lava' : look.fur && !look.cloth ? 'fur' : 'cloth', flat(lathe(Array.from({ length: 16 }, (_, i) => [(0.046 + i * 0.0011 + Math.sin(i * 1.9) * 0.0014) * r, -0.03 + (i / 15) * (UPPER + 0.03)]), 24)), tubeZ, look.sleeve);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(out.joint, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.weight, 4));
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(out.part, 1));
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(out.tone, 3));
  geometry.setAttribute('seam', new THREE.Float32BufferAttribute(out.seam, 2));
  geometry.setIndex(out.index);
  return geometry;
}
const HALF = Math.PI / 2;

function armMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float part;\nattribute vec3 tone;\nattribute vec2 seam;\nvarying vec3 vTone;\nvarying vec3 vSkinP;\nvarying vec3 vSkinN;\nvarying float vEdge;\nvarying float vPart;\nvarying vec2 vSeam;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part;\nvTone = tone;\nvSkinP = position;\nvSkinN = normal;\nvEdge = 0.0;\nvSeam = seam;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 trimColor; uniform vec3 lightColor;
        varying vec3 vTone; varying float vPart; varying vec2 vSeam;
        ${SKIN}`)
      .replace('#include <map_fragment>', `
        int kind = int(vPart + 0.5);
        skinGlow = vec3(0.0); skinHigh = 0.0; skinRough = 0.6; skinMetal = 0.0;
        vec3 at = vSkinP; vec3 side = abs(normalize(vSkinN));
        vec2 weaveAt = side.y > max(side.x, side.z) ? at.xz : side.x > side.z ? at.zy : at.xy;
        float grime = kind == 0 ? 0.0 : sn(at * 90.0);
        if (kind == 0) { readSkin(saturate(dot(normalize(vNormal), normalize(vViewPosition)))); }
        else if (kind == 1) { skinColor = trimColor * (0.75 + grime * 0.3); skinRough = 0.36 + grime * 0.14; skinMetal = 0.75; }
        else if (kind == 2) { skinColor = vec3(0.03, 0.027, 0.035) + grime * 0.014; skinRough = 0.6; }
        else if (kind == 8 || kind == 9) {
          float size = kind == 9 ? 1450.0 : 1050.0;
          vec2 t = weaveAt * size; float far = smoothstep(0.5, 1.6, max(fwidth(t.x), fwidth(t.y)));
          float weave = kind == 9 ? 0.5 + 0.5 * sin((t.x + t.y) * 1.0) * sin((t.x - t.y) * 0.5) : 0.5 + 0.5 * sin(t.x) * sin(t.y);
          weave = mix(weave, 0.5, far);
          skinColor = vTone * (0.62 + 0.3 * weave + 0.26 * grime); skinRough = 0.82 + 0.12 * weave; skinHigh = weave * 0.5 + grime * 0.35;
          if (kind == 9 && vSeam.y < 0.03) {
            float line = abs(vSeam.x + 0.0012); float wide = fwidth(vSeam.x);
            float groove = 1.0 - smoothstep(0.0004, 0.0009 + wide, line);
            float thread = step(0.38, fract(vSeam.y * 420.0)) * (smoothstep(0.0011, 0.0015, line) - smoothstep(0.0019, 0.0023 + wide, line));
            skinColor = mix(skinColor, vTone * 0.18, groove * 0.85); skinColor = mix(skinColor, vTone * 1.9 + 0.09, thread * 0.55 * (1.0 - far)); skinHigh -= groove * 0.9;
          }
        }
        else if (kind == 10) {
          vec3 d = abs(fract(at * 330.0 + 0.35 * sin(at.yzx * 260.0)) - 0.5); float dimple = mix(smoothstep(0.5, 0.36, max(d.x, max(d.y, d.z))), 0.8, smoothstep(0.25, 0.9, length(fwidth(at)) * 330.0));
          skinColor = vTone * (0.6 + 0.35 * dimple + 0.25 * grime); skinRough = 0.5 + 0.18 * grime; skinHigh = dimple * 0.55;
        }
        else if (kind == 11) {
          float hair = mix(sn(vec3(at.x * 900.0, at.y * 900.0, at.z * 130.0)) * 0.6 + sn(vec3(at.x * 1900.0, at.y * 1900.0, at.z * 260.0)) * 0.4, 0.5, smoothstep(0.4, 1.4, length(fwidth(at)) * 900.0));
          skinColor = vTone * (0.5 + 0.85 * hair) * (0.85 + 0.35 * sn(at * 38.0)); skinRough = 0.95; skinHigh = hair;
        }
        else if (kind == 12) {
          /* Obsidian with lava in the cracks. A crack runs where the two nearest stones are equally far away. */
          vec3 stone = cells(at * 34.0 + sn(at * 18.0) * 0.5); float crackAt = stone.y - stone.x; float who = stone.z;
          float hot = smoothstep(0.35, 0.6, sn(at * 26.0)); float soft = fwidth(crackAt); float glowing = (1.0 - smoothstep(0.02, 0.1 + soft, crackAt)) * (0.3 + 0.7 * hot);
          skinColor = mix(vec3(0.012, 0.01, 0.015), vec3(0.05, 0.042, 0.062), who) * (0.8 + 0.5 * grime); skinRough = 0.3 + 0.25 * grime; skinHigh = smoothstep(0.0, 0.2, crackAt) + who * 0.4;
          skinGlow = mix(vec3(1.0, 0.075, 0.008), vec3(1.0, 0.5, 0.1), glowing) * glowing * (1.7 + 0.5 * sin(skinTime * 1.7 - at.z * 22.0));
        }
        else { skinColor = vTone * (kind == 5 ? 0.82 + 0.22 * grime : 0.95 + 0.06 * grime); skinRough = kind == 5 ? 0.24 + 0.16 * grime : 0.3; skinMetal = kind == 5 ? 1.0 : 0.0; }
        diffuseColor.rgb = skinColor;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(skinRough, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skinMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (kind != 0) skinHigh *= 0.16;\nnormal = skinBump(normal, -vViewPosition);')
      .replace('#include <emissivemap_fragment>', `
        if (kind == 3) totalEmissiveRadiance += lightColor * 2.4;
        if (kind == 7) totalEmissiveRadiance += vTone * 1.5;
        totalEmissiveRadiance += skinGlow;
        float sheen = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0) * (kind == 8 || kind == 9 || kind == 11 ? 0.3 : 0.12);
        totalEmissiveRadiance += (skinColor * 0.6 + 0.02) * sheen;`);
  };
  material.customProgramCacheKey = () => 'arm';
  return material;
}

const shapes = new Map();
function shapeOf(side, outfit) {
  const key = `${side}${outfit}`;
  if (!shapes.has(key)) shapes.set(key, buildArm(side, outfit));
  return shapes.get(key);
}

const V = Array.from({ length: 8 }, () => new THREE.Vector3());
const Q = Array.from({ length: 4 }, () => new THREE.Quaternion());
const basis = new THREE.Matrix4();
const one = new THREE.Vector3(1, 1, 1);
const xAxis = new THREE.Vector3(1, 0, 0);

export class Arm {
  constructor(side) {
    this.side = side;
    this.rest = restBones(side);
    this.locals = this.rest.slice(0, 25).map((m, i) => {
      const local = PARENT[i] < 0 ? m.clone() : this.rest[PARENT[i]].clone().invert().multiply(m);
      const at = new THREE.Vector3();
      const turn = new THREE.Quaternion();
      local.decompose(at, turn, new THREE.Vector3());
      return { at, turn };
    });
    this.bones = this.rest.map(() => Object.assign(new THREE.Bone(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false }));
    this.uniforms = Object.assign(skinUniforms(), { trimColor: { value: new THREE.Color(0x4d3c63) }, lightColor: { value: new THREE.Color(0x7fd4ff) } });
    setSkin(this.uniforms, { shell: 0xf4eee2 }, 2.2);
    this.mesh = new THREE.SkinnedMesh(shapeOf(side, 'astro'), armMaterial(this.uniforms));
    this.mesh.bind(new THREE.Skeleton(this.bones, this.rest.map((m) => m.clone().invert())), new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.bindMode = THREE.DetachedBindMode;
    this.curls = new Float32Array(16);
    this.world = this.rest.map((m) => m.clone());
  }

  wear(outfit, look) {
    this.mesh.geometry = shapeOf(this.side, outfit in SLEEVES ? outfit : 'astro');
    setSkin(this.uniforms, look, 2.2);
    this.uniforms.trimColor.value.setHex(look.trim);
  }

  pose(wrist, turn, curls, elbowAt, shoulderAt) {
    const { world, locals, side } = this;
    world[0].compose(wrist, turn, one);
    for (let i = 1; i < 25; i += 1) {
      const { at, turn: rest } = locals[i];
      const q = Q[0].copy(rest);
      const finger = i < 5 ? 0 : Math.floor((i - 5) / 5) + 1;
      const knuckle = i < 5 ? i - 1 : (i - 5) % 5 - 1;
      if (knuckle >= 0 && knuckle < 3) q.multiply(Q[1].setFromAxisAngle(xAxis, -curls[finger * 3 + knuckle]));
      if (i === 1 && curls[15]) q.premultiply(Q[1].setFromAxisAngle(V[0].set(0, 0, 1), curls[15] * side));
      world[i].compose(at, q, one).premultiply(world[PARENT[i]]);
    }
    const back = V[1].subVectors(elbowAt, wrist).normalize();
    const up = V[2].set(0, 1, 0).applyQuaternion(turn);
    const x = V[3].crossVectors(up, back).normalize();
    up.crossVectors(back, x);
    world[ELBOW].compose(wrist, Q[2].setFromRotationMatrix(basis.makeBasis(x, up, back)), one);
    const higher = V[4].subVectors(shoulderAt, elbowAt).normalize();
    x.crossVectors(up, higher).normalize();
    up.crossVectors(higher, x);
    world[SHOULDER].compose(elbowAt, Q[2].setFromRotationMatrix(basis.makeBasis(x, up, higher)), one);
    this.bones.forEach((bone, i) => bone.matrixWorld.copy(world[i]));
  }
}

export function reachElbow(wrist, shoulder, pole, joint) {
  const way = V[5].subVectors(wrist, shoulder);
  const far = Math.min(FORE + UPPER - 0.004, Math.max(0.06, way.length()));
  way.normalize();
  const along = (UPPER * UPPER - FORE * FORE + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
  const side = V[6].copy(pole).addScaledVector(way, -pole.dot(way)).normalize();
  return joint.copy(shoulder).addScaledVector(way, along).addScaledVector(side, out);
}
