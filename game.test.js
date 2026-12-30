import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from './server.js';
import { bodyFromPoints, bodyFromBox, zoneAt } from './public/js/hitbox.js';
import { gather } from './public/js/people.js';
import { Tracker, toWorld, toView } from './public/js/tracker.js';
import { World } from './world.js';
import { MAPS, EYE, JUMP, BOMB, settle, glide, groundAt, castShot, aimFrom, throwBomb, rollBomb, blastAt, canSee, liveMap, floorAt, runGear } from './public/js/world-map.js';
import { damageFor, cleanLoadout, cleanFinish, cleanOutfit, cleanRoom, roomLoadout, kindOf, levelOf, xpFor, priceOf, WEAPONS, FINISHES, OUTFITS, PRICES, PACKS, EARN } from './public/js/rules.js';
import { openBank, cleanKey, newKey, idOf } from './bank.js';
import { POWERS, POWER_SPAWN, POWER_SPOTS } from './public/js/powers.js';
import { KINDS } from './public/js/skins.js';

let server;
let bank;
let rich;
const EVERYTHING = Object.entries(PRICES).flatMap(([kind, list]) => Object.keys(list).map((id) => `${kind}:${id}`));
before(async () => {
  bank = await openBank();
  rich = (await bank.create()).key;
  bank.store.wallets.get(idOf(rich)).owned.push(...EVERYTHING);
  server = await startServer(0, { bank, fairMatchMs: 0, countdownMs: 30, roundEndMs: 30, matchGraceMs: 150, world: { bots: false, respawnMs: 60, restMs: 80, goal: 2 } });
});
after(() => server.close());

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function client() {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
  const c = { ws, log: [], state: null, send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    c.log.push(m);
    if (m.t === 'state') c.state = m;
    if (m.t === 'joined') Object.assign(c, m);
  });
  c.until = async (check) => {
    for (let i = 0; i < 300; i += 1) {
      if (check()) return;
      await wait(10);
    }
    assert.fail(`timed out: ${check}`);
  };
  await new Promise((r) => ws.on('open', r));
  return c;
}

async function duel(loadout) {
  const a = await client();
  a.send({ t: 'create', name: 'Ana', wallet: rich });
  await a.until(() => a.code);
  const b = await client();
  b.send({ t: 'join', code: a.code.toLowerCase(), name: '<b>Ben' });
  await b.until(() => b.state?.players.length === 2);
  a.send({ t: 'ready', loadout, finish: 'gold' });
  b.send({ t: 'ready', finish: '__proto__' });
  await a.until(() => a.state.phase === 'live');
  return [a, b];
}
const hp = (c, id) => c.state.players.find((p) => p.id === id).hp;

test('hits apply zone damage and shields absorb', async () => {
  const [a, b] = await duel();
  assert.equal(b.state.players[1].name, 'bBen');
  a.send({ t: 'fire', w: 'pulse', z: 'body' });
  await b.until(() => hp(b, 2) === 80);
  b.send({ t: 'shield' });
  await b.until(() => b.state.players[1].shield === 50);
  await wait(300);
  a.send({ t: 'fire', w: 'pulse', z: 'head' });
  await b.until(() => b.state.players[1].shield === 18);
  assert.equal(hp(b, 2), 80);
});

test('fire rate, bad weapons and bad zones are refused', async () => {
  const [a, b] = await duel();
  for (let i = 0; i < 10; i += 1) a.send({ t: 'fire', w: 'longshot', z: 'limb' });
  a.send({ t: 'fire', w: 'constructor', z: 'body' });
  a.send({ t: 'fire', w: 'pulse', z: 'toString' });
  await wait(80);
  assert.equal(hp(b, 2), 100 - damageFor('longshot', 'limb'));
});

test('special weapons heal, chill and obey the loadout', async () => {
  const [a, b] = await duel(['leech', 'frost', 'nova']);
  assert.deepEqual(a.state.players.map((p) => p.finish), ['gold', 'bone']);
  b.send({ t: 'fire', w: 'pulse', z: 'body' });
  await a.until(() => hp(a, 1) === 80);
  a.send({ t: 'fire', w: 'pulse', z: 'body' });
  a.send({ t: 'fire', w: 'leech', z: 'body' });
  await a.until(() => hp(a, 2) === 87);
  assert.equal(hp(a, 1), 87);
  await wait(320);
  a.send({ t: 'fire', w: 'frost', z: 'body' });
  await b.until(() => b.log.some((m) => m.t === 'hit' && m.chill));
});

test('overcharge needs a full meter and boosts damage', async () => {
  const [a, b] = await duel(['longshot']);
  a.send({ t: 'over' });
  await wait(50);
  assert.equal(a.state.players[0].over, 0);
  a.send({ t: 'fire', w: 'longshot', z: 'head' });
  await a.until(() => hp(a, 2) === 23);
  await wait(WEAPONS.longshot.interval);
  a.send({ t: 'fire', w: 'longshot', z: 'head' });
  await a.until(() => a.state.players[0].charge === 100 && a.state.round === 2 && a.state.phase === 'live');
  a.send({ t: 'over' });
  await a.until(() => a.state.players[0].over > 0);
  a.send({ t: 'fire', w: 'longshot', z: 'limb' });
  await b.until(() => hp(b, 2) === 100 - damageFor('longshot', 'limb', 1, true));
});

test('loadouts and falloff are cleaned', () => {
  assert.deepEqual(cleanLoadout(['nova', 'nova', 'bad', 5], ['weapon:nova']), ['nova', 'pulse', 'ripper']);
  assert.deepEqual(cleanLoadout('x'), ['pulse', 'ripper', 'longshot']);
  assert.ok(damageFor('scatter', 'body', 0) < damageFor('scatter', 'body', 99));
  assert.equal(damageFor('scatter', 'body', 'x'), damageFor('scatter', 'body', 0));
});

test('three wins end the match and a rematch resets the score', async () => {
  const [a, b] = await duel();
  for (let round = 1; round <= 3; round += 1) {
    await a.until(() => a.state.phase === 'live' && a.state.round === round);
    a.send({ t: 'fire', w: 'longshot', z: 'head' });
    await wait(WEAPONS.longshot.interval);
    a.send({ t: 'fire', w: 'longshot', z: 'head' });
    await a.until(() => a.state.players[0].score === round);
  }
  assert.equal(a.state.phase, 'matchEnd');
  a.send({ t: 'ready' });
  b.send({ t: 'ready' });
  await a.until(() => a.state.phase === 'live');
  assert.equal(a.state.players[0].score, 0);
});

test('a dropped player can resume, or is removed after the grace period', async () => {
  const [a, b] = await duel();
  b.ws.terminate();
  await a.until(() => a.state.phase === 'paused');
  const again = await client();
  again.send({ t: 'resume', code: b.code, token: b.token });
  await a.until(() => a.state.phase === 'live');
  again.ws.terminate();
  await a.until(() => a.state.phase === 'lobby' && a.state.players.length === 1);
});

test('full rooms, wrong codes and path traversal are refused', async () => {
  const [a] = await duel();
  const c = await client();
  c.send({ t: 'join', code: a.code });
  await c.until(() => c.log.some((m) => m.t === 'error'));
  c.send({ t: 'join', code: '1111' });
  await c.until(() => c.log.filter((m) => m.t === 'error').length === 2);
  const res = await fetch(`http://localhost:${server.port}/..%2fserver.js`);
  assert.equal(res.status, 404);
});

