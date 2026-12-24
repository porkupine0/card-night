# Paused games
Lets a game be set aside whole, another be played, and the first be picked up later. One module, one small adapter per game, built into each game's `index.html` between `pause:` markers. Never edit the generated blocks.

| File | What it is |
|---|---|
| `pause-module.js`, `pause.css` | The module, the same in every game |
| `adapters/<game>.js` | That game's part, `const PZ = {...}` |
| `inject.js` | Builds both into a game. Safe to run again, before or after `ai-inject.js` |
| `copy-history.js` | Copies the shared History block from one game to the others |
| `check.js`, `checks/<game>.js` | The Playwright check, and the part that knows a game's screens |
| `check-hub.js` | The check for Card Night's own page |

Done: all 13 games, and the paused games panel on Card Night's own page.

## Adding it to a game
1. **History block** (not Golf): `node source/pause/copy-history.js ../Cribbage ../<Repo>`. It adds the "Paused" tag and Resume, and works the same as before in a game without this module.
2. **Name the New game code.** Move what `case "newgame"` does after its confirm, `save(); render();` included, into `function newGame(){...}` and leave `case "newgame": confirmThen("new", newGame); break;`. It still runs for a finished game.
3. **Write `adapters/<game>.js`** (below), then `node source/pause/inject.js ../<Repo> source/pause/adapters/<game>.js`.
4. **How to play:** add a short "Pause and come back" note (copy Cribbage's). The Claude helper answers from it.
5. **Write `checks/<game>.js`** and run the check (below). Look at the screenshots.
6. Add the key to the game's `CLAUDE.md`.

After changing `pause-module.js` or `pause.css`, run `inject.js` for every game that has it.

## The adapter
| Field | |
|---|---|
| `app` | The game's id. The list is kept under `<app>-paused-v1`. Golf's is `card-golf` |
| `key` | The saved game's key. It must hold exactly `JSON.stringify(state)` after `save()`: that's how the module checks the write |
| `unit` | `["hand", "hands"]` |
| `over()` | Is the game on the board finished? |
| `summary()` | `{ sides: [{ name, players }], scores: [], rounds, note, lowWins? }` for the game on the board, plain text. `rounds` as History counts them |
| `note(s)` | Optional. The note for a stored state, if it names a player or counts something an `edit()` can change: `edit()` writes it again |
| `clear()` | Reset everything the game keeps in memory outside `state`: open entries, pickers, toasts, confirm timers. Also set `state.tab = "game"` |
| `reset` | The game's own `newGame`: to setup, names kept, `save()` and `render()` |
| `mount(api)` | Put `api.panel()` at the top of setup and `api.line()` at the top of the game screen, by wrapping the view functions |
| `busy()` | Optional. What is half typed and not in `state`, to finish "You have …". `""` when nothing is. Also asked when a finished game is left for a paused one, since a score being fixed there would be lost |
| `valid(s)` | Optional but wanted. Can this stored state be opened? Entries that fail are skipped, never deleted |
| `keepOver()` | Optional. True if switching away from a finished game should keep it on the list. Cribbage: always, since it may be one of a match and only "Next game" counts its win |
| `playing()` | Optional. Is a game on the board? Default `state.phase === "play"` |
| `end(act)` | Optional. What "End it" does, if it isn't `reset`. `act` is the `data-act` of the button that was tapped |
| `endNote` | Optional. The small text under "End it", or a function that returns it |
| `askTitle` | Optional. The choice sheet's title. Default "Start a new game?" |
| `newGame` | Optional. Selector for the buttons that ask. Default `[data-act="newgame"]` |
| `recId(s)`, `detach()` | Optional. The game's History id, and how to unlink it. Default `state.hxId` |

New game is caught before the game's own click handler, and only while a game is under way, so the game needs no other change. `api.button("Pause game")` makes a button for a game whose screen has no New game button.

`window.cardsPause` is the same `api`, for the game's own code (Golf's History uses all of it): `has(id)`, `resumeButton(id)` and `forget(id)` go by History id, `edit(fn)` changes every paused game, `some(fn)` asks something of each, and `open(state)` puts a game the app rebuilt itself on the board, pausing the one that's there.

## What's stored
`<app>-paused-v1` is an array, newest first:
```
{ v: 1, id, at: ISO time, rec: History id or null,
  sum: { sides: [{ name, players: [] }], scores: [], rounds, note, lowWins? },
  state: the complete saved game }
```
`rec` is null for a game paused before anything was scored. To show paused games elsewhere (Card Night), read `sum` and `at` only, escape the text, and skip anything without them. Paused games are in no backup.

