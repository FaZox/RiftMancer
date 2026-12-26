import React, { useEffect, useMemo, useRef, useState } from 'react';

import { allCards } from '../lib/catalog.js';
import { setProgress, newlyCompleted, completedCodes } from '../lib/collectionStats.js';
import { motionOk } from '../lib/motion.js';
import { t } from '../lib/i18n.js';

/**
 * Réactions de l'univers Collection aux ajouts (PLAN-collection-ecrin.md § 4.8 / § 4.9) :
 *  - à chaque carte ajoutée : l'onglet Collection de la barre du haut pulse, avec un éclat doré ;
 *  - quand une extension PASSE à 100 % (jamais à l'ouverture) : pluie d'hexagones dorés et
 *    encart « {Extension} complète ! » (3,6 s, ou au clic) ; animations coupées → encart seul.
 */
const RAIN = Array.from({ length: 70 }, (_, i) => ({ left: (i * 37) % 100, dur: 1.6 + (i % 7) * 0.3, delay: (i % 10) * 0.08, scale: 0.6 + (i % 5) * 0.25 }));

export default function CollectionCelebration({ scannedCards, totalCopies, ready }) {
  const catalog = useMemo(() => (ready ? allCards() : []), [ready]);
  const progress = useMemo(() => {
    if (!ready) return [];
    const m = new Map();
    for (const s of scannedCards || []) m.set(s.cardData.id, (m.get(s.cardData.id) || 0) + s.quantity);
    return setProgress(m, catalog);
  }, [ready, scannedCards, catalog]);

  const prevTotal = useRef(null);
  const prevDone = useRef(null);
  const [done, setDone] = useState(null); // l'extension qui vient d'être complétée

  // Onglet Collection qui pulse à chaque ajout
  useEffect(() => {
    if (!ready) return;
    if (prevTotal.current != null && totalCopies > prevTotal.current && motionOk()) {
      const tab = document.querySelector('.ctop-tabs button');
      if (tab) {
        tab.classList.remove('pulse'); void tab.offsetWidth; tab.classList.add('pulse');
        const r = tab.getBoundingClientRect();
        const b = document.createElement('i');
        b.className = 'cburst';
        b.style.left = `${r.left + r.width / 2 - 5}px`;
        b.style.top = `${r.top + r.height / 2 - 5}px`;
        document.body.appendChild(b);
        setTimeout(() => b.remove(), 700);
      }
    }
    prevTotal.current = totalCopies;
  }, [ready, totalCopies]);

  // Célébration quand une extension passe à 100 %
  useEffect(() => {
    if (!ready || !progress.length) return;
    if (prevDone.current) {
      const fresh = newlyCompleted(prevDone.current, progress);
      if (fresh.length) setDone(fresh[0]);
    }
    prevDone.current = completedCodes(progress);
  }, [ready, progress]);

  useEffect(() => {
    if (!done) return undefined;
    const t = setTimeout(() => setDone(null), 3600);
    return () => clearTimeout(t);
  }, [done]);

  if (!done) return null;
  const moving = motionOk();
  return (
    <div className="ccele" onClick={() => setDone(null)} role="status" aria-live="polite" onKeyDown={(e) => { if (e.key === 'Escape') setDone(null); }}>
      {moving && (
        <div className="ccele-rain" aria-hidden="true">
          {RAIN.map((d, i) => <i key={i} style={{ left: `${d.left}%`, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s`, transform: `scale(${d.scale})` }} />)}
        </div>
      )}
      <div className="ccele-box">
        <div className="ccele-hx">100%</div>
        <b className="rf-foil">{t('collection.complete_3', { name: done.name })}</b>
        <small>{t('collection.cartes_3', { owned: done.owned, total: done.total })}</small>
      </div>
    </div>
  );
}
