import { FROST } from './frost-map.js';
import { HARBOR, lightAt } from './harbor-map.js';

export const EYE = 1.55;
export const RADIUS = 0.4;
export const TALL = 1.7;
export const STEP = 0.35;
export const SPEED = 4.8;
export const LANE_BOOST = 1.75;
export const GRAVITY = 18;
export const JUMP = 6.8;
export const BOMB = { max: 2, refill: 9000, fuse: 1700, speed: 15, lift: 3, gravity: 17, radius: 4.4, damage: 88, gap: 450 };
export const CELL = { radius: 5, damage: 80, back: 20000, size: 0.55 };
export const WORLD_GOAL = 15;
export const WORLD_SIZE = 12;

const box = (x, z, w, d, h, kind, y = 0) => ({ x, z, w, d, h, y, kind });
const mirrored = (...list) => list.flatMap((b) => [b, { ...b, x: -b.x, z: -b.z }]);
const spin = (list) => list.flatMap((s) => [s, { ...s, x: -s.x, z: -s.z }]);

const ARENA = {
  id: 'arena',
  name: 'Sunset Arena',
  half: 22,
  crowd: 5,
  boxes: [
    box(0, 0, 5, 5, 1.1, 'core'),
    ...mirrored(
      box(8.5, 0, 1, 7, 3, 'wall'), box(0, 9, 7, 1, 3, 'wall'),
      box(14, 9, 6, 1, 3, 'wall'), box(16.5, 6.5, 1, 6, 3, 'wall'),
      box(-13, 9.5, 1, 6, 3, 'wall'), box(-15.5, 12, 6, 1, 3, 'wall'),
      box(5, 14.5, 2.2, 2.2, 1.2, 'crate'), box(7.2, 15.4, 1.6, 1.6, 2, 'crate'), box(-5.5, 15, 3, 1.4, 1.2, 'crate'),
      box(13, 2.5, 2, 2, 1.2, 'crate'), box(19, 0, 1.6, 3.2, 1.2, 'crate'), box(-9, 5, 2, 2, 1.2, 'crate'),
      box(4.8, 4.8, 1.2, 1.2, 2.6, 'pillar'), box(-4.8, 4.8, 1.2, 1.2, 2.6, 'pillar'), box(12, 17, 1.2, 1.2, 2.6, 'pillar'),
    ),
  ],
  spawns: [[19.5, 19.5], [-19.5, -19.5], [19.5, -19.5], [-19.5, 19.5], [0, 19.5], [0, -19.5], [20.5, 4], [-20.5, -4], [11, 12], [-11, -12]],
  pickups: spin([{ x: 0, z: 6, y: 0, kind: 'heal' }, { x: 18.8, z: 7, y: 0, kind: 'charge' }]),
  pads: spin([{ x: 0, z: 12, y: 0, v: 11.6 }, { x: 11, z: -2, y: 0, v: 11.6 }]),
  cells: spin([{ x: 10.7, z: 5.2, y: 0 }, { x: 0, z: 16.5, y: 0 }, { x: -11, z: 14.5, y: 0 }]),
  warps: [],
  lanes: [],
};

export const MAPS = { arena: ARENA, harbor: HARBOR, frost: FROST };
/* How high the bare ground is. Only maps with hills or tunnels have a land function. */
export const floorAt = (map, x, z) => (map.land ? map.land(x, z) : 0);
/* A world's own copy of a map, with the walls and doors that are standing right now, and its moving parts. */
export const liveMap = (id) => {
  const map = { ...MAPS[id] };
  map.still = map.boxes;
  map.standing = new Set((map.ice ?? []).map((b) => b.ice));
  Object.defineProperties(map, { nodes: { get: () => MAPS[id].nodes }, links: { get: () => MAPS[id].links } });
  map.shut = new Set((map.doors ?? []).map((d) => d.door));
  map.movers = Object.entries(map.gear ?? {}).map(([part, g]) => ({ ...g.box, ...g.at(0), at: g.at, part, dx: 0, dz: 0 }));
  map.lit = 0;
  refreshIce(map);
  return map;
};
export function refreshIce(map) {
  if (!map.ice) return;
  map.loose = [...map.ice.filter((b) => map.standing.has(b.ice)), ...(map.doors ?? []).filter((d) => map.shut.has(d.door)), ...(map.lit ? [map.light] : []), ...map.movers];
  map.boxes = [...map.still, ...map.loose];
}

