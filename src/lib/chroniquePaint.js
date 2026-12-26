// @ts-check
/**
 * Dessin de l'affiche de la Chronique (archive/maquettes/PLAN-chronique.md § 3,
 * maquette A « Le podium ») : un canvas de 800 px de large ; l'aperçu et le PNG
 * sortent du même dessin. Testable sous Node avec un contexte factice.
 */
import { loadBoardImages } from './boardPaint.js';
import { t } from './i18n.js';

export const CHRON_W = 800;
export const CHRON_H = 1000; // 4:5 ; plus haute quand les joueurs sont nombreux

const PAD = 32;
const ROWS_Y = 606;
const ROW_H = 50;
const FOOT_H = 62;
const DISP = '"Barlow Condensed", "Segoe UI", sans-serif';
const BODY = '"Source Sans 3", "Segoe UI", sans-serif';
const BG = '#07080b';
const PANEL = '#0f1116';
const LINE = '#272c36';
const CYAN = '#16e0ff';
const PINK = '#ff2e63';
const GOLD = '#e8c973';
const TEXT = '#f2f4f7';
const MUTED = '#7f8694';
const SOFT = '#c9ced6';

export const chronicleHeight = (model) => (model.cells ? CHRON_H : Math.max(CHRON_H, ROWS_Y + model.people.length * ROW_H + FOOT_H + 16));

/** Les Légendes dont l'affiche a besoin. */
export function chronicleCardIds(model) {
  const ids = model.cells ? [model.legend] : [...model.podium.map(p => p.legend), ...model.people.map(p => p.legend)];
  return [...new Set(ids.filter(Boolean))];
}

function fit(ctx, text, max) {
  let s = String(text);
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/** Écrit `text` ; la police rétrécit jusqu'à `min` avant de couper. */
function write(ctx, text, x, y, { size, font = DISP, weight = 700, italic = false, color = TEXT, max = CHRON_W, align = 'left', spacing = 0, min = size }) {
  let px = size;
  const set = () => { ctx.font = `${italic ? 'italic ' : ''}${weight} ${px}px ${font}`; };
  ctx.letterSpacing = `${spacing}px`;
  set();
  while (px > min && ctx.measureText(text).width > max) { px -= 1; set(); }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  const s = fit(ctx, text, max);
  ctx.fillText(s, x, y);
  const w = ctx.measureText(s).width;
  ctx.textAlign = 'left';
  ctx.letterSpacing = '0px';
  return w;
}

function wrap(ctx, text, max, lines = 2) {
  const out = [''];
  for (const word of String(text).split(' ')) {
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width <= max || !out.at(-1)) out[out.length - 1] = next;
    else if (out.length < lines) out.push(word);
    else { out[out.length - 1] = next; break; }
  }
  return out.map(l => fit(ctx, l, max));
}

/** L'illustration d'une carte Légende, cadrée sur le haut ; sans image : l'initiale. */
function art(ctx, img, x, y, w, h, name) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#181b22';
  ctx.fillRect(x, y, w, h);
  const iw = img?.naturalWidth || img?.width;
  const ih = img?.naturalHeight || img?.height;
  if (iw && ih) {
    const ratio = w / h;
    const cw = Math.min(iw, ih * ratio);
    const ch = cw / ratio;
    const zoom = 1.5;
    const sx = (iw - cw) * 0.5 + (cw - cw / zoom) * 0.5;
    const sy = (ih - ch) * 0.14 + (ch - ch / zoom) * 0.16;
    ctx.drawImage(img, sx, sy, cw / zoom, ch / zoom, x, y, w, h);
  } else {
    write(ctx, (name || '?')[0].toUpperCase(), x + w / 2, y + h / 2 + 2, { size: Math.round(h * 0.55), italic: true, color: MUTED, align: 'center' });
  }
  ctx.restore();
}

