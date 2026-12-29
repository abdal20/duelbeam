import * as THREE from 'three';

export const TOY_STRIPES = { scout: [-0.06, 0.26, 0.09, 0.076], wrangler: [0, 0, 0, 0], stomper: [-0.12, 0.22, 0.1, 0.092], whirl: [-0.2, 0.06, 0.1, 0.132] };

export function toyBuilders({ plate, tube, hoop, orb, box, rail, ribs, guard, rifleGrip, both, grouped, flashHider, shell, trim, black, rubber, steel, brass, glass, hole, wood, candy, coat, light, detail }) {
  const ball = (r, material, x, y, forward, sx = 1, sy = 1, sz = 1) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, detail(28), detail(20)), material);
    mesh.position.set(x, y, -forward);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  };
  const across = (r, wide, forward, y, material, end = r, sides = 32) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, end, wide, detail(sides)), material);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(0, y, -forward);
    return mesh;
  };
  const wheel = (r, thick, forward, y, material, x = 0) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, thick, detail(10), detail(32)), material);
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(x, y, -forward);
    return mesh;
  };
  const screws = (list, x) => list.flatMap(([f, y]) => both(x, (side) => {
    const head = across(0.006, 0.006, f, y, steel, 0.006, 12);
    head.position.x = side;
    return head;
  }));
  const purple = candy(0x8a5cff);
  const pink = candy(0xff6fb0);
  const blue = candy(0x36b6f0);
  const yellow = candy(0xffcf1e);
  const orange = candy(0xff7a14);
  const cream = candy(0xfff3dc);
  const green = candy(0x46c96a);
  const mirror = () => {
    const geometry = new THREE.IcosahedronGeometry(0.105, 4);
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 1, flatShading: true }));
  };
  const clear = (color, opacity = 0.34) => new THREE.MeshStandardMaterial({ color, roughness: 0.04, metalness: 0.1, transparent: true, opacity, depthWrite: false });

  return {
    scout: () => ({
      muzzle: 1.12, y: 0.12, own: true,
      parts: [
        plate([[-0.14, 0.075], [0.28, 0.075], [0.3, 0.095], [0.3, 0.16], [-0.1, 0.168], [-0.14, 0.145]], 0.048, shell, 0.008),
        plate([[-0.13, 0.08], [-0.11, 0.03], [0.05, 0.02], [0.17, 0.025], [0.17, -0.03], [0.275, -0.03], [0.29, 0.08]], 0.042, black, 0.007),
        plate([[0.3, 0.08], [0.78, 0.09], [0.78, 0.15], [0.3, 0.16]], 0.042, black, 0.01), ...[0.35, 0.44, 0.53, 0.62, 0.7].flatMap((x) => [box(x, x + 0.055, 0.108, 0.132, 0.0645, hole, 0.002), box(x, x + 0.055, 0.146, 0.152, 0.052, trim, 0.001)]),
        rail(-0.1, 0.77, 0.182), tube(0.019, 0.26, 0.9, 0.12, steel), ...flashHider(1.07, 0.12, 0.024), tube(0.026, 0.05, 0.8, 0.12, trim),
        ...[-0.01, 0.17].flatMap((x) => [hoop(0.032, 0.008, x, 0.245, trim), box(x - 0.014, x + 0.014, 0.19, 0.22, 0.034, trim, 0.002)]), tube(0.027, 0.32, 0.08, 0.245, black), tube(0.027, 0.07, 0.27, 0.245, black, { end: 0.044 }).rotateX(Math.PI), tube(0.044, 0.1, 0.35, 0.245, black), tube(0.038, 0.102, 0.352, 0.245, glass), tube(0.037, 0.08, -0.11, 0.245, black), tube(0.03, 0.082, -0.112, 0.245, glass),
        across(0.015, 0.09, 0.08, 0.245, trim), tube(0.016, 0.03, 0.08, 0.282, trim).rotateX(Math.PI / 2),
        plate([[-0.14, 0.155], [-0.4, 0.155], [-0.46, 0.14], [-0.46, -0.045], [-0.41, -0.05], [-0.36, 0.03], [-0.2, 0.06], [-0.14, 0.085]], 0.038, shell, 0.01), plate([[-0.22, 0.13], [-0.4, 0.13], [-0.4, 0.075], [-0.24, 0.09]], 0.064, hole, 0.002), plate([[-0.18, 0.165], [-0.38, 0.165], [-0.38, 0.19], [-0.2, 0.185]], 0.036, black, 0.008), plate([[-0.465, 0.15], [-0.49, 0.145], [-0.49, -0.05], [-0.465, -0.05]], 0.042, rubber, 0.006),
        ...rifleGrip(), ...guard(0.045, 0.025), ...both(0.028, (x) => plate([[0.6, 0.085], [0.62, 0.085], [0.86, 0.05], [0.86, 0.038], [0.6, 0.066]], 0.008, trim, 0.002).translateX(x)), ...screws([[-0.08, 0.1], [0.12, 0.1], [0.25, 0.1]], 0.033),
      ],
      mag: grouped(plate([[0.185, 0.0], [0.265, 0.0], [0.275, -0.17], [0.19, -0.16]], 0.03, black, 0.005), ...ribs(0.2, 3, 0.022, -0.14, -0.05, 0.043, trim, 0)),
      slide: grouped(box(-0.12, -0.09, 0.148, 0.17, 0.082, steel, 0.003), box(0.04, 0.14, 0.115, 0.145, 0.062, steel, 0.001)), travel: 0.06,
    }),
    wrangler: () => ({
      muzzle: 1.05, y: 0.14, own: true, manual: true,
      parts: [
        plate([[-0.12, 0.03], [0.2, 0.03], [0.22, 0.06], [0.22, 0.165], [0.17, 0.178], [-0.08, 0.178], [-0.13, 0.14]], 0.036, brass, 0.008), box(0.03, 0.13, 0.108, 0.148, 0.053, hole, 0.001), box(0.04, 0.12, 0.112, 0.144, 0.0545, steel, 0.001),
        ...both(0.0265, (x) => wheel(0.02, 0.003, -0.04, 0.1, steel, x)), ...screws([[-0.09, 0.065], [0.18, 0.06], [0.18, 0.14], [-0.02, 0.05]], 0.027),
        tube(0.024, 0.82, 0.62, 0.145, steel, { sides: 8 }), tube(0.014, 0.822, 0.621, 0.145, hole), tube(0.018, 0.66, 0.54, 0.098, steel), ...[0.56, 0.84].map((f) => box(f, f + 0.022, 0.078, 0.172, 0.04, brass, 0.004)),
        plate([[0.22, 0.062], [0.52, 0.068], [0.545, 0.085], [0.54, 0.128], [0.22, 0.135]], 0.034, wood, 0.014), ...ribs(0.27, 8, 0.026, 0.078, 0.112, 0.063, black, 0.006),
        plate([[-0.12, 0.155], [-0.12, 0.05], [-0.07, 0.03], [-0.13, -0.03], [-0.22, -0.03], [-0.46, -0.1], [-0.48, 0.085], [-0.3, 0.1]], 0.03, wood, 0.016), plate([[-0.485, 0.088], [-0.505, 0.084], [-0.485, -0.105], [-0.465, -0.105]], 0.04, brass, 0.005), hoop(0.012, 0.003, -0.38, -0.085, steel),
        plate([[1.0, 0.168], [1.03, 0.168], [1.022, 0.195], [1.012, 0.195]], 0.005, brass, 0.001), ...both(0.009, (x) => box(0.16, 0.175, 0.178, 0.2, 0.006, black, 0.001).translateX(x)),
        plate([[-0.115, 0.15], [-0.09, 0.165], [-0.1, 0.2], [-0.145, 0.222], [-0.142, 0.206], [-0.12, 0.188]], 0.011, steel, 0.002), plate([[0.03, 0.03], [0.045, 0.03], [0.03, -0.02], [0.018, -0.015]], 0.01, steel, 0.002),
      ],
      slide: grouped(plate([[0.12, 0.035], [0.1, 0.005], [0.06, -0.04], [-0.01, -0.06], [-0.1, -0.075], [-0.2, -0.105], [-0.21, -0.09], [-0.12, -0.055], [-0.1, -0.03], [-0.02, -0.03], [0.04, -0.012], [0.08, 0.02], [0.1, 0.04]], 0.014, steel, 0.004), box(-0.13, -0.06, 0.152, 0.166, 0.022, steel, 0.002)), travel: 0.045,
    }),
    stomper: () => ({
      muzzle: 0.95, y: 0.135, own: true,
      parts: [
        plate([[-0.18, 0.05], [0.28, 0.04], [0.31, 0.07], [0.31, 0.18], [0.26, 0.2], [-0.13, 0.2], [-0.18, 0.17]], 0.062, shell, 0.012), plate([[-0.1, 0.075], [0.22, 0.075], [0.22, 0.095], [-0.1, 0.095]], 0.092, black, 0.002), rail(-0.12, 0.28, 0.214),
        tube(0.036, 0.56, 0.62, 0.135, trim), tube(0.028, 0.562, 0.621, 0.135, hole), plate([[0.31, 0.085], [0.68, 0.09], [0.69, 0.11], [0.68, 0.18], [0.31, 0.19]], 0.056, black, 0.014), ...[0.35, 0.42, 0.49, 0.56, 0.63].map((x) => box(x, x + 0.036, 0.115, 0.16, 0.0865, hole, 0.003)), ...ribs(0.34, 12, 0.026, 0.183, 0.196, 0.05, trim, 0),
        plate([[0.42, 0.085], [0.5, 0.085], [0.47, -0.05], [0.42, -0.05]], 0.032, rubber, 0.01), ...ribs(0.425, 5, 0.014, -0.04, 0.06, 0.054, black, 0.02),
        ...rifleGrip(), ...guard(0.045, 0.04), plate([[-0.18, 0.165], [-0.42, 0.16], [-0.46, 0.13], [-0.46, -0.04], [-0.4, -0.05], [-0.32, 0.04], [-0.18, 0.07]], 0.046, shell, 0.013), plate([[-0.465, 0.155], [-0.495, 0.15], [-0.495, -0.05], [-0.465, -0.05]], 0.052, rubber, 0.006),
        box(0.26, 0.28, 0.225, 0.26, 0.01, black, 0.002), box(-0.1, -0.08, 0.225, 0.26, 0.026, black, 0.003), box(0.02, 0.13, 0.125, 0.165, 0.0875, steel, 0.001), ...screws([[-0.13, 0.13], [0.24, 0.13], [0.24, 0.06]], 0.044),
      ],
      mag: grouped(across(0.115, 0.1, 0.2, -0.075, shell), across(0.1, 0.112, 0.2, -0.075, black), across(0.035, 0.122, 0.2, -0.075, steel), ...both(0.0575, (x) => wheel(0.085, 0.006, 0.2, -0.075, trim, x)), box(0.16, 0.24, 0, 0.05, 0.05, black, 0.004),
        ...Array.from({ length: 8 }, (_, i) => { const dot = across(0.009, 0.126, 0.2 + Math.cos(i * 0.785) * 0.062, -0.075 + Math.sin(i * 0.785) * 0.062, brass, 0.009, 12); return dot; })),
      slide: grouped(box(-0.03, 0.005, 0.15, 0.172, 0.12, steel, 0.004)), travel: 0.09,
    }),
    whirl: () => ({
      muzzle: 0.98, y: 0.1, own: true, pace: 30,
      parts: [
        tube(0.092, 0.2, -0.06, 0.1, shell), tube(0.08, 0.05, -0.18, 0.1, black), tube(0.096, 0.03, 0.05, 0.1, trim), tube(0.096, 0.02, -0.14, 0.1, trim), ...Array.from({ length: 10 }, (_, i) => { const fin = box(-0.13, 0.02, 0, 0.008, 0.012, black, 0.002); fin.position.set(Math.cos(i * 0.628) * 0.093, 0.1 + Math.sin(i * 0.628) * 0.093, 0); return fin; }),
        plate([[-0.2, 0.02], [0.12, 0.02], [0.12, -0.03], [-0.2, -0.03]], 0.05, black, 0.008), ...rifleGrip(rubber), ...guard(0.045, -0.025),
        plate([[-0.12, 0.2], [-0.09, 0.26], [0.12, 0.26], [0.15, 0.2], [0.125, 0.2], [0.105, 0.24], [-0.075, 0.24], [-0.095, 0.2]], 0.02, black, 0.006), tube(0.016, 0.17, 0.015, 0.252, rubber),
        plate([[-0.2, 0.15], [-0.42, 0.14], [-0.45, 0.1], [-0.44, -0.02], [-0.38, -0.02], [-0.3, 0.05], [-0.2, 0.06]], 0.036, shell, 0.01), plate([[-0.455, 0.13], [-0.48, 0.125], [-0.475, -0.03], [-0.45, -0.03]], 0.042, rubber, 0.006),
        plate([[-0.14, -0.03], [0.05, -0.03], [0.05, -0.17], [-0.14, -0.17]], 0.1, trim, 0.012).translateX(-0.075).translateZ(-0.1), ...Array.from({ length: 9 }, (_, i) => tube(0.009, 0.05, 0.16, 0.0 + i * 0.012, brass, { x: -0.075 + i * 0.0045, sides: 10 })),
        plate([[0.2, 0.02], [0.24, 0.02], [0.22, -0.13], [0.19, -0.13]], 0.032, rubber, 0.01),
      ],
      spinner: (() => {
        const drum = new THREE.Group();
        for (let i = 0; i < 6; i += 1) {
          const [x, y] = [Math.cos(i * 1.0472) * 0.052, Math.sin(i * 1.0472) * 0.052];
          drum.add(tube(0.016, 0.88, 0.5, y, steel, { x, sides: 16 }), tube(0.009, 0.884, 0.501, y, hole, { x, sides: 12 }));
        }
        drum.add(tube(0.078, 0.03, 0.1, 0, trim), tube(0.078, 0.022, 0.42, 0, trim), tube(0.078, 0.022, 0.7, 0, trim), tube(0.078, 0.03, 0.9, 0, black), tube(0.02, 0.86, 0.48, 0, black));
        drum.position.set(0, 0.1, 0);
        return drum;
      })(),
    }),
    prism: (e) => ({
      muzzle: 0.86, y: 0.1, tip: 0.066,
      parts: [
        plate([[-0.3, 0], [-0.3, 0.13], [-0.1, 0.17], [0.24, 0.17], [0.3, 0.13], [0.24, 0.02], [0, 0], [-0.18, 0.01], [-0.24, -0.07], [-0.3, -0.07]], 0.07, shell), plate([[-0.08, 0.06], [0.2, 0.06], [0.22, 0.1], [0.18, 0.135], [-0.06, 0.135]], 0.1, trim, 0.004), plate([[-0.04, 0.09], [0.17, 0.09], [0.17, 0.103], [-0.04, 0.103]], 0.112, e, 0.001),
        plate([[-0.31, 0.13], [-0.335, 0.125], [-0.33, -0.075], [-0.305, -0.075]], 0.074, rubber, 0.005),
        ...Array.from({ length: 3 }, (_, i) => { const bar = tube(0.011, 0.56, 0.55, 0.1 + Math.sin(i * 2.094 + 0.52) * 0.062, steel, { x: Math.cos(i * 2.094 + 0.52) * 0.062, sides: 12 }); return bar; }),
        ...[0.31, 0.5, 0.69, 0.83].map((f) => hoop(0.066, 0.01, f, 0.1, trim)), tube(0.03, 0.1, 0.405, 0.1, clear(0xffc4e6, 0.5), { sides: 3 }), tube(0.03, 0.1, 0.595, 0.1, clear(0xc4e2ff, 0.5), { sides: 3 }), tube(0.007, 0.52, 0.56, 0.1, e), orb(0.022, 0.83, 0.1, e),
        tube(0.03, 0.18, 0.04, 0.21, trim), tube(0.024, 0.184, 0.04, 0.21, glass), ...both(0.052, (x) => tube(0.008, 0.26, 0.36, 0.045, brass, { x })),
      ],
    }),
    vortex: (e) => ({
      muzzle: 0.7, y: 0.11, tip: 0.112, pace: 9, always: true,
      parts: [
        plate([[-0.28, 0.01], [-0.26, 0.15], [-0.08, 0.2], [0.16, 0.19], [0.2, 0.12], [0.16, 0], [0, 0], [-0.14, 0], [-0.2, -0.06], [-0.28, -0.06]], 0.095, shell), plate([[-0.16, 0.055], [0.1, 0.055], [0.12, 0.15], [-0.12, 0.155]], 0.128, trim, 0.005), ...[-0.1, -0.03, 0.04].map((x) => plate([[x, 0.08], [x + 0.03, 0.08], [x + 0.042, 0.13], [x + 0.012, 0.13]], 0.14, e, 0.002)),
        ...both(0.115, (x) => plate([[0.12, 0.095], [0.6, 0.097], [0.66, 0.104], [0.66, 0.116], [0.6, 0.123], [0.12, 0.125]], 0.018, shell, 0.006).translateX(x)), hoop(0.112, 0.018, 0.64, 0.11, trim), hoop(0.112, 0.006, 0.66, 0.11, e), tube(0.05, 0.04, 0.19, 0.11, steel), tube(0.034, 0.05, 0.2, 0.11, e),
        ball(0.05, new THREE.MeshBasicMaterial({ color: 0x07040f }), 0, 0.11, 0.42), plate([[0.24, 0.06], [0.42, 0.055], [0.42, 0.0], [0.24, 0.0]], 0.05, rubber, 0.01),
      ],
      spinner: (() => {
        const rings = new THREE.Group();
        [[0.092, 0.007, 0.5, 0], [0.078, 0.005, -0.7, 0.6], [0.064, 0.004, 1.2, -0.4]].forEach(([r, t, rx, ry]) => {
          const ring = hoop(r, t, 0.42, 0, e);
          ring.rotation.set(rx, ry, 0);
          rings.add(ring);
        });
        rings.position.y = 0.11;
        return rings;
      })(),
    }),
    inferno: (e) => {
      const scale = coat({ shell: 0xa8201c, kind: 'scales', b: 0x3a0806, c: 0xff6a2a, metal: 0.35, wear: 0, bump: 0.002 });
      const horn = candy(0xe8d9b8);
      const jaw = (list, depth, material) => plate(list, depth, material, 0.012);
      return {
        muzzle: 0.7, y: 0.13,
        parts: [
          jaw([[-0.24, 0.02], [-0.24, 0.13], [-0.08, 0.2], [0.18, 0.21], [0.24, 0.12], [0.18, 0.02]], 0.07, scale), tube(0.075, 0.2, 0.22, 0.12, scale, { end: 0.095 }), ...[0.0, 0.08, 0.16].map((f) => hoop(0.082 + f * 0.05, 0.01, f + 0.06, 0.12, brass)),
          jaw([[0.24, 0.12], [0.22, 0.22], [0.34, 0.27], [0.48, 0.235], [0.64, 0.2], [0.69, 0.175], [0.67, 0.15], [0.44, 0.145]], 0.13, scale), jaw([[0.24, 0.1], [0.42, 0.085], [0.62, 0.065], [0.65, 0.045], [0.58, 0.028], [0.36, 0.03], [0.24, 0.05]], 0.11, scale),
          tube(0.045, 0.3, 0.42, 0.115, hole), ball(0.052, e, 0, 0.115, 0.36), ball(0.035, light(0xffe08a), 0, 0.115, 0.42), ...both(0.079, (x) => ball(0.024, e, x, 0.215, 0.4, 0.5, 0.8, 1.2)), ...both(0.082, (x) => ball(0.01, hole, x, 0.215, 0.412, 0.5, 1.5, 0.7)), ...both(0.04, (x) => ball(0.013, hole, x, 0.198, 0.655)),
          ...both(0.055, (x) => [0.46, 0.52, 0.58, 0.63].map((f, i) => { const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.042 + (i === 3 ? 0.015 : 0), detail(10)), horn); tooth.rotation.x = Math.PI; tooth.position.set(x, 0.128, -f); return tooth; })).flat(), ...both(0.046, (x) => [0.49, 0.55, 0.61].map((f) => { const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.034, detail(10)), horn); tooth.position.set(x, 0.09, -f); return tooth; })).flat(),
          ...both(0.06, (x) => { const curve = new THREE.CatmullRomCurve3([[0, 0.25, -0.3], [x * 0.5, 0.31, -0.2], [x, 0.33, -0.06], [x * 1.2, 0.38, 0.06]].map(([a, b, c]) => new THREE.Vector3(x + a, b, c))); return new THREE.Mesh(new THREE.TubeGeometry(curve, detail(18), 0.017, detail(10)), horn); }),
          ...[0.02, 0.1, 0.18].map((f, i) => { const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.075, 4), brass); spike.scale.x = 0.4; spike.position.set(0, 0.235 + i * 0.008, -f); return spike; }), plate([[-0.245, 0.13], [-0.265, 0.125], [-0.26, 0.02], [-0.245, 0.015]], 0.074, rubber, 0.005),
        ],
      };
    },
    starbow: (e) => {
      const ivory = coat({ shell: 0xf1ead9, kind: 'marble', b: 0xb9a98a, c: 0xffc65a, rough: 0.2, metal: 0, wear: 0 });
      const five = (big, small, forward) => {
        const outline = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? small : big; return new THREE.Vector2(Math.sin(i * 0.628) * r, Math.cos(i * 0.628) * r); });
        const star = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.02, bevelSize: 0.006, bevelThickness: 0.01, bevelSegments: 2 }), e);
        star.position.set(0, 0.135, -forward);
        return star;
      };
      const limb = (side) => {
        const curve = new THREE.CatmullRomCurve3([[0, 0.115, -0.6], [side * 0.12, 0.115, -0.63], [side * 0.24, 0.115, -0.57], [side * 0.31, 0.115, -0.44], [side * 0.335, 0.115, -0.46]].map((p) => new THREE.Vector3(...p)));
        return new THREE.Mesh(new THREE.TubeGeometry(curve, detail(26), 0.016, detail(10)), brass);
      };
      const string = (side) => {
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.39, 6), e);
        line.position.set(side * 0.155, 0.13, -0.33);
        line.rotation.set(0, 0, Math.PI / 2);
        line.rotation.order = 'YXZ';
        line.rotation.y = side * 0.72;
        return line;
      };
      return {
        muzzle: 0.86, y: 0.135,
        parts: [
          plate([[-0.14, 0.03], [-0.1, 0.1], [0.62, 0.105], [0.66, 0.085], [0.6, 0.055], [0.2, 0.045], [0.06, 0.02]], 0.04, ivory, 0.012), plate([[-0.12, 0.1], [-0.2, 0.05], [-0.44, 0], [-0.46, 0.13], [-0.3, 0.135]], 0.034, ivory, 0.014), plate([[-0.465, 0.135], [-0.49, 0.13], [-0.48, -0.005], [-0.455, -0.005]], 0.042, brass, 0.005),
          box(-0.06, 0.64, 0.112, 0.12, 0.012, brass, 0.002), ...both(0.016, (x) => box(-0.04, 0.63, 0.112, 0.124, 0.006, trim, 0.001).translateX(x)), limb(-1), limb(1), string(-1), string(1), ...both(0.332, (x) => ball(0.024, e, x, 0.115, 0.455)), tube(0.03, 0.06, 0.6, 0.095, brass),
          tube(0.007, 0.62, 0.46, 0.135, light(0xfff6d0)), five(0.05, 0.021, 0.8), ...[0.12, 0.24, 0.36].map((f, i) => { const gem = ball(0.014 - i * 0.002, e, 0.034, 0.075, f, 0.5, 1, 1); return gem; }), ...both(0.02, (x) => plate([[0.08, 0.125], [0.2, 0.125], [0.17, 0.165], [0.05, 0.16]], 0.004, e, 0.002).translateX(x)),
        ],
      };
    },
    kraken: (e) => {
      const skin = coat({ shell: 0x167a72, kind: 'camo', b: 0x0b4a4c, c: 0x3fd0b4, rough: 0.22, metal: 0, wear: 0, bump: 0.0008 });
      const sucker = candy(0xffc9b0);
      const arm = (turn) => {
        const curve = new THREE.CatmullRomCurve3([[0, 0.05, -0.12], [0, 0.09, -0.28], [0.03, 0.075, -0.44], [0.05, 0.05, -0.56], [0.01, 0.06, -0.66], [-0.03, 0.09, -0.6]].map((p) => new THREE.Vector3(...p)));
        const steps = detail(34);
        const geometry = new THREE.TubeGeometry(curve, steps, 0.034, 8);
        const at = geometry.attributes.position;
        const middle = new THREE.Vector3();
        for (let i = 0; i < at.count; i += 1) {
          const t = Math.floor(i / 9) / steps;
          curve.getPointAt(Math.min(1, t), middle);
          const s = 1.15 - t * 0.9;
          at.setXYZ(i, middle.x + (at.getX(i) - middle.x) * s, middle.y + (at.getY(i) - middle.y) * s, middle.z + (at.getZ(i) - middle.z) * s);
        }
        geometry.computeVertexNormals();
        const group = new THREE.Group();
        group.add(new THREE.Mesh(geometry, skin), ...[0.3, 0.42, 0.54, 0.66, 0.78].map((t, i) => { const p = curve.getPointAt(t); const cup = ball(0.012 - i * 0.0014, sucker, p.x, p.y - 0.026 + i * 0.003, -p.z, 1, 0.6, 1); return cup; }));
        group.position.y = 0.12;
        group.rotation.z = turn;
        return group;
      };
      return {
        muzzle: 0.7, y: 0.12,
        parts: [
          ball(0.13, skin, 0, 0.16, -0.06, 0.88, 0.95, 1.35), ball(0.095, skin, 0, 0.13, 0.1, 1, 1, 1.1), ...[0.4, 1.97, 3.54, 5.11].map(arm), tube(0.04, 0.5, 0.38, 0.12, trim), ...[0.24, 0.36, 0.48].map((f) => hoop(0.044, 0.008, f, 0.12, brass)), tube(0.03, 0.08, 0.64, 0.12, steel), tube(0.022, 0.082, 0.642, 0.12, e),
          ...both(0.082, (x) => ball(0.034, candy(0xfff3dc), x, 0.18, 0.1, 0.6, 1, 1)), ...both(0.1, (x) => ball(0.02, candy(0x141018), x, 0.182, 0.113, 0.4, 0.55, 1.15)), ...both(0.104, (x) => ball(0.0055, light(0xffffff), x, 0.19, 0.118)), ...[[0.05, 0.27, -0.06], [-0.04, 0.275, -0.12], [0.0, 0.285, -0.02], [0.07, 0.24, -0.14]].map(([x, y, f]) => ball(0.017, e, x, y, f, 1, 0.45, 1)),
        ],
      };
    },
    saturn: (e) => ({
      muzzle: 0.72, y: 0.14, pace: 2, always: true,
      parts: [
        plate([[-0.3, 0.02], [-0.28, 0.15], [-0.1, 0.2], [0.16, 0.2], [0.24, 0.14], [0.2, 0.03], [0, 0.01], [-0.18, 0]], 0.09, shell, 0.012), plate([[-0.18, 0.07], [0.12, 0.07], [0.14, 0.155], [-0.13, 0.16]], 0.122, trim, 0.005), ...[-0.1, -0.02, 0.06].map((x) => across(0.017, 0.138, x, 0.113, e, 0.017, 20)), plate([[-0.305, 0.15], [-0.33, 0.145], [-0.325, 0.0], [-0.3, 0.0]], 0.094, rubber, 0.006),
        ...[0, 1, 2].map((i) => { const claw = plate([[0.18, 0.07], [0.32, 0.15], [0.52, 0.155], [0.62, 0.1], [0.6, 0.085], [0.5, 0.13], [0.34, 0.125], [0.22, 0.04]], 0.024, shell, 0.007); const group = new THREE.Group(); group.add(claw); group.position.y = 0.14; group.rotation.z = i * 2.094; return group; }), tube(0.08, 0.05, 0.2, 0.14, trim, { end: 0.06 }), tube(0.05, 0.03, 0.235, 0.14, e),
      ],
      spinner: (() => {
        const group = new THREE.Group();
        const world = coat({ shell: 0xe8b878, kind: 'marble', b: 0xa8683a, c: 0xfff0d0, rough: 0.5, metal: 0, wear: 0 });
        const belt = (r, wide, color) => { const flat = new THREE.Mesh(new THREE.TorusGeometry(r, wide, detail(8), detail(48)), candy(color)); flat.scale.z = 0.1; flat.rotation.set(1.15, 0.35, 0); flat.position.z = -0.42; return flat; };
        group.add(ball(0.088, world, 0, 0, 0.42), belt(0.128, 0.013, 0xffe2b0), belt(0.158, 0.012, 0xd98f5a), belt(0.182, 0.006, 0xfff3dc));
        group.position.y = 0.14;
        return group;
      })(),
    }),
    bubbler: () => ({
      muzzle: 0.62, y: 0.13, pace: 5,
      parts: [
        plate([[-0.18, 0.02], [-0.2, 0.12], [-0.12, 0.17], [0.3, 0.17], [0.36, 0.12], [0.3, 0.03], [0, 0]], 0.09, blue, 0.02), plate([[-0.08, 0.055], [0.24, 0.055], [0.26, 0.08], [-0.1, 0.08]], 0.134, cream, 0.004), ...both(0.069, (x) => { const eye = across(0.03, 0.012, 0.12, 0.125, pink); eye.position.x = x; return eye; }),
        ball(0.105, clear(0x9fe8ff, 0.36), 0, 0.275, 0.06), ball(0.088, clear(0x2fb4ee, 0.62), 0, 0.262, 0.06, 1, 0.78, 1), ...[[0.03, 0.29, 0.02, 0.018], [-0.035, 0.26, 0.09, 0.014], [0.01, 0.31, 0.1, 0.011], [-0.02, 0.24, 0.04, 0.01], [0.045, 0.25, 0.09, 0.012]].map(([x, y, f, r]) => ball(r, clear(0xffffff, 0.55), x, y, f)), tube(0.04, 0.03, 0.06, 0.182, yellow).rotateX(Math.PI / 2), tube(0.032, 0.035, 0.06, 0.385, pink).rotateX(Math.PI / 2),
        tube(0.05, 0.2, 0.44, 0.12, pink), tube(0.054, 0.02, 0.38, 0.12, yellow), tube(0.054, 0.02, 0.46, 0.12, yellow), hoop(0.075, 0.014, 0.6, 0.13, yellow), hoop(0.05, 0.008, 0.6, 0.13, cream), tube(0.074, 0.003, 0.6, 0.13, clear(0xc8f4ff, 0.3)),
      ],
      spinner: (() => {
        const fan = new THREE.Group();
        for (let i = 0; i < 5; i += 1) {
          const blade = box(0.555, 0.565, 0.012, 0.045, 0.024, cream, 0.002);
          blade.rotation.z = i * 1.2566;
          fan.add(blade);
        }
        fan.position.y = 0.13;
        return fan;
      })(),
    }),
    party: () => ({
      muzzle: 0.72, y: 0.12,
      parts: [
        plate([[-0.22, 0.01], [-0.24, 0.14], [-0.14, 0.19], [0.12, 0.19], [0.16, 0.12], [0.12, 0], [-0.1, 0]], 0.1, purple, 0.018), ...[-0.12, -0.02, 0.08].map((x, i) => { const dot = across(0.026, 0.142, x, 0.1, [yellow, pink, blue][i]); return dot; }),
        tube(0.06, 0.5, 0.42, 0.12, cream, { end: 0.125 }), ...[0, 1, 2, 3, 4].map((i) => tube(0.0655 + i * 0.013, 0.045, 0.23 + i * 0.1, 0.12, [pink, yellow, blue, green, pink][i], { end: 0.0715 + i * 0.013 })), tube(0.119, 0.006, 0.6725, 0.12, hole), hoop(0.127, 0.014, 0.67, 0.12, yellow),
        ...Array.from({ length: 16 }, (_, i) => { const bit = box(0.672 + (i % 3) * 0.008, 0.684 + (i % 3) * 0.008, 0, 0.022, 0.022, [pink, yellow, blue, green, purple][i % 5], 0.001); bit.position.set(Math.cos(i * 2.4) * 0.024 * Math.sqrt(i), 0.11 + Math.sin(i * 2.4) * 0.024 * Math.sqrt(i), 0); bit.rotation.z = i; return bit; }),
        tube(0.004, 0.12, -0.05, -0.06, cream), orb(0.018, -0.12, -0.06, pink), plate([[-0.03, 0.19], [0.06, 0.19], [0.015, 0.29]], 0.03, yellow, 0.006), orb(0.018, 0.015, 0.295, pink), plate([[0.2, 0.02], [0.27, 0.02], [0.25, -0.1], [0.2, -0.1]], 0.04, blue, 0.012),
      ],
    }),
    quacker: () => ({
      muzzle: 0.4, y: 0.225,
      parts: [
        ball(0.15, yellow, 0, 0.1, 0.02, 0.82, 0.72, 1.25), ball(0.105, yellow, 0, 0.245, 0.17), plate([[-0.14, 0.13], [-0.22, 0.2], [-0.19, 0.11], [-0.13, 0.06]], 0.05, yellow, 0.02), ...both(0.112, (x) => ball(0.075, candy(0xf5b80c), x, 0.115, -0.03, 0.32, 0.62, 1.25)),
        ball(0.055, orange, 0, 0.225, 0.275, 0.95, 0.3, 1.1), ball(0.05, orange, 0, 0.205, 0.265, 0.85, 0.28, 0.95), tube(0.022, 0.1, 0.34, 0.217, orange), tube(0.014, 0.102, 0.342, 0.217, hole),
        ...both(0.062, (x) => ball(0.022, cream, x, 0.285, 0.235)), ...both(0.069, (x) => ball(0.0135, candy(0x141018), x, 0.288, 0.25)), ...both(0.072, (x) => ball(0.0045, cream, x, 0.295, 0.26)),
        plate([[-0.06, 0.01], [0.11, 0.01], [0.1, -0.015], [-0.05, -0.015]], 0.06, orange, 0.008), box(-0.02, 0.05, 0.198, 0.206, 0.012, candy(0xe04a2e), 0.003),
      ],
    }),
    banana: () => {
      const curve = new THREE.CatmullRomCurve3([[0, 0.235, 0.3], [0, 0.15, 0.2], [0, 0.085, 0.05], [0, 0.065, -0.14], [0, 0.09, -0.32], [0, 0.155, -0.48]].map((p) => new THREE.Vector3(...p)));
      const body = new THREE.TubeGeometry(curve, detail(40), 0.058, 6);
      const at = body.attributes.position;
      const middle = new THREE.Vector3();
      const steps = detail(40);
      for (let i = 0; i < at.count; i += 1) {
        const t = Math.floor(i / 7) / steps;
        curve.getPointAt(Math.min(1, t), middle);
        const s = 0.34 + 0.72 * Math.sin(Math.min(1, t * 0.92 + 0.06) * Math.PI) ** 0.6;
        at.setXYZ(i, middle.x + (at.getX(i) - middle.x) * s, middle.y + (at.getY(i) - middle.y) * s, middle.z + (at.getZ(i) - middle.z) * s);
      }
      body.computeVertexNormals();
      const flap = (turn) => {
        const strip = new THREE.CapsuleGeometry(0.03, 0.12, 4, detail(12));
        strip.scale(1, 1, 0.22);
        strip.translate(0, 0.085, 0);
        strip.rotateX(-2.25);
        const mesh = new THREE.Mesh(strip, yellow);
        mesh.rotation.z = turn;
        mesh.position.set(0, 0.13, -0.42);
        return mesh;
      };
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.02, 0.085, detail(14)), candy(0x8a6a22));
      stem.position.set(0, 0.269, 0.339);
      stem.rotation.x = 0.86;
      return {
        muzzle: 0.6, y: 0.17, tip: 0.036,
        parts: [
          new THREE.Mesh(body, yellow), ball(0.0365, yellow, 0, 0.234, -0.298), stem, ...[0, 1.57, 3.14, 4.71].map(flap), tube(0.036, 0.12, 0.5, 0.162, cream), tube(0.03, 0.05, 0.57, 0.168, cream, { end: 0.036 }), tube(0.016, 0.052, 0.574, 0.169, hole),
          ...[[0.055, 0.1, 0.02], [0.05, 0.09, 0.18], [-0.053, 0.11, 0.08], [-0.05, 0.1, 0.24]].map(([x, y, f]) => ball(0.012, candy(0x7a5424), x, y, f, 0.3, 0.7, 1.3)), box(0.0, 0.055, 0.115, 0.15, 0.09, blue, 0.006), box(0.012, 0.043, 0.122, 0.143, 0.1, light(0x8ffcff), 0.002),
        ],
      };
    },
    boombox: (e) => ({
      muzzle: 0.46, y: 0.12,
      parts: [
        plate([[0.02, -0.01], [0.38, -0.01], [0.38, 0.25], [0.02, 0.25]], 0.36, purple, 0.022), plate([[0.375, 0.005], [0.4, 0.005], [0.4, 0.235], [0.375, 0.235]], 0.34, black, 0.006),
        ...both(0.1, (x) => { const cone = tube(0.03, 0.03, 0.4, 0.1, candy(0x2a2433), { x, end: 0.07 }); return cone; }), ...both(0.1, (x) => { const ring = hoop(0.075, 0.011, 0.408, 0.1, steel); ring.position.x = x; return ring; }), ...both(0.1, (x) => ball(0.026, e, x, 0.1, 0.408, 1, 1, 0.6)), ...both(0.1, (x) => { const ring = hoop(0.048, 0.004, 0.418, 0.1, black); ring.position.x = x; return ring; }),
        ...Array.from({ length: 9 }, (_, i) => box(0.4, 0.407, 0.195, 0.203 + (Math.sin(i * 1.7) * 0.5 + 0.5) * 0.024, 0.02, light([0x5dffa0, 0xd8ff3e, 0xffb02e, 0xff5a47][Math.floor(i / 2.4)]), 0.001).translateX(-0.12 + i * 0.03)),
        plate([[0.1, 0.27], [0.12, 0.34], [0.28, 0.34], [0.3, 0.27], [0.275, 0.27], [0.26, 0.318], [0.14, 0.318], [0.125, 0.27]], 0.03, steel, 0.006), tube(0.004, 0.3, 0.16, 0.36, steel).translateX(0.15).rotateX(0.5),
        ...[0.1, 0.16, 0.22, 0.28].map((f, i) => across(0.016, 0.02, f, 0.2, [pink, yellow, blue, green][i]).translateY(-0.19)), ...both(0.196, (x) => plate([[0.06, 0.035], [0.34, 0.035], [0.34, 0.055], [0.06, 0.055]], 0.006, yellow, 0.002).translateX(x)), ...both(0.204, (x) => plate([[0.09, 0.09], [0.31, 0.09], [0.31, 0.21], [0.09, 0.21]], 0.008, candy(0x241d30), 0.006).translateX(x)), ...both(0.212, (x) => plate([[0.115, 0.105], [0.285, 0.105], [0.285, 0.185], [0.115, 0.185]], 0.004, cream, 0.003).translateX(x)), ...[0.155, 0.245].flatMap((f) => both(0.217, (x) => { const reel = across(0.017, 0.006, f, 0.145, candy(0x241d30), 0.017, 6); reel.position.x = x; return reel; })), ...both(0.2165, (x) => plate([[0.12, 0.17], [0.28, 0.17], [0.28, 0.18], [0.12, 0.18]], 0.003, pink, 0.001).translateX(x)), plate([[-0.08, 0.03], [0.03, 0.03], [0.03, 0.12], [-0.05, 0.1]], 0.05, black, 0.012),
      ],
    }),
    disco: (e) => ({
      muzzle: 0.7, y: 0.115, pace: 4, always: true,
      parts: [
        plate([[-0.24, 0.01], [-0.26, 0.14], [-0.12, 0.18], [0.02, 0.17], [0.06, 0.12], [0.04, 0.02], [-0.1, 0], [-0.17, -0.05], [-0.24, -0.05]], 0.07, pink, 0.018), plate([[-0.18, 0.07], [0, 0.07], [0, 0.085], [-0.18, 0.085]], 0.11, e, 0.001),
        ...both(0.118, (x) => plate([[0, 0.105], [0.4, 0.105], [0.42, 0.115], [0.4, 0.125], [0, 0.125]], 0.01, steel, 0.004).translateX(x)), tube(0.07, 0.03, 0.09, 0.115, steel, { end: 0.105 }), hoop(0.118, 0.01, 0.42, 0.115, steel), tube(0.095, 0.12, 0.49, 0.115, purple, { end: 0.12 }), ...[0.46, 0.51].map((f) => hoop(0.108 - (f - 0.43) * 0.18, 0.006, f, 0.115, yellow)), tube(0.06, 0.12, 0.61, 0.115, steel), tube(0.045, 0.122, 0.612, 0.115, e),
        ...Array.from({ length: 6 }, (_, i) => ball(0.014, light([0xff5a47, 0xffd23e, 0x5dffa0, 0x7fd4ff, 0xb58cff, 0xff6fb5][i]), Math.cos(i * 1.047) * 0.094, 0.115 + Math.sin(i * 1.047) * 0.094, 0.556)),
      ],
      spinner: (() => {
        const group = new THREE.Group();
        const globe = mirror();
        globe.position.z = -0.23;
        group.add(globe);
        group.position.y = 0.115;
        return group;
      })(),
    }),
  };
}
