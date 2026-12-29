import * as THREE from 'three';
import { surface, Shape, AIR, COLD } from './surfaces.js';
import { LAKE, PINES, bumps, snowAt } from './frost-map.js';

const matrix = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
const smooth = (t) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };
const NOISE = /* glsl */`
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float value(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float cloudy(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * value(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; } return s; }`;

export const WINTER_SKY = /* glsl */`
  vec3 sky(vec3 d) {
    float h = d.y;
    float toSun = max(0.0, dot(d, sunWay));
    vec3 c = mix(vec3(0.62, 0.66, 0.74), vec3(0.24, 0.38, 0.62), smoothstep(0.0, 0.28, h));
    c = mix(c, vec3(0.075, 0.15, 0.36), smoothstep(0.2, 0.95, h));
    c += vec3(1.0, 0.58, 0.28) * (pow(toSun, 5.0) * 0.42 + pow(toSun, 48.0) * 0.85) + vec3(0.5, 0.27, 0.16) * exp(-abs(h) * 11.0) * (0.35 + 0.65 * toSun);
    c += vec3(1.0, 0.86, 0.62) * smoothstep(0.9992, 0.9997, toSun) * 26.0;
    if (h > 0.01) {
      vec2 p = d.xz / (h + 0.2);
      float veil = cloudy(p * vec2(0.8, 2.2) + 5.0);
      float bank = cloudy(p * 0.62 + 17.0);
      float cover = smoothstep(0.42, 0.78, veil * 0.5 + bank * 0.62) * smoothstep(0.0, 0.14, h);
      vec3 lit = mix(vec3(0.36, 0.42, 0.55), vec3(1.05, 0.84, 0.7), smoothstep(0.35, 0.9, 1.0 - bank) * (0.45 + 0.55 * toSun));
      c = mix(c, lit, cover * 0.85);
    }
    return mix(c, vec3(0.5, 0.55, 0.64), smoothstep(0.0, -0.06, h));
  }`;

/* Material kinds: which surface, which tint, and a thin light edge if any. A missing kind is drawn by its own code below. */
export const WINTER_KINDS = {
  lab: ['panel', 0x8b98a1, 0], inside: ['panel', 0xc3cccd, 0], roof: ['panel', 0x59646c, 0], rail: ['planks', 0x7d6a58, 0], desk: ['panel', 0x4d575e, 0], rack: ['panel', 0x2b3238, 0],
  walkway: ['panel', 0x5f6a71, 0], post: ['panel', 0x4a545b, 0], hangar: ['container', 0x5d6c66, 0], arch: ['container', 0x4d5a56, 0], crate: ['crate', 0xc9b08c, 0],
  cabin: ['planks', 0x7c5b45, 0], plankroof: ['planks', 0x5d4130, 0], deck: ['planks', 0x8f7258, 0], cap: ['planks', 0x5b4a3c, 0], planks: ['planks', 0x94765a, 0], step: ['panel', 0x6d767c, 0],
  concrete: ['slab', 0xa7aaa8, 0], vault: ['slab', 0x8f9392, 0], olive: ['container', 0x5c6a3d, 0], grey: ['container', 0x7d868c, 0], stove: ['panel', 0x33302f, 0],
};
export const LAMPS = [[-15.4, -7, 0.6], [3.6, -9.6, 0], [21, -8.2, 2.4], [-24.6, 3.6, 1.6], [-25.6, 28.6, -0.9], [18.4, 18.2, 2.2], [3.2, 34.2, 3.4], [22.4, -34, 0.4], [-20.4, -34.2, -0.4], [38, -12.4, -1.6], [34.6, 18, -2.2], [-40.6, 32.6, 0.8]];
const TRAILS = [
  [[-7, -13], [-4, -6.6], [2, 1.8], [8, 2.6], [17, 10], [19, 11.6]], [[-28.4, -2], [-24, 3], [-23, 8], [-26.8, 12]], [[-33.5, 5.4], [-30, 1], [-28.4, -2]], [[7, -13], [12, -11], [20, -16.4], [23, -26]], [[0, -26.8], [10, -30.4], [20, -28], [23.4, -26]],
  [[0, -26.8], [-14, -29.6], [-19, -31]], [[26.2, 7.4], [27.4, 3], [30, -2]], [[-2, 2.2], [2, 1.8]], [[-2, 34.4], [4, 36], [12, 29.6], [18.4, 27.6]], [[-33.5, 26.6], [-28, 30], [-12, 35.4], [-2, 34.4]], [[-7, -13], [-15, -11.6], [-28.4, -2]], [[30, -19], [27, -13], [30, -2]], [[13, -17.4], [16, -24]],
];

/* Soft noise read from the snow texture. It costs far less than working it out for every pixel. */
const GRAIN = /* glsl */`
  uniform sampler2D grainMap;
  float grainy(vec2 p) { return clamp((texture2D(grainMap, p * 0.115).a - 0.5) * 1.55 + 0.5, 0.0, 1.0); }
  float grainier(vec2 p) { return grainy(p) * 0.64 + grainy(p.yx * 2.3 + 0.37) * 0.36; }`;

/* The winter sunlight on snow, footpaths, blue shade in the hollows and tiny glints. */
function snowSkin(material, shared, { ground = false, far = false, lite = false } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec3 vFace;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 snowAt4 = vec4(transformed, 1.0); vec3 faceAt = objectNormal;
      #ifdef USE_INSTANCING
        snowAt4 = instanceMatrix * snowAt4; faceAt = mat3(instanceMatrix) * faceAt;
      #endif
      vSpot = (modelMatrix * snowAt4).xyz; vFace = normalize(mat3(modelMatrix) * faceAt);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSpot; varying vec3 vFace; uniform sampler2D bakedShade; uniform sampler2D bakedLight; uniform float bakedSize; uniform float airTime; uniform float snowNow; float trod = 0.0; float bare = 0.0; float shadeHere = 1.0;
        ${AIR}\n${NOISE}\n${GRAIN}`)
      .replace('#include <map_fragment>', `
        float farOff = distance(vSpot, cameraPosition);
        vec3 faceN = normalize(vFace);
        ${far ? `
        float steep = 1.0 - faceN.y;
        float grain = grainier(vSpot.xz * 0.11 + vSpot.y * 0.05);
        float crag = 1.0 - abs(grainier(vSpot.xz * 0.21 + vSpot.y * 0.12) * 2.0 - 1.0);
        bare = smoothstep(0.17, 0.31, steep + (grain - 0.5) * 0.4 + (crag - 0.75) * 0.3) * smoothstep(1.0, 7.0, vSpot.y);
        float layer = 0.5 + 0.5 * sin(vSpot.y * 2.2 + grain * 15.0);
        vec3 stone = mix(vec3(0.095, 0.11, 0.14), vec3(0.25, 0.26, 0.29), layer * 0.6 + grainy(vec2(vSpot.x + vSpot.z, vSpot.y * 0.5) * 0.6) * 0.5);
        stone *= 0.55 + 0.75 * grainy(vec2(dot(vSpot.xz, vec2(0.7, 0.7)) * 0.9, vSpot.y * 0.35)) + 0.3 * crag;
        diffuseColor.rgb = mix(vec3(0.83, 0.87, 0.93) * (0.86 + grain * 0.24), stone, bare);` : `
        vec4 paint = texture2D(map, vMapUv);
        ${ground ? 'vec4 floorBake = texture2D(bakedShade, vSpot.xz / bakedSize + 0.5); shadeHere = floorBake.r;' : ''}
        ${ground ? 'trod = clamp(1.0 - floorBake.g / max(floorBake.r, 0.02), 0.0, 1.0) * (0.76 + 0.24 * paint.r);' : ''}
        float patchy = grainy(vSpot.xz * 0.23);
        ${lite ? 'float dune = patchy;' : 'vec4 broad = texture2D(grainMap, vMapUv * 0.23 + 0.4); float dune = broad.a * 0.7 + patchy * 0.24;'}
        diffuseColor.rgb *= paint.rgb * mix(0.93, 1.05, patchy) * mix(vec3(0.74, 0.8, 0.9), vec3(1.04, 1.03, 1.0), smoothstep(0.3, 0.68, dune));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.53, 0.58) * (0.82 + 0.3 * paint.r), trod * 0.62);
        bare = smoothstep(0.27, 0.4, 1.0 - faceN.y + (patchy - 0.5) * 0.16);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.2, 0.22) * (0.5 + patchy), bare * 0.8);`}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.82, 0.95, bare) - trod * 0.26;`)
      .replace('#include <normal_fragment_maps>', far || lite ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
        vec3 wideN = broad.xyz * 2.0 - 1.0; normal = normalize(normal + tbn * vec3(wideN.xy * 0.75, 0.0));`)
      .replace('#include <opaque_fragment>', `
        ${ground ? 'float lowShade = shadeHere; outgoingLight -= reflectedLight.indirectDiffuse * (1.0 - lowShade); vec3 lamp = texture2D(bakedLight, vSpot.xz / bakedSize + 0.5).rgb; outgoingLight += lamp * lamp * 1.5 * diffuseColor.rgb;' : ''}
        ${far || lite ? '' : `if (farOff < 16.0) { vec2 cell = floor(vSpot.xz * 85.0 + vSpot.y * 40.0); float spark = hash(cell); vec3 way = normalize(cameraPosition - vSpot); float turn = fract(spark * 37.0 + dot(way, vec3(3.1, 5.7, 4.3)) * 2.6); float lit = dot(reflectedLight.directDiffuse, vec3(0.333)); outgoingLight += vec3(1.0, 0.95, 0.86) * step(0.987, spark) * smoothstep(0.93, 1.0, turn) * lit * 7.0 * smoothstep(16.0, 5.0, farOff) * (1.0 - bare) * (1.0 - trod); }`}
        outgoingLight += vec3(0.05, 0.075, 0.12) * diffuseColor.rgb * pow(max(0.0, dot(normalize(vSpot - cameraPosition), sunWay)), 4.0);
        float drift = 0.0; if (snowNow > 0.03 && farOff < 45.0) { vec2 along = vec2(dot(vSpot.xz, vec2(0.92, 0.39)), dot(vSpot.xz, vec2(-0.39, 0.92))); drift = smoothstep(0.55, 0.8, grainy(vec2(along.x * 0.3 - airTime * 1.6, along.y * 1.5))) * smoothstep(45.0, 25.0, farOff); }
        outgoingLight = mix(outgoingLight, airColor * 1.15, drift * snowNow * 0.24 * smoothstep(0.7, 1.0, faceN.y));
        #include <opaque_fragment>
        gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vSpot);`);
  };
  material.customProgramCacheKey = () => `snow${ground}${far}${lite}`;
  return material;
}

