// Paused games adapter: Spades.
const PZ = {
  app: "spades", key: KEY, unit: ["hand", "hands"],
  over: () => !!result(run().score),
  valid: s => s.phase === "play" && Array.isArray(s.hands) && !!s.rules && Array.isArray(s.teams) && s.teams.length === 2 && s.teams.every(t => Array.isArray(t.p)),
  busy(){
    if (!entry) return "";
    // what the entry opened with: the hand being edited, or the locked bids (nothing, before the bids)
    const was = entry.mode === "edit" ? state.hands[entry.editing] : state.pending || { bids: [null, null, null, null], blind: [false, false, false, false] };
    const tricks = was.tricks || [null, null, null, null];
    const changed = [0, 1, 2, 3].some(p => entry.bids[p] !== was.bids[p] || !!entry.blind[p] !== !!was.blind[p] || entry.tricks[p] !== tricks[p]);
    return !changed ? "" : entry.mode === "edit" ? `a change to hand ${entry.editing + 1} not saved` : entry.mode === "tricks" ? "tricks not posted" : "bids not locked in";
  },
  clear(){
    entry = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  summary(){
    const { score, bags } = run(), n = state.hands.length;
    return {
      // a team still called Us or Them is listed by its partners, so two paused games can be told apart
      sides: [0, 1].map(t => {
        const name = tName(state.teams, t), players = [pName(state.teams, t), pName(state.teams, t + 2)], real = players.some(p => !HX.guest(p));
        return name === ["Us", "Them"][t] && real ? { name: players.join(" & "), players } : { name, players };
      }),
      scores: score,
      rounds: n,
      note: `${state.pending ? "bids are in" : pName(state.teams, dealerOf(n)) + " deals next"} · to ${state.rules.target}` + (state.rules.bags && (bags[0] || bags[1]) ? ` · bags ${bags.join("–")}` : "")
    };
  },
  mount(api){
    // setup and the game screen draw the title and tabs themselves, so these go just under them
    const head = header;
    header = extra => head(extra) + (state.tab === "guide" ? "" : state.phase === "setup" ? api.panel() : api.line());
  }
};
