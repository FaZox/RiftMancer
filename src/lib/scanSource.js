// @ts-check
/**
 * Source des prochaines cartes scannées (L7) : « ouverture de <produit> ».
 * Volatile (jamais persistée) : effacée dès qu'on quitte le scanner.
 */
let label = null;
export const setScanSource = (s) => { label = s || null; };
export const getScanSource = () => label;
export const clearScanSource = () => { label = null; };
