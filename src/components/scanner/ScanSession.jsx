/**
 * Vue « Session » du scanner (maquette scanner.html #d3 PC, mobile.html S3) :
 * la dernière carte scannée se pose en grand sur une pile (les 2 précédentes
 * en dessous, inclinées, assombries), nom en Cinzel + extension · numéro · prix
 * + « tu en as n » / « nouvelle ! », actions rapides, compteurs de session
 * (cartes, valeur ajoutée, justes du 1er coup), bande des cartes de la session
 * et pied « Terminer et ajouter (n) ». Activée d'office avec « Mains libres ».
 * Données : la liste « À ajouter » (pendingCards) + les stats du scanner.
 */
import React, { useEffect, useState } from 'react';

import { Volume2, VolumeX, Search, AlertTriangle, Sparkles, Camera } from 'lucide-react';

import CardImage from '../common/CardImage.jsx';

import CardPicker from '../organize/CardPicker.jsx';

import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';

import { DOMAIN_COLORS, LANGUAGES } from '../../data/sampleCards.js';

import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { getScanStats } from '../../lib/scanStats.js';

import { euro, unitPrice, usePrices } from '../../lib/prices.js';

import { t } from '../../lib/i18n.js';

export default function ScanSession({
  pendingCards, onUpdatePending, onConfirmAll, batchDefaults, onUpdateDefaults, org, owned,
  autoScanEnabled, onToggleAutoScan, handsFree, scanSounds, onToggleSounds,
  onSnapScan, onManualAdd, onZoom, camera,
}) {
  const [searching, setSearching] = useState(false);
  const prices = usePrices();
  const [stats, setStats] = useState(getScanStats);
  useEffect(() => {
    const t = setInterval(() => setStats(getScanStats()), 1000);
    return () => clearInterval(t);
  }, []);

  // La dernière carte de la liste = la dernière scannée ; la pile montre les 3 dernières
  const last = pendingCards[pendingCards.length - 1];
  const stack = pendingCards.slice(-3);
  const lastKey = last ? `${last.cardData.id}-${last.scanTimestamp}` : 'none';

  const s = stats.session;
  const newCards = pendingCards.filter(c => !(owned.get(c.cardData.id)?.quantity > 0)).length;

  // Petite vignette caméra en haut à droite (PC) : on branche directement le
  // videoRef partagé du hook — c'est lui que captureFrame()/auto-scan lisent,
  // donc la preview et la détection restent vivantes en vue Session.
  // (une copie srcObject vers une ref locale laissait videoRef.current à null
  // quand ScannerCamera est démonté → plus de preview, plus de scan)

  const lang = displayLanguage(batchDefaults.language);
  const setLast = (patch) => { if (last) onUpdatePending(pendingCards.length - 1, patch); };

  const placeOptions = [
    { value: '', label: t('scanner.aucun_emplacement') },
    ...(org?.boxes.items || []).map(b => ({ value: `box:${b.id}`, label: b.name })),
    ...(org?.decks.items || []).map(d => ({ value: `deck:${d.id}`, label: d.name })),
  ];

  const dc = last ? (DOMAIN_COLORS[last.cardData.domain]?.hex || '#e8c973') : '#e8c973';
  const price = last ? euro(unitPrice(prices, last.cardData.id, !!last.foil)) : null;
  const ownedN = last ? (owned.get(last.cardData.id)?.quantity || 0) : 0;

  return (
    <div className="pile">
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="stage" style={{ '--dc': dc }}>
          {camera && (
            <video ref={camera.videoRef} playsInline muted autoPlay
              aria-hidden="true"
              style={{ position: 'absolute', top: 12, right: 12, width: 96, aspectRatio: '3/4', objectFit: 'cover', border: '1px solid #c8a84e55', zIndex: 6, background: '#000', visibility: camera.isActive ? 'visible' : 'hidden' }} />
          )}
          {camera && !camera.isActive && !camera.error && (
            <button type="button" onClick={camera.startCamera}
              aria-label={t('scanner.activer_la_camera')}
              style={{ position: 'absolute', top: 12, right: 12, zIndex: 7, width: 96, aspectRatio: '3/4', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: '#000a', border: '1px solid #c8a84e55', color: '#e8c973', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
              <Camera className="w-5 h-5" /> {t('scanner.activer_la_camera')}
            </button>
          )}
          {last ? (
            <>
              <div className="stack" key={lastKey}>
                {stack.map((c, i) => (
                  <div className="c" key={`${c.cardData.id}-${c.scanTimestamp}-${i}`}><CardImage cardData={c.cardData} /></div>
                ))}
              </div>
              <div className="nm">
                <b>{getLocalizedName(last.cardData, lang)}</b>
                <small>
                  {last.cardData.setName} · {last.cardData.collectorNumber} · {price}
                  {' · '}
                  {ownedN > 0 ? t('scanner.tu_en_as', { n: ownedN }) : <span className="up">{t('scanner.nouvelle_2')}</span>}
                </small>
              </div>
              <div className="acts">
                <button className="btn" onClick={() => setSearching(true)}>
                  <AlertTriangle className="w-4 h-4" /> {t('scanner.pas_la_bonne_carte')}
                </button>
                <button className={`btn ${last.foil ? 'on' : ''}`} style={last.foil ? { borderColor: 'var(--g4)', color: 'var(--g4)' } : undefined} onClick={() => setLast({ foil: !last.foil })} aria-pressed={!!last.foil}>
                  <Sparkles className="w-4 h-4" /> ✦ {t('cartes.foil')}
                </button>
                <span className="lng" style={{ gap: 4 }}>
                  {LANGUAGES.map(l => (
                    <button key={l.value} className={last.language === l.value ? 'on' : ''} style={{ width: 40, height: 44, fontSize: 12 }} onClick={() => setLast({ language: l.value })}>{l.short}</button>
                  ))}
                </span>
                {!handsFree?.enabled && (
                  <button className="btn p" onClick={onSnapScan}><Search className="w-4 h-4" /> {t('scanner.scanner_la_suivante')} ▶</button>
                )}
              </div>
            </>
          ) : (
            <p style={{ color: 'var(--r5)', fontSize: 14, textAlign: 'center', padding: '0 24px' }}>
              {t('scanner.scannez_une_carte_elle_se_pose')}
            </p>
          )}
        </div>
        <div className="strip">
          {[...pendingCards].reverse().map((c, i) => (
            <img key={`${c.cardData.id}-${c.scanTimestamp}-${i}`} src={thumbSrc(c.cardData.id)} alt="" title={c.cardData.name}
              onError={(e) => handleImageError(e, c.cardData.id)}
              onClick={() => onZoom?.(c.cardData.id)} />
          ))}
        </div>
      </div>

      <aside className="sside">
        <div>
          <div className="cap">{t('scanner.langue_des_cartes')}</div>
          <div className="lng">
            {LANGUAGES.map(l => (
              <button key={l.value} className={batchDefaults.language === l.value ? 'on' : ''}
                onClick={() => onUpdateDefaults({ ...batchDefaults, language: l.value })}>{l.short}</button>
            ))}
          </div>
        </div>
        <div className="optrow"><span>{t('scanner.scan_automatique')}</span><button className={`tg ${autoScanEnabled ? 'on' : ''}`} onClick={onToggleAutoScan} aria-label={t('scanner.scan_automatique')} aria-pressed={autoScanEnabled} /></div>
        {handsFree && (
          <div className="optrow"><span>{t('scanner.mains_libres_la_carte_suivante_se')}</span><button className={`tg ${handsFree.enabled ? 'on' : ''}`} onClick={handsFree.toggle} aria-label={t('scanner.mains_libres')} aria-pressed={handsFree.enabled} /></div>
        )}
        <div className="optrow"><span>{t('scanner.sons_du_scan')}</span><button className={`tg ${scanSounds ? 'on' : ''}`} onClick={onToggleSounds} aria-label={t('scanner.sons_du_scan')} aria-pressed={scanSounds}>{scanSounds ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}</button></div>
        <div>
          <div className="cap">{t('scanner.ranger_les_cartes_scannees_dans')}</div>
          <select className="sel" style={{ width: '100%' }} value={batchDefaults.target || ''} onChange={e => onUpdateDefaults({ ...batchDefaults, target: e.target.value })}>
            {placeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="panel">
          <div className="cap" style={{ marginBottom: 6 }}>{t('scanner.session')}</div>
          <div style={{ fontSize: 13, color: 'var(--r4)', lineHeight: 1.7 }}>
            {pendingCards.length} {t('scanner.reconnues')} · {s.corrected} {t('scanner.corrigees')} · {s.undone} {t('scanner.annulees')}<br />
            {t('scanner.dont')} <b className="up">{newCards} {t('scanner.nouvelles_cartes')}</b>
          </div>
        </div>
        <button className="btn p" style={{ justifyContent: 'center', height: 44 }} onClick={onConfirmAll} disabled={!pendingCards.length}>
          {t('scanner.terminer_et_ajouter', { n: pendingCards.reduce((n, c) => n + c.quantity, 0) })}
        </button>
        <button className="btn sm" style={{ justifyContent: 'center' }} onClick={onManualAdd}>{t('scanner.ajouter_une_carte_a_la_main')}</button>
      </aside>
      {searching && last && (
        <CardPicker
          title={t('scanner.quelle_est_la_bonne_carte')}
          initialQuery={last.cardData.name}
          ownedByCard={new Map()}
          onPick={(c) => { setSearching(false); onUpdatePending(pendingCards.length - 1, { cardData: c, similarity: 1 }); }}
          onClose={() => setSearching(false)}
        />
      )}
    </div>
  );
}
