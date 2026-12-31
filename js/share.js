// Passing links on to friends: the phone's own share sheet where there is one, otherwise the clipboard.
import { normalCode } from './online.js';
export const invitedTo = () => normalCode(new URLSearchParams(location.search).get('table'));
/** Puts a table's code in the address, so that reloading the page offers the same seat again, or takes it out (null). */
export function markTable(code) { const u = new URL(location.href); if (code) u.searchParams.set('table', code); else u.searchParams.delete('table'); history.replaceState(null, '', u); }
/** Invitations go through join/, which has its own picture for WhatsApp and passes friends on. */
export function inviteLink(code) { const u = new URL('join/', location.href.split(/[?#]/)[0]); u.search = location.search; u.searchParams.set('table', code); u.hash = ''; return u.href; }
/** Resolves to 'shared', 'copied', 'cancelled' or 'failed'. */
export async function shareText(text) {
  if (typeof navigator.share === 'function') { try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; } }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'failed'; }
}
/** Hands a picture to the phone's share menu. Call it straight from a tap. Resolves to 'shared', 'cancelled' or 'failed'. */
export async function sharePicture(blob, name, text) {
  const files = [new File([blob], name, { type: blob.type })];
  if (!navigator.canShare?.({ files })) return 'failed';
  try { await navigator.share({ files, text }); return 'shared'; } catch (e) { return e?.name === 'AbortError' ? 'cancelled' : 'failed'; }
}
export function savePicture(url, name) { const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); }
export const inviteText = (code, who) => `${who ? `${who} has invited you to play Sprinkles! ` : 'You’re invited to play Sprinkles! '}Come and run a doughnut shop. This link takes you straight to the table: ${inviteLink(code)}\n\nIf it asks for a table code, it’s ${code}.`;
