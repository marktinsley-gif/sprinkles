// Playing on several devices. One device hosts: it runs the real game and the computer players, and
// checks every move. Friends connect straight to it with PeerJS (WebRTC); PeerJS's free public server
// only introduces the devices. Each friend is sent their own view of the game, without the order of the
// deck or what is in anybody else's bag. Taken from Not to Yield, and changed to fit.
//
// For local tests, ?peerserver=host:port points at a private PeerJS server, and &beat=ms hurries the heartbeat.
import { RULES } from './rules.js';

export const PROTOCOL = 11; // raise this whenever the rules, the maps or these messages change
const PREFIX = 'sprinkles-table-';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BEAT_MS = +new URLSearchParams(globalThis.location?.search).get('beat') || 4000; // both ends say "still here" this often: a page that dies sends no goodbye
const MISSED_BEATS = 3; // a friend who hears nothing for this many beats connects again
const SILENT_BEATS = 15; // the host counts a friend as gone after a minute, so a glance at another app is fine
export const AWAY_MS = BEAT_MS * 3.75; // then the computer takes over their turns

export const makeCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), (n) => ALPHABET[n % ALPHABET.length]).join('');
export function normalCode(t) {
  const c = String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 5 && [...c].every((x) => ALPHABET.includes(x)) ? c : null;
}
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
export const cleanName = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>&"`\\]/g, '').replace(/'/g, '’').trim().slice(0, 18);
export const canPlayOnline = () => typeof globalThis.Peer === 'function' && typeof RTCPeerConnection === 'function';

function options() {
  const at = new URLSearchParams(location.search).get('peerserver');
  if (!at) return { debug: 0 };
  const [host, port] = at.split(':');
  return { debug: 0, host, port: +port || 9000, path: '/', secure: false };
}
/** Reads a message. Text from another device loses anything that could be read as HTML. */
function read(text) {
  if (typeof text !== 'string' || text.length > 400000) return null;
  try {
    const m = JSON.parse(text, (k, v) => (typeof v === 'string' ? v.replace(/[<>&"`]/g, '') : v));
    return m && typeof m === 'object' && typeof m.t === 'string' ? m : null;
  } catch { return null; }
}
function opened(peer) {
  return new Promise((yes, no) => {
    const late = setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'network' })), 15000);
    peer.once('open', () => { clearTimeout(late); yes(); });
    peer.once('error', (e) => { clearTimeout(late); no(Object.assign(new Error(e?.message), { code: e?.type === 'unavailable-id' ? 'taken' : 'network' })); });
  });
}

/** The host's end. on.data(id, message), on.gone(id), on.status(). */
export async function hostRoom(code, on) {
  const peer = new Peer(PREFIX + code.toLowerCase(), options());
  try { await opened(peer); } catch (e) { peer.destroy(); throw e; }
  const conns = new Map(), silent = new Map();
  const drop = (id) => { const c = conns.get(id); if (!c) return; conns.delete(id); silent.delete(id); c.close(); on.gone(id); };
  const send = (id, m) => { const c = conns.get(id); if (c?.open) c.send(JSON.stringify(m)); };
  // Counted in the host's own beats, not by the clock: if the host's device sleeps, its friends haven't left.
  const beat = setInterval(() => { for (const id of [...conns.keys()]) { send(id, { t: 'beat' }); const n = (silent.get(id) ?? 0) + 1; silent.set(id, n); if (n > SILENT_BEATS) drop(id); } }, BEAT_MS);
  peer.on('connection', (c) => {
    c.on('open', () => { conns.get(c.peer)?.close(); conns.set(c.peer, c); silent.set(c.peer, 0); });
    c.on('data', (d) => { if (conns.get(c.peer) !== c) return; silent.set(c.peer, 0); const m = read(d); if (m && m.t !== 'beat') on.data(c.peer, m); });
    const gone = () => { if (conns.get(c.peer) === c) { conns.delete(c.peer); silent.delete(c.peer); on.gone(c.peer); } };
    c.on('close', gone); c.on('error', gone);
  });
  // Losing the introduction server keeps the friends already here; get it back for new ones.
  let up = true;
  peer.on('disconnected', () => { up = false; on.status(); setTimeout(() => !peer.destroyed && peer.reconnect(), 2000); });
  peer.on('open', () => { up = true; on.status(); });
  peer.on('error', () => {});
  return { send, drop, up: () => up && !peer.destroyed, close() { clearInterval(beat); peer.destroy(); } };
}

