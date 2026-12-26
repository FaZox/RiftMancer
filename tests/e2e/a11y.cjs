/**
 * Test d'accessibilité (L14) : axe-core sur 12 pages de l'appli construite (`dist/`),
 * dans une fenêtre Electron : téléphone (412 px) et PC (1280 px) × deux univers
 * (Collection, Jeux) × 3 pages chacun. Échoue sur toute violation `serious` ou `critical`.
 * Lancer : `npm run build` puis `node tests/e2e/a11y.cjs` via Electron :
 *   npx electron tests/e2e/a11y.cjs     (DIST=dist par défaut ; OUT = rapport JSON, optionnel)
 * Non lancé à l'écriture (aucun build dans le lot L14).
 */
const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST = path.resolve(process.env.DIST || 'dist');
const OUT = process.env.OUT;
const AXE_SRC = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

function serve() {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(DIST, p);
    if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}` })));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let win;
const js = (code) => win.webContents.executeJavaScript(code);
async function waitFor(code, what, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { try { if (await js(code)) return; } catch { /* chargement */ } await sleep(200); }
  throw new Error(`attendu : ${what}`);
}

/** Passe les écrans d'accueil et, si demandé, bascule dans l'univers Jeux. */
async function boot(url, universe) {
  await win.loadURL(url);
  await waitFor(`!!document.querySelector('nav, [role=navigation]') || /Passer|Continuer sans le scanner/.test(document.body.innerText)`, 'appli démarrée', 90000);
  for (const t of ['Continuer sans le scanner', 'Passer']) {
    await js(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(t)})?.click()`);
    await sleep(300);
  }
  if (universe === 'jeux') {
    await js(`document.querySelector('.utop-jeux, .jeux-btn')?.click()`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'univers Jeux');
    await waitFor(`!document.querySelector('.forge')`, 'écran de démarrage fermé', 90000);
    await js(`[...document.querySelectorAll('button')].find(b => /Entre amis/.test(b.innerText))?.click()`);
    await sleep(300);
    await js(`[...document.querySelectorAll('button')].find(b => /C’est parti|Passer/.test(b.innerText))?.click()`);
  }
  await sleep(500);
}

/** Boutons de navigation visibles, hors scanner (pas de caméra dans la fenêtre de test). */
const navCount = () => js(`[...document.querySelectorAll('nav button, nav a')].filter(b => b.getBoundingClientRect().width > 0 && !/scan/i.test((b.getAttribute('aria-label') || '') + b.innerText)).length`);
const navClick = (i) => js(`(() => { const l = [...document.querySelectorAll('nav button, nav a')].filter(b => b.getBoundingClientRect().width > 0 && !/scan/i.test((b.getAttribute('aria-label') || '') + b.innerText)); l[${i}]?.click(); return !!l[${i}]; })()`);

async function axeNow() {
  await js(AXE_SRC);
  return js(`axe.run(document, { resultTypes: ['violations'] }).then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map(n => n.target.join(' ')), html: v.nodes.slice(0, 3).map(n => n.html.slice(0, 200)) })))`);
}

async function main() {
  const { server, url } = await serve();
  const report = [];
  let pages = 0;
  const contexts = [
    ['téléphone', 412, 915, 'collection'], ['téléphone', 412, 915, 'jeux'],
    ['PC', 1280, 900, 'collection'], ['PC', 1280, 900, 'jeux'],
  ];
  for (const [label, width, height, universe] of contexts) {
    const previous = win;
    win = new BrowserWindow({ show: false, width, height, webPreferences: { partition: `a11y-${Date.now()}-${Math.random()}`, backgroundThrottling: false, offscreen: true } });
    previous?.destroy(); // après la création de la suivante (sinon la 2e fenêtre échoue au chargement)
    await boot(url, universe);
    const n = Math.min(3, await navCount());
    for (let i = 0; i < Math.max(n, 1); i++) {
      if (n) { await navClick(i); await sleep(900); }
      const violations = await axeNow();
      report.push({ page: `${label} · ${universe} · page ${i + 1}`, violations });
      pages++;
    }
  }
  server.close();
  if (OUT) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(report, null, 2)); }
  let bad = 0;
  for (const r of report) {
    const grave = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    bad += grave.length;
    console.log(`${grave.length ? '✖' : '✔'} ${r.page} — ${grave.length} violation(s) grave(s), ${r.violations.length - grave.length} mineure(s)`);
    for (const v of grave) console.log(`    [${v.impact}] ${v.id} : ${v.help}\n      ${v.nodes.join('\n      ')}`);
  }
  console.log(`${pages} pages analysées.`);
  return bad ? 1 : 0;
}

app.whenReady().then(main).then((code) => app.exit(code), (e) => { console.error(e); app.exit(2); });
