import {
  WEAPONS, FINISHES, MAX_HP, SHIELD_HP, WINS_NEEDED, LOADOUT_SIZE, OVER_MS, CHILL_MS, CHILL_SLOW,
  damageFor, fullAmmo, cleanLoadout, cleanFinish, cleanOutfit, OUTFITS, PACKS, EARN,
} from './rules.js';
import qrcode from '/vendor/qr/qrcode.mjs';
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
import { Wallet } from './wallet.js';
import { Wardrobe } from './wardrobe.js';

const $ = (id) => document.getElementById(id);
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const LIME = '#d8ff3e';
const CORAL = '#ff5a47';
const SKY = '#7fd4ff';

const store = {
  get(key) { try { return localStorage.getItem(`beamduel-${key}`); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(`beamduel-${key}`, value); } catch { return; } },
};

const vision = native && window.Capacitor.isPluginAvailable?.('Tracker') ? new NativeVision() : new Vision($('camera'));
let scene;
try {
  scene = new Scene($('scene'));
} catch {
  note('homeNote', 'This browser can’t draw 3D graphics, so the game can’t run here.', true);
  ['create', 'join', 'solo'].forEach((id) => { $(id).disabled = true; });
  throw new Error('WebGL is not available');
}
vision.orientation = () => (scene.hasGyro ? scene.camera.quaternion.toArray() : null);
vision.onChange = () => renderLobby();
const overlay = $('overlay').getContext('2d');
const net = new Net(onMessage, onDown);

let size = { w: 0, h: 0 };
let mode = null;
let duel = null;
let solo = null;
let world = null;
let moving = null;
let looking = null;
let mapPick = store.get('map') === 'arena' ? 'arena' : 'harbor';
let wakeLock = null;
let bannerTimer;
let hitFx = null;
let busy = false;
let incoming = null;
let debug = new URLSearchParams(location.search).has('debug');
let streak = 0;
let trackerFailed = false;
let armoryFrom = 'home';
let viewed = 'pulse';
let shelf = 'classic';
let tab = 'weapons';
let sure = null;
let trial = null;
const wallet = new Wallet(onWallet);
const wardrobe = new Wardrobe(scene);
let loadout;
let finish;
let outfit;
let viewedSkin;
let viewedOutfit;
wearOwned();
viewedSkin = finish;
viewedOutfit = outfit;
const me = {};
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
  scene.mode = { home: 'home', shop: 'home', armory: 'armory', play: 'play' }[screenName] ?? 'off';
  if (screenName !== 'play') release();
}

function banner(title, text = '', ms = 0) {
  clearTimeout(bannerTimer);
  $('banner').classList.toggle('show', !!title);
  $('banner').children[0].textContent = title;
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
  scene.resize(size.w, size.h);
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
  wearOwned();
  scene.setFinish(finish);
  setWeapon(loadout[0]);
  banner('');
  note('homeNote', message, bad);
  history.replaceState(null, '', location.pathname);
  show('home');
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
  if (!server) return note('homeNote', 'Duels are not available yet. You can still fight drones.', true);
  const name = $('name').value.trim();
  if (name) store.set('name', name);
  if (!(await prepare())) return;
  mode = 'duel';
  loadTracker();
  note('homeNote', 'Connecting…');
  net.open({ ...first, name, wallet: wallet.key ?? undefined });
}

function leaveWorld() {
  world?.dispose();
  world = null;
  ambience(null);
  moving = looking = null;
  $('knob').style.transform = '';
  $('feed').replaceChildren();
}

async function enterByCode(code) {
  if (!server) return note('homeNote', 'Playing with friends is not available yet. You can still fight drones.', true);
  unlockAudio();
  note('homeNote', 'Looking for that code…');
  await askMotion();
  let kind;
  try {
    kind = await net.peek(code);
  } catch {
    return note('homeNote', 'The game server didn’t answer. Try again in a moment.', true);
  }
  if (kind === 'world') return enterWorld({ how: 'join', code });
  if (kind === 'duel') return enterDuel({ t: 'join', code });
  return note('homeNote', 'Nothing has that code. Check the four letters.', true);
}

async function enterWorld(first) {
  if (!server) return note('homeNote', 'The online world is not available yet. You can still fight drones.', true);
  const name = $('name').value.trim();
  if (name) store.set('name', name);
  unlockAudio();
  await askMotion();
  mode = 'world';
  show('home');
  note('homeNote', 'Opening the world. This can take a minute if the server was asleep…');
  keepAwake();
  if (!wallet.ready) await Promise.race([wallet.open().catch(() => {}), new Promise((done) => setTimeout(done, 70000))]);
  if (mode !== 'world') return undefined;
  net.open({ t: 'world', ...first, name, loadout, finish, outfit, wallet: wallet.key ?? undefined });
  return undefined;
}

