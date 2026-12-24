// Paused games adapter: Skyjo.
const PZ = {
  app: "skyjo", key: KEY, unit: ["round", "rounds"],
  over: () => gameOver(),
  valid: s => s.phase === "play" && Array.isArray(s.players) && s.players.length > 1 && Array.isArray(s.names) && Array.isArray(s.rounds),
  busy(){
    if (!entry) return "";
    const was = entry.editing != null ? state.rounds[entry.editing] : null;
    const changed = entry.out !== (was ? was.out : null) || entry.raw.some((v, i) => v !== (was ? String(was.raw[i]) : ""));
    return !changed ? "" : entry.editing != null ? `a change to round ${entry.editing + 1} not saved` : "a round half scored";
  },
  clear(){
    entry = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  summary(){
    return {
      sides: state.players.map(p => ({ name: p, players: [p] })),
      scores: totals(), // with doubled rounds in
      rounds: state.rounds.length,
      note: `to ${state.limit}`,
      lowWins: true
    };
  },
  mount(api){
    // setup and the game screen draw the title and tabs themselves, so these go just under them
    const head = header;
    header = extra => head(extra) + (state.tab === "guide" ? "" : state.phase === "setup" ? api.panel() : api.line());
  }
};
