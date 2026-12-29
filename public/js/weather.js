import * as THREE from 'three';
import { AIR } from './surfaces.js';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const CYCLE = 260;
/* A light storm passes over Frostbite Outpost for about a minute out of every four. */
const STORM = 230;
export const stormNow = (seconds) => { const t = (seconds % STORM) / STORM; return smooth(0.5, 0.62, t) * (1 - smooth(0.8, 0.94, t)); };
export const rainNow = (seconds) => { const t = (seconds % CYCLE) / CYCLE; return smooth(0.3, 0.42, t) * (1 - smooth(0.78, 0.92, t)); };

function roofMap(map) {
  const size = 256;
  const wide = map.half * 2 + 8;
  const data = new Float32Array(size * size);
  for (const b of map.boxes) {
    const at = (v) => Math.round(((v + wide / 2) / wide) * size);
    for (let z = Math.max(0, at(b.z - b.d / 2)); z < Math.min(size, at(b.z + b.d / 2)); z += 1) for (let x = Math.max(0, at(b.x - b.w / 2)); x < Math.min(size, at(b.x + b.w / 2)); x += 1) data[z * size + x] = Math.max(data[z * size + x], b.y + b.h);
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return { texture, wide };
}

const seeds = (count) => {
  const list = new Float32Array(count * 4);
  for (let i = 0; i < list.length; i += 1) list[i] = Math.random();
  return list;
};

function rainfall(count, shared, roof) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds(count), 4));
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared, roof: { value: roof.texture }, roofWide: { value: roof.wide } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 seed; uniform float airTime; uniform float rainNow; uniform highp sampler2D roof; uniform float roofWide; varying vec2 vAt; varying float vSee; varying vec3 vSpot;
      void main() {
        vec3 room = vec3(24.0, 13.0, 24.0); float speed = 15.0 + seed.w * 5.0; vec3 fall = normalize(vec3(-1.5, -speed, -0.8));
        vec3 p = seed.xyz * room + fall * speed * airTime; p = mod(p - cameraPosition + room * 0.5, room) - room * 0.5 + cameraPosition;
        float top = textureLod(roof, p.xz / roofWide + 0.5, 0.0).r; vec3 eye = normalize(cameraPosition - p); vec3 side = normalize(cross(fall, eye));
        float near_ = distance(p, cameraPosition); vSee = step(seed.w, rainNow) * step(top, p.y) * step(0.0, p.y) * smoothstep(0.7, 2.2, near_) * smoothstep(12.0, 7.0, near_);
        vec3 at = p + side * position.x * (0.0035 + near_ * 0.00075) - fall * position.y * 0.55 * (0.7 + seed.w * 0.5);
        vAt = position.xy; vSpot = p; gl_Position = vSee > 0.0 ? projectionMatrix * viewMatrix * vec4(at, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `uniform sampler2D bakedLight; uniform float bakedSize; varying vec2 vAt; varying float vSee; varying vec3 vSpot;
      void main() { vec3 lamp = texture2D(bakedLight, vSpot.xz / bakedSize + 0.5).rgb; gl_FragColor = vec4(vec3(0.3, 0.42, 0.48) + lamp * lamp * 1.6, vSee * (1.0 - abs(vAt.x)) * sin(vAt.y * 3.1416) * 0.34);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.layers.set(1);
  return mesh;
}

/* Each flake is moved by the graphics chip alone, so thousands of them cost very little. */
function snowfall(count, shared, roof) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds(count), 4));
  const wind = { value: 0 };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { ...shared, roof: { value: roof.texture }, roofWide: { value: roof.wide }, tall: { value: 800 }, wind }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform float airTime; uniform float snowNow; uniform float wind; uniform highp sampler2D roof; uniform float roofWide; uniform float tall; varying float vSee; varying float vSoft; varying vec3 vSpot;
      void main() { vec3 room = vec3(18.0, 10.0, 18.0); float fall = 1.1 + seed.w * 0.9;
        vec3 p = seed.xyz * room + vec3(0.92, 0.0, 0.39) * wind * (0.7 + seed.w * 0.6) - vec3(0.0, fall * airTime, 0.0) + vec3(sin(airTime * (0.8 + seed.w) + seed.x * 40.0), 0.0, cos(airTime * (0.7 + seed.y) + seed.z * 40.0)) * (0.35 + 0.25 * seed.y);
        p = mod(p - cameraPosition + room * 0.5, room) - room * 0.5 + cameraPosition; vSpot = p;
        float top = textureLod(roof, p.xz / roofWide + 0.5, 0.0).r; vec4 e = viewMatrix * vec4(p, 1.0); float far = -e.z;
        vSee = step(seed.z, 0.28 + snowNow * 0.72) * step(top, p.y) * step(-0.4, p.y) * smoothstep(0.35, 1.3, far) * smoothstep(9.0, 6.0, far); vSoft = smoothstep(2.4, 0.5, far);
        gl_Position = vSee > 0.0 ? projectionMatrix * e : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = clamp((0.018 + seed.w * 0.03) * tall * projectionMatrix[1][1] * 0.5 / max(0.3, far), 1.2, 26.0); }`,
    fragmentShader: `uniform vec3 airColor; varying float vSee; varying float vSoft; varying vec3 vSpot;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, mix(0.35, 0.0, vSoft), d) * vSee * mix(0.85, 0.3, vSoft); gl_FragColor = vec4(airColor * 1.35 + 0.12, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.layers.set(1);
  points.userData.wind = wind;
  return points;
}

function specks(count, shared, roof, splash) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds(count), 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared, roof: { value: roof.texture }, roofWide: { value: roof.wide }, tall: { value: 800 } }, transparent: true, depthWrite: false, blending: splash ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false,
    vertexShader: splash ? `attribute vec4 seed; uniform float airTime; uniform float rainNow; uniform highp sampler2D roof; uniform float roofWide; uniform float tall; varying float vT;
      void main() { float beat = airTime * 2.6 + seed.w * 9.0; float n = floor(beat); vT = fract(beat); vec2 jump = fract(seed.xy + vec2(0.618, 0.382) * n) * 15.0; vec2 p = mod(jump - cameraPosition.xz + 7.5, 15.0) - 7.5 + cameraPosition.xz; float top = textureLod(roof, p / roofWide + 0.5, 0.0).r; vec4 e = viewMatrix * vec4(p.x, top + 0.035, p.y, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = step(seed.z, rainNow) * step(top, cameraPosition.y) * min(30.0, 0.1 * tall * projectionMatrix[1][1] * 0.5 / max(0.3, -e.z)); }`
      : `attribute vec4 seed; uniform float airTime; uniform float tall; varying float vT;
      void main() { vec3 room = vec3(20.0, 6.0, 20.0); vec3 p = seed.xyz * room + vec3(0.7, 0.05, 0.35) * airTime * (0.5 + seed.w) + vec3(sin(airTime * 0.7 + seed.w * 20.0), sin(airTime * 0.9 + seed.x * 30.0) * 0.6, cos(airTime * 0.5 + seed.y * 25.0)) * 0.35; p = mod(p - cameraPosition + room * 0.5, room) - room * 0.5 + cameraPosition; vec4 e = viewMatrix * vec4(p, 1.0); float far = -e.z; vT = smoothstep(0.6, 2.0, far) * smoothstep(10.0, 5.0, far) * (0.4 + 0.6 * sin(airTime * 1.3 + seed.w * 40.0)); gl_Position = projectionMatrix * e; gl_PointSize = min(14.0, (0.012 + seed.w * 0.016) * tall * projectionMatrix[1][1] * 0.5 / max(0.3, far)); }`,
    fragmentShader: splash ? 'varying float vT; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y; float drops = 0.0; for (int i = 0; i < 5; i++) { float a = (float(i) - 2.0) * 0.5; vec2 at = vec2(sin(a) * vT * 0.9, cos(a) * vT * 1.3 - vT * vT * 1.5 - 0.1); drops += smoothstep(0.1, 0.0, length(p - at)) * 0.8; } gl_FragColor = vec4(vec3(0.45, 0.58, 0.62), min(1.0, drops) * (1.0 - vT) * 0.38); }'
      : 'uniform vec3 airGlow; varying float vT; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d); gl_FragColor = vec4(airGlow * a * a * max(0.0, vT) * 1.1, 1.0); }',
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.layers.set(1);
  return points;
}

function birds(count, shared, half, white) {
  const wing = new Float32Array([0, 0, -0.16, 0, 0, 0.14, 0.42, 0, -0.03, 0.42, 0, -0.03, 0, 0, 0.14, 0.86, 0, 0.12, 0, 0, 0.14, 0, 0, -0.16, -0.42, 0, -0.03, 0, 0, 0.14, -0.42, 0, -0.03, -0.86, 0, 0.12, -0.05, 0, 0, 0.05, 0, 0, 0, 0, -0.34, -0.05, 0, 0, 0, 0, 0.36, 0.05, 0, 0]);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(wing, 3));
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds(count), 4));
  geometry.instanceCount = count;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { ...shared, tint: { value: new THREE.Color(white ? 0x8fa6ac : 0x1c1014) }, range: { value: half } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 seed; uniform float airTime; uniform float range; varying vec3 vSpot;
      void main() { float pace = 0.09 + seed.x * 0.05; float a = seed.y * 6.2832 + airTime * pace; float r = range * (0.55 + seed.z * 0.75); vec3 at = vec3(cos(a) * r + (seed.w - 0.5) * 16.0, 13.0 + seed.w * 9.0 + sin(airTime * 0.31 + seed.x * 9.0) * 1.4, sin(a) * r);
        float beat = airTime * (6.0 + seed.w * 2.0) + seed.x * 20.0; float glide_ = smoothstep(-0.2, 0.5, sin(airTime * 0.45 + seed.z * 12.0)); vec3 p = position * 1.15; p.y += abs(position.x) * (sin(beat - abs(position.x) * 1.4) * 0.75 * glide_ + 0.16);
        float roll = 0.32; p.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p.xy; float yaw = -a + 3.1416; p.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * p.xz; vSpot = at + p; gl_Position = projectionMatrix * viewMatrix * vec4(vSpot, 1.0); }`,
    fragmentShader: `uniform vec3 tint; varying vec3 vSpot; ${AIR} void main() { gl_FragColor = vec4(throughAir(tint, vSpot), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export class Weather {
  constructor(group, map, shared, preset) {
    this.shared = shared;
    this.harbor = map.id === 'harbor';
    this.thick = shared.airShape.value.y;
    this.roof = roofMap(map);
    group.add(birds(Math.round(5 + preset.detail * 4), shared, map.half, this.harbor));
    this.frost = map.id === 'frost';
    if (this.frost) {
      this.dots = snowfall(Math.round(preset.rain * 3) + 500, shared, this.roof);
      group.add(this.dots);
      return;
    }
    if (!preset.rain) return;
    if (this.harbor) {
      this.rain = rainfall(preset.rain, shared, this.roof);
      this.dots = specks(Math.round(preset.rain * 0.22), shared, this.roof, true);
      group.add(this.rain, this.dots);
    } else {
      this.dots = specks(Math.round(preset.rain * 0.4), shared, this.roof, false);
      group.add(this.dots);
    }
  }

  update(time, tall) {
    const now = Date.now() / 1000;
    this.shared.airTime.value = time % 3600;
    if (this.frost) {
      const storm = this.forced ?? stormNow(now);
      this.shared.snowNow.value = storm;
      this.shared.airShape.value.y = this.thick * (1 + storm * 2.3 + 0.12 * Math.sin(now * 0.19));
      const { wind } = this.dots.material.uniforms;
      wind.value = (wind.value + Math.min(0.1, Math.max(0, time - (this.at ?? time))) * (0.5 + storm * 5 + 0.4 * Math.sin(now * 0.5))) % 2600;
      this.at = time;
      this.dots.material.uniforms.tall.value = tall;
      return storm;
    }
    const wet = this.harbor ? this.forced ?? rainNow(now) : 0;
    this.shared.rainNow.value = wet;
    const gust = this.harbor ? wet * 0.35 : 0.22 * Math.sin(now * 0.09) + 0.12 * Math.sin(now * 0.23);
    this.shared.airShape.value.y = this.thick * (1 + gust);
    if (this.rain) this.rain.visible = this.dots.visible = wet > 0.02;
    if (this.dots) this.dots.material.uniforms.tall.value = tall;
    return wet;
  }

  dispose() {
    this.roof.texture.dispose();
  }
}
