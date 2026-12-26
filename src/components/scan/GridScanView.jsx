/**
 * « Scanner une page de classeur » (PC et téléphone) : on règle la page (PageSetup), la
 * caméra encadre les cartes et prend la photo quand rien ne bouge — ou on choisit une photo
 * déjà prise —, puis on vérifie et on range (PageReview). Logic: useGridScan.js
 * + src/lib/gridScan.js (expected grid: no photo until every case is filled).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Camera, ChevronLeft, ImagePlus, X, Zap } from 'lucide-react';

import PageReview from './PageReview.jsx';

import PageSetup, { PageNumber } from './PageSetup.jsx';

import useGridScan from './useGridScan.js';

import { gridHint, sessionLine, gridSlots } from '../../lib/gridScan.js';

import { useBackHandler } from '../../lib/backButton.js';

import { usePrefs } from '../../lib/uiPrefs.js';

import { requestOpen } from '../../lib/navRequest.js';

import { t } from '../../lib/i18n.js';

import { usePcInterface } from '../../lib/pcInterface.js';
import '../../styles/scanner-page.css';

const GREEN = '#7fd6a4';
const ORANGE = '#ffb84d';
const RED = '#ff8a80';

export default function GridScanView({ camera, photo, onExit = null, detectorState, showNotification, batchDefaults, onUpdateDefaults, org, copies }) {
  const [prefs, setPrefs] = usePrefs();
  const fileRef = useRef(null);
  // Binder (step 3): « Ranger dans » a box → each card also gets its page and pocket
  const target = batchDefaults?.target || '';
  const box = target.startsWith('box:') ? org?.boxes.byId.get(target.slice(4)) : null;
  const binderOn = !!box && prefs.gridBinder !== false;
  const g = useGridScan({ camera, photo, showNotification, binder: binderOn ? { boxId: box.id, copies } : null });
  useBackHandler(g.phase === 'review', g.retake);

  const { state, count, boxes, W, H, holes, settled, expected } = g.view;
  const grid = g.grid;
  const fixed = !!expected;
  const ready = detectorState === 'ready';

  // « Prendre quand même ? » : en grille fixée incomplète, un premier appui arme, le second prend la photo
  const [arm, setArm] = useState(false);
  useEffect(() => {
    if (!arm) return undefined;
    const t = setTimeout(() => setArm(false), 3500);
    return () => clearTimeout(t);
  }, [arm]);
  const missing = fixed && state === 'missing' && (holes?.length || 0) > 0;
  const blocked = fixed && missing && !arm;
  const onShutter = () => {
    if (blocked) { setArm(true); return; }
    setArm(false);
    g.capture();
  };

  // Les cases vides de la grille attendue, avec une position estimée (cadre orange « recherche… »)
  const holeRects = useMemo(() => {
    if (!fixed || !holes?.length || !boxes.length || !W) return [];
    const { slots, cols } = gridSlots(boxes);
    const expCols = expected.cols;
    const colOf = (i) => (slots[i] - 1) % cols;
    const rowOf = (i) => Math.floor((slots[i] - 1) / cols);
    const mean = (arr) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : null);
    const ws = boxes.map(b => b.w).sort((a, b) => a - b);
    const hs = boxes.map(b => b.h).sort((a, b) => a - b);
    const mw = ws[Math.floor(ws.length / 2)] || 100;
    const mh = hs[Math.floor(hs.length / 2)] || 140;
    return holes.map((slot) => {
      const r = Math.floor((slot - 1) / expCols);
      const c = (slot - 1) % expCols;
      const cx = mean(boxes.filter((_, i) => colOf(i) === c).map(b => b.cx)) ?? mean(boxes.map(b => b.cx));
      const cy = mean(boxes.filter((_, i) => rowOf(i) === r).map(b => b.cy)) ?? mean(boxes.map(b => b.cy));
      return { cx, cy, w: mw, h: mh, slot };
    });
  }, [boxes, holes, fixed, expected, W]);

  const boxColor = state === 'toomany' ? RED : GREEN;
  const hint = ready ? gridHint(state, count, { expected, holes, settled }) : t('scanner.chargement_de_l_ia');
  const hudCls = state === 'fire' ? 'ok' : 'wait';

  // un classeur sans taille de page prend celle qu'on vient de scanner
  const keepSize = () => {
    if (binderOn && grid.expected && !(box.pageRows > 0 && box.pageCols > 0)) org.boxes.save({ ...box, kind: 'binder', pageRows: grid.expected.rows, pageCols: grid.expected.cols });
  };
  const finishBox = () => {
    keepSize();
    g.done();
    if (box) requestOpen(usePcInterface ? { kind: 'box', id: box.id } : { kind: 'more', id: 'boxes', box: box.id });
  };
  const chooseBox = (id) => {
    onUpdateDefaults?.({ ...batchDefaults, target: id ? `box:${id}` : '' });
    const b = id && org.boxes.byId.get(id);
    if (b?.pageRows > 0 && b?.pageCols > 0) setPrefs({ gridMode: 'fixed', gridRows: b.pageRows, gridCols: b.pageCols });
  };

  if (g.phase === 'review') {
    return <PageReview photo={photo} box={box} binder={g.binder} expected={expected || grid.expected} onNext={() => { keepSize(); g.next(); }} onDone={finishBox} onRetake={g.retake} />;
  }

  // ─── Visée ───
  const videoBlock = (
    <>
      <video
        ref={camera.videoRef}
        className={`absolute inset-0 w-full h-full ${camera.isActive ? '' : 'invisible'}`}
        poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
        playsInline
        muted
        autoPlay
      />
      {camera.isActive && W > 0 && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {boxes.map((b, i) => {
            const pts = (b.kp || [[b.cx - b.w / 2, b.cy - b.h / 2], [b.cx + b.w / 2, b.cy - b.h / 2], [b.cx + b.w / 2, b.cy + b.h / 2], [b.cx - b.w / 2, b.cy + b.h / 2]]);
            return (
              <polygon
                key={i}
                points={pts.map(p => p.join(',')).join(' ')}
                fill={`${boxColor}26`}
                stroke={boxColor}
                strokeWidth={Math.max(2, W / 260)}
                strokeLinejoin="round"
              />
            );
          })}
          {holeRects.map(h => (
            <g key={`h${h.slot}`}>
              <rect
                x={h.cx - h.w / 2} y={h.cy - h.h / 2} width={h.w} height={h.h}
                fill="none" stroke={ORANGE} strokeWidth={Math.max(2, W / 300)} strokeDasharray={`${W / 90} ${W / 140}`}
                opacity={settled ? 1 : 0.75}
              />
              <text x={h.cx - h.w / 2} y={h.cy - h.h / 2 - 6} fill={ORANGE} fontSize={Math.max(11, W / 55)} fontWeight="800">
                {h.slot}
              </text>
            </g>
          ))}
        </svg>
      )}
    </>
  );

  const shotLabel = arm ? t('scanner.prendre_quand_meme') : t('scanner.prendre_la_photo');
  const setup = (
    <PageSetup grid={grid} boxes={org?.boxes.items || []} copies={copies || []} boxId={box?.id || null} onBox={chooseBox}
      keep={binderOn} onKeep={v => setPrefs({ gridBinder: v })} />
  );
  const fileInput = <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; g.importFile(f); }} />;
  const pickFile = <button type="button" className="btn-secondary" disabled={!ready} onClick={() => fileRef.current?.click()}><ImagePlus className="w-4 h-4" /> {t('scanner.choisir_une_photo')}</button>;
  const openCamera = <button type="button" className="btn-primary" onClick={camera.startCamera}><Camera className="w-4 h-4" /> {t('scanner.ouvrir_la_camera')}</button>;
  const shot = <button type="button" className="btn-primary" disabled={!ready || g.phase !== 'aim' || count === 0} onClick={onShutter}><Camera className="w-4 h-4" /> {shotLabel}</button>;
  const taking = g.phase === 'capture' && <div className="pg-taking" role="status">{t('scanner.photo_de_la_page')}</div>;
  const series = g.session.pages > 0 && (
    <p className="pg-series">{sessionLine(g.session)} <button type="button" className="btn-ghost" onClick={g.finish}>{t('scanner.terminer_la_serie')}</button></p>
  );
  const missingNote = missing && (
    <p className="pg-miss">{hint} <button type="button" className="btn-ghost" onClick={grid.passAuto}>{t('scanner.passer_en_auto_pour_cette_page')}</button></p>
  );

  // ═══ PC : la caméra à gauche, les réglages à droite ═══
  if (usePcInterface) {
    return (
      <div className="pg">
        {fileInput}
        <div className="pg-view">
          {videoBlock}
          {camera.isActive ? <div className={`pg-hud ${hudCls}`} role="status">{hint}</div> : (
            <div className="pg-idle">
              <span className="pg-ghost" style={{ '--c': grid.cols }} aria-hidden="true">{Array.from({ length: grid.rows * grid.cols }, (_, i) => <i key={i}>{i + 1}</i>)}</span>
              <p>{t('scanner.mets_la_page_a_plat')}</p>
              {camera.error && <p className="warn">{camera.error}</p>}
            </div>
          )}
          {taking}
        </div>
        <aside className="pg-side">
          <h2>{t('scanner.scanner_une_page_de_classeur')}</h2>
          {setup}
          {series}{missingNote}
          <footer>
            {g.binder && <PageNumber binder={g.binder} />}
            <span className="grow" />
            {camera.hasTorch && camera.isActive && <button type="button" className="btn-secondary" aria-label={t('scanner.lampe')} aria-pressed={camera.torchOn} onClick={camera.toggleTorch}><Zap className="w-4 h-4" /></button>}
            {pickFile}
            {camera.isActive ? shot : openCamera}
          </footer>
        </aside>
      </div>
    );
  }

  // ═══ Téléphone : les réglages d'abord, puis la caméra en grand ═══
  if (!camera.isActive) {
    return (
      <div className="pg mob">
        {fileInput}
        <video ref={camera.videoRef} hidden playsInline muted />
        <div className="pg-side">
          <header>
            {onExit && <button type="button" className="btn-ghost" aria-label={t('scanner.retour_au_scanner')} onClick={onExit}><ChevronLeft /></button>}
            <h2>{t('scanner.scanner_une_page')}</h2>
          </header>
          {setup}
          {g.binder && <PageNumber binder={g.binder} />}
          {series}
          {camera.error && <p className="warn">{camera.error}</p>}
          <footer>{pickFile}{openCamera}</footer>
        </div>
      </div>
    );
  }
  return (
    <div className="pg mob live">
      <header>
        <button type="button" className="btn-ghost" aria-label={t('scanner.arreter_le_scan')} onClick={camera.stopCamera}><X /></button>
        <div><h2>{t('scanner.scanner_une_page')}</h2><p>{box ? `${box.name}${g.binder ? ` · ${t('boites.page_n', { n: g.binder.page })}` : ''}` : sessionLine(g.session)}</p></div>
        {camera.hasTorch && <button type="button" className="btn-secondary" aria-label={t('scanner.lampe')} aria-pressed={camera.torchOn} onClick={camera.toggleTorch}><Zap className="w-4 h-4" /></button>}
      </header>
      <div className="pg-view">{videoBlock}<div className={`pg-hud ${hudCls}`} role="status">{hint}</div>{taking}</div>
      <footer><button type="button" className="btn-secondary" onClick={camera.stopCamera}>{t('scanner.regler_la_page')}</button>{shot}</footer>
    </div>
  );
}