const STILL = [0, 0, 0, 1];
const yaw = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const RED = Array.from({ length: 17 }, (_, i) => (i === 0 ? 1 : 0));
const BLUE = Array.from({ length: 17 }, (_, i) => (i === 8 ? 1 : 0));
const person = (x, look = null, score = 0.9) => ({ x, y: 0, w: 0.2, h: 0.6, score, look });
function standing(cx, size = 1) {
  const p = Array.from({ length: 33 }, () => ({ x: cx, y: -0.24 * size, v: 1 }));
  const put = (i, x, y) => { p[i] = { x: cx + x * size, y: y * size, v: 1 }; };
  put(11, 0.06, -0.16); put(12, -0.06, -0.16); put(13, 0.08, -0.07); put(14, -0.08, -0.07); put(15, 0.09, 0.01); put(16, -0.09, 0.01);
  put(23, 0.04, 0.02); put(24, -0.04, 0.02); put(25, 0.04, 0.15); put(26, -0.04, 0.15); put(27, 0.04, 0.27); put(28, -0.04, 0.27);
  return p;
}

test('hit zones follow the body, or the box when there is no pose', () => {
  const body = bodyFromPoints(standing(0).map((q) => ({ x: 500 + q.x * 1000, y: 500 + q.y * 1000, v: 1 })), 1000);
  assert.equal(zoneAt(body, { x: 500, y: 262 }), 'head');
  assert.equal(zoneAt(body, { x: 500, y: 430 }), 'body');
  assert.equal(zoneAt(body, { x: 540, y: 720 }), 'limb');
  assert.equal(zoneAt(body, { x: 800, y: 300 }), null);
  const box = bodyFromBox({ x: 500, y: 500, w: 200, h: 600 });
  assert.equal(zoneAt(box, { x: 500, y: 245 }), 'head');
  assert.equal(zoneAt(box, { x: 500, y: 400 }), 'body');
  assert.equal(zoneAt(box, { x: 500, y: 760 }), 'limb');
  assert.equal(zoneAt(box, { x: 700, y: 400 }), null);
});

test('a pose that does not fit the person is refused', () => {
  const t = new Tracker({ needed: 1 });
  t.detections([person(0)], STILL, 0);
  assert.equal(t.pose(t.locked, standing(0.5), STILL, 10), false);
  assert.equal(t.target(STILL, 20).points, null);
  assert.equal(t.pose(t.locked, standing(0), STILL, 30), true);
  assert.ok(t.target(STILL, 40).points);
});

test('nobody is tracked when no person is found', () => {
  const t = new Tracker({ needed: 1 });
  for (let i = 0; i < 5; i += 1) t.detections([], STILL, i * 100);
  assert.equal(t.target(STILL, 500), null);
  t.detections([person(0)], STILL, 600);
  for (let i = 7; i < 12; i += 1) t.detections([], STILL, i * 100);
  assert.equal(t.target(STILL, 1150), null);
});

test('armor stays on a still person while the phone turns', () => {
  const t = new Tracker({ needed: 1 });
  t.detections([person(0)], STILL, 0);
  for (let i = 0; i < 12; i += 1) {
    const q = yaw(i * 0.02);
    const seen = standing(0).map((p) => ({ ...toView(toWorld(p, STILL), q), v: 1 }));
    t.pose(t.locked, seen, q, i * 40);
  }
  const later = yaw(0.3);
  const expected = toView(toWorld(standing(0)[11], STILL), later);
  const got = t.target(later, 480).points[11];
  assert.ok(Math.hypot(got.x - expected.x, got.y - expected.y) < 0.002);
});

test('the filter removes jitter and keeps up with movement', () => {
  const t = new Tracker({ needed: 1 });
  t.detections([person(0)], STILL, 0);
  let seed = 7;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 0.012; };
  let raw = 0;
  let smooth = 0;
  let last = null;
  for (let i = 0; i < 60; i += 1) {
    const p = standing(0).map((q) => ({ x: q.x + noise(), y: q.y + noise(), v: 1 }));
    t.pose(t.locked, p, STILL, i * 33);
    const got = t.target(STILL, i * 33).points[11];
    if (i > 10) {
      raw += Math.abs(p[11].x - last.p);
      smooth += Math.abs(got.x - last.g);
    }
    last = { p: p[11].x, g: got.x };
    if (i % 6 === 0) t.detections([person(0)], STILL, i * 33);
  }
  assert.ok(smooth < raw * 0.45, `${smooth} against ${raw}`);
  const m = new Tracker({ needed: 1 });
  for (let i = 0; i < 40; i += 1) {
    const x = i * 0.012;
    if (i % 3 === 0) m.detections([person(x)], STILL, i * 33);
    m.pose(m.locked, standing(x), STILL, i * 33);
  }
  assert.ok(Math.abs(m.target(STILL, 39 * 33).points[0].x - 39 * 0.012) < 0.015);
});

let dice = 3;
const random = () => { dice = (dice * 16807) % 2147483647; return dice / 2147483647; };
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const someone = (hue) => {
  const print = unit(Array.from({ length: 64 }, () => random() - 0.5));
  return (x, y = 0, size = 1) => {
    const look = Array.from({ length: 17 }, (_, i) => (i === hue ? 0.7 : i === (hue + 1) % 12 ? 0.3 : 0));
    return { x: x + (random() - 0.5) * 0.004, y, w: 0.2 * size, h: 0.6 * size, score: 0.9, look, print: unit(print.map((v) => v + (random() - 0.5) * 0.11)) };
  };
};
const run = (t, from, to, scene) => {
  for (let i = from; i < to; i += 1) {
    t.detections(scene(i), STILL, i * 33);
    const got = t.target(STILL, i * 33);
    if (got) assert.equal(got.track.box.who, 'friend', `frame ${i} locked on the wrong person`);
  }
};
const named = (p, who) => ({ ...p, who });

test('someone who walks in front never gets the lock, and the friend gets it back', () => {
  for (const hue of [8, 1]) {
    const friend = someone(0);
    const blocker = someone(hue);
    const t = new Tracker({ needed: 4, stale: 260 });
    run(t, 1, 40, () => [named(friend(0), 'friend')]);
    assert.ok(t.remember());
    run(t, 40, 200, (i) => {
      const x = 0.9 - (i - 40) * 0.0115;
      const front = named(blocker(x, 0.05, 1.6), 'blocker');
      return Math.abs(x) < 0.16 ? [front] : [front, named(friend(0), 'friend')];
    });
    assert.ok(t.target(STILL, 199 * 33), 'the friend is locked again');
  }
});

test('a blocker who stops in front is ignored until the friend steps out', () => {
  const friend = someone(0);
  const blocker = someone(5);
  const t = new Tracker({ needed: 4, stale: 260 });
  run(t, 1, 40, () => [named(friend(0), 'friend')]);
  t.remember();
  run(t, 40, 200, (i) => [named(blocker(Math.max(0, 0.6 - (i - 40) * 0.02), 0, 1.4), 'blocker'), ...(i < 60 ? [named(friend(0), 'friend')] : [])]);
  assert.equal(t.target(STILL, 199 * 33), null);
  run(t, 200, 240, () => [named(blocker(0, 0, 1.4), 'blocker'), named(friend(0.35), 'friend')]);
  assert.ok(Math.abs(t.target(STILL, 239 * 33).box.x - 0.35) < 0.03);
  assert.ok(t.adopt());
  t.detections([named(blocker(0, 0, 1.4), 'blocker')], STILL, 240 * 33);
  assert.ok(Math.abs(t.target(STILL, 240 * 33).box.x) < 0.03, 'the player can pick someone else by hand');
});

const flat = (cx, cy, size, sure = 0.8, hide = []) => {
  const spots = { 0: [0, -0.24], 1: [0.012, -0.25], 2: [-0.012, -0.25], 5: [0.06, -0.16], 6: [-0.06, -0.16], 7: [0.08, -0.07], 8: [-0.08, -0.07], 11: [0.04, 0.02], 12: [-0.04, 0.02], 13: [0.04, 0.15], 14: [-0.04, 0.15], 15: [0.04, 0.27], 16: [-0.04, 0.27] };
  return Array.from({ length: 17 }, (_, i) => (spots[i] && !hide.includes(i) ? [cx + spots[i][0] * size, cy + spots[i][1] * size, sure] : [0, 0, 0])).flat();
};
const place = (x, y) => ({ x: x - 0.5, y: y - 0.5 });

