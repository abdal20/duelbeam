export const MAX_HP = 100;
export const SHIELD_HP = 50;
export const ROUND_MS = 90000;
export const WINS_NEEDED = 3;
export const LOADOUT_SIZE = 3;
export const OVER_MS = 5000;
export const OVER_BOOST = 1.5;
export const CHILL_MS = 1500;
export const CHILL_SLOW = 1.6;

export const WEAPONS = {
  sidearm: {
    name: 'Snap', blurb: 'Quick to aim, quick to recharge.', color: 0xffd23e, classic: true,
    damage: 22, interval: 270, mag: 15, reload: 1100, assist: 1, kick: 0.7, range: 0.6,
  },
  magnum: {
    name: 'Sixer', blurb: 'Six heavy blasts. Make them count.', color: 0xff7a3d, classic: true,
    damage: 40, interval: 640, mag: 6, reload: 2200, assist: 0.85, kick: 1.5, range: 0.75,
  },
  smg: {
    name: 'Buzz', blurb: 'Very fast. Best when they are close.', color: 0x6ef2c4, classic: true,
    damage: 9, interval: 85, mag: 32, reload: 1500, auto: true, assist: 1.05, kick: 0.3, range: 0.35, falloff: true,
  },
  carbine: {
    name: 'Ranger', blurb: 'Hold to fire, with solid reach.', color: 0x7fd4ff, classic: true,
    damage: 13, interval: 145, mag: 30, reload: 1800, auto: true, assist: 0.95, kick: 0.45, range: 0.75,
  },
  bullpup: {
    name: 'Triple', blurb: 'Three blasts with every pull.', color: 0xd8ff3e, classic: true,
    damage: 13, interval: 155, mag: 24, reload: 1900, burst: 3, assist: 0.95, kick: 0.45, range: 0.8,
  },
  heavy: {
    name: 'Hopper', blurb: 'Sixty blasts, then a long recharge.', color: 0xff6fb5, classic: true,
    damage: 11, interval: 125, mag: 60, reload: 3400, auto: true, assist: 1, kick: 0.55, range: 0.65,
  },
  pump: {
    name: 'Pumper', blurb: 'Huge up close, weak far away.', color: 0xff5a47, classic: true,
    damage: 50, interval: 950, mag: 5, reload: 2300, assist: 1.6, kick: 1.6, range: 0.2, falloff: true,
  },
  marksman: {
    name: 'Spotter', blurb: 'Slow and strong. Use the 2× zoom.', color: 0xb58cff, classic: true,
    damage: 60, interval: 1500, mag: 5, reload: 2600, assist: 0.7, kick: 1.8, range: 1,
  },
  scout: {
    name: 'Scout', blurb: 'One careful shot at a time, at any distance.', color: 0x5dffa0, classic: true,
    damage: 27, interval: 360, mag: 10, reload: 1900, assist: 0.8, kick: 0.9, range: 0.95,
  },
  wrangler: {
    name: 'Wrangler', blurb: 'Old west lever blaster in wood and brass.', color: 0xffb02e, classic: true,
    damage: 36, interval: 620, mag: 8, reload: 2300, assist: 0.9, kick: 1.2, range: 0.85,
  },
  stomper: {
    name: 'Stomper', blurb: 'A big drum of wide blasts. Hold and walk forward.', color: 0xff7a3d, classic: true,
    damage: 26, interval: 340, mag: 10, reload: 2700, auto: true, assist: 1.5, kick: 1, range: 0.25, falloff: true,
  },
  whirl: {
    name: 'Whirl', blurb: 'Six spinning barrels and ninety blasts.', color: 0x7fd4ff, classic: true,
    damage: 7, interval: 75, mag: 90, reload: 4200, auto: true, assist: 1, kick: 0.25, range: 0.5,
  },
  pulse: {
    name: 'Pulse', blurb: 'Steady and accurate. Good at everything.', color: 0xd8ff3e,
    damage: 20, interval: 260, mag: 12, reload: 1100, assist: 1, kick: 0.6, range: 0.7,
  },
  ripper: {
    name: 'Ripper', blurb: 'Hold the trigger and keep them in your sights.', color: 0xffb02e,
    damage: 9, interval: 105, mag: 30, reload: 1700, auto: true, assist: 0.95, kick: 0.35, range: 0.6,
  },
  longshot: {
    name: 'Longshot', blurb: 'One heavy shot. Aim for the head.', color: 0xff5a47,
    damage: 48, interval: 1050, mag: 4, reload: 2100, assist: 0.75, kick: 1.4, range: 1,
  },
  scatter: {
    name: 'Scatter', blurb: 'Wide blast. Hits much harder up close.', color: 0xff8a3d,
    damage: 42, interval: 760, mag: 6, reload: 1900, assist: 1.7, kick: 1.3, range: 0.25, falloff: true,
  },
  trident: {
    name: 'Trident', blurb: 'Three quick shots with every pull.', color: 0x6ef2c4,
    damage: 12, interval: 165, mag: 18, reload: 1500, burst: 3, assist: 1, kick: 0.4, range: 0.75,
  },
  frost: {
    name: 'Frost', blurb: 'Every hit slows their trigger for a moment.', color: 0x7fd4ff,
    damage: 15, interval: 330, mag: 10, reload: 1400, assist: 1.1, kick: 0.5, range: 0.65, chill: true,
  },
  leech: {
    name: 'Leech', blurb: 'Gives you back half the health it takes.', color: 0xff6fb5,
    damage: 13, interval: 310, mag: 12, reload: 1600, assist: 1, kick: 0.5, range: 0.55, leech: 0.5,
  },
  nova: {
    name: 'Nova', blurb: 'Big energy ball. A near miss still counts.', color: 0xb58cff,
    damage: 34, interval: 1200, mag: 3, reload: 2300, assist: 2.5, kick: 1.6, range: 0.6, flat: true,
  },
  arc: {
    name: 'Arc', blurb: 'Lightning that bends to anyone nearby.', color: 0x8fb4ff,
    damage: 8, interval: 100, mag: 36, reload: 1900, auto: true, assist: 1.9, kick: 0.2, range: 0.25, falloff: true,
  },
  rail: {
    name: 'Rail', blurb: 'Goes straight through shields.', color: 0x5dffa0,
    damage: 42, interval: 1250, mag: 3, reload: 2200, assist: 0.8, kick: 1.5, range: 0.95, pierce: true,
  },
  prism: {
    name: 'Prism', blurb: 'One thin beam that never wobbles.', color: 0xff6fb5,
    damage: 6, interval: 70, mag: 45, reload: 1900, auto: true, assist: 0.85, kick: 0.08, range: 0.85,
  },
  vortex: {
    name: 'Vortex', blurb: 'Throws a tiny storm. Whoever it touches slows down.', color: 0x9a7bff,
    damage: 28, interval: 1000, mag: 4, reload: 2200, assist: 2.3, kick: 1.3, range: 0.6, flat: true, chill: true, fx: 'vortex',
  },
  inferno: {
    name: 'Inferno', blurb: 'A dragon head that breathes fire at anyone close.', color: 0xff6a1a, epic: true,
    damage: 8, interval: 95, mag: 40, reload: 2000, auto: true, assist: 1.7, kick: 0.2, range: 0.25, falloff: true, fx: 'fire',
  },
  starbow: {
    name: 'Starbow', blurb: 'A crossbow that shoots a falling star.', color: 0xfff0a0, epic: true,
    damage: 44, interval: 960, mag: 5, reload: 2000, assist: 0.9, kick: 1.1, range: 1, fx: 'star',
  },
  kraken: {
    name: 'Kraken', blurb: 'Four quick bites. Gives back a little health.', color: 0x3de0c0, epic: true,
    damage: 10, interval: 150, mag: 24, reload: 1800, burst: 4, assist: 1.05, kick: 0.35, range: 0.6, leech: 0.25,
  },
  saturn: {
    name: 'Saturn', blurb: 'Launches a small planet. Close is good enough.', color: 0xffc27a, epic: true,
    damage: 30, interval: 1050, mag: 4, reload: 2100, assist: 2.4, kick: 1.5, range: 0.6, flat: true, fx: 'planet',
  },
  bubbler: {
    name: 'Bubbler', blurb: 'Hold for a stream of bubbles. Very hard to miss.', color: 0x8fe6ff, fun: true,
    damage: 9, interval: 150, mag: 28, reload: 1500, auto: true, assist: 1.8, kick: 0.15, range: 0.4, flat: true, fx: 'bubble',
  },
  party: {
    name: 'Party', blurb: 'A cannon full of confetti. Best at close range.', color: 0xff6fb5, fun: true,
    damage: 46, interval: 820, mag: 4, reload: 1900, assist: 1.8, kick: 1.5, range: 0.2, falloff: true, fx: 'confetti',
  },
  quacker: {
    name: 'Quacker', blurb: 'It is a duck. It shoots ducks.', color: 0xffd23e, fun: true,
    damage: 24, interval: 300, mag: 12, reload: 1200, assist: 1.05, kick: 0.6, range: 0.6, fx: 'duck',
  },
  banana: {
    name: 'Banana', blurb: 'Three slices with every pull. Full of energy.', color: 0xfff03e, fun: true,
    damage: 12, interval: 150, mag: 21, reload: 1500, burst: 3, assist: 1.05, kick: 0.35, range: 0.7, fx: 'banana',
  },
  boombox: {
    name: 'Boombox', blurb: 'Hits everyone close by with a wall of bass.', color: 0xb58cff, fun: true,
    damage: 12, interval: 180, mag: 20, reload: 1700, auto: true, assist: 2.2, kick: 0.5, range: 0.25, falloff: true, fx: 'sound',
  },
  disco: {
    name: 'Disco', blurb: 'A mirror ball that fires every color.', color: 0xff8ae0, fun: true,
    damage: 9, interval: 100, mag: 35, reload: 1700, auto: true, assist: 1, kick: 0.25, range: 0.65, fx: 'rainbow',
  },
};

