import React, { useState } from 'react';

import { tx } from '../../../lib/i18n.js';

import { useNews, Feed, CalSide, ActusHead } from '../../../components/jeux/actusViews.jsx';
import useReliquary from '../../../components/collection/useReliquary.jsx';

/**
 * Actus, PC (PLAN-jeux-pages.md § 6, maquette archive/maquettes/jeux/arene-pages.html#actus) :
 * fil filtrable (banlist, spoilers, résultats, officiels, Cercle), pastilles
 * « te concerne », ♥ vers Souhaits sur les spoilers, calendrier, sources.
 * Dès maintenant : banlist officielle et contenu de l'app (lecture seule).
 */
export default function ActusPage({ org, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, showNotification }) {
  const [filt, setFilt] = useState('tout');
  const news = useNews(org);
  const zoom = useReliquary({ stacks: [], wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });

  return (
    <div className="jp jp-actus" data-help="jeux.actus">
      <ActusHead filt={filt} onFilt={setFilt} items={news.items} />
      <Feed
        items={news.items} filt={filt}
        onOpenCard={(id) => zoom.open(id)}
        onWish={(id) => { wishlist.setWanted(id, 1); showNotification?.(tx('Carte ajoutée aux Souhaits'), 'success'); }}
      />
      <CalSide event={news.event} items={news.items} srcs={news.srcs} setSrc={news.setSrc} />
      {zoom.element}
    </div>
  );
}
