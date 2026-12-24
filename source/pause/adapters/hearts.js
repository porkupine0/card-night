// Paused games adapter: Hearts.
const PZ = {
  app: "hearts", key: KEY, unit: ["hand", "hands"],
  over: () => over(totalsAfter(state.hands.length)),
  valid: s => s.phase === "play" && Array.isArray(s.players) && s.players.length === 4 && Array.isArray(s.names) && Array.isArray(s.hands),
  busy(){
    if (!entry) return "";
    const was = entry.editing != null ? state.hands[entry.editing] : null;
    const changed = entry.queen !== (was ? was.queen : null) || entry.moon !== (was ? was.moon : null) || entry.raw.some((v, i) => v !== (was ? String(was.pts[i]) : ""));
    return !changed ? "" : entry.editing != null ? `a change to hand ${entry.editing + 1} not saved` : "a hand half scored";
  },
  clear(){
    entry = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  summary(){
    const n = state.hands.length, pass = PASS[n % 4].d;
    return {
      sides: state.players.map(p => ({ name: p, players: [p] })),
      scores: totalsAfter(n),
      rounds: n,
      note: `${state.players[dealerOf(n)]} deals next · ${pass ? "pass " + pass : "no passing"}`,
      lowWins: true
    };
  },
  mount(api){
    // setup and the game screen draw the title and tabs themselves, so these go just under them
    const head = header;
    header = extra => head(extra) + (state.tab === "guide" ? "" : state.phase === "setup" ? api.panel() : api.line());
  }
};
