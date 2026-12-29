const ORDER = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const MIN = 0.3;

export function decodePrint(text) {
  if (!text) return null;
  const raw = atob(text);
  const out = new Float32Array(raw.length);
  let sum = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const v = (raw.charCodeAt(i) << 24) >> 24;
    out[i] = v;
    sum += v * v;
  }
  const size = Math.sqrt(sum) || 1;
  for (let i = 0; i < out.length; i += 1) out[i] /= size;
  return out;
}

const share = (a, b) => {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0;
};

export function complete(flat, place) {
  const p = Array.from({ length: 33 }, () => null);
  ORDER.forEach((id, i) => {
    const v = flat[i * 3 + 2];
    if (v > 0.1) p[id] = { ...place(flat[i * 3], flat[i * 3 + 1]), v };
  });
  if (!p[11] || !p[12] || Math.max(p[11].v, p[12].v) < MIN) return null;
  const seen = p.filter((q) => q && q.v > MIN);
  const [l, r] = [p[11], p[12]];
  const neck = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
  const wide = Math.hypot(l.x - r.x, l.y - r.y);
  const face = [0, 2, 5, 7, 8].map((i) => p[i]).filter((q) => q && q.v > MIN);
  const head = face.length ? { x: face.reduce((s, q) => s + q.x, 0) / face.length, y: face.reduce((s, q) => s + q.y, 0) / face.length } : null;
  const reach = head ? Math.hypot(head.x - neck.x, head.y - neck.y) : 0;
  const drop = Math.max(wide * 1.3, reach * 1.8);
  let [nx, ny] = [-(l.y - r.y), l.x - r.x];
  if (ny < 0) [nx, ny] = [-nx, -ny];
  if (wide < reach * 0.6 && head) [nx, ny] = [neck.x - head.x, neck.y - head.y];
  const size = Math.hypot(nx, ny) || 1;
  const down = { x: (nx / size) * drop, y: (ny / size) * drop };
  if (!p[23] && p[24]) p[23] = { x: p[24].x + (l.x - r.x) * 0.7, y: p[24].y + (l.y - r.y) * 0.7, v: 0.2 };
  if (!p[24] && p[23]) p[24] = { x: p[23].x + (r.x - l.x) * 0.7, y: p[23].y + (r.y - l.y) * 0.7, v: 0.2 };
  if (!p[23]) p[23] = { x: neck.x + (l.x - neck.x) * 0.7 + down.x, y: neck.y + (l.y - neck.y) * 0.7 + down.y, v: 0.2 };
  if (!p[24]) p[24] = { x: neck.x + (r.x - neck.x) * 0.7 + down.x, y: neck.y + (r.y - neck.y) * 0.7 + down.y, v: 0.2 };
  const crown = head ?? { x: neck.x - down.x * 0.45, y: neck.y - down.y * 0.45 };
  for (let i = 0; i < 33; i += 1) if (!p[i]) p[i] = i < 11 ? { ...crown, v: 0 } : { x: p[23].x, y: p[23].y, v: 0 };
  const xs = seen.map((q) => q.x);
  const ys = seen.map((q) => q.y);
  const bones = Math.max(Math.hypot((p[23].x + p[24].x) / 2 - neck.x, (p[23].y + p[24].y) / 2 - neck.y), wide);
  const top = Math.min(...ys, crown.y - bones * 0.35);
  const bottom = Math.max(...ys, (p[23].y + p[24].y) / 2);
  const left = Math.min(...xs, neck.x - bones * 0.3);
  const right = Math.max(...xs, neck.x + bones * 0.3);
  return {
    points: p,
    sure: seen.reduce((s, q) => s + q.v, 0) / seen.length,
    count: seen.length,
    x: (left + right) / 2, y: (top + bottom) / 2, w: (right - left) * 1.08, h: (bottom - top) * 1.04,
  };
}

export function gather(poses, boxes, place) {
  const areas = boxes.map((b) => {
    const from = place(b.x, b.y);
    const to = place(b.x + b.w, b.y + b.h);
    return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, w: to.x - from.x, h: to.y - from.y, score: b.c, look: b.look ?? null, print: decodePrint(b.print), used: false };
  });
  const bodies = poses.map((raw) => {
    const body = complete(raw.p, place);
    return body && { ...body, near: !!raw.near, look: raw.look ?? null, print: decodePrint(raw.print) };
  }).filter(Boolean).sort((a, b) => (b.near - a.near) || b.count * b.sure - a.count * a.sure);
  const people = [];
  for (const body of bodies) {
    const neck = { x: (body.points[11].x + body.points[12].x) / 2, y: (body.points[11].y + body.points[12].y) / 2 };
    const double = people.some((o) => o.points && Math.hypot(o.neck.x - neck.x, o.neck.y - neck.y) < Math.min(o.h, body.h) * 0.12);
    if (double) continue;
    const area = areas.filter((b) => !b.used && share(b, body) > 0.45).sort((a, b) => share(b, body) - share(a, body))[0];
    const backed = area && area.score > 0.35;
    if (!(backed ? body.count >= 4 && body.sure > 0.35 : body.count >= 8 && body.sure > 0.55)) continue;
    if (area) area.used = true;
    people.push({ ...body, neck, score: backed ? Math.max(area.score, 0.6) : 0.55 });
  }
  for (const area of areas) {
    if (area.used || area.score < 0.6 || people.some((o) => share(o, area) > 0.6)) continue;
    people.push({ ...area, weak: true });
  }
  return people;
}
