// The screens. The engine takes small steps; this shows each one, then waits for a tap.
import { RULES, STAFF, EVENTS, TOKENS, INGREDIENTS, FILLINGS, GLAZES, TOPPINGS, TOOLS } from './rules.js';
import { CUSTOMER } from './customers.js';
import * as G from './engine.js';
import { esc, nameOf, tok, coin, star, doughImg, customerCard, eventCard, eventPic, staffCard, bagBack, bagFront, miniBag, bagBtn, undoBtn, called } from './art.js';
import { sound, wake, play } from './sound.js';
import { eveningHtml, eveningTap, eveningReset } from './evening.js';
import { openBag, closeBag, refreshBag } from './bag.js';
import { openGuide, guideOpen } from './guide.js';
import { fetchAll, picturesIn } from './pictures.js';
import { tip, clearTip, gotIt, skipTour, restartTour } from './tour.js';
import { Solo, Host, Guest } from './session.js';
import { SHOPS, canPlayOnline, cleanName, normalCode } from './online.js';
import { invitedTo, markTable, shareText, inviteText, sharePicture, savePicture } from './share.js';
import { results, times, doughnutName } from './stats.js';
import { poster, posterText, posterAlt } from './poster.js';
import { canInstall, install, installHtml, watchInstall } from './install.js';
import { installUpdates } from './update.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'), over = $('#over');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sprinkles-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sprinkles-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const flag = (k, v) => { try { if (v === undefined) return sessionStorage.getItem('sprinkles-' + k); if (v) sessionStorage.setItem('sprinkles-' + k, v); else sessionStorage.removeItem('sprinkles-' + k); } catch { /* private window */ } return null; };

let session = null;      // where the game is running: see session.js
let s = null;            // the game as this player sees it. They are always player 0.
let frames = [];         // things that have happened but haven't been shown yet
let sent = 0;            // a move is on its way
let stopKey = '';        // what the game was last waiting for
let finalShown = false;
let table = 0;            // goes up whenever another game takes over the screen, so that a slow scene knows to stop
let running = false;     // showing what just happened
let sel = null;          // chosen token: a shelf place, or 'hand'
let mode = null;         // a staff ability being used: { id, picks }
let skipping = false;    // hurry through the rest of the day
let fresh = new Set();   // things to pop in on the next drawing
let sheetOpen = false;
const set = { days: RULES.days, ...store.get('settings', { name: 'My shop', rivals: 2, speed: 'normal', sound: true }) };
sound.on = set.sound;

const me = () => s.players[0];
const busy = () => running && !s?.wait;
const waitingFor = (w) => !busy() && s?.wait?.player === 0 && s.wait.what === w;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- waiting, with a tap to hurry ----
let hurry = null;
const pause = (ms) => new Promise((ok) => {
  if (skipping || (document.hidden && session?.kind !== 'solo')) return ok(); // friends may be waiting
  if (s?.wait) ms = Math.min(ms, 200); // somebody else is busy while this player thinks
  const t = setTimeout(done, ms * ({ quick: 0.5, test: 0.02 }[set.speed] ?? 1)); function done() { clearTimeout(t); hurry = null; ok(); } hurry = done;
});
const untilTap = () => new Promise((ok) => { if (skipping) return ok(); hurry = () => { hurry = null; ok(); }; });
over.addEventListener('pointerdown', (e) => { if (hurry && !e.target.closest('button')) hurry(); });

function show(html, cls = '') { sheetOpen = false; // a card that takes over from a sheet can't be tapped away like one
  $('#toast').classList.remove('on'); over.className = cls; over.innerHTML = html; over.hidden = false; }
function hide() { over.hidden = true; over.innerHTML = ''; over.className = ''; delete over.dataset.ask; sheetOpen = false; }
let toastT; function toast(t) { const el = $('#toast'), at = $('.rivals')?.getBoundingClientRect(); el.style.top = at && !sheetOpen ? at.top + 8 + 'px' : 'calc(12px + var(--st))'; el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }

// ---- the main loop ----
/** Shows each thing that has happened, in order, then lets the player act. */
async function pump() {
  if (running) return; running = true; const at = session;
  while (frames.length) {
    const f = frames.shift(); s = f.s;
    if (f.e) { await playEvent(f.e); if (session !== at) return; }
  }
  running = false;
  const p = me(), key = JSON.stringify([s.wait, s.day, p.shelf, p.dough, p.hand]);
  if (key !== stopKey) { sel = null; mode = null; stopKey = key; }
  render(); ask();
}
const on = {
  frame(f, isNew) { sent = 0; if (isNew) { table++; frames = []; finalShown = false; hide(); } frames.push(f); pump(); },
  refused(why) { sent = 0; toast(why); if (s && !running) { render(); ask(); } },
  table(fresh) { if (session?.kind === 'guest' && fresh && s) { if (s.phase === 'over') { rematch = true; const el = $('#done.stack'); if (el) el.innerHTML = leaveBtn(); return; } s = null; frames = []; hide(); } if (!s) lobby(); net(); },
  note: (t) => toast(t),
  closed() { if (s?.phase === 'over') return; const why = session.problem; leave(); sheet(`<h2>Table closed</h2><p>${why}</p>${closeBtn}`); },
};
/** Send this player's move. What it does comes back as frames. */
function doIt(action) {
  if (busy() || Date.now() - sent < 4000) return;
  sel = null; sent = Date.now(); session.send(action);
}
function begin(next) { table++; frames = []; s = null; running = false; skipping = false; quitting = false; finalShown = false; stopKey = ''; sent = 0; hide(); closeBag(); session = next; if (next) fetchAll(); }
function leave() { const x = session; begin(null); hurry?.(); hurry = null; flag('hosting', ''); flag('joined', ''); markTable(null); x?.leave(); net(); home(); look?.(); }

