import { LAKE } from './frost-map.js';
import { CUTS } from './harbor-map.js';

const NAMES = {
  frost: [['Research lab', 0, -20], ['Radar station', 30, -26], ['Hangar', -33.5, 16], ['Cabin', 24, 11.6], ['Frozen lake', -2, 19.5], ['West tower', -30.5, -33.6], ['East tower', 30.5, 33.4], ['Tunnel', 9, -2]],
  harbor: [['Cargo hall', -24, -27.6], ['Garage', 28.4, -29], ['Loading station', 0.4, -9.4], ['Control tower', 29.4, -9.6], ['Port office', -32.4, -7], ['Customs', -32.4, 11], ['Container yard', -16, 14], ['Slipway', 26.8, 17.4], ['Cargo ship', -5, 38.4], ['Old pier', -35, 32.6], ['Timber pier', 35.6, 34.4], ['Tunnel', 8, -12.1]],
  arena: [['Core', 0, 0], ['East hall', 15, 8], ['West hall', -15, -8], ['Crates', 0, 15.5]],
};
export const MARKS = { pad: ['#ffc53d', 'Jump pad'], gate: ['#35d9ff', 'Gate'], heal: ['#6ef2a0', 'Health'], charge: ['#ffe45e', 'Boost'], shield: ['#5ab8ff', 'Shield'], mega: ['#ff8ae0', 'Mega power'], cell: ['#ff7a3d', 'Power cell'] };
const FROST_KIND = { rock: '#5b6670', crate: '#9a7a4a', bags: '#8a7a5c', roof: '#46525c', arch: '#46525c', plankroof: '#6b4a34', deck: '#7a614a', cap: '#7a614a', planks: '#8a6c52', boat: '#7a4632', trunk: '#2f4a3a', olive: '#5c6a3d', grey: '#66717a', tank: '#8a949a', step: '#76828a', walkway: '#5f6a71' };
const HARBOR_KIND = { shedroof: '#4a6a78', depotroof: '#7f8c90', officeroof: '#8a9a96', towerroof: '#6f8894', deck: '#5f7480', grate: '#6b7a82', step: '#7d8b92', gang: '#b09a5c', curb: '#8b979a', base: '#5b6a72', shipdeck: '#6d4a42', hull: '#33505f', cabinroof: '#b4bfc0', planks: '#7a6552', hutroof: '#7a4030', cargo: '#d98a3a', belt: '#c9a23a', leg: '#b84a28', silo: '#9aa8ab', machine: '#4d8a78', lift: '#ffd23e', sled: '#ffd23e', jack: '#4d8a94', light: '#4fd6ff', door: '#e0b23e', shell: '#2f86a4', rail: '#8f8040', concrete: '#6d787a' };
const KIND = { lime: '#7ea23a', pink: '#a04a8a', orange: '#b5682c', blue: '#33689c', crate: '#9a7a4a', bridge: '#c9b04a', core: '#5d6d7a', tower: '#728494', wall: '#6d5a52', pillar: '#4d5a64' };

