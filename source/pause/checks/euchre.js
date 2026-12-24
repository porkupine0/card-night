// Drives Euchre for check.js. Game 0 is Us and Them with four names, game 1 two named teams.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const GAMES = [{ target: 11, teams: ['', ''], p: ['Erik', 'Megan', 'Al', 'Bea'] }, { target: 10, teams: ['Owls', 'Foxes'], p: ['Ann', 'Bo', 'Cy', 'Di'] }];
const count = p => p.evaluate(() => state.hands.length);
async function hand(p, caller, tricks, alone) {
  await p.click('#newHand'); await p.click(`#caller-${caller}`); if (alone) await p.click('#alone-yes'); await p.click(`#tricks-${tricks}`); await tap(p, 'saveHand');
}
const totals = p => p.evaluate(() => totals());

module.exports = {
  app: 'euchre', key: 'euchre-scorekeeper-v1',
  changes: ['tab'],
  async start(p, i) {
    const g = GAMES[i];
    for (const t of [0, 1]) { await p.fill(`#tname-${t}`, g.teams[t]); await p.fill(`#p-${t}-0`, g.p[t * 2]); await p.fill(`#p-${t}-1`, g.p[t * 2 + 1]); }
    await p.click(`#tg-${g.target}`); await p.click('#start');
  },
  prefilled: async (p, i) => await p.inputValue('#p-0-0') === GAMES[i].p[0] && await p.inputValue('#p-1-1') === GAMES[i].p[3],
  async play(p, n) { for (let k = 0; k < n; k++) await hand(p, (await count(p)) % 2, 3); }, // one point, turn about
  round: p => module.exports.play(p, 1),
  async finish(p) { for (let i = 0; i < 20 && !await p.locator('#rematch').count(); i++) await hand(p, 0, 5, true); },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['a hand half scored', async p => { await p.click('#newHand'); await p.click('#caller-2'); }],
    ['only a suit tapped', async p => { await p.click('#newHand'); await p.click('#suit-1'); }],
    ['a change to an old hand', async p => { if (!await count(p)) await module.exports.play(p, 1); await p.click('#edit-0'); await p.click('#tricks-5'); }],
  ],
  extra: {
    async 'A game scored by hand, paused partway'(p, t) {
      await module.exports.start(p, 0);
      await hand(p, 0, 3);        // made: Us 1
      await hand(p, 1, 5, true);  // Al alone, all five: Them 4
      await hand(p, 2, 2);        // Megan euchred: Them 2
      t.same(await totals(p), [1, 6], '1 to 6');
      const before = await t.state(p);
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' ');
      t.ok(row === 'Erik & Megan 1 · Al & Bea 6', 'Us and Them are listed by their players', row);
      t.ok(/3 hands · Bea deals next · to 11/.test(await p.textContent('#pz-panel .pz-hint')), 'with the dealer and target', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
      t.ok(/Bea deals/.test(await p.textContent('.strip')), "Bea's deal");
      await hand(p, 0, 5); await hand(p, 1, 4); await hand(p, 2, 5, true); // 3-6, 3-7, 7-7
      t.same(await totals(p), [7, 7], '7 all');
      await hand(p, 3, 1); await hand(p, 0, 3);                             // Bea euchred 9-7, then 10-7: not yet at 11
      t.same(await totals(p), [10, 7], '10 to 7'); t.ok(await p.locator('#rematch').count() === 0, 'still going to 11');
      await hand(p, 2, 3);
      t.ok(/Us win 11 to 7/.test(await p.textContent('.banner')), 'Us win 11 to 7', await p.textContent('.banner'));
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Us'); t.ok(g.done && g.winners[0] === 0, 'History has it');
    },
    async 'Named teams are listed by name'(p, t) {
      await module.exports.start(p, 1); await module.exports.play(p, 3); await t.pause(p);
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Owls 2 · Foxes 1', 'Owls and Foxes', row);
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
