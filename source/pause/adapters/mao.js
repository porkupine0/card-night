// Paused games adapter: Mao. Nothing here may give away a secret rule: summary, note and busy only say how many there are.
// prefs (favorites and house rules) belongs to every game, so clear() leaves it alone.
const PZ = {
  app: "mao", key: KEY, unit: ["hand", "hands"],
  over: () => !!state.over,
  valid: s => s.phase === "play" && ["players", "hands", "penalties", "rules", "guesses"].every(k => Array.isArray(s[k])) && s.players.length > 0 && !!s.starter && !!s.extras,
  // Making or guessing a rule fills the screen, so neither can really be left: this is the backstop.
  busy: () => making && making.step !== "sealed" ? "a secret rule that isn't sealed yet" : guess ? "a guess that isn't judged yet" : "",
  clear(){
    making = null; guess = null; penFor = null; openPeek = null;
    clearTimeout(toastT); toast = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  // Change players before the first hand, End game after it, and Pause game at any point
  newGame: '[data-act="newgame"],[data-act="endgame"]',
  askTitle: "Pause or end this game?",
  reset: newGame,
  end: () => state.hands.length ? endGame() : newGame(),
  endNote: () => state.hands.length ? "See who won, then the big reveal" : "Go back and change the players",
  summary(){
    const n = state.hands.length, secret = activeRules().filter(([r]) => !r.cracked).length;
    return {
      sides: state.players.map(p => ({ name: p, players: [p] })),
      scores: state.players.map((_, i) => state.hands.filter(h => h.winner === i).length), // hands won, as in History
      rounds: n,
      note: [plural(state.penalties.length, "penalty card"), secret ? plural(secret, "secret rule") : ""].filter(Boolean).join(" · ")
    };
  },
  mount(api){
    const setup = setupView, game = gameView;
    setupView = () => api.panel() + setup();
    gameView = () => api.line() + game();
  }
};
