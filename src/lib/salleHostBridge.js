// @ts-check
import { registerPlugin } from '@capacitor/core';

/**
 * Pont vers le plugin natif RiftboundHost (android/.../HostPlugin.java) : démarre et
 * arrête le serveur de salle du téléphone. Les routes /api/salle/* sont traitées en Java
 * (SalleHost.java), donc le serveur répond aussi écran éteint.
 */
const Host = registerPlugin('RiftboundHost');

let info = null; // { host, port } une fois le serveur démarré

/** Démarre le serveur HTTP du téléphone. Retourne { host, port }. */
export async function startPhoneHost({ port = 47322 } = {}) {
  info = await Host.start({ port });
  return info;
}

/** Arrête le serveur et le service de premier plan. La salle est effacée. */
export async function stopPhoneHost() {
  await Host.stop();
  info = null;
}

/** Adresse locale du serveur du téléphone (boucle locale), ou null si arrêté. */
export function phoneHostBase() {
  return info ? `http://127.0.0.1:${info.port}` : null;
}
