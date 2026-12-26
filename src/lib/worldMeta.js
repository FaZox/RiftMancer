// @ts-check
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

/** Instantanés hebdomataires gardés dans meta.history (PLAN-tournois-monde § 4.1 / § 5.1). */
export const HISTORY_WEEKS = 26;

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
export function mergeEvents({ rfr = [], ort = [], atl = [] } = /** @type {any} */ ({})) {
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
 * Source en panne : ses tournois déjà connus sont gardés (ajoutés, ou recollés
 * sur le même tournoi lu ailleurs) au lieu de disparaître de la liste.
 * @param failed sources en échec parmi 'rfr' | 'ort' | 'atl'
 */
export function keepPreviousEvents(events, previous, failed) {
  if (!failed?.length) return events;
  const out = events.map(e => ({ ...e, src: [...e.src] }));
  const bySlug = new Map(out.map(e => [e.slug, e]));
  for (const p of previous || []) {
    const lost = (p.src || []).filter(s => failed.includes(s));
    if (!lost.length) continue;
    const cur = bySlug.get(p.slug) || out.find(e => e.date === p.date && normTournamentName(e.name) === normTournamentName(p.name));
    if (!cur) { out.push(p); continue; }
    cur.src.push(...lost.filter(s => !cur.src.includes(s)));
    if (lost.includes('rfr') && p.tier) cur.tier = p.tier;   // le classement S/A vient de rfr
    for (const [k, v] of Object.entries(p)) {
      const empty = cur[k] == null || cur[k] === '' || (Array.isArray(cur[k]) && !cur[k].length);
      if (empty && v != null) cur[k] = v;
    }
  }
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

/**
 * Représentation par Légende et par zone — SPEC § 5.2, fenêtre PLAN-tournois-monde § 5.1.
 *
 * @param events   événements fusionnés (mergeEvents), pour la zone (country) et le nom du tournoi
 * @param tranches rfr /meta : [{ legendName, tournament, set, count }] (champ complet, jointure par nom de tournoi)
 * @param details  détails par id d'événement : { '<id>': { legends: [{name,count,sample}], zone } }
 * @param from, to fenêtre optionnelle 'YYYY-MM-DD' : une tranche n'est comptée que si son
 *                 tournoi joint a une date dans [from, to] (une tranche sans tournoi joint est
 *                 alors exclue) ; un détail n'est compté que si d.date est dans la fenêtre.
 *                 Sans fenêtre : comportement historique (tranche orpheline → OTHER).
 *                 Un même tournoi présent dans les tranches (champ complet) ET dans les détails
 *                 (decks publiés) n'est compté qu'une fois, en priorité au champ complet.
 * @returns — { ALL: { n, legends: [{ name, count, share, sample }] }, EU: …, US: …, … }
 *   `n` = taille de l'échantillon de la zone (somme des counts), `share` en fraction (0..1).
 */
export function aggregateByZone({ events = [], tranches = [], details = {}, from = null, to = null } = /** @type {any} */ ({})) {
  const windowed = !!(from || to);
  const inWin = (d) => !windowed || (!!d && (!from || d >= from) && (!to || d <= to));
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
  const fieldKeys = new Set();   // tournois déjà comptés au champ complet (clé nom normalisé|date)
  // rfr /meta : champ complet, zone via le nom du tournoi joint aux événements rfr
  for (const t of tranches || []) {
    const ev = evByName.get(normTournamentName(t.tournament));
    if (windowed && (!ev || !ev.date || !inWin(ev.date))) continue;   // tranche hors fenêtre ou sans tournoi joint : exclue
    if (ev) fieldKeys.add(`${normTournamentName(t.tournament)}|${ev.date}`);
    addCount(ev ? ev.zone : 'OTHER', t.legendName, t.count, 'field');
  }
  // détails (rfr legendCounts = decks publiés ; ort field.legends = champ complet)
  for (const d of Object.values(details || {})) {
    if (windowed) {
      if (!d.date || !inWin(d.date)) continue;
      if (fieldKeys.has(`${normTournamentName(d.name)}|${d.date}`)) continue;   // pas de double comptage
    }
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
 * Variation de part par légende entre deux périodes d'une zone (PLAN-tournois-monde § 5.1).
 * → Map<legendKey, { share, prevShare, delta }> ; delta = share − prevShare
 * (une fraction : 0,021 = +2,1 points). delta null si prev.n < 50 (échantillon
 * trop faible) ou si la légende était absente de la période précédente.
 */
export function zoneVariation(cur, prev) {
  const out = new Map();
  if (!cur) return out;
  const tooSmall = !prev || !Number.isFinite(prev.n) || prev.n < 50;
  const prevByKey = new Map(((prev && prev.legends) || []).map(l => [legendKey(l.name), l]));
  for (const l of cur.legends || []) {
    const k = legendKey(l.name);
    const p = prevByKey.get(k);
    if (!p || tooSmall) { out.set(k, { share: l.share ?? 0, prevShare: p?.share ?? null, delta: null }); continue; }
    out.set(k, { share: l.share ?? 0, prevShare: p.share ?? 0, delta: (l.share ?? 0) - (p.share ?? 0) });
  }
  return out;
}

/**
 * Un instantané par semaine ISO (clé 'YYYY-Www') de la représentation par zone
 * (PLAN-tournois-monde § 3 / § 5.1) : remplace l'entrée de la semaine courante
 * ou en ajoute une, garde les HISTORY_WEEKS dernières, triées par semaine.
 * `shares` est indexé par legendKey(name), arrondi à 4 décimales, seulement
 * les légendes avec share ≥ 0,005.
 */
const isoWeek = (day) => {
  const d = new Date(`${day}T12:00:00Z`);
  const thursday = new Date(d);
  thursday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3);   // le jeudi de la semaine ISO
  const year = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  jan4.setUTCDate(4 - ((jan4.getUTCDay() + 6) % 7) + 3);                 // le jeudi de la semaine 1
  const week = 1 + Math.round((+thursday - +jan4) / (7 * 864e5));
  return `${year}-W${String(week).padStart(2, '0')}`;
};

export function pushHistory(history = [], byZone, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  const week = isoWeek(day);
  const zones = {};
  for (const [z, b] of Object.entries(byZone || {})) {
    if (z === 'ALL') continue;
    const shares = {};
    for (const l of b.legends || []) {
      if ((l.share ?? 0) >= 0.005) shares[legendKey(l.name)] = Math.round((l.share ?? 0) * 10000) / 10000;
    }
    zones[z] = { n: b.n || 0, shares };
  }
  const rest = (Array.isArray(history) ? history : []).filter(h => h && typeof h.week === 'string' && h.week !== week);
  return [...rest, { week, at: day, zones }]
    .sort((a, b) => String(a.week).localeCompare(String(b.week)))
    .slice(-HISTORY_WEEKS);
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

/** Win rates de toutes les zones réunies (les sources ne donnent que des zones séparées). */
function allZones(winRates = {}) {
  const byKey = new Map();
  for (const z of Object.values(winRates || {})) {
    for (const r of z?.legends || []) {
      const cur = byKey.get(legendKey(r.name)) || { name: r.name, n: 0, w: 0, l: 0, d: 0 };
      cur.n += r.n || 0; cur.w += r.w || 0; cur.l += r.l || 0; cur.d += r.d || 0;
      byKey.set(legendKey(r.name), cur);
    }
  }
  return [...byKey.values()].map(r => ({ ...r, winrate: winRateOf(r) }));
}

export function mondeRows(byZone, winRates, zone = 'ALL', atlMetagame = [], byZonePrev = null) {
  const bz = byZone?.[zone] || { n: 0, legends: [] };
  const wr = zone === 'ALL' && !winRates?.ALL ? allZones(winRates) : winRates?.[zone]?.legends || [];
  const wrByKey = new Map(wr.map(r => [shortKey(r.name), r]));
  const atlByKey = new Map((atlMetagame || []).map(m => [shortKey(m.legend), m]));
  const varByKey = byZonePrev ? zoneVariation(byZone?.[zone], byZonePrev?.[zone]) : new Map();
  const deltaOf = (name) => varByKey.get(legendKey(name))?.delta ?? varByKey.get(shortKey(name))?.delta ?? null;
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
      delta: deltaOf(l.name),
      winrate: w?.winrate ?? null,
      winGames: w ? (w.w || 0) + (w.l || 0) + (w.d || 0) : null,
      winPlayers: w?.n ?? null,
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

export const SOURCE_LABELS = { rfr: 'Riftbound France', rfrMeta: 'Riftbound France (méta)', ort: 'OpenRift', atl: 'RiftAtlas' };
export const META_STALE_DAYS = 7;

/**
 * Fraîcheur de la méta (lecture de `meta.sourceState`, PLAN-10-SUR-10 L11) :
 * { fetchedAt, ageDays, ok, total, errors: [{ key, name, error, okAt }], stale, warn }.
 * `warn` : plus de 7 jours, ou au moins une source en erreur. Sans lecture : `fetchedAt` = null.
 */
export function metaFreshness(monde, now = Date.now()) {
  const state = monde?.meta?.sourceState || {};
  const keys = Object.keys(state);
  const errors = keys.filter(k => state[k]?.error).map(k => ({ key: k, name: SOURCE_LABELS[k] || k, error: state[k].error, okAt: state[k].okAt || null }));
  const t = monde?.fetchedAt ? Date.parse(monde.fetchedAt) : NaN;
  const fetchedAt = Number.isNaN(t) ? null : t;
  const ageDays = fetchedAt == null ? null : Math.max(0, (now - fetchedAt) / 864e5);
  const stale = ageDays == null || ageDays > META_STALE_DAYS;
  return { fetchedAt, ageDays, ok: keys.length - errors.length, total: keys.length, errors, stale, warn: stale || errors.length > 0 };
}