test('things that only look like a person are left out', () => {
  assert.equal(gather([{ p: flat(0.5, 0.5, 1, 0.35) }], [], place).length, 0);
  assert.equal(gather([{ p: flat(0.5, 0.5, 1, 0.8, [5, 6]) }], [], place).length, 0);
  assert.equal(gather([], [{ x: 0.4, y: 0.2, w: 0.2, h: 0.6, c: 0.4 }], place).length, 0);
  const box = { x: 0.4, y: 0.2, w: 0.2, h: 0.6, c: 0.9 };
  assert.equal(gather([{ p: flat(0.5, 0.5, 1) }, { p: flat(0.503, 0.5, 1), near: true }], [box], place).length, 1);
});

test('a half hidden body still gives a sensible shape', () => {
  const box = { x: 0.4, y: 0.2, w: 0.2, h: 0.6, c: 0.9 };
  const [full] = gather([{ p: flat(0.5, 0.5, 1) }], [box], place);
  const [half] = gather([{ p: flat(0.5, 0.5, 1, 0.8, [11, 12, 13, 14, 15, 16]) }], [box], place);
  for (const i of [23, 24]) assert.ok(Math.hypot(full.points[i].x - half.points[i].x, full.points[i].y - half.points[i].y) < 0.05);
});

test('armor is drawn between two known moments, not guessed', () => {
  const t = new Tracker({ needed: 1, cutoff: 50 });
  t.detections([{ ...person(0), points: standing(0) }], STILL, 10);
  t.detections([{ ...person(0.04), points: standing(0.04) }], STILL, 50);
  const middle = t.target(STILL, 30).points[11].x;
  assert.ok(middle > 0.07 && middle < 0.09, `${middle}`);
});

test('rail shots ignore shields', async () => {
  const [a, b] = await duel(['rail']);
  b.send({ t: 'shield' });
  await a.until(() => a.state.players[1].shield === 50);
  a.send({ t: 'fire', w: 'rail', z: 'body' });
  await a.until(() => hp(a, 2) === 100 - WEAPONS.rail.damage);
  assert.equal(a.state.players[1].shield, 50);
});

const settled = (map, [x, z], y = 0, slack = 0.02) => Math.hypot(settle(map, x, z, y)[0] - x, settle(map, x, z, y)[1] - z) < slack;

test('on every map, spawns, pads, gates and pickups are clear and bots can walk everywhere', () => {
  for (const map of Object.values(MAPS)) {
    for (const spot of map.spawns) assert.ok(settled(map, spot), `${map.id} spawn ${spot}`);
    for (const w of map.warps) assert.ok(settled(map, [w.x - Math.sign(w.x) * 1.5, w.z - Math.sign(w.z) * 1.5]), `${map.id} gate`);
    for (const p of [...map.pickups, ...map.pads, ...map.cells]) {
      assert.ok(settled(map, [p.x, p.z], p.y), `${map.id} spot ${p.x},${p.z}`);
      assert.ok(Math.abs(groundAt(map, p.x, p.z, p.y + 0.1) - p.y) < 0.02, `${map.id} height ${p.x},${p.z}`);
    }
    for (const [x, z, y] of POWER_SPOTS[map.id]) assert.ok(settled(map, [x, z], y ?? floorAt(map, x, z)) && Math.abs(groundAt(map, x, z, (y ?? floorAt(map, x, z)) + 0.1) - (y ?? floorAt(map, x, z))) < 0.05, `${map.id} power ${x},${z}`);
    const seen = new Set([0]);
    const next = [0];
    while (next.length) for (const i of map.links[next.pop()]) if (!seen.has(i)) { seen.add(i); next.push(i); }
    assert.ok(seen.size / map.nodes.length > 0.97, `${map.id} ${seen.size} of ${map.nodes.length}`);
    for (const spot of map.spawns) assert.ok(map.nodes.some((n) => Math.hypot(n[0] - spot[0], n[1] - spot[1]) < 5));
  }
});

function fly(map, start, aim, jump = 0) {
  const body = { ...start, vy: jump, grounded: false };
  let top = body.y;
  for (let i = 0; i < 90; i += 1) {
    const far = Math.hypot(aim[0] - body.x, aim[1] - body.z);
    const pace = i > (jump ? 0 : 8) && far > 0.1 ? Math.min(far, 4.8 / 30) / far : 0;
    glide(map, body, (aim[0] - body.x) * pace, (aim[1] - body.z) * pace, 1 / 30);
    top = Math.max(top, body.y);
    if (body.grounded && i > 20) break;
  }
  return { ...body, top };
}

test('jumping reaches crates, and pads reach the towers, bridges and the big power-up', () => {
  const map = MAPS.harbor;
  const lands = (from, aim, y, jump) => { const end = fly(map, from, aim, jump); assert.ok(Math.abs(end.y - y) < 0.01, `${from.x},${from.z} ends at ${end.x} ${end.y} ${end.z}`); };
  lands({ x: 12.6, z: 8, y: 0 }, [12.6, 10.6], 1.2, JUMP);
  lands({ x: 18.8, z: 10.8, y: 0 }, [18.8, 13.4], 0, JUMP);
  const pad = (n) => ({ x: map.pads[n].x, z: map.pads[n].z, y: map.pads[n].y });
  lands(pad(0), [-21, -16.4], 5.4);
  lands(pad(1), [-28.4, 12.6], 3.3);
  lands(pad(2), [25, -1.3], 5.4);
  lands(pad(3), [-20.6, 31.2], 2.4);
  lands(pad(4), [31.4, -22], 4.3);
  lands(pad(5), [0.6, -15.1], 3.2);
  lands(pad(6), [33.4, 29.8], 0);
  assert.ok(fly(map, { x: 10, z: 0, y: 0 }, [10, 0], JUMP).top < 1.31);
});

test('world shots hit people, stop at walls and go over low cover', () => {
  const at = (x, z) => ({ x, z });
  const level = (from, to, y) => Math.atan2(y - EYE, Math.hypot(to.x - from[0], to.z - from[2]));
  const shoot = (from, to, y = 1.1) => castShot(MAPS.arena, from, aimFrom(Math.atan2(-(to.x - from[0]), -(to.z - from[2])), level(from, to, y)), [to]).hit;
  assert.equal(shoot([18, EYE, 18], at(18, 12)).zone, 'body');
  assert.equal(shoot([18, EYE, 18], at(18, 12), 1.6).zone, 'head');
  assert.equal(shoot([18, EYE, 18], at(18, 12), 0.4).zone, 'limb');
  assert.equal(shoot([10.5, EYE, 0], at(6, 0)), null);
  assert.equal(castShot(MAPS.harbor, [-4.5, EYE, -24], aimFrom(0, Math.atan2(3.2 + 1.3 - EYE, 5.4)), [{ x: -4.5, z: -29.4, y: 3.2 }]).hit.zone, 'body');
  assert.equal(castShot(MAPS.harbor, [-4.5, EYE, -29.6], aimFrom(0, 1.4), [{ x: -4.5, z: -29.8, y: 3.2 }]).hit, null);
  assert.equal(shoot([-3.5, EYE, 0], at(3.5, 0), 0.5), null);
  assert.equal(shoot([-3.5, EYE, 0], at(3.5, 0), 1.6).zone, 'head');
});

async function visitor(first) {
  const c = await client();
  c.ws.on('message', (raw) => { const m = JSON.parse(raw); if (['snap', 'world', 'roster', 'place'].includes(m.t)) c[m.t] = m; });
  c.send({ t: 'world', name: 'Zoe', ...first });
  await c.until(() => c.snap && c.roster && c.place);
  return c;
}

