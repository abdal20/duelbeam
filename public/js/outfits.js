import * as THREE from 'three';

const cone = (r, h, sides = 16) => new THREE.ConeGeometry(r, h, sides);
const ring = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 28, arc);
const bowl = (r, part = 0.5) => new THREE.SphereGeometry(r, 22, 12, 0, Math.PI * 2, 0, Math.PI * part);
const cloak = (top, bottom, high) => new THREE.CylinderGeometry(top, bottom, high, 14, 5, true, -0.95, 1.9).translate(0, -high / 2, -top * 0.8);
const curl = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 14, r, 7);
const HALF = Math.PI / 2;

export const BACKS = { knight: 'cape', king: 'cape', wizard: 'cape', cat: 'tail', dino: 'tail', ninja: 'scarf', cowboy: 'scarf' };

export function dressUp(id, { add, block, pipe, ball, place }) {
  const both = (make) => [-1, 1].forEach(make);
  const wear = {
    cadet: () => {
      add('head', 'cloth', bowl(0.15), place(0, 0.14, 0.012, 1, 0.9, 1.06), 0x2f5fa8);
      add('head', 'cloth', block(0.2, 0.016, 0.12, 0.007), place(0, 0.165, -0.17, 1, 1, 1, -0.12), 0x1c3a6b);
      add('head', 'metal', pipe(0.024, 0.024, 0.012), place(0, 0.215, -0.128, 1, 1, 1, HALF - 0.4), 0xffc94a);
      add('chest', 'cloth', block(0.25, 0.27, 0.12, 0.04), place(0, 0.24, 0.24), 0x2f5fa8);
      add('chest', 'cloth', block(0.19, 0.1, 0.05, 0.02), place(0, 0.17, 0.31), 0x1c3a6b);
    },
    cowboy: () => {
      const brim = new THREE.CylinderGeometry(0.27, 0.27, 0.016, 28);
      const p = brim.attributes.position;
      for (let i = 0; i < p.count; i += 1) p.setY(i, p.getY(i) + (p.getX(i) ** 2) * 1.7 - (p.getZ(i) ** 2) * 0.35);
      brim.computeVertexNormals();
      add('head', 'cloth', brim, place(0, 0.205, 0), 0x7a4a24);
      add('head', 'cloth', new THREE.CylinderGeometry(0.098, 0.135, 0.17, 20), place(0, 0.29, 0, 1, 1, 1.1), 0x7a4a24);
      add('head', 'cloth', new THREE.CylinderGeometry(0.137, 0.14, 0.03, 20), place(0, 0.225, 0, 1, 1, 1.1), 0x2c1810);
      add('chest', 'cloth', cone(0.15, 0.17, 4), place(0, 0.32, -0.1, 1, 1, 0.6, Math.PI, Math.PI / 4), 0xc2342c);
      add('chest', 'cloth', new THREE.TorusGeometry(0.085, 0.032, 8, 20), place(0, 0.4, 0, 1, 1, 1, HALF), 0xc2342c);
      add('chest', 'metal', new THREE.CylinderGeometry(0.036, 0.036, 0.012, 5), place(0.12, 0.25, -0.18, 1, 1, 1, HALF), 0xffc94a);
      add('hips', 'cloth', new THREE.TorusGeometry(0.15, 0.022, 8, 24), place(0, 0.05, 0, 1, 1, 1, HALF), 0x4a2a14);
      add('hips', 'metal', block(0.075, 0.055, 0.02, 0.006), place(0, 0.05, -0.17), 0xffc94a);
      add('back', 'cloth', cone(0.07, 0.15, 4), place(0, -0.06, 0.02, 1, 1, 0.3, Math.PI), 0xc2342c);
    },
    knight: () => {
      add('head', 'metal', bowl(0.165, 0.62), place(0, 0.115, 0.012, 0.98, 1.1, 1.08), 0xc3cad4);
      add('head', 'metal', block(0.2, 0.05, 0.06, 0.012), place(0, 0.165, -0.15, 1, 1, 1, -0.15), 0x8f98a6);
      add('head', 'metal', block(0.18, 0.09, 0.07, 0.02), place(0, 0.04, -0.13, 1, 1, 1, 0.2), 0xc3cad4);
      for (let i = 0; i < 7; i += 1) add('head', 'cloth', ball(0.034, 10, 8), place(0, 0.29 + Math.sin(i * 0.5) * 0.045, -0.05 + i * 0.037, 0.7, 1.5, 1), 0xd02c3c);
      both((s) => {
        add(s < 0 ? 'armL' : 'armR', 'metal', bowl(0.128), place(s * 0.035, -0.02, 0, 1, 0.95, 1.1, 0, 0, s * -0.45), 0xc3cad4);
        add(s < 0 ? 'armL' : 'armR', 'metal', ring(0.122, 0.011), place(s * 0.03, -0.022, 0, 1, 1.08, 1, HALF, s * 0.45), 0xffc94a);
        add(s < 0 ? 'footL' : 'footR', 'metal', cone(0.045, 0.09, 8), place(0, -0.035, -0.23, 1, 1, 0.6, -HALF), 0xc3cad4);
      });
      add('chest', 'metal', block(0.05, 0.2, 0.014, 0.004), place(0, 0.26, -0.186), 0xffc94a);
      add('chest', 'metal', block(0.15, 0.05, 0.014, 0.004), place(0, 0.28, -0.187), 0xffc94a);
      add('back', 'cloth', cloak(0.19, 0.31, 0.78), undefined, 0xb0202e);
    },
    pumpkin: () => {
      const size = new THREE.SphereGeometry(0.21, 40, 18);
      const p = size.attributes.position;
      for (let i = 0; i < p.count; i += 1) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        const s = 1 - 0.075 * (0.5 + 0.5 * Math.cos(a * 9));
        p.setXYZ(i, p.getX(i) * s, p.getY(i) * 0.84, p.getZ(i) * s);
      }
      size.computeVertexNormals();
      add('head', 'plastic', size, place(0, 0.13, 0.01), 0xf07a14);
      add('head', 'cloth', new THREE.CylinderGeometry(0.018, 0.034, 0.1, 8), place(0.012, 0.33, 0.01, 1, 1, 1, 0.1, 0, -0.25), 0x4c6b2a);
      both((s) => add('head', 'glow', cone(0.036, 0.055, 3), place(s * 0.078, 0.165, -0.182, 1, 1, 0.5, 0, 0, s * 0.12), 0xffd24a));
      add('head', 'glow', cone(0.02, 0.03, 3), place(0, 0.12, -0.206, 1, 1, 0.5), 0xffd24a);
      for (let i = -3; i <= 3; i += 1) add('head', 'glow', block(0.03, i % 2 ? 0.05 : 0.028, 0.02, 0.003), place(i * 0.031, 0.062 + i * i * 0.0036, -0.198 + i * i * 0.0052), 0xffd24a);
      add('chest', 'cloth', ring(0.1, 0.035), place(0, 0.4, 0, 1, 1, 1, HALF), 0x4c6b2a);
      for (let i = 0; i < 6; i += 1) add('chest', 'cloth', cone(0.05, 0.11, 4), place(Math.cos(i * 1.047) * 0.13, 0.365, Math.sin(i * 1.047) * 0.13, 1, 1, 0.4, Math.PI, 0, Math.cos(i * 1.047) * 0.5), 0x5c8030);
    },
    ninja: () => {
      add('head', 'cloth', new THREE.SphereGeometry(0.155, 24, 16), place(0, 0.118, 0.022, 0.96, 1.06, 1.02), 0x16161c);
      add('head', 'dark', block(0.225, 0.062, 0.06, 0.02), place(0, 0.12, -0.118));
      add('head', 'light', block(0.17, 0.026, 0.02, 0.008), place(0, 0.122, -0.152));
      add('head', 'cloth', new THREE.CylinderGeometry(0.157, 0.157, 0.038, 26, 1, true), place(0, 0.19, 0.016, 0.9, 1, 0.98), 0xc21f34);
      add('head', 'metal', block(0.085, 0.036, 0.012, 0.004), place(0, 0.19, -0.146), 0xaab2bd);
      add('head', 'cloth', ball(0.028, 10, 8), place(0, 0.19, 0.168), 0xc21f34);
      both((s) => {
        add('chest', 'cloth', new THREE.CylinderGeometry(0.02, 0.02, 0.17, 10), place(s * 0.17, 0.5, 0.215, 1, 1, 1, 0, 0, s * -0.7), 0xc21f34);
        add('chest', 'metal', pipe(0.04, 0.04, 0.012, 14), place(s * 0.115, 0.436, 0.215, 1, 1, 1, 0, 0, s * -0.7), 0xffc94a);
        add('chest', 'cloth', new THREE.CylinderGeometry(0.023, 0.019, 0.5, 10), place(s * -0.055, 0.232, 0.215, 1, 1, 1, 0, 0, s * -0.7), 0x16161c);
        add(s < 0 ? 'foreL' : 'foreR', 'cloth', pipe(0.058, 0.05, 0.13), place(0, -0.13, 0), 0xc21f34);
        add('back', 'cloth', block(0.045, 0.36, 0.012, 0.004), place(s * 0.03, -0.17, 0, 1, 1, 1, 0, 0, s * 0.12), 0xc21f34);
      });
    },
    pirate: () => {
      add('head', 'cloth', bowl(0.15), place(0, 0.16, 0.012, 1, 0.85, 1), 0x1a1620);
      const edge = (a, extra = 0) => {
        const side = (0.5 + 0.5 * Math.cos(3 * a + Math.PI / 2)) ** 1.3;
        const r = 0.275 - side * 0.115;
        return [Math.cos(a) * r, 0.175 + side * 0.135 + extra, 0.012 + Math.sin(a) * r];
      };
      const brim = new THREE.CylinderGeometry(0.14, 0.2, 0.02, 60, 1, true);
      const p = brim.attributes.position;
      for (let i = 0; i < p.count; i += 1) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        if (p.getY(i) > 0) p.setXYZ(i, ...edge(a));
        else p.setXYZ(i, Math.cos(a) * 0.135, 0.18, 0.012 + Math.sin(a) * 0.135);
      }
      brim.computeVertexNormals();
      add('head', 'cloth', brim, undefined, 0x1a1620);
      const line = new THREE.CatmullRomCurve3(Array.from({ length: 36 }, (_, i) => new THREE.Vector3(...edge((i / 36) * Math.PI * 2))), true);
      add('head', 'metal', new THREE.TubeGeometry(line, 72, 0.009, 6, true), undefined, 0xffc94a);
      add('head', 'cloth', pipe(0.034, 0.034, 0.012), place(0.045, 0.118, -0.156, 1, 1, 1, HALF), 0x1a1620);
      add('head', 'cloth', ring(0.147, 0.006), place(0, 0.135, 0.01, 1, 1.04, 1, HALF + 0.16, 0.14), 0x1a1620);
      for (let i = 0; i < 9; i += 1) add('head', 'cloth', cone(0.024, 0.13 - Math.abs(i - 4) * 0.012, 8), place((i - 4) * 0.021, -0.005 + Math.abs(i - 4) * 0.012, -0.112 + Math.abs(i - 4) * 0.007, 1, 1, 1, Math.PI + 0.12), 0x5a2c16);
      add('chest', 'cloth', block(0.42, 0.19, 0.3, 0.05), place(0, 0.27, 0.01), 0x8c1f2e);
      both((s) => {
        add('chest', 'metal', ball(0.014, 10, 8), place(s * 0.045, 0.29, -0.155), 0xffc94a);
        add('chest', 'metal', ball(0.014, 10, 8), place(s * 0.045, 0.23, -0.155), 0xffc94a);
        add(s < 0 ? 'armL' : 'armR', 'metal', pipe(0.09, 0.1, 0.025), place(s * 0.02, 0.085, 0, 1, 1, 1.15), 0xffc94a);
      });
      add('hips', 'cloth', new THREE.TorusGeometry(0.15, 0.028, 8, 24), place(0, 0.05, 0, 1, 1, 1, HALF), 0x23405e);
    },
    astro: () => {
      add('head', 'plastic', new THREE.SphereGeometry(0.2, 30, 22), place(0, 0.125, 0.025), 0xf2f4f7);
      add('head', 'metal', new THREE.SphereGeometry(0.175, 28, 20), place(0, 0.125, -0.036, 0.98, 0.84, 1), 0xd99a2b);
      add('head', 'plastic', ring(0.152, 0.018), place(0, 0.125, -0.103, 1, 0.86, 1), 0xf2f4f7);
      add('head', 'plastic', ring(0.13, 0.03), place(0, -0.03, 0.01, 1, 1, 1, HALF), 0xe05a2c);
      add('chest', 'plastic', block(0.3, 0.4, 0.17, 0.05), place(0, 0.24, 0.27), 0xe9ecf0);
      add('chest', 'plastic', block(0.21, 0.13, 0.05, 0.015), place(0, 0.2, -0.17), 0xd4d9df);
      both((s) => {
        add('chest', 'plastic', new THREE.CylinderGeometry(0.045, 0.045, 0.34, 14), place(s * 0.175, 0.24, 0.3), 0xe05a2c);
        add('chest', 'plastic', curl([[s * 0.09, 0.17, -0.19], [s * 0.24, 0.12, -0.12], [s * 0.25, 0.2, 0.08], [s * 0.14, 0.32, 0.22]], 0.015), undefined, 0xe05a2c);
        add(s < 0 ? 'armL' : 'armR', 'plastic', pipe(0.076, 0.068, 0.17), place(0, -0.15, 0), 0xf2f4f7);
        add(s < 0 ? 'foreL' : 'foreR', 'plastic', ring(0.056, 0.014), place(0, -0.21, 0, 1, 1, 1, HALF), 0xe05a2c);
        add(s < 0 ? 'thighL' : 'thighR', 'plastic', pipe(0.09, 0.076, 0.3), place(0, -0.2, 0), 0xf2f4f7);
      });
      [0xff5a47, 0x5dffa0, 0x7fd4ff].forEach((color, i) => add('chest', 'glow', ball(0.013, 10, 8), place((i - 1) * 0.055, 0.225, -0.198), color));
    },
    cat: () => {
      add('head', 'cloth', new THREE.SphereGeometry(0.16, 24, 18), place(0, 0.115, 0.022, 1.02, 0.98, 0.98), 0x34323c);
      add('head', 'light', block(0.17, 0.034, 0.02, 0.01), place(0, 0.13, -0.142));
      add('head', 'cloth', ball(0.052, 14, 10), place(0, 0.066, -0.13, 1.25, 0.75, 0.75), 0xe9e4de);
      add('head', 'plastic', cone(0.014, 0.018, 3), place(0, 0.088, -0.172, 1.2, 1, 0.8, Math.PI), 0xff8ab0);
      both((s) => {
        add('head', 'cloth', cone(0.068, 0.13, 4), place(s * 0.093, 0.285, 0.01, 1, 1, 0.55, 0, Math.PI / 4, s * -0.24), 0x34323c);
        add('head', 'cloth', cone(0.043, 0.09, 4), place(s * 0.091, 0.275, -0.021, 1, 1, 0.4, 0, Math.PI / 4, s * -0.24), 0xff9ab8);
        for (const t of [-0.12, 0.1]) add('head', 'plastic', new THREE.CylinderGeometry(0.0022, 0.0022, 0.12, 5), place(s * 0.105, 0.068 + t * 0.09, -0.145, 1, 1, 1, 0, 0, HALF + t * s), 0xf5f2ec);
        add(s < 0 ? 'foreL' : 'foreR', 'cloth', pipe(0.058, 0.053, 0.1), place(0, -0.2, 0), 0xe9e4de);
        add(s < 0 ? 'shinL' : 'shinR', 'cloth', pipe(0.07, 0.078, 0.1), place(0, -0.32, 0), 0xe9e4de);
      });
      add('chest', 'cloth', ring(0.074, 0.018), place(0, 0.4, 0, 1, 1, 1, HALF), 0xd02c3c);
      add('chest', 'metal', ball(0.03, 14, 10), place(0, 0.372, -0.09), 0xffc94a);
      add('back', 'cloth', curl([[0, 0, 0], [0, -0.05, 0.16], [0, 0.08, 0.34], [0, 0.3, 0.4], [0, 0.42, 0.3]], 0.032), undefined, 0x34323c);
      add('back', 'cloth', ball(0.036, 12, 8), place(0, 0.42, 0.3), 0xe9e4de);
    },
    dino: () => {
      add('head', 'cloth', new THREE.SphereGeometry(0.175, 24, 18), place(0, 0.14, 0.035, 1, 1, 1.05), 0x4fa03c);
      add('head', 'cloth', block(0.27, 0.12, 0.24, 0.045), place(0, 0.225, -0.13, 1, 1, 1, 0.05), 0x4fa03c);
      add('head', 'cloth', block(0.25, 0.05, 0.19, 0.022), place(0, -0.012, -0.1, 1, 1, 1, -0.05), 0x3f8230);
      both((s) => {
        add('head', 'plastic', ball(0.042, 14, 10), place(s * 0.098, 0.3, -0.06), 0xfdf6e4);
        add('head', 'plastic', ball(0.021, 12, 8), place(s * 0.106, 0.306, -0.094), 0x17131c);
        add('head', 'cloth', ball(0.013, 8, 6), place(s * 0.05, 0.27, -0.248), 0x2c5a20);
        for (let i = 0; i < 4; i += 1) add('head', 'plastic', cone(0.015, 0.036, 6), place(s * (0.03 + i * 0.026), 0.154, -0.232 + i * i * 0.009, 1, 1, 1, Math.PI), 0xfdf6e4);
      });
      for (let i = 0; i < 4; i += 1) add('head', 'cloth', cone(0.045 - i * 0.004, 0.1, 4), place(0, 0.31 - i * 0.066, 0.06 + i * 0.052, 0.45, 1, 1, 0.5 + i * 0.38, Math.PI / 4), 0xf0a030);
      for (let i = 0; i < 3; i += 1) add('chest', 'cloth', cone(0.05, 0.11, 4), place(0, 0.34 - i * 0.1, 0.225, 0.45, 1, 1, HALF, 0), 0xf0a030);
      add('chest', 'cloth', block(0.25, 0.24, 0.05, 0.02), place(0, 0.2, -0.15), 0xd9e6a8);
      add('back', 'cloth', curl([[0, 0.02, -0.04], [0, -0.06, 0.16], [0, -0.2, 0.34], [0, -0.26, 0.56]], 0.075), undefined, 0x4fa03c);
      add('back', 'cloth', cone(0.075, 0.24, 10), place(0, -0.28, 0.67, 1, 1, 1, HALF + 0.2), 0x4fa03c);
      for (let i = 0; i < 3; i += 1) add('back', 'cloth', cone(0.045, 0.1, 4), place(0, 0.02 - i * 0.1, 0.16 + i * 0.16, 0.45, 1, 1, 0.6), 0xf0a030);
    },
    wizard: () => {
      const hat = new THREE.CylinderGeometry(0.004, 0.15, 0.46, 22, 8);
      const p = hat.attributes.position;
      for (let i = 0; i < p.count; i += 1) {
        const t = p.getY(i) / 0.46 + 0.5;
        p.setZ(i, p.getZ(i) + t * t * 0.13);
        p.setX(i, p.getX(i) * (1 + 0.06 * Math.sin(t * 26)));
      }
      hat.computeVertexNormals();
      add('head', 'cloth', hat, place(0, 0.4, 0.012), 0x4a2a9c);
      add('head', 'cloth', new THREE.CylinderGeometry(0.265, 0.28, 0.018, 30), place(0, 0.19, 0.005, 1, 1, 1, 0.05), 0x4a2a9c);
      add('head', 'cloth', new THREE.CylinderGeometry(0.146, 0.153, 0.04, 24), place(0, 0.215, 0.012), 0xffc94a);
      for (const [x, y, s] of [[0.05, 0.31, 1], [-0.06, 0.38, 0.8], [0.02, 0.46, 0.7]]) add('head', 'glow', new THREE.OctahedronGeometry(0.021 * s), place(x, y, -0.1 + (y - 0.31) * 0.42, 1, 1, 0.4), 0xffe08a);
      for (let i = 0; i < 11; i += 1) {
        const k = Math.abs(i - 5);
        add('head', 'cloth', cone(0.03, 0.34 - k * 0.032, 8), place((i - 5) * 0.022, -0.08 + k * 0.017, -0.125 + k * 0.008, 1, 1, 0.8, Math.PI + 0.16), 0xefeae2);
      }
      both((s) => {
        add('head', 'cloth', curl([[s * 0.012, 0.065, -0.155], [s * 0.06, 0.055, -0.155], [s * 0.1, 0.025, -0.13]], 0.016), undefined, 0xefeae2);
        add(s < 0 ? 'foreL' : 'foreR', 'cloth', new THREE.CylinderGeometry(0.056, 0.1, 0.16, 16, 1, true), place(0, -0.15, 0), 0x4a2a9c);
      });
      add('hips', 'cloth', new THREE.CylinderGeometry(0.165, 0.29, 0.46, 24, 3, true), place(0, -0.16, 0), 0x4a2a9c);
      add('hips', 'cloth', new THREE.TorusGeometry(0.163, 0.022, 8, 24), place(0, 0.055, 0, 1, 1, 1, HALF), 0xffc94a);
      add('back', 'cloth', cloak(0.19, 0.33, 0.8), undefined, 0x33197a);
    },
    samurai: () => {
      add('head', 'metal', bowl(0.168, 0.5), place(0, 0.14, 0.015, 1, 1.05, 1.06), 0x23212b);
      for (let i = 0; i < 7; i += 1) add('head', 'metal', ring(0.169, 0.004, Math.PI), place(0, 0.14, 0.015, 1, 1.05, 1, 0, (i * Math.PI) / 7), 0xc9973a);
      for (let i = 0; i < 3; i += 1) add('head', 'metal', new THREE.CylinderGeometry(0.17 + i * 0.022, 0.195 + i * 0.022, 0.045, 24, 1, true, -HALF - 0.35, Math.PI + 0.7), place(0, 0.12 - i * 0.042, 0.02), i % 2 ? 0xa3202c : 0x23212b);
      add('head', 'metal', curl([[0, 0.23, -0.165], [0.09, 0.3, -0.185], [0.17, 0.41, -0.17], [0.19, 0.5, -0.15]], 0.013), undefined, 0xffc94a);
      add('head', 'metal', curl([[0, 0.23, -0.165], [-0.09, 0.3, -0.185], [-0.17, 0.41, -0.17], [-0.19, 0.5, -0.15]], 0.013), undefined, 0xffc94a);
      add('head', 'metal', pipe(0.034, 0.034, 0.016, 20), place(0, 0.235, -0.172, 1, 1, 1, HALF), 0xffc94a);
      add('head', 'metal', block(0.15, 0.085, 0.06, 0.024), place(0, 0.032, -0.125), 0xa3202c);
      add('head', 'plastic', block(0.09, 0.014, 0.012, 0.003), place(0, 0.026, -0.158), 0xf4eee2);
      both((s) => {
        for (let i = 0; i < 4; i += 1) add(s < 0 ? 'armL' : 'armR', 'metal', block(0.03, 0.062, 0.2, 0.01), place(s * (0.088 + i * 0.014), 0.05 - i * 0.055, 0, 1, 1, 1, 0, 0, s * 0.2), i % 2 ? 0x23212b : 0xa3202c);
        for (let i = 0; i < 2; i += 1) add(s < 0 ? 'thighL' : 'thighR', 'metal', block(0.15, 0.09, 0.03, 0.01), place(s * 0.01, -0.08 - i * 0.085, -0.092), i % 2 ? 0x23212b : 0xa3202c);
      });
      for (let i = 0; i < 4; i += 1) add('chest', 'metal', block(0.3 - i * 0.012, 0.056, 0.03, 0.01), place(0, 0.33 - i * 0.06, -0.178), i % 2 ? 0x23212b : 0xa3202c);
      add('hips', 'cloth', new THREE.TorusGeometry(0.15, 0.024, 8, 24), place(0, 0.05, 0, 1, 1, 1, HALF), 0xffc94a);
    },
    king: () => {
      add('head', 'metal', new THREE.CylinderGeometry(0.152, 0.142, 0.07, 28, 1, true), place(0, 0.235, 0.012), 0xffc23a);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + 0.39;
        add('head', 'metal', cone(0.044, 0.095, 4), place(Math.cos(a) * 0.147, 0.312, 0.012 + Math.sin(a) * 0.147, 1, 1, 0.35, 0, -a + HALF), 0xffc23a);
        add('head', 'metal', ball(0.015, 10, 8), place(Math.cos(a) * 0.147, 0.366, 0.012 + Math.sin(a) * 0.147), 0xffe08a);
        add('head', 'glow', new THREE.OctahedronGeometry(0.015), place(Math.cos(a) * 0.151, 0.236, 0.012 + Math.sin(a) * 0.151), i % 2 ? 0xff3a5c : 0x36b6f0);
      }
      add('head', 'cloth', bowl(0.142), place(0, 0.225, 0.012, 1, 0.8, 1), 0x9c1c34);
      for (let i = 0; i < 10; i += 1) add('chest', 'cloth', ball(0.058, 12, 8), place(Math.cos((i / 10) * Math.PI * 2) * 0.19, 0.375 + Math.sin((i / 10) * Math.PI * 2) * 0.02, Math.sin((i / 10) * Math.PI * 2) * 0.145), i % 3 ? 0xf6f2ea : 0x2a2630);
      add('chest', 'metal', pipe(0.042, 0.042, 0.016, 20), place(0, 0.29, -0.19, 1, 1, 1, HALF), 0xffc23a);
      add('chest', 'glow', new THREE.OctahedronGeometry(0.022), place(0, 0.29, -0.2, 1, 1, 0.5), 0xff3a5c);
      add('back', 'cloth', cloak(0.21, 0.4, 0.95), undefined, 0x9c1c34);
      for (let i = 0; i < 9; i += 1) {
        const a = -0.95 + (i / 8) * 1.9;
        add('back', 'cloth', ball(0.05, 10, 8), place(Math.sin(a) * 0.4, -0.95, Math.cos(a) * 0.4 - 0.168, 1.25, 1, 1), 0xf6f2ea);
      }
    },
  };
  wear[id]?.();
}
