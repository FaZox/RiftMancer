// @ts-check
/**
 * Les règles du jeu dans le Codex (archive/maquettes/PLAN-regles-codex.md,
 * maquette A « La recherche d'abord ») : découpage du PDF officiel français en
 * règles numérotées, recherche par mot ou par numéro, chapitre d'une règle,
 * renvois cliquables.
 *
 * Pur : testé sous Node (tests/regles.test.mjs).
 */

const NUM = /^(\d{3}(?:\.[0-9a-z]+)*)\.(?:\s+(.*))?$/;
const MAX_TEXT = 8000;
export const MIN_RULES = 200;

/**
 * pdfLines (electron/pdfText.cjs) → { updatedAt: 'AAAA-MM-JJ' | null, rules:
 * [{ n, t, l }] } ; l : 1 partie, 2 chapitre, 0 règle. Les paragraphes d'une
 * règle sont séparés par « \n ».
 */
export function parseRules(lines) {
  const rules = [];
  let updatedAt = null;
  let prev = null;
  for (const line of lines || []) {
    // la colonne des numéros est à gauche ; un nombre plus à droite appartient au texte
    const m = line.x < 70 ? NUM.exec(line.text) : null;
    if (m) {
      const l = !line.bold ? 0 : line.size >= 18 ? 1 : 2;
      rules.push({ n: m[1], t: (m[2] || '').trim(), l });
    } else if (!rules.length) {
      const d = /mise à jour\s*:\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(line.text);
      if (d) updatedAt = `${d[3]}-${d[2]}-${d[1]}`;
      continue;
    } else {
      const r = rules[rules.length - 1];
      const near = prev && prev.page === line.page ? prev.y - line.y <= line.size * 1.7 : !/[.:!?»]$/.test(r.t);
      r.t = r.t ? `${r.t}${near ? ' ' : '\n'}${line.text}` : line.text;
    }
    prev = line;
  }
  const kept = rules.filter(r => r.t);
  for (const [i, r] of kept.entries()) {
    r.t = r.t.replace(/ +([.,])(?=\s|$)/g, '$1').slice(0, MAX_TEXT);
    // « 424 Étourdissement » suivi de ses 424.x : un titre de section, même sans gras
    if (!r.l && !r.n.includes('.') && r.t.length <= 70 && !/[.:;,]$/.test(r.t) && kept[i + 1]?.n.startsWith(`${r.n}.`)) r.l = 2;
  }
  return { updatedAt, rules: kept };
}

/** Minuscules sans accents, longueur conservée (les positions restent celles du texte). */
export function foldKeep(s) {
  return String(s || '').replace(/[\s\S]/g, (c) => (c.normalize('NFD')[0] || c).toLowerCase()[0] || c).replace(/’/g, "'");
}

/** Index de recherche : le texte plié, le chapitre et la partie de chaque règle. */
export function indexRules(rules) {
  let part = null;
  let chapter = null;
  const items = (rules || []).map((r, i) => {
    if (r.l === 1) { part = i; chapter = null; } else if (r.l === 2) chapter = i;
    return { ...r, i, f: foldKeep(r.t), part, chapter: chapter ?? part };
  });
  return { items, byNumber: new Map(items.map(r => [r.n, r.i])) };
}

