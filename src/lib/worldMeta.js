import { countryToZone } from './worldRegions.js';

/**
 * Agrégation « Monde » v2 — SPEC-sources-monde.md § 4–5 : fusion des événements
 * (riftboundfrance + OpenRift + riftatlas), représentation par Légende et par zone
 * (Europe / États-Unis / …), win rates calculés depuis les W-L-D d'OpenRift avec
 * leurs seuils et leur biais « Top 200 ».
 *
 * Pur : aucune lecture réseau, testé sous Node (tests/worldMeta.test.mjs).
 */

/** Nom de Légende normalisé pour les jointures : apostrophes unifiées, casse ignorée (SPEC § 4). */
export const normLegendName = (s) => String(s || '').replace(/[’ʼ]/g, "'").replace(/\s+/g, ' ').trim();

/** Clé de jointure d'un nom de Légende (insensible à la casse et aux apostrophes). */
export const legendKey = (s) => normLegendName(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Slug normalisé (clé de fusion des événements, SPEC § 4). */
export const normSlug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Zone d'un événement normalisé (country ou countryCode, SPEC § 5.1). */
export const zoneOfEvent = (e) => countryToZone(e?.country || e?.countryCode || null);

/**
 * Nom de tournoi normalisé pour la jointure rfr /meta ↔ /tournois :
 * « S5 Chengdu City Challenge » et « Chengdu City Challenge (2026-11-29) » → même clé.
 */
export const normTournamentName = (s) => String(s || '')
  .replace(/\(\d{4}-\d{2}-\d{2}\)/g, ' ')
  .replace(/^s\d+\s+/i, '')
  .replace(/\s+\d{4}$/, ' ')                       // « … Championship 2026 » ↔ « … Championship »
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Fusionne les listes d'événements (rfr / ort / atl) en un seul tableau trié par date
 * décroissante. Clé = slug normalisé ; à défaut, jointure sur nom normalisé + date.
 * Champs : { id, src[], slug, name, date, country, zone, tier, set, players, decks, top8[], legends[], url, winner }.
 */
export function mergeEvents({ rfr = [], ort = [], atl = [] } = {}) {
  const byKey = new Map();   // slug normalisé → event
  const byNameDate = new Map(); // `${legendKey-ish nom}|${date}` → event
  const nameKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const add = (e, src) => {
    if (!e || !e.slug) return;
    const k = normSlug(e.slug);
    const nd = `${nameKey(e.name)}|${e.date || ''}`;
    const cur = byKey.get(k) || byNameDate.get(nd);
    if (cur) {
      if (!cur.src.includes(src)) cur.src.push(src);
      // champs manquants complétés, jamais écrasés
      for (const f of ['name', 'date', 'country', 'zone', 'tier', 'set', 'players', 'decks', 'winner', 'url']) {
        if ((cur[f] == null || cur[f] === '') && (e[f] != null && e[f] !== '')) cur[f] = e[f];
      }
      if (e.top8?.length && !cur.top8?.length) cur.top8 = e.top8;
      if (e.legends?.length && !cur.legends?.length) cur.legends = e.legends;
      return;
    }
    const ev = {
      id: `${src}:${k}`,
      src: [src],
      slug: k,
      name: e.name || k,
      date: e.date || null,
      country: e.country || e.countryCode || null,
      zone: zoneOfEvent(e),
      tier: e.tier || null,
      set: e.set || null,
      players: e.players ?? e.playerCount ?? null,
      decks: e.decks ?? e.deckCount ?? null,
      top8: e.top8 || [],
      legends: e.legends || [],
      winner: e.winner || null,
      url: e.url || null,
    };
    byKey.set(k, ev);
    byNameDate.set(nd, ev);
  };
  for (const e of rfr) add({
    slug: e.slug, name: e.name, date: e.date, countryCode: e.countryCode, tier: e.tier, set: e.set,
    playerCount: e.playerCount, deckCount: e.deckCount,
    top8: (e.topDecks || []).slice(0, 8).map(t => ({ rank: t.placementNum ?? null, player: t.playerName, legend: t.legendName, deckSlug: t.slug || null, record: t.record || null })),
    url: e.slug ? `https://riftboundfrance.fr/tournois/${e.slug}` : null,
  }, 'rfr');
  for (const e of ort) add({
    slug: e.slug, name: e.name, date: e.eventDate || e.date, country: e.country, tier: e.tier,
    playerCount: e.playerCount, deckCount: e.deckCount,
    top8: (e.topFinishes || []).slice(0, 8).map(t => ({ rank: t.rank ?? null, player: t.playerName || t.player, legend: t.legend?.name || t.legendName || null, record: t.record || null })),
    url: e.slug ? `https://openrift.app/api/v1/meta/events/${e.slug}` : null,
  }, 'ort');
  for (const e of atl) add({
    slug: e.slug, name: e.name, date: e.date, players: e.players, winner: e.winner,
    url: e.slug ? `https://riftatlas.com/events/${e.slug}` : null,
  }, 'atl');
  return [...byKey.values()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

/**
 * Représentation par Légende et par zone — SPEC § 5.2.
 *
 * @param events   événements fusionnés (mergeEvents), pour la zone (country) et le nom du tournoi
 * @param tranches rfr /meta : [{ legendName, tournament, set, count }] (champ complet, jointure par nom de tournoi)
 * @param details  détails par id d'événement : { '<id>': { legends: [{name,count,sample}], zone } }
 * @returns { ALL: { n, legends: [{ name, count, share, sample }] }, EU: …, US: …, … }
 *   `n` = taille de l'échantillon de la zone (somme des counts), `share` en fraction (0..1).
 */
export function aggregateByZone({ events = [], tranches = [], details = {} } = {}) {
  const evByName = new Map(events.map(e => [normTournamentName(e.name), e]));
  const zones = {};
  const bucket = (z) => (zones[z] = zones[z] || { n: 0, byKey: new Map() });
  const addCount = (z, legend, count, sample) => {
    if (!legend || !Number.isFinite(count) || count <= 0) return;
    const b = bucket(z);
    const k = legendKey(legend);
    const cur = b.byKey.get(k) || { name: normLegendName(legend), count: 0, sample };
    cur.count += count;
    b.byKey.set(k, cur);
    b.n += count;
  };
  // rfr /meta : champ complet, zone via le nom du tournoi joint aux événements rfr
  for (const t of tranches || []) {
    const ev = evByName.get(normTournamentName(t.tournament));
    addCount(ev ? ev.zone : 'OTHER', t.legendName, t.count, 'field');
  }
  // détails (rfr legendCounts = decks publiés ; ort field.legends = champ complet)
  for (const d of Object.values(details || {})) {
    const z = d.zone || 'OTHER';
    for (const l of d.legends || []) addCount(z, l.name, l.count, l.sample || 'field');
  }
  const out = {};
  for (const [z, b] of Object.entries(zones)) {
    const legends = [...b.byKey.values()]
      .map(l => ({ ...l, share: b.n > 0 ? l.count / b.n : 0 }))
      .sort((a, b2) => b2.count - a.count || a.name.localeCompare(b2.name));
    out[z] = { n: b.n, legends };
  }
  // « ALL » = somme de toutes les zones
  const all = { n: 0, byKey: new Map() };
  for (const b of Object.values(zones)) {
    all.n += b.n;
    for (const l of b.byKey ? [...b.byKey.values()] : []) {
      const k = legendKey(l.name);
      const cur = all.byKey.get(k) || { name: l.name, count: 0, sample: l.sample };
      cur.count += l.count;
      all.byKey.set(k, cur);
    }
  }
  out.ALL = {
    n: all.n,
    legends: [...all.byKey.values()].map(l => ({ ...l, share: all.n > 0 ? l.count / all.n : 0 })).sort((a, b) => b.count - a.count),
  };
  return out;
}

/**
 * Win rate d'une Légende depuis ses W-L-D — SPEC § 5.3 :
 * (w + 0,5·d) / (w + l + d), affiché seulement si n ≥ 10 joueurs et w+l+d ≥ 50, sinon null.
 * Retourne une fraction (0..1) ou null.
 */
export function winRateOf(rec) {
  if (!rec) return null;
  const w = rec.w || 0, l = rec.l || 0, d = rec.d || 0;
  const n = rec.n || 0;
  const games = w + l + d;
  if (n < 10 || games < 50) return null;
  return (w + 0.5 * d) / games;
}

/**
 * Win rates par zone à partir des détails d'événements OpenRift — SPEC § 5.3.
 * `details` : { '<eventId>': { zone, legendRecords: { '<legendKey>': { n, w, l, d } } } }
 * → { EU: { '<legendKey>': { name, n, w, l, d, winrate } }, … }
 */
export function winRatesByZone(details = {}) {
  const zones = {};
  for (const d of Object.values(details || {})) {
    const z = d.zone || 'OTHER';
    const b = (zones[z] = zones[z] || { byKey: new Map(), n: 0 });
    for (const [k, r] of Object.entries(d.legendRecords || {})) {
      const cur = b.byKey.get(k) || { name: r.name || k, n: 0, w: 0, l: 0, d: 0 };
      cur.n += r.n || 0; cur.w += r.w || 0; cur.l += r.l || 0; cur.d += r.d || 0;
      b.byKey.set(k, cur);
      b.n += r.n || 0;
    }
  }
  const out = {};
  for (const [z, b] of Object.entries(zones)) {
    const legends = [...b.byKey.values()].map(r => ({ ...r, winrate: winRateOf(r) }));
    out[z] = { n: b.n, legends };
  }
  return out;
}

/**
 * Lignes d'affichage du volet Méta « Monde » pour une zone : représentation (share)
 * + win rate OpenRift quand il passe les seuils, avec la source du win rate.
 * [{ name, count, share, n, winrate (fraction|null), winSrc: 'ort'|'atl'|null, sample }]
 */
/** Clé de jointure « prénom » : riftatlas n'a que « Evelynn », rfr/ort « Evelynn, Agony's Embrace ». */
const shortKey = (s) => legendKey(String(s || '').split(',')[0].trim());

export function mondeRows(byZone, winRates, zone = 'ALL', atlMetagame = []) {
  const bz = byZone?.[zone] || { n: 0, legends: [] };
  const wr = winRates?.[zone]?.legends || [];
  const wrByKey = new Map(wr.map(r => [shortKey(r.name), r]));
  const atlByKey = new Map((atlMetagame || []).map(m => [shortKey(m.legend), m]));
  const rows = bz.legends.map(l => {
    const k = shortKey(l.name);
    const w = wrByKey.get(k);
    const a = atlByKey.get(k);
    return {
      name: l.name,
      count: l.count,
      share: l.share,
      n: bz.n,
      sample: l.sample,
      winrate: w?.winrate ?? null,
      winSrc: w?.winrate != null ? 'ort' : (a?.winrate != null ? 'atl' : null),
      atlWinrate: a?.winrate != null ? a.winrate / 100 : null,
    };
  });
  // win rates riftatlas des Légendes absentes de la représentation agrégée
  for (const m of atlMetagame || []) {
    const k = shortKey(m.legend);
    if (!rows.some(r => shortKey(r.name) === k) && m.winrate != null) {
      rows.push({ name: m.legend, count: 0, share: 0, n: bz.n, sample: 'atl', winrate: null, winSrc: 'atl', atlWinrate: m.winrate / 100 });
    }
  }
  return rows.sort((a, b) => (b.share - a.share) || ((b.winrate ?? -1) - (a.winrate ?? -1)));
}
