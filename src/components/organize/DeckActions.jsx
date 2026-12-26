/**
 * Deck actions shared by the libraries (PC tiles, compact list, rack; phone
 * list) and the two editors: the « ⋯ » menu and the hook behind it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Copy, FolderOpen, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import Dialog, { useDialog } from '../common/Dialog.jsx';
import Sheet from '../common/Sheet.jsx';
import { BOARDS, loadRecords, putRecords } from '../../lib/collectionDB.js';
import { deleteDeck, duplicateFields } from '../../lib/deckActions.js';
import { offerUndo } from '../../lib/undo.js';
import { isBorrow } from '../../lib/bourse.js';
import { usePcInterface } from '../../lib/pcInterface.js';
import { t } from '../../lib/i18n.js';

export function useDeckActions({ decks, org, collection }) {
  const { ask } = useDialog();
  const rename = (deck, name) => { if (name.trim()) decks.save({ id: deck.id, name: name.trim() }); };
  const duplicate = (deck) => decks.save(duplicateFields(deck, t('decks.nom_copie', { name: deck.name })));
  const remove = async (deck, onDone) => {
    const lent = org.loans.items.some(l => !isBorrow(l) && l.deckId === deck.id && !l.returnedAt);
    const message = t('decks.ses_exemplaires_redeviennent_sans');
    if (!(await ask({
      title: t('decks.supprimer_le_deck_2', { name: deck.name }),
      message: lent ? `${message} ${t('decks.ce_deck_est_prete_le_pret_reste')}` : message,
      confirmLabel: t('collection.supprimer'), destructive: true,
    }))) return;
    const undo = await deleteDeck({
      deck, decks, collection,
      loadBoards: () => loadRecords(BOARDS),
      putBoards: (records) => putRecords(BOARDS, records),
    });
    offerUndo({ message: t('decks.deck_supprime_nom', { name: deck.name }), run: undo });
    onDone?.();
  };
  return { rename, duplicate, remove };
}

/** « ⋯ » on a deck of a library: a small menu on the PC, a sheet on the phone. */
export function DeckMenu({ deck, actions, onOpen, className = '' }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(null); // string while renaming
  const ref = useRef(null);
  useEffect(() => {
    if (!open || !usePcInterface) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const run = (fn) => () => { setOpen(false); fn(); };
  const submit = () => { actions.rename(deck, name); setName(null); };
  const items = (
    <>
      <button type="button" onClick={run(onOpen)}><FolderOpen size={16} aria-hidden="true" /> {t('decks.ouvrir')}</button>
      <button type="button" onClick={run(() => setName(deck.name))}><Pencil size={16} aria-hidden="true" /> {t('decks.renommer')}</button>
      <button type="button" onClick={run(() => actions.duplicate(deck))}><Copy size={16} aria-hidden="true" /> {t('decks.dupliquer')}</button>
      <button type="button" className="danger" onClick={run(() => actions.remove(deck))}><Trash2 size={16} aria-hidden="true" /> {t('collection.supprimer')}</button>
    </>
  );
  return (
    <span ref={ref} className={`deck-menu ${className}`}>
      <button type="button" className="deck-menu-btn" aria-label={t('decks.actions_du_deck', { name: deck.name })}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <MoreHorizontal size={20} aria-hidden="true" />
      </button>
      {usePcInterface
        ? open && <div className="deck-menu-list" role="menu">{items}</div>
        : <Sheet open={open} onClose={() => setOpen(false)} title={deck.name}><div className="deck-menu-sheet">{items}</div></Sheet>}
      <Dialog open={name !== null} title={t('decks.renommer_le_deck')} confirmLabel={t('collection.enregistrer')} onConfirm={submit} onCancel={() => setName(null)}>
        <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input className="input-field w-full" autoFocus value={name ?? ''} aria-label={t('decks.nom_du_deck')} onChange={(e) => setName(e.target.value)} />
        </form>
      </Dialog>
    </span>
  );
}
