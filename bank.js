import { createHash, randomBytes, randomInt } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { EARN, PACKS, dayOf, priceOf } from './public/js/rules.js';
import { claimDaily, claimTask, freshen, playEvent } from './economy.js';

const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const letters = (count) => Array.from({ length: count }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const newKey = () => Array.from({ length: 4 }, () => letters(5)).join('-');
export const newPlayer = () => `BD-${letters(4)}-${letters(4)}`;
export function cleanKey(value) {
  const text = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return text.length === 20 && [...text].every((c) => LETTERS.includes(c)) ? text.match(/.{5}/g).join('-') : null;
}
export const idOf = (key) => createHash('sha256').update(`beam-duel:${key}`).digest('hex');
export const today = dayOf;
const newToken = () => `bds_${randomBytes(32).toString('base64url')}`;
const isToken = (value) => typeof value === 'string' && /^bds_[\w-]{43}$/.test(value);
const SESSION_DAYS = 400;

/* Steps are only ever added at the end, never changed. Each one runs once, inside a transaction. */
export const MIGRATIONS = [
  `create table if not exists wallets (
    id text primary key, coins integer not null default 0, owned text[] not null default '{}',
    streak integer not null default 0, bonus_day text, earned integer not null default 0, earned_day text, created timestamptz not null default now()
  );
  create table if not exists ledger (
    id text primary key, wallet text not null references wallets(id), kind text not null, coins integer not null, ref text, at timestamptz not null default now()
  );
  alter table wallets add column if not exists xp integer not null default 0;
  create index if not exists ledger_ref on ledger (ref);`,
  `alter table wallets
    add column if not exists player text, add column if not exists name text, add column if not exists outfit text, add column if not exists finish text, add column if not exists loadout text[],
    add column if not exists paid_level integer, add column if not exists stats jsonb not null default '{}', add column if not exists tasks jsonb not null default '{}', add column if not exists play jsonb not null default '{}',
    add column if not exists prefs jsonb, add column if not exists notices jsonb not null default '[]', add column if not exists code text, add column if not exists key_off boolean not null default false, add column if not exists deleted timestamptz;
  create unique index if not exists wallets_player on wallets (player);
  create unique index if not exists wallets_code on wallets (code);
  alter table ledger add column if not exists note text;
  create index if not exists ledger_wallet on ledger (wallet, at desc);
  create table if not exists sessions (id text primary key, wallet text not null references wallets(id), device text, created timestamptz not null default now(), seen timestamptz not null default now());
  create index if not exists sessions_wallet on sessions (wallet);
  create table if not exists identities (subject text primary key, wallet text not null references wallets(id), providers text[] not null, hint text, created timestamptz not null default now());
  create index if not exists identities_wallet on identities (wallet);
  insert into ledger (id, wallet, kind, coins) select 'start:' || w.id, w.id, 'start', w.coins - coalesce((select sum(l.coins) from ledger l where l.wallet = w.id), 0) from wallets w on conflict do nothing;`,
  /* Some hosts, like Supabase, offer tables in this schema to the public over the web. With this on and no rules, only the game server can read them. */
  `alter table wallets enable row level security;
  alter table ledger enable row level security;
  alter table sessions enable row level security;
  alter table identities enable row level security;
  alter table migrations enable row level security;`,
  /* Goes up with every change, so a phone can tell which of two answers is newer. */
  `alter table wallets add column if not exists rev integer not null default 0;`,
];

const FIELDS = ['owned', 'streak', 'bonus_day', 'earned', 'earned_day', 'xp', 'player', 'name', 'outfit', 'finish', 'loadout', 'paid_level', 'stats', 'tasks', 'play', 'prefs', 'notices', 'code', 'key_off'];
const JSONB = new Set(['stats', 'tasks', 'play', 'prefs', 'notices']);
const blank = (id) => ({ id, rev: 0, coins: 0, owned: [], streak: 0, bonus_day: null, earned: 0, earned_day: null, xp: 0, player: null, name: null, outfit: null, finish: null, loadout: null, paid_level: null, stats: {}, tasks: {}, play: {}, prefs: null, notices: [], code: null, key_off: false, created: new Date().toISOString(), deleted: null });

/* edit(wallet, pay) changes everything except the coins. Coins only move through pay, which writes a line in the ledger.
   A line whose id was used before pays nothing, so no reward or purchase can ever count twice. */
class Database {
  constructor(pool) {
    this.pool = pool;
    this.safe = true;
  }

  async query(text, values = []) {
    return (await this.pool.query(text, values)).rows;
  }

  async within(work) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const out = await work(async (text, values = []) => (await client.query(text, values)).rows);
      await client.query('commit');
      client.release();
      return out;
    } catch (error) {
      await client.query('rollback').then(() => client.release(), (broken) => client.release(broken));
      throw error;
    }
  }

  async prepare() {
    await this.within(async (ask) => {
      await ask('select pg_advisory_xact_lock(7263001)');
      await ask('create table if not exists migrations (id integer primary key, at timestamptz not null default now())');
      const done = new Set((await ask('select id from migrations')).map((r) => r.id));
      for (const [i, step] of MIGRATIONS.entries()) {
        if (done.has(i + 1)) continue;
        for (const part of step.split(';').filter((s) => s.trim())) await ask(part);
        await ask('insert into migrations (id) values ($1)', [i + 1]);
      }
    });
  }

  async create(id) {
    await this.query('insert into wallets (id) values ($1)', [id]);
  }

  async find(id) {
    return (await this.query('select * from wallets where id = $1 and deleted is null', [id]))[0] ?? null;
  }

  async findCode(code) {
    return (await this.query('select * from wallets where code = $1 and deleted is null', [code]))[0] ?? null;
  }

  async change(id, edit) {
    return this.within(async (ask) => {
      const [w] = await ask('select * from wallets where id = $1 and deleted is null for update', [id]);
      if (!w) return null;
      const lines = [];
      const value = edit(w, (line) => { lines.push(line); return line; });
      if (value === false) return { wallet: w, value, lines: [] };
      let coins = 0;
      for (const line of lines) {
        const again = line.sum ? 'do update set coins = ledger.coins + excluded.coins' : 'do nothing';
        line.landed = (await ask(`insert into ledger (id, wallet, kind, coins, ref, note) values ($1, $2, $3, $4, $5, $6) on conflict (id) ${again} returning id`, [line.id, id, line.kind, line.coins, line.ref ?? null, line.note ?? null])).length > 0;
        if (line.landed) coins += line.coins;
      }
      const values = FIELDS.map((f) => (JSONB.has(f) && w[f] !== null ? JSON.stringify(w[f]) : w[f]));
      const [after] = await ask(`update wallets set rev = rev + 1, coins = coins + $2, ${FIELDS.map((f, i) => `${f} = $${i + 3}`).join(', ')} where id = $1 returning *`, [id, coins, ...values]);
      return { wallet: after, value, lines };
    });
  }

  async bought(ref) {
    return (await this.query("select * from ledger where ref = $1 and kind = 'buy' limit 1", [ref]))[0] ?? null;
  }

  history(id, count) {
    return this.query("select kind, coins, note, at from ledger where wallet = $1 and coins <> 0 order by at desc, id limit $2", [id, count]);
  }

  async addSession(id, wallet, device) {
    await this.query('insert into sessions (id, wallet, device) values ($1, $2, $3)', [id, wallet, device]);
  }

  async session(id) {
    const [found] = await this.query("select w.*, s.seen as session_seen from sessions s join wallets w on w.id = s.wallet where s.id = $1 and w.deleted is null and s.seen > now() - make_interval(days => $2)", [id, SESSION_DAYS]);
    if (found && Date.now() - new Date(found.session_seen) > 864e5) await this.query('update sessions set seen = now() where id = $1', [id]);
    return found ?? null;
  }

  async endSession(id) {
    await this.query('delete from sessions where id = $1', [id]);
  }

  async endSessions(wallet, except) {
    await this.query('delete from sessions where wallet = $1 and id <> $2', [wallet, except ?? '']);
  }

  async identity(subject) {
    return (await this.query('select * from identities where subject = $1', [subject]))[0] ?? null;
  }

  identities(wallet) {
    return this.query('select * from identities where wallet = $1 order by created', [wallet]);
  }

  async link({ subject, wallet, providers, hint }) {
    return (await this.query('insert into identities (subject, wallet, providers, hint) values ($1, $2, $3, $4) on conflict (subject) do update set providers = excluded.providers, hint = excluded.hint where identities.wallet = excluded.wallet returning *', [subject, wallet, providers, hint])).length > 0;
  }

  async unlink(wallet, subject) {
    return this.within(async (ask) => {
      await ask('select id from wallets where id = $1 for update', [wallet]);
      const [{ count }] = await ask('select count(*)::int as count from identities where wallet = $1', [wallet]);
      return count > 1 && (await ask('delete from identities where wallet = $1 and subject = $2 returning subject', [wallet, subject])).length > 0;
    });
  }

  /* Purchases stay, without a name, because payment companies ask about them. Everything else goes. */
  async erase(id) {
    await this.within(async (ask) => {
      await ask('delete from sessions where wallet = $1', [id]);
      await ask('delete from identities where wallet = $1', [id]);
      await ask("delete from ledger where wallet = $1 and kind not in ('buy', 'refund')", [id]);
      const empty = blank(id);
      await ask(`update wallets set coins = 0, key_off = true, deleted = now(), created = date_trunc('month', created), ${FIELDS.filter((f) => f !== 'key_off').map((f, i) => `${f} = $${i + 2}`).join(', ')} where id = $1`, [id, ...FIELDS.filter((f) => f !== 'key_off').map((f) => (JSONB.has(f) && empty[f] !== null ? JSON.stringify(empty[f]) : empty[f]))]);
    });
  }
}

