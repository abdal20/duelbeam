const CORE = [0, 11, 12, 23, 24];
const JOINTS = 33;
const MIN_CUTOFF = 1.6;
const BETA = 14;
const LEAD = 0.12;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function turn([x, y, z, w], [a, b, c]) {
  const tx = 2 * (y * c - z * b);
  const ty = 2 * (z * a - x * c);
  const tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
}

const inverse = ([x, y, z, w]) => [-x, -y, -z, w];

export function toWorld(p, q) {
  const n = Math.hypot(p.x, p.y, 1);
  return turn(q, [p.x / n, -p.y / n, -1 / n]);
}

export function toView(d, q) {
  const [x, y, z] = turn(inverse(q), d);
  return z < -0.05 ? { x: x / -z, y: -y / -z } : null;
}

export function carryBox(box, from, to) {
  const at = toView(toWorld({ x: box.x, y: box.y }, from), to);
  return at ? { ...box, x: at.x, y: at.y } : null;
}

export function overlap(a, b) {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}

export function likeness(a, b) {
  if (!a || !b) return 0.5;
  return a.reduce((s, v, i) => s + Math.sqrt(v * b[i]), 0);
}

const inside = (p, box, pad) => Math.abs(p.x - box.x) < box.w * (0.5 + pad) && Math.abs(p.y - box.y) < box.h * (0.5 + pad);

export function fits(points, box) {
  const seen = CORE.filter((i) => points[i].v > 0.35);
  if (seen.length < 3) return false;
  if (seen.filter((i) => inside(points[i], box, 0.18)).length / seen.length < 0.75) return false;
  const neck = { x: (points[11].x + points[12].x) / 2, y: (points[11].y + points[12].y) / 2 };
  const hips = { x: (points[23].x + points[24].x) / 2, y: (points[23].y + points[24].y) / 2 };
  const size = Math.max(Math.hypot(neck.x - hips.x, neck.y - hips.y), Math.hypot(points[11].x - points[12].x, points[11].y - points[12].y));
  const span = Math.max(box.w, box.h);
  return size > span * 0.13 && size < span * 1.1;
}

class Pose {
  constructor() {
    this.dir = new Float64Array(JOINTS * 3);
    this.vel = new Float64Array(JOINTS * 3);
    this.vis = new Float64Array(JOINTS);
    this.t = 0;
  }

  push(points, q, t) {
    const dt = (t - this.t) / 1000;
    const fresh = !this.t || dt > 0.4;
    if (!fresh && dt <= 0) return;
    this.t = t;
    for (let i = 0; i < JOINTS; i += 1) {
      const d = toWorld(points[i], q);
      this.vis[i] = fresh ? points[i].v : this.vis[i] * 0.5 + points[i].v * 0.5;
      const k = i * 3;
      if (fresh) {
        for (let a = 0; a < 3; a += 1) {
          this.dir[k + a] = d[a];
          this.vel[k + a] = 0;
        }
        continue;
      }
      const blend = 1 / (1 + 1 / (2 * Math.PI * 2.2 * dt));
      let speed = 0;
      for (let a = 0; a < 3; a += 1) {
        const raw = (d[a] - this.dir[k + a]) / dt;
        this.vel[k + a] += (raw - this.vel[k + a]) * blend;
        speed += this.vel[k + a] ** 2;
      }
      const cutoff = MIN_CUTOFF + BETA * Math.sqrt(speed);
      const trust = clamp(0.35 + points[i].v * 0.65, 0.35, 1);
      const mix = trust / (1 + 1 / (2 * Math.PI * cutoff * dt));
      for (let a = 0; a < 3; a += 1) this.dir[k + a] += (d[a] - this.dir[k + a]) * mix;
    }
  }

  at(q, t) {
    const lead = clamp((t - this.t) / 1000, 0, LEAD) * 0.8;
    const out = [];
    for (let i = 0; i < JOINTS; i += 1) {
      const k = i * 3;
      const p = toView([0, 1, 2].map((a) => this.dir[k + a] + this.vel[k + a] * lead), q);
      if (!p) return null;
      out.push({ x: p.x, y: p.y, v: this.vis[i] });
    }
    return out;
  }
}

export class Tracker {
  constructor() {
    this.friend = null;
    this.reset();
  }

  reset() {
    this.tracks = [];
    this.locked = null;
    this.rival = { id: 0, rounds: 0 };
    this.nextId = 1;
  }

