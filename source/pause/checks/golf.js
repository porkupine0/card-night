// Drives Card Golf for check.js. Goes with the draft adapter.
const P = [['Erik','Megan'],['Ann','Bo','Cy']];
const M = module.exports = {
  app:'card-golf', key:'card-golf-scorecard-v1', changes:['tab'], random:['id'], ownHistory:true,
  async start(p,i){ while (await p.evaluate(()=>state.count) > P[i].length) await p.click('#minus'); while (await p.evaluate(()=>state.count) < P[i].length) await p.click('#plus'); for (const [k,v] of P[i].entries()) await p.fill('#name-'+k, v); await p.click('#start'); },
  prefilled: async (p,i) => await p.inputValue('#name-0') === P[i][0],
  async play(p,n){ n = Math.min(n, 8); for (let k=0;k<n;k++){ if (await p.evaluate(()=>state.holes.length) >= 8) return; await M.hole(p,k); } },
  async hole(p,k){ await p.click('#newHole'); const c = await p.evaluate(()=>state.players.length); for (let i=0;i<c;i++) await p.fill('#score-'+i, String(k+i)); await p.click('#saveHole'); },
  round: p => M.hole(p,3),
  async finish(p){ while (await p.locator('#newHole').count()) await M.hole(p,2); },
  toSetup: async p => { if (await p.locator('#newsetup2').count()) await p.click('#newsetup2'); },
  oldEnd: async p => { await p.click('#newgame'); await p.click('#newgame'); },
  isDone: g => g.holes.length === 9,
  busy: [['a hole half typed', async p => { await p.click('#newHole'); await p.fill('#score-0','7'); }]],
};
