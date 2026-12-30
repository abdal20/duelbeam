import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { brotliCompress, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  WEAPONS, MAX_HP, SHIELD_HP, ROUND_MS, WINS_NEEDED, OVER_MS, CHILL_MS, CHILL_SLOW,
  damageFor, fullAmmo, cleanLoadout, cleanFinish, EARN, XP, levelOf,
} from './public/js/rules.js';
import { World } from './world.js';
import { MAPS, WORLD_SIZE } from './public/js/world-map.js';
import { openBank } from './bank.js';
import { credentialOf, makeApi, ownPage } from './api.js';

const squeeze = promisify(brotliCompress);
const SQUEEZED = new Set(['.html', '.css', '.js', '.mjs', '.wasm', '.svg', '.onnx', '.task']);
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const MOUNTS = [
  ['/vendor/addons/', join(ROOT, 'node_modules/three/examples/jsm')],
  ['/vendor/qr/', join(ROOT, 'node_modules/qrcode-generator/dist')],
  ['/vendor/three/', join(ROOT, 'node_modules/three/build')],
  ['/vendor/ort/', join(ROOT, 'node_modules/onnxruntime-web/dist')],
  ['/vendor/vision/', join(ROOT, 'node_modules/@mediapipe/tasks-vision')],
  ['/vendor/font/', join(ROOT, 'node_modules/@fontsource/barlow-condensed/files')],
  ['/', join(ROOT, 'public')],
];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self' ws: wss: blob: data:",
  "worker-src 'self' blob:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
].join('; ');
const COUNTDOWN_MS = 3500;
const ROUND_END_MS = 3500;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const JITTER_MS = 300;
const BUNDLE = 'com.abdalqasha.beamduel';

