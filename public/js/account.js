import { native, server } from './config.js';
import { FINISHES, OUTFITS, PRICES, RETIRED_NAMES, WEAPONS, levelOf, owns, xpFor } from './rules.js';
import { icon } from './icons.js';
import { play, unlockAudio } from './audio.js';
import { ask, count, toast } from './fx.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const phone = native ? window.Capacitor.Plugins?.Account : null;
const applePhone = /Mac|iPhone|iPad/.test(navigator.platform);
const WAYS = { apple: 'Apple', google: 'Google', email: 'Email' };
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const spot = (kind, id) => ({ weapon: WEAPONS, skin: FINISHES, outfit: OUTFITS })[kind]?.[id]?.name ?? RETIRED_NAMES[id] ?? id;
const share = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');

/* Signing in, the first screen, and the player's profile. */
export class Account {
  constructor({ wallet, thumbs, scene, armory, show, entered, left }) {
    Object.assign(this, { wallet, thumbs, scene, armory, show, entered, left });
    this.tab = 'stats';
    this.build();
  }

  /* ---------- first screen */
  welcome(text = '', bad = false) {
    this.note('gateNote', text, bad);
    $('asGuest').disabled = false;
    this.show('welcome');
    this.ways();
  }

  note(id, text, bad = false) {
    $(id).textContent = text;
    $(id).classList.toggle('bad', bad);
  }

  /* The sign-in buttons. One that isn't set up on the server says so instead of pretending. */
  ways() {
    const { auth, links } = this.wallet;
    for (const [root, adding] of [[$('gateWays'), false], [$('saveWays'), true]]) {
      root.replaceChildren(...Object.entries(WAYS).filter(([id]) => !adding || !links.some((l) => l.providers.includes(id))).map(([id, name]) => {
        const button = make('button', { type: 'button', className: `way ${id}`, disabled: !!auth && !auth.includes(id) });
        const mark = make('i');
        if (id === 'email') mark.innerHTML = icon('mail');
        else if (id === 'apple' && applePhone) mark.textContent = '\uf8ff';
        else if (id === 'google' && auth?.includes('google')) {
          const logo = make('img', { src: '/img/google.svg', alt: '' });
          logo.onerror = () => { mark.innerHTML = icon('globe'); };
          mark.append(logo);
        } else mark.innerHTML = icon(id === 'google' ? 'globe' : 'person');
        button.append(mark, make('span', { textContent: `Continue with ${name}` }));
        if (button.disabled) button.append(make('small', { textContent: 'Not set up yet' }));
        button.onclick = () => this.signIn(id);
        return button;
      }));
    }
  }

