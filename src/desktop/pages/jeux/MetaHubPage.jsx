import React from 'react';

import { t } from '../../../lib/i18n.js';
import { Tabs } from '../../../components/jeux/bits.jsx';
import { navLabelNow } from '../../../lib/navLabels.js';

export default function MetaHubPage({ page, onNavigate, children }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col nav-hub">
      <div className="nav-hub-bar">
        <Tabs ariaLabel={navLabelNow('meta')} value={page} onChange={onNavigate}
          tabs={[['meta', navLabelNow('meta')], ['legendes', t('nav.legendes')], ['actus', t('commun.actus')]]} />
      </div>
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </div>
  );
}
