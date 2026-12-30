import { THREE, halo } from './scene.js';
import { Shape } from './surfaces.js';
import { POWERS, POWER_SPOTS, powerOf } from './powers.js';
import { canSee, floorAt } from './world-map.js';

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const NOISE = 'float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float value(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }';
const additive = (uniforms, vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, ...extra });
const RIM = 'varying vec3 vN; varying vec3 vE; varying vec3 vP; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }';

/* One simple shape for each power, so they can be told apart without reading. */
export const SIGNS = { dash: 'boost', guard: 'shield', ghost: 'ghost', leap: 'jump', frost: 'snow', pull: 'orbit', second: 'heart', drive: 'drive' };
const shapeOf = (id) => {
  const s = new Shape();
  const m = (x, y, z, sx = 1, sy = sx, sz = sx, rz = 0, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz));
  const c = POWERS[id].color;
  if (id === 'dash') s.add(new THREE.OctahedronGeometry(0.13), m(0.03, 0.09, 0, 0.6, 1.4, 0.6, -0.4), c).add(new THREE.OctahedronGeometry(0.13), m(-0.03, -0.09, 0, 0.6, 1.4, 0.6, -0.4), c);
  else if (id === 'guard') s.add(new THREE.CylinderGeometry(0.17, 0.09, 0.07, 6).rotateX(Math.PI / 2), m(0, 0, 0), c);
  else if (id === 'ghost') { s.add(new THREE.SphereGeometry(0.13, 14, 10, 0, 7, 0, 1.6), m(0, 0.03, 0), c).add(new THREE.CylinderGeometry(0.13, 0.15, 0.13, 14), m(0, -0.03, 0), c); for (const x of [-0.05, 0.05]) s.add(new THREE.SphereGeometry(0.026, 8, 6), m(x, 0.05, 0.12), 0x1a1230); }
  else if (id === 'leap') for (const y of [-0.08, 0.02, 0.12]) s.add(new THREE.ConeGeometry(0.15 - y * 0.3, 0.09, 4), m(0, y, 0), c);
  else if (id === 'frost') for (let i = 0; i < 3; i += 1) s.add(new THREE.BoxGeometry(0.34, 0.05, 0.05), m(0, 0, 0, 1, 1, 1, (i * Math.PI) / 3), c).add(new THREE.OctahedronGeometry(0.05), m(Math.cos((i * Math.PI) / 3) * 0.17, Math.sin((i * Math.PI) / 3) * 0.17, 0), 0xffffff);
  else if (id === 'pull') s.add(new THREE.SphereGeometry(0.09, 14, 10), m(0, 0, 0), 0x2a0f3a).add(new THREE.TorusGeometry(0.16, 0.022, 8, 30), m(0, 0, 0, 1, 1, 1, 0.3, 1.2), c).add(new THREE.TorusGeometry(0.12, 0.014, 8, 30), m(0, 0, 0, 1, 1, 1, -0.5, 1.5), 0xffffff);
  else if (id === 'second') { for (const x of [-0.062, 0.062]) s.add(new THREE.SphereGeometry(0.085, 14, 10), m(x, 0.05, 0, 1, 1, 0.7), c); s.add(new THREE.ConeGeometry(0.135, 0.2, 14).rotateX(Math.PI), m(0, -0.07, 0, 1, 1, 0.62), c); }
  else for (const [x, y] of [[-0.09, 0], [0.02, 0], [0.13, 0]]) s.add(new THREE.BoxGeometry(0.045, 0.15, 0.05), m(x, y + 0.05, 0, 1, 1, 1, 0.7), c).add(new THREE.BoxGeometry(0.045, 0.15, 0.05), m(x, y - 0.05, 0, 1, 1, 1, -0.7), c);
  return s.build();
};

