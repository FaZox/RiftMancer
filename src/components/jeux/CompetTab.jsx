import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { t } from '../../lib/i18n.js';
import { canonicalLegend, legendName } from '../matches/MatchesView.jsx';
import { competBoard, versionsOf } from '../../lib/competBoard.js';
import { useMonde } from '../../lib/worldSources.js';
import { mondeRows } from '../../lib/worldMeta.js';
import EmptyState from '../common/EmptyState.jsx';
import { H, legendIdByName, Pp } from './bits.jsx';
import MetaFreshness from './MetaFreshness.jsx';
import PrepWizard from './PrepWizard.jsx';

const pct = (r) => (r?.winrate == null ? '—' : `${Math.round(r.winrate * 100)} %`);

/**
 * Tableau de bord compétitif (Jouer › Compétition, PC et téléphone) : périodes, deck / version,
 * premier / second, matrice de match-up, 3 match-ups à travailler, et l'assistant de tournoi.
 */
export default function CompetTab({ org, onPdf, onNavigate, openPrep = false }) {
  const [period, setPeriod] = useState('90');
  const [deckId, setDeckId] = useState('');
  const [version, setVersion] = useState(null);
  const [prep, setPrep] = useState(openPrep);
  const monde = useMonde();
  const decks = org.decks.items.filter(d => !d.deleted);
  const versions = useMemo(() => (deckId ? versionsOf(org.matches.items, deckId) : []), [org.matches.items, deckId]);
  const expected = useMemo(() => mondeRows(monde?.meta?.byZone || {}, monde?.meta?.winRates || {}, 'ALL', [], null).slice(0, 3)
    .map(r => { const id = legendIdByName(r.name || r.legend || ''); return id ? canonicalLegend(id) : null; }).filter(Boolean), [monde]);
  const board = useMemo(() => competBoard(org.matches.items, { period, deckId, version }, { legendOf: canonicalLegend, expected }),
    [org.matches.items, period, deckId, version, expected]);
  const facts = [
    [t('decks.parties'), board.n],
    [t('decks.victoires'), pct(board.overall)],
    [t('decks.en_premier'), pct(board.first)],
    [t('decks.en_second'), pct(board.second)],
  ];
  return (
    <div className="cb">
      <div className="cb-bar">
        <div className="a-qd-seg" role="group" aria-label={t('collection.periode')}>
          {[['30', t('collection.30_jours')], ['90', t('matchs.90_jours')], ['all', t('matchs.depuis_le_debut')]].map(([k, label]) => (
            <button key={k} type="button" className={period === k ? 'on' : ''} aria-pressed={period === k} onClick={() => setPeriod(k)}>{label}</button>
          ))}
        </div>
        <label className="tf-field tf-inline"><span>{t('matchs.deck_2')}</span>
          <select className="input-field" value={deckId} onChange={e => { setDeckId(e.target.value); setVersion(null); }}>
            <option value="">{t('matchs.tous_les_decks')}</option>
            {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        {versions.length > 0 && <label className="tf-field tf-inline"><span>{t('meta.version')}</span>
          <select className="input-field" value={version ?? ''} onChange={e => setVersion(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">{t('matchs.toutes')}</option>
            {versions.map(n => <option key={n} value={n}>V{n}</option>)}
          </select>
        </label>}
        <span className="jp-grow" />
        <MetaFreshness />
        <button type="button" className={`a-btn${prep ? ' ghost' : ''}`} aria-expanded={prep} onClick={() => setPrep(v => !v)}>{prep ? t('collection.fermer') : t('nav.preparer_un_tournoi')}</button>
      </div>
      {prep && <PrepWizard org={org} onPdf={onPdf} onNavigate={onNavigate} />}
      <dl className="cb-facts" role="status">{facts.map(([label, value]) => <div key={label} className="a-card"><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="cb-cols">
        <section className="a-card">
          <H>{t('matchs.matrice_de_match_up')}</H>
          {board.matrix.rows.length === 0
            ? <EmptyState icon={BarChart3} title={board.n ? t('matchs.matchs_sans_legendes', { n: board.n }) : t('matchs.aucun_match_sur_cette_periode')} hint={board.n ? t('matchs.matchs_sans_legendes_aide') : undefined} />
            : (
              <div className="cb-scroll">
                <table className="cb-matrix" aria-label={t('matchs.matrice_de_match_up')}>
                  <thead><tr><th />{board.matrix.cols.map(c => <th key={c} scope="col">{legendName(c)}</th>)}</tr></thead>
                  <tbody>{board.matrix.rows.map(r => (
                    <tr key={r}><th scope="row">{legendName(r)}</th>
                      {board.matrix.cols.map(c => { const cell = board.matrix.cell(r, c);
                        return <td key={c} className={!cell ? 'none' : cell.small ? 'small' : cell.winrate >= 0.5 ? 'good' : 'bad'} title={cell?.small ? t('matchs.moins_de_parties', { n: board.sampleThreshold }) : undefined}>{cell ? <>{pct(cell)} <small>({cell.n})</small></> : '·'}</td>; })}
                    </tr>))}</tbody>
                </table>
              </div>
            )}
        </section>
        <section className="a-card">
          <H>{t('matchs.match_ups_a_travailler')}</H>
          {board.training.length === 0 ? <p className="a-where">{t('matchs.rien_a_signaler')}</p> : (
            <ol className="cb-train">{board.training.map(tt => (
              <li key={tt.legendId}><Pp id={tt.legendId} cls="xs" /><b>{legendName(tt.legendId)}</b>
                <small>{tt.reason === 'weak' ? t('matchs.bilan_sur_parties', { p: pct(tt.stats), n: tt.stats.n }) : t('matchs.peu_de_pratique_parties', { n: tt.stats.n })}</small></li>
            ))}</ol>
          )}
        </section>
      </div>
    </div>
  );
}
