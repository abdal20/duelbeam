/* Neon Harbor: the layout. Everything here is shared by the server and the game, so both agree on every wall, stair, door and moving part. */
const HALF = 40;
const DEEP = -3.2;
export const BED = -2.3;
export const TIDE = -1.7;
export const QUAY = 24;

/* Everything lower than the yard. A ramp goes from height a to height b along its axis. */
export const CUTS = [
  { x0: -19, x1: -15.6, z0: -32, z1: -22, axis: 'z', a: 0, b: DEEP }, { x0: -19, x1: -15.6, z0: -22, z1: -10.4 }, { x0: -15.6, x1: 22.6, z0: -13.8, z1: -10.4 },
  { x0: 22.6, x1: 26, z0: -33, z1: -23, axis: 'z', a: 0, b: DEEP }, { x0: 22.6, x1: 26, z0: -23, z1: -10.4 }, { x0: -10, x1: -3, z0: -19.4, z1: -13.8 },
  { x0: -2, x1: 1.4, z0: -10.4, z1: 14 }, { x0: -2, x1: 1.4, z0: 14, z1: QUAY, axis: 'z', a: DEEP, b: -1.6 },
  { x0: 24, x1: 29.5, z0: 14, z1: QUAY, axis: 'z', a: 0, b: BED }, { x0: -30, x1: 44, z0: QUAY, z1: 44, a: BED, water: true },
];
export function depthAt(x, z) {
  for (const c of CUTS) {
    if (x < c.x0 || x >= c.x1 || z < c.z0 || z >= c.z1) continue;
    if (!c.axis) return c.a ?? DEEP;
    return c.a + (c.b - c.a) * ((z - c.z0) / (c.z1 - c.z0));
  }
  return null;
}
export const wetAt = (x, z, y) => y < TIDE + 0.35 && x > -30 && z > QUAY - 0.2;

const boxes = [];
const add = (x0, x1, z0, z1, y0, y1, kind, extra) => { boxes.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: y0, h: y1 - y0, kind, ...extra }); };
const at = (x, z, w, d, h, kind, y = 0) => { boxes.push({ x, z, w, d, h, y, kind }); };
/* A wall with openings. gaps: [from, to, sill, head] along the wall. */
export const OPENINGS = [];
const wall = (axis, line, from, to, y0, y1, thick, kind, gaps = []) => {
  const piece = (a, b, low, high) => {
    if (b - a < 0.02 || high - low < 0.02) return;
    if (axis === 'x') add(a, b, line - thick / 2, line + thick / 2, low, high, kind);
    else add(line - thick / 2, line + thick / 2, a, b, low, high, kind);
  };
  let done = from;
  for (const [a, b, sill = y0, head = y0 + 2.5] of [...gaps].sort((p, q) => p[0] - q[0])) {
    piece(done, a, y0, y1);
    piece(a, b, y0, sill);
    piece(a, b, head, y1);
    OPENINGS.push({ axis, line, a, b, sill, head, thick, door: sill - y0 < 0.4 });
    done = b;
  }
  piece(done, to, y0, y1);
};
export const flights = [];
const stairs = (x, z, dx, dz, count, rise, run, wide, from = 0, kind = 'step') => {
  flights.push({ x, z, dx, dz, long: count * run, high: count * rise, wide, from });
  for (let i = 0; i < count; i += 1) {
    const [cx, cz] = [x + dx * run * (i + 0.5), z + dz * run * (i + 0.5)];
    const top = from + rise * (i + 1);
    const [w, d] = dx ? [run + 0.02, wide] : [wide, run + 0.02];
    boxes.push({ x: cx, z: cz, w, d, y: Math.max(from - 0.05, top - 0.34), h: Math.min(0.34, rise * (i + 1) + 0.05), kind });
  }
};
const rail = (x0, x1, z0, z1, y, kind = 'rail') => add(x0, x1, z0, z1, y, y + 0.95, kind);

/* Walls that hold the earth back around everything below the yard, worked out from the cuts themselves. */
for (const c of CUTS) {
  const others = CUTS.filter((o) => o !== c);
  const hold = (axis, line, out, from, to) => {
    const past = line + out * 0.05;
    const open = others.filter((o) => (axis === 'x' ? past > o.z0 && past < o.z1 : past > o.x0 && past < o.x1)).map((o) => (axis === 'x' ? [o.x0, o.x1] : [o.z0, o.z1])).sort((p, q) => p[0] - q[0]);
    let done = from;
    const piece = (a, b) => {
      if (b - a < 0.05) return;
      const low = Math.min(c.a ?? DEEP, c.b ?? c.a ?? DEEP) - 0.3;
      const [p, q] = [line, line + out * 0.4].sort((m, n) => m - n);
      const [e, f] = [a === from ? a - 0.4 : a, b === to ? b + 0.4 : b];
      if (axis === 'x') add(a, b, p, q, low, -0.02, 'concrete');
      else add(p, q, depthAt(line + out * 0.05, e + 0.2) === null ? e : a, depthAt(line + out * 0.05, f - 0.2) === null ? f : b, low, -0.02, 'concrete');
    };
    for (const [a, b] of open) {
      piece(done, Math.min(to, a));
      done = Math.max(done, b);
    }
    piece(done, to);
  };
  const flat = c.axis === 'z';
  if (!(flat && c.a === 0)) hold('x', c.z0, -1, c.x0, c.x1);
  if (c.z1 < 41) hold('x', c.z1, 1, c.x0, c.x1);
  hold('z', c.x0, -1, c.z0, Math.min(c.z1, 41));
  if (c.x1 < 41) hold('z', c.x1, 1, c.z0, Math.min(c.z1, 41));
}
/* Tunnel roofs. The yard lies on top of them. */
export const VAULTS = [[-19, -15.6, -24, -10.4], [-15.6, 22.6, -13.8, -10.4], [22.6, 26, -25, -10.4], [-10, -3, -19.4, -13.8], [-2, 1.4, -10.4, 14]];
VAULTS.forEach(([x0, x1, z0, z1]) => add(x0, x1, z0, z1, -0.5, -0.02, 'vault'));
rail(-19.3, -19.15, -32, -24, 0); rail(-15.45, -15.3, -32, -24, 0); rail(-19.3, -15.3, -24, -23.85, 0);
rail(22.3, 22.45, -33, -25, 0); rail(26.15, 26.3, -33, -25, 0); rail(22.3, 26.3, -25, -24.85, 0);
at(-9.2, -17.4, 1, 3, 1.3, 'machine', DEEP); at(-4, -18.6, 1.4, 1, 2, 'panelbox', DEEP);
at(10.6, -13.3, 1.8, 0.7, 1.1, 'crate', DEEP); at(-13, -10.9, 1.8, 0.7, 1.1, 'crate', DEEP);
/* The storm drain runs out into the harbor, with a plank bridge over it. */
add(-2.5, 1.9, 17.4, 20, -0.22, 0.02, 'planks');
add(-1.6, 1, QUAY, QUAY + 0.7, BED - 0.1, -1.95, 'concrete');

