import React, { useEffect, useMemo, useRef, useState } from 'react';

import QRCode from 'qrcode';

import { computeLadder, h2h, nemesis, sparkPoints, readEloReset, writeEloReset } from '../../lib/elo.js';

import { circlePlayers, allCircleMatches, mePlayer, readSceaux, upsertSceau, latestEloReset, ME_ID } from '../../lib/cercle.js';
import { buildSceau, parseSceau, sceauFileName } from '../../lib/sceau.js';
import { ownedByCard, spareCards, missingWishes, readKeep, myListId } from '../../lib/friendLists.js';
import { saveTextFile } from '../../lib/saveText.js';
import { tx } from '../../lib/i18n.js';
import { Av, Chip, H, Pp, Qr } from './bits.jsx';
import Dialog from '../common/Dialog.jsx';
import QrScanner from '../settings/QrScanner.jsx';

/**
 * Vues du Cercle (PLAN-jeux-pages.md § 4, maquette arene-pages.html#cercle) :
 * classement Elo avec courbe et séries, matrice des rivalités, némésis, sceau.
 * Partagées PC (CerclePage, 3 colonnes) et téléphone (CercleTab, colonne).
 */

/** Tout le modèle du Cercle, calculé depuis org + les sceaux reçus. */
export function useCercle(org, scannedCards, wishlist) {
  const playerName = mePlayer().name;
  const players = useMemo(() => circlePlayers({ people: org.people.items, matches: org.matches.items, playerName }), [org.people.items, org.matches.items, playerName]);
  const seals = useMemo(() => readSceaux(), []);
  const all = useMemo(() => allCircleMatches(org.matches.items, seals, players), [org.matches.items, seals, players]);
  const resetAt = latestEloReset(readEloReset(), seals);
  const ladder = useMemo(() => computeLadder(players, all, { resetAt }), [players, all, resetAt]);
  const rows = useMemo(() => [...ladder.values()].sort((a, b) => b.elo - a.elo || a.name.localeCompare(b.name, 'fr')), [ladder]);
  const byId = useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
  const nem = useMemo(() => nemesis(all, ME_ID), [all]);
  const nemPlayer = nem ? byId.get(nem.opp) : null;
  return { players, byId, all, rows, resetAt, nem, nemPlayer, seals, playerName };
}

/** Colonne classement (maquette .lad). */
export function Ladder({ rows, byId }) {
  return (
    <div className="a-card lad">
      <H>{tx('CLASSEMENT')} <span>{tx('ELO')}</span></H>
      {rows.map((r, k) => {
        const p = byId.get(r.id);
        return (
          <div className={`r${r.id === ME_ID ? ' me' : ''}`} key={r.id}>
            <b>{k + 1}</b>
            <Av p={p} sm />
            <span>{p?.name || r.name}{r.streak > 1 ? <Chip c>{tx('{n} V', { n: r.streak })}</Chip> : null}</span>
            <svg viewBox="0 0 60 20" aria-hidden="true"><polyline points={sparkPoints(r.hist)} fill="none" stroke={r.id === ME_ID ? '#16e0ff' : '#7f8694'} strokeWidth="1.6" /></svg>
            <span className="e">{r.elo}</span>
          </div>
        );
      })}
      {rows.length <= 1 && <p className="a-where">{tx('Enregistre des matchs contre des amis nommés pour remplir le classement.')}</p>}
    </div>
  );
}

