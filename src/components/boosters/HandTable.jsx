import React, { useMemo, useState } from 'react';
import { displayName } from '../../lib/cardLocale.js';
import { largeImageSources, handleImageError } from '../../lib/nativeAssets.js';
import { championInZone, mulligan, newHand } from '../../lib/handSim.js';
import { simulateHands } from '../../lib/handStats.js';
import { GAME } from '../../lib/probability.js';
import { t } from '../../lib/i18n.js';
import { energyAt, nextTurn } from '../../lib/limitedDeck.js';
import { percent } from './boosterText.js';

/** Mains d'essai : garder ou remplacer, puis jouer les tours en voyant ce qui est payable. */
export default function HandTable({ deck, getCard, onDeck }) {
  const [deal, setDeal] = useState(0);
  const [state, setState] = useState(() => newHand(deck));
  const [picked, setPicked] = useState(/** @type {number[]} */ ([]));
  const stats = useMemo(() => simulateHands(deck, { costOf: (id) => getCard(id)?.energy ?? 0 }), [deck, getCard]);
  const champion = championInZone(deck) ? getCard(deck.championId) : null;
  const energy = energyAt(state.turn);
  const playable = (c) => state.turn > 0 && (c.energy ?? 0) <= energy;
  const toggle = (i) => setPicked(p => (p.includes(i) ? p.filter(x => x !== i) : p.length < GAME.mulliganMax ? [...p, i] : p));
  const fresh = () => { setState(newHand(deck)); setPicked([]); setDeal(d => d + 1); };
  const keep = () => { setState(s => (picked.length ? mulligan(s, picked) : { ...s, mulliganDone: true })); setPicked([]); };
  const cards = state.hand.map(getCard);
  const img = (c) => <img src={largeImageSources(c.id)[0]} onError={(e) => handleImageError(e, c.id)} alt="" draggable={false} />;
  return (
    <div className="bo-hand">
      <div className="bo-hand-info">
        <p role="status" className="bo-hand-say">
          {!state.mulliganDone ? t('boosters.garde_ou_remplace', { n: GAME.mulliganMax })
            : !state.turn ? t('boosters.main_gardee')
              : t('boosters.tour', { turn: state.turn, energy, n: cards.filter(playable).length })}
        </p>
        <dl className="mm-stats">
          <div><dt>{t('boosters.debut_facile')}</dt><dd>{percent(stats.lowCost.mulligan)}</dd></div>
          <div><dt>{t('boosters.cout_moyen')}</dt><dd>{stats.avgCost.toLocaleString(t('boosters.locale'), { maximumFractionDigits: 1 })}</dd></div>
          <div><dt>{t('boosters.pioche')}</dt><dd>{state.library.length}</dd></div>
        </dl>
      </div>
      <ul className="bo-cards" key={deal}>
        {champion && <li className="champ"><span className={playable(champion) ? 'can' : ''}>{img(champion)}</span><b>{displayName(champion)}</b><small>{t('boosters.zone_champion')}</small></li>}
        {cards.map((c, i) => (
          <li key={`${i}-${c.id}`} style={{ '--i': i }}>
            <button type="button" disabled={state.mulliganDone} aria-pressed={state.mulliganDone ? undefined : picked.includes(i)} onClick={() => toggle(i)}
              className={picked.includes(i) ? 'out' : playable(c) ? 'can' : ''} aria-label={displayName(c)}>{img(c)}</button>
            <b>{displayName(c)}</b>
            <small>{picked.includes(i) ? t('boosters.a_remplacer') : playable(c) ? t('boosters.payable') : t('boosters.energie', { n: c.energy ?? 0 })}</small>
          </li>
        ))}
      </ul>
      <div className="bo-row center bo-act">
        {!state.mulliganDone
          ? <button type="button" className="mm-btn" onClick={keep}>{picked.length ? t('boosters.remplacer', { n: picked.length }) : t('boosters.garder')}</button>
          : <button type="button" className="mm-btn" onClick={() => setState(s => nextTurn(s, !!deck.legendId))} disabled={!state.library.length}>{t('boosters.tour_suivant')}</button>}
        <button type="button" className="bo-ghost" onClick={fresh}>{t('boosters.nouvelle_main')}</button>
        <button type="button" className="bo-ghost" onClick={onDeck}>{t('boosters.revoir_le_deck')}</button>
      </div>
      <p className="bo-fine">{t('boosters.note_main')}</p>
    </div>
  );
}
