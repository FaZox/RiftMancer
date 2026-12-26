import React, { useEffect, useMemo, useState } from 'react';
import EmptyState from '../common/EmptyState.jsx';
import { ScrollText, Moon } from 'lucide-react';

import Sheet from '../common/Sheet.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { legendReferences, canonicalLegendId } from '../../lib/legends.js';
import { localIdOf, readSceaux, ME_ID } from '../../lib/cercle.js';
import { myListId } from '../../lib/friendLists.js';
import { challengeById } from '../../lib/challenges.js';
import { seasonLabel } from '../../lib/seasons.js';
import { readSoirees, readLegendPicks, writeLegendPicks } from '../../lib/soirees.js';
import {
  soireeChronicle, seasonChronicle, personalChronicle, previousGames, guessLegends, knownMatches, circleIds, chronicleFileName,
} from '../../lib/chronique.js';
import { chronicleToPngBlob } from '../../lib/chroniquePaint.js';
import { shareBoardToDiscord } from '../../lib/shareDiscord.js';
import { saveBlobFile } from '../../lib/saveText.js';
import { isNative } from '../../lib/nativeAssets.js';
import { t, locale } from '../../lib/i18n.js';
import { H, championName } from './bits.jsx';
import { quickEveningSummary } from '../../lib/quickEvening.js';
import { RESULT_LABEL } from '../../lib/matchStats.js';
import { eveningHighlights } from '../../lib/eveningHighlights.js';

/**
 * La Chronique (archive/maquettes/PLAN-chronique.md, maquette A « Le
 * podium ») : la fenêtre d'envoi et la liste des soirées terminées, partagées
 * PC et téléphone.
 */

const SAVE_WIDTH = 1600;
const PREVIEW_WIDTH = 800;

