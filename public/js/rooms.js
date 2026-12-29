import { ROOM, ROOM_CHOICES, WEAPON_SETS, BOT_LEVELS, cleanRoom } from './rules.js';
import { MAPS } from './world-map.js';
import { drawIcons, icon } from './icons.js';
import qrcode from '/vendor/qr/qrcode.mjs';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
export const MAP_INFO = {
  harbor: { about: 'A wet dock at night, with bridges, gates and a tower to climb.', size: 'Large', people: '4 to 12 players', extras: 'Jump pads, gates, speed lane, rain' },
  arena: { about: 'Brick halls in the desert. Short walks, quick fights.', size: 'Small', people: '2 to 6 players', extras: 'Jump pads, crates, low sun' },
};
const ORDER = ['mode', 'max', 'bots', 'level', 'goal', 'minutes', 'weapons', 'respawn', 'bombs', 'powerups', 'open'];
const RULES = {
  mode: { name: 'Players', list: ['mixed', 'people'], text: (v) => (v === 'people' ? 'Real players only' : 'Players and bots') },
  max: { name: 'Most players', list: ROOM_CHOICES.max, text: String },
  bots: { name: 'Bots', list: ROOM_CHOICES.bots, text: (v) => (v ? String(v) : 'None') },
  level: { name: 'Bot skill', list: Object.keys(BOT_LEVELS), text: (v) => BOT_LEVELS[v] },
  goal: { name: 'Tags to win', list: ROOM_CHOICES.goal, text: String },
  minutes: { name: 'Time limit', list: ROOM_CHOICES.minutes, text: (v) => (v ? `${v} minutes` : 'No limit') },
  weapons: { name: 'Weapons', list: Object.keys(WEAPON_SETS), text: (v) => WEAPON_SETS[v] },
  respawn: { name: 'Come back after', list: ROOM_CHOICES.respawn, text: (v) => `${v} second${v === 1 ? '' : 's'}` },
  bombs: { name: 'Energy bombs' }, powerups: { name: 'Power-ups' }, open: { name: 'Anyone can find it' },
};

/* One form for making a room and for changing it later in the lobby. */
export function rulesForm(root, { room, locked = false, named = false, onChange }) {
  root.classList.toggle('locked', locked);
  const change = (part) => onChange(cleanRoom({ ...room, ...part }, Object.keys(MAPS)));
  const rows = [];
  if (named && !locked && !room.open) {
    const input = make('input', { type: 'text', value: room.name, maxLength: 20, placeholder: 'Give it a name', autocomplete: 'off' });
    input.setAttribute('aria-label', 'Room name');
    input.onchange = () => change({ name: input.value });
    rows.push(make('div', {}, make('span', { textContent: 'Room name' }), input));
  }
  for (const key of ORDER) {
    const { name, list, text } = RULES[key];
    if (key === 'level' && !room.bots) continue;
    if (key === 'bots' && room.mode === 'people') continue;
    if (!list) {
      const toggle = make('button', { type: 'button', className: 'toggle', disabled: locked });
      toggle.setAttribute('role', 'switch');
      toggle.setAttribute('aria-checked', room[key]);
      toggle.setAttribute('aria-label', name);
      toggle.onclick = () => change({ [key]: !room[key] });
      rows.push(make('div', {}, make('span', { textContent: name }), toggle));
      continue;
    }
    const usable = key === 'bots' ? list.filter((v) => v < room.max) : list;
    const at = Math.max(0, usable.indexOf(room[key]));
    const move = (by, label, sign) => {
      const button = make('button', { type: 'button', innerHTML: icon(sign) });
      button.setAttribute('aria-label', `${name}: ${label}`);
      button.onclick = () => change({ [key]: usable[(at + by + usable.length) % usable.length] });
      return button;
    };
    rows.push(make('div', {}, make('span', { textContent: name }), make('div', { className: 'step' }, move(-1, 'less', 'back'), make('output', { textContent: text(room[key]) }), move(1, 'more', 'next'))));
  }
  root.replaceChildren(...rows);
}

