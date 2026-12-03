/**
 * Screen tests (lot 11.3): three journeys through the real app, built
 * (`dist/`), in an Electron window the size of a phone, with an empty
 * profile each time. Run by scripts/e2e.mjs (npm run test:e2e):
 *   1. scan a test photo → « Ajouter à la collection » → find the card in the collection;
 *   2. create a deck without a Legend → see the error;
 *   3. back up → change something → restore → the change is gone;
 *   4. switch universe (Jeux pill, Ctrl+J): the Arena shell appears, then Collection again.
 * Env: DIST (built app), IMAGE (test photo), CARD (its French name), OUT (screenshots on failure).
 */
const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST = process.env.DIST;
const OUT = process.env.OUT;
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.onnx': 'application/octet-stream',
};

/** The built app, served on 127.0.0.1 only (a random free port). */
function serve() {
  const root = path.resolve(DIST);
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let win;
const js = (code) => win.webContents.executeJavaScript(code);

/** Waits until `code` (a JS expression) is truthy in the page. */
async function waitFor(code, what, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await js(code)) return; } catch { /* page loading */ }
    await sleep(150);
  }
  const excerpt = await js(`(document.body && document.body.innerText || '').replace(/\\n+/g, ' | ').slice(0, 400)`).catch(() => '');
  throw new Error(`attendu en ${timeout / 1000} s : ${what} — page : ${String(excerpt).slice(0, 300)}`);
}
// insensible à la casse et aux accents (capitales via text-transform, É précomposé ou non…)
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const textIs = (t) => `(() => { const fold = (s) => s.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(); return !!document.body && fold(document.body.innerText).includes(${JSON.stringify(fold(t))}); })()`;
const waitText = (t, timeout) => waitFor(textIs(t), `le texte « ${t} »`, timeout);
const hasText = (t) => js(textIs(t));

/** Clicks the visible button (or tab, link) whose text or label contains `t`; `last` picks the last one (a dialog's). */
async function click(t, { last = false, exact = false } = {}) {
  const code = `(() => {
    const t = ${JSON.stringify(t)};
    const ok = (s) => ${exact} ? s === t : s.includes(t);
    const all = [...document.querySelectorAll('button, [role=tab], a')].filter(b => {
      const r = b.getBoundingClientRect();
      const s = (b.innerText || '').trim() || b.getAttribute('aria-label') || '';
      return r.width > 0 && r.height > 0 && !b.disabled && (ok(s) || ok(b.getAttribute('aria-label') || ''));
    });
    const b = ${last} ? all[all.length - 1] : all[0];
    if (!b) return false;
    b.click();
    return true;
  })()`;
  await waitFor(code, `un bouton « ${t} »`);
  await sleep(250);
}
/** A tab of the bottom bar (its text may carry a badge, « 1 Collection » ; the center
 *  button carries only an aria-label). */
async function tab(label) {
  // insensible à la casse : la tabbar Jeux est en capitales (text-transform) et innerText reflète la casse rendue
  const code = `(() => {
    const want = ${JSON.stringify(label)}.toLowerCase();
    const b = [...document.querySelectorAll('nav button')].find(b => b.getBoundingClientRect().width > 0
      && ((b.innerText || '').split('\\n').map(s => s.trim().toLowerCase()).includes(want)
        || (b.getAttribute('aria-label') || '').toLowerCase() === want));
    if (!b) return false;
    if (b.getAttribute('aria-current') === 'page') return true; // déjà actif : ne pas re-déclencher (ex. Scanner → handleSnapScan)
    b.click();
    return true;
  })()`;
  await waitFor(code, `l’onglet « ${label} »`);
  await sleep(300);
}

/** The Volet overlay is done (its container is hidden again). */
const voletFini = (t = 45000) => waitFor(`(document.querySelector('[data-volet]') || document.querySelector('div[aria-hidden="true"]'))?.style.display === 'none'`, 'le Volet terminé', t);

/** Puts a file in a file input, like the system file picker would (DevTools protocol). */
async function setFile(selector, file) {
  const dbg = win.webContents.debugger;
  if (!dbg.isAttached()) dbg.attach('1.3');
  const { root } = await dbg.sendCommand('DOM.getDocument', { depth: 1 });
  const { nodeId } = await dbg.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error(`champ de fichier introuvable : ${selector}`);
  await dbg.sendCommand('DOM.setFileInputFiles', { nodeId, files: [path.resolve(file)] });
}