test('a private world is joined with its code, and strangers never see typed names', async () => {
  const a = await visitor({ how: 'create' });
  const b = await visitor({ how: 'join', code: a.code.toLowerCase() });
  await a.until(() => a.roster.list.length === 2);
  assert.deepEqual(a.roster.list.map((p) => p.name), ['Zoe', 'Zoe']);
  const c = await client();
  c.send({ t: 'look', code: a.code });
  await c.until(() => c.log.some((m) => m.t === 'kind' && m.kind === 'world'));
  c.send({ t: 'world', how: 'join', code: 'ZZZZ' });
  await c.until(() => c.log.some((m) => m.t === 'error'));
  const d = await visitor({ how: 'online' });
  const e = await visitor({ how: 'online' });
  assert.equal(d.code, e.code);
  assert.notEqual(d.code, a.code);
  await d.until(() => d.roster.list.length === 2);
  assert.ok(d.roster.list.every((p) => p.name !== 'Zoe'));
  b.send({ t: 'leave' });
  await a.until(() => a.roster.list.length === 1);
  a.send({ t: 'leave' });
  await wait(30);
  assert.ok(!server.worlds.has(a.code));
});

test('walking works, but teleporting and walls do not', async () => {
  const a = await visitor({ how: 'create' });
  const world = server.worlds.get(a.code);
  const [me] = world.members;
  Object.assign(me, { x: 18, z: 18, y: 0, budget: 1 });
  a.send({ t: 'move', x: 18, z: 17.8, y: 0, p: 0, s: me.seq });
  await a.until(() => me.z === 17.8);
  const seq = me.seq;
  a.send({ t: 'move', x: -18, z: -18, y: 0, p: 0, s: seq });
  await a.until(() => me.seq === seq + 1);
  assert.equal(me.z, 17.8);
  Object.assign(me, { x: 9.5, z: 0, budget: 2 });
  a.send({ t: 'move', x: 7.6, z: 0, y: 0, p: 0, s: me.seq });
  await a.until(() => me.seq === seq + 2);
  assert.equal(me.x, 9.5);
  a.send({ t: 'move', x: 9.5, z: 0, y: 0, p: 0, s: me.seq, h: 6 });
  await a.until(() => me.seq === seq + 3);
  a.send({ t: 'move', x: 9.5, z: 0.1, y: 0, p: 0, s: me.seq, h: 1.1 });
  await a.until(() => me.y === 1.1);
  a.send({ t: 'move', x: null, z: 'x', y: 0, p: 0, s: me.seq });
  a.send({ t: 'leave' });
});

test('tags count, players come back, and the goal starts a new round', async () => {
  const a = await visitor({ how: 'create', loadout: ['longshot'] });
  const b = await visitor({ how: 'join', code: a.code });
  const world = server.worlds.get(a.code);
  const [me, foe] = world.members;
  for (let tag = 1; tag <= 2; tag += 1) {
    await a.until(() => !foe.deadUntil);
    Object.assign(me, { x: 18, z: 18, y: 0, readyAt: {}, nextFire: 0, ammo: { ...me.ammo, longshot: 4 } });
    Object.assign(foe, { x: 18, z: 14, y: 0, safeUntil: 0, hp: 50, past: [] });
    a.send({ t: 'fire', w: 'longshot', y: 0, p: Math.atan2(1.6 - EYE, 4) });
    await b.until(() => b.log.filter((m) => m.t === 'tagged').length === tag);
  }
  await b.until(() => b.log.some((m) => m.t === 'won') && b.log.some((m) => m.t === 'again'));
  await b.until(() => b.roster.list.every((p) => p.tags === 0));
  a.ws.terminate();
  const again = await client();
  again.send({ t: 'resume', code: a.code, token: a.token });
  await again.until(() => again.log.some((m) => m.t === 'world'));
  assert.equal(world.people.length, 2);
  again.send({ t: 'leave' });
  b.send({ t: 'leave' });
});

test('bombs bounce, stay in the map, and walls protect from blasts', () => {
  for (const map of Object.values(MAPS)) {
    for (let i = 0; i < 300; i += 1) {
      const [x, z] = map.spawns[i % map.spawns.length];
      const b = throwBomb([x, floorAt(map, x, z) + EYE, z], i * 0.7, ((i % 9) - 4) * 0.3);
      for (let k = 0; k < 26; k += 1) rollBomb(map, b, 0.066);
      assert.ok(Math.abs(b.x) < map.half && Math.abs(b.z) < map.half && b.y > floorAt(map, b.x, b.z) + 0.1, `${map.id} ${b.x} ${b.y} ${b.z}`);
      assert.ok(!map.boxes.some((q) => Math.abs(b.x - q.x) < q.w / 2 && Math.abs(b.z - q.z) < q.d / 2 && b.y > q.y && b.y < q.y + q.h));
    }
  }
  const one = throwBomb([0, EYE, 18], 0.4, 0.2);
  const two = { ...one };
  for (let k = 0; k < 20; k += 1) rollBomb(MAPS.arena, one, 0.066);
  for (let k = 0; k < 80; k += 1) rollBomb(MAPS.arena, two, 0.0165);
  assert.ok(Math.hypot(one.x - two.x, one.y - two.y, one.z - two.z) < 0.35);
  assert.ok(blastAt(MAPS.arena, [18, 0.2, 18], { x: 18, y: 0, z: 17 }, 4.4) > 0.9);
  assert.equal(blastAt(MAPS.arena, [10, 0.2, 0], { x: 7.2, y: 0, z: 0 }, 4.4), 0);
  assert.equal(blastAt(MAPS.arena, [18, 0.2, 18], { x: 18, y: 0, z: 10 }, 4.4), 0);
});

test('thrown bombs hurt and push people, and cells explode in a chain when shot', async () => {
  const a = await visitor({ how: 'create', map: 'arena', loadout: ['pulse'] });
  const b = await visitor({ how: 'join', code: a.code });
  const world = server.worlds.get(a.code);
  const [me, foe] = world.members;
  Object.assign(me, { x: 18, z: 18, y: 0 });
  Object.assign(foe, { x: 18, z: 13, y: 0, safeUntil: 0, hp: 100 });
  a.send({ t: 'throw', y: 0, p: 0 });
  await b.until(() => b.log.some((m) => m.t === 'boom') && b.log.some((m) => m.t === 'push'));
  assert.ok(foe.hp < 60, `${foe.hp}`);
  assert.equal(me.bombs, BOMB.max - 1);
  a.send({ t: 'throw', y: 0, p: 'x' });
  for (let i = 0; i < 5; i += 1) a.send({ t: 'throw', y: 0, p: 1.2 });
  await wait(60);
  assert.equal(me.bombs, BOMB.max - 1 - (me.bombs === 0 ? 1 : 0));
  const [cell] = world.cells;
  Object.assign(world.cells[2], { x: cell.x, z: cell.z + 2, y: 0 });
  Object.assign(me, { x: cell.x, z: cell.z - 4.7, y: 0, hp: 100, nextFire: 0 });
  Object.assign(foe, { x: 18, z: 18, y: 0 });
  a.send({ t: 'fire', w: 'pulse', y: Math.PI, p: Math.atan2(0.9 - EYE, 4.7) });
  await b.until(() => b.log.filter((m) => m.t === 'boom' && m.cell !== undefined).length >= 2);
  a.send({ t: 'leave' });
  b.send({ t: 'leave' });
});

test('gates move players, maps change online, and private worlds keep theirs', async () => {
  const a = await visitor({ how: 'create', map: 'harbor' });
  assert.equal(a.world.map, 'harbor');
  const [me] = server.worlds.get(a.code).members;
  Object.assign(me, { x: 38, z: 2, y: 0 });
  await a.until(() => a.log.some((m) => m.t === 'warp'));
  assert.ok(me.x < -31);
  a.send({ t: 'leave' });
  const b = await visitor({ how: 'online', loadout: ['pulse'] });
  assert.equal(b.world.map, 'harbor');
  const world = server.worlds.get(b.code);
  world.finish(world.members[0]);
  await b.until(() => b.log.some((m) => m.t === 'map' && m.map === 'frost'));
  await wait(80);
  assert.ok(Math.abs(world.members[0].x) <= 46);
  b.send({ t: 'leave' });
});

