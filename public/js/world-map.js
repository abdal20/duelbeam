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

const HARBOR = {
  id: 'harbor',
  name: 'Neon Harbor',
  half: 36,
  crowd: 8,
  boxes: [
    box(0, 0, 11, 11, 1.2, 'core'), box(0, 0, 6, 6, 3.2, 'core'), box(0, 0, 2.6, 2.6, 5.2, 'tower'),
    ...mirrored(
      box(13.75, 0, 16.5, 2.6, 0.3, 'bridge', 3), box(24, 0, 4, 4, 3.3, 'tower'),
      box(14, 0, 1.2, 1.2, 3, 'pillar'),
      box(0, 31, 9, 1, 3, 'wall'), box(6.5, 11, 1.2, 1.2, 2.6, 'pillar'), box(-6.5, 11, 1.2, 1.2, 2.6, 'pillar'),
      box(14, 12, 6, 2.4, 2.6, 'lime'), box(20.5, 16.5, 2.4, 6, 2.6, 'pink'), box(28, 11, 6, 2.4, 2.6, 'orange'),
      box(12, 22, 2.4, 6, 2.6, 'orange'), box(20, 27, 6, 2.4, 2.6, 'blue'), box(20, 27, 6, 2.4, 2.6, 'pink', 2.6), box(30.5, 22, 2.4, 6, 2.6, 'lime'),
      box(25.5, 20, 2, 2, 1.2, 'crate'), box(9, 15.5, 2, 2, 1.2, 'crate'), box(8, 28, 3, 1.4, 1.2, 'crate'), box(27, 31, 2, 2, 1.2, 'crate'), box(16, 31, 2, 2, 1.2, 'crate'),
      box(-14, 11, 2.4, 6, 2.6, 'blue'), box(-20.5, 13, 6, 2.4, 2.6, 'orange'), box(-29, 15, 2.4, 6, 2.6, 'pink'),
      box(-13, 21, 6, 2.4, 2.6, 'lime'), box(-22.5, 22, 2.4, 6, 2.6, 'blue'), box(-12, 30, 2.4, 6, 2.6, 'pink'), box(-29, 29, 6, 2.4, 2.6, 'orange'),
      box(-20, 30, 2, 2, 1.2, 'crate'), box(-9, 16.5, 2, 2, 1.2, 'crate'), box(-18, 26, 2, 2, 1.2, 'crate'), box(-26, 8, 2, 2, 1.2, 'crate'), box(-30, 22.5, 2, 2, 1.2, 'crate'),
    ),
  ],
  spawns: [[33, 33], [-33, -33], [33, -33], [-33, 33], [0, 27], [0, -27], [31, 5], [-31, -5], [16, 17], [-16, -17], [-26, 18.5], [26, -18.5]],
  pickups: [
    { x: 0, z: 0, y: 5.2, kind: 'mega' },
    ...spin([{ x: 24, z: 0, y: 3.3, kind: 'charge' }, { x: 16, z: 21, y: 0, kind: 'heal' }, { x: -17, z: 17, y: 0, kind: 'charge' }, { x: -26, z: 25.5, y: 0, kind: 'heal' }, { x: 20, z: 27, y: 5.2, kind: 'charge' }]),
  ],
  pads: spin([{ x: 0, z: 4.3, y: 1.2, v: 14 }, { x: 24, z: 3.6, y: 0, v: 12.2 }, { x: 20, z: 23.8, y: 0, v: 14.6 }, { x: -17.5, z: 21, y: 0, v: 11.6 }]),
  cells: spin([{ x: 4.6, z: 4.6, y: 1.2 }, { x: 10, z: 8, y: 0 }, { x: 24, z: 14, y: 0 }, { x: 16.5, z: 24, y: 0 }, { x: 28, z: 26, y: 0 }, { x: -18, z: 9, y: 0 }, { x: -25.5, z: 26, y: 0 }, { x: -9, z: 24, y: 0 }]),
  warps: [{ x: 33.5, z: 0, to: 1 }, { x: -33.5, z: 0, to: 0 }, { x: 0, z: 34, to: 3 }, { x: 0, z: -34, to: 2 }],
  lanes: spin([{ x: 0, z: 19, w: 3, d: 15 }]),
};

