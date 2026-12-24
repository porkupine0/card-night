// Inserts (or refreshes) the shared paused-games module in one game's index.html.
//   node source/pause/inject.js <game-folder> source/pause/adapters/<game>.js
// The adapter file holds the game's `const PZ = {...}`. Everything goes between pause: markers, so running it again
// replaces it. The block always sits after History and before the Claude helper, whichever injector ran last.
const fs = require('fs');
const path = require('path');
const [dir, adapterFile] = process.argv.slice(2);
if (!dir || !adapterFile) { console.error('usage: node source/pause/inject.js <game-folder> <adapter-file>'); process.exit(1); }
const file = path.join(dir, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'pause.css'), 'utf8').trim();
const mod = fs.readFileSync(path.join(__dirname, 'pause-module.js'), 'utf8').trim();
const adapter = fs.readFileSync(adapterFile, 'utf8').trim();
for (const [n, s] of [['module', mod], ['adapter', adapter], ['css', css]]) {
  if (/<\/(script|style)/.test(s)) throw new Error(n + ' contains a closing tag');
  if (/\/\* (hx|ai|pause):/.test(s)) throw new Error(n + ' contains a block marker');
  if (/^render\(\);/m.test(s)) throw new Error(n + ' has a line that looks like the boot render();'); // ai-inject.js looks for it
}

const CSS_A = '/* pause:css:start */', CSS_B = '/* pause:css:end */';
const JS_A = '/* pause:js:start */', JS_B = '/* pause:js:end */';
const strip = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b); return i >= 0 && j > i ? s.slice(0, i) + s.slice(j + b.length).replace(/^\n/, '') : s; };
html = strip(html, CSS_A, CSS_B);
html = strip(html, JS_A, JS_B);
const put = (at, text) => { html = html.slice(0, at) + text + html.slice(at); };

const styleEnd = html.indexOf('</style>');
if (styleEnd < 0) throw new Error('no </style> in ' + file);
const aiCss = html.indexOf('/* ai:css:start */');
put(aiCss >= 0 && aiCss < styleEnd ? aiCss : styleEnd, `${CSS_A}\n${css}\n${CSS_B}\n`);

// before the Claude helper if it's there, else before the main script's boot call: the last line that starts `render();`
const fr = html.indexOf('function render(');
if (fr < 0) throw new Error('no function render( in ' + file);
const scriptEnd = html.indexOf('</script>', fr);
const boot = html.lastIndexOf('\nrender();', scriptEnd) + 1;
if (boot < fr) throw new Error('no boot render(); in ' + file);
const aiJs = html.indexOf('/* ai:js:start */', fr);
put(aiJs >= 0 && aiJs < boot ? aiJs : boot, `${JS_A}\n${adapter}\n${mod}\n${JS_B}\n`);
fs.writeFileSync(file, html);
console.log('Paused games in ' + file);
