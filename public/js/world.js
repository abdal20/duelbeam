import { THREE, disposeTree, makePickup } from './scene.js';
import { WEAPONS, FINISHES, MAX_HP } from './rules.js';
import { BOXES, PICKUPS, HALF, EYE, SPEED, settle, castShot, aimFrom } from './world-map.js';

const DELAY = 140;
const SEND_MS = 66;
const INK = 0x1b1424;
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const LOOKS = {
  core: { body: 0x5a4286, edge: 0xd8ff3e }, wall: { body: 0x46335f, edge: 0x7fd4ff }, crate: { body: 0x8a5a3c, edge: 0xffb02e }, pillar: { body: 0x3a2c50, edge: 0xff6fb5 },
};

function floorMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3b2d50';
  ctx.fillRect(0, 0, 256, 256);
  for (const [x, y, c] of [[0, 0, '#40315700'], [128, 0, '#453560'], [0, 128, '#453560']]) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 128, 128);
  }
  ctx.strokeStyle = '#6b5590';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  ctx.strokeRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(HALF / 2, HALF / 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function skyMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const fill = ctx.createLinearGradient(0, 0, 0, 512);
  [[0, '#170f24'], [0.32, '#3a2458'], [0.46, '#93486f'], [0.505, '#ff9a6b'], [0.52, '#4a2f5e'], [1, '#1b1424']].forEach(([at, c]) => fill.addColorStop(at, c));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 16, 512);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function buildArena() {
  const group = new THREE.Group();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 24), new THREE.MeshBasicMaterial({ map: skyMap(), side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ map: floorMap(), roughness: 0.95, metalness: 0, envMapIntensity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(95, 32), new THREE.MeshBasicMaterial({ color: INK }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.4;
  group.add(sky, ground, floor);
  for (const [radius, color] of [[4.6, 0xd8ff3e], [10.6, 0x7fd4ff]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.08, 72), glow(color, 0.55));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    group.add(ring);
  }
  const solid = (x, z, w, d, h, { body, edge }) => {
    const shape = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: body, roughness: 0.5, metalness: 0.25 }));
    mesh.position.set(x, h / 2, z);
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(shape), new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: 0.75, toneMapped: false }));
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.06, d + 0.03), glow(edge));
    band.position.y = h / 2 - 0.16;
    mesh.add(lines, band);
    group.add(mesh);
  };
  for (const b of BOXES) solid(b.x, b.z, b.w, b.d, b.h, LOOKS[b.kind]);
  const rim = { body: 0x33254a, edge: 0xff5a47 };
  for (const s of [-1, 1]) {
    solid(0, s * (HALF + 0.5), HALF * 2 + 2, 1, 3.6, rim);
    solid(s * (HALF + 0.5), 0, 1, HALF * 2, 3.6, rim);
  }
  let seed = 11;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x2a1c3e, fog: false }), 46);
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false }), 46);
  const at = new THREE.Object3D();
  for (let i = 0; i < 46; i += 1) {
    const a = (i / 46) * Math.PI * 2 + random() * 0.1;
    const far = 42 + random() * 34;
    const [w, h] = [3 + random() * 6, 7 + random() * 22];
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
  return group;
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
    this.arena = buildArena();
    this.pickups = PICKUPS.map((p) => {
      const item = makePickup(p.kind);
      item.position.set(p.x, 0.8, p.z);
      item.scale.setScalar(1.5);
      this.arena.add(item);
      return item;
    });
    scene.world.add(this.arena);
    scene.world.fog = new THREE.Fog(0x4a2f5e, 26, 75);
    scene.camera.far = 130;
    scene.takeOver(this);
    this.beams = Array.from({ length: 14 }, () => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 6), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      mesh.visible = false;
      this.arena.add(mesh);
      return { mesh, life: 0 };
    });
    this.nextBeam = 0;
    this.names = new Map();
    this.others = new Map();
    this.list = [];
    Object.assign(this, { x: 0, z: 0, yaw: 0, pitch: 0, seq: 0, speed: 0, bob: 0, offset: null, sentAt: 0, alive: false, phase: 'live', motion: true, dead: false });
    this.stick = { x: 0, y: 0 };
    this.keys = new Set();
  }

  dispose() {
    this.others.forEach(({ model }) => dropFighter(model));
    disposeTree(this.arena);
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
      Object.assign(this, { x: msg.x, z: msg.z, seq: msg.seq });
      if (msg.yaw !== undefined) Object.assign(this, { yaw: msg.yaw, pitch: 0 });
      if (msg.fresh) {
        this.dead = false;
        this.events.fresh();
      }
    } else if (msg.t === 'snap') this.onSnap(msg);
    else if (msg.t === 'pickups') msg.off.forEach((id) => { this.pickups[id].visible = false; });
    else if (msg.t === 'pickup') {
      this.pickups[msg.id].visible = msg.on;
      if (msg.by === this.you) this.events.picked(PICKUPS[msg.id].kind);
    } else if (msg.t === 'shot') this.onShot(msg);
    else if (msg.t === 'hurt') {
      this.hurtAt = performance.now();
      this.hurtFrom = [msg.x, msg.z];
      this.events.hurt(msg);
    } else if (msg.t === 'tagged') {
      const other = this.others.get(msg.who);
      const at = msg.who === this.you ? null : other?.model.group.position;
      if (at) {
        const spot = new THREE.Vector3(at.x, 1.1, at.z);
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
    for (const [id, x, z, yaw, pitch, hp, flags, gun] of msg.p) {
      if (id === this.you) {
        this.alive = !(flags & 4);
        this.safe = !!(flags & 8);
        this.events.self({ hp, shield: msg.me[0], charge: msg.me[1], shieldUsed: !!msg.me[2] });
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
      other.past.push({ t: msg.now, x, z, yaw, pitch });
      if (other.past.length > 14) other.past.shift();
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
      out.push({ id, other, x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part, yaw: a.yaw + turn(a.yaw, b.yaw) * part, pitch: a.pitch + (b.pitch - a.pitch) * part });
    }
    return out;
  }

  aimed(assist) {
    const open = this.seen?.filter((s) => !(s.other.flags & 12)) ?? [];
    return castShot([this.x, EYE, this.z], aimFrom(this.yaw, this.pitch), open, assist).hit;
  }

  shot() {
    return { y: this.yaw, p: this.pitch, at: Math.round(this.serverNow(performance.now()) - DELAY) };
  }

  hurtAngle(now) {
    if (!this.hurtFrom || now - this.hurtAt > 1100) return null;
    const side = turn(this.yaw, Math.atan2(-(this.hurtFrom[0] - this.x), -(this.hurtFrom[1] - this.z)));
    return -Math.PI / 2 - side;
  }

  walk(dt) {
    let { x: sx, y: sy } = this.stick;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) sy = -1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) sy = 1;
    if (this.keys.has('KeyA')) sx = -1;
    if (this.keys.has('KeyD')) sx = 1;
    const push = Math.min(1, Math.hypot(sx, sy));
    const wanted = this.alive && this.phase === 'live' && push > 0.12 ? push * SPEED : 0;
    this.speed += (wanted - this.speed) * Math.min(1, dt * 12);
    if (!wanted) return;
    const a = Math.atan2(sx, -sy);
    const heading = this.yaw - a;
    const step = this.speed * dt;
    [this.x, this.z] = settle(this.x - Math.sin(heading) * step, this.z - Math.cos(heading) * step);
    this.bob += step;
  }

  update(now, dt, send) {
    this.walk(dt);
    if (now - this.sentAt > SEND_MS && this.you) {
      this.sentAt = now;
      send({ t: 'move', x: Math.round(this.x * 1000) / 1000, z: Math.round(this.z * 1000) / 1000, y: Math.round(this.yaw * 1000) / 1000, p: Math.round(this.pitch * 1000) / 1000, s: this.seq });
    }
    const { camera } = this.scene;
    this.low = (this.low ?? 0) + ((this.dead ? 1 : 0) - (this.low ?? 0)) * Math.min(1, dt * 5);
    camera.position.set(this.x, EYE + Math.sin(this.bob * 3.4) * 0.03 - this.low * 1.05, this.z);
    camera.rotation.set(this.pitch, this.yaw, this.low * 0.5, 'YXZ');
    this.seen = this.spots(now);
    for (const spot of this.seen) this.pose(spot, now, dt);
    for (const beam of this.beams) {
      beam.life = Math.max(0, beam.life - dt * 7);
      beam.mesh.visible = beam.life > 0;
      beam.mesh.material.opacity = beam.life;
    }
    this.pickups.forEach((item, i) => {
      item.rotation.y += dt * 1.6;
      item.position.y = 0.8 + Math.sin(now / 500 + i) * 0.08;
    });
  }

  pose({ id, other, x, z, yaw, pitch }, now, dt) {
    const { model, flags, hp } = other;
    const { group, upper, head, legs, ring, bubble, light, tag } = model;
    const moved = Math.hypot(x - group.position.x, z - group.position.z);
    const pace = dt > 0 && moved < 1 ? moved / dt : 0;
    other.pace = (other.pace ?? 0) + (pace - (other.pace ?? 0)) * Math.min(1, dt * 9);
    model.stride += Math.min(moved, 0.4) * 3.3;
    group.visible = !(flags & 4);
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    const swing = Math.min(1, other.pace / 2.5) * 0.65;
    legs.forEach((leg, i) => {
      const phase = Math.sin(model.stride + i * Math.PI);
      leg.rotation.x = phase * swing;
      leg.shin.rotation.x = -Math.max(0, -Math.cos(model.stride + i * Math.PI)) * swing * 1.2;
    });
    upper.position.y = 0.92 + Math.abs(Math.sin(model.stride)) * swing * 0.05 + Math.sin(now / 600 + id) * 0.008;
    upper.rotation.x = pitch * 0.55;
    head.rotation.x = pitch * 0.4;
    ring.visible = !!(flags & 8);
    bubble.visible = !!(flags & 1);
    light.color.setHex(flags & 2 ? 0xd8ff3e : 0x7fd4ff);
    tag.write(this.name(id), hp);
    tag.visible = Math.hypot(x - this.x, z - this.z) < 24;
  }

  drawRadar(canvas) {
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const scale = size / 2 / 17;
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
    for (const b of BOXES) ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    ctx.strokeStyle = '#ff5a47';
    ctx.lineWidth = 0.4;
    ctx.strokeRect(-HALF, -HALF, HALF * 2, HALF * 2);
    PICKUPS.forEach((p, i) => {
      if (!this.pickups[i].visible) return;
      ctx.fillStyle = p.kind === 'heal' ? '#6ef2a0' : '#ffd23e';
      ctx.fillRect(p.x - 0.5, p.z - 0.5, 1, 1);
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
