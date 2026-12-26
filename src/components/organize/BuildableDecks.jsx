import { useLocalOption } from './DeckLibrary.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { availabilityOf, indexDeckStock, stockKey } from '../../lib/deckAvailability.js';
import { buildableGroup, rankBuildable } from '../../lib/buildableDecks.js';
import { useMonde } from '../../lib/worldSources.js';
import { deckCollectionSummary } from '../../lib/worldTournaments.js';
import { basePrintOf, euro, unitPrice, usePrices } from '../../lib/prices.js';
import { legendKeysOfCard } from '../../lib/legendBrief.js';
import { loadLegendTips } from '../../lib/legendTips.js';
import { getPrefs } from '../../lib/uiPrefs.js';
import { t, locale } from '../../lib/i18n.js';
import { useBackHandler } from '../../lib/backButton.js';
import { useDialog } from '../common/Dialog.jsx';
import { legendIdByName } from '../jeux/bits.jsx';
import { LegendArt } from '../jeux/DuelPoster.jsx';
import StarterPicker from '../jeux/StarterPicker.jsx';
import { DeckTable } from '../jeux/deckTable.jsx';
import { copyAndOpenWorldDeck, MondeRefresh } from '../jeux/mondeViews.jsx';

const getCard = id => getMatcher().getCardData(id);

