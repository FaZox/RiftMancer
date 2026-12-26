import React, { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Equal, X } from 'lucide-react';
import ModalFrame from '../common/ModalFrame.jsx';
import { allCards, isBaseCard } from '../../lib/catalog.js';
import { displayName } from '../../lib/cardLocale.js';
import { domainName } from '../../lib/deckBoard.js';
import { rarityLabel, typeLabel } from '../../data/sampleCards.js';
import { largeImageSources, handleImageError } from '../../lib/nativeAssets.js';
import { t } from '../../lib/i18n.js';
import {
  MAX_TRIES, REVEAL, mysteryPool, readMystery, writeMystery, playGuess, compareCards, currentStreak, suggest, shareText, artTransform,
} from '../../lib/mysteryCard.js';
import '../../styles/moments.css';

const HINT = {
  same: [Check, () => t('moments.indice_same')], part: [Equal, () => t('moments.indice_part')], no: [X, () => t('moments.indice_no')],
  up: [ArrowUp, () => t('moments.indice_up')], down: [ArrowDown, () => t('moments.indice_down')],
};
const domainsText = (c) => (c.domains || [c.domain]).filter(Boolean).map(domainName).join(' + ') || '—';

function Hint({ label, value, state }) {
  const [Icon, say] = HINT[state];
  return (
    <span className={`mm-hint ${state}`}>
      <small>{label}</small>
      <b>{value ?? '—'}</b>
      <Icon className="mm-hint-icon" aria-hidden="true" />
      <span className="sr-only">{say()}</span>
    </span>
  );
}

function GuessRow({ card, answer }) {
  const h = compareCards(card, answer);
  return (
    <li className={`mm-guess${h.correct ? ' won' : ''}`}>
      <strong>{displayName(card)}</strong>
      <div className="mm-hints">
        <Hint label={t('moments.extension')} value={card.setName || card.set} state={h.set} />
        <Hint label={t('moments.type')} value={typeLabel(card.type)} state={h.type} />
        <Hint label={t('moments.domaine')} value={domainsText(card)} state={h.domain} />
        <Hint label={t('moments.rarete')} value={rarityLabel(card.rarity)} state={h.rarity} />
        <Hint label={t('moments.energie')} value={card.energy} state={h.energy} />
        <Hint label={t('moments.puissance')} value={card.might} state={h.might} />
      </div>
    </li>
  );
}

function Result({ state, guesses, answer }) {
  const [copied, setCopied] = useState(null);
  const { played, won, best } = state.stats;
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareText(state, guesses, answer, t('moments.carte_mystere'))); setCopied('ok'); } catch { setCopied('bad'); }
  };
  return (
    <div className="mm-result" role="status">
      <p className="mm-verdict">{state.done === 'won' ? t('moments.gagne', { n: guesses.length }) : t('moments.perdu')}</p>
      <h3>{displayName(answer)}</h3>
      <dl className="mm-stats">
        <div><dt>{t('moments.serie')}</dt><dd>{currentStreak(state)}</dd></div>
        <div><dt>{t('moments.meilleure_serie')}</dt><dd>{best}</dd></div>
        <div><dt>{t('moments.reussite')}</dt><dd>{Math.round((won / Math.max(1, played)) * 100)}%</dd></div>
        <div><dt>{t('moments.parties')}</dt><dd>{played}</dd></div>
      </dl>
      <button type="button" className="mm-btn" onClick={copy}>{copied === 'ok' ? t('moments.resultat_copie') : t('moments.copier_mon_resultat')}</button>
      <p className="mm-note">{copied === 'bad' ? t('moments.copie_impossible') : t('moments.prochaine_demain')}</p>
    </div>
  );
}

