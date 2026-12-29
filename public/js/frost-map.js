/* Frostbite Outpost: the layout. Everything here is shared by the server and the game, so both agree on every wall, hill and tunnel. */
const smooth = (t) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };
const HALF = 46;
const DEEP = -3.2;
export const LAKE = { x: -2, z: 18, rx: 16, rz: 10.5, y: -0.35 };

/* Tunnels are cut into the ground. A ramp goes from height a to height b along its axis. */
const CUTS = [
  { x0: -27, x1: -17, z0: -3.7, z1: -0.3, axis: 'x', a: 0, b: DEEP }, { x0: -17, x1: 19, z0: -3.7, z1: -0.3 }, { x0: 19, x1: 29, z0: -3.7, z1: -0.3, axis: 'x', a: DEEP, b: 0 },
  { x0: -1.7, x1: 1.7, z0: -13, z1: -3.7 }, { x0: -1.7, x1: 1.7, z0: -23, z1: -13, axis: 'z', a: 0, b: DEEP },
  { x0: 14.2, x1: 16.8, z0: -13, z1: -3.7 }, { x0: 14.2, x1: 16.8, z0: -23, z1: -13, axis: 'z', a: 0, b: DEEP },
];
const HILLS = [[-20, -40, 1.5, 7], [38, 22, 2.6, 9], [-39, -14, 2.8, 8], [6, -39, 1.9, 8], [-22, 38, 2.1, 8], [18, 40, 2.3, 8], [39, -8, 2, 7], [-19, 4, 1.1, 4.5], [18, 24, 1.3, 5], [-41, 36, 1.8, 8], [8, 5, 0.7, 4], [-22, -13, 1, 5]];
/* Flat ground for buildings, tunnels, stairs and gates: x0, x1, z0, z1. */
const FLATS = [[-21, 14, -28, -9], [-30, 32, -5.5, 1.5], [-42, -25, 4, 28], [22, 38, -34, -18], [-34, -17, -34, -26], [17, 34, 25, 32], [18, 30, 6, 17], [-5, 1, 1, 36], [12, 25, -26, -9], [-46, -34, -30, -24], [4.6, 8.2, 29.2, 33], [31.6, 35.2, -18.4, -14.8], [-26.4, -22.8, 15.8, 19.4], [23.2, 26.8, 22.2, 25.8]];

const lattice = (() => {
  let s = 4711;
  return Float32Array.from({ length: 4096 }, () => { s = (s * 16807) % 2147483647; return s / 2147483647; });
})();
export function bumps(x, z) {
  const [i, k] = [Math.floor(x), Math.floor(z)];
  const [f, g] = [smooth(x - i), smooth(z - k)];
  const read = (a, b) => lattice[((b & 63) << 6) + (a & 63)];
  return (read(i, k) * (1 - f) + read(i + 1, k) * f) * (1 - g) + (read(i, k + 1) * (1 - f) + read(i + 1, k + 1) * f) * g;
}

export function cutAt(x, z) {
  for (const c of CUTS) {
    if (x <= c.x0 || x >= c.x1 || z <= c.z0 || z >= c.z1) continue;
    if (!c.axis) return DEEP;
    const t = c.axis === 'x' ? (x - c.x0) / (c.x1 - c.x0) : (z - c.z0) / (c.z1 - c.z0);
    return c.a + (c.b - c.a) * t;
  }
  return null;
}

function rawSnow(x, z) {
  let free = 1;
  for (const [x0, x1, z0, z1] of FLATS) free = Math.min(free, smooth(Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) / 4.5));
  let y = (bumps(x / 6 + 9, z / 6 + 9) - 0.35) * 0.55 + (bumps(x / 1.9, z / 1.9) - 0.5) * 0.1;
  for (const [hx, hz, high, wide] of HILLS) {
    const d = Math.hypot(x - hx, z - hz) / wide;
    if (d < 1) y += high * (1 - d * d) ** 2;
  }
  y *= free;
  const shore = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  y += (LAKE.y - y) * smooth((1.24 - shore) / 0.24);
  return y + smooth((Math.max(Math.abs(x), Math.abs(z)) - 41) / 5) * 1.5 * (shore < 1.3 ? 0 : 1);
}

