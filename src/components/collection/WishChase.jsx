// « Ma chasse »: progress ring + what is left to buy (refonte Collection, lot souhaits).
import React from 'react';
import { ExternalLink } from 'lucide-react';
import { estimateText } from '../../lib/prices.js';
import { t } from '../../lib/i18n.js';

export default function WishChase({ allRows, basket, onCardmarket }) {
  const total = allRows.length;
  const got = allRows.filter(r => r.done).length;
  const pct = total ? Math.round((got / total) * 100) : 0;
  const hits = allRows.filter(r => r.hit).length;
  const noAlert = allRows.filter(r => r.missing > 0 && r.maxPrice == null).length;
  return (
    <section className="wchase" aria-label={t('collection.ma_chasse')}>
      <h6>{t('collection.ma_chasse')}</h6>
      <div className="wring-wrap">
        <div className="wring" style={{ '--p': pct }} role="img" aria-label={`${got}/${total}`} />
        <div className="wring-label"><b>{got}/{total}</b><span>{t('collection.obtenues')}</span></div>
      </div>
      <div className="wstat"><span>{t('collection.reste_a_acheter')}</span><b>{estimateText(basket)}</b></div>
      <div className="wstat"><span>{t('souhaits.sous_mon_prix')}</span><b className={hits ? 'ok' : ''}>{hits} {hits > 1 ? t('collection.cartes') : t('collection.carte')}</b></div>
      <div className="wstat"><span>{t('souhaits.sans_alerte')}</span><b>{noAlert}</b></div>
      <button type="button" className="wgold" onClick={onCardmarket} disabled={!basket.count}>
        <ExternalLink aria-hidden="true" /> {t('collection.panier_cardmarket')}
      </button>
    </section>
  );
}
