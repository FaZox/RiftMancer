import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, Upload, FolderOpen, Loader2, RotateCcw, LayoutGrid, CheckCircle2, Aperture } from 'lucide-react';
import { useCamera } from '../../hooks/useCamera.js';
import { useBackHandler } from '../../lib/backButton.js';
import { isDesktop } from '../../lib/collectionDB.js';
import { loadImageFile } from '../../lib/photoScan.js';
import { analyzePicture, decideCard, jpegFromCanvas, jpegFromFile, saveCollected } from '../../lib/bench/benchScan.js';
import { listItems, onBenchChange } from '../../lib/bench/benchStore.js';
import CardLabeler from './CardLabeler.jsx';
import CardChooser from './CardChooser.jsx';
import GridLabeler from './GridLabeler.jsx';
import MyCollection from './MyCollection.jsx';
import { t } from '../../lib/i18n.js';

const TABS = [['carte', t('scanner.carte_seule')], ['grille', t('scanner.grille')], ['collecte', t('scanner.ma_collecte')]];

/**
 * « Collecte banc d'essai » (developer mode, MODULE-BANC.md): photos taken in
 * the app, labelled by the scanner then CONFIRMED card by card by the user,
 * kept in « Ma collecte » and exported in the bench format.
 */
export default function BenchCollect({ onClose }) {
  const [tab, setTab] = useState('carte');
  const [count, setCount] = useState(null);
  useBackHandler(true, onClose);
  useEffect(() => {
    const load = () => listItems().then(l => setCount(l.length)).catch(err => console.error('[bench]', err));
    load();
    return onBenchChange(load);
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-rift-900 flex flex-col">
      <header className="flex items-center gap-1 px-2 pt-3 pb-2 border-b border-rift-700/60 flex-shrink-0">
        <button onClick={onClose} aria-label={t('collection.retour')} className="w-11 h-11 flex items-center justify-center text-rift-100"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="h-title text-[20px]">{t('scanner.collecte_banc_d_essai')}</h1>
      </header>
      <div role="tablist" className="flex border-b border-rift-700/60 flex-shrink-0">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`flex-1 min-h-[44px] text-sm ${tab === id ? 'text-gold-400 font-semibold border-b-2 border-gold-400' : 'text-rift-300'}`}>
            {label}{id === 'collecte' && count != null ? ` (${count})` : ''}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto p-4">
          {tab === 'collecte' ? <MyCollection /> : <Capture key={tab} kind={tab} />}
        </div>
      </div>
    </div>
  );
}

