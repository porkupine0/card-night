// Paused games adapter: Cribbage.
const PZ = {
  app: "cribbage", key: KEY, unit: ["hand", "hands"],
  over: () => winner() != null,
  // Between two games of a match the last one is finished but the match isn't: a swap keeps it.
  keepOver: () => state.match.results.length > 0,
  valid: s => s.phase === "play" && ["sides", "seats", "hands", "events"].every(k => Array.isArray(s[k])) && s.hands.length > 0 && !!s.setup && !!s.match && Array.isArray(s.match.results),
  busy(){
    if (countPick != null) return `a count of ${countPick} tapped but not scored`;
    if (calc && (calc.cards.length || calc.r != null)) return "cards in the hand checker";
    return starterPick && starterPick.r != null ? "a cut card half picked" : "";
  },
  clear(){
    calc = null; starterPick = null; countPick = null; pstatsOpen = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  summary(){
    const h = curHand(), w = winner(), order = countOrder(h), wins = state.sides.map(() => 0);
    const past = state.match.results.concat(w != null ? [{ w, sk: skunkOf(Math.min(...totals().filter((_, i) => i !== w))) }] : []);
    past.forEach(r => { wins[r.w] += 1 + (r.sk || 0); }); // as matchLine()
    const at = w != null ? "game over" : h.step === "peg" ? "pegging" : order[h.ci].crib ? "counting the crib" : `counting ${state.seats[order[h.ci].seat].name}'s hand`;
    return {
      sides: state.sides.map((s, i) => ({ name: s.name, players: state.seats.filter(x => x.side === i).map(x => x.name) })),
      scores: totals(),
      rounds: new Set(state.events.map(e => e.h)).size, // hands with points in them, as in History
      note: `${at} · to ${state.target}` + (past.length ? ` · match ${wins.join("–")}` : "")
    };
  },
  mount(api){
    const setup = setupView, play = playView;
    setupView = () => api.panel() + setup();
    playView = () => api.line() + play();
  }
};