/* Puts lifts, the hanging platform and the light bridge where the clock says they are. */
export function runGear(map, now) {
  if (!map.gear) return;
  map.clock = now;
  for (const m of map.movers) {
    const next = m.at(now / 1000);
    Object.assign(m, { dx: next.x - m.x, dz: next.z - m.z, x: next.x, y: next.y, z: next.z });
  }
  const lit = lightAt(now);
  if (!!lit !== !!map.lit) {
    map.lit = lit;
    refreshIce(map);
  } else map.lit = lit;
}

/* Someone on a moving platform or a conveyor belt goes along with it. */
export function ride(map, body, dt) {
  if (!map.gear || !body.grounded) return;
  const m = map.movers.find((q) => over(q, body.x, body.z, 0.22) && Math.abs(q.y + q.h - body.y) < 0.2);
  if (m && Math.abs(m.dx) + Math.abs(m.dz) < 1) {
    body.x += m.dx;
    body.z += m.dz;
    return;
  }
  const belt = map.belts.find((q) => over(q, body.x, body.z, 0) && Math.abs(q.y - body.y) < 0.12);
  if (belt) {
    body.x += belt.vx * dt;
    body.z += belt.vz * dt;
  }
}
/* True close to anything that moves people. The server allows a little more there, because clocks are never exactly equal. */
export const ridingAt = (map, x, z, y) => !!map.gear && (map.movers.some((q) => over(q, x, z, 0.9) && Math.abs(q.y + q.h - y) < 1) || map.belts.some((q) => over(q, x, z, 0.9) && Math.abs(q.y - y) < 0.6));

/* The fixed boxes near a spot. Big maps have hundreds of them, so they are sorted into squares once. */
const GRID = 4;
const squares = new WeakMap();
function nearBy(map, x, z) {
  const list = map.still;
  if (!list) return map.boxes;
  let grid = squares.get(list);
  if (!grid) squares.set(list, grid = new Map());
  const [i, k] = [Math.floor(x / GRID), Math.floor(z / GRID)];
  const key = i * 4096 + k;
  let found = grid.get(key);
  if (!found) {
    const [cx, cz] = [(i + 0.5) * GRID, (k + 0.5) * GRID];
    found = list.filter((b) => Math.abs(b.x - cx) < b.w / 2 + GRID / 2 + 1.2 && Math.abs(b.z - cz) < b.d / 2 + GRID / 2 + 1.2);
    grid.set(key, found);
  }
  return found;
}
const LOOSE = [];
export const cleanMap = (id) => (typeof id === 'string' && Object.hasOwn(MAPS, id) ? id : 'arena');

/* fixed: leaves out moving parts. */
export function settle(map, x, z, y = 0, fixed = false) {
  const edge = map.half - RADIUS;
  let px = Math.max(-edge, Math.min(edge, x));
  let pz = Math.max(-edge, Math.min(edge, z));
  const close = nearBy(map, px, pz);
  const loose = (map.still && map.loose) || LOOSE;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let n = 0; n < close.length + loose.length; n += 1) {
      const b = n < close.length ? close[n] : loose[n - close.length];
      if (b.soft || (fixed && b.at) || b.y >= y + TALL || b.y + b.h <= y + STEP) continue;
      const nx = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, px));
      const nz = Math.max(b.z - b.d / 2, Math.min(b.z + b.d / 2, pz));
      const dx = px - nx;
      const dz = pz - nz;
      const d = Math.hypot(dx, dz);
      if (d >= RADIUS) continue;
      if (d > 1e-6) {
        px = nx + (dx / d) * RADIUS;
        pz = nz + (dz / d) * RADIUS;
      } else {
        const left = px - (b.x - b.w / 2);
        const right = b.x + b.w / 2 - px;
        const back = pz - (b.z - b.d / 2);
        const front = b.z + b.d / 2 - pz;
        const least = Math.min(left, right, back, front);
        if (least === left) px = b.x - b.w / 2 - RADIUS;
        else if (least === right) px = b.x + b.w / 2 + RADIUS;
        else if (least === back) pz = b.z - b.d / 2 - RADIUS;
        else pz = b.z + b.d / 2 + RADIUS;
      }
    }
  }
  return [px, pz];
}

const over = (b, x, z, pad) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;

export function groundAt(map, x, z, y) {
  let best = floorAt(map, x, z);
  const close = nearBy(map, x, z);
  const loose = (map.still && map.loose) || LOOSE;
  for (let n = 0; n < close.length + loose.length; n += 1) {
    const b = n < close.length ? close[n] : loose[n - close.length];
    const top = b.y + b.h;
    if (b.soft) continue;
    if (top > best && top <= y + STEP + 0.001 && over(b, x, z, 0.22)) best = top;
  }
  return best;
}