/* The hills are worked out once on a half-metre grid, because walking and shooting read them constantly. */
const CELL = 0.5;
const SIDE = Math.round((HALF * 2 + 8) / CELL) + 1;
const grid = new Float32Array(SIDE * SIDE);
for (let k = 0; k < SIDE; k += 1) for (let i = 0; i < SIDE; i += 1) grid[k * SIDE + i] = rawSnow(i * CELL - HALF - 4, k * CELL - HALF - 4);
export function snowAt(x, z) {
  const u = Math.max(0, Math.min(SIDE - 1.001, (x + HALF + 4) / CELL));
  const v = Math.max(0, Math.min(SIDE - 1.001, (z + HALF + 4) / CELL));
  const [i, k] = [Math.floor(u), Math.floor(v)];
  const [f, g] = [u - i, v - k];
  const at = k * SIDE + i;
  return (grid[at] * (1 - f) + grid[at + 1] * f) * (1 - g) + (grid[at + SIDE] * (1 - f) + grid[at + SIDE + 1] * f) * g;
}

const boxes = [];
const add = (x0, x1, z0, z1, y0, y1, kind, extra) => boxes.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: y0, h: y1 - y0, kind, ...extra });
/* Puts something on the snow, however the ground slopes under it. */
const rest = (x, z, w, d, h, kind, extra) => {
  let low = 99;
  let high = -99;
  for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) { const y = snowAt(x + a * w, z + b * d); low = Math.min(low, y); high = Math.max(high, y); }
  boxes.push({ x, z, w, d, y: low - 0.12, h: high - low + 0.12 + h, kind, ...extra });
};
/* A wall with openings. gaps: [from, to, sill, head] along the wall. */
const wall = (axis, at, from, to, y0, y1, thick, kind, gaps = []) => {
  const piece = (a, b, low, high) => {
    if (b - a < 0.02 || high - low < 0.02) return;
    if (axis === 'x') add(a, b, at - thick / 2, at + thick / 2, low, high, kind);
    else add(at - thick / 2, at + thick / 2, a, b, low, high, kind);
  };
  let done = from;
  for (const [a, b, sill = y0, head = y0 + 2.5] of [...gaps].sort((p, q) => p[0] - q[0])) {
    piece(done, a, y0, y1);
    piece(a, b, y0, sill);
    piece(a, b, head, y1);
    done = b;
  }
  piece(done, to, y0, y1);
};
const flights = [];
const stairs = (x, z, dx, dz, count, rise, run, wide, from = 0) => {
  flights.push({ x, z, dx, dz, long: count * run, high: count * rise, wide });
  for (let i = 0; i < count; i += 1) {
    const [cx, cz] = [x + dx * run * (i + 0.5), z + dz * run * (i + 0.5)];
    const top = from + rise * (i + 1);
    const [w, d] = dx ? [run + 0.02, wide] : [wide, run + 0.02];
    boxes.push({ x: cx, z: cz, w, d, y: Math.max(from - 0.3, top - 0.34), h: Math.min(0.34, rise * (i + 1) + 0.3), kind: 'step' });
  }
};

/* Research lab: two wings with a ramp down to the tunnels between them. */
wall('x', -14.2, -12, 12, 0, 3.6, 0.4, 'lab', [[-8.3, -5.7], [5.7, 8.3], [-4.6, -2.9, 1.1, 2.4], [2.9, 4.6, 1.1, 2.4]]);
wall('x', -25.8, -12, 12, 0, 3.6, 0.4, 'lab', [[-1.4, 1.4], [-9, -5.5, 1.1, 2.4], [5.5, 9, 1.1, 2.4]]);
wall('z', -11.8, -25.6, -14.4, 0, 3.6, 0.4, 'lab', [[-21.3, -18.7]]);
wall('z', 11.8, -25.6, -14.4, 0, 3.6, 0.4, 'lab', [[-18.6, -16]]);
wall('z', 4, -25.6, -14.4, 0, 3.6, 0.25, 'inside', [[-24.6, -22.2], [-18, -15.2]]);
wall('z', -4, -25.6, -14.4, 0, 3.6, 0.25, 'inside', [[-24.6, -22.2], [-19, -17, 1.1, 2.4]]);
add(-12, 12, -26, -14, 3.6, 4, 'roof');
for (const s of [-1, 1]) add(s * 1.95 - 0.15, s * 1.95 + 0.15, -23, -14.4, 0, 0.95, 'rail');
add(-10.9, -9.7, -25.2, -21.8, 0, 1, 'desk');
add(-9.6, -6.4, -17.4, -16.4, 0, 1, 'desk');
add(8.6, 11.2, -25.2, -24.2, 0, 2.2, 'rack');
add(7, 8, -21.6, -19, 0, 1, 'desk');
stairs(-19.3, -24.6, 1, 0, 13, 0.3077, 0.56, 1.8);