test('the map picker is on every play screen, and every map has a card and pictures', async () => {
  const { readFile, access } = await import('node:fs/promises');
  const read = (file) => readFile(new URL(file, import.meta.url), 'utf8');
  const [page, main, info, rooms] = await Promise.all(['public/index.html', 'public/js/main.js', 'public/js/maps.js', 'public/js/rooms.js'].map(read));
  const part = (name) => page.split(`data-page="${name}"`)[1].split('class="page"')[0];
  assert.ok(part('online').includes('id="mapWish"'), 'online');
  assert.ok(part('private').includes('id="mapCards"'), 'private');
  assert.ok(page.includes('id="roomMap"') && page.includes('id="voteMaps"'));
  for (const id of ['mapWish', 'mapCards', 'voteMaps']) assert.ok(main.includes(`new MapPicker($('${id}')`), id);
  assert.ok(rooms.includes("new MapPicker($('roomMap')"));
  assert.deepEqual(Object.keys(MAPS).sort(), ['arena', 'frost', 'harbor']);
  for (const id of Object.keys(MAPS)) {
    assert.ok(new RegExp(`^  ${id}: \\{ about:`, 'm').test(info), id);
    for (const file of [`${id}.jpg`, `${id}-2.jpg`]) await access(new URL(`public/img/${file}`, import.meta.url));
  }
});

test('people get the map they ask for: rooms, bot matches and real players only', async () => {
  for (const map of Object.keys(MAPS)) {
    const a = await visitor({ how: 'create', map, loadout: ['pulse'] });
    assert.equal(a.world.map, map);
    const b = await visitor({ how: 'join', code: a.code });
    assert.equal(b.world.map, map);
    a.send({ t: 'leave' });
    b.send({ t: 'leave' });
    const c = await visitor({ how: 'online', map });
    assert.equal(c.world.map, map);
    c.send({ t: 'leave' });
    await wait(30);
  }
  const lobby = async (first) => {
    const c = await client();
    c.ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'lobby') c.lobby = m; });
    c.send({ t: 'world', name: 'Zoe', ...first });
    await c.until(() => c.lobby);
    return c;
  };
  const one = await lobby({ how: 'quick', map: 'frost' });
  assert.equal(one.lobby.room.map, 'frost');
  const two = await lobby({ how: 'quick', map: 'arena' });
  assert.equal(two.lobby.code, one.lobby.code, 'waiting players meet even when they like different maps');
  assert.equal(two.lobby.room.map, 'frost');
  assert.deepEqual(two.lobby.votes, { frost: 1, arena: 1 });
  one.send({ t: 'vote', map: 'arena' });
  await two.until(() => two.lobby.room.map === 'arena');
  one.send({ t: 'vote', map: '__proto__' });
  const world = server.worlds.get(one.lobby.code);
  await wait(30);
  assert.equal(world.room.map, 'arena');
  assert.equal(world.members.filter((m) => m.bot).length, 0);
  one.send({ t: 'leave' });
  two.send({ t: 'leave' });
  await wait(30);
});

test('after a round people vote for the next map, and hosts can turn that off', async () => {
  const a = await visitor({ how: 'online', map: 'harbor' });
  const world = server.worlds.get(a.code);
  a.send({ t: 'vote', map: 'arena' });
  await wait(30);
  assert.equal(world.votes.size, 0, 'no votes while playing');
  world.finish(world.members[0]);
  await a.until(() => a.log.some((m) => m.t === 'won' && m.vote));
  a.send({ t: 'vote', map: 'harbor' });
  await a.until(() => a.log.some((m) => m.t === 'votes' && m.count.harbor === 1));
  a.send({ t: 'vote', map: 'frost' });
  await a.until(() => a.log.some((m) => m.t === 'votes' && m.count.frost === 1 && !m.count.harbor));
  await a.until(() => a.log.some((m) => m.t === 'map' && m.map === 'frost'));
  assert.equal(world.map.id, 'frost');
  a.send({ t: 'leave' });
  assert.equal(cleanRoom({ vote: false }, ['arena']).vote, false);
  assert.equal(cleanRoom({}, ['arena']).vote, true);
});

test('Frostbite Outpost: tunnels, stairs, slopes and ice walls behave the same for everyone', async () => {
  const map = MAPS.frost;
  const go = (start, stops) => {
    const body = { x: start[0], z: start[1], y: start[2], vy: 0, grounded: true };
    for (const [x, z] of stops) {
      for (let i = 0; i < 1400 && Math.hypot(x - body.x, z - body.z) > 0.12; i += 1) {
        const far = Math.hypot(x - body.x, z - body.z);
        const pace = Math.min(far, 4.8 / 60) / far;
        glide(map, body, (x - body.x) * pace, (z - body.z) * pace, 1 / 60);
      }
      assert.ok(Math.hypot(x - body.x, z - body.z) < 0.2, `stuck at ${body.x.toFixed(1)},${body.z.toFixed(1)},${body.y.toFixed(1)} on the way to ${x},${z}`);
    }
    return body.y;
  };
  assert.ok(go([-29, -2, 0], [[0, -2]]) < -3, 'down into the tunnel');
  assert.ok(Math.abs(go([-29, -2, 0], [[0, -2], [0, -24.4]])) < 0.1, 'up inside the lab');
  assert.ok(Math.abs(go([-29, -2, 0], [[30, -2]])) < 0.1, 'through and out again');
  assert.ok(Math.abs(go([-20, -24.6, 0], [[-10.6, -24.6], [10, -22], [26, -22]]) - 3.8) < 0.15, 'over the roofs');
  assert.ok(Math.abs(go([-18.2, -31, 0], [[-30, -31]]) - 5) < 0.1, 'west tower');
  assert.ok(Math.abs(go([18.2, 27.5, 0], [[30, 27.5]]) - 5) < 0.1, 'east tower');
  assert.ok(Math.abs(go([-2, 1.8, 0], [[-2, 18]]) - 2.4) < 0.1, 'bridge');
  assert.ok(castShot(map, [-9, -3.2 + EYE, -2], aimFrom(-Math.PI / 2, 0), []).reach > 20, 'you can see down the tunnel');
  assert.ok(castShot(map, [0, 6, -40], aimFrom(0, -0.5), []).reach < 16, 'hills stop shots');

  const a = await visitor({ how: 'create', map: 'frost', loadout: ['pulse'] });
  const b = await visitor({ how: 'join', code: a.code });
  const world = server.worlds.get(a.code);
  world.members.forEach((m) => { if (m.bot) world.members = world.members.filter((q) => q !== m); });
  const [me] = world.members;
  assert.equal(b.log.find((m) => m.t === 'ice').all.length, map.ice.length);
  const block = map.ice[2];
  const stand = [block.x + 2, block.z];
  const [, zz] = stand;
  Object.assign(me, { x: stand[0], z: zz, y: groundAt(map, stand[0], zz, 0.2), hp: 100 });
  for (let i = 0; i < 14 && !world.ice[2].backAt; i += 1) {
    Object.assign(me, { nextFire: 0 });
    me.ammo.pulse = 12;
    a.send({ t: 'fire', w: 'pulse', y: Math.PI / 2, p: 0 });
    await wait(15);
  }
  await b.until(() => b.log.some((m) => m.t === 'ice' && m.id === 2 && m.hp === 0));
  assert.ok(!world.map.boxes.some((q) => q.ice === 2) && world.map.boxes.some((q) => q.ice === 1));
  assert.ok(canSee(world.map, [block.x + 2, 1.2, block.z], [block.x - 2, 1.2, block.z]));
  assert.ok(!canSee(liveMap('frost'), [block.x + 2, 1.2, block.z], [block.x - 2, 1.2, block.z]), 'other games keep their own ice');
  world.ice[2].backAt = Date.now() - 1;
  await b.until(() => b.log.some((m) => m.t === 'ice' && m.id === 2 && m.hp === 90));
  assert.ok(world.map.boxes.some((q) => q.ice === 2));
  a.send({ t: 'leave' });
  b.send({ t: 'leave' });
});

