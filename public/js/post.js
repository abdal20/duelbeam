import * as THREE from 'three';

export const HAND_DEPTH = 0.5;

const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
  uniforms: { from: { value: null }, texel: { value: new THREE.Vector2() }, ...uniforms }, fragmentShader: `varying vec2 vUv; uniform sampler2D from; uniform vec2 texel; ${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
});
const DEPTH = /* glsl */`
  uniform highp sampler2D depthMap; uniform vec4 lens;
  float rawAt(vec2 uv) { return textureLod(depthMap, uv, 0.0).r; }
  float farAt(vec2 uv) { float d = rawAt(uv); return lens.z * lens.w / (lens.w - d * (lens.w - lens.z)); }
  vec3 spotAt(vec2 uv) { float z = farAt(uv); return vec3((uv * 2.0 - 1.0) * lens.xy * z, -z); }
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

export class Post {
  constructor(renderer, preset) {
    this.renderer = renderer;
    this.key = Post.keyOf(preset);
    this.preset = preset;
    const options = { type: THREE.HalfFloatType, depthBuffer: false };
    this.deep = !!(preset.rays || preset.ao || preset.blur);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: preset.samples });
    if (this.deep) this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.chain = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, options));
    this.eyes = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...options, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.settled = false;
    this.lens4 = { value: new THREE.Vector4() };
    const depthMap = { value: this.main.depthTexture };
    const shared = { depthMap, lens: this.lens4 };
    this.bright = pass({}, `
      vec3 take(vec2 o) { vec3 c = min(texture2D(from, vUv + o * texel).rgb, vec3(12.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(0.85, 2.0, l) / (1.0 + l * 0.12); }
      void main() { gl_FragColor = vec4((take(vec2(-1, -1)) + take(vec2(1, -1)) + take(vec2(-1, 1)) + take(vec2(1, 1))) * 0.25, 1.0); }`);
    this.down = pass({}, `
      void main() { vec3 c = texture2D(from, vUv).rgb * 4.0; c += texture2D(from, vUv + texel).rgb + texture2D(from, vUv - texel).rgb + texture2D(from, vUv + texel * vec2(1, -1)).rgb + texture2D(from, vUv + texel * vec2(-1, 1)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`);
    this.up = pass({}, `
      void main() { vec3 c = vec3(0.0); for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; c += texture2D(from, vUv + vec2(cos(a), sin(a)) * texel * 1.5).rgb; } gl_FragColor = vec4(c / 8.0 * 0.62, 1.0); }`);
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;
    this.meter = pass({ before: { value: null }, speed: { value: 1 } }, `uniform sampler2D before; uniform float speed;
      void main() { float sum = 0.0; float all = 0.0; for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) { vec2 p = (vec2(x, y) + 0.5) / 8.0; float w = 1.2 - length(p - 0.5); sum += log(0.002 + min(4.0, dot(texture2D(from, p).rgb, vec3(0.2126, 0.7152, 0.0722)))) * w; all += w; } float now = exp(sum / all); gl_FragColor = vec4(mix(texture2D(before, vec2(0.5)).r, now, speed), 0.0, 0.0, 1.0); }`);
    if (preset.ao) {
      this.corner = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }));
      this.shade = pass(shared, `${DEPTH}
        void main() {
          if (rawAt(vUv) < ${HAND_DEPTH.toFixed(3)}) { gl_FragColor = vec4(1.0); return; }
          vec3 p = spotAt(vUv); float z = -p.z;
          if (z > 60.0) { gl_FragColor = vec4(1.0); return; }
          vec3 n = normalize(cross(dFdx(p), dFdy(p)));
          float reach = 0.85; vec2 wide = min(vec2(0.16), reach / (z * lens.xy * 2.0)); float turn = dither(gl_FragCoord.xy) * 6.2832; float sum = 0.0;
          for (int i = 0; i < ${preset.ao}; i++) {
            float k = (float(i) + 0.6) / ${preset.ao}.0; float a = turn + float(i) * 2.3999;
            vec3 v = spotAt(clamp(vUv + vec2(cos(a), sin(a)) * k * wide, 0.002, 0.998)) - p; float d = dot(v, v); float f = max(0.0, 1.0 - d / (reach * reach));
            sum += f * f * max(0.0, dot(v, n) - 0.012 - z * 0.0012) / sqrt(d + 0.0004);
          }
          gl_FragColor = vec4(vec3(clamp(1.0 - sum * 2.1 / ${preset.ao}.0, 0.0, 1.0)), 1.0);
        }`);
      this.soften = pass(shared, `${DEPTH}
        void main() { float z = farAt(vUv); float sum = 0.0; float all = 0.0; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 p = vUv + (vec2(x, y) + 0.5) * texel; float w = 1.0 / (0.02 + abs(farAt(p) - z) / z * 12.0); sum += texture2D(from, p).r * w; all += w; } gl_FragColor = vec4(vec3(sum / all), 1.0); }`);
    }
    if (preset.rays) {
      this.beams = new THREE.WebGLRenderTarget(4, 4, options);
      this.shine = pass({ ...shared, sun: { value: new THREE.Vector2() } }, `${DEPTH} uniform vec2 sun;
        void main() { vec2 way = (sun - vUv) * 0.86 / 26.0; vec2 p = vUv + way * dither(gl_FragCoord.xy); vec3 c = vec3(0.0); float w = 1.0;
          for (int i = 0; i < 26; i++) { if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0 && rawAt(p) > 0.9998) { vec3 s = min(texture2D(from, p).rgb, vec3(6.0)); c += s * smoothstep(0.35, 1.8, max(s.r, max(s.g, s.b))) * w; } p += way; w *= 0.955; }
          gl_FragColor = vec4(c / 26.0, 1.0); }`);
    }
    this.finish = pass({
      ...shared, bloom: { value: null }, eye: { value: null }, corner: { value: this.corner?.[1].texture ?? null }, beams: { value: this.beams?.texture ?? null }, beamPower: { value: 0 },
      exposure: { value: 1 }, usual: { value: 0.2 }, bloomAmount: { value: 0.32 }, sharpen: { value: 0 }, time: { value: 0 }, back: { value: new THREE.Matrix4() }, blur: { value: 0 },
    }, `${this.deep ? DEPTH : ''}
      uniform sampler2D bloom; uniform sampler2D eye; uniform sampler2D corner; uniform sampler2D beams; uniform float beamPower; uniform float exposure; uniform float usual; uniform float bloomAmount; uniform float sharpen; uniform float time; uniform mat4 back; uniform float blur;
      vec3 film(vec3 c) { c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c / 0.6; vec3 a = c * (c + 0.0245786) - 0.000090537; vec3 b = c * (0.983729 * c + 0.432951) + 0.238081; c = a / b; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031)), vec3(0.41666)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec3 c = texture2D(from, vUv).rgb;
        if (sharpen > 0.0) {
          vec3 around = (texture2D(from, vUv + vec2(texel.x, 0.0)).rgb + texture2D(from, vUv - vec2(texel.x, 0.0)).rgb + texture2D(from, vUv + vec2(0.0, texel.y)).rgb + texture2D(from, vUv - vec2(0.0, texel.y)).rgb) * 0.25;
          c = max(vec3(0.0), c + clamp(c - around, -0.12, 0.12) * sharpen);
        }
        ${preset.blur ? `
        if (blur > 0.0 && rawAt(vUv) > ${HAND_DEPTH.toFixed(3)}) {
          vec4 was = back * vec4(spotAt(vUv), 1.0); vec2 move = (vUv - (was.xy / was.w * 0.5 + 0.5)) * blur; float long_ = length(move);
          if (was.w > 0.0 && long_ > 0.0006) { move *= min(1.0, 0.035 / long_); vec3 sum = c; float all = 1.0; float j = dither(gl_FragCoord.xy); for (int i = 0; i < 8; i++) { vec2 p = vUv - move * (float(i) + j) / 8.0; if (rawAt(p) > ${HAND_DEPTH.toFixed(3)}) { sum += texture2D(from, p).rgb; all += 1.0; } } c = sum / all; }
        }` : ''}
        ${preset.ao ? 'float lit = max(c.r, max(c.g, c.b)); float near_ = 1.0 - smoothstep(22.0, 55.0, farAt(vUv)); c *= mix(1.0, mix(texture2D(corner, vUv).r, 1.0, smoothstep(0.7, 2.2, lit)), near_ * 0.9);' : ''}
        ${preset.rays ? 'c += texture2D(beams, vUv).rgb * beamPower;' : ''}
        c += texture2D(bloom, vUv).rgb * bloomAmount;
        vec2 q = vUv - 0.5;
        float adapt = clamp(pow(usual / max(0.004, texture2D(eye, vec2(0.5)).r), 0.42), 0.8, 1.32);
        c *= exposure * adapt * (1.0 - dot(q, q) * 0.42);
        c = srgb(film(c));
        float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(grey), c, 1.04);
        c += (fract(sin(dot(gl_FragCoord.xy + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.finish);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene().add(this.quad);
    this.lens = new THREE.Camera();
    this.view = new THREE.Matrix4();
    this.wayToSun = new THREE.Vector3();
  }

  static keyOf({ samples, ao, rays, blur }) {
    return `${samples} ${ao} ${rays} ${blur}`;
  }

  size(width, height) {
    if (this.main.width === width && this.main.height === height) return;
    this.main.setSize(width, height);
    this.chain.forEach((target, i) => target.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
    this.corner?.forEach((target) => target.setSize(Math.max(2, width >> 1), Math.max(2, height >> 1)));
    this.beams?.setSize(Math.max(2, width >> 2), Math.max(2, height >> 2));
  }

  run(material, from, to) {
    this.quad.material = material;
    material.uniforms.from.value = from.texture;
    material.uniforms.texel.value.set(1 / from.width, 1 / from.height);
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.lens);
  }

  range(near, far) {
    this.renderer.getContext().depthRange(near, far);
  }

  get broken() {
    if (this.checks > 3) return false;
    this.checks = (this.checks ?? 0) + 1;
    return this.deep && this.renderer.getContext().getError() !== 0;
  }

  draw(time, dt, camera, { exposure, usual, rays, sunWay }, sharpen) {
    this.range(0, 1);
    const { uniforms } = this.finish;
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    this.lens4.value.set(tall * camera.aspect, tall, camera.near, camera.far);
    this.run(this.bright, this.main, this.chain[0]);
    for (let i = 1; i < this.chain.length; i += 1) this.run(this.down, this.chain[i - 1], this.chain[i]);
    for (let i = this.chain.length - 1; i > 0; i -= 1) this.run(this.up, this.chain[i], this.chain[i - 1]);
    this.meter.uniforms.before.value = this.eyes[0].texture;
    this.meter.uniforms.speed.value = this.settled ? 1 - Math.exp(-dt * 1.6) : 1;
    this.settled = true;
    this.run(this.meter, this.main, this.eyes[1]);
    this.eyes.reverse();
    uniforms.eye.value = this.eyes[0].texture;
    if (this.corner) {
      this.run(this.shade, this.main, this.corner[0]);
      this.run(this.soften, this.corner[0], this.corner[1]);
    }
    if (this.beams) {
      const way = this.wayToSun.copy(sunWay).transformDirection(camera.matrixWorldInverse);
      const facing = Math.max(0, -way.z);
      const spot = this.shine.uniforms.sun.value.set(-way.x / way.z / (tall * camera.aspect), -way.y / way.z / tall).multiplyScalar(0.5).addScalar(0.5);
      const off = Math.max(Math.abs(spot.x - 0.5), Math.abs(spot.y - 0.5));
      uniforms.beamPower.value = facing > 0.05 ? rays * Math.min(1, facing * 2) * Math.max(0, 1 - Math.max(0, off - 0.5) / 0.9) : 0;
      if (uniforms.beamPower.value > 0.002) this.run(this.shine, this.main, this.beams);
    }
    if (this.preset.blur) {
      uniforms.back.value.multiplyMatrices(this.view, camera.matrixWorld);
      uniforms.blur.value = this.moved ? this.preset.blur * Math.min(1, 0.0167 / Math.max(0.004, dt)) : 0;
      this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.moved = true;
    }
    uniforms.exposure.value = exposure;
    uniforms.usual.value = usual;
    uniforms.bloom.value = this.chain[0].texture;
    uniforms.sharpen.value = sharpen;
    uniforms.time.value = time % 10;
    this.run(this.finish, this.main, null);
  }

  dispose() {
    this.main.depthTexture?.dispose();
    for (const target of [this.main, this.beams, ...this.chain, ...this.eyes, ...(this.corner ?? [])]) target?.dispose();
    for (const material of [this.bright, this.down, this.up, this.finish, this.meter, this.shade, this.soften, this.shine]) material?.dispose();
    this.quad.geometry.dispose();
  }
}
