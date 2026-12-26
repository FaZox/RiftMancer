import React, { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import { money } from '../../lib/currency.js';
import { exitsSummary, realizedGain, normName } from '../../lib/sealed.js';
import { t } from '../../lib/i18n.js';
import { longDate } from './sealedLabels.js';

const KIND = () => ({ vendu: t('collection.bk_vendu'), echange: t('collection.bk_echange'), offert: t('collection.bk_offert'), ouvert: t('collection.bk_ouvert') });
const signed = (v) => `${v > 0 ? '+' : ''}${money(v, 2)}`;

/** Historique des sorties (collection `sealed_exits`) : ventes, échanges, dons, ouvertures, et gain total des ventes. */
export default function ExitsHistory({ exits = [], query = '', onRemove }) {
  const q = normName(query);
  const list = useMemo(() => exits.filter(x => !x.deleted && (!q || normName(x.name).includes(q)))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)) || b.createdAt - a.createdAt), [exits, q]);
  const sum = useMemo(() => exitsSummary(list), [list]);
  if (!list.length) return <div className="vault-empty">{q ? t('collection.ch_aucun_resultat') : t('collection.ex_vide')}</div>;
  return (
    <section className="sx-exits" aria-label={t('collection.ch_historique')}>
      <header>
        <h2>{t('collection.ex_titre')}</h2>
        {sum.gain != null && <p>{t('collection.ex_gain')} <span className={`mono ${sum.gain < 0 ? 'down' : 'up'}`}>{signed(sum.gain)}</span></p>}
        {sum.unknown > 0 && <small>{t('collection.ex_inconnues', { n: sum.unknown })}</small>}
      </header>
      <ul>
        {list.map(x => {
          const gain = realizedGain(x);
          return (
            <li key={x.id}>
              <span className="nm">{x.name}<small>{[KIND()[x.kind], x.at && longDate(x.at), x.note].filter(Boolean).join(' · ')}</small></span>
              <span className="mono">{x.price != null ? money(x.price, 2) : ''}</span>
              <span className={gain == null ? 'unk' : `mono ${gain < 0 ? 'down' : 'up'}`}>{gain != null ? signed(gain) : x.kind === 'vendu' ? t('collection.ex_gain_inconnu') : ''}</span>
              <button type="button" aria-label={t('collection.ex_retirer', { name: x.name })} title={t('collection.ex_retirer', { name: x.name })} onClick={() => onRemove(x)}><Trash2 size={16} aria-hidden="true" /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
