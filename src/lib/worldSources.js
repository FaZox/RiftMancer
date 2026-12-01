import { useEffect, useState } from 'react';
import { tx } from './i18n.js';
import { getMatcher } from './cardMatcher.js';
import { rscPayload, jsonAfter, strAfter } from './rscPayload.js';

import { countryToZone } from './worldRegions.js';

import { mergeEvents, aggregateByZone, winRatesByZone, normSlug, legendKey } from './worldMeta.js';

/**
 * World sources of the Jeux pages (étude §2 du PLAN-jeux-pages.md, rapport
 * archive/maquettes/ETUDE-sources-jeux.md, révision v2 : SPEC-sources-monde.md):
 * public pages read ONCE every 6 h at most, through the PC app's main process
 * only (electron/contentFetch.cjs, whitelisted addresses, honest user-agent,
 * no workaround of a refusal).
 *
 *   - riftatlas.com/events + /events/<slug> : public tournaments (top 8, metagame
 *     per legend with a precomputed win rate). No API, no /decks/view (forbidden).
 *   - playriftbound.com/en-us/news/ : Riot's official news (external links dropped).
 *   - riftbound.org/news : spoilers / releases (fan site, « do not overload »).
 *   - riftboundfrance.fr : /tournois (+ /tournois/<slug>, /decks/deck-…, /meta, /articles)
 *     — tournaments, decklists (RSC payload), FR meta and FR news.
 *   - openrift.app/api/v1/meta/events(+/<slug>) : tournaments JSON (country, W-L-D).
 *
 * The result is installed as a « monde » content layer (electron/content.cjs, schema 2),
 * so it is in the served catalog: the phone gets it at the sync, like the
 * rulings. Pure parsers (tests/worldSources.test.mjs on tests/fixtures/monde/),
 * then refreshWorld() / refreshWorldEvent() / refreshWorldDeck() (PC only) and useMonde().
 */


export const ATLAS_EVENTS_URL = 'https://riftatlas.com/events';
export const atlasEventUrl = (slug) => `https://riftatlas.com/events/${slug}`;
export const RIOT_NEWS_URL = 'https://playriftbound.com/en-us/news/';
export const RULES_HUB_URL = 'https://playriftbound.com/en-us/rules-hub/';
export const ORG_NEWS_URL = 'https://riftbound.org/news';
export const FR_BASE = 'https://riftboundfrance.fr';

export const FR_TOURNOIS_URL = `${FR_BASE}/tournois`;

export const FR_META_URL = `${FR_BASE}/meta`;

export const FR_ARTICLES_URL = `${FR_BASE}/articles`;

export const frTournamentUrl = (slug) => `${FR_BASE}/tournois/${slug}`;

export const frDeckUrl = (slug) => `${FR_BASE}/decks/${slug}`;

export const ORT_EVENTS_URL = 'https://openrift.app/api/v1/meta/events';

export const ortEventsUrl = (limit = 50, offset = 0) => `${ORT_EVENTS_URL}?limit=${limit}&offset=${offset}`;

export const ortEventUrl = (slug) => `${ORT_EVENTS_URL}/${slug}`;

/** Budget requêtes OpenRift par rafraîchissement (SPEC § 3) : 8 pages de liste + 3 détails. */
export const ORT_LIST_PAGES = 8;

export const ORT_DETAILS = 3;

/** Détail des 8 derniers tournois S/A de riftboundfrance (SPEC § 3). */
export const FR_DETAILS = 8;

/** Cache d'une decklist lue à la demande (SPEC § 3) : 7 jours. */
export const DECK_CACHE_MS = 7 * 864e5;

/** Crédits affichés avec les données « Monde » (SPEC § 5.5). */
export const WORLD_CREDITS = ['OpenRift', 'Riftbound France', 'RiftAtlas', 'playriftbound.com', 'riftbound.org'];

export const WORLD_SOURCES = [
  { label: 'RiftAtlas · tournois (riftatlas.com)', url: ATLAS_EVENTS_URL },
  { label: 'Site officiel (playriftbound.com)', url: RIOT_NEWS_URL },
  { label: 'Règles officielles (rules hub)', url: RULES_HUB_URL },
  { label: 'riftbound.org (site fan)', url: ORG_NEWS_URL },
  { label: 'Riftbound France · tournois, decks, méta, actus (riftboundfrance.fr)', url: FR_TOURNOIS_URL },
  { label: 'OpenRift · événements (openrift.app)', url: ortEventsUrl(50, 0) },
];
/** Plan §2.2: at most one read every 6 h, with a cache on the device. */
export const MIN_REFRESH_MS = 6 * 3600e3;

