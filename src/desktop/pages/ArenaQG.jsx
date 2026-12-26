import { bindingState, nextStep } from '../../lib/playerReview.js';
import { artVars } from '../../lib/legendFocus.js';
import QGDeckHero from '../../components/jeux/QGDeckHero.jsx';
import DuelPoster, { LegendArt } from '../../components/jeux/DuelPoster.jsx';
import QGMatchFeed from '../../components/jeux/QGMatchFeed.jsx';
import QGUpcomingEvent from '../../components/jeux/QGUpcomingEvent.jsx';
import React, { useMemo, useState } from 'react';

import { getMatcher, getCardImageUrl } from '../../lib/cardMatcher.js';

import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { canonicalLegend, legendName } from '../../components/matches/MatchesView.jsx';

import { deckOfTheMoment, form, legendRecords, matchupRecords, countdown, readNextEvent, writeNextEvent, readPinnedDeck, writePinnedDeck, rivalry, latestEvening } from '../../lib/arena.js';

import { deckOwnership, validateDeck } from '../../lib/deckRules.js';

import { computeStats } from '../../lib/matchStats.js';

import EventDialog from '../../components/jeux/EventDialog.jsx';
import PlayerGuide from '../../components/jeux/PlayerGuide.jsx';
import QgCustomize from '../../components/jeux/QgCustomize.jsx';
import { readQgLayout, qgBlocks } from '../../lib/qgLayout.js';
import { deckTitleOf } from '../../components/common/DeckTitle.jsx';

import { t, locale } from '../../lib/i18n.js';
import { openLegendTips } from '../../lib/legendTipsNav.js';
import DeckRanking from '../../components/jeux/DeckRanking.jsx';
import { championName } from '../../components/jeux/bits.jsx';
import { readPlayStyle, tournamentCardVisible } from '../../lib/playStyle.js';
import { legendCatalog, legendStats, galleryRows, discoverLegend } from '../../lib/legendGallery.js';
import { useMonde } from '../../lib/worldSources.js';
import { loadLegendTips } from '../../lib/legendTips.js';
import { readSoirees } from '../../lib/soirees.js';
import TournamentPrep from '../../components/jeux/TournamentPrep.jsx';
import PerformanceInsights from '../../components/matches/PerformanceInsights.jsx';
import EveningChallenge from '../../components/jeux/EveningChallenge.jsx';
import { requestOpen } from '../../lib/navRequest.js';
import { ChroniqueSheet } from '../../components/jeux/chroniqueViews.jsx';
import { useCercle } from '../../components/jeux/cercleViews.jsx';
import { navLabelNow } from '../../lib/navLabels.js';
import TonightPanel from '../../components/jeux/TonightPanel.jsx';
import StarterPicker from '../../components/jeux/StarterPicker.jsx';
import { matchesOf } from '../../lib/challenges.js';
import { ME_ID } from '../../lib/cercle.js';
import { openHistory } from '../../lib/featureTips.js';
import { tournoiRunning } from '../../components/jeux/tournoiFlow.jsx';
import DidYouKnow from '../../components/jeux/DidYouKnow.jsx';
import { BoosterCard, MomentsCard } from '../../components/moments/MomentsEntry.jsx';
import LastBackup from '../../components/common/LastBackup.jsx';

/** « Jinx, Loose Cannon » → « Jinx » (comme shortN de la maquette). */
const shortName = (id) => {
  const n = id ? legendName(id) : '';
  return n ? n.split(/\s[,–—-]\s/)[0].trim() : '—';
};

const nameOf = (id) => {
  const c = id ? getMatcher().getCardData(id) : null;
  return c ? getLocalizedName(c, displayLanguage()) : '—';
};

const artOf = (id) => (id ? `url(${getCardImageUrl(id)})` : 'none');

/**
 * Accueil de l'univers Jeux, PC (styles arene-qg.css) : scène (deck du moment et derniers matchs à
 * gauche, carte mystère et prochaine soirée à droite), puis tuiles personnalisables (qgLayout.js).
 */
