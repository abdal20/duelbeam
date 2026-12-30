import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { WebSocket } from 'ws';
import { startServer } from './server.js';
import { signedByApple, signedByStripe } from './shop.js';
import { Bank, openBank, newKey, cleanKey, idOf } from './bank.js';
import { claimDaily, claimTask, playEvent } from './economy.js';
import { WEAPONS, PRICES, PACKS, EARN, LIMITS, OUTFITS, RETIRED, TASKS, priceOf, owns, cleanLoadout, cleanFinish, cleanOutfit, dayOf, weekOf, tasksOf, xpFor } from './public/js/rules.js';
import { makeBank } from './tools/testing/bank.js';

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

const give = (bank, id, coins) => bank.change(id, (w, pay) => { pay({ id: `gift:${id}:${Math.random()}`, kind: 'gift', coins }); });
/* Every coin must be explained by a line in the ledger. */
async function balanced(bank, id) {
  const wallet = await bank.store.find(id);
  const list = await bank.store.history(id, 10000);
  assert.equal(list.reduce((sum, l) => sum + l.coins, 0), wallet.coins);
  return wallet;
}

test('a wallet starts with coins, comes back with its code, and stays private', async () => {
  const s = await open();
  const made = await s.call('wallet');
  assert.equal(made.coins, 500);
  assert.match(made.key, /^(\w{5}-){3}\w{5}$/);
  assert.match(made.player, /^BD-\w{4}-\w{4}$/);
  assert.match(made.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.equal((await s.call('wallet', made.key)).fresh, undefined);
  assert.equal((await s.call('wallet', null, {}, { Cookie: `beamduel=${made.key}` })).key, made.key);
  assert.equal((await s.call('recover', null, { key: made.key.toLowerCase().replaceAll('-', ' ') })).player, made.player);
  assert.equal((await s.call('recover', null, { key: newKey() })).status, 404);
  assert.equal((await s.call('buy', null, { kind: 'skin', id: 'steel' })).status, 401);
  assert.equal((await s.call('wallet', null, 'not json')).status, 400);
  assert.equal((await s.call('constructor')).status, 404);
  s.close();
});

test('things cost their price once and never more than the player has', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const id = idOf(key);
  assert.equal((await s.call('buy', key, { kind: 'outfit', id: 'glitch' })).status, 409);
  const all = await Promise.all([1, 2, 3, 4].map(() => s.call('buy', key, { kind: 'skin', id: 'steel' })));
  assert.ok(all.every((r) => r.status === 200));
  await Promise.all(['desert', 'arctic', 'woodland'].map((x) => s.call('buy', key, { kind: 'skin', id: x })));
  const after = await balanced(s.bank, id);
  assert.equal(after.coins, 500 - PRICES.skin.steel - PRICES.skin.desert);
  assert.equal(after.owned.length, 2);
  for (const [kind, x] of [['skin', 'bone'], ['skin', '__proto__'], ['constructor', 'x'], ['weapon', 5], ['outfit', 'king'], ['outfit', 'astro']]) assert.equal((await s.call('buy', key, { kind, id: x })).status, 409);
  s.close();
});

test('new characters cost what the shop says, and the free ones are open to guests', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const id = idOf(key);
  const wear = async (outfit) => (await s.call('save', key, { outfit })).outfit;
  assert.deepEqual([await wear('cat'), await wear('astro'), await wear('inferno')], ['cat', 'astro', 'astro']);
  assert.equal((await s.call('buy', key, { kind: 'outfit', id: 'foxy' })).status, 409, '500 coins are not enough');
  await s.bank.change(id, (w, pay) => { pay({ id: 'gift', kind: 'match', coins: 6000 }); });
  let left = 6500;
  for (const [outfit, price] of [['foxy', 800], ['penguin', 1200], ['yeti', 1500], ['inferno', 2500]]) {
    left -= price;
    assert.equal((await s.call('buy', key, { kind: 'outfit', id: outfit })).coins, left);
    assert.equal(await wear(outfit), outfit);
  }
  /* Someone who paid for the cat earlier keeps it on record. */
  await s.bank.change(id, (w) => { w.owned.push('outfit:cat'); });
  assert.ok((await balanced(s.bank, id)).owned.includes('outfit:cat'));
  s.close();
});

