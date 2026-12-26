// @ts-check
/**
 * « Discord » sur la planche de deck :
 *   - Android : Discord s'ouvre avec l'image jointe (SharePlugin.java), sinon le menu de partage ;
 *   - PC / navigateur : l'image est copiée, puis Discord s'ouvre ; il reste à coller (Ctrl+V).
 * L'utilisateur choisit le salon et envoie lui-même.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { blobToBase64 } from './saveText.js';

/** Limite d'envoi d'un compte Discord gratuit. */
export const DISCORD_MAX_BYTES = 10 * 1024 * 1024;

const Share = registerPlugin('RiftboundShare');

const defaults = () => ({
  native: Capacitor.isNativePlatform(),
  send: async (name, blob) => Share.discord({ name, data: await blobToBase64(blob) }),
  copy: (blob) => navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]),
  open: async () => {
    const desktop = globalThis.window?.riftboundDesktop;
    if (desktop?.openDiscord) await desktop.openDiscord();
    else globalThis.window?.open('https://discord.com/app', '_blank', 'noopener');
  },
});

/**
 * @param render (largeur) → Promise<Blob PNG>
 * @returns {Promise<'sent'|'chooser'|'copied'>} envoyé à Discord, menu de partage, ou copié
 */
export async function shareBoardToDiscord(name, render, deps = defaults()) {
  let blob = await render(2000);
  if (blob.size > DISCORD_MAX_BYTES) blob = await render(1500);
  if (deps.native) return (await deps.send(name, blob))?.discord ? 'sent' : 'chooser';
  await deps.copy(blob); // avant d'ouvrir Discord : le presse-papiers exige la fenêtre au premier plan
  await deps.open();
  return 'copied';
}
