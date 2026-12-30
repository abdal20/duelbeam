import {
  WEAPONS, FINISHES, MAX_HP, SHIELD_HP, WINS_NEEDED, LOADOUT_SIZE, OVER_MS, CHILL_MS, CHILL_SLOW,
  damageFor, fullAmmo, levelOf, xpFor,
} from './rules.js';
import { TASKS } from './rules.js';
import { POWERS, SIGNS, powerCss } from './powers-view.js';
import { drawArmor } from './armor.js';
import { zoneAt } from './hitbox.js';
import { unlockAudio, play, buzz, listen, setVolume, ambience, setRain } from './audio.js';
import { PRESETS, settings, setSetting } from './quality.js';
import { native, server } from './config.js';
import { Net } from './net.js';
import { Vision } from './vision.js';
import { NativeVision } from './native-vision.js';
import { Scene } from './scene.js';
import { Solo } from './solo.js';
import { WorldGame } from './world.js';
import { MAPS } from './world-map.js';
import { Wallet } from './wallet.js';
import { Wardrobe } from './wardrobe.js';
import { Thumbs } from './thumbs.js';
import { Armory, css } from './armory.js';
import { Account } from './account.js';
import { Rewards } from './rewards.js';
import { celebrate, count } from './fx.js';
import { RoomView, rulesForm, roomRows, startRoom, drawQr } from './rooms.js';
import { MapPicker, MAP_INFO, picture } from './maps.js';
import { Pad } from './pad.js';
import { TacMap } from './tacmap.js';
import { drawIcons, icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const LIME = '#d8ff3e';
const CORAL = '#ff5a47';
const SKY = '#7fd4ff';
const TIPS = [
  'Energy bombs bounce. Throw one around a corner.', 'Hold the weapon button to look at your weapon.', 'The green lane in Neon Harbor makes you faster.', 'Power cells explode when you shoot them.',
  'On the frozen lake you keep sliding. Turn early.', 'Ice walls break when you shoot them. Some hide a shortcut.', 'The radar only shows players who just fired.', 'A head hit does much more damage.', 'Your shield can be used once each time you come back.', 'Tagging players fills your boost. It makes every shot stronger.',
  'Small boxes break. They come back after a while.', 'Tap the radar to open the full map.', 'You can move every button in Settings, under Controls.',
];

const store = {
  get(key) { try { return localStorage.getItem(`beamduel-${key}`); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(`beamduel-${key}`, value); } catch { return; } },
};

drawIcons();
const vision = native && window.Capacitor.isPluginAvailable?.('Tracker') ? new NativeVision() : new Vision($('camera'));
let scene;
try {
  scene = new Scene($('scene'));
} catch {
  note('homeNote', 'This browser can’t draw 3D graphics, so the game can’t run here.', true);
  ['create', 'playOpen', 'solo', 'armoryOpen', 'lookOpen'].forEach((id) => { $(id).disabled = true; });
  throw new Error('WebGL is not available');
}
vision.orientation = () => (scene.hasGyro ? scene.camera.quaternion.toArray() : null);
vision.onChange = () => renderLobby();
const CLICKS = ['mag-in', 'cell-in', 'shell-in', 'rack', 'slap'];
scene.view.cue = (name) => {
  if (document.body.dataset.screen !== 'play') return;
  play(name, 0.8, mode === 'world' ? 'room' : null);
  if (CLICKS.includes(name)) buzz(10);
};
const overlay = $('overlay').getContext('2d');
const net = new Net(onMessage, onDown);

let size = { w: 0, h: 0 };
let mode = null;
let duel = null;
let solo = null;
let world = null;
let waiting = null;
let moving = null;
let looking = null;
let wakeLock = null;
let bannerTimer;
let hitFx = null;
let busy = false;
let incoming = null;
let debug = new URLSearchParams(location.search).has('debug');
let streak = 0;
let trackerFailed = false;
let trial = null;
let roomPlan = startRoom();
/* The map someone likes to play online. This is the same saved choice that earlier versions used. */
let mapWish = MAPS[store.get('map')] || store.get('map') === 'any' ? store.get('map') : 'any';
if (!store.get('room') && MAPS[mapWish]) roomPlan = { ...roomPlan, map: mapWish };
let gained = { coins: 0, xp: 0 };
let tasksBefore = null;
let soloStats = { shots: 0, hits: 0 };
let ping = 0;
const wallet = new Wallet(onWallet);
const wardrobe = new Wardrobe(scene);
const thumbs = new Thumbs(scene);
const pad = new Pad($('pad'));
const tacmap = new TacMap($('tacmap'));
const roomView = new RoomView({ send: (msg) => net.send(msg), link: (code) => `${server}/?room=${code}`, play });
const me = {};
const armory = new Armory({
  scene, wallet, wardrobe, thumbs, store, play, note, show, celebrate, openShop: () => rewards.openShop(),
  tryOut: (id) => {
    trial = id;
    show('home');
    afterRules(startSolo);
  },
  onWear: () => {
    keepLook();
    if (mode === 'world') net.send({ t: 'look', loadout: armory.loadout, finish: armory.finish, outfit: armory.outfit });
  },
});
const account = new Account({ wallet, thumbs, scene, armory, show, entered, left: signedOut });
const rewards = new Rewards({ wallet, armory, account, show });
wallet.typed = () => store.get('name') ?? '';
wallet.wantsGuest = store.get('guest') === 'yes';
resetMe();

function resetMe() {
  Object.assign(me, {
    hp: MAX_HP, shield: 0, shieldUsed: false, flashUsed: false, ammo: fullAmmo(), readyAt: {}, nextFire: 0, held: false, burst: 0, chillUntil: 0, overUntil: 0,
  });
}

function note(id, text, bad = false) {
  $(id).textContent = text;
  $(id).classList.toggle('bad', bad);
}

function show(screenName) {
  document.body.dataset.mode = mode ?? '';
  document.body.dataset.screen = screenName;
  scene.mode = { home: 'home', shop: 'home', profile: 'home', rewards: 'home', worlds: 'home', room: 'home', loading: 'home', armory: 'armory', play: 'play', results: world?.map ? 'play' : 'home' }[screenName] ?? 'off';
  if (scene.mode === 'home') wardrobe.show(armory.finish, armory.outfit, armory.loadout[0]);
  if (screenName !== 'play') release();
  if (screenName === 'play') {
    pad.place();
    tacmap.close();
  }
  if (screenName === 'home') renderHome();
  if (screenName !== 'worlds') clearInterval(roomPoll);
}

function banner(title, text = '', ms = 0) {
  clearTimeout(bannerTimer);
  const { children, classList } = $('banner');
  classList.toggle('show', !!title);
  if (children[0].textContent !== String(title)) children[0].replaceWith(make('strong', { textContent: title }));
  $('banner').children[1].textContent = text;
  if (ms) bannerTimer = setTimeout(() => banner(''), ms);
}

function fade(id, opacity, ms) {
  $(id).getAnimations().forEach((a) => a.cancel());
  $(id).animate([{ opacity: 0 }, { opacity, offset: 0.08 }, { opacity: opacity * 0.9, offset: 0.45 }, { opacity: 0 }], { duration: ms });
}

function resize() {
  size = { w: window.innerWidth, h: window.innerHeight };
  const ratio = Math.min(window.devicePixelRatio, 2);
  Object.assign($('overlay'), { width: size.w * ratio, height: size.h * ratio });
  overlay.setTransform(ratio, 0, 0, ratio, 0, 0);
  const probe = make('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(probe);
  const inset = getComputedStyle(probe);
  $('hud').style.setProperty('--inset-left', inset.paddingLeft);
  $('hud').style.setProperty('--inset-right', inset.paddingRight);
  $('hud').style.setProperty('--inset-bottom', inset.paddingBottom);
  probe.remove();
  scene.resize(size.w, size.h);
  if (!pad.editing) pad.place();
}

function applySettings() {
  document.body.dataset.colors = settings.colors;
  document.body.classList.toggle('calm', !!settings.calm);
  $('hud').style.setProperty('--s', settings.hud / 100);
  scene.view.setSide(settings.hand ? -1 : 1);
  setVolume();
  pad.place();
}

/* Player level and name on the main menu. */
function renderHome() {
  const level = levelOf(wallet.xp);
  const [from, to] = [xpFor(level), xpFor(level + 1)];
  $('rank').textContent = level;
  $('xpBar').style.transform = `scaleX(${(wallet.xp - from) / (to - from)})`;
  $('xpText').textContent = `Level ${level}. ${to - wallet.xp} XP to the next.`;
  if (wallet.ready) count($('purse').lastElementChild, wallet.coins);
  else $('purse').lastElementChild.textContent = 'Shop';
  thumbs.fill($('profileOpen').firstElementChild, 'outfit', armory.outfit, armory.finish);
  rewards.renderHome();
}

/* The name, character, weapons and settings travel with the account. What the account knows wins, except on its first visit. */
let lookTimer;
function keepLook(soon = 1200) {
  clearTimeout(lookTimer);
  lookTimer = setTimeout(() => {
    if (!wallet.ready) return;
    const { loadout, finish, outfit } = armory;
    wallet.call('save', { loadout, finish, outfit, prefs: { ...settings }, ...(store.get('name') && store.get('name') !== wallet.name && { name: store.get('name') }) }).catch(() => {});
  }, soon);
}
function adopt() {
  if (!wallet.ready) return;
  const fresh = !wallet.outfit && !wallet.finish && !wallet.loadout;
  if (wallet.name) {
    store.set('name', wallet.name);
    $('name').value = wallet.name;
  }
  if (wallet.outfit) store.set('outfit', wallet.outfit);
  if (wallet.finish) store.set('finish', wallet.finish);
  if (wallet.loadout) store.set('loadout', wallet.loadout.join(','));
  for (const [key, value] of Object.entries(wallet.prefs ?? {})) if (key in settings) setSetting(key, value);
  if (wallet.prefs) applySettings();
  armory.wearOwned();
  if (fresh || (!wallet.name && store.get('name'))) keepLook(0);
}
/* Someone is in: a guest, a returning player, or null when the account is still on its way. */
function entered(data, quiet = false) {
  if (data !== null || quiet) adopt();
  if (quiet) return;
  /* A guest who can't be found anymore simply starts again. Someone with a sign-in is asked to use it. */
  wallet.wantsGuest = data === null || wallet.guest;
  store.set('guest', wallet.wantsGuest ? 'yes' : 'no');
  if (document.body.dataset.screen === 'welcome') {
    show('home');
    afterWelcome?.();
    afterWelcome = null;
  } else if (document.body.dataset.screen === 'home') show('home');
  if (data !== null) {
    rewards.notices();
    rewards.catchUp();
  }
}
let afterWelcome = null;
function signedOut(text) {
  store.set('guest', 'no');
  store.set('name', '');
  wallet.wantsGuest = false;
  $('name').value = '';
  ['outfit', 'finish', 'loadout'].forEach((key) => store.set(key, key === 'loadout' ? 'carbine,pump,pulse' : ''));
  armory.wearOwned();
  account.welcome(text);
}
async function keepAwake() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    wakeLock = null;
  }
}

