import { useEffect, useState } from 'react';
import { tx } from './i18n.js';
import { getMatcher } from './cardMatcher.js';
/**
 * World sources of the Jeux pages (étude §2 du PLAN-jeux-pages.md, rapport
 * archive/maquettes/ETUDE-sources-jeux.md): public pages read ONCE every 6 h at
 * most, through the PC app's main process only (electron/contentFetch.cjs,
 * whitelisted addresses, honest user-agent, no workaround of a refusal).
 *
 *   - riftatlas.com/events + /events/<slug> : public tournaments (top 8, metagame
 *     per legend, standings). No API, no /decks/view (forbidden to AI crawlers).
 *   - playriftbound.com/en-us/news/ : Riot's official news list.
 *   - riftbound.org/news : spoilers / releases (fan site, « do not overload »).
 *
 * The result is installed as a « monde » content layer (electron/content.cjs),
 * so it is in the served catalog: the phone gets it at the sync, like the
 * rulings. Pure parsers (tested in tests/worldSources.test.mjs), then
 * refreshWorld() / refreshWorldEvent() (PC only) and useMonde() (React).
 */

export const ATLAS_EVENTS_URL = 'https://riftatlas.com/events';
export const atlasEventUrl = (slug) => `https://riftatlas.com/events/${slug}`;
export const RIOT_NEWS_URL = 'https://playriftbound.com/en-us/news/';
export const RULES_HUB_URL = 'https://playriftbound.com/en-us/rules-hub/';
export const ORG_NEWS_URL = 'https://riftbound.org/news';
export const WORLD_SOURCES = [
  { label: 'RiftAtlas · tournois (riftatlas.com)', url: ATLAS_EVENTS_URL },
  { label: 'Site officiel (playriftbound.com)', url: RIOT_NEWS_URL },
  { label: 'Règles officielles (rules hub)', url: RULES_HUB_URL },
  { label: 'riftbound.org (site fan)', url: ORG_NEWS_URL },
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
        // fallback: plain lines « Evelynn 7% 39 46% »
        for (const li of listItems(s.body)) {
          const m = /^(.+?)\s+(\d+(?:[.,]\d+)?)%\s+(\d+)\s+(\d+(?:[.,]\d+)?)%$/.exec(li);
          if (m) out.metagame.push({ legend: m[1].trim(), share: pct(m[2] + '%'), top8: int(m[3]), winrate: pct(m[4] + '%') });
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
        const url = typeof o.url === 'string' && o.url.startsWith('https://') ? o.url
          : (typeof o.path === 'string' && o.path.startsWith('/') ? `https://playriftbound.com${o.path}` : null);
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
  const push = (n) => {
    if (!n.title || seen.has(n.title)) return;
    seen.add(n.title);
    out.push(n);
  };
  const are = /<article\b[^>]*>([\s\S]*?)<\/article>/gi;
  let m;
  while ((m = are.exec(html))) {
    const block = m[1];
    const link = /href="(\/news\/[a-z0-9-]+)\/?"/.exec(block);
    const h = /<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i.exec(block);
    const title = h ? decode(h[1]) : null;
    if (!title) continue;
    const p = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const text = flat(block);
    const tagm = /<(?:span|a|p)\b[^>]*class="[^""]*(?:tag|categor|chip)[^"]*"[^>]*>([\s\S]*?)<\/(?:span|a|p)>/i.exec(block);
    push({
      date: isoDate(text.slice(0, 300)),
      tag: tagm ? decode(tagm[1]) : null,
      title,
      text: p ? decode(p[1]) : '',
      url: link ? `https://riftbound.org${link[1]}` : ORG_NEWS_URL,
    });
  }
  if (!out.length) {
    const re = /<a\b[^>]*href="(\/news\/[a-z0-9-]+)\/?"[^>]*>([\s\S]*?)<\/a>/gi;
    while ((m = re.exec(html))) {
      const title = decode(m[2]);
      if (title) push({ date: null, tag: null, title, text: '', url: `https://riftbound.org${m[1]}` });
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
  .filter(c => /legend/i.test(c.type || '')).map(c => c.nameEn || c.name).filter(Boolean);

async function fetchText(api, url) {
  const r = await api.content.fetch(url);
  if (!r.ok) throw Object.assign(new Error(r.message || String(r.reason)), { reason: r.reason });
  return r.text;
}

/**
 * PC only: reads the whitelisted public pages and installs the « monde » layer.
 * At most one read every 6 h unless `force`. Returns
 * { ok: true, fetchedAt, events, news } or { ok: false, reason, message? } —
 * a refusal of a site is reported, never worked around.
 */
export async function refreshWorld(api = (typeof window !== 'undefined' && window.riftboundDesktop), { force = false, now = Date.now() } = {}) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!force && mondeFresh(now)) return { ok: true, cached: true, fetchedAt: new Date(mondeFetchedAt()).toISOString() };
  // Each source on its own: one refusal must not lose the others; at least one must answer.
  const read = async (url) => { try { return await fetchText(api, url); } catch { return null; } };
  const [eventsHtml, riotHtml, rulesHtml, orgHtml] = await Promise.all([
    read(ATLAS_EVENTS_URL), read(RIOT_NEWS_URL), read(RULES_HUB_URL), read(ORG_NEWS_URL),
  ]);
  if (!eventsHtml && !riotHtml && !rulesHtml && !orgHtml) {
    let reason = 'offline';
    try { await fetchText(api, RIOT_NEWS_URL); } catch (err) { reason = err.reason || 'read'; }
    return { ok: false, reason, message: tx('Impossible de joindre les sites. Vérifiez votre connexion.') };
  }
  try {
    const prev = mondeOf() || {};
    const events = eventsHtml ? parseAtlasEvents(eventsHtml) : (prev.meta?.events || []);
    const news = {
      riot: riotHtml ? parseRiotNewsList(riotHtml) : (prev.news?.riot || []),
      community: orgHtml ? parseOrgNews(orgHtml) : (prev.news?.community || []),
    };
    const rules = rulesHtml ? parseRulesHub(rulesHtml) : (prev.rules || []);
    const data = {
      fetchedAt: new Date(now).toISOString(),
      sources: WORLD_SOURCES,
      meta: { events, details: prev.meta?.details || {} },
      news,
      rules,
    };
    await api.content.install('monde', {
      createdAt: data.fetchedAt,
      source: { label: tx('Sources monde (RiftAtlas, site officiel, riftbound.org)'), url: ATLAS_EVENTS_URL },
      count: events.length + news.riot.length + news.community.length + rules.length,
      data,
    });
    return { ok: true, fetchedAt: data.fetchedAt, events: events.length, news: news.riot.length + news.community.length, rules: rules.length };
  } catch (err) {
    return { ok: false, reason: err.reason || 'read', message: err.message };
  }
}

const slugHash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };
const dayTs = (iso) => { const t = /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? Date.parse(`${iso}T12:00:00`) : NaN; return Number.isFinite(t) ? t : null; };

