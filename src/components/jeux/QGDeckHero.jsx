import React from 'react';
import { t } from '../../lib/i18n.js';
import { artVars } from '../../lib/legendFocus.js';
import { LegendArt } from './DuelPoster.jsx';
import { DeckSubtitle } from '../common/DeckTitle.jsx';

export default function QGDeckHero({
  deck, artOf, bound, titleView, shortName, legal, style, validation, editDeck,
  stats, suggestion, recommendation, onLaunch, onNavigate, pdfButton, pinButton, clock, focusPrep, onEditEvent, eventDays, eventName,
}) {
  const { n, wins, losses, draws, wr } = stats;
  return <section className="a-hero qg-hero" style={{ ...artVars(deck.legendId), '--art': artOf(deck.legendId) }}>
          <span className="qg-hero-bg" aria-hidden="true" />
          <LegendArt id={deck.legendId} name={titleView.title} className="qg-hero-art" />
          <div className="a-hero-in">
            <span className="a-tag"><span className="a-unskew">{bound ? t('tournois.deck_de_tournoi') : t('decks.deck_du_moment')}</span></span>
            <h1 className={titleView.title.length > 18 ? 'long' : undefined} title={titleView.title.length > 18 || titleView.title !== titleView.fullName ? titleView.fullName : undefined}>{titleView.title}</h1>
            <div className="a-sub">
              <DeckSubtitle view={titleView} />{(titleView.subtitle || titleView.dateOnly) && <br />}
              {shortName(deck.legendId)} · {deck.format || 'standard'} · {legal ? `✓ ${t('decks.legal')}` : style === 'amis' ? t('decks.a_ajuster_pour_un_tournoi') : `✗ ${t('decks.non_conforme')}`}
            </div>
            {!legal && <details className="deck-reasons"><summary>{t('decks.voir_les_raisons')}</summary><ul>{validation.errors.map(e => <li key={e}>{e}</li>)}</ul>
              {validation.banDate && <p>{t('decks.liste_des_bans_du', { date: validation.banDate })}</p>}
              <button type="button" className="a-btn ghost" onClick={editDeck}>{t('decks.ouvrir_le_deck')}</button></details>}
            {(n > 0 || eventDays != null) && <>
              {n > 0 && style === 'compet' && <p className="a-where">{t('decks.toutes_les_parties_enregistrees_avec_ce')}</p>}
              <div className="a-bug">
                {n > 0 && <><div><small>{t('decks.parties')}</small><b>{n}</b></div>
                <div><small>{t('decks.bilan')}</small><b>{wins}-{losses}{draws ? `-${draws}` : ''}</b></div>
                <div><small>{t('decks.victoires')}</small><b>{wr == null ? '—' : <>{Math.round(wr * 100)}<i>%</i></>}</b></div></>}
                {eventDays != null && <div className="qg-j"><small>{eventName || (style === 'amis' ? t('meta.prochaine_soiree') : t('decks.prochain_tournoi'))}</small><b>J-{eventDays}</b></div>}
              </div>
            </>}
            {suggestion && style === 'amis' && <button type="button" className="qg-suggestion" onClick={suggestion[1]}>
              {t('decks.conseil_du_jour')} · {suggestion[0]}
            </button>}
            <div className="a-cta">
              {style === 'amis' ? <>
                <button type="button" className="a-btn" onClick={() => onLaunch(deck)}>{t('decks.jouer_maintenant')}</button>
                <button type="button" className="a-btn ghost" onClick={() => onNavigate?.('decks')}>{t('decks.changer_de_deck')}</button>
                <details className="deck-options"><summary className="a-btn ghost">{t('decks.options_du_deck')}</summary><div className="a-cta">{pdfButton}{pinButton}</div></details>
              </> : <>
                {suggestion && <div className="qg-now"><small>{t('matchs.a_faire_maintenant')}</small>
                  <button type="button" className="a-btn" onClick={suggestion[1]}>{suggestion[0]}</button></div>}
                {recommendation !== 'practice' && <button type="button" className="a-btn ghost" onClick={() => onLaunch(deck)}>{t('decks.tester_ce_deck')}</button>}
                {recommendation !== 'fix' && <button type="button" className="a-btn ghost" onClick={editDeck}>{t('decks.ouvrir_le_deck')}</button>}
                <details className="deck-options"><summary className="a-btn ghost">{t('decks.options_du_deck')}</summary><div className="a-cta">
                  {clock && <button type="button" className="a-btn ghost" onClick={focusPrep}>{t('nav.preparer_un_tournoi')}</button>}{pdfButton}{pinButton}</div></details>
              </>}
            </div>
          </div>
        </section>;
}