export async function startServer(port = 3000, options = {}) {
  const bank = options.bank ?? await openBank();
  const api = makeApi(bank, options.shop);
  const countdownMs = options.countdownMs ?? COUNTDOWN_MS;
  const roundEndMs = options.roundEndMs ?? ROUND_END_MS;
  const roundMs = options.roundMs ?? ROUND_MS;
  const matchGraceMs = options.matchGraceMs ?? 25000;
  const lobbyGraceMs = options.lobbyGraceMs ?? 180000;
  const rooms = new Map();
  const worlds = new Map();
  const packed = new Map();

  const pack = (file, info) => {
    const key = `${file}:${info.mtimeMs}:${info.size}`;
    if (!packed.has(key)) {
      const job = readFile(file).then((data) => squeeze(data, { params: { [constants.BROTLI_PARAM_QUALITY]: info.size > 1e6 ? 5 : 8 } }));
      job.catch(() => packed.delete(key));
      packed.set(key, job);
    }
    return packed.get(key);
  };

  const http = createServer(async (req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return undefined;
    }
    if (path.startsWith('/api/')) return api.answer(req, res, path);
    if (path === '/') path = '/index.html';
    const [prefix, dir] = MOUNTS.find(([p]) => path.startsWith(p));
    const file = normalize(join(dir, path.slice(prefix.length)));
    try {
      if (!file.startsWith(dir + sep)) throw new Error('outside');
      const info = await stat(file);
      if (!info.isFile()) throw new Error('not a file');
      const small = SQUEEZED.has(extname(file)) && /\bbr\b/.test(req.headers['accept-encoding'] ?? '') ? await pack(file, info) : null;
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Content-Length': small?.length ?? info.size,
        ...(small && { 'Content-Encoding': 'br' }),
        Vary: 'Accept-Encoding',
        'X-Full-Size': info.size,
        'Content-Security-Policy': CSP,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': prefix === '/' && !path.startsWith('/models/') && !path.startsWith('/heroes/') ? 'no-cache' : 'public, max-age=604800, no-transform',
      });
      if (req.method === 'HEAD') res.end();
      else if (small) res.end(small);
      else createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch {
      res.writeHead(404).end('Not found');
    }
    return undefined;
  });

  const send = (p, msg) => {
    if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(msg));
  };
  const broadcast = (room, msg) => room.players.forEach((p) => send(p, msg));

  /* Passes what happened in a match to the bank, one thing at a time, and tells the player what it paid.
     At the end of a match the player gets the whole list: tags first, then the match, a win and new levels. */
  const report = (p, event) => {
    if (!p.purse) return;
    p.paid ??= { tag: [0, 0], bot: [0, 0], level: [0, 0], xp: 0 };
    const { paid } = p;
    if (event.t === 'end') p.paid = null;
    p.saving = (p.saving ?? Promise.resolve()).then(() => bank.play(p.purse, event)).then((done) => {
      if (!done) return;
      const { value, wallet } = done;
      const levels = value.levels * EARN.level;
      paid.xp += value.xp;
      paid.level[0] += value.levels;
      paid.level[1] += levels;
      if (event.t === 'tag') {
        const line = paid[event.bot ? 'bot' : 'tag'];
        line[0] += 1;
        line[1] += value.add;
      }
      const base = { t: 'coins', add: value.add + levels, coins: wallet.coins, xp: wallet.xp, gained: value.xp, levels: value.levels, done: value.done, full: value.full };
      if (event.t === 'tag') send(p, base);
      else if (!event.left) {
        send(p, { ...base, end: true, total: { xp: paid.xp, lines: [
          ...(paid.tag[0] ? [{ name: 'tag', count: paid.tag[0], coins: paid.tag[1] }] : []), ...(paid.bot[0] ? [{ name: 'bot', count: paid.bot[0], coins: paid.bot[1] }] : []),
          ...value.lines, ...(paid.level[0] ? [{ name: 'level', count: paid.level[0], coins: paid.level[1] }] : []),
        ] } });
      }
    }).catch((error) => console.error('Coins were not saved:', error.message));
  };

  const sync = (room) => {
    const players = room.players.map((p) => ({
      id: p.id, name: p.name, hp: p.hp, shield: p.shield, score: p.score,
      online: !!p.ws, ready: p.ready, shieldUsed: p.shieldUsed, flashUsed: p.flashUsed,
      charge: p.charge, over: Math.max(0, p.overUntil - Date.now()), finish: p.finish,
    }));
    const endsIn = Math.max(0, room.endsAt - Date.now());
    room.players.forEach((p) => send(p, {
      t: 'state', code: room.code, phase: room.phase, round: room.round, endsIn, winner: room.winner, you: p.id, players,
    }));
  };

  const setPhase = (room, phase, ms = 0, next = null) => {
    clearTimeout(room.timer);
    room.phase = phase;
    room.endsAt = Date.now() + ms;
    room.timer = next ? setTimeout(next, ms) : null;
  };

  const startRound = (room) => {
    room.winner = null;
    for (const p of room.players) {
      Object.assign(p, {
        hp: MAX_HP, shield: 0, shieldUsed: false, flashUsed: false, ready: false,
        ammo: fullAmmo(), readyAt: {}, nextFire: 0, chillUntil: 0, overUntil: 0,
      });
    }
    setPhase(room, 'countdown', countdownMs, () => {
      setPhase(room, 'live', roundMs, () => {
        const [a, b] = room.players;
        endRound(room, a.hp === b.hp ? null : a.hp > b.hp ? a : b);
      });
      sync(room);
    });
    sync(room);
  };

  const endRound = (room, winner) => {
    if (winner) winner.score += 1;
    room.winner = winner?.id ?? null;
    if (winner && winner.score >= WINS_NEEDED) {
      setPhase(room, 'matchEnd');
      if (Date.now() - room.startedAt > (options.fairMatchMs ?? 45000)) {
        const match = randomUUID();
        const twice = room.players[0].purse && room.players[0].purse === room.players[1].purse;
        room.players.forEach((p) => report(p, { t: 'end', duel: true, room: true, real: 1, fair: !twice, match, win: p === winner, xp: p === winner ? XP.duelWin : XP.duelPlayed }));
      }
    } else {
      setPhase(room, 'roundEnd', roundEndMs, () => {
        room.round += 1;
        startRound(room);
      });
    }
    sync(room);
  };

  const toLobby = (room) => {
    setPhase(room, 'lobby');
    room.round = 1;
    room.winner = null;
    room.players.forEach((p) => Object.assign(p, { score: 0, charge: 0, overUntil: 0, ready: false, hp: MAX_HP, shield: 0 }));
    sync(room);
  };

  const removePlayer = (room, p) => {
    clearTimeout(p.grace);
    room.players = room.players.filter((x) => x !== p);
    if (!room.players.length) {
      clearTimeout(room.timer);
      rooms.delete(room.code);
      return;
    }
    broadcast(room, { t: 'left', name: p.name });
    toLobby(room);
  };

  const inMatch = (room) => ['countdown', 'live', 'roundEnd', 'paused'].includes(room.phase);

  const dropped = (room, p) => {
    p.ws = null;
    p.ready = false;
    const playing = inMatch(room);
    if (playing) setPhase(room, 'paused');
    p.grace = setTimeout(() => removePlayer(room, p), playing ? matchGraceMs : lobbyGraceMs);
    sync(room);
  };

  const cleanName = (name) => String(name ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 14) || 'Player';

  const addPlayer = (room, ws, name) => {
    const id = room.players.some((p) => p.id === 1) ? 2 : 1;
    const p = {
      id, ws, name: cleanName(name), token: randomBytes(16).toString('hex'), score: 0, hp: MAX_HP, shield: 0,
      ready: false, shieldUsed: false, flashUsed: false, ammo: fullAmmo(), readyAt: {}, nextFire: 0,
      chillUntil: 0, overUntil: 0, charge: 0, loadout: cleanLoadout(), finish: 'bone', purse: ws.purse ?? null,
    };
    room.players.push(p);
    ws.room = room;
    ws.player = p;
    send(p, { t: 'joined', code: room.code, token: p.token });
    sync(room);
  };

  const newCode = () => {
    let code;
    do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    while (rooms.has(code) || worlds.has(code));
    return code;
  };

  const openWorld = (online, map, room = null) => {
    const world = new World(newCode(), { ...options.world, online, map, room, report, onEmpty: (w) => worlds.delete(w.code) });
    worlds.set(world.code, world);
    return world;
  };

  const seat = (ws, world, member) => {
    ws.world = world;
    ws.member = member;
  };

  /* What the room browser shows. Only rooms whose host chose to be public, and quick matches. */
  const listRooms = () => [...worlds.values()].filter((w) => w.room?.open || w.online).slice(0, 60).map((w) => ({
    code: w.code, name: w.room?.name ?? w.map.name, map: w.map.id, people: w.people.length, bots: w.room ? (w.room.mode === 'people' ? 0 : w.room.bots) : w.members.length - w.people.length,
    max: w.room?.max ?? WORLD_SIZE, mode: w.room?.mode ?? 'mixed', phase: w.phase, weapons: w.room?.weapons ?? 'all', goal: w.goal, minutes: w.room?.minutes ?? 0, quick: w.online,
  }));

  const enterWorld = (ws, msg, fail) => {
    /* wish is the map someone would like. Older apps don't send one, and "any" means no wish. */
    const wish = typeof msg.map === 'string' && Object.hasOwn(MAPS, msg.map) ? msg.map : null;
    const busiest = (check) => [...worlds.values()].filter((w) => w.online && check(w) && !w.full).sort((a, b) => b.people.length - a.people.length)[0];
    const open = {
      quick: () => openWorld(true, null, { mode: 'people', map: wish ?? 'harbor', max: WORLD_SIZE, bots: 0, open: true }),
      online: () => openWorld(true, wish ?? 'harbor'),
      create: () => (msg.room ? openWorld(false, null, msg.room) : openWorld(false, msg.map)),
    };
    let world;
    if (msg.how === 'join') {
      world = worlds.get(String(msg.code ?? '').toUpperCase());
      if (!world) return fail('No world has that code. Check the four letters.');
      if (world.full) return fail('That world is full. Try again in a moment.');
    } else if (!Object.hasOwn(open, String(msg.how))) return undefined;
    else if (msg.how === 'online') world = busiest((w) => !w.room && (!wish || w.map.id === wish));
    /* With real players only, a game on another map beats waiting alone. The wish then counts as a vote. */
    else if (msg.how === 'quick') world = (wish && busiest((w) => w.room && w.map.id === wish)) || busiest((w) => w.room && w.phase === 'lobby') || busiest((w) => w.room);
    if (!world && worlds.size >= 150) return fail('The server is full. Try again soon.');
    world ??= open[msg.how]();
    return seat(ws, world, world.add({ ws, name: cleanName(msg.name), loadout: msg.loadout, finish: msg.finish, outfit: msg.outfit, purse: ws.purse, owned: bank.owned(ws.purse), level: levelOf(ws.xp ?? 0), wish }));
  };

  const enter = (ws, msg) => {
    const fail = (error) => ws.send(JSON.stringify({ t: 'error', error }));
    if (msg.t === 'create') {
      if (rooms.size >= 2000) return fail('The server is full. Try again soon.');
      const code = newCode();
      const room = { code, players: [], phase: 'lobby', round: 1, endsAt: 0, timer: null, winner: null };
      rooms.set(code, room);
      return addPlayer(room, ws, msg.name);
    }
    ws.tries = (ws.tries ?? 0) + 1;
    if (ws.tries > 15) return ws.close();
    if (msg.t === 'look') {
      const code = String(msg.code ?? '').toUpperCase();
      return ws.send(JSON.stringify({ t: 'kind', kind: worlds.has(code) ? 'world' : rooms.has(code) ? 'duel' : null }));
    }
    if (msg.t === 'rooms') return ws.send(JSON.stringify({ t: 'rooms', list: listRooms() }));
    if (msg.t === 'world') return enterWorld(ws, msg, fail);
    if (msg.t === 'resume' && worlds.has(msg.code)) {
      const world = worlds.get(msg.code);
      const member = world.people.find((m) => m.token === msg.token);
      if (!member) return ws.send(JSON.stringify({ t: 'expired' }));
      const old = world.resume(member, ws);
      seat(ws, world, member);
      if (old && old !== ws) {
        old.member = null;
        old.close();
      }
      return undefined;
    }
    const room = rooms.get(String(msg.code ?? '').toUpperCase());
    if (msg.t === 'join') {
      if (!room) return fail('No duel has that code. Check the four letters.');
      if (room.players.length >= 2) return fail('That duel already has two players.');
      return addPlayer(room, ws, msg.name);
    }
    if (msg.t === 'resume') {
      const p = room?.players.find((x) => x.token === msg.token);
      if (!p) return ws.send(JSON.stringify({ t: 'expired' }));
      clearTimeout(p.grace);
      const old = p.ws;
      p.ws = ws;
      ws.room = room;
      ws.player = p;
      if (old && old !== ws) {
        old.player = null;
        old.close();
      }
      if (room.phase === 'paused' && room.players.every((x) => x.ws)) startRound(room);
      else sync(room);
    }
  };

  const fire = (room, p, msg) => {
    if (!p.loadout.includes(msg.w)) return;
    const weapon = WEAPONS[msg.w];
    const now = Date.now();
    if (now < p.nextFire - JITTER_MS || now < (p.readyAt[msg.w] ?? 0) - JITTER_MS || p.ammo[msg.w] <= 0) return;
    p.nextFire = Math.max(now, p.nextFire) + weapon.interval * (now < p.chillUntil ? CHILL_SLOW : 1);
    p.ammo[msg.w] -= 1;
    const target = room.players.find((x) => x !== p);
    const damage = damageFor(msg.w, msg.z, msg.n, now < p.overUntil);
    send(target, { t: 'incoming', hit: damage > 0, w: msg.w });
    if (!damage) return;
    const absorbed = weapon.pierce ? 0 : Math.min(target.shield, damage);
    target.shield -= absorbed;
    const taken = Math.min(target.hp, damage - absorbed);
    target.hp -= taken;
    const healed = weapon.leech ? Math.min(MAX_HP - p.hp, Math.round(taken * weapon.leech)) : 0;
    p.hp += healed;
    if (weapon.chill) target.chillUntil = now + CHILL_MS;
    if (now >= p.overUntil) p.charge = Math.min(100, p.charge + damage * 0.8);
    if (now >= target.overUntil) target.charge = Math.min(100, target.charge + damage * 0.4);
    broadcast(room, {
      t: 'hit', by: p.id, w: msg.w, damage, zone: msg.z, absorbed, healed, chill: !!weapon.chill, broke: absorbed > 0 && target.shield === 0,
    });
    if (target.hp === 0) endRound(room, p);
    else sync(room);
  };

  const handle = (ws, msg) => {
    if (ws.member) {
      if (msg.t === 'look') return ws.world.restyle(ws.member, msg, bank.owned(ws.purse));
      if (msg.t !== 'leave') return ws.world.handle(ws.member, msg);
      const { world, member } = ws;
      seat(ws, null, null);
      return world.remove(member);
    }
    const { room, player: p } = ws;
    if (!p) return enter(ws, msg);
    if (msg.t === 'leave') {
      ws.player = null;
      ws.room = null;
      return removePlayer(room, p);
    }
    if (msg.t === 'ready' && ['lobby', 'matchEnd'].includes(room.phase)) {
      p.ready = true;
      p.loadout = cleanLoadout(msg.loadout, bank.owned(p.purse));
      p.finish = cleanFinish(msg.finish, bank.owned(p.purse));
      if (room.players.length === 2 && room.players.every((x) => x.ready && x.ws)) {
        room.players.forEach((x) => { x.score = 0; x.charge = 0; });
        room.round = 1;
        room.startedAt = Date.now();
        return startRound(room);
      }
      return sync(room);
    }
    if (room.phase !== 'live') return;
    if (msg.t === 'fire') return fire(room, p, msg);
    if (msg.t === 'reload' && Object.hasOwn(WEAPONS, msg.w)) {
      p.ammo[msg.w] = WEAPONS[msg.w].mag;
      p.readyAt[msg.w] = Date.now() + WEAPONS[msg.w].reload;
      return;
    }
    if (msg.t === 'shield' && !p.shieldUsed) {
      p.shieldUsed = true;
      p.shield = SHIELD_HP;
      return sync(room);
    }
    if (msg.t === 'over' && p.charge >= 100) {
      p.charge = 0;
      p.overUntil = Date.now() + OVER_MS;
      broadcast(room, { t: 'over', by: p.id });
      return sync(room);
    }
    if (msg.t === 'flash' && !p.flashUsed) {
      p.flashUsed = true;
      broadcast(room, { t: 'flash', by: p.id });
      sync(room);
    }
  };

  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 1024 });
  wss.on('connection', (ws, req) => {
    ws.alive = true;
    /* On the website the account comes from the cookie. The app sends it with its first message. */
    ws.pass = ownPage(req) ? credentialOf(req)[0] : null;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.spent = 0;
    ws.on('message', (raw) => {
      const now = Date.now();
      ws.spent = Math.max(0, ws.spent - (now - (ws.heard ?? now)) * 0.08) + 1;
      ws.heard = now;
      if (ws.spent > 240) return ws.terminate();
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return undefined;
      }
      if (!msg || typeof msg !== 'object') return undefined;
      if (msg.t === 'ping') return ws.send(JSON.stringify({ t: 'pong', at: Number(msg.at) || 0 }));
      if (ws.waiting) {
        if (ws.waiting.length < 40) ws.waiting.push(msg);
        return undefined;
      }
      const pass = typeof msg.wallet === 'string' ? msg.wallet : ws.pass;
      if (!pass || ws.purse || ws.asked || ['look', 'rooms'].includes(msg.t)) {
        handle(ws, msg);
        return undefined;
      }
      ws.asked = true;
      ws.waiting = [msg];
      bank.open(pass).then((wallet) => { ws.purse = wallet?.id ?? null; ws.xp = wallet?.xp ?? 0; }).catch((error) => console.error('Wallet did not open:', error.message)).finally(() => {
        const { waiting } = ws;
        ws.waiting = null;
        if (ws.readyState === 1) waiting.forEach((m) => handle(ws, m));
      });
      return undefined;
    });
    ws.on('close', () => {
      if (ws.player) dropped(ws.room, ws.player);
      if (ws.member) ws.world.drop(ws.member);
    });
  });
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.alive) return ws.terminate();
      ws.alive = false;
      ws.ping();
    });
  }, 8000);

  return new Promise((resolve, reject) => {
    http.once('error', (error) => {
      clearInterval(heartbeat);
      reject(error);
    });
    wss.on('error', () => {});
    http.listen(port, () => resolve({
      port: http.address().port,
      rooms,
      worlds,
      close: () => {
        api.close();
        clearInterval(heartbeat);
        wss.clients.forEach((ws) => ws.terminate());
        worlds.forEach((world) => world.close());
        rooms.forEach((room) => {
          clearTimeout(room.timer);
          room.players.forEach((p) => clearTimeout(p.grace));
        });
        wss.close();
        http.close();
        setTimeout(() => worlds.forEach((world) => world.close()), 50);
        setTimeout(() => rooms.forEach((r) => r.players.forEach((p) => clearTimeout(p.grace))), 50);
      },
    }));
  });
}