export class MondeReadError extends Error {}

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
/** « Nov 28, 2026 » / « November 28, 2026 » → « 2026-11-28 » (null if not a date). */
export function isoDateLong(text) {
  const m = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(String(text || ''));
  const mo = m && MONTHS[m[1].toLowerCase()];
  return mo ? `${m[3]}-${String(mo).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}` : null;
}
/** « 11/23/2026 » → « 2026-11-23 » (null if not a real date). */
export function isoDateUs(text) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(text || '').trim());
  if (!m) return null;
  const mo = +m[1], day = +m[2];
  if (mo < 1 || mo > 12 || day < 1 || day > 31) return null;
  return `${m[3]}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
/** « 2026-11-23T10:00:00Z » → « 2026-11-23 » (null if not a date). */
export function isoDateIso(text) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(text || '').trim());
  return m ? m[1] : null;
}
const isoDate = (text) => isoDateLong(text) || isoDateUs(text) || isoDateIso(text);

const MONTHS_FR = {
  janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7,
  août: 8, aout: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12, decembre: 12,
};
/** « 23 novembre 2026 » → « 2026-11-23 » (null si ce n'est pas une date). */
export function isoDateFr(text) {
  const m = /(\d{1,2})(?:er|ère|re)?\s+(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)\s+(\d{4})/i.exec(String(text || ''));
  const mo = m && MONTHS_FR[m[2].toLowerCase()];
  return mo ? `${m[3]}-${String(mo).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}` : null;
}


const decode = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&#39;|&#x27;|&rsquo;|’/g, "'").replace(/&quot;/g, '"')
  .replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** The page's flattened text (tags removed). */
const flat = (html) => decode(html);
const pct = (s) => { const m = /(\d+(?:[.,]\d+)?)\s*%/.exec(String(s || '')); return m ? Math.round(parseFloat(m[1].replace(',', '.'))) : null; };
const int = (s) => { const m = /(\d[\d ]*)/.exec(String(s || '')); return m ? parseInt(m[1].replace(/\s/g, ''), 10) : null; };

/** All the tables of a page: [{ head: [text…], rows: [{ cells: [{ text, html }] }] }]. */
function tables(html) {
  const out = [];
  const tre = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tm;
  while ((tm = tre.exec(html))) {
    const rows = [];
    const rre = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let rm;
    while ((rm = rre.exec(tm[1]))) {
      const cells = [];
      const cre = /<(t[dh])\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let cm;
      while ((cm = cre.exec(rm[1]))) cells.push({ text: decode(cm[2]), html: cm[2] });
      if (cells.length) rows.push({ cells });
    }
    if (rows.length) out.push({ head: rows[0].cells.map(c => c.text), rows: rows.slice(1) });
  }
  return out;
}

/** Sections of a page cut at its <h2>: [{ title, body }]. */
function sections(html) {
  const parts = String(html || '').split(/<h2\b[^>]*>/i);
  const out = [];
  for (let i = 1; i < parts.length; i++) {
    const end = parts[i].indexOf('</h2>');
    if (end < 0) continue;
    out.push({ title: decode(parts[i].slice(0, end)), body: parts[i].slice(end + 5) });
  }
  return out;
}

/** The /events/<slug> links of a page, in order: [{ slug, name }]. */
function eventLinks(html) {
  const out = [];
  const seen = new Set();
  const re = /<a\b[^>]*href="\/events\/([a-z0-9-]{3,80})\/?(?:#[^"]*)?"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const name = decode(m[2]);
    if (seen.has(m[1]) || !name) continue;
    seen.add(m[1]);
    out.push({ slug: m[1], name });
  }
  return out;
}

/**
 * riftatlas.com/events → [{ slug, name, date, players, winner }] sorted by date
 * (most recent first). The « More events » table gives date/players/winner; the
 * « Premier events » cards give the name. Anything unreadable is null, never invented.
 */
export function parseAtlasEvents(html) {
  const text = flat(html);
  const fromTable = new Map();
  for (const t of tables(html)) {
    const hi = t.head.findIndex(h => /^event$/i.test(h));
    if (hi < 0) continue;
    const di = t.head.findIndex(h => /^date$/i.test(h));
    const wi = t.head.findIndex(h => /winner/i.test(h));
    for (const row of t.rows) {
      const cell = row.cells[hi];
      const link = cell && /href="\/events\/([a-z0-9-]{3,80})/.exec(cell.html);
      if (!link) continue;
      const pi = row.cells.findIndex(c => /players/i.test(c.text));
      fromTable.set(link[1], {
        date: di >= 0 && row.cells[di] ? isoDate(row.cells[di].text) : null,
        players: pi >= 0 ? int(row.cells[pi].text) : null,
        winner: wi >= 0 && row.cells[wi] ? (decode(row.cells[wi].text) || null) : null,
      });
    }
  }
  const events = [];
  const seen = new Set();
  for (const l of eventLinks(html)) {
    if (seen.has(l.slug)) continue;
    seen.add(l.slug);
    // in the flattened text the date stands just before the name, the player count just after
    const i = text.indexOf(l.name);
    const before = i >= 0 ? text.slice(Math.max(0, i - 80), i) : '';
    const after = i >= 0 ? text.slice(i, i + 200) : '';
    const pm = /(\d[\d ]*)\s*players/i.exec(after);
    const row = fromTable.get(l.slug) || {};
    events.push({
      slug: l.slug,
      name: l.name,
      date: row.date || isoDate(before) || null,
      players: row.players ?? (pm ? int(pm[1]) : null),
      winner: row.winner || null,
    });
  }
  return events.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

const normLegend = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

/**
 * One « Top 8 » / standing line: « 1 PoW Kapi Ornn 12-0-2 » → { player, legend, record }.
 * The legend is the trailing words that match a known legend name (multi-word included).
 */
function parseRecordLine(t, legendSet) {
  const rec = /(\d+-\d+(?:-\d+)?)\s*$/.exec(t);
  if (!rec) return null;
  const words = t.slice(0, rec.index).replace(/^\d+[.)]?\s*/, '').trim().split(/\s+/).filter(Boolean);
  for (let len = Math.min(3, words.length); len >= 1; len--) {
    const cand = normLegend(words.slice(words.length - len).join(' '));
    if (cand && legendSet.has(cand)) {
      return { player: words.slice(0, words.length - len).join(' ').trim(), legend: words.slice(words.length - len).join(' '), record: rec[1] };
    }
  }
  return { player: words.join(' ').trim(), legend: null, record: rec[1] };
}

const listItems = (html) => {
  const out = [];
  const re = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = re.exec(html))) { const t = decode(m[1]); if (t) out.push(t); }
  return out;
};

/**
 * riftatlas.com/events/<slug> → { name, date, players, top8: [{ player, legend, record }],
 * metagame: [{ legend, share, top8, winrate }], standings: [{ rank, player, legend, record }] }.
 * `legendNames`: the catalog's legend names (English), to split player / legend on the lines.
 */
export function parseAtlasEvent(html, legendNames = []) {
  const legendSet = new Set(legendNames.map(normLegend).filter(Boolean));
  const text = flat(html);
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const name = h1 ? decode(h1[1]) : null;
  if (!name) throw new MondeReadError(tx('La page a changé et n’a pas pu être lue.'));
  const pm = /(\d[\d,]*)\s*players/i.exec(text);
  const date = isoDate(text.slice(0, 400));
  const out = { name, date, players: pm ? int(pm[1]) : null, top8: [], metagame: [], standings: [] };
  for (const s of sections(html)) {
    const title = s.title.toLowerCase();
    if (title === 'top 8') {
      for (const li of listItems(s.body)) {
        const r = parseRecordLine(li, legendSet);
        if (r && r.player) out.top8.push(r);
      }
    } else if (title === 'metagame') {
      // the table first (Legend / Players / Top 8 / Win rate)
      for (const t of tables(s.body)) {
        const li = t.head.findIndex(h => /^legend/i.test(h));
        if (li < 0) continue;
        const pi = t.head.findIndex(h => /players/i.test(h));
        const ti = t.head.findIndex(h => /top\s*8/i.test(h));
        const wi = t.head.findIndex(h => /win\s*rate/i.test(h));
        for (const row of t.rows) {
          const legend = row.cells[li]?.text;
          if (!legend) continue;
          out.metagame.push({
            legend,
            share: pi >= 0 ? pct(row.cells[pi]?.text) : null,
            top8: ti >= 0 ? int(row.cells[ti]?.text) : null,
            winrate: wi >= 0 ? pct(row.cells[wi]?.text) : null,
          });
        }
      }
      if (!out.metagame.length) {
        // fallback: plain lines « Evelynn 7% 39 0 46% » (share, players, top 8, win rate)
        for (const li of listItems(s.body)) {
          const m = /^(.+?)\s+(\d+(?:[.,]\d+)?)%\s+(\d+)\s+(\d+)\s+(\d+(?:[.,]\d+)?)%$/.exec(li);
          if (m) out.metagame.push({ legend: m[1].trim(), share: pct(m[2] + '%'), top8: int(m[4]), winrate: pct(m[5] + '%') });
        }
      }
      if (!out.metagame.length) {
        // fallback 2: the flattened text of a React-rendered page (no <table>, no <li>)
        const re = /([A-Za-zÀ-ÿ'’&.-][A-Za-zÀ-ÿ'’&. -]{1,40}?)\s+(\d+(?:[.,]\d+)?)%\s+(\d+)\s+(\d+)\s+(\d+(?:[.,]\d+)?)%/g;
        let gm;
        while ((gm = re.exec(flat(s.body)))) {
          const legend = gm[1].replace(/\s+/g, ' ').trim();
          if (legend && !out.metagame.some(x => x.legend === legend)) {
            out.metagame.push({ legend, share: pct(gm[2] + '%'), top8: int(gm[4]), winrate: pct(gm[5] + '%') });
          }
        }
      }
    } else if (title === 'standings') {
      for (const t of tables(s.body)) {
        const pi = t.head.findIndex(h => /player/i.test(h));
        if (pi < 0) continue;
        const ri = t.head.findIndex(h => /^#|^rank/i.test(h));
        const li = t.head.findIndex(h => /^legend/i.test(h));
        const ci = t.head.findIndex(h => /record/i.test(h));
        for (const row of t.rows) {
          const r = parseRecordLine(row.cells[ci]?.text ? `${row.cells[pi]?.text || ''} ${row.cells[li]?.text || ''} ${row.cells[ci].text}` : '', legendSet);
          if (r) out.standings.push({ rank: ri >= 0 ? int(row.cells[ri]?.text) : null, ...r });
        }
      }
    }
  }
  return out;
}

/**
 * playriftbound.com/en-us/news/ (Next.js) → [{ date, category, title, text, url }]
 * most recent first. The articles are the JSON objects of __NEXT_DATA__ that have
 * a title and a date.
 */
export function parseRiotNewsList(html) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(String(html || ''));
  if (!m) return [];
  let data;
  try { data = JSON.parse(m[1]); } catch { return []; }
  const out = [];
  const seen = new Set();
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    const title = typeof o.title === 'string' && o.title.trim() ? o.title.trim() : null;
    const dateRaw = typeof o.publishedAt === 'string' ? o.publishedAt : (typeof o.date === 'string' ? o.date : null);
    if (title && dateRaw) {
      const key = `${title}|${dateRaw}`;
      if (!seen.has(key)) {
        seen.add(key);
        const cat = typeof o.category === 'string' ? o.category : (o.category?.title || o.category?.slug || '');
        const slug = typeof o.slug === 'string' ? o.slug : (o.slug?.current || '');
        const text = [o.summary, o.excerpt, o.description].find(s => typeof s === 'string' && s.trim()) || '';
                // SPEC § 2.9 : ne garder que les chemins /en-us/news/… (un article pointe vers un autre site)
        let url = null;
        if (typeof o.url === 'string' && /^https:\/\/playriftbound\.com\/en-us\/news\/[a-z0-9-]+\/[a-z0-9-]+\/?$/.test(o.url)) url = o.url;
        else if (typeof o.url === 'string' && o.url.startsWith('/en-us/news/')) url = `https://playriftbound.com${o.url}`;
        else if (typeof o.path === 'string' && o.path.startsWith('/en-us/news/')) url = `https://playriftbound.com${o.path}`;
        out.push({
          date: isoDate(dateRaw),
          category: decode(cat) || null,
          title: decode(title),
          text: decode(text),
          url: url || (slug ? `${RIOT_NEWS_URL}${slug.replace(/^\/+|\/+$/g, '')}/` : null),
        });
      }
    }
    for (const k of Object.keys(o)) walk(o[k]);
  })(data);
  return out.filter(n => n.date).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60);
}

