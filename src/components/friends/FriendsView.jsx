import React, { useMemo, useState } from 'react';
import { Plus, Minus, X } from 'lucide-react';
import CardImage from '../common/CardImage.jsx';
import CardPicker from '../organize/CardPicker.jsx';
import { useDialog } from '../common/Dialog.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { usePrices, unitPrice, euro } from '../../lib/prices.js';
import { saveTextFile } from '../../lib/saveText.js';
import {
  buildMyList, parseFriendList, personForList, tradeMatches, tradeGap, listFileName, listDate,
  myListId, ownedByCard, inHandByCard, count, itemsValue, friendSources,
} from '../../lib/friendLists.js';
import { readSceaux, upsertSceau } from '../../lib/cercle.js';
import { parseSceau, SCEAU_FORMAT } from '../../lib/sceau.js';
import { isBorrow } from '../../lib/bourse.js';
import { t } from '../../lib/i18n.js';

/* Pièces d'« Échanges et amis » réutilisées par Prêts et échanges (ExchangeRoom, PC et téléphone). */

const NAME_KEY = 'rb.friends.myName';
const readName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
/** « liste du 12 nov. » / « sceau du 12 nov. » */
export const sourceDate = (src) => listDate(src?.exportedAt, src?.kind);
const cardsWord = (n) => `${n} carte${n > 1 ? 's' : ''}`;

/**
 * Fichiers d'amis : exporter ma liste, importer la liste OU le sceau d'un ami
 * (un seul bouton, le format est reconnu). `ver` change à chaque import de
 * sceau (rangés hors de `org`, dans le localStorage du Cercle).
 */
export function useListFiles({ org, scannedCards, wishlist, keep, notify }) {
  const { inform } = useDialog();
  const [name, setName] = useState(readName);
  const [ver, setVer] = useState(0);
  const exportList = async () => {
    const n = name.trim();
    if (!n) { await inform({ title: t('cercle.votre_nom'), message: t('cercle.indiquez_d_abord_le_nom_sous') }); return; }
    try { localStorage.setItem(NAME_KEY, n); } catch { /* ignore */ }
    const list = buildMyList({ name: n, stacks: scannedCards, wishItems: wishlist.items, keep, id: myListId() });
    try {
      const where = await saveTextFile(listFileName(n), JSON.stringify(list, null, 1), 'application/json');
      notify?.(t('cercle.liste_enregistree_en_double_cherchees', { cardsWord: cardsWord(count(list.haves)), cardsWord2: cardsWord(count(list.wants)), where }), 'success');
    } catch {
      await inform({ title: t('cercle.liste_non_enregistree'), message: t('cercle.le_fichier_n_a_pas_pu') });
    }
  };
  /** → the person id the file went to (null for a sceau matching nobody) */
  const importFile = async (file) => {
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error(t('cercle.fichier_trop_grand'));
      const text = await file.text();
      let format = null;
      try { format = JSON.parse(text)?.format; } catch { /* parseFriendList says it */ }
      if (format === SCEAU_FORMAT) {
        const seal = parseSceau(text);
        upsertSceau(seal);
        setVer(v => v + 1);
        const src = friendSources(org.people.items, readSceaux()).find(x => x.kind === 'sceau' && x.id === seal.id);
        notify?.(t('cercle.sceau_recu', { name: seal.name || t('echanges.ami') }), 'success');
        return src?.personId || null;
      }
      const list = parseFriendList(text);
      const { record, created } = personForList(org.people.items, list);
      const saved = org.people.save(record);
      const m = tradeMatches(saved.list, scannedCards, wishlist.items, keep);
      notify?.(`${created ? t('cercle.liste_ajoutee') : t('cercle.liste_mise_a_jour')} : ${saved.name} · ${cardsWord(count(m.forMe))} pour toi, ${cardsWord(count(m.forThem))} pour ${saved.name}`, 'success');
      return saved.id;
    } catch (err) {
      await inform({ title: t('cercle.fichier_non_importe'), message: err.message || t('cercle.fichier_illisible') });
      return null;
    }
  };
  return { name, setName, exportList, importFile, ver };
}

