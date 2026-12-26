import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSaved, saveSearch, renameSearch, deleteSearch, viewPatch, missingSets } from '../src/lib/savedSearches.js';

const store = () => { const d = new Map(); return { getItem: k => d.get(k) ?? null, setItem: (k, v) => d.set(k, String(v)) }; };

test('S13: save, rename, apply and delete a search with its filters', () => {
  const s = store();
  const a = saveSearch({ query: 's:ogn rare', ownership: 'missing', sort: 'name', grouped: false, scroll: 40 }, ' Mes rares ', s, 1);
  assert.equal(a.name, 'Mes rares');
  assert.deepEqual(viewPatch(a), { query: 's:ogn rare', ownership: 'missing', sort: 'name', grouped: false, scroll: 0 });
  assert.equal(saveSearch({ query: 'x' }, '   ', s), null);
  saveSearch({ query: 'y' }, 'mes rares', s, 2); // same name: replaced, not duplicated
  assert.equal(readSaved(s).length, 1);
  const id = readSaved(s)[0].id;
  assert.equal(renameSearch(id, 'Autre', s), true);
  assert.equal(readSaved(s)[0].name, 'Autre');
  assert.equal(deleteSearch(id, s), true);
  assert.deepEqual(readSaved(s), []);
});

test('S13: a removed set is reported; separate storages never mix', () => {
  assert.deepEqual(missingSets({ query: 's:ogn,old rare' }, ['OGN', 'SFD']), ['old']);
  assert.deepEqual(missingSets({ query: '-s:old' }, ['ogn']), []);
  const one = store(), two = store();
  saveSearch({ query: 'a' }, 'A', one);
  assert.equal(readSaved(two).length, 0);
});
