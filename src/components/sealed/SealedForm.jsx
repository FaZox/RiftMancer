import { sealedMainProducts } from '../../lib/sealedCatalog.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../common/useFocusTrap.js';
import { useBackHandler } from '../../lib/backButton.js';
import { currencySymbol } from '../../lib/currency.js';
import { normalizeSealed, isValidSealed, normName, moneyText, moneyValue, SEALED_KINDS } from '../../lib/sealed.js';
import { productRecord } from '../../lib/sealedVault.js';
import { kindLabel } from './SealedBox.jsx';
import WaxSeal from './WaxSeal.jsx';
import { t } from '../../lib/i18n.js';

const LANGS = ['FR', 'EN', 'DE', 'ES', 'IT', 'CN'];
const EMPTY = { qty: 1, lang: '', condition: 'intact', location: '', paid: '', fees: '', paidAt: '', status: 'stock', deposit: '', dueAt: '', targetPrice: '', sealedNote: '', value: '' };
const MONEY = ['value', 'paid', 'fees', 'deposit', 'targetPrice']; // saisis dans la devise d'affichage, stockés en euros

/**
 * Ajout / modification d'un produit : choix dans le catalogue (recherche), puis quantité, langue, état, rangement,
 * prix payé, frais, date, statut (stock / précommande). Fenêtre au-dessus de la page (Échap ou retour = annuler). `quick` (« Je l'ai ») : le curseur arrive sur le prix payé, Entrée enregistre. Repli « produit hors catalogue » : type, extension, nom, valeur.
 */
