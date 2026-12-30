import { WEAPONS, FINISHES, OUTFITS, LOADOUT_SIZE, PRICES, kindOf, cleanLoadout, cleanFinish, cleanOutfit } from './rules.js';
import { drawIcons } from './icons.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
export const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const RARITY = [['Standard', '#9fabb3'], ['Uncommon', '#7fe08a'], ['Rare', '#4db2ff'], ['Epic', '#c58bff'], ['Legendary', '#ffb52e']];
export function rarityOf(kind, id) {
  const price = PRICES[kind][id] ?? 0;
  if (kind === 'outfit') return !price ? ['Free', '#d8ff3e'] : RARITY[price < 1000 ? 2 : price < 2000 ? 3 : 4];
  return RARITY[!price ? 0 : price < 400 ? 1 : price < 600 ? 2 : price < 900 ? 3 : 4];
}

/* The numbers players see are worked out from the same rules the server uses. */
export function statsOf(id) {
  const w = WEAPONS[id];
  const shots = w.burst ?? 1;
  return {
    Damage: [w.damage, w.damage / 62, shots > 1 ? `${w.damage} × ${shots}` : `${w.damage}`],
    'Shots a second': [1000 / w.interval, Math.min(1, 95 / w.interval + 0.05), (1000 / w.interval).toFixed(1)],
    Range: [w.range, w.range, w.range > 0.8 ? 'Far' : w.range > 0.5 ? 'Medium' : 'Close'],
    Ammo: [w.mag, Math.min(1, w.mag / 60 + 0.04), `${w.mag}`],
    Recharge: [-w.reload, 1 - w.reload / 4600, `${(w.reload / 1000).toFixed(1)} s`],
    'Damage a second': [w.damage * 1000 / w.interval, Math.min(1, (w.damage * 1000 / w.interval) / 130), `${Math.round(w.damage * 1000 / w.interval)}`],
  };
}

export class Armory {
  constructor({ scene, wallet, wardrobe, thumbs, store, play, note, show, celebrate: party, openShop, tryOut, onWear }) {
    Object.assign(this, { scene, wallet, wardrobe, thumbs, store, play, note, show, party, openShop, tryOut, onWear });
    this.tab = 'weapons';
    this.shelf = 'classic';
    this.from = 'home';
    this.slot = 0;
    this.wearOwned();
    this.viewed = { weapon: this.loadout[0], skin: this.finish, outfit: this.outfit };
    this.build();
  }

  wearOwned() {
    const { store, wallet } = this;
    this.loadout = cleanLoadout((store.get('loadout') ?? 'carbine,pump,pulse').split(','), wallet.owned);
    this.finish = cleanFinish(store.get('finish'), wallet.owned);
    this.outfit = cleanOutfit(store.get('outfit'), wallet.owned);
  }

  get pick() {
    const kind = { weapons: 'weapon', skins: 'skin', players: 'outfit' }[this.tab];
    const id = this.viewed[kind];
    const thing = { weapon: WEAPONS, skin: FINISHES, outfit: OUTFITS }[kind][id];
    const blurb = { weapon: thing.blurb, skin: 'For your weapons and AR armor. Fun and epic weapons keep their own colors.', outfit: `${thing.blurb ?? ''} Comes with matching gloves and sleeves.` }[kind];
    return { kind, id, name: thing.name, blurb, price: this.wallet.price(kind, id) };
  }

  open(from, tab = 'weapons') {
    this.from = from;
    this.tab = tab;
    this.slot = Math.max(0, this.loadout.indexOf(this.scene.weapon));
    this.viewed = { weapon: this.loadout[this.slot], skin: this.finish, outfit: this.outfit };
    this.shelf = kindOf(this.viewed.weapon);
    Object.assign(this.scene, { spin: 0, wantClose: 1 });
    this.show('armory');
    this.note('armoryNote', '');
    this.render(true);
  }

  close() {
    this.answer?.(false);
    const { scene } = this;
    Object.assign(scene, { wantClose: 1, spin: 0 });
    scene.setFinish(this.finish);
    scene.setOutfit(this.outfit);
    scene.setWeapon(this.loadout[0]);
  }

