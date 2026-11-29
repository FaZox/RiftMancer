// « Souhaits » (téléphone) — « Grand livre » mobile, maquette maquettes/souhaits-mobile.html :
// en-tête ‹ Souhaits, 3 médaillons (à obtenir / coût restant / alertes), recherche,
// rangée qui défile (Filtres + badge, étiquettes actives, 5 statuts), bandeau d'alerte,
// lignes balayables (＋ Obtenue / ♥ Retirer), panier collé au-dessus de la barre d'onglets.
import React, { useCallback, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { usePrices, euro } from '../../lib/prices.js';
import { offerUndo } from '../../lib/undo.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import { domainIcon } from '../../lib/symbols.js';
import { setImage } from '../../lib/setImages.js';
import { domainLabel } from '../../data/sampleCards.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import {
  wishRows, statusCounts, filterWishRows, sortWishRows, wishBasket,
  WISH_STATUSES, WISH_SORTS, loadWishView, saveWishView,
} from '../../lib/wishlistView.js';
import useSwipeReveal from '../common/useSwipeReveal.js';
import WishRowMobile from './WishRowMobile.jsx';
import WishFilterSheet from './WishFilterSheet.jsx';
import WishBasketSheet from './WishBasketSheet.jsx';
import { tx } from '../../lib/i18n.js';

const WINDOW = 30; // rows each side of the opened one kept for the carousel
const STEP = 80;   // rows drawn first, then more

/**
 * The wish list of the phone (« Plus › Souhaits »).
 * `onOpen(cardId, { list, tab, forge })` opens the Reliquary zoom;
 * `onBack` returns to the « Plus » list.
 */
