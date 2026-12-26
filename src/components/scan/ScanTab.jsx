import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';

import { Camera, Upload, LayoutGrid, Search, Zap, Hand } from 'lucide-react';

import ScannerCamera from '../scanner/ScannerCamera.jsx';

import PhotoScanView from './PhotoScanView.jsx';

import usePhotoScan from './usePhotoScan.js';

import GridScanView from './GridScanView.jsx';

import LanguageToggle from '../scanner/LanguageToggle.jsx';

import ScanResultCard from '../scanner/ScanResultCard.jsx';

import ScanReview from './ScanReview.jsx';

import useScanBurst from './useScanBurst.js';

import PendingRow from '../scanner/PendingRow.jsx';

import CardImage from '../common/CardImage.jsx';

import CardReliquary from '../collection/CardReliquary.jsx';

import CardPicker from '../organize/CardPicker.jsx';

import { useBackHandler } from '../../lib/backButton.js';

import { isSameStack, getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { estimateText, priceEstimate, euro, unitPrice, usePrices } from '../../lib/prices.js';

import { getScanStats } from '../../lib/scanStats.js';

import { DOMAIN_COLORS } from '../../data/sampleCards.js';

import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';

import { t } from '../../lib/i18n.js';
import { peekRequest, takeRequest } from '../../lib/navRequest.js';
import DetectorStatus from '../scanner/DetectorStatus.jsx';

const NO_OWNED = new Map();

/**
 * Onglet « Scanner » du téléphone (maquette mobile.html S1–S4) : caméra plein
 * écran (cadre doré, ligne de scan, boutons hexagonaux à droite) + feuille
 * « À ajouter » repliable ; photos (galerie / appareil) ; session (dernière
 * carte en grand, compteurs, mains libres) ; grille (auto ou lignes × colonnes).
 * La barre d'onglets est cachée pendant la caméra (comme avant).
 */
export default function ScanTab({
  camera,
  detection,
  onSnapScan,
  pendingCards,
  onConfirmPending,
  onConfirmAllPending,
  onRemovePending,
  onClearPending,
  onAddCardToExport,
  onAddCardsToExport,
  showNotification,
  batchDefaults,
  onUpdateDefaults,
  org,
  copies = [],
  autoScanEnabled,
  onToggleAutoScan,
  handsFree = null,
  scanFeedback,
  onUndoScan,
  onCorrectScan,
  onConfirmDuplicate,
  onDismissScan,
  onUpdatePending,
  onManualAdd,
  onClearScan,
  scannedCards,
  wishlist,
  onAddCopy,
  onAddCopies,
  onRemoveCopy,
  onUpdateCard,
}) {
  const [scanMode, setScanMode] = useState(() => (peekRequest()?.kind === 'scanPage' ? 'grid' : 'camera'));
  useEffect(() => { takeRequest('scanPage'); }, []);
  // the scanner's engines are prepared here, not at launch
  const { initDetector } = detection;
  useEffect(() => { initDetector(); }, [initDetector]);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  // Options avancées du scanner (mains libres, foil, lampe) : repliées par défaut, état mémorisé.
  const [optionsOpen, setOptionsOpen] = useState(() => { try { return localStorage.getItem('rf_scan_options_open') === '1'; } catch { return false; } });
  const toggleOptions = () => setOptionsOpen(v => {
    try { localStorage.setItem('rf_scan_options_open', v ? '0' : '1'); } catch { /* stockage indisponible */ }
    return !v;
  });
  const [sessionOn, setSessionOn] = useState(false);
  // Mode rafale (L8) : les doutes s'empilent dans une file à revoir
  const burst = useScanBurst({ enabled: !!batchDefaults.burst, scanFeedback, onClearScan });
  const [reviewing, setReviewing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [zoom, setZoom] = useState(null); // { cardId, list }
  const [statsTick, setStatsTick] = useState(0);
  const galleryRef = useRef(null);
  const camRef = useRef(null);
  const prices = usePrices();
  useBackHandler((scanMode === 'camera' || scanMode === 'grid') && camera.isActive && !sessionOn, camera.stopCamera);
  useBackHandler(sheetExpanded, () => setSheetExpanded(false));

  // Photo mode (usePhotoScan / PhotoScanView): its state stays here when switching to the camera
  const photo = usePhotoScan({ showNotification, onAddCardToExport, onAddCardsToExport, batchDefaults });
  // Grid mode (a binder page, cards on a table): its own photo state, checked on the same screen
  const gridPhoto = usePhotoScan({ showNotification, onAddCardToExport, onAddCardsToExport, batchDefaults });

  const totalPending = pendingCards.reduce((sum, c) => sum + c.quantity, 0);
  const zoomList = useMemo(() => pendingCards.map(c => c.cardData.id), [pendingCards]);
  const openCard = useCallback((cardId, list = null) => setZoom({ cardId, list }), []);

  // La vue Session s'active d'office quand on passe en mains libres
  useEffect(() => { if (handsFree?.enabled) setSessionOn(true); }, [handsFree?.enabled]);
  useEffect(() => {
    if (!sessionOn) return undefined;
    const t = setInterval(() => setStatsTick(n => n + 1), 1000);
    return () => clearInterval(t);
  }, [sessionOn]);

  // « Tu en as n »
  const owned = useMemo(() => {
    const m = new Map();
    for (const c of copies || []) {
      const e = m.get(c.cardId) || { quantity: 0 };
      e.quantity += c.quantity || 0;
      m.set(c.cardId, e);
    }
    return m;
  }, [copies]);

  const handleModeChange = useCallback((mode) => {
    const wasActive = camera.isActive;
    camera.stopCamera();
    setScanMode(mode);
    if ((mode === 'camera' || mode === 'grid') && wasActive) {
      camera.startCamera();
    }
  }, [camera]);

  const ds = detection.detectorState;
  const aiLabel = ds === 'ready' ? t('scanner.ia_prete') : ds === 'error' ? t('scanner.erreur_ia') : t('commun.preparation_du_scanner');

  const hasPlaces = org && (org.boxes.items.length > 0 || org.decks.items.length > 0);
  const placeOptions = hasPlaces ? [
    { value: '', label: t('scanner.aucun_emplacement') },
    ...org.boxes.items.map(b => ({ value: `box:${b.id}`, label: b.name })),
    ...org.decks.items.map(d => ({ value: `deck:${d.id}`, label: d.name })),
  ] : [{ value: '', label: t('scanner.aucun_emplacement') }];

  const sStats = getScanStats().session;
  void statsTick;
  const firstTry = sStats.scans > 0 ? Math.round((100 * sStats.success) / sStats.scans) : 100;
  const valueAdded = priceEstimate(pendingCards, c => unitPrice(prices, c.cardData.id, !!c.foil, undefined, !!c.promo));

  const foundBand = camera.isActive && scanFeedback?.phase === 'success' && scanFeedback.result?.cardData && (
    <div className="found">
      ✓ {getLocalizedName(scanFeedback.result.cardData, displayLanguage(batchDefaults.language))} · {euro(unitPrice(prices, scanFeedback.result.cardData.id))}
    </div>
  );

  const camTop = (
    <div className="camtop">
      <button className="x" onClick={camera.stopCamera} aria-label={t('scanner.arreter_le_scan')}>✕</button>
      <LanguageToggle value={batchDefaults.language} onChange={(language) => onUpdateDefaults({ ...batchDefaults, language })} />
      <button
        onClick={() => setSessionOn(v => !v)}
        aria-pressed={sessionOn}
        style={{ height: 32, padding: '0 10px', fontSize: 12, fontWeight: 800, border: sessionOn ? '1px solid var(--g4)' : '1px solid #2a3a5588', color: sessionOn ? 'var(--g4)' : 'var(--r3)', background: '#0a1220cc' }}
      >{t('scanner.session')}</button>
      <span className="ai"><i />{aiLabel}</span>
    </div>
  );

  const camSide = (
    <div className="camside">
      <button className={optionsOpen ? 'on' : ''} onClick={toggleOptions} aria-expanded={optionsOpen} title={t('scanner.options')}>
        {t('scanner.options')} {optionsOpen ? '▴' : '▾'}
      </button>
      {optionsOpen && handsFree && (
        <button className={handsFree.enabled ? 'on' : ''} onClick={handsFree.toggle} aria-pressed={handsFree.enabled} title={t('scanner.mains_libres')}>
          <Hand className="w-4 h-4" style={{ marginBottom: 2 }} />{t('scanner.mains')}<br />{t('scanner.libres')}
        </button>
      )}
      {optionsOpen && (
      <button
        className={batchDefaults.foil ? 'on' : ''}
        onClick={() => onUpdateDefaults({ ...batchDefaults, foil: !batchDefaults.foil })}
        aria-pressed={!!batchDefaults.foil}
        title={t('cartes.foil')}
      >✦</button>
      )}
      {optionsOpen && (
        <button className={batchDefaults.burst ? 'on' : ''} onClick={() => onUpdateDefaults({ ...batchDefaults, burst: !batchDefaults.burst })} aria-pressed={!!batchDefaults.burst} title={t('scanner.mode_rafale')}>{t('scanner.rafale')}</button>
      )}
      {burst.queue.length > 0 && (
        <button className="on" onClick={() => setReviewing(true)} aria-live="polite">{t('scanner.a_revoir', { n: burst.queue.length })}</button>
      )}
      {optionsOpen && camera.hasTorch && (
        <button className={camera.torchOn ? 'on' : ''} onClick={camera.toggleTorch} aria-pressed={camera.torchOn} aria-label={t('scanner.lampe')} title={t('scanner.lampe')}>
          <Zap className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  // ═══ S1 · Caméra + feuille « À ajouter » ═══
  if (scanMode === 'camera' && !sessionOn) {
    return (
      <div key="camera" className="flex-1 min-h-0 relative overflow-hidden">
        {ds === 'error' && <DetectorStatus detection={detection} className="absolute left-3 right-3 top-16 z-20 bg-rift-900" />}
        <div className="cam">
          <ScannerCamera
            videoRef={camera.videoRef}
            isActive={camera.isActive}
            error={camera.error}
            isProcessing={detection.isProcessing}
            lastDetection={detection.lastDetection}
            onStartCamera={camera.startCamera}
            onUseUpload={() => handleModeChange('upload')}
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
            lineCls="line"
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
          {foundBand}
        </div>
        {camTop}
        {camera.isActive && camSide}
        {reviewing && <ScanReview burst={burst} onManualAdd={onManualAdd} language={batchDefaults.language} onClose={() => setReviewing(false)} />}

        {/* Feuille « À ajouter » (repliée : aperçu horizontal ; dépliée : liste complète) */}
        {pendingCards.length > 0 && (
          <>
            {sheetExpanded && <div className="dim" aria-hidden="true" style={{ zIndex: 36 }} onClick={() => setSheetExpanded(false)} />}
            <div className="sheet" style={{ position: 'absolute', maxHeight: sheetExpanded ? '78%' : 236, zIndex: 37 }}>
              <button type="button" className="grab btn-reset" aria-expanded={sheetExpanded} aria-label={sheetExpanded ? t('meta.replier_2') : t('scanner.tout_voir')} onClick={() => setSheetExpanded(v => !v)} />
              <h5 onClick={() => setSheetExpanded(v => !v)} style={{ cursor: 'pointer' }}>
                {t('scanner.a_ajouter')} <span className="hexb">{pendingCards.length}</span>
                <a>{sheetExpanded ? t('meta.replier_2') : t('scanner.tout_voir')}</a>
              </h5>
              <div className="sb" style={{ padding: 0 }}>
                {sheetExpanded ? (
                  <div style={{ padding: '0 18px' }}>
                    {pendingCards.map((card, index) => (
                      <PendingRow
                        key={`${card.cardData.id}-${card.language}-${card.scanTimestamp}`}
                        card={card}
                        index={index}
                        onUpdate={onUpdatePending}
                        onRemove={onRemovePending}
                        onZoom={(id) => openCard(id, zoomList)}
                        mobile
                      />
                    ))}
                    <div className="h6">{t('collection.ranger_dans')}</div>
                    <div className="place" onClick={(e) => e.preventDefault()}>
                      <select
                        value={batchDefaults.target || ''}
                        onChange={(e) => onUpdateDefaults({ ...batchDefaults, target: e.target.value })}
                        aria-label={t('scanner.ranger_les_cartes_scannees_dans')}
                        style={{ flex: 1, background: 'none', border: 0, outline: 'none', color: 'var(--r3)', fontSize: 13.5, cursor: 'pointer' }}
                      >
                        {placeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <span>▾</span>
                    </div>
                  </div>
                ) : (
                  <div className="peek">
                    {pendingCards.map((c, i) => (
                      <button type="button" className="c btn-reset" key={`${c.cardData.id}-${c.scanTimestamp}-${i}`} aria-label={getLocalizedName(c.cardData, displayLanguage(batchDefaults.language))} onClick={() => openCard(c.cardData.id, zoomList)} style={{ cursor: 'zoom-in', display: 'block' }}>
                        <CardImage cardData={c.cardData} />
                        {c.quantity > 1 && <span className="hexq">×{c.quantity}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="sf" style={{ paddingTop: 10 }}>
                <button className="go" onClick={() => { onConfirmAllPending(); setSheetExpanded(false); }}>
                  {t('scanner.tout_ajouter', { n: totalPending })}
                </button>
              </div>
            </div>
          </>
        )}

        {searching && (
          <CardPicker
            title={t('scanner.ajouter_une_carte_a_la_main')}
            ownedByCard={NO_OWNED}
            onPick={(c) => { onManualAdd(c); setSearching(false); }}
            onClose={() => setSearching(false)}
          />
        )}
        {zoom && (
          <CardReliquary
            cardId={zoom.cardId}
            list={zoom.list}
            stacks={scannedCards}
            wanted={wishlist.byCard.get(zoom.cardId)?.quantity || 0}
            byCard={wishlist.byCard}
            onSetWanted={wishlist.setWanted} wishlist={wishlist}
            onAddCopy={onAddCopy}
            onAddCopies={onAddCopies}
            onRemoveCopy={onRemoveCopy}
            onUpdateCard={onUpdateCard}
            org={org}
            defaultLanguage={batchDefaults.language}
            onClose={() => setZoom(null)}
          />
        )}
      </div>
    );
  }

  // ═══ S3 · Session ═══
  if (scanMode === 'camera' && sessionOn) {
    const last = pendingCards[pendingCards.length - 1];
    const stack = pendingCards.slice(-3);
    const dc = last ? (DOMAIN_COLORS[last.cardData.domain]?.hex || '#e8c973') : '#e8c973';
    const price = last ? euro(unitPrice(prices, last.cardData.id, !!last.foil)) : null;
    const ownedN = last ? (owned.get(last.cardData.id)?.quantity || 0) : 0;
    return (
      <div key="session" className="flex-1 min-h-0 relative overflow-hidden flex flex-col">
        {/* caméra en fond, assombrie */}
        <video
          ref={camera.videoRef}
          className={`absolute inset-0 w-full h-full object-cover ${camera.isActive ? '' : 'invisible'}`}
          style={{ opacity: 0.35 }}
          poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
          playsInline muted autoPlay
        />
        <div className="mh" style={{ position: 'relative', zIndex: 6, background: '#0a1220d9' }}>
          <h2 style={{ fontSize: 22 }}>{t('nav.scanner')}<small style={{ font: '400 12.5px "Source Sans 3"', color: 'var(--r5)', marginLeft: 8 }}>{t('scanner.session_2')}</small></h2>
          <button className="ib" style={{ width: 'auto', padding: '0 10px', fontSize: 12, fontWeight: 800, color: 'var(--g4)' }}
            onClick={() => onUpdateDefaults({ ...batchDefaults, language: batchDefaults.language === 'English' ? 'French' : 'English' })}>
            {batchDefaults.language === 'English' ? 'EN' : batchDefaults.language === 'French' ? 'FR' : 'CN'}
          </button>
          {handsFree && (
            <button className="ib" onClick={handsFree.toggle} title={t('scanner.mains_libres')} aria-label={t('scanner.mains_libres')} aria-pressed={handsFree.enabled}
              style={handsFree.enabled ? { borderColor: 'var(--g4)', color: 'var(--g4)' } : undefined}>
              <Hand size={17} />
            </button>
          )}
        </div>
        <div className="scr" style={{ position: 'relative', zIndex: 5 }}>
          <div className="cnt3" style={{ paddingTop: 10 }}>
            <div className="kpi"><small>{t('scanner.session')}</small><b>{pendingCards.length} {t('collection.cartes')}</b></div>
            <div className="kpi"><small>{t('nav.valeur')}</small><b className="up">{estimateText(valueAdded)}</b></div>
            <div className="kpi"><small>{t('scanner.1er_coup')}</small><b>{firstTry} %</b></div>
          </div>
          <div className="stage" style={{ '--dc': dc }}>
            {last ? (
              <>
                <div className="stack" key={`${last.cardData.id}-${last.scanTimestamp}`}>
                  {stack.map((c, i) => (
                    <button type="button" className="c btn-reset" key={`${c.cardData.id}-${c.scanTimestamp}-${i}`} aria-label={getLocalizedName(c.cardData, displayLanguage(batchDefaults.language))} onClick={() => openCard(c.cardData.id, zoomList)} style={{ cursor: 'zoom-in', display: 'block' }}>
                      <CardImage cardData={c.cardData} />
                    </button>
                  ))}
                </div>
                <div className="nm">
                  <b>{getLocalizedName(last.cardData, displayLanguage(batchDefaults.language))}</b>
                  <small>
                    {last.cardData.setName} · {price} · {ownedN > 0 ? t('scanner.tu_en_as', { n: ownedN }) : <span className="up">{t('scanner.nouvelle_2')}</span>}
                  </small>
                </div>
                <div className="qa">
                  <button onClick={() => onCorrectScan(last.cardData)}>{t('scanner.pas_la_bonne')}</button>
                  <button className={last.foil ? '' : ''} onClick={() => onUpdatePending(pendingCards.length - 1, { foil: !last.foil })} aria-pressed={!!last.foil}>✦ {t('cartes.foil')}</button>
                  <button onClick={() => onUpdatePending(pendingCards.length - 1, { condition: nextCondition(last.condition) })}>{condShort(last.condition)} ▾</button>
                </div>
              </>
            ) : (
              <p style={{ color: 'var(--r5)', fontSize: 13, textAlign: 'center', padding: '30px 20px' }}>
                {t('scanner.scannez_une_carte_elle_se_pose')}
              </p>
            )}
          </div>
          {!handsFree?.enabled && (
            <button className="bigcta" onClick={onSnapScan}>{t('scanner.scanner_la_suivante')} ▶</button>
          )}
          <div className="stripm">
            {[...pendingCards].reverse().map((c, i) => (
              <img key={`${c.cardData.id}-${c.scanTimestamp}-${i}`} src={thumbSrc(c.cardData.id)} alt="" title={c.cardData.name}
                onError={(e) => handleImageError(e, c.cardData.id)}
                onClick={() => openCard(c.cardData.id, zoomList)} style={{ cursor: 'zoom-in' }} />
            ))}
          </div>
          <div style={{ padding: '8px 14px 16px', display: 'flex', gap: 8 }}>
            <select className="sec2" style={{ flex: 1, appearance: 'none' }} value={batchDefaults.target || ''} onChange={(e) => onUpdateDefaults({ ...batchDefaults, target: e.target.value })} aria-label={t('collection.ranger_dans')}>
              {placeOptions.map(o => <option key={o.value} value={o.value}>{t('scanner.ranger_dans')} {o.label}</option>)}
            </select>
            <button className="sec2" style={{ flex: 1, borderColor: 'var(--g4)', color: 'var(--g4)' }} onClick={onConfirmAllPending}>
              {t('scanner.terminer', { n: totalPending })}
            </button>
          </div>
        </div>
        {zoom && (
          <CardReliquary
            cardId={zoom.cardId}
            list={zoom.list}
            stacks={scannedCards}
            wanted={wishlist.byCard.get(zoom.cardId)?.quantity || 0}
            byCard={wishlist.byCard}
            onSetWanted={wishlist.setWanted} wishlist={wishlist}
            onAddCopy={onAddCopy}
            onAddCopies={onAddCopies}
            onRemoveCopy={onRemoveCopy}
            onUpdateCard={onUpdateCard}
            org={org}
            defaultLanguage={batchDefaults.language}
            onClose={() => setZoom(null)}
          />
        )}
      </div>
    );
  }

  // ═══ S4 · Grille ═══
  if (scanMode === 'grid') {
    return (
      <GridScanView
        camera={camera}
        photo={gridPhoto}
        onExit={() => handleModeChange('camera')}
        detectorState={detection.detectorState}
        showNotification={showNotification}
        batchDefaults={batchDefaults}
        onUpdateDefaults={onUpdateDefaults}
        org={org}
        copies={copies}
      />
    );
  }

  // ═══ S2 · Photos ═══
  return (
    <div key="upload" className="flex-1 min-h-0 flex flex-col">
      <div className="mh">
        <h2>{t('nav.scanner')}<small style={{ font: '400 12.5px "Source Sans 3"', color: 'var(--r5)', marginLeft: 8 }}>{t('scanner.photos')}</small></h2>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--ok)' }}>● {aiLabel}</span>
      </div>
      <div className="crow">
        <button className="pill" onClick={() => handleModeChange('camera')}><Camera size={13} /> {t('scanner.camera')}</button>
        <button className="pill on"><Upload size={13} /> {t('scanner.photos_2')}</button>
        <button className="pill" onClick={() => handleModeChange('grid')}><LayoutGrid size={13} /> {t('scanner.grille')}</button>
        <button className="pill" onClick={() => { onClearScan(); setSearching(true); }} style={{ marginLeft: 'auto' }}><Search size={13} /> {t('matchs.chercher')}</button>
      </div>
      {ds === 'error' && <DetectorStatus detection={detection} className="mx-4" />}
      {!photo.uploadedImage ? (
        <div className="scr">
          <div className="drop2">
            <button onClick={() => galleryRef.current?.click()}><span>🖼</span>{t('scanner.choisir_dans_la_galerie')}</button>
            <button onClick={() => camRef.current?.click()}><span>📷</span>{t('scanner.prendre_une_photo')}</button>
          </div>
          <input ref={galleryRef} type="file" accept="image/*" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) photo.handleImageSelected(f); e.target.value = ''; }} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) photo.handleImageSelected(f); e.target.value = ''; }} />
          <p style={{ padding: '0 18px', fontSize: 12, color: 'var(--r5)' }}>
            {t('scanner.une_ou_plusieurs_cartes_sur_la')}
          </p>
        </div>
      ) : (
        <PhotoScanView photo={photo} header={null} language={batchDefaults.language} />
      )}
      {searching && (
        <CardPicker
          title={t('scanner.ajouter_une_carte_a_la_main')}
          ownedByCard={NO_OWNED}
          onPick={(c) => { onManualAdd(c); setSearching(false); }}
          onClose={() => setSearching(false)}
        />
      )}
    </div>
  );
}

const COND_SHORT = { Mint: 'MT', 'Near Mint': 'NM', Excellent: 'EX', Good: 'GD', 'Light Played': 'LP', Played: 'PL', Poor: 'PO' };
const condShort = (c) => COND_SHORT[c] || 'NM';
const COND_ORDER = ['Mint', 'Near Mint', 'Excellent', 'Good', 'Light Played', 'Played', 'Poor'];
function nextCondition(c) {
  const i = COND_ORDER.indexOf(c);
  return COND_ORDER[(i + 1 + COND_ORDER.length) % COND_ORDER.length] || 'Near Mint';
}
