import React, { useMemo, useState } from 'react';

import { sparkPoints } from '../../lib/elo.js';
import { seasonOf, previousSeason, seasonRanking, pastSeasons, daysLeft, seasonLabel } from '../../lib/seasons.js';
import { challengesFor, challengeById } from '../../lib/challenges.js';
import { localIdOf, writeShowElo, readShowElo, ME_ID } from '../../lib/cercle.js';
import { myListId } from '../../lib/friendLists.js';
import { t } from '../../lib/i18n.js';
import { Av, Chip, H } from './bits.jsx';
import { circleChanged } from './cercleViews.jsx';
import { ChroniqueSheet } from './chroniqueViews.jsx';
import { readPlayStyle } from '../../lib/playStyle.js';
import { navLabelNow } from '../../lib/navLabels.js';

/**
 * Saisons et défis du Cercle (archive/maquettes/PLAN-saisons-defis.md,
 * maquette A « Le tableau des défis »), partagés PC et téléphone.
 */

const RECAP_DAYS = 7; // la saison finie est célébrée la première semaine du mois

/** La saison affichée (ou 'all') et tout ce qui en découle, depuis useCercle. */
export function useSeason(c) {
  const current = seasonOf(Date.now());
  const [scope, setScope] = useState(current);
  const season = scope === 'all' ? current : scope;
  const opts = useMemo(() => ({ resetAt: c.resetAt }), [c.resetAt]);
  const ranking = useMemo(() => seasonRanking(c.players, c.all, season, opts), [c.players, c.all, season, opts]);
  const past = useMemo(() => pastSeasons(c.players, c.all, current, opts), [c.players, c.all, current, opts]);
  const challenges = useMemo(() => challengesFor(c.all, ME_ID, season), [c.all, season]);
  // Ce que les sceaux disent de leurs propriétaires : badges, Elo masqué
  const shared = useMemo(() => {
    const m = new Map();
    for (const s of c.seals) {
      if (s.id === myListId()) continue;
      const id = localIdOf(s.name, c.players, c.myName);
      if (id && id !== ME_ID) m.set(id, s);
    }
    return m;
  }, [c.seals, c.players, c.myName]);
  const showElo = readShowElo();
  const badgesOf = (id, of = season) => (id === ME_ID
    ? challengesFor(c.all, ME_ID, of).filter(x => x.done).map(x => x.id)
    : shared.get(id)?.badges?.[of] || []);
  const hiddenElo = (id) => (id === ME_ID ? !showElo : Boolean(shared.get(id)?.hideElo));
  return { current, scope, setScope, season, ranking, past, challenges, badgesOf, hiddenElo, showElo };
}

function Badges({ ids }) {
  return (
    <span className="sd-mds">
      {ids.map(challengeById).filter(Boolean).map(b => <i key={b.id} className={`sd-md ${b.group}`} title={b.title()} aria-label={b.title()}>{b.icon}</i>)}
    </span>
  );
}

/** Classement : la saison (Elo rejoué sur le mois) ou toujours. */
export function SeasonLadder({ c, s, max = Infinity, notify }) {
  const [chronicle, setChronicle] = useState(false);
  const all = s.scope === 'all';
  const rows = all ? c.rows : s.ranking;
  let shown = rows.map((r, k) => ({ r, k })).filter(({ r, k }) => k < max || r.id === ME_ID);
  if (shown.length > max) shown = shown.filter((_, i) => i !== max - 1);
  const tabs = [[s.current, seasonLabel(s.current)], ...(!all && s.scope !== s.current ? [[s.scope, seasonLabel(s.scope)]] : []), ['all', t('meta.toujours')]];
  const empty = !all && !s.ranking.some(r => r.played);
  const left = daysLeft(s.current);
  return (
    <div className="a-card lad">
      <div className="sd-head">
        <H>{t('meta.classement')}</H>
        <div className="sd-seg" role="group" aria-label={t('collection.periode')}>
          {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={s.scope === id} onClick={() => s.setScope(id)}><span>{label}</span></button>)}
        </div>
      </div>
      {shown.map(({ r, k }) => {
        const p = c.byId.get(r.id);
        const hidden = s.hiddenElo(r.id);
        return (
          <div className={`r${r.id === ME_ID ? ' me' : ''}${all ? '' : ' season'}`} key={r.id}>
            <b>{all || r.played ? k + 1 : '–'}</b>
            <Av p={p} sm />
            <span className="n">{p?.name || r.name}{all && r.streak > 1 ? <Chip c>{t('meta.v', { n: r.streak })}</Chip> : null}
              {!all && <small>{r.played ? t('meta.v_d_2', { w: r.w, l: r.l }) : t('meta.pas_encore_joue')}</small>}
            </span>
            {all
              ? <svg viewBox="0 0 60 20" aria-hidden="true">{!hidden && <polyline points={sparkPoints(r.hist)} fill="none" stroke={r.id === ME_ID ? '#16e0ff' : '#7f8694'} strokeWidth="1.6" />}</svg>
              : <Badges ids={s.badgesOf(r.id)} />}
            <span className="e" title={hidden ? t('meta.elo_masque') : undefined}>{hidden ? '—' : r.elo}</span>
          </div>
        );
      })}
      {rows.length <= 1 && <p className="a-where">{t('meta.enregistre_des_matchs_contre_des_amis')}</p>}
      {rows.length > 1 && empty && <p className="a-where">{readPlayStyle() === 'compet' ? t('meta.pas_encore_de_match_cette_saison') : t('meta.pas_encore_de_match_cette_saison_amis')}</p>}
      {!all && (
        <p className="sd-note">
          {s.scope === s.current && (left > 1 ? t('meta.saison_en_cours_encore_jours', { n: left }) : t('meta.dernier_jour_de_la_saison'))}
          {!empty && <button type="button" className="a-btn ghost" title={t('meta.le_recit_de_la_saison_moments')} onClick={() => setChronicle(true)}><span className="a-unskew">{t('meta.la_chronique')}</span></button>}
        </p>
      )}
      {chronicle && <ChroniqueSheet cercle={c} source={{ season: s.season }} notify={notify} onClose={() => setChronicle(false)} />}
    </div>
  );
}

