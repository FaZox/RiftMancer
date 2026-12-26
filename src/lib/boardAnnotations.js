// @ts-check
/**
 * Annotations de la planche de deck (PLAN-planche-deck.md § 5) — module PURE :
 * une seule définition géométrique partagée entre le SVG (écran) et le canvas
 * (mini-carte + export PNG). Testable sous Node.
 *
 * Forme d'un élément (coordonnées de planche, W = 2000) :
 *   { t:'pen',   c, w, p: [[x,y],…] }
 *   { t:'arrow', c, w, a:[x,y], b:[x,y] }
 *   { t:'ell',   c, w, a:[x,y], b:[x,y] }        (coins opposés de l'ellipse)
 *   { t:'text',  c, w, p:[x,y], s:'…' }
 */

import { BOARD_W } from './deckBoard.js';

export const ANN_COLORS = ['#16e0ff', '#ff2e63', '#e8c973', '#ffffff'];
export const ANN_WIDTHS = [3, 6, 12];
export const ANN_MAX = 300;          // éléments par planche
const PEN_MAX_POINTS = 400;          // points par trait (après simplification)
const TEXT_MAX = 80;                 // caractères par texte
const COORD = BOARD_W + 200;         // coordonnées entières dans [-200, W+200] × [-200, H+200]

// ─── Simplification (Ramer-Douglas-Peucker + arrondi entier, plafond 400) ───

function distToSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function rdp(points, tol) {
  const n = points.length;
  if (n < 3) return points;
  const keep = new Array(n).fill(false);
  keep[0] = keep[n - 1] = true;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(points[i], points[a], points[b]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > 0) { keep[idx] = true; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

export function simplifyPath(points, tolerance = 1.5) {
  const pts = (Array.isArray(points) ? points : [])
    .filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map(p => [Math.round(p[0]), Math.round(p[1])]);
  return rdp(pts, tolerance).slice(0, PEN_MAX_POINTS);
}

// ─── Géométrie partagée ──────────────────────────────────────────────────────

/** Les deux points de la pointe de flèche (angle ±0,45 rad, longueur 4,5 × w). */
export function arrowHead(a, b, w) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const L = w * 4.5;
  return [
    [b[0] - L * Math.cos(ang - 0.45), b[1] - L * Math.sin(ang - 0.45)],
    [b[0] - L * Math.cos(ang + 0.45), b[1] - L * Math.sin(ang + 0.45)],
  ];
}

const ellipseOf = (it) => ({
  cx: (it.a[0] + it.b[0]) / 2, cy: (it.a[1] + it.b[1]) / 2,
  rx: Math.abs(it.b[0] - it.a[0]) / 2, ry: Math.abs(it.b[1] - it.a[1]) / 2,
});

/** Rectangle du texte (comme toSvg / strokeToCanvas). */
export const textRect = (it) => ({ x: it.p[0] - 6, y: it.p[1] - 34, w: String(it.s ?? '').length * 17 + 12, h: 44 });

/**
 * Indice de l'élément sous le point (dernier dessiné = au-dessus), ou -1.
 * distance au segment pour pen/arrow, à l'ellipse pour ell, au rectangle pour text.
 * Utilisé par la gomme au toucher (au PC le clic SVG suffit).
 */
export function hitTest(items, point, radius = 0) {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (!it) continue;
    if (it.t === 'pen' && Array.isArray(it.p)) {
      for (let k = 1; k < it.p.length; k++) if (distToSegment(point, it.p[k - 1], it.p[k]) <= radius) return i;
      if (it.p.length === 1 && Math.hypot(point[0] - it.p[0][0], point[1] - it.p[0][1]) <= radius) return i;
    } else if (it.t === 'arrow' && it.a && it.b) {
      if (distToSegment(point, it.a, it.b) <= radius) return i;
      const [h1, h2] = arrowHead(it.a, it.b, it.w);
      if (distToSegment(point, h1, it.b) <= radius || distToSegment(point, h2, it.b) <= radius) return i;
    } else if (it.t === 'ell' && it.a && it.b) {
      const { cx, cy, rx, ry } = ellipseOf(it);
      if (rx <= 0 || ry <= 0) continue;
      const inEllipse = (rX, rY) => ((point[0] - cx) ** 2) / (rX * rX) + ((point[1] - cy) ** 2) / (rY * rY) <= 1;
      if (inEllipse(rx + radius, ry + radius) && !inEllipse(Math.max(0, rx - radius), Math.max(0, ry - radius))) return i;
    } else if (it.t === 'text' && it.p) {
      const r = textRect(it);
      if (point[0] >= r.x - radius && point[0] <= r.x + r.w + radius && point[1] >= r.y - radius && point[1] <= r.y + r.h + radius) return i;
    }
  }
  return -1;
}

// ─── Nettoyage (à la lecture, y compris après une synchro) ───────────────────

