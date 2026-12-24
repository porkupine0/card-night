// Drives Hand & Foot for check.js. Game 0 is two named teams, game 1 three teams. A game is only 4 rounds.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const GAMES = [[['Aces', 'Erik', 'Megan'], ['Kings', 'Al', 'Bea']], [['Owls', 'Ann', 'Bo'], ['Foxes', 'Cy', 'Di'], ['Hawks', 'Ed', 'Flo']]];
const count = p => p.evaluate(() => state.rounds.length);
const size = p => p.evaluate(() => state.teams.length);
// went: a team or 'none'. teams: { clean, dirty, sevens, red3, table, hand }
async function fill(p, went, teams) {
  await p.click('#newRound'); await p.click(`#went-${went}`);
  for (const [i, x] of teams.entries()) {
    for (const f of ['clean', 'dirty', 'sevens', 'red3']) for (let k = 0; k < (x[f] || 0); k++) await p.click(`#inc-${f}-${i}`);
    await p.fill(`#table-${i}`, String(x.table || 0)); await p.fill(`#hand-${i}`, String(x.hand || 0));
  }
}
const post = async (p, went, teams) => { await fill(p, went, teams); await tap(p, 'saveRound'); };
const simple = async p => { const r = await count(p), n = await size(p); await post(p, r % n, Array.from({ length: n }, (_, i) => ({ clean: i === r % n ? 1 : 0, table: 200 + 100 * i + 10 * r }))); };
const totals = p => p.evaluate(() => totals());

module.exports = {
  app: 'hand-foot', key: 'hand-foot-scorekeeper-v1',
  changes: ['tab'],
  async start(p, i) {
    const g = GAMES[i];
    while (await p.locator('input[data-tname]').count() < g.length) await p.click('#plus');
    while (await p.locator('input[data-tname]').count() > g.length) await p.click('#minus');
    for (const [k, [name, a, b]] of g.entries()) { await p.fill(`#tname-${k}`, name); await p.fill(`#p-${k}-0`, a); await p.fill(`#p-${k}-1`, b); }
    await p.click('#start');
  },
  prefilled: async (p, i) => await p.locator('input[data-tname]').count() === GAMES[i].length && await p.inputValue('#tname-0') === GAMES[i][0][0] && await p.inputValue('#p-1-1') === GAMES[i][1][2],
  // There are no steps inside a round, and four rounds end the game: a big n scores two rounds, a small one scores one
  async play(p, n) { while (await count(p) < (n >= 7 ? 2 : 1)) await simple(p); },
  round: simple,
  async finish(p) { while (await count(p) < 4) await simple(p); },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['who went out', async p => { await p.click('#newRound'); await p.click('#went-none'); }],
    ['a book counted', async p => { await p.click('#newRound'); await p.click('#inc-dirty-1'); }],
    ['points typed', async p => { await p.click('#newRound'); await p.fill('#table-0', '450'); }],
    ['a change to an old round', async p => { if (!await count(p)) await simple(p); await p.click('#edit-0'); await p.fill('#hand-1', '35'); }],
  ],
  extra: {
    async 'A game scored by hand, paused after two rounds'(p, t) {
      await module.exports.start(p, 0);
      // Aces go out: 500 + 600 + 800 = 1900. Kings: 500 + 400 - 150 in hand - 500 for the red 3 = 250
      await post(p, 0, [{ clean: 1, dirty: 2, table: 800 }, { clean: 1, table: 400, hand: 150, red3: 1 }]);
      // nobody goes out, so the Aces' red 3 doesn't count: 300 + 300 - 100 = 500. Kings: 1500 + 500 - 50 = 1950
      await post(p, 'none', [{ dirty: 1, table: 300, hand: 100, red3: 1 }, { sevens: 1, table: 500, hand: 50 }]);
      t.same(await totals(p), [2400, 2200], '2,400 to 2,200');
      const before = await t.state(p);
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Aces 2400 · Kings 2200', 'the list shows the teams', row);
      t.ok(/2 rounds · Megan deals next · opening meld 150/.test(await p.textContent('#pz-panel .pz-hint')), 'with the dealer and the meld', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
      t.ok(/Round 3 of 4/.test(await p.textContent('.info')) && /150/.test(await p.textContent('.info .meld')), 'round 3, opening meld 150');
      // Kings out: Aces 500 + 200 - 400 - 1,000 = -700. Kings 500 + 600 + 600 = 1700
      await post(p, 1, [{ clean: 1, table: 200, hand: 400, red3: 2 }, { clean: 1, dirty: 2, table: 600 }]);
      t.same(await totals(p), [1700, 3900], '1,700 to 3,900');
      // Aces out: 1500 + 500 + 600 + 1000 = 3600. Kings 300 + 100 - 300 = 100
      await post(p, 0, [{ sevens: 1, clean: 1, dirty: 2, table: 1000 }, { dirty: 1, table: 100, hand: 300 }]);
      t.same(await totals(p), [5300, 4000], '5,300 to 4,000'); t.ok(/Aces win with 5,300/.test(await p.textContent('.banner')), 'the Aces win', await p.textContent('.banner'));
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Aces'); t.ok(g.done && g.winners[0] === 0, 'History has it');
    },
    async 'Unnamed teams'(p, t) {
      for (const k of ['0-0', '0-1', '1-0', '1-1']) await p.fill(`#p-${k}`, { '0-0': 'Erik', '0-1': 'Megan' }[k] || '');
      await p.click('#start'); await module.exports.play(p, 1); await t.pause(p);
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(/^Erik & Megan \d+ · Team 2 \d+$/.test(row), 'a team with names is listed by them, one without stays Team 2', row);
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
