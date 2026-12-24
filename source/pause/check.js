// Plays one game in a phone-sized Chromium and checks that pausing never loses or changes anything.
//   NODE_PATH=$(npm root -g) node source/pause/check.js <game-folder> <game> [screenshot-folder]
// checks/<game>.js drives that game's own screens; README.md here says what it needs. Exits 1 if anything fails.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { AsyncLocalStorage } = require('async_hooks');
const { chromium } = require('playwright');
const [dir, name, shots] = process.argv.slice(2);
if (!dir || !name) { console.error('usage: node source/pause/check.js <game-folder> <game> [screenshot-folder]'); process.exit(1); }
const D = require(path.join(__dirname, 'checks', name + '.js'));
const root = path.resolve(dir), base = '/' + path.basename(root) + '/';
const LKEY = D.app + '-paused-v1', HKEY = D.app + '-history-v1';
if (shots) fs.mkdirSync(shots, { recursive: true });

let bad = 0, n = 0;
const log = new AsyncLocalStorage(); // tests run side by side, so each keeps its own lines until it's done
const say = t => { const l = log.getStore(); if (l) l.push(t); else console.log(t); };
const ok = (pass, what, more) => { n++; if (!pass) bad++; say(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || more === undefined ? '' : '\n         ' + String(more).slice(0, 600)}`); };
const sorted = x => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x;
const same = (a, b, what) => { const x = JSON.stringify(sorted(a)), y = JSON.stringify(sorted(b)); let i = 0; while (i < x.length && x[i] === y[i]) i++; i = Math.max(0, i - 80); ok(x === y, what, `${x.slice(i, i + 250)}\n      vs ${y.slice(i, i + 250)}`); };
const strip = s => { const c = JSON.parse(JSON.stringify(s)); ['pzId'].concat(D.changes || []).forEach(k => delete c[k]); return c; };

(async () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const cut = (s, a, b) => s.slice(0, s.indexOf(a)) + s.slice(s.indexOf(b) + b.length);
  // the game without this module (the shared history block must still work), and the version on main (for a real old save)
  const pages = { '': html, 'bare.html': cut(cut(html, '/* pause:css:start */', '/* pause:css:end */'), '/* pause:js:start */', '/* pause:js:end */') };
  // (before this module: once main has it, that's the commit before the one that added it, or main with it cut out)
  const git = (...a) => { try { return execFileSync('git', ['-C', root, ...a], { maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return ''; } };
  const added = git('log', '--format=%H', '-S/* pause:js:start */', '--', 'index.html').trim().split('\n').pop();
  pages['old.html'] = [git('show', 'origin/main:index.html'), added && git('show', added + '^:index.html')].find(h => h && !h.includes('/* pause:js:start */')) || pages['bare.html'];
  const server = http.createServer((q, r) => {
    const p = q.url.split('?')[0].replace(base, '');
    if (pages[p]) { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end(pages[p]); }
    const f = path.join(root, path.normalize('/' + p));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) { r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return r.end(fs.readFileSync(f)); }
    r.statusCode = 404; r.end();
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}${base}`;
  const browser = await chromium.launch();
  const errors = [];

  // A fresh phone. Every test starts with one, so none leans on another.
  async function phone(opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce', ...opts });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    // smooth scrolling only makes the clicks wait
    await ctx.addInitScript(() => { const go = window.scrollTo.bind(window); window.scrollTo = (x, y) => typeof x === 'object' ? go(x.left || 0, x.top || 0) : go(x, y); });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()); });
    await page.goto(url);
    return page;
  }
  const state = p => p.evaluate(() => JSON.parse(JSON.stringify(state)));
  const saved = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), D.key);
  const list = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), LKEY);
  const games = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), HKEY);
  const ask = p => p.click(D.newGame || '[data-act="newgame"]');
  const pause = async p => { await ask(p); await p.click('#pz-pause'); };
  const resume = (p, i = 0) => p.locator('#pz-panel [data-pz="resume"]').nth(i).click();
  const swap = async (p, i = 0) => { await p.click('#pz-line'); await p.locator('#pz-modal [data-pz="resume"]').nth(i).click(); };
  const shot = async (p, f) => { if (shots) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(shots, `${name}-${f}.png`) }); } };
  const queue = [];
  const test = (what, fn, opts) => queue.push(Object.assign(() => log.run([what], async () => {
    const t0 = Date.now();
    let p; try { p = await phone(opts); await fn(p); } catch (e) { ok(false, 'ran to the end', e.stack); }
    if (p) await p.context().close(); console.log(log.getStore().join('\n') + `\n  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }), { what }));
  // every top-level `let`: what a game keeps in memory. After a resume these must be what a fresh load would have.
  const main = html.slice(html.indexOf('<script>'), html.indexOf('/* pause:js:start */'));
  const lets = [...new Set([...main.matchAll(/^let (.+)$/gm)].flatMap(m => { // names only: drop anything inside brackets or quotes
    let depth = 0, flat = ''; for (const c of m[1].replace(/"[^"]*"/g, '""').replace(/\/\/.*/, '')) { if ('([{'.includes(c)) depth++; if (!depth) flat += c; if (')]}'.includes(c)) depth--; }
    return flat.split(';')[0].split(',').map(x => x.trim().split(/[ =]/)[0]).filter(Boolean); }))].filter(x => x !== 'state' && !(D.memoryOk || ['wakeLock', 'wakePending', 'confirmTimer', 'toastT', 'lastW']).includes(x));
  const memory = p => p.evaluate(names => Object.fromEntries(names.map(k => { try { const v = (0, eval)(k); return [k, v === undefined ? null : JSON.parse(JSON.stringify(v))]; } catch (e) { return [k, String(e)]; } })), lets);
  const screen = p => p.evaluate(() => document.getElementById('app').innerHTML.replace(/ style=""/g, '')); // Playwright leaves an empty style behind when it fills a box
  async function asFresh(p, what) {
    const m = await memory(p), h = await screen(p), s = await state(p);
    await p.reload();
    same(m, await memory(p), `${what}: nothing left in memory from the other game`);
    same(h.split('<'), (await screen(p)).split('<'), `${what}: the screen is what a fresh load shows`);
    same(s, await state(p), `${what}: the saved game is the one on screen`);
  }

  test('Pause mid-game, finish another, come back', async p => {
    await D.start(p, 0); await D.play(p, 5);
    const before = await state(p);
    await ask(p); await shot(p, 'choice');
    ok(await p.locator('#pz-pause, #pz-end, #pz-close').count() === 3, 'New game offers pause, end and keep playing');
    await p.click('#pz-close'); same(await state(p), before, 'Keep playing changes nothing');
    ok(await p.locator('#pz-modal').count() === 0 && !await p.evaluate(() => document.getElementById('app').inert), 'the sheet is gone');
    await pause(p); await shot(p, 'setup');
    const [e] = await list(p), s = await state(p);
    ok(!s.hxId && !s.pzId && s.phase === 'setup', 'setup, with no History link left behind');
    same(strip(e.state), strip(before), 'the paused copy is the whole game');
    ok(e.v === 1 && e.id && !isNaN(new Date(e.at)) && e.sum.sides.length === e.sum.scores.length && e.sum.rounds >= 0, 'the entry has a readable summary', JSON.stringify(e.sum));
    ok(await D.prefilled(p, 0), 'the same names are filled in for the next game');
    await asFresh(p, 'after pausing');
    await D.start(p, 1); await D.play(p, 2); await shot(p, 'line'); await D.finish(p);
    await D.toSetup(p); await resume(p); await shot(p, 'resumed');
    same(strip(await state(p)), strip(before), 'resumed exactly as it was left');
    same(await saved(p), await state(p), 'and saved');
    ok((await list(p)).length === 0, 'and no longer paused');
    await asFresh(p, 'after resuming');
    await D.finish(p);
    const g = await games(p);
    ok(g.length === 2 && g.every(D.isDone) && new Set(g.map(x => x.id)).size === 2, 'two games in History, both finished', JSON.stringify(g.map(x => [x.id, x.done])));
  });

  test('Swap between two games', async p => {
    await D.start(p, 0); await D.play(p, 4); await pause(p);
    await D.start(p, 1); await D.play(p, 7);
    const s = [null, await state(p)];
    await swap(p); s[0] = await state(p);
    for (let i = 0; i < 6; i++) {
      await swap(p); const now = await state(p), k = i % 2 ? 0 : 1;
      if (JSON.stringify(sorted(strip(now))) !== JSON.stringify(sorted(strip(s[k])))) { same(strip(now), strip(s[k]), `swap ${i + 1}`); return; }
      ok((await list(p)).length === 1, `swap ${i + 1}: the same game back, one paused`);
      if (i > 2) { await D.play(p, 1); s[k] = await state(p); }
    }
    await asFresh(p, 'after swapping');
    const g = await games(p); ok(g.length === 2 && !g.some(D.isDone), 'two games in History, neither finished');
    await p.click('#pz-line'); await shot(p, 'list');
    const del = p.locator('#pz-modal [data-pz="del"]');
    await del.click(); ok((await list(p)).length === 1, 'one tap on Delete deletes nothing');
    ok(/tap to delete/i.test(await del.textContent()), 'it asks for a second');
    await del.click(); ok((await list(p)).length === 0 && await p.locator('#pz-modal, #pz-line').count() === 0, 'the second tap deletes it, and the line goes');
    same(strip(await state(p)), strip(s[0]), "the game being played isn't touched");
  });

  test('Pause before anything is scored, and after a single round', async p => {
    await D.start(p, 0); const zero = await state(p); await pause(p);
    ok((await list(p)).length === 1 && (await games(p)).length === 0, 'an unscored game is paused, with nothing in History');
    await shot(p, 'unscored');
    await resume(p); same(strip(await state(p)), strip(zero), 'and comes back');
    await D.round(p); const one = await state(p); await pause(p);
    ok((await games(p)).length === 1, 'a game of one round keeps its History record');
    await D.start(p, 1); await D.play(p, 1); await swap(p);
    same(strip(await state(p)), strip(one), 'and comes back');
    ok((await games(p)).filter(D.isDone).length === 0, 'nothing was marked finished');
    await D.finish(p); await D.toSetup(p); await resume(p); await D.finish(p);
    const g = await games(p); ok(g.length === 2 && g.every(D.isDone), 'one record each, both finished', JSON.stringify(g.map(x => [x.id, x.done])));
  });

  test('End it, and New game outside a game', async p => {
    await D.start(p, 0); await D.play(p, 3); await ask(p); await p.click('#pz-end');
    const after = await state(p); ok((await list(p)).length === 0, 'End it pauses nothing');
    {
      await p.evaluate(() => localStorage.clear()); await p.goto(url + 'old.html');
      await D.start(p, 0); await D.play(p, 3); await D.oldEnd(p);
      // 'a.*.b' is b in every item of a
      const drop = (x, [k, ...rest]) => { if (!x || typeof x !== 'object') return; if (k === '*') Object.values(x).forEach(v => drop(v, rest)); else if (rest.length) drop(x[k], rest); else delete x[k]; };
      const plain = s => { const c = JSON.parse(JSON.stringify(s)); (D.random || []).forEach(k => drop(c, k.split('.'))); return c; };
      same(plain(after), plain(await state(p)), 'and leaves what New game used to');
      await p.evaluate(() => localStorage.clear()); await p.goto(url);
    }
    await D.start(p, 0); await D.finish(p);
    if (await p.locator(D.newGame || '[data-act="newgame"]').count()) { await ask(p); ok(await p.locator('#pz-modal').count() === 0, "a finished game doesn't ask"); }
  });

  if (D.busy) test('A half-typed entry', async p => {
    await D.start(p, 0); await D.play(p, 2); await pause(p); await D.start(p, 1);
    for (const [what, fill] of D.busy) {
      await fill(p); const m = await memory(p); await ask(p); if (what === D.busy[0][0]) await shot(p, 'busy');
      ok(await p.locator('#pz-pause').count() === 0 && await p.locator('#pz-drop').count() === 1, `${what}: asks first`);
      await p.click('#pz-close'); same(await memory(p), m, `${what}: still there`);
      await swap(p); ok(await p.locator('#pz-drop').count() === 1, `${what}: a swap asks too`);
      await p.click('#pz-drop'); await p.click('#pz-swap');
      ok((await list(p)).length === 1, `${what}: then swaps`); await asFresh(p, what); await swap(p);
    }
  });

  // The question comes from the module, so this stands in for the game's own busy(): a finished game may have few ways to be half-edited.
  test('A half-made edit to a finished game', async p => {
    await D.start(p, 0); await D.play(p, 4); const a = await state(p); await pause(p); await D.start(p, 1); await D.finish(p);
    const keeps = await p.evaluate(() => !!PZ.keepOver && !!PZ.keepOver()), s = await state(p), l = await list(p); await p.evaluate(() => { PZ.busy = () => 'a score half fixed'; });
    await swap(p); ok(/You have a score half fixed/.test(await p.textContent('#pz-modal')), 'switching away asks first'); ok(!/paused/i.test(await p.textContent('#pz-modal')), "and doesn't say the finished game will be paused"); await shot(p, 'busy-over');
    await p.click('#pz-close'); same([await state(p), await list(p)], [s, l], 'going back changes nothing');
    await swap(p); await p.click('#pz-drop');
    ok(await p.locator('#pz-swap').count() === (keeps ? 1 : 0), keeps ? 'a finished game this app keeps is still offered as a switch' : 'nothing more is asked');
    if (keeps) await p.click('#pz-swap'); same(strip(await state(p)), strip(a), 'then the paused game is back'); ok((await list(p)).length === (keeps ? 1 : 0) && await p.locator('#pz-modal').count() === 0, keeps ? 'and the finished one waits' : 'and the finished one is only in History');
    ok((await games(p)).filter(D.isDone).length === 1, 'still finished there');
  });

  test('Many paused games', async p => {
    for (let i = 0; i < 5; i++) { await D.start(p, i % 2); await D.play(p, i + 1); await pause(p); }
    ok((await list(p)).length === 5 && await p.locator('#pz-panel .pz-game').count() === 3, 'five kept, three shown at first');
    await p.click('#pz-all'); ok(await p.locator('#pz-panel .pz-game').count() === 5, 'Show all'); await shot(p, 'many');
    const want = (await list(p))[3]; await resume(p, 3); same(strip(await state(p)), strip(want.state), 'the one tapped is the one resumed');
    ok(new Set((await list(p)).map(x => x.id)).size === 4, 'the others stay');
  });

  if (!D.ownHistory) test('History screen', async p => {
    await D.start(p, 0); await D.play(p, 5); const a = await state(p); await pause(p); await D.start(p, 1); await D.play(p, 5);
    await p.click('#hx-open'); await p.locator('.hx-log').scrollIntoViewIfNeeded(); await shot(p, 'history');
    const tags = await p.locator('.hx-tag').allTextContents(); ok(tags.sort().join() === 'In progress,Paused', 'one in progress, one paused', tags);
    ok(await p.locator('[data-hx="fin"]').count() === 0, 'no Mark finished on either');
    await p.click('.hx-log [data-pz="resume"]'); ok(await p.locator('.hx').count() === 0, 'Resume there goes to the game');
    same(strip(await state(p)), strip(a), 'the right one');
    await p.click('#hx-open'); await p.click('[data-hx="del"]'); await p.click('[data-hx="del"]');
    ok((await list(p)).length === 0 && (await games(p)).length === 1, 'deleting a paused game there removes both copies');
    await p.goto(url + 'bare.html'); await p.click('#hx-open'); ok(await p.locator('.hx-game').count() === 1, 'the history block works without this module');
    await p.click('#hx-back'); await D.round(p); await D.round(p); await D.oldEnd(p); await p.click('#hx-open');
    ok(/Unfinished/.test(await p.locator('.hx').textContent()) || D.endsFinished, 'and behaves as before');
  });

  // Every way a write can fail, in a pause and in a swap: from the k-th write on, writes throw.
  for (const [what, act] of [['pause', pause], ['swap', swap]]) for (const only of [null, LKEY, D.key]) test(`Storage full or blocked: ${what}, ${only || 'any key'}`, async p => {
    await D.start(p, 0); await D.play(p, 5); await pause(p); await D.start(p, 1); await D.play(p, 4);
    const start = await p.evaluate(() => JSON.stringify(localStorage));
    for (let k = 0; k < 8; k++) {
      await p.evaluate(s => { localStorage.clear(); Object.entries(JSON.parse(s)).forEach(([a, b]) => localStorage.setItem(a, b)); }, start); await p.reload();
      const was = strip(await state(p)), others = (await list(p)).map(x => strip(x.state));
      await p.evaluate(([k, only]) => { const real = Storage.prototype.setItem; let n = 0; window.failed = 0; Storage.prototype.setItem = function (a, b) { if ((!only || a === only) && n++ >= k) { window.failed++; throw new DOMException('full', 'QuotaExceededError'); } return real.call(this, a, b); }; window.heal = () => { Storage.prototype.setItem = real; }; }, [k, only]);
      await act(p); const failed = await p.evaluate(() => window.failed);
      const said = await p.locator('.pz-err').count(), now = strip(await state(p));
      const id = `${what}, ${only || 'any key'}, from write ${k + 1}`;
      if (!failed) { ok(!said, id + ": every write landed, no message"); break; }
      if (said) { if (JSON.stringify(sorted(now)) !== JSON.stringify(sorted(was))) ok(false, id + ': said nothing changed, but it did'); if (k === 0 && what === 'pause' && !only) await shot(p, 'full'); }
      await p.evaluate(() => window.heal()); await p.reload();
      // whatever happened, both games are still here, once each
      const all = [await state(p)].filter(s => s.phase !== 'setup').concat((await list(p)).map(x => x.state)).map(s => JSON.stringify(sorted(strip(s)))).sort();
      const want = [was].concat(others).map(s => JSON.stringify(sorted(s))).sort();
      ok(JSON.stringify(all) === JSON.stringify(want), `${id}: ${said ? 'says so; ' : ''}both games kept, once each`, all.length + ' found');
      ok((await games(p)).length === 2, `${id}: History untouched`);
    }
  });

  // The phone dies after the k-th write: later writes never land, then the app opens again.
  for (const [what, act] of [['pause', pause], ['swap', swap]]) test(`The app dies between two writes: ${what}`, async p => {
    await D.start(p, 0); await D.play(p, 5); await pause(p); await D.start(p, 1); await D.play(p, 4);
    const start = await p.evaluate(() => JSON.stringify(localStorage));
    for (let k = 0; k < 12; k++) {
      await p.evaluate(s => { localStorage.clear(); Object.entries(JSON.parse(s)).forEach(([a, b]) => localStorage.setItem(a, b)); }, start); await p.reload();
      const want = [await state(p)].concat((await list(p)).map(x => x.state)).map(s => JSON.stringify(sorted(strip(s)))).sort();
      // reads still see the writes, as they would before a crash; the phone's storage keeps only the first k
      await p.evaluate(k => {
        const S = Storage.prototype, real = S.setItem, get = S.getItem, ghost = {}; let n = 0; window.late = 0;
        S.setItem = function (a, b) { if (n++ < k) { delete ghost[a]; return real.call(this, a, b); } window.late++; ghost[a] = String(b); };
        S.getItem = function (a) { return a in ghost ? ghost[a] : get.call(this, a); };
      }, k);
      await act(p); const late = await p.evaluate(() => window.late); await p.reload();
      const all = [await state(p)].filter(s => s.phase !== 'setup').concat((await list(p)).map(x => x.state)).map(s => JSON.stringify(sorted(strip(s)))).sort();
      ok(JSON.stringify(all) === JSON.stringify(want) && !(await state(p)).pzId, `${what}, dead after write ${k}: both games there, once each`, all.length + ' found');
      ok((await games(p)).length === 2, `${what}, dead after write ${k}: two in History`);
      if (!late) break;
    }
  });

  test('A resumed game that can\'t be taken off the list at first', async p => {
    await D.start(p, 0); await D.play(p, 5); await pause(p);
    await p.evaluate(k => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (a, b) { if (a === k) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, a, b); }; window.heal = () => { Storage.prototype.setItem = real; }; }, LKEY);
    await resume(p); ok(await p.locator('#pz-line').count() === 0 && (await list(p)).length === 1, "isn't shown as paused while it's played");
    await D.finish(p); await p.evaluate(() => window.heal()); await D.toSetup(p);
    ok((await list(p)).length === 0 && await p.locator('#pz-panel').count() === 0 && !(await state(p)).pzId, 'and goes once the storage works');
    ok((await games(p)).every(D.isDone), 'its finished record stays finished');
  });

  test('Two tabs', async p => {
    await D.start(p, 0); await D.play(p, 2); const q = await p.context().newPage(); await q.goto(url);
    await D.play(q, 5); const far = await state(q); await pause(q);
    await p.waitForFunction(() => state.phase === 'setup'); ok(true, 'the other tab catches up'); await D.start(p, 1); await swap(p); same(strip(await state(p)), strip(far), 'and finds the game paused in the first');
    // a save here, in the moment between a change in the other tab and catching up with it
    await q.waitForFunction(k => localStorage.getItem(k) === JSON.stringify(state), D.key); await q.waitForTimeout(700); await q.waitForLoadState();
    const early = p.evaluate(() => new Promise(done => addEventListener('storage', () => setTimeout(() => { state.early = 1; save(); done(); }, 30), { once: true }))).catch(() => {}); await p.waitForTimeout(50);
    await q.evaluate(() => { state.far = 1; save(); }); await early; const now = await state(q); await p.waitForFunction(k => !state.early && localStorage.getItem(k) === JSON.stringify(state), D.key); ok(now.far === 1, 'the other tab keeps its change'); same([await saved(p), await state(p)], [now, now], "an old copy isn't saved over the other tab's change");
  });

  test('A tab in the background', async p => {
    await D.start(p, 0); await D.play(p, 2); const q = await p.context().newPage(); await q.goto(url);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); window.mark = 1; });
    await D.play(q, 5); await pause(q); await D.start(q, 1); await q.waitForTimeout(900); const [now, l] = [await state(q), await list(q)];
    ok(await p.evaluate(() => window.mark) === 1, "a hidden tab isn't reloaded"); await p.evaluate(() => { state.late = 1; save(); }).catch(() => {}); // as a clock running out there would
    await p.waitForFunction(() => !window.mark); same([await saved(q), await list(q)], [now, l], "its late save doesn't land on the newer game, or the paused one");
    // only looking at another tab of the app is no reason to load the game again, and lose what's half typed
    await p.evaluate(() => { window.mark = 2; }); await q.evaluate(() => { state.tab = 'elsewhere'; save(); }); await p.waitForTimeout(900);
    ok(await p.evaluate(() => window.mark) === 2, "How to play in one tab doesn't reload the other"); await p.evaluate(() => save()); ok(await p.evaluate(() => window.mark) === 2 && (await saved(p)).tab !== 'elsewhere', 'which can still save');
  });

  test('A quick double tap, and a game that could not be shown again', async p => {
    await D.start(p, 0); await D.play(p, 3); const was = await state(p);
    for (const b of ['#pz-end', '#pz-pause']) {
      await ask(p); await p.waitForTimeout(200); const at = await p.locator(b).boundingBox(); await p.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      ok(await p.locator('#pz-modal').count() === 1 && (await list(p)).length === 0, `a second tap at once doesn't choose ${b.slice(4)}`); same(await state(p), was, 'and changes nothing'); await p.click('#pz-close');
    }
    await p.evaluate(() => { PZ.valid = () => false; }); await pause(p); ok(/can't be paused/.test(await p.textContent('#pz-modal')), "a save that couldn't be opened again isn't put away");
    same([await state(p), await saved(p), await list(p)], [was, was, []], 'and stays as it was');
  });

  test('Leave it out is about this once', async p => {
    await D.start(p, 0); await D.play(p, 2); await pause(p); await D.start(p, 1); await D.play(p, 2); await p.evaluate(() => { PZ.busy = () => 'a score half typed'; });
    await swap(p); await p.click('#pz-drop'); await p.click('#pz-close'); const s = await state(p);
    await p.evaluate(() => { window.cardsPause.open(JSON.parse(localStorage.getItem(PZ.app + '-paused-v1'))[0].id); }); // what Resume in History does
    ok(await p.locator('#pz-drop').count() === 1, 'the next switch asks again'); same(await state(p), s, 'and nothing has moved');
  });

  test('Typing a name after a change of mind on Delete', async p => {
    await D.start(p, 0); await D.play(p, 2); await pause(p); await p.click('#pz-panel [data-pz="del"]');
    const box = p.locator('input[type="text"]').first(); await box.click(); await box.fill(''); await box.pressSequentially('Me'); await p.waitForTimeout(3800); await box.pressSequentially('gan');
    ok(await box.inputValue() === 'Megan', 'the name is typed straight through', await box.inputValue()); ok(await p.textContent('#pz-panel [data-pz="del"]') === 'Delete', 'and Delete is itself again');
  });

  test('Entries it can\'t read', async p => {
    await D.start(p, 0); await D.play(p, 2); await pause(p);
    await p.evaluate(k => { const a = JSON.parse(localStorage.getItem(k)); a.push({ v: 9, id: 'future', odd: true }, null, 'text'); localStorage.setItem(k, JSON.stringify(a)); }, LKEY); await p.reload();
    ok(await p.locator('#pz-panel .pz-game').count() === 1, 'are skipped'); await resume(p); await D.play(p, 1); await pause(p);
    const a = await list(p); ok(a.length === 4 && a.some(x => x && x.id === 'future'), 'and kept', JSON.stringify(a).slice(0, 200));
    await p.evaluate(k => localStorage.setItem(k, '{broken'), LKEY); await p.reload(); await D.start(p, 1); await pause(p);
    ok((await list(p)).length === 1 && await p.evaluate(k => Object.keys(localStorage).some(x => x.startsWith(k + '-unreadable') && localStorage.getItem(x) === '{broken'), LKEY), 'a list that is not JSON is set aside, not overwritten');
  });

  test('A save from before this change', async p => {
    await p.goto(url + 'old.html'); await D.start(p, 0); await D.play(p, 5); const old = await state(p);
    await p.goto(url); same(await state(p), old, 'loads as it was'); await pause(p); await resume(p); same(strip(await state(p)), strip(old), 'pauses and resumes');
    await p.goto(url + 'old.html'); same(strip(await state(p)), strip(old), 'and the old version can still open it');
  });

  for (const [what, fn] of Object.entries(D.extra || {})) test(what, p => fn(p, { ok, same, strip, state, list, games, ask, pause, resume, swap, shot, asFresh, url }));

  test('Dark', async p => { await D.start(p, 0); await D.play(p, 5); await pause(p); await shot(p, 'dark-setup'); await D.start(p, 1); await ask(p); await shot(p, 'dark-choice'); }, { colorScheme: 'dark' });

  // ONLY='Two tabs' runs just the tests whose name has that in it, while working on one
  const only = process.env.ONLY; if (only) { const all = queue.splice(0); queue.push(...all.filter(q => q.what.includes(only))); console.log(`ONLY ${queue.length} of ${all.length} tests\n`); }
  const worker = async () => { while (queue.length) await queue.shift()(); };
  await Promise.all(Array.from({ length: Math.max(2, Math.min(6, os.cpus().length)) }, worker));
  ok(errors.length === 0, 'no page errors', [...new Set(errors)].join('\n         '));
  await browser.close(); server.close();
  console.log(`\n${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
})();