export default function BuildableDecks({ layout = 'pc', org, copies, collection, wishlist, notify, onBack, onOpenCard }) {
  const world = useMonde();
  const { prices } = usePrices();
  const { ask } = useDialog();
  const [guides, setGuides] = useState({});
  const [available, setAvailable] = useLocalOption('build.available', false);
  const [budget, setBudget] = useLocalOption('build.budget', '');
  const [difficulty, setDifficulty] = useLocalOption('build.difficulty', '');
  const [style, setStyle] = useLocalOption('build.style', '');
  const [selectedId, setSelectedId] = useState(null);
  const [tab, setTab] = useState(null);
  const lock = useRef(false);
  useEffect(() => { let active = true; loadLegendTips().then(value => { if (active) setGuides(value); }); return () => { active = false; }; }, []);
  const stock = useMemo(() => indexDeckStock(copies, { getCard, loans: org.loans.items }), [copies, org.loans.items]);
  const rows = useMemo(() => rankBuildable(Object.entries(world?.meta?.decks ?? {})
    .filter(([, entry]) => entry.code).map(([id, entry]) => ({ ...entry, id })), {
    stock, getCard, format: getPrefs().gameFormat,
    priceOf: id => {
      const price = unitPrice(prices, basePrintOf(id)?.id ?? id);
      return price == null ? null : Math.round(price * 100);
    },
    metadataOf: id => {
      const key = id && legendKeysOfCard(getCard(id)).find(k => guides[k]);
      return key ? { difficulty: guides[key].difficulty, style: guides[key].style } : {};
    },
  }), [world?.meta?.decks, stock, prices, guides]);
  const selected = rows.find(row => row.id === selectedId);
  const back = () => { if (selected) setSelectedId(null); else onBack(); };
  useBackHandler(true, back);
  const shown = rows.filter(row => (!available || (row.available && row.legalState === 'legal'))
    && (!budget || (row.costKnown && row.missingCost <= Math.round(Number(budget) * 100)))
    && (!difficulty || String(row.difficulty) === difficulty) && (!style || row.style === style));

  const groups = { ready: [], near: [], inspiration: [] };
  for (const row of shown) groups[buildableGroup(row)].push(row);
  const current = tab && groups[tab]?.length ? tab : Object.keys(groups).find(key => groups[key].length) ?? 'ready';
  const labels = { ready: t('decks.jouables_maintenant'), near: t('decks.a_1_5_exemplaires_pres'), inspiration: t('decks.pour_t_inspirer') };

  if (selected) {
    const { entry } = selected;
    const ownedOf = id => availabilityOf(stock.byGroup.get(stockKey(getCard(id), id))).free;
    const sum = deckCollectionSummary(entry, ownedOf, prices, getCard);
    const confirmCopy = async () => {
      if (lock.current) return;
      lock.current = true;
      try {
        if (await ask({ title: t('meta.copier_ce_deck'), message: selected.partial ? t('decks.la_composition_de_cette_liste_est') : entry.title })) {
          if (copyAndOpenWorldDeck(org, entry, notify)) onBack();
        }
      } finally { lock.current = false; }
    };
    const confirmWishes = async () => {
      if (lock.current) return;
      const add = selected.shortfalls.filter(row => row.quantity > (wishlist.byCard.get(row.cardId)?.quantity ?? 0));
      if (!add.length) return;
      lock.current = true;
      try {
        if (!await ask({
          title: t('decks.ajouter_ces_manques_aux_souhaits'),
          message: <ul>{add.map(row => <li key={row.cardId}>{row.quantity} × {getCard(row.cardId)?.name ?? row.cardId}</li>)}</ul>,
        })) return;
        for (const row of add) wishlist.setWanted(row.cardId, Math.max(row.quantity, wishlist.byCard.get(row.cardId)?.quantity ?? 0));
      } finally { lock.current = false; }
    };
    return <DeckTable layout={layout} entry={entry} sum={sum} slug={selected.id} org={org} wishlist={wishlist} notify={notify}
      prices={prices} ownedOf={ownedOf} onOpenCard={onOpenCard} onBack={back} backLabel={t('matchs.avec_mes_cartes')}
      onCopy={confirmCopy} onWishes={confirmWishes} />;
  }

  return <section className="play-tool buildable-view flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
    <header className="flex flex-wrap items-center gap-3">
      <button onClick={onBack} className="btn-ghost min-h-[44px]">{t('collection.retour')}</button>
      <h2 className="h-title text-xl">{t('matchs.avec_mes_cartes')}</h2>
      <MondeRefresh />
    </header>
    {world?.fetchedAt && <p className="text-sm">{t('decks.donnees_du', { date: new Date(world.fetchedAt).toLocaleDateString(locale()) })}</p>}
    {rows.length ? <>
      <div className="play-filters">
        <button type="button" className="play-check" aria-pressed={available} onClick={() => setAvailable(value => !value)}>
          <span aria-hidden="true">{available ? '✓' : ''}</span>{t('decks.disponibles_et_legaux')}
        </button>
        <label>{t('decks.budget')} <input className="input w-24" type="number" min="0" step="0.01" value={budget} onChange={e => setBudget(e.target.value)} /></label>
        {rows.some(row => row.difficulty) && <label>{t('meta.difficulte')} <select value={difficulty} onChange={e => setDifficulty(e.target.value)}><option value="">{t('matchs.toutes')}</option>{[1, 2, 3].map(n => <option key={n}>{n}</option>)}</select></label>}
        {rows.some(row => row.style) && <label>{t('decks.style')} <select value={style} onChange={e => setStyle(e.target.value)}><option value="">{t('nav.tous')}</option>{[...new Set(rows.map(row => row.style).filter(Boolean))].sort().map(key => <option key={key}>{key}</option>)}</select></label>}
        <button className="btn-ghost min-h-[44px]" onClick={() => { setTab(null); setAvailable(false); setBudget(''); setDifficulty(''); setStyle(''); }}>{t('decks.retirer_les_filtres')}</button>
      </div>
      <StarterPicker org={org} collection={collection} notify={notify} />
      {budget && <p className="text-sm">{t('decks.le_filtre_budget_ecarte_les_listes')}</p>}
      {!shown.length && <p>{t('decks.aucune_liste_ne_correspond_aux_filtres')}</p>}
      {shown.length > 0 && !groups.ready.length && !groups.near.length && <p>{t('decks.aucune_des_listes_analysees_n_est')}</p>}
      <div role="group" aria-label={t('matchs.avec_mes_cartes')} className="play-tabs">
        {Object.keys(groups).map(key => <button key={key} type="button" disabled={!groups[key].length} aria-pressed={current === key}
          onClick={() => setTab(key)}>{labels[key]} <span>{groups[key].length}</span></button>)}
      </div>
      <div className="buildable-grid">
        {groups[current].map(row => <button key={row.id} className="buildable-result" data-group={current} onClick={() => setSelectedId(row.id)}>
          <LegendArt id={legendIdByName(row.entry.legendName)} name={row.entry.legendName || ''} className="buildable-art" />
          <strong className="block">{row.entry.title || row.entry.legendName || row.id}</strong>
          <span className="buildable-meter" aria-hidden="true"><i style={{ width: `${row.total ? Math.min(100, 100 * row.usableCount / row.total) : 0}%` }} /></span>
          <span className="block text-sm">{row.source} · {t('decks.possedes_disponibles_sur', { owned: row.ownedCount, usable: row.usableCount, total: row.total || '—' })}</span>
          {row.missing > 0 && <span className="block text-sm">{t('decks.exemplaire_s_indisponible_s', { n: row.missing })}</span>}
          <span className="buildable-cost"><span data-state={row.legalState}>{row.partial ? t('matchs.liste_incomplete') : row.legalState === 'legal' ? t('decks.deck_legal') : t('meta.deck_illegal')}</span> {row.costKnown ? t('decks.estimation_des_manquantes', { price: euro(row.missingCost / 100) }) : t('collection.prix_incomplet')}</span>
        </button>)}
      </div>
    </> : <p>{t('decks.aucune_liste_en_cache_actualise_les')}</p>}
  </section>;
}