function box(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function badge(ctx, x, y, b) {
  const r = 13;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = b.group === 'perf' ? GOLD : CYAN;
  ctx.fill();
  write(ctx, b.icon, x, y + 1, { size: 14, color: '#000', align: 'center' });
}

function masthead(ctx, date) {
  let x = PAD;
  const part = (t, color) => { x += write(ctx, t, x, 40, { size: 27, color, spacing: 2 }); };
  part('RIFT', TEXT);
  part('//', CYAN);
  part(t('meta.arene'), TEXT);
  write(ctx, String(date).toUpperCase(), CHRON_W - PAD, 40, { size: 20, color: MUTED, align: 'right', spacing: 4, max: 400 });
}

function title(ctx, kicker, heading, size) {
  write(ctx, String(kicker).toUpperCase(), PAD, 90, { size: 20, color: CYAN, spacing: 5, max: CHRON_W - PAD * 2 });
  write(ctx, String(heading).toUpperCase(), PAD, 138, { size, min: 36, italic: true, max: CHRON_W - PAD * 2 });
}

function footer(ctx, H, left, right) {
  box(ctx, PAD, H - FOOT_H, CHRON_W - PAD * 2, 1, LINE);
  const w = write(ctx, right.toUpperCase(), CHRON_W - PAD, H - 30, { size: 18, color: MUTED, align: 'right', spacing: 3, max: 360 });
  write(ctx, left, PAD, H - 30, { size: 17, font: BODY, weight: 500, color: MUTED, max: CHRON_W - PAD * 2 - w - 20 });
}

function podium(ctx, model, images) {
  const order = [model.podium[1], model.podium[0], model.podium[2]].filter(Boolean);
  const widths = order.map(p => (p === model.podium[0] ? 264 : 224));
  let x = (CHRON_W - widths.reduce((a, b) => a + b, 0) - 12 * (order.length - 1)) / 2;
  order.forEach((p, i) => {
    const w = widths[i];
    const win = p === model.podium[0];
    const h = win ? 204 : 154;
    const y = 400 - h;
    art(ctx, images.get(p.legend), x, y, w, h, p.name);
    ctx.strokeStyle = win ? GOLD : LINE;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    box(ctx, x, 400, w, 76, win ? GOLD : '#181b22');
    write(ctx, p.name.toUpperCase(), x + w / 2, 426, { size: 34, min: 22, italic: true, color: win ? '#000' : TEXT, align: 'center', max: w - 16 });
    write(ctx, p.label.toUpperCase(), x + w / 2, 458, { size: 16, color: win ? '#000' : MUTED, align: 'center', spacing: 2, max: w - 16 });
    x += w + 12;
  });
}

function facts(ctx, model) {
  const tones = { streak: GOLD, duel: PINK };
  const w = (CHRON_W - PAD * 2 - 24) / 3;
  model.facts.slice(0, 3).forEach((f, i) => {
    const x = PAD + i * (w + 12);
    box(ctx, x, 490, w, 100, PANEL);
    box(ctx, x, 490, w, 4, tones[f.key] || CYAN);
    write(ctx, f.label.toUpperCase(), x + 12, 513, { size: 15, min: 12, weight: 600, color: MUTED, spacing: 2, max: w - 24 });
    write(ctx, f.big.toUpperCase(), x + 12, 544, { size: 30, min: 20, italic: true, max: w - 24 });
    write(ctx, f.sub, x + 12, 572, { size: 16, min: 13, font: BODY, weight: 500, color: SOFT, max: w - 24 });
  });
}

function rows(ctx, model, images, badges) {
  model.people.forEach((p, i) => {
    const y = ROWS_Y + i * ROW_H;
    ctx.save();
    ctx.beginPath();
    ctx.arc(PAD + 19, y + 25, 19, 0, Math.PI * 2);
    ctx.clip();
    art(ctx, images.get(p.legend), PAD, y + 6, 38, 38, p.name);
    ctx.restore();
    write(ctx, p.name.toUpperCase(), PAD + 52, y + 26, { size: 23, min: 17, max: 128 });
    const mine = badges ? p.badges.map(badges).filter(Boolean).slice(0, 4) : [];
    mine.forEach((b, k) => badge(ctx, CHRON_W - PAD - 13 - (mine.length - 1 - k) * 30, y + 25, b));
    const max = CHRON_W - PAD * 2 - 192 - (mine.length ? mine.length * 30 + 10 : 0);
    write(ctx, p.title.toUpperCase(), PAD + 192, y + 15, { size: 18, color: p.rank === 1 ? GOLD : CYAN, spacing: 1, max });
    write(ctx, p.line, PAD + 192, y + 35, { size: 16, min: 13, font: BODY, weight: 500, color: SOFT, max });
    box(ctx, PAD, y + ROW_H - 1, CHRON_W - PAD * 2, 1, '#181b22');
  });
}

/** « Ma soirée » / « Ma saison ». */
function personal(ctx, model, images, badges) {
  title(ctx, model.kicker, model.heading, 66);
  art(ctx, images.get(model.legend), PAD, 188, CHRON_W - PAD * 2, 350, model.kicker.split('· ').pop());
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD + 1, 189, CHRON_W - PAD * 2 - 2, 348);
  const w = (CHRON_W - PAD * 2 - 24) / 3;
  model.cells.forEach((c, i) => {
    const x = PAD + i * (w + 12);
    box(ctx, x, 556, w, 132, PANEL);
    write(ctx, c.big, x + w / 2, 601, { size: 62, italic: true, color: CYAN, align: 'center', max: w - 12 });
    ctx.font = `500 17px ${BODY}`;
    wrap(ctx, c.small, w - 20).forEach((line, k) => write(ctx, line, x + w / 2, 645 + k * 21, { size: 17, font: BODY, weight: 500, color: SOFT, align: 'center', max: w - 16 }));
  });
  let y = 718;
  const block = (head, color, height, body) => {
    box(ctx, PAD, y, 4, height, color);
    write(ctx, head.toUpperCase(), PAD + 18, y + 13, { size: 23, spacing: 1 });
    body(y + 42);
    y += height + 22;
  };
  if (model.best) {
    ctx.font = `500 19px ${BODY}`;
    const lines = wrap(ctx, model.best, CHRON_W - PAD * 2 - 30);
    block(model.kind === 'season' ? t('meta.ton_plus_beau_coup') : t('meta.ta_meilleure_partie'), GOLD, 30 + lines.length * 26, (top) => {
      lines.forEach((line, k) => write(ctx, line, PAD + 18, top + k * 26, { size: 19, font: BODY, weight: 500, color: SOFT, max: CHRON_W - PAD * 2 - 24 }));
    });
  }
  const mine = badges ? model.badges.map(badges).filter(Boolean).slice(0, 3) : [];
  if (mine.length) {
    block(mine.length > 1 ? t('meta.badges_gagnes') : t('meta.badge_gagne'), CYAN, 66, (top) => {
      let x = PAD + 31;
      for (const b of mine) {
        badge(ctx, x, top + 6, b);
        x += write(ctx, b.title(), x + 20, top + 7, { size: 19, font: BODY, weight: 500, color: SOFT, max: 200 }) + 54;
      }
    });
  }
}

