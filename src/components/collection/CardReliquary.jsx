import { wantedFor } from '../../lib/cardSheet.js';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Swords } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { usePrices, unitPrice, priceRef } from '../../lib/prices.js';
import EnergyBadge from '../common/EnergyBadge.jsx';
import useTilt from '../common/useTilt.js';
import AddCopiesPanel from './AddCopiesPanel.jsx';
import MoveDialog from '../organize/MoveDialog.jsx';
import WishPane from './WishPane.jsx';
import { offerUndo } from '../../lib/undo.js';
import Sheet from '../common/Sheet.jsx';
import { usePcInterface } from '../../lib/pcInterface.js';
import { deckWithCards } from '../../lib/cardsBrowser.js';
import { thumbSrc, isNative, handleImageError } from '../../lib/nativeAssets.js';
import { displayLanguage } from '../../lib/cardLocale.js';
import { MASK_ICON, rarityIcon, symbolsReady, domainIcon, typeIcon } from '../../lib/symbols.js';
import { useBackHandler } from '../../lib/backButton.js';
import { motionOk } from '../../lib/motion.js';
import { DOMAIN_COLORS, domainLabel, rarityLabel, typeLabel } from '../../data/sampleCards.js';
import { flyIn, popHexes, portalOut, portalIn, flipHexes, slideDossier, pivot, flyCopies } from './reliquaryFx.js';
import { t, locale } from '../../lib/i18n.js';
import { isBorrow } from '../../lib/bourse.js';
import { Hex, hdSources, preload, maskStyle } from './reliquary/shared.jsx';
import useReliquaryData from './reliquary/useReliquaryData.js';
import InfosTab from './reliquary/InfosTab.jsx';
import CopiesTab from './reliquary/CopiesTab.jsx';
import PricesTab from './reliquary/PricesTab.jsx';
import WhereTab from './reliquary/WhereTab.jsx';
import PrintsStrip from './reliquary/PrintsStrip.jsx';
import RulingsTab from './reliquary/RulingsTab.jsx';
import DeckUsage from './reliquary/DeckUsage.jsx';
import Header from './reliquary/Header.jsx';



/**
 * « Reliquaire » (PC card sheet): the card on a lit altar with four hexagons around it, the neighbouring
 * cards floating behind it, and the full file in tabs. Props: list / index / forge /
 * onAddCopies / org). Navigation with the « Portail » effect. Phone: full screen.
 */