export const FINISHES = {
  bone: { name: 'Bone', shell: 0xf4eee2, trim: 0x4d3c63 },
  ember: { name: 'Ember', shell: 0xd8412f, trim: 0x2b1a20 },
  tide: { name: 'Tide', shell: 0x2277b8, trim: 0x152536 },
  moss: { name: 'Moss', shell: 0x5d8a3c, trim: 0x20291c },
  gold: { name: 'Gold', shell: 0xe0a92f, trim: 0x33230f },
  night: { name: 'Grape', shell: 0x6a4fc0, trim: 0x241c40 },
  carbon: { name: 'Carbon', shell: 0x17181c, trim: 0x8f979f, kind: 'carbon', b: 0x3c4048, rough: 0.22, metal: 0.35, wear: 0.3, bump: 0.0012 },
  steel: { name: 'Steel', shell: 0xb9bec6, trim: 0x2b2f36, kind: 'brushed', rough: 0.34, metal: 1, wear: 0.5, bump: 0.0008 },
  veteran: { name: 'Veteran', shell: 0x4d6a4a, trim: 0x34322e, kind: 'rust', b: 0x9b9c98, c: 0x7a3c1c, wear: 1, bump: 0.0022 },
  woodland: { name: 'Woodland', shell: 0x5d6b38, trim: 0x25261f, kind: 'camo', b: 0x2f3b22, c: 0x7b5b38, rough: 0.72, metal: 0, wear: 0.7, bump: 0.0012 },
  desert: { name: 'Desert', shell: 0xc9a878, trim: 0x4a3c2c, kind: 'pixels', b: 0xa27f52, c: 0xe8d6b0, rough: 0.72, metal: 0, wear: 0.7, bump: 0.001 },
  arctic: { name: 'Arctic', shell: 0xdfe8ee, trim: 0x3c4652, kind: 'pixels', b: 0x9fb2c0, c: 0x64798a, rough: 0.6, metal: 0, wear: 0.6, bump: 0.001 },
  walnut: { name: 'Walnut', shell: 0x7d431f, trim: 0xb98a3e, kind: 'wood', b: 0x3f2010, rough: 0.34, metal: 0, wear: 0, bump: 0.0009 },
  damascus: { name: 'Damascus', shell: 0xc4cad2, trim: 0x23262c, kind: 'damascus', b: 0x5b626d, metal: 1, wear: 0.2, bump: 0.0008 },
  marble: { name: 'Marble', shell: 0xf2efe9, trim: 0xc99a3c, kind: 'marble', b: 0x8e8f96, c: 0xffc65a, rough: 0.14, metal: 0, wear: 0 },
  royal: { name: 'Royal', shell: 0xffbf47, trim: 0x2c0f1c, kind: 'royal', b: 0x6b3a10, rough: 0.2, metal: 1, wear: 0, bump: 0.0018 },
  chrome: { name: 'Opal', shell: 0xf4f6ff, trim: 0x2a2c3c, kind: 'opal', b: 0xc8c8c8, metal: 1, wear: 0 },
  tiger: { name: 'Tiger', shell: 0xf08a24, trim: 0x1c1512, kind: 'tiger', b: 0x120c0a, c: 0xffe6b8, rough: 0.5, metal: 0, wear: 0.2, bump: 0.0008 },
  dragon: { name: 'Dragon', shell: 0x138a5a, trim: 0xb07a26, kind: 'scales', b: 0x04251a, c: 0x4be08c, wear: 0.2, bump: 0.0028 },
  glacier: { name: 'Glacier', shell: 0xa8e2ff, trim: 0x24506e, kind: 'ice', b: 0x3c8ed0, c: 0x7fd8ff, metal: 0.1, wear: 0, bump: 0.0016 },
  hive: { name: 'Hive', shell: 0x2a2c33, trim: 0x14151a, kind: 'hive', b: 0x141414, c: 0xffa81e, rough: 0.36, metal: 0.6, wear: 0.3, bump: 0.0016 },
  circuit: { name: 'Circuit', shell: 0x0b3b30, trim: 0x20242c, kind: 'circuit', b: 0xd8a94a, c: 0x3dffb0, wear: 0.2, bump: 0.0012 },
  magma: { name: 'Magma', shell: 0x2a211f, trim: 0x15100f, kind: 'magma', b: 0xff2a04, c: 0xffb02a, wear: 0, bump: 0.0036 },
  galaxy: { name: 'Galaxy', shell: 0x0b0a2a, trim: 0x15132e, kind: 'galaxy', b: 0x6a2bd0, c: 0x1f9fe0, wear: 0 },
  donut: { name: 'Donut', shell: 0xff7ab8, trim: 0x7a4a26, kind: 'sprinkles', b: 0xd9975a, metal: 0, wear: 0, bump: 0.0022 },
};

