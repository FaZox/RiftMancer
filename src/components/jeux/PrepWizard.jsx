import React, { useMemo, useState } from 'react';
import { t } from '../../lib/i18n.js';
import { canonicalLegend, legendName } from '../matches/MatchesView.jsx';
import { worldField, worldRates, rankDecks } from '../../lib/expectedScore.js';
import { artVars } from '../../lib/legendFocus.js';
import { validateDeck } from '../../lib/deckRules.js';
import { prepWizardSteps } from '../../lib/tournamentPrep.js';
import { buildDeckSheetHtml, printHtml } from '../../lib/deckSheet.js';
import { displayLanguage } from '../../lib/cardLocale.js';
import { useMonde } from '../../lib/worldSources.js';
import { readNextEvent } from '../../lib/arena.js';
import { H, legendIdByName } from './bits.jsx';

const idOfName = (name) => { const id = legendIdByName(name); return id ? canonicalLegend(id) : null; };
const pct = (p) => `${Math.round(p * 100)} %`;

/**
 * Préparation de tournoi en 3 étapes : (1) deck et score attendu → (2) feuille de deck et légalité → (3) jour J.
 * `onPdf(deck)` : enregistrement de la feuille fourni par l'hôte (sinon impression directe).
 */
export default function PrepWizard({ org, onPdf, onNavigate }) {
  const [step, setStep] = useState(1);
  const [deckId, setDeckId] = useState(() => readNextEvent(undefined, 'compet')?.deckId || null); // le deck du tournoi prévu
  const monde = useMonde();
  const meta = monde?.meta;
  const rates = useMemo(() => worldRates(meta?.winRates, idOfName), [meta?.winRates]);
  const field = useMemo(() => worldField(meta?.byZone, idOfName), [meta?.byZone]);
  const ranked = useMemo(() => rankDecks({ decks: org.decks.items, matches: org.matches.items, field,
    worldWr: (id) => rates.get(id) ?? null, legendOf: canonicalLegend }), [org.decks.items, org.matches.items, field, rates]);
  const live = org.decks.items.filter(d => !d.deleted);
  // les decks avec un score, puis ceux sans Légende ; les decks non légaux ferment la liste
  const legal = new Map(live.map(d => [d.id, validateDeck(d).ok]));
  const decks = [...ranked.map(r => r.deck), ...live.filter(d => !ranked.some(r => r.deck.id === d.id))]
    .sort((a, b) => Number(legal.get(b.id)) - Number(legal.get(a.id)));
  const deck = decks.find(d => d.id === deckId) || null;
  const validation = useMemo(() => (deck ? validateDeck(deck) : null), [deck]);
  const steps = prepWizardSteps({ deck, validation });
  const go = (n) => { if (n === 1 || !steps[n - 1].blocked) setStep(n); };
  const names = [t('matchs.deck_2'), t('tournois.feuille'), t('tournois.jour_j')];
  const printSheet = () => {
    if (onPdf) { onPdf(deck); return; }
    printHtml(buildDeckSheetHtml(deck, { language: displayLanguage() === 'French' ? 'French' : 'English' }));
  };
  return (
    <section className="a-card prep-wizard" aria-label={t('nav.preparer_un_tournoi')}>
      <H>{t('nav.preparer_un_tournoi')}</H>
      <div role="group" aria-label={t('tournois.etapes')} className="pw-steps">
        {names.map((label, i) => (
          <button key={label} type="button" className={`a-btn ${step === i + 1 ? '' : 'ghost'}`} aria-current={step === i + 1 ? 'step' : undefined}
            disabled={i > 0 && steps[i].blocked} onClick={() => go(i + 1)}>{i + 1} · {label}{steps[i].done ? ' ✓' : ''}</button>
        ))}
      </div>
      {step === 1 && (
        <div>
          {!decks.length && <p>{t('tournois.cree_d_abord_un_deck')}</p>}
          <div className="a-qd-list" role="radiogroup" aria-label={t('matchs.deck_2')}>
            {decks.map(d => {
              const r = ranked.find(x => x.deck.id === d.id)?.result;
              const on = deckId === d.id;
              return (
                <button key={d.id} type="button" role="radio" aria-checked={on} className={`a-qd-row${on ? ' on' : ''}`} onClick={() => setDeckId(d.id)}>
                  <span className="pic" style={artVars(d.legendId)} aria-hidden="true" />
                  <span className="t"><b>{d.name}</b>
                    <small>{legendName(d.legendId)} · {!legal.get(d.id) ? <em className="pk">{t('tournois.deck_a_completer')}</em>
                      : r?.n > 0 ? <>{t('tournois.score_attendu', { p: pct(r.score) })}{r.small ? ` · ${t('meta.peu_de_matchs')}` : ''}</> : t('meta.pas_assez_de_matchs_pour_un_score')}</small></span>
                </button>
              );
            })}
          </div>
          {!field.length && decks.length > 0 && <p className="a-where">{t('tournois.lis_la_meta_du_monde_pour')}</p>}
          <button type="button" className="a-btn" disabled={!deck} onClick={() => go(2)} style={{ marginTop: 8 }}>{t('tournois.suivant_feuille_de_deck')}</button>
        </div>
      )}
      {step === 2 && deck && (
        <div>
          <p role="status" className={validation?.ok ? 'pw-ok' : 'pw-ko'}>{validation?.ok ? t('tournois.deck_legal') : t('tournois.deck_non_legal_corrige_le_avant')}</p>
          {validation && !validation.ok && <ul className="pw-errs">{[...(validation.errors || [])].slice(0, 6).map((e, i) => <li key={i}>{String(e)}</li>)}</ul>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="a-btn" disabled={!validation?.ok} onClick={printSheet}>{t('tournois.generer_la_feuille')}</button>
            <button type="button" className="a-btn" disabled={!validation?.ok} onClick={() => go(3)}>{t('tournois.suivant_jour_j')}</button>
          </div>
        </div>
      )}
      {step === 3 && deck && (
        <div style={{ display: 'grid', gap: 10 }}>
          <p className="a-where">{t('tournois.jour_j_aide')}</p>
          <button type="button" className="a-btn" style={{ justifySelf: 'start' }} onClick={() => onNavigate?.('tournois')}>{t('tournois.suivre_les_rondes')}</button>
        </div>
      )}
    </section>
  );
}
