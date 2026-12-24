// Checks how Card Night shows paused games: real ones, paused in the real games, and made-up broken ones.
//   NODE_PATH=$(npm root -g) node source/pause/check-hub.js <folder-with-all-the-repos> [screenshot-folder]
// The folder holds card-night, Golf-Score, Mao, P-A and Cribbage side by side. Exits 1 if anything fails.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [root, shots] = process.argv.slice(2);
if (!root) { console.error('usage: node source/pause/check-hub.js <folder-with-all-the-repos> [screenshot-folder]'); process.exit(1); }
const golf = require('./checks/golf.js'), mao = require('./checks/mao.js'), pres = require('./checks/presidents.js'), crib = require('./checks/cribbage.js');
if (shots) fs.mkdirSync(shots, { recursive: true });
let n = 0, bad = 0;
const ok = (pass, what, more) => { n++; if (!pass) bad++; console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || more === undefined ? '' : '\n         ' + String(more).slice(0, 600)}`); };
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, `${JSON.stringify(a)}\n      vs ${JSON.stringify(b)}`);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((q, r) => {
    let f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (f.endsWith('/')) f += 'index.html';
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const at = d => `http://127.0.0.1:${server.address().port}/${d}/`, browser = await chromium.launch(), errors = [];
  async function phone(opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block', reducedMotion: 'reduce', ...opts });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(String(e))); return p;
  }
  const shot = async (p, f, full) => { if (shots) await p.screenshot({ path: path.join(shots, `hub-${f}.png`), fullPage: !!full }); };
  const txt = s => s.replace(/\s+/g, ' ').trim(), get = (p, k) => p.evaluate(k => localStorage.getItem(k), k);
  const pause = async (p, D) => { await p.locator(D.newGame || '[data-act="newgame"]').first().click(); await p.click('#pz-pause'); };
  const rows = p => p.locator('.paused .pg').allInnerTexts().then(a => a.map(x => txt(x).replace(/ ›$/, '')));

  const p = await phone();
  await p.goto(at('card-night')); ok(await p.locator('.paused').count() === 0, 'nothing paused, no panel');
  await p.goto(at('Mao')); await p.click('#sw-beg'); await mao.start(p, 0); await p.click('#win-0'); await p.click('#iam'); await p.click('.handoff summary');
  await p.fill('#ownTitle', 'Zanzibar'); await p.fill('#ownDesc', 'Say zebrafish'); await p.click('#writeOwn'); await p.click('#seal'); await p.click('#doneHand'); await pause(p, mao);
  await p.goto(at('P-A')); await pres.start(p, 1); await pres.play(p, 4); await pause(p, pres);
  await p.goto(at('Golf-Score')); await golf.start(p, 0); await golf.play(p, 3); await pause(p, golf); await p.goto(at('card-night'));
  ok(await p.locator('.cont').count() === 0, "a paused game isn't also in progress"); ok(await p.locator('.paused .pg').count() === 3, 'three paused games');
  let r = await rows(p); ok(/^Card Golf Erik 3 · Megan 6 3 holes · paused today, \d+:\d\d [AP]M/.test(r[0]), 'newest first: Golf, with who, the score and when', r[0]);
  ok(/^Presidents Ann 1 · Bo 1 · Cy 0 · Di 0 2 rounds · paused today/.test(r[1]), 'Presidents', r[1]); ok(/^Mao Erik 1 · Megan 0 · Al 0 1 hand · paused today/.test(r[2]), 'Mao', r[2]);
  ok(await p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('script').forEach(s => s.remove()); return !/zanzibar|zebrafish/i.test(c.outerHTML); }), "none of Mao's secret rules in the page");
  ok(await p.locator('#go-mao .held').count() === 1 && await p.locator('#go-cribbage .held').count() === 0, 'and a mark on those games'); await shot(p, 'three', true);

  await p.locator('.paused .pg').first().click(); await p.waitForURL(/Golf-Score/); ok(await p.locator('#pz-panel').isVisible(), 'a tap opens the game, with its Resume'); await p.click('#cn-back'); await p.waitForURL(/card-night/); ok(true, 'and back');
  await p.goto(at('Golf-Score')); await golf.start(p, 1); await golf.play(p, 2); await p.goto(at('card-night'));
  ok(/Card Golf ?2 of 9 holes · Ann leads/.test(txt(await p.textContent('.cont'))) && (await rows(p)).length === 3, 'a game in progress and paused ones, side by side', txt(await p.textContent('.cont'))); await shot(p, 'live');

  // backup and restore
  const hist = async () => [await get(p, 'card-golf-history-v1'), await get(p, 'mao-history-v1'), await get(p, 'presidents-history-v1')], paused = async () => [await get(p, 'card-golf-paused-v1'), await get(p, 'mao-paused-v1'), await get(p, 'presidents-paused-v1')];
  const file = await p.evaluate(() => bundle().text), was = await hist(), held = await paused(); ok(!/paused-v1|pzId|"state"|"sum"/.test(file), 'no paused game in the backup');
  ok(await p.evaluate(() => finished().length) === 0, 'nor in the stats');
  const restore = async text => { await p.click('#restore'); await p.setInputFiles('#restoreFile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForFunction(() => ui.msg); const m = await p.evaluate(() => { const m = ui.msg; ui.msg = ''; return m; }); return m; };
  ok(/Added 0 games/.test(await restore(file)), 'Restore finds them all here'); same([await hist(), await paused()], [was, held], 'and changes nothing');
  const further = JSON.parse(file); further.apps['card-golf'].forEach(g => { while (g.holes.length < 9) g.holes.push(g.players.map(() => 1)); }); further.apps.mao[0].done = true;
  await restore(JSON.stringify(further)); same([await hist(), await paused()], [was, held], "a copy that got further elsewhere doesn't replace a paused game's record");
  await p.evaluate(() => localStorage.removeItem('mao-history-v1')); ok(/Added 1 game/.test(await restore(file)), "a paused game's lost record is put back");
  await p.goto(at('Mao')); await p.click('#pz-panel [data-pz="resume"]'); await mao.play(p, 2); const g = JSON.parse(await get(p, 'mao-history-v1')); ok(g.length === 1 && g[0].rounds.length === 2 && !g[0].done, 'and the resumed game carries on in it, not in a second one', JSON.stringify(g.map(x => [x.id, x.rounds.length])));
  await p.goto(at('card-night')); ok(/Mao/.test(await p.textContent('.cont')) && !(await rows(p)).some(x => /^Mao/.test(x)), 'resumed: in progress, no longer paused');

  // a paused copy left behind when the app died, or the storage filled up, in the middle of a move
  for (const how of ['pzId', 'rec']) {
    const q = await phone(); await q.goto(at('Golf-Score')); await golf.start(q, 0); await golf.play(q, 2);
    await q.evaluate(how => { const s = JSON.parse(localStorage.getItem('card-golf-scorecard-v1')); localStorage.setItem('card-golf-paused-v1', JSON.stringify([{ v: 1, id: 'p1', at: new Date().toISOString(), rec: how === 'rec' ? s.id : null, sum: { sides: s.players.map(x => ({ name: x, players: [x] })), scores: [1, 2], rounds: 2 }, state: s }])); if (how === 'pzId') localStorage.setItem('card-golf-scorecard-v1', JSON.stringify({ ...s, pzId: 'p1' })); }, how);
    await q.goto(at('card-night')); ok(await q.locator('.cont').count() === 1 && await q.locator('.paused').count() === 0, `a game caught between the two places is shown once, in progress (${how})`); await q.context().close();
  }

  // broken, hostile and many
  const q = await phone({ colorScheme: 'dark' }); await q.goto(at('Cribbage')); await crib.start(q, 0); await crib.finish(q); await q.click('#rematch'); await crib.play(q, 3); await pause(q, crib); await q.goto(at('card-night'));
  ok(await q.locator('.paused .pg').count() === 1, 'Cribbage, between games of a match'); const real = await get(q, 'cribbage-paused-v1');
  await q.evaluate(() => {
    const now = Date.now(), e = (id, ago, sum, more) => ({ v: 1, id, rec: null, at: new Date(now - ago * 864e5).toISOString(), sum, state: { secret: 'NEVERSHOWN' }, ...more }), S = (...a) => a.map(x => ({ name: x, players: [x] }));
    localStorage.setItem('hearts-paused-v1', JSON.stringify([e('h1', 1, { sides: S('<img src=x onerror=window.hit=1>', 'Bo'), scores: ['<b id=bad>9</b>', 3], rounds: 2, note: 'NOTE' }), null, 7, 'x', [], {}, { at: 5 }, e('h2', 1, null), e('h3', 1, { sides: [], scores: [] }), e('h4', 1, { sides: [{}], scores: [1] }), e('h5', 1, { sides: S('A'), scores: 'no' }), e('h6', 1, { sides: S('A'), scores: [1] }, { at: 'whenever' })]));
    localStorage.setItem('mao-paused-v1', '{broken'); localStorage.setItem('skyjo-paused-v1', '{"a":1}'); localStorage.setItem('flip7-paused-v1', 'null');
    localStorage.setItem('spades-paused-v1', JSON.stringify([e('s1', 3, { sides: [{ name: 'Team 1', players: ['Erik', 'Megan'] }, { name: 'The Sharks', players: ['Al', 'Bea'] }], scores: [-52, 210], rounds: 4 }), e('s2', 400, { sides: [{ name: 'A' }, { name: '', players: [{ x: 1 }] }], scores: [{}, null] })]));
    localStorage.setItem('up-down-river-paused-v1', JSON.stringify([e('u1', 0.0001, { sides: S('Maximiliana', 'Christopher', 'Bartholomew', 'Alexandrina', 'Montgomery', 'Wilhelmina', 'Featherstone', 'Sebastian', 'Persephone'), scores: [110, 98, 87, 76, 65, 54, 43, 32, 21], rounds: 9 })]));
  });
  await q.reload(); ok(await q.locator('.paused .pg').count() === 3 && /5 paused games/i.test(await q.textContent('.paused')), 'five readable ones, three shown', await q.textContent('.paused')); await shot(q, 'many-dark', true);
  same(await q.evaluate(() => [['Us', ['Erik', 'Megan']], ['Them', ['Al', 'Player 4']], ['Us', []], ['Them', ['Player 2', 'Player 4']], ['Team 1', []], ['Team 2', ['Bo', 'Cy']], ['The Sharks', ['Al', 'Bea']], ['', ['Di']], ['Us']].map(([name, players]) => pausedName({ name, players }))),
    ['Erik & Megan', 'Al & Player 4', 'Us', 'Them', 'Team 1', 'Bo & Cy', 'The Sharks', 'Di', 'Us'], "default team names give way to the partners' names, when there are any");
  await q.click('#allPaused'); r = await rows(q); ok(r.length === 5 && await q.evaluate(() => document.activeElement.id === 'allPaused'), 'Show all'); await shot(q, 'all-dark', true);
  ok(r.some(x => x.includes('<img src=x onerror=window.hit=1> <b id=bad>9</b> · Bo 3')) && await q.locator('#bad').count() === 0 && !await q.evaluate(() => window.hit), 'names and scores are shown as plain text', r.join('\n')); ok(/Hearts .* paused yesterday, /.test(r.join('\n')), 'yesterday');
  ok(r.some(x => /^Spades Erik & Megan -52 · The Sharks 210 4 hands · paused 3 days ago$/.test(x)), 'partners, as in the games', r.join('\n')); ok(r.some(x => /^Spades A – · – – Not scored yet · paused \w+ \d+, \d{4}$/.test(x)), 'missing scores and names leave a dash', r.join('\n'));
  ok(!/NEVERSHOWN|NOTE/.test(await q.evaluate(() => document.getElementById('app').innerHTML)), 'nothing else from an entry is shown'); await q.click('#allPaused'); ok(await q.locator('.paused .pg').count() === 3, 'Show fewer');
  ok(await q.evaluate(() => document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('.paused .pg')].every(a => a.offsetHeight <= 110 && a.offsetHeight >= 44)), 'nothing runs off the side, and long names stay two lines');
  ok(await get(q, 'cribbage-paused-v1') === real && await get(q, 'mao-paused-v1') === '{broken', 'Card Night writes to none of it');
  const L = await phone(); await L.goto(at('card-night')); await L.evaluate(s => Object.entries(JSON.parse(s)).forEach(([k, v]) => localStorage.setItem(k, v)), await q.evaluate(() => JSON.stringify(localStorage))); await L.reload(); await shot(L, 'many', true);

  same([...new Set(errors)], [], 'no page errors');
  await browser.close(); server.close(); console.log(`\n${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