/**
 * riftbound.org/news → [{ date, tag, title, text, url }] most recent first.
 * One <article> per news item; fallback: the /news/<slug> links.
 */
export function parseOrgNews(html) {
  const out = [];
  const seen = new Set();
  // Une actu sans date n'a pas sa place dans le fil (et la couche « monde » exige une date)
  const push = (n) => {
    if (!n.title || !n.date || seen.has(n.title)) return;
    seen.add(n.title);
    out.push(n);
  };
  // Format réel (2026-11) : <a class="story" href="/news/<slug>"> avec <time datetime>, story__tag, story__title, story__summary
  // (les <article class="column"> de la page sont des liens de navigation, ignorés)
  const sre = /<a\b[^>]*class="[^"]*\bstory\b[^"]*"[^>]*href="(\/news\/[a-z0-9-]+)\/?"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = sre.exec(String(html || '')))) {
    const body = m[2];
    const title = /<span[^>]*class="[^"]*story__title[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(body);
    const sum = /<span[^>]*class="[^"]*story__summary[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(body);
    const tag = /<span[^>]*class="[^"]*story__tag[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(body);
    const tm = /<time\b[^>]*datetime="([^"]+)"/i.exec(body) || /<time\b[^>]*>([\s\S]*?)<\/time>/i.exec(body);
    push({
      date: tm ? (isoDateIso(tm[1]) || isoDate(tm[1] || '')) : null,
      tag: tag ? decode(tag[1]) : null,
      title: title ? decode(title[1]) : null,
      text: sum ? decode(sum[1]) : '',
      url: `https://riftbound.org${m[1]}`,
    });
  }
  // Repli : ancien format <article> avec <time datetime="…">
  if (!out.length) {
    const are = /<article\b[^>]*>([\s\S]*?)<\/article>/gi;
    while ((m = are.exec(String(html || '')))) {
      const block = m[1];
      const link = /href="(\/news\/[a-z0-9-]+)\/?"/.exec(block);
      const h = /<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i.exec(block);
      const tm = /<time\b[^>]*datetime="([^"]+)"/i.exec(block);
      const p = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(block);
      const tagm = /<(?:span|a|p)\b[^>]*class="[^"]*(?:tag|categor|chip)[^"]*"[^>]*>([\s\S]*?)<\/(?:span|a|p)>/i.exec(block);
      push({
        date: tm ? isoDateIso(tm[1]) : isoDate(flat(block).slice(0, 300)),
        tag: tagm ? decode(tagm[1]) : null,
        title: h ? decode(h[1]) : null,
        text: p ? decode(p[1]) : '',
        url: link ? `https://riftbound.org${link[1]}` : ORG_NEWS_URL,
      });
    }
  }
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 60);
}

/** The rich text of a Next.js page (its __NEXT_DATA__), else the page itself. */
function nextRichText(html) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(String(html || ''));
  if (!m) return String(html || '');
  let data;
  try { data = JSON.parse(m[1]); } catch { return String(html || ''); }
  const parts = [];
  (function walk(o) {
    if (typeof o === 'string') { if (o.includes('<')) parts.push(o); return; }
    if (o && typeof o === 'object') for (const k of Object.keys(o)) walk(o[k]);
  })(data);
  return parts.join('\n');
}

/**
 * playriftbound.com/en-us/rules-hub/ → [{ title, updatedAt, links: [{ url, label }] }]
 * (the official rules documents: Core Rules, Tournament Rules, legality…).
 * One <h3> per section, « Last updated: <date> », the PDF links inside.
 */