/* Draws the real map data. Used by the small radar and by the full map. */
export function drawMap(ctx, world, scale, { names = false } = {}) {
  const { map, built } = world;
  const { half } = map;
  const cold = map.id === 'frost';
  const port = !!map.gear;
  const below = (cold && world.y < -1) || (port && world.y < -1.2 && world.z < 16);
  ctx.fillStyle = cold ? '#26323d' : '#12181d';
  ctx.fillRect(-half, -half, half * 2, half * 2);
  if (cold) {
    ctx.fillStyle = '#3f7488';
    ctx.beginPath();
    ctx.ellipse(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz, 0, 0, 7);
    ctx.fill();
  }
  if (port) {
    ctx.fillStyle = '#1d4a56';
    ctx.fillRect(-30, 24, half + 30, half - 24);
    ctx.fillStyle = '#0c1114';
    for (const c of CUTS) if (!c.water) ctx.fillRect(c.x0, c.z0, c.x1 - c.x0, c.z1 - c.z0);
  }
  if (names) {
    ctx.strokeStyle = '#ffffff0d';
    ctx.lineWidth = 1 / scale;
    ctx.beginPath();
    for (let i = -half; i <= half; i += 4) {
      ctx.moveTo(i, -half);
      ctx.lineTo(i, half);
      ctx.moveTo(-half, i);
      ctx.lineTo(half, i);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#5dffa033';
  for (const l of map.lanes) ctx.fillRect(l.x - l.w / 2, l.z - l.d / 2, l.w, l.d);
  for (const b of [...map.boxes].sort((p, q) => p.y + p.h - q.y - q.h)) {
    const high = b.y + b.h;
    if (cold && (high < 0.2 || (below && b.y > 0.5))) continue;
    if (port && (below ? b.y > -0.2 : high < 0 && b.kind !== 'hull')) continue;
    ctx.globalAlpha = b.kind === 'bridge' ? 0.6 : 1;
    ctx.fillStyle = (cold ? (b.kind === 'ice' ? '#9adcf0' : FROST_KIND[b.kind] ?? '#6f7c86') : port ? HARBOR_KIND[b.kind] ?? KIND[b.kind] : KIND[b.kind]) ?? '#5d6d7a';
    ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.34, high * 0.065)})`;
    ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    if (names) {
      ctx.strokeStyle = '#0b0e11';
      ctx.lineWidth = 1.4 / scale;
      ctx.strokeRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    }
  }
  ctx.globalAlpha = 1;
  if (cold || port) {
    ctx.strokeStyle = '#ffb45e';
    ctx.globalAlpha = below ? 1 : 0.65;
    ctx.lineWidth = Math.max(0.35, 1.6 / scale);
    ctx.setLineDash([1.4, 1]);
    ctx.beginPath();
    for (const [a, b, c, d] of port ? [[-17.3, -12.1, 24.3, -12.1], [-17.3, -32, -17.3, -12.1], [24.3, -33, 24.3, -12.1], [-0.3, -12.1, -0.3, 24]] : [[-27, -2, 29, -2], [0, -23, 0, -2], [15.5, -23, 15.5, -2]]) { ctx.moveTo(a, b); ctx.lineTo(c, d); }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  const mark = (x, z, color, shape, size) => {
    const r = Math.max(size, 5.5 / scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (shape === 'dot') ctx.arc(x, z, r * 0.8, 0, 7);
    else if (shape === 'up') {
      ctx.moveTo(x, z - r);
      ctx.lineTo(x + r, z + r * 0.7);
      ctx.lineTo(x - r, z + r * 0.7);
    } else if (shape === 'cross') {
      ctx.rect(x - r * 0.3, z - r, r * 0.6, r * 2);
      ctx.rect(x - r, z - r * 0.3, r * 2, r * 0.6);
    } else {
      ctx.moveTo(x, z - r);
      ctx.lineTo(x + r, z);
      ctx.lineTo(x, z + r);
      ctx.lineTo(x - r, z);
    }
    ctx.fill();
  };
  map.pads.forEach((p) => mark(p.x, p.z, MARKS.pad[0], 'up', 0.8));
  map.warps.forEach((p) => {
    ctx.strokeStyle = MARKS.gate[0];
    ctx.lineWidth = Math.max(0.45, 2.5 / scale);
    ctx.beginPath();
    ctx.arc(p.x, p.z, Math.max(1, 6 / scale), 0, 7);
    ctx.stroke();
  });
  map.cells.forEach((p, i) => { if (built.cells[i].visible) mark(p.x, p.z, MARKS.cell[0], 'dot', 0.6); });
  map.pickups.forEach((p, i) => { if (built.items[i].visible) mark(p.x, p.z, MARKS[p.kind][0], p.kind === 'heal' ? 'cross' : 'gem', p.kind === 'mega' ? 1.7 : 0.9); });
  if (names) {
    ctx.strokeStyle = '#ff5a47';
    ctx.lineWidth = 2 / scale;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
  }
}

export function drawFoes(ctx, world, now, color, scale) {
  ctx.fillStyle = color;
  for (const s of world.seen ?? []) {
    const age = (now - (s.other.loudAt ?? -9e9)) / 1000;
    if (s.other.flags & 4 || age > 2.2) continue;
    ctx.globalAlpha = Math.min(1, 2.2 - age);
    ctx.beginPath();
    ctx.arc(s.x, s.z, Math.max(0.85, 5 / scale), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export class TacMap {
  constructor(root) {
    this.root = root;
    this.canvas = root.querySelector('canvas');
    this.zoom = 1;
    this.at = { x: 0, z: 0 };
    this.fingers = new Map();
    root.querySelector('#tacIn').onclick = () => this.scaleBy(1.5);
    root.querySelector('#tacOut').onclick = () => this.scaleBy(1 / 1.5);
    root.querySelector('.legend').innerHTML = ['You', 'Seen shooting'].map((t, i) => `<li><i style="background:${i ? 'var(--foe)' : 'var(--lime)'}"></i>${t}</li>`).join('') + Object.values(MARKS).map(([c, t]) => `<li><i style="background:${c}"></i>${t}</li>`).join('');
    const { canvas } = this;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    });
    canvas.addEventListener('pointermove', (e) => {
      const before = this.fingers.get(e.pointerId);
      if (!before) return;
      const others = [...this.fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      if (others.length) this.scaleBy(Math.hypot(e.clientX - others[0][0], e.clientY - others[0][1]) / Math.max(20, Math.hypot(before[0] - others[0][0], before[1] - others[0][1])));
      this.at.x -= (e.clientX - before[0]) / this.scale / (others.length + 1);
      this.at.z -= (e.clientY - before[1]) / this.scale / (others.length + 1);
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    });
    ['pointerup', 'pointercancel'].forEach((type) => canvas.addEventListener(type, (e) => this.fingers.delete(e.pointerId)));
    canvas.addEventListener('wheel', (e) => this.scaleBy(e.deltaY < 0 ? 1.15 : 1 / 1.15), { passive: true });
  }

  scaleBy(by) {
    this.zoom = Math.max(1, Math.min(5, this.zoom * by));
  }

  open(world) {
    this.world = world;
    this.zoom = 1;
    this.at = { x: 0, z: 0 };
    this.root.querySelector('h2').textContent = world.map.name;
    this.root.hidden = false;
  }

  close() {
    this.root.hidden = true;
    this.fingers.clear();
  }

  draw(now, foe) {
    const { canvas, world } = this;
    if (this.root.hidden || !world?.built) return;
    const ratio = Math.min(2, window.devicePixelRatio);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) Object.assign(canvas, { width: Math.round(w * ratio), height: Math.round(h * ratio) });
    const { half } = world.map;
    this.scale = (Math.min(w, h) / (half * 2 + 3)) * this.zoom;
    const room = { x: Math.max(0, half - w / this.scale / 2 + 2), z: Math.max(0, half - h / this.scale / 2 + 2) };
    this.at.x = Math.max(-room.x, Math.min(room.x, this.at.x));
    this.at.z = Math.max(-room.z, Math.min(room.z, this.at.z));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(ratio * this.scale, 0, 0, ratio * this.scale, canvas.width / 2 - this.at.x * ratio * this.scale, canvas.height / 2 - this.at.z * ratio * this.scale);
    drawMap(ctx, world, this.scale, { names: true });
    drawFoes(ctx, world, now, foe, this.scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${14 / this.scale}px Barlow, sans-serif`;
    for (const [text, x, z] of NAMES[world.map.id] ?? []) {
      ctx.lineWidth = 4 / this.scale;
      ctx.strokeStyle = '#0b0e11cc';
      ctx.strokeText(text, x, z);
      ctx.fillStyle = '#eef2f0';
      ctx.fillText(text, x, z);
    }
    ctx.translate(world.x, world.z);
    ctx.rotate(-world.yaw);
    const r = Math.max(1.3, 11 / this.scale);
    ctx.fillStyle = '#d8ff3e2e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 5, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    ctx.fill();
    ctx.fillStyle = '#d8ff3e';
    ctx.strokeStyle = '#0b0e11';
    ctx.lineWidth = r * 0.22;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.75, r * 0.8);
    ctx.lineTo(0, r * 0.4);
    ctx.lineTo(-r * 0.75, r * 0.8);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
}
