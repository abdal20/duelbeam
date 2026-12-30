import { MAPS } from './world-map.js';

/* What the map picker shows. Every map in MAPS needs an entry here and two pictures in /img, and a test checks that. */
export const MAP_INFO = {
  frost: { about: 'An abandoned mountain lab with a frozen lake, tunnels and watch towers.', size: 'Medium to large', people: '2 to 12', extras: ['Slippery ice', 'Tunnels', 'Ice walls that break', 'Rooftops', 'Snowstorms'] },
  harbor: { about: 'A working port at night. Fight through the cargo hall, the control tower, the tunnels and the ship.', size: 'Large', people: '2 to 12', extras: ['Cargo ship', 'Lifts and platforms', 'Tunnels', 'Light bridge', 'Rain'] },
  arena: { about: 'Brick halls in the desert. Short walks, quick fights.', size: 'Small', people: '2 to 6', extras: ['Jump pads', 'Close fights', 'Breakable boxes'] },
};
const ANY = { name: 'Any map', about: 'Join the first good game, whatever the map is.', size: 'All sizes', people: '2 to 12', extras: ['Shortest wait'] };
export const picture = (id, second = false) => `/img/${id}${second ? '-2' : ''}.jpg`;

const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};

/* A big moving picture of the chosen map with its facts, and a row of maps to choose from. */
export class MapPicker {
  constructor(root, { any = false, locked = false, label = 'Map', onPick }) {
    Object.assign(this, { root, onPick, ids: [...(any ? ['any'] : []), ...Object.keys(MAP_INFO).filter((id) => MAPS[id])] });
    root.classList.add('picker');
    this.shots = [0, 1].map(() => make('i', { className: 'shot' }));
    this.name = make('b');
    this.about = make('p');
    this.facts = make('ul');
    this.hero = make('div', { className: 'hero' }, ...this.shots, make('div', {}, this.name, this.about, this.facts));
    this.row = make('div', { className: 'pick' });
    this.row.setAttribute('role', 'radiogroup');
    this.row.setAttribute('aria-label', label);
    this.buttons = new Map(this.ids.map((id) => {
      const button = make('button', { type: 'button' }, make('i'), make('span', { textContent: id === 'any' ? ANY.name : MAPS[id].name }), make('em'));
      if (id === 'any') button.firstChild.style.backgroundImage = Object.keys(MAPS).map((m) => `url(${picture(m)})`).join(',');
      else button.firstChild.style.backgroundImage = `url(${picture(id)})`;
      button.classList.toggle('any', id === 'any');
      button.setAttribute('role', 'radio');
      button.onclick = () => this.onPick?.(id);
      button.onkeydown = (event) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!by) return;
        event.preventDefault();
        const next = this.ids[(this.ids.indexOf(id) + by + this.ids.length) % this.ids.length];
        this.onPick?.(next);
        this.buttons.get(next).focus();
      };
      return [id, button];
    }));
    this.row.append(...this.buttons.values());
    root.replaceChildren(this.hero, this.row);
    this.lock(locked);
  }

  lock(locked) {
    this.row.hidden = locked;
  }

  /* votes: how many people want each map. */
  show(id, votes = null) {
    this.buttons.forEach((button, key) => {
      button.setAttribute('aria-checked', key === id);
      button.tabIndex = key === id ? 0 : -1;
      const count = votes?.[key] ?? 0;
      button.lastChild.textContent = votes ? `${count} vote${count === 1 ? '' : 's'}` : '';
    });
    if (this.id === id || !id) return;
    const first = this.id === undefined;
    this.id = id;
    const info = id === 'any' ? ANY : MAP_INFO[id];
    this.shots.reverse();
    const [now, old] = this.shots;
    now.style.backgroundImage = id === 'any' ? `url(${picture('frost')})` : `url(${picture(id)})`;
    this.hero.prepend(old, now);
    if (!first && now.animate) {
      now.animate([{ opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'scale(1.03)' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
      this.name.parentElement.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 70, easing: 'ease-out', fill: 'backwards' });
    }
    clearInterval(this.turn);
    if (id === 'any' || !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let n = 0;
      const scenes = id === 'any' ? Object.keys(MAPS).map((m) => picture(m)) : [picture(id), picture(id, true)];
      this.turn = setInterval(() => {
        if (!this.hero.offsetParent) return;
        n += 1;
        this.shots.reverse();
        const [next, last] = this.shots;
        next.style.backgroundImage = `url(${scenes[(n + (id === 'any' ? 1 : 0)) % scenes.length]})`;
        this.hero.prepend(last, next);
        next.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 900 });
      }, 5200);
    }
    this.name.textContent = id === 'any' ? ANY.name : MAPS[id].name;
    this.about.textContent = info.about;
    this.facts.replaceChildren(make('li', { className: 'key', textContent: info.size }), make('li', { className: 'key', textContent: `${info.people} players` }), ...info.extras.map((text) => make('li', { textContent: text })));
  }
}
