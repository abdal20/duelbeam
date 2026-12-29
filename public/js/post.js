import * as THREE from 'three';

const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
  uniforms, fragmentShader: `varying vec2 vUv; ${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
});

export class Post {
  constructor(renderer, samples) {
    this.renderer = renderer;
    const options = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.chain = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, options));
    this.bright = pass({ from: { value: null }, texel: { value: new THREE.Vector2() } }, `uniform sampler2D from; uniform vec2 texel;
      vec3 take(vec2 o) { vec3 c = min(texture2D(from, vUv + o * texel).rgb, vec3(12.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(0.85, 2.0, l) / (1.0 + l * 0.12); }
      void main() { gl_FragColor = vec4((take(vec2(-1, -1)) + take(vec2(1, -1)) + take(vec2(-1, 1)) + take(vec2(1, 1))) * 0.25, 1.0); }`);
    this.down = pass({ from: { value: null }, texel: { value: new THREE.Vector2() } }, `uniform sampler2D from; uniform vec2 texel;
      void main() { vec3 c = texture2D(from, vUv).rgb * 4.0; c += texture2D(from, vUv + texel).rgb + texture2D(from, vUv - texel).rgb + texture2D(from, vUv + texel * vec2(1, -1)).rgb + texture2D(from, vUv + texel * vec2(-1, 1)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`);
    this.up = pass({ from: { value: null }, texel: { value: new THREE.Vector2() } }, `uniform sampler2D from; uniform vec2 texel;
      void main() { vec3 c = vec3(0.0); for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; c += texture2D(from, vUv + vec2(cos(a), sin(a)) * texel * 1.5).rgb; } gl_FragColor = vec4(c / 8.0 * 0.62, 1.0); }`);
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;
    this.finish = pass({ from: { value: null }, bloom: { value: null }, texel: { value: new THREE.Vector2() }, exposure: { value: 1 }, bloomAmount: { value: 0.32 }, sharpen: { value: 0 }, time: { value: 0 } }, `
      uniform sampler2D from; uniform sampler2D bloom; uniform vec2 texel; uniform float exposure; uniform float bloomAmount; uniform float sharpen; uniform float time;
      vec3 film(vec3 c) { c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c / 0.6; vec3 a = c * (c + 0.0245786) - 0.000090537; vec3 b = c * (0.983729 * c + 0.432951) + 0.238081; c = a / b; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031)), vec3(0.41666)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec3 c = texture2D(from, vUv).rgb;
        if (sharpen > 0.0) {
          vec3 around = (texture2D(from, vUv + vec2(texel.x, 0.0)).rgb + texture2D(from, vUv - vec2(texel.x, 0.0)).rgb + texture2D(from, vUv + vec2(0.0, texel.y)).rgb + texture2D(from, vUv - vec2(0.0, texel.y)).rgb) * 0.25;
          c = max(vec3(0.0), c + clamp(c - around, -0.12, 0.12) * sharpen);
        }
        c += texture2D(bloom, vUv).rgb * bloomAmount;
        vec2 q = vUv - 0.5;
        c *= exposure * (1.0 - dot(q, q) * 0.42);
        c = srgb(film(c));
        float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(grey), c, 1.06);
        c += (fract(sin(dot(gl_FragCoord.xy + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.finish);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene().add(this.quad);
    this.lens = new THREE.Camera();
  }

  size(width, height) {
    if (this.main.width === width && this.main.height === height) return;
    this.main.setSize(width, height);
    this.chain.forEach((target, i) => target.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
  }

  run(material, from, to) {
    this.quad.material = material;
    material.uniforms.from.value = from.texture;
    material.uniforms.texel.value.set(1 / from.width, 1 / from.height);
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.lens);
  }

  draw(time, exposure, sharpen) {
    this.run(this.bright, this.main, this.chain[0]);
    for (let i = 1; i < this.chain.length; i += 1) this.run(this.down, this.chain[i - 1], this.chain[i]);
    for (let i = this.chain.length - 1; i > 0; i -= 1) this.run(this.up, this.chain[i], this.chain[i - 1]);
    Object.assign(this.finish.uniforms.exposure, { value: exposure });
    this.finish.uniforms.bloom.value = this.chain[0].texture;
    this.finish.uniforms.sharpen.value = sharpen;
    this.finish.uniforms.time.value = time % 10;
    this.run(this.finish, this.main, null);
  }

  dispose() {
    this.main.dispose();
    this.chain.forEach((target) => target.dispose());
    for (const material of [this.bright, this.down, this.up, this.finish]) material.dispose();
    this.quad.geometry.dispose();
  }
}