function cameraProblem(error) {
  if (error.message === 'insecure') return 'The camera only works on a secure (https) link. Open the game from its https address.';
  if (error.name === 'NotAllowedError' && native) return 'The game needs your camera. Turn it on in Settings, under Beam Duel, then try again.';
  if (error.name === 'NotAllowedError') return 'The game needs your camera. Allow it for this site in your browser settings, then try again.';
  if (error.name === 'NotFoundError') return 'No camera was found on this device.';
  return 'The camera didn’t start. Close other apps that use it, then try again.';
}

const askMotion = () => window.DeviceOrientationEvent?.requestPermission?.().catch(() => 'denied');

async function prepare(tracking = true) {
  if (busy) return false;
  busy = true;
  unlockAudio();
  note('homeNote', 'Starting the camera…');
  try {
    await askMotion();
    await vision.startCamera({ tracking });
    note('homeNote', '');
    keepAwake();
    return true;
  } catch (error) {
    note('homeNote', cameraProblem(error), true);
    return false;
  } finally {
    busy = false;
  }
}

function goHome(message = '', bad = false) {
  clearTimeout(partyTimer);
  document.body.classList.remove('party');
  const played = mode;
  mode = null;
  duel = null;
  solo?.dispose();
  solo = null;
  leaveWorld();
  hitFx = null;
  vision.stopCamera();
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  setZoom(1);
  me.overUntil = me.chillUntil = 0;
  trial = null;
  armory.wearOwned();
  armory.close();
  banner('');
  note('homeNote', message, bad);
  history.replaceState(null, '', location.pathname);
  show('home');
  if (played) wallet.refresh(true);
}

function loadTracker() {
  trackerFailed = false;
  vision.loadTracker().then(renderLobby).catch(() => {
    trackerFailed = true;
    renderLobby();
  });
}

function afterRules(next) {
  if (store.get('rules') === 'yes') return next();
  $('rules').hidden = false;
  $('rulesOk').onclick = () => {
    store.set('rules', 'yes');
    $('rules').hidden = true;
    next();
  };
  return undefined;
}

async function enterDuel(first) {
  if (!server) return note('homeNote', 'Duels are not available yet. You can still train with drones.', true);
  show('home');
  if (!(await prepare())) return undefined;
  mode = 'duel';
  loadTracker();
  note('homeNote', 'Connecting…');
  net.open({ ...first, name: $('name').value.trim(), wallet: wallet.pass });
  return undefined;
}

function leaveWorld() {
  world?.dispose();
  world = null;
  waiting = null;
  roomView.state = null;
  ambience(null);
  moving = looking = null;
  scene.view.visible = true;
  $('knob').style.transform = '';
  $('feed').replaceChildren();
  $('skip').hidden = true;
  document.body.classList.remove('quiet');
  tacmap.close();
}

async function enterByCode(code) {
  if (!server) return note('playNote', 'Playing with friends is not available yet. You can still train with drones.', true);
  unlockAudio();
  note('playNote', 'Looking for that code…');
  await askMotion();
  let kind;
  try {
    kind = await net.peek(code);
  } catch {
    return note('playNote', 'The game server didn’t answer. Try again in a moment.', true);
  }
  note('playNote', '');
  if (kind === 'world') return enterWorld({ how: 'join', code });
  if (kind === 'duel') return enterDuel({ t: 'join', code });
  return note('playNote', 'Nothing has that code. Check the four letters.', true);
}

async function enterWorld(first) {
  if (!server) return note('playNote', 'The online world is not available yet. You can still train with drones.', true);
  unlockAudio();
  await askMotion();
  mode = 'world';
  const map = first.room?.map ?? (MAPS[first.map] ? first.map : 'harbor');
  loading(map, 0.04, 'Connecting. This can take a minute if the server was asleep.');
  keepAwake();
  if (!wallet.ready) await Promise.race([wallet.open().catch(() => {}), new Promise((done) => { setTimeout(done, 70000); })]);
  if (mode !== 'world') return undefined;
  const { loadout, finish, outfit } = armory;
  net.open({ t: 'world', ...first, name: $('name').value.trim(), loadout, finish, outfit, wallet: wallet.pass });
  return undefined;
}

/* The bar only moves when a real step has finished. */
function loading(map, part, text) {
  const root = $('loading');
  if (document.body.dataset.screen !== 'loading') {
    root.querySelector('.tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
    root.querySelector('.steps i').style.transform = 'scaleX(0)';
    show('loading');
  }
  root.querySelector('.shot').style.backgroundImage = `url(${picture(map)})`;
  root.querySelector('h2').textContent = MAPS[map].name;
  root.querySelector('.about').textContent = MAP_INFO[map].about;
  root.querySelector('.steps i').style.transform = `scaleX(${part})`;
  root.querySelector('.note').textContent = text;
}

function feed(text, mine = false, sign = '') {
  const line = make('p', { innerHTML: sign ? icon(sign) : '' }, make('span', { textContent: text }));
  line.classList.toggle('mine', mine);
  $('feed').prepend(line);
  while ($('feed').children.length > 4) $('feed').lastChild.remove();
  setTimeout(() => { line.style.opacity = 0; }, 4200);
  setTimeout(() => line.remove(), 4700);
}

function medal(text) {
  const el = $('medal');
  el.textContent = text;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([{ opacity: 0, transform: 'scale(1.6)' }, { opacity: 1, transform: 'scale(1)', offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 1700 });
  play('medal', 0.6);
}

const ROWS = { 2: 'Double tag', 3: 'Triple tag', 4: 'On fire', 5: 'Unstoppable', 7: 'Beam master' };

function newMatch() {
  gained = { coins: 0, xp: 0 };
  tasksBefore = structuredClone(wallet.tasks ?? null);
  resetMe();
  me.charge = 0;
  streak = 0;
}

/* While a map is being built, messages wait in line so nothing is lost. */
async function openWorld(msg) {
  waiting = [];
  loading(msg.map, 0.1, 'Connected');
  try {
    await world.prepare(msg.map, (part, text) => loading(msg.map, part, text));
  } catch (error) {
    console.error('The map did not load', error);
    if (world) {
      net.leave();
      goHome('The map didn’t load on this device. Try the Low graphics setting.', true);
    }
    return;
  }
  const queue = waiting;
  waiting = null;
  if (!world || mode !== 'world') return;
  world.onMessage({ ...msg, liveIn: Math.max(0, (msg.liveIn ?? 0) - (performance.now() - msg.gotAt)), endsIn: msg.endsIn === null || msg.endsIn === undefined ? msg.endsIn : msg.endsIn - (performance.now() - msg.gotAt) });
  queue.forEach((m) => world?.onMessage(m));
}

function openArena() {
  world = new WorldGame(scene, {
    entered: (w) => {
      endParty();
      banner('');
      newMatch();
      $('worldCode').hidden = w.online;
      $('worldCode').lastElementChild.textContent = w.code;
      $('bomb').classList.toggle('banned', w.room?.bombs === false);
      history.replaceState(null, '', w.online ? location.pathname : `?room=${w.code}`);
      setWeapon(kit()[0]);
      show('play');
      const intro = w.phase === 'intro' && w.cinema;
      document.body.classList.toggle('quiet', !!intro);
      $('skip').hidden = !intro;
      if (!intro) {
        feed(w.online ? 'Vote for the next map after each round' : 'Share the code to invite friends');
        banner(w.map.name, `First to ${w.goal} tags`, 1800);
      }
    },
    board: (w) => {
      $('myName').textContent = w.name(w.you);
      const rank = w.list.findIndex((p) => p.id === w.you);
      $('myScore').textContent = rank < 0 ? '' : `#${rank + 1}`;
      const top = w.list.slice(0, 4);
      if (rank >= 4) top[3] = w.list[rank];
      $('board').replaceChildren(...top.map((p) => make('li', { className: `${p.id === w.you ? 'me' : ''} ${p.bot ? 'bot' : ''}` }, make('span', { textContent: p.bot ? `${p.name} (bot)` : p.name }), make('b', { textContent: p.tags }))));
    },
    fresh: () => {
      const { charge } = me;
      resetMe();
      me.charge = charge;
      if (world?.phase === 'live') banner('');
      scene.view.hold(scene.weapon, scene.blaster(scene.weapon));
    },
    self: (state) => Object.assign(me, state),
    picked: (kind) => {
      play(kind === 'mega' ? 'mega' : 'pickup');
      buzz(20);
      if (kind === 'mega') banner('Mega power', 'Full health, shield and boost', 1500);
      else showHit({ heal: '+40 health', shield: 'Shield full' }[kind] ?? '+50 boost');
      fade('boost', kind === 'mega' ? 0.7 : 0.35, 500);
    },
    mapped: (map) => ambience(map.id),
    raining: (amount) => setRain(amount),
    stepped: (kind, loud, at) => play(`step-${kind}`, loud, at ?? 'room'),
    jumped: () => play('jump', 0.7),
    landed: (kind) => {
      play('land', 0.7);
      play(`step-${kind}`, 1, 'room');
    },
    launched: () => {
      play('launch');
      buzz(30);
    },
    blast: (loud, far, at) => {
      play('blast', loud, at);
      if (far < 9) buzz(90);
    },
    warped: () => {
      play('warp');
      buzz(50);
      fade('blind', 0.35, 350);
    },
    hurt: (msg) => {
      hurt(msg.absorbed === msg.damage);
      if (msg.chill) {
        me.chillUntil = performance.now() + CHILL_MS;
        play('chill');
      }
      pointAt(msg.x, msg.z);
    },
    dealt: (msg) => {
      showHit(msg.absorbed === msg.damage ? 'Shield' : `${msg.damage}`, msg.zone);
      markHit(msg.zone === 'head' ? LIME : msg.absorbed === msg.damage ? '#35d9ff' : '#ffffff');
    },
    heard: (id, loud, at) => play(id, loud, at),
    power: (what, kind, ms) => {
      if (what === 'slowed') {
        me.chillUntil = Math.max(me.chillUntil ?? 0, performance.now() + ms);
        play('chill');
        showHit('Slowed');
      } else if (what === 'got') {
        play('power-got');
        buzz(30);
        powerCard(kind, `${POWERS[kind].text}. ${touch ? 'Tap the button' : `Press ${keyName(powerKey())}`} to use it.`);
      } else if (what === 'used') {
        buzz(40);
        if (POWERS[kind].ms) powerCard(kind, POWERS[kind].text);
        else $('powerCard').hidden = true;
      } else if (what === 'saved') {
        banner('Second chance', `Back with ${POWERS.second.heal} health`, 1500);
        buzz(90);
      } else {
        play('power-over', 0.6);
        if (what === 'broke') showHit('Shield broke');
      }
    },
    over: (mine) => {
      play('over', mine ? 1 : 0.4);
      if (mine) me.overUntil = performance.now() + OVER_MS;
    },
    tagged: ({ by, who, w: gun, row = 0, back = 3000 }, w) => {
      const self = by === who;
      const sign = gun === 'bomb' ? 'bomb' : 'aim';
      feed(self ? `${w.name(by)} got caught in their own blast` : `${w.name(by)} tagged ${w.name(who)}`, by === w.you || who === w.you, sign);
      if (by === w.you && !self) {
        play('boom');
        play('win', 0.5);
        buzz(50);
        showHit('Tagged!', 'head');
        markHit(LIME, true);
        if (ROWS[row]) medal(ROWS[row]);
      }
      if (who === w.you) {
        release();
        me.overUntil = me.chillUntil = 0;
        play('lose');
        const wait = Math.round(back / 1000);
        if (w.phase === 'live') banner('Tagged out', `${self ? 'That was your own bomb.' : `${w.name(by)} got you.`} Back in ${wait} second${wait === 1 ? '' : 's'}.`);
      }
    },
    won: (msg) => {
      release();
      banner('');
      tacmap.close();
      document.body.classList.remove('quiet');
      if (!world.party) play(msg.by === world.you ? 'win' : 'lose');
      showResults(msg);
    },
    again: () => {
      endParty();
      document.body.classList.remove('quiet');
      $('skip').hidden = true;
      if (document.body.dataset.screen !== 'play') show('play');
      banner('Go', `First to ${world.goal} tags`, 1500);
      play('go');
      buzz(40);
    },
  });
  world.motion = store.get('motion') !== 'off';
  $('motion').classList.toggle('active', world.motion);
}

/* The screen after a match, with the winner behind it. */
const BADGES = [
  ['crown', 'Winner', (m, r) => r.by === m.id], ['aim', 'Sharpshooter', (m) => m.shots >= 15 && m.hits / m.shots >= 0.5], ['star', 'Headhunter', (m) => m.heads >= 5], ['boost', 'Five in a row', (m) => m.best >= 5],
  ['bomb', 'Bomb expert', (m) => m.bombs >= 2], ['shield', 'Untouchable', (m) => m.tags >= 3 && m.outs === 0], ['trophy', 'Heavy hitter', (m) => m.damage >= 1000], ['people', 'Good sport', (m) => m.outs >= 5 && m.tags >= 1],
];
function showResults(msg) {
  const mine = msg.list.find((p) => p.id === world.you) ?? { tags: 0, outs: 0, shots: 0, hits: 0, heads: 0, damage: 0, best: 0, bombs: 0 };
  const won = msg.by === world.you;
  const place = msg.list.findIndex((p) => p.id === world.you) + 1;
  $('resKind').textContent = `${world.map.name}. ${place ? `You came ${place}${['st', 'nd', 'rd'][place - 1] ?? 'th'} of ${msg.list.length}.` : ''}`;
  $('resTitle').replaceWith(make('h2', { id: 'resTitle', className: won ? '' : 'lost', textContent: won ? 'Victory' : msg.by === null ? 'Draw' : 'Defeat' }));
  $('resText').textContent = won ? `First to ${world.goal} tags wins, and that was you.` : msg.by === null ? 'Time is up, and nobody is ahead.' : `${world.name(msg.by)} won the match.`;
  const nums = { Tags: mine.tags, Outs: mine.outs, Accuracy: mine.shots ? `${Math.round((mine.hits / mine.shots) * 100)}%` : '0%', Damage: mine.damage };
  numbers($('resStats'), nums);
  $('resBadges').replaceChildren(...BADGES.filter(([, , check]) => check(mine, msg)).map(([sign, text], n) => {
    const li = make('li', { innerHTML: icon(sign) }, make('span', { textContent: text }));
    li.style.setProperty('--n', n);
    return li;
  }));
  $('resBoard').replaceChildren(make('li', { className: 'head' }, make('span', { textContent: '#' }), make('span', { textContent: 'Player' }), make('span', { textContent: 'Tags' }), make('span', { textContent: 'Outs' }), make('span', { textContent: 'Aim' })), ...msg.list.map((p, i) => make('li', { className: `${p.id === world.you ? 'me' : ''} ${p.bot ? 'bot' : ''}` }, make('b', { textContent: i + 1 }), make('span', { textContent: p.bot ? `${p.name} (bot)` : p.name }), make('b', { textContent: p.tags }), make('span', { textContent: p.outs }), make('span', { textContent: p.shots ? `${Math.round((p.hits / p.shots) * 100)}%` : '–' }))));
  const leads = world.host === world.you;
  $('resAgain').hidden = !msg.room || msg.quick;
  $('resAgain').lastElementChild.textContent = 'Rematch';
  $('resAgain').disabled = false;
  $('resLobby').hidden = !msg.room || msg.quick || !leads;
  world.nextAt = performance.now() + msg.next;
  world.quickEnd = !msg.room || msg.quick;
  votes = {};
  myVote = null;
  $('resLines').replaceChildren();
  $('resVote').hidden = !msg.vote;
  votePicker.show(null, votes);
  $('resNote').textContent = '';
  const party = !!world.party;
  const best = msg.list.find((p) => p.id === msg.by);
  $('partyKind').textContent = won ? 'Victory' : 'Winner';
  $('partyName').replaceWith(make('h2', { id: 'partyName', textContent: won ? 'You win!' : best ? best.name : '' }));
  $('partyText').textContent = best ? `${best.bot ? 'Bot. ' : ''}${best.tags} tag${best.tags === 1 ? '' : 's'}, ${best.shots ? Math.round((best.hits / best.shots) * 100) : 0}% accuracy${won || !place ? '' : `. You came ${place}${['st', 'nd', 'rd'][place - 1] ?? 'th'}.`}` : '';
  /* The buttons are there from the start. Only the numbers wait until the short show is over. */
  clearTimeout(partyTimer);
  document.body.classList.toggle('party', party);
  if (party) {
    play('victory');
    play('cheer', won ? 0.8 : 0.4);
  }
  const { phase } = world;
  setTimeout(() => {
    if (world?.phase !== phase) return;
    show('results');
    if (party) partyTimer = setTimeout(endParty, 3900);
    else renderGains();
  }, party ? 350 : 1500);
}

let partyTimer;
function endParty() {
  clearTimeout(partyTimer);
  if (!document.body.classList.contains('party')) return;
  document.body.classList.remove('party');
  if (world) world.partyDone = true;
  if (document.body.dataset.screen !== 'results') return;
  renderGains();
}

/* Counts a number up, with a soft tick for each step. */
function countUp(el, to, sign = '+') {
  const from = performance.now();
  const long = settings.calm ? 1 : Math.min(900, 250 + to * 5);
  let shown = -1;
  const step = () => {
    const t = Math.min(1, (performance.now() - from) / long);
    const value = Math.round(to * (1 - (1 - t) ** 3));
    if (value !== shown) el.textContent = `${sign}${value}`;
    if (Math.floor(value / 12) !== Math.floor(shown / 12) && shown >= 0 && t < 1) play('tick2', 0.5);
    shown = value;
    if (t < 1 && el.isConnected) requestAnimationFrame(step);
  };
  step();
}

/* Challenges that moved forward in this match. */
function renderSteps() {
  const now = wallet.tasks;
  const rows = [];
  for (const kind of ['daily', 'weekly']) for (const t of now?.[kind] ?? []) {
    const had = tasksBefore?.[kind]?.find((o) => o.id === t.id)?.have;
    if (had === undefined || t.have <= had) continue;
    const task = TASKS[kind][t.id];
    const bar = make('i');
    bar.style.transform = `scaleX(${had / task.goal})`;
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = `scaleX(${Math.min(1, t.have / task.goal)})`; }));
    rows.push(make('li', { className: t.have >= task.goal ? 'done' : '' }, make('span', { textContent: task.text }), make('b', { textContent: t.have >= task.goal ? 'Done' : `${t.have} of ${task.goal}` }), make('div', { className: 'xp' }, bar)));
  }
  $('resTasks').hidden = !rows.length;
  $('resTasks').lastElementChild.replaceChildren(...rows);
}

