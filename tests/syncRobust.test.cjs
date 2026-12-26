/* Sync robustness: conflicts, interrupted syncs, large volume. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startPc, simPhone, live, signed } = require('./syncHelpers.cjs');

const wish = (quantity, updatedAt) => ({ id: 'wish:ogn-001-298', cardId: 'ogn-001-298', quantity, updatedAt, deleted: false });
const deck = (name, updatedAt, id = 'd1') => ({ id, name, cards: [{ cardId: 'ogn-001-298', n: 3 }], updatedAt, deleted: false });
const copy = (id, updatedAt, extra = {}) => ({ id, cardId: 'ogn-001-298', language: 'English', condition: 'NM', foil: false, updatedAt, deleted: false, ...extra });

const same = (pc, phone, ...cols) => {
  for (const c of cols) assert.deepEqual(phone.records(c), live(pc.store.load(c)), c);
};

for (const winner of ['pc', 'phone']) {
  test(`conflict: same card quantity and same deck edited on both sides, ${winner} edited last`, async () => {
    const pc = await startPc();
    const phone = await simPhone(pc);
    const t = Date.now() - 10000;
    phone.edit('wishlist', wish(1, t));
    phone.edit('decks', deck('Deck', t), deck('Autre', t, 'd2'));
    await phone.sync();

    const [tPc, tPhone] = winner === 'pc' ? [t + 2000, t + 1000] : [t + 1000, t + 2000];
    pc.store.putLocal('wishlist', [wish(2, tPc)]);
    pc.store.putLocal('decks', [deck('PC', tPc)]);
    pc.store.putLocal('copies', [copy('from-pc', tPc)]);
    phone.edit('wishlist', wish(3, tPhone));
    phone.edit('decks', deck('Phone', tPhone), deck('Autre modifié', tPhone, 'd2'));
    phone.edit('copies', copy('from-phone', tPhone));
    const res = await phone.sync();

    same(pc, phone, 'copies', 'wishlist', 'decks');
    assert.equal(phone.records('wishlist')[0].quantity, winner === 'pc' ? 2 : 3);
    assert.deepEqual(phone.records('decks').map(d => d.name), [winner === 'pc' ? 'PC' : 'Phone', 'Autre modifié']);
    assert.deepEqual(phone.records('copies').map(r => r.id), ['from-pc', 'from-phone']); // nothing lost
    assert.deepEqual(res.conflicts.map(c => [c.id, c.kept]).sort(), [['d1', winner], ['wish:ogn-001-298', winner]]);
    assert.equal(phone.pending(), 0);
    pc.close();
  });
}

/** A PC and a phone which both have changes to exchange. */
async function scenario() {
  const pc = await startPc();
  const phone = await simPhone(pc);
  const t = Date.now() - 10000;
  phone.edit('copies', copy('shared', t));
  await phone.sync();
  pc.store.putLocal('copies', [copy('shared', t + 1000, { deleted: true }), copy('pc-1', t + 1000)]);
  pc.store.putLocal('decks', [deck('PC', t + 1000)]);
  phone.edit('copies', copy('phone-1', t + 2000), copy('phone-2', t + 2000));
  phone.edit('wishlist', wish(2, t + 2000));
  return { pc, phone };
}

function assertComplete(pc, phone) {
  same(pc, phone, 'copies', 'wishlist', 'decks');
  assert.deepEqual(phone.records('copies').map(r => r.id), ['pc-1', 'phone-1', 'phone-2']);
  assert.equal(phone.records('wishlist').length, 1);
  assert.equal(phone.records('decks').length, 1);
  assert.equal(phone.pending(), 0);
}

test('cut: the request never reaches the PC, then sync again', async () => {
  const { pc, phone } = await scenario();
  await assert.rejects(phone.sync({ fetchFn: async () => { throw new TypeError('fetch failed'); } }));
  assert.equal(phone.pending(), 3);
  await phone.sync();
  assertComplete(pc, phone);
  pc.close();
});

test('cut: the upload stops half way, the PC writes nothing', async () => {
  const { pc, phone } = await scenario();
  const before = pc.store.seq;
  const q = signed(phone.deviceKey, 'POST', '/api/sync', { deviceId: phone.deviceId, body: { since: 0, push: { copies: [copy('half', Date.now())] } } });
  await new Promise((resolve) => {
    const req = http.request(pc.base + '/api/sync', { method: 'POST', headers: { ...q.headers, 'Content-Length': q.payload.length } });
    req.on('error', () => {});
    req.on('close', resolve);
    req.write(q.payload.subarray(0, q.payload.length >> 1), () => setTimeout(() => req.destroy(), 30));
  });
  await new Promise(r => setTimeout(r, 30));
  assert.equal(pc.store.seq, before);
  await phone.sync();
  assertComplete(pc, phone);
  pc.close();
});

test('cut: the PC stored the changes but the answer is lost, then sync again', async () => {
  const { pc, phone } = await scenario();
  await assert.rejects(phone.sync({ fetchFn: async (url, o) => {
    await (await fetch(url, o)).arrayBuffer();
    throw new TypeError('connection reset');
  } }));
  assert.equal(pc.store.count('copies'), 3); // already on the PC
  assert.equal(phone.pending(), 3); // the phone does not know it
  await phone.sync();
  assertComplete(pc, phone);
  assert.equal(pc.store.count('copies'), 3);
  pc.close();
});

test('volume: 5,000 copies and 100 decks, up to the PC and down to a second phone', async () => {
  const pc = await startPc();
  const a = await simPhone(pc, 'A');
  const b = await simPhone(pc, 'B');
  const t = Date.now() - 10000;
  const cards = Array.from({ length: 40 }, (_, i) => ({ cardId: `ogn-${String(i).padStart(3, '0')}-298`, n: 1 }));
  a.edit('copies', ...Array.from({ length: 5000 }, (_, i) => copy(`c${i}`, t, { boxId: 'box-1', deckId: null, createdAt: t })));
  a.edit('decks', ...Array.from({ length: 100 }, (_, i) => ({ ...deck(`Deck ${i}`, t, `d${i}`), cards })));
  const start = Date.now();
  await a.sync();
  await b.sync();
  const ms = Date.now() - start;
  assert.ok(ms < 10000, `${ms} ms`);
  assert.equal(pc.store.count('copies'), 5000);
  assert.equal(pc.store.count('decks'), 100);
  same(pc, a, 'copies', 'decks');
  same(pc, b, 'copies', 'decks');
  assert.equal(a.pending(), 0);
  pc.close();
});
