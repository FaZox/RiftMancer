// @ts-check
import { useEffect, useState } from 'react';
import { t } from './i18n.js';
import { getMatcher } from './cardMatcher.js';
import {
  FR_BASE, ORG_NEWS_URL, parseAtlasEvent, parseAtlasEvents, parseFrArticles, parseFrDeck, parseFrMeta, parseFrTournament, parseFrTournaments, parseOrEvent, parseOrEvents, parseOrRulesVersions, parseOrSets, parseOrgNews, parseRiotNewsList, parseRulesHub, checkedParse } from './worldParsers.js';

import { countryToZone } from './worldRegions.js';

import { mergeEvents, aggregateByZone, winRatesByZone, pushHistory, normSlug, keepPreviousEvents } from './worldMeta.js';

import { mergeOfficial, classifyNews, buildCalendar, NEWS_DAYS, NEWS_MAX } from './newsRules.js';

import { makeThumb, THUMB_W, THUMB_MAX_CHARS, THUMB_SRC_MAX, THUMB_MAX_PER_REFRESH } from './newsThumbs.js';

export { NEWS_DAYS, NEWS_MAX, THUMB_W, THUMB_MAX_CHARS, THUMB_SRC_MAX, THUMB_MAX_PER_REFRESH };
export * from './worldParsers.js';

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
export async function refreshWorld(api = (typeof window !== 'undefined' && window.riftboundDesktop), { force = false, now = Date.now(), onProgress, makeThumb: thumbFn } = /** @type {any} */ ({})) {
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
    return { ok: false, reason, message: t('meta.impossible_de_joindre_les_sites_verifiez') };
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
    // État par source : erreur du jour et date de la dernière lecture réussie
    const sourceState = {};
    const track = (key, error) => {
      sourceState[key] = {
        error,
        okAt: error ? (prevMeta.sourceState?.[key]?.okAt || (prevMeta.events?.length ? prev.fetchedAt : null) || null) : new Date(now).toISOString(),
      };
    };
    const read = (key, label, fn, url) => {
      const { value, error } = checkedParse(fn, pages.get(url));
      track(key, error);
      if (error) warnings.push(`${label}: format changé ou source muette`);
      return value;
    };
    const atlList = read('atl', 'atl.events', parseAtlasEvents, ATLAS_EVENTS_URL) || [];
    const rfrList = read('rfr', 'rfr.tournaments', parseFrTournaments, FR_TOURNOIS_URL) || [];
    const frMeta = read('rfrMeta', 'rfr.meta', parseFrMeta, FR_META_URL) || { tranches: [], legendes: [] };
    const ortLists = [];
    let ortError = null;
    for (let k = 0; k < ORT_LIST_PAGES; k++) {
      const page = pages.get(ortEventsUrl(50, k * 50));
      const { value, error } = checkedParse(parseOrEvents, page);
      if (value) { ortLists.push(value); continue; }
      if (k > 0 && /"events"\s*:\s*\[\s*\]/.test(page || '')) continue;   // au-delà de la dernière page
      if (ortError !== 'format') ortError = error;
      if (error === 'format') warnings.push(`ort.events page ${k + 1}: format changé`);
    }
    track('ort', ortError);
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
    const failed = ['rfr', 'ort', 'atl'].filter(k => sourceState[k].error);
    const events = keepPreviousEvents(mergeEvents({ rfr: rfrList, ort: ortEvents, atl: atlList }), prevMeta.events, failed);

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
    let byZone = aggregateByZone({ events, tranches: frMeta.tranches, details, from: from30, to: today });
    let byZonePrev = aggregateByZone({ events, tranches: frMeta.tranches, details, from: from60, to: prevTo });
    // source en panne : on ne remplace pas une méta connue par une méta vide ou amputée du champ complet
    let window = { days: META_WINDOW_DAYS, from: from30, to: today };
    if (prevMeta.byZone?.ALL?.n && (sourceState.rfrMeta.error || (!byZone.ALL?.n && failed.length))) {
      byZone = prevMeta.byZone;
      byZonePrev = prevMeta.byZonePrev || byZonePrev;
      window = prevMeta.window || window;
    }
    const winRates = winRatesByZone(details);
    const history = pushHistory(prevMeta.history, byZone, now);

    const data = {
      schema: 2,
      fetchedAt: new Date(now).toISOString(),
      sources: WORLD_SOURCES,
      meta: {
        window,
        events, details, byZone, byZonePrev, history, winRates, decks, sourceState,
      },
      news: { riot: [], community: [], fr: [], items: newsItems, calendar },   // PLAN-actus.md § 3 : anciens champs vides 1 version
      rules,
      credits: WORLD_CREDITS,
      warnings,
    };
    await api.content.install('monde', {
      createdAt: data.fetchedAt,
      source: { label: t('meta.sources_monde_riftatlas_riftbound_france'), url: FR_TOURNOIS_URL },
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
export function decksToPreload(details, events, cachedDecks, { today = isoDay(Date.now()), from = DECK_PRELOAD_FROM, max = DECK_PRELOAD_MAX } = /** @type {any} */ ({})) {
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
    ? t('meta.des_joueurs', { legend: name, pct })
    : t('meta.des_decks_publies', { legend: name, pct });
}

export function worldNewsItems(monde, { lang } = /** @type {any} */ ({})) {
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
  const today = Date.parse(new Date(now).toISOString().slice(0, 10));
  for (const e of monde.meta?.events || []) {
    if (e.tier !== 'S' || !e.date) continue;
    const ts = dayTs(e.date);
    const eventDay = ts && Date.parse(new Date(ts).toISOString().slice(0, 10));
    if (!ts || ts > now || !eventDay || today - eventDay > 7 * 864e5) continue;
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
        ? (legend ? t('meta.gagne_avec', { name: e.name || e.slug, player, legend: String(legend).split(',')[0] }) : t('meta.gagne', { name: e.name || e.slug, player }))
        : (e.name || e.slug),
      text: [
        e.players ? t('meta.joueurs', { n: e.players }) : null,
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
export async function refreshWorldEvent(slug, api = (typeof window !== 'undefined' && window.riftboundDesktop), { now = Date.now() } = /** @type {any} */ ({})) {
  if (!api?.content?.fetch || !api?.content?.install) return { ok: false, reason: 'pc-only' };
  if (!/^[a-z0-9-]{3,120}$/.test(String(slug || ''))) return { ok: false, reason: 'bad-slug' };
  const key = normSlug(slug);
  try {
    const prev = mondeOf() || {};
    const ev = (prev.meta?.events || []).find(e => normSlug(e.slug) === key);
    const today = isoDay(now);
    // refuser un événement futur (D2) : sa page de résultats n'existe pas encore
    if (ev?.date && ev.date > today) return { ok: false, reason: 'future', message: t('meta.ce_tournoi_n_a_pas_encore') };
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
        const read = { name: d.name, date: d.date, players: d.players, metagame: d.metagame, top8: d.top8, standings: d.standings, atlUrl: u };
        for (const [k, v] of Object.entries(read)) if (v != null && !(Array.isArray(v) && !v.length && cur[k]?.length)) cur[k] = v;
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
        sourceState: prev.meta?.sourceState || {},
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
export async function refreshWorldDeck(deckSlug, api = (typeof window !== 'undefined' && window.riftboundDesktop), { force = false, now = Date.now() } = /** @type {any} */ ({})) {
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
    if (!deck) return { ok: false, reason: 'format', message: t('meta.la_page_a_change_et_n_2') };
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
        sourceState: prev.meta?.sourceState || {},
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
