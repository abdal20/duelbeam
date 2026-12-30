import * as THREE from 'three';
import { surface, Shape, AIR } from './surfaces.js';
import { CUTS, OPENINGS, CRANES, TIDE, LIGHT, flights } from './harbor-map.js';

const matrix = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

/* Material kinds: which surface, which tint, and a light edge if any. Kinds that are missing here are drawn by their own code below. */
export const HARBOR_KINDS = {
  shed: ['container', 0x4f7484, 0], shedroof: ['container', 0x54636b, 0], depot: ['block', 0x9fb0b4, 0], depotroof: ['slab', 0x7d888c, 0], office: ['panel', 0xb4c2c4, 0], inside: ['panel', 0xcfd6d4, 0], officeroof: ['slab', 0x8b9698, 0],
  tower: ['panel', 0x8fa3ab, 0], towerroof: ['panel', 0x4c5a62, 0x5dffa0], base: ['slab', 0x96a1a4, 0xff6fb5], curb: ['slab', 0xa4adae, 0], step: ['grate', 0xa9b4b8, 0], gang: ['grate', 0xc9b684, 0], grate: ['grate', 0xb3bec2, 0], deck: ['grate', 0xa3aeb4, 0x7fd4ff],
  post: ['panel', 0x56656d, 0], leg: ['panel', 0xd0562f, 0], mast: ['panel', 0xc98f35, 0], hut: ['planks', 0x5f7d86, 0], hutroof: ['container', 0x7a4030, 0], planks: ['planks', 0x86725f, 0], pile: ['planks', 0x5b4c40, 0], concrete: ['slab', 0x7f8a8c, 0], vault: ['slab', 0x747f80, 0],
  hull: ['panel', 0x38505f, 0], shipdeck: ['panel', 0x6d4a42, 0], cabin: ['panel', 0xd5dad8, 0], cabinroof: ['panel', 0x9aa5a8, 0], crate: ['crate', 0xffc78f, 0], shell: ['container', 0x2f86a4, 0],
  lime: ['container', 0x7fae2a, 0], pink: ['container', 0xd0528f, 0], orange: ['container', 0xe0702c, 0], blue: ['container', 0x2f86c9, 0],
};
/* Floodlights in the yard: x, z and which way the arm points. */
export const HARBOR_LAMPS = [[-29, -40.4, 0], [-3, -40.4, 0], [25, -40.4, 0], [40.4, -28, -Math.PI / 2], [40.4, -6, -Math.PI / 2], [40.4, 17, -Math.PI / 2], [-40.4, -26, Math.PI / 2], [-40.4, 2, Math.PI / 2], [-40.4, 32, Math.PI / 2], [-24.6, -3.8, Math.PI / 2], [13.6, -9.4, 0.8], [-6.8, 17.2, -1.2], [22.4, 17.2, 1], [-23.9, 20.9, 0.9]];
export const harborSpots = () => [
  ...[[-24.7, -13, 0xffb45e, 5], [-10.4, -21, 0xffb45e, 4.6], [18.6, -19.4, 0xffa04a, 5], [30.4, -19.4, 0xffa04a, 5], [-25.6, -6, 0xffd08a, 3.6], [-25.6, 10.8, 0xffd08a, 3.6], [29.8, 2.6, 0x7fd4ff, 4], [29.8, -6.4, 0x7fd4ff, 4], [-19.2, 5.7, 0x5dffa0, 4], [0, 8, 0xff6fb5, 4.6], [-12, -1, 0xff6fb5, 4], [12, -1, 0xff6fb5, 4], [4.4, 21, 0x7fd4ff, 5], [-15, 21.6, 0xffb45e, 5], [12, 21.8, 0xffb45e, 5], [-33, 32, 0xffd08a, 5], [36, 30, 0xffd08a, 6]].map(([x, z, c, r]) => [x, z, r, c, 0.62]),
];
/* Where the yard has holes: ramps, the drain, the slipway and the harbor basin. */
const OPEN = [[-19, -15.6, -32, -24], [22.6, 26, -33, -25], [-2, 1.4, 14, 24], [24, 29.5, 14, 24], [-30, 60, 24, 60]];
const SIGNS = ['CARGO HALL 4', 'GARAGE', 'HARBOR CONTROL', 'PORT OFFICE', 'CUSTOMS', 'PIER 7', 'LOADING', 'BEAM LINES'];

function signBoard() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1024, 1024];
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#04090b';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  SIGNS.forEach((words, i) => {
    const y = i * 128 + 64;
    const color = ['#ffb45e', '#ff7a4a', '#7fd4ff', '#ffe2a8', '#5dffa0', '#7fd4ff', '#ff6fb5', '#d8ff3e'][i];
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 5;
    ctx.strokeRect(14, y - 50, 996, 100);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.font = 'italic 800 78px Barlow, "Arial Narrow", sans-serif';
    ctx.fillText(words, 512, y + 4, 940);
    ctx.shadowBlur = 0;
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function hallMap(map) {
  const size = 256;
  const wide = map.half * 2 + 8;
  const data = new Float32Array(size * size);
  const pixel = (v) => ((v + wide / 2) / wide) * size;
  map.rooms.forEach(([x0, x1, z0, z1], n) => {
    for (let z = Math.floor(pixel(z0)); z <= pixel(z1); z += 1) for (let x = Math.floor(pixel(x0)); x <= pixel(x1); x += 1) if (n !== 4 || !data[z * size + x]) data[z * size + x] = n + 1;
  });
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

export function harborFloor({ group, half, preset, dress, shared, theme }) {
  const edge = half + 1.2;
  const xs = [...new Set([-edge, edge, -30, ...OPEN.flatMap((o) => [o[0], o[1]])])].filter((v) => Math.abs(v) <= edge).sort((a, b) => a - b);
  const zs = [...new Set([-edge, edge, 16.6, ...OPEN.flatMap((o) => [o[2], o[3]])])].filter((v) => Math.abs(v) <= edge).sort((a, b) => a - b);
  const shapes = { asphalt: new Shape(), slab: new Shape() };
  for (let i = 0; i < xs.length - 1; i += 1) for (let k = 0; k < zs.length - 1; k += 1) {
    const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[k], zs[k + 1]];
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    if (OPEN.some((o) => cx > o[0] && cx < o[1] && cz > o[2] && cz < o[3])) continue;
    const shape = cz > 16.6 ? shapes.slab : shapes.asphalt;
    shape.tint.set(cz > 16.6 ? 0x8d9aa0 : 0x9fabb2);
    const c = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([x, z]) => shape.point(x, 0, z, 0, 1, 0, x / 4, z / 4));
    shape.index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  }
  for (const [name, shape] of Object.entries(shapes)) {
    const skin = surface(name, preset.texture, preset.anisotropy);
    const mesh = new THREE.Mesh(shape.build(), dress(new THREE.MeshStandardMaterial({ map: skin.color, normalMap: skin.normal, roughnessMap: skin.packed, metalness: 0, roughness: theme.floor.rough, vertexColors: true }), shared, { ground: true, wet: 1, deep: 0.03, steps: preset.deep, halls: true }));
    mesh.receiveShadow = true;
    mesh.layers.set(1);
    group.add(mesh);
  }
}

