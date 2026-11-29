/**
 * « Grille » mode screen (maquette scanner.html #d4 PC, mobile.html S4) : the
 * camera with a frame on every card found — green when recognised, orange
 * dashed for the cases still empty of the expected grid — the hint, the setup
 * panel « Détection des cartes » (Auto / Lignes × colonnes) and, once the page
 * is taken, the photo mode's checking screen (PhotoScanView). Logic: useGridScan.js
 * + src/lib/gridScan.js (expected grid: no photo until every case is filled).
 */
import React, { useEffect, useMemo, useState } from 'react';

import { Camera, Zap, LayoutGrid, Check, RotateCcw } from 'lucide-react';

import PhotoScanView from './PhotoScanView.jsx';

import GridSetup from './GridSetup.jsx';

import useGridScan from './useGridScan.js';

import { gridHint, sessionLine, gridSlots, cellLabel } from '../../lib/gridScan.js';

import { useBackHandler } from '../../lib/backButton.js';

import { usePrefs } from '../../lib/uiPrefs.js';

import { tx } from '../../lib/i18n.js';

import { isDesktop } from '../../lib/collectionDB.js';

const GREEN = '#7fd6a4';
const ORANGE = '#ffb84d';
const RED = '#ff8a80';

export default function GridScanView({ camera, photo, header, language, detectorState, showNotification, batchDefaults, onUpdateDefaults, org, copies }) {
  const [prefs, setPrefs] = usePrefs();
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
  const hint = ready ? gridHint(state, count, { expected, holes, settled }) : tx('Chargement de l’IA…');
  const hudCls = state === 'fire' ? 'ok' : 'wait';

  const placeOptions = [
    { value: '', label: tx('Aucun emplacement') },
    ...(org?.boxes.items || []).map(b => ({ value: `box:${b.id}`, label: b.name })),
    ...(org?.decks.items || []).map(d => ({ value: `deck:${d.id}`, label: d.name })),
  ];

  if (g.phase === 'review') {
    return (
      <PhotoScanView
        photo={photo}
        header={header}
        language={language}
        grid={{ title: sessionLine(g.session), onNext: g.next, onRetake: g.retake, expected, binder: g.binder && { ...g.binder, name: box.name } }}
      />
    );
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
                {cellLabel(h.slot, expected.cols)}
              </text>
            </g>
          ))}
        </svg>
      )}
    </>
  );

  const shutterBtn = (
    <button
      onClick={onShutter}
      disabled={!ready || g.phase !== 'aim' || count === 0}
      aria-label={arm ? tx('Prendre quand même ?') : tx('Prendre la page maintenant')}
      title={arm ? tx('Prendre quand même ?') : tx('Prendre la page maintenant')}
      className="w-16 h-16 flex-shrink-0 rounded-full border-4 border-gold-400 bg-rift-900/70 flex items-center justify-center text-gold-400 disabled:opacity-40"
    >
      <Check className="w-7 h-7" />
    </button>
  );

  // ═══ PC (maquette d4) ═══
  if (isDesktop) {
    return (
      <div key="grid" className="flex-1 min-h-0 flex flex-col">
        {header}
        <div className="gr">
          <div className="gview">
            <div className="camview">
              {videoBlock}
              {camera.isActive ? (
                <div className={`hud ${hudCls}`}>{hint}</div>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center bg-rift-900 z-10">
                  <span className="hexagon w-16 h-16 bg-rift-800 flex items-center justify-center"><LayoutGrid className="w-7 h-7 text-gold-400" /></span>
                  <h2 className="h-title text-[19px]">{tx('Scanner une page entière')}</h2>
                  <p className="text-[14px] text-rift-300 max-w-[340px]">
                    {tx('Une page de classeur ou des cartes posées à plat, sans qu’elles se touchent. Placez-les sous la webcam : la photo est prise toute seule quand rien ne bouge, puis vous vérifiez chaque carte.')}
                  </p>
                  {sessionLine(g.session) !== 'Page 1' && <p className="text-[14px] font-bold text-gold-400">{sessionLine(g.session)}</p>}
                  <button onClick={camera.startCamera} className="btn p" style={{ height: 44, padding: '0 20px' }}><Camera className="w-5 h-5" /> {tx('Activer la caméra')}</button>
                  {camera.error && <p className="text-[13px] text-[#ff8a80] max-w-[340px]">{camera.error}</p>}
                </div>
              )}
              {g.phase === 'capture' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50 z-10">
                  <span className="w-12 h-12 border-[3px] border-gold-400 border-t-transparent rounded-full animate-spin" />
                  <span className="px-3 py-1 bg-rift-900/90 text-sm font-bold text-gold-400">{tx('Photo de la page…')}</span>
                </div>
              )}
            </div>
            <div className="cam" style={{ flex: 0 }}>
              <div className="bar">
                <span className="optrow" style={{ flex: '0 0 auto' }}>
                  <span>{sessionLine(g.session)}</span>
                  {g.session.pages > 0 && (
                    <button className="btn sm" onClick={g.finish}>{tx('Terminer la série')}</button>
                  )}
                </span>
                <span className="grow" />
                {missing && (
                  <button className="btn" onClick={grid.passAuto}>{tx('Passer en auto pour cette page')}</button>
                )}
                <button className="btn" onClick={g.retake} disabled={g.phase !== 'aim'}>
                  <RotateCcw className="w-4 h-4" /> {tx('Rescanner la page')}
                </button>
                {camera.hasTorch && (
                  <button onClick={camera.toggleTorch} aria-label={tx('Lampe')} aria-pressed={camera.torchOn}
                    className={`btn ${camera.torchOn ? 'on' : ''}`} style={camera.torchOn ? { borderColor: 'var(--g4)', color: 'var(--g4)' } : undefined}>
                    <Zap className="w-4 h-4" />
                  </button>
                )}
                {arm && missing ? (
                  <button className="btn p" onClick={onShutter}>{tx('Prendre quand même ?')} ({count}/{expected.rows * expected.cols})</button>
                ) : shutterBtn}
              </div>
            </div>
          </div>
          <aside className="gside">
            <GridSetup mode={grid.mode} rows={grid.rows} cols={grid.cols} onMode={grid.setMode} onSize={grid.setSize} view={g.view} />
            {box && (
              <label className="optrow">
                <input type="checkbox" checked={binderOn} onChange={e => setPrefs({ gridBinder: e.target.checked })} className="w-4 h-4 accent-[#c8aa6e]" />
                <span>{binderOn ? tx('Noter la page et la pochette (« {name} »)', { name: box.name }) : tx('Classeur « {name} » non noté', { name: box.name })}</span>
              </label>
            )}
            <div>
              <div className="cap">{tx('Ranger dans')}</div>
              <select className="sel" style={{ width: '100%' }} value={target} onChange={e => onUpdateDefaults?.({ ...batchDefaults, target: e.target.value })}>
                {placeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            {arm && missing && (
              <p className="text-[12.5px] leading-snug" style={{ color: ORANGE }}>
                {tx('Il manque {n} carte{s} sur {total}. Prendre quand même ?', { n: expected.rows * expected.cols - count, s: expected.rows * expected.cols - count > 1 ? 's' : '', total: expected.rows * expected.cols })}
              </p>
            )}
          </aside>
        </div>
      </div>
    );
  }

  // ═══ Téléphone (maquette S4) ═══
  return (
    <div key="grid" className="flex-1 min-h-0 relative overflow-hidden">
      <div className="cam">
        {videoBlock}
        {camera.isActive ? (
          <div className={`ghud ${hudCls}`} style={fixed ? { top: '49%' } : undefined}>{hint}</div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center bg-rift-900 z-10">
            <span className="hexagon w-16 h-16 bg-rift-800 flex items-center justify-center"><LayoutGrid className="w-7 h-7 text-gold-400" /></span>
            <h2 className="h-title text-[19px]">{tx('Scanner une page entière')}</h2>
            <p className="text-[14px] text-rift-300 max-w-[320px]">
              {tx('Une page de classeur ou des cartes posées à plat, sans qu’elles se touchent. Tenez le téléphone au-dessus : la photo est prise toute seule quand rien ne bouge, puis vous vérifiez chaque carte.')}
            </p>
            <button onClick={camera.startCamera} className="btn p" style={{ height: 44, padding: '0 20px' }}><Camera className="w-5 h-5" /> {tx('Activer la caméra')}</button>
            {camera.error && <p className="text-[13px] text-[#ff8a80] max-w-[320px]">{camera.error}</p>}
          </div>
        )}
        {g.phase === 'capture' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50 z-10">
            <span className="w-12 h-12 border-[3px] border-gold-400 border-t-transparent rounded-full animate-spin" />
            <span className="px-3 py-1 bg-rift-900/90 text-sm font-bold text-gold-400">{tx('Photo de la page…')}</span>
          </div>
        )}
      </div>

      <div className="camtop">
        <button className="x" onClick={camera.stopCamera} aria-label={tx('Arrêter le scan')}>✕</button>
        <div className="seg" role="tablist" aria-label={tx('Détection des cartes')}>
          <button className={grid.mode === 'auto' ? 'on' : ''} onClick={() => grid.setMode('auto')}>{tx('Auto')}</button>
          <button className={grid.mode === 'fixed' ? 'on' : ''} onClick={() => grid.setMode('fixed')}>{tx('Lignes × col.')}</button>
        </div>
        <span className="ai"><i />{tx('Grille')}</span>
      </div>

      {camera.isActive && (
        <div className="sheet" style={{ position: 'absolute', maxHeight: fixed ? '46%' : '34%' }}>
          <div className="grab" />
          <h5>{fixed ? tx('Grille attendue') : tx('Détection auto')}<a onClick={g.retake}>⟳ {tx('Rescanner')}</a></h5>
          <div className="sb">
            <GridSetup mode={grid.mode} rows={grid.rows} cols={grid.cols} onMode={grid.setMode} onSize={grid.setSize} view={g.view} mobile showMode={false} />
            {box && (
              <label className="optrow" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--r3)', marginTop: 10 }}>
                <input type="checkbox" checked={binderOn} onChange={e => setPrefs({ gridBinder: e.target.checked })} className="w-4 h-4 accent-[#c8aa6e]" />
                <span>{tx('Noter page et pochette (« {name} »)', { name: box.name })}</span>
              </label>
            )}
          </div>
          <div className="sf">
            {missing && <button className="sec2" onClick={grid.passAuto}>{tx('Passer en auto')}</button>}
            <button
              className="go"
              disabled={!ready || g.phase !== 'aim' || count === 0 || blocked}
              onClick={onShutter}
            >
              {arm && missing ? tx('Prendre quand même ?') : tx('Prendre la page maintenant')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
