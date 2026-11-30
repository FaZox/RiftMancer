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

test('riftbound.org/news : articles, tag, date, résumé, url absolue', () => {
  const news = W.parseOrgNews(orgNewsHtml);
  assert.equal(news.length, 2);
  assert.equal(news[0].title, 'Riftbound Gift of the Rift Bundle: contents, price and release date');
  assert.equal(news[0].date, '2026-11-27');
  assert.equal(news[0].tag, 'Riftbound updates');
  assert.equal(news[0].url, 'https://riftbound.org/news/gift-of-the-rift-bundle');
  assert.match(news[0].text, /anniversary/);
  assert.equal(news[1].date, '2026-11-13');
  // repli sur les liens /news/<slug> quand il n’y a pas d’<article>
  const links = W.parseOrgNews('<a href="/news/some-thing">Some thing</a>');
  assert.equal(links.length, 1);
  assert.equal(links[0].title, 'Some thing');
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
  assert.equal(r.news, 4);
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
  assert.equal(calls.install[0].layer.data.news.riot.length, 2);
  assert.ok(W.mondeFresh(Date.now()));
  // deuxième appel dans les 6 h : rien n’est relu
  const r2 = await W.refreshWorld(api, { now: Date.now() });
  assert.equal(r2.cached, true);
  assert.equal(calls.fetch.length, 4);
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
  const d = m.monde.meta.details['budapest-showdown-main-event'];
  assert.equal(d.metagame.length, 2);
  assert.equal(d.top8[2].legend, 'Master Yi');
  assert.equal(calls.install.at(-1).kind, 'monde');
  // les autres sources ne sont pas relues
  assert.ok(!calls.fetch.includes(W.ORG_NEWS_URL) || calls.fetch.filter(u => u === W.ORG_NEWS_URL).length === 1);
  // slug invalide → refusé avant tout appel
  const bad = await W.refreshWorldEvent('../etc/passwd', api);
  assert.equal(bad.reason, 'bad-slug');
});
