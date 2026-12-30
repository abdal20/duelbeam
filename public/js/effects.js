import { THREE } from './scene.js';
import { Shape } from './surfaces.js';
import { rollBomb, groundAt, floorAt } from './world-map.js';

const up = new THREE.Vector3(0, 1, 0);
const front = new THREE.Vector3(0, 0, 1);

export function hitSpot(map, from, dir, reach) {
  const p = [0, 1, 2].map((i) => from[i] + dir[i] * reach);
  const floor = floorAt(map, p[0], p[2]);
  if (!map.land && p[1] < 0.03) return { p: [p[0], 0, p[2]], n: [0, 1, 0], kind: 'ground' };
  if (map.land && Math.abs(p[1] - floor) < 0.09) {
    const n = new THREE.Vector3(floorAt(map, p[0] - 0.3, p[2]) - floorAt(map, p[0] + 0.3, p[2]), 0.6, floorAt(map, p[0], p[2] - 0.3) - floorAt(map, p[0], p[2] + 0.3)).normalize();
    return { p: [p[0], floor, p[2]], n: n.toArray(), kind: groundKind(map, p[0], p[2]) };
  }
  for (const b of map.boxes) {
    const off = [p[0] - b.x, p[1] - b.y - b.h / 2, p[2] - b.z];
    const half = [b.w / 2, b.h / 2, b.d / 2];
    if (off.some((v, i) => Math.abs(v) > half[i] + 0.04)) continue;
    const axis = off.map((v, i) => half[i] - Math.abs(v)).reduce((best, v, i, all) => (v < all[best] ? i : best), 0);
    const n = [0, 0, 0];
    n[axis] = Math.sign(off[axis]);
    return { p, n, kind: b.kind };
  }
  return null;
}

/* What the bare floor is made of. Only Frostbite Outpost has more than one kind. */
const FLOORS = { tiles: 'stone', slab: 'stone', planks: 'wood' };
export function groundKind(map, x, z) {
  if (map.id !== 'frost') return 'stone';
  if (floorAt(map, x, z) < -0.5) return 'stone';
  if (map.iceAt(x, z)) return 'ice';
  return FLOORS[map.rooms.find(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)?.[4]] ?? 'snow';
}

export const soundOf = (mapId, kind) => {
  if (mapId === 'frost') {
    if (['snow', 'ice', 'wood', 'stone'].includes(kind)) return kind;
    if (['crate', 'cabin', 'plankroof', 'deck', 'cap', 'planks', 'trunk', 'boat', 'bags'].includes(kind)) return 'wood';
    return ['concrete', 'vault', 'rock'].includes(kind) ? 'stone' : 'metal';
  }
  if (mapId === 'harbor') {
    if (['stone', 'wood', 'metal'].includes(kind)) return kind;
    if (['crate', 'cargo', 'planks', 'pile', 'hut', 'nets'].includes(kind)) return 'wood';
    return ['concrete', 'vault', 'base', 'curb', 'depot', 'depotroof', 'officeroof', 'ground'].includes(kind) ? 'stone' : 'metal';
  }
  if (kind === 'crate') return 'wood';
  if (['lime', 'pink', 'orange', 'blue', 'bridge', 'tower', 'pillar'].includes(kind)) return 'metal';
  return 'stone';
};

export function surfaceUnder(map, x, z, y) {
  if (map.land && y - floorAt(map, x, z) < 0.06) return groundKind(map, x, z);
  if (!map.land && y < 0.05) return 'stone';
  const b = map.boxes.find((q) => Math.abs(q.y + q.h - y) < 0.08 && Math.abs(x - q.x) < q.w / 2 + 0.3 && Math.abs(z - q.z) < q.d / 2 + 0.3);
  return map.id === 'frost' && ['roof', 'arch', 'plankroof', 'vault'].includes(b?.kind) ? 'snow' : soundOf(map.id, b?.kind);
}

