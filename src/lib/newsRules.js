// @ts-check
/**
 * Classement du fil d'actus (PLAN-actus.md § 5) : module PUR, testé sous Node
 * (tests/newsRules.test.mjs). Aucun accès réseau, DOM ou i18n ici.
 *
 *   - mergeOfficial(fr, en)      fusion FR prioritaire, EN seulement sans slug FR
 *   - classifyItem(raw)          table de règles R1 → R17 → { theme, level, flags } | null
 *   - classifyNews(raw, opts)    fenêtre 60 j, dédoublonnage, tri, ≤ NEWS_MAX
 *   - buildCalendar(sets, rulesVersions, today)
 *   - importantNewItems(prev, next, now)   nouvelles annonces banlist / règles (notifications PC)
 */

export const NEWS_DAYS = 60;
export const NEWS_MAX = 200;

/** Mots-clés de la table, ajustables sans toucher au code (PLAN § 5.2). */
export const NEWS_RULES = {
  videoHosts: ['youtu.be', 'youtube.com'],
  products: ['tirage', 'drawing', 'merch', 'boutique', 'store update'],
  events: ['avant-premiere', 'pre-rift', 'games week', 'convention', 'salon'],
  orgReveals: ['reveals of'],
  orgDupes: ['ban list', 'drawings', 'release date, products and card list'],
  ban: ['ban', 'bannissement'],
  rules: ['regle', 'rules', 'errata', 'faq', 'patch', 'changelog', 'journal des changements'],
  bestof: ['best of', 'top decks', 'all eyes on'],
  rumor: ['listings', 'revealed so far', 'what we know', 'leak', 'rumour', 'rumor'],
  na: [' na ', 'american', 'us '],
};

/** Sans accents, minuscules, espaces normalisés. */
export const normText = (s) => String(s || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

const has = (hay, needle) => normText(hay).includes(needle);

/** Dernier segment non vide d'une URL. */
export const slugOf = (url) => {
  const parts = String(url || '').split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1].split(/[?#]/)[0] : '';
};

const hostOf = (url) => {
  const m = /^https?:\/\/([^/]+)/i.exec(String(url || ''));
  return m ? m[1].toLowerCase() : '';
};

/**
 * Fusion officielle FR / EN : FR d'abord ; un article EN n'est gardé que si son
 * slug (dernier segment d'URL) n'existe pas en FR. → [{ …, lang }]
 */
export function mergeOfficial(fr, en) {
  const frSlugs = new Set((fr || []).map(n => slugOf(n.url)).filter(Boolean));
  const out = (fr || []).map(n => ({ ...n, lang: 'fr' }));
  for (const n of en || []) {
    const s = slugOf(n.url);
    if (s && frSlugs.has(s)) continue;
    out.push({ ...n, lang: 'en' });
  }
  return out;
}

/**
 * raw item { src, lang, date, title, text, url, external, categoryKey, category, tag, cat, img } →
 * { theme, level, flags } ou null (retiré). Règles appliquées dans l'ordre ; la
 * première qui décide gagne.
 */
export function classifyItem(raw) {
  const title = raw?.title || '';
  const url = raw?.url || '';
  const src = raw?.src || '';
  if (raw?.external) {
    const host = hostOf(url);
    if (NEWS_RULES.videoHosts.some(h => host === h || host.endsWith(`.${h}`))) return null; // R1 vidéo
    return null; // R2 autre site externe (TFT…)
  }
  if (NEWS_RULES.products.some(k => has(title, k))) return null; // R3
  if (NEWS_RULES.events.some(k => has(title, k))) return null; // R4
  if (src === 'org' && (raw.tag === 'Card reveals' || NEWS_RULES.orgReveals.some(k => has(title, k)))) return null; // R5
  if (src === 'org' && NEWS_RULES.orgDupes.some(k => has(title, k))) return null; // R6
  if (NEWS_RULES.ban.some(k => has(title, k))) return { theme: 'rules', level: 'main', flags: ['ban'] }; // R7
  if (NEWS_RULES.rules.some(k => has(title, k))) return { theme: 'rules', level: 'main', flags: [] }; // R8
  if (NEWS_RULES.bestof.some(k => has(title, k))) {
    return src === 'rfr' ? { theme: 'fr', level: 'secondary', flags: ['bestof'] } : null; // R9
  }
  if (src === 'org' && NEWS_RULES.rumor.some(k => has(title, k))) {
    const flagged = /^(listings|leak|rumou?r)$/.test(NEWS_RULES.rumor.find(k => has(title, k)) || '');
    return { theme: 'next', level: 'main', flags: flagged ? ['rumor'] : [] }; // R10
  }
  if (src === 'org') return { theme: 'next', level: 'secondary', flags: [] }; // R11
  if (src === 'prb' && (raw.categoryKey === 'organized_play' || url.includes('/news/organizedplay/'))) { // R12
    const na = NEWS_RULES.na.some(k => ` ${normText(title)} `.includes(k));
    return { theme: 'comp', level: na ? 'secondary' : 'main', flags: na ? ['na'] : [] };
  }
  if (src === 'prb' && raw.categoryKey === 'rules_and_releases') return { theme: 'rules', level: 'main', flags: [] }; // R13
  if (src === 'prb') return { theme: 'comp', level: 'secondary', flags: [] }; // R14
  if (src === 'rfr' && String(raw.cat || '').toLowerCase() === 'tournoi') return { theme: 'fr', level: 'main', flags: [] }; // R15
  if (src === 'rfr') return { theme: 'fr', level: 'main', flags: [] }; // R16
  return { theme: null, level: 'secondary', flags: [] }; // R17
}

const dayTs = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? Date.parse(`${iso}T12:00:00Z`) : NaN);

/** Jaccard sur les mots de ≥ 4 lettres, sans accents. */
function titleSim(a, b) {
  const wa = new Set(normText(a).split(' ').filter(w => w.length >= 4));
  const wb = new Set(normText(b).split(' ').filter(w => w.length >= 4));
  if (!wa.size || !wb.size) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter);
}