function numbers(root, list) {
  root.replaceChildren(...Object.entries(list).map(([name, value], n) => {
    const box = make('div', {}, make('b', { textContent: value }), make('span', { textContent: name }));
    box.style.setProperty('--n', n);
    return box;
  }));
}

function renderGains() {
  if (document.body.classList.contains('party')) return;
  renderSteps();
  const level = levelOf(wallet.xp);
  const [from, to] = [xpFor(level), xpFor(level + 1)];
  const levelled = levelOf(wallet.xp - gained.xp) < level;
  $('resRank').textContent = level;
  $('resXp').textContent = levelled ? `Level up! +${gained.xp} XP` : `+${gained.xp} XP`;
  if (gained.counted !== gained.coins) countUp($('resCoins').lastElementChild, gained.coins);
  gained.counted = gained.coins;
  if (gained.total && !gained.shown) {
    gained.shown = true;
    rewards.matchPaid(gained.total, levelled ? level : 0);
  }
  $('resBar').style.transform = `scaleX(${levelled ? 0 : Math.max(0, (wallet.xp - gained.xp - from) / (to - from))})`;
  requestAnimationFrame(() => requestAnimationFrame(() => { $('resBar').style.transform = `scaleX(${(wallet.xp - from) / (to - from)})`; }));
}

async function startSolo() {
  if (!(await prepare(false))) return;
  mode = 'solo';
  beginSolo();
}

function beginSolo() {
  solo?.dispose();
  newMatch();
  soloStats = { shots: 0, hits: 0, down: 0 };
  setWeapon(kit()[0]);
  show('play');
  solo = null;
  $('myName').textContent = 'You';
  $('myScore').textContent = '';
  $('foeName').textContent = 'Drones';
  banner('Look ahead', 'Drones will appear in front of you');
  play('tick');
  setTimeout(() => {
    if (mode !== 'solo' || solo) return;
    solo = new Solo(scene, {
      wave: (n, boss) => { banner(boss ? 'Boss' : `Wave ${n}`, n === 1 ? 'Shoot a drone while its eye grows to stop its shot' : '', n === 1 ? 2600 : 1400); play('go'); },
      cleared: () => { me.hp = Math.min(MAX_HP, me.hp + 30); me.shieldUsed = false; me.flashUsed = false; banner('Clear', '+30 health', 1400); play('win'); },
      charge: () => play('charge'),
      hurt: soloHurt,
      pickup: (kind) => {
        play('pickup');
        if (kind === 'heal') me.hp = Math.min(MAX_HP, me.hp + 25);
        else me.charge = Math.min(100, me.charge + 50);
        showHit(kind === 'heal' ? '+25 health' : '+50 boost');
      },
    });
  }, 1800);
}

function soloHurt(damage) {
  const absorbed = Math.min(me.shield, damage);
  me.shield -= absorbed;
  me.hp = Math.max(0, me.hp - damage + absorbed);
  me.charge = Math.min(100, me.charge + damage * 0.4);
  hurt(absorbed === damage);
  if (me.hp > 0) return;
  solo.active = false;
  const best = Math.max(solo.score, Number(store.get('best')) || 0);
  const isBest = solo.score > 0 && solo.score === best;
  store.set('best', best);
  finishGame(isBest ? 'New best' : 'Tagged out', `Wave ${solo.wave}, ${solo.score} points. Your best is ${best}.`, isBest);
}

function finishGame(title, text, won) {
  banner('');
  $('endTitle').textContent = title;
  $('endTitle').classList.toggle('lost', !won);
  $('endText').textContent = text;
  $('again').disabled = false;
  $('endArmory').disabled = false;
  $('again').lastElementChild.textContent = 'Play again';
  $('endStats').hidden = mode !== 'solo';
  if (mode === 'solo') numbers($('endStats'), { Wave: solo.wave, Points: solo.score, Hits: soloStats.hits, Accuracy: `${soloStats.shots ? Math.round((soloStats.hits / soloStats.shots) * 100) : 0}%` });
  play(won ? 'win' : 'lose');
  show('end');
}

