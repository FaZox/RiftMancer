import React, { useMemo } from 'react';
import useRecords from '../../../hooks/useRecords.js';
import { usePrices, unitPrice } from '../../../lib/prices.js';
import { useSealedCatalog, productsForCard, sealedPrice, sealedSetColor } from '../../../lib/sealedCatalog.js';
import { balance } from '../../../lib/sealed.js';
import { getMatcher } from '../../../lib/cardMatcher.js';
import { groupKey } from '../../../lib/cardsBrowser.js';
import { money } from '../../../lib/currency.js';
import { t } from '../../../lib/i18n.js';
import { sealedImage, useSealedImage } from '../../../lib/sealedImages.js';

const PLAYSET = 3;
const oracleOf = (id) => { try { const cd = getMatcher().getCardData(id); return cd ? groupKey(cd) : id; } catch { return id; } };
const SHAPE = { display: [24, 28], booster: [12, 26], deck: [20, 24], coffret: [30, 18], kit: [30, 18], vault: [30, 18], bundle: [30, 18] };

/** « Où la trouver » : les produits scellés qui contiennent la carte (garantie, promo ou au hasard), possession et chemin le plus court. */
export default function WhereTab({ cardId, ownedTotal = 0, byCard, onSetWanted }) {
  const { catalog } = useSealedCatalog();
  useSealedImage(null); // re-render when the photos are probed
  const { prices } = usePrices();
  const { items } = useRecords('sealed');
  const paths = useMemo(() => productsForCard(cardId, catalog, oracleOf), [cardId, catalog]);
  const missing = Math.max(0, PLAYSET - ownedTotal);
  const own = (id) => items.filter(s => !s.deleted && String(s.cmProductId) === id && s.status !== 'preorder').reduce((n, s) => n + (s.qty | 0), 0);
  const ring = { garanti: 'rgb(var(--p-green-400))', promo: 'rgb(var(--p-cyan-400))', hasard: 'rgb(var(--p-gold-400))' };

  const best = paths.filter(p => p.how === 'garanti').map(p => ({ ...p, price: sealedPrice(prices, p.idProduct) })).filter(p => p.price != null).sort((a, b) => a.price - b.price)[0];
  const unit = unitPrice(prices, cardId);
  const singles = unit != null ? Math.round(unit * missing * 100) / 100 : null;
  const bal = best && singles != null ? balance(singles, best.price) : null;
  const wish = () => onSetWanted?.(cardId, Math.max(missing, byCard?.get(cardId)?.quantity || 0));

  if (!paths.length) return <p className="text-sm text-rift-400">{t('collection.wh_aucun')}</p>;
  return (
    <div className="where">
      <h3 className="where-title">{t('collection.wh_titre_n', { n: paths.length })}</h3>
      <p className="text-[13px] text-rift-300">{t('collection.wh_tu_en_as', { owned: ownedTotal, want: PLAYSET })}</p>
      <ol className="where-path">
        {paths.map((p) => {
          const prod = catalog[p.idProduct];
          const [w, h] = SHAPE[prod.kind] || [20, 20];
          const photo = sealedImage(p.idProduct, { thumb: true });
          const price = sealedPrice(prices, p.idProduct);
          const n = own(p.idProduct);
          return (
            <li key={p.idProduct} style={{ '--pc': prod.color || sealedSetColor(prod.set) }}>
              <span className="where-med">{photo ? <img className="where-photo" src={photo} alt="" loading="lazy" /> : <i style={{ width: w, height: h, background: sealedSetColor(prod.set) }} />}</span>
              <div className="where-card">
                <div className="where-line"><b>{prod.nameFr || prod.name}</b><span className="mono">{price != null ? money(price, 2) : '—'}</span></div>
                <div className="where-how" style={{ color: ring[p.how] }}>
                  {p.how === 'garanti' ? t('collection.wh_garanti', { n: p.n }) : p.how === 'promo' ? t('collection.wh_promo') : t('collection.wh_hasard')}
                </div>
                <div className="where-note">{n > 0 ? t('collection.wh_possede', { n }) : t('collection.wh_pas_possede')}</div>
              </div>
            </li>
          );
        })}
      </ol>
      {bal && missing > 0 && best && (
        <div className="where-best">
          <div className="cap">{t('collection.wh_plus_court')}</div>
          <p>{t('collection.wh_manque_unite', { n: missing, cost: money(singles, 2), product: money(best.price, 2), name: catalog[best.idProduct].nameFr || catalog[best.idProduct].name })}</p>
          {onSetWanted && <button type="button" className="btn-primary min-h-[44px] w-full" onClick={wish}>{t('collection.wh_wishlist', { n: missing })}</button>}
        </div>
      )}
    </div>
  );
}
