import * as THREE from 'three';

export const KINDS = ['plain', 'carbon', 'camo', 'pixels', 'brushed', 'damascus', 'wood', 'marble', 'tiger', 'hive', 'magma', 'galaxy', 'opal', 'circuit', 'rust', 'ice', 'scales', 'sprinkles', 'royal', 'grip'];

export const SKIN = /* glsl */`
  uniform int skinKind; uniform vec3 skinA; uniform vec3 skinB; uniform vec3 skinC; uniform vec4 skinLook; uniform float skinScale; uniform float skinTime;
  varying vec3 vSkinP; varying vec3 vSkinN; varying float vEdge;
  vec3 skinColor; float skinRough; float skinMetal; vec3 skinGlow; float skinHigh;
  float sh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float sh3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float sn(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(sh3(i), sh3(i + vec3(1, 0, 0)), f.x), mix(sh3(i + vec3(0, 1, 0)), sh3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(sh3(i + vec3(0, 0, 1)), sh3(i + vec3(1, 0, 1)), f.x), mix(sh3(i + vec3(0, 1, 1)), sh3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float sf(vec3 p) { return sn(p) * 0.55 + sn(p * 2.1 + 4.0) * 0.29 + sn(p * 4.3 + 9.0) * 0.16; }
  vec3 cells(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); float a = 9.0, b = 9.0, id = 0.0; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int w = -1; w <= 1; w++) { vec3 g = vec3(w, y, z); vec3 r = g + vec3(sh3(i + g), sh3(i + g + 17.0), sh3(i + g + 31.0)) * 0.9 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = sh3(i + g + 7.0); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
  vec3 tones(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
  void readSkin(float facing) {
    vec3 p = vSkinP * skinScale; vec3 n = abs(normalize(vSkinN));
    vec2 q = n.x > 0.6 ? p.zy : n.y > 0.6 ? p.xz : p.xy;
    skinColor = skinA; skinRough = skinLook.x; skinMetal = skinLook.y; skinGlow = vec3(0.0); skinHigh = 0.0;
    if (skinKind == 0) skinColor *= 0.94 + 0.09 * sn(p * 11.0);
    else if (skinKind == 19) { vec2 s = q * 150.0; vec2 f = fract(vec2(s.x + s.y, s.x - s.y) * 0.7) - 0.5; float d = max(abs(f.x), abs(f.y)); float far = smoothstep(0.4, 1.2, fwidth(s.x) + fwidth(s.y)); float bump = smoothstep(0.5, 0.2, d) * (1.0 - far); skinColor *= 0.72 + 0.4 * bump; skinHigh = bump * 0.4; }
    else {
    float fine = sn(p * 90.0);
    if (skinKind == 1) { vec2 t = q * 95.0; vec2 c = floor(t); vec2 f = fract(t); float over = step(1.5, mod(c.x + c.y, 4.0)); float strand = over > 0.5 ? abs(f.y - 0.5) : abs(f.x - 0.5); float round_ = 1.0 - strand * strand * 3.4; float far = smoothstep(0.35, 1.3, fwidth(t.x) + fwidth(t.y)); skinColor = mix(mix(skinA, skinB, over) * (0.45 + 0.7 * round_), mix(skinA, skinB, 0.5) * 0.85, far); skinRough = mix(0.3, 0.16, over); skinHigh = round_ * 0.25 * (1.0 - far); }
    else if (skinKind == 2) { float a = sf(p * vec3(6.0, 8.5, 6.0)); float b = sf(p * vec3(8.0, 11.0, 8.0) + 13.0); skinColor = a > 0.56 ? skinB : a < 0.4 ? mix(skinA, skinB, 0.45) * 0.62 : skinA; if (b > 0.6) skinColor = skinC; skinHigh = fine * 0.22; skinColor *= 0.92 + 0.12 * fine; }
    else if (skinKind == 3) { vec3 g = floor(vec3(q, 0.0) * 62.0) / 62.0; float a = sf(g * 11.0 + 3.0) + (sh(floor(q * 62.0)) - 0.5) * 0.12; skinColor = a > 0.6 ? skinC : a > 0.5 ? skinB : a > 0.41 ? skinA : mix(skinA, skinB, 0.5) * 0.7; skinHigh = fine * 0.18; }
    else if (skinKind == 4) { float s = sn(vec3(q.x * 9.0, q.y * 520.0, 1.0)) * 0.6 + sn(vec3(q.x * 30.0, q.y * 1100.0, 4.0)) * 0.4; skinColor = skinA * (0.78 + 0.34 * s); skinRough += (s - 0.5) * 0.28; skinHigh = s * 0.12; }
    else if (skinKind == 5) { float w = sf(p * 7.0) * 5.0 + sf(p * 21.0) * 1.1; float l = sin((q.y * 34.0 + w * 1.3) * 7.0); float m = smoothstep(-0.7, 0.6, l); skinColor = mix(skinB, skinA, m); skinRough = mix(0.46, 0.2, m); skinHigh = m * 0.2; }
    else if (skinKind == 6) { vec3 w = p + 0.02 * vec3(0.0, sn(p * 9.0), sn(p * 7.0 + 3.0)); float r = length(vec2(w.x * 2.2 + 0.15, w.y + 0.32 + 0.05 * sn(vec3(w.z * 3.0)))); float ring = sin(r * 340.0 + sf(p * vec3(26.0, 26.0, 4.0)) * 9.0) * 0.5 + 0.5; float grain = sn(vec3(q.y * 420.0, q.x * 11.0, 2.0)); skinColor = mix(skinB, skinA, ring * 0.4 + 0.45) * (0.78 + 0.3 * grain) * (0.85 + 0.3 * sf(p * 5.0)); skinRough += grain * 0.14; skinHigh = grain * 0.22; }
    else if (skinKind == 7) { float w = sf(p * 5.0) * 2.0; float v = abs(sin((p.y * 6.0 + p.z * 4.0 + p.x * 5.0 + w * 2.6) * 2.4)); float vein = smoothstep(0.1, 0.0, v) * smoothstep(0.35, 0.6, sf(p * 8.0 + 5.0)); float soft_ = smoothstep(0.6, 0.0, v); skinColor = mix(skinA * (0.88 + 0.14 * sf(p * 14.0)), skinB, soft_ * 0.4); skinColor = mix(skinColor, skinC, vein); skinMetal = vein; skinRough = mix(0.14, 0.24, vein); }
    else if (skinKind == 8) { float w = sf(p * 8.0) * 1.5; float s = sin((q.x * 13.0 + w + abs(q.y) * 2.5) * 5.2); float m = smoothstep(-0.05, 0.08, s - 0.24 + (sf(p * 15.0) - 0.5) * 1.3); skinColor = mix(mix(skinA, skinC, smoothstep(-0.12, 0.06, q.y) * 0.3), skinB, m); skinHigh = sn(vec3(q.x * 90.0, q.y * 380.0, 3.0)) * 0.2; }
    else if (skinKind == 9) { vec2 h = q * 34.0; vec2 r = vec2(1.0, 1.732); vec2 a = mod(h, r) - r * 0.5; vec2 b = mod(h - r * 0.5, r) - r * 0.5; vec2 g = dot(a, a) < dot(b, b) ? a : b; vec2 id = h - g; vec2 e = abs(g); float d = max(dot(e, vec2(0.5, 0.866)), e.x); float line = smoothstep(0.4, 0.46, d); float beat = 0.5 + 0.5 * sin(skinTime * 2.2 + sh(floor(id * 2.0 + 0.5)) * 6.3); skinColor = mix(skinA * (0.75 + 0.5 * sh(floor(id * 2.0 + 0.5))), skinB, line); skinGlow = skinC * line * (0.5 + beat * 1.2); skinRough = mix(skinRough, 0.6, line); skinHigh = (1.0 - line) * 0.5; }
    else if (skinKind == 10) { vec3 c = cells(p * 17.0 + sn(p * 9.0) * 0.6); float gap = c.y - c.x; float hot = smoothstep(0.17, 0.0, gap); float flow = 0.55 + 0.45 * sn(p * 14.0 + vec3(0.0, -skinTime * 0.5, skinTime * 0.2)); skinColor = skinA * (0.6 + 0.7 * c.z) * (0.75 + 0.4 * fine); skinGlow = mix(skinB, skinC, hot * flow) * hot * flow * 2.8; skinRough = 0.8; skinMetal = 0.0; skinHigh = smoothstep(0.0, 0.3, gap) * 0.8 + fine * 0.15; }
    else if (skinKind == 11) { vec3 g = p * 4.5 + vec3(skinTime * 0.03, 0.0, skinTime * 0.02); float a = sf(g + sf(g * 1.7) * 1.4); float b = sf(g * 1.3 + 9.0); skinColor = mix(skinA, skinB, smoothstep(0.42, 0.72, a)); skinColor = mix(skinColor, skinC, smoothstep(0.55, 0.78, b) * 0.8); vec2 s = q * 120.0; vec2 c = floor(s); float star = step(0.955, sh(c)) * smoothstep(0.42, 0.0, length(fract(s) - 0.5)); float star2 = step(0.985, sh(floor(q * 48.0) + 5.0)) * smoothstep(0.3, 0.0, length(fract(q * 48.0) - 0.5)); skinGlow = skinColor * 0.35 + vec3(0.8, 0.9, 1.0) * (star + star2 * 1.6) * (0.6 + 0.6 * sin(skinTime * 3.0 + sh(c) * 40.0)); skinRough = 0.14; }
    else if (skinKind == 12) { float h = facing * 0.75 + sf(p * 5.0) * 0.55 + skinTime * 0.02; skinColor = mix(skinA, tones(h) * 0.92 + 0.08, 0.72); skinRough = 0.1 + fine * 0.05; skinMetal = 1.0; }
    else if (skinKind == 13) { vec2 g = q * 44.0; vec2 c = floor(g); vec2 f = fract(g) - 0.5; float t = sh(c); float line = t < 0.45 ? abs(f.y) : t < 0.8 ? abs(f.x) : abs(length(f - 0.5) - 0.5); float trace = smoothstep(0.1, 0.06, line) * step(0.2, sh(c + 3.0)); float pad = smoothstep(0.24, 0.19, length(f)) * step(0.82, sh(c + 9.0)); float run = smoothstep(0.82, 1.0, sin((c.x + c.y) * 0.45 - skinTime * 2.6)); skinColor = mix(skinA * (0.85 + 0.2 * sn(p * 30.0)), skinB, max(trace, pad)); skinMetal = max(trace, pad) * 0.9; skinRough = mix(0.38, 0.24, trace); skinGlow = skinC * max(trace, pad) * (0.22 + run * 2.2); skinHigh = max(trace, pad) * 0.35; }
    else if (skinKind == 14) { float a = sf(p * 8.0); float worn = smoothstep(0.52, 0.6, a + (fine - 0.5) * 0.1); float deep = smoothstep(0.6, 0.7, a); skinColor = mix(skinA * (0.85 + 0.2 * sf(p * 20.0)), skinB, worn); skinColor = mix(skinColor, skinC * (0.6 + 0.8 * fine), deep); skinMetal = worn * (1.0 - deep) * 0.9; skinRough = mix(mix(0.55, 0.34, worn), 0.92, deep); skinHigh = (1.0 - worn) * 0.4 + deep * fine * 0.4; }
    else if (skinKind == 15) { vec3 c = cells(p * 10.0); vec3 d = cells(p * 24.0 + 5.0); float edge = smoothstep(0.09, 0.0, c.y - c.x); float small = smoothstep(0.05, 0.0, d.y - d.x); skinColor = mix(skinA, skinB, c.z * 0.75) + (edge * 0.5 + small * 0.12); skinRough = 0.07 + edge * 0.4; skinGlow = skinC * (0.06 + pow(1.0 - facing, 2.0) * 0.5 + edge * 0.12); skinHigh = c.z * 0.7 + d.z * 0.12; }
    else if (skinKind == 16) { vec2 s = q * vec2(34.0, 27.0); float row = floor(s.y) + 1.0; float x = s.x + 0.5 * mod(row, 2.0); vec2 f = vec2(fract(x) - 0.5, s.y - row); float d = length(vec2(f.x, f.y * 0.82)); float k = sh(vec2(floor(x), row)); if (d > 0.56) { row -= 1.0; x = s.x + 0.5 * mod(row, 2.0); f = vec2(fract(x) - 0.5, s.y - row); k = sh(vec2(floor(x), row)); d = 0.12; f.y = 0.35; } float lip = smoothstep(0.57, 0.43, d); skinColor = mix(skinB, mix(skinA, skinC, k * 0.35 + lip * smoothstep(0.0, -0.8, f.y) * 0.3), lip) * (1.0 - 0.45 * smoothstep(-0.15, 0.35, f.y)); skinRough = 0.26 + k * 0.12; skinHigh = lip * (0.5 - f.y * 0.5); skinMetal = 0.5; }
    else if (skinKind == 17) { vec2 s = q * 46.0; vec2 c = floor(s); vec2 f = fract(s) - 0.5; float t = sh(c) * 6.3; f = mat2(cos(t), -sin(t), sin(t), cos(t)) * (f + (vec2(sh(c + 2.0), sh(c + 5.0)) - 0.5) * 0.3); float bit = smoothstep(0.13, 0.09, length(vec2(max(0.0, abs(f.x) - 0.2), f.y))) * step(0.42, sh(c + 8.0)); float drip = smoothstep(-0.04, 0.0, q.y + 0.02 * sin(q.x * 40.0) + 0.012 * sin(q.x * 93.0)); skinColor = mix(skinB, skinA, drip); skinColor = mix(skinColor, tones(sh(c + 11.0)) * 0.85 + 0.15, bit * drip); skinRough = mix(0.8, 0.16, drip); skinHigh = drip * 0.5 + bit * drip * 0.5; }
    else if (skinKind == 18) { vec2 s = vec2(q.x + q.y, q.x - q.y) * 10.0; vec2 f = abs(fract(s) - 0.5); float side = 0.5 - max(f.x, f.y); float line = smoothstep(0.05, 0.02, side); float stud = smoothstep(0.16, 0.12, length(0.5 - f)); skinColor = mix(skinA, skinB, line * (1.0 - stud)) * (0.94 + 0.08 * fine); skinRough = mix(0.2, 0.45, line); skinHigh = sqrt(clamp(side * 2.0, 0.0, 1.0)) * 0.7 + stud * 0.7; }
    }
    vec3 raw = normalize(vSkinN); float bevel = 1.0 - max(abs(raw.x), length(raw.yz));
    float worn = vEdge * skinLook.z * smoothstep(0.1, 0.24, bevel);
    if (worn > 0.01) {
      worn *= smoothstep(0.32, 0.62, sn(vSkinP * 46.0) * 0.6 + sn(vSkinP * 130.0) * 0.4);
      skinColor = mix(skinColor, vec3(0.62, 0.62, 0.64), worn); skinMetal = mix(skinMetal, 1.0, worn); skinRough = mix(skinRough, 0.3, worn); skinGlow *= 1.0 - worn;
    }
  }
  vec3 skinBump(vec3 normal, vec3 at) { vec3 x = dFdx(at); vec3 y = dFdy(at); float a = dFdx(skinHigh); float b = dFdy(skinHigh); vec3 r1 = cross(y, normal); vec3 r2 = cross(normal, x); float d = dot(x, r1); vec3 g = sign(d) * (clamp(a, -0.25, 0.25) * r1 + clamp(b, -0.25, 0.25) * r2); return normalize(abs(d) * normal - g * skinLook.w); }`;

