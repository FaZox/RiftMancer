/**
 * Mode rafale (lot L8) : pastille « n à revoir » et écran de revue de fin de lot.
 * Clavier : 1, 2, 3 choisissent un candidat, Entrée accepte le premier,
 * Suppr écarte, flèches pour changer de carte, Échap ferme.
 */
import React, { useEffect, useState } from 'react';

import CardImage from '../common/CardImage.jsx';
import CardPicker from '../organize/CardPicker.jsx';

import { acceptAllPlan, nextIndex } from '../../lib/scanReview.js';
import { getLocalizedName } from '../../lib/cardLocale.js';
import { t } from '../../lib/i18n.js';
import { asButton } from '../../lib/a11yProps.js';

const NO_OWNED = new Map();

/** Réglage rafale + compteur visible. */
export function BurstChip({ enabled, onToggle, count, onReview }) {
  return (
    <span className="optrow" style={{ flex: '0 0 auto', gap: 'var(--space-1)' }}>
      {t('scanner.rafale')}
      <button className={`tg ${enabled ? 'on' : ''}`} onClick={onToggle} aria-label={t('scanner.mode_rafale')} aria-pressed={!!enabled} />
      {count > 0 && (
        <button className="btn" onClick={onReview} aria-live="polite">{t('scanner.a_revoir', { n: count })}</button>
      )}
    </span>
  );
}

export default function ScanReview({ burst, onManualAdd, language, onClose }) {
  const { queue, summary } = burst;
  const [sel, setSel] = useState(0);
  const [searching, setSearching] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const idx = Math.min(sel, Math.max(queue.length - 1, 0));
  const item = queue[idx];

  const pick = (it, cardData) => { onManualAdd(cardData); burst.resolve(it.id); setSel(nextIndex(queue.length, idx)); };
  const discard = (it) => { burst.discard(it.id); setSel(nextIndex(queue.length, idx)); };
  const acceptAll = () => {
    const { accept } = acceptAllPlan(queue);
    accept.forEach(a => onManualAdd(a.cardData));
    burst.resolveMany(accept.map(a => a.id));
    setConfirmAll(false);
  };
  const plan = acceptAllPlan(queue);

  useEffect(() => {
    const onKey = (e) => {
      if (searching) return;
      if (e.key === 'Escape') { if (confirmAll) setConfirmAll(false); else onClose(); return; }
      if (!item) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') setSel(Math.min(idx + 1, queue.length - 1));
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') setSel(Math.max(idx - 1, 0));
      else if (e.key === 'Delete') discard(item);
      else if (e.key === 'Enter' && item.candidates[0]) pick(item, item.candidates[0].cardData);
      else if (/^[1-3]$/.test(e.key) && item.candidates[Number(e.key) - 1]) pick(item, item.candidates[Number(e.key) - 1].cardData);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div role="dialog" aria-modal="true" aria-label={t('scanner.revue_du_lot')}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'var(--c-bg)', color: 'var(--c-text)', overflow: 'auto', padding: 'var(--space-5)' }}>
      <div style={{ display: 'flex', gap: 'var(--space-5)', alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', margin: 0 }}>{t('scanner.a_revoir', { n: queue.length })}</h2>
        <span style={{ color: 'var(--c-text-muted)' }}>
          {t('scanner.ajoutees_corrigees_a_la_main_ecartees', { a: summary.added, c: summary.corrected, d: summary.discarded, r: Math.round(summary.rate * 100) })}
        </span>
        <span style={{ flex: 1 }} />
        {plan.accept.length > 0 && !confirmAll && <button className="btn" onClick={() => setConfirmAll(true)}>{t('scanner.tout_accepter')}</button>}
        {confirmAll && (
          <span role="alertdialog" aria-label={t('commun.confirmer')} style={{ display: 'flex', gap: 'var(--space-1)', alignItems: 'center' }}>
            {t('scanner.appliquer_le_premier_candidat_a_cartes', { n: plan.accept.length })}
            <button className="btn p" onClick={acceptAll}>{t('scanner.oui_tout_accepter')}</button>
            <button className="btn" onClick={() => setConfirmAll(false)}>{t('collection.annuler')}</button>
          </span>
        )}
        <button className="btn" onClick={() => { if (!queue.length) burst.finish(); onClose(); }}>{queue.length ? t('collection.fermer') : t('scanner.terminer_le_lot')}</button>
      </div>
      <p style={{ color: 'var(--c-text-muted)', fontSize: 'var(--fs-xs)' }}>{t('scanner.clavier_1_2_3_pour_choisir')}</p>

      {!queue.length && <p>{t('scanner.plus_rien_a_revoir')}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--space-5)' }}>
        {queue.map((it, i) => (
          <div key={it.id} {...asButton(() => setSel(i))}
            style={{ border: `2px solid ${i === idx ? 'var(--c-accent)' : 'var(--c-border)'}`, background: 'var(--c-surface)', padding: 'var(--space-1)', display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {it.thumb ? <img src={it.thumb} alt="" style={{ width: '100%', objectFit: 'cover' }} /> : <div style={{ color: 'var(--c-text-muted)', padding: 'var(--space-5)' }}>{t('scanner.non_reconnue')}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-1)' }}>
              {it.candidates.map((c, k) => (
                <button key={c.cardData.id} className="btn" onClick={(e) => { e.stopPropagation(); pick(it, c.cardData); }}
                  title={getLocalizedName(c.cardData, language)} style={{ padding: 0, position: 'relative' }}>
                  <CardImage cardData={c.cardData} />
                  <span style={{ position: 'absolute', top: 0, left: 0, background: 'var(--c-surface-2)', color: 'var(--c-text)', fontSize: 'var(--fs-xs)', padding: '0 4px' }}>{k + 1}</span>
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
              <button className="btn" style={{ flex: 1 }} onClick={(e) => { e.stopPropagation(); setSel(i); setSearching(true); }}>{t('matchs.chercher')}</button>
              <button className="btn" onClick={(e) => { e.stopPropagation(); discard(it); }} aria-label={t('scanner.ecarter')}>{t('scanner.ecarter')}</button>
            </div>
          </div>
        ))}
      </div>
      {searching && item && (
        <CardPicker title={t('scanner.chercher_par_nom')} ownedByCard={NO_OWNED}
          onPick={(c) => { setSearching(false); pick(item, c); }} onClose={() => setSearching(false)} />
      )}
    </div>
  );
}