function feed(text, mine = false) {
  const line = Object.assign(document.createElement('p'), { textContent: text });
  line.classList.toggle('mine', mine);
  $('feed').prepend(line);
  while ($('feed').children.length > 3) $('feed').lastChild.remove();
  setTimeout(() => line.remove(), 4500);
}

function openArena() {
  world = new WorldGame(scene, {
    entered: (w) => {
      note('homeNote', '');
      banner('');
      $('worldCode').hidden = w.online;
      $('worldCode').textContent = `Code ${w.code}`;
      history.replaceState(null, '', w.online ? location.pathname : `?room=${w.code}`);
      if (document.body.dataset.screen === 'play') return;
      resetMe();
      me.charge = 0;
      setWeapon(loadout[0]);
      $('myName').textContent = w.name(w.you);
      show('play');
      feed(w.online ? 'The map changes after every round' : 'Share the code to invite friends');
      banner(w.map.name, 'Jump pads, crates and power-ups. Explore!', 2200);
    },
    board: (w) => {
      $('myName').textContent = w.name(w.you);
      const rank = w.list.findIndex((p) => p.id === w.you);
      $('myScore').textContent = rank < 0 ? '' : `#${rank + 1}`;
      const top = w.list.slice(0, 4);
      if (rank >= 4) top[3] = w.list[rank];
      $('board').replaceChildren(...top.map((p) => {
        const li = document.createElement('li');
        li.classList.toggle('mine', p.id === w.you);
        li.append(Object.assign(document.createElement('span'), { textContent: p.bot ? `${p.name} (bot)` : p.name }), Object.assign(document.createElement('b'), { textContent: p.tags }));
        return li;
      }));
      $('clock').textContent = `${w.names.get(w.you)?.tags ?? 0}/${w.goal}`;
    },
    fresh: () => {
      const { charge } = me;
      resetMe();
      me.charge = charge;
      if (world?.phase === 'live') banner('');
    },
    self: (state) => Object.assign(me, state),
    picked: (kind) => {
      play(kind === 'mega' ? 'mega' : 'pickup');
      if (kind === 'mega') banner('Mega power', 'Full health, shield and boost', 1500);
      else showHit(kind === 'heal' ? '+40 health' : '+50 boost');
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
    },
    dealt: (msg) => showHit(msg.absorbed === msg.damage ? 'Shield' : `${msg.damage}`, msg.zone),
    heard: (id, loud, at) => play(id, loud, at),
    over: (mine) => {
      play('over', mine ? 1 : 0.4);
      if (mine) me.overUntil = performance.now() + OVER_MS;
    },
    tagged: ({ by, who, w: gun }, w) => {
      const self = by === who;
      feed(self ? `${w.name(by)} got caught in their own blast` : `${w.name(by)} ${w === world && gun === 'bomb' ? 'blew up' : 'tagged'} ${w.name(who)}`, by === w.you || who === w.you);
      if (by === w.you && !self) {
        play('boom');
        play('win', 0.6);
        buzz(50);
        showHit('Tagged!', 'head');
      }
      if (who === w.you) {
        release();
        me.overUntil = me.chillUntil = 0;
        play('lose');
        if (w.phase === 'live') banner('Tagged out', self ? 'That was your own bomb. Back in 3 seconds.' : `${w.name(by)} got you. Back in 3 seconds.`);
      }
    },
    won: ({ by, next }, w) => {
      release();
      const mine = by === w.you;
      banner(mine ? 'You win' : 'Round over', `${mine ? 'First' : `${w.name(by)} was first`} to ${w.goal} tags. Next round in ${Math.round(next / 1000)} seconds.`);
      play(mine ? 'win' : 'lose');
    },
    again: () => { banner('Go', world.map.name, 1500); play('go'); },
  });
  world.motion = store.get('motion') !== 'off';
  $('motion').classList.toggle('active', world.motion);
}

async function startSolo() {
  if (!(await prepare(false))) return;
  mode = 'solo';
  beginSolo();
}

function beginSolo() {
  solo?.dispose();
  resetMe();
  me.charge = 0;
  streak = 0;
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
  $('again').textContent = 'Play again';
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
  if (mode === 'world' && !world) return note('homeNote', 'Still connecting…');
  if (duel?.phase === 'lobby') note('lobbyNote', 'Reconnecting…');
  else banner('Hold on', 'Reconnecting…');
}

