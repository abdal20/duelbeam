import { native, server } from './config.js';
import { owns, priceOf } from './rules.js';

const read = (key) => { try { return localStorage.getItem(`beamduel-${key}`); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(`beamduel-${key}`, value); } catch { return; } };

export class Wallet {
  constructor(onChange) {
    this.onChange = onChange;
    this.key = read('wallet');
    this.owned = (read('owned') ?? '').split(',').filter(Boolean);
    Object.assign(this, { coins: null, xp: Number(read('xp')) || 0, streak: 0, bonusReady: false, selling: false, test: true, saved: true, leftToday: 0 });
  }

  get ready() {
    return this.coins !== null;
  }

  has(kind, id) {
    return owns(this.owned, kind, id);
  }

  price(kind, id) {
    return this.has(kind, id) ? 0 : priceOf(kind, id);
  }

  async call(name, body = {}) {
    if (!server) throw new Error('The shop needs the internet.');
    let answer;
    try {
      answer = await fetch(`${server}/api/${name}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(this.key && { Authorization: `Bearer ${this.key}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(75000),
      });
    } catch {
      throw new Error('The game server didn’t answer. Try again in a moment.');
    }
    const data = await answer.json().catch(() => ({}));
    if (!answer.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong. Try again in a moment.'), { status: answer.status });
    return this.take(data);
  }

  take(data) {
    if (data.xp !== undefined) write('xp', data.xp);
    for (const name of ['coins', 'xp', 'streak', 'bonusReady', 'test', 'saved', 'leftToday']) if (data[name] !== undefined) this[name] = data[name];
    if (data.selling !== undefined) this.selling = data.selling && !native;
    if (data.key) {
      this.key = data.key;
      write('wallet', data.key);
    }
    if (data.owned) {
      this.owned = data.owned;
      write('owned', data.owned.join(','));
    }
    this.onChange(!!data.owned);
    return data;
  }

  async open() {
    if (this.opening) return this.opening;
    this.opening = this.call('wallet').finally(() => { this.opening = null; });
    return this.opening;
  }

  async checkout(pack) {
    const { url, session } = await this.call('checkout', { pack, adult: true });
    write('pending', session);
    location.assign(url);
  }

  async settle(session = read('pending')) {
    if (!session) return null;
    const result = await this.call('settle', { session });
    if (result.paid || !result.open) write('pending', '');
    return result;
  }
}
