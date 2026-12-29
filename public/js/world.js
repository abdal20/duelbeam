import { THREE, disposeTree, makePickup, halo } from './scene.js';
import { WEAPONS, FINISHES, MAX_HP } from './rules.js';
import { MAPS, EYE, SPEED, LANE_BOOST, JUMP, cleanMap, glide, groundAt, laneAt, castShot, aimFrom, throwBomb, rollBomb, BOMB, CELL } from './world-map.js';

const DELAY = 140;
const SEND_MS = 66;
const INK = 0x1b1424;
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const THEMES = {
  arena: {
    floor: ['#3b2d50', '#453560', '#6b5590'], fog: 0x4a2f5e, far: [26, 75], tower: 0x2a1c3e, rim: { body: 0x33254a, edge: 0xff5a47 },
    sky: [[0, '#170f24'], [0.32, '#3a2458'], [0.46, '#93486f'], [0.505, '#ff9a6b'], [0.52, '#4a2f5e'], [1, '#1b1424']],
    rings: [[4.6, 0xd8ff3e], [10.6, 0x7fd4ff]],
    kinds: { core: [0x5a4286, 0xd8ff3e], wall: [0x46335f, 0x7fd4ff], crate: [0x8a5a3c, 0xffb02e], pillar: [0x3a2c50, 0xff6fb5] },
  },
  harbor: {
    floor: ['#17323f', '#1b3b49', '#2f6d7c'], fog: 0x12333f, far: [40, 115], tower: 0x0c1f2b, rim: { body: 0x14303d, edge: 0x5dffa0 },
    sky: [[0, '#040b14'], [0.25, '#0a2231'], [0.38, '#0f5a5c'], [0.44, '#3fd6a0'], [0.485, '#1b7f86'], [0.52, '#12333f'], [1, '#0b1820']],
    rings: [[8.6, 0xff6fb5], [17, 0x5dffa0]],
    kinds: {
      core: [0x234a66, 0xff6fb5], tower: [0x2b5570, 0xd8ff3e], wall: [0x1d4152, 0x7fd4ff], bridge: [0x3b6c80, 0xffb02e], crate: [0x9a6238, 0xffd23e], pillar: [0x1c3b4a, 0x5dffa0],
      lime: [0x6f9e2c, 0xd8ff3e], pink: [0xb84a86, 0xffb3dc], orange: [0xc4632b, 0xffc07a], blue: [0x2f79b5, 0xa6e2ff],
    },
  },
};

function floorMap([base, tile, line], half) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = tile;
  ctx.fillRect(128, 0, 128, 128);
  ctx.fillRect(0, 128, 128, 128);
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  ctx.strokeRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(half / 2, half / 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function skyMap(stops) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const fill = ctx.createLinearGradient(0, 0, 0, 512);
  stops.forEach(([at, c]) => fill.addColorStop(at, c));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 16, 512);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function arrowMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 18;
  ctx.lineJoin = 'round';
  for (const y of [40, 104]) {
    ctx.beginPath();
    ctx.moveTo(24, y + 14);
    ctx.lineTo(64, y - 22);
    ctx.lineTo(104, y + 14);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

const soft = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...extra });