function onMessage(msg) {
  if (msg.t === 'error') return goHome(msg.error, true);
  if (msg.t === 'coins') return coinsEarned(msg);
  if (msg.t === 'expired') return goHome('That game has ended.');
  if (msg.t === 'joined' && msg.kind === 'world') {
    mode = 'world';
    if (!world) openArena();
    return;
  }
  if (mode === 'world') {
    world?.onMessage(msg);
    return;
  }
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
      fade('blind', 0.97, 2600);
      buzz(200);
    }
  }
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
      drawQr(state.code);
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
    $('again').textContent = !foe.online ? `${foe.name} is offline` : mine.ready ? `Waiting for ${foe.name}` : foe.ready ? `${foe.name} wants a rematch` : 'Rematch';
    return;
  }
  if (!changed) return;
  if (document.body.dataset.screen !== 'play') {
    setWeapon(loadout.includes(scene.weapon) ? scene.weapon : loadout[0]);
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
  $('lobbyPlayers').replaceChildren(...players.map((p) => {
    const li = document.createElement('li');
    li.classList.toggle('ok', p.ready);
    const status = !p.online ? 'Away' : p.ready ? 'Ready' : 'Not ready';
    [p.id === duel.you ? `${p.name} (you)` : p.name, status].forEach((text) => {
      li.append(Object.assign(document.createElement('span'), { textContent: text }));
    });
    return li;
  }));
  $('ready').disabled = !vision.ready || !foe || mine.ready;
  $('ready').textContent = mine.ready ? 'Waiting for your friend' : 'I’m ready';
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
  el.textContent = zone === 'head' ? `${text}!` : text;
  el.style.color = zone === 'head' ? LIME : '#f4eee2';
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([
    { opacity: 1, transform: 'translate(-50%, -190%) scale(1.25)' },
    { opacity: 1, transform: 'translate(-50%, -220%) scale(1)', offset: 0.3 },
    { opacity: 0, transform: 'translate(-50%, -290%) scale(1)' },
  ], { duration: 650 });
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
  const target = aimedZone(weapon.assist);
  scene.shoot(!!target, mode === 'world' ? world.reach() : 12);
  play(id, 1, mode === 'world' ? 'room' : null);
  buzz(12);
  streak = target ? streak + 1 : 0;
  if (target) {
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
  me.readyAt[id] = now + WEAPONS[id].reload;
  net.send({ t: 'reload', w: id });
  play('reload');
  setTimeout(() => play('loaded'), WEAPONS[id].reload);
}

function setWeapon(id) {
  me.burst = 0;
  scene.setWeapon(id);
  $('swap').textContent = WEAPONS[id].name;
  $('hud').style.setProperty('--gun', css(WEAPONS[id].color));
}

function drawQr(code) {
  const qr = qrcode(0, 'M');
  qr.addData(`${server}/?room=${code}`);
  qr.make();
  const count = qr.getModuleCount();
  const canvas = $('qr');
  canvas.width = canvas.height = count + 4;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, count + 4, count + 4);
  ctx.fillStyle = '#1b1424';
  for (let y = 0; y < count; y += 1) for (let x = 0; x < count; x += 1) if (qr.isDark(y, x)) ctx.fillRect(x + 2, y + 2, 1, 1);
}

function wearOwned() {
  loadout = cleanLoadout((store.get('loadout') ?? 'carbine,pump,pulse').split(','), wallet.owned);
  finish = cleanFinish(store.get('finish'), wallet.owned);
  outfit = cleanOutfit(store.get('outfit'), wallet.owned);
}

function onWallet(ownedChanged) {
  $('purse').lastElementChild.textContent = wallet.ready ? wallet.coins : 'Shop';
  $('purse').classList.toggle('gift', wallet.ready && wallet.bonusReady);
  const screen = document.body.dataset.screen;
  if (ownedChanged && ['home', 'armory', 'shop', 'worlds'].includes(screen)) {
    wearOwned();
    if (screen === 'home') {
      scene.setFinish(finish);
      setWeapon(loadout[0]);
    }
  }
  if (screen === 'armory') renderArmory();
  if (screen === 'shop') renderShop();
}

function openArmory() {
  armoryFrom = document.body.dataset.screen;
  viewed = loadout[0];
  shelf = shelfOf(viewed);
  tab = 'weapons';
  viewedSkin = finish;
  viewedOutfit = outfit;
  show('armory');
  note('armoryNote', '');
  renderArmory();
}

function closeArmory() {
  wardrobe.hide();
  sure = null;
  scene.setFinish(finish);
}

