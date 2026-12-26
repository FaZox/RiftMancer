import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { createPortal } from 'react-dom';

import { t } from '../../lib/i18n.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { largeImageSources } from '../../lib/nativeAssets.js';
import { useBackHandler } from '../../lib/backButton.js';
import { layoutBoard, boardOwnership, DOMAIN_HEX } from '../../lib/deckBoard.js';
import { ANN_COLORS, ANN_WIDTHS, simplifyPath, hitTest, toSvg } from '../../lib/boardAnnotations.js';
import { paintBoard, loadBoardImages, boardToPngBlob, boardPngName } from '../../lib/boardPaint.js';
import { saveBlobFile } from '../../lib/saveText.js';
import { shareBoardToDiscord } from '../../lib/shareDiscord.js';
import useBoard from '../../hooks/useBoard.js';
import { useDialog } from '../common/Dialog.jsx';
import { navLabelNow } from '../../lib/navLabels.js';

/**
 * Planche de deck (PLAN-planche-deck.md § 7) — calque plein écran par-dessus la
 * page : le deck posé « à plat », zoomable, annotable, exportable en PNG.
 * Une seule source de positions (layoutBoard) pour le DOM, la mini-carte et le PNG.
 *
 *   <DeckBoard open deck={deck} boardId="deck:<id>" | "world:<slug>"
 *     title="…" subtitle="…" footer="RiftMancer · source · date"
 *     ownedOf={(cardId) => n} onClose={() => …} layout="pc" | "mobile" />
 */

const TOOLS = [
  ['pan', '✋', () => t('decks.deplacer')],
  ['pen', '✎', () => t('decks.stylo')],
  ['arrow', '➜', () => t('decks.fleche')],
  ['ell', '◯', () => t('nav.cercle')],
  ['text', 'T', () => t('cartes.texte')],
  ['erase', '⌫', () => t('decks.gomme')],
];

// Couches CSS empilées : si la grande image manque (téléphone jamais synchronisé), la vignette dessous se voit.
const cardBg = (id) => largeImageSources(id).map(s => `url("${s}")`).join(', ');

const SC_MIN = 0.15;
// ×8 : une carte de la grille (182 px de planche) atteint ~2× sa taille d'origine (744 px)
const SC_MAX = 8;