async function shot(name) {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${name}.png`), (await win.webContents.capturePage()).toPNG());
}

// ─── The journeys ────────────────────────────────────────────────────────
async function start(url) {
  await win.loadURL(url);
  await waitFor(`!!document.querySelector('nav') || ${textIs('Passer')} || ${textIs('Continuer sans le scanner')}`, 'l’appli démarrée', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true }); // no camera in the test window
  if (await hasText('Passer')) await click('Passer', { exact: true }); // first launch
  await sleep(400);
}

async function scanAndFind() {
  await tab('Scanner');
  // sans caméra dans la fenêtre de test, le mode caméra propose « Importer des photos » → mode galerie
  if (!(await js(`!!document.querySelector('input[type=file]:not([capture])')`))) await click('Importer des photos');
  await waitFor(`!!document.querySelector('input[type=file]:not([capture])')`, 'le champ photo (mode galerie)');
  await setFile('input[type=file]:not([capture])', process.env.IMAGE);
  await waitText('Résultats (1)', 120000); // detector + catalogue (first scan: models load)
  await waitText(process.env.CARD, 30000);
  await click('Ajouter à la collection'); // a photo's card goes straight to the collection
  await waitText(`+ ${process.env.CARD}`); // the confirmation message
  await tab('Collection');
  await waitText('1 carte', 20000); // hero du Trésor (refonte mobile)
  const found = await js(`[...document.querySelectorAll('img')].some(i => (i.alt || '').includes(${JSON.stringify(process.env.CARD)}) || (i.closest('[title]')?.title || '').includes(${JSON.stringify(process.env.CARD)}))`)
    || await hasText(process.env.CARD);
  if (!found) throw new Error(`« ${process.env.CARD} » absente de la collection`);
}

async function invalidDeck() {
  // « Decks » vit côté Jeux (PLAN-mobile-univers.md § 1) : y aller par la pilule du haut si besoin
  if (await js(`document.documentElement.dataset.universe`) !== 'jeux') {
    await waitFor(`!!document.querySelector('.utop-jeux')`, 'la pilule JEUX');
    await js(`document.querySelector('.utop-jeux').click()`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'univers jeux (pilule JEUX)');
    await voletFini();
  }
  await tab('Decks');
  await click('Nouveau deck');
  await waitText('problème');
  if (!(await hasText('Choisissez une Légende.'))) await click('Détails', { exact: true });
  await waitText('Choisissez une Légende.');
  await click('Retour');
}

async function backupRestore() {
  // the decks shown on screen (the other tabs stay mounted, hidden)
  const decks = () => js(`[...document.querySelectorAll('button p')].filter(p => p.getBoundingClientRect().width > 0 && /^Deck \\d+$/.test(p.innerText.trim())).map(p => p.innerText.trim()).sort().join(',')`);
  const decksBecome = async (want, what) => {
    let got = '';
    for (let i = 0; i < 80 && (got = await decks()) !== want; i++) await sleep(250);
    if (got !== want) throw new Error(`${what} : ${got || 'aucun'} (attendu ${want})`);
  };
  await tab('Decks');
  await waitText('Deck 1');
  const before = await decks();
  await tab('Plus');
  await click('Réglages');
  await click('Sauvegardes');
  await click('Sauvegarder maintenant');
  await waitFor(`[...document.querySelectorAll('button')].some(b => b.innerText.includes('Restaurer'))`, 'la sauvegarde dans la liste');
  // a change after the backup: a second deck
  await tab('Decks');
  await click('Nouveau deck');
  await click('Retour');
  await decksBecome(`${before},Deck 2`, 'decks avant restauration');
  await tab('Plus');
  await click('Réglages');
  await click('Sauvegardes');
  await click('Restaurer', { exact: true });
  await waitFor(`!!document.querySelector('[role=dialog], [role=alertdialog]')`, 'la demande de confirmation');
  await click('Restaurer', { exact: true, last: true });
  await sleep(1500);
  await tab('Decks');
  await decksBecome(before, 'decks après restauration');
}

// Bascule d'univers, téléphone (PLAN-jeux-arene.md + PLAN-mobile-univers.md § 1) :
// pilule « JEUX » de la barre du haut → Volet → barre Jeux (QG · Decks · Table · Matchs · Plus)
// + QG, puis pilule « COLLECTION » de la barre Arène.
async function universeSwitch() {
  // partir de Collection (la pilule JEUX n'existe que dans la barre Collection)
  if (await js(`document.documentElement.dataset.universe`) === 'jeux') {
    await waitFor(`!!document.querySelector('.utop-col')`, 'la pilule COLLECTION');
    await js(`document.querySelector('.utop-col').click()`);
    await waitFor(`document.documentElement.dataset.universe === 'collection'`, 'retour à collection en préalable');
    await voletFini();
  }
  await waitFor(`!!document.querySelector('.utop-jeux')`, 'la pilule JEUX de la barre du haut');
  await js(`document.querySelector('.utop-jeux').click()`);
  await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'data-universe="jeux" après la pilule JEUX');
  await voletFini();
  await waitFor(`[...document.querySelectorAll('.tabbar button')].some(b => (b.getAttribute('aria-label') || '').toLowerCase() === 'table')`, 'l’onglet Table (centre) de la barre Jeux');
  await waitFor(`[...document.querySelectorAll('.tabbar button')].some(b => (b.innerText || '').toLowerCase().includes('plus') || (b.getAttribute('aria-label') || '').toLowerCase() === 'plus')`, 'l’onglet Plus de la barre Jeux');
  await tab('QG'); // la bascule rouvre sur le dernier onglet vu côté Jeux : ramener le QG
  await waitFor(`!!document.querySelector('.a-main')`, 'le QG (blocs Arène)');
  await waitFor(`!!document.querySelector('.utop-col')`, 'la pilule COLLECTION de la barre Arène');
  await js(`document.querySelector('.utop-col').click()`);
  await waitFor(`document.documentElement.dataset.universe === 'collection'`, 'retour à collection par la pilule');
  await voletFini();
  await waitFor(`!!document.querySelector('.utop-jeux')`, 'la pilule JEUX est de retour côté Collection');
}

// Écran d'ouverture « Le Seuil », téléphone (PLAN-mobile-univers.md § 2) : après un
// rechargement avec au moins une carte, l'écran s'affiche (coupe horizontale) ;
// toucher le bas ouvre Jeux ; la case « ouvrir sur mon dernier univers » saute l'écran
// au lancement suivant.
async function seuilOpen() {
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav') || ${textIs('Continuer sans le scanner')}`, 'l’appli rechargée', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  await waitFor(`!!document.querySelector('.thx .su')`, 'l’écran de seuil mobile (.su)');
  await waitText('Dernière fois');
  await waitFor(`!!document.querySelector('.su .deckc')`, 'la pastille « deck affiché »');
  // toucher le bas (Jeux) → univers jeux, puis l'écran se démonte
  await js(`document.querySelector('.su .zj').click()`);
  await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'data-universe="jeux" après le seuil');
  await waitFor(`!document.querySelector('.thx')`, 'le seuil démonté');
  // au lancement suivant l'écran réapparaît : on coche la case et on choisit Collection
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav') || ${textIs('Continuer sans le scanner')}`, 'l’appli rechargée (2)', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  await waitFor(`!!document.querySelector('.thx .su')`, 'le seuil réapparaît');
  await js(`document.querySelector('.su .rem input').click()`);
  await sleep(150);
  await js(`document.querySelector('.su .zc').click()`);
  await waitFor(`document.documentElement.dataset.universe === 'collection'`, 'collection après le seuil (case cochée)');
  await waitFor(`!document.querySelector('.thx')`, 'le seuil démonté (2)');
  // lancement suivant : plus d'écran de seuil
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav') || ${textIs('Continuer sans le scanner')}`, 'l’appli rechargée (3)', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  await sleep(1200);
  if (await js(`!!document.querySelector('.thx')`)) throw new Error('le seuil est encore affiché après la case cochée');
  await shot('seuil-skip-ok');
}

