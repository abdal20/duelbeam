import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* Characters that were sculpted and saved as GLB files (made by tools/characters). They share one skeleton with everyone else. */
export const HEROES = { astro: 1, cat: 1, dino: 1, bamboo: 1, gnash: 1, glitch: 1, foxy: 1, penguin: 1, yeti: 1, inferno: 1 };
export const isHero = (id) => Object.hasOwn(HEROES, id);

const ready = new Map();
const coming = new Map();
export const heroNow = (id) => ready.get(id) ?? null;
export function loadHero(id) {
  if (!isHero(id)) return Promise.resolve(null);
  if (!coming.has(id)) {
    coming.set(id, new GLTFLoader().loadAsync(`/heroes/${id}.glb?v=${HEROES[id]}`).then((file) => {
      const near = file.scene.getObjectByName('near');
      const far = file.scene.getObjectByName('far');
      for (const { geometry } of [near, far]) {
        geometry.setAttribute('kind', geometry.getAttribute('_kind'));
        geometry.deleteAttribute('_kind');
      }
      const { map, normalMap, roughnessMap } = near.material;
      for (const texture of [map, normalMap, roughnessMap]) texture.anisotropy = 4;
      const hero = { near: near.geometry, far: far.geometry, maps: { map, normalMap, roughnessMap, metalnessMap: roughnessMap, aoMap: roughnessMap }, names: near.skeleton.bones.map((b) => b.name), inverses: near.skeleton.boneInverses, rig: file.parser.json.extras.rig };
      ready.set(id, hero);
      return hero;
    }).catch(() => {
      coming.delete(id);
      return null;
    }));
  }
  return coming.get(id);
}
/* Looking through the shop puts every character on the graphics chip. This takes the ones off that a match doesn't need. They come back by themselves. */
export function restHeroes(keep) {
  for (const [id, hero] of ready) if (!keep.includes(id)) Object.values(hero.maps).forEach((map) => map.dispose());
}
export const loadHeroes = (ids) => Promise.all([...new Set(ids)].map(loadHero));