export default function CardReliquary({
  cardId: openedId, language: initialLanguage, stacks, wanted, byCard, onSetWanted, onAddCopy, onAddCopies = null,
  onRemoveCopy = null, onUpdateCard = null, onClose, onPrev = null, onNext = null, position = null, deckControls = null,
  list = null, forge = false, org = null, defaultLanguage = 'English', tab: initialTab = null, wishlist = null,
}) {
  const mobile = !usePcInterface;
  const [cardId, setCardId] = useState(openedId);
  useEffect(() => { setCardId(openedId); }, [openedId]);
  const cardData = getMatcher().getCardData(cardId);
  const [language, setLanguage] = useState(displayLanguage(initialLanguage) === 'English' ? 'English' : 'French');
  const [tab, setTab] = useState(initialTab || 'infos');
  const [forgeOpen, setForgeOpen] = useState(!!forge && !!onAddCopies);
  const [dosFull, setDosFull] = useState(false); // mobile: dossier sheet expanded
  const [deckFor, setDeckFor] = useState(false); // mobile: « + Deck » sheet
  useBackHandler(true, () => {
    // Phone: back closes the add sheet first, then folds the dossier, then the zoom.
    if (mobile) {
      if (forgeOpen) { setForgeOpen(false); return true; }
      if (deckFor) { setDeckFor(false); return true; }
      if (dosFull) { setDosFull(false); return true; }
    }
    onClose();
    return true;
  });
  const [bump, setBump] = useState(false);
  const [showPaid, setShowPaid] = useState(false);
  const { prices } = usePrices();
  const [imgSrc, setImgSrc] = useState(thumbSrc(openedId));
  const currentWanted = wantedFor(byCard, wanted, cardId);

  const rootRef = useRef(null);
  const cardRef = useRef(null);
  const ringRef = useRef(null);
  const dossierRef = useRef(null);
  const badgeRef = useRef(null);
  const hexRefs = useRef([]);
  const busy = useRef(false);
  const mounted = useRef(true);
  const preloaded = useRef({ id: null, src: null });
  const pendingEnter = useRef(null); // { dir } while the new card must spring out of the portal
  const tilt = useTilt(8);
  const drag = useRef(null);
  const stageRef = useRef(null);
  const grabRef = useRef(null);
  const grabMoved = useRef(0);

  // ─── Neighbours (carousel) ─────────────────────────────────────────────────
  const idx = list ? list.indexOf(cardId) : -1;
  const hasList = idx >= 0;
  const neighbour = (off) => (hasList ? list[idx + off] : null);

  // ─── Image: thumbnail at once, HD as soon as loaded ────────────────────────
  const [noHd, setNoHd] = useState(false);
  useEffect(() => {
    setTab(t => (t === 'mine' && forgeOpen) ? t : ((t === 'wish' && (byCard?.get(cardId)?.quantity || 0) > 0) ? 'wish' : 'infos'));
    setNoHd(false);
    if (preloaded.current.id === cardId && preloaded.current.src) { setImgSrc(preloaded.current.src); return undefined; }
    setImgSrc(thumbSrc(cardId));
    const sources = hdSources(cardId);
    if (!sources.length) { setNoHd(isNative); return undefined; }
    const full = new Image(); let i = 0;
    full.onload = () => setImgSrc(sources[i]);
    full.onerror = () => { if (++i < sources.length) full.src = sources[i]; else setNoHd(isNative); };
    full.src = sources[0];
    return () => { full.onload = null; full.onerror = null; };
  }, [cardId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Open: flight from the thumbnail, hexagons pop ─────────────────────────
  useLayoutEffect(() => {
    mounted.current = true;
    const src = document.querySelector(`[data-cardid="${CSS.escape(String(openedId))}"] img`) || document.querySelector(`[data-cardid="${CSS.escape(String(openedId))}"]`);
    const from = src?.getBoundingClientRect();
    flyIn(cardRef.current, from);
    popHexes(hexRefs.current);
    const opener = document.activeElement;
    rootRef.current?.focus();
    return () => { mounted.current = false; if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Portal in (after the new card is rendered) ────────────────────────────
  useLayoutEffect(() => {
    const p = pendingEnter.current;
    if (!p) return;
    pendingEnter.current = null;
    Promise.all([portalIn(cardRef.current, p.dir), flipHexes(hexRefs.current, 'in'), slideDossier(dossierRef.current, 'in', p.dir)])
      .finally(() => { if (mounted.current) { dossierRef.current?.getAnimations().forEach(a => a.cancel()); busy.current = false; } });
  }, [cardId]);

  const go = useCallback(async (toId, dir) => {
    if (!toId || toId === cardId || busy.current) return;
    busy.current = true;
    const sources = hdSources(toId);
    let src = null;
    for (const s of sources) { if (await preload(s)) { src = s; break; } } // the next HD image BEFORE the effect (no empty flash)
    if (!mounted.current) return;
    preloaded.current = { id: toId, src };
    if (motionOk()) {
      cardRef.current?.classList.add('anim');
      await Promise.all([portalOut(cardRef.current, ringRef.current, dir), flipHexes(hexRefs.current, 'out'), slideDossier(dossierRef.current, 'out', dir)]);
      if (!mounted.current) return;
      pendingEnter.current = { dir };
    }
    setForgeOpen(false);
    setCardId(toId);
    if (!motionOk()) busy.current = false;
    requestAnimationFrame(() => cardRef.current?.classList.remove('anim'));
  }, [cardId]);

  const goRel = useCallback((d) => {
    if (hasList) { const t = list[idx + d]; if (t) go(t, d); return; }
    if (d < 0) onPrev?.(); else onNext?.();
  }, [hasList, list, idx, go, onPrev, onNext]);

  // other printing picked in the « Impressions » tab: the card pivots
  const pickPrint = useCallback((id) => {
    if (id === cardId || busy.current) return;
    busy.current = true;
    const sources = hdSources(id);
    (async () => {
      let src = null;
      for (const s of sources) { if (await preload(s)) { src = s; break; } }
      preloaded.current = { id, src };
      await pivot(cardRef.current, () => { setCardId(id); });
      busy.current = false;
    })();
  }, [cardId]);

  // « Ranger » : pile d'exemplaires dont on choisit la boîte / le deck / le prêt
  const [moving, setMoving] = useState(null);
  useEffect(() => {
    const onKey = (e) => {
      if (moving) { if (e.key === 'Escape') setMoving(null); return; }
      if (e.target?.closest?.('input, textarea, select')) { if (e.key === 'Escape') onClose(); return; }
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goRel(-1);
      else if (e.key === 'ArrowRight') goRel(1);
      else if (e.key === 'Tab' && rootRef.current) { // keep the focus inside the dialog
        const f = [...rootRef.current.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0]; const last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === rootRef.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, goRel, moving]);

  // ─── Data ──────────────────────────────────────────────────────────────────
  const { owned, name, text, ownedTotal, domains, ownedValue, paidAvg, paidDate, prints, rulingsN, mainDomain, dc } = useReliquaryData({ cardId, cardData, stacks, language, prices });
  if (!cardData) return null;
  // Prêt de carte (emprunt en cours) : la carte vient-elle d'un prêt ou non ?
  const borrowedFrom = (org?.loans?.items || []).find(l => isBorrow(l) && !l.deleted && !l.returnedAt && (l.items || []).some(i => i.cardId === cardId));
  const borrowLine = (
    <p className={`text-[12.5px] mt-1 mb-2 ${borrowedFrom ? 'text-sky-300' : 'text-rift-500'}`}>
      {borrowedFrom
        ? `🤝 ${t('collection.pretee_par', { name: org?.people?.byId?.get(borrowedFrom.personId)?.name || '…' })}${borrowedFrom.dueAt ? ` · ${t('collection.a_rendre_le', { date: new Date(borrowedFrom.dueAt).toLocaleDateString(locale()) })}` : ''}`
        : ownedTotal > 0 ? t('collection.pas_un_pret_cette_carte_est') : null}
    </p>
  );

  const submitForge = (o) => {
    const rect = cardRef.current?.getBoundingClientRect();
    const added = onAddCopies({ cardId, ...o });
    setForgeOpen(false);
    setTab('mine');
    if (!added?.length) return;
    requestAnimationFrame(() => {
      const to = badgeRef.current?.getBoundingClientRect();
      flyCopies(thumbSrc(cardId), added.length, rect, to).then(() => {
        if (!mounted.current) return;
        setBump(true); setTimeout(() => mounted.current && setBump(false), 600);
      });
    });
  };

  const toggleWish = () => {
    const next = currentWanted > 0 ? 0 : 1;
    const rec = byCard?.get(cardId);
    onSetWanted(cardId, next);
    // prix d'alerte ou priorité : le retrait par le cœur se rattrape
    if (!next && wishlist?.restoreWish && (rec?.maxPrice || (rec?.priority && rec.priority !== 2))) offerUndo({ message: t('collection.retiree_des_souhaits', { nom: name }), run: () => wishlist.restoreWish(rec) });
    if (next > 0) setTab('wish');
    else if (tab === 'wish') setTab('infos');
  };
  const removeWish = () => {
    const rec = byCard?.get(cardId);
    onSetWanted(cardId, 0);
    if (tab === 'wish') setTab('infos');
    if (rec && wishlist?.restoreWish) offerUndo({ message: t('collection.retiree_des_souhaits', { nom: name }), run: () => wishlist.restoreWish(rec) });
  };

  const TABS = [
    ...(currentWanted > 0 ? [{ id: 'wish', label: `♥ ${t('collection.souhait')}`, wish: true }] : []),
    { id: 'infos', label: t('collection.infos') },
    { id: 'mine', label: t('nav.ma_collection'), n: ownedTotal },
    { id: 'price', label: t('collection.prix') },
    { id: 'where', label: t('collection.wh_onglet') },
    { id: 'prints', label: t('collection.impressions'), n: prints.length > 1 ? prints.length : 0 },
    { id: 'rulings', label: t('collection.rulings'), n: rulingsN },
  ];
  const setHex = (i) => (el) => { hexRefs.current[i] = el; };
  const mightIcon = symbolsReady();
  const nav = (off) => {
    const id = neighbour(off);
    if (!id) return null;
    const a = Math.abs(off);
    return (
      <button key={off} type="button" tabIndex={-1} onClick={() => go(id, off > 0 ? 1 : -1)} aria-label={off > 0 ? t('collection.carte_suivante') : t('collection.carte_precedente')}
        className="absolute top-1/2 left-1/2 w-[260px] -ml-[130px] -mt-[182px] -z-10 transition-[transform,opacity,filter] duration-[550ms]"
        style={{ transform: `translateX(${off * 235}px) translateZ(${-260 * a}px) rotateY(${-off * 32}deg)`, opacity: a === 1 ? 0.55 : 0.22, filter: `brightness(.6)${a > 1 ? ' blur(1.5px)' : ''}` }}>
        <img src={thumbSrc(id)} alt="" onError={e => handleImageError(e, id)} className="block w-full h-auto" draggable={false} />
      </button>
    );
  };

  const onPointerDown = (e) => { drag.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e) => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - d.y) * 1.5) goRel(dx < 0 ? 1 : -1);
  };

  const onGrabDown = (e) => { grabRef.current = { y: e.clientY, moved: false }; };
  const onGrabMove = (e) => { const g = grabRef.current; if (g && Math.abs(e.clientY - g.y) > 10) { g.moved = true; grabMoved.current = Date.now(); } };
  const onGrabUp = (e) => {
    const g = grabRef.current; grabRef.current = null;
    if (!g || !g.moved) return;
    const dy = e.clientY - g.y;
    if (dy < -40) setDosFull(true);
    else if (dy > 40) setDosFull(false);
  };
  const onGrabClick = () => { if (Date.now() - grabMoved.current > 250) setDosFull(v => !v); };
  // Tap anywhere in the dossier sheet (except its buttons/links) toggles expanded <-> base.
  const onDosClick = (e) => {
    if (e.target.closest('button, a, summary, select, input, textarea')) return;
    onGrabClick();
  };

  const rarityLbl = rarityLabel(cardData.rarity);
  const ztab = (t) => (
    <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
      className={`relative px-3.5 pt-2.5 pb-[11px] font-bold text-[13px] tracking-[.02em] flex items-center gap-[7px] ${tab === t.id ? (t.wish ? 'text-[#ff8a80]' : 'text-gold-400') : 'text-rift-400 hover:text-rift-100'}`}>
      {t.label}
      {t.n ? <i ref={t.id === 'mine' ? badgeRef : undefined} className={`hexagon not-italic min-w-[18px] h-5 px-[3px] bg-gold-500/20 text-gold-400 text-[12px] grid place-items-center ${t.id === 'mine' && bump ? 'rf-bump' : ''}`}>{t.n}</i> : null}
      <span className={`absolute left-2.5 right-2.5 -bottom-px h-0.5 transition-transform duration-200 ${t.wish ? 'bg-[#ff8a80]' : 'bg-gold-400'} ${tab === t.id ? 'scale-x-100' : 'scale-x-0'}`} />
    </button>
  );

  const tabPanels = (
    <>
{tab === 'wish' && currentWanted > 0 && (
  <WishPane
    cardData={cardData}
    wish={byCard?.get(cardId) || null}
    owned={ownedTotal}
    unit={prices ? unitPrice(prices, cardId, false, priceRef()) : null}
    onWanted={onSetWanted}
    onMaxPrice={(id, v) => wishlist?.setMaxPrice(id, v)}
    onPriority={(id, p) => wishlist?.setPriority(id, p)}
    onRemove={removeWish}
    onForge={() => (onAddCopies ? setForgeOpen(true) : onAddCopy(cardId, language))}
  />
)}
{tab === 'infos' && (
  <InfosTab cardData={cardData} text={text} language={language} setLanguage={setLanguage} domains={domains} mainDomain={mainDomain} dc={dc} rarityLbl={rarityLbl} />
)}

{tab === 'mine' && (
  <CopiesTab cardId={cardId} language={language} owned={owned} ownedTotal={ownedTotal} ownedValue={ownedValue} org={org} borrowedFrom={borrowedFrom} borrowLine={borrowLine}
    onAddCopy={onAddCopy} onAddCopies={onAddCopies} onRemoveCopy={onRemoveCopy} onUpdateCard={onUpdateCard}
    setMoving={setMoving} setForgeOpen={setForgeOpen} setTab={setTab} setShowPaid={setShowPaid} toggleWish={toggleWish} />
)}

{tab === 'price' && (
  <PricesTab prices={prices} cardId={cardId} cardData={cardData} byCard={byCard} owned={owned} onUpdateCard={onUpdateCard} showPaid={showPaid} setShowPaid={setShowPaid} paidAvg={paidAvg} paidDate={paidDate} />
)}

{tab === 'where' && <WhereTab cardId={cardId} ownedTotal={ownedTotal} byCard={byCard} onSetWanted={onSetWanted} />}

{tab === 'prints' && <PrintsStrip prints={prints} cardData={cardData} stacks={stacks} cardId={cardId} pickPrint={pickPrint} />}

{tab === 'rulings' && <RulingsTab cardData={cardData} />}
    </>
  );

  // ── Phone: full-screen « Reliquaire » (mobile maquette, screen 6): top bar with
  // ✕ / set · number / ♥, the card between its two neighbours, the 4 hexagons at the
  // edge of the stage, « ＋ Ma collection » + « + Deck », and the file as a bottom sheet.
  if (mobile) {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const androidMajor = /Android (\d+)/.exec(ua)?.[1];
    // Rays off on old Android (< 10) or small machines (<= 4 cores)
    const lowEnd = isNative && ((androidMajor != null && Number(androidMajor) < 10) || ((navigator.hardwareConcurrency || 8) <= 4));
    const raysOn = !lowEnd;
    const ztabM = (t) => (
      <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`${tab === t.id ? 'on' : ''}${t.wish ? ' wt' : ''}`}>
        {t.label}
        {t.n ? <i ref={t.id === 'mine' ? badgeRef : undefined} className={t.id === 'mine' && bump ? 'rf-bump' : ''}>{t.n}</i> : null}
      </button>
    );
    return (
      <div ref={rootRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={name}
        className={`zm ${forgeOpen ? 'forge' : ''}`} style={{ '--dc': dc }}
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {raysOn && <div className="rays" aria-hidden="true" />}
        <div className="ztop">
          <button type="button" className="x" onClick={onClose} aria-label={t('collection.fermer')}>✕</button>
          <div className="eb">
            {rarityIcon(cardData.rarity) && <img src={rarityIcon(cardData.rarity)} alt="" />}
            <span className="truncate">{cardData.setName} · {cardData.code?.split('/')[0] || cardData.collectorNumber}</span>
          </div>
          <button type="button" className={`hrt ${currentWanted > 0 ? 'on' : ''}`} onClick={toggleWish}
            aria-pressed={currentWanted > 0} aria-label={currentWanted > 0 ? t('collection.retirer_des_souhaits') : t('collection.ajouter_aux_souhaits')}>♥</button>
        </div>

        <div ref={stageRef} className="stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
          {[-1, 1].map(off => {
            const id = neighbour(off);
            if (!id) return null;
            return (
              <button key={off} type="button" tabIndex={-1} className={`ghost ${off < 0 ? 'l' : 'r'}`} onClick={() => go(id, off)}
                aria-label={off > 0 ? t('collection.carte_suivante') : t('collection.carte_precedente')}>
                <img src={thumbSrc(id)} alt="" onError={(e) => handleImageError(e, id)} draggable={false} />
              </button>
            );
          })}
          <div className="cardwrap">
            <div ref={cardRef} {...tilt} className="card rf-holo rf-holo-on select-none">
            <span className="mcard block w-full"><img src={imgSrc} alt={name} draggable={false}
              onError={(e) => { if (imgSrc !== thumbSrc(cardId)) setImgSrc(thumbSrc(cardId)); else handleImageError(e, cardId); }}
              className="block w-full h-auto" /></span>
          </div>
          <Hex ref={setHex(0)} className="sat s1" style={{ width: 54, height: 62 }} label={t('cartes.energie')} aria={cardData.energy != null ? t('collection.energie', { n: cardData.energy }) : t('collection.energie_aucune')}>
            {cardData.energy != null ? <span className="men">{cardData.energy}</span> : <span className="text-rift-500 text-lg">—</span>}
          </Hex>
          <Hex ref={setHex(1)} className="sat s2" style={{ width: 54, height: 62 }} label={t('collection.puiss')} aria={cardData.might != null ? t('collection.puissance', { n: cardData.might }) : t('collection.puissance_aucune')}>
            {cardData.might != null ? (
              <b>{mightIcon ? <span className="mmask" style={maskStyle(MASK_ICON.might)} aria-hidden="true" /> : '⚔'} {cardData.might}</b>
            ) : <span className="text-rift-500 text-lg">—</span>}
          </Hex>
          <Hex ref={setHex(2)} className="sat s3" style={{ width: 54, height: 62 }} label={rarityLbl} aria={`${t('cartes.rarete')} : ${rarityLbl}`}>
            {rarityIcon(cardData.rarity) ? <img src={rarityIcon(cardData.rarity)} alt="" className="big" /> : <span className="text-gold-400 text-lg">◆</span>}
          </Hex>
          <Hex ref={setHex(3)} className="sat s4" style={{ width: 54, height: 62 }} label={domainLabel(domains[0] || 'colorless')} aria={`${t('cartes.domaine')} : ${domains.map(domainLabel).join(', ') || '—'}`}>
            {domains.length && domainIcon(domains[0]) ? <img src={domainIcon(domains[0])} alt="" className="big" /> : <span className="text-rift-500 text-lg">—</span>}
          </Hex>
          </div>
        </div>

        {((hasList && list.length > 1) || (!hasList && position)) && (
          <div className="pager">
            <button type="button" onClick={() => goRel(-1)} disabled={hasList ? idx <= 0 : !onPrev} aria-label={t('collection.carte_precedente')}>‹</button>
            <span className="tabular-nums">{hasList ? <><b>{idx + 1}</b> / {list.length}</> : position}</span>
            <button type="button" onClick={() => goRel(1)} disabled={hasList ? idx >= list.length - 1 : !onNext} aria-label={t('collection.carte_suivante')}>›</button>
            <span className="sw">{t('collection.balaie')}</span>
          </div>
        )}

        <div className="ctas">
          {deckControls ? (
            <DeckUsage deckControls={deckControls} mobile />
          ) : (
            <>
              <button type="button" className="add" onClick={() => (onAddCopies ? setForgeOpen(true) : onAddCopy(cardId, language))}>
                ＋ {onAddCopies ? t('nav.ma_collection') : t('collection.ajouter_un_exemplaire')}
              </button>
              {org?.decks && (
                <button type="button" className="dk" onClick={() => setDeckFor(true)}>+ {t('matchs.deck_2')}</button>
              )}
            </>
          )}
        </div>

        <div ref={dossierRef} className={`dos ${dosFull ? 'full' : ''}`} onClick={onDosClick}>
          <div className="grab" title={t('collection.tirer_pour_agrandir')}
            onPointerDown={onGrabDown} onPointerMove={onGrabMove} onPointerUp={onGrabUp} />
          <h3 className="truncate px-[18px]">{name}</h3>
          <div className="idl">
            <span>{typeIcon(cardData.type) && <span className="mmask" style={maskStyle(typeIcon(cardData.type))} aria-hidden="true" />}{typeLabel(cardData.type)}{(cardData.superTypes || []).includes('champion') ? ` · ${t('cartes.champion')}` : ''}</span>
            <span>{domains.map(d => domainIcon(d) && <img key={d} src={domainIcon(d)} alt="" />)}{domains.map(domainLabel).join(' / ') || '—'}</span>
            {cardData.energy != null && <span><span className="men">{cardData.energy}</span> {t('cartes.energie')}</span>}
            {cardData.might != null && <span>{mightIcon ? <span className="mmask" style={maskStyle(MASK_ICON.might)} aria-hidden="true" /> : '⚔'} {cardData.might} {t('cartes.puissance')}</span>}
          </div>
          <div className="tabsm" role="tablist" aria-label={t('collection.sections')}>{TABS.map(ztabM)}</div>
          <div className="db" role="tabpanel">{tabPanels}</div>
        </div>

        {moving && <MoveDialog stack={moving} org={org} onMove={org.moveStack} onClose={() => setMoving(null)} />}
        {forgeOpen && onAddCopies && (
          <Sheet open title={`＋ ${t('collection.ajouter_a_ma_collection')}`} onClose={() => setForgeOpen(false)}>
            <AddCopiesPanel key={cardId} cardData={cardData} defaultLanguage={initialLanguage || defaultLanguage} org={org} onAdd={submitForge} onCancel={() => setForgeOpen(false)} />
          </Sheet>
        )}
        {deckFor && org?.decks && (
          <Sheet open title={t('collection.ajouter_a_un_deck')} onClose={() => setDeckFor(false)}>
            {org.decks.items.length === 0 ? (
              <p className="text-sm text-rift-400 py-4">{t('collection.aucun_deck_pour_l_instant_creez')}</p>
            ) : (
              <div className="flex flex-col">
                {org.decks.items.map(d => (
                  <button key={d.id} type="button" onClick={() => { org.decks.save(deckWithCards(d, [cardData])); setDeckFor(false); }}
                    className="min-h-[52px] px-2 flex items-center gap-3 border-b border-rift-700 text-left hover:bg-rift-700/60">
                    <Swords className="w-4 h-4 text-gold-400" aria-hidden="true" />
                    <span className="flex-1 text-[15px] text-rift-100">{d.name}</span>
                  </button>
                ))}
              </div>
            )}
          </Sheet>
        )}
      </div>
    );
  }

  // Portail sur <body> : dans la page (z-index 1), la barre du haut resterait au-dessus de la fiche
  return createPortal(
    <div ref={rootRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={name}
      className="fixed inset-0 z-[70] text-rift-100 outline-none overflow-hidden"
      style={{ '--dc': dc, transition: '--dc .7s' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {/* background: halo of the domain colour, then rays turning slowly (mock-up .bg / .rays) */}
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true"
        style={{ background: 'radial-gradient(700px 520px at 25% 55%, color-mix(in srgb, var(--dc) 30%, transparent), transparent 70%), #04070de8', backdropFilter: 'blur(6px)' }} />
      <div className="rf-rays absolute left-[23%] top-[55%] w-[900px] h-[900px] -ml-[450px] -mt-[450px] pointer-events-none" aria-hidden="true"
        style={{ background: 'repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--dc) 14%, transparent) 0 4deg, transparent 4deg 18deg)', WebkitMask: 'radial-gradient(circle, #000 0, transparent 62%)', mask: 'radial-gradient(circle, #000 0, transparent 62%)' }} />

      <div className="relative h-full grid grid-cols-[minmax(0,46%)_minmax(0,1fr)]" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {/* ── Altar ── */}
        <div className="relative min-w-0 overflow-hidden flex flex-col items-center justify-center pt-5 pb-[30px]" style={{ perspective: 1200 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <div className="relative w-[330px] z-[2]">
            {[-2, -1, 1, 2].map(nav)}
            <div ref={ringRef} className="absolute left-1/2 top-1/2 w-[130%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none opacity-0"
              style={{ border: '3px solid #c8aa6e', boxShadow: '0 0 40px var(--dc), inset 0 0 30px var(--dc)', background: 'conic-gradient(from 0deg, rgba(200,170,110,.35), transparent 20%, rgba(200,170,110,.35) 40%, transparent 60%, rgba(200,170,110,.35) 80%, transparent)', WebkitMask: 'radial-gradient(circle, transparent 62%, #000 64%)', mask: 'radial-gradient(circle, transparent 62%, #000 64%)' }} aria-hidden="true" />
            <div ref={cardRef} {...tilt} className="rf-holo rf-holo-on relative select-none cursor-grab active:cursor-grabbing rounded-xl"
              style={{ boxShadow: '0 40px 70px #000e, 0 0 60px color-mix(in srgb, var(--dc) 45%, transparent)' }}
              onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
              <img src={imgSrc} alt={name} draggable={false} onError={(e) => { if (imgSrc !== thumbSrc(cardId)) setImgSrc(thumbSrc(cardId)); else handleImageError(e, cardId); }} className="block w-full h-auto rounded-xl" />
            </div>

            {/* the four hexagons, outside the card, no link between them */}
            <Hex ref={setHex(0)} label={t('cartes.energie')} aria={cardData.energy != null ? t('collection.energie', { n: cardData.energy }) : t('collection.energie_aucune')} style={{ right: 'calc(100% + 16px)', top: 36 }}>
              {cardData.energy != null ? <EnergyBadge value={cardData.energy} size="lg" /> : <span className="text-rift-500 text-lg">—</span>}
            </Hex>
            <Hex ref={setHex(1)} label={t('cartes.puissance')} aria={cardData.might != null ? t('collection.puissance', { n: cardData.might }) : t('collection.puissance_aucune')} style={{ left: 'calc(100% + 16px)', top: 36 }}>
              {cardData.might != null ? (
                <span className="flex items-center gap-[3px] text-rift-100">
                  {mightIcon ? <span className="block w-[22px] h-[22px]" style={maskStyle(MASK_ICON.might)} aria-hidden="true" /> : <span aria-hidden="true">⚔</span>}
                  <span className="font-display text-[24px] font-bold leading-none">{cardData.might}</span>
                </span>
              ) : <span className="text-rift-500 text-lg">—</span>}
            </Hex>
            <Hex ref={setHex(2)} label={rarityLbl} aria={`${t('cartes.rarete')} : ${rarityLbl}`} style={{ right: 'calc(100% + 16px)', bottom: 60 }}>
              {rarityIcon(cardData.rarity) ? <img src={rarityIcon(cardData.rarity)} alt="" className="w-7 h-7 object-contain" /> : <span className="text-gold-400 text-lg">◆</span>}
            </Hex>
            <Hex ref={setHex(3)} label={domainLabel(domains[0] || 'colorless')} aria={`${t('cartes.domaine')} : ${domains.map(domainLabel).join(', ') || '—'}`} style={{ left: 'calc(100% + 16px)', bottom: 60 }}>
              {domains.length ? (
                <span className="flex gap-0.5">{domains.slice(0, 2).map(d => (domainIcon(d) ? <img key={d} src={domainIcon(d)} alt="" className="w-6 h-6" /> : <span key={d} className="w-5 h-5 rounded-full" style={{ background: (DOMAIN_COLORS[d] || DOMAIN_COLORS.colorless).hex }} />))}</span>
              ) : <span className="text-rift-500 text-lg">—</span>}
            </Hex>
          </div>

          {/* pedestal (mock-up .pedestal): glow + gold line right under the card */}
          <div className="relative z-[3] w-[400px] h-[46px] -mt-2 pointer-events-none" aria-hidden="true">
            <span className="rf-breathe absolute left-[10%] right-[10%] top-2.5 h-[26px] rounded-[50%]" style={{ background: 'radial-gradient(ellipse, color-mix(in srgb, var(--dc) 70%, transparent), transparent 70%)', filter: 'blur(6px)' }} />
            <span className="absolute left-[18%] right-[18%] top-[21px] h-[3px]" style={{ background: 'linear-gradient(90deg, transparent, #e8c973, transparent)', boxShadow: '0 0 14px #e8c973' }} />
          </div>
          {((hasList && list.length > 1) || (!hasList && position)) && (
            <div className="relative z-[2] flex items-center gap-3.5 mt-1.5 text-rift-400 text-[12.5px]">
              <button type="button" onClick={() => goRel(-1)} disabled={hasList ? idx <= 0 : !onPrev} aria-label={t('collection.carte_precedente')} className="hexagon w-10 h-[46px] bg-gold-500/20 text-gold-400 text-[18px] hover:bg-gold-500/35 disabled:opacity-30">‹</button>
              <span className="tabular-nums font-display text-[15px]">{hasList ? <><b className="text-gold-400">{idx + 1}</b> / {list.length}</> : position}</span>
              <button type="button" onClick={() => goRel(1)} disabled={hasList ? idx >= list.length - 1 : !onNext} aria-label={t('collection.carte_suivante')} className="hexagon w-10 h-[46px] bg-gold-500/20 text-gold-400 text-[18px] hover:bg-gold-500/35 disabled:opacity-30">›</button>
            </div>
          )}
          {noHd && <p className="absolute bottom-3 left-0 right-0 text-center text-[12px] text-rift-500">{t('collection.image_en_haute_definition_apres_la')}</p>}
        </div>

        {/* ── Dossier ── */}
        <div className="relative min-w-0 h-full flex flex-col min-h-0 pt-[34px] pr-10 pb-6 pl-2.5" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <button type="button" onClick={onClose} aria-label={t('collection.fermer')} title={t('collection.fermer')}
            className="hexagon absolute top-[18px] right-[22px] z-20 w-10 h-[46px] bg-white/10 text-rift-300 hover:bg-gold-500/30 hover:text-gold-400 flex items-center justify-center text-[16px]">✕</button>
          <div ref={dossierRef} className="rf-dossier flex flex-col min-h-0 flex-1">
            <Header cardData={cardData} name={name} domains={domains} mightIcon={mightIcon} onAddCopies={onAddCopies} forgeOpen={forgeOpen} setForgeOpen={setForgeOpen} toggleWish={toggleWish} currentWanted={currentWanted} />

            {deckControls && (
            <DeckUsage deckControls={deckControls} />
            )}

            {forgeOpen && onAddCopies ? (
              <div className="min-h-0 overflow-auto pr-2.5">
                <AddCopiesPanel key={cardId} cardData={cardData} defaultLanguage={initialLanguage || defaultLanguage} org={org} onAdd={submitForge} onCancel={() => setForgeOpen(false)} />
              </div>
            ) : (
              <>
                <div className="flex gap-1 border-b border-rift-600 mb-4" role="tablist" aria-label={t('collection.sections')}>{TABS.map(ztab)}</div>
                <section className="flex-1 min-h-0 overflow-auto pr-2.5 [scrollbar-width:thin]" role="tabpanel">
                  {tabPanels}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
      {moving && <MoveDialog stack={moving} org={org} onMove={org.moveStack} onClose={() => setMoving(null)} />}
    </div>,
    document.body,
  );
}
