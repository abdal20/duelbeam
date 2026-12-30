import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, createPrivateKey, randomUUID, sign } from 'node:crypto';
import { WebSocket } from 'ws';
import { databaseHelp, startServer } from './server.js';
import { idOf, newKey } from './bank.js';
import { appAccount, signedByApple } from './shop.js';
import { makeBank } from './tools/testing/bank.js';
import { APPLE } from './tools/testing/apple.js';

const APP = 'capacitor://localhost';
const sha = (text) => createHash('sha256').update(text).digest('base64url');

/* Answers like Supabase Auth does, with people made up for the tests. */
export async function fakeSupabase() {
  const users = new Map();
  const tokens = new Map();
  const codes = new Map();
  const state = { sent: [], removed: [], external: { apple: true, google: true, email: true }, down: false };
  const userFor = (email, provider) => {
    let user = [...users.values()].find((u) => u.email === email);
    if (!user) users.set((user = { id: randomUUID(), email, email_confirmed_at: '2026-01-01', app_metadata: { provider, providers: [] } }).id, user);
    if (!user.app_metadata.providers.includes(provider)) user.app_metadata.providers.push(provider);
    const token = randomUUID();
    tokens.set(token, user);
    return { access_token: token, user };
  };
  const http = createServer(async (req, res) => {
    let raw = '';
    for await (const part of req) raw += part;
    const body = raw ? JSON.parse(raw) : {};
    const url = new URL(req.url, 'http://x');
    const send = (status, data) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    const path = url.pathname.replace('/auth/v1/', '');
    if (state.down) return send(500, {});
    if (!['public', 'private'].includes(req.headers.apikey)) return send(401, {});
    if (path === 'settings') return send(200, { external: state.external });
    if (path === 'otp') {
      if (state.refuse) return send(429, { error_code: state.refuse });
      state.sent.push(body.email);
      state.mail = { email: body.email, provider: 'email', challenge: body.code_challenge, back: url.searchParams.get('redirect_to') };
      codes.set(body.email, '123456');
      return send(200, {});
    }
    if (path === 'verify') {
      if (codes.get(body.email) !== body.token) return send(403, { error_code: 'otp_expired' });
      codes.delete(body.email);
      return send(200, userFor(body.email, 'email'));
    }
    if (path === 'token' && url.searchParams.get('grant_type') === 'pkce') {
      const wait = codes.get(body.auth_code);
      if (!wait || wait.challenge !== sha(body.code_verifier)) return send(400, { error_code: 'bad_code_verifier' });
      codes.delete(body.auth_code);
      return send(200, userFor(wait.email, wait.provider));
    }
    if (path === 'token') return body.id_token === 'from-apple' && body.nonce ? send(200, userFor('hidden@privaterelay.appleid.com', 'apple')) : send(400, { error_code: 'bad_jwt' });
    if (path === 'user') return tokens.has(req.headers.authorization?.slice(7)) ? send(200, tokens.get(req.headers.authorization.slice(7))) : send(401, {});
    if (path === 'logout') return send(200, {});
    if (path.startsWith('admin/users/') && req.method === 'DELETE') {
      if (req.headers.apikey !== 'private') return send(403, {});
      state.removed.push(path.split('/').pop());
      return send(200, {});
    }
    return send(404, {});
  });
  await new Promise((r) => http.listen(0, r));
  /* What the person does on Google's or Apple's page. Returns where the browser goes next. */
  const approve = (address, email) => {
    const url = new URL(address);
    const code = randomUUID();
    codes.set(code, { challenge: url.searchParams.get('code_challenge'), email, provider: url.searchParams.get('provider') });
    return `${url.searchParams.get('redirect_to')}?code=${code}`;
  };
  /* What happens when someone opens the link in the newest email. A link works once, and then its code is used up too. */
  const openLink = () => {
    const { mail } = state;
    if (!codes.delete(mail.email)) return `${mail.back}?error=access_denied&error_code=otp_expired`;
    const code = randomUUID();
    codes.set(code, mail);
    return `${mail.back}?code=${code}`;
  };
  return { ...state, state, users, approve, openLink, url: `http://localhost:${http.address().port}`, close: () => http.close() };
}

