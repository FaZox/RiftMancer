import React from 'react';
import { t } from '../../lib/i18n.js';
import { useSealedImage } from '../../lib/sealedImages.js';

const DIMS = { display: [120, 150], booster: [52, 120], deck: [92, 110], coffret: [132, 90], kit: [132, 90], vault: [132, 90], bundle: [132, 90], starter: [92, 110], autre: [92, 90] };
const SCALE = { sm: 0.6, md: 1, lg: 1.25 };
const KIND_LABEL = () => ({
  booster: t('collection.booster'), display: t('collection.display'), coffret: t('collection.coffret'), starter: t('collection.starter'), autre: t('collection.autre'),
  deck: t('collection.ch_type_deck'), kit: t('collection.ch_type_kit'), vault: t('collection.ch_type_vault'), bundle: t('collection.ch_type_bundle'),
});
export const kindLabel = (k) => KIND_LABEL()[k] || k;

/** Boîte en relief (face, dessus et côté en CSS). Le jeton `qty` s'affiche si fourni. */
export default function SealedBox({ kind, qty, size = 'md', preorder = false, onClick, label, idProduct }) {
  const [w, h] = DIMS[kind] || DIMS.autre;
  const k = SCALE[size] || 1;
  const photo = useSealedImage(idProduct, { thumb: size !== 'lg' });
  if (photo) {
    // photo du produit (public/sealed) dans un cadre ivoire, à la place de la boîte CSS
    const side = Math.round(Math.max(w, h) * k * (size === 'lg' ? 2.6 : 1.1));
    const pcls = `box-photo${preorder ? ' pre' : ''}`;
    const pin = (<><img src={photo} alt="" loading="lazy" draggable={false} />{qty != null && <span className="qty mono">×{qty}</span>}</>);
    return onClick
      ? <button type="button" className={pcls} style={{ width: side, height: side }} onClick={onClick} aria-label={label}>{pin}</button>
      : <div className={pcls} style={{ width: side, height: side }} aria-hidden="true">{pin}</div>;
  }
  // sans photo : rien (zone vide de même encombrement, pour garder l'alignement)
  return <div className="box-empty" style={{ width: Math.round(w * k), height: Math.round(h * k) }} aria-hidden="true" />;
}
