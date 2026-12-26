// @ts-check
/**
 * La Bourse du Cercle (archive/maquettes/PLAN-bourse-cercle.md) : qui, dans le
 * Cercle, peut me prêter les cartes qui manquent à un deck — d'après les doubles
 * des sceaux reçus — et les emprunts qu'on en note (`loans` avec dir: 'in').
 *
 * Pur : testé sous Node (tests/bourse.test.mjs).
 */
import { t, locale } from './i18n.js';

export const isBorrow = (loan) => loan?.dir === 'in';

const sum = (items) => items.reduce((n, i) => n + i.quantity, 0);

/** Nombre de cartes d'un prêt, dans un sens ou l'autre. */
export const loanSize = (l) => (isBorrow(l) ? sum(l.items || []) : l.cardIds?.length || 0);

/** Ids des prêts dont le dernier exemplaire est parti, ou dont un premier revient. */
export function movedLoans(before, after) {
  const ids = (list) => new Set(list.map(c => c.loanId).filter(Boolean));
  const a = ids(before); const b = ids(after);
  return [...a].filter(id => !b.has(id)).concat([...b].filter(id => !a.has(id)));
}

/**
 * Prêts à fermer (plus aucun exemplaire) ou à rouvrir (exemplaires revenus après une
 * fermeture automatique). À n'appeler qu'après un geste local : un chargement ou une
 * synchro incomplète ne doit fermer aucun prêt.
 */
export function loanFollowUps(byId, copies, ids, now = Date.now()) {
  const out = [];
  for (const id of new Set(ids)) {
    const loan = byId.get(id);
    if (!loan || isBorrow(loan)) continue;
    const held = copies.some(c => c.loanId === id);
    if (!held && !loan.returnedAt) out.push({ ...loan, returnedAt: now, closedBy: 'empty' });
    else if (held && loan.returnedAt && loan.closedBy === 'empty') out.push({ ...loan, returnedAt: null, closedBy: null });
  }
  return out;
}

/** Les emprunts en cours pour un deck → Map<clé de carte, quantité>. */
export function borrowedFor(loans, deckId, keyOf) {
  const m = new Map();
  for (const l of loans || []) {
    if (!isBorrow(l) || l.deleted || l.returnedAt || l.deckId !== deckId) continue;
    for (const i of l.items || []) {
      const k = keyOf(i.cardId);
      if (k) m.set(k, (m.get(k) || 0) + i.quantity);
    }
  }
  return m;
}

/**
 * Pour chaque carte manquante, les membres qui l'ont en double.
 * missing : [{ cardId, quantity }] ; sceaux : [{ id, name, exportedAt, doubles }]
 * keyOf : cardId → clé de la carte (toutes impressions) ; borrowed : borrowedFor().
 * → [{ key, cardId, need, lenders: [{ sealId, name, at, have, items }] }]
 * Les membres qui couvrent le plus de cartes viennent d'abord, puis le sceau le plus récent.
 */
export function lendersFor(missing, sceaux, { keyOf = (id) => id, borrowed = new Map(), selfId = null } = {}) {
  const rows = [];
  const byKey = new Map();
  for (const m of missing || []) {
    const key = keyOf(m.cardId);
    if (!key) continue;
    const need = m.quantity - (borrowed.get(key) || 0);
    if (need <= 0 || byKey.has(key)) continue;
    const row = { key, cardId: m.cardId, need, lenders: [] };
    byKey.set(key, row);
    rows.push(row);
  }
  const cover = new Map(); // sceau → nombre d'exemplaires utiles
  for (const s of sceaux || []) {
    if (!s?.id || s.id === selfId) continue;
    const found = new Map();
    for (const d of s.doubles || []) {
      const key = keyOf(d.cardId);
      if (!byKey.has(key)) continue;
      const f = found.get(key) || [];
      f.push({ cardId: d.cardId, quantity: d.quantity });
      found.set(key, f);
    }
    for (const [key, items] of found) {
      const row = byKey.get(key);
      // l'impression demandée d'abord
      items.sort((a, b) => (a.cardId === row.cardId ? 0 : 1) - (b.cardId === row.cardId ? 0 : 1));
      const have = sum(items);
      row.lenders.push({ sealId: s.id, name: s.name || t('valeur.ami'), at: s.exportedAt || null, have, items });
      cover.set(s.id, (cover.get(s.id) || 0) + Math.min(have, row.need));
    }
  }
  for (const r of rows) {
    r.lenders.sort((a, b) => cover.get(b.sealId) - cover.get(a.sealId) || (b.at || 0) - (a.at || 0) || a.name.localeCompare(b.name, 'fr'));
  }
  // les cartes introuvables en dernier
  return rows.sort((a, b) => (a.lenders.length ? 0 : 1) - (b.lenders.length ? 0 : 1));
}