const shelfOf = (id) => ['classic', 'epic', 'fun'].find((kind) => WEAPONS[id][kind]) ?? 'exotic';
const PICKS = {
  weapons: () => ({ kind: 'weapon', id: viewed, name: WEAPONS[viewed].name, blurb: WEAPONS[viewed].blurb }),
  skins: () => ({ kind: 'skin', id: viewedSkin, name: FINISHES[viewedSkin].name, blurb: 'Goes on your blasters and robot armor. Fun and epic ones keep their own colors.' }),
  players: () => ({ kind: 'outfit', id: viewedOutfit, name: OUTFITS[viewedOutfit].name, blurb: `${OUTFITS[viewedOutfit].blurb} You wear it in the World.` }),
};

function tagPrice(button, kind, id) {
  const price = wallet.price(kind, id);
  if (price) button.dataset.price = price;
  else button.removeAttribute('data-price');
}

function renderArmory() {
  const pick = PICKS[tab]();
  const price = wallet.price(pick.kind, pick.id);
  $('armory').dataset.tab = tab;
  for (const button of $('tabs').children) button.setAttribute('aria-pressed', button.dataset.tab === tab);
  for (const button of $('kinds').children) button.setAttribute('aria-pressed', button.dataset.kind === shelf);
  $('gunName').textContent = pick.name;
  $('gunBlurb').textContent = pick.blurb;
  $('gunName').style.color = tab === 'weapons' ? css(WEAPONS[viewed].color) : '';
  if (scene.weapon !== viewed) setWeapon(viewed);
  scene.setFinish(viewedSkin);
  if (tab === 'players') wardrobe.show(viewedSkin, viewedOutfit, viewed);
  else wardrobe.hide();

  if (tab === 'weapons') {
    const weapon = WEAPONS[viewed];
    const shots = weapon.burst ?? 1;
    const stats = {
      Damage: (weapon.damage * shots) / 60,
      'Fire rate': Math.min(1, 95 / weapon.interval + 0.08),
      Range: weapon.range,
      Ammo: Math.min(1, weapon.mag / shots / 30 + 0.05),
    };
    $('armory').style.setProperty('--gun', css(weapon.color));
    if (!$('stats').children.length) {
      for (const name of Object.keys(stats)) {
        const bar = document.createElement('dd');
        bar.append(document.createElement('i'));
        $('stats').append(Object.assign(document.createElement('dt'), { textContent: name }), bar);
      }
    }
    const bars = $('stats').querySelectorAll('dd');
    Object.values(stats).forEach((value, i) => {
      bars[i].firstChild.style.transform = `scaleX(${Math.min(1, value)})`;
      bars[i].setAttribute('aria-label', `${Math.round(Math.min(1, value) * 100)}%`);
    });
    $('guns').classList.toggle('few', shelf === 'fun');
    for (const button of $('guns').children) {
      const { id } = button.dataset;
      button.hidden = shelfOf(id) !== shelf;
      const slot = loadout.indexOf(id);
      button.setAttribute('aria-pressed', id === viewed);
      if (slot < 0) button.removeAttribute('data-slot');
      else button.dataset.slot = slot + 1;
      tagPrice(button, 'weapon', id);
    }
  } else if (tab === 'skins') {
    const samples = scene.swatches();
    for (const button of $('finishes').children) {
      const { id } = button.dataset;
      button.setAttribute('aria-pressed', id === viewedSkin);
      if (!button.firstChild) button.append(samples[id]);
      tagPrice(button, 'skin', id);
    }
  } else {
    for (const button of $('outfits').children) {
      button.setAttribute('aria-pressed', button.dataset.id === viewedOutfit);
      tagPrice(button, 'outfit', button.dataset.id);
    }
  }

  const main = $('equip');
  const wearing = tab === 'weapons' ? loadout.indexOf(viewed) >= 0 : tab === 'skins' ? finish === viewedSkin : outfit === viewedOutfit;
  const short = price - (wallet.coins ?? 0);
  main.classList.toggle('buy', price > 0);
  main.disabled = wearing || (price > 0 && short > 0 && armoryFrom !== 'home') || (price > 0 && !wallet.ready);
  if (price > 0) main.textContent = !wallet.ready ? `${price} coins` : short > 0 ? (armoryFrom === 'home' ? 'Get more coins' : `You need ${short} more coins`) : sure === `${pick.kind}:${pick.id}` ? `Tap again to pay ${price}` : `Buy for ${price}`;
  else if (tab === 'weapons') main.textContent = wearing ? `In slot ${loadout.indexOf(viewed) + 1}` : `Swap in for ${WEAPONS[loadout[0]].name}`;
  else main.textContent = wearing ? 'Wearing it' : 'Wear it';
  $('tryIt').hidden = !(tab === 'weapons' && price > 0 && armoryFrom === 'home');
  $('armoryCoins').hidden = !wallet.ready;
  $('armoryCoins').lastElementChild.textContent = wallet.coins ?? '';
}