export function parseRulesHub(html) {
  const text = nextRichText(html);
  const out = [];
  const re = /<h3\b[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)(?=<h3\b|<h2\b|$)/gi;
  let m;
  while ((m = re.exec(text))) {
    const title = decode(m[1]);
    if (!title) continue;
    const bodyText = decode(m[2]);
    const upd = /last updated:?\s*([A-Za-z]+\s+\d{1,2},\s*\d{4})/i.exec(bodyText);
    const links = [];
    const lre = /<a\b[^>]*href="(https:\/\/[a-z0-9.-]+\/(?:cmsassets\.rgpub\.io\/)?[\w./%-]+\.(?:pdf|zip))"[^>]*>([\s\S]*?)<\/a>/gi;
    let lm;
    while ((lm = lre.exec(m[2]))) links.push({ url: lm[1], label: decode(lm[2]) || lm[1] });
    out.push({ title, updatedAt: upd ? isoDateLong(upd[1]) : null, links });
  }
  if (!out.length) throw new MondeReadError(tx('La page a changé et n’a pas pu être lue.'));
  return out;
}


// ─── riftboundfrance.fr (RSC) et openrift.app (JSON) — SPEC-sources-monde.md § 2 ──

/** Base64 → texte binaire (le code deck est ASCII pur) : atob, sinon décodage manuel. */
const b64decode = (s) => {
  if (typeof atob === 'function') return atob(s);
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = String(s).replace(/[^A-Za-z0-9+/=]/g, '');
  let out = '';
  for (let i = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].map(k => A.indexOf(clean[i + k] || '')).reduce((a, v, k) => (a << 6) | (v < 0 ? 0 : v), 0);
    out += String.fromCharCode((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return out.slice(0, out.length - pad);
};

const parseJsonSafe = (text) => {
  try { const j = JSON.parse(String(text || '')); return (j && typeof j === 'object') ? j : null; } catch { return null; }
};

/**
 * riftboundfrance.fr/tournois → [{ slug, name, date, tier, set, location, countryCode,
 * playerCount, deckCount, articles, topDecks }] triés par date décroissante.
 * Ancre RSC `"tournaments":[`. null si la page a changé (jamais d'exception).
 */
export function parseFrTournaments(html) {
  const arr = jsonAfter(rscPayload(html), '"tournaments":[');
  if (!Array.isArray(arr) || !arr.length) return null;
  const out = arr.map(t => ({
    slug: String(t.slug || ''),
    name: decode(t.name || ''),
    date: isoDateIso(t.date) || null,
    tier: typeof t.tier === 'string' ? t.tier : null,
    set: typeof t.set === 'string' ? t.set : null,
    location: decode(t.location || '') || null,
    countryCode: typeof t.countryCode === 'string' ? t.countryCode.toUpperCase() : null,
    playerCount: Number.isInteger(t.playerCount) ? t.playerCount : null,
    deckCount: Number.isInteger(t.deckCount) ? t.deckCount : null,
    articles: (Array.isArray(t.articles) ? t.articles : []).map(a => ({ slug: a.slug || null, title: decode(a.title || ''), isTop8: !!a.isTop8, isBestOf: !!a.isBestOf })),
    topDecks: (Array.isArray(t.topDecks) ? t.topDecks : []).map(d => ({
      placement: d.placement || null, placementNum: Number.isInteger(d.placementNum) ? d.placementNum : null,
      playerName: decode(d.playerName || ''), legendName: decode(d.legendName || ''),
      slug: typeof d.slug === 'string' ? d.slug : null, record: typeof d.record === 'string' ? d.record : null,
    })),
  })).filter(t => /^[a-z0-9-]{3,100}$/.test(t.slug) && t.name);
  if (!out.length) return null;
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

/**
 * riftboundfrance.fr/tournois/<slug> → { decks, legendCounts, totalCount, filteredCount }.
 * Ancres RSC `"decks":[` (toutes les decklists publiées) et `"legendCounts":{`.
 * null si la page a changé.
 */
export function parseFrTournament(html) {
  const payload = rscPayload(html);
  const decks = jsonAfter(payload, '"decks":[');
  if (!Array.isArray(decks) || !decks.length) return null;
  const legendCountsRaw = jsonAfter(payload, '"legendCounts":{') || {};
  const tm = /"totalCount":(\d+)/.exec(payload);
  const fm = /"filteredCount":(\d+)/.exec(payload);
  return {
    decks: decks.map(d => ({
      slug: typeof d.slug === 'string' ? d.slug : null,
      legendName: decode(d.legendName || ''),
      playerName: decode(d.playerName || ''),
      placement: d.placement || null,
      placementNum: Number.isInteger(d.placementNum) ? d.placementNum : null,
      record: typeof d.record === 'string' ? d.record : null,
      interdites: (Array.isArray(d.interdites) ? d.interdites : []).map(x => decode(x)),
    })).filter(d => d.slug),
    legendCounts: Object.fromEntries(Object.entries(legendCountsRaw).map(([k, v]) => [decode(k), Number(v) || 0])),
    totalCount: tm ? Number(tm[1]) : null,
    filteredCount: fm ? Number(fm[1]) : null,
  };
}

/**
 * riftboundfrance.fr/decks/deck-<…> → { title, legendName, playerName, tournamentContext,
 * code (décodé), cards, priceTotal }. Ancres `"cards":[`, `"deckbuilderCode":"` (base64),
 * `"deckTitle":"`, `"prix":{` (total seul : les liens d'affiliation ne sont pas relus).
 * null si la page a changé.
 */
export function parseFrDeck(html) {
  const payload = rscPayload(html);
  const cards = jsonAfter(payload, '"cards":[');
  const code64 = strAfter(payload, '"deckbuilderCode":');
  if (!Array.isArray(cards) || !cards.length || !code64) return null;
  let code = null;
  try { code = b64decode(code64); } catch { return null; }
  if (!/^[LMCRBS]:/i.test(code || '')) return null;
  const prix = jsonAfter(payload, '"prix":{');
  return {
    title: strAfter(payload, '"deckTitle":'),
    legendName: strAfter(payload, '"legendName":'),
    playerName: strAfter(payload, '"playerName":'),
    tournamentContext: strAfter(payload, '"tournamentContext":'),
    code,
    cards: cards.map(c => ({
      name: decode(c.name || ''), type: c.type || null, quantity: Number(c.quantity) || 0,
      section: c.section || null, cost: c.cost ?? null, rarity: c.rarity || null,
      domains: Array.isArray(c.domains) ? c.domains : [],
    })),
    priceTotal: prix && Number.isFinite(prix.total) ? Math.round(prix.total * 100) / 100 : null,
  };
}

/**
 * riftboundfrance.fr/meta → { tranches, legendes }. Ancres `"tranches":[` (champ complet :
 * joueurs classés par Légende et par tournoi) et `"legendes":[`. null si la page a changé.
 */
export function parseFrMeta(html) {
  const payload = rscPayload(html);
  const tranches = jsonAfter(payload, '"tranches":[');
  if (!Array.isArray(tranches) || !tranches.length) return null;
  const legendes = jsonAfter(payload, '"legendes":[') || [];
  return {
    tranches: tranches.map(t => ({
      legendName: decode(t.legendName || ''), tournament: decode(t.tournament || ''),
      set: typeof t.set === 'string' ? t.set : null, count: Number(t.count) || 0,
    })).filter(t => t.legendName && t.count > 0),
    legendes: (Array.isArray(legendes) ? legendes : []).map(l => ({
      legendName: decode(l.legendName || ''), shortName: decode(l.shortName || ''), iconUrl: typeof l.iconUrl === 'string' ? l.iconUrl : null,
    })),
  };
}

/**
 * riftboundfrance.fr/articles → [{ date, cat, country, title, text, url }] par carte
 * `a.card-hover`, date FR (« 23 novembre 2026 »), catégorie, drapeau du pays.
 * null si aucune carte (page changée).
 */
export function parseFrArticles(html) {
  const out = [];
  const seen = new Set();
  const re = /<a\b[^>]*class="[^"]*card-hover[^"]*"[^>]*href="(\/articles\/[a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const slug = m[1].slice('/articles/'.length);
    if (seen.has(slug)) continue;
    seen.add(slug);
    const body = m[2];
    const h2 = /<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(body);
    const title = h2 ? decode(h2[1]) : null;
    if (!title) continue;
    const cat = /<span[^>]*class="[^"]*uppercase[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(body);
    const flag = /\/img\/flags\/([a-z]{2})\.svg/i.exec(body);
    const dm = /(\d{1,2}\s+(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)\s+\d{4})/i.exec(body);
    const p = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(body);
    out.push({
      date: dm ? isoDateFr(dm[1]) : null,
      cat: cat ? decode(cat[1]) : null,
      country: flag ? flag[1].toUpperCase() : null,
      title,
      text: p ? decode(p[1]) : '',
      url: `${FR_BASE}/articles/${slug}`,
    });
  }
  if (!out.length) return null;
  return out.filter(a => a.date).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60);
}

/**
 * openrift.app /api/v1/meta/events?limit=&offset= (JSON) → { total, events: […] }.
 * Les filtres country/tier sont ignorés côté serveur : on filtre côté client.
 * null si le JSON est invalide.
 */
export function parseOrEvents(text) {
  const j = parseJsonSafe(text);
  if (!j || !Array.isArray(j.events)) return null;
  const events = j.events.map(e => ({
    slug: String(e.slug || ''),
    name: String(e.name || ''),
    eventDate: isoDateIso(e.eventDate) || null,
    format: typeof e.format === 'string' ? e.format : null,
    tier: typeof e.tier === 'string' ? e.tier : null,
    status: typeof e.status === 'string' ? e.status : null,
    country: typeof e.country === 'string' ? e.country.toUpperCase() : null,
    location: typeof e.location === 'string' && e.location ? e.location : null,
    playerCount: Number.isInteger(e.playerCount) ? e.playerCount : null,
    deckCount: Number.isInteger(e.deckCount) ? e.deckCount : null,
    topFinishes: (Array.isArray(e.topFinishes) ? e.topFinishes : []).map(t => ({
      rank: Number.isInteger(t.rank) ? t.rank : null,
      playerName: t.playerName || t.player || null,
      legendName: t.legend?.name || t.legendName || null,
      record: typeof t.record === 'string' ? t.record : null,
    })),
  })).filter(e => /^[a-z0-9-]{3,120}$/.test(e.slug));
  if (!events.length) return null;
  return { total: Number.isInteger(j.total) ? j.total : events.length, events };
}

/**
 * openrift.app /api/v1/meta/events/<slug> (JSON) → détail normalisé, dont `legendRecords`
 * (Σ W-L-D par Légende sur l'échantillon standings — les mieux classés, biais « Top 200 »)
 * et `legends` (représentation sur le champ complet, `field.legends`). null si invalide.
 */
export function parseOrEvent(text) {
  const j = parseJsonSafe(text);
  if (!j || !j.event || !j.event.slug) return null;
  const e = j.event;
  const players = (j.standings && Array.isArray(j.standings.players)) ? j.standings.players : [];
  const legendRecords = {};
  for (const p of players) {
    const name = p.legend?.name || null;
    if (!name) continue;
    const k = legendKey(name);
    const cur = legendRecords[k] || (legendRecords[k] = { name, n: 0, w: 0, l: 0, d: 0 });
    cur.n += 1; cur.w += p.wins || 0; cur.l += p.losses || 0; cur.d += p.draws || 0;
  }
  return {
    event: {
      slug: String(e.slug), name: String(e.name || ''), eventDate: isoDateIso(e.eventDate) || null,
      format: e.format || null, tier: e.tier || null, status: e.status || null,
      country: typeof e.country === 'string' ? e.country.toUpperCase() : null,
      location: typeof e.location === 'string' && e.location ? e.location : null,
      playerCount: Number.isInteger(e.playerCount) ? e.playerCount : null,
      playerRowCount: Number.isInteger(e.playerRowCount) ? e.playerRowCount : null,
      deckCount: Number.isInteger(e.deckCount) ? e.deckCount : null,
      sources: (Array.isArray(e.sources) ? e.sources : []).map(s => ({ provider: s.provider || null, sourceUrl: typeof s.sourceUrl === 'string' ? s.sourceUrl : null })),
    },
    standingsSample: players.length,
    standingsTotal: (j.standings && Number.isInteger(j.standings.total)) ? j.standings.total : null,
    legends: ((j.field && Array.isArray(j.field.legends)) ? j.field.legends : [])
      .map(l => ({ name: String(l.name || ''), count: Number(l.count) || 0, sample: 'field' }))
      .filter(l => l.name && l.count > 0),
    withLists: (j.field && Number.isInteger(j.field.withLists)) ? j.field.withLists : null,
    legendRecords,
    bestPerLegend: (Array.isArray(j.bestPerLegend) ? j.bestPerLegend : []).slice(0, 8).map(b => ({
      rank: Number.isInteger(b.rank) ? b.rank : null, playerName: b.playerName || null,
      legendName: b.legend?.name || null, wins: b.wins || 0, losses: b.losses || 0, draws: b.draws || 0,
    })),
    cutMatches: Array.isArray(j.cutMatches) ? j.cutMatches.length : 0,
    phases: Array.isArray(j.phases) ? j.phases.length : 0,
  };
}

// ─── Code deck riftboundfrance → deck de l'app (SPEC § 2.4, mapping prouvé sur fixture) ──

/**
 * Parse le code décodé d'une decklist rfr : « L:ven-155-166|C:ven-113-166|M:….2,…|R:…|B:…|S:… »
 * → { legend: [{id,qty}], champion, main, rune, battlefield, side }. `id` = id catalogue
 * en minuscules (« ven-155-166 »), quantité après un point (absente = 1).
 */
export function rfrCodeToEntries(code) {
  const out = { legend: [], champion: [], main: [], rune: [], battlefield: [], side: [] };
  const secMap = { L: 'legend', C: 'champion', M: 'main', R: 'rune', B: 'battlefield', S: 'side' };
  for (const part of String(code || '').split('|')) {
    const sec = secMap[part[0]];
    if (!sec || part.length < 2) continue;
    for (const item of part.slice(2).split(',')) {
      const m = /^([a-z]+)-(\d+)([a-z*])?-(\d+)(?:\.(\d+))?$/.exec(item.trim());
      if (!m) continue;
      out[sec].push({ id: `${m[1]}-${m[2]}${m[3] || ''}-${m[4]}`, qty: Number(m[5] || 1) });
    }
  }
  return out;
}

/**
 * id rfr → id catalogue de l'app. L'id minuscule correspond directement (« ven-155-166 »).
 * Repli des promos « opp-042b-298 » (absentes du catalogue) : set ogn, puis sans variante,
 * puis variante « a ». null si rien ne correspond. `has` = (cardId) => bool.
 */
export function rfrIdToCardId(id, has) {
  if (has(id)) return id;
  let m = /^opp-(\d+)([a-z*])?-(\d+)$/.exec(id);
  if (m) {
    for (const cand of [`ogn-${m[1]}${m[2] || ''}-${m[3]}`, `ogn-${m[1]}-${m[3]}`, `ogn-${m[1]}a-${m[3]}`]) {
      if (has(cand)) return cand;
    }
    return null;
  }
  m = /^([a-z]+)-(\d+)([a-z])-(\d+)$/.exec(id);
  if (m) {
    for (const cand of [`${m[1]}-${m[2]}-${m[4]}`, `${m[1]}-${m[2]}a-${m[4]}`]) {
      if (has(cand)) return cand;
    }
  }
  return null;
}

/**
 * Code rfr décodé → deck de l'app { legendId, championId, cards: [{ cardId, quantity, zone }] }.
 * `getCard` = (cardId) => card | null (getMatcher().getCardData). Les cartes inconnues sont ignorées.
 */
export function rfrCodeToDeck(code, getCard) {
  const has = (id) => !!getCard(id);
  const e = rfrCodeToEntries(code);
  const pick = (list, zone) => list
    .map(x => ({ cardId: rfrIdToCardId(x.id, has), qty: x.qty }))
    .filter(x => x.cardId)
    .map(x => ({ cardId: x.cardId, quantity: x.qty, ...(zone ? { zone } : {}) }));
  const legend = pick(e.legend)[0] || null;
  const champion = pick(e.champion)[0] || null;
  return {
    legendId: legend?.cardId || null,
    championId: champion?.cardId || null,
    cards: [...pick(e.main, 'main'), ...pick(e.rune, 'rune'), ...pick(e.battlefield, 'battlefield'), ...pick(e.side, 'side')],
  };
}

// ─── Cache (the « monde » content layer, served with the catalog) ────────────

/** The world data of the served catalog (PC and phone after a sync), or null. */
export function mondeOf() { return getMatcher().monde || null; }
export function mondeFetchedAt() { const t = mondeOf()?.fetchedAt; const n = t ? Date.parse(t) : NaN; return Number.isNaN(n) ? 0 : n; }
/** True when the cached read is younger than the 6 h limit. */
export function mondeFresh(now = Date.now()) { return now - mondeFetchedAt() < MIN_REFRESH_MS; }

/** React hook: the world data, refreshed when a new catalog arrives (install or sync). */
export function useMonde() {
  const [monde, setMonde] = useState(() => mondeOf());
  useEffect(() => {
    const update = () => setMonde(mondeOf());
    window.addEventListener('rb:catalog', update);
    const off = window.riftboundDesktop?.content?.onChanged?.(update);
    update();
    return () => { window.removeEventListener('rb:catalog', update); off?.(); };
  }, []);
  return monde;
}

// ─── Refresh (PC only, through the main process) ─────────────────────────────

const legendNamesOfCatalog = () => (getMatcher().cards || [])
  .filter(c => /legend/i.test(c.type || ''))
  // riftatlas n’affiche que le prénom (« Ahri ») ; le catalogue a tags[0] = personnage, name = épithète
  .flatMap(c => [c.tags?.[0], c.name, c.nameEn, (c.tags?.[0] && c.name) ? `${c.tags[0]}, ${c.name}` : null])
  .filter(Boolean);

async function fetchText(api, url) {
  const r = await api.content.fetch(url);
  if (!r.ok) throw Object.assign(new Error(r.message || String(r.reason)), { reason: r.reason });
  return r.text;
}


const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Lectures en parallèle limitées à 2, avec au moins 300 ms entre deux lancements
 * d'un même hôte (SPEC § 3). Une lecture qui échoue devient null, jamais une exception.
 */
async function readAll(api, urls, onProgress) {
  const out = new Map();
  const lastStart = new Map();
  let i = 0;
  let done = 0;
  const worker = async () => {
    while (i < urls.length) {
      const url = urls[i++];
      try {
        const host = new URL(url).host;
        const wait = Math.max(0, 300 - (Date.now() - (lastStart.get(host) ?? -Infinity)));
        if (wait > 0) await sleep(wait);
        lastStart.set(host, Date.now());
        out.set(url, await fetchText(api, url));
      } catch { out.set(url, null); }
      done++;
      onProgress?.({ done, total: urls.length, url });
    }
  };
  await Promise.all([worker(), worker()]);
  return out;
}

/** Un parseur « réussit » seulement s'il renvoie au moins un élément (SPEC § 6.4). */
const okParsed = (v) => v != null && (!Array.isArray(v) || v.length > 0);

/** Parseur tolérant : une page illisible devient null (warning), jamais une exception. */
const safe = (fn, arg) => { try { return arg ? fn(arg) : null; } catch { return null; } };

/**
 * PC only: reads the whitelisted public pages and installs the « monde » layer (schema 2).
 *
 * At most one read every 6 h unless `force`. Each source on its own: a refusal or a
 * changed format keeps the previous section and adds a `warnings` entry — never worked
 * around. Returns { ok: true, fetchedAt, events, news, rules, warnings } or
 * { ok: false, reason, message? }.
 */
export async function refreshWorld(api = (typeof window !== 'undefined' && window.riftboundDesktop), { force = false, now = Date.now(), onProgress } = {}) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!force && mondeFresh(now)) return { ok: true, cached: true, fetchedAt: new Date(mondeFetchedAt()).toISOString() };
  const listUrls = [
    ATLAS_EVENTS_URL, RIOT_NEWS_URL, RULES_HUB_URL, ORG_NEWS_URL,
    FR_TOURNOIS_URL, FR_META_URL, FR_ARTICLES_URL,
    ...Array.from({ length: ORT_LIST_PAGES }, (_, k) => ortEventsUrl(50, k * 50)),
  ];
  const pages = await readAll(api, listUrls, (p) => onProgress?.({ phase: 'listes', ...p }));
  if (![...pages.values()].some(Boolean)) {
    let reason = 'offline';
    try { await fetchText(api, RIOT_NEWS_URL); } catch (err) { reason = err.reason || 'read'; }
    return { ok: false, reason, message: tx('Impossible de joindre les sites. Vérifiez votre connexion.') };
  }
  try {
    const prev = mondeOf() || {};
    const prevMeta = prev.meta || {};
    const prevNews = prev.news || {};
    const warnings = [];
    // Chaque section est gardée telle quelle si sa source ne répond pas ou a changé de format
    const keep = (label, parsed, prevVal) => {
      if (okParsed(parsed)) return parsed;
      warnings.push(`${label}: format changé ou source muette`);
      return prevVal;
    };
    const atlList = keep('atl.events', safe(parseAtlasEvents, pages.get(ATLAS_EVENTS_URL)), prevMeta.atl || []);
    const rfrList = keep('rfr.tournaments', safe(parseFrTournaments, pages.get(FR_TOURNOIS_URL)), prevMeta.rfr || []);
    const frMeta = keep('rfr.meta', safe(parseFrMeta, pages.get(FR_META_URL)), prevMeta.frMeta || { tranches: [], legendes: [] });
    const ortLists = [];
    for (let k = 0; k < ORT_LIST_PAGES; k++) {
      const parsed = safe(parseOrEvents, pages.get(ortEventsUrl(50, k * 50)));
      if (okParsed(parsed)) ortLists.push(parsed); else if (pages.get(ortEventsUrl(50, k * 50))) warnings.push(`ort.events page ${k + 1}: format changé`);
    }
    const ortEvents = ortLists.flatMap(l => l.events)
      .filter((e, i, arr) => arr.findIndex(x => x.slug === e.slug) === i)
      .sort((a, b) => String(b.eventDate || '').localeCompare(String(a.eventDate || '')));
    const riot = keep('prb.news', safe(parseRiotNewsList, pages.get(RIOT_NEWS_URL)), prevNews.riot || []);
    const community = keep('org.news', safe(parseOrgNews, pages.get(ORG_NEWS_URL)), prevNews.community || []);
    const fr = keep('rfr.articles', pages.get(FR_ARTICLES_URL) ? parseFrArticles(pages.get(FR_ARTICLES_URL)) : null, prevNews.fr || []);
    const rules = keep('prb.rules', safe(parseRulesHub, pages.get(RULES_HUB_URL)), prev.rules || []);

    // Événements fusionnés (clé = slug normalisé, jointure nom+date en secours)
    const events = mergeEvents({ rfr: rfrList, ort: ortEvents, atl: atlList });

    // Détails : 8 derniers tournois S/A rfr + 3 derniers « premier » complétés OpenRift (SPEC § 3)
    const detailUrls = [];
    const rfrTop = rfrList.filter(e => /^[SA]$/.test(e.tier || '')).slice(0, FR_DETAILS);
    for (const e of rfrTop) detailUrls.push(frTournamentUrl(e.slug));
    const ortTop = ortEvents.filter(e => e.tier === 'premier' && e.status === 'complete').slice(0, ORT_DETAILS);
    for (const e of ortTop) detailUrls.push(ortEventUrl(e.slug));
    const detPages = detailUrls.length ? await readAll(api, detailUrls, (p) => onProgress?.({ phase: 'details', ...p })) : new Map();

    const details = { ...(prevMeta.details || {}) };
    for (const e of rfrTop) {
      const html = detPages.get(frTournamentUrl(e.slug));
      const d = safe(parseFrTournament, html);
      const id = `rfr:${normSlug(e.slug)}`;
      if (okParsed(d)) {
        details[id] = {
          src: 'rfr', zone: countryToZone(e.countryCode), name: e.name, date: e.date,
          totalCount: d.totalCount, filteredCount: d.filteredCount,
          legends: Object.entries(d.legendCounts).map(([name, count]) => ({ name, count, sample: 'decks' })),
          decks: d.decks,
          top8: (e.topDecks || []).slice(0, 8).map(t => ({ rank: t.placementNum, player: t.playerName, legend: t.legendName, deckSlug: t.slug, record: t.record })),
        };
      } else warnings.push(`rfr.tournament:${e.slug}: format changé ou source muette`);
    }
    for (const e of ortTop) {
      const txt = detPages.get(ortEventUrl(e.slug));
      const d = safe(parseOrEvent, txt);
      const id = `ort:${normSlug(e.slug)}`;
      if (okParsed(d)) {
        details[id] = {
          src: 'ort', zone: countryToZone(e.country), name: d.event.name, date: d.event.eventDate,
          players: d.event.playerCount, standingsSample: d.standingsSample, standingsTotal: d.standingsTotal,
          withLists: d.withLists, legends: d.legends, legendRecords: d.legendRecords,
          bestPerLegend: d.bestPerLegend, sources: d.event.sources,
          top8: (e.topFinishes || []).slice(0, 8).map(t => ({ rank: t.rank, player: t.playerName, legend: t.legendName, record: t.record })),
        };
      } else warnings.push(`ort.event:${e.slug}: format changé ou source muette`);
    }

    // Agrégation par zone + win rates (SPEC § 5)
    const byZone = aggregateByZone({ events, tranches: frMeta.tranches, details });
    const winRates = winRatesByZone(details);

    const data = {
      schema: 2,
      fetchedAt: new Date(now).toISOString(),
      sources: WORLD_SOURCES,
      meta: { events, details, byZone, winRates, decks: prevMeta.decks || {} },
      news: { riot, community, fr },
      rules,
      credits: WORLD_CREDITS,
      warnings,
    };
    await api.content.install('monde', {
      createdAt: data.fetchedAt,
      source: { label: tx('Sources monde (RiftAtlas, Riftbound France, OpenRift, site officiel, riftbound.org)'), url: FR_TOURNOIS_URL },
      count: events.length + riot.length + community.length + fr.length + rules.length,
      data,
    });
    return {
      ok: true, fetchedAt: data.fetchedAt,
      events: events.length, news: riot.length + community.length + fr.length, rules: rules.length, warnings,
    };
  } catch (err) {
    return { ok: false, reason: err.reason || 'read', message: err.message };
  }
}

