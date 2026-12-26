import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Minus, Plus } from 'lucide-react';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { useBackHandler } from '../../lib/backButton.js';import { t } from '../../lib/i18n.js';
import ModalFrame from '../common/ModalFrame.jsx';

/**
 * Put copies of a stack somewhere: a box, a deck, lend them to someone, or
 * no location. A copy is in one place at a time.
 */
export default function MoveDialog({ stack, org, onMove, onClose }) {
  useBackHandler(true, onClose);
  const { boxes, decks, people } = org;
  const initial = stack.loanId ? 'loan' : stack.deckId ? 'deck' : stack.boxId ? 'box' : 'none';
  const [kind, setKind] = useState(initial === 'loan' ? 'none' : initial);
  const [qty, setQty] = useState(stack.quantity);
  const [boxId, setBoxId] = useState(stack.boxId || boxes.items[0]?.id || '');
  const [deckId, setDeckId] = useState(stack.deckId || decks.items[0]?.id || '');
  const [personId, setPersonId] = useState(people.items[0]?.id || '');
  const [newName, setNewName] = useState('');

  const name = getLocalizedName(stack.cardData, displayLanguage(stack.language));

  const confirm = () => {
    let place = { boxId: null, deckId: null, loanId: null };
    if (kind === 'box') {
      let id = boxId;
      if (id === '__new' || !id) {
        if (!newName.trim()) return;
        id = boxes.save({ name: newName.trim() }).id;
      }
      place.boxId = id;
    } else if (kind === 'deck') {
      if (!deckId) return;
      place.deckId = deckId;
    } else if (kind === 'loan') {
      let pid = personId;
      if (pid === '__new' || !pid) {
        if (!newName.trim()) return;
        pid = people.save({ name: newName.trim() }).id;
      }
      const loan = org.loans.save({
        personId: pid,
        startedAt: Date.now(),
        returnedAt: null,
        cardIds: Array(qty).fill(stack.cardData.id),
      });
      // A lent card keeps its deck (lending a deck), but leaves its box.
      place = { boxId: null, deckId: stack.deckId || null, loanId: loan.id };
    }
    onMove(stack, qty, place);
    onClose();
  };

  const tabs = [['none', t('boites.aucun')], ['box', t('boites.boite')], ['deck', t('matchs.deck_2')], ['loan', t('boites.preter')]];
  const selectClass = 'w-full h-9 bg-rift-800 border border-rift-600/40 rounded-lg text-sm text-rift-100 px-2 focus:outline-none focus:border-gold-500/60';

  // portail + z-[100] : au-dessus de la fiche carte (z-70)
  return createPortal(
    <ModalFrame onClose={onClose} label={t('boites.ranger') + ' ' + name + ' »'} className="z-[100] flex items-end sm:items-center justify-center p-4" backdropClassName="bg-black/70"
      panelClassName="w-full max-w-md bg-rift-800 border border-rift-600/40 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-rift-100 mr-auto truncate">{t('boites.ranger')} {name} »</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-rift-400 hover:bg-rift-700" aria-label={t('collection.fermer')}><X className="w-5 h-5" /></button>
        </div>

        <div className="flex gap-1.5">
          {tabs.map(([v, l]) => (
            <button key={v} onClick={() => { setKind(v); setNewName(''); }}
              className={`flex-1 py-1.5 rounded-lg text-xs border ${kind === v ? 'bg-gold-400/20 text-gold-400 border-gold-400/30' : 'text-rift-400 border-rift-600/30'}`}>
              {l}
            </button>
          ))}
        </div>

        {kind === 'none' && <p className="text-xs text-rift-400">{t('boites.les_exemplaires_n_auront_plus_d')}</p>}

        {kind === 'box' && (
          <div className="space-y-2">
            <select value={boxes.items.length ? boxId : '__new'} onChange={e => setBoxId(e.target.value)} className={selectClass}>
              {boxes.items.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              <option value="__new">{t('boites.nouvelle_boite')}</option>
            </select>
            {(boxId === '__new' || !boxes.items.length) && (
              <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder={t('boites.nom_de_la_boite_ex_boite')} className={selectClass} />
            )}
          </div>
        )}

        {kind === 'deck' && (
          decks.items.length ? (
            <select value={deckId} onChange={e => setDeckId(e.target.value)} className={selectClass}>
              {decks.items.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          ) : <p className="text-xs text-rift-400">{t('boites.aucun_deck_creez_en_un_dans')}</p>
        )}

        {kind === 'loan' && (
          <div className="space-y-2">
            <select value={people.items.length ? personId : '__new'} onChange={e => setPersonId(e.target.value)} className={selectClass}>
              {people.items.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="__new">{t('collection.nouvelle_personne')}</option>
            </select>
            {(personId === '__new' || !people.items.length) && (
              <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder={t('collection.nom_de_la_personne')} className={selectClass} />
            )}
          </div>
        )}

        {stack.quantity > 1 && (
          <div className="flex items-center gap-2 text-xs text-rift-300">
            <span className="mr-auto">{t('boites.nombre_d_exemplaires')}</span>
            <button onClick={() => setQty(q => Math.max(1, q - 1))} className="w-8 h-8 rounded-lg bg-rift-700 flex items-center justify-center"><Minus className="w-3 h-3" /></button>
            <span className="w-8 text-center font-mono text-rift-100">{qty}</span>
            <button onClick={() => setQty(q => Math.min(stack.quantity, q + 1))} className="w-8 h-8 rounded-lg bg-rift-700 flex items-center justify-center"><Plus className="w-3 h-3" /></button>
            <span className="text-rift-500">/ {stack.quantity}</span>
          </div>
        )}

        <button onClick={confirm} className="btn-primary w-full text-sm py-2.5 rounded-xl">{t('cercle.valider')}</button>
    </ModalFrame>,
    document.body,
  );
}
