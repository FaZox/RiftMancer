import React from 'react';

import { euro } from '../../lib/prices.js';
import { money } from '../../lib/currency.js';
import { t } from '../../lib/i18n.js';

const tone = (v) => ({ color: v >= 0 ? 'var(--c-success)' : 'var(--c-danger)' });
const sgn = (v) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`;

/** « Plus-value par extension » (Valeur): invested / value / plus-value of the copies with a purchase price, most plus-value first. */
export default function PlusValueTable({ data }) {
  const rows = data?.plusValueSets || [];
  const tot = data?.plusValueTotal;
  return (
    <details className="px-4 py-2 text-[13px] text-rift-200">
      <summary className="cursor-pointer min-h-[44px] flex items-center text-rift-100 font-semibold">{t('valeur.plus_value_par_extension')}</summary>
      {rows.length === 0 ? (
        <p className="text-rift-400 py-2">{t('valeur.renseigne_le_prix_paye_dans_la')}</p>
      ) : (
        <>
          <table className="w-full text-right tabular-nums">
            <thead>
              <tr className="text-[12px] text-rift-400">
                <th scope="col" className="text-left font-normal py-1">{t('collection.extension')}</th>
                <th scope="col" className="font-normal">{t('collection.investi')}</th>
                <th scope="col" className="font-normal">{t('nav.valeur')}</th>
                <th scope="col" className="font-normal">{t('valeur.plus_value')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.set} className="border-t border-rift-600/30">
                  <th scope="row" className="text-left font-normal py-1">{r.name || r.set} <small className="text-rift-500">({r.nbCopiesAvecPrix})</small></th>
                  <td>{euro(r.investi)}</td><td>{euro(r.valeur)}</td>
                  <td style={tone(r.plusValue)}>{sgn(r.plusValue)}</td>
                </tr>
              ))}
            </tbody>
            {tot && (
              <tfoot>
                <tr className="border-t border-rift-600/60 font-semibold">
                  <th scope="row" className="text-left py-1">{t('valeur.total')} <small className="text-rift-500">({tot.nbCopiesAvecPrix})</small></th>
                  <td>{euro(tot.investi)}</td><td>{euro(tot.valeur)}</td>
                  <td style={tone(tot.plusValue)}>{sgn(tot.plusValue)}</td>
                </tr>
              </tfoot>
            )}
          </table>
          <p className="text-[12px] text-rift-500 pt-1">{t('valeur.renseigne_le_prix_paye_dans_la')}</p>
        </>
      )}
    </details>
  );
}