/* Rocks, sandbags and other shapes without their own texture, with snow lying on top. */
function dusted(material, shared, amount = 1, sway = null) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    if (sway) shader.uniforms.time = sway;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot; varying vec3 vFace; ${sway ? 'uniform float time; attribute vec2 sway; attribute float lift; varying float vLeaf; varying vec2 vBlade;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${sway ? `
        vLeaf = lift; vBlade = uv; float gust = 0.55 + 0.45 * sin(time * 0.6 + instanceMatrix[3][0] * 0.08);
        transformed += vec3(sin(time * 1.6 + sway.y * 3.0 + instanceMatrix[3][2]), 0.35 * sin(time * 2.7 + sway.y * 5.0), cos(time * 1.3 + sway.y * 2.0)) * sway.x * gust;` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 at4 = vec4(transformed, 1.0); vec3 faceAt = objectNormal;
      #ifdef USE_INSTANCING
        at4 = instanceMatrix * at4; faceAt = mat3(instanceMatrix) * faceAt;
      #endif
      vSpot = (modelMatrix * at4).xyz; vFace = normalize(mat3(modelMatrix) * faceAt);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot; varying vec3 vFace; float flakes = 0.0; ${sway ? 'varying float vLeaf; varying vec2 vBlade;' : ''}\n${AIR}\n${GRAIN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${sway ? `if (vLeaf > 1.5 && vLeaf < 2.5) {
          float off = abs(vBlade.y - 0.5) * 2.0; float along = vBlade.x; float shape_ = min(1.0, along * 6.0 + 0.25) * (1.0 - along * along * 0.82);
          float twig = along * 8.0 - off * 1.9 + (vBlade.y > 0.5 ? 0.45 : 0.0); float near_ = abs(fract(twig) - 0.5) * 2.0; float soft = fwidth(twig);
          float needles = 0.5 + 0.5 * sin((along * 210.0 + off * 160.0)); float fine = smoothstep(0.35, 0.08, soft);
          float wide = mix(0.62, 0.3, off / max(shape_, 0.05)) + (needles - 0.5) * 0.34 * fine; float stem = step(off, 0.09);
          if (stem < 0.5 && (off > shape_ || (soft < 0.8 && near_ > wide))) discard;
          diffuseColor.rgb *= mix(0.62, 1.35, (1.0 - near_) * 0.7 + needles * 0.3 * fine) * mix(0.62, 1.1, along);
          flakes = smoothstep(0.36, 0.6, grainy(vBlade * vec2(7.0, 4.0) + vSpot.xz * 1.1) + 0.2 * (1.0 - near_) - 0.06) * (gl_FrontFacing ? 0.96 : 0.1);
        } else ` : ''}flakes = smoothstep(0.42, 0.78, vFace.y + (grainy(vSpot.xz * 1.7 + vSpot.y) - 0.5) * 0.7) * ${amount.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), flakes);`)
      .replace('#include <opaque_fragment>', `
        #include <opaque_fragment>
        gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vSpot);`);
  };
  material.customProgramCacheKey = () => `dusted${amount}${!!sway}`;
  return material;
}

/* Extra lines through every edge of the tunnels, so their openings are cut exactly. */
const lines = (half, step, edges) => {
  const list = [];
  for (let v = -half; v < half - 0.001; v += step) list.push(v);
  list.push(half);
  for (const e of edges) {
    const near = list.findIndex((v) => Math.abs(v - e) < step * 0.35);
    if (near > 0 && near < list.length - 1) list[near] = e;
    else list.push(e);
  }
  return [...new Set(list)].sort((a, b) => a - b);
};
const RAMPS = [[-27, -17, -3.7, -0.3], [19, 29, -3.7, -0.3], [-1.7, 1.7, -23, -14.4], [14.2, 16.8, -23, -13.4]];

export function outside(half, x, z) {
  const far = Math.max(Math.abs(x), Math.abs(z)) - half;
  if (far <= 0) return snowAt(x, z);
  const base = snowAt(Math.max(-half, Math.min(half, x)), Math.max(-half, Math.min(half, z)));
  const bank = smooth(far / 5) * (2.4 + 3.4 * bumps(x / 7 + 3, z / 7 + 3)) + smooth(far / 16) * bumps(x / 13 + 30, z / 13 + 12) * 5;
  const ridge = (s, o) => 1 - Math.abs(bumps(x / s + o, z / s + o * 1.7) * 2 - 1);
  const a = Math.atan2(z, x);
  const crest = 0.62 + 0.38 * Math.sin(a * 3 + 1.1) * Math.cos(a * 2 - 0.6);
  const rock = ridge(31, 11) ** 1.5 * 0.55 + ridge(15, 21) ** 1.4 * 0.27 + ridge(6.5, 5) * 0.14 + bumps(x / 2.6, z / 2.6) * 0.05;
  return base + bank + smooth((far - 14) / 52) * (12 + 56 * rock * crest);
}

