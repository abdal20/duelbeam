import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { WebSocket } from 'ws';
import { startServer } from './server.js';
import { signedByStripe } from './shop.js';
import { Bank, openBank, newKey, cleanKey, idOf } from './bank.js';
import { WEAPONS, PRICES, PACKS, EARN, priceOf, owns, cleanLoadout, cleanFinish, cleanOutfit } from './public/js/rules.js';

const makeBank = globalThis.makeBank ?? (() => openBank());
const SECRET = 'whsec_test';

async function fakeStripe() {
  const sessions = new Map();
  const http = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    const send = (data, status = 200) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    if (req.headers.authorization !== 'Bearer sk_test_abc') return send({ error: { type: 'auth' } }, 401);
    if (req.method === 'POST') {
      const f = new URLSearchParams(body);
      const id = `cs_test_${String(sessions.size).padStart(12, '0')}`;
      const session = {
        id, url: `https://checkout.example/${id}`, payment_status: 'unpaid', status: 'open', livemode: false, payment_intent: `pi_${sessions.size}`,
        metadata: { game: f.get('metadata[game]'), wallet: f.get('metadata[wallet]'), pack: f.get('metadata[pack]') }, form: Object.fromEntries(f),
      };
      sessions.set(id, session);
      return send(session);
    }
    const found = sessions.get(req.url.split('/').pop());
    return found ? send(found) : send({ error: { type: 'missing' } }, 404);
  });
  await new Promise((r) => http.listen(0, r));
  return { sessions, url: `http://localhost:${http.address().port}`, close: () => http.close() };
}