/* Cargo warehouse */
wall('x', -15.2, -36, -12, 0, 5.1, 0.4, 'shed', [[-27.4, -22, 0, 3.4], [-33.6, -30.6, 1.3, 2.7]]);
wall('x', -34.8, -36, -12, 0, 5.1, 0.4, 'shed', [[-18.4, -15.8], [-30, -25, 3.9, 4.8]]);
wall('z', -12.2, -34.6, -15.4, 0, 5.1, 0.4, 'shed', [[-23.2, -18.8, 0, 3.2]]);
boxes.pop();
boxes.push(...(() => {
  /* The upper half of the east wall has its own door, onto the catwalk. */
  const list = [];
  const own = boxes.filter((b) => b.kind === 'shed' && Math.abs(b.x + 12.2) < 0.01);
  own.forEach((b) => boxes.splice(boxes.indexOf(b), 1));
  const piece = (a, b, low, high) => list.push({ x: -12.2, z: (a + b) / 2, w: 0.4, d: b - a, y: low, h: high - low, kind: 'shed' });
  piece(-34.6, -31.1, 0, 5.1); piece(-31.1, -28.5, 0, 2.9); piece(-28.5, -23.2, 0, 5.1); piece(-23.2, -18.8, 3.2, 5.1); piece(-18.8, -15.4, 0, 5.1);
  OPENINGS.push({ axis: 'z', line: -12.2, a: -31.1, b: -28.5, sill: 3.2, head: 5.1, thick: 0.4, door: true });
  return list;
})());
wall('z', -35.8, -34.6, -15.4, 0, 5.1, 0.4, 'shed', [[-20.6, -18.2]]);
for (const [x0, x1, z0, z1] of [[-36.2, -26, -35.2, -14.8], [-23, -11.8, -35.2, -14.8], [-26, -23, -35.2, -26.4], [-26, -23, -23.4, -14.8]]) add(x0, x1, z0, z1, 5.1, 5.4, 'shedroof');
add(-35.6, -12.4, -34.6, -31.4, 2.9, 3.2, 'grate'); add(-15.2, -12.4, -31.4, -28.4, 2.9, 3.2, 'grate');
stairs(-34.7, -26.4, 0, -1, 10, 0.32, 0.5, 1.7);
rail(-33.7, -15.2, -31.5, -31.38, 3.2); rail(-15.3, -15.18, -31.4, -28.4, 3.2); rail(-15.2, -12.4, -28.5, -28.38, 3.2);
for (const [x, z, w, d, h] of [[-31.2, -21.4, 1.3, 6.4, 3.4], [-21.4, -27.2, 1.3, 5.6, 3.4], [-28, -29.4, 5, 1.3, 2.5]]) at(x, z, w, d, h, 'rack');
at(-14.2, -26.6, 2.2, 1.6, 1.2, 'crate'); at(-33.9, -16.8, 2.2, 1.6, 1.2, 'crate'); at(-20.2, -17.2, 1.8, 1.8, 1.2, 'crate');
at(-26.6, -20.6, 1.5, 2.8, 2, 'lifter');

/* Maintenance garage */
wall('x', -21.2, 14, 36, 0, 4, 0.4, 'depot', [[16.2, 21, 0, 3.3], [28, 32.8, 0, 3.3]]);
wall('x', -35.8, 14, 36, 0, 4, 0.4, 'depot', [[17.6, 20.2], [29.6, 32.6, 1.3, 2.6]]);
wall('z', 14.2, -35.6, -21.4, 0, 4, 0.4, 'depot', [[-26.4, -23.8]]);
wall('z', 35.8, -35.6, -21.4, 0, 4, 0.4, 'depot', [[-31.4, -28.8]]);
add(13.6, 36.4, -36.2, -20.8, 4, 4.3, 'depotroof');
at(31.2, -25.4, 2.4, 5.4, 2.4, 'truck'); at(34.8, -24, 1.2, 3.4, 1, 'desk'); at(15.2, -32.4, 1.3, 4, 2.2, 'rack'); at(28.4, -34.6, 2.6, 1.2, 1, 'desk'); at(33.8, -34.2, 1.6, 1.6, 1.2, 'crate');
stairs(12.7, -21.9, 0, -1, 14, 0.3072, 0.5, 1.7);
add(11.8, 13.6, -31, -28.9, 4, 4.3, 'grate');

