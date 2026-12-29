import { THREE, halo } from './scene.js';
import { surface, dress, Shape, AIR } from './surfaces.js';
import { Weather } from './weather.js';
import { LAKE } from './frost-map.js';
import { WINTER_SKY, WINTER_KINDS, winterFloor, winterSpots, buildWinter } from './frost.js';

const rgb = (hex) => new THREE.Color(hex);
const matrix = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const NOISE = /* glsl */`
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float value(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float cloudy(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * value(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; } return s; }`;

const SUNSET_SKY = /* glsl */`
  vec3 sky(vec3 d) {
    float h = d.y;
    float toSun = max(0.0, dot(d, sunWay));
    vec3 c = mix(vec3(0.95, 0.4, 0.17), vec3(0.5, 0.25, 0.27), smoothstep(-0.02, 0.2, h));
    c = mix(c, vec3(0.12, 0.115, 0.23), smoothstep(0.14, 0.5, h));
    c = mix(c, vec3(0.03, 0.045, 0.12), smoothstep(0.42, 1.0, h));
    c += vec3(1.0, 0.42, 0.13) * pow(toSun, 5.0) * 0.55 + vec3(1.0, 0.62, 0.3) * pow(toSun, 60.0) * 1.1;
    c += vec3(1.0, 0.8, 0.5) * smoothstep(0.99925, 0.99965, toSun) * 26.0;
    if (h > 0.01) {
      vec2 p = d.xz / (h + 0.16);
      float thin = cloudy(p * vec2(1.1, 2.4) + 3.0);
      float bank = cloudy(p * 0.75 + 11.0);
      float cover = smoothstep(0.5, 0.78, thin * 0.55 + bank * 0.55) * smoothstep(0.01, 0.12, h);
      vec3 lit = mix(vec3(0.26, 0.11, 0.24), vec3(1.25, 0.46, 0.22), smoothstep(0.35, 0.95, 1.0 - bank) * (0.35 + 0.65 * pow(toSun, 1.5)));
      c = mix(c, lit, cover * 0.82);
    }
    return mix(c, vec3(0.3, 0.14, 0.14), smoothstep(0.0, -0.08, h));
  }`;

const AURORA_SKY = /* glsl */`
  vec3 sky(vec3 d) {
    float h = d.y;
    vec3 c = mix(vec3(0.05, 0.17, 0.2), vec3(0.012, 0.04, 0.08), smoothstep(0.0, 0.3, h));
    c = mix(c, vec3(0.004, 0.008, 0.026), smoothstep(0.2, 0.9, h));
    c += vec3(0.3, 0.14, 0.1) * exp(-abs(h) * 16.0) * (0.45 + 0.55 * value(vec2(atan(d.z, d.x) * 2.5, 2.0)));
    if (h > 0.0) {
      float a = atan(d.z, d.x);
      vec2 way = vec2(cos(a), sin(a));
      for (int k = 0; k < 2; k++) {
        float f = float(k);
        float base = 0.2 + f * 0.17 + 0.13 * (value(way * (1.6 + f) + 4.0 * f) - 0.5) + 0.03 * (value(way * 9.0 + f) - 0.5);
        float rays = 0.45 + 0.55 * value(vec2(a * 46.0 + f * 9.0, h * 1.6)) * (0.6 + 0.6 * value(way * 5.0 + f * 3.0));
        float up = h - base;
        float curtain = smoothstep(-0.02, 0.012, up) * exp(-max(0.0, up) * (5.5 - f)) * rays * smoothstep(0.25, 0.65, value(way * 1.4 + 2.0 + f * 5.0));
        c += mix(vec3(0.05, 0.85, 0.48), vec3(0.42, 0.12, 0.7), smoothstep(0.02, 0.26, up)) * curtain * (0.62 - f * 0.2);
      }
      float cover = smoothstep(0.48, 0.8, cloudy(d.xz / (h + 0.2) * 0.9)) * smoothstep(0.02, 0.15, h) * 0.55;
      c = mix(c, vec3(0.02, 0.05, 0.075), cover);
    }
    float toMoon = max(0.0, dot(d, sunWay));
    c += vec3(0.35, 0.5, 0.62) * (pow(toMoon, 24.0) * 0.16 + pow(toMoon, 380.0) * 0.5) + vec3(0.85, 0.95, 1.0) * smoothstep(0.9992, 0.99945, toMoon) * 5.0;
    return mix(c, vec3(0.018, 0.04, 0.052), smoothstep(0.0, -0.06, h));
  }`;

const THEMES = {
  arena: {
    sky: SUNSET_SKY, sun: [-0.72, 0.3, -0.63], sunColor: 0xffb06a, sunPower: 5.2, ambient: 1.3, exposure: 0.88,
    air: [0.42, 0.17, 0.15], airGlow: [0.75, 0.32, 0.1], airShape: [14, 0.0085, 0.03], wet: 0, stars: 0, rays: 0.55, usual: 0.2,
    floor: { surface: 'slab', tint: 0xd8a986, rough: 1, tile: 4 }, rim: 0xb98a72,
    lights: [[4.6, '#c8ff2e'], [10.6, '#58c8ff']],
    kinds: { core: ['block', 0xa9848a, 0xd8ff3e], wall: ['block', 0xd6a888, 0x7fd4ff], crate: ['crate', 0xffd2a0, 0], pillar: ['panel', 0x8a6f8f, 0xff6fb5] },
  },
  frost: {
    sky: WINTER_SKY, sun: [-0.66, 0.36, 0.52], sunColor: 0xffe0c2, sunPower: 5.9, ambient: 0.8, exposure: 0.88,
    air: [0.5, 0.57, 0.68], airGlow: [0.42, 0.27, 0.14], airShape: [20, 0.0046, 0.03], wet: 0, stars: 0, rays: 0.5, usual: 0.42,
    lights: [], kinds: WINTER_KINDS, cold: 1,
  },
  harbor: {
    sky: AURORA_SKY, sun: [0.55, 0.62, -0.56], sunColor: 0xa9d2ff, sunPower: 2.1, ambient: 2, exposure: 1.25,
    air: [0.03, 0.085, 0.105], airGlow: [0.05, 0.1, 0.12], airShape: [16, 0.011, 0.05], wet: 1, stars: 700, rays: 0.7, usual: 0.05,
    floor: { surface: 'slab', tint: 0x8d9aa0, rough: 0.95, tile: 4 }, rim: 0x7d8b92,
    lights: [[8.6, '#ff4fa5'], [17, '#3dff90']],
    kinds: {
      core: ['panel', 0x5f7f99, 0xff6fb5], tower: ['panel', 0x7f98a8, 0xd8ff3e], wall: ['panel', 0x5b7a8c, 0x7fd4ff], bridge: ['panel', 0xd09a48, 0xffb02e], crate: ['crate', 0xffc78f, 0], pillar: ['panel', 0x44606f, 0x5dffa0],
      lime: ['container', 0x7fae2a, 0], pink: ['container', 0xd0528f, 0], orange: ['container', 0xe0702c, 0], blue: ['container', 0x2f86c9, 0],
    },
  },
};

const skies = new Map();

