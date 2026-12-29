import { bodyFromPoints, bodyFromBox } from './hitbox.js';
import { Tracker, carryBox } from './tracker.js';

const DETECT_SIZE = 416;
const POSE_SIZE = 384;
const DETECT_GAP = 80;
const START_MS = 25000;
const VIDEO_LAG = 45;
const HALF_FOV = Math.tan((32.5 * Math.PI) / 180);
const STILL = [0, 0, 0, 1];

function surface(size) {
  const canvas = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(size, size);
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d', { alpha: false }) };
}

export class Vision {
  constructor(video) {
    this.video = video;
    this.tracker = new Tracker({ needed: 3 });
    this.detect = surface(DETECT_SIZE);
    this.crop = surface(POSE_SIZE);
    this.zoom = 1;
    this.ready = false;
    this.progress = { person: 0, pose: 0 };
    this.poseState = 'waiting';
    this.onChange = () => {};
    this.orientation = () => null;
    this.history = [];
    this.frame = 0;
    this.gain = 1;
    this.turnCount = 0;
    this.stats = { person: 0, pose: 0, personRate: 0, poseRate: 0, info: '' };
    this.view = { w: 1, h: 1 };
  }

  async startCamera() {
    if (this.stream?.getVideoTracks()[0]?.readyState === 'live') return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.tracker.reset();
    this.watchFrames();
  }

  watchFrames() {
    this.watching = (this.watching ?? 0) + 1;
    const run = this.watching;
    if (!this.video.requestVideoFrameCallback) return;
    const next = (now) => {
      if (run !== this.watching || !this.stream) return;
      this.frame += 1;
      this.shownAt = now;
      this.video.requestVideoFrameCallback(next);
    };
    this.video.requestVideoFrameCallback(next);
  }

