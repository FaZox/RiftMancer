import React, { useMemo, useState } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';
import Sheet from '../common/Sheet.jsx';
import { wishBasket, wishText } from '../../lib/wishlistView.js';
import { euro } from '../../lib/prices.js';
import { sendToCardmarketWants } from '../../lib/cardmarket.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import { tx } from '../../lib/i18n.js';

/**
 * Feuille « Panier Cardmarket » (téléphone, maquette écran 4) : « Ma sélection »
 * (les lignes visibles non obtenues) ou « Sous mon prix seulement », total,
 * lignes « 2 × Nom », aide, pied Copier / Ouvrir Cardmarket.
 */
export default function WishBasketSheet({ open, onClose, rows, allRows, notify }) {
  const [mode, setMode] = useState('todo'); // 'todo' | 'hit'
  const [copied, setCopied] = useState(false);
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
    notify?.(tx('Liste copiée'));
    setTimeout(() => setCopied(false), 2400);
  };
  const openCm = async () => {
    await sendToCardmarketWants(bk.items);
    notify?.(tx('Liste copiée · Cardmarket ouvert : colle-la'));
    onClose?.();
  };

  return (
    <Sheet open={open} onClose={onClose} title={tx('Panier Cardmarket')}
      footer={(
        <>
          <button type="button" className="sec" onClick={copy} disabled={!bk.count}>
            {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} {tx('Copier')}
          </button>
          <button type="button" className="go" onClick={openCm} disabled={!bk.count}>
            <ExternalLink className="w-4 h-4" aria-hidden="true" /> {tx('Ouvrir Cardmarket')}
          </button>
        </>
      )}>
      <div className="segm" style={{ marginBottom: 8 }}>
        <button type="button" className={mode === 'todo' ? 'on' : ''} aria-pressed={mode === 'todo'} onClick={() => setMode('todo')}>{tx('Ma sélection')}</button>
        <button type="button" className={mode === 'hit' ? 'on' : ''} aria-pressed={mode === 'hit'} onClick={() => setMode('hit')}>{tx('Sous mon prix seulement')}</button>
      </div>
      <div className="bktot">
        <span className="hexn">{bk.count}</span>
        <p>{tx('cartes à acheter')}<b>{euro(bk.total)}</b></p>
      </div>
      {bk.items.length === 0 ? (
        <p className="empty" style={{ padding: '20px 0' }}>{tx('Rien à acheter.')}</p>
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
                {euro((row?.unit ?? 0) * it.quantity)}
                {row?.hit
                  ? <small style={{ color: 'var(--ok)' }}>🔔 {tx('sous ton prix')}</small>
                  : <small>{euro(row?.unit)} {tx('l’unité')}</small>}
              </div>
            </div>
          );
        })
      )}
      <p className="bkhint">
        {tx('« Ouvrir Cardmarket »')} <b>{tx('copie la liste')}</b> {tx('(une ligne par carte : « 2 Jinx, Demolitionist ») et ouvre tes souhaits Cardmarket : il reste à')} <b>{tx('coller')}</b> {tx('la liste.')}
      </p>
    </Sheet>
  );
}