const slugHash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };
const dayTs = (iso) => { const t = /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? Date.parse(`${iso}T12:00:00`) : NaN; return Number.isFinite(t) ? t : null; };


/**
 * The cached world data → items of the Actus feed (same shape as news.js):
 * Riot's news (kind « off », or « ban » when it is a ban list), riftbound.org
 * (spoilers / results), riftboundfrance.fr articles (FR) and the latest merged
 * tournament results (kind « res »).
 */
export function worldNewsItems(monde) {
  const out = [];
  if (!monde) return out;
  for (const n of monde.news?.riot || []) {
    const date = dayTs(n.date);
    if (!date) continue;
    out.push({
      id: `riot-${n.date}-${slugHash(n.title)}`,
      kind: /ban\s*list/i.test(n.title || '') ? 'ban' : 'off',
      title: n.title, text: n.text || '', date,
      cards: [], concerns: [], url: n.url || null, src: 'playriftbound.com',
    });
  }
  for (const n of monde.news?.community || []) {
    const date = dayTs(n.date);
    if (!date) continue;
    out.push({
      id: `org-${n.date}-${slugHash(n.title)}`,
      kind: /résultat|result|classement|standing|top\s*\d|deck/i.test(n.title || '') ? 'res' : 'spo',
      title: n.title, text: n.text || '', date,
      cards: [], concerns: [], url: n.url || null, src: 'riftbound.org',
    });
  }
  for (const n of monde.news?.fr || []) {
    const date = dayTs(n.date);
    if (!date) continue;
    const cat = String(n.cat || '').toLowerCase();
    out.push({
      id: `rfr-${n.date}-${slugHash(n.title)}`,
      kind: cat === 'tournoi' ? 'res' : (/spoiler/i.test(cat) || /spoiler/i.test(n.title || '') ? 'spo' : 'off'),
      title: n.title, text: n.text || '', date,
      cards: [], concerns: [], url: n.url || null, src: 'riftboundfrance.fr',
    });
  }
  for (const e of (monde.meta?.events || []).slice(0, 8)) {
    const date = dayTs(e.date);
    if (!date) continue;
    out.push({
      id: `evt-${normSlug(e.slug)}`,
      kind: 'res',
      title: e.name,
      text: [
        e.players ? tx('{n} joueurs', { n: e.players }) : null,
        e.winner ? tx('Vainqueur : {w}', { w: e.winner }) : null,
        e.top8?.[0]?.legend ? tx('Top 1 : {l}', { l: e.top8[0].legend }) : null,
      ].filter(Boolean).join(' · '),
      date, cards: [], concerns: [], url: e.url || null, src: (e.src || []).join(' + ') || 'monde',
    });
  }
  return out;
}


