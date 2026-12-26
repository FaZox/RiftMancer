import { readPlayStyle } from '../../lib/playStyle.js';
import React, { useEffect, useMemo, useState } from 'react';

import UniverseThreshold from './UniverseThreshold.jsx';

import { readSkip, writeSkip, recentDistinct, shouldShowThreshold, readLastShown, markShownToday, dayKey } from '../../lib/threshold.js';

import { peekRequest } from '../../lib/navRequest.js';

import { openingDeckSession, readPinnedDeck, writePinnedDeck, readNextEvent, nextEventLabel } from '../../lib/arena.js';

import { collectionSummary, valueOnDay, lastDays } from '../../lib/collectionStats.js';

import { allCards } from '../../lib/catalog.js';

import { legendReferences } from '../../lib/legends.js';

import { estimateText, usePrices, stacksValue, valueHistory } from '../../lib/prices.js';

import { computeStats } from '../../lib/matchStats.js';

import { legendName } from '../matches/MatchesView.jsx';

/**
 * Monte l'écran d'ouverture « Le Seuil » au-dessus de l'app (PLAN-ouverture-seuil.md
 * § 4, PLAN-mobile-univers.md § 2.3) : à chaque lancement terminé, sauf si la case
 * « ouvrir directement sur mon dernier univers » est cochée (rf_seuil_skip), s'il n'y a
 * aucune carte (Welcome / NoCards passent avant), ou si l'app est ouverte par une
 * demande précise (navRequest).
 *
 * Calcule toutes les données (résumé collection, 5 derniers ajouts, deck à l'ouverture,
 * decks épinglables) et rend <UniverseThreshold /> quand c'est le moment.
 *
 *   <ThresholdGate c={controller} mobile onNavigate={(u) => …} />
 *
 * onNavigate(universe) doit poser l'univers (setUniverse) et sa page d'accueil.
 */
export default function ThresholdGate({ c, mobile = false, onNavigate }) {
  const { prices, history } = usePrices();
  const [show, setShow] = useState(null); // null = pas encore décidé, true/false ensuite
  const [pinTick, setPinTick] = useState(0);

  // Seed du lancement (date + heure) : la « Légende au hasard » change à chaque
  // lancement mais reste la même pendant toute la session.
  const seed = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}-${d.getHours()}`;
  }, []);

  const ready = !c.isLoading && !c.startupError;
  const totalCopies = c.collection.totalCopies || 0;

  useEffect(() => {
    if (!ready || show !== null) return;
    const today = dayKey();
    const visible = shouldShowThreshold({ skip: readSkip(), hasCards: totalCopies > 0, pendingNav: !!peekRequest(), lastShown: readLastShown(), today });
    if (visible) markShownToday(undefined, today);
    setShow(visible);
  }, [ready, show, totalCopies]);

  const catalog = useMemo(() => (ready ? allCards() : []), [ready]);
  const legendRefs = useMemo(() => [...legendReferences(catalog.filter((x) => x.type === 'legend')).values()], [catalog]);

  const pts = useMemo(() => lastDays(valueHistory(history), 30), [history]);
  const coverage = useMemo(() => (prices ? stacksValue(prices, c.scannedCards) : null), [prices, c.scannedCards]);
  const value = coverage?.priced ? coverage.value : null;
  const summary = useMemo(() => collectionSummary(c.scannedCards, {
    catalogSize: catalog.length,
    value,
    copies: c.collection.copies,
    valueAt: pts.length
      ? (t) => valueOnDay(pts, t)
      : null,
  }), [c.scannedCards, catalog.length, value, c.collection.copies, pts]);

  const recent = useMemo(() => (ready ? recentDistinct(c.collection.copies, undefined, 5) : []), [ready, c.collection.copies]);

  const deckOptions = useMemo(() => {
    if (!ready) return [];
    const byDeck = new Map(computeStats(c.matches.items).byDeck.map((r) => [r.key, r]));
    return c.decks.items
      .filter((d) => !d.deleted)
      .map((d) => {
        const r = byDeck.get(d.id);
        return { id: d.id, name: d.name, legendId: d.legendId || null, legendLabel: d.legendId ? legendName(d.legendId) : '', wins: r?.win || 0, losses: r?.loss || 0 };
      });
  }, [ready, c.decks.items, c.matches.items]);

  const opening = useMemo(() => {
    if (!ready) return null;
    return openingDeckSession({ decks: c.decks.items, matches: c.matches.items, legends: legendRefs, seed });
    // pinTick : re-lus après un épinglage depuis la pastille « ⇄ »
  }, [ready, c.decks.items, c.matches.items, legendRefs, seed, pinTick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready || show !== true || !opening) return null;

  return (
    <UniverseThreshold
      mobile={mobile}
      lastUniverse={c.universeRef.current === 'jeux' ? 'jeux' : 'collection'}
      summary={{ ...summary, valueText: estimateText(coverage) }}
      recent={recent}
      opening={opening}
      openingLegendLabel={opening.legendId ? legendName(opening.legendId) : ''}
      pinnedId={readPinnedDeck()}
      deckOptions={deckOptions}
      nextEventLabel={nextEventLabel(readNextEvent(undefined, readPlayStyle()), Date.now())}
      onChoose={(u, { remember }) => { writeSkip(remember); onNavigate(u); }}
      onPin={(v) => { writePinnedDeck(v); setPinTick((n) => n + 1); }}
      onDone={() => setShow(false)}
    />
  );
}
