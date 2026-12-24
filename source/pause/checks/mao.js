// Drives Mao for check.js. Game 0 is Erik, Megan and Al, game 1 is a 4-player game with other names.
const tap = (p, a) => p.click(`[data-act="${a}"]`);
const PEOPLE = [['Erik', 'Megan', 'Al'], ['Ann', 'Bo', 'Cy', 'Di']];
const txt = s => s.replace(/\s+/g, ' ').trim();
const NEW = '[data-act="newgame"],[data-act="endgame"]';
// a click that gets through whatever covers the button, as a stray script or an assistive tap might
const poke = (p, sel) => p.evaluate(s => document.querySelector(s).click(), sel);
const pen = async (p, i, r) => { await p.click(`#pen-${i}`); await p.click(`#rs-${i}-${r}`); };
// wins a hand and seals a rule of the winner's own
const win = async (p, i, title, text) => {
  await p.click(`#win-${i}`); await tap(p, 'iam'); await p.click('.handoff summary');
  await p.fill('#ownTitle', title); await p.fill('#ownDesc', text); await tap(p, 'writeOwn'); await tap(p, 'seal'); await tap(p, 'doneHand');
};
// `word` nowhere in the page: not in sight, and not in the markup either (the scripts at the end of the page aside)
const hidden = (p, word) => p.evaluate(w => { const c = document.documentElement.cloneNode(true); c.querySelectorAll('script').forEach(s => s.remove()); return !c.outerHTML.includes(w) && !document.body.innerText.includes(w); }, word);
const sheetHides = (p, word) => p.evaluate(w => !document.getElementById('pz-modal').outerHTML.includes(w) && !document.body.innerText.includes(w), word);