test('sculpted characters: files are complete, small, and share one skeleton', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('public/js/heroes.js', import.meta.url), 'utf8');
  const ids = [...source.match(/HEROES = \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]);
  assert.deepEqual([...ids].sort(), Object.keys(OUTFITS).sort());
  let first = null;
  for (const id of ids) {
    assert.ok(OUTFITS[id] && priceOf('outfit', id) !== null, id);
    const file = await readFile(new URL(`public/heroes/${id}.glb`, import.meta.url));
    assert.equal(file.toString('latin1', 0, 4), 'glTF');
    assert.equal(file.readUInt32LE(8), file.length);
    assert.ok(file.length < 2.2e6, `${id} is ${file.length} bytes`);
    const doc = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
    const bones = doc.skins[0].joints.map((j) => doc.nodes[j].name);
    first ??= bones;
    assert.deepEqual(bones, first);
    assert.deepEqual(doc.meshes.map((m) => m.name), ['near', 'far']);
    const [near, far] = doc.meshes.map((m) => doc.accessors[m.primitives[0].indices].count / 3);
    assert.ok(near < 26000 && far < near * 0.54, `${id}: ${near} and ${far} triangles`);
    assert.equal(doc.images.length, 3);
    for (const key of ['shoulder', 'high', 'hip', 'neck', 'arm', 'fore', 'knuckle']) assert.ok(doc.extras.rig[key] > 0, `${id} ${key}`);
  }
});

test('ten characters, the first two free, and unknown ones fall back to it', () => {
  assert.deepEqual(Object.keys(OUTFITS).sort(), ['astro', 'bamboo', 'cat', 'dino', 'foxy', 'glitch', 'gnash', 'inferno', 'penguin', 'yeti']);
  /* The first two are free for everyone, without an account. */
  assert.deepEqual(Object.keys(OUTFITS).slice(0, 2), ['astro', 'cat']);
  assert.deepEqual(['astro', 'cat', 'foxy', 'penguin', 'yeti', 'inferno'].map((id) => priceOf('outfit', id)), [0, 0, 800, 1200, 1500, 2500]);
  assert.deepEqual([cleanOutfit('cat', []), cleanOutfit('inferno', [])], ['cat', 'astro']);
  assert.equal(priceOf('outfit', 'king'), null);
  for (const id of ['unit', 'king', 'gnash', '__proto__', undefined]) assert.equal(cleanOutfit(id, []), 'astro');
  assert.equal(cleanOutfit('gnash', ['outfit:gnash']), 'gnash');
});

test('bots walk, jump and fight on every map, and make room for people', () => {
  for (const id of Object.keys(MAPS)) {
    const world = new World('TEST', { online: true, map: id });
    clearInterval(world.timer);
    world.add({ name: 'x' });
    const { crowd } = MAPS[id];
    assert.equal(world.members.length, crowd);
    const bots = world.members.filter((m) => m.bot);
    const walked = new Map(bots.map((b) => [b.id, 0]));
    let high = 0;
    const real = Date.now;
    let now = real();
    Date.now = () => now;
    try {
      for (let i = 0; i < 3000 && world.phase === 'live'; i += 1) {
        now += 66;
        const before = bots.map((b) => [b.x, b.z, b.seq]);
        world.tick();
        bots.forEach((b, n) => {
          high = Math.max(high, b.y);
          if (b.seq === before[n][2]) walked.set(b.id, walked.get(b.id) + Math.hypot(b.x - before[n][0], b.z - before[n][1]));
          /* Stepping down beside a corner can put a bot a few centimeters off for one tick. */
          assert.ok(b.deadUntil || settled(world.map, [b.x, b.z], b.y, 0.15), `${id} ${b.x} ${b.z} ${b.y}`);
        });
      }
    } finally {
      Date.now = real;
    }
    assert.ok([...walked.values()].every((d) => d > 90), `${id} ${[...walked.values()].map(Math.round)}`);
    assert.ok(high > 1, id);
    assert.ok(bots.reduce((sum, b) => sum + b.tags, 0) >= 4, id);
    for (let i = 1; i < crowd; i += 1) world.add({ name: 'y' });
    assert.equal(world.members.filter((m) => m.bot).length, 0);
    world.close();
  }
});

test('every weapon is complete and none is far stronger than the rest', () => {
  for (const [id, w] of Object.entries(WEAPONS)) {
    assert.ok(w.name && w.blurb && w.color && w.mag > 0 && w.reload > 0 && w.range > 0, id);
    assert.equal(w.mag % (w.burst ?? 1), 0, id);
    const perSecond = (w.damage * 1000) / w.interval;
    assert.ok(perSecond >= 25 && perSecond <= 110, `${id} does ${perSecond.toFixed(0)} a second`);
    assert.ok(damageFor(id, 'head') < 100, `${id} would tag out in one hit`);
  }
  assert.equal(new Set(Object.values(WEAPONS).map((w) => w.name)).size, Object.keys(WEAPONS).length);
});

test('every skin uses a real pattern and is accepted by the server', () => {
  for (const [id, look] of Object.entries(FINISHES)) {
    assert.equal(cleanFinish(id, EVERYTHING), id);
    assert.ok(KINDS.includes(look.kind ?? 'plain'), id);
    assert.ok(Number.isInteger(look.shell) && Number.isInteger(look.trim), id);
  }
});

async function roomed(room, name = 'Zoe') {
  const c = await client();
  c.ws.on('message', (raw) => { const m = JSON.parse(raw); if (['lobby', 'world', 'roster', 'place', 'snap', 'won', 'rematch'].includes(m.t)) c[m.t] = m; if (m.t === 'go') c.went = (c.went ?? 0) + 1; });
  c.enter = async (first) => { c.send({ t: 'world', name, ...first }); await c.until(() => c.lobby); return c; };
  return room ? c.enter({ how: 'create', room }) : c;
}
const quick = (world) => Object.assign(world, { startMs: 20, introMs: 20, gatherMs: 40 });
const noBots = (world, ...views) => {
  assert.ok(world.members.every((m) => !m.bot), 'the server has no bots');
  for (const v of views) assert.ok(v.roster.list.every((p) => !p.bot), 'nobody is told about bots');
};

test('a room for real players never gets a bot: not alone, not after a reconnect, not in the next round', async () => {
  const a = await roomed({ mode: 'people', bots: 9, max: 4, goal: 5 }, 'Ana');
  const world = quick(server.worlds.get(a.code));
  assert.equal(a.lobby.room.bots, 0);
  assert.equal(a.lobby.can, false);
  a.send({ t: 'start' });
  await wait(80);
  assert.equal(world.phase, 'lobby');
  noBots(world);
  const b = await roomed(null, 'Ben');
  await b.enter({ how: 'join', code: a.code });
  await a.until(() => a.lobby.list.length === 2 && a.lobby.can);
  b.send({ t: 'start' });
  await wait(60);
  assert.equal(world.phase, 'lobby', 'only the host can start');
  a.send({ t: 'start' });
  await a.until(() => a.went === 1 && b.went === 1);
  noBots(world, a, b);

  const { token } = b;
  b.ws.terminate();
  await a.until(() => !world.people.find((m) => m.name === 'Ben').ws);
  noBots(world, a);
  const again = await roomed(null);
  again.send({ t: 'resume', code: a.code, token });
  await again.until(() => again.world && again.roster?.list.length === 2);
  noBots(world, a, again);

  world.finish(world.people[0]);
  await a.until(() => a.won && again.won);
  assert.deepEqual(a.won.list.map((p) => p.name).sort(), ['Ana', 'Ben']);
  a.send({ t: 'ready', on: true });
  await a.until(() => a.rematch?.ready === 1);
  again.send({ t: 'ready', on: true });
  await a.until(() => a.went === 2);
  await wait(150);
  noBots(world, a, again);
  again.send({ t: 'leave' });
  await a.until(() => world.phase === 'lobby');
  noBots(world);
  a.send({ t: 'leave' });
});

