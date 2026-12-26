import React, { useEffect, useMemo, useState } from 'react';
import { HelpCircle, Landmark, Package, Sparkles } from 'lucide-react';
import { t } from '../../lib/i18n.js';
import { retroYear } from '../../lib/retrospective.js';
import { allCards, isBaseCard } from '../../lib/catalog.js';
import { largeImageSources, handleImageError } from '../../lib/nativeAssets.js';
import { MAX_TRIES, MYSTERY_CHANGED, REVEAL, artTransform, currentStreak, mysteryPool, readMystery } from '../../lib/mysteryCard.js';
import { openMystery, openRetrospective, openTour } from './MomentsHost.jsx';
import { openBoosterRoom } from '../boosters/openBoosterRoom.js';
import { LATEST_BOOSTERS, setImage } from '../../lib/setImages.js';

/** Boutons de l'accueil Collection (PC et téléphone). */
export function MomentsButtons({ className = '', buttonClassName = '' }) {
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      <button type="button" className={`btn-secondary ${buttonClassName}`} onClick={openTour}><Landmark className="w-4 h-4" aria-hidden="true" /> {t('moments.visiter')}</button>
      <button type="button" className={`btn-secondary ${buttonClassName}`} onClick={openRetrospective}><Sparkles className="w-4 h-4" aria-hidden="true" /> {t('moments.retrospective', { year: retroYear() })}</button>
      <button type="button" className={`btn-secondary ${buttonClassName}`} onClick={openMystery}><HelpCircle className="w-4 h-4" aria-hidden="true" /> {t('moments.carte_mystere')}</button>
      <button type="button" className={`btn-secondary ${buttonClassName}`} onClick={openBoosterRoom}><Package className="w-4 h-4" aria-hidden="true" /> {t('boosters.ouvrir_des_boosters')}</button>
    </div>
  );
}

/** Accueil Jeux : la carte du jour, vue d'aussi près que dans la partie en cours. */
export function MomentsCard() {
  const pool = useMemo(() => mysteryPool(allCards(), isBaseCard), []);
  const [state, setState] = useState(() => readMystery(pool));
  useEffect(() => {
    const update = () => setState(readMystery(pool));
    window.addEventListener(MYSTERY_CHANGED, update);
    window.addEventListener('focus', update); // le jour a pu changer
    return () => { window.removeEventListener(MYSTERY_CHANGED, update); window.removeEventListener('focus', update); };
  }, [pool]);
  const tries = state.guesses.length;
  const streak = currentStreak(state);
  const reveal = state.done ? 0.8 : REVEAL[Math.min(tries, REVEAL.length - 1)];
  const note = state.done === 'won' ? t('moments.gagne', { n: tries }) : state.done ? t('moments.prochaine_demain')
    : tries ? t('moments.essai', { n: tries + 1, max: MAX_TRIES }) : t('moments.accroche_mystere');
  return (
    <section className="qg-myst" aria-labelledby="moments-title" data-testid="moments-card">
      {state.cardId && <span className="qg-myst-art" aria-hidden="true"><span>
        <img src={largeImageSources(state.cardId)[0]} onError={(e) => handleImageError(e, state.cardId)} alt="" draggable={false} decoding="async" style={{ transform: artTransform(reveal) }} />
      </span></span>}
      {!state.done && <span className="qg-myst-q" aria-hidden="true">?</span>}
      <div className="qg-myst-in">
        <h3 id="moments-title">{t('moments.carte_mystere_du_jour')}</h3>
        <p>{note}{streak > 1 ? ` · ${t('moments.serie')} ${streak}` : ''}</p>
        <div className="a-cta">
          <button type="button" className={`a-btn${state.done ? ' ghost' : ''}`} onClick={openMystery}>{state.done ? t('moments.voir_la_reponse') : tries ? t('moments.reprendre') : t('moments.jouer')}</button>
          <button type="button" className="a-btn ghost" onClick={openRetrospective}>{t('moments.retrospective', { year: retroYear() })}</button>
        </div>
      </div>
    </section>
  );
}

/** Accueil Jeux : la salle des boosters et le scellé d'entraînement. */
export function BoosterCard() {
  const packs = LATEST_BOOSTERS.map(setImage).filter(Boolean);
  return (
    <section className="qg-boost" aria-labelledby="boosters-title" data-testid="booster-card">
      <span className="qg-boost-art" aria-hidden="true">{packs.map((src, i) => <img key={src} src={src} alt="" draggable={false} decoding="async" style={{ '--k': i - (packs.length - 1) / 2 }} />)}</span>
      <div>
        <h3 id="boosters-title">{t('boosters.scelle_d_entrainement')}</h3>
        <p>{t('boosters.accroche')}</p>
        <div className="a-cta"><button type="button" className="a-btn" onClick={openBoosterRoom}>{t('boosters.ouvrir_des_boosters')}</button></div>
      </div>
    </section>
  );
}
