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

const KEEP = 14;

class Pose {
  constructor(cutoff) {
    this.cutoff = cutoff;
    this.dir = new Float64Array(JOINTS * 3);
    this.vel = new Float64Array(JOINTS * 3);
    this.vis = new Float64Array(JOINTS);
    this.past = [];
    this.t = 0;
  }

  push(points, q, t) {
    const dt = (t - this.t) / 1000;
    if (this.t && dt <= 0) return;
    const fresh = !this.t || dt > 0.4;
    if (fresh) this.past = [];
    this.t = t;
    for (let i = 0; i < JOINTS; i += 1) {
      const d = toWorld(points[i], q);
      const appeared = fresh || (this.vis[i] < 0.15 && points[i].v > 0.3);
      this.vis[i] = appeared ? points[i].v : this.vis[i] * 0.5 + points[i].v * 0.5;
      const k = i * 3;
      if (appeared) {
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
      const cutoff = this.cutoff + BETA * Math.sqrt(speed);
      const mix = clamp(0.35 + points[i].v * 0.65, 0.35, 1) / (1 + 1 / (2 * Math.PI * cutoff * dt));
      for (let a = 0; a < 3; a += 1) this.dir[k + a] += (d[a] - this.dir[k + a]) * mix;
    }
    this.past.push({ t, dir: this.dir.slice(), vis: this.vis.slice() });
    if (this.past.length > KEEP) this.past.shift();
  }

  at(q, t) {
    let dir = this.dir;
    let vis = this.vis;
    if (t >= this.t) {
      const lead = clamp((t - this.t) / 1000, 0, LEAD) * 0.8;
      if (lead) dir = this.dir.map((v, i) => v + this.vel[i] * lead);
    } else {
      let i = this.past.length - 1;
      while (i > 0 && this.past[i].t > t) i -= 1;
      const from = this.past[i];
      const to = this.past[Math.min(i + 1, this.past.length - 1)];
      const part = to.t > from.t ? clamp((t - from.t) / (to.t - from.t), 0, 1) : 0;
      dir = from.dir.map((v, n) => v + (to.dir[n] - v) * part);
      vis = part < 0.5 ? from.vis : to.vis;
    }
    const out = [];
    for (let i = 0; i < JOINTS; i += 1) {
      const p = toView([dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2]], q);
      if (!p) return null;
      out.push({ x: p.x, y: p.y, v: vis[i] });
    }
    return out;
  }
}

const GALLERY = 16;

