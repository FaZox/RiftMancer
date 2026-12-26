import React, { useMemo, useState } from 'react';
import { Shuffle, Hand, RotateCcw, Plus } from 'lucide-react';
import { Sheet } from './DeckDialogs.jsx';
import CardImage from '../common/CardImage.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { newHand, mulligan, drawCard, expandLibrary, championInZone } from '../../lib/handSim.js';
import { GAME, probabilityByTurn, cardsSeenByTurn } from '../../lib/probability.js';
import { t } from '../../lib/i18n.js';
import { simulateHands, DEFAULT_HANDS } from '../../lib/handStats.js';


/**
 * « Main de départ » (draw a hand, mulligan, draw the next turns) and
 * « Probabilités » (exact odds of having a card by turn N). Phone and PC.
 * Rules used (configurable in probability.js GAME): 4-card hand, mulligan of
 * up to 2 cards (to the bottom of the deck), one draw per turn.
 */
export function HandDialog({ deck, onClose }) {
  const [tab, setTab] = useState('hand');
  const size = expandLibrary(deck).length;
  return (
    <Sheet title={t('decks.main_de_depart_probabilites', { name: deck.name })} onClose={onClose}>
      <div role="tablist" className="flex">
        {[['hand', t('meta.main_de_depart')], ['odds', t('decks.probabilites')]].map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="chip flex-1 h-9 text-sm">{l}</button>
        ))}
      </div>
      {!championInZone(deck) && (
        <p className="text-[12px] text-amber-300">{t('decks.aucun_champion_choisi_dans_le_deck')}</p>
      )}
      {size < GAME.handSize
        ? <p className="text-sm text-rift-400">{t('decks.ajoutez_au_moins')} {GAME.handSize} {t('decks.cartes_au_deck_principal')}</p>
        : tab === 'hand' ? <HandSim deck={deck} /> : <Odds deck={deck} />}
    </Sheet>
  );
}

