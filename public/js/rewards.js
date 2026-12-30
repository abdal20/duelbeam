import { native } from './config.js';
import { EARN, LIMITS, PACKS, RETIRED_NAMES, TASKS, endOf } from './rules.js';
import { icon } from './icons.js';
import { play, unlockAudio } from './audio.js';
import { celebrate, count, drawLevel, flyCoins, toast } from './fx.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const SIGNS = { matches: 'play', wins: 'crown', real: 'people', bots: 'robot', maps: 'map', classic: 'armory', exotic: 'boost', pickups: 'star', heads: 'aim', bombs: 'bomb', tags: 'aim', days: 'clock' };
const LINES = { tag: 'Players tagged', bot: 'Bots tagged', match: 'Match finished', win: 'Victory', level: 'Level up' };
const store = native ? window.Capacitor.Plugins?.Store : null;

function left(ms) {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  const [d, h, m] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
  return d ? `${d} d ${h} h left` : h ? `${h} h ${m} min left` : `${m} min left`;
}
const art = (id) => `/img/coins-${id}.webp`;
function coinArt(id) {
  return (canvas) => {
    canvas.dataset.want = `coins-${id}`;
    const image = new Image();
    image.onload = () => {
      if (canvas.dataset.want !== `coins-${id}`) return;
      const h = canvas.height;
      const w = (image.width / image.height) * h;
      canvas.getContext('2d').drawImage(image, (canvas.width - w) / 2, 0, w, h);
    };
    image.src = art(id);
  };
}

/* The daily reward, challenges, the coin shop, and what a match paid. */
export class Rewards {
  constructor({ wallet, armory, account, show }) {
    Object.assign(this, { wallet, armory, account, show });
    this.build();
  }

  get waiting() {
    const { wallet } = this;
    if (!wallet.ready || !wallet.tasks) return 0;
    return (wallet.bonusReady ? 1 : 0) + ['daily', 'weekly'].reduce((sum, kind) => sum + wallet.tasks[kind].filter((t) => !t.got && t.have >= TASKS[kind][t.id].goal).length, 0);
  }

  /* The button on the main menu. */
  renderHome() {
    const { wallet, waiting } = this;
    $('rewardsOpen').classList.toggle('gift', waiting > 0);
    const daily = wallet.tasks?.daily ?? [];
    $('rewardsText').textContent = !wallet.ready ? '' : wallet.bonusReady ? 'Daily reward is ready' : waiting ? `${waiting} to collect` : `${daily.filter((t) => t.got).length} of ${daily.length} challenges done`;
  }

  /* ---------- daily reward and challenges */
  open(message = '') {
    this.show('rewards');
    this.note('rewardsNote', message);
    this.render();
    if (!this.wallet.ready) {
      this.note('rewardsNote', 'Opening your player. This can take a minute if the server was asleep…');
      this.wallet.open().then(() => this.note('rewardsNote', '')).catch((error) => this.note('rewardsNote', error.message, true));
    }
  }

  note(id, text, bad = false) {
    $(id).textContent = text;
    $(id).classList.toggle('bad', bad);
  }

  render() {
    const { wallet } = this;
    count($('rewardsCoins').lastElementChild, wallet.coins ?? 0);
    const week = EARN.daily.length;
    const past = wallet.bonusReady ? wallet.streak % week : ((wallet.streak - 1) % week) + 1;
    const next = EARN.daily[past % week];
    $('bonus').disabled = !wallet.ready || !wallet.bonusReady;
    $('bonus').lastElementChild.textContent = !wallet.ready ? 'Daily reward' : wallet.bonusReady ? `Collect ${next} coins` : `Come back tomorrow for ${next}`;
    $('streak').textContent = wallet.streak > 1 ? `${wallet.streak} days in a row` : 'Come back every day for more';
    $('week').replaceChildren(...EARN.daily.map((coins, i) => make('div', { className: `${i < past ? 'done' : i === past && wallet.bonusReady ? 'now' : ''} ${i === week - 1 ? 'best' : ''}` }, make('small', { textContent: `Day ${i + 1}` }), i < past ? make('i', { innerHTML: icon('check') }) : make('i', { className: 'coin' }), make('b', { textContent: coins }))));
    for (const kind of ['daily', 'weekly']) {
      $(`${kind}Ends`).textContent = wallet.tasks ? left(endOf(kind, wallet.now) - wallet.now) : '';
      $(`${kind}Tasks`).replaceChildren(...(wallet.tasks?.[kind] ?? []).map((t) => this.task(kind, t)));
    }
  }

