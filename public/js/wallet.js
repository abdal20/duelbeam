import { native, server } from './config.js';
import { owns, priceOf } from './rules.js';

const read = (key) => { try { return localStorage.getItem(`beamduel-${key}`); } catch { return null; } };
const write = (key, value) => { try { if (value === null) localStorage.removeItem(`beamduel-${key}`); else localStorage.setItem(`beamduel-${key}`, value); } catch { return; } };
const phone = native ? window.Capacitor.Plugins?.Account : null;
const KEPT = ['coins', 'xp', 'streak', 'bonusReady', 'test', 'saved', 'leftToday', 'tasks', 'player', 'name', 'created', 'stats', 'links', 'auth', 'notices', 'buyer', 'products', 'outfit', 'finish', 'loadout', 'prefs'];

/* The player's account as the game server sees it. In a browser the session sits in a cookie that no script can read.
   In the iPhone app it sits in the Keychain. Nothing here can change coins or items: it only asks and shows. */
export class Wallet {
  constructor(onChange) {
    this.onChange = onChange;
    this.owned = (read('owned') ?? '').split(',').filter(Boolean);
    this.old = read('wallet');
    this.token = null;
    Object.assign(this, { coins: null, rev: -1, xp: Number(read('xp')) || 0, streak: 0, bonusReady: false, selling: false, test: true, saved: true, leftToday: 0, tasks: null, player: null, name: '', stats: {}, links: [], auth: null, notices: [] });
  }

  get ready() {
    return this.coins !== null;
  }

  /* Someone who played here before goes straight into the game. */
  get known() {
    return !!this.old || read('known') === 'yes';
  }

  get guest() {
    return this.ready && !this.links.length;
  }

  /* What the game connection sends. Browsers send their cookie by themselves. */
  get pass() {
    return this.token ?? this.old ?? undefined;
  }

  has(kind, id) {
    return owns(this.owned, kind, id);
  }

  price(kind, id) {
    return this.has(kind, id) ? 0 : priceOf(kind, id);
  }

  async call(name, body = {}) {
    if (!server) throw new Error('This needs the internet.');
    if (native && !this.token && !this.asked) {
      this.asked = true;
      this.token = (await phone?.restore().catch(() => null))?.token || read('session');
    }
    let answer;
    try {
      answer = await fetch(`${server}/api/${name}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(this.pass && { Authorization: `Bearer ${this.pass}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(75000),
      });
    } catch {
      throw Object.assign(new Error('The game server didn’t answer. Try again in a moment.'), { offline: true });
    }
    const data = await answer.json().catch(() => ({}));
    if (!answer.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong. Try again in a moment.'), { status: answer.status });
    return this.take(data);
  }

  async keep(token) {
    this.token = token;
    if (!native) return;
    if (phone) await (token ? phone.save({ token }) : phone.clear()).catch(() => {});
    else write('session', token);
  }

  take(data) {
    /* Answers can arrive in the wrong order. An older one must never undo a newer one, like a purchase that was just made. */
    if (data.rev !== undefined && (data.player ?? this.player) === this.player) {
      if (data.rev < this.rev) return data;
      this.rev = data.rev;
    } else if (data.rev !== undefined) this.rev = data.rev;
    if (data.token) this.keep(data.token);
    if (data.player) {
      write('known', 'yes');
      if (this.old) {
        this.old = null;
        write('wallet', null);
      }
    }
    if (data.none || data.gone) this.forget();
    if (data.xp !== undefined) write('xp', data.xp);
    for (const name of KEPT) if (data[name] !== undefined) this[name] = data[name];
    if (data.now) this.shift = data.now - Date.now();
    if (data.selling !== undefined) this.selling = native ? data.selling === 'apple' && 'apple' : data.selling;
    if (data.owned) {
      this.owned = data.owned;
      write('owned', data.owned.join(','));
    }
    this.onChange(!!data.owned);
    return data;
  }

  forget() {
    this.keep(null);
    this.old = null;
    for (const key of ['wallet', 'known', 'owned', 'xp', 'guest', 'pending']) write(key, null);
    Object.assign(this, { coins: null, rev: -1, xp: 0, owned: [], player: null, name: '', stats: {}, links: [], notices: [], tasks: null, streak: 0, bonusReady: false });
  }

  /* Opens the account of whoever is signed in. Someone who chose to play as a guest gets a new account if there is none. */
  async open() {
    this.opening ??= (async () => {
      const data = await this.call('me');
      if (data.none && this.wantsGuest) return this.call('guest', { name: this.typed?.() });
      return data;
    })().finally(() => { this.opening = null; });
    return this.opening;
  }

  /* Asks for the newest balance and items. After a match it asks twice, because the last coins may still be on their way. */
  async refresh(again = false) {
    clearTimeout(this.again);
    if (!this.ready) return;
    if (again) this.again = setTimeout(() => this.refresh(), 3500);
    await this.call('me').catch(() => {});
  }

  get now() {
    return Date.now() + (this.shift ?? 0);
  }

  async checkout(pack) {
    const { url, session } = await this.call('checkout', { pack, adult: true });
    write('pending', session);
    location.assign(url);
  }

  async settle(session = read('pending')) {
    if (!session) return null;
    const result = await this.call('settle', { session });
    if (result.paid || !result.open) write('pending', null);
    return result;
  }
}