/* Central cargo-loading station: a raised base, a ring deck and the crane top */
add(-9, 9, -7, 5, 0, 1.05, 'base');
for (const s of [-1, 1]) { stairs(s * 10.35, -1, -s, 0, 3, 0.35, 0.45, 4.4, 0, 'curb'); }
stairs(2, 6.35, 0, -1, 3, 0.35, 0.45, 4, 0, 'curb'); stairs(-5, 6.35, 0, -1, 3, 0.35, 0.45, 4, 0, 'curb'); stairs(5.4, -8.35, 0, 1, 3, 0.35, 0.45, 4, 0, 'curb');
for (const x of [-4.4, 5.6]) for (const z of [-5.2, 2]) at(x, z, 0.5, 0.5, 2.15, 'post', 1.05);
at(0.2, -1.6, 2.2, 2.2, 4.05, 'mast', 1.05);
add(-4.9, 6.1, -5.7, 2.5, 2.9, 3.2, 'grate');
stairs(-8.05, -4.6, 1, 0, 7, 0.3072, 0.45, 1.7, 1.05);
stairs(5.7, -4.6, -1, 0, 7, 0.3143, 0.45, 1.5, 3.2);
add(-2.2, 2.55, -5.4, 0.8, 5.1, 5.4, 'grate');
rail(-4.9, -4.78, -3.7, 2.5, 3.2); rail(-4.9, 4.4, 2.38, 2.5, 3.2); rail(5.98, 6.1, -2, 0.4, 3.2); rail(-4.9, -1.1, -5.7, -5.58, 3.2); rail(1.5, 6.1, -5.7, -5.58, 3.2);
rail(-2.2, -2.08, -5.4, 0.8, 5.4); rail(-2.2, 2.55, -5.4, -5.28, 5.4); rail(-2.2, 2.55, 0.68, 0.8, 5.4);
at(-7.4, 2.9, 1.8, 1.8, 1.2, 'crate', 1.05); at(7.5, -5.2, 1.6, 1.6, 1.2, 'crate', 1.05); at(3.4, -0.6, 1.2, 2.4, 1.3, 'console', 1.05);
/* The balcony where the hanging cargo platform stops */
add(4.4, 11.6, 0.4, 7.2, 2.4, 2.7, 'grate');
add(6.1, 6.9, 0.52, 2.5, 2.7, 2.95, 'grate');
stairs(16.6, 5.9, -1, 0, 9, 0.3, 0.555, 1.8);
for (const [x, z] of [[11.2, 0.8], [11.2, 6.8], [4.8, 6.8]]) at(x, z, 0.35, 0.35, 2.4, 'post');
rail(11.48, 11.6, 0.4, 4.9, 2.7); rail(6.1, 11.6, 0.4, 0.52, 2.7); rail(4.4, 4.52, 2.6, 7.2, 2.7);

/* Catwalks between the warehouse, the loading station and the garage roof */
add(-12.4, 10.2, -30.6, -29, 2.9, 3.2, 'grate');
stairs(10.2, -29.8, 1, 0, 4, 0.275, 0.45, 1.6, 3.2);
add(-0.8, 1.2, -29, -5.7, 2.9, 3.2, 'grate');
for (const [x, z] of [[-7, -29.8], [5.6, -29.8], [0.2, -23.6], [0.2, -17]]) at(x, z, 0.4, 0.4, 2.9, 'post');
rail(-12.4, 10.2, -30.6, -30.48, 3.2); rail(-12.4, -0.8, -29.12, -29, 3.2); rail(1.2, 10.2, -29.12, -29, 3.2); rail(-0.8, -0.68, -29, -16.6, 3.2); rail(1.08, 1.2, -29, -16.6, 3.2); rail(-0.8, -0.68, -13.6, -5.7, 3.2); rail(1.08, 1.2, -13.6, -5.7, 3.2);

/* Harbor control tower */
add(24, 34.4, -7.4, 3, 5.1, 5.4, 'deck');
for (const x of [24.5, 33.9]) for (const z of [-6.9, 2.5]) at(x, z, 0.7, 0.7, 5.1, 'post');
wall('x', -4.8, 27, 32.6, 0, 5.1, 0.35, 'tower', [[28.6, 31]]); wall('x', 0.8, 27, 32.6, 0, 5.1, 0.35, 'tower', [[28.6, 31]]);
wall('z', 27, -4.6, 0.6, 0, 5.1, 0.35, 'tower', [[-3.4, -0.6, 1.2, 2.4]]); wall('z', 32.6, -4.6, 0.6, 0, 5.1, 0.35, 'tower');
at(31.7, -2, 1, 2.6, 1, 'desk');
wall('x', -5.4, 26.4, 32.8, 5.4, 8.1, 0.25, 'tower', [[27, 32.2, 6.4, 7.7]]); wall('x', 1, 26.4, 32.8, 5.4, 8.1, 0.25, 'tower', [[30.6, 32.6, 5.4, 7.7], [27, 30.2, 6.4, 7.7]]);
wall('z', 26.4, -5.3, 0.9, 5.4, 8.1, 0.25, 'tower', [[-2.8, -0.2, 5.4, 7.7], [-4.9, -3.2, 6.4, 7.7]]); wall('z', 32.8, -5.3, 0.9, 5.4, 8.1, 0.25, 'tower', [[-4.6, 0.2, 6.4, 7.7]]);
add(25.9, 33.3, -5.9, 1.5, 8.1, 8.4, 'towerroof');
at(29.6, -4.5, 4.6, 0.9, 1, 'console', 5.4);
stairs(33, 12, 0, -1, 18, 0.3, 0.5, 1.8);
rail(24, 24.12, -3.9, -2.8, 5.4); rail(24, 24.12, 0.2, 3, 5.4); rail(24, 34.4, -7.4, -7.28, 5.4); rail(34.28, 34.4, -7.4, 3, 5.4); rail(24, 32, 2.88, 3, 5.4);

