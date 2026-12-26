import React, { useMemo, useState } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';
import Sheet from '../common/Sheet.jsx';
import { wishBasket, wishText } from '../../lib/wishlistView.js';
import { euro, estimateText, usePrices } from '../../lib/prices.js';
import { sendToCardmarketWants } from '../../lib/cardmarket.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import AlertSigil from './AlertSigil.jsx';
import { t, locale } from '../../lib/i18n.js';

/**
 * Feuille « Panier Cardmarket » (téléphone, maquette écran 4) : « Ma sélection »
 * (les lignes visibles non obtenues) ou « Sous mon prix seulement », total,
 * lignes « 2 × Nom », aide, pied Copier / Ouvrir Cardmarket.
 */
export default function WishBasketSheet({ open, onClose, rows, allRows, notify }) {
  const [mode, setMode] = useState('todo'); // 'todo' | 'hit'
  const [copied, setCopied] = useState(false);
  const { prices } = usePrices();
  const priceDay = prices && !prices.demo && (prices.priceDate || prices.updatedAt) ? new Date(prices.priceDate || prices.updatedAt).toLocaleDateString(locale()) : null;
  const pool = useMemo(
    () => (mode === 'hit' ? allRows.filter(r => r.hit) : rows),
    [mode, rows, allRows],
  );
  const bk = useMemo(() => wishBasket(pool), [pool]);

  const copy = async () => {
    const text = wishText(bk.items);
    if (!text) return;
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch { /* clipboard unavailable */ }
      t.remove();
    }
    setCopied(true);
    notify?.(t('collection.liste_copiee'));
    setTimeout(() => setCopied(false), 2400);
  };
  const openCm = async () => {
    await sendToCardmarketWants(bk.items);
    notify?.(t('collection.liste_copiee_cardmarket_ouvert_colle_la'));
    onClose?.();
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('collection.panier_cardmarket')}
      footer={(
        <>
          <button type="button" className="sec" onClick={copy} disabled={!bk.count}>
            {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} {t('collection.copier')}
          </button>
          <button type="button" className="go" onClick={openCm} disabled={!bk.count}>
            <ExternalLink className="w-4 h-4" aria-hidden="true" /> {t('collection.ouvrir_cardmarket')}
          </button>
        </>
      )}>
      <div className="segm" style={{ marginBottom: 8 }}>
        <button type="button" className={mode === 'todo' ? 'on' : ''} aria-pressed={mode === 'todo'} onClick={() => setMode('todo')}>{t('collection.ma_selection')}</button>
        <button type="button" className={mode === 'hit' ? 'on' : ''} aria-pressed={mode === 'hit'} onClick={() => setMode('hit')}>{t('collection.sous_mon_prix_seulement')}</button>
      </div>
      <div className="bktot">
        <span className="hexn">{bk.count}</span>
        <p>{t('collection.cartes_a_acheter')}<b>{estimateText(bk)}{bk.unpriced > 0 && <small className="rm-missing-price"> · {bk.unpriced} {t('collection.sans_prix')}</small>}</b>{priceDay && <small>{t('collection.prix_du')} {priceDay}</small>}</p>
      </div>
      {bk.items.length === 0 ? (
        <p className="empty" style={{ padding: '20px 0' }}>{t('collection.rien_a_acheter')}</p>
      ) : (
        bk.items.map(it => {
          const row = pool.find(r => r.cardData.id === it.cardData.id);
          return (
            <div key={it.cardData.id} className="bkrow">
              <img src={thumbSrc(it.cardData.id)} onError={e => handleImageError(e, it.cardData.id)} alt="" loading="lazy" />
              <div>
                <b>{it.quantity} × {displayName(it.cardData, displayLanguage())}</b>
                <small>{it.cardData.setName || it.cardData.set} · {String(it.cardData.collectorNumber ?? it.cardData.code ?? '').split('/')[0]}</small>
              </div>
              <div className="v">
                {row?.unit == null ? '—' : euro(row.unit * it.quantity)}
                {row?.hit
                  ? <small style={{ color: 'var(--ok)' }}><AlertSigil size={12} className="inline" /> {t('collection.sous_ton_prix')}</small>
                  : <small>{euro(row?.unit)} {t('collection.l_unite')}</small>}
              </div>
            </div>
          );
        })
      )}
      <p className="bkhint">
        {t('collection.ouvrir_cardmarket_2')} <b>{t('collection.copie_la_liste')}</b> {t('collection.une_ligne_par_carte_2_jinx')} <b>{t('collection.coller')}</b> {t('collection.la_liste')}
      </p>
    </Sheet>
  );
}