export const OUTFITS = {
  astro: { name: 'Astronaut', blurb: 'One small step, one big jump pad. Free for everyone.' },
  cat: { name: 'Cat', blurb: 'Knocks your things off the shelf. Not sorry. Free for everyone.' },
  dino: { name: 'Dino', blurb: 'Short temper, big smile, no idea what a door is.' },
  bamboo: { name: 'Bamboo', blurb: 'Heavyweight panda. Snacks on his own gear.' },
  gnash: { name: 'Gnash', blurb: 'Hammerhead. Never skips arm day. One gold tooth.' },
  glitch: { name: 'Glitch', blurb: 'An arcade screen that learned to walk. Her face shows her mood.' },
  foxy: { name: 'Foxy', blurb: 'Quick hands, big tail. Count your coins afterwards.' },
  penguin: { name: 'Mr. Freeze', blurb: 'Always overdressed. Looks over his sunglasses when you miss.' },
  yeti: { name: 'Frost', blurb: 'Loves company and snowball fights. Knits his own scarves.' },
  inferno: { name: 'Inferno', blurb: 'A volcano that learned to walk. Lava inside, armor outside.' },
};
export const STARTER = 'astro';
/* Characters that are gone, and what they cost. Whoever bought one gets these coins back. The astronaut is free now, so it is here too. */
export const RETIRED = { astro: 900, cowboy: 600, knight: 700, pumpkin: 700, ninja: 800, pirate: 900, wizard: 1100, samurai: 1200, king: 1500 };
export const RETIRED_NAMES = { astro: 'Astronaut', cowboy: 'Sheriff', knight: 'Knight', pumpkin: 'Pumpkin', ninja: 'Ninja', pirate: 'Captain', wizard: 'Wizard', samurai: 'Samurai', king: 'King' };

