import { randomBytes } from 'node:crypto';
import {
  WEAPONS, FINISHES, MAX_HP, SHIELD_HP, OVER_MS, CHILL_MS, CHILL_SLOW, damageFor, fullAmmo, cleanLoadout, cleanFinish,
} from './public/js/rules.js';
import {
  HALF, EYE, SPEED, SPAWNS, PICKUPS, NODES, WORLD_GOAL, WORLD_SIZE, settle, castShot, canSee, aimFrom,
} from './public/js/world-map.js';

const TICK_MS = 66;
const JITTER_MS = 300;
const REWIND_MS = 450;
const FIRST = ['Lime', 'Coral', 'Turbo', 'Cosmic', 'Pixel', 'Neon', 'Solar', 'Swift', 'Rocket', 'Mega', 'Lucky', 'Zippy'];
const LAST = ['Fox', 'Otter', 'Comet', 'Falcon', 'Gecko', 'Panda', 'Tiger', 'Raven', 'Koala', 'Shark', 'Moose', 'Lynx'];
const BOT_GUNS = ['pulse', 'carbine', 'trident', 'sidearm'];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const round = (v, n = 100) => Math.round(v * n) / n;
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class World {
  constructor(code, { online = false, bots = true, respawnMs = 3000, restMs = 9000, goal = WORLD_GOAL, onEmpty = () => {} } = {}) {
    Object.assign(this, { code, online, bots, respawnMs, restMs, goal, onEmpty });
    this.members = [];
    this.nextId = 1;
    this.phase = 'live';
    this.pickups = PICKUPS.map((p, id) => ({ ...p, id, backAt: 0 }));
    this.last = Date.now();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  get people() {
    return this.members.filter((m) => !m.bot);
  }

  get full() {
    return this.people.length >= WORLD_SIZE;
  }

  callsign() {
    for (let i = 0; i < 60; i += 1) {
      const name = `${pick(FIRST)} ${pick(LAST)}`;
      if (!this.members.some((m) => m.name === name)) return name;
    }
    return `Player ${this.nextId}`;
  }

  add({ ws = null, name, loadout, finish, bot = false }) {
    const member = {
      id: this.nextId, ws, bot, token: bot ? null : randomBytes(16).toString('hex'), name: this.online || bot ? this.callsign() : name,
      loadout: bot ? [pick(BOT_GUNS)] : cleanLoadout(loadout), finish: bot ? pick(Object.keys(FINISHES)) : cleanFinish(finish),
      tags: 0, charge: 0, seq: 0, x: 0, z: 0, yaw: 0, pitch: 0, past: [],
    };
    this.nextId += 1;
    this.members.push(member);
    this.spawn(member);
    if (ws) this.greet(member);
    if (!bot) this.balance();
    this.roster();
    return member;
  }

  greet(member) {
    this.send(member, { t: 'joined', kind: 'world', code: this.code, token: member.token });
    this.send(member, { t: 'world', you: member.id, code: this.code, online: this.online, goal: this.goal, phase: this.phase, now: Date.now() });
    this.send(member, { t: 'place', x: member.x, z: member.z, yaw: member.yaw, seq: member.seq });
    this.send(member, { t: 'pickups', off: this.pickups.filter((p) => p.backAt).map((p) => p.id) });
  }

  resume(member, ws) {
    clearTimeout(member.grace);
    const old = member.ws;
    member.ws = ws;
    this.greet(member);
    this.roster();
    return old;
  }

  drop(member) {
    member.ws = null;
    member.grace = setTimeout(() => this.remove(member), 15000);
  }

  remove(member) {
    clearTimeout(member.grace);
    this.members = this.members.filter((m) => m !== member);
    if (!this.people.length) {
      this.close();
      this.onEmpty(this);
      return;
    }
    if (!member.bot) this.balance();
    this.roster();
  }

  close() {
    clearInterval(this.timer);
    clearTimeout(this.restTimer);
    this.members.forEach((m) => clearTimeout(m.grace));
  }

  balance() {
    if (!this.bots) return;
    const people = this.people.length;
    const wanted = this.online ? Math.max(0, 5 - people) : people < 2 ? 3 : 0;
    const bots = this.members.filter((m) => m.bot);
    for (let i = bots.length; i < wanted; i += 1) this.add({ bot: true });
    bots.slice(wanted).forEach((b) => { this.members = this.members.filter((m) => m !== b); });
  }

  send(member, msg) {
    if (member.ws?.readyState === 1) member.ws.send(JSON.stringify(msg));
  }

  tell(msg) {
    const text = JSON.stringify(msg);
    for (const m of this.members) if (m.ws?.readyState === 1) m.ws.send(text);
  }

  roster() {
    this.tell({ t: 'roster', list: this.members.map((m) => ({ id: m.id, name: m.name, finish: m.finish, bot: m.bot, tags: m.tags })) });
  }

  spawn(member) {
    const foes = this.members.filter((m) => m !== member && !m.deadUntil);
    const room = ([x, z]) => Math.min(30, ...foes.map((f) => Math.hypot(f.x - x, f.z - z)));
    const [x, z] = SPAWNS.map((s) => ({ s, value: room(s) + Math.random() * 6 })).sort((a, b) => b.value - a.value)[0].s;
    Object.assign(member, {
      x, z, yaw: Math.atan2(x, z), pitch: 0, hp: MAX_HP, shield: 0, shieldUsed: false, ammo: fullAmmo(), readyAt: {}, nextFire: 0, chillUntil: 0, overUntil: 0,
      deadUntil: 0, safeUntil: Date.now() + 2000, movedAt: Date.now(), budget: 1, past: [], gun: member.loadout[0], seq: member.seq + 1, goalNode: null, target: null,
    });
    this.send(member, { t: 'place', x, z, yaw: member.yaw, seq: member.seq, fresh: true });
  }

  handle(member, msg) {
    if (msg.t === 'move') return this.move(member, msg);
    if (this.phase !== 'live' || member.deadUntil) return undefined;
    if (msg.t === 'fire') return this.fire(member, msg);
    if (msg.t === 'reload' && member.loadout.includes(msg.w)) {
      member.ammo[msg.w] = WEAPONS[msg.w].mag;
      member.readyAt[msg.w] = Date.now() + WEAPONS[msg.w].reload;
    } else if (msg.t === 'shield' && !member.shieldUsed) {
      member.shieldUsed = true;
      member.shield = SHIELD_HP;
    } else if (msg.t === 'over' && member.charge >= 100) {
      member.charge = 0;
      member.overUntil = Date.now() + OVER_MS;
      this.tell({ t: 'over', by: member.id });
    }
    return undefined;
  }

  move(member, { x, z, y, p, s }) {
    if (![x, z, y, p].every(Number.isFinite)) return;
    member.yaw = turn(0, y);
    member.pitch = Math.max(-1.4, Math.min(1.4, p));
    if (member.deadUntil || s !== member.seq) return;
    const now = Date.now();
    member.budget = Math.min(2.2, member.budget + ((now - member.movedAt) / 1000) * SPEED * 1.15);
    member.movedAt = now;
    const step = Math.hypot(x - member.x, z - member.z);
    const [sx, sz] = settle(x, z);
    const low = 0.5;
    const blocked = step > 0.3 && !canSee([member.x, low, member.z], [sx, low, sz]);
    if (step > member.budget || Math.hypot(sx - x, sz - z) > 0.15 || blocked) {
      member.seq += 1;
      this.send(member, { t: 'place', x: member.x, z: member.z, seq: member.seq });
      return;
    }
    member.budget -= step;
    member.x = sx;
    member.z = sz;
  }

  spotOf(member, at) {
    const { past } = member;
    for (let i = past.length - 1; i > 0; i -= 1) {
      const [a, b] = [past[i - 1], past[i]];
      if (a.t <= at && at <= b.t) {
        const part = (at - a.t) / Math.max(1, b.t - a.t);
        return { x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part, member };
      }
    }
    return { x: member.x, z: member.z, member };
  }

  fire(shooter, msg) {
    const id = msg.w;
    if (!shooter.loadout.includes(id) || !Number.isFinite(msg.y) || !Number.isFinite(msg.p)) return;
    const weapon = WEAPONS[id];
    const now = Date.now();
    if (now < shooter.nextFire - JITTER_MS || now < (shooter.readyAt[id] ?? 0) - JITTER_MS || shooter.ammo[id] <= 0) return;
    shooter.nextFire = Math.max(now, shooter.nextFire) + weapon.interval * (now < shooter.chillUntil ? CHILL_SLOW : 1);
    shooter.ammo[id] -= 1;
    shooter.safeUntil = 0;
    shooter.gun = id;
    const from = [shooter.x, EYE, shooter.z];
    const dir = aimFrom(msg.y, Math.max(-1.5, Math.min(1.5, msg.p)));
    const at = Math.max(now - REWIND_MS, Math.min(now, Number(msg.at) || now));
    const targets = this.members.filter((m) => m !== shooter && !m.deadUntil && now >= m.safeUntil).map((m) => this.spotOf(m, at));
    const { hit, reach } = castShot(from, dir, targets, weapon.assist);
    this.tell({ t: 'shot', by: shooter.id, w: id, to: from.map((v, i) => round(v + dir[i] * reach)), hit: !!hit });
    if (hit) this.damage(shooter, hit.target.member, id, hit.zone, hit.near);
  }

  damage(shooter, target, id, zone, near) {
    const weapon = WEAPONS[id];
    const now = Date.now();
    const damage = damageFor(id, zone, near, now < shooter.overUntil);
    const absorbed = weapon.pierce ? 0 : Math.min(target.shield, damage);
    target.shield -= absorbed;
    const taken = Math.min(target.hp, damage - absorbed);
    target.hp -= taken;
    if (weapon.leech) shooter.hp = Math.min(MAX_HP, shooter.hp + Math.round(taken * weapon.leech));
    if (weapon.chill) target.chillUntil = now + CHILL_MS;
    if (now >= shooter.overUntil) shooter.charge = Math.min(100, shooter.charge + damage * 0.5);
    if (now >= target.overUntil) target.charge = Math.min(100, target.charge + damage * 0.25);
    this.send(shooter, { t: 'dealt', to: target.id, damage, zone, absorbed });
    this.send(target, { t: 'hurt', by: shooter.id, damage, absorbed, chill: !!weapon.chill, x: round(shooter.x), z: round(shooter.z) });
    if (target.bot && Math.random() < 0.6) target.target = shooter.id;
    if (target.hp > 0) return;
    target.deadUntil = now + this.respawnMs;
    shooter.tags += 1;
    this.tell({ t: 'tagged', by: shooter.id, who: target.id, w: id });
    this.roster();
    if (shooter.tags >= this.goal) this.finish(shooter);
  }

  finish(winner) {
    this.phase = 'over';
    this.tell({ t: 'won', by: winner.id, next: this.restMs });
    this.restTimer = setTimeout(() => {
      this.phase = 'live';
      this.members.forEach((m) => { m.tags = 0; m.charge = 0; });
      this.members.forEach((m) => this.spawn(m));
      this.tell({ t: 'again' });
      this.roster();
    }, this.restMs);
  }

  think(bot, dt, now) {
    const eye = [bot.x, EYE, bot.z];
    const sees = (m) => m !== bot && !m.deadUntil && now >= m.safeUntil && Math.hypot(m.x - bot.x, m.z - bot.z) < 20 && canSee(eye, [m.x, 1.2, m.z]);
    if (now > (bot.lookAt ?? 0)) {
      bot.lookAt = now + 350 + Math.random() * 300;
      const seen = this.members.filter(sees).sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z));
      const next = seen.find((m) => m.id === bot.target) ?? seen[0] ?? null;
      if (next?.id !== bot.target) bot.shootAt = now + 500 + Math.random() * 500;
      bot.target = next?.id ?? null;
    }
    if (!bot.goalNode || Math.hypot(bot.goalNode[0] - bot.x, bot.goalNode[1] - bot.z) < 0.6 || now > bot.giveUp) {
      const open = NODES.filter((n) => {
        const far = Math.hypot(n[0] - bot.x, n[1] - bot.z);
        return far > 1.5 && far < 16 && [-0.45, 0.45].every((o) => canSee([bot.x, 0.5, bot.z], [n[0] + o * (n[1] - bot.z) / far, 0.5, n[1] - o * (n[0] - bot.x) / far]));
      });
      bot.goalNode = open.length ? pick(open) : pick(NODES);
      bot.giveUp = now + 6000;
    }
    const foe = this.members.find((m) => m.id === bot.target && sees(m));
    const [gx, gz] = [bot.goalNode[0] - bot.x, bot.goalNode[1] - bot.z];
    const far = Math.hypot(gx, gz) || 1;
    const pace = (foe ? 1.7 : 2.9) * dt;
    [bot.x, bot.z] = settle(bot.x + (gx / far) * pace, bot.z + (gz / far) * pace);
    const wanted = foe ? Math.atan2(-(foe.x - bot.x), -(foe.z - bot.z)) : Math.atan2(-gx, -gz);
    const off = turn(bot.yaw, wanted);
    bot.yaw = turn(0, bot.yaw + Math.sign(off) * Math.min(Math.abs(off), dt * 4.5));
    bot.pitch = 0;
    if (!foe || now < (bot.shootAt ?? 0) || Math.abs(off) > 0.25) return;
    const gun = bot.loadout[0];
    const weapon = WEAPONS[gun];
    if (bot.ammo[gun] <= 0) {
      bot.ammo[gun] = weapon.mag;
      bot.readyAt[gun] = now + weapon.reload;
    }
    bot.shootAt = now + weapon.interval * (weapon.burst ?? 1.6) + 120 + Math.random() * 480;
    const distance = Math.hypot(foe.x - bot.x, foe.z - bot.z);
    const wobble = () => (Math.random() + Math.random() - 1) * 0.11;
    this.fire(bot, { w: gun, y: wanted + wobble(), p: Math.atan2(1.05 - EYE, distance) + wobble() * 0.7 });
  }

  tick() {
    const now = Date.now();
    const dt = Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    for (const m of [...this.members]) {
      if (m.deadUntil && now >= m.deadUntil && this.phase === 'live') this.spawn(m);
      if (m.bot && !m.deadUntil && this.phase === 'live') this.think(m, dt, now);
      m.past.push({ t: now, x: m.x, z: m.z });
      if (m.past.length > 12) m.past.shift();
    }
    for (const p of this.pickups) {
      if (p.backAt) {
        if (now < p.backAt) continue;
        p.backAt = 0;
        this.tell({ t: 'pickup', id: p.id, on: true });
      }
      const taker = this.members.find((m) => !m.deadUntil && Math.hypot(m.x - p.x, m.z - p.z) < 0.95 && (p.kind === 'heal' ? m.hp < MAX_HP : m.charge < 100));
      if (!taker) continue;
      if (p.kind === 'heal') taker.hp = Math.min(MAX_HP, taker.hp + 40);
      else taker.charge = Math.min(100, taker.charge + 50);
      p.backAt = now + 15000;
      this.tell({ t: 'pickup', id: p.id, on: false, by: taker.id });
    }
    const list = this.members.map((m) => [
      m.id, round(m.x), round(m.z), round(m.yaw), round(m.pitch), Math.ceil(m.hp),
      (m.shield > 0 ? 1 : 0) | (now < m.overUntil ? 2 : 0) | (m.deadUntil ? 4 : 0) | (now < m.safeUntil ? 8 : 0), m.gun,
    ]);
    const text = JSON.stringify(list);
    for (const m of this.members) {
      if (m.ws?.readyState === 1 && m.ws.bufferedAmount < 60000) m.ws.send(`{"t":"snap","now":${now},"me":[${m.shield},${Math.round(m.charge)},${m.shieldUsed ? 1 : 0}],"p":${text}}`);
    }
  }
}

export const inWorld = (x, z) => Math.abs(x) <= HALF && Math.abs(z) <= HALF;
