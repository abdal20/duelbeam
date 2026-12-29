import * as THREE from 'three';
import { Arm, reachElbow } from './hands.js';
import { GRIPS } from './grips.js';
import { FINISHES } from './rules.js';

const HALF = Math.PI / 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const smooth = (t) => t * t * (3 - 2 * t);

const STYLE = {
  sidearm: 'pistol', magnum: 'revolver', smg: 'smg', carbine: 'rifle', bullpup: 'rifle', heavy: 'heavy', pump: 'shotgun', marksman: 'sniper', scout: 'rifle', wrangler: 'lever', stomper: 'heavy', whirl: 'heavy',
  pulse: 'energy', ripper: 'energy', longshot: 'sniper', scatter: 'energy', trident: 'energy', frost: 'energy', leech: 'energy', nova: 'launcher', arc: 'energy', rail: 'sniper', prism: 'energy', vortex: 'launcher',
  inferno: 'launcher', starbow: 'bow', kraken: 'toy', saturn: 'launcher', bubbler: 'toy', party: 'launcher', quacker: 'onehand', banana: 'onehand', boombox: 'launcher', disco: 'toy',
};
export const styleOf = (id) => STYLE[id] ?? 'energy';

const RELOAD = {
  sidearm: 'pistol', magnum: 'cylinder', smg: 'mag', carbine: 'mag', bullpup: 'mag', heavy: 'box', pump: 'shells', marksman: 'mag', scout: 'mag', wrangler: 'shells', stomper: 'mag', whirl: 'box',
  pulse: 'cell', ripper: 'crank', longshot: 'cell', scatter: 'cell', trident: 'crank', frost: 'cell', leech: 'cell', nova: 'cell', arc: 'crank', rail: 'cell', prism: 'crank', vortex: 'crank',
  inferno: 'drop', starbow: 'star', kraken: 'drop', saturn: 'cell', bubbler: 'drop', party: 'front', quacker: 'pat', banana: 'toss', boombox: 'drop', disco: 'spin',
};

/* back, up, roll: how far a shot throws the gun. snap: how fast it settles. x, y, z: how it is held. */
const FEEL = {
  pistol: { back: 0.05, up: 0.42, roll: 0.06, snap: 17, x: -0.02, y: 0.055, z: -0.06, run: [0.02, -0.05, 0.04, 0.55, 0.5, 0.2] },
  revolver: { back: 0.07, up: 0.62, roll: 0.1, snap: 11, x: -0.02, y: 0.05, z: -0.06, run: [0.02, -0.03, 0.05, 0.85, 0.2, 0.1] },
  onehand: { back: 0.05, up: 0.4, roll: 0.14, snap: 13, x: 0.01, y: 0.055, z: -0.04, run: [0.02, -0.04, 0.04, 0.6, 0.35, -0.2] },
  smg: { back: 0.035, up: 0.12, roll: 0.09, snap: 22, x: 0, y: 0.03, z: 0, run: [-0.03, -0.03, 0.06, -0.3, 0.75, 0.35] },
  rifle: { back: 0.06, up: 0.16, roll: 0.05, snap: 17, x: 0.01, y: 0.02, z: 0.02, run: [-0.05, -0.05, 0.08, -0.4, 0.85, 0.4] },
  heavy: { back: 0.05, up: 0.09, roll: 0.07, snap: 14, x: 0.03, y: 0, z: 0.03, run: [-0.03, -0.05, 0.06, -0.3, 0.45, 0.3] },
  shotgun: { back: 0.13, up: 0.42, roll: 0.08, snap: 9, x: 0.01, y: 0.02, z: 0.03, run: [-0.05, -0.04, 0.08, 0.5, 0.75, 0.5] },
  lever: { back: 0.1, up: 0.36, roll: 0.06, snap: 10, x: 0.01, y: 0.02, z: 0.03, run: [-0.05, -0.04, 0.08, 0.5, 0.75, 0.5] },
  sniper: { back: 0.14, up: 0.3, roll: 0.05, snap: 8, x: 0.01, y: 0.02, z: 0.05, run: [-0.06, -0.06, 0.1, -0.45, 0.8, 0.45] },
  energy: { back: 0.05, up: 0.2, roll: 0.04, snap: 14, x: 0, y: 0.03, z: 0, run: [-0.03, -0.04, 0.05, -0.3, 0.7, 0.3] },
  launcher: { back: 0.12, up: 0.32, roll: 0.09, snap: 8, x: 0.02, y: 0.015, z: 0.02, run: [-0.03, -0.05, 0.05, -0.25, 0.5, 0.25] },
  bow: { back: 0.08, up: 0.16, roll: 0.12, snap: 11, x: 0.01, y: 0.01, z: 0.02, run: [-0.04, -0.04, 0.05, 0.2, 0.7, 0.7] },
  toy: { back: 0.045, up: 0.18, roll: 0.12, snap: 11, x: 0, y: 0.03, z: 0, run: [-0.02, -0.04, 0.04, -0.2, 0.55, 0.3] },
};

const CURLS = {
  open: [0.15, 0.1, 0.05, 0.15, 0.2, 0.1, 0.12, 0.2, 0.1, 0.15, 0.22, 0.12, 0.2, 0.25, 0.15, 0.1],
  relaxed: [0.3, 0.25, 0.2, 0.4, 0.55, 0.3, 0.5, 0.65, 0.35, 0.58, 0.7, 0.4, 0.62, 0.7, 0.4, 0.15],
  pinch: [0.45, 0.45, 0.35, 0.95, 0.75, 0.3, 0.95, 0.85, 0.35, 0.9, 1, 0.45, 0.9, 1, 0.5, 0.35],
  hold: [0.35, 0.4, 0.35, 0.75, 0.75, 0.45, 0.78, 0.8, 0.45, 0.8, 0.8, 0.45, 0.8, 0.75, 0.45, 0.3],
  fist: [0.6, 0.8, 0.7, 1.4, 1.65, 1, 1.42, 1.65, 1, 1.42, 1.65, 1, 1.4, 1.6, 1, 0.45],
  flat: [0.05, 0.02, 0, 0.05, 0.05, 0.02, 0.05, 0.05, 0.02, 0.05, 0.05, 0.02, 0.08, 0.05, 0.02, 0],
};