/** A friend's end. on.open(), on.data(message), on.status(). Keeps trying until close(). */
export async function joinRoom(code, on) {
  const peer = new Peer(options());
  try { await opened(peer); } catch (e) { peer.destroy(); throw e; }
  let conn = null, closed = false, retry = null, missed = null;
  const connect = () => {
    if (closed) return;
    clearTimeout(retry); missed = null;
    const old = conn, c = peer.disconnected ? null : peer.connect(PREFIX + code.toLowerCase(), { reliable: true });
    conn = c; old?.close();
    retry = setTimeout(connect, 12000); // a host that has just vanished may never answer
    if (!c) return;
    c.on('open', () => { if (conn !== c) return; clearTimeout(retry); missed = 0; on.open(); on.status(); });
    c.on('data', (d) => { if (conn !== c) return; missed = 0; const m = read(d); if (!m) return; if (m.t === 'beat') c.send('{"t":"beat"}'); else on.data(m); });
    c.on('close', () => { if (conn !== c) return; missed = null; clearTimeout(retry); retry = setTimeout(connect, 3000); on.status(); });
  };
  const watch = setInterval(() => { if (missed !== null && ++missed > MISSED_BEATS) { connect(); on.status(); } }, BEAT_MS);
  peer.on('error', (e) => { if (e?.type === 'peer-unavailable') { clearTimeout(retry); retry = setTimeout(connect, 3000); on.status(); } });
  peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 2000));
  connect();
  const up = () => !!conn?.open;
  return { up, send(m) { if (!up()) return false; conn.send(JSON.stringify(m)); return true; }, close() { closed = true; clearTimeout(retry); clearInterval(watch); peer.destroy(); } };
}

/** A move from another device, reduced to the fields the rules read, or null. Add every new action here. */
export function cleanAction(a) {
  if (!a || typeof a !== 'object') return null;
  const word = (v) => typeof v === 'string' && /^[a-z]{1,20}$/.test(v), int = (v) => Number.isInteger(v) && v >= 0 && v < 60;
  const place = (v) => v === 'hand' || int(v), list = (v, ok) => Array.isArray(v) && v.length <= 6 && v.every(ok), o = { do: a.do };
  const take = (k, ok) => { if (!ok(a[k])) return false; o[k] = Array.isArray(a[k]) ? [...a[k]] : a[k]; return true; };
  switch (a.do) {
    case 'close': case 'draw': case 'taster': case 'doneServing': case 'worrier': case 'undo': case 'sleep': return o;
    case 'keepOne': return take('index', int) ? o : null;
    case 'reserve': case 'serve': return take('card', word) ? o : null;
    case 'move': return take('from', place) && take('to', int) && (a.as === undefined || take('as', word)) ? o : null;
    case 'throw': return take(a.dough !== undefined ? 'dough' : 'from', a.dough !== undefined ? int : place) ? o : null;
    case 'combine': return take('a', place) && take('b', place) ? o : null;
    case 'scraper': return take('dough', int) && take('index', int) ? o : null;
    case 'tidier': return take('indexes', (v) => list(v, int)) ? o : null;
    case 'improviser': return take('from', int) && take('into', word) ? o : null;
    case 'keep': return take('what', word) ? o : null;
    case 'pay': return take('staff', (v) => list(v, word)) ? o : null;
    case 'buy': return take('item', (v) => word(v) || (list(v, word) && v.length === 2)) ? o : null;
    default: return null;
  }
}

export const SHOPS = ['The Hole Story', 'Dough My Goodness', 'Nut My Problem'];
const bot = (n, kind = 'bot') => ({ kind, name: SHOPS[n - 1] ?? '', id: null, tok: null, away: false, n });