function hurt(blocked) {
  fade('hurt', blocked ? 0.25 : 0.75, 420);
  play('hurt');
  buzz(blocked ? 30 : 90);
}

function onDown(retrying) {
  if (!mode) return;
  if (!retrying) return goHome('The connection was lost. Check your internet and try again.', true);
  if (mode === 'world' && document.body.dataset.screen === 'room') return note('roomNote', 'Reconnecting…');
  if (mode === 'world' && document.body.dataset.screen !== 'play') return;
  if (duel?.phase === 'lobby') note('lobbyNote', 'Reconnecting…');
  else banner('Hold on', 'Reconnecting…');
}

function onMessage(msg) {
  if (msg.t === 'pong') {
    const took = performance.now() - msg.at;
    ping = ping ? ping * 0.7 + took * 0.3 : took;
    return;
  }
  if (msg.t === 'error') return goHome(msg.error, true);
  if (msg.t === 'coins') return coinsEarned(msg);
  if (msg.t === 'expired') return goHome('That game has ended.');
  if (msg.t === 'joined' && msg.kind === 'world') {
    mode = 'world';
    if (!world) openArena();
    return;
  }
  if (mode === 'world') return onWorld(msg);
  if (msg.t === 'left') {
    banner('');
    if (duel) duel.leftName = msg.name;
    return;
  }
  if (msg.t === 'state') return onState(msg);
  if (msg.t === 'incoming') {
    incoming = { at: performance.now(), color: css(WEAPONS[msg.w].color), x: size.w * (msg.hit ? 0.35 + Math.random() * 0.3 : Math.random() < 0.5 ? -0.2 : 1.2) };
    if (!msg.hit) play('miss');
    return;
  }
  if (msg.t === 'over') {
    play('over');
    if (msg.by === duel.you) me.overUntil = performance.now() + OVER_MS;
    else banner('Boosted', `${duel.foe.name} hits harder for ${OVER_MS / 1000} seconds`, 1300);
    return;
  }
  if (msg.t === 'hit') {
    if (msg.by === duel.you) {
      showHit(msg.absorbed === msg.damage ? 'Shield' : `${msg.damage}`, msg.zone);
      markHit(msg.zone === 'head' ? LIME : '#ffffff');
      if (msg.broke) showHit('Shield broken');
      if (msg.healed) play('pickup');
    } else {
      hurt(msg.absorbed === msg.damage);
      if (msg.chill) {
        me.chillUntil = performance.now() + CHILL_MS;
        play('chill');
      }
    }
    return;
  }
  if (msg.t === 'flash') {
    play('flash');
    if (msg.by !== duel.you) {
      fade('blind', settings.calm ? 0.6 : 0.97, 2600);
      buzz(200);
    }
  }
}

function onWorld(msg) {
  if (!world) return;
  if (msg.t === 'lobby') {
    waiting = null;
    world.phase = 'lobby';
    endParty();
    world.endParty();
    world.cinema = null;
    banner('');
    document.body.classList.remove('quiet');
    $('skip').hidden = true;
    if (!['room', 'armory'].includes(document.body.dataset.screen)) {
      play('joined');
      show('room');
      history.replaceState(null, '', msg.quick ? location.pathname : `?room=${msg.code}`);
    }
    roomView.update(msg);
    return;
  }
  if (msg.t === 'votes') {
    votes = msg.count;
    votePicker.show(myVote, votes);
    return;
  }
  if (msg.t === 'rematch') {
    $('resNote').textContent = `${msg.ready} of ${msg.of} want a rematch`;
    return;
  }
  if (msg.t === 'world') {
    if (document.body.dataset.screen === 'armory') armory.close();
    if (world.map?.id !== msg.map) {
      openWorld({ ...msg, gotAt: performance.now() });
      return;
    }
  }
  if (waiting) {
    if (msg.t === 'snap') waiting = waiting.filter((m) => m.t !== 'snap');
    waiting.push(msg);
    return;
  }
  if (msg.t === 'map' && MAPS[msg.map] && world.map?.id !== msg.map) {
    waiting = [];
    loading(msg.map, 0.1, 'Next map');
    world.prepare(msg.map, (part, text) => loading(msg.map, part, text)).then(() => {
      const queue = waiting ?? [];
      waiting = null;
      if (!world) return;
      world.onMessage(msg);
      queue.forEach((m) => world?.onMessage(m));
      if (document.body.dataset.screen !== 'play') show('play');
    });
    return;
  }
  world.onMessage(msg);
}

function onState(state) {
  const before = duel;
  duel = { ...state, endsAt: performance.now() + state.endsIn, leftName: before?.leftName };
  duel.foeOverUntil = performance.now() + (state.players.find((p) => p.id !== state.you)?.over ?? 0);
  const mine = state.players.find((p) => p.id === state.you);
  const foe = state.players.find((p) => p.id !== state.you);
  Object.assign(duel, { mine, foe });
  const changed = before?.phase !== state.phase || before?.round !== state.round;

  if (state.phase === 'countdown' && changed) {
    resetMe();
    streak = 0;
  }
  Object.assign(me, { hp: mine.hp, shield: mine.shield, charge: mine.charge });
  if (state.phase !== 'live') Object.assign(me, { shieldUsed: mine.shieldUsed, flashUsed: mine.flashUsed });

  if (state.phase === 'lobby') {
    if (changed) {
      me.overUntil = me.chillUntil = 0;
      show('lobby');
    }
    if (foe) duel.leftName = null;
    if (state.code !== before?.code) {
      history.replaceState(null, '', `?room=${state.code}`);
      drawQr($('qr'), `${server}/?room=${state.code}`);
    }
    return renderLobby();
  }
  $('myName').textContent = mine.name;
  $('foeName').textContent = foe.name;
  $('myScore').textContent = mine.score;
  $('foeScore').textContent = foe.score;

  if (state.phase === 'matchEnd') {
    if (changed) {
      const won = state.winner === state.you;
      me.overUntil = me.chillUntil = 0;
      finishGame(won ? 'You win' : 'You lose', `${mine.score} to ${foe.score} against ${foe.name}.`, won);
    }
    $('endArmory').disabled = mine.ready;
    $('again').disabled = mine.ready || !foe.online;
    $('again').lastElementChild.textContent = !foe.online ? `${foe.name} is offline` : mine.ready ? `Waiting for ${foe.name}` : foe.ready ? `${foe.name} wants a rematch` : 'Rematch';
    return;
  }
  if (!changed) return;
  if (document.body.dataset.screen !== 'play') {
    setWeapon(kit().includes(scene.weapon) ? scene.weapon : kit()[0]);
    show('play');
  }
  if (state.phase === 'countdown') duel.tick = 4;
  if (state.phase === 'live') {
    banner('Fire', '', 700);
    play('go');
  }
  if (state.phase === 'paused') banner('Paused', `Waiting for ${foe.online ? 'the connection' : foe.name}`);
  if (state.phase === 'roundEnd') {
    release();
    const won = state.winner === state.you;
    banner(state.winner === null ? 'Draw' : won ? 'Tag!' : 'Tagged out', state.winner === null ? 'No point this round' : won ? 'Round to you' : `Round to ${foe.name}`);
    play(won ? 'win' : 'lose');
  }
}

const armorNote = () => (vision.poseState === 'loading' ? ` You can play now. Armor is loading: ${Math.round(vision.progress.pose * 100)}%.` : '');

function renderLobby() {
  if (duel?.phase !== 'lobby') return;
  const { mine, foe, players } = duel;
  $('roomCode').textContent = duel.code;
  $('lobbyTitle').textContent = foe ? `First to ${WINS_NEEDED} rounds wins` : 'Your friend can scan this or type the code';
  $('qr').hidden = !!foe;
  $('lobbyArmory').disabled = mine.ready;
  $('lobbyPlayers').replaceChildren(...players.map((p) => make('li', { className: p.ready ? 'ok' : '' }, make('i', { textContent: p.id }), make('span', { textContent: p.id === duel.you ? `${p.name} (you)` : p.name }), make('em', { textContent: !p.online ? 'Away' : p.ready ? 'Ready' : 'Not ready' }))));
  $('ready').disabled = !vision.ready || !foe || mine.ready;
  $('ready').lastElementChild.textContent = mine.ready ? 'Waiting for your friend' : 'I’m ready';
  $('share').disabled = !!foe;
  const percent = (part) => `${Math.round(part * 100)}%`;
  if (trackerFailed) note('lobbyNote', 'The tracking AI didn’t load. Check your connection and reload the page.', true);
  else if (!vision.ready) note('lobbyNote', vision.progress.person < 1 ? `Loading the tracking AI: ${percent(vision.progress.person)}` : 'Starting the tracking AI…');
  else if (duel.leftName) note('lobbyNote', `${duel.leftName} left the duel.`);
  else if (foe) note('lobbyNote', 'Point your camera at your friend, then tap I’m ready. The game remembers their clothes.' + armorNote());
  else note('lobbyNote', 'Point your camera at someone to test the tracking.' + armorNote());
}

const live = () => (mode === 'world' ? !!world?.alive && world.phase === 'live' && net.ws?.readyState === 1 : mode === 'solo' ? !!solo?.active : duel?.phase === 'live' && net.ws?.readyState === 1);
const aim = () => ({ x: size.w / 2, y: size.h / 2 });
const kit = () => (trial ? [trial, ...armory.loadout.filter((id) => id !== trial)].slice(0, LOADOUT_SIZE) : world?.loadout ?? armory.loadout);

function aimedZone(assist) {
  if (mode === 'solo') return solo?.aimed(assist) ?? null;
  if (mode === 'world') return world?.aimed(assist) ?? null;
  const { body } = vision;
  if (!body || body.hidden || vision.blockers.some((other) => zoneAt(other, aim(), 0.85))) return null;
  const zone = zoneAt(body, aim(), assist);
  return zone ? { body, zone, near: body.scale / size.h / vision.zoom / 0.22 } : null;
}

function showHit(text, zone) {
  const el = $('hitmark');
  el.textContent = zone === 'head' && /\d/.test(text) ? `${text} head` : text;
  el.style.color = zone === 'head' ? LIME : '#eef2f0';
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([{ opacity: 1, transform: 'translateY(6px) scale(1.3)' }, { opacity: 1, transform: 'none', offset: 0.25 }, { opacity: 0, transform: 'translateY(-26px)' }], { duration: 700 });
}

function markHit(color, big = false) {
  const el = $('hitx');
  el.style.color = color;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([{ opacity: 1, transform: `scale(${big ? 1.9 : 1.35})` }, { opacity: 1, transform: `scale(${big ? 1.2 : 0.95})`, offset: 0.4 }, { opacity: 0, transform: 'scale(.9)' }], { duration: big ? 420 : 240 });
}

/* A red arc for each place you were hit from. It keeps pointing there while you turn. */
const hits = [];
function pointAt(x, z) {
  let hit = hits.find((h) => Math.hypot(h.x - x, h.z - z) < 3) ?? hits.find((h) => !h.on);
  if (!hit) {
    if (hits.length >= 5) [hit] = hits;
    else {
      hit = { el: make('i') };
      hits.push(hit);
      $('arrows').append(hit.el);
    }
  }
  Object.assign(hit, { x, z, at: performance.now(), on: true });
}