function wearPick() {
  if (tab === 'weapons') {
    loadout = [...loadout.slice(1), viewed].slice(-LOADOUT_SIZE);
    store.set('loadout', loadout.join(','));
  } else if (tab === 'skins') {
    finish = viewedSkin;
    store.set('finish', finish);
  } else {
    outfit = viewedOutfit;
    store.set('outfit', outfit);
  }
  play('reload');
}

async function useMain() {
  const { kind, id } = PICKS[tab]();
  const price = wallet.price(kind, id);
  if (!price) {
    wearPick();
    return renderArmory();
  }
  if (price > wallet.coins) return openShop();
  if (sure !== `${kind}:${id}`) {
    sure = `${kind}:${id}`;
    return renderArmory();
  }
  sure = null;
  $('equip').disabled = true;
  try {
    await wallet.call('buy', { kind, id });
    play('coin');
    note('armoryNote', 'It’s yours.');
    wearPick();
    renderArmory();
  } catch (error) {
    note('armoryNote', error.message, true);
    renderArmory();
  }
  return undefined;
}

function buildArmory() {
  const view = (change) => () => {
    unlockAudio();
    sure = null;
    note('armoryNote', '');
    change();
    play('swap');
    renderArmory();
  };
  for (const [id, weapon] of Object.entries(WEAPONS)) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: weapon.name });
    button.dataset.id = id;
    button.style.setProperty('--gun', css(weapon.color));
    button.onclick = view(() => { viewed = id; });
    $('guns').append(button);
  }
  for (const [id, look] of Object.entries(FINISHES)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = id;
    button.setAttribute('aria-label', look.name);
    button.onclick = view(() => { viewedSkin = id; });
    $('finishes').append(button);
  }
  for (const [id, look] of Object.entries(OUTFITS)) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: look.name });
    button.dataset.id = id;
    button.onclick = view(() => { viewedOutfit = id; });
    $('outfits').append(button);
  }
  for (const button of $('tabs').children) button.onclick = view(() => { tab = button.dataset.tab; });
  for (const button of $('kinds').children) {
    button.onclick = view(() => {
      shelf = button.dataset.kind;
      viewed = Object.keys(WEAPONS).find((id) => shelfOf(id) === shelf);
    });
  }
  $('equip').onclick = useMain;
  $('tryIt').onclick = () => {
    trial = viewed;
    closeArmory();
    show('home');
    afterRules(startSolo);
  };
  $('armoryClose').onclick = () => {
    if (document.body.dataset.screen !== 'armory') return;
    closeArmory();
    show(armoryFrom);
    if (armoryFrom === 'home') setWeapon(loadout[0]);
  };
  ['armoryOpen', 'lobbyArmory', 'endArmory'].forEach((id) => { $(id).onclick = openArmory; });
}

const kit = () => (trial ? [trial, ...loadout.filter((id) => id !== trial)].slice(0, LOADOUT_SIZE) : loadout);

function renderShop() {
  $('balance').lastElementChild.textContent = wallet.ready ? wallet.coins : '…';
  const next = EARN.daily[Math.min(wallet.streak, EARN.daily.length - 1)];
  $('bonus').disabled = !wallet.ready || !wallet.bonusReady;
  $('bonus').textContent = !wallet.ready ? 'Daily bonus' : wallet.bonusReady ? `Collect ${next} coins` : `Tomorrow: ${next} coins`;
  $('streak').textContent = wallet.streak > 1 ? `${wallet.streak} days in a row. The bonus grows for a week.` : 'Come back every day and the bonus grows.';
  $('buying').hidden = !wallet.selling;
  $('notSelling').hidden = !wallet.ready || wallet.selling;
  $('testNote').hidden = !(wallet.ready && wallet.selling && wallet.test);
  $('savedNote').hidden = !wallet.ready || wallet.saved;
  for (const button of $('packs').children) button.disabled = !$('adult').checked;
  $('walletCode').textContent = wallet.key ?? '';
}

function openShop(message = '', bad = false) {
  closeArmory();
  viewed = loadout[0];
  setWeapon(viewed);
  show('shop');
  $('adult').checked = false;
  note('shopNote', message, bad);
  renderShop();
  if (!wallet.ready) {
    if (!message) note('shopNote', 'Opening your wallet. This can take a minute if the server was asleep…');
    wallet.open().then(() => { if (!message) note('shopNote', ''); }).catch((error) => note('shopNote', error.message, true));
  }
}

