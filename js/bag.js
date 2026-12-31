// A look in your own bag. It can be opened in every phase, and sits above everything else, so that neither
// a friend's move nor the next choice can close it. It keeps itself up to date while it is open.
import { INGREDIENTS, WILDS, TOOLS } from './rules.js';
import { pointsOf } from './engine.js';
import { tok, nameOf } from './art.js';

let el = null, shown = '';
const ORDER = [...INGREDIENTS, ...WILDS, 'shelf', 'tray', 'comein', ...TOOLS]; // then points, smallest first
function html(s) {
  const { bag } = s.players[0], n = (t) => bag.filter((x) => x === t).length, night = s.phase === 'evening';
  const points = [...new Set(bag.filter(pointsOf))].sort((a, b) => pointsOf(a) - pointsOf(b));
  const list = [...ORDER.filter(n), ...points];
  const count = `${bag.length} token${bag.length === 1 ? '' : 's'}`;
  const words = !bag.length ? 'Nothing left. Your bag is empty.' : night ? `Everything is back in, ready for tomorrow: ${count}.` : `${count} left. Each is equally likely to come out next.`;
  return `<div class="sheet"><h2 tabindex="-1">${night ? 'Your bag' : 'Still in your bag'}</h2><p>${words}</p><div class="goods">${list.map((t) => `<div class="good">${tok(t)}${n(t)} × ${nameOf(t)}</div>`).join('')}</div><div class="end"><button class="btn go" data-shutbag>Close</button></div></div>`;
}
export function closeBag() { if (el) el.remove(); el = null; }
/** Called after every drawing of the table. */
export function refreshBag(s) {
  if (!el) return;
  if (!s || s.phase === 'over') { closeBag(); return; }
  const h = html(s);
  if (h === shown) return;
  const y = el.firstChild ? el.firstChild.scrollTop : 0;
  shown = h; el.innerHTML = h; el.firstChild.scrollTop = y;
}
export function openBag(s) {
  if (el) return;
  el = document.createElement('div'); el.id = 'bag'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Your bag');
  document.body.append(el);
  el.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === el || e.target.closest('[data-shutbag]')) closeBag(); });
  shown = ''; refreshBag(s);
  if (el) el.querySelector('h2').focus({ preventScroll: true });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBag(); });