function GuessField({ pool, exclude, onPick }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const list = useMemo(() => suggest(pool, query, { nameOf: displayName, exclude }), [pool, query, exclude]);
  const pick = (card) => { if (!card) return; onPick(card); setQuery(''); setActive(0); inputRef.current?.focus(); };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' && list.length) { e.preventDefault(); setActive((active + 1) % list.length); }
    if (e.key === 'ArrowUp' && list.length) { e.preventDefault(); setActive((active + list.length - 1) % list.length); }
    if (e.key === 'Enter') { e.preventDefault(); pick(list[active]); }
  };
  return (
    <div className="mm-field">
      <input ref={inputRef} type="text" role="combobox" aria-expanded={list.length > 0} aria-controls="mm-options" aria-autocomplete="list"
        aria-activedescendant={list.length ? `mm-opt-${active}` : undefined} aria-label={t('moments.nom_de_la_carte')}
        autoComplete="off" spellCheck={false} placeholder={t('moments.chercher_une_carte')}
        value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onKeyDown} />
      <ul id="mm-options" role="listbox" aria-label={t('moments.nom_de_la_carte')} className="mm-options" hidden={!list.length}>
        {list.map((c, i) => (
          <li key={c.id} id={`mm-opt-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)}
            onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}>
            <b>{displayName(c)}</b><small>{c.setName || c.set}</small>
          </li>
        ))}
      </ul>
      {query.trim().length > 1 && !list.length && <p className="mm-note" role="status">{t('moments.aucune_carte')}</p>}
    </div>
  );
}

/** « Carte mystère » : la fenêtre du jeu quotidien. */
export default function MysteryCard({ onClose }) {
  const pool = useMemo(() => mysteryPool(allCards(), isBaseCard), []);
  const byId = useMemo(() => new Map(pool.map(c => [c.id, c])), [pool]);
  const [state, setState] = useState(() => { const s = readMystery(pool); if (s.cardId) writeMystery(s); return s; });
  const answer = byId.get(state.cardId);
  const guesses = state.guesses.map(id => byId.get(id)).filter(Boolean);
  const pick = (card) => { const next = playGuess(state, card, answer); if (next !== state) { writeMystery(next); setState(next); } };
  const reveal = REVEAL[Math.min(guesses.length, REVEAL.length - 1)];

  return (
    <ModalFrame onClose={onClose} label={t('moments.carte_mystere_du_jour')} className="mm-layer" backdropClassName="mm-backdrop" panelClassName="mm-panel">
      <header className="mm-head">
        <h2>{t('moments.carte_mystere_du_jour')}</h2>
        <button type="button" className="mm-close" onClick={onClose} aria-label={t('moments.fermer')}><X aria-hidden="true" /></button>
      </header>
      {!answer ? <p className="mm-note">{t('moments.aucune_carte')}</p> : (
        <div className="mm-body">
          <div className="mm-left">
            {state.done
              ? <img className="mm-answer" src={largeImageSources(answer.id)[0]} onError={(e) => handleImageError(e, answer.id)} alt={displayName(answer)} width="300" height="420" />
              : (
                <div className="mm-art" role="img" aria-label={t('moments.illustration_cachee')}>
                  <img src={largeImageSources(answer.id)[0]} onError={(e) => handleImageError(e, answer.id)} alt="" draggable={false} style={{ transform: artTransform(reveal) }} />
                </div>
              )}
          </div>
          <div className="mm-right">
            {state.done ? <Result state={state} guesses={guesses} answer={answer} /> : (
              <>
                <p className="mm-try">{t('moments.essai', { n: guesses.length + 1, max: MAX_TRIES })}</p>
                <GuessField pool={pool} exclude={state.guesses} onPick={pick} />
                {!guesses.length && <p className="mm-note">{t('moments.consigne')}</p>}
              </>
            )}
            {guesses.length > 0 && <ol className="mm-guesses" aria-label={t('moments.tes_essais')}>{[...guesses].reverse().map(c => <GuessRow key={c.id} card={c} answer={answer} />)}</ol>}
          </div>
        </div>
      )}
    </ModalFrame>
  );
}