const frame = (x, y, yaw = 0) => {
  const up = new THREE.Vector3(...y).normalize();
  const right = new THREE.Vector3(...x).addScaledVector(up, -new THREE.Vector3(...x).dot(up)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, new THREE.Vector3().crossVectors(right, up))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
};
/* For the left hand: x is where the thumb points, y is where the back of the hand faces. */
const FROM_SIDE = frame([0, 1, 0.1], [-1, 0.1, 0.35], -0.3);
const FROM_BELOW = frame([-0.2, 0, -1], [-0.45, -1, 0], -0.4);
const FROM_ABOVE = frame([1, 0, 0.35], [-0.35, 1, 0.2], -0.95);
const TOWARD = frame([0.7, 0.7, 0], [-0.7, 0.6, 0.4], -0.1);
const RIGHT_BOLT = frame([-0.4, -1, 0], [1, -0.2, 0.5], 0.5);

const between = (keys, t) => {
  let i = keys.length - 1;
  while (i > 0 && keys[i][0] > t) i -= 1;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  return [a, b, b[0] > a[0] ? smooth(clamp((t - a[0]) / (b[0] - a[0]))) : 1];
};
const track = (keys, t, out) => {
  const [a, b, f] = between(keys, t);
  for (let i = 0; i < 6; i += 1) out[i] = (a[1][i] ?? 0) + ((b[1][i] ?? 0) - (a[1][i] ?? 0)) * f;
  return out;
};
const step = (t, a, b) => smooth(clamp((t - a) / (b - a)));

