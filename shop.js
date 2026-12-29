import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { cleanKey, idOf, today } from './bank.js';
import { EARN, PACKS } from './public/js/rules.js';

const APP = 'capacitor://localhost';
const COOKIE = 'beamduel';

const readBody = (req, limit = 262144) => new Promise((resolve, reject) => {
  const parts = [];
  let size = 0;
  req.on('data', (part) => {
    size += part.length;
    if (size > limit) {
      reject(Object.assign(new Error('Too much data.'), { status: 413 }));
      req.destroy();
    } else parts.push(part);
  });
  req.on('end', () => resolve(Buffer.concat(parts)));
  req.on('error', reject);
});
const stop = (status, message) => Object.assign(new Error(message), { status, shown: true });

export function signedByStripe(body, header, secret, now = Date.now()) {
  const fields = String(header ?? '').split(',').map((f) => f.split('='));
  const time = Number(fields.find(([k]) => k === 't')?.[1]);
  if (!secret || !time || Math.abs(now / 1000 - time) > 300) return false;
  const wanted = createHmac('sha256', secret).update(`${time}.`).update(body).digest();
  return fields.filter(([k]) => k === 'v1').some(([, value]) => {
    const given = Buffer.from(value ?? '', 'hex');
    return given.length === wanted.length && timingSafeEqual(given, wanted);
  });
}

