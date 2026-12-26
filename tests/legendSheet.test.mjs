// @needs-private-files (scripts/run-tests.mjs: set aside in a public copy of the repository)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { legendVersionsFromCodes, autoPhases, versionOwnership } from '../src/lib/legendSheet.js';
import { loadCatalog } from './helpers.mjs';

test('legend versions share a 90% core and split on a 30–70% discriminator', async () => {
  const catalog=await loadCatalog(), getCard=id=>catalog.getCardData(id);
  const id='ogn-010-298', card=getCard(id);
  const codes=Array.from({length:10},(_,i)=>`M:${id}.2,ogn-011-298,${i<5?'ogn-012-298':'ogn-013-298'}`);
  const versions=legendVersionsFromCodes(codes,getCard);
  assert.equal(versions.length,2);
  assert.equal(versions.reduce((n,x)=>n+x.n,0),10);
  assert.ok(card);
});

test('automatic phases and ownership handle empty data safely', () => {
  assert.deepEqual(autoPhases([],()=>null).map(x=>x.key),['debut','milieu','fin']);
  assert.equal(versionOwnership(null,()=>0,{},()=>null),null);
});
