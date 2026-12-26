// @ts-check
/**
 * Blocs secondaires du QG que le joueur peut masquer et réordonner (les accès essentiels :
 * deck, soirée, préparation, compteur, restent fixes). Réglage local par style de jeu.
 */
export const QG_BLOCKS = {
  amis: ['discovery', 'mycards', 'history', 'rival'],
  compet: ['legends', 'matchups', 'form'],
};
export const QG_LAYOUT_KEY = 'rm.qg.layout.v1';

export function readQgLayout(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage.getItem(QG_LAYOUT_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** Ids visibles dans l'ordre choisi ; un id inconnu est ignoré, un id nouveau garde sa place par défaut. */
export function qgBlocks(style, layout = {}) {
  const base = QG_BLOCKS[style] || [];
  const mine = layout[style] || {};
  const order = [...(mine.order || []).filter(id => base.includes(id)), ...base.filter(id => !(mine.order || []).includes(id))];
  const hidden = new Set(mine.hidden || []);
  return { order, hidden, visible: order.filter(id => !hidden.has(id)),
    custom: order.some((id, i) => id !== base[i]) || hidden.size > 0 };
}

function save(layout, storage) { try { storage.setItem(QG_LAYOUT_KEY, JSON.stringify(layout)); } catch { /* ignore */ } return layout; }
const entry = (layout, style) => ({ order: [], hidden: [], ...(layout[style] || {}) });

export function toggleQgBlock(layout, style, id, storage = globalThis.localStorage) {
  const e = entry(layout, style);
  const hidden = e.hidden.includes(id) ? e.hidden.filter(x => x !== id) : [...e.hidden, id];
  return save({ ...layout, [style]: { ...e, order: qgBlocks(style, layout).order, hidden } }, storage);
}
export function moveQgBlock(layout, style, id, delta, storage = globalThis.localStorage) {
  const order = [...qgBlocks(style, layout).order];
  const i = order.indexOf(id), j = i + delta;
  if (i < 0 || j < 0 || j >= order.length) return layout;
  [order[i], order[j]] = [order[j], order[i]];
  return save({ ...layout, [style]: { ...entry(layout, style), order } }, storage);
}
export function resetQgLayout(layout, style, storage = globalThis.localStorage) {
  const { [style]: _gone, ...rest } = layout;
  return save(rest, storage);
}
