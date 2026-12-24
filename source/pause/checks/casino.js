// Drives Casino for check.js. Game 0 is four players, game 1 three with other names, both to 31.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const PEOPLE = [['Erik', 'Megan', 'Al', 'Bea'], ['Ann', 'Bo', 'Cy']];
const count = p => p.evaluate(() => state.rounds.length);
// took: { cards, spades, big, little, ace0..ace3 }, each a side or 'tie'; sweeps per side
async function fill(p, took, sweeps = []) {
  await p.click('#newRound');
  for (const [k, v] of Object.entries(took)) await p.click(`#c-${k}-${v}`);
  for (const [i, n] of sweeps.entries()) for (let k = 0; k < n; k++) await p.click(`#swu-${i}`);
}
const post = async (p, took, sweeps) => { await fill(p, took, sweeps); await tap(p, 'saveRound'); };
const all = i => ({ cards: i, spades: i, big: i, little: i, ace0: i, ace1: i, ace2: i, ace3: i });
// 7 points, passed around the table, so nobody gets far
const spread = (r, n) => ({ cards: 'tie', spades: 'tie', big: r % n, little: (r + 1) % n, ace0: (r + 2) % n, ace1: (r + 3) % n, ace2: (r + 4) % n, ace3: (r + 5) % n });

module.exports = {
  app: 'casino', key: 'casino-scorekeeper-v1',
  changes: ['tab'],
  async start(p, i) {
    await p.click('#mode-solo');
    const n = PEOPLE[i].length;
    while (await p.locator('input[data-name]').count() < n) await p.click('#plus');
    while (await p.locator('input[data-name]').count() > n) await p.click('#minus');
    for (const [k, v] of PEOPLE[i].entries()) await p.fill(`#name-${k}`, v);
    await p.click('#tg-31'); await p.click('#start');
  },
  prefilled: async (p, i) => await p.locator('input[data-name]').count() === PEOPLE[i].length && await p.inputValue('#name-0') === PEOPLE[i][0] && await p.inputValue('#name-1') === PEOPLE[i][1],
  // a round is the smallest step there is
  async play(p, n) { for (let k = 0; k < n; k++) await post(p, spread(await count(p), await p.evaluate(() => state.sides.length))); },
  round: p => module.exports.play(p, 1),
  async finish(p) { for (let i = 0; i < 20 && !await p.locator('#rematch').count(); i++) await post(p, all(0)); },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['a round half scored', async p => { await p.click('#newRound'); await p.click('#c-cards-1'); }],
    ['only a sweep counted', async p => { await p.click('#newRound'); await p.click('#swu-0'); }],
    ['a change to an old round', async p => { if (!await count(p)) await module.exports.play(p, 1); await p.click('#edit-0'); await p.click('#c-big-2'); }],
  ],
  extra: {
    async 'Partners, scored by hand'(p, t) {
      await p.click('#mode-teams');
      for (const [k, v] of [['0-0', 'Erik'], ['0-1', 'Megan'], ['1-0', 'Al'], ['1-1', 'Bea']]) await p.fill(`#p-${k}`, v);
      await p.click('#tg-21'); await p.click('#start');
      // cards 3, spades, 3 aces... : 3+1+1+2 aces+1 sweep = 8, against big casino 2 + 2 aces = 4
      await post(p, { cards: 0, spades: 0, big: 1, little: 0, ace0: 0, ace1: 1, ace2: 1, ace3: 0 }, [1, 0]);
      // cards and spades tied: big casino 2, against little 1 + 4 aces + 2 sweeps = 7
      await post(p, { cards: 'tie', spades: 'tie', big: 0, little: 1, ace0: 1, ace1: 1, ace2: 1, ace3: 1 }, [0, 2]);
      t.same(await p.evaluate(() => totals()), [10, 11], '10 to 11 after two rounds');
      const before = await t.state(p);
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' ');
      t.ok(row === 'Erik & Megan 10 · Al & Bea 11', 'unnamed teams are listed by their partners', row);
      t.ok(/2 rounds · Megan deals next · to 21/.test(await p.textContent('#pz-panel .pz-hint')), 'with the dealer and target', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
      t.ok(/Round 3\s*Megan deals/.test(await p.textContent('.strip')), "Megan's deal again");
      await post(p, all(0)); // all 11
      t.same(await p.evaluate(() => totals()), [21, 11], '21 to 11'); t.ok(/Team 1 win with 21/.test(await p.textContent('.banner')), 'Team 1 wins');
      const g = (await t.games(p)).find(x => x.sides[0].players[0] === 'Erik'); t.ok(g.done && g.winners[0] === 0, 'History has it');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