const M = module.exports = {
  app: 'mao', key: 'mao-game-v1', changes: ['tab'], newGame: NEW, endsFinished: true,
  random: ['hxId', 'hands.*.title', 'rules.*.id'],
  async start(p, i) {
    const n = PEOPLE[i].length, at = () => p.evaluate(() => state.count);
    while (await at() > n) await p.click('#minus'); while (await at() < n) await p.click('#plus');
    for (const [k, v] of PEOPLE[i].entries()) await p.fill(`#name-${k}`, v);
    await p.click('#start');
  },
  prefilled: async (p, i) => await p.inputValue('#name-0') === PEOPLE[i][0] && await p.inputValue('#name-1') === PEOPLE[i][1],
  // a penalty, then a hand won, and so on: an odd n stops mid-hand
  async play(p, n) {
    for (let k = 0; k < n; k++) {
      const s = await p.evaluate(() => ({ h: state.hands.length, pens: state.penalties.filter(x => x.hand === handNo()).length }));
      if (!s.pens) await pen(p, s.h % 3, s.h % 8); else await win(p, s.h % 2, `Rule ${s.h}`, `Do thing ${s.h}`);
    }
  },
  round: p => win(p, 1, 'Pickle', 'Say pickle'),
  async finish(p) { do await M.round(p); while (await p.evaluate(() => state.hands.length < 3)); await tap(p, 'endgame'); await p.click('#pz-end'); },
  toSetup: p => p.click('#newsetup'),
  oldEnd: async p => { await p.locator(NEW).first().click(); await p.locator(NEW).first().click(); },
  isDone: g => g.done,
  extra: {
    async 'A game scored by hand'(p, t) {
      await M.start(p, 0); await pen(p, 0, 0); await pen(p, 0, 7); await pen(p, 2, 3); await win(p, 1, 'Pickle', 'Say pickle on a 6');   // Megan 1
      await pen(p, 1, 0); await win(p, 0, 'Bow', 'Bow on a King'); await win(p, 0, 'Wink', 'Wink on a 9'); await pen(p, 2, 2);             // Erik 2
      const mid = await t.state(p); await t.pause(p);
      t.ok(txt(await p.textContent('#pz-panel .pz-score')) === 'Erik 2 · Megan 1 · Al 0', 'the list shows 2, 1 and 0 hands won', await p.textContent('#pz-panel'));
      t.ok(/^3 hands · 5 penalty cards · 3 secret rules/.test(txt(await p.textContent('#pz-panel .pz-hint'))), '3 hands, 5 penalty cards, 3 secret rules', await p.textContent('#pz-panel .pz-hint'));
      await M.start(p, 1); await M.finish(p); await M.toSetup(p); await t.resume(p); t.same(t.strip(await t.state(p)), t.strip(mid), 'resumed as it was');
      await win(p, 1, 'Hum', 'Hum on a 2'); await win(p, 1, 'Tap', 'Tap on a 3'); await tap(p, 'endgame'); await p.click('#pz-end');           // Megan 3
      t.ok(/Megan wins\s*Won 3 hands, more than anyone\.\s*Erik 2 · Al 0/.test(await p.textContent('.gameover')), 'Megan wins, 3 to 2 to 0', await p.textContent('.gameover'));
      const g = (await t.games(p)).find(x => x.sides[0].name === 'Erik'); t.same([g.rounds.reduce((a, r) => a.map((v, i) => v + r[i]), [0, 0, 0]), g.done, g.winners, g.extra.pens.length], [[2, 3, 0], true, [1], 5], 'History agrees');
    },
    async 'Secret rules stay secret while a game is paused'(p, t) {
      await p.click('#sw-beg'); await M.start(p, 0); await win(p, 0, 'Zanzibar', 'Say zebrafish on a 6'); await win(p, 1, 'Quagga', 'Do the okapi'); await pen(p, 2, 7);
      const words = ['Zanzibar', 'zebrafish', 'Quagga', 'okapi'], none = async (what, look = hidden) => { for (const w of words) if (!await look(p, w)) return t.ok(false, what, w); t.ok(true, what); };
      await p.click('#hx-open'); await p.click('[data-hx="game"]'); await none('sealed in History while it is played'); await p.click('#hx-back');
      await t.ask(p); await none('not in the choice sheet', sheetHides); await p.click('#pz-pause'); await none('not on the setup screen');
      const sum = JSON.stringify((await t.list(p))[0].sum); t.ok(!words.some(w => sum.includes(w)), 'not in the summary, which Card Night shows', sum);
      const look = async what => { await p.click('#hx-open'); const row = p.locator('.hx-game', { hasText: 'Erik' }); await row.locator('[data-hx="game"]').click(); await row.scrollIntoViewIfNeeded(); t.ok(/Rule 1: 🔒 sealed/.test(await row.textContent()) && /Paused/.test(await row.textContent()), `${what}: History shows it paused and sealed`, await row.textContent()); await none(`${what}: no rule anywhere in History`); };
      await look('from setup'); await t.shot(p, 'sealed'); await p.reload(); await look('after a reload'); await p.click('#hx-back');
      await M.start(p, 1); await M.play(p, 3); await none('not in the next game'); await look('from another game'); await p.click('#hx-back'); await p.click('#pz-line'); await none('not in the paused list'); await p.click('#pz-close');
      await tap(p, 'endgame'); await p.click('#pz-end'); await none('not after the other game ends'); await p.click('#revealAll'); await none("not in the other game's big reveal");
      // a copy of the record on another phone, where it's just an unfinished game
      const rec = (await t.games(p)).find(g => g.sides[0].name === 'Erik'); t.ok(!rec.done, 'still unfinished in History');
      await p.evaluate(r => { localStorage.clear(); localStorage.setItem('mao-history-v1', JSON.stringify([r])); }, rec); await p.reload(); await p.click('#hx-open'); await p.click('[data-hx="game"]'); await none('sealed on another phone it was copied to');
      t.ok(/Mark this game finished to read the sealed rules/.test(await p.textContent('.hx')), 'which says how to open them'); await t.shot(p, 'sealed-copy'); await p.click('[data-hx="fin"]'); await p.click('[data-hx="fin"]'); t.ok(/zebrafish/.test(await p.textContent('.hx')), 'and does, once it is finished');
    },
    async 'A rule being made or guessed'(p, t) {
      await M.start(p, 1); await M.play(p, 2); await t.pause(p); await M.start(p, 0); await win(p, 0, 'Zanzibar', 'Say zebrafish'); await p.click('#win-1'); await tap(p, 'iam'); await p.click('.handoff summary'); await p.fill('#ownTitle', 'Half'); await p.fill('#ownDesc', 'typed');
      const shut = () => p.evaluate(sel => [...document.querySelectorAll(sel + ',#pz-line,#pz-ask,#hx-open')].map(b => { const r = b.getBoundingClientRect(), top = r.top >= 0 && r.bottom <= innerHeight ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null; b.focus(); return !!b.closest('[inert]') && top !== b && document.activeElement !== b; }), NEW);
      let s = await shut(); t.ok(s.length >= 4 && s.every(Boolean), "while a rule is written, nothing that pauses can be tapped or tabbed to", s); t.ok(await p.inputValue('#ownTitle') === 'Half', 'and what was typed is still there');
      // the backstop, if a tap got through anyway
      await tap(p, 'writeOwn'); const was = await t.state(p); await poke(p, NEW); t.ok(/a secret rule that isn't sealed yet/.test(await p.textContent('#pz-modal')) && await p.locator('#pz-pause').count() === 0, 'a tap that gets through is asked to finish first'); await p.click('#pz-close');
      t.ok(/Half/.test(await p.textContent('.handoff')) && await p.locator('#seal').isEnabled(), 'and the rule is still there to seal'); t.same(await t.state(p), was, 'with nothing changed');
      await poke(p, '#pz-line'); await poke(p, '#pz-modal [data-pz="resume"]'); t.ok(await p.locator('#pz-drop').count() === 1, 'a swap asks too'); await p.click('#pz-close');
      await tap(p, 'seal'); t.ok((await t.state(p)).rules.length === 2, 'sealed'); s = await shut(); t.ok(s.every(Boolean), 'the rule on show stays on its own screen'); await tap(p, 'doneHand'); t.ok(await p.evaluate(() => !document.querySelector('#app [inert]')), 'then the game can be tapped again');
      const kept = await t.state(p); await t.pause(p); t.same((await t.list(p))[0].state.rules, kept.rules, 'both rules are in the paused game'); await t.resume(p, 0);
      await tap(p, 'guessStart'); await p.click('#gw-2'); await p.click('#gr-0'); s = await shut(); t.ok(s.every(Boolean), 'the same while a rule is guessed'); await poke(p, NEW); t.ok(/a guess that isn't judged yet/.test(await p.textContent('#pz-modal')), 'and asked'); await p.click('#pz-drop'); await p.click('#pz-pause');
      t.ok(await hidden(p, 'zebrafish') && await p.locator('.handoff').count() === 0, 'leaving it shows nothing'); t.same(t.strip((await t.list(p))[0].state), t.strip(kept), 'and the game is as it was before the guess');
    },
    async 'Everything comes back, and favorites and house rules are never touched'(p, t) {
      await p.click('#tab-deck'); await p.click('#star-hearts'); await p.click('#mode-favs'); await p.click('#cat-say'); await p.fill('#q', 'mao'); await p.fill('#newTitle', 'House one'); await p.fill('#newDesc', 'Do it'); await tap(p, 'addRule'); await p.click('#tab-game');
      const prefs = () => p.evaluate(() => [localStorage.getItem('mao-prefs-v1'), JSON.stringify(prefs)]), was = await prefs(); t.ok(/House one/.test(was[0]), 'a favorite and a house rule are saved'); const same = async what => t.same(await prefs(), was, `${what}: favorites and house rules are the same`);
      await p.click('#sw-beg'); await p.click('#sw-sips'); await p.click('#cap-5'); await p.click('#st-king'); await M.start(p, 0); for (let i = 0; i < 6; i++) await win(p, i % 3, `R${i}`, `Text ${i}`);
      await tap(p, 'guessStart'); await p.click('#gw-0'); await p.click('#gr-1'); await tap(p, 'guessRight'); await tap(p, 'guessStart'); await p.click('#gw-0'); await p.click('#gr-2'); await tap(p, 'guessWrong');
      const a = await t.state(p); t.ok(a.rules[0].retired && a.rules[1].cracked && a.lastRetired.length === 1 && a.guesses.length === 2 && !a.beginner && a.sips, 'a retired rule, a cracked one, guesses, and the switches set');
      await t.pause(p); await same('pause'); const s = await t.state(p); t.ok(!s.rules.length && !s.guesses.length && !s.lastRetired, 'none of it stays on the setup screen');
      await p.click('#sw-beg'); await p.click('#sw-sips'); await p.click('#sw-retire'); await M.start(p, 1); await M.play(p, 2); await t.swap(p); await same('swap'); t.same(t.strip(await t.state(p)), t.strip(a), 'back exactly, switches and all'); await t.asFresh(p, 'after it');
      t.ok(/Rule retired!/.test(await p.textContent('#app')) && /max 5/.test(await p.textContent('#app')), 'the retired rule is still announced');
      await tap(p, 'endgame'); await p.click('#pz-end'); await same('End it');
    },
    async 'Pausing at any point, and what End it does'(p, t) {
      await M.start(p, 0); t.ok(await p.locator('#pz-ask').isVisible() && txt(await p.textContent('#newgame')) === 'Change players', 'before the first hand'); await t.shot(p, 'first-hand');
      await p.click('#pz-ask'); t.ok(/Pause or end this game\?/.test(await p.textContent('#pz-modal')) && /change the players/.test(await p.textContent('#pz-end')), 'it asks'); await p.click('#pz-end'); t.ok((await t.state(p)).phase === 'setup' && (await t.games(p)).length === 0, 'End it goes back to setup, as Change players did');
      await M.start(p, 0); await M.play(p, 5); const mid = await t.state(p); await t.shot(p, 'pause-button'); await p.click('#pz-ask'); await p.click('#pz-pause'); let g = await t.games(p); t.ok(g.length === 1 && !g[0].done && !g[0].winners, 'paused mid-game: unfinished in History'); await M.start(p, 1); await M.play(p, 2);
      g = await t.games(p); t.ok(g.length === 2 && g.every(x => !x.done), 'still so with another game on'); await t.swap(p); t.same(t.strip(await t.state(p)), t.strip(mid), 'back'); await p.click('#pz-ask'); await p.click('#pz-end');
      const s = await t.state(p); t.ok(s.phase === 'play' && s.over && await p.locator('.gameover').count() === 1, 'End it shows who won, as End game did'); g = await t.games(p); t.ok(g.find(x => x.id === mid.hxId).done && !g.find(x => x.id !== mid.hxId).done, 'and finishes only that game');
      t.ok(await p.locator('#pz-ask').count() === 0, 'nothing to pause once it is over'); await p.click('#unend'); t.ok(await p.locator('#pz-ask').count() === 1, 'until it goes on'); t.same(t.strip(await t.state(p)), { ...t.strip(mid), over: false }, 'with nothing lost');
    },
    async 'How to play has the note'(p, t) { await p.click('#tab-guide'); t.ok(/Pause and come back/.test(await p.textContent('#app')), 'and so does what the Claude helper reads'); },
  },
};