/* The same thing in memory and in a file, for playing and testing on one computer. */
class Notebook {
  constructor(file) {
    this.file = file;
    this.safe = false;
    for (const name of ['wallets', 'ledger', 'sessions', 'links']) this[name] = new Map();
  }

  async prepare() {
    const saved = this.file ? await readFile(this.file, 'utf8').then(JSON.parse).catch(() => null) : null;
    if (!saved) return;
    for (const w of saved.wallets) this.wallets.set(w.id, { ...blank(w.id), ...w });
    for (const l of saved.ledger) this.ledger.set(l.id, { at: new Date().toISOString(), ...l });
    for (const s of saved.sessions ?? []) this.sessions.set(s.id, s);
    for (const i of saved.links ?? []) this.links.set(i.subject, i);
    for (const w of this.wallets.values()) {
      const known = [...this.ledger.values()].filter((l) => l.wallet === w.id).reduce((sum, l) => sum + l.coins, 0);
      if (known !== w.coins && !w.deleted) this.line({ id: `start:${w.id}`, kind: 'start', coins: w.coins - known }, w.id);
    }
  }

  save() {
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(`${this.file}.new`, JSON.stringify(Object.fromEntries(['wallets', 'ledger', 'sessions', 'links'].map((n) => [n, [...this[n].values()]]))));
      await rename(`${this.file}.new`, this.file);
    }, 200);
  }

  line(line, wallet) {
    const before = this.ledger.get(line.id);
    if (before && !line.sum) return false;
    this.ledger.set(line.id, before ? { ...before, coins: before.coins + line.coins } : { id: line.id, wallet, kind: line.kind, coins: line.coins, ref: line.ref ?? null, note: line.note ?? null, at: new Date().toISOString() });
    return true;
  }

  async create(id) {
    this.wallets.set(id, blank(id));
    this.save();
  }

  live(id) {
    const w = this.wallets.get(id);
    return w && !w.deleted ? w : null;
  }

  async find(id) {
    const w = this.live(id);
    return w ? structuredClone(w) : null;
  }

  async findCode(code) {
    const w = [...this.wallets.values()].find((x) => x.code === code && !x.deleted);
    return w ? structuredClone(w) : null;
  }

  async change(id, edit) {
    if (!this.live(id)) return null;
    const w = structuredClone(this.live(id));
    const lines = [];
    const value = edit(w, (line) => { lines.push(line); return line; });
    if (value === false) return { wallet: structuredClone(this.live(id)), value, lines: [] };
    w.coins = this.live(id).coins;
    w.rev = this.live(id).rev + 1;
    for (const line of lines) {
      line.landed = this.line(line, id);
      if (line.landed) w.coins += line.coins;
    }
    this.wallets.set(id, w);
    this.save();
    return { wallet: structuredClone(w), value, lines };
  }

  async bought(ref) {
    return [...this.ledger.values()].find((l) => l.ref === ref && l.kind === 'buy') ?? null;
  }

  async history(id, count) {
    return [...this.ledger.values()].filter((l) => l.wallet === id && l.coins).reverse().sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, count).map(({ kind, coins, note, at }) => ({ kind, coins, note, at }));
  }

  async addSession(id, wallet, device) {
    this.sessions.set(id, { id, wallet, device, created: new Date().toISOString(), seen: Date.now() });
    this.save();
  }

  async session(id) {
    const s = this.sessions.get(id);
    if (!s || Date.now() - s.seen > SESSION_DAYS * 864e5) return null;
    s.seen = Date.now();
    return this.find(s.wallet);
  }

  async endSession(id) {
    this.sessions.delete(id);
    this.save();
  }

  async endSessions(wallet, except) {
    for (const s of [...this.sessions.values()]) if (s.wallet === wallet && s.id !== except) this.sessions.delete(s.id);
    this.save();
  }

  async identity(subject) {
    return this.links.get(subject) ?? null;
  }

  async identities(wallet) {
    return [...this.links.values()].filter((i) => i.wallet === wallet);
  }

  async link({ subject, wallet, providers, hint }) {
    const before = this.links.get(subject);
    if (before && before.wallet !== wallet) return false;
    this.links.set(subject, { created: new Date().toISOString(), ...before, subject, wallet, providers, hint });
    this.save();
    return true;
  }

  async unlink(wallet, subject) {
    const mine = await this.identities(wallet);
    if (mine.length < 2 || !mine.some((i) => i.subject === subject)) return false;
    this.links.delete(subject);
    this.save();
    return true;
  }

  async erase(id) {
    for (const s of [...this.sessions.values()]) if (s.wallet === id) this.sessions.delete(s.id);
    for (const i of [...this.links.values()]) if (i.wallet === id) this.links.delete(i.subject);
    for (const l of [...this.ledger.values()]) if (l.wallet === id && !['buy', 'refund'].includes(l.kind)) this.ledger.delete(l.id);
    this.wallets.set(id, { ...blank(id), key_off: true, deleted: new Date().toISOString() });
    this.save();
  }
}