/* Two small offices with a walkway between their roofs */
const office = (z0, z1, doors) => {
  wall('z', -27.2, z0, z1, 0, 3, 0.35, 'office', doors.east); wall('z', -37.8, z0, z1, 0, 3, 0.35, 'office', [[(z0 + z1) / 2 - 1.2, (z0 + z1) / 2 + 1.2, 1.1, 2.3]]);
  wall('x', z0 + 0.17, -37.6, -27.4, 0, 3, 0.35, 'office', doors.north); wall('x', z1 - 0.17, -37.6, -27.4, 0, 3, 0.35, 'office', doors.south);
};
office(-10, -2, { east: [[-7.2, -4.8]], north: [[-31.2, -28.8], [-36, -33.4, 1.1, 2.3]], south: [[-36.6, -34.4], [-31.4, -28.6, 1.1, 2.3]] });
wall('z', -32.8, -9.65, -2.35, 0, 3, 0.2, 'inside', [[-5.4, -3]]);
add(-38.1, -26.9, -10.3, -0.2, 3, 3.3, 'officeroof');
office(7, 15, { east: [[9.6, 12]], north: [[-31.2, -28.8], [-36, -33.4, 1.1, 2.3]], south: [[-36.6, -34.4], [-31.6, -28.8, 1.1, 2.3]] });
wall('z', -32.8, 7.35, 14.65, 0, 3, 0.2, 'inside', [[8, 10.4]]);
add(-38.1, -26.9, 6.7, 15.3, 3, 3.3, 'officeroof');
add(-37.4, -35.4, -0.2, 6.7, 3, 3.3, 'grate');
stairs(-21.9, -1.2, -1, 0, 10, 0.33, 0.5, 1.6);
at(-32, -8, 0.9, 2.2, 0.85, 'desk'); at(-36.9, -6.4, 0.9, 2.2, 0.85, 'desk'); at(-34.2, -9.2, 1.4, 0.5, 2, 'cabinet'); at(-28.3, 13.6, 1, 2, 0.85, 'desk'); at(-37, 10.9, 0.9, 2.2, 0.85, 'desk'); at(-33.4, 13.2, 0.5, 1.4, 2, 'cabinet');

/* Container yard, west: one container is open at both ends */
add(-22.4, -16, 4.4, 4.52, 0, 2.6, 'shell'); add(-22.4, -16, 6.88, 7, 0, 2.6, 'shell'); add(-22.4, -16, 4.4, 7, 2.48, 2.6, 'shell');
at(-19.4, -8.6, 6, 2.4, 2.6, 'pink'); at(-13.6, 9.4, 2.4, 6, 2.6, 'orange'); at(-13.6, 9.4, 2.4, 6, 2.6, 'blue', 2.6); at(-20.6, 17.6, 6, 2.4, 2.6, 'lime');
at(-24.4, 9.6, 1.5, 2.8, 2, 'lifter'); at(-8.6, 11.6, 2.4, 2.4, 2.9, 'silo'); at(-8.6, 14.6, 2.4, 2.4, 2.9, 'silo'); at(-22.2, -11.2, 1.8, 1.8, 1.2, 'crate'); at(-13, 1.6, 1.8, 1.8, 1.2, 'crate'); at(-17.4, 12.6, 1.8, 1.8, 1.2, 'crate');
/* Yard, east */
at(17.4, -6.4, 2.4, 6, 2.6, 'blue'); at(18.8, 13.4, 6, 2.4, 2.6, 'orange'); at(36.6, 9.4, 2.4, 6, 2.6, 'pink'); at(15, -15.6, 3.4, 1.7, 1.7, 'machine'); at(27.4, 8.8, 3.6, 1.8, 1.7, 'machine'); at(21.2, 7.4, 1.6, 1.6, 1.4, 'reel'); at(36.4, -12.6, 2, 2, 1.2, 'crate'); at(12.6, 10.6, 1.8, 1.8, 1.2, 'crate'); at(33.6, 18, 2.2, 1.6, 1.2, 'crate'); at(37.2, 19.6, 1.8, 1.8, 1.2, 'crate');
/* The north lane, between the big buildings */
at(-7.2, -36, 2.4, 2.4, 2.9, 'silo'); at(4.6, -35.6, 6, 2.4, 2.6, 'lime'); at(7.6, -25, 2, 2, 1.2, 'crate'); at(-7.4, -25.2, 3.4, 1.7, 1.7, 'machine');
/* Quay: legs of the two portal cranes, cable reels and mooring posts */
export const CRANES = [{ x: -14.5, z: 20.2 }, { x: 18.8, z: 20.2 }];
for (const c of CRANES) for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(c.x + sx * 4.2, c.z + sz * 2.6, 0.8, 0.8, 9, 'leg');
for (const [x, z, y, h] of [[5.4, 15, 0, 7], [10.4, 15, 0, 7], [5.2, 34.6, 2.4, 4.6], [10.6, 34.6, 2.4, 4.6]]) at(x, z, 0.4, 0.4, h, 'leg', y);
at(-25.6, 21.8, 1.6, 1.6, 1.4, 'reel'); at(8.8, 21.6, 1.6, 1.6, 1.4, 'reel');
for (const x of [-27, -18.4, -8, 10.1, 21.4]) at(x, 23.3, 0.5, 0.5, 0.6, 'bollard');

