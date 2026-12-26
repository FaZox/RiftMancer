import React from 'react';
import { t, locale } from '../../lib/i18n.js';
import { openLegendTips } from '../../lib/legendTipsNav.js';
import { legendIdByName, shortLegend } from './bits.jsx';
import { LegendArt } from './DuelPoster.jsx';

export default function WorldMetaSummary({ rows, onExpand }) {
  const percent = new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 1 });
  return (
    <section className="a-card casual-meta-summary">
      <header className="casual-meta-heading">
        <div>
          <h2>{t('meta.ce_qui_se_joue_en_ce')}</h2>
          <p>{t('meta.les_legendes_les_plus_presentes_dans')}</p>
        </div>
        <button type="button" className="a-btn ghost" onClick={onExpand}>{t('meta.analyse_complete')} <span aria-hidden="true">›</span></button>
      </header>
      {rows.length ? <div className="casual-meta-grid">
        {rows.map((row, index) => {
          const id = legendIdByName(row.name);
          return (
            <button type="button" className="casual-meta-tile" key={row.name}
              disabled={!id} onClick={() => openLegendTips(id)}>
              <LegendArt id={id} name={row.name} className="cm-art" />
              <span className="casual-meta-rank">#{index + 1}</span>
              <span className="casual-meta-caption">
                <b>{shortLegend(row.name)}</b>
                <span>{row.share == null ? '—' : percent.format(row.share)}</span>
              </span>
            </button>
          );
        })}
      </div> : <p className="a-where">{t('meta.les_listes_publiees_apparaitront_ici')}</p>}
    </section>
  );
}
