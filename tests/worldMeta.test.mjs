// @needs-private-files (scripts/run-tests.mjs: set aside in a public copy of the repository)
// SPEC-sources-monde.md § 5 : zones, fusion des événements, agrégation par zone, win rates.
// Pur : aucune lecture réseau (les fixtures réelles sont lues dans le dossier fixtures/monde).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';

const M = await import('../src/lib/worldMeta.js');
const { countryToZone } = await import('../src/lib/worldRegions.js');
const W = await import('../src/lib/worldSources.js');

const fixture = (name) => readFileSync(new URL(`./fixtures/monde/${name}`, import.meta.url), 'utf8');

// ─── Zones (SPEC § 5.1) ───────────────────────────────────────────────────────

test('countryToZone : Europe, US (CA/MX inclus), Asie, Océanie, inconnu', () => {
  assert.equal(countryToZone('DE'), 'EU');
  assert.equal(countryToZone('fr'), 'EU');
  assert.equal(countryToZone('GB'), 'EU');
  assert.equal(countryToZone('US'), 'US');
  assert.equal(countryToZone('CA'), 'US');
  assert.equal(countryToZone('MX'), 'US');
  assert.equal(countryToZone('CN'), 'AS');
  assert.equal(countryToZone('JP'), 'AS');
  assert.equal(countryToZone('AU'), 'OC');
  assert.equal(countryToZone('NZ'), 'OC');
  assert.equal(countryToZone(null), 'OTHER');
  assert.equal(countryToZone(''), 'OTHER');
  assert.equal(countryToZone('XX'), 'OTHER');
});

// ─── Noms / slugs normalisés (SPEC § 4) ───────────────────────────────────────

test('normLegendName / legendKey : apostrophes ’ et \' équivalentes, casse ignorée', () => {
  assert.equal(M.normLegendName('Kai’Sa, Daughter of the Void'), "Kai'Sa, Daughter of the Void");
  assert.equal(M.legendKey('Kai’Sa'), M.legendKey("Kai'Sa"));
  assert.equal(M.legendKey('Master Yi, Wuju Bladesman'), M.legendKey('master yi  wuju bladesman'));
  assert.equal(M.normSlug('Europe Regional Championship!'), 'europe-regional-championship');
});

test('normTournamentName : « S5 X » et « X (2026-11-29) » se joignent', () => {
  assert.equal(M.normTournamentName('S5 Chengdu City Challenge'), M.normTournamentName('Chengdu City Challenge (2026-11-29)'));
});

// ─── mergeEvents : fusion par slug, puis par nom + date ───────────────────────

test('mergeEvents : fusion par slug normalisé, champs complétés, tri par date', () => {
  const events = M.mergeEvents({
    rfr: [{ slug: 'Europe-Regional-Championship', name: 'Europe Regional Championship 2026', date: '2026-11-08', countryCode: 'DE', tier: 'S', playerCount: 315, deckCount: 57, topDecks: [{ placementNum: 1, playerName: 'ASC Evansrhim', legendName: 'Kennen, Heart of the Tempest', slug: 'deck-kennen-345106', record: null }] }],
    ort: [{ slug: 'europe-regional-championship', name: 'Europe Regional Championship 2026', eventDate: '2026-11-08', country: 'DE', tier: 'premier', status: 'complete', playerCount: 315, deckCount: 57, topFinishes: [] }],
    atl: [{ slug: 'other-event', name: 'Other', date: '2026-11-20', players: 100, winner: 'X' }],
  });
  assert.equal(events.length, 2);
  const eu = events.find(e => e.slug === 'europe-regional-championship');
  assert.deepEqual(eu.src.sort(), ['ort', 'rfr']);
  assert.equal(eu.zone, 'EU');
  assert.equal(eu.country, 'DE');
  assert.equal(eu.players, 315);
  assert.equal(eu.top8.length, 1);
  assert.equal(eu.top8[0].player, 'ASC Evansrhim');
  assert.match(eu.url, /riftboundfrance\.fr/);
  assert.equal(events[0].slug, 'other-event'); // tri date décroissante
});

