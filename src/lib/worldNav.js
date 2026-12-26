// @ts-check
/**
 * « Voir dans Tournois › » (carte grand tournoi d'Actus, PLAN-actus.md § 6.4) :
 * demande d'ouverture de Méta › Monde › Tournois sur un tournoi précis.
 * La page Méta (PC) / l'onglet Méta (téléphone) passe sur « Monde », la coquille
 * sur « Tournois », et MondeTournois sélectionne l'événement — à l'ouverture, ou
 * tout de suite si la page est déjà affichée.
 *
 * Séparé de navRequest.js : la navigation vers la page (une autre demande) ne
 * doit pas effacer celle-ci.
 */
let pending = null;
const subs = new Set();

/** Demande l'ouverture du tournoi `eventId` (id d'événement fusionné, ex. « rfr:… »). */
export function requestWorldEvent(eventId) {
  pending = eventId || null;
  if (pending) for (const fn of subs) fn(pending);
}

/** La demande en attente, laissée en place. */
export const peekWorldEvent = () => pending;

/** La demande en attente, retirée. */
export function takeWorldEvent() {
  const id = pending;
  pending = null;
  return id;
}

export function onWorldEvent(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
