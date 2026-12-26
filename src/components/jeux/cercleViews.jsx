import React, { useEffect, useMemo, useRef, useState } from 'react';
import EmptyState from '../common/EmptyState.jsx';
import { Swords } from 'lucide-react';

import QRCode from 'qrcode';

import { computeLadder, h2h, nemesis, readEloReset, writeEloReset } from '../../lib/elo.js';

import { circlePlayers, allCircleMatches, exportMatches, mePlayer, readPlayerName, readShowElo, PLAYER_NAME_KEY, readSceaux, upsertSceau, latestEloReset, ME_ID } from '../../lib/cercle.js';
import { buildSceau, parseSceau, sceauFileName } from '../../lib/sceau.js';
import { ownedByCard, spareCards, missingWishes, readKeep, myListId } from '../../lib/friendLists.js';
import { saveTextFile } from '../../lib/saveText.js';
import { badgesBySeason, matchesOf } from '../../lib/challenges.js';
import { t } from '../../lib/i18n.js';
import { friendDuels } from '../../lib/friendDuels.js';
import { H, Qr, championName } from './bits.jsx';
import DuelPoster, { LegendArt } from './DuelPoster.jsx';
import { openLegendTips } from '../../lib/legendTipsNav.js';
import Dialog from '../common/Dialog.jsx';
import QrScanner from '../settings/QrScanner.jsx';

/**
 * Vues du Cercle (PLAN-jeux-pages.md § 4, maquette arene-pages.html#cercle) :
 * matrice des rivalités, némésis, sceau (le classement et les défis : saisonViews.jsx).
 * Partagées PC (CerclePage, 3 colonnes) et téléphone (CercleTab, colonne).
 */

/** Tout le modèle du Cercle, calculé depuis org + les sceaux reçus. */
export function useCercle(org, scannedCards, wishlist) {
  const ver = useCircleVersion(); // sceau reçu, nom ou réglage changé : on recalcule
  const playerName = mePlayer().name;
  const myName = readPlayerName();
  const seals = useMemo(() => readSceaux(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const players = useMemo(() => circlePlayers({ people: org.people.items, matches: org.matches.items, seals, playerName, myName, selfId: myListId() }), [org.people.items, org.matches.items, seals, playerName, myName]);
  const all = useMemo(() => allCircleMatches(org.matches.items, seals, players, { myName, selfId: myListId() }), [org.matches.items, seals, players, myName]);
  const resetAt = latestEloReset(readEloReset(), seals);
  const ladder = useMemo(() => computeLadder(players, all, { resetAt }), [players, all, resetAt]);
  const rows = useMemo(() => [...ladder.values()].sort((a, b) => b.elo - a.elo || a.name.localeCompare(b.name, 'fr')), [ladder]);
  const byId = useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
  const nem = useMemo(() => nemesis(matchesOf(all, ME_ID), ME_ID), [all]); // aussi les matchs notés par l’adversaire
  const nemPlayer = nem ? byId.get(nem.opp) : null;
  return { players, byId, all, rows, resetAt, nem, nemPlayer, seals, playerName, myName, rawMatches: org.matches.items };
}

const CHANGED = 'rf-cercle-changed';
export const circleChanged = () => window.dispatchEvent(new Event(CHANGED));
function useCircleVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const bump = () => setV(n => n + 1);
    window.addEventListener(CHANGED, bump);
    return () => window.removeEventListener(CHANGED, bump);
  }, []);
  return v;
}