test('mergeEvents : jointure nom+date quand les slugs diffèrent', () => {
  const events = M.mergeEvents({
    atl: [{ slug: 'budapest-showdown-main-event', name: 'Budapest Showdown - Main event', date: '2026-11-28', players: 545 }],
    ort: [{ slug: 'budapest-showdown-main-event-2026-11-28', name: 'Budapest Showdown - Main event', eventDate: '2026-11-28', country: null, tier: 'competitive', playerCount: 545, deckCount: 536, topFinishes: [] }],
  });
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].src.sort(), ['atl', 'ort']);
  assert.equal(events[0].decks, 536);
});

// ─── Win rates (SPEC § 5.3) ───────────────────────────────────────────────────

test('winRateOf : (w + 0,5·d) / (w+l+d), seuils n ≥ 10 et w+l+d ≥ 50', () => {
  assert.equal(M.winRateOf({ n: 20, w: 40, l: 20, d: 0 }), 40 / 60);
  assert.equal(M.winRateOf({ n: 20, w: 30, l: 10, d: 20 }), (30 + 10) / 60);
  assert.equal(M.winRateOf({ n: 9, w: 100, l: 0, d: 0 }), null);   // trop peu de joueurs
  assert.equal(M.winRateOf({ n: 20, w: 20, l: 10, d: 0 }), null);   // moins de 50 parties
  assert.equal(M.winRateOf(null), null);
});

test('winRatesByZone : somme des records par zone, winrate null sous les seuils', () => {
  const details = {
    'ort:a': { zone: 'EU', legendRecords: { ornn: { name: 'Ornn', n: 6, w: 10, l: 4, d: 2 } } },
    'ort:b': { zone: 'EU', legendRecords: { ornn: { name: 'Ornn', n: 8, w: 12, l: 6, d: 0 } } },
    'ort:c': { zone: 'US', legendRecords: { ornn: { name: 'Ornn', n: 30, w: 60, l: 30, d: 10 } } },
  };
  const wr = M.winRatesByZone(details);
  const eu = wr.EU.legends.find(l => l.name === 'Ornn');
  assert.equal(eu.n, 14);
  assert.equal(eu.w, 22); assert.equal(eu.l, 10); assert.equal(eu.d, 2);
  assert.equal(eu.winrate, null); // 34 parties < 50 → « — » (SPEC § 5.3)
  const us = wr.US.legends.find(l => l.name === 'Ornn');
  assert.equal(us.winrate, (60 + 5) / 100);
});

// ─── Agrégation par zone sur les vraies fixtures (SPEC § 7) ───────────────────

test('fixtures réelles : rfr /meta + /tournois → zones EU/US/ALL cohérentes', () => {
  const tournois = W.parseFrTournaments(fixture('rfr-tournois-2026-11-30.html'));
  const meta = W.parseFrMeta(fixture('rfr-meta-2026-11-30.html'));
  assert.ok(tournois.length >= 24);
  assert.ok(meta.tranches.length > 4000);
  const events = M.mergeEvents({ rfr: tournois });
  const byZone = M.aggregateByZone({ events, tranches: meta.tranches });
  assert.ok(byZone.EU.n > 0, 'zone EU non vide (Stuttgart)');
  assert.ok(byZone.US.n > byZone.EU.n, 'plus de volume US que EU (connu, § 5.1)');
  // somme des zones = ALL
  const sumZones = ['EU', 'US', 'AS', 'OC', 'OTHER'].reduce((s, z) => s + (byZone[z]?.n || 0), 0);
  assert.equal(byZone.ALL.n, sumZones);
  // shares dans [0,1] et triées
  for (const z of ['EU', 'US', 'ALL']) {
    for (const l of byZone[z].legends) {
      assert.ok(l.share > 0 && l.share <= 1);
    }
    const counts = byZone[z].legends.map(l => l.count);
    assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
  }
  // jointure : Europe Regional Championship 2026 → DE → EU
  const eu = events.find(e => e.slug === 'europe-regional-championship');
  assert.equal(eu.zone, 'EU');
  const trancheEu = meta.tranches.find(t => M.normTournamentName(t.tournament) === M.normTournamentName('Europe Regional Championship 2026'));
  assert.ok(trancheEu, 'une tranche joint un tournoi européen');
});

