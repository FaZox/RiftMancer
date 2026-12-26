import SessionReview from './SessionReview.jsx';
import { MATCH_TAGS, toggleTag, tagLabel } from '../../lib/matchTags.js';
import EmptyState from '../common/EmptyState.jsx';
import React, { useMemo, useState } from 'react';
import { takeMatchTabIntent, takeMatchDeckIntent } from '../../lib/featureTips.js';
import { Timer, Download, Pencil, Trash2, X, Plus } from 'lucide-react';
import { allCards } from '../../lib/catalog.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { filterHistory, computeStats, matchesToCsv, matchResult, RESULT_LABEL, SMALL_SAMPLE } from '../../lib/matchStats.js';
import { saveTextFile } from '../../lib/saveText.js';
import { legendReferences, canonicalLegendId } from '../../lib/legends.js';
import VersusScreen from '../jeux/VersusScreen.jsx';
import { LegendArt } from '../jeux/DuelPoster.jsx';
import LegendPicker from './LegendPicker.jsx';
import ScoreCounter from './ScoreCounter.jsx';
import { offerUndo } from '../../lib/undo.js';
import usePlayedMatch from './usePlayedMatch.js';
import PerformanceInsights from './PerformanceInsights.jsx';
import { MODES } from '../../lib/scoreGame.js';
import { t, locale } from '../../lib/i18n.js';
import ModalFrame from '../common/ModalFrame.jsx';
import VirtualList from '../common/VirtualList.jsx';

const PREF_KEY = 'rb.match.quick';
function readPrefs() {
  try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; }
}
function writePrefs(p) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}

/** Reference card of every Legend (alternate arts merged, legends.js). */
let refsCache = { cards: null, refs: null };
function legendRefs() {
  const cards = allCards();
  if (refsCache.cards !== cards) refsCache = { cards, refs: legendReferences(cards.filter(c => c.type === 'legend')) };
  return refsCache.refs;
}

/** Any print of a Legend → the reference print (the one in the menus and the stats). */
export function canonicalLegend(id) {
  return canonicalLegendId(id, (x) => getMatcher().getCardData(x), legendRefs());
}

/** Legends of the catalog, one per Legend (alternate arts merged), sorted by French name. */
export function useLegends() {
  // le téléphone appelle ce hook avant la fin du chargement du catalogue : suivre ses cartes
  const cards = allCards();
  return useMemo(() => (cards.length ? [...legendRefs().values()] : [])
    .sort((a, b) => getLocalizedName(a, displayLanguage()).localeCompare(getLocalizedName(b, displayLanguage()), 'fr')), [cards]);
}

export const legendName = (id) => {
  const c = id ? getMatcher().getCardData(id) : null;
  return c ? getLocalizedName(c, displayLanguage()) : '—';
};

const RESULT_STYLE = {
  win: 'bg-[#7fd6a4]/15 text-[#7fd6a4] border-[#7fd6a4]/50',
  loss: 'bg-[#ff8a80]/15 text-[#ff8a80] border-[#ff8a80]/50',
  draw: 'bg-rift-700 text-rift-200 border-rift-500',
};
/** L'adversaire d'un match : son nom, sa Légende, ou les deux. */
const oppOf = (m) => [m.oppName, m.oppLegendId ? legendName(m.oppLegendId) : null].filter(Boolean).join(' · ') || t('matchs.adversaire_inconnu');

const pct = (r) => (r?.winrate == null ? '—' : `${Math.round(r.winrate * 100)} %`);

export function LegendSelect({ value, onChange, legends, placeholder = t('matchs.legende'), className = '', disabled = false, label }) {
  // An alternate art (e.g. the deck's Legend) shows as its Legend.
  return (
    <select value={value ? canonicalLegend(value) : ''} onChange={(e) => onChange(e.target.value || null)} disabled={disabled} aria-label={label}
      className={`input-field ${className}`}>
      <option value="">{placeholder}</option>
      {legends.map(l => <option key={l.id} value={l.id}>{getLocalizedName(l, displayLanguage())}</option>)}
    </select>
  );
}

