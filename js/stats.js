// The story of a finished game: who won, what each shop got up to, and a silly award for everyone.
import { daysOf } from './engine.js';
import { CUSTOMER } from './customers.js';
import { called, nameOf } from './art.js';

const most = (list) => { const n = {}; let top = null; for (const x of list) { n[x] = (n[x] ?? 0) + 1; if (!top || n[x] > n[top]) top = x; } return top === null ? null : { what: top, n: n[top] }; };
export const times = (n) => (n === 0 ? 'never' : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
export const doughnutName = (o) => o.map((t, i) => { const n = nameOf(t).replace(' glaze', '').toLowerCase(); return i ? n : n[0].toUpperCase() + n.slice(1); }).join(', ').replace(/, ([^,]*)$/, ' and $1');

function shopStats(p) {
  const h = p.history, t = p.tale, how = (w) => h.filter((d) => d.how === w).length;
  const best = h.reduce((b, d, i) => (!b || d.points > b.points || (d.points === b.points && d.coins > b.coins) ? { ...d, day: i + 1 } : b), null);
  // Older saved games kept no list of customers, so those lines are left out.
  const fav = t && most(t.sold.map((c) => CUSTOMER[c].o.join('-'))), regular = t && most(t.sold);
  return { served: h.reduce((n, d) => n + d.served, 0), caught: how('caught'), saved: how('saved'), best, fav: fav && { o: fav.what.split('-'), n: fav.n }, regular, binned: t?.binned ?? 0, trouble: t?.trouble ?? null, lost: t?.lostPoints ?? 0 };
}
// In order: the rarer and sillier ones are given out first. [the number that decides it, the least that counts, title, why]
const AWARDS = [
  [(x) => x.caught, 2, () => 'The Golden Smoke Alarm', (x) => `caught open ${times(x.caught)}`],
  [(x) => x.saved, 2, () => 'Suspiciously Well Prepared', (x) => `saved by equipment ${times(x.saved)}`],
  [(x) => (x.caught ? 0 : 1), 1, () => 'Home in Time for Tea', () => 'never once caught open'],
  [(x) => x.regular?.n ?? 0, 4, (x) => `${CUSTOMER[x.regular.what].n}’s Favourite`, (x) => `served them ${times(x.regular.n)}`],
  [(x) => x.binned, 4, () => 'Friend of the Bin', (x) => `threw away ${x.binned} ingredients`],
  [(x) => x.lost, 8, () => 'The Ones That Got Away', (x) => `lost ${x.lost} points in the chaos`],
  [(x) => x.served, 1, () => 'Rushed Off Their Feet', (x) => `served ${x.served} customers`],
  [(x) => x.trouble ?? 0, 1, () => 'This Is Fine', (x) => `stayed open through ${x.trouble} disasters`],
];
const SPARE = [[(x) => x.best?.points ?? 0, 1, () => 'One Very Good Day', (x) => `made ${x.best.points} points on day ${x.best.day}`]];
/** Everything the last page and the picture need. Rows run from first place to last; you is player 0. */
export function results(s) {
  const rows = s.result.map((r) => { const p = s.players[r.i]; return { i: r.i, name: called(p), shop: p.who ? p.name : '', total: r.total, won: s.winners.includes(r.i), ...shopStats(p) }; }).sort((a, b) => b.total - a.total);
  for (const r of rows) r.place = 1 + rows.filter((x) => x.total > r.total).length;
  for (const [score, least, title, why] of AWARDS) {
    const top = Math.max(...rows.map(score)), r = rows.find((x) => !x.title && score(x) === top);
    if (r && top >= least) Object.assign(r, { title: title(r), why: why(r) });
  }
  // Anyone left over gets the next title still going that is true of them.
  const given = (t) => rows.some((r) => r.title === t);
  for (const r of rows) if (!r.title) { const a = [...AWARDS.slice(1), ...SPARE].find(([score, least, title]) => score(r) >= least && !given(title(r))); if (a) Object.assign(r, { title: a[2](r), why: a[3](r) }); else Object.assign(r, { title: 'Still Standing', why: `served ${r.served} customer${r.served === 1 ? '' : 's'}` }); }
  const won = rows.filter((r) => r.won).map((r) => r.name), list = won.join(', ').replace(/, ([^,]*)$/, ' and $1');
  return { rows, days: daysOf(s), headline: won.length > 1 ? `${list} tie!` : `${list} wins!` };
}
