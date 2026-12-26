import React, { useMemo, useState } from 'react';
import { Crown, Minus, Plus, Search, Wand2, X } from 'lucide-react';
import CardImage from '../common/CardImage.jsx';
import { displayName } from '../../lib/cardLocale.js';
import { cardDomains } from '../../lib/deckRules.js';
import { domainName } from '../../lib/deckBoard.js';
import { domainIcon } from '../../lib/symbols.js';
import { formatDeckList } from '../../lib/deckList.js';
import { largeImageSources, handleImageError } from '../../lib/nativeAssets.js';
import { t } from '../../lib/i18n.js';
import { DOMAINS, LIMITED, autoRunes, checkLimited, countIn, emptyDeck, isChampion, isMain, setCount, suggestDeck } from '../../lib/limitedDeck.js';

const ISSUE = {
  main: (i) => t('boosters.manque_cartes', { n: i.n }),
  domains: (i) => t('boosters.trop_de_domaines', { n: i.n, max: i.max }),
  runes: (i) => t('boosters.runes_sur', { n: i.n, max: i.max }),
  runeOut: (i) => t('boosters.rune_inutile', { domain: domainName(i.domain) }),
};
const GROUPS = [['legend', () => t('boosters.legendes')], ['unit', () => t('boosters.unites')], ['spell', () => t('boosters.sorts')], ['gear', () => t('boosters.equipements')], ['battlefield', () => t('boosters.champs')]];

function PoolTile({ card, have, inDeck, off, onToggle, onLook }) {
  const name = displayName(card);
  return (
    <li className={`bo-tile${inDeck ? ' in' : ''}${off ? ' off' : ''}`}>
      <button type="button" className="pick" onClick={onToggle} onMouseEnter={() => onLook(card)} onFocus={() => onLook(card)}
        aria-label={t('boosters.tuile', { name, n: inDeck, max: have })} title={name}>
        <CardImage cardData={card} />
        <span className="qty">{inDeck}/{have}</span>
      </button>
      <button type="button" className="look" onClick={() => onLook(card, true)} aria-label={t('boosters.agrandir', { name })}><Search aria-hidden="true" /></button>
    </li>
  );
}

/** Courbe d'énergie du deck principal. */
function Curve({ rows }) {
  const bars = Array.from({ length: 8 }, (_, e) => rows.reduce((n, r) => n + (Math.min(7, r.card.energy ?? 0) === e ? r.n : 0), 0));
  const max = Math.max(1, ...bars);
  return (
    <ol className="bo-curve" aria-label={t('boosters.courbe')}>{bars.map((n, e) => (
      <li key={e}><b>{n || ''}</b><i style={{ '--h': n / max }} aria-hidden="true" /><small>{e === 7 ? '7+' : e}</small></li>
    ))}</ol>
  );
}

function Runes({ deck, domains, onChange }) {
  const shown = DOMAINS.filter(d => domains.includes(d) || deck.runes[d]);
  const set = (d, n) => onChange({ ...deck, runes: { ...deck.runes, [d]: Math.max(0, n) } });
  return (
    <ul className="bo-runes">{shown.map(d => (
      <li key={d}>
        {domainIcon(d) && <img src={domainIcon(d)} alt="" />}<span>{domainName(d)}</span>
        <button type="button" onClick={() => set(d, (deck.runes[d] || 0) - 1)} disabled={!deck.runes[d]} aria-label={t('boosters.une_rune_de_moins', { domain: domainName(d) })}><Minus aria-hidden="true" /></button>
        <b>{deck.runes[d] || 0}</b>
        <button type="button" onClick={() => set(d, (deck.runes[d] || 0) + 1)} aria-label={t('boosters.une_rune_de_plus', { domain: domainName(d) })}><Plus aria-hidden="true" /></button>
      </li>
    ))}</ul>
  );
}