/* Radar station, joined to the lab roof by a walkway. */
wall('x', -20.2, 24, 36, 0, 3.4, 0.4, 'lab', [[28.7, 31.3], [33, 34.6, 1.1, 2.3]]);
wall('x', -31.8, 24, 36, 0, 3.4, 0.4, 'lab', [[25.6, 27.4, 1.1, 2.3], [31, 33, 1.1, 2.3]]);
wall('z', 24.2, -31.6, -20.4, 0, 3.4, 0.4, 'lab', [[-27.3, -24.7]]);
wall('z', 35.8, -31.6, -20.4, 0, 3.4, 0.4, 'lab');
add(24, 36, -32, -20, 3.4, 3.8, 'roof');
add(29.2, 31.6, -28.2, -25.8, 3.8, 6, 'dome');
add(25, 26.2, -31.2, -29, 0, 2.2, 'rack');
add(28.6, 31.4, -27.2, -26, 0, 1, 'desk');
add(12, 24, -23, -21, 3.55, 3.88, 'walkway');
for (const x of [18.6, 22]) add(x - 0.15, x + 0.15, -22.15, -21.85, 0, 3.55, 'post');

/* Hangar */
wall('z', -39.7, 6, 26, 0, 4.6, 0.5, 'hangar');
wall('z', -27.3, 6, 26, 0, 4.6, 0.5, 'hangar', [[10.6, 13.4]]);
wall('x', 6.2, -40, -27, 0, 4.6, 0.4, 'hangar', [[-37.4, -29.6, 0, 3.9]]);
wall('x', 25.8, -40, -27, 0, 4.6, 0.4, 'hangar', [[-36, -31, 0, 3.2]]);
add(-40, -27, 6, 26, 4.6, 5.1, 'arch');
add(-36.6, -33.8, 12.4, 18.2, 0, 2.3, 'snowcat');
add(-30.6, -28.4, 20.4, 22.6, 0, 1.2, 'crate');
add(-30.2, -28.8, 18.6, 20, 0, 1.2, 'crate');
add(-38.9, -37.7, 8, 10.4, 0, 1.2, 'crate');

/* Warm cabin by the lake */
wall('x', 8.2, 20, 28, 0, 3, 0.35, 'cabin', [[21.4, 23, 1, 2.2], [25, 27.2]]);
wall('x', 14.8, 20, 28, 0, 3, 0.35, 'cabin', [[22.6, 25.2, 1, 2.2]]);
wall('z', 20.2, 8.4, 14.6, 0, 3, 0.35, 'cabin', [[10.4, 12.8]]);
wall('z', 27.8, 8.4, 14.6, 0, 3, 0.35, 'cabin', [[12, 13.6, 1, 2.2]]);
add(19.6, 28.4, 7.8, 15.2, 3, 3.35, 'plankroof');
add(26, 27.6, 9.6, 11.2, 0, 1.2, 'stove');
add(21.2, 23.6, 13.4, 14.5, 0, 0.8, 'desk');

/* Watch towers with stairs */
const tower = (x, z, way) => {
  add(x - 2.6, x + 2.6, z - 2.6, z + 2.6, 4.7, 5, 'deck');
  for (const a of [-1, 1]) for (const b of [-1, 1]) add(x + a * 2.3 - 0.17, x + a * 2.3 + 0.17, z + b * 2.3 - 0.17, z + b * 2.3 + 0.17, 0, 7.4, 'post');
  add(x - 2.9, x + 2.9, z - 2.9, z + 2.9, 7.4, 7.65, 'cap');
  add(x - 2.6, x + 2.6, z - 2.6, z - 2.45, 5, 5.95, 'rail');
  add(x - 2.6, x + 2.6, z + 2.45, z + 2.6, 5, 5.95, 'rail');
  add(x - way * 2.6 - 0.075, x - way * 2.6 + 0.075, z - 2.45, z + 2.45, 5, 5.95, 'rail');
  add(x + way * 2.52 - 0.075, x + way * 2.52 + 0.075, z + 0.9, z + 2.45, 5, 5.95, 'rail');
  stairs(x + way * (2.6 + 16 * 0.55), z - 1, -way, 0, 16, 0.3125, 0.55, 1.7);
};
tower(-30.5, -30, 1);
tower(30.5, 28.5, -1);