// ---- playing with friends ----
let awake = null;
async function stayAwake() { try { if (session && session.kind !== 'solo' && !awake) { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); } } catch { /* not offered here */ } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') stayAwake(); });
/** A small notice while the connection is down. */
function net() { const n = $('#net'); if (!n) return; const off = session && session.kind !== 'solo' && !session.up(); n.hidden = !(off && s); n.textContent = session?.kind === 'host' ? 'Friends can’t join just now. Reconnecting…' : 'Reconnecting…'; }
async function host(saved) {
  const h = new Host(on, store); begin(h); lobby('Setting up your table…'); stayAwake();
  try { await (saved ? h.reopen(saved) : h.fresh(set.name, set.who, set.days)); } catch { if (session === h) { begin(null); home(); toast('Couldn’t reach the connection server. Check your internet and try again.'); } return; }
  if (session !== h) return;
  flag('hosting', '1'); lobbyOr();
}
async function join(code) {
  const g = new Guest(code, set.name, set.who, on, store); begin(g); markTable(code); flag('joined', code); lobby(); stayAwake();
  try { await g.join(); } catch { if (session === g) { begin(null); home(); toast('Couldn’t reach the connection server. Check your internet and try again.'); } }
}
const HERE = /(^localhost|\.github\.io)$/.test(location.hostname); // claude.ai pages can't make connections
const lengths = (now) => `<span>How long a game?</span><div class="seg">${Object.entries(RULES.lengths).map(([k, n]) => `<button class="btn" data-length="${n}" aria-pressed="${now === n}">${k}<small>${n} days</small></button>`).join('')}</div>`;
const lobbyOr = () => { if (!s) lobby(); };
function lobby(words) {
  const x = session; if (!x || x.kind === 'solo') return;
  const mine = x.kind === 'host', seats = x.seats, ready = seats.filter((q) => q.kind !== 'empty').length;
  const what = (q, i) => (i === x.you ? 'you' : q.kind === 'host' ? 'host' : q.kind === 'friend' ? 'friend' : q.kind === 'bot' ? 'computer' : '');
  const wait = words ?? (x.problem || (!seats.length ? (x.up() ? 'Joining the table…' : 'Looking for the table. Your host needs to have the game open.') : mine ? '' : `Waiting for ${esc(called(seats[0]))} to open the shops.`));
  app.innerHTML = `<div class="home"><h2>${mine ? 'Your table' : `Table ${esc(x.code)}`}</h2>${mine && x.code && seats.length && !words ? `<p class="code">${esc(x.code)}</p><div class="form"><button class="btn go" data-invite>Invite friends</button><p id="said">Friends can use the link, or type this code on the start page.</p></div>` : ''}
    ${wait ? `<p class="joke" style="font-size:21px;text-align:center" role="status">${wait}</p>` : ''}
    <div class="form">${seats.map((q, i) => `<div class="seat ${q.kind}"><b>${q.kind === 'empty' ? 'Empty seat' : esc(called(q))}${q.who ? `<small>${esc(q.name)}</small>` : ''}</b>${mine && ['bot', 'empty'].includes(q.kind) ? `<button class="btn" data-seat="${i}">${q.kind === 'bot' ? 'Remove computer' : 'Add computer'}</button>` : `<span>${what(q, i)}</span>`}</div>`).join('')}
    ${mine && !words && seats.length ? lengths(x.days) : x.days && seats.length ? `<p style="text-align:center">${Object.keys(RULES.lengths).find((k) => RULES.lengths[k] === x.days) ?? ''} game: ${x.days} days</p>` : ''}
    ${mine && !words ? `<button class="btn go" data-open ${ready < 2 ? 'disabled' : ''}>${ready < 2 ? 'You need at least two shops' : 'Open the shops'}</button>` : ''}<button class="btn" data-quit2>${mine ? 'Close the table' : 'Leave'}</button></div></div>`;
}

let evening = '';
/** Some waits open a full sheet by themselves. */
function ask() {
  if (!s) return;
  if (s.phase === 'over' || ['taste', 'keep', 'evening'].includes(s.wait?.what)) $('#toast').classList.remove('on');
  const full = over.classList.contains('full');
  if (full && !waitingFor('evening')) hide();
  if (s.phase === 'over') return finalShown ? null : showFinal();
  if (over.dataset.ask === stopKey && !over.hidden && s.wait?.what !== 'evening') return;
  if (waitingFor('taste')) show(`<div class="sheet" style="text-align:center"><h2>Keith has three to try</h2><p>Keep one. The others go back in your bag.</p><div class="goods" style="--s:78px;grid-template-columns:repeat(${me().hand.length},1fr)">${me().hand.map((t, k) => `<button class="good" data-do="keepOne" data-k="${k}">${tok(t)}${nameOf(t)}</button>`).join('')}</div><div class="end">${bagBtn(me().bag.length, 'Look in your bag')}</div></div>`);
  else if (waitingFor('keep')) show(`<div class="sheet" style="text-align:center"><h2>Caught with the door open!</h2><p>In all the confusion you can only save one of today’s takings.</p>${me().staff.length && s.day < G.daysOf(s) - 1 ? '<p>If you keep the points, you can’t pay your staff tonight, so they’ll strike tomorrow.</p>' : ''}<div class="end"><button class="btn" data-do="keep" data-what="coins">Keep ${coin(me().coinsToday)}<br>coins</button><button class="btn" data-do="keep" data-what="points">Keep ${star(me().pointsToday)}<br>points</button></div><div class="end">${bagBtn(me().bag.length, 'Look in your bag')}</div></div>`);
  if (['taste', 'keep'].includes(s.wait?.what)) over.dataset.ask = stopKey;
  if (waitingFor('evening')) { skipping = false; const y = full ? over.scrollTop : 0, h = eveningHtml(s); if (full && h !== evening) over.innerHTML = h; else if (!full && !sheetOpen) show(h, 'full'); evening = h; over.scrollTop = y; }
  tour();
}

// ---- showing what happened ----
const whoName = (i) => (i === 0 ? 'You' : called(s.players[i]));
async function playEvent(e) {
  const watch = me().open || e.i === 0;
  switch (e.t) {
    case 'dawn': skipping = false; render(); show(`<div class="flip on"><div class="in"><div class="card"><img src="img/street.webp" alt="" style="object-fit:cover"><h3>Day ${s.day + 1}${s.day === G.daysOf(s) - 1 ? ', the last day' : ` of ${G.daysOf(s)}`}</h3><p class="joke">${s.day ? 'The queue is already forming.' : 'You’re open! Someone is at the door.'}</p></div></div></div>`); await pause(1500); hide(); break;
    case 'draw': await playDraw(e.draws, e.morning); break;
    case 'again': case 'reserve': {
      if (e.t === 'reserve') { play('nice'); render(); if (e.i !== 0) toast(`${whoName(e.i)} reserved ${CUSTOMER[e.card].n}`); await pause(e.i ? 500 : 300); }
      render(); if (e.i === 0 && e.token) await playDraw({ 0: [e.token] }); break;
    }
    case 'kept': hide(); play('pop'); render(); break;
    case 'shelve': if (e.i === 0) { fresh.add('s' + (me().shelf.length - 1)); play('pop'); } render(); break;
    case 'full': render(); toast(e.i ? `${whoName(e.i)} ran out of room and closed` : 'Your shelf is full of points and equipment, so you close with full pay'); await pause(1200); break;
    case 'move': play('pop'); render(); break;
    case 'undo': if (e.i === 0) { play('flip'); if (over.classList.contains('full') && s.phase !== 'evening') hide(); } render(); break;
    case 'combine': render(); if (e.i === 0) { play('nice'); toast(`${e.was.map(G.pointsOf).join(' and ')} became ${e.now.map(G.pointsOf).join(' and ')}`); } break;
    case 'throw': play('flip'); render(); if (e.i === 0) toast(`${e.tokens.map(nameOf).join(' and ')} in the bin for today`); break;
    case 'staff': render(); if (e.i === 0) { play('nice'); if (e.id === 'worrier') setTimeout(showPeek, 60); } break;
    case 'close': case 'closeMany': {
      render(); const who = e.who ?? [e.i]; if (who.includes(0)) play('nice');
      toast(e.why === 'empty' ? `${e.i ? whoName(e.i) + ' has' : 'You have'} an empty bag, so the shop closes with full pay` : who.map(whoName).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' closed up safely'); await pause(watch ? 900 : 350); break;
    }
    case 'serve': {
      play('serve'); const from = $(`[data-cust="${e.card}"]`)?.getBoundingClientRect(); render();
      if (from && !skipping) { const f = document.createElement('div'); f.className = 'plus'; f.style.left = Math.min(from.left, innerWidth - 90) + 'px'; f.style.top = from.top + 30 + 'px'; f.innerHTML = coin('+' + e.coins) + star('+' + e.points); document.body.append(f); setTimeout(() => f.remove(), 1000); }
      if (e.i) toast(`${whoName(e.i)} served ${CUSTOMER[e.card].n}`); await pause(e.i ? 600 : 450); break;
    }
    case 'leave': render(); toast(`Nobody was served, so ${CUSTOMER[e.card].n} gave up and went home`); await pause(1200); break;
    case 'flip': await playFlip(e, watch); break;
    case 'saved': { if (!s.wait) hide(); render(); const tool = s.events.map((c) => EVENTS[G.eventOf(c).id].tool).find((t) => s.players[e.i].shelf.includes(t)); if (e.i === 0) { play('win'); show(`<div class="sheet" style="text-align:center;--s:110px;justify-items:center">${tok(tool)}<h2>Saved!</h2><p>${TOKENS[tool][0]} to the rescue. You keep all of today’s coins and points.</p></div>`); await pause(2600); hide(); } else { toast(`${whoName(e.i)} was saved by equipment: ${nameOf(tool).toLowerCase()}`); await pause(900); } break; }
    case 'caught': if (!s.wait) hide(); render(); if (e.i) { toast(`${whoName(e.i)} was caught open and kept the ${e.what}`); await pause(800); } break;
    case 'dusk': eveningReset(e.rows); break;
    case 'night': hide(); break;
    default: render();
  }
}