/** Les Légendes du catalogue, une par titre : [{ id, label }] triées par champion. */
function useLegendList() {
  return useMemo(() => {
    const refs = legendReferences((getMatcher().cards || []).filter(c => /legend/i.test(c.type || '')));
    const list = [...refs.values()].map(c => ({ id: c.id, label: `${championName(c.id)} · ${c.name}` }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return { refs, list };
  }, []);
}

/** Les données de l'affiche d'une soirée (`soiree`) ou d'une saison (`season`). */
function useChronicle(cercle, { soiree, season }, picks, refs) {
  // champ par champ : l'objet du Cercle change à chaque rendu, l'affiche ne doit pas se redessiner pour autant
  const { players, all, myName, resetAt } = cercle;
  return useMemo(() => {
    const canon = (id) => canonicalLegendId(id, (x) => getMatcher().getCardData(x), refs);
    const declared = new Map();
    const fallback = new Map();
    for (const s of readSceaux()) {
      if (s.id === myListId()) continue;
      const id = localIdOf(s.name, players, myName);
      if (!id || id === ME_ID) continue;
      if (s.badges) declared.set(id, s.badges);
      const deck = s.decks?.find(d => d.legendId);
      if (deck) fallback.set(id, deck.legendId);
    }
    const soirees = readSoirees();
    const matches = soiree ? knownMatches(all, soirees, players, myName) : all;
    const base = { players, myName, matches, declared, resetAt, legendName: championName };
    const first = soiree ? soireeChronicle(soiree, base) : seasonChronicle(season, base);
    if (!first) return null;
    const ids = soiree ? circleIds(soiree, players, myName) : new Map(first.people.map(p => [p.id, p.id]));
    const guessed = guessLegends(ids, matches, { soiree, picks, fallback });
    const legends = Object.fromEntries(Object.entries(guessed).map(([k, v]) => [k, canon(v)]));
    const model = soiree ? soireeChronicle(soiree, { ...base, legends }) : seasonChronicle(season, { ...base, legends });
    const me = model.people.find(p => p.id === model.meId);
    const previous = me && soiree ? previousGames(soiree, soirees, me.name) : null;
    return { model, mine: personalChronicle(model, model.meId, { previous }), legends };
  }, [players, all, myName, resetAt, soiree, season, picks, refs]);
}

function Preview({ model, badges }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let made = null;
    setFailed(false);
    chronicleToPngBlob(model, { width: PREVIEW_WIDTH, badges })
      .then((blob) => { if (alive) { made = URL.createObjectURL(blob); setUrl(made); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [model, badges]);
  if (failed) return <p className="a-where">{t('meta.apercu_impossible')}</p>;
  return url ? <img className="ch-img" src={url} alt={`${model.kicker} · ${model.heading}`} /> : <div className="ch-img wait" role="status">{t('meta.dessin_de_l_affiche')}</div>;
}

/** Le bouton « La Chronique » d'une soirée archivée (clôture d'une salle). */
export function SoireeChronicleButton({ cercle, id, notify }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <button type="button" className="a-btn" style={{ marginTop: 10 }} title={t('meta.le_recit_de_la_soiree_moments')} onClick={() => setOpen(readSoirees().find(s => s.id === id) || null)}><span className="a-unskew">{t('meta.la_chronique')}</span></button>
      {open && <ChroniqueSheet cercle={cercle} source={{ soiree: open }} notify={notify} onClose={() => setOpen(null)} />}
    </>
  );
}

/** La fenêtre de la Chronique. cercle : useCercle() ; source : { soiree } ou { season }. */
export function ChroniqueSheet({ cercle, source, notify, onClose }) {
  if (source.soiree?.quick) {
    const stats = quickEveningSummary(source.soiree, cercle.rawMatches ?? []);
    const memory = eveningHighlights(source.soiree, cercle.rawMatches ?? []);
    return <Sheet open title={`${t('meta.la_chronique')} · ${source.soiree.name}`} onClose={onClose}>
      <p>{t('meta.matchs_v_d_n', stats)}</p>
      {memory && <p className="play-box panel p-3 my-2"><strong>{t('meta.souvenir_de_la_soiree')}</strong> · {memory.legendId ? championName(memory.legendId) : t('meta.matchs_joues_3', { n: memory.matches })}</p>}
      <ol className="space-y-2 mt-3">{stats.rows.map(match => (
        <li key={match.id}>{RESULT_LABEL[match.result]} · {match.games?.map(g => `${g.myScore} – ${g.oppScore}`).join(', ')}</li>
      ))}</ol>
    </Sheet>;
  }
  return <TournamentChronique cercle={cercle} source={source} notify={notify} onClose={onClose} />;
}

function TournamentChronique({ cercle, source, notify, onClose }) {
  const { refs, list } = useLegendList();
  const key = source.soiree ? source.soiree.id : `season:${source.season}`;
  const [picks, setPicks] = useState(() => readLegendPicks(key));
  const [tab, setTab] = useState('all');
  const [showBadges, setShowBadges] = useState(true);
  const [busy, setBusy] = useState(false);
  const data = useChronicle(cercle, source, picks, refs);
  const model = data && (tab === 'me' && data.mine ? data.mine : data.model);
  const badges = showBadges ? challengeById : null;

  const pick = (pid, id) => {
    const next = { ...picks, [pid]: id || null };
    setPicks(next);
    writeLegendPicks(key, next);
  };
  const render = (width) => chronicleToPngBlob(model, { width, badges });
  const run = async (action, failure) => {
    setBusy(true);
    try { await action(); } catch (e) { notify?.(`${failure} ${e?.message || ''}`.trim(), 'error'); }
    setBusy(false);
  };
  const discord = () => run(async () => {
    const r = await shareBoardToDiscord(chronicleFileName(model), render);
    if (r === 'copied') notify?.(t('meta.image_copiee_collez_la_dans_discord'), 'success');
    else if (r === 'chooser') notify?.(t('meta.discord_n_est_pas_installe_choisissez'), 'info');
  }, t('meta.envoi_impossible'));
  const save = () => run(async () => {
    const path = await saveBlobFile(chronicleFileName(model), await render(SAVE_WIDTH));
    notify?.(t('meta.image_enregistree', { path }), 'success');
  }, t('reglages.enregistrement_impossible'));

  const footer = model ? (
    <div className="ch-foot">
      <button type="button" className="a-btn" disabled={busy} onClick={discord}><span className="a-unskew">➤ Discord</span></button>
      <button type="button" className="a-btn ghost" disabled={busy} onClick={save}><span className="a-unskew">{isNative ? t('meta.enregistrer_l_image') : t('meta.enregistrer_le_png')}</span></button>
    </div>
  ) : null;
  const title = source.season ? seasonLabel(source.season) : source.soiree.name;

  return (
    <Sheet open title={`${t('meta.la_chronique')} · ${title}`} onClose={onClose} footer={footer}>
      {!model ? <EmptyState icon={ScrollText} title={t('meta.personne_n_a_encore_joue')} actionLabel={t('collection.fermer')} onAction={onClose} /> : (
        <div className="ch">
          <div className="sd-seg" role="group" aria-label={t('meta.version')}>
            <button type="button" aria-pressed={tab === 'all'} onClick={() => setTab('all')}><span>{source.season ? t('meta.la_saison') : t('meta.la_soiree')}</span></button>
            <button type="button" aria-pressed={tab === 'me'} disabled={!data.mine} onClick={() => setTab('me')}><span>{source.season ? t('meta.ma_saison_2') : t('meta.ma_soiree_2')}</span></button>
          </div>
          <Preview model={model} badges={badges} />
          <label className="ch-opt"><input type="checkbox" checked={showBadges} onChange={e => setShowBadges(e.target.checked)} /> {t('meta.montrer_les_defis_reussis')}</label>
          <details className="ch-lg">
            <summary>{t('meta.legendes_de_l_affiche')} <span>{t('meta.sur_connues', { n: data.model.people.filter(p => data.legends[p.id]).length, total: data.model.people.length })}</span></summary>
            {data.model.people.map(p => (
              <label key={p.id}>
                <span>{p.name}</span>
                <select className="input-field" value={data.legends[p.id] || ''} onChange={e => pick(p.id, e.target.value)}>
                  <option value="">{t('meta.sans_legende')}</option>
                  {list.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </label>
            ))}
          </details>
        </div>
      )}
    </Sheet>
  );
}

const shortDate = (at) => new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

const FRESH_MS = 24 * 3600 * 1000;

/** Les soirées terminées, avec leur Chronique ; celle du jour est mise en avant. */
export function SoireesList({ cercle, notify, max = 6, showEmpty = false }) {
  const [open, setOpen] = useState(null);
  const list = readSoirees().slice(0, max);
  if (!list.length) return showEmpty ? <EmptyState icon={Moon} title={t('meta.aucune_soiree_terminee')} hint={t('meta.le_recit_d_une_soiree_apparait')} /> : null;
  const fresh = Date.now() - list[0].date < FRESH_MS;
  return (
    <div className="a-card ch-list">
      <H>{fresh ? t('meta.soiree_terminee') : t('meta.soirees_terminees')} <span>{t('meta.a_raconter')}</span></H>
      {list.map((s, i) => (
        <div className="rline" key={s.id}>
          <span>{s.name} · {shortDate(s.date)}</span>
          <button type="button" className={`a-btn e${fresh && i === 0 ? '' : ' ghost'}`} title={t('meta.le_recit_de_la_soiree_moments')} onClick={() => setOpen(s)}><span className="a-unskew">{t('meta.la_chronique')}</span></button>
        </div>
      ))}
      {open && <ChroniqueSheet cercle={cercle} source={{ soiree: open }} notify={notify} onClose={() => setOpen(null)} />}
    </div>
  );
}
