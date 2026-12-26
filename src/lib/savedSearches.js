// @ts-check
import { parseQuery } from './cardQuery.js';

/**
 * Recherches favorites de l'onglet Cartes : texte, possession, tri, regroupement.
 * Stockées dans le localStorage de l'installation (donc séparées entre profils/données de test) ;
 * aucune écriture ailleurs, aucun partage.
 */
export const SAVED_KEY = 'rm.cards.saved.v1';
const MAX = 30;

export function readSaved(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage.getItem(SAVED_KEY) || '[]');
    return Array.isArray(list) ? list.filter(s => s && s.id && s.name) : [];
  } catch { return []; }
}
function write(list, storage) {
  try { storage.setItem(SAVED_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/** Enregistre la vue courante sous un nom. Même nom (sans casse) : la recherche est remplacée. */
export function saveSearch(view, name, storage = globalThis.localStorage, now = Date.now()) {
  const label = String(name || '').trim().slice(0, 60);
  if (!label) return null;
  const entry = { id: `s${now.toString(36)}`, name: label, query: view.query || '', ownership: view.ownership || 'all',
    sort: view.sort || 'collector', grouped: view.grouped !== false, at: now };
  const rest = readSaved(storage).filter(s => s.name.toLowerCase() !== label.toLowerCase());
  return write([entry, ...rest].slice(0, MAX), storage) ? entry : null;
}
export function renameSearch(id, name, storage = globalThis.localStorage) {
  const label = String(name || '').trim().slice(0, 60);
  const list = readSaved(storage);
  if (!label || list.some(s => s.id !== id && s.name.toLowerCase() === label.toLowerCase())) return false;
  return write(list.map(s => (s.id === id ? { ...s, name: label } : s)), storage);
}
export function deleteSearch(id, storage = globalThis.localStorage) {
  return write(readSaved(storage).filter(s => s.id !== id), storage);
}
/** Patch de vue à appliquer (jamais le défilement ni la taille). */
export const viewPatch = s => ({ query: s.query, ownership: s.ownership, sort: s.sort, grouped: s.grouped, scroll: 0 });

/** Codes d'extension cités par la recherche et absents du catalogue (extension retirée ou renommée). */
export function missingSets(search, knownCodes) {
  const known = new Set([...knownCodes].map(c => String(c).toLowerCase()));
  return parseQuery(search.query).tokens
    .filter(t => t.type === 'term' && t.key === 's' && !t.neg)
    .flatMap(t => t.values).filter(v => !known.has(String(v).toLowerCase()));
}
