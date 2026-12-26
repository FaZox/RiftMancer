import React from 'react';
import { money } from '../../lib/currency.js';
import { setImage } from '../../lib/setImages.js';
import { useSealedImage } from '../../lib/sealedImages.js';
import { t } from '../../lib/i18n.js';
import SealedCard from './SealedCard.jsx';
import { setName, sectionName, longDate } from './sealedLabels.js';

/**
 * Un chapitre : photo flottante (booster ou produit), titre, barre de progression, valeur, puis les cartes
 * (en sous-sections `sections` pour une extension). `filters` + `onFilter` : filtre d'extension de la vue « Par type ».
 */
export default function SealedChapter({ soon, release, id, kicker, title, color, set, rep, owned, total, pct, value, sections, products, filters, filter, onFilter, loose, onQty, onWant, onOwn, onPreorder, onReceive, onBreak, onOpenProduct }) {
  const photo = useSealedImage(rep, { thumb: true });
  const src = (set && setImage(set)) || photo;
  const grid = (list) => <div className="sx-grid">{list.map((e, i) => <SealedCard key={e.id} entry={e} index={i} onQty={onQty} onWant={onWant} onOwn={onOwn} onPreorder={onPreorder} onReceive={onReceive} onBreak={onBreak} onOpenProduct={onOpenProduct} />)}</div>;
  return (
    <section className="sx-chap" id={id} style={{ '--c': color }} aria-label={title}>
      <header className="head">
        {src && <img className="bp" src={src} alt="" loading="lazy" draggable={false} />}
        <div className="mid">
          <div className="k">{kicker}{soon && <span className="sx-soon">{t('collection.ch_bientot')}{release ? ` · ${longDate(release)}` : ''}</span>}</div>
          <h2>{title}</h2>
          {total > 0 && !loose && (<>
            <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={title}><span style={{ width: `${pct}%` }} /></div>
            <div className="sub">{t('collection.ch_progression', { owned, total })}</div>
          </>)}
          {filters && filters.length > 1 && (
            <div className="sx-filters" role="group" aria-label={t('collection.ch_filtre_ext')}>
              {['', ...filters].map(f => <button key={f || 'all'} type="button" aria-pressed={(filter || '') === f} onClick={() => onFilter(f)}>{f === '' ? t('collection.ch_toutes') : f === 'out' ? t('collection.ch_hors_extension') : setName(f)}</button>)}
            </div>
          )}
        </div>
        {!loose && value != null && <div className="val"><div className="mono">{money(value, 2)}</div></div>}
      </header>
      {sections
        ? sections.map(s => <React.Fragment key={s.key}><div className="sx-sub">{sectionName(s.key)}</div>{grid(s.products)}</React.Fragment>)
        : grid(products)}
    </section>
  );
}
