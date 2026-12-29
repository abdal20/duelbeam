const SEGMENTS = [
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function toSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

export function bodyFromPoints(p, height) {
  const face = [0, 2, 5, 7, 8];
  if ((p[11].v + p[12].v) / 2 < 0.3) return null;
  const neck = mid(p[11], p[12]);
  const hips = mid(p[23], p[24]);
  const scale = Math.max(dist(neck, hips), dist(p[11], p[12]) * 1.2);
  if (scale < height * 0.02) return null;
  const weight = face.reduce((s, i) => s + p[i].v, 0);
  const guess = { x: neck.x + (neck.x - hips.x) * 0.4, y: neck.y + (neck.y - hips.y) * 0.4 };
  const head = weight > 0.8 ? {
    x: face.reduce((s, i) => s + p[i].x * p[i].v, 0) / weight,
    y: face.reduce((s, i) => s + p[i].y * p[i].v, 0) / weight,
  } : guess;
  return { p, head, headSeen: Math.max(0.5, weight / face.length), neck, hips, scale };
}

export function bodyFromBox(box) {
  const tall = box.h > box.w * 1.5;
  const headH = tall ? box.h * 0.16 : box.h * 0.3;
  const top = box.y - box.h / 2;
  return {
    box, p: null, headSeen: 1, scale: tall ? box.h * 0.3 : box.h * 0.5, headR: headH * 0.62,
    head: { x: box.x, y: top + headH / 2 }, neck: { x: box.x, y: top + headH }, hips: { x: box.x, y: top + (tall ? box.h * 0.52 : box.h * 0.95) },
  };
}

export function zoneAt(body, point, assist = 1) {
  if (body.box) {
    const pad = 6 * assist;
    if (dist(point, body.head) < body.headR * assist + pad) return 'head';
    const inside = Math.abs(point.x - body.box.x) < body.box.w * 0.36 * assist + pad && point.y > body.neck.y - pad && point.y < body.box.y + body.box.h / 2 + pad;
    if (!inside) return null;
    return point.y < body.hips.y + pad ? 'body' : 'limb';
  }
  const { p, head, headSeen, neck, hips, scale } = body;
  const pad = 8 * assist;
  if (headSeen > 0.4 && dist(point, head) < scale * 0.27 * assist + pad) return 'head';
  const half = Math.max(dist(p[11], p[12]) * 0.55, scale * 0.24);
  if (toSegment(point, neck, hips) < half * assist + pad) return 'body';
  for (const [a, b] of SEGMENTS) {
    if (Math.min(p[a].v, p[b].v) < 0.5) continue;
    if (toSegment(point, p[a], p[b]) < scale * 0.12 * assist + pad) return 'limb';
  }
  return null;
}
