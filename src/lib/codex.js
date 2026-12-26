// @ts-check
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

/** Le texte saisi (déjà passé par foldText) correspond-il à un des noms de la carte, français compris ? */
export function nameMatches(card, folded, nameFr) {
  return [card.nameEn, card.name, nameFr || card.nameFr].some(name => foldText(name).includes(folded));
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

/** Rappels lus dans une autre langue : Map('DEFLECT' → 'Les adversaires doivent payer…'). */
export function keywordReminders(cards, textOf) {
  const out = new Map();
  for (const c of cards || []) for (const x of (textOf(c) || '').matchAll(KW_RE)) {
    const k = x[1].toUpperCase();
    if (x[2] && !SKIP.has(x[1]) && !out.has(k)) out.set(k, x[2]);
  }
  return out;
}

/**
 * Définition d'un mot-clé dans les règles officielles françaises lues par l'appli
 * (couche `regles`, [{ n, t, l }]), retrouvée par le titre de sa règle : les numéros
 * peuvent changer d'une révision à l'autre ; le glossaire « Mots-clés » passe avant les autres chapitres. `rank` : quel titre, s'il y en a plusieurs. '' si absente.
 */
export function officialKeywordText(rules, title, rank = 0) {
  const heads = (rules || []).filter(r => r.l === 2);
  const glossary = heads.slice(heads.findIndex(r => r.t === 'Mots-clés') + 1);
  const head = glossary.filter(r => r.t === title)[rank] || heads.find(r => r.t === title);
  if (!head) return '';
  const sub = rules.filter(r => r.n.startsWith(`${head.n}.`));
  const short = sub.find(r => /(version condensée|abréviation) de/.test(r.t) && !/n'est pas la version/.test(r.t));
  // « … est la version condensée de : » → la définition est la sous-règle suivante
  const rule = short && /:\s*$/.test(short.t) ? sub.find(r => r.n === `${short.n}.1`) : short || sub[0];
  if (!rule) return '';
  const text = rule.t.replace(/^[\s\S]*?(?:version condensée|abréviation) de\s*:?\s*/, '').replace(/^Sur les cartes\s*:\s*/, '')
    .replace(/\s*Voir règle [\s\S]*$/, '').replace(/\[M\]/g, ':rb_might:').replace(/\[A\]/g, ':rb_rune_rainbow:').trim();
  return (/^«[^«»]*»\.?$/.test(text) ? text.replace(/^«\s*|\s*»\.?$/g, '') : text).trim();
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
      if (hay.includes(f)) out.push({ card: e.name, id: r.id, question: r.question, html: r.html, url: r.url || e.url || null });
    }
  }
  return out.slice(0, 30);
}
