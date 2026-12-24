// Drives Flip 7 for check.js. Game 0 is three players, game 1 four with other names, both to 300.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const PEOPLE = [['Ann', 'Bo', 'Cy'], ['Erik', 'Megan', 'Al', 'Bea']];
const count = p => p.evaluate(() => state.rounds.length);
// one entry per player: 'bust', { nums, mods, x2 } or { typed }
async function fill(p, hands) {
  await p.click('#newRound');
  for (const [i, h] of hands.entries()) {
    if (h === 'bust') { await p.click(`#st-${i}-bust`); continue; }
    await p.click(`#st-${i}-stay`);
    if (h.typed != null) { await p.click(`#mode-${i}`); await p.fill(`#tot-${i}`, String(h.typed)); continue; }
    for (const v of h.nums || []) await p.click(`#n-${i}-${v}`);
    for (const m of h.mods || []) await p.click(`#m-${i}-${m}`);
    if (h.x2) await p.click(`#m-${i}-x2`);
  }
}
const post = async (p, hands) => { await fill(p, hands); await tap(p, 'saveRound'); };
const totals = p => p.evaluate(() => totals());
const size = p => p.evaluate(() => state.players.length);

module.exports = {
  app: 'flip7', key: 'flip7-scorecard-v1',
  changes: ['tab'],
  async start(p, i) {
    const n = PEOPLE[i].length;
    while (await p.locator('input[data-name]').count() < n) await p.click('#plus');
    while (await p.locator('input[data-name]').count() > n) await p.click('#minus');
    for (const [k, v] of PEOPLE[i].entries()) await p.fill(`#name-${k}`, v);
    await p.click('#tg-300'); await p.click('#begin');
  },
  prefilled: async (p, i) => await p.locator('input[data-name]').count() === PEOPLE[i].length && await p.inputValue('#name-0') === PEOPLE[i][0] && await p.inputValue('#name-1') === PEOPLE[i][1],
  async play(p, n) { for (let k = 0; k < n; k++) { const r = await count(p); await post(p, Array.from({ length: await size(p) }, (_, i) => (r + i) % 3 === 0 ? 'bust' : { nums: [i + 1, 9] })); } },
  round: p => module.exports.play(p, 1),
  async finish(p) { for (let i = 0; i < 5 && !await p.locator('#rematch').count(); i++) { const n = await size(p); await post(p, Array.from({ length: n }, (_, k) => k ? 'bust' : { typed: 300 })); } },
  toSetup: p => tap(p, 'newsetup'),
  oldEnd: async p => { await tap(p, 'newgame'); await tap(p, 'newgame'); },
  isDone: g => g.done,
  busy: [
    ['one player marked', async p => { await p.click('#newRound'); await p.click('#st-1-bust'); }],
    ['cards picked', async p => { await fill(p, [{ nums: [3, 8], x2: true }]); }],
    ['a total typed', async p => { await fill(p, [{ typed: 41 }]); }],
    ['a change to an old round', async p => { if (!await count(p)) await module.exports.play(p, 1); await p.click('#edit-0'); await p.click('#st-0-stay'); await p.click('#n-0-12'); }],
  ],
  extra: {
    async 'A game scored by hand, paused partway'(p, t) {
      await module.exports.start(p, 0); await p.evaluate(() => { state.setup.target = 100; state.target = 100; save(); });
      // 12+11+10 = 33, doubled 66, then +4: 70. Seven cards 0 to 6 = 21, plus 15: 36
      await post(p, [{ nums: [12, 11, 10], x2: true, mods: [4] }, 'bust', { nums: [0, 1, 2, 3, 4, 5, 6] }]);
      await post(p, ['bust', { typed: 50 }, { nums: [5, 6], mods: [10] }]);
      t.same(await totals(p), [70, 50, 57], '70, 50, 57');
      const before = await t.state(p);
      await t.pause(p); await module.exports.start(p, 1); await module.exports.finish(p); await tap(p, 'newsetup');
      const row = (await p.textContent('#pz-panel .pz-score')).replace(/\s+/g, ' '); t.ok(row === 'Ann 70 · Bo 50 · Cy 57', 'the list shows the scores', row);
      t.ok(/2 rounds · Cy deals next · to 100/.test(await p.textContent('#pz-panel .pz-hint')), 'with the dealer and target', await p.textContent('#pz-panel .pz-hint'));
      await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(before), 'resumed as it was');
      await post(p, [{ nums: [12, 9, 8], mods: [2] }, { nums: [3] }, 'bust']);
      t.same(await totals(p), [101, 53, 57], '101, 53, 57'); t.ok(/Ann wins with 101/.test(await p.textContent('.banner')), 'Ann wins');
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Ann'); t.ok(g.done && g.winners[0] === 0, 'History has it');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
