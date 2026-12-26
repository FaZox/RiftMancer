import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { artVars } from '../../lib/legendFocus.js';
import { t } from '../../lib/i18n.js';
import { useBackHandler } from '../../lib/backButton.js';
import { motionOk } from '../../lib/motion.js';

/**
 * Grille d'images des Légendes (remplace la liste déroulante).
 * `legends` : références du catalogue ; `frequent` : ids les plus rencontrés d'abord.
 */
export default function LegendPicker({ legends, frequent = [], value, onPick, onClose }) {
  const [q, setQ] = useState('');
  const lang = displayLanguage();
  const box = useRef(null);
  // La grille s'ouvre sous l'écran de saisie : on l'amène dans la partie visible.
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest', behavior: motionOk() ? 'smooth' : 'auto' }); }, []);
  useBackHandler(true, () => { onClose(); return true; });
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const list = useMemo(() => {
    const rank = new Map(frequent.map((id, i) => [id, i]));
    const needle = q.trim().toLowerCase();
    return legends
      .map(l => ({ l, name: getLocalizedName(l, lang) }))
      .filter(({ name }) => !needle || name.toLowerCase().includes(needle))
      .sort((a, b) => (rank.has(a.l.id) ? rank.get(a.l.id) : 1e6) - (rank.has(b.l.id) ? rank.get(b.l.id) : 1e6));
  }, [legends, frequent, q, lang]);

  return (
    <div ref={box} className="mt-picker a-card" role="dialog" aria-label={t('matchs.legende_adverse')}>
      <div className="mt-picker-head">
        <input type="search" className="input-field" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('matchs.rechercher_une_legende')} aria-label={t('matchs.rechercher_une_legende')} />
        <button type="button" className="a-btn" onClick={() => { onPick(null); onClose(); }}>{t('collection.aucune')}</button>
        <button type="button" className="a-btn" onClick={onClose} aria-label={t('collection.fermer')}><X className="w-4 h-4" /></button>
      </div>
      <div className="mt-picker-grid">
        {list.map(({ l, name }) => (
          <button key={l.id} type="button" className="mt-pick" aria-pressed={value === l.id} onClick={() => { onPick(l.id); onClose(); }}>
            <span className="jp-pp lg" style={artVars(l.id)} />
            <span className="mt-pick-name">{name}</span>
          </button>
        ))}
        {!list.length && <p className="mt-empty">{t('matchs.aucune_legende_trouvee')}</p>}
      </div>
    </div>
  );
}
