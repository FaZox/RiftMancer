// @ts-check
/**
 * Notifications « nouvelle banlist / règles » (PLAN-actus.md § 6.10).
 * Téléphone : à l’arrivée d’un catalogue (synchro avec le PC) qui contient une annonce
 * jamais vue (notifyFromLayer) ; pas de lecture en arrière-plan.
 * PC : appelée après un refreshWorld réussi sur le PC — bouton « Actualiser »
 * (MondeRefresh) ET contrôle automatique au démarrage (useStartup) — avec les
 * listes d'actus que refreshWorld renvoie (avant / après) : la couche servie
 * par le catalogue n'est pas encore rechargée à ce moment-là.
 * Une notification par annonce (ids gardés, 100 max) ; au-delà de 2, une seule
 * groupée. Clic → Jeux › Actus, onglet « Règles & banlist ».
 * Couche précédente sans `news.items` (premier lancement) → aucune notification.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { t } from './i18n.js';
import { importantNewItems } from './newsRules.js';
import { getPrefs, setPrefs } from './uiPrefs.js';
import { requestOpen } from './navRequest.js';

export const ACTUS_NOTIFIED_KEY = 'rf_actus_notified';
/** Téléphone : ids d'actus déjà reçus (pour repérer les nouveautés d'un catalogue). */
export const ACTUS_SEEN_KEY = 'rf_actus_seen';
const SEEN_MAX = 600;

export const Notify = registerPlugin('RiftboundNotify'); // android/.../NotifyPlugin.java

export function readActusNotified(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage?.getItem(ACTUS_NOTIFIED_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

const openActusRules = () => {
  try { window.focus?.(); } catch { /* ignore */ }
  setPrefs({ actusTab: 'rules' });
  requestOpen({ kind: 'page', id: 'actus' });
};

/** → les items notifiés. `notify(title, body)` remplaçable (tests). */
export function notifyNewActus(prevItems, nextItems, { storage = globalThis.localStorage, notify, now = Date.now() } = /** @type {any} */ ({})) {
  if (!Array.isArray(prevItems) || !Array.isArray(nextItems)) return [];
  const done = readActusNotified(storage);
  const todo = importantNewItems(prevItems, nextItems, now).filter(i => !done.includes(i.id));
  if (!todo.length) return [];
  try { storage?.setItem(ACTUS_NOTIFIED_KEY, JSON.stringify([...done, ...todo.map(i => i.id)].slice(-100))); } catch { /* ignore */ }
  const fire = notify || ((title, body) => {
    if (Capacitor.isNativePlatform()) {
      Notify.show({ title, body }).catch(() => {}); // permission refusée : rien
      return;
    }
    try {
      const n = new window.Notification(title, { body });
      n.onclick = openActusRules;
    } catch { /* Notification indisponible */ }
  });
  if (todo.length > 2) fire(t('meta.nouvelles_annonces_banlist_regles', { n: todo.length }), todo[0].title);
  else for (const i of todo) fire((i.flags || []).includes('ban') ? t('meta.nouvelle_banlist') : t('meta.regles_mises_a_jour'), i.title);
  return todo;
}

/** Après refreshWorld (résultat `r`) : notifie si le réglage est actif (défaut : oui). */
export function notifyAfterRefresh(r) {
  if (!r?.ok || r.cached || getPrefs().actusNotify === false) return [];
  return notifyNewActus(r.prevNewsItems, r.newsItems);
}

/**
 * Téléphone : actus du catalogue reçu. Le premier passage mémorise sans notifier.
 * @returns les items notifiés
 */
export function notifyFromLayer(items, { storage = globalThis.localStorage, notify, now = Date.now() } = /** @type {any} */ ({})) {
  if (!Array.isArray(items) || !items.length) return [];
  let seen = null;
  try { const v = JSON.parse(storage?.getItem(ACTUS_SEEN_KEY) || 'null'); if (Array.isArray(v)) seen = v; } catch { /* illisible */ }
  const all = [...new Set([...(seen || []), ...items.map(i => i?.id).filter(Boolean)])];
  try { storage?.setItem(ACTUS_SEEN_KEY, JSON.stringify(all.slice(-SEEN_MAX))); } catch { /* ignore */ }
  if (!seen || getPrefs().actusNotify === false) return [];
  return notifyNewActus(seen.map(id => ({ id })), items, { storage, notify, now });
}

/** Téléphone : toucher la notification ouvre Actus › Règles & banlist. → fonction d'arrêt. */
export function watchNotificationTaps() {
  if (!Capacitor.isNativePlatform()) return () => {};
  const handle = Notify.addListener('open', openActusRules);
  return () => { Promise.resolve(handle).then(h => h?.remove()).catch(() => {}); };
}
