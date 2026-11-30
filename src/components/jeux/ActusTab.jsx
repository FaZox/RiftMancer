import React, { useState } from 'react';

import { tx } from '../../lib/i18n.js';

import { useNews, Feed, CalSide, ActusHead } from './actusViews.jsx';

/**
 * Actus, téléphone (PLAN-jeux-pages.md § 6, maquette arene-mobile.html « Actus ») :
 * le même fil filtrable en colonne, calendrier et sources dessous.
 */
export default function ActusTab({ org, wishlist, showNotification }) {
  const [filt, setFilt] = useState('tout');
  const news = useNews(org);
  return (
    <div className="jp cols">
      <ActusHead filt={filt} onFilt={setFilt} items={news.items} />
      <Feed
        items={news.items} filt={filt}
        onWish={(id) => { wishlist.setWanted(id, 1); showNotification?.(tx('Carte ajoutée aux Souhaits'), 'success'); }}
      />
      <CalSide event={news.event} items={news.items} srcs={news.srcs} setSrc={news.setSrc} />
    </div>
  );
}