/* gun: [time, [x, y, z, pitch, yaw, roll]]. left/right: [time, place, fingers]. cues: [time, sound]. */
const MOVES = {
  mag: {
    gun: [[0, []], [0.12, [-0.03, 0.09, 0.02, 0.2, 0.36, -0.44]], [0.3, [-0.03, 0.11, 0.01, 0.26, 0.42, -0.54]], [0.56, [-0.03, 0.095, 0.02, 0.22, 0.4, -0.5]], [0.62, [-0.03, 0.135, 0.01, 0.31, 0.38, -0.46]], [0.7, [-0.01, 0.07, 0.03, 0.24, 0.26, -0.28]], [0.82, [0, 0.045, 0.05, 0.2, 0.14, -0.24]], [0.86, [0, 0.035, 0.02, 0.12, 0.1, -0.16]], [1, []]],
    left: [[0, 'grip'], [0.14, 'mag'], [0.2, 'mag'], [0.36, 'belt'], [0.44, 'belt'], [0.56, 'magLow'], [0.61, 'mag'], [0.65, 'mag'], [0.76, 'bolt', 'pinch'], [0.8, 'bolt', 'pinch'], [0.86, 'boltBack', 'pinch'], [1, 'grip']],
    held: [0.18, 0.62], slide: [0.8, 0.9], cues: [[0.18, 'mag-out'], [0.61, 'mag-in'], [0.82, 'rack']], full: 0.62,
  },
  pistol: {
    gun: [[0, []], [0.14, [-0.03, 0.12, 0.03, 0.26, 0.5, -0.4]], [0.4, [-0.03, 0.13, 0.03, 0.3, 0.54, -0.46]], [0.56, [-0.03, 0.12, 0.03, 0.28, 0.5, -0.42]], [0.61, [-0.03, 0.155, 0.02, 0.36, 0.46, -0.38]], [0.76, [-0.02, 0.06, 0.06, 0.16, 0.24, 0.1]], [0.84, [-0.02, 0.05, 0.1, 0.12, 0.2, 0.08]], [1, []]],
    left: [[0, 'grip'], [0.14, 'belt', 'hold'], [0.36, 'belt', 'hold'], [0.52, 'magLow'], [0.61, 'mag'], [0.66, 'mag', 'flat'], [0.75, 'over', 'pinch'], [0.79, 'over', 'pinch'], [0.85, 'overBack', 'pinch'], [1, 'grip']],
    falls: [0.12, 0.3], held: [0.3, 0.62], slide: [0.79, 0.9], cues: [[0.12, 'mag-out'], [0.61, 'mag-in'], [0.8, 'rack']], full: 0.62,
  },
  cylinder: {
    gun: [[0, []], [0.13, [-0.04, 0.07, 0.05, 0.5, 0.24, -0.5]], [0.26, [-0.04, 0.09, 0.05, 1.05, 0.2, -0.42]], [0.36, [-0.04, 0.05, 0.05, -0.12, 0.3, -0.6]], [0.74, [-0.04, 0.06, 0.06, 0.02, 0.28, -0.55]], [0.84, [0, 0.07, 0.03, 0.2, 0.05, 0.46]], [0.9, [0, 0.05, 0.03, 0.16, 0.02, 0.1]], [1, []]],
    left: [[0, 'grip'], [0.1, 'drum', 'open'], [0.24, 'drum', 'open'], [0.38, 'belt', 'pinch'], [0.44, 'belt', 'pinch'], [0.6, 'drumBack', 'pinch'], [0.68, 'drumIn', 'pinch'], [0.76, 'drum', 'flat'], [0.82, 'drumShut', 'flat'], [1, 'grip']],
    drum: [0.1, 0.18, 0.76, 0.82], prop: ['loader', 0.4, 0.7], cues: [[0.11, 'latch'], [0.26, 'shells-drop'], [0.67, 'mag-in'], [0.82, 'latch']], full: 0.68,
  },
  shells: {
    gun: [[0, []], [0.12, [-0.03, 0.06, 0.03, 0.3, 0.22, -0.62]], [0.72, [-0.03, 0.07, 0.03, 0.34, 0.2, -0.66]], [0.82, [0, 0.03, 0.02, 0.16, 0.06, 0]], [0.9, [0, 0.03, 0.05, 0.1, 0.04, 0.04]], [1, []]],
    left: 'shells', loads: [0.14, 0.74], slide: [0.84, 0.96], ride: 0.8, cues: [[0.86, 'rack']], full: 0.74,
  },
  box: {
    gun: [[0, []], [0.12, [-0.04, 0.09, 0.02, 0.18, 0.3, -0.3]], [0.34, [-0.05, 0.12, 0.02, 0.24, 0.36, -0.42]], [0.58, [-0.05, 0.1, 0.03, 0.2, 0.34, -0.38]], [0.64, [-0.04, 0.145, 0.02, 0.28, 0.32, -0.34]], [0.76, [0, 0.03, 0.04, 0.1, 0.2, -0.24]], [0.86, [0, 0.03, 0.02, 0.16, 0.12, -0.14]], [1, []]],
    left: [[0, 'grip'], [0.14, 'mag'], [0.21, 'mag'], [0.36, 'belt'], [0.45, 'belt'], [0.57, 'magLow'], [0.64, 'mag'], [0.7, 'mag'], [0.76, 'top', 'flat'], [0.8, 'topHigh', 'flat'], [0.84, 'top', 'flat'], [1, 'grip']],
    held: [0.2, 0.65], cues: [[0.2, 'mag-out'], [0.64, 'mag-in'], [0.84, 'slap']], full: 0.65,
  },
  cell: {
    gun: [[0, []], [0.12, [-0.02, 0.07, 0.04, 0.16, 0.42, 0.14]], [0.2, [-0.02, 0.1, 0.05, 0.28, 0.46, 0.2]], [0.5, [-0.02, 0.08, 0.05, 0.18, 0.5, 0.16]], [0.6, [-0.005, 0.085, 0.04, 0.18, 0.4, 0.1]], [0.74, [0, 0.05, 0.03, 0.2, 0.1, -0.05]], [1, []]],
    left: [[0, 'grip'], [0.1, 'port', 'open'], [0.17, 'port', 'open'], [0.32, 'belt', 'hold'], [0.4, 'belt', 'hold'], [0.52, 'portOut', 'hold'], [0.6, 'port', 'hold'], [0.66, 'port', 'flat'], [0.76, 'portOut', 'open'], [1, 'grip']],
    prop: ['cell', 0.34, 0.61], pops: 0.17, cues: [[0.16, 'cell-out'], [0.6, 'cell-in'], [0.68, 'power-up']], full: 0.95, fill: [0.62, 0.95],
  },
  crank: {
    gun: [[0, []], [0.14, [-0.03, 0.07, 0.04, 0.5, 0.26, 0.2]], [0.8, [-0.03, 0.075, 0.04, 0.54, 0.24, 0.18]], [1, []]],
    left: 'crank', cues: [[0.12, 'vent'], [0.26, 'crank'], [0.38, 'crank'], [0.5, 'crank'], [0.62, 'crank'], [0.76, 'power-up']], full: 0.95, fill: [0.2, 0.82], vents: 0.12,
  },
  drop: {
    gun: [[0, []], [0.14, [-0.02, 0.0, 0.04, -0.1, 0.18, 0.1]], [0.5, [-0.02, -0.01, 0.04, -0.12, 0.16, 0.08]], [0.62, [-0.02, -0.035, 0.04, -0.06, 0.16, 0.06]], [0.72, [0, 0.03, 0.02, 0.22, 0.05, 0]], [0.8, [0, 0, 0.03, -0.05, 0.04, 0.12]], [0.88, [0, 0.01, 0.03, 0.05, 0.04, -0.08]], [1, []]],
    left: [[0, 'grip'], [0.18, 'belt', 'hold'], [0.24, 'belt', 'hold'], [0.42, 'topHigh', 'hold'], [0.52, 'topHigh', 'hold'], [0.6, 'top', 'open'], [0.74, 'topHigh', 'open'], [1, 'grip']],
    prop: ['snack', 0.2, 0.6], cues: [[0.56, 'cork'], [0.72, 'gulp']], full: 0.75, fill: [0.6, 0.9],
  },
  front: {
    gun: [[0, []], [0.14, [-0.02, 0, 0.08, 0.7, 0.3, 0.1]], [0.6, [-0.02, 0, 0.08, 0.72, 0.28, 0.1]], [0.66, [-0.02, -0.03, 0.09, 0.72, 0.28, 0.1]], [0.8, [0, 0.03, 0.02, 0.2, 0.05, 0]], [1, []]],
    left: [[0, 'grip'], [0.16, 'belt', 'hold'], [0.24, 'belt', 'hold'], [0.44, 'muzzleOut', 'hold'], [0.56, 'muzzle', 'hold'], [0.64, 'muzzle', 'flat'], [0.76, 'muzzleOut', 'open'], [1, 'grip']],
    prop: ['charge', 0.2, 0.6], cues: [[0.55, 'cork'], [0.65, 'slap']], full: 0.68,
  },
  star: {
    gun: [[0, []], [0.14, [-0.02, 0.01, 0.05, -0.06, 0.14, 0.34]], [0.5, [-0.02, 0.01, 0.05, -0.08, 0.14, 0.36]], [0.64, [-0.01, 0.01, 0.03, 0, 0.1, 0.2]], [0.8, [-0.01, 0.01, 0.09, 0.05, 0.08, 0.12]], [0.86, [0, 0.01, 0.02, 0, 0, 0]], [1, []]],
    left: [[0, 'grip'], [0.16, 'belt', 'pinch'], [0.22, 'belt', 'pinch'], [0.42, 'nockHigh', 'pinch'], [0.5, 'nock', 'pinch'], [0.6, 'string', 'pinch'], [0.78, 'stringBack', 'pinch'], [0.82, 'stringBack', 'open'], [1, 'grip']],
    prop: ['star', 0.2, 0.52], cues: [[0.5, 'chime'], [0.62, 'draw'], [0.8, 'latch']], full: 0.55, fill: [0.5, 0.8],
  },
  pat: {
    gun: [[0, []], [0.16, [-0.05, 0.03, 0.05, 0.1, 0.5, 0.06]], [0.26, [-0.05, 0.015, 0.05, 0.02, 0.5, 0.06]], [0.36, [-0.05, 0.035, 0.05, 0.12, 0.5, 0.02]], [0.46, [-0.05, 0.015, 0.05, 0.02, 0.5, 0.1]], [0.56, [-0.05, 0.035, 0.05, 0.12, 0.5, 0.02]], [0.68, [-0.05, 0.05, 0.05, 0.5, 0.42, 0]], [0.8, [0, 0.02, 0.02, 0.1, 0.1, 0]], [1, []]],
    left: [[0, 'grip'], [0.16, 'topHigh', 'relaxed'], [0.26, 'top', 'relaxed'], [0.36, 'topHigh', 'relaxed'], [0.46, 'top', 'relaxed'], [0.56, 'topHigh', 'relaxed'], [0.8, 'belt', 'relaxed'], [1, 'grip']],
    cues: [[0.24, 'squeak'], [0.44, 'squeak'], [0.68, 'quack']], full: 0.68, fill: [0.2, 0.7],
  },
  toss: {
    gun: [[0, []], [0.12, [0.02, 0.05, 0.02, 0.5, 0, -0.5]], [0.3, [0.05, -0.5, 0.1, 1.4, 0, -1]], [0.42, [0.02, -0.5, 0.1, -0.7, 0, 0.2]], [0.58, [-0.03, 0.05, 0.03, 0.34, 0.32, 0.14]], [0.74, [-0.03, 0.045, 0.03, 0.3, 0.32, 0.18]], [1, []]],
    left: [[0, 'grip'], [0.5, 'belt', 'open'], [0.62, 'nockHigh', 'pinch'], [0.78, 'muzzleOut', 'pinch'], [1, 'grip']],
    cues: [[0.16, 'throw'], [0.62, 'peel'], [0.72, 'peel']], full: 0.45,
  },
  spin: {
    gun: [[0, []], [0.16, [-0.03, 0.03, 0.05, 0.2, 0.34, 0.16]], [0.7, [-0.03, 0.035, 0.05, 0.22, 0.32, 0.12]], [1, []]],
    left: [[0, 'grip'], [0.16, 'top', 'open'], [0.24, 'topRight', 'open'], [0.34, 'topHigh', 'open'], [0.4, 'top', 'open'], [0.48, 'topRight', 'open'], [0.58, 'topHigh', 'open'], [0.64, 'top', 'open'], [0.72, 'topRight', 'open'], [1, 'grip']],
    whirl: true, cues: [[0.2, 'crank'], [0.44, 'crank'], [0.68, 'power-up']], full: 0.9, fill: [0.2, 0.8],
  },
};

