import { createHash, createHmac, createPublicKey, randomUUID, timingSafeEqual, verify, X509Certificate } from 'node:crypto';
import { PACKS } from './public/js/rules.js';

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

/* Apple Root CA - G3, the start of every App Store signature. */
const APPLE_ROOT = '63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179';
/* Marks that only Apple's App Store certificates carry: one for the middle certificate, one for the one that signs. */
const MIDDLE = Buffer.from('060a2a864886f76364060201', 'hex');
const SIGNER = Buffer.from('060a2a864886f76364060b01', 'hex');

/* Reads something the App Store signed. Returns null if the signature, the certificates or the dates don't hold up. */
export function signedByApple(text, { root = APPLE_ROOT, now = Date.now() } = {}) {
  try {
    const parts = String(text).split('.');
    if (parts.length !== 3) return null;
    const read = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());
    const head = read(parts[0]);
    if (head.alg !== 'ES256' || head.x5c?.length !== 3) return null;
    const [leaf, middle, top] = head.x5c.map((c) => new X509Certificate(Buffer.from(c, 'base64')));
    if (createHash('sha256').update(top.raw).digest('hex').toUpperCase() !== root) return null;
    const body = read(parts[1]);
    const when = Math.min(now, Number(body.signedDate) || now);
    if (![leaf, middle, top].every((c) => Date.parse(c.validFrom) <= when && when <= Date.parse(c.validTo))) return null;
    if (!middle.ca || !leaf.checkIssued(middle) || !middle.checkIssued(top) || !leaf.verify(middle.publicKey) || !middle.verify(top.publicKey)) return null;
    if (!middle.raw.includes(MIDDLE) || !leaf.raw.includes(SIGNER)) return null;
    const good = verify('sha256', Buffer.from(`${parts[0]}.${parts[1]}`), { key: createPublicKey(leaf.publicKey.export({ type: 'spki', format: 'pem' })), dsaEncoding: 'ieee-p1363' }, Buffer.from(parts[2], 'base64url'));
    return good ? body : null;
  } catch {
    return null;
  }
}