/** Matrice des rivalités (maquette .mx) : bilan ligne contre colonne. */
/** Mes confrontations avec chaque joueur du Cercle, sur une période (effectif toujours affiché). */
export function FriendDuels({ byId, all, max = 6 }) {
  const [days, setDays] = useState(30);
  const [now] = useState(Date.now);
  const rows = friendDuels(all, { days, now }).slice(0, max);
  return (
    <div className="a-card">
      <H>{t('cercle.mes_duels')} <span>{t('cercle.contre_chaque_joueur')}</span></H>
      <label className="tf-field tf-inline"><span>{t('collection.periode')}</span> <select className="input-field" value={days} onChange={e => setDays(Number(e.target.value))}>
        <option value="30">{t('cercle.30_derniers_jours')}</option>
        <option value="90">{t('cercle.90_derniers_jours')}</option>
        <option value="0">{t('cercle.tout_l_historique')}</option>
      </select></label>
      {rows.length === 0 ? <EmptyState icon={Swords} title={t('cercle.aucun_duel_sur_cette_periode')} actionLabel={days !== 0 ? t('cercle.tout_l_historique') : undefined} onAction={() => setDays(0)} /> : <ul>
        {rows.map(r => <li key={r.opp}>{byId.get(r.opp)?.name || r.opp} · {r.win} {t('cercle.v')} – {r.loss} {t('cercle.d')}{r.draw ? ` – ${r.draw} ${t('cercle.n')}` : ''} · {t('cercle.matchs', { n: r.n })}{r.small ? ` · ${t('cercle.peu_de_matchs')}` : ''}</li>)}
      </ul>}
    </div>
  );
}

