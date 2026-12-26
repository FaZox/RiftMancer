// @ts-check
import { civilDate, validDate } from './eventDate.js';
export { civilDate };
/** Présentation d'un nom de deck : n'altère jamais le nom enregistré (imports et exports gardent l'original). */
const DATE_END = /\s*\((\d{4})-(\d{2})-(\d{2})\)$/;

const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** → { title, subtitle, dateOnly, fullName }. Au moindre doute, le nom reste entier. */
export function presentDeckTitle({ name, legendLabel = '', sourceLabel = '', dateIso = '' } = /** @type {any} */ ({}), aliases = []) {
  const fullName = String(name ?? '').trim();
  const day = String(dateIso).slice(0, 10);
  const explicit = civilDate(day) ? day : null;
  if (!fullName) return { title: legendLabel, subtitle: sourceLabel, dateOnly: explicit, fullName };
  if (sourceLabel || explicit) return { title: fullName, subtitle: sourceLabel, dateOnly: explicit, fullName };
  const whole = { title: fullName, subtitle: '', dateOnly: null, fullName };
  const date = DATE_END.exec(fullName);
  if (!date || !validDate(+date[1], +date[2], +date[3])) return whole;
  const head = fullName.slice(0, date.index);
  const cut = head.indexOf(' · ');
  if (cut < 0) return whole;
  const prefix = head.slice(0, cut).trim();
  const known = [legendLabel, ...aliases].filter(Boolean).flatMap(l => [fold(l), fold(l.split(/\s[,–—-]\s|,\s/)[0])]);
  if (!known.includes(fold(prefix))) return whole;
  return { title: prefix.split(', ')[0], subtitle: head.slice(cut + 3).trim(), dateOnly: `${date[1]}-${date[2]}-${date[3]}`, fullName };
}

/** Numéro d'affichage des listes homonymes, stable selon les ID. → Map<id, n> */
export function sameNameNumbers(decks) {
  const groups = new Map();
  for (const deck of decks) {
    const key = fold(deck.name);
    groups.set(key, [...(groups.get(key) ?? []), deck.id]);
  }
  const out = new Map();
  for (const ids of groups.values()) {
    if (ids.length > 1) [...ids].sort((a, b) => String(a).localeCompare(String(b))).forEach((id, i) => out.set(id, i + 1));
  }
  return out;
}