export function WishlistView({ ownedByCard, wishlist, onOpen, onBack, notify }) {
  const { prices } = usePrices();
  const matcher = getMatcher();
  const [view, setViewState] = useState(() => loadWishView());
  const setView = useCallback((patch) => setViewState(v => {
    const next = { ...v, ...(typeof patch === 'function' ? patch(v) : patch) };
    saveWishView(next);
    return next;
  }), []);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [openId, setOpenId] = useState(null);
  const swipe = useSwipeReveal(openId, setOpenId);
  const [limit, setLimit] = useState(STEP);

  const allRows = useMemo(
    () => wishRows(wishlist.items, { ownedByCard, prices, getCardData: (id) => matcher.getCardData(id) }),
    [wishlist.items, ownedByCard, prices, matcher],
  );
  const counts = useMemo(() => statusCounts(allRows), [allRows]);
  const rows = useMemo(
    () => sortWishRows(filterWishRows(allRows, { status: view.status, sets: view.sets, domains: view.domains, priority: view.priority, query: view.query }), view.sort),
    [allRows, view],
  );
  const basket = useMemo(() => wishBasket(rows), [rows]);
  const alerts = useMemo(() => allRows.filter(r => r.hit), [allRows]);
  const todo = useMemo(() => allRows.filter(r => !r.done), [allRows]);
  const costRest = todo.reduce((v, r) => v + (r.cost || 0), 0);
  const shown = rows.slice(0, limit);

  const openList = useCallback((id, opts = {}) => {
    const i = rows.findIndex(r => r.cardId === id);
    const list = i < 0 ? null : rows.slice(Math.max(0, i - WINDOW), i + WINDOW + 1).map(r => r.cardId);
    onOpen(id, { list, ...opts });
  }, [rows, onOpen]);

  const removeWish = useCallback((row) => {
    const rec = wishlist.byCard.get(row.cardId);
    wishlist.setWanted(row.cardId, 0);
    setOpenId(null);
    if (rec) {
      offerUndo({
        message: tx('♥ {nom} retirée des souhaits', { nom: displayName(row.cardData, displayLanguage()) }),
        run: () => wishlist.restoreWish(rec),
      });
    }
  }, [wishlist, setOpenId]);

  const nf = view.sets.length + view.domains.length + (view.priority ? 1 : 0);
  const clearAll = () => setView({ status: 'todo', sets: [], domains: [], priority: 0, query: '' });

  return (
    <>
      <div className="mh">
        <button type="button" className="bk" onClick={onBack} aria-label={tx('Retour')}>‹</button>
        <h2>{tx('Souhaits')}<small>{tx('{n} cartes', { n: allRows.length })}</small></h2>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto" onClick={() => swipe.close()}>
        {allRows.length === 0 ? (
          <div className="empty flex flex-col items-center gap-2.5 py-16 px-6 text-center" data-help="wish.empty">
            <span className="hexh" style={{ width: 74, height: 84, clipPath: 'var(--mhex)', background: 'linear-gradient(160deg,#ff8a80,#a8433a)', display: 'grid', placeItems: 'center', color: '#2a0b08', fontSize: 30 }} aria-hidden="true">♥</span>
            <h3 style={{ font: '700 20px Cinzel,Georgia,serif', color: 'var(--g4)' }}>{tx('Ta liste de souhaits est vide')}</h3>
            <p style={{ fontSize: 13, color: 'var(--r4)' }}>{tx('Ouvre une carte et touche ♥ pour l’ajouter.')}</p>
          </div>
        ) : (
          <>
            <div className="sum">
              <div className="sm3 w"><div><b>{todo.reduce((v, r) => v + r.missing, 0)}</b><small>{tx('À obtenir')}</small></div></div>
              <div className="sm3"><div><b>{Math.round(costRest)} €</b><small>{tx('Coût restant')}</small></div></div>
              <div className="sm3 ok"><div><b>{alerts.length}</b><small>{tx('Alertes')}</small></div></div>
            </div>
            <div className="qm">
              <Search aria-hidden="true" />
              <input type="text" value={view.query} spellCheck={false}
                onChange={e => setView({ query: e.target.value })}
                placeholder={tx('Chercher un souhait…')} aria-label={tx('Chercher un souhait…')} />
              <span className="k">{rows.length}</span>
            </div>
            <div className="crow" data-help="wish.filters">
              <button type="button" className="fbt" onClick={() => setSheetOpen(true)}
                aria-label={nf ? tx('Filtres, {n} actif(s)', { n: nf }) : tx('Filtres')}>
                <svg viewBox="0 0 24 24" style={{ width: 15, height: 15, stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} aria-hidden="true"><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
                {tx('Filtres')}
                {nf > 0 && <i>{nf}</i>}
              </button>
              {view.sets.map(s => {
                const img = setImage(s);
                return (
                  <span key={s} className="tk">
                    {img ? <img src={img} alt="" /> : null}{s}
                    <b role="button" tabIndex={0} aria-label={tx('Retirer le filtre {filtre}', { filtre: s })}
                      onClick={(e) => { e.stopPropagation(); setView(v => ({ sets: v.sets.filter(x => x !== s) })); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') setView(v => ({ sets: v.sets.filter(x => x !== s) })); }}>×</b>
                  </span>
                );
              })}
              {view.domains.map(d => {
                const ic = domainIcon(d);
                return (
                  <span key={d} className="tk">
                    {ic ? <img src={ic} alt="" style={{ width: 13, height: 13, objectFit: 'contain' }} /> : null}{domainLabel(d)}
                    <b role="button" tabIndex={0} aria-label={tx('Retirer le filtre {filtre}', { filtre: domainLabel(d) })}
                      onClick={(e) => { e.stopPropagation(); setView(v => ({ domains: v.domains.filter(x => x !== d) })); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') setView(v => ({ domains: v.domains.filter(x => x !== d) })); }}>×</b>
                  </span>
                );
              })}
              {view.priority > 0 && (
                <span className="tk">
                  {'★'.repeat(view.priority)}
                  <b role="button" tabIndex={0} aria-label={tx('Retirer le filtre de priorité')}
                    onClick={(e) => { e.stopPropagation(); setView({ priority: 0 }); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') setView({ priority: 0 }); }}>×</b>
                </span>
              )}
              {WISH_STATUSES.map(s => (
                <button key={s.id} type="button" className={`chip${view.status === s.id ? ' on' : ''}`} style={{ '--k': s.color }}
                  aria-pressed={view.status === s.id} onClick={() => setView({ status: s.id })} data-help={s.id === 'todo' ? 'wish.status' : undefined}>
                  <i aria-hidden="true" />{s.label} <small>{counts[s.id]}</small>
                </button>
              ))}
            </div>
            {alerts.length > 0 && view.status !== 'hit' && (
              <button type="button" className="alm" onClick={() => setView({ status: 'hit' })}>
                <span className="bell" aria-hidden="true">🔔</span>
                <span><b>{alerts.length} {tx('cartes')}</b> {tx('sous ton prix d’alerte')}</span>
                <span className="thumbs" aria-hidden="true">
                  {alerts.slice(0, 4).map(r => (
                    <img key={r.cardId} src={thumbSrc(r.cardId)} onError={e => handleImageError(e, r.cardId)} alt="" loading="lazy" />
                  ))}
                </span>
              </button>
            )}
            <div className="lhm">
              <span>{rows.length} {tx('souhait')}{rows.length > 1 ? 's' : ''}</span>
              <select value={view.sort} aria-label={tx('Trier')} onChange={e => setView({ sort: e.target.value })}>
                {WISH_SORTS.map(s => <option key={s.id} value={s.id}>{tx('Tri : {tri}', { tri: s.label })}</option>)}
              </select>
            </div>
            {rows.length === 0 ? (
              <div className="empty">
                <p>{tx('Aucun souhait ne correspond.')}</p>
                <button type="button" onClick={clearAll} style={{ color: 'var(--g4)', textDecoration: 'underline', background: 'none', border: 0, fontSize: 13, cursor: 'pointer' }}>{tx('Effacer les filtres')}</button>
              </div>
            ) : (
              <>
                {shown.map((r, i) => (
                  <WishRowMobile key={r.id} row={r} prices={prices} first={i === 0}
                    open={openId === r.cardId} swipe={swipe}
                    onOpen={(id) => openList(id, { tab: 'wish' })}
                    onGot={(row) => { setOpenId(null); openList(row.cardId, { forge: true }); }}
                    onRemove={removeWish} />
                ))}
                {limit < rows.length && (
                  <button type="button" onClick={() => setLimit(n => n + STEP)} className="btn-secondary mx-4 mb-4 w-auto text-sm">
                    {tx('Afficher plus (')}{rows.length - limit} {tx('restants)')}
                  </button>
                )}
                <p className="hintsw" data-help="wish.swipe">← {tx('balaie une ligne pour ＋ ou ♥ · touche-la pour la régler')}</p>
              </>
            )}
          </>
        )}
      </div>

      {allRows.length > 0 && (
        <div className="bask" data-help="wish.basket">
          <span className="bk">{basket.count}</span>
          <p>{tx('À acheter dans cette sélection')}<b>{euro(basket.total)}</b></p>
          <button type="button" className="go" onClick={() => setBasketOpen(true)}>{tx('Panier Cardmarket ›')}</button>
        </div>
      )}

      <WishFilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)}
        rows={allRows} resultCount={rows.length} view={view} setView={setView} />
      <WishBasketSheet open={basketOpen} onClose={() => setBasketOpen(false)}
        rows={rows} allRows={allRows} notify={notify} />
    </>
  );
}
