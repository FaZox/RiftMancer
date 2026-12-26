// @needs-private-files (scripts/run-tests.mjs: set aside in a public copy of the repository)
// PLAN-tournois-monde.md § 8.2 : lignes de la liste Tournois, vainqueur, parts de
// légendes, decks publiés, résumé d'une decklist face à la collection (par oracle).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';

const T = await import('../src/lib/worldTournaments.js');

const P = await import('../src/lib/prices.js');
const W = await import('../src/lib/worldSources.js');
const { ownedByOracle } = await import('../src/lib/friendLists.js');
const { groupKey } = await import('../src/lib/cardsBrowser.js');

const { loadCatalog } = await import('./helpers.mjs');
const m = await loadCatalog();   // vrai catalogue pour rfrIdToCardId (comme le test rfrCodeToDeck)

const fx = (name) => readFileSync(new URL(`./fixtures/monde/${name}`, import.meta.url), 'utf8');
const FX = {
  budapest: fx('rfr-tournoi-budapest-2026-12-01.html'),
  deck: fx('rfr-deck-345106-2026-11-30.html'),
};
const TODAY = '2026-12-01';
const getCard = (id) => m.getCardData(id);

// ─── 1. tournamentRows ───────────────────────────────────────────────────────

test('tournamentRows : exclut futur / sans date / local ; garde S, A, competitive passés ; tri date desc puis tier ; filtre zone', () => {
  const events = [
    { id: 'rfr:chengdu', slug: 'chengdu', name: 'Chengdu', date: '2026-11-29', tier: 'A', zone: 'AS', players: 112 },
    { id: 'rfr:bud', slug: 'bud', name: 'Budapest', date: '2026-11-28', tier: 'S', zone: 'EU', players: 545, top8: [{ rank: 1, player: 'PoW Kapi', legend: 'Ornn, Fire Below the Mountain', deckSlug: 's5-chengdu-1st-your-lillia' }] },
    { id: 'ort:lille', slug: 'lille', name: 'Nexus Open Lille', date: '2026-11-16', tier: 'competitive', zone: 'EU', players: 64 },
    { id: 'rfr:local', slug: 'local', name: 'Local', date: '2026-11-20', tier: 'local', zone: 'EU' },        // local exclu
    { id: 'rfr:futur', slug: 'futur', name: 'Futur', date: '2026-12-13', tier: 'S', zone: 'EU' },            // futur exclu
    { id: 'rfr:nodate', slug: 'nodate', name: 'Sans date', tier: 'S', zone: 'EU' },                          // sans date exclu
    { id: 'rfr:us', slug: 'us', name: 'Sacramento', date: '2026-11-02', tier: 'S', zone: 'US', players: 755 },  // sans résultats exclu
  ];
  const details = {
    'rfr:chengdu': { src: 'rfr', date: '2026-11-29', legends: [{ name: 'Vex', count: 14 }], decks: [] },
    'ort:lille': { src: 'ort', date: '2026-11-16', legends: [{ name: 'Riven, The Exile', count: 19 }], decks: [] },
  };
  const rows = T.tournamentRows(events, details, { today: TODAY });
  assert.deepEqual(rows.map(r => r.event.slug), ['chengdu', 'bud', 'lille']);
  assert.equal(rows[1].hasDetail, false);           // vainqueur du top8, pas de détail
  assert.deepEqual(rows[1].legends3, []);           // pas de pastilles sans détail
  assert.equal(rows[1].winner.player, 'PoW Kapi');
  assert.equal(rows[0].winner, null);                // détail avec légendes, pas de vainqueur connu
  assert.equal(rows[2].event.tier, 'competitive');
  // filtre zone + période
  assert.deepEqual(T.tournamentRows(events, details, { today: TODAY, zone: 'EU' }).map(r => r.event.slug), ['bud', 'lille']);
  assert.deepEqual(T.tournamentRows(events, details, { today: TODAY, days: 10 }).map(r => r.event.slug), ['chengdu', 'bud']);
  // même date : S avant A
  const sameDate = T.tournamentRows([
    { id: 'rfr:a', slug: 'a', name: 'A', date: '2026-11-28', tier: 'A', zone: 'EU', top8: [{ rank: 1, player: 'X' }] },
    { id: 'rfr:s', slug: 's', name: 'S', date: '2026-11-28', tier: 'S', zone: 'EU', top8: [{ rank: 1, player: 'Y' }] },
  ], {}, { today: TODAY });
  assert.deepEqual(sameDate.map(r => r.event.slug), ['s', 'a']);
});

