// Paused games adapter: Hand & Foot.
const PZ = {
  app: "hand-foot", key: KEY, unit: ["round", "rounds"],
  over: () => over(),
  valid: s => s.phase === "play" && Array.isArray(s.rounds) && Array.isArray(s.teams) && s.teams.length > 1 && s.teams.every(t => Array.isArray(t.p)),
  busy(){
    if (!entry) return "";
    const was = entry.editing != null ? state.rounds[entry.editing] : null;
    const changed = entry.went !== (was ? was.went : null) || entry.t.some((x, i) =>
      ["clean", "dirty", "sevens", "red3"].some(f => x[f] !== (was ? was.t[i][f] : 0)) ||
      ["table", "hand"].some(f => x[f] !== (was ? String(was.t[i][f]) : "")));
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
    const s = seats(state.teams), d = s[(state.firstDealer + n) % s.length];
    return {
      // an unnamed team is listed by its partners, so two paused games can be told apart
      sides: state.teams.map((_, i) => {
        const name = teamName(state.teams, i), players = [playerName(state.teams, i, 0), playerName(state.teams, i, 1)], real = players.some(p => !HX.guest(p));
        if (!HX.guest(name)) return { name, players };
        return { name: real ? players.join(" & ") : name, players: real ? players : [] };
      }),
      scores: totals(),
      rounds: n,
      note: `${playerName(state.teams, d.ti, d.k)} deals next · opening meld ${MELDS[n]}`
    };
  },
  mount(api){
    // setup and the game screen draw the title and tabs themselves, so these go just under them
    const head = header;
    header = extra => head(extra) + (state.tab === "guide" ? "" : state.phase === "setup" ? api.panel() : api.line());
  }
};