async function open(options = {}) {
  const stripe = await fakeStripe();
  const bank = await makeBank();
  const server = await startServer(0, { bank, fairMatchMs: 0, world: { bots: false }, shop: { stripeKey: 'sk_test_abc', hookSecret: SECRET, stripeApi: stripe.url, ...options } });
  const call = async (name, key, body = {}, headers = {}) => {
    const answer = await fetch(`http://localhost:${server.port}/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key && { Authorization: `Bearer ${key}` }), ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: answer.status, headers: answer.headers, ...(await answer.json()) };
  };
  const hook = (event, secret = SECRET, time = Math.floor(Date.now() / 1000)) => {
    const body = JSON.stringify(event);
    return call('stripe', null, body, { 'Stripe-Signature': `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}` });
  };
  return { stripe, bank, server, call, hook, close: () => { server.close(); stripe.close(); } };
}

test('a wallet starts with coins, comes back with its code, and stays private', async () => {
  const s = await open();
  const made = await s.call('wallet');
  assert.equal(made.coins, EARN.welcome);
  assert.match(made.key, /^(\w{5}-){3}\w{5}$/);
  assert.match(made.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.equal((await s.call('wallet', made.key)).fresh, undefined);
  assert.equal((await s.call('wallet', null, {}, { Cookie: `beamduel=${made.key}` })).key, made.key);
  assert.equal((await s.call('recover', null, { key: made.key.toLowerCase().replaceAll('-', ' ') })).key, made.key);
  assert.equal((await s.call('recover', null, { key: newKey() })).status, 404);
  assert.equal((await s.call('buy', null, { kind: 'skin', id: 'steel' })).status, 401);
  assert.equal((await s.call('wallet', null, 'not json')).status, 400);
  s.close();
});

test('things cost their price once and never more than the player has', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  assert.equal((await s.call('buy', key, { kind: 'skin', id: 'steel' })).status, 409);
  await s.bank.earn(idOf(key), 300);
  const all = await Promise.all([1, 2, 3].map(() => s.call('buy', key, { kind: 'skin', id: 'steel' })));
  assert.ok(all.every((r) => r.status === 200));
  const after = await s.call('wallet', key);
  assert.equal(after.coins, EARN.welcome + 300 - PRICES.skin.steel);
  assert.deepEqual(after.owned, ['skin:steel']);
  for (const [kind, id] of [['skin', 'bone'], ['skin', '__proto__'], ['constructor', 'x'], ['weapon', 5]]) assert.equal((await s.call('buy', key, { kind, id })).status, 409);
  s.close();
});

test('the daily bonus pays once a day and earning stops at the cap', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const both = await Promise.all([s.call('bonus', key), s.call('bonus', key)]);
  assert.deepEqual(both.map((r) => r.added).sort((a, b) => a - b), [0, EARN.daily[0]]);
  const id = idOf(key);
  assert.equal((await s.bank.store.bonus(id, '2030-01-02', '2030-01-01')).streak, 1);
  assert.equal((await s.bank.store.bonus(id, '2030-01-03', '2030-01-02')).extra, EARN.daily[1]);
  assert.equal((await s.bank.earn(id, EARN.dailyCap - 5)).extra, EARN.dailyCap - 5);
  assert.equal((await s.bank.earn(id, 40)).extra, 5);
  assert.equal((await s.bank.earn(id, 40)).extra, 0);
  assert.equal((await s.bank.store.earn(id, 40, '2030-01-01')).extra, 40);
  s.close();
});

test('a paid checkout adds the coins exactly once', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const other = await s.call('wallet');
  assert.equal((await s.call('checkout', key, { pack: 'medium' })).status, 400);
  assert.equal((await s.call('checkout', key, { pack: 'free', adult: true })).status, 400);
  assert.equal((await s.call('checkout', key, { pack: 'medium', adult: true }, { Origin: 'capacitor://localhost' })).status, 403);
  const { url, session } = await s.call('checkout', key, { pack: 'medium', adult: true, cents: 1, coins: 1e6 });
  assert.ok(url.startsWith('https://'));
  const paid = s.stripe.sessions.get(session);
  assert.equal(paid.form['line_items[0][price_data][unit_amount]'], String(PACKS.medium.cents));
  assert.equal(paid.form['metadata[wallet]'].includes(key), false);
  assert.equal((await s.call('settle', key, { session })).added, 0);
  Object.assign(paid, { payment_status: 'paid', status: 'complete' });
  assert.equal((await s.call('settle', other.key, { session })).status, 404);
  const event = { type: 'checkout.session.completed', data: { object: paid } };
  const results = await Promise.all([s.call('settle', key, { session }), s.call('settle', key, { session }), s.hook(event), s.hook(event)]);
  assert.ok(results.every((r) => r.status === 200));
  assert.equal((await s.call('wallet', key)).coins, EARN.welcome + PACKS.medium.coins);
  const back = { type: 'charge.refunded', data: { object: { refunded: true, payment_intent: paid.payment_intent } } };
  await s.hook(back);
  await s.hook(back);
  assert.equal((await s.call('wallet', key)).coins, EARN.welcome);
  s.close();
});

test('messages that are not from Stripe are refused', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const fake = { type: 'checkout.session.completed', data: { object: { id: 'cs_test_fake', payment_status: 'paid', livemode: false, payment_intent: 'pi_x', metadata: { game: 'beam-duel', wallet: idOf(key), pack: 'large' } } } };
  assert.equal((await s.hook(fake, 'wrong')).status, 400);
  assert.equal((await s.hook(fake, SECRET, Math.floor(Date.now() / 1000) - 900)).status, 400);
  assert.equal((await s.call('stripe', null, fake)).status, 400);
  assert.equal(signedByStripe(Buffer.from('x'), 't=1,v1=00', ''), false);
  const test = await s.hook({ ...fake, data: { object: { ...fake.data.object, livemode: true } } });
  assert.equal(test.status, 200);
  assert.equal((await s.call('wallet', key)).coins, EARN.welcome);
  s.close();
});

test('real sales stay off without a real database', async () => {
  const bank = new Bank({ safe: false });
  const s = await open({ stripeKey: 'sk_live_abc' });
  if (!s.bank.safe) assert.equal((await s.call('checkout', (await s.call('wallet')).key, { pack: 'small', adult: true })).status, 503);
  assert.equal(bank.safe, false);
  s.close();
});

test('the server only lets players use what they own, and pays for tags', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  await s.bank.earn(idOf(key), 400);
  await s.bank.store.bonus(idOf(key), '2030-01-01', 'x');
  await s.call('buy', key, { kind: 'weapon', id: 'bubbler' });
  const join = async (first) => {
    const ws = new WebSocket(`ws://localhost:${s.server.port}/ws`);
    const log = [];
    ws.on('message', (raw) => log.push(JSON.parse(raw)));
    await new Promise((r) => ws.on('open', r));
    ws.send(JSON.stringify(first));
    for (let i = 0; i < 200 && !log.some((m) => m.t === 'roster'); i += 1) await new Promise((r) => setTimeout(r, 10));
    return { ws, log };
  };
  const wanted = { loadout: ['bubbler', 'saturn', 'pulse'], finish: 'galaxy', outfit: 'king' };
  const a = await join({ t: 'world', how: 'create', map: 'arena', name: 'A', wallet: key, ...wanted });
  const world = [...s.server.worlds.values()][0];
  const [me] = world.people;
  assert.deepEqual(me.loadout, ['bubbler', 'pulse', 'ripper']);
  assert.deepEqual([me.finish, me.outfit], ['bone', 'unit']);
  const b = await join({ t: 'world', how: 'join', code: world.code, name: 'B', wallet: newKey(), ...wanted });
  const foe = world.people[1];
  assert.deepEqual([foe.loadout, foe.purse], [['pulse', 'ripper', 'longshot'], null]);
  await s.bank.store.earn(idOf(key), 0, '2031-01-01');
  world.wound(me, foe, 200, { id: 'pulse', zone: 'body' });
  for (let i = 0; i < 200 && !a.log.some((m) => m.t === 'coins'); i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.equal(a.log.find((m) => m.t === 'coins').add, EARN.tag);
  assert.equal(b.log.some((m) => m.t === 'coins'), false);
  a.ws.close();
  b.ws.close();
  s.close();
});

test('what costs coins is fair', () => {
  const power = (id) => (WEAPONS[id].damage * 1000) / WEAPONS[id].interval;
  const free = Object.keys(WEAPONS).filter((id) => priceOf('weapon', id) === 0);
  assert.ok(free.length >= 12);
  assert.ok(Math.max(...Object.keys(PRICES.weapon).map(power)) <= Math.max(...free.map(power)));
  assert.deepEqual(cleanLoadout(['saturn'], []), ['pulse', 'ripper', 'longshot']);
  assert.deepEqual([cleanFinish('royal'), cleanOutfit('king'), cleanOutfit('king', ['outfit:king'])], ['bone', 'unit', 'king']);
  assert.equal(owns(['weapon:zzz'], 'weapon', 'zzz'), false);
  for (const [kind, list] of Object.entries(PRICES)) for (const [id, price] of Object.entries(list)) assert.ok(priceOf(kind, id) === price && price >= 250 && price <= 1500, `${kind}:${id}`);
  assert.equal(cleanKey('nope'), null);
});
