import { THREE, makeDrone, makeBolt, makePickup, disposeTree } from './scene.js';

const KINDS = {
  scout: { hp: 40, damage: 8, radius: 0.36, points: 100 },
  dart: { hp: 25, damage: 6, radius: 0.3, points: 180 },
  bruiser: { hp: 90, damage: 14, radius: 0.46, points: 250 },
  boss: { hp: 420, damage: 18, radius: 0.72, points: 1500 },
};
const UP = new THREE.Vector3(0, 1, 0);

export class Solo {
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    this.drones = [];
    this.bolts = [];
    this.pickups = [];
    this.wave = 0;
    this.combo = 0;
    this.comboTime = 0;
    this.score = 0;
    this.stun = 0;
    this.rest = 0.5;
    this.active = true;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(scene.camera.quaternion);
    this.baseYaw = Math.atan2(-forward.x, -forward.z);
  }

  spawnWave() {
    this.wave += 1;
    const boss = this.wave % 5 === 0;
    const count = Math.min(7, 2 + Math.floor(this.wave * 0.8));
    const spread = Math.min(1.7, 0.1 + this.wave * 0.13);
    if (boss) this.spawn('boss', 0, 0.12, 6);
    for (let i = 0; i < (boss ? 2 : count); i += 1) {
      const slot = (boss ? 2 : count) > 1 ? i / ((boss ? 2 : count) - 1) - 0.5 : 0;
      const kind = this.wave > 2 && i % 3 === 1 ? 'bruiser' : this.wave > 1 && i % 3 === 2 ? 'dart' : 'scout';
      this.spawn(kind, slot * spread * 1.6, -0.12 + Math.random() * 0.45, 3.6 + Math.random() * 1.8);
    }
    this.events.wave(this.wave, boss);
  }

  spawn(kind, yaw, pitch, distance) {
    const model = makeDrone(kind);
    const hp = Math.round(KINDS[kind].hp * (1 + (this.wave - 1) * 0.05));
    this.scene.world.add(model.group);
    this.drones.push({
      kind, ...KINDS[kind], hp, max: hp, model, yaw: this.baseYaw + yaw, pitch, distance,
      seed: Math.random() * 10, age: 0, wait: 1.6 + Math.random() * 3, charge: 0, flash: 0,
    });
  }

  aimed(assist) {
    const { camera } = this.scene;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    let best = null;
    for (const d of this.drones) {
      const position = d.model.group.position;
      const angle = forward.angleTo(position);
      const size = Math.atan((d.radius * (0.75 + 0.35 * assist)) / position.length());
      if (angle < size && (!best || position.length() < best.drone.model.group.position.length())) {
        best = { drone: d, zone: angle < size * 0.35 ? 'head' : 'body', near: THREE.MathUtils.clamp(1.5 - position.length() * 0.2, 0, 1) };
      }
    }
    if (!best) {
      const pickup = this.pickups.find((p) => forward.angleTo(p.position) < Math.atan((0.3 * (0.75 + 0.35 * assist)) / p.position.length()));
      if (pickup) return { pickup, zone: 'body' };
    }
    return best;
  }

  collect(pickup) {
    this.pickups = this.pickups.filter((p) => p !== pickup);
    this.scene.worldSparks.emit(pickup.position, 24, pickup.userData.kind === 'heal' ? 0x6ef2a0 : 0xffd23e, 1.4);
    disposeTree(pickup);
    this.events.pickup(pickup.userData.kind);
  }

  damage(drone, amount) {
    drone.hp -= amount;
    drone.flash = 1;
    if (drone.charge > 0 && drone.kind !== 'boss') {
      drone.charge = 0;
      drone.wait = 1.2 + Math.random() * 1.5;
    }
    if (drone.hp > 0) return false;
    this.combo = this.comboTime > 0 ? this.combo + 1 : 1;
    this.comboTime = 4;
    this.score += drone.points * Math.min(5, this.combo);
    const at = drone.model.group.position;
    this.scene.worldSparks.emit(at, 34, 0xffb02e, 1.8 * drone.model.group.scale.x);
    this.scene.worldSparks.emit(at, 20, 0xffffff, 1.1);
    if (Math.random() < 0.28 || drone.kind === 'boss') {
      const kind = Math.random() < 0.5 ? 'heal' : 'charge';
      const pickup = makePickup(kind);
      pickup.position.copy(at);
      pickup.userData = { kind, life: 7 };
      this.scene.world.add(pickup);
      this.pickups.push(pickup);
    }
    disposeTree(drone.model.group);
    this.drones = this.drones.filter((d) => d !== drone);
    if (!this.drones.length) {
      this.rest = 2.6;
      this.events.cleared(this.wave);
    }
    return true;
  }

  threat() {
    if (!this.drones.length) return null;
    const { camera } = this.scene;
    const inverse = camera.quaternion.clone().invert();
    let pick = null;
    for (const d of this.drones) {
      const local = d.model.group.position.clone().applyQuaternion(inverse);
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const visible = local.z < 0 && Math.abs(local.y / local.z) < half && Math.abs(local.x / local.z) < half * camera.aspect;
      if (visible && !(d.charge > 0)) return null;
      if (!visible && (!pick || d.charge > pick.charge)) pick = { angle: Math.atan2(-local.y, local.x), charge: d.charge };
    }
    return pick;
  }

  update(dt) {
    this.stun = Math.max(0, this.stun - dt);
    this.chill = Math.max(0, (this.chill ?? 0) - dt);
    this.comboTime = Math.max(0, this.comboTime - dt);
    const pace = this.chill > 0 ? 0.55 : 1;
    if (this.active && !this.drones.length) {
      this.rest -= dt;
      if (this.rest <= 0) this.spawnWave();
    }
    for (const d of this.drones) {
      d.age += dt;
      const { group, core, lens, shine, ring, bar, hull } = d.model;
      const quick = d.kind === 'dart' ? 2.6 : 1;
      const t = d.age + d.seed;
      const yaw = d.yaw + Math.sin(t * 0.6 * quick) * 0.14 * quick * 0.8;
      const pitch = d.pitch + Math.sin(t * 1.3) * 0.04;
      const arrive = 1 + 2.5 * Math.exp(-d.age * 3);
      group.position.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d.distance * arrive);
      group.lookAt(0, 0, 0);
      if (this.stun > 0) group.rotateZ(Math.sin(t * 14) * 0.25);
      ring.rotation.x = Math.sin(t * 1.1) * 0.5 + d.charge * 1.2;
      ring.rotation.y = Math.cos(t * 0.9) * 0.5;
      core.rotation.y += dt * 0.6;
      d.flash = Math.max(0, d.flash - dt * 7);
      hull.emissive.setRGB(d.flash, d.flash * 0.9, d.flash * 0.7);
      bar.scale.x = Math.max(0.01, d.hp / d.max);
      lens.scale.setScalar(1 + d.charge * 0.9);
      shine.scale.setScalar(0.6 + d.charge * 1.5);
      ring.scale.setScalar(1 + d.charge * 0.25);
      if (this.stun > 0 || !this.active) continue;
      if (d.charge > 0) {
        d.charge += (dt * pace) / (d.kind === 'boss' ? 0.9 : 1.3);
        if (d.charge >= 1) {
          d.charge = 0;
          d.wait = Math.max(0.9, 3.4 - this.wave * 0.12) * (0.7 + Math.random() * 0.8);
          const bolt = makeBolt();
          bolt.userData = { from: group.position.clone(), t: 0, damage: d.damage };
          this.scene.world.add(bolt);
          this.bolts.push(bolt);
        }
      } else {
        d.wait -= dt;
        if (d.wait <= 0) {
          d.charge = 0.01;
          this.events.charge();
        }
      }
    }
    this.bolts = this.bolts.filter((b) => {
      b.userData.t += dt / 0.55;
      b.position.copy(b.userData.from).multiplyScalar(Math.max(0.03, 1 - b.userData.t)).addScaledVector(UP, -0.12 * b.userData.t);
      if (b.userData.t < 1) return true;
      disposeTree(b);
      if (this.active) this.events.hurt(b.userData.damage);
      return false;
    });
    this.pickups = this.pickups.filter((p) => {
      p.userData.life -= dt;
      p.rotation.y += dt * 2;
      p.scale.setScalar(Math.min(1, p.userData.life) * (1 + Math.sin(p.userData.life * 6) * 0.06));
      if (p.userData.life > 0) return true;
      disposeTree(p);
      return false;
    });
  }

  dispose() {
    this.active = false;
    [...this.drones.map((d) => d.model.group), ...this.bolts, ...this.pickups].forEach(disposeTree);
    this.drones = [];
    this.bolts = [];
    this.pickups = [];
  }
}
