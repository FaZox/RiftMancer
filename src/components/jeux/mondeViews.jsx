import React, { useEffect, useMemo, useState } from 'react';
import { onWorldEvent } from '../../lib/worldNav.js';

import { tx, locale } from '../../lib/i18n.js';

import { getMatcher } from '../../lib/cardMatcher.js';

import { useMonde, refreshWorld, rfrCodeToDeck } from '../../lib/worldSources.js';
import { notifyAfterRefresh } from '../../lib/actusNotify.js';

import { deckCollectionSummary } from '../../lib/worldTournaments.js';

import { euro } from '../../lib/prices.js';

import { getPrefs } from '../../lib/uiPrefs.js';

import { Grow, Src, Tabs } from './bits.jsx';

import { MondeTournois } from './mondeTournois.jsx';

import { MondeMetagame } from './mondeMetagame.jsx';

/**
 * Volets « Monde » des pages Jeux (PLAN-tournois-monde.md, maquette retenue
 * archive/maquettes/jeux/tournois-monde.html proposition 01 « Tableau de
 * résultats ») : données lues en lecture seule sur les pages publiques
 * whitelistées, mises en cache dans la couche « monde » du catalogue
 * (schema 2), donc partagées au téléphone à la synchro.
 *
 *   - MondeRefresh : date de la dernière lecture + bouton « Actualiser » (PC
 *     only), progression listes → détails → decklists ;
 *   - MondeMeta : coquille — sous-onglets Tournois / Métagame, sources et
 *     date de lecture (le contenu est dans mondeTournois.jsx / mondeMetagame.jsx).
 */

const canRefresh = () => !!(typeof window !== 'undefined' && window.riftboundDesktop?.content?.fetch && window.riftboundDesktop?.content?.install);

export const dateFr = (iso) => {
  if (!iso) return '—';
  const d = new Date(`${iso}T12:00:00`);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : iso;
};

/** Date sans l'année : « 28 nov. » (lignes de la liste, maquette .t2). */
export const dateShortFr = (iso) => {
  if (!iso) return '—';
  const d = new Date(`${iso}T12:00:00`);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) : iso;
};

/**
 * Date de la dernière lecture + « Actualiser » (PC only, main process reads the pages).
 * Pendant la lecture : progression « listes / détails / decklists » + compteur ; en cas
 * d'échec : le message du refus est affiché (jamais contourné), avec le bouton pour réessayer.
 */
export function MondeRefresh({ onDone, onError }) {
  const monde = useMonde();
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);   // { phase: 'listes'|'details'|'decks', done, total }
  const [error, setError] = useState(null);
  const at = monde?.fetchedAt ? Date.parse(monde.fetchedAt) : 0;
  const doRefresh = async () => {
    setBusy(true);
    setError(null);
    setProg({ phase: 'listes', done: 0, total: 0 });
    const r = await refreshWorld(undefined, { force: true, onProgress: setProg });
    setBusy(false);
    setProg(null);
    if (r.ok) {
      notifyAfterRefresh(r);   // PLAN-actus.md § 6.10
      onDone?.(r);
    }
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
          {prog.phase === 'details' ? tx('Détails des tournois…') : prog.phase === 'decks' ? tx('Decklists…') : prog.phase === 'images' ? tx('Vignettes…') : tx('Listes des sources…')}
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

/** Période de la liste Tournois (30 / 60 / 90 j), mémorisée sur l'appareil. */
export const DAYS_KEY = 'rf_monde_days';

export function readListDays(storage = globalThis.localStorage) {
  try { const v = Number(storage?.getItem(DAYS_KEY)); return [30, 60, 90].includes(v) ? v : 30; } catch { return 30; }
}

export function writeListDays(n, storage = globalThis.localStorage) {
  try { storage?.setItem(DAYS_KEY, String(n)); } catch { /* ignore */ }
}

export const ZONE_LABELS = { ALL: () => tx('Tous'), EU: () => tx('Europe'), US: () => tx('États-Unis'), AS: () => tx('Asie'), OC: () => tx('Océanie'), OTHER: () => tx('Autres') };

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

/**
 * « ♥ MANQUANTES » : les cartes du code rfr manquantes partent dans les Souhaits, avec le coût.
 * `ownedOf` = (cardId) => n par oracle (toutes impressions de la même carte ensemble, § 5.3) ;
 * la carte ajoutée est l'impression de la liste (décision § 11 Q1).
 */
export function worldMissingToWishes(entry, ownedOf, prices, wishlist, notify) {
  const getCard = (id) => getMatcher().getCardData(id);
  const sum = deckCollectionSummary(entry, ownedOf, prices, getCard);
  let n = 0;
  let cost = 0;
  for (const c of sum.cards) {
    if (c.missing > 0) {
      wishlist.setWanted(c.cardId, c.missing);
      n += c.missing;
      cost += c.missing * (c.unit || 0);
    }
  }
  notify?.(tx('{n} cartes manquantes ajoutées aux Souhaits ({cost}).', { n, cost: euro(cost) }), 'success');
}

/**
 * Onglet « Monde » de la Méta — coquille (PLAN § 6.1-6.2) : sous-onglets
 * Tournois / Métagame, sources, date de lecture et « Actualiser » à droite.
 * La bascule « Majeurs / Tous » disparaît : la liste ne montre que les
 * tournois avec résultats (S/A rfr + « competitive » OpenRift terminés).
 */
export function MondeMeta({ layout = 'pc', org, wishlist, notify, owned, prices, onOpenCard }) {
  const monde = useMonde();
  const events = useMemo(() => monde?.meta?.events || [], [monde]);
  const [sub, setSub] = useState('tournois');
  useEffect(() => onWorldEvent(() => setSub('tournois')), []);   // « Voir dans Tournois › » (Actus)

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
    <div className="wm-wrap">
      <div className="wm-sub">
        <Tabs
          tabs={[['tournois', tx('Tournois')], ['meta', tx('Métagame')]]}
          value={sub} onChange={setSub} ariaLabel={tx('Volet monde')}
        />
        <Grow />
        <Src>{tx('Sources')} <b>Riftbound France</b> · OpenRift · RiftAtlas</Src>
        <MondeRefresh />
      </div>
      {sub === 'tournois' ? (
        <MondeTournois layout={layout} org={org} wishlist={wishlist} notify={notify} owned={owned} prices={prices} onOpenCard={onOpenCard} />
      ) : (
        <MondeMetagame layout={layout} />
      )}
    </div>
  );
}
