// Copies the shared game history block from one game to another, so it stays identical in all 12 (Golf has its own).
//   node source/pause/copy-history.js ../Cribbage ../Hearts-Score
// The game's own part, HX, sits above the block and isn't touched.
const fs = require('fs');
const path = require('path');
const [from, ...to] = process.argv.slice(2);
if (!from || !to.length) { console.error('usage: node source/pause/copy-history.js <from-game-folder> <to-game-folder>...'); process.exit(1); }
const A = '/* ---------- game history (shared module', B = '/* hx:js:end */';
const read = dir => {
  const file = path.join(dir, 'index.html'), html = fs.readFileSync(file, 'utf8'), i = html.indexOf(A), j = html.indexOf(B);
  if (i < 0 || j < i || html.indexOf(A, i + 1) >= 0) throw new Error('no single history block in ' + file);
  return { file, html, i, j: j + B.length };
};
const src = read(from), block = src.html.slice(src.i, src.j);
to.forEach(dir => {
  const t = read(dir), same = t.html.slice(t.i, t.j) === block;
  if (!same) fs.writeFileSync(t.file, t.html.slice(0, t.i) + block + t.html.slice(t.j));
  console.log(`${t.file}: ${same ? 'already the same' : 'updated'}`);
});
