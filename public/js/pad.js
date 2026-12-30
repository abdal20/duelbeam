import { settings } from './quality.js';

/* Where each button sits: distance in pixels from the firing side and from the bottom, then its size. */
const PORTRAIT = {
  stick: ['L', 84, 92, 136], fire: ['R', 70, 104, 104], jump: ['R', 160, 62, 66], bomb: ['R', 158, 140, 62], reload: ['R', 34, 190, 50], zoom: ['R', 100, 206, 56], power: ['R', 168, 216, 62],
  over: ['L', 32, 196, 50], shield: ['L', 90, 196, 50], flash: ['L', 148, 196, 50], motion: ['L', 148, 196, 42], swap: ['R', 58, 262, 98, 54],
};
const LANDSCAPE = {
  stick: ['L', 96, 92, 136], fire: ['R', 78, 98, 104], jump: ['R', 168, 48, 64], bomb: ['R', 176, 124, 58], reload: ['R', 30, 186, 48], zoom: ['R', 94, 192, 56], power: ['R', 160, 194, 60],
  over: ['L', 44, 196, 48], shield: ['L', 102, 196, 48], flash: ['L', 160, 196, 48], motion: ['L', 160, 196, 40], swap: ['R', 248, 38, 96, 52],
};
const SMALL = { stick: 0.86, fire: 0.88 };
const read = () => { try { return JSON.parse(localStorage.getItem('beamduel-pad')) ?? {}; } catch { return {}; } };
const write = (value) => { try { localStorage.setItem('beamduel-pad', JSON.stringify(value)); } catch { return; } };

export class Pad {
  constructor(root) {
    this.root = root;
    this.saved = read();
    this.editing = false;
  }

  get shape() {
    return window.innerWidth > window.innerHeight ? 'wide' : 'tall';
  }

  place(moved = this.saved[this.shape] ?? {}) {
    const wide = this.shape === 'wide';
    const [w, h] = [window.innerWidth, window.innerHeight];
    const style = getComputedStyle(this.root.parentElement);
    const inset = { L: parseFloat(style.getPropertyValue('--inset-left')) || 0, R: parseFloat(style.getPropertyValue('--inset-right')) || 0 };
    const low = wide ? 0 : parseFloat(style.getPropertyValue('--inset-bottom')) || 0;
    const tight = wide && h < 340 ? h / 340 : 1;
    const big = settings.hud / 100;
    const flip = !!settings.lefty;
    for (const [id, [side, x, y, size, tall]] of Object.entries(wide ? LANDSCAPE : PORTRAIT)) {
      const el = this.root.querySelector(`#${id}`);
      if (!el) continue;
      const { dx = 0, dy = 0, z = 1 } = moved[id] ?? {};
      const shrink = !wide && w < 370 ? SMALL[id] ?? 0.92 : 1;
      const right = (side === 'R') !== flip;
      const at = right ? w - inset.R - x * big * tight * shrink : inset.L + x * big * tight * shrink;
      const scale = z * big * tight * shrink;
      el.style.left = `${Math.max(16, Math.min(w - 16, at + dx * w))}px`;
      el.style.top = `${Math.max(16, Math.min(h - 16, h - low - y * big * tight * shrink - 8 + dy * h))}px`;
      el.style.width = `${size}px`;
      el.style.height = `${tall ?? size}px`;
      el.style.setProperty('--z', scale);
    }
    this.root.style.setProperty('--pad', settings.solid / 100);
  }

  /* Lets the player drag every button. Nothing is kept until they save. */
  edit({ panel, onDone }) {
    this.editing = true;
    const draft = structuredClone(this.saved[this.shape] ?? {});
    const size = panel.querySelector('#editSize');
    let drag = null;
    let chosen = null;
    const choose = (el) => {
      chosen?.classList.remove('chosen');
      chosen = el;
      el?.classList.add('chosen');
      size.disabled = !el;
      size.value = Math.round((draft[el?.id]?.z ?? 1) * 100);
      size.nextElementSibling.textContent = `${size.value}%`;
    };
    const down = (event) => {
      const el = event.target.closest('#pad > *');
      if (!el) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      choose(el);
      draft[el.id] = { dx: 0, dy: 0, z: 1, ...draft[el.id] };
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: draft[el.id].dx, dy: draft[el.id].dy };
    };
    const move = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      Object.assign(draft[chosen.id], { dx: drag.dx + (event.clientX - drag.x) / window.innerWidth, dy: drag.dy + (event.clientY - drag.y) / window.innerHeight });
      this.place(draft);
    };
    const up = () => { drag = null; };
    const stop = (keep) => {
      if (keep) {
        this.saved[this.shape] = draft;
        write(this.saved);
      }
      choose(null);
      this.editing = false;
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('resize', cancel);
      panel.hidden = true;
      this.place();
      onDone();
    };
    const cancel = () => stop(false);
    size.oninput = () => {
      if (!chosen) return;
      draft[chosen.id] = { dx: 0, dy: 0, ...draft[chosen.id], z: size.value / 100 };
      size.nextElementSibling.textContent = `${size.value}%`;
      this.place(draft);
    };
    panel.querySelector('#editReset').onclick = () => {
      Object.keys(draft).forEach((id) => delete draft[id]);
      choose(null);
      this.place(draft);
    };
    panel.querySelector('#editSave').onclick = () => stop(true);
    panel.querySelector('#editCancel').onclick = cancel;
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('resize', cancel);
    panel.hidden = false;
    choose(null);
    this.place(draft);
  }
}
