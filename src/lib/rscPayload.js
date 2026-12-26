// @ts-check
/**
 * Utilitaire RSC (React Server Components) pour riftboundfrance.fr — SPEC-sources-monde.md § 2.1.
 *
 * Les pages de riftboundfrance.fr sont rendues côté serveur (Next.js app-router) :
 * leur contenu structuré est dans le HTML sous forme de
 * `<script>self.__next_f.push([1,"…"])</script>`, parfois doublement échappé.
 *
 * Pur (testé sous Node sur les fixtures de tests/fixtures/monde/) : aucune lecture réseau ici.
 */

const RSC = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;

/**
 * Le texte RSC décodé de la page (concaténation des chunks), ou '' si aucun.
 * Un chunk illisible est ignoré, jamais fatal.
 */
export function rscPayload(html) {
  let out = '';
  for (const m of String(html || '').matchAll(RSC)) {
    try { out += JSON.parse(`"${m[1]}"`); } catch { /* chunk ignoré */ }
  }
  return out;
}

/** L'ancre, ou sa forme doublement échappée (`\"…\"` dans le payload) quand la normale manque. */
function anchorAt(payload, anchor) {
  let i = payload.indexOf(anchor);
  if (i < 0) i = payload.indexOf(anchor.replace(/"/g, '\\"'));
  return i;
}

/**
 * Le tableau/objet JSON qui commence à `anchor` (ex. '"tournaments":['),
 * par comptage de crochets sensible aux chaînes. null si l'ancre manque ou si le JSON est invalide.
 */
export function jsonAfter(payload, anchor) {
  const p = String(payload || '');
  const i = anchorAt(p, anchor);
  if (i < 0) return null;
  const start = i + anchor.length - 1;                 // le « [ » ou « { » final de l'ancre
  const open = p[start], close = open === '[' ? ']' : '}';
  let depth = 0, inStr = false;
  for (let k = start; k < p.length; k++) {
    const c = p[k];
    if (inStr) { if (c === '\\') k++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === open) depth++; else if (c === close && --depth === 0) {
      try { return JSON.parse(p.slice(start, k + 1)); } catch { return null; }
    }
  }
  return null;
}

/**
 * La chaîne JSON qui commence à `key` (ex. '"deckbuilderCode":'), même doublement
 * échappée (`\"…\"` dans le payload). null si la clé manque ou si la chaîne est invalide.
 */
export function strAfter(payload, key) {
  const p = String(payload || '');
  const i = anchorAt(p, key);
  if (i < 0) return null;
  let k = i + key.length;
  while (p[k] === '\\') k++;                            // backslashes d'échappement devant le « " »
  if (p[k] !== '"') return null;
  k++;
  let raw = '';
  while (k < p.length) {
    if (p[k] === '\\') { raw += p[k] + (p[k + 1] || ''); k += 2; continue; }
    if (p[k] === '"') break;
    raw += p[k++];
  }
  try { return JSON.parse(`"${raw}"`); } catch { return null; }
}
