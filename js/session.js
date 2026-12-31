// Where the game is running: on this device (solo, or hosting friends) or on a friend's (joined).
// Each session delivers frames to the screen and takes this player's moves.
import * as G from './engine.js';
import { Authority } from './authority.js';
import { HostTable, joinRoom, makeCode, cleanAction, randomId, PROTOCOL } from './online.js';

/** The game with this player first, so the screen can always call them player 0. */
export function mineFirst({ e, s }) {
  const order = [s.you, ...s.players.map((_, i) => i).filter((i) => i !== s.you)], at = (i) => order.indexOf(+i);
  s.players = order.map((i) => s.players[i]); s.you = 0; if (s.wait) s.wait.player = 0;
  s.waitingOn = s.waitingOn.map(at); if (s.winners) s.winners = s.winners.map(at).sort();
  if (s.result) s.result = s.result.map((r) => ({ ...r, i: at(r.i) })).sort((a, b) => a.i - b.i);
  if (e) {
    e = { ...e };
    if ('i' in e) e.i = at(e.i);
    if (e.who) e.who = e.who.map(at).sort();
    if (e.draws) e.draws = Object.fromEntries(Object.entries(e.draws).map(([i, d]) => [at(i), d]));
    if (e.rows) e.rows = e.rows.map((r) => ({ ...r, i: at(r.i) })).sort((a, b) => a.i - b.i);
  }
  return { e, s };
}

export class Solo {
  constructor(state, on, store) { this.kind = 'solo'; this.auth = new Authority(state, (i, f) => i === 0 && on.frame(mineFirst(f)), () => store.set('game', state.phase === 'over' ? null : state)); this.on = on; }
  start() { this.auth.run(); }
  send(a) { const no = this.auth.act(0, a); if (no) this.on.refused(no); }
  leave() {}
}

export class Host {
  constructor(on, store) { this.kind = 'host'; this.on = on; this.store = store; this.auth = null; this.gone = false; }
  events() {
    return {
      change: () => { this.keep(); this.table.lobby(); this.on.table(); },
      seated: (i) => { if (!this.auth) return; this.auth.setHuman(i, true); this.auth.refresh(i); },
      away: (i, yes) => { if (!this.auth || this.auth.s.phase === 'over') return; this.on.note(`${this.table.seats[i].who || this.table.seats[i].name} ${yes ? 'has dropped out, so the computer is minding the shop' : 'is back'}`); this.auth.setHuman(i, !yes); },
      message: (i, m) => {
        if (m.t !== 'act' || !this.auth || m.g !== this.table.gid) return;
        const a = cleanAction(m.a), no = a ? this.auth.act(i, a) : 'That didn’t work';
        if (no) { this.table.send(i, { t: 'no', why: no }); this.auth.refresh(i); }
      },
    };
  }
  async fresh(name, who, days) { this.table = HostTable.fresh(makeCode(), name, who, days, this.events()); await this.table.open(); this.keep(); }
  /** Opens a saved table under its old code. The connection server can hold on to a code for a minute after a page dies. */
  async reopen(d) {
    this.table = HostTable.restore(d.table, this.events());
    if (d.game) this.play(G.swapCustomers(d.game));
    for (const until = Date.now() + 100000; !this.gone;) {
      try { await this.table.open(); break; } catch (e) { if (e.code !== 'taken' || Date.now() > until) throw e; await new Promise((ok) => setTimeout(ok, 3000)); }
    }
    if (this.gone) return;
    this.on.table(); if (this.auth) this.auth.run();
  }
  keep() { if (!this.gone) this.store.set('host', { at: Date.now(), table: this.table.save(), game: this.auth?.s ?? null }); }
  play(state) { this.auth = new Authority(state, (i, f) => (i === 0 ? this.on.frame(mineFirst(f)) : this.table.send(i, { t: 'f', g: this.table.gid, f })), () => this.keep()); }
  start() { this.table.begin(); const seats = this.table.seats; this.play(G.newGame({ names: seats.map((s) => s.name), people: seats.map((s) => (s.kind === 'bot' ? '' : s.who ?? '')), humans: seats.map((s) => s.kind !== 'bot'), days: this.table.days })); this.auth.run(); }
  again() { this.auth = null; this.table.again(); this.keep(); this.table.lobby(); this.on.table(); }
  send(a) { const no = this.auth.act(0, a); if (no) this.on.refused(no); }
  get code() { return this.table?.code; }
  get seats() { return this.table?.list() ?? []; }
  get days() { return this.table?.days; }
  get you() { return 0; }
  up() { return !!this.table?.room?.up(); }
  leave() { this.gone = true; this.store.set('host', null); this.table?.close(); }
}

export class Guest {
  constructor(code, name, who, on, store) { this.who = who; this.kind = 'guest'; this.code = code; this.name = name; this.on = on; this.store = store; this.seats = []; this.you = -1; this.gid = null; this.room = null; this.gone = false; this.problem = ''; }
  async join() {
    const key = 'seat-' + this.code; let tok = this.store.get(key, null); if (!tok) this.store.set(key, tok = randomId());
    const room = await joinRoom(this.code, { open: () => this.room.send({ t: 'hello', v: PROTOCOL, tok, name: this.name, who: this.who }), data: (m) => this.data(m), status: () => this.on.table() });
    if (this.gone) return room.close();
    this.room = room;
  }
  data(m) {
    if (this.gone) return;
    if (m.t === 'lobby' && Array.isArray(m.seats)) { this.problem = ''; this.seats = m.seats; this.you = m.you; this.days = +m.days || 0; this.on.table(true); }
    if (m.t === 'f' && m.f?.s?.players) { this.problem = ''; const isNew = this.gid !== m.g; this.gid = m.g; this.on.frame(mineFirst(m.f), isNew); }
    if (m.t === 'no') this.on.refused(String(m.why));
    if (m.t === 'full') { this.problem = m.started ? 'That game has started, and every seat is taken.' : 'That table is full.'; this.on.table(); }
    if (m.t === 'old') { this.problem = 'One of you has an older version of the game. Close the page, open the link again, and ask your host to do the same.'; this.on.table(); }
    if (m.t === 'closed') { this.problem = 'The host has closed this table.'; this.on.closed(); }
  }
  send(a) { if (!this.room?.send({ t: 'act', g: this.gid, a })) this.on.refused('Reconnecting. Try again in a moment.'); }
  up() { return !!this.room?.up(); }
  leave() { this.gone = true; const r = this.room; r?.send({ t: 'bye' }); setTimeout(() => r?.close(), 300); }
}
