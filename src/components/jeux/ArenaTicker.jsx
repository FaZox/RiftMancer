import React, { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { t } from '../../lib/i18n.js';

export default function ArenaTicker({ items, mobile = false }) {
  const [paused, setPaused] = useState(false);
  if (!items.length) return null;
  const toggleLabel = paused ? t('matchs.relancer_le_bandeau') : t('matchs.mettre_le_bandeau_en_pause');
  return <div className={`a-ticker${mobile ? ' utop-tick' : ''}`}>
    <b>{t('collection.infos')}</b>
    <div className={`mq${paused ? ' paused' : ''}`} tabIndex={0}>
      <div className={items.length < 2 || paused ? 'still' : undefined}>
        {(items.length < 2 ? [0] : [0, 1]).map(copy => (
          <p key={copy} aria-hidden={copy ? true : undefined}>
            {items.map((item, i) => <span key={i}><em>{item.tag}</em>{item.text}</span>)}
          </p>
        ))}
      </div>
    </div>
    {items.length > 1 && <button type="button" className="a-ticker-pause" aria-label={toggleLabel} title={toggleLabel}
      aria-pressed={paused} onClick={() => setPaused(v => !v)}>{paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}</button>}
  </div>;
}
