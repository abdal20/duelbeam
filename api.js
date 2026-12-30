import { makeAccounts } from './accounts.js';
import { makeShop } from './shop.js';
import { cleanKey } from './bank.js';

export const APP = 'capacitor://localhost';
const SESSION = 'beamduel_session';
const BIND = 'beamduel_signin';
const OLD = 'beamduel';
const stop = (status, message) => Object.assign(new Error(message), { status, shown: true });

const readBody = (req, limit = 262144) => new Promise((resolve, reject) => {
  const parts = [];
  let size = 0;
  req.on('data', (part) => {
    size += part.length;
    if (size > limit) {
      reject(stop(413, 'Too much data.'));
      req.destroy();
    } else parts.push(part);
  });
  req.on('end', () => resolve(Buffer.concat(parts)));
  req.on('error', reject);
});

export function cookiesOf(req) {
  const out = {};
  for (const part of String(req.headers.cookie ?? '').split(/;\s*/)) {
    const cut = part.indexOf('=');
    if (cut > 0) out[part.slice(0, cut)] = part.slice(cut + 1);
  }
  return out;
}
const hostOf = (origin) => { try { return new URL(origin).host; } catch { return null; } };
/* True when a page of this game, or the app, made the request. */
export const ownPage = (req) => !req.headers.origin || req.headers.origin === APP || hostOf(req.headers.origin) === req.headers.host;
/* What someone sent to show who they are. Browsers use a cookie that scripts can't read, the app sends a header. */
export function credentialOf(req) {
  const given = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
  const cookies = cookiesOf(req);
  return [given, ...(ownPage(req) ? [cookies[SESSION], cookies[OLD]] : [])].filter(Boolean);
}

export function makeApi(bank, { address = '', proxy = false, auth, ...money } = {}) {
  const shop = makeShop(bank, money);
  const accounts = makeAccounts(bank, { auth });
  const visits = new Map();
  const sweep = setInterval(() => { for (const [k, v] of visits) if (v.until < Date.now()) visits.delete(k); }, 60e3);
  sweep.unref();

  /* Behind Render and Cloudflare the real address is in this header, which visitors can't fake there. */
  const whoIs = (req) => (proxy && (req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim())) || req.socket.remoteAddress;
  const limiter = (req) => (name, most, ms = 3600e3, alone = false) => {
    const key = alone ? name : `${name}:${whoIs(req)}`;
    let visit = visits.get(key);
    if (!visit || visit.until < Date.now()) visits.set(key, visit = { count: 0, until: Date.now() + ms });
    visit.count += 1;
    if (visit.count > most) throw stop(429, 'Too many tries. Wait a while, then try again.');
  };
  const home = (req) => (address || `http://${req.headers.host}`).replace(/\/$/, '');

  /* The first version of the shop. Phones that still have the old app keep working with it. */
  const old = {
    wallet: async (at) => {
      if (at.wallet) return { ...(at.key && { key: at.key }), ...at.show(at.wallet) };
      at.limit('new', 30);
      const made = await bank.create();
      at.keep(made.key);
      return { key: made.key, fresh: true, ...at.show(made.wallet) };
    },
  };

  const answer = async (req, res, path) => {
    const secure = home(req).startsWith('https');
    const cookies = [];
    const cookie = (name, value, age, where = '/') => cookies.push(`${name}=${value}; Path=${where}; Max-Age=${value ? age : 0}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    const app = req.headers.origin === APP;
    if (app) Object.assign(headers, { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' });
    const reply = (status, data, more) => res.writeHead(status, { ...headers, ...(cookies.length && { 'Set-Cookie': cookies }), ...more }).end(data ? JSON.stringify(data) : '');
    const name = path.slice('/api/'.length);
    const limit = limiter(req);
    const at = {
      req, app, limit, home: home(req), body: {}, wallet: null, token: null, legacy: false, bound: cookiesOf(req)[BIND], device: app ? 'iPhone app' : 'Browser',
      remember: (value) => { if (!app) { cookie(SESSION, value, 34560000); if (cookiesOf(req)[OLD]) cookie(OLD, '', 0, '/api'); } },
      keep: (key) => { if (!app) cookie(OLD, key, 34560000, '/api'); },
      bind: (value) => cookie(BIND, value, 600, '/api'),
    };
    at.show = (w) => ({ ...accounts.show(w), ...shop.offer(app, w) });
    try {
      if (req.method === 'OPTIONS') return reply(204);
      limit('all', 1200, 600e3);
      if (req.method === 'GET' && name.startsWith('auth/callback/')) {
        const to = await accounts.callback(at, name.slice('auth/callback/'.length), new URL(req.url, 'http://x').searchParams);
        if (!to.includes('signed=clash')) cookie(BIND, '', 0, '/api');
        return reply(302, null, { Location: to });
      }
      if (req.method !== 'POST') throw stop(405, 'Use POST.');
      if (Object.hasOwn(shop.hooks, name)) return reply(200, await shop.hooks[name](await readBody(req), req.headers));
      const list = [old, accounts.open, accounts.signed, shop.signed].find((l) => Object.hasOwn(l, name));
      if (!list) throw stop(404, 'Not found.');
      if (!ownPage(req)) throw stop(403, 'This page can’t use the game server.');
      if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw stop(415, 'Send JSON.');
      const body = JSON.parse((await readBody(req, 16384)).toString() || '{}');
      at.body = body && typeof body === 'object' ? body : {};
      for (const given of credentialOf(req)) {
        at.wallet = await bank.open(given);
        if (!at.wallet) continue;
        at.key = cleanKey(given);
        at.legacy = !!at.key;
        at.token = at.key ? null : given;
        break;
      }
      if (!at.wallet && (list === accounts.signed || list === shop.signed)) throw stop(401, 'You are signed out. Sign in again.');
      const out = await list[name](at);
      return reply(200, out.coins !== undefined ? { ...out, ...shop.offer(app, at.wallet?.player === out.player ? at.wallet : null) } : out);
    } catch (error) {
      if (!error.shown && !(error instanceof SyntaxError)) console.error('Server error:', name, error.message);
      return reply(error.status ?? (error instanceof SyntaxError ? 400 : 500), { error: error.shown ? error.message : 'Something went wrong. Try again in a moment.' });
    }
  };
  return { answer, accounts, shop, close: () => clearInterval(sweep) };
}
