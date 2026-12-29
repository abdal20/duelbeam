import { THREE, carriedShape } from './scene.js';
import { armorMaterial, armorUniforms, makeFighter, dropFighter, poseFighter, arm } from './fighter.js';
import { isHero, heroNow, loadHero } from './heroes.js';
import { FINISHES } from './rules.js';

/* Small pictures of the real 3D models, drawn once and kept. One is drawn per frame, so lists stay smooth. */
export class Thumbs {
  constructor(scene) {
    this.renderer = scene.renderer;
    this.kept = new Map();
    this.queue = [];
    this.set = new THREE.Scene();
    this.set.environment = scene.studio;
    this.set.environmentIntensity = 0.75;
    const key = new THREE.DirectionalLight(0xfff0d6, 2.4);
    key.position.set(2, 4, 3);
    const rim = new THREE.DirectionalLight(0x8fd8ff, 2.2);
    rim.position.set(-2, 1, -3);
    this.set.add(key, rim);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  }

  fill(canvas, kind, id, finish = 'bone') {
    const key = `${kind} ${id} ${finish} ${canvas.width}`;
    canvas.dataset.want = key;
    const ready = this.kept.get(key);
    if (ready) this.copy(canvas, ready);
    else {
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      this.queue.push({ canvas, kind, id, finish, key });
    }
  }

  copy(canvas, from) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(from, 0, 0);
  }

  tick() {
    while (this.queue.length) {
      const job = this.queue.shift();
      if (job.canvas.dataset.want !== job.key) continue;
      if (job.kind === 'outfit' && isHero(job.id) && !heroNow(job.id)) {
        loadHero(job.id).then((hero) => { if (hero) this.queue.push(job); });
        continue;
      }
      if (!this.kept.has(job.key)) {
        this.kept.set(job.key, this.draw(job));
        if (this.kept.size > 160) this.kept.delete(this.kept.keys().next().value);
      }
      this.copy(job.canvas, this.kept.get(job.key));
      return;
    }
  }

  draw({ canvas, kind, id, finish }) {
    const { width, height } = canvas;
    const look = FINISHES[finish] ?? FINISHES.bone;
    let model;
    let clear;
    const bounds = new THREE.Box3();
    if (kind === 'weapon') {
      model = new THREE.Mesh(carriedShape(id).geometry, armorMaterial({ ...armorUniforms(look), skinScale: { value: 1 } }));
      model.geometry.computeBoundingBox();
      bounds.copy(model.geometry.boundingBox);
      this.camera.position.set(3, 0.55, 0.5);
      clear = () => model.material.dispose();
    } else {
      const fighter = makeFighter(finish, id);
      for (const part of ['shadow', 'ring', 'bubble', 'tag']) fighter[part].visible = false;
      arm(fighter, 'carbine');
      for (let i = 0; i < 30; i += 1) poseFighter(fighter, { boxes: [] }, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, 1, 0.05, 1, null);
      fighter.mesh.frustumCulled = false;
      model = fighter.group;
      bounds.set(new THREE.Vector3(-0.36, 1.2, -0.4), new THREE.Vector3(0.36, 2.12, 0.4));
      this.camera.position.set(1.4, 1.9, -3);
      clear = () => dropFighter(fighter);
    }
    const middle = bounds.getCenter(new THREE.Vector3());
    this.camera.position.add(middle);
    this.camera.lookAt(middle);
    this.camera.updateMatrixWorld();
    const flat = new THREE.Box3();
    for (let i = 0; i < 8; i += 1) flat.expandByPoint(new THREE.Vector3(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).applyMatrix4(this.camera.matrixWorldInverse));
    const half = kind === 'outfit' ? 0.52 : Math.max((flat.max.x - flat.min.x) / 2, ((flat.max.y - flat.min.y) / 2) * (width / height)) * 1.04;
    const cy = (flat.max.y + flat.min.y) / 2;
    const cx = (flat.max.x + flat.min.x) / 2;
    Object.assign(this.camera, { left: cx - half, right: cx + half, top: cy + half * (height / width), bottom: cy - half * (height / width) });
    this.camera.updateProjectionMatrix();
    this.set.add(model);
    const { renderer } = this;
    const target = new THREE.WebGLRenderTarget(width, height, { samples: 4 });
    const before = renderer.getClearAlpha();
    const exposure = renderer.toneMappingExposure;
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.set, this.camera);
    const data = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, data);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(before);
    renderer.toneMappingExposure = exposure;
    model.removeFromParent();
    clear();
    target.dispose();
    const out = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = out.getContext('2d');
    const image = ctx.createImageData(width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const from = ((height - 1 - y) * width + x) * 4;
        const to = (y * width + x) * 4;
        const alpha = data[from + 3] / 255 || 1;
        for (let k = 0; k < 3; k += 1) image.data[to + k] = 255 * Math.min(1, (data[from + k] / 255 / alpha) * (kind === 'outfit' ? 0.8 : 1)) ** (1 / 2.2);
        image.data[to + 3] = data[from + 3];
      }
    }
    ctx.putImageData(image, 0, 0);
    return out;
  }
}
