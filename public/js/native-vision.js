import { bodyFromPoints, bodyFromBox, zoneAt } from './hitbox.js';
import { Tracker } from './tracker.js';
import { gather } from './people.js';

const SHOW_LAG = 10;
const FOCUS_GAP = 120;
const STILL = [0, 0, 0, 1];
const ask = (method, options = {}) => window.Capacitor.nativePromise('Tracker', method, options);

export class NativeVision {
  constructor() {
    this.tracker = new Tracker({ stale: 260, needed: 4, cutoff: 2.4 });
    this.zoom = 1;
    this.ready = true;
    this.poseState = 'ready';
    this.progress = { person: 1, pose: 1 };
    this.gain = 1;
    this.stats = { person: 0, pose: 0, personRate: 0, poseRate: 0, info: 'iPhone tracking' };
    this.history = [];
    this.blockers = [];
    this.orientation = () => null;
    this.onChange = () => {};
    this.view = { w: 1, h: 1 };
    this.delay = 70;
    this.cameraSize = '';
  }

  async startCamera({ tracking = true } = {}) {
    if (this.running) return;
    this.listener ??= window.Capacitor.addListener('Tracker', 'frame', (frame) => this.onFrame(frame));
    try {
      const { delay } = await ask('start', { tracking });
      this.delay = delay;
    } catch (error) {
      throw Object.assign(new Error(error.message), { name: error.code === 'denied' ? 'NotAllowedError' : 'NotReadableError' });
    }
    this.running = true;
    this.tracker.reset();
    document.documentElement.classList.add('native-camera');
  }

  stopCamera() {
    if (!this.running) return;
    this.running = false;
    this.lens = null;
    this.tracker.reset();
    this.tracker.friend = null;
    document.documentElement.classList.remove('native-camera');
    ask('stop').catch(() => {});
  }

  async loadTracker() {
    this.onChange();
  }

  setZoom(zoom) {
    this.zoom = zoom;
    if (this.running) ask('zoom', { zoom }).catch(() => {});
  }

  turnAt(t) {
    const list = this.history;
    for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].t <= t) return list[i].q;
    return list[0]?.q ?? STILL;
  }

  update(now, width, height) {
    this.view = { w: width, h: height };
    this.history.push({ t: now, q: this.orientation() ?? STILL });
    if (this.history.length > 120) this.history.shift();
  }

  onFrame(frame) {
    if (!this.running) return;
    const now = performance.now();
    const t = now - frame.age;
    const q = this.turnAt(t);
    const { w, h } = frame;
    const focal = h / 2 / Math.tan((frame.fov * Math.PI) / 360) * frame.zoom;
    this.lens = { w, h, focal };
    const place = (x, y) => ({ x: ((x - 0.5) * w) / focal, y: ((y - 0.5) * h) / focal });
    this.tracker.detections(gather(frame.poses, frame.boxes, place), q, t);
    if (this.learning) this.tracker.enrolWhenSteady(t);
    this.focus(now);
    this.stats.person += (frame.ms - this.stats.person) * 0.1;
    this.stats.pose = frame.age;
    const rate = 1000 / Math.max(1, now - (this.lastFrame ?? now - 33));
    this.lastFrame = now;
    this.stats.personRate += (rate - this.stats.personRate) * 0.1;
    this.stats.poseRate = this.stats.personRate;
    this.cameraSize = `${w}x${h}`;
  }

  focus(now) {
    if (now - (this.focused ?? 0) < FOCUS_GAP) return;
    this.focused = now;
    const { w, h, focal } = this.lens;
    const track = this.tracker.tracks.find((x) => x.id === this.tracker.locked);
    const tall = track ? (track.box.h * focal) / h : 0;
    if (tall > 0.42) {
      ask('focus', {}).catch(() => {});
      return;
    }
    const spot = track ? { x: 0.5 + (track.box.x * focal) / w, y: 0.5 + (track.box.y * focal) / h } : { x: 0.5, y: 0.5 };
    const high = track ? Math.min(1, Math.max(0.22, tall * 1.9)) : 0.4;
    const wide = Math.min(1, (high * h) / w * 0.8);
    ask('focus', { x: Math.max(0, Math.min(1 - wide, spot.x - wide / 2)), y: Math.max(0, Math.min(1 - high, spot.y - high / 2)), w: wide, h: high }).catch(() => {});
  }

  toScreen(p) {
    const { w, h, focal } = this.lens;
    const scale = focal * Math.max(this.view.w / w, this.view.h / h);
    return { ...p, x: this.view.w / 2 + p.x * scale, y: this.view.h / 2 + p.y * scale, ...(p.w && { w: p.w * scale, h: p.h * scale }) };
  }

  shape({ points, box }) {
    return (points && bodyFromPoints(points.map((p) => this.toScreen(p)), this.view.h)) || bodyFromBox(this.toScreen(box));
  }

  sample(now) {
    this.body = null;
    this.blockers = [];
    if (!this.running || !this.lens) return null;
    const t = now - this.delay - SHOW_LAG;
    const q = this.turnAt(t);
    const target = this.tracker.target(q, t);
    if (!target) return null;
    const body = this.shape(target);
    this.blockers = this.tracker.others(q, t).map((x) => this.shape(x)).filter((x) => x.scale > body.scale * 1.12);
    const hidden = (p) => this.blockers.some((x) => zoneAt(x, p, 0.9));
    if (this.blockers.length) {
      body.p?.forEach((p) => { if (hidden(p)) p.v = 0; });
      const core = [body.neck, { x: (body.neck.x + body.hips.x) / 2, y: (body.neck.y + body.hips.y) / 2 }, body.hips];
      body.hidden = core.filter(hidden).length >= 2;
    }
    this.body = body;
    if (!body.hidden) this.seenAt = now;
    return body;
  }

  remember() {
    return this.tracker.remember();
  }

  adopt() {
    return this.tracker.adopt();
  }

  get someoneElse() {
    return !!this.tracker.friend && !this.tracker.locked && this.tracker.tracks.some((x) => this.tracker.real(x) && x.misses < 3);
  }

  debugBoxes() {
    if (!this.lens) return [];
    const t = performance.now() - this.delay - SHOW_LAG;
    const q = this.turnAt(t);
    return this.tracker.tracks.map((track) => {
      const box = this.tracker.predict(track, q, t);
      return box && { ...this.toScreen(box), id: track.id, score: track.likely ?? track.score, locked: track.id === this.tracker.locked };
    }).filter(Boolean);
  }
}
