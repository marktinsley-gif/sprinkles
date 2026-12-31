// The evening: how the day went, wages, then the shop.
import { EVENTS, RULES, STAFF, INGREDIENTS, FILLINGS, GLAZES, TOPPINGS, WILDS, TOOLS, PAIRS } from './rules.js';
import { esc, tok, coin, star, nameOf, bagBtn, undoBtn } from './art.js';
import * as G from './engine.js';

let rows = null, unpaid = new Set(), pair = [];
export function eveningReset(r) { rows = r; unpaid = new Set(); pair = []; }
const HOW = { closed: 'closed in time', empty: 'emptied the bag', full: 'ran out of room', saved: 'saved by equipment', caught: 'caught open' };
const own = (p, t) => p.own.filter((x) => x === t).length;

/** Why two ingredients can't be a special: nobody could order a doughnut with both. */
const neverTogether = (two) => [[FILLINGS, 'fillings'], [GLAZES, 'glazes'], [TOPPINGS, 'toppings']].filter(([list]) => two.every((t) => list.includes(t))).map(([, name]) => `A doughnut can’t have two ${name}`)[0] ?? 'Sugar never goes with a glaze';

export function eveningHtml(s) {
  const p = s.players[0], today = rows ?? s.players.map((x, i) => ({ i, ...x.history.at(-1) })), wages = p.staff.filter((id) => !unpaid.has(id)).reduce((n, id) => n + STAFF[id].wage, 0);
  const good = (t, price, event) => `<button class="good" data-buy="${t}" ${G.canBuy(p, t) ? '' : 'disabled'}>${tok(t)}<span>${nameOf(t)}</span>${price === true ? coin(G.priceOf(t)) : ''}${event ? `<span class="covers"><img src="img/e/${event[0]}.webp" alt="">covers ${event[1].name}</span>` : ''}${own(p, t) ? `<small>have ${own(p, t)}</small>` : ''}</button>`;
  const each = (n) => `<small>${coin(n)} each</small>`;
  const q = pair.length === 2 ? PAIRS.find((x) => pair.every((y) => x.includes(y))) : null;
  const results = `<section><table><thead><tr><th>Shop</th><th>Served</th><th>Coins</th><th>Points</th></tr></thead><tbody>${today.map((r) => `<tr><td>${s.players[r.i].who ? `${esc(s.players[r.i].who)}<small>${esc(s.players[r.i].name)}</small>` : esc(s.players[r.i].name)}<small>${HOW[r.how] ?? ''}</small></td><td>${r.served}</td><td>${coin(r.coins)}</td><td>${star(r.points)}</td></tr>`).join('')}</tbody></table></section>`;
  const head = `<header><h2>Evening, day ${s.day + 1}</h2><span class="purse">${coin(p.coins)} to spend</span>${bagBtn(p.bag.length)}</header>`;
  if (!p.paid) {
    return `<div class="even">${head}${results}<section><h3>Wages</h3><p>Anyone you don’t pay goes on strike tomorrow.</p><p>Whatever is left is for tonight’s shopping. Coins don’t keep.</p><div class="team">${p.staff.map((id) => `<div class="hire"><img src="img/s/${id}-t.webp" alt=""><div><b>${STAFF[id].name}</b><p>${STAFF[id].does}</p></div><button class="btn ${unpaid.has(id) ? '' : 'teal'}" data-wage="${id}" aria-pressed="${!unpaid.has(id)}">${unpaid.has(id) ? 'Not paid' : `Pay ${STAFF[id].wage}`}</button></div>`).join('')}</div></section>
    <footer><button class="btn go" data-pay ${wages > p.coins ? 'disabled' : ''}>${wages > p.coins ? `You need ${wages} coins` : wages ? `Pay ${wages} and go shopping` : 'Pay nobody'}</button></footer></div>`;
  }
  const spend = p.coins ? '<p class="spend">Spend it tonight. Any coins left when you go to bed are lost.</p>' : '';
  return `<div class="even">${head}${spend}${results}
  <section><h3>Ingredients ${each(RULES.price.ingredient)}</h3><div class="goods">${INGREDIENTS.map((t) => good(t)).join('')}</div></section>
  <section><h3>Wild ingredients ${each(RULES.price.wild)}</h3><p>Can be any ingredient of their type. On a tray, you choose which one.</p><div class="goods">${WILDS.map((t) => good(t)).join('')}</div></section>
  <section><h3>Handy things</h3><div class="goods">${['shelf', 'tray', 'comein'].map((t) => good(t, true)).join('')}</div></section>
  <section><h3>Equipment ${each(RULES.price.equipment)}</h3><p>Saves you if you’re caught open. Each piece covers one kind of disaster, shown beneath it.</p><ol class="how"><li>Buy it now, and it goes in your bag.</li><li>Draw it during the day. It takes up a space on your shelf.</li><li>If you’re caught open and it matches any of that day’s disasters, you keep all your coins and points.</li></ol><p>It only protects your shop, and it goes back in your bag afterwards.</p><div class="goods">${TOOLS.map((t) => good(t, false, Object.entries(EVENTS).find(([, x]) => x.tool === t))).join('')}</div></section>
  <section><h3>House special <small>${coin(RULES.price.special)}</small></h3><p>Pick two ingredients. Every doughnut you sell with both pays ${RULES.special[0]} more coin and ${RULES.special[1]} more points.</p>${p.specials.length ? `<p>You have: ${p.specials.map(nameOf).join('; ')}</p>` : ''}
    <div class="goods" style="--s:44px;grid-template-columns:repeat(9,minmax(0,1fr));gap:2px">${INGREDIENTS.map((t) => `<button class="good ${pair.includes(t) ? 'on' : ''}" style="--s:min(44px,9vw)" data-pick="${t}" aria-label="${nameOf(t)}" aria-pressed="${pair.includes(t)}">${tok(t)}</button>`).join('')}</div>
    <button class="btn teal" data-special ${q && G.canBuy(p, q) ? '' : 'disabled'}>${pair.length < 2 ? 'Pick two' : !q ? neverTogether(pair) : p.specials.some((x) => x.join() === q.join()) ? 'You already have that one' : 'Add ' + nameOf(q)}</button></section>
  <section><h3>Staff</h3><p>They start tomorrow, and want paying every evening after that.</p><div class="team">${Object.keys(STAFF).map((id) => `<div class="hire"><img src="img/s/${id}-t.webp" alt=""><div><b>${STAFF[id].name}</b><p>${STAFF[id].does} Wage ${STAFF[id].wage}.</p></div>${p.staff.includes(id) ? '<span>Hired</span>' : `<button class="btn teal" data-buy="${id}" ${G.canBuy(p, id) ? '' : 'disabled'}>Hire ${STAFF[id].hire}</button>`}</div>`).join('')}</div></section>
  <section><h3>Points ${each(RULES.price.point)}</h3><div class="goods">${`<button class="good" data-buy="point" ${G.canBuy(p, 'point') ? '' : 'disabled'}>${tok('point')}Buy a point<small>bag holds ${G.bagPoints(p)}</small></button>`}</div></section>
  <footer>${undoBtn(p)}<button class="btn go" data-sleep>${p.coins ? `Lose ${p.coins} coin${p.coins === 1 ? '' : 's'} and go to bed` : 'Good night'}</button></footer></div>`;
}

/** Handle a tap. Returns true to redraw at once; moves come back as a new view of the game. */
export function eveningTap(s, d, send) {
  const p = s.players[0];
  if (d.wage) { unpaid.has(d.wage) ? unpaid.delete(d.wage) : unpaid.add(d.wage); return true; }
  if (d.pick) { pair = pair.includes(d.pick) ? pair.filter((x) => x !== d.pick) : [...pair, d.pick].slice(-2); return true; }
  if ('pay' in d) send({ do: 'pay', staff: p.staff.filter((id) => !unpaid.has(id)) });
  if (d.buy) send({ do: 'buy', item: d.buy });
  if ('special' in d) { const item = PAIRS.find((x) => pair.every((y) => x.includes(y))); pair = []; send({ do: 'buy', item }); }
  if ('sleep' in d) { rows = null; send({ do: 'sleep' }); }
  return false;
}
