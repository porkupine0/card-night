// Paused games adapter: Card Golf. It has its own older History, linked by state.id, which stays set on the setup screen.
const PZ = {
  app: "card-golf", key: KEY, unit: ["hole", "holes"],
  over: () => over(),
  recId: s => s.id, detach(){ state.id = null; },
  valid: s => s.phase === "play" && Array.isArray(s.names) && Array.isArray(s.players) && s.players.length > 1 && Array.isArray(s.holes) && s.holes.every(h => Array.isArray(h) && h.length === s.players.length),
  busy(){
    if (!entry) return "";
    if (entry.editing != null) return entry.raw.join() === state.holes[entry.editing].join() ? "" : `a change to hole ${entry.editing + 1} that isn't saved`;
    return entry.raw.some(v => String(v).trim()) ? "a hole that isn't posted" : "";
  },
  clear(){
    entry = null; setupError = ""; shareMsg = "";
    view = "game"; selPlayer = null; openGame = null; showAllGames = false; histMsg = ""; renaming = false; renameVal = ""; renameErr = "";
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  note: s => `${s.players[(s.dealer0 + s.holes.length) % s.players.length]} deals hole ${s.holes.length + 1}`, // again after a rename
  summary: () => ({
    sides: state.players.map(p => ({ name: p, players: [p] })),
    scores: totalsAfter(state.holes.length), rounds: state.holes.length, lowWins: true,
    note: PZ.note(state)
  }),
  mount(api){
    const under = (view, html) => () => view().replace(tabs(), t => t + html()); // below the header and tabs
    setupView = under(setupView, api.panel); playView = under(playView, api.line);
  }
};