  stopCamera() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.tracker.reset();
    this.tracker.friend = null;
  }

  loadTracker() {
    this.loading ??= this.loadAll().catch((error) => {
      this.loading = null;
      throw error;
    });
    return this.loading;
  }

  async loadAll() {
    try {
      await this.startPerson();
    } catch (error) {
      this.stats.error = `people: ${error.message}`;
      this.person = null;
      await this.startPose();
    }
    this.ready = true;
    this.onChange();
    if (!this.person || this.poser) return;
    this.startPose().catch((error) => {
      this.stats.error = `pose: ${error.message}`;
      this.poseState = 'failed';
      this.onChange();
    }).then(() => setTimeout(() => this.person?.postMessage({ t: 'upgrade' }), 4000));
  }

  startWorker(path, name, onResult) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(path, { type: 'module' });
      let timer = setTimeout(() => fail(new Error('did not start')), START_MS);
      const fail = (error) => {
        clearTimeout(timer);
        worker.terminate();
        reject(error);
      };
      worker.onerror = (event) => fail(new Error(event.message || 'did not start'));
      worker.onmessage = ({ data }) => {
        if (data.t === 'progress') {
          clearTimeout(timer);
          this.progress[name] = data.part;
          this.onChange();
        } else if (data.t === 'loaded') {
          clearTimeout(timer);
          timer = setTimeout(() => fail(new Error('froze while starting')), START_MS);
        } else if (data.t === 'ready') {
          clearTimeout(timer);
          resolve({ worker, info: data.info });
        } else if (data.t === 'failed') fail(new Error(data.error));
        else if (data.t === 'upgraded') this.stats.info = this.stats.info.replace('fast', 'full');
        else onResult(data);
      };
    });
  }

  async startPerson() {
    const { worker, info } = await this.startWorker('/js/person-worker.js', 'person', (data) => this.onPeople(data));
    this.person = worker;
    this.stats.info += ` people ${info}`;
  }

  async startPose() {
    this.poseState = 'loading';
    let poser;
    try {
      const { worker, info } = await this.startWorker('/js/pose-worker.js', 'pose', (data) => this.onPose(data));
      poser = worker;
      this.stats.info += ` pose ${info} worker`;
    } catch (error) {
      this.stats.error = `pose worker: ${error.message}`;
      const { createPoseEngine } = await import('./pose-engine.js');
      const engine = await createPoseEngine(true, (part) => {
        this.progress.pose = part;
        this.onChange();
      });
      poser = {
        postMessage: ({ bitmap }) => setTimeout(() => {
          let result = { points: null };
          try {
            result = engine.run(bitmap);
          } finally {
            bitmap.close();
            this.onPose(result);
          }
        }),
      };
      this.stats.info += ` pose ${engine.delegate} main`;
    }
    this.poser = poser;
    this.poseState = 'ready';
    this.onChange();
  }

  turnAt(t) {
    const list = this.history;
    for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].t <= t) return list[i].q;
    return list[0]?.q ?? STILL;
  }

  lens() {
    const { videoWidth: vw, videoHeight: vh } = this.video;
    const focal = Math.max(vw, vh) / 2 / HALF_FOV;
    const cover = Math.max(this.view.w / vw, this.view.h / vh) * this.zoom;
    return { vw, vh, focal, scale: focal * cover, seenW: this.view.w / cover, seenH: this.view.h / cover };
  }

  snap({ canvas, ctx }, size, area, lens, only = null) {
    const k = size / area.side;
    const x = size / 2 - (lens.vw / 2 + area.x * lens.focal) * k;
    const y = size / 2 - (lens.vh / 2 + area.y * lens.focal) * k;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgb(114,114,114)';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(this.video, x, y, lens.vw * k, lens.vh * k);
    if (this.gain > 1.15) {
      ctx.globalCompositeOperation = 'lighter';
      for (let extra = this.gain - 1; extra > 0.05; extra -= 1) {
        ctx.globalAlpha = Math.min(1, extra);
        ctx.drawImage(this.video, x, y, lens.vw * k, lens.vh * k);
      }
    }
    if (only) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      const half = (only.w * 0.56 + only.h * 0.03) * lens.focal * k;
      const middle = size / 2 + (only.x - area.x) * lens.focal * k;
      ctx.fillRect(0, 0, Math.max(0, middle - half), size);
      ctx.fillRect(middle + half, 0, Math.max(0, size - middle - half), size);
    }
    return canvas.transferToImageBitmap ? canvas.transferToImageBitmap() : createImageBitmap(canvas);
  }

  update(now, width, height) {
    this.view = { w: width, h: height };
    const q = this.orientation();
    this.history.push({ t: now, q: q ?? STILL });
    if (this.history.length > 90) this.history.shift();
    const { video } = this;
    if (video.readyState < 2 || !video.videoWidth) return;
    if (!video.requestVideoFrameCallback && video.currentTime !== this.videoTime) {
      this.videoTime = video.currentTime;
      this.frame += 1;
      this.shownAt = now;
    }
    if (!this.ready) return;
    const shown = this.shownAt ?? now;
    if (this.person && !this.personJob && this.frame !== this.personFrame && now - (this.personSent ?? 0) > DETECT_GAP) this.sendPerson(now, shown);
    if (this.poser && !this.poseJob && this.frame !== this.poseFrame) this.sendPose(now, shown);
  }

  async sendPerson(now, shown) {
    const lens = this.lens();
    const locked = this.tracker.tracks.find((x) => x.id === this.tracker.locked);
    const seenH = lens.seenH / lens.focal;
    this.turnCount += 1;
    const small = !locked || locked.box.h < seenH * 0.4;
    const near = this.turnCount % (small ? 2 : 5) === 0;
    const side = near ? Math.min(lens.seenW, lens.seenH) * 1.05 : Math.max(lens.seenW, lens.seenH);
    const aim = near && locked && small ? locked.box : { x: 0, y: 0 };
    const area = { x: aim.x, y: aim.y, side };
    const job = { t: shown, sent: now, q: this.turnAt(shown - VIDEO_LAG), area, near, focal: lens.focal };
    this.personJob = job;
    this.personFrame = this.frame;
    this.personSent = now;
    const bitmap = await this.snap(this.detect, DETECT_SIZE, area, lens);
    this.person.postMessage({ bitmap }, [bitmap]);
  }

  onPeople(data) {
    const job = this.personJob;
    this.personJob = null;
    if (!job || !this.stream) return;
    if (!data.people) {
      this.stats.error = data.error;
      return;
    }
    const size = job.area.side / job.focal;
    const place = (p) => ({ ...p, x: job.area.x + (p.x - 0.5) * size, y: job.area.y + (p.y - 0.5) * size, w: p.w * size, h: p.h * size });
    const whole = (p) => !job.near || (p.y - p.h / 2 > 0.02 && p.y + p.h / 2 < 0.98);
    const scope = job.near ? { x: job.area.x, y: job.area.y, w: size, h: size } : null;
    if (this.learning) this.tracker.enrolWhenSteady(job.t);
    this.tracker.detections(data.people.filter(whole).map(place), job.q, job.t, scope);
    const raw = data.light / this.gain;
    const wanted = Math.max(1, Math.min(3, 95 / Math.max(20, raw)));
    this.gain += (wanted - this.gain) * 0.2;
    this.count('person', data.ms);
  }

  async sendPose(now, shown) {
    const q = this.turnAt(shown - VIDEO_LAG);
    const track = this.tracker.tracks.find((x) => x.id === this.tracker.locked);
    if (!track && this.person) return;
    const lens = this.lens();
    if (!track) {
      const area = { x: 0, y: 0, side: Math.max(lens.seenW, lens.seenH) };
      this.poseJob = { id: 0, t: shown, q, area, focal: lens.focal };
      this.poseFrame = this.frame;
      const whole = await this.snap(this.crop, POSE_SIZE, area, lens);
      this.poser.postMessage({ bitmap: whole }, [whole]);
      return;
    }
    let box = carryBox(track.box, track.q, q);
    if (!box) return;
    const points = shown - (track.pose?.t ?? 0) < 380 ? track.pose.at(q, shown)?.filter((p) => p.v > 0.5) : null;
    if (points?.length > 8) {
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const left = Math.min(l, box.x - box.w / 2);
      const right = Math.max(r, box.x + box.w / 2);
      const top = Math.min(t, box.y - box.h / 2);
      const bottom = Math.max(b, box.y + box.h / 2);
      box = { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
    }
    const area = { x: box.x, y: box.y, side: Math.max(box.w, box.h) * 1.22 * lens.focal };
    this.poseJob = { id: track.id, t: shown, q, area, focal: lens.focal };
    this.poseFrame = this.frame;
    const bitmap = await this.snap(this.crop, POSE_SIZE, area, lens, this.tracker.tracks.length > 1 ? box : null);
    this.poser.postMessage({ bitmap }, [bitmap]);
  }

  onPose(data) {
    const job = this.poseJob;
    this.poseJob = null;
    if (!job || !this.stream) return;
    if (data.error) this.stats.error = data.error;
    const size = job.area.side / job.focal;
    const points = data.points?.map(([x, y, v]) => ({ x: job.area.x + (x - 0.5) * size, y: job.area.y + (y - 0.5) * size, v }));
    if (!this.person) this.tracker.detections(this.guess(points), job.q, job.t);
    this.tracker.pose(this.person ? job.id : this.tracker.locked, points, job.q, job.t);
    this.count('pose', data.ms ?? 0);
  }

  guess(points) {
    if (!points) return [];
    const core = [0, 11, 12, 23, 24].map((i) => points[i]);
    if (core.reduce((s, p) => s + p.v, 0) < 3.5 || points[0].y > (points[11].y + points[12].y) / 2 || points[11].y > points[23].y) return [];
    const seen = points.filter((p) => p.v > 0.5);
    const [l, r, t, b] = [Math.min(...seen.map((p) => p.x)), Math.max(...seen.map((p) => p.x)), Math.min(...seen.map((p) => p.y)), Math.max(...seen.map((p) => p.y))];
    return [{ x: (l + r) / 2, y: (t + b) / 2, w: (r - l) * 1.15, h: (b - t) * 1.15, score: 0.8, look: null }];
  }

  count(name, ms) {
    const now = performance.now();
    const gap = now - (this.stats[`${name}At`] ?? now - 1000);
    this.stats[`${name}At`] = now;
    this.stats[name] += (ms - this.stats[name]) * 0.2;
    this.stats[`${name}Rate`] += (1000 / Math.max(1, gap) - this.stats[`${name}Rate`]) * 0.15;
  }

  toScreen(p, scale) {
    return { ...p, x: this.view.w / 2 + p.x * scale, y: this.view.h / 2 + p.y * scale };
  }

  sample(now) {
    this.body = null;
    this.blockers = [];
    if (!this.ready || !this.stream || !this.video.videoWidth) return null;
    const shown = this.shownAt ?? now;
    if (now - shown > 1500) return null;
    const target = this.tracker.target(this.turnAt(shown - VIDEO_LAG), shown);
    if (!target) return null;
    const { scale } = this.lens();
    this.blockers = this.tracker.others(this.turnAt(shown - VIDEO_LAG), shown).filter((x) => x.box.w * x.box.h > target.box.w * target.box.h * 1.25)
      .map((x) => bodyFromBox({ ...this.toScreen(x.box, scale), w: x.box.w * scale, h: x.box.h * scale }));
    const box = { ...this.toScreen(target.box, scale), w: target.box.w * scale, h: target.box.h * scale };
    this.body = (target.points && bodyFromPoints(target.points.map((p) => this.toScreen(p, scale)), this.view.h)) || bodyFromBox(box);
    this.seenAt = now;
    return this.body;
  }

  setZoom(zoom) {
    this.zoom = zoom;
    this.video.style.transform = `scale(${zoom})`;
  }

  get cameraSize() {
    return `${this.video.videoWidth}x${this.video.videoHeight}`;
  }

  adopt() {
    return this.tracker.adopt();
  }

  get someoneElse() {
    return !!this.tracker.friend && !this.tracker.locked && this.tracker.tracks.some((x) => this.tracker.real(x) && x.misses < 3);
  }

  remember() {
    return this.tracker.remember();
  }

  debugBoxes() {
    const { scale } = this.lens();
    const q = this.turnAt((this.shownAt ?? 0) - VIDEO_LAG);
    return this.tracker.tracks.map((track) => {
      const box = carryBox(track.box, track.q, q);
      return box && { ...this.toScreen(box, scale), w: box.w * scale, h: box.h * scale, id: track.id, score: track.score, locked: track.id === this.tracker.locked };
    }).filter(Boolean);
  }
}
