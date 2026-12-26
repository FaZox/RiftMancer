import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import WishGauge from './WishGauge.jsx';
import WishPips from './WishPips.jsx';
import { alertFromDiscount, priorityOf } from '../../lib/wishlistView.js';
import { euro } from '../../lib/prices.js';
import { cardmarketUrl, openExternal } from '../../lib/cardmarket.js';
import { usePcInterface } from '../../lib/pcInterface.js';
import AlertSigil from './AlertSigil.jsx';
import { t } from '../../lib/i18n.js';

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
      {big && <AlertSigil size={17} />}
      {t('collection.prevenir_sous')}
      <input
        type="text" inputMode="decimal" value={text} placeholder="—"
        aria-label={t('collection.prix_d_alerte_pour', { nom: name })}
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

const PRIOS = [[1, '★', t('collection.un_jour')], [2, '★★', t('collection.bientot')], [3, '★★★', t('collection.urgent')]];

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
      {t('collection.texte_3', { n: Math.round(p * 100) })}
    </button>
  ));
  const prioBtns = PRIOS.map(([p, stars, label]) => (
    <button key={p} type="button" aria-pressed={priority === p} className={priority === p ? 'on' : ''} onClick={() => onPriority(cardId, p)}>
      {stars} {label}
    </button>
  ));

  const qtyHint = (
    <span className="hint">
      {t('collection.j_en_possede', { n: owned })} <WishPips owned={owned} want={want} />
      <br />
      {done
        ? <span className="okv">✓ {t('collection.souhait_exauce')}</span>
        : <>{t('collection.il_en_manque', { n: missing })}{unit != null && missing > 0 ? ` · ${euro(missing * unit)}` : ''}</>}
    </span>
  );

  if (mobile) {
    return (
      <div className="wishpane">
        <div className="wfr">
          <label>{t('collection.je_veux')}</label>
          <div className="qtym">
            <button type="button" className="qb" onClick={() => onWanted(cardId, Math.max(1, want - 1))} aria-label={t('collection.un_de_moins')}>−</button>
            <span className="qn">{want}</span>
            <button type="button" className="qb" onClick={() => onWanted(cardId, want + 1)} aria-label={t('collection.un_de_plus')}>＋</button>
            {qtyHint}
          </div>
        </div>
        <div className="wfr">
          <label>{t('collection.alerte_prix_cote', { cote: euro(unit) })}</label>
          <div className="alin">
            <AlertField unit={unit} maxPrice={maxPrice} name={name} big
              onCommit={v => onMaxPrice(cardId, v)} />
          </div>
          <div className="qk">
            {quick}
            <button type="button" onClick={() => onMaxPrice(cardId, null)}>{t('collection.aucune')}</button>
          </div>
          <WishGauge unit={unit} maxPrice={maxPrice} onChange={v => onMaxPrice(cardId, v)} compact showInput={false} name={name} />
        </div>
        <div className="wfr">
          <label>{t('souhaits.priorite')}</label>
          <div className="priob">{prioBtns}</div>
        </div>
        <div className="wfoot">
          <button type="button" className="rm" onClick={onRemove}>♥ {t('collection.retirer')}</button>
          <button type="button" className="got" onClick={onForge}>＋ {t('collection.j_en_ai_obtenu_une')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="wishpane">
      <h3>♥ {t('collection.dans_tes_souhaits')} <small>{t('collection.ajoutee_il_y_a_j', { n: days })}</small></h3>
      <div className="frow">
        <label>{t('collection.je_veux')}</label>
        <div className="qty">
          <button type="button" className="qb" onClick={() => onWanted(cardId, Math.max(1, want - 1))} aria-label={t('collection.un_de_moins')}>−</button>
          <span className="qn">{want}</span>
          <button type="button" className="qb" onClick={() => onWanted(cardId, want + 1)} aria-label={t('collection.un_de_plus')}>＋</button>
          {qtyHint}
        </div>
      </div>
      <div className="frow">
        <label>{t('collection.alerte_prix')}</label>
        <div>
          <div className="alrow">
            <AlertField unit={unit} maxPrice={maxPrice} name={name} onCommit={v => onMaxPrice(cardId, v)} />
            <div className="quick">
              {quick}
              <button type="button" onClick={() => onMaxPrice(cardId, null)}>{t('collection.aucune')}</button>
            </div>
          </div>
          <WishGauge unit={unit} maxPrice={maxPrice} onChange={v => onMaxPrice(cardId, v)} showInput={false} name={name} />
        </div>
      </div>
      <div className="frow">
        <label>{t('souhaits.priorite')}</label>
        <div className="prio">{prioBtns}</div>
      </div>
      <footer>
        <button type="button" className="rm" onClick={onRemove}>{t('collection.retirer_des_souhaits')}</button>
        <span className="grow" />
        <button type="button" className="btn" onClick={onForge}>＋ {t('collection.j_en_ai_obtenu_une')}</button>
        <button type="button" className="btn p" onClick={() => openExternal(cardmarketUrl(cardData))}>
          {t('collection.voir_sur_cardmarket')} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