// Même bascule côté PC : fenêtre large (≥ 1024 px → interface PC), bouton « JEUX »
// de la barre du haut Collection, barre Arène, Ctrl+J aller-retour.
async function universeSwitchPc() {
  await win.setSize(1440, 900);
  await sleep(400);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav') || ${textIs('Continuer sans le scanner')}`, 'l’appli PC démarrée', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  if (await hasText('Passer')) await click('Passer', { exact: true });
  // Écran de seuil PC (au moins une carte scannée, case non cochée) : flèche → Jeux
  if (await js(`!!document.querySelector('.thx .s1')`)) {
    await shot('seuil-pc');
    await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'jeux après la flèche → du seuil PC');
    await waitFor(`!document.querySelector('.thx')`, 'le seuil PC démonté');
  }
  // l'univers est persisté : si l'app rouvre sur « jeux », Ctrl+J ramène à Collection d'abord
  if (await js(`document.documentElement.dataset.universe`) === 'jeux') {
    await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', ctrlKey: true, bubbles: true, cancelable: true }))`);
    await waitFor(`document.documentElement.dataset.universe === 'collection'`, 'Ctrl+J ramène à Collection au démarrage');
    await voletFini();
  }
  await waitFor(`!!document.querySelector('.jeux-btn')`, 'le bouton JEUX de la barre du haut');
  await js(`document.querySelector('.jeux-btn').click()`);
  await waitFor(`document.documentElement.dataset.universe === 'jeux' && !!document.querySelector('.arena .a-top')`, 'la coquille Arène (bouton JEUX)');
  await waitFor(`[...document.querySelectorAll('.a-tabs a')].map(a => a.innerText.trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')).join(',') === 'QG,DECKS,MATCHS,TOURNOIS,META,ACTUS,CODEX,CERCLE'`, 'les 8 onglets Arène (PLAN-jeux-pages.md § 1)');
  await waitFor(`!!document.querySelector('.a-ticker') || !!document.querySelector('.a-main')`, 'bandeau ou QG Arène');
  await voletFini();
  await shot('arene-pc');
  await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', ctrlKey: true, bubbles: true, cancelable: true }))`);
  await waitFor(`document.documentElement.dataset.universe === 'collection' && !document.querySelector('.arena') && !!document.querySelector('.jeux-btn')`, 'retour à la Collection par Ctrl+J');
  await voletFini();
  await shot('collection-pc');
}