/** Deck scellé : la réserve à gauche, le deck et ses règles à droite. */
export default function LimitedBuilder({ deck, pool, getCard, onChange, onHand }) {
  const [filter, setFilter] = useState(/** @type {string[]} */ ([]));
  const [side, setSide] = useState('pool'); // téléphone : une moitié à la fois
  const [look, setLook] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [copied, setCopied] = useState(null);
  const cards = useMemo(() => [...pool].map(([id, have]) => ({ card: getCard(id), have }))
    .sort((a, b) => (a.card.energy ?? 0) - (b.card.energy ?? 0) || displayName(a.card).localeCompare(displayName(b.card))), [pool, getCard]);
  const check = checkLimited(deck, getCard);
  const rows = deck.cards.filter(s => s.zone === 'main').map(s => ({ card: getCard(s.cardId), n: s.quantity }))
    .sort((a, b) => (a.card.energy ?? 0) - (b.card.energy ?? 0) || displayName(a.card).localeCompare(displayName(b.card)));
  const fields = deck.cards.filter(s => s.zone === 'battlefield').map(s => getCard(s.cardId));
  const legend = getCard(deck.legendId);
  const full = check.domains.length >= LIMITED.domains;

  // Les runes suivent le deck tant que le joueur ne sort pas du compte automatique
  const change = (next) => {
    const auto = JSON.stringify(autoRunes(deck, getCard)) === JSON.stringify(deck.runes) || !Object.values(deck.runes).some(Boolean);
    onChange(auto ? { ...next, runes: autoRunes(next, getCard) } : next);
  };
  const toggle = (card, have) => {
    if (card.type === 'legend') { change({ ...deck, legendId: deck.legendId === card.id ? null : card.id }); return; }
    const n = countIn(deck, card.id);
    const max = card.type === 'battlefield' ? 1 : have;
    change(setCount(deck, card, n >= max ? 0 : n + 1, have));
  };
  const lookAt = (card, big) => { if (big) setZoom(card); else setLook(card); };
  const shown = (c) => !filter.length || c.type === 'battlefield' || cardDomains(c).every(d => filter.includes(d));
  const copy = async () => {
    const runes = Object.entries(deck.runes).filter(([, n]) => n).map(([d, n]) => `${n} ${domainName(d)}`).join('\n');
    try { await navigator.clipboard.writeText(`${formatDeckList(deck, t('boosters.langue_liste')).trim()}\n\n${t('boosters.runes')}:\n${runes}\n`); setCopied('ok'); } catch { setCopied('bad'); }
  };
  const preview = look || legend || cards.find(x => isMain(x.card))?.card;

  return (
    <div className="bo-build" data-side={side}>
      <div className="bo-switch">
        <button type="button" aria-pressed={side === 'pool'} onClick={() => setSide('pool')}>{t('boosters.ta_reserve')}</button>
        <button type="button" aria-pressed={side === 'deck'} onClick={() => setSide('deck')}>{t('boosters.ton_deck')} {check.main}/{LIMITED.mainMin}</button>
      </div>
      <aside className="bo-look" aria-hidden="true">{preview && <img src={largeImageSources(preview.id)[0]} onError={(e) => handleImageError(e, preview.id)} alt="" />}</aside>
      <section className="bo-pool" aria-label={t('boosters.ta_reserve')}>
        <div className="bo-filters" role="group" aria-label={t('boosters.filtrer')}>
          {DOMAINS.map(d => (
            <button key={d} type="button" aria-pressed={filter.includes(d)} onClick={() => setFilter(f => (f.includes(d) ? f.filter(x => x !== d) : [...f, d]))}>
              {domainIcon(d) && <img src={domainIcon(d)} alt="" />}<span>{domainName(d)}</span>
            </button>
          ))}
          {check.domains.length > 0 && <button type="button" onClick={() => setFilter(check.domains)}>{t('boosters.domaines_du_deck')}</button>}
          {filter.length > 0 && <button type="button" onClick={() => setFilter([])}>{t('boosters.tout_voir')}</button>}
        </div>
        {GROUPS.map(([type, label]) => {
          const list = cards.filter(x => x.card.type === type && shown(x.card));
          if (!list.length) return null;
          return (
            <React.Fragment key={type}>
              <h3>{label()} <small>{list.reduce((n, x) => n + x.have, 0)}</small></h3>
              <ul className="bo-grid">{list.map(({ card, have }) => (
                <PoolTile key={card.id} card={card} have={type === 'legend' || type === 'battlefield' ? 1 : have} inDeck={type === 'legend' ? Number(deck.legendId === card.id) : countIn(deck, card.id)}
                  off={type !== 'battlefield' && full && !cardDomains(card).every(d => check.domains.includes(d))} onToggle={() => toggle(card, have)} onLook={lookAt} />
              ))}</ul>
            </React.Fragment>
          );
        })}
      </section>
      <section className="bo-deck" aria-label={t('boosters.ton_deck')}>
        <p className={`bo-total${check.ok ? ' ok' : ''}`}><b>{check.main}</b><span>/ {LIMITED.mainMin}</span></p>
        <div role="status" className="bo-issues">{check.ok ? <p className="ok">{t('boosters.deck_valide')}</p> : check.issues.map((i, k) => <p key={k}>{ISSUE[i.code](i)}</p>)}</div>
        <div className="bo-row">
          <button type="button" className="mm-btn" onClick={onHand} disabled={check.main < 6}>{t('boosters.tester_une_main')}</button>
          <button type="button" className="bo-ghost" onClick={() => onChange(suggestDeck(pool, getCard))}><Wand2 aria-hidden="true" /> {t('boosters.proposer_un_deck')}</button>
        </div>
        <Curve rows={rows} />
        <h3>{t('boosters.legende')}</h3>
        <p className="bo-line">{legend ? displayName(legend) : t('boosters.sans_legende')}</p>
        <h3>{t('boosters.runes')} <small>{check.runes}/{LIMITED.runes}</small></h3>
        {check.domains.length ? <Runes deck={deck} domains={check.domains} onChange={onChange} /> : <p className="bo-line">{t('boosters.runes_apres')}</p>}
        <h3>{t('boosters.deck_principal')}</h3>
        {rows.length ? <ul className="bo-list">{rows.map(({ card, n }) => (
          <li key={card.id} onMouseEnter={() => setLook(card)}>
            <i>{card.energy ?? 0}</i><span>{displayName(card)}</span>
            {isChampion(card) && <button type="button" className={deck.championId === card.id ? 'crown on' : 'crown'} aria-pressed={deck.championId === card.id} title={t('boosters.champion_choisi')}
              aria-label={t('boosters.choisir_champion', { name: displayName(card) })} onClick={() => onChange({ ...deck, championId: deck.championId === card.id ? null : card.id })}><Crown aria-hidden="true" /></button>}
            <b>×{n}</b>
            <button type="button" aria-label={t('boosters.retirer', { name: displayName(card) })} onClick={() => change(setCount(deck, card, n - 1, pool.get(card.id)))}><Minus aria-hidden="true" /></button>
          </li>
        ))}</ul> : <p className="bo-line">{t('boosters.deck_vide')}</p>}
        <h3>{t('boosters.champs')}</h3>
        <p className="bo-line">{[...fields.map(c => displayName(c)), ...(check.blanks ? [t('boosters.champs_vierges', { n: check.blanks })] : [])].join(' · ')}</p>
        <div className="bo-row">
          <button type="button" className="bo-ghost" onClick={copy} disabled={!check.main}>{copied === 'ok' ? t('boosters.liste_copiee') : t('boosters.copier_la_liste')}</button>
          <button type="button" className="bo-ghost" onClick={() => onChange(emptyDeck())} disabled={!deck.cards.length && !legend}>{t('boosters.vider')}</button>
        </div>
        {copied === 'bad' && <p role="alert">{t('moments.copie_impossible')}</p>}
        <p className="bo-fine">{t('boosters.regles')} <a href="https://riftbound.gg/tournament-rules/" target="_blank" rel="noreferrer">{t('boosters.regles_lien')}</a></p>
      </section>
      {zoom && (
        <div className="bo-zoom" role="presentation" onClick={() => setZoom(null)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setZoom(null); } }}>
          <img src={largeImageSources(zoom.id)[0]} onError={(e) => handleImageError(e, zoom.id)} alt={displayName(zoom)} />
          <button type="button" className="mm-close" autoFocus onClick={() => setZoom(null)} aria-label={t('moments.fermer')}><X aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}
