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
import ScanReview, { BurstChip } from '../../components/scan/ScanReview.jsx';
import useScanBurst from '../../components/scan/useScanBurst.js';
import PendingRow from '../../components/scanner/PendingRow.jsx';
import LanguageToggle from '../../components/scanner/LanguageToggle.jsx';
import DetectionCanvas, { DETECTION_COLORS } from '../../components/identify/DetectionCanvas.jsx';
import CardDetailPanel from '../../components/identify/CardDetailPanel.jsx';
import ThemedSelect from '../../components/common/ThemedSelect.jsx';
import CardPicker from '../../components/organize/CardPicker.jsx';
import useReliquary from '../../components/collection/useReliquary.jsx';
import { loadImageFile, detectCards, rematchCorners, resolveMatchCardData, isAcceptedDetection, learnFromDetections } from '../../lib/photoScan.js';
import { isSameStack, getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { estimateText, priceEstimate, euro, unitPrice, usePrices } from '../../lib/prices.js';
import { getScanStats } from '../../lib/scanStats.js';
import { usePrefs } from '../../lib/uiPrefs.js';
import { peekRequest, takeRequest } from '../../lib/navRequest.js';
import { t } from '../../lib/i18n.js';
import { asButton } from '../../lib/a11yProps.js';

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
  const [mode, setMode] = useState(() => (peekRequest()?.kind === 'scanPage' ? 'grid' : 'photos'));
  useEffect(() => { takeRequest('scanPage'); }, []);
  // the scanner's engines are prepared here, not at launch
  const { initDetector } = detection;
  useEffect(() => { initDetector(); }, [initDetector]);
  const [sessionOn, setSessionOn] = useState(false);
  const [searching, setSearching] = useState(false);
  // Mode rafale (L8) : les doutes s'empilent dans une file à revoir
  const burst = useScanBurst({ enabled: !!batchDefaults.burst, scanFeedback, onClearScan });
  const [reviewing, setReviewing] = useState(false);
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
    { value: '', label: t('scanner.aucun_emplacement') },
    ...org.boxes.items.map(b => ({ value: `box:${b.id}`, label: b.name, group: t('nav.boites') })),
    ...org.decks.items.map(d => ({ value: `deck:${d.id}`, label: d.name, group: 'Decks' })),
  ];
  const ds = detection.detectorState;
  const ai = ds === 'ready' ? [t('scanner.ia_prete'), 'var(--ok)'] : ds === 'error' ? [t('collection.erreur_de_l_ia'), 'var(--dn)'] : [t('scanner.chargement_de_l_ia'), 'var(--g4)'];

  const sStats = getScanStats().session;
  const firstTry = sStats.scans > 0 ? Math.round((100 * sStats.success) / sStats.scans) : 100;
  const valueAdded = priceEstimate(pendingCards, c => unitPrice(prices, c.cardData.id, !!c.foil, undefined, !!c.promo));

  const modeLabel = mode === 'webcam' ? (sessionOn ? t('collection.session_en_cours') : t('collection.webcam')) : mode === 'grid' ? t('collection.grille_page_de_classeur_ou_plusieurs') : t('scanner.photos');

  const confirmChecked = () => {
    const list = [...checked].sort((a, b) => b - a);
    if (list.length) { for (const i of list) onConfirmPending(i); setChecked(new Set()); }
    else onConfirmAllPending();
  };

  return (
    <div className="scanp flex-1 min-h-0 flex flex-col">
      {/* En-tête (maquette .ph) */}
      <header className="ph">
        <h2>{t('nav.scanner')}<small>{modeLabel}</small></h2>
        <span className="ai"><i />{ai[0]}</span>
        <span className="grow" />
        {mode === 'webcam' && sessionOn && (
          <div className="counters">
            <div className="kpi"><small>{t('collection.cette_session')}</small><b>{pendingCards.length} {t('collection.cartes')}</b></div>
            <div className="kpi"><small>{t('collection.valeur_ajoutee')}</small><b className="up">{estimateText(valueAdded)}</b></div>
            <div className="kpi"><small>{t('collection.justes_du_1er_coup')}</small><b>{firstTry} %</b></div>
          </div>
        )}
        <div className="seg" role="tablist" aria-label={t('collection.mode_de_scan')}>
          <button role="tab" aria-selected={mode === 'webcam'} className={mode === 'webcam' ? 'on' : ''} onClick={() => switchMode('webcam')}><Camera className="w-4 h-4" /> {t('collection.webcam_2')}</button>
          <button role="tab" aria-selected={mode === 'photos'} className={mode === 'photos' ? 'on' : ''} onClick={() => switchMode('photos')}><ImageIcon className="w-4 h-4" /> {t('scanner.photos_2')}</button>
          <button role="tab" aria-selected={mode === 'grid'} className={mode === 'grid' ? 'on' : ''} onClick={() => switchMode('grid')} title={t('collection.grille_une_page_de_classeur_ou')}><LayoutGrid className="w-4 h-4" /> {t('scanner.grille')}</button>
        </div>
        <span><LanguageToggle value={batchDefaults.language} onChange={(language) => onUpdateDefaults({ ...batchDefaults, language })} /></span>
        <BurstChip enabled={!!batchDefaults.burst} onToggle={() => onUpdateDefaults({ ...batchDefaults, burst: !batchDefaults.burst })}
          count={burst.queue.length} onReview={() => setReviewing(true)} />
        {mode === 'grid' && pendingCards.length === 0 && (
          <div className="flex items-center gap-2" style={{ border: '1px solid #c8a84e33', padding: '0 6px 0 10px', height: 34, background: '#0a1220aa' }}>
            <span style={{ fontSize: 12, color: 'var(--r5)' }}>{t('collection.ranger_dans')}</span>
            <ThemedSelect value={batchDefaults.target || ''} options={placeOptions}
              onChange={(v) => onUpdateDefaults({ ...batchDefaults, target: v })}
              label={t('scanner.ranger_les_cartes_scannees_dans')} className="min-w-0" buttonClassName="text-sm font-bold text-gold-400" />
          </div>
        )}
        <button className="btn" onClick={() => { onClearScan(); setSearching(true); }} title={t('collection.carte_non_reconnue_la_chercher_par')}>
          <Search className="w-4 h-4" /> {t('nav.chercher_une_carte')}
        </button>
      </header>
      {ds !== 'ready' && <div style={{ padding: '10px 28px 0' }}><DetectorStatus detection={detection} /></div>}

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 flex flex-col">
          {mode === 'photos' ? (
            <PhotosMode language={batchDefaults.language} onAddCards={onAddCardsToExport} showNotification={showNotification} detectorReady={ds === 'ready'} onZoom={(id) => zoom.open(id)} />
          ) : mode === 'grid' ? (
            <GridScanView camera={camera} photo={gridPhoto} detectorState={ds}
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
              <ScanControlsBar camera={camera} sessionOn={sessionOn} setSessionOn={setSessionOn}
                autoScanEnabled={autoScanEnabled} onToggleAutoScan={onToggleAutoScan} handsFree={handsFree}
                onSearch={() => { onClearScan(); setSearching(true); }} />
            </div>
          )}
        </div>

        {(mode !== 'grid' || pendingCards.length > 0) && <PendingPanel pendingCards={pendingCards} checked={checked} setChecked={setChecked} onUpdate={onUpdatePending} onRemove={onRemovePending}
          onConfirm={confirmChecked} onClear={onClearPending} batchDefaults={batchDefaults} onUpdateDefaults={onUpdateDefaults}
          placeOptions={placeOptions} onZoom={(id) => zoom.open(id, { list: zoomList })} width={mode === 'photos' ? 360 : 400} />}
      </div>

      {searching && (
        <CardPicker title={t('scanner.ajouter_une_carte_a_la_main')} ownedByCard={NO_OWNED}
          onPick={(c) => { onManualAdd(c); setSearching(false); }} onClose={() => setSearching(false)} />
      )}
      {reviewing && <ScanReview burst={burst} onManualAdd={onManualAdd} language={batchDefaults.language} onClose={() => setReviewing(false)} />}
      {zoom.element}
    </div>
  );
}

