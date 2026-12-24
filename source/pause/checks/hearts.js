// Drives Hearts for check.js. Both games are four players, with different names.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const PEOPLE = [['Erik', 'Megan', 'Al', 'Bea'], ['Ann', 'Bo', 'Cy', 'Di']];
const count = p => p.evaluate(() => state.hands.length);
const totals = p => p.evaluate(() => totalsAfter(state.hands.length));
async function hand(p, pts, queen) {
  await p.click('#newHand'); for (const [i, v] of pts.entries()) await p.fill(`#pts-${i}`, String(v)); await p.click(`#queen-${queen}`); await tap(p, 'saveHand');
}
const moon = async (p, who) => { await p.click('#newHand'); await p.click('#moonBtn'); await p.click(`#moon-${who}`); await tap(p, 'saveHand'); };

module.exports = {
  app: 'hearts', key: 'hearts-scorekeeper-v1',
  changes: ['tab'],
  async start(p, i) { for (const [k, v] of PEOPLE[i].entries()) await p.fill(`#name-${k}`, v); await p.click('#start'); },
  prefilled: async (p, i) => await p.inputValue('#name-0') === PEOPLE[i][0] && await p.inputValue('#name-3') === PEOPLE[i][3],
  async play(p, n) { for (let k = 0; k < n; k++) { const q = (await count(p)) % 4; await hand(p, [0, 1, 2, 3].map(i => i === q ? 16 : i === (q + 1) % 4 ? 10 : 0), q); } },
  round: p => module.exports.play(p, 1),
  async finish(p) { for (let i = 0; i < 12 && !await p.locator('#rematch').count(); i++) await moon(p, 0); },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['points typed', async p => { await p.click('#newHand'); await p.fill('#pts-0', '4'); }],
    ['only the Queen tapped', async p => { await p.click('#newHand'); await p.click('#queen-2'); }],
    ['a moon not posted', async p => { await p.click('#newHand'); await p.click('#moonBtn'); }],
    ['a change to an old hand', async p => { if (!await count(p)) await module.exports.play(p, 1); await p.click('#edit-0'); await p.fill('#pts-2', '5'); }],
  ],
  extra: {
    async 'A game scored by hand, paused partway'(p, t) {
      await module.exports.start(p, 0);
      await hand(p, [4, 15, 7, 0], 1); // Megan takes the Queen
      await moon(p, 2);                // Al shoots the moon: everyone else +26
      await hand(p, [13, 0, 5, 8], 0);
      t.same(await totals(p), [43, 41, 12, 34], '43, 41, 12, 34');
      const before = await t.state(p);
      await t.pause(p); t.ok((await t.list(p))[0].sum.lowWins === true, 'low wins is noted for Card Night');
      await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Erik 43 · Megan 41 · Al 12 · Bea 34', 'the list shows the scores', row);
      t.ok(/3 hands · Bea deals next · no passing/.test(await p.textContent('#pz-panel .pz-hint')), 'with the dealer and the pass', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
      t.ok(/No passing this hand/.test(await p.textContent('.pass')), 'the fourth hand has no passing');
      await moon(p, 2); await moon(p, 2);
      t.same(await totals(p), [95, 93, 12, 86], '95, 93, 12, 86'); t.ok(await p.locator('#rematch').count() === 0, 'nobody at 100 yet');
      await hand(p, [5, 1, 0, 20], 3);
      t.same(await totals(p), [100, 94, 12, 106], '100, 94, 12, 106'); t.ok(/Al wins with 12/.test(await p.textContent('.banner')), 'the lowest score wins');
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Erik'); t.ok(g.done && g.winners.length === 1 && g.winners[0] === 2, 'History has it');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