const DRAW = {
  pistol: { time: 0.42, gun: [[0, [0.05, -0.34, 0.12, -0.9, 0.2, 0.3]], [0.45, [0, 0.03, 0.02, 0.16, 0, -0.05]], [0.7, [0, 0.01, 0.04, 0.04, 0, 0.02]], [1, []]], left: [[0, 'belt', 'open'], [0.4, 'over', 'pinch'], [0.55, 'over', 'pinch'], [0.68, 'overBack', 'pinch'], [1, 'grip']], slide: [0.55, 0.8], cues: [[0.55, 'rack']] },
  revolver: { time: 0.5, gun: [[0, [0.05, -0.34, 0.1, -4.6, 0, 0.1]], [0.7, [0, 0.03, 0.02, 0.16, 0, 0]], [1, []]], left: [[0, 'belt', 'relaxed'], [0.6, 'belt', 'relaxed'], [1, 'grip']], cues: [[0.6, 'latch']] },
  onehand: { time: 0.4, gun: [[0, [0.05, -0.34, 0.1, -0.8, 0, 0.6]], [0.55, [0, 0.04, 0.02, 0.2, 0, -0.14]], [1, []]], left: [[0, 'grip'], [1, 'grip']], cues: [] },
  long: { time: 0.5, gun: [[0, [0.06, -0.38, 0.12, -0.75, 0.5, 0.5]], [0.42, [0, 0.03, 0.02, 0.1, 0.06, -0.12]], [0.62, [0, 0.03, 0.03, 0.08, 0.05, -0.16]], [1, []]], left: [[0, 'belt', 'open'], [0.36, 'bolt', 'pinch'], [0.5, 'bolt', 'pinch'], [0.64, 'boltBack', 'pinch'], [1, 'grip']], slide: [0.5, 0.75], cues: [[0.52, 'rack']] },
  pump: { time: 0.55, gun: [[0, [0.06, -0.38, 0.1, 0.9, 0.3, 0.3]], [0.45, [0, 0.04, 0.02, 0.3, 0, 0.06]], [0.66, [0, 0.01, 0.05, 0.05, 0, 0]], [1, []]], left: [[0, 'grip'], [1, 'grip']], ride: 0, slide: [0.45, 0.85], cues: [[0.5, 'rack']] },
  energy: { time: 0.48, gun: [[0, [0.05, -0.36, 0.1, -0.7, 0.3, -0.5]], [0.5, [0, 0.03, 0.03, 0.14, 0.05, 0.06]], [1, []]], left: [[0, 'belt', 'open'], [0.36, 'port', 'flat'], [0.55, 'port', 'flat'], [1, 'grip']], fill: [0.3, 0.8], cues: [[0.42, 'power-up']] },
};
const DRAWS = { pistol: 'pistol', revolver: 'revolver', onehand: 'onehand', smg: 'long', rifle: 'long', heavy: 'long', sniper: 'long', shotgun: 'pump', lever: 'pump' };

const INSPECT = {
  long: { time: 3.4, gun: [[0, []], [0.14, [-0.04, 0.07, 0.1, 0.34, 0.75, -0.2]], [0.36, [-0.05, 0.09, 0.12, 0.4, 0.95, -0.34]], [0.5, [0.02, 0.07, 0.1, 0.3, -0.5, 0.55]], [0.76, [0.03, 0.08, 0.12, 0.36, -0.72, 0.75]], [0.88, [0, 0.04, 0.04, 0.12, 0, 0.1]], [1, []]], left: [[0, 'grip'], [0.14, 'grip'], [0.24, 'topHigh', 'open'], [0.32, 'top', 'flat'], [0.42, 'topHigh', 'open'], [0.52, 'grip'], [1, 'grip']], cues: [[0.3, 'cloth'], [0.5, 'cloth']] },
  pistol: { time: 3, gun: [[0, []], [0.12, [-0.02, 0.09, 0.08, 0.5, 0.4, 0.1]], [0.32, [-0.03, 0.1, 0.1, 0.5, 0.95, -0.4]], [0.44, [-0.01, 0.09, 0.08, 0.3, 0.1, 0.2]], [0.66, [0, 0.09, 0.08, -6.2, 0, 0]], [0.8, [0, 0.06, 0.06, -6.45, 0, 0.1]], [1, [0, 0, 0, -6.283, 0, 0]]], left: [[0, 'grip'], [0.12, 'port', 'open'], [0.4, 'belt', 'relaxed'], [0.8, 'belt', 'relaxed'], [1, 'grip']], cues: [[0.44, 'cloth'], [0.7, 'latch']] },
};