export function makeShop(bank, { stripeKey = '', hookSecret = '', address = '', stripeApi = 'https://api.stripe.com' } = {}) {
  const live = /^(sk|rk)_live_/.test(stripeKey);
  const selling = /^(sk|rk)_(live|test)_/.test(stripeKey) && ((bank.safe && !!hookSecret) || !live);
  const visits = new Map();
  const sweep = setInterval(() => visits.clear(), 3600e3);
  sweep.unref();

  const limit = (req, name, most) => {
    const who = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0].trim();
    const count = (visits.get(`${name}:${who}`) ?? 0) + 1;
    visits.set(`${name}:${who}`, count);
    if (count > most) throw stop(429, 'Too many tries. Wait a while, then try again.');
  };

  const stripe = async (path, fields, once) => {
    const answer = await fetch(`${stripeApi}/v1/${path}`, {
      method: fields ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${stripeKey}`, ...(fields && { 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': once }) },
      body: fields && new URLSearchParams(fields).toString(),
      signal: AbortSignal.timeout(15000),
    });
    const data = await answer.json();
    if (!answer.ok) {
      console.error('Stripe refused:', data.error?.type, data.error?.code ?? '', data.error?.message ?? '');
      throw stop(502, 'The payment page did not open. Try again in a moment.');
    }
    return data;
  };

  const show = (wallet) => ({
    coins: wallet.coins, xp: wallet.xp ?? 0, owned: wallet.owned, streak: wallet.bonus_day && wallet.bonus_day >= today(Date.now() - 864e5) ? wallet.streak : 0,
    bonusReady: wallet.bonus_day !== today(), leftToday: EARN.dailyCap - (wallet.earned_day === today() ? wallet.earned : 0),
    selling, test: !live, saved: bank.safe,
  });

  const settle = async (session) => {
    if (session.metadata?.game !== 'beam-duel' || session.payment_status !== 'paid' || !!session.livemode !== live) return null;
    return bank.credit(session.id, session.metadata.wallet, session.metadata.pack, String(session.payment_intent ?? session.id));
  };

  const hook = async (req) => {
    const body = await readBody(req);
    if (!signedByStripe(body, req.headers['stripe-signature'], hookSecret)) throw stop(400, 'Bad signature.');
    const { type, data } = JSON.parse(body);
    if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') await settle(data.object);
    else if (type === 'charge.refunded' && data.object.refunded) await bank.takeBack(String(data.object.payment_intent));
    else if (type === 'charge.dispute.created') await bank.takeBack(String(data.object.payment_intent));
    return { received: true };
  };

  const home = (req) => (address || `http://${req.headers.host}`).replace(/\/$/, '');
  const cookieKey = (req) => cleanKey(String(req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1));

  const actions = {
    wallet: async ({ req, key, wallet, remember }) => {
      if (wallet) {
        remember(key);
        return { key, ...show(wallet) };
      }
      limit(req, 'new', 30);
      const made = await bank.create();
      remember(made.key);
      return { key: made.key, fresh: true, ...show(made.wallet) };
    },
    recover: async ({ req, body, remember }) => {
      limit(req, 'recover', 40);
      const key = cleanKey(body.key);
      const wallet = key && await bank.open(key);
      if (!wallet) throw stop(404, 'No wallet has that code. Check every letter.');
      remember(key);
      return { key, ...show(wallet) };
    },
    bonus: async ({ id, wallet }) => {
      const after = await bank.bonus(id);
      return { ...show(after ?? wallet), added: after?.extra ?? 0 };
    },
    buy: async ({ id, wallet, body }) => {
      const after = await bank.buy(id, body.kind, body.id);
      if (!after && !wallet.owned.includes(`${body.kind}:${body.id}`)) throw stop(409, 'You don’t have enough coins for that.');
      return show(after ?? wallet);
    },
    checkout: async ({ req, id, body }) => {
      if (!selling) throw stop(503, 'Coins are not for sale yet.');
      if (req.headers.origin === APP) throw stop(403, 'Coins are not for sale in the app.');
      if (body.adult !== true) throw stop(400, 'Please confirm that you may buy this.');
      if (typeof body.pack !== 'string' || !Object.hasOwn(PACKS, body.pack)) throw stop(400, 'That pack doesn’t exist.');
      limit(req, 'checkout', 40);
      const pack = PACKS[body.pack];
      const session = await stripe('checkout/sessions', {
        mode: 'payment', 'payment_method_types[0]': 'card', client_reference_id: id,
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(pack.cents),
        'line_items[0][price_data][product_data][name]': `${pack.coins} Beam Duel coins`,
        'metadata[game]': 'beam-duel', 'metadata[wallet]': id, 'metadata[pack]': body.pack,
        success_url: `${home(req)}/?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${home(req)}/?paid=no`,
      }, randomUUID());
      return { url: session.url, session: session.id };
    },
    settle: async ({ id, body }) => {
      if (!/^cs_(test|live)_\w{10,200}$/.test(body.session ?? '') || !selling) throw stop(400, 'That payment was not found.');
      const session = await stripe(`checkout/sessions/${body.session}`);
      if (session.metadata?.wallet !== id) throw stop(404, 'That payment was not found.');
      const added = await settle(session);
      return { ...show(await bank.store.find(id)), paid: session.payment_status === 'paid', open: session.status === 'open', added: added ? PACKS[session.metadata.pack].coins : 0 };
    },
  };

  const answer = async (req, res, path) => {
    const secure = home(req).startsWith('https');
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (req.headers.origin === APP) Object.assign(headers, { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' });
    const reply = (status, data) => res.writeHead(status, headers).end(data ? JSON.stringify(data) : '');
    const name = path.slice('/api/'.length);
    try {
      if (req.method === 'OPTIONS') return reply(204);
      if (req.method !== 'POST') throw stop(405, 'Use POST.');
      if (name === 'stripe') return reply(200, await hook(req));
      if (!Object.hasOwn(actions, name)) throw stop(404, 'Not found.');
      if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw stop(415, 'Send JSON.');
      const body = JSON.parse((await readBody(req, 4096)).toString() || '{}') ?? {};
      const key = cleanKey(String(req.headers.authorization ?? '').replace(/^Bearer /, '')) ?? cookieKey(req);
      const wallet = key ? await bank.open(key) : null;
      if (!wallet && !['wallet', 'recover'].includes(name)) throw stop(401, 'Your wallet was not found.');
      const remember = (value) => { headers['Set-Cookie'] = `${COOKIE}=${value}; Path=/api; Max-Age=34560000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`; };
      return reply(200, await actions[name]({ req, body, key, wallet, id: key && idOf(key), remember }));
    } catch (error) {
      if (!error.shown && !(error instanceof SyntaxError)) console.error('Shop error:', error.message);
      return reply(error.status ?? (error instanceof SyntaxError ? 400 : 500), { error: error.shown ? error.message : 'Something went wrong. Try again in a moment.' });
    }
  };
  return { answer, selling, live, close: () => clearInterval(sweep) };
}
