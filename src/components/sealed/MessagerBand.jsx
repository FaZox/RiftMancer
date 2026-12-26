import React, { useMemo } from 'react';
import { messagerEntries } from '../../lib/sealedVault.js';
import { t } from '../../lib/i18n.js';

/** Bandeau du Messager : nouveautés, précommandes proches, bonnes affaires, alertes de prix. Caché s'il est vide. */
export default function MessagerBand({ items, prices, catalog }) {
  const entries = useMemo(() => messagerEntries({ items, prices, catalog }), [items, prices, catalog]);
  if (!entries.length) return null;
  const text = (e) => {
    if (e.type === 'new') return t('collection.ch_nouveautes', { n: e.n });
    if (e.type === 'preorder') return t('collection.ch_precommande_arrive', { name: e.name, date: new Date(`${e.date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) });
    if (e.type === 'deal') return t('collection.ch_bonne_affaire', { name: e.name, pct: e.pct });
    return t('collection.ch_alerte_prix', { name: e.name });
  };
  return (
    <div className="vault-msg" role="status">
      <span className="msg-tag">{t('collection.ch_messager').toUpperCase()}</span>
      {entries.map((e, i) => (
        <React.Fragment key={i}>{i > 0 && <span className="sep" aria-hidden="true">◆</span>}<span>{text(e)}</span></React.Fragment>
      ))}
    </div>
  );
}