test('fixtures réelles : openrift budapest → field complet (Σ = withLists) + records Top 200', () => {
  const d = W.parseOrEvent(fixture('ort-event-budapest-2026-11-30.json'));
  assert.equal(d.event.playerCount, 545);
  assert.equal(d.standingsSample, 200);
  assert.equal(d.standingsTotal, 545);
  const sumField = d.legends.reduce((s, l) => s + l.count, 0);
  assert.equal(sumField, d.withLists); // 536
  assert.ok(Object.keys(d.legendRecords).length >= 30);
  assert.deepEqual(d.event.sources.map(s => s.provider), ['topdeck']);
  // biais « Top 200 » : l'échantillon est un sous-ensemble
  assert.ok(d.standingsSample < d.standingsTotal);
});

test('mondeRows : représentation + win rate joints par legendKey, source du taux', () => {
  const byZone = {
    ALL: { n: 100, legends: [{ name: "Kai'Sa, Daughter of the Void", count: 20, share: 0.2, sample: 'field' }, { name: 'Ornn, Fire Below the Mountain', count: 10, share: 0.1, sample: 'field' }] },
  };
  const winRates = { ALL: { n: 50, legends: [{ name: 'Ornn, Fire Below the Mountain', n: 20, w: 30, l: 10, d: 20, winrate: 0.75 }] } };
  const rows = M.mondeRows(byZone, winRates, 'ALL', [{ legend: "Kai'Sa", share: 20, winrate: 55 }]);
  const kaisa = rows.find(r => /kai.?sa/i.test(r.name));
  assert.equal(kaisa.share, 0.2);
  assert.equal(kaisa.winSrc, 'atl'); // win rate riftatlas en secours
  assert.equal(kaisa.atlWinrate, 0.55);
  const ornn = rows.find(r => /ornn/i.test(r.name));
  assert.equal(ornn.winrate, 0.75);
  assert.equal(ornn.winSrc, 'ort');
  assert.equal(ornn.winGames, 60);
  assert.equal(ornn.winPlayers, 20);
  assert.equal(kaisa.winGames, null);
});

// ─── PLAN-tournois-monde § 5.1 : fenêtre, variation, historique (tests 14-17) ──

test('aggregateByZone avec from/to : tranches hors fenêtre exclues, tranche sans tournoi joint exclue, pas de double comptage', () => {
  const events = [
    { name: 'Budapest Showdown', date: '2026-11-28', zone: 'EU' },
    { name: 'Old Showdown', date: '2026-09-15', zone: 'EU' },
  ];
  const tranches = [
    { legendName: 'Nasus', tournament: 'Budapest Showdown', count: 30 },   // dans la fenêtre, champ complet
    { legendName: 'Nasus', tournament: 'Old Showdown', count: 10 },        // hors fenêtre → exclue
    { legendName: 'Riven', tournament: 'Tournoi inconnu', count: 5 },     // sans tournoi joint → exclue (fenêtre)
  ];
  const details = {
    'rfr:bud': { zone: 'EU', name: 'Budapest Showdown', date: '2026-11-28', legends: [{ name: 'Nasus', count: 4, sample: 'decks' }] },  // déjà compté au champ complet
    'rfr:old': { zone: 'EU', name: 'Very Old', date: '2026-05-01', legends: [{ name: 'Nasus', count: 7, sample: 'decks' }] },            // hors fenêtre
  };
  const win = M.aggregateByZone({ events, tranches, details, from: '2026-11-01', to: '2026-12-01' });
  assert.equal(win.EU.n, 30, 'seule la tranche Budapest compte : le détail du même tournoi ne double pas');
  assert.equal(win.EU.legends[0].count, 30);
  // sans fenêtre : comportement inchangé (la tranche orpheline va en OTHER, tous les détails comptent)
  const noWin = M.aggregateByZone({ events, tranches, details });
  assert.equal(noWin.EU.n, 30 + 10 + 4 + 7, 'sans fenêtre : champ + decks du même tournoi (comportement historique)');
  assert.equal(noWin.OTHER.n, 5);
});

