// Paused games adapter: Pitch.
const PZ = {
  app: "pitch", key: KEY, unit: ["hand", "hands"],
  over: () => runGame().win != null,
  // A finished game may be one of a match: its win isn't in match.results until "Next game" is tapped, so a swap keeps it.
  keepOver: () => true,
  valid: s => s.phase === "play" && ["sides", "seats", "hands"].every(k => Array.isArray(s[k])) && s.sides.length > 1 && s.seats.length > 2 && !!s.rules && !!s.match && Array.isArray(s.match.results),
  busy(){
    if (!entry) return "";
    // what the entry opened with: the hand being edited, or the locked bid (nothing, before a bid)
    const was = entry.mode === "edit" ? state.hands[entry.editing] : state.pending || { bidder: null, bid: null, suit: null };
    const pts = was.pts || {}, gc = was.gc || [];
    const changed = ["bidder", "bid", "suit"].some(k => entry[k] !== was[k]) || ITEMS.some(it => entry.pts[it.k] !== pts[it.k]) || state.sides.some((_, i) => (entry.gc[i] || "") !== (gc[i] || ""));
    return !changed ? "" : entry.mode === "edit" ? `a change to hand ${entry.editing + 1} not saved` : entry.mode === "points" ? "a hand half scored" : "a bid not locked in";
  },
  clear(){
    entry = null;
    clearTimeout(confirmTimer); confirmKey = null;
    state.tab = "game";
  },
  reset: newGame,
  summary(){
    const { t, win } = runGame(), n = state.hands.length, pd = state.pending, wins = state.sides.map(() => 0);
    const past = state.match.results.concat(win != null ? [win] : []);
    past.forEach(w => wins[w]++); // as matchLine()
    const at = win != null ? "game over" : pd ? `${state.seats[pd.bidder].name} bid ${pd.bid}` : `${state.seats[dealerOf(n)].name} deals next`;
    return {
      // a team still called Us or Them is listed by its partners, so two paused games can be told apart
      sides: state.sides.map((s, i) => {
        const players = state.seats.filter(p => p.side === i).map(p => p.name), real = players.some(p => !HX.guest(p));
        return players.length > 1 && s.name === ["Us", "Them"][i] && real ? { name: players.join(" & "), players } : { name: s.name, players };
      }),
      scores: t,
      rounds: n,
      note: `${at} · to ${state.rules.target}` + (past.length ? ` · match ${wins.join("–")}` : "")
    };
  },
  mount(api){
    const setup = setupView, play = playView;
    setupView = () => api.panel() + setup();
    playView = () => api.line() + play();
  }
};