// ─── 2. winnerOf ─────────────────────────────────────────────────────────────

test('winnerOf : rang 1 des decks du détail ; repli top8 ; slug hors forme [a-z0-9-]{5,120} → deckSlug null', () => {
  const ev = { top8: [{ rank: 1, player: 'PoW Kapi', legend: 'Ornn, Fire Below the Mountain', deckSlug: 's5-chengdu-city-challenge-2026-11-29-1st-your-lillia' }] };
  const det = { decks: [{ slug: 'deck-ornn-fire-below-the-mountain-369328', playerName: 'PoW Kapi', legendName: 'Ornn, Fire Below the Mountain', placementNum: 1 }] };
  const w = T.winnerOf(ev, det);
  assert.equal(w.player, 'PoW Kapi');
  assert.equal(w.legend, 'Ornn, Fire Below the Mountain');
  assert.equal(w.deckSlug, 'deck-ornn-fire-below-the-mountain-369328');
  // repli top8 : le slug de City Challenge (sans « deck- ») est lisible aussi
  const w2 = T.winnerOf(ev, null);
  assert.equal(w2.player, 'PoW Kapi');
  assert.equal(w2.deckSlug, 's5-chengdu-city-challenge-2026-11-29-1st-your-lillia');
  // slug vraiment invalide → jamais lu
  const w3 = T.winnerOf({ top8: [{ rank: 1, player: 'X', deckSlug: '../etc/passwd' }] }, null);
  assert.equal(w3.deckSlug, null);
  assert.equal(T.winnerOf({ top8: [] }, { decks: [] }), null);
});

// ─── 3. eventLegendShares ────────────────────────────────────────────────────

test('eventLegendShares : tri desc (D3), parts sur Σ decks ; fieldLegends prioritaire avec sample « field »', () => {
  const bud = W.parseFrTournament(FX.budapest);
  const detail = {
    legends: Object.entries(bud.legendCounts).map(([name, count]) => ({ name, count, sample: 'decks' })),
    decks: bud.decks,
  };
  const shares = T.eventLegendShares(detail);
  assert.equal(shares.sample, 'decks');
  assert.equal(shares.total, 67);
  assert.deepEqual(shares.legends.slice(0, 5).map(l => [l.name, l.count]), [
    ['Nasus, Curator of the Sands', 30],
    ['Orianna, Lady of Clockwork', 20],
    ['Poppy, Keeper of the Hammer', 7],
    ['Mordekaiser, Iron Revenant', 6],
    ['Ornn, Fire Below the Mountain', 4],
  ]);
  assert.ok(Math.abs(shares.legends[0].share - 30 / 67) < 1e-9);
  // champ complet OpenRift joint → prioritaire
  const fieldDetail = {
    legends: detail.legends,
    fieldLegends: [{ name: 'Nasus, Curator of the Sands', count: 61, sample: 'field' }],
    fieldTotal: 545,
  };
  const f = T.eventLegendShares(fieldDetail);
  assert.equal(f.sample, 'field');
  assert.equal(f.total, 545);
  assert.equal(f.legends[0].name, 'Nasus, Curator of the Sands');
  assert.deepEqual(T.eventLegendShares(null), { sample: null, total: 0, legends: [] });
});

// ─── 4. topDecks ─────────────────────────────────────────────────────────────

test('topDecks : 8 premiers par placementNum, null en dernier, repli top8', () => {
  const detail = { decks: [
    { slug: 'deck-ccccc-000003', playerName: 'C', legendName: 'L3', placementNum: 17 },
    { slug: 'deck-aaaaa-000001', playerName: 'A', legendName: 'L1', placementNum: 1 },
    { slug: 'deck-eeeee-000004', playerName: 'E', legendName: 'L5', placementNum: null },
    { slug: 'deck-bbbbb-000002', playerName: 'B', legendName: 'L2', placementNum: 6 },
  ] };
  const out = T.topDecks(null, detail);
  assert.deepEqual(out.map(d => d.slug), ['deck-aaaaa-000001', 'deck-bbbbb-000002', 'deck-ccccc-000003', 'deck-eeeee-000004']);
  assert.equal(out.at(-1).rank, null);
  assert.equal(out.length, 4);
  // repli top8 (trié par rang, null en dernier)
  const fromTop8 = T.topDecks({ top8: [{ rank: 2, player: 'X', legend: 'Y', deckSlug: 'deck-x-123456' }, { rank: 1, player: 'Z', legend: 'W', deckSlug: 'Bad Slug!' }] }, null, 8);
  assert.deepEqual(fromTop8.map(d => d.player), ['Z', 'X']);
  assert.equal(fromTop8[0].slug, null);       // slug invalide → jamais lu
  assert.equal(fromTop8[1].slug, 'deck-x-123456');
  assert.equal(T.topDecks(null, null).length, 0);   // ni détail ni top8 → rien
});

