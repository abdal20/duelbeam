import * as THREE from 'three';
import { Shape } from './surfaces.js';

const at = (x, y, z, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
const COLORS = [0xff6fb0, 0xffcf1e, 0x36b6f0, 0x46c96a, 0x8a5cff];

const solid = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0 });
const KINDS = {
  duck: () => {
    const ball = new THREE.SphereGeometry(1, 14, 10);
    const shape = new Shape().add(ball, at(0, 0, 0, 0.62, 0.52, 0.86), 0xffcf1e).add(ball, at(0, 0.62, -0.42, 0.42), 0xffcf1e).add(ball, at(0, 0.54, -0.86, 0.26, 0.09, 0.26), 0xff7a14);
    for (const s of [-1, 1]) shape.add(ball, at(s * 0.26, 0.76, -0.7, 0.07), 0x141018).add(ball, at(s * 0.56, 0.06, 0.08, 0.14, 0.32, 0.54), 0xf5b80c);
    return [shape.build(), solid()];
  },
  banana: () => {
    const curve = new THREE.CatmullRomCurve3([[0, 0.5, 0.9], [0, 0, 0.45], [0, -0.16, 0], [0, 0, -0.45], [0, 0.5, -0.9]].map((p) => new THREE.Vector3(...p)));
    const body = new THREE.TubeGeometry(curve, 16, 0.24, 6);
    const p = body.attributes.position;
    const middle = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 1) {
      const t = Math.floor(i / 7) / 16;
      curve.getPointAt(Math.min(1, t), middle);
      const s = 0.25 + 0.75 * Math.sin(Math.min(1, t) * Math.PI) ** 0.5;
      p.setXYZ(i, middle.x + (p.getX(i) - middle.x) * s, middle.y + (p.getY(i) - middle.y) * s, middle.z + (p.getZ(i) - middle.z) * s);
    }
    body.computeVertexNormals();
    const end = new THREE.SphereGeometry(0.1, 8, 6);
    return [new Shape().add(body, undefined, 0xffcf1e).add(end, at(0, 0.5, 0.9), 0x6b4a1e).add(end, at(0, 0.5, -0.9), 0x6b4a1e).build(), solid()];
  },
  confetti: () => {
    const shape = new Shape();
    for (let i = 0; i < 34; i += 1) {
      const [a, r] = [i * 2.4, Math.sqrt(i / 34)];
      const bit = new THREE.PlaneGeometry(0.16, 0.09).rotateX(i * 1.7).rotateY(i * 2.9);
      shape.add(bit, at(Math.cos(a) * r, Math.sin(a) * r, Math.sin(i * 5.1) * 0.9), COLORS[i % 5]);
    }
    return [shape.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide })];
  },
  bubble: () => [new THREE.SphereGeometry(1, 20, 14), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vN; varying vec3 vE; varying vec3 vP; void main() { vP = position; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelViewMatrix * instanceMatrix) * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vE; varying vec3 vP; void main() { float f = 1.0 - abs(dot(normalize(vN), vE)); vec3 c = 0.55 + 0.45 * cos(6.28 * (f * 1.6 + vP.y * 0.25 + vec3(0.0, 0.33, 0.67))); float shine = smoothstep(0.93, 0.98, dot(normalize(vN), normalize(vec3(-0.5, 0.6, 0.6)))); gl_FragColor = vec4(c * (0.4 + f * 1.1) + shine * 2.0, 0.1 + pow(f, 2.2) * 0.85 + shine); }',
  })],
  fire: () => [new THREE.IcosahedronGeometry(1, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vRim; varying float vHeat; void main() { vec4 p = modelViewMatrix * instanceMatrix * vec4(position * (1.0 + 0.18 * sin(position.x * 7.0 + position.y * 9.0)), 1.0); vRim = abs(dot(normalize(mat3(modelViewMatrix * instanceMatrix) * normal), normalize(-p.xyz))); vHeat = 1.0 - smoothstep(0.08, 0.5, length(instanceMatrix[0].xyz)); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float vRim; varying float vHeat; void main() { vec3 c = mix(vec3(0.9, 0.12, 0.01), vec3(1.8, 0.95, 0.25), vHeat * vRim); gl_FragColor = vec4(c * vRim * vRim * (0.25 + vHeat * 0.6), 1.0); }',
  })],
  star: () => {
    const outline = Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin(i * 0.628) * (i % 2 ? 0.42 : 1), Math.cos(i * 0.628) * (i % 2 ? 0.42 : 1)));
    return [new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.2, bevelSize: 0.08, bevelThickness: 0.12, bevelSegments: 1 }), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2, 1), toneMapped: false })];
  },
  planet: () => {
    const shape = new Shape().add(new THREE.SphereGeometry(0.6, 18, 14), undefined, 0xe0a864);
    [[0.86, 0.09, 0xffe2b0], [1.08, 0.07, 0xd98f5a]].forEach(([r, t, color]) => shape.add(new THREE.TorusGeometry(r, t, 6, 36), new THREE.Matrix4().makeRotationX(1.2).multiply(at(0, 0, 0, 1, 1, 0.14)), color));
    return [shape.build(), solid()];
  },
  sound: () => [new THREE.TorusGeometry(1, 0.05, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.85, 2.2), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })],
  vortex: () => {
    const shape = new Shape().add(new THREE.IcosahedronGeometry(0.42, 3), undefined, 0x05030c);
    for (let i = 0; i < 4; i += 1) shape.add(new THREE.TorusGeometry(0.6 + i * 0.13, 0.03, 6, 32, 4.6), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(1.2 + i * 0.25, i * 0.5, i)), i % 2 ? 0x7fd4ff : 0x9a6bff, 2.4);
    return [shape.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })];
  },
};
const FACING = new THREE.Vector3(0, 0, -1);

