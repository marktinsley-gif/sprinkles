// The tour for a first game: short tips, each shown the first time it matters, pointing at the part of the screen it is
// about. A tip stays until the player taps "Got it" or its moment has passed. The game never waits for it, and nobody
// else at a table sees it. This device remembers which tips it has shown. The rules in full are in guide.js.
import { RULES as R, EVENTS } from './rules.js';
import { eventOf, isWild, pointsOf } from './engine.js';
import { coin, star, nameOf } from './art.js';

const $ = (q) => document.querySelector(q), KEY = 'sprinkles-tour';
const low = (t) => nameOf(t).toLowerCase();
// In order of importance: [name, where it points, does it matter now?, heading, words]. x is { s, p, w }: the game, this
// player, and what the game wants from them. A tip that points at a customer matters when there is one marked that way.
const night = (x) => x.w === 'evening', day = (x) => x.w === 'decide';
const TIPS = [
  ['wages', '.even .team', (x) => night(x) && !x.p.paid && x.p.staff.length, 'Pay your staff first', () => 'Tap anyone you don’t want to pay. They’ll go on strike tomorrow, and come back the day after.'],
  ['shop', '', (x) => night(x) && x.p.paid, 'Time to go shopping', (x) => `You have ${coin(x.p.coins)} to spend. What you buy goes in your bag, ready to be drawn. Coins don’t keep, so spend what you can tonight.`],
  ['gear', '', (x) => night(x) && x.p.paid && x.s.day > 0, 'Worried about disasters?', () => 'Equipment can save your day if you’re caught open, but only if you’ve drawn it. The shop shows which disaster each piece covers.'],
  ['room', '.shelf', (x) => x.w === 'room', 'Your shelf is full', () => 'Tap a token, then put it on a tray or bin it. Binned tokens come back this evening.'],
  ['reserve', '.street', (x) => x.w === 'reserve', 'Come on in!', () => 'Choose a customer to wait inside your shop. Only you can serve them, and there’s no hurry until the day ends.'],
  ['serve', '.cust.can', (x) => x.w === 'serve', 'You can serve this one', () => 'You have exactly what they want. Tap them to serve, and you’ll be paid.'],
  ['street', '.street', day, 'These are your customers', () => `The little pictures show what each one wants. Below that is what they pay: ${coin('')} coins to spend, and ${star('')} points to win. Every shop can serve them.`, 1],
  ['shelf', '.shelf', day, 'This is your shelf', () => `Each morning you draw ${R.morningDraws} tokens from your bag. Match them to what a customer wants.`, 1],
  ['draw', '.acts', day, 'Draw, or close up?', () => 'Draw takes another token, and then you can serve. Close up keeps everything you’ve earned today. Stay open too long and you could lose some of it.', 1],
  ['last', '.trouble', (x) => day(x) && x.s.events.length === R.endsOnEvent - 1, 'One more ends the day', () => 'If you’re still open when it happens, you keep only today’s coins or today’s points. Close up first and you keep both.'],
  ['event', '.trouble', (x) => day(x) && x.s.events.length, 'Your first disaster', (x) => `${EVENTS[eventOf(x.s.events[0]).id].name}! It does no harm yet, but the third one ends the day for every shop.`],
  ['ready', '.cust.ready', day, 'You can make this one', () => 'You have everything they want, but customers are only served after a draw. Draw again to serve them, unless another shop reserves them first.'],
  ['notray', '.cust.notray', (x) => day(x) || x.w === 'serve', 'This one needs a free tray', () => 'You have the ingredients, but every tray has another doughnut on it. Serve one of those first to free a tray.'],
  ['late', '.cust.late', day, 'Someone new has arrived', () => 'New customers turn up after everyone has served, so nobody can serve them until the next draw.'],
  ['points', '.joinup', () => 1, 'Two points tokens', () => `You can combine them into one, up to ${R.biggestPoints}. That frees a space on your shelf, and clears space in your bag for good.`],
  ['old', '.shelf', (x) => day(x) && x.p.shelf.some(pointsOf), 'You drew your own points', () => 'The points you earn go in your bag as tokens. They’re safe, but they take up a space on your shelf today.'],
  ['wild', '.shelf', (x) => day(x) && x.p.shelf.some(isWild), 'You drew a wild', (x) => `Your ${low(x.p.shelf.find(isWild))} can be any ingredient of its type. On your shelf it stays wild. On a tray, you choose what it is.`],
  ['tray', '.trays', (x) => day(x) && x.p.shelf.length >= R.shelf - 1, 'Running out of space?', () => 'Tap a token, then a tray, to start a doughnut. It frees a space on your shelf, but the token stays on that doughnut.'],
  ['bag', '.top [data-info=bag]', (x) => day(x) && x.p.served > 0, 'What’s left in your bag?', () => 'Tap the bag at any time to see what you could still draw.'],
];
const byName = Object.fromEntries(TIPS.map((t) => [t[0], t]));
const first = TIPS.filter((t) => t[5]).map((t) => t[0]); // these three come one after another, before the first draw

