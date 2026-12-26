// PC « Souhaits · Grand livre » (maquette maquettes/souhaits-designs.html, design 3):
// filter panel + results bar + sticky column header + wish lines + basket at the bottom.
// Replaces the old WishlistPanel (CollectionWishlist.jsx, deleted).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { usePrices, estimateText } from '../../lib/prices.js';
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
import { useDeckWishes } from '../../components/collection/DeckWishFilter.jsx';
import WishlistFilters from './WishlistFilters.jsx';
import WishRow from '../../components/collection/WishRow.jsx';
import { hasRowAlert } from '../../lib/wishAlerts.js';
import WishChase from '../../components/collection/WishChase.jsx';
import WishFans, { WishScrolls, groupWishRows, deckWishIds } from '../../components/collection/WishFans.jsx';
import { t } from '../../lib/i18n.js';

const WINDOW = 30; // carousel: ±30 cards around the opened one
const STEP = 120;  // progressive rendering

export default function WishlistLedger({ copies, ownedByCard, wishlist, decks, zoom, setPage, onAddCopies }) {
  // « Reçue » : les exemplaires manquants entrent dans la collection ; le souhait comblé
  // est retiré tout seul (useAppController, fulfilledWishes).
  const onReceived = onAddCopies ? (r) => onAddCopies({ cardId: r.cardId, quantity: r.missing || 1, source: 'manual' }) : null;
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
  const [fans, setFans] = useState(true); // fans of cards (default) / accessible list
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [goal, setGoalState] = useState(() => { try { return localStorage.getItem('rm.wish.goal') === 'collection' ? 'collection' : 'decks'; } catch { return 'decks'; } });
  const setGoal = (g) => { setGoalState(g); try { localStorage.setItem('rm.wish.goal', g); } catch { /* mode privé */ } };

  const scope = useDeckWishes(wishlist.items, decks);
  const allRows = useMemo(
    () => wishRows(scope.wishes, { copies, ownedByCard, prices, getCardData: (id) => matcher.getCardData(id) }),
    [scope.wishes, copies, ownedByCard, prices, matcher],
  );
  const [alertsOnly, setAlertsOnly] = useState(false);
  useEffect(() => { setAlertsOnly(false); }, [view.status]); // choosing a status leaves « Alertes »
  const alertCount = useMemo(() => allRows.filter(hasRowAlert).length, [allRows]);
  const deckIds = useMemo(() => deckWishIds(scope.wishes, decks, scope.labels), [scope.wishes, decks, scope.labels]);
  // Aucun souhait dans un deck : l'objectif « decks » masquerait tout.
  const activeGoal = scope.wishes.length > 0 && deckIds.size === 0 ? 'collection' : goal;
  const filtered = useMemo(
    () => sortWishRows(filterWishRows(alertsOnly ? allRows.filter(hasRowAlert) : allRows, { status: alertsOnly ? 'all' : view.status, sets: view.sets, domains: view.domains, priority: view.priority, query: view.query }), view.sort),
    [allRows, view, alertsOnly],
  );
  const rows = useMemo(
    () => (activeGoal === 'decks' ? filtered.filter(x => deckIds.has(x.cardId)) : filtered),
    [filtered, activeGoal, deckIds],
  );
  const offDecks = filtered.length - rows.length;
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
        message: t('collection.retiree_des_souhaits', { nom: displayName(row.cardData, displayLanguage()) }),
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

  const groups = useMemo(() => groupWishRows(rows, scope.wishes, decks, scope.labels, activeGoal), [rows, scope.wishes, decks, scope.labels, activeGoal]);
  const onScroll = (id) => setPage(id === 'deck' ? 'decks' : 'cards');
  const clearAll = () => { scope.clear(); setGoal('collection'); setAlertsOnly(false); setView({ status: 'todo', sets: [], domains: [], priority: 0, query: '' }); };

  return (
    <>
      {allRows.length > 0 && (
        <div className="wside">
          <WishChase allRows={allRows} basket={basket} onCardmarket={sendCardmarket} />
          <details className="wfilt" open={filtersOpen} onToggle={e => setFiltersOpen(e.currentTarget.open)}>
            <summary>{t('collection.filtres_et_tri')}</summary>
            <WishlistFilters scope={scope} rows={allRows} view={view} setView={setView} searchRef={searchRef} />
          </details>
        </div>
      )}
      <div className="main3">
        {allRows.length > 0 && (
          <div className="rbar">
            <span className="cnt3">{rows.length}<small>{t('collection.souhait_2')}{rows.length > 1 ? 's' : ''}</small></span>
            {scope.active && <span className="fchip wish-active">
              <span>{scope.labels.get(scope.id) || t('collection.pour_mes_decks')}</span>
              <button type="button" onClick={scope.clear} aria-label={t('collection.retirer_le_filtre', { filtre: t('collection.pour_mes_decks') })}>×</button>
            </span>}
            {view.sets.map(s => {
              const img = setImage(s);
              return (
                <span key={s} className="fchip">
                  {img ? <img src={img} alt="" /> : null}{s}
                  <button type="button" onClick={() => setView(v => ({ sets: v.sets.filter(x => x !== s) }))} aria-label={t('collection.retirer_le_filtre', { filtre: s })}>×</button>
                </span>
              );
            })}
            {view.domains.map(d => {
              const ic = domainIcon(d);
              return (
                <span key={d} className="fchip">
                  {ic ? <img src={ic} alt="" /> : null}{domainLabel(d)}
                  <button type="button" onClick={() => setView(v => ({ domains: v.domains.filter(x => x !== d) }))} aria-label={t('collection.retirer_le_filtre', { filtre: domainLabel(d) })}>×</button>
                </span>
              );
            })}
            {view.priority > 0 && (
              <span className="fchip">
                {'★'.repeat(view.priority)}
                <button type="button" onClick={() => setView({ priority: 0 })} aria-label={t('collection.retirer_le_filtre_de_priorite')}>×</button>
              </span>
            )}
            <span className="grow" />
            {(alertCount > 0 || alertsOnly) && (
              <button type="button" className="btn" aria-pressed={alertsOnly} onClick={() => setAlertsOnly(v => !v)}
                style={alertsOnly ? { borderColor: 'var(--ok)', color: 'var(--ok)' } : undefined}>
                {t('collection.alertes')} · {alertCount}
              </button>
            )}
            <div className="wgoal" role="group" aria-label={t('collection.objectif_des_souhaits')}>
              <button type="button" aria-pressed={activeGoal === 'decks'} onClick={() => setGoal('decks')}>{t('collection.completer_mes_decks')}</button>
              <button type="button" aria-pressed={activeGoal === 'collection'} onClick={() => setGoal('collection')}>{t('collection.completer_ma_collection')}</button>
            </div>
            <button type="button" className="btn" aria-pressed={!fans} onClick={() => setFans(v => !v)}>{fans ? t('collection.vue_liste') : t('collection.vue_eventails')}</button>
            <select className="sortsel" value={view.sort} aria-label={t('collection.trier')} onChange={e => setView({ sort: e.target.value })}>
              {WISH_SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        )}
        <div className="scroll" ref={scrollRef} onKeyDown={onListKey} aria-label={t('collection.souhaits')}>
          {allRows.length === 0 ? (
            <WishScrolls onAction={onScroll} />
          ) : (
            <>
              {offDecks > 0 && (
                <p className="text-sm text-rift-400 px-3 py-2">
                  {t('collection.souhaits_hors_decks', { n: offDecks })}{' '}
                  <button type="button" className="btn" onClick={() => setGoal('collection')}>{t('collection.afficher_hors_decks')}</button>
                </p>
              )}
              {fans && rows.length > 0 ? <WishFans groups={groups} onOpen={(id) => open(id, { tab: 'wish' })} onReceived={onReceived} /> : null}
              {!fans && <div className="lhead" aria-hidden="true">
                <span>{t('meta.carte')}</span><span /><span>{t('collection.voulues')}</span><span>{t('collection.cote_30_j')}</span><span>{t('collection.prix_d_alerte')}</span><span />
              </div>}
              {rows.length === 0 ? (
                <div className="empty">
                  <p>{t('collection.aucun_souhait_ne_correspond')}</p>
                  <button type="button" onClick={clearAll}>{t('collection.effacer_les_filtres')}</button>
                </div>
              ) : (
                !fans ? <>
                  {shown.map((r, i) => (
                    <WishRow deckNames={scope.namesFor(r.cardId)} key={r.id} row={r} index={i} first={i === 0} prices={prices}
                      onOpen={(id) => open(id, { tab: 'wish' })}
                      onForge={(id) => open(id, { forge: true })}
                      onRemove={removeWish} onReceived={onReceived}
                      onWanted={wishlist.setWanted}
                      onMaxPrice={wishlist.setMaxPrice} />
                  ))}
                  {limit < rows.length && <div ref={sentinel} style={{ height: 10 }} aria-hidden="true" />}
                </> : null
              )}
            </>
          )}
        </div>
        {allRows.length > 0 && (
          <div className="basket">
            <span className="bk">{basket.count}</span>
            <p>{t('collection.a_acheter_dans_cette_selection')}<b>{estimateText(basket)}{basket.unpriced > 0 && <small className="rm-missing-price"> · {basket.unpriced} {t('collection.sans_prix')}</small>}</b></p>
            <div className="thumbs" aria-hidden="true">
              {basket.items.slice(0, 8).map(it => (
                <img key={it.cardData.id} src={thumbSrc(it.cardData.id)} onError={e => handleImageError(e, it.cardData.id)} alt="" loading="lazy" />
              ))}
            </div>
            <span className="grow" />
            <button type="button" className="btn" onClick={copyList} disabled={!basket.count}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? t('collection.liste_copiee') : t('collection.copier_la_liste')}
            </button>
            <button type="button" className="btn p" onClick={sendCardmarket} disabled={!basket.count}>
              <ExternalLink aria-hidden="true" /> {t('collection.envoyer_vers_cardmarket')}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