async function playDraw(draws, morning) {
  const mine = draws[0], rest = Object.keys(draws).filter((i) => +i);
  render();
  if (skipping || !mine) { await pause(350); return; }
  const three = mine.length > 1, t = mine[0], before = new Set(three ? [] : G.servable(s, me()));
  const now = three ? [] : G.servable(s, { ...me(), shelf: [...me().shelf, t] }).filter((c) => !before.has(c));
  const dupes = [...now];
  show(`<div class="reveal"><div class="pull rustle">${bagBack}<div class="disc"><div class="coinflip"><div class="bk"></div>${tok(three ? 'wildt' : t)}</div></div>${bagFront}</div><div class="cap">&nbsp;</div>${rest.length ? `<div class="others">${rest.map((i) => `<div><div class="disc"><div class="coinflip"><div class="bk"></div>${tok(draws[i][0])}</div></div>${esc(called(s.players[i]))}</div>`).join('')}</div>` : ''}</div>`);
  const pull = $('.pull'), disc = $('.pull .disc'), cap = $('.cap');
  const big = s.events.length === RULES.endsOnEvent - 1;
  play('rustle'); await pause(morning ? 320 : 620); if (over.hidden) return;
  pull.classList.remove('rustle'); if (three) { hide(); return; }
  disc.classList.add('up', 'wait'); play('pop'); await pause(morning ? 300 : big ? 1000 : 720);
  disc.classList.remove('wait'); disc.classList.add('show'); over.querySelectorAll('.others .disc').forEach((d) => d.classList.add('show')); play('flip');
  const guards = TOOLS.includes(t) && s.events.map((c) => EVENTS[G.eventOf(c).id]).find((x) => x.tool === t);
  cap.textContent = nameOf(t) + (guards ? `! You’re covered, after the ${guards.name.toLowerCase()}.` : t === 'shelf' ? '! Two more spaces today. Draw again.' : t === 'tray' ? '! Room for another doughnut. Draw again.' : t === 'comein' ? '! Reserve a customer, then draw again.' : '');
  if (dupes.length) {
    await pause(200); play('nice'); cap.innerHTML = `${esc(nameOf(t))}!<br>${dupes.length > 1 ? 'Just what ' + dupes.length + ' customers wanted.' : 'Just what ' + esc(CUSTOMER[dupes[0]].n) + ' wanted.'}`;
    if (!calm) for (let k = 0; k < 26; k++) { const x = document.createElement('i'); x.className = 'spark'; x.style.cssText = `--x:${Math.round(Math.cos(k * 2.4) * (90 + k * 5))}px;--y:${Math.round(Math.sin(k * 2.4) * (80 + k * 4))}px;background:${['#d0335f', '#e9b045', '#5aa7a0', '#fffaf0', '#7b5ea7'][k % 5]}`; pull.append(x); }
  }
  await pause(morning ? 750 : dupes.length ? 1350 : 1000); hide();
}

async function playFlip(e, watch) {
  const event = G.isEvent(e.card), left = RULES.endsOnEvent - s.events.length + (event ? 1 : 0), tense = left === 1 && s.players.some((p) => p.open);
  if (!event) fresh.add(e.card);
  if (skipping || (!watch && !event)) { render(); await pause(250); return; }
  // the queue must not give the card away before it turns over
  const card = event ? eventCard(e.card) : customerCard(e.card, me());
  show(`<div class="flip ${tense ? 'tense' : ''}"><div class="in">${card}<div class="bk"></div></div><div class="cap">${tense && s.round ? 'One more disaster ends the day…' : ''}</div></div>`);
  const f = $('.flip'), here = picturesIn(f, 3000);
  if (tense && watch) { play('thump'); await pause(1150); } else await pause(260);
  await here; if (!f.isConnected) return; // turned over only when its picture is here
  if (event) f.classList.add('slow'); f.classList.add('on'); play('flip');
  if (event) await new Promise((ok) => setTimeout(ok, set.speed === 'test' || skipping ? 20 : 900)); else await pause(300); // a tap can't skip past a disaster unseen
  setTimeout(() => f.classList.add('flat'), event ? 0 : 400);
  if (event) {
    const last = e.nth >= RULES.endsOnEvent; play(last ? 'end' : 'trouble'); f.classList.add('shake');
    const id = G.eventOf(e.card).id, mine = me().open && me().shelf.includes(EVENTS[id].tool);
    $('.cap').textContent = mine ? `Your ${low(EVENTS[id].tool)} has you covered!${last ? ' The day is over.' : ''}` : last ? 'That’s the third. The day is over!' : e.nth === RULES.endsOnEvent - 1 ? 'Two disasters. The next one ends the day.' : 'The first disaster of the day.';
    render(); await pause(last ? 4000 : 3500); // long enough to read the joke; a tap moves on
  } else { $('.cap').textContent = tense && s.round ? 'Phew.' : ''; render(); await pause(tense ? 1000 : 1150); }
  hide();
}

// ---- the table ----
/** This player has all they need for this customer, but has to draw again before serving anyone. */
const readyNext = (c) => waitingFor('decide') && !mode && !s.taken.includes(c) && G.plan(me(), CUSTOMER[c].o)?.missing.length === 0;
function custHtml(c, { inside = false } = {}) {
  const p = me(), x = CUSTOMER[c], can = waitingFor('serve') && G.servable(s, p).includes(c), taken = !inside && s.taken.includes(c);
  const [coins, points] = G.payFor(p, x.o), m = G.plan(p, x.o), close1 = !can && !taken && m?.missing.length === 1 && x.o.length > 1 && (s.wait?.what === 'decide');
  const pickme = !inside && !taken && (waitingFor('reserve') || mode?.id === 'greeter');
  // Nobody can be served until the next draw. That puzzled people, so the cards say it.
  const ready = readyNext(c), noTray = !taken && !mode && (waitingFor('decide') || waitingFor('serve')) && G.needsTray(p, x.o), late = !ready && !noTray && !inside && waitingFor('decide') && !mode && s.arrived?.includes(c);
  const cls = [can && 'can', ready && 'ready', late && 'late', noTray && 'notray', taken && 'held', pickme && 'pickme', close1 && 'close1', fresh.has(c) && 'new'].filter(Boolean).join(' ');
  return `<button class="cust ${cls}" data-cust="${c}" aria-label="${esc(x.n)}, wants ${esc(x.o.map(nameOf).join(', '))}. ${coins} coins, ${points} points."><img src="img/c/${c}-t.webp" alt=""><span class="ord">${x.o.map((t) => tok(t)).join('')}</span><span class="pay">${coin(coins)}${star(points)}</span></button>`;
}
const tiny = (p) => `${p.dough.map((d) => doughImg(d)).join('')}${p.shelf.map((t) => tok(t)).join('')}`;

