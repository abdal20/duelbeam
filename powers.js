import { POWERS, POWER_IDS, POWER_SPAWN, POWER_SPOTS, codeOf } from './public/js/powers.js';
import { MAX_HP, WEAPONS } from './public/js/rules.js';
import { EYE, aimFrom, canSee, floorAt, groundAt, settle, wallAt } from './public/js/world-map.js';

const round = (v) => Math.round(v * 100) / 100;

/* Superpowers in one World match. Only this class decides who holds one, when it works and what it does.
   It belongs to World alone. AR duels are played in server.js, have no such object, and ignore every message about powers. */
export class Powers {
  constructor(world) {
    this.world = world;
    this.on = false;
    this.spots = [];
    this.orbs = [];
    this.nextOrb = 1;
  }

  start(on) {
    this.on = on;
    this.orbs = [];
    const { map } = this.world;
    this.spots = on ? (POWER_SPOTS[map.id] ?? []).map(([x, z, y], id) => ({ id, x, z, y: y ?? floorAt(map, x, z), kind: null, backAt: Date.now() + POWER_SPAWN.first + id * 700 })) : [];
    this.world.members.forEach((m) => this.clear(m));
  }

  /* Takes everything away. Used when a match begins. */
  clear(m) {
    Object.assign(m, { held: null, uses: 0, power: null, powerUntil: 0, coolUntil: 0, soak: 0, shownUntil: 0, slowUntil: 0 });
  }

  /* Ends what is running, but keeps what is held. Used when someone is tagged out. */
  end(m) {
    if (!m.power) return;
    m.coolUntil = Date.now() + POWERS[m.power].cool;
    Object.assign(m, { power: null, powerUntil: 0, soak: 0 });
  }

  has(m, id) {
    return m.power === id && Date.now() < m.powerUntil;
  }

  hidden(m, now) {
    return m.power === 'ghost' && now < m.powerUntil && now >= m.shownUntil;
  }

  state(m, now) {
    return [codeOf(m.held), m.uses, codeOf(m.power), m.power ? Math.max(0, m.powerUntil - now) : 0, Math.max(0, m.coolUntil - now)];
  }

  code(m, now) {
    return m.power ? codeOf(m.power) + (m.power === 'ghost' && now < m.shownUntil ? 16 : 0) : 0;
  }

  spotsNow() {
    return this.spots.map((s) => (s.kind ? codeOf(s.kind) : 0));
  }

  use(m, msg) {
    const now = Date.now();
    const { world } = this;
    if (!this.on || world.phase !== 'live' || m.deadUntil || !m.held || m.uses < 1 || m.power || now < m.coolUntil) return false;
    const id = m.held;
    const rule = POWERS[id];
    const a = Number.isFinite(msg?.a) ? msg.a : m.yaw;
    const extra = { dash: () => this.dash(m, a), frost: () => this.frost(m), pull: () => this.pull(m, msg) }[id]?.() ?? {};
    m.uses -= 1;
    if (!m.uses) m.held = null;
    m.activeAt = now;
    if (id === 'dash' || id === 'frost' || id === 'pull') m.safeUntil = 0;
    if (rule.ms) Object.assign(m, { power: id, powerUntil: now + rule.ms, soak: rule.soak ?? 0 });
    else m.coolUntil = now + rule.cool;
    world.tell({ t: 'power', by: m.id, kind: codeOf(id), ms: rule.ms, ...extra });
    return true;
  }

  /* Moves in small steps, so walls, fences and drops stop a dash just like they stop walking. */
  dash(m, a) {
    const { map } = this.world;
    const from = [round(m.x), round(m.y), round(m.z)];
    const [dx, dz] = [-Math.sin(a), -Math.cos(a)];
    const step = 0.2;
    for (let gone = 0; gone < POWERS.dash.far; gone += step) {
      const [x, z] = settle(map, m.x + dx * step, m.z + dz * step, m.y, true);
      const along = (x - m.x) * dx + (z - m.z) * dz;
      if (along < step * 0.35 || !canSee(map, [m.x, m.y + 0.6, m.z], [x, m.y + 0.6, z])) break;
      const floor = groundAt(map, x, z, m.y);
      m.y = floor > m.y ? floor : m.y - floor < 0.4 ? floor : m.y;
      [m.x, m.z] = [x, z];
    }
    for (let i = 0; i < 3; i += 1) [m.x, m.z] = settle(map, m.x, m.z, m.y);
    const now = Date.now();
    m.seq += 1;
    Object.assign(m, { base: Math.max(groundAt(map, m.x, m.z, m.y), m.y - 1), airAt: now, budget: 1, fastUntil: now + 400, movedAt: now, goalNode: null });
    return { from, to: [round(m.x), round(m.y), round(m.z)], seq: m.seq };
  }

  frost(m) {
    const { world } = this;
    const now = Date.now();
    const { radius, slowMs } = POWERS.frost;
    const hit = [];
    for (const o of world.members) {
      if (o === m || o.deadUntil || now < o.safeUntil || Math.hypot(o.x - m.x, o.z - m.z) > radius || Math.abs(o.y - m.y) > 3) continue;
      if (!canSee(world.map, [m.x, m.y + 1.1, m.z], [o.x, o.y + 1.1, o.z])) continue;
      o.slowUntil = now + slowMs;
      hit.push(o.id);
      world.send(o, { t: 'slow', ms: slowMs });
    }
    return { at: [round(m.x), round(m.y), round(m.z)], hit };
  }