const clock = { value: 0 };
export const tickSkins = (time) => { clock.value = time; };

export function skinUniforms() {
  return { skinKind: { value: 0 }, skinA: { value: new THREE.Color() }, skinB: { value: new THREE.Color() }, skinC: { value: new THREE.Color() }, skinLook: { value: new THREE.Vector4(0.4, 0.2, 1, 0.004) }, skinScale: { value: 1 }, skinTime: clock };
}

export function setSkin(uniforms, { shell, kind = 'plain', b = shell, c = b, rough = 0.32, metal = 0.25, wear = 0.8, bump = 0.004 }, scale = 1) {
  uniforms.skinKind.value = KINDS.indexOf(kind);
  uniforms.skinA.value.setHex(shell);
  uniforms.skinB.value.setHex(b);
  uniforms.skinC.value.setHex(c);
  uniforms.skinLook.value.set(rough, metal, wear, bump);
  uniforms.skinScale.value = scale;
}

export function coat(look) {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const uniforms = skinUniforms();
  setSkin(uniforms, look);
  material.userData.skin = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge;\nvarying vec3 vSkinP;\nvarying vec3 vSkinN;\nvarying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinP = position;\nvSkinN = normal;\nvEdge = edge;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SKIN}`)
      .replace('#include <map_fragment>', 'readSkin(saturate(dot(normalize(vNormal), normalize(vViewPosition))));\ndiffuseColor.rgb = skinColor;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(skinRough * mix(1.0, roughnessFactor * 1.5, 0.5), 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skinMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = skinBump(normal, -vViewPosition);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += skinGlow;');
  };
  material.customProgramCacheKey = () => 'coat';
  return material;
}

export function paintSwatches(renderer, environment, looks, size = 112) {
  const material = coat({ shell: 0xffffff });
  const shape = new THREE.Shape();
  const r = 0.2;
  shape.moveTo(-1 + r, -1).lineTo(1 - r, -1).quadraticCurveTo(1, -1, 1, -1 + r).lineTo(1, 1 - r).quadraticCurveTo(1, 1, 1 - r, 1).lineTo(-1 + r, 1).quadraticCurveTo(-1, 1, -1, 1 - r).lineTo(-1, -1 + r).quadraticCurveTo(-1, -1, -1 + r, -1);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 6 }).scale(0.11, 0.11, 0.11);
  geometry.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count), 1));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.set(-0.22, 0.3, 0);
  const scene = new THREE.Scene().add(mesh);
  scene.environment = environment;
  scene.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight(0xfff0d6, 1.1);
  key.position.set(-2, 4, 4);
  scene.add(key);
  const camera = new THREE.OrthographicCamera(-0.128, 0.128, 0.128, -0.128, 0.1, 4);
  camera.position.z = 2;
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  const data = new Uint8Array(size * size * 4);
  const out = {};
  const clear = renderer.getClearAlpha();
  renderer.setClearAlpha(0);
  for (const [id, look] of Object.entries(looks)) {
    setSkin(material.userData.skin, look);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, data);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const [from, to] = [((size - 1 - y) * size + x) * 4, (y * size + x) * 4];
        const alpha = data[from + 3] / 255;
        for (let k = 0; k < 3; k += 1) image.data[to + k] = 255 * Math.min(1, (data[from + k] / 255) / (alpha || 1)) ** (1 / 2.2);
        image.data[to + 3] = data[from + 3];
      }
    }
    ctx.putImageData(image, 0, 0);
    out[id] = canvas;
  }
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(clear);
  target.dispose();
  geometry.dispose();
  material.dispose();
  return out;
}
