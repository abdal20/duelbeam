import { randomBytes } from 'node:crypto';
import { Identity, sha } from './identity.js';
import { cleanKey } from './bank.js';
import { rewardsOf } from './economy.js';
import { LOADOUT_SIZE, cleanFinish, cleanLoadout, cleanOutfit, levelOf } from './public/js/rules.js';

const stop = (status, message) => Object.assign(new Error(message), { status, shown: true });
const LAST = 10 * 60e3;
const NAMES = { apple: 'Apple', google: 'Google', email: 'email' };
export const cleanName = (name) => String(name ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 14);

/* Settings that follow a player to another phone. Anything else is dropped. */
const PREFS = ['fov', 'shake', 'look', 'volume', 'ambience', 'ads', 'assist', 'hud', 'solid', 'lefty', 'hand', 'hold', 'haptics', 'calm', 'colors'];
const cleanPrefs = (raw) => Object.fromEntries(PREFS.filter((k) => Number.isFinite(raw?.[k])).map((k) => [k, Math.max(0, Math.min(200, raw[k]))]));

/* Sign-ins that have started but not finished. They live for ten minutes in memory, so a restart only means trying again. */
class Flows {
  constructor() {
    this.map = new Map();
  }

  start(data) {
    for (const [id, f] of this.map) if (f.until < Date.now()) this.map.delete(id);
    if (this.map.size > 5000) throw stop(503, 'The server is busy. Try again in a moment.');
    const flow = { id: randomBytes(18).toString('base64url'), secret: randomBytes(24).toString('base64url'), until: Date.now() + LAST, tries: 0, ...data };
    this.map.set(flow.id, flow);
    return flow;
  }

  find(id) {
    const flow = this.map.get(String(id));
    return flow && flow.until > Date.now() ? flow : null;
  }

  /* pass is id.secret, so only the device that began the sign-in can go on with it. */
  open(pass) {
    const [id, secret] = String(pass ?? '').split('.');
    const flow = this.find(id);
    if (!flow || flow.secret !== secret) throw stop(410, 'That sign-in took too long. Start again.');
    return flow;
  }
}