export function RivalMatrix({ rows, byId, all, max = 6 }) {
  const P = rows.slice(0, max);
  const cols = P.length + 1;
  return (
    <div className="a-card">
      <H>{t('cercle.rivalites_2')} <span>{t('cercle.bilan_ligne_contre_colonne')}</span></H>
      <div className="mx" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        <div className="hd2" />
        {P.map(p => <div className="hd2" key={`c${p.id}`}>{(byId.get(p.id)?.name || p.name).slice(0, 3).toUpperCase()}</div>)}
        {P.map(a => (
          <React.Fragment key={`r${a.id}`}>
            <div className="hd2">{(byId.get(a.id)?.name || a.name).slice(0, 3).toUpperCase()}</div>
            {P.map(b => {
              const r = h2h(all, a.id, b.id);
              if (!r) return <div key={`${a.id}|${b.id}`} style={{ background: '#181b22' }}>—</div>;
              const k = r[0] / (r[0] + r[1] || 1);
              return <div key={`${a.id}|${b.id}`} style={{ background: k >= .5 ? `rgba(22,224,255,${.15 + k * .55})` : `rgba(255,46,99,${.15 + (1 - k) * .55})`, color: k >= .5 ? '#000' : '#fff' }}>{r[0]}-{r[1]}</div>;
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

/** Mon bilan contre chaque joueur, avec la dernière Légende vue de chaque côté. */
function myRivals(all, byId) {
  const map = new Map();
  for (const m of matchesOf(all, ME_ID)) {
    const r = map.get(m.opp) || { opp: m.opp, name: byId.get(m.opp)?.name || m.opp, win: 0, loss: 0, draw: 0, last: [], legend: null, mine: null };
    if (r[m.result] != null) { r[m.result]++; r.last = [...r.last, m.result].slice(-6); }
    r.legend = m.oppLegend || r.legend;
    r.mine = m.legend || r.mine;
    map.set(m.opp, r);
  }
  return [...map.values()].sort((a, b) => (b.win + b.loss + b.draw) - (a.win + a.loss + a.draw) || a.name.localeCompare(b.name));
}

/** Affiche de duel contre ma némésis. `fallbackLegend` : ma Légende du moment si les duels n'en notent pas. */
export function NemesisCard({ c, fallbackLegend = null, teaser = false }) {
  const rivals = useMemo(() => myRivals(c.all, c.byId), [c.all, c.byId]);
  const r = c.nemPlayer && rivals.find(x => x.opp === c.nem.opp);
  const mine = r?.mine || fallbackLegend;
  const me = { id: mine, name: t('cercle.toi'), sub: mine ? championName(mine) : '' };
  if (!r) return teaser ? <DuelPoster hideScore tag={t('cercle.ta_nemesis')} me={me} opp={{ id: null, name: '?' }}><p>{t('cercle.nemesis_a_venir')}</p></DuelPoster> : null;
  return (
    <DuelPoster tag={t('cercle.ta_nemesis')} win={r.win} loss={r.loss} draw={r.draw} last={r.last} me={me}
      opp={{ id: r.legend, name: r.name, sub: r.legend ? championName(r.legend) : '' }}>
      {r.legend && <button type="button" className="a-btn" onClick={() => openLegendTips(r.legend)}>{t('meta.conseils_contre', { name: championName(r.legend) })}</button>}
    </DuelPoster>
  );
}

/** Mur des rivaux : une vignette par adversaire du Cercle, hors némésis déjà à l'affiche. */
export function RivalWall({ c, max = Infinity }) {
  const rivals = useMemo(() => myRivals(c.all, c.byId), [c.all, c.byId]);
  const shown = rivals.filter(r => !(c.nemPlayer && r.opp === c.nem.opp)).slice(0, max);
  if (!shown.length) return null;
  return (
    <ul className="rv-wall" aria-label={t('cercle.mur_des_rivaux')}>
      {shown.map(r => (
        <li key={r.opp}>
          <LegendArt id={r.legend} name={r.name} />
          <b>{r.name}</b>
          <small>{r.win} {t('cercle.v')} – {r.loss} {t('cercle.d')}{r.draw ? ` – ${r.draw} ${t('cercle.n')}` : ''}</small>
          {r.win + r.loss > 0 && <span className="rv-bar" aria-hidden="true"><i style={{ width: `${Math.round(r.win / (r.win + r.loss) * 100)}%` }} /></span>}
        </li>
      ))}
    </ul>
  );
}

/** Bloc sceau : QR + exporter (fichier .rmsceau) + scanner / importer (maquette .sceau). */
export function SceauBox({ org, scannedCards, wishlist, playerName, byId, all, resetAt, notify }) {
  const [name, setName] = useState(() => readPlayerName());
  const showElo = readShowElo();
  const [qr, setQr] = useState(null);
  const [scanning, setScanning] = useState(false);
  const fileRef = useRef(null);

  const sceau = useMemo(() => buildSceau({
    id: myListId(),
    name: playerName,
    matches: exportMatches(all, byId, playerName),
    badges: badgesBySeason(all, ME_ID),
    hideElo: !showElo,
    decks: org.decks.items,
    doubles: spareCards(scannedCards || [], readKeep()),
    wishes: missingWishes(wishlist?.items || [], ownedByCard(scannedCards || [])),
    eloReset: resetAt ? { at: resetAt } : null,
  }), [org.decks.items, scannedCards, wishlist?.items, playerName, byId, all, resetAt, showElo]);

  useEffect(() => {
    const text = JSON.stringify(sceau);
    let alive = true;
    if (playerName && text.length <= 2200) {
      QRCode.toDataURL(text, { margin: 1, width: 220, errorCorrectionLevel: 'M' })
        .then((u) => { if (alive) setQr(u); })
        .catch(() => { if (alive) setQr(null); });
    } else setQr(null);
    return () => { alive = false; };
  }, [sceau, playerName]);

  const exportSceau = async () => {
    try {
      const where = await saveTextFile(sceauFileName(playerName), JSON.stringify(sceau, null, 1), 'application/json');
      notify?.(t('cercle.sceau_exporte', { where }), 'success');
    } catch (e) { notify?.(e.message, 'error'); }
  };

  const importText = (text) => {
    try {
      const seal = parseSceau(text);
      upsertSceau(seal);
      circleChanged();
      notify?.(t('cercle.sceau_recu_matchs', { name: seal.name || t('valeur.ami'), n: seal.matches.length }), 'success');
    } catch (e) { notify?.(e.message, 'error'); }
  };

  return (
    <div className="sceau">
      <Qr dataUrl={qr} sm label={t('cercle.qr_code_du_sceau')} />
      <div>
        <H>{t('cercle.ton_sceau')}</H>
        <div style={{ fontSize: 12, color: '#9aa1ad', margin: '4px 0 8px' }}>
          {t('cercle.tes_resultats_tes_badges_tes_decks')}
        </div>
        <label className="sd-name">{t('cercle.ton_nom_dans_le_cercle')}
          <input className="input-field" value={name} maxLength={40} placeholder={t('cercle.ex_alex')}
            onChange={(e) => { setName(e.target.value); try { localStorage.setItem(PLAYER_NAME_KEY, e.target.value); } catch { /* ignore */ } circleChanged(); }} />
          {!playerName && <small>{t('cercle.necessaire_pour_exporter_tes_amis_te')}</small>}
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="a-btn" style={{ padding: '9px 14px', fontSize: 12 }} disabled={!playerName} onClick={exportSceau}>{t('cercle.exporter')}</button>
          <button type="button" className="a-btn ghost" style={{ padding: '9px 14px', fontSize: 12 }} onClick={() => setScanning(true)}>{t('cercle.scanner')}</button>
          <button type="button" className="a-btn ghost" style={{ padding: '9px 14px', fontSize: 12 }} onClick={() => fileRef.current?.click()}>{t('cercle.importer')}</button>
          <input ref={fileRef} type="file" accept=".rmsceau,.json,application/json" style={{ display: 'none' }}
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) importText(await f.text()); e.target.value = ''; }} />
        </div>
      </div>
      {scanning && <QrScanner onResult={(text) => { setScanning(false); importText(text); }} onClose={() => setScanning(false)} />}
    </div>
  );
}

/** Bouton « ↺ Remettre l’Elo à zéro » avec confirmation (décision : remise à zéro manuelle). */
export function EloResetButton({ notify }) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button type="button" className="a-btn ghost" style={{ padding: '7px 14px' }} onClick={() => setAsk(true)}>↺ {t('cercle.remettre_l_elo_a_zero')}</button>
      <Dialog open={ask} title={t('cercle.remettre_l_elo_a_zero_2')} confirmLabel={t('collection.remettre_a_zero_2')} cancelLabel={t('collection.annuler')} destructive
        onConfirm={() => { writeEloReset(Date.now()); circleChanged(); setAsk(false); notify?.(t('cercle.elo_remis_a_zero_seuls_les'), 'success'); }}
        onCancel={() => setAsk(false)}>
        <p style={{ margin: 0, color: '#c3c8d2', fontSize: 14 }}>{t('cercle.le_classement_repart_de_1500_pour')}</p>
      </Dialog>
    </>
  );
}

/** Panneau latéral (feuille en bas au téléphone) : Échap, clic extérieur, focus rendu au bouton. */
export function SidePanel({ open, title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const back = document.activeElement;
    ref.current?.focus();
    const key = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const f = [...ref.current.querySelectorAll('button:not([disabled]),input:not([disabled]),select,[tabindex="0"]')];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); if (back && back.focus) back.focus(); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  return (
    <div className="cc-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="cc-panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="cc-panel-h"><H>{title}</H><button type="button" className="a-btn ghost" aria-label={t('collection.fermer')} onClick={onClose}>✕</button></div>
        {children}
      </aside>
    </div>
  );
}

/** Menu « ⋯ » : réglage Elo et remise à zéro. Reste ouvert pendant la confirmation. */
export function MoreMenu({ children }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
  return (
    <div className="cc-more">
      <button type="button" ref={btn} className="a-btn ghost cc-ico" aria-haspopup="menu" aria-expanded={open} aria-label={t('cercle.plus_d_options')} onClick={() => setOpen(o => !o)}>⋯</button>
      {open && <>
        <div className="cc-menu-back" onMouseDown={() => setOpen(false)} />
        <div className="cc-menu" role="menu">{children}</div>
      </>}
    </div>
  );
}