/** PLAN-jeux-pages.md § 9 (e2e) : chaque onglet Jeux PC s'ouvre (maquette arene-pages.html). */
async function pagesJeuxPc() {
  await win.setSize(1440, 900);
  await sleep(400);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav') || ${textIs('Continuer sans le scanner')}`, 'l’appli PC démarrée', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  if (await hasText('Passer')) await click('Passer', { exact: true });
  if (await js(`!!document.querySelector('.thx .s1')`)) {
    await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'jeux après la flèche → du seuil PC');
  }
  if (await js(`document.documentElement.dataset.universe`) !== 'jeux') {
    await waitFor(`!!document.querySelector('.jeux-btn')`, 'le bouton JEUX');
    await js(`document.querySelector('.jeux-btn').click()`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux' && !!document.querySelector('.arena .a-top')`, 'la coquille Arène');
  }
  await voletFini();
  const pages = [
    ['TOURNOIS', '.jp-tour', 'Organiser'],
    ['META', '.jp-meta', 'Mon Cercle'],
    ['ACTUS', '.jp-actus', 'SOURCES'],
    ['CODEX', '.jp-codex', 'ARBITRAGE EXPRESS'],
    ['CERCLE', '.jp-cercle', 'TON SCEAU'],
  ];
  for (const [label, sel, txt] of pages) {
    await js(`[...document.querySelectorAll('.a-tabs a')].find(a => a.textContent.trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '') === '${label}')?.click()`);
    await waitFor(`!!document.querySelector('${sel}')`, `la page ${label} (${sel})`);
    await waitText(txt, 8000);
    await shot(`jeux-pc-${label.toLowerCase()}`);
    if (label === 'TOURNOIS') {
      // sous-onglet « Salle » : volet rejoindre (QR / code + adresse) — l'hébergement
      // par le serveur local est couvert par tests/salle.test.cjs (routes HTTP)
      await js(`[...document.querySelectorAll('.jp-tabs button')].find(b => b.textContent.trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '') === 'SALLE')?.click()`);
      await waitText('SALLE DE TOURNOI', 8000); // volet Salle
      await waitText('Scanner le QR', 8000); // champs code/adresse + boutons rejoindre/scanner
      await waitFor(`!!document.querySelector('.jp-tour input[aria-label]')`, 'les champs code/adresse de la salle');
      await shot('jeux-pc-salle');
      await js(`[...document.querySelectorAll('.jp-tabs button')].find(b => b.textContent.trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '') === 'ORGANISER')?.click()`);
      await waitFor(`[...document.querySelectorAll('.jp-h')].some(h => h.textContent.includes('NOUVELLE SOIRÉE')) || !!document.querySelector('.jp-tour .jp-tabs')`, 'retour à Organiser');
    }
  }
}