  task(kind, { id, have, got }) {
    const task = TASKS[kind][id];
    const done = have >= task.goal;
    const bar = make('i');
    bar.style.transform = `scaleX(${have / task.goal})`;
    const button = make('button', { type: 'button', className: done && !got ? 'go' : '', disabled: !done || got }, ...(got ? [make('b', { textContent: 'Collected' })] : [make('i', { className: 'coin' }), make('b', { textContent: task.coins })]));
    button.setAttribute('aria-label', got ? `${task.text}, collected` : done ? `Collect ${task.coins} coins` : `${task.coins} coins when done`);
    button.onclick = async () => {
      button.disabled = true;
      try {
        const { added } = await this.wallet.call('claim', { kind, id });
        if (added) this.paid($(`${kind}Tasks`).children[[...this.wallet.tasks[kind]].findIndex((t) => t.id === id)]?.querySelector('button'), added);
      } catch (error) {
        this.note('rewardsNote', error.message, true);
        this.wallet.open().catch(() => {});
      }
    };
    return make('li', { className: got ? 'got' : done ? 'done' : '' }, make('span', { innerHTML: icon(SIGNS[task.count]) }), make('div', {}, make('b', { textContent: task.text }), make('div', { className: 'xp' }, bar), make('small', { textContent: `${have} of ${task.goal}` })), button);
  }

  paid(from, coins) {
    play('coin');
    flyCoins(from ?? $('bonus'), $('rewardsCoins'), coins);
    toast(`+${coins} coins`);
  }

  /* ---------- after a match */
  matchPaid({ lines, xp }, levels) {
    const root = $('resLines');
    root.replaceChildren(...lines.map(({ name, count: n, coins }, i) => {
      const li = make('li', {}, make('span', { textContent: n > 1 || name === 'tag' || name === 'bot' ? `${LINES[name]} × ${n}` : LINES[name] }), make('b', { textContent: coins ? `+${coins}` : 'Daily limit' }));
      li.style.setProperty('--n', i);
      return li;
    }));
    if (!lines.length) root.replaceChildren(make('li', {}, make('span', { textContent: xp ? 'Play a full match to earn coins' : 'This match was too short to pay coins' })));
    if (levels) this.levelUp(levels);
  }

  levelUp(level) {
    celebrate({ small: 'Level up', title: `Level ${level}`, text: `+${EARN.level} coins`, draw: (canvas) => drawLevel(canvas, level), sound: 'level', kind: 'level' });
  }

  finished(ids) {
    for (const id of ids) {
      const [kind, name] = id.split(':');
      toast(`Challenge done: ${TASKS[kind][name].text}. Collect it in Rewards.`);
    }
  }

  /* Things that happened while the player was away, like coins for a character that is gone. */
  notices() {
    const { notices } = this.wallet;
    if (!notices?.length || this.telling) return;
    this.telling = true;
    const gone = notices.filter((n) => n.t === 'retired');
    const tasks = notices.filter((n) => n.t === 'task');
    const sum = (list) => list.reduce((a, n) => a + n.coins, 0);
    if (gone.length) celebrate({ small: 'Coins paid back', title: `+${sum(gone)}`, text: `${gone.map((n) => RETIRED_NAMES[n.id]).join(', ')}: ${gone.some((n) => n.id !== 'astro') ? 'the older characters have left the game' : ''}${gone.some((n) => n.id !== 'astro') && gone.some((n) => n.id === 'astro') ? ', and ' : ''}${gone.some((n) => n.id === 'astro') ? 'the astronaut is free for everyone now' : ''}. You got back every coin you paid.`, draw: coinArt('medium'), sound: 'coin' });
    if (tasks.length) celebrate({ small: 'Challenges you finished', title: `+${sum(tasks)}`, text: tasks.map((n) => n.text).join('. '), draw: coinArt('small'), sound: 'coin' });
    this.wallet.call('seen').catch(() => {}).finally(() => { this.telling = false; });
  }