function drawArrows(now) {
  if (mode === 'solo') {
    const angle = solo?.threat()?.angle ?? null;
    if (!hits.length && angle !== null) pointAt(0, 0);
    if (hits[0]) {
      hits[0].el.style.opacity = angle === null ? 0 : 0.9;
      if (angle !== null) hits[0].el.style.transform = `rotate(${angle}rad)`;
    }
    return;
  }
  for (const hit of hits) {
    const age = (now - hit.at) / 1300;
    hit.on = age < 1 && !!world;
    hit.el.style.opacity = hit.on ? 1 - age * age : 0;
    if (hit.on) hit.el.style.transform = `rotate(${world.angleTo(hit.x, hit.z)}rad)`;
  }
}

function fire(fromBurst = false) {
  const id = scene.weapon;
  const weapon = WEAPONS[id];
  const now = performance.now();
  if (!live() || now < (me.readyAt[id] ?? 0) || (!fromBurst && now < me.nextFire)) return;
  if (me.ammo[id] <= 0) {
    me.held = false;
    me.burst = 0;
    play('empty');
    scene.view.empty();
    buzz(8);
    reload();
    return;
  }
  const slow = now < me.chillUntil ? CHILL_SLOW : 1;
  if (!fromBurst) {
    me.nextFire = now + weapon.interval * (weapon.burst ?? 1) * slow;
    me.burst = (weapon.burst ?? 1) - 1;
  }
  me.burstAt = now + 65;
  me.ammo[id] -= 1;
  soloStats.shots += 1;
  me.bloom = Math.min(1, (me.bloom ?? 0) + 0.25 + weapon.kick * 0.3);
  const target = aimedZone(weapon.assist);
  scene.shoot(!!target, mode === 'world' ? world.reach() : 12);
  play(id, 1, mode === 'world' ? 'room' : null);
  buzz(12);
  streak = target ? streak + 1 : 0;
  if (target) {
    soloStats.hits += 1;
    hitFx = { at: now, zone: target.zone, color: css(weapon.color) };
    play(target.zone === 'head' ? 'head' : 'hit');
  }
  if (mode === 'world') {
    net.send({ t: 'fire', w: id, ...world.shot() });
    world.fired(id);
  } else if (mode === 'duel') {
    net.send({ t: 'fire', w: id, z: target?.zone ?? null, n: target?.near ?? 0 });
  } else if (target?.pickup) {
    solo.collect(target.pickup);
  } else if (target) {
    const damage = damageFor(id, target.zone, target.near, now < me.overUntil);
    showHit(`${damage}`, target.zone);
    markHit(target.zone === 'head' ? LIME : '#ffffff');
    if (now >= me.overUntil) me.charge = Math.min(100, me.charge + damage * 0.35);
    if (weapon.leech) me.hp = Math.min(MAX_HP, me.hp + Math.round(damage * weapon.leech * 0.5));
    if (weapon.chill) solo.chill = CHILL_MS / 1000;
    if (solo.damage(target.drone, damage)) {
      play('boom');
      buzz(50);
    }
  }
  if (me.ammo[id] === 0) setTimeout(() => { if (me.ammo[id] === 0) reload(id); }, 250);
}

function reload(id = scene.weapon) {
  const now = performance.now();
  if (!live() || now < (me.readyAt[id] ?? 0) || me.ammo[id] === WEAPONS[id].mag) return;
  me.ammo[id] = WEAPONS[id].mag;
  me.reloadMs = WEAPONS[id].reload * (world?.powers.has('drive') ? POWERS.drive.reload : 1);
  me.readyAt[id] = now + me.reloadMs;
  net.send({ t: 'reload', w: id });
}

function setWeapon(id) {
  me.burst = 0;
  scene.setWeapon(id);
  $('swap').lastElementChild.textContent = WEAPONS[id].name;
  $('hud').style.setProperty('--gun', css(WEAPONS[id].color));
  thumbs.fill($('swap').firstElementChild, 'weapon', id, armory.finish);
}

function swapTo(slot) {
  const id = kit()[slot];
  if (!id || id === scene.weapon) return;
  setWeapon(id);
  setZoom(1);
  play('swap');
}

function onWallet(ownedChanged) {
  const screen = document.body.dataset.screen;
  if (screen === 'results' && !document.body.classList.contains('party')) renderSteps();
  if (ownedChanged && ['home', 'armory', 'shop', 'worlds', 'profile', 'rewards', 'room', 'results', 'end', 'lobby'].includes(screen)) {
    armory.wearOwned();
    if (!['armory', 'results', 'end'].includes(screen)) {
      armory.close();
      if (scene.mode === 'home') wardrobe.show(armory.finish, armory.outfit, armory.loadout[0]);
    }
  }
  if (screen === 'home') renderHome();
  if (screen === 'armory') armory.render();
  if (screen === 'shop') rewards.renderShop();
  if (screen === 'rewards') rewards.render();
  if (screen === 'welcome') account.ways();
}

function coinsEarned(msg) {
  wallet.take({ coins: msg.coins, xp: msg.xp, rev: msg.rev });
  gained.coins += msg.add;
  gained.xp += msg.gained ?? 0;
  if (msg.done?.length) rewards.finished(msg.done);
  if (msg.end) {
    gained.total = msg.total;
    if (msg.add) play('coin', 0.7);
    if (document.body.dataset.screen === 'results') renderGains();
    else if (document.body.dataset.screen === 'end') $('endText').textContent += ` +${gained.coins} coins, +${gained.xp} XP.`;
    /* The rest of the account, like challenges, comes fresh from the server. */
    wallet.open().catch(() => {});
  } else if (mode === 'world' && msg.add) feed(`+${msg.add} coins`, true);
  if (msg.full && !coinsEarned.told) {
    coinsEarned.told = true;
    if (mode === 'world') feed('That’s all the coins matches pay today');
  }
}

function useOver() {
  if (!live() || me.charge < 100) return;
  me.charge = 0;
  net.send({ t: 'over' });
  if (mode === 'solo') {
    me.overUntil = performance.now() + OVER_MS;
    play('over');
  }
}

function release() {
  me.held = false;
  $('fire').classList.remove('held');
}

function setZoom(zoom) {
  vision.setZoom(zoom);
  scene.setZoom(zoom);
  $('zoom').classList.toggle('active', zoom > 1);
}

function useShield() {
  if (!live() || me.shieldUsed) return;
  me.shieldUsed = true;
  play('shield');
  if (mode === 'solo') me.shield = SHIELD_HP;
  net.send({ t: 'shield' });
}

function useFlash() {
  if (!live() || me.flashUsed) return;
  me.flashUsed = true;
  net.send({ t: 'flash' });
  if (mode === 'solo') {
    solo.stun = 4;
    play('flash');
  }
}

const tiles = {};
function tileOf(id) {
  if (tiles[id]) return tiles[id];
  const canvas = Object.assign(document.createElement('canvas'), { width: 120, height: 120 });
  const ctx = canvas.getContext('2d');
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    ctx.setTransform(x ? -1 : 1, 0, 0, y ? -1 : 1, x * 120, y * 120);
    ctx.drawImage(scene.swatches()[id], 26, 26, 60, 60, 0, 0, 60, 60);
  }
  tiles[id] = canvas;
  return canvas;
}

function drawBody(now) {
  overlay.clearRect(0, 0, size.w, size.h);
  if (debug && mode === 'duel' && vision.ready) {
    for (const box of vision.debugBoxes()) {
      overlay.strokeStyle = overlay.fillStyle = box.locked ? LIME : '#ffffff';
      overlay.lineWidth = 1.5;
      overlay.strokeRect(box.x - box.w / 2, box.y - box.h / 2, box.w, box.h);
      overlay.fillText(`${box.id}  ${box.score.toFixed(2)}`, box.x - box.w / 2, box.y - box.h / 2 - 4);
    }
  }
  if (mode !== 'duel' || !['lobby', 'play'].includes(document.body.dataset.screen)) return;
  const { body } = vision;
  if (!body || body.hidden) return drawIncoming(now, size.w / 2, size.h * 0.4);
  const [hx, hy, bx, by, s] = [body.head.x, body.head.y, body.hips.x, body.hips.y, body.scale];
  const top = hy - s * 0.5;
  const bottom = by + s * 0.15;
  const cx = (hx + bx) / 2;
  const half = s * 0.72;
  const worn = duel?.foe?.finish ?? 'bone';
  const look = FINISHES[worn];
  const skin = look.kind && body.p ? overlay.createPattern(tileOf(worn), 'repeat') : null;
  skin?.setTransform(new DOMMatrix([s / 240, 0, 0, s / 240, cx, top]));
  const boosted = duel?.foe && duel.foeOverUntil > now;
  if (boosted) {
    const aura = overlay.createRadialGradient(cx, (top + bottom) / 2, s * 0.3, cx, (top + bottom) / 2, s * 1.4);
    aura.addColorStop(0, '#d8ff3e88');
    aura.addColorStop(1, '#d8ff3e00');
    overlay.fillStyle = aura;
    overlay.fillRect(cx - s * 1.5, top - s, s * 3, bottom - top + s * 2);
  }
  if (body.p) drawArmor(overlay, body.p, s, { ...look, skin }, boosted ? LIME : SKY, duel?.foe?.hp ?? MAX_HP, now / 1000);
  else {
    const { x, y, w, h } = body.box;
    const arm = Math.min(w, h) * 0.22;
    overlay.lineWidth = 4;
    overlay.strokeStyle = boosted ? LIME : SKY;
    overlay.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [cornerX, cornerY] = [x + (sx * w) / 2, y + (sy * h) / 2];
      overlay.moveTo(cornerX - sx * arm, cornerY);
      overlay.lineTo(cornerX, cornerY);
      overlay.lineTo(cornerX, cornerY - sy * arm);
    }
    overlay.stroke();
  }
  overlay.lineWidth = 3;

  const { foe } = duel ?? {};
  if (foe && duel.phase !== 'lobby') {
    const width = Math.min(150, Math.max(70, half * 1.6));
    overlay.fillStyle = '#120d19cc';
    overlay.fillRect(cx - width / 2, top - 18, width, 8);
    overlay.fillStyle = CORAL;
    overlay.fillRect(cx - width / 2, top - 18, (width * foe.hp) / MAX_HP, 8);
    if (foe.shield > 0) {
      const middle = (top + bottom) / 2;
      const ry = (bottom - top) * 0.62;
      const wobble = 1 + Math.sin(now / 160) * 0.015;
      overlay.fillStyle = '#7fd4ff2e';
      overlay.strokeStyle = SKY;
      overlay.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        overlay.lineTo(cx + Math.cos(a) * half * 1.3 * wobble, middle + Math.sin(a) * ry * wobble);
      }
      overlay.closePath();
      overlay.fill();
      overlay.stroke();
    }
  }

  drawIncoming(now, (hx + bx) / 2, hy + s * 0.6);
  const age = hitFx ? (now - hitFx.at) / 320 : 1;
  if (age < 1) {
    const { x, y } = aim();
    overlay.strokeStyle = hitFx.color;
    overlay.globalAlpha = 1 - age;
    overlay.lineWidth = 4;
    overlay.beginPath();
    for (let i = 0; i < 9; i += 1) {
      const a = i * 0.698 + hitFx.at;
      const r = 14 + age * s * 0.35;
      overlay.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      overlay.lineTo(x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14));
    }
    const r = 10 + age * s * 0.5;
    overlay.moveTo(x + r, y);
    overlay.arc(x, y, r, 0, 7);
    overlay.stroke();
    overlay.globalAlpha = 1;
  }
}

