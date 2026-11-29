// PC « Souhaits · Grand livre » (maquette maquettes/souhaits-designs.html, design 3):
// filter panel + results bar + sticky column header + wish lines + basket at the bottom.
// Replaces the old WishlistPanel (CollectionWishlist.jsx, deleted).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { usePrices, euro } from '../../lib/prices.js';
import { sendToCardmarketWants } from '../../lib/cardmarket.js';
import { offerUndo } from '../../lib/undo.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import { domainIcon } from '../../lib/symbols.js';
import { setImage } from '../../lib/setImages.js';
import { domainLabel } from '../../data/sampleCards.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import {
  wishRows, filterWishRows, sortWishRows, wishBasket, wishText,
  WISH_SORTS, loadWishView, saveWishView,
} from '../../lib/wishlistView.js';
import WishlistFilters from './WishlistFilters.jsx';
import WishRow from '../../components/collection/WishRow.jsx';
import { tx } from '../../lib/i18n.js';

const WINDOW = 30; // carousel: ±30 cards around the opened one
const STEP = 120;  // progressive rendering

export default function WishlistLedger({ ownedByCard, wishlist, zoom, setPage }) {
  const { prices } = usePrices();
  const matcher = getMatcher();
  const [view, setViewState] = useState(() => loadWishView());
  const setView = useCallback((patch) => setViewState(v => {
    const next = { ...v, ...(typeof patch === 'function' ? patch(v) : patch) };
    saveWishView(next);
    return next;
  }), []);
  const searchRef = useRef(null);
  const scrollRef = useRef(null);
  const sentinel = useRef(null);
  const [limit, setLimit] = useState(STEP);
  const [copied, setCopied] = useState(false);

  const allRows = useMemo(
    () => wishRows(wishlist.items, { ownedByCard, prices, getCardData: (id) => matcher.getCardData(id) }),
    [wishlist.items, ownedByCard, prices, matcher],
  );
  const rows = useMemo(
    () => sortWishRows(filterWishRows(allRows, { status: view.status, sets: view.sets, domains: view.domains, priority: view.priority, query: view.query }), view.sort),
    [allRows, view],
  );
  const basket = useMemo(() => wishBasket(rows), [rows]);
  const shown = rows.slice(0, limit);

  // Progressive rendering, like the « Atelier » grid
  useEffect(() => { setLimit(STEP); scrollRef.current?.scrollTo?.(0, 0); }, [rows]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) setLimit(n => n + STEP); }, { root: scrollRef.current, rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [rows, limit]);

  // Ctrl F: the search of the page
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const open = useCallback((id, opts = {}) => {
    const i = rows.findIndex(r => r.cardId === id);
    if (i < 0) { zoom.open(id, opts); return; }
    const list = rows.slice(Math.max(0, i - WINDOW), i + WINDOW + 1).map(r => r.cardId);
    zoom.open(id, { list, ...opts });
  }, [rows, zoom]);

  const removeWish = useCallback((row) => {
    const rec = wishlist.byCard.get(row.cardId);
    wishlist.setWanted(row.cardId, 0);
    if (rec) {
      offerUndo({
        message: tx('♥ {nom} retirée des souhaits', { nom: displayName(row.cardData, displayLanguage()) }),
        run: () => wishlist.restoreWish(rec),
      });
    }
  }, [wishlist]);

  const copyList = useCallback(async () => {
    const text = wishText(basket.items);
    if (!text) return;
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch { /* clipboard unavailable */ }
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  }, [basket]);

  const sendCardmarket = useCallback(() => { sendToCardmarketWants(basket.items); }, [basket]);

  // Keyboard on the list: ↑ / ↓ move, Enter opens the zoom, Suppr removes (with Undo)
  const onListKey = (e) => {
    if (e.target?.closest?.('input, select, textarea')) return;
    const els = [...(scrollRef.current?.querySelectorAll('.lrow') || [])];
    const cur = e.target.closest?.('.lrow');
    const i = cur ? els.indexOf(cur) : -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = e.key === 'ArrowDown' ? Math.min(els.length - 1, i + 1) : Math.max(0, i - 1);
      els[n]?.focus();
    } else if (e.key === 'Enter' && cur && e.target === cur && i >= 0) {
      open(rows[i].cardId, { tab: 'wish' });
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && cur && e.target === cur && i >= 0) {
      e.preventDefault();
      removeWish(rows[i]);
    }
  };

  const clearAll = () => setView({ status: 'todo', sets: [], domains: [], priority: 0, query: '' });

  return (
    <>
      <WishlistFilters rows={allRows} view={view} setView={setView} searchRef={searchRef} />
      <div className="main3">
        {allRows.length > 0 && (
          <div className="rbar">
            <span className="cnt3">{rows.length}<small>{tx('souhait')}{rows.length > 1 ? 's' : ''}</small></span>
            {view.sets.map(s => {
              const img = setImage(s);
              return (
                <span key={s} className="fchip">
                  {img ? <img src={img} alt="" /> : null}{s}
                  <button type="button" onClick={() => setView(v => ({ sets: v.sets.filter(x => x !== s) }))} aria-label={tx('Retirer le filtre {filtre}', { filtre: s })}>×</button>
                </span>
              );
            })}
            {view.domains.map(d => {
              const ic = domainIcon(d);
              return (
                <span key={d} className="fchip">
                  {ic ? <img src={ic} alt="" /> : null}{domainLabel(d)}
                  <button type="button" onClick={() => setView(v => ({ domains: v.domains.filter(x => x !== d) }))} aria-label={tx('Retirer le filtre {filtre}', { filtre: domainLabel(d) })}>×</button>
                </span>
              );
            })}
            {view.priority > 0 && (
              <span className="fchip">
                {'★'.repeat(view.priority)}
                <button type="button" onClick={() => setView({ priority: 0 })} aria-label={tx('Retirer le filtre de priorité')}>×</button>
              </span>
            )}
            <span className="grow" />
            <select className="sortsel" value={view.sort} aria-label={tx('Trier')} onChange={e => setView({ sort: e.target.value })}>
              {WISH_SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        )}
        <div className="scroll" ref={scrollRef} onKeyDown={onListKey} aria-label={tx('Souhaits')}>
          {allRows.length === 0 ? (
            <div className="empty" data-help="wish.empty">
              <span className="hexh" aria-hidden="true">♥</span>
              <h3>{tx('Ta liste de souhaits est vide')}</h3>
              <p>{tx('Ouvre une carte (Cartes, Collection) et touche ♥ pour l’ajouter.')}</p>
              <button type="button" className="btn p" onClick={() => setPage('cards')}>{tx('Parcourir les cartes')}</button>
            </div>
          ) : (
            <>
              <div className="lhead" aria-hidden="true">
                <span>{tx('Carte')}</span><span /><span>{tx('Voulues')}</span><span>{tx('Cote · 30 j')}</span><span>{tx('Prix d’alerte')}</span><span />
              </div>
              {rows.length === 0 ? (
                <div className="empty">
                  <p>{tx('Aucun souhait ne correspond.')}</p>
                  <button type="button" onClick={clearAll}>{tx('Effacer les filtres')}</button>
                </div>
              ) : (
                <>
                  {shown.map((r, i) => (
                    <WishRow key={r.id} row={r} index={i} first={i === 0} prices={prices}
                      onOpen={(id) => open(id, { tab: 'wish' })}
                      onForge={(id) => open(id, { forge: true })}
                      onRemove={removeWish}
                      onWanted={wishlist.setWanted}
                      onMaxPrice={wishlist.setMaxPrice} />
                  ))}
                  {limit < rows.length && <div ref={sentinel} style={{ height: 10 }} aria-hidden="true" />}
                </>
              )}
            </>
          )}
        </div>
        {allRows.length > 0 && (
          <div className="basket" data-help="wish.summary">
            <span className="bk">{basket.count}</span>
            <p>{tx('À acheter dans cette sélection')}<b>{euro(basket.total)}</b></p>
            <div className="thumbs" aria-hidden="true">
              {basket.items.slice(0, 8).map(it => (
                <img key={it.cardData.id} src={thumbSrc(it.cardData.id)} onError={e => handleImageError(e, it.cardData.id)} alt="" loading="lazy" />
              ))}
            </div>
            <span className="grow" />
            <button type="button" className="btn" onClick={copyList} disabled={!basket.count}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? tx('Liste copiée') : tx('Copier la liste')}
            </button>
            <button type="button" className="btn p" onClick={sendCardmarket} disabled={!basket.count} data-help="wish.cardmarket">
              <ExternalLink aria-hidden="true" /> {tx('Envoyer vers Cardmarket')}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
