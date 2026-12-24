// Drives Presidents for check.js. Game 0 is five players as Presidents & Assholes, game 1 is four others as Village Idiot.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const PEOPLE = [['Erik', 'Megan', 'Al', 'Bea', 'Cal'], ['Ann', 'Bo', 'Cy', 'Di']], STYLE = ['pa', 'vi'];
const txt = s => s.replace(/\s+/g, ' ').trim();
const NEW = '[data-act="newgame"],[data-act="endgame"]';
const law = async (p, id) => { await p.click('#pickGame'); await p.click('#pk-' + id); };
const record = async (p, order) => { await p.click('#newRound'); for (const i of order.slice(0, -1)) await p.click('#oc-' + i); await p.click('#saveRound'); };
const turned = (n, by) => Array.from({ length: n }, (_, i) => (i + by) % n);

const M = module.exports = {
  app: 'presidents', key: 'presidents-game-v1', changes: ['tab'], newGame: NEW, endsFinished: true, random: ['hxId'],
  async start(p, i) {
    const n = PEOPLE[i].length, at = () => p.evaluate(() => state.count);
    while (await at() > n) await p.click('#minus'); while (await at() < n) await p.click('#plus');
    for (const [k, v] of PEOPLE[i].entries()) await p.fill(`#name-${k}`, v);
    await p.click('#style-' + STYLE[i]); await p.click('#start');
  },
  prefilled: async (p, i) => await p.inputValue('#name-0') === PEOPLE[i][0] && await p.inputValue('#name-1') === PEOPLE[i][1],
  // a rule, then a round, and so on: an odd n stops after the rule
  async play(p, n) {
    for (let k = 0; k < n; k++) {
      const s = await p.evaluate(() => ({ r: state.rounds.length, n: state.players.length, made: (state.lawLog || []).some(l => l.round === state.rounds.length), id: RULES.map(r => slug(r[1])).filter(id => !state.laws.some(l => l.id === id))[0] }));
      if (!s.made) await law(p, s.id); else await record(p, turned(s.n, s.r));
    }
  },
  round: async p => { const s = await p.evaluate(() => [state.players.length, state.rounds.length]); await record(p, turned(...s)); },
  async finish(p) { do await M.round(p); while (await p.evaluate(() => state.rounds.length < 3)); await tap(p, 'endgame'); await p.click('#pz-end'); },
  toSetup: p => p.click('#newsetup'),
  oldEnd: async p => { await p.locator(NEW).first().click(); await p.locator(NEW).first().click(); },
  isDone: g => g.done,
  busy: [
    ['a round half entered', async p => { await p.click('#newRound'); await p.click('#oc-2'); }],
    ['a round being fixed', async p => { if (!await p.evaluate(() => state.rounds.length)) await M.round(p); await p.click('#edit-0'); await p.click('#oc-1'); }],
    ['a drawn rule', async p => { await p.click('#drawGame'); }],
  ],
  extra: {
    async 'A game scored by hand'(p, t) {
      await M.start(p, 0); await record(p, [1, 0, 2, 3, 4]); await record(p, [0, 1, 2, 4, 3]); await record(p, [0, 3, 1, 2, 4]); // Megan, Erik, Erik
      const mid = await t.state(p); await t.pause(p);
      t.ok(txt(await p.textContent('#pz-panel .pz-score')) === 'Erik 2 · Megan 1 · Al 0 · Bea 0 · Cal 0', 'the list shows times President', await p.textContent('#pz-panel'));
      t.ok(/^3 rounds · Erik is President(?! ·)/.test(txt(await p.textContent('#pz-panel .pz-hint'))), 'and who is in office', await p.textContent('#pz-panel .pz-hint'));
      await M.start(p, 1); await M.finish(p); await M.toSetup(p); await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(mid), 'resumed as it was');
      t.ok(/Cal gives Erik their 2 best cards/.test(txt(await p.textContent('.swap'))) && /Megan|Al gives Bea their best card/.test(txt(await p.textContent('.swap'))), 'the card swap is still Cal to Erik');
      await record(p, [1, 0, 2, 3, 4]); await record(p, [1, 4, 2, 3, 0]); await tap(p, 'endgame'); await p.click('#pz-end');                    // Megan, Megan
      t.ok(/Megan wins\s*President 3 times, more than anyone\.\s*Erik 2/.test(await p.textContent('.gameover')), 'Megan wins, 3 to 2', await p.textContent('.gameover'));
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Erik'); t.same([g.rounds.reduce((a, r) => a.map((v, i) => v + r[i])), g.done, g.winners], [[2, 3, 0, 0, 0], true, [1]], 'History agrees');
    },
    async 'Rules in effect, the law log, the style and the switch'(p, t) {
      await p.click('#tab-rules'); await p.click('#q'); const ids = await p.evaluate(() => RULES.map(r => slug(r[1])).slice(0, 4)); await p.click('#star-' + ids[0]); await p.click('#mode-favs');
      await p.fill('#newTitle', 'House one'); await p.fill('#newDesc', 'Do it'); await tap(p, 'addRule'); const own = await p.evaluate(() => prefs.custom[0].id); await p.click('#tab-game');
      const prefs = () => p.evaluate(() => [localStorage.getItem('presidents-prefs-v1'), JSON.stringify(prefs)]); let was = await prefs(); const same = async what => t.same(await prefs(), was, `${what}: favorites and house rules are the same`);
      await p.click('#sw-clear'); await M.start(p, 1); await law(p, ids[0]); await record(p, [2, 0, 1, 3]); await law(p, ids[1]); await law(p, own); await tap(p, 'pickForMe'); await p.click('#repeal-0');
      const a = await t.state(p); t.ok(a.laws.length >= 2 && a.lawLog.length > a.laws.length && a.style === 'vi' && a.clearOnNew, 'rules in effect, one repealed, Village Idiot, laws clear with a new President');
      const laws = await p.locator('.active').innerText(); await t.pause(p); await same('pause'); t.ok(/Cy is President · \d+ rules in effect · Village Idiot/.test(await p.textContent('#pz-panel')), 'the list says so', await p.textContent('#pz-panel')); let s = await t.state(p); t.ok(!s.laws.length && !s.lawLog.length, 'none of them stay on the setup screen');
      await p.click('#sw-clear'); await M.start(p, 0); t.ok(/Presidents & Assholes/.test(await p.textContent('h1')) && !await p.locator('.active').count(), 'the next game has its own style and no rules'); await law(p, ids[3]); const b = await t.state(p);
      await t.swap(p); await same('swap'); t.same(t.strip(await t.state(p)), t.strip(a), 'back exactly'); t.ok(/Village Idiot/.test(await p.textContent('h1')) && await p.locator('.active').innerText() === laws, 'the same style and the same rules on screen'); await t.asFresh(p, 'after it');
      await t.swap(p); t.same(t.strip(await t.state(p)), t.strip(b), 'and so does the other');
      await p.click('#tab-rules'); await p.click('#del-' + own); await p.click('#del-' + own); was = await prefs(); await p.click('#tab-game'); await p.click('#pz-line'); t.ok(new RegExp(`· ${a.laws.length - 1} rules? in effect`).test(await p.textContent('#pz-modal')), 'the paused list counts one fewer', await p.textContent('#pz-modal')); await p.click('#pz-close'); await t.swap(p); t.same((await t.state(p)).laws, a.laws.filter(l => l.id !== own), 'a house rule deleted from the deck leaves a paused game too, as it leaves the one being played');
      await tap(p, 'endgame'); await p.click('#pz-end'); await same('End it');
    },
    async 'The 30-second clock'(p, t) {
      await p.clock.install(); await M.start(p, 0); await M.play(p, 2); await p.click('#clockBtn'); await p.clock.runFor(5000); t.ok(await p.textContent('#clockNum') === '25', 'runs', await p.textContent('#clockNum'));
      const a = await t.state(p); await t.pause(p); const s = await t.state(p); t.ok(await p.evaluate(() => clock === null), 'stops on pause'); await p.clock.runFor(60000); t.same(await t.state(p), s, 'and never picks a rule on the setup screen');
      await M.start(p, 1); await p.clock.runFor(60000); t.ok(!(await t.state(p)).laws.length, 'or in the next game'); const b = await t.state(p); await p.click('#clockBtn'); await p.clock.runFor(3000);
      await t.swap(p); t.ok(await p.evaluate(() => clock === null) && /30-second clock/.test(await p.textContent('#clockBtn')), 'stops on resume'); await p.clock.runFor(60000); t.same(t.strip(await t.state(p)), t.strip(a), 'and the resumed game gets no rule from it'); t.same(t.strip((await t.list(p))[0].state), t.strip(b), 'nor does the paused one');
      await p.click('#clockBtn'); await t.ask(p); await p.clock.runFor(31000); const c = await t.state(p); t.ok(c.laws.length === a.laws.length + 1, 'if it runs out while the sheet is open, its pick counts'); await p.click('#pz-pause'); t.same(t.strip((await t.list(p))[0].state), t.strip(c), 'and is paused with the game');
    },
    async 'Pausing at any point, and what End it does'(p, t) {
      await M.start(p, 0); t.ok(await p.locator('#pz-ask').isVisible() && txt(await p.textContent('#newgame')) === 'Change players', 'before the first round'); await t.shot(p, 'first-round');
      await p.click('#pz-ask'); t.ok(/Pause or end this game\?/.test(await p.textContent('#pz-modal')) && /change the players/.test(await p.textContent('#pz-end')), 'it asks'); await p.click('#pz-end'); t.ok((await t.state(p)).phase === 'setup' && (await t.games(p)).length === 0, 'End it goes back to setup, as Change players did');
      await M.start(p, 0); await M.play(p, 5); const mid = await t.state(p); await t.shot(p, 'pause-button'); await p.click('#pz-ask'); await p.click('#pz-pause'); let g = await t.games(p); t.ok(g.length === 1 && !g[0].done && !g[0].winners, 'paused mid-game: unfinished in History'); await M.start(p, 1); await M.play(p, 2);
      g = await t.games(p); t.ok(g.length === 2 && g.every(x => !x.done), 'still so with another game on'); await t.swap(p); t.same(t.strip(await t.state(p)), t.strip(mid), 'back'); await p.click('#newRound'); t.ok(await p.locator('#pz-ask').isVisible(), 'there while a round is entered too'); await p.click('#cancel'); await p.click('#pz-ask'); await p.click('#pz-end');
      const s = await t.state(p); t.ok(s.phase === 'play' && s.over && await p.locator('.gameover').count() === 1, 'End it shows who won, as End game did'); g = await t.games(p); t.ok(g.find(x => x.id === mid.hxId).done && !g.find(x => x.id !== mid.hxId).done, 'and finishes only that game');
      t.ok(await p.locator('#pz-ask').count() === 0, 'nothing to pause once it is over'); await p.click('#unend'); t.same(t.strip(await t.state(p)), { ...t.strip(mid), over: false }, 'and Oops, keep playing still works');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
