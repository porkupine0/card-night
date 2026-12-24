// Drives Pitch for check.js. Game 0 is partners (Us and Them), game 1 three-player cutthroat, both to 21.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const PARTNERS = ['Erik', 'Megan', 'Al', 'Bea'], THREE = ['Ann', 'Bo', 'Cy'];
const count = p => p.evaluate(() => state.hands.length);
const totals = p => p.evaluate(() => runGame().t);
const bid = async (p, who, n) => { await p.click('#newHand'); await p.click(`#bidder-${who}`); await p.click(`#bid-${n}`); await tap(p, 'saveEntry'); };
// took: who got High, Low, Jack, Game; 'none' for no Jack or a tied Game
const points = async (p, [high, low, jack, game]) => {
  await p.click('#enterPoints'); for (const [k, v] of [['high', high], ['low', low], ['jack', jack], ['game', game]]) await p.click(`#pt-${k}-${v}`); await tap(p, 'saveEntry');
};
const partners = async (p, target) => {
  for (const [k, v] of [['0-0', 'Erik'], ['0-1', 'Megan'], ['1-0', 'Al'], ['1-1', 'Bea']]) await p.fill(`#p-${k}`, v);
  await p.click(`#tg-${target}`); await p.click('#begin');
};

module.exports = {
  app: 'pitch', key: 'pitch-scorekeeper-v1',
  changes: ['tab'],
  async start(p, i) {
    if (!i) { await p.click('#mode-teams'); await partners(p, 21); return; }
    await p.click('#mode-cut3'); for (const [k, v] of THREE.entries()) await p.fill(`#name-${k}`, v); await p.click('#tg-21'); await p.click('#begin');
  },
  prefilled: async (p, i) => i ? await p.inputValue('#name-0') === 'Ann' && await p.inputValue('#name-2') === 'Cy' : await p.inputValue('#p-0-0') === PARTNERS[0] && await p.inputValue('#p-1-1') === 'Bea',
  // a step is half a hand: the bid, or who took what
  async play(p, n) {
    for (let k = 0; k < n; k++) {
      if (await p.locator('#enterPoints').count()) await points(p, [0, 0, 1, 1]);
      else await bid(p, (await count(p)) % 2, 2);
    }
  },
  async round(p) { const n = await count(p); while (await count(p) === n) await module.exports.play(p, 1); },
  async finish(p) {
    for (let i = 0; i < 20 && !await p.locator('#rematch').count(); i++) {
      if (!await p.locator('#enterPoints').count()) await bid(p, 0, 4);
      await points(p, [0, 0, 0, 0]);
    }
  },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['a bid not locked in', async p => { await p.click('#newHand'); await p.click('#bidder-1'); }],
    ['a change to a locked bid', async p => { if (!await p.locator('#changeBid').count()) await bid(p, 1, 2); await p.click('#changeBid'); await p.click('#bid-4'); }],
    ['a hand half scored', async p => { if (!await p.locator('#enterPoints').count()) await bid(p, 1, 2); await p.click('#enterPoints'); await p.click('#pt-high-0'); }],
    ['card points typed', async p => { if (!await p.locator('#enterPoints').count()) await bid(p, 1, 2); await p.click('#enterPoints'); await p.fill('#gc-0', '14'); }],
    ['a change to an old hand', async p => { if (!await count(p)) await module.exports.round(p); await p.click('#edit-0'); await p.click('#bid-3'); }],
  ],
  extra: {
    async 'A game scored by hand, paused with a bid in'(p, t) {
      await partners(p, 11);
      await bid(p, 1, 3); await points(p, [1, 1, 1, 0]);      // Al bids 3 and makes it: Them 3, Us 1
      await bid(p, 0, 4); await points(p, [0, 0, 'none', 0]); // Erik bids 4, only 3 to be had: set, -4
      t.same(await totals(p), [-3, 3], '-3 to 3');
      await bid(p, 2, 2);                                     // Megan bids 2
      const before = await t.state(p);
      t.ok(before.pending && before.pending.bidder === 2 && before.pending.bid === 2, 'a bid is in');
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Erik & Megan -3 · Al & Bea 3', 'Us and Them are listed by their players', row);
      t.ok(/2 hands · Megan bid 2 · to 11/.test(await p.textContent('#pz-panel .pz-hint')), 'with the bid', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was, bid and all');
      t.ok(/Megan bid 2/.test(await p.textContent('#app h2')), 'still waiting on the points');
      await points(p, [0, 1, 0, 0]);                          // Us 3, Them 1
      await bid(p, 3, 4); await points(p, [1, 1, 1, 1]);      // Bea takes all 4
      await bid(p, 1, 3); await points(p, [1, 1, 1, 0]);      // Al makes 3
      t.same(await totals(p), [1, 11], '1 to 11'); t.ok(/Them win/.test(await p.textContent('.banner')), 'Them win', await p.textContent('.banner'));
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Us'); t.ok(g.done && g.winners[0] === 1, 'History has it');
    },
    async 'A match keeps its tally'(p, t) {
      await module.exports.start(p, 0); await module.exports.finish(p);
      const won = (await p.textContent('.banner .match')).replace(/\s+/g, ' '); await tap(p, 'rematch'); await module.exports.play(p, 3);
      const tally = (await p.textContent('.match')).replace(/\s+/g, ' '), before = await t.state(p); t.ok(tally.trim() === won.trim(), 'the match goes on after game 1', tally + ' / ' + won);
      await t.pause(p); t.ok(/match 1–0/.test(await p.textContent('#pz-panel')), 'the list shows the match'); await t.shot(p, 'match');
      await module.exports.start(p, 1); await module.exports.play(p, 4); await t.swap(p);
      t.same(t.strip(await t.state(p)), t.strip(before), 'the same game of the match'); t.ok((await p.textContent('.match')).replace(/\s+/g, ' ') === tally, 'the same tally');
      await module.exports.finish(p); const done = (await p.textContent('.banner .match')).replace(/\s+/g, ' ');
      await t.swap(p); t.ok((await t.list(p)).length === 1, 'switching games between two games of a match keeps the match');
      await t.swap(p); t.ok((await p.textContent('.banner .match')).replace(/\s+/g, ' ') === done, 'with the last game counted'); await tap(p, 'rematch');
      t.ok(await p.evaluate(() => state.match.results.length) === 2, 'and Next game carries on'); const g = await t.games(p); t.ok(g.length === 3 && g.filter(x => x.done).length === 2, 'one record per game', g.length);
    },
    async 'A match, switched away from after its first game'(p, t) {
      await module.exports.start(p, 1); await module.exports.play(p, 3); await t.pause(p); await module.exports.start(p, 0); await module.exports.finish(p);
      const tally = (await p.textContent('.banner .match')).replace(/\s+/g, ' ');
      await t.swap(p); t.ok((await t.list(p)).length === 1, 'the finished game waits with its match');
      await p.click('#hx-open'); const row = p.locator('.hx-game', { hasText: 'Erik' }); await row.scrollIntoViewIfNeeded(); await t.shot(p, 'history-match');
      t.ok(/Paused/.test(await row.textContent()) && await row.locator('[data-pz="resume"]').count() === 1, 'History shows it as paused, with Resume');
      await row.locator('[data-pz="resume"]').click(); t.ok((await p.textContent('.banner .match')).replace(/\s+/g, ' ') === tally, 'back with its tally');
      await tap(p, 'rematch'); t.ok(await p.evaluate(() => state.match.results.length) === 1, 'and Next game counts it');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