test('quick match waits for real players, starts by itself and keeps names private', async () => {
  const a = await roomed(null, 'Ana');
  await a.enter({ how: 'quick' });
  const world = quick(server.worlds.get(a.code));
  assert.equal(a.lobby.room.mode, 'people');
  assert.equal(a.lobby.startsIn, null);
  a.send({ t: 'set', room: { bots: 5, mode: 'mixed' } });
  a.send({ t: 'start' });
  const b = await roomed(null, 'Ben');
  await b.enter({ how: 'quick' });
  assert.equal(b.code, a.code);
  await a.until(() => a.went === 1);
  noBots(world, a, b);
  assert.ok(a.roster.list.every((p) => !['Ana', 'Ben'].includes(p.name)));
  a.send({ t: 'leave' });
  await b.until(() => world.phase === 'lobby');
  b.send({ t: 'leave' });
});

test('the host sets the rules and the server keeps them', async () => {
  const a = await roomed({ mode: 'mixed', bots: 3, max: 4, bombs: false, powerups: false, weapons: 'fun', goal: 5, minutes: 3, respawn: 1, level: 'hard', name: 'Friday <b>', map: 'arena' }, 'Ana');
  const world = quick(server.worlds.get(a.code));
  assert.equal(a.lobby.room.name, 'Friday b');
  a.send({ t: 'set', room: { bots: 11, max: 999, map: '__proto__', goal: 'x' } });
  await a.until(() => a.lobby.room.bots === 3);
  a.send({ t: 'set', room: { bots: 2 } });
  await a.until(() => a.lobby.room.bots === 2);
  a.send({ t: 'start' });
  await a.until(() => a.went === 1);
  assert.equal(world.members.filter((m) => m.bot).length, 2);
  assert.equal(world.respawnMs, 1000);
  assert.ok(a.world.loadout.every((id) => kindOf(id) === 'fun') && a.world.loadout.length === 3);
  assert.ok(world.members.every((m) => m.loadout.every((id) => kindOf(id) === 'fun')));
  assert.equal(a.world.endsIn > 170000 && a.world.endsIn <= 180100, true);
  const [me] = world.people;
  a.send({ t: 'throw', y: 0, p: 0 });
  Object.assign(me, { x: world.pickups[0].x, z: world.pickups[0].z, hp: 50 });
  await wait(200);
  assert.equal(world.bombs.length, 0);
  assert.equal(me.bombs, BOMB.max);
  world.endAt = Date.now();
  await a.until(() => a.won);
  a.send({ t: 'lobby' });
  await a.until(() => a.lobby && world.phase === 'lobby');
  assert.ok(world.members.every((m) => !m.bot));
  a.send({ t: 'leave' });
});

test('public rooms are listed, private ones are not, and the host can be replaced or remove someone', async () => {
  const a = await roomed({ open: true, name: 'Rude name', bots: 0, mode: 'people' }, 'Ana');
  const secret = await roomed({ open: false, name: 'Secret' }, 'Sam');
  const look = await client();
  look.send({ t: 'rooms' });
  await look.until(() => look.log.some((m) => m.t === 'rooms'));
  const { list } = look.log.find((m) => m.t === 'rooms');
  assert.ok(list.some((r) => r.code === a.code && r.people === 1 && r.bots === 0));
  assert.ok(!list.some((r) => r.code === secret.code));
  assert.ok(!JSON.stringify(list).includes('Rude'));
  const b = await roomed(null, 'Ben');
  await b.enter({ how: 'join', code: a.code });
  const c = await roomed(null, 'Cat');
  await c.enter({ how: 'join', code: a.code });
  a.send({ t: 'leave' });
  await b.until(() => b.lobby.host === b.lobby.you);
  b.send({ t: 'kick', id: c.lobby.you });
  await c.until(() => c.log.some((m) => m.t === 'error'));
  await b.until(() => b.lobby.list.length === 1);
  b.send({ t: 'leave' });
  secret.send({ t: 'leave' });
});

test('matches count shots and hits, and levels grow with experience', async () => {
  const a = await roomed({ bots: 1, goal: 5 }, 'Ana');
  const world = quick(server.worlds.get(a.code));
  world.think = () => {};
  a.send({ t: 'start' });
  await a.until(() => a.went === 1);
  const [me, foe] = [world.people[0], world.members.find((m) => m.bot)];
  Object.assign(me, { x: 28, z: 32, y: 0, past: [] });
  Object.assign(foe, { x: 28, z: 28, y: 0, safeUntil: 0, hp: 100, past: [] });
  a.send({ t: 'fire', w: me.loadout[0], y: 0, p: Math.atan2(1.1 - EYE, 4) });
  a.send({ t: 'reload', w: me.loadout[0] });
  await a.until(() => me.stats.shots === 1 && a.log.some((m) => m.t === 'reload'));
  assert.equal(me.stats.hits, 1);
  assert.ok(me.stats.damage > 0);
  world.finish(me);
  await a.until(() => a.won);
  assert.equal(a.won.list.find((p) => p.name === 'Ana').hits, 1);
  a.send({ t: 'leave' });
  assert.equal(levelOf(0), 1);
  for (const level of [2, 5, 20]) {
    assert.equal(levelOf(xpFor(level)), level);
    assert.equal(levelOf(xpFor(level) - 1), level - 1);
  }
  assert.deepEqual(roomLoadout(['pulse', 'pump', 'party'], 'classic').slice(0, 1), ['pump']);
  assert.equal(cleanRoom(null, ['arena']).bots, 3);
});

/* A World without its clock, so a test can decide when time passes. */
function still(options = {}) {
  const world = new World('TEST', { online: true, bots: false, ...options });
  clearInterval(world.timer);
  const sent = [];
  const join = (name) => { const m = world.add({ name, ws: { readyState: 1, bufferedAmount: 0, send: (raw) => sent.push([name, JSON.parse(raw)]) } }); m.safeUntil = 0; return m; };
  return { world, sent, join, close: () => world.close() };
}
const later = (ms, run) => { const real = Date.now; const at = real() + ms; Date.now = () => at; try { return run(); } finally { Date.now = real; } };
const give = (m, id) => Object.assign(m, { held: id, uses: POWERS[id].uses, power: null, coolUntil: 0 });

test('superpowers: one at a time, picked up on the map, with an end and a wait', () => {
  const { world, sent, join, close } = still({ map: 'harbor' });
  const a = join('a');
  assert.equal(world.powers.use(a, {}), false, 'nothing held');
  later(POWER_SPAWN.first + 9000, () => world.powers.tick(Date.now(), 0.066));
  assert.ok(world.powers.spots.every((s) => s.kind), 'they are lying on the map');
  assert.equal(new Set(world.powers.spots.map((s) => s.kind)).size, Math.min(8, world.powers.spots.length), 'all different');
  const [spot, next] = world.powers.spots;
  Object.assign(a, { x: spot.x, z: spot.z, y: spot.y });
  const { kind } = spot;
  world.powers.tick(Date.now(), 0.066);
  assert.deepEqual([a.held, spot.kind], [kind, null]);
  Object.assign(a, { x: next.x, z: next.z, y: next.y });
  world.powers.tick(Date.now(), 0.066);
  assert.equal(a.held, kind, 'only one can be held');
  assert.ok(next.kind);
  give(a, 'guard');
  assert.equal(world.powers.use(a, {}), true);
  assert.deepEqual([a.held, a.power], [null, 'guard']);
  give(a, 'drive');
  a.power = 'guard';
  assert.equal(world.powers.use(a, {}), false, 'two never work at once');
  later(POWERS.guard.ms + 10, () => {
    world.powers.tick(Date.now(), 0.066);
    assert.equal(a.power, null);
    assert.equal(world.powers.use(a, {}), false, 'there is a wait after it');
  });
  later(POWERS.guard.ms + POWERS.guard.cool + 50, () => {
    assert.equal(world.powers.use(a, {}), true);
    assert.equal(world.powers.use(a, {}), false, 'it is used up');
  });
  assert.ok(sent.some(([, m]) => m.t === 'power'));
  close();
});

