import React, { useEffect, useState } from 'react';
import { Bell, ExternalLink } from 'lucide-react';
import WishGauge from './WishGauge.jsx';
import WishPips from './WishPips.jsx';
import { alertFromDiscount, priorityOf } from '../../lib/wishlistView.js';
import { euro } from '../../lib/prices.js';
import { cardmarketUrl, openExternal } from '../../lib/cardmarket.js';
import { usePcInterface } from '../../lib/pcInterface.js';
import { tx } from '../../lib/i18n.js';

const fmt = (v) => (v != null && v > 0 ? v.toFixed(2).replace('.', ',') : '');

/** The alert field of the pane (« Prévenir sous [44,00] € »), big on the phone. */
function AlertField({ unit, maxPrice, onCommit, big, name }) {
  const [text, setText] = useState(() => fmt(maxPrice));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setText(fmt(maxPrice)); }, [maxPrice, editing]);
  const hit = unit != null && maxPrice != null && unit <= maxPrice;
  const commit = () => {
    setEditing(false);
    const v = parseFloat(String(text).replace(',', '.'));
    const next = Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
    if ((next || null) !== (maxPrice || null)) onCommit(next);
    else setText(fmt(maxPrice));
  };
  const inner = (
    <>
      {big && <Bell className="w-4 h-4 flex-shrink-0" aria-hidden="true" />}
      {tx('Prévenir sous')}
      <input
        type="text" inputMode="decimal" value={text} placeholder="—"
        aria-label={tx('Prix d’alerte pour {nom}', { nom: name })}
        onFocus={(e) => { setEditing(true); e.target.scrollIntoView({ block: 'nearest' }); }}
        onChange={e => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') { setText(fmt(maxPrice)); setEditing(false); e.currentTarget.blur(); }
        }}
      />
      €
    </>
  );
  if (big) return <span className={`box${hit ? ' hit' : ''}`}>{inner}</span>;
  return <span className={`ainput${hit ? ' hit' : ''}`}>{inner}</span>;
}

const PRIOS = [[1, '★', tx('Un jour')], [2, '★★', tx('Bientôt')], [3, '★★★', tx('Urgent')]];

/**
 * « ♥ Souhait » tab of the Reliquary (PC and phone): wanted quantity, price
 * alert (field + −10/−20/−30 % + Aucune), gauge, priority, then remove /
 * « ＋ J’en ai obtenu une » / Cardmarket.
 *
 * Props: cardData, wish (the wish record or null), owned, unit (price),
 * onWanted(cardId, n), onMaxPrice(cardId, v), onPriority(cardId, p),
 * onRemove(), onForge() (opens the add panel).
 */
export default function WishPane({ cardData, wish, owned, unit, onWanted, onMaxPrice, onPriority, onRemove, onForge }) {
  const mobile = !usePcInterface;
  const cardId = cardData.id;
  const name = cardData.name || '';
  const want = wish?.quantity || 0;
  const maxPrice = wish?.maxPrice > 0 ? wish.maxPrice : null;
  const priority = priorityOf(wish);
  const missing = Math.max(0, want - owned);
  const done = want > 0 && missing === 0;
  const days = wish?.createdAt ? Math.max(0, Math.round((Date.now() - wish.createdAt) / 86400000)) : 0;

  const quick = [-0.1, -0.2, -0.3].map(p => (
    <button key={p} type="button" onClick={() => onMaxPrice(cardId, alertFromDiscount(unit, p) ?? maxPrice)}>
      {tx('{n} %', { n: Math.round(p * 100) })}
    </button>
  ));
  const prioBtns = PRIOS.map(([p, stars, label]) => (
    <button key={p} type="button" aria-pressed={priority === p} className={priority === p ? 'on' : ''} onClick={() => onPriority(cardId, p)}>
      {stars} {label}
    </button>
  ));

  const qtyHint = (
    <span className="hint">
      {tx('J’en possède {n}', { n: owned })} <WishPips owned={owned} want={want} />
      <br />
      {done
        ? <span className="okv">✓ {tx('souhait exaucé')}</span>
        : <>{tx('il en manque {n}', { n: missing })}{unit != null && missing > 0 ? ` · ${euro(missing * unit)}` : ''}</>}
    </span>
  );

  if (mobile) {
    return (
      <div className="wishpane" data-help="card.wishtab">
        <div className="wfr">
          <label>{tx('Je veux')}</label>
          <div className="qtym">
            <button type="button" className="qb" onClick={() => onWanted(cardId, Math.max(1, want - 1))} aria-label={tx('Un de moins')}>−</button>
            <span className="qn">{want}</span>
            <button type="button" className="qb" onClick={() => onWanted(cardId, want + 1)} aria-label={tx('Un de plus')}>＋</button>
            {qtyHint}
          </div>
        </div>
        <div className="wfr">
          <label>{tx('Alerte prix · cote {cote}', { cote: euro(unit) })}</label>
          <div className="alin">
            <AlertField unit={unit} maxPrice={maxPrice} name={name} big
              onCommit={v => onMaxPrice(cardId, v)} />
          </div>
          <div className="qk">
            {quick}
            <button type="button" onClick={() => onMaxPrice(cardId, null)}>{tx('Aucune')}</button>
          </div>
          <WishGauge unit={unit} maxPrice={maxPrice} onChange={v => onMaxPrice(cardId, v)} compact showInput={false} name={name} />
        </div>
        <div className="wfr">
          <label>{tx('Priorité')}</label>
          <div className="priob">{prioBtns}</div>
        </div>
        <div className="wfoot">
          <button type="button" className="rm" onClick={onRemove}>♥ {tx('Retirer')}</button>
          <button type="button" className="got" onClick={onForge}>＋ {tx('J’en ai obtenu une')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="wishpane" data-help="card.wishtab">
      <h3>♥ {tx('Dans tes souhaits')} <small>{tx('ajoutée il y a {n} j', { n: days })}</small></h3>
      <div className="frow">
        <label>{tx('Je veux')}</label>
        <div className="qty">
          <button type="button" className="qb" onClick={() => onWanted(cardId, Math.max(1, want - 1))} aria-label={tx('Un de moins')}>−</button>
          <span className="qn">{want}</span>
          <button type="button" className="qb" onClick={() => onWanted(cardId, want + 1)} aria-label={tx('Un de plus')}>＋</button>
          {qtyHint}
        </div>
      </div>
      <div className="frow">
        <label>{tx('Alerte prix')}</label>
        <div>
          <div className="alrow">
            <AlertField unit={unit} maxPrice={maxPrice} name={name} onCommit={v => onMaxPrice(cardId, v)} />
            <div className="quick">
              {quick}
              <button type="button" onClick={() => onMaxPrice(cardId, null)}>{tx('Aucune')}</button>
            </div>
          </div>
          <WishGauge unit={unit} maxPrice={maxPrice} onChange={v => onMaxPrice(cardId, v)} showInput={false} name={name} />
        </div>
      </div>
      <div className="frow">
        <label>{tx('Priorité')}</label>
        <div className="prio">{prioBtns}</div>
      </div>
      <footer>
        <button type="button" className="rm" onClick={onRemove}>{tx('Retirer des souhaits')}</button>
        <span className="grow" />
        <button type="button" className="btn" onClick={onForge}>＋ {tx('J’en ai obtenu une')}</button>
        <button type="button" className="btn p" onClick={() => openExternal(cardmarketUrl(cardData))}>
          {tx('Voir sur Cardmarket')} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
