import { EARN, LIMITS, OUTFITS, RETIRED, TASKS, dayOf, levelOf, owns, periodOf, tasksOf } from './public/js/rules.js';

const DAY = 864e5;
const KINDS = ['daily', 'weekly'];
const short = { daily: 'd', weekly: 'w' };

/* Challenge counters. maps and days are lists of different things, the rest are numbers. */
const fresh = (period) => ({ period, count: {}, got: [] });
const amount = (value) => (Array.isArray(value) ? value.length : value ?? 0);
export const taskHave = (w, kind, id) => amount(w.tasks[short[kind]]?.count[TASKS[kind][id].count]);
export const taskGot = (w, kind, id) => !!w.tasks[short[kind]]?.got.includes(id);

/* Starts a new day or week. Challenges that were done but not collected are paid now, so nothing is lost. */
function roll(w, pay, now) {
  let changed = false;
  for (const kind of KINDS) {
    const box = w.tasks[short[kind]];
    const period = periodOf(kind, now);
    if (box?.period === period) continue;
    changed = true;
    if (box) {
      for (const id of tasksOf(kind, box.period)) {
        const task = TASKS[kind][id];
        if (box.got.includes(id) || amount(box.count[task.count]) < task.goal) continue;
        pay({ id: `task:${w.id}:${kind}:${box.period}:${id}`, kind: 'task', coins: task.coins, note: task.text });
        w.notices.push({ t: 'task', text: task.text, coins: task.coins });
      }
    }
    w.tasks[short[kind]] = fresh(period);
  }
  if (w.play.day !== dayOf(now)) {
    changed = true;
    w.play = { day: dayOf(now), all: 0, room: 0, bot: 0, xp: 0, foes: {} };
    w.earned = 0;
    w.earned_day = dayOf(now);
  }
  return changed;
}

export function freshen(w, pay, now) {
  let changed = !w.player || w.paid_level === null;
  w.paid_level ??= levelOf(w.xp);
  for (const [id, coins] of Object.entries(RETIRED)) {
    const item = `outfit:${id}`;
    if (!w.owned.includes(item)) continue;
    w.owned = w.owned.filter((o) => o !== item);
    pay({ id: `retired:${w.id}:${id}`, kind: 'retired', coins, note: id });
    w.notices.push({ t: 'retired', id, coins });
    changed = true;
  }
  if (w.outfit && !(Object.hasOwn(OUTFITS, w.outfit) && owns(w.owned, 'outfit', w.outfit))) {
    w.outfit = null;
    changed = true;
  }
  return roll(w, pay, now) || changed;
}

function addXp(w, pay, xp) {
  const extra = Math.max(0, Math.min(xp, LIMITS.xp - w.play.xp));
  w.play.xp += extra;
  w.xp += extra;
  let levels = 0;
  while (w.paid_level < levelOf(w.xp)) {
    w.paid_level += 1;
    levels += 1;
    pay({ id: `level:${w.id}:${w.paid_level}`, kind: 'level', coins: EARN.level, note: String(w.paid_level) });
  }
  return { xp: extra, levels };
}

/* Coins for playing. pool says where they come from: a public game with people, a private room, or only bots. */
function earn(w, pay, coins, pool, match) {
  const { play } = w;
  const extra = Math.max(0, Math.min(coins, LIMITS.play - play.all, pool === 'all' ? Infinity : LIMITS[pool] - play[pool]));
  if (!extra) return 0;
  play.all += extra;
  if (pool !== 'all') play[pool] += extra;
  w.earned = play.all;
  pay({ id: `match:${w.id}:${match}`, kind: 'match', coins: extra, sum: true });
  return extra;
}

function count(w, name, n) {
  if (!n) return;
  for (const box of [w.tasks.d, w.tasks.w]) {
    if (Array.isArray(n)) box.count[name] = [...new Set([...(box.count[name] ?? []), ...n])].slice(0, 40);
    else box.count[name] = (box.count[name] ?? 0) + n;
  }
}
const tally = (w, name, n = 0) => { if (n) w.stats[name] = (w.stats[name] ?? 0) + n; };
const doneTasks = (w) => KINDS.flatMap((kind) => tasksOf(kind, w.tasks[short[kind]].period).filter((id) => !taskGot(w, kind, id) && taskHave(w, kind, id) >= TASKS[kind][id].goal).map((id) => `${kind}:${id}`));