// ─── Calculateur ─────────────────────────────────────────────────────────
/**
 * calc = { personId, given, received, fromLoan } — `fromLoan` : the loan or
 * borrow turned into this trade (« il la garde » / « je la garde ») : its lent
 * copies count as « in hand » here, and saving the trade closes it (my lent
 * copies come back free, so applying the trade then removes them).
 */
export function Calculator({ calc, setCalc, scannedCards, collection, org, onOpen, onSaved, embedded = false }) {
  const { prices } = usePrices();
  const [picker, setPicker] = useState(null);
  const m = getMatcher();
  const owned = useMemo(() => ownedByCard(scannedCards), [scannedCards]);
  const loan = calc.fromLoan ? org.loans.byId.get(calc.fromLoan) : null;
  const inHand = useMemo(() => { // « je donne » : pas les cartes prêtées, sauf celles du prêt transformé
    const m = inHandByCard(scannedCards);
    if (loan && !isBorrow(loan)) for (const st of scannedCards) if (st.loanId === loan.id) m.set(st.cardData.id, (m.get(st.cardData.id) || 0) + st.quantity);
    return m;
  }, [scannedCards, loan]);
  const price = (id) => unitPrice(prices, id);
  const give = itemsValue(calc.given, price);
  const get = itemsValue(calc.received, price);
  const gap = tradeGap(give, get);
  const setQty = (side, cardId, q) => setCalc(c => {
    const rest = c[side].filter(i => i.cardId !== cardId);
    const cur = c[side].find(i => i.cardId === cardId);
    const item = { cardId, quantity: q };
    return { ...c, [side]: q > 0 ? (cur ? c[side].map(i => (i.cardId === cardId ? item : i)) : [...rest, item]) : rest };
  });
  const qtyOf = (side, id) => calc[side].find(i => i.cardId === id)?.quantity || 0;
  const save = () => {
    const now = Date.now();
    org.trades.save({ personId: calc.personId, date: now, given: calc.given, received: calc.received, applied: false, note: '', ...(loan ? { loanId: loan.id } : {}) });
    if (loan) {
      if (!isBorrow(loan)) collection.clearLocation('loanId', loan.id);
      org.loans.save({ ...loan, returnedAt: now, closedBy: 'trade' });
    }
    onSaved();
  };
  const column = (side, title) => (
    <section className="panel p-3 space-y-2 min-w-0">
      <div className="flex items-center gap-2">
        <h3 className="text-[14px] font-semibold text-rift-100 mr-auto">{title}</h3>
        <button onClick={() => setPicker(side)} className="btn-ghost min-h-[36px] px-2 text-[13px]"><Plus className="w-4 h-4" /> {t('collection.ajouter')}</button>
      </div>
      {calc[side].length === 0 && <p className="text-[12px] text-rift-500">{t('collection.aucune_carte')}</p>}
      {calc[side].map(i => {
        const c = m.getCardData(i.cardId);
        if (!c) return null;
        return (
          <div key={i.cardId} className="flex items-center gap-2">
            <button onClick={() => onOpen(c.id)} aria-label={t('collection.voir_la_carte')} className="w-8 flex-shrink-0 border border-rift-600/50"><CardImage cardData={c} /></button>
            <span className="flex-1 min-w-0">
              <span className="block text-[13px] text-rift-100 truncate">{getLocalizedName(c, displayLanguage())}</span>
              <span className="block text-[12px] text-rift-400">{euro(price(i.cardId))}</span>
            </span>
            <button onClick={() => setQty(side, i.cardId, i.quantity - 1)} aria-label={t('collection.un_de_moins')} className="w-8 h-8 flex items-center justify-center bg-rift-800 text-rift-300">{i.quantity > 1 ? <Minus className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}</button>
            <span className="w-5 text-center font-mono text-[13px] text-rift-100">{i.quantity}</span>
            <button onClick={() => setQty(side, i.cardId, i.quantity + 1)} disabled={side === 'given' && i.quantity >= (inHand.get(i.cardId) || 0)} aria-label={t('collection.un_de_plus')} className="w-8 h-8 flex items-center justify-center bg-rift-800 text-rift-300"><Plus className="w-3.5 h-3.5" /></button>
          </div>
        );
      })}
      <p className="flex justify-between border-t border-rift-600/40 pt-2 text-[13px] text-rift-300"><span>{t('valeur.total')}</span><span className="font-mono font-semibold text-rift-100">{euro(side === 'given' ? give : get)}</span></p>
    </section>
  );
  const empty = !calc.given.length && !calc.received.length;
  return (
    <div className={embedded ? 'space-y-3' : 'flex-1 overflow-y-auto pb-20'}><div className={embedded ? 'space-y-3' : 'px-4 pt-3 space-y-3 lg:px-8 lg:max-w-[1100px]'}>
      {loan && (
        <p className="text-[13px] text-gold-400 border border-dashed border-gold-500/50 bg-gold-500/10 px-3 py-2">
          {isBorrow(loan)
            ? t('cercle.vous_gardez_des_cartes_empruntees_en')
            : t('cercle.des_cartes_pretees_restent_chez_la')}
        </p>
      )}
      <label className="flex items-center gap-2 text-[13px] text-rift-300">
        {t('cercle.avec')}
        <select value={calc.personId || ''} onChange={e => setCalc(c => ({ ...c, personId: e.target.value || null }))}
          className="flex-1 max-w-[260px] h-10 bg-rift-800 border border-rift-600 text-[14px] text-rift-100 px-2">
          <option value="">{t('cercle.personne_non_precisee')}</option>
          {org.people.items.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <div className="grid gap-3 items-start sm:grid-cols-[1fr_auto_1fr] lg:gap-4">
        {column('given', t('collection.je_donne'))}
        <div className="flex items-center justify-center gap-3 sm:flex-col sm:gap-1 sm:pt-10" aria-live="polite">
          <span className={`hexagon w-[72px] h-[72px] flex flex-col items-center justify-center text-center ${gap.fair ? 'bg-state-ok/20 text-state-ok' : 'bg-state-warn/20 text-state-warn'}`}>
            <span className="font-mono text-[13px] font-semibold leading-tight">{gap.diff >= 0 ? '+' : '−'}{euro(Math.abs(gap.diff))}</span>
          </span>
          <span className={`text-[12px] text-center sm:max-w-[80px] ${gap.fair ? 'text-state-ok' : 'text-state-warn'}`}>{empty ? t('cercle.ecart') : gap.fair ? t('cercle.equilibre') : gap.diff > 0 ? 'tu reçois plus' : 'tu donnes plus'}</span>
        </div>
        {column('received', t('collection.je_recois'))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={save} disabled={empty} className="btn-primary min-h-[44px] px-5 text-sm">{t('cercle.enregistrer_l_echange')}</button>
        {!empty && <button onClick={() => setCalc(c => ({ ...c, given: [], received: [] }))} className="btn-ghost min-h-[44px] px-4 text-sm">{t('collection.tout_effacer')}</button>}
      </div>
      <p className="text-[12px] text-rift-400">{t('cercle.prix_cardmarket_du_jour_equilibre_moins')}</p>
      {picker && (
        <CardPicker title={picker === 'given' ? t('collection.carte_que_je_donne') : t('collection.carte_que_je_recois')} ownedByCard={picker === 'given' ? inHand : owned}
          countOf={(id) => qtyOf(picker, id)} lockOwned={picker === 'given'}
          onPick={(c) => setQty(picker, c.id, picker === 'given' ? Math.min(qtyOf(picker, c.id) + 1, inHand.get(c.id) || 0) : qtyOf(picker, c.id) + 1)} onClose={() => setPicker(null)} />
      )}
    </div></div>
  );
}
