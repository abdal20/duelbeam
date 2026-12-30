import { THREE, carriedShape } from './scene.js';
import { SKIN, skinUniforms, setSkin } from './skins.js';
import { Shape } from './surfaces.js';
import { FINISHES, MAX_HP } from './rules.js';
import { groundAt } from './world-map.js';
import { styleOf } from './viewmodel.js';
import { isHero, heroNow, loadHero, heroMaterial, animateHero, makeEmbers } from './heroes.js';

const PART = { shell: 0, trim: 1, dark: 2, light: 3, metal: 5, plastic: 6, glow: 7, cloth: 8 };
const CARRY = 0.86;
const BONES = ['hips', 'chest', 'head', 'gun', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'back'];
/* Bones that only sculpted characters use. */
const MORE = ['handL', 'handR', 'curlL', 'curlR', 'jaw', 'eyeL', 'eyeR', 'lidL', 'lidR', 'earL', 'earR', 'tip'];
const THIGH = 0.43;
const SHIN = 0.42;
const ARM = 0.27;
const FORE = 0.27;
const ANKLE = 0.075;
/* Where shoulders, hips and hands sit. Sculpted characters bring their own numbers. */
const RIG = { shoulder: 0.232, high: 0.29, hip: 0.1, neck: 0.425, arm: ARM, fore: FORE + 0.02 };

const place = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const block = (w, h, d, bevel = 0.02) => new Shape().box({ x: 0, y: -h / 2, z: 0, w, h, d, bevel }).build();
const pipe = (top, bottom, h, sides = 14) => new THREE.CylinderGeometry(top, bottom, h, sides);
const ball = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);

/* A plain stand-in. It is only seen for the moment that a character's file is still loading. */
function buildBody() {
  const shape = new Shape();
  const bones = [];
  const parts = [];
  const tones = [];
  const tone = new THREE.Color();
  const add = (bone, part, geometry, matrix, color = 0) => {
    const before = shape.position.length;
    shape.add(geometry, matrix ?? place());
    for (let i = before; i < shape.position.length; i += 3) {
      bones.push(BONES.indexOf(bone), 0, 0, 0);
      parts.push(PART[part]);
      tone.set(color).toArray(tones, tones.length);
    }
    geometry.dispose();
  };
  add('hips', 'dark', pipe(0.13, 0.115, 0.16), place(0, 0.02, 0));
  add('hips', 'shell', block(0.27, 0.1, 0.22, 0.03), place(0, 0.05, 0));
  add('hips', 'trim', block(0.1, 0.16, 0.05), place(0, -0.02, -0.115, 1, 1, 1, 0.18));
  for (const s of [-1, 1]) {
    add('hips', 'trim', block(0.05, 0.15, 0.17), place(s * 0.155, -0.02, 0, 1, 1, 1, 0, 0, s * 0.12));
    add('hips', 'dark', ball(0.075), place(s * 0.1, -0.05, 0));
  }
  add('chest', 'dark', pipe(0.12, 0.1, 0.2), place(0, 0.02, 0));
  for (const y of [-0.03, 0.02, 0.07]) add('chest', 'trim', new THREE.TorusGeometry(0.113, 0.012, 6, 24), place(0, y, 0, 1, 1, 1, Math.PI / 2));
  add('chest', 'shell', block(0.38, 0.25, 0.26, 0.055), place(0, 0.235, 0.005));
  add('chest', 'shell', block(0.155, 0.17, 0.06, 0.028), place(0.094, 0.26, -0.135, 1, 1, 1, 0.14, -0.16));
  add('chest', 'shell', block(0.155, 0.17, 0.06, 0.028), place(-0.094, 0.26, -0.135, 1, 1, 1, 0.14, 0.16));
  add('chest', 'light', pipe(0.034, 0.034, 0.03, 20), place(0, 0.265, -0.165, 1, 1, 1, Math.PI / 2));
  add('chest', 'trim', new THREE.TorusGeometry(0.045, 0.011, 8, 24), place(0, 0.265, -0.163));
  add('chest', 'trim', block(0.24, 0.05, 0.1, 0.015), place(0, 0.13, -0.09));
  add('chest', 'trim', block(0.24, 0.24, 0.09, 0.03), place(0, 0.25, 0.155));
  for (const s of [-1, 1]) {
    add('chest', 'dark', pipe(0.03, 0.036, 0.16), place(s * 0.07, 0.27, 0.215));
    add('chest', 'light', pipe(0.02, 0.02, 0.012), place(s * 0.07, 0.186, 0.215));
    add('chest', 'light', block(0.09, 0.012, 0.012, 0.003), place(s * 0.13, 0.352, -0.115, 1, 1, 1, 0, 0, s * -0.3));
    add('chest', 'dark', ball(0.072), place(s * 0.225, 0.29, 0));
  }
  add('chest', 'dark', pipe(0.052, 0.07, 0.09), place(0, 0.39, 0));
  add('head', 'shell', ball(0.135, 24, 18), place(0, 0.115, 0.012, 0.94, 1.1, 1.05));
  add('head', 'dark', block(0.19, 0.1, 0.12, 0.035), place(0, 0.105, -0.082));
  add('head', 'light', block(0.165, 0.032, 0.03, 0.012), place(0, 0.118, -0.137));
  add('head', 'trim', block(0.13, 0.07, 0.09, 0.025), place(0, 0.022, -0.075));
  add('head', 'shell', block(0.035, 0.05, 0.2, 0.014), place(0, 0.255, 0.02));
  for (const s of [-1, 1]) {
    add('head', 'trim', pipe(0.045, 0.045, 0.035, 18), place(s * 0.128, 0.11, 0.012, 1, 1, 1, 0, 0, Math.PI / 2));
    add('head', 'dark', pipe(0.005, 0.007, 0.15, 6), place(s * 0.138, 0.2, 0.03, 1, 1, 1, 0.3));
  }
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    add(`arm${side}`, 'shell', ball(0.1, 18, 14), place(s * 0.02, -0.005, 0, 0.95, 0.95, 1.1));
    add(`arm${side}`, 'trim', new THREE.TorusGeometry(0.075, 0.012, 6, 22), place(s * 0.03, -0.055, 0, 1, 1, 1, Math.PI / 2));
    add(`arm${side}`, 'dark', pipe(0.047, 0.04, ARM), place(0, -ARM / 2, 0));
    add(`arm${side}`, 'dark', ball(0.05), place(0, -ARM, 0));
    add(`fore${side}`, 'shell', pipe(0.054, 0.045, 0.17, 10), place(0, -0.12, 0));
    add(`fore${side}`, 'dark', pipe(0.036, 0.034, FORE), place(0, -FORE / 2, 0));
    add(`fore${side}`, 'light', pipe(0.0475, 0.0465, 0.012, 16), place(0, -0.19, 0));
    add(`fore${side}`, 'dark', ball(0.04, 12, 9), place(0, -FORE - 0.012, 0, 0.8, 1.15, 1));
    add(`fore${side}`, 'trim', block(0.034, 0.05, 0.026, 0.01), place(s * 0.022, -FORE + 0.012, 0));
    for (let f = 0; f < 4; f += 1) {
      add(`fore${side}`, 'dark', ball(0.0135, 8, 6), place(s * 0.014, -FORE - 0.052, -0.027 + f * 0.018, 1, 1.5, 0.8, 0, 0, s * 0.5));
      add(`fore${side}`, 'dark', ball(0.0125, 8, 6), place(-s * 0.012, -FORE - 0.06, -0.027 + f * 0.018, 1.5, 1, 0.8));
    }
    add(`fore${side}`, 'dark', ball(0.0135, 8, 6), place(-s * 0.03, -FORE - 0.02, -0.02, 0.9, 1.9, 0.9, 0, 0, s * 0.3));
    add(`thigh${side}`, 'dark', pipe(0.054, 0.046, THIGH), place(0, -THIGH / 2, 0));
    add(`thigh${side}`, 'shell', block(0.13, 0.27, 0.14, 0.04), place(s * 0.008, -0.17, -0.012));
    add(`thigh${side}`, 'trim', block(0.02, 0.13, 0.08, 0.008), place(s * 0.078, -0.17, 0));
    add(`shin${side}`, 'dark', ball(0.057), place(0, 0, 0));
    add(`shin${side}`, 'trim', block(0.09, 0.1, 0.05, 0.022), place(0, 0, -0.055));
    add(`shin${side}`, 'dark', pipe(0.044, 0.036, SHIN), place(0, -SHIN / 2, 0));
    add(`shin${side}`, 'shell', block(0.112, 0.25, 0.125, 0.036), place(0, -0.2, -0.008));
    add(`shin${side}`, 'light', block(0.012, 0.13, 0.012, 0.004), place(0, -0.2, -0.074));
    add(`foot${side}`, 'dark', ball(0.045), place(0, 0, 0));
    add(`foot${side}`, 'shell', block(0.115, 0.07, 0.2, 0.028), place(0, -0.022, -0.045));
    add(`foot${side}`, 'trim', block(0.105, 0.05, 0.09, 0.02), place(0, -0.032, -0.16));
    add(`foot${side}`, 'dark', block(0.122, 0.022, 0.29, 0.008), place(0, -0.062, -0.055));
  }
  const geometry = shape.build();
  geometry.deleteAttribute('color');
  geometry.deleteAttribute('lift');
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bones.map((_, i) => (i % 4 ? 0 : 1)), 4));
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 3));
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(parts, 1));
  return geometry;
}