export function mapCards(root, chosen, onPick) {
  root.replaceChildren(...Object.values(MAPS).map((map) => {
    const info = MAP_INFO[map.id];
    const button = make('button', { type: 'button' }, make('b', { textContent: map.name }), make('small', { textContent: info.about }), make('small', { textContent: `${info.size} · ${info.people}` }));
    button.style.backgroundImage = `url(/img/${map.id}.jpg)`;
    button.setAttribute('aria-pressed', map.id === chosen);
    button.onclick = () => onPick(map.id);
    return button;
  }));
}

export function drawQr(canvas, text) {
  if (canvas.dataset.text === text) return;
  canvas.dataset.text = text;
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  canvas.width = canvas.height = count + 4;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, count + 4, count + 4);
  ctx.fillStyle = '#0b0e11';
  for (let y = 0; y < count; y += 1) for (let x = 0; x < count; x += 1) if (qr.isDark(y, x)) ctx.fillRect(x + 2, y + 2, 1, 1);
}

const seconds = (ms) => Math.max(0, Math.ceil(ms / 1000));

/* The waiting room before a match. Everything it shows comes from the server. */
export class RoomView {
  constructor({ send, link, play }) {
    Object.assign(this, { send, link, play });
    $('roomStart').onclick = () => {
      const { you, host, startsIn, list, quick } = this.state;
      const me = list.find((p) => p.id === you);
      if (quick) return;
      if (you === host) send(startsIn !== null ? { t: 'stop' } : { t: 'start' });
      else send({ t: 'ready', on: !me?.ready });
      play('tap');
    };
  }

  update(msg) {
    const before = this.state;
    this.state = { ...msg, startAt: msg.startsIn === null ? 0 : performance.now() + msg.startsIn };
    if (before && msg.list.length > before.list.length) this.play('joined');
    const { room, list, you, host, quick } = msg;
    const leads = you === host && !quick;
    $('roomTitle').textContent = quick ? 'Quick match' : room.name;
    $('roomInvite').hidden = quick;
    $('roomCode2').textContent = msg.code;
    if (!quick) drawQr($('roomQr'), this.link(msg.code));
    $('roomCount').textContent = `${list.length} of ${room.max}`;
    $('roomPlayers').replaceChildren(...list.map((p) => {
      const status = !p.here ? 'Reconnecting' : p.id === host && !quick ? 'Host' : p.ready ? 'Ready' : quick ? 'Here' : 'Not ready';
      const li = make('li', { className: `${p.id === you ? 'me' : ''} ${p.ready || p.id === host || quick ? 'ok' : ''}` }, make('i', { textContent: p.level }), make('span', { textContent: p.id === you ? `${p.name} (you)` : p.name }), make('em', { textContent: status }));
      if (leads && p.id !== you) {
        const kick = make('button', { type: 'button', className: 'square', innerHTML: icon('kick') });
        kick.setAttribute('aria-label', `Remove ${p.name}`);
        kick.onclick = () => this.send({ t: 'kick', id: p.id });
        li.append(kick);
      }
      return li;
    }), ...Array.from({ length: Math.max(0, Math.min(room.max, Math.max(msg.least, 2)) - list.length) }, () => make('li', { className: 'empty' }, make('i'), make('span', { textContent: 'Waiting for a player' }))));
    const bots = room.mode === 'people' ? 0 : Math.min(room.bots, room.max - list.length);
    $('roomBots').lastElementChild.textContent = room.mode === 'people' ? 'Real players only. This room never gets bots.' : bots ? `${bots} bot${bots === 1 ? '' : 's'} will join (${BOT_LEVELS[room.level].toLowerCase()})` : 'No bots in this match';
    const info = MAP_INFO[room.map];
    $('roomMap').style.backgroundImage = `url(/img/${room.map}.jpg)`;
    $('roomMap').firstElementChild.textContent = MAPS[room.map].name;
    $('roomMap').lastElementChild.textContent = leads ? `${info.extras}. Tap to change.` : info.extras;
    $('roomMap').onclick = leads ? () => {
      const ids = Object.keys(MAPS);
      this.send({ t: 'set', room: { map: ids[(ids.indexOf(room.map) + 1) % ids.length] } });
      this.play('tap');
    } : null;
    if (!$('roomRules').contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') {
      const focus = document.activeElement?.getAttribute?.('aria-label');
      rulesForm($('roomRules'), { room, locked: !leads, named: true, onChange: (next) => { this.send({ t: 'set', room: next }); this.play('tap'); } });
      if (focus && leads) $('roomRules').querySelector(`[aria-label="${focus}"]`)?.focus();
    }
    drawIcons($('room'));
    this.tick();
  }

