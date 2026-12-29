const LEVELS = ['low', 'medium', 'high', 'ultra', 'cinematic'];

export const PRESETS = {
  low: { name: 'Low', pixels: 1.1, post: false, samples: 0, shadow: 1024, live: false, texture: 256, anisotropy: 2, sky: 1024, detail: 0.35, flash: false, reverb: false, waves: 40, rays: false, ao: 0, mirror: 0, deep: 0, rain: 0, blur: 0 },
  medium: { name: 'Medium', pixels: 1.4, post: true, samples: 2, shadow: 2048, live: false, texture: 512, anisotropy: 4, sky: 2048, detail: 0.65, flash: true, reverb: true, waves: 72, rays: true, ao: 0, mirror: 0, deep: 0, rain: 420, blur: 0 },
  high: { name: 'High', pixels: 1.75, post: true, samples: 4, shadow: 2048, live: true, texture: 512, anisotropy: 8, sky: 2048, detail: 1, flash: true, reverb: true, waves: 110, rays: true, ao: 7, mirror: 0.4, deep: 8, rain: 900, blur: 0 },
  ultra: { name: 'Ultra', pixels: 2.25, post: true, samples: 4, shadow: 4096, live: true, texture: 1024, anisotropy: 16, sky: 4096, detail: 1.5, flash: true, reverb: true, waves: 150, rays: true, ao: 11, mirror: 0.55, deep: 12, rain: 1500, blur: 0 },
  cinematic: { name: 'Cinematic', pixels: 3, post: true, samples: 4, shadow: 4096, live: true, texture: 1024, anisotropy: 16, sky: 4096, detail: 2, flash: true, reverb: true, waves: 190, rays: true, ao: 16, mirror: 0.8, deep: 18, rain: 2200, blur: 0.45 },
};

const read = (key) => { try { return localStorage.getItem(`beamduel-${key}`); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(`beamduel-${key}`, value); } catch { return; } };

function guess(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|software/i.test(chip) || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192) return 'low';
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch) return (navigator.deviceMemory ?? 8) < 4 ? 'low' : 'medium';
  return (navigator.hardwareConcurrency ?? 4) >= 8 ? 'high' : 'medium';
}

export class Quality {
  constructor(gl) {
    this.gl = gl;
    this.choice = LEVELS.includes(read('quality')) ? read('quality') : 'auto';
    const learned = read('auto-level');
    this.learned = LEVELS.includes(learned) ? learned : guess(gl);
    this.reset();
  }

  reset() {
    this.level = this.choice === 'auto' ? this.learned : this.choice;
    this.scale = 1;
    this.ceiling = 1;
    this.relief = 0;
    this.limit = 19.5;
    this.time = this.frames = this.calm = 0;
  }

  choose(choice) {
    this.choice = LEVELS.includes(choice) ? choice : 'auto';
    write('quality', this.choice);
    this.reset();
  }

  get preset() {
    const preset = this.plain ? { ...PRESETS[this.level], ao: 0, rays: false, blur: 0 } : PRESETS[this.level];
    return this.relief ? { ...preset, live: false, ao: 0, mirror: 0, blur: 0, post: preset.post && this.relief < 2 } : preset;
  }

  learn(step) {
    if (this.choice !== 'auto') return;
    const next = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(this.level) + step))];
    if (next === this.learned) return;
    this.learned = next;
    write('auto-level', next);
  }

  tick(ms) {
    if (ms > 250) return false;
    this.time += ms;
    this.frames += 1;
    if (this.time < 1000) return false;
    const average = this.time / this.frames;
    this.time = this.frames = 0;
    this.average = average;
    const before = `${this.scale}${this.relief}`;
    if (average > this.limit) {
      this.calm = 0;
      if (this.scale > 0.6) {
        this.scale = Math.max(0.6, this.scale - (average > 28 ? 0.2 : 0.1));
        this.ceiling = this.scale;
      } else if (this.relief < 2) this.relief += 1;
      else if (average > 31 && average < 36 && this.limit < 30) {
        this.limit = 37;
        this.scale = this.ceiling = 1;
        this.relief = 0;
      } else if (average > 37 || average < 31) this.learn(-1);
    } else {
      this.calm += 1;
      if (this.calm === 5 && this.relief) this.learn(-1);
      if (this.calm > 8 && this.scale < this.ceiling) {
        this.calm = 0;
        this.scale = Math.min(this.ceiling, this.scale + 0.05);
      }
      if (this.calm > 45 && this.limit < 30 && this.scale === 1 && !this.relief && this.level === 'medium') this.learn(1);
    }
    return before !== `${this.scale}${this.relief}`;
  }
}

const LIMITS = { fov: [65, 100, 78], shake: [0, 100, 100], look: [40, 200, 100], volume: [0, 100, 100], ambience: [0, 100, 70], ads: [30, 150, 80], assist: [0, 100, 50], hud: [70, 130, 100], solid: [30, 100, 90], lefty: [0, 1, 0], hand: [0, 1, 0], hold: [0, 1, 0], haptics: [0, 1, 1], calm: [0, 1, 0], colors: [0, 2, 0] };
export const settings = {};
for (const [key, [low, high, usual]] of Object.entries(LIMITS)) {
  const saved = read(key) === null ? NaN : Number(read(key));
  settings[key] = saved >= low && saved <= high ? saved : usual;
}
if (read('shake') === null && matchMedia('(prefers-reduced-motion: reduce)').matches) settings.shake = 0;
if (read('calm') === null && matchMedia('(prefers-reduced-motion: reduce)').matches) settings.calm = 1;
export function setSetting(key, value) {
  settings[key] = value;
  write(key, value);
}