// ─── Barre de contrôles de la webcam (arrêt, vue, scan automatique, mains libres, recherche) ──
function ScanControlsBar({ camera, sessionOn, setSessionOn, autoScanEnabled, onToggleAutoScan, handsFree, onSearch }) {
  return (
    <div className="bar">
      <button className="btn" onClick={camera.stopCamera}><X className="w-4 h-4" /> {t('collection.arreter_la_webcam')}</button>
      <div className="seg" role="tablist" aria-label={t('collection.vue_webcam')}>
        <button className={!sessionOn ? 'on' : ''} aria-selected={!sessionOn} onClick={() => setSessionOn(false)}>{t('collection.camera_liste')}</button>
        <button className={sessionOn ? 'on' : ''} aria-selected={sessionOn} onClick={() => setSessionOn(true)}>{t('scanner.session')}</button>
      </div>
      <span className="optrow" style={{ flex: '0 0 auto' }}>{t('scanner.scan_automatique')} <button className={`tg ${autoScanEnabled ? 'on' : ''}`} onClick={onToggleAutoScan} aria-label={t('scanner.scan_automatique')} aria-pressed={autoScanEnabled} /></span>
      {handsFree && (
        <span className="optrow" style={{ flex: '0 0 auto' }}>{t('scanner.mains_libres')} <button className={`tg ${handsFree.enabled ? 'on' : ''}`} onClick={handsFree.toggle} aria-label={t('scanner.mains_libres')} aria-pressed={handsFree.enabled} /></span>
      )}
      <span className="grow" />
      <button className="btn" onClick={onSearch}>{t('collection.carte_non_reconnue_la_chercher')}</button>
    </div>
  );
}