let plain;
const bodyOf = () => (plain ??= buildBody());
const shadowShape = new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2);
const ringShape = new THREE.RingGeometry(0.42, 0.48, 40).rotateX(-Math.PI / 2);
const bubbleShape = new THREE.IcosahedronGeometry(1, 4);
const shadowMap = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const fill = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, '#fff');
  fill.addColorStop(0.45, '#fff9');
  fill.addColorStop(1, '#fff0');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
})();

function nameTag() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  sprite.scale.set(1.25, 0.352, 1);
  sprite.position.y = 2.12;
  sprite.renderOrder = 6;
  sprite.layers.set(1);
  let last = '';
  sprite.write = (name, hp) => {
    if (last === `${name}${hp}`) return;
    last = `${name}${hp}`;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 72);
    ctx.font = '600 34px Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#120d19';
    ctx.strokeText(name, 128, 36, 246);
    ctx.fillStyle = '#f4eee2';
    ctx.fillText(name, 128, 36, 246);
    ctx.fillStyle = '#120d19';
    ctx.fillRect(48, 50, 160, 14);
    ctx.fillStyle = '#ff5a47';
    ctx.fillRect(51, 53, 154 * (hp / MAX_HP), 8);
    map.needsUpdate = true;
  };
  return sprite;
}

export function armorUniforms(look) {
  const uniforms = skinUniforms();
  setSkin(uniforms, look, 0.55);
  return Object.assign(uniforms, {
    shellColor: { value: new THREE.Color(look.shell) }, trimColor: { value: new THREE.Color(look.trim) }, lightColor: { value: new THREE.Color(0x7fd4ff) },
    flash: { value: 0 }, rise: { value: 1 }, mood: { value: 0 }, blink: { value: 1 }, clock: { value: 0 }, shake: { value: 0 }, ghost: { value: 0 },
  });
}

