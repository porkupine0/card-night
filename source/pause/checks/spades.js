// Drives Spades for check.js. Game 0 is Us and Them with four names, game 1 two named teams.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const GAMES = [{ teams: ['', ''], p: ['Erik', 'Megan', 'Al', 'Bea'] }, { teams: ['Owls', 'Foxes'], p: ['Ann', 'Bo', 'Cy', 'Di'] }];
const count = p => p.evaluate(() => state.hands.length);
const totals = p => p.evaluate(() => run().score);
// bids by seat (0 and 2 are the first team); 'nil' for nil
async function bids(p, list) {
  await p.click('#newHand'); for (const [i, v] of list.entries()) await p.click(`#bid-${i}-${v}`); await tap(p, 'saveEntry');
}
// taps: [seat whose buttons to use, tricks]. The last count fills itself in.
async function tricks(p, taps) {
  await p.click('#enterTricks'); for (const [i, v] of taps) await p.click(`#trick-${i}-${v}`); await tap(p, 'saveEntry');
}
const setUp = async (p, i, target) => {
  const g = GAMES[i];
  for (const t of [0, 1]) { await p.fill(`#tname-${t}`, g.teams[t]); await p.fill(`#p-${t}-0`, g.p[t * 2]); await p.fill(`#p-${t}-1`, g.p[t * 2 + 1]); }
  await p.click(`#tg-${target}`); await p.click('#start');
};

module.exports = {
  app: 'spades', key: 'spades-scorekeeper-v1',
  changes: ['tab'],
  start: (p, i) => setUp(p, i, 500),
  prefilled: async (p, i) => await p.inputValue('#p-0-0') === GAMES[i].p[0] && await p.inputValue('#p-1-1') === GAMES[i].p[3],
  // a step is half a hand: the bids, or the tricks
  async play(p, n) {
    for (let k = 0; k < n; k++) {
      if (await p.locator('#enterTricks').count()) await tricks(p, [[0, 7]]);
      else await bids(p, [4, 3, 3, 3]);
    }
  },
  async round(p) { const n = await count(p); while (await count(p) === n) await module.exports.play(p, 1); },
  async finish(p) {
    for (let i = 0; i < 20 && !await p.locator('#rematch').count(); i++) {
      if (!await p.locator('#enterTricks').count()) await bids(p, [7, 1, 6, 1]);
      await tricks(p, [[0, 13]]);
    }
  },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['bids half in', async p => { await p.click('#newHand'); await p.click('#bid-1-4'); }],
    ['a change to locked bids', async p => { if (!await p.locator('#changeBids').count()) await bids(p, [4, 3, 3, 3]); await p.click('#changeBids'); await p.click('#bid-0-nil'); }],
    ['tricks not posted', async p => { if (!await p.locator('#enterTricks').count()) await bids(p, [4, 3, 3, 3]); await p.click('#enterTricks'); await p.click('#trick-0-6'); }],
    ['a change to an old hand', async p => { if (!await count(p)) await module.exports.round(p); await p.click('#edit-0'); await p.click('#bid-0-5'); }],
  ],
  extra: {
    async 'A game scored by hand, paused with the bids in'(p, t) {
      await setUp(p, 0, 300);
      await bids(p, [4, 3, 3, 3]); await tricks(p, [[0, 9]]);                   // Us bid 7 take 9: 70, 2 bags. Them bid 6 take 4: -60
      await bids(p, ['nil', 4, 5, 3]); await tricks(p, [[0, 0], [2, 6]]);       // Erik's nil 100, Megan 5 take 6: 50, 1 bag. Them 7 take 7: 70
      t.same(await totals(p), [220, 10], '220 to 10');
      await bids(p, [6, 2, 5, 1]);
      const before = await t.state(p);
      t.ok(before.pending && before.pending.bids.join() === '6,2,5,1', 'bids are in');
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Erik & Megan 220 · Al & Bea 10', 'Us and Them are listed by their players', row);
      t.ok(/2 hands · bids are in · to 300 · bags 3–0/.test(await p.textContent('#pz-panel .pz-hint')), 'with the bids and bags', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was, bids and all');
      t.ok(/11 of 13 bid|14 of 13 bid/.test(await p.textContent('#app')), 'still waiting on the tricks');
      await tricks(p, [[0, 13]]);                                               // Us bid 11 take 13: 110, 2 bags. Them bid 3 take 0: -30
      t.same(await totals(p), [330, -20], '330 to -20'); t.ok(/Us win 330 to −20/.test(await p.textContent('.banner')), 'Us win', await p.textContent('.banner'));
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Us'); t.ok(g.done && g.winners[0] === 0, 'History has it');
    },
    async 'Named teams are listed by name'(p, t) {
      await module.exports.start(p, 1); await module.exports.play(p, 2); await t.pause(p);
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Owls 70 · Foxes 60', 'Owls and Foxes', row);
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