  /* The orb hangs in the open, a little in front of whatever it would hit, so nobody is pulled into a wall. */
  pull(m, msg) {
    const { map } = this.world;
    const from = [m.x, m.y + EYE, m.z];
    const way = aimFrom(Number.isFinite(msg?.y) ? msg.y : m.yaw, Math.max(-1.2, Math.min(1.2, Number.isFinite(msg?.p) ? msg.p : m.pitch)));
    const { reach, ms } = POWERS.pull;
    const far = Math.max(0.5, Math.min(reach, wallAt(map, from, way, reach) - 0.9));
    const at = from.map((v, i) => round(v + way[i] * far));
    at[1] = Math.max(at[1], floorAt(map, at[0], at[2]) + 0.8);
    this.orbs.push({ id: this.nextOrb, by: m.id, at, until: Date.now() + ms });
    this.nextOrb += 1;
    return { at };
  }

  /* Called for every hit. Gives back how much of the damage is left after the shield. */
  absorb(m, damage) {
    if (!this.has(m, 'guard')) return damage;
    const taken = Math.min(m.soak, damage);
    m.soak -= taken;
    if (m.soak <= 0) {
      this.end(m);
      this.world.tell({ t: 'power', by: m.id, broke: true });
    }
    return damage - taken;
  }

  /* True when Second Chance saves someone. It works once. */
  save(m) {
    if (!this.has(m, 'second')) return false;
    const now = Date.now();
    m.hp = Math.min(MAX_HP, POWERS.second.heal);
    m.safeUntil = now + POWERS.second.safeMs;
    this.end(m);
    this.world.tell({ t: 'power', by: m.id, saved: true });
    return true;
  }

  fired(m) {
    if (this.has(m, 'ghost')) m.shownUntil = Date.now() + POWERS.ghost.reveal;
  }

  tick(now, dt) {
    if (!this.on) return;
    const { world } = this;
    for (const s of this.spots) {
      if (!s.kind) {
        if (now < s.backAt) continue;
        /* Never the same as another one that is lying around, so there is always a choice. */
        const free = POWER_IDS.filter((id) => !this.spots.some((o) => o.kind === id));
        s.kind = (free.length ? free : POWER_IDS)[Math.floor(Math.random() * (free.length || POWER_IDS.length))];
        world.tell({ t: 'spot', id: s.id, kind: codeOf(s.kind) });
      }
      const taker = world.members.find((m) => !m.deadUntil && !m.held && Math.hypot(m.x - s.x, m.z - s.z) < 1 && Math.abs(m.y - s.y) < 1.3);
      if (!taker) continue;
      Object.assign(taker, { held: s.kind, uses: POWERS[s.kind].uses });
      Object.assign(s, { kind: null, backAt: now + POWER_SPAWN.backMs });
      world.tell({ t: 'spot', id: s.id, kind: 0, by: taker.id });
    }
    for (const m of world.members) {
      if (m.power && now >= m.powerUntil) {
        this.end(m);
        world.tell({ t: 'power', by: m.id, over: true });
      }
      if (m.bot) this.think(m, now);
    }
    this.orbs = this.orbs.filter((o) => now < o.until);
    for (const orb of this.orbs) for (const m of world.members) {
      if (m.id === orb.by || m.deadUntil || now < m.safeUntil || !this.pulls(orb.at, m)) continue;
      m.fastUntil = Math.max(m.fastUntil ?? 0, now + 300);
      m.budget = Math.min(3, m.budget + POWERS.pull.speed * dt * 1.3);
      if (!m.bot) continue;
      const far = Math.hypot(orb.at[0] - m.x, orb.at[2] - m.z);
      m.px += ((orb.at[0] - m.x) / far) * POWERS.pull.speed * 9 * dt;
      m.pz += ((orb.at[2] - m.z) / far) * POWERS.pull.speed * 9 * dt;
    }
  }

  pulls(at, m) {
    const far = Math.hypot(at[0] - m.x, at[2] - m.z);
    return far > POWERS.pull.near && far < POWERS.pull.radius && Math.abs(at[1] - m.y - 1) < 4 && canSee(this.world.map, at, [m.x, m.y + 1, m.z]);
  }

  /* Bots use what they find, in moments when it makes sense. */
  think(m, now) {
    if (!m.held || m.deadUntil || m.power || now < m.coolUntil || now < (m.powerAt ?? 0)) return;
    m.powerAt = now + 500 + Math.random() * 900;
    const foe = this.world.members.find((o) => o.id === m.target && !o.deadUntil);
    const far = foe ? Math.hypot(foe.x - m.x, foe.z - m.z) : 99;
    const want = { dash: far > 9 && far < 22, guard: foe && m.hp < 75, ghost: foe && far > 6, leap: Math.random() < 0.12, frost: far < 6.5, pull: far < 11, second: foe && m.hp < 60, drive: !!foe }[m.held];
    if (want) this.use(m, { a: foe ? Math.atan2(-(foe.x - m.x), -(foe.z - m.z)) : m.yaw, y: m.yaw, p: 0 });
  }

  reloadTime(m, id) {
    return WEAPONS[id].reload * (this.has(m, 'drive') ? POWERS.drive.reload : 1);
  }

  speed(m, now) {
    return (this.has(m, 'drive') ? POWERS.drive.speed : 1) * (now < m.slowUntil ? 0.75 : 1);
  }
}
