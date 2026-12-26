import React from 'react';
import { t } from '../../lib/i18n.js';
import { setImage } from '../../lib/setImages.js';
import { useSealedImage } from '../../lib/sealedImages.js';

/**
 * Portail hexagonal : photo (booster de l'extension, ou produit représentatif), pourcentage ou « possédés / total ».
 * `rep` = identifiant du produit dont on montre la photo ; `set` = code d'extension (booster `setImage`, sinon hexagone + code).
 */
export default function SealedPortal({ soon, label, color, rep, set, owned, total, pct, active, onClick }) {
  const photo = useSealedImage(rep, { thumb: true });
  const boo = set ? setImage(set) : null;
  const src = boo || photo;
  const shown = set ? `${pct}%` : `${owned}/${total}`;
  return (
    <button type="button" className={`sx-pt${active ? ' on' : ''}`} style={{ '--c': color }} aria-pressed={!!active} onClick={onClick}
      aria-label={t('collection.ch_portail', { name: label, owned, total })}>
      <span className="ring" aria-hidden="true"><span className="in">
        {src ? <img src={src} alt="" loading="lazy" draggable={false} className={boo ? 'boo' : 'prod'} /> : null}
        <span className="pc"><b>{shown}</b></span>
      </span></span>
      <span className="rb" aria-hidden="true" />
      <span className="nm">{label}</span>
      {soon && <span className="sx-soon pt">{t('collection.ch_bientot')}</span>}
    </button>
  );
}