/**
 * PC only: reads one event's pages (riftatlas + riftboundfrance + openrift when the
 * merged event lists them) and merges the detail into the « monde » layer.
 * `slug` must be one of the listed events (its address is whitelisted by shape only).
 */
export async function refreshWorldEvent(slug, api = (typeof window !== 'undefined' && window.riftboundDesktop), { now = Date.now() } = {}) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!/^[a-z0-9-]{3,120}$/.test(String(slug || ''))) return { ok: false, reason: 'bad-slug' };
  const key = normSlug(slug);
  try {
    const prev = mondeOf() || {};
    const ev = (prev.meta?.events || []).find(e => normSlug(e.slug) === key);
    const urls = [];
    if (!ev || ev.src.includes('atl')) urls.push(atlasEventUrl(key));
    if (ev?.src.includes('rfr')) urls.push(frTournamentUrl(key));
    if (ev?.src.includes('ort')) urls.push(ortEventUrl(key));
    if (!urls.length) urls.push(atlasEventUrl(key));
    const pages = await readAll(api, urls);
    const details = { ...(prev.meta?.details || {}) };
    const id = ev?.id || `atl:${key}`;
    const cur = details[id] || { src: ev?.src?.[0] || 'atl', zone: ev?.zone || 'OTHER', name: ev?.name || key };
    for (const u of urls) {
      const txt = pages.get(u);
      if (!txt) continue;
      if (u.startsWith(ATLAS_EVENTS_URL)) {
        const d = parseAtlasEvent(txt, legendNamesOfCatalog());
        Object.assign(cur, { name: d.name, date: d.date, players: d.players, metagame: d.metagame, top8: d.top8, standings: d.standings, atlUrl: u });
      } else if (u.startsWith(FR_BASE)) {
        const d = parseFrTournament(txt);
        if (okParsed(d)) {
          cur.legendCounts = d.legendCounts;
          cur.legends = Object.entries(d.legendCounts).map(([name, count]) => ({ name, count, sample: 'decks' }));
          cur.decks = d.decks; cur.totalCount = d.totalCount; cur.filteredCount = d.filteredCount;
          if (ev?.top8?.length && !cur.top8) cur.top8 = ev.top8;
        }
      } else if (u.startsWith(ORT_EVENTS_URL)) {
        const d = parseOrEvent(txt);
        if (okParsed(d)) {
          cur.standingsSample = d.standingsSample; cur.standingsTotal = d.standingsTotal;
          cur.withLists = d.withLists; cur.legendRecords = d.legendRecords;
          cur.bestPerLegend = d.bestPerLegend; cur.sources = d.event.sources;
          const fl = d.legends;
          if (fl.length) cur.legends = fl;
          if (d.event.playerCount != null) cur.players = d.event.playerCount;
        }
      }
    }
    details[id] = cur;
    const data = {
      schema: 2,
      fetchedAt: new Date(now).toISOString(),
      sources: WORLD_SOURCES,
      meta: { events: prev.meta?.events || [], details, byZone: prev.meta?.byZone || {}, winRates: prev.meta?.winRates || {}, decks: prev.meta?.decks || {} },
      news: prev.news || { riot: [], community: [], fr: [] },
      rules: prev.rules || [],
      credits: prev.credits || WORLD_CREDITS,
      warnings: prev.warnings || [],
    };
    await api.content.install('monde', {
      createdAt: data.fetchedAt,
      source: { label: `Monde · ${cur.name || key}`, url: urls[0] },
      count: Object.keys(data.meta.details).length,
      data,
    });
    return { ok: true, fetchedAt: data.fetchedAt, detail: cur };
  } catch (err) {
    return { ok: false, reason: err.reason || 'read', message: err.message };
  }
}

