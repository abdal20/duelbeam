import { play } from './audio.js';

const $ = (id) => document.getElementById(id);
const calm = () => document.body.classList.contains('calm');

/* Counts a number up or down on the screen. */
export function count(el, to, ms = 700) {
  const from = Number(el.dataset.value ?? to);
  el.dataset.value = to;
  cancelAnimationFrame(el.running);
  if (from === to || calm()) {
    el.textContent = to;
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / ms);
    el.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1) el.running = requestAnimationFrame(step);
  };
  el.running = requestAnimationFrame(step);
  if (to > from) el.parentElement?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 420, delay: ms * 0.5 });
}

/* Coins jump out of one thing and fly into another. */
export function flyCoins(from, to, amount = 60) {
  if (calm() || !from || !to) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const many = Math.min(14, 4 + Math.round(amount / 20));
  for (let i = 0; i < many; i += 1) {
    const coin = document.createElement('i');
    coin.className = 'coin flying';
    document.body.append(coin);
    const [x, y] = [a.left + a.width / 2, a.top + a.height / 2];
    const angle = (i / many) * Math.PI * 2 + Math.random();
    const far = 34 + Math.random() * 46;
    const [mx, my] = [x + Math.cos(angle) * far, y + Math.sin(angle) * far - 24];
    coin.animate([
      { transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 0, easing: 'cubic-bezier(.1,.8,.3,1)' },
      { transform: `translate(${mx}px, ${my}px) scale(1.1)`, opacity: 1, offset: 0.35, easing: 'cubic-bezier(.6,0,.9,.4)' },
      { transform: `translate(${b.left + 12}px, ${b.top + b.height / 2}px) scale(.6)`, opacity: 1 },
    ], { duration: 700 + i * 28, fill: 'both' }).finished.then(() => coin.remove(), () => coin.remove());
  }
}

let hide;
export function toast(text, bad = false) {
  clearTimeout(hide);
  $('toast').textContent = text;
  $('toast').className = `on ${bad ? 'bad' : ''}`;
  hide = setTimeout(() => { $('toast').className = ''; }, 4200);
}

/* The big moment: a new character, a level, a finished purchase. draw fills the picture. Several wait in line. */
const line = [];
export function celebrate(moment) {
  line.push(moment);
  if (line.length === 1) next();
}
function next() {
  const box = $('unlock');
  const moment = line[0];
  box.hidden = !moment;
  if (!moment) return;
  const { small, title, text = '', draw, button = 'Continue', then, sound = 'mega', kind = '' } = moment;
  box.dataset.kind = kind;
  box.querySelector('small').textContent = small;
  box.querySelector('h2').replaceWith(Object.assign(document.createElement('h2'), { textContent: title }));
  box.querySelector('p').textContent = text;
  const canvas = box.querySelector('canvas');
  canvas.dataset.want = '';
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  canvas.hidden = !draw;
  draw?.(canvas);
  box.querySelector('.go b').textContent = button;
  play(sound);
  box.querySelector('.go').onclick = () => {
    line.shift();
    next();
    then?.();
  };
}

/* Draws a level number on a hexagon, for level-ups. */
export function drawLevel(canvas, level) {
  const ctx = canvas.getContext('2d');
  const [cx, cy, r] = [canvas.width / 2, canvas.height / 2, canvas.height * 0.44];
  const hex = (size) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) ctx.lineTo(cx + Math.sin((i * Math.PI) / 3) * size, cy - Math.cos((i * Math.PI) / 3) * size);
    ctx.closePath();
  };
  const fill = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  fill.addColorStop(0, '#fbffdf');
  fill.addColorStop(0.45, '#d8ff3e');
  fill.addColorStop(1, '#7ba60a');
  ctx.shadowColor = '#d8ff3e';
  ctx.shadowBlur = 44;
  ctx.fillStyle = fill;
  hex(r);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#11150a55';
  hex(r * 0.84);
  ctx.stroke();
  ctx.fillStyle = '#11150a';
  ctx.font = `italic 800 ${r * 0.95}px Barlow, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(level, cx - 4, cy + 8);
}

/* A question on top of everything. With match, the player has to type that word. Returns what was typed, true or null. */
export function ask({ title, text, yes, value, match, danger = false, only = false }) {
  const box = $('ask');
  const input = box.querySelector('input');
  const bad = box.querySelector('.note');
  $('askNo').hidden = only;
  $('askTitle').textContent = title;
  box.querySelector('p').textContent = text;
  bad.textContent = '';
  input.hidden = value === undefined && !match;
  input.value = value ?? '';
  input.placeholder = match ?? '';
  input.maxLength = match ? 12 : 14;
  input.setAttribute('aria-label', title);
  $('askYes').firstElementChild.textContent = yes;
  $('askYes').classList.toggle('danger', danger);
  box.hidden = false;
  (!input.hidden ? input : only ? $('askYes') : $('askNo')).focus();
  return new Promise((done) => {
    const end = (out) => {
      box.hidden = true;
      document.activeElement?.blur();
      done(out);
    };
    $('askNo').onclick = () => end(null);
    box.querySelector('form').onsubmit = (event) => {
      event.preventDefault();
      if (match && input.value.trim().toUpperCase() !== match) bad.textContent = `Type ${match} to go on.`;
      else end(input.hidden ? true : input.value.trim());
    };
  });
}
