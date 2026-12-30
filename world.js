import { randomBytes, randomUUID } from 'node:crypto';
import { ICE_HP, ICE_BACK } from './public/js/frost-map.js';
import { Powers } from './powers.js';
import { POWERS } from './public/js/powers.js';
import { CARGO_HP } from './public/js/harbor-map.js';
import {
  WEAPONS, FINISHES, MAX_HP, SHIELD_HP, OVER_MS, CHILL_MS, CHILL_SLOW, damageFor, fullAmmo, cleanLoadout, cleanFinish, cleanOutfit, OUTFITS, XP, cleanRoom, roomLoadout, kindOf,
} from './public/js/rules.js';
import {
  MAPS, EYE, SPEED, LANE_BOOST, JUMP, WORLD_GOAL, WORLD_SIZE, cleanMap, settle, glide, groundAt, padAt, laneAt, castShot, canSee, aimFrom, openPath,
  BOMB, CELL, throwBomb, rollBomb, cellHit, blastAt, floorAt, liveMap, refreshIce, iceHit, runGear, ride, ridingAt,
} from './public/js/world-map.js';

const TICK_MS = 66;
const JITTER_MS = 300;
const REWIND_MS = 450;
const FIRST = ['Lime', 'Coral', 'Turbo', 'Cosmic', 'Pixel', 'Neon', 'Solar', 'Swift', 'Rocket', 'Mega', 'Lucky', 'Zippy'];
const LAST = ['Fox', 'Otter', 'Comet', 'Falcon', 'Gecko', 'Panda', 'Tiger', 'Raven', 'Koala', 'Shark', 'Moose', 'Lynx'];
const BOT_GUNS = ['pulse', 'carbine', 'trident', 'sidearm', 'scout', 'wrangler', 'quacker', 'bubbler', 'disco', 'kraken', 'inferno'];

