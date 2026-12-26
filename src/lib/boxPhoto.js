// @ts-check
/**
 * Photo d'une boîte ou d'un classeur : le fichier choisi est réduit (800 px max,
 * JPEG) et stocké en data URL dans l'enregistrement de la boîte (synchronisé avec
 * le reste). Pur côté navigateur : FileReader + Image + canvas.
 */
export const BOX_PHOTO_MAX = 800;

export function readBoxPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || '')) { reject(new Error('not-image')); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode'));
      img.onload = () => {
        const scale = Math.min(1, BOX_PHOTO_MAX / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = /** @type {string} */ (reader.result);
    };
    reader.readAsDataURL(file);
  });
}
