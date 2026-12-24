// Drives Cribbage for check.js. Game 0 is Erik and Megan, game 1 is a 3-player game with other names.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const count = async (p, v) => { await p.click(`#cnt-${v}`); await tap(p, 'commitCount'); };
const totals = p => p.evaluate(() => totals());
const PEOPLE = [['Erik', 'Megan'], ['Ann', 'Bo', 'Cy']];

module.exports = {
  app: 'cribbage', key: 'cribbage-board-v1',
  changes: ['tab'], // a resumed game always opens on its board
  async start(p, i) {
    await p.click(`#mode-${PEOPLE[i].length}`);
    for (const [k, v] of PEOPLE[i].entries()) await p.fill(`#name-${k}`, v);
    await tap(p, 'begin');
  },
  prefilled: async (p, i) => await p.inputValue('#name-0') === PEOPLE[i][0] && await p.inputValue('#name-1') === PEOPLE[i][1],
  // n scores or steps, one at a time, so a small n stops mid-hand
  async play(p, n) {
    for (let k = 0; k < n; k++) {
      if (await p.locator('#donePeg').count()) {
        const pegged = await p.evaluate(() => state.events.filter(e => e.h === hIdx()).length);
        if (pegged < 2) await p.click(`#peg-${pegged}-${pegged + 2}`); else await tap(p, 'donePeg');
      } else await count(p, 4 + k % 3);
    }
  },
  async round(p) { const h = await p.evaluate(() => hIdx()); while (await p.evaluate(() => hIdx()) === h) await module.exports.play(p, 1); },
  async finish(p) { for (let i = 0; i < 200 && !await p.locator('#rematch').count(); i++) { if (await p.locator('#donePeg').count()) { await p.click('#peg-0-12'); if (await p.locator('#donePeg').count()) await tap(p, 'donePeg'); } else await count(p, 12); } },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['a count not scored', async p => { if (await p.locator('#donePeg').count()) await tap(p, 'donePeg'); await p.click('#cnt-8'); }],
    ['cards in the hand checker', async p => { if (await p.locator('#donePeg').count()) await tap(p, 'donePeg'); await tap(p, 'openCalc'); if (!await p.locator('#rk-hand-5').count()) { await p.click('#setStarter'); await p.click('#rk-starter-5'); await p.click('#su-starter-S'); } await p.click('#rk-hand-5'); }],
    ['a cut card half picked', async p => { await p.click('#setStarter, #changeStarter'); await p.click('#rk-starter-9'); }],
  ],
  extra: {
    async 'A game scored by hand, paused mid-count'(p, t) {
      // Erik deals. Pegging: Megan 2+3, Erik 1. Megan counts first.
      await module.exports.start(p, 0);
      await p.click('#setStarter'); await p.click('#rk-starter-11'); await p.click('#su-starter-H'); await p.click('#heels'); // Erik 2
      await p.click('#peg-1-2'); await p.click('#peg-1-3'); await p.click('#peg-0-1'); await tap(p, 'donePeg');              // Erik 3, Megan 5
      await count(p, 8);                                                                                                     // Megan 13
      t.ok(/Count Erik's hand/.test(await p.textContent('.step .big')), "it's Erik's count");
      const before = await t.state(p);
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      t.ok(/Erik 3 · Megan 13/.test((await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' ')), 'the list shows Erik 3, Megan 13', await p.textContent('#pz-panel'));
      t.ok(/1 hand · counting Erik's hand · to 121/.test(await p.textContent('#pz-panel .pz-hint')), "and that it's Erik's count");
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
      t.ok(/Count Erik's hand/.test(await p.textContent('.step .big')) && /Erik deals/.test(await p.textContent('.step')), "still Erik's count, Erik's deal");
      await tap(p, 'undo'); await tap(p, 'undo'); t.same(await totals(p), [3, 5], 'undo still takes back the last score');
      await count(p, 8);
      // check Erik's hand with the cards: 5-5-10-J with the J of hearts cut is 15-2 six times (12), and two pairs (4)
      await tap(p, 'openCalc'); for (const [r, s] of [[5, 'S'], [5, 'H'], [10, 'C'], [11, 'D']]) { await p.click(`#rk-hand-${r}`); await p.click(`#su-hand-${s}`); }
      t.ok(/Score 16 /.test(await p.textContent('#useCalc')), 'the hand checker says 16', await p.textContent('#useCalc')); await tap(p, 'useCalc'); // Erik 19
      await count(p, 0);                                                                                                      // Erik's crib, a nineteen
      t.ok(/Hand 2 · Megan deals/.test(await p.textContent('.step')), 'the deal passes to Megan'); t.same(await totals(p), [19, 13], '19 to 13');
      // each hand from here: the other player counts 24, the dealer 0, the crib 0
      for (let i = 0; i < 4; i++) { await tap(p, 'donePeg'); await count(p, 24); await count(p, 0); await count(p, 0); }          // Erik 67, Megan 61
      t.same(await totals(p), [67, 61], '67 to 61');
      await tap(p, 'donePeg'); await count(p, 29); await count(p, 0); await count(p, 0);                                       // Erik 96
      await tap(p, 'donePeg'); await count(p, 20); await count(p, 24); t.same(await totals(p), [120, 81], '120 to 81');         // Megan 81, Erik 120
      await p.click('#cnt-29'); await tap(p, 'commitCount');                                                                    // his crib: 1 of 29 is enough
      t.same(await totals(p), [121, 81], 'Erik pegs out at exactly 121'); t.ok(/Skunk!/.test(await p.textContent('.banner')), 'and 81 is a skunk');
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Erik'); t.same(g.rounds.reduce((a, r) => a.map((v, i) => v + r[i]), [0, 0]), [121, 81], 'History adds up to the same'); t.ok(g.done && g.winners[0] === 0, 'and has Erik winning');
    },
    async 'A match keeps its tally'(p, t) {
      await module.exports.start(p, 0); await module.exports.finish(p);
      const won = (await p.textContent('.banner .match')).replace(/\s+/g, ' '); await tap(p, 'rematch'); await module.exports.play(p, 3);
      const tally = (await p.textContent('.match')).replace(/\s+/g, ' '), before = await t.state(p); t.ok(tally.trim() === won.trim(), 'the match goes on after game 1', tally + ' / ' + won);
      await t.pause(p); t.ok(/match \d+–\d+/.test(await p.textContent('#pz-panel')), 'the list shows the match'); await t.shot(p, 'match');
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
      await row.locator('[data-hx="del"]').click(); t.ok(/Tap to delete paused game/.test(await row.textContent()), 'and says so before deleting it');
      await row.locator('[data-pz="resume"]').click(); t.ok((await p.textContent('.banner .match')).replace(/\s+/g, ' ') === tally, 'back with its tally');
      await tap(p, 'rematch'); t.ok(await p.evaluate(() => state.match.results.length) === 1, 'and Next game counts it');
    },
    async 'Partners'(p, t) {
      await p.click('#mode-4t'); await p.fill('#p-0-0', 'Erik'); await p.fill('#p-0-1', 'Megan'); await p.fill('#p-1-0', 'Al'); await p.fill('#p-1-1', 'Bea'); await tap(p, 'begin'); await module.exports.play(p, 5);
      const before = await t.state(p); await t.pause(p); t.ok(/Erik & Megan \d+ · Al & Bea \d+/.test((await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' ')), 'unnamed teams are listed by their players', await p.textContent('#pz-panel .pz-score'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