  detections(found, q, t, scope = null) {
    const moved = this.tracks.map((track) => ({ track, box: carryBox(track.box, track.q, q) }));
    const pairs = [];
    found.forEach((det, d) => moved.forEach(({ track, box }, m) => {
      if (!box) return;
      const far = Math.hypot(det.x - box.x, det.y - box.y) / Math.max(det.h, box.h, det.w, box.w);
      const iou = overlap(det, box);
      const alike = likeness(det.look, track.look);
      const value = iou + Math.max(0, 0.6 - far) * 0.6 + (alike - 0.5) * 0.3;
      if (iou > 0.15 || far < 0.35) pairs.push({ d, m, value });
    }));
    pairs.sort((a, b) => b.value - a.value);
    const usedFound = new Set();
    const usedTracks = new Set();
    for (const { d, m } of pairs) {
      if (usedFound.has(d) || usedTracks.has(m)) continue;
      usedFound.add(d);
      usedTracks.add(m);
      this.refresh(moved[m].track, found[d], moved[m].box, q, t);
    }
    moved.forEach(({ track, box }, m) => {
      if (usedTracks.has(m)) return;
      if (box && scope && !(inside(box, scope, -0.08) && box.h < scope.h * 0.85)) return;
      track.misses += 1;
      track.trust -= 0.3;
    });
    found.forEach((det, d) => {
      if (usedFound.has(d) || det.score < 0.45) return;
      this.tracks.push({
        id: this.nextId, box: det, q, t, look: det.look, score: det.score, hits: det.score > 0.65 ? 2 : 1, misses: 0, trust: 0.6, pose: null, bad: 0,
      });
      this.nextId += 1;
    });
    this.tracks = this.tracks.filter((track) => track.misses < 4 && t - track.t < 1200);
    this.choose();
  }

  refresh(track, det, old, q, t) {
    const mix = (a, b) => a + (b - a) * 0.75;
    track.box = { ...det, x: mix(old.x, det.x), y: mix(old.y, det.y), w: mix(old.w, det.w), h: mix(old.h, det.h) };
    Object.assign(track, { q, t, score: det.score, misses: 0, hits: track.hits + 1, trust: Math.min(1, track.trust + 0.3) });
    if (det.look) track.look = track.look ? track.look.map((v, i) => v * 0.8 + det.look[i] * 0.2) : det.look;
    const points = track.pose?.at(q, t);
    if (points && !fits(points, det)) {
      track.bad += 1;
      if (track.bad >= 2) track.pose = null;
    } else track.bad = 0;
  }

  pose(id, points, q, t) {
    const track = this.tracks.find((x) => x.id === id);
    if (!track) return false;
    const box = carryBox(track.box, track.q, q);
    if (!points || !box || !fits(points, box)) {
      track.bad += 1;
      if (track.bad >= 3) track.pose = null;
      return false;
    }
    track.bad = 0;
    track.pose ??= new Pose();
    track.pose.push(points, q, t);
    return true;
  }

  worth(track, crowd) {
    const aim = 1 - Math.min(1, Math.hypot(track.box.x, track.box.y) / 0.6);
    const known = this.friend && crowd ? likeness(this.friend, track.look) * 1.8 : 0;
    return aim * 0.5 + known + (track.id === this.locked ? 0.35 : 0);
  }

  choose() {
    const ready = this.tracks.filter((x) => x.hits >= 2 && x.trust > 0.15 && !(this.friend && likeness(this.friend, x.look) < 0.25));
    const current = ready.find((x) => x.id === this.locked);
    if (!ready.length) {
      this.locked = null;
      return;
    }
    const crowd = ready.length > 1;
    const best = ready.reduce((a, b) => (this.worth(b, crowd) > this.worth(a, crowd) ? b : a));
    if (!current) {
      this.locked = best.id;
      return;
    }
    if (best === current) {
      this.rival.rounds = 0;
      return;
    }
    this.rival = { id: best.id, rounds: this.rival.id === best.id ? this.rival.rounds + 1 : 1 };
    if (this.rival.rounds >= 3) {
      this.locked = best.id;
      this.rival.rounds = 0;
    }
  }

  remember() {
    const target = this.tracks.find((x) => x.id === this.locked);
    if (!target?.look) return false;
    this.friend = [...target.look];
    return true;
  }

  target(q, t) {
    const track = this.tracks.find((x) => x.id === this.locked);
    if (!track) return null;
    const points = track.pose && t - track.pose.t < 380 ? track.pose.at(q, t) : null;
    if (!points && t - track.t > 700) return null;
    const box = carryBox(track.box, track.q, q);
    return box ? { track, points, box } : null;
  }
}