test('the daily reward pays once a day, grows for a week and starts over', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const id = idOf(key);
  const both = await Promise.all([s.call('bonus', key), s.call('bonus', key), s.call('bonus', key)]);
  assert.deepEqual(both.map((r) => r.added).sort((a, b) => a - b), [0, 0, 50]);
  const start = Date.UTC(2030, 0, 1, 12);
  const week = [];
  for (let i = 0; i < 9; i += 1) week.push((await s.bank.bonus(id, start + i * 864e5)).value.added);
  assert.deepEqual(week, [...EARN.daily, EARN.daily[0], EARN.daily[1]]);
  assert.equal((await s.bank.bonus(id, start + 12 * 864e5)).value.added, EARN.daily[0]);
  await balanced(s.bank, id);
  s.close();
});

/* A wallet without a store, to look at the rules alone. */
function paper(more = {}) {
  const w = { id: 'me', coins: 0, owned: [], streak: 0, bonus_day: null, earned: 0, earned_day: null, xp: 0, player: 'BD-1', paid_level: 1, stats: {}, tasks: {}, play: {}, notices: [], outfit: null, ...more };
  const lines = new Map();
  const pay = (line) => {
    const known = lines.get(line.id);
    if (!known || line.sum) {
      lines.set(line.id, { ...line, coins: (known?.coins ?? 0) + line.coins });
      w.coins += line.coins;
    }
    return line;
  };
  return { w, pay, lines, play: (event, now = NOW) => playEvent(w, pay, { match: 'm', xp: 0, ...event }, now) };
}
const NOW = Date.UTC(2026, 11, 29, 15);
const over = { t: 'end', fair: true, real: 1, win: false, map: 'harbor', stats: { tags: 3, shots: 30, hits: 12, heads: 2, outs: 1, damage: 300, best: 2, bombs: 0 }, pickups: 2 };

test('playing pays what the rules say', () => {
  const p = paper();
  assert.equal(p.play({ t: 'tag', foe: 'a' }).add, 10);
  assert.equal(p.play({ t: 'tag', bot: true }).add, 2);
  assert.deepEqual(p.play({ ...over, win: true }).lines, [{ name: 'match', coins: 25 }, { name: 'win', coins: 75 }]);
  assert.equal(p.w.coins, 112);
  assert.equal(p.lines.size, 1);
  assert.deepEqual([p.w.stats.matches, p.w.stats.wins, p.w.stats.tags, p.w.stats.real, p.w.stats.bots, p.w.stats.hits], [1, 1, 3, 1, 1, 12]);
  const levels = paper({ xp: xpFor(2) - 5 }).play({ t: 'tag', foe: 'a', xp: 10 });
  assert.equal(levels.levels, 1);
});

test('coins can not be farmed', () => {
  const bots = paper();
  for (let i = 0; i < 300; i += 1) bots.play({ t: 'tag', bot: true, xp: 4 });
  for (let i = 0; i < 20; i += 1) bots.play({ ...over, real: 0, win: true, match: `b${i}` });
  assert.equal([...bots.lines.values()].filter((l) => l.kind === 'match').reduce((sum, l) => sum + l.coins, 0), LIMITS.bot);
  const friend = paper();
  for (let i = 0; i < 100; i += 1) friend.play({ t: 'tag', foe: 'friend', room: true });
  assert.equal(friend.w.coins, LIMITS.perFoe * EARN.tag);
  for (let i = 0; i < 30; i += 1) friend.play({ ...over, win: true, room: true, match: `r${i}` });
  assert.equal(friend.w.play.room, LIMITS.room);
  const busy = paper();
  for (let i = 0; i < 100; i += 1) busy.play({ t: 'tag', foe: `x${i}`, xp: 100 });
  assert.deepEqual([busy.w.play.all, busy.w.xp], [LIMITS.play, LIMITS.xp]);
  const levels = [...busy.lines.values()].filter((l) => l.kind === 'level').length;
  assert.equal(busy.w.coins, LIMITS.play + levels * EARN.level);
  busy.play({ t: 'tag', foe: 'new' }, NOW + 864e5);
  assert.equal(busy.w.play.all, EARN.tag);
  const lazy = paper();
  for (const event of [{ t: 'tag', foe: 'a', idle: true }, { t: 'tag', foe: 'me' }, { t: 'tag', foe: null }, { ...over, fair: false }, { ...over, left: true }]) assert.equal(lazy.play(event).add, 0);
  assert.equal(lazy.w.tasks.d.count.matches ?? 0, 0);
  assert.equal(lazy.w.tasks.d.count.real ?? 0, 0);
});