const SNACKS = { inferno: 'chili', kraken: 'fish', bubbler: 'bottle', boombox: 'tape' };
const metal = new THREE.MeshStandardMaterial({ color: 0x3a3745, roughness: 0.36, metalness: 0.85 });
const part = (geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return mesh;
};
const paint = (color, roughness = 0.35, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const PROPS = {
  cell: (energy) => [part(new THREE.CylinderGeometry(0.0145, 0.0145, 0.052, 20), energy), part(new THREE.CylinderGeometry(0.018, 0.018, 0.011, 20), metal, 0, 0.028), part(new THREE.CylinderGeometry(0.018, 0.018, 0.011, 20), metal, 0, -0.028), part(new THREE.BoxGeometry(0.006, 0.05, 0.038), metal)],
  shell: () => [part(new THREE.CylinderGeometry(0.0095, 0.0095, 0.042, 16), paint(0xc2281e, 0.4), 0, 0.006), part(new THREE.CylinderGeometry(0.0104, 0.0104, 0.015, 16), paint(0xe2ab46, 0.25, 1), 0, -0.02)],
  loader: () => [part(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 22), metal, 0, 0, 0.012, HALF), ...Array.from({ length: 6 }, (_, i) => part(new THREE.CylinderGeometry(0.0062, 0.0062, 0.032, 12), paint(0xe2ab46, 0.25, 1), Math.sin(i * 1.047) * 0.0145, Math.cos(i * 1.047) * 0.0145, -0.01, HALF))],
  charge: () => [part(new THREE.CylinderGeometry(0.03, 0.03, 0.075, 24), paint(0xff6fb0)), part(new THREE.CylinderGeometry(0.0305, 0.0305, 0.014, 24), paint(0xffcf1e), 0, 0.015), part(new THREE.CylinderGeometry(0.0305, 0.0305, 0.014, 24), paint(0x36b6f0), 0, -0.015), part(new THREE.SphereGeometry(0.029, 20, 10, 0, 7, 0, HALF), paint(0xfff3dc), 0, 0.037)],
  star: (energy) => {
    const outline = Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin(i * 0.628) * (i % 2 ? 0.014 : 0.032), Math.cos(i * 0.628) * (i % 2 ? 0.014 : 0.032)));
    return [part(new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.006, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 2 }), energy, 0, 0, -0.01)];
  },
  chili: () => [part(new THREE.SphereGeometry(0.018, 18, 14).scale(0.8, 2.2, 0.8), paint(0xd81e12, 0.18)), part(new THREE.CylinderGeometry(0.004, 0.007, 0.022, 8), paint(0x3f7a2a), 0, 0.044)],
  fish: () => [part(new THREE.SphereGeometry(0.02, 20, 14).scale(0.5, 0.95, 2), paint(0xff8a3d, 0.25)), part(new THREE.ConeGeometry(0.018, 0.026, 4).scale(0.3, 1, 1), paint(0xff6a1a, 0.3), 0, 0, 0.05, -HALF), part(new THREE.SphereGeometry(0.0042, 10, 8), paint(0x141018), 0.0085, 0.006, -0.026), part(new THREE.SphereGeometry(0.0042, 10, 8), paint(0x141018), -0.0085, 0.006, -0.026)],
  bottle: () => [part(new THREE.CylinderGeometry(0.021, 0.023, 0.062, 22), paint(0x36b6f0, 0.15)), part(new THREE.SphereGeometry(0.021, 20, 10, 0, 7, 0, HALF).scale(1, 0.6, 1), paint(0x36b6f0, 0.15), 0, 0.031), part(new THREE.CylinderGeometry(0.0085, 0.0085, 0.018, 14), paint(0xffcf1e), 0, 0.05), part(new THREE.CylinderGeometry(0.0232, 0.0238, 0.026, 22), paint(0xfff3dc), 0, -0.004)],
  tape: () => [part(new THREE.BoxGeometry(0.066, 0.043, 0.01), paint(0x2a2433)), part(new THREE.BoxGeometry(0.054, 0.02, 0.0108), paint(0xff6fb0), 0, 0.006), ...[-0.013, 0.013].map((x) => part(new THREE.CylinderGeometry(0.0058, 0.0058, 0.0114, 14), paint(0xfff3dc), x, 0.006, 0, HALF))],
};

const M = Array.from({ length: 8 }, () => new THREE.Matrix4());
const P = Array.from({ length: 12 }, () => new THREE.Vector3());
const Q = Array.from({ length: 6 }, () => new THREE.Quaternion());
const E = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);
const G = 0.6;
const PALM = new THREE.Vector3(-0.004, -0.034, -0.082);

export class ViewModel {
  constructor(parent) {
    this.root = new THREE.Group();
    this.gun = new THREE.Group();
    this.root.add(this.gun);
    parent.add(this.root);
    this.arms = { R: new Arm(1), L: new Arm(-1) };
    this.root.add(this.arms.R.mesh, this.arms.L.mesh);
    this.props = {};
    this.offset = [0, 0, 0, 0, 0, 0];
    this.base = [0, 0, 0, 0, 0, 0];
    this.curl = { L: new Float32Array(16), R: new Float32Array(16) };
    this.now = { L: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, R: { p: new THREE.Vector3(), q: new THREE.Quaternion() } };
    this.elbows = { L: new THREE.Vector3(-0.3, -0.6, -0.6), R: new THREE.Vector3(0.3, -0.6, -0.6) };
    this.rest = new THREE.Matrix4();
    Object.assign(this, { action: null, clock: 0, back: 0, backV: 0, up: 0, upV: 0, twist: 0, twistV: 0, run: 0, trigger: 0, energy: 1, side: 1, fresh: true, reloading: null, pending: null });
    this.cue = () => {};
    this.cast = [];
  }

  /* How far into a reload the weapon counts as full. */
  fullAt(id) {
    return MOVES[RELOAD[id]].full;
  }

  setSide(side) {
    this.side = side;
    this.root.scale.x = side;
  }

  wear(outfit, finish) {
    const look = FINISHES[finish] ?? FINISHES.bone;
    this.arms.L.wear(outfit, look);
    this.arms.R.wear(outfit, look);
  }

  hold(id, blaster, quiet = false) {
    this.id = id;
    this.blaster = blaster;
    this.style = styleOf(id);
    this.feel = FEEL[this.style];
    this.grips = GRIPS[id];
    this.reloading = null;
    this.energy = 1;
    this.dropProp();
    if (blaster.mag) blaster.mag.visible = true;
    const draw = DRAW[DRAWS[this.style] ?? 'energy'];
    this.action = quiet ? null : { ...draw, name: 'draw', t: 0, cued: 0 };
    this.fresh = quiet;
    this.light = WARM[id] ?? null;
  }

  inspect() {
    if (this.action || this.reloading !== null) return;
    this.action = { ...INSPECT[['pistol', 'revolver', 'onehand'].includes(this.style) ? 'pistol' : 'long'], name: 'inspect', t: 0, cued: 0 };
  }

  empty() {
    this.upV -= 1.6;
    this.twistV += 1;
    this.trigger = 1;
  }

  fire(kick) {
    const { feel } = this;
    const power = 0.45 + kick * 0.55;
    if (this.action?.name === 'inspect' || (this.action?.name === 'draw' && this.action.t > 0.25)) this.action = null;
    this.backV += feel.back * feel.snap * 2.1 * Math.min(1.15, power);
    this.upV += feel.up * feel.snap * 1.5 * Math.min(1.15, power);
    this.twistV += (Math.random() - 0.5) * feel.roll * feel.snap * 4 * power;
    this.trigger = 1;
    this.sinceShot = 0;
    if (this.style === 'sniper' && this.id === 'marksman') this.bolt = 0;
  }

