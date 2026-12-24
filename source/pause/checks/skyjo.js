// Drives Skyjo for check.js. Game 0 is three players, game 1 five with other names.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const PEOPLE = [['Erik', 'Megan', 'Al'], ['Ann', 'Bo', 'Cy', 'Di', 'Ed']];
const count = p => p.evaluate(() => state.rounds.length);
const size = p => p.evaluate(() => state.players.length);
const totals = p => p.evaluate(() => totals());
async function post(p, raw, out) {
  await p.click('#newRound'); for (const [i, v] of raw.entries()) await p.fill(`#score-${i}`, String(v)); await p.click(`#out-${out}`); await tap(p, 'saveRound');
}

module.exports = {
  app: 'skyjo', key: 'skyjo-scorekeeper-v1',
  changes: ['tab'],
  async start(p, i) {
    const n = PEOPLE[i].length;
    while (await p.locator('input[data-name]').count() < n) await p.click('#plus');
    while (await p.locator('input[data-name]').count() > n) await p.click('#minus');
    for (const [k, v] of PEOPLE[i].entries()) await p.fill(`#name-${k}`, v);
    await p.click('#start');
  },
  prefilled: async (p, i) => await p.locator('input[data-name]').count() === PEOPLE[i].length && await p.inputValue('#name-0') === PEOPLE[i][0] && await p.inputValue('#name-1') === PEOPLE[i][1],
  async play(p, n) { for (let k = 0; k < n; k++) { const r = await count(p), np = await size(p); await post(p, Array.from({ length: np }, (_, i) => (r + i) % np + 1), (np - r % np) % np); } },
  round: p => module.exports.play(p, 1),
  async finish(p) { for (let i = 0; i < 4 && !await p.locator('#rematch').count(); i++) { const np = await size(p); await post(p, Array.from({ length: np }, (_, k) => k ? 100 : 0), 0); } },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['a score typed', async p => { await p.click('#newRound'); await p.fill('#score-1', '12'); }],
    ['only Went out', async p => { await p.click('#newRound'); await p.click('#out-2'); }],
    ['only the minus sign', async p => { await p.click('#newRound'); await p.click('#sign-0'); }],
    ['a change to an old round', async p => { if (!await count(p)) await module.exports.play(p, 1); await p.click('#edit-0'); await p.fill('#score-0', '33'); }],
  ],
  extra: {
    async 'A game scored by hand, paused after three rounds'(p, t) {
      await module.exports.start(p, 0);
      await post(p, [10, 4, 6], 0);   // Erik went out without the lowest: 20
      await post(p, [-2, 30, 30], 0); // strictly lowest, and below zero: stays -2
      await post(p, [5, 5, 40], 1);   // Megan only tied: 10
      t.same(await totals(p), [23, 44, 76], '23, 44, 76');
      const before = await t.state(p);
      await t.pause(p); t.ok((await t.list(p))[0].sum.lowWins === true, 'low wins is noted for Card Night');
      await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Erik 23 · Megan 44 · Al 76', 'the list shows the doubled scores', row);
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
      await post(p, [20, 0, 24], 2);  // Al went out: 48, which makes 124
      t.same(await totals(p), [43, 44, 124], '43, 44, 124'); t.ok(/Erik wins with 43/.test(await p.textContent('.banner')), 'the lowest score wins');
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Erik'); t.ok(g.done && g.winners.length === 1 && g.winners[0] === 0, 'History has it');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