  build() {
    for (const button of $('tabs').children) button.onclick = () => { this.tab = button.dataset.tab; this.look(); };
    for (const button of $('kinds').children) {
      button.onclick = () => {
        this.shelf = button.dataset.kind;
        this.viewed.weapon = this.loadout.find((id) => kindOf(id) === this.shelf) ?? Object.keys(WEAPONS).find((id) => kindOf(id) === this.shelf);
        this.look();
      };
    }
    $('equip').onclick = () => this.main();
    $('tryIt').onclick = () => {
      const { id } = this.pick;
      this.close();
      this.tryOut(id);
    };
    $('inspect').onclick = () => {
      this.scene.flourish = 1;
      this.wardrobe.cheer();
      this.play('cloth');
    };
    const fingers = new Map();
    const area = $('scene').ownerDocument;
    const inside = () => area.body.dataset.screen === 'armory';
    area.addEventListener('pointerdown', (e) => { if (inside()) fingers.set(e.pointerId, [e.clientX, e.clientY]); });
    area.addEventListener('pointermove', (e) => {
      const before = fingers.get(e.pointerId);
      if (!before) return;
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      this.scene.pinching = !!other;
      if (other) this.zoom(Math.hypot(e.clientX - other[0], e.clientY - other[1]) / Math.max(20, Math.hypot(before[0] - other[0], before[1] - other[1])));
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
    });
    ['pointerup', 'pointercancel'].forEach((type) => area.addEventListener(type, (e) => {
      fingers.delete(e.pointerId);
      this.scene.pinching = false;
    }));
    area.addEventListener('wheel', (e) => { if (inside() && !e.target.closest('.panel')) this.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: true });
  }

  zoom(by) {
    this.scene.wantClose = Math.max(0.8, Math.min(2.4, this.scene.wantClose * by));
  }

  look() {
    this.play('tap');
    this.note('armoryNote', '');
    this.scene.flourish = 0.5;
    this.render(true);
  }

  items() {
    if (this.tab === 'weapons') return Object.keys(WEAPONS).filter((id) => kindOf(id) === this.shelf);
    return Object.keys(this.tab === 'skins' ? FINISHES : OUTFITS);
  }

