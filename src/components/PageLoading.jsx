import React from 'react';
import { t } from '../lib/i18n.js';

/**
 * Shown while a page's code loads (pages are loaded on demand). Golden shimmering
 * card placeholders (PLAN-collection-ecrin.md § 4.5) that appear only after 120 ms,
 * so an instant load never flashes. Still (no shimmer) with rf-calm / reduced motion.
 */
export default function PageLoading() {
  return (
    <div className="rf-skel flex-1 min-h-0 overflow-hidden" role="status" aria-label={t('nav.chargement')}>
      <i className="rf-skel-wide" />
      <div className="rf-skel-grid">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>
    </div>
  );
}