function drawIncoming(now, x, y) {
  const age = incoming ? (now - incoming.at) / 260 : 1;
  if (age >= 1) return;
  const t = Math.min(1, age * 1.8);
  const tx = incoming.x;
  const ty = size.h * 1.05;
  overlay.save();
  overlay.globalAlpha = 1 - age;
  overlay.lineCap = 'round';
  for (const [width, color] of [[26 * t + 6, incoming.color], [9 * t + 2, '#ffffff']]) {
    overlay.lineWidth = width;
    overlay.strokeStyle = color;
    overlay.beginPath();
    overlay.moveTo(x + (tx - x) * t * 0.35, y + (ty - y) * t * 0.35);
    overlay.lineTo(x + (tx - x) * t, y + (ty - y) * t);
    overlay.stroke();
  }
  overlay.restore();
}

function drawDebug() {
  const { stats, tracker, body } = vision;
  $('debug').hidden = !debug;
  $('debug').textContent = [
    `people ${stats.person.toFixed(0)} ms, ${stats.personRate.toFixed(0)}/s`, `pose ${stats.pose.toFixed(0)} ms, ${stats.poseRate.toFixed(0)}/s`,
    stats.info.trim(), `camera ${vision.cameraSize}, light x${vision.gain.toFixed(1)}`, `gyro ${scene.hasGyro ? 'on' : 'off'}, friend ${tracker.friend ? 'saved' : 'no'}`,
    `target ${body ? (body.p ? 'body' : 'box') : 'none'}, people ${tracker.tracks.length}`, stats.error ?? '',
  ].join('\n');
}

const text = (id, value) => { if ($(id).textContent !== String(value)) $(id).textContent = value; };
const minutes = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
let chipKey = '';

function drawHud(now) {
  const playing = document.body.dataset.screen === 'play';
  $('boost').classList.toggle('on', playing && now < me.overUntil);
  $('frost').classList.toggle('on', playing && now < me.chillUntil);
  if (!playing) return;
  const id = scene.weapon;
  const part = reloadPart(now);
  const reloading = part !== null;
  const fill = scene.view.fullAt(id);
  $('myHp').style.transform = $('myGhost').style.transform = `scaleX(${me.hp / MAX_HP})`;
  $('myShield').style.transform = `scaleX(${me.shield / SHIELD_HP})`;
  $('myShield').parentElement.classList.toggle('none', !(me.shield > 0));
  $('vitals').classList.toggle('low', me.hp <= 30 && me.hp > 0);
  text('ammo', reloading ? (part >= fill ? WEAPONS[id].mag : 0) : me.ammo[id]);
  text('mag', `/ ${WEAPONS[id].mag}`);
  $('fire').classList.toggle('empty', reloading ? part < fill : me.ammo[id] <= Math.ceil(WEAPONS[id].mag * 0.2));
  $('ring').classList.toggle('on', reloading);
  if (reloading) $('ringOn').style.strokeDasharray = `${part * 100} 100`;
  $('shield').disabled = me.shieldUsed;
  $('flash').disabled = me.flashUsed;
  const charge = now < me.overUntil ? 100 * (me.overUntil - now) / OVER_MS : me.charge ?? 0;
  $('over').lastElementChild.style.transform = `scaleY(${charge / 100})`;
  $('over').classList.toggle('full', me.charge >= 100);
  $('over').disabled = me.charge < 100;
  text('combo', mode === 'solo' && solo?.comboTime > 0 && solo.combo > 1 ? `×${Math.min(5, solo.combo)}` : streak > 3 ? `${streak} in a row` : '');
  me.bloom = (me.bloom ?? 0) * 0.86;
  const spread = 7 + me.bloom * 13 + (mode === 'world' && world ? Math.min(1, world.speed / 5) * 5 + (world.grounded ? 0 : 7) : 0);
  $('cross').style.setProperty('--gap', `${(vision.zoom > 1 ? spread * 0.55 : spread).toFixed(1)}px`);
  $('cross').classList.toggle('on', live() && !!aimedZone(WEAPONS[id].assist));
  $('cross').classList.toggle('busy', reloading);

  const chips = [];
  if (now < me.overUntil) chips.push(['boost', `${Math.ceil((me.overUntil - now) / 1000)}`]);
  if (me.shield > 0) chips.push(['shield', Math.ceil(me.shield)]);
  if (now < me.chillUntil) chips.push(['clock', 'Slowed']);
  if (mode === 'world' && world?.safe && world.phase === 'live') chips.push(['star', 'Protected']);
  const key = JSON.stringify(chips);
  if (key !== chipKey) {
    chipKey = key;
    $('chips').replaceChildren(...chips.map(([sign, label]) => make('span', { innerHTML: icon(sign) }, make('b', { textContent: label }))));
  }

  drawPower(now);
  $('relock').hidden = !(mode === 'duel' && duel?.phase === 'live' && vision.someoneElse);
  let hint = '';
  if (mode === 'world' && world) {
    if (now - (world.drawnAt ?? 0) > 45) {
      world.drawnAt = now;
      world.drawRadar($('radar'), foeColor());
      world.drawCompass($('compass'));
    }
    const left = world.endsAt ? Math.max(0, world.endsAt - now) : null;
    text('clock', left === null ? `${world.names.get(world.you)?.tags ?? 0}` : minutes(left));
    text('goal', left === null ? `of ${world.goal} tags` : `${world.names.get(world.you)?.tags ?? 0} of ${world.goal} tags`);
    $('clock').classList.toggle('soon', left !== null && left < 30000);
    $('bomb').lastElementChild.textContent = me.bombs ?? 0;
    $('bomb').classList.toggle('out', !(me.bombs > 0));
    hint = world.cinema ? '' : world.prompt();
    if (world.phase === 'intro') {
      const wait = Math.ceil((world.liveAt - now) / 1000);
      if (!world.cinema && document.body.classList.contains('quiet')) {
        document.body.classList.remove('quiet');
        $('skip').hidden = true;
      }
      if (wait !== world.counted && wait > 0) {
        world.counted = wait;
        if (wait > 3) banner(world.map.name, `First to ${world.goal} tags${world.room?.minutes ? ` in ${world.room.minutes} minutes` : ''}. ${world.list.length} players.`);
        else {
          banner(wait, 'Get ready');
          play('tick');
        }
      }
    }
    if (now - (world.pinged ?? 0) > 2000) {
      world.pinged = now;
      net.send({ t: 'ping', at: now });
      $('ping').dataset.bars = ping < 90 ? 3 : ping < 190 ? 2 : 1;
      $('ping').lastElementChild.textContent = ping ? `${Math.round(ping)} ms` : '';
    }
  } else if (mode === 'solo') {
    const total = solo?.drones.reduce((s, d) => s + d.max, 0) || 0;
    $('foeHp').style.transform = `scaleX(${total ? solo.drones.reduce((s, d) => s + d.hp, 0) / total : 0})`;
    $('foeShield').parentElement.classList.add('none');
    text('foeScore', '');
    text('clock', solo?.score ?? 0);
    text('goal', solo ? `points, wave ${solo.wave}` : '');
    if (!scene.hasGyro) hint = 'Drag to look around';
  } else if (duel?.foe) {
    $('foeHp').style.transform = `scaleX(${duel.foe.hp / MAX_HP})`;
    $('foeShield').style.transform = `scaleX(${duel.foe.shield / SHIELD_HP})`;
    $('foeShield').parentElement.classList.toggle('none', !(duel.foe.shield > 0));
    const left = Math.max(0, duel.endsAt - now);
    text('clock', duel.phase === 'live' ? Math.ceil(left / 1000) : '');
    text('goal', `Round ${duel.round}`);
    if (duel.phase === 'countdown') {
      const tick = Math.min(3, Math.ceil(left / 1000));
      if (tick !== duel.tick) {
        duel.tick = tick;
        banner(tick || 'Fire', `Round ${duel.round}`);
        if (tick) play('tick');
      }
    }
    if (duel.phase === 'live' && now - (vision.seenAt ?? 0) > 1200) hint = 'Can’t see your friend. Keep their upper body in view.';
  }
  if (me.hp <= 30 && me.hp > 0 && live() && now - (me.beat ?? 0) > 900) {
    me.beat = now;
    play('low', 0.5);
  }
  if ($('hint').dataset.text !== hint) {
    $('hint').dataset.text = hint;
    $('hint').replaceChildren(...(hint ? [make('span', { textContent: hint })] : []));
  }
  drawArrows(now);
}
const foeColor = () => ['#ff5a47', '#ffa21a', '#ff4fd0'][settings.colors];

const reloadPart = (now) => {
  const left = (me.readyAt[scene.weapon] ?? 0) - now;
  return left > 0 ? Math.max(0, Math.min(0.999, 1 - left / (me.reloadMs ?? WEAPONS[scene.weapon].reload))) : null;
};

let lastFrame = performance.now();
let trackingFailed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (mode === 'duel') {
    try {
      vision.update(now, size.w, size.h);
      trackingFailed = 0;
    } catch (error) {
      trackingFailed += 1;
      if (trackingFailed === 30) console.error('Body tracking failed', error);
    }
  }
  if (me.burst > 0 && now >= me.burstAt) {
    me.burst -= 1;
    fire(true);
  } else if (me.held && WEAPONS[scene.weapon].auto) fire();
  solo?.update(dt);
  const screen = document.body.dataset.screen;
  if (world?.map && !waiting && ['play', 'results'].includes(screen)) {
    world.update(now, dt, (msg) => net.send(msg));
    listen(scene.camera);
  }
  if (mode === 'duel') vision.sample(now);
  vision.learning = mode === 'duel' && duel?.phase === 'live';
  if (debug) drawDebug();
  if (screen !== 'play') thumbs.tick();
  else if (thumbs.queue.length) thumbs.tick();
  wardrobe.update(now, dt);
  scene.render(now / 1000, dt, scene.mode === 'play' ? reloadPart(now) : null, now < me.overUntil);
  drawBody(now);
  drawHud(now);
  tacmap.draw(now, foeColor());
  if (screen === 'room') roomView.tick();
  if (screen === 'results' && world?.quickEnd) text('resNote', `Next match in ${Math.max(0, Math.ceil((world.nextAt - now) / 1000))}`);
}