// ─── « À ajouter », toujours visible à droite (maquette .queue) ──────────
function PendingPanel({ pendingCards, checked, setChecked, onUpdate, onRemove, onConfirm, onClear, batchDefaults, onUpdateDefaults, placeOptions, onZoom, width = 400 }) {
  const total = pendingCards.reduce((n, c) => n + c.quantity, 0);
  const toggle = (i) => setChecked(prev => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const nAdd = checked.size ? [...checked].reduce((s, i) => s + (pendingCards[i]?.quantity || 0), 0) : total;
  return (
    <aside className="queue" style={{ width, flexShrink: 0 }}>
      <div className="hd">
        <h3>{t('scanner.a_ajouter')} <span className="hexb">{pendingCards.length}</span>
          <small>{total} {t('collection.carte')}{total > 1 ? 's' : ''} · {t('collection.decoche_celles_a_ne_pas_ajouter')}</small>
        </h3>
      </div>
      <div className="scroll">
        {pendingCards.length === 0 ? (
          <div style={{ padding: '40px 22px', textAlign: 'center' }}>
            <p style={{ fontSize: 13, color: 'var(--r3)' }}>{t('collection.la_liste_est_vide')}</p>
            <p style={{ fontSize: 12, color: 'var(--r5)', marginTop: 4 }}>{t('collection.les_cartes_reconnues_sur_vos_photos')}</p>
          </div>
        ) : pendingCards.map((card, index) => (
          <PendingRow key={`${card.cardData.id}-${card.language}-${card.scanTimestamp}`} card={card} index={index}
            onUpdate={onUpdate} onRemove={onRemove} onZoom={onZoom}
            checked={checked.has(index)} onToggleCheck={() => toggle(index)} />
        ))}
      </div>
      <div className="ft">
        <div className="cap" style={{ margin: 0 }}>{t('collection.ranger_dans')}</div>
        <select className="sel" style={{ width: '100%' }} value={batchDefaults.target || ''} onChange={e => onUpdateDefaults({ ...batchDefaults, target: e.target.value })}>
          {placeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button className="btn p" onClick={onConfirm} disabled={!pendingCards.length}>
          <ChevronsRight className="w-4 h-4" /> {t('collection.tout_ajouter_a_la_collection', { n: nAdd })}
        </button>
        <button className="btn sm" onClick={onClear} disabled={!pendingCards.length}>{t('collection.vider_la_liste')}</button>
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
    showNotification(t('collection.carte_ajoutee_a_la_liste', { n: added }), 'success');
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
        <div className="dropz" style={{ margin: 'auto', width: 'min(720px, 100%)', minHeight: 220, borderColor: dragOver ? 'var(--g4)' : undefined, alignItems: 'center', justifyContent: 'center' }}>
          <span className="big">⇪</span>
          <div>
            <b>{t('collection.glisse_tes_photos_ici')}</b>
            <p>{t('collection.une_ou_plusieurs_photos_avec_une')}</p>
          </div>
          <span className="grow" />
          <button className="btn" onClick={() => inputRef.current?.click()}><ImagePlus className="w-4 h-4" /> {t('collection.choisir_des_photos')}</button>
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
          <b>{t('collection.glisse_tes_photos_ici')}</b>
          <p>{t('collection.une_ou_plusieurs_photos_avec_une')}</p>
        </div>
        <span className="grow" />
        <button className="btn" onClick={() => inputRef.current?.click()}><Plus className="w-4 h-4" /> {t('collection.choisir_des_photos')}</button>
        {fileInput}
        <button className="btn p" onClick={addAll} disabled={!!batch || !toAdd || !detectorReady}>
          {batch ? <><Loader2 className="w-4 h-4 animate-spin" /> {batch.done} / {batch.total}</> : <><ChevronsRight className="w-4 h-4" /> {t('collection.tout_analyser_et_ajouter', { n: toAdd })}</>}
        </button>
      </div>

      <div className="photos">
        {queue.map(it => (
          <div key={it.id} className="photo" style={{ cursor: 'pointer', outline: it.id === currentId ? '2px solid var(--g4)' : undefined }} {...asButton(() => setCurrentId(it.id))}>
            <img className="fill" src={it.url} alt="" loading="lazy" />
            {it.image && (it.detections || []).map((d, i) => {
              const W = it.image.naturalWidth || it.image.width;
              const H = it.image.naturalHeight || it.image.height;
              const ok = d.activeCardId || isAcceptedDetection(d);
              const cd = resolveMatchCardData(d);
              return (
                <div key={i} className={`box ${ok ? '' : 'q'}`}
                  style={{ left: `${((d.cx - d.w / 2) / W) * 100}%`, top: `${((d.cy - d.h / 2) / H) * 100}%`, width: `${(d.w / W) * 100}%`, height: `${(d.h / H) * 100}%` }}>
                  <span>{ok ? (cd ? cd.name.split(',')[0] : '…') : t('collection.pas_sur')}</span>
                </div>
              );
            })}
            <div className="cap2">
              <span>{it.name}</span>
              <span>
                {it.status === 'analyzing' && t('collection.a_analyser')}
                {it.status === 'waiting' && <span style={{ color: 'var(--g4)' }}>{t('collection.a_analyser_2')}</span>}
                {it.status === 'done' && <span className="up">{it.detections.length} {t('scanner.reconnue_2')}{it.detections.length > 1 ? 's' : ''}</span>}
                {it.status === 'added' && <span className="up">✓ {t('collection.ajoutee')}</span>}
                {(it.status === 'empty' || it.status === 'error') && <span style={{ color: 'var(--dn)' }}>{t('collection.rien_trouve')}</span>}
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
                <button onClick={() => analyze({ ...current, detections: undefined })} className="btn sm"><RotateCcw className="w-4 h-4" /> {t('scanner.relancer')}</button>
              )}
              <button onClick={() => removeItem(current.id)} className="btn sm"><X className="w-4 h-4" /> {t('collection.retirer_la_photo')}</button>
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
                <p className="text-sm text-rift-300 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-gold-400" /> {t('collection.recherche_des_cartes')}</p>
              ) : current.status === 'empty' || current.status === 'error' ? (
                <p className="text-sm text-[#ff8a80] flex items-start gap-2"><AlertCircle className="w-4 h-4 mt-0.5" /> {t('collection.aucune_carte_reconnue_essayez_une_photo')}</p>
              ) : current.status === 'added' ? (
                <p className="text-sm text-[#7fd6a4] flex items-center gap-2"><Check className="w-4 h-4" /> {t('collection.cartes_de_cette_photo_ajoutees_a')}</p>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-rift-200"><strong className="text-gold-400">{current.detections.length}</strong> {t('collection.carte')}{current.detections.length > 1 ? 's' : ''} {t('scanner.reconnue_2')}{current.detections.length > 1 ? 's' : ''} {t('collection.decochez_celles_a_ne_pas_ajouter')}</p>
                  <button onClick={addCurrent} disabled={!current.checked?.size} className="btn p" style={{ width: '100%', height: 44 }}>
                    <Plus className="w-4 h-4" /> {t('collection.ajouter')} {current.checked?.size || 0} {t('collection.carte')}{current.checked?.size > 1 ? 's' : ''}{toAdd > 1 ? t('collection.et_passer_a_la_suivante') : ''}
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