/* The App Store wants a UUID to mark who bought something. This makes the same one from the same account every time. */
export function appAccount(id) {
  const h = createHash('sha256').update(`apple:${id}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function makeShop(bank, { stripeKey = '', hookSecret = '', stripeApi = 'https://api.stripe.com', appStore = false, bundle = 'com.abdalqasha.beamduel', appleRoot } = {}) {
  const live = /^(sk|rk)_live_/.test(stripeKey);
  const selling = /^(sk|rk)_(live|test)_/.test(stripeKey) && ((bank.safe && !!hookSecret) || !live);
  const products = Object.fromEntries(Object.keys(PACKS).map((id) => [`${bundle}.coins.${id}`, id]));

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

  const settle = async (session) => {
    if (session.metadata?.game !== 'beam-duel' || session.payment_status !== 'paid' || !!session.livemode !== live) return null;
    return bank.credit(session.id, session.metadata.wallet, session.metadata.pack, String(session.payment_intent ?? session.id));
  };

  /* A purchase from the App Store. Reviewers and testers buy in Apple's sandbox, which is signed the same way, so those count too. */
  const fromApple = async (text, only) => {
    const deal = signedByApple(text, { root: appleRoot });
    if (!deal || deal.bundleId !== bundle || !Object.hasOwn(products, deal.productId) || !['Production', 'Sandbox'].includes(deal.environment)) throw stop(400, 'The App Store receipt could not be checked.');
    if (deal.revocationDate) return { deal, wallet: null };
    if (only && String(deal.appAccountToken).toLowerCase() !== appAccount(only)) throw stop(409, 'This purchase belongs to another player account. Sign in to that one to get the coins.');
    const count = Math.max(1, Math.min(10, Number(deal.quantity) || 1));
    let wallet = null;
    for (let i = 0; i < count; i += 1) wallet = await bank.credit(`apple:${deal.environment === 'Production' ? '' : 'test:'}${deal.transactionId}${i ? `:${i}` : ''}`, only, products[deal.productId], `apple:${deal.transactionId}${i ? `:${i}` : ''}`) ?? wallet;
    return { deal, wallet, count };
  };

  const hooks = {
    stripe: async (body, headers) => {
      if (!signedByStripe(body, headers['stripe-signature'], hookSecret)) throw stop(400, 'Bad signature.');
      const { type, data } = JSON.parse(body);
      if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') await settle(data.object);
      else if (type === 'charge.refunded' && data.object.refunded) await bank.takeBack(String(data.object.payment_intent));
      else if (type === 'charge.dispute.created') await bank.takeBack(String(data.object.payment_intent));
      return { received: true };
    },
    /* App Store Server Notifications, version 2. Only refunds change anything here. */
    appstore: async (body) => {
      const note = signedByApple(JSON.parse(body).signedPayload, { root: appleRoot });
      if (!note || note.data?.bundleId !== bundle) throw stop(400, 'Bad signature.');
      if (!['REFUND', 'REVOKE'].includes(note.notificationType)) return { received: true };
      const deal = signedByApple(note.data.signedTransactionInfo, { root: appleRoot });
      if (!deal || deal.bundleId !== bundle) throw stop(400, 'Bad signature.');
      for (let i = 0; i < Math.max(1, Math.min(10, Number(deal.quantity) || 1)); i += 1) await bank.takeBack(`apple:${deal.transactionId}${i ? `:${i}` : ''}`);
      return { received: true };
    },
  };

  const signed = {
    checkout: async (at) => {
      if (at.app) throw stop(403, 'Buy coins with the App Store in the app.');
      if (!selling) throw stop(503, 'Coins are not for sale yet.');
      if (at.body.adult !== true) throw stop(400, 'Please confirm that you may buy this.');
      if (typeof at.body.pack !== 'string' || !Object.hasOwn(PACKS, at.body.pack)) throw stop(400, 'That pack doesn’t exist.');
      at.limit('checkout', 40);
      const pack = PACKS[at.body.pack];
      const { id } = at.wallet;
      const session = await stripe('checkout/sessions', {
        mode: 'payment', 'payment_method_types[0]': 'card', client_reference_id: id,
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(pack.cents),
        'line_items[0][price_data][product_data][name]': `${pack.coins} Beam Duel coins`,
        'metadata[game]': 'beam-duel', 'metadata[wallet]': id, 'metadata[pack]': at.body.pack,
        success_url: `${at.home}/?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${at.home}/?paid=no`,
      }, randomUUID());
      return { url: session.url, session: session.id };
    },
    settle: async (at) => {
      if (!/^cs_(test|live)_\w{10,200}$/.test(at.body.session ?? '') || !selling) throw stop(400, 'That payment was not found.');
      const session = await stripe(`checkout/sessions/${at.body.session}`);
      if (session.metadata?.wallet !== at.wallet.id) throw stop(404, 'That payment was not found.');
      const added = await settle(session);
      const paid = session.payment_status === 'paid';
      /* The message from Stripe often gets here first. added still says what was bought, so the player sees it either way. */
      return { ...at.show(await bank.store.find(at.wallet.id)), paid, open: session.status === 'open', added: added ? PACKS[session.metadata.pack].coins : 0, bought: paid ? PACKS[session.metadata.pack]?.coins : 0 };
    },
    appbuy: async (at) => {
      if (!appStore) throw stop(503, 'Coins are not for sale in the app yet.');
      at.limit('appbuy', 120);
      const { deal, wallet, count } = await fromApple(at.body.receipt, at.wallet.id);
      return { ...at.show(wallet ?? await bank.store.find(at.wallet.id)), transaction: String(deal.transactionId), added: wallet ? PACKS[products[deal.productId]].coins * count : 0 };
    },
  };
  /* What the client may offer. The phone app only ever sees the App Store. */
  const offer = (app, wallet) => (app
    ? { selling: appStore ? 'apple' : false, test: false, ...(appStore && wallet && { buyer: appAccount(wallet.id), products: Object.fromEntries(Object.entries(products).map(([k, v]) => [v, k])) }) }
    : { selling, test: !live });
  return { signed, hooks, offer, selling, live };
}