let drawn = [];
function render() {
  if (!s) return home();
  const p = me(), w = busy() ? null : s.wait?.what, hand = p.hand[0], usable = w === 'decide' || w === 'serve' || w === 'room';
  const token = sel === 'hand' ? hand : sel === null ? null : p.shelf[sel];
  const safe = p.open ? G.coveredBy(s, p) : [], tools = safe.map((id) => EVENTS[id].tool);
  const slots = Array.from({ length: Math.max(p.space ?? RULES.shelf, p.shelf.length) }, (_, k) => {
    const t = p.shelf[k]; if (!t) return '<span class="slot"></span>';
    const picked = sel === k || mode?.picks?.includes(k), dim = (mode?.id === 'improviser' && (!G.isIngredient(t) || G.isWild(t)));
    return `<button class="slot full ${picked ? 'sel' : ''} ${dim ? 'dim' : ''} ${fresh.has('s' + k) ? 'pop' : ''} ${tools.includes(t) ? 'safe' : ''}" data-slot="${k}">${tok(t)}</button>`;
  }).join('');
  const trays = Array.from({ length: Math.max(p.trays ?? RULES.trays, p.dough.length) }, (_, k) => {
    const d = p.dough[k], can = usable && token && G.fits(d ?? [], token) && k <= p.dough.length;
    return `<button class="tray ${can || (mode?.id === 'scraper' && d) ? 'can' : ''}" data-tray="${k}">${d ? doughImg(d) + `<span class="bits">${d.map((t) => tok(t)).join('')}</span>` : can ? 'Start one here' : 'Empty tray'}</button>`;
  }).join('');
  const deckEvents = s.deck.filter(G.isEvent).length;
  const parts = [`<div class="top"><h2>Day ${s.day + 1} <small>of ${G.daysOf(s)}</small></h2>${bagBtn(p.bag.length)}<button class="trouble" data-info="deck" aria-label="Disasters so far today">${Array.from({ length: RULES.endsOnEvent }, (_, k) => (s.events[k] ? `<span class="on ${safe.includes(G.eventOf(s.events[k]).id) ? 'safe' : ''}"><img src="${eventPic(s.events[k])}" alt="${EVENTS[G.eventOf(s.events[k]).id].name}"></span>` : `<span>${k + 1}</span>`)).join('')}</button><button class="menu" data-info="menu" aria-label="Menu"></button></div>`,
  `<div class="street">${s.queue.map((c) => custHtml(c)).join('')}</div>`,
  `<div class="rivals">${s.players.slice(1).map((r, k) => `<button class="rival ${r.open ? '' : 'shut'}" data-rival="${k + 1}"><span class="n"><span>${esc(called(r))}</span>${r.open ? '' : '<span>shut</span>'}</span>${r.who ? `<small>${esc(r.name)}</small>` : ''}<span class="took"><span>${r.served ?? 0} sold</span>${coin(r.coinsToday ?? 0)}${star(r.pointsToday ?? 0)}</span>${r.open ? `<span class="bits">${tiny(r)}</span>` : ''}</button>`).join('')}</div>`,
  `<div class="shop">
    <div class="row takings"><button class="sign" data-info="today">Today ${coin(p.coinsToday ?? 0)}${star(p.pointsToday ?? 0)}</button>${p.reserved.length ? `<div class="inside">${p.reserved.map((c) => custHtml(c, { inside: true })).join('')}</div>` : ''}</div>
    ${p.staff.length || p.specials.length ? `<div class="row" style="flex-wrap:wrap"><div class="crew">${p.staff.map((id) => `<button class="face ${G.works(p, id) ? '' : 'used'}" data-staff="${id}" aria-label="${STAFF[id].name}"><img src="img/s/${id}-t.webp" alt=""></button>`).join('')}</div>${p.specials.map((q) => `<button class="special" data-info="specials" aria-label="House special: ${esc(nameOf(q))}">${q.map((t) => tok(t)).join('')}</button>`).join('')}</div>` : ''}
    <div class="trays">${trays}</div>
    <div class="shelf">${slots}</div>
  </div>`, `<div class="bottom">${bottom(w, p, token, deckEvents)}</div>`];
  // Only what has changed is drawn again, so that a friend's move can't pull a button out from under a finger.
  if (!$('.top', app)) { app.innerHTML = parts.join(''); drawn = parts; }
  else parts.forEach((h, k) => { if (h !== drawn[k]) { app.children[k].outerHTML = h; drawn[k] = h; } });
  fresh = new Set(); refreshBag(s); tour();
}
/** Shows the tour's next tip, if this is its moment. */
function tour() { tip(!s || busy() || mode || s.phase === 'over' || s.wait?.player !== 0 ? null : { s, p: me(), w: s.wait.what }, stopKey); }
const low = (t) => nameOf(t).toLowerCase();
function bottom(w, p, token, deckEvents) {
  const say = (t) => `<div class="say"><span>${t}</span>${w || waits ? undoBtn(p) : ''}</div>`, acts = (h) => `<div class="acts">${h}</div>`, cancel = '<button class="btn wide" data-cancel>Cancel</button>';
  const names = s.waitingOn?.map((i) => esc(called(s.players[i]))) ?? [], waits = !running && names.length ? `Waiting for ${names.join(', ').replace(/, ([^,]*)$/, ' and $1')}${s.phase === 'evening' ? ' to go to bed' : ''}…` : '';
  if (!w && waits) return say(waits) + (p.open === false || s.phase === 'evening' ? '' : acts('<button class="btn wide" disabled>Hold on…</button>'));
  if (!w) return say(p.open === false && s.phase !== 'dawn' ? `You’re closed. ${{ closed: 'Put your feet up.', empty: 'Your bag is empty.', full: 'No room left.' }[p.how] ?? ''}` : '&nbsp;') + acts(p.open === false ? `<button class="btn wide" data-skip ${skipping ? 'disabled' : ''}>Skip to the evening</button>` : '<button class="btn" disabled>Close up</button><span class="odds"></span><button class="btn go bagbtn" disabled>' + miniBag + 'Draw</button>');
  if (mode) {
    if (mode.id === 'tidier') return say('Agnes: tap one or two shelf tokens to put back in your bag.') + acts(`<button class="btn" data-cancel>Cancel</button><span></span><button class="btn teal" data-tidy ${mode.picks.length ? '' : 'disabled'}>Tidy away</button>`);
    if (mode.id === 'greeter') return say('Gary: tap a customer to invite in.') + acts(cancel);
    if (mode.id === 'scraper') return say('Winston: tap a doughnut to scrape something off.') + acts(cancel);
    if (mode.id === 'improviser') return say('Priya: tap a shelf ingredient to swap.') + acts(cancel);
  }
  // Two points tokens on the shelf can become one.
  const q = ['decide', 'serve', 'room'].includes(w) ? G.pointsPair(p) : null, val = (k) => G.pointsOf(k === 'hand' ? p.hand[0] : p.shelf[k]);
  const joinUp = q ? `<button class="btn teal joinup" data-combine="${q.a},${q.b}">${star(val(q.a))}+${star(val(q.b))}<span>Combine into</span>${star(Math.min(q.sum, RULES.biggestPoints))}${q.sum > RULES.biggestPoints ? `+${star(q.sum - RULES.biggestPoints)}` : ''}</button>` : '';
  if (w === 'reserve') return say('<b>Come on in!</b> Tap a customer to reserve for your shop.');
  if (w === 'room') return `<div class="say" style="--s:52px"><button class="slot full ${sel === 'hand' ? 'sel' : ''}" data-slot="hand">${tok(p.hand[0])}</button><span>${token ? (G.isIngredient(token) ? 'Put it on a doughnut, or bin it.' : 'You can’t throw that away.') : q && q.sum <= RULES.biggestPoints ? 'No room on the shelf! Combine some points, or tap a token, then a doughnut or the bin.' : 'No room on the shelf! Tap a token, then a doughnut or the bin.'}</span>${undoBtn(p)}</div>` + joinUp + acts(`<button class="btn wide" data-bin ${token && G.isIngredient(token) ? '' : 'disabled'}>Bin it for today</button>`);
  const chosen = token ? (G.pointsOf(token) ? (G.pointsOf(token) < RULES.biggestPoints ? `${nameOf(token)}: tap another points token to combine them.` : `${nameOf(token)}: as big as they come.`) : G.isWild(token) ? `${nameOf(token)}: tap a tray, then choose what it is.` : G.isIngredient(token) ? `${nameOf(token)}: tap a tray to use it. It stays on that doughnut.` : `${nameOf(token)}: ${TOKENS[token]?.[1].toLowerCase() ?? 'sits on your shelf'}.`) : null;
  if (w === 'serve') { const n = G.servable(s, p).length; return say(chosen ?? (n ? `Tap a glowing customer to serve them.${G.custsFor(s, p).some((c) => G.needsTray(p, CUSTOMER[c].o)) ? ' Someone else is waiting for a free tray.' : ''}` : q ? 'You’ve drawn some points.' : 'One of your staff could help here.')) + joinUp + acts(`<button class="btn wide ${n ? '' : 'teal'}" data-do="doneServing">${n ? 'Leave them for now' : 'Carry on'}</button>`); }
  if (w === 'decide') {
    const last = s.events.length === RULES.endsOnEvent - 1, safe = G.coveredBy(s, p);
    const next = G.custsFor(s, p).filter(readyNext), who = next.length > 1 ? `${next.length} customers` : next.length ? esc(CUSTOMER[next[0]].n) : '';
    return say(chosen ?? (next.length ? `<b>You can make ${next.length > 1 ? `${next.length} of these` : 'this'}</b>${next.every((c) => s.arrived?.includes(c)) ? ', but they’re new: next round.' : `. Draw again to serve ${who}.`}${last && !safe.length ? ' One more disaster ends the day!' : ''}` : safe.length ? `<b>You’re covered.</b> Your ${low(EVENTS[safe[0]].tool)} protects you after today’s ${EVENTS[safe[0]].name.toLowerCase()}.` : last ? `One more disaster ends the day. ${deckEvents} in the next ${s.deck.length} cards.` : p.served ? 'Draw again, or close while it’s going well?' : 'Reach into the bag, or close up?'))
      + joinUp + acts(`<button class="btn" data-do="close">Close up</button><button class="odds" data-info="bag">${p.bag.length}<br>in bag</button><button class="btn go bagbtn" data-do="draw">${miniBag}Draw</button>`);
  }
  return say('&nbsp;');
}