let mem = { off: false, seen: [] }, shown = '', moment = '', quiet = '';
try { const m = JSON.parse(localStorage.getItem(KEY)); if (m && Array.isArray(m.seen)) mem = { off: !!m.off, seen: m.seen }; } catch { /* private window */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* private window */ } };
const mark = (id) => { if (id && !mem.seen.includes(id)) { mem.seen.push(id); save(); } };
const matters = ([, at, on], x) => (!at || $(at)) && on(x);

let card = null, ring = null, last = null;
export function clearTip() { card?.remove(); ring?.remove(); card = ring = null; }
/** Called whenever the screen has been drawn. x is null when this player has nothing to decide. now: which decision this is. */
export function tip(x, now) {
  last = x && [x, now];
  if (mem.off || !x) return clearTip();
  const was = byName[shown];
  if (was && now !== moment && (was[5] || !matters(was, x))) { mark(shown); shown = ''; } // its moment has passed
  moment = now; if (quiet === now) return clearTip();
  const t = TIPS.find((k) => !mem.seen.includes(k[0]) && matters(k, x));
  if (!t) return clearTip();
  const [id, , , head, words] = t, n = first.indexOf(id);
  const html = `<b>${head}</b><p>${words(x)}</p><div><button data-tip="skip">Skip the tour</button><button class="btn go" data-tip="ok">${n >= 0 && n < first.length - 1 ? 'Next' : 'Got it'}</button></div>`;
  if (id !== shown || !card) { clearTip(); card = document.createElement('div'); card.id = 'tip'; card.setAttribute('role', 'status'); ring = document.createElement('div'); ring.id = 'tipring'; document.body.append(ring, card); }
  if (card.dataset.html !== html) { card.innerHTML = html; card.dataset.html = html; }
  shown = id; place();
}
/** The ring goes round what the tip is about, and the tip goes beside it, clear of the buttons at the bottom. */
function place() {
  if (!card) return;
  const late = !!$('#over.full'), at = byName[shown][1], el = at && $(at), foot = $(late ? '.even footer' : '.bottom'), h = card.offsetHeight;
  card.classList.toggle('late', late);
  const floor = foot ? foot.getBoundingClientRect().top : innerHeight, r = el && el.getBoundingClientRect();
  ring.hidden = !r || late; if (r) Object.assign(ring.style, { top: r.top - 5 + 'px', left: r.left - 5 + 'px', width: r.width + 10 + 'px', height: (r.top < floor ? Math.min(r.bottom, floor) : r.bottom) - r.top + 10 + 'px' });
  let y = floor - h - 10;
  if (r && !late) y = r.top + r.height / 2 > innerHeight / 2 ? Math.min(r.top, floor) - h - 14 : Math.min(r.bottom + 14, y);
  card.style.top = Math.max(y, 8) + 'px';
}
addEventListener('resize', place); addEventListener('scroll', place, true);

export function gotIt() { const n = first.indexOf(shown); mark(shown); shown = ''; if (n < 0 || n === first.length - 1) quiet = moment; if (last) tip(...last); }
export function skipTour() { mem.off = true; shown = ''; save(); clearTip(); }
export function restartTour() { mem = { off: false, seen: [] }; shown = quiet = ''; save(); }
