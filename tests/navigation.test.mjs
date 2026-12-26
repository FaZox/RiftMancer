// Lot 6 c and B.3: navigation — Decks | Matchs with the counter in one gesture, PC groups and status zone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { untx } from './helpers.mjs';

const { needsAttention } = await import('../src/lib/attention.js');
const read = (p) => untx(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const DAY = 864e5;

test('gold dot on « Plus » only when something waits on the phone', () => {
  const prefs = { syncReminderDays: 7 };
  const now = Date.UTC(2026, 10, 19);
  assert.equal(needsAttention({ paired: false, status: 'error' }, prefs, now), false, 'not paired: nothing');
  assert.equal(needsAttention({ paired: true, status: 'ok', pending: 0 }, prefs, now), false);
  assert.equal(needsAttention({ paired: true, status: 'error' }, prefs, now), true, 'sync failed');
  assert.equal(needsAttention({ paired: true, pcOffer: now }, prefs, now), true, 'the PC offers its data');
  assert.equal(needsAttention({ paired: true, pending: 3, pendingSince: now - 9 * DAY }, prefs, now), true, 'changes waiting 9 days');
  assert.equal(needsAttention({ paired: true, pending: 3, pendingSince: now - 2 * DAY }, prefs, now), false);
});

test('phone: Decks | Matchs, the matches left « Plus », « Compteur » only in an open deck', () => {
  const tab = read('src/components/organize/DecksTab.jsx');
  assert.match(tab, /aria-label="Decks ou matchs"/);
  assert.doesNotMatch(tab, /<CounterFab /);
  assert.match(read('src/components/organize/OrganizeTab.jsx'), /onDeckOpen && <CounterFab org=\{org\} deck=\{open\}/);
  const more = read('src/components/more/MoreTab.jsx');
  assert.doesNotMatch(more.split('const JEUX_PAGES')[0], /id: 'matches'/); // Collection : non ; côté Jeux « Entre amis », oui
  assert.match(more, /<ExchangeRoom mobile /); // Prêts et échanges (prêts, emprunts, échanges)
  assert.match(read('src/App.jsx'), /<DecksTab /);
});

test('PC: barre du haut de l’univers Collection (PLAN-collection-ecrin.md § 2) — onglets, barre d’état, bouton JEUX', () => {
  const s = read('src/desktop/CollectionTopBar.jsx');
  const ids = [...s.matchAll(/\['(\w+)', '[^']+'\]/g)].map(m => m[1]);
  assert.deepEqual(ids, ['collection', 'cards', 'wishlist', 'sealed', 'value', 'loans', 'boxes']); // Scellés et Boîtes : onglets, plus de menu « Plus »
  assert.match(s, /onSearch/); // Ctrl K
  assert.match(s, /onChange\('scan'\)/); // Scanner
  assert.match(s, /className="jeux-btn ctop-jeux"/); // bouton « JEUX » (style Arène)
  const st = read('src/desktop/CollectionStatusBar.jsx');
  assert.match(st, /onSettings\('sync'\)/);
  assert.match(st, /onSettings\('content'\)/);
  assert.match(st, /onSettings\('about'\)/);
  const d0 = read('src/desktop/DesktopApp.jsx');
  assert.match(d0, /<CollectionTopBar /);
  assert.match(d0, /<CollectionStatusBar /);
  assert.doesNotMatch(d0, /<Sidebar /); // plus de barre latérale
  // La coquille Arène remplace l'habillage Collection côté Jeux
  const d = read('src/desktop/DesktopApp.jsx');
  assert.match(d, /universe === 'jeux'/);
  assert.match(d, /<ArenaShell /);
  assert.match(d, /<UniverseVolet \/>/);
});

test('phone: barre du bas par univers (PLAN-mobile-univers.md § 1) — Collection: Collection · Cartes · Scanner · Valeur · Plus ; Jeux: QG · Decks · Table · Jouer · Méta · Plus, bascule en haut', async () => {
  const bar = read('src/components/BottomTabBar.jsx');
  assert.deepEqual([...bar.matchAll(/\{ id: '([\w-]+)'/g)].map(m => m[1]),
    ['collection', 'cards', 'scan', 'value', 'more', 'qg', 'decks', 'table', 'jouer', 'meta', 'more']);
  assert.doesNotMatch(bar, /univ-/); // plus de pastille d'univers dans la barre du bas
  const top = read('src/components/UniverseTopBar.jsx');
  assert.match(top, /utop-jeux/); // pilule JEUX (barre Collection)
  assert.match(top, /utop-col/); // pilule COLLECTION (barre Arène)
  assert.match(top, /onSwitch\?\.\('jeux'\)/);
  assert.match(top, /onSwitch\?\.\('collection'\)/);
  const uni = read('src/lib/universe.js');
  assert.match(uni, /collection: \['collection', 'cards', 'scan', 'value', 'more'\]/);
  assert.match(uni, /jeux: \['qg', 'decks', 'table', 'matches', 'more'\]/);
  const app = read('src/App.jsx');
  assert.match(app, /<QGTab /);
  assert.match(app, /activeTab === 'table'/);
  assert.match(app, /<UniverseVolet \/>/);
  assert.doesNotMatch(app, /activeTab === 'boxes'/); // Boîtes est dans « Plus »
  const more = read('src/components/more/MoreTab.jsx');
  assert.match(more, /id: 'boxes'/); // Boîtes déplacé dans « Plus »
  assert.match(more, /universe === 'jeux'/); // liste courte côté Jeux
  assert.match(more, /id: 'wishlist'/); // « Souhaits » en tête de « Plus » (refonte mobile)
  const coll = read('src/components/collection/CollectionTab.jsx');
  assert.match(coll, /TreasureMobile/); // aiguillage Trésor / Atlas / Chronique (plus de vues « Mes cartes »…)
  assert.match(coll, /SetPageMobile/); // « Voir tout » d'une extension ouvre sa page
  assert.match(coll, /JournalMobile/);
  assert.doesNotMatch(coll, /Mes cartes/);
  // La barre du haut Collection est l'UniverseTopBar (pas d'en-tête .mh en double dans TreasureMobile)
  const tr = read('src/components/collection/TreasureMobile.jsx');
  assert.doesNotMatch(tr, /className="mh"/);
});

test('menu Arène : le nom accessible commence par le libellé visible, l’infobulle reste', () => {
  const s = read('src/desktop/ArenaShell.jsx');
  assert.match(s, /title=\{hint\} aria-label=\{hint \? `\$\{label\} — \$\{hint\}` : label\}/);
});

test('barre Jeux : 5 entrées, mêmes pages et mêmes noms dans les deux modes, rien de verrouillé', async () => {
  const { tabsFor } = await import('../src/lib/universe.js');
  const nav = await import('../src/lib/gameNavigation.js');
  for (const mobile of [false, true]) for (const st of ['amis', 'compet']) assert.ok(tabsFor('collection', st, mobile).length <= 5);
  assert.deepEqual(tabsFor('collection', 'amis', false), ['collection', 'cards', 'wishlist', 'value', 'loans']);
  for (const st of ['amis', 'compet']) {
    assert.deepEqual(tabsFor('jeux', st, false), ['qg', 'jouer', 'decks', 'cercle', 'meta']);
    assert.deepEqual(tabsFor('jeux', st, true), ['qg', 'decks', 'table', 'jouer', 'meta']); // Table au centre
    assert.deepEqual(nav.gameNavigation(st, 'qg').more, ['legendes', 'actus', 'codex']);
    assert.deepEqual(nav.gameNavigation(st, 'qg', 5, { mobile: true }).more, ['cercle', 'codex']);
    assert.deepEqual(['qg', 'jouer', 'decks', 'cercle', 'meta', 'codex'].map(id => nav.gameRouteLabel(id, st)), ['Accueil', 'Jouer', 'Decks', 'Cercle', 'Méta', 'Règles']);
  }
  assert.equal(nav.isCompetOnly, undefined);
});
