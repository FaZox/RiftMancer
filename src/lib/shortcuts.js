// @ts-check
import { t } from './i18n.js';
/**
 * PC keyboard shortcuts (lot 6 i), shown with « ? ». Pure: keyToAction is
 * tested in tests/globalSearch.test.mjs.
 */
export const PAGE_KEYS = ['collection', 'value', 'decks', 'matches', 'scan', 'boxes', 'loans', 'trades', 'cards'];
const PAGE_LABEL = { cards: t('nav.cartes'), collection: t('nav.collection'), value: t('nav.valeur'), decks: t('nav.decks'), matches: t('nav.matchs'), scan: t('nav.scanner'), boxes: t('nav.boites'), loans: t('nav.prets'), trades: t('nav.echanges_et_amis') };

export const SHORTCUTS = [
  { keys: t('nav.ctrl_k'), label: t('nav.rechercher_cartes_decks_boites_personnes') },
  { keys: t('nav.ctrl_n'), label: t('nav.ajout_rapide_d_une_carte_a') },
  { keys: t('nav.ctrl_j'), label: t('nav.changer_d_univers_collection_jeux') },
  { keys: t('nav.ctrl_f'), label: t('nav.page_cartes_chercher_dans_le_catalogue') },
  ...PAGE_KEYS.map((p, i) => ({ keys: t('nav.ctrl', { v0: i + 1 }), label: PAGE_LABEL[p] })),
  { keys: t('nav.ctrl_2'), label: t('nav.reglages') },
  { keys: '?', label: t('nav.cette_liste') },
  { keys: t('nav.echap'), label: t('nav.fermer_une_fenetre') },
];

/** What a key press does: { search } | { add } | { universe } | { page } | { help } | null. Never while typing. */
export function keyToAction(e, typing = false) {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.altKey && (e.key === 'k' || e.key === 'K')) return { search: true };
  if (mod && !e.altKey && (e.key === 'n' || e.key === 'N')) return { add: true };
  if (mod && !e.altKey && !typing && (e.key === 'j' || e.key === 'J')) return { universe: true };
  if (mod && e.key === ',') return { page: 'settings' };
  if (mod && /^[1-9]$/.test(e.key)) return { page: PAGE_KEYS[Number(e.key) - 1] };
  if (!mod && !typing && e.key === '?') return { help: true };
  return null;
}

/** Is the user typing in a field (then « ? » is a character)? */
export const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