  dropProp() {
    for (const prop of Object.values(this.props)) prop.visible = false;
  }

  prop(name) {
    const kind = name === 'snack' ? SNACKS[this.id] ?? 'chili' : name;
    if (!this.props[kind]) {
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.add(...PROPS[kind](this.blaster.energy));
      group.userData.lit = kind === 'cell' || kind === 'star';
      this.props[kind] = group;
      this.root.add(group);
    }
    const group = this.props[kind];
    if (group.userData.lit) group.children[0].material = this.blaster.energy;
    return group;
  }

  /* Where a hand goes, in the gun's own space (gun units), or null for a spot fixed to the body. */
  spot(name, hand, p, q, curl, fingers) {
    const { grips, blaster } = this;
    const fit = name === 'grip' ? (hand === 'R' ? grips.r : grips.l) : name === 'mag' || name === 'magLow' ? grips.m : null;
    const reach = (x, y, z, turn) => {
      q.copy(turn);
      p.copy(PALM).applyQuaternion(q).multiplyScalar(-1 / G);
      p.x += x;
      p.y += y;
      p.z += z;
    };
    const wide = grips.w;
    const { muzzle, y } = blaster;
    const top = grips.top;
    if (fit) {
      p.fromArray(fit.p);
      q.fromArray(fit.q);
      if (name === 'magLow') p.y -= 0.24;
      curl.set(fit.c);
    } else if (name === 'port' || name === 'portOut') reach(-wide - (name === 'port' ? 0.035 : 0.14), y + 0.02, -0.04, FROM_SIDE);
    else if (name === 'bolt' || name === 'boltBack') reach(-wide - 0.03, y + 0.03, name === 'bolt' ? -0.1 : 0.04, FROM_SIDE);
    else if (name === 'over' || name === 'overBack') reach(0, top + 0.015, name === 'over' ? -0.02 : 0.08, FROM_ABOVE);
    else if (name === 'top') reach(-0.01, top + 0.03, -0.1, FROM_ABOVE);
    else if (name === 'topHigh') reach(-0.03, top + 0.18, -0.1, FROM_ABOVE);
    else if (name === 'topRight') reach(0.09, top - 0.01, -0.16, FROM_ABOVE);
    else if (name === 'drum') reach(-0.1, 0.1, -0.12, FROM_SIDE);
    else if (name === 'drumShut') reach(-0.045, 0.1, -0.12, FROM_SIDE);
    else if (name === 'drumBack') reach(-0.13, 0.13, 0.14, TOWARD);
    else if (name === 'drumIn') reach(-0.115, 0.115, 0.045, TOWARD);
    else if (name === 'muzzle') reach(-0.01, y, -muzzle - 0.03, TOWARD);
    else if (name === 'muzzleOut') reach(-0.05, y + 0.05, -muzzle - 0.16, TOWARD);
    else if (name === 'nock' || name === 'nockHigh') reach(-0.01, y + (name === 'nock' ? 0.03 : 0.16), -0.5, FROM_ABOVE);
    else if (name === 'string' || name === 'stringBack') reach(0, y + 0.02, name === 'string' ? -0.4 : -0.06, FROM_ABOVE);
    else if (name === 'gate') reach(-0.01, -0.01, -0.12, FROM_BELOW);
    else if (name === 'gateLow') reach(-0.09, -0.12, -0.04, FROM_BELOW);
    else if (name === 'boltR') reach(0.075, 0.1, 0.06, RIGHT_BOLT);
    else if (name === 'boltRBack') reach(0.075, 0.13, 0.17, RIGHT_BOLT);
    if (!fit) curl.set(CURLS[fingers] ?? CURLS.relaxed);
    else if (fingers) curl.set(CURLS[fingers]);
    return name !== 'belt' && !(name === 'grip' && !fit);
  }

  aimHand(hand, name, fingers, out, into) {
    const p = into.p;
    const q = into.q;
    if (this.spot(name, hand, p, q, out, fingers)) {
      p.multiplyScalar(G).applyMatrix4(this.rest);
      q.premultiply(this.turn);
    } else {
      const s = hand === 'L' ? -1 : 1;
      p.set(s * 0.17, -0.56, -0.56);
      q.setFromEuler(E.set(0.5, s * 0.1, s * 0.4));
      out.set(CURLS[fingers] ?? CURLS.relaxed);
    }
  }

  hands(keys, hand, t) {
    const [a, b, f] = between(keys, t);
    const one_ = (this.tmpA ??= { p: new THREE.Vector3(), q: new THREE.Quaternion(), c: new Float32Array(16) });
    const two = (this.tmpB ??= { p: new THREE.Vector3(), q: new THREE.Quaternion(), c: new Float32Array(16) });
    this.aimHand(hand, a[1], a[2], one_.c, one_);
    this.aimHand(hand, b[1], b[2], two.c, two);
    const goal = this.now[hand];
    goal.p.copy(one_.p).lerp(two.p, f);
    const far = one_.p.distanceTo(two.p);
    goal.p.y += Math.sin(f * Math.PI) * Math.min(0.03, far * 0.12);
    goal.q.copy(one_.q).slerp(two.q, f);
    for (let i = 0; i < 16; i += 1) this.curl[hand][i] = one_.c[i] + (two.c[i] - one_.c[i]) * f;
  }

  cues(action, t) {
    const list = action.cues;
    while (action.cued < list.length && list[action.cued][0] <= t) {
      this.cue(list[action.cued][1], this);
      action.cued += 1;
    }
  }