// ---- sheets ----
function sheet(html) { show(`<div class="sheet">${html}</div>`); sheetOpen = true; }
const closeBtn = '<div class="end"><button class="btn" data-close>Close</button></div>';
const countGrid = (tokens) => { const n = {}; for (const t of tokens) n[t] = (n[t] || 0) + 1; return `<div class="goods">${Object.keys(TOKENS).concat(Object.keys(n).filter((t) => !TOKENS[t])).filter((t) => n[t]).map((t) => `<div class="good">${tok(t)}${n[t]} × ${nameOf(t)}</div>`).join('')}</div>`; };
function info(what) {
  if (what === 'help') { if (!s) set.guide = 1; store.set('settings', set); return openGuide(); } // the start page has no game to look at
  const p = me();
  if (what === 'bag') return openBag(s);
  if (what === 'deck') { const n = s.deck.filter(G.isEvent).length; sheet(`<h2>Disasters today</h2><p>${s.events.length ? '' : 'None yet. '}The third one ends the day.</p>${s.events.map((c) => { const x = EVENTS[G.eventOf(c).id], have = p.shelf.includes(x.tool); return `<div class="row" style="--s:44px">${tok(x.tool)}<p><b>${x.name}.</b> ${have ? `You’re covered: your ${low(x.tool)} is on your shelf.` : `Protect yourself with ${{ ext: 'a fire extinguisher', candles: 'emergency candles', pin: 'an extra-large rolling pin', cert: 'a suspiciously clean certificate' }[x.tool]} on your shelf.`}</p></div>`; }).join('')}${s.events.length ? '<p>One match is enough to protect you for the whole day.</p>' : ''}<p>The deck has ${s.deck.length} cards left, and ${n} of them ${n === 1 ? 'is a disaster' : 'are disasters'}.</p>${p.peek ? `<p>Sandra saw what’s next: ${p.peek.map((c) => (G.isEvent(c) ? EVENTS[G.eventOf(c).id].name : CUSTOMER[c].n)).join(', then ')}.</p>` : ''}${closeBtn}`); }
  if (what === 'today') sheet(`<h2>Today so far</h2><p>${p.served} served, for ${p.coinsToday} coins and ${p.pointsToday} points. Close up in time and it’s all yours.</p><p>Your bag holds ${G.bagPoints(p)} points from earlier days.</p>${closeBtn}`);
  if (what === 'specials') sheet(`<h2>House specials</h2><p>A doughnut you sell with both ingredients pays ${RULES.special[0]} more coin and ${RULES.special[1]} more points.</p>${p.specials.map((q) => `<div class="row" style="--s:44px">${q.map((t) => tok(t)).join('')} ${nameOf(q)}</div>`).join('')}${closeBtn}`);
  if (what === 'menu') sheet(`<h2>Menu</h2><div class="end two"><button class="btn" data-info="help">How to play</button><button class="btn" data-tour>Take the tour</button><button class="btn" data-set="sound">Sound: ${set.sound ? 'on' : 'off'}</button><button class="btn" data-set="speed">Speed: ${set.speed}</button></div>
    <label for="notes"><h3>Playtest notes</h3></label><textarea id="notes" rows="4" placeholder="What felt good, slow or confusing?">${esc(store.get('notes', ''))}</textarea>
    <div class="end"><button class="btn teal" data-copy>Copy notes and results</button></div><p id="copied"></p>
    <div class="end"><button class="btn" data-quit>${quitting ? 'Tap again to be sure' : session?.kind === 'host' ? 'Close the table for everyone' : 'Leave this game'}</button><button class="btn go" data-close>Back to the shop</button></div>`);
}
let quitting = false;
function report() {
  const L = [`Sprinkles playtest, day ${s.day + 1} of ${G.daysOf(s)}`, ''];
  for (const p of s.players) { L.push(`${p.who ? `${p.who} at ` : ''}${p.name}${p.human ? '' : ' (computer)'}: staff ${p.staff.join(', ') || 'none'}; specials ${p.specials.map((q) => q.join('+')).join(', ') || 'none'}${p.own.length ? `; bag ${p.own.length} tokens; ${G.bagPoints(p)} points; ${p.coins} coins` : ''}`); p.history.forEach((h, d) => L.push(`  Day ${d + 1}: served ${h.served}, ${h.coins} coins, ${h.points} points, ${h.how}`)); }
  if (s.result) L.push('', 'Final: ' + s.result.map((r) => `${called(s.players[r.i])} ${r.total}`).join(', '));
  return L.concat('', 'Notes: ' + (store.get('notes', '') || 'none')).join('\n');
}
function custSheet(c) {
  const p = me(), o = CUSTOMER[c].o, m = G.plan(p, o), can = waitingFor('serve') && G.servable(s, p).includes(c);
  const reserving = s.queue.includes(c) && !s.taken.includes(c) && (waitingFor('reserve') || mode?.id === 'greeter');
  const need = G.needsTray(p, o) ? 'You have everything for this one, but every tray is full. Free a tray first.' : !m ? 'You need a free tray to make this one.' : m.missing.length ? `You still need: ${m.missing.map((t) => nameOf(t).toLowerCase()).join(', ')}.` : 'You have everything for this one.';
  const late = s.queue.includes(c) && s.arrived?.includes(c), when = !waitingFor('decide') || reserving ? '' : readyNext(c)
    ? `<br><b>Draw again, then you can serve them</b>${p.reserved.includes(c) ? '.' : ', unless another shop reserves them first.'}` : late ? '<br>They’ve only just arrived, so nobody can serve them until after the next draw.' : '<br>You serve customers after each draw.';
  show(`<div class="flip on"><div class="in">${customerCard(c, p)}</div><div class="cap" style="min-height:0">${need}${when}</div><div class="end">${can ? `<button class="btn go" data-serve="${c}">Serve</button>` : ''}${reserving ? `<button class="btn go" data-reserve="${c}">Reserve</button>` : ''}<button class="btn" data-close>${reserving ? 'Not this one' : 'Close'}</button></div></div>`);
  sheetOpen = true;
}
function staffSheet(id) {
  const p = me(), w = s.wait?.what, ok = !busy() && G.works(p, id) && ({ taster: w === 'decide', scraper: (w === 'decide' || w === 'serve') && p.dough.length && p.shelf.length < p.space, tidier: (w === 'decide' || w === 'serve' || w === 'room') && p.shelf.length, greeter: w === 'decide', worrier: w === 'decide', improviser: (w === 'decide' || w === 'serve') && p.shelf.some((t) => INGREDIENTS.includes(t)) })[id];
  const why = p.strike.includes(id) ? 'On strike today, because of the wages.' : p.used.includes(id) ? 'Finished for today.' : ok ? '' : 'Not at the moment.';
  show(`<div class="flip on"><div class="in">${staffCard(id)}</div>${why ? `<div class="cap" style="min-height:0">${why}</div>` : ''}<div class="end">${ok ? `<button class="btn teal" data-use="${id}">Use now</button>` : ''}<button class="btn" data-close>Close</button></div></div>`);
  sheetOpen = true;
}
function rivalSheet(i) {
  const r = s.players[i];
  sheet(`<h2>${esc(r.name)}</h2>${r.who ? `<p>Run by ${esc(r.who)}.</p>` : ''}<p>${r.open ? 'Open' : 'Closed'} today. ${r.served} served, for ${r.coinsToday} coins and ${r.pointsToday} points.</p>${r.dough.length || r.shelf.length ? `<h3>On the go</h3><div class="row bits" style="--s:40px;flex-wrap:wrap">${r.dough.map((d) => `<span style="width:52px">${doughImg(d)}</span>`).join('')}${r.shelf.map((t) => tok(t)).join('')}</div>` : ''}${r.reserved.length ? `<p>Reserved: ${r.reserved.map((c) => esc(CUSTOMER[c].n)).join(', ')}</p>` : ''}<p>Staff: ${r.staff.map((id) => STAFF[id].name + (r.strike.includes(id) ? ' (on strike)' : '')).join(', ') || 'none yet'}.</p><p>House specials: ${r.specials.map(nameOf).join('; ') || 'none yet'}.</p>${closeBtn}`);
}