/* Says in plain words why the database can't be reached. It never repeats the address, because that holds the password. */
export function databaseHelp(error, url = '') {
  const code = error.code ?? '';
  const text = String(error.message);
  if (/@db\.\w+\.supabase\.co\b/.test(url) && ['ENETUNREACH', 'EHOSTUNREACH', 'ENOTFOUND', 'ETIMEDOUT'].includes(code)) return 'DATABASE_URL is the "Direct connection" address of Supabase, and this host can\'t reach it. In Supabase, press Connect, choose "Session pooler" and use that address.';
  if (code === '28P01' || /password authentication failed|tenant or user not found/i.test(text)) return 'The database said no to the user name or password in DATABASE_URL. With the Supabase pooler the user name is postgres.YOUR-PROJECT. Signs like @ or # in the password must be written as %40 or %23.';
  if (/certificate/i.test(text)) return 'The database certificate did not match. Paste the whole file from Supabase into DATABASE_CA, with the BEGIN and END lines.';
  if (error instanceof TypeError || code === 'ERR_INVALID_URL') return 'DATABASE_URL is not a complete address. It looks like postgresql://user:password@host:5432/postgres.';
  return `The database could not be opened: ${code || text}`;
}

export async function fromSettings({ env } = process) {
  const bank = await openBank({ url: env.DATABASE_URL, ca: env.DATABASE_CA, file: join(ROOT, 'data/wallets.json') }).catch((error) => { throw new Error(databaseHelp(error, env.DATABASE_URL), { cause: error }); });
  if (!bank.safe) console.log('No DATABASE_URL, so coins are only kept in data/wallets.json on this computer.');
  if (/_live_/.test(env.STRIPE_SECRET_KEY ?? '') && !bank.safe) console.log('Real sales stay off until DATABASE_URL is set.');
  /* Nobody should link a sign-in to a player that disappears with the next restart. */
  const keeps = bank.safe || !env.RENDER;
  const auth = !keeps ? {} : {
    url: env.SUPABASE_URL, key: env.SUPABASE_PUBLISHABLE_KEY, secret: env.SUPABASE_SECRET_KEY,
    apple: { team: env.APPLE_TEAM_ID, keyId: env.APPLE_KEY_ID, privateKey: env.APPLE_PRIVATE_KEY, bundle: BUNDLE },
  };
  if (!keeps) console.log('Signing in stays off until DATABASE_URL is set.');
  else if (!(auth.url && auth.key && auth.secret)) console.log('Supabase is not set up, so everyone plays as a guest. README.md explains how to turn on Apple, Google and email.');
  return { bank, shop: { stripeKey: env.STRIPE_SECRET_KEY, hookSecret: env.STRIPE_WEBHOOK_SECRET, address: env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL, proxy: !!env.RENDER, appStore: env.APPLE_STORE === 'on' && bank.safe, bundle: BUNDLE, auth } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const settings = await fromSettings().catch((error) => {
    console.error(`\n${error.message}\n`);
    process.exit(1);
  });
  const { port } = await startServer(Number(process.env.PORT) || 3000, settings);
  console.log(`Beam Duel is running on http://localhost:${port}`);
}