export default function SealedForm({ catalog, initial, quick = false, onSave, onCancel, onDelete }) {
  const editing = !!initial?.id;
  const start = initial ? { ...EMPTY, ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])) } : { ...EMPTY };
  for (const k of MONEY) start[k] = moneyText(initial?.[k]);
  const [f, setF] = useState(start);
  const [free, setFree] = useState(!!initial && !initial.cmProductId);
  const [q, setQ] = useState('');
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  const product = f.cmProductId ? catalog?.[f.cmProductId] : null;

  const results = useMemo(() => {
    const n = normName(q);
    if (!n) return [];
    return Object.entries(sealedMainProducts(catalog)).filter(([, p]) => normName(p.name).includes(n) || normName(p.nameFr).includes(n)).slice(0, 12);
  }, [q, catalog]);

  const pick = (id, p) => { const r = productRecord(p, Number(id)); for (const k of MONEY) delete r[k]; setF(x => ({ ...x, ...r, qty: x.qty || 1, lang: x.lang || r.lang || '' })); setQ(''); setFree(false); };
  const submit = (e) => {
    e.preventDefault();
    if (!isValidSealed(f)) return;
    const euros = Object.fromEntries(MONEY.map(k => [k, moneyValue(f[k], initial?.[k])]));
    const rec = normalizeSealed({ ...f, ...euros, wanted: false });
    onSave({ ...(editing ? { id: initial.id } : {}), ...rec, ...(initial?.wanted && !(rec.qty > 0) ? { wanted: true } : {}) });
  };
  const sym = currencySymbol();
  const ref = useRef(null);
  useFocusTrap(true, ref);
  useBackHandler(true, () => { onCancel(); return true; });
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onCancel(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const title = editing ? t('collection.modifier') : quick ? t('collection.ch_je_l_ai') : t('collection.ajouter_un_produit_scelle');
  const productName = product ? product.nameFr || product.name : f.name;
  return (
    <div className="sheet-back">
    <form ref={ref} className="sheet seal-form" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit}>
      <header className="sheet-head">
        <WaxSeal size={110} code={f.set || '—'} text="" pct={100} color="rgb(var(--p-gold-400))" />
        <h1>{title}</h1>
        {productName && <div className="ital">{productName}</div>}
      </header>
      <section className="sheet-body">
        {!product && !free && (
          <>
            <label>{t('collection.ch_choisir_produit')}
              <input value={q} onChange={e => setQ(e.target.value)} autoFocus placeholder={t('collection.ch_rechercher')} />
            </label>
            {results.length > 0 && (
              <div className="results" role="list">
                {results.map(([id, p]) => <button key={id} type="button" role="listitem" onClick={() => pick(id, p)}>{p.nameFr || p.name}{p.lang ? ` (${p.lang})` : ''} · {kindLabel(p.kind)}{p.set ? ` · ${p.set}` : ''}</button>)}
              </div>
            )}
            {q && !results.length && <div className="vault-empty">{t('collection.ch_aucun_resultat')}</div>}
            <button type="button" className="plain" onClick={() => setFree(true)}>{t('collection.ch_produit_hors_catalogue')}</button>
          </>
        )}
        {product && !editing && <button type="button" className="plain" onClick={() => setF(x => ({ ...x, cmProductId: '', name: '' }))}>{t('collection.ch_changer_produit')}</button>}
        {free && !product && (
          <div className="two">
            <label>{t('cartes.type')}<select value={f.kind || 'autre'} onChange={set('kind')}>{SEALED_KINDS.map(k => <option key={k} value={k}>{kindLabel(k)}</option>)}</select></label>
            <label>{t('collection.extension')}<input value={f.set} onChange={set('set')} placeholder="OGN" /></label>
            <label>{t('cartes.nom')}<input value={f.name} onChange={set('name')} required /></label>
            <label>{t('collection.ch_valeur_manuelle')} ({sym})<input inputMode="decimal" value={f.value} onChange={set('value')} /></label>
          </div>
        )}
        {(product || free) && (
          <>
            <div className="two">
              <label>{t('cartes.quantite')}<input type="number" min="0" inputMode="numeric" value={f.qty} onChange={set('qty')} /></label>
              <label>{t('collection.prix_paye_unite')} ({sym})<input inputMode="decimal" value={f.paid} data-dialog-main={quick || undefined} onChange={set('paid')} /></label>
            </div>
            <details open={editing || undefined}>
              <summary>{t('collection.plus_de_details')}</summary>
              <div className="two">
                <label>{t('collection.ch_langue')}<select value={f.lang} onChange={set('lang')}><option value="">—</option>{LANGS.map(l => <option key={l} value={l}>{l}</option>)}</select></label>
                <label>{t('collection.ch_etat')}<select value={f.condition} onChange={set('condition')}>
                  <option value="intact">{t('collection.ch_etat_intact')}</option><option value="abime">{t('collection.ch_etat_abime')}</option><option value="ouvert-garde">{t('collection.ch_etat_ouvert_garde')}</option></select></label>
                <label>{t('collection.ch_rangement')}<input value={f.location} onChange={set('location')} maxLength={60} /></label>
                <label>{t('collection.ch_frais')} ({sym})<input inputMode="decimal" value={f.fees} onChange={set('fees')} /></label>
                <label>{t('collection.date_d_achat')}<input type="date" value={f.paidAt || ''} onChange={set('paidAt')} /></label>
                <label>{t('collection.ch_prix_cible')} ({sym})<input inputMode="decimal" value={f.targetPrice} onChange={set('targetPrice')} /></label>
                <label>{t('collection.ch_statut')}<select value={f.status} onChange={set('status')}>
                  <option value="stock">{t('collection.ch_en_stock')}</option><option value="preorder">{t('collection.ch_precommande')}</option></select></label>
                {f.status === 'preorder' && <>
                  <label>{t('collection.ch_acompte')} ({sym})<input inputMode="decimal" value={f.deposit} onChange={set('deposit')} /></label>
                  <label>{t('collection.ch_arrivee_prevue')}<input type="date" value={f.dueAt || ''} onChange={set('dueAt')} /></label>
                </>}
                <label className="wide">{t('collection.note')}<input value={f.sealedNote} onChange={set('sealedNote')} /></label>
              </div>
            </details>
          </>
        )}
      </section>
      <footer className="sheet-foot">
        {(product || free) && <button type="submit" className="cta">{t('collection.enregistrer').toUpperCase()}</button>}
        <button type="button" className="plain" onClick={onCancel}>{t('collection.annuler')}</button>
        {editing && onDelete && <button type="button" className="plain" onClick={onDelete}>{t('collection.supprimer')}</button>}
      </footer>
    </form>
    </div>
  );
}
