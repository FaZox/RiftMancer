import { registerPlugin } from '@capacitor/core';
import { handleSalleRequest } from './salleHost.js';

/**
 * Pont entre le plugin natif RiftboundHost (android/.../HostPlugin.java) et la
 * logique pure de salleHost.js. Prototype : n'est pas encore branché sur
 * l'interface (TournoiTab, canHost reste à false).
 */
const Host = registerPlugin('RiftboundHost');

let salle = null;
let listener = null;

/** Démarre le serveur HTTP du téléphone. Retourne { host, port }. */
export async function startPhoneHost({ port = 47322 } = {}) {
  if (!listener) {
    listener = await Host.addListener('request', async (ev) => {
      let body = null;
      try { body = ev.body ? JSON.parse(ev.body) : null; } catch { body = null; }
      const out = handleSalleRequest(salle, { method: ev.method, path: ev.path, query: ev.query, body });
      salle = out.state;
      await Host.respond({ id: ev.id, status: out.status, body: JSON.stringify(out.body) });
    });
  }
  return Host.start({ port });
}

export async function stopPhoneHost() {
  await Host.stop();
}

/** Salle courante (pour l'écran de l'hôte). */
export function currentPhoneSalle() {
  return salle;
}

/** Ouvre une salle locale comme hôte (même effet que /api/salle/creer). */
export function setPhoneSalle(next) {
  salle = next;
}
