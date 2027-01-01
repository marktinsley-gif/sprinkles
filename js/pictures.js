// Fetches card pictures before they are needed, and keeps hold of them. A card only turns over once, so a picture that
// is still on its way, or that a poor connection has dropped, would leave a gap on it.
import { EVENTS } from './rules.js';
import { CUSTOMER } from './customers.js';

const kept = new Map(); // address: { img, ready }
const once = (src) => new Promise((ok) => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => ok(null); img.src = src; });
const later = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** Resolves to true once the picture is here. Tries three times, and starts afresh if asked again after that. */
export function fetchPicture(src) {
  if (!kept.has(src)) kept.set(src, (async () => {
    for (const wait of [0, 400, 1500]) { await later(wait); const img = await once(src); if (img) { fetchPicture.held.push(img); return true; } }
    kept.delete(src); return false;
  })());
  return kept.get(src);
}
fetchPicture.held = []; // the browser may forget a picture that nothing refers to
/** The pictures in el, for at most ms. One that failed is asked for again, and shown if it comes. */
export function picturesIn(el, ms) {
  const all = [...el.querySelectorAll('img')].map(async (i) => {
    const src = i.getAttribute('src');
    if (i.complete && i.naturalWidth) return;
    if (await fetchPicture(src) && !i.naturalWidth) { i.src = src; await i.decode?.().catch(() => {}); }
  });
  return Promise.race([Promise.all(all), later(ms)]);
}
let begun = false;
/** Disasters first, as any card could be one. Then the customers, one at a time so as not to slow the game. */
export async function fetchAll() {
  if (begun) return; begun = true;
  await Promise.all(['img/back.webp', ...Object.keys(EVENTS).flatMap((id) => ['', '-2', '-3'].map((n) => `img/e/${id}${n}.webp`))].map(fetchPicture));
  for (const c of Object.keys(CUSTOMER)) await fetchPicture(`img/c/${c}.webp`);
}