class Smoke {
  constructor(parent, count, light) {
    this.count = count;
    this.next = 0;
    this.live = 0;
    this.items = Array.from({ length: count }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, grow: 1, fade: 1, alpha: 0 }));
    this.geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['look', 4], ['tint', 3]]) this.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { tall: { value: 800 }, lightWay: { value: light } },
      vertexShader: 'attribute vec4 look; attribute vec3 tint; uniform float tall; varying vec4 vLook; varying vec3 vTint; void main() { vLook = look; vTint = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); vLook.y *= smoothstep(0.5, 2.0, -p.z); gl_Position = projectionMatrix * p; gl_PointSize = min(420.0, look.x * tall * projectionMatrix[1][1] * 0.5 / max(0.1, -p.z)); }',
      fragmentShader: `varying vec4 vLook; varying vec3 vTint;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float value(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec2 p = gl_PointCoord - 0.5; float c = cos(vLook.z), s = sin(vLook.z); p = mat2(c, -s, s, c) * p; float n = value(p * 5.0 + vLook.w) * 0.6 + value(p * 11.0 + vLook.w) * 0.4; float d = length(p) * 2.0; float a = smoothstep(1.0, 0.25, d + (n - 0.5) * 0.9) * vLook.y; if (a < 0.004) discard; float lit = 0.72 + 0.45 * (0.5 - gl_PointCoord.y) + (n - 0.5) * 0.4; gl_FragColor = vec4(vTint * lit, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 3;
    this.color = new THREE.Color();
    parent.add(this.points);
  }

  puff(x, y, z, { amount = 1, spread = 0.2, rise = 0.4, burst = 0, size = 0.5, grow = 1.4, time = 1, alpha = 0.35, tint = 0x9a9088 } = {}) {
    this.color.set(tint);
    for (let k = 0; k < amount; k += 1) {
      const i = this.next;
      this.next = (i + 1) % this.count;
      const a = Math.random() * 7;
      const r = Math.random();
      Object.assign(this.items[i], { life: 1, x: x + Math.cos(a) * spread * r, y: y + Math.random() * spread * 0.6, z: z + Math.sin(a) * spread * r, vx: Math.cos(a) * burst * (0.5 + r), vy: rise * (0.5 + Math.random()), vz: Math.sin(a) * burst * (0.5 + r), size: size * (0.7 + Math.random() * 0.6), grow, fade: 1 / (time * (0.7 + Math.random() * 0.6)), alpha });
      this.geometry.attributes.tint.setXYZ(i, this.color.r, this.color.g, this.color.b);
      this.geometry.attributes.look.setZ(i, a);
      this.geometry.attributes.look.setW(i, Math.random() * 50);
    }
    this.geometry.attributes.tint.needsUpdate = true;
    this.points.visible = true;
  }

  update(dt, tall) {
    if (!this.points.visible) return;
    this.material.uniforms.tall.value = tall;
    const { position, look } = this.geometry.attributes;
    const drag = Math.exp(-dt * 2.2);
    let live = 0;
    this.items.forEach((s, i) => {
      if (s.life <= 0) return;
      s.life = Math.max(0, s.life - dt * s.fade);
      s.vx *= drag;
      s.vz *= drag;
      s.vy *= Math.exp(-dt * 0.8);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      position.setXYZ(i, s.x, s.y, s.z);
      look.setX(i, s.size * (1 + s.grow * (1 - s.life)));
      look.setY(i, s.alpha * Math.min(1, (1 - s.life) * 10) * s.life);
      live += s.life > 0 ? 1 : 0;
    });
    position.needsUpdate = look.needsUpdate = true;
    this.points.visible = live > 0;
  }
}

class Marks {
  constructor(parent, count) {
    this.count = count;
    this.next = 0;
    this.ages = new Float32Array(count).fill(99);
    const plane = new THREE.PlaneGeometry(1, 1);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    plane.setAttribute('info', this.info);
    this.mesh = new THREE.InstancedMesh(plane, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'attribute vec4 info; varying vec4 vInfo; varying vec2 vAt; void main() { vInfo = info; vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec4 vInfo; varying vec2 vAt;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float value(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() { float r = length(vAt); float a = atan(vAt.y, vAt.x); float n = value(vec2(cos(a), sin(a)) * 2.6 + vInfo.xy * 30.0) * 0.5; float age = vInfo.w; float soot = smoothstep(0.95, 0.12, r + n) * 0.82; float hot = smoothstep(0.42, 0.0, r + n * 0.4) * exp(-age * 2.4); float fade = smoothstep(14.0, 9.0, age);
          vec3 glow = vec3(vInfo.xyz) * hot * 2.6; gl_FragColor = vec4(vec3(0.012, 0.01, 0.012) + glow, max(soot, hot) * fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.at = new THREE.Object3D();
    this.normal = new THREE.Vector3();
    this.color = new THREE.Color();
    this.at.scale.setScalar(0);
    this.at.updateMatrix();
    for (let i = 0; i < count; i += 1) this.mesh.setMatrixAt(i, this.at.matrix);
    parent.add(this.mesh);
  }

  add(p, n, size, color) {
    const i = this.next;
    this.next = (i + 1) % this.count;
    this.normal.set(...n);
    this.at.position.set(...p).addScaledVector(this.normal, 0.018);
    this.at.quaternion.setFromUnitVectors(front, this.normal);
    this.at.rotateZ(Math.random() * 7);
    this.at.scale.setScalar(size);
    this.at.updateMatrix();
    this.mesh.setMatrixAt(i, this.at.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.color.set(color);
    this.info.setXYZW(i, this.color.r + 0.02, this.color.g + 0.02, this.color.b + 0.02, 0);
    this.ages[i] = 0;
  }

  update(dt) {
    let live = false;
    for (let i = 0; i < this.count; i += 1) {
      if (this.ages[i] > 14) continue;
      this.ages[i] += dt;
      this.info.setW(i, this.ages[i]);
      live = true;
    }
    this.mesh.visible = live;
    if (live) this.info.needsUpdate = true;
  }
}

/* Footprints in the snow. The oldest one is reused, and each fades by itself. */
class Prints {
  constructor(parent, count, tint) {
    this.count = count;
    this.next = 0;
    this.now = { value: 0 };
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.born = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(-99), 1);
    plane.setAttribute('born', this.born);
    this.mesh = new THREE.InstancedMesh(plane, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { now: this.now, tint: { value: new THREE.Color(tint) } },
      vertexShader: 'attribute float born; uniform float now; varying float vAge; varying vec2 vAt; void main() { vAge = now - born; vAt = vec2(uv.x * 2.0 - 1.0, uv.y * 2.0 - 1.0); gl_Position = vAge < 45.0 ? projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }',
      fragmentShader: `uniform vec3 tint; varying float vAge; varying vec2 vAt;
        void main() { vec2 p = vAt * vec2(1.0, 1.0); float sole = length((p - vec2(0.0, 0.28)) * vec2(1.7, 1.55)) - 0.9; float heel = length((p + vec2(0.0, 0.62)) * vec2(2.1, 2.7)) - 0.85; float d = min(sole, heel); float dent = smoothstep(0.1, -0.18, d); float tread = 0.82 + 0.18 * step(0.5, fract(p.y * 5.0)); float rim = smoothstep(0.34, 0.08, d) * (1.0 - dent);
          float a = (dent * tread * 0.5 + rim * 0.06) * smoothstep(45.0, 25.0, vAge); gl_FragColor = vec4(mix(vec3(0.95), tint, step(0.05, dent)), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.at = new THREE.Object3D();
    this.tip = new THREE.Quaternion();
    parent.add(this.mesh);
  }

  add(map, x, y, z, yaw) {
    const i = this.next;
    this.next = (i + 1) % this.count;
    const n = new THREE.Vector3(floorAt(map, x - 0.2, z) - floorAt(map, x + 0.2, z), 0.4, floorAt(map, x, z - 0.2) - floorAt(map, x, z + 0.2)).normalize();
    this.at.position.set(x, y + 0.02, z);
    this.at.quaternion.setFromAxisAngle(up, yaw).premultiply(this.tip.setFromUnitVectors(up, n));
    this.at.scale.set(0.17, 1, 0.36);
    this.at.updateMatrix();
    this.mesh.setMatrixAt(i, this.at.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.born.setX(i, this.now.value);
    this.born.needsUpdate = true;
  }
}

class Chunks {
  constructor(parent, count, geometry, material) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.at = new THREE.Object3D();
    this.spin = new THREE.Quaternion();
    this.flat = new THREE.Quaternion();
    this.axis = new THREE.Vector3();
    this.items = Array.from({ length: count }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, turn: new THREE.Quaternion(), size: 0, life: 0, asleep: true }));
    this.next = 0;
    this.items.forEach((_, i) => {
      this.write(i);
      this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    });
    parent.add(this.mesh);
  }

  write(i) {
    const c = this.items[i];
    this.at.position.set(c.x, c.y, c.z);
    this.at.quaternion.copy(c.turn);
    this.at.scale.setScalar(c.size * Math.min(1, c.life * 2));
    this.at.updateMatrix();
    this.mesh.setMatrixAt(i, this.at.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  add(x, y, z, vx, vy, vz, size, life, color) {
    const i = this.next;
    this.next = (i + 1) % this.items.length;
    const c = this.items[i];
    Object.assign(c, { x, y, z, vx, vy, vz, size, life, asleep: false });
    c.turn.random();
    this.mesh.setColorAt(i, new THREE.Color(color));
    this.mesh.instanceColor.needsUpdate = true;
    return i;
  }

  shove(x, z, y, force, radius) {
    let moved = false;
    for (const c of this.items) {
      const [dx, dy, dz] = [c.x - x, c.y - y, c.z - z];
      const far = Math.hypot(dx, dy, dz);
      if (c.life <= 0 || far > radius) continue;
      const push = force * (1 - (far / radius) * 0.6);
      const flat = Math.hypot(dx, dz) || 1;
      c.vx += (dx / flat) * push;
      c.vz += (dz / flat) * push;
      c.vy += push * 0.55;
      c.asleep = false;
      moved = true;
    }
    return moved;
  }

  update(map, dt, bounced) {
    this.items.forEach((c, i) => {
      if (c.asleep || c.life <= 0) return;
      if (c.life < 1e6) c.life = Math.max(0, c.life - dt);
      const [vx, vy, vz] = [c.vx, c.vy, c.vz];
      rollBomb(map, c, dt);
      if (vy < -2.5 && c.vy > 0) bounced?.(c, -vy);
      const speed = Math.hypot(c.vx, c.vz);
      if (speed + Math.abs(vy) > 0.5) {
        this.axis.set(vz, 0, -vx).normalize();
        if (this.axis.lengthSq() < 0.1) this.axis.set(1, 0, 0);
        this.spin.setFromAxisAngle(this.axis, Math.hypot(vx, vz) * dt * 5 + (Math.abs(c.vy) > 0.6 ? dt * 4 : 0));
        c.turn.premultiply(this.spin);
      }
      if (speed < 1.1 && Math.abs(c.vy) < 1.6) {
        this.axis.copy(up).applyQuaternion(c.turn);
        const straight = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]].map((v) => new THREE.Vector3(...v)).reduce((best, v) => (v.applyQuaternion(c.turn).y > best.y ? v : best), new THREE.Vector3(0, -2, 0));
        this.flat.setFromUnitVectors(straight, up);
        c.turn.slerp(this.flat.multiply(c.turn), Math.min(1, dt * 12));
        const drag = Math.exp(-dt * 6);
        c.vx *= drag;
        c.vz *= drag;
        if (speed < 0.05 && Math.abs(c.vy) < 0.4 && straight.y > 0.999 && c.life > 1e5) {
          c.asleep = true;
          c.y = groundAt(map, c.x, c.z, c.y) + 0.15;
        }
      }
      this.write(i);
    });
  }
}