/**
 * @param model  soireeChronicle / seasonChronicle / personalChronicle
 * @param opts   — { images: Map<cardId, image|null>, badges: (id) => défi | null (null : pas de badges), scale }
 */
export function paintChronicle(ctx, model, { images = new Map(), badges = null, scale = 1 } = /** @type {any} */ ({})) {
  const H = chronicleHeight(model);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';
  box(ctx, 0, 0, CHRON_W, H, BG);
  masthead(ctx, model.date);
  if (model.cells) {
    personal(ctx, model, images, badges);
    footer(ctx, H, 'RiftMancer', model.foot);
  } else {
    title(ctx, model.kicker, model.heading, 76);
    podium(ctx, model, images);
    facts(ctx, model);
    rows(ctx, model, images, badges);
    footer(ctx, H, model.foot, t('meta.la_chronique'));
  }
  ctx.restore();
}

/** PNG de l'affiche, `width` px de large → Blob. */
export async function chronicleToPngBlob(model, { width = 1600, badges = null } = /** @type {any} */ ({})) {
  if (typeof document !== 'undefined' && document.fonts?.ready) await document.fonts.ready;
  const H = chronicleHeight(model);
  const scale = width / CHRON_W;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const images = await loadBoardImages({ items: chronicleCardIds(model).map(cardId => ({ cardId })) }, { size: 'full' });
  paintChronicle(ctx, model, { images, badges, scale });
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  canvas.width = 0;
  return blob;
}
