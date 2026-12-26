import React, { useCallback, useEffect, useRef, useState } from 'react';

import { t } from '../../lib/i18n.js';

import { motionOk } from '../../lib/motion.js';
import { euro } from '../../lib/prices.js';

import { artVars } from '../../lib/legendFocus.js';
import { useBackHandler } from '../../lib/backButton.js';

import { getCardThumbUrl } from '../../lib/cardMatcher.js';

/**
 * Écran d'ouverture « Le Seuil » (PLAN-ouverture-seuil.md, maquette
 * archive/maquettes/jeux/accueil.html#A + seuil.html#0 « Éventail » ;
 * version téléphone PLAN-mobile-univers.md § 2, maquette mobile-univers.html
 * scrSeuil — coupe horizontale, gestes, retour Android).
 *
 * Le composant ne lit aucune donnée lui-même : tout vient des props (calculé
 * par ThresholdGate.jsx). Deux côtés réels <button> (accessibles), la ligne en
 * biais (PC, --x) ou horizontale (mobile, --y), le médaillon R central, la case
 * « ouvrir directement sur mon dernier univers » et la pastille « ⇄ deck affiché ».
 *
 * Séquence de choix : le côté choisi avale l'écran (0,72 s) → onChoose(universe,
 * { remember }) → fondu du calque (0,45 s, 150 ms si animations coupées) → onDone().
 */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default function UniverseThreshold({
  mobile = false,
  lastUniverse = 'collection',
  summary = {},          // { total, value, valueSinceMonday }
  recent = [],           // [{ cardId }] — 5 derniers ajouts, dédoublonnés
  opening = {},          // { deck, legendId, source } (src/lib/arena.js openingDeck)
  openingLegendLabel = '',
  pinnedId = null,       // rf_seuil_deck
  deckOptions = [],      // [{ id, name, legendId, legendLabel, wins, losses }]
  nextEventLabel = null, // « J-5 · soirée #7 »
  onChoose,              // (universe, { remember }) => void
  onPin,                 // (deckId | 'random' | null) => void
  onDone,                // () => void — démonte l'écran
}) {
  const [go, setGo] = useState(null);       // 'go-c' | 'go-j'
  const [fading, setFading] = useState(false);
  const [remember, setRemember] = useState(false);
  const [pop, setPop] = useState(false);    // fenêtre / feuille de choix du deck
  const busyRef = useRef(false);
  const rememberRef = useRef(false);
  rememberRef.current = remember;
  const onChooseRef = useRef(onChoose);
  onChooseRef.current = onChoose;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const calm = !motionOk();

  const lastSideRef = useRef(null);
  const otherSideRef = useRef(null);

  const choose = useCallback(async (u) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const animated = motionOk();
    if (animated) {
      setGo(u === 'collection' ? 'go-c' : 'go-j');
      await wait(720);
    }
    onChooseRef.current(u, { remember: rememberRef.current });
    setFading(true);
    await wait(animated ? 450 : 150);
    onDoneRef.current();
  }, []);
  const chooseRef = useRef(choose);
  chooseRef.current = choose;

  // Focus initial sur le côté du dernier univers ; clavier PC : ← → Entrée Échap
  useEffect(() => {
    (lastUniverse === 'jeux' ? otherSideRef : lastSideRef).current?.focus?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (busyRef.current) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape' && pop) { setPop(false); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); chooseRef.current('collection'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); chooseRef.current('jeux'); }
      else if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); chooseRef.current(lastUniverse === 'jeux' ? 'jeux' : 'collection'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pop, lastUniverse]);

  // Retour Android sur l'écran d'ouverture : ouvre le dernier univers (pas de sortie)
  useBackHandler(mobile, () => { chooseRef.current(lastUniverse === 'jeux' ? 'jeux' : 'collection'); });

  // Gestes tactiles (mobile) : glisser ≥ 60 px vers le haut = Collection, vers le bas = Jeux
  const swipeY = useRef(null);
  const onPointerDown = (e) => {
    if (e.target.closest('.deckc, .dpop, .sheet, .remember, .rem')) return;
    swipeY.current = e.clientY;
  };
  const onPointerUp = (e) => {
    if (swipeY.current == null) return;
    const dy = e.clientY - swipeY.current;
    swipeY.current = null;
    if (dy < -60) chooseRef.current('collection');
    else if (dy > 60) chooseRef.current('jeux');
  };

  // ── Données d'affichage ────────────────────────────────────────────────
  const deck = opening.deck || null;
  const fan = recent.length
    ? recent.map((r, i) => (
      <img key={r.cardId} src={getCardThumbUrl(r.cardId)} alt=""
        style={mobile
          ? { '--r': `${(i - 2) * 10}deg`, transform: `rotate(${(i - 2) * 10}deg)` }
          : { '--r': `${(i - 2) * 9}deg`, transform: `rotate(${(i - 2) * 9}deg)`, marginLeft: `${-75 + (i - 2) * 34}px` }} />
    ))
    : [0, 1, 2].map((i) => (
      <span key={i} className="backcard" style={mobile
        ? { '--r': `${(i - 1) * 10}deg`, transform: `rotate(${(i - 1) * 10}deg)` }
        : { '--r': `${(i - 1) * 9}deg`, transform: `rotate(${(i - 1) * 9}deg)`, marginLeft: `${-75 + (i - 1) * 34}px` }}>
        <span className="emb"><span>R</span></span>
      </span>
    ));
  const subCol = (
    <>
      <b>{summary.total ?? 0}</b> {t('collection.cartes')} · <b>{summary.valueText ?? euro(summary.value)}</b>
      {summary.valueSinceMonday != null && summary.valueSinceMonday !== 0 && (
        <> · <span className="up">{summary.valueSinceMonday > 0 ? '+' : '−'}{Math.abs(Math.round(summary.valueSinceMonday))} € {t('collection.variation_de_la_valeur_totale_depuis_2')}</span></>
      )}
    </>
  );
  const subJx = deck
    ? nextEventLabel && <b>{nextEventLabel}</b>
    : <>{openingLegendLabel} · <b>{t('commun.cree_ton_premier_deck')}</b></>;
  const deckcLabel = deck
    ? <>⇄ {t('commun.deck_affiche')} <b>{deck.name}</b></>
    : <>⇄ <b>{t('commun.legende_au_hasard')}</b> · {t('commun.aucun_deck')}</>;
  const pinValue = (id) => { onPin(id); };
  const randThumb = opening.source === 'random' && opening.legendId
    ? getCardThumbUrl(opening.legendId)
    : (deck?.legendId || deckOptions[0]?.legendId) ? getCardThumbUrl(deck?.legendId || deckOptions[0].legendId) : null;
  const pickPanel = (
    <>
      <h4>{t('commun.deck_a_l_ouverture')} <button type="button" onClick={() => setPop(false)}>✕</button></h4>
      {deckOptions.map((d) => (
        <button key={d.id} type="button" className={`opt${pinnedId === d.id ? ' on' : ''}`} onClick={() => pinValue(d.id)}>
          {d.legendId && <img src={getCardThumbUrl(d.legendId)} alt="" />}
          <div><b>{d.name}</b><small>{d.legendLabel} · {d.wins}-{d.losses}</small></div>
        </button>
      ))}
      <button type="button" className={`opt rand${pinnedId === 'random' ? ' on' : ''}`} onClick={() => pinValue('random')}>
        {randThumb && <img src={randThumb} alt="" />}
        <div><b>{t('commun.legende_au_hasard')}</b><small>{deckOptions.length ? t('commun.une_legende_differente_a_chaque') : t('commun.aucun_deck_pour_l_instant_change')}</small></div>
      </button>
    </>
  );

  const cls = `thx${fading ? ' fading' : ''}${calm ? ' calm' : ''}`;
  const lastCls = lastUniverse === 'jeux' ? 'lj' : 'lc';

  if (mobile) {
    return (
      <div className={cls} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div className={`su ${lastCls}${go ? ` ${go}` : ''}`} role="dialog" aria-modal="true" aria-label={t('commun.choisir_un_univers')}>
          <button type="button" ref={lastUniverse === 'collection' ? lastSideRef : otherSideRef} className="zc" aria-label={t('commun.ouvrir_la_collection')} onClick={() => choose('collection')}>
            {lastUniverse === 'collection' && <span className="last">{t('commun.derniere_fois')}</span>}
            <div className="fanm">{fan}</div>
            <div className="lab">
              <div className="big foil">{t('nav.collection')}</div>
              <small>{subCol}</small>
            </div>
          </button>
          <button type="button" ref={lastUniverse === 'jeux' ? lastSideRef : otherSideRef} className="zj" aria-label={t('commun.ouvrir_jeux')} style={artVars(opening.legendId)} onClick={() => choose('jeux')}>
            <div className="art" /><div className="str" />
            {lastUniverse === 'jeux' && <span className="last">{t('commun.derniere_fois')}</span>}
            <div className="lab">
              <div className="big">JEUX<i>{"//"}</i></div>
              {subJx && <small>{subJx}</small>}
            </div>
          </button>
          <button type="button" className="deckc" onClick={() => setPop((v) => !v)}>{deckcLabel}</button>
          <div className="seam" />
          <div className="mid"><span className="emb"><span>R</span></span><span className="q">{t('commun.ou_va_t_on')} <i>?</i></span></div>
          <label className="remember rem">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            {t('commun.ouvrir_sur_mon_dernier_univers')}
          </label>
          <div className={`sheet${pop ? ' on' : ''}`} role="menu">{pickPanel}</div>
        </div>
      </div>
    );
  }

  return (
    <div className={cls}>
      <div className={`s1 ${lastCls}${go ? ` ${go}` : ''}`} role="dialog" aria-modal="true" aria-label={t('commun.choisir_un_univers')}>
        <button type="button" ref={lastUniverse === 'collection' ? lastSideRef : otherSideRef} className="side col" aria-label={t('commun.ouvrir_la_collection')} onClick={() => choose('collection')}>
          <div className="aur" />
          <div className="fan">{fan}</div>
          {lastUniverse === 'collection' && <span className="last">{t('commun.derniere_fois')}</span>}
          <div className="lab">
            <div className="big foil">{t('nav.collection')}</div>
            <div className="sub">{subCol}</div>
          </div>
        </button>
        <button type="button" ref={lastUniverse === 'jeux' ? lastSideRef : otherSideRef} className="side jx" aria-label={t('commun.ouvrir_jeux')} style={artVars(opening.legendId)} onClick={() => choose('jeux')}>
          <div className="hero" /><div className="str" />
          {lastUniverse === 'jeux' && <span className="last">{t('commun.derniere_fois')}</span>}
          <div className="lab">
            <div className="big">JEUX<i>{"//"}</i></div>
            <div className="sub">{subJx}</div>
          </div>
        </button>
        <button type="button" className="deckc" onClick={() => setPop((v) => !v)}>{deckcLabel}</button>
        {pop && <div className="dpop" role="menu">{pickPanel}</div>}
        <div className="seam" />
        <div className="mid"><div className="emb"><span>R</span></div><div className="q">{t('commun.ou_va_t_on')} <i>?</i></div></div>
        <label className="remember">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          {t('commun.ouvrir_directement_sur_mon_dernier')} · <kbd>←</kbd> {t('nav.collection')} <kbd>→</kbd> {t('commun.jeux')}
        </label>
      </div>
    </div>
  );
}