/* Bridge over the frozen lake */
add(-3.6, -0.4, 6.4, 29.6, 2.1, 2.4, 'planks');
stairs(-2, 2.4, 0, 1, 8, 0.3, 0.5, 3);
stairs(-2, 33.6, 0, -1, 8, 0.3, 0.5, 3);
for (const z of [9, 14.6, 21.4, 27]) for (const s of [-1, 1]) add(-2 + s * 1.4 - 0.14, -2 + s * 1.4 + 0.14, z - 0.14, z + 0.14, -0.6, 2.1, 'post');
for (const s of [-1, 1]) for (const [a, b] of [[6.4, 11.6], [15.4, 20.6], [24.4, 29.6]]) add(-2 + s * 1.55 - 0.05, -2 + s * 1.55 + 0.05, a, b, 2.4, 3.2, 'rail');

/* Tunnel walls, roofs and the low walls around the open ramps */
const side = (axis, at, from, to, top = 0) => wall(axis, at, from, to, DEEP - 0.3, top, 0.4, 'concrete');
side('x', -3.9, -17, -1.9); side('x', -3.9, 1.9, 14); side('x', -3.9, 17, 19); side('x', -0.1, -17, 19);
side('x', -3.9, -26.4, -17, 0.9); side('x', -0.1, -26.4, -17, 0.9); side('x', -3.9, 19, 28.4, 0.9); side('x', -0.1, 19, 28.4, 0.9);
side('z', -1.9, -14.4, -4.1); side('z', 1.9, -14.4, -4.1); side('z', -1.9, -23, -14.4); side('z', 1.9, -23, -14.4);
side('z', 14, -13.4, -4.1); side('z', 17, -13.4, -4.1); side('z', 14, -22.4, -13.4, 0.9); side('z', 17, -22.4, -13.4, 0.9);
add(-17, 19, -3.7, -0.3, -0.5, -0.02, 'vault');
add(-1.7, 1.7, -14.4, -3.7, -0.5, -0.02, 'vault');
add(14.2, 16.8, -13.4, -3.7, -0.5, -0.02, 'vault');