function buildShop() {
  for (const [id, pack] of Object.entries(PACKS)) {
    const button = document.createElement('button');
    button.type = 'button';
    const extra = Math.round((pack.coins / pack.cents / (PACKS.small.coins / PACKS.small.cents) - 1) * 100);
    button.append(Object.assign(document.createElement('b'), { textContent: pack.coins }), Object.assign(document.createElement('span'), { textContent: extra > 0 ? `${extra}% more per dollar` : pack.name }), Object.assign(document.createElement('strong'), { textContent: `$${(pack.cents / 100).toFixed(2)}` }));
    button.onclick = async () => {
      note('shopNote', 'Opening the payment page…');
      try {
        await wallet.checkout(id);
      } catch (error) {
        note('shopNote', error.message, true);
      }
    };
    $('packs').append(button);
  }
  $('adult').onchange = renderShop;
  $('purse').onclick = () => { unlockAudio(); openShop(); };
  $('shopClose').onclick = () => show('home');
  $('shopArmory').onclick = () => { show('home'); openArmory(); };
  $('bonus').onclick = async () => {
    $('bonus').disabled = true;
    try {
      const { added } = await wallet.call('bonus');
      if (added) play('coin');
      note('shopNote', added ? `${added} coins added.` : 'You already collected today’s bonus.');
    } catch (error) {
      note('shopNote', error.message, true);
      renderShop();
    }
  };
  $('copyCode').onclick = async () => {
    try {
      await navigator.clipboard.writeText(wallet.key);
      note('shopNote', 'Code copied. Keep it somewhere safe and private.');
    } catch {
      note('shopNote', 'Copying didn’t work. Write the code down instead.', true);
    }
  };
  $('useCode').onsubmit = async (event) => {
    event.preventDefault();
    document.activeElement?.blur();
    try {
      await wallet.call('recover', { key: $('oldCode').value });
      $('oldCode').value = '';
      note('shopNote', 'Your wallet is back.');
    } catch (error) {
      note('shopNote', error.message, true);
    }
  };
}

async function finishPayment(paid) {
  history.replaceState(null, '', location.pathname);
  openShop(paid === 'no' ? 'The payment was canceled. Nothing was charged.' : 'Checking your payment…');
  try {
    await wallet.open();
    if (paid === 'no') return;
    const result = await wallet.settle(paid);
    if (result.paid) play('coin');
    note('shopNote', result.paid ? `Thank you. You have ${wallet.coins} coins.` : 'The payment isn’t finished yet. Your coins arrive as soon as it is.', !result.paid);
  } catch (error) {
    note('shopNote', `${error.message} If you paid, your coins are safe and will show up here.`, true);
  }
}

