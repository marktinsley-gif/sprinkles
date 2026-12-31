// The computer shops. They follow the same thinking as the balance simulator's players:
// weigh up every customer by how likely the bag is to give what is missing.
import { RULES, STAFF, EVENTS, FILLINGS, GLAZES, TOPPINGS, INGREDIENTS, WILDS, TOOLS, PAIRS } from './rules.js';
import { CUSTOMERS } from './customers.js';
import { random, kind, isWild, isIngredient, isEvent, eventOf, pointsOf, orderOf, plan, payFor, couldBe, custsFor, serve as doServe, saved, works, buy, priceOf, removeOne, payStaff, daysOf } from './engine.js';

// Trained by the simulator (bot-10day-merge.json).
const MIND = {
  nerve: 2.718, coinEarly: 0.842, coinLate: 0.33,
  want: { ingredient: 1.182, shelf: 1.268, tray: 0.629, comein: 0.412, equipment: 3.497, special: 10.1, point: 0.432, wild: 1.386, taster: 2.465, scraper: 0.779, tidier: 1.468, greeter: 4.82, worrier: 6, improviser: 6 },
  again: 0.462, stopShoppingDays: 2,
};
const TYPE = { f: FILLINGS, g: GLAZES, t: TOPPINGS };
const coinWorth = (s) => (s.day >= daysOf(s) - 1 ? 1 / RULES.coinsPerPoint : MIND.coinEarly + (MIND.coinLate - MIND.coinEarly) * s.day / Math.max(1, daysOf(s) - 2));
const worth = (s, p, o) => { const [c, v] = payFor(p, o); return c * coinWorth(s) + v; };
function inBag(p) {
  const n = Object.fromEntries(INGREDIENTS.map((x) => [x, 0]));
  for (const t of p.bag) if (isWild(t)) for (const x of TYPE[kind(t)]) n[x]++; else if (t in n) n[t]++;
  return n;
}
/** How promising is this shelf and these doughnuts? */
function outlook(s, p, shelf = p.shelf, dough = p.dough, n = inBag(p)) {
  const size = Math.max(1, p.bag.length), street = s.queue.filter((c) => !s.taken.includes(c)), custs = [...street, ...p.reserved];
  const sh = shelf.slice(), dg = dough.slice(), used = new Set(); let total = 0, weight = 1;
  for (let k = 0; k < 3; k++) {
    let best = null;
    custs.forEach((c, i) => {
      if (used.has(i)) return;
      const o = orderOf(c), m = plan(p, o, sh, dg); if (!m) return;
      let q = 1; for (const x of m.missing) q *= 1 - (1 - n[x] / size) ** (4 / Math.sqrt(m.missing.length));
      const v = worth(s, p, o) * q * (i >= street.length ? 1 : 0.9);
      if (v > (best?.v ?? 0)) best = { v, i, m };
    });
    if (!best) break;
    used.add(best.i); total += weight * best.v; weight *= 0.6;
    for (const t of best.m.take) removeOne(sh, t);
    if (best.m.dough >= 0) dg.splice(best.m.dough, 1);
  }
  const seen = new Set();
  for (const t of sh) if (isWild(t)) total += 0.8; else if (isIngredient(t)) { total += seen.has(t) ? 0.05 : 0.25; seen.add(t); }
  return total + 0.2 * (p.space - shelf.length) + 0.25 * (p.trays - dough.length);
}

