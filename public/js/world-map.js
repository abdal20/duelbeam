export const HALF = 22;
export const EYE = 1.55;
export const RADIUS = 0.4;
export const SPEED = 4.6;
export const WORLD_GOAL = 15;
export const WORLD_SIZE = 8;

const box = (x, z, w, d, h, kind) => ({ x, z, w, d, h, kind });
const mirrored = (...list) => list.flatMap((b) => [b, box(-b.x, -b.z, b.w, b.d, b.h, b.kind)]);

export const BOXES = [
  box(0, 0, 5, 5, 1.1, 'core'),
  ...mirrored(
    box(8.5, 0, 1, 7, 3, 'wall'), box(0, 9, 7, 1, 3, 'wall'),
    box(14, 9, 6, 1, 3, 'wall'), box(16.5, 6.5, 1, 6, 3, 'wall'),
    box(-13, 9.5, 1, 6, 3, 'wall'), box(-15.5, 12, 6, 1, 3, 'wall'),
    box(5, 14.5, 2.2, 2.2, 1.2, 'crate'), box(7.2, 15.4, 1.6, 1.6, 2, 'crate'), box(-5.5, 15, 3, 1.4, 1.2, 'crate'),
    box(13, 2.5, 2, 2, 1.2, 'crate'), box(19, 0, 1.6, 3.2, 1.2, 'crate'), box(-9, 5, 2, 2, 1.2, 'crate'),
    box(4.8, 4.8, 1.2, 1.2, 2.6, 'pillar'), box(-4.8, 4.8, 1.2, 1.2, 2.6, 'pillar'), box(12, 17, 1.2, 1.2, 2.6, 'pillar'),
  ),
];

export const SPAWNS = [
  [19.5, 19.5], [-19.5, -19.5], [19.5, -19.5], [-19.5, 19.5], [0, 19.5], [0, -19.5], [20.5, 4], [-20.5, -4], [11, 12], [-11, -12],
];

export const PICKUPS = [
  { x: 0, z: 6, kind: 'heal' }, { x: 0, z: -6, kind: 'heal' }, { x: 18.8, z: 7, kind: 'charge' }, { x: -18.8, z: -7, kind: 'charge' },
];

export const NODES = [
  [0, 6], [0, -6], [6.5, 0], [-6.5, 0], [7, 7], [-7, -7], [7, -7], [-7, 7], [11, 5], [-11, -5], [10.5, -4], [-10.5, 3.2], [4, 12], [-4, -12], [-4, 12], [4, -12],
  [10, 14], [-10, -14], [18.8, 4], [-18.8, -4], [18.8, 12], [-18.8, -12], [19.5, 19.5], [-19.5, -19.5], [0, 18], [0, -18], [-10, 14], [10, -14], [-15, 5], [15, -5],
  [-19.5, 17], [19.5, -17], [16, 14], [-16, -14], [-15, 16], [15, -16],
];

export function settle(x, z) {
  let px = Math.max(-HALF + RADIUS, Math.min(HALF - RADIUS, x));
  let pz = Math.max(-HALF + RADIUS, Math.min(HALF - RADIUS, z));
  for (let pass = 0; pass < 2; pass += 1) {
    for (const b of BOXES) {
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

export function wallAt(from, dir, limit = 60) {
  let best = limit;
  if (dir[1] < 0) best = Math.min(best, from[1] / -dir[1]);
  for (const b of BOXES) {
    const low = [b.x - b.w / 2, 0, b.z - b.d / 2];
    const high = [b.x + b.w / 2, b.h, b.z + b.d / 2];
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

export function canSee(a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(...d);
  if (length < 0.01) return true;
  return wallAt(a, d.map((v) => v / length), length) >= length - 0.01;
}

export function castShot(from, dir, targets, assist = 1) {
  const wall = wallAt(from, dir);
  let best = null;
  for (const target of targets) {
    const dx = target.x - from[0];
    const dz = target.z - from[2];
    const flat = Math.hypot(dir[0], dir[2]);
    if (flat < 0.05) continue;
    const t = (dx * dir[0] + dz * dir[2]) / (flat * flat);
    if (t <= 0) continue;
    const side = Math.abs(dx * dir[2] - dz * dir[0]) / flat;
    const y = from[1] + dir[1] * t;
    const pad = 0.05 + t * 0.01 * assist + Math.max(0, assist - 1) * 0.22;
    if (side > 0.3 + pad || y < -pad || y > 1.8 + pad) continue;
    const front = Math.max(0, t - 0.3);
    if (front > wall || (best && best.distance < t)) continue;
    const spot = [target.x, Math.max(0.2, Math.min(1.7, y)), target.z];
    if (wall < t && !canSee(from, spot)) continue;
    const zone = y > 1.42 && side < 0.2 + pad ? 'head' : y < 0.75 || side > 0.26 + pad * 0.6 ? 'limb' : 'body';
    best = { target, zone, distance: t, near: Math.max(0, Math.min(1, 1.15 - t / 13)) };
  }
  return { hit: best, reach: best ? best.distance : wall };
}
