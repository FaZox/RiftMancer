import React from 'react';
import { t } from '../../lib/i18n.js';
import { artVars } from '../../lib/legendFocus.js';
import '../../styles/arene-duel.css';

/** Illustration de Légende ; sans Légende connue, un monogramme géant tient la place (jamais de cadre vide). */
export function LegendArt({ id, name = '', className = '' }) {
  return (
    <span className={`lg-art${id ? '' : ' mono'} ${className}`} style={artVars(id)} aria-hidden="true">
      {id ? null : <b>{(name.trim()[0] || '?').toUpperCase()}</b>}
    </span>
  );
}

/**
 * Affiche de duel : deux Légendes face à face, coupées par une diagonale, et le bilan au centre.
 * `me` / `opp` : { id (Légende), name, sub }. `last` : résultats récents, du plus ancien au plus récent.
 */
export default function DuelPoster({ me, opp, win = 0, loss = 0, draw = 0, tag, last = [], compact = false, hideScore = false, children }) {
  const label = { win: t('cercle.v'), loss: t('cercle.d'), draw: t('cercle.n') };
  return (
    <section className={`duel${compact ? ' compact' : ''}`}>
      <LegendArt id={me.id} name={me.name} className="me" />
      <LegendArt id={opp.id} name={opp.name} className="op" />
      <span className="duel-cut" aria-hidden="true" />
      {tag && <h3 className="duel-tag"><span>{tag}</span></h3>}
      <div className="duel-side me"><b>{me.name}</b>{me.sub && <small>{me.sub}</small>}</div>
      <div className="duel-mid">
        {hideScore ? <strong>VS</strong> : <strong><i className="w">{win}</i><span>–</span><i className="l">{loss}</i></strong>}
        {draw > 0 && <small>{t('cercle.nuls', { n: draw })}</small>}
        {last.length > 0 && <ul className="duel-last" aria-label={t('cercle.derniers_resultats')}>
          {last.map((r, i) => <li key={i} className={r}>{label[r]}</li>)}
        </ul>}
      </div>
      <div className="duel-side op"><b>{opp.name}</b>{opp.sub && <small>{opp.sub}</small>}</div>
      {children && <div className="duel-foot">{children}</div>}
    </section>
  );
}