export const MAPS = { arena: ARENA, harbor: HARBOR };
export const cleanMap = (id) => (typeof id === 'string' && Object.hasOwn(MAPS, id) ? id : 'arena');

export function settle(map, x, z, y = 0) {
  const edge = map.half - RADIUS;
  let px = Math.max(-edge, Math.min(edge, x));
  let pz = Math.max(-edge, Math.min(edge, z));
  for (let pass = 0; pass < 2; pass += 1) {
    for (const b of map.boxes) {
      if (b.y >= y + TALL || b.y + b.h <= y + STEP) continue;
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
  let best = 0;
  for (const b of map.boxes) {
    const top = b.y + b.h;
    if (top > best && top <= y + STEP + 0.001 && over(b, x, z, 0.22)) best = top;
  }
  return best;
}

export const padAt = (map, x, z, y) => map.pads.find((p) => Math.abs(y - p.y) < 0.3 && Math.hypot(p.x - x, p.z - z) < 0.95);
export const laneAt = (map, x, z, y) => map.lanes.some((l) => y < 0.3 && Math.abs(x - l.x) < l.w / 2 && Math.abs(z - l.z) < l.d / 2);

export function glide(map, body, dx, dz, dt) {
  [body.x, body.z] = settle(map, body.x + dx, body.z + dz, body.y);
  const floor = groundAt(map, body.x, body.z, body.y);
  body.vy = Math.max(-20, body.vy - GRAVITY * dt);
  let y = body.y + body.vy * dt;
  if (body.vy > 0) {
    for (const b of map.boxes) {
      if (b.y > body.y + TALL - 0.05 && b.y < y + TALL && over(b, body.x, body.z, 0.2)) {
        y = b.y - TALL;
        body.vy = 0;
      }
    }
  }
  body.grounded = y <= floor && body.vy <= 0;
  if (body.grounded) {
    y = floor;
    body.vy = 0;
  }
  body.y = y;
  if (!body.grounded) [body.x, body.z] = settle(map, body.x, body.z, y);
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
  const inside = () => map.boxes.some((q) => Math.abs(b.x - q.x) < q.w / 2 + size && Math.abs(b.z - q.z) < q.d / 2 + size && b.y > q.y - size && b.y < q.y + q.h + size);
  for (let i = 0; i < steps; i += 1) {
    b.vy -= BOMB.gravity * t;
    for (const [axis, speed] of [['x', 'vx'], ['z', 'vz'], ['y', 'vy']]) {
      const before = b[axis];
      b[axis] += b[speed] * t;
      const out = axis === 'y' ? b.y < size : Math.abs(b[axis]) > map.half - size;
      if (!out && !inside()) continue;
      b[axis] = before;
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

export function wallAt(map, from, dir, limit = 90) {
  let best = limit;
  if (dir[1] < 0) best = Math.min(best, from[1] / -dir[1]);
  for (const b of map.boxes) {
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
  return [-1, 1].every((s) => canSee(map, [a[0] + ox * s, 0.5, a[1] + oz * s], [b[0] + ox * s, 0.5, b[1] + oz * s]));
};

for (const map of Object.values(MAPS)) {
  const spots = [];
  for (let x = -map.half + 2; x <= map.half - 2; x += 4) {
    for (let z = -map.half + 2; z <= map.half - 2; z += 4) {
      const [sx, sz] = settle(map, x, z);
      const near = Math.hypot(sx - x, sz - z) < 0.6 ? [sx, sz] : null;
      if (near && !map.pads.some((p) => Math.hypot(p.x - sx, p.z - sz) < 1.2) && !map.warps.some((w) => Math.hypot(w.x - sx, w.z - sz) < 1.4)) spots.push(near);
    }
  }
  map.links = spots.map((a) => spots.map((b, i) => i).filter((i) => {
    const far = Math.hypot(spots[i][0] - a[0], spots[i][1] - a[1]);
    return far > 1 && far < 13 && openPath(map, a, spots[i]);
  }));
  map.nodes = spots;
}
