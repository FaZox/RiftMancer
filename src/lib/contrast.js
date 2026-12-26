// @ts-check
// Calcul de contraste WCAG (L14) : luminance relative et ratio.
/** @param {number[]} rgb canaux 0-255 */
export function luminance([r, g, b]) {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
/** Ratio de contraste WCAG entre deux couleurs [r,g,b]. */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** Lit les primitives `--p-*: R G B` d'un texte CSS. */
export function parsePrimitives(css) {
  const out = {};
  for (const m of css.matchAll(/--p-([a-z]+-\d+):\s*(\d+)\s+(\d+)\s+(\d+)/g)) out[m[1]] = [+m[2], +m[3], +m[4]];
  return out;
}
/** Lit, dans un bloc CSS, les sémantiques `--c-x: rgb(var(--p-y))` → nom de primitive. */
export function parseSemantics(block) {
  const out = {};
  for (const m of block.matchAll(/--c-([a-z0-9-]+):\s*rgb\(var\(--p-([a-z]+-\d+)\)\)/g)) out[m[1]] = m[2];
  return out;
}
