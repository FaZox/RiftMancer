import React, { useEffect, useRef, useState } from 'react';

import { Search, Settings, Keyboard, Info, ArrowLeftRight } from 'lucide-react';

import { APP_VERSION } from '../lib/appVersion.js';
import { matchResult } from '../lib/matchStats.js';

import { t } from '../lib/i18n.js';
import { gameNavigation, gameRouteLabel, gameTabTarget, rememberGamePage, GAME_GROUPS } from '../lib/gameNavigation.js';
import ArenaTicker from '../components/jeux/ArenaTicker.jsx';

/**
 * Coquille de l'univers Jeux, PC (PLAN-jeux-arene.md § 3.1, maquette
 * archive/maquettes/jeux/identites.html#A → arene()) : barre du haut noire
 * avec trait cyan (logo RIFT//ARÈNE, onglets inclinés QG / Decks / Matchs,
 * indicateur « J-n · soirée », recherche Ctrl K, bouton COLLECTION doré),
 * contenu sur trame de grille 44 px, bandeau « EN DIRECT » cyan en bas.
 * Remplace l'habillage Collection (CollectionTopBar) quand universe === 'jeux'.
 */

// Barre à 5 entrées, les mêmes dans les deux modes, le reste dans « Plus ».
// [id, nom, fonction (infobulle), pages couvertes].
const HINTS = {
  qg: () => t('commun.accueil_des_jeux'),
  decks: () => t('commun.construire_et_gerer_les_decks'),
  jouer: () => t('commun.matchs_et_soiree'),
  meta: () => t('commun.meta_legendes_et_actus'),
  legendes: () => t('commun.decouvrir_les_legendes_et_leurs_decks'),
  actus: () => t('commun.banlist_spoilers_calendrier'),
  cercle: () => t('cercle.classement_amical'),
  codex: () => t('commun.regles_mots_cles_rulings_arbitrage'),
};
// « Jouer » et « Méta » sont des hubs à onglets (GAME_GROUPS)
const entry = (id, style) => [id, gameRouteLabel(id, style) || id, HINTS[id]?.() || '', GAME_GROUPS[id] || [id]];
export default function ArenaShell({ page, onChange, onSearch, onCollection, live = null, ticker = [], children, playStyle = 'amis', onStyleChange, decks = [], matches = [], onSettings, onHelp, onTable }) {
  const [more, setMore] = useState(false);
  const [menu, setMenu] = useState(false);
  const brand = useRef(null);
  const nDecks = decks.filter(d => !d.deleted).length;
  const live_ = matches.filter(m => !m.deleted);
  const wins = live_.filter(m => matchResult(m) === 'win').length;
  const losses = live_.filter(m => matchResult(m) === 'loss').length;
  const nav = gameNavigation(playStyle, page, 5);
  const TABS = nav.primary.map(id => entry(id, playStyle));
  const MORE = nav.more.map(id => entry(id, playStyle));
  const subs = playStyle === 'compet' ? {
    decks: nDecks ? t('meta.decks', { n: nDecks }) : t('commun.a_construire'),
    jouer: live_.length ? `${wins}${t('cercle.v')} · ${losses}${t('cercle.d')}` : t('nav.soiree_et_bilan'),
  } : {};

  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !brand.current?.contains(e.target)) setMenu(false); };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [menu]);
  const pick = (fn) => () => { setMenu(false); fn?.(); };
  const group = useRef(null);
  const trigger = useRef(null);
  const moreActive = page === 'codex'; // Légendes et Actus allument l'onglet Méta, qui les contient
  useEffect(() => { rememberGamePage(page); }, [page]);
  useEffect(() => {
    if (!more) return;
    const close = () => { setMore(false); trigger.current?.focus(); };
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
    };
    const onPointer = (event) => { if (!group.current?.contains(event.target)) close(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [more]);
  const renderTab = ([id, label, hint, pages]) => {
    const select = () => {
      setMore(false);
      const to = gameTabTarget(id, page);
      onChange(to === 'compet' && playStyle !== 'compet' ? 'matches' : to);
    };
    const on = pages.includes(page);
    return <a key={id} data-page={id} title={hint} aria-label={hint ? `${label} — ${hint}` : label} role="button" tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); } }}
      className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined} onClick={select}>
      <span>{label}{subs[id] && <small>{subs[id]}</small>}</span>
    </a>;
  };
  return (
    <div className="arena">
      <header className="a-top">
        <div className="a-brand" ref={brand}>
          <button type="button" className="a-emb" aria-haspopup="menu" aria-expanded={menu} title={t('commun.menu')} aria-label={t('commun.menu')} onClick={() => setMenu(m => !m)}><span>R</span></button>
          <div className="a-brandtxt"><b>{t('commun.rift_arene')}</b><small>{playStyle === 'amis' ? t('commun.amis') : t('commun.compet')}</small></div>
          {menu && (
            <div className="a-menu" role="menu">
              <button type="button" role="menuitem" onClick={pick(() => onSettings?.())}><Settings />{t('nav.reglages')}</button>
              <button type="button" role="menuitem" onClick={pick(() => onStyleChange?.(playStyle === 'amis' ? 'compet' : 'amis'))}><ArrowLeftRight />{playStyle === 'amis' ? t('commun.passer_en_competition') : t('commun.passer_en_entre_amis')}</button>
              <button type="button" role="menuitem" onClick={pick(onHelp)}><Keyboard />{t('commun.aide_et_raccourcis')}</button>
              <button type="button" role="menuitem" onClick={pick(() => onSettings?.('about'))}><Info />{t('commun.a_propos')} · v{APP_VERSION}</button>
            </div>
          )}
        </div>
        <nav className="a-tabs" aria-label={t('commun.navigation_jeux')}>
          {TABS.map(renderTab)}
          <div className="a-more-group" ref={group}>
            <button ref={trigger} type="button" className={`a-more${moreActive ? ' on' : ''}`}
              aria-current={moreActive ? 'page' : undefined} aria-expanded={more} aria-controls="arena-more" onClick={() => setMore(v => !v)}>
              <span>{t('commun.plus')}</span>
            </button>
            <div className="a-more-list" id="arena-more" hidden={!more}>{MORE.map(([id, label, hint]) => renderTab([id, label, hint, [id]]))}</div>
          </div>
        </nav>
        {live && <div className="a-live"><i aria-hidden="true" />{live}</div>}
        <span className="a-sp" />
        {onSearch && (
          <button type="button" className="a-search" onClick={onSearch} aria-label={t('commun.rechercher')}>
            <Search aria-hidden="true" />
            <span>{t('commun.rechercher')}</span>
            <kbd>{t('commun.ctrl_k')}</kbd>
          </button>
        )}
        <button type="button" className="a-table" onClick={onTable} title={t('commun.ouvrir_la_table_de_jeu')} aria-label={t('nav.table')}>
          <i aria-hidden="true" /><b aria-hidden="true">⚔</b><small>{t('nav.table')}</small>
        </button>
        {onSettings && <button type="button" className="a-gear" onClick={() => onSettings()} title={t('nav.reglages')} aria-label={t('nav.reglages')}><Settings aria-hidden="true" /></button>}
        <button type="button" className="a-swap" onClick={onCollection} title={t('commun.retour_a_l_univers_collection_ctrl')}>
          {t('commun.collection')}
        </button>
      </header>
      <div className="a-mainwrap">{children}</div>
      <ArenaTicker items={ticker} />
    </div>
  );
}
