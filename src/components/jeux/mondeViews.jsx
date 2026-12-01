import React, { useMemo, useState } from 'react';

import { tx, locale } from '../../lib/i18n.js';

import { getMatcher } from '../../lib/cardMatcher.js';

import { useMonde, refreshWorld, refreshWorldEvent, refreshWorldDeck, rfrCodeToDeck } from '../../lib/worldSources.js';

import { mondeRows, normSlug } from '../../lib/worldMeta.js';

import { unitPrice, priceRef, euro } from '../../lib/prices.js';

import { getPrefs } from '../../lib/uiPrefs.js';

import { Pp, Tabs } from './bits.jsx';

/**
 * Volets « Monde » des pages Jeux (étude §2 du PLAN-jeux-pages.md, révision v2
 * SPEC-sources-monde.md) : données lues en lecture seule sur les pages publiques
 * whitelistées (riftatlas.com, playriftbound.com, riftbound.org, riftboundfrance.fr,
 * openrift.app), mises en cache dans la couche « monde » du catalogue (schema 2),
 * donc partagées au téléphone à la synchro.
 *
 *   - MondeRefresh : date de la dernière lecture + bouton « Actualiser » (PC only) ;
 *   - MondeMeta : onglet « Monde » de la Méta — événements fusionnés (rfr + ort + atl),
 *     métagame par zone (Tous / Europe / États-Unis…) avec win rates (seuils SPEC § 5.3,
 *     mention « Top 200 » pour l’échantillon OpenRift, source riftatlas sinon), top 8,
 *     decklists riftboundfrance avec « COPIER » / « ♥ MANQUANTES ».
 */

const canRefresh = () => !!(typeof window !== 'undefined' && window.riftboundDesktop?.content?.fetch && window.riftboundDesktop?.content?.install);

const dateFr = (iso) => {
  if (!iso) return '—';
  const d = new Date(`${iso}T12:00:00`);
  return Number.isFinite(d) ? d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : iso;
};

/**
 * Date de la dernière lecture + « Actualiser » (PC only, main process reads the pages).
 * Pendant la lecture : progression « listes / détails » + compteur ; en cas d'échec :
 * le message du refus est affiché (jamais contourné), avec le bouton pour réessayer.
 */
