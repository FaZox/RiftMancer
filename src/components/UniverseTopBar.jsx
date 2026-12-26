import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { t } from '../lib/i18n.js';
import { writePlayStyle, subscribePlayStyle } from '../lib/playStyle.js';
import ArenaTicker from './jeux/ArenaTicker.jsx';

/**
 * Barre du haut du téléphone (PLAN-mobile-univers.md § 1, maquette mobile-univers.html) :
 * - Collection : R doré, « RiftMancer · Collection », recherche, pilule JEUX (cyan) ;
 * - Jeux (Arène) : RIFT//ARÈNE, « ● J-5 » si une soirée est prévue, pilule COLLECTION (dorée),
 *   puis le bandeau « Infos » (sources locales, masqué s'il est vide).
 * La pilule lance le passage « Volet » (onSwitch → playVolet).
 */
export default function UniverseTopBar({ universe = 'collection', onSwitch, onSearch, live = null, ticker = [], playStyle = 'amis' }) {
  const [currentStyle, setCurrentStyle] = useState(playStyle);
  useEffect(() => subscribePlayStyle(setCurrentStyle), []);
  if (universe === 'jeux') {
    return (
      <header className="utop utop-j">
        <div className="utop-row">
          <span className="a-logo" aria-label="RiftMancer Arène" title={t('nav.univers_jeux')}>RIFT<i>{"//"}</i><b>ARÈNE</b></span>
          <div className="utop-style"><button title={t('codex.entre_amis')} aria-label={t('codex.entre_amis')} aria-pressed={currentStyle==='amis'} className={currentStyle==='amis'?'on':''} onClick={()=>writePlayStyle('amis')}>☺</button><button title={t('nav.competition')} aria-label={t('nav.competition')} aria-pressed={currentStyle==='compet'} className={currentStyle==='compet'?'on':''} onClick={()=>writePlayStyle('compet')}>⚔</button></div>
          <span className="utop-style-name">{currentStyle==='compet' ? t('nav.competition') : t('codex.entre_amis')}</span>
          {live && <span className="utop-live"><i aria-hidden="true" />{live}</span>}
          <button type="button" className="utop-col" onClick={() => onSwitch?.('collection')}>{t('commun.collection')}</button>
        </div>
        <ArenaTicker items={ticker} mobile />
      </header>
    );
  }
  return (
    <header className="utop utop-c">
      <div className="utop-row">
        <span className="utop-emb" aria-hidden="true"><span>R</span></span>
        <span className="utop-t"><span className="utop-foil">RiftMancer</span><small>{t('nav.collection')}</small></span>
        <button type="button" className="utop-ic" onClick={onSearch} aria-label={t('reglages.rechercher')}><Search size={17} aria-hidden="true" /></button>
        <button type="button" className="utop-jeux" onClick={() => onSwitch?.('jeux')}>{t('collection.jeux')}</button>
      </div>
    </header>
  );
}