/* Cover on the snow */
for (const [x, z, w, d, h] of [[-13, -36, 5, 3.4, 2.8], [-9.6, -34.4, 2.6, 2.4, 1.7], [15.5, -37, 4.4, 3.6, 3.2], [-23, -8.4, 3.4, 2.6, 1.9], [41.5, 5, 3.2, 5, 3], [-42.5, 0, 3, 4.4, 2.6], [9, 38, 4.8, 3.2, 2.7], [-14, 40.5, 4, 2.8, 2.2], [38.5, 34, 3.6, 4, 2.9], [17.4, 7, 2.8, 3.2, 2.2], [-20.5, 32, 3, 2.6, 1.8], [36, -14, 3.2, 2.8, 2.1], [-37, 40, 3.8, 3.4, 2.6], [30, 41, 3, 2.6, 1.9], [-43, -36, 2.8, 3.6, 2.4], [42, -36, 3.2, 3.2, 2.5], [-6, -43, 3.4, 2.2, 2]]) rest(x, z, w, d, h, 'rock');
for (const [x, z, w, d, kind] of [[20, -34.5, 6, 2.4, 'olive'], [-20.5, -37.4, 6, 2.4, 'grey'], [36.5, 14.5, 2.4, 6, 'olive'], [-35, -8.6, 6, 2.4, 'grey'], [12, 34, 2.4, 6, 'grey'], [-32.5, 33.4, 6, 2.4, 'olive'], [40.5, -20, 2.4, 6, 'grey']]) rest(x, z, w, d, 2.5, kind);
for (const [x, z, w, d] of [[-6, -8.6, 4, 0.9], [7.5, -8.4, 3.4, 0.9], [-15.4, -16.6, 0.9, 3.4], [-23, -20.5, 0.9, 3.6], [20.6, -14.4, 3.2, 0.9], [29.8, -13.6, 4, 0.9], [-23.4, 12, 0.9, 3.8], [-22.5, 22.6, 3.4, 0.9], [15.8, 17.4, 0.9, 3.4], [22, 21.8, 3.4, 0.9], [33.6, 7.6, 0.9, 3.4], [6, 32, 3.2, 0.9], [-10.6, 32.4, 3.4, 0.9], [-34, -19, 3.4, 0.9], [2, -31.4, 3.6, 0.9], [28.6, 19.6, 0.9, 3]]) rest(x, z, w, d, 1.05, 'bags');
for (const [x, z, s, h] of [[13.2, -28.4, 1.8, 1.2], [22, -17.6, 1.6, 1.2], [21.2, -30.6, 1.6, 1.2], [-15.6, -11.4, 1.8, 1.2], [-24.6, 29.4, 1.8, 1.2], [31, 4.2, 1.8, 1.2], [18.4, 2.8, 1.6, 1.2], [-9.2, 3.4, 1.8, 1.2], [4.6, 3.8, 1.6, 1.2], [-31.4, 2.6, 1.6, 1.2], [36.8, 26.4, 1.8, 1.2], [-41.6, 14, 1.6, 1.2], [25.4, 35.6, 1.8, 1.2], [-27.6, -21.6, 1.6, 1.2]]) rest(x, z, s, s, h, 'crate');
rest(19.6, -10.2, 2.2, 5, 2.4, 'tank');
rest(-21.4, -15.6, 2.2, 5, 2.4, 'tank');
rest(-9.6, 19.4, 5.8, 2.2, 1.5, 'boat');
export const PINES = [[-32, -40], [-26.6, -36], [-3, -36.6], [24.6, -39], [33, -38], [44, -28.4], [36.6, -3], [43, 16], [33.4, 20.4], [24, 30.4], [41.6, 41], [3.6, 41], [-8.4, 36.4], [-28.6, 40], [-43, 28.6], [-44, 8], [-36, -2.6], [-43.4, -22], [-26.4, -13], [-16.4, -31.6], [27.6, -9.6], [14.8, 26.6], [21.4, 44], [-21.6, 27.6], [30, 12.4], [-15.4, 8.2], [10.8, -31.8], [33.4, 37.6], [-13, 45], [44, -12.6]]
  .filter(([x, z]) => !boxes.some((b) => b.y < 1.5 && Math.abs(x - b.x) < b.w / 2 + 0.7 && Math.abs(z - b.z) < b.d / 2 + 0.7));
PINES.forEach(([x, z]) => rest(x, z, 0.6, 0.6, 4.4, 'trunk'));

/* Walls of ice that break when they are shot or blown up. The server decides when, and tells everyone. */
const ICE = [[15.5, -4.3, 2.6, 0.45, DEEP, 2.68], [15.5, -22.7, 2.6, 0.45, -0.1, 2], [-27.3, 12, 0.5, 2.8, 0, 2.5], [-13, 13.2, 0.7, 3.4, LAKE.y, 1.9], [9.6, 20.4, 0.7, 3.4, LAKE.y, 1.9], [4.4, 12.2, 3.2, 0.7, LAKE.y, 1.7], [-7.6, 25, 3.2, 0.7, LAKE.y, 1.7], [30, -20.2, 2.6, 0.4, 0, 2.5]]
  .map(([x, z, w, d, y, h], id) => ({ x, z, w, d, y: y - 0.02, h: h + 0.02, kind: 'ice', ice: id }));
export const ICE_HP = 90;
export const ICE_BACK = 28000;

