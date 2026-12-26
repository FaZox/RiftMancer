// @needs-private-files (scripts/run-tests.mjs: set aside in a public copy of the repository)
// §2 du PLAN-jeux-pages.md (ETUDE-sources-jeux.md): world sources of the Jeux pages —
// pure parsers of the whitelisted public pages, the « monde » content layer, the refresh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import './helpers.mjs';

const W = await import('../src/lib/worldSources.js');
const { getMatcher } = await import('../src/lib/cardMatcher.js');
const require = createRequire(import.meta.url);
const { allowed } = require('../electron/contentFetch.cjs');
const { KINDS, layerProblem, mergeCatalog } = require('../electron/content.cjs');

// ─── Fixtures (pages shaped like the real ones, read 2026-11-30) ─────────────

const atlasEventsHtml = `<html><body>
<h2>Events</h2>
<h2>Premier events</h2>
<p>Nov 28, 2026</p>
<h3><a href="/events/budapest-showdown-main-event">Budapest Showdown - Main event</a></h3>
<p>545 players · Budapest</p>
<p>Winner</p><p>PoW Kapi</p><p>Ornn</p>
<p>Nov 27, 2026</p>
<h3><a href="/events/riftbound-showdown-manila-2026">Riftbound Showdown Manila 2026</a></h3>
<p>512 players · Quezon City, Metro Manila</p>
<h2>More events</h2>
<table><thead><tr><th>Date</th><th>Event</th><th>Players</th><th>Rounds</th><th>Lists</th><th>Winner</th></tr></thead>
<tbody>
<tr><td>Nov 29, 2026</td><td><a href="/events/standard-48">Standard #48</a></td><td>8 players · Online</td><td>8</td><td>3</td><td>János Szabó</td></tr>
</tbody></table>
</body></html>`;

const atlasEventHtml = `<html><body>
<h1>Budapest Showdown - Main event</h1>
<p>Nov 28, 2026 · 545 players · 11 rounds + top 8 · 536 decklists</p>
<h2>Top 8</h2>
<ol>
<li><b>1</b> PoW Kapi <span>Ornn</span> 12-0-2</li>
<li><b>2</b> HXN Tats <span>Irelia</span> 11-2-1</li>
<li><b>3</b> Viktor <span>Master Yi</span> 10-2-1</li>
</ol>
<h2>Metagame</h2>
<table><thead><tr><th>Legend</th><th>Players</th><th>Top 8</th><th>Win rate</th></tr></thead>
<tbody>
<tr><td>Evelynn</td><td>7%</td><td>39</td><td>46%</td></tr>
<tr><td>Nasus</td><td>6%</td><td>30</td><td>56%</td></tr>
</tbody></table>
<h2>Standings</h2>
<table><thead><tr><th>#</th><th>Player</th><th>Legend</th><th>Record</th></tr></thead>
<tbody>
<tr><td>1</td><td>PoW Kapi</td><td>Ornn</td><td>12-0-2</td></tr>
<tr><td>2</td><td>HXN Tats</td><td>Irelia</td><td>11-2-1</td></tr>
</tbody></table>
</body></html>`;

const nextData = { props: { pageProps: { page: { blades: [
  { type: 'newsList', items: [
    { _type: 'news', title: 'Radiance Ban List Updates (Effective November 23, 2026)', publishedAt: '2026-11-13T10:00:00Z', category: { title: 'Announcements' }, slug: { current: 'radiance-ban-list-updates' }, summary: 'We’re announcing the latest cards added to the Standard and Constructed 2v2 ban list.' },
    { _type: 'news', title: 'Regional Championship NA Rules Update', publishedAt: '2026-11-23T09:00:00Z', category: 'Organized Play', slug: { current: 'regional-championship-na-rules-update' }, description: 'Small update on competitive rules for the NA Regional Championship.' },
  ] },
] } } } };
const riotNewsHtml = `<html><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></body></html>`;

const rulesHubHtml = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { page: { blades: [{ richText: { body: `<h3>Constructed Format Legality</h3><p><i>Last updated: November 23, 2026</i></p><p>See the tournament rules page.</p>
<h3>Core Rules</h3><p><i>Last updated: October 9, 2026</i></p><p><a href="https://cmsassets.rgpub.io/sanity/files/dsfx7636/rules/Riftbound_Core_Rules_2026-10-09.pdf">Core Rules (PDF)</a></p>
<h3>Tournament Rules</h3><p><i>Last updated: November 23, 2026</i></p><p><a href="https://cmsassets.rgpub.io/sanity/files/dsfx7636/rules/Riftbound_Tournament_Rules.pdf">Tournament Rules (PDF)</a> · <a href="https://playriftbound.com/en-us/news/organizedplay/riftbound-tournament-rules/">page</a></p>` } }] } } } })}</script></body></html>`;

const orgNewsHtml = `<html><body>
<article>
  <a href="/news/gift-of-the-rift-bundle">
    <span class="tag">Riftbound updates</span>
    <time>Nov 27, 2026</time>
    <h3>Riftbound Gift of the Rift Bundle: contents, price and release date</h3>
    <p>The Riftbound Gift of the Rift Bundle celebrates Riftbound's 1 year anniversary.</p>
  </a>
  <span>5 min read</span>
</article>
<article>
  <a href="/news/ban-list-update-nov-13">
    <span class="tag">Riftbound updates</span>
    <time>Nov 13, 2026</time>
    <h3>Ban List Update</h3>
    <p>Read which cards were banned by Riot on 13th Nov, effective Nov 23 2026.</p>
  </a>