function buildArena(map) {
  const theme = THEMES[map.id];
  const { half } = map;
  const group = new THREE.Group();
  const moving = { pads: [], gates: [], lanes: [] };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(125, 32, 24), new THREE.MeshBasicMaterial({ map: skyMap(theme.sky), side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), new THREE.MeshStandardMaterial({ map: floorMap(theme.floor, half), roughness: 0.95, metalness: 0, envMapIntensity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(125, 32), new THREE.MeshBasicMaterial({ color: theme.tower }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.4;
  group.add(sky, ground, floor);
  for (const [radius, color] of theme.rings) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.08, 72), glow(color, 0.55));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    group.add(ring);
  }
  const solid = (x, z, w, d, h, y, body, edge) => {
    const shape = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: body, roughness: 0.55, metalness: 0.2, envMapIntensity: 0.6 }));
    mesh.position.set(x, y + h / 2, z);
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(shape), new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: 0.75, toneMapped: false }));
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.06, d + 0.03), glow(edge));
    band.position.y = h / 2 - Math.min(0.16, h / 2);
    mesh.add(lines, band);
    group.add(mesh);
  };
  for (const b of map.boxes) solid(b.x, b.z, b.w, b.d, b.h, b.y, ...theme.kinds[b.kind]);
  const ribs = map.boxes.filter((b) => ['lime', 'pink', 'orange', 'blue'].includes(b.kind)).flatMap((b) => {
    const long = b.w > b.d;
    return Array.from({ length: 7 }, (_, i) => ({ b, long, at: (i - 3) * 0.82 }));
  });
  if (ribs.length) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x14202a, roughness: 0.8, transparent: true, opacity: 0.35 }), ribs.length);
    const o = new THREE.Object3D();
    ribs.forEach(({ b, long, at }, i) => {
      o.position.set(b.x + (long ? at : 0), b.y + b.h / 2, b.z + (long ? 0 : at));
      o.scale.set(long ? 0.1 : b.w + 0.05, b.h * 0.78, long ? b.d + 0.05 : 0.1);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    group.add(mesh);
  }
  for (const s of [-1, 1]) {
    solid(0, s * (half + 0.5), half * 2 + 2, 1, 4.6, 0, theme.rim.body, theme.rim.edge);
    solid(s * (half + 0.5), 0, 1, half * 2, 4.6, 0, theme.rim.body, theme.rim.edge);
  }

  for (const p of map.pads) {
    const pad = new THREE.Group();
    pad.position.set(p.x, p.y, p.z);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.07, 32), new THREE.MeshStandardMaterial({ color: 0x1b1424, roughness: 0.4, metalness: 0.6 }));
    plate.position.y = 0.035;
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.86, 40), glow(0xffb02e));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.08;
    const hoops = [0, 1, 2].map(() => {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.03, 6, 36), soft(0xffb02e, 0.7));
      hoop.rotation.x = Math.PI / 2;
      pad.add(hoop);
      return hoop;
    });
    pad.add(plate, disc);
    group.add(pad);
    moving.pads.push(hoops);
  }
  for (const w of map.warps) {
    const color = w.x ? 0x7fd4ff : 0xff6fb5;
    const gate = new THREE.Group();
    gate.position.set(w.x, 1.25, w.z);
    gate.rotation.y = w.x ? Math.PI / 2 : 0;
    const frame = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.1, 10, 48), glow(color));
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.15, 40), soft(color, 0.32));
    const swirl = [0.95, 0.65, 0.35].map((size, i) => {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(size, 0.035, 6, 32, 4.2), soft(0xffffff, 0.7));
      arc.userData.pace = 1.6 + i * 1.3;
      gate.add(arc);
      return arc;
    });
    gate.add(frame, veil);
    group.add(gate);
    moving.gates.push(swirl);
  }
  for (const l of map.lanes) {
    const chevrons = arrowMap();
    chevrons.repeat.set(1, l.d / 3);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(l.w, l.d), soft(0x5dffa0, 0.5, { map: chevrons }));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(l.x, 0.02, l.z);
    group.add(strip);
    moving.lanes.push(chevrons);
  }

  let seed = 11;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const amount = 54;
  const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: theme.tower, fog: false }), amount);
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false }), amount);
  const at = new THREE.Object3D();
  for (let i = 0; i < amount; i += 1) {
    const a = (i / amount) * Math.PI * 2 + random() * 0.1;
    const far = half * 1.42 + 10 + random() * 34;
    const [w, h] = [3 + random() * 7, 7 + random() * (half * 0.95)];
    at.position.set(Math.cos(a) * far, h / 2 - 1, Math.sin(a) * far);
    at.scale.set(w, h, w);
    at.updateMatrix();
    towers.setMatrixAt(i, at.matrix);
    at.position.y = h - 1.6 - random() * h * 0.4;
    at.scale.set(w + 0.1, 0.22, w + 0.1);
    at.updateMatrix();
    caps.setMatrixAt(i, at.matrix);
    caps.setColorAt(i, new THREE.Color([0xd8ff3e, 0x7fd4ff, 0xff6fb5, 0xffb02e][i % 4]).multiplyScalar(0.55));
  }
  group.add(towers, caps);
  const cells = map.cells.map((c) => {
    const cell = new THREE.Group();
    cell.position.set(c.x, c.y + 0.9, c.z);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), glow(0xff6a2a));
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.72, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2036, roughness: 0.4, metalness: 0.7, wireframe: true }));
    const cap = new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16);
    const shell = new THREE.MeshStandardMaterial({ color: 0xff7a3d, roughness: 0.4, metalness: 0.3 });
    for (const y of [-0.38, 0.38]) {
      const lid = new THREE.Mesh(cap, shell);
      lid.position.y = y;
      cell.add(lid);
    }
    cell.add(core, cage, halo(0xff6a2a, 1.5, 0.55));
    group.add(cell);
    return cell;
  });
  const items = map.pickups.map((p) => {
    const item = makePickup(p.kind);
    item.position.set(p.x, p.y + 0.8, p.z);
    item.scale.setScalar(p.kind === 'mega' ? 2.6 : 1.5);
    group.add(item);
    return item;
  });
  return { group, moving, items, cells, theme };
}

