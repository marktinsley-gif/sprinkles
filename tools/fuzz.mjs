// node tools/fuzz.mjs 60 : a person making random (sometimes illegal) moves against two shops. Checks the rules hold.
import * as G from '../js/engine.js';
import { INGREDIENTS, WILDS, TOOLS, PAIRS, STAFF } from '../js/rules.js';

const N = +process.argv[2] || 60;
const used = {}, refused = {}, waits = {};
let R = 1, fulls = 0;
const rnd = (n) => { R = (R * 48271) % 2147483647; return R % n; };
const any = (x) => x[rnd(Math.max(1, x.length))];
const goods = [...INGREDIENTS, ...WILDS, ...TOOLS, 'shelf', 'tray', 'comein', 'point', ...Object.keys(STAFF)];
const TRY = {
  decide: ['undo', 'combine', 'combine', 'close', 'draw', 'draw', 'draw', 'draw', 'taster', 'reserve', 'move', 'scraper', 'tidier', 'worrier', 'improviser', 'throw'],
  taste: ['undo', 'keepOne'], reserve: ['undo', 'combine', 'combine', 'reserve'], room: ['undo', 'combine', 'combine', 'move', 'throw', 'tidier', 'throwDough'],
  serve: ['serve', 'undo', 'serve', 'serve', 'doneServing', 'scraper', 'improviser', 'tidier', 'move'],
  keep: ['undo', 'keep'], evening: ['pay', 'buy', 'buy', 'buy', 'buy', 'undo', 'sleep'],
};
for (let g = 1; g <= N; g++) {
  const s = G.newGame({ names: ['me', 'a', 'b'], humans: [true, true, g % 2 === 0], seed: g * 101 });
  for (let k = 0; s.phase !== 'over'; k++) {
    if (k > 90000) throw new Error('stuck ' + s.phase + JSON.stringify(s.waits));
    const e = G.step(s);
    if (e?.t === 'flip' && e.nth && s.round === 0) throw new Error('an event during setup');
    if (rnd(400) === 0) { const j = 1 + rnd(2); G.setHuman(s, j, !s.players[j].human); continue; } // someone drops out or comes back
    if (!e) {
      const who = Object.keys(s.waits).map(Number);
      if (!who.length) throw new Error('dead end in ' + s.phase);
      const i = any(who), p = s.players[i], w = s.waits[i], a = any(TRY[w]);
      waits[w] = (waits[w] || 0) + 1;
      const doughToo = a === 'throwDough' || a === 'scraper';
      const move = {
        do: a === 'throwDough' ? 'throw' : a, index: rnd(3), a: rnd(6) ? rnd(6) : 'hand', b: rnd(6) ? rnd(6) : 'hand', card: any([...s.queue, ...p.reserved]), from: rnd(5) ? rnd(6) : 'hand', to: rnd(3),
        dough: doughToo ? rnd(2) : undefined, indexes: [rnd(4), rnd(4)], into: any(INGREDIENTS), as: any(INGREDIENTS), what: any(['coins', 'points']),
        staff: p.staff.filter(() => rnd(2)), item: rnd(5) ? any(goods) : any(PAIRS),
      };
      const before = JSON.stringify(s), pts = G.bagPoints(p);
      const back = [...(s.past ?? [])].reverse().find((x) => x.by === i);
      try { G.act(s, i, move); if (a === 'undo' && back.full) { const { past, ...now } = s; if (JSON.stringify(now) !== back.was) throw new TypeError('undo missed something'); fulls++; } used[a] = (used[a] || 0) + 1; } catch (err) {
        if (err instanceof TypeError) throw err;
        refused[a] = (refused[a] || 0) + 1;
        if (JSON.stringify(s) !== before) throw new Error('a refused move changed the game: ' + a);
      }
      if (G.bagPoints(s.players[i]) !== pts && a === 'combine') throw new Error('points went missing');
      if (p.coins < 0) throw new Error('debt');
      if (s.phase === "morning" && p.coins) throw new Error("coins kept overnight");
      for (const d of p.dough) {
        if (d.some(G.isWild)) throw new Error('a wild on a tray without a name');
        const kinds = new Set(d.map(G.kind));
        if (!d.length || kinds.size !== d.length || (d.includes('sugar') && kinds.has('g'))) throw new Error('impossible doughnut ' + d);
      }
    }
    for (const q of s.players) if (q.shelf.length > q.space || q.dough.length > q.trays || q.bag.length > q.own.length) throw new Error('overfull');
    const cards = [...s.queue, ...s.deck, ...s.events];
    if (new Set(cards).size !== cards.length) throw new Error('duplicate card');
  }
}
console.log('whole rewinds', fulls, 'waits', waits, 'allowed', used, 'refused', refused);