export const PRICES = {
  weapon: {
    trident: 300, frost: 400, leech: 500, nova: 500, arc: 450, rail: 600, prism: 500, vortex: 650,
    scout: 400, wrangler: 500, stomper: 550, whirl: 650,
    bubbler: 350, banana: 400, boombox: 500, party: 550, quacker: 600, disco: 650,
    inferno: 900, starbow: 900, kraken: 950, saturn: 1000,
  },
  skin: {
    steel: 250, woodland: 250, desert: 250, arctic: 250, veteran: 300, carbon: 350, walnut: 350, tiger: 400, donut: 400, marble: 450, damascus: 450,
    glacier: 500, dragon: 550, hive: 600, circuit: 600, chrome: 700, royal: 800, magma: 900, galaxy: 900,
  },
  outfit: { dino: 900, bamboo: 1300, gnash: 1300, glitch: 2000, foxy: 800, penguin: 1200, yeti: 1500, inferno: 2500 },
};
export const PACKS = {
  small: { name: 'Handful', coins: 500, cents: 199 },
  medium: { name: 'Bag', coins: 1400, cents: 499 },
  large: { name: 'Chest', coins: 3200, cents: 999 },
  huge: { name: 'Vault', coins: 7000, cents: 1999 },
};
/* What players earn. The server uses these numbers to pay, the game uses them to explain. */
export const EARN = { welcome: 500, tag: 10, botTag: 2, match: 25, win: 75, level: 100, daily: [50, 60, 70, 80, 100, 120, 200] };
/* The most someone can earn by playing in one day. Daily rewards, challenges and level-ups come on top. */
export const LIMITS = { play: 500, room: 200, bot: 120, perFoe: 12, xp: 3000, pickups: 20 };