test('challenges count what happened, pay once, and are never lost at midnight', () => {
  for (const kind of ['daily', 'weekly']) {
    for (let i = 0; i < 400; i += 1) {
      const list = tasksOf(kind, dayOf(NOW + i * 864e5)).map((id) => TASKS[kind][id]);
      assert.equal(new Set(list.map((t) => t.count)).size, 3);
      assert.ok(list.filter((t) => t.real).length <= 1);
    }
    for (const t of Object.values(TASKS[kind])) assert.ok(kind === 'daily' ? t.coins >= 50 && t.coins <= 150 : t.coins >= 250 && t.coins <= 500);
  }
  assert.equal(weekOf(Date.UTC(2026, 11, 28)), '2026-12-28');
  assert.equal(weekOf(Date.UTC(2027, 0, 3, 23)), '2026-12-28');
  const finish = (p, now) => {
    for (const id of tasksOf('daily', dayOf(now))) {
      const { count, goal } = TASKS.daily[id];
      p.w.tasks.d.count[count] = ['maps', 'days'].includes(count) ? Array.from({ length: goal }, (_, i) => `${i}`) : goal;
    }
  };
  const p = paper();
  const [first] = tasksOf('daily', dayOf(NOW));
  assert.deepEqual(claimTask(p.w, p.pay, 'daily', first, NOW), { added: 0 });
  finish(p, NOW);
  assert.equal(claimTask(p.w, p.pay, 'daily', first, NOW).added, TASKS.daily[first].coins);
  assert.equal(claimTask(p.w, p.pay, 'daily', first, NOW).added, 0);
  const unlisted = Object.keys(TASKS.daily).find((id) => !tasksOf('daily', dayOf(NOW)).includes(id));
  for (const id of [unlisted, '__proto__', 'x']) assert.ok(claimTask(p.w, p.pay, 'daily', id, NOW).missing);
  assert.ok(claimTask(p.w, p.pay, 'constructor', first, NOW).missing);
  claimDaily(p.w, p.pay, NOW + 864e5);
  const all = tasksOf('daily', dayOf(NOW)).reduce((sum, id) => sum + TASKS.daily[id].coins, 0);
  assert.equal(p.w.coins, all + EARN.daily[0]);
  assert.equal(p.w.notices.length, 2);
  const q = paper();
  for (const map of ['harbor', 'harbor', 'frost']) q.play({ ...over, map });
  assert.deepEqual([q.w.tasks.d.count.maps, q.w.tasks.d.count.matches, q.w.tasks.w.count.days], [['harbor', 'frost'], 3, [dayOf(NOW)]]);
});

test('characters that are gone are paid back once, and the rest stay', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const id = idOf(key);
  await s.bank.change(id, (w) => { Object.assign(w, { owned: ['outfit:king', 'outfit:astro', 'outfit:gnash', 'skin:gold', 'weapon:saturn'], outfit: 'king' }); });
  const [a, b] = await Promise.all([s.call('wallet', key), s.call('wallet', key)]);
  const after = await balanced(s.bank, id);
  assert.equal(after.coins, 500 + RETIRED.king + RETIRED.astro);
  assert.deepEqual(after.owned, ['outfit:gnash', 'skin:gold', 'weapon:saturn']);
  assert.equal(after.outfit, null);
  assert.deepEqual([...a.notices, ...b.notices].map((n) => n.id).includes('king'), true);
  assert.deepEqual((await s.call('seen', key)).notices, []);
  assert.equal(cleanOutfit('king', ['outfit:king']), 'astro');
  s.close();
});