  render(moved = false) {
    const { scene, wallet, thumbs, tab, viewed } = this;
    const pick = this.pick;
    const [rarity, color] = rarityOf(pick.kind, pick.id);
    $('armory').dataset.tab = tab;
    $('armory').style.setProperty('--rare', color);
    $('armory').style.setProperty('--gun', css(WEAPONS[viewed.weapon].color));
    for (const button of $('tabs').children) button.setAttribute('aria-selected', button.dataset.tab === tab);
    for (const button of $('kinds').children) button.setAttribute('aria-selected', button.dataset.kind === this.shelf);
    $('gunRarity').textContent = rarity;
    $('gunName').textContent = pick.name;
    $('gunBlurb').textContent = pick.blurb;
    if (scene.weapon !== viewed.weapon) scene.setWeapon(viewed.weapon);
    scene.setFinish(viewed.skin);
    if (tab === 'players') this.wardrobe.show(viewed.skin, viewed.outfit, viewed.weapon);
    else this.wardrobe.hide();

    $('kinds').hidden = $('stats').hidden = $('slots').hidden = tab !== 'weapons';
    if (tab === 'weapons') this.renderStats();
    const shelf = $('shelf');
    const wanted = this.items();
    if (shelf.dataset.list !== `${tab}${this.shelf}`) {
      shelf.dataset.list = `${tab}${this.shelf}`;
      shelf.replaceChildren(...wanted.map((id) => {
        const button = make('button', { type: 'button' }, make('canvas', { width: tab === 'weapons' ? 208 : 128, height: tab === 'weapons' ? 104 : 104 }), make('span'));
        button.dataset.id = id;
        button.onclick = () => {
          this.viewed[this.pick.kind] = id;
          this.look();
        };
        return button;
      }));
    }
    [...shelf.children].forEach((button) => {
      const { id } = button.dataset;
      const price = wallet.price(pick.kind, id);
      button.setAttribute('aria-pressed', id === pick.id);
      button.style.setProperty('--rare', rarityOf(pick.kind, id)[1]);
      button.lastElementChild.textContent = { weapon: WEAPONS, skin: FINISHES, outfit: OUTFITS }[pick.kind][id].name;
      if (price || (tab === 'players' && !PRICES.outfit[id])) button.dataset.price = price || 'FREE';
      else button.removeAttribute('data-price');
      const on = tab === 'weapons' ? this.loadout.indexOf(id) + 1 || '' : id === (tab === 'skins' ? this.finish : this.outfit) ? '✓' : '';
      if (on) button.dataset.on = on;
      else button.removeAttribute('data-on');
      const canvas = button.firstElementChild;
      if (tab === 'skins') {
        const swatch = scene.swatches()[id];
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(swatch, (canvas.width - canvas.height) / 2, 0, canvas.height, canvas.height);
      } else thumbs.fill(canvas, pick.kind, id, viewed.skin);
    });
    if (moved) shelf.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });

    $('slots').replaceChildren(...this.loadout.map((id, i) => {
      const button = make('button', { type: 'button' }, make('i', { textContent: i + 1 }), make('span', { textContent: WEAPONS[id].name }));
      button.setAttribute('aria-pressed', i === this.slot);
      button.onclick = () => {
        this.slot = i;
        this.render();
      };
      return button;
    }));
    const { price } = pick;
    const short = price - (wallet.coins ?? 0);
    const main = $('equip');
    const wearing = tab === 'weapons' ? this.loadout.includes(viewed.weapon) : tab === 'skins' ? this.finish === viewed.skin : this.outfit === viewed.outfit;
    main.classList.toggle('buy', price > 0);
    main.disabled = wearing || (price > 0 && (!wallet.ready || (short > 0 && this.from !== 'home')));
    main.firstElementChild.textContent = price > 0
      ? !wallet.ready ? `${price} coins` : short > 0 ? (this.from === 'home' ? 'Get more coins' : `You need ${short} more coins`) : `Unlock for ${price}`
      : wearing ? (tab === 'weapons' ? `Equipped in slot ${this.loadout.indexOf(viewed.weapon) + 1}` : 'Equipped') : tab === 'weapons' ? `Equip in slot ${this.slot + 1}` : 'Equip';
    $('tryIt').hidden = !(tab === 'weapons' && price > 0 && this.from === 'home');
    $('armoryCoins').hidden = !wallet.ready;
    $('armoryCoins').lastElementChild.textContent = wallet.coins ?? '';
  }

  /* Compares what you look at with the weapon in the chosen slot. */
  renderStats() {
    const mine = statsOf(this.viewed.weapon);
    const other = this.loadout[this.slot];
    const theirs = other === this.viewed.weapon ? null : statsOf(other);
    $('stats').replaceChildren(...Object.entries(mine).map(([name, [value, bar, text]]) => {
      const number = make('em', { textContent: text });
      const track = make('i');
      if (theirs) {
        const gap = value - theirs[name][0];
        const part = Math.round((gap / Math.abs(theirs[name][0] || 1)) * 100);
        if (part) number.append(make('small', { className: gap > 0 ? 'up' : 'down', textContent: `${part > 0 ? '+' : ''}${part}%` }));
        const ghost = make('u');
        ghost.style.transform = `scaleX(${Math.min(1, theirs[name][1])})`;
        track.append(ghost);
      }
      const fill = make('b');
      fill.style.transform = `scaleX(${Math.max(0.02, Math.min(1, bar))})`;
      track.append(fill);
      return make('div', {}, make('span', { textContent: name }), number, track);
    }));
  }

  equip() {
    const { tab, viewed, store } = this;
    if (tab === 'weapons') {
      this.loadout[this.slot] = viewed.weapon;
      this.loadout = cleanLoadout(this.loadout, this.wallet.owned).slice(0, LOADOUT_SIZE);
      store.set('loadout', this.loadout.join(','));
    } else if (tab === 'skins') {
      this.finish = viewed.skin;
      store.set('finish', this.finish);
    } else {
      this.outfit = viewed.outfit;
      store.set('outfit', this.outfit);
    }
    this.play(tab === 'weapons' ? 'rack' : 'cloth');
    this.scene.flourish = 1;
    this.wardrobe.cheer();
    this.scene.setOutfit(this.outfit);
    this.onWear();
    this.render();
  }

  async main() {
    const pick = this.pick;
    if (!pick.price) return this.equip();
    if (pick.price > this.wallet.coins) {
      /* Maybe coins came in since the last look. */
      $('equip').disabled = true;
      await this.wallet.refresh();
      if (document.body.dataset.screen !== 'armory') return undefined;
      this.render();
      if (pick.price > this.wallet.coins) return this.openShop();
      return undefined;
    }
    if (!(await this.ask(pick))) return undefined;
    $('equip').disabled = true;
    try {
      await this.wallet.call('buy', { kind: pick.kind, id: pick.id });
      this.celebrate(pick);
    } catch (error) {
      this.note('armoryNote', error.message, true);
    }
    this.render();
    return undefined;
  }

  picture(canvas, { kind, id }) {
    if (kind !== 'skin') return this.thumbs.fill(canvas, kind, id, this.viewed.skin);
    canvas.dataset.want = '';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const size = canvas.height;
    return ctx.drawImage(this.scene.swatches()[id], (canvas.width - size) / 2, 0, size, size);
  }

  ask(pick) {
    const box = $('confirm');
    this.picture(box.querySelector('canvas'), pick);
    $('confirmTitle').textContent = pick.name;
    box.querySelector('p').textContent = `This costs ${pick.price} coins. You will have ${this.wallet.coins - pick.price} left.`;
    $('confirmYes').firstElementChild.textContent = 'Unlock';
    box.hidden = false;
    $('confirmYes').focus();
    return new Promise((done) => {
      this.answer = (yes) => {
        this.answer = null;
        box.hidden = true;
        done(yes);
      };
      $('confirmYes').onclick = () => this.answer?.(true);
      $('confirmNo').onclick = () => this.answer?.(false);
    });
  }

  celebrate(pick) {
    const [rarity] = rarityOf(pick.kind, pick.id);
    this.party({
      small: `${rarity} ${{ weapon: 'weapon', skin: 'skin', outfit: 'character' }[pick.kind]} unlocked`, title: pick.name, draw: (canvas) => this.picture(canvas, pick), button: 'Equip now', then: () => this.equip(),
    });
  }
}