function coinsEarned(msg) {
  wallet.take({ coins: msg.coins });
  if (msg.add) {
    if (msg.why) play('coin', 0.7);
    if (mode === 'world') feed(`+${msg.add} coins${msg.why ? ` · ${msg.why}` : ''}`, true);
    else if (document.body.dataset.screen === 'end') $('endText').textContent += ` +${msg.add} coins.`;
  }
  if (msg.full && !coinsEarned.told) {
    coinsEarned.told = true;
    if (mode === 'world') feed('That’s all the coins you can win today');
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
  $('zoom').textContent = `${zoom}×`;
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

function drawHud(now) {
  $('boost').classList.toggle('on', document.body.dataset.screen === 'play' && now < me.overUntil);
  $('frost').classList.toggle('on', document.body.dataset.screen === 'play' && now < me.chillUntil);
  if (document.body.dataset.screen !== 'play') return;
  const id = scene.weapon;
  const reloading = now < (me.readyAt[id] ?? 0);
  $('myHp').style.transform = `scaleX(${me.hp / MAX_HP})`;
  $('myShield').style.transform = `scaleX(${me.shield / SHIELD_HP})`;
  document.querySelector('.mine').classList.toggle('low', me.hp <= 30);
  $('ammo').textContent = reloading ? '···' : me.ammo[id];
  $('fire').classList.toggle('empty', reloading || me.ammo[id] === 0);
  $('shield').disabled = me.shieldUsed;
  $('flash').disabled = me.flashUsed;
  const charge = now < me.overUntil ? 100 * (me.overUntil - now) / OVER_MS : me.charge ?? 0;
  $('over').firstElementChild.style.transform = `scaleY(${charge / 100})`;
  $('over').classList.toggle('full', me.charge >= 100);
  $('over').disabled = me.charge < 100;
  const combo = mode === 'solo' && solo?.comboTime > 0 && solo.combo > 1 ? `×${Math.min(5, solo.combo)}` : streak > 3 ? `${streak} in a row` : '';
  if ($('combo').textContent !== combo) $('combo').textContent = combo;
  $('cross').classList.toggle('on', live() && !!aimedZone(WEAPONS[id].assist));

  $('relock').hidden = !(mode === 'duel' && duel?.phase === 'live' && vision.someoneElse);
  let hint = '';
  let angle = null;
  if (mode === 'world') {
    angle = world?.hurtAngle(now) ?? null;
    if (world) world.drawRadar($('radar'));
    $('bomb').lastElementChild.textContent = me.bombs ?? 0;
    $('bomb').classList.toggle('out', !(me.bombs > 0));
  } else if (mode === 'solo') {
    const total = solo?.drones.reduce((s, d) => s + d.max, 0) || 0;
    $('foeHp').style.transform = `scaleX(${total ? solo.drones.reduce((s, d) => s + d.hp, 0) / total : 0})`;
    $('foeShield').style.transform = 'scaleX(0)';
    $('foeScore').textContent = '';
    $('clock').textContent = solo?.score ?? 0;
    if (!scene.hasGyro) hint = 'Drag to look around';
    angle = solo?.threat()?.angle ?? null;
  } else if (duel?.foe) {
    $('foeHp').style.transform = `scaleX(${duel.foe.hp / MAX_HP})`;
    $('foeShield').style.transform = `scaleX(${duel.foe.shield / SHIELD_HP})`;
    const left = Math.max(0, duel.endsAt - now);
    $('clock').textContent = duel.phase === 'live' ? Math.ceil(left / 1000) : '';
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
  if ($('hint').textContent !== hint) $('hint').textContent = hint;
  $('arrow').style.display = angle === null ? 'none' : 'block';
  if (angle !== null) $('arrow').style.transform = `rotate(${angle}rad)`;
}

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
  if (world) {
    world.update(now, dt, (msg) => net.send(msg));
    listen(scene.camera);
  }
  if (mode === 'duel') vision.sample(now);
  vision.learning = mode === 'duel' && duel?.phase === 'live';
  if (debug) drawDebug();
  wardrobe.update(now, dt);
  scene.render(now / 1000, dt, scene.mode === 'play' && now < (me.readyAt[scene.weapon] ?? 0), now < me.overUntil);
  drawBody(now);
  drawHud(now);
}

$('create').onclick = () => afterRules(() => enterDuel({ t: 'create' }));
$('homeForm').onsubmit = (event) => {
  event.preventDefault();
  const code = $('code').value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return note('homeNote', 'Enter the four-letter code from your friend.', true);
  document.activeElement?.blur();
  return afterRules(() => enterByCode(code));
};
$('solo').onclick = () => afterRules(startSolo);
$('worldOpen').onclick = () => show('worlds');
$('worldBack').onclick = () => show('home');
$('worldOnline').onclick = () => afterRules(() => enterWorld({ how: 'online' }));
$('worldPrivate').onclick = () => afterRules(() => enterWorld({ how: 'create', map: mapPick }));
const showMaps = () => {
  for (const button of $('maps').children) button.setAttribute('aria-pressed', button.dataset.map === mapPick);
};
for (const button of $('maps').children) {
  button.onclick = () => {
    mapPick = button.dataset.map;
    store.set('map', mapPick);
    showMaps();
  };
}
showMaps();
$('rulesBack').onclick = () => { $('rules').hidden = true; };
$('rulesOpen').onclick = () => {
  $('rules').hidden = false;
  $('rulesOk').onclick = () => { store.set('rules', 'yes'); $('rules').hidden = true; };
};
$('ready').onclick = () => {
  unlockAudio();
  vision.remember();
  net.send({ t: 'ready', loadout, finish }); };
$('worldCode').onclick = async () => {
  const url = `${server}/?room=${world.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Beam Duel', text: `Join my Beam Duel world. Code: ${world.code}`, url });
    else {
      await navigator.clipboard.writeText(url);
      feed('Link copied');
    }
  } catch (error) {
    if (error.name !== 'AbortError') feed(`Tell friends the code ${world.code}`);
  }
};
$('share').onclick = async () => {
  const url = `${server}/?room=${duel.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Beam Duel', text: `Join my laser duel. Code: ${duel.code}`, url });
    else {
      await navigator.clipboard.writeText(url);
      note('lobbyNote', 'Link copied.');
    }
  } catch (error) {
    if (error.name !== 'AbortError') note('lobbyNote', `Send your friend this link: ${url}`);
  }
};
$('again').onclick = () => (mode === 'solo' ? beginSolo() : net.send({ t: 'ready', loadout, finish }));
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
press('swap', () => { setWeapon(kit()[(kit().indexOf(scene.weapon) + 1) % LOADOUT_SIZE]); play('swap'); });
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
press('zoom', () => setZoom(vision.zoom === 1 ? 2 : 1));
press('jump', () => world?.jump());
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
  if (!world || !live()) return;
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
press('motion', () => {
  if (!world) return;
  world.motion = !world.motion;
  store.set('motion', world.motion ? 'on' : 'off');
  $('motion').classList.toggle('active', world.motion);
  feed(world.motion ? 'Turn your phone to aim' : 'Drag to aim');
});

function showSettings() {
  const { choice, level, learned } = scene.quality;
  for (const button of $('levels').children) button.setAttribute('aria-pressed', button.dataset.level === choice);
  note('levelNote', choice === 'auto' ? `Auto is using ${PRESETS[world ? level : learned].name} on this device.` : 'Pick Auto if the world feels slow or your phone gets warm.');
  for (const input of document.querySelectorAll('#settings input')) {
    input.value = settings[input.name];
    input.nextElementSibling.textContent = input.name === 'fov' ? `${settings.fov}°` : `${settings[input.name]}%`;
  }
}
for (const level of ['auto', ...Object.keys(PRESETS)]) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: PRESETS[level]?.name ?? 'Auto' });
  button.dataset.level = level;
  button.onclick = () => {
    scene.quality.choose(level);
    world?.restyle();
    showSettings();
  };
  $('levels').append(button);
}
document.querySelectorAll('#settings input').forEach((input) => {
  input.oninput = () => {
    setSetting(input.name, Number(input.value));
    if (input.name === 'volume' || input.name === 'ambience') setVolume();
    if (input.name === 'fov') scene.setZoom(scene.zoom);
    showSettings();
  };
});
const openSettings = () => {
  unlockAudio();
  release();
  showSettings();
  $('settings').hidden = false;
};
$('settingsOpen').onclick = $('tune').onclick = openSettings;
$('settingsClose').onclick = () => { $('settings').hidden = true; };