function makeSky(renderer, id, theme, width, sunWay) {
  const key = `${id}${width}`;
  if (skies.has(key)) return skies.get(key);
  const target = new THREE.WebGLRenderTarget(width, width / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { sunWay: { value: sunWay } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 sunWay; ${NOISE} ${theme.sky}
      void main() { float a = (vUv.x - 0.5) * 6.2831853; float e = (vUv.y - 0.5) * 3.14159265; gl_FragColor = vec4(min(sky(vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a))), vec3(30.0)), 1.0); }`,
  }));
  const scene = new THREE.Scene().add(quad);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(before);
  quad.geometry.dispose();
  quad.material.dispose();
  const maker = new THREE.PMREMGenerator(renderer);
  const environment = maker.fromEquirectangular(target.texture).texture;
  maker.dispose();
  const made = { map: target.texture, environment };
  skies.set(key, made);
  return made;
}

function bakeFloor(map, theme, spots) {
  const size = 1024;
  const wide = map.half * 2 + 8;
  const at = (v) => ((v + wide / 2) / wide) * size;
  const scale = size / wide;
  const draw = (paint) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    paint(canvas.getContext('2d'));
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    return texture;
  };
  const shade = draw((ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000';
    const spread = (x, z, w, d, blur, alpha) => {
      ctx.shadowColor = `rgba(0,0,0,${alpha})`;
      ctx.shadowBlur = blur * scale;
      ctx.shadowOffsetX = size * 2;
      ctx.fillRect(at(x - w / 2) - size * 2, at(z - d / 2), w * scale, d * scale);
    };
    for (const b of map.boxes) {
      if (b.y > 4 || b.y + b.h < 0.2) continue;
      const lifted = b.y > 0.5;
      spread(b.x, b.z, b.w, b.d, lifted ? 3 : 0.7, lifted ? 0.45 : 0.75);
      if (!lifted) spread(b.x, b.z, b.w, b.d, Math.min(3, b.h * 1.1), 0.5);
    }
    for (const s of [-1, 1]) {
      if (theme.cold) break;
      spread(0, s * (map.half + 0.6), wide, 1.2, 1.6, 0.7);
      spread(s * (map.half + 0.6), 0, 1.2, wide, 1.6, 0.7);
    }
    ctx.shadowColor = 'transparent';
    if (theme.cold) winterFloor(ctx, at, scale);
  });
  const light = draw((ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, z, radius, color, power] of spots) {
      const c = rgb(color).multiplyScalar(power).convertLinearToSRGB();
      const value = (k) => `rgba(${[c.r, c.g, c.b].map((v) => Math.round(Math.min(1, v) * 255)).join(',')},${k})`;
      const glow = ctx.createRadialGradient(at(x), at(z), 0, at(x), at(z), radius * scale);
      [[0, 1], [0.15, 0.74], [0.35, 0.38], [0.6, 0.13], [1, 0]].forEach(([p, k]) => glow.addColorStop(p, value(k)));
      ctx.fillStyle = glow;
      ctx.fillRect(at(x) - radius * scale, at(z) - radius * scale, radius * scale * 2, radius * scale * 2);
    }
    for (const [radius, color] of theme.lights) {
      for (const [thick, alpha] of [[1.9, 0.05], [1.1, 0.08], [0.5, 0.14]]) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = thick * scale;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, radius * scale, 0, 7);
        ctx.stroke();
      }
    }
    for (const l of map.lanes) {
      ctx.globalAlpha = 0.3;
      ctx.shadowColor = '#3dff90';
      ctx.shadowBlur = 1.8 * scale;
      ctx.shadowOffsetX = size * 2;
      ctx.fillStyle = '#3dff90';
      ctx.fillRect(at(l.x - l.w / 2) - size * 2, at(l.z - l.d / 2), l.w * scale, l.d * scale);
      ctx.shadowBlur = 0;
    }
  });
  return { shade, light, wide };
}

function paintDecals(half, id) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const tile = (i, draw) => {
    ctx.save();
    ctx.translate((i % 4) * 256, Math.floor(i / 4) * 256);
    ctx.beginPath();
    ctx.rect(2, 2, 252, 252);
    ctx.clip();
    draw();
    ctx.restore();
  };
  const text = (words, px, y = 128) => {
    ctx.font = `italic 800 ${px}px Barlow, "Arial Narrow", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(words, 128, y, 236);
  };
  tile(0, () => {
    ctx.fillStyle = '#ffb02e';
    ctx.translate(128, 128);
    for (let i = 0; i < 24; i += 1) {
      ctx.rotate(Math.PI / 12);
      ctx.beginPath();
      ctx.arc(0, 0, 118, 0, Math.PI / 24);
      ctx.arc(0, 0, 96, Math.PI / 24 + 0.05, 0.05, true);
      ctx.fill();
    }
  });
  ctx.fillStyle = '#f4eee2';
  ['BD 01', 'BD 07', 'BD 12', 'BD 24'].forEach((words, i) => tile(1 + i, () => { ctx.fillStyle = '#f4eee2'; text(words, 104, 96); text('BEAM LINES', 46, 176); }));
  ['A', 'B', 'C', 'D'].forEach((words, i) => tile(5 + i, () => {
    ctx.fillStyle = '#f4eee2';
    text(words, 230, 140);
  }));
  const random = seeded(77);
  for (const i of [9, 10, 11]) {
    tile(i, () => {
      for (let k = 0; k < 70; k += 1) {
        const [a, r] = [random() * 7, random() ** 1.6 * 90];
        const size = 8 + random() * 30;
        const [x, y] = [128 + Math.cos(a) * r, 128 + Math.sin(a) * r];
        const spot = ctx.createRadialGradient(x, y, 0, x, y, size);
        spot.addColorStop(0, '#0d0a0c30');
        spot.addColorStop(1, '#0d0a0c00');
        ctx.fillStyle = spot;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
      }
    });
  }
  tile(12, () => {
    ctx.fillStyle = '#ffd23e';
    for (let x = -256; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 256);
      ctx.lineTo(x + 32, 256);
      ctx.lineTo(x + 288, 0);
      ctx.lineTo(x + 256, 0);
      ctx.fill();
    }
  });
  tile(13, () => {
    ctx.strokeStyle = ctx.fillStyle = '#f4eee2';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(128, 128, 112, 0, 7);
    ctx.stroke();
    text(id === 'harbor' ? 'NH' : 'SA', 140, 134);
  });
  ctx.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 2600; k += 1) {
    ctx.fillStyle = `rgba(0,0,0,${random() * 0.7})`;
    const s = random() ** 3 * 9 + 1;
    ctx.fillRect(random() * 1024, random() * 1024, s, s * (0.3 + random()));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function decalMesh(map, id, shared) {
  const shape = new Shape();
  const random = seeded(5);
  const stamp = (tile, spot, right, up, w, h, tint = 0xffffff) => {
    shape.tint.set(tint);
    const n = right.clone().cross(up);
    const [u, v] = [(tile % 4) / 4, 1 - Math.floor(tile / 4) / 4];
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p = spot.clone().addScaledVector(right, (a * w) / 2).addScaledVector(up, (b * h) / 2);
      return shape.point(p.x, p.y, p.z, n.x, n.y, n.z, u + (a + 1) * 0.123 + 0.002, v - 0.25 + (b + 1) * 0.123 + 0.002, 9);
    });
    shape.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  };
  const flat = (tile, x, y, z, size, turn = 0, tint) => stamp(tile, new THREE.Vector3(x, y + 0.013 + random() * 0.004, z), new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn)), new THREE.Vector3(Math.sin(turn), 0, -Math.cos(turn)), size, size, tint);
  map.pads.forEach((p) => flat(0, p.x, p.y + (id === 'frost' ? 0.09 : 0), p.z, 3));
  if (id !== 'frost') for (let i = 0; i < map.half * 1.3; i += 1) flat(9 + (i % 3), (random() - 0.5) * map.half * 1.9, 0, (random() - 0.5) * map.half * 1.9, 2 + random() * 4, random() * 7);
  if (id !== 'frost') [[0.62, 0.62], [-0.62, 0.62], [-0.62, -0.62], [0.62, -0.62]].forEach(([x, z], i) => {
    const spot = [x * map.half, z * map.half];
    if (!map.boxes.some((b) => Math.abs(b.x - spot[0]) < b.w / 2 + 1.6 && Math.abs(b.z - spot[1]) < b.d / 2 + 1.6)) flat(5 + i, spot[0], 0, spot[1], 3.2, 0, 0xb8b0a6);
  });
  if (id !== 'frost') flat(13, 0, 1.1 + (id === 'harbor' ? 2.1 : 0), 1.7, 1.4);
  let count = 0;
  for (const b of map.boxes) {
    if (!['lime', 'pink', 'orange', 'blue'].includes(b.kind)) continue;
    count += 1;
    const alongX = b.w > b.d;
    for (const s of [-1, 1]) {
      const right = alongX ? new THREE.Vector3(s, 0, 0) : new THREE.Vector3(0, 0, -s);
      const out = alongX ? new THREE.Vector3(0, 0, s) : new THREE.Vector3(s, 0, 0);
      const spot = new THREE.Vector3(b.x, b.y + b.h * 0.6, b.z).addScaledVector(out, (alongX ? b.d : b.w) / 2 + 0.012).addScaledVector(right, -1.6);
      stamp(1 + (count % 4), spot, right, new THREE.Vector3(0, 1, 0), 1.7, 1.7);
    }
  }
  for (const w of map.warps) for (const s of [-1, 1]) flat(12, w.x + (w.x ? 0 : s * 1.9), 0, w.z + (w.x ? s * 1.9 : 0), 0.9);
  const material = new THREE.MeshStandardMaterial({ map: paintDecals(map.half, id), transparent: true, depthWrite: false, roughness: 0.75, metalness: 0, vertexColors: true, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  thinAir(material, shared);
  const mesh = new THREE.Mesh(shape.build(), material);
  mesh.layers.set(1);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

export function thinAir(material, shared) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 airAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        airAt = instanceMatrix * airAt;
      #endif
      vSpot = (modelMatrix * airAt).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${AIR}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir(gl_FragColor.rgb, vSpot);');
  };
  material.customProgramCacheKey = () => 'thinAir';
  return material;
}