/* Challenges. count is what the server adds up during matches. real: needs other people. */
export const TASKS = {
  daily: {
    matches3: { text: 'Finish 3 matches', count: 'matches', goal: 3, coins: 100 },
    win1: { text: 'Win a match', count: 'wins', goal: 1, coins: 80 },
    wins2: { text: 'Win 2 matches', count: 'wins', goal: 2, coins: 120 },
    real10: { text: 'Tag 10 real players', count: 'real', goal: 10, coins: 150, real: true },
    bots15: { text: 'Tag 15 bots', count: 'bots', goal: 15, coins: 60 },
    maps3: { text: 'Finish a match on 3 different maps', count: 'maps', goal: 3, coins: 120 },
    maps2: { text: 'Finish a match on 2 different maps', count: 'maps', goal: 2, coins: 80 },
    classic5: { text: 'Get 5 tags with classic weapons', count: 'classic', goal: 5, coins: 70 },
    exotic5: { text: 'Get 5 tags with exotic weapons', count: 'exotic', goal: 5, coins: 70 },
    power5: { text: 'Collect 5 power-ups', count: 'pickups', goal: 5, coins: 60 },
    heads8: { text: 'Land 8 head hits', count: 'heads', goal: 8, coins: 80 },
    bombs2: { text: 'Tag 2 opponents with bombs', count: 'bombs', goal: 2, coins: 90 },
  },
  weekly: {
    matches15: { text: 'Finish 15 matches', count: 'matches', goal: 15, coins: 400 },
    wins6: { text: 'Win 6 matches', count: 'wins', goal: 6, coins: 450 },
    real40: { text: 'Tag 40 real players', count: 'real', goal: 40, coins: 500, real: true },
    tags80: { text: 'Tag 80 opponents', count: 'tags', goal: 80, coins: 350 },
    power25: { text: 'Collect 25 power-ups', count: 'pickups', goal: 25, coins: 250 },
    heads40: { text: 'Land 40 head hits', count: 'heads', goal: 40, coins: 300 },
    days4: { text: 'Finish a match on 4 different days', count: 'days', goal: 4, coins: 350 },
  },
};
const DAY = 864e5;
export const dayOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
/* A week is named after its Monday. Both start at midnight UTC. */
export const weekOf = (now = Date.now()) => dayOf(now - ((new Date(now).getUTCDay() + 6) % 7) * DAY);
export const endOf = (kind, now = Date.now()) => (kind === 'daily' ? Date.parse(dayOf(now)) + DAY : Date.parse(weekOf(now)) + 7 * DAY);
export const periodOf = (kind, now) => (kind === 'daily' ? dayOf(now) : weekOf(now));
/* Everyone gets the same three. They never count the same thing twice, and at most one needs other people. */
export function tasksOf(kind, period) {
  let seed = [...`${kind}${period}`].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const next = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return (seed ^ (seed >>> 13)) >>> 0;
  };
  const left = Object.keys(TASKS[kind]);
  const out = [];
  while (out.length < 3) {
    const [id] = left.splice(next() % left.length, 1);
    const task = TASKS[kind][id];
    if (!out.some((o) => TASKS[kind][o].count === task.count || (TASKS[kind][o].real && task.real))) out.push(id);
  }
  return out.sort((a, b) => TASKS[kind][a].coins - TASKS[kind][b].coins);
}

