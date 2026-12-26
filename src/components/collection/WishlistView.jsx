// « Souhaits » (téléphone) — « Grand livre » mobile, maquette maquettes/souhaits-mobile.html :
// en-tête ‹ Souhaits, 3 médaillons (à obtenir / coût restant / alertes), recherche,
// rangée qui défile (Filtres + badge, étiquettes actives, 5 statuts), bandeau d'alerte,
// lignes balayables (＋ Obtenue / ♥ Retirer), panier collé au-dessus de la barre d'onglets.
import DeckWishFilter, { useDeckWishes } from './DeckWishFilter.jsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Heart, SearchX } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { usePrices, estimateText } from '../../lib/prices.js';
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
import { hasRowAlert } from '../../lib/wishAlerts.js';
import WishRowMobile from './WishRowMobile.jsx';
import WishFilterSheet from './WishFilterSheet.jsx';
import WishBasketSheet from './WishBasketSheet.jsx';
import AlertSigil from './AlertSigil.jsx';
import { t } from '../../lib/i18n.js';
import EmptyState from '../common/EmptyState.jsx';
import VirtualList from '../common/VirtualList.jsx';

const WINDOW = 30; // rows each side of the opened one kept for the carousel

/**
 * The wish list of the phone (« Plus › Souhaits »).
 * `onOpen(cardId, { list, tab, forge })` opens the Reliquary zoom;
 * `onBack` returns to the « Plus » list.
 */