export function reserve(s, p) {
  const n = inBag(p), size = Math.max(1, p.bag.length); let best = null;
  for (const c of s.queue) {
    if (s.taken.includes(c)) continue;
    const o = orderOf(c), m = plan(p, o); let q = 1;
    for (const x of m ? m.missing : o) q *= 1 - (1 - n[x] / size) ** 5;
    const v = worth(s, p, o) * q; if (!best || v > best.v) best = { v, c };
  }
  return best.c;
}
function tokenWorth(s, p, t, n, base) {
  if (pointsOf(t)) return -2; if (isWild(t)) return 2.5; if (TOOLS.includes(t)) return 0.6;
  if (t === 'comein') return 1.5; if (t === 'shelf') return 1.2; if (t === 'tray') return 0.4;
  return outlook(s, p, [...p.shelf, t], p.dough, n) - base;
}
export function taste(s, p) {
  const n = inBag(p), base = outlook(s, p, p.shelf, p.dough, n), v = p.hand.map((t) => tokenWorth(s, p, t, n, base));
  return v.indexOf(Math.max(...v));
}
/** Full shelf: find the best thing to give up. */
export function makeRoom(s, p) {
  const i = s.players.indexOf(p), t = p.hand[0];
  if (works(p, 'tidier')) {
    const bad = (x) => (pointsOf(x) ? 3 : isWild(x) ? 0 : TOOLS.includes(x) ? 1.5 : p.shelf.filter((y) => y === x).length > 1 ? 1 : 0);
    const go = p.shelf.slice().sort((a, b) => bad(b) - bad(a)).slice(0, 2).filter((x) => bad(x) >= 1);
    if (go.length) { for (const x of go) { removeOne(p.shelf, x); p.bag.push(x); } p.used.push('tidier'); p.shelf.push(t); p.hand = []; return { t: 'staff', i, id: 'tidier' }; }
  }
  const pool = [...p.shelf, t], n = inBag(p); let best = null;
  const attempt = (shelf, dough, thrown, less = 0) => { const v = outlook(s, p, shelf, dough, n) - less; if (!best || v > best.v) best = { v, shelf, dough, thrown }; };
  pool.forEach((x, k) => {
    if (!isIngredient(x) || pool.indexOf(x) !== k) return;
    const rest = pool.filter((_, j) => j !== k);
    attempt(rest, p.dough, [x]);
    const rows = p.dough.length < p.trays ? [...p.dough, []] : p.dough;
    rows.forEach((d, r) => { for (const as of couldBe(d, x)) attempt(rest, rows.map((y, j) => (j === r ? [...y, as] : y)).filter((y) => y.length), []); });
    if (p.dough.length >= p.trays) p.dough.forEach((d, r) => { for (const as of couldBe([], x)) attempt(rest, p.dough.map((y, j) => (j === r ? [as] : y)), d, 0.1); });
  });
  p.shelf = best.shelf; p.dough = best.dough.map((d) => d.slice()); p.hand = [];
  return best.thrown.length ? { t: 'throw', i, tokens: best.thrown } : { t: 'move', i };
}

export function decide(s, p) {
  if (works(p, 'greeter') && s.round >= 1) {
    const n = inBag(p);
    if (s.queue.some((c) => { const o = orderOf(c), m = o.length > 1 && plan(p, o); return m && m.missing.length === 1 && n[m.missing[0]] > 0; })) {
      const c = reserve(s, p); p.used.push('greeter'); p.reserved.push(c); s.queue = s.queue.filter((x) => x !== c);
    }
  }
  if (wantsToClose(s, p)) return 'close';
  return works(p, 'taster') && p.bag.length >= 3 && s.round >= 2 ? 'taste' : 'draw';
}
function wantsToClose(s, p) {
  if (!(p.coinsToday + p.pointsToday) || saved(s, p)) return false;
  const left = s.deck.length, events = s.deck.filter(isEvent).length, need = RULES.endsOnEvent - s.events.length;
  const rate = left ? events / left : 0, flips = 1 + 0.35 * (s.players.filter((q) => q.open).length - 1);
  let risk = need <= 1 ? 1 - (1 - rate) ** flips : need === 2 ? rate * rate * 0.8 * flips : 0.01;
  if (works(p, 'worrier') && need === 1) {
    p.used.push('worrier'); const [second, first] = s.deck.slice(-2);
    if (first && isEvent(first)) return true;
    risk = second && isEvent(second) ? risk * 0.8 : 0.05;
  }
  const loss = Math.min(p.coinsToday * coinWorth(s), p.pointsToday);
  let gain = 0;
  for (const t of new Set(p.bag)) {
    if (!isIngredient(t)) continue; let b = 0;
    for (const c of custsFor(s, p)) { const o = orderOf(c); if (!isWild(t) && !o.includes(t)) continue; const m = plan(p, o, [...p.shelf, t]); if (m && !m.missing.length) b = Math.max(b, worth(s, p, o)); }
    gain += b * p.bag.filter((x) => x === t).length / p.bag.length;
  }
  return risk * loss > (gain + 0.35) * MIND.nerve * (1 - risk * 0.5);
}

