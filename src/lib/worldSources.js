import { useEffect, useState } from 'react';
import { tx } from './i18n.js';
import { getMatcher } from './cardMatcher.js';
import { rscPayload, jsonAfter, strAfter } from './rscPayload.js';

import { countryToZone } from './worldRegions.js';

import { mergeEvents, aggregateByZone, winRatesByZone, pushHistory, normSlug, legendKey } from './worldMeta.js';

import { mergeOfficial, classifyNews, buildCalendar, NEWS_DAYS, NEWS_MAX } from './newsRules.js';

import { makeThumb, THUMB_W, THUMB_MAX_CHARS, THUMB_SRC_MAX, THUMB_MAX_PER_REFRESH } from './newsThumbs.js';

export { NEWS_DAYS, NEWS_MAX, THUMB_W, THUMB_MAX_CHARS, THUMB_SRC_MAX, THUMB_MAX_PER_REFRESH };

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

/** Liste FR du site officiel (PLAN-actus.md § 4.2) : lue en plus de la liste EN. */
export const RIOT_NEWS_FR_URL = 'https://playriftbound.com/fr-fr/news/';

/** OpenRift : sorties d'extensions et versions des règles (calendrier, PLAN-actus.md § 4.2). */
export const ORT_SETS_URL = 'https://openrift.app/api/v1/sets';

export const ORT_RULES_URL = 'https://openrift.app/api/v1/rules/versions';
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

/** Détails OpenRift lus : seulement les « competitive » terminés (corrige D1, PLAN-tournois-monde § 4.1). */
export const ORT_DETAIL_TIER = 'competitive';

export const ORT_DETAILS = 3;

/** Détail de TOUS les tournois S/A riftboundfrance des 30 derniers jours (garde-fou FR_DETAIL_MAX). */
export const FR_DETAIL_DAYS = 30;

export const FR_DETAIL_MAX = 40;

/** Decklists préchargées : 8 mieux classées publiées par S/A daté ≥ DECK_PRELOAD_FROM et dans la fenêtre. */
export const DECK_PRELOAD_TOP = 8;

export const DECK_PRELOAD_FROM = '2026-11-01';

/** Plafond de lectures de decklists par rafraîchissement (premier passage ≈ 25 tournois × 8). */
export const DECK_PRELOAD_MAX = 200;

/** Fenêtre de la méta par zone (byZone = 30 derniers jours, byZonePrev = les 30 précédents). */
export const META_WINDOW_DAYS = 30;

/** Instantanés hebdomadaires gardés dans meta.history (défini dans worldMeta.js, ressorti ici). */
export { HISTORY_WEEKS } from './worldMeta.js';

/** Purge : détails gardés 120 j, decklists des événements gardées 60 j (taille de couche ≈ 1 Mo). */
export const DETAIL_KEEP_DAYS = 120;

export const DECK_KEEP_DAYS = 60;

/** Cache d'une decklist lue à la demande (SPEC § 3) : 7 jours. */
export const DECK_CACHE_MS = 7 * 864e5;

/** « 2026-12-01 » pour un instant (UTC), ou null. */
export const isoDay = (ts) => {
  const d = new Date(ts);
  return !Number.isNaN(d) ? d.toISOString().slice(0, 10) : null;
};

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
 * playriftbound.com/<locale>/news/ (Next.js) → [{ date, category, categoryKey, title, text,
 * url, external, img, slug }] most recent first (60 max). PLAN-actus.md § 4.3 (D1) :
 * un article = objet du __NEXT_DATA__ avec `title`, `publishedAt` ET `action.payload.url`.
 * Une URL externe (YouTube, TFT…) est gardée avec `external: true` (la table de règles la retirera).
 */