/* Waterfront: stone stairs, the fishing pier in the west and the timber pier in the east */
stairs(-24, 25.1, -1, 0, 7, 0.3286, 0.5, 1.9, BED, 'curb');
add(-30, -27.5, QUAY, 26.05, BED - 0.1, 0, 'concrete');
at(-38.2, 30, 2.4, 6, 2.6, 'blue'); at(-33.6, 34.6, 2.2, 3.2, 1.1, 'nets'); at(-32, 29, 1.8, 1.8, 1.2, 'crate');
wall('x', 35.4, -39.8, -35.4, 0, 2.7, 0.2, 'hut', [[-38.6, -36.4, 0, 2.3]]); wall('z', -35.4, 35.5, 39.8, 0, 2.7, 0.2, 'hut', [[36.6, 38.8, 0, 2.3]]); add(-40, -35, 35, 40, 2.7, 2.95, 'hutroof');
add(31.6, 40, QUAY - 0.1, 38, -0.28, 0, 'planks');
for (const x of [32.2, 39.4]) for (const z of [26, 31.6, 37.4]) at(x, z, 0.5, 0.5, 2.6, 'pile', BED - 0.1);
at(37.8, 27, 2.2, 1.8, 1.1, 'nets'); at(33.4, 33, 1.8, 1.8, 1.2, 'crate'); at(38.6, 35.6, 1.6, 1.6, 1.4, 'reel');
stairs(27.7, 37, 1, 0, 7, 0.3286, 0.55, 1.8, BED);

/* The cargo ship. Its hold is open to the deck and to a door in its side. */
add(-28, -16.4, 30, 40, BED - 0.2, 2.1, 'hull'); add(8.4, 19, 30, 40, BED - 0.2, 2.1, 'hull'); add(19, 22.4, 31.6, 40, BED - 0.2, 2.1, 'hull'); add(22.4, 25.8, 33.2, 38.6, BED - 0.2, 2.1, 'hull');
add(-16.4, 8.4, 30, 40, BED - 0.2, -0.5, 'hull');
wall('x', 30.2, -16.4, 8.4, -0.5, 2.1, 0.4, 'hull', [[3, 5.6, -0.5, 1.95]]); add(-16.4, 8.4, 39.6, 40, -0.5, 2.1, 'hull');
for (const [x0, x1, z0, z1] of [[-28, -9, 30, 40], [1, 19, 30, 40], [-9, 1, 30, 33], [-9, 1, 37, 40], [19, 22.4, 31.6, 40], [22.4, 25.8, 33.2, 38.6]]) add(x0, x1, z0, z1, 2.1, 2.4, 'shipdeck');
stairs(-4.5, 33.75, -1, 0, 10, 0.29, 0.45, 1.5, -0.5);
add(3, 5.6, QUAY - 0.1, 30, -0.45, -0.2, 'planks');
for (const x of [-15, 12]) stairs(x, QUAY, 0, 1, 8, 0.3, 0.75, 2.2, 0, 'gang');
at(-12.8, 37.6, 5, 2.4, 2.4, 'orange', -0.5); at(5.6, 36.8, 2.4, 5, 2.4, 'lime', -0.5); at(-14.6, 32, 1.8, 1.8, 1.2, 'crate', -0.5); at(-1.6, 38.4, 1.8, 1.8, 1.2, 'crate', -0.5);
wall('z', -19.2, 32.2, 39.8, 2.4, 5.1, 0.3, 'cabin', [[34, 36.4, 2.4, 4.8], [36.9, 38.9, 3.4, 4.6]]); wall('z', -27.4, 32.2, 39.8, 2.4, 5.1, 0.3, 'cabin', [[34.4, 37.4, 3.4, 4.6]]);
wall('x', 32.2, -27.5, -19.1, 2.4, 5.1, 0.3, 'cabin', [[-24.6, -22.2, 2.4, 4.8]]); wall('x', 39.8, -27.5, -19.1, 2.4, 5.1, 0.3, 'cabin');
add(-27.8, -18.8, 31.8, 40, 5.1, 5.4, 'cabinroof');
stairs(-13.8, 38.9, -1, 0, 10, 0.3, 0.5, 1.6, 2.4);
at(-26.4, 38.6, 1.4, 1.6, 0.9, 'desk', 2.4); at(-25.6, 36, 2, 2, 2.6, 'stack', 5.4);
at(13.6, 37.8, 6, 2.4, 2.6, 'blue', 2.4); at(5.2, 32.2, 2.6, 1.6, 1.2, 'winch', 2.4); at(-13, 32.3, 2.4, 1.6, 1.2, 'winch', 2.4); at(17.6, 32.4, 1.8, 1.8, 1.2, 'crate', 2.4); at(-11.4, 35.4, 1.6, 1.6, 1.2, 'crate', 2.4); at(21.6, 36, 1.4, 2.2, 1.1, 'winch', 2.4);
rail(-28, -22, 30, 30.12, 2.4); rail(-19.2, -16.3, 30, 30.12, 2.4); rail(-13.7, 5.9, 30, 30.12, 2.4); rail(13.3, 19, 30, 30.12, 2.4); rail(-9.1, -9, 34.6, 37, 2.4); rail(-9, 1, 36.9, 37.02, 2.4); rail(1, 1.1, 33, 35, 2.4);
rail(-18.8, 19, 39.86, 40, 2.4); rail(-28, -27.86, 30, 32, 2.4);

