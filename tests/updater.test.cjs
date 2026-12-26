// Lot L3 (PLAN-10-SUR-10): quand l'appli PC cherche une mise à jour (fonctions pures de electron/updater.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { updatePlan, compareVersions, newerRelease, setupUpdater } = require('../electron/updater.cjs');

const base = { variant: 'daily', isPackaged: true, platform: 'win32', hasBaseCards: false };

test('mise à jour : seulement la production installée, sous Windows', () => {
  assert.equal(updatePlan(base), 'auto');
  assert.equal(updatePlan({ ...base, variant: 'test' }), 'off', 'l’appli Test ne cherche jamais');
  assert.equal(updatePlan({ ...base, isPackaged: false }), 'off', 'pas en développement');
  assert.equal(updatePlan({ ...base, platform: 'linux' }), 'off');
  assert.equal(updatePlan({ ...base, platform: 'darwin' }), 'off');
});

test('version Amis (cartes dans resources/) : notification seulement, jamais d’installation silencieuse', () => {
  assert.equal(updatePlan({ ...base, hasBaseCards: true }), 'notify');
  assert.equal(updatePlan({ ...base, hasBaseCards: true, variant: 'test' }), 'off');
});

test('comparaison des versions et releases GitHub', () => {
  assert.ok(compareVersions('v2.10.0', '2.9.9') > 0);
  assert.equal(compareVersions('v2.4.3', '2.4.3'), 0);
  const rel = { tag_name: 'v2.5.0', html_url: 'https://github.com/FaZox/RiftMancer/releases/tag/v2.5.0', body: 'notes' };
  assert.deepEqual(newerRelease(rel, '2.4.3'), { version: '2.5.0', url: rel.html_url, notes: 'notes' });
  assert.equal(newerRelease(rel, '2.5.0'), null);
  assert.equal(newerRelease({ ...rel, prerelease: true }, '2.4.3'), null);
  assert.equal(newerRelease({ ...rel, draft: true }, '2.4.3'), null);
  assert.equal(newerRelease({ ...rel, html_url: 'https://evil.example/x' }, '2.4.3').url, 'https://github.com/FaZox/RiftMancer/releases/latest');
});

test('setupUpdater : Test et développement ne cherchent rien ; Amis notifie', async () => {
  const handlers = {};
  const ipcMain = { handle: (c, f) => { handlers[c] = f; } };
  const sent = [];
  const mk = (extra) => setupUpdater({
    app: { isPackaged: true, getVersion: () => '2.4.3' }, ipcMain, shell: { openExternal: () => {} },
    notify: (c, p) => sent.push([c, p]), variant: 'daily', hasBaseCards: false, platform: 'win32', ...extra,
  });
  let calls = 0;
  const off = mk({ variant: 'test', getLatest: async () => { calls++; return {}; } });
  assert.equal(off.plan, 'off');
  await off.check();
  assert.equal(calls, 0);
  const notify = mk({ hasBaseCards: true, getLatest: async () => ({ tag_name: 'v2.5.0', body: 'n' }) });
  assert.equal(notify.plan, 'notify');
  await notify.check();
  assert.equal(sent[0][0], 'update:available');
  assert.equal(sent[0][1].version, '2.5.0');
  // pas de téléchargement en mode notification
  await handlers['update:download']();
  assert.equal(notify.state.downloaded, false);
});