const SHAPES = {
  chest: new THREE.CylinderGeometry(0.27, 0.17, 0.5, 6), hips: new THREE.CylinderGeometry(0.17, 0.15, 0.16, 6), head: new THREE.SphereGeometry(0.155, 18, 14), visor: new THREE.BoxGeometry(0.25, 0.08, 0.12),
  fin: new THREE.BoxGeometry(0.03, 0.2, 0.1), pad: new THREE.SphereGeometry(0.115, 12, 10), limb: new THREE.CylinderGeometry(0.07, 0.052, 0.4, 8), foot: new THREE.BoxGeometry(0.12, 0.09, 0.24),
  core: new THREE.CircleGeometry(0.065, 20), gun: new THREE.BoxGeometry(0.07, 0.12, 0.5), barrel: new THREE.CylinderGeometry(0.025, 0.025, 0.2, 10), tip: new THREE.CylinderGeometry(0.036, 0.036, 0.07, 12), ring: new THREE.RingGeometry(0.42, 0.48, 40), shadow: new THREE.CircleGeometry(0.42, 24), bubble: new THREE.IcosahedronGeometry(1, 2),
};

function nameTag() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  sprite.scale.set(1.25, 0.352, 1);
  sprite.position.y = 2.12;
  let last = '';
  sprite.write = (name, hp) => {
    if (last === `${name}${hp}`) return;
    last = `${name}${hp}`;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 72);
    ctx.font = '600 34px Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#120d19';
    ctx.strokeText(name, 128, 36, 246);
    ctx.fillStyle = '#f4eee2';
    ctx.fillText(name, 128, 36, 246);
    ctx.fillStyle = '#120d19';
    ctx.fillRect(48, 50, 160, 14);
    ctx.fillStyle = '#ff5a47';
    ctx.fillRect(51, 53, 154 * (hp / MAX_HP), 8);
    map.needsUpdate = true;
  };
  return sprite;
}

function makeFighter(finish) {
  const look = FINISHES[finish] ?? FINISHES.bone;
  const shell = new THREE.MeshStandardMaterial({ color: look.shell, roughness: 0.3, metalness: 0.4 });
  const trim = new THREE.MeshStandardMaterial({ color: look.trim, roughness: 0.45, metalness: 0.6 });
  const light = glow(0x7fd4ff);
  const group = new THREE.Group();
  const add = (parent, shape, material, x, y, z, rx = 0, rz = 0) => {
    const mesh = new THREE.Mesh(SHAPES[shape], material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    parent.add(mesh);
    return mesh;
  };
  const upper = new THREE.Group();
  upper.position.y = 0.92;
  add(upper, 'hips', trim, 0, 0, 0);
  add(upper, 'chest', shell, 0, 0.32, 0).scale.z = 0.72;
  add(upper, 'core', light, 0, 0.36, -0.178).rotation.y = Math.PI;
  const head = new THREE.Group();
  head.position.y = 0.7;
  add(head, 'head', shell, 0, 0, 0).scale.y = 1.12;
  add(head, 'visor', light, 0, 0.015, -0.1);
  add(head, 'fin', trim, 0.165, 0.06, 0.01);
  add(head, 'fin', trim, -0.165, 0.06, 0.01);
  upper.add(head);
  for (const s of [-1, 1]) add(upper, 'pad', shell, s * 0.29, 0.5, 0);
  add(upper, 'limb', trim, 0.27, 0.36, -0.14, 0.95, 0.1);
  add(upper, 'limb', trim, -0.2, 0.36, -0.18, 1.05, -0.5);
  const gun = new THREE.Group();
  gun.position.set(0.13, 0.33, -0.42);
  add(gun, 'gun', shell, 0, 0, 0);
  add(gun, 'barrel', trim, 0, 0.02, -0.32, Math.PI / 2);
  add(gun, 'tip', glow(0xff7a1a), 0, 0.02, -0.42, Math.PI / 2);
  upper.add(gun);
  const legs = [-1, 1].map((s) => {
    const leg = new THREE.Group();
    leg.position.set(s * 0.11, 0.88, 0);
    add(leg, 'limb', shell, 0, -0.2, 0);
    const shin = new THREE.Group();
    shin.position.y = -0.4;
    add(shin, 'limb', trim, 0, -0.19, 0);
    add(shin, 'foot', shell, 0, -0.42, -0.04);
    leg.add(shin);
    leg.shin = shin;
    group.add(leg);
    return leg;
  });
  const shadow = add(group, 'shadow', new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false }), 0, 0.015, 0, -Math.PI / 2);
  const ring = add(group, 'ring', glow(0xd8ff3e, 0.9), 0, 0.03, 0, -Math.PI / 2);
  const bubble = add(group, 'bubble', new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), 0, 0.95, 0);
  bubble.scale.set(0.62, 1.05, 0.62);
  const tag = nameTag();
  group.add(upper, tag);
  return { group, upper, head, legs, gun, light, shadow, ring, bubble, tag, stride: 0 };
}