/* Faces on Glitch's screen. */
export const MOOD = { calm: 0, happy: 1, angry: 2, hurt: 3, heart: 4, static: 5, wink: 6 };
const SCREEN = /* glsl */`
  float slab(vec2 p, vec2 c, vec2 h, float r) { vec2 q = abs(p - c) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float line2(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  float faceShape(vec2 p, float mood, float blink) {
    vec2 q = vec2(abs(p.x), p.y); float d = 9.0;
    if (mood < 0.5) d = min(slab(q, vec2(0.36, 0.16), vec2(0.095, 0.25 * blink + 0.02), 0.09), line2(p, vec2(-0.16, -0.46), vec2(0.17, -0.42)) - 0.035);
    else if (mood < 1.5) { d = abs(length((q - vec2(0.36, 0.05)) * vec2(1.0, 1.0)) - 0.2) - 0.055; d = max(d, 0.09 - p.y); float m = abs(length(p - vec2(0.0, -0.22)) - 0.3) - 0.04; d = min(d, max(m, p.y + 0.3)); }
    else if (mood < 2.5) { d = slab(q, vec2(0.36, 0.12), vec2(0.13, 0.2 * blink + 0.02), 0.06); d = max(d, dot(q - vec2(0.36, 0.17), normalize(vec2(-0.55, 1.0)))); d = min(d, line2(vec2(q.x, p.y + 0.44 + 0.07 * abs(fract(p.x * 4.0) - 0.5) * 2.0 - 0.035), vec2(0.0), vec2(0.24, 0.0)) - 0.034); }
    else if (mood < 3.5) { vec2 e = q - vec2(0.36, 0.14); d = min(line2(e, vec2(-0.13), vec2(0.13)), line2(e, vec2(-0.13, 0.13), vec2(0.13, -0.13))) - 0.042; d = min(d, abs(length((p - vec2(0.0, -0.42)) * vec2(1.0, 1.25)) - 0.1) - 0.034); }
    else if (mood < 4.5) { vec2 e = (q - vec2(0.36, 0.1)) * 3.2; e.x = abs(e.x); e.y -= 0.1; d = (e.y > 0.0 && e.x < 0.6 ? length(e - vec2(0.27, 0.12)) - 0.34 : dot(e - vec2(0.56, 0.0), normalize(vec2(1.0, -0.85))) ) / 3.2; d = max(d, -p.y - 0.12); d = min(d, max(abs(length(p - vec2(0.0, -0.24)) - 0.24) - 0.036, p.y + 0.32)); }
    else if (mood > 5.5) { d = p.x > 0.0 ? line2(p, vec2(0.24, 0.12), vec2(0.5, 0.17)) - 0.045 : slab(p, vec2(-0.36, 0.16), vec2(0.095, 0.26), 0.09); d = min(d, max(abs(length((p - vec2(0.05, -0.24)) * vec2(1.0, 1.0)) - 0.25) - 0.038, p.y + 0.31)); }
    return d;
  }
  vec3 screenGlow(vec2 at, float mood, float blink, float t, float shake) {
    vec2 cell = vec2(44.0, 34.0); float tear = step(0.96 - shake * 0.5, rnd(vec2(floor(at.y * 9.0), floor(t * 14.0)))) * (rnd(vec2(floor(t * 14.0), 3.0)) - 0.5) * (0.12 + shake * 0.5); vec2 p = at + vec2(tear, 0.0);
    vec2 grid = (floor(p * cell) + 0.5) / cell; vec2 dotAt = fract(p * cell) - 0.5; float lamp = mix(smoothstep(0.52, 0.3, max(abs(dotAt.x), abs(dotAt.y))), 0.8, smoothstep(0.1, 0.35, fwidth(p.x * cell.x)));
    float edge = 0.03; float a = smoothstep(edge, -edge, faceShape(grid, mood, blink)); float b = smoothstep(edge, -edge, faceShape(grid + vec2(0.035, 0.0), mood, blink)); float c = smoothstep(edge, -edge, faceShape(grid - vec2(0.035, 0.0), mood, blink));
    vec3 tint = mood > 1.5 && mood < 3.5 ? vec3(1.0, 0.2, 0.3) : mood > 3.5 && mood < 4.5 ? vec3(1.0, 0.25, 0.6) : vec3(0.16, 0.9, 1.0); vec3 glow = tint * a + vec3(1.0, 0.1, 0.45) * max(0.0, b - a) * 0.6 + vec3(0.2, 0.3, 1.0) * max(0.0, c - a) * 0.6;
    if (mood > 4.5 && mood < 5.5) glow = vec3(rnd(grid + floor(t * 20.0)), rnd(grid * 1.7 + floor(t * 20.0)), rnd(grid * 2.3 + floor(t * 20.0))) * 0.8;
    float scan = 0.82 + 0.18 * sin(at.y * 60.0 + t * 7.0); vec3 back = vec3(0.012, 0.02, 0.05) + vec3(0.02, 0.05, 0.12) * smoothstep(1.2, 0.0, length(at)) * (0.7 + 0.3 * sin(at.y * 5.0 - t * 2.0));
    return (glow * 1.9 * scan + back) * lamp + glow * 0.16;
  }`;

