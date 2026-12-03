/**
 * Codex (PLAN-jeux-pages.md § 3) : 100 % local — les mots-clés extraits des
 * textes des vraies cartes du catalogue (variantes ignorées : une seule carte
 * par oracle), et les rulings de la FAQ (rulings.js / rulingsFr.js) pour
 * l'arbitrage express entre deux cartes.
 *
 * Pur : testé sous Node (tests/codex.test.mjs).
 */

/** « [Shield] » / « [Spell Speed 2] (…rappel…) » dans un texte de carte (les mots-clés peuvent contenir des espaces). */
const KW_RE = /\[([A-Z][A-Za-z'’-]+(?: [A-Z][A-Za-z'’-]+)*)(?: \d+)?\](?:\s*\(([^)]+)\))?/g;

const SKIP = new Set(['Tap']);

/** « abc def » → « abcdef » (comparaison insensible). */
export function foldText(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
}

/**
 * Les mots-clés du catalogue : [{ k, n, rem, cards }] triés par nombre de
 * cartes décroissant. `cards` = cardData des cartes concernées (max 6,
 * une par oracle — les variantes n'apparaissent pas deux fois).
 */
export function extractKeywords(cards, { min = 4, max = 24 } = {}) {
  const byOracle = new Map();
  for (const c of cards || []) {
    if (!c?.text) continue;
    const k = c.oracle || c.id;
    if (!byOracle.has(k)) byOracle.set(k, c);
  }
  const m = new Map();
  for (const c of byOracle.values()) {
    KW_RE.lastIndex = 0;
    let x;
    while ((x = KW_RE.exec(c.text))) {
      const k = x[1];
      if (SKIP.has(k)) continue;
      const o = m.get(k) || { k, n: 0, rem: null, cards: [] };
      o.n++;
      if (!o.rem && x[2]) o.rem = x[2];
      if (o.cards.length < 6 && !o.cards.includes(c)) o.cards.push(c);
      m.set(k, o);
    }
  }
  return [...m.values()].filter(o => o.n >= min).sort((a, b) => b.n - a.n).slice(0, max);
}

/** Recherche plein texte dans les mots-clés (fold). */
export function searchKeywords(kws, q) {
  const f = foldText(q);
  if (!f) return kws || [];
  return (kws || []).filter(k => foldText(k.k).includes(f) || (k.cards || []).some(c => foldText(c.nameEn || c.name).includes(f) || foldText(c.name).includes(f)));
}

/** Tous les ids d'une carte et de ses impressions (même oracle). */
export function idsOfCard(card, catalog = []) {
  const s = new Set(card ? [card.id] : []);
  if (card?.oracle) for (const c of catalog) if (c.oracle === card.oracle) s.add(c.id);
  return s;
}

/**
 * Arbitrage express : les entrées de la FAQ qui citent l'une ou l'autre carte
 * (ou une de leurs impressions), avec leurs rulings.
 */
export function rulingsForPair(cardA, cardB, rulingsData, catalog = []) {
  const A = idsOfCard(cardA, catalog);
  const B = idsOfCard(cardB, catalog);
  if (!cardA && !cardB) return [];
  const out = [];
  for (const e of rulingsData?.cards || []) {
    if ((e.ids || []).some(id => A.has(id) || B.has(id))) out.push(e);
  }
  return out;
}

/** Recherche plein texte dans toutes les questions des rulings → [{ card, id, question, html }]. */
export function searchRulings(rulingsData, q) {
  const f = foldText(q);
  if (!f) return [];
  const out = [];
  for (const e of rulingsData?.cards || []) {
    for (const r of e.rulings || []) {
      const hay = foldText(r.question) + foldText(String(r.html || '').replace(/<[^>]*>/g, ' '));
      if (hay.includes(f)) out.push({ card: e.name, id: r.id, question: r.question, html: r.html });
    }
  }
  return out.slice(0, 30);
}