function HandSim({ deck }) {
  const [state, setState] = useState(() => newHand(deck));
  const [picked, setPicked] = useState([]);
  const m = getMatcher();
  const toggle = (i) => {
    if (state.mulliganDone) return;
    setPicked(p => (p.includes(i) ? p.filter(x => x !== i) : p.length < GAME.mulliganMax ? [...p, i] : p));
  };
  const champ = championInZone(deck) ? m.getCardData(deck.championId) : null;
  return (
    <div className="space-y-2">
      {champ && (
        <div className="flex items-center gap-2 text-xs text-rift-300">
          <span className="w-10 border border-gold-500/40"><CardImage cardData={champ} /></span>
          <span>{t('decks.en_champion_zone')} <b className="text-rift-100">{getLocalizedName(champ, displayLanguage())}</b> {t('decks.hors_de_la_pioche_toujours_disponible')}</span>
        </div>
      )}
      <p className="text-xs text-rift-400">
        {state.mulliganDone
          ? t('decks.tour_cartes_dans_le_deck', { turn: state.turn, length: state.library.length })
          : t('decks.touchez_jusqu_a_cartes_a_remplacer', { mulliganMax: GAME.mulliganMax })}
      </p>
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
        {state.hand.map((id, i) => (
          <button key={`${id}-${i}`} onClick={() => toggle(i)} title={getLocalizedName(m.getCardData(id), displayLanguage())}
            className={`relative border-2 ${picked.includes(i) ? 'border-[#ff8a80] opacity-60' : i >= GAME.handSize ? 'border-gold-400/60' : 'border-transparent'}`}>
            <CardImage cardData={m.getCardData(id)} />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {!state.mulliganDone && (
          <button onClick={() => { setState(s => mulligan(s, picked)); setPicked([]); }} disabled={!picked.length} className="btn-secondary text-sm h-10 px-3">
            <Shuffle className="w-4 h-4" /> {t('decks.mulligan')}{picked.length})
          </button>
        )}
        <button onClick={() => { setState(s => drawCard(s)); setPicked([]); }} disabled={!state.library.length} className="btn-secondary text-sm h-10 px-3">
          <Plus className="w-4 h-4" /> {t('decks.piocher')}
        </button>
        <button onClick={() => { setState(newHand(deck)); setPicked([]); }} className="btn-primary text-sm h-10 px-3">
          <RotateCcw className="w-4 h-4" /> {t('decks.nouvelle_main')}
        </button>
      </div>
      <HandStats deck={deck} />
    </div>
  );
}

const pctText = (p) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)} %`;

/** « Simuler 1 000 mains » : coût moyen, au moins une carte ≤ 2, cartes clés au tour 3 (avec / sans mulligan). */
function HandStats({ deck }) {
  const [res, setRes] = useState(null);
  const run = () => {
    const m = getMatcher();
    const costOf = (id) => m.getCardData(id)?.energy ?? 0;
    const keyCards = (deck.cards || []).filter(s => s.zone === 'main' && s.quantity >= 3 && s.cardId !== deck.championId).slice(0, 5).map(s => s.cardId);
    setRes(simulateHands(deck, { n: DEFAULT_HANDS, costOf, keyCards }));
  };
  const m = getMatcher();
  return (
    <div className="space-y-2 border-t border-rift-700/60 pt-2">
      <button onClick={run} className="btn-secondary text-sm h-10 px-3">{t('decks.simuler_1_000_mains')}</button>
      {res && (
        <div className="text-xs text-rift-300 space-y-1" role="status">
          <p>{t('decks.cout_moyen_de_la_main_de', { n: res.avgCost.toFixed(1) })}</p>
          <p>{t('decks.au_moins_une_carte_de_cout', { a: pctText(res.lowCost.plain), b: pctText(res.lowCost.mulligan) })}</p>
          <p>{Object.entries(res.costHistogram).sort((a, b) => a[0] - b[0]).map(([c, p]) => `${c}${c === '6' ? '+' : ''} : ${pctText(p)}`).join(' · ')}</p>
          {res.keyCards.length > 0 && (
            <table className="w-full">
              <thead><tr className="text-rift-400"><th className="text-left font-normal">{t('decks.carte_cle_au_tour', { n: res.turn })}</th><th className="text-right font-normal">{t('decks.sans_mulligan')}</th><th className="text-right font-normal">{t('decks.avec_mulligan')}</th></tr></thead>
              <tbody>{res.keyCards.map(k => (
                <tr key={k.id} className="border-t border-rift-700/60"><td className="truncate">{getLocalizedName(m.getCardData(k.id), displayLanguage())}</td><td className="text-right">{pctText(k.plain)}</td><td className="text-right">{pctText(k.mulligan)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function Odds({ deck }) {
  const m = getMatcher();
  const main = useMemo(() => (deck.cards || []).filter(s => s.zone === 'main' && s.quantity > 0)
    .map(s => ({ ...s, card: m.getCardData(s.cardId) }))
    .filter(s => s.card)
    .sort((a, b) => getLocalizedName(a.card, displayLanguage()).localeCompare(getLocalizedName(b.card, displayLanguage()))), [deck, m]);
  // The deck that is drawn from: one copy of the Chosen Champion starts in the Champion Zone.
  const inZone = championInZone(deck) ? deck.championId : null;
  const inLibrary = (s) => s.quantity - (s.cardId === inZone ? 1 : 0);
  const deckSize = main.reduce((n, s) => n + inLibrary(s), 0);
  const [sel, setSel] = useState(() => new Set(main[0] ? [main[0].cardId] : []));
  const [need, setNeed] = useState(1);
  const [onThePlay, setOnThePlay] = useState(true);
  const copies = main.filter(s => sel.has(s.cardId)).reduce((n, s) => n + inLibrary(s), 0);
  const turns = [1, 2, 3, 4, 5, 6, 8, 10];
  const fmt = (p) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)} %`;
  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs text-rift-400">{t('decks.cochez_une_carte_ou_un_groupe')} {GAME.handSize} {t('decks.une_pioche_par_tour')}</p>
      <div className="max-h-48 overflow-y-auto border border-rift-600/40 divide-y divide-rift-700/50">
        {main.map(s => (
          <label key={s.cardId} className="flex items-center gap-2 px-2 py-1.5 text-rift-200">
            <input type="checkbox" checked={sel.has(s.cardId)} onChange={() => setSel(x => { const n = new Set(x); if (n.has(s.cardId)) n.delete(s.cardId); else n.add(s.cardId); return n; })} />
            <span className="flex-1 truncate">{getLocalizedName(s.card, displayLanguage())}</span>
            <span className="text-rift-400">×{s.quantity}</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-rift-300">{t('decks.au_moins')}</span>
        {[1, 2, 3].map(n => <button key={n} onClick={() => setNeed(n)} aria-pressed={need === n} className="chip h-8 px-2">{n}</button>)}
        <span className="text-rift-300">{t('collection.exemplaire')}{need > 1 ? 's' : ''} ·</span>
        {[[true, t('decks.en_premier')], [false, t('decks.en_second')]].map(([v, l]) => <button key={l} onClick={() => setOnThePlay(v)} aria-pressed={onThePlay === v} className="chip h-8 px-2">{l}</button>)}
      </div>
      <p className="text-xs text-rift-400">
        {copies} {t('collection.carte')}{copies > 1 ? 's' : ''} {t('decks.sur')} {deckSize} {t('decks.dans_la_pioche')}{inZone ? ' (le champion choisi commence en Champion Zone)' : ''}.
        {inZone && sel.has(inZone) && <span className="text-gold-400"> + 1 {getLocalizedName(m.getCardData(inZone), displayLanguage())} {t('decks.en_champion_zone_toujours_disponible')}</span>}
      </p>
      <table className="w-full text-sm">
        <thead><tr className="text-rift-400 text-xs"><th className="text-left font-normal">{t('decks.tour')}</th><th className="text-left font-normal">{t('decks.cartes_vues')}</th><th className="text-right font-normal">{t('decks.probabilite')}</th></tr></thead>
        <tbody>
          {turns.map(t => {
            const p = probabilityByTurn({ deckSize, copies, atLeastCopies: need, turn: t, onThePlay });
            return (
              <tr key={t} className="border-t border-rift-700/60">
                <td className="py-1 text-rift-200">{t}</td>
                <td className="py-1 text-rift-400">{Math.min(deckSize, cardsSeenByTurn(t, onThePlay))}</td>
                <td className="py-1 text-right">
                  <span className="inline-block w-24 h-1.5 bg-rift-700 mr-2 align-middle"><span className="block h-full bg-gold-400" style={{ width: `${p * 100}%` }} /></span>
                  <span className="text-rift-100 font-semibold">{fmt(p)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-[12px] text-rift-500">{t('decks.sans_compter_le_mulligan_qui_augmente')}</p>
    </div>
  );
}

export const HandIcon = Hand;
