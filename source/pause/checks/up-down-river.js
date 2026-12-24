// Drives Up & Down the River for check.js. Game 0 is three players from 4 cards, game 1 four players from 5.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const GAMES = [{ cards: 4, p: ['Ann', 'Bo', 'Cy'] }, { cards: 5, p: ['Erik', 'Megan', 'Al', 'Bea'] }];
const count = p => p.evaluate(() => state.rounds.length);
const size = p => p.evaluate(() => state.players.length);
const totals = p => p.evaluate(() => totals());
async function bids(p, list, trump) {
  await p.click('#newRound'); if (trump) await p.click(`#trump-${trump}`); for (const [i, v] of list.entries()) await p.click(`#bid-${i}-${v}`); await tap(p, 'saveEntry');
}
// all but the last player's tricks: that one fills itself in
async function tricks(p, list) {
  await p.click('#enterTricks'); for (const [i, v] of list.slice(0, -1).entries()) await p.click(`#trick-${i}-${v}`); await tap(p, 'saveEntry');
}
async function setUp(p, i, cards) {
  const g = GAMES[i], n = g.p.length;
  while (await p.locator('input[data-name]').count() < n) await p.click('#plus');
  while (await p.locator('input[data-name]').count() > n) await p.click('#minus');
  for (const [k, v] of g.p.entries()) await p.fill(`#name-${k}`, v);
  const at = () => p.evaluate(() => state.setup.start);
  while (await at() > cards) await p.click('#cminus');
  while (await at() < cards) await p.click('#cplus');
  await p.click('#begin');
}
// everyone bids 0 but the first, who bids and takes the lot
const easy = async p => { const n = await size(p), c = await p.evaluate(() => dealt(state.rounds.length)); return [c, ...Array(n - 1).fill(0)]; };

module.exports = {
  app: 'up-down-river', key: 'river-scorekeeper-v1',
  changes: ['tab'],
  start: (p, i) => setUp(p, i, GAMES[i].cards),
  prefilled: async (p, i) => await p.locator('input[data-name]').count() === GAMES[i].p.length && await p.inputValue('#name-0') === GAMES[i].p[0] && await p.inputValue('#name-1') === GAMES[i].p[1],
  // a step is half a round: the bids, or the tricks
  async play(p, n) {
    for (let k = 0; k < n; k++) {
      if (await p.locator('#enterTricks').count()) await tricks(p, await easy(p));
      else await bids(p, await easy(p), 'H');
    }
  },
  async round(p) { const n = await count(p); while (await count(p) === n) await module.exports.play(p, 1); },
  async finish(p) { for (let i = 0; i < 40 && !await p.locator('#rematch').count(); i++) await module.exports.play(p, 1); },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['bids half in', async p => { await p.click('#newRound'); await p.click('#bid-1-0'); }],
    ['only the trump tapped', async p => { await p.click('#newRound'); await p.click('#trump-S'); }],
    ['a change to locked bids', async p => { if (!await p.locator('#changeBids').count()) await bids(p, await easy(p), 'H'); await p.click('#changeBids'); await p.click('#trump-C'); }],
    ['tricks not posted', async p => { if (!await p.locator('#enterTricks').count()) await bids(p, await easy(p), 'H'); await p.click('#enterTricks'); await p.click('#trick-1-0'); }],
    ['a change to an old round', async p => { if (!await count(p)) await module.exports.round(p); await p.click('#edit-0'); await p.click('#bid-0-1'); }],
  ],
  extra: {
    async 'A game scored by hand, paused with the bids in'(p, t) {
      await setUp(p, 0, 3); // 3 2 1, forehead, 1 2 3
      const whole = async (b, k) => { await bids(p, b, 'D'); await tricks(p, k); };
      await whole([1, 1, 0], [1, 2, 0]); // 11, 0, 10
      await whole([0, 1, 1], [0, 1, 1]); // 10, 11, 11
      await whole([1, 0, 1], [1, 0, 0]); // 11, 10, 0
      t.same(await totals(p), [32, 21, 21], '32, 21, 21');
      await bids(p, [1, 0, 0], 'S');
      const before = await t.state(p);
      t.ok(before.pending && before.pending.bids.join() === '1,0,0' && before.pending.trump === 'S', 'bids are in');
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Ann 32 · Bo 21 · Cy 21', 'the list shows the scores', row);
      t.ok(/3 rounds · round 4 of 7, forehead · bids are in/.test(await p.textContent('#pz-panel .pz-hint')), 'with the place on the river', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was, bids and trump and all');
      t.ok(/Bids are in/.test(await p.textContent('#app')) && /trump ♠/.test(await p.textContent('.strip')), 'still waiting on the tricks');
      await tricks(p, [1, 0, 0]);        // all three made: 11, 10, 10
      await whole([0, 1, 0], [0, 0, 1]); // 10, 0, 0
      await whole([2, 0, 0], [2, 0, 0]); // 12, 10, 10
      await whole([0, 3, 0], [0, 3, 0]); // 10, 13, 10
      t.same(await totals(p), [75, 54, 51], '75, 54, 51'); t.ok(/Ann wins with 75/.test(await p.textContent('.banner')), 'Ann wins', await p.textContent('.banner'));
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Ann'); t.ok(g.done && g.winners.length === 1 && g.winners[0] === 0, 'History has it');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
