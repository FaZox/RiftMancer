import React from 'react';
import { Heart, Minus, Plus, PackageOpen, PackageCheck } from 'lucide-react';
import { money } from '../../lib/currency.js';
import { pct } from '../../lib/prices.js';
import { t } from '../../lib/i18n.js';
import { useSealedImage } from '../../lib/sealedImages.js';
import { sealedSetColor } from '../../lib/sealedCatalog.js';
import { productBadge, isWide } from '../../lib/sealedVault.js';
import { kindLabel } from './SealedBox.jsx';

/**
 * Carte produit vitrée, teintée par `product.color` (repli : couleur de l'extension) : produit détouré,
 * hexagone de quantité, badge, prix et variation 7 j. Manquant : grisé en pointillés, ♡ et « Je l'ai »
 * (« Précommandé » pour un produit « Bientôt »). En précommande : − / + sur la précommande et « Reçu ».
 * Un clic sur la photo ou le nom ouvre la fiche (`onOpenProduct`).
 */
export default function SealedCard({ entry: e, index = 0, onQty, onWant, onOwn, onPreorder, onReceive, onBreak, onOpenProduct }) {
  const p = e.product;
  const wide = isWide(p.kind);
  const photo = useSealedImage(e.id, { thumb: !wide });
  const name = p.nameFr || p.name;
  const color = p.color || sealedSetColor(p.set);
  const badge = productBadge(p, e);
  const owned = e.owned;
  const missing = !owned && !e.loose;
  const preordered = !e.loose && !(e.qty > 0) && e.pre > 0;
  return (
    <article className={`sx-card${missing ? ' miss' : ''}${wide ? ' wide' : ''}`} style={{ '--pc': color, '--i': index % 8 }}>
      <div className="shw" aria-hidden="true"><i /></div>
      {e.soon && <span className="sx-badge soon">{t('collection.ch_bientot')}</span>}
      {!e.soon && badge && <span className={`sx-badge${badge === 'preorder' ? ' pre' : ''}`}>{badge === 'preorder' ? t('collection.ch_precommande') : t('collection.ch_edition_limitee')}</span>}
      {(e.qty > 0 || e.pre > 0) && <span className="sx-qh mono" role="img" aria-label={t('collection.ch_qte', { n: e.qty || e.pre })}>×{e.qty || e.pre}</span>}
      <button type="button" className="sx-open" onClick={() => onOpenProduct(e)} aria-label={t('collection.ch_ouvrir_fiche', { name })}>
        <span className="ph">
          {photo && <img src={photo} alt="" loading="lazy" draggable={false} />}
        </span>
        <span className="k">{kindLabel(p.kind)}{(e.lang || p.lang) ? ` · ${e.lang || p.lang}` : ''}</span>
        <span className="n">{name}</span>
      </button>
      <div className="v">
        <span className="mono">{e.unit != null ? money(e.unit, 2) : t('collection.ch_sans_prix')}</span>
        {e.change != null && <span className={`mono ${e.change < 0 ? 'down' : 'up'}`}>{pct(e.change)}</span>}
      </div>
      {missing ? (
        <div className="own">
          <button type="button" className="w" aria-pressed={!!e.wanted} aria-label={e.wanted ? t('collection.ch_ne_plus_souhaiter', { name }) : t('collection.ch_souhaiter', { name })} onClick={() => onWant(e)}><Heart size={15} aria-hidden="true" /></button>
          {e.soon
            ? <button type="button" aria-label={`${t('collection.ch_precommander')} : ${name}`} onClick={() => onPreorder(e, 1)}>{t('collection.ch_precommander')}</button>
            : <button type="button" aria-label={`${t('collection.ch_je_l_ai')} : ${name}`} onClick={() => onOwn(e)}>{t('collection.ch_je_l_ai')}</button>}
        </div>
      ) : preordered ? (
        <div className="own ctl">
          <button type="button" aria-label={t('collection.ch_pre_retirer', { name })} title={t('collection.ch_pre_retirer', { name })} onClick={() => onPreorder(e, -1)}><Minus size={14} aria-hidden="true" /></button>
          <span className="mono q" aria-hidden="true">{e.pre}</span>
          <button type="button" aria-label={t('collection.ch_pre_ajouter', { name })} title={t('collection.ch_pre_ajouter', { name })} onClick={() => onPreorder(e, 1)}><Plus size={14} aria-hidden="true" /></button>
          <button type="button" className="wd" aria-label={t('collection.ch_pre_recu', { name })} title={t('collection.ch_pre_recu', { name })} onClick={() => onReceive(e)}><PackageCheck size={14} aria-hidden="true" />{t('collection.ch_recu')}</button>
        </div>
      ) : (
        <div className="own ctl">
          <button type="button" aria-label={t('collection.ch_retirer_un', { name })} disabled={!(e.qty > 0)} onClick={() => onQty(e, -1)}><Minus size={14} aria-hidden="true" /></button>
          <span className="mono q" aria-hidden="true">{e.qty}</span>
          <button type="button" aria-label={t('collection.ch_ajouter_un', { name })} onClick={() => onQty(e, 1)}><Plus size={14} aria-hidden="true" /></button>
          {!e.loose && <button type="button" className="wd" aria-label={`${t('collection.ch_briser')} : ${name}`} title={t('collection.ch_briser')} disabled={!(e.qty > 0)} onClick={() => onBreak(e)}><PackageOpen size={14} aria-hidden="true" />{t('collection.ch_briser')}</button>}
        </div>
      )}
    </article>
  );
}