/** Taking the pictures: one card (photo or camera picture) or a grid (photo). */
function Capture({ kind }) {
  const [source, setSource] = useState(kind === 'grille' ? 'live' : 'photo');
  const [stage, setStage] = useState('idle'); // idle · analyzing · label
  const [current, setCurrent] = useState(null);
  const [asGrid, setAsGrid] = useState(kind === 'grille');
  const [burst, setBurst] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);
  const [saving, setSaving] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const queue = useRef([]);
  const takeRef = useRef(null);
  const pickRef = useRef(null);
  const dirRef = useRef(null);
  const camera = useCamera();
  const { startCamera, stopCamera } = camera;
  // Live camera: « Image caméra » (single card) or « Appareil photo » (grid,
  // full-resolution photo taken from the stream).
  const cameraOn = (kind === 'carte' && source === 'camera') || (kind === 'grille' && source === 'live');

  useEffect(() => {
    if (!cameraOn) return undefined;
    startCamera();
    return () => stopCamera();
  }, [cameraOn, startCamera, stopCamera]);
  // Back to the viewfinder after each photo: the video (kept mounted) plays again.
  const { videoRef } = camera;
  useEffect(() => {
    if (cameraOn && stage === 'idle') videoRef.current?.play?.().catch(() => {});
  }, [cameraOn, stage, videoRef]);

  // Object URL of the picture shown: freed when it changes.
  useEffect(() => () => { if (current?.picture?.url) URL.revokeObjectURL(current.picture.url); }, [current]);

  const reset = useCallback(() => {
    setCurrent(null);
    setAsGrid(kind === 'grille');
    setStage('idle');
  }, [kind]);

  const analyzeFile = useCallback(async (file) => {
    setStage('analyzing');
    setError('');
    try {
      const { original, image } = await loadImageFile(file);
      const jpeg = await jpegFromFile(file);
      const analysis = await analyzePicture(image, original, 'photo');
      setCurrent({
        picture: { url: original.src, width: original.naturalWidth, height: original.naturalHeight, name: file.name },
        analysis, jpeg, thumbSource: image, source: 'photo',
      });
      setStage('label');
    } catch (err) {
      setError(`${file.name} : ${err.message}`);
      setStage('idle');
    }
  }, []);

  const next = useCallback(() => {
    const f = queue.current.shift();
    if (f) analyzeFile(f);
    else reset();
  }, [analyzeFile, reset]);

  const onFiles = (e) => {
    const files = [...(e.target.files || [])].filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(f.name));
    e.target.value = '';
    if (!files.length) return;
    queue.current = files.slice(1);
    analyzeFile(files[0]);
  };

  // Grid: full-resolution photo taken from the live camera.
  const takeGridPhoto = async () => {
    setError('');
    let blob;
    try {
      blob = await camera.takePhoto();
    } catch (err) {
      setError(t('scanner.photo_impossible', { message: err.message }));
      return;
    }
    analyzeFile(new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' }));
  };

  const captureFrame = async () => {
    const frame = camera.captureFrame();
    if (!frame) { setError(t('scanner.la_camera_n_est_pas_prete')); return; }
    setStage('analyzing');
    setError('');
    try {
      const jpeg = await jpegFromCanvas(frame);
      const analysis = await analyzePicture(frame, frame, 'camera');
      setCurrent({
        picture: { url: URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' })), width: frame.width, height: frame.height },
        analysis, jpeg, thumbSource: frame, source: 'camera',
      });
      setStage('label');
    } catch (err) {
      setError(err.message);
      setStage('idle');
    }
  };

  const afterSave = (item) => {
    setSaved(item);
    setSaving(false);
    if (queue.current.length) next();
    else if (burst || current?.source === 'camera') reset();
    else setStage('done');
  };

  const saveSingle = async (det, choice) => {
    setSaving(true);
    setError('');
    try {
      const item = await saveCollected({
        type: 'carte', source: current.source, info: current.analysis.info, cards: [decideCard(det, choice)],
        jpeg: current.jpeg, thumbSource: current.thumbSource, width: current.picture.width, height: current.picture.height,
      });
      afterSave(item);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const dets = current?.analysis.detections || [];

  return (
    <div className="space-y-4">
      {cameraOn && (
        <div className={`relative bg-black border border-rift-600 aspect-video ${stage === 'idle' ? '' : 'hidden'}`}>
          <video ref={camera.videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
          {camera.error && <p className="absolute inset-x-0 bottom-0 p-2 text-xs text-[#ff8a80] bg-rift-900/80">{camera.error}</p>}
        </div>
      )}
      {stage === 'idle' && (
        <>
          {kind === 'grille' && (
            <p className="text-sm text-rift-300">{t('scanner.plusieurs_cartes_sur_une_photo_pleine')}</p>
          )}
          <div className="flex gap-2" role="radiogroup" aria-label={t('meta.source')}>
              {(kind === 'carte'
                ? [['photo', t('scanner.photo'), t('scanner.pleine_resolution_detection_416_px')], ['camera', t('scanner.image_camera'), t('scanner.resolution_du_scan_camera_detection_320')]]
                : [['live', t('scanner.appareil_photo'), t('scanner.viseur_ici_photo_pleine_resolution')], ['photo', t('scanner.photo_du_telephone'), t('scanner.appli_photo_ou_galerie')]]
              ).map(([v, l, sub]) => (
                <button key={v} role="radio" aria-checked={source === v} onClick={() => setSource(v)}
                  className={`flex-1 p-2 border text-left ${source === v ? 'border-gold-400 bg-gold-500/10' : 'border-rift-600 bg-rift-800/40'}`}>
                  <span className={`block text-sm font-semibold ${source === v ? 'text-gold-400' : 'text-rift-100'}`}>{l}</span>
                  <span className="block text-[12px] text-rift-400">{sub}</span>
                </button>
              ))}
          </div>

          {cameraOn ? (
            <button onClick={kind === 'grille' ? takeGridPhoto : captureFrame} disabled={!camera.isActive} className="btn-primary w-full min-h-[52px] text-[15px] disabled:opacity-40">
              <Aperture className="w-5 h-5" /> {kind === 'grille' ? t('scanner.prendre_la_photo') : t('scanner.capturer')}
            </button>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <button onClick={() => takeRef.current?.click()} className="btn-primary min-h-[52px] text-[15px]"><Camera className="w-5 h-5" /> {t('scanner.prendre_une_photo')}</button>
              <button onClick={() => pickRef.current?.click()} className="btn-secondary min-h-[52px] text-[15px]"><Upload className="w-5 h-5" /> {t('scanner.importer')} {kind === 'carte' ? 'des photos' : 'une photo'}</button>
              {isDesktop && kind === 'carte' && (
                <button onClick={() => dirRef.current?.click()} className="btn-secondary min-h-[52px] text-[15px] sm:col-span-2"><FolderOpen className="w-5 h-5" /> {t('scanner.importer_un_dossier_de_photos')}</button>
              )}
              <input ref={takeRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFiles} />
              <input ref={pickRef} type="file" accept="image/jpeg,image/png,image/webp" multiple={kind === 'carte'} className="hidden" onChange={onFiles} />
              <input ref={dirRef} type="file" className="hidden" onChange={onFiles} {...{ webkitdirectory: '', directory: '' }} />
            </div>
          )}

          {kind === 'carte' && (
            <label className="flex items-center gap-2 text-sm text-rift-200 cursor-pointer">
              <input type="checkbox" checked={burst} onChange={e => setBurst(e.target.checked)} className="rounded" />
              {t('scanner.rafale_apres_chaque_confirmation_retour')}
            </label>
          )}
        </>
      )}

      {saved && stage !== 'done' && (
        <p role="status" className="flex items-center gap-2 text-sm text-[#7fd6a4]"><CheckCircle2 className="w-4 h-4" /> {t('scanner.enregistree')} {saved.cards.map(c => c.final).join(', ')} ({saved.cards[0].label}{saved.cards.length > 1 ? '…' : ''})</p>
      )}
      {error && <p role="alert" className="text-sm text-[#ff8a80]">{error}</p>}

      {stage === 'analyzing' && (
        <p className="flex items-center gap-2 text-sm text-rift-300"><Loader2 className="w-4 h-4 animate-spin" /> {t('scanner.analyse_par_le_scanner')}</p>
      )}

      {stage === 'done' && (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm text-[#7fd6a4]"><CheckCircle2 className="w-4 h-4" /> {t('scanner.photo_enregistree_dans_ma_collecte')}</p>
          <button onClick={reset} className="btn-primary w-full min-h-[48px]">{t('scanner.photo_suivante')}</button>
        </div>
      )}

      {stage === 'label' && current && (asGrid ? (
        <GridLabeler picture={current.picture} analysis={current.analysis} source={current.source}
          jpeg={current.jpeg} thumbSource={current.thumbSource}
          onSaved={afterSave} onCancel={queue.current.length ? next : reset} />
      ) : (
        <div className="space-y-3">
          <div className="bg-rift-900 border border-rift-600">
            <img src={current.picture.url} alt={t('scanner.photo_prise')} className="block w-full max-h-[40vh] object-contain" />
          </div>
          {dets.length === 1 && (
            <CardLabeler det={dets[0]} busy={saving} onDecide={(choice) => saveSingle(dets[0], choice)} />
          )}
          {dets.length === 0 && (
            <div className="space-y-2">
              <p className="text-sm text-[#f0c27a]">{t('scanner.aucune_carte_detectee_indiquez_la_carte')}</p>
              <button onClick={() => setChoosing(true)} disabled={saving} className="btn-primary w-full min-h-[48px]">{t('scanner.indiquer_la_carte')}</button>
            </div>
          )}
          {dets.length > 1 && (
            <div className="space-y-2">
              <p className="text-sm text-[#f0c27a]">{dets.length} {t('scanner.cartes_detectees_sur_cette_image')}</p>
              <button onClick={() => setAsGrid(true)} className="btn-primary w-full min-h-[48px]"><LayoutGrid className="w-4 h-4" /> {t('scanner.l_enregistrer_comme_grille')}</button>
            </div>
          )}
          <button onClick={queue.current.length ? next : reset} disabled={saving} className="btn-ghost w-full text-sm min-h-[44px] border border-rift-600">
            <RotateCcw className="w-4 h-4" /> {queue.current.length ? t('scanner.passer_cette_photo') : t('scanner.ne_pas_garder_reprendre')}
          </button>
          {queue.current.length > 0 && <p className="text-xs text-rift-500">{t('scanner.photo_s_a_etiqueter', { n: queue.current.length })}</p>}
          {choosing && (
            <CardChooser title={t('scanner.quelle_carte_est_sur_la_photo')} onCancel={() => setChoosing(false)}
              onChoose={(choice) => { setChoosing(false); saveSingle(null, choice); }} />
          )}
        </div>
      ))}
    </div>
  );
}
