import { THREE } from './scene.js';
import { isHero } from './heroes.js';
import { makeFighter, dropFighter, poseFighter, arm } from './fighter.js';

const FLOOR = { boxes: [] };

export class Wardrobe {
  constructor(scene) {
    this.scene = scene;
    this.look = '';
  }

  show(finish, outfit, weapon) {
    const look = `${finish} ${outfit}`;
    if (this.look !== look) {
      this.clear();
      this.look = look;
      this.model = makeFighter(finish, outfit);
      for (const part of ['shadow', 'ring', 'bubble', 'tag']) this.model[part].visible = false;
      this.model.mesh.frustumCulled = false;
      /* Sculpted characters are taller, and hold the weapon low so their face is easy to see. */
      if (isHero(outfit)) {
        this.model.group.scale.setScalar(0.92);
        this.model.rest = 0.85;
      }
      const mine = this.model;
      /* Nobody is shown until the character is really here, so there is no stand-in on the stage. */
      if (mine.wait) mine.group.visible = false;
      mine.wait?.then(() => {
        mine.mesh.frustumCulled = false;
        mine.group.visible = true;
      });
      this.scene.guest = new THREE.Group().add(this.model.group);
      this.scene.hand.add(this.scene.guest);
    }
    arm(this.model, weapon);
    this.scene.showGuest = true;
  }

  hide() {
    this.scene.showGuest = false;
  }

  clear() {
    if (!this.model) return;
    dropFighter(this.model);
    this.scene.guest.removeFromParent();
    this.scene.guest = null;
    this.model = null;
    this.look = '';
  }

  cheer() {
    this.happy = 1.4;
  }

  update(now, dt) {
    if (!this.model || !this.scene.showGuest) return;
    this.model.bubble.visible = false;
    poseFighter(this.model, FLOOR, { x: 0, y: 0, z: 0, yaw: Math.PI, pitch: this.scene.mode === 'home' ? -0.3 : -0.36 }, now / 1000, dt, 1, null);
  }
}
