/**
 * Perceived-performance measures: npm run perf (scripts/perf.mjs). Electron on the built app (dist/),
 * phone-sized window, empty profile each run. Writes JSON to env RESULT:
 *   startupMs  : loadURL → navigation bar shown (median of RUNS)
 *   collectionOpenMs : tap « Collection » (from « Cartes ») → DOM quiet for 150 ms (median)
 *   scrollP95Ms / scrollAvgMs : frame time while scrolling the whole « Cartes » list (median of RUNS)
 */
const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST = process.env.DIST;
const RUNS = 3;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.onnx': 'application/octet-stream' };
function serve() {
  const root = path.resolve(DIST);
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}` })));
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
let win;
const js = (code) => win.webContents.executeJavaScript(code);
async function waitFor(code, what, timeout = 90000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { try { if (await js(code)) return; } catch { /* loading */ } await sleep(100); }
  throw new Error(`attendu : ${what}`);
}
const clickText = (label) => js(`(() => {
  const want = ${JSON.stringify(label)}.toLowerCase();
  const b = [...document.querySelectorAll('nav button, button')].find(b => b.getBoundingClientRect().width > 0
    && ((b.innerText || '').split('\\n').map(s => s.trim().toLowerCase()).includes(want) || (b.getAttribute('aria-label') || '').toLowerCase() === want));
  if (!b) return false; b.click(); return true; })()`);

async function openWindow(url) {
  const w = new BrowserWindow({ show: false, width: 412, height: 915, webPreferences: { partition: `perf-${Date.now()}-${Math.random()}`, backgroundThrottling: false, offscreen: true } });
  win?.destroy();
  win = w;
  const t0 = Date.now();
  await win.loadURL(url);
  await waitFor(`!!document.querySelector('nav') || /continuer sans le scanner|passer/i.test(document.body.innerText)`, 'l’appli démarrée');
  const startupMs = Date.now() - t0;
  for (const label of ['Continuer sans le scanner', 'Passer']) { if (await clickText(label)) await sleep(400); }
  await waitFor(`!!document.querySelector('.tabbar')`, 'la barre d’onglets');
  await sleep(1500);
  return startupMs;
}

/** Click, then wait for the DOM to be quiet 150 ms; returns the time of the last change. */
const openMs = (label) => js(`(async () => {
  const t0 = performance.now(); let last = t0;
  let mo;
  mo = new MutationObserver((ms) => { if (ms.some(m => m.type !== "attributes" || !m.attributeName.startsWith("data-rb-"))) last = performance.now(); }); mo.observe(document.body, { subtree: true, childList: true, attributes: true });
  const want = ${JSON.stringify(label)}.toLowerCase();
  const b = [...document.querySelectorAll('nav button')].find(b => (b.innerText || '').toLowerCase().includes(want) || (b.getAttribute('aria-label') || '').toLowerCase() === want);
  if (!b) { mo.disconnect(); return -1; }
  b.click();
  while (performance.now() - last < 150 && performance.now() - t0 < 15000) await new Promise(r => setTimeout(r, 25));
  mo.disconnect();
  return Math.round(last - t0);
})()`);

const scrollStats = () => js(`(async () => {
  const cand = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 200 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
  const el = cand.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  if (!el) return null;
  el.scrollTop = 0; await new Promise(r => setTimeout(r, 300));
  const dts = []; let prev = performance.now(); const t0 = prev;
  await new Promise(done => {
    const step = (now) => {
      dts.push(now - prev); prev = now;
      el.scrollTop += el.clientHeight * 0.4;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2 || now - t0 > 20000) return done();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  dts.shift();
  const s = [...dts].sort((a, b) => a - b);
  return { frames: dts.length, avg: dts.reduce((a, b) => a + b, 0) / dts.length, p95: s[Math.floor(s.length * 0.95)], height: el.scrollHeight };
})()`);

app.whenReady().then(async () => {
  const { server, url } = await serve();
  const startup = [], open = [], p95 = [], avg = [];
  let height = 0;
  try {
    for (let i = 0; i < RUNS; i++) {
      startup.push(await openWindow(url));
      await openMs('Cartes'); await sleep(800);
      await waitFor(`document.querySelector('nav button[aria-current=page]')?.innerText.toLowerCase().includes('cartes')`, 'l’onglet Cartes', 20000);
      await sleep(1500);
      const s = await scrollStats();
      if (!s) throw new Error('liste Cartes non défilante');
      p95.push(s.p95); avg.push(s.avg); height = s.height;
      await sleep(300);
      open.push(await openMs('Collection'));
    }
    const out = { date: new Date().toISOString().slice(0, 10), startupMs: Math.round(median(startup)), collectionOpenMs: Math.round(median(open)),
      scrollAvgMs: +median(avg).toFixed(1), scrollP95Ms: +median(p95).toFixed(1), listHeightPx: height };
    fs.writeFileSync(process.env.RESULT, JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out));
    server.close(); app.exit(0);
  } catch (err) { console.error(err.message); server.close(); app.exit(1); }
});