export function heroMaterial(uniforms, maps) {
  const material = new THREE.MeshStandardMaterial({ ...maps, roughness: 1, metalness: 1, aoMapIntensity: 0.9 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying float vKind; varying vec3 vRaw; varying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vRaw = position;').replace('#include <project_vertex>', '#include <project_vertex>\nvHigh = transformed.y;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 lightColor; uniform float flash; uniform float rise; uniform float mood; uniform float blink; uniform float clock; uniform float shake; uniform float ghost;
        varying float vKind; varying vec3 vRaw; varying float vHigh;
        float speck(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.55); }
        ${SCREEN}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        int kind = int(vKind + 0.5);
        float edgeOn = rise * 2.1 - vHigh + speck(vRaw * 60.0) * 0.16;
        if (rise < 1.0 && edgeOn < 0.0) discard;
        if (ghost > 0.01) { vec2 g = floor(gl_FragCoord.xy); float d = fract(52.9829189 * fract(dot(g, vec2(0.06711056, 0.00583715)))); float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0); if (d < ghost - edge * 0.55) discard; }
        /* Threads and fur that are too fine for the texture. They fade out with distance. */
        float close = 1.0 - smoothstep(0.0006, 0.0022, length(fwidth(vRaw)));
        if (close > 0.0) {
          float thread = kind == 1 ? sin(vRaw.y * 2100.0) * sin((vRaw.x + vRaw.z) * 1500.0 + sin(vRaw.y * 2100.0)) * 0.09 : kind == 3 ? sin((vRaw.x + vRaw.y * 1.3 + vRaw.z) * 2300.0) * 0.06 : kind == 2 ? (speck(vRaw * vec3(900.0, 130.0, 900.0)) - 0.5) * 0.12 : 0.0;
          diffuseColor.rgb *= 1.0 + thread * close;
        }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vKind > 8.5) metalnessFactor = 0.0;')
      .replace('#include <emissivemap_fragment>', `
        float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float rim = pow(1.0 - facing, 3.0);
        /* Soft light at the edges: strong on fur and knitted cloth, weak on hard things. */
        totalEmissiveRadiance += (diffuseColor.rgb * 0.7 + 0.12) * rim * (kind == 2 ? 0.75 : kind == 1 ? 0.5 : kind == 7 || kind == 5 ? 0.0 : 0.3);
        totalEmissiveRadiance += diffuseColor.rgb * 0.05;
        if (kind == 5) totalEmissiveRadiance = screenGlow(vec2(vRaw.x / 0.128, (vRaw.y - 1.703) / 0.1), mood, blink, clock, shake);
        /* Lava: the metal channel says how hot each spot is. Slow waves of heat run through the cracks. */
        if (kind == 9) {
          float heat = texture2D(metalnessMap, vMetalnessMapUv).b;
          float flow = 0.72 + 0.28 * sin(vRaw.y * 9.0 - clock * 1.7 + sin(vRaw.x * 14.0 + clock * 0.9) * 1.4) + 0.12 * sin(clock * 5.3 + vRaw.z * 31.0);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, mix(vec3(1.0, 0.075, 0.008), vec3(1.0, 0.4, 0.045), smoothstep(0.4, 1.05, heat * flow)) * (0.45 + 1.55 * heat) * flow, smoothstep(0.06, 0.4, heat));
        }
        if (kind == 6) totalEmissiveRadiance = diffuseColor.rgb * (1.5 + 0.5 * sin(clock * 3.0));
        totalEmissiveRadiance += vec3(1.0, 0.75, 0.6) * flash * (0.12 + rim * 1.6);
        if (ghost > 0.01) totalEmissiveRadiance += vec3(0.5, 0.4, 1.0) * (0.15 + rim) * ghost;
        if (rise < 1.0) totalEmissiveRadiance += lightColor * smoothstep(0.24, 0.0, edgeOn) * 5.0;`);
  };
  material.customProgramCacheKey = () => 'hero';
  return material;
}

/* Sparks that rise from Inferno's crown and shoulders. The graphics chip moves them, so they cost next to nothing. */
const SPARKS = 34;
let sparkShape;
export function makeEmbers(uniforms) {
  if (!sparkShape) {
    sparkShape = new THREE.BufferGeometry();
    const seeds = Float32Array.from({ length: SPARKS * 4 }, (_, i) => ((Math.sin(i * 91.7 + 4.1) * 43758.5) % 1 + 1) % 1);
    sparkShape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    sparkShape.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
    sparkShape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.7, 0), 1.4);
  }
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { clock: uniforms.clock, rise: uniforms.rise, burst: uniforms.shake, from: { value: new THREE.Vector3(0, 1.86, 0) } },
    vertexShader: `attribute vec4 seed; uniform float clock; uniform float burst; uniform vec3 from; varying float vHot;
      void main() {
        float t = fract(clock * (0.32 + seed.x * 0.3) + seed.y); float turn = seed.z * 6.283; bool crown = seed.w < 0.68;
        vec3 at = crown ? from + vec3(cos(turn), 0.0, sin(turn)) * 0.085 : vec3(seed.x < 0.5 ? -0.31 : 0.31, from.y - 0.36, 0.0) + vec3(cos(turn), 0.0, sin(turn)) * 0.07;
        at.y += t * (0.45 + seed.x * 0.3) * (1.0 + burst * 0.9); at.xz += vec2(sin(clock * 2.1 + seed.z * 20.0), cos(clock * 1.7 + seed.y * 20.0)) * 0.07 * t + vec2(cos(turn), sin(turn)) * t * 0.09 * (1.0 + burst * 1.6);
        vHot = (1.0 - t) * smoothstep(0.0, 0.08, t) * (0.65 + 0.35 * sin(clock * 17.0 + seed.y * 40.0));
        vec4 view = modelViewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * view; gl_PointSize = clamp(projectionMatrix[1][1] * (0.5 + seed.z * 0.75) * (6.0 + burst * 4.0) / -view.z, 1.0, 14.0);
      }`,
    fragmentShader: `uniform float rise; varying float vHot; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5 || rise < 0.9) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.72, 0.28), vHot) * vHot * 1.6, smoothstep(0.5, 0.05, d)); }`,
  });
  return Object.assign(new THREE.Points(sparkShape, material), { frustumCulled: false, renderOrder: 4 });
}

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();