const START_MS = 5000;
const INTRO_MS = 5000;
const GATHER_MS = 12000;
const SKILL = { easy: { wobble: 1.7, slow: 1.5, react: 1.7, pace: 0.85 }, normal: { wobble: 1, slow: 1, react: 1, pace: 1 }, hard: { wobble: 0.5, slow: 0.72, react: 0.5, pace: 1.12 } };
/* Someone who hasn't moved or fired for this long is away. A match has to be played for a while before it pays. */
const AWAY_MS = 20000;
const FAIR_MS = 45000;
const freshStats = () => ({ shots: 0, hits: 0, heads: 0, outs: 0, damage: 0, streak: 0, best: 0, bombs: 0 });
const freshPlay = () => ({ activeAt: Date.now(), playedMs: 0, pickups: 0, told: false });

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const round = (v, n = 100) => Math.round(v * n) / n;
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class World {
  constructor(code, { online = false, bots = true, map = 'arena', respawnMs = 3000, restMs = 9000, goal = WORLD_GOAL, room = null, introMs = INTRO_MS, startMs = START_MS, gatherMs = GATHER_MS, report = () => {}, fairMs = FAIR_MS, onEmpty = () => {} } = {}) {
    Object.assign(this, { code, online, bots, respawnMs, restMs, goal, report, fairMs, onEmpty, introMs, startMs, gatherMs });
    this.match = randomUUID();
    this.room = null;
    this.host = null;
    this.skill = SKILL.normal;
    this.members = [];
    this.powers = new Powers(this);
    this.nextId = 1;
    this.bombs = [];
    this.nextBomb = 1;
    this.votes = new Map();
    this.phase = 'live';
    if (room) {
      this.phase = 'lobby';
      this.setRoom(room);
    } else this.setMap(cleanMap(map));
    this.last = Date.now();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  setRoom(raw) {
    this.room = cleanRoom(raw, Object.keys(MAPS));
    if (this.room.open || !this.room.name) this.room.name = this.title ??= `${pick(FIRST)} ${pick(LAST)}`;
    this.goal = this.room.goal;
    this.respawnMs = this.room.respawn * 1000;
    this.skill = SKILL[this.room.level];
    this.members.forEach((m) => { if (!m.bot) m.name = this.room.open || this.online ? m.alias ??= this.callsign() : m.typed; });
    this.setMap(this.room.map);
  }

  get least() {
    return this.room?.mode === 'people' ? 2 : 1;
  }

  get canStart() {
    const people = this.people.filter((m) => m.ws).length;
    return people >= this.least && people + this.room.bots >= 2;
  }

  /* One vote each. A draw is decided by chance, and with no votes there is no winner. */
  tally() {
    const count = {};
    this.people.forEach((m) => { const id = this.votes.get(m.id); if (id) count[id] = (count[id] ?? 0) + 1; });
    return count;
  }

  chosen() {
    const count = this.tally();
    const most = Math.max(0, ...Object.values(count));
    return most ? pick(Object.keys(count).filter((id) => count[id] === most)) : null;
  }

  get voting() {
    return this.phase === 'over' ? !this.room || this.online || this.room.vote : this.phase === 'lobby' && this.online;
  }

  vote(member, id) {
    if (!this.voting || member.bot || !Object.hasOwn(MAPS, String(id))) return;
    this.votes.set(member.id, id);
    if (this.phase === 'lobby') {
      this.room.map = this.leading();
      this.tellLobby();
    } else this.tell({ t: 'votes', count: this.tally() });
  }

  /* The map that is ahead right now. The one already shown stays while it is level. */
  leading() {
    const count = this.tally();
    const best = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    return best && count[best] > (count[this.room.map] ?? 0) ? best : this.room.map;
  }

  tellLobby() {
    const list = this.members.filter((m) => !m.bot).map((m) => ({ id: m.id, name: m.name, outfit: m.outfit, finish: m.finish, gun: m.owned[0], ready: !!m.ready, here: !!m.ws, level: m.level }));
    this.members.forEach((m) => this.send(m, {
      t: 'lobby', code: this.code, you: m.id, host: this.host, quick: this.online, room: this.room, votes: this.online ? this.tally() : null, mine: this.votes.get(m.id) ?? null, least: this.least, can: this.canStart, startsIn: this.startAt ? Math.max(0, this.startAt - Date.now()) : null, list,
    }));
  }

  /* Everyone who is not playing sits in the lobby. Nothing in the world moves until a match starts. */
  toLobby() {
    clearTimeout(this.restTimer);
    this.cancelStart();
    this.phase = 'lobby';
    this.bombs = [];
    this.members = this.members.filter((m) => !m.bot);
    this.members.forEach((m) => { m.ready = false; });
    this.gather();
    this.tellLobby();
  }

  cancelStart() {
    clearTimeout(this.startTimer);
    this.startAt = 0;
  }

  /* Quick matches start by themselves a little after enough people have arrived. */
  gather() {
    if (this.phase !== 'lobby') return;
    if (this.startAt && !this.canStart) this.cancelStart();
    if (!this.online || !this.canStart) return;
    const wait = this.full ? this.startMs : this.gatherMs;
    if (!this.startAt || this.startAt - Date.now() > wait) this.countdown(wait);
  }

  countdown(ms) {
    this.cancelStart();
    this.startAt = Date.now() + ms;
    this.startTimer = setTimeout(() => {
      this.startAt = 0;
      if (this.canStart) this.begin();
      else this.tellLobby();
    }, ms);
  }

  begin() {
    clearTimeout(this.restTimer);
    this.cancelStart();
    this.members.filter((m) => !m.ws && !m.bot).forEach((m) => { clearTimeout(m.grace); });
    this.members = this.members.filter((m) => m.ws || m.bot);
    if (this.phase === 'over') this.room.map = this.chosen() ?? this.room.map;
    this.votes.clear();
    this.setMap(this.room.map);
    this.phase = 'intro';
    this.match = randomUUID();
    this.balance();
    this.members.forEach((m) => {
      Object.assign(m, { tags: 0, charge: 0, ready: false, stats: freshStats(), ...freshPlay() });
      if (!m.bot) m.loadout = roomLoadout(m.owned, this.room.weapons);
      this.spawn(m);
    });
    this.liveAt = Date.now() + this.introMs;
    this.endAt = this.room.minutes ? this.liveAt + this.room.minutes * 60000 : 0;
    this.members.forEach((m) => { if (m.ws) this.greet(m); });
    this.roster();
  }

  setMap(id) {
    this.map = liveMap(id);
    this.iceHp = this.map.gear ? CARGO_HP : ICE_HP;
    this.ice = (this.map.ice ?? []).map(() => ({ hp: this.iceHp, backAt: 0 }));
    this.doorsUntil = (this.map.doors ?? []).map(() => 0);
    runGear(this.map, Date.now());
    this.bombs = [];
    this.pickups = this.map.pickups.map((p, n) => ({ ...p, id: n, backAt: this.room && !this.room.powerups ? Infinity : 0 }));
    this.cells = this.map.cells.map((c, n) => ({ ...c, id: n, backAt: 0, fuseAt: 0 }));
    this.powers.start(!this.room || this.room.powers);
  }

  get people() {
    return this.members.filter((m) => !m.bot);
  }

  get full() {
    return this.people.length >= (this.room?.max ?? WORLD_SIZE);
  }

  callsign() {
    for (let i = 0; i < 60; i += 1) {
      const name = `${pick(FIRST)} ${pick(LAST)}`;
      if (!this.members.some((m) => m.name === name)) return name;
    }
    return `Player ${this.nextId}`;
  }

  add({ ws = null, name, loadout, finish, outfit, purse = null, owned = [], level = 1, bot = false, wish = null }) {
    const arms = bot ? [pick(this.room && this.room.weapons !== 'all' ? Object.keys(WEAPONS).filter((id) => kindOf(id) === this.room.weapons && WEAPONS[id].range < 1) : BOT_GUNS)] : cleanLoadout(loadout, owned);
    const hidden = this.online || this.room?.open;
    const member = {
      id: this.nextId, ws, bot, token: bot ? null : randomBytes(16).toString('hex'), name: hidden || bot ? this.callsign() : name, typed: name, level,
      owned: arms, loadout: bot || !this.room ? arms : roomLoadout(arms, this.room.weapons), stats: freshStats(), finish: bot ? pick(Object.keys(FINISHES)) : cleanFinish(finish, owned),
      outfit: bot ? pick(Object.keys(OUTFITS)) : cleanOutfit(outfit, owned), purse,
      tags: 0, charge: 0, seq: 0, x: 0, z: 0, y: 0, vy: 0, yaw: 0, pitch: 0, past: [], ...freshPlay(),
    };
    this.nextId += 1;
    if (hidden && !bot) member.alias = member.name;
    this.powers.clear(member);
    this.members.push(member);
    if (!bot) this.host ??= member.id;
    if (this.phase === 'lobby') {
      if (wish && this.online) {
        this.votes.set(member.id, wish);
        this.room.map = this.leading();
      }
      this.send(member, { t: 'joined', kind: 'world', code: this.code, token: member.token });
      this.gather();
      this.tellLobby();
      return member;
    }
    this.spawn(member);
    if (ws) this.greet(member);
    if (!bot) this.balance();
    this.roster();
    return member;
  }

  greet(member) {
    this.send(member, { t: 'joined', kind: 'world', code: this.code, token: member.token });
    this.send(member, { t: 'world', you: member.id, code: this.code, online: this.online, goal: this.goal, phase: this.phase, map: this.map.id, now: Date.now(), room: this.room, host: this.host, loadout: member.loadout,
      liveIn: this.phase === 'intro' ? this.liveAt - Date.now() : 0, endsIn: this.endAt ? this.endAt - Date.now() : null,
    });
    this.send(member, { t: 'place', x: member.x, z: member.z, h: member.y, yaw: member.yaw, seq: member.seq });
    this.send(member, { t: 'pickups', off: this.pickups.filter((p) => p.backAt).map((p) => p.id), cells: this.cells.filter((c) => c.backAt).map((c) => c.id) });
    this.send(member, { t: 'spot', on: this.powers.on, all: this.powers.spotsNow() });
    if (this.map.ice) this.send(member, { t: 'ice', all: this.ice.map((w) => (w.backAt ? 0 : w.hp)) });
    if (this.map.doors) this.send(member, { t: 'door', all: this.map.doors.map((d) => !this.map.shut.has(d.door)) });
  }

  resume(member, ws) {
    clearTimeout(member.grace);
    const old = member.ws;
    member.ws = ws;
    if (this.phase === 'lobby') {
      this.send(member, { t: 'joined', kind: 'world', code: this.code, token: member.token });
      this.gather();
      this.tellLobby();
      return old;
    }
    this.greet(member);
    this.roster();
    if (this.phase === 'over') {
      this.send(member, this.result);
      this.send(member, { t: 'votes', count: this.tally() });
    }
    return old;
  }

  drop(member) {
    member.ws = null;
    member.grace = setTimeout(() => this.remove(member), 15000);
    if (this.phase === 'lobby') {
      this.gather();
      this.tellLobby();
    }
  }

  remove(member) {
    clearTimeout(member.grace);
    if (this.phase === 'live') this.closeBook(member, { left: true });
    this.members = this.members.filter((m) => m !== member);
    this.votes.delete(member.id);
    if (!this.people.length) {
      this.close();
      this.onEmpty(this);
      return;
    }
    if (this.host === member.id) this.host = this.people.find((m) => m.ws)?.id ?? this.people[0].id;
    if (this.room && this.phase !== 'lobby' && this.people.length < this.least) {
      if (this.phase === 'live') this.people.forEach((m) => this.closeBook(m, { left: true }));
      this.toLobby();
      return;
    }
    if (this.phase === 'lobby') {
      this.gather();
      this.tellLobby();
      return;
    }
    if (!member.bot) this.balance();
    this.roster();
  }

  close() {
    clearInterval(this.timer);
    clearTimeout(this.restTimer);
    clearTimeout(this.startTimer);
    this.members.forEach((m) => clearTimeout(m.grace));
  }

  /* Reports how someone's match went, once. */
  closeBook(m, more) {
    if (m.bot || m.told || !m.stats) return;
    m.told = true;
    const real = this.people.filter((o) => o !== m && o.purse !== m.purse && o.playedMs >= this.fairMs / 2).length;
    const fair = m.playedMs >= this.fairMs && (m.tags > 0 || m.stats.shots >= 5);
    this.report(m, { t: 'end', match: this.match, room: !this.online, map: this.map.id, real, fair, win: false, pickups: m.pickups, stats: { ...m.stats, tags: m.tags }, xp: XP.played, ...more });
  }

  balance() {
    if (!this.bots && !this.room) return;
    const people = this.people.length;
    const wanted = this.room ? (this.room.mode === 'people' ? 0 : Math.max(0, Math.min(this.room.bots, this.room.max - people))) : this.online ? Math.max(0, this.map.crowd - people) : people < 2 ? this.map.crowd - 2 : 0;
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
    this.tell({ t: 'roster', list: this.members.map((m) => ({ id: m.id, name: m.name, finish: m.finish, outfit: m.outfit, bot: m.bot, tags: m.tags, level: m.bot ? 0 : m.level })) });
  }

  spawn(member) {
    const foes = this.members.filter((m) => m !== member && !m.deadUntil);
    const room = ([x, z]) => Math.min(45, ...foes.map((f) => Math.hypot(f.x - x, f.z - z)));
    const [x, z] = this.map.spawns.map((s) => ({ s, value: room(s) + Math.random() * 6 })).sort((a, b) => b.value - a.value)[0].s;
    const y = floorAt(this.map, x, z);
    Object.assign(member, {
      x, z, y, vy: 0, base: y, airAt: Date.now(), padUntil: 0, fastUntil: 0, warpAt: 0, yaw: Math.atan2(x, z), pitch: 0, hp: MAX_HP, shield: 0, shieldUsed: false, ammo: fullAmmo(), readyAt: {}, nextFire: 0, chillUntil: 0, overUntil: 0,
      deadUntil: 0, safeUntil: Date.now() + 2000, movedAt: Date.now(), budget: 1, past: [], gun: member.loadout[0], bombs: BOMB.max, bombAt: 0, refillAt: 0, px: 0, pz: 0, seq: member.seq + 1, goalNode: null, target: null,
    });
    this.send(member, { t: 'place', x, z, h: y, yaw: member.yaw, seq: member.seq, fresh: true });
  }

  restyle(member, { loadout, finish, outfit }, owned) {
    if (this.phase !== 'lobby') return;
    Object.assign(member, { owned: cleanLoadout(loadout, owned), finish: cleanFinish(finish, owned), outfit: cleanOutfit(outfit, owned) });
    this.tellLobby();
  }

  /* Things players do outside of a match. Only the host can change the room or start it. */
  inLobby(member, msg) {
    const leads = member.id === this.host && !this.online;
    if (msg.t === 'set' && leads && this.phase === 'lobby') {
      const asked = cleanRoom({ ...this.room, ...(msg.room && typeof msg.room === 'object' ? msg.room : {}) }, Object.keys(MAPS));
      if (asked.max < this.people.length) asked.max = this.room.max;
      this.setRoom(asked);
      this.cancelStart();
      this.tellLobby();
    } else if (msg.t === 'start' && leads && this.phase === 'lobby' && this.canStart && !this.startAt) {
      this.countdown(this.startMs);
      this.tellLobby();
    } else if (msg.t === 'stop' && leads && this.phase === 'lobby' && this.startAt) {
      this.cancelStart();
      this.tellLobby();
    } else if (msg.t === 'ready' && ['lobby', 'over'].includes(this.phase)) {
      member.ready = !!msg.on;
      if (this.phase === 'lobby') this.tellLobby();
      else {
        const here = this.people.filter((m) => m.ws);
        this.tell({ t: 'rematch', ready: here.filter((m) => m.ready).length, of: here.length });
        if (here.every((m) => m.ready) && this.canStart) this.begin();
      }
    } else if (msg.t === 'lobby' && this.phase === 'over' && leads) this.toLobby();
    else if (msg.t === 'kick' && leads && !this.online && msg.id !== member.id) {
      const out = this.people.find((m) => m.id === msg.id);
      if (!out) return;
      this.send(out, { t: 'error', error: 'The host removed you from this room.' });
      const { ws } = out;
      out.ws = null;
      if (ws) ws.member = null;
      ws?.close();
      this.remove(out);
    }
  }

  handle(member, msg) {
    if (msg.t === 'vote') return this.vote(member, msg.map);
    if (this.room && ['set', 'start', 'stop', 'ready', 'lobby', 'kick'].includes(msg.t)) return this.inLobby(member, msg);
    if (this.phase === 'lobby' || this.phase === 'intro') return undefined;
    if (msg.t === 'move') return this.move(member, msg);
    if (this.phase !== 'live' || member.deadUntil) return undefined;
    if (msg.t === 'fire') return this.fire(member, msg);
    if (msg.t === 'throw') return this.toss(member, msg);
    if (msg.t === 'power') return this.powers.use(member, msg);
    if (msg.t === 'reload' && member.loadout.includes(msg.w)) {
      member.ammo[msg.w] = WEAPONS[msg.w].mag;
      member.readyAt[msg.w] = Date.now() + this.powers.reloadTime(member, msg.w);
      member.gun = msg.w;
      this.tell({ t: 'reload', by: member.id, w: msg.w });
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
    const riding = ridingAt(map, x, z, h);
    if (riding || laneAt(map, x, z, h) || laneAt(map, member.x, member.z, member.y)) member.fastUntil = now + 900;
    const rate = SPEED * 1.15 * (now < member.fastUntil ? LANE_BOOST : 1) * this.powers.speed(member, now);
    const leaping = this.powers.has(member, 'leap') || now < (member.leapUntil ?? 0);
    if (this.powers.has(member, 'leap')) member.leapUntil = now + 1800;
    member.budget = Math.min(3, member.budget + ((now - member.movedAt) / 1000) * rate);
    member.movedAt = now;
    const step = Math.hypot(x - member.x, z - member.z);
    const [sx, sz] = settle(map, x, z, h, true);
    const grounded = riding || h - groundAt(map, sx, sz, h) < 0.25;
    const pad = map.pads.some((q) => Math.hypot(q.x - x, q.z - z) < 1.9 && h - q.y < 2.2 && h > q.y - 0.4);
    if (pad) member.padUntil = now + 2800;
    const climb = h - member.base;
    const hanging = !grounded && now - member.airAt > 3500;
    const flying = climb > (now < member.padUntil ? (leaping ? 8.6 : 6.2) : leaping ? 4 : 1.75) || h < (map.low ?? 0) - 0.1 || hanging;
    const blocked = step > 0.3 && !riding && !canSee(map, [member.x, member.y + 0.6, member.z], [sx, h + 0.6, sz]);
    if (step > member.budget || Math.hypot(sx - x, sz - z) > 0.15 || blocked || flying) {
      member.seq += 1;
      [member.x, member.z] = settle(map, member.x, member.z, member.y);
      /* Someone who hangs in the air, on a very slow phone for example, is put back on the ground. */
      if (hanging) {
        member.y = groundAt(map, member.x, member.z, member.y);
        Object.assign(member, { base: member.y, airAt: now });
      }
      this.send(member, { t: 'place', x: member.x, z: member.z, h: member.y, seq: member.seq });
      return;
    }
    if (step > 0.02) member.activeAt = now;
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
    shooter.activeAt = Date.now();
    const id = msg.w;
    if (!shooter.loadout.includes(id) || !Number.isFinite(msg.y) || !Number.isFinite(msg.p)) return;
    const weapon = WEAPONS[id];
    const now = Date.now();
    if (now < shooter.nextFire - JITTER_MS || now < (shooter.readyAt[id] ?? 0) - JITTER_MS || shooter.ammo[id] <= 0) return;
    shooter.nextFire = Math.max(now, shooter.nextFire) + weapon.interval * (now < shooter.chillUntil ? CHILL_SLOW : 1);
    shooter.ammo[id] -= 1;
    shooter.stats.shots += 1;
    shooter.safeUntil = 0;
    this.powers.fired(shooter);
    shooter.gun = id;
    const from = [shooter.x, shooter.y + EYE, shooter.z];
    const dir = aimFrom(msg.y, Math.max(-1.5, Math.min(1.5, msg.p)));
    const at = Math.max(now - REWIND_MS, Math.min(now, Number(msg.at) || now));
    const targets = this.members.filter((m) => m !== shooter && !m.deadUntil && now >= m.safeUntil).map((m) => this.spotOf(m, at));
    const { hit, reach } = castShot(this.map, from, dir, targets, weapon.assist);
    const struck = cellHit(this.map, this.cells, from, dir, reach);
    const end = struck?.distance ?? reach;
    this.tell({ t: 'shot', by: shooter.id, w: id, to: from.map((v, i) => round(v + dir[i] * end)), hit: !!hit && !struck });
    const block = !struck && !hit ? iceHit(this.map, from, dir, reach) : null;
    if (block) this.chip(block, weapon.damage * (weapon.falloff ? 1.4 : 1));
    if (struck) this.burst(struck.cell, shooter);
    else if (hit) this.damage(shooter, hit.target.member, id, hit.zone, hit.near);
  }

  /* Ice walls: every client hears how much is left, so they all break at the same moment. */
  chip(block, amount) {
    const wall = this.ice[block.ice];
    if (wall.backAt) return;
    wall.hp = Math.max(0, Math.round(wall.hp - amount));
    if (!wall.hp) {
      wall.backAt = Date.now() + ICE_BACK;
      this.map.standing.delete(block.ice);
      refreshIce(this.map);
    }
    this.tell({ t: 'ice', id: block.ice, hp: wall.hp });
  }

  regrow(now) {
    this.ice.forEach((wall, id) => {
      if (!wall.backAt || now < wall.backAt) return;
      const b = this.map.ice[id];
      if (this.members.some((m) => Math.abs(m.x - b.x) < b.w / 2 + 0.9 && Math.abs(m.z - b.z) < b.d / 2 + 0.9 && m.y < b.y + b.h && m.y + 2 > b.y)) return;
      Object.assign(wall, { hp: this.iceHp, backAt: 0 });
      this.map.standing.add(id);
      refreshIce(this.map);
      this.tell({ t: 'ice', id, hp: this.iceHp });
    });
  }

  /* Doors open for anyone who comes close and shut a little later. Everyone is told, so they are open or shut for all at the same time. */
  runDoors(now) {
    this.map.doors.forEach((d, id) => {
      if (this.members.some((m) => !m.deadUntil && Math.abs(m.x - d.x) < d.w / 2 + 3.2 && Math.abs(m.z - d.z) < d.d / 2 + 3.2 && m.y < 2.4 && m.y > -1)) this.doorsUntil[id] = now + 1300;
      const shut = now >= this.doorsUntil[id];
      if (shut === this.map.shut.has(id)) return;
      if (shut) this.map.shut.add(id);
      else this.map.shut.delete(id);
      refreshIce(this.map);
      this.tell({ t: 'door', id, open: !shut });
    });
  }

  damage(shooter, target, id, zone, near) {
    const weapon = WEAPONS[id];
    const now = Date.now();
    const damage = damageFor(id, zone, near, now < shooter.overUntil);
    if (damage) shooter.stats.hits += 1;
    if (zone === 'head') shooter.stats.heads += 1;
    const taken = this.wound(shooter, target, damage, { id, zone, pierce: weapon.pierce, chill: !!weapon.chill });
    if (weapon.leech) shooter.hp = Math.min(MAX_HP, shooter.hp + Math.round(taken * weapon.leech));
    if (weapon.chill) target.chillUntil = now + CHILL_MS;
  }

  wound(shooter, target, damage, { id, zone, pierce = false, chill = false }) {
    const now = Date.now();
    const whole = damage;
    damage = this.powers.absorb(target, damage);
    if (!damage) {
      if (shooter !== target) this.send(shooter, { t: 'dealt', to: target.id, damage: whole, zone, absorbed: whole });
      this.send(target, { t: 'hurt', by: shooter.id, damage: whole, absorbed: whole, chill, x: round(shooter.x), z: round(shooter.z) });
      return 0;
    }
    const absorbed = pierce ? 0 : Math.min(target.shield, damage);
    target.shield -= absorbed;
    const taken = Math.min(target.hp, damage - absorbed);
    target.hp -= taken;
    const self = shooter === target;
    if (!self) shooter.stats.damage += absorbed + taken;
    if (!self && now >= shooter.overUntil) shooter.charge = Math.min(100, shooter.charge + damage * 0.5);
    if (!self && now >= target.overUntil) target.charge = Math.min(100, target.charge + damage * 0.25);
    if (!self) this.send(shooter, { t: 'dealt', to: target.id, damage, zone, absorbed });
    this.send(target, { t: 'hurt', by: shooter.id, damage, absorbed, chill, x: round(shooter.x), z: round(shooter.z) });
    if (target.bot && !self && Math.random() < 0.6) target.target = shooter.id;
    if (target.hp > 0 || this.powers.save(target)) return taken;
    this.powers.end(target);
    target.deadUntil = now + this.respawnMs;
    target.stats.outs += 1;
    target.stats.streak = 0;
    if (!self) {
      shooter.tags += 1;
      shooter.stats.streak += 1;
      shooter.stats.best = Math.max(shooter.stats.best, shooter.stats.streak);
      if (id === 'bomb') shooter.stats.bombs += 1;
      if (!shooter.bot) this.report(shooter, { t: 'tag', match: this.match, room: !this.online, bot: target.bot, foe: target.purse, idle: !target.bot && now - target.activeAt > AWAY_MS, kind: id === 'bomb' ? 'bombs' : kindOf(id), xp: target.bot ? XP.botTag : XP.tag });
    }
    this.tell({ t: 'tagged', by: shooter.id, who: target.id, w: id, row: self ? 0 : shooter.stats.streak, back: this.respawnMs });
    this.roster();
    if (shooter.tags >= this.goal && this.phase === 'live') this.finish(shooter);
    return taken;
  }

  toss(member, { y, p }) {
    const now = Date.now();
    if (!Number.isFinite(y) || !Number.isFinite(p) || member.bombs < 1 || now < member.bombAt || (this.room && !this.room.bombs)) return;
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
    for (const b of this.map.ice ?? []) {
      const gap = Math.hypot(Math.max(0, Math.abs(spot[0] - b.x) - b.w / 2), Math.max(0, Math.abs(spot[2] - b.z) - b.d / 2), Math.max(0, b.y - spot[1], spot[1] - b.y - b.h));
      if (gap < radius * 0.6) this.chip(b, damage * 1.2 * (1 - gap / radius));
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
    this.votes.clear();
    this.bombs = [];
    this.result = {
      t: 'won', seed: Math.floor(Math.random() * 1e6), map: this.map.id, vote: this.voting, by: winner?.id ?? null, next: this.restMs, room: !!this.room, quick: this.online,
      list: [...this.members].sort((a, b) => b.tags - a.tags || a.stats.outs - b.stats.outs).map((m) => ({ id: m.id, name: m.name, bot: m.bot, outfit: m.outfit, finish: m.finish, gun: m.gun, tags: m.tags, ...m.stats, streak: undefined })),
    };
    this.tell(this.result);
    this.people.forEach((m) => this.closeBook(m, m === winner ? { win: true, xp: XP.win } : {}));
    this.restTimer = setTimeout(() => {
      if (this.room) {
        const ids = Object.keys(MAPS);
        this.room.map = this.chosen() ?? (this.online ? ids[(ids.indexOf(this.map.id) + 1) % ids.length] : this.room.map);
        this.votes.clear();
        this.toLobby();
        return;
      }
      this.phase = 'live';
      this.members.forEach((m) => { m.tags = 0; m.charge = 0; Object.assign(m, { stats: freshStats(), ...freshPlay() }); });
      this.match = randomUUID();
      if (this.online) {
        const ids = Object.keys(MAPS);
        this.setMap(this.chosen() ?? ids[(ids.indexOf(this.map.id) + 1) % ids.length]);
        this.balance();
      } else if (this.chosen()) this.setMap(this.chosen());
      this.votes.clear();
      this.cells.forEach((c) => Object.assign(c, { backAt: 0, fuseAt: 0 }));
      this.pickups.forEach((q) => { q.backAt = 0; });
      this.powers.start(this.powers.on);
      this.tell({ t: 'map', map: this.map.id });
      this.tell({ t: 'pickups', off: [], cells: [] });
      this.tell({ t: 'spot', on: this.powers.on, all: this.powers.spotsNow() });
      this.members.forEach((m) => this.spawn(m));
      this.tell({ t: 'again' });
      this.roster();
    }, this.room && !this.online ? Math.max(this.restMs, this.restMs * 5) : this.restMs);
  }

  think(bot, dt, now) {
    const { map, skill } = this;
    const eye = [bot.x, bot.y + EYE, bot.z];
    const sees = (m) => m !== bot && !m.deadUntil && now >= m.safeUntil && Math.hypot(m.x - bot.x, m.z - bot.z) < (this.powers.hidden(m, now) ? POWERS.ghost.botSight : 22) && canSee(map, eye, [m.x, m.y + 1.2, m.z]);
    if (now > (bot.lookAt ?? 0)) {
      bot.lookAt = now + 350 + Math.random() * 300;
      const seen = this.members.filter(sees).sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z));
      const next = seen.find((m) => m.id === bot.target) ?? seen[0] ?? null;
      if (next?.id !== bot.target) bot.shootAt = now + (500 + Math.random() * 500) * skill.react;
      bot.target = next?.id ?? null;
    }
    const reached = bot.goalNode && Math.hypot(bot.goalNode[0] - bot.x, bot.goalNode[1] - bot.z) < (map.land ? 0.5 : 0.7);
    if (!bot.goalNode || reached || now > bot.giveUp) {
      const from = reached ? map.nodes.indexOf(bot.goalNode) : -1;
      const open = from >= 0 ? map.links[from] : map.nodes.map((_, i) => i).filter((i) => Math.hypot(map.nodes[i][0] - bot.x, map.nodes[i][1] - bot.z) < (map.land ? 7 : 13) && Math.abs((map.nodes[i][2] ?? bot.y) - bot.y) < 1.2 && openPath(map, [bot.x, bot.z, bot.y], map.nodes[i]));
      const fresh = open.filter((i) => !bot.trail?.includes(i));
      const next = pick(fresh.length ? fresh : open.length ? open : map.nodes.map((_, i) => i));
      bot.goalNode = map.nodes[next];
      bot.trail = [...(bot.trail ?? []), next].slice(-6);
      bot.giveUp = now + 5000;
    }
    const foe = this.members.find((m) => m.id === bot.target && sees(m));
    const [gx, gz] = [bot.goalNode[0] - bot.x, bot.goalNode[1] - bot.z];
    const far = Math.hypot(gx, gz) || 1;
    const pace = (foe ? 1.7 : 2.9) * skill.pace * dt * (now < bot.slowUntil ? POWERS.frost.slow : 1) * (this.powers.has(bot, 'drive') ? POWERS.drive.speed : 1);
    ride(map, bot, dt);
    glide(map, bot, (gx / far) * pace + bot.px * dt, (gz / far) * pace + bot.pz * dt, dt);
    const fade = Math.exp(-dt * (bot.grounded ? 9 : 1.4));
    bot.px *= fade;
    bot.pz *= fade;
    if (bot.grounded && Math.random() < (foe ? 0.03 : 0.004)) bot.vy = JUMP * (this.powers.has(bot, 'leap') ? 1.2 : 1);
    const wanted = foe ? Math.atan2(-(foe.x - bot.x), -(foe.z - bot.z)) : Math.atan2(-gx, -gz);
    const off = turn(bot.yaw, wanted);
    bot.yaw = turn(0, bot.yaw + Math.sign(off) * Math.min(Math.abs(off), dt * 4.5));
    bot.pitch = 0;
    if (!foe || now < (bot.shootAt ?? 0) || Math.abs(off) > 0.25) return;
    const reach = Math.hypot(foe.x - bot.x, foe.z - bot.z);
    if (bot.bombs && !(this.room && !this.room.bombs) && reach > 6 && reach < 15 && Math.random() < 0.05) {
      this.toss(bot, { y: wanted + (Math.random() - 0.5) * 0.16, p: reach * 0.022 - 0.08 + Math.atan2(foe.y - bot.y, reach) });
      bot.shootAt = now + 700;
      return;
    }
    const gun = bot.loadout[0];
    const weapon = WEAPONS[gun];
    if (bot.ammo[gun] <= 0) {
      bot.ammo[gun] = weapon.mag;
      bot.readyAt[gun] = now + this.powers.reloadTime(bot, gun);
      this.tell({ t: 'reload', by: bot.id, w: gun });
    }
    bot.shootAt = now + (weapon.interval * (weapon.burst ?? 1.6) + 120 + Math.random() * 480) * skill.slow;
    const distance = Math.hypot(foe.x - bot.x, foe.z - bot.z);
    const wobble = () => (Math.random() + Math.random() - 1) * 0.11 * skill.wobble;
    this.fire(bot, { w: gun, y: wanted + wobble(), p: Math.atan2(foe.y + 1.05 - bot.y - EYE, distance) + wobble() * 0.7 });
  }

  tick() {
    const now = Date.now();
    if (this.phase === 'lobby') {
      this.last = now;
      return;
    }
    if (this.phase === 'intro' && now >= this.liveAt) {
      this.phase = 'live';
      this.members.forEach((m) => { m.safeUntil = now + 2000; m.movedAt = now; });
      this.tell({ t: 'go', endsIn: this.endAt ? this.endAt - now : null });
    }
    if (this.phase === 'live' && this.endAt && now >= this.endAt) {
      const [first, second] = [...this.members].sort((a, b) => b.tags - a.tags);
      this.finish(first && first.tags > (second?.tags ?? 0) ? first : null);
    }
    const dt = Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    runGear(this.map, now);
    for (const m of [...this.members]) {
      if (m.deadUntil && now >= m.deadUntil && this.phase === 'live') this.spawn(m);
      if (m.bot && !m.deadUntil && this.phase === 'live') this.think(m, dt, now);
      if (!m.deadUntil && this.phase === 'live') this.warp(m, now);
      if (this.phase === 'live' && !m.bot && m.ws && now - m.activeAt < AWAY_MS) m.playedMs += dt * 1000;
      m.past.push({ t: now, x: m.x, z: m.z, y: m.y });
      if (m.past.length > 12) m.past.shift();
    }
    if (this.phase === 'live') this.runBombs(now, dt);
    if (this.phase === 'live') this.powers.tick(now, dt);
    if (this.map.ice) this.regrow(now);
    if (this.map.doors) this.runDoors(now);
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
      const taker = this.members.find((m) => !m.deadUntil && Math.hypot(m.x - p.x, m.z - p.z) < 0.95 && Math.abs(m.y - p.y) < 1.2 && (p.kind === 'mega' || (p.kind === 'heal' ? m.hp < MAX_HP : p.kind === 'shield' ? m.shield < SHIELD_HP : m.charge < 100)));
      if (!taker) continue;
      if (p.kind === 'heal') taker.hp = Math.min(MAX_HP, taker.hp + 40);
      else if (p.kind === 'shield') taker.shield = SHIELD_HP;
      else if (p.kind === 'charge') taker.charge = Math.min(100, taker.charge + 50);
      else Object.assign(taker, { hp: MAX_HP, shield: SHIELD_HP, charge: 100, bombs: BOMB.max });
      taker.pickups += 1;
      p.backAt = now + (p.kind === 'mega' ? 40000 : 15000);
      this.tell({ t: 'pickup', id: p.id, on: false, by: taker.id });
    }
    const list = this.members.map((m) => [
      m.id, round(m.x), round(m.z), round(m.yaw), round(m.pitch), Math.ceil(m.hp),
      (m.shield > 0 ? 1 : 0) | (now < m.overUntil ? 2 : 0) | (m.deadUntil ? 4 : 0) | (now < m.safeUntil ? 8 : 0), m.gun, round(m.y), this.powers.code(m, now),
    ]);
    const text = JSON.stringify(list);
    for (const m of this.members) {
      if (m.ws?.readyState === 1 && m.ws.bufferedAmount < 60000) m.ws.send(`{"t":"snap","now":${now},"me":[${m.shield},${Math.round(m.charge)},${m.shieldUsed ? 1 : 0},${m.bombs}],"pw":${JSON.stringify(this.powers.state(m, now))},"p":${text}}`);
    }
  }
}