/** The host's list of who sits where. app.js owns the game itself and is told when something changes. */
export class HostTable {
  constructor(code, on) { this.code = code; this.on = on; this.days = RULES.days; this.seats = []; this.started = false; this.gid = null; this.room = null; this.timers = new Map(); this.closed = false; }
  static fresh(code, name, who, days, on) { const t = new HostTable(code, on); t.days = days; t.seats = [{ ...bot(0, 'host'), name, who }, bot(1), bot(2, 'empty'), bot(3, 'empty')]; return t; }
  static restore(d, on) { const t = new HostTable(d.code, on); Object.assign(t, { seats: d.seats.map((s) => ({ ...s, id: null })), started: d.started, gid: d.gid, days: d.days ?? RULES.days }); return t; }
  save() { return { code: this.code, days: this.days, started: this.started, gid: this.gid, seats: this.seats.map((s) => ({ ...s, id: null })) }; }
  async open() {
    const room = await hostRoom(this.code, { data: (id, m) => this.data(id, m), gone: (id) => this.gone(id), status: () => this.on.change() });
    if (this.closed) return room.close();
    this.room = room;
    if (this.started) this.seats.forEach((s) => s.kind === 'friend' && !s.id && this.startAway(s, 45000)); // friends need a while to notice the table is back
  }
  data(id, m) {
    if (m.t === 'hello') return this.hello(id, m);
    const i = this.seats.findIndex((s) => s.id === id);
    if (i < 0) return;
    if (m.t === 'bye') { this.room.drop(id); return; }
    this.on.message(i, m);
  }
  hello(id, m) {
    if (m.v !== PROTOCOL) return this.room.send(id, { t: 'old' });
    const tok = typeof m.tok === 'string' ? m.tok.slice(0, 40) : '';
    const by = (f) => this.seats.findIndex(f);
    let i = by((s) => s.kind === 'friend' && tok && s.tok === tok);
    if (i < 0) i = this.started ? by((s) => s.kind === 'friend' && !s.id && s.away) : by((s) => s.kind === 'empty'); // someone back on another phone takes a seat the computer is minding
    if (i < 0 && !this.started) i = by((s) => s.kind === 'bot');
    if (i < 0) return this.room.send(id, { t: 'full', started: this.started });
    const s = this.seats[i], old = s.id;
    if (!this.started) Object.assign(s, { kind: 'friend', name: this.freeName(cleanName(m.name) || 'A friend', i), who: cleanName(m.who) });
    s.id = id; s.tok = tok; this.clearAway(s);
    if (old && old !== id) this.room.drop(old);
    this.on.change(); this.on.seated(i);
  }
  freeName(n, i) { const used = (x) => this.seats.some((s, j) => j !== i && s.kind !== 'empty' && s.name.toLowerCase() === x.toLowerCase()); let out = n; for (let k = 2; used(out); k++) out = `${n.slice(0, 15)} ${k}`; return out; }
  gone(id) {
    const s = this.seats.find((x) => x.id === id);
    if (!s) return;
    s.id = null;
    if (!this.started) Object.assign(s, bot(s.n, 'empty'), { n: s.n }); else this.startAway(s, AWAY_MS);
    this.on.change();
  }
  startAway(s, ms) { clearTimeout(this.timers.get(s)); this.timers.set(s, setTimeout(() => { if (!s.id && !this.closed) { s.away = true; this.on.away(this.seats.indexOf(s), true); } }, ms)); }
  clearAway(s) { clearTimeout(this.timers.get(s)); if (s.away) { s.away = false; this.on.away(this.seats.indexOf(s), false); } }
  /** Lobby only: a seat without a friend is a computer shop or empty. */
  toggle(i) { const s = this.seats[i]; if (!this.started && s && ['bot', 'empty'].includes(s.kind)) { s.kind = s.kind === 'bot' ? 'empty' : 'bot'; this.on.change(); } }
  setDays(n) { if (!this.started) { this.days = n; this.on.change(); } }
  /** Start: empty chairs go. Seat numbers then match the players in the game. */
  begin() { this.seats = this.seats.filter((s) => s.kind !== 'empty'); this.started = true; this.gid = randomId(); }
  /** Back to the lobby for another game with the same friends. */
  again() { this.started = false; for (const s of [...this.seats]) { clearTimeout(this.timers.get(s)); s.away = false; if (s.kind === 'friend' && !s.id) this.seats.splice(this.seats.indexOf(s), 1); } while (this.seats.length < 4) this.seats.push(bot(this.seats.length, 'empty')); this.seats.forEach((s, i) => { s.n = i; if (s.kind !== 'friend' && i) s.name = SHOPS[i - 1]; }); }
  list() { return this.seats.map((s) => ({ kind: s.kind, name: s.name, who: s.kind === 'host' || s.kind === 'friend' ? s.who ?? '' : '', away: s.away, here: s.kind !== 'friend' || !!s.id })); }
  send(i, m) { if (this.seats[i]?.id) this.room?.send(this.seats[i].id, m); }
  lobby() { if (this.started) return; this.seats.forEach((s, i) => this.send(i, { t: 'lobby', you: i, seats: this.list(), days: this.days })); }
  close() { this.closed = true; this.timers.forEach((x) => clearTimeout(x)); this.seats.forEach((s, i) => this.send(i, { t: 'closed' })); setTimeout(() => this.room?.close(), 300); }
}
