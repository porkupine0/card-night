/* ---------- paused games (shared module, same in every score app) ----------
   Puts the game being played aside, whole, so another can be played and this one picked up later. Any number can be
   paused. They're kept in localStorage under "<app>-paused-v1", apart from the saved game and History, and out of backups.
   The app supplies an adapter, PZ (defined just above). Source and notes: card-night/source/pause/.
   The one rule: a game is written to its new place, and that write checked, before it leaves the old one. If the app
   dies in between, the game is in both places, never in neither, and the spare copy is dropped on the next load. */
const pz = (() => {
  const LKEY = PZ.app + "-paused-v1", SHOW = 3;
  const one = (PZ.unit || ["round", "rounds"])[0], many = (PZ.unit || ["round", "rounds"])[1];
  const ui = { mode: "", act: null, target: null, skipBusy: false, err: "", at: 0, confirm: null, timer: 0, all: false, back: null };
  const e = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws}`;
  const clone = x => JSON.parse(JSON.stringify(x));
  const newId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ----- the game on the board -----
  const playing = () => PZ.playing ? !!PZ.playing() : state.phase === "play";       // a game is on the board, finished or not
  const underWay = () => playing() && !PZ.over();                                   // ...and it isn't finished
  const worthKeeping = () => underWay() || (playing() && !!PZ.keepOver && !!PZ.keepOver()); // what a swap must not drop
  const recId = s => (PZ.recId ? PZ.recId(s) : s.hxId) || null;                     // its History record
  const detach = () => { if (PZ.detach) PZ.detach(); else state.hxId = null; delete state.pzId; };

  // ----- storage -----
  // Entries this version can't read stay in the stored array untouched; they just aren't shown.
  const valid = p => !!p && typeof p.id === "string" && !!p.state && typeof p.state === "object" && !!p.sum && Array.isArray(p.sum.sides) && p.sum.sides.every(s => s && typeof s.name === "string") && Array.isArray(p.sum.scores)
    && (!PZ.valid || (() => { try { return !!PZ.valid(p.state); } catch (err) { return false; } })());
  function put(key, text) { try { localStorage.setItem(key, text); return localStorage.getItem(key) === text; } catch (err) { return false; } }
  function stored() { try { return localStorage.getItem(LKEY); } catch (err) { return null; } }
  function raw() { try { const a = JSON.parse(stored() || "[]"); return Array.isArray(a) ? a : null; } catch (err) { return null; } }
  function putList(list) {
    const was = stored();
    if (was && !raw() && !put(LKEY + "-unreadable-" + Date.now(), was)) return false; // never write over what can't be read
    return put(LKEY, JSON.stringify(list));
  }
  const isLive = p => (!!state.pzId && state.pzId === p.id) || (playing() && !!p.rec && p.rec === recId(state));
  const list = () => (raw() || []).filter(p => valid(p) && !isLive(p));
  const without = id => (raw() || []).filter(p => !p || p.id !== id);
  const board = () => { try { return localStorage.getItem(PZ.key); } catch (err) { return null; } };
  const liveSaved = () => board() === JSON.stringify(state);
  let seen = board(), moving = false, quiet = 0;
  // Changed by another page and not loaded here yet: nothing may be saved over it, not even by a clock running out in a
  // hidden tab. Which tab of the app is open (state.tab) is saved too, but that alone is no change to the game.
  const bare = t => { try { const s = JSON.parse(t); delete s.tab; return JSON.stringify(s); } catch (err) { return t; } };
  const stale = () => { const now = board(); return !!now && now !== seen && bare(now) !== bare(seen); };
  // After a move, state.pzId is only still there if the spare copy couldn't be taken off the list: every save tries again.
  const appSave = save;
  save = function () { if (stale()) return location.reload(); const r = appSave.apply(this, arguments); seen = board(); if (state.pzId && !moving) tidy(); return r; };
  // Another tab, or a page brought back by Back, can hold an old copy of the game. If the saved game was changed elsewhere,
  // load it before anything is tapped here, or the old copy would be saved over it.
  const catchUp = () => { if (!document.hidden && stale()) location.reload(); };
  // (when both are on screen, only once the other one pauses for breath: a page saves as it loads, and that must not land on top of its next save)
  window.addEventListener("storage", ev => { if (ev.key === PZ.key) { clearTimeout(quiet); quiet = setTimeout(() => { quiet = 0; catchUp(); }, 600); } });
  window.addEventListener("pageshow", ev => { if (ev.persisted) catchUp(); });
  document.addEventListener("visibilitychange", catchUp);

  // ----- pausing and resuming -----
  const FULL = "This phone's storage is full or blocked, so the game couldn't be saved.";
  const ODD = "This game can't be paused: its save is missing something. Nothing has changed.";
  // Would the game on the board be shown again once it's on the list? If not, it must stay where it is.
  const canShelve = () => { try { return valid({ id: "-", state, sum: PZ.summary() }); } catch (err) { return false; } };
  // Writes the game on the board to the paused list. It's still on the board afterwards.
  function shelve() {
    const had = state.pzId, sum = clone(PZ.summary());
    // the same id goes on the game itself, so the two copies can be matched up if the app dies before the next step
    state.pzId = newId(); save();
    const was = clone(state); delete was.pzId;
    const entry = { v: 1, id: state.pzId, at: new Date().toISOString(), rec: recId(was), sum, state: was };
    const rest = (raw() || []).filter(p => !p || !((had && p.id === had) || (entry.rec && p.rec === entry.rec)));
    if (putList([entry].concat(rest))) return entry.id;
    if (had) state.pzId = had; else delete state.pzId;
    save();
    return null;
  }
  // Puts the board back as it was after a write failed partway.
  function undo(was, id) { state = was; save(); if (id && putList(without(id))) { delete state.pzId; save(); } render(); }

  const move = fn => (...args) => { if (stale()) { location.reload(); return ""; } moving = true; try { return fn(...args); } finally { moving = false; } };
  const pause = move(() => {
    if (!canShelve()) return ODD;
    const id = shelve();
    if (!id) return FULL + " Nothing has changed.";
    const was = clone(state);
    detach(); PZ.clear(); PZ.reset();
    if (!liveSaved()) { undo(was, id); return FULL + " Nothing has changed."; }
    window.scrollTo(0, 0);
    return "";
  });
  // Puts another game on the board, pausing the one that's there: a paused one by its id, or any saved state the app has
  // (Golf's History can rebuild one).
  const resume = move(to => {
    const id = typeof to === "string" ? to : "";
    if (id && !list().some(p => p.id === id)) return "That game isn't paused any more.";
    if (worthKeeping() && !canShelve()) return ODD;
    const swapped = worthKeeping() ? shelve() : "";
    if (swapped === null) return FULL + " Nothing has changed.";
    const was = clone(state);
    state = clone(id ? (raw() || []).find(p => p && p.id === id).state : to);
    if (id) state.pzId = id; else delete state.pzId;
    PZ.clear(); save();
    if (!liveSaved()) { undo(was, swapped); return FULL + " Nothing has changed."; }
    tidy();
    if (typeof hx !== "undefined" && hx.close) hx.close();
    render();
    if (typeof keepAwake === "function") keepAwake();
    window.scrollTo(0, 0);
    return "";
  });
  // Drops the paused copy of the game that's on the board (left by a resume, or by the app dying between two writes).
  function tidy() {
    const all = raw() || [], rest = all.filter(p => !p || !isLive(p));
    if (rest.length !== all.length && !putList(rest)) return;
    if (state.pzId) { delete state.pzId; save(); }
  }
  function remove(id) { return putList(without(id)); }

  // ----- views -----
  function label(s) { const p = Array.isArray(s.players) ? s.players : []; return p.length > 1 && (!s.name || /^(team|side) \d+$/i.test(s.name)) ? p.join(" & ") : s.name || p[0] || ""; }
  function whenTxt(iso) {
    const d = new Date(iso); if (isNaN(d)) return "Paused";
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), ago = Math.round((day(new Date()) - day(d)) / 864e5);
    const date = ago === 0 ? "today" : ago === 1 ? "yesterday" : d.toLocaleDateString(undefined, Object.assign({ month: "short", day: "numeric" }, d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }));
    return `Paused ${date}, ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  }
  function gameRow(p, at) {
    const s = p.sum, n = +s.rounds || 0, names = s.sides.map(label), sure = ui.confirm === p.id;
    return `<div class="pz-game"><div class="pz-score">${names.map((x, i) => `${e(x)} <b>${e(s.scores[i] == null ? "–" : s.scores[i])}</b>`).join(" · ")}</div>
      <p class="pz-hint">${n ? plural(n, e(one), e(many)) : "Not scored yet"}${s.note ? ` · ${e(s.note)}` : ""}<br>${e(whenTxt(p.at))}</p>
      <div class="pz-btns"><button type="button" class="primary pz-go" data-pz="resume" data-id="${e(p.id)}" id="pz-r-${at}-${e(p.id)}" aria-label="Resume ${e(names.join(", "))}">Resume</button><button type="button" class="pz-del" data-pz="del" data-id="${e(p.id)}" id="pz-d-${at}-${e(p.id)}">${sure ? "Tap to delete" : "Delete"}</button></div></div>`;
  }
  // The panel for the top of the setup screen. Empty when nothing is paused.
  function panel() {
    const all = list(); if (!all.length) return "";
    const some = ui.all ? all : all.slice(0, SHOW);
    return `<div class="panel" id="pz-panel"><h2>Paused ${all.length === 1 ? "game" : "games"}</h2>${ui.err && !ui.mode ? `<p class="pz-err" role="alert">${e(ui.err)}</p>` : ""}<div class="pz-list">${some.map(p => gameRow(p, "s")).join("")}</div>
      ${all.length > SHOW ? `<button type="button" class="small" data-pz="all" id="pz-all">${ui.all ? "Show fewer" : `Show all ${all.length}`}</button>` : ""}</div>`;
  }
  // The slim line for the game screen.
  function line() { const n = list().length; return n ? `<button type="button" class="ghost pz-line" data-pz="list" id="pz-line"><span>${plural(n, "paused game", "paused games")}</span><span aria-hidden="true">›</span></button>` : ""; }
  // For an app whose New game button isn't on the game screen.
  function button(text, cls) { return underWay() ? `<button type="button" class="${cls || "small ghost"}" data-pz="ask" id="pz-ask">${e(text || "Pause game")}</button>` : ""; }

  // Asked of a finished game too: a score being fixed there is lost by a swap all the same.
  function busyText() { if (ui.skipBusy || !playing() || !PZ.busy) return ""; try { return PZ.busy() || ""; } catch (err) { return ""; } }
  function sheet() {
    const err = ui.err ? `<p class="pz-err" role="alert">${e(ui.err)}</p>` : "";
    const big = (act, text, sub, cls) => `<button type="button" class="pz-big ${cls || ""}" data-pz="${act}" id="pz-${act}"><span>${text}</span>${sub ? `<small>${sub}</small>` : ""}</button>`;
    const head = t => `<h2 id="pz-title" tabindex="-1">${t}</h2>`;
    if (ui.mode === "list") {
      const all = list();
      return head(all.length === 1 ? "Paused game" : "Paused games") + err + (worthKeeping() ? `<p class="pz-hint">Resuming one pauses the game you're in now.</p>` : "") +
        (all.length ? `<div class="pz-list">${all.map(p => gameRow(p, "l")).join("")}</div>` : `<p class="pz-hint">No paused games.</p>`) + big("close", "Close");
    }
    const busy = busyText();
    if (busy) return head("Finish this first?") + `<p class="pz-hint">You have ${e(busy)}. It won't be kept if you leave the game now.</p>` + big("close", "Go back to it", "", "primary") + big("drop", "Leave it out and go on");
    if (ui.mode === "swap") return head("Switch games?") + err + big("swap", "Switch games", worthKeeping() ? "This one is paused, just as it is" : "", "primary") + big("close", "Keep playing");
    return head(e(PZ.askTitle || "Start a new game?")) + err + big("pause", "Pause this game", "Come back to it later, just as it is", "primary") + big("end", "End it", e((typeof PZ.endNote === "function" ? PZ.endNote() : PZ.endNote) || "Stop this game for good")) + big("close", "Keep playing");
  }
  function draw(fresh) {
    let m = document.getElementById("pz-modal");
    const app = document.getElementById("app");
    if (!ui.mode) { if (m) m.remove(); if (app) app.inert = false; return; }
    if (!m) { m = document.createElement("div"); m.id = "pz-modal"; m.className = "pz-modal"; m.dataset.pz = "shade"; document.body.appendChild(m); }
    const old = m.firstElementChild, y = old ? old.scrollTop : 0, focus = document.activeElement && document.activeElement.id;
    m.innerHTML = `<div class="pz-sheet${fresh ? " pz-new" : ""}" role="dialog" aria-modal="true" aria-labelledby="pz-title">${sheet()}</div>`;
    m.firstElementChild.scrollTop = y;
    if (app) app.inert = true;
    const f = (!fresh && focus && document.getElementById(focus)) || document.getElementById("pz-title");
    if (f) f.focus({ preventScroll: true });
    // A quick second tap where the sheet has just come up mustn't choose for anyone: New game used to take two taps.
    if (fresh) { const s = m.firstElementChild; s.style.pointerEvents = "none"; setTimeout(() => { s.style.pointerEvents = ""; }, 500); }
  }
  function open(mode, more) { unconfirm(); Object.assign(ui, { mode, act: null, target: null, skipBusy: false, err: "", at: Date.now(), back: document.activeElement && document.activeElement.id }, more); draw(true); }
  function close() {
    const back = ui.back;
    unconfirm(); ui.mode = ""; ui.err = ""; ui.skipBusy = false; draw(); // "leave it out" was about this once
    const f = back && document.getElementById(back); if (f) f.focus({ preventScroll: true });
  }
  const redraw = () => { if (ui.mode) draw(); render(); };
  // only the buttons' words change: a redraw could move the cursor in a name being typed on the setup screen
  function unconfirm(id) {
    clearTimeout(ui.timer); ui.confirm = id || null;
    document.querySelectorAll('[data-pz="del"]').forEach(b => { b.textContent = b.dataset.id === ui.confirm ? "Tap to delete" : "Delete"; });
  }
  const ask = act => open("ask", { act: act || null });

  function tryResume(to) {
    // half-typed entries live outside the saved game, so ask before leaving one behind
    if (busyText()) { open("swap", { target: to }); return; }
    const err = resume(to);
    if (err) { ui.err = err; redraw(); if (!ui.mode && !document.getElementById("pz-panel")) open("list", { err }); } else close();
  }

  // ----- events -----
  // Runs before the app's own handler, so New game asks here while a game is under way. Any other time the app does what it always did.
  document.addEventListener("click", ev => {
    if (!ev.target.closest || ui.mode) return;
    const b = ev.target.closest(PZ.newGame || '[data-act="newgame"]');
    if (!b || b.disabled || !underWay()) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    ask(b.dataset.act);
  }, true);
  document.addEventListener("click", ev => {
    const b = ev.target.closest && ev.target.closest("[data-pz]"); if (!b) return;
    const a = b.dataset.pz, id = b.dataset.id;
    if (a === "ask") ask();
    else if (a === "list") open("list");
    else if (a === "close" || (a === "shade" && ev.target === b && Date.now() - ui.at > 600)) close(); // a quick double tap on New game mustn't shut it again
    else if (a === "drop") { ui.skipBusy = true; if (ui.mode === "swap" && !worthKeeping()) tryResume(ui.target); else draw(true); } // a finished game isn't paused, so there's nothing more to ask
    else if (a === "pause") { const err = pause(); if (err) { ui.err = err; draw(); } else close(); }
    else if (a === "end") { const act = ui.act; close(); if (PZ.end) PZ.end(act); else PZ.reset(); }
    else if (a === "resume") tryResume(id);
    else if (a === "swap") tryResume(ui.target);
    else if (a === "all") { ui.all = !ui.all; render(); }
    else if (a === "del") {
      if (ui.confirm !== id) { unconfirm(id); ui.timer = setTimeout(unconfirm, 3500); return; }
      unconfirm(); ui.err = remove(id) ? "" : "Couldn't delete it: this phone's storage is blocked."; redraw();
      if (ui.mode === "list" && !list().length) close();
    }
  });
  document.addEventListener("keydown", ev => { if (ev.key === "Escape" && ui.mode) close(); });

  const api = {
    panel, line, button, ask,
    // for History, which knows a game by its record: is it paused, its Resume button, and dropping the paused copy with the record
    has: rec => !!rec && list().some(p => p.rec === rec),
    resumeButton: rec => { const p = list().find(x => x.rec === rec); return p ? `<button class="small" type="button" data-pz="resume" data-id="${e(p.id)}" id="pz-r-h-${e(p.id)}">Resume</button>` : ""; },
    // for an app that can put back a game from its own History: open(state) pauses the game on the board first
    open: tryResume,
    // is this true of any paused game? some((state, summary) => ...). Look, don't change.
    some: fn => (raw() || []).some(p => valid(p) && fn(p.state, p.sum)),
    // changes every paused game, for an app that can rename a player everywhere: edit((state, summary) => {...})
    edit: fn => { const all = raw() || []; all.filter(valid).forEach(p => { fn(p.state, p.sum); if (PZ.note) p.sum.note = PZ.note(p.state); }); return !all.length || putList(all); },
    forget: rec => { const p = list().find(x => x.rec === rec); return !p || remove(p.id); }
  };
  window.cardsPause = api; // the shared history block looks here, so it also works in an app without this module
  tidy();
  if (PZ.mount) PZ.mount(api);
  return api;
})();