for (let i = boxes.length - 1; i >= 0; i -= 1) if (boxes[i].w <= 0.02 || boxes[i].d <= 0.02 || boxes[i].h <= 0.02) boxes.splice(i, 1);

/* Wooden cargo boxes that break when they are shot or blown up. The server decides when, and tells everyone. Several of them hide a way through. */
export const CARGO_HP = 60;
const CARGO = [[7.1, 31.6, 1.5, 1.5, -0.5], [-6.4, -13.4, 1.4, 1.4, DEEP], [25.2, -20.4, 1.4, 1.4, DEEP], [-1.2, 11.6, 1.4, 1.4, DEEP], [-24.6, -31.2 + 4.2, 1.4, 1.4, 0], [-31.4, 11.2, 1.3, 1.3, 0], [35.8, -3.6, 1.6, 1.6, 0], [19, -28.6, 1.6, 1.6, 0], [-17.6, 37, 1.5, 1.5, 2.4], [9.6, 34.4, 1.6, 1.6, 2.4], [-22, 1.6, 1.6, 1.6, 0], [35.4, 31.2, 1.5, 1.5, 0], [10.6, -10.6, 1.6, 1.6, 0], [-29.8, -30, 1.4, 1.4, 3.2]]
  .map(([x, z, w, d, y], id) => ({ x, z, w, d, y, h: 1.5, kind: 'cargo', ice: id }));

/* Moving parts. Where each one is depends only on the server's clock, so everyone sees the same thing without any messages. */
const swing = (t, cycle, rest) => {
  const p = ((t % cycle) + cycle) % cycle;
  const move = cycle / 2 - rest;
  if (p < rest) return 0;
  if (p < cycle / 2) return ease((p - rest) / move);
  if (p < cycle / 2 + rest) return 1;
  return 1 - ease((p - cycle / 2 - rest) / move);
};
const ease = (v) => (v < 0.08 ? (v * v) / 0.1472 : v > 0.92 ? 1 - ((1 - v) * (1 - v)) / 0.1472 : (v - 0.04) / 0.92);
export const GEAR = {
  lift: { box: { w: 2.6, d: 2.6, h: 0.16, kind: 'lift' }, at: (t) => ({ x: 22.65, z: -5.2, y: -0.02 + swing(t, 15, 3) * 5.26 }) },
  sled: { box: { w: 3.4, d: 3, h: 0.24, kind: 'sled' }, at: (t) => ({ x: 7.9, z: 8.8 + swing(t, 34, 4) * 23, y: 2.46 }) },
  jack: { box: { w: 2.4, d: 4.2, h: 0.2, kind: 'jack' }, at: (t) => ({ x: 18.6, z: -25.2, y: swing(t + 5, 18, 5) * 1.7 }) },
};
/* The light bridge from the tower to the crane top goes out for a few seconds, after a warning. */
export const LIGHT = { x: 13.3, z: -1.3, w: 21.7, d: 2, y: 5.28, h: 0.12, kind: 'light', on: 17000, off: 6000, warn: 3000 };
export const lightAt = (now) => { const p = now % (LIGHT.on + LIGHT.off); return p < LIGHT.on ? (p > LIGHT.on - LIGHT.warn ? 0.5 : 1) : 0; };
/* Conveyor belts carry whoever stands on them. */
export const BELTS = [{ x: 0.6, z: -21, w: 22, d: 1.8, y: 0.32, vx: 1.7, vz: 0 }, { x: -23.6, z: -18.2 - 0, w: 1.4, d: 0, y: 0, vx: 0, vz: 0 }].filter((b) => b.d > 0);
BELTS.forEach((b) => boxes.push({ x: b.x, z: b.z, w: b.w, d: b.d, y: 0, h: b.y, kind: 'belt' }));
/* Warehouse doors that open by themselves. */
export const DOORS = [{ x: -24.7, z: -15.2, w: 5.4, d: 0.24, y: 0, h: 3.4 }, { x: -12.2, z: -21, w: 0.24, d: 4.4, y: 0, h: 3.2 }].map((d, id) => ({ ...d, kind: 'door', door: id, soft: true }));

