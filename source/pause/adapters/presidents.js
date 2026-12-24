// Paused games adapter: Presidents. prefs (favorites and house rules) belongs to every game, so clear() leaves it alone.
const PZ = {
  app: "presidents", key: KEY, unit: ["round", "rounds"],
  over: () => !!state.over,
  valid: s => s.phase === "play" && ["players", "rounds", "laws"].every(k => Array.isArray(s[k])) && s.players.length > 0 && s.rounds.every(r => r && Array.isArray(r.order) && r.order.length === s.players.length),
  busy(){
    if (entry && entry.editing != null && entry.order.join() !== state.rounds[entry.editing].order.join()) return `a change to round ${entry.editing + 1} that isn't saved`;
    if (entry && entry.editing == null && entry.order.length) return "a round that isn't saved";
    return drawn && !drawn.empty && !state.laws.some(l => l.id === drawn.id) ? "a drawn rule that isn't in effect" : "";
  },
  clear(){
    stopClock(); // or it would pick a rule for whichever game is on the board when it runs out
    entry = null; drawn = null; lastDraws = []; howOpen = new Set(); picker = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  // Change players before the first round, End game after it, and Pause game at any point
  newGame: '[data-act="newgame"],[data-act="endgame"]',
  askTitle: "Pause or end this game?",
  reset: newGame,
  end: () => state.rounds.length ? endGame() : newGame(),
  endNote: () => state.rounds.length ? "Finish now and see who won" : "Go back and change the players",
  note(s){ // again after a house rule in effect is deleted
    const last = s.rounds[s.rounds.length - 1], n = s.laws.length;
    return [last ? `${s.players[last.order[0]]} is President` : "", n ? `${plural(n, "rule")} in effect` : "", s.style === "vi" ? "Village Idiot" : ""].filter(Boolean).join(" · ");
  },
  summary(){
    return {
      sides: state.players.map(p => ({ name: p, players: [p] })),
      scores: state.players.map((_, i) => state.rounds.filter(r => r.order[0] === i).length), // times President, as in History
      rounds: state.rounds.length,
      note: PZ.note(state)
    };
  },
  mount(api){
    const setup = setupView, game = gameView;
    setupView = () => api.panel() + setup();
    gameView = () => api.line() + game();
  }
};
