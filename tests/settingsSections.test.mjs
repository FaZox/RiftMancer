// Lot 6 d, B.4: the same settings sections on the PC and the phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { untx } from './helpers.mjs';

const read = (p) => untx(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('nine sections in the order of B.4 (what protects the data first), one list for both apps', () => {
  const s = read('src/components/settings/sectionList.js');
  assert.match(read('src/components/settings/settingsSections.jsx'), /export \{ SECTIONS, DEV_SECTION \} from '\.\/sectionList\.js'/);
  const ids = [...s.split('export const SECTIONS')[1].split('];')[0].matchAll(/id: '(\w+)', label: '([^']+)'/g)].map(m => m[2]);
  assert.deepEqual(ids, ['Synchronisation', 'Sauvegardes', 'Contenu', 'Scanner', 'Prix', 'Affichage', 'Jeu', 'Aide', 'À propos']);
  assert.match(s, /DEV_SECTION = \{ id: 'dev', label: 'Développeur'/);
  for (const p of ['src/components/settings/SettingsTab.jsx', 'src/desktop/pages/SettingsPage.jsx']) {
    const f = read(p);
    assert.match(f, /SECTIONS, DEV_SECTION, SectionContent, useSectionStatus/, p);
    assert.match(f, /prefs\.devMode \? \[\.\.\.SECTIONS, DEV_SECTION\] : SECTIONS/, `${p}: developer section only in developer mode`);
  }
});

test('phone: list of sections, each on its own page with the back arrow', () => {
  const tab = read('src/components/settings/SettingsTab.jsx');
  assert.match(tab, /aria-label="Sections des réglages"/);
  assert.match(tab, /aria-label="Retour aux réglages"/);
  assert.match(tab, /useBackHandler\(!!open/);
});

test('pastilles des hexagones: les règles de ton de src/lib/sectionTones.js', async () => {
  const { sectionTone, DAY, HOUR } = await import('../src/lib/sectionTones.js');
  const now = Date.now();
  // synchro : ok < 24 h, neutre entre 24 h et 7 j, warn au-delà ou non appairé
  assert.equal(sectionTone({ paired: true, lastSync: now - 2 * HOUR, lastBackup: now, ai: 'ready', now }).sync, 'ok');
  assert.equal(sectionTone({ paired: true, lastSync: now - 2 * DAY, lastBackup: now, ai: 'ready', now }).sync, null);
  assert.equal(sectionTone({ paired: true, lastSync: now - 8 * DAY, lastBackup: now, ai: 'ready', now }).sync, 'warn');
  assert.equal(sectionTone({ paired: false, lastSync: null, lastBackup: now, ai: 'ready', now }).sync, 'warn');
  // sauvegarde : ok < 7 j, warn au-delà ou aucune
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: now - DAY, ai: 'ready', now }).backup, 'ok');
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: now - 8 * DAY, ai: 'ready', now }).backup, 'warn');
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: null, ai: 'ready', now }).backup, 'warn');
  // contenu : à jour = ok, mises à jour en attente = warn
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: now, notices: null, ai: 'ready', now }).content, 'ok');
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: now, notices: { cartes: {} }, ai: 'ready', now }).content, 'warn');
  // scanner : IA prête = ok, IA en erreur = warn, sinon neutre
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: now, ai: 'ready', now }).scan, 'ok');
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: now, ai: 'error', now }).scan, 'warn');
  assert.equal(sectionTone({ paired: true, lastSync: now, lastBackup: now, ai: 'loading', now }).scan, null);
  // les autres sections sont neutres, et toutes les clés sont là
  const t = sectionTone({ paired: true, lastSync: now, lastBackup: now, ai: 'ready', now });
  assert.deepEqual(Object.keys(t).sort(), ['about', 'backup', 'content', 'dev', 'display', 'game', 'help', 'price', 'scan', 'sync']);
  assert.deepEqual(Object.values(t).filter(x => x == null).length, 6);
});

test('Affichage: text size Normal / Grand through the platform zoom; Jeu: default format for new decks', async () => {
  const { TEXT_ZOOM } = await import('../src/lib/textSize.js');
  assert.deepEqual(TEXT_ZOOM, { normal: 1, large: 1.15 });
  assert.match(read('android/app/src/main/java/com/riftmancer/app/ScreenPlugin.java'), /setTextZoom\(percent\)/);
  assert.match(read('electron/main.cjs'), /\* textScale;/);
  const { migratePrefs } = await import('../src/lib/uiPrefs.js');
  const p = migratePrefs({ prefsVersion: 5 }).prefs;
  assert.equal(p.textSize, 'normal');
  assert.equal(p.gameFormat, 'standard');
  for (const f of ['src/components/organize/OrganizeTab.jsx', 'src/desktop/pages/DecksPage.jsx']) assert.match(read(f), /format: getPrefs\(\)\.gameFormat \|\| 'standard'/, f);
});