/* Everything about superpowers that can be seen in a World match. The server decides, this only shows it. */
export class PowersView {
  constructor(world) {
    this.world = world;
    this.on = false;
    this.spots = [];
    this.waves = [];
    this.orbs = [];
    this.streaks = [];
    this.auras = new Map();
    this.mine = { held: null, uses: 0, power: null, left: 0, cool: 0 };
    this.group = new THREE.Group();
    world.scene.world.add(this.group);
    this.look = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) });
    this.shapes = new Map();
    this.slowUntil = 0;
  }

  shape(id) {
    if (!this.shapes.has(id)) this.shapes.set(id, shapeOf(id));
    return this.shapes.get(id);
  }

  setSpots({ on, all }) {
    this.clear();
    this.on = on;
    const { map } = this.world;
    if (!on || !map) return;
    (POWER_SPOTS[map.id] ?? []).forEach(([x, z, y]) => {
      const spot = { x, z, y: y ?? floorAt(map, x, z), kind: null, group: new THREE.Group() };
      spot.group.position.set(x, spot.y, z);
      spot.base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.07, 6), new THREE.MeshStandardMaterial({ color: 0x232b31, roughness: 0.4, metalness: 0.7 }));
      spot.base.position.y = 0.035;
      spot.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false }));
      spot.ring.position.y = 0.08;
      spot.pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.6, 6, 1, true).translate(0, 1.3, 0), additive({ tint: { value: new THREE.Color() }, time: { value: 0 } }, 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', 'uniform vec3 tint; uniform float time; varying vec2 vU; void main() { float up = 1.0 - vU.y; float lines = smoothstep(0.8, 1.0, fract(vU.y * 5.0 - time * 0.7)); gl_FragColor = vec4(tint * up * up * (0.16 + lines * 0.5), 1.0); }'));
      spot.item = new THREE.Mesh(this.shape('dash'), this.look);
      spot.shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), additive({ tint: { value: new THREE.Color() } }, RIM, 'uniform vec3 tint; varying vec3 vN; varying vec3 vE; varying vec3 vP; void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vE))), 2.4); gl_FragColor = vec4(tint * rim * 1.5, 1.0); }'));
      spot.group.add(spot.base, spot.ring, spot.pillar, spot.item, spot.shell);
      this.group.add(spot.group);
      this.spots.push(spot);
    });
    all?.forEach((code, i) => this.setSpot(i, code));
  }

  setSpot(id, code) {
    const spot = this.spots[id];
    if (!spot) return;
    const kind = powerOf(code);
    spot.kind = kind;
    for (const part of ['item', 'shell', 'pillar']) spot[part].visible = !!kind;
    const color = new THREE.Color(kind ? POWERS[kind].color : 0x46525a);
    spot.ring.material.color.copy(color).multiplyScalar(kind ? 1.9 : 0.6);
    if (!kind) return;
    spot.item.geometry = this.shape(kind);
    spot.pillar.material.uniforms.tint.value.copy(color);
    spot.shell.material.uniforms.tint.value.copy(color);
    spot.born = 0;
  }

  onMessage(msg) {
    const { world } = this;
    if (msg.t === 'spot') {
      if (msg.all) return this.setSpots(msg);
      const spot = this.spots[msg.id];
      if (msg.by && spot?.kind) {
        world.scene.worldSparks.emit(new THREE.Vector3(spot.x, spot.y + 0.9, spot.z), 26, POWERS[spot.kind].color, 1.8);
        if (msg.by === world.you) world.events.power('got', spot.kind);
      }
      return this.setSpot(msg.id, msg.kind);
    }
    if (msg.t === 'slow') {
      this.slowUntil = performance.now() + msg.ms;
      world.events.power('slowed', 'frost', msg.ms);
      return undefined;
    }
    const mine = msg.by === world.you;
    const other = world.others.get(msg.by);
    const at = mine ? new THREE.Vector3(world.x, world.y, world.z) : other?.model.group.position.clone();
    if (msg.over || msg.broke || msg.saved) {
      if (msg.saved && at) {
        this.wave(at, 0xffc14d, 3.4, 0.7);
        world.scene.worldSparks.emit(at.clone().setY(at.y + 1), 70, 0xffc14d, 4);
        world.events.heard('second', mine ? 1 : 0.6, mine ? undefined : at.toArray());
      }
      if (msg.broke && at) {
        world.scene.worldSparks.emit(at.clone().setY(at.y + 1), 50, 0x7fb8ff, 3.4);
        world.events.heard('ice-break', mine ? 0.5 : 0.35, mine ? undefined : at.toArray());
      }
      if (mine) world.events.power(msg.saved ? 'saved' : msg.broke ? 'broke' : 'over', msg.saved ? 'second' : msg.broke ? 'guard' : this.mine.power);
      return undefined;
    }
    const kind = powerOf(msg.kind);
    if (!kind || !at) return undefined;
    const { color } = POWERS[kind];
    if (kind === 'dash') this.dash(msg, mine, other);
    else if (kind === 'frost') {
      this.wave(new THREE.Vector3(...msg.at), color, POWERS.frost.radius, 0.75, true);
      world.effects.smoke?.puff(msg.at[0], msg.at[1] + 0.3, msg.at[2], { amount: 18, spread: 0.8, burst: 7, rise: 0.4, size: 0.8, grow: 1.8, time: 0.9, alpha: 0.4, tint: 0xd8f2ff });
      world.effects.light(msg.at[0], msg.at[1] + 1.2, msg.at[2], color, 26, 5);
      for (const id of msg.hit) { const o = world.others.get(id); if (o) o.slowUntil = performance.now() + POWERS.frost.slowMs; }
    } else if (kind === 'pull') this.orb(msg);
    else {
      this.wave(at, color, 1.7, 0.45);
      world.scene.worldSparks.emit(at.clone().setY(at.y + 1), 30, color, 2.2);
    }
    world.events.heard(`power-${kind}`, mine ? 0.9 : Math.max(0.08, 0.7 - at.distanceTo(new THREE.Vector3(world.x, world.y, world.z)) / 40), mine ? undefined : at.toArray());
    if (mine) world.events.power('used', kind);
    return undefined;
  }

  dash(msg, mine, other) {
    const { world } = this;
    const [a, b] = [msg.from, msg.to].map((v) => new THREE.Vector3(v[0], v[1] + 0.95, v[2]));
    const far = a.distanceTo(b);
    if (far > 0.3) {
      for (let i = 0; i < 3; i += 1) {
        const streak = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive({ life: { value: 1 }, seed: { value: Math.random() * 9 }, tint: { value: new THREE.Color(0x8fe0ff) } }, 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', `uniform float life; uniform float seed; uniform vec3 tint; varying vec2 vU; ${NOISE} void main() { float line = 0.5 + (value(vec2(vU.x * 9.0 + seed, seed + floor(life * 14.0))) - 0.5) * 0.75; float d = abs(vU.y - line); float bolt = smoothstep(0.045, 0.0, d) * 1.6 + smoothstep(0.32, 0.0, d) * 0.3; gl_FragColor = vec4((tint + bolt * 0.35) * bolt * life * smoothstep(0.0, 0.12, vU.x) * smoothstep(1.0, 0.9, vU.x), 1.0); }`));
        streak.position.copy(a).lerp(b, 0.5);
        streak.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.clone().sub(a).normalize());
        streak.rotateX((i * Math.PI) / 3);
        streak.scale.set(far, 1.5, 1);
        streak.renderOrder = 5;
        this.group.add(streak);
        this.streaks.push({ mesh: streak, life: 1 });
      }
      world.scene.worldSparks.emit(a, 18, 0x9fe6ff, 2.4);
      world.scene.worldSparks.emit(b, 24, 0x9fe6ff, 3);
      world.effects.light(b.x, b.y, b.z, 0x9fe6ff, 22, 7);
    }
    if (mine) world.startDash(msg);
    else if (other) other.dashUntil = performance.now() + 400;
  }

  wave(at, color, size, time, ice = false) {
    const mesh = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 14, 0, 7, 0, Math.PI / 2), additive({ age: { value: 0 }, tint: { value: new THREE.Color(color) } }, RIM, `uniform float age; uniform vec3 tint; varying vec3 vN; varying vec3 vE; varying vec3 vP; ${NOISE} void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vE))), 1.8); float low = smoothstep(${ice ? '0.7' : '0.45'}, 0.0, vP.y); float crystal = ${ice ? 'smoothstep(0.42, 0.75, value(vec2(atan(vP.z, vP.x) * 9.0, vP.y * 9.0)))' : '0.35'}; gl_FragColor = vec4(tint * (low * (0.35 + crystal) + rim * 0.35) * (1.0 - age) * (1.0 - age) * 1.5, 1.0); }`));
    const ring = new THREE.Mesh(new THREE.RingGeometry(ice ? 0.72 : 0.86, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    ring.position.y = 0.06;
    mesh.add(dome, ring);
    mesh.position.copy(at);
    this.group.add(mesh);
    this.waves.push({ mesh, dome, ring, size, time, age: 0, ice });
  }

  orb({ by, at }) {
    const mesh = new THREE.Group();
    mesh.position.set(...at);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), new THREE.MeshBasicMaterial({ color: 0x09020f }));
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(1, 56), additive({ time: { value: 0 }, on: { value: 0 } }, 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', `uniform float time; uniform float on; varying vec2 vU; ${NOISE} void main() { float r = length(vU); float a = atan(vU.y, vU.x) + 2.6 / (r + 0.22) + time * 5.0; float arms = pow(0.5 + 0.5 * sin(a * 3.0), 3.0) * (0.6 + 0.6 * value(vec2(a, r * 9.0 + time * 4.0))); float fade = smoothstep(1.0, 0.2, r) * smoothstep(0.12, 0.24, r); gl_FragColor = vec4((vec3(0.75, 0.25, 1.0) * arms + vec3(0.9, 0.8, 1.0) * smoothstep(0.3, 0.2, r) * 0.7) * fade * on * 1.7, 1.0); }`));
    swirl.scale.setScalar(2.1);
    const reach = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd06bff).multiplyScalar(1.4), transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    reach.position.y = floorAt(this.world.map, at[0], at[2]) - at[1] + 0.08;
    const shine = halo(0xd06bff, 2.6, 0.7);
    mesh.add(core, swirl, reach, shine);
    this.group.add(mesh);
    this.orbs.push({ mesh, swirl, reach, by, at, age: 0, life: POWERS.pull.ms / 1000 });
  }

  /* How strongly an orb draws the player right now. It never pulls through walls, and it lets go close to the middle. */
  drag() {
    const { world } = this;
    let [x, z] = [0, 0];
    if (!world.alive || world.safe) return [0, 0];
    for (const o of this.orbs) {
      if (o.by === world.you) continue;
      const [dx, dz] = [o.at[0] - world.x, o.at[2] - world.z];
      const far = Math.hypot(dx, dz);
      if (far < POWERS.pull.near || far > POWERS.pull.radius || Math.abs(o.at[1] - world.y - 1) > 4 || !canSee(world.map, o.at, [world.x, world.y + 1, world.z])) continue;
      x += (dx / far) * POWERS.pull.speed;
      z += (dz / far) * POWERS.pull.speed;
    }
    return [x, z];
  }

  has(id) {
    return this.mine.power === id && this.mine.left > 0;
  }

  get pace() {
    return (this.has('drive') ? POWERS.drive.speed : 1) * (performance.now() < this.slowUntil ? POWERS.frost.slow : 1);
  }

  self([held, uses, power, left, cool]) {
    this.mine = { held: powerOf(held), uses, power: powerOf(power), left, cool, at: performance.now() };
  }

  /* What others can see on someone: a shield, a flame, a faint outline. */
  aura(id, other, spot, time, dt) {
    const kind = powerOf(other.code ?? 0);
    const { model } = other;
    const seen = !!((other.code ?? 0) & 16);
    const ghost = model.uniforms.ghost;
    const want = kind === 'ghost' ? (seen ? 0.25 : 0.86) : 0;
    ghost.value += (want - ghost.value) * Math.min(1, dt * 7);
    model.shadow.visible = ghost.value < 0.5;
    if (kind === 'ghost' && !seen) model.tag.visible = false;
    let aura = this.auras.get(id);
    const slowed = performance.now() < (other.slowUntil ?? 0);
    if (!kind && !slowed) {
      if (aura) aura.mesh.visible = false;
      return;
    }
    if (!aura) {
      const mesh = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), additive({ time: { value: 0 }, tint: { value: new THREE.Color() }, flame: { value: 0 } }, RIM, `uniform float time; uniform float flame; uniform vec3 tint; varying vec3 vN; varying vec3 vE; varying vec3 vP; ${NOISE}
        float hex(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.866)), p.x); }
        void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vE))), 2.0); float around = atan(vP.z, vP.x);
          vec2 p = vec2(around * 4.5, vP.y * 6.0); vec2 r = vec2(1.0, 1.732); vec2 a = mod(p, r) - r * 0.5; vec2 b = mod(p - r * 0.5, r) - r * 0.5; float net = smoothstep(0.4, 0.5, min(hex(a), hex(b)));
          float fire = smoothstep(0.35, 0.95, value(vec2(around * 3.0, vP.y * 2.6 - time * 3.4)) * 0.75 + value(vec2(around * 7.0, vP.y * 5.0 - time * 5.6)) * 0.45) * smoothstep(1.0, -0.4, vP.y);
          gl_FragColor = vec4(tint * mix(rim * 1.5 + net * (0.16 + 0.3 * rim) * (0.7 + 0.3 * sin(vP.y * 6.0 - time * 6.0)), fire * (0.35 + rim) * 1.1, flame), 1.0); }`));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      mesh.add(shell, ring);
      shell.renderOrder = 5;
      this.group.add(mesh);
      this.auras.set(id, aura = { mesh, shell, ring });
    }
    const { mesh, shell, ring } = aura;
    mesh.visible = model.group.visible && kind !== 'ghost' && !this.world.party;
    mesh.position.set(spot.x, spot.y, spot.z);
    const color = slowed && !kind ? POWERS.frost.color : POWERS[kind ?? 'frost'].color;
    shell.visible = kind === 'guard' || kind === 'drive' || kind === 'second';
    shell.position.y = 0.95;
    shell.scale.set(...(kind === 'guard' ? [0.86, 1.18, 0.86] : [0.62, 1.12, 0.62]));
    shell.material.uniforms.time.value = time;
    shell.material.uniforms.tint.value.set(color);
    shell.material.uniforms.flame.value = kind === 'guard' ? 0 : 1;
    ring.material.color.set(color).multiplyScalar(1.7);
    ring.position.y = 0.05 + (kind === 'leap' ? ((time * 1.4) % 1) * 0.7 : 0);
    ring.material.opacity = kind === 'leap' ? 1 - ((time * 1.4) % 1) : 0.8;
    if (kind === 'drive' && Math.random() < dt * 22) this.world.scene.worldSparks.emit(new THREE.Vector3(spot.x, spot.y + 0.3, spot.z), 1, color, 0.6);
  }

  update(time, dt, camera) {
    for (const [i, s] of this.spots.entries()) {
      if (!s.kind) continue;
      s.born = Math.min(1, (s.born ?? 0) + dt * 2.4);
      const y = 0.98 + Math.sin(time * 2 + i) * 0.07;
      s.item.position.y = s.shell.position.y = y;
      s.item.rotation.y = time * 1.5 + i;
      s.item.scale.setScalar(1.25 * s.born);
      s.shell.scale.setScalar(s.born);
      s.pillar.material.uniforms.time.value = time;
    }
    this.waves = this.waves.filter((w) => {
      w.age += dt / w.time;
      if (w.age >= 1) return this.drop(w.mesh);
      const out = (1 - (1 - w.age) ** 2.4) * w.size;
      w.mesh.scale.set(out, w.ice ? out * 0.42 : out * 0.7, out);
      w.dome.material.uniforms.age.value = w.age;
      w.ring.material.opacity = (1 - w.age) ** 1.5;
      return true;
    });
    this.streaks = this.streaks.filter((s) => {
      s.life -= dt * 2.6;
      if (s.life <= 0) return this.drop(s.mesh);
      s.mesh.material.uniforms.life.value = s.life;
      return true;
    });
    this.orbs = this.orbs.filter((o) => {
      o.age += dt;
      if (o.age >= o.life) {
        this.wave(o.mesh.position, 0xd06bff, 2.2, 0.4);
        return this.drop(o.mesh);
      }
      const on = Math.min(1, o.age * 4, (o.life - o.age) * 4);
      o.swirl.quaternion.copy(camera.quaternion);
      o.swirl.material.uniforms.time.value = o.age;
      o.swirl.material.uniforms.on.value = on;
      const k = 1 - ((o.age * 0.9) % 1);
      o.reach.scale.setScalar(POWERS.pull.radius * k);
      o.reach.material.opacity = (1 - k) * 0.8 * on;
      return true;
    });
    for (const id of this.auras.keys()) if (!this.world.others.has(id)) { this.drop(this.auras.get(id).mesh); this.auras.delete(id); }
  }

  drop(mesh) {
    const keep = new Set([...this.shapes.values(), this.look]);
    mesh.traverse((o) => {
      if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose();
      if (o.material && !keep.has(o.material)) o.material.dispose();
    });
    mesh.removeFromParent();
    return false;
  }

  clear() {
    this.spots.forEach((s) => this.drop(s.group));
    this.waves.forEach((w) => this.drop(w.mesh));
    this.streaks.forEach((s) => this.drop(s.mesh));
    this.orbs.forEach((o) => this.drop(o.mesh));
    this.auras.forEach((a) => this.drop(a.mesh));
    this.auras.clear();
    Object.assign(this, { spots: [], waves: [], streaks: [], orbs: [], slowUntil: 0 });
  }

  dispose() {
    this.clear();
    this.shapes.forEach((g) => g.dispose());
    this.look.dispose();
    this.group.removeFromParent();
  }
}
export const powerCss = (id) => css(POWERS[id].color);
export { POWERS };