While a game moves between the board and the list, `state.pzId` holds its entry id. It's gone again when the move is done.

## How nothing gets lost
Every move writes the new place, reads it back, and only then clears the old one. A pause is list, then saved game. A resume is the current game to the list, then the saved game, then the resumed entry off the list. If a write fails, everything goes back and the sheet says so. If the app dies partway, the game is in both places, and the paused copy goes on the next load (matched by `pzId` or History id). The game on the board always wins. If only taking the resumed entry off the list fails, `state.pzId` stays, the entry is hidden, and every save tries again.

The module wraps `save()` for that, and to notice when another tab, or a page kept by Back, holds an old copy of the game: it reloads instead of letting the old copy be saved over the new one. That holds in a hidden tab too, where Presidents' clock can still save. A change to `state.tab` alone doesn't count, so looking at How to play in one tab doesn't cost another its half-typed scores.

A game that `valid()` wouldn't accept is never paused, as it couldn't be shown again. The sheet ignores taps for its first half second: New game used to take two taps, and the second would land on a choice.

A resume swaps `state` in place and redraws. It doesn't reload the page: a reload fails offline until the service worker is installed, waits up to 3.5 s on a slow connection, and flashes. The cost is that `clear()` must be complete, so the check compares every top-level `let`, and the whole screen, with a fresh load.

## Traps
- **History link.** A save with no rounds and `state.hxId` still set drops a one-round record, and in Mao and Presidents marks the game finished. The module unlinks before `reset()`. Don't pause any other way.
- **Secret rules (Mao).** Keep them out of `summary()`, `note` and `busy()`. `HX.detail` keeps them sealed until the game is finished, whichever phone or list it's in. Making or guessing a rule fills the screen, and `render()` makes everything under it inert, so a game can't be paused halfway through one.
- **Mao and Presidents** show Change players only before the first hand, then End game. Their `newGame` matches both, there's a Pause game button too, and `end()` does what the button showing would have done.
- **Timers** (Presidents' 30-second clock) must stop in `clear()`, or they act on whichever game is on the board when they run out.
- **Matches and running tallies** kept across games: decide whether `keepOver()` is needed.
- **Things kept outside `state`** (Mao's `prefs`, the open guide) are shared by all games. Don't put them in `clear()` unless they belong to one game.
- **Golf** has its own History. Its Resume there rebuilds a game from the record, so a paused game gets `resumeButton(id)` instead, and the rebuilt one goes through `open(state)`. Its Delete calls `forget(id)` first, and its Rename also calls `edit((state, sum) => …)`, or a paused game would come back with the old name. `state.id` stays set in setup, so `detach()` clears it.
- **Typed names on the setup screen** belong to that `state`, so resuming a game replaces them with that game's own.
- `ai-inject.js` looks for the last line that starts `render();`. No line in an adapter may start like that.

## Checking a game
```
NODE_PATH=$(npm root -g) node source/pause/check.js ../<Repo> <game> <screenshot-folder>
```
About 20 seconds. `ONLY='Two tabs'` in front runs just the tests with that in their name. It also runs the game as it was before the module (`origin/main`, or the commit before the module once it's on main), to compare New game and to load a real old save. `checks/<game>.js` exports:
- `app`, `key`, and `changes`: fields a resume may change (`["tab"]`)
- `start(page, i)`: from setup, start game 0 or 1, with different names. Vary the player count if the game can
- `play(page, n)`: `n` small steps. `play(page, 5)` should stop mid-round if the game can, and never finish the game
- `round(page)`: score to the end of a round. `finish(page)`: play until the game is over
- `toSetup(page)`: from a finished game, back to setup. `prefilled(page, i)`: are game `i`'s names there?
- `oldEnd(page)`: New game as it was before this module (two taps)
- `isDone(record)`: is a History record finished?
- Optional: `busy` (`[[what, async page => …]]`, one per kind of half-typed entry), `random` (fields that differ each run, like `hxId` or `hands.*.title`), `newGame` (selector), `ownHistory` (Golf), `endsFinished` (Mao, Presidents), `memoryOk` (top-level `let`s that may differ after a reload), `extra` (tests of the game's own: always one game scored by hand)

Card Night's own page, with card-night, Golf-Score, Mao, P-A and Cribbage side by side in one folder:
```
NODE_PATH=$(npm root -g) node source/pause/check-hub.js .. <screenshot-folder>
```