export function serve(s, i) {
  const p = s.players[i]; let best = null;
  if (works(p, 'scraper') && p.dough.length && p.shelf.length < p.space) {
    const n = inBag(p); let top = outlook(s, p, p.shelf, p.dough, n) + 0.8, go = null;
    p.dough.forEach((d, r) => d.forEach((x, k) => {
      const dough = p.dough.map((y, j) => (j === r ? y.filter((_, m) => m !== k) : y.slice())).filter((y) => y.length), shelf = [...p.shelf, x], v = outlook(s, p, shelf, dough, n);
      if (v > top) { top = v; go = { dough, shelf }; }
    }));
    if (go) { Object.assign(p, go); p.used.push('scraper'); return { t: 'staff', i, id: 'scraper' }; }
  }
  for (const c of custsFor(s, p)) {
    const o = orderOf(c), m = plan(p, o); if (!m) continue; let swap = -1;
    if (m.missing.length === 1 && works(p, 'improviser')) {
      swap = p.shelf.findIndex((t) => !isWild(t) && kind(t) === kind(m.missing[0]) && !o.includes(t)); if (swap < 0) continue;
    } else if (m.missing.length) continue;
    const v = worth(s, p, o) - (swap >= 0 ? 0.5 : 0); if (v > (best?.v ?? 0)) best = { v, c, swap, into: m.missing[0] };
  }
  if (!best) return null;
  if (best.swap >= 0) { p.shelf[best.swap] = best.into; p.used.push('improviser'); return { t: 'staff', i, id: 'improviser' }; }
  return doServe(s, i, best.c);
}
export const keep = (s, p) => (p.coinsToday * coinWorth(s) > p.pointsToday ? 'coins' : 'points');

export function evening(s, p) {
  const W = MIND.want, bought = [], pay = []; let purse = p.coins;
  if (!p.paid) {
    for (const id of p.staff.slice().sort((a, b) => W[b] - W[a])) if (STAFF[id].wage <= purse) { purse -= STAFF[id].wage; pay.push(id); }
    payStaff(p, pay);
  }
  // Coins don't keep, so whatever is left over goes on points.
  const rest = () => { while (p.coins >= RULES.price.point && buy(p, 'point')) bought.push('point'); return bought; };
  if (s.day >= daysOf(s) - 1 - MIND.stopShoppingDays) return rest();
  const own = (f) => p.own.filter(f).length, left = daysOf(s) - 1 - s.day, d = MIND.again;
  for (let guard = 0; guard < 40; guard++) {
    const has = (t) => own((x) => x === t);
    const list = [
      ['ingredient', RULES.price.ingredient, W.ingredient * 0.93 ** (own((t) => INGREDIENTS.includes(t)) - 12)],
      ['shelf', RULES.price.shelf, W.shelf * d ** (has('shelf') - 1)], ['tray', RULES.price.tray, W.tray * d ** has('tray')], ['comein', RULES.price.comein, W.comein * d ** (has('comein') - 1)],
      ...(TOOLS.some((t) => !has(t)) ? [['equipment', RULES.price.equipment, W.equipment * d ** own((t) => TOOLS.includes(t))]] : []),
      ['special', RULES.price.special, W.special * 2 * left / 4 * d ** p.specials.length], ['point', RULES.price.point, W.point], ['wild', RULES.price.wild, 3 * W.wild * 0.85 ** own(isWild)],
      ...Object.keys(STAFF).filter((id) => !p.staff.includes(id)).map((id) => [id, STAFF[id].hire, W[id] * 1.8 * left / 4 * 0.8 ** p.staff.length]),
    ];
    let best = null;
    for (const o of list) { const v = o[2] / o[1] * (0.85 + 0.3 * random(s)); if (o[1] <= p.coins && v > (best?.v ?? 0.12)) best = { v, o }; }
    if (!best) break;
    const item = choose(s, p, best.o[0]); if (!buy(p, item)) break;
    bought.push(item);
  }
  return rest();
}
const demand = (x) => CUSTOMERS.filter((c) => c.o.includes(x)).length;
function choose(s, p, what) {
  const any = (a) => a[Math.floor(random(s) * a.length)];
  if (what === 'ingredient') {
    const score = (x) => { let v = demand(x); for (const q of p.specials) if (q.includes(x)) v *= 1.5; return v / (p.own.filter((t) => t === x || (isWild(t) && kind(t) === kind(x))).length + 0.5) * (0.8 + 0.4 * random(s)); };
    return INGREDIENTS.map((x) => [score(x), x]).sort((a, b) => b[0] - a[0])[0][1];
  }
  if (what === 'wild') return WILDS.map((w) => [p.own.filter((t) => t === w).length + random(s) * 0.5, w]).sort((a, b) => a[0] - b[0])[0][1];
  if (what === 'equipment') return any(TOOLS.filter((t) => !p.own.includes(t)));
  if (what === 'special') return [any(PAIRS), any(PAIRS), any(PAIRS)].filter((q) => !p.specials.some((x) => x.join() === q.join())).sort((a, b) => count(b) - count(a))[0] ?? any(PAIRS);
  return what;
}
const count = (q) => CUSTOMERS.filter((c) => q.every((x) => c.o.includes(x))).length;