function terrain(half, shared, preset) {
  const step = preset.detail > 0.9 ? 0.5 : preset.detail > 0.5 ? 0.72 : 1;
  const xs = lines(half, step, RAMPS.flatMap((r) => [r[0], r[1]]));
  const zs = lines(half, step, RAMPS.flatMap((r) => [r[2], r[3]]));
  const position = [];
  const normal = [];
  const uv = [];
  const index = [];
  const n = new THREE.Vector3();
  for (const z of zs) for (const x of xs) {
    position.push(x, snowAt(x, z), z);
    const e = 0.35;
    n.set(snowAt(x - e, z) - snowAt(x + e, z), e * 2, snowAt(x, z - e) - snowAt(x, z + e)).normalize();
    normal.push(n.x, n.y, n.z);
    uv.push(x / 2.6, z / 2.6);
  }
  for (let k = 0; k < zs.length - 1; k += 1) for (let i = 0; i < xs.length - 1; i += 1) {
    const [cx, cz] = [(xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2];
    if (RAMPS.some(([x0, x1, z0, z1]) => cx > x0 && cx < x1 && cz > z0 && cz < z1)) continue;
    const a = k * xs.length + i;
    index.push(a, a + xs.length, a + 1, a + 1, a + xs.length, a + xs.length + 1);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  geometry.setIndex(index);
  const skin = surface('snow', preset.texture, Math.max(1, preset.anisotropy / 2));
  const mesh = new THREE.Mesh(geometry, snowSkin(new THREE.MeshStandardMaterial({ map: skin.color, normalMap: skin.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 1, metalness: 0 }), shared, { ground: true, lite: preset.detail < 0.5 }));
  mesh.renderOrder = 0.5;
  mesh.receiveShadow = true;
  mesh.layers.set(1);
  return mesh;
}

function mountains(half, shared, detail) {
  const rings = Math.round(34 + detail * 26);
  const around = Math.round(150 + detail * 130);
  const position = [];
  const uv = [];
  const index = [];
  for (let r = 0; r <= rings; r += 1) for (let i = 0; i <= around; i += 1) {
    const a = (i / around) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const square = half / Math.max(Math.abs(c), Math.abs(s));
    const far = square + (142 - square) * (r / rings) ** 1.45;
    const [x, z] = [c * far, s * far];
    position.push(x, outside(half, x, z) - (r ? 0 : 0.03), z);
    uv.push(x / 2.6, z / 2.6);
    if (r < rings && i < around) { const at = r * (around + 1) + i; index.push(at, at + 1, at + around + 1, at + 1, at + around + 2, at + around + 1); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  if (geometry.attributes.normal.getY(around * 3) < 0) { geometry.setIndex(index.map((_, i) => index[i - (i % 3) + [0, 2, 1][i % 3]])); geometry.computeVertexNormals(); }
  const mesh = new THREE.Mesh(geometry, snowSkin(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }), shared, { far: true }));
  mesh.renderOrder = 0.6;
  mesh.receiveShadow = true;
  return mesh;
}

/* Clear black ice with cracks at three depths, and wind-blown snow lying on it. */
function lake(shared, preset) {
  const geometry = new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2).scale(LAKE.rx * 1.04, 1, LAKE.rz * 1.04).translate(LAKE.x, LAKE.y + 0.012, LAKE.z);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) uv.setXY(i, position.getX(i) / 7, position.getZ(i) / 7);
  const skin = surface('ice', preset.texture, preset.anisotropy);
  const material = new THREE.MeshStandardMaterial({ map: skin.color, normalMap: skin.normal, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 1, metalness: 0, envMapIntensity: 1.5 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSpot; uniform sampler2D mirrorMap; uniform mat4 mirrorMatrix; uniform float mirrorOn; uniform sampler2D bakedShade; uniform float bakedSize; float lying = 0.0; vec4 slab;
        ${AIR}\n${GRAIN}`)
      .replace('#include <map_fragment>', `
        vec3 ray = normalize(vSpot - cameraPosition); vec2 deep = refract(ray, vec3(0.0, 1.0, 0.0), 0.76).xz * 0.143;
        slab = texture2D(map, vMapUv);
        vec4 two = texture2D(map, vMapUv + deep * 0.35 + 0.13); vec4 three = texture2D(map, vMapUv * 0.8 + deep * 0.95 + 0.57);
        vec2 off = (vSpot.xz - vec2(${LAKE.x.toFixed(1)}, ${LAKE.z.toFixed(1)})) / vec2(${LAKE.rx.toFixed(1)}, ${LAKE.rz.toFixed(1)}); float shore = length(off);
        vec3 body = mix(vec3(0.012, 0.05, 0.075), vec3(0.16, 0.3, 0.36), smoothstep(0.55, 1.0, shore) * 0.8 + grainy(vSpot.xz * 0.22) * 0.32);
        body += vec3(0.3, 0.46, 0.52) * three.r * 0.3 + vec3(0.42, 0.58, 0.64) * two.r * 0.5 + vec3(0.6, 0.72, 0.78) * (two.b * 0.3 + three.b * 0.2);
        body = mix(body, vec3(0.74, 0.82, 0.88), slab.r * 0.72);
        float blown = grainy(vSpot.xz * vec2(0.32, 0.6) + 3.0) * 0.72 + grainy(vSpot.xz * 1.6) * 0.3;
        lying = smoothstep(0.56, 0.7, blown + smoothstep(0.8, 1.03, shore) * 0.45 + texture2D(normalMap, vMapUv * 2.0).a * 0.05);
        diffuseColor.rgb = mix(body, vec3(0.8, 0.85, 0.92), lying);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.055 + slab.g * 0.17 + slab.r * 0.3, 0.88, lying);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(vNormal), max(0.35, lying)));')
      .replace('#include <aomap_fragment>', `
        float shade = texture2D(bakedShade, vSpot.xz / bakedSize + 0.5).r; reflectedLight.indirectDiffuse *= shade;
        if (mirrorOn > 0.0) {
          vec4 seen = mirrorMatrix * vec4(vSpot, 1.0); vec2 bent = (normal - normalize(vNormal)).xy; float facing = saturate(dot(normal, normalize(vViewPosition)));
          reflectedLight.indirectSpecular = min(textureLod(mirrorMap, seen.xy / seen.w + bent * 0.07, roughnessFactor * 7.0).rgb, vec3(8.0)) * (0.04 + 0.96 * pow(1.0 - facing, 5.0)) * (1.0 - lying) * 1.3;
        }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir(gl_FragColor.rgb, vSpot);');
  };
  material.customProgramCacheKey = () => 'lake';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.layers.set(1);
  return mesh;
}

/* A soft, uneven layer of snow for roofs, boxes and anything flat. */
function quilt(shape, random, x0, x1, z0, z1, y, deep) {
  const over = Math.min(0.12, deep * 0.7);
  const [w, d] = [x1 - x0, z1 - z0];
  const [nx, nz] = [w, d].map((v) => Math.max(5, Math.min(22, Math.round(v / 0.65) + 3)));
  const o = random() * 60;
  const inner = (i, n) => (i === 0 ? 0 : i === n ? 1 : i === 1 ? 0.018 : i === n - 1 ? 0.982 : (i - 1) / (n - 2));
  const heights = [];
  const at = (i, k) => {
    const [u, v] = [inner(i, nx), inner(k, nz)];
    const rim = i === 0 || k === 0 || i === nx || k === nz;
    const x = x0 - over + u * (w + over * 2) + (rim ? 0 : (bumps(k * 1.3 + o, i) - 0.5) * 0.08);
    const z = z0 - over + v * (d + over * 2) + (rim ? 0 : (bumps(i * 1.3, k + o) - 0.5) * 0.08);
    const near = Math.min(u * w, (1 - u) * w, v * d, (1 - v) * d);
    return [x + (rim && (i === 0 || i === nx) ? (bumps(z * 2, o) - 0.5) * 0.09 : 0), y + (rim ? -deep * 0.3 : deep * (0.35 + 0.65 * smooth(near / (deep * 2.4))) * (0.55 + 0.8 * bumps(x / 1.7 + o, z / 1.7))), z + (rim && (k === 0 || k === nz) ? (bumps(x * 2, o + 9) - 0.5) * 0.09 : 0)];
  };
  for (let k = 0; k <= nz; k += 1) for (let i = 0; i <= nx; i += 1) heights.push(at(i, k));
  const base = shape.position.length / 3;
  const get = (i, k) => heights[Math.max(0, Math.min(nz, k)) * (nx + 1) + Math.max(0, Math.min(nx, i))];
  const n = new THREE.Vector3();
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  shape.tint.set(0xffffff);
  for (let k = 0; k <= nz; k += 1) for (let i = 0; i <= nx; i += 1) {
    a.fromArray(get(i + 1, k)).sub(b.fromArray(get(i - 1, k)));
    const c = new THREE.Vector3().fromArray(get(i, k + 1)).sub(b.fromArray(get(i, k - 1)));
    n.crossVectors(c, a).normalize();
    const p = get(i, k);
    shape.point(p[0], p[1], p[2], n.x, n.y, n.z, p[0] / 2.6, p[2] / 2.6);
    if (i < nx && k < nz) { const q = base + k * (nx + 1) + i; shape.index.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
  }
}

/* A boulder that fills its box, so what stops a player is what they see. */
function boulder(shape, b, random, detail) {
  const ball = new THREE.IcosahedronGeometry(1, detail).attributes.position;
  const known = new Map();
  const spots = [];
  const index = [];
  for (let i = 0; i < ball.count; i += 1) {
    const xyz = [ball.getX(i), ball.getY(i), ball.getZ(i)];
    const key = xyz.map((n) => Math.round(n * 2000)).join();
    if (!known.has(key)) { known.set(key, spots.length / 3); spots.push(...xyz); }
    index.push(known.get(key));
  }
  const lump = new THREE.BufferGeometry();
  lump.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  lump.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((spots.length / 3) * 2), 2));
  lump.setIndex(index);
  const p = lump.attributes.position;
  const o = random() * 50;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i).normalize();
    const big = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
    const facet = (bumps(v.x * 2.1 + o, v.y * 2.1 + v.z * 1.4 + o) - 0.5) * 0.3 + (bumps(v.x * 5 + v.y * 4 + o, v.z * 5 + o) - 0.5) * 0.13;
    v.multiplyScalar((1 / big ** 0.66) * (1 + facet) * 0.99);
    p.setXYZ(i, (v.x * b.w) / 2 * 1.06, (v.y * b.h) / 2, (v.z * b.d) / 2 * 1.06);
  }
  lump.computeVertexNormals();
  const { normal, uv } = lump.attributes;
  for (let i = 0; i < p.count; i += 1) {
    const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs);
    const [x, y, z] = [p.getX(i) + b.x, p.getY(i), p.getZ(i) + b.z];
    uv.setXY(i, (ny > nx && ny > nz ? x : nx > nz ? z : x) / 2.4, (ny > nx && ny > nz ? z : y) / 2.4);
  }
  shape.add(lump, matrix(b.x, b.y + b.h / 2, b.z), new THREE.Color().setHSL(0.6, 0.07, 0.4 + random() * 0.1), 1, 9);
}

function pineShape(random, near, rich) {
  const shape = new Shape();
  const swayed = [];
  const high = 7.2;
  const trunk = new THREE.CylinderGeometry(0.06, 0.2, high, near ? 8 : 5, near ? 4 : 1);
  shape.add(trunk, matrix(0, high / 2 - 0.3, 0), 0x4a3626);
  for (let i = 0; i < trunk.attributes.position.count; i += 1) swayed.push(((trunk.attributes.position.getY(i) / high + 0.5) ** 2) * 0.05, 0);
  const layers = near ? (rich ? 23 : 17) : 10;
  for (let l = 0; l < layers; l += 1) {
    const t = l / (layers - 1);
    const count = Math.round((near ? 9 : 6) - t * (near ? 4 : 2));
    const long = (1 - t) ** 0.85 * 2.05 + 0.24;
    for (let k = 0; k < count; k += 1) {
      const leaf = new THREE.PlaneGeometry(1, 1, near ? 3 : 2, near ? 2 : 1);
      const q = leaf.attributes.position;
      const [size, droop, lift] = [long * (0.7 + random() * 0.5), 0.3 + random() * 0.34, 0.02 + t * 0.4 + random() * 0.12];
      const wide = size * (near ? 0.62 : 0.85);
      for (let i = 0; i < q.count; i += 1) {
        const u = leaf.attributes.uv.getX(i);
        const side = (leaf.attributes.uv.getY(i) - 0.5) * wide;
        q.setXYZ(i, u * size, lift * u * size - droop * u * u * size * 0.95 - Math.abs(side) * (near ? 0.3 : 0), side);
      }
      leaf.computeVertexNormals();
      const turn = (k / count) * Math.PI * 2 + l * 2.4 + random() * 0.4;
      shape.add(leaf, matrix(0, 1.05 + t * (high - 1.75), 0, 1, 1, 1, turn), new THREE.Color().setHSL(0.34 + random() * 0.07, 0.24, 0.09 + random() * 0.05), 1, 2);
      for (let i = 0; i < q.count; i += 1) swayed.push(t * t * 0.05 + leaf.attributes.uv.getX(i) * 0.05, turn);
    }
  }
  const geometry = shape.build();
  geometry.setAttribute('sway', new THREE.Float32BufferAttribute(swayed, 2));
  return geometry;
}

function forest(half, shared, random, preset, group, moving) {
  const time = { value: 0 };
  const material = () => dusted(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }), shared, 1, time);
  const place = new THREE.Object3D();
  const plant = (spots, near) => {
    const kinds = near && preset.detail > 0.5 ? 2 : 1;
    for (let kind = 0; kind < kinds; kind += 1) {
      const list = spots.filter((_, i) => i % kinds === kind);
      const mesh = new THREE.InstancedMesh(pineShape(random, near, preset.detail > 0.9), material(), list.length);
      list.forEach(([x, z, y, size], i) => {
        place.position.set(x, y, z);
        place.rotation.set((random() - 0.5) * 0.05, random() * 7, (random() - 0.5) * 0.05);
        place.scale.set(size * (0.88 + random() * 0.24), size, size * (0.88 + random() * 0.24));
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
      });
      mesh.castShadow = near;
      mesh.receiveShadow = near;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  };
  plant(PINES.map(([x, z]) => [x, z, snowAt(x, z) - 0.12, 0.82 + random() * 0.4]), preset.detail > 0.5);
  /* The forest around the map is split by direction, so what is behind the camera is not drawn. */
  const sides = [[], [], [], [], [], []];
  for (let i = 0; i < 110 + 110 * preset.detail; i += 1) {
    const a = random() * Math.PI * 2;
    const far = (half + 3.5 + random() ** 1.5 * 34) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
    if (bumps(x / 9 + 50, z / 9 + 50) < 0.36) continue;
    const y = outside(half, x, z);
    if (Math.abs(outside(half, x + 1, z) - y) + Math.abs(outside(half, x, z + 1) - y) > 1.7) continue;
    sides[Math.floor((a / (Math.PI * 2)) * 6) % 6].push([x, z, y - 0.2, 0.9 + random() * 0.8]);
  }
  sides.filter((s) => s.length).forEach((s) => plant(s, false));
  moving.push((now) => { time.value = now; });
}

export function winterFloor(ctx, at, scale) {
  ctx.globalCompositeOperation = 'multiply';
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [wide, tone] of [[3, '#ffeaff'], [2, '#ffcfff'], [1.1, '#ff9aff']]) for (const trail of TRAILS) {
    ctx.strokeStyle = tone;
    ctx.lineWidth = wide * scale;
    ctx.beginPath();
    trail.forEach(([x, z], i) => {
      if (!i) return ctx.moveTo(at(x), at(z));
      const [px, pz] = trail[i - 1];
      return ctx.quadraticCurveTo(at((px + x) / 2 + (bumps(x, z) - 0.5) * 4), at((pz + z) / 2 + (bumps(z, x) - 0.5) * 4), at(x), at(z));
    });
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}
export const winterSpots = () => [
  ...LAMPS.map(([x, z, a]) => [x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, 8, 0xffa04a, 0.75]),
  ...[[-7, -12.8], [7, -12.8], [0, -27.2], [-13.2, -20], [13.2, -17.3], [30, -18.8], [22.8, -26], [-33.5, 4], [-33.5, 28], [-26, 12], [26.1, 6.8], [18.6, 11.6], [24, 16.4]].map(([x, z]) => [x, z, 4.2, 0xff9238, 0.8]),
];

export function buildWinter({ map, group, shapes, put, strips, material, shared, preset, random, glows, moving }) {
  shared.grainMap = { value: surface('snow', 256, 1).normal };
  const { half } = map;
  const rich = preset.detail > 0.5;
  const shape = (name) => (shapes[name] ??= new Shape());
  const steel = shape('panel') && ((geometry, m, tint) => shapes.panel.add(geometry, m, tint));

  group.add(terrain(half, shared, preset), mountains(half, shared, preset.detail), lake(shared, preset));
  forest(half, shared, random, preset, group, moving);

  const floors = { tiles: new Shape(), planks: new Shape(), slab: new Shape() };
  const plate = (into, x0, x1, z0, z1, y0, y1 = y0, axis = 'x', tint = 0xffffff, tile = 2.4) => {
    into.tint.set(tint);
    const slope = (y1 - y0) / (axis === 'x' ? x1 - x0 : z1 - z0);
    const n = new THREE.Vector3(axis === 'x' ? -slope : 0, 1, axis === 'x' ? 0 : -slope).normalize();
    const ids = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([x, z]) => into.point(x, axis === 'x' ? (x === x0 ? y0 : y1) : z === z0 ? y0 : y1, z, n.x, n.y, n.z, x / tile, z / tile));
    into.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  };
  for (const [x0, x1, z0, z1, kind] of map.rooms) {
    if (kind !== 'tiles' || x0 > 0) plate(floors[kind], x0 + 0.1, x1 - 0.1, z0 + 0.1, z1 - 0.1, 0.014, 0.014, 'x', kind === 'planks' ? 0x9a7452 : kind === 'slab' ? 0x8b8f90 : 0xa9b3b4);
    else for (const [a, b, c, d] of [[-11.9, -1.8, -25.9, -14.1], [1.8, 11.9, -25.9, -14.1], [-1.8, 1.8, -25.9, -23], [-1.8, 1.8, -14.4, -14.1]]) plate(floors.tiles, a, b, c, d, 0.014, 0.014, 'x', 0xa9b3b4);
  }
  const low = map.low + 0.004;
  const grey = 0x9b9f9e;
  plate(floors.slab, -27, -17, -3.7, -0.3, 0, low, 'x', grey);
  plate(floors.slab, -17, 19, -3.7, -0.3, low, low, 'x', grey);
  plate(floors.slab, 19, 29, -3.7, -0.3, low, 0, 'x', grey);
  plate(floors.slab, -1.7, 1.7, -13, -3.7, low, low, 'x', grey);
  plate(floors.slab, -1.7, 1.7, -23, -13, 0, low, 'z', grey);
  plate(floors.slab, 14.2, 16.8, -13, -3.7, low, low, 'x', grey);
  plate(floors.slab, 14.2, 16.8, -23, -13, 0, low, 'z', grey);
  for (const [name, s] of Object.entries(floors)) {
    const mesh = new THREE.Mesh(s.build(), material(name, { metalness: 0, metalnessMap: null, roughness: name === 'tiles' ? 0.75 : 1 }));
    mesh.receiveShadow = true;
    mesh.layers.set(1);
    group.add(mesh);
  }

  const amber = (x, y, z, w, d, power = 2.4, h = 0.05) => strips.box({ x, y, z, w, h, d, bevel: 0.01, tint: 0xffb45e, power });
  const cyan = (x, y, z, w, h, d, power = 1.5) => strips.box({ x, y, z, w, h, d, bevel: 0.006, tint: 0x4fd6ff, power });
  for (const x of [-13, -6, 1, 8, 15]) { put('panel', { x, z: -2, y: -0.62, w: 1.3, h: 0.14, d: 0.24, tint: 0x3a4146 }); amber(x, -0.66, -2, 1.1, 0.13); }
  for (const [x, z] of [[0, -7], [0, -14.1], [15.5, -7]]) { put('panel', { x, z, y: -0.62, w: 0.24, h: 0.14, d: 1.1, tint: 0x3a4146 }); amber(x, -0.66, z, 0.13, 0.95); }
  const tops = [3.6, 3.4, 4.6, 3];
  map.rooms.forEach(([x0, x1, z0, z1], n) => {
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    for (let i = -2; i <= 2; i += 1) for (let k = -2; k <= 2; k += 1) {
      const [x, z] = [cx + i * 5, cz + k * 5];
      if (x < x0 + 0.9 || x > x1 - 0.9 || z < z0 + 0.6 || z > z1 - 0.6) continue;
      put('panel', { x, z, y: tops[n] - 0.14, w: 1.5, h: 0.14, d: 0.3, tint: 0x39424a });
      amber(x, tops[n] - 0.17, z, 1.3, 0.16, 2.1);
    }
  });
  /* Frames around doors and windows, so walls have depth. */
  const frame = (axis, at, a, b, y0, y1, tint = 0x3f4a52) => {
    const t = 0.52;
    for (const s of [a, b]) put('panel', { x: axis === 'x' ? s : at, z: axis === 'x' ? at : s, y: y0, w: axis === 'x' ? 0.1 : t, h: y1 - y0, d: axis === 'x' ? t : 0.1, bevel: 0.02, tint });
    put('panel', { x: axis === 'x' ? (a + b) / 2 : at, z: axis === 'x' ? at : (a + b) / 2, y: y1 - 0.05, w: axis === 'x' ? b - a : t, h: 0.1, d: axis === 'x' ? t : b - a, bevel: 0.02, tint });
    if (y0 > 0.4) put('panel', { x: axis === 'x' ? (a + b) / 2 : at, z: axis === 'x' ? at : (a + b) / 2, y: y0 - 0.05, w: axis === 'x' ? b - a : t, h: 0.1, d: axis === 'x' ? t : b - a, bevel: 0.02, tint });
  };
  const doors = [['x', -14.2, -8.3, -5.7], ['x', -14.2, 5.7, 8.3], ['x', -25.8, -1.4, 1.4], ['z', -11.8, -21.3, -18.7], ['z', 11.8, -18.6, -16], ['x', -20.2, 28.7, 31.3], ['z', 24.2, -27.3, -24.7], ['z', -27.3, 10.6, 13.4]];
  const windows = [['x', -14.2, -4.6, -2.9, 1.1, 2.4], ['x', -14.2, 2.9, 4.6, 1.1, 2.4], ['x', -25.8, -9, -5.5, 1.1, 2.4], ['x', -25.8, 5.5, 9, 1.1, 2.4], ['x', -20.2, 33, 34.6, 1.1, 2.3], ['x', -31.8, 25.6, 27.4, 1.1, 2.3], ['x', -31.8, 31, 33, 1.1, 2.3]];
  doors.forEach(([axis, at, a, b]) => frame(axis, at, a, b, 0, 2.5, 0xa06a2c));
  windows.forEach(([axis, at, a, b, y0, y1]) => frame(axis, at, a, b, y0, y1));
  frame('x', 6.2, -37.4, -29.6, 0, 3.9, 0xa06a2c);
  frame('x', 25.8, -36, -31, 0, 3.2, 0xa06a2c);
  for (const [axis, at, a, b, s] of [['x', -14.2, -8.3, -5.7, 1], ['x', -14.2, 5.7, 8.3, 1], ['x', -25.8, -1.4, 1.4, -1], ['z', -11.8, -21.3, -18.7, -1], ['x', -20.2, 28.7, 31.3, 1], ['z', 24.2, -27.3, -24.7, -1], ['z', -27.3, 10.6, 13.4, 1], ['x', 6.2, -37.4, -29.6, -1], ['x', 8.2, 25, 27.2, -1], ['z', 20.2, 10.4, 12.8, -1]]) {
    const mid = (a + b) / 2;
    const y = at === 6.2 ? 4.1 : 2.72;
    const [x, z] = axis === 'x' ? [mid, at + s * 0.32] : [at + s * 0.32, mid];
    put('panel', { x, z, y, w: axis === 'x' ? 0.5 : 0.24, h: 0.16, d: axis === 'x' ? 0.24 : 0.5, tint: 0x343c42 });
    amber(x, y - 0.03, z, axis === 'x' ? 0.4 : 0.16, axis === 'x' ? 0.16 : 0.4, 2.8);
    glows.add(x, y - 0.05, z, 0xff9a40, 2.2, 0.45);
  }
  /* Wall ribs and pipes keep large walls from looking flat. */
  for (let x = -11.4; x <= 11.4; x += 2.85) for (const [z, s] of [[-14.2, 1], [-25.8, -1]]) if (!doors.concat(windows).some(([axis, at, a, b]) => axis === 'x' && at === z && x > a - 0.25 && x < b + 0.25)) put('panel', { x, z: z + s * 0.24, y: 0, w: 0.22, h: 3.6, d: 0.14, tint: 0x6b777f });
  for (let z = 7.4; z < 25.6; z += 2.6) {
    put('container', { x: -40.02, z, y: 0, w: 0.2, h: 5.1, d: 0.34, tint: 0x46534f, uv: 'container' });
    if (Math.abs(z - 12) > 1.9) put('container', { x: -26.98, z, y: 0, w: 0.2, h: 5.1, d: 0.34, tint: 0x46534f, uv: 'container' });
    put('panel', { x: -33.5, z, y: 4.3, w: 12.2, h: 0.26, d: 0.16, tint: 0x3b4645 });
  }
  const pipe = (x0, x1, y, z, r, tint) => steel(new THREE.CylinderGeometry(r, r, x1 - x0, 10).rotateZ(Math.PI / 2), matrix((x0 + x1) / 2, y, z), tint);
  pipe(-17, 14, -0.86, -0.46, 0.09, 0x8a5a34);
  pipe(-17, 19, -1.12, -0.42, 0.06, 0x6d767c);
  pipe(2, 13.8, -0.9, -3.56, 0.11, 0x59646c);
  pipe(-11.5, 3.8, 3.36, -14.6, 0.08, 0x8a5a34);
  for (let x = -16; x < 19; x += 3.5) for (const z of [-0.36, -3.64]) if (z > -1 || !((x > -2.4 && x < 2.4) || (x > 13.4 && x < 17.4))) put('panel', { x, z, y: map.low, w: 0.22, h: 2.72, d: 0.12, tint: 0x59636a });

  /* Beams that carry the outdoor stairs. */
  for (const f of map.flights) for (const s of [-1, 1]) {
    const slope = Math.atan2(f.high, f.long);
    const long = Math.hypot(f.long, f.high);
    const [mx, mz] = [f.x + (f.dx * f.long) / 2 + f.dz * s * (f.wide / 2 + 0.03), f.z + (f.dz * f.long) / 2 + f.dx * s * (f.wide / 2 + 0.03)];
    steel(new THREE.BoxGeometry(0.09, 0.3, long + 0.1), matrix(mx, f.high / 2 - 0.02, mz, 1, 1, 1, Math.atan2(f.dx, f.dz), -slope), 0x434d54);
    for (const k of [0.45, 0.8]) put('panel', { x: f.x + f.dx * f.long * k + f.dz * s * (f.wide / 2 + 0.03), z: f.z + f.dz * f.long * k + f.dx * s * (f.wide / 2 + 0.03), y: -0.3, w: 0.11, h: f.high * k + 0.2, d: 0.11, bevel: 0.015, tint: 0x434d54 });
  }

  /* Things that show what this place was for. */
  for (const [x, z, y, turn] of [[-10.2, -24.6, 1, Math.PI / 2], [-10.2, -23.4, 1, Math.PI / 2], [-8.8, -16.9, 1, 0], [-7.2, -16.9, 1, 0], [7.5, -20.9, 1, -Math.PI / 2], [7.5, -19.7, 1, -Math.PI / 2], [29.4, -26.6, 1, 0], [30.6, -26.6, 1, 0]]) {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    put('panel', { x, z, y, w: 0.12, h: 0.2, d: 0.12, tint: 0x20262b });
    put('panel', { x, z, y: y + 0.16, w: 0.08 + Math.abs(c) * 0.62, h: 0.42, d: 0.08 + Math.abs(s) * 0.62, tint: 0x20262b, bevel: 0.015 });
    for (let i = 0; i < 4; i += 1) cyan(x + s * 0.043 + c * (-0.09 + (i % 2) * 0.08), y + 0.24 + i * 0.075, z + c * 0.043 + s * (-0.09 + (i % 2) * 0.08), 0.01 + Math.abs(c) * (0.2 + ((i * 7) % 5) * 0.05), 0.02, 0.01 + Math.abs(s) * (0.2 + ((i * 7) % 5) * 0.05), 1.3);
  }
  for (const b of map.boxes.filter((q) => q.kind === 'rack')) for (let i = 0; i < 9; i += 1) for (const s of [-1, 1]) {
    const along = b.w > b.d;
    strips.box({ x: b.x + (along ? (i / 8 - 0.5) * b.w * 0.8 : s * (b.w / 2 + 0.004)), z: b.z + (along ? s * (b.d / 2 + 0.004) : (i / 8 - 0.5) * b.d * 0.8), y: 0.4 + ((i * 5) % 7) * 0.24, w: along ? 0.1 : 0.01, h: 0.03, d: along ? 0.01 : 0.1, bevel: 0.002, tint: i % 4 ? 0x4fd6ff : 0xffb45e, power: 1.6 });
  }
  const wood = (geometry, m, tint) => shape('planks').add(geometry, m, tint);
  for (const b of map.boxes) {
    if (b.kind === 'rock') boulder(shape('rock'), b, random, rich ? (preset.detail > 0.9 ? 7 : 5) : 4);
    else if (b.kind === 'tank') {
      steel(new THREE.CylinderGeometry(1.02, 1.02, b.d - 0.9, 26).rotateX(Math.PI / 2), matrix(b.x, b.y + b.h - 1.12, b.z), 0x9aa3a6);
      for (const s of [-1, 1]) steel(new THREE.SphereGeometry(1.02, 24, 10, 0, 7, 0, Math.PI / 2).rotateX(s * Math.PI / 2), matrix(b.x, b.y + b.h - 1.12, b.z + s * (b.d / 2 - 0.45), 1, 1, 0.45), 0x9aa3a6);
      for (const s of [-1, 1]) { put('panel', { x: b.x, z: b.z + s * 1.5, y: b.y, w: 1.7, h: 0.75, d: 0.3, tint: 0x4d575e }); steel(new THREE.TorusGeometry(1.03, 0.035, 6, 30), matrix(b.x, b.y + b.h - 1.12, b.z + s * 1.1), 0xb98a34); }
      steel(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 14), matrix(b.x, b.y + b.h - 0.06, b.z), 0xa04028);
    } else if (b.kind === 'dome') {
      put('panel', { x: b.x, z: b.z, y: b.y, w: b.w, h: 0.5, d: b.d, tint: 0x59646c });
      steel(new THREE.IcosahedronGeometry(1.32, 3), matrix(b.x, b.y + 1.16, b.z, 1, 0.98, 1), 0xd5dadd);
      cyan(b.x, b.y + 0.5, b.z, b.w * 0.86, 0.03, b.d * 0.86, 0.9);
    } else if (b.kind === 'stove') {
      put('panel', { ...b, h: 1.1, tint: 0x2d2b2b, bevel: 0.05 });
      strips.box({ x: b.x - b.w / 2 - 0.004, z: b.z, y: 0.3, w: 0.012, h: 0.34, d: 0.7, bevel: 0.002, tint: 0xff7a24, power: 2.6 });
      steel(new THREE.CylinderGeometry(0.13, 0.13, 3.6, 12), matrix(b.x + 0.2, 2.8, b.z), 0x3a3634);
      steel(new THREE.CylinderGeometry(0.22, 0.2, 0.12, 12), matrix(b.x + 0.2, 4.6, b.z), 0x3a3634);
      glows.add(b.x - 0.9, 0.5, b.z, 0xff7a24, 1.7, 0.5);
    } else if (b.kind === 'boat') {
      const hull = new THREE.CylinderGeometry(1, 0.62, 1, 22, 3, true);
      const p = hull.attributes.position;
      for (let i = 0; i < p.count; i += 1) { const a = Math.atan2(p.getZ(i), p.getX(i)); const r = Math.hypot(p.getX(i), p.getZ(i)); p.setXYZ(i, Math.cos(a) * r * (b.w / 2) * 1.02, (p.getY(i) + 0.5) * b.h * (0.82 + 0.18 * Math.cos(a) ** 2), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6 * r * (b.d / 2)); }
      hull.computeVertexNormals();
      wood(hull, matrix(b.x, b.y, b.z, 1, 1, 1, 0, 0, 0.03), 0x7a4632);
      put('planks', { x: b.x, z: b.z, y: b.y, w: b.w * 0.74, h: b.h * 0.72, d: b.d * 0.78, tint: 0x6b4a36 });
      put('planks', { x: b.x + 0.9, z: b.z, y: b.y, w: 1.5, h: b.h, d: b.d * 0.62, tint: 0xb8b2a4 });
    } else if (b.kind === 'snowcat') {
      const [cx, cz] = [b.x, b.z];
      for (const s of [-1, 1]) {
        put('panel', { x: cx + s * 1.05, z: cz, y: 0.05, w: 0.6, h: 0.86, d: b.d, bevel: 0.26, tint: 0x22272b });
        for (let i = 0; i < 17; i += 1) put('panel', { x: cx + s * 1.05, z: cz - b.d / 2 + 0.3 + i * 0.325, y: 0.88, w: 0.66, h: 0.08, d: 0.1, bevel: 0.01, tint: 0x3a4146 });
        for (let i = 0; i < 5; i += 1) steel(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 18).rotateZ(Math.PI / 2), matrix(cx + s * 1.38, 0.46, cz - 2.1 + i * 1.05), 0xb0502a);
      }
      put('panel', { x: cx, z: cz, y: 0.6, w: 1.7, h: 0.6, d: b.d - 0.3, bevel: 0.08, tint: 0xb0502a });
      put('panel', { x: cx, z: cz - 1.2, y: 1.15, w: 2.3, h: 1.15, d: 2.5, bevel: 0.16, tint: 0xc45c2e });
      put('panel', { x: cx, z: cz + 1.3, y: 1.15, w: 2.2, h: 0.34, d: 2.4, bevel: 0.04, tint: 0x59424a });
      put('panel', { x: cx, z: cz - 1.25, y: 1.5, w: 2.34, h: 0.52, d: 1.9, bevel: 0.05, tint: 0x14202a });
      put('panel', { x: cx, z: cz - 1.25, y: 1.5, w: 1.9, h: 0.52, d: 2.54, bevel: 0.05, tint: 0x14202a });
      for (const s of [-1, 1]) { strips.box({ x: cx + s * 0.75, z: cz - 2.46, y: 1.26, w: 0.26, h: 0.14, d: 0.03, bevel: 0.01, tint: 0xffe2b0, power: 2 }); glows.add(cx + s * 0.75, 1.33, cz - 2.55, 0xffd9a0, 1.3, 0.4); }
    }
  }

  /* Snow lying on everything flat and outdoors. */
  const drifts = new Shape();
  const covered = (b) => map.boxes.some((q) => q !== b && q.y >= b.y + b.h - 0.05 && q.y < b.y + b.h + 4 && Math.abs(q.x - b.x) < q.w / 2 && Math.abs(q.z - b.z) < q.d / 2);
  const inRoom = (b) => map.rooms.some(([x0, x1, z0, z1]) => b.x > x0 && b.x < x1 && b.z > z0 && b.z < z1 && b.y < 3);
  for (const b of map.boxes) {
    const top = b.y + b.h;
    if (!['roof', 'arch', 'plankroof', 'cap', 'olive', 'grey', 'crate', 'walkway'].includes(b.kind) || inRoom(b) || (covered(b) && b.kind !== 'roof')) continue;
    const roof = ['roof', 'arch', 'plankroof', 'cap'].includes(b.kind);
    if (b.kind === 'roof' && b.w < 14) for (const [x0, x1, z0, z1] of [[b.x - b.w / 2, 29.1, -32, -20], [31.7, b.x + b.w / 2, -32, -20], [29.1, 31.7, -32, -28.3], [29.1, 31.7, -25.7, -20]]) quilt(drifts, random, x0, x1, z0, z1, top, 0.13);
    else quilt(drifts, random, b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, top, b.kind === 'cap' ? 0.34 : roof ? 0.17 : b.kind === 'walkway' ? 0.06 : 0.12);
  }
  for (const b of map.boxes) if (b.kind === 'concrete' && b.y + b.h > 0.5) quilt(drifts, random, b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, b.y + b.h, 0.09);
  const snow = surface('snow', preset.texture, Math.max(1, preset.anisotropy / 2));
  const blanket = new THREE.Mesh(drifts.build(), snowSkin(new THREE.MeshStandardMaterial({ map: snow.color, normalMap: snow.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1, metalness: 0 }), shared));
  blanket.castShadow = blanket.receiveShadow = true;
  group.add(blanket);

  const place = new THREE.Object3D();
  const many = (geometry, look, list, shadow = true) => {
    const mesh = new THREE.InstancedMesh(geometry, look, list.length);
    list.forEach(([x, y, z, sx, sy, sz, ry = 0, rz = 0, tint = 0xffffff], i) => {
      place.position.set(x, y, z);
      place.rotation.set(0, ry, rz, 'YXZ');
      place.scale.set(sx, sy, sz);
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
      mesh.setColorAt(i, new THREE.Color(tint));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const bags = [];
  for (const b of map.boxes.filter((q) => q.kind === 'bags')) {
    const long = b.w > b.d;
    const run = long ? b.w : b.d;
    const base = b.y + b.h - 1.05;
    for (let row = -1; row < 5; row += 1) for (const s of [-1, 1]) for (let i = 0; i < Math.floor(run / 0.56); i += 1) {
      const along = -run / 2 + 0.3 + i * 0.56 + (row % 2 ? 0.14 : 0);
      if (along > run / 2 - 0.24) continue;
      const side = s * (0.24 - row * 0.02);
      bags.push([b.x + (long ? along : side), base + 0.1 + row * 0.205, b.z + (long ? side : along), 0.315, 0.13, 0.24, (long ? 0 : Math.PI / 2) + (random() - 0.5) * 0.16, (random() - 0.5) * 0.08, new THREE.Color().setHSL(0.1, 0.16 + random() * 0.08, 0.27 + random() * 0.09)]);
    }
  }
  const bag = new THREE.SphereGeometry(1, preset.detail > 0.9 ? 12 : 8, preset.detail > 0.9 ? 8 : 5);
  const bp = bag.attributes.position;
  for (let i = 0; i < bp.count; i += 1) { const v = new THREE.Vector3().fromBufferAttribute(bp, i); const m = Math.max(Math.abs(v.x), Math.abs(v.z), 0.001); v.x *= 1 + 0.22 * (1 - m); v.multiplyScalar(1 / Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) ** 0.45); bp.setXYZ(i, v.x, v.y, v.z); }
  bag.computeVertexNormals();
  many(bag, dusted(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), shared, 0.95), bags);

  const spikes = [];
  const eaves = (x0, x1, z, y) => { for (let x = x0 + random(); x < x1; x += (0.24 + random() ** 2 * 1.7) / Math.max(0.6, preset.detail)) { const long = 0.12 + random() ** 2 * 0.62; spikes.push([x, y - long / 2, z, 0.022 + long * 0.045, long, 0.022 + long * 0.045]); } };
  const side = (z0, z1, x, y) => { for (let z = z0 + random(); z < z1; z += (0.24 + random() ** 2 * 1.7) / Math.max(0.6, preset.detail)) { const long = 0.12 + random() ** 2 * 0.62; spikes.push([x, y - long / 2, z, 0.022 + long * 0.045, long, 0.022 + long * 0.045]); } };
  for (const [x0, x1, z0, z1, y] of [[-12, 12, -26, -14, 3.94], [24, 36, -32, -20, 3.74], [-40, -27, 6, 26, 5], [19.6, 28.4, 7.8, 15.2, 3.28], [-33.4, -27.6, -32.9, -27.1, 7.5], [27.6, 33.4, 25.6, 31.4, 7.5]]) { eaves(x0, x1, z0 - 0.05, y); eaves(x0, x1, z1 + 0.05, y); side(z0, z1, x0 - 0.05, y); side(z0, z1, x1 + 0.05, y); }
  eaves(12, 24, -23.02, 3.6); eaves(12, 24, -20.98, 3.6); side(6.4, 29.6, -3.62, 2.12); side(6.4, 29.6, -0.38, 2.12);
  many(new THREE.ConeGeometry(1, 1, 6).rotateX(Math.PI), dusted(new THREE.MeshStandardMaterial({ color: 0xa9c6d6, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4 }), shared, 0), spikes, false);

  /* Lamp posts, the fence, the mast and the radar dish. */
  for (const [x, z, a] of LAMPS) {
    const y = snowAt(x, z);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    steel(new THREE.CylinderGeometry(0.055, 0.085, 4.6, 10), matrix(x, y + 2.2, z), 0x4a545b);
    steel(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8).rotateX(Math.PI / 2), matrix(x + s * 0.62, y + 4.44, z + c * 0.62, 1, 1, 1, a), 0x4a545b);
    put('panel', { x: x + s * 1.28, z: z + c * 1.28, y: y + 4.32, w: 0.34, h: 0.13, d: 0.34, turn: a, tint: 0x343c42 });
    strips.box({ x: x + s * 1.28, z: z + c * 1.28, y: y + 4.29, w: 0.26, h: 0.035, d: 0.26, bevel: 0.005, tint: 0xffb45e, power: 2.6, turn: a });
    glows.add(x + s * 1.28, y + 4.26, z + c * 1.28, 0xff9a40, 2.7, 0.55);
  }
  for (let p = -half + 2; p <= half - 2; p += rich ? 4 : 8) for (const [x, z] of [[p, -half - 0.25], [p, half + 0.25], [-half - 0.25, p], [half + 0.25, p]]) {
    const y = snowAt(x, z);
    put('panel', { x, z, y: y - 0.3, w: 0.1, h: 2.1, d: 0.1, bevel: 0.015, tint: 0x5b656b });
    if (Math.abs(p % 12) < 3.9) strips.box({ x, z, y: y + 1.82, w: 0.12, h: 0.07, d: 0.12, bevel: 0.01, tint: 0xff8a3a, power: 1.5 });
  }
  const cable = new Shape();
  for (const high of [0.75, 1.25, 1.7]) for (const s of [-1, 1]) for (let p = -half; p < half; p += 2) for (const along of [true, false]) {
    const [a, b] = [[p, s * (half + 0.25)], [p + 2, s * (half + 0.25)]].map(([u, v]) => (along ? new THREE.Vector3(u, 0, v) : new THREE.Vector3(v, 0, u)));
    a.y = snowAt(a.x, a.z) + high;
    b.y = snowAt(b.x, b.z) + high;
    const way = b.clone().sub(a);
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), new THREE.Vector3(1, way.length(), 1));
    if (rich) cable.add(new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1, true), m, 0x3f474c);
  }
  if (!cable.empty) group.add(new THREE.Mesh(cable.build(), dusted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), shared, 0.3)));
  const mast = (x, z, y, high) => {
    for (const [a, b] of [[-1, -1], [1, -1], [0, 1]]) steel(new THREE.CylinderGeometry(0.03, 0.045, high, 6), matrix(x + a * 0.32, y + high / 2, z + b * 0.3), 0x9a4a34);
    for (let i = 0; i < high / 0.8; i += 1) steel(new THREE.CylinderGeometry(0.016, 0.016, 0.98, 5).rotateZ(Math.PI / 2 + (i % 2 ? 0.7 : -0.7)), matrix(x, y + 0.4 + i * 0.8, z - 0.3 + (i % 3) * 0.12, 1, 1, 1, i * 2.1), 0xb8bdc0);
    glows.add(x, y + high + 0.1, z, 0xff3a2a, 3, 0.7);
  };
  /* Trim, vents, cables and painted bands on the outer walls. */
  for (const [x0, x1, z0, z1, y, band] of [[-12, 12, -26, -14, 4, 0xb0502a], [24, 36, -32, -20, 3.8, 0x8a5a2c]]) {
    for (const s of [0, 1]) {
      const [z, x] = [s ? z1 : z0, s ? x1 : x0];
      put('panel', { x: (x0 + x1) / 2, z, y: y - 0.34, w: x1 - x0 + 0.24, h: 0.52, d: 0.24, bevel: 0.04, tint: 0x3d464d });
      put('panel', { x, z: (z0 + z1) / 2, y: y - 0.34, w: 0.24, h: 0.52, d: z1 - z0 + 0.24, bevel: 0.04, tint: 0x3d464d });
      put('panel', { x: (x0 + x1) / 2, z: z + (s ? 0.05 : -0.05), y: 2.94, w: x1 - x0 + 0.06, h: 0.2, d: 0.03, bevel: 0.008, tint: band });
      put('panel', { x: x + (s ? 0.05 : -0.05), z: (z0 + z1) / 2, y: 2.94, w: 0.03, h: 0.2, d: z1 - z0 + 0.06, bevel: 0.008, tint: band });
    }
  }
  const vent = (x, z, y, axis, s) => {
    put('panel', { x, z, y, w: axis === 'x' ? 1.1 : 0.3, h: 0.8, d: axis === 'x' ? 0.3 : 1.1, tint: 0x6f7a82 });
    for (let i = 0; i < 6; i += 1) put('panel', { x: x + (axis === 'x' ? 0 : s * 0.16), z: z + (axis === 'x' ? s * 0.16 : 0), y: y + 0.09 + i * 0.115, w: axis === 'x' ? 0.94 : 0.04, h: 0.05, d: axis === 'x' ? 0.04 : 0.94, bevel: 0.008, tint: 0x22292e });
  };
  vent(0.9, -13.86, 1.5, 'x', 1); vent(10.2, -13.86, 1.5, 'x', 1); vent(-11, -26.2, 1.6, 'x', -1); vent(11, -26.2, 1.6, 'x', -1); vent(12.2, -22.6, 1.6, 'z', 1); vent(-12.2, -16.4, 1.6, 'z', -1); vent(26.4, -19.8, 1.5, 'x', 1); vent(36.2, -24, 1.5, 'z', 1); vent(23.8, -30, 1.5, 'z', -1); vent(-26.8, 21, 1.7, 'z', 1);
  for (const [x, z, high] of [[-1.6, -13.88, 3.6], [12.12, -24.6, 3.5], [36.1, -28.4, 3.3], [-12.12, -24.4, 3.5]]) for (const k of [0, 0.16]) steel(new THREE.CylinderGeometry(0.045, 0.045, high, 8), matrix(x + (Math.abs(z + 13.88) < 0.1 ? k : 0), high / 2, z + (Math.abs(z + 13.88) < 0.1 ? 0 : k)), k ? 0x8a5a34 : 0x59646c);
  mast(-9.6, -24.2, 4, 9);
  mast(34.4, -30.6, 3.8, 7);
  const bowl = new Shape();
  bowl.add(new THREE.SphereGeometry(1.7, 28, 8, 0, Math.PI * 2, 0, 0.72).translate(0, -1.7, 0).rotateX(-Math.PI / 2 + 0.5), matrix(0, 1.5, 0), 0xc9d0d4).add(new THREE.CylinderGeometry(0.05, 0.1, 1.6, 8), matrix(0, 0.75, 0.1), 0x59646c).add(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6).rotateX(Math.PI / 2 - 0.5), matrix(0, 1.72, -0.55), 0x4a545b).add(new THREE.SphereGeometry(0.1, 10, 8), matrix(0, 1.98, -1.05), 0xa04028);
  const dish = new THREE.Mesh(bowl.build(), dusted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide }), shared, 0.55));
  dish.position.set(-6.5, 4, -17);
  dish.castShadow = true;
  group.add(dish);
  moving.push((time) => { dish.rotation.y = Math.sin(time * 0.11) * 1.4; });

  return buildIce(map, group, shared, preset, random, moving);
}

/* Ice walls. Cracks spread as they are shot, and they grow back slowly. */
function buildIce(map, group, shared, preset, random, moving) {
  const skin = surface('ice', preset.texture, preset.anisotropy);
  const blocks = new Shape();
  const which = [];
  for (const b of map.ice) {
    const long = b.w > b.d;
    const run = long ? b.w : b.d;
    const thick = long ? b.d : b.w;
    const count = Math.max(5, Math.round(run / 0.42));
    for (let i = 0; i < count; i += 1) {
      const before = blocks.position.length / 3;
      const high = b.h * (0.86 + random() * 0.16);
      const crystal = new THREE.CylinderGeometry(0.2 + random() * 0.1, 0.36, high, 6, 4);
      const p = crystal.attributes.position;
      for (let k = 0; k < p.count; k += 1) {
        const t = p.getY(k) / high + 0.5;
        p.setXYZ(k, p.getX(k) * (0.9 + 0.2 * bumps(i * 3 + t * 4, 7)), p.getY(k) + (t > 0.99 ? (bumps(p.getX(k) * 5 + i, p.getZ(k) * 5) - 0.6) * 0.3 : 0), p.getZ(k) * Math.min(1.3, thick / 0.5));
      }
      const flat = crystal.toNonIndexed();
      flat.computeVertexNormals();
      const { uv } = flat.attributes;
      for (let k = 0; k < uv.count; k += 1) uv.setXY(k, uv.getX(k) * 0.35 + i * 0.13, (uv.getY(k) * high) / 5);
      const along = -run / 2 + ((i + 0.5) / count) * run;
      blocks.add(flat, matrix(b.x + (long ? along : 0), b.y + high / 2, b.z + (long ? 0 : along), 1, 1, 1, long ? 0 : Math.PI / 2, 0, (random() - 0.5) * 0.12), 0xffffff);
      for (let k = before; k < blocks.position.length / 3; k += 1) which.push(b.ice);
    }
  }
  const geometry = blocks.build();
  geometry.setAttribute('which', new THREE.Float32BufferAttribute(which, 1));
  const state = { hp: { value: new Float32Array(8).fill(1) }, grown: { value: new Float32Array(8).fill(1) } };
  const material = new THREE.MeshStandardMaterial({ map: skin.color, normalMap: skin.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.12, metalness: 0, envMapIntensity: 1.5, transparent: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, state);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float which; uniform float hp[8]; uniform float grown[8]; varying vec3 vSpot; varying float vWorn; varying float vThere;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xyz; int one = int(which + 0.5); vWorn = 1.0 - hp[one]; vThere = grown[one]; if (vThere < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot; varying float vWorn; varying float vThere; float crack = 0.0;\n${AIR}\n${COLD}`)
      .replace('#include <map_fragment>', `
        vec4 slab = texture2D(map, vMapUv); vec4 fine = texture2D(map, vMapUv * 2.7 + 0.31); vec4 inner = texture2D(map, vMapUv * 1.4 + normalize(vSpot - cameraPosition).xy * 0.06 + 0.6);
        crack = clamp(slab.r * (0.5 + vWorn) + fine.r * vWorn * 1.5, 0.0, 1.0);
        diffuseColor.rgb = mix(vec3(0.24, 0.46, 0.56), vec3(0.5, 0.7, 0.78), slab.g * 0.6 + inner.r * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.94, 0.98), crack);
        diffuseColor.a = (0.72 + 0.2 * slab.g + 0.25 * crack) * smoothstep(0.0, 0.6, vThere);`)
      .replace('#include <opaque_fragment>', `
        float cold = under(vSpot); outgoingLight = mix(outgoingLight, outgoingLight * 0.25 + warmth(vSpot, 0.0, 1.0) * diffuseColor.rgb, cold); outgoingLight += vec3(0.05, 0.2, 0.27) * (0.35 + 0.65 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0)) * (1.0 - cold * 0.4);
        #include <opaque_fragment>
        gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vSpot);`);
  };
  material.customProgramCacheKey = () => 'icewall';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  group.add(mesh);
  moving.push((time) => {
    const dt = Math.min(0.1, Math.max(0, time - (state.at ?? time)));
    state.at = time;
    map.ice.forEach((b) => { const g = state.grown.value; g[b.ice] = state.hp.value[b.ice] > 0 ? Math.min(1, g[b.ice] + dt / 1.2) : 0; });
  });
  return { set: (id, part) => { state.hp.value[id] = part; if (part <= 0) state.grown.value[id] = 0; } };
}