  /* progress: null, or how far the reload is from 0 to 1. The game rules own the clock, not the animation. */
  update(dt, time, { progress, sway, sight, aspect, moving, spinner }) {
    const { blaster, feel, grips, gun, base, offset } = this;
    if (!blaster) return;
    dt = Math.min(dt, 0.05);
    this.sinceShot = (this.sinceShot ?? 9) + dt;
    if (progress !== null && this.reloading === null) {
      this.action = { ...MOVES[RELOAD[this.id]], name: 'reload', t: 0, cued: 0 };
      if (this.action.left === 'shells') this.shellKeys(this.action);
      if (this.action.left === 'crank') this.crankKeys(this.action);
    }
    if (progress === null && this.reloading !== null && this.action?.name === 'reload') this.action = null;
    this.reloading = progress;
    const { action } = this;
    let t = 0;
    if (action) {
      if (action.name === 'reload') action.t = progress;
      else action.t += dt / action.time;
      if (action.t >= 1) {
        this.cues(action, 1);
        this.action = null;
      } else {
        t = action.t;
        this.cues(action, t);
      }
    }
    const busy = this.action;
    if (busy) track(busy.gun, t, offset);
    else offset.fill(0);
    if (busy?.name === 'inspect' && t > 0.99) offset.fill(0);

    const settle = (value, speed, rate) => {
      const force = -rate * rate * value - 2 * rate * 0.72 * speed;
      return [value + (speed + force * dt) * dt, speed + force * dt];
    };
    for (let left = dt; left > 0; left -= 0.012) {
      const s = Math.min(0.012, left);
      const go = (value, speed, rate) => { const v = speed + (-rate * rate * value - 1.44 * rate * speed) * s; return [value + v * s, v]; };
      [this.back, this.backV] = go(this.back, this.backV, feel.snap);
      [this.up, this.upV] = go(this.up, this.upV, feel.snap * 0.92);
      [this.twist, this.twistV] = go(this.twist, this.twistV, feel.snap * 1.1);
    }
    if (!Number.isFinite(this.back + this.up + this.twist)) [this.back, this.up, this.twist] = settle(0, 0, 1).concat(0);
    this.trigger *= Math.exp(-dt * 16);
    const wantRun = !busy && sight < 0.1 && this.sinceShot > 0.7 ? clamp(moving) : 0;
    this.run += (wantRun - this.run) * ease(wantRun ? 5 : 16, dt);
    const { run } = this;

    const wide = aspect > 0.8;
    const aim = 1 - sight;
    const calm = 0.35 + 0.65 * aim;
    const breath = Math.sin(time * 1.55);
    const lineUp = grips.sight ? -grips.sight * G : -(grips.top + 0.03) * G;
    base[0] = ((wide ? 0.15 : 0.062) + feel.x) * aim + sway.x;
    base[1] = (-0.27 + feel.y) * aim + lineUp * sight + (breath * 0.0035 + Math.sin(time * 0.83) * 0.0015) * calm + sway.y;
    base[2] = (wide ? -0.76 : -0.82) + feel.z * aim - 0.05 * sight;
    base[3] = 0.075 * aim + sway.pitch + breath * 0.004 * calm;
    base[4] = 0.075 * aim + sway.yaw + Math.sin(time * 0.7) * 0.004 * calm;
    base[5] = sway.roll + Math.sin(time * 0.95) * 0.004 * calm;
    const kickBack = clamp(this.back, -0.05, 0.2) * (1 - sight * 0.45);
    const kickUp = clamp(this.up, -0.3, 0.9) * (1 - sight * 0.6);
    const step_ = run * Math.sin(time * 9.5) * 0.012;
    gun.position.set(
      base[0] + offset[0] + feel.run[0] * run + step_,
      base[1] + offset[1] + feel.run[1] * run + kickUp * 0.045 - Math.abs(step_) * 0.6,
      base[2] + offset[2] + feel.run[2] * run + kickBack,
    );
    gun.rotation.set(base[3] + offset[3] + feel.run[3] * run + kickUp * 0.55, base[4] + offset[4] + feel.run[4] * run + this.twist * 0.25, base[5] + offset[5] + feel.run[5] * run + this.twist * 0.6, 'YXZ');
    gun.scale.setScalar(G);
    this.turn = gun.quaternion;
    this.rest.compose(gun.position, gun.quaternion, one);

    this.parts(busy, t, spinner);
    if (!busy || busy.right === undefined) {
      if (this.bolt !== undefined && this.bolt < 1) {
        this.bolt = Math.min(1, this.bolt + dt / 1.05);
        this.hands([[0, 'grip'], [0.24, 'grip'], [0.4, 'boltR', 'pinch'], [0.46, 'boltR', 'pinch'], [0.58, 'boltRBack', 'pinch'], [0.7, 'boltR', 'pinch'], [0.76, 'boltR', 'pinch'], [1, 'grip']], 'R', this.bolt);
      } else this.hands([[0, 'grip']], 'R', 0);
    }
    this.curl.R[3] += this.trigger * 0.1;
    this.curl.R[4] += this.trigger * 0.32;
    if (busy) this.hands(busy.left, 'L', t);
    else this.hands([[0, 'grip']], 'L', 0);
    if ((!busy || (busy.ride !== undefined && t >= busy.ride)) && blaster.slide && ['shotgun', 'lever'].includes(this.style) && this.id === 'pump') this.now.L.p.add(P[0].set(0, 0, blaster.slide.position.z * G).applyQuaternion(this.turn));
    if (busy) this.carry(busy, t);
    else this.settleParts();
    this.placeArms(dt);
    this.fly(dt);
  }

  shellKeys(action) {
    const count = 4;
    const [from, to] = action.loads;
    const each = (to - from) / count;
    const keys = [[0, 'grip'], [from * 0.6, 'belt', 'pinch']];
    const cues = [];
    action.shells = [];
    for (let i = 0; i < count; i += 1) {
      const at = from + i * each;
      keys.push([at + each * 0.12, i ? 'gateLow' : 'belt', 'pinch'], [at + each * 0.5, 'gateLow', 'pinch'], [at + each * 0.8, 'gate', 'pinch'], [at + each * 0.94, 'gate', 'flat']);
      cues.push([at + each * 0.8, 'shell-in']);
      action.shells.push([at + each * 0.12, at + each * 0.82]);
    }
    keys.push([0.82, 'grip'], [1, 'grip']);
    Object.assign(action, { left: keys, cues: [...cues, ...action.cues] });
  }

  crankKeys(action) {
    const keys = [[0, 'grip'], [0.14, 'port', 'hold']];
    for (let i = 0; i <= 8; i += 1) keys.push([0.2 + i * 0.06, i % 2 ? 'boltBack' : 'bolt', 'hold']);
    keys.push([0.78, 'port', 'open'], [1, 'grip']);
    Object.assign(action, { left: keys });
  }