export default function DeckBoard({ open, deck, boardId, title = '', subtitle, footer = '', ownedOf, onClose, layout = 'pc' }) {
  const { ask } = useDialog();
  const getCard = useCallback((id) => getMatcher().getCardData(id), []);
  const lay = useMemo(() => layoutBoard(deck, getCard, { title, subtitle, footer }), [deck, getCard, title, subtitle, footer]);
  const board = useBoard(open ? boardId : null);

  const [tool, setTool] = useState('pan');
  const [color, setColor] = useState(ANN_COLORS[1]);
  const [width, setWidth] = useState(ANN_WIDTHS[1]);
  const [owned, setOwned] = useState(false);
  const [items, setItems] = useState([]);
  const [undoStack, setUndoStack] = useState([]);
  const [zoom, setZoom] = useState({ sc: 1, tx: 0, ty: 0 });
  const [draft, setDraft] = useState(null);       // annotation en cours de tracé
  const [textbox, setTextbox] = useState(null);     // { x, y, value } en coordonnées de planche
  const [menu, setMenu] = useState(false);         // menu « Exporter PNG ▾ »
  const [toast, setToast] = useState(null);
  const [bannerOff, setBannerOff] = useState(false); // bandeau « deck changé » masqué

  const stageRef = useRef(null);
  const boardRef = useRef(null);
  const miniRef = useRef(null);
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  const drag = useRef(null);
  const spaceRef = useRef(false);
  const askingRef = useRef(false); // confirmation ouverte : Échap lui revient, la planche reste

  const missing = useMemo(() => (owned && ownedOf ? boardOwnership(lay, ownedOf) : null), [owned, ownedOf, lay]);

  // Annotations chargées (et après une synchro) → état local.
  useEffect(() => { if (open) { setItems(board.items); setUndoStack([]); setBannerOff(false); } }, [open, board.items]);

  const toastTimer = useRef(null);
  const showToast = useCallback((s, ms = 1800) => {
    clearTimeout(toastTimer.current); // un message récent n'est pas effacé par le précédent
    setToast(s);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);

  // Sauvegarde différée (750 ms) à chaque modification.
  const commit = useCallback((next, stack) => {
    setItems(next);
    setUndoStack(stack);
    board.save(next, lay.key);
  }, [board, lay.key]);
  const pushUndo = useCallback((prev) => [...undoStack, prev].slice(-50), [undoStack]);

  const changed = !!(board.rec?.layoutKey && board.rec.layoutKey !== lay.key);

  // ─── Zoom / déplacement ────────────────────────────────────────────────────
  const apply = useCallback((z) => setZoom(z), []);
  const fit = useCallback(() => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return;
    const sc = Math.min(r.width / lay.W, r.height / lay.H) * 0.98;
    apply({ sc, tx: (r.width - lay.W * sc) / 2, ty: (r.height - lay.H * sc) / 2 });
  }, [lay, apply]);
  // « Ajuster » à l'ouverture et si la taille de la planche change — PAS à chaque nouveau rendu
  // du parent (sinon la vue se recentrerait pendant qu’on zoome)
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => { if (open) fitRef.current(); }, [open, lay.W, lay.H]);

  // Netteté : pendant un geste, le plateau est un calque GPU (will-change) — fluide ;
  // 180 ms après, on l'enlève et Chrome redessine les cartes à l'échelle finale
  // (sinon le texte des cartes reste flou quand on zoome).
  const movingTimer = useRef(null);
  const markMoving = useCallback(() => {
    boardRef.current?.classList.add('moving');
    clearTimeout(movingTimer.current);
    movingTimer.current = setTimeout(() => boardRef.current?.classList.remove('moving'), 180);
  }, []);
  useEffect(() => () => clearTimeout(movingTimer.current), []);

  const zoomAt = useCallback((f, cx, cy) => {
    markMoving();
    setZoom((z) => {
      const ns = Math.max(SC_MIN, Math.min(SC_MAX, z.sc * f));
      return { sc: ns, tx: cx - (cx - z.tx) * (ns / z.sc), ty: cy - (cy - z.ty) * (ns / z.sc) };
    });
  }, [markMoving]);

  const toBoard = useCallback((e) => {
    const r = stageRef.current.getBoundingClientRect();
    return [(e.clientX - r.left - zoom.tx) / zoom.sc, (e.clientY - r.top - zoom.ty) / zoom.sc];
  }, [zoom]);

  // ─── Outils ─────────────────────────────────────────────────────────────────
  const setToolState = (t) => { setTool(t); setMenu(false); };

  const onPointerDown = (e) => {
    if (e.target.closest('.pl-mini') || e.target.closest('.pl-banner') || e.target.closest('.pl-textbox')) return;
    stageRef.current.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // pincer (téléphone) : 2 pointeurs = zoom, le milieu du geste reste fixe
      const r = stageRef.current.getBoundingClientRect();
      const [p, q] = [...pointers.current.values()];
      pinch.current = {
        d: Math.hypot(p.x - q.x, p.y - q.y),
        sc: zoom.sc, tx: zoom.tx, ty: zoom.ty,
        mid: { x: (p.x + q.x) / 2 - r.left, y: (p.y + q.y) / 2 - r.top },
      };
      drag.current = null;
      return;
    }
    if (e.button === 1 || tool === 'pan' || spaceRef.current) {
      drag.current = { pan: true, x: e.clientX, y: e.clientY, tx: zoom.tx, ty: zoom.ty };
      return;
    }
    const p = toBoard(e);
    if (tool === 'erase') {
      const del = e.target.closest?.('.pl-del'); // PC : clic direct sur l'élément SVG
      const i = del ? Number(del.dataset.i) : hitTest(items, p, e.pointerType === 'touch' ? 18 / zoom.sc : 0); // doigt : tolérance
      if (i >= 0 && i < items.length) commit(items.filter((_, k) => k !== i), pushUndo(items));
      return;
    }
    if (tool === 'text') {
      setTextbox({ x: Math.round(p[0]), y: Math.round(p[1]), value: '' });
      return;
    }
    drag.current = tool === 'pen' ? { cur: { t: 'pen', c: color, w: width, p: [[Math.round(p[0]), Math.round(p[1])]] } } : { cur: { t: tool, c: color, w: width, a: p, b: p } };
  };

  const onPointerMove = (e) => {
    const pt = pointers.current.get(e.pointerId);
    if (pt) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [p, q] = [...pointers.current.values()];
      const r = stageRef.current.getBoundingClientRect();
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      const mid = { x: (p.x + q.x) / 2 - r.left, y: (p.y + q.y) / 2 - r.top };
      const p0 = pinch.current;
      if (p0.d > 0 && d > 0) {
        markMoving();
        const ns = Math.max(SC_MIN, Math.min(SC_MAX, p0.sc * (d / p0.d)));
        const bMid = { x: (p0.mid.x - p0.tx) / p0.sc, y: (p0.mid.y - p0.ty) / p0.sc };
        apply({ sc: ns, tx: mid.x - bMid.x * ns, ty: mid.y - bMid.y * ns });
      }
      return;
    }
    if (!drag.current) return;
    if (drag.current.pan) {
      markMoving();
      apply({ sc: zoom.sc, tx: drag.current.tx + e.clientX - drag.current.x, ty: drag.current.ty + e.clientY - drag.current.y });
      return;
    }
    const p = toBoard(e);
    if (drag.current.cur.t === 'pen') drag.current.cur.p.push([Math.round(p[0]), Math.round(p[1])]);
    else drag.current.cur.b = p;
    setDraft({ ...drag.current.cur });
  };

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (drag.current && !drag.current.pan && drag.current.cur) {
      const cur = drag.current.cur.t === 'pen' ? { ...drag.current.cur, p: simplifyPath(drag.current.cur.p) } : drag.current.cur;
      if (cur.t === 'pen' && cur.p.length > 1) commit([...items, cur], pushUndo(items));
      else if (cur.t !== 'pen') commit([...items, cur], pushUndo(items));
    }
    drag.current = null;
    setDraft(null);
  };

  const onWheel = (e) => {
    e.preventDefault();
    const r = stageRef.current.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
  };

  const onDblClick = (e) => {
    const card = e.target.closest('.pl-card');
    if (!card || tool !== 'pan') return;
    const r = stageRef.current.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    setZoom((z) => {
      const target = Math.min(r.height * 0.92 / (cr.height / z.sc), SC_MAX); // la carte remplit l'écran
      const bx = (cr.left - r.left - z.tx) / z.sc + cr.width / z.sc / 2;
      const by = (cr.top - r.top - z.ty) / z.sc + cr.height / z.sc / 2;
      return { sc: target, tx: r.width / 2 - bx * target, ty: r.height / 2 - by * target };
    });
  };

  // ─── Clavier (PC) ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (askingRef.current) return;
      if (textbox) {
        if (e.key === 'Escape') setTextbox(null);
        return;
      }
      if (e.key === 'Escape') { onClose?.(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); return; }
      if (e.key === ' ') { spaceRef.current = true; return; }
      const k = e.key.toLowerCase();
      const map = { v: 'pan', b: 'pen', a: 'arrow', c: 'ell', t: 'text', e: 'erase' };
      if (map[k]) setTool(map[k]);
      else if (k === '0') fit();
      else if (k === '+' || k === '=') { const r = stageRef.current?.getBoundingClientRect(); if (r) zoomAt(1.25, r.width / 2, r.height / 2); }
      else if (k === '-') { const r = stageRef.current?.getBoundingClientRect(); if (r) zoomAt(1 / 1.25, r.width / 2, r.height / 2); }
    };
    const onKeyUp = (e) => { if (e.key === ' ') spaceRef.current = false; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); };
  });

  const undo = useCallback(() => {
    setUndoStack((st) => {
      if (!st.length) return st;
      const prev = st[st.length - 1];
      setItems(prev);
      board.save(prev, lay.key);
      return st.slice(0, -1);
    });
  }, [board, lay.key]);

  const clearAll = async () => {
    askingRef.current = true;
    const ok = await ask({ title: t('decks.effacer_les_annotations'), message: t('decks.effacer_toutes_les_annotations_de_ce'), confirmLabel: t('decks.effacer_les_annotations'), destructive: true });
    askingRef.current = false;
    if (ok) commit([], pushUndo(items));
  };

  // ─── Export PNG ─────────────────────────────────────────────────────────────
  const exportPng = async (w) => {
    setMenu(false);
    try {
      const blob = await boardToPngBlob(lay, { width: w, items, missing });
      const path = await saveBlobFile(boardPngName(title), blob);
      showToast(t('meta.image_enregistree', { path }));
    } catch {
      showToast(t('reglages.enregistrement_impossible'));
    }
  };
  const copyImage = async () => {
    setMenu(false);
    try {
      const blob = await boardToPngBlob(lay, { width: lay.W, items, missing });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast(t('decks.image_copiee'));
    } catch {
      showToast(t('valeur.copie_impossible'));
    }
  };

  const toDiscord = async () => {
    setMenu(false);
    try {
      const r = await shareBoardToDiscord(boardPngName(title), (w) => boardToPngBlob(lay, { width: w, items, missing }));
      if (r === 'copied') showToast(t('meta.image_copiee_collez_la_dans_discord'), 8000); // visible au retour de Discord
      else if (r === 'chooser') showToast(t('meta.discord_n_est_pas_installe_choisissez'));
    } catch {
      showToast(t('decks.partage_impossible'));
    }
  };
  // ─── Mini-carte (peinte avec paintBoard + vignettes) ───────────────────────
  useEffect(() => {
    if (!open) return;
    let alive = true;
    (async () => {
      const c = miniRef.current;
      if (!c) return;
      c.height = Math.round(200 * lay.H / lay.W);
      const images = await loadBoardImages(lay, { size: 'thumb' });
      if (!alive) return;
      paintBoard(c.getContext('2d'), lay, { images, missing, items, scale: 200 / lay.W });
    })();
    return () => { alive = false; };
  }, [open, lay, items, missing]);

  const miniRect = (() => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return null;
    const k = 200 / lay.W;
    return {
      left: Math.max(0, -zoom.tx / zoom.sc * k),
      top: Math.max(0, -zoom.ty / zoom.sc * k),
      width: Math.min(200, r.width / zoom.sc * k),
      height: Math.min(200 * lay.H / lay.W, r.height / zoom.sc * k),
    };
  })();

  useBackHandler(open, onClose);

  if (!open || !deck) return null;

  const hint = tool === 'pan'
    ? (layout === 'mobile' ? t('decks.pincer_pour_zoomer_glisser_deplacer') : t('decks.molette_zoom_glisser_deplacer_double'))
    : tool === 'erase'
      ? t('decks.clic_sur_une_annotation_pour_l')
      : tool === 'text'
        ? t('decks.clic_a_l_endroit_du_texte')
        : layout === 'mobile'
          ? t('decks.pincer_pour_zoomer') + ' · ' + t('decks.glisser_pour_dessiner')
          : t('decks.glisser_pour_dessiner_clic_molette');

  const svgItems = [...items, ...(draft ? [draft] : [])];

  return createPortal(
    <div className="pl-viewer" role="dialog" aria-label={navLabelNow('planche')}>
      <div className="pl-bar">
        <span className="pl-ttl" title={title}><LayoutGrid className="w-4 h-4" aria-hidden="true" /> {title}</span>
        <div className="pl-grp" role="group" aria-label={t('decks.outils')}>
          {TOOLS.map(([k, ico, label]) => (
            <button key={k} type="button" className={`pl-tb${tool === k ? ' on' : ''}`} title={label()} onClick={() => setToolState(k)}>
              <span className="pl-ico">{ico}</span>{tool === k ? label() : ''}
            </button>
          ))}
        </div>
        <div className="pl-grp" role="group" aria-label={t('decks.couleurs')}>
          {ANN_COLORS.map(c => (
            <button key={c} type="button" className={`pl-sw${c === color ? ' on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setColor(c)} />
          ))}
          <button type="button" className="pl-tb" title={t('decks.epaisseur')} onClick={() => setWidth(ANN_WIDTHS[(ANN_WIDTHS.indexOf(width) + 1) % ANN_WIDTHS.length])}>{width}px</button>
        </div>
        <div className="pl-grp">
          <button type="button" className="pl-tb" title={t('collection.annuler') + ' (Ctrl+Z)'} onClick={undo} disabled={!undoStack.length}><span className="pl-ico">↶</span></button>
          <button type="button" className="pl-tb" title={t('decks.effacer_les_annotations')} onClick={clearAll}><span className="pl-ico">🗑</span></button>
        </div>
        <span className="pl-grow" />
        <div className="pl-grp">
          <button type="button" className={`pl-tb${owned ? ' on' : ''}`} aria-pressed={owned} onClick={() => setOwned(!owned)}>{owned ? '◉' : '○'} {t('meta.voir_possedes')}</button>
        </div>
        <div className="pl-grp">
          <button type="button" className="pl-tb" onClick={() => { const r = stageRef.current?.getBoundingClientRect(); if (r) zoomAt(1 / 1.25, r.width / 2, r.height / 2); }} aria-label={t('commun.dezoomer')}>−</button>
          <span className="pl-zoomv">{Math.round(zoom.sc * 100)} %</span>
          <button type="button" className="pl-tb" onClick={() => { const r = stageRef.current?.getBoundingClientRect(); if (r) zoomAt(1.25, r.width / 2, r.height / 2); }} aria-label={t('commun.zoomer')}>+</button>
          <button type="button" className="pl-tb" title={t('decks.ajuster')} onClick={fit}>⤢ {t('decks.ajuster')}</button>
        </div>
        <div className="pl-grp">
          <button type="button" className="pl-tb" title={t('decks.envoyer_sur_discord')} onClick={toDiscord}>➤ Discord</button>
          <div className="pl-export">
            <button type="button" className="pl-tb pk" onClick={() => setMenu(!menu)}>⤓ {t('decks.exporter_png')} ▾</button>
            {menu && (
              <div className="pl-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => exportPng(2000)}>{t('decks.png_2000_px')}</button>
                <button type="button" role="menuitem" onClick={() => exportPng(1500)}>{t('decks.png_leger_1500_px')}</button>
                {layout === 'pc' && <button type="button" role="menuitem" onClick={() => exportPng(8000)}>{t('decks.png_hd_8000_px_textes_lisibles')}</button>}
                {layout === 'pc' && <button type="button" role="menuitem" onClick={copyImage}>{t('decks.copier_l_image')}</button>}
              </div>
            )}
          </div>
          <button type="button" className="pl-tb" title={t('collection.fermer') + ' (Échap)'} onClick={onClose}>✕</button>
        </div>
      </div>
      <div
        ref={stageRef}
        className={`pl-stage${tool === 'pan' ? ' pan' : tool === 'pen' || tool === 'arrow' || tool === 'ell' ? ' draw' : tool === 'text' ? ' txt' : ' erase'}`}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDblClick}
      >
        <div
          ref={boardRef}
          className="pl-board"
          style={{
            width: lay.W,
            height: lay.H,
            transform: `translate(${zoom.tx}px, ${zoom.ty}px) scale(${zoom.sc})`,
            background: 'radial-gradient(ellipse at 30% 20%,#1a2740,#0c111c 60%),#0c111c',
          }}
        >
          <div className="pl-hd" style={{ left: lay.title.x, top: lay.title.y }}>
            {lay.title.text}<small>{lay.title.sub}</small>
          </div>
          <div className="pl-panel" style={{ left: lay.panel.x, top: lay.panel.y, width: lay.panel.w, height: lay.panel.h }} />
          {lay.items.map((it) => {
            const m = missing ? (missing.get(it.cardId) || 0) : 0;
            const all = m >= it.qty;
            const cls = `pl-card${it.rot ? ' rot' : ''}${all ? ' miss' : ''}`;
            if (it.rot) {
              return (
                <div key={it.cardId + it.zone} className={cls} data-id={it.cardId}
                  style={{ left: it.x, top: it.y, width: it.w, height: it.h }}>
                  <i style={{ width: it.h, height: it.w, backgroundImage: cardBg(it.cardId) }} />
                </div>
              );
            }
            return (
              <div key={it.cardId + it.zone} className={cls} data-id={it.cardId}
                style={{ left: it.x, top: it.y, width: it.w, height: it.h, backgroundImage: cardBg(it.cardId) }}>
                {it.qty > 1 && <span className="pl-qx">x{it.qty}</span>}
                {m > 0 && <span className="pl-need">−{m}</span>}
              </div>
            );
          })}
          {lay.runes.map(r => (
            <div key={r.cardId} className="pl-rune" style={{ left: r.x, top: r.y }}>
              <span className="pl-dm" style={{ background: DOMAIN_HEX[r.domain] || DOMAIN_HEX.colorless }}>{r.label.slice(0, 2).toUpperCase()}</span>
              {t('decks.x', { domain: r.label, n: r.qty })}
            </div>
          ))}
          {lay.sep && (
            <>
              <div className="pl-sep" style={{ left: 420, top: lay.sep.y, width: lay.W - 420 - 40 }} />
              <div className="pl-sepl" style={{ left: 420 + (lay.W - 420 - 40) / 2, top: lay.sep.y - 16 }}>{t('decks.reserve')}</div>
            </>
          )}
          <div className="pl-wm" style={{ left: lay.footer.x, top: lay.footer.y, transform: 'translateX(-100%)' }}>
            {[lay.footer.text, lay.unknown ? t('decks.cartes_non_reconnues_2', { n: lay.unknown }) : ''].filter(Boolean).join(' · ')}
          </div>
          <svg className="pl-ann" width={lay.W} height={lay.H} viewBox={`0 0 ${lay.W} ${lay.H}`}>
            {svgItems.map((x, i) => (
              <g key={i} dangerouslySetInnerHTML={{ __html: toSvg(x, { del: tool === 'erase', index: i }) }} />
            ))}
          </svg>
          {textbox && (
            <input
              className="pl-textbox"
              style={{ left: textbox.x, top: textbox.y - 34, fontSize: 34, color }}
              autoFocus
              value={textbox.value}
              onChange={(e) => setTextbox({ ...textbox, value: e.target.value.slice(0, 80) })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && textbox.value.trim()) {
                  commit([...items, { t: 'text', c: color, w: width, p: [textbox.x, textbox.y], s: textbox.value.trim() }], pushUndo(items));
                  setTextbox(null);
                } else if (e.key === 'Escape') setTextbox(null);
              }}
              onBlur={() => setTextbox(null)}
              aria-label={t('cartes.texte')}
            />
          )}
        </div>
        {changed && !bannerOff && (
          <div className="pl-banner">
            {t('decks.le_deck_a_change_depuis_tes')}
            <button type="button" onClick={() => { commit([], pushUndo(items)); setBannerOff(true); }}>{t('decks.effacer_les_annotations')}</button>
            <button type="button" onClick={() => setBannerOff(true)}>{t('collection.garder')}</button>
          </div>
        )}
        <div className="pl-hint">{hint}</div>
        <div className="pl-mini" onPointerDown={(e) => {
          const m = e.currentTarget.getBoundingClientRect();
          const r = stageRef.current.getBoundingClientRect();
          const bx = (e.clientX - m.left) / m.width * lay.W;
          const by = (e.clientY - m.top) / m.height * lay.H;
          apply({ sc: zoom.sc, tx: r.width / 2 - bx * zoom.sc, ty: r.height / 2 - by * zoom.sc });
        }}>
          <canvas ref={miniRef} width="200" />
          {miniRect && <i style={miniRect} />}
        </div>
        <div className={`pl-toast${toast ? ' on' : ''}`}>{toast}</div>
      </div>
    </div>,
    document.body,
  );
}
