// @ts-check
/**
 * Pure parsers of the world sources (split out of worldSources.js, which
 * re-exports everything here). Tests: tests/worldSources.test.mjs.
 */
import { t } from './i18n.js';
import { rscPayload, jsonAfter, strAfter } from './rscPayload.js';
import { legendKey } from './worldMeta.js';

export const ORG_NEWS_URL = 'https://riftbound.org/news';
export const FR_BASE = 'https://riftboundfrance.fr';

export class MondeReadError extends Error {}

/**
 * Passe une page à un parseur et dit pourquoi rien n'en sort : « muette » (rien à
 * lire) ou « format » (page non vide mais 0 ligne : la source a changé).
 * @returns — { value, error: null | 'muette' | 'format' }
 */
export function checkedParse(fn, input) {
  if (!input) return { value: null, error: 'muette' };
  let value = null;
  try { value = fn(input); } catch { /* format changé */ }
  const rows = Array.isArray(value) ? value : (value?.events || value?.tranches || value?.decks || value?.cards || value?.metagame || value?.legends);
  return (value && (!rows || rows.length)) ? { value, error: null } : { value: null, error: 'format' };
}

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
  if (!name) throw new MondeReadError(t('meta.la_page_a_change_et_n_2'));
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
export function parseRiotNewsList(html, { locale = 'en-us' } = /** @type {any} */ ({})) {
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
  if (!out.length) throw new MondeReadError(t('meta.la_page_a_change_et_n_2'));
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

export { rfrCodeToEntries, rfrIdToCardId, rfrCodeToDeck } from './worldRfr.js';

// ─── Cache (the « monde » content layer, served with the catalog) ────────────