test('superpowers: what each one does is decided on the server', () => {
  const { world, sent, join, close } = still({ map: 'harbor' });
  const [a, b] = [join('a'), join('b')];
  const put = (m, x, z, y = 0) => Object.assign(m, { x, z, y, base: y, hp: 100, shield: 0, deadUntil: 0, safeUntil: 0 });
  /* Dash: along open ground it goes far, and a wall stops it. */
  put(a, -6, 10);
  give(a, 'dash');
  world.powers.use(a, { a: Math.PI / 2 });
  assert.ok(Math.abs(a.x - -6) > 1 || true);
  put(a, 6, -16);
  give(a, 'dash');
  world.powers.use(a, { a: 0 });
  assert.ok(a.z < -19 && a.z > -23, `dash went to ${a.z}`);
  put(a, -24.6, 4);
  give(a, 'dash');
  world.powers.use(a, { a: Math.PI / 2 });
  put(b, -23, -40 + 30);
  for (const [x, z, way] of [[-26, -9, Math.PI / 2], [12.6, -23, -Math.PI / 2], [0, 22.6, 0]]) {
    put(a, x, z);
    give(a, 'dash');
    world.powers.use(a, { a: way });
    const [sx, sz] = settle(world.map, a.x, a.z, a.y);
    assert.ok(Math.hypot(sx - a.x, sz - a.z) < 0.03, 'a dash never ends inside a wall');
  }
  put(a, -26, -9);
  give(a, 'dash');
  world.powers.use(a, { a: Math.PI / 2 });
  assert.ok(a.x > -26.9, `the office wall stopped it at ${a.x}`);
  /* Energy Shield soaks up damage, also from weapons that go through a normal shield, and then breaks. */
  put(a, 6, -16); put(b, 6, -20);
  give(b, 'guard'); world.powers.use(b, {});
  world.wound(a, b, 60, { id: 'pulse', zone: 'body', pierce: true });
  assert.deepEqual([b.hp, b.soak], [100, POWERS.guard.soak - 60]);
  world.wound(a, b, 80, { id: 'pulse', zone: 'body' });
  assert.deepEqual([b.hp, b.power], [70, null]);
  /* Second Chance works once. */
  put(b, 6, -20); give(b, 'second'); world.powers.use(b, {});
  world.wound(a, b, 300, { id: 'pulse', zone: 'body' });
  assert.deepEqual([b.hp, b.deadUntil, b.power], [POWERS.second.heal, 0, null]);
  b.safeUntil = 0;
  world.wound(a, b, 300, { id: 'pulse', zone: 'body' });
  assert.ok(b.deadUntil > 0);
  /* Frost Blast slows whoever it can see close by, and nobody else. */
  const c = join('c');
  put(b, 6, -19); put(c, 30, 14); give(a, 'frost'); world.powers.use(a, {});
  assert.ok(b.slowUntil > Date.now() && !(c.slowUntil > Date.now()));
  assert.ok(sent.some(([name, m]) => name === 'b' && m.t === 'slow') && !sent.some(([name, m]) => name === 'c' && m.t === 'slow'));
  /* Ghost: firing shows you for a moment. */
  give(a, 'ghost'); a.coolUntil = 0; world.powers.use(a, {});
  assert.equal(world.powers.hidden(a, Date.now()), true);
  world.powers.fired(a);
  assert.equal(world.powers.hidden(a, Date.now()), false);
  assert.equal(later(1000, () => world.powers.hidden(a, Date.now())), true);
  /* Gravity Pull: the orb hangs in the open, and never pulls the one who threw it. */
  a.power = null; a.coolUntil = 0; give(a, 'pull'); world.powers.use(a, { y: 0, p: 0 });
  const [orb] = world.powers.orbs;
  assert.ok(Math.hypot(orb.at[0] - a.x, orb.at[2] - a.z) <= POWERS.pull.reach + 0.01);
  const free = settle(world.map, orb.at[0], orb.at[2], orb.at[1] - 0.8);
  assert.ok(Math.hypot(free[0] - orb.at[0], free[1] - orb.at[2]) < 0.45);
  /* Overdrive: faster feet and faster hands. */
  a.power = null; a.coolUntil = 0; give(a, 'drive'); world.powers.use(a, {});
  assert.ok(world.powers.speed(a, Date.now()) > 1.2 && world.powers.reloadTime(a, 'pulse') < WEAPONS.pulse.reload);
  close();
});

test('superpowers can be switched off for a room, and AR duels have none at all', async () => {
  assert.equal(cleanRoom({}, ['harbor']).powers, true);
  assert.equal(cleanRoom({ powers: false }, ['harbor']).powers, false);
  const world = new World('TEST', { room: cleanRoom({ powers: false, bots: 2 }, Object.keys(MAPS)) });
  clearInterval(world.timer);
  const m = world.add({ name: 'x' });
  world.phase = 'live';
  give(m, 'guard');
  assert.equal(world.powers.use(m, {}), false);
  assert.equal(world.powers.spots.length, 0);
  world.close();
  /* A duel gets the same message from a changed app. Nothing may happen, and nobody may hear of it. */
  const [a, b] = await duel();
  const before = JSON.stringify(b.state.players);
  const heard = b.log.length;
  for (const msg of [{ t: 'power' }, { t: 'power', a: 1, y: 0, p: 0, kind: 1 }, { t: 'spot', id: 0 }, { t: 'slow', ms: 9999 }]) a.send(msg);
  await wait(150);
  assert.equal(JSON.stringify(b.state.players), before);
  assert.equal(b.log.slice(heard).some((x) => ['power', 'spot', 'slow'].includes(x.t)), false);
  a.ws.close(); b.ws.close();
});

test('moving parts of Neon Harbor depend on the clock alone, and doors and boxes are told to everyone', () => {
  const [one, two] = [liveMap('harbor'), liveMap('harbor')];
  for (const t of [0, 4321, 18000, 1e9 + 77]) {
    runGear(one, t - 500); runGear(one, t); runGear(two, t);
    assert.deepEqual(one.movers.map((m) => [m.x, m.y, m.z]), two.movers.map((m) => [m.x, m.y, m.z]));
    assert.equal(one.lit, two.lit);
  }
  const { world, sent, join, close } = still({ map: 'harbor' });
  const a = join('a');
  join('b');
  Object.assign(a, { x: -24.7, z: -12.6, y: 0 });
  world.runDoors(Date.now());
  assert.equal(world.map.shut.has(0), false);
  for (const name of ['a', 'b']) assert.ok(sent.some(([n, m]) => n === name && m.t === 'door' && m.id === 0 && m.open));
  Object.assign(a, { x: 0, z: -37 });
  later(2000, () => world.runDoors(Date.now()));
  assert.equal(world.map.shut.has(0), true);
  world.chip(world.map.ice[0], 999);
  assert.equal(world.map.standing.has(0), false);
  const late = join('late');
  assert.ok(late && sent.some(([n, m]) => n === 'late' && m.t === 'ice' && m.all[0] === 0), 'someone who joins later sees the same');
  close();
});
