// How to play: a picture book, one idea to a page, drawn with the game's own cards and tokens. Every number comes
// from rules.js, so changing a price there changes it here. The sentences don't follow by themselves: change them
// whenever a rule changes. It sits above everything else, so a friend's move can't close it.
import { RULES as R, STAFF, EVENTS, TOOLS, FILLINGS, GLAZES, TOPPINGS, WILDS, TOKENS } from './rules.js';
import { CUSTOMER } from './customers.js';
import { tok, coin, star, doughImg, customerCard, eventCard, nameOf, esc, bagBack, bagFront, miniBag } from './art.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n) => WORDS[n] ?? n, Word = (n) => word(n)[0].toUpperCase() + word(n).slice(1), many = (n, w) => `${word(n)} ${w}${n === 1 ? '' : 's'}`;
const nobody = { specials: [] }; // a shop with no house specials, to work out ordinary pay
const EV = Object.keys(EVENTS), events = EV.length * R.copiesPerEvent;

// ---- pictures ----
const fig = (html, cls = '') => `<div class="gfig ${cls}">${html}</div>`;
const label = (t, l) => `<span class="glab">${tok(t)}<small>${l ?? nameOf(t)}</small></span>`;
const toks = (list) => `<div class="gtoks">${list.map((t) => label(t)).join('')}</div>`;
const shelf = (list, { hot = [], spaces = R.shelf } = {}) => `<div class="shelf">${Array.from({ length: Math.max(spaces, list.length) }, (_, k) => (list[k] ? `<span class="slot full ${hot.includes(k) ? 'sel' : ''}">${tok(list[k])}</span>` : '<span class="slot"></span>')).join('')}</div>`;
const trays = (list, { hot = -1, n = R.trays } = {}) => `<div class="trays">${Array.from({ length: n }, (_, k) => `<span class="tray ${hot === k ? 'can' : ''}">${list[k] ? doughImg(list[k]) + `<span class="bits">${list[k].map((t) => tok(t)).join('')}</span>` : 'Empty tray'}</span>`).join('')}</div>`;
const pay = (n) => coin(R.pay[n][0]) + star(R.pay[n][1]);
const cust = (id, cls = '') => { const o = CUSTOMER[id].o; return `<span class="cust ${cls}"><img src="img/c/${id}-t.webp" alt="${esc(CUSTOMER[id].n)}"><span class="ord">${o.map((t) => tok(t)).join('')}</span><span class="pay">${pay(o.length)}</span></span>`; };
const street = (html) => `<div class="street">${html}</div>`;
const bag = (peek) => `<div class="gbag">${bagBack}<div class="gpeek">${peek.map((t) => tok(t)).join('')}</div>${bagFront}</div>`;
const circles = (n) => `<div class="trouble gtrouble">${Array.from({ length: R.endsOnEvent }, (_, k) => (k < n ? `<span class="on"><img src="img/e/${EV[k % EV.length]}.webp" alt=""></span>` : `<span>${k + 1}</span>`)).join('')}</div>`;
const small = (id) => `<span class="gev"><img src="img/e/${id}.webp" alt=""><b>${EVENTS[id].name}</b></span>`;
const arrow = '<span class="garr" aria-hidden="true"></span>', tick = '<b class="gyes">Yes</b>', cross = '<b class="gno">No</b>';
const price = (t, n, about) => `<div class="gprice">${t}<span>${about}</span>${coin(n)}</div>`;

// The day that the middle pages follow: Mrs Dunkley wants jam, raspberry and sprinkles.
const HER = 'dunkley', order = CUSTOMER[HER].o, line = ['kev', HER, 'joy', 'knight', 'coat'].slice(0, R.queue);
const start = [order[0], order[2], 'sugar'], drawn = [...start, order[1]];
const startBag = [...new Set(R.startBag)];