test('a paid checkout adds the coins exactly once', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const other = await s.call('wallet');
  assert.equal((await s.call('checkout', key, { pack: 'medium' })).status, 400);
  assert.equal((await s.call('checkout', key, { pack: 'free', adult: true })).status, 400);
  assert.equal((await s.call('checkout', key, { pack: 'medium', adult: true }, { Origin: 'capacitor://localhost' })).status, 403);
  assert.equal((await s.call('checkout', key, { pack: 'medium', adult: true }, { Origin: 'https://evil.example' })).status, 403);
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
  const other = await s.call('wallet');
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
  assert.deepEqual([me.finish, me.outfit], ['bone', 'astro']);
  const b = await join({ t: 'world', how: 'join', code: world.code, name: 'B', wallet: other.key, ...wanted });
  const foe = world.people[1];
  assert.deepEqual([foe.loadout, foe.purse], [['pulse', 'ripper', 'longshot'], idOf(other.key)]);
  world.wound(me, foe, 200, { id: 'pulse', zone: 'body' });
  for (let i = 0; i < 200 && !a.log.some((m) => m.t === 'coins'); i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.equal(a.log.find((m) => m.t === 'coins').add, EARN.tag);
  assert.equal(b.log.some((m) => m.t === 'coins'), false);
  /* The end of a match pays both, with a list of where the coins came from. */
  for (const m of world.people) Object.assign(m, { playedMs: 60000 });
  foe.stats.shots = 9;
  me.stats.shots = 9;
  world.finish(me);
  const end = (log) => log.find((m) => m.end);
  for (let i = 0; i < 200 && !(end(a.log) && end(b.log)); i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(end(a.log).total.lines, [{ name: 'tag', count: 1, coins: 10 }, { name: 'match', coins: 25 }, { name: 'win', coins: 75 }]);
  assert.deepEqual(end(b.log).total.lines, [{ name: 'match', coins: 25 }]);
  world.closeBook(me, {});
  await me.saving;
  assert.equal((await balanced(s.bank, idOf(key))).stats.matches, 1);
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
  assert.deepEqual([cleanFinish('royal'), cleanOutfit('glitch'), cleanOutfit('glitch', ['outfit:glitch'])], ['bone', 'astro', 'glitch']);
  assert.equal(owns(['weapon:zzz'], 'weapon', 'zzz'), false);
  for (const [kind, list] of Object.entries(PRICES)) for (const [id, price] of Object.entries(list)) assert.ok(priceOf(kind, id) === price && price >= 200 && price <= 3000, `${kind}:${id}`);
  for (const [id, price] of Object.entries(PRICES.outfit)) assert.ok(OUTFITS[id] && ((price >= 600 && price <= 900) || (price >= 1200 && price <= 1800) || (price >= 2000 && price <= 3000)), id);
  for (const price of Object.values(PRICES.skin)) assert.ok(price >= 200 && price <= 1000);
  assert.equal(Object.keys(OUTFITS).filter((id) => priceOf('outfit', id) === 0).length, 2);
  assert.deepEqual(Object.values(PACKS).map((p) => [p.coins, p.cents]), [[500, 199], [1400, 499], [3200, 999], [7000, 1999]]);
  assert.equal(cleanKey('nope'), null);
});

test('after a match the balance waits for the last coins, and old answers never undo a purchase', async () => {
  const s = await open();
  const { key } = await s.call('wallet');
  const id = idOf(key);
  const { rev } = await s.call('me', key);
  const slow = s.bank.later(id, async () => {
    await new Promise((done) => { setTimeout(done, 120); });
    return s.bank.change(id, (w, pay) => { pay({ id: 'late', kind: 'match', coins: 400 }); });
  });
  const after = await s.call('me', key);
  assert.equal(after.coins, 900, 'the coins that were on their way are in');
  assert.ok(after.rev > rev);
  await slow;
  s.close();

  globalThis.window ??= {};
  globalThis.location ??= { origin: 'http://localhost' };
  const { Wallet } = await import('./public/js/wallet.js');
  const wallet = new Wallet(() => {});
  wallet.take({ player: 'BD-1', rev: 5, coins: 900, owned: [] });
  wallet.take({ player: 'BD-1', rev: 6, coins: 100, owned: ['outfit:foxy'] });
  wallet.take({ player: 'BD-1', rev: 5, coins: 900, owned: [] });
  wallet.take({ coins: 880, rev: 4 });
  assert.deepEqual([wallet.coins, wallet.owned], [100, ['outfit:foxy']]);
  wallet.take({ player: 'BD-2', rev: 1, coins: 500, owned: [] });
  assert.deepEqual([wallet.coins, wallet.owned], [500, []], 'another account starts fresh');
});