/**
 * « Matchs »: quick entry after a game (≤ 3 taps), history, statistics
 * (win rate per deck / Legend, matchups, first / second, events), CSV,
 * and the score counter. Same component on the phone and the PC.
 */
export default function MatchesView({ org, showNotification = () => {}, counterButton = true, tab: tabProp, onTabChange, hideTabs = false }) {
  const { matches, decks } = org;
  const { save: saveMatch, busy } = usePlayedMatch(decks, matches.saveConfirmed);
  const legends = useLegends();
  const [tabState, setTabState] = useState(() => takeMatchTabIntent() || 'play');
  const tab = tabProp || tabState;
  const [statsDeck, setStatsDeck] = useState(() => takeMatchDeckIntent() || ''); // « Match-ups » d'un deck
  const setTab = (t) => { setTabState(t); if (onTabChange) onTabChange(t); };
  const [editing, setEditing] = useState(null);
  const [lastSaved, setLastSaved] = useState(null); // observation facultative après la saisie rapide
  const [counter, setCounter] = useState(false);
  const [picking, setPicking] = useState(null);
  const [prefs, setPrefs] = useState(readPrefs);
  const setPref = (patch) => { const p = { ...prefs, ...patch }; setPrefs(p); writePrefs(p); };

  const deckList = decks.items;
  const deckOf = (id) => decks.byId.get(id);
  const [filters, setFilters] = useState({});
  const fieldFor = key => ({ value: filters[key] || '', onChange: e => setFilters({ ...filters, [key]: e.target.value }) });
  const sorted = useMemo(() => [...matches.items].sort((a, b) => (b.date || b.createdAt) - (a.date || a.createdAt)), [matches.items]);
  const lastDeckId = sorted.find(m => m.deckId && decks.byId.get(m.deckId))?.deckId;
  const deck = deckOf(prefs.deckId === undefined ? lastDeckId : prefs.deckId) || null;
  const myLegendId = deck?.legendId || prefs.myLegendId || null;
  const history = filterHistory(sorted, filters, legendName);
  const frequentOpp = useMemo(() => {
    const n = new Map();
    sorted.forEach(m => { if (m.oppLegendId) { const c = canonicalLegend(m.oppLegendId); n.set(c, (n.get(c) || 0) + 1); } });
    return [...n.entries()].sort((x, y) => y[1] - x[1]).map(e => e[0]);
  }, [sorted]);
  const stats = useMemo(() => computeStats(statsDeck ? matches.items.filter(m => m.deckId === statsDeck) : matches.items, { legendOf: canonicalLegend }), [matches.items, statsDeck]);

  const quickSave = async (result) => {
    const saved = await saveMatch({
      date: Date.now(), deckId: deck?.id || null, myLegendId, oppLegendId: prefs.oppLegendId || null,
      ...(prefs.oppName?.trim() ? { oppName: prefs.oppName.trim() } : {}),
      wentFirst: prefs.wentFirst ?? null, result, format: 'bo1', games: [],
      eventName: prefs.eventName || null, ...(prefs.notes ? { notes: prefs.notes } : {}), eventId: prefs.eventName ? `ev:${prefs.eventName}:${new Date().toISOString().slice(0, 10)}` : null,
    }, { onSaved: (record) => setLastSaved(record?.id ? record.id : null) });
    if (saved && prefs.notes) setPref({ notes: '' });
    if (saved) showNotification(t('matchs.enregistree', { v0: RESULT_LABEL[result] }), 'success');
  };

  const exportCsv = async () => {
    const csv = matchesToCsv(matches.items, { cardName: legendName, deckName: (id) => deckOf(id)?.name || '' });
    try {
      const where = await saveTextFile(`riftbound-matchs-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv');
      showNotification(t('matchs.exporte', { where }), 'success');
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  return (
    <>
    <div className="play-tool matches-view space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {!hideTabs && <div role="tablist" className="play-tabs">
          {[['play', t('matchs.saisie')], ['history', t('matchs.historique_2', { length: matches.items.length })], ['stats', t('nav.statistiques')]].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="chip px-3 h-10 text-sm">{label}</button>
          ))}
        </div>}
        <span className="flex-1" />
        {counterButton && <button onClick={() => setCounter(true)} className="btn-primary text-sm h-10 px-3"><Timer className="w-4 h-4" /> {t('matchs.compteur_de_points')}</button>}
        <button onClick={exportCsv} disabled={!matches.items.length} className="btn-ghost text-sm h-10 px-3"><Download className="w-4 h-4" /> {t('scanner.csv')}</button>
      </div>

      {tab === 'play' && (
        <section className="panel p-4 space-y-3 lg:max-w-[760px] mt-play">
          <h2 className="sr-only">{t('matchs.partie_terminee')}</h2>
          <VersusScreen myLegendId={myLegendId} oppLegendId={prefs.oppLegendId} myLegendName={myLegendId ? legendName(myLegendId) : ''} oppLegendName={prefs.oppLegendId ? legendName(prefs.oppLegendId) : ''}
            deckName={deck?.name} deckList={deckList} deckId={deck?.id} onDeck={(v) => setPref({ deckId: v })} onPickOpp={() => setPicking('opp')}
            onResult={quickSave} busy={busy} matches={sorted} eventName={prefs.eventName} onEdit={(m) => setEditing({ match: m, original: m })} />
          {picking && (
            <LegendPicker legends={legends} frequent={frequentOpp} value={picking === 'opp' ? canonicalLegend(prefs.oppLegendId || '') : canonicalLegend(prefs.myLegendId || '')}
              onPick={(id) => setPref(picking === 'opp' ? { oppLegendId: id } : { myLegendId: id })} onClose={() => setPicking(null)} />
          )}
          <p className="text-[12px] text-rift-500">{t('matchs.un_appui_sur_le_resultat_enregistre')}</p>
          <details className="mt-more">
            <summary>{t('matchs.plus_de_details_evenement_qui_a')}</summary>
            <div className="mt-more-body">
              {!deck && (
                <label className="text-xs text-rift-400 space-y-1">
                  <span>{t('matchs.ma_legende')}</span>
                  <button type="button" className="a-btn" onClick={() => setPicking('me')}>{prefs.myLegendId ? legendName(prefs.myLegendId) : t('matchs.choisir_sa_legende')}</button>
                </label>
              )}
              <label className="text-xs text-rift-400 space-y-1">
                <span>{t('matchs.nom_de_l_adversaire_pour_le_cercle')}</span>
                <input value={prefs.oppName || ''} maxLength={40} onChange={(e) => setPref({ oppName: e.target.value })} placeholder={t('matchs.nom_facultatif')} list="mt-people" className="input-field" />
                <datalist id="mt-people">{(org.people?.items || []).filter(p => !p.deleted).map(p => <option key={p.id} value={p.name} />)}</datalist>
              </label>
              <label className="text-xs text-rift-400 space-y-1">
                <span>{t('matchs.evenement_facultatif')}</span>
                <input value={prefs.eventName || ''} onChange={(e) => setPref({ eventName: e.target.value })} placeholder={t('matchs.tournoi_soiree_en_boutique')}
                  className="input-field" />
              </label>
              <div className="flex items-center gap-2 text-sm text-rift-200">
                <span>{t('matchs.j_ai_commence')}</span>
                {[[true, t('matchs.oui')], [false, t('matchs.non')], [null, '?']].map(([v, l]) => (
                  <button key={String(v)} onClick={() => setPref({ wentFirst: v })} aria-pressed={(prefs.wentFirst ?? null) === v} className="chip px-3 h-9 text-sm">{l}</button>
                ))}
              </div>
              <label className="text-xs text-rift-400 space-y-1">
                <span>{t('collection.notes')}</span>
                <textarea rows={2} value={prefs.notes || ''} onChange={(e) => setPref({ notes: e.target.value })}
                  className="input-field" />
              </label>
            </div>
          </details>
          {lastSaved && matches.items.some(m => m.id === lastSaved) && <SessionReview matches={matches.items} nameOf={legendName} />}
          {lastSaved && matches.items.some(m => m.id === lastSaved) && (
            <button type="button" className="btn-ghost min-h-[44px] text-sm" onClick={() => { setEditing({ match: matches.items.find(m => m.id === lastSaved), original: matches.items.find(m => m.id === lastSaved) }); setLastSaved(null); }}>{t('matchs.ajouter_une_observation')}</button>
          )}
        </section>
      )}

      {tab === 'history' && <SessionReview matches={matches.items} nameOf={legendName} />}
      {tab === 'history' && (
        <section className="space-y-1.5">
          <button onClick={() => setEditing({ match: { date: Date.now(), format: 'bo1', games: [], deckId: deck?.id || null, myLegendId } })} className="btn-secondary text-sm h-10 px-3"><Plus className="w-4 h-4" /> {t('matchs.ajouter_un_match')}</button>
          {sorted.length === 0 && <EmptyState icon={Timer} title={t('matchs.aucun_match_enregistre')} hint={t('matchs.chaque_match_que_tu_notes_nourrit')} actionLabel={t('matchs.ajouter_un_match')} onAction={() => setEditing({ match: { date: Date.now(), format: 'bo1', games: [], deckId: deck?.id || null, myLegendId } })} />}
          {!!sorted.length && <div className="rm-controls">
            <input type="search" className="input-field" placeholder={t('matchs.adversaire_ou_legende')} aria-label={t('matchs.adversaire_ou_legende')} {...fieldFor('opponent')} />
            <select className="input-field" aria-label={t('matchs.deck_2')} {...fieldFor('deck')}>
              <option value="">{t('collection.tous_mes_decks')}</option>
              {deckList.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select className="input-field" aria-label={t('matchs.resultat')} {...fieldFor('result')}>
              <option value="">{t('matchs.tous_les_resultats')}</option>
              {Object.entries(RESULT_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
            <select className="input-field" aria-label={t('collection.periode')} {...fieldFor('days')}>
              <option value="">{t('matchs.toutes_les_periodes')}</option>
              {[7, 30, 90].map(n => <option key={n} value={n}>{t('matchs.derniers_jours', { n })}</option>)}
            </select>
            <button onClick={() => setFilters({})}>{t('decks.retirer_les_filtres')}</button>
            <span role="status">{history.length ? `${history.length} / ${sorted.length}` : t('matchs.aucun_match_trouve')}</span>
          </div>}
          <VirtualList items={history} itemKey={m => m.id} estimate={68} gap={6} renderItem={m => {
            const r = matchResult(m);
            return (
              <div className="flex items-center gap-2 px-3 py-2 bg-rift-800/50 border border-rift-600/40">
                <span className={`w-20 text-center text-xs font-bold border py-1 ${RESULT_STYLE[r]}`}>{RESULT_LABEL[r]}</span>
                <LegendArt id={m.myLegendId} name={m.myLegendId ? legendName(m.myLegendId) : t('meta.moi')} className="mh-art" />
                {m.mode !== 'ffa' && <LegendArt id={m.oppLegendId} name={oppOf(m)} className="mh-art" />}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm text-rift-100 truncate">
                    {m.mode === 'ffa'
                      ? <>{legendName(m.myLegendId)} <span className="text-rift-500">{t('matchs.chacun_pour_soi_a')} {m.players || '?'}</span></>
                      : <>{m.myLegendId ? legendName(m.myLegendId) : t('meta.moi')} <span className="text-rift-500">{t('commun.contre')}</span> {oppOf(m)}{m.mode === '2v2' && <span className="text-rift-400"> · 2v2</span>}</>}
                    {m.format === 'bo3' && <span className="text-rift-400"> {t('matchs.bo3')} {(m.games || []).filter(g => g.result === 'win').length}-{(m.games || []).filter(g => g.result === 'loss').length}</span>}
                  </span>
                  <span className="block text-[12px] text-rift-400 truncate">
                    {new Date(m.date || m.createdAt).toLocaleDateString(locale())}
                    {m.deckId && deckOf(m.deckId) ? ` · ${deckOf(m.deckId).name}` : ''}
                    {m.eventName ? ` · ${m.eventName}${m.round ? ` · ${t('matchs.ronde')} ${m.round}` : ''}` : ''}
                    {m.wentFirst === true ? ` · ${t('decks.en_premier')}` : m.wentFirst === false ? ` · ${t('decks.en_second')}` : ''}
                  </span>
                </span>
                <button onClick={() => setEditing({ match: m, original: m })} aria-label={t('collection.modifier')} className="p-2 text-rift-300 hover:text-gold-400"><Pencil className="w-4 h-4" /></button>
              </div>
            );
          }} />
        </section>
      )}

      {tab === 'stats' && <><SessionReview matches={matches.items} nameOf={legendName} /><PerformanceInsights matches={matches.items} decks={deckList} deckId={statsDeck} onDeckId={setStatsDeck} /><MatchStats stats={stats} deckOf={deckOf} /></>}

      {editing && (
        <MatchForm match={editing.match} original={editing.original} legends={legends} decks={deckList} busy={busy}
          onSave={async (m) => {
            if (await saveMatch(m, { original: editing.original, retrospective: true, selectedVersion: m.deckVersion })) setEditing(null);
          }}
          onDelete={editing.original && !busy ? () => { const m = editing.original; matches.remove(m.id); setEditing(null); offerUndo({ message: t('matchs.match_supprime'), run: () => matches.save(m) }); } : null}
          onClose={() => { if (!busy) setEditing(null); }} />
      )}
    </div>
      {counter && (
        <ScoreCounter deckStore={decks} matches={matches.items} legends={legends} defaultDeckId={deck?.id || null} defaultMyLegendId={myLegendId}
          defaultOppLegendId={prefs.oppLegendId || null}
          onSave={async (m) => { await matches.saveConfirmed({ ...m, eventName: prefs.eventName || null }); showNotification(t('commun.match_enregistre'), 'success'); }}
          onClose={() => setCounter(false)} />
      )}
    </>
  );
}

function RecordCell({ r }) {
  if (!r || !r.n) return <span className="text-rift-600">—</span>;
  return (
    <span className={r.small ? 'text-rift-500' : 'text-rift-100'} title={r.small ? t('matchs.moins_de_parties_peu_fiable', { SMALL_SAMPLE }) : undefined}>
      {pct(r)} · {r.n} {t('meta.matchs_2')} <span className="text-[12px] text-rift-500">({r.win}-{r.loss}{r.draw ? `-${r.draw}` : ''})</span>
    </span>
  );
}

function MatchStats({ stats, deckOf }) {
  const { overall, first, second, byDeck, byDeckVersion = [], byMode = [], byLegend, byOpponent, matrix, events } = stats;
  if (!overall.n) return <p className="text-sm text-rift-400">{t('matchs.enregistrez_des_matchs_pour_voir_vos')}</p>;
  const Kpi = ({ label, r }) => (
    <div className="panel p-3">
      <p className="text-[12px] uppercase tracking-wider text-rift-400">{label}</p>
      <p className={`text-2xl font-bold ${r.small ? 'text-rift-400' : 'text-gold-400'}`}>{pct(r)}</p>
      <p className="text-[12px] text-rift-400">{r.n} {t('matchs.partie')}{r.n > 1 ? 's' : ''} · {r.win} V / {r.loss} D{r.draw ? ` / ${r.draw} N` : ''}</p>
    </div>
  );
  const Table = ({ title, rows, label }) => (!rows.length ? null : (
    <div className="panel p-3 overflow-x-auto">
      <h3 className="text-sm font-semibold text-gold-400 mb-2">{title}</h3>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(r => (
            <tr key={r.key} className="border-t border-rift-700/60">
              <td className="py-1.5 pr-2 text-rift-200">{label(r.key)}</td>
              <td className="py-1.5 text-right whitespace-nowrap"><RecordCell r={r} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ));
  const legendCell = (id) => <span className="mh-lg"><LegendArt id={id} name={legendName(id)} className="mh-lg-art" />{legendName(id)}</span>;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 lg:max-w-[760px]">
        <Kpi label={t('matchs.victoires')} r={overall} />
        <Kpi label={t('decks.en_premier')} r={first} />
        <Kpi label={t('decks.en_second')} r={second} />
      </div>
      <p className="text-[12px] text-rift-500">{t('matchs.grise_moins_de')} {SMALL_SAMPLE} {t('matchs.parties_chiffre_peu_fiable_en_premier')}</p>
      <div className="grid gap-3 lg:grid-cols-3">
        <Table title={t('matchs.par_deck')} rows={byDeck} label={(id) => deckOf(id)?.name || t('matchs.deck_supprime')} />
        {byDeckVersion.length > 0 && <Table title={t('matchs.par_version_de_deck')} rows={byDeckVersion} label={(k) => { const [id, v] = String(k).split('|'); return `${deckOf(id)?.name || t('matchs.deck_supprime')} v${v}`; }} />}
        {byMode.length > 0 && <Table title={t('matchs.par_mode')} rows={byMode} label={(k) => MODES[k]?.label || k} />}
        <Table title={t('matchs.par_legende_jouee')} rows={byLegend} label={legendCell} />
        <Table title={t('matchs.contre_chaque_legende')} rows={byOpponent} label={legendCell} />
      </div>
      {matrix.rows.length > 0 && matrix.cols.length > 0 && (
        <div className="panel p-3 overflow-x-auto">
          <h3 className="text-sm font-semibold text-gold-400 mb-2">{t('matchs.matchups_ma_legende_legende_adverse')}</h3>
          <table className="text-xs">
            <thead>
              <tr>
                <th />
                {matrix.cols.map(c => <th key={c} className="px-2 py-1 text-rift-300 font-medium text-left max-w-[120px] truncate">{legendName(c)}</th>)}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map(r => (
                <tr key={r} className="border-t border-rift-700/60">
                  <th className="pr-3 py-1 text-left text-rift-200 font-medium whitespace-nowrap">{legendCell(r)}</th>
                  {matrix.cols.map(c => <td key={c} className="px-2 py-1 whitespace-nowrap"><RecordCell r={matrix.cell(r, c)} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {events.length > 0 && (
        <div className="panel p-3 space-y-2">
          <h3 className="text-sm font-semibold text-gold-400">{t('matchs.evenements')}</h3>
          {events.map(e => (
            <div key={e.key} className="text-sm">
              <p className="text-rift-100">{e.name} <span className="text-rift-400">· {new Date(e.date).toLocaleDateString(locale())} · {e.win}-{e.loss}{e.draw ? `-${e.draw}` : ''}</span></p>
              <p className="text-[12px] text-rift-400">
                {e.matches.map((m, i) => `${m.round ? `R${m.round}` : `#${i + 1}`} ${RESULT_LABEL[matchResult(m)]} ${t('commun.contre')} ${oppOf(m)}`).join(' · ')}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Full form: Bo1 / Bo3 with games, event, round, opponent, notes. */
function MatchForm({ match, original, legends, decks, busy, onSave, onDelete, onClose }) {
  const [m, setM] = useState({ games: [], format: 'bo1', ...match });
  const set = (patch) => setM(x => ({ ...x, ...patch }));
  const games = m.games || [];
  const versions = decks.find(d => d.id === m.deckId)?.versions ?? [];
  const setGame = (i, patch) => set({ games: games.map((g, k) => (k === i ? { ...g, ...patch } : g)) });
  const field = 'input-field';
  // Le résultat se choisit : rien n'est enregistré « victoire » par défaut
  const ready = m.format === 'bo3' && games.length ? games.every(g => g.result) : !!m.result;
  const save = () => {
    const out = { ...m };
    if (out.format === 'bo3' && games.length) delete out.result;
    if (out.format === 'bo3' && games.length) out.result = matchResult({ games });
    if (!ready) return;
    const deck = decks.find(d => d.id === out.deckId);
    if (deck?.legendId && !out.myLegendId) out.myLegendId = deck.legendId;
    onSave(out);
  };
  return (
    <ModalFrame onClose={onClose} label={match.id ? t('matchs.modifier_le_match') : t('matchs.nouveau_match')} className="z-[70] flex items-end sm:items-center justify-center" backdropClassName="bg-black/70"
      panelClassName="play-tool match-form w-full sm:max-w-[560px] max-h-[92vh] overflow-y-auto bg-rift-900 border border-gold-500/30 p-4 space-y-3">
        <div className="flex items-center">
          <h2 className="font-display text-lg font-bold text-gold-400 flex-1">{match.id ? t('matchs.modifier_le_match') : t('matchs.nouveau_match')}</h2>
          <button onClick={onClose} aria-label={t('collection.fermer')} className="p-2 text-rift-300"><X className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs text-rift-400">
          <label className="space-y-1"><span>{t('decks.date')}</span>
            <input type="date" className={field} value={new Date(m.date || Date.now()).toISOString().slice(0, 10)}
              onChange={(e) => set({ date: new Date(`${e.target.value}T12:00:00`).getTime() })} /></label>
          <label className="space-y-1"><span>{t('matchs.deck_2')}</span>
            <select className={field} value={m.deckId || ''} onChange={(e) => {
              const d = decks.find(x => x.id === e.target.value);
              set({ deckId: d?.id || null, deckVersion: undefined, myLegendId: d?.legendId || m.myLegendId });
            }}>
              <option value="">{t('matchs.sans_deck')}</option>
              {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></label>
          {original?.deckId !== m.deckId && versions.length > 0 && (
            <label className="space-y-1"><span>{t('matchs.version_du_deck')}</span>
              <select className={field} value={m.deckVersion ?? ''} disabled={busy}
                onChange={(e) => set({ deckVersion: e.target.value ? Number(e.target.value) : undefined })}>
                <option value="">{t('matchs.version_inconnue')}</option>
                {versions.map(v => <option key={v.n} value={v.n}>{`V${v.n}${v.name ? ` · ${v.name}` : ''}`}</option>)}
              </select>
            </label>
          )}
          <label className="space-y-1"><span>{t('matchs.ma_legende')}</span><LegendSelect value={m.myLegendId} onChange={(v) => set({ myLegendId: v })} legends={legends} className="w-full" /></label>
          <label className="space-y-1"><span>{t('matchs.legende_adverse')}</span><LegendSelect value={m.oppLegendId} onChange={(v) => set({ oppLegendId: v })} legends={legends} className="w-full" /></label>
          <label className="space-y-1"><span>{t('matchs.adversaire_2')}</span><input className={field} value={m.oppName || ''} onChange={(e) => set({ oppName: e.target.value })} /></label>
          <label className="space-y-1"><span>{t('decks.evenement')}</span><input className={field} value={m.eventName || ''} onChange={(e) => set({ eventName: e.target.value, eventId: e.target.value ? (m.eventId || `ev:${e.target.value}:${new Date(m.date || Date.now()).toISOString().slice(0, 10)}`) : null })} /></label>
          <label className="space-y-1"><span>{t('matchs.ronde')}</span><input type="number" min="1" className={field} value={m.round || ''} onChange={(e) => set({ round: Number(e.target.value) || null })} /></label>
          <label className="space-y-1"><span>{t('tournois.format')}</span>
            <select className={field} value={m.format || 'bo1'} onChange={(e) => set({ format: e.target.value })}>
              <option value="bo1">{t('matchs.bo1_une_manche')}</option>
              <option value="bo3">{t('matchs.bo3_deux_manches_gagnantes')}</option>
            </select></label>
        </div>
        {m.format === 'bo3' ? (
          <div className="space-y-1.5">
            <p className="text-xs text-rift-400">{t('matchs.manches')}</p>
            {games.map((g, i) => (
              <div key={i} className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="w-16 text-rift-300">{t('matchs.manche')} {i + 1}</span>
                {['win', 'loss', 'draw'].map(r => <button key={r} onClick={() => setGame(i, { result: r })} aria-pressed={g.result === r} className="chip px-2 h-8">{RESULT_LABEL[r]}</button>)}
                <button onClick={() => setGame(i, { wentFirst: !g.wentFirst })} aria-pressed={!!g.wentFirst} className="chip px-2 h-8">{t('echanges.premier')}</button>
                <input type="number" min="0" placeholder={t('matchs.moi_court')} aria-label={t('matchs.moi_court')} value={g.myScore ?? ''} onChange={(e) => setGame(i, { myScore: Number(e.target.value) })} className="input-field mt-score" />
                <input type="number" min="0" placeholder={t('matchs.adv_court')} aria-label={t('matchs.adv_court')} value={g.oppScore ?? ''} onChange={(e) => setGame(i, { oppScore: Number(e.target.value) })} className="input-field mt-score" />
                <button onClick={() => set({ games: games.filter((_, k) => k !== i) })} aria-label={t('matchs.retirer_la_manche')} className="p-1 text-rift-400"><X className="w-4 h-4" /></button>
              </div>
            ))}
            {games.length < 3 && <button onClick={() => set({ games: [...games, { wentFirst: false }] })} className="btn-ghost text-xs h-8 px-2"><Plus className="w-3.5 h-3.5" /> {t('matchs.manche')}</button>}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            {['win', 'loss', 'draw'].map(r => <button key={r} onClick={() => set({ result: r })} aria-pressed={m.result === r} className="chip px-3 h-9">{RESULT_LABEL[r]}</button>)}
            <span className="w-3" />
            <span className="text-rift-300 text-xs">{t('matchs.j_ai_commence')}</span>
            {[[true, t('matchs.oui')], [false, t('matchs.non')]].map(([v, l]) => <button key={l} onClick={() => set({ wentFirst: v })} aria-pressed={m.wentFirst === v} className="chip px-2 h-9 text-xs">{l}</button>)}
          </div>
        )}
        <label className="block text-xs text-rift-400 space-y-1"><span>{t('collection.notes')}</span>
          <textarea rows={2} value={m.notes || ''} onChange={(e) => set({ notes: e.target.value })} className="input-field" /></label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('matchs.ce_qui_a_pese')}>
          {MATCH_TAGS.map(tag => <button key={tag} type="button" onClick={() => set({ tags: toggleTag(m.tags, tag) })} aria-pressed={!!m.tags?.includes(tag)} className="chip px-3 min-h-[44px] text-xs">{tagLabel(tag)}</button>)}
        </div>
        {!ready && <p className="text-xs text-rift-400" role="status">{t('matchs.choisis_le_resultat_pour_enregistrer')}</p>}
        <div className="flex gap-2">
          {onDelete && <button onClick={onDelete} className="btn-ghost text-sm h-10 px-3 text-state-bad"><Trash2 className="w-4 h-4" /> {t('collection.supprimer')}</button>}
          <span className="flex-1" />
          <button onClick={onClose} className="btn-secondary text-sm h-10 px-4">{t('collection.annuler')}</button>
          <button onClick={save} disabled={busy || !ready} className="btn-primary text-sm h-10 px-4">{t('collection.enregistrer')}</button>
        </div>
    </ModalFrame>
  );
}