/* Moves everything that only sculpted characters have: eyes, lids, ears, the end of a tail, and Glitch's face. */
export function animateHero(model, { time, dt, id, speed, act, act1, act3, pull, sway }) {
  const { bones, rig, face, uniforms } = model;
  const { head } = bones;
  const onHead = (bone, spot, rx, ry, rz) => {
    bone.position.copy(at.set(spot[0], spot[1] - 1.145 - rig.neck, spot[2] + 0.005)).applyQuaternion(head.quaternion).add(head.position);
    bone.quaternion.copy(head.quaternion).multiply(turn.setFromEuler(euler.set(rx, ry, rz)));
  };
  const busy = model.kick > 0.05 || model.quiet < 0.5;
  const hurt = uniforms.flash.value > 0.12;
  if (time > (face.blinkAt ?? 0)) {
    face.blinkAt = time + 1.8 + Math.random() * 3.4;
    face.blinkFrom = time;
  }
  const b = (time - (face.blinkFrom ?? -9)) / 0.17;
  const closing = b < 1 ? Math.sin(b * Math.PI) : 0;
  face.narrow += ((hurt ? -0.55 : busy ? 0.32 : act === 'flex' || act === 'roar' || act === 'erupt' || act === 'snow' ? -0.3 : act === 'lick' || act === 'sly' ? 0.55 : 0) - face.narrow) * ease(14, dt);
  if (time > (face.lookAt ?? 0)) {
    face.lookAt = time + 0.7 + Math.random() * 2.2;
    face.to = busy || speed > 2 ? [0, 0] : [(Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.2];
  }
  face.eye[0] += (face.to[0] - face.eye[0]) * ease(20, dt);
  face.eye[1] += (face.to[1] - face.eye[1]) * ease(20, dt);
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    if (rig.eye) {
      const spot = [rig.eye[0] * s, rig.eye[1], rig.eye[2]];
      const shut = Math.max(-0.5, face.narrow + closing * (1.05 - face.narrow));
      onHead(bones[`eye${side}`], spot, face.eye[1], face.eye[0], 0);
      onHead(bones[`lid${side}`], spot, -shut, 0, 0);
    }
    if (rig.ear) {
      const flick = Math.max(0, Math.sin(time * 1.3 + s + id) - 0.93) * 5 * Math.sin(time * 34);
      onHead(bones[`ear${side}`], [rig.ear[0] * s, rig.ear[1], rig.ear[2]], pull * 0.35 + act3 * 0.1, 0, s * (flick * 0.35 - pull * 0.2));
    }
  }
  /* Sunglasses that slide down his beak, so he can look at you over them. */
  if (rig.prop === 'shades') {
    const down = act === 'shades' ? Math.min(1, act1 * 1.7) : 0;
    onHead(bones.jaw, [rig.jaw[0], rig.jaw[1] - down * 0.034, rig.jaw[2] - down * 0.03], -down * 0.16, 0, 0);
  }
  if (rig.tip) {
    const { back, tip } = bones;
    tip.position.copy(at.set(rig.tip[0] - rig.back[0], rig.tip[1] - rig.back[1], rig.tip[2] - rig.back[2])).applyQuaternion(back.quaternion).add(back.position);
    model.late ??= new THREE.Quaternion().copy(back.quaternion);
    model.late.slerp(back.quaternion, ease(7, dt));
    tip.quaternion.copy(model.late).multiply(turn.setFromEuler(euler.set(rig.sway === 'tail' ? -pull * 0.2 : pull * 0.3, sway, 0)));
  }
  if (model.embers) {
    model.embers.material.uniforms.from.value.set(rig.embers[0], rig.embers[1] - 1.145 - rig.neck, rig.embers[2]).applyQuaternion(head.quaternion).add(head.position);
    uniforms.shake.value += ((act === 'erupt' ? act1 : 0) - uniforms.shake.value) * ease(9, dt);
  }
  if (!rig.eye) {
    const mood = hurt ? MOOD.hurt : model.reload ? MOOD.calm : busy ? MOOD.angry : act === 'wave' ? MOOD.happy : act === 'glitch' ? (act1 > 0.85 ? MOOD.static : MOOD.wink) : act === 'heart' ? MOOD.heart : speed > 3.5 ? MOOD.happy : MOOD.calm;
    uniforms.mood.value = model.party?.mood ?? mood;
    uniforms.blink.value = 1 - closing;
    uniforms.shake.value = hurt ? 1 : act === 'glitch' ? act1 * 0.8 : 0.05;
  }
  uniforms.clock.value = time % 600;
}
