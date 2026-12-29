import { randomBytes } from 'node:crypto';
import {
  WEAPONS, FINISHES, MAX_HP, SHIELD_HP, OVER_MS, CHILL_MS, CHILL_SLOW, damageFor, fullAmmo, cleanLoadout, cleanFinish, cleanOutfit, OUTFITS, EARN,
} from './public/js/rules.js';
import {
  MAPS, EYE, SPEED, LANE_BOOST, JUMP, WORLD_GOAL, WORLD_SIZE, cleanMap, settle, glide, groundAt, padAt, laneAt, castShot, canSee, aimFrom, openPath,
  BOMB, CELL, throwBomb, rollBomb, cellHit, blastAt,
} from './public/js/world-map.js';

const TICK_MS = 66;
const JITTER_MS = 300;
const REWIND_MS = 450;
const FIRST = ['Lime', 'Coral', 'Turbo', 'Cosmic', 'Pixel', 'Neon', 'Solar', 'Swift', 'Rocket', 'Mega', 'Lucky', 'Zippy'];
const LAST = ['Fox', 'Otter', 'Comet', 'Falcon', 'Gecko', 'Panda', 'Tiger', 'Raven', 'Koala', 'Shark', 'Moose', 'Lynx'];
const BOT_GUNS = ['pulse', 'carbine', 'trident', 'sidearm', 'scout', 'wrangler', 'quacker', 'bubbler', 'disco', 'kraken', 'inferno'];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const round = (v, n = 100) => Math.round(v * n) / n;
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class World {
  constructor(code, { online = false, bots = true, map = 'arena', respawnMs = 3000, restMs = 9000, goal = WORLD_GOAL, reward = () => {}, onEmpty = () => {} } = {}) {
    Object.assign(this, { code, online, bots, respawnMs, restMs, goal, reward, onEmpty });
    this.members = [];
    this.nextId = 1;
    this.bombs = [];
    this.nextBomb = 1;
    this.phase = 'live';
    this.setMap(cleanMap(map));
    this.last = Date.now();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  setMap(id) {
    this.map = MAPS[id];
    this.bombs = [];
    this.pickups = this.map.pickups.map((p, n) => ({ ...p, id: n, backAt: 0 }));
    this.cells = this.map.cells.map((c, n) => ({ ...c, id: n, backAt: 0, fuseAt: 0 }));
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

  add({ ws = null, name, loadout, finish, outfit, purse = null, owned = [], bot = false }) {
    const member = {
      id: this.nextId, ws, bot, token: bot ? null : randomBytes(16).toString('hex'), name: this.online || bot ? this.callsign() : name,
      loadout: bot ? [pick(BOT_GUNS)] : cleanLoadout(loadout, owned), finish: bot ? pick(Object.keys(FINISHES)) : cleanFinish(finish, owned),
      outfit: bot ? pick(Object.keys(OUTFITS)) : cleanOutfit(outfit, owned), purse,
      tags: 0, charge: 0, seq: 0, x: 0, z: 0, y: 0, vy: 0, yaw: 0, pitch: 0, past: [],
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
    this.send(member, { t: 'world', you: member.id, code: this.code, online: this.online, goal: this.goal, phase: this.phase, map: this.map.id, now: Date.now() });
    this.send(member, { t: 'place', x: member.x, z: member.z, h: member.y, yaw: member.yaw, seq: member.seq });
    this.send(member, { t: 'pickups', off: this.pickups.filter((p) => p.backAt).map((p) => p.id), cells: this.cells.filter((c) => c.backAt).map((c) => c.id) });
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
    const wanted = this.online ? Math.max(0, this.map.crowd - people) : people < 2 ? this.map.crowd - 2 : 0;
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
    this.tell({ t: 'roster', list: this.members.map((m) => ({ id: m.id, name: m.name, finish: m.finish, outfit: m.outfit, bot: m.bot, tags: m.tags })) });
  }

  spawn(member) {
    const foes = this.members.filter((m) => m !== member && !m.deadUntil);
    const room = ([x, z]) => Math.min(45, ...foes.map((f) => Math.hypot(f.x - x, f.z - z)));
    const [x, z] = this.map.spawns.map((s) => ({ s, value: room(s) + Math.random() * 6 })).sort((a, b) => b.value - a.value)[0].s;
    Object.assign(member, {
      x, z, y: 0, vy: 0, base: 0, airAt: Date.now(), padUntil: 0, fastUntil: 0, warpAt: 0, yaw: Math.atan2(x, z), pitch: 0, hp: MAX_HP, shield: 0, shieldUsed: false, ammo: fullAmmo(), readyAt: {}, nextFire: 0, chillUntil: 0, overUntil: 0,
      deadUntil: 0, safeUntil: Date.now() + 2000, movedAt: Date.now(), budget: 1, past: [], gun: member.loadout[0], bombs: BOMB.max, bombAt: 0, refillAt: 0, px: 0, pz: 0, seq: member.seq + 1, goalNode: null, target: null,
    });
    this.send(member, { t: 'place', x, z, h: 0, yaw: member.yaw, seq: member.seq, fresh: true });
  }

  handle(member, msg) {
    if (msg.t === 'move') return this.move(member, msg);
    if (this.phase !== 'live' || member.deadUntil) return undefined;
    if (msg.t === 'fire') return this.fire(member, msg);
    if (msg.t === 'throw') return this.toss(member, msg);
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

  move(member, { x, z, y, p, s, h = 0 }) {
    if (![x, z, y, p, h].every(Number.isFinite)) return;
    member.yaw = turn(0, y);
    member.pitch = Math.max(-1.4, Math.min(1.4, p));
    if (member.deadUntil || s !== member.seq) return;
    const { map } = this;
    const now = Date.now();
    if (laneAt(map, x, z, h) || laneAt(map, member.x, member.z, member.y)) member.fastUntil = now + 900;
    const rate = SPEED * 1.15 * (now < member.fastUntil ? LANE_BOOST : 1);
    member.budget = Math.min(3, member.budget + ((now - member.movedAt) / 1000) * rate);
    member.movedAt = now;
    const step = Math.hypot(x - member.x, z - member.z);
    const [sx, sz] = settle(map, x, z, h);
    const grounded = h - groundAt(map, sx, sz, h) < 0.25;
    const pad = map.pads.some((q) => Math.hypot(q.x - x, q.z - z) < 1.9 && h - q.y < 2.2 && h > q.y - 0.4);
    if (pad) member.padUntil = now + 2800;
    const climb = h - member.base;
    const flying = climb > (now < member.padUntil ? 6.2 : 1.75) || h < -0.1 || (!grounded && now - member.airAt > 3500);
    const blocked = step > 0.3 && !canSee(map, [member.x, member.y + 0.6, member.z], [sx, h + 0.6, sz]);
    if (step > member.budget || Math.hypot(sx - x, sz - z) > 0.15 || blocked || flying) {
      member.seq += 1;
      [member.x, member.z] = settle(map, member.x, member.z, member.y);
      this.send(member, { t: 'place', x: member.x, z: member.z, h: member.y, seq: member.seq });
      return;
    }
    if (grounded) Object.assign(member, { airAt: now, base: h });
    member.budget -= step;
    Object.assign(member, { x: sx, z: sz, y: h });
  }

  warp(member, now) {
    const gate = this.map.warps.find((w) => member.y < 0.5 && Math.hypot(w.x - member.x, w.z - member.z) < 0.95);
    if (!gate || now < member.warpAt) return;
    const out = this.map.warps[gate.to];
    const far = Math.hypot(out.x, out.z);
    const from = [member.x, member.z];
    member.seq += 1;
    Object.assign(member, {
      x: out.x - (out.x / far) * 1.5, z: out.z - (out.z / far) * 1.5, y: 0, vy: 0, base: 0, airAt: now, past: [], warpAt: now + 1200, goalNode: null, yaw: Math.atan2(out.x, out.z), budget: 1,
    });
    this.send(member, { t: 'place', x: member.x, z: member.z, h: 0, yaw: member.yaw, seq: member.seq });
    this.tell({ t: 'warp', id: member.id, from: from.map((v) => round(v)), to: [round(member.x), round(member.z)] });
  }

  spotOf(member, at) {
    const { past } = member;
    for (let i = past.length - 1; i > 0; i -= 1) {
      const [a, b] = [past[i - 1], past[i]];
      if (a.t <= at && at <= b.t) {
        const part = (at - a.t) / Math.max(1, b.t - a.t);
        return { x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part, y: a.y + (b.y - a.y) * part, member };
      }
    }
    return { x: member.x, z: member.z, y: member.y, member };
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
    const from = [shooter.x, shooter.y + EYE, shooter.z];
    const dir = aimFrom(msg.y, Math.max(-1.5, Math.min(1.5, msg.p)));
    const at = Math.max(now - REWIND_MS, Math.min(now, Number(msg.at) || now));
    const targets = this.members.filter((m) => m !== shooter && !m.deadUntil && now >= m.safeUntil).map((m) => this.spotOf(m, at));
    const { hit, reach } = castShot(this.map, from, dir, targets, weapon.assist);
    const struck = cellHit(this.map, this.cells, from, dir, reach);
    const end = struck?.distance ?? reach;
    this.tell({ t: 'shot', by: shooter.id, w: id, to: from.map((v, i) => round(v + dir[i] * end)), hit: !!hit && !struck });
    if (struck) this.burst(struck.cell, shooter);
    else if (hit) this.damage(shooter, hit.target.member, id, hit.zone, hit.near);
  }

  damage(shooter, target, id, zone, near) {
    const weapon = WEAPONS[id];
    const now = Date.now();
    const damage = damageFor(id, zone, near, now < shooter.overUntil);
    const taken = this.wound(shooter, target, damage, { id, zone, pierce: weapon.pierce, chill: !!weapon.chill });
    if (weapon.leech) shooter.hp = Math.min(MAX_HP, shooter.hp + Math.round(taken * weapon.leech));
    if (weapon.chill) target.chillUntil = now + CHILL_MS;
  }

  wound(shooter, target, damage, { id, zone, pierce = false, chill = false }) {
    const now = Date.now();
    const absorbed = pierce ? 0 : Math.min(target.shield, damage);
    target.shield -= absorbed;
    const taken = Math.min(target.hp, damage - absorbed);
    target.hp -= taken;
    const self = shooter === target;
    if (!self && now >= shooter.overUntil) shooter.charge = Math.min(100, shooter.charge + damage * 0.5);
    if (!self && now >= target.overUntil) target.charge = Math.min(100, target.charge + damage * 0.25);
    if (!self) this.send(shooter, { t: 'dealt', to: target.id, damage, zone, absorbed });
    this.send(target, { t: 'hurt', by: shooter.id, damage, absorbed, chill, x: round(shooter.x), z: round(shooter.z) });
    if (target.bot && !self && Math.random() < 0.6) target.target = shooter.id;
    if (target.hp > 0) return taken;
    target.deadUntil = now + this.respawnMs;
    if (!self) {
      shooter.tags += 1;
      this.reward(shooter, target.bot ? EARN.botTag : EARN.tag, null);
    }
    this.tell({ t: 'tagged', by: shooter.id, who: target.id, w: id });
    this.roster();
    if (shooter.tags >= this.goal && this.phase === 'live') this.finish(shooter);
    return taken;
  }

  toss(member, { y, p }) {
    const now = Date.now();
    if (!Number.isFinite(y) || !Number.isFinite(p) || member.bombs < 1 || now < member.bombAt) return;
    member.bombs -= 1;
    member.bombAt = now + BOMB.gap;
    if (!member.refillAt) member.refillAt = now + BOMB.refill;
    member.safeUntil = 0;
    const bomb = { ...throwBomb([member.x, member.y + EYE, member.z], y, Math.max(-1.5, Math.min(1.5, p))), id: this.nextBomb, by: member.id, bornAt: now };
    this.nextBomb += 1;
    this.bombs.push(bomb);
    this.tell({ t: 'bomb', id: bomb.id, by: member.id, s: [bomb.x, bomb.y, bomb.z, bomb.vx, bomb.vy, bomb.vz].map((v) => round(v, 1000)) });
  }

  burst(cell, by) {
    if (cell.backAt) return;
    cell.backAt = Date.now() + CELL.back;
    cell.fuseAt = 0;
    this.blast([cell.x, cell.y + 0.9, cell.z], by, CELL, { cell: cell.id });
  }

  blast(spot, by, { radius, damage }, extra) {
    this.tell({ t: 'boom', at: spot.map((v) => round(v)), by: by.id, ...extra });
    const now = Date.now();
    for (const cell of this.cells) {
      if (cell.backAt || cell.fuseAt || Math.hypot(cell.x - spot[0], cell.y + 0.9 - spot[1], cell.z - spot[2]) > radius) continue;
      if (!canSee(this.map, spot, [cell.x, cell.y + 0.9, cell.z])) continue;
      Object.assign(cell, { fuseAt: now + 160, litBy: by.id });
    }
    for (const m of [...this.members]) {
      if (m.deadUntil || now < m.safeUntil) continue;
      const power = blastAt(this.map, spot, m, radius);
      if (!power) continue;
      const far = Math.hypot(m.x - spot[0], m.z - spot[2]) || 1;
      const push = { x: ((m.x - spot[0]) / far) * power * 9, z: ((m.z - spot[2]) / far) * power * 9, y: 4 + power * 5 };
      Object.assign(m, { padUntil: now + 2800, fastUntil: now + 1400, budget: m.budget + 3 });
      if (m.bot) Object.assign(m, { px: push.x, pz: push.z, vy: push.y, y: m.y + 0.02 });
      else this.send(m, { t: 'push', x: round(push.x), y: round(push.y), z: round(push.z) });
      const boost = now < by.overUntil ? 1.5 : 1;
      this.wound(by, m, Math.round(damage * power * (m === by ? 0.35 : boost)), { id: 'bomb', zone: 'body' });
      if (this.phase !== 'live') return;
    }
  }

  runBombs(now, dt) {
    for (const bomb of [...this.bombs]) {
      const by = this.members.find((m) => m.id === bomb.by);
      rollBomb(this.map, bomb, dt);
      const touched = now - bomb.bornAt > 90 && this.members.some((m) => m.id !== bomb.by && !m.deadUntil && now >= m.safeUntil && Math.hypot(m.x - bomb.x, m.z - bomb.z) < 0.6 && bomb.y > m.y - 0.1 && bomb.y < m.y + 1.9);
      if (by && !touched && now - bomb.bornAt < BOMB.fuse) continue;
      this.bombs = this.bombs.filter((b) => b !== bomb);
      if (by) this.blast([bomb.x, bomb.y, bomb.z], by, BOMB, { id: bomb.id });
      else this.tell({ t: 'boom', id: bomb.id, at: null });
      if (this.phase !== 'live') return;
    }
    for (const cell of this.cells) {
      if (cell.fuseAt && now >= cell.fuseAt) {
        const by = this.members.find((m) => m.id === cell.litBy);
        cell.fuseAt = 0;
        if (by) this.burst(cell, by);
      }
      if (cell.backAt && now >= cell.backAt) {
        cell.backAt = 0;
        this.tell({ t: 'cell', id: cell.id });
      }
      if (this.phase !== 'live') return;
    }
  }

  finish(winner) {
    this.phase = 'over';
    this.bombs = [];
    this.tell({ t: 'won', by: winner.id, next: this.restMs });
    this.people.filter((m) => m === winner || m.tags >= 3).forEach((m) => this.reward(m, m === winner ? EARN.roundWin : EARN.roundPlayed, m === winner ? 'You won the round' : 'Round finished'));
    this.restTimer = setTimeout(() => {
      this.phase = 'live';
      this.members.forEach((m) => { m.tags = 0; m.charge = 0; });
      if (this.online) {
        const ids = Object.keys(MAPS);
        this.setMap(ids[(ids.indexOf(this.map.id) + 1) % ids.length]);
        this.balance();
      }
      this.cells.forEach((c) => Object.assign(c, { backAt: 0, fuseAt: 0 }));
      this.pickups.forEach((q) => { q.backAt = 0; });
      this.tell({ t: 'map', map: this.map.id });
      this.tell({ t: 'pickups', off: [], cells: [] });
      this.members.forEach((m) => this.spawn(m));
      this.tell({ t: 'again' });
      this.roster();
    }, this.restMs);
  }

  think(bot, dt, now) {
    const { map } = this;
    const eye = [bot.x, bot.y + EYE, bot.z];
    const sees = (m) => m !== bot && !m.deadUntil && now >= m.safeUntil && Math.hypot(m.x - bot.x, m.z - bot.z) < 22 && canSee(map, eye, [m.x, m.y + 1.2, m.z]);
    if (now > (bot.lookAt ?? 0)) {
      bot.lookAt = now + 350 + Math.random() * 300;
      const seen = this.members.filter(sees).sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z));
      const next = seen.find((m) => m.id === bot.target) ?? seen[0] ?? null;
      if (next?.id !== bot.target) bot.shootAt = now + 500 + Math.random() * 500;
      bot.target = next?.id ?? null;
    }
    const reached = bot.goalNode && Math.hypot(bot.goalNode[0] - bot.x, bot.goalNode[1] - bot.z) < 0.7;
    if (!bot.goalNode || reached || now > bot.giveUp) {
      const from = reached ? map.nodes.indexOf(bot.goalNode) : -1;
      const open = from >= 0 ? map.links[from] : map.nodes.map((_, i) => i).filter((i) => Math.hypot(map.nodes[i][0] - bot.x, map.nodes[i][1] - bot.z) < 13 && openPath(map, [bot.x, bot.z], map.nodes[i]));
      const fresh = open.filter((i) => !bot.trail?.includes(i));
      const next = pick(fresh.length ? fresh : open.length ? open : map.nodes.map((_, i) => i));
      bot.goalNode = map.nodes[next];
      bot.trail = [...(bot.trail ?? []), next].slice(-6);
      bot.giveUp = now + 5000;
    }
    const foe = this.members.find((m) => m.id === bot.target && sees(m));
    const [gx, gz] = [bot.goalNode[0] - bot.x, bot.goalNode[1] - bot.z];
    const far = Math.hypot(gx, gz) || 1;
    const pace = (foe ? 1.7 : 2.9) * dt;
    glide(map, bot, (gx / far) * pace + bot.px * dt, (gz / far) * pace + bot.pz * dt, dt);
    const fade = Math.exp(-dt * (bot.grounded ? 9 : 1.4));
    bot.px *= fade;
    bot.pz *= fade;
    if (bot.grounded && Math.random() < (foe ? 0.03 : 0.004)) bot.vy = JUMP;
    const wanted = foe ? Math.atan2(-(foe.x - bot.x), -(foe.z - bot.z)) : Math.atan2(-gx, -gz);
    const off = turn(bot.yaw, wanted);
    bot.yaw = turn(0, bot.yaw + Math.sign(off) * Math.min(Math.abs(off), dt * 4.5));
    bot.pitch = 0;
    if (!foe || now < (bot.shootAt ?? 0) || Math.abs(off) > 0.25) return;
    const reach = Math.hypot(foe.x - bot.x, foe.z - bot.z);
    if (bot.bombs && reach > 6 && reach < 15 && Math.random() < 0.05) {
      this.toss(bot, { y: wanted + (Math.random() - 0.5) * 0.16, p: reach * 0.022 - 0.08 + Math.atan2(foe.y - bot.y, reach) });
      bot.shootAt = now + 700;
      return;
    }
    const gun = bot.loadout[0];
    const weapon = WEAPONS[gun];
    if (bot.ammo[gun] <= 0) {
      bot.ammo[gun] = weapon.mag;
      bot.readyAt[gun] = now + weapon.reload;
    }
    bot.shootAt = now + weapon.interval * (weapon.burst ?? 1.6) + 120 + Math.random() * 480;
    const distance = Math.hypot(foe.x - bot.x, foe.z - bot.z);
    const wobble = () => (Math.random() + Math.random() - 1) * 0.11;
    this.fire(bot, { w: gun, y: wanted + wobble(), p: Math.atan2(foe.y + 1.05 - bot.y - EYE, distance) + wobble() * 0.7 });
  }

  tick() {
    const now = Date.now();
    const dt = Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    for (const m of [...this.members]) {
      if (m.deadUntil && now >= m.deadUntil && this.phase === 'live') this.spawn(m);
      if (m.bot && !m.deadUntil && this.phase === 'live') this.think(m, dt, now);
      if (!m.deadUntil && this.phase === 'live') this.warp(m, now);
      m.past.push({ t: now, x: m.x, z: m.z, y: m.y });
      if (m.past.length > 12) m.past.shift();
    }
    if (this.phase === 'live') this.runBombs(now, dt);
    for (const m of this.members) {
      if (!m.refillAt || now < m.refillAt) continue;
      m.bombs = Math.min(BOMB.max, m.bombs + 1);
      m.refillAt = m.bombs < BOMB.max ? now + BOMB.refill : 0;
    }
    for (const p of this.pickups) {
      if (p.backAt) {
        if (now < p.backAt) continue;
        p.backAt = 0;
        this.tell({ t: 'pickup', id: p.id, on: true });
      }
      const taker = this.members.find((m) => !m.deadUntil && Math.hypot(m.x - p.x, m.z - p.z) < 0.95 && Math.abs(m.y - p.y) < 1.2 && (p.kind === 'mega' || (p.kind === 'heal' ? m.hp < MAX_HP : m.charge < 100)));
      if (!taker) continue;
      if (p.kind === 'heal') taker.hp = Math.min(MAX_HP, taker.hp + 40);
      else if (p.kind === 'charge') taker.charge = Math.min(100, taker.charge + 50);
      else Object.assign(taker, { hp: MAX_HP, shield: SHIELD_HP, charge: 100, bombs: BOMB.max });
      p.backAt = now + (p.kind === 'mega' ? 40000 : 15000);
      this.tell({ t: 'pickup', id: p.id, on: false, by: taker.id });
    }
    const list = this.members.map((m) => [
      m.id, round(m.x), round(m.z), round(m.yaw), round(m.pitch), Math.ceil(m.hp),
      (m.shield > 0 ? 1 : 0) | (now < m.overUntil ? 2 : 0) | (m.deadUntil ? 4 : 0) | (now < m.safeUntil ? 8 : 0), m.gun, round(m.y),
    ]);
    const text = JSON.stringify(list);
    for (const m of this.members) {
      if (m.ws?.readyState === 1 && m.ws.bufferedAmount < 60000) m.ws.send(`{"t":"snap","now":${now},"me":[${m.shield},${Math.round(m.charge)},${m.shieldUsed ? 1 : 0},${m.bombs}],"p":${text}}`);
    }
  }
}
