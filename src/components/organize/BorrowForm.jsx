import { toastMsg as setMsg } from '../../lib/notify.js';
import React, { useMemo, useState } from 'react';

import CardPicker from './CardPicker.jsx';
import { borrowRecord, isoDay } from '../../lib/bourse.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { displayName } from '../../lib/cardLocale.js';
import { t } from '../../lib/i18n.js';

/**
 * « On me prête » : un emprunt se compose dans l'ensemble des cartes (pas seulement
 * celles de ma collection), avec la personne et le jour de retour. PC et téléphone.
 * `org` : { people, loans } ; `copies` : mes exemplaires (pour l'affichage « déjà possédée »).
 */
export default function BorrowForm({ org, copies, className = 'panel p-5', initial = null, onSaved, title = t('echanges.on_me_prete_des_cartes_2') }) {
  const { people, loans } = org;
  // initial = { personId, name, items } : « Juste emprunter » depuis Prêts et échanges
  const [personId, setPersonId] = useState(() => (initial ? initial.personId || '' : people.items[0]?.id || ''));
  const [newName, setNewName] = useState(() => (initial && !initial.personId ? initial.name || '' : ''));
  const [items, setItems] = useState(() => initial?.items || []); // [{ cardId, quantity }]
  const [day, setDay] = useState(() => isoDay(Date.now()));
  const [picking, setPicking] = useState(false);
  const owned = useMemo(() => {
    const m = new Map();
    for (const x of copies || []) if (!x.deleted) m.set(x.cardId, (m.get(x.cardId) || 0) + 1);
    return m;
  }, [copies]);
  const setQty = (cardId, q) => setItems(prev => (q > 0
    ? [...prev.filter(i => i.cardId !== cardId), { cardId, quantity: q }]
    : prev.filter(i => i.cardId !== cardId)));
  const add = (card) => setItems(prev => {
    const cur = prev.find(i => i.cardId === card.id)?.quantity || 0;
    return [...prev.filter(i => i.cardId !== card.id), { cardId: card.id, quantity: cur + 1 }];
  });
  const save = () => {
    if (!items.length) return;
    let pid = personId;
    if (!pid) {
      if (!newName.trim()) { setMsg(t('echanges.choisis_ou_ajoute_une_personne')); return; }
      pid = people.save({ name: newName.trim(), note: '' }).id;
    }
    loans.save(borrowRecord({ personId: pid, items, day }));
    setItems([]); setNewName(''); setMsg(t('echanges.emprunt_enregistre_2'));
    onSaved?.();
  };
  const nameOf = (id) => displayName(getMatcher().getCardData(id)) || '—';
  const n = items.reduce((s, i) => s + i.quantity, 0);
  return (
    <section className={`${className} space-y-3`}>
      {title && <h2 className="font-display text-[16px] font-bold text-gold-400">{title}</h2>}
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-[12px] font-bold uppercase tracking-[0.15em] text-rift-500">{t('echanges.preteur')}</span>
          <select value={personId} onChange={e => setPersonId(e.target.value)} className="input-field mt-1 h-10 w-full">
            {people.items.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="">{t('collection.nouvelle_personne')}</option>
          </select>
        </label>
        {!personId && (
          <label className="block">
            <span className="text-[12px] font-bold uppercase tracking-[0.15em] text-rift-500">{t('cartes.nom')}</span>
            <input value={newName} onChange={e => setNewName(e.target.value)} placeholder={t('collection.nom_de_la_personne')} className="input-field mt-1 h-10 w-full" />
          </label>
        )}
        <label className="block">
          <span className="text-[12px] font-bold uppercase tracking-[0.15em] text-rift-500">{t('echanges.soiree_retour_le')}</span>
          <input type="date" value={day} onChange={e => setDay(e.target.value)} className="input-field mt-1 h-10 w-full" />
        </label>
      </div>
      <div className="space-y-2">
        {items.map(i => (
          <div key={i.cardId} className="flex items-center gap-3 text-sm text-rift-200">
            <span className="mr-auto truncate">{nameOf(i.cardId)}</span>
            <button type="button" className="btn h-8 w-8 p-0" onClick={() => setQty(i.cardId, i.quantity - 1)} aria-label={t('collection.un_de_moins')}>−</button>
            <span className="w-6 text-center font-bold">{i.quantity}</span>
            <button type="button" className="btn h-8 w-8 p-0" onClick={() => setQty(i.cardId, i.quantity + 1)} aria-label={t('collection.un_de_plus')}>+</button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" className="btn" onClick={() => setPicking(true)}>＋ {t('echanges.choisir_des_cartes')}</button>
        <span className="text-sm text-rift-400">{n} {t('collection.carte')}{n > 1 ? 's' : ''}</span>
        <span className="flex-1" />
        <button type="button" className="btn-primary h-9 px-4 text-sm" disabled={!items.length} onClick={save}>{t('echanges.enregistrer_l_emprunt')}</button>
      </div>
      {picking && (
        <CardPicker title={t('echanges.cartes_pretees_toutes_les_cartes')} ownedByCard={owned} countOf={(id) => items.find(i => i.cardId === id)?.quantity || 0}
          onPick={add} onClose={() => setPicking(false)} />
      )}
    </section>
  );
}
