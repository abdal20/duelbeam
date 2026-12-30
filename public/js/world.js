import { THREE, disposeTree, halo } from './scene.js';
import { WEAPONS, FINISHES } from './rules.js';
import { EYE, liveMap, refreshIce, floorAt, SPEED, LANE_BOOST, JUMP, cleanMap, glide, laneAt, castShot, aimFrom, throwBomb, rollBomb, BOMB, CELL, runGear, ride } from './world-map.js';
import { ICE_HP } from './frost-map.js';
import { CARGO_HP, TIDE, wetAt } from './harbor-map.js';
import { buildArena } from './arena.js';
import { loadHeroes, makeEmbers, restHeroes } from './heroes.js';
import { makeFighter, dropFighter, poseFighter, arm, detailFor } from './fighter.js';
import { Flyers, sendFlying } from './flyers.js';
import { Effects, hitSpot, surfaceUnder } from './effects.js';
import { settings } from './quality.js';
import { Party } from './party.js';
import { PowersView, POWERS } from './powers-view.js';
import { drawMap, drawFoes } from './tacmap.js';

const DELAY = 140;
const SEND_MS = 66;
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const glow = (color, power = 1.6, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

const fire = () => new THREE.ShaderMaterial({
  uniforms: { age: { value: 0 }, seed: { value: 0 } }, transparent: true, depthWrite: false, toneMapped: false,
  vertexShader: `uniform float age; uniform float seed; varying vec3 vP; varying float vRim;
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float value(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    void main() { vP = position; vec3 p = position * (0.78 + 0.42 * value(position * 2.6 + seed + age * 1.5)); vec4 e = modelViewMatrix * vec4(p, 1.0); vRim = abs(dot(normalize(normalMatrix * normal), normalize(-e.xyz))); gl_Position = projectionMatrix * e; }`,
  fragmentShader: `uniform float age; uniform float seed; varying vec3 vP; varying float vRim;
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float value(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    void main() { vec3 q = vP * 3.1 + seed - vec3(0.0, age * 2.6, 0.0); float n = value(q) * 0.55 + value(q * 2.3) * 0.3 + value(q * 4.9) * 0.15; float heat = clamp(n * 1.5 - age * 1.25 + vRim * 0.35, 0.0, 1.0);
      vec3 c = mix(vec3(0.09, 0.025, 0.015), vec3(1.0, 0.16, 0.02), smoothstep(0.08, 0.35, heat)); c = mix(c, vec3(1.9, 0.55, 0.07), smoothstep(0.3, 0.62, heat)); c = mix(c, vec3(3.0, 1.75, 0.6), smoothstep(0.66, 1.0, heat));
      float a = smoothstep(age * 1.05 - 0.12, age * 1.05 + 0.14, n) * smoothstep(0.0, 0.3, vRim); gl_FragColor = vec4(c, a * smoothstep(1.0, 0.7, age)); }`,
});

export class WorldGame {
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    scene.camera.near = 0.06;
    scene.camera.far = 320;
    scene.takeOver(this);
    this.beams = Array.from({ length: 14 }, () => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 6), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      mesh.visible = false;
      scene.world.add(mesh);
      return { mesh, life: 0 };
    });
    this.nextBeam = 0;
    this.flyers = new Flyers(scene.world, 20);
    this.bombs = new Map();
    this.blasts = Array.from({ length: 6 }, () => {
      const group = new THREE.Group();
      const flash = halo(0xffe2b0, 1, 1);
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 12), fire());
      const wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      wave.rotation.x = Math.PI / 2;
      group.add(ball, flash, wave);
      group.visible = false;
      scene.world.add(group);
      return { group, flash, ball, wave, age: 1, size: 1 };
    });
    this.nextBlast = 0;
    this.shake = 0;
    this.push = { x: 0, z: 0 };
    this.aiming = false;
    this.dots = Array.from({ length: 20 }, () => {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glow(0xffb02e, 1.4, 0.9));
      dot.visible = false;
      scene.world.add(dot);
      return dot;
    });
    this.names = new Map();
    this.others = new Map();
    this.list = [];
    Object.assign(this, { x: 0, y: 0, z: 0, vy: 0, grounded: true, eye: 0, yaw: 0, pitch: 0, seq: 0, speed: 0, bob: 0, offset: null, sentAt: 0, alive: false, phase: 'live', motion: true, dead: false });
    this.stick = { x: 0, y: 0 };
    this.feet = {
      stepped: (x, y, z, speed) => {
        const kind = surfaceUnder(this.map, x, z, y);
        this.effects.tread(kind, x, y, z, this.posing ?? 0, false);
        this.events.stepped(kind, 0.55 * Math.min(1, speed / 4), [x, y, z]);
        if (speed > 3) this.effects.dust(x, y, z, 0.12);
      },
      landed: (x, y, z, power) => {
        this.events.heard('land', power * 0.7, [x, y, z]);
        this.effects.dust(x, y, z, power);
      },
    };
    this.keys = new Set();
    this.powers = new PowersView(this);
  }

  /* The same work as loadMap, split into real steps so the loading bar can show them. */
  async prepare(id, step) {
    if (cleanMap(id) === this.map?.id) return;
    const next = liveMap(cleanMap(id));
    const paint = () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); });
    this.clearMap();
    const { quality } = this.scene;
    if (quality.level !== quality.learned && quality.choice === 'auto') quality.reset();
    this.preset = quality.preset;
    step(0.15, 'Building the map');
    await paint();
    const built = buildArena(next, this.scene.renderer, this.preset);
    step(0.5, 'Placing effects and weather');
    await paint();
    this.map = next;
    this.built = built;
    this.finishMap(next);
    step(0.62, 'Getting characters');
    /* A slow connection must not hold up the match. Characters that arrive late are swapped in when they do. */
    /* Only the characters that are in this room. Everyone else is fetched when they join. */
    const here = ['glitch', ...[...this.names.values()].map((m) => m.outfit)];
    restHeroes(here);
    const heroes = await Promise.race([loadHeroes(here), new Promise((done) => { setTimeout(done, 6000, []); })]);
    for (const hero of heroes) if (hero) Object.values(hero.maps).forEach((map) => this.scene.renderer.initTexture(map));
    step(0.7, 'Preparing materials');
    await paint();
    await this.scene.warmSlowly();
    step(1, 'Ready');
    await paint();
    this.events.mapped(next);
  }

  /* Sends the pictures of new characters to the graphics chip one at a time, so nobody who joins causes a stutter. */
  async upload(heroes) {
    this.sent ??= new Set();
    for (const hero of heroes) {
      if (!hero || this.sent.has(hero)) continue;
      this.sent.add(hero);
      for (const map of new Set(Object.values(hero.maps))) {
        await new Promise(requestAnimationFrame);
        this.scene.renderer.initTexture(map);
      }
    }
  }

  finishMap(next) {
    this.effects = new Effects(this.scene, this.built, next, this.preset);
    this.effects.broken = (at) => this.events.heard('smash', Math.max(0, 0.8 - Math.hypot(at[0] - this.x, at[2] - this.z) / 26), at);
    this.scene.world.add(this.built.group);
    this.scene.setMood(this.built);
    if (this.spare) return;
    this.spare = makeFighter('bone');
    this.spareHero = makeFighter('bone', 'glitch');
    this.spareHero.group.add(makeEmbers(this.spareHero.uniforms));
    for (const { group } of [this.spare, this.spareHero]) {
      group.visible = false;
      this.scene.world.add(group);
    }
  }

  loadMap(id, again = false) {
    if (cleanMap(id) === this.map?.id && !again) return;
    const next = again ? this.map : liveMap(cleanMap(id));
    const hidden = again ? [this.built?.items, this.built?.cells].map((list) => list?.map((v) => v.visible)) : [];
    this.clearMap();
    this.map = next;
    const { quality } = this.scene;
    if (quality.level !== quality.learned && quality.choice === 'auto') quality.reset();
    this.preset = quality.preset;
    this.built = buildArena(next, this.scene.renderer, this.preset);
    hidden[0]?.forEach((v, i) => { this.built.items[i].visible = v; });
    hidden[1]?.forEach((v, i) => { this.built.cells[i].visible = v; });
    if (again) next.ice?.forEach((b) => this.built.ice.set(b.ice, next.standing.has(b.ice) ? 1 : 0));
    this.finishMap(next);
    this.scene.warm();
    this.events.mapped(next);
  }

  restyle() {
    this.scene.quality.reset();
    if (this.map) this.loadMap(this.map.id, true);
  }

  clearBombs() {
    this.bombs.forEach(({ mesh }) => disposeTree(mesh));
    this.bombs.clear();
  }

  endParty() {
    this.party?.dispose();
    this.party = null;
    this.partyOver = 0;
  }

  clearMap() {
    this.endParty();
    if (!this.built) return;
    this.clearBombs();
    this.built.dispose();
    this.built = null;
  }

  /* What is next to the player that they could use. */
  prompt() {
    if (!this.map || !this.alive || this.phase !== 'live' || this.y > 6) return '';
    const close = (list, far) => list.find((p) => Math.abs((p.y ?? 0) - this.y) < 1 && Math.hypot(p.x - this.x, p.z - this.z) < far);
    const orb = this.powers.spots.find((s) => s.kind && Math.abs(s.y - this.y) < 1.4 && Math.hypot(s.x - this.x, s.z - this.z) < 2.6);
    if (orb) return this.powers.mine.held ? `${POWERS[orb.kind].name}. Use yours first` : `${POWERS[orb.kind].name}: ${POWERS[orb.kind].text.toLowerCase()}`;
    if (close(this.map.warps, 3.2)) return 'Walk in to jump across the map';
    if (close(this.map.pads, 2.4)) return 'Step on it to launch';
    if (close(this.map.movers.filter((m) => m.part === 'lift'), 2.6)) return 'Lift: stand on it to ride up';
    if (close(this.map.movers.filter((m) => m.part === 'sled'), 3.4)) return 'Cargo platform: ride it across';
    if (this.map.pickups.some((p, i) => p.kind === 'mega' && this.built.items[i].visible && Math.abs(p.y - this.y) < 2.4 && Math.hypot(p.x - this.x, p.z - this.z) < 5)) return 'Mega power: grab it';
    return '';
  }

  /* The server has already moved us. This only shows the way there. */
  startDash({ to, seq }) {
    this.seq = seq;
    this.dashing = { from: [this.x, this.y, this.z], to, t: 0 };
    Object.assign(this, { vy: 0, push: { x: 0, z: 0 } });
    this.shake = Math.max(this.shake, 0.25);
  }

  dispose() {
    this.powers.dispose();
    this.endParty();
    this.scene.view.visible = true;
    this.others.forEach(({ model }) => dropFighter(model));
    if (this.spare) dropFighter(this.spare);
    if (this.spareHero) dropFighter(this.spareHero);
    if (this.hero) dropFighter(this.hero);
    this.beams.forEach(({ mesh }) => disposeTree(mesh));
    this.blasts.forEach(({ group }) => disposeTree(group));
    this.dots.forEach(disposeTree);
    this.flyers.dispose();
    this.clearBombs();
    this.clearMap();
    Object.assign(this.scene.camera, { near: 0.05, far: 60 });
    this.scene.setMood(null);
    this.scene.release();
  }

  serverNow(now) {
    return now + (this.offset ?? 0);
  }

  name(id) {
    return this.names.get(id)?.name ?? 'Someone';
  }

  onMessage(msg) {
    if (['spot', 'power', 'slow'].includes(msg.t)) return this.powers.onMessage(msg);
    if (msg.t === 'world') {
      this.endParty();
      this.loadMap(msg.map);
      Object.assign(this, { you: msg.you, code: msg.code, online: msg.online, goal: msg.goal, phase: msg.phase, offset: null, room: msg.room ?? null, host: msg.host, loadout: msg.loadout ?? null, dead: false });
      this.endsAt = msg.endsIn === null || msg.endsIn === undefined ? 0 : performance.now() + msg.endsIn;
      this.liveAt = performance.now() + (msg.liveIn ?? 0);
      this.cinema = msg.phase === 'intro' ? { kind: 'intro', from: performance.now(), time: Math.max(600, (msg.liveIn ?? 0) - 1200) } : null;
      this.events.entered(this);
    } else if (msg.t === 'roster') {
      this.list = [...msg.list].sort((a, b) => b.tags - a.tags || a.id - b.id);
      this.names = new Map(msg.list.map((m) => [m.id, m]));
      loadHeroes(msg.list.map((m) => m.outfit)).then((heroes) => this.upload(heroes));
      for (const [id, other] of this.others) {
        if (this.names.has(id)) continue;
        dropFighter(other.model);
        this.others.delete(id);
      }
      this.events.board(this);
    } else if (msg.t === 'place') {
      Object.assign(this, { x: msg.x, z: msg.z, y: msg.h ?? 0, vy: 0, seq: msg.seq });
      if (msg.fresh) {
        this.eye = this.y;
        this.speed = 0;
      }
      if (msg.yaw !== undefined) Object.assign(this, { yaw: msg.yaw, pitch: 0 });
      if (msg.fresh) {
        this.dead = false;
        this.dashing = null;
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
    } else if (msg.t === 'ice') this.onIce(msg);
    else if (msg.t === 'door') this.onDoor(msg);
    else if (msg.t === 'cell') this.built.cells[msg.id].visible = true;
    else if (msg.t === 'reload') {
      const other = this.others.get(msg.by);
      if (other && WEAPONS[msg.w]) {
        other.model.reload = { age: 0, time: WEAPONS[msg.w].reload / 1000 };
        const { x, y, z } = other.model.group.position;
        this.events.heard('mag-out', 0.45, [x, y + 1.2, z]);
      }
    } else if (msg.t === 'bomb') this.addBomb(msg);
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
        this.effects.shatter(at.x, at.y, at.z, other.model.look);
        this.scene.worldSparks.emit(spot, 34, FINISHES[this.names.get(msg.who)?.finish ?? 'bone'].shell, 2.4);
        this.scene.worldSparks.emit(spot, 20, 0xffffff, 1.5);
        this.events.heard('down', 0.7, [at.x, at.y + 1, at.z]);
      }
      if (msg.who === this.you) this.dead = true;
      this.events.tagged(msg, this);
    } else if (msg.t === 'go') {
      this.phase = 'live';
      this.cinema = null;
      this.endsAt = msg.endsIn === null ? 0 : performance.now() + msg.endsIn;
      this.events.again();
    } else if (msg.t === 'over') this.events.over(msg.by === this.you);
    else if (msg.t === 'dealt') this.events.dealt(msg);
    else if (msg.t === 'won') {
      this.phase = 'over';
      this.cinema = { kind: 'winner', id: msg.by ?? this.you, from: performance.now(), time: 1e9 };
      this.endParty();
      Object.assign(this, { partyDone: false, filmed: null });
      if (msg.by !== null && msg.list[0]?.outfit) this.party = new Party(this, msg, { calm: !!settings.calm });
      this.events.won(msg, this);
    } else if (msg.t === 'again') {
      this.phase = 'live';
      this.cinema = null;
      this.endParty();
      this.events.again();
    }
    return undefined;
  }

  /* The server opens and shuts the warehouse doors. */
  onDoor({ id, open, all }) {
    if (!this.map.doors) return;
    for (const [n, on] of all ? all.entries() : [[id, open]]) {
      if (on) this.map.shut.delete(n);
      else this.map.shut.add(n);
      const d = this.map.doors[n];
      if (!all && d) this.events.heard('door', Math.max(0, 0.55 - Math.hypot(d.x - this.x, d.z - this.z) / 40), [d.x, 1.6, d.z]);
    }
    refreshIce(this.map);
  }

  /* The server decides how much of a breakable wall or box is left. */
  onIce({ id, hp, all }) {
    if (!this.map.ice) return;
    const most = this.map.gear ? CARGO_HP : ICE_HP;
    if (all) {
      all.forEach((left, n) => {
        this.built.ice.set(n, left / most);
        if (left) this.map.standing.add(n);
        else this.map.standing.delete(n);
      });
      refreshIce(this.map);
      return;
    }
    const block = this.map.ice[id];
    const stood = this.map.standing.has(id);
    this.built.ice.set(id, hp / most);
    if (hp && !stood) this.map.standing.add(id);
    if (!hp && stood) {
      this.map.standing.delete(id);
      if (this.map.gear) this.effects.breakCrate(block);
      else this.effects.breakIce(block);
      this.events.heard(this.map.gear ? 'smash' : 'ice-break', Math.max(0.1, 1 - Math.hypot(block.x - this.x, block.z - this.z) / 34), [block.x, block.y + 1, block.z]);
    }
    refreshIce(this.map);
  }

  /* 1 inside a building or a tunnel, 0 outside. */
  get sheltered() {
    if (this.map.gear) {
      if (this.y < -1.2 && this.z < 15) return 0.85;
      return this.map.rooms.some(([x0, x1, z0, z1, , low, top]) => this.x > x0 && this.x < x1 && this.z > z0 && this.z < z1 && this.y > low - 0.1 && this.y < top) ? 0.45 : 0;
    }
    if (this.map.id !== 'frost') return 0;
    if (this.y < -1) return 1;
    return this.map.rooms.some(([x0, x1, z0, z1]) => this.x > x0 && this.x < x1 && this.z > z0 && this.z < z1) && this.y < 2.4 ? 0.65 : 0;
  }

  onSnap(msg) {
    const now = performance.now();
    const offset = msg.now - now;
    this.offset = this.offset === null || offset > this.offset ? offset : this.offset + (offset - this.offset) * 0.02;
    if (msg.pw) this.powers.self(msg.pw);
    for (const [id, x, z, yaw, pitch, hp, flags, gun, y = 0, code = 0] of msg.p) {
      if (id === this.you) {
        this.alive = !(flags & 4);
        this.safe = !!(flags & 8);
        this.events.self({ hp, shield: msg.me[0], charge: msg.me[1], shieldUsed: !!msg.me[2], bombs: msg.me[3] ?? 0 });
        continue;
      }
      let other = this.others.get(id);
      const { finish, outfit } = this.names.get(id) ?? {};
      if (!other && finish) {
        other = { model: makeFighter(finish, outfit), past: [], seenYaw: yaw };
        other.model.uniforms.rise.value = 0;
        this.scene.world.add(other.model.group);
        this.others.set(id, other);
      }
      if (!other) continue;
      if ((other.flags & 4) && !(flags & 4)) other.model.uniforms.rise.value = 0;
      if (other.hp > hp) other.model.uniforms.flash.value = 1;
      Object.assign(other, { hp, flags, gun, code });
      const before = other.past.at(-1);
      if (before && Math.hypot(before.x - x, before.z - z) > 2.5 && !(now < (other.dashUntil ?? 0))) other.past = [];
      other.past.push({ t: msg.now, x, y, z, yaw, pitch });
      if (other.past.length > 14) other.past.shift();
    }
  }

  addBomb({ id, by, s }) {
    const color = by === this.you ? 0xd8ff3e : 0xff5a47;
    const mesh = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: 0x2a2036, roughness: 0.3, metalness: 0.6 }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 24), glow(color, 2.4));
    const shine = halo(color, 0.8, 0.8);
    mesh.add(ball, band, shine);
    this.scene.world.add(mesh);
    this.bombs.set(id, { mesh, shine, color, age: 0, x: s[0], y: s[1], z: s[2], vx: s[3], vy: s[4], vz: s[5] });
    if (by !== this.you) this.events.heard('throw', 0.6, [s[0], s[1], s[2]]);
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
    blast.ball.material.uniforms.seed.value = Math.random() * 40;
    blast.ball.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    this.scene.worldSparks.emit(spot, 60, 0xff8a3d, 6);
    this.scene.worldSparks.emit(spot, 34, 0xffe2b0, 3.6);
    this.effects.blast(spot.x, spot.y, spot.z, blast.size);
    const far = Math.hypot(spot.x - this.x, spot.y - this.y, spot.z - this.z);
    this.shake = Math.max(this.shake, Math.max(0, 1 - far / 16));
    this.events.blast(Math.max(0.08, 1 - far / 45), far, at);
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
      blast.age = Math.min(1, blast.age + dt / 0.75);
      blast.group.visible = blast.age < 1;
      if (blast.age >= 1) continue;
      const out = 1 - (1 - blast.age) ** 3;
      blast.ball.scale.setScalar(0.35 + out * blast.size * 0.62);
      blast.ball.position.y = blast.age * 0.7;
      blast.ball.material.uniforms.age.value = blast.age;
      blast.wave.scale.set(out * blast.size, out * blast.size, 1);
      blast.wave.material.opacity = 0.7 * (1 - blast.age) ** 2;
      blast.flash.scale.setScalar(blast.size * 2.4 * (1 - blast.age * 0.5));
      blast.flash.material.opacity = Math.max(0, 1 - blast.age * 2.4);
    }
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
    const { bones, mesh } = other.model;
    const from = other.model.tip.clone().applyQuaternion(bones.gun.quaternion).add(bones.gun.position);
    mesh.localToWorld(from);
    Object.assign(other.model, { kick: 1, quiet: 0, reload: null });
    other.loudAt = performance.now();
    const to = new THREE.Vector3(...msg.to);
    const beam = this.beams[this.nextBeam];
    this.nextBeam = (this.nextBeam + 1) % this.beams.length;
    const { fx } = WEAPONS[msg.w];
    const color = fx === 'rainbow' ? new THREE.Color().setHSL((performance.now() / 700) % 1, 1, 0.6).getHex() : WEAPONS[msg.w].color;
    const way = to.clone().sub(from);
    const far = way.length();
    way.normalize();
    beam.life = sendFlying(this.flyers, fx, from, to) ? 0 : 1;
    beam.mesh.material.color.setHex(color).multiplyScalar(2.2);
    beam.mesh.position.copy(from).lerp(to, 0.5);
    beam.mesh.scale.set(1, far, 1);
    beam.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way);
    this.scene.worldSparks.emit(from, 4, color, 0.7, way, 0.5);
    this.effects.light(from.x, from.y, from.z, color, 9, 22);
    const spot = hitSpot(this.map, from.toArray(), way.toArray(), far);
    if (spot) this.struck(spot, color, WEAPONS[msg.w].kick, fx);
    else this.scene.worldSparks.emit(to, 6, color, 0.9);
    this.events.heard(msg.w, Math.max(0.05, 0.75 - Math.hypot(from.x - this.x, from.z - this.z) / 42), from.toArray());
  }

  struck(spot, color, power, fx) {
    const kind = this.effects.impact(spot, color, power, fx);
    const far = Math.hypot(spot.p[0] - this.x, spot.p[1] - this.y - EYE, spot.p[2] - this.z);
    if (far < 22) this.events.heard(`hit-${kind}`, 0.5 * (1 - far / 24), spot.p);
  }

  reach() {
    return castShot(this.map, [this.x, this.y + EYE, this.z], aimFrom(this.yaw, this.pitch), [], 1).reach;
  }

  fired(id) {
    const { color, kick, assist, falloff, auto, fx } = WEAPONS[id];
    const from = [this.x, this.y + EYE, this.z];
    const open = this.seen?.filter((s) => !(s.other.flags & 12)) ?? [];
    this.jerk = Math.min(1, (this.jerk ?? 0) + 0.25 + kick * 0.45);
    this.effects.light(this.x - Math.sin(this.yaw) * 0.7, this.y + EYE - 0.15, this.z - Math.cos(this.yaw) * 0.7, color, 7 + kick * 6, 20);
    for (let i = 0; i < (falloff && !auto ? 5 : 1); i += 1) {
      const wide = i ? 0.045 : 0;
      const way = aimFrom(this.yaw + (Math.random() - 0.5) * wide * 2, this.pitch + (Math.random() - 0.5) * wide * 2);
      const { hit, reach } = castShot(this.map, from, way, open, assist);
      if (hit) {
        hit.target.other.model.uniforms.flash.value = 1;
        if (!i) this.scene.worldSparks.emit(new THREE.Vector3(...way).multiplyScalar(reach).add(new THREE.Vector3(...from)), 10, color, 1.4);
      } else {
        const spot = hitSpot(this.map, from, way, reach);
        if (spot) this.struck(spot, color, kick, fx);
      }
    }
  }

  look(dx, dy) {
    if (this.cinema) return;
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

  angleTo(x, z) {
    return -Math.PI / 2 - turn(this.yaw, Math.atan2(-(x - this.x), -(z - this.z)));
  }

  /* Aim help: turning slows down a little while the crosshair is close to someone in view. */
  drag() {
    if (!settings.assist) return 1;
    const way = aimFrom(this.yaw, this.pitch);
    for (const s of this.seen ?? []) {
      if (s.other.flags & 12) continue;
      const to = [s.x - this.x, s.y + 1.1 - this.y - EYE, s.z - this.z];
      const far = Math.hypot(...to);
      if (far > 32 || far < 1) continue;
      const off = Math.acos(Math.min(1, (to[0] * way[0] + to[1] * way[1] + to[2] * way[2]) / far));
      if (off < Math.atan2(0.75, far) + 0.012 && castShot(this.map, [this.x, this.y + EYE, this.z], to.map((v) => v / far), [], 1).reach > far - 0.6) return 1 - 0.55 * (settings.assist / 100);
    }
    return 1;
  }

  hurtAngle(now) {
    if (!this.hurtFrom || now - this.hurtAt > 1100) return null;
    const side = turn(this.yaw, Math.atan2(-(this.hurtFrom[0] - this.x), -(this.hurtFrom[1] - this.z)));
    return -Math.PI / 2 - side;
  }

  jump() {
    if (!this.alive || this.phase !== 'live' || !this.grounded) return;
    this.vy = JUMP * (this.powers.has('leap') ? POWERS.leap.jump : 1);
    this.grounded = false;
    this.events.jumped();
  }

  skipIntro() {
    if (this.cinema?.kind === 'intro') this.cinema.time = Math.min(this.cinema.time, performance.now() - this.cinema.from + 350);
  }

  /* Flies from high above the map down to the player, or circles the winner. */
  film(now, time) {
    const { camera } = this.scene;
    const { kind, from, time: long, id } = this.cinema;
    const { half } = this.map;
    if (kind === 'intro') {
      const t = Math.min(1, (now - from) / long);
      const e = t * t * (3 - 2 * t);
      const turn_ = Math.atan2(this.x, this.z) - (1 - e) * 1.5;
      const far = half * (0.95 - e * 0.2);
      const start = new THREE.Vector3(Math.sin(turn_) * far, (this.map.land ? 17 : 13) - e * 4, Math.cos(turn_) * far);
      const end = new THREE.Vector3(this.x, this.y + EYE, this.z);
      const near = Math.max(0, (t - 0.55) / 0.45) ** 2;
      camera.position.lerpVectors(start, end, near * (3 - 2 * near));
      const target = new THREE.Vector3(0, 1.6, 0).lerp(end.clone().add(new THREE.Vector3(...aimFrom(this.yaw, 0)).multiplyScalar(6)), near);
      camera.lookAt(target);
      if (t >= 1) this.cinema = null;
      return true;
    }
    if (this.party) {
      this.partyOver = Math.min(1, (this.partyOver ?? 0) + (this.partyDone ? 0.025 : 0));
      this.party.update(time, Math.min(0.05, (now - (this.filmed ?? now)) / 1000), camera, this.scene.aspect > 1, this.partyOver);
      this.filmed = now;
      return true;
    }
    const me = this.names.get(this.you);
    const other = this.others.get(id);
    let spot = other?.model.group.position;
    if (id === this.you || !other) {
      if (!this.hero) {
        this.hero = makeFighter(me?.finish ?? 'bone', me?.outfit);
        this.scene.world.add(this.hero.group);
      }
      for (const part of ['ring', 'bubble', 'tag']) this.hero[part].visible = false;
      this.hero.group.visible = true;
      if (WEAPONS[this.scene.weapon]) arm(this.hero, this.scene.weapon);
      const cheer = Math.max(0, Math.sin(time * 5.5)) * 0.22;
      poseFighter(this.hero, this.map, { x: this.x, y: this.y + cheer, z: this.z, yaw: this.yaw, pitch: 0.5 }, time, 1 / 60, 1, null);
      spot = { x: this.x, y: this.y, z: this.z };
    }
    const yaw = (id === this.you || !other ? this.yaw : other.model.group.rotation.y) + Math.PI;
    const a = yaw + Math.sin((now - from) / 2600) * 0.7 + 0.35;
    const wide = this.scene.aspect > 1;
    const eye = [spot.x, spot.y + 1.35, spot.z];
    const way = [Math.sin(a), 0.1, Math.cos(a)];
    const { reach } = castShot(this.map, eye, way, [], 1);
    const gap = Math.max(1.1, Math.min(wide ? 3 : 4.6, reach - 0.3));
    camera.position.set(eye[0] + way[0] * gap, eye[1] + 0.25, eye[2] + way[2] * gap);
    camera.lookAt(spot.x, spot.y + (wide ? 1.15 : -0.35), spot.z);
    return true;
  }

  walk(dt) {
    if (this.dashing) {
      const d = this.dashing;
      d.t = Math.min(1, d.t + dt / 0.17);
      [this.x, this.y, this.z] = d.from.map((v, i) => v + (d.to[i] - v) * d.t);
      this.grounded = false;
      if (d.t >= 1) this.dashing = null;
      return;
    }
    this.weight = this.powers.has('leap') ? POWERS.leap.gravity : 1;
    let { x: sx, y: sy } = this.stick;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) sy = -1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) sy = 1;
    if (this.keys.has('KeyA')) sx = -1;
    if (this.keys.has('KeyD')) sx = 1;
    const push = Math.min(1, Math.hypot(sx, sy));
    const wanted = this.alive && this.phase === 'live' && push > 0.12 ? push * SPEED * (laneAt(this.map, this.x, this.z, this.y) ? LANE_BOOST : 1) * this.powers.pace : 0;
    this.speed += (wanted - this.speed) * Math.min(1, dt * (this.grounded ? 12 : 5 * (this.powers.has('leap') ? POWERS.leap.air : 1)));
    const a = Math.atan2(sx, -sy);
    const heading = this.yaw - a;
    let step = push > 0.12 ? this.speed * dt : 0;
    const falling = this.vy;
    /* On ice you keep your speed and turn slowly. Everywhere else you stop at once. */
    const icy = this.map.iceAt?.(this.x, this.z) && this.y < 0.2 && this.y > -1;
    const want = push > 0.12 ? [-Math.sin(heading) * this.speed, -Math.cos(heading) * this.speed] : [0, 0];
    this.slip ??= [0, 0];
    if (icy || (Math.hypot(...this.slip) > 0.4 && !this.grounded && this.slid)) {
      const grip = ease(!this.grounded ? 0.4 : push > 0.12 ? 2.1 : 1.15, dt);
      this.slip = this.slip.map((v, i) => v + (want[i] - v) * grip);
      this.slid = true;
      step = Math.hypot(...this.slip) * dt;
    } else {
      this.slip = want;
      this.slid = false;
    }
    const [fromX, fromZ] = [this.x, this.z];
    ride(this.map, this, dt);
    const [dragX, dragZ] = this.powers.drag();
    const flew = glide(this.map, this, (this.slip[0] + this.push.x + dragX) * dt, (this.slip[1] + this.push.z + dragZ) * dt, dt);
    if (icy && Math.hypot(this.x - fromX, this.z - fromZ) < step * 0.3) this.slip = this.slip.map((v) => v * 0.7);
    const fade = Math.exp(-dt * (this.grounded ? 9 : 1.4));
    this.push.x *= fade;
    this.push.z *= fade;
    if (flew) this.events.launched();
    else if (this.grounded && falling < -5) this.events.landed(surfaceUnder(this.map, this.x, this.z, this.y));
    if (this.grounded && !flew) {
      const before = Math.floor(this.bob / 1.9);
      this.bob += push > 0.12 ? step : 0;
      const beat = Math.floor(this.bob / 1.9);
      if (beat !== before) {
        const kind = surfaceUnder(this.map, this.x, this.z, this.y);
        this.events.stepped(kind, 0.5);
        const s = beat % 2 ? 0.13 : -0.13;
        this.effects.tread(kind, this.x + Math.cos(this.yaw) * s, this.y, this.z - Math.sin(this.yaw) * s, heading, this.scene.running);
      }
      if (falling < -4) {
        this.drop = Math.min(1, -falling / 14);
        this.effects.dust(this.x, this.y, this.z, this.drop);
      }
    }
    this.scene.running = push > 0.85 && -sy > Math.abs(sx) && this.grounded && this.speed > SPEED * 0.8 ? 1 : 0;
    this.strafe = push > 0.12 ? sx / Math.max(1, Math.hypot(sx, sy)) : 0;
  }

  update(now, dt, send) {
    if (!this.map) return;
    runGear(this.map, this.serverNow(now));
    this.walk(dt);
    if (this.map.gear) this.water(now, dt);
    if (now - this.sentAt > SEND_MS && this.you) {
      this.sentAt = now;
      send({ t: 'move', x: Math.round(this.x * 1000) / 1000, z: Math.round(this.z * 1000) / 1000, y: Math.round(this.yaw * 1000) / 1000, p: Math.round(this.pitch * 1000) / 1000, s: this.seq, h: Math.round(this.y * 1000) / 1000 });
    }
    const { camera } = this.scene;
    this.low = (this.low ?? 0) + ((this.dead ? 1 : 0) - (this.low ?? 0)) * Math.min(1, dt * 5);
    this.eye += (this.y - this.eye) * (this.grounded ? ease(16, dt) : 1);
    const time = now / 1000;
    const feel = settings.shake / 100;
    const pace = Math.min(1.4, this.speed / SPEED);
    this.stepIn = (this.stepIn ?? 0) + ((this.grounded ? pace : 0) - (this.stepIn ?? 0)) * ease(9, dt);
    this.drop = (this.drop ?? 0) * Math.exp(-dt * 8);
    this.jerk = (this.jerk ?? 0) * Math.exp(-dt * 12);
    this.roll = (this.roll ?? 0) + ((this.strafe ?? 0) * pace * -0.022 - (this.roll ?? 0)) * ease(7, dt);
    const [spun, dipped] = [turn(this.lastYaw ?? this.yaw, this.yaw), this.pitch - (this.lastPitch ?? this.pitch)];
    this.lastYaw = this.yaw;
    this.lastPitch = this.pitch;
    this.swayX = Math.max(-0.09, Math.min(0.09, ((this.swayX ?? 0) + spun * 0.55) * Math.exp(-dt * 9)));
    this.swayY = Math.max(-0.07, Math.min(0.07, ((this.swayY ?? 0) + dipped * 0.45) * Math.exp(-dt * 9)));
    const walk = (this.bob / 1.9) * Math.PI;
    const steady = 1 - this.scene.sight * 0.75;
    const bounce = -Math.abs(Math.sin(walk)) * this.stepIn;
    camera.position.set(this.x, this.eye + EYE + (bounce * 0.035 + 0.018 * this.stepIn - this.drop * 0.16) * feel * steady - this.low * 1.05, this.z);
    const side = Math.sin(walk) * this.stepIn * 0.012 * feel * steady;
    camera.position.x += Math.cos(this.yaw) * side;
    camera.position.z -= Math.sin(this.yaw) * side;
    this.scene.push = Math.max(0, this.speed / SPEED - 1.15) * 9 * feel + (this.vy > 9 ? 5 * feel : 0) + (this.dashing ? 16 * feel : 0);
    Object.assign(this.scene.sway, {
      x: Math.sin(walk) * this.stepIn * 0.011 * steady + this.swayX * 0.5, y: bounce * 0.014 * steady + this.swayY * -0.35 - this.drop * 0.05 + Math.max(-0.05, Math.min(0.05, this.vy * -0.004)) * (this.grounded ? 0 : 1),
      yaw: this.swayX * 1.5, pitch: this.swayY * 1.2 - this.drop * 0.1, roll: Math.sin(walk) * this.stepIn * 0.02 * steady + this.swayX * -0.9 + this.roll * 2.4,
    });
    this.shake = Math.max(0, this.shake - dt * 1.9);
    const jolt = this.shake ** 2 * 0.05 * feel;
    const wobble = (rate, seed) => Math.sin(time * rate + seed) * 0.6 + Math.sin(time * rate * 1.73 + seed * 2.1) * 0.4;
    camera.rotation.set(this.pitch + wobble(41, 1) * jolt, this.yaw + wobble(37, 4) * jolt, this.low * 0.5 + wobble(33, 7) * jolt * 0.8 + (this.roll + Math.sin(walk) * this.stepIn * 0.0035 * steady + (Math.sin(time * 55) * this.jerk * 0.0025)) * feel, 'YXZ');
    if (this.hero) this.hero.group.visible = false;
    const film = this.cinema && this.film(now, time);
    if (film) camera.updateMatrixWorld();
    this.scene.view.visible = !film && !this.dead;
    this.moveBombs(dt, now);
    this.seen = this.spots(now);
    this.live = this.scene.quality.preset.live;
    for (const spot of this.seen) this.pose(spot, time, dt);
    for (const beam of this.beams) {
      beam.life = Math.max(0, beam.life - dt * 7);
      beam.mesh.visible = beam.life > 0;
      beam.mesh.material.opacity = beam.life;
    }
    this.built.update(time);
    this.events.raining(this.built.weather.update(time, this.scene.tall));
    this.flyers.update(dt);
    this.powers.update(time, dt, camera);
    this.built.sky.position.copy(camera.position);
    if (this.map.id !== 'arena') {
      this.shade = (this.shade ?? 0) + (this.sheltered - (this.shade ?? 0)) * ease(4, dt);
      this.scene.dim(this.shade);
      if (this.map.id === 'frost' && this.alive && !film && time > (this.breathAt ?? 0) && this.sheltered < 0.5) {
        this.breathAt = time + 3.4;
        const way = aimFrom(this.yaw, this.pitch);
        this.effects.breath(camera.position.x + way[0] * 0.75, camera.position.y - 0.3 + way[1] * 0.75, camera.position.z + way[2] * 0.75, this.yaw);
      }
    }
    const tall = this.scene.tall;
    this.built.glows.material.uniforms.tall.value = tall;
    this.effects.props.shove(this.x, this.z, this.y + 0.15, this.speed * 0.4, 0.55);
    this.effects.update(dt, tall, (prop, force) => this.events.heard('knock', Math.min(0.5, force * 0.07) * Math.max(0, 1 - Math.hypot(prop.x - this.x, prop.z - this.z) / 20), [prop.x, prop.y, prop.z]));
  }

  /* Splashes where people wade, and where waves meet the quay. */
  water(now, dt) {
    const wade = (one, x, y, z, speed) => {
      const wet = wetAt(x, z, y);
      if (wet && !one.wet && one.wet !== undefined) {
        this.effects.splash(x, TIDE, z, 1.2);
        this.events.heard('splash', Math.max(0.05, 0.6 - Math.hypot(x - this.x, z - this.z) / 34), [x, TIDE, z]);
      } else if (wet && speed > 1 && now > (one.wadeAt ?? 0)) {
        one.wadeAt = now + 280;
        this.effects.splash(x, TIDE, z, 0.35);
        this.events.heard('wade', Math.max(0, 0.22 - Math.hypot(x - this.x, z - this.z) / 60), [x, TIDE, z]);
      }
      one.wet = wet;
    };
    wade(this.wade ??= {}, this.x, this.y, this.z, this.speed);
    for (const s of this.seen ?? []) {
      if (Math.hypot(s.x - this.x, s.z - this.z) > 26) continue;
      const w = s.other.wade ??= {};
      wade(w, s.x, s.y, s.z, w.x === undefined ? 0 : Math.hypot(s.x - w.x, s.z - w.z) / Math.max(0.001, dt));
      [w.x, w.z] = [s.x, s.z];
    }
    if (now < (this.lapAt ?? 0) || this.z < 8) return;
    this.lapAt = now + 500 + Math.random() * 900;
    const x = Math.max(-29, Math.min(31, this.x + (Math.random() - 0.5) * 24));
    if (!(x > -3 && x < 2)) this.effects.splash(x, TIDE + 0.1, 24.15, 0.5 + Math.random() * 0.5);
  }

  pose(spot, time, dt) {
    const { id, other, x, y, z } = spot;
    const { model, flags, hp } = other;
    const far = Math.hypot(x - this.x, z - this.z);
    model.group.visible = !(flags & 4) && !this.party;
    model.ring.visible = !!(flags & 8);
    model.bubble.visible = !!(flags & 1);
    model.uniforms.lightColor.value.setHex(flags & 2 ? 0xd8ff3e : 0x7fd4ff);
    model.tag.visible = far < 30 && !this.cinema;
    if (model.group.visible && model.tag.visible) model.tag.write(this.name(id), hp);
    model.mesh.castShadow = model.carry.castShadow = this.live;
    this.powers.aura(id, other, spot, time, dt);
    if (WEAPONS[other.gun]) arm(model, other.gun);
    detailFor(model, far);
    this.posing = spot.yaw ?? model.group.rotation.y;
    if (this.map.id === 'frost' && far < 18 && y > -1 && !(flags & 4) && time > (other.breathAt ?? 0)) {
      other.breathAt = time + 2.4 + Math.random() * 1.4;
      this.effects.breath(x, y + 1.52, z, this.posing);
    }
    poseFighter(model, this.map, spot, time, dt, id, far < 20 && model.group.visible ? this.feet : null);
  }

  drawRadar(canvas, foe) {
    if (!this.map || !this.built) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const scale = size / 2 / (this.map.half * 0.55 + 4);
    const middle = size / 2;
    const outline = () => {
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) ctx.lineTo(middle + Math.cos((i + 0.5) * 0.7854) * middle, middle + Math.sin((i + 0.5) * 0.7854) * middle);
      ctx.closePath();
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    outline();
    ctx.fillStyle = '#0b0e11';
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.clip();
    ctx.translate(middle, middle);
    ctx.rotate(this.yaw);
    ctx.scale(scale, scale);
    ctx.translate(-this.x, -this.z);
    drawMap(ctx, this, scale);
    drawFoes(ctx, this, performance.now(), foe, scale);
    ctx.restore();
    outline();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#eef2f055';
    ctx.stroke();
    ctx.fillStyle = '#d8ff3e';
    ctx.beginPath();
    ctx.moveTo(middle, middle - 11);
    ctx.lineTo(middle + 8, middle + 9);
    ctx.lineTo(middle, middle + 5);
    ctx.lineTo(middle - 8, middle + 9);
    ctx.fill();
  }

  drawCompass(canvas) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.font = 'italic 800 32px Barlow, sans-serif';
    for (let i = 0; i < 24; i += 1) {
      const off = turn(-this.yaw, (i * Math.PI) / 12);
      if (Math.abs(off) > 1.2) continue;
      const x = width / 2 + (off / 1.2) * (width / 2);
      ctx.globalAlpha = 1 - (Math.abs(off) / 1.2) ** 2;
      ctx.fillStyle = '#eef2f0';
      if (i % 6 === 0) ctx.fillText('NESW'[i / 6], x, 32);
      else ctx.fillRect(x - 1.5, i % 3 ? 16 : 10, 3, i % 3 ? 8 : 16);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#d8ff3e';
    ctx.fillRect(width / 2 - 14, height - 5, 28, 5);
  }
}
