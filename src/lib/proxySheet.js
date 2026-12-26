// @ts-check
/**
 * Planche de proxys à imprimer pour tester un deck en physique.
 * A4 portrait, marges d'impression nulles, cartes au format réel 63 × 88 mm
 * collées en grille 3 × 3 (9 par page, 93 % de la feuille) : un seul trait de
 * coupe entre deux cartes, repères de coupe prolongés dans la marge blanche.
 * Une image à l'italienne (plus large que haute) est tournée pour tenir dans la case.
 */
import { getMatcher, getCardImageUrl } from './cardMatcher.js';
import { getLang } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PER_PAGE = 9;

/** Liste à plat des cartes à imprimer (une entrée par exemplaire). */
export function proxyCardList(deck, { side = false, legend = true } = {}) {
  const zones = ['main', 'rune', 'battlefield', ...(side ? ['side'] : [])];
  const out = [];
  if (legend && deck.legendId) out.push(deck.legendId);
  for (const z of zones) {
    for (const s of deck.cards || []) {
      if (s.zone === z && s.quantity > 0) for (let i = 0; i < s.quantity; i++) out.push(s.cardId);
    }
  }
  return out;
}

export function buildProxySheetHtml(deck, opts = {}) {
  const m = getMatcher();
  const ids = opts.ids || proxyCardList(deck, opts);
  const abs = (src) => { try { return new URL(src, document.baseURI).href; } catch { return src; } };
  const cell = (id) => {
    const c = m.getCardData(id);
    return `<div class="c"><img src="${esc(abs(getCardImageUrl(id)))}" alt="${esc(c?.name || id)}"></div>`;
  };
  const pages = [];
  for (let i = 0; i < ids.length; i += PER_PAGE) pages.push(ids.slice(i, i + PER_PAGE));
  return `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><title>${esc(deck.name || 'Deck')} — proxys</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .p { width: 210mm; height: 297mm; position: relative; overflow: hidden; page-break-after: always; break-after: page; }
  .p:last-child { page-break-after: auto; break-after: auto; }
  .g { position: absolute; left: 10.5mm; top: 16.5mm; display: grid; grid-template-columns: repeat(3, 63mm); grid-auto-rows: 88mm; }
  .c { width: 63mm; height: 88mm; overflow: hidden; position: relative; outline: .1mm solid #bbb; background: #fff; }
  .c img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .c img.w { position: absolute; width: 88mm; height: 63mm; left: -12.5mm; top: 12.5mm; transform: rotate(90deg); }
  /* repères de coupe dans la marge : prolongent chaque trait de coupe */
  .m { position: absolute; background: #000; }
  .v { width: .15mm; height: 8mm; } .h { height: .15mm; width: 8mm; }
</style></head><body>
${pages.map(p => {
  const marks = [];
  for (const x of [0, 63, 126, 189]) {
    marks.push(`<i class="m v" style="left:${10.5 + x - .075}mm;top:7mm"></i>`, `<i class="m v" style="left:${10.5 + x - .075}mm;top:${16.5 + 264 + 1.5}mm"></i>`);
  }
  for (const y of [0, 88, 176, 264]) {
    marks.push(`<i class="m h" style="top:${16.5 + y - .075}mm;left:1.5mm"></i>`, `<i class="m h" style="top:${16.5 + y - .075}mm;left:${10.5 + 189 + 1}mm"></i>`);
  }
  return `<div class="p">${marks.join('')}<div class="g">${p.map(cell).join('')}</div></div>`;
}).join('\n')}
</body></html>`;
}

/** Imprime après chargement des images (sinon cases vides dans l'aperçu). */
export function printProxyHtml(html) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  const imgs = [...doc.images];
  const ready = Promise.all(imgs.map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
  Promise.race([ready, new Promise(r => setTimeout(r, 15000))]).then(() => {
    for (const img of imgs) if (img.naturalWidth > img.naturalHeight) img.className = 'w';
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } finally {
      setTimeout(() => frame.remove(), 2000);
    }
  });
}
