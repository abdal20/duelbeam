import { createHash, randomInt } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { EARN, PACKS, priceOf } from './public/js/rules.js';

const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const newKey = () => Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
export function cleanKey(value) {
  const letters = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return letters.length === 20 && [...letters].every((c) => LETTERS.includes(c)) ? letters.match(/.{5}/g).join('-') : null;
}
export const idOf = (key) => createHash('sha256').update(`beam-duel:${key}`).digest('hex');
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const dayBefore = (day) => today(Date.parse(day) - 864e5);

const TABLES = `
  create table if not exists wallets (
    id text primary key, coins integer not null default 0, owned text[] not null default '{}',
    streak integer not null default 0, bonus_day text, earned integer not null default 0, earned_day text, created timestamptz not null default now()
  );
  create table if not exists ledger (
    id text primary key, wallet text not null references wallets(id), kind text not null, coins integer not null, ref text, at timestamptz not null default now()
  );
  alter table wallets add column if not exists xp integer not null default 0;
  create index if not exists ledger_ref on ledger (ref);`;

class Database {
  constructor(query) {
    this.query = query;
    this.safe = true;
  }

  async first(text, values) {
    return (await this.query(text, values)).rows[0] ?? null;
  }

  async prepare() {
    for (const part of TABLES.split(';').filter((t) => t.trim())) await this.query(part, []);
  }

  create(id) {
    return this.first('insert into wallets (id, coins) values ($1, $2) returning *', [id, EARN.welcome]);
  }

  find(id) {
    return this.first('select * from wallets where id = $1', [id]);
  }

  earn(id, amount, day, xp = 0) {
    return this.first(`
      with old as (select id, case when earned_day = $3 then earned else 0 end as had from wallets where id = $1 for update),
      gain as (select id, had, greatest(0, least($2::int, $4::int - had)) as extra from old)
      update wallets w set coins = w.coins + g.extra, earned = g.had + g.extra, earned_day = $3, xp = w.xp + $5::int from gain g where w.id = g.id returning w.*, g.extra`, [id, amount, day, EARN.dailyCap, xp]);
  }

  bonus(id, day, yesterday) {
    return this.first(`
      with old as (select id, case when bonus_day = $3 then streak + 1 else 1 end as run from wallets where id = $1 and bonus_day is distinct from $2 for update),
      gain as (select id, run, ($4::int[])[least(run, $5::int)] as extra from old)
      update wallets w set coins = w.coins + g.extra, streak = g.run, bonus_day = $2 from gain g where w.id = g.id returning w.*, g.extra`, [id, day, yesterday, EARN.daily, EARN.daily.length]);
  }

  buy(id, item, price) {
    return this.first('update wallets set coins = coins - $3, owned = array_append(owned, $2) where id = $1 and coins >= $3 and not ($2 = any(owned)) returning *', [id, item, price]);
  }

  credit(entry, id, coins, ref) {
    return this.first(`
      with line as (insert into ledger (id, wallet, kind, coins, ref) select $1, id, 'buy', $3::int, $4 from wallets where id = $2 on conflict do nothing returning wallet, coins)
      update wallets w set coins = w.coins + line.coins from line where w.id = line.wallet returning w.*`, [entry, id, coins, ref]);
  }

  takeBack(ref) {
    return this.first(`
      with line as (insert into ledger (id, wallet, kind, coins, ref) select 'back:' || $1, wallet, 'refund', -coins, $1 from ledger where ref = $1 and kind = 'buy' limit 1 on conflict do nothing returning wallet, coins)
      update wallets w set coins = w.coins + line.coins from line where w.id = line.wallet returning w.*`, [ref]);
  }
}

class Notebook {
  constructor(file) {
    this.file = file;
    this.safe = false;
    this.wallets = new Map();
    this.ledger = new Map();
  }

  async prepare() {
    if (!this.file) return;
    const saved = await readFile(this.file, 'utf8').then(JSON.parse).catch(() => null);
    if (!saved) return;
    this.wallets = new Map(saved.wallets.map((w) => [w.id, w]));
    this.ledger = new Map(saved.ledger.map((l) => [l.id, l]));
  }