export function armorMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float part;\nattribute vec3 tone;\nvarying vec3 vTone;\nvarying vec3 vSkinP;\nvarying vec3 vSkinN;\nvarying float vEdge;\nvarying float vPart;\nvarying vec3 vRaw;\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part;\nvTone = tone;\nvSkinP = position;\nvSkinN = normal;\nvEdge = 0.0;\nvRaw = position;').replace('#include <project_vertex>', '#include <project_vertex>\nvHigh = transformed.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 shellColor; uniform vec3 trimColor; uniform vec3 lightColor; uniform float flash; uniform float rise; uniform float ghost;
        varying vec3 vTone; varying float vPart; varying vec3 vRaw;
        ${SKIN} varying float vHigh;
        float speck(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.55); }`)
      .replace('#include <map_fragment>', `
        int kind = int(vPart + 0.5);
        float edgeOn = rise * 2.1 - vHigh + speck(vRaw * 60.0) * 0.16;
        if (rise < 1.0 && edgeOn < 0.0) discard;
        if (ghost > 0.01) { vec2 g = floor(gl_FragCoord.xy); float d = fract(52.9829189 * fract(dot(g, vec2(0.06711056, 0.00583715)))); float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0); if (d < ghost - edge * 0.55) discard; }
        float wear = speck(vRaw * 34.0) * 0.5 + speck(vRaw * 90.0 + 3.0) * 0.5;
        skinGlow = vec3(0.0); skinHigh = 0.0;
        if (kind == 0) readSkin(saturate(dot(normalize(vNormal), normalize(vViewPosition))));
        diffuseColor.rgb = kind == 0 ? skinColor : kind > 4 ? vTone : kind == 1 ? trimColor * (0.8 + wear * 0.2) : vec3(0.045, 0.04, 0.05) + wear * 0.012;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kind == 0 ? skinRough + wear * 0.05 : (kind == 1 ? 0.4 : kind == 5 ? 0.22 : kind == 6 ? 0.28 : kind == 8 ? 0.86 : 0.55) + wear * 0.14;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kind == 0 ? skinMetal : kind == 1 ? 0.75 : kind == 5 ? 1.0 : kind == 6 || kind == 8 ? 0.0 : 0.4;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (kind == 0) normal = skinBump(normal, -vViewPosition);')
      .replace('#include <emissivemap_fragment>', `
        if (kind == 3) totalEmissiveRadiance += lightColor * 2.6;
        if (kind == 7) totalEmissiveRadiance += vTone * 1.5;
        totalEmissiveRadiance += skinGlow;
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5) * (kind == 8 ? 0.35 : 1.0);
        totalEmissiveRadiance += (shellColor * 0.5 + 0.35) * rim * 0.55 + (kind == 0 ? shellColor * 0.07 : vec3(0.0));
        totalEmissiveRadiance += vec3(1.0, 0.75, 0.6) * flash * (0.12 + rim * 1.6);
        if (ghost > 0.01) totalEmissiveRadiance += vec3(0.5, 0.4, 1.0) * (0.15 + rim) * ghost;
        if (rise < 1.0) totalEmissiveRadiance += lightColor * smoothstep(0.24, 0.0, edgeOn) * 5.0;`);
  };
  material.customProgramCacheKey = () => 'fighter';
  return material;
}

function bubbleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec3 vN; varying vec3 vE; varying vec3 vP; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float time; varying vec3 vN; varying vec3 vE; varying vec3 vP;
      float hex(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.866)), p.x); }
      void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vE))), 2.6); vec2 p = vec2(atan(vP.z, vP.x) * 4.0, vP.y * 5.0); vec2 r = vec2(1.0, 1.732); vec2 a = mod(p, r) - r * 0.5; vec2 b = mod(p - r * 0.5, r) - r * 0.5; float d = min(hex(a), hex(b)); float line = smoothstep(0.42, 0.5, d);
        float band = 0.5 + 0.5 * sin(vP.y * 7.0 - time * 5.0); gl_FragColor = vec4(vec3(0.25, 0.7, 1.0) * (rim * 1.3 + line * (0.12 + 0.35 * band) * (0.3 + rim)), 1.0); }`,
  });
}

/* Swaps the simple body for the sculpted one. Until its file is here, the simple body is shown. */
function becomeHero(model, hero) {
  if (model.gone) return;
  const old = model.mesh;
  const material = heroMaterial(model.uniforms, hero.maps);
  const list = hero.names.map((name) => model.bones[name]);
  const mesh = new THREE.SkinnedMesh(hero.near, material);
  mesh.add(...list);
  mesh.bind(new THREE.Skeleton(list, hero.inverses), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = old.frustumCulled;
  mesh.visible = old.visible;
  mesh.layers.mask = old.layers.mask;
  old.skeleton.dispose();
  old.material.dispose();
  model.group.remove(old);
  model.group.add(mesh);
  if (hero.rig.embers) {
    model.embers = makeEmbers(model.uniforms);
    model.group.add(model.embers);
  }
  Object.assign(model, { mesh, hero, rig: hero.rig, back: hero.rig.sway, face: { narrow: 0, eye: [0, 0], to: [0, 0] } });
}

/* Far characters use the lighter shape. The gap between the two limits stops it from flickering. */
export function detailFor(model, far) {
  if (!model.hero) return;
  if (model.embers) model.embers.visible = far < 24;
  const { near, far: light } = model.hero;
  if (model.mesh.geometry === near ? far > 11 : far < 9.5) model.mesh.geometry = model.mesh.geometry === near ? light : near;
}

export function makeFighter(finish, outfit = 'astro') {
  const look = FINISHES[finish] ?? FINISHES.bone;
  const uniforms = armorUniforms(look);
  const bones = Object.fromEntries([...BONES, ...MORE].map((name) => [name, new THREE.Bone()]));
  const list = BONES.map((name) => bones[name]);
  const mesh = new THREE.SkinnedMesh(bodyOf(), armorMaterial(uniforms));
  mesh.add(...list);
  mesh.bind(new THREE.Skeleton(list, list.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
  mesh.castShadow = mesh.receiveShadow = true;
  const carry = new THREE.Mesh(carriedShape('pulse').geometry, armorMaterial({ ...uniforms, skinScale: { value: 1 } }));
  carry.scale.setScalar(CARRY);
  carry.castShadow = true;
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({ color: 0, map: shadowMap, transparent: true, opacity: 0.6, depthWrite: false }));
  shadow.renderOrder = 1;
  const ring = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8ff3e).multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.position.y = 0.03;
  const bubble = new THREE.Mesh(bubbleShape, bubbleMaterial());
  bubble.position.y = 0.92;
  bubble.scale.set(0.66, 1.08, 0.66);
  bubble.renderOrder = 5;
  const tag = nameTag();
  group.add(mesh, carry, shadow, ring, bubble, tag);
  const model = {
    outfit, rig: RIG, back: undefined, swing: 0, carry, holding: null, tip: new THREE.Vector3(0, 0, -0.5), reach: 0.12,
    group, mesh, bones, uniforms, shadow, ring, bubble, tag, look, phase: Math.random(), vx: 0, vz: 0, spin: 0, land: 0, fall: 0, air: 0, kick: 0, twist: 0, lean: 0, side: 0, planted: [true, true], lift: [0, 0],
    feet: [new THREE.Vector3(-0.13, ANKLE, 0), new THREE.Vector3(0.13, ANKLE, 0)],
  };
  if (isHero(outfit)) {
    if (heroNow(outfit)) becomeHero(model, heroNow(outfit));
    else model.wait = loadHero(outfit).then((hero) => hero && becomeHero(model, hero));
  }
  return model;
}

export function arm(model, id) {
  if (model.holding === id) return;
  model.holding = id;
  const { geometry, muzzle, y } = carriedShape(id);
  model.carry.geometry = geometry;
  model.tip.set(0, y * CARRY, 0.1 - muzzle * CARRY);
  model.style = styleOf(id);
  model.stance = STANCE[model.style] ?? STANCE.rifle;
  model.draw = model.holdingOnce ? 1 : 0;
  model.holdingOnce = true;
  model.reach = ['pistol', 'revolver', 'onehand'].includes(model.style) ? -0.09 : Math.min(0.2, Math.max(-0.05, muzzle * 0.36 - 0.13));
}

export function dropFighter(model) {
  const { group, tag, mesh } = model;
  model.gone = true;
  tag.material.map.dispose();
  mesh.skeleton.dispose();
  group.traverse((o) => o.material?.dispose());
  group.removeFromParent();
}

const V = Array.from({ length: 18 }, () => new THREE.Vector3());
const basis = new THREE.Matrix4();
const euler = new THREE.Euler();
const tilt = new THREE.Quaternion();
const basisTurn = new THREE.Quaternion();
const sideways = new THREE.Vector3(1, 0, 0);
const [xAxis, yAxis, zAxis] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

function hang(bone, from, to, front) {
  bone.position.copy(from);
  yAxis.subVectors(from, to).normalize();
  xAxis.crossVectors(yAxis, front).normalize();
  zAxis.crossVectors(xAxis, yAxis);
  bone.quaternion.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
}

/* Both halves of an arm turn around the same elbow axis, so soft sleeves don't twist. */
function hangArm(upper, lower, shoulder, elbow, wrist) {
  const a = V[14].subVectors(shoulder, elbow).normalize();
  const b = V[15].subVectors(elbow, wrist).normalize();
  const hinge = V[16].crossVectors(a, b);
  if (hinge.lengthSq() < 0.002) hinge.crossVectors(a, BACK);
  hinge.normalize();
  for (const [bone, from, y] of [[upper, shoulder, a], [lower, elbow, b]]) {
    bone.position.copy(from);
    zAxis.crossVectors(hinge, y);
    bone.quaternion.setFromRotationMatrix(basis.makeBasis(hinge, y, zAxis));
  }
}

/* How a hand sits on a weapon: the right one around the grip, the left one under the front or around the right hand. */
const GRIP = {
  R: new THREE.Quaternion().setFromEuler(new THREE.Euler(1.25, 0, 0)),
  L: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.6, 0, 0.8), new THREE.Vector3(0.8, 0, 0.6))),
  both: new THREE.Quaternion().setFromEuler(new THREE.Euler(1.05, 0.25, 0.35)),
};
const SMALL = ['pistol', 'revolver', 'onehand'];
const palm = new THREE.Quaternion();
const relaxed = new THREE.Quaternion();

function bend(from, target, upper, lower, pole, joint) {
  const way = V[12].subVectors(target, from);
  const far = Math.min(upper + lower - 0.004, Math.max(Math.abs(upper - lower) + 0.02, way.length()));
  way.normalize();
  target.copy(from).addScaledVector(way, far);
  const along = (upper * upper - lower * lower + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const side = V[13].copy(pole).addScaledVector(way, -pole.dot(way)).normalize();
  return joint.copy(from).addScaledVector(way, along).addScaledVector(side, out);
}

/* x, y, z: where the gun sits against the body. run: how it is carried while running (pitch, yaw, roll, drop). */
const STANCE = {
  rifle: { x: 0.1, y: -0.03, z: -0.36, run: [-0.5, 0.75, 0.25, 0.1] }, smg: { x: 0.09, y: -0.05, z: -0.38, run: [-0.35, 0.6, 0.3, 0.08] },
  sniper: { x: 0.1, y: -0.01, z: -0.34, run: [-0.55, 0.8, 0.2, 0.12] }, shotgun: { x: 0.1, y: -0.04, z: -0.34, run: [0.7, 0.55, 0.3, 0.06] }, lever: { x: 0.1, y: -0.04, z: -0.34, run: [0.7, 0.55, 0.3, 0.06] },
  heavy: { x: 0.15, y: -0.2, z: -0.27, run: [-0.15, 0.25, 0.1, 0.03] }, launcher: { x: 0.16, y: -0.15, z: -0.29, run: [-0.2, 0.3, 0.15, 0.04] }, bow: { x: 0.08, y: -0.03, z: -0.36, run: [-0.3, 0.6, 0.6, 0.08] },
  pistol: { x: 0.03, y: 0.02, z: -0.46, run: [0.75, 0.2, 0.1, 0.08] }, revolver: { x: 0.03, y: 0.02, z: -0.45, run: [0.8, 0.2, 0.1, 0.06] }, onehand: { x: 0.12, y: -0.04, z: -0.42, run: [0.5, 0.3, 0.3, 0.1] },
  energy: { x: 0.09, y: -0.05, z: -0.36, run: [-0.4, 0.65, 0.25, 0.09] }, toy: { x: 0.1, y: -0.08, z: -0.36, run: [-0.25, 0.5, 0.35, 0.08] },
};
/* What a character does while standing around: how often, and which of look, check, hop, wave, shrug. */
const HABITS = { astro: ['wave', 'hop', 'check'], cat: ['lick', 'shrug', 'look'], dino: ['roar', 'hop', 'look'], gnash: ['flex', 'look', 'check'], bamboo: ['chew', 'shrug', 'look'], glitch: ['glitch', 'wave', 'heart'], foxy: ['sly', 'look', 'check'], penguin: ['shades', 'look', 'shades', 'check'], yeti: ['snow', 'wave', 'hop'], inferno: ['erupt', 'look', 'flex'] };
const BACK = new THREE.Vector3(0, 0, 1);
const KNEE = new THREE.Vector3(0, 0.1, -1);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export function poseFighter(model, map, { x, y, z, yaw, pitch }, time, dt, id, events) {
  const { group, bones, feet, rig } = model;
  const [dx, dz] = [x - group.position.x, z - group.position.z];
  const jumped = Math.hypot(dx, dz) > 1.2 || dt <= 0;
  const turned = Math.atan2(Math.sin(yaw - group.rotation.y), Math.cos(yaw - group.rotation.y));
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const wantX = jumped ? 0 : (dx * c - dz * s) / dt;
  const wantZ = jumped ? 0 : (dx * s + dz * c) / dt;
  const before = model.vz;
  model.vx += (wantX - model.vx) * ease(12, dt);
  model.vz += (wantZ - model.vz) * ease(12, dt);
  model.spin += ((jumped ? 0 : turned / dt) - model.spin) * ease(10, dt);
  const floor = groundAt(map, x, z, y);
  const high = y - floor;
  const speedY = jumped ? 0 : (y - group.position.y) / dt;
  const flying = high > 0.12;
  if (flying) model.fall = Math.min(model.fall, speedY);
  else {
    if (model.fall < -3) {
      model.land = Math.min(1, -model.fall / 11);
      events?.landed(x, y, z, model.land);
    }
    model.fall = 0;
  }
  model.air += ((flying ? 1 : 0) - model.air) * ease(flying ? 14 : 20, dt);
  model.land *= Math.exp(-dt * 7);
  model.kick *= Math.exp(-dt * 13);
  model.quiet = (model.quiet ?? 3) + dt;
  model.draw = Math.max(0, (model.draw ?? 0) - dt * 3.2);
  if (model.reload) {
    model.reload.age += dt;
    if (model.reload.age >= model.reload.time) model.reload = null;
  }
  group.position.set(x, y, z);
  group.rotation.y = yaw;

  const speed = Math.hypot(model.vx, model.vz);
  const moving = Math.min(1, speed / 1.2);
  const drive = speed + Math.min(1.4, Math.abs(model.spin) * 0.35) * (1 - moving);
  const duty = 0.62 - Math.min(0.2, speed * 0.04);
  const cycle = Math.max(0.46, 0.95 - drive * 0.1);
  const stride = Math.min(1.02, speed * duty * cycle);
  if (drive > 0.15) model.phase = (model.phase + dt / cycle) % 1;
  const [wayX, wayZ] = speed > 0.05 ? [model.vx / speed, model.vz / speed] : [0, -1];
  let twist = Math.atan2(-model.vx, -model.vz);
  if (Math.abs(twist) > Math.PI / 2) twist -= Math.sign(twist) * Math.PI;
  model.twist += (Math.max(-0.75, Math.min(0.75, twist)) * moving - model.twist) * ease(9, dt);
  model.lean += (Math.max(-0.2, Math.min(0.24, -model.vz * 0.035 - (model.vz - before) * 0.18)) - model.lean) * ease(9, dt);
  model.side += (Math.max(-0.14, Math.min(0.14, -model.vx * 0.025)) - model.side) * ease(9, dt);

  const calm = speed < 0.3 && !flying && model.quiet > 2.5 && !model.reload ? 1 : 0;
  model.idle = calm ? (model.idle ?? 0) + dt : 0;
  const habits = HABITS[model.outfit] ?? HABITS.astro;
  const turnTime = 6.5 + (id % 4);
  const turnNo = Math.floor(model.idle / turnTime);
  const into = turnNo > 0 ? (model.idle % turnTime) / 2.4 : 1;
  /* party: a victory move. It says where the body, the free hand, the weapon and the feet go. */
  const { party } = model;
  const act = party ? '' : into < 1 ? habits[(turnNo + id) % habits.length] : '';
  const act1 = act ? Math.sin(into * Math.PI) : 0;
  const act3 = act ? Math.sin(into * Math.PI * 6) * act1 : 0;
  const wave = model.phase * Math.PI * 4;
  const bob = Math.cos(wave + 0.7) * 0.026 * moving;
  const breath = Math.sin(time * 1.9 + id) * 0.006 * (1 - moving);
  const crouch = 0.035 + moving * 0.03 + model.land * 0.24 + model.air * 0.02;
  const hips = V[0].set(0, 0.95 - crouch + bob + breath + (act === 'hop' ? Math.abs(act3) * 0.09 - act1 * 0.06 : 0), model.lean * -0.12);
  euler.set(-model.lean * 0.5, model.twist * 0.8, model.side * 0.6 + Math.sin(wave / 2) * 0.03 * moving);
  if (party) {
    hips.x += party.hip[0];
    hips.y += party.hip[1];
    hips.z += party.hip[2];
    euler.set(party.turn[0], party.turn[1], party.turn[2], 'YXZ');
  }
  bones.hips.position.copy(hips);
  bones.hips.quaternion.setFromEuler(euler);
  euler.order = 'XYZ';

  for (let i = 0; i < 2; i += 1) {
    const sign = i ? 1 : -1;
    const part = (model.phase + i * 0.5) % 1;
    const standing = part < duty;
    const foot = feet[i];
    const target = V[1];
    const wide = 0.115 + (rig.hip - 0.1) + (1 - moving) * 0.035;
    let lift = 0;
    let push = 0;
    if (drive > 0.15) {
      if (standing) push = 0.5 - part / duty;
      else {
        const t = (part - duty) / (1 - duty);
        push = -0.5 + t * t * (3 - 2 * t);
        lift = Math.sin(t * Math.PI) * (0.07 + Math.min(0.17, speed * 0.035));
      }
      if (standing && !model.planted[i] && !flying && speed > 1) events?.stepped(x, y, z, speed);
      model.planted[i] = standing;
    }
    target.set(sign * wide * Math.cos(model.twist * 0.6) + wayX * stride * push, 0, (i ? -0.05 : 0.07) * (1 - moving) + wayZ * stride * push);
    const ground = flying ? 0 : groundAt(map, x + target.x * c + target.z * s, z - target.x * s + target.z * c, y) - y;
    const step = Math.max(-0.3, Math.min(0.36, ground));
    model.lift[i] += (step - model.lift[i]) * ease(18, dt);
    target.y = ANKLE + model.lift[i] + lift;
    const rising = speedY > 0 ? 1 : 0.55;
    if (party) {
      const f = party.feet?.[i] ?? [sign * 0.16, 0, i ? 0.05 : -0.05];
      target.set(f[0], ANKLE + f[1], f[2]);
      if (party.turn[1]) target.applyAxisAngle(yAxis.set(0, 1, 0), party.turn[1] * (party.free || (party.up ?? 0) > 0.2 ? 1 : 0.35));
    } else target.lerp(V[2].set(sign * 0.13, i ? 0.42 * rising : 0.24, i ? -0.2 : 0.2), model.air);
    if (jumped) foot.copy(target);
    else foot.lerp(target, drive > 0.15 || flying ? ease(42, dt) : ease(12, dt));
    const hip = V[3].set(sign * rig.hip, -0.05, 0).applyQuaternion(bones.hips.quaternion).add(hips);
    const ankle = V[4].copy(foot);
    const pole = V[5].copy(KNEE);
    pole.x += sign * 0.12 - Math.sin(model.twist) * 0.8;
    const knee = bend(hip, ankle, THIGH, SHIN, pole, V[6]);
    const side = i ? 'R' : 'L';
    hang(bones[`thigh${side}`], hip, knee, BACK);
    hang(bones[`shin${side}`], knee, ankle, BACK);
    bones[`foot${side}`].position.copy(ankle);
    const toe = drive > 0.15 && !standing ? -Math.sin(((part - duty) / (1 - duty)) * Math.PI * 1.3) * 0.5 * moving : 0;
    bones[`foot${side}`].quaternion.setFromEuler(euler.set(toe * (model.vz > 0.5 ? -0.6 : 1) - model.air * 0.45, -sign * 0.1 + model.twist * 0.7, 0));
  }

  const chest = V[7].set(0, 0.17, 0).applyQuaternion(bones.hips.quaternion).add(hips);
  bones.chest.position.copy(chest);
  bones.chest.quaternion.setFromEuler(euler.set(pitch * 0.4 - model.lean + model.kick * 0.09 - model.land * 0.25, -0.16 + model.twist * 0.18, model.side, 'YXZ'));
  euler.order = 'XYZ';
  if (party) bones.chest.quaternion.copy(bones.hips.quaternion).multiply(basisTurn.setFromEuler(euler.set(party.chest[0], party.chest[1], party.chest[2])));
  bones.head.position.set(0, rig.neck, -0.005).applyQuaternion(bones.chest.quaternion).add(chest);
  bones.head.quaternion.setFromEuler(euler.set(pitch * 0.85 - model.lean * 0.3 + (model.reload ? 0.28 : 0) * -1 + (act === 'check' ? -act1 * 0.35 : 0) + (act === 'chew' ? act3 * 0.07 : act === 'lick' ? act3 * 0.13 - act1 * 0.16 : act === 'roar' ? act1 * 0.34 + act3 * 0.05 : act === 'shades' ? act1 * -0.2 : act === 'snow' ? act1 * 0.5 : act === 'erupt' ? act1 * 0.42 + act3 * 0.07 : act === 'sly' ? act1 * -0.12 : 0), act === 'glitch' || act === 'roar' ? act3 * 0.22 : act === 'snow' ? act3 * 0.16 : act === 'shades' ? Math.sin(into * Math.PI * 2) * 0.22 * act1 : act === 'sly' ? act1 * -0.42 : act === 'lick' ? act1 * 0.24 : act === 'flex' ? act1 * 0.55 : act === 'look' ? Math.sin(into * Math.PI * 2) * 0.85 : 0, model.side * 0.3 + (act === 'shrug' ? act3 * 0.16 : 0) + (act === 'chew' ? act1 * 0.14 : act === 'heart' || act === 'lick' ? act1 * 0.22 : act === 'glitch' ? act1 * 0.12 : act === 'sly' ? act1 * 0.2 + act3 * 0.04 : 0)));

  if (party) bones.head.quaternion.copy(bones.chest.quaternion).multiply(basisTurn.setFromEuler(euler.set(party.head[0], party.head[1], party.head[2])));

  let pull = 0;
  let sway = 0;
  if (model.back) {
    const pulled = Math.max(-0.15, Math.min(1.15, -model.vz * 0.17 + (speedY < 0 ? -speedY * 0.06 : 0))) + 0.06 + Math.sin(time * 5.2 + id) * 0.035 * (0.4 + moving);
    model.swing += (pulled - model.swing) * ease(6, dt);
    pull = model.swing;
    sway = Math.sin(time * 2.4 + id - 0.9) * 0.3 + Math.sin(wave / 2 - 0.7) * 0.35 * moving;
    const { back } = bones;
    if (model.back === 'tail') {
      back.position.set(0, rig.back ? rig.back[1] - 0.975 : 0.02, rig.back ? rig.back[2] : 0.1).applyQuaternion(bones.hips.quaternion).add(hips);
      back.quaternion.setFromEuler(euler.set(-model.swing * 0.35, Math.sin(time * 2.4 + id) * 0.22 + Math.sin(wave / 2) * 0.3 * moving, 0));
    } else {
      if (model.back === 'ponytail') back.position.set(0, rig.back[1] - 1.145 - rig.neck, rig.back[2] + 0.005).applyQuaternion(bones.head.quaternion).add(bones.head.position);
      else if (model.back === 'cape') back.position.set(0, 0.385, 0.26).applyQuaternion(bones.chest.quaternion).add(chest);
      else back.position.set(0, 0.17, 0.17).applyQuaternion(bones.head.quaternion).add(bones.head.position);
      back.quaternion.setFromEuler(euler.set(-model.swing * (model.back === 'cape' ? 0.8 : model.back === 'ponytail' ? 0.6 : 1.1), 0, Math.sin(time * 3.1 + id) * 0.05));
    }
  }

  const stance = model.stance ?? STANCE.rifle;
  const r = model.reload ? model.reload.age / model.reload.time : 0;
  const busy = model.reload ? Math.min(1, r * 7, (1 - r) * 6) : 0;
  const running = model.rest ?? moving * Math.min(1, Math.max(0, (speed - 2.6) / 1.6)) * (model.quiet > 1.1 && !model.reload ? 1 : 0);
  model.carryRun = (model.carryRun ?? 0) + (running - (model.carryRun ?? 0)) * ease(running ? 5 : 14, dt);
  const cr = model.carryRun;
  const swap = Math.sin(Math.min(1, model.draw) * Math.PI);
  const slam = model.reload ? Math.exp(-(((r - 0.62) * 22) ** 2)) : 0;
  tilt.setFromEuler(euler.set(pitch * (1 - cr) + model.kick * 0.14 + stance.run[0] * cr + busy * 0.34 + slam * 0.18 - swap * 0.8 + (act === 'check' ? act1 * 0.5 : 0), stance.run[1] * cr + busy * 0.22 + (act === 'check' ? act1 * 0.5 : 0), stance.run[2] * cr - busy * 0.35 + (act === 'check' ? -act1 * 0.5 : 0) + Math.sin(wave / 2) * 0.05 * cr, 'YXZ'));
  euler.order = 'XYZ';
  const pivot = V[8].set(0.02, 0.27, 0).applyQuaternion(bones.chest.quaternion).add(chest);
  const gun = bones.gun.position.set(stance.x * (1 - cr * 0.5), stance.y + Math.sin(wave) * (0.008 + cr * 0.014) * moving - (stance.run[3] + (model.rest ? 0.09 : 0)) * cr + busy * 0.02 - swap * 0.16, stance.z * (1 - cr * 0.18) + busy * 0.05 + model.kick * 0.06).applyQuaternion(basisTurn.setFromAxisAngle(sideways, pitch * (1 - cr))).add(pivot);
  if (party) {
    const g = party.gun;
    gun.set(g[0], g[1], g[2]).applyQuaternion(bones.chest.quaternion).add(pivot);
    tilt.copy(bones.chest.quaternion).multiply(basisTurn.setFromEuler(euler.set(g[3], g[4], g[5], 'YXZ')));
    euler.order = 'XYZ';
  }
  bones.gun.quaternion.copy(tilt);
  model.carry.quaternion.copy(tilt);
  model.carry.position.copy(V[2].set(0, 0, 0.1).applyQuaternion(tilt).add(gun));
  for (let i = 0; i < 2; i += 1) {
    const sign = i ? 1 : -1;
    const side = i ? 'R' : 'L';
    const shoulder = V[9].set(sign * rig.shoulder, rig.high, 0).applyQuaternion(bones.chest.quaternion).add(chest);
    const hand = V[10].set(sign * 0.012, i ? -0.06 : -0.045, i ? 0.11 : -model.reach).applyQuaternion(tilt).add(gun);
    if (!i && model.reload) {
      const away = r < 0.2 ? r / 0.2 : r < 0.36 ? 1 : r < 0.6 ? 1 - (r - 0.36) / 0.24 : 0;
      const at = V[2].set(-0.02, -0.13, 0.02).applyQuaternion(tilt).add(gun);
      hand.lerp(at, Math.min(1, busy * 1.4));
      hand.lerp(V[2].set(-0.17, 0.02, -0.06).applyQuaternion(bones.hips.quaternion).add(hips), away * away * (3 - 2 * away));
    }
    if (!i && act === 'wave') hand.lerp(V[2].set(-0.34 + act3 * 0.1, 0.62, -0.16).add(hips), Math.min(1, act1 * 1.8));
    if (!i && act === 'shrug') hand.lerp(V[2].set(-0.36, 0.2 + act3 * 0.05, -0.24).add(hips), Math.min(1, act1 * 1.6));
    if (!i && act === 'lick') hand.lerp(V[2].set(-0.13, 0.6 + act3 * 0.035, -0.23).add(hips), Math.min(1, act1 * 1.8));
    if (!i && act === 'roar') hand.lerp(V[2].set(-0.4, 0.5 + act3 * 0.03, -0.26).add(hips), Math.min(1, act1 * 1.8));
    if (!i && act === 'shades') hand.lerp(V[2].set(-0.17, 0.72 - act1 * 0.03, -0.25).add(hips), Math.min(1, act1 * 1.8));
    if (!i && act === 'snow') hand.lerp(V[2].set(-0.36, 0.42 + act3 * 0.03, -0.32).add(hips), Math.min(1, act1 * 1.6));
    if (!i && act === 'erupt') hand.lerp(V[2].set(-0.5, 0.5 + act3 * 0.03, -0.12).add(hips), Math.min(1, act1 * 1.7));
    if (!i && act === 'sly') hand.lerp(V[2].set(-0.15, 0.56 + act3 * 0.02, -0.25).add(hips), Math.min(1, act1 * 1.7));
    if (!i && party) hand.copy(V[2].set(...party.hand).applyQuaternion(relaxed.copy(bones.hips.quaternion)).add(hips));
    const pole = V[11].set(sign * 0.75, -1, 0.35);
    if (party) pole.set(sign, -0.5, 0.3).applyQuaternion(bones.chest.quaternion);
    if (model.hero) {
      /* The grip point is where the closed fingers meet. The wrist sits behind it. */
      const two = !i && SMALL.includes(model.style) && !model.reload;
      const free = i ? 0 : party ? 1 : ['wave', 'lick', 'roar', 'shades', 'erupt', 'sly'].includes(act) ? Math.min(1, act1 * 1.8) : act === 'shrug' || act === 'flex' || act === 'heart' || act === 'snow' ? Math.min(1, act1 * 1.6) : model.reload && r < 0.62 ? busy : 0;
      palm.copy(tilt).multiply(i ? GRIP.R : two ? GRIP.both : GRIP.L);
      if (!i && act === 'flex') { hand.lerp(V[2].set(-0.5, 0.66, -0.02 + act3 * 0.02).add(hips), Math.min(1, act1 * 1.6)); pole.set(-1, -0.25 - (1 - act1) * 0.75, 0.1); }
      if (!i && act === 'heart') hand.lerp(V[2].set(-0.1, 0.36, -0.3).add(hips), Math.min(1, act1 * 1.6));
      if (free > 0) {
        euler.set(['wave', 'lick', 'roar', 'shades', 'sly'].includes(act) ? Math.PI : act === 'erupt' ? 2.8 : act === 'flex' ? 2.7 : act === 'shrug' || act === 'snow' ? 1.5 : 0.9, act === 'wave' || act === 'roar' ? -1.4 : act === 'lick' || act === 'sly' ? 1.2 : act === 'shades' ? 0.9 : act === 'shrug' ? -0.9 : act === 'snow' ? -1.5 : 0, act === 'wave' ? act3 * 0.35 : 0, 'YXZ');
        if (party) euler.set(...(party.palm ?? (party.hand[1] > 0.35 ? [Math.PI, -1.2, 0] : [1.2, 0, 0])), 'YXZ');
        relaxed.setFromEuler(euler);
        euler.order = 'XYZ';
        palm.slerp(relaxed, free);
        if (party) palm.copy(relaxed.premultiply(bones.chest.quaternion));
      }
      const size = rig.knuckle * 10;
      if (free < 1) hand.add(V[2].set(...(i ? [-0.016, 0, 0.022] : two ? [0.012, -0.01, 0.02] : [0.0, 0.05, -0.02])).multiplyScalar(1 - free).applyQuaternion(tilt));
      const wrist = V[2].set(-sign * 0.03 * size, -0.084 * size, 0).applyQuaternion(palm).multiplyScalar(-1).add(hand);
      const elbow = bend(shoulder, wrist, rig.arm, rig.fore, pole, V[6]);
      hangArm(bones[`arm${side}`], bones[`fore${side}`], shoulder, elbow, wrist);
      const mitt = bones[`hand${side}`];
      mitt.position.copy(wrist);
      mitt.quaternion.copy(palm);
      const fingers = bones[`curl${side}`];
      fingers.position.copy(V[17].set(0, -0.1 * size, 0)).applyQuaternion(palm).add(wrist);
      fingers.quaternion.copy(palm).multiply(basisTurn.setFromAxisAngle(BACK, sign * (act === 'flex' || act === 'erupt' ? -0.25 : act === 'snow' ? 0.35 : 0.75) * free));
    } else {
      const elbow = bend(shoulder, hand, ARM, FORE + 0.02, pole, V[6]);
      hang(bones[`arm${side}`], shoulder, elbow, BACK);
      hang(bones[`fore${side}`], elbow, hand, BACK);
    }
  }

  if (model.hero) animateHero(model, { time, dt, id, speed, act: party?.face ?? act, act1: party ? 0.8 : act1, act3, pull, sway });

  model.shadow.position.y = floor - y + 0.02;
  model.shadow.scale.setScalar(1 + Math.min(1, high * 0.2));
  model.shadow.material.opacity = 0.62 * Math.max(0.15, 1 - high * 0.28);
  const { flash, rise } = model.uniforms;
  flash.value *= Math.exp(-dt * 9);
  rise.value = Math.min(1, rise.value + dt * 1.7);
  if (model.bubble.visible) model.bubble.material.uniforms.time.value = time;
}