function dropFighter({ group, tag }) {
  tag.material.map.dispose();
  const seen = new Set();
  group.traverse((o) => { if (o.material) seen.add(o.material); });
  seen.forEach((m) => m.dispose());
  group.removeFromParent();
}

export class WorldGame {
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    scene.camera.far = 170;
    scene.takeOver(this);
    this.beams = Array.from({ length: 14 }, () => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 6), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      mesh.visible = false;
      scene.world.add(mesh);
      return { mesh, life: 0 };
    });
    this.nextBeam = 0;
    this.bombs = new Map();
    this.blasts = Array.from({ length: 6 }, () => {
      const group = new THREE.Group();
      const flash = halo(0xffe2b0, 1, 1);
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, depthWrite: false, toneMapped: false }));
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, depthWrite: false, toneMapped: false }));
      const wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 56), soft(0xffd9a0, 0.9));
      wave.rotation.x = Math.PI / 2;
      group.add(ball, core, flash, wave);
      group.visible = false;
      scene.world.add(group);
      return { group, flash, ball, core, wave, age: 1, size: 1 };
    });
    this.nextBlast = 0;
    this.shake = 0;
    this.push = { x: 0, z: 0 };
    this.aiming = false;
    this.dots = Array.from({ length: 20 }, () => {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow(0xffb02e, 0.9));
      dot.visible = false;
      scene.world.add(dot);
      return dot;
    });
    this.names = new Map();
    this.others = new Map();
    this.list = [];
    Object.assign(this, { x: 0, y: 0, z: 0, vy: 0, grounded: true, eye: 0, yaw: 0, pitch: 0, seq: 0, speed: 0, bob: 0, offset: null, sentAt: 0, alive: false, phase: 'live', motion: true, dead: false });
    this.stick = { x: 0, y: 0 };
    this.keys = new Set();
  }

  loadMap(id) {
    const next = MAPS[cleanMap(id)];
    if (next === this.map) return;
    this.clearMap();
    this.map = next;
    this.built = buildArena(next);
    this.scene.world.add(this.built.group);
    this.scene.world.fog = new THREE.Fog(this.built.theme.fog, ...this.built.theme.far);
  }

  clearBombs() {
    this.bombs.forEach(({ mesh }) => disposeTree(mesh));
    this.bombs.clear();
  }

  clearMap() {
    if (!this.built) return;
    this.clearBombs();
    this.built.group.traverse((o) => o.material?.map?.dispose?.());
    disposeTree(this.built.group);
    this.built = null;
  }

  dispose() {
    this.others.forEach(({ model }) => dropFighter(model));
    this.beams.forEach(({ mesh }) => disposeTree(mesh));
    this.blasts.forEach(({ group }) => disposeTree(group));
    this.dots.forEach(disposeTree);
    this.clearBombs();
    this.clearMap();
    this.scene.world.fog = null;
    this.scene.camera.far = 60;
    this.scene.release();
  }

  serverNow(now) {
    return now + (this.offset ?? 0);
  }

  name(id) {
    return this.names.get(id)?.name ?? 'Someone';
  }

  onMessage(msg) {
    if (msg.t === 'world') {
      this.loadMap(msg.map);
      Object.assign(this, { you: msg.you, code: msg.code, online: msg.online, goal: msg.goal, phase: msg.phase, offset: null });
      this.events.entered(this);
    } else if (msg.t === 'roster') {
      this.list = [...msg.list].sort((a, b) => b.tags - a.tags || a.id - b.id);
      this.names = new Map(msg.list.map((m) => [m.id, m]));
      for (const [id, other] of this.others) {
        if (this.names.has(id)) continue;
        dropFighter(other.model);
        this.others.delete(id);
      }
      this.events.board(this);
    } else if (msg.t === 'place') {
      Object.assign(this, { x: msg.x, z: msg.z, y: msg.h ?? 0, vy: 0, seq: msg.seq });
      if (msg.fresh) this.eye = this.y;
      if (msg.yaw !== undefined) Object.assign(this, { yaw: msg.yaw, pitch: 0 });
      if (msg.fresh) {
        this.dead = false;
        this.push = { x: 0, z: 0 };
        this.events.fresh();
      }
    } else if (msg.t === 'snap') this.onSnap(msg);
    else if (msg.t === 'map') {
      this.loadMap(msg.map);
      this.others.forEach((o) => { o.past = []; });
    } else if (msg.t === 'warp') {
      for (const [x, z] of [msg.from, msg.to]) this.scene.worldSparks.emit(new THREE.Vector3(x, 1.2, z), 26, 0x7fd4ff, 1.8);
      if (msg.id === this.you) {
        this.eye = 0;
        this.events.warped();
      }
    } else if (msg.t === 'pickups') {
      this.built.items.forEach((item, id) => { item.visible = !msg.off.includes(id); });
      this.built.cells.forEach((cell, id) => { cell.visible = !(msg.cells ?? []).includes(id); });
    } else if (msg.t === 'cell') this.built.cells[msg.id].visible = true;
    else if (msg.t === 'bomb') this.addBomb(msg);
    else if (msg.t === 'boom') this.explode(msg);
    else if (msg.t === 'push') {
      this.push = { x: msg.x, z: msg.z };
      this.vy = msg.y;
      this.grounded = false;
    }
    else if (msg.t === 'pickup') {
      if (this.built.items[msg.id]) this.built.items[msg.id].visible = msg.on;
      if (msg.by === this.you) this.events.picked(this.map.pickups[msg.id].kind);
    } else if (msg.t === 'shot') this.onShot(msg);
    else if (msg.t === 'hurt') {
      this.hurtAt = performance.now();
      this.hurtFrom = [msg.x, msg.z];
      this.events.hurt(msg);
    } else if (msg.t === 'tagged') {
      const other = this.others.get(msg.who);
      const at = msg.who === this.you ? null : other?.model.group.position;
      if (at) {
        const spot = new THREE.Vector3(at.x, at.y + 1.1, at.z);
        this.scene.worldSparks.emit(spot, 40, FINISHES[this.names.get(msg.who)?.finish ?? 'bone'].shell, 2.4);
        this.scene.worldSparks.emit(spot, 20, 0xffffff, 1.5);
      }
      if (msg.who === this.you) this.dead = true;
      this.events.tagged(msg, this);
    } else if (msg.t === 'over') this.events.over(msg.by === this.you);
    else if (msg.t === 'dealt') this.events.dealt(msg);
    else if (msg.t === 'won') {
      this.phase = 'over';
      this.events.won(msg, this);
    } else if (msg.t === 'again') {
      this.phase = 'live';
      this.events.again();
    }
  }

  onSnap(msg) {
    const now = performance.now();
    const offset = msg.now - now;
    this.offset = this.offset === null || offset > this.offset ? offset : this.offset + (offset - this.offset) * 0.02;
    for (const [id, x, z, yaw, pitch, hp, flags, gun, y = 0] of msg.p) {
      if (id === this.you) {
        this.alive = !(flags & 4);
        this.safe = !!(flags & 8);
        this.events.self({ hp, shield: msg.me[0], charge: msg.me[1], shieldUsed: !!msg.me[2], bombs: msg.me[3] ?? 0 });
        continue;
      }
      let other = this.others.get(id);
      const finish = this.names.get(id)?.finish;
      if (!other && finish) {
        other = { model: makeFighter(finish), past: [], seenYaw: yaw };
        this.scene.world.add(other.model.group);
        this.others.set(id, other);
      }
      if (!other) continue;
      Object.assign(other, { hp, flags, gun });
      const before = other.past.at(-1);
      if (before && Math.hypot(before.x - x, before.z - z) > 2.5) other.past = [];
      other.past.push({ t: msg.now, x, y, z, yaw, pitch });
      if (other.past.length > 14) other.past.shift();
    }
  }

  addBomb({ id, by, s }) {
    const color = by === this.you ? 0xd8ff3e : 0xff5a47;
    const mesh = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: 0x2a2036, roughness: 0.3, metalness: 0.6 }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 24), glow(color));
    const shine = halo(color, 0.8, 0.8);
    mesh.add(ball, band, shine);
    this.scene.world.add(mesh);
    this.bombs.set(id, { mesh, shine, color, age: 0, x: s[0], y: s[1], z: s[2], vx: s[3], vy: s[4], vz: s[5] });
    if (by !== this.you) this.events.heard('throw', 0.4);
  }

  explode({ id, cell, at }) {
    const bomb = this.bombs.get(id);
    if (bomb) {
      disposeTree(bomb.mesh);
      this.bombs.delete(id);
    }
    if (!at) return;
    if (cell !== undefined && this.built.cells[cell]) this.built.cells[cell].visible = false;
    const spot = new THREE.Vector3(...at);
    const blast = this.blasts[this.nextBlast];
    this.nextBlast = (this.nextBlast + 1) % this.blasts.length;
    Object.assign(blast, { age: 0, size: cell === undefined ? BOMB.radius : CELL.radius });
    blast.group.position.copy(spot);
    this.scene.worldSparks.emit(spot, 60, 0xff8a3d, 4.2);
    this.scene.worldSparks.emit(spot, 34, 0xffe2b0, 2.6);
    const far = Math.hypot(spot.x - this.x, spot.y - this.y, spot.z - this.z);
    this.shake = Math.max(this.shake, Math.max(0, 1 - far / 16));
    this.events.blast(Math.max(0.08, 1 - far / 45), far);
  }

  toss() {
    this.aiming = false;
    this.dots.forEach((dot) => { dot.visible = false; });
    if (!this.alive || this.phase !== 'live') return null;
    return { y: this.yaw, p: this.pitch };
  }

  moveBombs(dt, now) {
    for (const bomb of this.bombs.values()) {
      bomb.age += dt;
      rollBomb(this.map, bomb, dt);
      bomb.mesh.position.set(bomb.x, bomb.y, bomb.z);
      bomb.mesh.rotation.x += dt * 9;
      bomb.shine.material.opacity = 0.5 + 0.5 * Math.sin(bomb.age * (8 + bomb.age * 14));
      this.scene.worldSparks.emit(bomb.mesh.position, 1, bomb.color, 0.15);
      if (bomb.age > 4) this.explode({ id: [...this.bombs].find(([, b]) => b === bomb)[0], at: null });
    }
    for (const blast of this.blasts) {
      blast.age = Math.min(1, blast.age + dt / 0.55);
      blast.group.visible = blast.age < 1;
      if (blast.age >= 1) continue;
      const out = 1 - (1 - blast.age) ** 3;
      blast.ball.scale.setScalar(0.3 + out * blast.size * 0.72);
      blast.ball.material.opacity = 0.8 * (1 - blast.age) ** 1.3;
      blast.core.scale.setScalar(0.25 + out * blast.size * 0.46);
      blast.core.material.opacity = Math.max(0, 1 - blast.age * 1.6);
      blast.wave.scale.set(out * blast.size, out * blast.size, 1);
      blast.wave.material.opacity = 0.9 * (1 - blast.age);
      blast.flash.scale.setScalar(blast.size * 2.4 * (1 - blast.age * 0.5));
      blast.flash.material.opacity = Math.max(0, 1 - blast.age * 2.4);
    }
    this.built.cells.forEach((cell, i) => {
      cell.rotation.y += dt * 1.2;
      cell.position.y = this.map.cells[i].y + 0.9 + Math.sin(now / 420 + i) * 0.06;
      cell.children[2].scale.setScalar(1 + Math.sin(now / 160 + i) * 0.14);
    });
    if (!this.aiming) return;
    const path = throwBomb([this.x, this.y + EYE, this.z], this.yaw, this.pitch);
    for (const dot of this.dots) {
      rollBomb(this.map, path, 0.072);
      dot.position.set(path.x, path.y, path.z);
      dot.visible = this.alive && Math.hypot(path.x - this.x, path.z - this.z) > 1.8;
    }
  }

  onShot(msg) {
    if (msg.by === this.you) return;
    const other = this.others.get(msg.by);
    if (!other) return;
    const from = other.model.gun.getWorldPosition(new THREE.Vector3());
    const to = new THREE.Vector3(...msg.to);
    const beam = this.beams[this.nextBeam];
    this.nextBeam = (this.nextBeam + 1) % this.beams.length;
    beam.life = 1;
    beam.mesh.material.color.setHex(WEAPONS[msg.w].color);
    beam.mesh.position.copy(from).lerp(to, 0.5);
    beam.mesh.scale.set(1, from.distanceTo(to), 1);
    beam.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    this.scene.worldSparks.emit(to, 6, WEAPONS[msg.w].color, 0.9);
    this.events.heard(msg.w, Math.max(0.04, 0.55 - Math.hypot(from.x - this.x, from.z - this.z) / 45));
  }

  look(dx, dy) {
    this.yaw = turn(0, this.yaw - dx);
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - dy));
  }

  tilt(quaternion) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
    const now = { yaw: Math.atan2(-f.x, -f.z), pitch: Math.asin(Math.max(-1, Math.min(1, f.y))) };
    const before = this.tilted;
    this.tilted = now;
    if (!before || !this.motion || Math.abs(now.pitch) > 1.25) return;
    const [dy, dp] = [turn(before.yaw, now.yaw), now.pitch - before.pitch];
    if (Math.abs(dy) < 0.6 && Math.abs(dp) < 0.6) this.look(-dy, -dp);
  }

  spots(now) {
    const at = this.serverNow(now) - DELAY;
    const out = [];
    for (const [id, other] of this.others) {
      const { past } = other;
      if (!past.length) continue;
      let i = past.length - 1;
      while (i > 0 && past[i].t > at) i -= 1;
      const a = past[i];
      const b = past[Math.min(i + 1, past.length - 1)];
      const part = b.t > a.t ? Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t))) : 0;
      out.push({ id, other, x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, z: a.z + (b.z - a.z) * part, yaw: a.yaw + turn(a.yaw, b.yaw) * part, pitch: a.pitch + (b.pitch - a.pitch) * part });
    }
    return out;
  }

  aimed(assist) {
    const open = this.seen?.filter((s) => !(s.other.flags & 12)) ?? [];
    return castShot(this.map, [this.x, this.y + EYE, this.z], aimFrom(this.yaw, this.pitch), open, assist).hit;
  }

  shot() {
    return { y: this.yaw, p: this.pitch, at: Math.round(this.serverNow(performance.now()) - DELAY) };
  }

  hurtAngle(now) {
    if (!this.hurtFrom || now - this.hurtAt > 1100) return null;
    const side = turn(this.yaw, Math.atan2(-(this.hurtFrom[0] - this.x), -(this.hurtFrom[1] - this.z)));
    return -Math.PI / 2 - side;
  }

  jump() {
    if (!this.alive || this.phase !== 'live' || !this.grounded) return;
    this.vy = JUMP;
    this.grounded = false;
    this.events.jumped();
  }

  walk(dt) {
    let { x: sx, y: sy } = this.stick;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) sy = -1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) sy = 1;
    if (this.keys.has('KeyA')) sx = -1;
    if (this.keys.has('KeyD')) sx = 1;
    const push = Math.min(1, Math.hypot(sx, sy));
    const wanted = this.alive && this.phase === 'live' && push > 0.12 ? push * SPEED * (laneAt(this.map, this.x, this.z, this.y) ? LANE_BOOST : 1) : 0;
    this.speed += (wanted - this.speed) * Math.min(1, dt * (this.grounded ? 12 : 5));
    const a = Math.atan2(sx, -sy);
    const heading = this.yaw - a;
    const step = push > 0.12 ? this.speed * dt : 0;
    const falling = this.vy;
    const flew = glide(this.map, this, -Math.sin(heading) * step + this.push.x * dt, -Math.cos(heading) * step + this.push.z * dt, dt);
    const fade = Math.exp(-dt * (this.grounded ? 9 : 1.4));
    this.push.x *= fade;
    this.push.z *= fade;
    if (flew) this.events.launched();
    else if (this.grounded && falling < -7) this.events.landed();
    if (this.grounded) this.bob += step;
  }

  update(now, dt, send) {
    if (!this.map) return;
    this.walk(dt);
    if (now - this.sentAt > SEND_MS && this.you) {
      this.sentAt = now;
      send({ t: 'move', x: Math.round(this.x * 1000) / 1000, z: Math.round(this.z * 1000) / 1000, y: Math.round(this.yaw * 1000) / 1000, p: Math.round(this.pitch * 1000) / 1000, s: this.seq, h: Math.round(this.y * 1000) / 1000 });
    }
    const { camera } = this.scene;
    this.low = (this.low ?? 0) + ((this.dead ? 1 : 0) - (this.low ?? 0)) * Math.min(1, dt * 5);
    this.eye += (this.y - this.eye) * (this.grounded ? Math.min(1, dt * 16) : 1);
    camera.position.set(this.x, this.eye + EYE + Math.sin(this.bob * 3.4) * 0.03 - this.low * 1.05, this.z);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const jolt = this.shake ** 2 * 0.05;
    camera.rotation.set(this.pitch + Math.sin(now / 23) * jolt, this.yaw + Math.sin(now / 31) * jolt, this.low * 0.5 + Math.sin(now / 27) * jolt, 'YXZ');
    this.moveBombs(dt, now);
    this.seen = this.spots(now);
    for (const spot of this.seen) this.pose(spot, now, dt);
    for (const beam of this.beams) {
      beam.life = Math.max(0, beam.life - dt * 7);
      beam.mesh.visible = beam.life > 0;
      beam.mesh.material.opacity = beam.life;
    }
    const { items, moving } = this.built;
    items.forEach((item, i) => {
      item.rotation.y += dt * 1.6;
      item.position.y = this.map.pickups[i].y + 0.8 + Math.sin(now / 500 + i) * 0.08;
    });
    moving.pads.forEach((hoops) => hoops.forEach((hoop, i) => {
      const t = (now / 1100 + i / 3) % 1;
      hoop.position.y = 0.1 + t * 1.5;
      hoop.scale.setScalar(1 - t * 0.35);
      hoop.material.opacity = 0.75 * (1 - t);
    }));
    moving.gates.forEach((swirl) => swirl.forEach((arc) => { arc.rotation.z += dt * arc.userData.pace; }));
    moving.lanes.forEach((map) => { map.offset.y = -(now / 700) % 1; });
  }

  pose({ id, other, x, y, z, yaw, pitch }, now, dt) {
    const { model, flags, hp } = other;
    const { group, upper, head, legs, ring, bubble, light, tag, shadow } = model;
    const floor = groundAt(this.map, x, z, y);
    const air = Math.min(1, Math.max(0, y - floor - 0.1) * 2);
    const moved = Math.hypot(x - group.position.x, z - group.position.z);
    const pace = dt > 0 && moved < 1 ? moved / dt : 0;
    other.pace = (other.pace ?? 0) + (pace - (other.pace ?? 0)) * Math.min(1, dt * 9);
    model.stride += Math.min(moved, 0.4) * 3.3;
    group.visible = !(flags & 4);
    group.position.set(x, y, z);
    shadow.position.y = floor - y + 0.015;
    shadow.scale.setScalar(1 - Math.min(0.6, (y - floor) * 0.12));
    group.rotation.y = yaw;
    const swing = Math.min(1, other.pace / 2.5) * 0.65;
    legs.forEach((leg, i) => {
      const phase = Math.sin(model.stride + i * Math.PI);
      leg.rotation.x = phase * swing * (1 - air) + (i ? 0.75 : 0.3) * air;
      leg.shin.rotation.x = -Math.max(0, -Math.cos(model.stride + i * Math.PI)) * swing * 1.2 * (1 - air) - 0.9 * air;
    });
    upper.position.y = 0.92 + Math.abs(Math.sin(model.stride)) * swing * 0.05 + Math.sin(now / 600 + id) * 0.008;
    upper.rotation.x = pitch * 0.55;
    head.rotation.x = pitch * 0.4;
    ring.visible = !!(flags & 8);
    bubble.visible = !!(flags & 1);
    light.color.setHex(flags & 2 ? 0xd8ff3e : 0x7fd4ff);
    tag.write(this.name(id), hp);
    tag.visible = Math.hypot(x - this.x, z - this.z) < 30;
  }

  drawRadar(canvas) {
    if (!this.map) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const scale = size / 2 / (this.map.half * 0.6 + 4);
    const { half } = this.map;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, 7);
    ctx.fillStyle = '#1b1424cc';
    ctx.fill();
    ctx.clip();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(this.yaw);
    ctx.scale(scale, scale);
    ctx.translate(-this.x, -this.z);
    ctx.fillStyle = '#7a63a0';
    for (const b of this.map.boxes) {
      ctx.globalAlpha = b.y ? 0.45 : 1;
      ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    }
    ctx.globalAlpha = 1;
    for (const [list, color, wide] of [[this.map.pads, '#ffb02e', 1], [this.map.warps, '#7fd4ff', 1.4], [this.map.cells.filter((_, i) => this.built.cells[i].visible), '#ff5a1f', 0.8]]) {
      ctx.fillStyle = color;
      for (const p of list) {
        ctx.beginPath();
        ctx.arc(p.x, p.z, wide, 0, 7);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#ff5a47';
    ctx.lineWidth = 0.4;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    this.map.pickups.forEach((p, i) => {
      if (!this.built.items[i].visible) return;
      const wide = p.kind === 'mega' ? 2.2 : 1.1;
      ctx.fillStyle = { heal: '#6ef2a0', charge: '#ffd23e', mega: '#ffffff' }[p.kind];
      ctx.fillRect(p.x - wide / 2, p.z - wide / 2, wide, wide);
    });
    ctx.fillStyle = '#ff5a47';
    for (const s of this.seen ?? []) {
      if (s.other.flags & 4) continue;
      ctx.beginPath();
      ctx.arc(s.x, s.z, 0.85, 0, 7);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#d8ff3e';
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2 - 9);
    ctx.lineTo(size / 2 + 6, size / 2 + 7);
    ctx.lineTo(size / 2 - 6, size / 2 + 7);
    ctx.fill();
  }
}