export function makeAccounts(bank, { auth = {}, extra = () => ({}) } = {}) {
  const identity = new Identity(auth);
  const flows = new Flows();
  const { store } = bank;

  const brief = (w) => ({ name: w.name, player: w.player, coins: w.coins, level: levelOf(w.xp) });
  const show = (w) => ({
    player: w.player, rev: w.rev, name: w.name ?? '', created: new Date(w.created).toISOString(), coins: w.coins, xp: w.xp, owned: w.owned, outfit: w.outfit, finish: w.finish, loadout: w.loadout,
    stats: w.stats, prefs: w.prefs, notices: w.notices, now: Date.now(), ...rewardsOf(w, Date.now()), saved: bank.safe, ...extra(),
  });
  const full = async (w) => ({ ...show(w), links: (await store.identities(w.id)).map((i) => ({ id: sha(i.subject).slice(0, 16), providers: i.providers, hint: i.hint })), auth: await identity.providers() });

  const begin = async (at, wallet) => {
    const token = await bank.startSession(wallet.id, at.device);
    if (at.token) await bank.endSession(at.token);
    at.remember(token);
    at.wallet = wallet;
    return { ...(at.app && { token }), ...await full(wallet) };
  };

  /* Someone has proved who they are. Decides which account that opens.
     - Known sign-in: its own account. If a different guest is playing here, the player chooses first.
     - New sign-in: it is added to the account that is open here, so guests keep everything.
     Two accounts are never mixed, so coins can't be doubled and nothing is overwritten. */
  const arrive = async (at, flow, user) => {
    const known = await store.identity(user.subject);
    const mine = flow.wallet ? await bank.ready(await store.find(flow.wallet)) : null;
    if (known) {
      const theirs = await bank.ready(await store.find(known.wallet));
      if (!theirs) throw stop(410, 'That player account was deleted.');
      if (mine?.id === theirs.id || !mine) {
        await store.link({ ...user, wallet: theirs.id });
        flows.map.delete(flow.id);
        return { how: mine && flow.link ? 'again' : 'in', wallet: theirs };
      }
      if ((await store.identities(mine.id)).length) throw stop(409, `That ${NAMES[flow.provider]} sign-in already belongs to another player account.`);
      flow.clash = { user, wallet: theirs.id };
      return { how: 'clash', theirs: brief(theirs), mine: brief(mine) };
    }
    let wallet = mine;
    if (!wallet) ({ wallet } = await bank.create());
    if (!await store.link({ ...user, wallet: wallet.id })) throw stop(409, 'That sign-in was just used somewhere else. Try again.');
    flows.map.delete(flow.id);
    return { how: mine ? 'linked' : 'new', wallet };
  };
  const settle = async (at, flow, user) => {
    const result = await arrive(at, flow, user);
    if (result.how === 'clash') return { how: 'clash', flow: `${flow.id}.${flow.secret}`, theirs: result.theirs, mine: result.mine };
    return { how: result.how, ...await begin(at, result.wallet) };
  };
  const allowed = async (provider) => {
    if (!(await identity.providers()).includes(provider)) throw stop(503, `Signing in with ${NAMES[provider] ?? 'that'} isn’t set up yet.`);
  };
  /* Someone who already has a sign-in is adding another one. Everyone else is signing in. */
  const flowFor = async (at, data) => flows.start({ wallet: at.wallet?.id ?? null, link: !!at.wallet && (await store.identities(at.wallet.id)).length > 0, ...data });

  const open = {
    /* Called when the game starts. Without a session it only says how someone can sign in. */
    me: async (at) => {
      if (!at.wallet) return { none: true, auth: await identity.providers() };
      /* Old wallet codes turn into a normal session here. The code itself keeps working. */
      /* A match that has just ended may still be paying out. The answer waits for that. */
      const wallet = await bank.settled(at.wallet.id) ? await bank.ready(await store.find(at.wallet.id)) ?? at.wallet : at.wallet;
      if (at.legacy) return begin({ ...at, token: null }, wallet);
      at.remember(at.token);
      return full(wallet);
    },
    guest: async (at) => {
      if (at.wallet) return at.legacy ? begin({ ...at, token: null }, at.wallet) : full(at.wallet);
      at.limit('new', 30);
      const { wallet } = await bank.create();
      const name = cleanName(at.body.name);
      return { fresh: true, ...await begin(at, name ? (await bank.change(wallet.id, (w) => { w.name = name; })).wallet : wallet) };
    },
    recover: async (at) => {
      at.limit('recover', 40);
      const wallet = await bank.useCode(at.body.key);
      if (!wallet) throw stop(404, 'No player has that code. Check every letter.');
      return { key: cleanKey(at.body.key), ...await begin(at, wallet) };
    },
    oauth: async (at) => {
      const { provider, native, proof } = at.body;
      if (!['apple', 'google'].includes(provider)) throw stop(400, 'Pick Apple or Google.');
      if (native && !/^[\w-]{43}$/.test(proof ?? '')) throw stop(400, 'The app sent something wrong.');
      at.limit('oauth', 40);
      await allowed(provider);
      const flow = await flowFor(at, { kind: 'oauth', provider, native: !!native, proof });
      const { url, verifier } = identity.startOAuth(provider, `${at.home}/api/auth/callback/${flow.id}`);
      flow.verifier = verifier;
      if (!native) at.bind(flow.secret);
      return { url, flow: flow.id };
    },
    /* The app opened a browser sheet, and that sheet handed it a ticket. proof shows that it is the same app that started. */
    ticket: async (at) => {
      const flow = flows.find(at.body.flow);
      if (!flow?.ticket || flow.ticket !== at.body.ticket || sha(String(at.body.proof ?? '')) !== flow.proof) throw stop(410, 'That sign-in took too long. Start again.');
      flow.ticket = null;
      return settle(at, flow, flow.user);
    },
    email: async (at) => {
      const email = String(at.body.email ?? '').trim().toLowerCase();
      if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) throw stop(400, 'Type your whole email address.');
      at.limit('email', 12);
      at.limit(`email:${sha(email)}`, 6, 3600e3, true);
      await allowed('email');
      const flow = await flowFor(at, { kind: 'email', provider: 'email', email });
      try {
        /* A link opens in a browser, never in the iPhone app. So only the website gets one that signs in. */
        flow.verifier = await identity.sendCode(email, at.app ? null : `${at.home}/api/auth/callback/${flow.id}`);
      } catch (error) {
        flows.map.delete(flow.id);
        throw error;
      }
      if (!at.app) at.bind(flow.secret);
      return { flow: `${flow.id}.${flow.secret}` };
    },
    verify: async (at) => {
      const flow = flows.open(at.body.flow);
      const code = String(at.body.code ?? '').replace(/\D/g, '');
      if (flow.kind !== 'email' || code.length < 6 || code.length > 10) throw stop(400, 'Type the whole code from the email.');
      flow.tries += 1;
      if (flow.tries > 6) {
        flows.map.delete(flow.id);
        throw stop(429, 'Too many wrong codes. Ask for a new one.');
      }
      at.limit(`verify:${sha(flow.email)}`, 20, 3600e3, true);
      return settle(at, flow, await identity.checkCode(flow.email, code));
    },
    /* Apple's own sheet in the iPhone app. The nonce comes from here, so an old answer can't be used again. */
    nonce: async (at) => {
      at.limit('oauth', 40);
      await allowed('apple');
      const flow = await flowFor(at, { kind: 'apple', provider: 'apple', nonce: randomBytes(24).toString('base64url') });
      return { flow: `${flow.id}.${flow.secret}`, nonce: flow.nonce };
    },
    apple: async (at) => {
      const flow = flows.open(at.body.flow);
      const { nonce } = flow;
      if (flow.kind !== 'apple' || !nonce || typeof at.body.idToken !== 'string') throw stop(400, 'Apple sent something wrong. Try again.');
      flow.nonce = null;
      return settle(at, flow, await identity.appleToken(at.body.idToken, nonce));
    },
    /* The answer to "this sign-in already has a player". A guest that is left behind gets a code, so it isn't lost. */
    choose: async (at) => {
      const flow = at.body.flow?.includes?.('.') ? flows.open(at.body.flow) : flows.find(at.body.flow);
      if (!flow?.clash || (!at.body.flow.includes('.') && at.bound !== flow.secret)) throw stop(410, 'That sign-in took too long. Start again.');
      if (at.body.peek) return { theirs: brief(await store.find(flow.clash.wallet)), mine: brief(await store.find(flow.wallet)) };
      flows.map.delete(flow.id);
      if (at.body.use !== 'theirs') return at.wallet ? { how: 'kept', ...await full(at.wallet) } : { how: 'kept' };
      const left = await bank.makeCode(flow.wallet);
      const wallet = await bank.ready(await store.find(flow.clash.wallet));
      if (!wallet) throw stop(410, 'That player account was deleted.');
      return { how: 'in', left, ...await begin(at, wallet) };
    },
  };

  const signed = {
    bonus: async (at) => {
      const done = await bank.bonus(at.wallet.id);
      return { ...show(done.wallet), added: done.value.added };
    },
    claim: async (at) => {
      const done = await bank.claim(at.wallet.id, String(at.body.kind), String(at.body.id));
      if (done.value.missing) throw stop(410, 'That challenge has ended.');
      return { ...show(done.wallet), added: done.value.added, text: done.value.text };
    },
    buy: async (at) => {
      const { kind, id } = at.body;
      const after = await bank.buy(at.wallet.id, kind, id);
      /* Two quick taps buy it once. The second one finds it already there. */
      const now = after ?? await store.find(at.wallet.id);
      if (!now.owned.includes(`${kind}:${id}`)) throw stop(409, 'You don’t have enough coins for that.');
      return show(now);
    },
    save: async (at) => {
      const { name, outfit, finish, loadout, prefs } = at.body;
      if (name !== undefined && !cleanName(name)) throw stop(400, 'Use letters and numbers for your name.');
      const { wallet } = await bank.change(at.wallet.id, (w) => {
        if (name !== undefined) w.name = cleanName(name);
        if (outfit !== undefined) w.outfit = cleanOutfit(outfit, w.owned);
        if (finish !== undefined) w.finish = cleanFinish(finish, w.owned);
        if (Array.isArray(loadout)) w.loadout = cleanLoadout(loadout.slice(0, LOADOUT_SIZE), w.owned);
        if (prefs && typeof prefs === 'object') w.prefs = cleanPrefs(prefs);
      });
      return show(wallet);
    },
    seen: async (at) => show((await bank.change(at.wallet.id, (w) => { w.notices = []; })).wallet),
    history: async (at) => ({ list: await store.history(at.wallet.id, 60) }),
    code: async (at) => {
      at.limit('code', 20);
      return { code: await bank.makeCode(at.wallet.id) };
    },
    unlink: async (at) => {
      const found = (await store.identities(at.wallet.id)).find((i) => sha(i.subject).slice(0, 16) === at.body.id);
      if (!found || !await store.unlink(at.wallet.id, found.subject)) throw stop(409, 'Keep at least one way to sign in. Add another first.');
      return full(at.wallet);
    },
    out: async (at) => {
      if (at.token) await bank.endSession(at.token);
      at.remember('');
      return { none: true, auth: await identity.providers() };
    },
    others: async (at) => {
      const session = at.legacy ? await begin({ ...at, token: null }, at.wallet) : null;
      await bank.endOthers(at.wallet.id, at.token ?? session?.token);
      return session ?? full(at.wallet);
    },
    delete: async (at) => {
      if (at.body.confirm !== 'DELETE') throw stop(400, 'Type DELETE to confirm.');
      at.limit('delete', 10);
      const links = await store.identities(at.wallet.id);
      /* The sign-ins go first. If Supabase doesn't answer, nothing has been deleted yet and the player can try again. */
      if (at.body.appleCode) await identity.revokeApple(String(at.body.appleCode)).catch((error) => console.error('Apple did not take the permission back:', error.message));
      for (const link of links) await identity.remove(link.subject);
      await bank.erase(at.wallet.id);
      at.remember('');
      return { gone: true, auth: await identity.providers() };
    },
  };

  /* Where Apple, Google and the link in the email send people back to. */
  const callback = async (at, id, query) => {
    const flow = flows.find(id);
    const back = (part) => (flow?.native ? `beamduel://signed?${new URLSearchParams(part)}` : `${at.home}/?${new URLSearchParams(part)}`);
    const mail = flow?.kind === 'email';
    /* The link only works in the browser that asked for it. Otherwise someone could be tricked into opening a stranger's sign-in. */
    if (!flow || !['oauth', 'email'].includes(flow.kind) || !flow.verifier || (!flow.native && at.bound !== flow.secret)) return back({ signed: mail ? 'elsewhere' : 'late' });
    /* The link was used up, for example by a mail program that checks links. A code from the same email may still work. */
    if (mail && !query.get('code')) return back({ signed: 'old' });
    const { verifier } = flow;
    flow.verifier = null;
    if (!query.get('code')) return back({ signed: query.get('error') === 'access_denied' ? 'no' : 'failed' });
    try {
      const user = await identity.finishSignIn(query.get('code'), verifier);
      if (flow.native) {
        Object.assign(flow, { user, ticket: randomBytes(24).toString('base64url') });
        return back({ signed: 'ticket', flow: flow.id, ticket: flow.ticket });
      }
      const result = await arrive(at, flow, user);
      if (result.how === 'clash') return back({ signed: 'clash', flow: flow.id });
      await begin(at, result.wallet);
      return back({ signed: result.how });
    } catch (error) {
      if (!error.shown) console.error('Sign-in failed:', error.message);
      return back({ signed: error.status === 409 ? 'taken' : 'failed' });
    }
  };
  return { open, signed, callback, show, identity };
}
