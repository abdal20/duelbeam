import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from './server.js';
import { bodyFromPoints, bodyFromBox, zoneAt } from './public/js/hitbox.js';
import { Tracker, toWorld, toView } from './public/js/tracker.js';
import { damageFor, cleanLoadout, WEAPONS } from './public/js/rules.js';

let server;
before(async () => {
  server = await startServer(0, { countdownMs: 30, roundEndMs: 30, matchGraceMs: 150 });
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
  a.send({ t: 'create', name: 'Ana' });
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
  assert.deepEqual(cleanLoadout(['nova', 'nova', 'bad', 5]), ['nova', 'pulse', 'ripper']);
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
  const t = new Tracker();
  t.detections([person(0)], STILL, 0);
  assert.equal(t.pose(t.locked, standing(0.5), STILL, 10), false);
  assert.equal(t.target(STILL, 20).points, null);
  assert.equal(t.pose(t.locked, standing(0), STILL, 30), true);
  assert.ok(t.target(STILL, 40).points);
});

test('nobody is tracked when no person is found', () => {
  const t = new Tracker();
  for (let i = 0; i < 5; i += 1) t.detections([], STILL, i * 100);
  assert.equal(t.target(STILL, 500), null);
  t.detections([person(0)], STILL, 600);
  for (let i = 7; i < 12; i += 1) t.detections([], STILL, i * 100);
  assert.equal(t.target(STILL, 1150), null);
});

test('armor stays on a still person while the phone turns', () => {
  const t = new Tracker();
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
  const t = new Tracker();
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
  const m = new Tracker();
  for (let i = 0; i < 40; i += 1) {
    const x = i * 0.012;
    if (i % 3 === 0) m.detections([person(x)], STILL, i * 33);
    m.pose(m.locked, standing(x), STILL, i * 33);
  }
  assert.ok(Math.abs(m.target(STILL, 39 * 33).points[0].x - 39 * 0.012) < 0.015);
});

test('the lock stays on the remembered friend in a crowd', () => {
  const t = new Tracker();
  t.detections([person(0, RED)], STILL, 0);
  assert.ok(t.remember());
  for (let i = 1; i < 12; i += 1) t.detections([person(0.3, RED), person(0, BLUE)], STILL, i * 100);
  assert.ok(Math.abs(t.target(STILL, 1100).box.x - 0.3) < 0.05);
  for (let i = 12; i < 24; i += 1) t.detections([person(0, BLUE)], STILL, i * 100);
  assert.equal(t.target(STILL, 2300), null);
});

test('rail shots ignore shields', async () => {
  const [a, b] = await duel(['rail']);
  b.send({ t: 'shield' });
  await a.until(() => a.state.players[1].shield === 50);
  a.send({ t: 'fire', w: 'rail', z: 'body' });
  await a.until(() => hp(a, 2) === 100 - WEAPONS.rail.damage);
  assert.equal(a.state.players[1].shield, 50);
});
