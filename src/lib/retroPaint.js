// @ts-check
/** Affiche de la rétrospective : image 4:5 à enregistrer (canvas), mêmes données que les écrans. */
import { loadBoardImages } from './boardPaint.js';

export const POSTER_W = 1080;
export const POSTER_H = 1350;
const GOLD = '#e8c973'; const LIGHT = '#ece6d6'; const MUTED = '#a9b1c2';

/** Éventail de cartes : [{ x, y, angle }] centré sur (cx, cy), la première carte au milieu et au-dessus. */
export function fanLayout(n, cx = POSTER_W / 2, cy = 470, spread = 150) {
  const order = [0, -1, 1, -2, 2].slice(0, n);
  return order.map(k => ({ x: cx + k * spread, y: cy + Math.abs(k) * 26, angle: k * 0.13 }));
}

function fitFont(ctx, text, weight, px, family, max) {
  let size = px;
  do { ctx.font = `${weight} ${size}px ${family}`; size -= 2; } while (ctx.measureText(text).width > max && size > 20);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ heading: string, kicker: string, title: string, accent: string, stats: { value: string, label: string }[], cardIds: string[] }} model
 * @param {Map<string, any>} images
 */
export function paintPoster(ctx, model, images) {
  const bg = ctx.createLinearGradient(0, 0, 0, POSTER_H);
  bg.addColorStop(0, '#16243c'); bg.addColorStop(1, '#070c16');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  const glow = ctx.createRadialGradient(POSTER_W / 2, 470, 40, POSTER_W / 2, 470, 620);
  glow.addColorStop(0, `${model.accent}66`); glow.addColorStop(1, `${model.accent}00`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  ctx.strokeStyle = `${GOLD}88`; ctx.lineWidth = 3; ctx.strokeRect(30, 30, POSTER_W - 60, POSTER_H - 60);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD; fitFont(ctx, model.heading, 700, 68, 'Cinzel, serif', 900); ctx.fillText(model.heading, POSTER_W / 2, 142);

  const cards = model.cardIds.filter(id => images.get(id));
  const spots = fanLayout(cards.length);
  const W = 330; const H = W * 1.4;
  for (let i = cards.length - 1; i >= 0; i--) {
    const s = spots[i];
    ctx.save();
    ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.scale(i ? 0.88 : 1, i ? 0.88 : 1);
    ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 14;
    ctx.drawImage(images.get(cards[i]), -W / 2, -H / 2, W, H);
    ctx.restore();
  }

  ctx.fillStyle = MUTED; ctx.font = '500 32px "Source Sans 3", sans-serif'; ctx.fillText(model.kicker, POSTER_W / 2, 850);
  ctx.fillStyle = LIGHT; fitFont(ctx, model.title, 700, 74, 'Cinzel, serif', 920); ctx.fillText(model.title, POSTER_W / 2, 935);
  const step = 900 / Math.max(1, model.stats.length);
  model.stats.forEach((s, i) => {
    const x = 90 + step * (i + 0.5);
    ctx.fillStyle = GOLD; fitFont(ctx, s.value, 700, 68, 'Cinzel, serif', step - 24); ctx.fillText(s.value, x, 1095);
    ctx.fillStyle = MUTED; ctx.font = '500 28px "Source Sans 3", sans-serif'; ctx.fillText(s.label, x, 1142);
  });
  ctx.fillStyle = MUTED; ctx.font = '600 26px "Source Sans 3", sans-serif'; ctx.fillText('RiftMancer', POSTER_W / 2, 1272);
}

/** PNG de l'affiche. */
export async function posterToPngBlob(model) {
  await Promise.all(['700 60px Cinzel', '500 30px "Source Sans 3"'].map(f => document.fonts?.load(f))).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W; canvas.height = POSTER_H;
  const images = await loadBoardImages({ items: model.cardIds.map(cardId => ({ cardId })) }, { size: 'full' });
  paintPoster(/** @type {any} */ (canvas.getContext('2d')), model, images);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('png');
  return /** @type {Blob} */ (blob);
}