const low = (list) => list.map((p) => ({ ...p, y: p.y ?? depthAt(p.x, p.z) ?? 0 }));
export const HARBOR = {
  id: 'harbor', name: 'Neon Harbor', half: HALF, crowd: 8, boxes, flights, ice: CARGO, lanes: [{ x: -11, z: -6, w: 3, d: 12 }, { x: 13.4, z: 17, w: 3, d: 9 }], low: DEEP, high: 0.05, footing: 0.3,
  doors: DOORS, gear: GEAR, light: LIGHT, belts: BELTS,
  /* x0, x1, z0, z1, floor, bottom, top. The first eight are lit as rooms. */
  rooms: [[-36, -12, -35, -15, 'slab', -0.3, 5.1], [14, 36, -36, -21, 'slab', -0.3, 4], [-37.8, -27.2, -10, -2, 'tiles', -0.1, 3], [-37.8, -27.2, 7, 15, 'tiles', -0.1, 3], [26.4, 32.8, -5.4, 1, 'tiles', 5.3, 8.1], [27, 32.6, -4.8, 0.8, 'tiles', -0.1, 5.1], [-27.4, -19.2, 32.2, 39.8, 'tiles', 2.35, 5.1], [-16.4, 8.4, 30.2, 39.8, 'steel', -0.55, 2.1]],
  /* Which rooms have warm lamps, and how bright they are. */
  warm: [false, true, true, true, false, false, true, true], bright: [1, 1.05, 1, 1, 0.55, 0.8, 0.9, 0.95],
  land: (x, z) => depthAt(x, z) ?? 0,
  /* Extra steps for bots: doors, stairs, tunnels, roofs and the ship. */
  ways: [
    [-17.3, -33.4, 0], [-17.3, -31, -0.3], [-17.3, -27, -1.6], [-17.3, -21, DEEP], [-17.3, -16, DEEP], [-17.3, -12.1, DEEP], [-11, -12.1, DEEP], [-7, -12.1, DEEP], [-7.4, -15.6, DEEP], [-0.3, -12.1, DEEP], [6, -12.1, DEEP], [12, -12.1, DEEP], [18, -12.1, DEEP], [24.3, -12.1, DEEP], [24.3, -17.6, DEEP], [24.3, -23.4, DEEP], [24.3, -28, -1.6], [24.3, -32, -0.3], [24.3, -34.4, 0],
    [-0.3, -7, DEEP], [-0.3, -1, DEEP], [-0.3, 5, DEEP], [-0.3, 9.6, DEEP], [-0.3, 13.4, DEEP], [-0.3, 18.6, -2.4], [-0.3, 23.2, -1.7],
    [-24.7, -13, 0], [-24.7, -16.8, 0], [-10.4, -21, 0], [-13.8, -21, 0], [-17.1, -37.4, 0], [-34.4, -19.4, 0], [-37.8, -19.4, 0], [-25, -24.8, 0], [-34.7, -25.4, 0], [-34.7, -28.9, 1.6], [-34.7, -32.4, 3.2], [-31, -33, 3.2], [-25, -33, 3.2], [-19, -33, 3.2], [-13.8, -32.8, 3.2], [-13.8, -29.8, 3.2], [-10.6, -29.8, 3.2], [-5, -29.8, 3.2], [0.2, -29.8, 3.2], [5, -29.8, 3.2], [9.2, -29.8, 3.2], [12.7, -29.9, 4.3], [15.4, -29.9, 4.3], [0.2, -25, 3.2], [0.2, -19, 3.2], [0.2, -13, 3.2], [0.2, -7, 3.2], [0.2, -4.6, 3.2], [-3.4, -4.6, 3.2], [-3.4, 0.6, 3.2],
    [18.6, -19.6, 0], [18.6, -22.2, 0], [30.4, -19.6, 0], [33.4, -22.4, 0], [33.3, -26, 0], [33.4, -29.8, 0], [18.9, -34.6, 0], [18.9, -37.4, 0], [34.4, -30.1, 0], [37.8, -30.1, 0], [15.6, -25.1, 0], [12.7, -20.8, 0], [12.7, -25, 2.1], [16, -23, 4.3], [21, -29, 4.3], [27, -24, 4.3], [33, -31, 4.3], [30, -27.5, 4.3], [20, -25, 4.3],
    [-10.8, -1, 0], [-8.2, -1, 1.05], [10.9, -1, 0], [8.2, -1, 1.05], [2, 7.2, 0], [2, 4, 1.05], [-5, 7.2, 0], [-5, 4, 1.05], [5.4, -9, 0], [5.4, -6.2, 1.05], [-8.6, -5.8, 1.05], [-8.4, -4.6, 1.05], [-6.6, -4.6, 2], [5.9, -4.6, 3.2], [5.9, -2.9, 3.2], [3.8, -4.6, 4.4], [4.6, -2.2, 3.2], [2.6, 1.6, 3.2], [1.6, -4.6, 5.4], [1.8, -0.4, 5.4], [-1.4, -1, 5.4],
    [17.4, 5.9, 0], [14, 5.9, 1.5], [10.4, 5.9, 2.7], [8, 3.6, 2.7], [6.5, 1.6, 2.95], [5.2, 1.5, 3.2],
    [29.8, -6.4, 0], [29.8, -3.6, 0], [29.8, -0.4, 0], [29.8, 2.2, 0], [33, 12.8, 0], [33, 7.4, 2.7], [33, 2.2, 5.4], [31.6, 1.9, 5.4], [31.6, -0.4, 5.4], [28, -1.5, 5.4], [25.2, -1.5, 5.4], [25.2, -6.4, 5.4], [33.6, 2, 5.4], [33.6, -3, 5.4], [33.6, -6.5, 5.4], [29, -6.5, 5.4],
    [-26, -6, 0], [-28.6, -6, 0], [-31.6, -4.2, 0], [-34, -4.2, 0], [-35.5, -3, 0], [-35.5, -1, 0], [-30, -8.8, 0], [-30, -11.2, 0], [-39, -11.6, 0], [-39, -6, 0], [-39, -1, 0], [-39, 5, 0], [-39, 11, 0], [-39, 16.6, 0], [-26, 10.8, 0], [-28.6, 10.8, 0], [-31.6, 9.2, 0], [-34, 9.2, 0], [-35.5, 13.2, 0], [-35.5, 16.4, 0], [-30, 8, 0], [-30, 5.8, 0],
    [-21.2, -1.2, 0], [-24.4, -1.2, 1.65], [-27.8, -1.2, 3.3], [-32, -5, 3.3], [-36.4, -1.4, 3.3], [-36.4, 3, 3.3], [-36.4, 7.8, 3.3], [-31, 11, 3.3],
    [-23.4, 5.7, 0], [-19.2, 5.7, 0], [-15, 5.7, 0], [26.7, 13, 0], [26.7, 18.6, -1], [26.7, 23.4, -2.2], [26.7, 27, BED], [18, 27.4, BED], [9, 27.4, BED], [-0.3, 26.4, BED], [-8, 27.4, BED], [-18, 27.4, BED], [-22.8, 27, BED], [-23.2, 25.1, BED], [-25.8, 25.1, -1.1], [-28.8, 25.1, 0], [-32, 25.4, 0], [35.6, 27, BED], [35.6, 34, BED],
    [4.3, 23, 0], [4.3, 26.4, -0.2], [4.3, 32, -0.5], [0, 32, -0.5], [-3.6, 33.75, -0.5], [-6.8, 33.75, 1], [-10.4, 33.75, 2.4], [-3, 36, -0.5], [-9, 35.4, -0.5], [-11.4, 34, -0.5], [2.4, 35, -0.5],
    [-15, 23, 0], [-15, 27, 1.2], [-15, 31.2, 2.4], [12, 23, 0], [12, 27, 1.2], [12, 31.4, 2.4], [-10.6, 31.1, 2.4], [-18, 31.1, 2.4], [-23.4, 31.2, 2.4], [-23.4, 34, 2.4], [-21, 35.2, 2.4], [-17.6, 35.2, 2.4], [-13.2, 36.2, 2.4], [-13, 38.9, 2.4], [-16.4, 38.9, 3.9], [-20, 38.9, 5.4], [-21, 34, 5.4], [-10.4, 38.6, 2.4], [-4, 38.6, 2.4], [2.6, 38.4, 2.4], [3, 34.6, 2.4], [8, 32, 2.4], [8, 35.8, 2.4], [18, 34.8, 2.4], [20.4, 34, 2.4], [20.4, 38, 2.4],
    [-37.4, 34.2, 0], [-37.4, 37, 0], [-34, 37.7, 0], [35.6, 22.8, 0], [35.6, 26, 0], [35.6, 33.6, 0], [32.6, 37, 0], [29.6, 37, -1.1], [27, 37, BED], [32, 21, 0],
  ],
  spawns: [[37.6, -37.6], [-38, -37.6], [38, 14.4], [-38.4, 20.4], [0.6, -37.6], [38, -8], [-31.6, -12.6], [-32.4, 38], [20.6, 21], [-6.4, 20.6], [21, -18.4], [-11, -26.2], [-25.6, 3.8], [12, 24 - 9.6], [38.2, -24], [-38.6, -8]],
  pickups: low([
    { x: 0.9, z: -0.4, y: 5.4, kind: 'mega' },
    { x: -28.4, z: -24.4, kind: 'heal' }, { x: 29.4, z: -29.6, kind: 'heal' }, { x: -30.2, z: -6.6, kind: 'shield' }, { x: -34.6, z: 10.8, kind: 'heal' }, { x: 30.6, z: -1.8, y: 5.4, kind: 'charge' }, { x: 29.8, z: -2.2, kind: 'shield' },
    { x: -6.6, z: -17.2, kind: 'charge' }, { x: 16, z: -12.1, kind: 'heal' }, { x: -23.4, z: 36.6, y: 2.4, kind: 'heal' }, { x: 0.4, z: 34.8, y: -0.5, kind: 'charge' }, { x: 23.6, z: 35.8, y: 2.4, kind: 'shield' }, { x: 35.6, z: 30, y: 0, kind: 'charge' }, { x: -37.6, z: 38, kind: 'charge' }, { x: 20.6, z: 2.6, kind: 'heal' }, { x: -18, z: -20.4, y: 5.4, kind: 'charge' }, { x: 9, z: 28.4, kind: 'heal' }, { x: -19.2, z: 5.7, kind: 'charge' },
  ]),
  pads: low([{ x: -21, z: -12.6, v: 14.8 }, { x: -24, z: 13.4, v: 12.2 }, { x: 20.6, z: -1.3, v: 14.8 }, { x: -20.6, z: 28.4, v: 14 }, { x: 31.4, z: -17.6, v: 13.2 }, { x: 3.4, z: -15.1, v: 12.4 }, { x: 28.8, z: 32.6, v: 11.8 }]),
  cells: low([{ x: -21.4, z: -22.2 }, { x: 27.4, z: -26.6 }, { x: 22.4, z: 11 }, { x: -16.4, z: 14.6 }, { x: 12.6, z: -4 }, { x: -13.4, z: -5.4 + 9.6 }, { x: 12, z: -11.2 }, { x: 0.4, z: 38.2, y: 2.4 }, { x: -30.6, z: 32.2, y: 0 }, { x: 34, z: 22, y: 0 }, { x: -7.8, z: -31.8 }, { x: -13.6, z: 34.6, y: -0.5 }]),
  warps: [{ x: 38.4, z: 2, to: 1 }, { x: -38.6, z: 26.4, to: 0 }, { x: 38.4, z: -17.4, to: 3 }, { x: -38.6, z: -13, to: 2 }],
};