  /* ---------- coin shop */
  openShop(message = '', bad = false) {
    this.armory.close();
    this.show('shop');
    $('adult').checked = false;
    this.note('shopNote', message, bad);
    this.renderShop();
    const { wallet } = this;
    if (!wallet.ready) {
      if (!message) this.note('shopNote', 'Opening your player. This can take a minute if the server was asleep…');
      wallet.open().then(() => { if (!message) this.note('shopNote', ''); }).catch((error) => this.note('shopNote', error.message, true));
    }
    this.loadPrices();
  }

  /* In the app the App Store decides the price and the currency. */
  async loadPrices() {
    if (this.wallet.selling !== 'apple' || !store || this.prices) return;
    try {
      const { list } = await store.products({ ids: Object.values(this.wallet.products) });
      this.prices = Object.fromEntries(list.map((p) => [p.id, p.price]));
      if (!list.length) this.note('shopNote', 'The App Store has no coin packs for this app yet.', true);
    } catch {
      this.note('shopNote', 'The App Store didn’t answer. Try again in a moment.', true);
    }
    this.renderShop();
  }

  renderShop() {
    const { wallet } = this;
    count($('balance').lastElementChild, wallet.coins ?? 0);
    const apple = wallet.selling === 'apple';
    const on = wallet.ready && !!wallet.selling && (!apple || !!store);
    $('packs').classList.toggle('off', !on);
    $('adultRow').hidden = !on || apple;
    $('notSelling').hidden = !wallet.ready || on;
    $('testNote').hidden = !(on && wallet.test && !apple);
    $('savedNote').hidden = !wallet.ready || wallet.saved;
    $('payNote').hidden = !on;
    $('payNote').textContent = apple ? 'You pay with your Apple Account. Coins only work in Beam Duel, never run out of time and can’t be turned back into money.' : 'You pay once, by card, on Stripe’s page. Coins only work in Beam Duel, never run out of time and can’t be turned back into money.';
    for (const button of $('packs').children) {
      const { id } = button.dataset;
      const price = apple ? this.prices?.[wallet.products?.[id]] : `$${(PACKS[id].cents / 100).toFixed(2)}`;
      button.querySelector('strong').textContent = price ?? '…';
      button.disabled = !on || this.buying || (apple ? !price : !$('adult').checked);
    }
  }

  async buy(id) {
    const { wallet } = this;
    play('tap');
    this.buying = true;
    this.renderShop();
    try {
      if (wallet.selling === 'apple') {
        this.note('shopNote', 'Waiting for the App Store…');
        const { receipt, state } = await store.buy({ id: wallet.products[id], account: wallet.buyer });
        if (state === 'cancelled') this.note('shopNote', 'You canceled. Nothing was charged.');
        else if (state === 'pending') this.note('shopNote', 'Waiting for approval, for example from a parent. Your coins arrive after that.');
        else await this.deliver(receipt);
      } else {
        this.note('shopNote', 'Opening the payment page…');
        await wallet.checkout(id);
      }
    } catch (error) {
      this.note('shopNote', error.message || 'The purchase didn’t work. Nothing was charged.', true);
    }
    this.buying = false;
    this.renderShop();
  }

  /* The server checks Apple's signature and adds the coins. Only then is the purchase marked as finished, so it can't get lost. */
  async deliver(receipt) {
    const { added, transaction } = await this.wallet.call('appbuy', { receipt });
    await store.finish({ id: transaction });
    if (added) this.thanks(added);
    else this.note('shopNote', 'Those coins are already in your balance.');
  }

  async catchUp() {
    if (!store || this.wallet.selling !== 'apple') return;
    const { list } = await store.pending().catch(() => ({ list: [] }));
    for (const receipt of list) await this.deliver(receipt).catch(() => {});
    if (this.hearing) return;
    this.hearing = true;
    store.addListener('bought', ({ receipt }) => this.deliver(receipt).catch(() => {}));
  }

