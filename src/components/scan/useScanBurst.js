import { useCallback, useEffect, useRef, useState } from 'react';

import { classifyScan, makeReviewItem, removeItem, reviewSummary } from '../../lib/scanReview.js';
import { recordBatchRate } from '../../lib/scanStats.js';

/** Photo réduite (data URL) de l'image capturée, pour la grille de revue. */
function thumbOf(frame) {
  try {
    if (!frame?.width) return null;
    const w = 160;
    const c = document.createElement('canvas');
    c.width = w; c.height = Math.round(w * frame.height / frame.width);
    c.getContext('2d').drawImage(frame, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } catch { return null; }
}

/**
 * Mode rafale (lot L8) : le scan ne s'interrompt jamais sur un doute. Les cartes
 * douteuses ou non reconnues s'empilent dans une file « à revoir » ; les retours
 * du scanner (scanFeedback) sont interceptés avant l'affichage de la fenêtre de choix.
 */
export default function useScanBurst({ enabled, scanFeedback, onClearScan }) {
  const [queue, setQueue] = useState([]);
  const [counts, setCounts] = useState({ sure: 0, doubt: 0, fail: 0, corrected: 0, discarded: 0 });
  const seen = useRef(null);
  const bump = useCallback((patch) => setCounts(c => Object.fromEntries(Object.keys(c).map(k => [k, c[k] + (patch[k] || 0)]))), []);

  useEffect(() => {
    const f = scanFeedback;
    if (!enabled || !f || f.at === seen.current) return;
    if (f.phase === 'success' && !f.corrected) { seen.current = f.at; bump({ sure: 1 }); return; }
    if (f.phase !== 'uncertain' && f.phase !== 'fail') return;
    seen.current = f.at;
    const group = f.phase === 'fail' ? 'fail' : classifyScan({ ...f.result, matched: true });
    setQueue(q => [...q, makeReviewItem(group, f.result, thumbOf(f.result?.frame), f.at)]);
    bump({ [group === 'fail' ? 'fail' : 'doubt']: 1 });
    onClearScan?.();
  }, [enabled, scanFeedback, onClearScan, bump]);

  const resolve = useCallback((id) => { setQueue(q => removeItem(q, id)); bump({ corrected: 1 }); }, [bump]);
  const discard = useCallback((id) => { setQueue(q => removeItem(q, id)); bump({ discarded: 1 }); }, [bump]);
  const resolveMany = useCallback((ids) => { setQueue(q => q.filter(i => !ids.includes(i.id))); bump({ corrected: ids.length }); }, [bump]);
  /** Fin du lot : enregistre le taux reconnu sans intervention et remet les compteurs à zéro. */
  const finish = useCallback(() => {
    const s = reviewSummary(counts);
    if (s.total) recordBatchRate(s.rate, s.total);
    setCounts({ sure: 0, doubt: 0, fail: 0, corrected: 0, discarded: 0 });
    setQueue([]);
  }, [counts]);

  return { queue, counts, summary: reviewSummary(counts), resolve, discard, resolveMany, finish };
}
