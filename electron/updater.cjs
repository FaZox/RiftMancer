// @ts-check
/**
 * Mise à jour de l'appli PC (GitHub Releases FaZox/RiftMancer, installeur NON signé :
 * SmartScreen avertit toujours, voir docs/dev/build.md).
 *
 * Trois régimes (`updatePlan`) :
 *   'off'    appli Test, développement, autre plateforme que Windows → jamais de recherche ;
 *   'notify' version « Amis » (cartes livrées dans l'appli, seulement dans resources/) : un
 *            installeur Public lui retirerait ses cartes → notification et lien vers la release ;
 *   'auto'   version Public (cartes dans userData) : téléchargement puis installation, mais
 *            seulement après le clic de l'utilisateur.
 * Recherche 30 s après le démarrage, puis toutes les 6 h. Aucune donnée personnelle n'est envoyée.
 */
'use strict';

const https = require('node:https');

const OWNER = 'FaZox';
const REPO = 'RiftMancer';
const FIRST_CHECK_MS = 30 * 1000;
const EVERY_MS = 6 * 60 * 60 * 1000;
const LATEST_URL = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`;

/** 'off' | 'notify' | 'auto' (pure). */
function updatePlan({ variant, isPackaged, platform, hasBaseCards }) {
  if (variant === 'test' || !isPackaged || platform !== 'win32') return 'off';
  return hasBaseCards ? 'notify' : 'auto';
}

const parts = (v) => String(v || '').replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);

/** > 0 if `a` is newer than `b` (tags « v2.4.3 » or versions, pure). */
function compareVersions(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** { version, url, notes } of a GitHub « releases/latest » answer if it is newer than `current`, else null (pure). */
function newerRelease(release, current) {
  if (!release || release.draft || release.prerelease || typeof release.tag_name !== 'string') return null;
  if (compareVersions(release.tag_name, current) <= 0) return null;
  const url = typeof release.html_url === 'string' && release.html_url.startsWith(`https://github.com/${OWNER}/${REPO}/`)
    ? release.html_url : `https://github.com/${OWNER}/${REPO}/releases/latest`;
  return { version: release.tag_name.replace(/^v/i, ''), url, notes: typeof release.body === 'string' ? release.body : '' };
}

function fetchLatest() {
  return new Promise((resolve, reject) => {
    const req = https.get(LATEST_URL, { headers: { 'User-Agent': 'RiftMancer', Accept: 'application/vnd.github+json' }, timeout: 15000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`GitHub ${res.statusCode}`)); }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 2e6) req.destroy(new Error('réponse trop longue')); });
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    });
    req.on('timeout', () => req.destroy(new Error('délai dépassé')));
    req.on('error', reject);
  });
}

const notesText = (n) => Array.isArray(n) ? n.map(x => x?.note || '').join('\n') : (typeof n === 'string' ? n : '');

/**
 * Branche la mise à jour sur l'appli (appelé par main.cjs).
 * `notify(channel, payload)` envoie au rendu ; `shell` ouvre la page de la release.
 */
function setupUpdater({ app, ipcMain, shell, notify, variant, hasBaseCards, platform = process.platform, getLatest = fetchLatest, loadAutoUpdater = () => require('electron-updater').autoUpdater }) {
  const plan = updatePlan({ variant, isPackaged: app.isPackaged, platform, hasBaseCards });
  const state = { plan, current: app.getVersion(), checking: false, available: null, progress: null, downloaded: false, error: null, checkedAt: null };
  const send = (channel, payload) => { try { notify(channel, payload); } catch { /* window closed */ } };
  let updater = null;

  if (plan === 'auto') {
    try {
      updater = loadAutoUpdater();
      updater.autoDownload = false;
      updater.allowPrerelease = false;
      updater.autoInstallOnAppQuit = false;
      updater.on('update-available', (info) => {
        state.available = { version: info.version, url: `https://github.com/${OWNER}/${REPO}/releases/tag/v${info.version}`, notes: notesText(info.releaseNotes) };
        state.checking = false; state.error = null;
        send('update:available', state.available);
      });
      updater.on('update-not-available', () => { state.checking = false; });
      updater.on('download-progress', (p) => { state.progress = Math.round(p.percent || 0); send('update:progress', { percent: state.progress }); });
      updater.on('update-downloaded', () => { state.downloaded = true; state.progress = 100; send('update:downloaded', state.available); });
      updater.on('error', (err) => { state.checking = false; state.error = String(err?.message || err).split('\n')[0]; send('update:error', { message: state.error }); });
    } catch (err) {
      state.error = String(err?.message || err).split('\n')[0];
      updater = null;
    }
  }

  async function check() {
    if (plan === 'off' || state.checking) return state;
    state.checking = true; state.error = null;
    try {
      if (updater) {
        await updater.checkForUpdates();
      } else if (plan === 'notify') {
        const found = newerRelease(await getLatest(), state.current);
        state.available = found;
        if (found) send('update:available', { ...found, manual: true });
      }
    } catch (err) {
      state.error = String(err?.message || err).split('\n')[0];
      send('update:error', { message: state.error });
    } finally {
      state.checking = false; state.checkedAt = Date.now();
    }
    return state;
  }

  ipcMain.handle('update:state', () => state);
  ipcMain.handle('update:check', () => check());
  // Seulement après le clic de l'utilisateur.
  ipcMain.handle('update:download', async () => {
    if (!updater || !state.available || state.downloaded) return state;
    try { await updater.downloadUpdate(); } catch (err) { state.error = String(err?.message || err).split('\n')[0]; send('update:error', { message: state.error }); }
    return state;
  });
  ipcMain.handle('update:install', () => {
    if (updater && state.downloaded) updater.quitAndInstall(false, true);
  });
  ipcMain.handle('update:openRelease', () => shell.openExternal(state.available?.url || `https://github.com/${OWNER}/${REPO}/releases/latest`));

  if (plan !== 'off') {
    const first = setTimeout(check, FIRST_CHECK_MS);
    const every = setInterval(check, EVERY_MS);
    first.unref?.(); every.unref?.();
  }
  return { plan, check, state };
}

module.exports = { updatePlan, compareVersions, newerRelease, setupUpdater, OWNER, REPO };