function Challenge({ d, hint }) {
  return (
    <li className="sd-ch">
      <i className={`sd-md big ${d.done ? d.group : 'off'}`} aria-hidden="true">{d.icon}</i>
      <div>
        <p>{d.title()}</p>
        <small>{hint}</small>
        {!d.done && <span className={`sd-bar ${d.group}`}><i style={{ width: `${(100 * d.progress) / d.total}%` }} /></span>}
      </div>
      <b className={d.done ? 'ok' : ''} aria-label={d.done ? t('meta.reussi') : undefined}>{d.done ? '✓' : `${d.progress}/${d.total}`}</b>
    </li>
  );
}

const GROUPS = [['part', () => t('meta.venir_et_decouvrir')], ['perf', () => t('meta.performer')]];

/** Les 7 défis de la saison ; `limit` : repliés au-delà (téléphone). */
export function Challenges({ c, s, limit = Infinity }) {
  const [open, setOpen] = useState(false);
  const shown = open ? s.challenges : s.challenges.slice(0, limit);
  const done = s.challenges.filter(d => d.done).length;
  return (
    <div className="a-card sd-chs">
      <H>{t('meta.defis')} <span>{seasonLabel(s.season)} · {done} / {s.challenges.length}</span></H>
      {GROUPS.map(([g, label]) => {
        const list = shown.filter(d => d.group === g);
        return list.length > 0 && (
          <React.Fragment key={g}>
            <p className="sd-group">{label()}</p>
            <ul>{list.map(d => <Challenge key={d.id} d={d} hint={d.hint(c.nemPlayer?.name)} />)}</ul>
          </React.Fragment>
        );
      })}
      {s.challenges.length > limit && (
        <button type="button" className="a-btn ghost sd-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="a-unskew">{open ? t('meta.replier_2') : t('meta.voir_les_defis', { n: s.challenges.length })}</span>
        </button>
      )}
    </div>
  );
}

/** La première semaine du mois : la saison finie. */
export function SeasonHero({ c, s }) {
  const last = s.past[0];
  if (!last || last.season !== previousSeason(s.current) || new Date().getUTCDate() > RECAP_DAYS) return null;
  const champ = last.champion;
  const rows = seasonRanking(c.players, c.all, last.season, { resetAt: c.resetAt }).filter(r => r.played);
  const mine = rows.findIndex(r => r.id === ME_ID);
  const n = s.badgesOf(ME_ID, last.season).length;
  return (
    <div className="sd-hero">
      <Av p={c.byId.get(champ.id)} />
      <div>
        <span className="a-tag"><span className="a-unskew">{t('meta.saison', { month: seasonLabel(last.season) })}</span></span>
        <b>{t('meta.l_emporte', { name: c.byId.get(champ.id)?.name || champ.name })}</b>
        <small>{t('meta.v_d_2', { w: champ.w, l: champ.l })}{mine >= 0 ? ` · ${t('meta.toi_sur_badge_s', { rank: mine + 1, n: rows.length, badges: t('meta.n_badges_pl', { n }) })}` : ''}</small>
      </div>
    </div>
  );
}

export function PastSeasons({ c, s, notify }) {
  const [chronicle, setChronicle] = useState(null);
  if (!s.past.length) return null;
  return (
    <div className="a-card sd-past">
      <H>{t('meta.saisons_passees')}</H>
      {s.past.slice(0, 6).map(({ season, champion }) => (
        <div className="rline" key={season}>
          <Av p={c.byId.get(champion.id)} sm />
          <span>{seasonLabel(season)} · {c.byId.get(champion.id)?.name || champion.name}</span>
          <button type="button" className="a-btn ghost e" onClick={() => s.setScope(season)}><span className="a-unskew">{t('meta.revoir')}</span></button>
          <button type="button" className="a-btn ghost" onClick={() => setChronicle(season)}><span className="a-unskew">{navLabelNow('chronique')}</span></button>
        </div>
      ))}
      {chronicle && <ChroniqueSheet cercle={c} source={{ season: chronicle }} notify={notify} onClose={() => setChronicle(null)} />}
    </div>
  );
}

/** « Afficher mon Elo » (activé par défaut). */
export function EloSwitch({ s }) {
  return (
    <button type="button" role="switch" aria-checked={s.showElo} className="a-card sd-switch" onClick={() => { writeShowElo(!s.showElo); circleChanged(); }}>
      <span><b>{t('meta.afficher_mon_elo')}</b><small>{t('meta.coupe_ni_toi_ni_ceux_qui')}</small></span>
      <i aria-hidden="true" />
    </button>
  );
}
