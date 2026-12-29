import * as THREE from 'three';

const GROUND = new THREE.Vector3(0, 1, 0);

export class Mirror {
  constructor(shared) {
    this.shared = shared;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.camera = new THREE.PerspectiveCamera();
    this.plane = new THREE.Plane();
    this.cut = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.at = new THREE.Vector3();
    this.look = new THREE.Vector3();
    shared.mirrorMap.value = this.target.texture;
  }

  size(width, height) {
    if (this.target.width !== width || this.target.height !== height) this.target.setSize(width, height);
  }

  render(renderer, scene, eye) {
    const { camera, at, look, q, cut } = this;
    eye.updateMatrixWorld();
    at.setFromMatrixPosition(eye.matrixWorld);
    eye.getWorldDirection(look).add(at);
    const level = this.shared.mirrorY.value * 2;
    camera.position.set(at.x, level - at.y, at.z);
    camera.up.set(0, 1, 0).applyQuaternion(eye.quaternion).multiply(look.clone().set(1, -1, 1));
    camera.lookAt(look.x, level - look.y, look.z);
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(eye.projectionMatrix);
    const { value } = this.shared.mirrorMatrix;
    value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    this.plane.setFromNormalAndCoplanarPoint(GROUND, look.set(0, level / 2 + 0.004, 0)).applyMatrix4(camera.matrixWorldInverse);
    cut.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const p = camera.projectionMatrix.elements;
    q.set((Math.sign(cut.x) + p[8]) / p[0], (Math.sign(cut.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    cut.multiplyScalar(2 / cut.dot(q));
    [p[2], p[6], p[10], p[14]] = [cut.x, cut.y, cut.z + 1, cut.w];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const { value: on } = this.shared.mirrorOn;
    this.shared.mirrorOn.value = 0;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);
    this.shared.mirrorOn.value = on;
  }

  dispose() {
    this.target.dispose();
  }
}
