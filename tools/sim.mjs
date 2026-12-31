// node tools/sim.mjs 50 3 8 (games, shops, days): computer shops play whole games; prints averages and checks nothing goes missing
import { newGame, step, bagPoints } from '../js/engine.js';
const N = +process.argv[2] || 50, n = +process.argv[3] || 3, D = +process.argv[4] || 8, S = { rounds: 0, days: 0, served: Array(D).fill(0), how: {}, score: 0, pts: Array(D).fill(0) }; let buys = {};
for (let g = 1; g <= N; g++) {
  const s = newGame({ names: Array.from({ length: n }, (_, i) => 'B' + i), humans: [], days: D, seed: g * 7919 });
  for (let k = 0; ; k++) {
    const d = s.day, r = s.round, e = step(s); if (!e) break; if (k > 60000) throw new Error('stuck in ' + s.phase);
    if (e.t === 'dusk') { S.rounds += r; S.days++; for (const x of e.rows) { S.served[d] += x.served; S.pts[d] += x.points; S.how[x.how] = (S.how[x.how] || 0) + 1; } }
    if (e.t === 'night') for (const b of Object.values(e.bought)) for (const x of b) { const k = Array.isArray(x) ? 'special' : x; buys[k] = (buys[k] || 0) + 1; }
    const cards = [...s.queue, ...s.deck, ...s.events]; if (new Set(cards).size !== cards.length) throw new Error('duplicate card');
    if (s.phase !== 'evening') for (const p of s.players) if (p.shelf.length > p.space || p.dough.length > p.trays) throw new Error('overfull');
  }
  if (s.phase !== 'over') throw new Error('ended in ' + s.phase); for (const r of s.result) S.score += r.total;
}
const f = (x) => +x.toFixed(2);
console.log({ rounds: f(S.rounds / S.days), served: S.served.map((x) => f(x / N / n)).join(' '), points: S.pts.map((x) => f(x / N / n)).join(' '), how: Object.fromEntries(Object.entries(S.how).map(([k, v]) => [k, f(v / S.days / n)])), score: f(S.score / N / n) });
console.log(Object.entries(buys).map(([k, v]) => k + ' ' + f(v / N / n)).join(', '));