  keep(wallet, extra) {
    if (this.file) {
      clearTimeout(this.timer);
      this.timer = setTimeout(async () => {
        await mkdir(dirname(this.file), { recursive: true });
        await writeFile(`${this.file}.new`, JSON.stringify({ wallets: [...this.wallets.values()], ledger: [...this.ledger.values()] }));
        await rename(`${this.file}.new`, this.file);
      }, 200);
    }
    return { ...wallet, owned: [...wallet.owned], ...(extra !== undefined && { extra }) };
  }

  async create(id) {
    const wallet = { id, coins: EARN.welcome, owned: [], streak: 0, bonus_day: null, earned: 0, earned_day: null, xp: 0 };
    this.wallets.set(id, wallet);
    return this.keep(wallet);
  }

  async find(id) {
    const wallet = this.wallets.get(id);
    return wallet ? { ...wallet, owned: [...wallet.owned] } : null;
  }

  async earn(id, amount, day, xp = 0) {
    const w = this.wallets.get(id);
    if (!w) return null;
    const had = w.earned_day === day ? w.earned : 0;
    const extra = Math.max(0, Math.min(amount, EARN.dailyCap - had));
    Object.assign(w, { coins: w.coins + extra, earned: had + extra, earned_day: day, xp: (w.xp ?? 0) + xp });
    return this.keep(w, extra);
  }

  async bonus(id, day, yesterday) {
    const w = this.wallets.get(id);
    if (!w || w.bonus_day === day) return null;
    const streak = w.bonus_day === yesterday ? w.streak + 1 : 1;
    const extra = EARN.daily[Math.min(streak, EARN.daily.length) - 1];
    Object.assign(w, { coins: w.coins + extra, streak, bonus_day: day });
    return this.keep(w, extra);
  }

  async buy(id, item, price) {
    const w = this.wallets.get(id);
    if (!w || w.coins < price || w.owned.includes(item)) return null;
    w.coins -= price;
    w.owned.push(item);
    return this.keep(w);
  }

  async credit(entry, id, coins, ref) {
    const w = this.wallets.get(id);
    if (!w || this.ledger.has(entry)) return null;
    this.ledger.set(entry, { id: entry, wallet: id, kind: 'buy', coins, ref });
    w.coins += coins;
    return this.keep(w);
  }

  async takeBack(ref) {
    const line = [...this.ledger.values()].find((l) => l.ref === ref && l.kind === 'buy');
    if (!line || this.ledger.has(`back:${ref}`)) return null;
    this.ledger.set(`back:${ref}`, { id: `back:${ref}`, wallet: line.wallet, kind: 'refund', coins: -line.coins, ref });
    const w = this.wallets.get(line.wallet);
    w.coins -= line.coins;
    return this.keep(w);
  }
}

export class Bank {
  constructor(store) {
    this.store = store;
    this.known = new Map();
  }

  get safe() {
    return this.store.safe;
  }

  note(wallet) {
    if (!wallet) return null;
    this.known.delete(wallet.id);
    this.known.set(wallet.id, wallet.owned);
    if (this.known.size > 5000) this.known.delete(this.known.keys().next().value);
    return wallet;
  }

  owned(id) {
    return this.known.get(id) ?? [];
  }

  async create() {
    const key = newKey();
    return { key, wallet: this.note(await this.store.create(idOf(key))) };
  }

  async open(key) {
    const clean = cleanKey(key);
    return clean ? this.note(await this.store.find(idOf(clean))) : null;
  }

  async earn(id, amount, xp = 0) {
    return this.note(await this.store.earn(id, amount, today(), xp));
  }

  async bonus(id) {
    return this.note(await this.store.bonus(id, today(), dayBefore(today())));
  }

  async buy(id, kind, item) {
    const price = priceOf(kind, item);
    if (!price) return null;
    return this.note(await this.store.buy(id, `${kind}:${item}`, price));
  }

  async credit(entry, id, pack, ref) {
    if (!Object.hasOwn(PACKS, pack)) return null;
    return this.note(await this.store.credit(entry, id, PACKS[pack].coins, ref));
  }

  async takeBack(ref) {
    return this.note(await this.store.takeBack(ref));
  }
}

export async function openBank({ url, query, file } = {}) {
  let ask = query;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 4, idleTimeoutMillis: 20000, connectionTimeoutMillis: 10000 });
    pool.on('error', (error) => console.error('Database connection lost:', error.message));
    ask = (text, values) => pool.query(text, values);
  }
  const store = ask ? new Database(ask) : new Notebook(file);
  await store.prepare();
  return new Bank(store);
}