export const padAt = (map, x, z, y) => map.pads.find((p) => Math.abs(y - p.y) < 0.3 && Math.hypot(p.x - x, p.z - z) < 0.95);
export const laneAt = (map, x, z, y) => map.lanes.some((l) => y < 0.3 && y > -0.3 && Math.abs(x - l.x) < l.w / 2 && Math.abs(z - l.z) < l.d / 2);

export function glide(map, body, dx, dz, dt) {
  [body.x, body.z] = settle(map, body.x + dx, body.z + dz, body.y);
  const floor = groundAt(map, body.x, body.z, body.y);
  body.vy = Math.max(-20, body.vy - GRAVITY * (body.weight ?? 1) * dt);
  let y = body.y + body.vy * dt;
  if (body.vy > 0) {
    for (const b of [...nearBy(map, body.x, body.z), ...((map.still && map.loose) || LOOSE)]) {
      if (!b.soft && b.y > body.y + TALL - 0.05 && b.y < y + TALL && over(b, body.x, body.z, 0.2)) {
        y = b.y - TALL;
        body.vy = 0;
      }
    }
  }
  const held = map.land && body.grounded && body.vy <= 0 && y - floor < 0.34;
  body.grounded = held || (y <= floor && body.vy <= 0);
  if (body.grounded) {
    y = floor;
    body.vy = 0;
  }
  body.y = y;
  if (!body.grounded || map.gear) [body.x, body.z] = settle(map, body.x, body.z, y);
  const pad = body.grounded && padAt(map, body.x, body.z, y);
  if (!pad) return false;
  body.vy = pad.v;
  body.grounded = false;
  return true;
}

export function throwBomb(from, yaw, pitch) {
  const flat = Math.cos(pitch) * BOMB.speed;
  return { x: from[0], y: from[1] - 0.1, z: from[2], vx: -Math.sin(yaw) * flat, vy: Math.sin(pitch) * BOMB.speed + BOMB.lift, vz: -Math.cos(yaw) * flat };
}

export function rollBomb(map, b, dt) {
  const size = 0.15;
  const steps = Math.max(1, Math.ceil(dt / 0.011));
  const t = dt / steps;
  const inside = () => (map.still ? nearBy(map, b.x, b.z).some(hits) || map.loose?.some(hits) : map.boxes.some(hits));
  const hits = ((q) => Math.abs(b.x - q.x) < q.w / 2 + size && Math.abs(b.z - q.z) < q.d / 2 + size && b.y > q.y - size && b.y < q.y + q.h + size);
  for (let i = 0; i < steps; i += 1) {
    b.vy -= BOMB.gravity * t;
    for (const [axis, speed] of [['x', 'vx'], ['z', 'vz'], ['y', 'vy']]) {
      const before = b[axis];
      b[axis] += b[speed] * t;
      const out = axis === 'y' ? b.y < floorAt(map, b.x, b.z) + size : Math.abs(b[axis]) > map.half - size;
      if (!out && !inside()) continue;
      b[axis] = out && axis === 'y' && map.land ? Math.max(before, floorAt(map, b.x, b.z) + size) : before;
      b[speed] *= -0.48;
      if (axis !== 'y') continue;
      b.vx *= 0.72;
      b.vz *= 0.72;
      if (Math.abs(b.vy) < 0.8) b.vy = 0;
    }
  }
  return b;
}

export function cellHit(map, cells, from, dir, limit) {
  let best = null;
  cells.forEach((cell) => {
    if (cell.backAt) return;
    const to = [cell.x - from[0], cell.y + 0.9 - from[1], cell.z - from[2]];
    const t = to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2];
    if (t <= 0 || t > limit || (best && best.distance < t)) return;
    const miss = Math.hypot(to[0] - dir[0] * t, to[1] - dir[1] * t, to[2] - dir[2] * t);
    if (miss < CELL.size) best = { cell, distance: t };
  });
  return best;
}

export function blastAt(map, spot, target, radius) {
  const chest = [target.x, target.y + 0.95, target.z];
  const far = Math.hypot(chest[0] - spot[0], chest[1] - spot[1], chest[2] - spot[2]);
  if (far > radius) return 0;
  const from = [spot[0], spot[1] + 0.25, spot[2]];
  if (far > 0.9 && !canSee(map, from, chest) && !canSee(map, from, [target.x, target.y + 1.6, target.z])) return 0;
  return 1 - Math.max(0, far - 0.9) / (radius - 0.9) * 0.75;
}

