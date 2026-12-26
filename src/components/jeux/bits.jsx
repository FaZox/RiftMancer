import React from 'react';
import { artVars } from '../../lib/legendFocus.js';

import { getCardImageUrl, getCardThumbUrl, getMatcher } from '../../lib/cardMatcher.js';

import { t } from '../../lib/i18n.js';

/**
 * Briques communes aux pages Jeux, PC et téléphone (maquettes
 * archive/maquettes/jeux/arene-pages.html / arene-mobile.html) :
 * en-tête à onglets inclinés, pastilles, portraits de carte en
 * parallélogramme, avatars de joueurs, QR.
 */

export const artOf = (id) => (id ? `url(${getCardImageUrl(id)})` : 'none');

export const thumbOf = (id) => getCardThumbUrl(id);

/** Portrait de carte en parallélogramme (maquette .pp). Sans carte : `char` en initiale. */
export function Pp({ id, cls = '', char = null }) {
  return (
    <span className={`jp-pp ${cls}`} style={artVars(id)} aria-hidden="true">
      {!id && char ? <b>{char}</b> : null}
    </span>
  );
}

const normLg = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
/** The catalog's legend card whose English name matches (short or full), or null.
 *  Memoized by name (it scans the catalog); the cache follows the cards array. */
let legendIdCache = { cards: null, map: new Map() };
export function legendIdByName(name) {
  const want = normLg(name);
  if (!want) return null;
  const cards = getMatcher().cards || [];
  if (legendIdCache.cards !== cards) legendIdCache = { cards, map: new Map() };
  if (legendIdCache.map.has(want)) return legendIdCache.map.get(want);
  const c = cards.find(c => /legend/i.test(c.type || '')
    // le champion n'est pas toujours la première étiquette (Kennen : « Yordle », « Kennen »)
    && (normLg(c.tags?.[0]) === want || normLg(c.name) === want || normLg(c.nameEn) === want // « Riven - The Exile »
      || (c.tags || []).some(t => normLg(`${t}, ${c.name || ''}`) === want || normLg(`${t}, ${c.nameEn || ''}`) === want)
      || (c.tags || []).slice(1).some(t => normLg(t) === want)));
  const id = c?.id || null;
  legendIdCache.map.set(want, id);
  return id;
}

/** Nom du champion d'une Légende du catalogue : la dernière étiquette (Nasus : « Dog », « Shurima », « Nasus »). */
export const championName = (id) => (id ? getMatcher().getCardData(id)?.tags?.at(-1) : null) || '—';

/** Avatar joueur en parallélogramme coloré (maquette .av). */
export function Av({ p, sm = false }) {
  return <span className={`jp-av${sm ? ' sm' : ''}`} style={{ background: p?.col || '#4a5160' }}>{(p?.name || '?')[0]}</span>;
}

/** Pastille inclinée (maquette .chip, .c = cyan, .p = rose). */
export function Chip({ children, c = false, p = false }) {
  return <span className={`jp-chip${c ? ' c' : ''}${p ? ' p' : ''}`}><span>{children}</span></span>;
}

/** Onglets inclinés de l'en-tête (maquette .t2). */
export function Tabs({ tabs, value, onChange, ariaLabel, counts }) {
  return (
    <div className="jp-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} className={value === id ? 'on' : undefined} onClick={() => onChange(id)}>
          <span>{label}{counts && counts[id] != null ? <i>{counts[id]}</i> : null}</span>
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
    <div className={`jp-qr${sm ? ' sm' : ''}${dataUrl ? '' : ' empty'}`} role="img" aria-label={label || t('commun.qr_code')}>
      {dataUrl ? <img src={dataUrl} alt={label || t('commun.qr_code')} /> : <span aria-hidden="true">QR</span>}
    </div>
  );
}

/** « Jinx, Loose Cannon » → « Jinx » (shortN de la maquette). */
export function shortLegend(name) {
  const n = String(name || '');
  // « Nasus, Curator of the Sands » → « Nasus » (virgule sans espace avant) ; « Jinx – Loose Cannon » → « Jinx »
  return n ? n.split(/\s*,\s|\s[–—-]\s/)[0].trim() : '—';
}
