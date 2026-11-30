import React from 'react';

import { getCardImageUrl, getCardThumbUrl } from '../../lib/cardMatcher.js';

import { tx } from '../../lib/i18n.js';

/**
 * Briques communes aux pages Jeux, PC et téléphone (maquettes
 * archive/maquettes/jeux/arene-pages.html / arene-mobile.html) :
 * en-tête à onglets inclinés, pastilles, portraits de carte en
 * parallélogramme, avatars de joueurs, QR.
 */

export const artOf = (id) => (id ? `url(${getCardImageUrl(id)})` : 'none');

export const thumbOf = (id) => getCardThumbUrl(id);

/** Portrait de carte en parallélogramme (maquette .pp). */
export function Pp({ id, cls = '' }) {
  return <span className={`jp-pp ${cls}`} style={{ '--a': artOf(id) }} aria-hidden="true" />;
}

/** Avatar joueur en parallélogramme coloré (maquette .av). */
export function Av({ p, sm = false }) {
  return <span className={`jp-av${sm ? ' sm' : ''}`} style={{ background: p?.col || '#4a5160' }}>{(p?.name || '?')[0]}</span>;
}

/** Pastille inclinée (maquette .chip, .c = cyan, .p = rose). */
export function Chip({ children, c = false, p = false }) {
  return <span className={`jp-chip${c ? ' c' : ''}${p ? ' p' : ''}`}><span>{children}</span></span>;
}

/** Onglets inclinés de l'en-tête (maquette .t2). */
export function Tabs({ tabs, value, onChange, ariaLabel }) {
  return (
    <div className="jp-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} className={value === id ? 'on' : undefined} onClick={() => onChange(id)}>
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

/** Ligne d'en-tête de page (maquette .head.row). */
export function Head({ children }) {
  return <div className="jp-head">{children}</div>;
}

export function Grow() { return <span className="jp-grow" />; }

/** « Source : … » (maquette .src). */
export function Src({ children }) {
  return <span className="jp-src">{children}</span>;
}

/** Titre de bloc (maquette .h). */
export function H({ children, sub }) {
  return <h3 className="jp-h">{children}{sub ? <span> · {sub}</span> : null}</h3>;
}

/** QR code (lib qrcode → dataURL). */
export function Qr({ dataUrl, sm = false, label }) {
  return (
    <div className={`jp-qr${sm ? ' sm' : ''}`} role="img" aria-label={label || tx('QR code')}>
      {dataUrl ? <img src={dataUrl} alt={label || tx('QR code')} /> : null}
    </div>
  );
}

/** « Jinx, Loose Cannon » → « Jinx » (shortN de la maquette). */
export function shortLegend(name) {
  const n = String(name || '');
  return n ? n.split(/\s[,–—-]\s/)[0].trim() : '—';
}