  tick() {
    const { state } = this;
    if (!state) return;
    const { quick, you, host, can, list, room, least, startAt } = state;
    const leads = you === host;
    const left = startAt ? seconds(startAt - performance.now()) : null;
    const main = $('roomStart');
    const me = list.find((p) => p.id === you);
    const here = list.filter((p) => p.here).length;
    const missing = Math.max(0, least - here);
    let note = '';
    if (left !== null) note = `The match starts in ${left}`;
    else if (missing) note = quick ? `Looking for real players. ${here} of ${least} needed to start.` : `You need ${missing} more real player${missing === 1 ? '' : 's'} to start.`;
    else if (!can) note = 'Add a bot or invite someone to play against.';
    else if (!leads && !quick) note = 'The host starts the match.';
    if ($('roomNote').textContent !== note) $('roomNote').textContent = note;
    if (left !== null && left !== this.last && left <= 3) this.play('tick');
    this.last = left;
    const title = quick ? (left === null ? 'Waiting for players' : `Starting in ${left}`) : leads ? (left === null ? 'Start match' : `Stop the countdown: ${left}`) : me?.ready ? 'I’m not ready' : 'I’m ready';
    if (main.querySelector('b').textContent !== title) main.querySelector('b').textContent = title;
    main.querySelector('small').textContent = leads && !quick && list.length > 1 ? `${list.filter((p) => p.ready).length} of ${list.length - 1} others ready` : '';
    main.disabled = quick || (leads && !can);
  }
}

export const startRoom = () => {
  try {
    return cleanRoom(JSON.parse(localStorage.getItem('beamduel-room')) ?? ROOM, Object.keys(MAPS));
  } catch {
    return { ...ROOM };
  }
};

export function roomRows(root, list, onPick) {
  const shown = list.filter((r) => r.people < r.max).sort((a, b) => b.people - a.people);
  if (!shown.length) {
    root.replaceChildren(make('li', { className: 'none', textContent: 'No open rooms right now. Start a quick match, or create a room and make it public.' }));
    return;
  }
  root.replaceChildren(...shown.map((r) => {
    const what = [r.mode === 'people' ? 'Real players only' : `${r.bots} bot${r.bots === 1 ? '' : 's'}`, `first to ${r.goal}`, r.phase === 'lobby' ? 'waiting' : 'playing now'];
    if (r.weapons !== 'all') what.push(WEAPON_SETS[r.weapons].toLowerCase());
    const shot = make('i');
    shot.style.backgroundImage = `url(/img/${r.map}.jpg)`;
    const button = make('button', { type: 'button' }, shot, make('span', {}, make('b', { textContent: r.quick ? `Quick match: ${MAPS[r.map].name}` : r.name }), make('small', { textContent: what.join(' · ') })), make('strong', { textContent: `${r.people}/${r.max}` }, make('small', { textContent: 'people' })));
    button.onclick = () => onPick(r.code);
    return make('li', {}, button);
  }));
}