/* Follows a ray over the hills and finds where it goes into the ground. */
function landHit(map, from, dir, limit) {
  const edge = map.half + 3;
  let clear = 0;
  for (let t = 0.35; t < limit; t += 0.6) {
    const [x, y, z] = [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
    if (Math.abs(x) > edge || Math.abs(z) > edge || (y > map.high && dir[1] >= 0)) return limit;
    if (y > map.high || y > map.land(x, z)) {
      clear = t;
      continue;
    }
    let [a, b] = [clear, t];
    for (let i = 0; i < 6; i += 1) {
      const m = (a + b) / 2;
      if (from[1] + dir[1] * m > map.land(from[0] + dir[0] * m, from[2] + dir[2] * m)) a = m;
      else b = m;
    }
    return b;
  }
  return limit;
}

/* Which ice wall a shot ends on, if any. */
export function iceHit(map, from, dir, reach) {
  if (!map.ice) return null;
  const p = [0, 1, 2].map((i) => from[i] + dir[i] * reach);
  return map.ice.find((b) => map.standing?.has(b.ice) && Math.abs(p[0] - b.x) < b.w / 2 + 0.05 && Math.abs(p[2] - b.z) < b.d / 2 + 0.05 && p[1] > b.y - 0.05 && p[1] < b.y + b.h + 0.05) ?? null;
}

export function wallAt(map, from, dir, limit = 90) {
  let best = limit;
  if (map.land) best = landHit(map, from, dir, limit);
  else if (dir[1] < 0) best = Math.min(best, from[1] / -dir[1]);
  const [x1, x2] = from[0] < from[0] + dir[0] * best ? [from[0], from[0] + dir[0] * best] : [from[0] + dir[0] * best, from[0]];
  const [z1, z2] = from[2] < from[2] + dir[2] * best ? [from[2], from[2] + dir[2] * best] : [from[2] + dir[2] * best, from[2]];
  for (const b of map.boxes) {
    if (b.x + b.w / 2 < x1 || b.x - b.w / 2 > x2 || b.z + b.d / 2 < z1 || b.z - b.d / 2 > z2) continue;
    const low = [b.x - b.w / 2, b.y, b.z - b.d / 2];
    const high = [b.x + b.w / 2, b.y + b.h, b.z + b.d / 2];
    let near = 0;
    let far = best;
    for (let a = 0; a < 3 && near <= far; a += 1) {
      if (Math.abs(dir[a]) < 1e-9) {
        if (from[a] < low[a] || from[a] > high[a]) near = Infinity;
        continue;
      }
      const t1 = (low[a] - from[a]) / dir[a];
      const t2 = (high[a] - from[a]) / dir[a];
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
    }
    if (near <= far) best = Math.min(best, near);
  }
  return best;
}

export const aimFrom = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

export function canSee(map, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(...d);
  if (length < 0.01) return true;
  return wallAt(map, a, d.map((v) => v / length), length) >= length - 0.01;
}

export function castShot(map, from, dir, targets, assist = 1) {
  const wall = wallAt(map, from, dir);
  let best = null;
  for (const target of targets) {
    const feet = target.y ?? 0;
    const dx = target.x - from[0];
    const dz = target.z - from[2];
    const flat = Math.hypot(dir[0], dir[2]);
    if (flat < 0.05) continue;
    const t = (dx * dir[0] + dz * dir[2]) / (flat * flat);
    if (t <= 0) continue;
    const side = Math.abs(dx * dir[2] - dz * dir[0]) / flat;
    const y = from[1] + dir[1] * t - feet;
    const pad = 0.05 + t * 0.01 * assist + Math.max(0, assist - 1) * 0.22;
    if (side > 0.3 + pad || y < -pad || y > 1.8 + pad) continue;
    if (Math.max(0, t - 0.3) > wall || (best && best.distance < t)) continue;
    if (wall < t && !canSee(map, from, [target.x, feet + Math.max(0.2, Math.min(1.7, y)), target.z])) continue;
    const zone = y > 1.42 && side < 0.2 + pad ? 'head' : y < 0.75 || side > 0.26 + pad * 0.6 ? 'limb' : 'body';
    best = { target, zone, distance: t, near: Math.max(0, Math.min(1, 1.15 - t / 13)) };
  }
  return { hit: best, reach: best ? best.distance : wall };
}

export const openPath = (map, a, b) => {
  const far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ox, oz] = [((b[1] - a[1]) / far) * 0.42, (-(b[0] - a[0]) / far) * 0.42];
  const [low, high] = [(a[2] ?? 0) + 0.7, (b[2] ?? 0) + 0.7];
  if (map.land) return [-1, 1].every((s) => canSee(map, [a[0] + ox * s, low, a[1] + oz * s], [b[0] + ox * s, high, b[1] + oz * s]));
  return [-1, 1].every((s) => canSee(map, [a[0] + ox * s, 0.5, a[1] + oz * s], [b[0] + ox * s, 0.5, b[1] + oz * s]));
};

