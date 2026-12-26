// Dupliquer / supprimer un deck (src/lib/deckActions.js) ; versions renommées et supprimées.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { duplicateFields, deleteDeck } = await import('../src/lib/deckActions.js');
const { saveVersion, renameVersion, deleteVersion } = await import('../src/lib/deckVersions.js');

const deck = {
  id: 'd1', name: 'Jinx', legendId: 'L', championId: 'C', format: 'standard', note: 'n',
  cards: [{ cardId: 'C', zone: 'main', quantity: 1 }], versions: [{ n: 1 }], createdAt: 1,
};

function stores(boardItems) {
  const records = new Map([[deck.id, deck]]);
  const copies = [{ id: 'a', deckId: 'd1', loanId: 'x' }, { id: 'b', deckId: 'd1' }, { id: 'c', deckId: 'd2' }];
  const boards = new Map(boardItems.map(b => [b.id, b]));
  return {
    records, copies, boards,
    decks: { remove: (id) => records.delete(id), save: (r) => records.set(r.id, r) },
    collection: {
      copies,
      clearLocation: (field, id) => copies.forEach(c => { if (c[field] === id) c[field] = null; }),
      patchCopies: (ids, patch) => copies.forEach(c => { if (ids.includes(c.id)) Object.assign(c, patch); }),
    },
    loadBoards: async () => [...boards.values()].filter(b => !b.deleted),
    putBoards: async (list) => list.forEach(b => boards.set(b.id, b)),
  };
}

test('dupliquer : la liste seulement, ni id ni versions', () => {
  const d = duplicateFields(deck, 'Jinx (copie)');
  assert.equal(d.name, 'Jinx (copie)');
  assert.equal(d.id, undefined);
  assert.equal(d.versions, undefined);
  assert.deepEqual(d.cards, deck.cards);
  assert.notEqual(d.cards[0], deck.cards[0]);
  assert.deepEqual([d.legendId, d.championId, d.format, d.note], ['L', 'C', 'standard', 'n']);
});

test('supprimer puis annuler : deck, exemplaires et planche reviennent, le prêt reste', async () => {
  const s = stores([{ id: 'deck:d1', items: [1] }]);
  const undo = await deleteDeck({ deck, ...s });
  assert.equal(s.records.has('d1'), false);
  assert.deepEqual(s.copies.map(c => c.deckId), [null, null, 'd2']);
  assert.equal(s.copies[0].loanId, 'x');
  assert.equal(s.boards.get('deck:d1').deleted, true);
  undo();
  assert.deepEqual(s.records.get('d1'), deck);
  assert.deepEqual(s.copies.map(c => c.deckId), ['d1', 'd1', 'd2']);
  assert.equal(s.boards.get('deck:d1').deleted, false);
  assert.deepEqual(s.boards.get('deck:d1').items, [1]);
});

test('versions : renommer, supprimer, un numéro supprimé ne sert plus', () => {
  let d = saveVersion(saveVersion({ cards: [] }, 'a'), 'b');
  d = renameVersion(d, 1, ' Nouveau ');
  assert.equal(d.versions[0].name, 'Nouveau');
  d = deleteVersion(d, 2);
  assert.deepEqual(d.versions.map(v => v.n), [1]);
  assert.equal(saveVersion(d).versions.at(-1).n, 3);
});
