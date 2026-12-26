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
    const harness = p.startsWith('/__rescue__/');
    const servedRoot = harness ? path.join(__dirname,'../../test-results/ux-plan/rescue-app') : root;
    let file = path.join(servedRoot, harness ? p.slice('/__rescue__/'.length) : p);
    if (!file.startsWith(servedRoot)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let win;
let expectRescue = false;
const js = (code) => win.webContents.executeJavaScript(code);

/** Waits until `code` (a JS expression) is truthy in the page. */
async function waitFor(code, what, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const rescue = await js(`(() => {const s=[...document.querySelectorAll('[role=alert]')].find(e=>e.innerText.includes('Détail technique'));return s?s.innerText+' · '+(s.querySelector('details')?.textContent||''):null;})()`).catch(()=>null);
    if (rescue && !expectRescue) throw new Error(`Secours pendant « ${what} » : ${rescue}`);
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
    const ok = (s) => ${exact} ? s.toLowerCase() === t.toLowerCase() : s.toLowerCase().includes(t.toLowerCase());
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
/** Un vrai clic de souris au centre de l'élément (pointerdown compris). */
async function realClick(selector) {
  await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, `l’élément ${selector}`);
  const p = await js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()`);
  for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, ...p, button: 'left', clickCount: 1 });
}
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
  if (name.startsWith('jeux-') || name.startsWith('qg-')) await waitFor(`!document.querySelector('.forge')`, 'écran de démarrage fermé', 90000);
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  if (!name.startsWith('diagnostic-') && !name.startsWith('choix-style') && name !== 'secours-mobile') await waitFor(`!document.querySelector('.psc-veil')`, 'capture sans dialogue de style');
  await js(`Promise.race([new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))), new Promise(resolve => setTimeout(resolve, 750))])`);
  await sleep(350);
  fs.writeFileSync(path.join(OUT, `${name}.png`), (await win.webContents.capturePage()).toPNG());
}

/** Bascule le style de jeu : sélecteur du téléphone (.utop-style) ou menu du logo de la barre Arène PC. */
async function switchStyle(style) {
  const compet = style === 'compet';
  await waitFor(`!!document.querySelector('.utop-style, .a-emb')`, 'le sélecteur de style');
  if (await js(`!!document.querySelector('.utop-style')`)) {
    await js(`document.querySelector('.utop-style button:${compet ? 'last' : 'first'}-child').click()`);
  } else {
    await js(`document.querySelector('.a-emb').click()`);
    await waitFor(`!!document.querySelector('.a-menu [role=menuitem]')`, 'le menu de la barre Arène');
    await js(`[...document.querySelectorAll('.a-menu [role=menuitem]')].find(b => b.innerText.toLowerCase().includes(${JSON.stringify(compet ? 'passer en compétition' : 'passer en entre amis')})).click()`);
  }
  await waitFor(`localStorage.getItem('rf_play_style') === ${JSON.stringify(style)}`, 'style appliqué');
}
async function chooseStyle(style = 'amis') {
  if (await hasText('Passer')) await click('Passer', {exact:true});
  if (await js(`document.documentElement.dataset.universe === 'jeux' && !['amis','compet'].includes(localStorage.getItem('rf_play_style'))`)) {
    await waitFor(`!!document.querySelector('.psc-veil')`, 'dialogue de premier style présenté');
  }
  if (await js(`!!document.querySelector('.psc-veil')`)) {
    await click(style === 'compet' ? 'Compétition' : 'Entre amis');
    await click('C’est parti');
  }
  await waitFor(`!document.querySelector('.psc-veil')`, 'dialogue de style fermé');
  // sans dialogue (style par défaut « amis »), le sélecteur de la barre Arène bascule
  if (await js(`localStorage.getItem('rf_play_style') !== ${JSON.stringify(style)}`)) {
    await switchStyle(style);
  }
}
async function enterGames() {
  if (await js(`document.documentElement.dataset.universe !== 'jeux'`)) {
    await js(`document.querySelector('.utop-jeux, .jeux-btn')?.click()`);
    await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'entrée dans Jeux');
  }
  await voletFini();
  await chooseStyle();
}
async function pageContent(selector, text) {
  await waitFor(`(() => {
    if (document.querySelector('.psc-veil')) return false;
    return [...document.querySelectorAll(${JSON.stringify(selector)})].some(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && el.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())});
    });
  })()`, `contenu visible ${selector} : ${text}`, 12000);
}
// Raw IndexedDB access is confined to the ephemeral browser partition.
async function records(store, values) {
  return js(`(async () => {
    const db = await new Promise((resolve,reject) => {const r=indexedDB.open('riftbound-collection');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    try {
      const tx=db.transaction(${JSON.stringify(store)}, ${JSON.stringify(values ? 'readwrite' : 'readonly')});
      const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
      const st=tx.objectStore(${JSON.stringify(store)});
      ${values ? 'for(const v of '+JSON.stringify(values)+') st.put(v); await done; return null;' : 'const rows=await new Promise((resolve,reject)=>{const r=st.getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}); await done; return rows.filter(r=>!r.deleted);'}
    } finally {db.close();}
  })()`);
}


/**
 * L12 — fil complet : scanner une photo → la valeur de la collection apparaît → un échange (enregistré dans
 * « trades », comme l'écran Échange le fait) → un deck construit avec cette carte. Écrit pour `npm run test:e2e`
 * (non lancé à l'écriture : demande un build `dist/`). L'échange est inscrit en base : le formulaire Échange
 * dépend d'un sélecteur de cartes trop mobile pour être piloté de façon stable.
 */
async function scanValueTradeDeck() {
  await scanAndFind();
  await tab('Valeur');
  await waitFor(`!!document.querySelector('.mh') && /[0-9]/.test(document.body.innerText)`, 'l’onglet Valeur affiché');
  const copies = await records('copies');
  const cardId = copies.find(c => !c.deleted)?.cardId;
  if (!cardId) throw new Error('aucune copie après le scan');
  const now = Date.now();
  await records('people', [{ id: 'e2e-person', name: 'Ami E2E', createdAt: now, updatedAt: now, deleted: false, dirty: 1 }]);
  await records('trades', [{ id: 'e2e-trade', personId: 'e2e-person', date: now, applied: false, note: 'E2E', given: [{ cardId, quantity: 1 }], received: [], createdAt: now, updatedAt: now, deleted: false, dirty: 1 }]);
  await records('decks', [{ id: 'e2e-deck', name: 'Deck E2E', legendId: null, championId: null, format: 'standard', cards: [{ cardId, quantity: 1, zone: 'main' }], createdAt: now, updatedAt: now, deleted: false, dirty: 1 }]);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar')`, 'profil rechargé', 90000);
  const trades = await records('trades');
  if (!trades.some(t => t.id === 'e2e-trade' && t.given.some(g => g.cardId === cardId))) throw new Error('échange absent de la base');
  await enterGames();
  await tab('Decks');
  await waitText('Deck E2E');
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
  await chooseStyle();
  await tab('Decks');
  await click('Nouveau deck');
  await waitText('problème');
  if (!(await hasText('Choisis une Légende.'))) await click('Détails', { exact: true });
  await waitText('Choisis une Légende.');
  await click('Retour');
}

