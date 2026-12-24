// Paused games adapter: Card Golf. A draft: it passes check.js on a copy of the game, but Golf itself still needs the
// changes listed in README.md (a newGame() function, and its own History's Resume, Delete and rename).
const PZ = {
  app: "card-golf", key: KEY, unit: ["hole", "holes"],
  over: () => over(),
  recId: s => s.id, detach(){ state.id = null; },
  valid: s => s.phase === "play" && Array.isArray(s.players) && Array.isArray(s.holes),
  busy: () => entry && (entry.editing != null || entry.raw.some(v => String(v).trim())) ? "a hole that isn't posted" : "",
  clear(){ entry = null; setupError = ""; view = "game"; selPlayer = null; openGame = null; showAllGames = false; histMsg = ""; renaming = false; renameVal = ""; renameErr = ""; shareMsg = ""; clearTimeout(confirmTimer); confirmKey = null; state.tab = "game"; },
  reset: newGame,
  summary: () => ({ sides: state.players.map(p => ({ name: p, players: [p] })), scores: totalsAfter(state.holes.length), rounds: state.holes.length, lowWins: true, note: `thru ${state.holes.length} of 9` }),
  mount(api){
    const under = (view, html) => () => view().replace(tabs(), t => t + html());
    setupView = under(setupView, api.panel); playView = under(playView, api.line);
  }
};
