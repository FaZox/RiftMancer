// @ts-check
/**
 * Dessin et export de la planche de deck (PLAN-planche-deck.md § 6).
 * `paintBoard` peint la planche dans n'importe quel contexte 2D à partir de la
 * SEULE source de positions (layoutBoard) → le DOM, la mini-carte et le PNG
 * rendent la même chose. Testable sous Node avec un contexte factice.
 */

import { BOARD_W, BOARD_PAD, GRID_X, DOMAIN_HEX, DOMAIN_SHORT } from './deckBoard.js';
import { strokeToCanvas } from './boardAnnotations.js';
import { getCardThumbUrl } from './cardMatcher.js';
import { largeImageSources, imageFallbacks } from './nativeAssets.js';
import { t } from './i18n.js';

const FONT_DISP = '"Barlow Condensed", "Segoe UI", sans-serif';
const FONT_BODY = '"Source Sans 3", "Segoe UI", sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Dessine la planche dans un contexte 2D.
 * @param ctx     contexte 2D (déjà cadré sur W×H × scale via ctx.scale)
 * @param layout  sortie de layoutBoard
 * @param opts    — { images: Map<cardId, CanvasImageSource|null>, missing: Map<cardId,n>|null,
 *                  items: annotations, scale }
 */
export function paintBoard(ctx, layout, { images, missing = null, items = [], scale = 1 } = /** @type {any} */ ({})) {
  const { W, H } = layout;
  ctx.save();
  ctx.scale(scale, scale);

  // Fond : dégradé radial (maquette).
  const g = ctx.createRadialGradient(W * 0.3, H * 0.2, 50, W * 0.3, H * 0.2, W);
  g.addColorStop(0, '#1a2740');
  g.addColorStop(0.6, '#0c111c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Titre + domaines des runes.
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#f2f4f7';
  ctx.font = `700 56px ${FONT_DISP}`;
  ctx.fillText(layout.title.text, layout.title.x, layout.title.y);
  if (layout.title.sub) {
    ctx.fillStyle = '#7f8694';
    ctx.font = `500 34px ${FONT_DISP}`;
    ctx.fillText(layout.title.sub, layout.title.x + ctx.measureText(layout.title.text).width * 56 / 34 + 14, layout.title.y + 16);
    ctx.font = `700 56px ${FONT_DISP}`;
  }

  // Fond de la colonne gauche.
  ctx.fillStyle = '#0b0d12';
  rr(ctx, layout.panel.x, layout.panel.y, layout.panel.w, layout.panel.h, 10);
  ctx.fill();

  // Cartes (une drawImage par carte présente ; rectangle de repli si image null —
  // jamais d'exception à l'export, même si une URL distante a « sali » le canvas).
  for (const it of layout.items) {
    const im = images?.get(it.cardId) || null;
    const m = missing ? (missing.get(it.cardId) || 0) : 0;
    const all = m >= it.qty;
    ctx.save();
    rr(ctx, it.x, it.y, it.w, it.h, 9);
    ctx.clip();
    if (all) ctx.filter = 'grayscale(1) brightness(.5)';
    if (im) {
      if (it.rot) {
        // Champ de bataille stocké debout, affiché couché (−90°).
        ctx.translate(it.x + it.w / 2, it.y + it.h / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.drawImage(im, -it.h / 2, -it.w / 2, it.h, it.w);
      } else {
        ctx.drawImage(im, it.x, it.y, it.w, it.h);
      }
    } else {
      ctx.fillStyle = '#181b22';
      ctx.fillRect(it.x, it.y, it.w, it.h);
    }
    ctx.restore();
    if (!it.rot && it.qty > 1) {
      ctx.font = `italic 700 30px ${FONT_DISP}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#000';
      ctx.strokeText('x' + it.qty, it.x + it.w - 8, it.y + it.h - 6);
      ctx.fillStyle = '#fff';
      ctx.fillText('x' + it.qty, it.x + it.w - 8, it.y + it.h - 6);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
    }
    if (m > 0) {
      ctx.save();
      ctx.translate(it.x + it.w / 2, it.y + it.h * 0.5);
      ctx.transform(1, -0.1, 0, 1, 0, 0);
      ctx.fillStyle = '#ff2e63e0';
      ctx.fillRect(-it.w / 2, -18, it.w, 38);
      ctx.fillStyle = '#fff';
      ctx.font = `italic 700 26px ${FONT_DISP}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('−' + m, 0, 1);
      ctx.restore();
    }
  }

  // Runes : pastille de domaine + « Calme x9 ».
  for (const r of layout.runes) {
    const col = DOMAIN_HEX[r.domain] || DOMAIN_HEX.colorless;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(r.x + 17, r.y + 20, 17, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.font = `700 16px ${FONT_DISP}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(DOMAIN_SHORT[r.domain] || '–', r.x + 17, r.y + 21);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2f4f7';
    ctx.font = `700 26px ${FONT_DISP}`;
    ctx.fillText(t('decks.x', { domain: r.label, n: r.qty }), r.x + 44, r.y + 21);
    ctx.textBaseline = 'top';
  }

  // Séparateur « RÉSERVE ».
  if (layout.sep) {
    const sg = ctx.createLinearGradient(GRID_X, 0, layout.W - BOARD_PAD, 0);
    sg.addColorStop(0, 'transparent');
    sg.addColorStop(0.08, '#e8c973');
    sg.addColorStop(0.92, '#e8c973');
    sg.addColorStop(1, 'transparent');
    ctx.fillStyle = sg;
    ctx.fillRect(GRID_X, layout.sep.y, layout.W - GRID_X - BOARD_PAD, 2);
    ctx.font = `700 24px ${FONT_DISP}`;
    const lw = ctx.measureText(t('decks.reserve')).width + 28;
    const lx = GRID_X + (layout.W - GRID_X - BOARD_PAD) / 2 - lw / 2;
    ctx.fillStyle = '#1b1f2a';
    ctx.fillRect(lx, layout.sep.y - 16, lw, 34);
    ctx.fillStyle = '#e8c973';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('decks.reserve'), lx + 14, layout.sep.y + 1);
    ctx.textBaseline = 'top';
  }

  // Filigrane + cartes non reconnues.
  ctx.fillStyle = '#ffffff55';
  ctx.font = `600 22px ${FONT_BODY}`;
  ctx.textAlign = 'right';
  const foot = [layout.footer.text, layout.unknown ? t('decks.cartes_non_reconnues', { n: layout.unknown }) : ''].filter(Boolean).join(' · ');
  ctx.fillText(foot, layout.footer.x, layout.footer.y);
  ctx.textAlign = 'left';

  // Annotations dessinées APRÈS les cartes.
  for (const x of items) strokeToCanvas(ctx, x);

  ctx.restore();
}

/**
 * Charge les images de la planche. `size` : 'full' (grandes images) ou 'thumb'
 * (vignettes 300 px pour la mini-carte). Même origine → canvas non « sali » ;
 * crossOrigin anonymous + repli null sinon. Map<cardId, CanvasImageSource|null>.
 */
export async function loadBoardImages(layout, { size = 'full' } = /** @type {any} */ ({})) {
  const sourcesOf = (id) => (size === 'thumb' ? [...new Set([getCardThumbUrl(id), ...imageFallbacks(id)])] : largeImageSources(id));
  const images = new Map();
  if (typeof Image === 'undefined') return images;
  const cache = new Map();
  const load = (src) => {
    if (!cache.has(src)) {
      cache.set(src, new Promise((res) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => res(i);
        i.onerror = () => res(null);
        i.src = src;
      }));
    }
    return cache.get(src);
  };
  await Promise.all(layout.items.map(async (it) => {
    let img = null;
    for (const src of sourcesOf(it.cardId)) {
      img = await load(src);
      if (img) break;
    }
    images.set(it.cardId, img);
  }));
  return images;
}

/**
 * PNG de la planche : canvas W×H (ou `width` px de large, ex. 1500), annotations
 * incluses → Blob. Nom de fichier conseillé : planche-<slug>-<AAAA-MM-JJ>.png.
 */
export async function boardToPngBlob(layout, { width = BOARD_W, items = [], missing = null } = /** @type {any} */ ({})) {
  if (typeof document !== 'undefined' && document.fonts?.ready) await document.fonts.ready;
  // Plafond du canvas (Chromium : 16 384 px par côté) — l'export HD 8000 px d'une planche très haute est réduit d'autant
  const scale = Math.min(width / layout.W, 16000 / layout.H);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(layout.W * scale);
  canvas.height = Math.round(layout.H * scale);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';   // réduction propre des images 744 px
  const images = await loadBoardImages(layout, { size: 'full' });
  paintBoard(ctx, layout, { images, missing, items, scale });
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  canvas.width = 0; // libère le canvas décodé après l'export (§ 12 mémoire)
  return blob;
}

/** Nom de fichier d'export : planche-<slug du titre>-<AAAA-MM-JJ>.png */
export function boardPngName(title, now = Date.now()) {
  const slug = String(title || 'deck').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'deck';
  return `planche-${slug}-${new Date(now).toISOString().slice(0, 10)}.png`;
}