// ─── 5-6. deckCollectionSummary (catalogue réel, fixture deck 345106) ────────

test('deckCollectionSummary : collection vide → missing = total ; complète → complete ; prix factice → unpriced ; carte inconnue → unknown', () => {
  const deck = W.parseFrDeck(FX.deck);
  const empty = T.deckCollectionSummary(deck, new Map(), {}, getCard);
  assert.equal(empty.total, 66);        // légende + champion + main 39 + runes 12 + champs 3 + side 10
  assert.equal(empty.unknown, 0);
  assert.equal(empty.missing, empty.total, 'rien possédé → tout manque');
  assert.equal(empty.complete, false);
  assert.equal(empty.unpriced, 66, 'sans cache de prix : tout est sans prix');
  // collection complète → complete (chaque carte en quantité suffisante)
  const full = empty.cards.reduce((stock,c) => stock.set(c.cardId,(stock.get(c.cardId)||0)+c.quantity), new Map());
  const done = T.deckCollectionSummary(deck, full, {}, getCard);
  assert.equal(done.missing, 0);
  assert.equal(done.complete, true);
  // cache de prix factice : 2 cartes à 1 €, le reste sans prix
  const priced = T.deckCollectionSummary(deck, new Map(), { cards: {
    [empty.cards[0].cardId]: [1, null, null, null, null, null, null, null],
    [empty.cards[1].cardId]: [1, 2, null, null, null, null, null, null],
  } }, getCard);
  const q0 = empty.cards[0].quantity;
  const q1 = empty.cards[1].quantity;
  assert.ok(Math.abs(priced.price - (q0 * 1 + q1 * 1)) < 1e-9);
  assert.equal(priced.unpriced, 66 - q0 - q1);
  assert.ok(priced.unpriced > 0);
  assert.ok(Math.abs(priced.missingCost - priced.price) < 1e-9, 'tout manque → coût = prix');
  // code avec des entrées hors catalogue → unknown
  const ghost = T.deckCollectionSummary({ code: 'L:xxx-999-166|M:yyy-001-166.2|S:zzz-002-166.1' }, new Map(), {}, getCard);
  assert.equal(ghost.total, 4);
  assert.equal(ghost.unknown, 4);
  assert.deepEqual(ghost.cards, []);
  assert.equal(ghost.complete, false);
});

test('deckCollectionSummary : side inclus par défaut, exclu avec includeSide:false ; comptage par oracle (Q1) ; ownedByOracle', () => {
  const deck = W.parseFrDeck(FX.deck);
  const withSide = T.deckCollectionSummary(deck, new Map(), {}, getCard);
  const noSide = T.deckCollectionSummary(deck, new Map(), {}, getCard, { includeSide: false });
  assert.equal(withSide.total - noSide.total, 10, 'le side compte (10 cartes)');
  // carte possédée dans une AUTRE impression de la même carte (lien oracle / groupe) → possédée (Q1)
  // ogn-166-298 (rune ×9) a l'impression alternative ogn-166a-298 dans le catalogue
  const groups = ownedByOracle([{ cardData: getCard('ogn-166a-298'), quantity: 9 }]);
  const oracleOwned = (cardId) => groups.get(groupKey(getCard(cardId))) || 0;
  const byGroup = T.deckCollectionSummary(deck, oracleOwned, {}, getCard);
  assert.equal(byGroup.unknown, 0);
  const rune = byGroup.cards.find(c => c.cardId === 'ogn-166-298');
  assert.equal(rune.missing, 0, 'possédée par son autre impression (Q1)');
  assert.equal(rune.owned, 9);
  assert.equal(withSide.cards.find(c => c.cardId === 'ogn-166-298').missing, 9, 'comptage exact : les 9 manquent sans l’oracle');
  // ownedByOracle : les impressions d'une même carte sommées sous groupKey
  const stacks = [
    { cardData: { id: 'ogn-089-298', code: 'OGN-089/298', set: 'OGN' }, quantity: 1 },
    { cardData: { id: 'ogn-089a-298', code: 'OGN-089a/298', set: 'OGN' }, quantity: 2 },
  ];
  const summed = ownedByOracle(stacks);
  assert.equal(summed.size, 1);
  assert.equal([...summed.values()][0], 3);
});

