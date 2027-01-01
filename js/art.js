// Small pieces of the picture: tokens, doughnuts, cards, the bag.
import { STAFF, EVENTS, TOKENS } from './rules.js';
import { CUSTOMER } from './customers.js';
import { payFor, kind, isWild, pointsOf, eventOf } from './engine.js';

export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const called = (p) => p.who || p.name; // a person goes by their own name, a computer by its shop's
/** Opens the bag. n is how many tokens are left in it. */
export const bagBtn = (n, words = '') => `<button class="${words ? 'btn' : 'sign'} bagsign" data-info="bag" aria-label="Look in your bag: ${n} left">${miniBag}${words}<b>${n}</b></button>`;
export const undoBtn = (p) => (p.canUndo ? '<button class="undo" data-do="undo">Undo</button>' : '');
export const nameOf = (t) => (Array.isArray(t) ? t.map((x) => TOKENS[x][0].replace(' glaze', '')).join(' + ') : pointsOf(t) ? `${pointsOf(t)} point${pointsOf(t) > 1 ? 's' : ''}` : TOKENS[t]?.[0] ?? STAFF[t]?.name ?? 'Point');
export const tok = (t, cls = '') => {
  const p = pointsOf(t);
  return `<span class="tok ${cls}"><img src="img/t/${p || t === 'point' ? 'points' : t}.webp" alt="${esc(nameOf(t))}">${p || t === 'point' ? `<b>${p || 1}</b>` : ''}</span>`;
};
export const coin = (n) => `<span class="coin" title="coins">${n}</span>`;
export const star = (n) => `<span class="star" title="points">${n}</span>`;
export const doughImg = (d) => {
  const real = d.filter((t) => !isWild(t)).sort((a, b) => 'fgt'.indexOf(kind(a)) - 'fgt'.indexOf(kind(b)));
  return `<img class="d" src="img/d/${real.join('-') || 'plain'}.webp" alt="">`;
};
export const customerCard = (id, p) => {
  const c = CUSTOMER[id], [coins, points] = payFor(p, c.o);
  return `<div class="card"><img src="img/c/${id}.webp" alt=""><h3>${esc(c.n)}</h3><p class="joke">“${esc(c.q)}”</p><div class="ord">${c.o.map((t) => tok(t)).join('')}${coin(coins)}${star(points)}</div></div>`;
};
/** Each of an event's cards has its own picture and joke. */
export const eventPic = (card) => { const { id, copy } = eventOf(card); return `img/e/${id}${copy ? `-${copy + 1}` : ''}.webp`; };
export const eventCard = (card) => {
  const { id, copy } = eventOf(card), e = EVENTS[id];
  return `<div class="card event"><img src="${eventPic(card)}" alt=""><h3>${e.name}</h3><p class="joke">“${esc(e.jokes[copy])}”</p><div class="ord">${tok(e.tool)}<span>${TOKENS[e.tool][0]}<br><i>keeps your shop safe today</i></span></div></div>`;
};
export const staffCard = (id) => `<div class="card crew1"><img src="img/s/${id}.webp" alt=""><h3>${STAFF[id].name}</h3><p class="joke">“${STAFF[id].joke}”</p><div class="ord"><span>${STAFF[id].does}</span></div></div>`;

const I = '#41353a';
export const bagBack = `<svg class="bag" viewBox="0 0 200 220" aria-hidden="true"><path d="M18 34Q100 6 182 34L178 60H22Z" fill="#7c3049" stroke="${I}" stroke-width="5" stroke-linejoin="round"/></svg>`;
export const bagFront = `<svg class="bag front" viewBox="0 0 200 220" aria-hidden="true"><clipPath id="bg"><path d="M18 36Q60 58 100 54Q142 60 182 36L190 198Q188 214 172 214H28Q12 214 10 198Z"/></clipPath><g clip-path="url(#bg)"><path d="M0 0H200V220H0Z" fill="#fbf3e0"/>${[12, 52, 92, 132, 172].map((x) => `<path d="M${x} 0h20l${(x - 90) * 0.06} 220h-20Z" fill="#e79bad"/>`).join('')}<path d="M150 40L200 30V220H140Q164 130 150 40Z" fill="${I}" opacity=".13"/><path d="M34 70Q50 120 38 200M120 62Q112 96 122 130" stroke="${I}" stroke-width="2" fill="none" opacity=".4"/></g><circle cx="100" cy="138" r="40" fill="#fffaf0" stroke="${I}" stroke-width="3.5"/><path fill-rule="evenodd" d="M100 108a30 30 0 1 0 .1 0ZM100 128a10 10 0 1 1-.1 0Z" fill="#d6456d" stroke="${I}" stroke-width="3"/><path d="M82 126l6 5M116 120l-4 6M121 144l-7 1M108 158l-3 -6M84 150l6 -4" stroke="#ffe27a" stroke-width="4" stroke-linecap="round"/><path d="M18 36Q60 58 100 54Q142 60 182 36L190 198Q188 214 172 214H28Q12 214 10 198Z" fill="none" stroke="${I}" stroke-width="5" stroke-linejoin="round"/></svg>`;
export const miniBag = bagFront.replace('class="bag front"', '').replaceAll('bg"', 'bgm"').replace('#bg)', '#bgm)');
