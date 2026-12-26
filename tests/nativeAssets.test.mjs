// Images des cartes sur le téléphone : ne jamais pointer vers un fichier absent (fonds CSS sans secours).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { bestImage } = await import('../src/lib/nativeAssets.js');

test('grande image reçue du PC, sinon miniature reçue, sinon miniature de l’appli', () => {
  const have = { cards: new Set(['a.webp']), thumbs: new Set(['a.webp', 'b.webp']) };
  assert.equal(bestImage('a', have), 'cards');
  assert.equal(bestImage('b', have), 'thumbs');
  assert.equal(bestImage('c', have), 'bundled');
});