/** Matrice des rivalités (maquette .mx) : bilan ligne contre colonne. */
export function RivalMatrix({ rows, byId, all, max = 6 }) {
  const P = rows.slice(0, max);
  const cols = P.length + 1;
  return (
    <div className="a-card">
      <H>{tx('RIVALITÉS')} <span>{tx('bilan ligne contre colonne')}</span></H>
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

/** Carte némésis (maquette .nem). */
export function NemesisCard({ nem, nemPlayer, all, legendNameOf, artOf }) {
  if (!nem || !nemPlayer) return null;
  const r = h2h(all, ME_ID, nem.opp);
  const legendId = all.filter(m => m.me === ME_ID && m.opp === nem.opp).map(m => m.oppLegendId).find(Boolean);
  return (
    <div className="nem">
      <Pp id={legendId} />
      <div>
        <span className="a-tag pink"><span className="a-unskew">{tx('TA NÉMÉSIS')}</span></span>
        <div style={{ font: "italic 700 24px 'Barlow Condensed', Bahnschrift, sans-serif", marginTop: 6 }}>{nemPlayer.name.toUpperCase()}</div>
        <div style={{ fontSize: 12.5, color: '#9aa1ad' }}>{r ? `${r[0]}-${r[1]}` : '—'} {tx('contre toi')}{legendId && legendNameOf ? ` · ${legendNameOf(legendId)}` : ''}</div>
      </div>
    </div>
  );
}

/** Bloc sceau : QR + exporter (fichier .rmsceau) + scanner / importer (maquette .sceau). */
export function SceauBox({ org, scannedCards, wishlist, playerName, all, resetAt, notify }) {
  const [qr, setQr] = useState(null);
  const [scanning, setScanning] = useState(false);
  const fileRef = useRef(null);

  const sceau = useMemo(() => buildSceau({
    id: myListId(),
    name: playerName,
    matches: all.filter(m => m.me === ME_ID || m.opp === ME_ID),
    decks: org.decks.items,
    doubles: spareCards(scannedCards || [], readKeep()),
    wishes: missingWishes(wishlist?.items || [], ownedByCard(scannedCards || [])),
    eloReset: resetAt ? { at: resetAt } : null,
  }), [org.decks.items, scannedCards, wishlist?.items, playerName, all, resetAt]);

  useEffect(() => {
    const text = JSON.stringify(sceau);
    let alive = true;
    if (text.length <= 2200) {
      QRCode.toDataURL(text, { margin: 1, width: 220, errorCorrectionLevel: 'M' })
        .then((u) => { if (alive) setQr(u); })
        .catch(() => { if (alive) setQr(null); });
    } else setQr(null);
    return () => { alive = false; };
  }, [sceau]);

  const exportSceau = async () => {
    try {
      const where = await saveTextFile(sceauFileName(playerName), JSON.stringify(sceau, null, 1), 'application/json');
      notify?.(tx('Sceau exporté : {where}', { where }), 'success');
    } catch (e) { notify?.(e.message, 'error'); }
  };

  const importText = (text) => {
    try {
      const seal = parseSceau(text);
      upsertSceau(seal);
      notify?.(tx('Sceau reçu : {name} ({n} matchs)', { name: seal.name || tx('ami'), n: seal.matches.length }), 'success');
    } catch (e) { notify?.(e.message, 'error'); }
  };

  return (
    <div className="sceau">
      <Qr dataUrl={qr} sm label={tx('QR code du sceau')} />
      <div>
        <H>{tx('TON SCEAU')}</H>
        <div style={{ fontSize: 12, color: '#9aa1ad', margin: '4px 0 8px' }}>
          {tx('Tes résultats, tes decks publics, tes doubles et tes souhaits, dans un fichier ou un QR. Échangez-les à la soirée : la ligue se met à jour chez chacun.')}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="a-btn" style={{ padding: '9px 14px', fontSize: 12 }} onClick={exportSceau}>{tx('EXPORTER')}</button>
          <button type="button" className="a-btn ghost" style={{ padding: '9px 14px', fontSize: 12 }} onClick={() => setScanning(true)}>{tx('SCANNER')}</button>
          <button type="button" className="a-btn ghost" style={{ padding: '9px 14px', fontSize: 12 }} onClick={() => fileRef.current?.click()}>{tx('IMPORTER…')}</button>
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
      <button type="button" className="a-btn ghost" style={{ padding: '7px 14px' }} onClick={() => setAsk(true)}>↺ {tx('REMETTRE L’ELO À ZÉRO')}</button>
      <Dialog open={ask} title={tx('Remettre l’Elo à zéro ?')} confirmLabel={tx('Remettre à zéro')} cancelLabel={tx('Annuler')} destructive
        onConfirm={() => { writeEloReset(Date.now()); setAsk(false); notify?.(tx('Elo remis à zéro : seuls les matchs à venir comptent.'), 'success'); }}
        onCancel={() => setAsk(false)}>
        <p style={{ margin: 0, color: '#c3c8d2', fontSize: 14 }}>{tx('Le classement repart de 1500 pour tout le Cercle. La date de remise à zéro voyage dans le sceau : chacun l’applique aussi.')}</p>
      </Dialog>
    </>
  );
}