export function parseRiotNewsList(html, { locale = 'en-us' } = {}) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(String(html || ''));
  if (!m) return [];
  let data;
  try { data = JSON.parse(m[1]); } catch { return []; }
  const base = `https://playriftbound.com`;
  const textOf = (o) => {
    if (typeof o === 'string') return o;
    if (o && typeof o === 'object') {
      if (Array.isArray(o)) return o.map(textOf).filter(Boolean).join(' ');
      if (typeof o.text === 'string') return o.text;
      return Object.keys(o).map(k => textOf(o[k])).filter(Boolean).join(' ');
    }
    return '';
  };
  const out = [];
  const seen = new Set();
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    const title = typeof o.title === 'string' && o.title.trim() ? o.title.trim() : null;
    const dateRaw = typeof o.publishedAt === 'string' ? o.publishedAt : (typeof o.date === 'string' ? o.date : null);
    const payloadUrl = typeof o.action?.payload?.url === 'string' ? o.action.payload.url : null;
    if (title && dateRaw && (payloadUrl || typeof o.url === 'string' || typeof o.path === 'string' || o.slug)) {
      const key = `${title}|${dateRaw}`;
      if (!seen.has(key)) {
        seen.add(key);
        const cat = typeof o.category === 'string' ? o.category : (o.category?.title || o.category?.slug || '');
        const categoryKey = typeof o.category === 'object' && o.category?.machineName ? o.category.machineName : null;
        const slug = typeof o.slug === 'string' ? o.slug : (o.slug?.current || '');
        const desc = o.description?.body ?? o.description;
        const text = decode(typeof desc === 'string' || (desc && typeof desc === 'object') ? textOf(desc) : (o.summary || o.excerpt || ''));
        let url = null;
        let external = false;
        const raw = payloadUrl || (typeof o.url === 'string' ? o.url : (typeof o.path === 'string' ? o.path : null));
        if (raw) {
          if (/^\//.test(raw)) {
            url = `${base}${raw}`;
            if (!/^https:\/\/playriftbound\.com\/[a-z]{2}-[a-z]{2}\/news\//.test(url)) external = true;
          }
          else if (/^https:\/\/playriftbound\.com\/[a-z]{2}-[a-z]{2}\/news\//.test(raw)) url = raw;
          else { url = raw; external = true; }
        } else if (slug) url = `${base}/${locale}/news/${slug.replace(/^\/+|\/+$/g, '')}/`;
        if (url && !/^https?:\/\//.test(url)) { url = null; }
        let img = null;
        for (const cand of [o.imageMedia?.url, o.media?.url]) {
          if (typeof cand === 'string' && /^https:\/\/cmsassets\.rgpub\.io\//.test(cand)) { img = cand.split('?')[0]; break; }   // sans « ?accountingTag=RB » : la liste blanche exige …\.(png|jpe?g|webp)$
        }
        const parts = String(url || '').split('/').filter(Boolean);
        out.push({
          date: isoDate(dateRaw),
          category: decode(cat) || null,
          categoryKey,
          title: decode(title),
          text: decode(text).slice(0, 400),
          url,
          external,
          img,
          slug: parts.length ? decode(parts[parts.length - 1]) : slug,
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
    // vignette de l'actu (PLAN-actus.md § 4.3) : 1er <img src="/storage/news/…"> ; les vignettes de cartes (/storage/cards/…) sont ignorées
    const imgm = /<img\b[^>]*src="(\/(?:storage|images)\/news\/[a-z0-9-]+\.(?:webp|png|jpe?g)(?:\?v=[0-9a-f]{6,32})?)"/i.exec(body);
    push({
      date: tm ? (isoDateIso(tm[1]) || isoDate(tm[1] || '')) : null,
      tag: tag ? decode(tag[1]) : null,
      title: title ? decode(title[1]) : null,
      text: sum ? decode(sum[1]) : '',
      url: `https://riftbound.org${m[1]}`,
      img: imgm ? `https://riftbound.org${imgm[1]}` : null,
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
    // vignette (PLAN-actus.md § 4.3) : url=%2Fimg%2Farticles%2F<nom>.webp du srcSet, décodée
    const srcset = /srcSet="([^"]+)"/i.exec(body);
    let img = null;
    if (srcset) {
      const um = /url=([^\s,&]+)/.exec(srcset[1]);   // « url=%2Fimg%2F…webp&amp;w=256 » : s'arrêter au &
      const dec = um ? decodeURIComponent(um[1]) : null;
      const im = dec && /^\/img\/articles\/[a-z0-9_-]{1,80}\.(webp|png|jpe?g)$/.exec(dec);
      if (im) img = `${FR_BASE}${im[0]}`;
    }
    out.push({
      date: dm ? isoDateFr(dm[1]) : null,
      cat: cat ? decode(cat[1]) : null,
      country: flag ? flag[1].toUpperCase() : null,
      title,
      text: p ? decode(p[1]) : '',
      url: `${FR_BASE}/articles/${slug}`,
      slug,
      img,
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

/**
 * openrift.app /api/v1/sets (JSON) → [{ slug, name, setType, releases: { EN, FR, SC } }]
 * (dates ISO ou null). null si le JSON est invalide. PLAN-actus.md § 4.3.
 */
function orRelease(s, lang) {
  const r = s?.releases?.[lang];
  const raw = r && typeof r === 'object' ? (r.precision === 'year' ? null : r.releasedAt) : (r ?? s?.[`releaseDate${lang}`]);
  return isoDateIso(String(raw || '')) || null;
}

export function parseOrSets(text) {
  const j = parseJsonSafe(text);
  if (!j || !Array.isArray(j.sets)) return null;
  const out = j.sets.map(s => ({
    slug: String(s.slug || ''),
    name: String(s.name || s.slug || ''),
    setType: typeof s.setType === 'string' ? s.setType : null,
    // Format réel (2026-12-01) : releases.EN = { releasedAt: 'YYYY-MM-DD', precision: 'day'|'month'|'year' } ;
    // une date « à l'année près » n'est pas une date de sortie (ignorée)
    releases: { EN: orRelease(s, 'EN'), FR: orRelease(s, 'FR'), SC: orRelease(s, 'SC') },
  })).filter(s => /^[A-Za-z0-9-]{2,60}$/.test(s.slug));   // codes réels en majuscules (« LGC »)
  return out.length ? out : null;
}

/**
 * openrift.app /api/v1/rules/versions (JSON) → [{ kind: 'core'|'tournament',
 * version: 'YYYY-MM-DD', label, documentVersion, languages }]. null si invalide.
 */
export function parseOrRulesVersions(text) {
  const j = parseJsonSafe(text);
  const arr = Array.isArray(j) ? j : (Array.isArray(j?.versions) ? j.versions : null);
  if (!arr) return null;
  const out = arr.map(v => ({
    kind: v.kind === 'tournament' ? 'tournament' : 'core',
    version: isoDateIso(v.version ?? v.date ?? '') || null,
    label: typeof v.label === 'string' && v.label ? v.label : null,
    documentVersion: typeof v.documentVersion === 'string' ? v.documentVersion : null,
    languages: Array.isArray(v.languages) ? v.languages.map(String) : [],
  })).filter(v => v.version);
  return out.length ? out : null;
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
export async function refreshWorld(api = (typeof window !== 'undefined' && window.riftboundDesktop), { force = false, now = Date.now(), onProgress, makeThumb: thumbFn } = {}) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!force && mondeFresh(now)) return { ok: true, cached: true, fetchedAt: new Date(mondeFetchedAt()).toISOString() };
  const listUrls = [
    ATLAS_EVENTS_URL, RIOT_NEWS_URL, RIOT_NEWS_FR_URL, RULES_HUB_URL, ORG_NEWS_URL,
    FR_TOURNOIS_URL, FR_META_URL, FR_ARTICLES_URL, ORT_SETS_URL, ORT_RULES_URL,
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
    // ── Actus (PLAN-actus.md § 4.4) : officiel FR + EN, riftbound.org, Riftbound France, OpenRift ──
    const newsToday = isoDay(now);
    const newsRiotFr = safe((h) => parseRiotNewsList(h, { locale: 'fr-fr' }), pages.get(RIOT_NEWS_FR_URL));
    const newsRiotEn = safe(parseRiotNewsList, pages.get(RIOT_NEWS_URL));
    const newsOrg = safe(parseOrgNews, pages.get(ORG_NEWS_URL));
    const newsRfr = safe(parseFrArticles, pages.get(FR_ARTICLES_URL));
    if (pages.get(RIOT_NEWS_FR_URL) && !okParsed(newsRiotFr)) warnings.push('prb.news.fr: format changé ou source muette');
    if (pages.get(RIOT_NEWS_URL) && !okParsed(newsRiotEn)) warnings.push('prb.news: format changé ou source muette');
    if (pages.get(ORG_NEWS_URL) && !okParsed(newsOrg)) warnings.push('org.news: format changé ou source muette');
    if (pages.get(FR_ARTICLES_URL) && !okParsed(newsRfr)) warnings.push('rfr.articles: format changé ou source muette');
    const prevItems = Array.isArray(prevNews.items) ? prevNews.items : [];
    const raw = [];
    const muette = [];
    if (okParsed(newsRiotFr) || okParsed(newsRiotEn)) raw.push(...mergeOfficial(newsRiotFr || [], newsRiotEn || []).map(n => ({ ...n, src: 'prb' })));
    else muette.push(...prevItems.filter(i => i.src === 'prb'));   // source muette → items précédents gardés
    if (okParsed(newsOrg)) raw.push(...newsOrg.map(n => ({ ...n, src: 'org' })));
    else muette.push(...prevItems.filter(i => i.src === 'org'));
    if (okParsed(newsRfr)) raw.push(...newsRfr.map(n => ({ ...n, src: 'rfr' })));
    else muette.push(...prevItems.filter(i => i.src === 'rfr'));
    let newsItems = classifyNews(raw, { today: newsToday, days: NEWS_DAYS });
    if (muette.length) {
      const ids = new Set(newsItems.map(i => i.id));
      newsItems = [...newsItems, ...muette.filter(i => i.id && !ids.has(i.id))]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .slice(0, NEWS_MAX);
    }
    // vignette déjà en cache (même id) → pas de relecture
    const prevImgById = new Map(prevItems.filter(i => i.img).map(i => [i.id, i.img]));
    for (const it of newsItems) {
      if (!it.img && prevImgById.has(it.id)) it.img = prevImgById.get(it.id);
      if (it.img) it.imgSrc = null;
    }
    const calendar = buildCalendar(safe(parseOrSets, pages.get(ORT_SETS_URL)), safe(parseOrRulesVersions, pages.get(ORT_RULES_URL)), newsToday) || [];
    const rules = keep('prb.rules', safe(parseRulesHub, pages.get(RULES_HUB_URL)), prev.rules || []);

    // Événements fusionnés (clé = slug normalisé, jointure nom+date en secours)
    const events = mergeEvents({ rfr: rfrList, ort: ortEvents, atl: atlList });

    // Détails : TOUS les tournois S/A rfr des 30 derniers jours (FR_DETAIL_MAX max)
    // + les « competitive » OpenRift terminés (corrige D1 : l'API ne connaît pas « premier »)
    const today = isoDay(now);
    const from30 = isoDay(Date.parse(`${today}T12:00:00Z`) - FR_DETAIL_DAYS * 864e5);
    const from60 = isoDay(Date.parse(`${today}T12:00:00Z`) - 60 * 864e5);
    const prevTo = isoDay(Date.parse(`${from30}T12:00:00Z`) - 864e5);   // 30 j précédents : jours −60 à −31
    const detailUrls = [];
    const rfrTop = rfrList
      .filter(e => /^[SA]$/.test(e.tier || '') && e.date && e.date <= today && e.date >= from30)
      .slice(0, FR_DETAIL_MAX);
    for (const e of rfrTop) detailUrls.push(frTournamentUrl(e.slug));
    const ortTop = ortEvents
      .filter(e => e.tier === ORT_DETAIL_TIER && e.status === 'complete' && e.eventDate && e.eventDate <= today)
      .slice(0, ORT_DETAILS);
    for (const e of ortTop) detailUrls.push(ortEventUrl(e.slug));
    const detPages = detailUrls.length ? await readAll(api, detailUrls, (p) => onProgress?.({ phase: 'details', ...p })) : new Map();
    // Si TOUTES les lectures d'une phase sont refusées (403/429 : readAll → null), on n'attaque
    // pas les phases suivantes : pas de rafale contre un site qui refuse (§ 4.2).
    const phaseRefused = (urls, res) => urls.length > 0 && urls.every(u => !res.get(u));
    let stopNetwork = false;
    if (phaseRefused(detailUrls, detPages)) { warnings.push('details: lectures refusées, arrêt'); stopNetwork = true; }

    // Purge des détails de la couche précédente (D2 : les événements futurs partent, § 4.4)
    const details = purgeDetails(prevMeta.details, events, now);
    for (const e of rfrTop) {
      const html = detPages.get(frTournamentUrl(e.slug));
      const d = safe(parseFrTournament, html);
      const id = `rfr:${normSlug(e.slug)}`;
      if (okParsed(d)) {
        details[id] = {
          src: 'rfr', zone: countryToZone(e.countryCode), name: e.name, date: e.date,
          totalCount: d.totalCount, filteredCount: d.filteredCount,
          legends: Object.entries(d.legendCounts)
            .map(([name, count]) => ({ name, count, sample: 'decks' }))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),   // trié à l'écriture (D3)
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

    // Champ complet OpenRift joint au tournoi rfr fusionné (§ 4.5, sans requête en plus) :
    // la vue affiche alors « sur le champ complet (545 joueurs) » au lieu des decks publiés.
    for (const ev of events) {
      if (!ev.src?.includes('rfr') || !ev.src?.includes('ort')) continue;
      const rd = details[`rfr:${ev.slug}`];
      const od = details[`ort:${ev.slug}`];
      if (rd && od?.legends?.length && !rd.fieldLegends) {
        rd.fieldLegends = od.legends;
        rd.fieldTotal = od.players ?? od.withLists ?? od.standingsTotal ?? null;
      }
    }

    // Decklists préchargées (§ 4.3) : les 8 mieux classées publiées de chaque S/A daté,
    // une seule fois (jamais une decklist en cache). Une decklist qui échoue n'arrête rien.
    let decks = purgeDecks(prevMeta.decks, details, now);
    let decksRead = 0;
    if (!stopNetwork) {
      const toRead = decksToPreload(details, events, decks, { today, from: from30 });
      if (toRead.length) {
        const deckUrls = toRead.map(x => frDeckUrl(x.slug));
        const deckPages = await readAll(api, deckUrls, (p) => onProgress?.({ phase: 'decks', ...p }));
        if (phaseRefused(deckUrls, deckPages)) {
          warnings.push('decks: lectures refusées, arrêt');
        } else {
          for (const x of toRead) {
            const d = safe(parseFrDeck, deckPages.get(frDeckUrl(x.slug)));
            if (okParsed(d)) {
              decks[x.slug] = { ...d, slug: x.slug, event: x.eventId, preloaded: true, fetchedAt: new Date(now).toISOString() };
              decksRead++;
            } else warnings.push(`rfr.deck:${x.slug}: format changé ou source muette`);
          }
        }
      }
    }

    // Vignettes (phase 'images', PLAN-actus.md § 4.5) : ≤ THUMB_MAX_PER_REFRESH nouvelles lectures par rafraîchissement
    const thumbOf = thumbFn || makeThumb;
    const need = newsItems.filter(i => i.imgSrc && !i.img).slice(0, THUMB_MAX_PER_REFRESH);
    if (need.length && !stopNetwork && typeof api.content.fetchImage === 'function') {
      let imgDone = 0;
      for (const it of need) {
        try {
          const r = await api.content.fetchImage(it.imgSrc);
          if (r?.ok && r.bytes) {
            const dataUrl = await thumbOf(r.bytes, { width: THUMB_W });
            if (dataUrl) it.img = dataUrl;
          }
        } catch { /* vignette ignorée, l'actu reste sans image */ }
        imgDone++;
        onProgress?.({ phase: 'images', done: imgDone, total: need.length, url: it.imgSrc });
      }
    }
    for (const it of newsItems) delete it.imgSrc;

    // Agrégation par zone (fenêtre 30 j + période précédente), win rates (D1), historique (§ 5)
    const byZone = aggregateByZone({ events, tranches: frMeta.tranches, details, from: from30, to: today });
    const byZonePrev = aggregateByZone({ events, tranches: frMeta.tranches, details, from: from60, to: prevTo });
    const winRates = winRatesByZone(details);
    const history = pushHistory(prevMeta.history, byZone, now);

    const data = {
      schema: 2,
      fetchedAt: new Date(now).toISOString(),
      sources: WORLD_SOURCES,
      meta: {
        window: { days: META_WINDOW_DAYS, from: from30, to: today },
        events, details, byZone, byZonePrev, history, winRates, decks,
      },
      news: { riot: [], community: [], fr: [], items: newsItems, calendar },   // PLAN-actus.md § 3 : anciens champs vides 1 version
      rules,
      credits: WORLD_CREDITS,
      warnings,
    };
    await api.content.install('monde', {
      createdAt: data.fetchedAt,
      source: { label: tx('Sources monde (RiftAtlas, Riftbound France, OpenRift, site officiel, riftbound.org)'), url: FR_TOURNOIS_URL },
      count: events.length + newsItems.length + rules.length,
      data,
    });
    return {
      ok: true, fetchedAt: data.fetchedAt,
      events: events.length, news: newsItems.length, rules: rules.length,
      decks: decksRead, warnings,
      // notifications PC (src/lib/actusNotify.js) : la couche servie n'est pas encore rechargée ici
      newsItems, prevNewsItems: Array.isArray(prevNews.items) ? prevNews.items : null,
    };
  } catch (err) {
    return { ok: false, reason: err.reason || 'read', message: err.message };
  }
}

const slugHash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };
const dayTs = (iso) => { const t = /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? Date.parse(`${iso}T12:00:00`) : NaN; return Number.isFinite(t) ? t : null; };

// ─── Sélection des decklists / purge (PLAN-tournois-monde § 4.3-4.4, purs et testés) ──

// Slug de decklist lisible : « deck-… » (showdowns) ou slug d'article des City Challenges
// (« s5-chengdu-…-1st-your-lillia ») — même chemin /decks/<slug>, même forme (vérifié 2026-12-01)
const DECK_SLUG = /^[a-z0-9-]{5,120}$/;

/**
 * Decklists rfr à lire d'avance : les DECK_PRELOAD_TOP mieux classées publiées de chaque
 * détail rfr S/A daté ≥ DECK_PRELOAD_FROM et dans la fenêtre, absentes du cache.
 * Source des slugs : details[id].decks[] uniquement. Tri : tournoi le plus récent d'abord,
 * puis rang. (Les slugs « deck-… » comme ceux des City Challenges « s5-…-1st-… » sont tous
 * lisibles sous /decks/<slug> — vérifié le 2026-12-01.)
 * @returns [{ slug, eventId }]
 */
export function decksToPreload(details, events, cachedDecks, { today = isoDay(Date.now()), from = DECK_PRELOAD_FROM, max = DECK_PRELOAD_MAX } = {}) {
  const evById = new Map((events || []).map(e => [e.id, e]));
  const floor = from > DECK_PRELOAD_FROM ? from : DECK_PRELOAD_FROM;   // dans la fenêtre ET daté ≥ DECK_PRELOAD_FROM
  const out = [];
  const seen = new Set();
  const read = Object.entries(details || {})
    .filter(([, d]) => d?.src === 'rfr' && d.date && d.date >= floor && d.date <= today)
    .sort((a, b) => String(b[1].date || '').localeCompare(String(a[1].date || '')));
  for (const [id, d] of read) {
    const ev = evById.get(id);
    if (ev?.tier && !/^[SA]$/.test(ev.tier)) continue;   // seulement les S/A
    const decks = (d.decks || [])
      .filter(x => DECK_SLUG.test(x.slug || ''))
      .sort((a, b) => (a.placementNum ?? Infinity) - (b.placementNum ?? Infinity));  // rang, null en dernier
    for (const x of decks.slice(0, DECK_PRELOAD_TOP)) {
      if (cachedDecks?.[x.slug] || seen.has(x.slug)) continue;   // déjà en cache ou déjà sélectionné : jamais relu
      seen.add(x.slug);
      out.push({ slug: x.slug, eventId: id });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/**
 * Détails conservés : événements passés (date ≤ today), datés de moins de DETAIL_KEEP_DAYS.
 * Corrige D2 : un détail d'événement futur est supprimé ; un détail sans date est gardé
 * seulement s'il a un événement fusionné daté et passé.
 */
export function purgeDetails(details, events, now = Date.now()) {
  const today = isoDay(now);
  const evById = new Map((events || []).map(e => [e.id, e]));
  const out = {};
  for (const [id, d] of Object.entries(details || {})) {
    const date = d?.date || evById.get(id)?.date || null;
    if (!date || date > today) continue;                       // futur ou sans date → supprimé
    const ts = dayTs(date);
    if (ts != null && now - ts > DETAIL_KEEP_DAYS * 864e5) continue;
    out[id] = d;
  }
  return out;
}

/**
 * Decklists conservées : celles d'un événement de moins de DECK_KEEP_DAYS,
 * ou lues au clic (preloaded false) depuis moins de DECK_CACHE_MS.
 */
export function purgeDecks(decks, details, now = Date.now()) {
  const out = {};
  for (const [slug, deck] of Object.entries(decks || {})) {
    const d = deck?.event ? (details || {})[deck.event] : null;
    const ts = d?.date ? dayTs(d.date) : null;
    if (ts != null && now - ts <= DECK_KEEP_DAYS * 864e5) { out[slug] = deck; continue; }   // événement récent
    const fetched = Date.parse(deck?.fetchedAt || '');
    if (Number.isFinite(fetched) && now - fetched < DECK_CACHE_MS) { out[slug] = deck; continue; }  // lu au clic < 7 j
  }
  return out;
}


/**
 * The cached world data → items of the Actus feed (PLAN-actus.md § 6.4) :
 * `news.items` (déjà classé, vignettes en data URL), repli sur les anciens champs.
 * D2 : les événements de la liste n'y sont PLUS ; seule une carte « grand tournoi »
 * (tier S terminé depuis ≤ 7 j) y est ajoutée.
 * `lang` ('fr' | 'en') : en anglais, seules les annonces EN sont gardées.
 */
/** « Nasus 45 % des decks publiés » (carte grand tournoi d'Actus, maquette 01) — null sans détail lu. */
function topShare(det) {
  const base = Array.isArray(det?.fieldLegends) && det.fieldLegends.length ? det.fieldLegends : (det?.legends || []);
  const total = base.reduce((s, l) => s + (l.count || 0), 0);
  if (!total) return null;
  const top = [...base].sort((a, b) => (b.count || 0) - (a.count || 0))[0];
  const pct = Math.round((100 * (top.count || 0)) / total);
  const name = String(top.name || '').split(',')[0];
  return det.fieldLegends?.length
    ? tx('{legend} {pct} % des joueurs', { legend: name, pct })
    : tx('{legend} {pct} % des decks publiés', { legend: name, pct });
}

export function worldNewsItems(monde, { lang } = {}) {
  const out = [];
  if (!monde) return out;
  const SRC_LABEL = { prb: 'Officiel', org: 'riftbound.org', rfr: 'Riftbound France' };
  const items = Array.isArray(monde.news?.items) ? monde.news.items : null;
  if (items) {
    for (const n of items) {
      if (lang === 'en' && n.lang === 'fr') continue;
      const date = dayTs(n.date);
      if (!date) continue;
      out.push({
        id: n.id,
        kind: n.theme || 'off',
        theme: n.theme || null,
        level: n.level || 'main',
        flags: Array.isArray(n.flags) ? n.flags : [],
        title: n.title || '',
        text: n.text || '',
        date,
        url: n.url || null,
        img: n.img || null,
        lang: n.lang || (n.src === 'rfr' ? 'fr' : 'en'),
        src: SRC_LABEL[n.src] || n.src || '',
        srcCat: n.srcCat || null,
        country: n.country || null,
      });
    }
  } else {
    // Repli : couche d'avant PLAN-actus (news.riot / news.community / news.fr)
    for (const n of monde.news?.riot || []) {
      const date = dayTs(n.date);
      if (!date) continue;
      const ban = /ban\s*list/i.test(n.title || '');
      out.push({ id: `riot-${n.date}-${slugHash(n.title)}`, kind: ban ? 'rules' : 'comp', theme: ban ? 'rules' : 'comp', level: 'main', flags: ban ? ['ban'] : [], title: n.title, text: n.text || '', date, url: n.url || null, img: n.img || null, lang: 'en', src: 'Officiel' });
    }
    for (const n of monde.news?.community || []) {
      const date = dayTs(n.date);
      if (!date) continue;
      const res = /résultat|result|classement|standing|top\s*\d|deck/i.test(n.title || '');
      out.push({ id: `org-${n.date}-${slugHash(n.title)}`, kind: res ? 'comp' : 'next', theme: res ? 'comp' : 'next', level: 'secondary', flags: [], title: n.title, text: n.text || '', date, url: n.url || null, img: n.img || null, lang: 'en', src: 'riftbound.org' });
    }
    for (const n of monde.news?.fr || []) {
      const date = dayTs(n.date);
      if (!date) continue;
      const cat = String(n.cat || '').toLowerCase();
      const theme = cat === 'tournoi' ? 'fr' : 'fr';
      out.push({ id: `rfr-${n.date}-${slugHash(n.title)}`, kind: theme, theme, level: 'main', flags: [], title: n.title, text: n.text || '', date, url: n.url || null, img: n.img || null, lang: 'fr', src: 'Riftbound France', country: n.country || null });
    }
  }
  // Carte « grand tournoi » : tier S terminé depuis ≤ 7 j (D2)
  const now = Date.now();
  for (const e of monde.meta?.events || []) {
    if (e.tier !== 'S' || !e.date) continue;
    const ts = dayTs(e.date);
    if (!ts || ts > now || now - ts > 7 * 864e5) continue;
    const det = (monde.meta?.details || {})[e.id] || null;
    const top1 = (det?.top8 || []).find(t => t.rank === 1) || (e.top8 || [])[0] || null;
    const win = det?.decks?.find(d => d.placementNum === 1 && d.playerName) || null;
    const player = win?.playerName || top1?.player || null;
    const legend = win?.legendName || top1?.legend || null;
    const TOUR_SRC = { rfr: 'Riftbound France', ort: 'OpenRift', atl: 'RiftAtlas' };
    out.push({
      id: `tour-${normSlug(e.slug)}`,
      kind: 'tour', theme: 'tour', level: 'main', flags: [],
      title: player
        ? (legend ? tx('{name} : {player} gagne avec {legend}', { name: e.name || e.slug, player, legend: String(legend).split(',')[0] }) : tx('{name} : {player} gagne', { name: e.name || e.slug, player }))
        : (e.name || e.slug),
      text: [
        e.players ? tx('{n} joueurs', { n: e.players }) : null,
        topShare(det),
        top1?.record || null,
      ].filter(Boolean).join(' · '),
      date: ts, url: e.url || null, img: null, lang: 'fr', src: (e.src || []).map(s => TOUR_SRC[s] || s).join(' + ') || 'monde',
      eventSlug: normSlug(e.slug),
      eventId: e.id,
      legend,
    });
  }
  return out.sort((a, b) => (b.date || 0) - (a.date || 0));
}

/**
 * PC only: reads one event's pages (riftatlas + riftboundfrance + openrift when the
 * merged event lists them) and merges the detail into the « monde » layer.
 * `slug` must be one of the listed events (its address is whitelisted by shape only).
 * Un événement futur est refusé (D2) : « Ce tournoi n'a pas encore eu lieu. »
 * La vue ne l'appelle plus automatiquement : seulement par « Lire ce tournoi ».
 */
export async function refreshWorldEvent(slug, api = (typeof window !== 'undefined' && window.riftboundDesktop), { now = Date.now() } = {}) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!/^[a-z0-9-]{3,120}$/.test(String(slug || ''))) return { ok: false, reason: 'bad-slug' };
  const key = normSlug(slug);
  try {
    const prev = mondeOf() || {};
    const ev = (prev.meta?.events || []).find(e => normSlug(e.slug) === key);
    const today = isoDay(now);
    // refuser un événement futur (D2) : sa page de résultats n'existe pas encore
    if (ev?.date && ev.date > today) return { ok: false, reason: 'future', message: tx('Ce tournoi n’a pas encore eu lieu.') };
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
    // légendes triées par count décroissant (D3)
    if (Array.isArray(cur.legends)) {
      cur.legends = [...cur.legends].sort((a, b) => (b.count || 0) - (a.count || 0) || String(a.name).localeCompare(String(b.name)));
    }
    details[id] = cur;
    // si le tournoi est daté ≥ DECK_PRELOAD_FROM : précharger ses 8 decklists (même code que § 4.3)
    let decks = { ...(prev.meta?.decks || {}) };
    const date = cur.date || ev?.date || null;
    if (date && date >= DECK_PRELOAD_FROM && date <= today) {
      const toRead = decksToPreload({ [id]: { ...cur, date } }, [], decks, { today, from: DECK_PRELOAD_FROM, max: DECK_PRELOAD_TOP });
      if (toRead.length) {
        const deckPages = await readAll(api, toRead.map(x => frDeckUrl(x.slug)));
        for (const x of toRead) {
          const d = safe(parseFrDeck, deckPages.get(frDeckUrl(x.slug)));
          if (okParsed(d)) decks[x.slug] = { ...d, slug: x.slug, event: x.eventId || id, preloaded: true, fetchedAt: new Date(now).toISOString() };
        }
      }
    }
    const data = {
      schema: 2,
      fetchedAt: new Date(now).toISOString(),
      sources: WORLD_SOURCES,
      meta: {
        window: prev.meta?.window || null,
        events: prev.meta?.events || [], details,
        byZone: prev.meta?.byZone || {}, byZonePrev: prev.meta?.byZonePrev || {}, history: prev.meta?.history || [],
        winRates: prev.meta?.winRates || {}, decks,
      },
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
  if (!/^[a-z0-9-]{5,120}$/.test(String(deckSlug || ''))) return { ok: false, reason: 'bad-slug' };
  const prev = mondeOf() || {};
  const cached = prev.meta?.decks?.[deckSlug];
  if (!force && cached && now - Date.parse(cached.fetchedAt || '') < DECK_CACHE_MS) {
    return { ok: true, cached: true, deck: cached };
  }
  try {
    const html = await fetchText(api, frDeckUrl(deckSlug));
    const deck = parseFrDeck(html);
    if (!deck) return { ok: false, reason: 'format', message: tx('La page a changé et n’a pas pu être lue.') };
    // id du détail qui référence ce slug (pour la purge, § 4.7) ; lu au clic (pas préchargé)
    const event = Object.entries(prev.meta?.details || {})
      .find(([, d]) => Array.isArray(d.decks) && d.decks.some(x => x?.slug === deckSlug))?.[0] || null;
    const entry = { ...deck, slug: deckSlug, event, preloaded: false, fetchedAt: new Date(now).toISOString() };
    const data = {
      schema: 2,
      fetchedAt: prev.fetchedAt || new Date(now).toISOString(),
      sources: prev.sources || WORLD_SOURCES,
      meta: {
        window: prev.meta?.window || null,
        events: prev.meta?.events || [], details: prev.meta?.details || {},
        byZone: prev.meta?.byZone || {}, byZonePrev: prev.meta?.byZonePrev || {}, history: prev.meta?.history || [],
        winRates: prev.meta?.winRates || {}, decks: { ...(prev.meta?.decks || {}), [deckSlug]: entry },
      },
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