  async signIn(id) {
    unlockAudio();
    play('tap');
    if (id === 'email') return this.sheet('mail', 'Your email', 'We send you an email to sign in with. No password to remember.');
    this.sheet('wait', `Continue with ${WAYS[id]}`, `Opening ${WAYS[id]}…`);
    try {
      if (id === 'apple' && phone) {
        const { flow, nonce } = await this.wallet.call('nonce');
        const { idToken } = await phone.apple({ nonce });
        return this.arrived(await this.wallet.call('apple', { flow, idToken }));
      }
      if (native) {
        const proof = b64(crypto.getRandomValues(new Uint8Array(32)));
        const { url } = await this.wallet.call('oauth', { provider: id, native: true, proof: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof))) });
        const back = new URL((await phone.browse({ url })).url).searchParams;
        if (back.get('signed') !== 'ticket') throw Object.assign(new Error(this.why(back.get('signed'))), { code: back.get('signed') === 'no' ? 'cancelled' : '' });
        return this.arrived(await this.wallet.call('ticket', { flow: back.get('flow'), ticket: back.get('ticket'), proof }));
      }
      const { url } = await this.wallet.call('oauth', { provider: id });
      location.assign(url);
    } catch (error) {
      if (error.code === 'cancelled') this.close();
      else this.sheet('oops', `Continue with ${WAYS[id]}`, '', error.message);
    }
    return undefined;
  }

  why(how) {
    return { no: 'You closed the sign-in, so nothing changed.', late: 'That sign-in took too long. Start again.', old: 'That link was used already or is too old. Ask for a new email and open the newest one.', elsewhere: 'Open the link in the same browser where you asked for it.', taken: 'That sign-in already belongs to another player account.' }[how] ?? 'Signing in didn’t work. Try again in a moment.';
  }

  /* The sheet for email, codes, waiting and choosing. step decides what it shows. */
  sheet(step, title, text = '', problem = '') {
    const box = $('signin');
    box.hidden = false;
    box.dataset.step = step;
    $('signinTitle').textContent = title;
    $('signinText').textContent = text;
    this.note('signinNote', problem, !!problem);
    for (const button of box.querySelectorAll('form button')) button.disabled = false;
    if (step === 'mail') $('mail').focus();
    if (step === 'code') {
      $('mailCode').value = '';
      $('mailCode').focus();
    }
  }

  close() {
    $('signin').hidden = true;
    document.activeElement?.blur();
  }

  async work(form, task) {
    const buttons = form.querySelectorAll('button');
    buttons.forEach((b) => { b.disabled = true; });
    $('signin').classList.add('busy');
    this.note('signinNote', '');
    try {
      await task();
    } catch (error) {
      this.note('signinNote', error.message, true);
      if (/took too long|Too many wrong/.test(error.message)) this.sheet('mail', 'Your email', '', error.message);
    }
    $('signin').classList.remove('busy');
    buttons.forEach((b) => { b.disabled = false; });
  }

  /* A sign-in worked. The server says what that meant. */
  arrived(result) {
    if (result.how === 'clash') return this.choose(result);
    this.close();
    play('win');
    this.entered(result);
    toast({ new: 'Welcome. Your progress is saved to this sign-in.', linked: 'Saved. Your coins and items are safe now.', again: 'That sign-in was already yours.', kept: 'Still playing as a guest.' }[result.how] ?? `Welcome back${result.name ? `, ${result.name}` : ''}.`);
    if (document.body.dataset.screen === 'profile') this.render();
    return undefined;
  }

  /* This sign-in already has a player, and someone else is playing here as a guest. Nothing is mixed: the player picks. */
  choose({ flow, theirs, mine }) {
    this.sheet('choose', 'Which player?', 'This sign-in already has a player. You can only use one of them here.');
    const card = (who, title, text, use) => {
      const button = make('button', { type: 'button' }, make('small', { textContent: title }), make('b', { textContent: who.name || who.player }), make('span', {}, make('em', { textContent: `Level ${who.level}` }), make('em', {}, make('i', { className: 'coin' }), ` ${who.coins}`)), make('small', { textContent: text }));
      button.onclick = async () => {
        this.sheet('wait', 'One moment', '');
        try {
          const result = await this.wallet.call('choose', { flow, use });
          this.arrived(result);
          if (result.left) await ask({ title: 'Your guest player', text: `It is still there, and its code is ${result.left}. Write it down if you want it back. You can use it in Profile, under Account.`, yes: 'I wrote it down', only: true });
        } catch (error) {
          this.sheet('oops', 'Which player?', '', error.message);
        }
      };
      return button;
    };
    $('choice').replaceChildren(card(theirs, 'From this sign-in', 'Switch to this player', 'theirs'), card(mine, 'On this device', 'Keep playing as a guest', 'mine'));
  }

  /* Back from Apple's or Google's page. */
  async returned(how, flow) {
    if (how === 'clash') return this.choose({ flow, ...await this.wallet.call('choose', { flow, peek: true }) });
    if (['in', 'new', 'linked', 'again'].includes(how)) return this.arrived({ ...await this.wallet.open(), how });
    return toast(this.why(how), true);
  }

  async guest() {
    unlockAudio();
    play('tap');
    $('asGuest').disabled = true;
    this.wallet.wantsGuest = true;
    this.note('gateNote', 'Making your player…');
    /* The server may need a minute to wake up. Nobody has to wait for that: the account arrives while they look around. */
    const made = this.wallet.open().then((data) => {
      this.entered(data);
      return data;
    }).catch(() => null);
    await Promise.race([made, new Promise((done) => { setTimeout(done, 3000); })]);
    this.note('gateNote', '');
    if (document.body.dataset.screen === 'welcome') this.entered(null);
  }

  /* ---------- profile */
  open(tab = 'stats') {
    this.tab = tab;
    this.note('profileNote', '');
    this.show('profile');
    this.render();
    if (!this.wallet.ready) this.wallet.open().then(() => this.render()).catch((error) => this.note('profileNote', error.message, true));
  }

  render() {
    const { wallet, thumbs, armory } = this;
    const level = levelOf(wallet.xp);
    const [from, to] = [xpFor(level), xpFor(level + 1)];
    thumbs.fill($('portrait'), 'outfit', armory.outfit, armory.finish);
    $('profileName').textContent = wallet.name || 'Choose a name';
    $('playerId').lastElementChild.textContent = wallet.player ?? '…';
    $('since').textContent = wallet.created ? `Playing since ${new Date(wallet.created).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}` : '';
    $('profileRank').textContent = level;
    $('profileLevel').textContent = `Level ${level}`;
    $('profileXp').textContent = `${wallet.xp} XP. ${to - wallet.xp} to level ${level + 1}.`;
    $('profileBar').style.transform = `scaleX(${(wallet.xp - from) / (to - from)})`;
    count($('profileCoins').lastElementChild, wallet.coins ?? 0);
    $('saveCard').hidden = !wallet.guest;
    this.ways();
    for (const button of $('profileTabs').children) button.setAttribute('aria-selected', button.dataset.tab === this.tab);
    $('profileBody').className = `body-${this.tab}`;
    $('profileBody').replaceChildren(...this[`${this.tab}Page`]());
  }

  statsPage() {
    const s = this.wallet.stats ?? {};
    const list = [
      ['Matches', (s.matches ?? 0) + (s.duels ?? 0)], ['Wins', (s.wins ?? 0) + (s.duelWins ?? 0)], ['Win rate', share((s.wins ?? 0) + (s.duelWins ?? 0), (s.matches ?? 0) + (s.duels ?? 0))],
      ['Tags', s.tags ?? 0], ['Real players tagged', s.real ?? 0], ['Bots tagged', s.bots ?? 0],
      ['Accuracy', share(s.hits ?? 0, s.shots)], ['Head hits', share(s.heads ?? 0, s.hits)], ['Best run', s.best ?? 0],
    ];
    const nums = make('div', { className: 'nums big' }, ...list.map(([name, value], n) => {
      const box = make('div', {}, make('b', { textContent: value }), make('span', { textContent: name }));
      box.style.setProperty('--n', n);
      return box;
    }));
    return [nums, make('p', { className: 'fine', textContent: 'Counted by the game server in World matches. AR duels count as matches and wins.' })];
  }

  ownedPage() {
    const { wallet, armory, thumbs, scene } = this;
    const worn = { outfit: [armory.outfit], weapon: armory.loadout, skin: [armory.finish] };
    return [['outfit', 'Characters', OUTFITS, 'players'], ['weapon', 'Weapons', WEAPONS, 'weapons'], ['skin', 'Weapon skins', FINISHES, 'skins']].flatMap(([kind, title, all, tab]) => {
      const mine = Object.keys(all).filter((id) => owns(wallet.owned, kind, id)).sort((a, b) => (PRICES[kind][b] ?? 0) - (PRICES[kind][a] ?? 0));
      const grid = make('div', { className: 'owned' }, ...mine.map((id) => {
        const canvas = make('canvas', { width: 128, height: 104 });
        if (kind === 'skin') canvas.getContext('2d').drawImage(scene.swatches()[id], 12, 0, 104, 104);
        else thumbs.fill(canvas, kind, id, armory.finish);
        const on = worn[kind].includes(id);
        const button = make('button', { type: 'button', className: on ? 'on' : '' }, canvas, make('span', { textContent: all[id].name }));
        button.setAttribute('aria-label', `${all[id].name}${on ? ', equipped' : ''}`);
        button.onclick = () => { armory.open('profile', tab); };
        return button;
      }));
      return [make('div', { className: 'line' }, make('h3', { textContent: title }), make('span', { className: 'fine', textContent: `${mine.length} of ${Object.keys(all).length}` })), grid];
    });
  }

  historyPage() {
    const list = make('ul', { className: 'ledger' }, make('li', { className: 'none', textContent: 'Loading…' }));
    const text = (l) => {
      const [kind, id] = String(l.note ?? '').split(':');
      return { welcome: 'Welcome gift', start: 'Coins from before', day: `Daily reward, day ${l.note}`, task: `Challenge: ${l.note}`, level: `Reached level ${l.note}`, match: 'World match or duel', item: `Bought ${spot(kind, id)}`, retired: `${spot('outfit', l.note)} paid back`, buy: 'Bought coins', refund: 'Purchase refunded' }[l.kind] ?? l.kind;
    };
    this.wallet.call('history').then((data) => {
      list.replaceChildren(...(data.list.length ? data.list.map((l) => make('li', { className: l.kind }, make('span', {}, make('b', { textContent: text(l) }), make('small', { textContent: new Date(l.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) })), make('em', { className: l.coins > 0 ? 'plus' : '', textContent: `${l.coins > 0 ? '+' : '−'}${Math.abs(l.coins)}` }), make('i', { className: 'coin' }))) : [make('li', { className: 'none', textContent: 'Nothing yet.' })]));
    }).catch((error) => list.replaceChildren(make('li', { className: 'none', textContent: error.message })));
    return [list];
  }

  accountPage() {
    const { wallet } = this;
    const say = (text, bad) => this.note('profileNote', text, bad);
    const row = (sign, title, text, action, press, extra = '') => {
      const button = make('button', { type: 'button', textContent: action, className: extra });
      button.onclick = async () => {
        play('tap');
        button.disabled = true;
        say('');
        try {
          await press();
        } catch (error) {
          say(error.message, true);
        }
        button.disabled = false;
      };
      return make('div', { className: 'set-row', innerHTML: icon(sign) }, make('span', {}, make('b', { textContent: title }), make('small', { textContent: text })), button);
    };
    const parts = [];
    for (const link of wallet.links) {
      parts.push(row('link', link.providers.map((p) => WAYS[p]).join(' and '), link.hint ?? 'Linked', 'Remove', async () => {
        if (wallet.links.length < 2) throw new Error('Keep at least one way to sign in. Add another first.');
        if (!await ask({ title: 'Remove this sign-in?', text: 'You can’t use it for this player anymore.', yes: 'Remove', danger: true })) return;
        await wallet.call('unlink', { id: link.id });
        this.render();
      }));
    }
    if (!wallet.guest) {
      const more = make('div', { className: 'ways' });
      const have = wallet.links.flatMap((l) => l.providers);
      more.append(...[...$('saveWays').children].filter((b) => !have.some((p) => b.classList.contains(p)) && !b.disabled));
      if (more.children.length) parts.push(make('p', { className: 'fine', textContent: 'Add another way to sign in to this player:' }), more);
    }
    const old = make('form', { className: 'join' }, make('input', { ariaLabel: 'Player code', placeholder: 'Code from your other device', maxLength: 30, spellcheck: false, autocomplete: 'off' }), make('button', { type: 'submit', textContent: 'Use' }));
    old.onsubmit = async (event) => {
      event.preventDefault();
      if (wallet.guest && wallet.coins !== 500 && !await ask({ title: 'Switch player?', text: 'The guest you play with now stays behind. Make a code for it first if you want it back.', yes: 'Switch' })) return;
      try {
        this.arrived({ ...await wallet.call('recover', { key: old.firstChild.value }), how: 'in' });
      } catch (error) {
        say(error.message, true);
      }
    };
    parts.push(row('copy', 'Player code', 'Opens this player on another device. Keep it secret.', 'Make a code', async () => {
      const { code } = await wallet.call('code');
      await ask({ title: 'Your player code', text: `${code}. Anyone with this code can use your player. A new code replaces the old one.`, yes: 'Copy' }).then((yes) => yes && navigator.clipboard.writeText(code).then(() => say('Copied.'), () => say(`Write it down: ${code}`)));
    }), old);
    parts.push(row('people', 'Other devices', 'Signs out everywhere else and turns off old codes.', 'Sign out others', async () => {
      await wallet.call('others');
      say('Every other device is signed out.');
    }));
    parts.push(row('out', 'Sign out', wallet.guest ? 'You are a guest, so make a code first or you lose this player.' : 'Your progress stays saved.', 'Sign out', async () => {
      if (wallet.guest && !await ask({ title: 'Lose this player?', text: 'A guest without a code or a sign-in can’t be found again. Your coins and items would be gone for you.', yes: 'Sign out anyway', danger: true })) return;
      await wallet.call('out');
      this.left('You are signed out.');
    }));
    parts.push(row('trash', 'Delete account', 'Removes your player, coins, items and sign-ins for good.', 'Delete', async () => {
      const yes = await ask({ title: 'Delete your account?', text: `This can’t be undone. You lose ${wallet.coins} coins, every item and your level. We keep a list of purchases without your name, because payment companies ask for it. Type DELETE to go on.`, yes: 'Delete for good', match: 'DELETE', danger: true });
      if (!yes) return;
      let appleCode;
      if (phone && wallet.links.some((l) => l.providers.includes('apple'))) appleCode = (await phone.apple({ nonce: b64(crypto.getRandomValues(new Uint8Array(16))) }).catch(() => ({}))).code;
      await wallet.call('delete', { confirm: 'DELETE', appleCode });
      this.left('Your account is deleted.');
    }, 'danger'));
    return parts;
  }

  build() {
    $('asGuest').onclick = () => this.guest();
    $('signinClose').onclick = () => this.close();
    $('mailForm').onsubmit = (event) => {
      event.preventDefault();
      const email = $('mail').value.trim();
      this.work(event.target, async () => {
        const { flow } = await this.wallet.call('email', { email });
        this.flow = flow;
        this.sheet('code', 'Check your email', native ? `We sent an email to ${email}. Type the code from it here.` : `We sent an email to ${email}. Open its link in this browser, or type the code from it here.`);
      });
    };
    $('codeForm').onsubmit = (event) => {
      event.preventDefault();
      this.work(event.target, async () => this.arrived(await this.wallet.call('verify', { flow: this.flow, code: $('mailCode').value })));
    };
    /* A pasted or filled-in code goes off by itself. A typed one waits for the button, because codes can have six to ten digits. */
    let before = 0;
    $('mailCode').oninput = () => {
      const { length } = $('mailCode').value.replace(/\D/g, '');
      if (length >= 6 && length - before > 1) $('codeForm').requestSubmit();
      before = length;
    };
    /* The link in the email opens a second tab. When the player comes back to this one, it is signed in too. */
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden || $('signin').hidden || $('signin').dataset.step !== 'code') return;
      const { player, links } = this.wallet;
      const now = await this.wallet.call('me').catch(() => null);
      if (now?.links?.length && (now.player !== player || now.links.length > links.length)) location.reload();
    });
    $('mailAgain').onclick = () => this.sheet('mail', 'Your email', 'We send you a new email.');
    $('profileOpen').onclick = () => { unlockAudio(); play('tap'); this.open(); };
    $('profileClose').onclick = () => this.show('home');
    for (const button of $('profileTabs').children) button.onclick = () => { play('tap'); this.tab = button.dataset.tab; this.note('profileNote', ''); this.render(); };
    $('playerId').onclick = () => navigator.clipboard?.writeText(this.wallet.player ?? '').then(() => toast('Player ID copied.'), () => {});
    $('nameEdit').onclick = async () => {
      const name = await ask({ title: 'Your name', text: 'Friends see it in private rooms and duels. Online, everyone gets a made-up name.', yes: 'Save', value: this.wallet.name });
      if (name === null) return;
      try {
        await this.wallet.call('save', { name });
        this.entered(null, true);
        this.render();
      } catch (error) {
        this.note('profileNote', error.message, true);
      }
    };
    if (!server) this.wallet.auth = [];
  }
}