/* Tries to walk in a straight line, the way a player would, and says if it works. */
function stroll(map, a, b) {
  let [x, z, y] = a;
  const far = Math.hypot(b[0] - x, b[1] - z);
  const count = Math.ceil(far / 0.24);
  const [mx, mz] = [(x + b[0]) / 2, (z + b[1]) / 2];
  const [rx, rz] = [Math.abs(x - b[0]) / 2 + 1, Math.abs(z - b[1]) / 2 + 1];
  const near = { ...map, boxes: map.boxes.filter((q) => Math.abs(q.x - mx) < q.w / 2 + rx && Math.abs(q.z - mz) < q.d / 2 + rz) };
  const [dx, dz] = [(b[0] - x) / count, (b[1] - z) / count];
  for (let i = 0; i < count; i += 1) {
    const [nx, nz] = settle(near, x + dx, z + dz, y);
    if (Math.hypot(nx - x - dx, nz - z - dz) > 0.02) return false;
    const next = groundAt(near, nx, nz, y);
    if (Math.abs(next - y) > 0.45) return false;
    [x, z, y] = [nx, nz, next];
  }
  return Math.abs(y - b[2]) < 0.3;
}

/* Places bots can walk to, and which of them connect. Only the server needs this, so it is made on first use. */
function footpaths(map) {
  const spots = [];
  const gap = map.land ? 4.6 : 4;
  const busy = (x, z, y) => map.pads.some((p) => Math.abs(p.y - y) < 1 && Math.hypot(p.x - x, p.z - z) < 1.2) || map.warps.some((w) => y < 1 && Math.hypot(w.x - x, w.z - z) < 1.4);
  for (let x = -map.half + 2; x <= map.half - 2; x += gap) {
    for (let z = -map.half + 2; z <= map.half - 2; z += gap) {
      if (!map.land) {
        const [sx, sz] = settle(map, x, z);
        if (Math.hypot(sx - x, sz - z) < 0.6 && !busy(sx, sz, 0)) spots.push([sx, sz]);
        continue;
      }
      for (const start of [map.low, 0.6]) {
        const y = groundAt(map, x, z, start);
        if (start < 0 && y > -1) continue;
        const [sx, sz] = settle(map, x, z, y);
        if (Math.hypot(sx - x, sz - z) < 0.9 && !busy(sx, sz, y) && !(map.gear && Math.hypot(...settle(map, sx, sz, y).map((v, n) => v - [sx, sz][n])) > 0.02) && !spots.some((p) => Math.hypot(p[0] - sx, p[1] - sz) < 1.4 && Math.abs(p[2] - y) < 1)) spots.push([sx, sz, groundAt(map, sx, sz, y + 0.2)]);
      }
    }
  }
  for (const p of map.ways ?? []) spots.push([p[0], p[1], groundAt(map, p[0], p[1], p[2] + 0.2)]);
  const links = map.land
    ? spots.map((a) => spots.map((b, i) => i).filter((i) => {
      const far = Math.hypot(spots[i][0] - a[0], spots[i][1] - a[1]);
      return far > 0.5 && far < 8.5 && stroll(map, a, spots[i]) && stroll(map, spots[i], a);
    }))
    : spots.map((a) => spots.map((b, i) => i).filter((i) => {
      const far = Math.hypot(spots[i][0] - a[0], spots[i][1] - a[1]);
      return far > 1 && far < 13 && openPath(map, a, spots[i]);
    }));
  return { nodes: spots, links };
}
const paths = new Map();
for (const map of Object.values(MAPS)) {
  const made = () => {
    if (!paths.has(map.id)) paths.set(map.id, footpaths(map.ice ? { ...map, boxes: [...map.boxes, ...map.ice] } : map));
    return paths.get(map.id);
  };
  Object.defineProperties(map, { nodes: { get: () => made().nodes }, links: { get: () => made().links } });
}