  thanks(coins) {
    this.note('shopNote', '');
    const pack = Object.keys(PACKS).find((id) => PACKS[id].coins === coins) ?? 'medium';
    celebrate({ small: 'Purchase complete', title: `+${coins}`, text: `You have ${this.wallet.coins} coins now. Thank you!`, draw: coinArt(pack), sound: 'coin', kind: 'coins', button: 'Great', then: () => flyCoins(document.querySelector('#packs img'), $('balance'), coins) });
  }

  async finishPayment(paid) {
    history.replaceState(null, '', location.pathname);
    this.openShop(paid === 'no' ? 'The payment was canceled. Nothing was charged.' : 'Checking your payment…');
    if (paid === 'no') return;
    try {
      await this.wallet.open();
      const result = await this.wallet.settle(paid);
      if (result.paid) this.thanks(result.bought);
      else this.note('shopNote', 'The payment isn’t finished yet. Your coins arrive as soon as it is.', true);
    } catch (error) {
      this.note('shopNote', `${error.message} If you paid, your coins are safe and will show up here.`, true);
    }
  }

  build() {
    $('rewardsOpen').onclick = () => { unlockAudio(); play('tap'); this.open(); };
    $('rewardsClose').onclick = () => this.show('home');
    $('bonus').onclick = async () => {
      $('bonus').disabled = true;
      const today = $('week').querySelector('.now');
      try {
        const { added } = await this.wallet.call('bonus');
        if (!added) this.note('rewardsNote', 'You already collected today’s reward.');
        else {
          this.paid(today ?? $('bonus'), added);
          const day = ((this.wallet.streak - 1) % EARN.daily.length) + 1;
          celebrate({ small: `Day ${day} of ${EARN.daily.length}`, title: `+${added}`, text: day === EARN.daily.length ? 'A whole week. Tomorrow it starts again.' : `Tomorrow: ${EARN.daily[day]} coins.`, draw: coinArt(day > 5 ? 'large' : day > 2 ? 'medium' : 'small'), sound: 'mega', button: 'Collect' });
        }
      } catch (error) {
        this.note('rewardsNote', error.message, true);
        this.render();
      }
    };
    $('earnList').replaceChildren(...[
      ['Tag a real player', EARN.tag], ['Tag a bot', EARN.botTag], ['Finish a match', EARN.match], ['Win it', EARN.win], ['Reach a new level', EARN.level],
    ].map(([text, coins]) => make('li', {}, make('span', { textContent: text }), make('b', { textContent: `+${coins}` }), make('i', { className: 'coin' }))), make('li', { className: 'fine', textContent: `Up to ${LIMITS.play} coins a day from matches: ${LIMITS.room} of them in private rooms and duels, ${LIMITS.bot} against bots. The same opponent counts ${LIMITS.perFoe} times a day. Daily rewards, challenges and levels come on top. Things you buy change how you play and look, not how strong you are.` }));
    const base = PACKS.small.coins / PACKS.small.cents;
    $('packs').replaceChildren(...Object.entries(PACKS).map(([id, pack]) => {
      const extra = Math.round((pack.coins / pack.cents / base - 1) * 100);
      const button = make('button', { type: 'button' }, make('img', { src: art(id), alt: '', width: 320, height: 260 }), make('b', { textContent: pack.coins.toLocaleString('en-US') }), make('span', { textContent: pack.name }), make('strong'));
      if (extra > 0) button.append(make('em', { textContent: `${extra}% more` }));
      button.dataset.id = id;
      button.onclick = () => this.buy(id);
      return button;
    }));
    $('adult').onchange = () => this.renderShop();
    $('purse').onclick = () => { unlockAudio(); play('tap'); this.openShop(); };
    $('shopClose').onclick = () => this.show('home');
    $('shopArmory').onclick = () => this.armory.open('home', 'players');
    $('shopRewards').onclick = () => this.open();
    $('shopHistory').onclick = () => this.account.open('history');
    setInterval(() => { if (document.body.dataset.screen === 'rewards') this.render(); }, 30000);
  }
}
