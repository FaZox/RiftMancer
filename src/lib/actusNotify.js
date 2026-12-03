/**
 * Notifications PC « nouvelle banlist / règles » (PLAN-actus.md § 6.10).
 * Appelée après un refreshWorld réussi sur le PC — bouton « Actualiser »
 * (MondeRefresh) ET contrôle automatique au démarrage (useStartup) — avec les
 * listes d'actus que refreshWorld renvoie (avant / après) : la couche servie
 * par le catalogue n'est pas encore rechargée à ce moment-là.
 * Une notification par annonce (ids gardés, 100 max) ; au-delà de 2, une seule
 * groupée. Clic → Jeux › Actus, onglet « Règles & banlist ».
 * Couche précédente sans `news.items` (premier lancement) → aucune notification.
 */
import { tx } from './i18n.js';
import { importantNewItems } from './newsRules.js';
import { getPrefs, setPrefs } from './uiPrefs.js';
import { requestOpen } from './navRequest.js';

export const ACTUS_NOTIFIED_KEY = 'rf_actus_notified';

export function readActusNotified(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage?.getItem(ACTUS_NOTIFIED_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

const openActusRules = () => {
  try { window.focus?.(); } catch { /* ignore */ }
  setPrefs({ actusTab: 'rules' });
  requestOpen({ kind: 'page', id: 'actus' });
};

/** → les items notifiés. `notify(title, body)` remplaçable (tests). */
export function notifyNewActus(prevItems, nextItems, { storage = globalThis.localStorage, notify, now = Date.now() } = {}) {
  if (!Array.isArray(prevItems) || !Array.isArray(nextItems)) return [];
  const done = readActusNotified(storage);
  const todo = importantNewItems(prevItems, nextItems, now).filter(i => !done.includes(i.id));
  if (!todo.length) return [];
  try { storage?.setItem(ACTUS_NOTIFIED_KEY, JSON.stringify([...done, ...todo.map(i => i.id)].slice(-100))); } catch { /* ignore */ }
  const fire = notify || ((title, body) => {
    try {
      const n = new window.Notification(title, { body });
      n.onclick = openActusRules;
    } catch { /* Notification indisponible */ }
  });
  if (todo.length > 2) fire(tx('{n} nouvelles annonces : banlist / règles', { n: todo.length }), todo[0].title);
  else for (const i of todo) fire((i.flags || []).includes('ban') ? tx('Nouvelle banlist') : tx('Règles mises à jour'), i.title);
  return todo;
}

/** Après refreshWorld (résultat `r`) : notifie si le réglage est actif (défaut : oui). */
export function notifyAfterRefresh(r) {
  if (!r?.ok || r.cached || getPrefs().actusNotify === false) return [];
  return notifyNewActus(r.prevNewsItems, r.newsItems);
}
