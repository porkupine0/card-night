// Paused games adapter: Euchre.
const PZ = {
  app: "euchre", key: KEY, unit: ["hand", "hands"],
  over: () => winner(totals()) != null,
  valid: s => s.phase === "play" && Array.isArray(s.hands) && Array.isArray(s.teams) && s.teams.length === 2 && s.teams.every(t => Array.isArray(t.p)),
  busy(){
    if (!entry) return "";
    const was = entry.editing != null ? state.hands[entry.editing] : { caller: null, suit: null, alone: false, tricks: null };
    const changed = ["caller", "suit", "tricks"].some(k => entry[k] !== was[k]) || !!entry.alone !== !!was.alone;
    return !changed ? "" : entry.editing != null ? `a change to hand ${entry.editing + 1} not saved` : "a hand half scored";
  },
  clear(){
    entry = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  summary(){
    const n = state.hands.length;
    return {
      // a team still called Us or Them is listed by its partners, so two paused games can be told apart
      sides: [0, 1].map(t => {
        const name = tName(state.teams, t), players = [pName(state.teams, t), pName(state.teams, t + 2)], real = players.some(p => !HX.guest(p));
        return name === ["Us", "Them"][t] && real ? { name: players.join(" & "), players } : { name, players };
      }),
      scores: totals(),
      rounds: n,
      note: `${pName(state.teams, dealerOf(n))} deals next · to ${state.target}`
    };
  },
  mount(api){
    // setup and the game screen draw the title and tabs themselves, so these go just under them
    const head = header;
    header = extra => head(extra) + (state.tab === "guide" ? "" : state.phase === "setup" ? api.panel() : api.line());
  }
};