/**
 * PC only: reads one decklist page (riftboundfrance.fr/decks/deck-<…>) on demand and
 * caches it 7 days in `meta.decks`. `deckSlug` must match the whitelisted shape.
 */
export async function refreshWorldDeck(deckSlug, api = (typeof window !== 'undefined' && window.riftboundDesktop), { force = false, now = Date.now() } = {}) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!/^deck-[a-z0-9-]{5,120}$/.test(String(deckSlug || ''))) return { ok: false, reason: 'bad-slug' };
  const prev = mondeOf() || {};
  const cached = prev.meta?.decks?.[deckSlug];
  if (!force && cached && now - Date.parse(cached.fetchedAt || '') < DECK_CACHE_MS) {
    return { ok: true, cached: true, deck: cached };
  }
  try {
    const html = await fetchText(api, frDeckUrl(deckSlug));
    const deck = parseFrDeck(html);
    if (!deck) return { ok: false, reason: 'format', message: tx('La page a changé et n’a pas pu être lue.') };
    const entry = { ...deck, slug: deckSlug, fetchedAt: new Date(now).toISOString() };
    const data = {
      schema: 2,
      fetchedAt: prev.fetchedAt || new Date(now).toISOString(),
      sources: prev.sources || WORLD_SOURCES,
      meta: { events: prev.meta?.events || [], details: prev.meta?.details || {}, byZone: prev.meta?.byZone || {}, winRates: prev.meta?.winRates || {}, decks: { ...(prev.meta?.decks || {}), [deckSlug]: entry } },
      news: prev.news || { riot: [], community: [], fr: [] },
      rules: prev.rules || [],
      credits: prev.credits || WORLD_CREDITS,
      warnings: prev.warnings || [],
    };
    await api.content.install('monde', {
      createdAt: data.fetchedAt,
      source: { label: `Deck · ${deck.title || deckSlug}`, url: frDeckUrl(deckSlug) },
      count: Object.keys(data.meta.decks).length,
      data,
    });
    return { ok: true, deck: entry };
  } catch (err) {
    return { ok: false, reason: err.reason || 'read', message: err.message };
  }
}