function cosine(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

export function alike(a, b) {
  if (a.print && b.print) return cosine(a.print, b.print) * 0.65 + likeness(a.look, b.look) * 0.35;
  return likeness(a.look, b.look);
}

export class Identity {
  constructor() {
    this.views = [];
    this.usual = 0.85;
    this.spread = 0.05;
    this.seen = 0;
  }

  match(sample) {
    if (!sample?.look && !sample?.print) return null;
    const same = this.views.filter((v) => !!v.print === !!sample.print);
    if (!same.length) return null;
    const scores = same.map((v) => alike(v, sample)).sort((x, y) => y - x);
    return (scores[0] + (scores[1] ?? scores[0])) / 2;
  }

  get floor() {
    return clamp(this.usual - Math.max(0.12, this.spread * 3), 0.5, 0.82);
  }

  learn(sample) {
    if (!sample?.look && !sample?.print) return;
    const score = this.match(sample);
    this.seen += 1;
    if (score === null) {
      this.views.push(sample);
      return;
    }
    const rate = Math.max(0.05, 1 / (this.seen + 1));
    this.spread += (Math.abs(score - this.usual) - this.spread) * rate;
    this.usual += (score - this.usual) * rate;
    if (score > 0.95 && this.views.length > 3) return;
    if (this.views.length < GALLERY) this.views.push(sample);
    else this.views[4 + (this.seen % (GALLERY - 4))] = sample;
  }
}

export function covers(front, back) {
  const w = Math.min(front.x + front.w / 2, back.x + back.w / 2) - Math.max(front.x - front.w / 2, back.x - back.w / 2);
  const h = Math.min(front.y + front.h / 2, back.y + back.h / 2) - Math.max(front.y - front.h / 2, back.y - back.h / 2);
  return w > 0 && h > 0 ? (w * h) / (back.w * back.h) : 0;
}

export class Tracker {
  constructor({ stale = 700, needed = 2, cutoff = MIN_CUTOFF } = {}) {
    Object.assign(this, { stale, needed, cutoff });
    this.friend = null;
    this.reset();
  }

  reset() {
    this.tracks = [];
    this.locked = null;
    this.rival = { id: 0, rounds: 0 };
    this.nextId = 1;
  }

  predict(track, q, t) {
    const lead = clamp((t - track.t) / 1000, 0, 0.35);
    const at = toView(track.dir.map((v, i) => v + track.speed[i] * lead), q);
    return at ? { ...track.box, x: at.x, y: at.y } : null;
  }

  detections(found, q, t, scope = null) {
    const moved = this.tracks.map((track) => ({ track, box: this.predict(track, q, t) }));
    const pairs = [];
    found.forEach((det, d) => moved.forEach(({ track, box }, m) => {
      if (!box) return;
      const far = Math.hypot(det.x - box.x, det.y - box.y) / Math.max(det.h, box.h, det.w, box.w);
      const iou = overlap(det, box);
      if (iou < 0.12 && far > 0.35) return;
      const match = track.identity.match(det);
      const shaky = track.crowded || track.misses > 0;
      if (match === null) {
        if (shaky && track.identity.seen > 0 && iou < 0.55) return;
      } else if (track.identity.seen >= 2 && match < track.identity.floor - (shaky ? 0 : 0.15)) return;
      pairs.push({ d, m, value: iou + Math.max(0, 0.6 - far) * 0.6 + ((match ?? 0.6) - 0.6) * 1.6 });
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
    });
    found.forEach((det, d) => {
      if (usedFound.has(d) || det.score < 0.45) return;
      const track = {
        id: this.nextId, box: det, q, t, dir: toWorld(det, q), speed: [0, 0, 0], score: det.score, hits: 1, solid: det.weak ? 0 : 1, misses: 0,
        born: t, identity: new Identity(), likely: null, checks: 0, odd: 0, crowded: false, pose: null, bad: 0,
      };
      this.nextId += 1;
      this.tracks.push(track);
      if (det.points) this.setPose(track, det.points, q, t);
      this.compare(track, det);
      track.identity.learn(det);
    });
    this.tracks = this.tracks.filter((track) => t - track.t < Math.max(900, this.stale) && (track.hits > 2 || track.misses < 3));
    for (const track of this.tracks) {
      track.crowded = this.tracks.some((other) => other !== track && t - other.t < 400 && Math.max(covers(other.box, track.box), covers(track.box, other.box)) > 0.12);
    }
    this.choose(t);
  }

  setPose(track, points, q, t) {
    track.pose ??= new Pose(this.cutoff);
    track.pose.push(points, q, t);
  }

  compare(track, det) {
    const score = this.friend?.match(det) ?? null;
    if (score === null) return;
    track.likely = track.likely === null ? score : track.likely * 0.7 + score * 0.3;
    track.checks += 1;
  }

  refresh(track, det, old, q, t) {
    const mix = (a, b) => a + (b - a) * 0.75;
    const dt = (t - track.t) / 1000;
    track.box = { ...det, x: mix(old.x, det.x), y: mix(old.y, det.y), w: mix(old.w, det.w), h: mix(old.h, det.h) };
    const dir = toWorld(track.box, q);
    if (dt > 0 && dt < 0.5) track.speed = track.speed.map((v, i) => v * 0.6 + clamp((dir[i] - track.dir[i]) / dt, -3, 3) * 0.4);
    else track.speed = [0, 0, 0];
    Object.assign(track, { q, t, dir, score: det.score, misses: 0, hits: track.hits + 1, solid: track.solid + (det.weak ? 0 : 1) });
    this.compare(track, det);
    const own = track.identity.match(det);
    if (own !== null && track.identity.seen >= 4 && own < track.identity.floor) track.odd += 1;
    else {
      track.odd = 0;
      if (!track.crowded && !det.weak && !det.old) track.identity.learn(det);
    }
    if (det.points) {
      this.setPose(track, det.points, q, t);
      return;
    }
    const points = track.pose?.at(q, t);
    if (points && !fits(points, det)) {
      track.bad += 1;
      if (track.bad >= 2) track.pose = null;
    } else track.bad = 0;
  }

  pose(id, points, q, t) {
    const track = this.tracks.find((x) => x.id === id);
    if (!track) return false;
    const box = this.predict(track, q, t);
    if (!points || !box || !fits(points, box)) {
      track.bad += 1;
      if (track.bad >= 3) track.pose = null;
      return false;
    }
    track.bad = 0;
    this.setPose(track, points, q, t);
    return true;
  }

  real(track) {
    return track.hits >= this.needed && track.solid >= Math.min(2, this.needed);
  }

  choose(t) {
    if (this.friend) this.chooseFriend(t);
    else this.chooseNearest();
  }

  chooseFriend(t) {
    const holder = this.tracks.find((x) => x.identity === this.friend);
    if (holder) {
      if (holder.odd >= 6) {
        holder.identity = new Identity();
        holder.likely = null;
        holder.checks = 0;
      } else if (holder.misses < 3) {
        this.locked = holder.id;
        return;
      }
    }
    this.locked = null;
    const open = this.tracks.filter((x) => this.real(x) && x.misses === 0 && x.likely !== null).sort((a, b) => b.likely - a.likely);
    const [best, next] = open;
    if (!best || best.checks < 3) return;
    const clear = !next || best.likely - next.likely > 0.04;
    const sure = best.likely >= this.friend.floor && clear;
    const alone = !next && best.likely >= this.friend.floor - 0.06 && t - best.born > 1500;
    if (!sure && !alone) return;
    for (const track of this.tracks) if (track.identity === this.friend) track.identity = new Identity();
    best.identity = this.friend;
    best.odd = 0;
    this.locked = best.id;
  }

  chooseNearest() {
    const ready = this.tracks.filter((x) => this.real(x) && x.misses < 3);
    const worth = (x) => (1 - Math.min(1, Math.hypot(x.box.x, x.box.y) / 0.6)) * 0.5 + (x.id === this.locked ? 0.35 : 0);
    const current = ready.find((x) => x.id === this.locked);
    if (!ready.length) {
      this.locked = null;
      return;
    }
    const best = ready.reduce((a, b) => (worth(b) > worth(a) ? b : a));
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
    if (!target?.identity.views.length) return false;
    this.friend = target.identity;
    return true;
  }

  adopt() {
    const near = this.tracks.filter((x) => this.real(x) && x.misses < 3).sort((a, b) => Math.hypot(a.box.x, a.box.y) - Math.hypot(b.box.x, b.box.y))[0];
    if (!near) return false;
    for (const track of this.tracks) if (track.identity === this.friend) track.identity = new Identity();
    if (!near.identity.views.length) return false;
    this.friend = near.identity;
    this.locked = near.id;
    return true;
  }

  enrolWhenSteady(t) {
    if (this.friend) return;
    const target = this.tracks.find((x) => x.id === this.locked);
    if (target && t - target.born > 1500 && target.identity.seen >= 5 && !target.crowded) this.friend = target.identity;
  }

  target(q, t) {
    const track = this.tracks.find((x) => x.id === this.locked);
    if (!track || t - track.t > this.stale) return null;
    const points = track.pose && t - track.pose.t < Math.min(380, this.stale) ? track.pose.at(q, t) : null;
    const box = this.predict(track, q, t);
    return box ? { track, points, box } : null;
  }

  others(q, t) {
    return this.tracks.filter((x) => x.id !== this.locked && this.real(x) && t - x.t < 400).map((track) => ({
      track, box: this.predict(track, q, t), points: track.pose && t - track.pose.t < 380 ? track.pose.at(q, t) : null,
    })).filter((x) => x.box);
  }
}