/** [chapter, title, picture, words] */
const PAGES = () => [
  ['The idea', 'You run a doughnut shop', fig('<img class="gpic" src="img/street.webp" alt="A crooked street of little shops">'),
    `<p>You and the other shops share one street, and the same customers.</p><p>You choose how long to play for: ${Object.values(R.lengths).map((n, i, a) => `${i === a.length - 1 ? 'or ' : ''}<b>${word(n)}</b>${i === a.length - 1 ? ' days' : ''}`).join(', ')}.</p><p>The shop with the <b>most points</b> at the end wins.</p>`],
  ['The idea', 'What’s in a doughnut?', fig(`<div class="gsum">${label('jam', 'Filling')}<i>+</i>${label('raspberry', 'Glaze')}<i>+</i>${label('sprinkles', 'Topping')}</div>${arrow}<span class="gbig">${doughImg(['jam', 'raspberry', 'sprinkles'])}</span>`),
    '<p>A doughnut has up to <b>one filling, one glaze and one topping</b>.</p><p>Some customers want all three. Some want only one or two.</p>'],
  ['The idea', 'The nine ingredients', fig([['Fillings', FILLINGS], ['Glazes', GLAZES], ['Toppings', TOPPINGS]].map(([h, l]) => `<div class="grow"><h4>${h}</h4>${toks(l)}</div>`).join('')),
    '<p>The background colour tells you the type. Yellow is a filling, teal is a glaze and pink is a topping.</p>'],
  ['The idea', 'Two sticky rules', fig(`<div class="gpairs"><span>${doughImg(['raspberry', 'sprinkles'])}${tick}</span><span>${doughImg(['chocolate', 'nuts'])}${tick}</span><span>${doughImg(['jam', 'sugar'])}${tick}</span><span class="gbad">${toks(['vanilla', 'sugar'])}${cross}</span></div>`),
    '<p><b>Sprinkles and nuts need a glaze</b>, or nobody will order them.</p><p><b>Sugar never goes with a glaze.</b></p>'],
  ['The idea', 'Meet a customer', fig(customerCard(HER, nobody)),
    `<p>The tokens show <b>exactly</b> what she wants. Nothing more, nothing less.</p><p>She’ll pay ${coin(R.pay[3][0])} coins and ${star(R.pay[3][1])} points.</p>`],
  ['The idea', 'Fancier orders pay more', fig([1, 2, 3].map((n) => `<div class="gpay">${street(cust({ 1: 'kev', 2: 'joy', 3: 'coat' }[n]))}<p>${many(n, 'ingredient')}</p><p>${pay(n)}</p></div>`).join(''), 'gcols'),
    `<p>${coin('')} <b>Coins</b> are for spending in the evening.</p><p>${star('')} <b>Points</b> win you the game.</p>`],
  ['The idea', 'Your bag', fig(bag(['jam', 'sprinkles', 'raspberry'])),
    `<p>Your ingredients live in your own bag. Everyone starts with the same ${R.startBag.length} tokens.</p><p>You draw them <b>without looking</b>. Every evening you can buy more, so the bag slowly becomes yours.</p><p>To see what’s left in it, tap the <b>bag at the top</b> of the screen. You can do that at any time.</p>`],

  ['A day at the shop', 'Good morning!', fig(street(line.map((c) => cust(c)).join('')) + shelf(start)),
    `<p>${Word(R.queue)} customers are waiting outside. Everyone can see them, and anyone can serve them.</p><p>You start the day by drawing <b>${many(R.morningDraws, 'token')}</b>. They go on your <b>shelf</b>, which has ${many(R.shelf, 'space')}.</p>`],
  ['A day at the shop', 'Draw, or close?', fig(`<div class="gchoice"><span class="btn go bagbtn">${miniBag}Draw</span><i>or</i><span class="btn">Close up</span></div>`),
    '<p>This is the big question, and you’ll answer it every round.</p><p><b>Draw</b> takes one more token from your bag. <b>Close up</b> ends your day, and keeps everything you’ve earned safe.</p><p>All the open shops choose at the same time.</p>'],
  ['A day at the shop', 'You draw…', fig(`<span class="gbig">${tok(order[1])}</span>${arrow}${shelf(drawn, { hot: [3] })}`),
    `<p>Raspberry glaze! It goes on your shelf.</p><p>Now you have ${order.map((t) => nameOf(t).toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Somebody wanted those…</p>`],
  ['A day at the shop', 'Serve a customer', fig(`${street(line.map((c) => cust(c, c === HER ? 'can' : 'gdim')).join(''))}${shelf(drawn, { hot: [0, 1, 3] })}`),
    '<p>When you have everything a customer wants, they <b>glow</b>. Tap them to serve.</p><p>The tokens you used are gone until tomorrow. They all come back to your bag in the evening.</p>'],
  ['A day at the shop', 'You’re paid', fig(`<span class="gbig">${doughImg(order)}</span>${arrow}<div class="sign gtoday">Today ${pay(3)}</div>${shelf(['sugar'])}`),
    '<p>It goes in <b>today’s takings</b>. It isn’t quite yours yet: you still have to close in time.</p><p>If two shops can serve the same customer in the same round, they both do, and both are paid.</p>'],
  ['A day at the shop', 'Using your trays', fig(`${shelf(['jam', 'nuts', 'sugar', 'custard'], { hot: [0] })}${arrow}${trays([['jam']], { hot: 0 })}`),
    `<p>Shelf getting full? Tap a token, then a <b>tray</b>, to start a doughnut. That frees a space on the shelf.</p><p>But be sure. Once it’s on a doughnut, <b>it can’t come off</b>. You have ${many(R.trays, 'tray')}, and if they’re all full, you can’t make a new doughnut until one is free.</p>`],
  ['A day at the shop', 'New faces', fig(`${street(line.filter((c) => c !== HER).map((c) => cust(c)).join('') + '<span class="cust gcard"><img src="img/back.webp" alt="A new card"></span>')}`),
    '<p>After every round, new cards fill the gaps in the queue.</p><p>If <b>nobody</b> served anyone, the first customer gives up and goes home, and someone new joins the end.</p><p>You serve <b>straight after a draw</b>, so new arrivals have to wait for the next one. If you can already make what they want, the card says <b>✓ Next round</b>. Tempting…</p>'],

  ['Minor disasters', 'Uh-oh', fig(eventCard('!fire0')),
    `<p>Not every card is a customer. ${Word(events)} are <b>disasters</b> (${word(EV.length * R.copiesForTwo)} if only two shops are playing), shuffled in with everyone else.</p><p>None can turn up while you’re setting up in the morning. After that, anything goes.</p>`],
  ['Minor disasters', `The ${['', 'first', 'second', 'third', 'fourth'][R.endsOnEvent] ?? 'last'} one ends the day`, fig(circles(R.endsOnEvent - 1) + `<p class="joke">One more, and that’s it…</p>` + circles(R.endsOnEvent)),
    `<p>The first ${word(R.endsOnEvent - 1)} do nothing but make everyone nervous.</p><p><b>Number ${word(R.endsOnEvent)} ends the day at once</b>, for every shop. Tap the circles at the top of the screen to see how many are left in the deck.</p>`],
  ['Minor disasters', 'Were you still open?', fig(`<div class="gends"><div><h4>Closed in time</h4><p>${coin(9)}${star(7)}</p><p>Keep it all</p></div><div class="gbadbox"><h4>Caught open</h4><p>${coin(9)}<i>or</i>${star(7)}</p><p>Keep only one</p></div></div>`),
    '<p>If you closed first, today’s coins and points are all yours.</p><p>If you’re <b>caught open</b>, you choose: keep today’s coins, or today’s points. Not both.</p><p>So how brave are you feeling?</p>'],
  ['Minor disasters', 'Equipment can save you', fig(EV.map((id) => `<div class="gtool">${small(id)}${arrow}${label(EVENTS[id].tool)}</div>`).join(''), 'gtools'),
    `<p>Each kind of disaster has one piece of equipment that covers it.</p><p>If you’re caught open, the right equipment <b>saves all of today’s coins and points</b>.</p>`],
  ['Minor disasters', 'How to use equipment', fig(`<ol class="gsteps"><li>${coin(R.price.equipment)}<span><b>Buy it</b> in the evening. It goes in your bag.</span></li><li>${tok(EVENTS.fire.tool)}<span><b>Draw it</b> during the day. Still in the bag, it does nothing.</span></li><li><span class="slot"></span><span><b>Keep it on your shelf.</b> It takes up a space, and you can’t bin it.</span></li></ol>`),
    '<p>It protects only your shop. In the evening it goes back in your bag, so you can use it again and again.</p>'],
  ['Minor disasters', 'Saved!', fig(`<div class="gevs">${EV.slice(0, R.endsOnEvent).map(small).join('')}</div>${shelf(['jam', EVENTS.fire.tool, 'nuts'], { hot: [1] })}<div class="gends"><div class="gwide"><h4>Caught open, but saved</h4><p>${coin(9)}${star(7)}</p><p>Keep it all</p></div></div>`),
    `<p>Here, the day ended with a fire, a power cut and too much dough. One fire extinguisher is enough.</p><p>It has to match <b>any one</b> of today’s disasters. It doesn’t have to be the last one.</p>`],
  ['Minor disasters', 'No room!', fig(shelf(['jam', 'nuts', 'p5', 'custard']) + `<div class="gchoice"><span class="gbig2">${tok('toffee')}</span><i>won’t fit</i></div>`),
    '<p>If you draw a token and the shelf is full, make room. Put an ingredient on a doughnut, or <b>bin</b> one. Binned tokens come back in the evening.</p><p>Points and equipment can never be binned. If your shelf is full of those, you close, and keep everything you’ve earned today.</p>'],

  ['The evening', 'Points go in your bag', fig(`<div class="gchoice">${star(7)}${arrow}<span class="gbig2">${tok('p7')}</span></div>${arrow}${bag(['jam', 'p7'])}`),
    `<p>The points you keep become a <b>token in your own bag</b>. The biggest token is ${R.biggestPoints}, so a very good day gives you more than one.</p><p>They’re safe there, but they get in the way: you might draw one when you wanted jam, and it takes up a space on your shelf.</p>`],
  ['The evening', 'Putting points together', fig(`<div class="gsum">${tok('p4')}<i>+</i>${tok('p5')}${arrow}${tok('p9')}</div><div class="gsum">${tok('p6')}<i>+</i>${tok('p8')}${arrow}${tok('p10')}${tok('p4')}</div>`, 'gjoin'),
    `<p>If you draw <b>two points tokens on the same day</b>, you can combine them on your shelf. Tap the button that appears, or tap one token and then the other.</p><p>You can go up to ${R.biggestPoints} on one token. Anything left over stays on a second one.</p><p>That can free a space on your shelf today, and leaves less clutter in your bag for good.</p>`],
  ['The evening', 'Staff', fig(Object.entries(STAFF).map(([id, x]) => `<div class="hire"><img src="img/s/${id}-t.webp" alt=""><div><b>${x.name}</b><p>${x.does}</p></div>${coin(x.hire)}</div>`).join(''), 'team'),
    '<p>Hire someone once and they stay for the whole game. The coin is what it costs to hire them.</p>'],
  ['The evening', 'Pay your staff first', fig(`<div class="gwage">${Object.keys(STAFF).slice(0, 3).map((id) => `<span><img src="img/s/${id}-t.webp" alt="">${coin(STAFF[id].wage)}</span>`).join('')}</div>`),
    `<p>Every evening your staff want their wages, before you go shopping. ${new Set(Object.values(STAFF).map((x) => x.wage)).size === 1 ? `That’s ${many(STAFF.taster.wage, 'coin')} each.` : 'It’s on their card.'}</p><p>Anyone you don’t pay goes <b>on strike</b> tomorrow. They’ll be back the day after.</p>`],
  ['The evening', 'Go shopping', fig(price(tok('raspberry'), R.price.ingredient, 'An ingredient') + price(tok(WILDS[1]), R.price.wild, 'A wild ingredient. It counts as any of its type.') + price(tok(TOOLS[0]), R.price.equipment, 'Equipment') + price(tok('point'), R.price.point, 'A point'), 'glist'),
    '<p>Spend your coins on anything you like. New tokens go <b>straight into your bag</b>, ready for tomorrow.</p><p>Spend them tonight: <b>coins don’t keep</b>. Any you have left when you go to bed are lost, and tomorrow starts from nothing.</p>'],
  ['The evening', 'Wild ingredients', fig(`<div class="gchoice">${tok('wildg')}${arrow}${GLAZES.map((t) => tok(t)).join('')}</div>`),
    '<p>A wild ingredient can be <b>any</b> of its type. This one is any glaze.</p><p>On your <b>shelf</b> it stays wild, and turns into whatever a customer needs when you serve them.</p><p>If you put it on a <b>tray</b>, you have to choose what it is, and it stays that way for the day.</p>'],
  ['The evening', 'Handy things', fig(['shelf', 'tray', 'comein'].map((t) => price(tok(t), R.price[t], `<b>${nameOf(t)}</b><br>${{ shelf: `${Word(R.extraShelf)} more shelf spaces today.`, tray: 'Room for one more doughnut today.', comein: 'Choose a customer to wait inside your shop. Only you can serve them.' }[t]}`)).join(''), 'glist'),
    '<p>These go in your bag as well. When you draw one, it works at once, and then you <b>draw again</b>.</p>'],
  ['The evening', 'House specials', fig(`<div class="gsum">${label('raspberry')}<i>+</i>${label('sprinkles')}</div>${arrow}<div class="gchoice">${coin('+' + R.special[0])}${star('+' + R.special[1])}</div>`),
    `<p>For ${R.price.special} coins, name any two ingredients that can share a doughnut as your house special.</p><p>From then on, <b>every</b> doughnut you sell with both of them pays you ${many(R.special[0], 'extra coin')} and ${many(R.special[1], 'extra point')}.</p>`],

  ['Winning', 'After the last day', fig(`${bag(['p10', 'p7', 'p10'])}<div class="gchoice">${coin(R.coinsPerPoint)}${arrow}${star(1)}</div>`),
    `<p>Everyone empties their bags and adds up their points.</p><p>There’s no shopping after the last day, so every ${word(R.coinsPerPoint)} coins you made that day are worth one more point. <b>Most points wins!</b></p>`],
  ['Winning', 'That’s everything', fig('<img class="gpic gtall" src="img/back.webp" alt="Sprinkles">'),
    '<ul><li>Draw tokens and make what customers want.</li><li>Close before the third disaster.</li><li>Pay your staff, then go shopping.</li><li>Changed your mind? Tap <b>Undo</b>.</li></ul><p>You can open this again at any time from the menu. In your first game, short tips will point things out as you go.</p>'],
].map((p) => (p[1] === 'That’s everything' ? [p[0], p[1], p[2], p[3].replace('the third', `the ${['', 'first', 'second', 'third', 'fourth'][R.endsOnEvent] ?? 'last'}`)] : p));

