import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import ModalFrame from '../common/ModalFrame.jsx';
import { useBackHandler } from '../../lib/backButton.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { deckProfile, playableOdds, simulateCurve, suggestSwaps, applySwap, TURNS } from '../../lib/deckCoach.js';
import { energyAt } from '../../lib/limitedDeck.js';
import { RULES, banStatus, deckFormat, cardKey } from '../../lib/deckRules.js';
import { indexDeckStock } from '../../lib/deckAvailability.js';
import { saveVersion } from '../../lib/deckVersions.js';
import { offerUndo } from '../../lib/undo.js';
import { t, locale } from '../../lib/i18n.js';
import '../../styles/deck-coach.css';

const getCard = (id) => getMatcher().getCardData(id);
const nameOf = (id) => { const c = getCard(id); return c ? getLocalizedName(c, displayLanguage()) : id; };
const percent = (v) => Math.round(v * 100);
const decimal = (v) => v.toLocaleString(locale(), { maximumFractionDigits: 1 });
const Art = ({ id }) => <img className="coach-art" src={thumbSrc(id)} onError={(e) => handleImageError(e, id)} alt="" width="90" height="126" loading="lazy" decoding="async" />;

/** « Coach » : les premiers tours du deck, et des échanges à essayer avec les cartes libres. */
export default function DeckCoach({ deck, decks, copies, loans = [], onClose }) {
  useBackHandler(true, onClose);
  const [swaps, setSwaps] = useState(null); // null = recherche en cours
  const [tried, setTried] = useState(null);

  const size = useMemo(() => deckProfile(deck, getCard).size, [deck]);
  const shown = useMemo(() => (tried ? applySwap(deck, tried) : deck), [deck, tried]);
  const base = useMemo(() => simulateCurve(deck, getCard), [deck]);
  const sim = useMemo(() => (tried ? simulateCurve(shown, getCard) : base), [shown, tried, base]);
  const odds = useMemo(() => playableOdds(shown, getCard, { turns: TURNS }), [shown]);

  // la recherche d'échanges attend que la fenêtre soit affichée
  useEffect(() => {
    setSwaps(null);
    setTried(null);
    const timer = setTimeout(() => {
      const candidates = indexDeckStock(copies, { getCard, loans }).freeCopies.map((c) => getCard(c.cardId)).filter(Boolean);
      const free = new Map();
      for (const c of candidates) free.set(cardKey(c), (free.get(cardKey(c)) || 0) + 1);
      const freeOf = (card) => free.get(cardKey(card)) || 0;
      const format = deckFormat(deck);
      const limitOf = (card) => banStatus(card, undefined, format)?.max ?? RULES.maxCopies;
      setSwaps(suggestSwaps(deck, getCard, { candidates, limitOf, freeOf }));
    }, 50);
    return () => clearTimeout(timer);
  }, [deck, copies, loans]);

  const apply = (swap) => {
    const before = { ...deck, versions: deck.versions || [] };
    decks.save(applySwap(saveVersion(deck, t('decks.coach_version')), swap));
    offerUndo({ message: t('decks.coach_applique', { n: swap.qty, from: nameOf(swap.from), to: nameOf(swap.to) }), run: () => decks.save(before) });
  };

  const noSwap = () => {
    if (base.stuck.length) return t('decks.coach_sans_gain');
    return base.emptyRate >= 0.5 ? t('decks.coach_main_vide') : t('decks.coach_aucune_bloquee');
  };
  const top = energyAt(TURNS);
  const title = t('decks.coach_titre', { name: deck.name });
  return (
    <ModalFrame onClose={onClose} label={title} className="z-50 flex items-center justify-center sm:p-4" backdropClassName="bg-black/80" panelClassName="coach">
      <header className="coach-head">
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label={t('collection.fermer')}><X className="w-5 h-5" /></button>
      </header>

      {!size ? <p className="coach-note">{t('decks.coach_vide')}</p> : (<>
        <p className="coach-verdict" aria-live="polite">{t('decks.coach_phrase', { p: percent(sim.usedRate), turns: TURNS })}</p>
        {size < RULES.mainMin && <p className="coach-warn">{t('decks.coach_incomplet', { n: size, min: RULES.mainMin })}</p>}
        {tried && (
          <p className="coach-trying">
            <span>{t('decks.coach_essai', { n: tried.qty, from: nameOf(tried.from), to: nameOf(tried.to), p: percent(base.usedRate) })}</span>
            <button type="button" className="coach-btn" onClick={() => setTried(null)}>{t('decks.coach_revenir')}</button>
          </p>
        )}

        <ol className="coach-frieze">
          {odds.map((o, i) => (
            <li key={o.turn}>
              <div className="coach-bar" aria-hidden="true">
                <div className="coach-cap" style={{ height: `${(o.energy / top) * 100}%` }}>
                  <div className="coach-fill" style={{ transform: `scaleY(${sim.spent[i] / o.energy})` }} />
                </div>
              </div>
              <b>{t('decks.coach_tour', { n: o.turn })}</b>
              <span>{t('decks.coach_energie', { spent: decimal(sim.spent[i]), energy: o.energy })}</span>
              <span className="coach-muted">{t('decks.coach_jouable', { p: percent(o.p) })}</span>
            </li>
          ))}
        </ol>

        {sim.stuck.length > 0 && (
          <section>
            <h3>{t('decks.coach_bloquees')}</h3>
            <ul className="coach-stuck">
              {sim.stuck.map((s) => (
                <li key={s.cardId}>
                  <Art id={s.cardId} />
                  <b>{nameOf(s.cardId)}</b>
                  <span>{getCard(s.cardId)?.type === 'spell' ? t('decks.coach_garde', { n: Math.round(s.rate * 10) }) : t('decks.coach_bloque', { n: Math.round(s.rate * 10) })}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-live="polite">
          <h3>{t('decks.coach_echanges')}</h3>
          {swaps === null && <p className="coach-muted">{t('decks.coach_recherche')}</p>}
          {swaps?.length === 0 && <p className="coach-muted">{noSwap()}</p>}
          <ul className="coach-swaps">
            {swaps?.map((s) => (
              <li key={s.from + s.to}>
                <figure><Art id={s.from} /><figcaption>{t('decks.coach_retirer', { n: s.qty, name: nameOf(s.from) })}</figcaption></figure>
                <ArrowRight className="coach-arrow" aria-hidden="true" />
                <figure><Art id={s.to} /><figcaption>{t('decks.coach_ajouter', { n: s.qty, name: nameOf(s.to) })}</figcaption></figure>
                <p>{t('decks.coach_effet', { before: percent(s.before), after: percent(s.after) })}</p>
                <div className="coach-actions">
                  <button type="button" className="coach-btn" aria-pressed={tried === s} onClick={() => setTried(tried === s ? null : s)}>{t('decks.coach_essayer')}</button>
                  <button type="button" className="coach-btn main" onClick={() => apply(s)}>{t('decks.coach_appliquer')}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </>)}

      <p className="coach-note">{t('decks.coach_limites')}</p>
    </ModalFrame>
  );
}
