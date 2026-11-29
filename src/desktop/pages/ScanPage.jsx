import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DetectorStatus from '../../components/scanner/DetectorStatus.jsx';
import {
  ImagePlus, Camera, Search, Loader2, Check, AlertCircle, ChevronsRight, X, Plus, RotateCcw, Image as ImageIcon, LayoutGrid,
} from 'lucide-react';
import GridScanView from '../../components/scan/GridScanView.jsx';
import usePhotoScan from '../../components/scan/usePhotoScan.js';
import ScannerCamera from '../../components/scanner/ScannerCamera.jsx';
import ScanResultCard from '../../components/scanner/ScanResultCard.jsx';
import ScanSession from '../../components/scanner/ScanSession.jsx';
import PendingRow from '../../components/scanner/PendingRow.jsx';
import LanguageToggle from '../../components/scanner/LanguageToggle.jsx';
import DetectionCanvas, { DETECTION_COLORS } from '../../components/identify/DetectionCanvas.jsx';
import CardDetailPanel from '../../components/identify/CardDetailPanel.jsx';
import ThemedSelect from '../../components/common/ThemedSelect.jsx';
import CardPicker from '../../components/organize/CardPicker.jsx';
import useReliquary from '../../components/collection/useReliquary.jsx';
import { loadImageFile, detectCards, rematchCorners, resolveMatchCardData, isAcceptedDetection, learnFromDetections } from '../../lib/photoScan.js';
import { isSameStack, getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { euro, unitPrice, usePrices } from '../../lib/prices.js';
import { getScanStats } from '../../lib/scanStats.js';
import { usePrefs } from '../../lib/uiPrefs.js';
import { tx } from '../../lib/i18n.js';

const NO_OWNED = new Map();
let nextId = 1;

/**
 * PC scanner (maquette scanner.html) : modes Webcam · Photos · Grille dans
 * l'en-tête, pastille IA, langue EN·FR·CN, « Ranger dans », « Chercher une
 * carte ». La vue Session est une vue du mode Webcam (activée d'office avec
 * « Mains libres »). La liste « À ajouter » reste à droite ; rien n'entre dans
 * la collection avant « Tout ajouter à la collection ».
 */
export default function ScanPage(props) {
  const {
    camera, detection, onSnapScan, scanFeedback, onUndoScan, onCorrectScan, onConfirmDuplicate, onDismissScan,
    onUpdatePending, onManualAdd, onClearScan, pendingCards, onConfirmPending, onConfirmAllPending, onRemovePending, onClearPending,
    onAddCardsToExport, showNotification, batchDefaults, onUpdateDefaults, org, autoScanEnabled, onToggleAutoScan, handsFree = null,
    onAddCardToExport, onAddCardsToCollection, copies,
    scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard,
  } = props;
  const [mode, setMode] = useState('photos');
  const [sessionOn, setSessionOn] = useState(false);
  const [searching, setSearching] = useState(false);
  const [checked, setChecked] = useState(new Set());
  const [prefs, setPrefs] = usePrefs();
  const prices = usePrices();
  // « Grille » (same as the phone): a binder page or cards on a table under the webcam; the page checked is added to the collection
  const gridPhoto = usePhotoScan({ showNotification, onAddCardToExport, onAddCardsToExport: onAddCardsToCollection, batchDefaults });

  // Zoom PC (vignette de la liste « À ajouter »)
  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage: batchDefaults.language });
  const zoomList = useMemo(() => pendingCards.map(c => c.cardData.id), [pendingCards]);

  // « Tu en as n » dans la vue Session
  const owned = useMemo(() => {
    const m = new Map();
    for (const c of copies || []) {
      const e = m.get(c.cardId) || { quantity: 0 };
      e.quantity += c.quantity || 0;
      m.set(c.cardId, e);
    }
    return m;
  }, [copies]);

  // La vue Session s'active d'office quand on passe en mains libres
  useEffect(() => { if (handsFree?.enabled) setSessionOn(true); }, [handsFree?.enabled]);

  // Les cases cochées qui disparaissent sont retirées
  useEffect(() => {
    setChecked(prev => {
      if (!prev.size) return prev;
      const next = new Set([...prev].filter(i => i < pendingCards.length));
      return next.size === prev.size ? prev : next;
    });
  }, [pendingCards.length]);

  const switchMode = (m) => {
    if (m === mode) return;
    const wasActive = camera.isActive;
    camera.stopCamera();
    // the single-card automatic scan would compete with the grid for the same webcam
    if (m === 'grid' && autoScanEnabled) onToggleAutoScan();
    setMode(m);
    if (wasActive && (m === 'webcam' || m === 'grid')) camera.startCamera();
  };
  // Leaving the page turns the webcam off
  useEffect(() => () => camera.stopCamera(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const placeOptions = [
    { value: '', label: tx('Aucun emplacement') },
    ...org.boxes.items.map(b => ({ value: `box:${b.id}`, label: b.name, group: tx('Boîtes') })),
    ...org.decks.items.map(d => ({ value: `deck:${d.id}`, label: d.name, group: 'Decks' })),
  ];
  const ds = detection.detectorState;
  const ai = ds === 'ready' ? [tx('IA prête'), 'var(--ok)'] : ds === 'error' ? [tx('Erreur de l’IA'), 'var(--dn)'] : [tx('Chargement de l’IA…'), 'var(--g4)'];

  const sStats = getScanStats().session;
  const firstTry = sStats.scans > 0 ? Math.round((100 * sStats.success) / sStats.scans) : 100;
  const valueAdded = pendingCards.reduce((s, c) => s + (unitPrice(prices, c.cardData.id, !!c.foil) || 0) * c.quantity, 0);

  const modeLabel = mode === 'webcam' ? (sessionOn ? tx('session en cours') : tx('webcam')) : mode === 'grid' ? tx('grille · page de classeur ou plusieurs cartes') : tx('photos');

  const confirmChecked = () => {
    const list = [...checked].sort((a, b) => b - a);
    if (list.length) { for (const i of list) onConfirmPending(i); setChecked(new Set()); }
    else onConfirmAllPending();
  };

  return (
    <div className="scanp flex-1 min-h-0 flex flex-col">
      {/* En-tête (maquette .ph) */}
      <header className="ph">
        <h2>{tx('Scanner')}<small>{modeLabel}</small></h2>
        <span className="ai"><i />{ai[0]}</span>
        <span className="grow" />
        {mode === 'webcam' && sessionOn && (
          <div className="counters">
            <div className="kpi"><small>{tx('Cette session')}</small><b>{pendingCards.length} {tx('cartes')}</b></div>
            <div className="kpi"><small>{tx('Valeur ajoutée')}</small><b className="up">+{euro(valueAdded)}</b></div>
            <div className="kpi"><small>{tx('Justes du 1er coup')}</small><b>{firstTry} %</b></div>
          </div>
        )}
        <div className="seg" role="tablist" aria-label={tx('Mode de scan')} data-help="scan.modes">
          <button role="tab" aria-selected={mode === 'webcam'} className={mode === 'webcam' ? 'on' : ''} onClick={() => switchMode('webcam')}><Camera className="w-4 h-4" /> {tx('Webcam')}</button>
          <button role="tab" aria-selected={mode === 'photos'} className={mode === 'photos' ? 'on' : ''} onClick={() => switchMode('photos')}><ImageIcon className="w-4 h-4" /> {tx('Photos')}</button>
          <button role="tab" aria-selected={mode === 'grid'} className={mode === 'grid' ? 'on' : ''} onClick={() => switchMode('grid')} title={tx('Grille : une page de classeur ou plusieurs cartes')}><LayoutGrid className="w-4 h-4" /> {tx('Grille')}</button>
        </div>
        <span data-help="scan.lang"><LanguageToggle value={batchDefaults.language} onChange={(language) => onUpdateDefaults({ ...batchDefaults, language })} /></span>
        <div className="flex items-center gap-2" data-help="scan.place" style={{ border: '1px solid #c8a84e33', padding: '0 6px 0 10px', height: 34, background: '#0a1220aa' }}>
          <span style={{ fontSize: 12, color: 'var(--r5)' }}>{tx('Ranger dans')}</span>
          <ThemedSelect value={batchDefaults.target || ''} options={placeOptions}
            onChange={(v) => onUpdateDefaults({ ...batchDefaults, target: v })}
            label={tx('Ranger les cartes scannées dans')} className="min-w-0" buttonClassName="text-sm font-bold text-gold-400" />
        </div>
        <button data-help="scan.search" className="btn" onClick={() => { onClearScan(); setSearching(true); }} title={tx('Carte non reconnue ? La chercher par son nom')}>
          <Search className="w-4 h-4" /> {tx('Chercher une carte')}
        </button>
      </header>
      {ds !== 'ready' && <div style={{ padding: '10px 28px 0' }}><DetectorStatus detection={detection} /></div>}

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 flex flex-col">
          {mode === 'photos' ? (
            <PhotosMode language={batchDefaults.language} onAddCards={onAddCardsToExport} showNotification={showNotification} detectorReady={ds === 'ready'} onZoom={(id) => zoom.open(id)} />
          ) : mode === 'grid' ? (
            <GridScanView camera={camera} photo={gridPhoto} header={null} language={batchDefaults.language} detectorState={ds}
              showNotification={showNotification} batchDefaults={batchDefaults} onUpdateDefaults={onUpdateDefaults} org={org} copies={copies} />
          ) : sessionOn ? (
            <ScanSession
              pendingCards={pendingCards} onUpdatePending={onUpdatePending} onConfirmAll={onConfirmAllPending}
              batchDefaults={batchDefaults} onUpdateDefaults={onUpdateDefaults} org={org} owned={owned}
              autoScanEnabled={autoScanEnabled} onToggleAutoScan={onToggleAutoScan}
              handsFree={handsFree} scanSounds={!!prefs.scanSounds} onToggleSounds={() => setPrefs({ scanSounds: !prefs.scanSounds })}
              onSnapScan={onSnapScan} onManualAdd={() => { onClearScan(); setSearching(true); }}
              onZoom={(id) => zoom.open(id, { list: zoomList })} camera={camera}
            />
          ) : (
            <div className="cam">
              <div className="view">
                <ScannerCamera
                  videoRef={camera.videoRef}
                  isActive={camera.isActive}
                  error={camera.error}
                  isProcessing={detection.isProcessing}
                  lastDetection={detection.lastDetection}
                  onStartCamera={camera.startCamera}
                  onUseUpload={() => switchMode('photos')}
                  onStopCamera={camera.stopCamera}
                  onToggleFacing={camera.toggleFacing}
                  onSnapScan={onSnapScan}
                  detectorState={detection.detectorState}
                  hasTorch={camera.hasTorch}
                  torchOn={camera.torchOn}
                  onToggleTorch={camera.toggleTorch}
                  autoScanEnabled={autoScanEnabled}
                  onToggleAutoScan={onToggleAutoScan}
                  handsFree={handsFree}
                  scanPhase={scanFeedback?.phase || 'idle'}
                  scanAt={scanFeedback?.at}
                  frameCls="frame"
                  lineCls="scanline"
                >
                  <ScanResultCard
                    feedback={scanFeedback}
                    listQty={scanFeedback?.candidate ? pendingCards.filter(c => isSameStack(c, scanFeedback.candidate)).reduce((n, c) => n + c.quantity, 0) : 0}
                    language={batchDefaults.language}
                    onUndo={onUndoScan}
                    onCorrect={onCorrectScan}
                    onConfirmDuplicate={onConfirmDuplicate}
                    onDismiss={onDismissScan}
                  />
                </ScannerCamera>
                {/* Bandeau vert « ✓ nom · prix » sous le cadre (maquette d1) */}
                {camera.isActive && scanFeedback?.phase === 'success' && scanFeedback.result?.cardData && (
                  <div className="found">
                    ✓ {getLocalizedName(scanFeedback.result.cardData, displayLanguage(batchDefaults.language))} · {euro(unitPrice(prices, scanFeedback.result.cardData.id))}
                  </div>
                )}
              </div>
              <div className="bar">
                <button className="btn" onClick={camera.stopCamera}><X className="w-4 h-4" /> {tx('Arrêter la webcam')}</button>
                <div className="seg" role="tablist" aria-label={tx('Vue webcam')}>
                  <button className={!sessionOn ? 'on' : ''} aria-selected={!sessionOn} onClick={() => setSessionOn(false)}>{tx('Caméra + liste')}</button>
                  <button className={sessionOn ? 'on' : ''} aria-selected={sessionOn} onClick={() => setSessionOn(true)}>{tx('Session')}</button>
                </div>
                <span className="optrow" style={{ flex: '0 0 auto' }}>{tx('Scan automatique')} <button className={`tg ${autoScanEnabled ? 'on' : ''}`} onClick={onToggleAutoScan} aria-label={tx('Scan automatique')} aria-pressed={autoScanEnabled} /></span>
                {handsFree && (
                  <span className="optrow" style={{ flex: '0 0 auto' }}>{tx('Mains libres')} <button className={`tg ${handsFree.enabled ? 'on' : ''}`} onClick={handsFree.toggle} aria-label={tx('Mains libres')} aria-pressed={handsFree.enabled} /></span>
                )}
                <span className="grow" />
                <button className="btn" onClick={() => { onClearScan(); setSearching(true); }}>{tx('Carte non reconnue ? La chercher')}</button>
              </div>
            </div>
          )}
        </div>

        <PendingPanel pendingCards={pendingCards} checked={checked} setChecked={setChecked} onUpdate={onUpdatePending} onRemove={onRemovePending}
          onConfirm={confirmChecked} onClear={onClearPending} batchDefaults={batchDefaults} onUpdateDefaults={onUpdateDefaults}
          placeOptions={placeOptions} onZoom={(id) => zoom.open(id, { list: zoomList })} width={mode === 'photos' ? 360 : 400} />
      </div>

      {searching && (
        <CardPicker title={tx('Ajouter une carte à la main')} ownedByCard={NO_OWNED}
          onPick={(c) => { onManualAdd(c); setSearching(false); }} onClose={() => setSearching(false)} />
      )}
      {zoom.element}
    </div>
  );
}

// ─── « À ajouter », toujours visible à droite (maquette .queue) ──────────
function PendingPanel({ pendingCards, checked, setChecked, onUpdate, onRemove, onConfirm, onClear, batchDefaults, onUpdateDefaults, placeOptions, onZoom, width = 400 }) {
  const total = pendingCards.reduce((n, c) => n + c.quantity, 0);
  const toggle = (i) => setChecked(prev => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const nAdd = checked.size ? [...checked].reduce((s, i) => s + (pendingCards[i]?.quantity || 0), 0) : total;
  return (
    <aside data-help="scan.pending" className="queue" style={{ width, flexShrink: 0 }}>
      <div className="hd">
        <h3>{tx('À ajouter')} <span className="hexb">{pendingCards.length}</span>
          <small>{total} {tx('carte')}{total > 1 ? 's' : ''} · {tx('décoche celles à ne pas ajouter')}</small>
        </h3>
      </div>
      <div className="scroll">
        {pendingCards.length === 0 ? (
          <div style={{ padding: '40px 22px', textAlign: 'center' }}>
            <p style={{ fontSize: 13, color: 'var(--r3)' }}>{tx('La liste est vide')}</p>
            <p style={{ fontSize: 11.5, color: 'var(--r5)', marginTop: 4 }}>{tx('Les cartes reconnues sur vos photos ou à la webcam arrivent ici. Vous pouvez y changer la langue, l’état, le foil ou la quantité avant de les ajouter.')}</p>
          </div>
        ) : pendingCards.map((card, index) => (
          <PendingRow key={`${card.cardData.id}-${card.language}-${card.scanTimestamp}`} card={card} index={index}
            onUpdate={onUpdate} onRemove={onRemove} onZoom={onZoom}
            checked={checked.has(index)} onToggleCheck={() => toggle(index)} />
        ))}
      </div>
      <div className="ft">
        <div className="cap" style={{ margin: 0 }}>{tx('Ranger dans')}</div>
        <select className="sel" style={{ width: '100%' }} value={batchDefaults.target || ''} onChange={e => onUpdateDefaults({ ...batchDefaults, target: e.target.value })}>
          {placeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button className="btn p" onClick={onConfirm} disabled={!pendingCards.length}>
          <ChevronsRight className="w-4 h-4" /> {tx('Tout ajouter à la collection ({n})', { n: nAdd })}
        </button>
        <button className="btn sm" onClick={onClear} disabled={!pendingCards.length}>{tx('Vider la liste')}</button>
      </div>
    </aside>
  );
}

// ─── Photos : dépôt + grille de 2 (maquette d2) ───────────────────────────
function PhotosMode({ language, onAddCards, showNotification, detectorReady, onZoom }) {
  const [queue, setQueue] = useState([]); // { id, name, url, status, image, original, detections, checked, selected }
  const [currentId, setCurrentId] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [batch, setBatch] = useState(null); // { done, total } while « Tout analyser et ajouter » runs
  const inputRef = useRef(null);
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const patch = useCallback((id, p) => setQueue(q => q.map(it => (it.id === id ? { ...it, ...(typeof p === 'function' ? p(it) : p) } : it))), []);

  const analyze = useCallback(async (item) => {
    patch(item.id, { status: 'analyzing' });
    try {
      const { image, original } = item.image ? item : await loadImageFile(item.file);
      const detections = await detectCards(image, original);
      const result = { status: detections.length ? 'done' : 'empty', image, original, detections, // Doubtful matches are not pre-checked: the user confirms them.
      checked: new Set(detections.map((d, i) => (isAcceptedDetection(d) ? i : -1)).filter(i => i >= 0)), selected: detections.length ? 0 : null };
      patch(item.id, result);
      return { ...item, ...result };
    } catch (err) {
      console.error('[ScanPage] analyse failed:', err);
      patch(item.id, { status: 'error' });
      return null;
    }
  }, [patch]);

  const addFiles = (files) => {
    const imgs = [...files].filter(f => f.type.startsWith('image/'));
    if (!imgs.length) return;
    const items = imgs.map(file => ({ id: nextId++, file, name: file.name, url: URL.createObjectURL(file), status: 'waiting' }));
    setQueue(q => [...q, ...items]);
    if (!currentId) setCurrentId(items[0].id);
  };

  const current = queue.find(it => it.id === currentId) || null;
  // Analyse the photo being looked at
  useEffect(() => {
    if (current && current.status === 'waiting' && detectorReady) analyze(current);
  }, [current?.id, current?.status, detectorReady, analyze]); // eslint-disable-line react-hooks/exhaustive-deps

  const cardsOf = (it, onlyChecked = true) => (it.detections || [])
    .filter((_, i) => !onlyChecked || it.checked?.has(i))
    .map(resolveMatchCardData).filter(Boolean);
  // The AI learns the cards it got wrong / was unsure about, once added.
  const learnOf = (it) => learnFromDetections((it.detections || []).filter((_, i) => it.checked?.has(i)));

  const goNext = () => {
    const i = queue.findIndex(it => it.id === currentId);
    const next = queue.slice(i + 1).find(it => it.status !== 'added') || queue.find(it => it.status !== 'added' && it.id !== currentId);
    setCurrentId(next ? next.id : currentId);
  };

  const addCurrent = () => {
    const cards = cardsOf(current);
    if (!cards.length) return;
    onAddCards(cards);
    learnOf(current);
    patch(current.id, { status: 'added' });
    goNext();
  };

  const addAll = async () => {
    const todo = queueRef.current.filter(it => it.status !== 'added');
    setBatch({ done: 0, total: todo.length });
    let added = 0;
    for (let k = 0; k < todo.length; k++) {
      let it = queueRef.current.find(x => x.id === todo[k].id);
      if (!it) continue;
      if (!it.detections) it = await analyze(it);
      const cards = it ? cardsOf(it) : [];
      if (cards.length) { onAddCards(cards); learnOf(it); patch(it.id, { status: 'added' }); added += cards.length; }
      setBatch({ done: k + 1, total: todo.length });
    }
    setBatch(null);
    showNotification(tx('{added} carte{v1} ajoutée{v2} à la liste', { added, v1: added > 1 ? 's' : '', v2: added > 1 ? 's' : '' }), 'success');
  };

  const removeItem = (id) => {
    setQueue(q => q.filter(it => it.id !== id));
    if (id === currentId) setCurrentId(queue.find(it => it.id !== id)?.id || null);
  };

  const onDrop = (e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); };
  const fileInput = (
    <input ref={inputRef} type="file" accept="image/*" multiple className="hidden"
      onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
  );

  const toAdd = queue.filter(it => it.status !== 'added').length;

  if (!queue.length) {
    return (
      <div className="flex-1 p-6 flex" onDragOver={e => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}>
        <div className="dropz" style={{ margin: 0, flex: 1, borderColor: dragOver ? 'var(--g4)' : undefined, alignItems: 'center', justifyContent: 'center' }}>
          <span className="big">⇪</span>
          <div>
            <b>{tx('Glisse tes photos ici')}</b>
            <p>{tx('Une ou plusieurs photos, avec une ou plusieurs cartes sur chacune (une page de classeur aussi).')}</p>
          </div>
          <span className="grow" />
          <button className="btn" onClick={() => inputRef.current?.click()}><ImagePlus className="w-4 h-4" /> {tx('Choisir des photos')}</button>
          {fileInput}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col scroll" onDragOver={e => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}>
      <div className="dropz" style={{ borderColor: dragOver ? 'var(--g4)' : undefined }}>
        <span className="big">⇪</span>
        <div>
          <b>{tx('Glisse tes photos ici')}</b>
          <p>{tx('Une ou plusieurs photos, avec une ou plusieurs cartes sur chacune (une page de classeur aussi).')}</p>
        </div>
        <span className="grow" />
        <button className="btn" onClick={() => inputRef.current?.click()}><Plus className="w-4 h-4" /> {tx('Choisir des photos')}</button>
        {fileInput}
        <button className="btn p" onClick={addAll} disabled={!!batch || !toAdd || !detectorReady}>
          {batch ? <><Loader2 className="w-4 h-4 animate-spin" /> {batch.done} / {batch.total}</> : <><ChevronsRight className="w-4 h-4" /> {tx('Tout analyser et ajouter ({n})', { n: toAdd })}</>}
        </button>
      </div>

      <div className="photos">
        {queue.map(it => (
          <div key={it.id} className="photo" style={{ cursor: 'pointer', outline: it.id === currentId ? '2px solid var(--g4)' : undefined }} onClick={() => setCurrentId(it.id)}>
            <img className="fill" src={it.url} alt="" loading="lazy" />
            {it.image && (it.detections || []).map((d, i) => {
              const W = it.image.naturalWidth || it.image.width;
              const H = it.image.naturalHeight || it.image.height;
              const ok = d.activeCardId || isAcceptedDetection(d);
              const cd = resolveMatchCardData(d);
              return (
                <div key={i} className={`box ${ok ? '' : 'q'}`}
                  style={{ left: `${((d.cx - d.w / 2) / W) * 100}%`, top: `${((d.cy - d.h / 2) / H) * 100}%`, width: `${(d.w / W) * 100}%`, height: `${(d.h / H) * 100}%` }}>
                  <span>{ok ? (cd ? cd.name.split(',')[0] : '…') : tx('? pas sûr')}</span>
                </div>
              );
            })}
            <div className="cap2">
              <span>{it.name}</span>
              <span>
                {it.status === 'analyzing' && tx('à analyser…')}
                {it.status === 'waiting' && <span style={{ color: 'var(--g4)' }}>{tx('à analyser')}</span>}
                {it.status === 'done' && <span className="up">{it.detections.length} {tx('reconnue')}{it.detections.length > 1 ? 's' : ''}</span>}
                {it.status === 'added' && <span className="up">✓ {tx('ajoutée')}</span>}
                {(it.status === 'empty' || it.status === 'error') && <span style={{ color: 'var(--dn)' }}>{tx('rien trouvé')}</span>}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Photo en cours de vérification : grande vue + liste des cartes trouvées */}
      {current && (
        <div className="flex-1 min-h-0 flex" style={{ borderTop: '1px solid #2a3a5588' }}>
          <div className="flex-1 min-w-0 overflow-y-auto p-6 space-y-3">
            <div className="flex items-center gap-3">
              <p className="text-sm text-rift-300 truncate flex-1">{current.name}</p>
              {current.image && (
                <button onClick={() => analyze({ ...current, detections: undefined })} className="btn sm"><RotateCcw className="w-4 h-4" /> {tx('Relancer')}</button>
              )}
              <button onClick={() => removeItem(current.id)} className="btn sm"><X className="w-4 h-4" /> {tx('Retirer la photo')}</button>
            </div>
            {current.image ? (
              <div className="mx-auto" style={{ maxWidth: `calc((100vh - 380px) * ${(current.image.naturalWidth || current.image.width) / (current.image.naturalHeight || current.image.height)})` }}>
                <DetectionCanvas image={current.image} detections={current.detections || []} selectedIndex={current.selected}
                  onSelectDetection={(i) => patch(current.id, { selected: i })}
                  onCornersChange={(i, corners) => {
                    const it = current;
                    rematchCorners(it.detections[i], corners, it.image, it.original)
                      .then(det => patch(it.id, x => {
                        const dets = [...x.detections];
                        dets[i] = det;
                        return { detections: dets };
                      }))
                      .catch(e => console.error(e));
                  }} />
              </div>
            ) : (
              <div className="aspect-[4/3] max-h-[60vh] flex items-center justify-center border border-rift-600/50">
                <img src={current.url} alt="" className="max-w-full max-h-full object-contain opacity-60" />
              </div>
            )}
          </div>

          <div className="w-[400px] 2xl:w-[460px] flex-shrink-0 flex flex-col border-l border-gold-500/20">
            <div className="px-5 py-4 border-b border-rift-600/40">
              {current.status === 'analyzing' || current.status === 'waiting' ? (
                <p className="text-sm text-rift-300 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-gold-400" /> {tx('Recherche des cartes…')}</p>
              ) : current.status === 'empty' || current.status === 'error' ? (
                <p className="text-sm text-[#ff8a80] flex items-start gap-2"><AlertCircle className="w-4 h-4 mt-0.5" /> {tx('Aucune carte reconnue. Essayez une photo plus nette, sans reflet, ou cherchez la carte par son nom.')}</p>
              ) : current.status === 'added' ? (
                <p className="text-sm text-[#7fd6a4] flex items-center gap-2"><Check className="w-4 h-4" /> {tx('Cartes de cette photo ajoutées à la liste.')}</p>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-rift-200"><strong className="text-gold-400">{current.detections.length}</strong> {tx('carte')}{current.detections.length > 1 ? 's' : ''} {tx('reconnue')}{current.detections.length > 1 ? 's' : ''} {tx('· décochez celles à ne pas ajouter')}</p>
                  <button onClick={addCurrent} disabled={!current.checked?.size} className="btn p" style={{ width: '100%', height: 44 }}>
                    <Plus className="w-4 h-4" /> {tx('Ajouter')} {current.checked?.size || 0} {tx('carte')}{current.checked?.size > 1 ? 's' : ''}{toAdd > 1 ? tx(' et passer à la suivante') : ''}
                  </button>
                </div>
              )}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
              {(current.detections || []).map((det, i) => (
                <CardDetailPanel key={i} detection={det} index={i} language={language}
                  onAddToScanner={(cardData) => onAddCards([cardData])}
                  isChecked={!!current.checked?.has(i)}
                  onToggleCheck={() => patch(current.id, it => { const c = new Set(it.checked); if (c.has(i)) c.delete(i); else c.add(i); return { checked: c }; })}
                  onMatchChange={(idx, cardId) => patch(current.id, it => { const d = [...it.detections]; d[idx] = { ...d[idx], activeCardId: cardId }; return { detections: d }; })}
                  color={DETECTION_COLORS[i % DETECTION_COLORS.length]}
                  isSelected={current.selected === i}
                  onSelect={() => patch(current.id, { selected: current.selected === i ? null : i })}
                  onZoom={onZoom}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