const CATALOG = { weapon: WEAPONS, skin: FINISHES, outfit: OUTFITS };
export function priceOf(kind, id) {
  if (!Object.hasOwn(CATALOG, kind) || typeof id !== 'string' || !Object.hasOwn(CATALOG[kind], id)) return null;
  return PRICES[kind][id] ?? 0;
}
export const owns = (owned, kind, id) => priceOf(kind, id) === 0 || (priceOf(kind, id) !== null && !!owned?.includes(`${kind}:${id}`));

export const DEFAULT_LOADOUT = ['pulse', 'ripper', 'longshot'];
export const ZONES = { head: 1.6, body: 1, limb: 0.6 };

export function damageFor(id, zone, near = 1, over = false) {
  if (!Object.hasOwn(WEAPONS, id) || !Object.hasOwn(ZONES, zone)) return 0;
  const weapon = WEAPONS[id];
  const close = Number.isFinite(near) ? Math.max(0, Math.min(1, near)) : 0;
  return Math.round(weapon.damage * (weapon.flat ? 1 : ZONES[zone]) * (weapon.falloff ? 0.35 + 0.65 * close : 1) * (over ? OVER_BOOST : 1));
}

export function fullAmmo() {
  return Object.fromEntries(Object.entries(WEAPONS).map(([id, w]) => [id, w.mag]));
}

export function cleanLoadout(list, owned = []) {
  const picks = Array.isArray(list) ? [...new Set(list)].filter((id) => owns(owned, 'weapon', id)) : [];
  return [...new Set([...picks, ...DEFAULT_LOADOUT])].slice(0, LOADOUT_SIZE);
}

export const cleanFinish = (id, owned = []) => (owns(owned, 'skin', id) ? id : 'bone');
export const cleanOutfit = (id, owned = []) => (owns(owned, 'outfit', id) ? id : STARTER);

export const kindOf = (id) => ['classic', 'epic', 'fun'].find((kind) => WEAPONS[id][kind]) ?? 'exotic';
export const WEAPON_SETS = { all: 'All weapons', classic: 'Classic only', exotic: 'Exotic only', epic: 'Epic only', fun: 'Fun only' };
export const BOT_LEVELS = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
export const ROOM_CHOICES = {
  max: [2, 3, 4, 6, 8, 10, 12], bots: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], minutes: [3, 5, 10, 15, 0], goal: [5, 10, 15, 25, 40], respawn: [1, 3, 5, 8],
};
export const ROOM = { mode: 'mixed', name: '', map: 'harbor', max: 8, bots: 3, level: 'normal', minutes: 10, goal: 15, weapons: 'all', bombs: true, powerups: true, powers: true, respawn: 3, open: false, vote: true };

export function cleanRoom(raw, maps) {
  const give = raw && typeof raw === 'object' ? raw : {};
  const room = { ...ROOM };
  for (const [key, list] of Object.entries(ROOM_CHOICES)) if (list.includes(give[key])) room[key] = give[key];
  for (const key of ['bombs', 'powerups', 'powers', 'open', 'vote']) if (typeof give[key] === 'boolean') room[key] = give[key];
  if (maps.includes(give.map)) room.map = give.map;
  if (typeof give.weapons === 'string' && Object.hasOwn(WEAPON_SETS, give.weapons)) room.weapons = give.weapons;
  if (typeof give.level === 'string' && Object.hasOwn(BOT_LEVELS, give.level)) room.level = give.level;
  if (give.mode === 'people') room.mode = 'people';
  room.name = String(give.name ?? '').replace(/[^\p{L}\p{N} '!?_-]/gu, '').trim().slice(0, 20);
  room.bots = room.mode === 'people' ? 0 : Math.min(room.bots, room.max - 1);
  return room;
}

/* The loadout someone may use in a room. Rooms with one kind of weapon lend out what is missing. */
export function roomLoadout(loadout, weapons) {
  if (weapons === 'all') return loadout;
  const allowed = Object.keys(WEAPONS).filter((id) => kindOf(id) === weapons);
  return [...new Set([...loadout.filter((id) => allowed.includes(id)), ...allowed])].slice(0, LOADOUT_SIZE);
}

export const XP = { tag: 10, botTag: 4, win: 100, played: 40, duelWin: 80, duelPlayed: 40 };
export const xpFor = (level) => 60 * (level - 1) * level;
export const levelOf = (xp) => Math.max(1, Math.floor((1 + Math.sqrt(1 + Math.max(0, xp) / 15)) / 2));