const level = (list) => list.map((p) => ({ ...p, y: p.y ?? cutAt(p.x, p.z) ?? snowAt(p.x, p.z) }));
export const FROST = {
  id: 'frost', name: 'Frostbite Outpost', half: HALF, crowd: 8, boxes, flights, ice: ICE, lanes: [], low: DEEP, high: 4.6, footing: 0.3,
  rooms: [[-12, 12, -26, -14, 'tiles'], [24, 36, -32, -20, 'tiles'], [-40, -27, 6, 26, 'slab'], [20, 28, 8, 15, 'planks']],
  land: (x, z) => cutAt(x, z) ?? snowAt(x, z),
  iceAt: (x, z) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.01,
  /* Extra steps for bots: doors, stairs and tunnel mouths. */
  ways: [
    [-28.4, -2, 0], [-22, -2, -1.6], [-16, -2, DEEP], [-9, -2, DEEP], [0, -2, DEEP], [8, -2, DEEP], [18, -2, DEEP], [24, -2, -1.6], [30.4, -2, 0], [0, -8.5, DEEP], [0, -12.4, DEEP], [0, -18, -1.6], [0, -24.2, 0], [0, -27.6, 0],
    [-7, -12.8, 0], [-7, -15.4, 0], [7, -12.8, 0], [7, -15.4, 0], [-13.2, -20, 0], [-10.4, -20, 0], [13, -17.3, 0], [10.4, -17.3, 0], [5.4, -23.4, 0], [2.9, -23.8, 0], [-2.9, -23.8, 0], [-5.4, -23.4, 0], [-5.4, -16, 0], [5.4, -16.6, 0],
    [22.8, -26, 0], [25.6, -26, 0], [33, -24, 0], [-33.5, 4.8, 0], [-33.5, 8, 0], [-33.5, 21.6, 0], [-33.5, 27.4, 0], [-31.6, 15, 0], [18.8, 11.6, 0], [21.6, 11.6, 0], [26.1, 7, 0], [25.2, 12.6, 0],
    [-20.2, -24.6, 0], [-15.6, -24.6, 2.4], [-10.8, -24.2, 4], [-6, -20, 4], [0, -20, 4], [6, -17, 4], [10.8, -22, 4], [15, -22, 3.9], [20, -22, 3.9], [25, -22, 3.8], [27, -24, 3.8], [33.6, -24, 3.8],
    [-18.4, -31, 0], [-23.4, -31, 2.5], [-29, -31, 5], [-31, -29, 5], [18.4, 27.5, 0], [23.4, 27.5, 2.5], [29, 27.5, 5], [31, 29.5, 5],
    [-2, 1.6, 0], [-2, 4.6, 1.2], [-2, 8, 2.4], [-2, 15, 2.4], [-2, 22, 2.4], [-2, 28.4, 2.4], [-2, 31.4, 1.2], [-2, 34.6, 0],
  ],
  spawns: [[40, 38.6], [-41, 41.5], [38.5, -41], [-38, -41], [0, 41], [-1, -40], [42, -3], [-42, 4.6], [34, 23], [-24, 34], [24, -36.8], [-26, -25], [20, 36], [-40.5, -28], [14, -8], [-13.5, 2.6]],
  pickups: level([
    { x: -2, z: 18, y: LAKE.y, kind: 'mega' },
    { x: -8, z: -20, y: 0, kind: 'heal' }, { x: 9.6, z: -16, y: 0, kind: 'shield' }, { x: 32.6, z: -30, y: 0, kind: 'charge' }, { x: -33, z: 23.6, y: 0, kind: 'heal' }, { x: 24.4, z: 11.6, y: 0, kind: 'heal' },
    { x: -30.5, z: -31.4, y: 5, kind: 'shield' }, { x: 30.5, z: 27.2, y: 5, kind: 'charge' }, { x: 15.5, z: -9, y: DEEP, kind: 'shield' }, { x: -10, z: -2, y: DEEP, kind: 'charge' }, { x: 6, z: -20, y: 4, kind: 'charge' },
    { x: 38, z: 8 , kind: 'heal' }, { x: -16, z: 36, kind: 'charge' }, { x: 6, z: -35, kind: 'heal' }, { x: -40.6, z: -9, kind: 'charge' },
  ]),
  pads: level([{ x: 10, z: -11.4, v: 13.4 }, { x: -24.6, z: -30, v: 14.6 }, { x: 25, z: 24, v: 14.6 }, { x: 33.4, z: -16.6, v: 13.2 }, { x: -24.6, z: 17.6, v: 14.8 }, { x: 6.4, z: 30.4, v: 11.8 }]),
  cells: level([{ x: 18.6, z: -14.6 }, { x: 17, z: -7 }, { x: -18.4, z: -14 }, { x: -12.4, z: 6 }, { x: 5.6, z: -2.8, y: DEEP }, { x: -37.8, z: 21, y: 0 }, { x: 31.4, z: -22.4, y: 0 }, { x: 31, z: 17 }, { x: -30, z: -16 }, { x: 14.6, z: 38 }, { x: 27, z: -31.4 + 2.6, y: 0 }]),
  warps: [{ x: 34, z: -26, to: 1 }, { x: -38, z: 24, to: 0 }],
};
