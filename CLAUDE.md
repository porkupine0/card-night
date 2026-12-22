# Card Night
The hub for 13 card game score keepers: one Home Screen icon, one backup, and stats across every game. The hub is `index.html`, with no build step. Each game is its own repo and its own page on the same site.

## Games
| Game | Repo (and folder on the site) | Adapter |
|---|---|---|
| Card Golf | Golf-Score | golf |
| Casino | Casino-Card-Game | casino |
| Cribbage | Cribbage | cribbage |
| Euchre | Euchre-Score | euchre |
| Flip 7 | Flip7 | flip7 |
| Hand & Foot | Hand-Foot-Scoring | hand-foot |
| Hearts | Hearts-Score | hearts |
| Mao | Mao | mao |
| Pitch | Pitch | pitch |
| Presidents | P-A | presidents |
| Skyjo | Skyjo-score | skyjo |
| Spades | Spades-Score | spades |
| Up & Down the River | Up-Down-the-River | up-down-river |

Folder names are case-sensitive on the live site. Each game's house rules are in its own `CLAUDE.md`.

## Shared code
- **Claude helper:** the source is `source/claude/` here (`ai-module.js`, `ai.css`, one adapter per game, `hub.js` for this page). After an edit, run `node source/claude/ai-inject.js ../<Repo> source/claude/adapters/<adapter>.js` for all 13 games, and once for this repo with `hub`. Never edit the generated blocks. The model is set once, in `ai-module.js`.
- **Anthropic SDK:** `vendor/` here is the only copy. Every game loads it from `/card-night/vendor/`, so moving or renaming it breaks all 13.
- **Game history:** one block, identical in 12 games (Golf has its own older version). There's no source file for it: change it in one game, then copy the block to the others.

## Rules that must hold
- The hub reads and backs up each game's own keys (`<game>-history-v1`, `card-golf-history-v1` and the saved games). Restore adds missing games and never replaces or removes one.
- The Claude key (`cards-claude-key`) is never in a backup.
- `sw.js` caches start with `cards-hub-`. Only delete this app's own caches: other apps share the site.
- Icon file names carry a version so phones don't keep an old icon. Rename them when the icon changes.
- Our stats count only finished games. By default they count only games that all the regulars played.

## Shipping
1. Check at 390 px wide in Playwright (`NODE_PATH=$(npm root -g)`). For a helper change, serve all the repos under one folder and ask a rules question in each, with api.anthropic.com stubbed.
2. Push the changed games to their own `main`.
3. The live site is the `gh-pages` branch here, so push both: `git push origin main main:gh-pages`.