/** PLAN-jeux-pages.md § 9 (e2e) : téléphone, les 5 pages s’ouvrent depuis « Plus » côté Jeux. */
async function pagesJeuxMobile() {
  await win.setSize(412, 915);
  await sleep(400);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar') || ${textIs('Continuer sans le scanner')}`, 'l’appli téléphone démarrée', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  if (await hasText('Passer')) await click('Passer', { exact: true });
  if (await js(`!!document.querySelector('.su')`)) {
    await js(`document.querySelector('.su .go-j, .su [data-go="j"], .su button:last-child')?.click()`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'jeux après le seuil mobile');
  }
  if (await js(`document.documentElement.dataset.universe`) !== 'jeux') {
    await waitFor(`!!document.querySelector('.utop-jeux')`, 'la pilule JEUX');
    await js(`document.querySelector('.utop-jeux').click()`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'univers jeux (pilule JEUX)');
  }
  await voletFini();
  await tab('Plus');
  await waitFor(`!!document.querySelector('.tabbar button.on')`, 'Plus actif');
  const pages = [
    ['Méta', 'Pas encore de méta', 'monde'],
    ['Tournois', 'NOUVELLE SOIRÉE', 'nouvelle-soiree'],
    ['Cercle', 'TON SCEAU', 'sceau'],
    ['Actus', 'ARTICLES FR', 'actus'],
    ['Codex', 'ARBITRAGE EXPRESS', 'arbitrage'],
  ];
  for (const [label, txt, shotName] of pages) {
    await click(label);
    await waitFor(`!!document.querySelector('.jp.cols')`, `la page ${label} en colonne (.jp.cols)`);
    await waitText(txt, 8000);
    await shot(`jeux-mobile-${shotName}`);
    await click('Retour', { exact: true }); // aria-label du bouton retour de MoreTab
    await waitFor(`!document.querySelector('.jp.cols')`, `retour de la page ${label}`);
  }
}

// ONLY=" bout de titre " ne lance que les parcours correspondants (debug).
const JOURNEYS = [
  ['Scanner une photo, valider, retrouver la carte', scanAndFind],
  ['Créer un deck invalide, voir l’erreur', invalidDeck],
  ['Sauvegarder, modifier, restaurer', backupRestore],
  ['Basculer d’univers (pilule JEUX, pilule COLLECTION)', universeSwitch],
  ['Écran d’ouverture « Le Seuil » (toucher, case mémorisée)', seuilOpen],
  ['Basculer d’univers PC (bouton JEUX, Ctrl+J)', universeSwitchPc],
  ['Pages Jeux PC : chaque onglet s’ouvre (tournois, méta, actus, codex, cercle)', pagesJeuxPc],
  ['Pages Jeux téléphone : les 5 pages depuis « Plus » côté Jeux', pagesJeuxMobile],
].filter(([name]) => !process.env.ONLY || name.includes(process.env.ONLY));

app.whenReady().then(async () => {
  const { server, url } = await serve();
  win = new BrowserWindow({ show: false, width: 412, height: 915, webPreferences: { partition: `e2e-${Date.now()}`, backgroundThrottling: false } });
  win.webContents.on('console-message', (e) => { if (e.level === 'error') console.error('   [page]', String(e.message).slice(0, 200)); });
  let failed = 0;
  try {
    await start(url);
    for (const [name, run] of JOURNEYS) {
      const t = Date.now();
      try {
        await run();
        console.log(`✔ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
      } catch (err) {
        failed++;
        console.log(`✖ ${name} — ${err.message}`);
        await shot(name.replace(/[^a-zA-Z]+/g, '-'));
      }
    }
  } catch (err) {
    failed = JOURNEYS.length;
    console.log(`✖ démarrage — ${err.message}`);
    await shot('demarrage');
  }
  console.log(failed ? `${failed} parcours en échec sur ${JOURNEYS.length}` : `${JOURNEYS.length} parcours réussis`);
  server.close();
  app.exit(failed ? 1 : 0);
});
