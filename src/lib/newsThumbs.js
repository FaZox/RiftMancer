// @ts-check
/**
 * Vignettes des actus (PLAN-actus.md § 4.5) : image source (Uint8Array) → data URL
 * WebP de THUMB_W px de large, recadrage centré au-delà de 200 px de haut,
 * qualité 0,72. Appelée UNIQUEMENT sur le PC (refreshWorld) : le téléphone ne lit
 * pas Internet. Les tests Node injectent une fausse fonction (pas d'OffscreenCanvas).
 */

export const THUMB_W = 320;
export const THUMB_MAX_CHARS = 40000;
export const THUMB_SRC_MAX = 3 * 1024 * 1024;
export const THUMB_MAX_PER_REFRESH = 40;

const dataUrlOf = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(new Error('FileReader'));
  r.readAsDataURL(blob);
});

/**
 * Uint8Array (png/jpg/webp) → data URL WebP de `width` px de large (hauteur
 * proportionnelle, max 200 px, recadrage centré au-delà), ou null si l'image est
 * illisible / trop grosse / le résultat dépasse THUMB_MAX_CHARS (réessai en
 * qualité 0,5, puis null).
 */
export async function makeThumb(bytes, { width = THUMB_W } = {}) {
  try {
    if (!bytes || bytes.length > THUMB_SRC_MAX) return null;
    const bmp = await createImageBitmap(new Blob([bytes]));
    try {
      const h = Math.round(bmp.height * (width / bmp.width));
      const dh = Math.min(h, 200);
      const cv = new OffscreenCanvas(width, dh);
      const ctx = cv.getContext('2d');
      // recadrage centré vertical au-delà de 200 px
      const sy = h > 200 ? Math.round((bmp.height - (200 * bmp.width) / width) / 2) : 0;
      const sh = h > 200 ? Math.round((200 * bmp.width) / width) : bmp.height;
      ctx.drawImage(bmp, 0, sy, bmp.width, sh, 0, 0, width, dh);
      for (const q of [0.72, 0.5]) {
        const blob = await cv.convertToBlob({ type: 'image/webp', quality: q });
        const url = await dataUrlOf(blob);
        if (url.length <= THUMB_MAX_CHARS) return url;
      }
      return null;
    } finally {
      bmp.close?.();
    }
  } catch {
    return null;
  }
}
