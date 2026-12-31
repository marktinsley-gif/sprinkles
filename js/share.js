// Passing links on to friends: the phone's own share sheet where there is one, otherwise the clipboard.
import { normalCode } from './online.js';
export const invitedTo = () => normalCode(new URLSearchParams(location.search).get('table'));
/** Puts a table's code in the address, so that reloading the page offers the same seat again, or takes it out (null). */
export function markTable(code) { const u = new URL(location.href); if (code) u.searchParams.set('table', code); else u.searchParams.delete('table'); history.replaceState(null, '', u); }
export function inviteLink(code) { const u = new URL(location.href); u.searchParams.set('table', code); u.hash = ''; return u.href; }
/** Resolves to 'shared', 'copied', 'cancelled' or 'failed'. */
export async function shareText(text) {
  if (typeof navigator.share === 'function') { try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; } }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'failed'; }
}
export const inviteText = (code) => `Come and run a doughnut shop with me. This link takes you straight to my table: ${inviteLink(code)}\n\nIf it asks for a table code, it’s ${code}.`;