const inRange = (n) => Number.isFinite(n) && n >= -200 && n <= COORD;
const pt = (p) => Array.isArray(p) && inRange(p[0]) && inRange(p[1]) ? [Math.round(p[0]), Math.round(p[1])] : null;

/** Applique les plafonds du § 3.1 ; retire types / couleurs / coordonnées inconnus. */
export function sanitizeBoard(rec) {
  const items = [];
  for (const it of (Array.isArray(rec?.items) ? rec.items : [])) {
    if (!it || typeof it !== 'object') continue;
    if (!ANN_COLORS.includes(it.c)) continue;
    const w = ANN_WIDTHS.includes(it.w) ? it.w : ANN_WIDTHS[1];
    let clean = null;
    if (it.t === 'pen') {
      const p = (Array.isArray(it.p) ? it.p.map(pt).filter(Boolean) : []).slice(0, PEN_MAX_POINTS);
      if (p.length) clean = { t: 'pen', c: it.c, w, p };
    } else if (it.t === 'arrow' || it.t === 'ell') {
      const a = pt(it.a), b = pt(it.b);
      if (a && b) clean = { t: it.t, c: it.c, w, a, b };
    } else if (it.t === 'text') {
      const p = pt(it.p);
      const s = String(it.s ?? '').slice(0, TEXT_MAX);
      if (p && s) clean = { t: 'text', c: it.c, w, p, s };
    }
    if (clean) items.push(clean);
    if (items.length >= ANN_MAX) break;
  }
  return { ...(rec || {}), items };
}

// ─── Rendu : une seule définition géométrique → SVG (écran) et canvas (PNG) ──

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Chaîne SVG d'un élément (opts.del ajoute la cible de la gomme au clic). */
export function toSvg(item, { del = false, index = -1 } = {}) {
  const d = del ? ` class="pl-del" data-i="${index}"` : '';
  if (item.t === 'pen') return `<path${d} d="M${item.p.map(q => q.join(' ')).join(' L')}" fill="none" stroke="${item.c}" stroke-width="${item.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (item.t === 'arrow') {
    const [h1, h2] = arrowHead(item.a, item.b, item.w);
    return `<g${d}><line x1="${item.a[0]}" y1="${item.a[1]}" x2="${item.b[0]}" y2="${item.b[1]}" stroke="${item.c}" stroke-width="${item.w}" stroke-linecap="round"/><path d="M${h1.join(' ')} L${item.b.join(' ')} L${h2.join(' ')}" fill="none" stroke="${item.c}" stroke-width="${item.w}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  if (item.t === 'ell') {
    const { cx, cy, rx, ry } = ellipseOf(item);
    return `<ellipse${d} cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${item.c}" stroke-width="${item.w}"/>`;
  }
  if (item.t === 'text') {
    const r = textRect(item);
    return `<g${d}><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#000c" rx="4"/><text x="${item.p[0]}" y="${item.p[1]}" fill="${item.c}" font-family="Barlow Condensed" font-weight="700" font-size="34">${esc(item.s)}</text></g>`;
  }
  return '';
}

/** Dessine un élément dans un contexte 2D (mini-carte et export PNG). */
export function strokeToCanvas(ctx, item) {
  ctx.strokeStyle = item.c;
  ctx.fillStyle = item.c;
  ctx.lineWidth = item.w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (item.t === 'pen') {
    ctx.beginPath();
    item.p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    ctx.stroke();
  } else if (item.t === 'arrow') {
    const [h1, h2] = arrowHead(item.a, item.b, item.w);
    ctx.beginPath();
    ctx.moveTo(item.a[0], item.a[1]); ctx.lineTo(item.b[0], item.b[1]);
    ctx.moveTo(h1[0], h1[1]); ctx.lineTo(item.b[0], item.b[1]); ctx.lineTo(h2[0], h2[1]);
    ctx.stroke();
  } else if (item.t === 'ell') {
    const { cx, cy, rx, ry } = ellipseOf(item);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, 7);
    ctx.stroke();
  } else if (item.t === 'text') {
    ctx.font = '700 34px "Barlow Condensed"';
    ctx.textBaseline = 'alphabetic';
    const w = ctx.measureText(item.s).width;
    const r = { x: item.p[0] - 6, y: item.p[1] - 34, w: w + 12, h: 44 };
    ctx.beginPath();
    ctx.moveTo(r.x + 4, r.y);
    ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, 4);
    ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, 4);
    ctx.arcTo(r.x, r.y + r.h, r.x, r.y, 4);
    ctx.arcTo(r.x, r.y, r.x + r.w, r.y, 4);
    ctx.closePath();
    ctx.fillStyle = '#000c';
    ctx.fill();
    ctx.fillStyle = item.c;
    ctx.fillText(item.s, item.p[0], item.p[1]);
    ctx.textBaseline = 'top';
  }
}