/** Choix précochés : { clé: { sceau: quantité } }. */
export function autoPicks(rows) {
  const picks = {};
  for (const r of rows) {
    let left = r.need;
    picks[r.key] = {};
    for (const l of r.lenders) {
      const q = Math.min(left, l.have);
      if (q > 0) picks[r.key][l.sealId] = q;
      left -= q;
    }
  }
  return picks;
}

/** Coche / décoche un membre pour une carte ; carte déjà couverte : la quantité passe chez lui. */
export function togglePick(row, picks, sealId) {
  const cur = { ...(picks[row.key] || {}) };
  if (cur[sealId]) delete cur[sealId];
  else {
    const lender = row.lenders.find(l => l.sealId === sealId);
    if (!lender) return picks;
    const q = Math.min(lender.have, row.need);
    cur[sealId] = q;
    let over = Object.values(cur).reduce((n, v) => n + v, 0) - row.need;
    for (const id of Object.keys(cur).reverse()) {
      if (over <= 0) break;
      if (id === sealId) continue;
      const cut = Math.min(over, cur[id]);
      cur[id] -= cut;
      over -= cut;
      if (!cur[id]) delete cur[id];
    }
  }
  return { ...picks, [row.key]: cur };
}

/** Les choix regroupés par prêteur → [{ sealId, name, items, total }], le plus chargé d'abord. */
export function pickedByLender(rows, picks) {
  const by = new Map();
  for (const r of rows) {
    for (const l of r.lenders) {
      let left = picks[r.key]?.[l.sealId] || 0;
      if (!left) continue;
      const g = by.get(l.sealId) || { sealId: l.sealId, name: l.name, items: [], total: 0 };
      for (const i of l.items) {
        const q = Math.min(left, i.quantity);
        if (q > 0) { g.items.push({ cardId: i.cardId, quantity: q }); g.total += q; left -= q; }
      }
      by.set(l.sealId, g);
    }
  }
  return [...by.values()].sort((a, b) => b.total - a.total);
}

const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

/** Jour de la soirée proposé : la prochaine soirée mémorisée si elle n'est pas passée, sinon aujourd'hui. */
export function defaultSoiree(nextEvent, now = Date.now()) {
  const ev = nextEvent?.dateIso ? Date.parse(nextEvent.dateIso) : NaN;
  const today = isoDay(now);
  return Number.isFinite(ev) && isoDay(ev) >= today ? isoDay(ev) : today;
}

/** « à rendre » : le lendemain de la soirée (AAAA-MM-JJ), à 11 h. */
export function dueAfter(day) {
  const [y, m, d] = String(day || '').split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d + 1, 11, 0, 0, 0).getTime() : null;
}

export const dayLabel = (ts) => new Date(ts).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });

/** « 2× Defy, 1× Gust » */
export function itemsText(items, nameOf) {
  const by = new Map();
  for (const i of items || []) by.set(nameOf(i.cardId), (by.get(nameOf(i.cardId)) || 0) + i.quantity);
  return [...by].map(([name, q]) => `${q}× ${name}`).join(', ');
}

/** Le texte à coller dans Discord ou un SMS (l'app n'envoie rien). */
export function loanMessage(group, nameOf, day) {
  const [y, m, d] = String(day || '').split('-').map(Number);
  const when = y ? new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  return t('valeur.salut_tu_pourrais_m_apporter', { name: group.name, when, cards: itemsText(group.items, nameOf) });
}

/** L'emprunt à enregistrer. */
export function borrowRecord({ personId, deckId, items, day, now = Date.now() }) {
  return { personId, dir: 'in', deckId: deckId || null, startedAt: now, dueAt: dueAfter(day), returnedAt: null, items, cardIds: [] };
}

/** Petit identifiant entier stable d'un emprunt (notification Android). */
export function reminderId(id) {
  let h = 0;
  for (const ch of String(id)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  return h & 0x7fffffff;
}

/** Les rappels à programmer : un par emprunt en cours dont l'échéance est à venir. */
export function loanReminders(loans, { personName, nameOf, deckName = (...args) => '', now = Date.now() }) {
  return (loans || [])
    .filter(l => isBorrow(l) && !l.deleted && !l.returnedAt && l.dueAt > now && l.items?.length)
    .map(l => {
      const n = sum(l.items);
      const deck = deckName(l.deckId);
      return {
        id: reminderId(l.id),
        at: l.dueAt,
        title: n > 1 ? t('valeur.a_rendre_a_cartes', { name: personName(l.personId), n }) : t('valeur.a_rendre_a_1_carte', { name: personName(l.personId) }),
        body: `${itemsText(l.items, nameOf)}${deck ? ` (${deck})` : ''}`,
      };
    });
}
