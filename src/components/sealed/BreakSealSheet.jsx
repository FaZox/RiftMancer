import React, { useEffect, useRef, useState } from 'react';
import { currencySymbol, money } from '../../lib/currency.js';
import { realizedGain, moneyValue } from '../../lib/sealed.js';
import { t } from '../../lib/i18n.js';
import WaxSeal from './WaxSeal.jsx';

const ICON = {
  vendu: 'M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3S9.5 10.5 12 12s4.5 1.8 4.5 4-2 3.5-4.5 3.5-4.5-1.5-4.5-3.5',
  echange: 'M4 8h14l-4-4M20 16H6l4 4',
  offert: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0',
  ouvert: 'M3 10l9-4 9 4v9l-9 4-9-4zM3 10l9 4 9-4M12 14v9M7 4l5 2 5-2',
};
const KINDS = ['vendu', 'echange', 'offert', 'ouvert'];
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Feuille « Briser le sceau » (écran F) : la sortie d'un exemplaire du stock — vendu, échangé, offert ou ouvert.
 * `onConfirm({ kind, price, fees, at, note, scan })` ; Échap ou fond = fermer ; focus piégé dans la feuille.
 */
export default function BreakSealSheet({ item, index = 1, onClose, onConfirm }) {
  const [kind, setKind] = useState('vendu');
  const [price, setPrice] = useState('');
  const [fees, setFees] = useState('');
  const [note, setNote] = useState('');
  const [at, setAt] = useState(today());
  const [scan, setScan] = useState(true);
  const ref = useRef(null);
  const sym = currencySymbol();

  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector('button')?.focus();
    return () => prev?.focus?.();
  }, []);
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const f = [...ref.current.querySelectorAll('button:not([disabled]),input,select')];
    if (!f.length) return;
    const first = f[0]; const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const priceNum = moneyValue(price); // en euros
  const feesNum = moneyValue(fees);
  const gain = realizedGain({ kind: 'vendu', price: priceNum, fees: feesNum, paidUnit: item.paid });
  const label = { vendu: t('collection.bk_vendu'), echange: t('collection.bk_echange'), offert: t('collection.bk_offert'), ouvert: t('collection.bk_ouvert') };
  const cta = { vendu: t('collection.bk_cta_vendu'), echange: t('collection.bk_cta_echange'), offert: t('collection.bk_cta_offert'), ouvert: scan ? t('collection.bk_cta_ouvert') : t('collection.bk_cta_ouvert_seul') };
  const submit = (e) => {
    e.preventDefault();
    onConfirm({ kind, price: kind === 'vendu' ? priceNum : null, fees: kind === 'vendu' ? feesNum : null, at, note, scan: kind === 'ouvert' && scan });
  };

  return (
    <div className="sheet-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form ref={ref} className="sheet" role="dialog" aria-modal="true" aria-label={t('collection.ch_briser')} onKeyDown={onKey} onSubmit={submit}>
        <header className="sheet-head">
          <WaxSeal size={110} code={item.set || '—'} text="" pct={0} color="rgb(var(--p-red-400))" cracked />
          <h1>{t('collection.ch_briser')}</h1>
          <div className="ital">{t('collection.bk_ligne', { name: item.name, n: index })}{item.paid != null ? ` · ${t('collection.bk_paye', { price: money(item.paid, 2) })}` : ''}</div>
        </header>
        <fieldset className="sheet-kinds">
          <legend className="sr-only">{t('collection.bk_pourquoi')}</legend>
          {KINDS.map(k => (
            <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? 'on' : undefined} onClick={() => setKind(k)}>
              <span><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[k]} /></svg></span>
              {label[k]}
            </button>
          ))}
        </fieldset>
        <section className="sheet-body">
          {kind === 'vendu' && (
            <div className="deed">
              <div className="cap">{t('collection.bk_acte_vente')}</div>
              <div className="two">
                <label>{t('collection.bk_vendu_pour')} ({sym})<input className="mono" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} /></label>
                <label>{t('collection.ch_frais')} ({sym})<input className="mono" inputMode="decimal" value={fees} onChange={e => setFees(e.target.value)} /></label>
              </div>
              <div className="gain"><span className="ital">{t('collection.bk_plus_value')}</span><span className={gain == null ? 'unk' : `mono ${gain < 0 ? 'down' : 'up'}`}>{gain != null ? `${gain > 0 ? '+' : ''}${money(gain, 2)}` : item.paid == null ? t('collection.bk_paye_inconnu') : '—'}</span></div>
            </div>
          )}
          {kind === 'echange' && (
            <div className="plainbox"><label>{t('collection.bk_echange_contre')}<input value={note} onChange={e => setNote(e.target.value)} placeholder={t('collection.bk_echange_ph')} /></label></div>
          )}
          {kind === 'offert' && (
            <div className="plainbox"><p className="ital">{t('collection.bk_offert_txt')}</p><label>{t('collection.note')}<input value={note} onChange={e => setNote(e.target.value)} /></label></div>
          )}
          {kind === 'ouvert' && (
            <div className="plainbox"><p className="ital">{t('collection.bk_ouvert_txt')}</p>
              <label className="chk"><input type="checkbox" checked={scan} onChange={e => setScan(e.target.checked)} />{t('collection.bk_scanner')}</label></div>
          )}
          <label className="dt">{t('collection.bk_date')}<input type="date" value={at} onChange={e => setAt(e.target.value)} /></label>
        </section>
        <footer className="sheet-foot">
          <button type="submit" className="cta">{cta[kind].toUpperCase()}</button>
          <button type="button" className="plain" onClick={onClose}>{t('collection.bk_fermer')}</button>
        </footer>
      </form>
    </div>
  );
}