async function backupRestore() {
  await win.setSize(412, 915);
  await enterGames();
  const fixture = {id:'ux-backup-deck',name:'UX sauvegarde',legendId:null,championId:null,format:'standard',cards:[{cardId:'ogn-066-298',quantity:1,zone:'main'}],createdAt:Date.now(),updatedAt:Date.now(),deleted:false,dirty:1};
  const copy = {id:'ux-backup-copy',cardId:'ogn-066-298',language:'French',foil:false,condition:'NM',createdAt:Date.now(),updatedAt:Date.now(),deleted:false,dirty:1};
  await records('decks', [fixture]);
  await records('copies', [copy]);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar')`, 'profil sauvegarde rechargé', 90000);
  await enterGames();
  await tab('Decks');
  await waitText('UX sauvegarde');
  const before = await records('decks');
  const copiesBefore = await records('copies');
  await tab('Plus');
  await click('Réglages');
  await click('Sauvegardes');
  await click('Sauvegarder maintenant');
  await waitFor(`[...document.querySelectorAll('button')].some(b => b.innerText.includes('Restaurer'))`, 'la sauvegarde dans la liste');
  await records('decks', [{...fixture,id:'ux-second-deck',name:'UX après sauvegarde'}, {...fixture,cards:[{cardId:'ogn-066-298',quantity:3,zone:'main'}]}]);
  await records('copies', [{...copy,id:'ux-second-copy'}]);
  await tab('Plus');
  await click('Réglages');
  await click('Sauvegardes');
  await click('Restaurer', { exact: true });
  await waitFor(`!!document.querySelector('[role=dialog], [role=alertdialog]')`, 'la demande de confirmation');
  await click('Restaurer', { exact: true, last: true });
  await sleep(1500);
  await tab('Decks');
  const restored = await records('decks');
  const logical = rows => rows.map(({id,name,legendId,championId,cards})=>({id,name,legendId,championId,cards})).sort((a,b)=>a.id.localeCompare(b.id));
  if (JSON.stringify(logical(restored)) !== JSON.stringify(logical(before))) throw new Error('IDs ou composition des decks différents après restauration');
  const copies = await records('copies');
  const copyState = rows => rows.map(({id,cardId,boxId,deckId,language,foil,condition})=>({id,cardId,boxId,deckId,language,foil,condition})).sort((a,b)=>a.id.localeCompare(b.id));
  if (JSON.stringify(copyState(copies)) !== JSON.stringify(copyState(copiesBefore))) throw new Error('Collection différente après restauration');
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
  await chooseStyle('compet');
  await waitFor(`[...document.querySelectorAll('.tabbar button')].some(b => (b.getAttribute('aria-label') || '').toLowerCase() === 'table' || (b.getAttribute('aria-label') || '').toLowerCase() === 'jouer')`, 'l’onglet Table (centre) de la barre Jeux');
  await waitFor(`[...document.querySelectorAll('.tabbar button')].some(b => (b.innerText || '').toLowerCase().includes('plus') || (b.getAttribute('aria-label') || '').toLowerCase() === 'plus')`, 'l’onglet Plus de la barre Jeux');
  await tab('Accueil'); // la bascule rouvre sur le dernier onglet vu côté Jeux : ramener le QG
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
  await records('copies', [{id:'seuil-copy',cardId:'ogn-066-298',language:'French',condition:'NM',deleted:false,updatedAt:Date.now()}]);
  await records('decks', [{id:'seuil-deck',name:'Deck seuil',legendId:null,championId:null,cards:[],deleted:false,updatedAt:Date.now()}]);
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
  await js(`localStorage.removeItem('rf_seuil_last')`); // l'écran n'apparaît qu'une fois par jour : simuler le lendemain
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
  if (await js(`!!document.querySelector('.psc-veil')`)) {
    await waitFor(`getComputedStyle(document.querySelector('.psc-veil')).position === 'fixed' && getComputedStyle(document.querySelector('.psc-options')).display === 'grid'`, 'styles du dialogue de choix');
    await sleep(500);
    await shot('choix-style-pc');
    await click('Compétition');
    await click('C’EST PARTI');
  }
  // le style peut être resté « amis » d'un parcours précédent : la barre attendue est celle de Compétition
  if (await js(`localStorage.getItem('rf_play_style') !== 'compet'`)) await switchStyle('compet');
  await waitFor(`[...document.querySelectorAll('.a-tabs a[data-page]')].map(a => a.dataset.page).sort().join() === 'actus,cercle,codex,decks,jouer,legendes,meta,qg' && !!document.querySelector('.a-tabs .a-more')`, 'les destinations Arène (5 onglets et 3 dans Plus)');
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
  await chooseStyle('compet');
  const pages = [
    ['TOURNOIS', '.jp-tour', 'Créer'],
    ['META', '.jp-meta', 'Mon Cercle'],
    ['ACTUS', '.jp-actus', 'SOURCES'],
    ['CODEX', '.jp-codex', 'ARBITRAGE EXPRESS'],
    ['CERCLE', '.cc-root', 'CLASSEMENT'],
  ];
  for (const [label, sel, txt] of pages) {
    // Tournois n’est plus dans la barre : sous-onglet du hub « Jouer »
    if (label === 'TOURNOIS') {
      await js(`document.querySelector('.a-tabs a[data-page="jouer"]').click()`);
      await click('Tournois', { exact: true });
    } else {
      await js(`(() => {
      const link = document.querySelector('.a-tabs a[data-page="${label.toLowerCase()}"]');
        if (!link?.getClientRects().length) document.querySelector('.a-more')?.click();
      })()`);
      // Actus : sous-onglet du hub Méta (plus dans « Plus » en Compétition)
      await js(`(document.querySelector('.a-tabs a[data-page="${label.toLowerCase()}"]') || [...document.querySelectorAll('.a-mainwrap button, .a-mainwrap a')].find(b => b.textContent.trim().toUpperCase() === '${label}'))?.click()`);
    }
    await waitFor(`!!document.querySelector('${sel}')`, `la page ${label} (${sel})`);
    await pageContent(sel, txt);
    await shot(`jeux-pc-${label.toLowerCase()}`);
    if (label === 'TOURNOIS') {
      // rejoindre une salle (QR / code + adresse) se fait à l’étape « 1 · Créer » — l'hébergement
      // par le serveur local est couvert par tests/salle.test.cjs (routes HTTP)
      await waitText('Rejoindre une soirée', 8000); // volet Salle
      await waitText('Scanner le QR', 8000); // champs code/adresse + boutons rejoindre/scanner
      await waitFor(`!!document.querySelector('.jp-tour input[aria-label]')`, 'les champs code/adresse de la salle');
      await shot('jeux-pc-salle');
      const step = (n) => js(`[...document.querySelectorAll('.jp-tabs button')].find(b => b.textContent.trim().startsWith('${n} ·')).click()`);
      await step(2);
      await waitText('Crée d', 8000); // sans soirée, « Joueurs » renvoie vers la création
      await step(1);
      await waitFor(`!!document.querySelector('.jp-tour .tf-form input[aria-label]')`, 'retour à Créer');
    }
  }
  await js(`document.querySelector('.a-tabs a[data-page="meta"]').click()`);
  await js(`[...document.querySelectorAll('.a-mainwrap button, .a-mainwrap a, .tabbar ~ * button, main button, [role=tab]')].find(b => /^m[ée]ta$/i.test(b.textContent.trim()))?.click()`);
  await click('Mon Cercle', { exact: true });
  await click('Enregistrer un match', { exact: true });
  await waitFor(`!!document.querySelector('.vs-res')`, 'Jouer ouvert par le bouton de la Méta vide');
  // L11 : un résultat se note en un clic depuis Jouer
  const before = (await records('matches')).length;
  await js(`document.querySelector('.a-tabs a[data-page="jouer"]').click()`);
  await click('Saisie', { exact: true });
  await waitFor(`!!document.querySelector('.vs-r-w')`, 'les boutons de résultat de Jouer');
  await js(`document.querySelector('.vs-r-w').click()`);
  await waitFor(`!!document.querySelector('.vs-recent li, .vs-t-w')`, 'le match dans les derniers matchs');
  const played = await records('matches');
  if (played.length !== before + 1 || !played.some(m => m.result === 'win')) throw new Error(`match non enregistré (${before} → ${played.length})`);
  await shot('jeux-pc-jouer-note');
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
  await chooseStyle('compet');
  // Barre Compétition : QG · Decks · Table · Jouer (matchs, tournois) · Méta (monde, légendes, actus) · Plus (Cercle, Codex)
  const hubs = [
    [['Méta'], 'MON CERCLE', 'monde'],
    [['Méta', 'Actus'], 'ARTICLES FR', 'actus'],
    [['Jouer', 'Tournois'], 'NOUVELLE SOIRÉE', 'nouvelle-soiree'],
  ];
  for (const [clicks, txt, shotName] of hubs) {
    for (const label of clicks) await click(label);
    await pageContent('.jp', txt);
    await shot(`jeux-mobile-${shotName}`);
  }
  await click('Méta');
  await js(`[...document.querySelectorAll('.a-mainwrap button, .a-mainwrap a, .tabbar ~ * button, main button, [role=tab]')].find(b => /^m[ée]ta$/i.test(b.textContent.trim()))?.click()`);
  await click('Mon Cercle');
  await click('Enregistrer un match', { exact: true });
  await waitFor(`!!document.querySelector('.vs-res')`, 'Jouer ouvert par le bouton de la Méta vide');
  await tab('Plus');
  await waitFor(`!!document.querySelector('.tabbar button.on')`, 'Plus actif');
  const pages = [
    ['Cercle', 'CLASSEMENT', 'sceau'],
    ['Règles', 'ARBITRAGE EXPRESS', 'arbitrage'], // le Codex s’appelle « Règles » dans « Plus »
  ];
  for (const [label, txt, shotName] of pages) {
    await click(label);
    await pageContent('.jp', txt);
    await shot(`jeux-mobile-${shotName}`);
    await click('Retour', { exact: true }); // aria-label du bouton retour de MoreTab
    await waitFor(`!document.querySelector('.cc-root') && ![...document.querySelectorAll('.jp-codex')].length`, `retour de la page ${label}`);
  }
}

