// @ts-check
/**
 * Saves a text file (CSV, deck list…):
 *   - Android app: Documents/Riftbound/<name> (or the app folder if refused);
 *   - PC app / browser: a normal download.
 * @returns {Promise<string>} where it was saved (for the message shown to the user)
 */

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';import { t } from './i18n.js';


export async function saveTextFile(name, text, mime = 'text/plain') {
  if (Capacitor.isNativePlatform()) {
    for (const directory of [Directory.Documents, Directory.External]) {
      try {
        const r = await Filesystem.writeFile({ path: `Riftbound/${name}`, data: text, directory, encoding: Encoding.UTF8, recursive: true });
        return directory === Directory.Documents ? `Documents/Riftbound/${name}` : r.uri;
      } catch {
        /* try the next folder */
      }
    }
    throw new Error(t('reglages.enregistrement_impossible'));
  }
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}

export const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1]);
  r.onerror = reject;
  r.readAsDataURL(blob);
});

/**
 * Saves a binary file (PNG export of a deck board):
 *   - Android app: Documents/Riftbound/<name> (base64), then the app folder;
 *   - PC app / browser: a normal download.
 * @returns {Promise<string>} where it was saved (for the message shown to the user)
 */
export async function saveBlobFile(name, blob) {
  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    for (const directory of [Directory.Documents, Directory.External]) {
      try {
        const r = await Filesystem.writeFile({ path: `Riftbound/${name}`, data, directory, recursive: true });
        return directory === Directory.Documents ? `Documents/Riftbound/${name}` : r.uri;
      } catch {
        /* try the next folder */
      }
    }
    throw new Error(t('reglages.enregistrement_impossible'));
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}