test('zoneVariation : delta en points (fraction), null si prev.n < 50 ou légende absente', () => {
  const cur = { n: 912, legends: [{ name: 'Riven, The Exile', count: 136, share: 0.149 }, { name: 'Nasus, Curator of the Sands', count: 60, share: 0.066 }] };
  const prev = { n: 870, legends: [{ name: 'Riven, The Exile', count: 100, share: 0.115 }] };
  const v = M.zoneVariation(cur, prev);
  const riven = v.get(M.legendKey('Riven, The Exile'));
  assert.ok(Math.abs(riven.delta - 0.034) < 1e-9);
  assert.equal(riven.prevShare, 0.115);
  const nasus = v.get(M.legendKey('Nasus, Curator of the Sands'));
  assert.equal(nasus.delta, null);      // absente de la période précédente
  // échantillon trop faible
  const small = M.zoneVariation(cur, { n: 49, legends: [{ name: 'Riven, The Exile', count: 10, share: 0.2 }] });
  assert.equal(small.get(M.legendKey('Riven, The Exile')).delta, null);
  // sans période précédente : toutes les légendes, delta null
  const none = M.zoneVariation(cur, null);
  assert.equal(none.size, 2);
  assert.ok([...none.values()].every(v => v.delta === null));
});

test('pushHistory : remplace la semaine courante, garde 26 semaines, triées par semaine', () => {
  const byZone = { EU: { n: 912, legends: [{ name: 'Riven, The Exile', count: 136, share: 0.149 }, { name: 'Nasus', count: 1, share: 0.0004 }] } };
  const now = Date.parse('2026-11-30T12:00:00Z');
  const h1 = M.pushHistory([], byZone, now);
  assert.equal(h1.length, 1);
  assert.equal(h1[0].week, '2026-W49');   // semaine ISO du 30 nov. 2026 (lundi)
  assert.equal(h1[0].at, '2026-11-30');
  assert.equal(h1[0].zones.EU.n, 912);
  assert.equal(h1[0].zones.EU.shares[M.legendKey('Riven, The Exile')], 0.149);
  assert.equal(h1[0].zones.EU.shares[M.legendKey('Nasus')], undefined, 'share < 0,005 non gardé');
  assert.equal(h1[0].zones.ALL, undefined, 'pas de zone ALL dans l’historique');
  // la même semaine est remplacée, une autre ajoutée, 26 max, triées
  const h2 = M.pushHistory(h1, byZone, Date.parse('2026-12-01T12:00:00Z'));   // même semaine ISO
  assert.equal(h2.length, 1);
  const many = [];
  for (let k = 0; k < 30; k++) many.push({ week: `2025-W${String(k + 1).padStart(2, '0')}`, at: '2025-01-01', zones: {} });
  const h3 = M.pushHistory(many, byZone, now);
  assert.equal(h3.length, M.HISTORY_WEEKS);
  const weeks = h3.map(h => h.week);
  assert.deepEqual(weeks, [...weeks].sort(), 'triées par semaine');
  assert.equal(M.HISTORY_WEEKS, 26);
});

test('mondeRows(..., byZonePrev) : delta présent ; appel sans 5ᵉ paramètre inchangé', () => {
  const byZone = { ALL: { n: 912, legends: [{ name: 'Riven, The Exile', count: 136, share: 0.149 }] } };
  const byZonePrev = { ALL: { n: 870, legends: [{ name: 'Riven, The Exile', count: 100, share: 0.115 }] } };
  const withDelta = M.mondeRows(byZone, {}, 'ALL', [], byZonePrev);
  assert.ok(Math.abs(withDelta[0].delta - 0.034) < 1e-9);
  const without = M.mondeRows(byZone, {}, 'ALL', []);
  assert.equal(without[0].delta, null);   // sans période précédente → pas de variation
});
