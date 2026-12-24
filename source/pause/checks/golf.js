// Drives Card Golf for check.js. Game 0 is Erik and Megan, game 1 is a 3-player game with other names.
const P = [['Erik','Megan'],['Ann','Bo','Cy']];
const txt = s => s.replace(/\s+/g, ' ').trim();
const post = async (p, h) => { await p.click('#newHole'); for (const [i, v] of h.entries()) await p.fill('#score-' + i, String(v)); await p.click('#saveHole'); };
const M = module.exports = {
  app:'card-golf', key:'card-golf-scorecard-v1', changes:['tab'], random:['id'], ownHistory:true,
  async start(p,i){ while (await p.evaluate(()=>state.count) > P[i].length) await p.click('#minus'); while (await p.evaluate(()=>state.count) < P[i].length) await p.click('#plus'); for (const [k,v] of P[i].entries()) await p.fill('#name-'+k, v); await p.click('#start'); },
  prefilled: async (p,i) => await p.inputValue('#name-0') === P[i][0],
  async play(p,n){ n = Math.min(n, 8); for (let k=0;k<n;k++){ if (await p.evaluate(()=>state.holes.length) >= 8) return; await M.hole(p,k); } },
  async hole(p,k){ await p.click('#newHole'); const c = await p.evaluate(()=>state.players.length); for (let i=0;i<c;i++) await p.fill('#score-'+i, String(k+i)); await p.click('#saveHole'); },
  round: p => M.hole(p,3),
  async finish(p){ while (await p.locator('#newHole').count()) await M.hole(p,2); },
  toSetup: async p => { if (await p.locator('#newsetup2').count()) await p.click('#newsetup2'); },
  oldEnd: async p => { await p.click('#newgame'); await p.click('#newgame'); },
  isDone: g => g.holes.length === 9,
  busy: [
    ['a hole half typed', async p => { await p.click('#newHole'); await p.fill('#score-0','7'); }],
    ['a hole being fixed', async p => { if (!await p.evaluate(() => state.holes.length)) await M.hole(p,3); await p.click('[data-act="editCell"]'); await p.fill('#score-0','12'); }],
  ],
  extra: {
    async 'A game scored by hand, paused after 4 holes'(p, t) {
      await M.start(p, 0);
      await post(p, [4, -5]); await post(p, [0, 12]); await post(p, [-10, 3]); await post(p, [7, 7]);
      const mid = await t.state(p); await t.pause(p);
      t.ok(txt(await p.textContent('#pz-panel .pz-score')) === 'Erik 1 · Megan 17', 'the list shows Erik 1, Megan 17', await p.textContent('#pz-panel'));
      t.ok(/^4 holes · Erik deals hole 5/.test(txt(await p.textContent('#pz-panel .pz-hint'))), 'and that Erik deals hole 5', await p.textContent('#pz-panel .pz-hint'));
      await M.start(p, 1); await M.finish(p); await M.toSetup(p); await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(mid), 'resumed as it was');
      t.ok(/Dealer Erik/.test(await p.textContent('.tee')) && /Thru 4/.test(await p.textContent('.board')), "hole 5, Erik's deal, thru 4");
      for (const h of [[5, 2], [-30, 9], [10, 10], [6, 1]]) await post(p, h);                  // Erik -8, Megan 39
      await post(p, [8, -30]);                                                                  // Erik 0, Megan 9
      t.same(await p.evaluate(() => totalsAfter(9)), [0, 9], '0 to 9'); t.ok(/Erik\s*Total 0/.test(await p.textContent('.jacket')), 'Erik wins the jacket', await p.textContent('.jacket'));
      const g = (await t.games(p)).find(x => x.players[0] === 'Erik'); t.same(g.holes, [[4,-5],[0,12],[-10,3],[7,7],[5,2],[-30,9],[10,10],[6,1],[8,-30]], 'History has the same nine holes');
    },
    async 'Its own History: Resume, Delete and Restore'(p, t) {
      await M.start(p, 0); await M.play(p, 5); const a = await t.state(p); await t.pause(p); await M.start(p, 1); await M.play(p, 2); const b = await t.state(p);
      await p.click('#statsBtn'); const row = p.locator('.gitem', { hasText: 'Erik' }); await row.scrollIntoViewIfNeeded(); await t.shot(p, 'history');
      t.same((await p.locator('.gitem .tag').allTextContents()).sort(), ['In progress', 'Paused'], 'one in progress, one paused');
      t.ok(await row.locator('[data-act="resume"]').count() === 0 && await row.locator('[data-pz="resume"]').count() === 1, 'one Resume, for the paused copy');
      const file = g => ({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'card-golf', games: [g] })) });
      const before = await t.games(p), rec = before.find(x => x.id === a.id);
      await p.setInputFiles('#importFile', file({ ...rec, holes: rec.holes.concat([[9, 9], [9, 9]]) })); await p.waitForFunction(() => histMsg);
      t.same(await t.games(p), before, "Restore doesn't replace or double a paused game's record");
      await row.locator('[data-pz="resume"]').click(); t.same(t.strip(await t.state(p)), t.strip(a), 'Resume there brings back the paused copy'); t.ok(await p.locator('#newHole').count() === 1, 'on the game screen');
      t.same((await t.list(p)).map(x => t.strip(x.state)), [t.strip(b)], 'and pauses the other');
      await p.click('#statsBtn'); const other = p.locator('.gitem', { hasText: 'Ann' }), del = other.locator('[data-act="delGame"]');
      await del.click(); t.ok(await del.textContent() === 'Tap to delete paused game', 'Delete says what goes'); t.ok((await t.list(p)).length === 1, 'and waits for a second tap');
      await del.click(); t.ok((await t.list(p)).length === 0 && (await t.games(p)).length === 1, 'then both copies go');
      await p.click('#back'); t.same(t.strip(await t.state(p)), t.strip(a), 'the game being played stays');
    },
    async 'Resume an unfinished game that has no paused copy'(p, t) {
      await M.start(p, 0); await M.play(p, 3); const a = await t.state(p); await t.ask(p); await p.click('#pz-end');
      const old = async () => { await p.click('#statsBtn'); await p.locator('.gitem', { hasText: 'Erik' }).locator('[data-act="resume"]').click(); };
      await old(); let s = await t.state(p); t.same([s.id, s.holes, s.players, s.dealer0, s.phase], [a.id, a.holes, a.players, a.dealer0, 'play'], 'from setup, as before'); t.ok((await t.list(p)).length === 0, 'nothing is paused for it');
      await t.ask(p); await p.click('#pz-end'); await M.start(p, 1); const zero = await t.state(p); // not one hole scored: only the paused list can keep this one
      await old(); s = await t.state(p); t.same([s.id, s.holes], [a.id, a.holes], 'and while another game is under way'); t.same((await t.list(p)).map(x => t.strip(x.state)), [t.strip(zero)], 'which is paused, whole');
      await t.asFresh(p, 'after Resume from Stats'); await t.swap(p); t.same(t.strip(await t.state(p)), t.strip(zero), 'and comes back');
      await p.click('#pz-line'); await p.click('[data-pz="del"]'); await p.click('[data-pz="del"]'); // drop the paused copy: its History record stays
      await M.play(p, 2); await p.click('#newHole'); await p.fill('#score-0', '7'); await old(); t.ok(/a hole that isn't posted/.test(await p.textContent('#pz-modal')), 'a half-typed hole asks first'); await t.shot(p, 'history-busy');
      await p.click('#pz-close'); await p.click('#back'); t.ok(await p.inputValue('#score-0') === '7', 'and is still there'); await old(); await p.click('#pz-drop'); await p.click('#pz-swap');
      t.same((await t.state(p)).id, a.id, 'then it switches'); t.ok((await t.list(p))[0].state.holes.length === 2, 'with both holes of the other kept');
      await p.click('#pz-line'); await p.locator('#pz-modal [data-pz="resume"]').click(); await p.click('#pz-line'); await p.click('[data-pz="del"]'); await p.click('[data-pz="del"]'); // again no paused copy of a
      const was = await t.state(p), all = await t.games(p); await p.evaluate(() => { const S = Storage.prototype, real = S.setItem; S.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; window.heal = () => { S.setItem = real; }; });
      await old(); t.ok(/storage is full/.test(await p.textContent('.pz-err')), 'with storage full it says so'); await p.evaluate(() => window.heal()); await p.reload(); t.same([await t.state(p), await t.games(p)], [was, all], 'and nothing has changed');
    },
    async 'Rename reaches paused games'(p, t) {
      await M.start(p, 0); await M.play(p, 3); await t.pause(p); await M.start(p, 0); await t.pause(p); await M.start(p, 0); await M.finish(p); // one scored, one not, one finished
      const rename = async (from, to) => { await p.click('#statsBtn'); await p.locator('[data-act="player"]', { hasText: from }).first().click(); await p.click('[data-act="rename"]'); await p.fill('#rename', to); await p.click('#doRename'); };
      await rename('Megan', ' erik '); t.ok(/both played in the same game/.test(await p.textContent('.err')), "two players of one game can't be merged"); await p.click('#back');
      await rename('Megan', 'Meg'); const l = await t.list(p); t.same(l.map(x => [x.state.players, x.sum.sides.map(s => [s.name, s.players[0]]), x.state.names.slice(0, 2)]), [0, 1].map(() => [['Erik', 'Meg'], [['Erik', 'Erik'], ['Meg', 'Meg']], ['Erik', 'Meg']]), 'both paused games have the new name'); t.ok(l.every(x => /^(Erik|Meg) deals/.test(x.sum.note)) && !/Megan/.test(JSON.stringify(l)), 'wherever it is written', l.map(x => x.sum.note).join());
      await p.click('#back'); await M.toSetup(p); await t.resume(p, 1); await M.finish(p); t.ok((await t.games(p)).every(g => g.players.join() === 'Erik,Meg'), 'and History keeps it once one is finished');
      // a name only a paused, unscored game has
      await M.toSetup(p); await p.fill('#name-0', 'Meg'); await p.fill('#name-1', 'Zed'); await p.click('#start'); await t.pause(p); await p.fill('#name-0', 'Erik'); await p.fill('#name-1', 'Cy'); await p.click('#start'); await M.finish(p);
      await rename('Meg', 'Zed'); t.ok(/both played in the same game/.test(await p.textContent('.err')), 'a paused game counts for that too');
    },
    async 'A score being fixed on a finished card'(p, t) {
      await M.start(p, 0); await M.play(p, 2); await t.pause(p); await M.start(p, 1); await M.finish(p); await p.click('[data-act="editCell"]'); await p.fill('#score-0', '12');
      await t.swap(p); t.ok(/a change to hole 1 that isn't saved/.test(await p.textContent('#pz-modal')), 'asks before it is lost'); await p.click('#pz-close'); t.ok(await p.inputValue('#score-0') === '12', 'and it is still there'); await p.click('#saveHole');
      await t.swap(p); t.ok((await t.games(p)).find(g => g.players[0] === 'Ann').holes[0][0] === 12 && await p.locator('#newHole').count() === 1, 'saved, then switched without asking');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
