/* Test helpers: a PC server on a free port, and phones paired with it (protocol v3). */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Store } = require('../electron/store.cjs');
const { createServer } = require('../electron/server.cjs');
const sc = require('../electron/syncCrypto.cjs');

const proto = import('../src/lib/syncProtocol.js');

async function startPc(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-pc-'));
  const store = new Store(path.join(dir, 'collection.sqlite'));
  const api = createServer({ store, distDir: dir, getName: () => 'PC test', getPrices: () => ({ prices: { updatedAt: 5 }, history: [] }), ...extra });
  await new Promise(r => api.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${api.server.address().port}`;
  const { token } = store.identity();
  return { ...api, store, base, token, dir, close: () => api.server.close() };
}

/** Pairs a phone (the QR code is shown: pairing window open). */
async function pairPhone(pc, name = 'Pixel') {
  const { deriveKeys, secureRequest } = await proto;
  pc.openPairing();
  const res = await secureRequest(fetch, pc.base, '/api/pair', await deriveKeys(pc.token), { method: 'POST', body: { deviceName: name } });
  const keys = await deriveKeys(res.deviceKey);
  // `fetchFn`: to simulate a network failure.
  const request = (p, { fetchFn = fetch, ...opts } = {}) => secureRequest(fetchFn, pc.base, p, keys, { ...opts, deviceId: res.deviceId });
  return { ...res, keys, request };
}

/**
 * Phone simulated in memory (no IndexedDB in Node), with the real protocol and
 * server. `edit` = putRecords; `sync` = doSync (syncClient.js) with the rules
 * of markClean / applyRemote (collectionDB.js).
 */
async function simPhone(pc, name) {
  const phone = await pairPhone(pc, name);
  const data = {};
  const col = (c) => (data[c] ||= new Map());
  let since = 0;
  const edit = (c, ...recs) => { for (const r of recs) col(c).set(r.id, { ...r, dirty: 1 }); };
  async function sync({ fetchFn } = {}) {
    const push = {};
    for (const [c, m] of Object.entries(data)) push[c] = [...m.values()].filter(r => r.dirty).map(({ dirty, ...r }) => r);
    const res = await phone.request('/api/sync', { method: 'POST', body: { since, push, mode: 'both', clientNow: Date.now() }, fetchFn });
    for (const c of res.collections) {
      for (const r of res.pull[c] || []) {
        const cur = col(c).get(r.id);
        if (!cur || r.updatedAt - res.clockSkew > cur.updatedAt) col(c).set(r.id, { ...r, dirty: 0 });
      }
      for (const p of push[c] || []) {
        const cur = col(c).get(p.id);
        if (cur.dirty && cur.updatedAt === p.updatedAt) col(c).set(p.id, { ...cur, dirty: 0 });
      }
    }
    since = res.seq;
    return res;
  }
  /** Live records of a collection, sorted by id (to compare two devices). */
  const records = (c) => live([...col(c).values()]);
  const pending = () => Object.values(data).reduce((n, m) => n + [...m.values()].filter(r => r.dirty).length, 0);
  return { ...phone, edit, sync, records, pending };
}

function live(list) {
  return list.filter(r => !r.deleted).map(({ dirty, ...r }) => r).sort((a, b) => a.id.localeCompare(b.id));
}

/** Raw signed request built by hand (to tamper with it), node:crypto side. */
function signed(secret, method, pathname, { body, time = Date.now(), nonce = crypto.randomBytes(16).toString('hex'), sigKey, deviceId } = {}) {
  const keys = sc.deriveKeys(secret);
  const payload = body === undefined ? Buffer.alloc(0) : sc.encrypt(keys, Buffer.from(JSON.stringify(body)), `req|${method}|${pathname}|${nonce}`);
  const mac = sigKey || keys.macKey;
  const sig = crypto.createHmac('sha256', mac).update(sc.canonical(method, pathname, time, nonce, payload)).digest('hex');
  const headers = { 'X-RB-Time': String(time), 'X-RB-Nonce': nonce, 'X-RB-Sig': sig };
  if (deviceId) headers['X-RB-Device'] = deviceId;
  return { nonce, payload, headers, keys };
}

module.exports = { startPc, pairPhone, simPhone, live, signed, proto };