export function MondeRefresh({ onDone, onError }) {
  const monde = useMonde();
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);   // { phase: 'listes'|'details', done, total }
  const [error, setError] = useState(null);
  const at = monde?.fetchedAt ? Date.parse(monde.fetchedAt) : 0;
  const doRefresh = async () => {
    setBusy(true);
    setError(null);
    setProg({ phase: 'listes', done: 0, total: 0 });
    const r = await refreshWorld(undefined, { force: true, onProgress: setProg });
    setBusy(false);
    setProg(null);
    if (r.ok) onDone?.(r);
    else { setError(r.message || String(r.reason)); onError?.(r); }
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {at > 0 && (
        <span className="jp-src">
          {tx('Lu le {date}', { date: new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
        </span>
      )}
      {busy && prog && (
        <span className="jp-src" style={{ color: '#16e0ff' }}>
          {prog.phase === 'details' ? tx('Détails des tournois…') : tx('Listes des sources…')}
          {' '}{prog.total > 0 ? tx('{done}/{total}', { done: prog.done, total: prog.total }) : ''}
        </span>
      )}
      {error && (
        <span className="jp-src" style={{ color: '#ff8a80' }} title={error}>
          {tx('Lecture refusée : {m}', { m: error })}
        </span>
      )}
      {canRefresh() && (
        <button type="button" className="a-btn" disabled={busy} onClick={doRefresh}>
          <span className="a-unskew">{busy ? tx('Lecture…') : tx('Actualiser')}</span>
        </button>
      )}
    </span>
  );
}

// ─── Réglage « Afficher les win rates » (SPEC § 5.5, activé par défaut) ───────

export const WINRATES_KEY = 'rf_monde_winrates';

export function readWinratesOn(storage = globalThis.localStorage) {
  try { const v = storage?.getItem(WINRATES_KEY); return v === null ? true : v === '1'; } catch { return true; }
}

export function writeWinratesOn(on, storage = globalThis.localStorage) {
  try { storage?.setItem(WINRATES_KEY, on ? '1' : '0'); } catch { /* ignore */ }
}

const normLg = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
/** The catalog's legend card whose English name matches (for the portrait), or null. */
function legendIdByName(name) {
  const want = normLg(name);
  if (!want) return null;
  const c = (getMatcher().cards || []).find(c => /legend/i.test(c.type || '') && (normLg(c.tags?.[0]) === want || normLg(c.name) === want || normLg(`${c.tags?.[0] || ''}, ${c.name || ''}`) === want));
  return c?.id || null;
}

const ZONE_LABELS = { ALL: () => tx('Tous'), EU: () => tx('Europe'), US: () => tx('États-Unis'), AS: () => tx('Asie'), OC: () => tx('Océanie'), OTHER: () => tx('Autres') };

/** « COPIER » : code rfr → deck dans Decks, même chemin que l’import de liste (SPEC § 2.4 / PLAN § 7). */
export function copyWorldDeck(org, entry, notify) {
  const d = rfrCodeToDeck(entry.code, (id) => getMatcher().getCardData(id));
  if (!d.legendId && !d.cards.length) {
    notify?.(tx('Aucune carte de cette liste n’est reconnue dans le catalogue.'), 'info');
    return null;
  }
  const saved = org.decks.save({
    name: entry.title || tx('Deck importé'),
    legendId: d.legendId,
    championId: d.championId,
    cards: d.cards,
    note: entry.tournamentContext || '',
    format: getPrefs().gameFormat || 'standard',
  });
  notify?.(tx('Deck « {name} » créé dans Decks.', { name: saved.name }), 'success');
  return saved;
}

/** « ♥ MANQUANTES » : les cartes du code rfr manquantes partent dans les Souhaits, avec le coût. */
export function worldMissingToWishes(entry, owned, prices, wishlist, notify) {
  const d = rfrCodeToDeck(entry.code, (id) => getMatcher().getCardData(id));
  let n = 0;
  let cost = 0;
  for (const c of d.cards) {
    const miss = c.quantity - (owned.get(c.cardId) || 0);
    if (miss > 0) {
      wishlist.setWanted(c.cardId, miss);
      n += miss;
      cost += miss * (unitPrice(prices, c.cardId, false, priceRef()) || 0);
    }
  }
  notify?.(tx('{n} cartes manquantes ajoutées aux Souhaits ({cost}).', { n, cost: euro(cost) }), 'success');
}

/**
 * Onglet « Monde » de la Méta : liste des derniers tournois publics fusionnés
 * (riftboundfrance + OpenRift + riftatlas), métagame par zone avec win rates,
 * top 8 et decklists (COPIER / ♥ MANQUANTES). Le détail se lit à la demande (PC).
 */
export function MondeMeta({ org, wishlist, notify, owned, prices }) {
  const monde = useMonde();
  const events = useMemo(() => monde?.meta?.events || [], [monde]);
  const details = useMemo(() => monde?.meta?.details || {}, [monde]);
  const byZone = useMemo(() => monde?.meta?.byZone || {}, [monde]);
  const winRates = useMemo(() => monde?.meta?.winRates || {}, [monde]);
  const decks = useMemo(() => monde?.meta?.decks || {}, [monde]);

  const [zone, setZone] = useState('ALL');
  const [scope, setScope] = useState('major');
  const [winratesOn, setWinratesOn] = useState(() => readWinratesOn());
  const [sub, setSub] = useState('meta');
  const [selSlug, setSelSlug] = useState(null);
  const [busySlug, setBusySlug] = useState(null);
  const [deckSlug, setDeckSlug] = useState(null);
  const [deckBusy, setDeckBusy] = useState(false);
  const [err, setErr] = useState(null);

  // Liste = tournois déjà joués, avec résultats ; « Majeurs » = tiers S/A (Riftbound France) + compétitifs OpenRift
  const shown = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const rank = { S: 0, A: 1, competitive: 2 };
    return events
      .filter(e => e.date && e.date <= today)
      .filter(e => scope === 'all' || rank[e.tier] != null)
      .filter(e => zone === 'ALL' || e.zone === zone)
      .filter(e => scope === 'all' || e.src?.includes('rfr') || details[e.id] || e.decks || e.top8?.length)
      .sort((a, b) => b.date.localeCompare(a.date) || (rank[a.tier] ?? 9) - (rank[b.tier] ?? 9) || (b.players || 0) - (a.players || 0));
  }, [events, details, scope, zone]);

  const sel = useMemo(() => {
    const want = selSlug && shown.find(e => normSlug(e.slug) === normSlug(selSlug));
    return want || shown[0] || null;
  }, [shown, selSlug]);
  const detail = sel ? details[sel.id] : null;
  const rows = useMemo(() => mondeRows(byZone, winRates, zone, detail?.metagame || []), [byZone, winRates, zone, detail]);
  const zones = useMemo(() => {
    const z = ['ALL', 'EU', 'US', 'AS', 'OC', 'OTHER'].filter(z => z === 'ALL' || (byZone[z]?.n || 0) > 0);
    return z;
  }, [byZone]);

  const openEvent = async (ev) => {
    setSelSlug(ev.slug);
    setSub('tournoi');
    setErr(null);
    if (!details[ev.id] && canRefresh()) {
      setBusySlug(ev.slug);
      const r = await refreshWorldEvent(ev.slug);
      setBusySlug(null);
      if (!r.ok) setErr(r.message || r.reason);
    }
  };

  const openDeck = async (slug) => {
    setDeckSlug(slug);
    setErr(null);
    if (!decks[slug] && canRefresh()) {
      setDeckBusy(true);
      const r = await refreshWorldDeck(slug);
      setDeckBusy(false);
      if (!r.ok) setErr(r.message || r.reason);
    }
  };

  const deckEntry = deckSlug ? decks[deckSlug] : null;
  const toggleWinrates = (on) => { setWinratesOn(on); writeWinratesOn(on); };

  if (!events.length) {
    return (
      <div className="a-empty" style={{ gridColumn: '1 / -1' }}>
        <span className="a-tag"><span className="a-unskew">{tx('MONDE')}</span></span>
        <h2>{tx('Tournois publics')}</h2>
        <p>{tx('Les résultats des tournois publics (RiftAtlas, Riftbound France, OpenRift) apparaîtront ici après une première lecture, depuis l’app PC.')}</p>
        <p><MondeRefresh /></p>
      </div>
    );
  }

  return (
    <>
      <div className="wm-list">
        <div className="jp-h" style={{ marginBottom: 8 }}>{tx('DERNIERS TOURNOIS')} <span>{(monde?.credits || []).join(' · ')}</span></div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          {[['major', tx('Majeurs')], ['all', tx('Tous')]].map(([k, l]) => (
            <button key={k} type="button" className="a-btn ghost" style={{ padding: '5px 10px', fontSize: 12, outline: scope === k ? '1px solid #16e0ff' : 'none' }} onClick={() => setScope(k)}><span className="a-unskew">{l}</span></button>
          ))}
          <span className="jp-src" style={{ alignSelf: 'center' }}>{zone !== 'ALL' && ZONE_LABELS[zone] ? ZONE_LABELS[zone]() : tx('Monde')}</span>
        </div>
        {shown.slice(0, 40).map(e => {
          const win = (details[e.id]?.top8 || e.top8 || []).find(t => t.rank === 1);
          const lid = win?.legend ? legendIdByName(win.legend) : null;
          return (
            <button type="button" key={e.id} className={`wmev${sel?.id === e.id ? ' on' : ''}`} onClick={() => openEvent(e)}>
              <b>{e.tier === 'S' || e.tier === 'A' ? `[${e.tier}] ` : ''}{e.name}</b>
              <span className="jp-src">
                {dateFr(e.date)}
                {e.zone && e.zone !== 'OTHER' ? ` · ${ZONE_LABELS[e.zone] ? ZONE_LABELS[e.zone]() : e.zone}` : ''}
                {e.players ? ` · ${e.players} ${tx('joueurs')}` : ''}
                {busySlug === e.slug ? ` · ${tx('lecture…')}` : ''}
              </span>
              {win && (
                <span className="jp-src" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {lid && <Pp id={lid} cls="sm" />}
                  🏆 {win.player}{win.legend ? ` · ${String(win.legend).split(',')[0]}` : ''}
                </span>
              )}
            </button>
          );
        })}
        {!shown.length && <p className="a-where">{tx('Aucun tournoi avec résultats pour ce filtre.')}</p>}
      </div>
      <div className="wm-detail">
        <Tabs
          tabs={[['meta', tx('Métagame')], ['tournoi', sel ? sel.name : tx('Tournoi')]]}
          value={sub} onChange={setSub} ariaLabel={tx('Volet monde')}
        />
        {err && <p className="a-where">{tx('Lecture refusée : {m}', { m: err })}</p>}
        {sub === 'meta' && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '10px 0', alignItems: 'center' }}>
              {zones.map(z => (
                <button key={z} type="button" className={`a-btn ghost${zone === z ? '' : ''}`} style={{ padding: '5px 10px', fontSize: 12, outline: zone === z ? '1px solid #16e0ff' : 'none' }} onClick={() => setZone(z)}>
                  <span className="a-unskew">{ZONE_LABELS[z] ? ZONE_LABELS[z]() : z}</span>
                </button>
              ))}
              <span style={{ flex: 1 }} />
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, color: '#9aa1ad', cursor: 'pointer' }}>
                <input type="checkbox" checked={winratesOn} onChange={(e) => toggleWinrates(e.target.checked)} />
                {tx('Win rates')}
              </label>
            </div>
            <div className="wm-metagame">
              {rows.slice(0, 20).map(r => {
                const lid = legendIdByName(r.name);
                const wr = winratesOn ? (r.winrate != null ? r.winrate : r.atlWinrate) : null;
                return (
                  <div className="wmrow" key={r.name}>
                    {lid ? <Pp id={lid} cls="sm" /> : <span className="wm-nopic" />}
                    <b className="wm-nm" title={r.name}>{r.name}</b>
                    <span className="wmbar"><i style={{ width: `${Math.min(100, (r.share || 0) * 100)}%` }} /></span>
                    <span className="jp-mono cy">{r.share != null ? `${Math.round(r.share * 1000) / 10}%` : '—'}</span>
                    <span className="jp-mono pk" title={r.winSrc === 'ort' ? tx('Win rate calculé sur les mieux classés (Top {n}) — taux indicatif.', { n: detail?.standingsSample || 200 }) : tx('Win rate riftatlas')}>
                      {wr != null ? `${Math.round(wr * 100)}%` : '—'}{r.winSrc === 'ort' ? ' *' : ''}
                    </span>
                  </div>
                );
              })}
              {!rows.length && <p className="a-where">{tx('Pas encore de représentation pour cette zone.')}</p>}
            </div>
            <p className="jp-src" style={{ marginTop: 8 }}>
              {tx('n = {n} joueurs lus', { n: (byZone[zone]?.n || 0) })}
              {winratesOn && ' · * '}{winratesOn && tx('Top {n} : échantillon des mieux classés, taux indicatif', { n: detail?.standingsSample || 200 })}
            </p>
          </>
        )}
        {sub === 'tournoi' && sel && (
          <>
            <div className="jp-h" style={{ margin: '10px 0 2px' }}>{sel.name}</div>
            <p className="jp-src" style={{ margin: '0 0 10px' }}>
              {dateFr(sel.date)}
              {sel.players ? ` · ${sel.players} ${tx('joueurs')}` : ''}
              {sel.url ? <> · <a href={sel.url} target="_blank" rel="noreferrer" style={{ color: '#16e0ff' }}>{(sel.src || []).join('+')} ↗</a></> : null}
            </p>
            {(detail?.legends || []).length > 0 && (() => {
              const lg = [...detail.legends].sort((x, y) => y.count - x.count);
              const tot = lg.reduce((n, l) => n + l.count, 0) || 1;
              return (
                <>
                  <div className="jp-h" style={{ margin: '10px 0 6px' }}>{tx('LÉGENDES JOUÉES')} <span>{detail.src === 'rfr' ? tx('{n} decks publiés', { n: tot }) : tx('{n} joueurs', { n: tot })}</span></div>
                  <div className="wm-metagame">
                    {lg.slice(0, 12).map(l => {
                      const lid = legendIdByName(l.name);
                      return (
                        <div className="wmrow" key={l.name}>
                          {lid ? <Pp id={lid} cls="sm" /> : <span className="wm-nopic" />}
                          <b className="wm-nm" title={l.name}>{l.name}</b>
                          <span className="wmbar"><i style={{ width: `${Math.min(100, (l.count / tot) * 100)}%` }} /></span>
                          <span className="jp-mono cy">{Math.round((l.count / tot) * 1000) / 10}%</span>
                          <span className="jp-mono">{l.count}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
            {(detail?.top8 || sel.top8 || []).length > 0 && (
              <>
                <div className="jp-h" style={{ margin: '12px 0 6px' }}>{tx('MEILLEURS PLACEMENTS')}</div>
                <div className="wm-top8">
                  {(detail?.top8 || sel.top8).map((t, i) => {
                    const lid = t.legend ? legendIdByName(t.legend) : null;
                    return (
                      <div className="wmrow" key={i}>
                        <span className="jp-mono">#{t.rank ?? i + 1}</span>
                        {lid ? <Pp id={lid} cls="sm" /> : <span className="wm-nopic" />}
                        <b className="wm-nm">{t.player}</b>
                        <span className="jp-src">{t.legend || ''}</span>
                        {t.deckSlug && <button type="button" className="a-btn ghost" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => openDeck(t.deckSlug)}>{tx('LISTE')}</button>}
                        <span className="jp-mono cy">{t.record || ''}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {Array.isArray(detail?.decks) && detail.decks.length > 0 && (
              <>
                <div className="jp-h" style={{ margin: '12px 0 6px' }}>{tx('DECKLISTS PUBLIÉES')} <span>{detail.decks.length}</span></div>
                <div className="wm-top8">
                  {detail.decks.slice(0, 40).map(d => (
                    <div className="wmrow" key={d.slug}>
                      <span className="jp-mono">#{d.placementNum ?? '—'}</span>
                      <b className="wm-nm">{d.legendName}</b>
                      <span className="jp-src">{d.playerName}</span>
                      <button type="button" className="a-btn ghost" style={{ padding: '3px 8px', fontSize: 11 }} disabled={deckBusy && deckSlug === d.slug} onClick={() => openDeck(d.slug)}>
                        {deckSlug === d.slug && deckBusy ? tx('lecture…') : tx('LISTE')}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {!detail && !err && <p className="a-where">{busySlug === sel.slug ? tx('Lecture du tournoi…') : tx('Sélectionne un tournoi pour lire son détail.')}</p>}
          </>
        )}
        {deckEntry && (
          <div className="wm-deck" style={{ marginTop: 14, borderTop: '1px solid #272c36', paddingTop: 10 }}>
            <div className="jp-h" style={{ marginBottom: 4 }}>{deckEntry.title || deckSlug}</div>
            <p className="jp-src" style={{ margin: '0 0 8px' }}>
              {deckEntry.tournamentContext || ''}
              {deckEntry.priceTotal != null ? ` · ${euro(deckEntry.priceTotal)}` : ''}
              {' · '}{deckEntry.cards.reduce((s, c) => s + c.quantity, 0)} {tx('cartes')}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
              {deckEntry.cards.map((c, i) => (
                <span key={i} className="jp-chip" title={`${c.name} (${c.section || ''})`}>{c.quantity > 1 ? `×${c.quantity} ` : ''}{c.name}</span>
              ))}
            </div>
            {org && wishlist && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="a-btn ghost" style={{ padding: '7px 10px', fontSize: 12 }} onClick={() => worldMissingToWishes(deckEntry, owned || new Map(), prices || {}, wishlist, notify)}>♥ {tx('MANQUANTES')}</button>
                <button type="button" className="a-btn" style={{ padding: '7px 10px', fontSize: 12 }} onClick={() => copyWorldDeck(org, deckEntry, notify)}>{tx('COPIER')}</button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
