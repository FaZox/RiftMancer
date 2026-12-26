import React, { useMemo, useState } from 'react';
import { artVars } from '../../lib/legendFocus.js';

import { canonicalLegend } from '../matches/MatchesView.jsx';
import { circleField, worldField, worldRates, rankDecks } from '../../lib/expectedScore.js';
import { validateDeck } from '../../lib/deckRules.js';
import { SMALL_SAMPLE } from '../../lib/matchStats.js';
import { useMonde } from '../../lib/worldSources.js';
import { openLegendTips } from '../../lib/legendTipsNav.js';
import { t } from '../../lib/i18n.js';
import { championName, legendIdByName } from './bits.jsx';
import { useCercle } from './cercleViews.jsx';
import MetaFreshness from './MetaFreshness.jsx';

/**
 * QG « Quel deck jouer samedi ? » (archive/maquettes/PLAN-quel-deck.md,
 * maquette A « Le classement ») : mes decks classés selon leur chance de gagner
 * contre le terrain attendu (le Cercle pour une soirée, le monde pour un tournoi).
 */

const idOfName = (name) => {
  const id = legendIdByName(name);
  return id ? canonicalLegend(id) : null;
};

const pct = (p) => Math.round(p * 100);

/** `bare` : sans cadre, dans une carte qui a déjà le sien. `initial` : terrain affiché d'abord ('circle' | 'world'). */
export default function DeckRanking({ org, bare = false, initial = 'circle' }) {
  const [source, setSource] = useState(initial);
  const [picked, setPicked] = useState(null);
  const cercle = useCercle(org, null, null);
  const monde = useMonde();
  const meta = monde?.meta;

  const rates = useMemo(() => worldRates(meta?.winRates, idOfName), [meta?.winRates]);
  const field = useMemo(() => (source === 'world'
    ? worldField(meta?.byZone, idOfName)
    // mes duels sans nom d'adversaire ne sont pas des matchs du Cercle, mais leur Légende compte
    : circleField([...cercle.all, ...org.matches.items.filter(m => !m.oppName && (!m.mode || m.mode === '1v1')).map(m => ({ ...m, me: 'me' }))],
      { legendOf: canonicalLegend })), [source, meta?.byZone, cercle.all, org.matches.items]);
  const ranked = useMemo(() => rankDecks({
    decks: org.decks.items,
    matches: org.matches.items,
    field,
    worldWr: (id) => rates.get(id) ?? null,
    legendOf: canonicalLegend,
    playable: (deck) => validateDeck(deck).ok, // un deck inachevé ou interdit ne se joue pas samedi
  }), [org.decks.items, org.matches.items, field, rates]);
  const live = org.decks.items.filter(d => !d.deleted && d.legendId);
  const setAside = field.length ? live.filter(d => !ranked.some(r => r.deck.id === d.id)) : [];

  const sel = ranked.find(r => r.deck.id === picked) || ranked[0] || null;
  const target = sel && sel.result.n > 0 ? (sel.result.weak || sel.result.rows.find(r => r.legendId) || null) : null;
  const known = ranked.some(r => r.result.n > 0);
  const worldUsed = ranked.some(r => r.result.worldUsed);

  return (
    <section className={bare ? 'a-qd a-qd-bare' : 'a-card a-qd'}>
      <h3>{t('meta.quel_deck_jouer_samedi')} <span>{t('meta.mes_decks_classes')}</span></h3>
      {source === 'world' && <MetaFreshness />}
      <div className="a-qd-seg" role="group" aria-label={t('meta.adversaires_attendus')}>
        {[['circle', t('meta.soiree_du_cercle_2')], ['world', t('meta.tournoi_monde')]].map(([k, label]) => (
          <button key={k} type="button" className={source === k ? 'on' : ''} aria-pressed={source === k} onClick={() => setSource(k)}>{label}</button>
        ))}
      </div>

      {!field.length ? (
        <p className="a-where">{source === 'world'
          ? t('meta.pas_encore_de_donnees_du_monde')
          : t('meta.aucun_adversaire_dans_le_cercle_ces')}</p>
      ) : !ranked.length ? (
        <p className="a-where">{setAside.length ? t('meta.decks_a_completer', { names: setAside.map(d => d.name).join(', ') }) : t('meta.aucun_deck_avec_une_legende')}</p>
      ) : (
        <>
          <div className="a-qd-list">
            {ranked.map(({ deck, result }) => (
              <button key={deck.id} type="button" className={`a-qd-row${sel.deck.id === deck.id ? ' on' : ''}`}
                aria-pressed={sel.deck.id === deck.id} onClick={() => setPicked(deck.id)}>
                <span className="pic" style={artVars(deck.legendId)} aria-hidden="true" />
                <span className="t">
                  <b>{deck.name}</b>
                  {result.n > 0 && <span className="bar" aria-hidden="true"><i style={{ width: `${pct(result.score)}%` }} /><u /></span>}
                  <small>
                    {result.n === 0 ? t('meta.pas_assez_de_matchs_pour_un_score') : result.weak ? (
                      <>
                        {t('meta.point_faible')} <em className="pk">{championName(result.weak.legendId)}</em> {pct(result.weak.p)}%
                        {result.weak.n < SMALL_SAMPLE && <em className="sm">{t('meta.peu_de_matchs')}</em>}
                      </>
                    ) : (
                      <>{t('meta.pas_de_point_faible')}{result.small && <em className="sm">{t('meta.peu_de_matchs')}</em>}</>
                    )}
                  </small>
                </span>
                <span className="sc">{result.n > 0 ? <>≈{pct(result.score)}<i>%</i></> : '—'}</span>
              </button>
            ))}
          </div>
          {target && (
            <button type="button" className="a-btn ghost a-qd-tips" onClick={() => openLegendTips(target.legendId, { deckId: sel.deck.id })}>
              {t('meta.conseils_contre', { name: championName(target.legendId) })} ›
            </button>
          )}
          {setAside.length > 0 && <p className="a-where">{t('meta.decks_a_completer', { names: setAside.map(d => d.name).join(', ') })}</p>}
          <p className="a-qd-src">
            {source === 'world' ? t('meta.terrain_presence_dans_le_monde') : t('meta.terrain_presence_du_cercle_sur_30')}{' '}
            {!known ? t('meta.note_tes_matchs_pour_comparer') : worldUsed ? t('meta.mes_matchs_ramenes_vers_le_taux') : t('meta.mes_matchs_ramenes_vers_50_quand')}
          </p>
        </>
      )}
    </section>
  );
}