// ---- the final count ----
async function showFinal() {
  closeBag(); finalShown = true; rematch = false; const at = table; // not s: the same ending often arrives twice, and again when a friend reconnects
  show(`<div class="sheet"><h2 style="text-align:center">Empty the bags!</h2><div class="count">${s.result.map((r) => `<div class="line" data-r="${r.i}"><span>${esc(called(s.players[r.i]))}${s.players[r.i].who ? `<small>${esc(s.players[r.i].name)}</small>` : ''}</span><strong>0</strong><div class="bits"></div></div>`).join('')}</div><div id="done"></div></div>`);
  skipping = false;
  const piles = s.result.map((r) => s.players[r.i].own.filter((t) => G.pointsOf(t)).sort(() => Math.random() - 0.5)), sum = s.result.map(() => 0);
  for (let k = 0; k < Math.max(...piles.map((x) => x.length)); k++) {
    piles.forEach((x, i) => { if (!x[k]) return; const el = $(`[data-r="${i}"]`); if (!el) return; sum[i] += G.pointsOf(x[k]); $('.bits', el).insertAdjacentHTML('beforeend', tok(x[k], 'in')); $('strong', el).textContent = sum[i]; });
    play('pop'); await pause(430); if (at !== table) return;
  }
  await pause(500); if (at !== table) return;
  for (const r of s.result) { const el = $(`[data-r="${r.i}"]`); if (el && r.swapped) { $('.bits', el).insertAdjacentHTML('beforeend', `<span class="row in tok" style="width:auto">${coin(r.coins)}&nbsp;+${r.swapped}</span>`); $('strong', el).textContent = r.total; } }
  play('win'); const r = results(s);
  $('#done').innerHTML = `<h2 style="text-align:center;margin:8px 0 12px">${esc(r.headline)}</h2><button class="btn go" data-results style="width:100%">See how it went</button>`;
  $('#done h2').scrollIntoView({ block: 'center', behavior: 'smooth' }); quitting = true;
}
let picture = null, rematch = false; // the picture to share; and whether the host has set up another game
const leaveBtn = () => (session.kind === 'host' ? '<button class="btn go" data-again>Play again together</button><button class="btn" data-quit>Close the table</button>' : rematch ? '<button class="btn go" data-rematch>Play again</button>' : `<button class="btn go" data-quit>${session.kind === 'guest' ? 'Leave the table' : 'New game'}</button>`);
function showResults() {
  const r = results(s), told = r.rows.every((x) => x.trouble !== null), mine = r.rows.find((x) => x.i === 0);
  const row = (label, f) => `<tr><th scope="row">${label}</th>${r.rows.map((x) => `<td>${f(x)}</td>`).join('')}</tr>`;
  show(`<div class="sheet results"><h2>${mine.won ? (r.rows.filter((x) => x.won).length > 1 ? 'A tie at the top!' : 'You win! Doughnuts all round.') : esc(r.headline)}</h2>
    <ol class="places">${r.rows.map((x) => `<li class="${x.won ? 'won' : ''}"><span class="pl">${x.place}</span><span><b>${esc(x.name)}</b>${x.shop ? `<small>${esc(x.shop)}</small>` : ''}<i>${esc(x.title)}</i><small>${esc(x.why)}</small></span><span class="${x.total > 99 ? 'big' : ''}">${star(x.total)}</span></li>`).join('')}</ol>
    <h3>How it went</h3><table class="tale ${r.rows.length > 3 ? 'four' : ''}"><thead><tr><td></td>${r.rows.map((x) => `<th scope="col">${esc(x.name)}</th>`).join('')}</tr></thead><tbody>
      ${row('Customers served', (x) => x.served)}
      ${row('Best day', (x) => (x.best ? `${star(x.best.points)}<small>day ${x.best.day}</small>` : '–'))}
      ${told ? row('Disasters while open', (x) => x.trouble) : ''}
      ${row('Caught open', (x) => x.caught)}
      ${row('Saved by equipment', (x) => x.saved)}
      ${told ? row('Ingredients binned', (x) => x.binned) : ''}
      ${told ? row('Sold most', (x) => (x.fav ? `${doughImg(x.fav.o)}<small>${doughnutName(x.fav.o)}, ${x.fav.n}</small>` : '–')) : ''}
      ${told ? row('Best customer', (x) => (x.regular ? `<img class="who" src="img/c/${x.regular.what}-t.webp" alt=""><small>${esc(CUSTOMER[x.regular.what].n)}, ${times(x.regular.n)}</small>` : '–')) : ''}
    </tbody></table>
    <div id="pic"><p>Drawing a picture to share…</p></div>
    <div id="done" class="end stack">${leaveBtn()}</div>
    ${moreGames}
    <details><summary>Playtest notes</summary><label for="notes">What felt good, slow or confusing?</label><textarea id="notes" rows="3">${esc(store.get('notes', ''))}</textarea><button class="btn teal" data-copy>Copy notes and results</button><p id="copied"></p></details></div>`);
  over.scrollTop = 0; quitting = true; drawPicture(r);
}
/** If anything goes wrong with the full page, there are still scores and a way out. */
function plainResults() { sheet(`<h2>Final scores</h2>${s.result.slice().sort((a, b) => b.total - a.total).map((r) => `<div class="row" style="justify-content:space-between"><b>${esc(called(s.players[r.i]))}</b>${star(r.total)}</div>`).join('')}<div id="done" class="end stack">${leaveBtn()}</div>`); quitting = true; }
async function drawPicture(r) {
  try {
    const blob = await poster(r); if (picture) URL.revokeObjectURL(picture.url);
    picture = { blob, url: URL.createObjectURL(blob), text: posterText(r), name: 'sprinkles-scores.jpg' };
    const el = $('#pic'); if (el) el.innerHTML = `<h3>Show your friends</h3><img src="${picture.url}" alt="${esc(posterAlt(r))}"><div class="end"><button class="btn teal" data-sharepic>Share</button><button class="btn" data-savepic>Save picture</button></div><p id="sent" role="status"></p>`;
  } catch { $('#pic')?.remove(); }
}