/**
 * The cached world data → items of the Actus feed (same shape as news.js):
 * Riot's news (kind « off », or « ban » when it is a ban list), riftbound.org
 * (spoilers / results) and the latest tournament results (kind « res »).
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
  for (const e of (monde.meta?.events || []).slice(0, 8)) {
    const date = dayTs(e.date);
    if (!date) continue;
    out.push({
      id: `evt-${e.slug}`,
      kind: 'res',
      title: e.name,
      text: [
        e.players ? tx('{n} joueurs', { n: e.players }) : null,
        e.winner ? tx('Vainqueur : {w}', { w: e.winner }) : null,
      ].filter(Boolean).join(' · '),
      date, cards: [], concerns: [], url: atlasEventUrl(e.slug), src: 'riftatlas.com',
    });
  }
  return out;
}

/**
 * PC only: reads one event page (riftatlas.com/events/<slug>) and adds its detail
 * (top 8, metagame, standings) to the « monde » layer. `slug` must be one of the
 * listed events (its address is whitelisted by shape only).
 */
export async function refreshWorldEvent(slug, api = (typeof window !== 'undefined' && window.riftboundDesktop), { now = Date.now() } = {}) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!/^[a-z0-9-]{3,80}$/.test(String(slug || ''))) return { ok: false, reason: 'bad-slug' };
  try {
    const html = await fetchText(api, atlasEventUrl(slug));
    const detail = parseAtlasEvent(html, legendNamesOfCatalog());
    const prev = mondeOf() || {};
    const data = {
      fetchedAt: new Date(now).toISOString(),
      sources: WORLD_SOURCES,
      meta: { events: prev.meta?.events || [], details: { ...(prev.meta?.details || {}), [slug]: detail } },
      news: prev.news || { riot: [], community: [] },
      rules: prev.rules || [],
    };
    await api.content.install('monde', {
      createdAt: data.fetchedAt,
      source: { label: `RiftAtlas · ${detail.name}`, url: atlasEventUrl(slug) },
      count: Object.keys(data.meta.details).length,
      data,
    });
    return { ok: true, fetchedAt: data.fetchedAt, detail };
  } catch (err) {
    return { ok: false, reason: err.reason || 'read', message: err.message };
  }
}