  parts(action, t) {
    const { blaster } = this;
    if (blaster.slide && action?.slide) blaster.slide.position.z = Math.sin(step(t, ...action.slide) * Math.PI) * blaster.travel;
    if (this.bolt !== undefined && this.bolt < 1 && blaster.slide) blaster.slide.position.z = (step(this.bolt, 0.46, 0.58) - step(this.bolt, 0.6, 0.72)) * blaster.travel;
    if (this.id === 'magnum' && blaster.spinner) {
      const open = action?.drum ? step(t, action.drum[0], action.drum[1]) - step(t, action.drum[2], action.drum[3]) : 0;
      blaster.spinner.position.x = -0.082 * open;
      if (open > 0.5 && t > 0.7) blaster.speed = 1.6;
    }
    if (action?.whirl) blaster.speed = Math.max(blaster.speed, 5 * (step(t, 0.18, 0.26) - step(t, 0.75, 1)));
    let energy = 1;
    if (action?.fill) energy = t < action.fill[0] ? (action.name === 'draw' ? 0.12 : 1 - 0.92 * step(t, 0.02, 0.18)) : 0.08 + 0.92 * step(t, ...action.fill);
    this.energy = energy;
  }

  settleParts() {
    const { mag } = this.blaster;
    if (mag && !this.magHome) {
      mag.matrixAutoUpdate = true;
      mag.position.copy(this.magAt ?? mag.position);
      mag.rotation.set(0, 0, 0);
      mag.scale.setScalar(1);
      mag.visible = true;
      this.magHome = true;
    }
    this.dropProp();
  }

  /* Things a hand is holding follow the hand exactly. */
  carry(action, t) {
    const { blaster, now, grips } = this;
    const hand = M[0].compose(now.L.p, now.L.q, one);
    const { mag } = blaster;
    if (mag && action.held) {
      if (this.magHome !== false) {
        this.magAt = mag.position.clone();
        this.magHome = false;
      }
      const [from, to] = action.held;
      const start = action.falls?.[0] ?? from;
      mag.visible = true;
      mag.position.copy(this.magAt);
      mag.rotation.set(0, 0, 0);
      mag.scale.setScalar(1);
      if (action.falls && t >= start && t < from) {
        const f = (t - start) / (from - start);
        mag.position.y -= f * f * 1.3 + f * 0.12;
        mag.rotation.x = f * 0.7;
        mag.visible = f < 0.85;
      } else if (t >= from && t < to && grips.m) {
        const atRest = M[1].compose(P[1].fromArray(grips.m.p).multiplyScalar(G), Q[1].fromArray(grips.m.q), one);
        const move = M[2].copy(this.rest).invert().multiply(hand).multiply(atRest.invert());
        const full = M[3].compose(P[2].copy(this.magAt).multiplyScalar(G), Q[2].identity(), one).premultiply(move);
        full.decompose(mag.position, mag.quaternion, P[3]);
        mag.position.divideScalar(G);
      }
    }
    this.dropProp();
    const spans = action.shells ? action.shells.map((s) => ['shell', ...s]) : action.prop ? [action.prop] : [];
    for (const [name, from, to] of spans) {
      if (t < from || t >= to) continue;
      const prop = this.prop(name);
      prop.visible = true;
      const tilt = Q[3].setFromEuler(E.set(name === 'shell' ? HALF * 0.9 : name === 'loader' ? 0.4 : 0.15, 0, name === 'shell' ? 0 : HALF, 'XYZ'));
      const at = name === 'shell' || name === 'loader' || name === 'star' ? P[4].set(-0.03, -0.045, -0.118) : P[4].set(-0.012, -0.036, -0.098);
      prop.matrix.compose(at, tilt, one).premultiply(hand);
      prop.matrixWorldNeedsUpdate = true;
    }
    if (action.pops && t >= action.pops && !action.popped) {
      action.popped = true;
      this.eject('cell', P[5].set(-grips.w - 0.02, blaster.y + 0.02, -0.04), [-0.75, 1.1, 0.1]);
    }
    if (this.id === 'magnum' && action.name === 'reload' && t > 0.24 && !action.popped) {
      action.popped = true;
      for (let i = 0; i < 6; i += 1) this.eject('shell', P[5].set(-0.09 + Math.cos(i) * 0.03, 0.12 + Math.sin(i) * 0.03, 0), [-0.15 + Math.cos(i * 2) * 0.25, 0.1 + Math.random() * 0.2, 0.5 + Math.random() * 0.4], 0.8);
    }
  }

  eject(name, at, speed, size = 1) {
    let item = this.cast.find((c) => c.name === name && c.life <= 0);
    if (!item) {
      if (this.cast.length > 12) return;
      const group = new THREE.Group();
      group.add(...PROPS[name](metal));
      item = { name, group, life: 0, v: new THREE.Vector3(), spin: new THREE.Vector3() };
      this.cast.push(item);
      this.root.add(group);
    }
    item.life = 0.9;
    item.group.position.copy(at).multiplyScalar(G).applyMatrix4(this.rest);
    item.group.quaternion.copy(this.turn);
    item.group.scale.setScalar(size);
    item.v.set(...speed).applyQuaternion(this.turn);
    item.spin.set(Math.random() * 9 - 4, Math.random() * 9 - 4, Math.random() * 14 - 7);
    item.group.visible = true;
  }

  fly(dt) {
    for (const item of this.cast) {
      if (item.life <= 0) continue;
      item.life -= dt;
      item.v.y -= 5.5 * dt;
      item.group.position.addScaledVector(item.v, dt);
      item.group.rotation.x += item.spin.x * dt;
      item.group.rotation.z += item.spin.z * dt;
      if (item.life <= 0 || item.group.position.y < -0.9) {
        item.life = 0;
        item.group.visible = false;
      }
    }
  }

  placeArms(dt) {
    for (const hand of ['R', 'L']) {
      const s = hand === 'L' ? -1 : 1;
      const { p, q } = this.now[hand];
      const shoulder = P[6].set(s * 0.17, -0.52, p.z + 0.4);
      const pole = P[7].set(s * 0.45, -1, 0);
      const back = P[8].set(0, 0, 1).applyQuaternion(q);
      const joint = reachElbow(p, shoulder, pole, P[9]);
      const way = joint.sub(p).normalize();
      const bent = way.angleTo(back);
      way.lerp(back, bent > 0.62 ? 1 - 0.62 / bent : 0).setLength(0.27);
      joint.copy(way).add(p);
      if (this.fresh) this.elbows[hand].copy(joint);
      else this.elbows[hand].lerp(joint, ease(24, dt)).sub(p).setLength(0.27).add(p);
      this.arms[hand].pose(p, q, this.curl[hand], this.elbows[hand], shoulder);
    }
    this.fresh = false;
  }

  set visible(on) {
    this.root.visible = on;
  }

  set armsVisible(on) {
    this.arms.L.mesh.visible = this.arms.R.mesh.visible = on;
    if (on) return;
    this.dropProp();
    this.cast.forEach((c) => { c.group.visible = false; });
  }
}
const WARM = {};