const SRC_PRIO = { 'prb-fr': 0, 'prb-en': 1, rfr: 2, org: 3 };
const srcRank = (it) => SRC_PRIO[`${it.src}-${it.lang || ''}`] ?? SRC_PRIO[it.src] ?? 9;

/**
 * Applique classifyItem, la fenêtre de `days` jours, le dédoublonnage (§ 5.4),
 * le tri (date décroissante, main avant secondary) ; ≤ NEWS_MAX.
 * today = « YYYY-MM-DD ».
 */
export function classifyNews(rawItems, { today, days = NEWS_DAYS } = /** @type {any} */ ({})) {
  const todayTs = dayTs(today);
  const fromTs = todayTs - days * 864e5;
  const kept = [];
  for (const raw of rawItems || []) {
    const ts = dayTs(raw?.date);
    if (!Number.isFinite(ts) || ts < fromTs || ts > todayTs + 864e5) continue;
    const c = classifyItem(raw);
    if (!c) continue;
    kept.push({
      id: `${raw.src}:${slugOf(raw.url)}`,
      src: raw.src,
      lang: raw.lang || (raw.src === 'rfr' ? 'fr' : 'en'),
      date: raw.date,
      title: String(raw.title || '').slice(0, 300),
      text: String(raw.text || '').slice(0, 400),
      url: raw.url || null,
      external: !!raw.external,
      theme: c.theme,
      level: c.level,
      flags: c.flags,
      srcCat: raw.category || raw.categoryKey || raw.tag || raw.cat || null,
      imgSrc: raw.img || null,
      img: raw.img && String(raw.img).startsWith('data:') ? raw.img : null,
      country: raw.country || null,
    });
  }
  // Dédoublonnage : sources différentes, dates à ≤ 3 j, similarité ≥ 0,6 → on garde la priorité la plus haute
  const sorted = kept.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const out = [];
  for (const it of sorted) {
    const ts = dayTs(it.date);
    const dupe = out.find(o => o.src !== it.src
      && Math.abs(dayTs(o.date) - ts) <= 3 * 864e5
      && titleSim(o.title, it.title) >= 0.6);
    if (dupe) {
      if (srcRank(it) < srcRank(dupe)) {
        out.splice(out.indexOf(dupe), 1, it);
      }
      continue;
    }
    out.push(it);
  }
  return out
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (a.level === 'main' ? -1 : 1) - (b.level === 'main' ? -1 : 1) || a.id.localeCompare(b.id))
    .slice(0, NEWS_MAX);
}

/**
 * Calendrier : sorties (main + supplemental) à venir dans les 180 j (date FR si
 * présente sinon EN) + dernière version des règles (core et tournament) des 60
 * derniers jours. today = « YYYY-MM-DD ».
 */
export function buildCalendar(sets, rulesVersions, today) {
  const out = [];
  const todayTs = dayTs(today);
  for (const s of sets || []) {
    const rel = s.releases || {};
    const fr = rel.FR || rel.EN || rel.SC || null;
    if (!fr) continue;
    const ts = dayTs(fr);
    if (!Number.isFinite(ts)) continue;
    if (ts >= todayTs && ts <= todayTs + 180 * 864e5) {
      out.push({ date: fr, kind: 'release', title: s.name || s.slug, detail: ['EN', 'FR'].filter(l => rel[l]).join(', '), src: 'ort', set: s.slug });
    }
  }
  // Dernière version de chaque document (core, tournament) — l'API répète une version par langue
  const latest = new Map();
  for (const r of rulesVersions || []) {
    const ts = dayTs(r.version);
    if (!Number.isFinite(ts) || ts > todayTs) continue;
    const kind = r.kind === 'tournament' ? 'tournament' : 'core';
    if (!latest.has(kind) || String(r.version) > String(latest.get(kind).version)) latest.set(kind, { ...r, kind });
  }
  for (const r of latest.values()) {
    if (todayTs - dayTs(r.version) > 60 * 864e5) continue;
    out.push({
      date: r.version,
      kind: 'rules',
      rulesKind: r.kind,
      title: r.kind === 'tournament' ? 'Règles de tournoi' : 'Règles de base',
      detail: [r.label, r.documentVersion ? `v${r.documentVersion}` : null].filter(Boolean).join(' · '),
      src: 'ort',
    });
  }
  return out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

/**
 * Nouvelles annonces importantes (notification PC, § 6.10) : items de `next`
 * d'id absent de `prev`, avec flag « ban » ou (theme rules + level main), datés
 * de ≤ 14 j. Couche précédente absente → []. now = ms.
 */
export function importantNewItems(prevItems, nextItems, now = Date.now()) {
  if (!Array.isArray(prevItems) || !Array.isArray(nextItems)) return [];
  const prevIds = new Set(prevItems.map(i => i?.id).filter(Boolean));
  const limit = now - 14 * 864e5;
  return nextItems.filter(i => {
    if (!i || prevIds.has(i.id)) return false;
    if (!(i.flags || []).includes('ban') && !(i.theme === 'rules' && i.level === 'main')) return false;
    const ts = dayTs(i.date);
    return Number.isFinite(ts) && ts >= limit && ts <= now + 864e5;
  });
}