/* Main menu and play screens */
let roomPoll;
let votes = {};
let myVote = null;
const loadRooms = async () => {
  try {
    roomRows($('roomList'), await net.rooms(), (code) => afterRules(() => enterWorld({ how: 'join', code })));
  } catch {
    $('roomList').replaceChildren(make('li', { className: 'none', textContent: 'The room list didn’t load. Try again in a moment.' }));
  }
};
function playTab(tab) {
  for (const button of $('playTabs').children) button.setAttribute('aria-selected', button.dataset.tab === tab);
  document.querySelectorAll('#worlds .page').forEach((page) => { page.hidden = page.dataset.page !== tab; });
  note('playNote', '');
  clearInterval(roomPoll);
  if (tab === 'online' && server) {
    $('roomList').replaceChildren(make('li', { className: 'none', textContent: 'Looking for rooms…' }));
    loadRooms();
    roomPoll = setInterval(loadRooms, 8000);
  }
  if (tab === 'private') renderPlan();
}
const planPicker = new MapPicker($('mapCards'), { label: 'Map for your room', onPick: (map) => {
  roomPlan = { ...roomPlan, map };
  store.set('room', JSON.stringify(roomPlan));
  play('tap');
  renderPlan();
} });
const wishPicker = new MapPicker($('mapWish'), { any: true, label: 'Map to play online', onPick: (map) => {
  mapWish = map;
  store.set('map', map);
  play('tap');
  wishPicker.show(map);
} });
wishPicker.show(mapWish);
const votePicker = new MapPicker($('voteMaps'), { label: 'Next map', onPick: (map) => {
  net.send({ t: 'vote', map });
  play('tap');
  myVote = map;
  votePicker.show(map, votes);
} });
function renderPlan() {
  planPicker.show(roomPlan.map);
  rulesForm($('roomForm'), { room: roomPlan, named: true, onChange: (next) => {
    roomPlan = next;
    store.set('room', JSON.stringify(next));
    play('tap');
    const focus = document.activeElement?.getAttribute('aria-label');
    renderPlan();
    if (focus) $('roomForm').querySelector(`[aria-label="${focus}"]`)?.focus();
  } });
}
const openPlay = (tab = 'online') => {
  unlockAudio();
  play('tap');
  show('worlds');
  playTab(tab);
};
$('playOpen').onclick = () => openPlay();
for (const button of $('playTabs').children) button.onclick = () => { play('tap'); playTab(button.dataset.tab); };
$('roomsRefresh').onclick = loadRooms;
$('worldBack').onclick = () => show('home');
$('worldOnline').onclick = () => afterRules(() => enterWorld({ how: 'online', map: mapWish }));
$('worldPeople').onclick = () => afterRules(() => enterWorld({ how: 'quick', map: mapWish }));
$('quickMatch').onclick = () => afterRules(async () => {
  note('playNote', 'Looking for the busiest game…');
  const list = await net.rooms().catch(() => []);
  const open = list.filter((r) => r.quick && r.people && r.people < r.max).sort((a, b) => b.people - a.people);
  const best = mapWish === 'any' ? open[0] : open.find((r) => r.map === mapWish);
  enterWorld(best ? { how: 'join', code: best.code, map: mapWish } : { how: 'online', map: mapWish });
});
$('roomCreate').onclick = () => afterRules(() => {
  store.set('room', JSON.stringify(roomPlan));
  enterWorld({ how: 'create', room: roomPlan });
});
$('joinForm').onsubmit = (event) => {
  event.preventDefault();
  const code = $('code').value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return note('playNote', 'Enter the four-letter code from your friend.', true);
  document.activeElement?.blur();
  return afterRules(() => enterByCode(code));
};
$('create').onclick = () => afterRules(() => enterDuel({ t: 'create' }));
$('solo').onclick = () => afterRules(startSolo);
$('armoryOpen').onclick = () => { unlockAudio(); play('tap'); armory.open('home'); };
$('lookOpen').onclick = () => { unlockAudio(); play('tap'); armory.open('home', 'players'); };
$('roomLook').onclick = () => armory.open('room', 'players');
['lobbyArmory', 'endArmory'].forEach((id) => { $(id).onclick = () => armory.open(document.body.dataset.screen); });
$('armoryClose').onclick = () => {
  armory.close();
  if (armory.from === 'room' && !world) return goHome();
  return show(armory.from);
};
$('name').onchange = () => {
  store.set('name', $('name').value.trim());
  keepLook(0);
};
$('rulesBack').onclick = () => { $('rules').hidden = true; };
$('rulesOpen').onclick = () => {
  $('rules').hidden = false;
  $('rulesOk').onclick = () => { store.set('rules', 'yes'); $('rules').hidden = true; };
};
$('ready').onclick = () => {
  unlockAudio();
  vision.remember();
  net.send({ t: 'ready', loadout: armory.loadout, finish: armory.finish });
};
async function invite(code, say) {
  const url = `${server}/?room=${code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Beam Duel', text: `Join me in Beam Duel. Code: ${code}`, url });
    else {
      await navigator.clipboard.writeText(url);
      say('Link copied');
    }
  } catch (error) {
    if (error.name !== 'AbortError') say(`Send your friend the code ${code}`);
  }
}
$('worldCode').onclick = () => invite(world.code, feed);
$('roomShare').onclick = () => invite(roomView.state.code, (words) => note('roomNote', words));
$('share').onclick = () => invite(duel.code, (words) => note('lobbyNote', words));
$('again').onclick = () => (mode === 'solo' ? beginSolo() : net.send({ t: 'ready', loadout: armory.loadout, finish: armory.finish }));
$('resAgain').onclick = () => {
  $('resAgain').disabled = true;
  $('resAgain').lastElementChild.textContent = 'Waiting for others';
  net.send({ t: 'ready', on: true });
  play('tap');
};
$('partySkip').onclick = () => { play('tap'); endParty(); };
$('party').onclick = endParty;
$('resLobby').onclick = () => net.send({ t: 'lobby' });
$('skip').onclick = () => world?.skipIntro();
document.querySelectorAll('.leave').forEach((button) => {
  button.onclick = () => {
    if (mode === 'duel' || mode === 'world') net.leave();
    goHome();
  };
});

const press = (id, action) => $(id).addEventListener('pointerdown', (event) => {
  event.preventDefault();
  action(event);
});
press('fire', (event) => {
  $('fire').setPointerCapture(event.pointerId);
  me.held = true;
  $('fire').classList.add('held');
  fire();
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => $('fire').addEventListener(type, release));
let swapHeld;
press('swap', () => {
  swapHeld = setTimeout(() => {
    swapHeld = null;
    scene.view.inspect();
  }, 380);
});
$('swap').addEventListener('pointerup', () => {
  if (!swapHeld) return;
  clearTimeout(swapHeld);
  swapHeld = null;
  swapTo((kit().indexOf(scene.weapon) + 1) % LOADOUT_SIZE);
});
press('reload', () => reload());
press('shield', useShield);
press('flash', useFlash);
press('over', useOver);
press('relock', () => { if (vision.adopt()) play('loaded'); });
let clockTaps = [];
press('clock', () => {
  const now = performance.now();
  clockTaps = [...clockTaps.filter((t) => now - t < 1500), now];
  if (clockTaps.length < 4) return;
  clockTaps = [];
  debug = !debug;
  $('debug').hidden = !debug;
});
press('zoom', (event) => {
  if (!settings.hold) return setZoom(vision.zoom === 1 ? 2 : 1);
  $('zoom').setPointerCapture(event.pointerId);
  return setZoom(2);
});
['pointerup', 'pointercancel'].forEach((type) => $('zoom').addEventListener(type, () => { if (settings.hold) setZoom(1); }));
press('jump', () => world?.jump());

/* Superpowers exist in World matches only. Nothing here runs in an AR duel or in training, and the server would ignore it. */
const touch = matchMedia('(pointer: coarse)').matches;
const powerKey = () => store.get('powerKey') || 'KeyE';
const keyName = (code) => code.replace(/^Key|^Digit/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
const TAKEN = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'Space', 'KeyM', 'KeyG', 'KeyZ', 'KeyF', 'KeyR', 'KeyT', 'Digit1', 'Digit2', 'Digit3', 'Escape', 'Tab'];
let cardUntil = 0;
function powerCard(kind, words) {
  const card = $('powerCard');
  card.style.setProperty('--power', powerCss(kind));
  card.firstElementChild.innerHTML = icon(SIGNS[kind]);
  card.querySelector('b').textContent = POWERS[kind].name;
  card.querySelector('span').textContent = words;
  card.hidden = false;
  cardUntil = performance.now() + 3600;
}
function usePower() {
  if (mode !== 'world' || !world?.powers.on || !live() || world.cinema) return;
  const { held, power, cool, at = 0 } = world.powers.mine;
  if (!held || power || cool - (performance.now() - at) > 0) {
    play('empty');
    if (held && !power) showHit('Not ready yet');
    return;
  }
  /* The way the player is walking, or straight ahead when standing still. */
  let { x, y } = world.stick;
  const { keys } = world;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y = -1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y = 1;
  if (keys.has('KeyA')) x = -1;
  if (keys.has('KeyD')) x = 1;
  const turned = Math.hypot(x, y) > 0.12 ? Math.atan2(x, -y) : 0;
  net.send({ t: 'power', a: world.yaw - turned, y: world.yaw, p: world.pitch });
}
press('power', usePower);

let powerSeen = '';
let coolMost = 0;
function drawPower(now) {
  const can = mode === 'world' && !!world?.powers.on;
  $('power').classList.toggle('can', can);
  if (!can) {
    $('powerCard').hidden = true;
    $('powerFx').className = '';
    return;
  }
  const { held, uses, power, left, cool, at = now } = world.powers.mine;
  const gone = now - at;
  const running = power ? Math.max(0, left - gone) : 0;
  const waiting = running ? 0 : Math.max(0, cool - gone);
  const shown = running ? power : held;
  const key = `${shown}${uses}${!!running}${waiting > 0}`;
  if (key !== powerSeen) {
    powerSeen = key;
    $('powerIcon').innerHTML = icon(shown ? SIGNS[shown] : 'star');
    if (shown) $('power').style.setProperty('--power', powerCss(shown));
    $('power').setAttribute('aria-label', shown ? POWERS[shown].name : 'No superpower yet');
    $('power').classList.toggle('empty', !shown && !waiting);
    $('power').classList.toggle('ready', !!held && !running && !waiting);
    $('power').classList.toggle('running', !!running);
    $('powerFx').className = running ? `on ${power}` : '';
    if (running) $('powerFx').style.setProperty('--power', powerCss(power));
  }
  if (waiting > coolMost || !waiting) coolMost = waiting;
  const part = running ? running / POWERS[power].ms : waiting ? 1 - waiting / coolMost : held ? 1 : 0;
  $('powerRing').style.strokeDasharray = `${part * 100} 100`;
  text('powerUses', running ? `${Math.ceil(running / 1000)}` : waiting ? `${Math.ceil(waiting / 1000)}` : uses > 1 ? `×${uses}` : '');
  $('powerCard').querySelector('s').style.transform = `scaleX(${running ? part : 1})`;
  if (now > cardUntil) $('powerCard').hidden = true;
}
const throwNow = () => {
  if (!world?.aiming) return;
  const path = world.toss();
  $('bomb').classList.remove('held');
  if (!path || !live() || !(me.bombs > 0)) return;
  net.send({ t: 'throw', ...path });
  me.bombs -= 1;
  play('throw');
  buzz(25);
};
const readyBomb = () => {
  if (!world || !live() || world.room?.bombs === false) return;
  if (!(me.bombs > 0)) {
    play('empty');
    return;
  }
  world.aiming = true;
  $('bomb').classList.add('held');
};
press('bomb', (event) => {
  $('bomb').setPointerCapture(event.pointerId);
  readyBomb();
});
$('bomb').addEventListener('pointerup', throwNow);
$('bomb').addEventListener('pointercancel', () => {
  world?.toss();
  $('bomb').classList.remove('held');
});
const setMotion = (on) => {
  store.set('motion', on ? 'on' : 'off');
  if (!world) return;
  world.motion = on;
  $('motion').classList.toggle('active', on);
  feed(on ? 'Turn your phone to aim' : 'Drag to aim');
};
press('motion', () => { if (world) setMotion(!world.motion); });
const toggleMap = () => {
  if (!$('tacmap').hidden) return tacmap.close();
  if (!world?.built || document.body.dataset.screen !== 'play' || world.cinema) return undefined;
  release();
  play('tap');
  return tacmap.open(world);
};
$('radarOpen').onclick = toggleMap;
$('tacClose').onclick = toggleMap;

/* Settings */
const percent = (v) => `${v}%`;
const PAGES = {
  graphics: [
    ['level', 'Quality'], ['fov', 'Field of view', 65, 100, 1, (v) => `${v}°`], ['shake', 'Camera shake', 0, 100, 5, percent],
  ],
  aim: [
    ['look', 'Aiming speed', 40, 200, 5, percent], ['ads', 'Speed while zoomed', 30, 150, 5, percent], ['assist', 'Aim help', 0, 100, 10, (v) => (v ? `${v}%` : 'Off')], ['hold', 'Zoom', ['Tap to switch', 'Hold']], ['motion', 'Aim by turning the phone'],
  ],
  controls: [
    ['editor', 'Move the buttons'], ['powerKey', 'Superpower key'], ['hud', 'Size', 70, 130, 5, percent], ['solid', 'Visibility', 30, 100, 5, percent], ['lefty', 'Fire button', ['On the right', 'On the left']], ['hand', 'Weapon hand', ['Right', 'Left']], ['haptics', 'Vibration'],
  ],
  sound: [['volume', 'Volume', 0, 100, 5, percent], ['ambience', 'Background sound', 0, 100, 5, percent]],
  access: [['colors', 'Opponent color', ['Red', 'Orange', 'Pink']], ['calm', 'Less movement in menus'], ['shake', 'Camera shake', 0, 100, 5, percent]],
};
let setPage = 'graphics';
function showSettings() {
  for (const button of $('setTabs').children) button.setAttribute('aria-selected', button.dataset.tab === setPage);
  const picks = (list, on, choose) => {
    const box = make('div', { className: 'pick' });
    box.append(...list.map(([value, label]) => {
      const button = make('button', { type: 'button', textContent: label });
      button.dataset.value = value;
      button.setAttribute('aria-pressed', value === on);
      button.onclick = () => { choose(value); play('tap'); applySettings(); showSettings(); };
      return button;
    }));
    return box;
  };
  const toggle = (label, on, choose) => {
    const button = make('button', { type: 'button', className: 'toggle' });
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-checked', on);
    button.setAttribute('aria-label', label);
    button.onclick = () => { choose(!on); applySettings(); play('tap'); showSettings(); };
    return button;
  };
  $('setBody').replaceChildren(...PAGES[setPage].map(([key, label, a, b, step, say]) => {
    if (key === 'powerKey') {
      const button = make('button', { type: 'button', textContent: keyName(powerKey()) });
      button.onclick = () => {
        button.textContent = 'Press a key';
        const chosen = (event) => {
          event.preventDefault();
          event.stopImmediatePropagation();
          window.removeEventListener('keydown', chosen, true);
          if (TAKEN.includes(event.code)) {
            button.textContent = event.code === 'Escape' ? keyName(powerKey()) : `${keyName(event.code)} is in use`;
            return;
          }
          store.set('powerKey', event.code);
          play('tap');
          showSettings();
        };
        window.addEventListener('keydown', chosen, true);
      };
      return make('div', { className: 'set', id: 'powerKeyRow' }, make('span', { textContent: label }), button);
    }
    if (key === 'level') {
      const { choice, level, learned } = scene.quality;
      const box = make('div', { className: 'set tall', id: 'levels' }, make('span', { textContent: label }), picks([['auto', 'Auto'], ...Object.entries(PRESETS).map(([id, p]) => [id, p.name])], choice, (v) => { scene.quality.choose(v); if (world?.map && !waiting) world.restyle(); }));
      box.append(make('p', { className: 'fine', id: 'levelNote', textContent: choice === 'auto' ? `Auto is using ${PRESETS[world?.map ? level : learned].name} on this device.` : 'Pick Auto if the world feels slow or your phone gets warm.' }));
      return box;
    }
    if (key === 'editor') {
      const open = make('button', { type: 'button', textContent: label });
      open.onclick = editPad;
      return make('div', { className: 'set tall' }, open);
    }
    if (key === 'motion') return make('div', { className: 'set' }, make('span', { textContent: label }), toggle(label, store.get('motion') !== 'off', setMotion));
    if (Array.isArray(a)) return make('div', { className: 'set' }, make('span', { textContent: label }), picks(a.map((name, i) => [i, name]), settings[key], (v) => setSetting(key, v)));
    if (a === undefined) return make('div', { className: 'set' }, make('span', { textContent: label }), toggle(label, !!settings[key], (on) => setSetting(key, on ? 1 : 0)));
    const input = make('input', { type: 'range', name: key, min: a, max: b, step, value: settings[key] });
    const out = make('output', { textContent: say(settings[key]) });
    input.oninput = () => {
      setSetting(key, Number(input.value));
      out.textContent = say(settings[key]);
      applySettings();
      if (key === 'fov') scene.setZoom(scene.zoom);
    };
    return make('label', { className: 'set' }, make('span', { textContent: label }), input, out);
  }));
}
for (const button of $('setTabs').children) button.onclick = () => { setPage = button.dataset.tab; play('tap'); showSettings(); };
const openSettings = () => {
  unlockAudio();
  release();
  showSettings();
  $('settings').hidden = false;
};
$('settingsOpen').onclick = $('tune').onclick = openSettings;
$('settingsClose').onclick = () => {
  $('settings').hidden = true;
  keepLook();
};
function editPad() {
  const before = document.body.dataset.mode;
  document.body.classList.add('editing');
  document.body.dataset.mode = 'world';
  pad.edit({ panel: $('editor'), onDone: () => {
    document.body.classList.remove('editing');
    document.body.dataset.mode = before;
  } });
}

/* Walking, looking and the keyboard */
const steer = (event) => {
  const area = $('stick').getBoundingClientRect();
  const reach = area.width * 0.34;
  let x = (event.clientX - area.left - area.width / 2) / reach;
  let y = (event.clientY - area.top - area.height / 2) / reach;
  const far = Math.hypot(x, y);
  if (far > 1) {
    x /= far;
    y /= far;
  }
  world.stick = { x, y };
  $('knob').style.transform = `translate(${x * 46}px, ${y * 46}px)`;
};
press('stick', (event) => {
  if (!world) return;
  moving = event.pointerId;
  $('stick').setPointerCapture(event.pointerId);
  steer(event);
});
$('stick').addEventListener('pointermove', (event) => { if (world && event.pointerId === moving) steer(event); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => $('stick').addEventListener(type, () => {
  moving = null;
  if (world) world.stick = { x: 0, y: 0 };
  $('knob').style.transform = '';
}));
$('hud').addEventListener('pointerdown', (event) => {
  if (!world || event.target.closest('#stick, #radarOpen') || (event.target.closest('button') && !['fire', 'bomb', 'zoom'].includes(event.target.closest('button').id))) return;
  looking = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
window.addEventListener('pointermove', (event) => {
  if (!world || looking?.id !== event.pointerId) return;
  const zoomed = vision.zoom > 1;
  const speed = ((0.0062 * settings.look) / 100) * (zoomed ? (settings.ads / 100) * 0.62 : 1) * world.drag();
  world.look((event.clientX - looking.x) * speed, (event.clientY - looking.y) * speed);
  looking.x = event.clientX;
  looking.y = event.clientY;
});
['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, (event) => { if (looking?.id === event.pointerId) looking = null; }));
window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && !$('settings').hidden) $('settings').hidden = true;
  if (!world || event.target.closest?.('input') || document.body.dataset.screen !== 'play') return;
  world.keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'Space') {
    event.preventDefault();
    if (world.cinema) world.skipIntro();
    else world.jump();
  }
  if (event.code === 'KeyM') toggleMap();
  if (event.code === 'KeyG') readyBomb();
  if (event.code === 'KeyZ') setZoom(vision.zoom === 1 ? 2 : 1);
  if (event.code === 'KeyF') {
    me.held = true;
    fire();
  }
  if (event.code === powerKey()) usePower();
  if (event.code === 'KeyR') reload();
  if (/^Digit[1-3]$/.test(event.code)) swapTo(Number(event.code.slice(-1)) - 1);
  if (event.code === 'KeyT') scene.view.inspect();
});
window.addEventListener('keyup', (event) => {
  world?.keys.delete(event.code);
  if (event.code === 'KeyG') throwNow();
  if (event.code === 'KeyF') release();
});
window.addEventListener('blur', () => world?.keys.clear());

window.addEventListener('resize', resize);
window.addEventListener('contextmenu', (event) => event.preventDefault());
document.addEventListener('visibilitychange', async () => {
  release();
  if (document.hidden || !mode) return;
  keepAwake();
  if (mode === 'world') return;
  try {
    await vision.startCamera();
    if (vision instanceof Vision) await $('camera').play();
  } catch (error) {
    if (mode === 'duel') net.leave();
    goHome(cameraProblem(error), true);
  }
});

$('name').value = store.get('name') ?? '';
scene.setFinish(armory.finish);
scene.setOutfit(armory.outfit);
setWeapon(armory.loadout[0]);
applySettings();
resize();
function openInvite() {
  const room = new URLSearchParams(location.search).get('room');
  if (!room || !/^[a-z]{4}$/i.test(room)) return;
  openPlay('code');
  $('code').value = room.toUpperCase();
  if (net.seat?.code === room.toUpperCase()) {
    note('playNote', 'You were in this game. Tap Join to go back in.');
    $('join').onclick = (event) => {
      if (!net.seat) return;
      event.preventDefault();
      afterRules(async () => {
        await askMotion();
        if (await net.peek(net.seat.code).catch(() => null) === 'world') {
          mode = 'world';
          loading('harbor', 0.04, 'Going back in');
          net.resume();
          return;
        }
        show('home');
        if (!(await prepare())) return;
        mode = 'duel';
        loadTracker();
        net.resume();
      });
    };
  } else {
    note('playNote', 'Your friend is waiting. Tap Join to enter.');
  }
}

/* Returning players go straight in, and their account opens in the background. New ones see the first screen. */
const query = new URLSearchParams(location.search);
async function begin() {
  const back = query.get('signed');
  if (wallet.known || wallet.wantsGuest || !server) {
    show('home');
    openInvite();
  } else {
    afterWelcome = openInvite;
    account.welcome();
  }
  if (!server) return;
  if (back) history.replaceState(null, '', location.pathname);
  if (query.get('paid')) return rewards.finishPayment(query.get('paid'));
  try {
    const data = await wallet.open();
    if (back && back !== 'clash') return await account.returned(back);
    if (data.none) {
      if (document.body.dataset.screen !== 'welcome' && !mode) signedOut('You were signed out. Sign in again, or play as a guest.');
    } else entered(data);
    if (back) await account.returned(back, query.get('flow'));
    if (!data.none) await wallet.settle();
  } catch (error) {
    if (document.body.dataset.screen === 'welcome') account.note('gateNote', error.offline ? 'The server is waking up. You can already play as a guest.' : error.message);
  }
  return undefined;
}
requestAnimationFrame(frame);
setTimeout(() => vision.loadTracker().catch(() => {}), 1200);
begin();