export default function ArenaQG({ org, copies, collection, onLaunch, onPdf, onCreateDeck, onRecordMatch, onNavigate, notify }) {
  const decks = org.decks.items;
  const matches = org.matches.items;
  const legendOf = canonicalLegend;

  const moment = useMemo(() => deckOfTheMoment(decks, matches), [decks, matches]);
  const stats = useMemo(() => computeStats(matches, { legendOf }), [matches, legendOf]);
  const legends = useMemo(() => legendRecords(matches, legendOf, 5), [matches, legendOf]);
  const matchups = useMemo(() => matchupRecords(matches, legendOf, 5), [matches, legendOf]);
  const last = useMemo(() => form(matches, 10), [matches]);
  const [style, setStyle] = useState(() => readPlayStyle() || 'amis');
  const competition = style === 'compet';
  const [events, setEvents] = useState(() => ({ amis: readNextEvent(), compet: readNextEvent(undefined, 'compet') }));
  const ev = events[style];
  const bound = competition && ev?.deckId ? decks.find(d => d.id === ev.deckId && !d.deleted) : null;
  const deck = bound || moment;
  const prepared = ev?.deckId ? bound : null;
  const prepRef = React.useRef(null);
  const focusPrep = () => {
    prepRef.current?.focus({ preventScroll: true });
    prepRef.current?.scrollIntoView({ block: 'nearest' });
  };
  const [editing, setEditing] = useState(false);
  const [tips, setTips] = useState({});
  const monde = useMonde();
  React.useEffect(() => {
    const update = () => {
      setStyle(readPlayStyle() || 'amis');
      setEvents({ amis: readNextEvent(), compet: readNextEvent(undefined, 'compet') });
    };
    window.addEventListener('rf:play-style', update);
    window.addEventListener('storage', update);
    loadLegendTips().then(setTips);
    return () => { window.removeEventListener('rf:play-style', update); window.removeEventListener('storage', update); };
  }, []);
  const discovery = useMemo(() => {
    if (style !== 'amis') return null;
    const cards = getMatcher().cards.map(c => getMatcher().getCardData(c.id));
    const rows = galleryRows({ catalog: legendCatalog(cards), stats: legendStats(monde, getMatcher().getCardData.bind(getMatcher()), cards), tips, ownedLegends: decks.filter(d=>!d.deleted&&d.legendId).map(d=>championName(d.legendId)) });
    const recent = Date.now() - 30 * 864e5;
    const excluded = matches.filter(m => !m.deleted && (m.date || m.createdAt || 0) >= recent)
      .flatMap(m => [m.myLegendId, m.oppLegendId].filter(Boolean).map(championName));
    return discoverLegend(rows, { day: new Date().toISOString().slice(0,10), excluded });
  }, [style, monde, tips, decks, matches]);
  const { archive, match: historyMatch } = latestEvening(readSoirees(), matches);
  const cercle = useCercle(org);
  // Mes duels seulement, tels que les compte le Cercle (les matchs de mes amis entre eux n'en font pas partie)
  const rival = useMemo(() => rivalry(matchesOf(cercle.all, ME_ID)
    .map(m => ({ result: m.result, oppName: cercle.byId.get(m.opp)?.name, oppLegendId: m.oppLegend })), canonicalLegend), [cercle.all, cercle.byId]);
  const [chronicle, setChronicle] = useState(null);
  const historyTrigger = React.useRef(null);
  const showTournament = tournamentCardVisible(style, ev);
  const inRound = tournoiRunning();

  // Deck affiché sur l'écran d'ouverture (PLAN-mobile-univers.md § 4.2)
  const [pin, setPin] = useState(() => readPinnedDeck());
  const [layout, setLayout] = useState(readQgLayout);

  const deckRec = deck ? stats.byDeck.find(r => r.key === deck.id) : null;
  const wins = deckRec?.win || 0;
  const losses = deckRec?.loss || 0;
  const draws = deckRec?.draw || 0;
  const n = deckRec?.n || 0;
  const wr = deckRec?.winrate;
  const validation = deck ? validateDeck(deck) : null;
  const legal = validation ? validation.ok : true;
  const titleView = deck ? deckTitleOf(deck) : null;
  const missing = useMemo(() => deck && copies ? deckOwnership(deck, copies, org.loans.items).missing : null, [deck, copies, org.loans.items]);

  // Le prochain adversaire : la Légende du dernier duel joué
  const lastDuel = useMemo(() => {
    const duels = matches.filter(m => !m.deleted && (!m.mode || m.mode === '1v1') && m.oppLegendId)
      .sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0));
    return duels[0] || null;
  }, [matches]);

  const tipsButton = lastDuel && (
    <button type="button" className="a-btn ghost" style={{ alignSelf: 'flex-start', padding: '8px 14px', fontSize: 12 }}
      onClick={() => openLegendTips(lastDuel.oppLegendId, { deckId: deck?.id })}>
      {t('meta.conseils_contre', { name: championName(lastDuel.oppLegendId) })}
    </button>
  );

  const [, refreshClock] = useState(0);
  const clock = Boolean(ev?.dateIso && !countdown(ev.dateIso).past);
  const onExpire = React.useCallback(() => refreshClock(tick => tick+1), []);

  // Fond des tuiles « Avec mes cartes » et « Dernière soirée » : mes autres decks, sinon celui du moment
  const mine = [...new Set(decks.filter(d => !d.deleted && d.legendId).map(d => d.legendId))].sort((a, b) => Number(a === deck?.legendId) - Number(b === deck?.legendId));
  const tileArt = [mine[0], mine[1] || mine[0]];

  const historyPanel = style === 'amis' && <section className="a-card casual-history qg-arttile">
    {tileArt[1] && <LegendArt id={tileArt[1]} />}
    <h3>{t('matchs.derniere_soiree')}</h3>
    {archive ? <>
      <b>{archive.name}</b><time>{new Date(archive.date).toLocaleDateString(locale())}</time>
      <p className="a-where">{t('matchs.retrouve_cette_soiree_dans_la_chronique')}</p>
      <button ref={historyTrigger} className="a-btn ghost" onClick={() => {
        const found = readSoirees().find(s => s.id === archive.id);
        if (found) setChronicle(found);
        else notify?.(t('matchs.cette_soiree_n_est_plus_disponible'), 'info');
      }}>{t('matchs.ouvrir_la_chronique')}</button>
    </> : historyMatch ? <><b>{historyMatch.eventName}</b>
      <button className="a-btn ghost" onClick={() => openHistory(requestOpen)}>{t('matchs.ouvrir_l_historique_des_matchs')}</button></> : <p className="a-where">{t('matchs.les_soirees_terminees_apparaitront_ici')}</p>}
  </section>;
  const chronicleSheet = chronicle && <ChroniqueSheet cercle={cercle} source={{ soiree: chronicle }} notify={notify} onClose={() => {setChronicle(null); requestAnimationFrame(() => historyTrigger.current?.focus());}} />;
  const editDeck = () => { if (deck) requestOpen({ kind: 'deck', id: deck.id }); onNavigate?.('decks'); };
  const goDecks = (kind) => { requestOpen({ kind }); onNavigate?.('decks'); };
  const eventDialog = editing && <EventDialog key={style} competition={competition} ev={ev} decks={decks} selected={deck}
    onClose={() => setEditing(false)} onSave={v => {
      if (!writeNextEvent(v, undefined, style)) return notify?.(t('tournois.enregistrement_impossible'), 'error');
      setEvents(prev => ({ ...prev, [style]: v }));
      setEditing(false);
    }} />;
  const prep = competition && ev && <div id="qg-preparation" ref={prepRef} tabIndex={-1}>
    <TournamentPrep event={ev} deck={prepared} org={org} copies={copies}
      onEdit={prepared || !decks.length ? editDeck : () => setEditing(true)}
      onEvent={() => setEditing(true)} onPdf={prepared ? () => onPdf(prepared) : null} />
    {matches.some(m => !m.deleted) && <PerformanceInsights matches={matches} compact onRecord={onRecordMatch} />}
  </div>;

  if (!deck) {
    const steps = [
      { title: t('matchs.ton_deck'), text: t('matchs.compose_un_deck_pour_suivre_ses'), label: t('matchs.creer_un_deck'), run: () => onCreateDeck() },
      { title: t('matchs.tes_parties'), text: t('matchs.note_qui_a_gagne_ton_bilan'), label: t('matchs.enregistrer_un_match'), run: onRecordMatch },
    ];
    if (style === 'compet') steps.unshift({ title: t('matchs.ta_liste'), text: t('matchs.colle_une_liste_existante'), label: t('matchs.importer_une_liste'), run: () => goDecks('deckImport') });
    if (style === 'amis') {
      steps.unshift({ title: t('matchs.ta_partie'), text: t('matchs.lance_le_compteur_avec_ou_sans'), label: t('decks.jouer_maintenant'), run: () => onLaunch(null) });
      steps.push({ title: t('matchs.ta_soiree'), text: t('matchs.choisis_la_date_et_le_lieu'), label: ev ? t('tournois.modifier_la_soiree') : t('tournois.prevoir_une_soiree'), run: () => setEditing(true) });
      if (discovery) steps.push({ title: t('matchs.une_legende'), text: discovery.name, label: t('matchs.decouvrir_une_legende'), run: () => openLegendTips(discovery.card.id) });
    }
    return (
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="a-main qg-vide">
          <section className="a-card qg-empty">
            <span className="a-tag">{navLabelNow('qg')}</span>
            <h2>{t('matchs.bienvenue_dans_l_arene')}</h2>
            <p>{style === 'amis' ? t('matchs.prepare_une_soiree_entre_amis_decouvre') : t('matchs.cree_ton_premier_deck_pour_preparer')}</p>
            {style === 'amis' && ev && <p><b>{ev.name}</b> · {ev.dateIso && new Date(ev.dateIso).toLocaleDateString(locale())}</p>}
            <div className="qg-actions">
              {steps.map((st, i) => (
                <div key={st.title} className="qg-action">
                  <b>{st.title}</b>
                  <p>{st.text}</p>
                  <button type="button" className={`a-btn${i ? ' ghost' : ''}`} onClick={st.run}>{st.label}</button>
                </div>
              ))}
            </div>
            {style === 'amis' && <PlayerGuide onNavigate={onNavigate} />}
          </section>
          {historyPanel}
          {style === 'amis' && <EveningChallenge org={org} copies={copies} onLaunch={onLaunch} />}
          {prep}
          <MomentsCard />
          <BoosterCard />
        <DidYouKnow decks={decks} onNavigate={onNavigate} />
          <LastBackup className="qg-backup" />
        </div>
        {chronicleSheet}
        {eventDialog}
      </div>
    );
  }

  const pdfButton = <button type="button" className="a-btn ghost" onClick={() => onPdf(deck)}>{t('matchs.feuille_pdf')}</button>;
  const pinButton = <button type="button" className={`a-btn ghost a-pin${pin === deck.id ? ' on' : ''}`} aria-pressed={pin === deck.id}
    onClick={() => { const next = pin === deck.id ? null : deck.id; writePinnedDeck(next); setPin(next); }}>
    {pin === deck.id ? `✓ ${t('matchs.affiche_a_l_ouverture')}` : `📌 ${t('matchs.afficher_a_l_ouverture')}`}
  </button>;
  const recommendation = competition && !legal ? 'fix' : nextStep({ competition, planned: clock, missing, changed: bindingState(ev, deck) === 'changed', played: n > 0, party: clock });
  const actions = {
    fix: [t('matchs.completer_ce_deck'), editDeck],
    review: [t('tournois.liste_modifiee_revoir_la_preparation'), focusPrep],
    prepare: [t('matchs.verifier_ma_preparation'), focusPrep],
    stock: [t('matchs.a_retrouver_pour_ce_deck_exemplaire', { n: missing }), editDeck],
    practice: [t('matchs.enregistrer_mon_premier_essai'), () => onLaunch(deck)],
    party: [t('tournois.modifier_la_soiree'), () => setEditing(true)],
    plan: [t('tournois.planifier_un_tournoi'), () => setEditing(true)],
    explore: [t('matchs.voir_ce_que_je_peux_jouer'), () => goDecks('buildable')],
  };
  const hero = <QGDeckHero deck={deck} artOf={artOf} bound={bound} titleView={titleView} shortName={shortName}
    legal={legal} style={style} validation={validation} editDeck={editDeck} stats={{ n, wins, losses, draws, wr }}
    recommendation={recommendation} suggestion={actions[recommendation]} onLaunch={onLaunch} onNavigate={onNavigate} pdfButton={pdfButton} pinButton={pinButton}
    clock={clock} focusPrep={competition ? () => requestOpen({ kind: 'page', id: 'compet', prep: true }) : focusPrep} onEditEvent={() => setEditing(true)}
    eventDays={clock ? countdown(ev.dateIso).d : null} eventName={clock ? ev.name : null} />;
  const hasMatches = matches.some(m => !m.deleted);
  const evening = <QGUpcomingEvent onExpire={onExpire} clock={clock} competition={competition} ev={ev} deck={deck}
    lastDuel={lastDuel} artOf={artOf} shortName={shortName} onEdit={() => setEditing(true)}
    tipsButton={tipsButton} prep={prep} org={org} copies={copies} onLaunch={onLaunch} />;
  const tournament = <>
        {showTournament && (style === 'amis' || hasMatches || clock) && <section className="a-card casual-tournament"><h3>{style==='amis'?t('matchs.mon_tournoi_du_mois'):t('matchs.mon_tournoi')} {ev?.name && <span>{ev.name}</span>}</h3>{inRound
          ? <button type="button" className="a-btn" onClick={() => onNavigate?.('tournois')}>{t('matchs.ouvrir_ma_ronde')}</button>
          : <button type="button" className="a-btn ghost" onClick={() => (competition ? requestOpen({ kind: 'page', id: 'compet', prep: true }) : onNavigate?.('tournois'))}>{competition ? t('nav.preparer_un_tournoi') : t('tournois.organiser_un_tournoi')}</button>}<DeckRanking org={org} bare initial={competition ? 'world' : 'circle'} /></section>}
  </>;
  const discoveryCard = discovery
    ? <button type="button" className="qg-disc" onClick={() => openLegendTips(discovery.card.id)}>
      <LegendArt id={discovery.card.id} />
      <span className="qg-disc-tag">{t('matchs.une_legende_a_decouvrir')}</span>
      <b>{discovery.name}</b>
      <small>{[discovery.style?.style, discovery.style?.difficulty && `${t('meta.difficulte')} ${discovery.style.difficulty}/3`,
        discovery.stat?.n && `${discovery.stat.n} ${discovery.stat.n > 1 ? t('matchs.listes_publiees') : t('matchs.liste_publiee')}`].filter(Boolean).join(' · ')}</small>
    </button>
    : <section className="a-card"><h3>{t('matchs.une_legende_a_decouvrir')}</h3>
      <button type="button" className="a-btn ghost" onClick={() => onNavigate?.('legendes')}>{t('codex.explorer_les_legendes')}</button></section>;
  const rivalryCard = rival && <DuelPoster compact tag={t('matchs.duels_avec', { name: rival.name })}
    me={{ id: deck.legendId, name: t('cercle.toi'), sub: championName(deck.legendId) }}
    opp={{ id: rival.legendId, name: rival.name, sub: rival.legendId ? championName(rival.legendId) : '' }}
    win={rival.win} loss={rival.loss} draw={rival.draw}>
    {rival.legendId && <button type="button" className="a-btn ghost" onClick={() => openLegendTips(rival.legendId)}>{t('meta.conseils_contre', { name: championName(rival.legendId) })}</button>}
  </DuelPoster>;
  const myCards = <section className="a-card casual-mycards qg-arttile">{tileArt[0] && <LegendArt id={tileArt[0]} />}<h3>{t('matchs.avec_mes_cartes')}</h3>
    <p className="a-where">{t('matchs.vois_quelles_listes_publiees_tu_peux')}</p>
    <button type="button" className="a-btn ghost" onClick={() => goDecks('buildable')}>{t('matchs.voir_ce_que_je_peux_jouer')}</button>
    <PlayerGuide onNavigate={onNavigate} />
  </section>;
  const legendsCard = style !== 'amis' && legends.length > 0 && <section className="a-card">
          <h3>{t('matchs.mes_legendes')} <span>{t('matchs.top_5')}</span></h3>
          {legends.length === 0 && <p className="a-where">{t('matchs.aucun_match_enregistre_pour_l_instant')}</p>}
          {legends.map((r, k) => (
            <div className="a-rk" key={r.key}>
              <b>{k + 1}</b>
              <span className="pic" style={artVars(r.key)} aria-hidden="true" />
              <span className="nm">{nameOf(r.key)}</span>
              <span className="a-bar" aria-hidden="true"><i style={{ width: `${Math.round((r.winrate ?? 0) * 100)}%` }} /></span>
              <span className="e">{r.winrate == null ? '—' : `${Math.round(r.winrate * 100)}%`} · {r.n} {t('meta.matchs_2')}</span>
            </div>
          ))}
        </section>;
  const matchupsCard = style !== 'amis' && matchups.length > 0 && <section className="a-card">
          <h3>{t('meta.matchups')} <span>{t('matchs.top_5')}</span></h3>
          {matchups.length === 0 && <p className="a-where">{t('matchs.aucun_duel_enregistre_pour_l_instant')}</p>}
          {matchups.map((r, k) => (
            <div className="a-rk" key={r.key}>
              <b>{k + 1}</b>
              <span className="pic" style={artVars(r.key)} aria-hidden="true" />
              <span className="nm">{nameOf(r.key)}</span>
              <span className="a-bar" aria-hidden="true"><i style={{ width: `${Math.round((r.winrate ?? 0) * 100)}%` }} /></span>
              <span className="e">{r.win}-{r.loss}</span>
            </div>
          ))}
        </section>;
  const formCard = style !== 'amis' && last.length > 0 && <section className="a-card">
          <h3>{t('matchs.forme')} <span>{t('matchs.10_derniers')}</span></h3>
          {last.length === 0 ? (
            <p className="a-where">{t('matchs.aucune_partie_pour_l_instant')}</p>
          ) : (
            <>
              <div className="a-form" aria-hidden="true">
                {last.map((r, i) => <i key={i} className={r} />)}
              </div>
              <div className="a-formlab">
                <span>{last.filter(r => r === 'w').length} V</span>
                <span>{last.filter(r => r === 'l').length} D{last.some(r => r === 'd') ? ` · ${last.filter(r => r === 'd').length} N` : ''}</span>
              </div>
            </>
          )}
        </section>;
  const history = (archive || historyMatch) && historyPanel;
  const blockOrder = qgBlocks(style, layout);
  const customize = <QgCustomize style={style} layout={layout} onChange={setLayout} labels={{ discovery: t('matchs.une_legende_a_decouvrir_2'), mycards: t('matchs.avec_mes_cartes'), history: t('matchs.historique'), rival: t('matchs.rivalite'), legends: t('matchs.mes_legendes_2'), matchups: t('matchs.matchups'), form: t('matchs.forme_2') }} />;

  const blocks = style === 'amis'
    ? { discovery: discoveryCard, mycards: myCards, history, rival: rivalryCard }
    : { legends: legendsCard, matchups: matchupsCard, form: formCard };
  return (
    <div className="flex-1 min-h-0 overflow-hidden">
      <div className="a-main qg-home">
        {style === 'amis' && <TonightPanel org={org} copies={copies} onLaunch={onLaunch} />}
        <div className="qg-stage">
          <div className="qg-col">{hero}<QGMatchFeed matches={matches} decks={decks} /></div>
          <div className="qg-col">{clock && evening}<MomentsCard /><BoosterCard />{!clock && evening}</div>
        </div>
        <div className="qg-tiles">
          {blockOrder.visible.map(id => <React.Fragment key={id}>{blocks[id]}</React.Fragment>)}
          {tournament}
        </div>
        {style === 'amis' && <StarterPicker org={org} collection={collection} notify={notify} />}
        <DidYouKnow decks={decks} onNavigate={onNavigate} />
        <footer className="qg-foot">{customize}<LastBackup className="qg-backup" /></footer>
      </div>

      {chronicleSheet}
      {eventDialog}
    </div>
  );
}