/** Plan Jeux casu : premier choix, galerie, fiche Kai'Sa puis départ d'une liste. */
async function legendesEntreAmis() {
  await win.setSize(390, 844);
  await js(`localStorage.removeItem('rf_play_style'); localStorage.removeItem('rf_play_style_choice_seen');`);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar') || ${textIs('Continuer sans le scanner')}`, 'l’appli téléphone démarrée');
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  if (await hasText('Passer')) await click('Passer', { exact: true });
  if (await js(`document.documentElement.dataset.universe !== 'jeux'`)) {
    await waitFor(`!!document.querySelector('.utop-jeux')`, 'la pilule JEUX');
    await js(`document.querySelector('.utop-jeux').click()`);
  }
  await waitFor(`!!document.querySelector('[role=dialog]') && ${textIs('Comment tu joues')}`, 'choix du style Jeux');
  await shot('choix-style-initial');
  await click('Entre amis');
  await click('C’est parti');
  await waitFor(`!document.querySelector('.psc-veil')`, 'style Entre amis enregistré');
  await tab('Méta'); // Légendes est un sous-onglet du hub « Méta »
  await click('Légendes');
  await waitFor(`${textIs('Galerie des Légendes')} || ${textIs('Légendes')}`, 'galerie des Légendes');
  await waitFor(`(() => {
    const filters = document.querySelector('.lgx-filter');
    return !!filters && [...filters.querySelectorAll('button')].every(button =>
      button.getBoundingClientRect().bottom <= filters.getBoundingClientRect().bottom);
  })()`, 'filtres Légendes affichés sans découpe');
  await waitFor(`(() => [...document.querySelectorAll('.lgx-tile')].some(b => b.innerText.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().includes('kai')))()`, 'tuile Kai’Sa');
  await js(`[...document.querySelectorAll('.lgx-tile')].find(b => b.innerText.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().includes('kai'))?.click()`);
  await waitFor(`${textIs('Comment se joue le deck')} || ${textIs('Aucune liste de tournoi récente')}`, 'fiche Kai’Sa');
  await click('Analyse Deck', { exact: true });
  await waitFor(`document.querySelectorAll('.lgx-analysis-profile').length === 3 && [...document.querySelectorAll('.lgx-analysis-link')].every(a => a.protocol === 'https:')`, 'trois profils et leurs listes de tournoi');
  await waitFor(`[...document.querySelectorAll('.lgx-analysis-table th')].some(th => th.textContent === 'CC Jey')`, 'colonne de CC Jey');
  await waitFor(`(() => {
    const panel = document.querySelector('.lgx-content');
    const table = panel.querySelector('.lgx-analysis-table');
    return !!table && panel.scrollWidth <= panel.clientWidth + 1 && table.scrollWidth > table.clientWidth;
  })()`, 'défilement horizontal limité au tableau sur téléphone');
  const checkComparison = async () => {
    await js(`(() => {const el=document.querySelector('.lgx-analysis-table');el.scrollIntoView({block:'center'});el.scrollLeft=el.scrollWidth;el.scrollTop=70;})()`);
    await waitFor(`(() => {
      const t=document.querySelector('.lgx-analysis-table'),r=t.getBoundingClientRect();
      const rows=[...t.querySelectorAll('tbody tr')];
      const row=rows.find(row=>{const c=row.getBoundingClientRect();return c.top>=r.top+40 && c.bottom<=r.bottom;});
      if(!row)return false;
      const name=row.querySelector('th').getBoundingClientRect(),q=row.querySelector('td:last-child').getBoundingClientRect(),h=t.querySelector('thead th:last-child').getBoundingClientRect();
      return name.left>=r.left-1 && name.right<=q.left+1 && q.right<=r.right+1 && h.top>=r.top-1 && h.bottom<=r.bottom;
    })()`, 'nom, troisième quantité et en-tête visibles après défilement');
    await js(`(() => {const t=document.querySelector('.lgx-analysis-table'),r=t.getBoundingClientRect();const row=[...t.querySelectorAll('tbody tr')].find(row=>row.getBoundingClientRect().top>=r.top+40);row.querySelector('th button').click();})()`);
    await waitFor(`!!document.querySelector('[aria-label="Ajouter aux souhaits"], [aria-label="Retirer des souhaits"]')`, 'fiche de la carte comparée ouverte');
    await js(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
    await waitFor(`!document.querySelector('[aria-label="Ajouter aux souhaits"], [aria-label="Retirer des souhaits"]')`, 'retour au comparatif');
  };
  await checkComparison();
  await shot('comparatif-apres');
  const keyRows = await js(`document.querySelectorAll('.lgx-analysis-table tbody tr').length`);
  await click('Afficher toutes les cartes', { exact: true });
  await waitFor(`document.querySelectorAll('.lgx-analysis-table tbody tr').length > ${keyRows}`, 'tableau des trois listes principales complètes');
  await checkComparison();
  await shot('comparatif-complet-apres');
  await js(`[...document.querySelectorAll('.lgx-tabs button')].find(b => b.textContent === 'Decks')?.click()`);
  await waitFor(`!!document.querySelector('.lgx-content .lgx-panel h3') && ${textIs('Les decks')}`, 'onglet Decks de la fiche');
  if (await js(`[...document.querySelectorAll('.lgx-content button')].some(b => b.textContent.includes('Partir de ce deck'))`)) {
    const before = await records('decks');
    await click('Partir de ce deck');
    await waitText('créé dans Decks', 30000);
    await waitFor(`!document.querySelector('.lt-layer')`, 'fiche fermée et deck personnel ouvert');
    const after = await records('decks');
    if(after.length !== before.length+1) throw new Error('La copie doit créer exactement un deck');
    await waitFor(`!!document.querySelector('.tabbar button[aria-current=page]') && document.querySelector('.tabbar button[aria-current=page]').innerText.toLowerCase().includes('decks')`, 'éditeur personnel actif');
  } else {
    await click('Créer un deck avec elle');
    await waitFor(`(() => { const b=document.querySelector('.tabbar button[aria-current="page"]'); return !!b && (b.innerText||'').toLowerCase().includes('decks'); })()`, 'création d’un deck avec Kai’Sa', 30000);
  }
}

/** L7b — écrans refaits vus à 390 × 844 : rien ne sort de l'écran ; la Légende adverse est demandée et peut être passée. */
async function ecransTelephone() {
  await win.setSize(390, 844);
  // écran tactile : les cibles de 44 px sont réglées sous « pointer: coarse »
  if (!win.webContents.debugger.isAttached()) win.webContents.debugger.attach('1.3');
  await win.webContents.debugger.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const now = Date.now();
  await records('decks', [{ id: 'e2e-tel', name: 'Deck téléphone au nom franchement très long', legendId: null, championId: null, format: 'standard', cards: [{ cardId: 'ogn-066-298', quantity: 3, zone: 'main' }], createdAt: now, updatedAt: now, deleted: false, dirty: 1 }]);
  await records('copies', [{ id: 'e2e-copy', cardId: 'ogn-066-298', createdAt: now, updatedAt: now, deleted: false, dirty: 1 }]);
  await records('matches', [{ id: 'e2e-old', date: now - 1000, result: 'win', mode: '1v1', oppName: 'Léa', oppLegendId: 'ogn-247-298', games: [], createdAt: now, updatedAt: now, deleted: false, dirty: 1 }]);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar') || ${textIs('Continuer sans le scanner')}`, 'l’appli téléphone démarrée', 90000);
  if (await hasText('Continuer sans le scanner')) await click('Continuer sans le scanner', { exact: true });
  if (await hasText('Passer')) await click('Passer', { exact: true });
  // l'écran de seuil (une fois par jour) couvre l'appli : on entre côté Collection
  const seuil = async () => {
    await sleep(800);
    if (!(await js(`!!document.querySelector('.thx .su')`))) return;
    await js(`document.querySelector('.su .zc').click()`);
    await waitFor(`!document.querySelector('.thx')`, 'le seuil démonté');
  };
  await seuil();
  const problems = [];
  // Ce qui dépasse à droite ou à gauche sans être dans une zone qui défile ou rogne, et les textes coupés des boutons.
  const check = async (name) => {
    await sleep(900);
    await shot(name.startsWith('choix-style') ? name : `tel-${name}`);
    const bad = await js(`(() => {
      const out = [];
      const clipped = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true; } return false; };
      for (const el of document.querySelectorAll('button, a, h1, h2, h3, select, input, p')) {
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('[aria-hidden=true], .sr-only') || el.classList.contains('sr-only')) continue;
        const id = el.tagName + ' « ' + (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40) + ' »';
        if ((r.right > innerWidth + 1 || r.left < -1) && !clipped(el)) out.push('hors écran ' + id);
        else if (el.tagName === 'BUTTON' && !el.closest('.tabbar') && !el.matches('.utop-ic, .utop-jeux, .link') && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== 'ellipsis') out.push('texte à l’étroit ' + id + ' ' + el.scrollWidth + '>' + el.clientWidth);
      }
      // cibles tactiles : 44 px pour les boutons de l'écran du dessus
      const layer = [...document.querySelectorAll('[role=alertdialog], [role=dialog]')].pop() || document.body;
      for (const el of layer.querySelectorAll('button, select')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || el.closest('[aria-hidden=true]') || el.classList.contains('sr-only') || el.classList.contains('link')) continue; // .link : zone agrandie par ::after
        if (r.width < 43.5 || r.height < 43.5) out.push('petit ' + (el.innerText || el.getAttribute('aria-label') || el.className).trim().slice(0, 30) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
      }
      return [...new Set(out)].slice(0, 8);
    })()`);
    if (bad.length) problems.push(`${name} : ${bad.join(' ; ')}`);
  };
  const open = async (label, name, selector) => {
    await click(label);
    await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, `l’écran ${name}`);
    // le calque plein écran couvre vraiment l'écran (la page ne doit pas rester au-dessus)
    await waitFor(`(() => { const l = document.querySelector('.mm-layer'); if (!l) return true; const r = l.getBoundingClientRect(); return r.top <= 1 && r.height >= innerHeight - 1; })()`, `${name} en plein écran`);
    await check(name);
    await js(`(document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
    await waitFor(`!document.querySelector(${JSON.stringify(selector)})`, `fermeture de ${name}`);
  };
  await tab('Collection');
  await check('collection');
  const layer = '[role=dialog]';
  await open('Visiter', 'visite', layer);
  await open('Rétrospective', 'retrospective', layer);
  await open('Carte mystère', 'carte-mystere', layer);
  await open('Booster', 'boosters', layer);
  await tab('Scanner');
  await check('scanner');
  await tab('Collection');
  await js(`document.querySelector('.utop-jeux')?.click()`);
  await waitFor(`document.documentElement.dataset.universe === 'jeux'`, 'univers jeux');
  await voletFini();
  await waitFor(`!!document.querySelector('.psc-veil')`, 'choix du style');
  await check('choix-style');
  await chooseStyle('compet');
  await check('accueil-jeux');
  await tab('Plus');
  await click('Cercle');
  await pageContent('.jp', 'CLASSEMENT');
  await check('cercle');
  await click('Retour', { exact: true });
  await tab('Decks');
  await check('decks');
  await click('Deck téléphone');
  await check('deck-ouvert');
  await click('Coach', { exact: true });
  await waitFor(`!!document.querySelector('[role=dialog]')`, 'le coach');
  await check('coach');
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar')`, 'rechargement', 90000);
  await seuil();
  await voletFini();
  await tab('Decks');
  // Compteur : une partie gagnée sans Légende adverse → demandée une fois, « Passer » garde le match.
  const playOne = async () => {
    await click('Deck téléphone'); // le compteur flottant ne vit que dans un deck ouvert
    await click('Compteur de points');
    await waitFor(`!!document.querySelector('.ac .ps')`, 'le compteur');
    if (await hasText('Nouvelle partie')) await click('Nouvelle partie');
    await js(`document.querySelector('.ac .ps.me button.sr-only').click()`);
    await click('Réglages de la partie');
    await check('compteur-feuille');
    await click('Gagnée', { exact: true });
    await click('Enregistrer le match');
    await waitFor(textIs('Quelle Légende jouait ton adversaire'), 'la demande de Légende adverse');
    await check('legende-adverse');
  };
  const saved = async () => (await records('matches')).filter(m => m.id !== 'e2e-old');
  await playOne();
  await click('Passer', { exact: true });
  await waitFor(`!${textIs('Quelle Légende jouait ton adversaire')}`, 'demande fermée');
  let list = await saved();
  if (list.length !== 1 || list[0].oppLegendId) throw new Error('« Passer » doit garder le match, sans Légende');
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar')`, 'rechargement', 90000);
  await seuil();
  await voletFini();
  await tab('Decks');
  await playOne();
  await js(`document.querySelector('[role=alertdialog] .play-tool button').click()`);
  await waitFor(`!document.querySelector('[role=alertdialog]')`, 'réponse enregistrée');
  await sleep(500);
  list = await saved();
  if (list.length !== 2 || list.filter(m => m.oppLegendId).length !== 1) throw new Error(`la Légende choisie doit compléter le même match : ${JSON.stringify(list.map(m => m.oppLegendId))}`);
  if (problems.length) throw new Error(`débordements — ${problems.join(' | ')}`);
}

async function qgIntentions() {
  await win.setSize(1366, 768);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav')`, 'PC prêt', 90000);
  await enterGames();
  await switchStyle('compet');
  await js(`document.querySelector('.a-tabs a[data-page="qg"]')?.click()`);
  await pageContent('.qg-empty', 'Bienvenue');
  await waitFor(`document.querySelectorAll('.qg-empty h2').length === 1 && document.querySelector('.qg-empty .a-btn').getBoundingClientRect().bottom < innerHeight`, 'un accueil et action visible');
  await waitFor(`!document.querySelector('.forge')`, 'démarrage terminé', 90000);
  if (await hasText('Passer')) await click('Passer', {exact:true});
  await chooseStyle();
  await waitFor(`!document.querySelector('[aria-modal=true]')`, 'QG sans écran de bienvenue');
  await shot('qg-amis-neuf');
  await click('Prévoir une soirée');
  await waitFor(`!!document.querySelector('[role=alertdialog] input[type=date]')`, 'planification accessible sans deck');
  await js(`(() => {const inputs=[...document.querySelectorAll('[role=alertdialog] input')];for(const [i,v] of [[0,'UX soirée prévue'],[1,'2030-12-20']]){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inputs[i],v);inputs[i].dispatchEvent(new Event('input',{bubbles:true}));}})()`);
  await click('Enregistrer', {exact:true});
  await pageContent('.qg-empty','UX soirée prévue');
  await win.setSize(390,844);
  await pageContent('.qg-empty','UX soirée prévue');
  await shot('qg-amis-mobile');
  await win.setSize(1366,768);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.qg-empty') && !document.querySelector('.psc-veil')`, 'soirée et style conservés après rechargement',90000);
  await pageContent('.qg-empty','UX soirée prévue');
  await switchStyle('compet');
  await pageContent('.qg-empty','compétition');
  await shot('qg-competition-neuf');
  await js(`localStorage.setItem('rb.lang','en')`);
  await win.loadURL(win.webContents.getURL());
  await pageContent('.qg-empty','Create your first deck');
  await shot('qg-competition-en');
  await js(`localStorage.setItem('rb.lang','fr')`);
  await win.loadURL(win.webContents.getURL());
  await pageContent('.qg-empty','compétition');
  await click('Créer un deck');
  await waitFor(`!document.querySelector('.qg-empty')`, 'éditeur ouvert');
  const decks = await records('decks');
  if (decks.length !== 1 || decks[0].legendId !== null) throw new Error('Création QG incorrecte : événement transmis comme Légende');
  await js(`(() => {const q=document.querySelector('.a-tabs a[data-page="qg"]');q.focus();q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);
  await pageContent('.a-hero',decks[0].name);
  await waitFor(`!!document.querySelector('.a-hero .a-cta button') && !document.querySelector('.a-form')`, 'lancement disponible sans statistiques vides');
  await js(`document.querySelector('.a-pin').click()`);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.a-pin[aria-pressed=true]')`, 'deck épinglé conservé',90000);
  await waitFor(`!document.querySelector('.forge')`, 'démarrage terminé', 90000);
  if (await hasText('Passer')) await click('Passer', {exact:true});
  await waitFor(`(() => {
    const button=[...document.querySelectorAll('.a-vs button')].find(b=>b.textContent.includes('Planifier un tournoi'));
    if (!button || document.querySelector('[aria-modal=true]')) return false;
    button.scrollIntoView({block:'center'});
    const r=button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  })()`, 'bouton du tournoi au premier plan');
  await shot('qg-deck-sans-match');
  await click('Planifier un tournoi', {exact:true});
  await waitFor(`document.querySelectorAll('[role=alertdialog] select').length === 2`, 'format et deck du tournoi');
  await js(`(() => {const inputs=[...document.querySelectorAll('[role=alertdialog] input')];for(const [i,v] of [[0,'UX tournoi distinct'],[1,'2031-02-01']]){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inputs[i],v);inputs[i].dispatchEvent(new Event('input',{bubbles:true}));}})()`);
  await click('Enregistrer', {exact:true});
  await pageContent('#qg-preparation','UX tournoi distinct');
  await waitFor(`document.querySelectorAll('#qg-preparation').length === 1 && JSON.parse(localStorage.getItem('rf_next_tournament')).deckId === ${JSON.stringify(decks[0].id)}`, 'tournoi associé au bon deck');
  await switchStyle('amis');
  await pageContent('.casual-evening','UX soirée prévue');
  await waitFor(`!document.querySelector('#qg-preparation') && !!document.querySelector('.qg-guide')`,'guide casual sans préparation de tournoi');
  await switchStyle('compet');
  await pageContent('#qg-preparation','UX tournoi distinct');
}

async function qgChronicle() {
  const a={id:'soir-a',name:'Soirée jumelle',date:Date.UTC(2026,10,1),rounds:1,meId:'me',players:[{id:'me',name:'Alice'},{id:'bob',name:'Ancien adversaire'}],results:[{round:0,a:'me',b:'bob',score:'2-0'}]};
  const b={...a,id:'soir-b',date:Date.UTC(2026,10,2),players:[{id:'me',name:'Alice'},{id:'bob',name:'Dernier adversaire'}],results:[{round:0,a:'me',b:'bob',score:'0-2'}]};
  await js(`localStorage.setItem('rf_soirees',${JSON.stringify(JSON.stringify([b,a]))});localStorage.setItem('rf_play_style','amis');`);
  await win.setSize(1366,768);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav')`, 'QG rechargé',90000);
  await enterGames();
  await js(`document.querySelector('.a-tabs a[data-page="qg"]')?.click()`);
  await pageContent('.casual-history','Soirée jumelle');
  await click('Ouvrir la Chronique');
  await waitFor(`document.querySelector('.ch-lg')?.textContent.includes('Dernier adversaire')`, 'joueurs de la dernière archive');
  if(await js(`document.querySelector('.ch-lg')?.textContent.includes('Ancien adversaire')`)) throw new Error('Mauvaise archive ouverte');
  await waitFor(`!!document.querySelector('.ch-img[src]')`, 'affiche générée',30000);
  await shot('qg-chronique-derniere');
  await js(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  await waitFor(`!document.querySelector('.ch') && document.activeElement?.textContent.includes('Ouvrir la Chronique')`, 'retour QG et focus');
  await js(`localStorage.setItem('rf_soirees','[]')`);
  await click('Ouvrir la Chronique');
  await waitText('Cette soirée n’est plus disponible.');
}

async function rescueExport() {
  expectRescue = true;
  const original=win.webContents.getURL();
  await win.setSize(390,844);
  await win.loadURL(new URL('/__rescue__/index.html', original).href);
  await waitFor(`!!document.querySelector('[role=alert]')`, 'secours après erreur induite');
  console.log('Reproduction secours :',await js(`({styleVisible:!!document.querySelector('.psc-veil'),detail:document.querySelector('details').textContent})`));
  await waitFor(`!document.querySelector('.psc-veil')`, 'choix du style différé pendant le secours');
  await shot('secours-mobile');
  await click('Sauvegarder mes données');
  await waitFor(`!!window.uxResolveExport && [...document.querySelectorAll('button')].every(b=>b.disabled)`, 'rechargement bloqué pendant export');
  await js(`window.uxResolveExport()`);
  await waitFor(`document.querySelector('[role=status]')?.textContent.includes('test') && !document.querySelector('button').disabled`, 'export réussi et rechargement réactivé');
  await click('Sauvegarder mes données');
  await js(`window.uxRejectExport()`);
  await waitFor(`document.querySelector('[role=status]')?.textContent.includes('UX export failure') && !document.querySelector('button').disabled`, 'échec et nouvelle tentative possible');
  await click('Sauvegarder mes données');
  await js(`window.uxResolveExport()`);
  await waitFor(`document.querySelector('[role=status]')?.textContent.includes('test')`, 'nouvelle tentative réussie');
  expectRescue = false;
  await win.loadURL(original);
}

async function scanTen() {
  await tab('Scanner');
  if (!(await js(`!!document.querySelector('input[type=file]:not([capture])')`))) await click('Importer des photos');
  await setFile('input[type=file]:not([capture])',process.env.BATCH_IMAGE);
  await waitText('Résultats (10)',120000);
  // Correct the first proposed printing through its own row before bulk validation.
  await js(`(() => {const b=[...document.querySelectorAll('button[title^="Détection n°1 "]')].find(b=>b.getBoundingClientRect().width>0);window.uxScanRow=b.parentElement.parentElement;b.click();})()`);
  await waitFor(`(() => {const b=[...uxScanRow.querySelectorAll('button')].find(b=>b.innerText.trim()==='Rechercher'||b.innerText.includes('Rechercher manuellement'));if(!b)return false;b.click();return true;})()`, 'recherche de correction de la ligne');
  await waitFor(`!!document.querySelector('input[placeholder="Rechercher une carte..."]')`, 'correction sur la ligne');
  const name=process.env.CARD.split(',')[0];
  await js(`(() => {const e=document.querySelector('input[placeholder="Rechercher une carte..."]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(name)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await waitFor(`[...uxScanRow.querySelectorAll('button')].some(b=>b.innerText.includes('#066a'))`, 'impression alternative proposée');
  await js(`[...uxScanRow.querySelectorAll('button')].find(b=>b.innerText.includes('#066a')).click()`);
  await shot('scanner-lot-corrige');
  await click('Tout sélectionner');
  await click('Ajouter (10)');
  await waitFor(`![...document.querySelectorAll('button')].some(b=>b.innerText.includes('Ajouter (10)'))`, 'sélection consommée');
  const copies=await records('copies');
  if(copies.length!==10) throw new Error('Dix exemplaires attendus, reçu '+copies.length);
  if(!copies.some(c=>c.cardId==='ogn-066a-298')) throw new Error('Impression corrigée absente');
  await tab('Collection');
  await waitText('10 cartes');
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav')`, 'collection rechargée',90000);
  if((await records('copies')).length!==10) throw new Error('Quantité différente au rechargement');
}

async function baselineScreens() {
  await win.setSize(1366,768);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('nav')`, 'PC baseline prêt',90000);
  await enterGames();
  await js(`document.querySelector('.a-tabs a[data-page="qg"]')?.click()`);
  await shot('avant-qg-amis');
  await switchStyle('compet');
  await shot('avant-qg-competition');
  await js(`localStorage.setItem('rf_play_style','amis')`);
  await win.setSize(390,844);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar')`, 'téléphone baseline prêt',90000);
  await enterGames();
  await tab('Plus');await click('Légendes');
  await waitFor(`!!document.querySelector('.lgx-tile')`, 'galerie baseline');
  await js(`[...document.querySelectorAll('.lgx-tile')].find(b=>b.innerText.toLowerCase().includes('kai'))?.click()`);
  await click('Analyse Deck',{exact:true});
  await waitFor(`!!document.querySelector('.lgx-analysis-table tbody th')`, 'comparatif baseline');
  await js(`(() => {const t=document.querySelector('.lgx-analysis-table');t.scrollIntoView({block:'center'});t.scrollLeft=t.scrollWidth;})()`);
  await shot('avant-comparatif-fiable');
}

async function wishDeckScope() {
  const now = Date.now();
  await records('wishlist',['ogn-066-298','ogn-030-298','ogn-165-298'].map(cardId => ({
    id:'wish:'+cardId,cardId,quantity:2,deleted:false,updatedAt:now,createdAt:now
  })));
  await records('decks', ['a','b'].map(id => ({
    id,name:'Deck '+id,deleted:false,updatedAt:now,createdAt:now,legendId:null,
    cards:[{cardId:id==='a'?'ogn-066-298':'ogn-030-298',zone:'main',quantity:1}]
  })));
  await js(`localStorage.setItem('rf_seuil_skip','1')`);
  await win.setSize(1366,768);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.ctop') && !document.querySelector('.forge')`, 'collection PC',90000);
  if (await hasText('Passer')) await click('Passer',{exact:true});
  await js(`[...document.querySelectorAll('.ctop-tabs button')].find(b=>b.innerText.toLowerCase().includes('souhait')).click()`);
  // la vue éventails est la vue par défaut : passer en liste et en objectif « collection » (3 souhaits, pas seulement ceux des decks) (relancé tant que la page se recharge)
  await waitFor(`(() => {const b=[...document.querySelectorAll('.rbar button')].find(x=>x.innerText.trim().toLowerCase()==='vue liste');if(b)b.click();const g=document.querySelector('.wgoal button:last-child');if(g&&g.getAttribute('aria-pressed')!=='true')g.click();return document.querySelectorAll('.wl .lrow').length>0;})()`,'vue liste');
  await waitFor(`document.querySelectorAll('.wl .lrow').length===3 && !!document.querySelector('.fpan .wish-scope-toggle')`,'trois souhaits et filtre intégré');
  await js(`document.querySelector('.wish-scope-toggle').click()`);
  await waitFor(`document.querySelectorAll('.wl .wish-deck-line').length===2 && document.querySelectorAll('.wl .lrow').length===2`,'souhaits liés aux decks');
  await waitFor(`document.querySelector('.rm-missing-price')?.textContent.includes('4 sans prix') && !document.querySelector('.rm-missing-price').parentElement.innerText.includes('€')`,'prix inconnus exclus du total');
  await shot('wish-deck-scope');
  await js(`(() => {const e=document.querySelector('.wish-scope-picker select');e.value='b';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await waitFor(`document.querySelectorAll('.wl .lrow').length===1 && document.querySelector('.wish-deck-line').innerText.includes('Deck b')`,'filtre par deck');
  await js(`document.querySelector('.wish-active button').click()`);
  await waitFor(`document.querySelectorAll('.wl .lrow').length===3 && !document.querySelector('.wish-deck-line')`,'réinitialisation');
  await js(`document.querySelector('.wish-scope-toggle').click()`);
  await waitFor(`!!document.querySelector('.wish-deck-line button')`,'lien du deck');
  await js(`[...document.querySelectorAll('.wish-deck-line button')].find(b=>b.innerText.includes('Deck b')).click()`);
  await waitFor(`[...document.querySelectorAll('input')].some(e=>e.value==='Deck b')`,'ouverture du bon deck PC');
  await js(`[...document.querySelectorAll('button.btn-ghost')].find(b=>b.innerText.trim().toLowerCase()==='decks').click()`);
  await waitFor(`document.querySelectorAll('.rm-entry').length===2`,'bibliothèque de decks');
  await js(`document.querySelector('.rm-star').click()`);
  await js(`document.querySelector('.rm-controls button').click()`);
  await waitFor(`document.querySelectorAll('.rm-entry').length===1 && !!document.querySelector('.rm-star[aria-pressed=true]')`,'filtre des favoris');
  await js(`document.querySelectorAll('.rm-controls button')[1].click()`);
  await waitFor(`!!document.querySelector('.rm-entry.dense')`,'vue compacte');
  // Menu « ⋯ » d'un deck : dupliquer, supprimer puis annuler
  await js(`document.querySelectorAll('.rm-controls button')[1].click()`);
  await js(`document.querySelector('.rm-controls button').click()`);
  await waitFor(`document.querySelectorAll('.rm-entry').length===2`,'tous les decks');
  const menu = async (action) => {
    await realClick('.rm-entry .deck-menu-btn');
    await waitFor(`!!document.querySelector('.deck-menu-list')`,'menu du deck ouvert');
    await shot('menu-deck');
    await js(`[...document.querySelectorAll('.deck-menu-list button')].find(b=>b.innerText.toLowerCase().includes('${action}')).click()`);
  };
  await menu('dupliquer');
  await waitFor(`document.querySelectorAll('.rm-entry').length===3`,'deck dupliqué');
  await menu('supprimer');
  await waitFor(`!!document.querySelector('[role=dialog],[role=alertdialog]')`,'confirmation de suppression');
  await js(`[...document.querySelectorAll('[role=dialog] button,[role=alertdialog] button')].find(b=>b.innerText.trim().toLowerCase()==='supprimer').click()`);
  await waitFor(`document.querySelectorAll('.rm-entry').length===2`,'deck supprimé');
  await waitFor(`!!document.querySelector('[role=status].scan-pop button')`,'barre Annuler');
  await js(`document.querySelector('[role=status].scan-pop button').click()`);
  await waitFor(`document.querySelectorAll('.rm-entry').length===3`,'deck rétabli par Annuler');
  await win.setSize(390,844);
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar') && !document.querySelector('.forge')`,'navigation téléphone',90000);
  if (await hasText('Passer')) await click('Passer',{exact:true});
  if (await js(`document.documentElement.dataset.universe === 'jeux'`)) {
    await waitFor(`!!document.querySelector('.utop-col')`, 'retour vers Collection');
    await js(`document.querySelector('.utop-col').click()`);
    await waitFor(`document.documentElement.dataset.universe === 'collection'`, 'collection mobile');
    await voletFini();
  }
  await tab('Plus');
  await click('Souhaits');
  await waitFor(`!!document.querySelector('.mapp .wish-scope-toggle')`,'filtre mobile');
  await js(`document.querySelector('.wish-scope-toggle').click()`);
  await waitFor(`document.querySelectorAll('.wish-deck-line').length===2 && document.querySelector('.wish-scope').getBoundingClientRect().right<=innerWidth`,'decks visibles sur mobile');
  await js(`[...document.querySelectorAll('.wish-deck-line button')].find(b=>b.innerText.includes('Deck b')).click()`);
  await waitFor(`[...document.querySelectorAll('input')].some(e=>e.value==='Deck b') && document.documentElement.dataset.universe==='jeux'`,'ouverture du bon deck mobile');
  await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.tabbar') && !document.querySelector('.forge')`,'redémarrage téléphone',90000);
  await chooseStyle('compet');
  await tab('Decks');
  await realClick('.rm-entry .deck-menu-btn');
  await waitFor(`!!document.querySelector('.deck-menu-sheet button.danger')`,'menu du deck sur téléphone');
  await sleep(400);
  await shot('menu-deck-telephone');
}

async function printingWishlist() {
  const now=Date.now();
  await records('copies',[{id:'print-base',cardId:'ogn-066-298',language:'French',condition:'NM',deleted:false,updatedAt:now},{id:'print-alt',cardId:'ogn-066a-298',language:'French',condition:'NM',deleted:false,updatedAt:now}]);
  await records('wishlist',[{id:'wish:ogn-066a-298',cardId:'ogn-066a-298',quantity:1,deleted:false,updatedAt:now}]);
  await js(`localStorage.setItem('rf_seuil_skip','1')`);
  await win.setSize(1366,768);await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.ctop')`, 'collection PC',90000);
  await js(`[...document.querySelectorAll('.ctop-tabs button')].find(b=>b.innerText.trim().toLowerCase().startsWith('cartes')).click()`);
  await waitFor(`!!document.querySelector('input[placeholder="Nom, mot-clé, effet…"]')`, 'recherche catalogue');
  await js(`(() => {const e=document.querySelector('input[placeholder="Nom, mot-clé, effet…"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'Ahri');e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await waitFor(`!!document.querySelector('[data-cardid="ogn-066-298"]')`, 'carte filtrée');
  await js(`document.querySelector('[data-cardid="ogn-066-298"] button').click()`);
  await waitFor(`!!document.querySelector('[role=dialog][aria-modal=true] button[aria-label="Ajouter aux souhaits"]')`, 'impression de base non souhaitée');
  await click('Impressions');
  await waitFor(`!!document.querySelector('[role=tabpanel] button img[src*="ogn-066a-298"]')`, 'autre impression disponible');
  await js(`document.querySelector('[role=tabpanel] button img[src*="ogn-066a-298"]').closest('button').click()`);
  await waitFor(`!!document.querySelector('[role=dialog] button[aria-label="Retirer des souhaits"]')`, 'souhait attaché à l’impression affichée');
  await shot('impression-souhait-correct');
  await js(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  await waitFor(`!document.querySelector('[role=dialog][aria-modal=true]') && document.querySelector('input[placeholder="Nom, mot-clé, effet…"]').value==='Ahri'`, 'filtre conservé après fermeture');
}

async function matchSamples() {
  const catalog=JSON.parse(fs.readFileSync(path.join(DIST,'card-hashes.json'),'utf8')).cards.filter(c=>c.type==='legend').slice(0,3);
  const now=Date.now();
  const deck={id:'stats-deck',name:'UX stats',legendId:catalog[0].id,championId:null,cards:[],format:'standard',deleted:false,updatedAt:now};
  const matches=Array.from({length:21},(_,i)=>({id:'stats-'+i,deckId:deck.id,myLegendId:catalog[0].id,oppLegendId:catalog[i===20?2:1].id,result:'win',date:now-i*1000,deleted:false,updatedAt:now}));
  await records('decks',[deck]);await records('matches',matches);
  await win.setSize(1366,768);await win.loadURL(win.webContents.getURL());
  await waitFor(`!!document.querySelector('.ctop')`, 'profil statistiques PC',90000);
  await enterGames();
  await switchStyle('compet');
  await js(`document.querySelector('.a-tabs a[data-page="jouer"]').click()`); // Matchs vit sous « Jouer »
  await click('Stats',{exact:true});
  await waitFor(`(() => {const t=[...document.querySelectorAll('td')].map(e=>e.innerText);return t.some(s=>s.includes('20 matchs'))&&t.some(s=>s.includes('1 matchs'));})()`, 'pourcentages accompagnés des effectifs 1 et 20');
  await shot('matchs-effectifs');
  await click('Historique',{exact:true});
  await waitFor(`document.querySelector('.rm-controls [role=status]')?.textContent==='21 / 21'`,'historique complet');
  await js(`(() => {const e=document.querySelector('.rm-controls select[aria-label="Résultat"]');e.value='loss';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await waitFor(`document.querySelector('.rm-controls [role=status]')?.textContent==='Aucun match trouvé'`,'filtre des défaites');
  await js(`document.querySelector('.rm-controls button').click()`);
  await waitFor(`document.querySelector('.rm-controls [role=status]')?.textContent==='21 / 21'`,'réinitialisation de l’historique');
}

// ONLY=" bout de titre " ne lance que les parcours correspondants (debug).
const JOURNEYS = [
  ['Souhaits : filtre par deck sur PC et téléphone', wishDeckScope],
  ['Matchups : effectifs un et vingt visibles près des pourcentages', matchSamples],
  ['Catalogue : souhait et filtre suivent la bonne impression', printingWishlist],
  ['Scanner dix cartes : doublons, correction et validation unique', scanTen],
  ['Secours : erreur induite, export différé, échec et nouvelle tentative', rescueExport],
  ['QG Chronique : deux soirées de même nom et archive indisponible', qgChronicle],
  ['QG neuf : intentions et création sans Légende', qgIntentions],
  ['Scanner une photo, valider, retrouver la carte', scanAndFind],
  ['Créer un deck invalide, voir l’erreur', invalidDeck],
  ['Sauvegarder, modifier, restaurer', backupRestore],
  ['Scanner → valeur → échange → deck avec cette carte (L12)', scanValueTradeDeck],
  ['Basculer d’univers (pilule JEUX, pilule COLLECTION)', universeSwitch],
  ['Écran d’ouverture « Le Seuil » (toucher, case mémorisée)', seuilOpen],
  ['Basculer d’univers PC (bouton JEUX, Ctrl+J)', universeSwitchPc],
  ['Pages Jeux PC : chaque onglet s’ouvre (tournois, méta, actus, codex, cercle)', pagesJeuxPc],
  ['Pages Jeux téléphone : les 5 pages depuis « Plus » côté Jeux', pagesJeuxMobile],
  ['Écrans au téléphone à 390 × 844 et Légende adverse', ecransTelephone],
  ['Jeux casu : choix du style, galerie, fiche Kai’Sa et départ d’un deck', legendesEntreAmis],
].filter(([name]) => !process.env.ONLY || name.includes(process.env.ONLY));
if (process.env.UX_BASELINE) JOURNEYS.splice(0,JOURNEYS.length,['Référence avant modifications',baselineScreens]);

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const { server, url } = await serve();
  let failed = 0;
  try {
    for (const [name, run] of JOURNEYS) {
      const previousWindow = win;
      expectRescue = false;
      win = new BrowserWindow({ show: false, width: 412, height: 915, webPreferences: { partition: `e2e-${Date.now()}-${Math.random()}`, backgroundThrottling: false, offscreen: true } });
      previousWindow?.destroy();
      win.webContents.on('console-message', e => { if(e.level==='error') console.error('   [page]',String(e.message).slice(0,200)); });
      const t = Date.now();
      try {
        await start(url);
        await run();
        console.log(`✔ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
      } catch (err) {
        failed++;
        console.log(`✖ ${name} — ${err.message}`);
        await shot('diagnostic-' + name.replace(/[^a-zA-Z]+/g, '-')).catch(()=>{});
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