export class Flyers {
  constructor(parent, count) {
    this.kinds = {};
    this.spot = new THREE.Object3D();
    for (const [kind, make] of Object.entries(KINDS)) {
      const [geometry, material] = make();
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.count = 0;
      mesh.renderOrder = material.transparent ? 4 : 0;
      parent.add(mesh);
      this.kinds[kind] = { mesh, next: 0, items: Array.from({ length: count }, () => ({ age: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), way: new THREE.Quaternion() })) };
    }
  }

  launch(kind, from, to, { time = 0.3, size = 0.12, grow = 0, spin = 0, sag = 0 } = {}) {
    const flock = this.kinds[kind];
    if (!flock) return;
    const item = flock.items[flock.next];
    flock.next = (flock.next + 1) % flock.items.length;
    Object.assign(item, { age: 0, pace: 1 / time, size, grow, spin, sag, seed: kind === 'duck' ? 0 : Math.random() * 7 });
    item.from.copy(from);
    item.to.copy(to);
    item.way.setFromUnitVectors(FACING, to.clone().sub(from).normalize());
  }

  update(dt) {
    for (const { mesh, items } of Object.values(this.kinds)) {
      let live = 0;
      for (const item of items) {
        if (item.age >= 1) continue;
        item.age = Math.min(1, item.age + dt * item.pace);
        const t = item.age;
        this.spot.position.lerpVectors(item.from, item.to, t);
        this.spot.position.y += Math.sin(t * Math.PI) * item.sag;
        this.spot.quaternion.copy(item.way);
        this.spot.rotateZ(item.seed + t * item.spin);
        if (item.spin > 9) this.spot.rotateX(t * item.spin);
        this.spot.scale.setScalar(item.size * (1 + item.grow * t) * Math.min(1, t * 9 + 0.3) * Math.min(1, (1 - t) * 7));
        this.spot.updateMatrix();
        mesh.setMatrixAt(live, this.spot.matrix);
        live += 1;
      }
      mesh.count = live;
      mesh.visible = live > 0;
      if (live) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const { mesh } of Object.values(this.kinds)) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
      mesh.removeFromParent();
    }
  }
}

export function sendFlying(flyers, fx, from, to) {
  const spread = (n) => to.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(n));
  const far = from.distanceTo(to);
  if (fx === 'duck') flyers.launch('duck', from, to, { time: 0.12 + far * 0.012, size: 0.19, spin: 0 });
  else if (fx === 'banana') flyers.launch('banana', from, to, { time: 0.12 + far * 0.012, size: 0.17, spin: 16 });
  else if (fx === 'confetti') for (let i = 0; i < 3; i += 1) flyers.launch('confetti', from, spread(1.2).lerp(from, far > 5 ? 1 - (3.5 + i * 0.8) / far : 0), { time: 0.55, size: 0.14, grow: 4.5, spin: 3 });
  else if (fx === 'bubble') for (let i = 0; i < 2; i += 1) flyers.launch('bubble', from, spread(0.7), { time: 0.3 + far * 0.035, size: 0.05 + Math.random() * 0.07, grow: 0.5, sag: 0.12 });
  else if (fx === 'sound') for (let i = 0; i < 2; i += 1) flyers.launch('sound', from, from.clone().lerp(to, Math.min(1, 9 / far)), { time: 0.32 + i * 0.1, size: 0.1, grow: 7 });
  else if (fx === 'fire') for (let i = 0; i < 3; i += 1) flyers.launch('fire', from, spread(1.6).lerp(from, Math.max(0, 1 - (5 + Math.random() * 2) / far)), { time: 0.3 + Math.random() * 0.16, size: 0.055, grow: 7, spin: 5 });
  else if (fx === 'star') flyers.launch('star', from, to, { time: 0.1 + far * 0.008, size: 0.13, spin: 7 });
  else if (fx === 'planet') flyers.launch('planet', from, to, { time: 0.2 + far * 0.022, size: 0.17, grow: 0.6, spin: 3 });
  else if (fx === 'vortex') flyers.launch('vortex', from, to, { time: 0.2 + far * 0.02, size: 0.16, grow: 0.9, spin: 8 });
  else return false;
  return true;
}