/* Everything that happens in a match comes through here, and only the game server can send it. */
export function playEvent(w, pay, event, now) {
  freshen(w, pay, now);
  const before = doneTasks(w);
  const pool = event.room ? 'room' : 'all';
  const out = { add: 0, xp: 0, levels: 0, lines: [] };
  if (event.t === 'tag') {
    let coins = event.bot ? EARN.botTag : EARN.tag;
    if (!event.bot) {
      const known = w.play.foes[event.foe] ?? 0;
      if (event.idle || !event.foe || event.foe === w.id || known >= LIMITS.perFoe) coins = 0;
      else if (known || Object.keys(w.play.foes).length < 300) w.play.foes[event.foe] = known + 1;
      event.paid = coins > 0;
    }
    out.add = earn(w, pay, coins, event.bot ? 'bot' : pool, event.match);
    Object.assign(out, addXp(w, pay, coins ? event.xp : 0));
    if (event.bot) count(w, 'bots', 1);
    else if (event.paid) count(w, 'real', 1);
    if (event.bot || event.paid) {
      count(w, 'tags', 1);
      count(w, event.kind, 1);
    }
    tally(w, event.bot ? 'bots' : 'real', 1);
  } else {
    const { stats } = event;
    for (const name of ['tags', 'outs', 'shots', 'hits', 'heads', 'bombs', 'damage']) tally(w, name, stats?.[name]);
    if (stats) w.stats.best = Math.max(w.stats.best ?? 0, stats.best ?? 0);
    if (!event.left) {
      tally(w, event.duel ? 'duels' : 'matches', 1);
      if (event.win) tally(w, event.duel ? 'duelWins' : 'wins', 1);
    }
    if (event.fair && !event.left) {
      const from = event.real ? pool : 'bot';
      for (const [name, coins] of [['match', EARN.match], ...(event.win ? [['win', EARN.win]] : [])]) {
        const got = earn(w, pay, coins, from, event.match);
        out.add += got;
        out.lines.push({ name, coins: got });
      }
      Object.assign(out, addXp(w, pay, event.xp));
      count(w, 'matches', 1);
      if (event.win) count(w, 'wins', 1);
      if (event.map) count(w, 'maps', [event.map]);
      count(w, 'days', [dayOf(now)]);
      count(w, 'heads', stats?.heads);
      count(w, 'pickups', Math.min(LIMITS.pickups, event.pickups ?? 0));
    }
  }
  out.done = doneTasks(w).filter((id) => !before.includes(id));
  out.full = w.play.all >= LIMITS.play || (pool === 'room' && w.play.room >= LIMITS.room);
  return out;
}

export function claimDaily(w, pay, now) {
  freshen(w, pay, now);
  const day = dayOf(now);
  if (w.bonus_day === day) return { added: 0 };
  w.streak = w.bonus_day === dayOf(now - DAY) ? w.streak + 1 : 1;
  w.bonus_day = day;
  const coins = EARN.daily[(w.streak - 1) % EARN.daily.length];
  pay({ id: `day:${w.id}:${day}`, kind: 'day', coins, note: String(((w.streak - 1) % EARN.daily.length) + 1) });
  return { added: coins };
}

export function claimTask(w, pay, kind, id, now) {
  freshen(w, pay, now);
  if (!KINDS.includes(kind) || !tasksOf(kind, periodOf(kind, now)).includes(id)) return { added: 0, missing: true };
  const task = TASKS[kind][id];
  if (taskGot(w, kind, id) || taskHave(w, kind, id) < task.goal) return { added: 0 };
  const box = w.tasks[short[kind]];
  box.got.push(id);
  pay({ id: `task:${w.id}:${kind}:${box.period}:${id}`, kind: 'task', coins: task.coins, note: task.text });
  return { added: task.coins, text: task.text };
}

/* What the reward screen needs to know. */
export function rewardsOf(w, now) {
  const run = w.bonus_day && w.bonus_day >= dayOf(now - DAY) ? w.streak : 0;
  return {
    streak: run, bonusReady: w.bonus_day !== dayOf(now), leftToday: Math.max(0, LIMITS.play - (w.play.day === dayOf(now) ? w.play.all : 0)),
    tasks: Object.fromEntries(KINDS.map((kind) => [kind, tasksOf(kind, periodOf(kind, now)).map((id) => ({ id, have: Math.min(TASKS[kind][id].goal, w.tasks[short[kind]]?.period === periodOf(kind, now) ? taskHave(w, kind, id) : 0), got: w.tasks[short[kind]]?.period === periodOf(kind, now) && taskGot(w, kind, id) }))])),
  };
}