export class Bank {
  constructor(store) {
    this.store = store;
    this.known = new Map();
    this.waiting = new Map();
  }

  /* Things from a match that are saved one after another. settled() waits until all of them are in. */
  later(id, work) {
    const job = (this.waiting.get(id) ?? Promise.resolve()).then(work);
    const done = job.catch(() => {}).then(() => { if (this.waiting.get(id) === done) this.waiting.delete(id); });
    this.waiting.set(id, done);
    return job;
  }

  async settled(id) {
    const busy = this.waiting.has(id);
    while (this.waiting.has(id)) await this.waiting.get(id);
    return busy;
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

  async change(id, edit) {
    const done = await this.store.change(id, edit);
    if (done) this.note(done.wallet);
    return done;
  }

  /* Older wallets get a player number, and coins back for characters that are gone. This also starts a new day. */
  async ready(wallet) {
    if (!wallet) return null;
    if (!freshen(structuredClone(wallet), () => ({}), Date.now())) return this.note(wallet);
    for (let i = 0; ; i += 1) {
      try {
        return (await this.change(wallet.id, (w, pay) => {
          w.player ??= newPlayer();
          return freshen(w, pay, Date.now());
        }))?.wallet ?? null;
      } catch (error) {
        if (error.code !== '23505' || i > 4) throw error;
      }
    }
  }

  async create() {
    const key = newKey();
    const id = idOf(key);
    await this.store.create(id);
    await this.change(id, (w, pay) => { pay({ id: `welcome:${id}`, kind: 'welcome', coins: EARN.welcome }); });
    return { key, wallet: await this.ready(await this.store.find(id)) };
  }

  /* Accepts a session, or the wallet code from before there were accounts. */
  async open(credential) {
    if (isToken(credential)) return this.ready(await this.store.session(idOf(credential)));
    const key = cleanKey(credential);
    const wallet = key && await this.store.find(idOf(key));
    return wallet && !wallet.key_off ? this.ready(wallet) : null;
  }

  async startSession(wallet, device = '') {
    const token = newToken();
    await this.store.addSession(idOf(token), wallet, String(device).slice(0, 40));
    return token;
  }

  async endSession(token) {
    if (isToken(token)) await this.store.endSession(idOf(token));
  }

  /* Signs out every other device. Old wallet codes stop working too. */
  async endOthers(id, token) {
    await this.store.endSessions(id, isToken(token) ? idOf(token) : null);
    await this.change(id, (w) => { Object.assign(w, { key_off: true, code: null }); });
  }

  /* A code that opens this account on another device. A new one replaces the last. */
  async makeCode(id) {
    const key = newKey();
    await this.change(id, (w) => { w.code = idOf(key); });
    return key;
  }

  async useCode(value) {
    const key = cleanKey(value);
    if (!key) return null;
    return await this.open(key) ?? this.ready(await this.store.findCode(idOf(key)));
  }

  async play(id, event) {
    return this.change(id, (w, pay) => playEvent(w, pay, event, Date.now()));
  }

  async bonus(id, now = Date.now()) {
    return this.change(id, (w, pay) => claimDaily(w, pay, now));
  }

  async claim(id, kind, task, now = Date.now()) {
    return this.change(id, (w, pay) => claimTask(w, pay, kind, task, now));
  }

  async buy(id, kind, item) {
    const price = priceOf(kind, item);
    if (!price) return null;
    const name = `${kind}:${item}`;
    const done = await this.change(id, (w, pay) => {
      if (w.coins < price || w.owned.includes(name)) return false;
      w.owned.push(name);
      pay({ id: `item:${id}:${name}`, kind: 'item', coins: -price, note: name });
      return true;
    });
    return done?.value ? done.wallet : null;
  }

  async credit(entry, id, pack, ref, note = pack) {
    if (!Object.hasOwn(PACKS, pack)) return null;
    const done = await this.change(id, (w, pay) => { pay({ id: entry, kind: 'buy', coins: PACKS[pack].coins, ref, note }); });
    return done?.lines[0].landed ? done.wallet : null;
  }

  async takeBack(ref) {
    const line = await this.store.bought(ref);
    if (!line) return null;
    const done = await this.change(line.wallet, (w, pay) => { pay({ id: `back:${ref}`, kind: 'refund', coins: -line.coins, ref, note: line.note }); });
    return done?.lines[0].landed ? done.wallet : null;
  }

  async erase(id) {
    this.known.delete(id);
    await this.store.erase(id);
  }
}

export async function openBank({ url, ca, pool, file } = {}) {
  let base = pool;
  if (url) {
    const { default: pg } = await import('pg');
    /* With the host's certificate the connection is encrypted and checked. It then takes over from sslmode in the address. */
    const address = ca ? url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, '') : url;
    base = new pg.Pool({ connectionString: address, ...(ca && { ssl: { ca: ca.replace(/\\n/g, '\n'), rejectUnauthorized: true } }), max: 6, idleTimeoutMillis: 20000, connectionTimeoutMillis: 10000 });
    base.on('error', (error) => console.error('Database connection lost:', error.message));
  }
  const store = base ? new Database(base) : new Notebook(file);
  await store.prepare();
  return new Bank(store);
}