function skyline(theme, half, shared, random) {
  const shape = new Shape();
  const tower = (x, z, w, h, d, turn, tint) => shape.box({ x, y: -3, z, w, h: h + 3, d, bevel: 0.05, tint, tile: 1, turn });
  const amount = 58;
  for (let i = 0; i < amount; i += 1) {
    const a = (i / amount) * Math.PI * 2 + random() * 0.08;
    const far = half * 1.6 + 26 + random() * 26;
    const [w, h, turn] = [5 + random() * 8, 9 + random() ** 1.5 * 32, random() * 0.5];
    const tint = new THREE.Color().setHSL(random(), 0.5, 0.6);
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
    tower(x, z, w, h, w * (0.7 + random() * 0.5), turn, tint);
    if (random() > 0.35) tower(x, z, w * 0.66, h + 3 + random() * 7, w * 0.6, turn, tint);
    if (random() > 0.6) tower(x, z, 0.35, h + 13, 0.35, turn, tint);
  }
  const material = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: 'varying vec3 vSpot; varying vec3 vN; varying vec2 vWall; varying vec3 vTint; attribute vec3 color; void main() { vSpot = position; vN = normal; vWall = uv; vTint = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vSpot; varying vec3 vN; varying vec2 vWall; varying vec3 vTint; ${NOISE} ${AIR}
      void main() {
        vec3 wall = mix(vec3(0.012, 0.022, 0.032), vec3(0.03, 0.05, 0.07), max(0.0, dot(vN, sunWay)) + max(0.0, vN.y) * 0.4);
        vec2 grid = vWall * vec2(0.9, 0.62);
        vec2 cell = floor(grid);
        vec2 f = fract(grid);
        vec2 soft = fwidth(grid) * 0.8 + 0.02;
        float pane = smoothstep(0.16 - soft.x, 0.16 + soft.x, f.x) * smoothstep(0.84 + soft.x, 0.84 - soft.x, f.x) * smoothstep(0.25 - soft.y, 0.25 + soft.y, f.y) * smoothstep(0.78 + soft.y, 0.78 - soft.y, f.y);
        float lit = step(0.66, hash(cell + floor(vTint.rg * 40.0)));
        vec3 lamp = mix(vec3(1.0, 0.62, 0.28), vec3(0.55, 0.85, 1.0), step(0.6, hash(cell * 1.7 + 3.0)));
        vec3 c = wall + (abs(vN.y) < 0.5 ? lamp * pane * lit * (0.25 + 0.6 * hash(cell + 9.0)) : vec3(0.0));
        gl_FragColor = vec4(throughAir(c, vSpot), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(shape.build(), material);
}

function desert(half, shared, detail) {
  const rings = Math.round(26 + detail * 22);
  const around = Math.round(96 + detail * 96);
  const position = [];
  const index = [];
  const lattice = Array.from({ length: 64 * 64 }, seeded(913));
  const value = (x, z) => {
    const [i, k] = [Math.floor(x), Math.floor(z)];
    const [f, g] = [x - i, z - k].map((t) => t * t * (3 - 2 * t));
    const read = (a, b) => lattice[((b & 63) << 6) + (a & 63)];
    return (read(i, k) * (1 - f) + read(i + 1, k) * f) * (1 - g) + (read(i, k + 1) * (1 - f) + read(i + 1, k + 1) * f) * g;
  };
  const inner = half + 1;
  for (let r = 0; r <= rings; r += 1) {
    const out = (r / rings) ** 1.7;
    for (let a = 0; a <= around; a += 1) {
      const angle = (a / around) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const square = inner / Math.max(Math.abs(c), Math.abs(s));
      const far = square + (128 - square) * out;
      const [x, z] = [c * far, s * far];
      const dunes = (value(x / 9 + 40, z / 9 + 40) - 0.5) * 1.6 * Math.min(1, out * 9);
      const mesa = Math.max(0, Math.min(1, (value(x / 30 + 9, z / 30 + 9) * 0.75 + value(x / 11 + 3, z / 11 + 3) * 0.25 - 0.5) * 7));
      const ledge = Math.floor(mesa * 3 + value(x / 6, z / 6) * 0.4) / 3 * 0.4 + mesa * 0.6;
      position.push(x, -0.5 + dunes + ledge * (17 + 9 * value(x / 40 + 20, z / 40)) * Math.min(1, Math.max(0, (far - half * 1.7) / 24)), z);
      if (r < rings && a < around) {
        const i = r * (around + 1) + a;
        index.push(i, i + 1, i + around + 1, i + 1, i + around + 2, i + around + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  thinAir(material, shared);
  const air = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    air(shader);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${NOISE}\nvoid main() {`).replace('#include <map_fragment>', `
      vec3 rockN = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
      float steep = smoothstep(0.86, 0.6, abs(rockN.y));
      float layer = value(vec2(vSpot.y * 1.9 + value(vSpot.xz * 0.12) * 2.0, 1.0));
      vec3 sand = mix(vec3(0.5, 0.25, 0.14), vec3(0.62, 0.34, 0.2), cloudy(vSpot.xz * 0.35));
      sand *= 0.88 + 0.12 * sin(dot(vSpot.xz, vec2(1.6, 0.9)) * 2.2 + value(vSpot.xz * 0.6) * 5.0);
      vec3 rock = mix(vec3(0.34, 0.12, 0.09), vec3(0.6, 0.27, 0.16), layer) * (0.7 + 0.5 * value(vec2(vSpot.x + vSpot.z, vSpot.y * 0.4) * 1.4));
      diffuseColor.rgb = mix(sand, rock, steep);`);
  };
  material.customProgramCacheKey = () => 'desert';
  return new THREE.Mesh(geometry, material);
}

const WAVES = [[0.8, 0.6, 15, 0.13], [-0.45, 0.89, 9, 0.08], [0.98, -0.2, 5.2, 0.045]];
export function waveAt(x, z, time) {
  let y = 0;
  for (const [dx, dz, long, high] of WAVES) y += Math.sin(((dx * x + dz * z) * Math.PI * 2) / long + time * Math.sqrt((9.8 * Math.PI * 2) / long) * 0.55) * high;
  return y;
}
const SEA = -1.7;

function ocean(half, shared, steps) {
  const geometry = new THREE.PlaneGeometry(260, 260, steps, steps);
  geometry.rotateX(-Math.PI / 2);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const [x, z] = [position.getX(i) / 130, position.getZ(i) / 130];
    position.setX(i, Math.sign(x) * (0.25 * Math.abs(x) + 0.75 * x * x) * 130);
    position.setZ(i, Math.sign(z) * (0.25 * Math.abs(z) + 0.75 * z * z) * 130);
  }
  const packed = surface('slab', 256, 4).normal;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared, time: { value: 0 }, dock: { value: half + 1.2 }, ripples: { value: packed }, moonlight: { value: new THREE.Color(0.75, 0.95, 1.15) } },
    vertexShader: `uniform float time; varying vec3 vSpot; varying vec3 vN;
      void main() {
        vec3 p = position; vec2 at = position.xz; vec2 slope = vec2(0.0);
        ${WAVES.map(([dx, dz, long, high]) => { const k = ((Math.PI * 2) / long).toFixed(4); const pace = (Math.sqrt((9.8 * Math.PI * 2) / long) * 0.55).toFixed(4); return `{ vec2 d = vec2(${dx.toFixed(3)}, ${dz.toFixed(3)}); float f = dot(d, at) * ${k} + time * ${pace}; p.y += sin(f) * ${high.toFixed(3)}; p.xz += d * cos(f) * ${(high * 0.7).toFixed(4)}; slope += d * cos(f) * ${(high * (Math.PI * 2) / long).toFixed(5)}; }`; }).join('\n')}
        vN = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec4 w = modelMatrix * vec4(p, 1.0); vSpot = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float time; uniform float dock; uniform sampler2D skyMap; uniform sampler2D ripples; uniform sampler2D bakedLight; uniform float bakedSize; uniform vec3 moonlight; uniform sampler2D mirrorMap; uniform mat4 mirrorMatrix; uniform float mirrorOn; varying vec3 vSpot; varying vec3 vN; ${NOISE} ${AIR}
      vec3 skyAt(vec3 d, float blur) { return textureLod(skyMap, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), blur).rgb; }
      float chop(vec2 p) { return value(p * 1.3 + time * vec2(0.5, 0.3)) + 0.6 * value(p * 2.9 - time * vec2(0.4, 0.7)) + 0.35 * value(p * 6.1 + time * vec2(-0.9, 0.6)); }
      void main() {
        vec3 view = cameraPosition - vSpot; float far = length(view); view /= far;
        float calm = 1.0 / (1.0 + far * 0.035);
        vec2 p = vSpot.xz; float e = 0.09; float c0 = chop(p);
        vec2 small = vec2(chop(p + vec2(e, 0.0)) - c0, chop(p + vec2(0.0, e)) - c0) / e * 0.16 * calm;
        vec3 n = normalize(vN + vec3(-small.x, 0.0, -small.y));
        float facing = max(0.0, dot(n, view));
        float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        vec3 bounce = reflect(-view, n); bounce.y = abs(bounce.y) + 0.015;
        vec2 off = abs(p) - dock; float edge = max(off.x, off.y);
        float shallow = exp(-max(0.0, edge) * 0.16);
        vec3 body = mix(vec3(0.003, 0.018, 0.028), vec3(0.012, 0.085, 0.09), shallow) + vec3(0.0, 0.05, 0.045) * max(0.0, vSpot.y + 1.7) * 1.4;
        vec3 seen = skyAt(bounce, 2.0);
        if (mirrorOn > 0.0) { vec3 flat_ = cameraPosition + (vSpot - cameraPosition) * cameraPosition.y / max(0.1, cameraPosition.y - vSpot.y); vec4 m = mirrorMatrix * vec4(flat_, 1.0); vec2 at = m.xy / m.w + vec2(small.x, small.y + n.z * 0.25) * 0.11; seen = mix(seen, min(textureLod(mirrorMap, at, 1.6 + calm).rgb, vec3(8.0)), smoothstep(-0.02, 0.05, at.x) * smoothstep(1.02, 0.95, at.x) * 0.92); }
        vec3 c = mix(body, seen, fresnel);
        vec2 lampAt = clamp(p, -dock + 3.0, dock - 3.0) / bakedSize + 0.5;
        vec3 lamps = texture2D(bakedLight, lampAt + small * 0.12).rgb;
        c += lamps * lamps * shallow * (0.25 + fresnel) * 1.4;
        c += moonlight * pow(max(0.0, dot(bounce, sunWay)), 180.0) * 0.55;
        float lap = edge + sin(time * 0.8 + value(p * 0.5) * 6.0) * 0.18;
        float foam = smoothstep(0.75, 0.0, lap) * smoothstep(0.35, 0.75, value(p * 3.4 + time * 0.22) * 0.6 + value(p * 9.0 - time * 0.3) * 0.5);
        foam += smoothstep(0.17, 0.27, vSpot.y + 1.7) * smoothstep(0.6, 0.85, value(p * 2.6 + time * 0.15)) * 0.35 * calm;
        c = mix(c, vec3(0.32, 0.44, 0.46), clamp(foam, 0.0, 1.0) * 0.6);
        gl_FragColor = vec4(throughAir(c, vSpot), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = SEA;
  mesh.layers.set(1);
  return mesh;
}

function palms(half, shared, random, detail) {
  const shape = new Shape();
  const amount = Math.round(16 + detail * 10);
  const swayed = [];
  for (let i = 0; i < amount; i += 1) {
    const a = (i / amount) * Math.PI * 2 + random() * 0.2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const far = (half + 1) / Math.max(Math.abs(c), Math.abs(s)) + 2.4 + random() * 5;
    const [x, z, high, lean, turn] = [c * far, s * far, 6 + random() * 3.4, (random() - 0.5) * 1.8, random() * 7];
    let start = shape.position.length / 3;
    const trunk = new THREE.CylinderGeometry(0.13, 0.24, high, 7, 6);
    const p = trunk.attributes.position;
    for (let k = 0; k < p.count; k += 1) {
      const up = p.getY(k) / high + 0.5;
      const ring = 1 + 0.12 * Math.sin(up * 60);
      p.setXYZ(k, p.getX(k) * ring + lean * up * up, p.getY(k) + high / 2 - 0.7, p.getZ(k) * ring);
    }
    shape.add(trunk, matrix(x, 0, z, 1, 1, 1, turn), 0x6b4a34);
    for (let k = start; k < shape.position.length / 3; k += 1) swayed.push(((shape.position[k * 3 + 1] / high) ** 2) * 0.12, a);
    for (let f = 0; f < 17; f += 1) {
      start = shape.position.length / 3;
      const old = f > 11;
      const leaf = new THREE.PlaneGeometry(2.7, 0.8, 7, 2);
      const q = leaf.attributes.position;
      const [droop, rise] = old ? [1.9 + random() * 0.5, 0.02] : [0.9 + random() * 0.9, 0.35 + random() * 0.6];
      for (let k = 0; k < q.count; k += 1) {
        const t = (k % 8) / 7;
        const side = (Math.floor(k / 8) - 1) * 0.42 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.7;
        q.setXYZ(k, t * 2.9, rise * t * 1.6 - droop * t * t * 1.5 - Math.abs(side) * 0.55, side);
      }
      leaf.computeVertexNormals();
      const top = new THREE.Vector3(lean, high - 0.72, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
      shape.add(leaf, matrix(x + top.x, top.y, z + top.z, 1, 1, 1, (f / (old ? 5 : 12)) * Math.PI * 2 + random() * 0.4), new THREE.Color().setHSL(old ? 0.12 : 0.23 + random() * 0.05, 0.4, 0.2 + random() * 0.08), 1, 2);
      for (let k = 0; k < q.count; k += 1) swayed.push(0.12 + ((k % 8) / 7) * 0.3, a + f);
    }
  }
  const geometry = shape.build();
  geometry.setAttribute('sway', new THREE.Float32BufferAttribute(swayed, 2));
  return breeze(geometry, shared, 'palm');
}

function breeze(geometry, shared, key) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  thinAir(material, shared);
  const air = material.onBeforeCompile;
  const time = { value: 0 };
  material.onBeforeCompile = (shader) => {
    air(shader);
    shader.uniforms.time = time;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeaf;\nvarying vec2 vBlade;').replace('#include <map_fragment>', 'if (vLeaf > 1.5 && vLeaf < 2.5) { float off = abs(vBlade.y - 0.5) * 2.0; float cut = fract(vBlade.x * 24.0 - off * 2.6); if (off > 0.09 && cut > mix(0.86, 0.42, off)) discard; diffuseColor.rgb *= 0.75 + 0.5 * cut + 0.35 * smoothstep(0.1, 0.0, off); }\nif (vLeaf > 2.5 && vLeaf < 3.5) { vec2 p = vec2((vBlade.x - 0.5) * 1.5, (vBlade.y - 0.5) * 2.3); vec3 cloth = diffuseColor.rgb * 0.62; vec3 ink = vec3(0.045, 0.03, 0.06); float soft = max(0.004, fwidth(p.x)); float hem = min(0.75 - abs(p.x), 1.15 - abs(p.y)); vec3 c = mix(ink, cloth, smoothstep(0.05 - soft, 0.05 + soft, hem)); c = mix(cloth * 1.25, c, smoothstep(0.0, soft, abs(hem - 0.085) - 0.012)); float ring = abs(length(p - vec2(0.0, 0.22)) - 0.4) - 0.045; float up = p.y - 0.22 + abs(p.x) * 0.9; float arrow = min(abs(up - 0.13), abs(up + 0.1)) - 0.05; arrow = max(arrow, length(p - vec2(0.0, 0.22)) - 0.33); float mark = min(ring, arrow); mark = min(mark, max(abs(p.y + 0.55) - 0.035, abs(p.x) - 0.42)); mark = min(mark, max(abs(p.y + 0.7) - 0.02, abs(p.x) - 0.28)); c = mix(ink, c, smoothstep(-soft, soft, mark)); float weave = 0.93 + 0.07 * sin(vBlade.x * 520.0) * sin(vBlade.y * 800.0) * smoothstep(0.01, 0.002, soft); c *= weave * (0.86 + 0.14 * sin(vBlade.x * 17.0 + vBlade.y * 2.5)) * (0.72 + 0.28 * vBlade.y); diffuseColor.rgb = c; }').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * airGlow * (0.25 + 2.2 * pow(max(0.0, dot(normalize(vSpot - cameraPosition), sunWay)), 3.0));');
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;\nattribute vec2 sway;\nattribute float lift;\nvarying float vLeaf;\nvarying vec2 vBlade;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeaf = lift;
      vBlade = uv;
      float gust = 0.6 + 0.4 * sin(time * 0.5 + position.x * 0.05);
      transformed += vec3(sin(time * 1.7 + sway.y * 3.0), 0.45 * sin(time * 2.9 + sway.y * 5.0), cos(time * 1.4 + sway.y * 2.0)) * sway.x * gust;`);
  };
  material.customProgramCacheKey = () => key;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.time = time;
  return mesh;
}

function banners(half, shared) {
  const shape = new Shape();
  const swayed = [];
  const colors = [0xd8ff3e, 0xff5a47, 0x3aa8e8, 0xff6fb5];
  const cloth = new THREE.PlaneGeometry(1.5, 2.3, 6, 8);
  let n = 0;
  for (const side of [0, 1, 2, 3]) {
    for (const along of [-0.7, -0.35, 0.35, 0.7]) {
      const m = new THREE.Matrix4().makeRotationY((side * Math.PI) / 2).multiply(matrix(along * half, 2.02, -half + 0.12));
      shape.add(cloth, m, colors[n % 4], 0.85, 3);
      const { uv } = cloth.attributes;
      for (let k = 0; k < uv.count; k += 1) swayed.push((1 - uv.getY(k)) ** 1.4 * 0.09, n + uv.getX(k) * 0.8 + (1 - uv.getY(k)) * 0.9);
      n += 1;
    }
  }
  const geometry = shape.build();
  geometry.setAttribute('sway', new THREE.Float32BufferAttribute(swayed, 2));
  return breeze(geometry, shared, 'palm');
}

function undergrowth(map, shared, random, detail) {
  const grass = new Shape();
  const swayed = [];
  const rocks = new Shape();
  const spots = [];
  for (const b of map.boxes) {
    if (b.y > 0.1) continue;
    for (let i = 0; i < 1.6 * detail; i += 1) {
      const side = random() > 0.5;
      const [s, t] = [random() > 0.5 ? 1 : -1, random() * 2 - 1];
      spots.push(side ? [b.x + s * (b.w / 2 + 0.08), b.z + (t * b.d) / 2] : [b.x + (t * b.w) / 2, b.z + s * (b.d / 2 + 0.08)]);
    }
  }
  for (let i = 0; i < 46 * detail; i += 1) {
    const [s, t] = [random() > 0.5 ? 1 : -1, (random() * 2 - 1) * map.half];
    spots.push(random() > 0.5 ? [s * (map.half - 0.12), t] : [t, s * (map.half - 0.12)]);
  }
  const clear = [...map.pads, ...map.cells, ...map.pickups];
  const free = ([x, z]) => Math.abs(x) < map.half && Math.abs(z) < map.half && !clear.some((q) => Math.hypot(q.x - x, q.z - z) < 1.4) && !map.boxes.some((b) => b.y < 0.1 && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);
  const tuft = (x, z, y, big) => {
    const tone = new THREE.Color().setHSL(0.13 + random() * 0.08, 0.42, 0.24 + random() * 0.12);
    for (let k = 0; k < 7 + big * 6; k += 1) {
      const [a, h, lean] = [random() * 7, (0.12 + random() * 0.17) * (0.7 + big), 0.05 + random() * 0.12];
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const base = [x + dx * random() * 0.07, z + dz * random() * 0.07];
      grass.tint.copy(tone).multiplyScalar(0.55);
      const ids = [-1, 1].map((s) => grass.point(base[0] - dz * s * 0.009, y, base[1] + dx * s * 0.009, 0, 1, 0, 0, 0));
      grass.tint.copy(tone);
      const mid = [-1, 1].map((s) => grass.point(base[0] + dx * lean * 0.4 - dz * s * 0.007, y + h * 0.6, base[1] + dz * lean * 0.4 + dx * s * 0.007, 0, 1, 0, 0, 0.6));
      grass.tint.copy(tone).multiplyScalar(1.35);
      const tip = grass.point(base[0] + dx * lean, y + h, base[1] + dz * lean, 0, 1, 0, 0, 1);
      grass.index.push(ids[0], ids[1], mid[0], ids[1], mid[1], mid[0], mid[0], mid[1], tip);
      swayed.push(0, a, 0, a, 0.02, a, 0.02, a, 0.05, a);
    }
  };
  const stone = (x, z, y, size) => {
    const lump = new THREE.IcosahedronGeometry(1, 1);
    const p = lump.attributes.position;
    const [i1, i2] = [random() * 9, random() * 9];
    for (let k = 0; k < p.count; k += 1) {
      const s = 0.82 + 0.2 * Math.sin(p.getX(k) * 3.1 + i1) * Math.cos(p.getZ(k) * 2.7 + i2) + 0.1 * Math.sin(p.getY(k) * 6 + i1);
      p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * 0.66, p.getZ(k) * s);
    }
    lump.computeVertexNormals();
    rocks.add(lump, matrix(x, y + size * 0.16, z, size, size, size * (0.7 + random() * 0.5), random() * 7), new THREE.Color().setHSL(0.045 + random() * 0.03, 0.3, 0.3 + random() * 0.14));
  };
  spots.filter(free).forEach(([x, z]) => (random() > 0.3 ? tuft(x, z, 0, random() * 0.7) : stone(x, z, 0, 0.04 + random() * 0.07)));
  for (let i = 0; i < 70 * detail; i += 1) {
    const a = random() * 7;
    const far = (map.half + 1) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) + 2 + random() ** 1.6 * 34;
    if (random() > 0.35) stone(Math.cos(a) * far, Math.sin(a) * far, -0.6, 0.4 + random() ** 2 * 2.8);
  }
  const blades = grass.build();
  blades.setAttribute('sway', new THREE.Float32BufferAttribute(swayed, 2));
  const plants = breeze(blades, shared, 'palm');
  plants.receiveShadow = true;
  const rubble = new THREE.Mesh(rocks.build(), thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), shared));
  rubble.castShadow = rubble.receiveShadow = true;
  return [plants, rubble];
}

export class Glows {
  constructor(count, shared) {
    this.geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['tint', 3], ['size', 1]]) this.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
    this.material = new THREE.ShaderMaterial({
      uniforms: { ...shared, tall: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute vec3 tint; attribute float size; uniform float tall; varying vec3 vTint; void main() { vTint = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = size > 0.0 ? min(300.0, size * tall * projectionMatrix[1][1] * 0.5 / max(0.1, -p.z)) : 0.0; vTint *= smoothstep(130.0, 40.0, -p.z) * smoothstep(0.3, 2.2, -p.z); }',
      fragmentShader: 'varying vec3 vTint; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d); gl_FragColor = vec4(vTint * (a * a * 0.55 + pow(a, 7.0)), 1.0); }',
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    this.used = 0;
  }

  add(x, y, z, color, size, power = 1) {
    const i = this.used;
    this.used += 1;
    this.set(i, x, y, z, size);
    const c = rgb(color).multiplyScalar(power);
    this.geometry.attributes.tint.setXYZ(i, c.r, c.g, c.b);
    return i;
  }

  set(i, x, y, z, size) {
    this.geometry.attributes.position.setXYZ(i, x, y, z);
    this.geometry.attributes.size.setX(i, size);
    this.geometry.attributes.position.needsUpdate = this.geometry.attributes.size.needsUpdate = true;
  }
}

class Flock {
  constructor(geometry, material, count) {
    this.mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    this.mesh.count = count;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.at = new THREE.Object3D();
  }

  set(i, x, y, z, scale, turn = 0, lean = 0, roll = 0) {
    this.at.position.set(x, y, z);
    this.at.rotation.set(lean, turn, roll, 'YXZ');
    if (typeof scale === 'number') this.at.scale.setScalar(scale);
    else this.at.scale.set(...scale);
    this.at.updateMatrix();
    this.mesh.setMatrixAt(i, this.at.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const neon = (power = 1.7) => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(power, power, power) });
const additive = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...extra });

function chevrons() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  for (const y of [40, 104]) {
    ctx.beginPath();
    ctx.moveTo(26, y + 14);
    ctx.lineTo(64, y - 20);
    ctx.lineTo(102, y + 14);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(2, 0, 4, 128);
  ctx.fillRect(122, 0, 4, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

export function buildArena(map, renderer, preset) {
  const theme = THEMES[map.id];
  const { half } = map;
  const random = seeded(11);
  const group = new THREE.Group();
  const sunWay = new THREE.Vector3(...theme.sun).normalize();
  const sky = makeSky(renderer, map.id, theme, Math.min(preset.sky, renderer.capabilities.maxTextureSize), sunWay);
  const harbor = map.id === 'harbor';
  const frost = map.id === 'frost';

  const lamps = harbor
    ? [-0.72, -0.24, 0.24, 0.72].flatMap((p) => [[p * half, -half - 0.35, 0], [p * half, half + 0.35, Math.PI], [-half - 0.35, p * half, Math.PI / 2], [half + 0.35, p * half, -Math.PI / 2]])
    : [];
  const spots = [
    ...map.pads.map((p) => [p.x, p.z, 4.2, 0xffa020, 0.8]),
    ...(frost ? winterSpots() : []),
    ...map.cells.filter((c) => c.y > -1).map((c) => [c.x, c.z, 3.2, 0xff7a30, 0.42]),
    ...map.warps.map((w) => [w.x, w.z, 5, w.x ? 0x4fbcff : 0xff4fa5, 0.9]),
    ...map.pickups.filter((p) => p.y > -1).map((p) => [p.x, p.z, 3, { heal: 0x4dff90, charge: 0xffc820, shield: 0x3aa8ff, mega: 0xff4fa5 }[p.kind], 0.5]),
    ...lamps.map(([x, z, turn]) => [x + Math.sin(turn) * 2, z + Math.cos(turn) * 2, 9.5, 0xffb872, 0.85]),
  ];
  const baked = bakeFloor(map, theme, spots);
  const shared = {
    mirrorMap: { value: null }, mirrorMatrix: { value: new THREE.Matrix4() }, mirrorOn: { value: 0 }, rainNow: { value: 0 }, snowNow: { value: 0 }, mirrorY: { value: 0 }, airTime: { value: 0 },
    bakedLight: { value: baked.light }, bakedShade: { value: baked.shade }, bakedSize: { value: baked.wide }, skyMap: { value: sky.map }, sunWay: { value: sunWay },
    rooms: { value: [0, 1, 2, 3].map((i) => { const [x0, x1, z0, z1] = map.rooms?.[i] ?? [900, 900, 900, 900]; return new THREE.Vector4((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2); }) }, roomTop: { value: [3.7, 3.5, 4.7, 3.1] },
    airColor: { value: new THREE.Vector3(...theme.air) }, airGlow: { value: new THREE.Vector3(...theme.airGlow) }, airShape: { value: new THREE.Vector3(...theme.airShape) },
  };

  const dome = new THREE.Mesh(new THREE.SphereGeometry(150, 40, 24), new THREE.ShaderMaterial({
    uniforms: { skyMap: shared.skyMap, airTime: shared.airTime, dance: { value: harbor ? 1 : 0 } }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vWay; uniform sampler2D skyMap; uniform float airTime; uniform float dance; ${NOISE} void main() { vec3 d = normalize(vWay); float a = atan(d.z, d.x); vec2 at = vec2(a * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); float high = dance * smoothstep(0.06, 0.25, d.y); vec2 round_ = vec2(cos(a), sin(a)); vec3 c = textureLod(skyMap, at + high * vec2(0.004 * sin(d.y * 9.0 + airTime * 0.13), 0.012 * (value(round_ * 3.0 + airTime * 0.05) - 0.5)), 0.0).rgb; float green = max(0.0, c.g - max(c.r, c.b * 0.7)); c *= 1.0 + high * smoothstep(0.02, 0.2, green) * (value(round_ * 7.0 + vec2(airTime * 0.16, d.y * 2.0)) - 0.42) * 1.1; gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  dome.renderOrder = -2;
  const heavens = new THREE.Group().add(dome);
  group.add(heavens);

  const material = (name, options = {}) => {
    const { color, normal, packed } = surface(name, preset.texture, preset.anisotropy);
    const m = new THREE.MeshStandardMaterial({ map: color, normalMap: normal, roughnessMap: packed, metalnessMap: packed, roughness: 1, metalness: 1, vertexColors: true, ...options });
    return dress(m, shared, { deep: { block: 0.075, crate: 0.05, container: 0.05 }[name] ?? 0, steps: preset.deep, cold: theme.cold ?? 0 });
  };
  const makeFloor = () => {
  const floorShape = new Shape();
  floorShape.tint.set(theme.floor.tint);
  const corner = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, z]) => floorShape.point(x * (half + 1), 0, z * (half + 1), 0, 1, 0, (x * (half + 1)) / theme.floor.tile, (z * (half + 1)) / theme.floor.tile));
  floorShape.index.push(corner[0], corner[1], corner[2], corner[0], corner[2], corner[3]);
  const floorSkin = surface(theme.floor.surface, preset.texture, preset.anisotropy);
  const floor = new THREE.Mesh(floorShape.build(), dress(new THREE.MeshStandardMaterial({ map: floorSkin.color, normalMap: floorSkin.normal, roughnessMap: floorSkin.packed, metalness: 0, roughness: theme.floor.rough, vertexColors: true }), shared, { ground: true, wet: theme.wet, deep: 0.045, steps: preset.deep }));
  floor.receiveShadow = true;
  floor.layers.set(1);
  group.add(floor);
  };
  if (!frost) makeFloor();

  const shapes = {};
  const put = (name, options) => (shapes[name] ??= new Shape()).box(options);
  const strips = new Shape();
  const trace = (b, color, power = 1) => {
    const y = b.y + b.h - 0.1;
    const t = 0.035;
    for (const s of [-1, 1]) {
      strips.box({ x: b.x, y, z: b.z + s * (b.d / 2), w: b.w - 0.08, h: 0.035, d: t, bevel: 0.004, tint: color, power });
      strips.box({ x: b.x + s * (b.w / 2), y, z: b.z, w: t, h: 0.035, d: b.d - 0.08, bevel: 0.004, tint: color, power });
    }
  };
  for (const b of map.boxes) {
    if (!theme.kinds[b.kind]) continue;
    const [name, tint, edge] = theme.kinds[b.kind];
    const shift = new THREE.Color(tint).offsetHSL((random() - 0.5) * 0.015, (random() - 0.5) * 0.08, (random() - 0.5) * 0.05);
    const sunk = frost && ['vault', 'concrete'].includes(b.kind) && b.y + b.h < 0.05 ? 0.14 : 0;
    put(name, { ...b, h: b.h - sunk, bevel: name === 'block' ? 0.05 : name === 'crate' ? 0.025 : 0.04, tint: shift, uv: name === 'crate' ? 'face' : name === 'container' ? 'container' : 'world', tile: name === 'block' ? 2.4 : 2 });
    if (edge) trace(b, edge);
    if (name === 'container') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('panel', { x: b.x + sx * (b.w / 2 - 0.05), z: b.z + sz * (b.d / 2 - 0.05), y: b.y, w: 0.13, h: b.h + 0.012, d: 0.13, bevel: 0.015, tint: shift.clone().multiplyScalar(0.6) });
      const long = b.w > b.d;
      for (const k of [-0.3, 0.3, -0.75, 0.75]) put('panel', { x: b.x + (long ? b.w / 2 + 0.01 : k), z: b.z + (long ? k : b.d / 2 + 0.01), y: b.y + 0.12, w: long ? 0.045 : 0.04, h: b.h - 0.24, d: long ? 0.04 : 0.045, bevel: 0.01, tint: 0xb9c2c6 });
    }
    if (name === 'panel' && b.kind === 'pillar') for (const y of [0, b.h - 0.22]) put('panel', { x: b.x, z: b.z, y: b.y + y, w: b.w + 0.1, h: 0.2, d: b.d + 0.1, bevel: 0.03, tint: 0x4d4a55 });
    if (b.kind === 'bridge') {
      for (let k = -3; k <= 3; k += 1) put('panel', { x: b.x + k * (b.w / 7), z: b.z, y: b.y - 0.16, w: 0.16, h: 0.18, d: b.d - 0.1, bevel: 0.02, tint: 0x4c5a62 });
    }
  }

  if (harbor) {
    for (const s of [-1, 1]) {
      const [long, off] = [half * 2 + 2.4, s * (half + 0.55)];
      put('block', { x: 0, z: off, y: -2.6, w: long, h: 3.35, d: 0.7, tint: theme.rim, tile: 2.4, bevel: 0.05 });
      put('block', { x: off, z: 0, y: -2.6, w: 0.7, h: 3.35, d: long, tint: theme.rim, tile: 2.4, bevel: 0.05 });
      for (const y of [0.98, 1.22]) {
        put('panel', { x: 0, z: off, y, w: long, h: 0.05, d: 0.05, bevel: 0.012, tint: 0xd8c25a });
        put('panel', { x: off, z: 0, y, w: 0.05, h: 0.05, d: long, bevel: 0.012, tint: 0xd8c25a });
      }
      for (let p = -half; p <= half; p += 3) {
        put('panel', { x: p, z: off, y: 0.7, w: 0.07, h: 0.58, d: 0.07, bevel: 0.012, tint: 0xd8c25a });
        put('panel', { x: off, z: p, y: 0.7, w: 0.07, h: 0.58, d: 0.07, bevel: 0.012, tint: 0xd8c25a });
      }
      strips.box({ x: 0, z: s * (half + 0.19), y: 0.6, w: half * 2, h: 0.04, d: 0.03, bevel: 0.004, tint: 0x5dffa0, power: 0.7 });
      strips.box({ x: s * (half + 0.19), z: 0, y: 0.6, w: 0.03, h: 0.04, d: half * 2, bevel: 0.004, tint: 0x5dffa0, power: 0.7 });
    }
    for (const [x, z, turn] of lamps) {
      const [ix, iz] = [Math.sin(turn), Math.cos(turn)];
      put('panel', { x, z, y: 0.7, w: 0.14, h: 4.9, d: 0.14, bevel: 0.03, tint: 0x4d5a62 });
      put('panel', { x: x + ix * 0.75, z: z + iz * 0.75, y: 5.5, w: 0.1 + Math.abs(ix) * 1.5, h: 0.09, d: 0.1 + Math.abs(iz) * 1.5, bevel: 0.02, tint: 0x4d5a62 });
      put('panel', { x: x + ix * 1.5, z: z + iz * 1.5, y: 5.4, w: 0.36, h: 0.12, d: 0.36, bevel: 0.03, tint: 0x3a444a });
      strips.box({ x: x + ix * 1.5, z: z + iz * 1.5, y: 5.37, w: 0.28, h: 0.035, d: 0.28, bevel: 0.005, tint: 0xffc890, power: 2 });
    }
    const crane = (x, z, turn) => {
      const place = (px, y, pz, w, h, d, tint = 0xd8452e) => {
        const c = Math.cos(turn), s = Math.sin(turn);
        put('panel', { x: x + px * c + pz * s, z: z - px * s + pz * c, y, w, h, d, turn, bevel: 0.05, tint });
      };
      place(0, -3, 0, 12, 3.4, 9, 0x6b747a);
      for (const a of [-1, 1]) for (const b of [-1, 1]) place(a * 4, 0.4, b * 2.6, 0.7, 15, 0.7);
      for (const b of [-1, 1]) { place(0, 5.4, b * 2.6, 8, 0.5, 0.5); place(0, 15.2, b * 2.6, 24, 0.8, 0.6); }
      for (const a of [-1, 1]) { place(a * 4, 5.4, 0, 0.5, 0.5, 5.4); place(a * 4, 15, 0, 0.6, 0.6, 5.4); place(a * 1.6, 16, 0, 0.5, 6, 0.5); }
      place(0, 21.6, 0, 4, 0.5, 0.7);
      place(-6.5, 13.4, 0, 2.2, 1.9, 2.4, 0xe8e0d0);
      place(-9, 8.6, 0, 0.12, 6.6, 0.12, 0x2c3338);
      place(-9, 7.1, 0, 2.4, 1.5, 5.8, 0x2f86c9);
    };
    crane(-14, half + 9, 0);
    crane(half + 9, 14, Math.PI / 2);
    const [sx, sz] = [6, -half - 19];
    const hull = new Shape();
    hull.tint.set(0x7c2a26);
    const line = [[-26, 0], [-25, 3.4], [16, 4.4], [27, 0], [16, -4.4], [-25, -3.4]];
    const low = line.map(([x, z]) => [x * 0.93, z * 0.82]);
    line.forEach((p, i) => {
      const q = line[(i + 1) % 6];
      const [a, b] = [low[i], low[(i + 1) % 6]];
      const n = new THREE.Vector3(-(q[1] - p[1]), 0.1, q[0] - p[0]).normalize();
      if (n.x * (p[0] + q[0]) + n.z * (p[1] + q[1]) < 0) n.set(-n.x, n.y, -n.z);
      const ids = [[a, -2.4], [b, -2.4], [q, 3.6], [p, 3.6]].map(([v, y], k) => hull.point(v[0] + sx, y, v[1] + sz, n.x, n.y, n.z, v[0] / 4, y / 4, 9));
      hull.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3], ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
    });
    shapes.hull = hull;
    put('panel', { x: sx - 4, z: sz, y: 2.7, w: 40, h: 0.5, d: 6.6, tint: 0x5a4a46 });
    put('panel', { x: sx - 21, z: sz, y: 3.2, w: 5, h: 8, d: 6, tint: 0xe6e2d8 });
    put('panel', { x: sx - 20.6, z: sz, y: 11.2, w: 6, h: 1.8, d: 8, tint: 0xe6e2d8 });
    strips.box({ x: sx - 17.6, z: sz, y: 11.8, w: 0.1, h: 0.7, d: 7.4, tint: 0xffd9a0, power: 1.1 });
    const paints = [0x7fae2a, 0xd0528f, 0xe0702c, 0x2f86c9, 0xb9b2a4];
    for (let i = 0; i < 5; i += 1) for (let k = -1; k <= 1; k += 1) for (let y = 0; y < 1 + Math.floor(random() * 3); y += 1) put('container', { x: sx - 14 + i * 6.3, z: sz + k * 2.2, y: 3.2 + y * 2.4, w: 6, h: 2.35, d: 2.1, tint: paints[Math.floor(random() * 5)], uv: 'container' });
  } else if (!frost) {
    for (const s of [-1, 1]) {
      const [long, off] = [half * 2 + 2, s * (half + 0.5)];
      put('block', { x: 0, z: off, y: -1, w: long, h: 4.4, d: 1, tint: theme.rim, tile: 2.4, bevel: 0.06 });
      put('block', { x: off, z: 0, y: -1, w: 1, h: 4.4, d: half * 2, tint: theme.rim, tile: 2.4, bevel: 0.06 });
      put('panel', { x: 0, z: off, y: 3.4, w: long + 0.2, h: 0.18, d: 1.2, tint: 0x75606c });
      put('panel', { x: off, z: 0, y: 3.4, w: 1.2, h: 0.18, d: half * 2 + 0.2, tint: 0x75606c });
      for (const along of [-0.7, -0.35, 0.35, 0.7]) {
        put('panel', { x: along * half, z: s * (half - 0.11), y: 3.15, w: 1.7, h: 0.05, d: 0.05, bevel: 0.012, tint: 0xcaa86a });
        put('panel', { x: s * (half - 0.11), z: along * half, y: 3.15, w: 0.05, h: 0.05, d: 1.7, bevel: 0.012, tint: 0xcaa86a });
      }
      strips.box({ x: 0, z: s * (half - 0.01), y: 0.35, w: half * 2, h: 0.045, d: 0.03, bevel: 0.004, tint: 0xff5a47, power: 1 });
      strips.box({ x: s * (half - 0.01), z: 0, y: 0.35, w: 0.03, h: 0.045, d: half * 2, bevel: 0.004, tint: 0xff5a47, power: 1 });
      for (const p of [-1, -0.5, 0, 0.5, 1]) {
        put('block', { x: p * half * 0.98, z: s * (half + 0.3), y: 0, w: 0.9, h: 3.8, d: 0.9, tint: 0xa3786a, tile: 2.4, bevel: 0.07 });
        if (Math.abs(p) < 1) put('block', { x: s * (half + 0.3), z: p * half * 0.98, y: 0, w: 0.9, h: 3.8, d: 0.9, tint: 0xa3786a, tile: 2.4, bevel: 0.07 });
      }
    }
  }

  const moving = [];
  const glows = new Glows(map.cells.length + map.pickups.length + map.warps.length + map.pads.length + lamps.length + 60, shared);
  group.add(glows.points);
  const ice = frost ? buildWinter({ map, group, shapes, put, strips, material, shared, preset, random, glows, moving }) : null;

  const skins = {
    block: { metalness: 0, metalnessMap: null, normalScale: new THREE.Vector2(1, 1) },
    hull: null, slab: { metalness: 0, metalnessMap: null }, rock: { metalness: 0, metalnessMap: null }, planks: { metalness: 0, metalnessMap: null },
  };
  for (const [name, shape] of Object.entries(shapes)) {
    const mesh = new THREE.Mesh(shape.build(), material(name === 'hull' ? 'panel' : name, skins[name] ?? {}));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.add(new THREE.Mesh(strips.build(), neon(harbor ? 1.9 : 1.5)));
  group.add(decalMesh(map, map.id, shared));

  if (harbor) {
    group.add(skyline(theme, half, shared, random));
    const sea = ocean(half, shared, preset.waves);
    group.add(sea);
    const buoy = new Shape();
    buoy.add(new THREE.CylinderGeometry(0.7, 0.95, 0.9, 14), matrix(0, 0.1, 0), 0xe0502c).add(new THREE.CylinderGeometry(0.12, 0.42, 1.9, 8), matrix(0, 1.3, 0), 0xe8e0d0).add(new THREE.SphereGeometry(0.2, 10, 8), matrix(0, 2.4, 0), 0xff6a4a, 3);
    const drift = [[half + 13, -9], [-half - 10, 12], [-half - 16, -18], [-12, half + 22], [22, -half - 9]];
    const buoys = new Flock(buoy.build(), thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }), shared), drift.length);
    group.add(buoys.mesh);
    moving.push((time) => {
      sea.material.uniforms.time.value = time;
      drift.forEach(([x, z], i) => {
        const y = waveAt(x, z, time);
        buoys.set(i, x, SEA + y, z, 1, i, (waveAt(x, z + 0.8, time) - y) * -0.9, (waveAt(x + 0.8, z, time) - y) * 0.9);
      });
    });
    if (preset.detail > 0.5) {
      const shaft = new THREE.CylinderGeometry(0.2, 2.6, 5.3, 20, 1, true);
      const beams = new Flock(shaft, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vAt; varying float vSide; void main() { vAt = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z)); vec3 e = normalize(vec3(cameraPosition.x - w.x, 0.0, cameraPosition.z - w.z)); vSide = abs(dot(n, e)); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: 'varying vec2 vAt; varying float vSide; void main() { gl_FragColor = vec4(vec3(1.0, 0.66, 0.36) * vAt.y * vAt.y * vSide * vSide * 0.085, 1.0); }',
      }), lamps.length);
      lamps.forEach(([x, z, turn], i) => beams.set(i, x + Math.sin(turn) * 1.5, 2.7, z + Math.cos(turn) * 1.5, 1));
      beams.mesh.renderOrder = 3;
      group.add(beams.mesh);
    }
  } else if (!frost) {
    const land = desert(half, shared, preset.detail);
    const trees = palms(half, shared, random, preset.detail);
    const flags = banners(half, shared);
    trees.castShadow = true;
    flags.receiveShadow = land.receiveShadow = true;
    const plants = undergrowth(map, shared, random, preset.detail);
    group.add(land, trees, flags, ...plants);
    moving.push((time) => { trees.userData.time.value = flags.userData.time.value = plants[0].userData.time.value = time; });
  }
  if (theme.stars) {
    const at = [];
    for (let i = 0; i < theme.stars; i += 1) {
      const [a, y] = [random() * 7, 0.12 + random() * 0.88];
      const flat = Math.sqrt(1 - y * y);
      at.push(Math.cos(a) * flat * 145, y * 145, Math.sin(a) * flat * 145);
    }
    const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), new THREE.PointsMaterial({ color: 0xcfe4ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.6, depthWrite: false }));
    stars.renderOrder = -1;
    heavens.add(stars);
  }

  lamps.forEach(([x, z, turn]) => glows.add(x + Math.sin(turn) * 1.5, 5.36, z + Math.cos(turn) * 1.5, 0xffb060, 2.6, 0.5));

  const plateShape = new Shape().add(new THREE.CylinderGeometry(0.95, 1.08, 0.07, 36), matrix(0, 0.035, 0), 0x39333f).add(new THREE.CylinderGeometry(0.52, 0.56, 0.05, 28), matrix(0, 0.085, 0), 0x6d6573);
  const plates = new Flock(plateShape.build(), thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.8 }), shared), map.pads.length);
  const discs = new Flock(new THREE.RingGeometry(0.6, 0.86, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa828).multiplyScalar(2.2), toneMapped: false }), map.pads.length);
  const hoops = new Flock(new THREE.TorusGeometry(0.72, 0.022, 6, 40).rotateX(Math.PI / 2), additive(0xffffff, 1), map.pads.length * 3);
  map.pads.forEach((p, i) => {
    const up = frost ? 0.07 : 0;
    plates.set(i, p.x, p.y + up, p.z, 1);
    discs.set(i, p.x, p.y + up + 0.082, p.z, 1);
    glows.add(p.x, p.y + 0.3, p.z, 0xffa020, 2.6, 0.28);
  });
  plates.mesh.receiveShadow = true;
  group.add(plates.mesh, discs.mesh, hoops.mesh);
  const hoopColor = rgb(0xffb02e);
  moving.push((time) => {
    map.pads.forEach((p, i) => {
      for (let k = 0; k < 3; k += 1) {
        const t = (time / 1.1 + k / 3) % 1;
        hoops.set(i * 3 + k, p.x, p.y + 0.1 + t * 1.5, p.z, 1 - t * 0.35);
        hoops.mesh.setColorAt(i * 3 + k, hoopColor.setHex(0xffb02e).multiplyScalar(1.5 * (1 - t)));
      }
    });
    hoops.mesh.instanceColor.needsUpdate = true;
  });

  if (map.warps.length) {
    const frame = new Shape();
    const veil = new Shape();
    for (const w of map.warps) {
      const at = matrix(w.x, 1.25, w.z, 1, 1, 1, w.x ? Math.PI / 2 : 0);
      frame.add(new THREE.TorusGeometry(1.22, 0.13, 10, 48), at, 0x4a545c);
      for (let k = 0; k < 8; k += 1) frame.add(new THREE.BoxGeometry(0.3, 0.2, 0.36), at.clone().multiply(new THREE.Matrix4().makeRotationZ((k * Math.PI) / 4)).multiply(matrix(1.24, 0, 0)), 0x2c343a);
      veil.add(new THREE.CircleGeometry(1.14, 48), at, w.x ? 0x4fbcff : 0xff4fa5);
      glows.add(w.x, 1.25, w.z, w.x ? 0x4fbcff : 0xff4fa5, 4.4, 0.3);
    }
    const frames = new THREE.Mesh(frame.build(), thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.85 }), shared));
    frames.castShadow = true;
    const time = { value: 0 };
    const portal = new THREE.Mesh(veil.build(), new THREE.ShaderMaterial({
      uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute vec3 color; varying vec2 vAt; varying vec3 vTint; void main() { vAt = uv * 2.0 - 1.0; vTint = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float time; varying vec2 vAt; varying vec3 vTint; ${NOISE}
        void main() { float r = length(vAt); float a = atan(vAt.y, vAt.x); float swirl = a + 3.4 / (r + 0.35) - time * 1.5; vec2 p = vec2(cos(swirl), sin(swirl)) * (r + 0.35);
          float n = cloudy(p * 2.6 + time * 0.25); float arms = smoothstep(0.42, 0.8, n); float rim = smoothstep(0.7, 1.0, r);
          gl_FragColor = vec4(vTint * (0.18 + arms * 0.9 + rim * 1.5) + vec3(1.0) * arms * arms * 0.5 * (1.0 - r), 1.0); }`,
    }));
    portal.renderOrder = 2;
    group.add(frames, portal);
    moving.push((now) => { time.value = now; });
  }
  const arrows = chevrons();
  for (const l of map.lanes) {
    const strip = new THREE.PlaneGeometry(l.w, l.d).rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i += 1) strip.attributes.uv.setY(i, strip.attributes.uv.getY(i) * (l.d / 3));
    const mesh = new THREE.Mesh(strip, additive(new THREE.Color(0x3dff90).multiplyScalar(1.3), 0.5, { map: arrows }));
    mesh.position.set(l.x, 0.024, l.z);
    mesh.renderOrder = 2;
    group.add(mesh);
  }
  moving.push((time) => { arrows.offset.y = -(time / 0.7) % 1; });

  const cellBody = new Shape();
  const lid = new THREE.CylinderGeometry(0.33, 0.37, 0.12, 20);
  for (const s of [-1, 1]) cellBody.add(lid, matrix(0, s * 0.38, 0, 1, s, 1), 0xe0622c).add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), matrix(0, s * 0.46, 0), 0x3a3440);
  for (let i = 0; i < 6; i += 1) cellBody.add(new THREE.BoxGeometry(0.045, 0.72, 0.045), matrix(Math.cos(i * 1.047) * 0.31, 0, Math.sin(i * 1.047) * 0.31, 1, 1, 1, -i * 1.047), 0x4a4450);
  const bodies = new Flock(cellBody.build(), thinAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.7 }), shared), map.cells.length);
  const cores = new Flock(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a2a).multiplyScalar(2.6), toneMapped: false }), map.cells.length);
  bodies.mesh.castShadow = false;
  const cells = map.cells.map((c) => ({ visible: true, glow: glows.add(c.x, c.y + 0.9, c.z, 0xff5a1a, 1.7, 0.8) }));
  group.add(bodies.mesh, cores.mesh);

  const kinds = {
    heal: new Shape().add(new THREE.BoxGeometry(0.3, 0.1, 0.1), undefined, 0x6ef2a0).add(new THREE.BoxGeometry(0.1, 0.3, 0.1), undefined, 0x6ef2a0),
    charge: new Shape().add(new THREE.OctahedronGeometry(0.17), matrix(0, 0, 0, 0.8, 1.35, 0.8), 0xffd23e),
    shield: new Shape().add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 6).rotateX(Math.PI / 2), undefined, 0x5ab8ff).add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 6).rotateX(Math.PI / 2), undefined, 0xd8f0ff),
    mega: new Shape().add(new THREE.OctahedronGeometry(0.17), matrix(0, 0, 0, 1, 1.5, 1), 0xff6fb5),
  };
  for (const [kind, shape] of Object.entries(kinds)) shape.add(new THREE.TorusGeometry(0.27, 0.014, 8, 40), undefined, kind === 'heal' ? 0x6ef2a0 : kind === 'charge' ? 0xffd23e : kind === 'shield' ? 0x5ab8ff : 0xff6fb5).add(new THREE.TorusGeometry(0.32, 0.008, 6, 40), matrix(0, 0, 0, 1, 1, 1, 1.2, 0.6), 0xffffff, 0.8);
  const flocks = {};
  for (const [kind, shape] of Object.entries(kinds)) {
    const count = map.pickups.filter((p) => p.kind === kind).length;
    if (!count) continue;
    flocks[kind] = new Flock(shape.build(), neon(1.5), count);
    group.add(flocks[kind].mesh);
  }
  const seen = {};
  const items = map.pickups.map((p) => {
    const i = seen[p.kind] ?? 0;
    seen[p.kind] = i + 1;
    return { visible: true, i, glow: glows.add(p.x, p.y + 0.8, p.z, { heal: 0x4dff90, charge: 0xffc820, shield: 0x3aa8ff, mega: 0xff4fa5 }[p.kind], p.kind === 'mega' ? 4 : 2, 0.55) };
  });
  moving.push((time) => {
    cells.forEach((cell, i) => {
      const c = map.cells[i];
      const y = c.y + 0.9 + Math.sin(time * 2.4 + i) * 0.06;
      bodies.set(i, c.x, y, c.z, cell.visible ? 1 : 0, time * 1.2 + i);
      cores.set(i, c.x, y, c.z, cell.visible ? 1 + Math.sin(time * 6 + i) * 0.14 : 0, time);
      glows.set(cell.glow, c.x, y, c.z, cell.visible ? 1.7 + Math.sin(time * 6 + i) * 0.2 : 0);
    });
    items.forEach((item, i) => {
      const p = map.pickups[i];
      const y = p.y + 0.8 + Math.sin(time * 2 + i) * 0.08;
      const size = p.kind === 'mega' ? 2.6 : 1.5;
      flocks[p.kind].set(item.i, p.x, y, p.z, item.visible ? size : 0, time * 1.6 + i);
      glows.set(item.glow, p.x, y, p.z, item.visible ? size * 1.4 : 0);
    });
  });

  const weather = new Weather(group, map, shared, preset);

  const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunPower);
  sun.position.copy(sunWay).multiplyScalar(80);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(Math.min(preset.shadow, renderer.capabilities.maxTextureSize));
  const reach = half * 1.42 + 1;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach * (0.35 + sunWay.y * 0.75), bottom: -reach * (0.35 + sunWay.y * 0.75), near: 20, far: 150 });
  sun.shadow.normalBias = 0.05;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = harbor ? 3 : 2;
  if (frost) shared.mirrorY.value = LAKE.y + 0.012;
  group.add(sun, sun.target);

  return {
    group, weather, sunWay, sky: heavens, items, cells, theme, shared, glows, environment: sky.environment, sun, harbor, ice, reflects: harbor || frost,
    update: (time) => moving.forEach((move) => move(time)),
    dispose: () => {
      group.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
        if (!o.material) return;
        if (o.material.isMeshBasicMaterial || o.material.transparent) o.material.map?.dispose();
        o.material.dispose();
      });
      weather.dispose();
      sun.shadow.dispose?.();
      baked.light.dispose();
      baked.shade.dispose();
      group.removeFromParent();
    },
  };
}

export { halo };