</article>
</body></html>`;

const LEGENDS = ['Ornn', 'Irelia', 'Master Yi', 'Evelynn', 'Nasus'];

// ─── Whitelist (electron/contentFetch.cjs) ───────────────────────────────────

test('adresses « monde » whitelistées ; API riftatlas, /decks/view et riftdecks refusés', () => {
  assert.ok(allowed('https://riftatlas.com/events'));
  assert.ok(allowed('https://riftatlas.com/events/budapest-showdown-main-event'));
  assert.ok(allowed('https://playriftbound.com/en-us/news/'));
  assert.ok(allowed('https://playriftbound.com/en-us/news/announcements/some-article/'));
  assert.ok(allowed('https://playriftbound.com/en-us/rules-hub/'));
  assert.ok(allowed('https://cmsassets.rgpub.io/sanity/files/dsfx7636/rules/Core_Rules.pdf'));
  assert.ok(!allowed('https://cmsassets.rgpub.io/evil.exe'));
  assert.ok(allowed('https://riftbound.org/news'));
  assert.ok(!allowed('https://riftatlas.com/api/events'));
  assert.ok(!allowed('https://riftatlas.com/decks/view/123'));
  assert.ok(!allowed('https://riftatlas.com/meta'));
  assert.ok(!allowed('https://riftbound.org/admin'));
  assert.ok(!allowed('https://riftdecks.com/decks'));
  assert.ok(!allowed('http://riftatlas.com/events'));
  // Actus — PLAN-actus.md § 4.1
  assert.ok(allowed('https://playriftbound.com/fr-fr/news/'));
  assert.ok(allowed('https://riftbound.org/storage/news/abcd1234efgh5678.webp?v=0123abcd'));
  assert.ok(allowed('https://riftboundfrance.fr/img/articles/mon-article.webp'));
  assert.ok(!allowed('https://riftboundfrance.fr/_next/image?url=%2Fimg%2Farticles%2Fx.webp'));
  assert.ok(!allowed('https://riftbound.org/storage/cards/abcd1234.webp'));
  assert.ok(!allowed('https://www.youtube.com/watch?v=x'));
});

// ─── Parseurs ─────────────────────────────────────────────────────────────────

test('dates: « Nov 28, 2026 », « 11/23/2026 », ISO', () => {
  assert.equal(W.isoDateLong('Nov 28, 2026'), '2026-11-28');
  assert.equal(W.isoDateLong('September 18, 2026'), '2026-09-18');
  assert.equal(W.isoDateLong('not a date'), null);
  assert.equal(W.isoDateUs('11/23/2026'), '2026-11-23');
  assert.equal(W.isoDateUs('13/23/2026'), null);
  assert.equal(W.isoDateIso('2026-11-23T10:00:00.000Z'), '2026-11-23');
});

test('riftatlas /events : liste triée par date, dates/joueurs du texte et du tableau', () => {
  const events = W.parseAtlasEvents(atlasEventsHtml);
  assert.equal(events.length, 3);
  assert.deepEqual(events.map(e => e.slug), ['standard-48', 'budapest-showdown-main-event', 'riftbound-showdown-manila-2026']);
  const bud = events.find(e => e.slug === 'budapest-showdown-main-event');
  assert.equal(bud.name, 'Budapest Showdown - Main event');
  assert.equal(bud.date, '2026-11-28');
  assert.equal(bud.players, 545);
  const std = events.find(e => e.slug === 'standard-48');
  assert.equal(std.date, '2026-11-29');
  assert.equal(std.players, 8);
  assert.equal(std.winner, 'János Szabó');
});

test('riftatlas /events/<slug> : top 8 (légende reconnue, même sur 2 mots), métagame, standings', () => {
  const d = W.parseAtlasEvent(atlasEventHtml, LEGENDS);
  assert.equal(d.name, 'Budapest Showdown - Main event');
  assert.equal(d.date, '2026-11-28');
  assert.equal(d.players, 545);
  assert.equal(d.top8.length, 3);
  assert.deepEqual(d.top8[0], { player: 'PoW Kapi', legend: 'Ornn', record: '12-0-2' });
  assert.deepEqual(d.top8[2], { player: 'Viktor', legend: 'Master Yi', record: '10-2-1' });
  assert.deepEqual(d.metagame, [
    { legend: 'Evelynn', share: 7, top8: 39, winrate: 46 },
    { legend: 'Nasus', share: 6, top8: 30, winrate: 56 },
  ]);
  assert.equal(d.standings.length, 2);
  assert.deepEqual(d.standings[0], { rank: 1, player: 'PoW Kapi', legend: 'Ornn', record: '12-0-2' });
});

test('riftatlas /events/<slug> : page sans h1 → erreur de lecture, rien d’inventé', () => {
  assert.throws(() => W.parseAtlasEvent('<html><body><p>rien</p></body></html>', LEGENDS), W.MondeReadError);
});

test('playriftbound /en-us/news/ : articles de __NEXT_DATA__, triés, catégorie + url', () => {
  const news = W.parseRiotNewsList(riotNewsHtml);
  assert.equal(news.length, 2);
  assert.equal(news[0].title, 'Regional Championship NA Rules Update');
  assert.equal(news[0].date, '2026-11-23');
  assert.equal(news[0].category, 'Organized Play');
  assert.match(news[0].url, /playriftbound\.com\/en-us\/news\/regional-championship-na-rules-update/);
  assert.equal(news[1].date, '2026-11-13');
  assert.equal(news[1].category, 'Announcements');
  assert.match(news[1].text, /ban list/);
  assert.deepEqual(W.parseRiotNewsList('<html>rien</html>'), []);
});

test('playriftbound rules-hub : sections h3, « Last updated », liens PDF', () => {
  const docs = W.parseRulesHub(rulesHubHtml);
  assert.equal(docs.length, 3);
  assert.equal(docs[0].title, 'Constructed Format Legality');
  assert.equal(docs[0].updatedAt, '2026-11-23');
  assert.equal(docs[1].title, 'Core Rules');
  assert.equal(docs[1].updatedAt, '2026-10-09');
  assert.deepEqual(docs[1].links, [{ url: 'https://cmsassets.rgpub.io/sanity/files/dsfx7636/rules/Riftbound_Core_Rules_2026-10-09.pdf', label: 'Core Rules (PDF)' }]);
  assert.equal(docs[2].links.length, 1); // la page web (.html) n’est pas un document téléchargeable
  assert.throws(() => W.parseRulesHub('<html><body><p>rien</p></body></html>'), W.MondeReadError);
});

test('riftbound.org/news : articles, tag, date, résumé, url absolue', async () => {
  const news = W.parseOrgNews(orgNewsHtml);
  assert.equal(news.length, 2);
  assert.equal(news[0].title, 'Riftbound Gift of the Rift Bundle: contents, price and release date');
  assert.equal(news[0].date, '2026-11-27');
  assert.equal(news[0].tag, 'Riftbound updates');
  assert.equal(news[0].url, 'https://riftbound.org/news/gift-of-the-rift-bundle');
  assert.match(news[0].text, /anniversary/);
  assert.equal(news[1].date, '2026-11-13');
  // page réelle (fixture 2026-11-30) : cartes a.story avec <time datetime>, jamais les colonnes de navigation
  const { readFileSync: rf } = await import('node:fs');
  const real = W.parseOrgNews(rf(new URL('./fixtures/monde/org-news-2026-11-30.html', import.meta.url), 'utf8'));
  assert.ok(real.length >= 10);
  assert.ok(real.every(n => /^\d{4}-\d{2}-\d{2}$/.test(n.date)), 'toutes les actus sont datées');
  assert.equal(real[0].date, '2026-11-27');
  assert.equal(real[0].tag, 'Riftbound updates');
  assert.match(real[0].url, /^https:\/\/riftbound\.org\/news\/[a-z0-9-]+$/);
  assert.ok(!real.some(n => /Player Decks|Meta Decks|Tournaments/.test(n.title)), 'pas de liens de navigation');
  // un lien nu sans date n’est pas retenu (la couche « monde » exige une date)
  assert.equal(W.parseOrgNews('<a href="/news/some-thing">Some thing</a>').length, 0);
});

test('vignettes des actus (vraies pages 2026-12-01) : trouvées ET acceptées par la liste blanche du PC', async () => {
  const { readFileSync: rf } = await import('node:fs');
  const fx = (n) => rf(new URL(`./fixtures/monde/${n}`, import.meta.url), 'utf8');
  const src = rf(new URL('../electron/contentFetch.cjs', import.meta.url), 'utf8');
  const ALLOWED = eval(`[${/const ALLOWED = \[([\s\S]*?)\r?\n\];/.exec(src)[1]}]`);
  const allowed = (u) => ALLOWED.some(re => re.test(u));
  for (const [name, list] of [
    ['officiel FR', W.parseRiotNewsList(fx('prb-news-fr-2026-12-01.html'), { locale: 'fr-fr' })],
    ['riftbound.org', W.parseOrgNews(fx('org-news-2026-12-01.html'))],
    ['Riftbound France', W.parseFrArticles(fx('rfr-articles-2026-12-01.html'))],
  ]) {
    const imgs = list.map(n => n.img).filter(Boolean);
    assert.ok(imgs.length >= list.length / 2, `${name} : ${imgs.length} vignettes sur ${list.length}`);
    assert.deepEqual(imgs.filter(u => !allowed(u)), [], `${name} : adresses refusées par contentFetch.cjs`);
  }
});

// ─── Couche « monde » (electron/content.cjs) ─────────────────────────────────

const mondeLayer = (data) => ({
  kind: 'monde', format: 1, createdAt: '2026-11-30T12:00:00.000Z', source: { label: 'Sources monde', url: 'https://riftatlas.com/events' },
  data: data ?? {
    fetchedAt: '2026-11-30T12:00:00.000Z',
    sources: W.WORLD_SOURCES,
    meta: { events: [{ slug: 'budapest-showdown-main-event', name: 'Budapest', date: '2026-11-28', players: 545, winner: 'PoW Kapi' }], details: {} },
    news: { riot: [{ date: '2026-11-23', category: 'Organized Play', title: 'T', text: 'x', url: null }], community: [] },
    rules: [{ title: 'Core Rules', updatedAt: '2026-10-09', links: [{ url: 'https://cmsassets.rgpub.io/x/y.pdf', label: 'Core Rules (PDF)' }] }],
  },
});

test('couche « monde » : kind enregistré, validation, fusion dans le catalogue servi', () => {
  assert.ok(KINDS.includes('monde'));
  assert.equal(layerProblem(mondeLayer(), 'monde', '/tmp'), null);
  const merged = mergeCatalog({ generatedAt: '2026-01-01', cards: [{ id: 'a' }] }, { monde: mondeLayer() });
  assert.equal(merged.monde.fetchedAt, '2026-11-30T12:00:00.000Z');
  assert.equal(merged.cards.length, 1);
  // refusées : date illisible, slug invalide, actualité sans titre
  assert.ok(layerProblem(mondeLayer({ ...mondeLayer().data, fetchedAt: 'nope' }), 'monde', '/tmp'));
  assert.ok(layerProblem(mondeLayer({ ...mondeLayer().data, meta: { events: [{ slug: 'BAD SLUG!', name: 'x' }], details: {} } }), 'monde', '/tmp'));
  assert.ok(layerProblem(mondeLayer({ ...mondeLayer().data, news: { riot: [{ date: '2026-01-01', title: '' }], community: [] } }), 'monde', '/tmp'));
  assert.ok(layerProblem(mondeLayer({ ...mondeLayer().data, rules: [{ title: 'X', links: [{ url: 'javascript:alert(1)' }] }] }), 'monde', '/tmp'));
  assert.equal(layerProblem(mondeLayer(), 'monde', '/tmp'), null);
  assert.ok(layerProblem({ ...mondeLayer(), kind: 'cartes' }, 'monde', '/tmp'));
});

// ─── Rafraîchissement (PC, via api.content) + cache 6 h ──────────────────────

function fakeMatcher() {
  const m = getMatcher();
  if (!m.cards.length) m.cards = LEGENDS.map((n, i) => ({ id: `l${i}`, name: n, nameEn: n, type: 'legend' }));
  m.monde = null;
  return m;
}

function fakeApi(matcher, pages = {}) {
  const calls = { fetch: [], install: [] };
  const api = {
    content: {
      fetch: async (url) => {
        calls.fetch.push(url);
        const text = pages[url];
        return text !== undefined ? { ok: true, text } : { ok: false, reason: 'refused', message: 'refusé' };
      },
      install: async (kind, layer) => { calls.install.push({ kind, layer }); matcher.monde = layer.data; },
    },
  };
  return { api, calls };
}

test('refreshWorld : lit les 3 sources, installe la couche « monde », puis cache 6 h', async () => {
  const m = fakeMatcher();
  const { api, calls } = fakeApi(m, {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.RULES_HUB_URL]: rulesHubHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
  });
  const r = await W.refreshWorld(api, { force: true, now: Date.now() });
  assert.equal(r.ok, true);
  assert.equal(r.events, 3);
  assert.equal(r.news, 3);   // PLAN-actus.md : 2 officiels EN + 1 riftbound.org (le « Ban List Update » org est un doublon retiré)
  assert.equal(r.rules, 3);
  assert.equal(m.monde.rules[1].title, 'Core Rules');
  // une source en moins (rules-hub absent) : les autres sont gardées, la couche est installée
  const m2 = fakeMatcher();
  const { api: api2 } = fakeApi(m2, {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
  });
  const r3 = await W.refreshWorld(api2, { force: true, now: Date.now() });
  assert.equal(r3.ok, true);
  assert.deepEqual(m2.monde.rules, []);
  assert.equal(calls.install.length, 1);
  assert.equal(calls.install[0].kind, 'monde');
  assert.equal(calls.install[0].layer.data.meta.events.length, 3);
  assert.equal(calls.install[0].layer.data.news.riot.length, 0, 'anciens champs écrits vides (schema 2 + PLAN-actus)');
  assert.equal(calls.install[0].layer.data.news.items.length, 3, 'fil classé dans news.items');
  assert.ok(Array.isArray(calls.install[0].layer.data.news.calendar), 'calendrier présent');
  assert.ok(W.mondeFresh(Date.now()));
  // deuxième appel dans les 6 h : rien n’est relu
  const r2 = await W.refreshWorld(api, { now: Date.now() });
  assert.equal(r2.cached, true);
  const fetchedOnce = calls.fetch.length; // 7 listes + 8 pages OpenRift (v2)
  assert.ok(fetchedOnce >= 15);
  await W.refreshWorld(api, { now: Date.now() });
  assert.equal(calls.fetch.length, fetchedOnce);
});

test('refreshWorld : un refus du site est rapporté, jamais contourné', async () => {
  const m = fakeMatcher();
  const { api } = fakeApi(m, {}); // tout est refusé
  const r = await W.refreshWorld(api, { force: true });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'refused');
  assert.equal(m.monde, null);
  // pas d’api desktop (téléphone) → pc-only
  assert.equal((await W.refreshWorld(null, { force: true })).reason, 'pc-only');
});

test('refreshWorldEvent : détail d’un événement ajouté à la couche, slug filtré', async () => {
  const m = fakeMatcher();
  const { api, calls } = fakeApi(m, {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
    [W.atlasEventUrl('budapest-showdown-main-event')]: atlasEventHtml,
  });
  await W.refreshWorld(api, { force: true, now: Date.now() });
  const r = await W.refreshWorldEvent('budapest-showdown-main-event', api);
  assert.equal(r.ok, true);
  const d = m.monde.meta.details['atl:budapest-showdown-main-event'];
  assert.equal(d.metagame.length, 2);
  assert.equal(d.top8[2].legend, 'Master Yi');
  assert.equal(calls.install.at(-1).kind, 'monde');
  // les autres sources ne sont pas relues
  assert.ok(!calls.fetch.includes(W.ORG_NEWS_URL) || calls.fetch.filter(u => u === W.ORG_NEWS_URL).length === 1);
  // slug invalide → refusé avant tout appel
  const bad = await W.refreshWorldEvent('../etc/passwd', api);
  assert.equal(bad.reason, 'bad-slug');
});

// ─── Révision v2 (SPEC-sources-monde.md) : riftboundfrance.fr + openrift.app ────
// Fixtures réelles enregistrées le 2026-11-30 (tests/fixtures/monde/), lues en lecture seule
// avec un UA honnête (1 lecture par page, aucune API devinée).

const { readFileSync } = await import('node:fs');

const { loadCatalog } = await import('./helpers.mjs');

await loadCatalog(); // vrai catalogue pour rfrCodeToDeck (sinon le matcher garde les 5 légendes de test)

const fx = (name) => readFileSync(new URL(`./fixtures/monde/${name}`, import.meta.url), 'utf8');

const FX = {
  tournois: fx('rfr-tournois-2026-11-30.html'),
  tournoiEurope: fx('rfr-tournoi-europe-2026-11-30.html'),
  tournoiBudapest: fx('rfr-tournoi-budapest-2026-12-01.html'),   // S/A du 28 nov., 67 decks, vainqueur PoW Kapi (Ornn)
  deck: fx('rfr-deck-345106-2026-11-30.html'),
  deckOrnn: fx('rfr-deck-369328-2026-12-01.html'),               // decklist du vainqueur de Budapest
  deckCity: fx('rfr-deck-city-chengdu-2026-12-01.html'),        // City Challenge : slug sans « deck- »
  meta: fx('rfr-meta-2026-11-30.html'),
  articles: fx('rfr-articles-2026-11-30.html'),
  ortP1: fx('ort-events-p1-2026-11-30.json'),
  ortCompetitive: fx('ort-events-competitive-2026-12-01.json'),  // contient un « competitive » terminé passé (D1)
  ortBudapest: fx('ort-event-budapest-2026-11-30.json'),
  prb: fx('prb-news-2026-11-30.html'),
  atlBudapest: fx('atl-event-budapest-2026-11-30.html'),
};

test('adresses v2 whitelistées : riftboundfrance.fr + openrift.app ; interdits refusés', () => {
  assert.ok(allowed('https://riftboundfrance.fr/tournois'));
  assert.ok(allowed('https://riftboundfrance.fr/tournois?set=Radiance'));
  assert.ok(allowed('https://riftboundfrance.fr/tournois/europe-regional-championship'));
  assert.ok(allowed('https://riftboundfrance.fr/decks/deck-kennen-heart-of-the-tempest-345106'));
  assert.ok(allowed('https://riftboundfrance.fr/decks/s5-chengdu-city-challenge-2026-11-29-1st-your-lillia'), 'slug de City Challenge (sans « deck- ») autorisé aussi');
  assert.ok(!allowed('https://riftboundfrance.fr/decks/../x'));
  assert.ok(!allowed('https://riftboundfrance.fr/decks/Bad Slug!'));
  assert.ok(allowed('https://riftboundfrance.fr/meta'));
  assert.ok(allowed('https://riftboundfrance.fr/articles'));
  assert.ok(allowed('https://riftboundfrance.fr/articles/best-of-stuttgart'));
  assert.ok(allowed('https://openrift.app/api/v1/meta/events?limit=50&offset=400'));
  assert.ok(allowed('https://openrift.app/api/v1/meta/events/budapest-showdown-main-event-2026-11-28'));
  assert.ok(allowed('https://openrift.app/api/v1/sets'));
  assert.ok(!allowed('https://riftboundfrance.fr/api/tournois'));
  assert.ok(!allowed('https://riftboundfrance.fr/admin'));
  assert.ok(!allowed('https://openrift.app/api/v1/meta/events?limit=50&offset=0&x=1'));
  assert.ok(!allowed('https://openrift.app/decks/abc'));
  assert.ok(!allowed('https://af.cardnexus.link/7595319/cn/160888/Minefield'));
  assert.ok(!allowed('http://riftboundfrance.fr/tournois'));
  assert.ok(!allowed('https://riftboundfrance.fr/tournois?x=1'));
});

test('rscPayload / jsonAfter / strAfter : payload RSC réel, ancres échappées, cas négatifs', async () => {
  const R = await import('../src/lib/rscPayload.js');
  const payload = R.rscPayload(FX.tournois);
  assert.ok(payload.length > 60000);
  const arr = R.jsonAfter(payload, '"tournaments":[');
  assert.ok(Array.isArray(arr) && arr.length >= 24);
  // cas négatifs : page sans RSC, ancre absente, JSON tronqué
  assert.equal(R.rscPayload('<html>rien</html>'), '');
  assert.equal(R.jsonAfter(payload, '"absent":['), null);
  assert.equal(R.jsonAfter('{"a":[1,2', '"a":['), null);
  assert.equal(R.strAfter(payload, '"absent":"'), null);
  // strAfter sur une chaîne doublement échappée (deckbuilderCode du deck réel)
  const deckPayload = R.rscPayload(FX.deck);
  const b64 = R.strAfter(deckPayload, '"deckbuilderCode":');
  assert.match(b64, /^[A-Za-z0-9+/=]+$/);
});

test('date FR : « 23 novembre 2026 », « 1er août 2026 »', () => {
  assert.equal(W.isoDateFr('23 novembre 2026'), '2026-11-23');
  assert.equal(W.isoDateFr('1er août 2026'), '2026-08-01');
  assert.equal(W.isoDateFr('rien'), null);
});

test('rfr /tournois (fixture réelle) : 30 tournois, Europe → DE/315/57, top 8 avec slugs de decks', () => {
  const list = W.parseFrTournaments(FX.tournois);
  assert.equal(list.length, 30);
  const eu = list.find(t => t.slug === 'europe-regional-championship');
  assert.equal(eu.countryCode, 'DE');
  assert.equal(eu.playerCount, 315);
  assert.equal(eu.deckCount, 57);
  assert.equal(eu.topDecks.length, 8);
  assert.equal(eu.topDecks[0].legendName, 'Kennen, Heart of the Tempest');
  assert.equal(eu.topDecks[0].slug, 'deck-kennen-heart-of-the-tempest-345106');
  // tri par date décroissante
  const dates = list.map(t => t.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
});

test('rfr /tournois/<slug> (fixture réelle) : 57 decks, legendCounts, cartes interdites en noms', () => {
  const d = W.parseFrTournament(FX.tournoiEurope);
  assert.equal(d.decks.length, 57);
  assert.equal(d.legendCounts['Riven, The Exile'], 13);
  assert.equal(d.totalCount, 57);
  assert.ok(d.decks[0].interdites.includes('Nocturne, Horrifying'));
  assert.equal(d.decks[0].slug, 'deck-kennen-heart-of-the-tempest-345106');
});

test('rfr decklist (fixture réelle) : code décodé, 39 cartes main / 66 au total, prix total seul', () => {
  const d = W.parseFrDeck(FX.deck);
  assert.equal(d.title, 'Kennen, Heart of the Tempest · ASC Evansrhim (1st)');
  assert.equal(d.tournamentContext, 'Europe Regional Championship');
  assert.ok(d.code.startsWith('L:ven-155-166|C:ven-113-166|M:'));
  assert.equal(d.cards.filter(c => c.section === 'main').reduce((s, c) => s + c.quantity, 0), 39);
  assert.equal(d.cards.reduce((s, c) => s + c.quantity, 0), 66);
  assert.equal(d.priceTotal, 105.29);
});

test('rfr decklist City Challenge (fixture réelle 2026-12-01, slug sans « deck- ») : lue et décodable', () => {
  const d = W.parseFrDeck(FX.deckCity);
  assert.equal(d.title, 'Lillia, Bashful Bloom · S5 Chengdu City Challenge (2026-11-29)');
  assert.equal(d.playerName, 'YouR');
  assert.equal(d.legendName, 'Lillia, Bashful Bloom');
  assert.equal(d.priceTotal, 6.37);
  assert.ok(d.code.startsWith('L:unl-189-219|C:unl-082-219|M:'));
  assert.ok(d.cards.reduce((s, c) => s + c.quantity, 0) > 40);
});

test('rfr /meta (fixture réelle) : tranches (champ complet) + legendes', () => {
  const m = W.parseFrMeta(FX.meta);
  assert.equal(m.tranches.length, 4621);
  assert.equal(m.tranches.reduce((s, t) => s + t.count, 0), 52701);
  assert.equal(m.legendes.length, 58);
  assert.ok(m.tranches.every(t => t.legendName && t.count > 0));
});

test('rfr /articles (fixture réelle) : catégorie, drapeau, date FR, titre, résumé, url absolue', () => {
  const a = W.parseFrArticles(FX.articles);
  assert.ok(a.length >= 20);
  assert.equal(a[0].date, '2026-11-23');
  assert.equal(a[0].cat, 'Tournoi');
  assert.equal(a[0].country, 'CN');
  assert.match(a[0].title, /Best of Ningbo/);
  assert.match(a[0].url, /^https:\/\/riftboundfrance\.fr\/articles\/[a-z0-9-]+$/);
  assert.ok(a.every(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date)));
});

test('openrift liste (fixture réelle) : total 93 099, 50 événements, slugs valides', () => {
  const l = W.parseOrEvents(FX.ortP1);
  assert.equal(l.total, 93099);
  assert.equal(l.events.length, 50);
  assert.ok(l.events.every(e => /^[a-z0-9-]{3,120}$/.test(e.slug)));
});

test('openrift événement (fixture réelle budapest) : échantillon Top 200 / 545, field complet, records, crédits', () => {
  const d = W.parseOrEvent(FX.ortBudapest);
  assert.equal(d.event.playerCount, 545);
  assert.equal(d.standingsSample, 200);
  assert.equal(d.standingsTotal, 545);
  assert.equal(d.legends.reduce((s, l) => s + l.count, 0), d.withLists); // 536
  assert.ok(Object.keys(d.legendRecords).length >= 30);
  assert.deepEqual(d.event.sources.map(s => s.provider), ['topdeck']);
});

test('playriftbound /en-us/news/ (fixture réelle) : articles lus, aucune URL externe après filtre', () => {
  const news = W.parseRiotNewsList(FX.prb);
  assert.equal(news.length, 60);
  for (const n of news) {
    assert.ok(!n.url || n.external === true || /playriftbound\.com\/en-us\/news\//.test(n.url), `URL externe gardée avec external: true : ${n.url}`);
  }
  assert.ok(news.some(n => n.external === true), 'au moins un lien externe (YouTube/TFT) marqué external');
  assert.ok(news.every(n => typeof n.img === 'string' || n.img === null), 'champ img présent');
});

test('riftatlas /events/budapest (fixture réelle) : métagame aplati 42 Légendes avec win rate, top 8', () => {
  const d = W.parseAtlasEvent(FX.atlBudapest, LEGENDS);
  assert.equal(d.players, 545);
  assert.equal(d.metagame.length, 42);
  const evelynn = d.metagame.find(m => m.legend === 'Evelynn');
  assert.deepEqual(evelynn, { legend: 'Evelynn', share: 7, top8: 0, winrate: 46 });
  assert.equal(d.top8.length, 8);
});

test('cas négatifs v2 : page sans RSC / JSON tronqué → null, jamais d’exception', () => {
  assert.equal(W.parseFrTournaments('<html>rien</html>'), null);
  assert.equal(W.parseFrTournament('<html></html>'), null);
  assert.equal(W.parseFrDeck(''), null);
  assert.equal(W.parseFrMeta('<html></html>'), null);
  assert.equal(W.parseFrArticles('<html></html>'), null);
  assert.equal(W.parseOrEvents(`{"events":"non"}`), null);
  assert.equal(W.parseOrEvents(`{"events":[{`), null);
  assert.equal(W.parseOrEvent(`{"event":null}`), null);
});

test('rfrIdToCardId : id direct, repli promo opp→ogn, inconnu → null', () => {
  const has = new Set(['ven-155-166', 'ogn-166-298', 'ogn-214-298', 'ogn-166a-298']);
  const h = (id) => has.has(id);
  assert.equal(W.rfrIdToCardId('ven-155-166', h), 'ven-155-166');
  assert.equal(W.rfrIdToCardId('opp-166b-298', h), 'ogn-166-298'); // promo → base
  assert.equal(W.rfrIdToCardId('opp-999z-298', h), null);
  assert.equal(W.rfrIdToCardId('xxx-001-100', h), null);
});

test('rfrCodeToEntries + rfrCodeToDeck : code rfr réel → deck de l’app (loadCatalog)', async () => {
  const m = await loadCatalog();
  const deck = W.parseFrDeck(FX.deck);
  const e = W.rfrCodeToEntries(deck.code);
  assert.equal(e.legend[0].id, 'ven-155-166');
  assert.equal(e.main.reduce((s, c) => s + c.qty, 0), 39);
  assert.equal([...e.legend, ...e.champion, ...e.main, ...e.rune, ...e.battlefield, ...e.side].reduce((s, c) => s + c.qty, 0), 66);
  const d = W.rfrCodeToDeck(deck.code, (id) => m.getCardData(id));
  assert.equal(d.legendId, 'ven-155-166');
  assert.equal(d.championId, 'ven-113-166');
  assert.ok(d.cards.some(c => c.zone === 'main' && c.cardId === d.championId));
  assert.deepEqual(d.cards.filter(c => c.zone === 'rune').map(c => c.cardId).sort(), ['ogn-166-298', 'ogn-214-298']);
  assert.equal(d.cards.filter(c => c.zone === 'main').reduce((s, c) => s + c.quantity, 0), 40);
});

test('rfrCodeToDeck adds the chosen champion even when another copy is listed in the main deck', () => {
  const result = W.rfrCodeToDeck('C:ogn-001-298|M:ogn-001-298.2', id => ({ id }));
  assert.deepEqual(result.cards, [{ cardId: 'ogn-001-298', quantity: 3, zone: 'main' }]);
});

test('decksToPreload : ≤ 8 par tournoi, datés ≥ DECK_PRELOAD_FROM, déjà en cache ignorés, plafond max, slugs hors forme ignorés', () => {
  const details = {
    'rfr:new': {
      src: 'rfr', date: '2026-11-28',
      decks: [
        { slug: 'deck-new-1', placementNum: 6 }, { slug: 'deck-new-2', placementNum: 1 },
        { slug: 'deck-new-3', placementNum: null }, { slug: 'deck-new-4', placementNum: 2 },
        { slug: 'deck-new-5', placementNum: 3 }, { slug: 'deck-new-6', placementNum: 4 },
        { slug: 'deck-new-7', placementNum: 5 }, { slug: 'deck-new-8', placementNum: 7 },
        { slug: 'deck-new-9', placementNum: 8 },                       // 9e → hors des 8
        { slug: 's5-chengdu-city-challenge-2026-11-29-1st-your-lillia', placementNum: 9 },  // slug City Challenge : lisible aussi
        { slug: 'Bad Slug!', placementNum: 1 },                        // forme invalide → jamais lu
      ],
    },
    'rfr:old': { src: 'rfr', date: '2026-10-15', decks: [{ slug: 'deck-old-1', placementNum: 1 }] },   // < DECK_PRELOAD_FROM
    'rfr:future': { src: 'rfr', date: '2026-12-13', decks: [{ slug: 'deck-fut-1', placementNum: 1 }] },
    'ort:x': { src: 'ort', date: '2026-11-28', decks: [{ slug: 'deck-ort-1', placementNum: 1 }] },    // pas rfr
  };
  const events = [{ id: 'rfr:new', tier: 'S' }, { id: 'rfr:old', tier: 'A' }, { id: 'ort:x', tier: 'competitive' }];
  const out = W.decksToPreload(details, events, {}, { today: '2026-12-01' });
  assert.equal(out.length, 8, '8 mieux classées du seul tournoi dans la fenêtre');
  assert.deepEqual(out.map(x => x.slug).sort(), ['deck-new-1', 'deck-new-2', 'deck-new-4', 'deck-new-5', 'deck-new-6', 'deck-new-7', 'deck-new-8', 'deck-new-9']);
  assert.equal(out[0].slug, 'deck-new-2');   // rang 1 d'abord
  assert.equal(out.at(-1).slug, 'deck-new-9');
  assert.ok(out.every(x => x.eventId === 'rfr:new'));
  // déjà en cache : ignoré quel que soit son âge (une decklist publiée ne change pas)
  const again = W.decksToPreload(details, events, { 'deck-new-2': { slug: 'deck-new-2' } }, { today: '2026-12-01' });
  assert.ok(!again.some(x => x.slug === 'deck-new-2'));
  // plafond max
  const capped = W.decksToPreload(details, events, {}, { today: '2026-12-01', max: 3 });
  assert.equal(capped.length, 3);
  assert.equal(W.DECK_PRELOAD_MAX, 200);
  assert.equal(W.DECK_PRELOAD_TOP, 8);
  assert.equal(W.DECK_PRELOAD_FROM, '2026-11-01');
});

test('purgeDetails : supprime le futur (D2) et les > 120 j ; garde le passé récent et le sans-date fusionné daté', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  const details = {
    'rfr:past': { src: 'rfr', date: '2026-11-28', decks: [] },                    // gardé
    'ort:future-12-13': { src: 'ort', date: '2026-12-13', legends: [] },          // futur → supprimé (D2)
    'ort:very-old': { src: 'ort', date: '2026-07-01', legends: [] },              // > 120 j → supprimé
    'atl:nodate': { src: 'atl', top8: [] },                                       // sans date, sans événement → supprimé
    'atl:dated-merge': { src: 'atl', top8: [] },                                  // sans date MAIS événement fusionné daté passé → gardé
  };
  const events = [
    { id: 'atl:dated-merge', date: '2026-11-20', name: 'X' },
    { id: 'ort:future-12-13', date: '2026-12-13', name: 'Y' },
  ];
  const out = W.purgeDetails(details, events, now);
  assert.deepEqual(Object.keys(out).sort(), ['atl:dated-merge', 'rfr:past']);
  assert.equal(W.DETAIL_KEEP_DAYS, 120);
});

test('purgeDecks : supprime les decks d’événements > 60 j, garde l’événement récent et le lu au clic < 7 j', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  const details = {
    'rfr:new': { date: '2026-11-28' },
    'rfr:old': { date: '2026-09-01' },
  };
  const decks = {
    'deck-a': { event: 'rfr:new', fetchedAt: '2026-11-28T10:00:00.000Z' },       // événement récent → gardé même si lu il y a plus de 7 j
    'deck-b': { event: 'rfr:old', fetchedAt: '2026-11-28T10:00:00.000Z' },       // événement > 60 j MAIS lu au clic < 7 j → gardé
    'deck-c': { event: 'rfr:old', fetchedAt: '2026-10-01T10:00:00.000Z' },       // événement > 60 j et lu depuis > 7 j → supprimé
    'deck-d': { fetchedAt: '2026-09-01T10:00:00.000Z' },                          // sans événement, lu depuis > 7 j → supprimé
  };
  const out = W.purgeDecks(decks, details, now);
  assert.deepEqual(Object.keys(out).sort(), ['deck-a', 'deck-b']);
  assert.equal(W.DECK_KEEP_DAYS, 60);
  assert.equal(W.DECK_CACHE_MS, 7 * 864e5);
});

test('refreshWorld v2 (fixtures réelles) : fusion rfr+ort+atl, schema 2, byZone, news.fr, warnings', async () => {
  const m = fakeMatcher();
  const now = Date.parse('2026-12-01T12:00:00Z');
  const pages = {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    // RULES_HUB_URL volontairement absente : la section est gardée (vide) + un warning
    [W.ORG_NEWS_URL]: orgNewsHtml,
    [W.FR_TOURNOIS_URL]: FX.tournois,
    [W.FR_META_URL]: FX.meta,
    [W.FR_ARTICLES_URL]: FX.articles,
    [W.ortEventsUrl(50, 0)]: FX.ortP1,
  };
  for (let k = 1; k < W.ORT_LIST_PAGES; k++) pages[W.ortEventsUrl(50, k * 50)] = FX.ortP1; // dédoublonné par slug
  // détail de TOUS les tournois S/A des 30 derniers jours (fenêtre autour du 2026-12-01)
  const today = W.isoDay(now);
  const from30 = W.isoDay(Date.parse(`${today}T12:00:00Z`) - W.FR_DETAIL_DAYS * 864e5);
  const rfrTop = W.parseFrTournaments(FX.tournois)
    .filter(e => /^[SA]$/.test(e.tier || '') && e.date && e.date <= today && e.date >= from30)
    .slice(0, W.FR_DETAIL_MAX);
  assert.ok(rfrTop.length >= 5);
  for (const e of rfrTop) pages[W.frTournamentUrl(e.slug)] = e.slug === 'riftbound-showdown-budapest-2026-11-28' ? FX.tournoiBudapest : FX.tournoiEurope;
  // decklists à précharger : les 8 mieux classées de chaque détail (toutes les pages décodables)
  for (const e of rfrTop) {
    const d = W.parseFrTournament(e.slug === 'riftbound-showdown-budapest-2026-11-28' ? FX.tournoiBudapest : FX.tournoiEurope);
    for (const x of W.decksToPreload({ [`rfr:${e.slug}`]: { src: 'rfr', date: e.date, decks: d.decks } }, [{ id: `rfr:${e.slug}`, tier: e.tier }], {}, { today })) {
      pages[W.frDeckUrl(x.slug)] = FX.deckOrnn;
    }
  }
  const { api } = fakeApi(m, pages);
  const r = await W.refreshWorld(api, { force: true, now });
  assert.equal(r.ok, true);
  const monde = m.monde;
  assert.equal(monde.schema, 2);
  assert.ok(monde.meta.events.length >= 50, `événements fusionnés: ${monde.meta.events.length}`);
  assert.ok(monde.meta.byZone.EU.n > 0 && monde.meta.byZone.US.n > 0);
  assert.equal(monde.meta.details[`rfr:${rfrTop[0].slug}`].decks.length, 57);
  assert.deepEqual(monde.news.fr, [], 'ancien champ fr vide (1 version)');
  assert.ok(monde.news.items.filter(i => i.src === 'rfr').length >= 3, 'articles FR récents (fenêtre 60 j) dans news.items');
  assert.ok(Array.isArray(monde.warnings) && monde.warnings.some(w => w.startsWith('prb.rules'))); // source muette → warning, section gardée
  assert.equal(monde.rules.length, 0);
  assert.ok(monde.credits.includes('OpenRift'));
  assert.ok(monde.meta.winRates && typeof monde.meta.winRates === 'object');
  // la progression est rapportée (listes puis détails) pour l'indicateur de chargement
  assert.equal(r.ok, true);
  const prog = [];
  const m3 = fakeMatcher();
  const { api: api3 } = fakeApi(m3, pages);
  await W.refreshWorld(api3, { force: true, now: now + 1000, onProgress: (p) => prog.push(p) });
  assert.ok(prog.length >= 15, `progression: ${prog.length}`);
  assert.equal(prog[0].phase, 'listes');
  assert.ok(prog.some(p => p.phase === 'details'));
  assert.equal(prog.at(-1).done, prog.at(-1).total);
  // la couche v2 passe la validation d’electron/content.cjs
  assert.equal(layerProblem({ kind: 'monde', format: 1, createdAt: monde.fetchedAt, source: { label: 'x', url: 'https://riftatlas.com/events' }, data: monde }, 'monde', '/tmp'), null);
});

test('refreshWorld : S/A des 30 derniers jours lus + competitive/complete OpenRift (D1), phase decks, window/byZonePrev/history, preloaded', async () => {
  const m = fakeMatcher();
  const now = Date.parse('2026-12-01T12:00:00Z');
  const today = W.isoDay(now);
  const from30 = W.isoDay(Date.parse(`${today}T12:00:00Z`) - W.FR_DETAIL_DAYS * 864e5);
  const rfrTop = W.parseFrTournaments(FX.tournois)
    .filter(e => /^[SA]$/.test(e.tier || '') && e.date && e.date <= today && e.date >= from30)
    .slice(0, W.FR_DETAIL_MAX);
  assert.ok(rfrTop.length >= 20, `S/A dans la fenêtre : ${rfrTop.length}`);
  const pages = {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.RULES_HUB_URL]: rulesHubHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
    [W.FR_TOURNOIS_URL]: FX.tournois,
    [W.FR_META_URL]: FX.meta,
    [W.FR_ARTICLES_URL]: FX.articles,
    [W.ortEventsUrl(50, 0)]: FX.ortCompetitive,   // contient le « competitive » terminé passé (D1)
  };
  for (let k = 1; k < W.ORT_LIST_PAGES; k++) pages[W.ortEventsUrl(50, k * 50)] = FX.ortP1;
  for (const e of rfrTop) pages[W.frTournamentUrl(e.slug)] = e.slug === 'riftbound-showdown-budapest-2026-11-28' ? FX.tournoiBudapest : FX.tournoiEurope;
  for (const e of rfrTop) {
    const d = W.parseFrTournament(e.slug === 'riftbound-showdown-budapest-2026-11-28' ? FX.tournoiBudapest : FX.tournoiEurope);
    for (const x of W.decksToPreload({ [`rfr:${e.slug}`]: { src: 'rfr', date: e.date, decks: d.decks } }, [{ id: `rfr:${e.slug}`, tier: e.tier }], {}, { today })) {
      pages[W.frDeckUrl(x.slug)] = FX.deckOrnn;
    }
  }
  pages[W.ortEventUrl('event-2026-11-30-kz4kt7')] = FX.ortBudapest;
  const { api, calls } = fakeApi(m, pages);
  const prog = [];
  const r = await W.refreshWorld(api, { force: true, now, onProgress: (p) => prog.push(p) });
  assert.equal(r.ok, true);
  // détails : chaque S/A de la fenêtre + le competitive/complete OpenRift, jamais les upcoming (D1/D2)
  for (const e of rfrTop) assert.ok(calls.fetch.includes(W.frTournamentUrl(e.slug)), `détail lu : ${e.slug}`);
  assert.ok(calls.fetch.includes(W.ortEventUrl('event-2026-11-30-kz4kt7')), 'détail OpenRift competitive/complete lu (D1)');
  assert.ok(!calls.fetch.some(u => /12-13|upcoming/.test(u)), 'aucun événement futur lu');
  // phases : listes → détails → decks
  assert.ok(prog.some(p => p.phase === 'decks'), 'phase decks dans la progression');
  // couche installée avec les nouveaux champs
  const monde = m.monde;
  assert.deepEqual(monde.meta.window, { days: W.META_WINDOW_DAYS, from: from30, to: today });
  assert.ok(monde.meta.byZonePrev && Object.keys(monde.meta.byZonePrev).length > 0, 'période précédente agrégée');
  assert.ok(Array.isArray(monde.meta.history) && monde.meta.history.length === 1, 'un instantané hebdomadaire');
  assert.match(monde.meta.history[0].week, /^\d{4}-W\d{2}$/);
  assert.ok(monde.meta.history[0].zones && Object.keys(monde.meta.history[0].zones).length > 0);
  assert.ok(monde.meta.details['ort:event-2026-11-30-kz4kt7'], 'détail competitive/complete dans la couche');
  // decklists préchargées, toutes marquées preloaded
  const deckKeys = Object.keys(monde.meta.decks);
  assert.ok(deckKeys.length > 0, 'des decklists préchargées');
  assert.ok(deckKeys.every(s => /^[a-z0-9-]{5,120}$/.test(s) && monde.meta.decks[s].preloaded === true));
  assert.ok(deckKeys.every(s => monde.meta.decks[s].event && monde.meta.decks[s].event.startsWith('rfr:')));
  assert.equal(r.decks, deckKeys.length);
  assert.equal(W.DECK_PRELOAD_TOP, 8);
  assert.equal(W.FR_DETAIL_DAYS, 30);
});

test('refreshWorld : refus 403 sur toutes les decklists → arrêt rapporté, couche installée quand même', async () => {
  const m = fakeMatcher();
  const now = Date.parse('2026-12-01T12:00:00Z');
  const today = W.isoDay(now);
  const from30 = W.isoDay(Date.parse(`${today}T12:00:00Z`) - W.FR_DETAIL_DAYS * 864e5);
  const rfrTop = W.parseFrTournaments(FX.tournois)
    .filter(e => /^[SA]$/.test(e.tier || '') && e.date && e.date <= today && e.date >= from30)
    .slice(0, W.FR_DETAIL_MAX);
  const pages = {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
    [W.FR_TOURNOIS_URL]: FX.tournois,
    [W.FR_META_URL]: FX.meta,
    [W.FR_ARTICLES_URL]: FX.articles,
    [W.ortEventsUrl(50, 0)]: FX.ortP1,
  };
  for (let k = 1; k < W.ORT_LIST_PAGES; k++) pages[W.ortEventsUrl(50, k * 50)] = FX.ortP1;
  for (const e of rfrTop) pages[W.frTournamentUrl(e.slug)] = FX.tournoiEurope;
  // aucune page de decklist : tout est refusé → arrêt de la phase, couche quand même
  const { api } = fakeApi(m, pages);
  const r = await W.refreshWorld(api, { force: true, now });
  assert.equal(r.ok, true, 'la couche est installée malgré le refus');
  assert.equal(r.decks, 0);
  assert.ok(r.warnings.some(w => w.startsWith('decks: lectures refusées, arrêt')));
  assert.deepEqual(m.monde.meta.decks, {});
});

test('refreshWorldEvent : événement futur refusé (D2), aucune lecture réseau', async () => {
  const m = fakeMatcher();
  const now = Date.parse('2026-12-01T12:00:00Z');
  const { api, calls } = fakeApi(m, {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
  });
  await W.refreshWorld(api, { force: true, now });
  m.monde.meta.events.push({ id: 'rfr:future-showdown-2026-12-13', slug: 'future-showdown-2026-12-13', name: 'Future Showdown', date: '2026-12-13', src: ['rfr'], url: 'https://riftboundfrance.fr/tournois/future-showdown-2026-12-13' });
  const r = await W.refreshWorldEvent('future-showdown-2026-12-13', api, { now });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'future');
  assert.ok(!calls.fetch.some(u => u.includes('future-showdown')));
  assert.ok(!m.monde.meta.details['rfr:future-showdown-2026-12-13']);
});

test('refreshWorldEvent v2 : détail riftatlas réel (budapest) fusionné dans la couche', async () => {
  const m = fakeMatcher();
  const { api } = fakeApi(m, {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
    [W.atlasEventUrl('budapest-showdown-main-event')]: FX.atlBudapest,
  });
  await W.refreshWorld(api, { force: true, now: Date.now() });
  const r = await W.refreshWorldEvent('budapest-showdown-main-event', api);
  assert.equal(r.ok, true);
  const d = m.monde.meta.details['atl:budapest-showdown-main-event'];
  assert.equal(d.metagame.length, 42);
  assert.equal(d.top8.length, 8);
});

test('refreshWorldDeck : decklist lue à la demande, cachée 7 j, slug filtré', async () => {
  const m = fakeMatcher();
  const slug = 'deck-kennen-heart-of-the-tempest-345106';
  const { api } = fakeApi(m, {
    [W.ATLAS_EVENTS_URL]: atlasEventsHtml,
    [W.RIOT_NEWS_URL]: riotNewsHtml,
    [W.ORG_NEWS_URL]: orgNewsHtml,
    [W.FR_TOURNOIS_URL]: FX.tournois,
    [W.frDeckUrl(slug)]: FX.deck,
  });
  await W.refreshWorld(api, { force: true, now: Date.now() });
  const r = await W.refreshWorldDeck(slug, api, { now: Date.now() });
  assert.equal(r.ok, true);
  assert.ok(r.deck.code.startsWith('L:ven-155-166'));
  assert.ok(m.monde.meta.decks[slug].fetchedAt);
  const again = await W.refreshWorldDeck(slug, api, { now: Date.now() });
  assert.equal(again.cached, true);
  assert.equal((await W.refreshWorldDeck('../etc/passwd', api)).reason, 'bad-slug');
  assert.equal((await W.refreshWorldDeck(slug, null)).reason, 'pc-only');
});

test('worldNewsItems v2 (PLAN-actus) : news.items + AUCUN événement de liste (D2), carte « grand tournoi » S ≤ 7 j', (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 29));
  const items = W.worldNewsItems({
    news: { items: [
      { id: 'rfr:best-of-stuttgart', src: 'rfr', lang: 'fr', date: '2026-11-23', title: 'Best of Stuttgart', text: '…', url: 'https://riftboundfrance.fr/articles/best-of-stuttgart', theme: 'fr', level: 'main', flags: [], img: null },
      { id: 'prb:ban', src: 'prb', lang: 'en', date: '2026-11-13', title: 'Ban List Updates', text: '', url: 'https://playriftbound.com/en-us/news/announcements/ban-list-updates', theme: 'rules', level: 'main', flags: ['ban'], img: null },
    ] },
    meta: { events: [
      { slug: 'europe-regional-championship', name: 'Europe Regional Championship 2026', date: '2026-11-08', players: 315, src: ['rfr'], tier: 'A', url: 'https://riftboundfrance.fr/tournois/europe-regional-championship', top8: [{ legend: 'Kennen' }] },
      { slug: 'budapest-showdown', name: 'Budapest Showdown', date: '2026-11-28', players: 545, src: ['rfr', 'ort'], tier: 'S', top8: [{ rank: 1, player: 'PoW Kapi', legend: 'Ornn', record: '12-0-2' }] },
    ], details: {} },
  });
  assert.ok(!items.some(i => i.id.startsWith('evt-')), 'plus aucun événement de liste dans le fil (D2)');
  const fr = items.find(i => i.id === 'rfr:best-of-stuttgart');
  assert.equal(fr.kind, 'fr');
  assert.equal(fr.src, 'Riftbound France');
  const tour = items.find(i => i.kind === 'tour');
  assert.ok(tour, 'carte grand tournoi (tier S ≤ 7 j)');
  assert.match(tour.title, /PoW Kapi gagne avec Ornn/);
  assert.match(tour.text, /545 joueurs/);
  // filtre de langue : en anglais, les items FR sont masqués
  const en = W.worldNewsItems({ news: { items: [
    { id: 'a', src: 'rfr', lang: 'fr', date: '2026-11-23', title: 'FR', text: '', url: null, theme: 'fr', level: 'main', flags: [], img: null },
    { id: 'b', src: 'prb', lang: 'en', date: '2026-11-23', title: 'EN', text: '', url: null, theme: 'rules', level: 'main', flags: [], img: null },
  ] }, meta: { events: [] } }, { lang: 'en' });
  assert.deepEqual(en.map(i => i.id), ['b']);
});

test('couche « monde » schema 2 : validation v2 (byZone, decks, news.fr, warnings, credits), v1 accepté', () => {
  const v2 = mondeLayer({
    schema: 2,
    fetchedAt: '2026-11-30T12:00:00.000Z',
    sources: W.WORLD_SOURCES,
    meta: {
      events: [{ slug: 'europe-regional-championship', name: 'Europe', date: '2026-11-08', country: 'DE', zone: 'EU', src: ['rfr', 'ort'], url: 'https://riftboundfrance.fr/tournois/europe-regional-championship', top8: [] }],
      details: {},
      byZone: { EU: { n: 315, legends: [] } },
      winRates: { EU: { n: 10, legends: [] } },
      decks: { 'deck-kennen-345106': { code: 'L:ven-155-166', cards: [], fetchedAt: '2026-11-30T12:00:00.000Z' } },
    },
    news: { riot: [], community: [], fr: [{ date: '2026-11-23', title: 'T', text: '', url: 'https://riftboundfrance.fr/articles/x', cat: 'Tournoi', country: 'DE' }] },
    rules: [],
    credits: ['OpenRift', 'Riftbound France'],
    warnings: ['rfr.meta: format changé'],
  });
  assert.equal(layerProblem(v2, 'monde', '/tmp'), null);
  // v1 (2026-11-30) toujours relu sans erreur
  assert.equal(layerProblem(mondeLayer(), 'monde', '/tmp'), null);
  // refusées : schéma inconnu, news.fr invalide, deck invalide, événement avec mauvaise url
  assert.ok(layerProblem(mondeLayer({ schema: 3, fetchedAt: '2026-11-30T12:00:00.000Z' }), 'monde', '/tmp'));
  assert.ok(layerProblem(mondeLayer({ fetchedAt: '2026-11-30T12:00:00.000Z', news: { riot: [], community: [], fr: [{ date: 'x', title: '' }] } }), 'monde', '/tmp'));
  assert.ok(layerProblem(mondeLayer({ fetchedAt: '2026-11-30T12:00:00.000Z', meta: { events: [], details: {}, decks: { 'deck-x': { code: 1, cards: [] } } } }), 'monde', '/tmp'));
  assert.ok(layerProblem(mondeLayer({ fetchedAt: '2026-11-30T12:00:00.000Z', meta: { events: [{ slug: 'ok-slug', name: 'x', url: 'javascript:alert(1)' }], details: {} } }), 'monde', '/tmp'));
  // limite relevée à 1500 (8 pages OpenRift × 50 + rfr + atl ≈ 650 réels le 2026-11-30) : 1501 refusés
  const many = Array.from({ length: 1501 }, (_, i) => ({ slug: `e-${i}`, name: 'x' }));
  assert.ok(layerProblem(mondeLayer({ fetchedAt: '2026-11-30T12:00:00.000Z', meta: { events: many, details: {} } }), 'monde', '/tmp'));
});
