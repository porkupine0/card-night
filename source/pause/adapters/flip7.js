// Paused games adapter: Flip 7.
const PZ = {
  app: "flip7", key: KEY, unit: ["round", "rounds"],
  over: () => { const w = winners(totals()); return !!w && w.length === 1; }, // a tie at the top plays on
  valid: s => s.phase === "play" && Array.isArray(s.players) && s.players.length > 1 && Array.isArray(s.rounds),
  busy(){
    if (!entry) return "";
    // one player's part of a round, in the order scoreOf reads it, so a blank and a saved one compare
    const part = e => JSON.stringify([e.status || "", !!e.typed, e.typed ? String(e.total) : "", e.typed ? [] : e.nums || [], e.typed ? [] : (e.mods || []).slice().sort(), !e.typed && !!e.x2]);
    const was = entry.editing != null ? state.rounds[entry.editing] : state.players.map(blankEntry);
    const changed = entry.p.some((p, i) => part(p) !== part(was[i]));
    return !changed ? "" : entry.editing != null ? `a change to round ${entry.editing + 1} not saved` : "a round half scored";
  },
  clear(){
    entry = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  summary(){
    const n = state.rounds.length;
    return {
      sides: state.players.map(p => ({ name: p, players: [p] })),
      scores: totals(),
      rounds: n,
      note: `${state.players[dealerOf(n)]} deals next · to ${state.target}`
    };
  },
  mount(api){
    const setup = setupView, play = playView;
    setupView = () => api.panel() + setup();
    playView = () => api.line() + play();
  }
};