// ---- the book ----
let el = null, at = 0, pages = [];
const btn = (name, words, cls = '', more = '') => `<button class="btn ${cls}" data-g="${name}" ${more}>${words}</button>`;
function draw(contents) {
  const last = at === pages.length - 1, [chapter, title, picture, words] = pages[at];
  const list = () => { let was = ''; return pages.map(([c, t], k) => `${c === was ? '' : `<h3>${was = c}</h3>`}<button class="gline" data-g="${k}" ${k === at ? 'aria-current="page"' : ''}>${t}</button>`).join(''); };
  el.innerHTML = `<header><span>${contents ? 'How to play' : chapter}</span>${contents ? '' : '<button data-g="contents">Contents</button>'}<button class="gx" data-g="close" aria-label="Close">×</button></header>
    <main>${contents ? `<div class="gcontents">${list()}</div>` : `<h2 tabindex="-1">${title}</h2>${picture}<div class="gwords">${words}</div>`}</main>
    <footer>${contents ? btn(String(at), 'Back to the page', 'go') : `${btn('back', 'Back', '', at ? '' : 'disabled')}<span>${at + 1} of ${pages.length}</span>${last ? btn('close', 'Done', 'go') : btn('next', 'Next', 'go')}`}</footer>`;
  $h2()?.focus({ preventScroll: true });
}
const $h2 = () => el.querySelector('h2');
const go = (k) => { at = Math.max(0, Math.min(pages.length - 1, k)); draw(); };
export const guideOpen = () => !!el;
/** The phone's own Back button closes the book too, instead of leaving the game. */
export function openGuide() {
  if (el) return;
  pages = PAGES(); if (at === pages.length - 1) at = 0;
  el = document.createElement('div'); el.id = 'guide'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'How to play'); document.body.append(el);
  try { history.pushState({ guide: 1 }, ''); } catch { /* not allowed in this frame */ }
  let x0 = null, y0 = 0;
  el.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => { if (x0 === null || el?.querySelector('.gcontents')) return; const t = e.changedTouches[0], dx = t.clientX - x0; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(t.clientY - y0)) go(at + (dx < 0 ? 1 : -1)); });
  el.addEventListener('click', (e) => {
    e.stopPropagation(); const g = e.target.closest('[data-g]')?.dataset.g; if (!g) return;
    if (g === 'close') return history.state?.guide ? history.back() : shut();
    if (g === 'contents') return draw(true);
    go(g === 'next' ? at + 1 : g === 'back' ? at - 1 : +g);
  });
  draw();
}
function shut() { el?.remove(); el = null; }
addEventListener('popstate', shut);
addEventListener('keydown', (e) => { if (!el) return; if (e.key === 'ArrowRight') go(at + 1); if (e.key === 'ArrowLeft') go(at - 1); if (e.key === 'Escape') history.state?.guide ? history.back() : shut(); });