export function buildHarbor({ map, group, put, strips, material, shared, preset, random, glows, moving, Flock, thinAir, neon, additive, steel, lamps }) {
  const { half } = map;
  const rich = preset.detail > 0.5;
  const bar = (x, y, z, w, h, d, tint, extra) => put('trim', { x, y, z, w, h, d, bevel: 0.015, tint, ...extra });
  const light = (x, y, z, w, h, d, tint = 0xffc27a, power = 2) => strips.box({ x, y, z, w, h, d, bevel: 0.005, tint, power });

  /* Floors below the yard and inside the buildings */
  const floors = { slab: new Shape(), tiles: new Shape(), panel: new Shape(), planks: new Shape() };
  const plate = (into, x0, x1, z0, z1, y0, y1 = y0, tint = 0xffffff, tile = 2.4) => {
    into.tint.set(tint);
    const n = new THREE.Vector3(0, 1, -(y1 - y0) / (z1 - z0)).normalize();
    const ids = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([x, z]) => into.point(x, z === z0 ? y0 : y1, z, n.x, n.y, n.z, x / tile, z / tile));
    into.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  };
  for (const c of CUTS) plate(floors.slab, c.x0, c.x1, c.z0, c.z1, c.a ?? map.low, c.b ?? c.a ?? map.low, c.water ? 0x4d5a55 : 0x7f8b8d);
  const bottoms = [0, 0, 0, 0, 5.4, 0, 2.4, -0.5];
  map.rooms.forEach(([x0, x1, z0, z1, kind], n) => {
    const into = floors[kind === 'steel' ? 'panel' : kind];
    const tint = { slab: 0x8f9a9c, tiles: 0xa9b8ba, steel: 0x66757d }[kind];
    const holes = OPEN.slice(0, 4).filter((o) => o[0] < x1 && o[1] > x0 && o[2] < z1 && o[3] > z0);
    const y = bottoms[n] + 0.012;
    if (!holes.length) return plate(into, x0 + 0.1, x1 - 0.1, z0 + 0.1, z1 - 0.1, y, y, tint);
    const [hx0, hx1, hz0, hz1] = holes[0];
    for (const [a, b, c, d] of [[x0, hx0, z0, z1], [hx1, x1, z0, z1], [hx0, hx1, z0, hz0], [hx0, hx1, hz1, z1]]) plate(into, a, b, c, d, y, y, tint);
    return undefined;
  });
  for (const [name, s] of Object.entries(floors)) {
    if (s.empty) continue;
    const mesh = new THREE.Mesh(s.build(), material(name, name === 'panel' ? {} : { metalness: 0, metalnessMap: null, roughness: name === 'tiles' ? 0.75 : 1 }));
    mesh.receiveShadow = true;
    mesh.layers.set(1);
    group.add(mesh);
  }
  /* Painted lines on the ground */
  const paint = new Shape();
  const line = (x0, x1, z0, z1, tint = 0xcfae42) => { paint.tint.set(tint); const ids = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([x, z]) => paint.point(x, 0.014, z, 0, 1, 0, x / 2, z / 2)); paint.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]); };
  const dashes = (axis, at, a, b, tint) => { for (let p = a; p < b; p += 2.4) { if (axis === 'x') line(p, Math.min(b, p + 1.4), at - 0.07, at + 0.07, tint); else line(at - 0.07, at + 0.07, p, Math.min(b, p + 1.4), tint); } };
  dashes('x', -14.4 + 1.6, -10, 38, 0xb9c4c4); dashes('z', 12.6, -20, 13, 0xb9c4c4); dashes('z', -25.4, -13, 20, 0xb9c4c4); dashes('x', 18, -22, -3, 0xb9c4c4);
  for (const x of [-9.95, 9.95]) line(x - 0.06, x + 0.06, -7.9, 5.9); for (const z of [-7.95, 5.95]) line(-9.95, 9.95, z - 0.06, z + 0.06);
  for (const [a, b] of [[-29.5, -2.4], [1.9, 23.6], [30, 31.4]]) for (let x = a; x < b - 0.5; x += 1) line(x, x + 0.5, 23.3, 23.58);
  for (const [x0, x1] of [[16.2, 21], [28, 32.8], [-27.4, -22]]) { const z = x0 < 0 ? -14.6 : -20.7; for (let x = x0; x < x1 - 0.3; x += 0.8) line(x, x + 0.4, z, z + 0.5); }
  for (const z of [8.4, 11, 13.6]) line(33.4, 38.6, z - 0.05, z + 0.05, 0xb9c4c4);
  const painted = new THREE.Mesh(paint.build(), thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, transparent: true, opacity: 0.72, alphaMap: surface('slab', 256, 4).packed, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 0.6 }), shared));
  painted.layers.set(1);
  painted.renderOrder = 1;
  painted.receiveShadow = true;
  group.add(painted);

  /* The edge of the harbor: walls and rails on land, a floating line of buoys on the water */
  const side = (x, z, w, d) => {
    put('block', { x, z, y: -2.6, w, h: 3.35, d, tint: 0x7d8b92, tile: 2.4, bevel: 0.05 });
    const alongX = w > d;
    const long = alongX ? w : d;
    for (const y of [0.98, 1.22]) bar(x, y, z, alongX ? w : 0.05, 0.05, alongX ? 0.05 : d, 0xd8c25a);
    for (let p = -long / 2 + 0.6; p <= long / 2; p += 3) bar(x + (alongX ? p : 0), 0.7, z + (alongX ? 0 : p), 0.07, 0.58, 0.07, 0xd8c25a);
    light(x - (alongX ? 0 : Math.sign(x) * 0.36), 0.6, z - (alongX ? Math.sign(z) * 0.36 : 0), alongX ? w : 0.03, 0.04, alongX ? 0.03 : d, 0x5dffa0, 0.7);
  };
  side(0, -half - 0.55, half * 2 + 1.8, 0.7); side(-half - 0.55, 0, 0.7, half * 2 + 1.8); side(half + 0.55, -8.2, 0.7, 64.6); side(-35.4, half + 0.55, 10.9, 0.7);
  const floats = [];
  for (let x = -29; x <= half; x += 1.9) if (x > 24 || x < -28.4) floats.push([x, half + 0.5]);
  for (let z = 25; z <= half; z += 1.9) floats.push([half + 0.6, z]);
  const drum = new Shape().add(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 12).rotateZ(Math.PI / 2), undefined, 0xe0702c).add(new THREE.CylinderGeometry(0.31, 0.31, 0.3, 12).rotateZ(Math.PI / 2), undefined, 0xf1ece0);
  const line_ = new Flock(drum.build(), thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), shared), floats.length);
  group.add(line_.mesh);
  moving.push((time) => floats.forEach(([x, z], i) => line_.set(i, x, TIDE + 0.12 + Math.sin(time * 1.1 + i * 0.7) * 0.1, z, 1, x > half ? Math.PI / 2 : 0, 0, Math.sin(time * 0.9 + i) * 0.08)));

  /* Yard lamps */
  for (const [x, z, turn] of lamps) {
    const [ix, iz] = [Math.sin(turn), Math.cos(turn)];
    steel(new THREE.CylinderGeometry(0.06, 0.1, 5.5, 10), matrix(x, 2.75, z), 0x4d5a62);
    steel(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8).rotateX(Math.PI / 2), matrix(x + ix * 0.75, 5.5, z + iz * 0.75, 1, 1, 1, turn), 0x4d5a62);
    bar(x + ix * 1.5, 5.4, z + iz * 1.5, 0.42, 0.12, 0.42, 0x3a444a, { turn });
    strips.box({ x: x + ix * 1.5, z: z + iz * 1.5, y: 5.37, w: 0.32, h: 0.035, d: 0.32, bevel: 0.005, tint: 0xffc890, power: 2, turn });
  }

  /* Frames around every door and window, with a lamp above each door */
  for (const { axis, line: l, a, b, sill, head, thick, door } of OPENINGS) {
    const t = thick + 0.12;
    const along = (p, y, long, high, tint, deep = t) => bar(axis === 'x' ? p : l, y, axis === 'x' ? l : p, axis === 'x' ? long : deep, high, axis === 'x' ? deep : long, tint);
    const tint = door ? 0xc08a34 : 0x44525a;
    along(a, sill, 0.12, head - sill, tint); along(b, sill, 0.12, head - sill, tint); along((a + b) / 2, head - 0.06, b - a + 0.12, 0.12, tint);
    if (!door) { along((a + b) / 2, sill - 0.05, b - a + 0.12, 0.1, tint, t + 0.1); along((a + b) / 2, sill, 0.05, head - sill, tint, 0.06); along((a + b) / 2, (sill + head) / 2, b - a, 0.04, tint, 0.06); continue; }
    if (head > 4.9 && head < 5.2) continue;
    for (const s of [-1, 1]) {
      const [x, z] = axis === 'x' ? [(a + b) / 2, l + s * (thick / 2 + 0.12)] : [l + s * (thick / 2 + 0.12), (a + b) / 2];
      bar(x, head + 0.14, z, axis === 'x' ? 0.6 : 0.2, 0.13, axis === 'x' ? 0.2 : 0.6, 0x2f383e);
      light(x, head + 0.11, z, axis === 'x' ? 0.5 : 0.13, 0.03, axis === 'x' ? 0.13 : 0.5, 0xffc27a, 2.6);
      if (s > 0) glows.add(x, head + 0.08, z, 0xffa858, 1.7, 0.35);
    }
  }
  /* Ceiling lamps, on the same grid that the light inside is worked out from */
  map.rooms.forEach(([x0, x1, z0, z1, , , top], n) => {
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const warm = map.warm[n];
    for (let i = -3; i <= 3; i += 1) for (let k = -3; k <= 3; k += 1) {
      const [x, z] = [cx + i * 5, cz + k * 5];
      if (x < x0 + 0.8 || x > x1 - 0.8 || z < z0 + 0.6 || z > z1 - 0.6) continue;
      if (n === 7 && x > -9.2 && x < 1.2 && z > 32.8 && z < 37.2) continue;
      if (n === 0 && x > -26.2 && x < -22.8 && z > -26.6 && z < -23.2) continue;
      bar(x, top - 0.16, z, 1.5, 0.1, 0.3, 0x39424a);
      light(x, top - 0.2, z, 1.3, 0.04, 0.17, warm ? 0xffb45e : 0xaee4ff, 1.9);
    }
  });
  const tunnel = (x, z, turned) => { bar(x, -0.64, z, turned ? 0.24 : 1.2, 0.13, turned ? 1.2 : 0.24, 0x343d42); light(x, -0.68, z, turned ? 0.13 : 1, 0.05, turned ? 1 : 0.13, Math.floor((x + z) * 0.0833 * 2 + 0.6) % 2 ? 0x8dffc0 : 0xffb070, 2.2); };
  for (let x = -12; x <= 18; x += 6) tunnel(x, -12.1);
  for (const [x, a, b] of [[-17.3, -23, -14], [24.3, -23, -14], [-0.3, -9, 13]]) for (let z = -30 + 0.6; z < b; z += 6) if (z > a) tunnel(x, z, true);
  tunnel(-6.5, -17.4, true);

  /* Pipes, ribs and trusses */
  const pipe = (from, to, r, tint) => {
    const [p, q] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = q.clone().sub(p);
    const m = new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), new THREE.Vector3(1, 1, 1));
    steel(new THREE.CylinderGeometry(r, r, way.length(), 10), m, tint);
  };
  pipe([-15, -0.85, -10.62], [22, -0.85, -10.62], 0.1, 0x9a5a34); pipe([-15, -1.15, -10.58], [22, -1.15, -10.58], 0.06, 0x7f8d92); pipe([-2.6, -0.85, -13.6], [22, -0.85, -13.6], 0.13, 0x4a6b62); pipe([1.2, -0.85, -10], [1.2, -0.85, 13.6], 0.09, 0x9a5a34); pipe([-18.8, -0.85, -23], [-18.8, -0.85, -14], 0.1, 0x4a6b62);
  for (let x = -14; x < 22; x += 3) for (const z of [-10.48, -13.72]) if (!(x > -2.4 && x < 1.8 && z > -11) && !(x > -10.4 && x < -2.6 && z < -13)) bar(x, map.low, z, 0.24, 2.72, 0.14, 0x5d696d);
  for (let z = -8; z < 13; z += 3) for (const x of [-1.92, 1.32]) bar(x, map.low, z, 0.14, 2.72, 0.24, 0x5d696d);
  for (let x = -33; x < -13; x += 4) { bar(x, 4.66, -25, 0.2, 0.34, 19.2, 0x3c4a50); }
  for (const z of [-31.4, -28.4, -20, -16.6]) bar(-24, 4.5, z, 23.4, 0.16, 0.16, 0x46565d);
  for (let x = 16.6; x < 35; x += 4.5) bar(x, 3.62, -28.5, 0.22, 0.34, 14, 0x4a565a);
  for (let x = -35; x < -12; x += 2.9) for (const [z, s] of [[-15.2, 1], [-34.8, -1]]) if (!OPENINGS.some((o) => o.axis === 'x' && o.line === z && x > o.a - 0.3 && x < o.b + 0.3)) bar(x, 0, z + s * 0.26, 0.26, 5.1, 0.16, 0x3f5964);
  for (let z = -33; z < -16; z += 2.9) for (const [x, s] of [[-12.2, 1], [-35.8, -1]]) if (!OPENINGS.some((o) => o.axis === 'z' && o.line === x && z > o.a - 0.3 && z < o.b + 0.3)) bar(x + s * 0.26, 0, z, 0.16, 5.1, 0.26, 0x3f5964);
  for (const [x0, x1, z0, z1, y, tint] of [[-36.2, -11.8, -35.2, -14.8, 5.12, 0xd8862e], [13.6, 36.4, -36.2, -20.8, 4.02, 0x2f86a4], [-38.1, -26.9, -10.3, -0.2, 3.02, 0x3a9a78], [-38.1, -26.9, 6.7, 15.3, 3.02, 0xb84a78]]) {
    for (const z of [z0, z1]) bar((x0 + x1) / 2, y, z, x1 - x0 + 0.1, 0.26, 0.1, tint);
    for (const x of [x0, x1]) bar(x, y, (z0 + z1) / 2, 0.1, 0.26, z1 - z0 + 0.1, tint);
  }
  for (const [x, z, y, w] of [[-31, -18, 5.4, 1.8], [-16.4, -31, 5.4, 1.8], [-30.4, -30.6, 5.4, 1.5], [19.4, -33.4, 4.3, 1.8], [32.6, -22.8, 4.3, 1.5], [-29, -8.4, 3.3, 1.3], [-29.4, 13.4, 3.3, 1.3], [27.6, -1, 8.4, 1.2]]) {
    bar(x, y, z, w, 0.72, w * 0.8, 0x7c8b92);
    for (let i = 0; i < 5; i += 1) bar(x, y + 0.12 + i * 0.12, z + w * 0.41, w * 0.8, 0.05, 0.04, 0x222b30);
    steel(new THREE.TorusGeometry(w * 0.27, 0.03, 6, 22).rotateX(Math.PI / 2), matrix(x, y + 0.74, z), 0x39444a);
  }

  /* Everything whose box is only its outline: rails, machines, furniture, vehicles */
  const inBox = (b, fx, fy, fz, fw, fh, fd, tint, name = 'panel', extra = {}) => put(name, { x: b.x + fx * b.w, z: b.z + fz * b.d, y: b.y + fy * b.h, w: Math.max(0.03, fw * b.w), h: Math.max(0.03, fh * b.h), d: Math.max(0.03, fd * b.d), bevel: 0.03, tint, ...extra });
  const screen = (x, y, z, turn, tint = 0x4fd6ff) => {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    bar(x, y, z, 0.12, 0.18, 0.12, 0x20262b);
    bar(x, y + 0.15, z, 0.07 + Math.abs(c) * 0.62, 0.4, 0.07 + Math.abs(s) * 0.62, 0x20262b);
    for (let i = 0; i < 4; i += 1) light(x + s * 0.042, y + 0.21 + i * 0.075, z + c * 0.042, 0.01 + Math.abs(c) * (0.2 + ((i * 7) % 5) * 0.06), 0.022, 0.01 + Math.abs(s) * (0.2 + ((i * 7) % 5) * 0.06), i % 3 ? tint : 0xffb45e, 1.2);
  };
  const wheel = (x, y, z, r, wide, alongX) => steel(new THREE.CylinderGeometry(r, r, wide, 18).rotateZ(alongX ? 0 : Math.PI / 2).rotateX(alongX ? Math.PI / 2 : 0), matrix(x, y, z), 0x1b2023).add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, wide + 0.03, 12).rotateZ(alongX ? 0 : Math.PI / 2).rotateX(alongX ? Math.PI / 2 : 0), matrix(x, y, z), 0x8a959a);
  for (const b of map.still ?? map.boxes) {
    const long = b.w > b.d;
    if (b.kind === 'rail') {
      const run = long ? b.w : b.d;
      for (const [y, t] of [[0.9, 0.05], [0.5, 0.035]]) bar(b.x, b.y + y, b.z, long ? b.w : t, t, long ? t : b.d, 0xd8b23e);
      bar(b.x, b.y, b.z, long ? b.w : 0.03, 0.1, long ? 0.03 : b.d, 0x5a666c);
      const count = Math.max(1, Math.round(run / 1.6));
      for (let i = 0; i <= count; i += 1) bar(b.x + (long ? (i / count - 0.5) * (b.w - 0.05) : 0), b.y, b.z + (long ? 0 : (i / count - 0.5) * (b.d - 0.05)), 0.05, 0.92, 0.05, 0xd8b23e);
    } else if (b.kind === 'rack') {
      const levels = Math.max(2, Math.round(b.h / 1.1));
      for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) bar(b.x + (long ? sz * (b.w / 2 - 0.06) : sx * (b.w / 2 - 0.06)), b.y, b.z + (long ? sx * (b.d / 2 - 0.06) : sz * (b.d / 2 - 0.06)), 0.1, b.h, 0.1, 0x2f6f9c);
      for (let l = 0; l < levels; l += 1) {
        const y = b.y + 0.08 + (l * (b.h - 0.1)) / levels;
        bar(b.x, y, b.z, b.w, 0.08, b.d, 0xd87a2e);
        const run = long ? b.w : b.d;
        for (let p = -run / 2 + 0.6; p < run / 2 - 0.4; p += 0.95 + random() * 0.3) if (random() > 0.14) { const s = 0.5 + random() * 0.28; put(random() > 0.45 ? 'crate' : 'panel', { x: b.x + (long ? p : (random() - 0.5) * 0.1), z: b.z + (long ? (random() - 0.5) * 0.1 : p), y: y + 0.08, w: long ? s : b.w * 0.8, h: 0.4 + random() * 0.4, d: long ? b.d * 0.8 : s, uv: 'face', tint: [0xffc78f, 0x5a8aa4, 0xc46a4a, 0x8a9a5a][Math.floor(random() * 4)], bevel: 0.02 }); }
      }
      bar(b.x, b.y + b.h - 0.05, b.z, b.w, 0.05, b.d, 0xd87a2e);
    } else if (b.kind === 'machine') {
      inBox(b, 0, 0, 0, 1, 0.12, 1, 0x343d42); inBox(b, -0.08, 0.12, 0, 0.8, 0.72, 0.9, 0x4d8a78); inBox(b, 0.36, 0.12, 0, 0.24, 0.52, 0.78, 0xc98f35); inBox(b, -0.08, 0.84, 0, 0.6, 0.1, 0.7, 0x343d42);
      for (let i = 0; i < 6; i += 1) for (const s of [-1, 1]) inBox(b, -0.3 + i * 0.07, 0.3, s * 0.455, 0.035, 0.36, 0.02, 0x1d2529);
      steel(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12), matrix(b.x - b.w * 0.3, b.y + b.h - 0.06, b.z), 0x3a3634);
      light(b.x + b.w * 0.1, b.y + b.h * 0.6, b.z + b.d * 0.456, 0.3, 0.05, 0.02, 0x5dffa0, 1.8); light(b.x + b.w * 0.1, b.y + b.h * 0.5, b.z + b.d * 0.456, 0.16, 0.05, 0.02, 0xff6a4a, 1.8);
    } else if (b.kind === 'panelbox' || b.kind === 'cabinet') {
      inBox(b, 0, 0, 0, 1, 1, 1, b.kind === 'cabinet' ? 0x7f8d8f : 0x5a6a70);
      for (const f of [0.3, 0.62, 0.94]) inBox(b, 0, f - 0.02, 0, 1.03, 0.02, 1.03, 0x2b3439);
      if (b.kind === 'panelbox') for (let i = 0; i < 6; i += 1) light(b.x - 0.4 + (i % 3) * 0.3, b.y + 1.2 + Math.floor(i / 3) * 0.24, b.z + b.d / 2 + 0.01, 0.1, 0.06, 0.02, [0x5dffa0, 0xffb45e, 0x4fd6ff][i % 3], 1.8);
    } else if (b.kind === 'desk') {
      inBox(b, 0, 0.88, 0, 1, 0.12, 1, 0x9a7a58, 'planks'); inBox(b, long ? -0.42 : 0, 0, long ? 0 : -0.42, long ? 0.1 : 0.9, 0.88, long ? 0.9 : 0.1, 0x4b575d); inBox(b, long ? 0.36 : 0, 0, long ? 0 : 0.36, long ? 0.26 : 0.9, 0.88, long ? 0.9 : 0.26, 0x4b575d);
      const turn = long ? (b.z > 0 ? Math.PI : 0) : b.x < -33 ? Math.PI / 2 : -Math.PI / 2;
      screen(b.x + (long ? 0.3 : 0), b.y + b.h, b.z + (long ? 0 : 0.3), turn); screen(b.x - (long ? 0.45 : 0), b.y + b.h, b.z - (long ? 0 : 0.45), turn, 0x5dffa0);
    } else if (b.kind === 'console') {
      inBox(b, 0, 0, 0, 1, 0.8, 1, 0x3b4950); inBox(b, 0, 0.8, 0, 1.02, 0.08, 1.04, 0x76858c);
      const run = long ? b.w : b.d;
      for (let p = -run / 2 + 0.4; p < run / 2 - 0.2; p += 0.55) { light(b.x + (long ? p : 0.1), b.y + b.h * 0.885, b.z + (long ? 0.12 : p), long ? 0.36 : 0.18, 0.02, long ? 0.18 : 0.36, [0x4fd6ff, 0x5dffa0, 0xffb45e][Math.round(p * 7) % 3 || 0] ?? 0x4fd6ff, 1); }
      if (b.y > 5) for (let p = -1.8; p <= 1.8; p += 0.9) screen(b.x + p, b.y + b.h * 0.88, b.z - 0.18, 0);
    } else if (b.kind === 'truck') {
      inBox(b, 0, 0.16, 0, 0.92, 0.14, 1, 0x2b3439); inBox(b, 0, 0.26, -0.13, 1, 0.74, 0.7, 0xb9c2bf); inBox(b, 0, 0.24, 0.36, 0.96, 0.62, 0.27, 0xd05a2c); inBox(b, 0, 0.52, 0.4, 0.99, 0.28, 0.2, 0x11191e);
      for (const s of [-1, 1]) { for (const f of [-0.32, -0.1, 0.34]) wheel(b.x + s * b.w * 0.44, 0.42, b.z + f * b.d, 0.42, 0.3, false); light(b.x + s * b.w * 0.34, b.y + b.h * 0.34, b.z + b.d * 0.5, 0.3, 0.12, 0.03, 0xffe2b0, 1.8); }
      light(b.x, b.y + b.h * 0.62, b.z - b.d * 0.13, b.w * 1.01, 0.06, b.d * 0.68, 0x4fd6ff, 0.5);
    } else if (b.kind === 'lifter') {
      inBox(b, 0, 0.12, 0.1, 0.9, 0.34, 0.62, 0xe0a52e); inBox(b, 0, 0.46, 0.3, 0.86, 0.2, 0.26, 0x2f383d);
      for (const sx of [-1, 1]) { for (const f of [-0.14, 0.32]) wheel(b.x + sx * b.w * 0.42, 0.24, b.z + f * b.d, 0.25, 0.2, false); for (const f of [-0.14, 0.34]) inBox(b, sx * 0.38, 0.42, f, 0.06, 0.55, 0.03, 0x2f383d); inBox(b, sx * 0.24, 0, -0.24, 0.08, 1, 0.05, 0x3a4449); inBox(b, sx * 0.24, 0.05, -0.38, 0.12, 0.03, 0.24, 0x8a959a); }
      inBox(b, 0, 0.94, 0.1, 0.88, 0.05, 0.52, 0x2f383d); light(b.x, b.y + b.h, b.z + 0.2, 0.16, 0.1, 0.16, 0xffa02e, 2);
    } else if (b.kind === 'reel') {
      for (const s of [-1, 1]) steel(new THREE.CylinderGeometry(b.h / 2, b.h / 2, 0.1, 26).rotateZ(Math.PI / 2), matrix(b.x + s * b.w * 0.42, b.y + b.h / 2, b.z), 0x9a7a52);
      steel(new THREE.CylinderGeometry(b.h * 0.38, b.h * 0.38, b.w * 0.82, 22).rotateZ(Math.PI / 2), matrix(b.x, b.y + b.h / 2, b.z), 0x23292c);
      for (let i = -3; i <= 3; i += 1) steel(new THREE.TorusGeometry(b.h * 0.385, 0.045, 6, 24).rotateY(Math.PI / 2), matrix(b.x + i * 0.16, b.y + b.h / 2, b.z), 0x30383c);
    } else if (b.kind === 'silo') {
      steel(new THREE.CylinderGeometry(b.w / 2, b.w / 2, b.h * 0.86, 28), matrix(b.x, b.y + b.h * 0.43, b.z), 0xa9b6b9); steel(new THREE.SphereGeometry(b.w / 2, 28, 8, 0, 7, 0, Math.PI / 2), matrix(b.x, b.y + b.h * 0.86, b.z, 1, 0.34, 1), 0xa9b6b9);
      for (const y of [0.3, 1.2, 2.1]) steel(new THREE.TorusGeometry(b.w / 2 + 0.01, 0.045, 6, 34).rotateX(Math.PI / 2), matrix(b.x, b.y + y, b.z), 0x4a6b62);
      light(b.x, b.y + 1.6, b.z + b.d / 2, 0.5, 0.1, 0.03, 0x5dffa0, 1.3); steel(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), matrix(b.x, b.y + b.h + 0.12, b.z), 0x4a565a);
    } else if (b.kind === 'nets') {
      put('planks', { ...b, tint: 0x6f5e4c, bevel: 0.04, h: b.h * 0.62 });
      for (let i = 0; i < 9; i += 1) steel(new THREE.IcosahedronGeometry(0.24 + random() * 0.16, 1), matrix(b.x + (random() - 0.5) * (b.w - 0.6), b.y + b.h * (0.66 + random() * 0.1), b.z + (random() - 0.5) * (b.d - 0.6), 1.3, 0.8, 1.2), [0x2f7a74, 0x3a5f86, 0xc46a3a][i % 3]);
      for (let i = 0; i < 4; i += 1) steel(new THREE.SphereGeometry(0.15, 12, 8), matrix(b.x + (random() - 0.5) * (b.w - 0.4), b.y + b.h * 0.86, b.z + (random() - 0.5) * (b.d - 0.4)), 0xe8762e);
    } else if (b.kind === 'winch') {
      inBox(b, 0, 0, 0, 1, 0.2, 1, 0x3a444a);
      steel(new THREE.CylinderGeometry(0.42, 0.42, b.w * 0.6, 20).rotateZ(Math.PI / 2), matrix(b.x, b.y + b.h * 0.56, b.z), 0x4c5355);
      for (const s of [-1, 1]) { steel(new THREE.CylinderGeometry(0.52, 0.52, 0.1, 22).rotateZ(Math.PI / 2), matrix(b.x + s * b.w * 0.32, b.y + b.h * 0.56, b.z), 0xc98f35); inBox(b, s * 0.43, 0.2, 0, 0.12, 0.7, 0.5, 0x5d8a94); }
    } else if (b.kind === 'stack') {
      steel(new THREE.CylinderGeometry(0.72, 0.95, b.h, 26), matrix(b.x, b.y + b.h / 2, b.z), 0xd5dad8); steel(new THREE.CylinderGeometry(0.82, 0.86, 0.5, 26), matrix(b.x, b.y + b.h * 0.72, b.z), 0xe0562c); steel(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 20), matrix(b.x, b.y + b.h + 0.02, b.z), 0x1b2023);
    } else if (b.kind === 'bollard') {
      steel(new THREE.CylinderGeometry(0.2, 0.26, 0.46, 16), matrix(b.x, 0.23, b.z), 0x2c3438); steel(new THREE.CylinderGeometry(0.29, 0.27, 0.14, 16), matrix(b.x, 0.52, b.z), 0x39444a);
      pipe([b.x, 0.36, b.z], [b.x + 1.4, 1.6, 30.1], 0.035, 0x8a7a5c);
    } else if (b.kind === 'belt') {
      inBox(b, 0, 0, 0, 1, 0.72, 0.96, 0x37434a);
      for (const s of [-1, 1]) { inBox(b, 0, 0.62, s * 0.48, 1, 0.36, 0.05, 0xd8a23e); light(b.x, 0.1, b.z + s * (b.d / 2 + 0.004), b.w * 0.98, 0.03, 0.02, 0x5dffa0, 0.9); }
    }
    if (b.kind === 'base') for (let x = -8.4; x < 9; x += 1.2) for (const z of [b.z - b.d / 2 - 0.01, b.z + b.d / 2 + 0.01]) bar(x, 0.62, z, 0.6, 0.12, 0.03, 0xcfa23e);
    if (b.kind === 'mast') for (let y = b.y + 0.4; y < b.y + b.h; y += 0.8) { light(b.x, y, b.z, b.w + 0.03, 0.05, b.d * 0.5, 0xff6fb5, 1.1); light(b.x, y + 0.4, b.z, b.w * 0.5, 0.05, b.d + 0.03, 0x4fd6ff, 1.1); }
    if (b.kind === 'pile') for (const y of [-0.9, -1.4]) steel(new THREE.TorusGeometry(0.3, 0.05, 6, 14).rotateX(Math.PI / 2), matrix(b.x, y, b.z), 0x30383c);
  }

  /* Beams that carry the stairs */
  for (const f of flights) for (const s of [-1, 1]) {
    if (f.high < 1.2) continue;
    const slope = Math.atan2(f.high, f.long);
    const off = s * (f.wide / 2 + 0.03);
    steel(new THREE.BoxGeometry(0.08, 0.28, Math.hypot(f.long, f.high) + 0.1), matrix(f.x + (f.dx * f.long) / 2 + f.dz * off, f.from + f.high / 2 - 0.04, f.z + (f.dz * f.long) / 2 + f.dx * off, 1, 1, 1, Math.atan2(f.dx, f.dz), -slope), 0x46545b);
  }

  /* The ship's outer skin, bow, anchor and markings */
  const hull = [[-28.3, 29.94], [17, 29.94], [24.4, 31.6], [29, 35.4], [24.4, 39.8], [17, 41.6], [-28.3, 41.6]];
  const skin = new Shape();
  const middle = [-2, 35.8];
  hull.forEach((p, i) => {
    const q = hull[(i + 1) % hull.length];
    const n = new THREE.Vector3(q[1] - p[1], 0.12, p[0] - q[0]).normalize();
    if (n.x * (p[0] + q[0] - 2 * middle[0]) + n.z * (p[1] + q[1] - 2 * middle[1]) < 0) n.set(-n.x, n.y, -n.z);
    const cuts = i === 0 ? [[-28.3, 3, -3, 2.62], [3, 5.6, 1.95, 2.62], [3, 5.6, -3, -0.5], [5.6, 17, -3, 2.62]] : [[0, 1, -3, 2.62]];
    for (const [a, b, y0, y1] of cuts) for (const [low, high, tint] of [[y0, Math.min(y1, -1.2), 0x7c2a26], [Math.max(y0, -1.2), y1, 0x27404e]]) {
      if (high <= low) continue;
      skin.tint.set(tint);
      const [p1, q1] = i === 0 ? [[a, p[1]], [b, p[1]]] : [p, q];
      const pull = (v, y) => [v[0] + (middle[0] - v[0]) * (i === 0 ? 0 : 0.02 * (2.62 - y)), v[1] + (middle[1] - v[1]) * (i === 0 ? 0 : 0.03 * (2.62 - y))];
      const long = Math.hypot(q1[0] - p1[0], q1[1] - p1[1]);
      const ids = [[p1, low, 0], [q1, low, long], [q1, high, long], [p1, high, 0]].map(([v, y, u]) => { const w = pull(v, y); return skin.point(w[0], y, w[1], n.x, n.y, n.z, u / 3, y / 3, 9); });
      skin.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3], ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
    }
    if (i) pipe([p[0], 2.66, p[1]], [q[0], 2.66, q[1]], 0.07, 0x6fd0ff);
  });
  const shell = new THREE.Mesh(skin.build(), material('panel'));
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell);
  light(-5, 1.5, 29.9, 45, 0.06, 0.04, 0x4fd6ff, 1.3);
  for (const [a, b] of [[[25.8, 33.2], [28.4, 35.2]], [[25.8, 38.6], [28.4, 35.6]]]) for (const y of [2.9, 3.3]) pipe([a[0], y, a[1]], [b[0], y, b[1]], 0.03, 0xd8b23e);
  /* Hatch edge and hold ladders */
  for (const [x, z, w, d] of [[-4, 33, 10.2, 0.14], [-4, 37, 10.2, 0.14], [-9, 35, 0.14, 4], [1, 35, 0.14, 4]]) { bar(x, 2.36, z, w, 0.06, d, 0xe0b23e); }
  for (let x = -15; x < 8; x += 2.6) bar(x, -0.5, 39.5, 0.2, 2.6, 0.2, 0x33444e);
  const radar = new THREE.Group();
  const dish = new Shape().box({ x: 0, y: 0, z: 0, w: 2.6, h: 0.26, d: 0.16, tint: 0xe6e2d8 }).add(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 12), matrix(0, -0.2, 0), 0x56656d);
  const metal = () => thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }), shared);
  const turning = [[-21.6, 8.1, 36], [29.6, 10.2, -2.2]].map(([x, y, z]) => { const mesh = new THREE.Mesh(dish.build(), metal()); mesh.position.set(x, y, z); radar.add(mesh); pipe([x, y - 2.7 + (x > 0 ? 0.9 : 0), z], [x, y - 0.3, z], 0.08, 0x56656d); return mesh; });
  group.add(radar);
  moving.push((time) => turning.forEach((m, i) => { m.rotation.y = time * (i ? 0.9 : -1.3); }));

  /* Signs */
  const signs = new Shape();
  const sign = (n, x, y, z, turn, wide) => {
    const high = wide / 8;
    const [rx, rz] = [Math.cos(turn), -Math.sin(turn)];
    const [nx, nz] = [Math.sin(turn), Math.cos(turn)];
    signs.tint.set(0xffffff);
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => signs.point(x + (rx * a * wide) / 2 + nx * 0.07, y + (b * high) / 2, z + (rz * a * wide) / 2 + nz * 0.07, nx, 0, nz, (a + 1) / 2, 1 - (n + (1 - b) / 2) / 8));
    signs.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    bar(x, y - high / 2 - 0.05, z, wide + 0.12, high + 0.1, 0.1, 0x171e22, { turn });
  };
  sign(0, -24.7, 4.35, -14.86, 0, 5.6); sign(0, -11.92, 4.3, -21, Math.PI / 2, 4.6); sign(1, 24.6, 3.66, -20.86, 0, 3.4); sign(1, 24.6, 2.4, -20.96, 0, 2.6); sign(2, 29.6, 7.95, 1.2, 0, 4.4); sign(2, 26.2, 7.95, -2.2, -Math.PI / 2, 4.4); sign(3, -26.96, 2.76, -6, Math.PI / 2, 2.6); sign(4, -26.96, 2.76, 10.8, Math.PI / 2, 2.6);
  sign(5, -37.5, 3.2, 35.2, Math.PI, 2.8); sign(6, 0.6, 4.4, 2.6, 0, 3.6); sign(6, 0.2, 4.4, -5.8, Math.PI, 3.6); sign(7, -18.96, 4.95, 33, Math.PI / 2, 2.4); sign(7, -8, 0.7, 29.88, Math.PI, 5);
  const board = signBoard();
  const lit = new THREE.Mesh(signs.build(), new THREE.MeshBasicMaterial({ map: board, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
  group.add(lit);

  /* Portal cranes: the trolley and its load move to and fro over the ship */
  for (const c of CRANES) {
    for (const s of [-1, 1]) { bar(c.x + s * 4.2, 8.6, c.z, 0.7, 0.6, 6, 0xd0562f); bar(c.x, 9, c.z + s * 2.6, 9.2, 0.7, 0.7, 0xd0562f); bar(c.x + s * 1.1, 9.7, c.z + 5, 0.45, 0.9, 30, 0xd0562f); bar(c.x + s * 4.2, 4.4, c.z, 0.4, 0.4, 5, 0xb84a28); }
    for (let z = c.z - 9; z < c.z + 20; z += 2.4) bar(c.x, 9.9, z, 2.2, 0.16, 0.16, 0xb84a28);
    pipe([c.x, 15, c.z], [c.x, 10.6, c.z + 19], 0.07, 0x343d42); pipe([c.x, 15, c.z], [c.x, 10.6, c.z - 9], 0.07, 0x343d42);
    for (const s of [-1, 1]) pipe([c.x + s * 1.1, 10.4, c.z], [c.x, 15.1, c.z], 0.16, 0xd0562f);
    bar(c.x + 2.6, 7.4, c.z - 2, 1.7, 1.7, 2, 0xd8dcd6); light(c.x + 2.6, 7.9, c.z - 0.98, 1.4, 0.7, 0.03, 0x9fdcff, 0.7);
  }
  const trolley = new Shape().box({ x: 0, y: 9.2, z: 0, w: 2.7, h: 0.5, d: 1.7, tint: 0x39444a });
  const load = new Shape().box({ x: 0, y: 0.24, z: 0, w: 2.4, h: 0.22, d: 5.6, tint: 0xe0b23e }).box({ x: 0, y: -2.4, z: 0, w: 2.4, h: 2.6, d: 6, tint: 0x2f86c9 });
  for (let i = -5; i <= 5; i += 1) for (const s of [-1, 1]) load.box({ x: s * 1.2, y: -2.3, z: i * 0.54, w: 0.07, h: 2.4, d: 0.2, tint: 0x236a9f });
  const [cars, loads, cables] = [new Flock(trolley.build(), metal(), 2), new Flock(load.build(), metal(), 2), new Flock(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), thinAir(new THREE.MeshStandardMaterial({ color: 0x20282c, roughness: 0.6 }), shared), 12)];
  loads.mesh.castShadow = cars.mesh.castShadow = true;
  group.add(cars.mesh, loads.mesh, cables.mesh);

  /* Moving parts that people can use. Where they are comes from the server's clock. */
  const part = (name) => map.movers.find((m) => m.part === name);
  const gear = {};
  const make = (name, shape) => { gear[name] = new THREE.Mesh(shape.build(), metal()); gear[name].castShadow = gear[name].receiveShadow = true; group.add(gear[name]); };
  const pad = (w, d, h, tint) => new Shape().box({ x: 0, y: 0, z: 0, w, h, d, tint, bevel: 0.03 }).box({ x: 0, y: h - 0.01, z: 0, w: w - 0.5, h: 0.02, d: d - 0.5, tint: 0x8b979c });
  make('lift', pad(2.6, 2.6, 0.16, 0xd8a23e).box({ x: 0, y: -0.3, z: 0, w: 1.4, h: 0.3, d: 1.4, tint: 0x343d42 }));
  make('sled', pad(3.4, 3, 0.24, 0xd8a23e).box({ x: -1.6, y: 0.24, z: 0, w: 0.1, h: 0.1, d: 2.9, tint: 0xd0562f }).box({ x: 1.6, y: 0.24, z: 0, w: 0.1, h: 0.1, d: 2.9, tint: 0xd0562f }));
  make('jack', pad(2.4, 4.2, 0.2, 0x4d8a94));
  const rods = new Flock(new THREE.CylinderGeometry(1, 1, 1, 12), metal(), 4);
  group.add(rods.mesh);
  bar(7.9, 7, 20.8, 0.5, 0.42, 28.6, 0xd0562f); bar(7.9, 6.6, 15, 5.4, 0.4, 0.4, 0xd0562f); bar(7.9, 6.6, 34.6, 5.8, 0.4, 0.4, 0xd0562f);
  bar(22.65, 0, -7, 2.8, 8.2, 0.2, 0x4d5a62); for (const s of [-1, 1]) bar(22.65 + s * 1.15, 0, -6.8, 0.14, 8.2, 0.2, 0xd8a23e);
  for (const s of [-1, 1]) bar(18.6 + s * 1.36, 0, -25.2, 0.24, 2.6, 0.4, 0x4d8a94);

  const doorSkin = new Shape();
  for (const d of map.doors) {
    const long = d.w > d.d;
    const run = long ? d.w : d.d;
    const s = new Shape();
    for (let i = 0; i < 6; i += 1) s.box({ x: 0, y: (i * d.h) / 6 + 0.02, z: 0, w: long ? run : 0.16, h: d.h / 6 - 0.03, d: long ? 0.16 : run, tint: i === 1 || i === 4 ? 0xe0b23e : 0x7f9097, bevel: 0.03 });
    make(`door${d.door}`, s);
    gear[`door${d.door}`].position.set(d.x, 0, d.z);
  }
  doorSkin.tint.set(0);
  const open = map.doors.map(() => 0);

  /* The light bridge */
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(LIGHT.w, LIGHT.h, LIGHT.d), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; uniform float power; varying vec3 vP;
      void main() { vec2 g = abs(fract(vP.xz * vec2(1.0, 1.0) + 0.5) - 0.5); float net = smoothstep(0.045, 0.0, min(g.x, g.y)); float edge = smoothstep(0.86, 0.99, abs(vP.z)); float run = pow(0.5 + 0.5 * sin(vP.x * 1.3 - time * 4.0), 8.0);
        vec3 c = mix(vec3(0.1, 0.75, 1.0), vec3(1.0, 0.32, 0.12), step(power, 0.6)); gl_FragColor = vec4(c * (0.45 + net * 1.1 + edge * 2.0 + run * 0.7), power * (0.2 + net * 0.5 + edge * 0.8 + run * 0.16)); }`,
  }));
  bridge.position.set(LIGHT.x, LIGHT.y + LIGHT.h / 2, LIGHT.z);
  bridge.renderOrder = 3;
  group.add(bridge);
  for (const [x, s] of [[2.4, 1], [24.2, -1]]) { bar(x + s * 0.12, 5.12, LIGHT.z, 0.34, 0.3, 2.3, 0x2b353a); light(x + s * 0.3, 5.3, LIGHT.z, 0.04, 0.12, 1.9, 0x4fd6ff, 2.2); }

  /* Conveyor belt surface */
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [128, 64];
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#22282b';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#343c40';
  for (let x = 0; x < 128; x += 16) ctx.fillRect(x, 0, 4, 64);
  ctx.strokeStyle = '#c9a23a';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(48, 16); ctx.lineTo(72, 32); ctx.lineTo(48, 48); ctx.stroke();
  const rubber = new THREE.CanvasTexture(canvas);
  rubber.colorSpace = THREE.SRGBColorSpace;
  rubber.wrapS = rubber.wrapT = THREE.RepeatWrapping;
  rubber.anisotropy = 8;
  for (const b of map.belts) {
    const flat = new THREE.PlaneGeometry(b.w, b.d * 0.92).rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i += 1) flat.attributes.uv.setX(i, flat.attributes.uv.getX(i) * (b.w / 3.2));
    const mesh = new THREE.Mesh(flat, thinAir(new THREE.MeshStandardMaterial({ map: rubber, roughness: 0.7 }), shared));
    mesh.position.set(b.x, b.y + 0.006, b.z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /* Breakable cargo: a wooden box with bright straps, so it can be told apart from solid crates */
  const wooden = surface('crate', preset.texture, preset.anisotropy);
  const chest = new Shape();
  chest.box({ x: 0, y: -0.5, z: 0, w: 1, h: 1, d: 1, uv: 'face', tint: 0xffe0b0, bevel: 0.03 });
  const boxes = new Flock(chest.build(), thinAir(new THREE.MeshStandardMaterial({ map: wooden.color, normalMap: wooden.normal, roughnessMap: wooden.packed, vertexColors: true }), shared), map.ice.length);
  const straps = new Flock(new Shape().box({ x: 0, y: -0.09, z: 0, w: 1.02, h: 0.18, d: 1.02, tint: 0xff7a2a, bevel: 0.004 }).build(), neon(1.1), map.ice.length);
  boxes.mesh.castShadow = boxes.mesh.receiveShadow = true;
  group.add(boxes.mesh, straps.mesh);
  const health = map.ice.map(() => 1);
  const grown = map.ice.map(() => 1);

  /* Warning lights, fans and ships far out on the water */
  const beacons = [[7.9, 6.5, 6.6, 'sled'], [7.9, 6.5, 34.6, 'sled'], [21.3, 6, -6.6, 'lift'], [24, 6, -6.6, 'lift'], [2.6, 5.7, -0.1, 'light'], [24, 5.7, 0, 'light'], [2.6, 5.7, -2.5, 'light'], [24, 5.7, -2.6, 'light'], [17.2, 2.8, -25.2, 'jack'], [20, 2.8, -25.2, 'jack'], [-27.6, 3.7, -14.8, 'door0'], [-21.8, 3.7, -14.8, 'door0']].map(([x, y, z, of]) => { bar(x, y - 0.12, z, 0.16, 0.12, 0.16, 0x2b353a); return { x, y, z, of, id: glows.add(x, y, z, 0xff7a1a, 1.5, 0.9) }; });
  for (const [x, y, z] of [[-31, 15.2, 20.2], [CRANES[0].x, 15.4, CRANES[0].z], [CRANES[1].x, 15.4, CRANES[1].z], [29.6, 10.9, -2.2]].slice(1)) glows.add(x, y, z, 0xff3a2a, 3.4, 0.8);
  const fan = new Shape();
  for (let i = 0; i < 5; i += 1) fan.add(new THREE.BoxGeometry(0.2, 0.03, 0.62), matrix(Math.sin(i * 1.2566) * 0.42, 0, Math.cos(i * 1.2566) * 0.42, 1, 1, 1, i * 1.2566, 0, 0.4), 0x8b979c);
  fan.add(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 12), undefined, 0x39444a);
  const fans = [[-35.98, 4.2, -30, 1], [-35.98, 4.2, -24.4, 1], [35.98, 2.7, -25, 1], [35.98, 2.7, -33.6, 1], [-6.5, -1.5, -19.2, 0]];
  const blades = new Flock(fan.build(), metal(), fans.length);
  group.add(blades.mesh);
  for (const [x, y, z, turned] of fans) steel(new THREE.TorusGeometry(0.8, 0.08, 8, 28), matrix(x + Math.sign(x) * (turned ? 0.06 : 0), y, z, 1, 1, 1, turned ? Math.PI / 2 : 0), 0x39444a);

  const ships = [new THREE.Group(), new THREE.Group()];
  ships.forEach((g, n) => {
    const s = new Shape();
    const glow = new Shape();
    s.box({ x: 0, y: -2.2, z: 0, w: 50, h: 5.6, d: 9, tint: n ? 0x1f4a58 : 0x5e2422, bevel: 1.4 }).box({ x: -20, y: 3.2, z: 0, w: 5, h: 8, d: 7, tint: 0xc9cfcd }).box({ x: -19.6, y: 11.2, z: 0, w: 6, h: 1.8, d: 8.4, tint: 0xe6e2d8 });
    for (let i = 0; i < 5; i += 1) for (let k = -1; k <= 1; k += 1) for (let y = 0; y < 1 + Math.floor(random() * 3); y += 1) s.box({ x: -13 + i * 6.3, z: k * 2.4, y: 3.4 + y * 2.4, w: 6, h: 2.35, d: 2.2, tint: [0x7fae2a, 0xd0528f, 0xe0702c, 0x2f86c9, 0xb9b2a4][Math.floor(random() * 5)] });
    glow.box({ x: -16.6, y: 11.8, z: 0, w: 0.1, h: 0.7, d: 7.4, tint: 0xffd9a0, power: 1.2 }).box({ x: 0, y: 2.3, z: 4.55, w: 46, h: 0.16, d: 0.06, tint: 0x4fd6ff, power: 1.2 }).box({ x: 0, y: 2.3, z: -4.55, w: 46, h: 0.16, d: 0.06, tint: 0x4fd6ff, power: 1.2 });
    for (let i = 0; i < 12; i += 1) glow.box({ x: -21.8 + (i % 4) * 1.2, y: 5 + Math.floor(i / 4) * 2, z: 3.56, w: 0.6, h: 0.6, d: 0.06, tint: 0xffd9a0, power: 1 });
    g.add(new THREE.Mesh(s.build(), metal()), new THREE.Mesh(glow.build(), neon(1.5)));
    group.add(g);
  });

  const state = { at: null };
  moving.push((time) => {
    const dt = Math.min(0.1, Math.max(0, time - (state.at ?? time)));
    state.at = time;
    const clock = (map.clock ?? Date.now()) / 1000;
    CRANES.forEach((c, i) => {
      const t = clock * 0.055 + i * 0.5;
      const go = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
      const z = c.z - 6 + go * 21;
      const y = 7.4 - Math.max(0, Math.sin(t * Math.PI * 4)) * 0.4;
      cars.set(i, c.x, 0, z, 1);
      loads.set(i, c.x, y, z + Math.sin(clock * 0.9 + i) * 0.12, 1, Math.sin(clock * 0.4 + i) * 0.03);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => cables.set(i * 4 + k, c.x + a, (9.2 + y) / 2 + 0.2, z + b * 0.7, [1, Math.max(0.1, 9.2 - y - 0.3), 1]));
    });
    for (const m of map.movers) gear[m.part].position.set(m.x, m.y, m.z);
    const [sled, lift, jack] = [part('sled'), part('lift'), part('jack')];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => cables.set(8 + k, sled.x + a * 0.8, (7 + sled.y) / 2 + 0.1, sled.z + b * 1.2, [1, 7 - sled.y - 0.2, 1], 0, 0, a * 0.18));
    rods.set(0, lift.x, lift.y / 2 - 0.1, lift.z, [0.2, Math.max(0.02, lift.y), 0.2]);
    for (const k of [0, 1, 2]) rods.set(1 + k, jack.x, jack.y / 2, jack.z + (k - 1) * 1.4, [0.13, Math.max(0.02, jack.y), 0.13]);
    map.doors.forEach((d) => {
      const want = map.shut.has(d.door) ? 0 : 1;
      open[d.door] += Math.sign(want - open[d.door]) * Math.min(Math.abs(want - open[d.door]), dt * 4);
      const mesh = gear[`door${d.door}`];
      mesh.position.y = open[d.door] * (d.h - 0.12);
      mesh.scale.y = 1 - open[d.door] * 0.92;
      mesh.position.y = open[d.door] * d.h * 0.93;
    });
    bridge.visible = map.lit > 0 && (map.lit > 0.9 || Math.sin(time * 16) > -0.2);
    bridge.material.uniforms.time.value = time;
    bridge.material.uniforms.power.value = map.lit;
    const busy = { sled: Math.abs(sled.dz) > 0.0005, lift: Math.abs(lift.y - (state.lift ?? 0)) > 0.0005, jack: Math.abs(jack.y - (state.jack ?? 0)) > 0.0005, light: map.lit < 0.9, door0: open[0] > 0.05 };
    [state.lift, state.jack] = [lift.y, jack.y];
    beacons.forEach((b, i) => glows.set(b.id, b.x, b.y, b.z, busy[b.of] ? 1 + Math.max(0, Math.sin(time * 9 + i * Math.PI)) * 1.6 : 0.5));
    rubber.offset.x = -((clock * map.belts[0].vx) / 3.2) % 1;
    map.ice.forEach((b, i) => {
      grown[i] = health[i] > 0 ? Math.min(1, grown[i] + dt * 2.2) : 0;
      const pop = grown[i] < 1 ? grown[i] * (2 - grown[i]) : 1;
      const worn = 1 - health[i];
      const shake = worn * 0.05;
      boxes.set(i, b.x, b.y + (b.h * pop) / 2, b.z, [b.w * pop, b.h * pop * (1 - worn * 0.04), b.d * pop], shake * (i % 2 ? 1 : -1), 0, shake * 0.6);
      straps.set(i, b.x, b.y + (b.h * pop) / 2, b.z, [b.w * pop, b.h * pop, b.d * pop], shake * (i % 2 ? 1 : -1), 0, shake * 0.6);
    });
    fans.forEach(([x, y, z, turned], i) => blades.set(i, x + Math.sign(x) * (turned ? 0.06 : 0), y, z, 0.86, 0, turned ? 0 : Math.PI / 2 , turned ? Math.PI / 2 : 0));
    blades.at.rotation.order = 'YXZ';
    ships.forEach((g, i) => { const t = (clock * (i ? 0.9 : 1.2) + i * 170) % 340 - 170; g.position.set(i ? -t : t, TIDE + Math.sin(time * 0.5 + i) * 0.12, i ? -half - 42 : half + 40); g.rotation.set(Math.sin(time * 0.4 + i) * 0.008, i ? Math.PI : 0, 0); g.visible = Math.abs(t) < 135; });
  });
  return { set: (id, left) => { health[id] = left; if (left <= 0) grown[id] = 0; }, dispose: () => { board.dispose(); rubber.dispose(); } };
}
