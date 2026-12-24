// Paused games adapter: Casino.
const PZ = {
  app: "casino", key: KEY, unit: ["round", "rounds"],
  over: () => result(totals()) != null,
  valid: s => s.phase === "play" && ["sides", "seats", "rounds"].every(k => Array.isArray(s[k])) && s.sides.length > 1 && s.seats.length > 1 && !!s.rules,
  busy(){
    if (!entry) return "";
    const was = entry.editing != null ? state.rounds[entry.editing] : blankRound(); // what the entry opened with
    const changed = CATS.some(c => entry[c.k] !== was[c.k]) || entry.sweeps.some((n, i) => n !== was.sweeps[i]);
    return !changed ? "" : entry.editing != null ? `a change to round ${entry.editing + 1} not saved` : "a round half scored";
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
      // an unnamed team is listed by its partners, so two paused games can be told apart
      sides: state.sides.map((s, i) => {
        const players = state.seats.filter(x => x.side === i).map(x => x.name), real = players.some(p => !HX.guest(p));
        if (players.length < 2 || !HX.guest(s.name)) return { name: s.name, players };
        return { name: real ? players.join(" & ") : s.name, players: real ? players : [] };
      }),
      scores: totals(),
      rounds: n,
      note: `${dealerOf(n).name} deals next · to ${state.rules.target}`
    };
  },
  mount(api){
    // setup and the game screen draw the title and tabs themselves, so these go just under them
    const head = header;
    header = extra => head(extra) + (state.tab === "guide" ? "" : state.phase === "setup" ? api.panel() : api.line());
  }
};