// ---- the front door ----
const moreGames = '<a class="more" href="https://marktinsley-gif.github.io/board-games.html" target="_blank" rel="noopener"><b>Like this? Play my other games</b><span>More from Mark, who made Sprinkles <span aria-hidden="true">↗</span></span></a>';
function home() {
  clearTip();
  const old = G.restore(store.get('game', null)), ok = !!old, code = invitedTo(), online = canPlayOnline() && HERE;
  const h = store.get('host', null), table = online && h?.table && Date.now() - h.at < 864e5 && (!h.game || h.game.version === G.VERSION) ? h : null;
  const name = `<label for="who">Your name</label><input type="text" id="who" maxlength="18" autocomplete="off" value="${esc(set.who ?? '')}"><label for="shopname">Your shop’s name</label><input type="text" id="shopname" maxlength="18" autocomplete="off" value="${esc(set.name)}">`;
  // Someone new sees the way in at the top; afterwards it moves down with the other extras.
  const teach = '<button class="btn" data-info="help">How to play</button>', top = set.guide || old || table ? '' : teach.replace('How', 'New here? How');
  const last = `${top ? '' : teach}${online && canInstall() ? '<button class="btn" data-install>Install as an app</button>' : ''}`;
  if (code && online) { app.innerHTML = `<div class="home"><h1>Sprinkles</h1><img src="img/back.webp" alt="Sprinkles: A Game of Doughnuts and Minor Disasters"><div class="form"><h2 style="text-align:center">You’re invited to table ${code}</h2>${top}${name}<button class="btn go" data-join="${code}">Join the table</button><button class="btn" data-nojoin>Play something else</button>${last}</div></div>`; return; }
  app.innerHTML = `<div class="home"><h1>Sprinkles: A Game of Doughnuts and Minor Disasters</h1><img src="img/back.webp" alt="Sprinkles: A Game of Doughnuts and Minor Disasters"><div class="form">
    ${table ? `<button class="btn go" data-reopen>Go back to your table, ${esc(table.table.code)}</button>` : ''}${ok ? `<button class="btn go" data-resume>Carry on with day ${old.day + 1}</button>` : ''}
    ${top}${name}
    ${online ? `<h2>With friends</h2><button class="btn ${ok || table ? '' : 'go'}" data-host>Host a table</button><div class="codes"><input type="text" id="code" aria-label="Table code" placeholder="Table code" maxlength="7" autocomplete="off" autocapitalize="characters"><button class="btn" data-code>Join</button></div><h2>On your own</h2>` : ''}
    <span>Computer shops to play against</span><div class="seg">${[1, 2, 3].map((n) => `<button class="btn" data-rivals="${n}" aria-pressed="${set.rivals === n}">${n}</button>`).join('')}</div>
    ${lengths(set.days)}
    <button class="btn ${ok || table || online ? '' : 'go'}" data-start>${ok ? 'Start a new game' : 'Open the shop'}</button>${last}${moreGames}</div></div>`;
}
const keepName = () => { const v = $('#shopname')?.value; if (v !== undefined) { set.name = cleanName(v) || 'My shop'; store.set('settings', set); } const w = $('#who')?.value; if (w !== undefined) { set.who = cleanName(w); store.set('settings', set); } };
// Friends need to know who is who, so a name is asked for before playing together.
const named = () => { keepName(); if (set.who) return true; toast('Add your name first'); $('#who')?.focus(); return false; };