export class Effects {
  constructor(scene, built, map, preset) {
    this.scene = scene;
    this.map = map;
    this.detail = preset.detail;
    this.group = new THREE.Group();
    built.group.add(this.group);
    this.smoke = new Smoke(this.group, Math.round(70 * preset.detail) + 12, built.shared.sunWay.value);
    this.marks = new Marks(this.group, Math.round(40 * preset.detail) + 8);
    this.cold = map.id === 'frost';
    this.soil = { arena: 0xb08a70, harbor: 0x7c878c, frost: 0xdfe8f0 }[map.id];
    if (this.cold) this.prints = new Prints(this.group, Math.round(90 * preset.detail) + 40, 0x33465f);
    const plate = new Shape().box({ x: 0, y: -0.5, z: 0, w: 1, h: 1, d: 0.55, bevel: 0.12 }).build();
    this.plates = new Chunks(this.group, Math.round(48 * preset.detail) + 12, plate, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.45 }));
    const crate = new Shape().box({ x: 0, y: -0.15, z: 0, w: 0.3, h: 0.3, d: 0.3, bevel: 0.03, tint: 0xffffff });
    for (const s of [-1, 1]) {
      crate.box({ x: 0, y: s * 0.09 - 0.0175, z: 0, w: 0.31, h: 0.035, d: 0.31, bevel: 0.006, tint: 0x3a3540 });
      crate.box({ x: s * 0.15, y: -0.03, z: 0, w: 0.02, h: 0.06, d: 0.13, bevel: 0.006, tint: 0x2a2630 });
    }
    this.props = new Chunks(this.group, 14, crate.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }));
    const random = (() => { let s = 4177; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    let made = 0;
    for (let tries = 0; made < 14 && tries < 400; tries += 1) {
      const b = map.boxes[Math.floor(random() * map.boxes.length)];
      if (b.y > 0.1 || b.kind === 'core') continue;
      const [sx, sz] = random() > 0.5 ? [Math.sign(random() - 0.5), random() * 1.6 - 0.8] : [random() * 1.6 - 0.8, Math.sign(random() - 0.5)];
      const [x, z] = [b.x + sx * (b.w / 2) + Math.sign(sx) * (Math.abs(sx) === 1 ? 0.4 : 0), b.z + sz * (b.d / 2) + Math.sign(sz) * (Math.abs(sz) === 1 ? 0.4 : 0)];
      if (Math.abs(x) > map.half - 1 || Math.abs(z) > map.half - 1 || map.boxes.some((q) => q.y < 0.4 && Math.abs(x - q.x) < q.w / 2 + 0.25 && Math.abs(z - q.z) < q.d / 2 + 0.25)) continue;
      if ([...map.pads, ...map.cells, ...map.pickups].some((q) => Math.hypot(q.x - x, q.z - z) < 1.3)) continue;
      const floor = map.land ? groundAt(map, x, z, 0.4) : 0;
      if (floor < -0.5 || (map.land && Math.abs(floorAt(map, x + 0.3, z) - floorAt(map, x - 0.3, z)) > 0.12)) continue;
      const i = this.props.add(x, floor + 0.15, z, 0, 0, 0, 1, 1e9, [0xd8b03a, 0xb8472e, 0x3a7ea8][made % 3]);
      Object.assign(this.props.items[i], { asleep: true, home: [x, z, floor + 0.15], tint: [0xd8b03a, 0xb8472e, 0x3a7ea8][made % 3] });
      this.props.items[i].turn.setFromAxisAngle(up, random() * 7);
      this.props.write(i);
      made += 1;
    }
    if (preset.flash) {
      this.lamp = new THREE.PointLight(0xffa060, 0, 16, 1.8);
      this.group.add(this.lamp);
    }
    this.fade = 9;
  }

  light(x, y, z, color, power, fade = 9) {
    if (!this.lamp || power < this.lamp.intensity * 0.6) return;
    this.lamp.position.set(x, y, z);
    this.lamp.color.set(color);
    this.lamp.intensity = power;
    this.fade = fade;
  }

  impact(spot, color, power = 1, fx = null) {
    const [x, y, z] = spot.p;
    const n = new THREE.Vector3(...spot.n);
    const kind = soundOf(this.map.id, spot.kind);
    const at = new THREE.Vector3(x, y, z).addScaledVector(n, 0.04);
    const soft = { confetti: [0xff6fb0, 0xffcf1e, 0x36b6f0, 0x46c96a, 0x8a5cff], banana: [0xffcf1e, 0xfff3dc], duck: [0xffcf1e, 0xff7a14] }[fx];
    if (soft) {
      const count = fx === 'confetti' ? 4 : 3;
      for (let i = 0; i < count; i += 1) this.plates.add(at.x, at.y, at.z, n.x * 1.6 + (Math.random() - 0.5) * 2, 1.2 + Math.random() * 2, n.z * 1.6 + (Math.random() - 0.5) * 2, 0.045, 1.8, soft[Math.floor(Math.random() * soft.length)]);
      this.props.shove(x, z, y, 1.6, 0.55);
      return kind;
    }
    if (['bubble', 'sound'].includes(fx)) {
      this.scene.worldSparks.emit(at, 5, color, 0.7);
      this.props.shove(x, z, y, 3, 0.8);
      return kind;
    }
    this.marks.add(spot.p, spot.n, (0.16 + power * 0.14) * (kind === 'snow' ? 0.7 : 1), color);
    this.scene.worldSparks.emit(at, kind === 'metal' ? 9 : 4, kind === 'metal' ? 0xffc070 : color, kind === 'metal' ? 2 : 1.1, n, 0.8);
    this.scene.worldSparks.emit(at, 3, color, 0.8, n, 0.7);
    const tint = { metal: 0x6d7278, wood: 0x9a7650, stone: this.cold ? 0x8d9296 : this.soil, snow: 0xe6eef5, ice: 0xbfe0ee }[kind];
    if (kind === 'snow') this.smoke.puff(at.x, at.y, at.z, { amount: 2, spread: 0.08, rise: 1.5, burst: 0.7, size: 0.22, grow: 1.6, time: 0.55, alpha: 0.6, tint });
    if (kind === 'ice') for (let i = 0; i < 3 * this.detail; i += 1) this.plates.add(at.x, at.y, at.z, n.x * 2 + Math.random() - 0.5, 1.4 + Math.random() * 1.6, n.z * 2 + Math.random() - 0.5, 0.035 + Math.random() * 0.04, 1.3, 0xc4e6f2);
    this.smoke.puff(at.x, at.y, at.z, { amount: 1, spread: 0.05, rise: 0.35, size: kind === 'metal' ? 0.16 : 0.3, grow: 1.8, time: 0.6, alpha: kind === 'metal' ? 0.22 : 0.42, tint });
    if (kind === 'wood') for (let i = 0; i < 2 * this.detail; i += 1) this.plates.add(at.x, at.y, at.z, n.x * 2 + Math.random() - 0.5, 1.5 + Math.random() * 1.5, n.z * 2 + Math.random() - 0.5, 0.05, 1.4, 0xa87848);
    this.smash(x, y, z, 0.36, power * 1.6);
    this.props.shove(x, z, y, 2.6, 0.55);
    return kind;
  }

  blast(x, y, z, radius) {
    const n = Math.max(4, Math.round(12 * this.detail));
    this.smoke.puff(x, y + 0.4, z, { amount: n, spread: 1.1, burst: 3.4, rise: 1.5, size: 1.5, grow: 1.7, time: 1.7, alpha: 0.5, tint: 0x3a3230 });
    this.smoke.puff(x, y + 0.1, z, { amount: Math.round(n * 0.7), spread: 0.8, burst: 6.5, rise: 0.35, size: 0.9, grow: 2.2, time: 1.1, alpha: 0.35, tint: this.map.id === 'arena' ? 0xa87f66 : this.cold ? 0xe2eaf2 : 0x707c82 });
    const floor = groundAt(this.map, x, z, y);
    if (y - floor < 1.4) this.marks.add([x, floor, z], [0, 1, 0], radius * 0.85, 0xff6a20);
    for (let i = 0; i < 9 * this.detail; i += 1) {
      const a = Math.random() * 7;
      const s = 2 + Math.random() * 5;
      this.plates.add(x, y + 0.3, z, Math.cos(a) * s, 3 + Math.random() * 5, Math.sin(a) * s, 0.06 + Math.random() * 0.09, 1.6 + Math.random(), 0x2c2830);
    }
    this.smash(x, y, z, radius * 0.6, 4);
    this.props.shove(x, z, y, 9, radius);
    this.plates.shove(x, z, y, 5, radius);
    this.light(x, y + 1, z, 0xff8a40, 110, 5);
  }

  shatter(x, y, z, look) {
    const count = Math.round(15 * this.detail) + 5;
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * 7;
      const s = 0.8 + Math.random() * 2.6;
      this.plates.add(x + Math.cos(a) * 0.14, y + 0.3 + (i / count) * 1.4, z + Math.sin(a) * 0.14, Math.cos(a) * s, 1.4 + Math.random() * 3.4, Math.sin(a) * s, 0.09 + Math.random() * 0.13, 2.6 + Math.random() * 1.2, i % 3 ? look.shell : look.trim);
    }
    this.smoke.puff(x, y + 0.9, z, { amount: Math.round(5 * this.detail) + 1, spread: 0.3, rise: 0.9, size: 0.7, grow: 1.4, time: 1.1, alpha: 0.35, tint: 0x4a4650 });
    this.light(x, y + 1.2, z, 0x9ad4ff, 60, 7);
  }

  smash(x, y, z, reach, force) {
    this.props.items.forEach((c, i) => {
      if (c.life <= 0 || !c.home || Math.hypot(c.x - x, c.y - y, c.z - z) > reach) return;
      const count = Math.round(5 + 6 * this.detail);
      for (let k = 0; k < count; k += 1) {
        const a = Math.random() * 7;
        const s = 0.6 + Math.random() * force;
        this.plates.add(c.x + Math.cos(a) * 0.08, c.y + Math.random() * 0.12, c.z + Math.sin(a) * 0.08, Math.cos(a) * s, 1.6 + Math.random() * 2.4, Math.sin(a) * s, 0.07 + Math.random() * 0.09, 2 + Math.random() * 1.5, k % 3 ? c.tint : 0x3a3540);
      }
      this.smoke.puff(c.x, c.y, c.z, { amount: 2, spread: 0.15, rise: 0.4, size: 0.35, grow: 1.5, time: 0.8, alpha: 0.3, tint: 0x9a9088 });
      Object.assign(c, { life: 0, back: performance.now() + 24000 });
      this.props.write(i);
      this.broken?.([c.x, c.y, c.z]);
    });
  }

  mend() {
    const now = performance.now();
    this.props.items.forEach((c, i) => {
      if (c.life > 0 || !c.home || now < c.back) return;
      Object.assign(c, { x: c.home[0], y: c.home[2], z: c.home[1], vx: 0, vy: 0, vz: 0, life: 1e9, asleep: true });
      c.turn.setFromAxisAngle(up, Math.random() * 7);
      this.props.write(i);
    });
  }

  dust(x, y, z, power) {
    this.smoke.puff(x, y + 0.06, z, { amount: Math.max(1, Math.round(power * 6 * this.detail)), spread: 0.25, burst: 1.6 * power, rise: 0.2, size: 0.32, grow: 1.7, time: 0.7, alpha: 0.24 * power + 0.06, tint: this.map.id === 'arena' ? 0xb08a70 : this.cold ? 0xe6eef6 : 0x6d7a80 });
  }

  /* One foot has come down. */
  tread(kind, x, y, z, yaw, fast) {
    if (kind !== 'snow' || y - floorAt(this.map, x, z) > 0.08) return;
    this.prints?.add(this.map, x, y, z, yaw);
    if (fast) this.smoke.puff(x, y + 0.05, z, { amount: 1, spread: 0.1, burst: 0.5, rise: 0.6, size: 0.16, grow: 1.5, time: 0.45, alpha: 0.4, tint: 0xe6eef6 });
  }

  breath(x, y, z, yaw) {
    this.smoke.puff(x - Math.sin(yaw) * 0.2, y, z - Math.cos(yaw) * 0.2, { amount: 1, spread: 0.02, rise: 0.12, burst: 0.12, size: 0.13, grow: 2.2, time: 1.1, alpha: 0.2, tint: 0xeef4fa });
  }

  /* A whole ice wall comes down. */
  breakIce(b) {
    const count = Math.round(26 * this.detail) + 8;
    for (let i = 0; i < count; i += 1) {
      const [x, y, z] = [b.x + (Math.random() - 0.5) * b.w, b.y + Math.random() * b.h, b.z + (Math.random() - 0.5) * b.d];
      this.plates.add(x, y, z, (Math.random() - 0.5) * 3.4, 0.6 + Math.random() * 2.2, (Math.random() - 0.5) * 3.4, 0.08 + Math.random() * 0.2, 3 + Math.random() * 1.6, [0xc4e6f2, 0x9fd0e2, 0xeaf6fb][i % 3]);
    }
    this.smoke.puff(b.x, b.y + b.h * 0.35, b.z, { amount: Math.round(5 * this.detail) + 2, spread: Math.max(b.w, b.d) * 0.4, burst: 1.1, rise: 0.5, size: 0.9, grow: 1.4, time: 1.1, alpha: 0.4, tint: 0xe6f2f8 });
    this.light(b.x, b.y + 1, b.z, 0x9adcff, 30, 6);
  }

  /* A wooden box bursts into boards and dust. */
  breakCrate(b) {
    const count = Math.round(24 * this.detail) + 10;
    for (let i = 0; i < count; i += 1) {
      const [x, y, z] = [b.x + (Math.random() - 0.5) * b.w, b.y + Math.random() * b.h, b.z + (Math.random() - 0.5) * b.d];
      this.plates.add(x, y, z, (Math.random() - 0.5) * 5, 1 + Math.random() * 3.4, (Math.random() - 0.5) * 5, 0.1 + Math.random() * 0.24, 3 + Math.random() * 1.6, [0xb98a55, 0x8f6a40, 0xd6a468, 0xff7a2a][i % 4]);
    }
    this.smoke.puff(b.x, b.y + b.h * 0.4, b.z, { amount: Math.round(7 * this.detail) + 3, spread: b.w * 0.5, burst: 1.6, rise: 0.5, size: 0.8, grow: 1.6, time: 1.1, alpha: 0.4, tint: 0x9a8468 });
  }

  /* Water thrown up by feet, falls and waves against the quay. */
  splash(x, y, z, power = 1) {
    this.smoke.puff(x, y + 0.05, z, { amount: Math.round((3 + power * 9) * this.detail) + 2, spread: 0.18 + power * 0.25, burst: 0.7 + power * 1.5, rise: 0.9 + power * 1.9, size: 0.16 + power * 0.2, grow: 1.5, time: 0.42 + power * 0.3, alpha: 0.5, tint: 0xb9d6da });
  }

  update(dt, tall, bounced) {
    if (this.prints) this.prints.now.value += dt;
    this.smoke.update(dt, tall);
    this.marks.update(dt);
    this.plates.update(this.map, dt);
    this.props.update(this.map, dt, bounced);
    this.mend();
    if (this.lamp) this.lamp.intensity = this.lamp.intensity < 0.05 ? 0 : this.lamp.intensity * Math.exp(-dt * this.fade);
  }
}