// ─── 7. deckCollectionSummary : prix de l'impression normale (jamais promo / illu alternative) ──

test('deckCollectionSummary : une impression variante de la liste est tarifée comme la carte normale', () => {

  // basePrintOf : impression normale trouvée par repli sur l'id sans lettre de variante
  assert.equal(P.basePrintOf('ogn-166a-298')?.id, 'ogn-166-298');
  assert.equal(P.basePrintOf('ogn-166-298'), null, 'la carte normale n’a pas de variante à résoudre');

  // la liste contient l'impression alternative ogn-166a-298 (×2)
  const deck = { code: 'M:ogn-166a-298.2' };
  // la variante a son propre prix Cardmarket (42 €) et la carte normale a aussi un prix promo (99 €) : aucun des deux ne doit servir
  const prices = {
    cards: {
      'ogn-166-298': [5, null, null, null, null, null, null, null],
      'ogn-166a-298': [42, null, null, null, null, null, null, null],
    },
    promo: { 'ogn-166-298': [99, null, 1] },
  };
  const sum = T.deckCollectionSummary(deck, new Map(), prices, getCard);
  assert.equal(sum.cards.length, 1);
  assert.equal(sum.cards[0].cardId, 'ogn-166a-298', 'l’affichage garde l’impression de la liste');
  assert.equal(sum.cards[0].unit, 5, 'prix de la carte normale, pas 42 € (illu alt.) ni 99 € (promo)');
  assert.equal(sum.price, 10);
  assert.equal(sum.unpriced, 0);
});

test('defaultTournament : le plus récent avec des decks lus, sinon avec des listes, sinon le premier', () => {
  const row = (id, decks, top8 = []) => ({ event: { id, top8 }, detail: decks ? { decks } : null, published: decks?.length || 0 });
  const bare = row('bare', null, [{ rank: 1, player: 'A' }]);
  const listed = row('top8', null, [{ rank: 1, player: 'B', deckSlug: 'deck-12345' }]);
  const read = row('read', [{ placementNum: 1, playerName: 'C', slug: 'deck-67890' }]);
  assert.equal(T.hasDecklists(bare), false);
  assert.equal(T.hasDecklists(listed), true);
  assert.equal(T.defaultTournament([bare, listed, read]).event.id, 'read');
  assert.equal(T.defaultTournament([bare, listed]).event.id, 'top8');
  assert.equal(T.defaultTournament([bare]).event.id, 'bare');
  assert.equal(T.defaultTournament([]), null);
});

test('deckCollectionSummary consumes main/side stock once across admissible impressions', () => {
  const deck={code:'M:ogn-066-298.2|S:ogn-066-298.1'};
  const summary=T.deckCollectionSummary(deck,new Map([['ogn-066-298',2]]),{},getCard);
  assert.equal(summary.total,3);
  assert.equal(summary.missing,1);
  assert.equal(summary.cards.reduce((n,c)=>n+c.owned,0),2);
  assert.equal(T.deckCollectionSummary(deck,new Map([['ogn-066-298',2]]),{},getCard,{includeSide:false}).missing,0);
  const variants={code:'M:ogn-166-298.2|S:ogn-166a-298.1'};
  const stocks=ownedByOracle([{cardData:getCard('ogn-166-298'),quantity:1},{cardData:getCard('ogn-166a-298'),quantity:1}]);
  const sum=T.deckCollectionSummary(variants,id=>stocks.get(groupKey(getCard(id)))||0,{},getCard);
  assert.equal(sum.total,3);
  assert.equal(sum.missing,1);
  assert.equal(sum.cards.reduce((n,c)=>n+c.owned,0),2);
});