const STICK = 46;
const steer = (event) => {
  const area = $('stick').getBoundingClientRect();
  let x = (event.clientX - area.left - area.width / 2) / STICK;
  let y = (event.clientY - area.top - area.height / 2) / STICK;
  const far = Math.hypot(x, y);
  if (far > 1) {
    x /= far;
    y /= far;
  }
  world.stick = { x, y };
  $('knob').style.transform = `translate(${x * STICK}px, ${y * STICK}px)`;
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
  if (!world || event.target.closest('#stick') || (event.target.closest('button') && !['fire', 'bomb'].includes(event.target.closest('button').id))) return;
  looking = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
window.addEventListener('pointermove', (event) => {
  if (!world || looking?.id !== event.pointerId) return;
  const speed = (0.0062 * settings.look) / 100 / vision.zoom;
  world.look((event.clientX - looking.x) * speed, (event.clientY - looking.y) * speed);
  looking.x = event.clientX;
  looking.y = event.clientY;
});
['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, (event) => { if (looking?.id === event.pointerId) looking = null; }));
window.addEventListener('keydown', (event) => {
  if (!world || event.target.closest?.('input')) return;
  world.keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'Space') {
    event.preventDefault();
    world.jump();
  }
  if (event.code === 'KeyG') readyBomb();
  if (event.code === 'KeyF') {
    me.held = true;
    fire();
  }
  if (event.code === 'KeyR') reload();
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
const room = new URLSearchParams(location.search).get('room');
if (room && /^[a-z]{4}$/i.test(room)) {
  $('code').value = room.toUpperCase();
  if (net.seat?.code === room.toUpperCase()) {
    note('homeNote', 'You were in this game. Tap Join to go back in.');
    $('join').onclick = (event) => {
      if (!net.seat) return;
      event.preventDefault();
      afterRules(async () => {
        await askMotion();
        if (await net.peek(net.seat.code).catch(() => null) === 'world') {
          mode = 'world';
          net.resume();
          return;
        }
        if (!(await prepare())) return;
        mode = 'duel';
        loadTracker();
        net.resume();
      });
    };
  } else {
    note('homeNote', 'Your friend is waiting. Tap Join to enter.');
  }
}
buildArmory();
buildShop();
scene.setFinish(finish);
setWeapon(loadout[0]);
resize();
show('home');
requestAnimationFrame(frame);
setTimeout(() => vision.loadTracker().catch(() => {}), 1200);
const paid = new URLSearchParams(location.search).get('paid');
if (paid) finishPayment(paid);
else if (server) wallet.open().then(() => wallet.settle()).catch(() => {});