// ---- taps ----
document.addEventListener('input', (e) => { if (e.target.id === 'notes') store.set('notes', e.target.value); if (e.target.id === 'who') { set.who = cleanName(e.target.value); store.set('settings', set); } if (e.target.id === 'shopname') { set.name = cleanName(e.target.value) || 'My shop'; store.set('settings', set); } });
document.addEventListener('click', (ev) => {
  wake();
  const b = ev.target.closest('button'), d = b?.dataset; if (sheetOpen && ev.target === over) { hide(); return; }
  if (!b) return;
  if ('start' in d) { keepName(); begin(new Solo(G.newGame({ names: [set.name, ...SHOPS.slice(0, set.rivals)], people: [set.who ?? ''], humans: [true], days: set.days }), on, store)); return session.start(); }
  if ('resume' in d) { keepName(); begin(new Solo(G.restore(store.get('game', null)), on, store)); return session.start(); }
  if ('host' in d) return named() ? void host() : null;
  if ('reopen' in d) return void host(store.get('host', null));
  if (d.join) return named() ? void join(d.join) : null;
  if ('code' in d) { if (!named()) return; const c = normalCode($('#code').value); return c ? void join(c) : toast('Table codes have five letters or numbers'); }
  if ('nojoin' in d) { markTable(null); return home(); }
  if ('install' in d) return void install().then((ok) => ok || sheet(installHtml() + closeBtn));
  if ('invite' in d) return void shareText(inviteText(session.code, set.who)).then((how) => { const el = $('#said'); if (el && how !== 'cancelled') el.textContent = { shared: 'Sent.', copied: 'Invitation copied. Paste it to your friends.', failed: 'Copying was blocked. Give friends the code instead.' }[how]; });
  if (d.seat) return session.table.toggle(+d.seat);
  if ('open' in d) return session.start();
  if ('results' in d) { try { showResults(); } catch (e) { console.error(e); plainResults(); } return; }
  if ('rematch' in d) { table++; s = null; finalShown = false; hide(); return lobby(); }
  if ('sharepic' in d || 'savepic' in d) {
    const p = picture, say = (t) => { const el = $('#sent'); if (el) el.textContent = t; }, saved = 'Look for sprinkles-scores.jpg in your downloads. If it isn’t there, press and hold the picture above to save it.';
    if (!p) return;
    if ('savepic' in d) { savePicture(p.url, p.name); return say(saved); }
    return void sharePicture(p.blob, p.name, p.text).then((how) => { if (how === 'failed') { savePicture(p.url, p.name); say('This browser can’t share pictures, so it’s being saved instead. ' + saved); } });
  }
  if ('again' in d) { const x = session; begin(x); return x.again(); }
  if ('quit2' in d) return leave();
  if (d.length) { keepName(); set.days = +d.length; store.set('settings', set); return session?.kind === 'host' ? session.table.setDays(set.days) : home(); }
  if (d.rivals) { keepName(); set.rivals = +d.rivals; store.set('settings', set); return home(); }
  if ('close' in d) return hide();
  if (d.info) { quitting = false; return info(d.info); }
  if (d.set) { if (d.set === 'sound') sound.on = set.sound = !set.sound; else set.speed = set.speed === 'normal' ? 'quick' : 'normal'; store.set('settings', set); return info('menu'); }
  if ('copy' in d) { const text = report(), say = (t) => { const el = $('#copied'); if (el) el.textContent = t; }; const fail = () => { const n = $('#notes'); if (n) { n.value = text; n.select(); } say('Copying was blocked, so the report is in the box above. Copy it from there.'); }; try { navigator.clipboard.writeText(text).then(() => say('Copied. Paste it into a message.'), fail); } catch { fail(); } return; }
  if ('quit' in d) { if (!quitting) { quitting = true; return info('menu'); } return leave(); }
  if (!s) return;
  if (d.tip) { if (d.tip === 'ok') gotIt(); else { skipTour(); toast('Tour skipped. It’s in the menu if you want it again.'); } return; }
  if ('tour' in d) { hide(); restartTour(); render(); return ask(); }
  if ('skip' in d) { skipping = true; hurry?.(); b.disabled = true; return; }
  if (d.rival) return busy() ? null : rivalSheet(+d.rival);
  if (d.staff) return busy() ? null : staffSheet(d.staff);
  if (busy()) return;
  if (b.closest('.even') && !d.do) { if (eveningTap(s, d, (a) => { play('pop'); doIt(a); })) ask(); return; }
  if (d.use) { hide(); if (d.use === 'taster') return void doIt({ do: 'taster' }); if (d.use === 'worrier') return void doIt({ do: 'worrier' }); sel = null; mode = { id: d.use, picks: [] }; return render(); }
  if ('cancel' in d) { mode = null; return render(); }
  if (d.into) { hide(); const from = mode.from; mode = null; return void doIt({ do: 'improviser', from, into: d.into }); }
  if (d.scrape) { hide(); const dough = mode.dough; mode = null; return void doIt({ do: 'scraper', dough, index: +d.scrape }); }
  if ('tidy' in d) { const indexes = mode.picks; mode = null; return void doIt({ do: 'tidier', indexes }); }
  if (d.do) { if (!b.closest('.even')) hide(); mode = null; return void doIt({ do: d.do, index: +d.k, what: d.what }); }
  if (d.combine) { const [a, b] = d.combine.split(',').map((k) => (k === 'hand' ? k : +k)); return void doIt({ do: 'combine', a, b }); }
  if (d.serve) { hide(); return void doIt({ do: 'serve', card: d.serve }); }
  if (d.reserve) { hide(); mode = null; return void doIt({ do: 'reserve', card: d.reserve }); }
  if (d.cust) return waitingFor('serve') && !mode && G.servable(s, me()).includes(d.cust) ? void doIt({ do: 'serve', card: d.cust }) : custSheet(d.cust);
  if (d.as) { hide(); return void doIt({ do: 'move', from: sel, to: +d.at, as: d.as }); }
  if ('bin' in d) return void doIt({ do: 'throw', from: sel });
  if (d.slot) return tapSlot(d.slot === 'hand' ? 'hand' : +d.slot);
  if (d.tray) return tapTray(+d.tray);
});
function showPeek() { const p = me(); if (!p.peek) return; show(`<div class="sheet"><h2>Sandra has a feeling</h2><p>The next two cards, in order:</p><div class="row" style="align-items:stretch">${p.peek.map((c) => (G.isEvent(c) ? `<div class="good" style="flex:1"><img src="${eventPic(c)}" alt=""><b>${EVENTS[G.eventOf(c).id].name}</b></div>` : `<div class="good" style="flex:1"><img src="img/c/${c}.webp" alt=""><b>${esc(CUSTOMER[c].n)}</b></div>`)).join('')}</div>${closeBtn}</div>`); sheetOpen = true; }
function tapSlot(k) {
  const p = me(), t = k === 'hand' ? p.hand[0] : p.shelf[k];
  if (mode?.id === 'tidier' && k !== 'hand') { mode.picks = mode.picks.includes(k) ? mode.picks.filter((x) => x !== k) : [...mode.picks, k].slice(-2); return render(); }
  if (mode?.id === 'improviser' && INGREDIENTS.includes(t)) { mode.from = k; const others = [FILLINGS, GLAZES, TOPPINGS].find((a) => a.includes(t)).filter((x) => x !== t); return sheet(`<h2>Close enough</h2><p>Swap ${nameOf(t).toLowerCase()} for:</p><div class="goods" style="--s:70px;grid-template-columns:1fr 1fr">${others.map((x) => `<button class="good" data-into="${x}">${tok(x)}${nameOf(x)}</button>`).join('')}</div>${closeBtn}`); }
  if (mode) return;
  const from = sel === null || sel === k ? 0 : G.pointsOf(sel === 'hand' ? p.hand[0] : p.shelf[sel]), here = G.pointsOf(t), top = RULES.biggestPoints;
  if (from && here && from < top && here < top && ['decide', 'serve', 'room'].includes(s.wait?.what)) return void doIt({ do: 'combine', a: sel, b: k });
  sel = sel === k ? null : k; render();
}
function tapTray(k) {
  const p = me(), d = p.dough[k];
  if (mode?.id === 'scraper') { if (!d) return; mode.dough = k; return sheet(`<h2>Scrape off what?</h2><div class="goods" style="--s:70px">${d.map((t, i) => `<button class="good" data-scrape="${i}">${tok(t)}${nameOf(t)}</button>`).join('')}</div>${closeBtn}`); }
  if (sel !== null) {
    const t = sel === 'hand' ? p.hand[0] : p.shelf[sel], to = Math.min(k, p.dough.length), list = G.isWild(t) ? G.couldBe(p.dough[to] ?? [], t) : [];
    if (!list.length) return void doIt({ do: 'move', from: sel, to });
    return sheet(`<h2>What is it?</h2><p>Choose what your ${nameOf(t).toLowerCase()} will be. It stays that way on this doughnut.</p><div class="goods" style="--s:70px;grid-template-columns:repeat(${list.length},1fr)">${list.map((x) => `<button class="good" data-as="${x}" data-at="${to}">${tok(x)}${nameOf(x)}</button>`).join('')}</div>${closeBtn.replace('Close', 'Not yet')}`);
  }
  if (d) sheet(`<h2>On this tray</h2><div style="width:150px;margin:auto">${doughImg(d)}</div><div class="goods">${d.map((t) => `<div class="good">${tok(t)}${nameOf(t)}</div>`).join('')}</div><p>${waitingFor('room') ? 'Bin the whole doughnut to free the tray.' : 'Everything here stays on this doughnut.'}</p><div class="end">${waitingFor('room') ? `<button class="btn" data-bindough="${k}">Bin the doughnut</button>` : ''}<button class="btn" data-close>Close</button></div>`);
  else toast('Tap a token on your shelf first');
}
document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-bindough]'); if (b) { hide(); doIt({ do: 'throw', dough: +b.dataset.bindough }); } });

watchInstall(() => { if (!session) home(); });
if (location.hostname === 'localhost') window.dbg = { get s() { return s; }, get running() { return running; }, get session() { return session; }, G, RULES, set, on, frames: () => frames.length };
// A reload goes straight back to the table this tab was at.
if (canPlayOnline() && flag('hosting') && store.get('host', null)) host(store.get('host', null));
else if (canPlayOnline() && flag('joined') && flag('joined') === invitedTo()) join(invitedTo());
else home();
const look = location.hostname.endsWith('github.io') ? installUpdates(() => !session && !guideOpen()) : null;
