// The game itself. No screen code here.
// The state is plain JSON. `step(s)` does one small automatic thing and returns what happened
// (for the screen to show), or null when it is waiting for people: then `s.waits` says who and for what,
// and `act(s, player, action)` answers. Several people can be asked at once.
import { RULES, STAFF, EVENTS, FILLINGS, GLAZES, TOPPINGS, INGREDIENTS, WILDS, TOOLS, PAIRS } from './rules.js';
import { CUSTOMERS, CUSTOMER } from './customers.js';
import * as bot from './bots.js';

export const VERSION = 2;

// ---- small helpers ----
export function random(s) { // mulberry32, its state kept in the game so a saved game carries on the same
  s.seed = (s.seed + 0x6D2B79F5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (s, a) => Math.floor(random(s) * a.length);
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const removeOne = (a, x) => { const i = a.indexOf(x); if (i < 0) return false; a.splice(i, 1); return true; };

export const kind = (t) => (FILLINGS.includes(t) || t === 'wildf' ? 'f' : GLAZES.includes(t) || t === 'wildg' ? 'g' : TOPPINGS.includes(t) || t === 'wildt' ? 't' : null);
export const isWild = (t) => WILDS.includes(t);
export const isIngredient = (t) => kind(t) !== null;
export const pointsOf = (t) => (/^p\d+$/.test(t) ? +t.slice(1) : 0);
export const bagPoints = (p) => p.own.reduce((n, t) => n + pointsOf(t), 0);
export const isEvent = (card) => card.startsWith('!');
export const eventOf = (card) => ({ id: card.slice(1, -1), copy: +card.slice(-1) });
export const orderOf = (card) => CUSTOMER[card].o;

/** Can this ingredient join this doughnut? One of each type, and sugar never meets a glaze. */
export function fits(dough, t) {
  if (!isIngredient(t) || dough.some((x) => kind(x) === kind(t))) return false;
  if (t === 'sugar' && dough.some((x) => kind(x) === 'g')) return false;
  if (kind(t) === 'g' && dough.includes('sugar')) return false;
  return true;
}
/** What this token could be on this doughnut: itself, or for a wild, any of its type that fits. */
export const couldBe = (dough, t) => (isWild(t) ? INGREDIENTS.filter((x) => kind(x) === kind(t)) : [t]).filter((x) => fits(dough, x));
const covers = (t, order) => (isWild(t) ? order.some((x) => kind(x) === kind(t)) : order.includes(t));

/** The best way for player p to make an order: { missing, dough (index or -1), take (shelf tokens) }, or null with no space. */
export function plan(p, order, shelf = p.shelf, doughs = p.dough) {
  let best = null;
  const attempt = (d, i) => {
    const left = shelf.slice(), take = [], missing = [];
    for (const x of order) {
      if (d.some((t) => t === x || (isWild(t) && kind(t) === kind(x)))) continue;
      const real = left.includes(x) ? x : 'wild' + kind(x);
      if (removeOne(left, real)) take.push(real); else missing.push(x);
    }
    const better = !best || missing.length < best.missing.length || (missing.length === best.missing.length && take.length < best.take.length);
    if (better) best = { missing, dough: i, take };
  };
  doughs.forEach((d, i) => { if (d.every((t) => covers(t, order))) attempt(d, i); });
  if (doughs.length < p.trays) attempt([], -1);
  return best;
}
/** Everything for this order is on the shelf, but every tray is full, so there is nowhere to make it. */
export const needsTray = (p, order) => p.dough.length >= p.trays && plan(p, order)?.missing.length !== 0 && plan({ ...p, trays: p.dough.length + 1 }, order, p.shelf, p.dough).missing.length === 0;
export function payFor(p, order) {
  let [coins, points] = RULES.pay[order.length];
  for (const [a, b] of p.specials) if (order.includes(a) && order.includes(b)) { coins += RULES.special[0]; points += RULES.special[1]; }
  return [coins, points];
}
/** Customers player p may serve: the street plus their own reserved ones. */
export const custsFor = (s, p) => [...s.queue.filter((c) => !s.taken.includes(c) && !p.servedNow.includes(c)), ...p.reserved];
export const servable = (s, p) => custsFor(s, p).filter((c) => plan(p, orderOf(c))?.missing.length === 0);
export const works = (p, id) => p.staff.includes(id) && !p.strike.includes(id) && !p.used.includes(id);
/** Which of today's events (by id) this player's shelf protects them from. */
export const coveredBy = (s, p) => [...new Set(s.events.map((e) => eventOf(e).id))].filter((id) => p.shelf.includes(EVENTS[id].tool));
export const saved = (s, p) => s.events.some((e) => p.shelf.includes(EVENTS[eventOf(e).id].tool));

/** Would Winston or Priya let this player serve somebody? */
export function staffCouldHelp(s, p) {
  if (works(p, 'scraper') && p.shelf.length < p.space) {
    for (let i = 0; i < p.dough.length; i++) for (let j = 0; j < p.dough[i].length; j++) {
      const d = p.dough.map((x) => x.slice()), [t] = d[i].splice(j, 1);
      if (custsFor(s, p).some((c) => plan(p, orderOf(c), [...p.shelf, t], d.filter((x) => x.length))?.missing.length === 0)) return true;
    }
  }
  if (works(p, 'improviser')) {
    for (const c of custsFor(s, p)) {
      const m = plan(p, orderOf(c));
      if (m?.missing.length === 1 && p.shelf.some((t) => !isWild(t) && kind(t) === kind(m.missing[0]))) return true;
    }
  }
  return false;
}

// ---- setting up ----
/** How many days this game lasts. Games saved before there was a choice were ten days. */
export const daysOf = (s) => s.days ?? 10;
/** What each shop has been up to, for the last page: customers served, ingredients binned, disasters lived through, takings lost. */
const taleOf = (p) => (p.tale ??= { sold: [], binned: 0, trouble: 0, lostCoins: 0, lostPoints: 0 });
export function newGame({ names, people = [], humans = [true], days = RULES.days, seed = Date.now() | 0 }) {
  const s = {
    version: VERSION, seed, days, day: 0, phase: 'dawn', waits: {}, round: 0, turn: [], queue: [], deck: [], events: [], taken: [],
    players: names.map((name, i) => ({
      name, who: people[i] ?? '', human: !!humans[i], own: RULES.startBag.slice(), coins: 0, staff: [], strike: [], specials: [], history: [],
      bag: [], shelf: [], dough: [], reserved: [], used: [], hand: [], servedNow: [],
    })),
  };
  return s;
}
const allCards = (s) => [...CUSTOMERS.map((c) => c.id), ...Object.entries(EVENTS).flatMap(([e, { jokes }]) => shuffle(s, jokes.map((_, k) => `!${e}${k}`)).slice(0, s.players.length === 2 ? RULES.copiesForTwo : RULES.copiesPerEvent))];

/** Every day starts from nothing: coins not spent in the evening are gone. */
function startDay(s) {
  s.deck = shuffle(s, allCards(s)); s.events = []; s.queue = []; s.arrived = []; s.taken = []; s.round = 0; s.anyServed = false;
  const aside = [];
  while (s.queue.length < RULES.queue) { const c = s.deck.pop(); (isEvent(c) ? aside : s.queue).push(c); }
  s.deck.push(...aside); shuffle(s, s.deck);
  for (const p of s.players) {
    Object.assign(p, {
      open: true, how: '', coins: 0, bag: p.own.slice(), shelf: [], dough: [], reserved: [], used: [], hand: [], servedNow: [], choice: null,
      space: RULES.shelf, trays: RULES.trays, coinsToday: 0, pointsToday: 0, served: 0, morning: RULES.morningDraws, peek: null,
    });
  }
}

// ---- drawing and placing ----
const drawOne = (s, p) => p.bag.splice(pick(s, p.bag), 1)[0];
const order = (s) => { const n = s.players.length, a = (s.day + s.round) % n; return s.players.map((_, i) => (a + i) % n); };

function drawAll(s, who) {
  const draws = {};
  for (const i of who) {
    const p = s.players[i], n = p.choice === 'taste' ? Math.min(3, p.bag.length) : 1;
    if (p.choice === 'taste') p.used.push('taster');
    for (let k = 0; k < n && p.bag.length; k++) p.hand.push(drawOne(s, p));
    draws[i] = p.hand.slice();
  }
  s.phase = 'place'; s.drew = who.slice(); s.turn = order(s).filter((i) => who.includes(i));
  return { t: 'draw', draws, morning: s.round === 0 };
}
const wait = (s, player, what) => { s.waits[player] = what; return null; };
const waiting = (s) => Object.keys(s.waits).length > 0;

function placeNext(s) {
  // Everyone places at once, except that customers are reserved in turn order.
  let held = false;
  for (const i of s.turn) {
    if (s.waits[i]) { held = true; continue; }
    if (held && s.players[i].hand.length === 1 && s.players[i].hand[0] === 'comein') continue;
    const e = placeFor(s, i);
    if (e) return e;
    held = true;
  }
  return null;
}
// ---- putting points together ----
const small = (t) => pointsOf(t) > 0 && pointsOf(t) < RULES.biggestPoints;
/** Two points tokens on the shelf (or one just drawn, 'hand') that could be combined; ones that free a space come first.
 *  A token in hand needs a pair that makes one token, since the shelf is full. */
export function pointsPair(p) {
  const at = [...p.shelf.keys(), ...(p.hand.length === 1 ? ['hand'] : [])].filter((k) => small(k === 'hand' ? p.hand[0] : p.shelf[k]));
  let best = null;
  at.forEach((a, x) => at.slice(x + 1).forEach((b) => { const sum = pairSum(p, a, b), v = sum <= RULES.biggestPoints ? 100 + sum : sum; if (b === 'hand' && sum > RULES.biggestPoints) return; if (!best || v > best.v) best = { v, a, b, sum }; }));
  return best;
}
const pairSum = (p, a, b) => [a, b].reduce((n, k) => n + pointsOf(k === 'hand' ? p.hand[0] : p.shelf[k]), 0);
/** 4 and 5 become a 9; 6 and 8 become a 10 and a 4. The bag keeps the new tokens. a is on the shelf, b may be in hand. */
function combine(s, i, a, b) {
  const p = s.players[i], was = [p.shelf[a], b === 'hand' ? p.hand[0] : p.shelf[b]], sum = pairSum(p, a, b), big = Math.min(sum, RULES.biggestPoints), rest = sum - big;
  for (const t of was) removeOne(p.own, t);
  p.own.push('p' + big, ...(rest ? ['p' + rest] : []));
  p.shelf[a] = 'p' + big;
  if (b === 'hand') p.hand = rest ? ['p' + rest] : []; else if (rest) p.shelf[b] = 'p' + rest; else p.shelf.splice(b, 1);
  return { t: 'combine', i, was, now: ['p' + big, ...(rest ? ['p' + rest] : [])] };
}

function placeFor(s, i) {
  const p = s.players[i];
  if (!p.human && p.open) { const q = pointsPair(p); if (q) return combine(s, i, q.a, q.b); } // there is never a reason not to
  if (!p.hand.length || !p.open) { p.hand = []; removeOne(s.turn, i); return { t: 'quiet' }; }
  if (p.hand.length > 1) { // Keith's three
    if (p.human) return wait(s, i, 'taste');
    return keepOne(s, i, bot.taste(s, p));
  }
  const t = p.hand[0];
  if (t === 'shelf' || t === 'tray') {
    if (t === 'shelf') p.space += RULES.extraShelf; else p.trays += 1;
    return drawAgain(s, i, t);
  }
  if (t === 'comein') {
    const free = s.queue.filter((c) => !s.taken.includes(c));
    if (!free.length) return drawAgain(s, i, t);
    if (p.human) return wait(s, i, 'reserve');
    return reserve(s, i, bot.reserve(s, p));
  }
  if (p.shelf.length < p.space) { p.shelf.push(t); p.hand = []; if (s.round && small(t)) p.newPoints = true; return { t: 'shelve', i, token: t }; }
  if (!isIngredient(t) && !p.shelf.some(isIngredient) && !(pointsPair(p)?.sum <= RULES.biggestPoints)) { // nothing may be thrown away
    p.hand = []; p.open = false; p.how = 'full'; return { t: 'full', i };
  }
  if (p.human) return wait(s, i, 'room');
  const e = bot.makeRoom(s, p); taleOf(p).binned += e.tokens?.length ?? 0; return e;
}
function drawAgain(s, i, was) {
  const p = s.players[i]; p.hand = [];
  if (p.bag.length) p.hand.push(drawOne(s, p));
  return { t: 'again', i, was, token: p.hand[0] ?? null };
}
function keepOne(s, i, k) {
  const p = s.players[i], kept = p.hand.splice(k, 1); p.bag.push(...p.hand); p.hand = kept; return { t: 'kept', i, token: kept[0] };
}
function reserve(s, i, card, staff) {
  const p = s.players[i]; s.taken.push(card); p.reserved.push(card);
  const e = { t: 'reserve', i, card };
  if (staff) p.used.push('greeter'); else Object.assign(e, { token: drawAgain(s, i, 'comein').token });
  return e;
}

/** Serve one customer with the tokens the plan names. */
export function serve(s, i, card, m = plan(s.players[i], orderOf(card))) {
  const p = s.players[i];
  for (const t of m.take) removeOne(p.shelf, t);
  if (m.dough >= 0) p.dough.splice(m.dough, 1);
  if (!removeOne(p.reserved, card)) p.servedNow.push(card);
  const [coins, points] = payFor(p, orderOf(card));
  p.coinsToday += coins; p.pointsToday += points; p.served += 1; s.anyServed = true; taleOf(p).sold.push(card);
  return { t: 'serve', i, card, coins, points };
}

// ---- the end of the day ----
export const wagesDue = (p) => p.staff.reduce((n, id) => n + STAFF[id].wage, 0);
function addPoints(p, n) { // as few new tokens as possible. Older ones stay as they are: see combine()
  let total = n;
  while (total > 0) { const v = Math.min(total, RULES.biggestPoints); p.own.push('p' + v); total -= v; }
}
function settle(s) {
  const rows = s.players.map((p, i) => {
    p.coins = p.coinsToday; addPoints(p, p.pointsToday); p.strike = [];
    p.history.push({ served: p.served, coins: p.coinsToday, points: p.pointsToday, how: p.how });
    for (const z of ['shelf', 'dough', 'reserved', 'hand']) p[z] = [];
    p.bag = p.own.slice(); p.paid = !p.staff.length || s.day === daysOf(s) - 1; // no wages on the last day
    return { i, how: p.how, served: p.served, coins: p.coinsToday, points: p.pointsToday };
  });
  s.phase = s.day === daysOf(s) - 1 ? 'finish' : 'evening';
  return { t: 'dusk', rows };
}
export function canBuy(p, item) { return p.coins >= priceOf(item) && !(STAFF[item] && p.staff.includes(item)) && !(Array.isArray(item) && p.specials.some((x) => x.join() === item.join())); }
export function priceOf(item) {
  if (Array.isArray(item)) return RULES.price.special;
  if (STAFF[item]) return STAFF[item].hire;
  if (INGREDIENTS.includes(item)) return RULES.price.ingredient;
  if (WILDS.includes(item)) return RULES.price.wild;
  if (TOOLS.includes(item)) return RULES.price.equipment;
  return RULES.price[item];
}
export function buy(p, item) {
  if (Array.isArray(item) && !PAIRS.some((x) => x.join() === item.join())) return false;
  if (!canBuy(p, item)) return false;
  p.coins -= priceOf(item);
  if (Array.isArray(item)) p.specials.push(item.slice());
  else if (STAFF[item]) p.staff.push(item);
  else if (item === 'point') addPoints(p, 1);
  else p.own.push(item);
  p.bag = p.own.slice();
  return true;
}
/** Pay these staff; the rest strike tomorrow. */
export function payStaff(p, ids) {
  p.strike = p.staff.filter((id) => !ids.includes(id));
  p.coins -= ids.reduce((n, id) => n + STAFF[id].wage, 0); p.paid = true;
}
function finish(s) {
  s.result = s.players.map((p, i) => {
    const swapped = Math.floor(p.coins / RULES.coinsPerPoint), bag = bagPoints(p);
    return { i, bag, coins: p.coins, swapped, total: bag + swapped };
  });
  const top = Math.max(...s.result.map((r) => r.total));
  s.winners = s.result.filter((r) => r.total === top).map((r) => r.i);
  s.phase = 'over';
  return { t: 'over' };
}

// ---- undo ----
// Every choice a person makes can be taken back until something new is revealed: a token, a card, or Sandra's peek.
// Each entry in s.past holds the game before one choice. While nobody else has chosen anything since (full), all of it
// comes back. After that only the player's own shop does, and only if the choice didn't hand the turn on (local).
const OWN = ['shelf', 'dough', 'hand', 'used', 'bag', 'own', 'coins', 'staff', 'strike', 'specials', 'paid', 'tale'];
const lastOf = (s, i) => (s.past ?? []).findLast((x) => x.by === i);
const forget = (s, keep) => { s.past = (s.past ?? []).filter(keep); };
export const canUndo = (s, i) => { const x = lastOf(s, i); return !!x && (x.full || (x.local && !!s.waits[i])); };
function revealed(s, e) {
  if (['draw', 'flip', 'dawn', 'night', 'over'].includes(e.t)) s.past = [];
  else if (e.t === 'again' || (e.t === 'reserve' && 'token' in e) || e.id === 'worrier') { forget(s, (x) => x.by !== e.i && x.local); for (const x of s.past) x.full = false; }
}
/** Player i has just chosen something: nobody else can now rewind the whole game past it. */
function chose(s, i, stayed) {
  for (const x of s.past ?? []) { if (x.by !== i) x.full = false; else if (!stayed) x.local = false; }
  forget(s, (x) => x.full || x.local);
}
function undo(s, i) {
  if (!canUndo(s, i)) throw new Error('Nothing to undo');
  const x = lastOf(s, i), was = JSON.parse(x.was), past = s.past.filter((y) => y !== x);
  if (x.full) { for (const k of Object.keys(s)) delete s[k]; Object.assign(s, was); } else for (const k of OWN) s.players[i][k] = was.players[i][k];
  s.past = past; chose(s, i, true);
  return { t: 'undo', i };
}

// ---- the clockwork ----
export function step(s) { const e = tick(s); if (e) revealed(s, e); return e; }
function tick(s) {
  const open = s.players.map((p, i) => i).filter((i) => s.players[i].open);
  switch (s.phase) {
    case 'dawn': startDay(s); s.phase = 'morning'; return { t: 'dawn' };
    case 'morning': {
      const who = s.players.map((_, i) => i).filter((i) => s.players[i].morning > 0 && s.players[i].bag.length);
      if (!who.length) { s.phase = 'refill'; return { t: 'quiet' }; }
      for (const i of who) s.players[i].morning -= 1;
      return drawAll(s, who);
    }
    case 'place': {
      if (s.turn.length) return placeNext(s);
      s.phase = s.players.some((p) => p.morning > 0) ? 'morning' : s.round === 0 ? 'refill' : 'serve';
      s.turn = order(s).filter((i) => s.drew.includes(i)); // a shop that has just closed because it is full may still serve
      return { t: 'quiet' };
    }
    case 'decide': {
      for (const i of open) if (!s.players[i].bag.length) { const p = s.players[i]; p.open = false; p.how = 'empty'; return { t: 'close', i, why: 'empty' }; }
      for (const i of open) if (s.players[i].human && !s.players[i].choice) wait(s, i, 'decide');
      if (waiting(s)) return null;
      const closing = [], drawing = [];
      for (const i of open) { const p = s.players[i]; if (!p.human) p.choice = bot.decide(s, p); (p.choice === 'close' ? closing : drawing).push(i); }
      for (const i of closing) { s.players[i].open = false; s.players[i].how = 'closed'; }
      s.round += 1; s.anyServed = false; s.taken = [...s.taken];
      for (const p of s.players) p.servedNow = [];
      if (!drawing.length) { s.phase = 'refill'; s.allShut = true; return { t: 'closeMany', who: closing }; }
      s.phase = 'draw'; s.turn = drawing;
      return closing.length ? { t: 'closeMany', who: closing } : { t: 'quiet' };
    }
    case 'draw': s.arrived = []; return drawAll(s, s.turn);
    case 'serve': {
      if (!s.turn.length) { s.phase = 'refill'; return { t: 'quiet' }; }
      const i = s.turn.find((x) => !s.waits[x]), p = s.players[i];
      if (!p) return null;
      if (p.human) {
        if (!p.doneServing && (servable(s, p).length || staffCouldHelp(s, p) || (p.newPoints && pointsPair(p)))) { wait(s, i, 'serve'); return { t: 'quiet' }; }
        p.doneServing = false; p.newPoints = false; removeOne(s.turn, i); return { t: 'quiet' };
      }
      const e = bot.serve(s, i); if (e) return e;
      removeOne(s.turn, i); return { t: 'quiet' };
    }
    case 'refill': {
      const gone = s.queue.filter((c) => s.taken.includes(c) || s.players.some((p) => p.servedNow.includes(c)));
      if (gone.length) { s.queue = s.queue.filter((c) => !gone.includes(c)); s.taken = []; for (const p of s.players) p.servedNow = []; return { t: 'quiet' }; }
      if (s.round > 0 && !s.anyServed && !s.allShut && s.queue.length) { s.anyServed = true; return { t: 'leave', card: s.queue.shift() }; }
      if (!open.length) { s.allShut = false; return settle(s); }
      if (s.queue.length < RULES.queue && s.deck.length) {
        // Setting up for the day (round 0): only customers come out. Any event met on the way is shuffled back in.
        const setup = s.round === 0, at = setup ? s.deck.findLastIndex((x) => !isEvent(x)) : s.deck.length - 1;
        const [c] = s.deck.splice(at, 1); if (setup && at < s.deck.length) shuffle(s, s.deck);
        for (const p of s.players) p.peek = null;
        if (!isEvent(c)) { s.queue.push(c); if (!setup) (s.arrived ??= []).push(c); return { t: 'flip', card: c }; }
        s.events.push(c); for (const i of open) taleOf(s.players[i]).trouble += 1;
        if (s.events.length >= RULES.endsOnEvent) { s.phase = 'caught'; s.turn = open; }
        return { t: 'flip', card: c, nth: s.events.length };
      }
      s.phase = 'decide'; for (const p of s.players) p.choice = null;
      return { t: 'quiet' };
    }
    case 'caught': {
      if (!s.turn.length) return settle(s);
      const i = s.turn.find((x) => !s.waits[x]), p = s.players[i];
      if (!p) return null;
      if (saved(s, p)) { p.how = 'saved'; p.open = false; removeOne(s.turn, i); return { t: 'saved', i }; }
      if (p.human && p.coinsToday && p.pointsToday) { wait(s, i, 'keep'); return { t: 'quiet' }; }
      return keep(s, i, p.human ? 'coins' : bot.keep(s, p));
    }
    case 'evening': {
      s.players.forEach((p, i) => { if (p.human && !p.shopped) wait(s, i, 'evening'); });
      if (waiting(s)) return null;
      const bought = {};
      s.players.forEach((p, i) => { if (!p.human && !p.shopped) bought[i] = bot.evening(s, p); p.shopped = false; });
      s.day += 1; s.phase = 'dawn';
      return { t: 'night', bought };
    }
    case 'finish': return finish(s);
    default: return null;
  }
}
function keep(s, i, what) {
  const p = s.players[i], lost = what === 'coins' ? p.pointsToday : p.coinsToday;
  taleOf(p)[what === 'coins' ? 'lostPoints' : 'lostCoins'] += lost;
  if (what === 'coins') p.pointsToday = 0; else p.coinsToday = 0;
  p.how = 'caught'; p.open = false; removeOne(s.turn, i);
  return { t: 'caught', i, what, lost };
}

/** Answer whatever the game is waiting for. Returns what happened, or throws if it isn't allowed. */
export function act(s, i, a) {
  if (a.do === 'undo') return undo(s, i);
  const { past, ...rest } = s, was = JSON.stringify(rest), before = s.waits[i], e = choose(s, i, a), stayed = s.waits[i] === before;
  chose(s, i, stayed);
  s.past = [...(s.past ?? []), { by: i, full: true, local: stayed && a.do !== 'reserve', was }].slice(-24);
  revealed(s, e); return e;
}
function choose(s, i, a) {
  const p = s.players[i], w = s.waits[i];
  if (!w) throw new Error('Not waiting for you');
  const no = (why) => { throw new Error(why); };
  const freely = w === 'decide' || w === 'serve' || w === 'room';
  switch (a.do) {
    case 'close': if (w !== 'decide') no('Not now'); p.choice = 'close'; delete s.waits[i]; return { t: 'quiet' };
    case 'draw': if (w !== 'decide') no('Not now'); p.choice = 'draw'; delete s.waits[i]; return { t: 'quiet' };
    case 'taster': if (w !== 'decide' || !works(p, 'taster')) no('Keith can’t do that now'); p.choice = 'taste'; delete s.waits[i]; return { t: 'quiet' };
    case 'keepOne': if (w !== 'taste' || !(a.index in p.hand)) no('Not now'); delete s.waits[i]; return keepOne(s, i, a.index);
    case 'reserve': {
      if (!s.queue.includes(a.card) || s.taken.includes(a.card)) no('That customer isn’t free');
      if (w === 'reserve') { delete s.waits[i]; return reserve(s, i, a.card); }
      if (w === 'decide' && works(p, 'greeter')) {
        const e = reserve(s, i, a.card, true); s.queue = s.queue.filter((c) => c !== a.card); s.taken = [];
        return e; // the gap in the queue is filled at the end of the round
      }
      return no('Not now');
    }
    case 'move': { // a shelf token (or the one in hand) onto a doughnut; to = p.dough.length starts a new one
      if (!freely) no('Not now');
      const inHand = a.from === 'hand', t = inHand ? p.hand[0] : p.shelf[a.from];
      if (!t || (inHand && w !== 'room')) no('Nothing there');
      const d = a.to < p.dough.length ? p.dough[a.to] : a.to < p.trays ? [] : no('No room for another doughnut');
      const as = isWild(t) ? a.as : t; // a wild has to be named as it goes on a doughnut, and stays that way for the day
      if (isWild(t) && !(INGREDIENTS.includes(as) && kind(as) === kind(t))) no('Choose what it is first');
      if (!fits(d, as)) no(isIngredient(t) ? 'That doesn’t go on this doughnut' : 'That isn’t an ingredient');
      d.push(as); if (a.to >= p.dough.length) p.dough.push(d);
      if (inHand) p.hand = []; else p.shelf.splice(a.from, 1);
      return roomNow(s, i, w, { t: 'move', i, token: t });
    }
    case 'combine': {
      const [x, y] = a.a === 'hand' ? [a.b, 'hand'] : [a.a, a.b], ok = (k) => (k === 'hand' ? w === 'room' && p.hand.length === 1 && small(p.hand[0]) : small(p.shelf[k]));
      if (!freely || x === y || x === 'hand' || !ok(x) || !ok(y) || (y === 'hand' && pairSum(p, x, y) > RULES.biggestPoints)) no('Those can’t be put together');
      const e = combine(s, i, x, y);
      if (w === 'serve') delete s.waits[i]; // if there is nothing else to do, the day moves on
      return roomNow(s, i, w, e);
    }
    case 'throw': {
      if (w !== 'room') no('You only throw things away when there’s no room');
      if (a.dough !== undefined) { if (!p.dough[a.dough]) no('Nothing there'); const [d] = p.dough.splice(a.dough, 1); taleOf(p).binned += d.length; return { t: 'throw', i, tokens: d }; }
      const t = a.from === 'hand' ? p.hand[0] : p.shelf[a.from];
      if (!isIngredient(t)) no('You never throw away points or equipment');
      if (a.from === 'hand') p.hand = []; else p.shelf.splice(a.from, 1);
      taleOf(p).binned += 1; return roomNow(s, i, w, { t: 'throw', i, tokens: [t] });
    }
    case 'serve': {
      if (w !== 'serve') no('Not now');
      const m = custsFor(s, p).includes(a.card) && plan(p, orderOf(a.card));
      if (!m || m.missing.length) no('You can’t make that yet');
      delete s.waits[i]; return serve(s, i, a.card, m);
    }
    case 'doneServing': if (w !== 'serve') no('Not now'); p.doneServing = true; delete s.waits[i]; return { t: 'quiet' };
    case 'scraper': {
      if (!(w === 'decide' || w === 'serve') || !works(p, 'scraper') || p.shelf.length >= p.space || !p.dough[a.dough]?.[a.index]) no('Winston can’t do that now');
      const [t] = p.dough[a.dough].splice(a.index, 1); if (!p.dough[a.dough].length) p.dough.splice(a.dough, 1);
      p.shelf.push(t); p.used.push('scraper'); return { t: 'staff', i, id: 'scraper' };
    }
    case 'tidier': {
      const idx = [...new Set(a.indexes)].filter((k) => p.shelf[k]);
      if (!freely || !works(p, 'tidier') || !idx.length || idx.length > 2) no('Agnes can’t do that now');
      const back = idx.map((k) => p.shelf[k]); p.shelf = p.shelf.filter((_, k) => !idx.includes(k)); p.bag.push(...back); p.used.push('tidier');
      return roomNow(s, i, w, { t: 'staff', i, id: 'tidier' });
    }
    case 'worrier': {
      if (w !== 'decide' || !works(p, 'worrier')) no('Sandra can’t do that now');
      p.used.push('worrier'); p.peek = s.deck.slice(-2).reverse(); return { t: 'staff', i, id: 'worrier' };
    }
    case 'improviser': {
      const t = p.shelf[a.from];
      if (!(w === 'decide' || w === 'serve') || !works(p, 'improviser') || !t || isWild(t) || !INGREDIENTS.includes(a.into) || kind(t) !== kind(a.into)) no('Priya can’t do that now');
      p.shelf[a.from] = a.into; p.used.push('improviser'); return { t: 'staff', i, id: 'improviser' }; // your own token comes back in the evening
    }
    case 'keep': if (w !== 'keep' || !['coins', 'points'].includes(a.what)) no('Not now'); delete s.waits[i]; return keep(s, i, a.what);
    case 'pay': {
      if (w !== 'evening' || p.paid) no('Not now');
      if (!a.staff.every((id) => p.staff.includes(id))) no('They don’t work here');
      if (a.staff.reduce((n, id) => n + STAFF[id].wage, 0) > p.coins) no('Not enough coins');
      payStaff(p, a.staff); return { t: 'quiet' };
    }
    case 'buy': {
      if (w !== 'evening' || !p.paid || !buy(p, a.item)) no('You can’t buy that');
      return { t: 'quiet' };
    }
    case 'sleep': if (w !== 'evening' || !p.paid) no('Pay your staff first'); p.shopped = true; delete s.waits[i]; return { t: 'quiet' };
    default: return no('Unknown move');
  }
}
// After making room, put the drawn token on the shelf by itself and carry on.
function roomNow(s, i, w, e) {
  const p = s.players[i];
  if (w !== 'room') return e;
  if (p.hand.length && p.shelf.length < p.space) { p.shelf.push(p.hand[0]); p.hand = []; }
  if (!p.hand.length) delete s.waits[i];
  return e;
}
/** Hand a seat to the computer, or back to its person. The game carries on from wherever it is. */
export function setHuman(s, i, human) { const p = s.players[i]; if (p.human === human) return; p.human = human; s.past = []; if (!human) { delete s.waits[i]; p.choice = null; } }

const SWAPPED = { captain: 'gregor', jen: 'emma', gareth: 'catherine', spike: 'alyx' }; // customers replaced by somebody with the same order
export const swapCustomers = (s) => s && JSON.parse(JSON.stringify(s), (k, v) => (typeof v === 'string' && Object.hasOwn(SWAPPED, v) ? SWAPPED[v] : k === 'was' ? Object.entries(SWAPPED).reduce((t, [a, b]) => t.replaceAll(`"${a}"`, `"${b}"`), v) : v));
/** Brings a game saved by the first version up to date, or returns null if it can't be carried on. */
export function restore(old) {
  const s = swapCustomers(old);
  if (s?.version === 1) { s.waits = s.wait ? { [s.wait.player]: s.wait.what } : {}; delete s.wait; s.version = VERSION; }
  return s?.version === VERSION && s.phase !== 'over' ? s : null;
}

/** The game as one player may see it: no deck order, nobody else's bag or plans. */
export function viewFor(s, you) {
  const { past, ...rest } = s, v = structuredClone(rest); delete v.seed; delete v.waits;
  v.you = you; v.wait = s.waits[you] ? { player: you, what: s.waits[you] } : null;
  v.waitingOn = Object.keys(s.waits).map(Number).filter((i) => i !== you);
  v.deck.sort();
  v.players.forEach((p, i) => { if (i === you) { p.canUndo = canUndo(s, i); return; } for (const k of ['peek', 'choice', 'coins']) delete p[k]; p.bag = []; if (s.phase !== 'over') p.own = []; });
  if (s.phase === 'over') v.players.forEach((p, i) => { p.coins = s.players[i].coins; });
  return v;
}
export { PAIRS };