async function open(more = {}) {
  const supabase = await fakeSupabase();
  const bank = await makeBank();
  const server = await startServer(0, { bank, world: { bots: false }, shop: { auth: { url: supabase.url, key: 'public', secret: 'private' }, ...more } });
  const base = `http://localhost:${server.port}`;
  /* One browser, or one phone when app is true. */
  const device = (app = false) => {
    const jar = {};
    const d = { jar, token: null };
    const headers = () => (app ? { Origin: APP, ...(d.token && { Authorization: `Bearer ${d.token}` }) } : { Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') });
    const keep = (answer) => answer.headers.getSetCookie().forEach((line) => {
      const [, name, value, age] = line.match(/^(\w+)=([^;]*);.*Max-Age=(\d+)/);
      if (Number(age)) jar[name] = value;
      else delete jar[name];
    });
    d.call = async (name, body = {}, extra = {}) => {
      const answer = await fetch(`${base}/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers(), ...extra }, body: JSON.stringify(body) });
      keep(answer);
      const data = await answer.json();
      if (data.token) d.token = data.token;
      return { status: answer.status, ...data };
    };
    d.visit = async (address) => {
      const answer = await fetch(address, { headers: headers(), redirect: 'manual' });
      keep(answer);
      return new URL(answer.headers.get('location'));
    };
    d.web = async (provider, email) => {
      const { url } = await d.call('oauth', { provider });
      return (await d.visit(supabase.approve(url, email))).searchParams;
    };
    d.mail = async (email, code = '123456') => d.call('verify', { flow: (await d.call('email', { email })).flow, code });
    return d;
  };
  return { supabase, bank, server, base, device, close: () => { server.close(); supabase.close(); } };
}

test('a guest gets an account at once, and the browser only holds a hidden cookie', async () => {
  const s = await open();
  const d = s.device();
  const first = await d.call('me');
  assert.deepEqual([first.none, first.auth], [true, ['apple', 'google', 'email']]);
  const guest = await d.call('guest', { name: 'Ana<b>' });
  assert.deepEqual([guest.coins, guest.name, guest.links, guest.token], [500, 'Anab', [], undefined]);
  assert.match(d.jar.beamduel_session, /^bds_/);
  assert.equal((await d.call('me')).player, guest.player);
  assert.equal((await d.call('guest')).player, guest.player);
  assert.notEqual((await s.device().call('guest')).player, guest.player);
  assert.equal((await d.call('me', {}, { Origin: 'https://evil.example' })).status, 403);
  s.close();
});

test('a guest who signs in keeps everything, and finds it on another device', async () => {
  const s = await open();
  const web = s.device();
  const guest = await web.call('guest');
  await web.call('buy', { kind: 'skin', id: 'steel' });
  assert.equal((await web.web('google', 'ana@example.com')).get('signed'), 'linked');
  const now = await web.call('me');
  assert.deepEqual([now.player, now.coins, now.owned], [guest.player, 250, ['skin:steel']]);
  assert.deepEqual([now.links[0].providers, now.links[0].hint], [['google'], 'a•••@example.com']);
  const phone = s.device(true);
  assert.equal((await phone.mail('ana@example.com')).player, guest.player);
  assert.match(phone.token, /^bds_/);
  assert.deepEqual((await phone.call('me')).links[0].providers, ['google', 'email']);
  assert.equal((await phone.call('me')).links.length, 1);
  /* More ways to sign in join the same account. */
  const { flow } = await phone.call('nonce');
  const apple = await phone.call('apple', { flow, idToken: 'from-apple' });
  assert.deepEqual([apple.how, apple.player, apple.links.length], ['linked', guest.player, 2]);
  const again = await phone.call('apple', { flow, idToken: 'from-apple' });
  assert.equal(again.status, 410);
  assert.equal((await s.bank.store.history((await s.bank.open(phone.token)).id, 50)).filter((l) => l.kind === 'welcome').length, 1);
  s.close();
});

test('two accounts are never mixed: the player chooses, and the guest can be found again', async () => {
  const s = await open();
  const old = s.device();
  const first = await old.mail('ben@example.com');
  assert.equal(first.how, 'new');
  const d = s.device();
  const guest = await d.call('guest');
  await d.call('bonus');
  const clash = await d.mail('ben@example.com');
  assert.deepEqual([clash.how, clash.theirs.coins, clash.mine.coins], ['clash', 500, 550]);
  assert.equal((await d.call('me')).player, guest.player);
  assert.equal((await s.device().call('choose', { flow: clash.flow.split('.')[0], use: 'theirs' })).status, 410);
  const switched = await d.call('choose', { flow: clash.flow, use: 'theirs' });
  assert.deepEqual([switched.player, switched.coins], [first.player, 500]);
  assert.equal((await s.device().call('recover', { key: switched.left })).player, guest.player);
  /* The same on the website, where the answer comes back through the address. */
  const e = s.device();
  const other = await e.call('guest');
  const back = await e.web('google', 'ben@example.com');
  assert.equal(back.get('signed'), 'clash');
  assert.equal((await e.call('choose', { flow: back.get('flow'), peek: true })).theirs.player, first.player);
  assert.equal((await e.call('choose', { flow: back.get('flow'), use: 'mine' })).player, other.player);
  /* A sign-in that belongs to someone else can't be added to an account that has its own. */
  const f = s.device();
  await f.mail('cat@example.com');
  assert.equal((await f.web('google', 'ben@example.com')).get('signed'), 'taken');
  s.close();
});

test('sign-ins only finish where they started, once', async () => {
  const s = await open();
  const [mine, theirs] = [s.device(), s.device()];
  const { url } = await mine.call('oauth', { provider: 'google' });
  const back = s.supabase.approve(url, 'dan@example.com');
  assert.equal((await theirs.visit(back)).searchParams.get('signed'), 'late');
  assert.equal((await mine.visit(back)).searchParams.get('signed'), 'new');
  assert.equal((await mine.visit(back)).searchParams.get('signed'), 'late');
  /* The app opens a browser sheet, so it proves itself with a secret it made up. */
  const phone = s.device(true);
  const proof = 'a'.repeat(43);
  const start = await phone.call('oauth', { provider: 'google', native: true, proof: sha(proof) });
  const sheet = await s.device().visit(s.supabase.approve(start.url, 'eve@example.com'));
  assert.equal(sheet.protocol, 'beamduel:');
  const ticket = { flow: sheet.searchParams.get('flow'), ticket: sheet.searchParams.get('ticket') };
  assert.equal((await s.device(true).call('ticket', { ...ticket, proof: 'b' })).status, 410);
  assert.equal((await phone.call('ticket', { ...ticket, proof })).how, 'new');
  assert.equal((await phone.call('ticket', { ...ticket, proof })).status, 410);
  const no = await mine.call('oauth', { provider: 'apple' });
  assert.equal((await mine.visit(`${new URL(no.url).searchParams.get('redirect_to')}?error=access_denied`)).searchParams.get('signed'), 'no');
  s.close();
});

test('wrong codes and too many tries are stopped', async () => {
  const s = await open();
  const d = s.device();
  assert.equal((await d.call('email', { email: 'nope' })).status, 400);
  const { flow } = await d.call('email', { email: 'fay@example.com' });
  for (let i = 0; i < 6; i += 1) assert.equal((await d.call('verify', { flow, code: '000000' })).status, 400);
  assert.equal((await d.call('verify', { flow, code: '123456' })).status, 429);
  assert.equal((await d.call('verify', { flow, code: '123456' })).status, 410);
  const all = [];
  for (let i = 0; i < 7; i += 1) all.push((await d.call('email', { email: 'fay@example.com' })).status);
  assert.equal(all.at(-1), 429);
  s.supabase.state.external.google = false;
  s.server.close();
  s.supabase.close();
});

test('without Supabase nobody can sign in, but guests can play', async () => {
  const s = await open({ auth: {} });
  const d = s.device();
  assert.deepEqual((await d.call('me')).auth, []);
  assert.equal((await d.call('oauth', { provider: 'google' })).status, 503);
  assert.equal((await d.call('email', { email: 'a@example.com' })).status, 503);
  assert.equal((await d.call('guest')).coins, 500);
  s.close();
});

test('old wallet codes become accounts, and signing out everywhere ends them', async () => {
  const s = await open();
  const { key, wallet } = await s.bank.create();
  const old = s.device();
  old.jar.beamduel = key;
  const me = await old.call('me');
  assert.equal(me.player, wallet.player);
  assert.match(old.jar.beamduel_session, /^bds_/);
  assert.equal(old.jar.beamduel, undefined);
  assert.equal((await s.device().call('recover', { key })).player, wallet.player);
  const { code } = await old.call('code');
  const friend = s.device();
  assert.equal((await friend.call('recover', { key: code })).player, wallet.player);
  await old.call('others');
  assert.equal((await friend.call('me')).none, true);
  for (const k of [key, code, newKey()]) assert.equal((await s.device().call('recover', { key: k })).status, 404);
  assert.equal((await old.call('me')).player, wallet.player);
  await old.call('out');
  assert.equal((await old.call('me')).none, true);
  s.close();
});

test('players can save what they wear and how they play, but only what they own', async () => {
  const s = await open();
  const d = s.device();
  await d.call('guest');
  const after = await d.call('save', { name: ' Zoë 7!! ', outfit: 'glitch', finish: 'steel', loadout: ['saturn', 'carbine'], prefs: { fov: 90, look: 'x', hack: 5, volume: 9999 }, coins: 1e6, owned: ['outfit:glitch'], xp: 1e6 });
  assert.deepEqual([after.name, after.outfit, after.finish, after.loadout, after.prefs, after.coins, after.owned, after.xp], ['Zoë 7', 'astro', 'bone', ['carbine', 'pulse', 'ripper'], { fov: 90, volume: 200 }, 500, [], 0]);
  assert.equal((await d.call('save', { name: '<>' })).status, 400);
  const { list } = await d.call('history');
  assert.deepEqual(list.map((l) => [l.kind, l.coins]), [['welcome', 500]]);
  for (const name of ['earn', 'credit', 'play', 'show', 'toString']) assert.equal((await d.call(name)).status, 404);
  s.close();
});

test('the last way to sign in can not be removed', async () => {
  const s = await open();
  const d = s.device();
  const { links } = await d.mail('gil@example.com');
  assert.equal((await d.call('unlink', { id: links[0].id })).status, 409);
  const { flow } = await d.call('nonce');
  await d.call('apple', { flow, idToken: 'from-apple' });
  assert.equal((await d.call('unlink', { id: links[0].id })).links.length, 1);
  assert.equal((await d.call('unlink', { id: 'nope' })).status, 409);
  assert.equal((await s.device().mail('gil@example.com')).how, 'new');
  s.close();
});

test('deleting an account removes the person, and keeps only nameless purchases', async () => {
  const s = await open();
  const d = s.device();
  await d.mail('hal@example.com');
  await d.call('save', { name: 'Hal' });
  const { id } = await s.bank.open(d.jar.beamduel_session);
  await s.bank.credit('cs_test_1', id, 'small', 'pi_1');
  assert.equal((await d.call('delete')).status, 400);
  s.supabase.state.down = true;
  assert.equal((await d.call('delete', { confirm: 'DELETE' })).status, 502);
  assert.equal((await d.call('me')).name, 'Hal');
  s.supabase.state.down = false;
  assert.equal((await d.call('delete', { confirm: 'DELETE' })).gone, true);
  assert.equal(s.supabase.state.removed.length, 1);
  assert.equal((await d.call('me')).none, true);
  assert.equal(await s.bank.store.find(id), null);
  assert.deepEqual((await s.bank.store.history(id, 10)).map((l) => l.kind), ['buy']);
  assert.deepEqual(await s.bank.store.identities(id), []);
  assert.equal((await s.device().mail('hal@example.com')).how, 'new');
  s.close();
});

test('the game knows a player by the cookie, but not from other websites', async () => {
  const s = await open();
  const d = s.device();
  const me = await d.call('guest');
  const join = async (origin) => {
    const ws = new WebSocket(`ws://localhost:${s.server.port}/ws`, { headers: { Cookie: `beamduel_session=${d.jar.beamduel_session}`, Origin: origin } });
    await new Promise((r) => ws.on('open', r));
    ws.send(JSON.stringify({ t: 'world', how: 'create', map: 'arena', name: 'A' }));
    await new Promise((r) => ws.once('message', r));
    const member = [...s.server.worlds.values()].at(-1).people[0];
    ws.terminate();
    return member.purse;
  };
  assert.equal((await s.bank.store.find(await join(s.base))).player, me.player);
  assert.equal(await join('https://evil.example'), null);
  s.close();
});

/* App Store purchases, signed with test certificates that look like Apple's. */
function receipt(body, { key = APPLE.key, chain = APPLE.chain } = {}) {
  const part = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
  const text = `${part({ alg: 'ES256', x5c: chain })}.${part(body)}`;
  return `${text}.${sign('sha256', Buffer.from(text), { key: createPrivateKey(key), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

test('App Store coins count once, only with a real signature, and only for the buyer', async () => {
  const s = await open({ appStore: true, appleRoot: APPLE.root });
  const [phone, other] = [s.device(true), s.device(true)];
  await phone.call('guest');
  await other.call('guest');
  const { buyer, selling, products } = await phone.call('me');
  const { id } = await s.bank.open(phone.token);
  assert.deepEqual([buyer, selling, products.huge], [appAccount(id), 'apple', 'com.abdalqasha.beamduel.coins.huge']);
  assert.match(buyer, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-8[\da-f]{3}-[\da-f]{12}$/);
  const deal = { bundleId: 'com.abdalqasha.beamduel', productId: products.medium, transactionId: '2000000123', environment: 'Production', quantity: 1, appAccountToken: buyer, signedDate: Date.now() };
  const good = receipt(deal);
  const both = await Promise.all([phone.call('appbuy', { receipt: good }), phone.call('appbuy', { receipt: good })]);
  assert.deepEqual(both.map((r) => r.added).sort((a, b) => a - b), [0, 1400]);
  assert.equal((await phone.call('me')).coins, 1900);
  assert.equal((await other.call('appbuy', { receipt: good })).status, 409);
  const [h, , sig] = good.split('.');
  const forged = `${h}.${Buffer.from(JSON.stringify({ ...deal, transactionId: '9' })).toString('base64url')}.${sig}`;
  for (const bad of [forged, 'x', '', receipt({ ...deal, transactionId: '10', bundleId: 'com.other' }), receipt({ ...deal, transactionId: '11', productId: 'free' }), receipt({ ...deal, transactionId: '12', environment: 'Xcode' }), receipt({ ...deal, transactionId: '13' }, APPLE.plain)]) assert.equal((await phone.call('appbuy', { receipt: bad })).status, 400);
  assert.equal(signedByApple(good), null);
  assert.equal((await phone.call('appbuy', { receipt: receipt({ ...deal, transactionId: '14', revocationDate: Date.now() }) })).added, 0);
  const back = receipt({ notificationType: 'REFUND', signedDate: Date.now(), data: { bundleId: deal.bundleId, signedTransactionInfo: receipt(deal) } });
  for (let i = 0; i < 2; i += 1) assert.equal((await phone.call('appstore', { signedPayload: back })).received, true);
  assert.equal((await phone.call('appstore', { signedPayload: forged })).status, 400);
  assert.equal((await phone.call('me')).coins, 500);
  assert.equal((await phone.call('checkout', { pack: 'small', adult: true })).status, 403);
  assert.equal((await s.device().call('guest')).selling, false);
  s.close();
  const off = await open();
  const quiet = off.device(true);
  assert.equal((await quiet.call('guest')).selling, false);
  assert.equal((await quiet.call('appbuy', { receipt: good })).status, 503);
  off.close();
});

test('wallets from before accounts keep every coin after the update', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const { default: pg } = await import('pg');
  const { openBank, MIGRATIONS } = await import('./bank.js');
  const schema = `old${Date.now().toString(36)}`;
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, options: `-c search_path=${schema}` });
  await pool.query(`create schema ${schema}`);
  await pool.query(MIGRATIONS[0]);
  const key = newKey();
  await pool.query("insert into wallets (id, coins, owned, xp, streak, bonus_day) values ($1, 730, '{outfit:king,outfit:glitch,skin:gold}', 900, 3, '2026-12-28')", [idOf(key)]);
  await pool.query("insert into ledger (id, wallet, kind, coins, ref) values ('cs_1', $1, 'buy', 500, 'pi_1')", [idOf(key)]);
  const [bank] = await Promise.all([openBank({ pool }), openBank({ pool })]);
  const w = await bank.open(key);
  assert.deepEqual([w.coins, w.owned, w.xp, w.streak, w.paid_level], [2230, ['outfit:glitch', 'skin:gold'], 900, 3, 4]);
  assert.equal((await bank.store.history(w.id, 50)).reduce((sum, l) => sum + l.coins, 0), 2230);
  await openBank({ pool });
  assert.equal((await bank.open(key)).coins, 2230);
  await pool.end();
});

test('a wrong database address is explained without showing the password', () => {
  const fail = (code, message = code) => Object.assign(new Error(message), { code });
  const direct = 'postgresql://postgres:secret@db.abc.supabase.co:5432/postgres';
  const pooler = 'postgresql://postgres.abc:secret@aws-1-us-east-1.pooler.supabase.com:5432/postgres';
  assert.match(databaseHelp(fail('ENETUNREACH'), direct), /Session pooler/);
  assert.match(databaseHelp(fail('28P01'), pooler), /password/);
  assert.match(databaseHelp(fail('XX000', 'Tenant or user not found'), pooler), /postgres\.YOUR-PROJECT/);
  assert.match(databaseHelp(fail('SELF_SIGNED_CERT_IN_CHAIN', 'self-signed certificate in certificate chain'), pooler), /DATABASE_CA/);
  for (const code of ['ENETUNREACH', '28P01', 'ECONNREFUSED']) for (const url of [direct, pooler]) assert.doesNotMatch(databaseHelp(fail(code), url), /secret/);
});

test('the link in the email signs in, but only in the browser that asked for it', async (t) => {
  const s = await open();
  t.after(s.close);
  const signed = async (d) => (await d.visit(s.supabase.openLink())).searchParams.get('signed');
  const ann = s.device();
  const guest = await ann.call('guest');
  const { flow } = await ann.call('email', { email: 'ann@example.com' });
  assert.equal(await signed(ann), 'linked');
  const me = await ann.call('me');
  assert.deepEqual([me.player, me.coins, me.links.length], [guest.player, 500, 1]);
  assert.equal((await ann.call('verify', { flow, code: '123456' })).status, 410);

  const again = s.device();
  await again.call('email', { email: 'ann@example.com' });
  assert.equal(await signed(again), 'in');
  assert.equal((await again.call('me')).player, guest.player);

  /* Someone types a stranger's address, and the stranger opens the link. Neither of them gets signed in. */
  const thief = s.device();
  const ownBrowser = s.device();
  await thief.call('email', { email: 'ann@example.com' });
  assert.equal(await signed(ownBrowser), 'elsewhere');
  assert.equal((await thief.call('me')).none, true);
  assert.equal((await ownBrowser.call('me')).none, true);

  const late = s.device();
  await late.call('email', { email: 'bob@example.com' });
  s.supabase.openLink();
  assert.equal(await signed(late), 'old');

  /* The app can't open a link, so it only asks for a code. */
  const phone = s.device(true);
  const sent = await phone.call('email', { email: 'cat@example.com' });
  assert.deepEqual([s.supabase.state.mail.back, s.supabase.state.mail.challenge], [null, undefined]);
  assert.equal((await phone.call('verify', { flow: sent.flow, code: '123456' })).how, 'new');

  s.supabase.state.refuse = 'over_email_send_rate_limit';
  assert.match((await late.call('email', { email: 'bob@example.com' })).error, /in an hour/);
});