const NUMBER_QUERY = /^\s*(\d{3}(?:\.[0-9a-z]+)*)\.?\s*$/i;
export const termsOf = (q) => foldKeep(q).split(/[^a-z0-9'-]+/).filter(t => t.length > 1);

/**
 * Recherche : un numéro (« 424.1 ») donne la règle et ses sous-règles ; sinon
 * tous les mots doivent figurer dans la règle (ou dans le titre de son
 * chapitre pour une partie d'entre eux). Titres d'abord, puis les règles qui
 * commencent par le mot, puis l'ordre du livre.
 */
export function searchRules(index, q, max = 60) {
  const num = NUMBER_QUERY.exec(q || '');
  if (num) {
    const n = num[1].toLowerCase();
    const found = index.items.filter(r => r.n === n || r.n.startsWith(`${n}.`));
    return { total: found.length, list: found.slice(0, max) };
  }
  const terms = termsOf(q);
  if (!terms.length) return { total: 0, list: [] };
  const scored = [];
  for (const r of index.items) {
    const head = r.chapter != null ? index.items[r.chapter].f : '';
    if (!terms.some(t => r.f.includes(t)) || !terms.every(t => r.f.includes(t) || head.includes(t))) continue;
    const score = (r.l && terms.every(t => r.f.includes(t)) ? 0 : terms.some(t => r.f.startsWith(t)) ? 1 : terms.every(t => r.f.includes(t)) ? 2 : 3);
    scored.push([score, r.i, r]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { total: scored.length, list: scored.slice(0, max).map(x => x[2]) };
}

/** Le chapitre qui contient la règle `n` : { head, rules } (titre compris dans head, pas dans rules). */
export function chapterOf(index, n) {
  const r = index.items[index.byNumber.get(n)];
  if (!r) return null;
  const from = r.chapter ?? r.i;
  const head = index.items[from];
  const rules = [];
  for (let i = from + 1; i < index.items.length && !index.items[i].l; i++) rules.push(index.items[i]);
  return { head, rules, part: head.part != null && head.part !== from ? index.items[head.part] : null };
}

/** Profondeur d'une sous-règle : « 424 » 0, « 424.1 » 0, « 424.1.a » 1, « 424.1.a.1 » 2. */
export const depthOf = (n) => Math.max(0, Math.min(3, String(n).split('.').length - 2));

/** Un extrait autour du premier mot trouvé. */
export function excerpt(text, q, size = 170) {
  const flat = String(text).replace(/\n/g, ' ');
  if (flat.length <= size) return flat;
  const f = foldKeep(flat);
  const hits = termsOf(q).map(t => f.indexOf(t)).filter(i => i >= 0);
  let from = Math.max(0, (hits.length ? Math.min(...hits) : 0) - 50);
  if (from) from = flat.indexOf(' ', from) + 1;
  return `${from ? '… ' : ''}${flat.slice(from, from + size).trim()}${from + size < flat.length ? ' …' : ''}`;
}

const REF = /(règles?\s+)(\d{3}(?:\.[0-9a-z]+)*)/gi;

/** Un texte découpé en morceaux : { s, mark } surligné, { s, ref } renvoi vers une règle connue. */
export function segments(text, q, index) {
  const refs = [];
  REF.lastIndex = 0;
  let m;
  while ((m = REF.exec(text))) {
    const n = m[2].toLowerCase();
    if (index?.byNumber.has(n)) refs.push({ a: m.index, b: m.index + m[0].length, ref: n });
  }
  const f = foldKeep(text);
  const marks = [];
  for (const t of termsOf(q)) for (let i = f.indexOf(t); i >= 0; i = f.indexOf(t, i + t.length)) marks.push({ a: i, b: i + t.length, mark: true });
  const out = [];
  let at = 0;
  for (const s of [...refs, ...marks].sort((x, y) => x.a - y.a || y.b - x.b)) {
    if (s.a < at) continue;
    if (s.a > at) out.push({ s: text.slice(at, s.a) });
    out.push({ s: text.slice(s.a, s.b), ref: s.ref, mark: s.mark });
    at = s.b;
  }
  if (at < text.length) out.push({ s: text.slice(at) });
  return out;
}

/** Une règle et ses sous-règles, en texte à coller. */
export function ruleText(index, n) {
  const found = index.items.filter(r => r.n === n || r.n.startsWith(`${n}.`));
  return found.map(r => `${r.n}. ${r.t}`).join('\n');
}

/** La couche de contenu « regles » (electron/content.cjs). */
export function rulesLayer(parsed, url, now = new Date()) {
  return { kind: 'regles', format: 1, createdAt: now.toISOString(), source: { label: 'playriftbound.com', url }, data: { url, updatedAt: parsed.updatedAt, readAt: now.toISOString(), rules: parsed.rules } };
}

/** Le lien « Règles de base » parmi les sections du Rules Hub français (parseRulesHub). */
export function coreRulesLink(sections) {
  const s = (sections || []).find(x => /r[èe]gles de base|core rules/i.test(x.title) && x.links?.length);
  return s?.links.find(l => /\.pdf$/i.test(l.url))?.url || null;
}

const PINS = 'rf_regles_pins';
export function readPins(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage?.getItem(PINS) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; }
}
export function togglePin(n, storage = globalThis.localStorage) {
  const list = readPins(storage);
  const next = list.includes(n) ? list.filter(x => x !== n) : [...list, n].slice(-30);
  try { storage?.setItem(PINS, JSON.stringify(next)); } catch { /* plein */ }
  return next;
}

/**
 * Les cartes qui parlent d'une section : celles dont le texte français contient
 * le début de son titre (« Étourdissement » → « étourd… »). `cards` = cartes du
 * catalogue, `textOf` leur texte affiché. Une seule carte par oracle.
 */
export function relatedCards(cards, title, textOf) {
  const word = foldKeep(title).trim();
  if (word.length < 4 || word.length > 28 || /^\d/.test(word)) return [];
  const stem = word.includes(' ') || word.length <= 7 ? word : word.slice(0, 6);
  const seen = new Map();
  for (const c of cards || []) {
    const k = c.oracle || c.id;
    if (!seen.has(k) && foldKeep(textOf(c) || '').includes(stem)) seen.set(k, c);
  }
  return [...seen.values()];
}

/** Les entrées de la FAQ (rulings.js) qui portent sur l'une de ces cartes. */
export function rulingsOfCards(cards, rulingsData) {
  const ids = new Set((cards || []).map(c => c.id));
  return (rulingsData?.cards || []).filter(e => (e.ids || []).some(id => ids.has(id)));
}
