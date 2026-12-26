// @ts-check
/**
 * Duplicate / delete a deck from anywhere (library tiles, editors). Pure, the
 * stores are given: tests/deckActions.test.mjs.
 */

/** The new record of a copy: the list only (no copies, loans, versions or board). */
export function duplicateFields(deck, name) {
  return {
    name,
    legendId: deck.legendId || null,
    championId: deck.championId || null,
    cards: (deck.cards || []).map(s => ({ ...s })),
    format: deck.format || 'standard',
    note: deck.note || '',
  };
}

/**
 * Deletes the deck, frees its copies and tombstones its board. Loans are left
 * as they are. Returns the « Annuler » function that puts everything back.
 */
export async function deleteDeck({ deck, decks, collection, loadBoards, putBoards }) {
  const copyIds = collection.copies.filter(c => c.deckId === deck.id).map(c => c.id);
  collection.clearLocation('deckId', deck.id);
  decks.remove(deck.id);
  // La planche du deck aussi : tombstone dans `boards` (PLAN-planche-deck.md § 3.1)
  const id = `deck:${deck.id}`;
  let board = null;
  try {
    board = (await loadBoards()).find(b => b.id === id) || null;
    const now = Date.now();
    await putBoards([{
      ...(board || { id, ref: { kind: 'deck', id: deck.id }, v: 1, items: [], layoutKey: '', createdAt: now }),
      id,
      deleted: true,
      updatedAt: now,
    }]);
  } catch (err) {
    console.error('[boards] remove failed:', err);
  }
  return () => {
    decks.save({ ...deck });
    collection.patchCopies(copyIds, { deckId: deck.id });
    if (board && !board.deleted) {
      putBoards([{ ...board, deleted: false, updatedAt: Date.now() }])
        .catch(err => console.error('[boards] restore failed:', err));
    }
  };
}
