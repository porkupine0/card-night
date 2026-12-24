// Paused games adapter: Up & Down the River.
const PZ = {
  app: "up-down-river", key: KEY, unit: ["round", "rounds"],
  over: () => done(),
  valid: s => s.phase === "play" && Array.isArray(s.players) && s.players.length > 1 && Array.isArray(s.plan) && !!s.rules && Array.isArray(s.rounds),
  busy(){
    if (!entry) return "";
    // what the entry opened with: the round being edited, or the locked bids (nothing, before the bids)
    const was = entry.mode === "edit" ? state.rounds[entry.editing] : state.pending || {};
    const changed = (entry.trump || null) !== (was.trump || null) || state.players.some((_, i) => entry.bids[i] !== (was.bids ? was.bids[i] : null) || entry.tricks[i] !== (was.tricks ? was.tricks[i] : null));
    return !changed ? "" : entry.mode === "edit" ? `a change to round ${entry.editing + 1} not saved` : entry.mode === "tricks" ? "tricks not posted" : "bids not locked in";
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
      note: `round ${n + 1} of ${state.plan.length}, ${isZero(n) ? "forehead" : plural(state.plan[n], "card")}` + (state.pending ? " · bids are in" : "")
    };
  },
  mount(api){
    const setup = setupView, play = playView;
    setupView = () => api.panel() + setup();
    playView = () => api.line() + play();
  }
};
