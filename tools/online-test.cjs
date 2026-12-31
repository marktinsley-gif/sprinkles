// host + 2 friends + 1 computer: a whole game, with a reload, a drop-out and return, and a host reload
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const PART = process.argv[2][0]; const BASE = process.argv[3] || 'http://localhost:8124/?peerserver=localhost:9123&beat=250';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const errs = [], log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a), t0 = Date.now();
  const mk = async (name) => { const c = await b.newContext({ viewport: { width: 384, height: 740 } }); await c.addInitScript((n) => { if (!localStorage.getItem('sprinkles-settings')) localStorage.setItem('sprinkles-settings', JSON.stringify({ name: n + ' shop', who: n, rivals: 2, speed: 'test', sound: false })); }, name); const p = await c.newPage(); p.on('pageerror', (e) => { errs.push(name + ' ' + e.stack); console.log('ERR', name, e.stack); }); p.who = name; return p; };
  const shot = (p, n) => p.screenshot({ path: `/tmp/n${process.argv[2]}-${n}.png` });
  const H = await mk('Mark’s'); let A = await mk('Amy’s Rings'), Z = await mk('Zoë <b>');
  await H.goto(BASE); await shot(H, 'home'); await H.click('[data-host]'); await H.waitForSelector('.code'); const code = (await H.textContent('.code')).trim(); log('code', code);
  await A.goto(BASE + '&table=' + code); await shot(A, 'invite'); await A.click('[data-join]');
  await Z.goto(BASE); await Z.fill('#code', code.toLowerCase()); await Z.click('[data-code]');
  await H.waitForFunction(() => document.querySelectorAll('.seat.friend').length === 2, null, { timeout: 15000 }); await shot(H, 'lobby'); await Z.waitForTimeout(300); await shot(Z, 'lobby-friend');
  log('seats', (await H.$$eval('.seat', (e) => e.map((x) => x.textContent))).join(' | '));
  await H.click('[data-open]');
  const state = (p) => p.evaluate(() => { const s = dbg.s; return s && { w: s.wait?.what, run: dbg.running, day: s.day, ph: s.phase, on: s.waitingOn, ev: s.events.length, res: s.players[0].reserved.length, names: s.players.map((q) => q.name + (q.human ? '' : '*')), over: s.phase === 'over' }; }).catch(() => null);
  const k = {}; const did = {}; let fails = 0;
  const act = async (p, st) => {
    const n = (k[p.who] = (k[p.who] || 0) + 1);
    const click = async (q) => { const e = await p.$$(q); if (!e.length) return false; await e[n % e.length].click({ timeout: 1200 }).catch((x) => fails++); return true; };
    const w = st.w; if (!w) return;
    if (n % 9 === 0 && await click('[data-do=undo]')) { did.undos = (did.undos || 0) + 1; return; }
    if (w === 'decide') await click(st.ev === 2 ? '[data-do=close]' : '[data-do=draw]');
    else if (w === 'serve') { if (!await click('.cust.can')) await click('[data-do=doneServing]'); }
    else if (w === 'reserve') { if (await click('.street .pickme')) await click('[data-reserve]'); }
    else if (w === 'room') { await click('.slot.full'); if (!(n % 3 && await click('.tray.can') && (await p.waitForTimeout(20), await click('[data-as]'), true))) await click('[data-bin]:not(:disabled)'); }
    else if (w === 'taste') await click('[data-do=keepOne]'); else if (w === 'keep') await click('[data-do=keep]');
    else if (await p.$('[data-pay]')) { if (await p.$('[data-pay]:disabled')) await click('[data-wage][aria-pressed=true]'); else await click('[data-pay]'); }
    else { if (n % 7 === 0) await click('[data-do=undo]'); if (await p.$('[data-buy]:not(:disabled)') && n % 6) await click('[data-buy]:not(:disabled)'); else await click('[data-sleep]'); }
  };
  let left = 0, last = '', lastT = Date.now(), loops = 0;
  const seats = () => [H, A, Z].filter(Boolean);
  while (Date.now() - t0 < 50000) {
    let over = 0; loops++;
    const sts = await Promise.all(seats().map(state));
    const sig = JSON.stringify(sts) + JSON.stringify(k); if (sts[0]) { const g = JSON.stringify([sts[0].day, sts[0].w, sts[0].ev, sts[0].ph, sts[0].on]); if (g !== last) { last = g; lastT = Date.now(); } else if (Date.now() - lastT > 40000) { log('STUCK', JSON.stringify(sts)); for (const p of seats()) await shot(p, 'stuck-' + p.who[0]); break; } }
    await Promise.all(seats().map(async (p, i) => { const st = sts[i]; if (!st) return; if (st.over) { over++; return; } await act(p, st).catch((e) => console.log(p.who, e.message.split('\n')[0])); }));
    const d = sts[0]?.day;
    if (PART === '1' && d === 1 && !did.a) { did.a = 1; await A.reload(); log('Amy reloads'); }
    if (sts[0]?.on?.length && !sts[0].w && !did.wait) { did.wait = 1; await shot(H, 'waiting'); }
    if (PART === '1' && d === 2 && !did.h) { did.h = 1; await H.reload(); log('host reloads'); await H.waitForTimeout(500); }
    if (PART === '2' && d === 1 && !did.z) { did.z = 1; await Z.close(); Z = null; left = Date.now(); log('Zoë’s phone dies'); }
    if (did.z && !did.back && sts[0]?.names.some((x) => x.startsWith('Zo') && x.endsWith('*'))) { did.back = 1; log('computer minding', sts[0].names.join()); Z = await mk('Zoë again'); await Z.goto(BASE + '&table=' + code); await Z.click('[data-join]'); await Z.waitForFunction(() => dbg.s, null, { timeout: 15000 }).then(() => log('Zoë back from another browser'), (e) => log('ZOE FAILED')); await shot(Z, 'back'); }
    if (over === seats().length) break;
    await H.waitForTimeout(8);
  }
  log('loop ended', JSON.stringify(await Promise.all(seats().map(state))), k);
  if (!(await state(H)).over) { for (const p of seats()) await shot(p, 'end-' + p.who); log(await seats().at(-1).evaluate(() => JSON.stringify([dbg.s.players[0].shelf, dbg.s.players[0].hand, dbg.s.players[0].dough, dbg.s.players[0].trays, document.querySelector('.bottom').innerText]))); await b.close(); return; }
  for (const p of seats()) await p.click('[data-results]', { timeout: 15000 });
  await H.waitForSelector('[data-again]', { timeout: 15000 }); await H.waitForTimeout(500);
  for (const p of seats()) log(p.who, await p.evaluate(() => JSON.stringify([dbg.s.day, dbg.s.phase, dbg.s.result?.map((r) => dbg.s.players[r.i].name + ' ' + r.total)])));
  await shot(H, 'final');
  await H.click('[data-again]'); await A.waitForSelector('#done .btn.go'); await A.waitForTimeout(400); log('friend sees', await A.textContent('#done .btn.go')); await A.click('#done .btn.go'); await A.waitForTimeout(200); await shot(A, 'again');
  await H.click('[data-open]'); await A.waitForFunction(() => dbg.s?.day === 0 && dbg.s.phase !== 'over', null, { timeout: 10000 }); log('second game under way'); await A.waitForTimeout(1500); await shot(A, 'second');
  await H.click('[data-info=menu]', { timeout: 3000 }).catch(() => 0); await H.waitForTimeout(100); await H.click('[data-quit]').catch((e) => log(e.message)); await H.click('[data-quit]').catch((e) => log(e.message)); await A.waitForTimeout(1000); log('friend after close:', (await A.textContent('#over')).slice(0, 80));
  console.log('errors', errs.length, 'missed clicks', fails, 'undos', did.undos); await b.close();
})();
