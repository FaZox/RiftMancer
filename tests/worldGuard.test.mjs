// Garde des sources « monde » : un échantillon minimal par parseur, et le signal
// « format changé » quand une page non vide ne donne plus aucune ligne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const P = await import('../src/lib/worldParsers.js');
const { keepPreviousEvents } = await import('../src/lib/worldMeta.js');
const { sortByBuildable } = await import('../src/lib/worldTournaments.js');
const { refreshWorld, mondeOf } = await import('../src/lib/worldSources.js');
const { getMatcher } = await import('../src/lib/cardMatcher.js');

const rsc = (payload) => `<script>self.__next_f.push([1,${JSON.stringify(payload)}])</script>`;
const next = (o) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(o)}</script>`;

const FR_LIST = rsc('{"tournaments":[{"slug":"open-paris","name":"Open Paris","date":"2026-12-05","tier":"S","countryCode":"fr","playerCount":200,"topDecks":[{"placementNum":1,"playerName":"Ana","legendName":"Ahri","slug":"deck-ana"}]}]}');

/** [parseur, échantillon, vérification des champs attendus] */
const CASES = {
  parseAtlasEvents: ['<p>Nov 28, 2026</p><h3><a href="/events/open-cup">Open Cup</a></h3><p>48 players</p>',
    (v) => assert.deepEqual(v[0], { slug: 'open-cup', name: 'Open Cup', date: '2026-11-28', players: 48, winner: null })],
  parseAtlasEvent: ['<h1>Open Cup</h1><p>Nov 28, 2026 · 48 players</p><h2>Metagame</h2><table><tr><th>Legend</th><th>Players</th></tr><tr><td>Ahri</td><td>7%</td></tr></table>',
    (v) => { assert.equal(v.name, 'Open Cup'); assert.equal(v.metagame[0].legend, 'Ahri'); assert.equal(v.metagame[0].share, 7); }],
  parseRiotNewsList: [next({ items: [{ title: 'News', publishedAt: '2026-12-01T10:00:00Z', action: { payload: { url: '/en-us/news/x/' } } }] }),
    (v) => { assert.equal(v[0].title, 'News'); assert.equal(v[0].date, '2026-12-01'); assert.match(v[0].url, /playriftbound\.com/); }],
  parseOrgNews: ['<a class="story" href="/news/abc"><time datetime="2026-12-01"></time><span class="story__title">Titre</span></a>',
    (v) => { assert.equal(v[0].title, 'Titre'); assert.equal(v[0].date, '2026-12-01'); }],
  parseRulesHub: ['<h3>Core Rules</h3><p>Last updated: November 23, 2026</p>',
    (v) => { assert.equal(v[0].title, 'Core Rules'); assert.equal(v[0].updatedAt, '2026-11-23'); }],
  parseFrTournaments: [FR_LIST,
    (v) => { assert.equal(v[0].slug, 'open-paris'); assert.equal(v[0].tier, 'S'); assert.equal(v[0].topDecks[0].playerName, 'Ana'); }],
  parseFrTournament: [rsc('{"decks":[{"slug":"deck-ana","legendName":"Ahri","placementNum":1}],"legendCounts":{"Ahri":3},"totalCount":1}'),
    (v) => { assert.equal(v.decks[0].slug, 'deck-ana'); assert.equal(v.legendCounts.Ahri, 3); }],
  parseFrDeck: [rsc(`{"cards":[{"name":"Carte","quantity":2}],"deckbuilderCode":"${btoa('L:ogn-001-298')}","deckTitle":"Mon deck"}`),
    (v) => { assert.equal(v.code, 'L:ogn-001-298'); assert.equal(v.cards[0].quantity, 2); }],
  parseFrMeta: [rsc('{"tranches":[{"legendName":"Ahri","tournament":"Open Paris","count":4}]}'),
    (v) => assert.equal(v.tranches[0].count, 4)],
  parseFrArticles: ['<a class="card-hover" href="/articles/abc"><h2>Titre</h2><p>Texte</p><span>23 novembre 2026</span></a>',
    (v) => { assert.equal(v[0].title, 'Titre'); assert.equal(v[0].date, '2026-11-23'); }],
  parseOrEvents: [JSON.stringify({ events: [{ slug: 'open-paris', name: 'Open', eventDate: '2026-12-05', tier: 'competitive' }] }),
    (v) => { assert.equal(v.events[0].slug, 'open-paris'); assert.equal(v.events[0].eventDate, '2026-12-05'); }],
  parseOrEvent: [JSON.stringify({ event: { slug: 'open-paris', name: 'Open' }, field: { legends: [{ name: 'Ahri', count: 3 }] } }),
    (v) => { assert.equal(v.event.slug, 'open-paris'); assert.equal(v.legends[0].count, 3); }],
  parseOrSets: [JSON.stringify({ sets: [{ slug: 'OGN', name: 'Origins', releases: { EN: '2026-10-31' } }] }),
    (v) => assert.equal(v[0].releases.EN, '2026-10-31')],
  parseOrRulesVersions: [JSON.stringify([{ kind: 'core', version: '2026-11-01' }]),
    (v) => assert.equal(v[0].version, '2026-11-01')],
};

for (const [name, [input, check]] of Object.entries(CASES)) {
  test(`${name} : champs attendus, et « format » quand la page ne donne plus rien`, () => {
    const ok = P.checkedParse(P[name], input);
    assert.equal(ok.error, null);
    check(ok.value);
    assert.equal(P.checkedParse(P[name], '<html><body>tout a changé</body></html>').error, 'format');
    assert.equal(P.checkedParse(P[name], null).error, 'muette');
  });
}

test('source en panne : ses tournois connus restent, et gardent leur tier rfr', () => {
  const prev = [
    { slug: 'a', src: ['rfr', 'ort'], name: 'A', date: '2026-12-05', tier: 'S', top8: [{ rank: 1 }] },
    { slug: 'b', src: ['rfr'], name: 'B', date: '2026-12-01', tier: 'A' },
  ];
  const out = keepPreviousEvents([{ slug: 'a', src: ['ort'], name: 'A', date: '2026-12-05', tier: 'competitive', top8: [] }], prev, ['rfr']);
  assert.deepEqual(out.map(e => e.slug), ['a', 'b']);
  assert.equal(out[0].tier, 'S');
  assert.equal(out[0].top8.length, 1);
  assert.deepEqual(out[0].src, ['ort', 'rfr']);
});

test('refreshWorld : une source qui change de format garde ses données et leur date', async () => {
  let installed = null;
  let frList = FR_LIST;
  const api = { content: {
    fetch: async (url) => ({ ok: true, text: url.endsWith('/tournois') ? frList : '<html>rien</html>' }),
    install: async (kind, payload) => { installed = payload.data; getMatcher().monde = payload.data; },
  } };
  await refreshWorld(api, { force: true, now: Date.parse('2026-12-06T10:00:00Z') });
  frList = '<html>nouveau site</html>';
  await refreshWorld(api, { force: true, now: Date.parse('2026-12-09T10:00:00Z') });
  assert.equal(mondeOf(), installed);
  assert.equal(installed.meta.events[0].slug, 'open-paris');
  assert.deepEqual(installed.meta.sourceState.rfr, { error: 'format', okAt: '2026-12-06T10:00:00.000Z' });
});

test('decks construisibles : 0 manquante d’abord, puis manquantes et coût, non lus à la fin', () => {
  const sums = { a: { missing: 2, unknown: 0, missingCost: 1 }, b: { missing: 0, unknown: 0, missingCost: 0 }, c: { missing: 2, unknown: 0, missingCost: 0.5 } };
  assert.deepEqual(sortByBuildable(['x', 'a', 'b', 'c'], (d) => sums[d] || null), ['b', 'c', 'a', 'x']);
});
