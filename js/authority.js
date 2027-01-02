// Runs the real game. The screen never touches it: every seat is sent "frames", one for each thing that
// happens, each holding the game as that player may see it. Solo games work the same way, without the internet.
import * as G from './engine.js';
import { countGame } from './count.js';

export class Authority {
  /** out(i, frame) delivers a frame { e, s } to seat i; e is null when the game has stopped to wait. */
  constructor(s, out, saved) { this.s = s; this.out = out; this.saved = saved; }
  tell(e) { this.s.players.forEach((p, i) => this.out(i, { e, s: G.viewFor(this.s, i) })); }
  run() {
    countGame(this.s);
    for (let k = 0; k < 100000; k++) { const e = G.step(this.s); if (!e) break; if (e.t !== 'quiet') this.tell(e); }
    countGame(this.s); this.saved(); this.tell(null);
  }
  /** One seat's move. Returns why not, or null. */
  act(i, a) {
    let e;
    try { e = G.act(this.s, i, a); } catch (err) { return err instanceof TypeError ? 'That didn’t work' : err.message; }
    if (e.t !== 'quiet') this.tell(e);
    this.run(); return null;
  }
  setHuman(i, human) { G.setHuman(this.s, i, human); this.run(); }
  /** Someone has just sat down again: show them where things stand. */
  refresh(i) { this.out(i, { e: null, s: G.viewFor(this.s, i) }); }
}
