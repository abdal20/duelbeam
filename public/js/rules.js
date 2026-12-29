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
};

export const FINISHES = {
  bone: { name: 'Bone', shell: 0xf4eee2, trim: 0x4d3c63 },
  ember: { name: 'Ember', shell: 0xd8412f, trim: 0x2b1a20 },
  tide: { name: 'Tide', shell: 0x2277b8, trim: 0x152536 },
  moss: { name: 'Moss', shell: 0x5d8a3c, trim: 0x20291c },
  gold: { name: 'Gold', shell: 0xe0a92f, trim: 0x33230f },
  night: { name: 'Grape', shell: 0x6a4fc0, trim: 0x241c40 },
};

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

export function cleanLoadout(list) {
  const picks = Array.isArray(list) ? [...new Set(list)].filter((id) => typeof id === 'string' && Object.hasOwn(WEAPONS, id)) : [];
  return [...new Set([...picks, ...DEFAULT_LOADOUT])].slice(0, LOADOUT_SIZE);
}

export function cleanFinish(id) {
  return typeof id === 'string' && Object.hasOwn(FINISHES, id) ? id : 'bone';
}
