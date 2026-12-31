// node tools/servable.mjs 200 : at every chance to serve, works out from scratch which customers can be served and
// compares it with what the game offers. Also counts customers that only a full set of trays keeps waiting.
import * as G from '../js/engine.js';
const N = +process.argv[2] || 100; let chances = 0, wrong = 0, blocked = 0, revealed = 0, last = null;
const rnd = (() => { let x = 7; return (n) => (x = (x * 48271) % 2147483647) % n; })();
const any = (a) => a[rnd(a.length)];
/** Can these tokens, all of them or some, be matched one to one with the order? */
const makes = (order, dough, shelf) => {
  const fill = (need, have) => !need.length || have.some((t, k) => (t === need[0] || (G.isWild(t) && G.kind(t) === G.kind(need[0]))) && fill(need.slice(1), have.filter((_, j) => j !== k)));
  const rec = (need, d) => (!d.length ? fill(need, shelf) : need.some((x, k) => (d[0] === x || (G.isWild(d[0]) && G.kind(d[0]) === G.kind(x))) && rec(need.filter((_, j) => j !== k), d.slice(1))));
  return rec(order, dough);
};
for (let g = 1; g <= N; g++) {
  const s = G.newGame({ names: ['me', 'a', 'b'], humans: [true, true], seed: g * 31 });
  for (let k = 0; s.phase !== 'over' && k < 20000; k++) {
    const e = G.step(s); if (e) continue;
    const i = +any(Object.keys(s.waits)), p = s.players[i], w = s.waits[i];
    if (w === 'serve') {
      chances++;
      const people = [...s.queue.filter((c) => !s.taken.includes(c) && !p.servedNow.includes(c)), ...p.reserved], offered = G.servable(s, p);
      const truth = people.filter((c) => p.dough.some((d) => makes(G.orderOf(c), d, p.shelf)) || (p.dough.length < p.trays && makes(G.orderOf(c), [], p.shelf)));
      const stuck = people.filter((c) => !truth.includes(c) && makes(G.orderOf(c), [], p.shelf));
      if (truth.join() !== offered.join()) { wrong++; console.log('MISMATCH', JSON.stringify([truth, offered, p.shelf, p.dough, p.trays])); }
      if (stuck.length) blocked++;
      if (last && last.i === i && last.day === s.day && last.round === s.round && offered.some((c) => !last.offered.includes(c))) revealed++;
      last = { i, day: s.day, round: s.round, offered };
    }
    const fitsAt = () => { const o = []; p.shelf.forEach((t, a) => { for (let to = 0; to < p.trays && to <= p.dough.length; to++) for (const as of G.couldBe(p.dough[to] ?? [], t)) o.push({ do: 'move', from: a, to, as }); }); return o; };
    const moves = w === 'decide' ? [{ do: s.events.length > 1 && rnd(2) ? 'close' : 'draw' }] : w === 'serve' ? (G.servable(s, p).length ? [{ do: 'serve', card: any(G.servable(s, p)) }] : [{ do: 'doneServing' }])
      : w === 'reserve' ? [{ do: 'reserve', card: any(s.queue.filter((c) => !s.taken.includes(c))) }] : w === 'taste' ? [{ do: 'keepOne', index: 0 }] : w === 'keep' ? [{ do: 'keep', what: 'coins' }]
      : w === 'evening' ? [p.paid ? { do: 'sleep' } : { do: 'pay', staff: [] }] : [...fitsAt(), { do: 'throw', from: p.shelf.findIndex(G.isIngredient) }, { do: 'throw', from: 'hand' }];
    try { G.act(s, i, any(moves)); } catch { /* try another next time */ }
  }
}
console.log({ chances, wrong, blockedByFullTrays: blocked, anotherAppearedAfterServing: revealed });
if (wrong) process.exit(1);