export function WishlistView({ copies, ownedByCard, wishlist, onOpen, onBack, notify, decks = [], onAddCopies }) {
  const scope = useDeckWishes(wishlist.items, decks);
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

  const wishes = scope.wishes;
  const allRows = useMemo(
    () => wishRows(wishes, { copies, ownedByCard, prices, getCardData: (id) => matcher.getCardData(id) }),
    [wishes, copies, ownedByCard, prices, matcher],
  );
  const counts = useMemo(() => statusCounts(allRows), [allRows]);
  const [alertsOnly, setAlertsOnly] = useState(false);
  useEffect(() => { setAlertsOnly(false); }, [view.status]); // choosing a status leaves « Alertes »
  const rows = useMemo(
    () => sortWishRows(filterWishRows(alertsOnly ? allRows.filter(hasRowAlert) : allRows, { status: alertsOnly ? 'all' : view.status, sets: view.sets, domains: view.domains, priority: view.priority, query: view.query }), view.sort),
    [allRows, view, alertsOnly],
  );
  const basket = useMemo(() => wishBasket(rows), [rows]);
  const alerts = useMemo(() => allRows.filter(hasRowAlert), [allRows]);
  const todo = useMemo(() => allRows.filter(r => !r.done), [allRows]);
  const costRest = wishBasket(todo);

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
        message: t('collection.retiree_des_souhaits', { nom: displayName(row.cardData, displayLanguage()) }),
        run: () => wishlist.restoreWish(rec),
      });
    }
  }, [wishlist, setOpenId]);

  const nf = view.sets.length + view.domains.length + (view.priority ? 1 : 0);
  const clearAll = () => { scope.clear(); setAlertsOnly(false); setView({ status: 'todo', sets: [], domains: [], priority: 0, query: '' }); };

  return (
    <>
      <div className="mh">
        <button type="button" className="bk" onClick={onBack} aria-label={t('collection.retour')}>‹</button>
        <h2>{t('collection.souhaits')}<small>{t('collection.cartes_2', { n: allRows.length })}</small></h2>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto" onClick={() => swipe.close()}>
        {allRows.length === 0 ? (
          <EmptyState icon={Heart} title={t('collection.ta_liste_de_souhaits_est_vide')} hint={t('collection.ouvre_une_carte_et_touche_pour')} />
        ) : (
          <>
            <div className="medals4 three">
              <div className="medal4 w"><div><b>{todo.reduce((v, r) => v + r.missing, 0)}</b><small>{t('souhaits.a_obtenir')}</small></div></div>
              <div className="medal4"><div><b>{estimateText(costRest)}</b><small>{t('collection.cout_restant')}</small></div></div>
              <div className="medal4 ok"><div><b>{alerts.length}</b><small>{t('collection.alertes')}</small></div></div>
            </div>
            <div className="qm">
              <Search aria-hidden="true" />
              <input type="text" value={view.query} spellCheck={false}
                onChange={e => setView({ query: e.target.value })}
                placeholder={t('collection.chercher_un_souhait')} aria-label={t('collection.chercher_un_souhait')} />
              <span className="k">{rows.length}</span>
            </div>
            <DeckWishFilter scope={scope} />
            <div className="crow">
              <button type="button" className="fbt" onClick={() => setSheetOpen(true)}
                aria-label={nf ? t('collection.filtres_actif_s', { n: nf }) : t('collection.filtres')}>
                <svg viewBox="0 0 24 24" style={{ width: 15, height: 15, stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} aria-hidden="true"><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
                {t('collection.filtres')}
                {nf > 0 && <i>{nf}</i>}
              </button>
              {view.sets.map(s => {
                const img = setImage(s);
                return (
                  <span key={s} className="tk">
                    {img ? <img src={img} alt="" /> : null}{s}
                    <b role="button" tabIndex={0} aria-label={t('collection.retirer_le_filtre', { filtre: s })}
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
                    <b role="button" tabIndex={0} aria-label={t('collection.retirer_le_filtre', { filtre: domainLabel(d) })}
                      onClick={(e) => { e.stopPropagation(); setView(v => ({ domains: v.domains.filter(x => x !== d) })); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') setView(v => ({ domains: v.domains.filter(x => x !== d) })); }}>×</b>
                  </span>
                );
              })}
              {view.priority > 0 && (
                <span className="tk">
                  {'★'.repeat(view.priority)}
                  <b role="button" tabIndex={0} aria-label={t('collection.retirer_le_filtre_de_priorite')}
                    onClick={(e) => { e.stopPropagation(); setView({ priority: 0 }); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') setView({ priority: 0 }); }}>×</b>
                </span>
              )}
              {(alerts.length > 0 || alertsOnly) && (
                <button type="button" className={`chip${alertsOnly ? ' on' : ''}`} style={{ '--k': 'var(--ok)' }}
                  aria-pressed={alertsOnly} onClick={() => setAlertsOnly(v => !v)}>
                  <i aria-hidden="true" />{t('collection.alertes')} <small>{alerts.length}</small>
                </button>
              )}
              {WISH_STATUSES.map(s => (
                <button key={s.id} type="button" className={`chip${!alertsOnly && view.status === s.id ? ' on' : ''}`} style={{ '--k': s.color }}
                  aria-pressed={view.status === s.id} onClick={() => { setAlertsOnly(false); setView({ status: s.id }); }}>
                  <i aria-hidden="true" />{s.label} <small>{counts[s.id]}</small>
                </button>
              ))}
            </div>
            {alerts.length > 0 && !alertsOnly && (
              <button type="button" className="alm" onClick={() => setAlertsOnly(true)}>
                <span className="sigil" aria-hidden="true"><AlertSigil size={20} /></span>
                <span><b>{alerts.length} {t('collection.cartes')}</b> {alerts.every(r => r.hit) ? t('collection.sous_ton_prix_d_alerte') : t('collection.en_alerte')}</span>
                <span className="thumbs" aria-hidden="true">
                  {alerts.slice(0, 4).map(r => (
                    <img key={r.cardId} src={thumbSrc(r.cardId)} onError={e => handleImageError(e, r.cardId)} alt="" loading="lazy" />
                  ))}
                </span>
              </button>
            )}
            <div className="lhm">
              <span>{rows.length} {t('collection.souhait_2')}{rows.length > 1 ? 's' : ''}</span>
              <select value={view.sort} aria-label={t('collection.trier')} onChange={e => setView({ sort: e.target.value })}>
                {WISH_SORTS.map(s => <option key={s.id} value={s.id}>{t('collection.tri_3', { tri: s.label })}</option>)}
              </select>
            </div>
            {rows.length === 0 ? (
              <EmptyState icon={SearchX} title={t('collection.aucun_souhait_ne_correspond')} actionLabel={t('collection.effacer_les_filtres')} onAction={clearAll} />
            ) : (
              <>
                <VirtualList items={rows} itemKey={r => r.id} estimate={72} renderItem={(r, i) => (
                  <WishRowMobile deckNames={scope.namesFor(r.cardId)} row={r} prices={prices} first={i === 0}
                    open={openId === r.cardId} swipe={swipe}
                    onOpen={(id) => openList(id, { tab: 'wish' })}
                    onGot={(row) => { setOpenId(null); if (onAddCopies && row.missing > 0) onAddCopies({ cardId: row.cardId, quantity: row.missing, source: 'manual' }); else openList(row.cardId, { forge: true }); }}
                    onRemove={removeWish} onMaxPrice={(id, v) => wishlist.setMaxPrice(id, v)} />
                )} />
                <p className="hintsw">← {t('collection.balaie_une_ligne_pour_ou_touche')}</p>
              </>
            )}
          </>
        )}
      </div>

      {allRows.length > 0 && (
        <div className="bask">
          <span className="bk">{basket.count}</span>
          <p>{t('collection.a_acheter_dans_cette_selection')}<b>{estimateText(basket)}{basket.unpriced > 0 && <small className="rm-missing-price"> · {basket.unpriced} {t('collection.sans_prix')}</small>}</b></p>
          <button type="button" className="go" onClick={() => setBasketOpen(true)}>{t('collection.panier_cardmarket_2')}</button>
        </div>
      )}

      <WishFilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)}
        rows={allRows} resultCount={rows.length} view={view} setView={setView} />
      <WishBasketSheet open={basketOpen} onClose={() => setBasketOpen(false)}
        rows={rows} allRows={allRows} notify={notify} />
    </>
  );
}
